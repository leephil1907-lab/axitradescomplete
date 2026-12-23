import { useEffect, useState } from 'react';
import { ExternalLink, Globe, ShieldCheck, X } from 'lucide-react';

/**
 * In-site MetaTrader browser session.
 *
 * Clicking "Open … session" mounts the broker-hosted WebTerminal inside this
 * page (an iframe), so the customer stays on AxiTrades and signs in with their
 * MT4/MT5 account number, server and trading password *inside MetaTrader*.
 * AxiTrades never collects or stores MetaTrader credentials — there is
 * deliberately no credential form here.
 *
 * Fail-closed behaviour:
 * - No broker terminal URL configured (or a non-HTTPS one) → the panel opens
 *   with setup guidance instead of embedding anything.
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

interface MetaTraderTerminalPanelProps {
  platform: 'MT4' | 'MT5';
  /** Broker's official HTTPS WebTerminal URL, or null when not configured. */
  terminalUrl: string | null;
}

export default function MetaTraderTerminalPanel({ platform, terminalUrl }: MetaTraderTerminalPanelProps) {
  const [open, setOpen] = useState(false);
  // Runtime server config wins over the build-time prop: ops can point the
  // session at a broker terminal via MT4/MT5_WEB_TERMINAL_URL env vars
  // without rebuilding the frontend. Undefined = not fetched yet.
  const [runtimeUrl, setRuntimeUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    if (typeof fetch !== 'function') return;
    fetch('/api/metatrader/terminal-config', { credentials: 'include' })
      .then(async (response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const candidate = platform === 'MT4' ? data?.mt4?.webTerminalUrl : data?.mt5?.webTerminalUrl;
        const resolved = resolveWebTerminalUrl(typeof candidate === 'string' ? candidate : null);
        if (resolved) setRuntimeUrl(resolved);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [platform]);
  const effectiveUrl = runtimeUrl ?? terminalUrl;
  const sessionId = `${platform.toLowerCase()}-terminal-session`;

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
              You will sign in with your MT account number, trading server and trading password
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
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                Broker-hosted terminal
              </span>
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
                  Sign in with your own {platform} account number, server and trading password inside the
                  terminal below. If this area stays blank, your broker may block the terminal from being
                  embedded — use “Open in new tab” instead. Closing this panel ends the embedded view;
                  it does not log you out of the broker terminal itself.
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
          ) : (
            <div className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-900">
              <p className="font-bold">Browser terminal setup is pending for {platform}.</p>
              <p className="mt-1">
                AxiTrades will open the session here once the supported broker supplies its official
                HTTPS WebTerminal address. Until then, do not enter account details into any unverified
                website — use the official MetaTrader app below and sign in with your existing broker
                account there.
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
