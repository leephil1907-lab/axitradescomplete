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
    vi.stubEnv('DATABASE_SSL_ALLOW_SELF_SIGNED', '');
    expect(postgresSsl()).toEqual({ rejectUnauthorized: true });
  });

  it('allows Render internal self-signed TLS only when explicitly enabled', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_SSL_CA', '');
    vi.stubEnv('DATABASE_SSL_ALLOW_SELF_SIGNED', 'true');
    expect(postgresSsl()).toEqual({ rejectUnauthorized: false });
  });

  it('keeps a supplied CA when self-signed verification is explicitly relaxed', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_SSL_CA', '-----BEGIN CERTIFICATE-----\\ntest\\n-----END CERTIFICATE-----');
    vi.stubEnv('DATABASE_SSL_ALLOW_SELF_SIGNED', 'true');
    expect(postgresSsl()).toEqual({
      rejectUnauthorized: false,
      ca: '-----BEGIN CERTIFICATE-----\\ntest\\n-----END CERTIFICATE-----',
    });
  });

  it('supports a private CA with full certificate verification', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('DATABASE_SSL_CA', '-----BEGIN CERTIFICATE-----\\ntest\\n-----END CERTIFICATE-----');
    vi.stubEnv('DATABASE_SSL_ALLOW_SELF_SIGNED', '');
    expect(postgresSsl()).toEqual({
      rejectUnauthorized: true,
      ca: '-----BEGIN CERTIFICATE-----\\ntest\\n-----END CERTIFICATE-----',
    });
  });
});
