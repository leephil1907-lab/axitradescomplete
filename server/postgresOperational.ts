import pg from 'pg';
import { postgresSsl } from './postgresConfig';
import express from 'express';
import crypto from 'node:crypto';
import { requireAdminForOperational } from './adminAuth';
import { validateKycDocumentReferences } from './kycValidation';
import { resolveCustomerSession } from './customerAuth';
import { sendAxiBrandedEmail } from '../emailService';
import { escapeHtml } from './security';
import type { Express, NextFunction, Request, Response } from 'express';

const { Pool } = pg;
let pool: pg.Pool | null = null;
let initialized = false;
export function isOperationalPostgresReady() { return initialized; }

function getPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: postgresSsl(), max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
  return pool;
}

export async function initOperationalPostgres() {
  const db = getPool();
  if (!db || initialized) return false;
  await db.query(`
    CREATE TABLE IF NOT EXISTS axi_operational_records (
      id TEXT PRIMARY KEY,
      record_type TEXT NOT NULL,
      user_id TEXT,
      user_email TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Pending',
      amount NUMERIC(20,8),
      currency TEXT NOT NULL DEFAULT 'USD',
      payload JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS axi_operational_type_idx ON axi_operational_records(record_type, created_at DESC);
    CREATE INDEX IF NOT EXISTS axi_operational_user_idx ON axi_operational_records(user_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS axi_kyc_files (id UUID PRIMARY KEY, user_id TEXT NOT NULL REFERENCES axi_users(id) ON DELETE CASCADE, user_email TEXT NOT NULL, file_name TEXT NOT NULL, content_type TEXT NOT NULL, file_size INTEGER NOT NULL, file_data BYTEA NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()); CREATE INDEX IF NOT EXISTS axi_kyc_files_user_idx ON axi_kyc_files(user_id, created_at DESC);
  `);
  // Schema-drift hardening: upgrade tables created by older app versions so
  // column references in the handlers below can never fail at runtime.
  await db.query(`ALTER TABLE axi_operational_records ADD COLUMN IF NOT EXISTS user_id TEXT, ADD COLUMN IF NOT EXISTS user_email TEXT NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'Pending', ADD COLUMN IF NOT EXISTS amount NUMERIC(20,8), ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD', ADD COLUMN IF NOT EXISTS payload JSONB NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();`);
  initialized = true;
  return true;
}

// ---------------------------------------------------------------------------
// KYC persistence and compliance notifications are PostgreSQL-authoritative.
// ---------------------------------------------------------------------------
async function telegramNotifyOperational(kind: string, fields: Record<string, string>) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return;
  try {
    const head = kind === 'KYC_SUBMISSION_ALERT' ? '📋 <b>New KYC submission — action required</b>'
      : kind === 'KYC_APPROVED' ? '✅ <b>KYC approved</b>'
      : kind === 'KYC_REJECTED' ? '❌ <b>KYC rejected</b>'
      : `<b>${escapeHtml(kind)}</b>`;
    const lines = Object.entries(fields).map(([k, v]) => `<b>${escapeHtml(k)}:</b> ${escapeHtml(v)}`).join('\n');
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: `${head}\n\n${lines}`, parse_mode: 'HTML' })
    });
    if (!res.ok) console.warn('Telegram KYC alert failed:', String(await res.text()).slice(0, 200));
  } catch (error: any) { console.warn('Telegram KYC alert error:', error?.message); }
}


async function requireUser(req: Request, res: Response, next: NextFunction) {
  try {
    const session = await resolveCustomerSession(req);
    if (!session) return res.status(401).json({ success: false, error: 'Authentication required' });
    (req as any).user = { uid: session.uid, email: session.email, role: session.role, sessionId: session.sessionId };
    return next();
  } catch (error) {
    console.error('[Axi operational auth] session check failed:', error);
    return res.status(503).json({ success: false, error: 'Account authentication is temporarily unavailable' });
  }
}
function asRecord(value: any) { return value && typeof value === 'object' ? value : {}; }
function recordUser(req: Request, body: any) {
  const user = (req as any).user || {};
  return { userId: String(user.uid || body.userId || ''), userEmail: String(user.email || body.userEmail || body.email || '').trim().toLowerCase() };
}

