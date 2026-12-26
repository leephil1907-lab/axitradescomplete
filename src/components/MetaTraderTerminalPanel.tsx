import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Monitor, ShieldCheck, Smartphone, X } from 'lucide-react';

/**
 * In-site MetaTrader browser session.
 *
 * The broker-hosted WebTerminal mounts automatically inside this page (an
 * iframe) once the runtime config resolves ("Open … session" reopens it
 * after a manual Close), so the customer stays on AxiTrades and signs in with
 * their MT4/MT5 login and server *inside MetaTrader*. AxiTrades partners with
 * an MT5 broker/white-label provider and issues the MT5 login with the
 * AxiTrades account; AxiTrades never collects or stores MetaTrader passwords
 * — there is deliberately no credential form here.
 *
 * Widget modes (MetaQuotes' free hosted WebTerminal):
 * - An explicit operator URL (env/build-time) wins unchanged ("custom").
 * - A configured partner-broker server restricts the widget to that server
 *   ("partner") so the issued login signs in on the right server.
 * - Otherwise the panel embeds MetaQuotes' free demo widget ("demo") —
 *   clearly labelled practice trading, never presented as the real account.
 * - The page hero CTA dispatches an `axi:open-mt-session` window event so one
 *   click both scrolls to and opens this panel.
 * - If the broker blocks framing, the iframe stays blank; the "Open in new
 *   tab" escape hatch is always visible next to it.
 */
export function resolveWebTerminalUrl(raw: string | undefined | null): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Normalize a configured broker server name; blank fails closed to null. */
export function resolveServerName(raw: string | undefined | null): string | null {
  const value = String(raw || '').trim().slice(0, 80);
  return value || null;
}

export type WebTerminalMode = 'custom' | 'partner' | 'demo';

const WIDGET_BASE = 'https://metatraderweb.app/trade';
const WIDGET_LANGS = new Set([
  'ar', 'bg', 'zh', 'hr', 'cs', 'da', 'nl', 'en', 'et', 'fi', 'fr', 'de', 'el', 'he', 'hi', 'hu',
  'id', 'it', 'ja', 'ko', 'lv', 'lt', 'ms', 'mn', 'fa', 'pl', 'pt', 'ro', 'ru', 'sr', 'sk', 'sl',
  'es', 'sv', 'tg', 'th', 'zt', 'tr', 'uk', 'uz', 'vi',
]);

export function normalizeWidgetLang(raw: string | null | undefined): string {
  const value = String(raw || '').trim().toLowerCase();
  if (!value) return 'en';
  const [lang, region] = value.split(/[-_]/);
  if (lang === 'zh' && region && ['tw', 'hk', 'mo'].includes(region)) return 'zt';
  return WIDGET_LANGS.has(lang) ? lang : 'en';
}

/**
 * Client-side widget builder mirroring the server: partner mode when a
 * server name is known, otherwise MetaQuotes' free demo widget. Used when
 * the runtime config endpoint is unreachable or predates widget modes.
 */
export function buildWidgetFallbackUrl(
  platform: 'MT4' | 'MT5',
  serverName: string | null,
  lang?: string | null,
): { url: string; mode: 'partner' | 'demo' } {
  const params = new URLSearchParams({
    startup_version: platform === 'MT4' ? '4' : '5',
    lang: normalizeWidgetLang(lang ?? (typeof navigator !== 'undefined' ? navigator.language : 'en')),
    save_password: 'off',
    utm_source: 'www.axitrades.com',
  });
  if (serverName) {
    params.set('servers', serverName);
    params.set('trade_server', serverName);
    // Axi terminal pattern: mode=connect + theme=neutral + login lands
    // users on the MetaQuotes connect form (server pre-locked) instead of
    // a signed-out empty shell. save_password=off still prevents
    // credential storage.
    params.set('mode', 'connect');
    params.set('theme-mode', '0');
    params.set('theme', 'neutral');
    params.set('login', '');
    return { url: `${WIDGET_BASE}?${params.toString()}`, mode: 'partner' };
  }
  params.set('demo_all_servers', '1');
  params.set('startup_mode', 'open_demo');
  params.set('theme-mode', '0');
  params.set('theme', 'neutral');
  return { url: `${WIDGET_BASE}?${params.toString()}`, mode: 'demo' };
}

