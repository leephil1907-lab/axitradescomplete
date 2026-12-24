import { randomBytes } from 'node:crypto';

/**
 * MetaApi (metaapi.cloud) adapter for Axi AI Trader.
 *
 * Two verified API surfaces (official SDK v29 + provisioning docs):
 *  - Provisioning API — account lifecycle:
 *      POST   https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai/users/current/accounts
 *      GET    .../users/current/accounts/{id}
 *      POST   .../users/current/accounts/{id}/deploy | /undeploy
 *      DELETE .../users/current/accounts/{id}
 *    Auth: `auth-token` header. Mutations also carry a 32-char
 *    `transaction-id`; a 202 means "accepted, poll again with the same
 *    transaction id after Retry-After".
 *  - Client (terminal) REST API — trading state on a regional host that is
 *    discovered via provisioning (`/users/current/regions` +
 *    `/users/current/servers/mt-client-api` → `{domain}`):
 *      GET  /users/current/accounts/{id}/account-information
 *      GET  /users/current/accounts/{id}/positions | /orders
 *      POST /users/current/accounts/{id}/trade  {actionType, ...}
 *    Market orders use actionType ORDER_TYPE_BUY / ORDER_TYPE_SELL with
 *    {symbol, volume, stopLoss, takeProfit} (SDK-verified field names).
 *
 * Everything fails closed: without a token the provider is simply not
 * configured and every method throws `MetaApiNotConfigured` before any
 * network call. Live execution additionally sits behind env gates in the
 * control plane until a demo account has been verified end to end.
 */

export const METAAPI_PROVISIONING_BASE = 'https://mt-provisioning-api-v1.agiliumtrade.agiliumtrade.ai';

export interface MetaApiConfig {
  token: string;
  provisioningBase: string;
  /** Preferred region id (from /users/current/regions); env override only. */
  region?: string;
}

export function metaApiConfigFromEnv(env: NodeJS.ProcessEnv = process.env): MetaApiConfig | null {
  const token = String(env.METAAPI_TOKEN || '').trim();
  if (!token) return null;
  return {
    token,
    provisioningBase: String(env.METAAPI_PROVISIONING_BASE || METAAPI_PROVISIONING_BASE).trim().replace(/\/+$/, ''),
    region: String(env.METAAPI_REGION || '').trim() || undefined,
  };
}

export class MetaApiNotConfigured extends Error {
  readonly code = 'METAAPI_NOT_CONFIGURED';
  constructor() {
    super('MetaApi is not configured (METAAPI_TOKEN is not set). No MetaApi request was sent.');
  }
}

export class MetaApiError extends Error {
  readonly code = 'METAAPI_ERROR';
  constructor(
    message: string,
    readonly status?: number,
    readonly body?: unknown,
  ) {
    super(message);
  }
}

export interface MetaApiFetchResponse {
  status: number;
  headers?: { get(name: string): string | null };
  json(): Promise<unknown>;
}

export type MetaApiFetch = (url: string, init: {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignal;
}) => Promise<MetaApiFetchResponse>;

export interface CreateMetaApiAccountInput {
  name: string;
  login: string;
  password: string;
  server: string;
  platform: 'mt4' | 'mt5';
  magic: number;
  type?: string;
  region?: string;
  keywords?: string[];
}

export type CreateMetaApiAccountResult =
  | { pending: false; id: string; state: string }
  | { pending: true; transactionId: string; retryAfter?: string; message?: string };

/** Defensive read of a provisioning account DTO (fields vary by generation). */
export function summarizeMetaApiAccount(dto: any): {
  id: string | null;
  state: string | null;
  connectionStatus: string | null;
  server: string | null;
  login: string | null;
  platform: string | null;
} {
  const replica = Array.isArray(dto?.replicas) ? dto.replicas[0] : null;
  return {
    id: dto?.id || dto?._id || null,
    state: dto?.state || replica?.state || null,
    connectionStatus: replica?.connectionStatus || dto?.connectionStatus || null,
    server: dto?.server || null,
    login: dto?.login != null ? String(dto.login) : null,
    platform: dto?.platform || null,
  };
}

function randomTransactionId(): string {
  return randomBytes(16).toString('hex');
}

export class MetaApiProvider {
  private clientApiBaseCache: { base: string; at: number } | null = null;

  constructor(
    private readonly config: MetaApiConfig,
    private readonly fetchFn: MetaApiFetch = ((url, init) => fetch(url, init) as Promise<MetaApiFetchResponse>),
    private readonly timeoutMs = 20000,
  ) {}

