export type MetaTraderPlatform = 'MT4' | 'MT5';

export type MetaTraderCapability =
  | 'managed_account_provisioning'
  | 'external_account_linking'
  | 'account_snapshot'
  | 'positions'
  | 'orders'
  | 'trade_history'
  | 'copy_trading';

export interface MetaTraderProviderStatus {
  configured: boolean;
  connected: boolean;
  providerName: string | null;
  capabilities: MetaTraderCapability[];
  reason?: 'PROVIDER_NOT_CONFIGURED' | 'PROVIDER_UNAVAILABLE';
}

export interface MetaTraderAccountRequest {
  customerId: string;
  customerEmail: string;
  platform: MetaTraderPlatform;
  accountType: 'demo' | 'live';
  baseCurrency: string;
}

export interface MetaTraderAccountSummary {
  externalAccountId: string;
  platform: MetaTraderPlatform;
  server: string;
  accountType: 'demo' | 'live';
  currency: string;
  balance: string;
  equity: string;
  status: 'active' | 'disabled' | 'pending';
}

/**
 * Implementations must be backed by an authorized broker/provider integration.
 * Do not implement this interface with simulated balances, local order matching,
 * scraped terminal data, or customer trading passwords.
 */
export interface MetaTraderProvider {
  readonly name: string;
  readonly platforms: readonly MetaTraderPlatform[];
  status(platform: MetaTraderPlatform): Promise<MetaTraderProviderStatus>;
  createManagedAccount(request: MetaTraderAccountRequest): Promise<MetaTraderAccountSummary>;
  getAccount(customerId: string, externalAccountId: string): Promise<MetaTraderAccountSummary | null>;
}
