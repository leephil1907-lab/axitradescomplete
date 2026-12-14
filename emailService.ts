import nodemailer from 'nodemailer';
import { renderEmail, type EmailSpec } from './emailTemplates';

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  /*
   * Port 465 is implicit TLS and 587 is STARTTLS. Deriving `secure` from the
   * port (with SMTP_SECURE able to override) is what Gmail, and every other
   * provider, actually expects. Reading SMTP_SECURE alone meant a deployment
   * with SMTP_PORT=465 and no SMTP_SECURE opened a plaintext connection to a
   * TLS-only port and every send failed with a cryptic handshake error.
   */
  const explicit = String(process.env.SMTP_SECURE || '').toLowerCase();
  const secure = explicit === 'true' ? true : explicit === 'false' ? false : port === 465;
  return nodemailer.createTransport({ host, port, secure, auth: { user, pass } });
}

const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[c] as string));

export function renderAxiEmail(title: string, bodyHtml: string, preheader = '') {
  return `<!doctype html><html><body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#17202a"><div style="display:none;max-height:0;overflow:hidden">${escapeHtml(preheader)}</div><table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center"><table width="620" cellpadding="0" cellspacing="0" style="max-width:620px;background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 4px 18px rgba(0,0,0,.08)"><tr><td style="background:#111827;padding:26px 32px;color:#fff;font-size:24px;font-weight:700">Axi Trades</td></tr><tr><td style="padding:34px 32px"><h1 style="margin:0 0 18px;font-size:25px">${escapeHtml(title)}</h1>${bodyHtml}</td></tr><tr><td style="padding:20px 32px;background:#f8fafc;color:#64748b;font-size:12px">Axi Trades • This is an automated service message. Please do not reply to this email unless instructed.</td></tr></table></td></tr></table></body></html>`;
}

/** Resolve the envelope sender. Render is configured with EMAIL_FROM, while the
 *  Resend path has historically read RESEND_FROM_EMAIL; accepting either keeps a
 *  correctly-provisioned deployment from reporting "email is not configured". */
function senderAddress(): string {
  const raw = String(
    process.env.RESEND_FROM_EMAIL || process.env.EMAIL_FROM || process.env.SMTP_FROM_EMAIL || '',
  ).trim();
  if (!raw) return '';
  return /[<>]/.test(raw) ? raw : `AxiTrades <${raw}>`;
}

export function emailDeliveryConfigError(): string | null {
  const hasResend = Boolean(String(process.env.RESEND_API_KEY || '').trim()) && Boolean(senderAddress());
  const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  if (hasResend || hasSmtp) return null;
  return 'Email delivery is not configured. Set RESEND_API_KEY with EMAIL_FROM (or RESEND_FROM_EMAIL), or SMTP_HOST, SMTP_USER and SMTP_PASS.';
}

async function deliverEmail(to: string, subject: string, html: string, textBody: string) {
  if (!to || !/^\S+@\S+\.\S+$/.test(to)) throw new Error('A valid recipient email is required');
  const from = senderAddress();
  const resendKey = String(process.env.RESEND_API_KEY || '').trim();
  const endpoint = String(process.env.RESEND_API_URL || 'https://api.resend.com/emails').trim();
  const failures: string[] = [];
  if (resendKey && from) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to: [to], subject, html, text: textBody }),
      });
      if (response.ok) return;
      failures.push(`Resend rejected the request (HTTP ${response.status}).`);
    } catch (error: any) {
      failures.push(`Resend was unreachable (${error?.message || 'network error'}).`);
    }
  }
  const transporter = getTransporter();
  if (transporter && from) {
    try {
      await transporter.sendMail({ from, to, subject, html, text: textBody });
      return;
    } catch (error: any) {
      failures.push(`SMTP delivery failed (${error?.message || 'unknown error'}).`);
    }
  }
  throw new Error(emailDeliveryConfigError() || failures.join(' '));
}

export async function sendAxiEmail(to: string, subject: string, title: string, bodyHtml: string, preheader?: string) {
  const html = renderAxiEmail(title, bodyHtml, preheader);
  await deliverEmail(to, subject, html, title + '\n\n' + bodyHtml.replace(/<[^>]+>/g, ' '));
}

export async function sendAxiBrandedEmail(to: string, subject: string, spec: EmailSpec) {
  await deliverEmail(to, subject, renderEmail(spec), [spec.title, spec.intro, spec.body || '', spec.code || ''].filter(Boolean).join('\n\n'));
}
