import nodemailer from 'nodemailer';
import { layout } from './src/lib/emailTemplates';

/**
 * The sender address.
 *
 * Render is configured with EMAIL_FROM (that is the name every other part of the
 * deployment uses), but this module only read RESEND_FROM_EMAIL — so on a
 * deployment where only EMAIL_FROM was set, Resend was skipped and the
 * nodemailer fallback had no SMTP host either, which surfaced as
 * "Configure RESEND_API_KEY..." on every send. Accept every canonical name.
 */
export function emailFrom(): string {
  return String(
    process.env.RESEND_FROM_EMAIL
    || process.env.EMAIL_FROM
    || process.env.SMTP_FROM_EMAIL
    || '',
  ).trim();
}

function fromAddress(): string {
  const raw = emailFrom();
  // Bare address -> display name, so the inbox shows "AxiTrades" not "no-reply".
  if (/^[^\s@]+@[^\s@]+$/.test(raw)) return `AxiTrades <${raw}>`;
  return raw;
}

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  return nodemailer.createTransport({ host, port, secure: process.env.SMTP_SECURE === 'true', auth: { user, pass } });
}

const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[c] as string));

export function renderAxiEmail(title: string, bodyHtml: string, preheader = '') {
  // One layout for every message: the branded shell lives in src/lib/emailTemplates
  // so transactional mail cannot drift from the site's identity.
  return layout({ preheader, heading: title, bodyHtml }).html;
}

export async function sendAxiEmail(to: string, subject: string, title: string, bodyHtml: string, preheader?: string) {
  if (!to || !/^\S+@\S+\.\S+$/.test(to)) throw new Error('A valid recipient email is required');
  const html = renderAxiEmail(title, bodyHtml, preheader);
  const resendKey = String(process.env.RESEND_API_KEY || '').trim();
  const from = fromAddress();
  const plainText = `${title}\n\n${bodyHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`;

  if (resendKey && from) {
    const endpoint = String(process.env.RESEND_API_URL || 'https://api.resend.com/emails');
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, html, text: plainText })
    });
    if (response.ok) return;
    const detail = await response.text().catch(() => '');
    // Do not give up on the first provider: fall through to SMTP, and only report
    // the failure when every configured path has been tried.
    console.warn('[email] Resend rejected the message (HTTP ' + response.status + '): ' + detail.slice(0, 300));
    if (!getTransporter()) {
      throw new Error('Resend rejected the message (HTTP ' + response.status + '). Check RESEND_API_KEY and that the sending domain is verified.');
    }
  }

  const transporter = getTransporter();
  if (!transporter) {
    const missing = [
      !resendKey ? 'RESEND_API_KEY' : null,
      !from ? 'EMAIL_FROM (or RESEND_FROM_EMAIL)' : null,
      'SMTP_HOST/SMTP_USER/SMTP_PASS as an alternative',
    ].filter(Boolean).join(', ');
    throw new Error('Email delivery is not configured. Set ' + missing + '.');
  }
  await transporter.sendMail({ from: from || String(process.env.SMTP_USER), to, subject, html, text: plainText });
}