  static fromEnv(env: NodeJS.ProcessEnv = process.env, fetchFn?: MetaApiFetch): MetaApiProvider | null {
    const config = metaApiConfigFromEnv(env);
    if (!config) return null;
    return fetchFn ? new MetaApiProvider(config, fetchFn) : new MetaApiProvider(config);
  }

  private async request(
    base: string,
    path: string,
    opts: { method?: string; body?: unknown; transactionId?: string } = {},
  ): Promise<{ status: number; data: any; retryAfter?: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.fetchFn(`${base}${path}`, {
        method: opts.method || 'GET',
        headers: {
          'auth-token': this.config.token,
          ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(opts.transactionId ? { 'transaction-id': opts.transactionId } : {}),
        },
        ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      const retryAfter = res.headers?.get?.('retry-after') || undefined;
      return { status: res.status, data, retryAfter };
    } finally {
      clearTimeout(timer);
    }
  }

  /** POST /users/current/accounts — creates the account and its cloud terminal. */
  async createAccount(
    input: CreateMetaApiAccountInput,
    transactionId: string = randomTransactionId(),
  ): Promise<CreateMetaApiAccountResult> {
    const { status, data, retryAfter } = await this.request(this.config.provisioningBase, '/users/current/accounts', {
      method: 'POST',
      transactionId,
      body: {
        name: input.name,
        login: input.login,
        password: input.password,
        server: input.server,
        platform: input.platform,
        magic: input.magic,
        // MetaApi account creation requires a cloud API server. The previous
        // adapter omitted this field when callers did not pass input.type,
        // causing otherwise valid MT4/MT5 links to fail provisioning.
        type: input.type || 'cloud',
        application: 'MetaApi',
        quoteStreamingIntervalInSeconds: 2.5,
        reliability: 'high',
        ...(input.region ? { region: input.region } : {}),
        ...(input.keywords?.length ? { keywords: input.keywords } : {}),
      },
    });
    if (status === 201 || status === 200) {
      const summary = summarizeMetaApiAccount(data);
      if (!summary.id) throw new MetaApiError('MetaApi createAccount response did not include an account id.', status, data);
      return { pending: false, id: summary.id, state: summary.state || 'DEPLOYED' };
    }
    if (status === 202) {
      return { pending: true, transactionId, retryAfter, message: typeof data?.message === 'string' ? data.message : undefined };
    }
    throw new MetaApiError(`MetaApi createAccount failed with HTTP ${status}.`, status, data);
  }

  async getAccount(id: string): Promise<ReturnType<typeof summarizeMetaApiAccount>> {
    const { status, data } = await this.request(this.config.provisioningBase, `/users/current/accounts/${encodeURIComponent(id)}`);
    if (status < 200 || status >= 300) throw new MetaApiError(`MetaApi getAccount failed with HTTP ${status}.`, status, data);
    return summarizeMetaApiAccount(data);
  }

  async deployAccount(id: string): Promise<void> {
    const { status, data } = await this.request(this.config.provisioningBase, `/users/current/accounts/${encodeURIComponent(id)}/deploy`, {
      method: 'POST',
      transactionId: randomTransactionId(),
      body: {},
    });
    if (status < 200 || status >= 300) throw new MetaApiError(`MetaApi deployAccount failed with HTTP ${status}.`, status, data);
  }

  async undeployAccount(id: string): Promise<void> {
    const { status, data } = await this.request(this.config.provisioningBase, `/users/current/accounts/${encodeURIComponent(id)}/undeploy`, {
      method: 'POST',
      transactionId: randomTransactionId(),
      body: {},
    });
    if (status < 200 || status >= 300) throw new MetaApiError(`MetaApi undeployAccount failed with HTTP ${status}.`, status, data);
  }

  async deleteAccount(id: string): Promise<void> {
    const { status, data } = await this.request(this.config.provisioningBase, `/users/current/accounts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      transactionId: randomTransactionId(),
    });
    if (status < 200 || status >= 300) throw new MetaApiError(`MetaApi deleteAccount failed with HTTP ${status}.`, status, data);
  }

  async listRegions(): Promise<string[]> {
    const { status, data } = await this.request(this.config.provisioningBase, '/users/current/regions');
    if (status < 200 || status >= 300 || !Array.isArray(data)) {
      throw new MetaApiError(`MetaApi region discovery failed with HTTP ${status}.`, status, data);
    }
    return data.map((r) => String(r));
  }

  /**
   * Regional client-API host, e.g. https://mt-client-api-v1.new-york.agiliumtrade.agiliumtrade.ai
   * (pattern verified against the SDK's domain client + docs examples).
   */
  async clientApiBase(): Promise<string> {
    const cache = this.clientApiBaseCache;
    if (cache && Date.now() - cache.at < 10 * 60_000) return cache.base;
    const regionConfig = await this.request(this.config.provisioningBase, '/users/current/servers/mt-client-api');
    const domain = typeof regionConfig.data?.domain === 'string' ? regionConfig.data.domain : '';
    if (regionConfig.status >= 200 && regionConfig.status < 300 && domain) {
      const region = this.config.region || (await this.listRegions().catch(() => []))[0] || 'new-york';
      const base = `https://mt-client-api-v1.${region}.${domain}`;
      this.clientApiBaseCache = { base, at: Date.now() };
      return base;
    }
    throw new MetaApiError('MetaApi client API host discovery failed.', regionConfig.status, regionConfig.data);
  }

  async getAccountInformation(externalAccountId: string): Promise<any> {
    const base = await this.clientApiBase();
    const { status, data } = await this.request(base, `/users/current/accounts/${encodeURIComponent(externalAccountId)}/account-information`);
    if (status < 200 || status >= 300) throw new MetaApiError(`MetaApi account-information failed with HTTP ${status}.`, status, data);
    return data;
  }

  async getPositions(externalAccountId: string): Promise<any[]> {
    const base = await this.clientApiBase();
    const { status, data } = await this.request(base, `/users/current/accounts/${encodeURIComponent(externalAccountId)}/positions`);
    if (status < 200 || status >= 300) throw new MetaApiError(`MetaApi positions failed with HTTP ${status}.`, status, data);
    return Array.isArray(data) ? data : [];
  }

  /**
   * Realized history for one position: GET .../history-deals/position/{id}.
   * Used by the Stage 8 sync to close positions with broker-reported profit
   * instead of estimates. Deal shape is broker-dependent; callers sum any
   * numeric `profit` fields defensively.
   */
  async getPositionHistory(externalAccountId: string, positionId: string): Promise<any[]> {
    const base = await this.clientApiBase();
    const { status, data } = await this.request(base, `/users/current/accounts/${encodeURIComponent(externalAccountId)}/history-deals/position/${encodeURIComponent(positionId)}`);
    if (status < 200 || status >= 300) throw new MetaApiError(`MetaApi getPositionHistory failed with HTTP ${status}.`, status, data);
    return Array.isArray(data) ? data : [];
  }

  /**
   * Market order via POST .../trade. Body fields are the SDK-verified
   * actionType payload: {actionType:'ORDER_TYPE_BUY'|'ORDER_TYPE_SELL',
   * symbol, volume, stopLoss, takeProfit}. Mandatory SL/TP are enforced by
   * the caller (control plane) before this is ever invoked.
   */
  async placeMarketOrder(
    externalAccountId: string,
    order: { symbol: string; side: 'BUY' | 'SELL'; volume: number; stopLoss: number; takeProfit: number },
  ): Promise<any> {
    const base = await this.clientApiBase();
    const { status, data } = await this.request(base, `/users/current/accounts/${encodeURIComponent(externalAccountId)}/trade`, {
      method: 'POST',
      body: {
        actionType: order.side === 'BUY' ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL',
        symbol: order.symbol,
        volume: order.volume,
        stopLoss: order.stopLoss,
        takeProfit: order.takeProfit,
      },
    });
    if (status < 200 || status >= 300) throw new MetaApiError(`MetaApi trade failed with HTTP ${status}.`, status, data);
    return data;
  }
}

/** Null-provider used when no token is configured: every call fails closed. */
export class UnconfiguredMetaApiProvider {
  readonly name = 'metaapi';
  private fail(): never { throw new MetaApiNotConfigured(); }
  async createAccount(): Promise<never> { return this.fail(); }
  async getAccount(): Promise<never> { return this.fail(); }
  async deployAccount(): Promise<never> { return this.fail(); }
  async undeployAccount(): Promise<never> { return this.fail(); }
  async deleteAccount(): Promise<never> { return this.fail(); }
  async listRegions(): Promise<never> { return this.fail(); }
  async clientApiBase(): Promise<never> { return this.fail(); }
  async getAccountInformation(): Promise<never> { return this.fail(); }
  async getPositions(): Promise<never> { return this.fail(); }
  async getPositionHistory(): Promise<never> { return this.fail(); }
  async placeMarketOrder(): Promise<never> { return this.fail(); }
}

export type AiTraderProvider = MetaApiProvider | UnconfiguredMetaApiProvider;

export function resolveAiTraderProvider(
  env: NodeJS.ProcessEnv = process.env,
  fetchFn?: MetaApiFetch,
): AiTraderProvider {
  return MetaApiProvider.fromEnv(env, fetchFn) ?? new UnconfiguredMetaApiProvider();
}

export function isMetaApiConfigured(provider: AiTraderProvider): boolean {
  return provider instanceof MetaApiProvider;
}
