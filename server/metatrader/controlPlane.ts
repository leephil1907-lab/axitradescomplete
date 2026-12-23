import type { Express, Request } from 'express';
import { requireAuth } from '../adminAuth';
import { metaTraderProviders } from './providerRegistry';
import type { MetaTraderPlatform } from './types';

const PLATFORMS: readonly MetaTraderPlatform[] = ['MT4', 'MT5'];

/**
 * Validate a configured WebTerminal URL. Only absolute HTTPS URLs embedded
 * terminals are offered; anything else (http, javascript:, garbage) fails
 * closed to null so the UI shows setup guidance instead of a terminal.
 */
export function resolveTerminalUrl(raw: string | undefined | null): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Runtime terminal configuration from server env (`MT4_WEB_TERMINAL_URL` /
 * `MT5_WEB_TERMINAL_URL`). Preferring runtime config means ops can point the
 * in-site sessions at a broker terminal by setting env vars and restarting —
 * no frontend rebuild. The build-time `VITE_MT*_WEB_TERMINAL_URL` values
 * remain a fallback on the client.
 */
export function terminalConfigFromEnv(env: NodeJS.ProcessEnv = process.env): Record<MetaTraderPlatform, string | null> {
  return {
    MT4: resolveTerminalUrl(env.MT4_WEB_TERMINAL_URL),
    MT5: resolveTerminalUrl(env.MT5_WEB_TERMINAL_URL),
  };
}

/**
 * Read-only capability/status endpoint. Trading and account provisioning are
 * deliberately not exposed until an authorized provider adapter is installed.
 */
export function registerMetaTraderControlPlane(app: Express): void {
  // Public, cacheable terminal config for the in-site MT session panels. The
  // URLs are public broker terminal addresses (not secrets); credentials are
  // entered only inside the broker terminal itself.
  app.get('/api/metatrader/terminal-config', (_req, res) => {
    const terminals = terminalConfigFromEnv();
    return res.set('Cache-Control', 'public, max-age=60').json({
      mt4: { webTerminalUrl: terminals.MT4 },
      mt5: { webTerminalUrl: terminals.MT5 },
    });
  });

  app.get('/api/metatrader/status', requireAuth, async (req, res) => {
    const user = (req as Request & { user?: { uid?: string } }).user;
    if (!user?.uid) return res.status(401).json({ error: 'Authentication required' });

    const terminals = terminalConfigFromEnv();
    const platforms = await Promise.all(PLATFORMS.map(async (platform) => ({
      platform,
      webTerminalUrl: terminals[platform],
      ...(await metaTraderProviders.status(platform))
    })));

    return res.json({
      success: true,
      liveTradingEnabled: platforms.some((item) => item.connected && item.configured),
      platforms
    });
  });
}
