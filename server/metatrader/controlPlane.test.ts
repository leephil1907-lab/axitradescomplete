import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerMetaTraderControlPlane, resolveTerminalUrl, terminalConfigFromEnv } from './controlPlane';

describe('resolveTerminalUrl (server-side mirror of the client validator)', () => {
  it('accepts only absolute HTTPS URLs', () => {
    expect(resolveTerminalUrl('https://broker.example/terminal')).toBe('https://broker.example/terminal');
    expect(resolveTerminalUrl('http://broker.example/terminal')).toBeNull();
    expect(resolveTerminalUrl('javascript:alert(1)')).toBeNull();
    expect(resolveTerminalUrl('//broker.example/terminal')).toBeNull();
    expect(resolveTerminalUrl('')).toBeNull();
    expect(resolveTerminalUrl(undefined)).toBeNull();
  });
});

describe('terminalConfigFromEnv', () => {
  it('reads runtime MT4/MT5 terminal URLs and fails closed on bad values', () => {
    expect(terminalConfigFromEnv({
      MT4_WEB_TERMINAL_URL: 'https://broker.example/mt4',
      MT5_WEB_TERMINAL_URL: 'http://insecure.example/mt5',
    } as NodeJS.ProcessEnv)).toEqual({ MT4: 'https://broker.example/mt4', MT5: null });
    expect(terminalConfigFromEnv({} as NodeJS.ProcessEnv)).toEqual({ MT4: null, MT5: null });
  });
});

describe('GET /api/metatrader/terminal-config', () => {
  const saved = { ...process.env };

  beforeEach(() => {
    delete process.env.MT4_WEB_TERMINAL_URL;
    delete process.env.MT5_WEB_TERMINAL_URL;
    delete process.env.MT4_SERVER_NAME;
    delete process.env.MT5_SERVER_NAME;
  });

  afterEach(() => {
    for (const key of ['MT4_WEB_TERMINAL_URL', 'MT5_WEB_TERMINAL_URL', 'MT4_SERVER_NAME', 'MT5_SERVER_NAME']) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  function handler() {
    const gets = new Map<string, any[]>();
    const app = { get: (path: string, ...h: any[]) => gets.set(path, h) };
    registerMetaTraderControlPlane(app as any);
    const chain = gets.get('/api/metatrader/terminal-config');
    expect(chain).toBeTruthy();
    return chain![chain!.length - 1];
  }

  function mockRes() {
    const res: any = {
      headers: {} as Record<string, string>,
      body: undefined,
      set(name: string, value: string) { this.headers[name] = value; return this; },
    };
    res.json = (payload: unknown) => { res.body = payload; return res; };
    return res;
  }

  it('is public (no auth middleware) and reports nulls when unconfigured', async () => {
    const res = mockRes();
    await handler()({}, res);
    expect(res.body).toEqual({
      mt4: { webTerminalUrl: null, serverName: null },
      mt5: { webTerminalUrl: null, serverName: null },
    });
  });

  it('reflects runtime env configuration', async () => {
    process.env.MT5_WEB_TERMINAL_URL = 'https://broker.example/mt5-terminal';
    const res = mockRes();
    await handler()({}, res);
    expect(res.body.mt5.webTerminalUrl).toBe('https://broker.example/mt5-terminal');
    expect(res.body.mt4.webTerminalUrl).toBeNull();
  });

  it('reflects configured broker server names (trimmed)', async () => {
    process.env.MT5_SERVER_NAME = '  AxiTrades-MT5-Live  ';
    const res = mockRes();
    await handler()({}, res);
    expect(res.body.mt5.serverName).toBe('AxiTrades-MT5-Live');
    expect(res.body.mt4.serverName).toBeNull();
  });
});
