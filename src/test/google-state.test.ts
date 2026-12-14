import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';

/**
 * The Google sign-in state must prove it came from us, without relying on a
 * cookie surviving the round trip to accounts.google.com.
 *
 * This mirrors the sign/verify pair in server/customerAuth.ts. The property that
 * matters is that a forged or altered state is rejected, because a state that
 * can be forged is a CSRF hole.
 */
const SECRET = 'unit-test-secret';
const sign = (payload: string) => crypto.createHmac('sha256', SECRET).update(payload).digest('base64url').slice(0, 43);
const encode = (nonce: string, verifier: string) => {
  const payload = Buffer.from(JSON.stringify({ n: nonce, v: verifier })).toString('base64url');
  return `${payload}.${sign(payload)}`;
};
const decode = (state: string) => {
  const [payload, signature] = String(state || '').split('.');
  if (!payload || !signature) return null;
  const expected = sign(payload);
  if (signature.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return parsed?.n && parsed?.v ? parsed : null;
  } catch { return null; }
};

describe('google oauth state', () => {
  it('round-trips the verifier that the token exchange needs', () => {
    const verifier = 'pkce-verifier-value';
    expect(decode(encode('n0nce', verifier))?.v).toBe(verifier);
  });

  it('rejects a state whose payload was altered', () => {
    const state = encode('n0nce', 'v1');
    const [payload, signature] = state.split('.');
    const tampered = `${Buffer.from(JSON.stringify({ n: 'n0nce', v: 'attacker' })).toString('base64url')}.${signature}`;
    expect(tampered).not.toBe(state);
    expect(decode(tampered)).toBeNull();
  });

  it('rejects a state signed with a different secret', () => {
    const payload = Buffer.from(JSON.stringify({ n: 'x', v: 'y' })).toString('base64url');
    const forged = crypto.createHmac('sha256', 'some-other-secret').update(payload).digest('base64url').slice(0, 43);
    expect(decode(`${payload}.${forged}`)).toBeNull();
  });

  it('rejects malformed and empty states without throwing', () => {
    for (const bad of ['', 'nope', 'a.b', '...', 'x.']) expect(decode(bad)).toBeNull();
  });

  it('stays within a sane URL length', () => {
    // Base64 JSON plus a 43-char signature; must not bloat the Google URL.
    expect(encode('a'.repeat(48), 'b'.repeat(64)).length).toBeLessThan(300);
  });
});
