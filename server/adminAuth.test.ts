import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('administrator bearer authentication', () => {
  beforeEach(() => {
    vi.resetModules();
    const salt = 'axi-admin-auth-test-salt';
    vi.stubEnv('ADMIN_EMAILS', 'compliance@example.test');
    vi.stubEnv('ADMIN_PASSWORD_SALT', salt);
    vi.stubEnv('ADMIN_PASSWORD_HASH', crypto.scryptSync('test-password', salt, 64).toString('hex'));
    vi.stubEnv('ADMIN_SESSION_SECRET', 'test-only-session-secret-with-sufficient-entropy');
  });

  afterEach(() => vi.unstubAllEnvs());

  it('accepts a valid administrator bearer token and attaches the admin identity', async () => {
    const auth = await import('./adminAuth');
    const token = auth.authenticateAdminCredentials('compliance@example.test', 'test-password');
    expect(token).toBeTruthy();
    const req = { headers: { authorization: `Bearer ${token}` } } as unknown as Request;
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() } as unknown as Response;
    const next = vi.fn();
    await auth.requireAdmin(req, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect((req as any).adminEmail).toBe('compliance@example.test');
  });

  it('rejects a missing or malformed bearer token', async () => {
    const auth = await import('./adminAuth');
    const req = { headers: { authorization: 'Bearer\\s invalid-token' } } as unknown as Request;
    const status = vi.fn().mockReturnThis();
    const json = vi.fn().mockReturnThis();
    const res = { status, json } as unknown as Response;
    const next = vi.fn();
    await auth.requireAdmin(req, res, next);
    expect(status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });
});
