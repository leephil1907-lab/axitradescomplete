import { afterEach, describe, expect, it, vi } from 'vitest';
import { postgresSsl } from './postgresConfig';

afterEach(() => vi.unstubAllEnvs());

describe('PostgreSQL TLS configuration', () => {
  it('leaves local non-production connections unchanged', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(postgresSsl()).toBeUndefined();
  });

  it('verifies production certificates by default', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_SSL_CA', '');
    expect(postgresSsl()).toEqual({ rejectUnauthorized: true });
  });

  it('supports an explicitly configured private CA without disabling verification', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_SSL_CA', '-----BEGIN CERTIFICATE-----\\ntest\\n-----END CERTIFICATE-----');
    expect(postgresSsl()).toEqual({
      rejectUnauthorized: true,
      ca: '-----BEGIN CERTIFICATE-----\\ntest\\n-----END CERTIFICATE-----',
    });
  });
});
