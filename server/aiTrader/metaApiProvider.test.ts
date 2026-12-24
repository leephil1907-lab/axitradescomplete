import { describe, expect, it, vi } from 'vitest';
import {
  MetaApiNotConfigured,
  MetaApiProvider,
  UnconfiguredMetaApiProvider,
  metaApiConfigFromEnv,
  resolveAiTraderProvider,
  summarizeMetaApiAccount,
  type MetaApiFetch,
} from './metaApiProvider';

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    json: async () => body,
  };
}

/** Records every call and answers from a queue of canned responses. */
function recordingFetch(responses: Array<ReturnType<typeof jsonResponse>>) {
  const calls: Array<{ url: string; init: any }> = [];
  const fetchFn: MetaApiFetch = async (url, init) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error(`unexpected fetch: ${init.method || 'GET'} ${url}`);
    return next;
  };
  return { calls, fetchFn };
}

const CONFIG = { token: 'test-token', provisioningBase: 'https://provisioning.example' };

describe('metaApiConfigFromEnv', () => {
  it('is null without a token (fail-closed default)', () => {
    expect(metaApiConfigFromEnv({} as NodeJS.ProcessEnv)).toBeNull();
    expect(metaApiConfigFromEnv({ METAAPI_TOKEN: '   ' } as NodeJS.ProcessEnv)).toBeNull();
  });

  it('reads token, base override and region', () => {
    expect(metaApiConfigFromEnv({
      METAAPI_TOKEN: ' abc ',
      METAAPI_PROVISIONING_BASE: 'https://p.example///',
      METAAPI_REGION: 'eu-west',
    } as NodeJS.ProcessEnv)).toEqual({
      token: 'abc',
      provisioningBase: 'https://p.example',
      region: 'eu-west',
    });
  });
});

describe('MetaApiProvider.createAccount', () => {
  it('POSTs the documented DTO with auth + transaction headers and parses 201', async () => {
    const { calls, fetchFn } = recordingFetch([jsonResponse(201, { id: 'acc-1', state: 'DEPLOYED' })]);
    const provider = new MetaApiProvider(CONFIG, fetchFn);
    const result = await provider.createAccount({
      name: 'AxiTrades MT5 ••1234',
      login: '123456',
      password: 'secret',
      server: 'Broker-Demo',
      platform: 'mt5',
      magic: 123456,
      keywords: ['Broker Ltd'],
    }, 'fixed-transaction-id-0123456789ab');
    expect(result).toEqual({ pending: false, id: 'acc-1', state: 'DEPLOYED' });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://provisioning.example/users/current/accounts');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.headers['auth-token']).toBe('test-token');
    expect(calls[0].init.headers['transaction-id']).toBe('fixed-transaction-id-0123456789ab');
    const body = JSON.parse(calls[0].init.body);
    expect(body).toMatchObject({
      name: 'AxiTrades MT5 ••1234', login: '123456', password: 'secret',
      server: 'Broker-Demo', platform: 'mt5', magic: 123456, keywords: ['Broker Ltd'],
      type: 'cloud',
      application: 'MetaApi',
      quoteStreamingIntervalInSeconds: 2.5,
      reliability: 'high',
    });
  });

  it('returns a pending result on 202 so the caller can poll with the same transaction id', async () => {
    const { fetchFn } = recordingFetch([
      jsonResponse(202, { message: 'Automatic broker settings detection is in progress, please retry in 60 seconds' }, { 'retry-after': '60' }),
    ]);
    const provider = new MetaApiProvider(CONFIG, fetchFn);
    const result = await provider.createAccount(
      { name: 'n', login: '1', password: 'p', server: 's', platform: 'mt4', magic: 1 },
      'txn-202',
    );
    expect(result.pending).toBe(true);
    if (result.pending) {
      expect(result.transactionId).toBe('txn-202');
      expect(result.retryAfter).toBe('60');
      expect(result.message).toContain('detection is in progress');
    }
  });

  it('throws MetaApiError with the HTTP status on failure', async () => {
    const { fetchFn } = recordingFetch([jsonResponse(400, { message: 'Validation failed' })]);
    const provider = new MetaApiProvider(CONFIG, fetchFn);
    await expect(provider.createAccount({
      name: 'n', login: '1', password: 'p', server: 's', platform: 'mt5', magic: 1,
    })).rejects.toMatchObject({ status: 400 });
  });
});

