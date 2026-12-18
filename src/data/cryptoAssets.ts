/**
 * Canonical cryptocurrency identity for the funding pages.
 *
 * Administrators type a coin into the crypto wallet form as free text — live
 * rows read "BITCOIN", "SOLA NA", "BNB CHAIN", "USDC COIN", "TRON" — while the
 * same wallet carries a network ("BTC", "SOL", "Trc20", "ERC20"). Every
 * customer-facing surface must show the precise coin: its real ticker (BTC,
 * USDT, SOL…) and its own logo, never a generic card mark and never a label
 * that hides which asset is being deposited.
 *
 * Resolution never trusts the label casing: it matches the admin's asset value,
 * label, and then the network against a known aliases table, and only falls
 * back to raw text when the coin genuinely cannot be identified.
 *
 * The SVG marks under /public/crypto-icons are the CC0 1.0 "cryptocurrency-icons"
 * set (github.com/atomiclabs/cryptocurrency-icons, npm cryptocurrency-icons
 * 0.18.1). ton.svg is drawn locally in the same circular style because the set
 * has no Toncoin entry. Additional market-directory marks are from the MIT
 * licensed @web3icons/core package; see public/crypto-icons/README.md.
 */

export interface CryptoAssetInfo {
  /** The ticker customers must recognise: BTC, ETH, USDT… */
  ticker: string;
  /** The coin's common name: Bitcoin, Tether, Solana… */
  name: string;
  /** Brand mark served from /crypto-icons/<ticker>.svg */
  icon: string;
  /** Uppercase tokens/names seen in admin data that mean this coin. */
  aliases: string[];
}

export interface ResolvedCryptoAsset {
  ticker: string;
  name: string;
  icon: string;
  /** True when the coin matched a known asset (real ticker + real logo). */
  known: boolean;
}

/** Generic mark used only when a coin cannot be identified at all. */
export const CRYPTO_FALLBACK_ICON = '/payment-methods/crypto.svg';

function coin(ticker: string, name: string, extraAliases: string[] = [], iconPath?: string): CryptoAssetInfo {
  return {
    ticker,
    name,
    icon: iconPath || `/crypto-icons/${ticker.toLowerCase()}.svg`,
    aliases: [ticker, name, ...extraAliases],
  };
}

