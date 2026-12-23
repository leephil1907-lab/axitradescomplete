import { describe, expect, it, vi } from 'vitest';
import { MetaTraderProviderRegistry } from './providerRegistry';
import type { MetaTraderCapability, MetaTraderProvider } from './types';

function provider(platforms: Array<'MT4' | 'MT5'>): MetaTraderProvider {
  return {
    name: 'Test provider',
    platforms,
    status: vi.fn(async () => ({
      configured: true,
      connected: true,
      providerName: 'Test provider',
      capabilities: ['account_snapshot'] as MetaTraderCapability[]
    })),
    createManagedAccount: vi.fn(async () => { throw new Error('not implemented'); }),
    getAccount: vi.fn(async () => null)
  };
}

describe('MetaTraderProviderRegistry', () => {
  it('fails closed when no authorized provider is registered', async () => {
    const registry = new MetaTraderProviderRegistry();
    await expect(registry.status('MT4')).resolves.toMatchObject({
      configured: false,
      connected: false,
      reason: 'PROVIDER_NOT_CONFIGURED',
      capabilities: []
    });
  });

  it('reports status from the registered platform provider', async () => {
    const registry = new MetaTraderProviderRegistry();
    registry.register(provider(['MT5']));
    await expect(registry.status('MT5')).resolves.toMatchObject({
      configured: true,
      connected: true,
      providerName: 'Test provider'
    });
    await expect(registry.status('MT4')).resolves.toMatchObject({
      configured: false,
      connected: false
    });
  });

  it('rejects duplicate provider registration for a platform', () => {
    const registry = new MetaTraderProviderRegistry();
    registry.register(provider(['MT4', 'MT5']));
    expect(() => registry.register(provider(['MT5']))).toThrow(/already registered/);
  });

  it('reports provider failures as unavailable without exposing errors', async () => {
    const registry = new MetaTraderProviderRegistry();
    const broken = provider(['MT4']);
    vi.mocked(broken.status).mockRejectedValue(new Error('private provider detail'));
    registry.register(broken);
    await expect(registry.status('MT4')).resolves.toMatchObject({
      configured: true,
      connected: false,
      reason: 'PROVIDER_UNAVAILABLE'
    });
  });
});
