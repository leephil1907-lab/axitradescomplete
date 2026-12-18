/**
 * PostgreSQL TLS settings shared by every control-plane pool.
 *
 * Render's private .render.internal Postgres endpoint presents a self-signed
 * certificate. Render documents TLS with sslmode=require for this private
 * network path; TLS remains enabled, but the self-signed certificate cannot
 * be chain-verified. External Render URLs use managed certificates and keep
 * normal certificate verification enabled. An explicit private CA always
 * takes precedence and is verified.
 */
export function postgresSsl() {
  if (process.env.NODE_ENV !== 'production') return undefined;
  const ca = String(process.env.DATABASE_SSL_CA || '').trim();
  if (ca) return { rejectUnauthorized: true as const, ca };

  const connectionString = String(process.env.DATABASE_URL || '');
  try {
    const hostname = new URL(connectionString).hostname.toLowerCase();
    if (hostname.endsWith('.render.internal')) {
      return { rejectUnauthorized: false as const };
    }
  } catch {
    // Keep certificate verification enabled for malformed or non-URL values.
  }

  return { rejectUnauthorized: true as const };
}
