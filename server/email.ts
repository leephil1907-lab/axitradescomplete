import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || 'no-reply@axitrades.com';

const AXI_BRAND = {
  name: 'AxiTrades',
  color: '#E61C3F',
  logo: 'https://www.axitrades.com/logo.png',
  tagline: 'Trade with confidence',
};

function buildEmailHtml(subject: string, body: string): string {
  const htmlBody = body.replace(/\n/g, '<br>');
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:Inter,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f8fafc;padding:40px 20px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 6px rgba(0,0,0,0.05);">
          <tr>
            <td style="background:linear-gradient(135deg,${AXI_BRAND.color},#c0183a);padding:32px 40px;text-align:center;">
              <div style="display:inline-block;width:48px;height:48px;border-radius:12px;background:rgba(255,255,255,0.2);line-height:48px;text-align:center;margin-bottom:12px;">
                <span style="color:#ffffff;font-size:20px;font-weight:900;">AX</span>
              </div>
              <h1 style="color:#ffffff;font-size:24px;font-weight:900;margin:0;letter-spacing:-0.5px;">${AXI_BRAND.name}</h1>
              <p style="color:rgba(255,255,255,0.8);font-size:12px;margin:4px 0 0;font-weight:500;">${AXI_BRAND.tagline}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:40px;">
              <h2 style="color:#0f172a;font-size:18px;font-weight:700;margin:0 0 16px;">${subject}</h2>
              <div style="color:#475569;font-size:15px;line-height:1.7;">${htmlBody}</div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f1f5f9;padding:24px 40px;text-align:center;border-top:1px solid #e2e8f0;">
              <p style="color:#94a3b8;font-size:11px;margin:0;">© 2026 ${AXI_BRAND.name}. All rights reserved.</p>
              <p style="color:#94a3b8;font-size:11px;margin:4px 0 0;">This is an automated message. Please do not reply to this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const EMAIL_TEMPLATES: Record<string, { subject: string; body: string }> = {
  welcome: {
    subject: 'Welcome to AxiTrades!',
    body: 'Dear {name},\n\nWelcome to AxiTrades! Your account has been created successfully.\n\nAccount Number: {accountNumber}\n\nYou can now deposit funds and start trading.\n\nBest regards,\nAxiTrades Team',
  },
  deposit_confirmed: {
    subject: 'Deposit Confirmed - {amount}',
    body: 'Dear {name},\n\nYour deposit of {amount} has been confirmed and credited to your account.\n\nReference: {reference}\n\nYou can now start trading.\n\nBest regards,\nAxiTrades Team',
  },
  withdrawal_processed: {
    subject: 'Withdrawal Processed - {amount}',
    body: 'Dear {name},\n\nYour withdrawal of {amount} has been processed.\n\nReference: {reference}\n\nFunds will arrive within 1-3 business days.\n\nBest regards,\nAxiTrades Team',
  },
  kyc_approved: {
    subject: 'KYC Verification Approved',
    body: 'Dear {name},\n\nYour KYC verification has been approved. You now have full access to all trading features.\n\nBest regards,\nAxiTrades Team',
  },
  kyc_rejected: {
    subject: 'KYC Verification Update',
    body: 'Dear {name},\n\nYour KYC verification was not approved. Reason: {reason}\n\nPlease resubmit your documents.\n\nBest regards,\nAxiTrades Team',
  },
  password_reset: {
    subject: 'Password Reset Request',
    body: 'Dear {name},\n\nYou requested a password reset. Click the link below to reset your password:\n\n{resetLink}\n\nIf you did not request this, please ignore this email.\n\nBest regards,\nAxiTrades Team',
  },
  trade_alert: {
    subject: 'Trade Alert - {symbol}',
    body: 'Dear {name},\n\nYour trade alert for {symbol} has been triggered.\n\nCurrent Price: {price}\n\nBest regards,\nAxiTrades Team',
  },
  maintenance: {
    subject: 'Scheduled Maintenance',
    body: 'Dear {name},\n\nWe will be performing scheduled maintenance on {date} from {startTime} to {endTime}.\n\nDuring this time, trading may be temporarily unavailable.\n\nBest regards,\nAxiTrades Team',
  },
};

export async function sendEmail(to: string, template: string, variables: Record<string, string> = {}) {
  const tmpl = EMAIL_TEMPLATES[template];
  if (!tmpl) throw new Error(`Unknown email template: ${template}`);

  let subject = tmpl.subject;
  let body = tmpl.body;
  for (const [key, value] of Object.entries(variables)) {
    subject = subject.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
    body = body.replace(new RegExp(`\\{${key}\\}`, 'g'), value);
  }

  const html = buildEmailHtml(subject, body);

  const result = await resend.emails.send({
    from: FROM_EMAIL,
    to,
    subject,
    html,
  });

  return result;
}

export { EMAIL_TEMPLATES, buildEmailHtml };