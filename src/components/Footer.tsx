import { Mail } from 'lucide-react';
import AxiLogo from './AxiLogo';
import { useTranslation } from '../i18n/TranslationProvider';

interface FooterProps {
  setView: (view: any) => void;
  openSignUp: () => void;
  /** Navigate to a section detail URL (live prices, careers, glossary, …). */
  navigate?: (path: string) => void;
  showCallout?: boolean;
  /**
   * Whether a customer is signed in. "Open Account" is an acquisition CTA: it
   * has no meaning for someone who already has one, and showing it inside their
   * session is how the site tells a logged-in customer they are not logged in.
   */
  signedIn?: boolean;
}

// Reference structure (axi.com/int): six categories, all links visible —
// Essentials · Trading · Education · Partnerships · Legal · Client support.
const FOOTER_SECTIONS: { title: string; links: { label: string; view?: string; action?: 'signup'; hash?: string; path?: string }[] }[] = [
  { title: 'Essentials', links: [
    { label: 'Open Account', action: 'signup' },
    { label: 'Payment Methods', view: 'funds' },
    { label: 'Download MT4', view: 'mt4' },
    { label: 'Download MT5', view: 'mt5' },
    { label: 'Download Axi App', view: 'platforms' },
  ]},
  { title: 'Trading', links: [
    { label: 'Markets', view: 'markets' },
    { label: 'Account Types', view: 'accounts' },
    { label: 'Platforms', view: 'platforms' },
    { label: 'Tools', view: 'tools' },
    { label: 'Live prices', path: '/live-prices/forex' },
    { label: 'Live gold prices', path: '/live-prices/gold' },
    { label: 'Live spreads', path: '/live-prices/spreads' },
    { label: 'Demo account', path: '/demo-account' },
    { label: 'Islamic account', path: '/accounts/islamic-account' },
  ]},
  { title: 'Education', links: [
    { label: 'Axi Academy', view: 'academy' },
    { label: 'Free eBooks', path: '/academy/ebooks' },
    { label: 'Webinars', path: '/academy/webinars' },
    { label: 'Trading glossary', path: '/academy/glossary' },
    { label: 'Crypto glossary', path: '/academy/crypto-glossary' },
    { label: 'Blog', view: 'blog' },
  ]},
  { title: 'Partnerships', links: [
    { label: 'Introducing Brokers', view: 'partners' },
    { label: 'Affiliate Programme', view: 'partners' },
  ]},
  { title: 'Legal', links: [
    { label: 'Legal Documentation', view: 'legal' },
    { label: 'Product Schedule', view: 'legal' },
    { label: 'Client Agreement', view: 'legal' },
    { label: 'Complaints Handling', view: 'legal' },
    { label: 'Privacy Policy', view: 'legal', hash: '#privacy-policy' },
    { label: 'Website Terms & Conditions', view: 'legal', hash: '#terms-and-conditions' },
  ]},
  { title: 'Company', links: [
    { label: 'About us', view: 'about' },
    { label: 'Careers', path: '/company/careers' },
    { label: 'Responsibility', path: '/company/csr' },
    { label: 'Contact us', path: '/company/contact' },
  ]},
  { title: 'Client support', links: [
    { label: 'Request a callback', view: 'support' },
    { label: 'WhatsApp', view: 'support' },
    { label: 'Help Centre', view: 'support' },
    { label: 'Contact us', path: '/company/contact' },
  ]},
];

