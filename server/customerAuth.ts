import crypto from 'node:crypto';
import { promisify } from 'node:util';
import type { Express, Request, Response, NextFunction } from 'express';
import { verifyMfaForUser } from './mfa';
import { getPool, audit } from './postgres';
import { decideGoogleIdentityLink } from './googleIdentity';
import { sendAxiBrandedEmail } from '../emailService';
import { clientIp } from './security';

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'axi_token';
const STATE_COOKIE = 'axi_oauth_state';
const MFA_TICKET_COOKIE = 'axi_mfa_ticket';
const MFA_TICKET_MS = 5 * 60 * 1000;

/**
 * The most recent token-exchange rejection, kept in memory only.
 *
 * "Google could not complete the sign-in exchange" tells nobody anything: the
 * causes range from a stale client secret to a redirect mismatch to the code
 * already being spent. Remembering Google's own error identifier turns the next
 * report into something diagnosable without server log access.
 */
let lastExchangeError: { at: string; status: number; error: string; redirectUri: string } | null = null;
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const buckets = new Map<string, number[]>();
let schemaReady = false;

function secret() {
  const value = process.env.JWT_SECRET || process.env.CUSTOMER_SESSION_SECRET || process.env.SESSION_SECRET || '';
  if (value.length < 32) throw new Error('JWT_SECRET (or CUSTOMER_SESSION_SECRET) must contain at least 32 characters');
  return value;
}
function b64(value: Buffer | string) { return Buffer.from(value).toString('base64url'); }
function tokenHash(token: string) { return crypto.createHash('sha256').update(token).digest('hex'); }
function safeEqual(a: Buffer, b: Buffer) { return a.length === b.length && crypto.timingSafeEqual(a, b); }
function cookieValue(req: Request, name: string) {
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) { try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return ''; } }
  }
  return '';
}
function setCookie(res: Response, name: string, value: string, maxAge: number, httpOnly = true) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  // Lax cookies are sent on the top-level Google OAuth callback, while keeping
  // the authenticated session cookie off cross-site POST requests. The signed
  // OAuth state also provides a second proof of provenance. Never use
  // SameSite=None for the customer session: these APIs mutate money and KYC.
  res.append('Set-Cookie', `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${httpOnly ? '; HttpOnly' : ''}${secure}`);
}
function clearCookie(res: Response, name: string) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  // Must match the attributes used when setting it, or some browsers keep the
  // stale cookie around and the next attempt fails at the same place.
  res.append('Set-Cookie', `${name}=; Path=/; Max-Age=0; SameSite=Lax; HttpOnly${secure}`);
}
function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const recent = (buckets.get(key) || []).filter(value => now - value < windowMs);
  if (recent.length >= limit) { buckets.set(key, recent); return false; }
  recent.push(now); buckets.set(key, recent);
  if (buckets.size > 8000) buckets.delete(buckets.keys().next().value as string);
  return true;
}

export function isValidPasswordResetCode(value: unknown): value is string {
  return typeof value === 'string' && /^\d{6}$/.test(value);
}

function resetCodeHash(code: string) {
  return crypto.createHmac('sha256', secret()).update(`password-reset-code:v1:${code}`).digest('hex');
}

function resetEmailBucket(email: string) {
  return crypto.createHash('sha256').update(email).digest('hex');
}

const RESET_RESPONSE_FLOOR_MS = 250;
async function waitForResetResponseFloor(startedAt: number) {
  const remaining = RESET_RESPONSE_FLOOR_MS - (Date.now() - startedAt);
  if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
}
function signToken(userId: string, role: string, sessionId: string) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64(JSON.stringify({ sub: userId, role, sid: sessionId, iat: now, exp: now + Math.floor(SESSION_MS / 1000) }));
  const unsigned = header + '.' + payload;
  const signature = crypto.createHmac('sha256', secret()).update(unsigned).digest('base64url');
  return unsigned + '.' + signature;
}
/** A five-minute, single-purpose ticket proving Google verified the password-less
 *  first factor. Signed so it survives a dropped cookie and cannot be forged. */
function signMfaTicket(userId: string): string {
  const payload = b64(JSON.stringify({ uid: userId, kind: 'mfa', exp: Math.floor((Date.now() + MFA_TICKET_MS) / 1000) }));
  const sig = crypto.createHmac('sha256', secret()).update('mfa:' + payload).digest('base64url');
  return payload + '.' + sig;
}
function decodeMfaTicket(ticket: string): string | null {
  try {
    const [payload, sig] = String(ticket || '').split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', secret()).update('mfa:' + payload).digest();
    if (!safeEqual(expected, Buffer.from(sig, 'base64url'))) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data?.kind !== 'mfa' || !data.uid || !Number.isFinite(data.exp) || data.exp <= Date.now() / 1000) return null;
    return String(data.uid);
  } catch { return null; }
}
function decodeToken(token: string) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const expected = crypto.createHmac('sha256', secret()).update(parts[0] + '.' + parts[1]).digest();
    const supplied = Buffer.from(parts[2], 'base64url');
    if (!safeEqual(expected, supplied)) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (!payload.sub || !payload.sid || !payload.role || !Number.isFinite(payload.exp) || payload.exp <= Date.now() / 1000) return null;
    return { userId: String(payload.sub), sessionId: String(payload.sid), role: String(payload.role) };
  } catch { return null; }
}
export async function resolveCustomerSession(req: Request) {
  const bearer = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i)?.[1] || '';
  const token = cookieValue(req, COOKIE) || bearer;
  if (!token) return null;
  const decoded = decodeToken(token);
  if (!decoded) return null;
  const db = getPool();
  if (!db || !schemaReady) return null;
  const result = await db.query(
    'SELECT s.id, s.user_id, s.expires_at, s.revoked_at, u.email, u.role, u.status, u.kyc_status, u.allow_login, u.allow_trading, u.allow_deposits, u.allow_withdrawals, u.risk_status, u.session_status FROM axi_auth_sessions s JOIN axi_users u ON u.id=s.user_id WHERE s.token_hash=$1 LIMIT 1',
    [tokenHash(token)]
  );
  const row = result.rows[0];
  if (!row || row.revoked_at || new Date(row.expires_at).getTime() <= Date.now()) return null;
  if (String(row.user_id) !== decoded.userId || String(row.id) !== decoded.sessionId) return null;
  if (accountDisabled(row.status) || row.allow_login === false || String(row.session_status || 'ACTIVE').toUpperCase() !== 'ACTIVE') return null;
  return { uid: String(row.user_id), email: String(row.email), role: String(row.role || decoded.role), sessionId: String(row.id), token, allow_login: row.allow_login !== false, allow_trading: row.allow_trading !== false, allow_deposits: row.allow_deposits !== false, allow_withdrawals: row.allow_withdrawals !== false, risk_status: String(row.risk_status || 'NORMAL'), session_status: String(row.session_status || 'ACTIVE'), kyc_status: String(row.kyc_status || 'NOT_STARTED') };
}
export async function hashCustomerPassword(password: string) {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(password, salt, 64) as Buffer;
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}
async function verifyCustomerPassword(password: string, encoded: string) {
  try {
    const [scheme, saltText, hashText] = encoded.split('$');
    if (scheme !== 'scrypt' || !saltText || !hashText) return false;
    const expected = Buffer.from(hashText, 'base64url');
    const actual = await scrypt(password, Buffer.from(saltText, 'base64url'), expected.length) as Buffer;
    return safeEqual(expected, actual);
  } catch { return false; }
}
async function createSession(db: any, userId: string, role: string, req: Request, res: Response) {
  const id = crypto.randomUUID();
  const token = signToken(userId, role, id);
  const expiresAt = new Date(Date.now() + SESSION_MS);
  await db.query(
    'INSERT INTO axi_auth_sessions(id,user_id,token_hash,user_agent,ip_address,expires_at) VALUES($1,$2,$3,$4,$5,$6)',
    [id, userId, tokenHash(token), String(req.headers['user-agent'] || '').slice(0, 300), clientIp(req), expiresAt]
  );
  setCookie(res, COOKIE, token, Math.floor(SESSION_MS / 1000));
  return token;
}
function publicUser(row: any) {
  const metadata = row.profile_data && typeof row.profile_data === 'object' ? row.profile_data : {};
  return {
    id: row.id, uid: row.id, email: row.email, name: row.name, displayName: row.name,
    phone: row.phone, country: row.country, status: row.status,
    verificationStatus: row.verification_status, kycStatus: row.kyc_status,
    balance: Number(row.balance || 0), liveBalance: Number(row.balance || 0),
    demoBalance: Number(row.demo_balance || 0), provider: row.provider,
    registeredAt: row.registered_at, accountType: metadata.accountType || metadata.account_type || '',
    tradingPlatform: metadata.tradingPlatform || metadata.trading_platform || '',
    currency: metadata.currency || 'USD', emailVerified: Boolean(row.email_verified),
  };
}
/** Practice balance every account starts with. Not withdrawable, not real money. */
export const DEMO_START_BALANCE = 100000;

