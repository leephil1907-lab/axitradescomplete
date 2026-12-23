import type { Express, Request, Response } from 'express';
import { sendAxiBrandedEmail } from '../emailService';
import { requireAdmin, requireAuth } from './adminAuth';
import crypto from 'node:crypto';
import { verifyCryptoTransfer } from './chainVerify';
import pg from 'pg';
import { postgresSsl } from './postgresConfig';
import { canCreditCryptoWithReview } from './fundingEvidence';

const { Pool } = pg;
let pool: pg.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: postgresSsl(), max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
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
    isCrypto: row.proof_details?.paymentMethodType === 'crypto' || /crypto|bitcoin|btc|ethereum|eth|tether|usdt|usdc|solana|sol|ripple|xrp|bnb|tron|litecoin|dogecoin|cardano|avalanche|toncoin|stellar/i.test(String(row.method || '')),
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
    let method = String(req.body?.method || '').trim().slice(0, 100);
    const currency = 'USD';
    if (!Number.isFinite(amount) || amount < 1 || amount > 100000000 || !method) return res.status(400).json({ success: false, error: 'Enter a valid deposit amount and payment method.' });
    const id = 'DEP-' + crypto.randomUUID().toUpperCase();
    const externalReference = String(req.body?.externalReference || '').trim().slice(0, 200) || null;
    const methodId = String(req.body?.methodId || '').trim().slice(0, 160);
    const submittedProof = req.body?.proofDetails && typeof req.body.proofDetails === 'object' && !Array.isArray(req.body.proofDetails)
      ? req.body.proofDetails
      : {};
    const senderName = String(submittedProof.senderName || '').trim().slice(0, 120);
    let methodConfig: { rows: any[] } = { rows: [] };
    if (methodId) {
      try {
        methodConfig = await d.query('SELECT id,method_type,enabled,details FROM axi_payment_methods WHERE id=$1 LIMIT 1', [methodId]);
      } catch {
        return res.status(503).json({ success: false, error: 'Payment method verification is temporarily unavailable. No request was submitted.' });
      }
    }
    const selectedMethod = methodConfig.rows[0];
    const looksCrypto = selectedMethod?.method_type === 'crypto'
      || /crypto|bitcoin|btc|ethereum|eth|tether|usdt|usdc|solana|sol|ripple|xrp|bnb|tron|litecoin|dogecoin|cardano|avalanche|toncoin|stellar/i.test(`${method} ${methodId}`);
    let proofDetails: Record<string, any> = {
      transactionReference: externalReference || '',
      senderName,
      notes: String(submittedProof.notes || '').trim().slice(0, 1000),
      receiptFileName: String(submittedProof.receiptFileName || '').trim().slice(0, 160),
      ...(typeof submittedProof.receiptDataUrl === 'string' && submittedProof.receiptDataUrl.length <= 1_500_000
        ? { receiptDataUrl: submittedProof.receiptDataUrl }
        : {}),
    };
    if (!externalReference && !senderName) return res.status(400).json({ success: false, error: 'A transfer reference or sender account name is required for manual verification.' });

    let chainVerification: any = null;
    if (looksCrypto) {
      // A crypto route is identified and resolved from the saved payment method,
      // never from a customer-supplied address or network label.
      const wallet = selectedMethod;
      if (!wallet || wallet.method_type !== 'crypto' || wallet.enabled !== true) {
        return res.status(400).json({ success: false, error: 'Choose an active configured crypto deposit method. No funding request was submitted.' });
      }
      if (!externalReference) {
        return res.status(400).json({ success: false, error: 'A crypto transaction ID is required. A sender name or receipt alone cannot identify an on-chain transfer.' });
      }
      const details = wallet.details && typeof wallet.details === 'object' ? wallet.details : {};
      const expectedAddress = String(details.address || details.walletAddress || '').trim();
      const expectedNetwork = String(details.network || '').trim();
      if (!expectedAddress || !expectedNetwork) {
        return res.status(409).json({ success: false, error: 'The selected crypto receiving destination is not fully configured. No request was submitted.' });
      }
      const asset = String(details.asset || details.label || 'Crypto').trim().slice(0, 40);
      method = `${asset} · ${expectedNetwork}`;
      proofDetails = {
        ...proofDetails,
        paymentMethodId: String(wallet.id),
        paymentMethodType: 'crypto',
        asset,
        network: expectedNetwork,
        recipient: expectedAddress,
      };
      try {
        const verdict = await verifyCryptoTransfer({ txid: externalReference, network: expectedNetwork, expectedAddress });
        chainVerification = { ...verdict, network: expectedNetwork, expectedAddress, paymentMethodId: String(wallet.id) };
      } catch {
        chainVerification = {
          status: 'error',
          detail: 'Automated chain verification could not be completed. An administrator must independently verify the transaction before any manual override.',
          network: expectedNetwork,
          expectedAddress,
          paymentMethodId: String(wallet.id),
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

      // Block legacy card/Stripe records too, not only new checkout attempts.
      // Historical pending entries must not be manually credited after Stripe
      // has been removed as an approved payment route.
      const legacyPaymentMethod = String(f.method || '');
      const legacyPaymentReference = String(f.external_reference || '');
      const legacyProof = f.proof_details && typeof f.proof_details === 'object' ? f.proof_details : {};
      const isDisabledCardPayment = /stripe|credit.?debit.?card|card payment|payment card/i.test(legacyPaymentMethod)
        || /^STRIPE-/i.test(legacyPaymentReference)
        || /stripe/i.test(String(legacyProof.paymentProcessor || legacyProof.provider || legacyProof.source || ''));
      if (isDisabledCardPayment) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, error: 'Card funding is disabled on AxiTrades. This legacy payment record cannot be credited.' });
      }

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

      const isCrypto = proof.paymentMethodType === 'crypto'
        || /crypto|bitcoin|btc|ethereum|eth|tether|usdt|usdc|solana|sol|ripple|xrp|bnb|tron|litecoin|dogecoin|cardano|avalanche|toncoin|stellar/i.test(String(f.method || ''));
      const chain = f.chain_verification && typeof f.chain_verification === 'object' ? f.chain_verification : {};
      const configuredNetwork = String(proof.network || '').trim();
      const configuredAddress = String(proof.recipient || '').trim();
      const manualOverride = req.body?.manualCryptoOverride === true;
      const manualOverrideReason = String(req.body?.manualOverrideReason || '').trim().slice(0, 500);
      if (isCrypto && (!configuredNetwork || !configuredAddress || !String(proof.paymentMethodId || '').trim())) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, error: 'The crypto destination evidence is incomplete. The record cannot be credited.' });
      }
      if (isCrypto && !canCreditCryptoWithReview(proof, chain, manualOverride, manualOverrideReason)) {
        await client.query('ROLLBACK');
        return res.status(409).json({ success: false, error: 'Automated crypto verification did not confirm this payment. Independently verify it on the configured network; a manual override with a detailed reason is required.' });
      }
      if (!isCrypto && manualOverride) {
        await client.query('ROLLBACK');
        return res.status(400).json({ success: false, error: 'Manual crypto override is only available for crypto funding records.' });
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
      const creditReason = isCrypto && manualOverride
        ? `Manually verified ${f.method || 'crypto'} deposit: ${manualOverrideReason}`
        : `Approved ${f.method || 'funding'} deposit`;
      const ledger = await client.query(`INSERT INTO axi_balance_ledger(user_id,user_email,entry_type,amount,balance_before,balance_after,reason,reference_id,actor) VALUES($1,$2,'DEPOSIT',$3,$4,$5,$6,$7,$8) RETURNING *`, [account.id, updated.rows[0].email, amount, before, after, creditReason, id, admin]);
      await client.query(`INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'ADMIN_FUNDING_CREDIT',$2,$3,$4)`, [admin, account.id, updated.rows[0].email, JSON.stringify({ fundingId: id, amount, currency: f.currency, method: f.method, balanceBefore: before, balanceAfter: after, ledgerId: ledger.rows[0].id, cryptoReview: isCrypto ? { automatedStatus: chain.status || 'unavailable', manualOverride, manualOverrideReason: manualOverride ? manualOverrideReason : null, network: configuredNetwork, transactionReference: paymentReference } : null })]);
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
