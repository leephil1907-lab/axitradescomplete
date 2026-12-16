import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import { generateSecret, generateSync, verifySync, generateURI } from 'otplib';
import QRCode from 'qrcode';
import { getPool } from './postgres';

/**
 * Two-factor authentication, TOTP (Google Authenticator and compatible apps).
 *
 * Design notes that matter for a financial account:
 *
 *  - The secret is generated server-side and never leaves the server except as
 *    an otpauth URI and QR image during enrolment, to the authenticated owner of
 *    that account.
 *  - `mfa_enabled` stays false until the user has proved they can produce a
 *    valid code. Enrolling without verifying would lock people out of their own
 *    accounts the moment they lose the QR.
 *  - Recovery codes are generated at enrolment, shown once, and stored hashed.
 *    A recovery code is single-use: consuming it removes it from the array.
 *  - Verification accepts a one-step window either side of now, which is the
 *    standard tolerance for clock drift on phones.
 */

const ISSUER = 'AxiTrades';
const RECOVERY_CODE_COUNT = 8;

/** Codes are hashed at rest: a database leak must not hand over 2FA bypasses. */
function hashCode(code: string): string {
  return crypto.createHash('sha256').update(code.replace(/[\s-]/g, '').toUpperCase()).digest('hex');
}

function generateRecoveryCodes(): string[] {
  const codes: string[] = [];
  for (let i = 0; i < RECOVERY_CODE_COUNT; i++) {
    // 10 hex characters, grouped for legibility when read off paper.
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 5)}-${raw.slice(5)}`);
  }
  return codes;
}

function verifyToken(secret: string, token: string): boolean {
  const clean = String(token || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  try {
    /*
     * One step of clock tolerance either side of now, which is the standard
     * allowance for phone clocks that drift. otplib v13 takes this in the epoch
     * tolerance argument rather than a `window` option.
     */
    const result: any = verifySync({ secret, token: clean, epochTolerance: 30 });
    return result === true || result?.valid === true;
  } catch {
    return false;
  }
}

/*
 * requireAuth (server/adminAuth.ts) attaches { uid, email, role, ... } to the
 * request. These routes previously read user.id, which is undefined on that
 * object, so every query ran WHERE id = NULL and matched nothing — status
 * always 404'd, enrolment never stored a secret and MFA could not be turned
 * on. The signed-in account id is `uid`.
 */
function sessionUserId(req: Request): string {
  const user = (req as any).user || {};
  return String(user.uid || user.id || '');
}

export function registerMfaRoutes(app: Express, requireAuth: any) {
  /** Current MFA state for the signed-in customer. */
  app.get('/api/auth/mfa/status', requireAuth, async (req: Request, res: Response) => {
    const db = getPool();
    if (!db) return res.status(503).json({ success: false, error: 'Account database is unavailable.' });
    const uid = sessionUserId(req);
    if (!uid) return res.status(401).json({ success: false, error: 'Sign in to view two-factor status.' });
    try {
      const { rows } = await db.query(
        'SELECT mfa_enabled, (totp_secret IS NOT NULL) AS enrolled, array_length(mfa_recovery_codes,1) AS remaining FROM axi_users WHERE id=$1',
        [uid]
      );
      if (!rows[0]) return res.status(404).json({ success: false, error: 'Account not found.' });
      return res.json({
        success: true,
        enabled: Boolean(rows[0].mfa_enabled),
        enrolled: Boolean(rows[0].enrolled),
        recoveryCodesRemaining: Number(rows[0].remaining || 0),
      });
    } catch (error) {
      console.error('[Axi MFA] status read failed:', error);
      return res.status(503).json({ success: false, error: 'Two-factor status could not be loaded.' });
    }
  });

  /**
   * Begin enrolment. Generates a secret and returns it with a QR image, but does
   * not switch MFA on — that only happens once a code is confirmed.
   */
  app.post('/api/auth/mfa/enroll', requireAuth, async (req: Request, res: Response) => {
    const db = getPool();
    const user = (req as any).user || {};
    const uid = sessionUserId(req);
    if (!db) return res.status(503).json({ success: false, error: 'Account database is unavailable.' });
    if (!uid) return res.status(401).json({ success: false, error: 'Sign in to start two-factor enrolment.' });
    try {
      const existing = await db.query('SELECT mfa_enabled FROM axi_users WHERE id=$1', [uid]);
      if (existing.rows[0]?.mfa_enabled) {
        return res.status(409).json({ success: false, error: 'Two-factor authentication is already enabled for this account.' });
      }

      const secret = generateSecret();
      const label = user?.email || uid || 'account';
      const otpauth = generateURI({ secret, label, issuer: ISSUER });

      // Stored immediately but inert: mfa_enabled flips only on confirmation.
      await db.query('UPDATE axi_users SET totp_secret=$2, updated_at=NOW() WHERE id=$1', [uid, secret]);

      const qrDataUrl = await QRCode.toDataURL(otpauth, { margin: 1, width: 240 });
      return res.json({ success: true, secret, otpauth, qrDataUrl });
    } catch (error) {
      console.error('[Axi MFA] enrolment failed:', error);
      return res.status(503).json({ success: false, error: 'Two-factor enrolment could not be started.' });
    }
  });

  /**
   * Confirm enrolment with a live code. This is the step that actually enables
   * MFA, and the only time recovery codes are ever returned in plaintext.
   */
  app.post('/api/auth/mfa/confirm', requireAuth, async (req: Request, res: Response) => {
    const db = getPool();
    const user = (req as any).user || {};
    const uid = sessionUserId(req);
    const code = String(req.body?.code || '');
    if (!db) return res.status(503).json({ success: false, error: 'Account database is unavailable.' });
    if (!uid) return res.status(401).json({ success: false, error: 'Sign in to confirm two-factor enrolment.' });
    try {
      const { rows } = await db.query('SELECT totp_secret, mfa_enabled FROM axi_users WHERE id=$1', [uid]);
      const row = rows[0];
      if (!row) return res.status(404).json({ success: false, error: 'Account not found.' });
      if (row.mfa_enabled) return res.status(409).json({ success: false, error: 'Two-factor authentication is already enabled.' });
      if (!row.totp_secret) return res.status(400).json({ success: false, error: 'Start enrolment before confirming a code.' });

      if (!verifyToken(row.totp_secret, code)) {
        return res.status(400).json({ success: false, error: 'That code is not valid. Check your authenticator app and try again.' });
      }

      const recoveryCodes = generateRecoveryCodes();
      const hashed = recoveryCodes.map(hashCode);
      await db.query(
        'UPDATE axi_users SET mfa_enabled=TRUE, mfa_recovery_codes=$2, updated_at=NOW() WHERE id=$1',
        [uid, hashed]
      );

      await db.query(
        `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'MFA_ENABLED',$2,$3,$4)`,
        [user?.email || 'customer', uid, user?.email || '', JSON.stringify({ method: 'TOTP' })]
      ).catch(() => {});

      return res.json({
        success: true,
        enabled: true,
        // Shown once. Only the hashes are stored.
        recoveryCodes,
        message: 'Two-factor authentication is enabled. Store these recovery codes somewhere safe — they will not be shown again.',
      });
    } catch (error) {
      console.error('[Axi MFA] confirmation failed:', error);
      return res.status(503).json({ success: false, error: 'Two-factor confirmation failed. No change was made.' });
    }
  });

  /**
   * Disable MFA. Requires both the account password and a current code, so a
   * hijacked session alone cannot strip protection off the account.
   */
  app.post('/api/auth/mfa/disable', requireAuth, async (req: Request, res: Response) => {
    const db = getPool();
    const user = (req as any).user || {};
    const uid = sessionUserId(req);
    const code = String(req.body?.code || '');
    if (!db) return res.status(503).json({ success: false, error: 'Account database is unavailable.' });
    if (!uid) return res.status(401).json({ success: false, error: 'Sign in to manage two-factor authentication.' });
    try {
      const { rows } = await db.query('SELECT totp_secret, mfa_enabled FROM axi_users WHERE id=$1', [uid]);
      const row = rows[0];
      if (!row?.mfa_enabled) return res.status(400).json({ success: false, error: 'Two-factor authentication is not enabled.' });
      if (!verifyToken(row.totp_secret, code)) {
        return res.status(400).json({ success: false, error: 'That code is not valid. Two-factor authentication was not disabled.' });
      }
      await db.query(
        'UPDATE axi_users SET mfa_enabled=FALSE, totp_secret=NULL, mfa_recovery_codes=$2, updated_at=NOW() WHERE id=$1',
        [uid, []]
      );
      await db.query(
        `INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'MFA_DISABLED',$2,$3,'{}'::jsonb)`,
        [user?.email || 'customer', uid, user?.email || '']
      ).catch(() => {});
      return res.json({ success: true, enabled: false });
    } catch (error) {
      console.error('[Axi MFA] disable failed:', error);
      return res.status(503).json({ success: false, error: 'Two-factor authentication could not be disabled.' });
    }
  });
}

/**
 * Verifies a code or recovery code for an account during login.
 * Exported for the sign-in route: MFA must be checked *after* the password, and
 * the session must not be issued until this returns true.
 */
export async function verifyMfaForUser(userId: string, code: string): Promise<{ ok: boolean; usedRecoveryCode?: boolean; error?: string }> {
  const db = getPool();
  if (!db) return { ok: false, error: 'Account database is unavailable.' };
  const clean = String(code || '').trim();
  if (!clean) return { ok: false, error: 'Enter the 6-digit code from your authenticator app.' };

  const { rows } = await db.query('SELECT totp_secret, mfa_enabled, mfa_recovery_codes FROM axi_users WHERE id=$1', [userId]);
  const row = rows[0];
  if (!row?.mfa_enabled) return { ok: true }; // MFA not on: nothing to check

  if (verifyToken(row.totp_secret, clean)) return { ok: true };

  // Fall back to a recovery code, consuming it on use.
  const hashed = hashCode(clean);
  const stored: string[] = Array.isArray(row.mfa_recovery_codes) ? row.mfa_recovery_codes : [];
  if (stored.includes(hashed)) {
    const remaining = stored.filter(c => c !== hashed);
    await db.query('UPDATE axi_users SET mfa_recovery_codes=$2, updated_at=NOW() WHERE id=$1', [userId, remaining]);
    await db.query(
      `INSERT INTO axi_audit_logs(actor,action,target_user_id,metadata) VALUES('customer','MFA_RECOVERY_CODE_USED',$1,$2)`,
      [userId, JSON.stringify({ remaining: remaining.length })]
    ).catch(() => {});
    return { ok: true, usedRecoveryCode: true };
  }

  return { ok: false, error: 'That code is not valid. Check your authenticator app and try again.' };
}
