import crypto from 'node:crypto';
import pg from 'pg';
import { postgresSsl } from './postgresConfig';
import express, { type Express, type Request, type Response } from 'express';
import { requireAuth, requireAdmin } from './adminAuth';
import { sendAxiEmail } from '../emailService';

const { Pool } = pg;
let pool: pg.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: postgresSsl(),
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000
  });
  return pool;
}

async function ensureSchema() {
  if (schemaReady) return schemaReady;
  schemaReady = (async () => {
    const d = db();
    if (!d) throw new Error('PostgreSQL is not configured');
    await d.query(`
      CREATE TABLE IF NOT EXISTS axi_support_conversations (
        id UUID PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES axi_users(id) ON DELETE CASCADE,
        user_email TEXT NOT NULL,
        subject TEXT NOT NULL DEFAULT 'Account support',
        status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
        unread_admin INTEGER NOT NULL DEFAULT 0,
        last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS axi_support_one_open_per_user
        ON axi_support_conversations(user_id) WHERE status='OPEN';
      CREATE INDEX IF NOT EXISTS axi_support_conversations_updated_idx
        ON axi_support_conversations(last_message_at DESC);
      CREATE TABLE IF NOT EXISTS axi_support_messages (
        id UUID PRIMARY KEY,
        conversation_id UUID NOT NULL REFERENCES axi_support_conversations(id) ON DELETE CASCADE,
        sender_role TEXT NOT NULL CHECK (sender_role IN ('CUSTOMER','ADMIN')),
        sender_id TEXT NOT NULL DEFAULT '',
        sender_email TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL,
        read_by_admin_at TIMESTAMPTZ,
        read_by_user_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS axi_support_messages_conversation_idx
        ON axi_support_messages(conversation_id, created_at ASC);
      /*
       * Attachments for support messages: screenshots, files, audio.
       *
       * Stored in Postgres (bytea) with the same signature-sniffing discipline as
       * KYC uploads, so a renamed executable cannot be served as an image. Rows are
       * reachable only by their message's owner or an administrator -- the id is a
       * UUID and the fetch routes check the relationship, never trusting the id
       * alone.
       */
      CREATE TABLE IF NOT EXISTS axi_support_attachments (
        id UUID PRIMARY KEY,
        conversation_id UUID NOT NULL REFERENCES axi_support_conversations(id) ON DELETE CASCADE,
        message_id UUID NOT NULL REFERENCES axi_support_messages(id) ON DELETE CASCADE,
        uploader_role TEXT NOT NULL CHECK (uploader_role IN ('CUSTOMER','ADMIN')),
        file_name TEXT NOT NULL DEFAULT 'attachment',
        content_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        file_data BYTEA NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS axi_support_attachments_message_idx
        ON axi_support_attachments(message_id);
      CREATE INDEX IF NOT EXISTS axi_support_attachments_conversation_idx
        ON axi_support_attachments(conversation_id);
      CREATE TABLE IF NOT EXISTS axi_admin_email_log (
        id UUID PRIMARY KEY,
        recipient_email TEXT NOT NULL,
        recipient_user_id TEXT,
        subject TEXT NOT NULL,
        body_text TEXT NOT NULL,
        status TEXT NOT NULL,
        sent_by TEXT NOT NULL,
        error_message TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS axi_admin_email_log_created_idx
        ON axi_admin_email_log(created_at DESC);
    `);
  })().catch((error) => { schemaReady = null; throw error; });
  return schemaReady;
}

function customer(req: Request) {
  const user = (req as any).user || {};
  return { id: String(user.uid || ''), email: String(user.email || '').trim().toLowerCase() };
}
function admin(req: Request) { return String((req as any).adminEmail || 'admin'); }
function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c] as string));
}
function safeText(value: unknown, max: number) { return String(value || '').trim().slice(0, max); }

/*
 * Attachment handling.
 *
 * Uploads are sniffed by magic bytes rather than trusted by their declared type:
 * a file named "receipt.png" that is actually an HTML or executable payload must
 * be rejected, because it will later be served back from our own origin. Serving
 * always re-derives the content type from the stored value and sets
 * X-Content-Type-Options: nosniff, so the browser cannot be talked into treating
 * an image as a document.
 */
