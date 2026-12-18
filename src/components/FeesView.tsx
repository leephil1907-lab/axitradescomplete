import { useState } from 'react';
import PageHero from './axi/PageHero';
import MarketDataAttribution from './MarketDataAttribution';
import { CheckCircle2, Info, ArrowRight } from 'lucide-react';
import { ACCOUNT_TYPES } from '../data';
import { marketInstrument, marketQuote } from '../lib/market';
import type { MarketQuote } from '../types';

type FeesTab = 'spreads' | 'commissions' | 'other';

const FEATURED_SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'US500', 'BTCUSD'];

/**
 * Fees & Pricing — current reference spreads from the same server-backed quote
 * feed as the terminal, plus the published account fee schedule. Missing book
 * data is shown as unavailable rather than replaced with a sample spread.
 */
export default function FeesView({ setView, quotes }: { setView?: (view: string) => void; quotes?: Record<string, MarketQuote> }) {
  const [tab, setTab] = useState<FeesTab>('spreads');

  const tabs: { id: FeesTab; label: string }[] = [
    { id: 'spreads', label: 'Spreads' },
    { id: 'commissions', label: 'Commissions' },
    { id: 'other', label: 'Other fees' },
  ];

  const featured = FEATURED_SYMBOLS.map(symbol => ({
    symbol,
    instrument: marketInstrument(symbol),
    quote: marketQuote(quotes, symbol),
  }));

  const otherFees = [
    { item: 'Deposits (card, e-wallet, crypto)', cost: '0%', note: 'You receive 100% of your deposited amount.' },
    { item: 'Standard withdrawals', cost: '0%', note: 'Third-party SWIFT charges may apply on international wires.' },
    { item: 'Account maintenance', cost: 'None', note: 'No inactivity or account-keeping fees are charged.' },
    { item: 'Internal transfers between accounts', cost: '0%', note: 'Executed instantly between your own accounts.' },
  ];

  return (
    <div className="site-editorial-page">
      <PageHero
        label="Pricing"
        title="Transparent fees"
        description="Spreads from the live pricing feed, straightforward commissions and a fee schedule with no hidden charges."
      />

      <div className="home-shell py-12 md:py-16">
        {/* Fee-free promise strip */}
        <div className="rounded-2xl bg-[#0B0D14] text-white p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-6 justify-between">
          <div className="flex items-start gap-4">
            <span className="mt-0.5 inline-grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#12B76A]/15 text-[#12B76A]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-black uppercase tracking-wide">No hidden charges</h2>
              <p className="mt-1 text-sm text-white/65 leading-6 max-w-2xl">
                0% broker fees on deposits and standard withdrawals, and no account maintenance costs. You only trade the spread and, on raw-spread accounts, the published commission.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setView?.('accounts')}
            className="shrink-0 bg-[#E3000F] hover:bg-red-600 text-white px-6 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer flex items-center gap-2"
          >
            Open an account <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Fee sections">
          {tabs.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border transition cursor-pointer ${
                tab === t.id ? 'bg-[#E3000F] text-white border-[#E3000F] shadow-md shadow-red-500/20' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Spreads */}
        {tab === 'spreads' && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <h3 className="text-sm font-black uppercase tracking-wide text-slate-900">Current reference spreads</h3>
              <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1"><Info className="h-3.5 w-3.5" aria-hidden="true" /> From the pricing feed — live spreads vary with market conditions</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-[10px] uppercase tracking-widest text-slate-400 border-b border-slate-100">
                    <th className="px-5 py-3 font-black">Instrument</th>
                    <th className="px-5 py-3 font-black">Category</th>
                    <th className="px-5 py-3 font-black text-right">Spread from</th>
                  </tr>
                </thead>
                <tbody>
                  {featured.map(({ symbol, instrument, quote }) => {
                    const hasBook = quote?.bookAvailable === true && (quote.spread || 0) > 0;
                    return (
                      <tr key={symbol} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/60">
                        <td className="px-5 py-3.5">
                          <span className="font-black text-slate-900">{instrument?.displaySymbol || symbol}</span>
                          <span className="block text-xs text-slate-500">{instrument?.name || symbol}</span>
                        </td>
                        <td className="px-5 py-3.5 text-xs font-bold text-slate-500 uppercase tracking-wide">{instrument?.assetClass || 'Market'}</td>
                        <td className="px-5 py-3.5 text-right font-mono font-black text-slate-900">{hasBook ? quote!.spread : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-5 pb-3"><MarketDataAttribution quotes={quotes || {}} symbols={FEATURED_SYMBOLS} /></div>
            <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 text-xs text-slate-500 leading-5">
              Reference spreads appear only when a server-backed bid/ask book is available. The spread and commission shown in your client area are the ones that apply to your account.
            </div>
          </div>
        )}

        {/* Commissions */}
        {tab === 'commissions' && (
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
            {ACCOUNT_TYPES.map(tier => (
              <div key={tier.name} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-sm font-black uppercase text-slate-950">{tier.name}</h3>
                  <span className="text-[9px] font-black text-[#E3000F] bg-red-50 px-2 py-0.5 rounded border border-red-100 uppercase tracking-wider">{tier.badge}</span>
                </div>
                <dl className="mt-4 space-y-3 text-xs flex-1">
                  <div className="flex justify-between"><dt className="text-slate-500 font-bold">Commission</dt><dd className="font-mono font-black text-slate-900">{tier.commission}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500 font-bold">Spreads from</dt><dd className="font-mono font-black text-slate-900">{tier.spreadsFrom}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500 font-bold">Min deposit</dt><dd className="font-mono font-black text-slate-900">{tier.minDeposit}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500 font-bold">Max leverage</dt><dd className="font-mono font-black text-slate-900">{tier.maxLeverage}</dd></div>
                </dl>
                <button
                  type="button"
                  onClick={() => setView?.('accounts')}
                  className="mt-5 w-full py-3 text-[10px] font-semibold tracking-wider rounded-xl cursor-pointer transition bg-slate-900 hover:bg-slate-800 text-white"
                >
                  View {tier.name}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Other fees */}
        {tab === 'other' && (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-[10px] uppercase tracking-widest text-slate-400 border-b border-slate-100">
                  <th className="px-5 py-3 font-black">Item</th>
                  <th className="px-5 py-3 font-black">Cost</th>
                  <th className="px-5 py-3 font-black hidden md:table-cell">Notes</th>
                </tr>
              </thead>
              <tbody>
                {otherFees.map(row => (
                  <tr key={row.item} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-4 font-bold text-slate-900">{row.item}</td>
                    <td className="px-5 py-4 font-mono font-black text-[#12B76A]">{row.cost}</td>
                    <td className="px-5 py-4 text-xs text-slate-500 hidden md:table-cell leading-5">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-5 py-4 bg-slate-50 border-t border-slate-100 text-xs text-slate-500 leading-5">
              Trading costs are already inside the spread and commission — there are no platform, data or terminal fees. Spreads widen around major news releases and low-liquidity periods.
            </div>
          </div>
        )}

        {/* Cross links */}
        <div className="mt-10 flex flex-wrap gap-3">
          <button type="button" onClick={() => setView?.('getting_started')} className="px-5 py-3 rounded-xl border border-slate-200 bg-white text-xs font-black uppercase tracking-wider text-slate-700 hover:border-slate-300 transition cursor-pointer flex items-center gap-2">
            How to get started <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setView?.('tools')} className="px-5 py-3 rounded-xl border border-slate-200 bg-white text-xs font-black uppercase tracking-wider text-slate-700 hover:border-slate-300 transition cursor-pointer flex items-center gap-2">
            Trading tools <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
