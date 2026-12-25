import { ArrowRight, ArrowUpRight, Check, Download, Monitor, Smartphone, Globe2, BarChart3, ShieldCheck } from 'lucide-react';
import PageHero from '../PageHero';
import { PLATFORM_CONTENT, DEMO_HIGHLIGHTS, DEMO_STEPS } from '../../../data/sectionContent';
import { PLATFORM_PAGES, type PlatformSlug } from '../../../config/sectionRoutes';
import { TRADING_PLATFORMS } from '../../../config/tradingPlatforms';
import platformArt from '../../../assets/axi-official/axi_desktop_hero.jpg';
import mobileArt from '../../../assets/axi-official/axi_mobile_trading_app.jpg';

const DEVICE_ICONS = [Monitor, Globe2, Smartphone];

const PLATFORM_LOGOS: Record<PlatformSlug, string | undefined> = {
  'metatrader-4': TRADING_PLATFORMS.mt4.logoUrl,
  'metatrader-5': TRADING_PLATFORMS.mt5.logoUrl,
  webtrader: TRADING_PLATFORMS.webTrader.logoUrl,
  mobile: undefined,
};

const PLATFORM_IMAGES: Record<PlatformSlug, string> = {
  'metatrader-4': platformArt,
  'metatrader-5': platformArt,
  webtrader: platformArt,
  mobile: mobileArt,
};

