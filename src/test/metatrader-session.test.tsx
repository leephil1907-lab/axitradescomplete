import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import MetaTraderTerminalPanel, { buildWidgetFallbackUrl, resolveWebTerminalUrl } from '../components/MetaTraderTerminalPanel';
import MT5Session from '../components/MT5Session';

describe('resolveWebTerminalUrl', () => {
  it('accepts only HTTPS terminal URLs', () => {
    expect(resolveWebTerminalUrl('https://broker.example/terminal')).toBe('https://broker.example/terminal');
    expect(resolveWebTerminalUrl('http://broker.example/terminal')).toBeNull();
    expect(resolveWebTerminalUrl('javascript:alert(1)')).toBeNull();
    expect(resolveWebTerminalUrl('not a url')).toBeNull();
    expect(resolveWebTerminalUrl('')).toBeNull();
    expect(resolveWebTerminalUrl(undefined)).toBeNull();
    expect(resolveWebTerminalUrl(null)).toBeNull();
  });
});

describe('MetaTraderTerminalPanel (in-site MT session)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ mt4: { webTerminalUrl: null }, mt5: { webTerminalUrl: null } }),
    })));
  });
  afterEach(() => vi.unstubAllGlobals());
  it('embeds the clearly-labelled free demo widget when nothing is configured', async () => {
    const { container } = render(<MetaTraderTerminalPanel platform="MT5" terminalUrl={null} />);
    expect(screen.getByRole('button', { name: /Open MT5 session/i })).toBeTruthy();
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getAllByText(/free MetaQuotes practice terminal/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Open MT5 session/i }));

    await waitFor(() => expect(screen.getByText(/free demo terminal/i)).toBeTruthy());
    const src = container.querySelector('iframe')?.getAttribute('src') || '';
    expect(src).toContain('metatraderweb.app/trade');
    expect(src).toContain('demo_all_servers=1');
    expect(src).toContain('startup_version=5');
    expect(src).toContain('startup_mode=open_demo');
    expect(screen.getByText(/Free browser demo/)).toBeTruthy();
    expect(screen.queryByText(/WebTrader is being enabled/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Check again/i })).toBeNull();
  });

  it('restricts the widget to the partner server when the runtime config selects partner mode', async () => {
    const partnerUrl = 'https://metatraderweb.app/trade?servers=AxiTrades-MT5-Live&trade_server=AxiTrades-MT5-Live&startup_version=5&save_password=off&utm_campaign=axitrades&lang=en';
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ mt4: { webTerminalUrl: null }, mt5: { webTerminalUrl: partnerUrl, serverName: 'AxiTrades-MT5-Live', mode: 'partner' } }),
    })));
    const { container } = render(<MetaTraderTerminalPanel platform="MT5" terminalUrl={null} />);
    fireEvent.click(screen.getByRole('button', { name: /Open MT5 session/i }));

    await waitFor(() => expect(container.querySelector('iframe')?.getAttribute('src')).toBe(partnerUrl));
    expect(screen.getByText(/Partner-broker terminal/)).toBeTruthy();
    expect(screen.getAllByText(/Sign in inside the terminal below/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/free demo terminal/i)).toBeNull();
  });

  it('opens the broker terminal inside the page when configured, with a new-tab escape hatch', () => {
    const { container } = render(
      <MetaTraderTerminalPanel platform="MT4" terminalUrl="https://broker.example/mt4-terminal" />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Open MT4 session/i }));

    const iframe = container.querySelector('iframe');
    expect(iframe).toBeTruthy();
    expect(iframe?.getAttribute('title')).toMatch(/MT4 WebTerminal/);
    expect(iframe?.getAttribute('src')).toBe('https://broker.example/mt4-terminal');
    expect(iframe?.getAttribute('sandbox')).toContain('allow-scripts');

    const newTab = screen.getByRole('link', { name: /Open in new tab/i });
    expect(newTab.getAttribute('href')).toBe('https://broker.example/mt4-terminal');
    expect(newTab.getAttribute('target')).toBe('_blank');
  });

  it('closing the session removes the embedded terminal view', () => {
    const { container } = render(
      <MetaTraderTerminalPanel platform="MT5" terminalUrl="https://broker.example/mt5-terminal" />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Open MT5 session/i }));
    expect(container.querySelector('iframe')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Close session/i }));
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByRole('button', { name: /Open MT5 session/i })).toBeTruthy();
  });

  it('prefers the runtime server terminal config over a missing build-time URL', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ mt4: { webTerminalUrl: null }, mt5: { webTerminalUrl: 'https://runtime.example/mt5' } }),
    })));
    const { container } = render(<MetaTraderTerminalPanel platform="MT5" terminalUrl={null} />);
    fireEvent.click(screen.getByRole('button', { name: /Open MT5 session/i }));
    await waitFor(() => expect(container.querySelector('iframe')?.getAttribute('src')).toBe('https://runtime.example/mt5'));
  });

  it('opens from the page hero CTA event without a second click', async () => {
    render(<MetaTraderTerminalPanel platform="MT4" terminalUrl="https://broker.example/mt4-terminal" />);
    fireEvent(window, new CustomEvent('axi:open-mt-session', { detail: 'MT4' }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Close session/i })).toBeTruthy());
  });

  it('names the configured partner-broker server and restricts the widget to it', async () => {
    const { container } = render(<MetaTraderTerminalPanel platform="MT5" terminalUrl={null} serverName="AxiTrades-MT5-Live" />);
    fireEvent.click(screen.getByRole('button', { name: /Open MT5 session/i }));
    await waitFor(() => expect(screen.getAllByText(/AxiTrades-MT5-Live/).length).toBeGreaterThan(0));
    const src = container.querySelector('iframe')?.getAttribute('src') || '';
    const parsed = new URL(src);
    expect(parsed.searchParams.get('trade_server')).toBe('AxiTrades-MT5-Live');
    expect(parsed.searchParams.get('servers')).toBe('AxiTrades-MT5-Live');
    expect(screen.queryByText(/free demo terminal/i)).toBeNull();
  });
});