describe('MetaApiProvider lifecycle + client API', () => {
  it('deploys and reads account state from replicas', async () => {
    const { calls, fetchFn } = recordingFetch([
      jsonResponse(200, {}),
      jsonResponse(200, { _id: 'acc-9', server: 'Broker-Demo', login: 123456, replicas: [{ connectionStatus: 'CONNECTED', state: 'DEPLOYED' }] }),
    ]);
    const provider = new MetaApiProvider(CONFIG, fetchFn);
    await provider.deployAccount('acc 9');
    expect(calls[0].url).toContain('/users/current/accounts/acc%209/deploy');
    const summary = await provider.getAccount('acc-9');
    expect(summary).toMatchObject({ id: 'acc-9', connectionStatus: 'CONNECTED', server: 'Broker-Demo', login: '123456' });
  });

  it('discovers the regional client-api host and reads account information', async () => {
    const { calls, fetchFn } = recordingFetch([
      jsonResponse(200, { domain: 'agiliumtrade.ai' }),
      jsonResponse(200, ['new-york']),
      jsonResponse(200, { balance: 1000, equity: 990, login: 42, type: 'ACCOUNT_TRADE_MODE_DEMO' }),
    ]);
    const provider = new MetaApiProvider(CONFIG, fetchFn);
    const info = await provider.getAccountInformation('acc-1');
    expect(info).toMatchObject({ balance: 1000, type: 'ACCOUNT_TRADE_MODE_DEMO' });
    expect(calls[2].url).toBe('https://mt-client-api-v1.new-york.agiliumtrade.ai/users/current/accounts/acc-1/account-information');
    expect(calls[2].init.headers['auth-token']).toBe('test-token');
  });

  it('places market orders with the SDK-verified actionType payload', async () => {
    const { calls, fetchFn } = recordingFetch([
      jsonResponse(200, { domain: 'agiliumtrade.ai' }),
      jsonResponse(200, ['new-york']),
      jsonResponse(201, { orderId: '777', positionId: '777' }),
    ]);
    const provider = new MetaApiProvider(CONFIG, fetchFn);
    await provider.placeMarketOrder('acc-1', { symbol: 'EURUSD', side: 'SELL', volume: 0.05, stopLoss: 1.1, takeProfit: 1.05 });
    expect(calls[2].url).toContain('/users/current/accounts/acc-1/trade');
    expect(calls[2].init.method).toBe('POST');
    expect(JSON.parse(calls[2].init.body)).toEqual({
      actionType: 'ORDER_TYPE_SELL', symbol: 'EURUSD', volume: 0.05, stopLoss: 1.1, takeProfit: 1.05,
    });
  });

  it('reads position history deals for Stage 8 reconciliation', async () => {
    const { calls, fetchFn } = recordingFetch([
      jsonResponse(200, { domain: 'agiliumtrade.ai' }),
      jsonResponse(200, ['new-york']),
      jsonResponse(200, [{ profit: 12.5 }, { profit: -2.5 }]),
    ]);
    const provider = new MetaApiProvider(CONFIG, fetchFn);
    const deals = await provider.getPositionHistory('acc-1', 'pos 9');
    expect(deals).toEqual([{ profit: 12.5 }, { profit: -2.5 }]);
    expect(calls[2].url).toBe('https://mt-client-api-v1.new-york.agiliumtrade.ai/users/current/accounts/acc-1/history-deals/position/pos%209');
  });
});

describe('fail-closed behaviour', () => {
  it('resolveAiTraderProvider returns the unconfigured provider without a token, and it never calls fetch', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, {}));
    const provider = resolveAiTraderProvider({} as NodeJS.ProcessEnv, fetchFn);
    expect(provider).toBeInstanceOf(UnconfiguredMetaApiProvider);
    await expect(provider.getAccountInformation('x')).rejects.toBeInstanceOf(MetaApiNotConfigured);
    await expect(provider.getPositionHistory('x', 'p1')).rejects.toBeInstanceOf(MetaApiNotConfigured);
    await expect(provider.createAccount({ name: 'n', login: '1', password: 'p', server: 's', platform: 'mt5', magic: 1 } as any))
      .rejects.toBeInstanceOf(MetaApiNotConfigured);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('summarizeMetaApiAccount reads defensively', () => {
    expect(summarizeMetaApiAccount(null)).toMatchObject({ id: null, connectionStatus: null });
    expect(summarizeMetaApiAccount({ id: 'a', replicas: [] })).toMatchObject({ id: 'a', connectionStatus: null });
  });
});
