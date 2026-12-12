import crypto from 'node:crypto';
import pg from 'pg';
import type { Express, Request, Response } from 'express';
import { requireAuth, requireAdmin } from './adminAuth';
import { sendAxiEmail } from '../emailService';

const { Pool } = pg;
let pool: pg.Pool | null = null;
let schemaReady: Promise<void> | null = null;

function db() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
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
      return res.set('Cache-Control', 'no-store').json({ success: true, conversation, messages: messages.rows });
    } catch (error) {
      console.error('[AXI support] customer conversation read failed:', error);
      return res.status(503).json({ success: false, error: 'Live support is temporarily unavailable.' });
    }
  });

  app.post('/api/support/messages', requireAuth, async (req, res) => {
    const body = safeText(req.body?.message, 3000);
    if (!body) return res.status(400).json({ success: false, error: 'Enter a message before sending.' });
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
        await client.query(
          "INSERT INTO axi_support_messages(id,conversation_id,sender_role,sender_id,sender_email,body) VALUES($1,$2,'CUSTOMER',$3,$4,$5)",
          [crypto.randomUUID(), conversationId, me.id, account.rows[0].email, body]
        );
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

  app.get('/api/admin/support/conversations', requireAdmin, async (_req, res) => {
    try {
      await ensureSchema();
      const d = db()!;
      const result = await d.query(`
        SELECT c.id,c.user_id,c.user_email,c.subject,c.status,c.unread_admin,c.last_message_at,c.created_at,
          COALESCE(u.name,'') AS user_name,
          (SELECT m.body FROM axi_support_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
          (SELECT m.sender_role FROM axi_support_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_sender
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
      return res.set('Cache-Control', 'no-store').json({ success: true, conversation: conversation.rows[0], messages: messages.rows });
    } catch (error) {
      console.error('[AXI support] conversation detail read failed:', error);
      return res.status(503).json({ success: false, error: 'Conversation messages are unavailable.' });
    }
  });

  app.post('/api/admin/support/conversations/:id/reply', requireAdmin, async (req, res) => {
    const message = safeText(req.body?.message, 3000);
    if (!message) return res.status(400).json({ success: false, error: 'Reply text is required.' });
    try {
      await ensureSchema();
      const d = db()!;
      const id = String(req.params.id || '');
      const result = await d.query('SELECT * FROM axi_support_conversations WHERE id=$1', [id]);
      const conversation = result.rows[0];
      if (!conversation) return res.status(404).json({ success: false, error: 'Conversation not found.' });
      const actor = admin(req);
      await d.query(
        "INSERT INTO axi_support_messages(id,conversation_id,sender_role,sender_id,sender_email,body) VALUES($1,$2,'ADMIN',$3,$3,$4)",
        [crypto.randomUUID(), id, actor, message]
      );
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
    if (!subject || !message || (!userId && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(email))) {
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
        const html = `<p>Hello, </p><p>${escapeHtml(message).replace(/\\r?\\n/g, '<br>')}</p><p>Regards,<br>Axi Trades Client Support</p>`;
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
