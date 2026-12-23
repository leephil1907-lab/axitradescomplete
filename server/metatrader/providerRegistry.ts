import type { MetaTraderPlatform, MetaTraderProvider, MetaTraderProviderStatus } from './types';

/**
 * Explicit in-process registry. A platform is unavailable until an authorized
 * provider adapter is registered by server startup configuration.
 */
export class MetaTraderProviderRegistry {
  private readonly providers = new Map<MetaTraderPlatform, MetaTraderProvider>();

  register(provider: MetaTraderProvider): void {
    for (const platform of provider.platforms) {
      if (this.providers.has(platform)) {
        throw new Error(`A MetaTrader provider is already registered for ${platform}`);
      }
      this.providers.set(platform, provider);
    }
  }

  get(platform: MetaTraderPlatform): MetaTraderProvider | null {
    return this.providers.get(platform) ?? null;
  }

  async status(platform: MetaTraderPlatform): Promise<MetaTraderProviderStatus> {
    const provider = this.get(platform);
    if (!provider) {
      return {
        configured: false,
        connected: false,
        providerName: null,
        capabilities: [],
        reason: 'PROVIDER_NOT_CONFIGURED'
      };
    }

    try {
      return await provider.status(platform);
    } catch {
      return {
        configured: true,
        connected: false,
        providerName: provider.name,
        capabilities: [],
        reason: 'PROVIDER_UNAVAILABLE'
      };
    }
  }
}

export const metaTraderProviders = new MetaTraderProviderRegistry();
