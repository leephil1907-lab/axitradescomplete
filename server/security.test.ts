import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clientIp,
  escapeHtml,
  requestOriginAllowed,
  sanitizeUserRecord,
  sameOriginMutationGuard,
} from './security';

const ENV_KEYS = ['APP_URL', 'PUBLIC_URL', 'ALLOWED_ORIGINS'] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map(key => [key, process.env[key]]));

afterEach(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.restoreAllMocks();
});

function request(headers: Record<string, string> = {}, method = 'POST') {
  return { headers, method, ip: '203.0.113.10', socket: { remoteAddress: '127.0.0.1' } } as any;
}

describe('server security helpers', () => {
  it('uses the proxy-aware Express address instead of trusting x-forwarded-for directly', () => {
    const req = request({ 'x-forwarded-for': '198.51.100.99' });
    expect(clientIp(req)).toBe('203.0.113.10');
  });

  it('escapes Telegram HTML without changing ordinary text', () => {
    expect(escapeHtml('<b>Hello</b> & "admin" \'user\'')).toBe(
      '&lt;b&gt;Hello&lt;/b&gt; &amp; &quot;admin&quot; &#39;user&#39;',
    );
  });

  it('removes credentials from a user projection without mutating the source', () => {
    const source = {
      id: 'user-1', email: 'trader@example.com', password: 'secret',
      password_hash: 'hash', tradingPassword: 'secret', totp_secret: 'totp',
      mfa_recovery_codes: ['recovery'], google_subject: 'google-id',
      session_token: 'token', apiKey: 'key', passwordHash: 'hash',
      refreshToken: 'refresh', totpSecret: 'totp', recoveryCodes: ['recovery'],
      client_secret: 'client', name: 'Trader',
    };
    const safe = sanitizeUserRecord(source);
    expect(safe).toEqual({ id: 'user-1', email: 'trader@example.com', name: 'Trader' });
    expect(source.password).toBe('secret');
  });

  it('accepts configured same-origin requests and rejects cross-site mutations', () => {
    process.env.APP_URL = 'https://axitrades.com/';
    expect(requestOriginAllowed(request({ origin: 'https://axitrades.com', host: 'axitrades.com' }))).toBe(true);
    expect(requestOriginAllowed(request({ origin: 'https://attacker.example', host: 'axitrades.com' }))).toBe(false);
    expect(requestOriginAllowed(request({ 'sec-fetch-site': 'cross-site', host: 'axitrades.com' }))).toBe(false);
    expect(requestOriginAllowed(request({ 'sec-fetch-site': 'same-origin', host: 'axitrades.com' }))).toBe(true);
  });

  it('supports local/preview hosts only when no public origin is configured', () => {
    delete process.env.APP_URL;
    delete process.env.PUBLIC_URL;
    delete process.env.ALLOWED_ORIGINS;
    expect(requestOriginAllowed(request({ origin: 'http://localhost:5173', host: 'localhost:5173' }))).toBe(true);
    process.env.APP_URL = 'https://axitrades.com';
    expect(requestOriginAllowed(request({ origin: 'http://localhost:5173', host: 'localhost:5173' }))).toBe(false);
  });

  it('blocks a disallowed mutation before the route handler runs', () => {
    process.env.APP_URL = 'https://axitrades.com';
    const next = vi.fn();
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const middleware = sameOriginMutationGuard();
    middleware(request({ origin: 'https://attacker.example' }), { status } as any, next);
    expect(status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();

    middleware(request({ origin: 'https://axitrades.com' }), {} as any, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
