import { describe, it, expect } from 'vitest';
import { buildWidgetFallbackUrl } from '../components/MetaTraderTerminalPanel';

/**
 * The Axi webterminal URL pattern the client requires: landing on the
 * MetaQuotes connect/login form (mode=connect + login) in the neutral
 * Axi theme (theme=neutral, theme-mode=0), attributed via
 * utm_source=www.axitrades.com, with OUR partner server locked
 * (servers/trade_server) — never AxiCorp's US51 server, and never with
 * an embedded login value or the old no_autologin shell-hiding flag.
 */

describe('Axi MT terminal URL pattern', () => {
  it('client partner fallback lands on the connect form in the neutral theme, server locked', () => {
    const widget = buildWidgetFallbackUrl('MT5', 'Axi-UK55-Live', 'en');
    expect(widget.mode).toBe('partner');
    const parsed = new URL(widget.url);
    expect(parsed.searchParams.get('servers')).toBe('Axi-UK55-Live');
    expect(parsed.searchParams.get('trade_server')).toBe('Axi-UK55-Live');
    expect(parsed.searchParams.get('mode')).toBe('connect');
    expect(parsed.searchParams.get('theme')).toBe('neutral');
    expect(parsed.searchParams.get('theme-mode')).toBe('0');
    expect(parsed.searchParams.get('utm_source')).toBe('www.axitrades.com');
    expect(parsed.searchParams.has('login')).toBe(true);
    expect(parsed.searchParams.get('login')).toBe('');
    expect(parsed.searchParams.get('save_password')).toBe('off');
    expect(widget.url).not.toContain('no_autologin');
  });

  it('client demo fallback keeps open_demo, gains the neutral theme, and forces no login', () => {
    const widget = buildWidgetFallbackUrl('MT4', null, 'en');
    expect(widget.mode).toBe('demo');
    const parsed = new URL(widget.url);
    expect(parsed.searchParams.get('startup_mode')).toBe('open_demo');
    expect(parsed.searchParams.get('demo_all_servers')).toBe('1');
    expect(parsed.searchParams.get('theme')).toBe('neutral');
    expect(parsed.searchParams.get('theme-mode')).toBe('0');
    expect(parsed.searchParams.has('login')).toBe(false);
  });

  it('server partner widget matches the same pattern', async () => {
    const { buildWebTerminalWidget } = await import('../../server/metatrader/controlPlane');
    const widget = buildWebTerminalWidget('MT5', { serverName: 'Axi-UK55-Live', lang: 'en' });
    expect(widget.mode).toBe('partner');
    const parsed = new URL(widget.url);
    expect(parsed.hostname).toBe('metatraderweb.app');
    expect(parsed.searchParams.get('servers')).toBe('Axi-UK55-Live');
    expect(parsed.searchParams.get('trade_server')).toBe('Axi-UK55-Live');
    expect(parsed.searchParams.get('mode')).toBe('connect');
    expect(parsed.searchParams.get('theme')).toBe('neutral');
    expect(parsed.searchParams.get('theme-mode')).toBe('0');
    expect(parsed.searchParams.get('utm_source')).toBe('www.axitrades.com');
    expect(parsed.searchParams.has('login')).toBe(true);
    expect(widget.url).not.toContain('no_autologin');
  });

  it('server strips an embedded login value from broker-hosted custom URLs', async () => {
    const { buildWebTerminalWidget } = await import('../../server/metatrader/controlPlane');
    const widget = buildWebTerminalWidget('MT5', {
      explicitUrl: 'https://webterminal-uk55-live.mt5tradeserver.com/terminal?utm_source=www.axitrades.com&mode=connect&lang=en&theme-mode=0&theme=neutral&login=60499323',
      serverName: 'Axi-UK55-Live',
      lang: 'en',
    });
    const parsed = new URL(widget.url);
    expect(parsed.searchParams.get('login')).toBe('');
    expect(parsed.searchParams.get('mode')).toBe('connect');
    expect(parsed.searchParams.get('theme')).toBe('neutral');
    expect(widget.url).not.toContain('60499323');
  });
});