export const CRYPTO_ASSETS: CryptoAssetInfo[] = [
  coin('BTC', 'Bitcoin', ['XBT']),
  coin('ETH', 'Ethereum', ['ETHER']),
  coin('USDT', 'Tether', ['TETHER USD']),
  coin('USDC', 'USD Coin', ['USDCOIN']),
  coin('SOL', 'Solana'),
  coin('BNB', 'BNB', ['BNB CHAIN', 'BNB SMART CHAIN', 'BINANCE COIN', 'BSC']),
  coin('XRP', 'XRP', ['RIPPLE']),
  coin('TRX', 'Tron', ['TRON']),
  coin('TON', 'Toncoin', ['THE OPEN NETWORK', 'GRAM', 'GRAM (PREV. TONCOIN)']),
  coin('XLM', 'Stellar', ['STELLAR LUMENS']),
  coin('LTC', 'Litecoin'),
  coin('DOGE', 'Dogecoin'),
  coin('BCH', 'Bitcoin Cash', ['BITCOINCASH']),
  coin('ADA', 'Cardano'),
  coin('AVAX', 'Avalanche'),
  coin('POL', 'Polygon', ['POLYGON', 'MATIC', 'MATICUSD']),
  coin('INJ', 'Injective'),
  coin('DOT', 'Polkadot'),
  coin('LINK', 'Chainlink'),
  coin('UNI', 'Uniswap'),
  coin('ATOM', 'Cosmos'),
  coin('DAI', 'Dai'),
  coin('TUSD', 'TrueUSD'),
  coin('ETC', 'Ethereum Classic'),
  coin('XMR', 'Monero'),
  coin('ZEC', 'Zcash'),
  coin('DASH', 'Dash'),
  // Additional symbols in the expanded live Markets catalogue.
  coin('APT', 'Aptos'),
  coin('ARB', 'Arbitrum'),
  coin('OP', 'Optimism'),
  coin('ICP', 'Internet Computer'),
  coin('RENDER', 'Render', ['RNDR']),
  coin('FIL', 'Filecoin'),
  coin('HBAR', 'Hedera'),
  coin('STX', 'Stacks'),
  coin('GRT', 'The Graph'),
  coin('IMX', 'Immutable', ['IMMUTABLE X']),
  coin('LDO', 'Lido DAO'),
  coin('SEI', 'Sei'),
  coin('ALGO', 'Algorand'),
  coin('AAVE', 'Aave'),
  coin('NEAR', 'NEAR Protocol'),
  coin('SUI', 'Sui'),
  coin('SHIB', 'Shiba Inu', ['SHIBA INU']),
  coin('PEPE', 'Pepe'),
  coin('CRV', 'Curve DAO'),
  coin('SUSHI', 'SushiSwap', ['SUSHI SWAP']),
  coin('MKR', 'Maker', ['MAKER DAO']),
  coin('SNX', 'Synthetix', ['SYNTHETIX NETWORK TOKEN']),
  coin('SAND', 'The Sandbox'),
  coin('MANA', 'Decentraland'),
  coin('VET', 'VeChain', ['VECHAIN']),
  coin('EOS', 'EOS'),
  coin('NEO', 'NEO'),
  coin('XTZ', 'Tezos'),
  coin('ONE', 'Harmony', ['HARMONY ONE']),
  coin('HOT', 'Holo', ['HOLO TOKEN']),
  coin('CHZ', 'Chiliz', ['CHILIZ']),
  coin('ENJ', 'Enjin Coin', ['ENJIN']),
  coin('BAT', 'Basic Attention Token'),
  coin('ZIL', 'Zilliqa'),
  coin('WAVES', 'Waves'),
  coin('KSM', 'Kusama'),
  coin('AXS', 'Axie Infinity'),
  coin('FTM', 'Fantom'),
  coin('IOTA', 'IOTA'),
  coin('KAVA', 'Kava'),
  coin('RUNE', 'THORChain', ['THOR CHAIN']),
];

const ASSET_BY_TICKER: Record<string, CryptoAssetInfo> = Object.fromEntries(
  CRYPTO_ASSETS.flatMap(asset => [asset.ticker, ...asset.aliases]
    .map(alias => alias.toUpperCase())
    .filter(alias => /^[A-Z0-9]+$/.test(alias))
    .map(alias => [alias, asset])),
);

