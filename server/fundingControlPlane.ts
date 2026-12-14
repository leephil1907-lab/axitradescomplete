import type { Express, Request, Response } from 'express';
import { sendAxiBrandedEmail } from '../emailService';
import { requireAdmin, requireAuth } from './adminAuth';
import crypto from 'node:crypto';
import { verifyCryptoTransfer } from './chainVerify';
import pg from 'pg';

const { Pool } = pg;
let pool: pg.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
  return pool;
}

async function ensureSchema() {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    const d = db();
    if (!d) return;
    await d.query(`
      CREATE TABLE IF NOT EXISTS axi_funding_records(id TEXT PRIMARY KEY,user_id TEXT,user_email TEXT NOT NULL DEFAULT '',amount NUMERIC(20,8) NOT NULL DEFAULT 0,currency TEXT NOT NULL DEFAULT 'USD',method TEXT NOT NULL DEFAULT '',status TEXT NOT NULL DEFAULT 'Awaiting Admin Credit',external_reference TEXT,credited_by TEXT,credited_at TIMESTAMPTZ,proof_details JSONB NOT NULL DEFAULT '{}'::jsonb,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
      ALTER TABLE axi_funding_records ADD COLUMN IF NOT EXISTS proof_details JSONB NOT NULL DEFAULT '{}'::jsonb;
      ALTER TABLE axi_funding_records ADD COLUMN IF NOT EXISTS chain_verification JSONB;
      CREATE UNIQUE INDEX IF NOT EXISTS axi_funding_reference_unique_idx ON axi_funding_records(user_id,external_reference) WHERE external_reference IS NOT NULL AND external_reference <> '';
      CREATE INDEX IF NOT EXISTS axi_funding_pending_idx ON axi_funding_records(status, created_at ASC);
      CREATE INDEX IF NOT EXISTS axi_audit_target_idx ON axi_audit_logs(target_user_id, created_at DESC);
    `);
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

function actor(req: Request) { return String((req as any).adminEmail || 'admin'); }

function mapDeposit(row: any, user?: any) {
  return {
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    amount: Number(row.amount || 0),
    currency: row.currency || 'USD',
    method: row.method || '',
    status: row.status || 'Awaiting Admin Credit',
    stripeRef: row.external_reference || undefined,
    receivedAt: row.created_at,
    creditedByAdmin: row.status === 'Credited',
    proofDetails: row.proof_details || {},
    // The on-chain verdict, so the reviewer sees evidence rather than a claim.
    chainVerification: row.chain_verification || null,
    user: user ? { id: user.id, email: user.email, name: user.name, balance: Number(user.balance || 0) } : undefined
  };
}

export async function initFundingControlPlane() {
  if (!db()) return false;
  await ensureSchema();
  return true;
}

export function registerFundingControlPlane(app: Express) {
  // Customer-submitted bank/crypto transfer declarations enter the admin queue only.
  // This endpoint never changes the customer's balance; only the atomic admin credit route does.
  app.post('/api/funding/request', requireAuth, async (req: any, res) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'Funding records are unavailable. No request was submitted.' });
    const user = req.user || {};
    if (user.allow_deposits === false || String(user.risk_status || '').toUpperCase() === 'RESTRICTED') return res.status(403).json({ success: false, error: 'Deposits are not enabled for this account.' });
    const amount = Number(req.body?.amount);
    const method = String(req.body?.method || '').trim().slice(0, 100);
    const currency = String(req.body?.currency || 'USD').toUpperCase().slice(0, 8);
    if (!Number.isFinite(amount) || amount < 1 || amount > 100000000 || !method) return res.status(400).json({ success: false, error: 'Enter a valid deposit amount and payment method.' });
    const id = 'DEP-' + crypto.randomUUID().toUpperCase();
    const externalReference = String(req.body?.externalReference || '').trim().slice(0, 200) || null;
    const proofDetails = req.body?.proofDetails && typeof req.body.proofDetails === 'object' ? req.body.proofDetails : {};
    if (!externalReference && !String(proofDetails.senderName || '').trim()) return res.status(400).json({ success: false, error: 'A transfer reference or sender account name is required for manual verification.' });
    /*
     * Crypto declarations are checked against the chain before they are stored.
     *
     * The receiving address is read from the operator's stored config, keyed by
     * the method id the customer chose -- never from the request body. Otherwise
     * a customer could point the check at their own wallet and "prove" a payment
     * to themselves. The verdict is evidence for review: it does not credit
     * anything, it just means an administrator opens a record that says whether
     * the transfer exists, whether it paid us, and for how much.
     */
    let chainVerification: any = null;
    const looksCrypto = /crypto|btc|eth|usdt|usdc|sol|xrp|bnb|tron/i.test(
      `${method} ${String(req.body?.methodId || '')}`
    );
    if (looksCrypto && externalReference) {
      try {
        const requestedId = String(req.body?.methodId || '').trim();
        let expectedAddress: string | null = null;
        let expectedNetwork: string | null = null;
        if (requestedId) {
          const cfg = await d.query(
            "SELECT details FROM axi_payment_methods WHERE id=$1 OR (method_type='crypto' AND id=$1) LIMIT 1",
            [requestedId]
          );
          const details = cfg.rows[0]?.details || {};
          expectedAddress = String(details.address || details.walletAddress || '').trim() || null;
          expectedNetwork = String(details.network || '').trim() || null;
        }
        // Fall back to the row whose network the customer named, so a client that
        // only knows the network still gets checked against our own address.
        if (!expectedAddress) {
          const all = await d.query("SELECT id,details FROM axi_payment_methods WHERE method_type='crypto'");
          const wantNetwork = String(req.body?.proofDetails?.network || '').trim().toLowerCase();
          const match = all.rows.find((row: any) => {
            const det = row.details || {};
            return wantNetwork && String(det.network || '').trim().toLowerCase() === wantNetwork;
          });
          if (match) {
            expectedAddress = String(match.details?.address || match.details?.walletAddress || '').trim() || null;
            expectedNetwork = String(match.details?.network || '').trim() || null;
          }
        }
        chainVerification = await verifyCryptoTransfer({
          txid: externalReference,
          network: expectedNetwork || String(req.body?.proofDetails?.network || ''),
          expectedAddress,
        });
      } catch (error: any) {
        chainVerification = {
          status: 'error',
          detail: `Verification could not run: ${String(error?.message || 'unknown').slice(0, 160)}`,
        };
      }
    }

    try {
      const inserted = await d.query(
        "INSERT INTO axi_funding_records(id,user_id,user_email,amount,currency,method,status,external_reference,proof_details,chain_verification) VALUES($1,$2,$3,$4,$5,$6,'Awaiting Admin Verification',$7,$8::jsonb,$9::jsonb) RETURNING id,status,created_at",
        [id, String(user.uid || ''), String(user.email || '').trim().toLowerCase(), amount, currency, method, externalReference, JSON.stringify(proofDetails), chainVerification ? JSON.stringify(chainVerification) : null]
      );
      if (!inserted.rows[0]) return res.status(503).json({ success: false, error: 'Funding request was not saved.' });
      // Acknowledge receipt immediately. The customer otherwise gets no confirmation
      // that a transfer declaration was logged until an administrator reviews it,
      // which is exactly when they are most likely to email support asking if it
      // arrived. The wording is explicit that no balance has moved yet.
      void sendAxiBrandedEmail(String(user.email || ''), 'We received your AxiTrades deposit request', {
        event: 'deposit_received', eyebrow: 'Funding', title: 'Deposit request received',
        preheader: `We have logged your ${amount.toFixed(2)} ${currency} deposit for verification.`,
        intro: 'Your deposit declaration has been received and queued for manual verification. Your balance has not changed yet.',
        firstName: String((user as any).name || '').trim().split(/\s+/)[0] || null,
        rows: [
          ['Amount', `${amount.toFixed(2)} ${currency}`],
          ['Method', method],
          ['Status', 'Awaiting verification'],
          ['Reference', id]
        ],
        cta: { label: 'Track your funding', path: '/funding_history' },
        note: 'A deposit is only credited to your balance after an administrator verifies the transfer. You will receive a second email the moment it is confirmed.'
      }).catch(error => console.error('[Axi funding] deposit acknowledgement email failed:', error));
      return res.status(201).json({ success: true, funding: { id, status: inserted.rows[0].status, receivedAt: inserted.rows[0].created_at }, message: 'Deposit declaration submitted for manual administrator verification. Your balance has not changed.' });
    } catch (error) {
      if ((error as any)?.code === '23505') return res.status(409).json({ success: false, error: 'This payment reference has already been submitted for this account.' });
      console.error('[Axi funding] customer deposit request failed:', error);
      return res.status(503).json({ success: false, error: 'Deposit request could not be saved. Your balance has not changed.' });
    }
  });
  app.get('/api/admin/funding/pending', requireAdmin, async (_req, res) => {
    try {
      await ensureSchema();
      const d = db();
      if (!d) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
      const { rows } = await d.query(`SELECT f.*, u.name, u.balance FROM axi_funding_records f LEFT JOIN axi_users u ON u.id=f.user_id WHERE f.status NOT IN ('Credited','Rejected') ORDER BY f.created_at ASC`);
      return res.json({ success: true, deposits: rows.map((r) => mapDeposit(r, { id: r.user_id, email: r.user_email, name: r.name, balance: r.balance })), source: 'postgres' });
    } catch (e) {
      console.error('Funding queue read failed:', e);
      return res.status(503).json({ success: false, error: 'Funding queue unavailable' });
    }
  });

  // Atomic approval: one transaction marks the deposit credited, increases the user balance,
  // creates the ledger entry, and records the audit event. The UI must never perform these steps separately.
  app.post('/api/admin/funding/:id/credit', requireAdmin, async (req, res) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
    const id = String(req.params.id || '');
    const admin = actor(req);
    const client = await d.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(`SELECT f.*, u.id AS account_id, u.email AS account_email, u.name AS account_name, u.balance AS account_balance FROM axi_funding_records f LEFT JOIN axi_users u ON u.id=f.user_id WHERE f.id=$1 FOR UPDATE OF f`, [id]);
      if (!found.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, error: 'Funding record not found' }); }
      const f = found.rows[0];
      if (['Credited', 'Rejected'].includes(String(f.status))) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, error: `Funding record is already ${String(f.status).toLowerCase()}` }); }
      if (!f.account_id) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, error: 'Funding record has no valid user account' }); }

      // Require a verifiable payment reference/evidence at the API boundary. The
      // admin console confirmation is not the only guard; direct API calls must
      // not be able to credit an empty or unsupported declaration.
      const proof = f.proof_details && typeof f.proof_details === 'object' ? f.proof_details : {};
      const paymentReference = String(f.external_reference || proof.transactionReference || '').trim();
      const senderName = String(proof.senderName || '').trim();
      if (!paymentReference && !senderName) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, error: 'Payment evidence is missing. The deposit cannot be credited.' });
      }

      const amount = Number(f.amount || 0);
      if (!Number.isFinite(amount) || amount <= 0) { await client.query('ROLLBACK'); return res.status(400).json({ success: false, error: 'Funding record has an invalid amount' }); }

      // Lock the account row as well as the funding row. Different deposits for
      // the same user can be approved concurrently; without this lock they could
      // read the same old balance and overwrite one another (lost update).
      const accountResult = await client.query('SELECT id,email,name,balance FROM axi_users WHERE id=$1 FOR UPDATE', [f.account_id]);
      if (!accountResult.rows[0]) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, error: 'Funding record has no valid user account' }); }
      const account = accountResult.rows[0];
      const before = Number(account.balance || 0);
      const after = before + amount;
      const updated = await client.query(`UPDATE axi_users SET balance=$2,updated_at=NOW() WHERE id=$1 RETURNING id,email,balance`, [account.id, after]);
      if (!updated.rows[0]) throw new Error('Account balance update returned no row');
      await client.query(`UPDATE axi_funding_records SET status='Credited',credited_by=$2,credited_at=NOW(),updated_at=NOW() WHERE id=$1`, [id, admin]);
      const ledger = await client.query(`INSERT INTO axi_balance_ledger(user_id,user_email,entry_type,amount,balance_before,balance_after,reason,reference_id,actor) VALUES($1,$2,'DEPOSIT',$3,$4,$5,$6,$7,$8) RETURNING *`, [account.id, updated.rows[0].email, amount, before, after, `Approved ${f.method || 'funding'} deposit`, id, admin]);
      await client.query(`INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'ADMIN_FUNDING_CREDIT',$2,$3,$4)`, [admin, account.id, updated.rows[0].email, JSON.stringify({ fundingId: id, amount, currency: f.currency, method: f.method, balanceBefore: before, balanceAfter: after, ledgerId: ledger.rows[0].id })]);
      await client.query('COMMIT');
      void sendAxiBrandedEmail(String(account.email || f.user_email || ''),'Your AxiTrades deposit is confirmed',{
        event:'deposit_confirmed',eyebrow:'Funding',title:'Your deposit is confirmed',
        preheader:'Your deposit was credited to your AxiTrades balance.',
        intro:'Your deposit was verified and the account balance was updated.',
        firstName:String(f.account_name || '').trim().split(/\s+/)[0] || null,
        rows:[['Amount',`${amount.toFixed(2)} ${f.currency || 'USD'}`],['Method',String(f.method || '—')],['Status','Credited'],['Reference',id]],
        cta:{label:'View account',path:'/profile'},
        note:'This notification reflects the completed ledger update recorded for this deposit.'
      }).catch(error => console.error('[Axi funding] deposit confirmation email failed:',error));
      return res.json({ success: true, status: 'Credited', fundingId: id, balanceBefore: before, balanceAfter: after, ledger: ledger.rows[0] });
    } catch (e: any) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Atomic funding credit failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'Funding approval failed' });
    } finally { client.release(); }
  });

  app.post('/api/admin/funding/:id/reject', requireAdmin, async (req, res) => {
    const d = db();
    if (!d) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
    const id = String(req.params.id || '');
    const admin = actor(req);
    const reason = String(req.body?.reason || 'Funding rejected by administrator').trim().slice(0, 500);
    const client = await d.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query(`SELECT * FROM axi_funding_records WHERE id=$1 FOR UPDATE`, [id]);
      if (!found.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, error: 'Funding record not found' }); }
      const f = found.rows[0];
      if (['Credited', 'Rejected'].includes(String(f.status))) { await client.query('ROLLBACK'); return res.status(409).json({ success: false, error: `Funding record is already ${String(f.status).toLowerCase()}` }); }
      await client.query(`UPDATE axi_funding_records SET status='Rejected',updated_at=NOW() WHERE id=$1`, [id]);
      await client.query(`INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'ADMIN_FUNDING_REJECT',$2,$3,$4)`, [admin, f.user_id, f.user_email, JSON.stringify({ fundingId: id, amount: Number(f.amount || 0), currency: f.currency, method: f.method, reason })]);
      await client.query('COMMIT');
      void sendAxiBrandedEmail(String(f.user_email || ''),'Your AxiTrades deposit request was not completed',{
        event:'deposit_rejected',eyebrow:'Funding',title:'Deposit request update',
        preheader:'Your deposit request was not completed.',
        intro:'Your deposit request was not approved. Review the reason below and contact support if you need clarification.',
        rows:[['Amount',`${Number(f.amount || 0).toFixed(2)} ${f.currency || 'USD'}`],['Method',String(f.method || '—')],['Status','Not completed'],['Reference',id]],
        cta:{label:'Review your account',path:'/profile'},
        note:reason
      }).catch(error => console.error('[Axi funding] deposit rejection email failed:',error));
      return res.json({ success: true, status: 'Rejected', fundingId: id });
    } catch (e: any) {
      await client.query('ROLLBACK').catch(() => undefined);
      console.error('Funding rejection failed:', e?.message || e);
      return res.status(500).json({ success: false, error: 'Funding rejection failed' });
    } finally { client.release(); }
  });
}
