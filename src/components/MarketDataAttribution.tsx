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
 * CoinGecko's keyless API requires visible text and logo attribution next to
 * its prices. The logo and accepted text phrase link to CoinGecko. Do not imply partnership.
 * The bundled asset must come from CoinGecko's official Brand Kit.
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
        className="market-data-attribution-logo"
        href={COINGECKO_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="CoinGecko price data source"
      >
        <img src="/coingecko-logo.png" alt="CoinGecko logo" width="24" height="24" loading="lazy" />
      </a>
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
