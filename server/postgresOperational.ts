import pg from 'pg';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { verifyAdminSession } from './adminAuth';
import { resolveCustomerSession } from './customerAuth';
import type { Express, NextFunction, Request, Response } from 'express';

const { Pool } = pg;
let pool: pg.Pool | null = null;
let initialized = false;
export function isOperationalPostgresReady() { return initialized; }

function getPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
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
// File-backed fallback stores for operational KYC/transaction records.
// When PostgreSQL is not configured (or temporarily unreachable / schema-drifted)
// these keep the admin + customer flows working instead of returning 503s.
// ---------------------------------------------------------------------------
const DATA_DIR = path.join(process.cwd(), 'data');
function readDataFile<T = any>(filename: string, defaultVal: T): T {
  const filePath = path.join(DATA_DIR, filename);
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
    }
  } catch (err) { console.warn(`Notice reading ${filename}:`, err); }
  return defaultVal;
}
function writeDataFile(filename: string, data: any) {
  const filePath = path.join(DATA_DIR, filename);
  try { fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8'); }
  catch (err) { console.warn(`Notice writing ${filename}:`, err); }
}

// ---------------------------------------------------------------------------
// KYC <-> user verification bridge + admin Telegram alerts.
// The legacy /api/kyc/* handlers in server.ts are shadowed by these operational
// routes (registered first), so user-state sync and alerts MUST happen here —
// both on the PostgreSQL path and on the file fallback path.
// ---------------------------------------------------------------------------
async function telegramNotifyOperational(kind: string, fields: Record<string, string>) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return;
  try {
    const head = kind === 'KYC_SUBMISSION_ALERT' ? '📋 *New KYC submission — action required*'
      : kind === 'KYC_APPROVED' ? '✅ *KYC approved*'
      : kind === 'KYC_REJECTED' ? '❌ *KYC rejected*'
      : `*${kind}*`;
    const lines = Object.entries(fields).map(([k, v]) => `*${k}:* ${String(v)}`).join('\n');
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: `${head}\n\n${lines}`, parse_mode: 'Markdown' })
    });
    if (!res.ok) console.warn('Telegram KYC alert failed:', String(await res.text()).slice(0, 200));
  } catch (error: any) { console.warn('Telegram KYC alert error:', error?.message); }
}

async function applyUserVerification(userId: string, userEmail: string, verdict: 'pending' | 'approved' | 'rejected') {
  const db = getPool();
  const state = verdict === 'approved' ? { verificationStatus: 'Approved', kycStatus: 'VERIFIED', status: 'Approved' }
    : verdict === 'rejected' ? { verificationStatus: 'Flagged', kycStatus: 'REJECTED', status: 'Pending' }
    : { verificationStatus: 'Pending', kycStatus: 'PENDING', status: 'Pending' };
  const id = String(userId || '').trim();
  const email = String(userEmail || '').trim().toLowerCase();
  if (db && (id || email)) {
    try {
      const where = id && email ? '(id=$1 OR LOWER(email)=LOWER($2))' : id ? 'id=$1' : 'LOWER(email)=LOWER($1)';
      const params = id && email ? [id, email] : [id || email];
      await db.query('UPDATE axi_users SET verification_status=$' + (params.length + 1) + ', kyc_status=$' + (params.length + 2) + ', status=$' + (params.length + 3) + ', updated_at=NOW() WHERE ' + where, [...params, state.verificationStatus, state.kycStatus, state.status]);
      return;
    } catch (error: any) { console.warn('Postgres user verification sync failed; using file fallback:', error?.message); }
  }
  try {
    const users = readDataFile<any[]>('users.json', []);
    let changed = false;
    for (const u of users) {
      const matches = (id && String(u.id || '') === id) || (email && String(u.email || '').toLowerCase() === email);
      if (matches) { u.verificationStatus = state.verificationStatus; u.kycStatus = state.kycStatus; u.status = state.status; changed = true; }
    }
    if (changed) writeDataFile('users.json', users);
  } catch (error: any) { console.warn('File user verification sync failed:', error?.message); }
}

