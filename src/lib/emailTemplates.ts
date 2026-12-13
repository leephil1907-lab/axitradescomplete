/**
 * Branded transactional email templates.
 *
 * Every message the platform sends is composed here, from one layout, so the
 * sender identity, the wordmark and the legal footer are identical across
 * verification, recovery, funding, KYC and support mail.
 *
 * Design rules (matching the site):
 *   - Axi wordmark drawn as an image-free HTML block, so it survives clients that
 *     strip images and never depends on a third-party CDN.
 *   - Brand red #E3000F for the action, ink #16161A for text, #F5F2EB paper.
 *   - A single primary action per email. Plain-text alternative for every message.
 *   - No unsubscribe link on transactional mail (it is not marketing); the footer
 *     states what the message is and where to get help.
 */

export type EmailTemplate = { subject: string; html: string; text: string };

const BRAND_RED = '#E3000F';
const INK = '#16161A';
const PAPER = '#F5F2EB';
const MUTED = '#6B6B70';

const escapeHtml = (value: string) =>
  String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c] as string));

export type EmailLayoutInput = {
  /** Preview line shown in the inbox list, hidden in the body. */
  preheader: string;
  heading: string;
  /** Body copy as paragraphs. Strings are escaped; use paragraphsWithHtml for links. */
  paragraphs?: string[];
  /** Raw, already-escaped body HTML. Used when the body contains a button. */
  bodyHtml?: string;
  action?: { label: string; url: string };
  /** Small print under the action, e.g. an expiry notice. */
  note?: string;
  /** Shown when the action URL is long: "if the button does not work…" */
  fallbackUrl?: boolean;
  footerNote?: string;
};

const WORDPRESS_SAFE_WIDTH = 600;

export function layout(input: EmailLayoutInput): { html: string; text: string } {
  const paragraphs = (input.paragraphs ?? []).map(p => `<p style="margin:0 0 16px;font-size:15px;line-height:24px;color:${INK}">${escapeHtml(p)}</p>`).join('');
  const body = [paragraphs, input.bodyHtml ?? ''].filter(Boolean).join('');
  const action = input.action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="border-radius:6px;background:${BRAND_RED}">
         <a href="${escapeHtml(input.action.url)}" style="display:inline-block;padding:14px 26px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:6px">${escapeHtml(input.action.label)}</a>
       </td></tr></table>`
    : '';
  const fallback = input.action && input.fallbackUrl !== false
    ? `<p style="margin:0 0 8px;font-size:12px;line-height:19px;color:${MUTED}">If the button does not work, paste this address into your browser:</p>
       <p style="margin:0 0 18px;font-size:12px;line-height:19px;color:${MUTED};word-break:break-all">${escapeHtml(input.action.url)}</p>`
    : '';
  const note = input.note ? `<p style="margin:0 0 8px;font-size:12px;line-height:19px;color:${MUTED}">${escapeHtml(input.note)}</p>` : '';
  const footerNote = input.footerNote ?? 'This is an automated service message about your account.';

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.heading)}</title></head>
<body style="margin:0;padding:0;background:${PAPER}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(input.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};padding:28px 12px">
  <tr><td align="center">
    <table role="presentation" width="${WORDPRESS_SAFE_WIDTH}" cellpadding="0" cellspacing="0" style="width:100%;max-width:${WORDPRESS_SAFE_WIDTH}px;background:#ffffff;border:1px solid #E7E2D8;border-radius:10px;overflow:hidden">
      <tr><td style="padding:22px 30px;border-bottom:1px solid #EFEBE3">
        <span style="font-family:Arial,Helvetica,sans-serif;font-size:26px;font-weight:800;letter-spacing:-1px;color:${INK}">ax</span><span style="font-family:Arial,Helvetica,sans-serif;font-size:26px;font-weight:800;letter-spacing:-1px;color:${BRAND_RED}">i</span>
      </td></tr>
      <tr><td style="padding:30px">
        <h1 style="margin:0 0 18px;font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:29px;font-weight:700;color:${INK}">${escapeHtml(input.heading)}</h1>
        ${body}${action}${note}${fallback}
      </td></tr>
      <tr><td style="padding:18px 30px;background:#FAF8F4;border-top:1px solid #EFEBE3">
        <p style="margin:0 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:17px;color:${MUTED}">${escapeHtml(footerNote)}</p>
        <p style="margin:0 0 6px;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:17px;color:${MUTED}">Need help? Reply to this message or contact support@axitrades.com.</p>
        <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:11px;line-height:17px;color:${MUTED}">CFDs are leveraged products and carry a high level of risk to your capital.</p>
      </td></tr>
    </table>
    <p style="max-width:${WORDPRESS_SAFE_WIDTH}px;margin:14px auto 0;font-family:Arial,Helvetica,sans-serif;font-size:10px;line-height:16px;color:${MUTED};text-align:center">AxiTrades &middot; axitrades.com</p>
  </td></tr>
</table>
</body></html>`;

  const textLines = [
    input.heading,
    '',
    ...(input.paragraphs ?? []),
    input.action ? `${input.action.label}: ${input.action.url}` : '',
    input.note ?? '',
    '',
    footerNote,
    'Need help? contact support@axitrades.com',
    'CFDs are leveraged products and carry a high level of risk to your capital.',
    'AxiTrades - axitrades.com',
  ].filter(line => line !== '');
  return { html, text: textLines.join('\n') };
}

/* ------------------------------------------------------------------ *
 * The individual messages
 * ------------------------------------------------------------------ */

