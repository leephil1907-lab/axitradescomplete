import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

/*
 * Regression guard for the MFA routes reading the wrong request field.
 *
 * requireAuth (server/adminAuth.ts) attaches { uid, email, role, ... } to
 * req.user. The routes in server/mfa.ts read req.user.id, which does not
 * exist, so every SQL query ran `WHERE id = NULL` and matched nothing: status
 * always 404'd and enrolment could never store a secret. These assertions pin
 * the routes to the uid that requireAuth actually sets.
 */
describe('MFA routes use the authenticated session id', () => {
  const source = read('server/mfa.ts');

  it('derives the account id from req.user.uid', () => {
    expect(source).toContain('return String(user.uid || user.id || \'\');');
    expect(source).toContain('const uid = sessionUserId(req);');
  });

  it('never queries by an undefined req.user.id', () => {
    expect(source).not.toContain('user?.id');
    expect(source).not.toContain('(req as any).user?.id');
  });

  it('binds every axi_users query to the session uid', () => {
    expect(source).toContain("WHERE id=$1',\n        [uid]");
    expect(source).toContain("db.query('SELECT mfa_enabled FROM axi_users WHERE id=$1', [uid])");
    expect(source).toContain('SET mfa_enabled=TRUE, mfa_recovery_codes=$2, updated_at=NOW() WHERE id=$1\',\n        [uid, hashed]');
    expect(source).toContain('SET mfa_enabled=FALSE, totp_secret=NULL, mfa_recovery_codes=$2, updated_at=NOW() WHERE id=$1\',\n        [uid, []]');
  });

  it('requires a signed-in account before touching MFA state', () => {
    const guards = source.match(/if \(!uid\) return res\.status\(401\)/g) || [];
    expect(guards).toHaveLength(4);
  });

  it('requireAuth really does expose uid, not id', () => {
    const auth = read('server/adminAuth.ts');
    expect(auth).toContain('(req as any).user = { uid: session.uid,');
  });
});

/*
 * Behavioural check: a fake pool records the parameters of every query the
 * routes issue, so the id bound into each query can be asserted directly.
 */
describe('MFA status route binds the uid parameter', () => {
  it('queries axi_users with the signed-in uid', async () => {
    const calls: Array<{ sql: string; params: any[] }> = [];
    const fakeDb = {
      query: vi.fn(async (sql: string, params: any[] = []) => {
        calls.push({ sql, params });
        return { rows: [{ mfa_enabled: false, enrolled: false, remaining: 0 }] };
      }),
    };
    vi.doMock('./postgres', () => ({ getPool: () => fakeDb }));
    vi.resetModules();
    try {
      const { registerMfaRoutes } = await import('./mfa');
      let handler: any = null;
      const fakeApp = {
        get: (path: string, _mw: any, fn: any) => { if (path === '/api/auth/mfa/status') handler = fn; },
        post: () => {},
      };
      registerMfaRoutes(fakeApp as any, ((_req: any, _res: any, next: any) => next()) as any);
      expect(typeof handler).toBe('function');

      const req = { user: { uid: 'user-abc-123', email: 'trader@example.com' } } as any;
      const json = vi.fn();
      const res = { status: vi.fn(() => res), json } as any;
      await handler(req, res);

      expect(calls[0].sql).toContain('FROM axi_users WHERE id=$1');
      expect(calls[0].params).toEqual(['user-abc-123']);
      expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: true, enabled: false }));
    } finally {
      vi.doUnmock('./postgres');
      vi.resetModules();
    }
  });
});
