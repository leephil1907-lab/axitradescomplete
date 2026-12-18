/**
 * Yahoo chart prices can be denominated in minor currency units (for example,
 * USX for US-cent soft commodities and GBX for UK pence). Axi's catalogue rows
 * use the major currency, so normalize both spot quotes and OHLC history.
 */
export function yahooPriceInDisplayCurrency(value: unknown, providerCurrency: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  const currency = String(providerCurrency || '').toUpperCase();
  const multiplier = currency === 'USX' || currency === 'GBX' ? 0.01 : 1;
  return numeric * multiplier;
}
