import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { resolveCustomerSession } from './customerAuth';

const ADMIN_EMAILS = String(process.env.ADMIN_EMAILS || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean);
const ADMIN_EMAIL = String(process.env.ADMIN_EMAIL || ADMIN_EMAILS[0] || '').trim().toLowerCase();
const ADMIN_PASSWORD_HASH = String(process.env.ADMIN_PASSWORD_HASH || '');
const ADMIN_PASSWORD_SALT = String(process.env.ADMIN_PASSWORD_SALT || '');
const ADMIN_SESSION_SECRET = String(process.env.ADMIN_SESSION_SECRET || '');
const SESSION_TTL_SECONDS = 43200;

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a); const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function validPassword(password: string) {
  if (!ADMIN_PASSWORD_HASH || !ADMIN_PASSWORD_SALT) return false;
  return safeEqual(crypto.scryptSync(password, ADMIN_PASSWORD_SALT, 64).toString('hex'), ADMIN_PASSWORD_HASH);
}
function signature(payload: string) {
  if (!ADMIN_SESSION_SECRET) return '';
  return crypto.createHmac('sha256', ADMIN_SESSION_SECRET).update(payload).digest('base64url');
}
function allowedAdminEmails() { return ADMIN_EMAILS.length ? ADMIN_EMAILS : (ADMIN_EMAIL ? [ADMIN_EMAIL] : []); }

export function authenticateAdminCredentials(email: string, password: string) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  // Always perform the expensive password derivation when credentials are
  // configured, even for an unknown email, to reduce account-enumeration timing.
  const passwordMatches = validPassword(String(password || ''));
  if (!normalizedEmail || !allowedAdminEmails().includes(normalizedEmail) || !passwordMatches) return null;
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = Buffer.from(JSON.stringify({ email: normalizedEmail, exp }), 'utf8').toString('base64url');
  return payload + '.' + signature(payload);
}
export function verifyAdminSession(token: string) {
  if (!ADMIN_SESSION_SECRET || !token) return null;
  const [payload, suppliedSignature] = String(token).split('.');
  if (!payload || !suppliedSignature || !safeEqual(signature(payload), suppliedSignature)) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { email?: string; exp?: number };
    const email = String(value.email || '').toLowerCase();
    if (!allowedAdminEmails().includes(email) || Number(value.exp) <= Math.floor(Date.now() / 1000)) return null;
    return { email, exp: Number(value.exp) };
  } catch { return null; }
}
export function adminLoginConfigured() {
  return Boolean(allowedAdminEmails().length && ADMIN_PASSWORD_HASH && ADMIN_PASSWORD_SALT && ADMIN_SESSION_SECRET);
}
export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const match = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  const session = verifyAdminSession(match?.[1] || '');
  if (!session) return res.status(401).json({ error: 'Administrator authentication required' });
  (req as any).adminEmail = session.email;
  (req as any).admin = { email: session.email };
  return next();
}
export async function requireAdminForOperational(req: Request, res: Response, next: NextFunction) { return requireAdmin(req, res, next); }
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const session = await resolveCustomerSession(req);
    if (!session) return res.status(401).json({ error: 'Authentication required' });
    (req as any).user = { uid: session.uid, email: session.email, role: session.role, sessionId: session.sessionId, allow_login: session.allow_login, allow_trading: session.allow_trading, allow_deposits: session.allow_deposits, allow_withdrawals: session.allow_withdrawals, risk_status: session.risk_status, session_status: session.session_status, kyc_status: session.kyc_status };
    return next();
  } catch (error) {
    console.error('[Axi auth] session validation unavailable:', error instanceof Error ? error.message : error);
    return res.status(503).json({ error: 'Account authentication is temporarily unavailable.' });
  }
}
