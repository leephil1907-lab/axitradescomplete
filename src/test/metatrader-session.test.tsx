import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import MetaTraderTerminalPanel, { resolveWebTerminalUrl } from '../components/MetaTraderTerminalPanel';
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
  it('fails closed: opening the session without a configured terminal embeds nothing', async () => {
    const { container } = render(<MetaTraderTerminalPanel platform="MT5" terminalUrl={null} />);
    expect(screen.getByRole('button', { name: /Open MT5 session/i })).toBeTruthy();
    expect(container.querySelector('iframe')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Open MT5 session/i }));

    await waitFor(() => expect(screen.getByText(/WebTrader is being enabled/i)).toBeTruthy());
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByRole('button', { name: /Check again/i })).toBeTruthy();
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

  it('names the configured partner-broker server in the setup guidance', async () => {
    render(<MetaTraderTerminalPanel platform="MT5" terminalUrl={null} serverName="AxiTrades-MT5-Live" />);
    fireEvent.click(screen.getByRole('button', { name: /Open MT5 session/i }));
    await waitFor(() => expect(screen.getAllByText(/AxiTrades-MT5-Live/).length).toBeGreaterThan(0));
    expect(screen.getByText(/AxiTrades issues your MT5 login through our partner MT5 broker/)).toBeTruthy();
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

  it('presents AxiTrades-issued credentials, the official app and server selection', async () => {
    render(<MT5Session showToast={() => {}} setView={() => {}} />);
    expect(screen.getAllByText(/Your MT5 login is issued by AxiTrades/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Download the official MT5 app/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Account management & funding stay with AxiTrades/)).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText(/AxiTrades-MT5-Live/).length).toBeGreaterThan(0));
  });
});