export const ATTACHMENT_LIMIT_BYTES = 5 * 1024 * 1024;

// Clients send file bytes as application/octet-stream and preserve the original
// MIME type in X-File-Type. This list also keeps older API clients working.
const RAW_ATTACHMENT_TYPES = [
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf',
  'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/mp4', 'audio/x-m4a',
  'audio/webm', 'audio/flac', 'audio/aac', 'application/zip', 'application/octet-stream',
  'application/msword', 'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain', 'text/csv', 'text/markdown',
];

type Sniffed = { contentType: string; kind: 'image' | 'audio' | 'file' } | null;

function fileExtension(fileName: string) {
  const parts = String(fileName || '').toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() || '' : '';
}

function textAttachment(data: Buffer, declared: string, extension: string): Sniffed {
  const textExtensions = new Set(['txt', 'csv', 'md']);
  if (!textExtensions.has(extension) && !declared.startsWith('text/')) return null;
  // Never turn an HTML/JSON/binary payload into an inline-looking text file.
  if (declared.includes('html') || data.includes(0)) return null;
  const text = data.toString('utf8');
  if (text.includes('\uFFFD') || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) return null;
  if (/<(?:!doctype|html|script|iframe|object|embed)\b/i.test(text)) return null;
  const contentType = extension === 'csv' || declared.includes('csv')
    ? 'text/csv'
    : extension === 'md' || declared.includes('markdown') ? 'text/markdown' : 'text/plain';
  return { contentType, kind: 'file' };
}

