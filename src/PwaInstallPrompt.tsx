import { useEffect, useState, type CSSProperties } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

/*
 * One-time install prompt per browser session:
 * - Accepted (or already installed) -> never shown again (localStorage flag).
 * - Dismissed via the ×, the browser prompt, or the iOS help sheet -> hidden
 *   for the rest of this browser session (sessionStorage flag, which the
 *   browser clears when the session ends), then offered again next session.
 * The pill sits bottom-left so it never covers the support chat button.
 */
const DISMISSED_KEY = 'axi-pwa-install-dismissed-session';
const INSTALLED_KEY = 'axi-pwa-installed';

function storageGet(storage: Storage | undefined, key: string): string | null {
  try { return storage?.getItem(key) ?? null; } catch { return null; }
}
function storageSet(storage: Storage | undefined, key: string, value: string) {
  try { storage?.setItem(key, value); } catch { /* private mode — prompt just reappears next load */ }
}

export default function PwaInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone || storageGet(window.localStorage, INSTALLED_KEY) === '1') {
      setInstalled(true);
      return undefined;
    }
    if (storageGet(window.sessionStorage, DISMISSED_KEY) === '1') {
      setDismissed(true);
    }

    const platform = navigator.userAgent || '';
    setIos(/iPad|iPhone|iPod/.test(platform) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    const onBeforeInstall = (event: Event) => {
      // Always suppress the browser's own mini-infobar; we render our pill.
      event.preventDefault();
      if (storageGet(window.sessionStorage, DISMISSED_KEY) !== '1') {
        setPromptEvent(event as InstallPromptEvent);
      }
    };
    const onInstalled = () => {
      storageSet(window.localStorage, INSTALLED_KEY, '1');
      setInstalled(true);
      setPromptEvent(null);
      setHelpOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const dismiss = () => {
    storageSet(window.sessionStorage, DISMISSED_KEY, '1');
    setDismissed(true);
    setPromptEvent(null);
    setHelpOpen(false);
  };

  const install = async () => {
    if (ios) {
      setHelpOpen(true);
      return;
    }
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      storageSet(window.localStorage, INSTALLED_KEY, '1');
      setInstalled(true);
    } else {
      // Declined in the browser prompt: don't nag again this session.
      storageSet(window.sessionStorage, DISMISSED_KEY, '1');
      setDismissed(true);
    }
    setPromptEvent(null);
  };

  if (installed || dismissed || (!ios && !promptEvent)) return null;

  const pillStyle: CSSProperties = {
    border: 0, borderRadius: 999, padding: '12px 17px',
    background: '#C8102E', color: '#fff', fontSize: 13, fontWeight: 700,
    boxShadow: '0 8px 28px rgba(0,0,0,.22)', cursor: 'pointer'
  };
  const dismissStyle: CSSProperties = {
    display: 'grid', placeItems: 'center', width: 30, height: 30, borderRadius: 999,
    border: '1px solid rgba(255,255,255,.7)', background: 'rgba(255,255,255,.92)', color: '#171717',
    fontSize: 15, lineHeight: 1, fontWeight: 700,
    boxShadow: '0 8px 28px rgba(0,0,0,.22)', cursor: 'pointer'
  };

  return (
    <>
      <div style={{
        position: 'fixed', left: 18, bottom: 'calc(18px + env(safe-area-inset-bottom))',
        zIndex: 1000, display: 'flex', alignItems: 'center', gap: 8
      }}>
        <button type="button" style={pillStyle} onClick={install} aria-label="Install AxiTrades app">
          Install AxiTrades
        </button>
        <button type="button" style={dismissStyle} onClick={dismiss} aria-label="Dismiss install prompt" title="Not now">
          ×
        </button>
      </div>
      {helpOpen && (
        <div role="dialog" aria-modal="true" aria-labelledby="axi-install-title"
          style={{ position: 'fixed', inset: 0, zIndex: 1100, display: 'grid', placeItems: 'end center',
            padding: 18, paddingBottom: 'calc(18px + env(safe-area-inset-bottom))',
            background: 'rgba(0,0,0,.48)' }}>
          <section style={{ width: 'min(100%, 420px)', borderRadius: 20, background: '#fff',
            color: '#171717', padding: 24, boxShadow: '0 18px 60px rgba(0,0,0,.25)' }}>
            <h2 id="axi-install-title" style={{ margin: '0 0 10px', fontSize: 20, fontWeight: 750 }}>
              Install AxiTrades
            </h2>
            <p style={{ margin: '0 0 18px', color: '#555', lineHeight: 1.55, fontSize: 14 }}>
              In Safari, tap the Share button, choose “Add to Home Screen”, then tap “Add”.
            </p>
            <button type="button" onClick={dismiss}
              style={{ border: 0, borderRadius: 999, padding: '11px 18px',
                background: '#C8102E', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
              Not now
            </button>
          </section>
        </div>
      )}
    </>
  );
}