/**
 * Runtime broker server name for a platform (from
 * `GET /api/metatrader/terminal-config`, fed by `MT4_SERVER_NAME` /
 * `MT5_SERVER_NAME`), falling back to the build-time prop. Null when the
 * partner server has not been configured yet.
 */
export function useMetaTraderServerName(platform: 'MT4' | 'MT5', buildTimeServerName?: string | null): string | null {
  const [serverName, setServerName] = useState<string | null>(() => resolveServerName(buildTimeServerName));
  useEffect(() => {
    let cancelled = false;
    if (typeof fetch !== 'function') return;
    fetch('/api/metatrader/terminal-config', { credentials: 'include' })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const candidate = platform === 'MT4' ? data?.mt4?.serverName : data?.mt5?.serverName;
        const resolved = resolveServerName(typeof candidate === 'string' ? candidate : null);
        if (resolved) setServerName(resolved);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [platform]);
  return serverName;
}

const APP_LINKS: Record<'MT4' | 'MT5', Array<{ label: string; href: string; icon: typeof Monitor }>> = {
  MT4: [
    { label: 'Download MT4 for desktop', href: 'https://www.metatrader4.com/en/download', icon: Monitor },
    { label: 'MT4 for Android', href: 'https://play.google.com/store/apps/details?id=net.metaquotes.metatrader4', icon: Smartphone },
    { label: 'MT4 for iPhone / iPad', href: 'https://apps.apple.com/app/metatrader-4/id496212596', icon: Smartphone },
  ],
  MT5: [
    { label: 'Download MT5 for desktop', href: 'https://www.metatrader5.com/en/download', icon: Monitor },
    { label: 'MT5 for Android', href: 'https://play.google.com/store/apps/details?id=net.metaquotes.metatrader5', icon: Smartphone },
    { label: 'MT5 for iPhone / iPad', href: 'https://apps.apple.com/app/metatrader-5/id413251709', icon: Smartphone },
  ],
};

interface MetaTraderTerminalPanelProps {
  platform: 'MT4' | 'MT5';
  /** Broker's official HTTPS WebTerminal URL, or null when not configured. */
  terminalUrl: string | null;
  /** Build-time broker server name fallback (`VITE_MT*_SERVER_NAME`). */
  serverName?: string | null;
  selectedServerName?: string | null;
  /**
   * Reports the resolved widget mode ('demo' | 'partner' | 'custom') so the
   * surrounding page copy can match reality — session pages must not promise
   * issued-login sign-in while the embedded terminal is only the free demo.
   */
  onModeChange?: (mode: WebTerminalMode) => void;
}

export default function MetaTraderTerminalPanel({ platform, terminalUrl, serverName, selectedServerName, onModeChange }: MetaTraderTerminalPanelProps) {
  const [open, setOpen] = useState(false);
  // Runtime server config wins over the build-time prop: ops can point the
  // session at a broker terminal via MT4/MT5_WEB_TERMINAL_URL env vars
  // without rebuilding the frontend. Undefined = not fetched yet.
  const [runtimeUrl, setRuntimeUrl] = useState<string | null | undefined>(undefined);
  const [runtimeServerName, setRuntimeServerName] = useState<string | null | undefined>(undefined);
  const [runtimeMode, setRuntimeMode] = useState<WebTerminalMode | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const loadConfig = useCallback(async () => {
    if (typeof fetch !== 'function') return;
    try {
      const lang = typeof navigator !== 'undefined' ? navigator.language : 'en';
      const response = await fetch(`/api/metatrader/terminal-config?lang=${encodeURIComponent(lang)}`, { credentials: 'include' });
      const data = response.ok ? await response.json() : null;
      if (!aliveRef.current) return;
      const entry = platform === 'MT4' ? data?.mt4 : data?.mt5;
      const resolvedServer = resolveServerName(typeof entry?.serverName === 'string' ? entry.serverName : null);
      if (resolvedServer) setRuntimeServerName(resolvedServer);
      const resolved = resolveWebTerminalUrl(typeof entry?.webTerminalUrl === 'string' ? entry.webTerminalUrl : null);
      if (resolved) setRuntimeUrl(resolved);
      const mode = entry?.mode;
      if (mode === 'custom' || mode === 'partner' || mode === 'demo') setRuntimeMode(mode);
    } catch {
      // Offline or endpoint unavailable: fall back to the build-time URL prop.
    }
  }, [platform]);

  useEffect(() => { void loadConfig(); }, [loadConfig]);

  useEffect(() => {
    const handler = (event: Event) => {
      if ((event as CustomEvent<string>).detail === platform) setOpen(true);
    };
    window.addEventListener('axi:open-mt-session', handler);
    return () => window.removeEventListener('axi:open-mt-session', handler);
  }, [platform]);

  const effectiveServerName = resolveServerName(selectedServerName) ?? runtimeServerName ?? resolveServerName(serverName);
  // Mode resolution: an explicit operator URL (runtime or build-time) wins;
  // a known partner server builds the restricted partner widget (also when
  // the endpoint only offered the demo widget because the server name is a
  // build-time prop here); otherwise the free demo widget is embedded.
  const propUrl = resolveWebTerminalUrl(terminalUrl);
  const effective: { url: string; mode: WebTerminalMode } = (() => {
    // The server's mode + URL win when it provided both (it already encodes
    // the partner server and negotiated language).
    if (selectedServerName) return buildWidgetFallbackUrl(platform, resolveServerName(selectedServerName));
    if (runtimeUrl && runtimeMode) return { url: runtimeUrl, mode: runtimeMode };
    if (effectiveServerName) return buildWidgetFallbackUrl(platform, effectiveServerName);
    if (runtimeUrl) return { url: runtimeUrl, mode: 'custom' };
    if (propUrl) return { url: propUrl, mode: 'custom' };
    return buildWidgetFallbackUrl(platform, null);
  })();
  const effectiveUrl = effective.url;
  const isDemoMode = effective.mode === 'demo';

  const onModeChangeRef = useRef(onModeChange);
  onModeChangeRef.current = onModeChange;
  useEffect(() => {
    onModeChangeRef.current?.(effective.mode);
  }, [effective.mode]);

  // Auto-open once the runtime terminal config resolves: the session page
  // IS the terminal, so it should be right there (like the MT WebTerminal
  // in the broker's own screenshots) instead of hidden behind a click.
  // A manual Close is respected — this never force-reopens.
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (runtimeMode !== null && !autoOpenedRef.current) {
      autoOpenedRef.current = true;
      setOpen(true);
    }
  }, [runtimeMode]);
  const sessionId = `${platform.toLowerCase()}-terminal-session`;
  const serverClause = effectiveServerName
    ? <> and server <strong>“{effectiveServerName}”</strong></>
    : <> and the server shown with your account credentials</>;

  return (
    <section id={sessionId} aria-label={`${platform} browser session`} className="fade-in mb-8 scroll-mt-24 rounded-3xl border border-[#ECE9E1] bg-gradient-to-br from-white to-[#FAF6EE] p-5 shadow-[0_10px_40px_rgba(19,19,22,0.06)] sm:p-6">
      {!open ? (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-slate-900">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E4002E] text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)]"><Globe className="h-5 w-5" /></span>
              <h3 className="font-black">Open {platform} here, in your browser</h3>
            </div>
            {isDemoMode ? (
              <p className="mt-2 text-sm leading-6 text-slate-600">
                No download and no new website: a free MetaQuotes practice terminal opens right on this page.
                Open a demo account inside it and try charts and trading instantly — practice only, it is not
                your AxiTrades account. Your real {platform} login (issued with your AxiTrades account{serverClause})
                trades in the official app.
              </p>
            ) : (
              <p className="mt-2 text-sm leading-6 text-slate-600">
                No download and no new website: your {platform} session opens on this page.
                You will sign in with the {platform} login issued with your AxiTrades account{serverClause},
                inside the broker-hosted MetaTrader terminal. No live login yet? It is issued by our
                partner broker when your account is activated.
              </p>
            )}
            <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              AxiTrades never receives or stores your MetaTrader password. Credentials are entered
              only inside MetaTrader itself.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-expanded={open}
            className="inline-flex items-center gap-2 rounded-xl bg-[#E4002E] px-5 py-3 text-sm font-bold text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#B51632] focus:outline-none focus:ring-2 focus:ring-[#E4002E]/40"
          >
            <Globe className="h-4 w-4" /> Open {platform} session
          </button>
        </div>
      ) : (
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-slate-900">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E4002E] text-white shadow-[0_8px_20px_rgba(228,0,46,0.25)]"><Globe className="h-5 w-5" /></span>
              <h3 className="font-black">{platform} session</h3>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide ${effective.mode === 'demo' ? 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200' : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'}`}>
                {effective.mode === 'demo' ? 'Free browser demo' : effective.mode === 'partner' ? 'Partner-broker terminal' : platform === 'MT5' ? 'Partner-broker terminal' : 'Broker-hosted terminal'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {effectiveUrl && (
                <a
                  href={effectiveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#ECE9E1] bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#E4002E]/40 hover:text-[#B51632] hover:shadow"
                >
                  Open in new tab <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#131316] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" /> Close session
              </button>
            </div>
          </div>

          {effectiveUrl ? (
            <>
              {effective.mode === 'demo' ? (
                <p className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    You are in a <strong>free demo terminal</strong> on MetaQuotes demo servers — practice trading only,
                    not connected to your AxiTrades account. Your real {platform} login
                    {serverClause} trades in the official {platform} app (download links below).
                  </span>
                </p>
              ) : (
                <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <p className="flex items-start gap-2 text-xs leading-5 text-emerald-900">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      <strong>Sign in inside the terminal below</strong> — it opens signed out (Market
                      Watch stays empty) until you log in with your broker-issued {platform} credentials:
                    </span>
                  </p>
                  <ol className="mt-2 list-decimal space-y-1 pl-9 text-xs leading-5 text-slate-700">
                    <li>If no login box is showing, open <strong>File → Login to Trade Account</strong> at the top-left inside the terminal.</li>
                    <li>Enter your {platform} <strong>login number</strong> and <strong>trading password</strong>{serverClause}.</li>
                    <li>Once signed in, live symbols fill Market Watch and charts load. No login yet? Your live login is issued by our partner broker when your AxiTrades account is activated — this terminal does not open demo accounts on the live server.</li>
                  </ol>
                  <p className="mt-2 text-xs leading-5 text-slate-500">
                    On a phone this browser terminal is cramped — the official {platform} app (links below) is
                    much easier, or use “Open in new tab”. If the terminal area stays blank, use “Open in new
                    tab” instead.
                  </p>
                </div>
              )}
              <div className="fade-in overflow-hidden rounded-2xl border border-[#ECE9E1] shadow-inner">
                <iframe
                title={`${platform} WebTerminal`}
                src={effectiveUrl}
                className="h-[82vh] min-h-[480px] w-full bg-[#FAF6EE]"
                loading="lazy"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"
                  allow="clipboard-read clipboard-write; fullscreen"
                />
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-500">Prefer the official app?</span>
                {APP_LINKS[platform].map(({ label, href, icon: Icon }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#ECE9E1] bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#E4002E]/40 hover:text-[#B51632] hover:shadow"
                  >
                    <Icon size={15} aria-hidden="true" /> {label}
                  </a>
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-[#ECE9E1] bg-[#FAF6EE] p-5">
              <p className="text-sm leading-6 text-slate-600">
                The browser terminal could not be loaded right now. Download the official {platform} app below
                and sign in there with your {platform} login{serverClause}.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {APP_LINKS[platform].map(({ label, href, icon: Icon }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#ECE9E1] bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#E4002E]/40 hover:text-[#B51632] hover:shadow"
                  >
                    <Icon size={15} aria-hidden="true" /> {label}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
