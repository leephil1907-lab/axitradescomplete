import { afterEach, describe, expect, it } from 'vitest';
import { renderEmail, type EmailSpec } from '../../emailTemplates';

const originalAppUrl = process.env.APP_URL;
afterEach(() => {
  if (originalAppUrl === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = originalAppUrl;
});

const baseSpec: EmailSpec = {
  event: 'verify_email',
  eyebrow: 'Account',
  title: 'Confirm your email',
  preheader: 'Confirm your AxiTrades email address.',
  intro: 'Use the secure link to confirm your email.',
  cta: { label: 'Verify email', path: '/verify-email?token=abc123' },
};

describe('branded transactional email templates', () => {
  it('escapes user-controlled text and builds same-site CTA links from APP_URL', () => {
    process.env.APP_URL = 'https://axitrades.com/';
    const html = renderEmail({ ...baseSpec, firstName: '<img src=x onerror=alert(1)>', intro: 'Hello <script>alert(1)</script>' });
    expect(html).toContain('https://axitrades.com/verify-email?token=abc123');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
  });

  // A verification or reset mail with no link is undeliverable: the recipient
  // reads it and has nothing to click. render.yaml provisions APP_URL, and the
  // auth routes already fall back to the production origin, so the template
  // must too rather than quietly stripping the action.
  it('falls back to the production origin when APP_URL is not configured', () => {
    delete process.env.APP_URL;
    const html = renderEmail(baseSpec);
    expect(html).toContain('https://axitrades.com/verify-email?token=abc123');
    expect(html).toContain('Confirm your email');
  });

  it('escapes one-time codes and transaction detail values', () => {
    process.env.APP_URL = 'https://axitrades.com';
    const html = renderEmail({ ...baseSpec, code: '<1234>', rows: [['Reference', '<ref>']] });
    expect(html).toContain('&lt;1234&gt;');
    expect(html).toContain('&lt;ref&gt;');
  });
});

describe('trading and funding lifecycle emails', () => {
  // Each of these events is sent on a real customer action, so they must render
  // with the Axi mark and the risk footer rather than a bare notification.
  const events = [
    { event: 'trade_opened', eyebrow: 'Trading', title: 'Your position is open' },
    { event: 'trade_closed', eyebrow: 'Trading', title: 'Position closed in profit' },
    { event: 'deposit_received', eyebrow: 'Funding', title: 'Deposit request received' },
    { event: 'withdrawal_paid', eyebrow: 'Withdrawals', title: 'Withdrawal completed' },
    { event: 'account_restricted', eyebrow: 'Account', title: 'Your account access has changed' }
  ] as const;

  for (const item of events) {
    it(`renders ${item.event} with the Axi logo and risk footer`, () => {
      process.env.APP_URL = 'https://axitrades.com';
      const html = renderEmail({
        event: item.event,
        eyebrow: item.eyebrow,
        title: item.title,
        preheader: 'Preheader text.',
        intro: 'Intro text.',
        rows: [['Reference', 'REF-1']]
      });
      expect(html).toContain('/axi-email-logo-red.svg');
      expect(html).toContain('/axi-email-logo-white.svg');
      expect(html).toContain('Trading leveraged products');
      expect(html).toContain('REF-1');
      expect(html).toContain(item.title);
    });
  }
});