export function postgresOperationalRoutes(app: Express) {
  app.post('/api/kyc/files', requireUser, express.raw({ type: ['image/jpeg','image/png','image/webp','application/pdf'], limit: '10mb' }), async (req: any, res) => {
    const db = getPool();
    if (!db) return res.status(503).json({ success:false, error:'Secure document storage is unavailable.' });
    const user = req.user || {};
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (!data.length || data.length > 10 * 1024 * 1024) return res.status(400).json({ success:false, error:'Select a document no larger than 10MB.' });
    const validSignature = contentType === 'application/pdf' ? data.subarray(0,5).toString('ascii') === '%PDF-'
      : contentType === 'image/jpeg' ? data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff
      : contentType === 'image/png' ? data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      : contentType === 'image/webp' ? data.subarray(0,4).toString('ascii') === 'RIFF' && data.subarray(8,12).toString('ascii') === 'WEBP'
      : false;
    if (!validSignature) return res.status(415).json({ success:false, error:'Unsupported or invalid document format. Upload a genuine PDF, JPG, PNG or WebP file.' });
    let suppliedName = String(req.headers['x-file-name'] || 'identity-document').slice(0,500);
    try { suppliedName = decodeURIComponent(suppliedName); } catch { return res.status(400).json({ success:false, error:'Invalid file name.' }); }
    const fileName = suppliedName.replace(/[^a-zA-Z0-9._ -]/g,'_').slice(0,180) || 'identity-document';
    const id = crypto.randomUUID();
    try {
      await db.query('INSERT INTO axi_kyc_files(id,user_id,user_email,file_name,content_type,file_size,file_data) VALUES($1,$2,$3,$4,$5,$6,$7)',
        [id,String(user.uid),String(user.email || '').toLowerCase(),fileName,contentType,data.length,data]);
      return res.status(201).json({ success:true, file:{ id, fileName, contentType, size:data.length } });
    } catch (error) {
      console.error('[Axi KYC] document persistence failed:',error);
      return res.status(503).json({ success:false, error:'The document could not be securely stored. No KYC submission was recorded.' });
    }
  });

  app.delete('/api/kyc/files/:id', requireUser, async (req: any, res) => {
    const db = getPool();
    if (!db) return res.status(503).json({success:false,error:'Document storage is unavailable.'});
    try {
      const result = await db.query(`DELETE FROM axi_kyc_files f WHERE f.id=$1 AND f.user_id=$2 AND NOT EXISTS (SELECT 1 FROM axi_operational_records r WHERE r.record_type='kyc' AND r.user_id=$2 AND r.payload->'documents' @> jsonb_build_array(jsonb_build_object('fileId',$1::text))) RETURNING f.id`,[String(req.params.id),String(req.user?.uid || '')]);
      if (!result.rowCount) return res.status(404).json({success:false,error:'Document not found for this account.'});
      return res.json({success:true,deleted:true});
    } catch (error) {
      console.error('[Axi KYC] customer document cleanup failed:',error);
      return res.status(503).json({success:false,error:'Document cleanup is unavailable.'});
    }
  });

  app.get('/api/kyc/files/:id', requireAdminForOperational, async (req, res) => {
    const db = getPool();
    if (!db) return res.status(503).json({ error:'Document storage is unavailable.' });
    try {
      const result = await db.query('SELECT file_name,content_type,file_size,file_data FROM axi_kyc_files WHERE id=$1 LIMIT 1',[String(req.params.id)]);
      const file = result.rows[0];
      if (!file) return res.status(404).json({ error:'Document not found.' });
      res.setHeader('Content-Type',file.content_type);
      res.setHeader('Content-Length',String(file.file_size));
      res.setHeader('Content-Disposition',`attachment; filename="${String(file.file_name).replace(/["\\\\\r\n]/g,'_')}"`);
      res.setHeader('Cache-Control','private, no-store');
      res.setHeader('X-Content-Type-Options','nosniff');
      return res.status(200).send(file.file_data);
    } catch (error) {
      console.error('[Axi KYC] admin document read failed:',error);
      return res.status(503).json({ error:'Document retrieval is unavailable.' });
    }
  });

  app.get('/api/kyc/mine', requireUser, async (req: any, res) => {
    const db = getPool();
    if (!db) return res.status(503).json({ success:false, error:'KYC storage is unavailable.' });
    try {
      const userId = String(req.user?.uid || '');
      const { rows } = await db.query("SELECT id,user_id,user_email,status,payload,created_at,updated_at FROM axi_operational_records WHERE record_type='kyc' AND user_id=$1 ORDER BY created_at DESC",[userId]);
      return res.json({ success:true, submissions:rows.map(r=>({...r.payload,id:r.id,userId:r.user_id,userEmail:r.user_email,status:r.status,createdAt:r.created_at,updatedAt:r.updated_at})) });
    } catch (error) {
      console.error('[Axi KYC] customer submission read failed:',error);
      return res.status(503).json({ success:false, error:'KYC records could not be loaded.' });
    }
  });

  app.get('/api/transactions', requireUser, async (req, res) => {
    const db = getPool();
    if (!db) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
    try {
      const { userId } = recordUser(req, {});
      if (!userId) return res.status(401).json({ success: false, error: 'Authenticated user is required' });
      const [operational, funding, withdrawals] = await Promise.all([
        db.query("SELECT id, record_type AS type, user_id, user_email, status, amount, currency, payload, created_at, updated_at FROM axi_operational_records WHERE record_type='transaction' AND user_id=$1 ORDER BY created_at DESC", [userId]),
        db.query("SELECT id,user_id,user_email,status,amount,currency,method,external_reference,created_at,updated_at FROM axi_funding_records WHERE user_id=$1 ORDER BY created_at DESC", [userId]),
        // Withdrawal requests live in their own table (server/controlPlane.ts).
        // They used to be invisible to the customer once submitted, so a request
        // that an administrator approved or declined left no trace on this page.
        db.query("SELECT id,user_id,user_email,status,amount,currency,method,destination,rejection_reason,created_at,updated_at FROM axi_withdrawal_records WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100", [userId]).catch(() => ({ rows: [] as any[] })),
      ]);
      const operationalTransactions = operational.rows.map((r) => ({
        ...r.payload, id: r.id, type: r.payload?.type || 'Transaction', status: r.status,
        amount: r.amount === null ? r.payload?.amount : Number(r.amount), currency: r.currency,
        createdAt: r.created_at, date: r.payload?.date || r.created_at
      }));
      const fundingTransactions = funding.rows.map((r) => ({
        id: r.id, type: 'Deposit', userId: r.user_id, userEmail: r.user_email,
        status: r.status, amount: Number(r.amount || 0), currency: r.currency,
        method: r.method, refCode: r.external_reference || undefined,
        createdAt: r.created_at, date: r.created_at, source: 'funding'
      }));
      const withdrawalTransactions = (withdrawals.rows || []).map((r: any) => {
        const status = String(r.status || '').toUpperCase();
        const label = status === 'PENDING_REVIEW' ? 'Pending review'
          : status === 'APPROVED' ? 'Approved — processing'
          : status === 'REJECTED' ? 'Declined — balance returned'
          : status === 'PAID' ? 'Paid'
          : r.status || 'Unknown';
        const dest = r.destination && typeof r.destination === 'object' ? r.destination : {};
        return {
          id: r.id, type: 'Withdraw', userId: r.user_id, userEmail: r.user_email,
          // Negative amount keeps the sign convention the history tab uses to
          // tell deposits from withdrawals apart.
          status: label, amount: -Math.abs(Number(r.amount || 0)), currency: r.currency || 'USD',
          method: r.method || 'Withdrawal',
          destination: dest.address || dest.accountNumber || dest.walletEmail || dest.bankName || '',
          reason: r.rejection_reason || undefined,
          createdAt: r.created_at, date: r.created_at, source: 'withdrawal',
        };
      });
      const transactions = [...operationalTransactions, ...fundingTransactions, ...withdrawalTransactions]
        .sort((a, b) => new Date(b.createdAt || b.date || 0).getTime() - new Date(a.createdAt || a.date || 0).getTime());
      return res.set('Cache-Control', 'no-store').json({ success: true, transactions, source: 'postgres' });
    } catch (error) {
      console.error('Postgres transaction read failed:', error);
      return res.status(503).json({ success: false, error: 'Transaction storage is unavailable' });
    }
  });

  app.post('/api/transactions/create', requireUser, async (req, res) => {
    const db = getPool();
    if (!db) return res.status(503).json({ success: false, error: 'PostgreSQL is not configured' });
    const body = asRecord(req.body);
    const identity = recordUser(req, body);
    if (!identity.userId) return res.status(401).json({ success: false, error: 'Authenticated user is required' });
    if (String(body.type || '').trim().toLowerCase() === 'deposit') {
      return res.status(409).json({ success: false, error: 'Deposit records must use the funding verification workflow. No balance was changed.' });
    }
    const id = String(body.id || `TX-${Date.now()}-${Math.random().toString(36).slice(2,8)}`);
    try {
      await db.query(`INSERT INTO axi_operational_records(id,record_type,user_id,user_email,status,amount,currency,payload) VALUES($1,'transaction',$2,$3,$4,$5,$6,$7) ON CONFLICT(id) DO NOTHING`, [id, identity.userId, identity.userEmail, String(body.status || 'Pending'), Number.isFinite(Number(body.amount)) ? Number(body.amount) : null, String(body.currency || 'USD'), JSON.stringify({ ...body, id, userId: identity.userId, userEmail: identity.userEmail })]);
      const { rows } = await db.query('SELECT * FROM axi_operational_records WHERE id=$1', [id]);
      return res.status(201).json({ success: true, transaction: rows[0], source: 'postgres' });
    } catch (error) {
      console.error('Postgres transaction create failed:', error);
      return res.status(503).json({ success: false, error: 'Transaction could not be persisted' });
    }
  });

  app.get('/api/kyc/list', requireAdminForOperational, async (_req, res) => {
    const db = getPool();
    if (!db) return res.status(503).json({success:false,error:'KYC database is unavailable.'});
    try {
      const {rows} = await db.query("SELECT id,user_id,user_email,status,payload,created_at,updated_at FROM axi_operational_records WHERE record_type='kyc' ORDER BY created_at DESC");
      return res.set('Cache-Control','no-store').json({success:true,submissions:rows.map(r=>({...r.payload,id:r.id,userId:r.user_id,userEmail:r.user_email,status:r.status,createdAt:r.created_at,updatedAt:r.updated_at})),source:'postgres'});
    } catch (error) {
      console.error('Postgres KYC read failed:',error);
      return res.status(503).json({success:false,error:'KYC records could not be loaded from PostgreSQL.'});
    }
  });

  app.post('/api/kyc/submit', requireUser, async (req, res) => {
    const body = asRecord(req.body);
    const identity = recordUser(req,body);
    if (!identity.userId || !identity.userEmail) return res.status(400).json({success:false,error:'Authenticated user identity is required'});
    const db = getPool();
    if (!db) return res.status(503).json({success:false,error:'KYC database is unavailable. No submission was recorded.'});
    const id = String(body.id || `KYC-${identity.userId}-${Date.now()}`).slice(0,160);
    const validation = validateKycDocumentReferences(body.documents);
    if (validation.error) return res.status(400).json({success:false,error:validation.error});
    const documents = validation.documents;
    const fileIds = validation.fileIds;
    const payload = {...body,id,userId:identity.userId,userEmail:identity.userEmail,status:'Pending'};
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      if (fileIds.length) {
        const owned = await client.query('SELECT id FROM axi_kyc_files WHERE user_id=$1 AND id=ANY($2::uuid[])',[identity.userId,fileIds]);
        if (owned.rowCount !== fileIds.length) { await client.query('ROLLBACK'); return res.status(403).json({success:false,error:'One or more KYC files do not belong to this customer account.'}); }
      }
      const inserted = await client.query(
        `INSERT INTO axi_operational_records(id,record_type,user_id,user_email,status,payload)
         VALUES($1,'kyc',$2,$3,'Pending',$4)
         ON CONFLICT(id) DO NOTHING RETURNING *`,
        [id,identity.userId,identity.userEmail,JSON.stringify(payload)]
      );
      if (!inserted.rows[0]) throw new Error('KYC reference is already in use by another record.');
      const userUpdate = await client.query("UPDATE axi_users SET verification_status='Pending',kyc_status='PENDING',status='Pending',updated_at=NOW() WHERE id=$1",[identity.userId]);
      if (!userUpdate.rowCount) throw new Error('Customer account record was not found.');
      await client.query(
        'INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,$2,$3,$4,$5::jsonb)',
        [identity.userEmail,'KYC_SUBMITTED',identity.userId,identity.userEmail,JSON.stringify({submissionId:id,documentCount:documents.length})]
      );
      await client.query('COMMIT');
      const adminRecipient = String(process.env.ADMIN_NOTIFICATION_EMAIL || process.env.ADMIN_EMAIL || String(process.env.ADMIN_EMAILS || '').split(',')[0] || '').trim();
      if (adminRecipient) {
        void sendAxiBrandedEmail(adminRecipient,'New KYC submission awaiting review',{
          event:'admin_notification',eyebrow:'Compliance queue',title:'New identity verification submission',
          preheader:'A customer submitted identity documents for manual review.',
          intro:'A customer identity verification submission is ready for compliance review.',
          rows:[['Applicant',String(payload.fullName || payload.name || identity.userEmail)],['Customer email',identity.userEmail],['Reference',id],['Documents',String(documents.length)],['Status','Pending review']],
          note:'Open the standalone administrator console and review the submitted documents before recording a decision.'
        }).catch(error => console.error('[Axi KYC] administrator notification email failed:',error));
      } else {
        console.warn('[Axi KYC] no administrator email notification recipient is configured (set ADMIN_NOTIFICATION_EMAIL or ADMIN_EMAIL).');
      }
      void sendAxiBrandedEmail(identity.userEmail,'Verification documents received',{
        event:'kyc_submitted',eyebrow:'Verification',title:'Verification documents received',
        preheader:'Your identity verification submission is pending review.',
        intro:'We received your verification submission. Your status is now pending review. You will be notified when a compliance decision is recorded.',
        firstName:String(payload.fullName || payload.name || '').trim().split(/\s+/)[0] || null,
        rows:[['Status','Pending review'],['Reference',id]],
        cta:{label:'Review your account',path:'/profile'}
      }).catch(error => console.error('[Axi KYC] submission email failed:',error));
      await telegramNotifyOperational('KYC_SUBMISSION_ALERT',{
        'Applicant':String(payload.fullName || payload.name || identity.userEmail),
        'Email':identity.userEmail,
        'Document Type':String(payload.type || payload.docType || 'Identity verification'),
        'Reference':String(payload.refCode || id),
        'Files':String(payload.fileName || (Array.isArray(payload.documents) ? `${payload.documents.length} document(s)` : 'Attached'))
      });
      return res.status(201).json({success:true,submission:inserted.rows[0],status:'Pending',source:'postgres'});
    } catch (error) {
      await client.query('ROLLBACK').catch(()=>{});
      console.error('Postgres KYC submit transaction failed:',error);
      return res.status(503).json({success:false,error:'KYC submission could not be committed. No verification status was changed.'});
    } finally { client.release(); }
  });

  app.post('/api/kyc/approve', requireAdminForOperational, async (req, res) => updateKycStatus(req, res, 'Approved'));
  app.post('/api/kyc/reject', requireAdminForOperational, async (req, res) => updateKycStatus(req, res, 'Rejected'));
}

