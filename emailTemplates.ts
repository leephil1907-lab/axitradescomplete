/**
 * Branded transactional email templates.
 *
 * Design follows axi.com/int: cream page, white card, dark hero band carrying a
 * red ▸ marker, uppercase micro-labels, a flat red CTA with a small radius, and a
 * near-black footer with the risk warning. Everything is table-based with inline
 * styles because email clients strip stylesheets and ignore modern layout.
 *
 * The wordmark is rendered as text and requires no external image asset.
 * CTA links are generated from APP_URL, falling back to https://axitrades.com so a
 * missing variable can never strip an actionable link out of a security email.
 */

export type EmailEvent =
  | "welcome"
  | "verify_email"
  | "sign_in"
  | "password_changed"
  | "password_reset"
  | "deposit_pending"
  | "deposit_confirmed"
  | "deposit_rejected"
  | "withdrawal_pending"
  | "withdrawal_approved"
  | "withdrawal_paid"
  | "withdrawal_rejected"
  | "kyc_submitted"
  | "kyc_approved"
  | "kyc_rejected"
  | "deposit_details_issued"
  | "account_restricted"
  | "trade_opened"
  | "trade_closed"
  | "deposit_received"
  | "admin_notification";

export type EmailSpec = {
  event: EmailEvent;
  title: string;
  eyebrow: string;
  preheader: string;
  intro: string;
  /** Supporting paragraph shown under the intro. */
  body?: string;
  rows?: Array<[string, string]>;
  /** Rendered as a large monospace code block. */
  code?: string;
  cta?: { label: string; path: string };
  secondaryCta?: { label: string; path: string };
  /** Additional small print above the footer. */
  note?: string;
  firstName?: string | null;
};

const BRAND = "AxiTrades";
const RED = "#e4002e";
const INK = "#090a0d";
const MUTED = "#6d6d6f";
const CREAM = "#f9f9f9";
const LINE = "#eeebe6";

export function escapeHtml(value: string): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] as string));
}

/**
 * Deployments always have a canonical origin: render.yaml sets APP_URL, and the
 * auth routes already fall back to https://axitrades.com. Mirror that fallback
 * here so a missing APP_URL degrades to the production domain instead of
 * silently removing the verification or reset link from the email.
 */
function baseUrl(): string {
  const configured = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  return configured.length > 0 ? configured : "https://axitrades.com";
}