describe('buildWidgetFallbackUrl', () => {
  it('builds the demo widget for MT4 with its platform version', () => {
    const widget = buildWidgetFallbackUrl('MT4', null, 'en-US');
    expect(widget.mode).toBe('demo');
    expect(widget.url).toContain('metatraderweb.app/trade');
    expect(widget.url).toContain('demo_all_servers=1');
    expect(widget.url).toContain('startup_version=4');
    expect(widget.url).toContain('lang=en');
    expect(widget.url).toContain('save_password=off');
  });

  it('restricts the widget to a known partner server and normalizes language', () => {
    const widget = buildWidgetFallbackUrl('MT5', 'AxiTrades-MT5-Live', 'zh-TW');
    expect(widget.mode).toBe('partner');
    const parsed = new URL(widget.url);
    expect(parsed.searchParams.get('trade_server')).toBe('AxiTrades-MT5-Live');
    expect(parsed.searchParams.get('lang')).toBe('zt');
    // No startup_mode: default startup opens the login dialog (server pre-locked).
    expect(parsed.searchParams.get('startup_mode')).toBeNull();
  });
});

describe('MT5Session (partner-broker model)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        mt4: { webTerminalUrl: null, serverName: null },
        mt5: { webTerminalUrl: null, serverName: 'AxiTrades-MT5-Live' },
      }),
    })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('explains existing broker-issued credentials, the official app and server selection', async () => {
    const setView = vi.fn();
    render(<MT5Session showToast={() => {}} setView={setView} />);
    // Partner mode only configures the WebTerminal server; it does not provision broker accounts.
    await waitFor(() => expect(screen.getAllByText(/Use an existing MT5 account/).length).toBeGreaterThan(0));
    expect(screen.getAllByText(/Download the official MT5 app/).length).toBeGreaterThan(0);
    expect(screen.getByText(/MT5 account and AxiTrades balance are separate/)).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText(/AxiTrades-MT5-Live/).length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: /Open AI Trader/i }));
    expect(setView).toHaveBeenCalledWith('bot');
  });
});

describe('MT5Session (demo mode copy)', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        mt4: { webTerminalUrl: null, serverName: null, mode: 'demo' },
        mt5: { webTerminalUrl: null, serverName: null, mode: 'demo' },
      }),
    })));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('does not promise issued-login sign-in while only the demo terminal is configured', async () => {
    render(<MT5Session showToast={() => {}} setView={() => {}} />);
    await waitFor(() => expect(screen.getByText(/Try the free MT5 demo terminal/)).toBeTruthy());
    expect(screen.getByText(/Use an existing MT5 account/)).toBeTruthy();
    expect(screen.getByText(/obtain MT5 login credentials directly from your broker/)).toBeTruthy();
    expect(screen.queryByText(/Your MT5 login is issued by AxiTrades/)).toBeNull();
  });
});
