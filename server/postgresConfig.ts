/**
 * PostgreSQL TLS settings shared by every control-plane pool.
 *
 * Production connections verify the database certificate by default. A private
 * CA can be supplied as PEM content through DATABASE_SSL_CA for managed or
 * self-hosted databases; silently disabling verification would expose customer
 * credentials and financial records to a network attacker.
 */
export function postgresSsl() {
  if (process.env.NODE_ENV !== 'production') return undefined;
  const ca = String(process.env.DATABASE_SSL_CA || '').trim();
  return {
    rejectUnauthorized: true as const,
    ...(ca ? { ca } : {}),
  };
}