function kycFileRows() {
  const records = readDataFile<any[]>('kyc.json', []);
  return records.map((r) => ({
    ...(r.payload && typeof r.payload === 'object' ? r.payload : {}),
    id: String(r.id || r.payload?.id || ''),
    userId: String(r.userId || r.user_id || ''),
    userEmail: String(r.userEmail || r.user_email || r.payload?.userEmail || ''),
    status: String(r.status || r.payload?.status || 'Pending'),
    createdAt: r.createdAt || r.created_at || new Date().toISOString(),
    updatedAt: r.updatedAt || r.updated_at || r.createdAt || new Date().toISOString()
  }));
}
function kycFileWriteOne(id: string, patch: Partial<any> = {}, body: any = null) {
  const records = readDataFile<any[]>('kyc.json', []);
  const index = records.findIndex((r) => String(r.id) === String(id));
  let record: any;
  if (index >= 0) {
    record = { ...records[index], ...patch, id, updatedAt: new Date().toISOString() };
    if (body && record.payload && typeof record.payload === 'object') record.payload = { ...record.payload, ...body };
    records[index] = record;
  } else {
    record = {
      id, userId: String(body?.userId || ''), userEmail: String(body?.userEmail || '').toLowerCase(),
      status: String(patch.status || body?.status || 'Pending'), payload: { ...(body || {}) },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    };
    records.unshift(record);
  }
  writeDataFile('kyc.json', records);
  return {
    ...(record.payload && typeof record.payload === 'object' ? record.payload : {}),
    id: record.id, userId: record.userId, userEmail: record.userEmail,
    status: record.status, createdAt: record.createdAt, updatedAt: record.updatedAt
  };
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
      const { rows } = await db.query("SELECT id, record_type AS type, user_id, user_email, status, amount, currency, payload, created_at, updated_at FROM axi_operational_records WHERE record_type='transaction' AND user_id=$1 ORDER BY created_at DESC", [userId]);
      return res.json({ success: true, transactions: rows.map((r) => ({ ...r.payload, id: r.id, status: r.status, amount: r.amount === null ? r.payload?.amount : Number(r.amount), currency: r.currency, createdAt: r.created_at })), source: 'postgres' });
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
    if (!db) return res.json({ success: true, submissions: kycFileRows(), source: 'file' });
    try {
      const { rows } = await db.query("SELECT id,user_id,user_email,status,payload,created_at,updated_at FROM axi_operational_records WHERE record_type='kyc' ORDER BY created_at DESC");
      return res.json({ success: true, submissions: rows.map((r) => ({ ...r.payload, id: r.id, userId: r.user_id, userEmail: r.user_email, status: r.status, createdAt: r.created_at, updatedAt: r.updated_at })), source: 'postgres' });
    } catch (error) {
      console.error('Postgres KYC read failed; using file fallback:', error);
      return res.json({ success: true, submissions: kycFileRows(), source: 'file' });
    }
  });

  app.post('/api/kyc/submit', requireUser, async (req, res) => {
    const body = asRecord(req.body);
    const identity = recordUser(req, body);
    if (!identity.userId || !identity.userEmail) return res.status(400).json({ success:false,error:'Authenticated user identity is required' });
    const id = String(body.id || `KYC-${identity.userId}-${Date.now()}`).slice(0,160);
    const payload = { ...body,id,userId:identity.userId,userEmail:identity.userEmail,status:'Pending' };
    const db = getPool();
    if (!db) {
      if (process.env.NODE_ENV === 'production') return res.status(503).json({success:false,error:'KYC database is unavailable. No submission was recorded.'});
      const written = kycFileWriteOne(id,{},payload);
      await applyUserVerification(identity.userId,identity.userEmail,'pending');
      return res.status(201).json({success:true,submission:written,status:'Pending',source:'file'});
    }
    try {
      const result = await db.query(
        `INSERT INTO axi_operational_records(id,record_type,user_id,user_email,status,payload)
         VALUES($1,'kyc',$2,$3,'Pending',$4)
         ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=NOW()
         WHERE axi_operational_records.record_type='kyc' AND axi_operational_records.user_id=EXCLUDED.user_id
         RETURNING *`,
        [id,identity.userId,identity.userEmail,JSON.stringify(payload)]
      );
      if (!result.rows[0]) return res.status(409).json({success:false,error:'That KYC reference is already in use.'});
      await applyUserVerification(identity.userId,identity.userEmail,'pending');
      await telegramNotifyOperational('KYC_SUBMISSION_ALERT',{
        'Applicant':String(payload.fullName || payload.name || identity.userEmail || '—'),
        'Email':identity.userEmail,
        'Document Type':String(payload.type || payload.docType || 'Identity verification'),
        'Reference':String(payload.refCode || payload.id || id),
        'Files':String(payload.fileName || (Array.isArray(payload.documents) ? `${payload.documents.length} document(s)` : 'Attached'))
      });
      return res.status(201).json({success:true,submission:result.rows[0],status:'Pending',source:'postgres'});
    } catch (error) {
      console.error('Postgres KYC submit failed:',error);
      if (process.env.NODE_ENV === 'production') return res.status(503).json({success:false,error:'KYC submission could not be committed to PostgreSQL. No submission was recorded.'});
      return res.status(503).json({success:false,error:'KYC submission could not be saved.'});
    }
  });

  app.post('/api/kyc/approve', requireAdminForOperational, async (req, res) => updateKycStatus(req, res, 'Approved'));
  app.post('/api/kyc/reject', requireAdminForOperational, async (req, res) => updateKycStatus(req, res, 'Rejected'));
}