export function verifyEmailTemplate({ name, url, expiresHours = 24 }: { name?: string; url: string; expiresHours?: number }): EmailTemplate {
  const { html, text } = layout({
    preheader: 'Confirm your email address to finish setting up your Axi account.',
    heading: 'Confirm your email address',
    paragraphs: [
      `Hello ${name || 'there'},`,
      'Confirm that this email address belongs to you. Until it is confirmed, your account stays in a pending state and funding is not available.',
    ],
    action: { label: 'Confirm email address', url },
    note: `This link expires in ${expiresHours} hours and can be used once.`,
    footerNote: 'You received this because an account was created with this address.',
  });
  return { subject: 'Confirm your email address', html, text };
}

export function passwordResetTemplate({ name, code, expiresMinutes = 15 }: { name?: string; code: string; expiresMinutes?: number }): EmailTemplate {
  const { html, text } = layout({
    preheader: 'Your one-time password reset code.',
    heading: 'Reset your password',
    paragraphs: [
      `Hello ${name || 'there'},`,
      'Use this one-time code to choose a new password:',
    ],
    bodyHtml: `<p style="margin:0 0 20px;font-family:'Courier New',monospace;font-size:30px;font-weight:700;letter-spacing:9px;color:${INK};background:${PAPER};border:1px solid #E7E2D8;border-radius:8px;padding:16px 20px;text-align:center">${escapeHtml(code)}</p>`,
    note: `The code expires in ${expiresMinutes} minutes. If you did not request a reset, no action is needed — your password has not changed.`,
    footerNote: 'You received this because a password reset was requested for your account.',
  });
  return { subject: 'Your Axi password reset code', html, text };
}

export function passwordChangedTemplate({ name, at }: { name?: string; at: string }): EmailTemplate {
  const { html, text } = layout({
    preheader: 'Your Axi password was changed.',
    heading: 'Your password was changed',
    paragraphs: [
      `Hello ${name || 'there'},`,
      `The password on your Axi account was changed on ${at}. All other sessions were signed out.`,
      'If this was not you, reset your password immediately and contact support.',
    ],
    footerNote: 'You received this because your account password changed.',
  });
  return { subject: 'Your Axi password was changed', html, text };
}

export function signInAlertTemplate({ name, at, device }: { name?: string; at: string; device: string }): EmailTemplate {
  const { html, text } = layout({
    preheader: 'A new sign-in to your Axi account.',
    heading: 'New sign-in to your account',
    paragraphs: [
      `Hello ${name || 'there'},`,
      `A sign-in to your account was recorded on ${at}.`,
      `Device: ${device}`,
      'If this was not you, reset your password and contact support immediately.',
    ],
    footerNote: 'You received this because a new session was created on your account.',
  });
  return { subject: 'New sign-in to your Axi account', html, text };
}

export function kycDecisionTemplate({ name, approved, reason }: { name?: string; approved: boolean; reason?: string }): EmailTemplate {
  const { html, text } = layout({
    preheader: approved ? 'Your identity verification was approved.' : 'Your identity verification needs attention.',
    heading: approved ? 'Identity verification approved' : 'Identity verification needs attention',
    paragraphs: approved
      ? [`Hello ${name || 'there'},`, 'Your identity documents were reviewed and approved. Deposits and withdrawals are now available on your account.']
      : [`Hello ${name || 'there'},`, 'Your identity documents could not be approved in their current form.', reason ? `Reviewer note: ${reason}` : 'Please sign in and submit new documents.', 'Until verification is complete, funding remains unavailable.'],
    footerNote: 'You received this because a verification decision was recorded on your account.',
  });
  return { subject: approved ? 'Identity verification approved' : 'Identity verification needs attention', html, text };
}

export function fundingTemplate({ name, type, status, amount, currency, reference, note }: {
  name?: string; type: 'deposit' | 'withdrawal'; status: 'requested' | 'completed' | 'rejected';
  amount: string; currency: string; reference: string; note?: string;
}): EmailTemplate {
  const label = type === 'deposit' ? 'Deposit' : 'Withdrawal';
  const heading = status === 'requested'
    ? `${label} request received`
    : status === 'completed' ? `${label} completed` : `${label} not completed`;
  const body: string[] = [`Hello ${name || 'there'},`, `${label} reference ${reference} for ${currency} ${amount}.`];
  if (status === 'requested') body.push('Your request is queued for review. Your balance does not change until the payment is verified.');
  if (status === 'completed') body.push('The amount has been applied to your account balance.');
  if (status === 'rejected') body.push('This request was not completed and no balance was changed.', note ? `Reason: ${note}` : '');
  const { html, text } = layout({
    preheader: `${label} ${status}: ${currency} ${amount}.`,
    heading,
    paragraphs: body.filter(Boolean),
    footerNote: 'You received this because a funding request was recorded on your account.',
  });
  return { subject: `${heading} — ${currency} ${amount}`, html, text };
}

export function supportReplyTemplate({ name, subject, message }: { name?: string; subject: string; message: string }): EmailTemplate {
  const { html, text } = layout({
    preheader: 'A reply from Axi client support.',
    heading: subject,
    paragraphs: [`Hello ${name || 'there'},`, message, 'Reply to this message if anything is unclear.'],
    footerNote: 'You received this because you contacted Axi client support.',
  });
  return { subject: `Axi support: ${subject}`, html, text };
}

export function welcomeTemplate({ name }: { name?: string }): EmailTemplate {
  const { html, text } = layout({
    preheader: 'Your Axi account is ready.',
    heading: 'Welcome to Axi',
    paragraphs: [
      `Hello ${name || 'there'},`,
      'Your account has been created. Next steps: verify your email, complete identity verification, then fund your account.',
      'Trading execution is enabled once a broker account has been provisioned for you; until then the platform will tell you so rather than accepting an order.',
    ],
    action: { label: 'Open your account', url: 'https://axitrades.com/login' },
    footerNote: 'You received this because an Axi account was created with this address.',
  });
  return { subject: 'Welcome to Axi', html, text };
}
