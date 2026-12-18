import { useState } from 'react';
import { Calculator } from 'lucide-react';
import { availableQuotePrice, marketInstrument, usdConversionRate } from '../lib/market';
import { CANONICAL_INSTRUMENTS } from '../data';
import type { MarketQuote } from '../types';

/** Position sizing uses live catalogue quotes and contract specifications only. */
export default function PositionSizeCalculator({ quotes }: { quotes?: Record<string, MarketQuote> }) {
  const [balance, setBalance] = useState(10000);
  const [leverage, setLeverage] = useState(500);
  const [riskPercent, setRiskPercent] = useState(1);
  const [stopLossPips, setStopLossPips] = useState(50);
  const [asset, setAsset] = useState<string>('EURUSD');

  const instrument = marketInstrument(asset);
  const price = availableQuotePrice(quotes, asset);
  const riskAmount = Math.max(0, balance) * (Math.max(0, riskPercent) / 100);

  let recommendedLots: number | null = null;
  let pipValuePerLot: number | null = null;
  if (instrument && price && leverage > 0 && stopLossPips > 0) {
    const contract = instrument.lotSize;
    const quoteCurrency = instrument.currency;
    let pipValue: number | null = contract * instrument.pipSize;
    let margin: number | null = price * contract / leverage;

    // Convert quote-currency pip values and margin into the USD account currency.
    // Direct and inverse pairs both work, including non-USD crosses such as EUR/JPY.
    const conversion = usdConversionRate(quotes, quoteCurrency);
    if (conversion === null) {
      pipValue = null;
      margin = null;
    } else {
      pipValue = pipValue === null ? null : pipValue * conversion;
      margin = margin === null ? null : margin * conversion;
    }

    if (pipValue !== null && pipValue > 0 && margin !== null && margin > 0) {
      pipValuePerLot = pipValue;
      recommendedLots = Math.min(riskAmount / (stopLossPips * pipValue), balance / margin);
    }
  }

  const validInputs = Number.isFinite(balance) && balance >= 0 && Number.isFinite(leverage) && leverage > 0
    && Number.isFinite(riskPercent) && riskPercent >= 0 && Number.isFinite(stopLossPips) && stopLossPips > 0;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm flex flex-col gap-4 w-full">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Calculator className="w-5 h-5 text-brand-red" />
        <h3 className="font-bold text-slate-800">Position Size Calculator</h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
        {[
          { label: 'Account Balance (USD)', value: balance, setter: setBalance, step: '0.01' },
          { label: 'Account Leverage (1:X)', value: leverage, setter: setLeverage, step: '1' },
          { label: 'Risk Percentage (%)', value: riskPercent, setter: setRiskPercent, step: '0.1' },
          { label: 'Stop Loss (Pips)', value: stopLossPips, setter: setStopLossPips, step: '0.1' },
        ].map(field => (
          <div key={field.label} className="flex flex-col gap-1.5">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{field.label}</label>
            <input
              type="number"
              min="0"
              step={field.step}
              value={field.value}
              onChange={event => field.setter(Number(event.target.value))}
              className="border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono outline-none focus:border-brand-red"
            />
          </div>
        ))}
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Asset</label>
          <select value={asset} onChange={event => setAsset(event.target.value)} className="border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold text-slate-800 outline-none focus:border-brand-red">
            {CANONICAL_INSTRUMENTS.map(item => (
              <option key={item.symbol} value={item.symbol}>{item.displaySymbol} — {item.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-2 bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col items-center justify-center text-center">
        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Recommended Trade Volume</span>
        {recommendedLots !== null && validInputs ? (
          <>
            <span className="text-3xl font-black text-slate-900 font-mono">{recommendedLots.toFixed(2)} <span className="text-sm font-bold text-slate-500">Lots</span></span>
            <span className="text-xs font-semibold text-emerald-600 mt-2 bg-emerald-50 px-2 py-1 rounded">Risk Amount: ${riskAmount.toFixed(2)}</span>
            <span className="text-[10px] text-slate-500 mt-2">Indicative pip value: ${pipValuePerLot?.toFixed(4)} per lot</span>
          </>
        ) : (
          <p className="text-sm font-semibold text-slate-500">{price ? 'Check the balance, risk, leverage and stop-loss values.' : `Waiting for a live ${instrument?.displaySymbol || asset} quote.`}</p>
        )}
      </div>
    </div>
  );
}
