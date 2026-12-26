import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildWebTerminalWidget, normalizeWidgetLang, registerMetaTraderControlPlane, resolveTerminalUrl, terminalConfigFromEnv, mt4ServerNamesFromEnv } from './controlPlane';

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
    delete process.env.MT4_SERVER_NAMES;
  });

  afterEach(() => {
    for (const key of ['MT4_WEB_TERMINAL_URL', 'MT5_WEB_TERMINAL_URL', 'MT4_SERVER_NAME', 'MT5_SERVER_NAME', 'MT4_SERVER_NAMES']) {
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

  it('is public (no auth middleware) and offers the partner widgets on this deployment\'s live servers when env is unset', async () => {
    const res = mockRes();
    await handler()({}, res);
    expect(res.body.mt4.serverName).toBe('Axi-UK50-Live');
    expect(res.body.mt5.serverName).toBe('Axi-UK55-Live');
    expect(res.body.mt4.mode).toBe('partner');
    expect(res.body.mt5.mode).toBe('partner');
    expect(res.body.mt4.webTerminalUrl).toContain('metatraderweb.app/trade');
    expect(res.body.mt4.webTerminalUrl).toContain('startup_version=4');
    expect(res.body.mt4.webTerminalUrl).toContain('servers=Axi-UK50-Live');
    expect(res.body.mt4.webTerminalUrl).not.toContain('no_autologin');
    expect(res.body.mt4.webTerminalUrl).not.toContain('demo_all_servers');
    expect(res.body.mt5.webTerminalUrl).toContain('metatraderweb.app/trade');
    expect(res.body.mt5.webTerminalUrl).toContain('startup_version=5');
    expect(res.body.mt5.webTerminalUrl).toContain('servers=Axi-UK55-Live');
    expect(res.body.mt5.webTerminalUrl).not.toContain('no_autologin');
    // No allow-list configured: the dropdown list falls back to the primary server.
    expect(res.body.mt4.serverNames).toEqual(['Axi-UK50-Live']);
  });

  it('reflects runtime env configuration', async () => {
    process.env.MT5_WEB_TERMINAL_URL = 'https://broker.example/mt5-terminal';
    const res = mockRes();
    await handler()({}, res);
    const mt5Url = new URL(res.body.mt5.webTerminalUrl);
    expect(mt5Url.origin + mt5Url.pathname).toBe('https://broker.example/mt5-terminal');
    expect(mt5Url.searchParams.get('mode')).toBe('connect');
    expect(mt5Url.searchParams.get('theme')).toBe('neutral');
    expect(res.body.mt5.mode).toBe('custom');
    // No MT4 env override: the deployment-default partner server applies.
    expect(res.body.mt4.webTerminalUrl).toContain('metatraderweb.app/trade');
    expect(res.body.mt4.webTerminalUrl).toContain('servers=Axi-UK50-Live');
    expect(res.body.mt4.webTerminalUrl).not.toContain('demo_all_servers');
    expect(res.body.mt4.mode).toBe('partner');
    expect(res.body.mt4.serverName).toBe('Axi-UK50-Live');
  });

  it('reflects configured broker server names (trimmed)', async () => {
    process.env.MT5_SERVER_NAME = '  AxiTrades-MT5-Live  ';
    const res = mockRes();
    await handler()({}, res);
    expect(res.body.mt5.serverName).toBe('AxiTrades-MT5-Live');
    expect(res.body.mt4.serverName).toBe('Axi-UK50-Live');
  });

  it('lets env server names override the deployment defaults', async () => {
    process.env.MT4_SERVER_NAME = '  Axi-US07-Live  ';
    process.env.MT4_SERVER_NAMES = 'Axi-US02-Live,Axi-US03-Live';
    process.env.MT5_SERVER_NAME = 'Axi-US50-Live';
    const res = mockRes();
    await handler()({}, res);
    expect(res.body.mt4.serverName).toBe('Axi-US07-Live');
    expect(res.body.mt5.serverName).toBe('Axi-US50-Live');
    expect(res.body.mt4.mode).toBe('partner');
    expect(res.body.mt5.mode).toBe('partner');
    expect(new URL(res.body.mt4.webTerminalUrl).searchParams.get('servers')).toBe('Axi-US07-Live');
    expect(new URL(res.body.mt5.webTerminalUrl).searchParams.get('trade_server')).toBe('Axi-US50-Live');
    // The allow-list is still returned verbatim for the MT4 server dropdown.
    expect(res.body.mt4.serverNames).toEqual(['Axi-US02-Live', 'Axi-US03-Live']);
  });

  it('returns the configured MT4 server allow-list from Render', async () => {
    process.env.MT4_SERVER_NAMES = ' Axi-US02-Live, Axi-US03-Live,,Axi-US03-Demo,Axi-US02-Live ';
    const res = mockRes();
    await handler()({}, res);
    expect(res.body.mt4.serverNames).toEqual(['Axi-US02-Live', 'Axi-US03-Live', 'Axi-US03-Demo']);
    // No explicit primary: the allow-list's first entry is pre-selected.
    expect(res.body.mt4.serverName).toBe('Axi-US02-Live');
    expect(res.body.mt4.mode).toBe('partner');
  });
});

describe('MT4 server allow-list parsing', () => {
  it('trims, removes blanks and duplicates, and caps server names', () => {
    expect(mt4ServerNamesFromEnv({ MT4_SERVER_NAMES: ' Axi-US02-Live, ,Axi-US03-Demo,Axi-US02-Live ' } as NodeJS.ProcessEnv)).toEqual(['Axi-US02-Live', 'Axi-US03-Demo']);
    expect(mt4ServerNamesFromEnv({} as NodeJS.ProcessEnv)).toEqual([]);
  });
});

describe('buildWebTerminalWidget', () => {
  it('keeps an explicit operator URL host but applies the Axi connect/theme pattern (custom mode)', () => {
    const widget = buildWebTerminalWidget('MT5', { explicitUrl: 'https://broker.example/whitelabel', serverName: 'Ignored-Server' });
    expect(widget.mode).toBe('custom');
    const parsed = new URL(widget.url);
    expect(parsed.origin + parsed.pathname).toBe('https://broker.example/whitelabel');
    expect(parsed.searchParams.get('mode')).toBe('connect');
    expect(parsed.searchParams.get('theme')).toBe('neutral');
    expect(parsed.searchParams.get('theme-mode')).toBe('0');
    expect(parsed.searchParams.get('utm_source')).toBe('www.axitrades.com');
    expect(parsed.searchParams.has('login')).toBe(true);
  });

  it('ignores a generic MetaQuotes entry URL when a live server is configured', () => {
    // Regression: MT5_WEB_TERMINAL_URL=https://web.metatrader.app/ dumped
    // users on the public terminal (demo) despite Axi-UK55-Live being set.
    const widget = buildWebTerminalWidget('MT5', { explicitUrl: 'https://web.metatrader.app/', serverName: 'Axi-UK55-Live' });
    expect(widget.mode).toBe('partner');
    expect(new URL(widget.url).searchParams.get('servers')).toBe('Axi-UK55-Live');
    const bare = buildWebTerminalWidget('MT5', { explicitUrl: 'https://metatraderweb.app/trade?startup_version=5', serverName: 'Axi-UK55-Live' });
    expect(bare.mode).toBe('partner');
  });

  it('still honors a generic entry URL when no server is configured', () => {
    const widget = buildWebTerminalWidget('MT5', { explicitUrl: 'https://web.metatrader.app/' });
    expect(widget).toEqual({ url: 'https://web.metatrader.app/', mode: 'custom' });
  });

  it('rejects non-HTTPS explicit URLs instead of embedding them', () => {
    const widget = buildWebTerminalWidget('MT5', { explicitUrl: 'http://broker.example/terminal' });
    expect(widget.mode).toBe('demo');
    expect(widget.url).toContain('metatraderweb.app/trade');
  });

  it('restricts the widget to the partner server when one is configured', () => {
    const widget = buildWebTerminalWidget('MT5', { serverName: 'AxiTrades-MT5 Live', lang: 'en-US' });
    expect(widget.mode).toBe('partner');
    expect(widget.url).toContain('metatraderweb.app/trade?');
    const parsed = new URL(widget.url);
    expect(parsed.searchParams.get('servers')).toBe('AxiTrades-MT5 Live');
    expect(parsed.searchParams.get('trade_server')).toBe('AxiTrades-MT5 Live');
    expect(widget.url).toContain('startup_version=5');
    expect(widget.url).not.toContain('no_autologin');
    expect(widget.url).toContain('save_password=off');
    expect(widget.url).not.toContain('demo_all_servers');
  });

  it('defaults to the free demo widget with the right platform version', () => {
    const mt5 = buildWebTerminalWidget('MT5', {});
    expect(mt5.mode).toBe('demo');
    expect(mt5.url).toContain('demo_all_servers=1');
    expect(mt5.url).toContain('startup_version=5');
    expect(mt5.url).toContain('startup_mode=open_demo');
    expect(mt5.url).toContain('lang=en');
    const mt4 = buildWebTerminalWidget('MT4', {});
    expect(mt4.url).toContain('startup_version=4');
  });
});

describe('normalizeWidgetLang', () => {
  it('maps browser locales onto the widget language list', () => {
    expect(normalizeWidgetLang('en-US')).toBe('en');
    expect(normalizeWidgetLang('pt-BR')).toBe('pt');
    expect(normalizeWidgetLang('zh-TW')).toBe('zt');
    expect(normalizeWidgetLang('zh-CN')).toBe('zh');
    expect(normalizeWidgetLang('xx-YY')).toBe('en');
    expect(normalizeWidgetLang(null)).toBe('en');
    expect(normalizeWidgetLang('')).toBe('en');
  });
});