function accountDisabled(status: unknown) {
  return ['disabled', 'suspended', 'closed', 'blocked', 'frozen'].includes(String(status || '').toLowerCase());
}

export function isCustomerAuthReady() { try { secret(); return schemaReady; } catch { return false; } }

export async function initCustomerAuth() {
  const db = getPool();
  if (!db) throw new Error('DATABASE_URL is required for customer authentication');
  await db.query(`
    ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS password_hash TEXT,
      ADD COLUMN IF NOT EXISTS google_subject TEXT,
      ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user',
      ADD COLUMN IF NOT EXISTS profile_data JSONB NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS allow_login BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS allow_trading BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS allow_deposits BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS allow_withdrawals BOOLEAN NOT NULL DEFAULT TRUE,
      ADD COLUMN IF NOT EXISTS risk_status TEXT NOT NULL DEFAULT 'NORMAL',
      ADD COLUMN IF NOT EXISTS session_status TEXT NOT NULL DEFAULT 'ACTIVE',
      ADD COLUMN IF NOT EXISTS admin_notes TEXT NOT NULL DEFAULT '';
    CREATE UNIQUE INDEX IF NOT EXISTS axi_users_google_subject_unique ON axi_users(google_subject) WHERE google_subject IS NOT NULL;
    CREATE TABLE IF NOT EXISTS axi_auth_sessions (
      id UUID PRIMARY KEY, user_id TEXT NOT NULL REFERENCES axi_users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE, user_agent TEXT, ip_address TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS axi_auth_sessions_user_idx ON axi_auth_sessions(user_id, revoked_at);
    CREATE INDEX IF NOT EXISTS axi_auth_sessions_expiry_idx ON axi_auth_sessions(expires_at);
    CREATE TABLE IF NOT EXISTS axi_password_reset_tokens (
      id UUID PRIMARY KEY, user_id TEXT NOT NULL REFERENCES axi_users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS axi_password_reset_user_idx ON axi_password_reset_tokens(user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS axi_email_verification_tokens (
      id UUID PRIMARY KEY, user_id TEXT NOT NULL REFERENCES axi_users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS axi_email_verification_user_idx ON axi_email_verification_tokens(user_id, created_at DESC);
  `);
  // Backfill legacy account roles without changing existing status, balances, KYC or history.
  await db.query("UPDATE axi_users SET role='user' WHERE role IS NULL OR role=''");
  schemaReady = true;
  return true;
}

async function issueEmailVerification(db: any, user: { id: string; email: string; name?: string }) {
  const token = crypto.randomBytes(32).toString('base64url');
  const hash = tokenHash(token);
  await db.query('DELETE FROM axi_email_verification_tokens WHERE user_id=$1 AND used_at IS NULL',[user.id]);
  await db.query('INSERT INTO axi_email_verification_tokens(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL \'24 hours\')',[crypto.randomUUID(),user.id,hash]);
  const base = String(process.env.APP_URL || 'https://axitrades.com').replace(/\/+$/,'');
  const url = `${base}/verify-email?token=${encodeURIComponent(token)}`;
  try {
    await sendAxiBrandedEmail(user.email,'Verify your Axi Trades email',{
      event:'verify_email',eyebrow:'Account',title:'Confirm your email address',
      preheader:'Use the secure link to verify your AxiTrades account.',
      intro:'Confirm that this email address belongs to you.',
      firstName:String(user.name || '').trim().split(/\s+/)[0] || null,
      cta:{label:'Verify email address',path:`/verify-email?token=${encodeURIComponent(token)}`},
      note:'This verification link expires in 24 hours. If you did not create this account, contact support.'
    });
    return true;
  } catch (error) {
    await db.query('DELETE FROM axi_email_verification_tokens WHERE user_id=$1 AND token_hash=$2',[user.id,hash]);
    console.error('[Axi auth] verification email send failed:',error);
    return false;
  }
}

