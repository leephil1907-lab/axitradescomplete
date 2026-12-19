/**
 * PostgreSQL TLS settings shared by every control-plane pool.
 *
 * Render's internal PostgreSQL endpoint can present a self-signed TLS
 * certificate. Keep TLS enabled, verify certificates by default, and allow
 * that certificate only through an explicit deployment opt-in. This is
 * intended for a private Render-to-Render connection in the same region.
 */
export function postgresSsl() {
  if (process.env.NODE_ENV !== 'production') return undefined;
  const ca = String(process.env.DATABASE_SSL_CA || '').trim();
  const allowSelfSigned = process.env.DATABASE_SSL_ALLOW_SELF_SIGNED === 'true';
  return {
    rejectUnauthorized: !allowSelfSigned,
    ...(ca ? { ca } : {}),
  };
}
