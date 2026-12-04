import { useState } from 'react';
import { ChevronDown, Mail, Phone, MapPin, Facebook, Twitter, Instagram, Linkedin, Youtube } from 'lucide-react';
import AxiLogo from './AxiLogo';

interface FooterProps {
  setView: (view: any) => void;
  openSignUp: () => void;
  showCallout?: boolean;
}

const FOOTER_LINKS = {
  'Trading': [
    { label: 'Markets', view: 'markets' },
    { label: 'Platforms', view: 'platforms' },
    { label: 'MT4', view: 'mt4' },
    { label: 'MT5', view: 'mt5' },
    { label: 'WebTrader', view: 'webtrade' },
  ],
  'Accounts': [
    { label: 'Open Account', action: 'signup' },
    { label: 'Account Types', view: 'accounts' },
    { label: 'Funding', view: 'funds' },
    { label: 'Deposit', view: 'deposit' },
  ],
  'Resources': [
    { label: 'Academy', view: 'academy' },
    { label: 'Tools', view: 'tools' },
    { label: 'Economic Calendar', view: 'economic_calendar' },
    { label: 'Blog', view: 'blog' },
  ],
  'Company': [
    { label: 'About Us', view: 'about' },
    { label: 'Partners', view: 'partners' },
    { label: 'Promotions', view: 'promotions' },
    { label: 'Support', view: 'support' },
    { label: 'Legal', view: 'legal' },
  ],
};

export default function Footer({ setView, openSignUp, showCallout }: FooterProps) {
  const [openSection, setOpenSection] = useState<string | null>(null);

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
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
          {Object.entries(FOOTER_LINKS).map(([section, links]) => (
            <div key={section}>
              <button
                onClick={() => setOpenSection(openSection === section ? null : section)}
                className="md:cursor-default w-full flex items-center justify-between md:justify-start"
              >
                <h4 className="text-white font-black text-sm uppercase tracking-wider">{section}</h4>
                <ChevronDown className={`w-4 h-4 md:hidden transition-transform ${openSection === section ? 'rotate-180' : ''}`} />
              </button>
              <ul className={`mt-3 space-y-2 ${openSection === section ? 'block' : 'hidden md:block'}`}>
                {links.map(link => (
                  <li key={link.label}>
                    <button
                      onClick={() => {
                        if ('action' in link && link.action === 'signup') openSignUp();
                        else if (link.view) setView(link.view);
                      }}
                      className="text-sm font-medium text-slate-400 hover:text-white transition-colors"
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

        <div className="mt-8 pt-8 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="flex items-start gap-3">
            <Mail className="w-4 h-4 text-[#E3000F] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Email</p>
              <p className="text-sm text-slate-300">support@axitrades.com</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Phone className="w-4 h-4 text-[#E3000F] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Phone</p>
              <p className="text-sm text-slate-300">+1 (800) 123-4567</p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <MapPin className="w-4 h-4 text-[#E3000F] mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Address</p>
              <p className="text-sm text-slate-300">123 Trading St, Suite 100</p>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-8 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {[Facebook, Twitter, Instagram, Linkedin, Youtube].map((Icon, i) => (
              <button key={i} className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#E3000F] transition-colors">
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-500">
            <span>© 2026 AxiTrades. All rights reserved.</span>
            <button onClick={() => setView('legal')} className="hover:text-white transition-colors">Privacy Policy</button>
            <button onClick={() => setView('legal')} className="hover:text-white transition-colors">Terms of Service</button>
          </div>
        </div>
      </div>
    </footer>
  );
}