export function registerCustomerAuthRoutes(
  app: Express,
  requireAuth: (req: Request, res: Response, next: NextFunction) => unknown,
  requireAdmin: (req: Request, res: Response, next: NextFunction) => unknown,
) {
  app.post('/api/auth/register', async (req, res) => {
    const ip = clientIp(req);
    if (!rateLimit('register:' + ip, 5, 60 * 60_000)) return res.status(429).json({ error: 'Too many registration attempts. Try again later.' });
    if (!schemaReady) return res.status(503).json({ error: 'Account service is starting. Please retry shortly.' });
    const body = req.body || {};
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim().slice(0, 100) : '';
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim().slice(0, 100) : '';
    const country = typeof body.country === 'string' ? body.country.trim().slice(0, 100) : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !password || password.length < 8 || password.length > 128 || !firstName || !lastName || !country) {
      return res.status(400).json({ error: 'Enter a valid email, password, first name, last name and country.' });
    }
    const db = getPool()!;
    const passwordHash = await hashCustomerPassword(password);
    const id = crypto.randomUUID();
    const name = `${firstName} ${lastName}`;
    const profileData = {
      accountType: body.accountType || 'Standard', tradingPlatform: body.tradingPlatform || 'MT5',
      leverage: body.leverage || '', currency: body.currency || 'USD',
      employment: body.employment || '', avgIncome: body.avgIncome || '',
      savingsValue: body.savingsValue || '', sourceFunds: Array.isArray(body.sourceFunds) ? body.sourceFunds : [],
      authMethod: body.authMethod || 'Authenticator',
      title: typeof body.title === 'string' ? body.title.slice(0, 20) : '',
      dateOfBirth: typeof body.dateOfBirth === 'string' ? body.dateOfBirth.slice(0, 20) : '',
      addressLine1: typeof body.addressLine1 === 'string' ? body.addressLine1.slice(0, 200) : '',
      addressLine2: typeof body.addressLine2 === 'string' ? body.addressLine2.slice(0, 200) : '',
      city: typeof body.city === 'string' ? body.city.slice(0, 100) : '',
    };
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query('SELECT id FROM axi_users WHERE email=$1 FOR UPDATE', [email]);
      if (existing.rows.length) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'An account already exists for this email. Sign in or recover your password.' }); }
      await client.query(
        `INSERT INTO axi_users(id,email,name,phone,country,status,verification_status,kyc_status,balance,demo_balance,provider,registered_at,last_active,updated_at,password_hash,email_verified,role,profile_data)
         VALUES($1,$2,$3,$4,$5,'Pending','Pending','NOT_STARTED',0,100000,'Email / Password',NOW(),NOW(),NOW(),$6,FALSE,'user',$7::jsonb)`,
        [id,email,name,String(body.phone || '').slice(0,40),country,passwordHash,JSON.stringify(profileData)]
      );
      await createSession(client,id,'user',req,res);
      await client.query('INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,$2,$3,$4,$5::jsonb)', [email,'USER_REGISTERED',id,email,JSON.stringify({provider:'Email / Password'})]);
      await client.query('COMMIT');
      const verificationEmailSent = await issueEmailVerification(db, { id, email, name }).catch(error => { console.error('[Axi auth] verification email delivery failed:', error); return false; });
      void sendAxiBrandedEmail(email,'Welcome to AxiTrades',{
        event:'welcome',eyebrow:'Account',title:'Welcome to AxiTrades',
        preheader:'Your account has been created. Confirm your email to continue.',
        intro:'Your AxiTrades account has been created. Confirm your email address, then complete the required account verification before funding or trading can be enabled.',
        firstName,
        rows:[['Next step','Confirm your email'],['Account status','Pending verification'],['MT4 / MT5 login','Issued by our partner broker when your account is activated']],
        cta:{label:'Open your account',path:'/dashboard'},
        note:'Funding and trading availability depends on account verification and the connected execution venue. No funds are credited automatically. Your MT4/MT5 trading login is issued separately by our partner broker once your account is activated — you will never be asked for your MetaTrader password on AxiTrades.'
      }).catch(error => console.error('[Axi auth] welcome email delivery failed:',error));
      return res.status(201).json({ success: true, verificationEmailSent, user: { id, email, name, status: 'Pending', kycStatus: 'NOT_STARTED', balance: 0, country } });
    } catch (error: any) {
      await client.query('ROLLBACK').catch(() => {});
      if (error?.code === '23505') return res.status(409).json({ error: 'An account already exists for this email.' });
      console.error('[Axi auth] registration failed:', error?.message || error);
      return res.status(500).json({ error: 'Registration could not be completed. No account was created.' });
    } finally { client.release(); }
  });

  app.post('/api/auth/login', async (req, res) => {
    const ip = clientIp(req);
    if (!rateLimit('login:' + ip, 10, 15 * 60_000)) return res.status(429).json({ error: 'Too many login attempts. Try again later.' });
    if (!schemaReady) return res.status(503).json({ error: 'Account service is starting. Please retry shortly.' });
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
    const db = getPool()!;
    const result = await db.query('SELECT * FROM axi_users WHERE email=$1 LIMIT 1', [email]);
    const user = result.rows[0];
    if (!user || accountDisabled(user.status) || user.allow_login === false || String(user.session_status || 'ACTIVE').toUpperCase() !== 'ACTIVE') return res.status(401).json({ error: 'Invalid email or password.' });
    if (!user.password_hash) return res.status(401).json({ code: 'legacy_auth_required', error: 'This account needs a password reset before email/password sign-in. Use Forgot Password to set a new password.' });
    if (!(await verifyCustomerPassword(password,user.password_hash))) return res.status(401).json({ error: 'Invalid email or password.' });

    /*
     * Second factor, checked after the password and before any session exists.
     *
     * The response deliberately starts with a distinct code rather than the
     * generic invalid-credentials message, because the client has to know to
     * show a code prompt. It leaks nothing beyond "this account has a second
     * factor", which the attacker already had to guess a correct password to
     * reach.
     */
    if (user.mfa_enabled) {
      const mfaCode = typeof req.body?.mfaCode === 'string' ? req.body.mfaCode : '';
      if (!mfaCode) {
        return res.status(401).json({
          code: 'mfa_required',
          error: 'Enter the 6-digit code from your authenticator app.',
        });
      }
      const verdict = await verifyMfaForUser(user.id, mfaCode);
      if (!verdict.ok) {
        await audit('MFA_FAILED', { actor: email, email, metadata: { reason: verdict.error } }).catch(() => {});
        return res.status(401).json({ code: 'mfa_invalid', error: verdict.error || 'That code is not valid.' });
      }
    }

    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE axi_users SET last_active=NOW(),updated_at=NOW() WHERE id=$1',[user.id]);
      await createSession(client,user.id,user.role || 'user',req,res);
      await client.query('INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,$2,$3,$4,$5::jsonb)', [email,'USER_LOGIN',user.id,email,JSON.stringify({provider:'Email / Password'})]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(()=>{});
      clearCookie(res,COOKIE);
      console.error('[Axi auth] login session failed:',error);
      return res.status(503).json({error:'A secure session could not be created. Please retry.'});
    } finally { client.release(); }
    void sendAxiBrandedEmail(user.email,'New sign-in to your AxiTrades account',{
      event:'sign_in',eyebrow:'Security',title:'New sign-in to your account',
      preheader:'A new sign-in to your AxiTrades account was recorded.',
      intro:'A sign-in to your account was completed successfully.',
      firstName:String(user.name || '').trim().split(/\s+/)[0] || null,
      rows:[['Time',new Date().toISOString()],['Device',String(req.get('user-agent') || 'Unknown device').slice(0,160)]],
      cta:{label:'Review account',path:'/profile'},
      note:'If this was not you, reset your password and contact support.'
    }).catch(error => console.error('[Axi auth] sign-in notification failed:',error));
    return res.json({ success:true, user:publicUser(user) });
  });

  app.get('/api/auth/me', requireAuth as any, async (req: any, res) => {
    const identity = req.user || {};
    const db = getPool();
    if (!db || !schemaReady) return res.status(503).json({error:'Account persistence is unavailable.'});
    const result = await db.query('SELECT * FROM axi_users WHERE id=$1 OR lower(email)=lower($2) ORDER BY CASE WHEN id=$1 THEN 0 ELSE 1 END LIMIT 1',[String(identity.uid || ''),String(identity.email || '')]);
    const user = result.rows[0];
    if (!user) return res.status(404).json({error:'The authenticated identity has no registered Axi account.'});
    if (accountDisabled(user.status)) return res.status(403).json({error:'This account is not active. Contact support.'});
    const balance = Number(user.balance || 0);
    /*
     * Every account gets one practice balance. Legacy rows predate the demo
     * grant, so the first session read backfills it exactly once — flagged by
     * demo_granted so a customer who spends their practice balance cannot reset
     * it by reloading the page.
     */
    let demoBalance = Number(user.demo_balance || 0);
    if (!user.demo_granted) {
      const granted = await db.query(
        `UPDATE axi_users SET demo_balance=GREATEST(demo_balance,$2),demo_granted=TRUE,updated_at=NOW() WHERE id=$1 RETURNING demo_balance`,
        [user.id, DEMO_START_BALANCE]
      ).catch(() => null as any);
      demoBalance = Number(granted?.rows?.[0]?.demo_balance ?? demoBalance);
    }
    return res.set('Cache-Control','no-store').json({
      user: { ...publicUser(user), demoBalance },
      balance, liveBalance: balance, demoBalance,
      kycStatus: user.kyc_status || 'NOT_STARTED',
    });
  });

  /*
   * Completes a Google sign-in that was held for a second factor.
   *
   * The Google callback has already proved the identity; this route proves the
   * second factor and only then creates the session. It must sit outside
   * requireAuth, because no session exists yet -- the signed ticket is the
   * credential, and it expires in five minutes.
   */
  app.post('/api/auth/mfa/google-complete', async (req, res) => {
    const ip = clientIp(req);
    if (!rateLimit('mfa-google:' + ip, 10, 15 * 60_000)) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    if (!schemaReady) return res.status(503).json({ error: 'Account service is starting. Please retry shortly.' });
    const ticket = String(req.body?.ticket || '') || cookieValue(req, MFA_TICKET_COOKIE);
    const userId = decodeMfaTicket(ticket);
    if (!userId) return res.status(401).json({ code: 'mfa_ticket_invalid', error: 'This sign-in attempt has expired. Please continue with Google again.' });
    const db = getPool();
    if (!db) return res.status(503).json({ error: 'Account service is unavailable.' });
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!code) return res.status(401).json({ code: 'mfa_required', error: 'Enter the 6-digit code from your authenticator app.' });
    const verdict = await verifyMfaForUser(userId, code);
    if (!verdict.ok) {
      await audit('MFA_FAILED', { actor: 'google', metadata: { reason: verdict.error, stage: 'google' } }).catch(() => {});
      return res.status(401).json({ code: 'mfa_invalid', error: verdict.error || 'That code is not valid.' });
    }
    const result = await db.query('SELECT * FROM axi_users WHERE id=$1 LIMIT 1', [userId]);
    const user = result.rows[0];
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    if (accountDisabled(user.status) || user.allow_login === false || String(user.session_status || 'ACTIVE').toUpperCase() !== 'ACTIVE') {
      return res.status(403).json({ error: 'This account is not active. Contact support.' });
    }
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE axi_users SET last_active=NOW(),updated_at=NOW() WHERE id=$1', [userId]);
      await createSession(client, userId, user.role || 'user', req, res);
      await client.query('INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,$2,$3,$4,$5::jsonb)', [user.email, 'USER_GOOGLE_LOGIN', userId, user.email, JSON.stringify({ provider: 'Google OAuth + MFA' })]);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      clearCookie(res, COOKIE);
      console.error('[Axi auth] Google MFA session failed:', error);
      return res.status(503).json({ error: 'A secure session could not be created. Please retry.' });
    } finally { client.release(); }
    clearCookie(res, MFA_TICKET_COOKIE);
    return res.json({ success: true, user: publicUser(user) });
  });

  app.post('/api/auth/logout', async (req, res) => {
    const token = cookieValue(req,COOKIE);
    const db = getPool();
    if (token) {
      if (!db || !schemaReady) return res.status(503).json({ success:false, error:'Session revocation is temporarily unavailable. Please retry.' });
      try {
        const result = await db.query('UPDATE axi_auth_sessions SET revoked_at=NOW() WHERE token_hash=$1 AND revoked_at IS NULL',[tokenHash(token)]);
        if (!result.rowCount) {
          clearCookie(res,COOKIE);
          return res.json({success:true});
        }
      } catch (error) {
        console.error('[Axi auth] logout revoke failed:',error);
        return res.status(503).json({success:false,error:'The session could not be securely revoked. Please retry.'});
      }
    }
    clearCookie(res,COOKIE);
    return res.json({success:true});
  });

  /**
   * The redirect URI this deployment sends to Google.
   *
   * Google matches this string byte-for-byte, so it is not a formatting
   * detail. Probing this OAuth client directly shows that the trailing-slash
   * form reaches the account picker while the form without it returns
   * "Access blocked: This app's request is invalid". The trailing slash is
   * therefore the default, because a redirect URI that Google refuses makes
   * Google sign-in impossible.
   *
   * GOOGLE_REDIRECT_URI remains an exact override for anyone who registers a
   * different shape, and GOOGLE_REDIRECT_URI_TRAILING_SLASH=0 restores the
   * slashless form without a code change.
   */
  const googleRedirectUri = (base: string): string => {
    const explicit = String(process.env.GOOGLE_REDIRECT_URI || '').trim();
    if (explicit) return explicit;
    const flag = String(process.env.GOOGLE_REDIRECT_URI_TRAILING_SLASH || '').toLowerCase();
    const suffix = (flag === '0' || flag === 'false' || flag === 'no')
      ? '/api/auth/google/callback'
      : '/api/auth/google/callback/';
    return `${base}${suffix}`;
  };

  /*
   * The OAuth state carries its own verifier, signed with the client secret.
   *
   * Relying on the cookie alone made this flow fragile: mobile browsers, in-app
   * webviews and privacy modes routinely drop a cookie set on a redirect, so the
   * customer is bounced with "session expired" through no fault of their own.
   * Encoding the nonce and the PKCE verifier in the state, then signing them,
   * keeps the security property -- an attacker cannot forge one without the
   * secret, and it is single-use because it is bound to a code Google accepts
   * only once -- while removing the dependency on a cookie surviving a
   * cross-site round trip.
   */
  const stateSecret = () => String(process.env.GOOGLE_CLIENT_SECRET || '');
  const signState = (payload: string) =>
    crypto.createHmac('sha256', stateSecret()).update(payload).digest('base64url').slice(0, 43);
  const encodeState = (nonce: string, verifier: string) => {
    const payload = Buffer.from(JSON.stringify({ n: nonce, v: verifier })).toString('base64url');
    return `${payload}.${signState(payload)}`;
  };
  /** Returns the embedded values only when the signature is ours. */
  const decodeState = (state: string): { nonce: string; verifier: string } | null => {
    const [payload, signature] = String(state || '').split('.');
    if (!payload || !signature || !stateSecret()) return null;
    const expected = signState(payload);
    if (signature.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (!parsed?.n || !parsed?.v) return null;
      return { nonce: String(parsed.n), verifier: String(parsed.v) };
    } catch { return null; }
  };

  app.get('/api/auth/google/start', (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const base = String(process.env.APP_URL || 'https://axitrades.com').replace(/\/+$/,'');
    const redirectUri = googleRedirectUri(base);
    if (!clientId || !clientSecret) return res.redirect(302,'/login?error=google_unavailable');
    const nonce = crypto.randomBytes(24).toString('hex');
    const verifier = crypto.randomBytes(48).toString('base64url').slice(0,64);
    const state = encodeState(nonce, verifier);
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const callback = redirectUri;
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id',clientId); url.searchParams.set('redirect_uri',callback);
    url.searchParams.set('response_type','code'); url.searchParams.set('scope','openid email profile');
    url.searchParams.set('state',state); url.searchParams.set('code_challenge',challenge);
    url.searchParams.set('code_challenge_method','S256'); url.searchParams.set('prompt','select_account');
    setCookie(res,STATE_COOKIE,state,600); setCookie(res,STATE_COOKIE+'_verifier',verifier,600);
    return res.redirect(302,url.toString());
  });

  /**
   * Google sign-in preflight.
   *
   * "redirect_uri_mismatch" is by far the most common failure, and it cannot be
   * detected from inside the app: Google rejects the request before any callback
   * arrives, so the user sees an Access blocked page and our client never gets
   * an error to display. This endpoint reports exactly which redirect URI this
   * deployment sends, so it can be compared against the Google Cloud console.
   * It never returns or derives any secret.
   */
  app.get('/api/auth/google/diagnostic', requireAdmin as any, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const clientId = String(process.env.GOOGLE_CLIENT_ID || '');
    const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '');
    const appUrl = String(process.env.APP_URL || 'https://axitrades.com').replace(/\/+$/, '');
    const override = String(process.env.GOOGLE_REDIRECT_URI || '').trim();
    const redirectUri = googleRedirectUri(appUrl);
    let clientIdHost: string | null = null;
    try { clientIdHost = clientId.endsWith('.apps.googleusercontent.com') ? 'google' : 'unrecognised'; } catch { clientIdHost = null; }
    res.json({
      configured: Boolean(clientId && clientSecret),
      clientIdSuffix: clientId ? clientId.slice(-40) : null,
      clientIdLooksValid: Boolean(clientId) && clientIdHost === 'google',
      secretConfigured: Boolean(clientSecret),
      appUrl,
      redirectUriOverride: override || null,
      redirectUri,
      alternativeForm: redirectUri.endsWith('/')
        ? redirectUri.replace(/\/$/, '')
        : `${redirectUri}/`,
      trailingSlashSwitch: String(process.env.GOOGLE_REDIRECT_URI_TRAILING_SLASH || '') || null,
      /*
       * Google matches this string byte-for-byte. The slashless form is rejected
       * for this OAuth client with "Access blocked: This app's request is
       * invalid", while the trailing-slash form reaches the account picker.
       * An explicit GOOGLE_REDIRECT_URI wins over the corrected default, so a
       * stale value in the dashboard silently reintroduces the failure.
       */
      overrideIsKnownRejectedForm: Boolean(override) && !override.endsWith('/'),
      warning: Boolean(override) && !override.endsWith('/')
        ? 'GOOGLE_REDIRECT_URI is set to the slashless form, which this OAuth client rejects. Set it to the trailing-slash form, or unset it to use the corrected default.'
        : null,
      // The exact string that must appear in the OAuth client's
      // "Authorized redirect URIs". Byte-for-byte: scheme, host, path, and no
      // trailing slash after /callback.
      mustBeRegisteredInGoogleCloud: redirectUri,
      hint: 'Google Cloud Console -> APIs & Services -> Credentials -> your OAuth 2.0 Client ID -> Authorized redirect URIs. Add the exact URI above. Changes can take a few minutes to apply.',
      /*
       * The decisive field when sign-in fails after the account picker. Common
       * values and what they mean:
       *   invalid_grant        - the code was already used, or expired (10 min)
       *   redirect_uri_mismatch- the URI sent differs from the registered one
       *   invalid_client       - wrong or rotated client secret
       *   unsupported_grant_type / invalid_request - malformed exchange
       */
      lastExchangeError,
      stateMode: 'signed-state (survives a dropped cookie) with cookie fallback',
    });
  });

  app.get(['/api/auth/google/callback', '/api/auth/google/callback/'], async (req, res) => {
    const base = String(process.env.APP_URL || 'https://axitrades.com').replace(/\/+$/,'');
    const redirectUri = googleRedirectUri(base);
    const fail = (code: string, detail = '') => {
      clearCookie(res,STATE_COOKIE); clearCookie(res,STATE_COOKIE+'_verifier');
      if (detail) console.error('[google-oauth] callback_rejected', JSON.stringify({ code, detail: detail.slice(0, 200), redirectUri }));
      return res.redirect(302,`${base}/login?error=${encodeURIComponent(code)}`);
    };
    const clientId = process.env.GOOGLE_CLIENT_ID, clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const state = String(req.query.state || '');
    const expected = cookieValue(req,STATE_COOKIE);
    const verifier = cookieValue(req,STATE_COOKIE+'_verifier');
    const code = String(req.query.code || '');
    if (req.query.error) return fail('google_cancelled');
    if (!clientId || !clientSecret) return fail('google_unavailable', 'credentials missing at callback');
    if (!code) return fail('google_exchange', 'no authorization code returned');

    /*
     * Two acceptable proofs of provenance, in order of preference.
     *
     *  1. The signed state blob. Self-contained, so it works when the browser
     *     dropped the cookie on the way out to Google -- which is the failure
     *     customers were actually hitting.
     *  2. The original cookie comparison, still honoured so an in-flight login
     *     started before this deploy does not break.
     *
     * Either way the value must be one we issued: a forged state fails the HMAC.
     */
    const signed = decodeState(state);
    const cookieMatches = Boolean(expected && verifier && state) && safeEqual(Buffer.from(state), Buffer.from(expected));
    if (!signed && !cookieMatches) {
      return fail('google_state', `state rejected (signed=${Boolean(signed)}, cookie=${Boolean(expected)}, verifier=${Boolean(verifier)})`);
    }
    const codeVerifier = signed ? signed.verifier : String(verifier);
    let oauthStage = 'token_exchange';
    try {
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,code,grant_type:'authorization_code',redirect_uri:redirectUri,code_verifier:codeVerifier})});
      let tokenData: {access_token?:string; error?:string; error_description?:string} = {};
      try {
        tokenData = await tokenResponse.json() as typeof tokenData;
      } catch {
        console.error('[google-oauth] token_exchange_response_parse_failed', JSON.stringify({
          status: tokenResponse.status,
          statusText: tokenResponse.statusText,
          redirectUri,
          requestId: String(req.headers['x-request-id'] || req.headers['x-render-request-id'] || '').slice(0, 100) || null,
        }));
        return fail('google_exchange');
      }
      if (!tokenResponse.ok || !tokenData.access_token) {
        /*
         * Remember only Google's bounded error identifier so a failing exchange
         * can be diagnosed from /api/auth/google/diagnostic without reading logs.
         * Never the code, secret, tokens or the raw description.
         */
        lastExchangeError = {
          at: new Date().toISOString(),
          status: tokenResponse.status,
          error: /^[a-zA-Z0-9_.-]{1,80}$/.test(String(tokenData.error || '')) ? String(tokenData.error) : 'unspecified',
          redirectUri,
        };
        // Log only Google's bounded error identifier and HTTP metadata. Never log
        // authorization codes, client secrets, tokens, cookies, or raw descriptions.
        const safeError = /^[a-zA-Z0-9_.-]{1,80}$/.test(String(tokenData.error || ''))
          ? String(tokenData.error)
          : 'unspecified';
        console.error('[google-oauth] token_exchange_rejected', JSON.stringify({
          status: tokenResponse.status,
          statusText: tokenResponse.statusText,
          error: safeError,
          hasErrorDescription: Boolean(tokenData.error_description),
          redirectUri,
          requestId: String(req.headers['x-request-id'] || req.headers['x-render-request-id'] || '').slice(0, 100) || null,
        }));
        return fail('google_exchange');
      }
      oauthStage = 'profile_lookup';
      const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:`Bearer ${tokenData.access_token}`}});
      if (!profileResponse.ok) return fail('google_profile');
      const profile = await profileResponse.json() as {sub?:string,email?:string,email_verified?:boolean,given_name?:string,family_name?:string,name?:string};
      if (!profile.sub || !profile.email || profile.email_verified !== true) return fail('google_email_unverified');
      const db = getPool();
      if (!db || !schemaReady) return fail('service_unavailable');
      const email = profile.email.trim().toLowerCase();
      let googleAccountCreated = false;
      const client = await db.connect();
      try {
        await client.query('BEGIN');
        let result = await client.query('SELECT * FROM axi_users WHERE google_subject=$1 OR lower(email)=lower($2) ORDER BY CASE WHEN google_subject=$1 THEN 0 ELSE 1 END LIMIT 1 FOR UPDATE',[profile.sub,email]);
        let user = result.rows[0];
        const linkDecision = decideGoogleIdentityLink(user ? { google_subject: user.google_subject, password_hash: user.password_hash } : null, profile.sub);
        if (linkDecision === 'link_required') { await client.query('ROLLBACK'); return fail('google_link_required'); }
        if (user && (accountDisabled(user.status) || user.allow_login === false || String(user.session_status || 'ACTIVE').toUpperCase() !== 'ACTIVE')) { await client.query('ROLLBACK'); return fail('account_inactive'); }
        if (!user) {
          googleAccountCreated = true;
          const id = crypto.randomUUID();
          const inserted = await client.query(
            `INSERT INTO axi_users(id,email,name,phone,country,status,verification_status,kyc_status,balance,demo_balance,provider,registered_at,last_active,updated_at,password_hash,google_subject,email_verified,role)
             VALUES($1,$2,$3,'','','Pending','Pending','NOT_STARTED',0,100000,'Google OAuth',NOW(),NOW(),NOW(),NULL,$4,TRUE,'user') RETURNING *`,
            [id,email,String(profile.name || email.split('@')[0]).slice(0,200),profile.sub]
          );
          user = inserted.rows[0];
        } else {
          const linked = await client.query(`UPDATE axi_users SET google_subject=$1,email_verified=TRUE,provider=CASE WHEN password_hash IS NOT NULL THEN 'Google OAuth + Password' ELSE 'Google OAuth' END,last_active=NOW(),updated_at=NOW() WHERE id=$2 RETURNING *`,[profile.sub,user.id]);
          user = linked.rows[0];
        }
        /*
         * Google sign-in must honour the account's second factor exactly as
         * password sign-in does. Previously a user with MFA enabled could be
         * signed in by Google alone, which nullified the protection entirely.
         */
        if (user.mfa_enabled) {
          await client.query('ROLLBACK');
          const ticket = signMfaTicket(user.id);
          res.cookie(MFA_TICKET_COOKIE, ticket, {
            httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax',
            maxAge: MFA_TICKET_MS, path: '/',
          });
          return res.redirect(302, `${base}/login?mfa=google&ticket=${encodeURIComponent(ticket)}`);
        }
        await createSession(client,user.id,user.role || 'user',req,res);
        await client.query('INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,$2,$3,$4,$5::jsonb)',[email,linkDecision === 'link' ? 'USER_GOOGLE_LINKED' : 'USER_GOOGLE_LOGIN',user.id,email,JSON.stringify({provider:'Google OAuth',emailVerified:true,linkDecision})]);
        await client.query('COMMIT');
      } catch(error) {
        await client.query('ROLLBACK').catch(()=>{});
        clearCookie(res,COOKIE);
        console.error('[Axi auth] Google sign-in failed:',error);
        return fail('google_signin_failed');
      } finally { client.release(); }
      if (googleAccountCreated) {
        void sendAxiBrandedEmail(email,'Welcome to AxiTrades',{
          event:'welcome',eyebrow:'Account',title:'Welcome to AxiTrades',
          preheader:'Your Google sign-in created an AxiTrades account.',
          intro:'Your AxiTrades account has been created with Google sign-in. Complete the required account verification before funding or trading can be enabled.',
          firstName:profile.given_name || String(profile.name || '').trim().split(/\s+/)[0] || null,
          rows:[['Next step','Complete account verification'],['Account status','Pending verification'],['MT4 / MT5 login','Issued by our partner broker when your account is activated']],
          cta:{label:'Open your account',path:'/dashboard'},
          note:'Funding and trading availability depends on account verification and the connected execution venue. Your MT4/MT5 trading login is issued separately by our partner broker once your account is activated — you will never be asked for your MetaTrader password on AxiTrades.'
        }).catch(error => console.error('[Axi auth] Google welcome email failed:',error));
      }
      void sendAxiBrandedEmail(email,'New Google sign-in to your AxiTrades account',{
        event:'sign_in',eyebrow:'Security',title:'New sign-in to your account',
        preheader:'A Google sign-in to your AxiTrades account was recorded.',
        intro:'A Google sign-in to your account was completed successfully.',
        firstName:profile.given_name || null,
        rows:[['Time',new Date().toISOString()],['Provider','Google']],
        cta:{label:'Review account',path:'/profile'},
        note:'If this was not you, reset your password and contact support.'
      }).catch(error => console.error('[Axi auth] Google sign-in notification failed:',error));
      clearCookie(res,STATE_COOKIE); clearCookie(res,STATE_COOKIE+'_verifier');
      return res.redirect(302,'/dashboard');
    } catch(error) {
      const err = error as NodeJS.ErrnoException;
      const safeCode = /^[A-Z0-9_]{1,40}$/i.test(String(err?.code || '')) ? String(err.code) : 'unspecified';
      console.error('[google-oauth] request_failed', JSON.stringify({
        stage: oauthStage,
        errorName: err?.name || 'Error',
        errorCode: safeCode,
        requestId: String(req.headers['x-request-id'] || req.headers['x-render-request-id'] || '').slice(0, 100) || null,
      }));
      return fail('google_signin_failed');
    }
  });

  app.get('/api/user/payment-methods', requireAuth as any, async (req: any, res) => {
    const db = getPool();
    if (!db || !schemaReady) return res.status(503).json({ error:'Payment account storage is unavailable.' });
    try {
      const result = await db.query("SELECT COALESCE(profile_data->'paymentMethods','[]'::jsonb) AS methods FROM axi_users WHERE id=$1",[String(req.user?.uid || '')]);
      if (!result.rows[0]) return res.status(404).json({ error:'Account not found.' });
      return res.set('Cache-Control','no-store').json({ success:true, paymentMethods:Array.isArray(result.rows[0].methods) ? result.rows[0].methods : [] });
    } catch (error) {
      console.error('[Axi auth] payment account read failed:',error);
      return res.status(503).json({ error:'Payment accounts could not be loaded.' });
    }
  });

  app.post('/api/user/payment-methods', requireAuth as any, async (req: any, res) => {
    const db = getPool();
    if (!db || !schemaReady) return res.status(503).json({ error:'Payment account storage is unavailable.' });
    const body = req.body || {};
    const type = ['bank','card','wallet','crypto'].includes(String(body.type)) ? String(body.type) : '';
    const bankName = typeof body.bankName === 'string' ? body.bankName.trim().slice(0,100) : '';
    const holderName = typeof body.holderName === 'string' ? body.holderName.trim().slice(0,120) : '';
    const masked = typeof body.accountNumberMasked === 'string' ? body.accountNumberMasked.trim().slice(0,40) : '';
    const currency = ['USD','EUR','GBP','NGN'].includes(String(body.currency)) ? String(body.currency) : 'USD';
    if (!type || !bankName || !masked || /\d{5,}/.test(masked.replace(/[•*\s-]/g,''))) return res.status(400).json({ error:'Enter a valid payment account and only a masked account identifier.' });
    const method = { id:crypto.randomUUID(), type, bankName, holderName, accountNumberMasked:masked, currency, isPrimary:Boolean(body.isPrimary), createdAt:new Date().toISOString() };
    try {
      const result = await db.query(
        "UPDATE axi_users SET profile_data=jsonb_set(COALESCE(profile_data,'{}'::jsonb),'{paymentMethods}',COALESCE(profile_data->'paymentMethods','[]'::jsonb) || $1::jsonb,TRUE),updated_at=NOW() WHERE id=$2 RETURNING profile_data->'paymentMethods' AS methods",
        [JSON.stringify([method]),String(req.user?.uid || '')]
      );
      if (!result.rows[0]) return res.status(404).json({ error:'Account not found.' });
      return res.status(201).json({ success:true, paymentMethod:method, paymentMethods:result.rows[0].methods });
    } catch (error) {
      console.error('[Axi auth] payment account save failed:',error);
      return res.status(503).json({ error:'Payment account could not be saved.' });
    }
  });

  app.delete('/api/user/payment-methods/:id', requireAuth as any, async (req: any, res) => {
    const db = getPool();
    if (!db || !schemaReady) return res.status(503).json({ error:'Payment account storage is unavailable.' });
    try {
      const result = await db.query(
        "UPDATE axi_users SET profile_data=jsonb_set(COALESCE(profile_data,'{}'::jsonb),'{paymentMethods}',COALESCE((SELECT jsonb_agg(item) FROM jsonb_array_elements(COALESCE(profile_data->'paymentMethods','[]'::jsonb)) item WHERE item->>'id'<>$1),'[]'::jsonb),TRUE),updated_at=NOW() WHERE id=$2 RETURNING profile_data->'paymentMethods' AS methods",
        [String(req.params.id),String(req.user?.uid || '')]
      );
      if (!result.rows[0]) return res.status(404).json({ error:'Account not found.' });
      return res.json({ success:true, paymentMethods:result.rows[0].methods });
    } catch (error) {
      console.error('[Axi auth] payment account removal failed:',error);
      return res.status(503).json({ error:'Payment account could not be removed.' });
    }
  });

  app.patch('/api/user/profile', requireAuth as any, async (req: any, res) => {
    const identity = req.user || {};
    const db = getPool();
    if (!db || !schemaReady) return res.status(503).json({ error: 'Profile storage is unavailable.' });
    const userId = String(identity.uid || '');
    const firstName = typeof req.body?.firstName === 'string' ? req.body.firstName.trim().slice(0,100) : '';
    const lastName = typeof req.body?.lastName === 'string' ? req.body.lastName.trim().slice(0,100) : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0,40) : '';
    const country = typeof req.body?.country === 'string' ? req.body.country.trim().slice(0,100) : '';
    const language = typeof req.body?.language === 'string' ? req.body.language.trim().slice(0,12) : 'en';
    const timezone = typeof req.body?.timezone === 'string' ? req.body.timezone.trim().slice(0,80) : 'UTC';
    const name = `${firstName} ${lastName}`.trim();
    if (!name) return res.status(400).json({ error: 'Enter your first and last name.' });
    if (req.body?.email && String(req.body.email).trim().toLowerCase() !== String(identity.email || '').toLowerCase()) {
      return res.status(409).json({ error: 'Email changes require a separate verified email-change process.' });
    }
    try {
      const result = await db.query(
        `UPDATE axi_users SET name=$1,phone=$2,country=$3,profile_data=profile_data || $4::jsonb,updated_at=NOW()
         WHERE id=$5 RETURNING *`,
        [name,phone,country,JSON.stringify({language,timezone}),userId]
      );
      if (!result.rows[0]) return res.status(404).json({ error: 'Account not found.' });
      await db.query('INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,$2,$3,$4,$5::jsonb)',
        [String(identity.email || ''),'USER_PROFILE_UPDATED',userId,String(identity.email || ''),JSON.stringify({fields:['name','phone','country','language','timezone']})]);
      return res.json({ success:true, user:publicUser(result.rows[0]) });
    } catch (error) {
      console.error('[Axi auth] profile update failed:',error);
      return res.status(503).json({ error:'Profile could not be saved. Please retry.' });
    }
  });

  app.post('/api/auth/verification/resend', requireAuth as any, async (req: any, res) => {
    const identity = req.user || {};
    const db = getPool();
    if (!db || !schemaReady) return res.status(503).json({ error: 'Email verification is temporarily unavailable.' });
    if (!rateLimit('verification-resend:' + String(identity.uid || ''), 3, 60 * 60_000)) return res.status(429).json({ error: 'Please wait before requesting another verification email.' });
    const found = await db.query('SELECT id,email,name,email_verified FROM axi_users WHERE id=$1 LIMIT 1',[String(identity.uid || '')]);
    const user = found.rows[0];
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    if (user.email_verified) return res.json({ verified: true, message: 'Your email address is already verified.' });
    const sent = await issueEmailVerification(db,user);
    if (!sent) return res.status(503).json({ error: 'Verification email could not be delivered. Please try again later.' });
    return res.json({ verified: false, message: 'A verification link has been sent to your registered email address.' });
  });

  app.post('/api/auth/verification/confirm', async (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    if (token.length < 32 || token.length > 128) return res.status(400).json({ error: 'The verification link is invalid or expired.' });
    const db = getPool();
    if (!db || !schemaReady) return res.status(503).json({ error: 'Email verification is temporarily unavailable.' });
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query('SELECT t.id,t.user_id,t.expires_at,t.used_at FROM axi_email_verification_tokens t WHERE t.token_hash=$1 LIMIT 1 FOR UPDATE',[tokenHash(token)]);
      const record = found.rows[0];
      if (!record || record.used_at || new Date(record.expires_at).getTime() <= Date.now()) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: 'The verification link is invalid or expired.' });
      }
      await client.query('UPDATE axi_users SET email_verified=TRUE,updated_at=NOW() WHERE id=$1',[record.user_id]);
      await client.query('UPDATE axi_email_verification_tokens SET used_at=NOW() WHERE id=$1',[record.id]);
      await client.query('INSERT INTO axi_audit_logs(actor,action,target_user_id,metadata) VALUES($1,$2,$3,$4::jsonb)',[String(record.user_id),'USER_EMAIL_VERIFIED',String(record.user_id),JSON.stringify({method:'email_link'})]);
      await client.query('COMMIT');
      return res.json({ success: true, message: 'Your email address has been verified.' });
    } catch (error) {
      await client.query('ROLLBACK').catch(()=>{});
      console.error('[Axi auth] email verification failed:',error);
      return res.status(503).json({ error: 'Email verification could not be completed. Please try again.' });
    } finally { client.release(); }
  });

  app.post('/api/auth/password-reset/request', async (req, res) => {
    const startedAt = Date.now();
    const generic = { ok: true, message: 'If an account exists for this email, a reset code has been sent.' };
    const reply = async () => {
      await waitForResetResponseFloor(startedAt);
      return res.setHeader('Cache-Control', 'no-store').json(generic);
    };
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
    const ipAllowed = rateLimit('password-reset-ip:' + clientIp(req), 5, 60 * 60_000);
    const emailAllowed = !validEmail || rateLimit('password-reset-email:' + resetEmailBucket(email), 3, 60 * 60_000);
    if (!validEmail || !ipAllowed || !emailAllowed || !schemaReady) return reply();

    const db = getPool();
    if (!db) return reply();
    try {
      const found = await db.query('SELECT id,email,name FROM axi_users WHERE lower(email)=lower($1) LIMIT 1', [email]);
      const user = found.rows[0];
      if (!user) return reply();

      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
      const codeHash = resetCodeHash(code);
      await db.query('DELETE FROM axi_password_reset_tokens WHERE user_id=$1 AND used_at IS NULL', [user.id]);
      await db.query("INSERT INTO axi_password_reset_tokens(id,user_id,code_hash,expires_at) VALUES($1,$2,$3,NOW()+INTERVAL '15 minutes')", [crypto.randomUUID(), user.id, codeHash]);

      // Do not let the mail provider's response time reveal whether an account
      // exists. Delivery failure removes the unusable token after the same
      // generic response has been sent.
      void sendAxiBrandedEmail(user.email, 'Axi Trades password reset code', {
        event: 'password_reset', eyebrow: 'Security', title: 'Reset your password',
        preheader: 'Use this one-time code to choose a new password.',
        intro: 'Enter this code on the password reset screen to choose a new password.',
        firstName: String(user.name || '').trim().split(/\s+/)[0] || null,
        code,
        note: 'This code expires in 15 minutes and can only be used once. If you did not request it, ignore this email; your password remains unchanged.'
      }).catch(async error => {
        await db.query('DELETE FROM axi_password_reset_tokens WHERE user_id=$1 AND code_hash=$2', [user.id, codeHash]).catch(() => undefined);
        console.error('[Axi auth] password reset email delivery failed.');
      });
      return reply();
    } catch (error) {
      console.error('[Axi auth] password reset request could not be processed.');
      return reply();
    }
  });

  app.post('/api/auth/password-reset/complete', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const password = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const invalid = () => res.status(400).setHeader('Cache-Control', 'no-store').json({ error: 'Invalid or expired reset code.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !isValidPasswordResetCode(code) || password.length < 8 || password.length > 128) return invalid();
    if (!rateLimit('password-reset-complete-ip:' + clientIp(req), 10, 60 * 60_000)
      || !rateLimit('password-reset-complete-email:' + resetEmailBucket(email), 6, 60 * 60_000)) return invalid();
    const db = getPool();
    if (!db || !schemaReady) return res.status(503).setHeader('Cache-Control', 'no-store').json({ error: 'Password recovery is temporarily unavailable.' });
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query('SELECT t.*,u.id AS account_id,u.email,u.name FROM axi_password_reset_tokens t JOIN axi_users u ON u.id=t.user_id WHERE lower(u.email)=lower($1) AND t.used_at IS NULL ORDER BY t.created_at DESC LIMIT 1 FOR UPDATE', [email]);
      const record = found.rows[0];
      const candidate = resetCodeHash(code);
      const expected = record ? Buffer.from(String(record.code_hash || ''), 'hex') : Buffer.alloc(0);
      const valid = Boolean(record && Number(record.attempts) < 5 && new Date(record.expires_at).getTime() > Date.now() && safeEqual(Buffer.from(candidate), expected));
      if (!valid) {
        if (record && Number(record.attempts) < 5) await client.query('UPDATE axi_password_reset_tokens SET attempts=attempts+1 WHERE id=$1', [record.id]);
        await client.query('COMMIT');
        return invalid();
      }
      const passwordHash = await hashCustomerPassword(password);
      await client.query("UPDATE axi_users SET password_hash=$1,email_verified=TRUE,provider=CASE WHEN provider LIKE '%Google%' THEN provider ELSE 'Email / Password' END,updated_at=NOW() WHERE id=$2", [passwordHash, record.user_id]);
      await client.query('UPDATE axi_password_reset_tokens SET used_at=NOW() WHERE id=$1', [record.id]);
      await client.query('UPDATE axi_auth_sessions SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL', [record.user_id]);
      await client.query('COMMIT');
      void sendAxiBrandedEmail(record.email, 'Your AxiTrades password was changed', {
        event: 'password_changed', eyebrow: 'Security', title: 'Your password was changed',
        preheader: 'Your AxiTrades account password was changed.',
        intro: 'The password for your account was changed successfully.',
        firstName: String(record.name || '').trim().split(/\s+/)[0] || null,
        cta: { label: 'Review account security', path: '/profile' },
        note: 'All existing sessions were revoked. If you did not make this change, contact support immediately.'
      }).catch(() => console.error('[Axi auth] password-change notification failed.'));
      return res.setHeader('Cache-Control', 'no-store').json({ ok: true, message: 'Password updated. Sign in with your new password.' });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('[Axi auth] password reset failed.');
      return res.status(500).setHeader('Cache-Control', 'no-store').json({ error: 'Unable to reset the password.' });
    } finally { client.release(); }
  });
}
