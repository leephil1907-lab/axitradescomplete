import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { MarketQuote } from '../types';
import { marketQuote } from '../lib/market';
import { changeDirection, formatChange, formatPrice } from '../lib/quoteDisplay';
import AssetBrandLogo from './AssetBrandLogo';

/**
 * Site-wide live price ticker, mounted under the header on every view except
 * the homepage (which has the larger MarketRibbon) and the trading terminals.
 * Every price comes from the same live quote feed as the markets pages —
 * symbols without a usable quote are omitted rather than shown with invented
 * numbers. Tiles open the terminal at that symbol. The strip reuses the
 * market-ribbon CSS (pauses on hover/focus; static under reduced-motion).
 */

const TICKER_SYMBOLS = [
  'EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD', 'XRPUSD',
  'US30', 'NAS100', 'US500', 'GER40', 'GBPJPY', 'XAGUSD', 'AAPL', 'TSLA',
];

interface LivePriceTickerProps {
  quotes: Record<string, MarketQuote>;
  onSelectSymbol: (symbol: string) => void;
}

export default function LivePriceTicker({ quotes, onSelectSymbol }: LivePriceTickerProps) {
  const items = TICKER_SYMBOLS
    .map((symbol) => ({ symbol, quote: marketQuote(quotes, symbol) }))
    .filter((item) => item.quote && Number.isFinite(item.quote.price) && item.quote.price > 0 && item.quote.status !== 'unavailable');

  if (!items.length) return null;

  const strip = (duplicated: boolean) => (
    <div className={duplicated ? 'market-ribbon-strip market-ribbon-repeat' : 'market-ribbon-strip'} aria-hidden={duplicated || undefined}>
      {items.map(({ symbol, quote }) => {
        const live = quote?.status === 'live' && !quote?.stale;
        const direction = changeDirection(quote);
        const ChangeIcon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus;
        const showChange = quote?.changeAvailable === true;
        const priceText = formatPrice(symbol, quote);
        return (
          <button
            key={symbol}
            type="button"
            tabIndex={duplicated ? -1 : undefined}
            className="market-ribbon-cell"
            onClick={() => onSelectSymbol(symbol)}
            aria-label={`${symbol} ${priceText}${showChange ? `, ${formatChange(quote)}` : ''}. Open in terminal.`}
            title={`${quote?.name || symbol} — open in terminal`}
          >
            <AssetBrandLogo symbol={symbol} size="sm" />
            <span className="market-instrument-data">
              <span>{symbol}{live ? <i className="market-live-dot" aria-hidden="true" /> : null}</span>
              <strong>{priceText}</strong>
              {showChange ? (
                <span className={`market-instrument-change ${direction === 'down' ? 'market-down' : direction === 'up' ? 'market-up' : ''}`}>
                  <ChangeIcon size={14} aria-hidden="true" />{formatChange(quote)}
                </span>
              ) : (
                <span className="market-instrument-change market-flat" aria-hidden="true">&nbsp;</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <section className="border-b border-slate-200 bg-white" aria-label="Live market prices">
      <div className="market-ribbon-viewport" tabIndex={0} aria-label="Live prices ticker">
        <div className="market-ribbon-track">
          {strip(false)}
          {strip(true)}
        </div>
      </div>
    </section>
  );
}
