import type { Express, Request } from 'express';
import { requireAuth } from '../adminAuth';
import { metaTraderProviders } from './providerRegistry';
import type { MetaTraderPlatform } from './types';

const PLATFORMS: readonly MetaTraderPlatform[] = ['MT4', 'MT5'];

/**
 * Validate a configured WebTerminal URL. Only absolute HTTPS URLs embedded
 * terminals are offered; anything else (http, javascript:, garbage) fails
 * closed to null so the UI shows setup guidance instead of a terminal.
 */
export function resolveTerminalUrl(raw: string | undefined | null): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Runtime terminal configuration from server env (`MT4_WEB_TERMINAL_URL` /
 * `MT5_WEB_TERMINAL_URL`). Preferring runtime config means ops can point the
 * in-site sessions at a broker terminal by setting env vars and restarting —
 * no frontend rebuild. The build-time `VITE_MT*_WEB_TERMINAL_URL` values
 * remain a fallback on the client.
 */
export function terminalConfigFromEnv(env: NodeJS.ProcessEnv = process.env): Record<MetaTraderPlatform, string | null> {
  return {
    MT4: resolveTerminalUrl(env.MT4_WEB_TERMINAL_URL),
    MT5: resolveTerminalUrl(env.MT5_WEB_TERMINAL_URL),
  };
}

/**
 * Broker server names users select inside the MT4/MT5 apps (e.g. the partner
 * broker's MT5 server). AxiTrades partners with an MT5 broker/white-label
 * provider and issues the MT5 login; the server name is public display
 * configuration, not a secret. `resolveServerName` itself fails closed to
 * null on unset/blank input; `terminalServerNamesFromEnv` layers this
 * deployment's partner-broker defaults underneath the env vars so a fresh
 * deploy serves the live locked terminals out of the box instead of
 * MetaQuotes' free demo widget. Precedence per platform: explicit
 * `MT*_SERVER_NAME`, then (MT4 only) the first entry of the operator-managed
 * `MT4_SERVER_NAMES` allow-list, then the deployment default. Setting the
 * env vars in Render always wins — the exact spelling from the broker
 * welcome email / client portal overrides the defaults, no code change.
 */
export function resolveServerName(raw: string | undefined | null): string | null {
  const value = String(raw || '').trim().slice(0, 80);
  return value || null;
}

/** Parse the operator-managed MT4 server allow-list from Render. */
export function mt4ServerNamesFromEnv(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = String(env.MT4_SERVER_NAMES || '');
  const names = raw.split(',').map((item) => resolveServerName(item)).filter((item): item is string => Boolean(item));
  return [...new Set(names)].slice(0, 100);
}

/** This deployment's partner-broker live servers (public config, not secrets). */
export const DEFAULT_TERMINAL_SERVER_NAMES: Record<MetaTraderPlatform, string> = {
  MT4: 'Axi-UK50-Live',
  MT5: 'Axi-UK55-Live',
};

export function terminalServerNamesFromEnv(env: NodeJS.ProcessEnv = process.env): Record<MetaTraderPlatform, string | null> {
  return {
    MT4: resolveServerName(env.MT4_SERVER_NAME) ?? mt4ServerNamesFromEnv(env)[0] ?? DEFAULT_TERMINAL_SERVER_NAMES.MT4,
    MT5: resolveServerName(env.MT5_SERVER_NAME) ?? DEFAULT_TERMINAL_SERVER_NAMES.MT5,
  };
}

/**
 * MetaQuotes' free hosted WebTerminal widget (metatraderweb.app). Embedding
 * it is supported by MetaQuotes for any website; credentials are entered
 * inside the widget and never reach AxiTrades. Three modes, in priority
 * order:
 *  - custom: an explicit MT4/MT5_WEB_TERMINAL_URL from ops wins unchanged.
 *  - partner: the configured partner-broker server is the only server the
 *    widget offers (`servers` + `trade_server`), so visitors sign in with
 *    their AxiTrades-issued login on the right server.
 *  - demo: nothing configured — the widget opens MetaQuotes' free demo
 *    registration against its demo servers. Practice only, and the panel
 *    labels it as such; it never pretends to be the visitor's real account.
 */
export type WebTerminalMode = 'custom' | 'partner' | 'demo';

const WEB_TERMINAL_WIDGET_BASE = 'https://metatraderweb.app/trade';

/** Languages the hosted WebTerminal ships in (MetaQuotes widget docs). */
const WEB_TERMINAL_LANGS = new Set([
  'ar', 'bg', 'zh', 'hr', 'cs', 'da', 'nl', 'en', 'et', 'fi', 'fr', 'de', 'el', 'he', 'hi', 'hu',
  'id', 'it', 'ja', 'ko', 'lv', 'lt', 'ms', 'mn', 'fa', 'pl', 'pt', 'ro', 'ru', 'sr', 'sk', 'sl',
  'es', 'sv', 'tg', 'th', 'zt', 'tr', 'uk', 'uz', 'vi',
]);

export function normalizeWidgetLang(raw: string | null | undefined): string {
  const value = String(raw || '').trim().toLowerCase();
  if (!value) return 'en';
  const [lang, region] = value.split(/[-_]/);
  if (lang === 'zh' && region && ['tw', 'hk', 'mo'].includes(region)) return 'zt';
  return WEB_TERMINAL_LANGS.has(lang) ? lang : 'en';
}

