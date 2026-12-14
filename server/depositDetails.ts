/**
 * Instant-transfer deposit details, requested by the customer and issued by an
 * administrator.
 *
 * Some funding rails do not have a permanent public account: the operator hands
 * each customer a reference for one transfer, which then expires. That is the
 * flow here, and it exists so a customer is never told "someone will email you"
 * while nothing is tracked.
 *
 * Shape of the exchange:
 *   1. Customer picks an instant-transfer method and asks for details.
 *   2. The request is stored as `requested` and appears in the admin queue.
 *   3. An administrator types the receiving details and issues them.
 *   4. The customer's page picks them up on its next poll and shows a countdown.
 *   5. Once expired the details are refused for new deposits, so an old account
 *      is never presented as current.
 *
 * Details are only ever shown while they are valid, and the expiry is enforced on
 * the server rather than hidden in the UI.
 */

import type { Express, Request, Response } from 'express';
import { requireAdmin, requireAuth } from './adminAuth';
import { sendAxiBrandedEmail } from '../emailService';
import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;
let pool: pg.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
    max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000,
  });
  return pool;
}

async function ensureSchema() {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    const d = db();
    if (!d) return;
    await d.query(`
      CREATE TABLE IF NOT EXISTS axi_deposit_detail_requests(
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL DEFAULT '',
        user_email TEXT NOT NULL DEFAULT '',
        method_key TEXT NOT NULL DEFAULT '',
        method_label TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'requested',
        details JSONB,
        issued_by TEXT,
        issued_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        decline_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS axi_detail_requests_status_idx ON axi_deposit_detail_requests(status, created_at ASC);
      CREATE INDEX IF NOT EXISTS axi_detail_requests_user_idx ON axi_deposit_detail_requests(user_id, method_key);
    `);
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

/** How long issued details stay usable. Short enough that stale accounts die. */
const DEFAULT_TTL_MINUTES = 120;

function shape(row: any) {
  if (!row) return null;
  const expiresAt = row.expires_at ? new Date(row.expires_at) : null;
  const live = row.status === 'issued' && (!expiresAt || expiresAt.getTime() > Date.now());
  return {
    id: row.id,
    methodKey: row.method_key,
    methodLabel: row.method_label,
    status: live ? 'issued' : row.status === 'issued' ? 'expired' : row.status,
    // Never hand out details whose window has closed.
    details: live ? (row.details || null) : null,
    issuedAt: row.issued_at || null,
    expiresAt: row.expires_at || null,
    declineReason: row.decline_reason || null,
    createdAt: row.created_at,
  };
}

function actorLabel(req: Request) {
  return String((req as any).adminEmail || 'admin');
}

export function registerDepositDetails(app: Express) {
  /**
   * The customer's view: their open request for one method, if any.
   * Polled by the page while it waits for an administrator to issue details.
   */
  app.get('/api/user/deposit-details', requireAuth, async (req: any, res: Response) => {
    const user = req.user || {};
    const methodKey = String(req.query.method || '').trim();
    if (!methodKey) return res.status(400).json({ success: false, error: 'A method is required.' });
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Deposit details are unavailable. No funds have been moved.' });
    try {
      await ensureSchema();
      const { rows } = await d.query(
        `SELECT * FROM axi_deposit_detail_requests
         WHERE user_id=$1 AND method_key=$2
         ORDER BY created_at DESC LIMIT 1`,
        [String(user.uid || ''), methodKey],
      );
      return res.set('Cache-Control', 'no-store').json({ success: true, request: shape(rows[0]) });
    } catch (error: any) {
      console.error('[deposit-details] customer read failed:', error?.message || error);
      return res.status(503).json({ success: false, error: 'Deposit details could not be loaded.' });
    }
  });

  /**
   * Customer asks for details. Idempotent while a request is still open: pressing
   * the button twice must not create two queues for an operator to work through.
   */
  app.post('/api/user/deposit-details/request', requireAuth, async (req: any, res: Response) => {
    const user = req.user || {};
    const methodKey = String(req.body?.method || '').trim().slice(0, 80);
    const methodLabel = String(req.body?.methodLabel || methodKey).trim().slice(0, 120);
    if (!methodKey) return res.status(400).json({ success: false, error: 'A method is required.' });
    if (user.allow_deposits === false) return res.status(403).json({ success: false, error: 'Deposits are not enabled for this account.' });
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Deposit details are unavailable. No funds have been moved.' });
    try {
      await ensureSchema();
      const open = await d.query(
        `SELECT * FROM axi_deposit_detail_requests
         WHERE user_id=$1 AND method_key=$2 AND status IN ('requested','issued')
         ORDER BY created_at DESC LIMIT 1`,
        [String(user.uid || ''), methodKey],
      );
      if (open.rows[0]) {
        const existing = shape(open.rows[0]);
        // An expired issuance is not worth reusing; fall through and request again.
        if (existing.status !== 'expired') {
          return res.json({ success: true, reused: true, request: existing });
        }
      }
      const id = 'DDR-' + crypto.randomUUID().toUpperCase();
      const inserted = await d.query(
        `INSERT INTO axi_deposit_detail_requests(id,user_id,user_email,method_key,method_label,status)
         VALUES($1,$2,$3,$4,$5,'requested') RETURNING *`,
        [id, String(user.uid || ''), String(user.email || '').toLowerCase(), methodKey, methodLabel],
      );
      return res.status(201).json({ success: true, reused: false, request: shape(inserted.rows[0]) });
    } catch (error: any) {
      console.error('[deposit-details] request failed:', error?.message || error);
      return res.status(503).json({ success: false, error: 'The request could not be recorded.' });
    }
  });

  /** Admin queue: everything waiting for details to be typed in. */
  app.get('/api/admin/deposit-details/pending', requireAdmin, async (_req: Request, res: Response) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
    try {
      await ensureSchema();
      const { rows } = await d.query(
        `SELECT * FROM axi_deposit_detail_requests
         WHERE status='requested'
         ORDER BY created_at ASC`,
      );
      return res.set('Cache-Control', 'no-store').json({
        success: true,
        requests: rows.map((r: any) => ({
          id: r.id, userEmail: r.user_email, userId: r.user_id,
          methodKey: r.method_key, methodLabel: r.method_label,
          requestedAt: r.created_at,
        })),
      });
    } catch (error: any) {
      console.error('[deposit-details] admin read failed:', error?.message || error);
      return res.status(503).json({ success: false, error: 'Requests could not be loaded.' });
    }
  });

  /**
   * Admin issues the receiving details. A label and at least one transferable
   * field are required, otherwise the customer would be shown an empty card.
   */
  app.post('/api/admin/deposit-details/:id/issue', requireAdmin, async (req: Request, res: Response) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
    const id = String(req.params.id || '');
    const details = req.body?.details && typeof req.body.details === 'object' ? req.body.details : {};
    const clean: Record<string, string> = {};
    for (const key of ['accountName', 'accountOrHandle', 'bankName', 'reference', 'note']) {
      const value = String(details?.[key] || '').trim().slice(0, 400);
      if (value) clean[key] = value;
    }
    if (!clean.accountOrHandle && !clean.reference) {
      return res.status(400).json({ success: false, error: 'Enter the receiving account or reference before issuing details.' });
    }
    const ttlMinutes = Math.min(1440, Math.max(5, Number(req.body?.ttlMinutes) || DEFAULT_TTL_MINUTES));
    try {
      await ensureSchema();
      const { rows } = await d.query(
        `UPDATE axi_deposit_detail_requests
         SET status='issued', details=$2::jsonb, issued_by=$3, issued_at=NOW(),
             expires_at=NOW() + ($4 || ' minutes')::interval, updated_at=NOW()
         WHERE id=$1 AND status='requested'
         RETURNING *`,
        [id, JSON.stringify(clean), actorLabel(req), String(ttlMinutes)],
      );
      if (!rows[0]) return res.status(409).json({ success: false, error: 'That request is no longer open.' });
      const row = rows[0];
      void sendAxiBrandedEmail(String(row.user_email || ''), 'Your AxiTrades deposit details are ready', {
        event: 'deposit_details_issued',
        eyebrow: 'Funding',
        title: 'Your transfer details are ready',
        preheader: `Details for your ${row.method_label || row.method_key} deposit are now available.`,
        intro: 'Your requested deposit details have been issued. Open your funding page to see the account to transfer to.',
        rows: [
          ['Method', String(row.method_label || row.method_key)],
          ['Valid until', new Date(row.expires_at).toUTCString()],
        ],
        cta: { label: 'View your deposit details', path: '/deposit' },
        note: 'These details expire. If they have lapsed before you send, request them again on the funding page rather than reusing an older account.',
      }).catch((error) => console.error('[deposit-details] issued email failed:', error));
      return res.json({ success: true, request: shape(row) });
    } catch (error: any) {
      console.error('[deposit-details] issue failed:', error?.message || error);
      return res.status(503).json({ success: false, error: 'Details could not be issued.' });
    }
  });

  /** Admin declines a request, with a reason the customer can read. */
  app.post('/api/admin/deposit-details/:id/decline', requireAdmin, async (req: Request, res: Response) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
    const reason = String(req.body?.reason || '').trim().slice(0, 300) || 'This route is not available for your account.';
    try {
      await ensureSchema();
      const { rows } = await d.query(
        `UPDATE axi_deposit_detail_requests
         SET status='declined', decline_reason=$2, updated_at=NOW()
         WHERE id=$1 AND status IN ('requested','issued')
         RETURNING *`,
        [String(req.params.id || ''), reason],
      );
      if (!rows[0]) return res.status(409).json({ success: false, error: 'That request is no longer open.' });
      return res.json({ success: true, request: shape(rows[0]) });
    } catch (error: any) {
      console.error('[deposit-details] decline failed:', error?.message || error);
      return res.status(503).json({ success: false, error: 'The request could not be declined.' });
    }
  });
}