export default function PlatformPage({
  slug,
  setView,
  openSignUp,
  signedIn,
  navigate,
}: {
  slug: PlatformSlug;
  setView: (view: string) => void;
  openSignUp: () => void;
  signedIn: boolean;
  navigate: (path: string) => void;
}) {
  const content = PLATFORM_CONTENT[slug];
  const page = PLATFORM_PAGES[slug];
  const logo = PLATFORM_LOGOS[slug];
  const others = (Object.keys(PLATFORM_PAGES) as PlatformSlug[]).filter(s => s !== slug);

  const go = (path: string) => (event: React.MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(path);
  };

  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label={`Trading platforms / ${page.short}`}
        title={content.heading}
        description={content.lede}
        image={PLATFORM_IMAGES[slug]}
      >
        {!signedIn && (
          <button type="button" className="home-button home-button-primary" onClick={openSignUp}>
            Open an account <ArrowRight size={17} aria-hidden="true" />
          </button>
        )}
        {slug === 'mobile' ? (
          <button type="button" className="home-button reference-outline" onClick={() => setView('trading')}>
            Open the web terminal
          </button>
        ) : (
          <button type="button" className="home-button reference-outline" onClick={() => setView(content.ctaView)}>
            {content.cta}
          </button>
        )}
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>OVERVIEW</p>
        <h2 className="home-heading">Why trade on {content.heading}</h2>
        <div className="section-feature-grid">
          {content.features.map(f => (
            <article key={f.title} className="section-feature-card reference-cut">
              <Check size={18} aria-hidden="true" />
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-shell reference-band">
        <div className="section-split">
          <div>
            <p className="home-kicker"><span aria-hidden="true">/// </span>AT A GLANCE</p>
            <h2 className="home-heading">{page.name} at a glance</h2>
            <div className="section-spec-list">
              {content.specs.map(s => (
                <div key={s.label} className="section-spec-row">
                  <span>{s.label}</span>
                  <strong>{s.value}</strong>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="home-kicker"><span aria-hidden="true">/// </span>EVERY DEVICE</p>
            <h2 className="home-heading">Trade from anywhere</h2>
            <ul className="section-device-list">
              {content.devices.map((d, i) => {
                const Icon = DEVICE_ICONS[i % DEVICE_ICONS.length];
                return (
                  <li key={d} className="reference-cut">
                    <Icon size={20} aria-hidden="true" />
                    <span>{d}</span>
                  </li>
                );
              })}
            </ul>
            <p className="section-note">
              <ShieldCheck size={14} aria-hidden="true" />
              One account works across every platform. Positions and watchlists follow you when you sign in on another device.
            </p>
          </div>
        </div>
      </section>

      {logo && (
        <section className="home-shell reference-band section-logo-band">
          <div className="section-logo-cell reference-cut">
            <img src={logo} alt={`${page.name} logo`} loading="lazy" />
          </div>
          <div>
            <p className="home-kicker"><span aria-hidden="true">/// </span>GET STARTED</p>
            <h2 className="home-heading">Open a {page.short} account</h2>
            <p className="reference-lede">
              A single Axi account unlocks {page.name} alongside the other platforms. No minimum deposit.
            </p>
            <div className="reference-actions">
              {!signedIn && (
                <button type="button" className="home-button home-button-primary" onClick={openSignUp}>
                  Open an account <ArrowRight size={17} aria-hidden="true" />
                </button>
              )}
              <button type="button" className="home-button reference-outline" onClick={() => setView('markets')}>
                View markets
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>OTHER PLATFORMS</p>
        <h2 className="home-heading">Explore the other platforms</h2>
        <div className="section-link-grid">
          {others.map(s => (
            <a
              key={s}
              className="section-link-tile reference-cut"
              data-spa="true"
              href={PLATFORM_PAGES[s].path}
              onClick={go(PLATFORM_PAGES[s].path)}
            >
              <span className="section-link-tile-title">{PLATFORM_PAGES[s].name}</span>
              <span className="section-link-tile-sub">{PLATFORM_CONTENT[s].badge}</span>
              <ArrowUpRight size={18} aria-hidden="true" className="section-link-tile-arrow" />
            </a>
          ))}
          <a className="section-link-tile reference-cut" data-spa="true" href="/platforms" onClick={go('/platforms')}>
            <span className="section-link-tile-title">All platforms</span>
            <span className="section-link-tile-sub">Compare</span>
            <ArrowUpRight size={18} aria-hidden="true" className="section-link-tile-arrow" />
          </a>
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Demo account
 * ------------------------------------------------------------------ */
export function DemoAccountPage({
  setView,
  openSignUp,
  signedIn,
}: {
  setView: (view: string) => void;
  openSignUp: () => void;
  signedIn: boolean;
}) {
  return (
    <div className="site-editorial-page section-page">
      <PageHero
        label="Demo account"
        title="Try the platform with a demo account"
        description="Practise on the full trading terminal with live prices and no risk. Switch to a live account whenever you are ready."
        image={platformArt}
      >
        <button
          type="button"
          className="home-button home-button-primary"
          onClick={() => {
            // Land in the terminal on the Demo account, not the live one.
            try { localStorage.setItem('axi_terminal_mode', 'demo'); } catch { /* ignore */ }
            setView('dashboard');
          }}
        >
          Open the demo terminal <ArrowRight size={17} aria-hidden="true" />
        </button>
        {!signedIn && (
          <button type="button" className="home-button reference-outline" onClick={openSignUp}>
            Open an account
          </button>
        )}
      </PageHero>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>WHAT YOU GET</p>
        <h2 className="home-heading">A demo that behaves like the real thing</h2>
        <div className="section-feature-grid section-feature-grid-2">
          {DEMO_HIGHLIGHTS.map(h => (
            <article key={h.title} className="section-feature-card reference-cut">
              <BarChart3 size={18} aria-hidden="true" />
              <h3>{h.title}</h3>
              <p>{h.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-shell reference-band">
        <p className="home-kicker"><span aria-hidden="true">/// </span>HOW IT WORKS</p>
        <h2 className="home-heading">Three steps to your first demo trade</h2>
        <div className="section-step-grid">
          {DEMO_STEPS.map(s => (
            <article key={s.step} className="section-step-card reference-cut">
              <span className="section-step-num">{s.step}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </article>
          ))}
        </div>
        <p className="section-note">
          <ShieldCheck size={14} aria-hidden="true" />
          Demo trading uses live prices but no real money. Simulated results do not guarantee future live performance.
        </p>
      </section>

      <section className="home-shell reference-band">
        <div className="section-cta-band reference-cut">
          <div>
            <p className="home-kicker"><span aria-hidden="true">/// </span>READY FOR LIVE?</p>
            <h2 className="home-heading">Open a live account when you are ready</h2>
            <p className="reference-lede">The same instruments and platforms, with real execution. Switch between Live and Demo at the top of the order ticket.</p>
          </div>
          <div className="reference-actions">
            {!signedIn && (
              <button type="button" className="home-button home-button-primary" onClick={openSignUp}>
                Open an account <ArrowRight size={17} aria-hidden="true" />
              </button>
            )}
            <button type="button" className="home-button reference-outline" onClick={() => setView('platforms')}>
              Compare platforms
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
