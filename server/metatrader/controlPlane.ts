import type { Express, Request } from 'express';
import { requireAuth } from '../adminAuth';
import { metaTraderProviders } from './providerRegistry';
import type { MetaTraderPlatform } from './types';

const PLATFORMS: readonly MetaTraderPlatform[] = ['MT4', 'MT5'];

/**
 * Read-only capability/status endpoint. Trading and account provisioning are
 * deliberately not exposed until an authorized provider adapter is installed.
 */
export function registerMetaTraderControlPlane(app: Express): void {
  app.get('/api/metatrader/status', requireAuth, async (req, res) => {
    const user = (req as Request & { user?: { uid?: string } }).user;
    if (!user?.uid) return res.status(401).json({ error: 'Authentication required' });

    const platforms = await Promise.all(PLATFORMS.map(async (platform) => ({
      platform,
      ...(await metaTraderProviders.status(platform))
    })));

    return res.json({
      success: true,
      liveTradingEnabled: platforms.some((item) => item.connected && item.configured),
      platforms
    });
  });
}
