import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe, Monitor, RefreshCw, ShieldCheck, Smartphone, X } from 'lucide-react';

/**
 * In-site MetaTrader browser session.
 *
 * Clicking "Open … session" mounts the broker-hosted WebTerminal inside this
 * page (an iframe), so the customer stays on AxiTrades and signs in with
 * their MT4/MT5 login and server *inside MetaTrader*. AxiTrades partners with
 * an MT5 broker/white-label provider and issues the MT5 login with the
 * AxiTrades account; AxiTrades never collects or stores MetaTrader passwords
 * — there is deliberately no credential form here.
 *
 * Fail-closed behaviour:
 * - No broker terminal URL configured (or a non-HTTPS one) → the panel opens
 *   with guidance and official MetaTrader app downloads instead of embedding
 *   anything. It is deliberately styled as information, not an error.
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
}

export default function MetaTraderTerminalPanel({ platform, terminalUrl, serverName }: MetaTraderTerminalPanelProps) {
  const [open, setOpen] = useState(false);
  // Runtime server config wins over the build-time prop: ops can point the
  // session at a broker terminal via MT4/MT5_WEB_TERMINAL_URL env vars
  // without rebuilding the frontend. Undefined = not fetched yet.
  const [runtimeUrl, setRuntimeUrl] = useState<string | null | undefined>(undefined);
  const [runtimeServerName, setRuntimeServerName] = useState<string | null | undefined>(undefined);
  const [configChecked, setConfigChecked] = useState(false);
  const [checking, setChecking] = useState(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const loadConfig = useCallback(async () => {
    if (typeof fetch !== 'function') { setConfigChecked(true); return; }
    setChecking(true);
    try {
      const response = await fetch('/api/metatrader/terminal-config', { credentials: 'include' });
      const data = response.ok ? await response.json() : null;
      if (!aliveRef.current) return;
      const entry = platform === 'MT4' ? data?.mt4 : data?.mt5;
      const resolvedServer = resolveServerName(typeof entry?.serverName === 'string' ? entry.serverName : null);
      if (resolvedServer) setRuntimeServerName(resolvedServer);
      const resolved = resolveWebTerminalUrl(typeof entry?.webTerminalUrl === 'string' ? entry.webTerminalUrl : null);
      if (resolved) setRuntimeUrl(resolved);
    } catch {
      // Offline or endpoint unavailable: fall back to the build-time URL prop.
    } finally {
      if (aliveRef.current) { setChecking(false); setConfigChecked(true); }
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

  const effectiveUrl = runtimeUrl ?? terminalUrl;
  const effectiveServerName = runtimeServerName ?? resolveServerName(serverName);
  const sessionId = `${platform.toLowerCase()}-terminal-session`;
  const retry = () => { setConfigChecked(false); void loadConfig(); };
  const serverClause = effectiveServerName
    ? <> and server <strong>“{effectiveServerName}”</strong></>
    : <> and the server shown with your account credentials</>;

  return (
    <section id={sessionId} aria-label={`${platform} browser session`} className="mb-8 scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      {!open ? (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-slate-900">
              <Globe className="h-5 w-5 text-[#E3000F]" />
              <h3 className="font-black">Open {platform} here, in your browser</h3>
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              No download and no new website: your {platform} session opens on this page.
              You will sign in with the {platform} login issued with your AxiTrades account{serverClause},
              inside the broker-hosted MetaTrader terminal.
            </p>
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
            className="inline-flex items-center gap-2 rounded-lg bg-[#E3000F] px-5 py-3 text-sm font-bold text-white hover:bg-red-700"
          >
            <Globe className="h-4 w-4" /> Open {platform} session
          </button>
        </div>
      ) : (
        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-slate-900">
              <Globe className="h-5 w-5 text-[#E3000F]" />
              <h3 className="font-black">{platform} session</h3>
              {effectiveUrl && (
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  {platform === 'MT5' ? 'Partner-broker terminal' : 'Broker-hosted terminal'}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {effectiveUrl && (
                <a
                  href={effectiveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  Open in new tab <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={retry}
                disabled={checking}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                <RefreshCw size={15} className={checking ? 'animate-spin' : ''} aria-hidden="true" /> Check again
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700"
              >
                <X className="h-3.5 w-3.5" /> Close session
              </button>
            </div>
          </div>

          {effectiveUrl ? (
            <>
              <p className="mb-3 flex items-start gap-2 text-xs leading-5 text-slate-500">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Sign in inside the terminal below with your {platform} login
                  {serverClause} and trading password. If this area stays blank, your broker may block
                  the terminal from being embedded — use “Open in new tab” instead. Closing this panel
                  ends the embedded view; it does not log you out of the broker terminal itself.
                </span>
              </p>
              <iframe
                title={`${platform} WebTerminal`}
                src={effectiveUrl}
                className="h-[72vh] min-h-[480px] w-full rounded-xl border border-slate-200 bg-white"
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"
                allow="clipboard-read clipboard-write; fullscreen"
              />
            </>
          ) : !configChecked ? (
            <p className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
              <RefreshCw size={16} className="animate-spin" aria-hidden="true" /> Checking {platform} terminal availability…
            </p>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
              <div className="flex items-center gap-2 text-slate-900">
                <Globe className="h-5 w-5 text-[#E3000F]" aria-hidden="true" />
                <h4 className="font-black">{platform} WebTrader is being enabled</h4>
              </div>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                {platform === 'MT5' ? (
                  <>
                    AxiTrades issues your MT5 login through our partner MT5 broker. Browser access opens here
                    once it is enabled — meanwhile, sign in to the official MT5 app with that login{serverClause}.
                    Use “Check again” any time to see if browser access is ready yet.
                  </>
                ) : (
                  <>
                    Your {platform} WebTerminal will open right here in your browser once it is enabled. You can
                    start trading right away with the official MetaTrader app — sign in there with your {platform} login,
                    {serverClause} and trading password. Use “Check again” any time to see if browser access is ready yet.
                  </>
                )}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {APP_LINKS[platform].map(({ label, href, icon: Icon }) => (
                  <a
                    key={label}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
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