/** Inspect magic bytes and a safe extension; declared MIME types are never trusted alone. */
export function sniffAttachment(data: Buffer, declared = '', fileName = ''): Sniffed {
  const d = data;
  const mime = declared.toLowerCase().split(';')[0].trim();
  const extension = fileExtension(fileName);
  const start = (n: number) => d.subarray(0, n).toString('ascii');
  if (d.length >= 8 && d.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { contentType: 'image/png', kind: 'image' };
  if (d.length >= 3 && d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return { contentType: 'image/jpeg', kind: 'image' };
  if (d.length >= 12 && start(4) === 'RIFF' && d.subarray(8, 12).toString('ascii') === 'WEBP') return { contentType: 'image/webp', kind: 'image' };
  if (d.length >= 6 && (start(6) === 'GIF87a' || start(6) === 'GIF89a')) return { contentType: 'image/gif', kind: 'image' };
  if (d.length >= 5 && start(5) === '%PDF-') return { contentType: 'application/pdf', kind: 'file' };
  if (d.length >= 12 && start(4) === 'RIFF' && d.subarray(8, 12).toString('ascii') === 'WAVE') return { contentType: 'audio/wav', kind: 'audio' };
  if (d.length >= 4 && start(4) === 'OggS') return { contentType: 'audio/ogg', kind: 'audio' };
  if (d.length >= 4 && start(4) === 'fLaC') return { contentType: 'audio/flac', kind: 'audio' };
  // MP4/M4A and WebM share an ISO-BMFF / EBML container header.
  if (d.length >= 12 && d.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = d.subarray(8, 12).toString('ascii');
    const audio = brand.startsWith('M4A') || mime.startsWith('audio/') || extension === 'm4a';
    return audio ? { contentType: 'audio/mp4', kind: 'audio' } : { contentType: 'video/mp4', kind: 'file' };
  }
  if (d.length >= 4 && d.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    const audio = mime.startsWith('audio/');
    return { contentType: audio ? 'audio/webm' : 'video/webm', kind: audio ? 'audio' : 'file' };
  }
  const id3 = d.length >= 3 && d[0] === 0x49 && d[1] === 0x44 && d[2] === 0x33;
  const mpegFrame = d.length >= 2 && d[0] === 0xff && (d[1] & 0xe0) === 0xe0;
  const adtsFrame = d.length >= 2 && d[0] === 0xff && (d[1] & 0xf6) === 0xf0;
  if (id3 || (mpegFrame && (mime.startsWith('audio/') || extension === 'mp3'))) return { contentType: 'audio/mpeg', kind: 'audio' };
  if (adtsFrame && (mime.startsWith('audio/') || extension === 'aac')) return { contentType: 'audio/aac', kind: 'audio' };
  // OLE office documents are downloads only; do not accept an arbitrary OLE
  // payload merely because it has a document-looking filename.
  if (d.length >= 8 && d.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) {
    if (extension === 'xls' || mime.includes('excel')) return { contentType: 'application/vnd.ms-excel', kind: 'file' };
    if (extension === 'doc' || mime.includes('msword')) return { contentType: 'application/msword', kind: 'file' };
    return null;
  }
  // ZIP-based office formats and zip archives are opaque downloads, never inline.
  if (d.length >= 4 && d[0] === 0x50 && d[1] === 0x4b) return { contentType: 'application/zip', kind: 'file' };
  return textAttachment(d, mime, extension);
}

export function attachmentKind(contentType: string): 'image' | 'audio' | 'file' {
  if (contentType.startsWith('image/')) return 'image';
  if (contentType.startsWith('audio/')) return 'audio';
  return 'file';
}

function safeFileName(raw: unknown, fallback = 'attachment') {
  let name = String(raw || fallback).slice(0, 300);
  try { name = decodeURIComponent(name); } catch { /* keep raw */ }
  return name.replace(/[\u0000-\u001f\u007f/\\"<>|:*?]/g, '_').slice(0, 180) || fallback;
}

/** Reads the raw upload body. Returns null when the payload is absent or too big. */
function readUpload(req: Request): Buffer | null {
  const body = (req as any).body;
  if (!Buffer.isBuffer(body)) return null;
  if (!body.length || body.length > ATTACHMENT_LIMIT_BYTES) return null;
  return body;
}

function sniffRequestAttachment(req: Request, upload: Buffer): Sniffed {
  return sniffAttachment(
    upload,
    String(req.headers['x-file-type'] || req.headers['content-type'] || ''),
    safeFileName(req.headers['x-file-name']),
  );
}

async function attachToList(d: pg.Pool, messages: any[]) {
  if (!messages.length) return messages;
  const ids = messages.map((m) => String(m.id));
  const found = await d.query(
    'SELECT id,message_id,file_name,content_type,file_size FROM axi_support_attachments WHERE message_id = ANY($1::uuid[]) ORDER BY created_at ASC',
    [ids]
  );
  const byMessage = new Map<string, any[]>();
  for (const row of found.rows) {
    const list = byMessage.get(String(row.message_id)) || [];
    list.push({
      id: row.id,
      fileName: row.file_name,
      contentType: row.content_type,
      size: Number(row.file_size),
      kind: attachmentKind(String(row.content_type)),
    });
    byMessage.set(String(row.message_id), list);
  }
  return messages.map((m) => ({ ...m, attachments: byMessage.get(String(m.id)) || [] }));
}

function sendAttachment(res: Response, file: any) {
  const type = String(file.content_type || 'application/octet-stream');
  const inline = type.startsWith('image/') || type.startsWith('audio/') || type === 'application/pdf';
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Length', String(file.file_size));
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${String(file.file_name).replace(/["\\\r\n]/g, '_')}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(file.file_data);
}

export function registerSupportControlPlane(app: Express) {
  // Customer chat history is always scoped to the authenticated session.
  app.get('/api/support/conversation', requireAuth, async (req, res) => {
    try {
      await ensureSchema();
      const d = db()!;
      const me = customer(req);
      if (!me.id) return res.status(401).json({ success: false, error: 'Authentication required' });
      const found = await d.query(
        'SELECT id,subject,status,unread_admin,last_message_at,created_at FROM axi_support_conversations WHERE user_id=$1 ORDER BY last_message_at DESC LIMIT 1',
        [me.id]
      );
      if (!found.rows[0]) return res.json({ success: true, conversation: null, messages: [] });
      const conversation = found.rows[0];
      const messages = await d.query(
        'SELECT id,sender_role,body,created_at FROM axi_support_messages WHERE conversation_id=$1 ORDER BY created_at ASC LIMIT 200',
        [conversation.id]
      );
      await d.query(
        "UPDATE axi_support_messages SET read_by_user_at=NOW() WHERE conversation_id=$1 AND sender_role='ADMIN' AND read_by_user_at IS NULL",
        [conversation.id]
      );
      const withAttachments = await attachToList(d, messages.rows);
      return res.set('Cache-Control', 'no-store').json({ success: true, conversation, messages: withAttachments });
    } catch (error) {
      console.error('[AXI support] customer conversation read failed:', error);
      return res.status(503).json({ success: false, error: 'Live support is temporarily unavailable.' });
    }
  });

  app.post('/api/support/messages', requireAuth, express.raw({
    type: RAW_ATTACHMENT_TYPES,
    limit: ATTACHMENT_LIMIT_BYTES
  }), async (req, res) => {
    const headerText = (() => {
      const raw = String(req.headers['x-message'] || '');
      if (!raw) return '';
      try { return decodeURIComponent(raw); } catch { return raw; }
    })();
    const rawBody = (req as any).body;
    if (Buffer.isBuffer(rawBody) && rawBody.length > ATTACHMENT_LIMIT_BYTES) {
      return res.status(413).json({ success: false, error: 'Attachments must be 5 MB or smaller.' });
    }
    const hasRawBody = Buffer.isBuffer(rawBody) && rawBody.length > 0;
    const body = safeText(req.body?.message, 3000) || safeText(headerText, 3000);
    const upload = readUpload(req);
    if (hasRawBody && !upload) return res.status(400).json({ success: false, error: 'The attachment could not be read.' });
    if (!body && !upload) return res.status(400).json({ success: false, error: 'Enter a message before sending.' });
    const me = customer(req);
    if (!me.id || !me.email) return res.status(401).json({ success: false, error: 'Authentication required' });
    try {
      await ensureSchema();
      const d = db()!;
      const client = await d.connect();
      try {
        await client.query('BEGIN');
        const account = await client.query('SELECT id,email FROM axi_users WHERE id=$1 FOR UPDATE', [me.id]);
        if (!account.rows[0]) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, error: 'Customer account record not found.' }); }
        let conversation = await client.query(
          "SELECT id FROM axi_support_conversations WHERE user_id=$1 AND status='OPEN' ORDER BY last_message_at DESC LIMIT 1 FOR UPDATE",
          [me.id]
        );
        let conversationId = conversation.rows[0]?.id;
        if (!conversationId) {
          conversationId = crypto.randomUUID();
          await client.query(
            "INSERT INTO axi_support_conversations(id,user_id,user_email,subject,status) VALUES($1,$2,$3,'Account support','OPEN')",
            [conversationId, me.id, account.rows[0].email]
          );
        }
        const messageId = crypto.randomUUID();
        await client.query(
          "INSERT INTO axi_support_messages(id,conversation_id,sender_role,sender_id,sender_email,body) VALUES($1,$2,'CUSTOMER',$3,$4,$5)",
          [messageId, conversationId, me.id, account.rows[0].email, body]
        );
        if (upload) {
          const sniffed = sniffRequestAttachment(req, upload);
          if (!sniffed) { await client.query('ROLLBACK'); return res.status(415).json({ success: false, error: 'That file type is not supported. Attach an image, PDF, audio clip or document.' }); }
          await client.query(
            "INSERT INTO axi_support_attachments(id,conversation_id,message_id,uploader_role,file_name,content_type,file_size,file_data) VALUES($1,$2,$3,'CUSTOMER',$4,$5,$6,$7)",
            [crypto.randomUUID(), conversationId, messageId, safeFileName(req.headers['x-file-name']), sniffed.contentType, upload.length, upload]
          );
        }
        await client.query(
          'UPDATE axi_support_conversations SET user_email=$2,unread_admin=unread_admin+1,last_message_at=NOW(),updated_at=NOW() WHERE id=$1',
          [conversationId, account.rows[0].email]
        );
        await client.query('COMMIT');
        return res.status(201).json({ success: true, conversationId });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally { client.release(); }
    } catch (error) {
      console.error('[AXI support] customer message could not be saved:', error);
      return res.status(503).json({ success: false, error: 'Your message was not saved. Please try again.' });
    }
  });

  /*
   * Attachment bytes, for the conversation's owner or an administrator.
   *
   * The id is a UUID, but access is decided by the relationship, not the id: a
   * customer can only read attachments on their own conversation. Content-Type
   * comes from what was sniffed at upload time, and nosniff stops the browser
   * from re-interpreting the bytes.
   */
  app.get('/api/support/attachments/:id', requireAuth, async (req: Request, res: Response) => {
    try {
      await ensureSchema();
      const d = db()!;
      const me = customer(req);
      const result = await d.query(
        `SELECT a.file_name, a.content_type, a.file_size, a.file_data
           FROM axi_support_attachments a
           JOIN axi_support_conversations c ON c.id = a.conversation_id
          WHERE a.id=$1 AND c.user_id=$2 LIMIT 1`,
        [String(req.params.id), me.id]
      );
      const file = result.rows[0];
      if (!file) return res.status(404).json({ success: false, error: 'Attachment not found.' });
      return sendAttachment(res, file);
    } catch (error) {
      console.error('[AXI support] attachment read failed:', error);
      return res.status(503).json({ success: false, error: 'Attachment retrieval is unavailable.' });
    }
  });

  app.get('/api/admin/support/attachments/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      await ensureSchema();
      const d = db()!;
      const result = await d.query(
        'SELECT file_name, content_type, file_size, file_data FROM axi_support_attachments WHERE id=$1 LIMIT 1',
        [String(req.params.id)]
      );
      const file = result.rows[0];
      if (!file) return res.status(404).json({ success: false, error: 'Attachment not found.' });
      return sendAttachment(res, file);
    } catch (error) {
      console.error('[AXI support] admin attachment read failed:', error);
      return res.status(503).json({ success: false, error: 'Attachment retrieval is unavailable.' });
    }
  });

  app.get('/api/admin/support/conversations', requireAdmin, async (_req, res) => {
    try {
      await ensureSchema();
      const d = db()!;
      const result = await d.query(`
        SELECT c.id,c.user_id,c.user_email,c.subject,c.status,c.unread_admin,c.last_message_at,c.created_at,
          COALESCE(u.name,'') AS user_name,
          (SELECT m.body FROM axi_support_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
          (SELECT m.sender_role FROM axi_support_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender,
          EXISTS (
            SELECT 1 FROM axi_support_messages m
            JOIN axi_support_attachments a ON a.message_id=m.id
            WHERE m.conversation_id=c.id
          ) AS has_attachments
        FROM axi_support_conversations c
        LEFT JOIN axi_users u ON u.id=c.user_id
        ORDER BY c.last_message_at DESC
        LIMIT 300
      `);
      return res.set('Cache-Control', 'no-store').json({ success: true, conversations: result.rows, source: 'postgres' });
    } catch (error) {
      console.error('[AXI support] admin inbox read failed:', error);
      return res.status(503).json({ success: false, error: 'Live support inbox is unavailable.' });
    }
  });

  app.get('/api/admin/support/conversations/:id/messages', requireAdmin, async (req, res) => {
    try {
      await ensureSchema();
      const d = db()!;
      const id = String(req.params.id || '');
      const conversation = await d.query('SELECT * FROM axi_support_conversations WHERE id=$1', [id]);
      if (!conversation.rows[0]) return res.status(404).json({ success: false, error: 'Conversation not found.' });
      await d.query(
        "UPDATE axi_support_messages SET read_by_admin_at=NOW() WHERE conversation_id=$1 AND sender_role='CUSTOMER' AND read_by_admin_at IS NULL",
        [id]
      );
      await d.query('UPDATE axi_support_conversations SET unread_admin=0,updated_at=NOW() WHERE id=$1', [id]);
      const messages = await d.query(
        'SELECT id,sender_role,sender_email,body,created_at FROM axi_support_messages WHERE conversation_id=$1 ORDER BY created_at ASC LIMIT 500',
        [id]
      );
      const withAttachments = await attachToList(d, messages.rows);
      return res.set('Cache-Control', 'no-store').json({ success: true, conversation: conversation.rows[0], messages: withAttachments });
    } catch (error) {
      console.error('[AXI support] conversation detail read failed:', error);
      return res.status(503).json({ success: false, error: 'Conversation messages are unavailable.' });
    }
  });

  app.post('/api/admin/support/conversations/:id/reply', requireAdmin, express.raw({
    type: RAW_ATTACHMENT_TYPES,
    limit: ATTACHMENT_LIMIT_BYTES
  }), async (req, res) => {
    const headerText = (() => {
      const raw = String(req.headers['x-message'] || '');
      if (!raw) return '';
      try { return decodeURIComponent(raw); } catch { return raw; }
    })();
    const rawBody = (req as any).body;
    if (Buffer.isBuffer(rawBody) && rawBody.length > ATTACHMENT_LIMIT_BYTES) {
      return res.status(413).json({ success: false, error: 'Attachments must be 5 MB or smaller.' });
    }
    const hasRawBody = Buffer.isBuffer(rawBody) && rawBody.length > 0;
    const message = safeText(req.body?.message, 3000) || safeText(headerText, 3000);
    const upload = readUpload(req);
    if (hasRawBody && !upload) return res.status(400).json({ success: false, error: 'The attachment could not be read.' });
    if (!message && !upload) return res.status(400).json({ success: false, error: 'Reply text is required.' });
    try {
      await ensureSchema();
      const d = db()!;
      const id = String(req.params.id || '');
      const result = await d.query('SELECT * FROM axi_support_conversations WHERE id=$1', [id]);
      const conversation = result.rows[0];
      if (!conversation) return res.status(404).json({ success: false, error: 'Conversation not found.' });
      const actor = admin(req);
      const adminMessageId = crypto.randomUUID();
      await d.query(
        "INSERT INTO axi_support_messages(id,conversation_id,sender_role,sender_id,sender_email,body) VALUES($1,$2,'ADMIN',$3,$3,$4)",
        [adminMessageId, id, actor, message]
      );
      if (upload) {
        const sniffed = sniffRequestAttachment(req, upload);
        if (!sniffed) { await d.query('DELETE FROM axi_support_messages WHERE id=$1', [adminMessageId]); return res.status(415).json({ success: false, error: 'That file type is not supported. Attach an image, PDF, audio clip or document.' }); }
        await d.query(
          "INSERT INTO axi_support_attachments(id,conversation_id,message_id,uploader_role,file_name,content_type,file_size,file_data) VALUES($1,$2,$3,'ADMIN',$4,$5,$6,$7)",
          [crypto.randomUUID(), id, adminMessageId, safeFileName(req.headers['x-file-name']), sniffed.contentType, upload.length, upload]
        );
      }
      await d.query('UPDATE axi_support_conversations SET last_message_at=NOW(),updated_at=NOW() WHERE id=$1', [id]);
      await d.query(
        "INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'SUPPORT_CHAT_REPLY',$2,$3,$4)",
        [actor, conversation.user_id, conversation.user_email, JSON.stringify({ conversationId: id })]
      );
      // The in-app reply is authoritative. Email is only a best-effort notification.
      try {
        await sendAxiEmail(
          conversation.user_email,
          'Axi Trades support replied to your message',
          'Axi Trades Support',
          `<p>Our support team has replied to your message.</p><p>Sign in to your Axi Trades account to view the conversation.</p>`
        );
      } catch (error: any) {
        console.warn('[AXI support] reply notification email was not sent:', error?.message || error);
      }
      return res.json({ success: true });
    } catch (error) {
      console.error('[AXI support] admin reply failed:', error);
      return res.status(503).json({ success: false, error: 'The reply could not be saved.' });
    }
  });

  app.post('/api/admin/support/conversations/:id/status', requireAdmin, async (req, res) => {
    const status = String(req.body?.status || '').toUpperCase();
    if (!['OPEN','CLOSED'].includes(status)) return res.status(400).json({ success: false, error: 'Status must be OPEN or CLOSED.' });
    try {
      await ensureSchema();
      const d = db()!;
      const id = String(req.params.id || '');
      const current = await d.query('SELECT * FROM axi_support_conversations WHERE id=$1', [id]);
      if (!current.rows[0]) return res.status(404).json({ success: false, error: 'Conversation not found.' });
      if (status === 'OPEN') {
        const other = await d.query("SELECT id FROM axi_support_conversations WHERE user_id=$1 AND status='OPEN' AND id<>$2 LIMIT 1", [current.rows[0].user_id, id]);
        if (other.rows[0]) return res.status(409).json({ success: false, error: 'This customer already has another open conversation.' });
      }
      await d.query('UPDATE axi_support_conversations SET status=$2,updated_at=NOW() WHERE id=$1', [id, status]);
      await d.query(
        "INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'SUPPORT_CHAT_STATUS',$2,$3,$4)",
        [admin(req), current.rows[0].user_id, current.rows[0].user_email, JSON.stringify({ conversationId: id, status })]
      );
      return res.json({ success: true, status });
    } catch (error) {
      console.error('[AXI support] conversation status update failed:', error);
      return res.status(503).json({ success: false, error: 'Conversation status could not be updated.' });
    }
  });

  app.post('/api/admin/send-email', requireAdmin, async (req, res) => {
    const userId = safeText(req.body?.userId, 160);
    const email = safeText(req.body?.email, 254).toLowerCase();
    const subject = safeText(req.body?.subject, 180);
    const title = safeText(req.body?.title || req.body?.subject, 140);
    const message = safeText(req.body?.message, 8000);
    if (!subject || !message || (!userId && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))) {
      return res.status(400).json({ success: false, error: 'Choose a customer or enter a valid email, then provide a subject and message.' });
    }
    try {
      await ensureSchema();
      const d = db()!;
      let recipient = email;
      let recipientId: string | null = null;
      if (userId) {
        const found = await d.query('SELECT id,email,name FROM axi_users WHERE id=$1', [userId]);
        if (!found.rows[0]) return res.status(404).json({ success: false, error: 'Customer account not found.' });
        recipient = String(found.rows[0].email);
        recipientId = String(found.rows[0].id);
      }
      const actor = admin(req);
      const id = crypto.randomUUID();
      try {
        const html = `<p>Hello, </p><p>${escapeHtml(message).replace(/\r?\n/g, '<br>')}</p><p>Regards,<br>Axi Trades Client Support</p>`;
        await sendAxiEmail(recipient, subject, title, html, 'A message from Axi Trades Client Support');
        await d.query(
          "INSERT INTO axi_admin_email_log(id,recipient_email,recipient_user_id,subject,body_text,status,sent_by) VALUES($1,$2,$3,$4,$5,'SENT',$6)",
          [id, recipient, recipientId, subject, message, actor]
        );
        await d.query(
          "INSERT INTO axi_audit_logs(actor,action,target_user_id,target_email,metadata) VALUES($1,'ADMIN_BRANDED_EMAIL_SENT',$2,$3,$4)",
          [actor, recipientId, recipient, JSON.stringify({ emailId: id, subject })]
        );
        return res.json({ success: true, emailId: id, recipient });
      } catch (sendError: any) {
        await d.query(
          "INSERT INTO axi_admin_email_log(id,recipient_email,recipient_user_id,subject,body_text,status,sent_by,error_message) VALUES($1,$2,$3,$4,$5,'FAILED',$6,$7)",
          [id, recipient, recipientId, subject, message, actor, String(sendError?.message || 'SMTP delivery failed').slice(0, 500)]
        ).catch(() => undefined);
        return res.status(502).json({ success: false, error: sendError?.message || 'Email delivery failed.' });
      }
    } catch (error) {
      console.error('[AXI admin email] send operation failed:', error);
      return res.status(503).json({ success: false, error: 'Email service is unavailable.' });
    }
  });

  app.get('/api/admin/email-history', requireAdmin, async (_req, res) => {
    try {
      await ensureSchema();
      const d = db()!;
      const { rows } = await d.query('SELECT id,recipient_email,recipient_user_id,subject,status,sent_by,error_message,created_at FROM axi_admin_email_log ORDER BY created_at DESC LIMIT 150');
      return res.set('Cache-Control', 'no-store').json({ success: true, emails: rows, source: 'postgres' });
    } catch (error) {
      console.error('[AXI admin email] history read failed:', error);
      return res.status(503).json({ success: false, error: 'Email history is unavailable.' });
    }
  });
}
