import pg from 'pg';
import { postgresSsl } from './postgresConfig';
import type { Express, NextFunction, Request, Response } from 'express';
import { requireAuth, requireAdmin } from './adminAuth';
import { sendAxiBrandedEmail } from '../emailService';
import { sanitizeUserRecord } from './security';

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
      ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS allow_login BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS allow_trading BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS allow_deposits BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS allow_withdrawals BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS risk_status TEXT NOT NULL DEFAULT 'NORMAL';
      ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS session_status TEXT NOT NULL DEFAULT 'ACTIVE';
      ALTER TABLE axi_users ADD COLUMN IF NOT EXISTS admin_notes TEXT NOT NULL DEFAULT '';
      CREATE TABLE IF NOT EXISTS axi_withdrawal_records (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_email TEXT NOT NULL DEFAULT '',
        amount NUMERIC(20,8) NOT NULL,
        currency TEXT NOT NULL DEFAULT 'USD',
        method TEXT NOT NULL DEFAULT '',
        destination JSONB NOT NULL DEFAULT '{}'::jsonb,
        status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
        kyc_status TEXT NOT NULL DEFAULT 'NOT_STARTED',
        reviewed_by TEXT,
        reviewed_at TIMESTAMPTZ,
        rejection_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE axi_withdrawal_records ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'NOT_STARTED';
      CREATE INDEX IF NOT EXISTS axi_withdrawal_status_idx ON axi_withdrawal_records(status,created_at DESC);
      CREATE INDEX IF NOT EXISTS axi_withdrawal_user_idx ON axi_withdrawal_records(user_id,created_at DESC);
    `);
  })().catch((e) => { schemaReady = null; throw e; });
  return schemaReady;
}

function identity(req: Request) {
  const u = (req as any).user || {};
  return { id: String(u.uid || ''), email: String(u.email || '').trim().toLowerCase() };
}

async function findUser(id: string, email = '') {
  const d = db();
  if (!d) throw new Error('PostgreSQL is not configured');
  const { rows } = await d.query(`SELECT * FROM axi_users WHERE id=$1 OR ($2<>'' AND LOWER(email)=LOWER($2)) LIMIT 1`, [id, email]);
  return rows[0] || null;
}

async function auditEvent(actor: string, action: string, user: any, metadata: any = {}) {
  const d = db();
  if (!d || !user) return;
  await d.query(`INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,$2,$3,$4,$5)`, [actor || 'system', action, user.id || null, user.email || null, JSON.stringify(metadata)]);
}

function adminMiddleware(req: Request, res: Response, next: NextFunction) { return requireAdmin(req, res, next); }

export async function initControlPlane() {
  if (!db()) return false;
  await ensureSchema();
  return true;
}

export function registerControlPlane(app: Express) {
  // The middleware is registered before the legacy withdraw handler so this authoritative path owns /api/withdraw.
  app.post('/api/withdraw', requireAuth, async (req, res) => {
    try {
      await ensureSchema();
      const d = db();
      if (!d) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
      const me = identity(req);
      if (!me.id) return res.status(401).json({ success: false, error: 'Authenticated user is required' });
      const user = await findUser(me.id, me.email);
      if (!user) return res.status(404).json({ success: false, error: 'Trading account not found' });
      if (!user.allow_login || String(user.status || '').toLowerCase() === 'suspended' || String(user.status || '').toLowerCase() === 'frozen') return res.status(403).json({ success: false, code: 'ACCOUNT_RESTRICTED', error: 'Account access is restricted' });
      /*
       * A withdrawal request is a request, not a payout. Any customer with a
       * balance can ask for one; the request lands in the administrator's queue
       * with the customer's KYC status attached, and the administrator decides
       * whether to approve or decline. Blocking unverified accounts at this
       * endpoint meant they could never even ask, and the applicant had no way
       * to start verification. The account-restriction and allow_withdrawals
       * gates above still apply.
       */
      const kycVerified = ['APPROVED', 'VERIFIED'].includes(String(user.kyc_status || '').toUpperCase());
      if (!user.allow_withdrawals) return res.status(403).json({ success: false, code: 'WITHDRAWALS_DISABLED', error: 'Withdrawals are currently disabled for this account' });
      if (String(user.risk_status || '').toUpperCase() === 'RESTRICTED') return res.status(403).json({ success: false, code: 'RISK_RESTRICTED', error: 'Withdrawals are restricted pending account review' });
      const amount = Number(req.body?.amount);
      if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ success: false, error: 'A valid withdrawal amount is required' });
      const currency = String(req.body?.currency || 'USD').trim().toUpperCase().slice(0, 12);
      const method = String(req.body?.method || '').trim().slice(0, 80);
      if (!method) return res.status(400).json({ success: false, error: 'Withdrawal method is required' });
      const destination = { address: String(req.body?.address || '').trim().slice(0, 200), memo: String(req.body?.memo || '').trim().slice(0, 200), bankName: String(req.body?.bankName || '').trim().slice(0, 120), accountName: String(req.body?.accountName || '').trim().slice(0, 120), accountNumber: String(req.body?.accountNumber || '').trim().slice(0, 120), swift: String(req.body?.swift || '').trim().slice(0, 40), walletEmail: String(req.body?.walletEmail || '').trim().toLowerCase().slice(0, 160) };
      const id = `WD-${Date.now()}-${Math.random().toString(36).slice(2,10).toUpperCase()}`;
      const client = await d.connect();
      try {
        await client.query('BEGIN');
        const locked = await client.query('SELECT id,email,balance FROM axi_users WHERE id=$1 FOR UPDATE', [user.id]);
        if (!locked.rows[0]) throw new Error('Trading account not found');
        const balance = Number(locked.rows[0].balance || 0);
        if (amount > balance) { await client.query('ROLLBACK'); return res.status(400).json({ success: false, code: 'INSUFFICIENT_BALANCE', error: 'Insufficient available balance' }); }
        const nextBalance = balance - amount;
        await client.query('UPDATE axi_users SET balance=$2,updated_at=NOW() WHERE id=$1', [user.id, nextBalance]);
        await client.query(`INSERT INTO axi_withdrawal_records(id,user_id,user_email,amount,currency,method,destination,status,kyc_status) VALUES($1,$2,$3,$4,$5,$6,$7,'PENDING_REVIEW',$8)`, [id, user.id, user.email, amount, currency, method, JSON.stringify({ ...destination, kycStatus: String(user.kyc_status || 'NOT_STARTED') }), kycVerified ? 'APPROVED' : String(user.kyc_status || 'NOT_STARTED')]);
        await client.query(`INSERT INTO axi_balance_ledger(user_id,user_email,entry_type,amount,balance_before,balance_after,reason,reference_id,actor) VALUES($1,$2,'WITHDRAWAL_HOLD',$3,$4,$5,$6,$7,'system')`, [user.id, user.email, -amount, balance, nextBalance, 'Withdrawal request placed on administrative review hold', id]);
        await client.query(`INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES('system','WITHDRAWAL_REQUESTED',$1,$2,$3)`, [user.id, user.email, JSON.stringify({ withdrawalId: id, amount, currency, method, kycVerified })]);
        await client.query('COMMIT');
        void sendAxiBrandedEmail(user.email,'Your AxiTrades withdrawal request was received',{
          event:'withdrawal_pending',eyebrow:'Withdrawals',title:'Withdrawal request received',
          preheader:'Your withdrawal request is awaiting review.',
          intro:'Your withdrawal request has been recorded and the requested amount is held pending administrative review.',
          firstName:String(user.name || '').trim().split(/\s+/)[0] || null,
          rows:[['Amount',`${amount.toFixed(2)} ${currency}`],['Method',method],['Status','Pending review'],['Reference',id]],
          cta:{label:'Review your account',path:'/profile'},
          note:'No payout has been sent. Your request remains pending until an administrator reviews it.'
        }).catch(error => console.error('[Axi withdrawals] request email failed:',error));
        return res.status(201).json({ success: true, withdrawal: { id, status: 'PENDING_REVIEW', amount, currency, method }, balance: nextBalance });
      } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
    } catch (e: any) { console.error('Authoritative withdrawal failed:', e?.message || e); return res.status(500).json({ success: false, error: 'Withdrawal request could not be created' }); }
  });

  app.get('/api/me/capabilities', requireAuth, async (req, res) => {
    try {
      await ensureSchema();
      const me = identity(req);
      const user = await findUser(me.id, me.email);
      if (!user) return res.status(404).json({ success: false, error: 'Account not found' });
      const accountStatus = String(user.status || 'Pending');
      const kycStatus = String(user.kyc_status || 'NOT_STARTED');
      return res.json({ success: true, capabilities: { accountStatus, kycStatus, trading: Boolean(user.allow_trading), deposits: Boolean(user.allow_deposits), withdrawals: Boolean(user.allow_withdrawals), riskStatus: String(user.risk_status || 'NORMAL'), sessionStatus: String(user.session_status || 'ACTIVE'), canLogin: Boolean(user.allow_login), balance: Number(user.balance || 0) }, source: 'postgres' });
    } catch (e) { console.error('Capabilities read failed:', e); return res.status(503).json({ success: false, error: 'Account controls unavailable' }); }
  });

  app.get('/api/admin/users/:id', adminMiddleware, async (req, res) => {
      // ADMIN_USER_DETAIL_AUDIT_V1
    try { await ensureSchema(); const user = await findUser(String(req.params.id)); if (!user) return res.status(404).json({ success: false, error: 'User not found' }); const d = db()!; const [ledger, withdrawals, audit] = await Promise.all([d.query('SELECT * FROM axi_balance_ledger WHERE user_id=$1 ORDER BY created_at DESC LIMIT 200',[user.id]), d.query('SELECT * FROM axi_withdrawal_records WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100',[user.id]), d.query('SELECT * FROM axi_audit_logs WHERE target_user_id=$1 ORDER BY created_at DESC LIMIT 200',[user.id])]); const safeUser = sanitizeUserRecord(user); return res.json({ success:true, user: safeUser, ledger: ledger.rows, withdrawals: withdrawals.rows }); }
    catch(e){ return res.status(503).json({success:false,error:'User control data unavailable'}); }
  });

  app.post('/api/admin/users/:id/controls', adminMiddleware, async (req, res) => {
    try {
      await ensureSchema();
      const d = db();
      if (!d) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
      const id = String(req.params.id);
      const before = await findUser(id);
      if (!before) return res.status(404).json({ success: false, error: 'User not found' });
      const input = req.body || {};
      const patch: Record<string, any> = {};
      const booleanKeys = ['allow_login', 'allow_trading', 'allow_deposits', 'allow_withdrawals'];
      for (const key of booleanKeys) {
        if (Object.prototype.hasOwnProperty.call(input, key)) {
          if (typeof input[key] !== 'boolean') return res.status(400).json({ success: false, error: key + ' must be true or false' });
          patch[key] = input[key];
        }
      }
      if (Object.prototype.hasOwnProperty.call(input, 'risk_status')) {
        const value = String(input.risk_status || '').toUpperCase();
        if (!['NORMAL', 'REVIEW', 'RESTRICTED', 'HIGH'].includes(value)) return res.status(400).json({ success: false, error: 'Invalid risk status' });
        patch.risk_status = value;
      }
      if (Object.prototype.hasOwnProperty.call(input, 'session_status')) {
        const value = String(input.session_status || '').toUpperCase();
        if (!['ACTIVE', 'REVOKED'].includes(value)) return res.status(400).json({ success: false, error: 'Session status must be ACTIVE or REVOKED' });
        patch.session_status = value;
      }
      if (Object.prototype.hasOwnProperty.call(input, 'status')) {
        const value = String(input.status || '').trim();
        if (!['Pending', 'Active', 'Approved', 'Suspended', 'Frozen', 'Closed'].includes(value)) return res.status(400).json({ success: false, error: 'Invalid account status' });
        patch.status = value;
      }
      if (Object.prototype.hasOwnProperty.call(input, 'admin_notes')) patch.admin_notes = String(input.admin_notes || '').trim().slice(0, 2000);
      if (!Object.keys(patch).length) return res.status(400).json({ success: false, error: 'No account control changes supplied' });
      const fields = Object.keys(patch);
      const values: any[] = [id];
      const sets = fields.map((key, index) => { values.push(patch[key]); return `${key}=$${index + 2}`; });
      const result = await d.query(`UPDATE axi_users SET ${sets.join(',')},updated_at=NOW() WHERE id=$1 RETURNING *`, values);
      const after = result.rows[0];
      if (!after) return res.status(404).json({ success: false, error: 'User not found' });
      const revokeSessions = patch.allow_login === false || patch.session_status === 'REVOKED' || ['Suspended', 'Frozen', 'Closed'].includes(String(patch.status || ''));
      if (revokeSessions) {
        await d.query('UPDATE axi_auth_sessions SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL', [id]);
      }
      await auditEvent(String((req as any).adminEmail || 'admin'), 'ACCOUNT_CONTROLS_CHANGED', after, {
        changes: patch,
        previous: {
          allow_login: before.allow_login, allow_trading: before.allow_trading,
          allow_deposits: before.allow_deposits, allow_withdrawals: before.allow_withdrawals,
          risk_status: before.risk_status, session_status: before.session_status,
          status: before.status, admin_notes: before.admin_notes
        },
        sessionsRevoked: Boolean(revokeSessions)
      });

      // Tell the customer only when something actually limits what they can do.
      // Routine edits (a note, a risk bump to REVIEW) stay silent so the mailbox
      // is not trained to ignore these messages.
      const restrictedBecause: string[] = [];
      if (before.allow_login !== false && patch.allow_login === false) restrictedBecause.push('sign-in');
      if (before.allow_trading !== false && patch.allow_trading === false) restrictedBecause.push('trading');
      if (before.allow_deposits !== false && patch.allow_deposits === false) restrictedBecause.push('deposits');
      if (before.allow_withdrawals !== false && patch.allow_withdrawals === false) restrictedBecause.push('withdrawals');
      if (String(before.status || '') !== String(patch.status || before.status || '') && ['Suspended', 'Frozen', 'Closed'].includes(String(patch.status || ''))) restrictedBecause.push(`account ${String(patch.status).toLowerCase()}`);
      if (String(before.risk_status || '') !== 'RESTRICTED' && String(patch.risk_status || '') === 'RESTRICTED') restrictedBecause.push('a risk review');
      if (restrictedBecause.length) {
        void sendAxiBrandedEmail(String(after.email || ''), 'Important: changes to your AxiTrades account', {
          event: 'account_restricted', eyebrow: 'Account', title: 'Your account access has changed',
          preheader: 'Some account features have been limited following an administrative review.',
          intro: 'Following a review of your account, some features have been limited. The details are below.',
          firstName: String(after.name || '').trim().split(/\s+/)[0] || null,
          rows: [
            ['Account', String(after.email || '')],
            ['Limited', restrictedBecause.join(', ')],
            ['Effective', 'Immediately'],
            ['Review status', String(patch.risk_status || before.risk_status || 'NORMAL')]
          ],
          cta: { label: 'Contact support', path: '/support' },
          note: 'If you believe this was applied in error, contact support and quote the email address on this account. Any open positions are unaffected by a deposit or withdrawal limit.'
        }).catch(error => console.error('[Axi account] restriction email failed:', error));
      }

      return res.json({ success: true, user: sanitizeUserRecord(after), sessionsRevoked: Boolean(revokeSessions) });
    } catch (e: any) {
      return res.status(400).json({ success: false, error: e?.message || 'Account controls could not be updated' });
    }
  });

  app.post('/api/admin/users/:id/balance-adjustment', adminMiddleware, async (req,res)=>{
    try { const id=String(req.params.id); const amount=Number(req.body?.amount); const reason=String(req.body?.reason||'').trim(); if(!Number.isFinite(amount)||amount===0||!reason) return res.status(400).json({success:false,error:'Non-zero amount and reason are required'}); const { dbAdjustBalance }=await import('./postgres'); const result=await dbAdjustBalance(id,amount,String((req as any).adminEmail||'admin'),reason,String(req.body?.referenceId||'')); return res.json({success:true,result}); }
    catch(e:any){ return res.status(400).json({success:false,error:e?.message||'Balance adjustment failed'}); }
  });

  app.get('/api/admin/withdrawals/pending', adminMiddleware, async (req,res)=>{
    try {
      await ensureSchema();
      const d=db();
      if(!d) return res.status(503).json({success:false,error:'PostgreSQL is not configured'});
      // The default remains the pending-review queue. The admin console also
      // needs approved requests until a real payout reference is recorded.
      const statuses = req.query.includeApproved === '1' ? ['PENDING_REVIEW','APPROVED'] : ['PENDING_REVIEW'];
      const {rows}=await d.query("SELECT * FROM axi_withdrawal_records WHERE status = ANY($1::text[]) ORDER BY CASE WHEN status='PENDING_REVIEW' THEN 0 ELSE 1 END, created_at ASC", [statuses]);
      return res.json({success:true,source:'postgres',withdrawals:rows});
    } catch(e) { return res.status(503).json({success:false,error:'Withdrawal queue unavailable'}); }
  });

  // Approval only authorises the payout; it does not mean the money left. This
  // separate step is what moves a request from APPROVED to PAID so the customer
  // learns when the transfer actually went out, and an administrator cannot
  // record a completed payout without supplying the bank/chain reference.
  app.post('/api/admin/withdrawals/:id/paid', adminMiddleware, async (req,res)=>{
    try{
      await ensureSchema();
      const d=db();
      if(!d)return res.status(503).json({success:false,error:'PostgreSQL is not configured'});
      const id=String(req.params.id);
      const actor=String((req as any).adminEmail||'admin');
      const paymentReference=String(req.body?.paymentReference||'').trim().slice(0,200);
      if(!paymentReference) return res.status(400).json({success:false,error:'A payment reference is required to mark a withdrawal as paid.'});
      const c=await d.connect();
      try{
        await c.query('BEGIN');
        const q=await c.query("SELECT * FROM axi_withdrawal_records WHERE id=$1 AND status='APPROVED' FOR UPDATE",[id]);
        if(!q.rows[0]){await c.query('ROLLBACK');return res.status(404).json({success:false,error:'Approved withdrawal not found'});}
        const w=q.rows[0];
        await c.query("UPDATE axi_withdrawal_records SET status='PAID',updated_at=NOW() WHERE id=$1",[id]);
        await c.query("INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'WITHDRAWAL_PAID',$2,$3,$4)",[actor,w.user_id,w.user_email,JSON.stringify({withdrawalId:id,amount:Number(w.amount),currency:w.currency,paymentReference})]);
        await c.query('COMMIT');
        void sendAxiBrandedEmail(String(w.user_email || ''),'Your AxiTrades withdrawal has been paid',{
          event:'withdrawal_paid',eyebrow:'Withdrawals',title:'Withdrawal completed',
          preheader:'The funds have been sent to your nominated destination.',
          intro:'Your withdrawal has been paid and the funds have left your AxiTrades account.',
          rows:[['Amount',`${Number(w.amount||0).toFixed(2)} ${w.currency||'USD'}`],['Method',String(w.method||'—')],['Status','Paid'],['Payment reference',paymentReference],['Withdrawal ID',id]],
          cta:{label:'View funding history',path:'/funding_history'},
          note:'Depending on your bank or network, the funds can take additional time to appear. Quote the payment reference above if you need to trace the transfer.'
        }).catch(error=>console.error('[Axi withdrawals] paid email failed:',error));
        return res.json({success:true,status:'PAID',withdrawalId:id});
      }catch(e:any){ await c.query('ROLLBACK').catch(()=>undefined); throw e; }
      finally{ c.release(); }
    }catch(e:any){ return res.status(500).json({success:false,error:e?.message||'Could not mark withdrawal as paid'}); }
  });

  app.post('/api/admin/withdrawals/:id/approve', adminMiddleware, async (req,res)=>{ try{await ensureSchema();const d=db();if(!d)return res.status(503).json({success:false,error:'PostgreSQL is not configured'});const id=String(req.params.id);const actor=String((req as any).adminEmail||'admin');const c=await d.connect();try{await c.query('BEGIN');const q=await c.query("SELECT * FROM axi_withdrawal_records WHERE id=$1 AND status='PENDING_REVIEW' FOR UPDATE",[id]);if(!q.rows[0]){await c.query('ROLLBACK');return res.status(404).json({success:false,error:'Pending withdrawal not found'});}const w=q.rows[0];await c.query("UPDATE axi_withdrawal_records SET status='APPROVED',reviewed_by=$2,reviewed_at=NOW(),updated_at=NOW() WHERE id=$1",[id,actor]);await c.query("INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'WITHDRAWAL_APPROVED',$2,$3,$4)",[actor,w.user_id,w.user_email,JSON.stringify({withdrawalId:id,amount:Number(w.amount),currency:w.currency})]);await c.query('COMMIT');void sendAxiBrandedEmail(String(w.user_email || ''),'Your AxiTrades withdrawal was approved for processing',{
          event:'withdrawal_approved',eyebrow:'Withdrawals',title:'Withdrawal approved for processing',
          preheader:'Your withdrawal request passed administrative review.',
          intro:'Your withdrawal request was approved for processing.',
          rows:[['Amount',`${Number(w.amount || 0).toFixed(2)} ${w.currency || 'USD'}`],['Method',String(w.method || '—')],['Status','Approved for processing'],['Reference',id]],
          cta:{label:'Review your account',path:'/profile'},
          note:'This approval records the internal review decision. It does not confirm that a payment provider has sent the funds.'
        }).catch(error => console.error('[Axi withdrawals] approval email failed:',error));return res.json({success:true,status:'APPROVED',withdrawalId:id});}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}catch(e){return res.status(503).json({success:false,error:'Withdrawal approval failed'});} });

  app.post('/api/admin/withdrawals/:id/reject', adminMiddleware, async (req,res)=>{ try{await ensureSchema();const d=db();if(!d)return res.status(503).json({success:false,error:'PostgreSQL is not configured'});const id=String(req.params.id);const actor=String((req as any).adminEmail||'admin');const reason=String(req.body?.reason||'Withdrawal rejected by administrator').trim().slice(0,500);const c=await d.connect();try{await c.query('BEGIN');const q=await c.query("SELECT * FROM axi_withdrawal_records WHERE id=$1 AND status='PENDING_REVIEW' FOR UPDATE",[id]);if(!q.rows[0]){await c.query('ROLLBACK');return res.status(404).json({success:false,error:'Pending withdrawal not found'});}const w=q.rows[0];const user=await c.query('SELECT id,email,balance FROM axi_users WHERE id=$1 FOR UPDATE',[w.user_id]);if(!user.rows[0])throw new Error('User account not found');const before=Number(user.rows[0].balance||0);const after=before+Number(w.amount||0);await c.query('UPDATE axi_users SET balance=$2,updated_at=NOW() WHERE id=$1',[w.user_id,after]);await c.query("UPDATE axi_withdrawal_records SET status='REJECTED',reviewed_by=$2,reviewed_at=NOW(),rejection_reason=$3,updated_at=NOW() WHERE id=$1",[id,actor,reason]);await c.query("INSERT INTO axi_balance_ledger(user_id,user_email,entry_type,amount,balance_before,balance_after,reason,reference_id,actor) VALUES($1,$2,'WITHDRAWAL_RELEASE',$3,$4,$5,$6,$7,$8)",[w.user_id,w.user_email,Number(w.amount),before,after,reason,id,actor]);await c.query("INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'WITHDRAWAL_REJECTED',$2,$3,$4)",[actor,w.user_id,w.user_email,JSON.stringify({withdrawalId:id,amount:Number(w.amount),reason})]);await c.query('COMMIT');void sendAxiBrandedEmail(String(w.user_email || ''),'Your AxiTrades withdrawal request was not approved',{
          event:'withdrawal_rejected',eyebrow:'Withdrawals',title:'Withdrawal request update',
          preheader:'Your withdrawal request was not approved.',
          intro:'Your withdrawal request was not approved. The reserved amount has been returned to your account balance.',
          rows:[['Amount',`${Number(w.amount || 0).toFixed(2)} ${w.currency || 'USD'}`],['Method',String(w.method || '—')],['Status','Not approved'],['Reference',id]],
          cta:{label:'Review your account',path:'/profile'},
          note:reason
        }).catch(error => console.error('[Axi withdrawals] rejection email failed:',error));return res.json({success:true,status:'REJECTED',withdrawalId:id,balance:after});}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}}catch(e:any){return res.status(400).json({success:false,error:e?.message||'Withdrawal rejection failed'});} });
}
