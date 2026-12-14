import { Mail } from 'lucide-react';
import AxiLogo from './AxiLogo';

interface FooterProps {
  setView: (view: any) => void;
  openSignUp: () => void;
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
const FOOTER_SECTIONS: { title: string; links: { label: string; view?: string; action?: 'signup'; hash?: string }[] }[] = [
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
  ]},
  { title: 'Education', links: [
    { label: 'Axi Academy', view: 'academy' },
    { label: 'Free eBooks', view: 'academy' },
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
  { title: 'Client support', links: [
    { label: 'Request a callback', view: 'support' },
    { label: 'WhatsApp', view: 'support' },
    { label: 'Help Centre', view: 'support' },
  ]},
];

export default function Footer({ setView, openSignUp, showCallout, signedIn = false }: FooterProps) {
  return (
    <footer className="bg-[#0C0C0D] text-slate-300">
      {showCallout && !signedIn && (
        <div className="bg-[#E3000F] py-6 px-4">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="text-white font-black text-lg uppercase tracking-tight">Ready to start trading?</h3>
              <p className="text-red-100 text-sm font-medium">Open an account in minutes and access global markets.</p>
            </div>
            <button onClick={openSignUp} className="px-6 py-3 rounded-xl text-sm font-bold text-[#E3000F] bg-white hover:bg-slate-100 transition-colors shadow-lg">
              Open Account
            </button>
          </div>
        </div>
      )}

      {/* Extra bottom padding clears the fixed support launcher so the legal text
          and the copyright line are never covered by it. */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-32 sm:pb-28">
        <div className="mb-10">
          <AxiLogo variant="red" size="md" aria-label="Axi" />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-x-8 gap-y-10">
          {FOOTER_SECTIONS.map(section => ({ ...section, links: section.links.filter(l => !(signedIn && l.action === 'signup')) })).map(section => (
            <div key={section.title}>
              <h4 className="text-white font-bold text-[1.05rem] mb-3.5">{section.title}</h4>
              <ul className="space-y-2.5">
                {section.links.map(link => (
                  <li key={link.label}>
                    <button
                      onClick={() => {
                        if (link.action === 'signup') openSignUp();
                        else if (link.view) { setView(link.view); if (link.hash) window.location.hash = link.hash; }
                      }}
                      className="text-sm text-slate-400 hover:text-white transition-colors text-left"
                    >
                      {link.label}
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
