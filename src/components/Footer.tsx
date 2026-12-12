import { Mail } from 'lucide-react';
import AxiLogo from './AxiLogo';

interface FooterProps {
  setView: (view: any) => void;
  openSignUp: () => void;
  showCallout?: boolean;
}

// Reference structure (axi.com/int): six categories, all links visible —
// Essentials · Trading · Education · Partnerships · Legal · Client support.
const FOOTER_SECTIONS: { title: string; links: { label: string; view?: string; action?: 'signup'; hash?: string }[] }[] = [
  { title: 'Essentials', links: [
    { label: 'Open Account', action: 'signup' },
    { label: 'Payment Methods', view: 'deposit' },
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

export default function Footer({ setView, openSignUp, showCallout }: FooterProps) {
  return (
    <footer className="bg-[#0C0C0D] text-slate-300">
      {showCallout && (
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

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-10">
          <AxiLogo variant="white" size="md" aria-label="Axi" />
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-x-8 gap-y-10">
          {FOOTER_SECTIONS.map(section => (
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

        <p className="mt-12 pt-8 border-t border-white/10 text-xs leading-relaxed text-slate-500">
          CFDs are complex instruments and come with a high risk of losing money rapidly due to leverage. Please ensure you understand how CFDs work and whether you can afford to take the high risk of losing your money. Over-the-counter derivatives are leveraged products that carry a high level of risk to your capital. You should only trade with money you can afford to lose.
        </p>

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

        <div className="mt-8 pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span>© 2026 AxiTrades. All rights reserved.</span>
            <button onClick={() => { setView('legal'); window.location.hash = '#privacy-policy'; }} className="hover:text-white transition-colors">Privacy Policy</button>
            <button onClick={() => { setView('legal'); window.location.hash = '#terms-and-conditions'; }} className="hover:text-white transition-colors">Terms & Conditions</button>
          </div>
        </div>
      </div>
    </footer>
  );
}