/** Uppercase, punctuation collapsed to single spaces. */
function normalizeToken(value: unknown): string {
  return String(value ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

function compact(value: string): string {
  return value.replace(/ /g, '');
}

/**
 * Finds the coin a single admin-authored field names, if any.
 *
 * Matching is token based — "SOLA NA" must NOT be read as SOL by substring, and
 * "BITCOIN CASH" must beat the shorter "BITCOIN" — so the longest alias that
 * matches a whole token (or the whole compact string) wins.
 */
function matchCoin(raw: unknown): CryptoAssetInfo | null {
  const text = normalizeToken(raw);
  if (!text) return null;
  const padded = ` ${text} `;
  const compressed = compact(text);
  let best: CryptoAssetInfo | null = null;
  let bestLength = 0;
  for (const asset of CRYPTO_ASSETS) {
    for (const alias of asset.aliases) {
      const a = normalizeToken(alias);
      if (!a) continue;
      const hits = a.includes(' ')
        ? padded.includes(` ${a} `)
        : text.split(' ').includes(a);
      const exactCompact = compressed === compact(a);
      if ((hits || exactCompact) && a.length > bestLength) {
        best = asset;
        bestLength = a.length;
      }
    }
  }
  return best;
}

/** First alphanumeric token of a raw value, when it can stand in as a ticker. */
function firstTickerToken(raw: unknown): string {
  const t = normalizeToken(raw).split(' ')[0] || '';
  return /^[A-Z0-9]{2,10}$/.test(t) && /[A-Z]/.test(t) ? t : '';
}

export interface CryptoAssetInput {
  asset?: unknown;
  network?: unknown;
  label?: unknown;
  id?: unknown;
}

/**
 * Resolves a stored wallet into its precise coin.
 *
 * Order matters: the admin's asset field is the coin they meant; the label is
 * the display name they typed; the network only identifies the coin when both
 * are unhelpful (e.g. asset "SOLA NA" on network "SOL" is Solana). The pair
 * (USDT, TRC20) resolves to USDT — never TRX — because the asset is checked
 * before the network.
 */
export function resolveCryptoAsset(input: CryptoAssetInput): ResolvedCryptoAsset {
  const fromAsset = matchCoin(input.asset);
  if (fromAsset) return { ticker: fromAsset.ticker, name: fromAsset.name, icon: fromAsset.icon, known: true };
  const fromLabel = matchCoin(input.label);
  if (fromLabel) return { ticker: fromLabel.ticker, name: fromLabel.name, icon: fromLabel.icon, known: true };
  const fromNetwork = matchCoin(input.network);
  if (fromNetwork) return { ticker: fromNetwork.ticker, name: fromNetwork.name, icon: fromNetwork.icon, known: true };

  const ticker = firstTickerToken(input.asset) || firstTickerToken(input.label) || firstTickerToken(input.network);
  const rawName = String(input.label || input.asset || input.network || '').trim();
  return {
    ticker: ticker || 'CRYPTO',
    name: rawName || ticker || 'Crypto',
    icon: CRYPTO_FALLBACK_ICON,
    known: false,
  };
}

/** The asset registry entry for an exact ticker, if it is known. */
export function cryptoAssetByTicker(ticker: unknown): CryptoAssetInfo | undefined {
  const normalized = String(ticker ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return ASSET_BY_TICKER[normalized];
}

/** "trc20" / "Trc20" / "TRC-20" → "TRC20"; "BTC" → "BTC"; long names kept. */
export function displayCryptoNetwork(network: unknown): string {
  const raw = String(network ?? '').trim();
  if (!raw) return '';
  const squeezed = raw.toUpperCase().replace(/[-_ ]+/g, '');
  if (/^(TRC|ERC|BEP|SPL|BEP)20$/.test(squeezed)) return squeezed;
  if (/^[A-Za-z0-9]{1,6}$/.test(raw)) return raw.toUpperCase();
  return raw;
}

/**
 * The tile / list title for a deposit wallet. Always carries the real ticker:
 * "Bitcoin (BTC)", "Tether (USDT) · TRC20", "Solana (SOL)", "XRP".
 * The network suffix is only shown when it adds information beyond the ticker.
 */
export function cryptoAssetTitle(asset: ResolvedCryptoAsset, network?: unknown): string {
  const net = displayCryptoNetwork(network);
  if (!asset.known) {
    const raw = String(asset.name || '').trim().toUpperCase() === 'CRYPTO' ? '' : String(asset.name || '').trim();
    return raw || net || 'Crypto';
  }
  const base = asset.name && asset.name.toUpperCase() !== asset.ticker
    ? `${asset.name} (${asset.ticker})`
    : asset.ticker;
  if (net && net.toUpperCase() !== asset.ticker && net.toUpperCase() !== asset.name.toUpperCase()) {
    return `${base} · ${net}`;
  }
  return base;
}

/**
 * The short "send this" label inside the deposit panel: "BTC", "USDT (TRC20)",
 * "ETH (ERC20)". Network is omitted when it is simply the coin's own chain.
 */
export function cryptoTransferTitle(asset: ResolvedCryptoAsset, network?: unknown): string {
  const net = displayCryptoNetwork(network);
  if (!asset.known) return [asset.name, net].filter(Boolean).join(' ') || 'crypto';
  return net && net.toUpperCase() !== asset.ticker ? `${asset.ticker} (${net})` : asset.ticker;
}

/**
 * The sentence for the deposit disclaimer: network is only appended when it is
 * not the coin's own chain ("Send only USDT on TRC20", "Send only BTC").
 */
export function cryptoSendOnly(asset: ResolvedCryptoAsset, network?: unknown): string {
  const net = displayCryptoNetwork(network);
  if (!asset.known) {
    return [asset.name, net].filter(Boolean).join(' · ') || 'the selected asset';
  }
  if (net && net.toUpperCase() !== asset.ticker && net.toUpperCase() !== asset.name.toUpperCase()) {
    return `${asset.ticker} on ${net}`;
  }
  return asset.ticker;
}
