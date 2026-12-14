import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emailDeliveryConfigError } from '../../emailService';

const KEYS = ['RESEND_API_KEY', 'RESEND_FROM_EMAIL', 'EMAIL_FROM', 'SMTP_FROM_EMAIL', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS'];
const saved: Record<string, string | undefined> = {};
beforeEach(() => { for (const k of KEYS) { saved[k] = process.env[k]; delete process.env[k]; } });
afterEach(() => {
  for (const k of KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  vi.restoreAllMocks();
});

describe('email delivery configuration', () => {
  it('reports what is missing when nothing is configured', () => {
    expect(emailDeliveryConfigError()).toContain('RESEND_API_KEY');
  });

  it('accepts a deployment provisioned with EMAIL_FROM only', () => {
    // render.yaml ships EMAIL_FROM. Requiring RESEND_FROM_EMAIL specifically made
    // a correctly-configured deployment report 'email is not configured'.
    process.env.RESEND_API_KEY = 're_test';
    process.env.EMAIL_FROM = 'support@axitrades.com';
    expect(emailDeliveryConfigError()).toBeNull();
  });

  it('accepts SMTP credentials without a Resend key', () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_USER = 'apikey';
    process.env.SMTP_PASS = 'secret';
    expect(emailDeliveryConfigError()).toBeNull();
  });
});
