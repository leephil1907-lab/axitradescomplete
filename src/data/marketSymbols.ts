/**
 * Public market identities and backwards-compatible aliases.
 *
 * A broker symbol is not necessarily the symbol used by a quote provider or a
 * chart. Keep that distinction here: the application uses the canonical value
 * on the right, while provider mappings live beside the instrument metadata.
 */
export const MARKET_SYMBOL_ALIASES: Record<string, string> = {
  // Polygon migrated from MATIC to POL. Old bookmarks, saved positions and
  // provider responses must still resolve to the same instrument.
  MATICUSD: 'POLUSD',
  MATIC: 'POLUSD',
  POL: 'POLUSD',

  // Legacy index names used by older links and saved watchlists.
  SPX500: 'US500',
  SP500: 'US500',
  SPX: 'US500',
  USTECH: 'NAS100',
  USTEC: 'NAS100',
  US100: 'NAS100',
  NDX: 'NAS100',

  // Common broker aliases for the energy instruments in the catalogue.
  USOIL: 'USOUSD',
  WTIUSD: 'USOUSD',
  WTI: 'USOUSD',
  BRENTOIL: 'BRENTUSD',
  NATGASUSD: 'NATGAS',
  NGUSD: 'NATGAS',
};

/** Normalize a user/supplied instrument symbol without inventing a new asset. */
export function normalizeMarketSymbol(value: unknown): string {
  const compact = String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return MARKET_SYMBOL_ALIASES[compact] || compact;
}

/** True for aliases that should be accepted at external API boundaries. */
export function isMarketSymbolAlias(value: unknown): boolean {
  const compact = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return Object.prototype.hasOwnProperty.call(MARKET_SYMBOL_ALIASES, compact);
}
