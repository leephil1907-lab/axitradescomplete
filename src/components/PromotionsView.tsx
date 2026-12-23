import PageHero from './axi/PageHero';
import { ViewType } from '../types';

interface PromotionsViewProps {
  setView: (view: ViewType) => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  openSignUp?: () => void;
  openQuickDeposit?: () => void;
}

export default function PromotionsView({ setView }: PromotionsViewProps) {
  return (
    <div className="site-editorial-page min-h-screen">
      <PageHero
        label="Promotions"
        title="Promotions and programme updates"
        description="Review official offer documentation before participating. Promotional availability and eligibility depend on the applicable entity, customer location and published terms."
      >
        <button type="button" className="home-button home-button-primary" onClick={() => setView('support')}>
          Contact support
        </button>
        <button type="button" className="home-button reference-outline" onClick={() => setView('legal')}>
          Review risk disclosures
        </button>
      </PageHero>
      <section className="home-shell py-10">
        <div className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Offer verification</p>
          <h2 className="mt-2 text-xl font-black text-slate-950">Check the official terms before taking part</h2>
          <p className="mt-3 text-sm leading-7 text-slate-600">
            This page does not currently publish deposit bonuses, cash-prize claims, performance rankings or promised trading returns.
            Any future promotion must have approved written terms covering eligibility, limits, fees, withdrawal conditions and geographic availability.
          </p>
          <p className="mt-3 text-sm leading-7 text-slate-600">
            Trading outcomes are uncertain. No promotional offer or programme guarantees a profit, return, capital allocation or trading result.
          </p>
        </div>
      </section>
    </div>
  );
}