async function updateKycStatus(req: Request,res: Response,status: string) {
  const id = String(req.body?.id || req.body?.submissionId || '');
  if (!id) return res.status(400).json({success:false,error:'KYC submission id is required'});
  const db = getPool();
  if (!db) return res.status(503).json({success:false,error:'KYC database is unavailable. No review status was changed.'});
  const verdict = status === 'Approved'
    ? {verificationStatus:'Approved',kycStatus:'VERIFIED',status:'Approved'}
    : {verificationStatus:'Flagged',kycStatus:'REJECTED',status:'Pending'};
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE axi_operational_records SET status=$2,payload=jsonb_set(payload,'{status}',to_jsonb($2::text),true),updated_at=NOW()
       WHERE id=$1 AND record_type='kyc' AND LOWER(status) IN ('pending','under review','under_review') RETURNING *`,
      [id,status]
    );
    if (!updated.rows[0]) {
      const existing = await client.query("SELECT status FROM axi_operational_records WHERE id=$1 AND record_type='kyc' LIMIT 1",[id]);
      await client.query('ROLLBACK');
      return existing.rows[0]
        ? res.status(409).json({success:false,error:'This KYC submission has already been reviewed.'})
        : res.status(404).json({success:false,error:'KYC submission not found'});
    }
    const userUpdate = await client.query(
      'UPDATE axi_users SET verification_status=$1,kyc_status=$2,status=$3,updated_at=NOW() WHERE id=$4',
      [verdict.verificationStatus,verdict.kycStatus,verdict.status,String(updated.rows[0].user_id || '')]
    );
    if (!userUpdate.rowCount) throw new Error('Customer account record was not found.');
    const actor = String((req as any).adminEmail || 'administrator');
    await client.query(
      'INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,$2,$3,$4,$5::jsonb)',
      [actor,status === 'Approved' ? 'KYC_APPROVED' : 'KYC_REJECTED',String(updated.rows[0].user_id || ''),String(updated.rows[0].user_email || ''),JSON.stringify({submissionId:id,reason:status === 'Rejected' ? String(req.body?.reason || '').slice(0,500) : null})]
    );
    await client.query('COMMIT');
    const recipient = String(updated.rows[0].user_email || '');
    const applicant = String(updated.rows[0].payload?.fullName || updated.rows[0].payload?.name || 'Client');
    const reason = String(req.body?.reason || 'Please review your identity documents and submit updated information.').slice(0,500);
    if (recipient) {
      void sendAxiBrandedEmail(recipient,status === 'Approved' ? 'Identity verification approved' : 'Identity verification update',{
        event:status === 'Approved' ? 'kyc_approved' : 'kyc_rejected',
        eyebrow:'Verification',
        title:status === 'Approved' ? 'Verification approved' : 'Verification update',
        preheader:'An update is available for your identity verification.',
        intro:status === 'Approved' ? 'Your identity verification has been approved.' : 'Your identity verification was not approved at this time. Review the note below and submit updated documents if requested.',
        firstName:applicant.trim().split(/\s+/)[0] || null,
        rows:[['Status',status === 'Approved' ? 'Approved' : 'Not approved'],['Reference',id]],
        cta:{label:'Review your account',path:'/profile'},
        note:status === 'Rejected' ? reason : 'Your account verification status has been updated.'
      }).catch((error:any) => console.warn('[Axi KYC] decision email not sent:',error?.message || error));
    }
    await telegramNotifyOperational(status === 'Approved' ? 'KYC_APPROVED' : 'KYC_REJECTED',{
      'Trader':String(updated.rows[0].user_email || updated.rows[0].user_id || '—'),
      'Reference':id,
      ...(status === 'Rejected' ? {'Reason':String(req.body?.reason || 'Document illegible or expired')} : {})
    });
    return res.json({success:true,submission:updated.rows[0],status,source:'postgres'});
  } catch (error) {
    await client.query('ROLLBACK').catch(()=>{});
    console.error('Postgres KYC status transaction failed:',error);
    return res.status(503).json({success:false,error:'KYC review could not be committed. No account verification status was changed.'});
  } finally { client.release(); }
}


