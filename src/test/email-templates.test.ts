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

  it('omits CTA links when APP_URL is not configured instead of inventing a host', () => {
    delete process.env.APP_URL;
    const html = renderEmail(baseSpec);
    expect(html).not.toContain('href=');
    expect(html).toContain('Confirm your email');
  });

  it('escapes one-time codes and transaction detail values', () => {
    process.env.APP_URL = 'https://axitrades.com';
    const html = renderEmail({ ...baseSpec, code: '<1234>', rows: [['Reference', '<ref>']] });
    expect(html).toContain('&lt;1234&gt;');
    expect(html).toContain('&lt;ref&gt;');
  });
});
