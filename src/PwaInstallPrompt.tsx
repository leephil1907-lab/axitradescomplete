import { useEffect, useState, type CSSProperties } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export default function PwaInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (standalone) {
      setInstalled(true);
      return;
    }

    const platform = navigator.userAgent || '';
    setIos(/iPad|iPhone|iPod/.test(platform) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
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

  const install = async () => {
    if (ios) {
      setHelpOpen(true);
      return;
    }
    if (!promptEvent) return;
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') setInstalled(true);
    setPromptEvent(null);
  };

  if (installed || (!ios && !promptEvent)) return null;

  const buttonStyle: CSSProperties = {
    position: 'fixed', right: 18, bottom: 'calc(18px + env(safe-area-inset-bottom))',
    zIndex: 1000, border: 0, borderRadius: 999, padding: '12px 17px',
    background: '#C8102E', color: '#fff', fontSize: 13, fontWeight: 700,
    boxShadow: '0 8px 28px rgba(0,0,0,.22)', cursor: 'pointer'
  };

  return (
    <>
      <button type="button" style={buttonStyle} onClick={install} aria-label="Install AxiTrades app">
        Install AxiTrades
      </button>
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
            <button type="button" onClick={() => setHelpOpen(false)}
              style={{ border: 0, borderRadius: 999, padding: '11px 18px',
                background: '#C8102E', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
              Close
            </button>
          </section>
        </div>
      )}
    </>
  );
}