function absolute(path: string): string {
  const base = baseUrl();
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Red square arrow chip — the same control used across the public site. */
function ctaButton(label: string, path: string): string {
  const href = absolute(path);
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:30px 0 6px"><tr>
<td style="background:${RED};border-radius:4px">
<a href="${escapeHtml(href)}" style="display:inline-block;padding:15px 26px;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;font-weight:800;letter-spacing:.13em;text-transform:uppercase;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a>
</td></tr></table>`;
}

function ghostButton(label: string, path: string): string {
  const href = absolute(path);
  return `<a href="${escapeHtml(href)}" style="display:inline-block;margin:0 0 4px;padding:13px 22px;border:1px solid #c4c8cc;border-radius:4px;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:${INK};text-decoration:none">${escapeHtml(label)}</a>`;
}

function logo(): string {
  return `<img src="${escapeHtml(absolute('/axi-email-logo-red.svg'))}" width="76" height="41" alt="Axi" style="display:block;width:76px;height:auto;border:0;outline:none;text-decoration:none" />`;
}

function logoInverse(): string {
  return `<img src="${escapeHtml(absolute('/axi-email-logo-white.svg'))}" width="76" height="41" alt="Axi" style="display:block;width:76px;height:auto;border:0;outline:none;text-decoration:none" />`;
}

/** Red ▸ marker, drawn as a rotated square so it survives image blocking. */
function marker(): string {
  return `<span style="display:inline-block;width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;border-left:11px solid ${RED};vertical-align:middle"></span>`;
}

function detailTable(rows: Array<[string, string]>): string {
  if (!rows.length) return "";
  const cells = rows
    .map(([label, value], index) => {
      const border = index === rows.length - 1 ? "" : `border-bottom:1px solid ${LINE};`;
      return `<tr>
<td style="padding:13px 16px;${border}font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;letter-spacing:.04em;color:${MUTED}">${escapeHtml(label)}</td>
<td align="right" style="padding:13px 16px;${border}font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;font-weight:700;color:${INK}">${escapeHtml(value)}</td>
</tr>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;background:#ffffff;border:1px solid ${LINE};border-radius:6px">${cells}</table>`;
}

function codeBlock(code: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0"><tr>
<td align="center" style="background:${CREAM};border:1px solid ${LINE};border-radius:6px;padding:22px 16px">
<div style="font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:700;letter-spacing:11px;color:${INK};padding-left:11px">${escapeHtml(code)}</div>
</td></tr></table>`;
}

/**
 * Money-table rendering for receiving details supplied by an administrator.
 * The values here are real account identifiers, so they are escaped and never
 * turned into links.
 */
function receivingTable(rows: Array<[string, string]>): string {
  return detailTable(rows);
}

export function renderEmail(spec: EmailSpec): string {
  const greeting = spec.firstName ? `Hello ${escapeHtml(spec.firstName)},` : "Hello,";
  const bodyHtml = spec.body ? `<p style="margin:0 0 14px;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.72;color:#393b40">${escapeHtml(spec.body)}</p>` : "";
  const noteHtml = spec.note
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;background:${CREAM};border-left:3px solid ${RED};border-radius:0 4px 4px 0"><tr><td style="padding:14px 16px;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;line-height:1.7;color:#54595e">${escapeHtml(spec.note)}</td></tr></table>`
    : "";

  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(spec.title)}</title>
</head>
<body style="margin:0;padding:0;background:${CREAM};-webkit-font-smoothing:antialiased">
<div style="display:none;font-size:1px;color:${CREAM};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden">${escapeHtml(spec.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM}">
<tr><td align="center" style="padding:0">

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff" align="center">

    <!-- header -->
    <tr><td style="padding:24px 30px 20px;border-bottom:1px solid ${LINE}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td align="left" style="vertical-align:middle">${logo()}</td>
        <td align="right" style="vertical-align:middle;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:10px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#939699">${escapeHtml(spec.eyebrow)}</td>
      </tr></table>
    </td></tr>

    <!-- hero band -->
    <tr><td style="background:${INK};padding:34px 30px 30px">
      <div style="margin-bottom:14px">${marker()}</div>
      <h1 style="margin:0;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:30px;line-height:1.16;font-weight:400;letter-spacing:-.6px;color:#ffffff">${escapeHtml(spec.title)}</h1>
    </td></tr>

    <!-- body -->
    <tr><td style="padding:32px 30px 6px">
      <p style="margin:0 0 14px;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.72;color:${INK};font-weight:700">${greeting}</p>
      <p style="margin:0 0 14px;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.72;color:#393b40">${escapeHtml(spec.intro)}</p>
      ${bodyHtml}
      ${spec.rows && spec.rows.length ? detailTable(spec.rows) : ""}
      ${spec.code ? codeBlock(spec.code) : ""}
      ${spec.cta ? ctaButton(spec.cta.label, spec.cta.path) : ""}
      ${spec.secondaryCta ? `<p style="margin:10px 0 0">${ghostButton(spec.secondaryCta.label, spec.secondaryCta.path)}</p>` : ""}
      ${noteHtml}
      <p style="margin:26px 0 0;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:11.5px;line-height:1.75;color:#939699">
        ${BRAND} will never ask you for your password, one-time codes, or wallet private keys by email. If you did not expect this message, contact support before acting on it.
      </p>
    </td></tr>

    <tr><td style="padding:26px 30px 30px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${LINE}"><tr>
        <td style="padding-top:16px;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:11px;line-height:1.7;color:#939699">
          Need help? Reply to this message or contact support from your account.
        </td>
      </tr></table>
    </td></tr>

  </table>

  <!-- footer -->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${INK}" align="center">
    <tr><td style="padding:30px 30px 12px">${logoInverse()}</td></tr>
    <tr><td style="padding:0 30px 26px">
      <p style="margin:0 0 10px;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:10.5px;line-height:1.75;color:#8d9092">
        Trading leveraged products such as CFDs carries a high level of risk to your capital. It is not suitable for everyone and you may lose substantially more than your initial investment. Only trade with money you can afford to lose.
      </p>
      <p style="margin:0;font-family:'Helvetica Neue',Helvetica,'Segoe UI',Roboto,Arial,sans-serif;font-size:10px;line-height:1.7;color:#5c5f61">
        ${BRAND} &middot; Automated service message, please do not reply to this address.
      </p>
    </td></tr>
  </table>

</td></tr>
</table>
</body>
</html>`;
}

/** Lifts a rendered template into the shape Resend's API needs. */
export function buildEmail(spec: EmailSpec, subject: string): { subject: string; html: string } {
  return { subject, html: renderEmail(spec) };
}

export { receivingTable };
