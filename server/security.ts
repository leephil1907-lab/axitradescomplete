import type { NextFunction, Request, Response } from 'express';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Use Express' proxy-aware address. Reading x-forwarded-for directly lets a
 * client choose a fresh rate-limit bucket on every request.
 */
export function clientIp(req: Request): string {
  return String(req.ip || req.socket?.remoteAddress || 'unknown').trim().slice(0, 60) || 'unknown';
}

function originValue(value: string): string {
  try { return new URL(value).origin; } catch { return ''; }
}

/**
 * Same-origin check for cookie-authenticated mutations. Bearer-token API
 * clients and signed payment-provider webhooks do not need a browser Origin header.
 * A missing Origin is allowed only when the browser does not explicitly say
 * that the request came from another site.
 */
export function requestOriginAllowed(req: Request, additionalOrigins: Iterable<string> = []): boolean {
  const rawOrigin = String(req.headers.origin || '').trim();
  if (!rawOrigin) return String(req.headers['sec-fetch-site'] || '').toLowerCase() !== 'cross-site';
  if (rawOrigin === 'null') return false;

  const origin = originValue(rawOrigin);
  if (!origin) return false;
  const configured = [
    process.env.APP_URL || '',
    process.env.PUBLIC_URL || '',
    ...String(process.env.ALLOWED_ORIGINS || '').split(','),
    ...additionalOrigins,
  ]
    .map(value => originValue(String(value || '').trim()))
    .filter(Boolean);
  if (configured.includes(origin)) return true;

  // Preview deployments and local development may not have APP_URL configured.
  // In that case only, compare with the request host. When an explicit public
  // origin is configured, never let a spoofed Host header authorize an origin.
  if (configured.length > 0) return false;
  const host = String(req.headers.host || '').trim();
  return Boolean(host && new URL(origin).host === host);
}

export function sameOriginMutationGuard(additionalOrigins: () => Iterable<string> = () => []) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!UNSAFE_METHODS.has(req.method)) return next();
    if (!requestOriginAllowed(req, additionalOrigins())) {
      return res.status(403).json({ success: false, error: 'Cross-origin request blocked.' });
    }
    return next();
  };
}

/** Escape untrusted values before placing them in Telegram HTML messages. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] as string);
}

/**
 * Remove credentials and other authentication material before returning a
 * legacy user record. Admin-only does not mean safe to expose every column.
 */
export function sanitizeUserRecord<T extends Record<string, any>>(user: T): Partial<T> {
  const safe: Record<string, any> = { ...user };
  const sensitiveKeys = new Set([
    'password', 'passwordhash', 'tradingpassword', 'totpsecret',
    'recoverycodes', 'mfarecoverycodes', 'googlesubject', 'sessiontoken',
    'refreshtoken', 'clientsecret', 'token', 'secret', 'apikey',
  ]);
  for (const key of Object.keys(safe)) {
    const normalized = key.toLowerCase().replace(/[-_]/g, '');
    if (sensitiveKeys.has(normalized)) delete safe[key];
  }
  return safe as Partial<T>;
}
