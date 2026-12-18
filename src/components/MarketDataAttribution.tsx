import type { MarketQuote } from '../types';
import { normalizeMarketSymbol } from '../data/marketSymbols';

const COINGECKO_URL = 'https://www.coingecko.com/en/api';

export function usesCoinGecko(quotes: Record<string, MarketQuote>, symbols?: string[]) {
  const selected = symbols
    ? symbols.map(symbol => quotes[normalizeMarketSymbol(symbol)] || quotes[symbol]).filter(Boolean)
    : Object.values(quotes);
  return selected.some(quote => {
    const price = quote?.price;
    return Boolean(quote && Number.isFinite(price) && (price as number) > 0 && quote.status !== 'unavailable'
      && String(quote.source || '').toLowerCase().includes('coingecko'));
  });
}

/**
 * Keep the accepted linked text phrase next to CoinGecko-sourced prices and
 * never imply partnership. CoinGecko's guide also requests its logo, but an
 * unverified lookalike must not be bundled: use only an unmodified asset from
 * the official Brand Kit when that asset is available. See
 * docs/market-data-attribution.md for the provenance status.
 */
export default function MarketDataAttribution({
  quotes,
  className = '',
  symbols,
}: {
  quotes: Record<string, MarketQuote>;
  className?: string;
  symbols?: string[];
}) {
  if (!usesCoinGecko(quotes, symbols)) return null;
  return (
    <div className={`market-data-attribution ${className}`}>
      <a
        className="market-data-attribution-text"
        href={COINGECKO_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        Price data provided by CoinGecko
      </a>
    </div>
  );
}