export function buildWebTerminalWidget(
  platform: MetaTraderPlatform,
  opts: { explicitUrl?: string | null; serverName?: string | null; lang?: string | null },
): { url: string; mode: WebTerminalMode } {
  const explicit = resolveTerminalUrl(opts.explicitUrl);
  if (explicit) {
    // Guardrail: MetaQuotes' generic public entry pages carry no server
    // restriction — with a live partner server configured they dump users
    // on the public terminal (demo registration, server picker) instead of
    // the broker's server. A generic entry URL (no `servers` restriction)
    // therefore loses to the locked partner widget below; a broker-hosted
    // URL on any other host still wins unchanged.
    const parsed = new URL(explicit);
    const isGenericEntry = (parsed.hostname === 'web.metatrader.app' || parsed.hostname === 'metatraderweb.app')
      && !parsed.searchParams.has('servers');
    if (!isGenericEntry || !resolveServerName(opts.serverName)) {
      // Broker-hosted terminal with a live partner server configured: apply
      // the same Axi connect/theme pattern and strip any embedded login
      // value (a copied URL must never pre-fill someone else's account).
      if (!isGenericEntry && resolveServerName(opts.serverName)) {
        const custom = new URL(explicit);
        if (!custom.searchParams.has('utm_source')) custom.searchParams.set('utm_source', 'www.axitrades.com');
        if (!custom.searchParams.has('mode')) custom.searchParams.set('mode', 'connect');
        if (!custom.searchParams.has('theme')) custom.searchParams.set('theme', 'neutral');
        if (!custom.searchParams.has('theme-mode')) custom.searchParams.set('theme-mode', '0');
        custom.searchParams.set('login', '');
        return { url: custom.toString(), mode: 'custom' };
      }
      return { url: explicit, mode: 'custom' };
    }
  }
  const params = new URLSearchParams({
    startup_version: platform === 'MT4' ? '4' : '5',
    lang: normalizeWidgetLang(opts.lang),
    save_password: 'off',
    utm_source: 'www.axitrades.com',
  });
  const serverName = resolveServerName(opts.serverName);
  if (serverName) {
    params.set('servers', serverName);
    params.set('trade_server', serverName);
    // Axi terminal pattern: land directly on the MetaQuotes connect/login
    // form in the neutral theme (mode=connect + theme=neutral + login),
    // with the partner server pre-locked — the same shape as the broker
    // terminal URL …/terminal?utm_source=www.axitrades.com&mode=connect&…
    // (`no_autologin` hid the dialog and left a signed-out empty shell.)
    // save_password=off still prevents any credential storage.
    params.set('mode', 'connect');
    params.set('theme-mode', '0');
    params.set('theme', 'neutral');
    params.set('login', '');
    return { url: `${WEB_TERMINAL_WIDGET_BASE}?${params.toString()}`, mode: 'partner' };
  }
  params.set('demo_all_servers', '1');
  params.set('startup_mode', 'open_demo');
  params.set('theme-mode', '0');
  params.set('theme', 'neutral');
  return { url: `${WEB_TERMINAL_WIDGET_BASE}?${params.toString()}`, mode: 'demo' };
}

export function terminalWidgetsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  lang?: string | null,
): Record<MetaTraderPlatform, { url: string; mode: WebTerminalMode }> {
  const explicit = terminalConfigFromEnv(env);
  const serverNames = terminalServerNamesFromEnv(env);
  return {
    MT4: buildWebTerminalWidget('MT4', { explicitUrl: explicit.MT4, serverName: serverNames.MT4, lang }),
    MT5: buildWebTerminalWidget('MT5', { explicitUrl: explicit.MT5, serverName: serverNames.MT5, lang }),
  };
}

/**
 * Read-only capability/status endpoint. Trading and account provisioning are
 * deliberately not exposed until an authorized provider adapter is installed.
 */
export function registerMetaTraderControlPlane(app: Express): void {
  // Public, cacheable terminal config for the in-site MT session panels. The
  // URLs are public broker terminal addresses (not secrets); credentials are
  // entered only inside the broker terminal itself.
  app.get('/api/metatrader/terminal-config', (req, res) => {
    const langParam = typeof req.query?.lang === 'string' ? req.query.lang : undefined;
    const lang = langParam || String(req.headers?.['accept-language'] || '').split(',')[0];
    const widgets = terminalWidgetsFromEnv(process.env, lang);
    const serverNames = terminalServerNamesFromEnv();
    const mt4AllowList = mt4ServerNamesFromEnv();
    return res.set('Cache-Control', 'public, max-age=60').set('Vary', 'Accept-Language').json({
      mt4: { webTerminalUrl: widgets.MT4.url, serverName: serverNames.MT4, serverNames: mt4AllowList.length > 0 ? mt4AllowList : (serverNames.MT4 ? [serverNames.MT4] : []), mode: widgets.MT4.mode },
      mt5: { webTerminalUrl: widgets.MT5.url, serverName: serverNames.MT5, mode: widgets.MT5.mode },
    });
  });

  app.get('/api/metatrader/status', requireAuth, async (req, res) => {
    const user = (req as Request & { user?: { uid?: string } }).user;
    if (!user?.uid) return res.status(401).json({ error: 'Authentication required' });

    const widgets = terminalWidgetsFromEnv();
    const platforms = await Promise.all(PLATFORMS.map(async (platform) => ({
      platform,
      webTerminalUrl: widgets[platform].url,
      webTerminalMode: widgets[platform].mode,
      ...(await metaTraderProviders.status(platform))
    })));

    return res.json({
      success: true,
      liveTradingEnabled: platforms.some((item) => item.connected && item.configured),
      platforms
    });
  });
}