async function updateKycStatus(req: Request, res: Response, status: string) {
  const id = String(req.body?.id || req.body?.submissionId || '');
  if (!id) return res.status(400).json({ success: false, error: 'KYC submission id is required' });
  const db = getPool();
  const verdict: 'approved' | 'rejected' = status === 'Approved' ? 'approved' : 'rejected';
  if (!db) {
    if (process.env.NODE_ENV === 'production') return res.status(503).json({success:false,error:'KYC database is unavailable. No review status was changed.'});
    const existing = kycFileRows().find((k) => String(k.id) === String(id));
    if (!existing) return res.status(404).json({ success: false, error: 'KYC submission not found' });
    const updated = kycFileWriteOne(id, { status, ...(status === 'Rejected' ? { rejectedReason: String(req.body?.reason || '') } : {}) });
    await applyUserVerification(String(existing.userId || ''), String(existing.userEmail || ''), verdict);
    await telegramNotifyOperational(status === 'Approved' ? 'KYC_APPROVED' : 'KYC_REJECTED', {
      'Trader': `${String(existing.userId || existing.userEmail || '—')}${existing.userEmail ? ` (${existing.userEmail})` : ''}`,
      'Reference': id,
      ...(status === 'Rejected' ? { 'Reason': String(req.body?.reason || 'Document illegible or expired') } : {})
    });
    return res.json({ success: true, submission: updated, status, source: 'file' });
  }
  try {
    const { rows } = await db.query(`UPDATE axi_operational_records SET status=$2,payload=jsonb_set(payload,'{status}',to_jsonb($2::text),true),updated_at=NOW() WHERE id=$1 AND record_type='kyc' RETURNING *`, [id, status]);
    if (!rows[0]) return res.status(404).json({ success: false, error: 'KYC submission not found' });
    await applyUserVerification(String(rows[0].user_id || ''), String(rows[0].user_email || ''), verdict);
    await telegramNotifyOperational(status === 'Approved' ? 'KYC_APPROVED' : 'KYC_REJECTED', {
      'Trader': String(rows[0].user_email || rows[0].user_id || '—'),
      'Reference': id,
      ...(status === 'Rejected' ? { 'Reason': String(req.body?.reason || 'Document illegible or expired') } : {})
    });
    return res.json({ success: true, submission: rows[0], status, source: 'postgres' });
  } catch (error) {
    console.error('Postgres KYC status update failed:', error);
    if (process.env.NODE_ENV === 'production') return res.status(503).json({success:false,error:'KYC review status could not be committed to PostgreSQL. No status was changed.'});
    const existing = kycFileRows().find((k) => String(k.id) === String(id));
    if (!existing) return res.status(404).json({ success: false, error: 'KYC submission not found' });
    const updated = kycFileWriteOne(id, { status, ...(status === 'Rejected' ? { rejectedReason: String(req.body?.reason || '') } : {}) });
    await applyUserVerification(String(existing.userId || ''), String(existing.userEmail || ''), verdict);
    await telegramNotifyOperational(status === 'Approved' ? 'KYC_APPROVED' : 'KYC_REJECTED', {
      'Trader': String(existing.userEmail || existing.userId || '—'),
      'Reference': id,
      ...(status === 'Rejected' ? { 'Reason': String(req.body?.reason || 'Document illegible or expired') } : {})
    });
    return res.json({ success: true, submission: updated, status, source: 'file' });
  }
}

async function requireAdminForOperational(req: Request, res: Response, next: NextFunction) {
  const match = String(req.headers.authorization || '').match(/^Bearer\\s+(.+)$/i);
  const session = verifyAdminSession(match?.[1] || '');
  if (!session) return res.status(401).json({ success: false, error: 'Administrator authentication required' });
  (req as any).adminEmail = session.email;
  (req as any).admin = { email: session.email };
  return next();
}
