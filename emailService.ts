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
  const red = '#E3000F';
  const ink = '#131316';
  const cream = '#FAF6EE';
  const line = '#ECE9E1';
  const siteUrl = 'https://axitrades.com';

  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:${cream};font-family:Arial,Helvetica,sans-serif;color:${ink};-webkit-font-smoothing:antialiased">
<div style="display:none;font-size:1px;line-height:1px;color:${cream};max-height:0;max-width:0;opacity:0;overflow:hidden">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${cream}">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff" align="center">
<tr><td style="padding:24px 30px 20px;border-bottom:1px solid ${line}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td align="left" style="font-family:Arial,Helvetica,sans-serif;font-size:27px;font-weight:900;letter-spacing:-1.5px;color:${ink}">axi<span style="color:${red}">.</span></td>
<td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#77777E">ACCOUNT NOTIFICATION</td>
</tr></table>
</td></tr>
<tr><td style="background:${ink};padding:32px 30px 30px">
<div style="width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;border-left:11px solid ${red};margin-bottom:14px"></div>
<h1 style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:1.2;font-weight:500;letter-spacing:-.5px;color:#ffffff">${escapeHtml(title)}</h1>
</td></tr>
<tr><td style="padding:32px 30px 30px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.75;color:#393B40">
${bodyHtml}
<p style="margin:26px 0 0;font-size:11.5px;line-height:1.75;color:#77777E">Axi will never ask you for your password, one-time codes, or wallet private keys by email. If you did not expect this message, contact support before acting on it.</p>
</td></tr>
<tr><td style="padding:0 30px 28px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${line}"><tr>
<td style="padding-top:18px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:1.7;color:#77777E">Need help? Visit <a href="${siteUrl}" style="color:${red};font-weight:700;text-decoration:none">axitrades.com</a> or contact Axi support.</td>
</tr></table>
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${ink}" align="center">
<tr><td style="padding:26px 30px 10px;font-family:Arial,Helvetica,sans-serif;font-size:23px;font-weight:900;letter-spacing:-1.3px;color:#ffffff">axi<span style="color:${red}">.</span></td></tr>
<tr><td style="padding:0 30px 26px">
<p style="margin:0 0 10px;font-family:Arial,Helvetica,sans-serif;font-size:10.5px;line-height:1.75;color:#B8B8BC">Trading leveraged products such as CFDs carries a high level of risk to your capital. It is not suitable for everyone and you may lose substantially more than your initial investment. Only trade with money you can afford to lose.</p>
<p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:10px;line-height:1.7;color:#77777E">Axi Trades · Automated service message.</p>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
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