export default function Footer({ setView, openSignUp, showCallout, signedIn = false, navigate }: FooterProps) {
  const { t } = useTranslation();
  return (
    <footer className="bg-[#0C0C0D] text-slate-300">
      {showCallout && !signedIn && (
        <div className="bg-[#E3000F] py-6 px-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="text-white font-black text-lg uppercase tracking-tight">{t('Ready to start trading?')}</h3>
              <p className="text-red-100 text-sm font-medium">{t('Open an account in minutes and access global markets.')}</p>
            </div>
            <button onClick={openSignUp} className="px-6 py-3 rounded-xl text-sm font-bold text-[#E3000F] bg-white hover:bg-slate-100 transition-colors shadow-lg">
              {t('Open account')}
            </button>
          </div>
        </div>
      )}

      {/* Extra bottom padding clears the fixed support launcher so the legal text
          and the copyright line are never covered by it. */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-32 sm:pb-28">
        {/* App store badges on the right of the logo row, as on the reference. */}
        <div className="mb-10 flex flex-wrap items-start justify-between gap-6">
          <AxiLogo variant="red" size="md" aria-label="Axi" />
          <div className="flex items-center gap-3">
            <a
              href="https://apps.apple.com/"
              target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-3.5 py-2 text-white transition-colors hover:border-white/50 hover:bg-white/5"
              aria-label="Download on the App Store"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M17.05 12.54c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.19-1.72-1.36-.14-2.65.8-3.34.8-.69 0-1.75-.78-2.87-.76-1.48.02-2.84.86-3.6 2.18-1.53 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.25 2.74 2.2 1.1-.04 1.52-.71 2.85-.71 1.33 0 1.7.71 2.86.69 1.19-.02 1.94-1.08 2.66-2.14.84-1.23 1.18-2.42 1.2-2.48-.03-.01-2.3-.88-2.32-3.51zM14.86 5.93c.6-.73 1.01-1.75.9-2.76-.87.04-1.93.58-2.56 1.31-.56.65-1.05 1.69-.92 2.68.97.08 1.97-.49 2.58-1.23z"/></svg>
              <span className="flex flex-col leading-tight">
                <small className="text-[0.55rem] uppercase tracking-wider text-white/60">Download on the</small>
                <b className="text-[0.82rem] font-semibold">App Store</b>
              </span>
            </a>
            <a
              href="https://play.google.com/"
              target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-white/25 px-3.5 py-2 text-white transition-colors hover:border-white/50 hover:bg-white/5"
              aria-label="Get it on Google Play"
            >
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3.6 2.4a1 1 0 0 0-.6.9v17.4a1 1 0 0 0 .6.9l9.3-9.6L3.6 2.4zm11.1 5.9L5.7 2.2l8.2 7.2 1.6-1.5 0 .4zm0 7.4-1.6-1.5-8.2 7.2 9-5.3-.2-.4zm3.9-3.5-2.4-1.3-1.8 1.8 1.8 1.8 2.4-1.3c.7-.4.7-1.4 0-1.8l0 .8z"/></svg>
              <span className="flex flex-col leading-tight">
                <small className="text-[0.55rem] uppercase tracking-wider text-white/60">Get it on</small>
                <b className="text-[0.82rem] font-semibold">Google Play</b>
              </span>
            </a>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-x-8 gap-y-10">
          {FOOTER_SECTIONS.map(section => ({ ...section, links: section.links.filter(l => !(signedIn && l.action === 'signup')) })).map(section => (
            <div key={section.title}>
              <h4 className="text-white font-bold text-[1.05rem] mb-3.5">{t(section.title)}</h4>
              <ul className="space-y-2.5">
                {section.links.map(link => (
                  <li key={link.label}>
                    <button
                      onClick={() => {
                        if (link.action === 'signup') openSignUp();
                        else if (link.path && navigate) navigate(link.path);
                        else if (link.view) { setView(link.view); if (link.hash) window.location.hash = link.hash; }
                      }}
                      className="text-sm text-slate-400 hover:text-white transition-colors text-left"
                    >
                      {t(link.label)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/*
          Full risk and entity disclosure, mirroring the structure the reference
          site carries: the legal entity and registration, the leveraged-loss
          warning, the no-entitlement and execution-only clauses, the dispute
          body, and the restricted-territory notice. A short one-line warning is
          not an adequate disclosure for a leveraged derivatives site, so this
          is deliberately long even though it dominates the footer.
        */}
        <div className="mt-12 pt-8 border-t border-white/10 space-y-4 text-xs leading-relaxed text-slate-500">
          <p>
            Axi is a trading name of AxiTrader LLC (AxiTrader), which is incorporated in St Vincent and the Grenadines,
            number 4303 LLC 2025 by the Registrar of International Business Companies, and registered by the Financial
            Services Authority, and whose address is Euro House, Richmond Hill Road, Kingstown, St. Vincent and the
            Grenadines.
          </p>

          <p>
            Over-the-counter derivatives are complex instruments and come with a high risk of losing substantially more
            than your initial investment rapidly due to leverage. You should consider whether you understand how
            over-the-counter derivatives work and whether you can afford to take the high level of risk to your capital.
            Investing in over-the-counter derivatives carries significant risks and is not suitable for all investors.
          </p>

          <p>
            When acquiring our derivative products you have no entitlement, right or obligation to the underlying
            financial asset. AxiTrader is not a financial adviser and all services are provided on an execution only
            basis. Information is of a general nature only and does not consider your financial objectives, needs or
            personal circumstances. Important legal documents in relation to our products and services are available on
            our website. You should read and understand these documents before applying for any AxiTrader products or
            services and obtain independent professional advice as necessary.
          </p>

          <p>
            AxiTrader LLC is a member of The Financial Commission, an international organisation engaged in the
            resolution of disputes within the financial services industry in the Forex market.
          </p>

          <p>The information on this website is not intended for Australian and New Zealand residents.</p>
        </div>

        {/* Contact: only the real mailbox is shown — placeholder phone/address
            data must never appear on a live broker site. */}
        {/* Social links, as carried by the reference footer. */}
        <div className="mt-8 pt-8 border-t border-white/10 flex flex-wrap items-center gap-3">
          {[
            ['Facebook', 'M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.25-1.5 1.55-1.5H16.7V4.6c-.3-.04-1.3-.13-2.5-.13-2.45 0-4.15 1.5-4.15 4.25v2.17H7.35V14h2.7v8h3.45z'],
            ['Instagram', 'M12 2.2c3.2 0 3.58.01 4.85.07 1.17.05 1.8.25 2.23.41.56.22.96.48 1.38.9.42.42.68.82.9 1.38.16.42.36 1.06.41 2.23.06 1.27.07 1.65.07 4.85s-.01 3.58-.07 4.85c-.05 1.17-.25 1.8-.41 2.23-.22.56-.48.96-.9 1.38-.42.42-.82.68-1.38.9-.42.16-1.06.36-2.23.41-1.27.06-1.65.07-4.85.07s-3.58-.01-4.85-.07c-1.17-.05-1.8-.25-2.23-.41a3.7 3.7 0 0 1-1.38-.9 3.7 3.7 0 0 1-.9-1.38c-.16-.42-.36-1.06-.41-2.23C2.21 15.58 2.2 15.2 2.2 12s.01-3.58.07-4.85c.05-1.17.25-1.8.41-2.23.22-.56.48-.96.9-1.38.42-.42.82-.68 1.38-.9.42-.16 1.06-.36 2.23-.41C8.42 2.21 8.8 2.2 12 2.2zm0 3.4a6.4 6.4 0 1 0 0 12.8 6.4 6.4 0 0 0 0-12.8zm0 10.55a4.15 4.15 0 1 1 0-8.3 4.15 4.15 0 0 1 0 8.3zm6.65-10.8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z'],
            ['X', 'M17.6 3h3.1l-6.8 7.8L22 21h-6.3l-4.9-6.4L5.1 21H2l7.3-8.3L2.3 3h6.4l4.4 5.8L17.6 3zm-1.1 16.2h1.7L7.1 4.7H5.3l11.2 14.5z'],
            ['TikTok', 'M16.6 2h-3.1v13.2a2.6 2.6 0 1 1-2.6-2.6c.27 0 .53.04.77.12V9.5a5.8 5.8 0 1 0 4.93 5.74V8.8a6.9 6.9 0 0 0 4 1.27V7a3.9 3.9 0 0 1-4-3.87V2z'],
            ['LinkedIn', 'M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3V9zm6.5 0h3.8v1.7h.06c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.77 2.65 4.77 6.1V21h-4v-5.5c0-1.31-.02-3-1.83-3-1.84 0-2.12 1.43-2.12 2.9V21h-4V9z'],
            ['YouTube', 'M21.6 7.2a2.5 2.5 0 0 0-1.76-1.77C18.25 5 12 5 12 5s-6.25 0-7.84.43A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.76 1.77C5.75 19 12 19 12 19s6.25 0 7.84-.43a2.5 2.5 0 0 0 1.76-1.77A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3L10 15z'],
          ].map(([name, path]) => (
            <a
              key={name}
              href={name === 'X' ? 'https://x.com/axi_official' : `https://www.${name.toLowerCase()}.com/axi_official`}
              target="_blank" rel="noopener noreferrer"
              aria-label={name}
              title={name}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-slate-400 transition-colors hover:border-white/40 hover:text-white"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d={path} /></svg>
            </a>
          ))}
        </div>

        <div className="mt-8 pt-8 border-t border-white/10">
          <div className="flex items-start gap-3">
            <Mail className="w-4 h-4 text-[#E3000F] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Email</p>
              <p className="text-sm text-slate-300">support@axitrades.com</p>
            </div>
          </div>
        </div>

        {/*
          The floating support launcher is fixed to the bottom-right of the
          viewport, so the last band of the footer has to reserve room for it or
          it sits on top of the copyright and clips the legal text. Padding
          rather than a spacer keeps the two in sync at every breakpoint.
        */}
        <div className="mt-8 pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-slate-500">
            <span>© 2026 AxiTrades. All rights reserved.</span>
            <button onClick={() => { setView('legal'); window.location.hash = '#privacy-policy'; }} className="hover:text-white transition-colors">Privacy Policy</button>
            <button onClick={() => { setView('legal'); window.location.hash = '#terms-and-conditions'; }} className="hover:text-white transition-colors">Terms & Conditions</button>
          </div>
        </div>
      </div>
    </footer>
  );
}
