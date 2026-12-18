import type { CanonicalInstrument } from '../types';

/**
 * Additional reference instruments for the public market directory.
 *
 * These rows describe catalogue identities and contract metadata only. They do
 * not seed prices: the server still has to return a positive quote from the
 * named provider before the UI can show a market value.
 */
type ContractOptions = Partial<Pick<CanonicalInstrument, 'pipSize' | 'lotSize' | 'minVolume' | 'maxLeverage'>>;

function crypto(
  symbol: string,
  name: string,
  coinGeckoId: string,
  options: ContractOptions = {},
): CanonicalInstrument {
  const ticker = symbol.replace(/USD$/, '');
  return {
    id: `${symbol.toLowerCase()}-usd`,
    symbol,
    displaySymbol: `${ticker}/USD`,
    name: `${name} CFD`,
    assetClass: 'Crypto',
    provider: 'CoinGecko',
    providerSymbol: coinGeckoId,
    currency: 'USD',
    exchange: 'CoinGecko USD reference',
    pipSize: options.pipSize ?? 0.0001,
    lotSize: options.lotSize ?? 100,
    minVolume: options.minVolume ?? 1,
    maxLeverage: options.maxLeverage ?? '1:20',
  };
}

function forex(
  symbol: string,
  name: string,
  yahooSymbol: string,
  currency: string,
  pipSize = 0.0001,
): CanonicalInstrument {
  const [base, quote] = [symbol.slice(0, 3), symbol.slice(3)];
  return {
    id: `${symbol.toLowerCase()}-fx`,
    symbol,
    displaySymbol: `${base}/${quote}`,
    name: `${name} CFD`,
    assetClass: 'Forex',
    provider: 'Yahoo Finance',
    providerSymbol: yahooSymbol,
    currency,
    exchange: 'FX Spot',
    pipSize,
    lotSize: 100000,
    minVolume: 0.01,
    maxLeverage: '1:200',
  };
}

function index(
  symbol: string,
  displaySymbol: string,
  name: string,
  yahooSymbol: string,
  currency: string,
  exchange: string,
): CanonicalInstrument {
  return {
    id: `${symbol.toLowerCase()}-index`,
    symbol,
    displaySymbol,
    name: `${name} CFD`,
    assetClass: 'Indices',
    provider: 'Yahoo Finance',
    providerSymbol: yahooSymbol,
    currency,
    exchange,
    pipSize: 0.1,
    lotSize: 1,
    minVolume: 0.1,
    maxLeverage: '1:200',
  };
}

function commodity(
  symbol: string,
  displaySymbol: string,
  name: string,
  yahooSymbol: string,
  exchange: string,
  pipSize: number,
  lotSize: number,
): CanonicalInstrument {
  return {
    id: `${symbol.toLowerCase()}-commodity`,
    symbol,
    displaySymbol,
    name: `${name} CFD (front-month futures)`,
    assetClass: 'Commodities',
    provider: 'Yahoo Finance',
    providerSymbol: yahooSymbol,
    currency: 'USD',
    exchange,
    pipSize,
    lotSize,
    minVolume: 0.1,
    maxLeverage: '1:100',
  };
}

function share(
  symbol: string,
  name: string,
  exchange: 'NASDAQ' | 'NYSE',
): CanonicalInstrument {
  return {
    id: symbol.toLowerCase(),
    symbol,
    displaySymbol: symbol,
    name: `${name} Share CFD`,
    assetClass: 'Shares',
    provider: 'Yahoo Finance',
    providerSymbol: symbol,
    currency: 'USD',
    exchange,
    pipSize: 0.01,
    lotSize: 1,
    minVolume: 1,
    maxLeverage: '1:20',
  };
}

export const EXPANDED_INSTRUMENTS: CanonicalInstrument[] = [
  // Additional crypto reference markets. The CoinGecko IDs are the provider
  // identities, not display aliases; see server/coinGecko.ts for the adapter.
  crypto('USDTUSD', 'Tether', 'tether', { pipSize: 0.0001, lotSize: 1000 }),
  crypto('USDCUSD', 'USD Coin', 'usd-coin', { pipSize: 0.0001, lotSize: 1000 }),
  crypto('DAIUSD', 'Dai', 'dai', { pipSize: 0.0001, lotSize: 1000 }),
  crypto('CRVUSD', 'Curve DAO', 'curve-dao-token'),
  crypto('SUSHIUSD', 'SushiSwap', 'sushi'),
  crypto('MKRUSD', 'Maker', 'maker', { pipSize: 0.01, lotSize: 1, minVolume: 0.01 }),
  crypto('SNXUSD', 'Synthetix', 'havven'),
  crypto('SANDUSD', 'The Sandbox', 'the-sandbox', { pipSize: 0.000001, lotSize: 1000000 }),
  crypto('MANAUSD', 'Decentraland', 'decentraland', { pipSize: 0.000001, lotSize: 1000000 }),
  crypto('VETUSD', 'VeChain', 'vechain', { pipSize: 0.000001, lotSize: 1000000 }),
  crypto('EOSUSD', 'EOS', 'eos'),
  crypto('NEOUSD', 'NEO', 'neo', { pipSize: 0.001, lotSize: 10 }),
  crypto('XTZUSD', 'Tezos', 'tezos'),
  crypto('ONEUSD', 'Harmony', 'harmony', { pipSize: 0.00000001, lotSize: 1000000 }),
  crypto('HOTUSD', 'Holo', 'holotoken', { pipSize: 0.00000001, lotSize: 1000000 }),
  crypto('CHZUSD', 'Chiliz', 'chiliz', { pipSize: 0.000001, lotSize: 1000000 }),
  crypto('ENJUSD', 'Enjin Coin', 'enjincoin', { pipSize: 0.000001, lotSize: 1000000 }),
  crypto('BATUSD', 'Basic Attention Token', 'basic-attention-token'),
  crypto('ZILUSD', 'Zilliqa', 'zilliqa', { pipSize: 0.00000001, lotSize: 1000000 }),
  crypto('WAVESUSD', 'Waves', 'waves'),
  crypto('KSMUSD', 'Kusama', 'kusama', { pipSize: 0.001, lotSize: 10 }),
  crypto('AXSUSD', 'Axie Infinity', 'axie-infinity'),
  crypto('FTMUSD', 'Fantom', 'fantom', { pipSize: 0.000001, lotSize: 1000000 }),
  crypto('IOTAUSD', 'IOTA', 'iota', { pipSize: 0.000001, lotSize: 1000000 }),
  crypto('KAVAUSD', 'Kava', 'kava', { pipSize: 0.000001, lotSize: 1000000 }),
  crypto('RUNEUSD', 'THORChain', 'thorchain'),

  // Additional FX reference pairs with explicit Yahoo chart symbols.
  forex('USDMXN', 'US Dollar / Mexican Peso', 'USDMXN=X', 'MXN'),
  forex('USDZAR', 'US Dollar / South African Rand', 'USDZAR=X', 'ZAR'),
  forex('USDSEK', 'US Dollar / Swedish Krona', 'USDSEK=X', 'SEK'),
  forex('EURCHF', 'Euro / Swiss Franc', 'EURCHF=X', 'CHF'),
  forex('GBPCHF', 'British Pound / Swiss Franc', 'GBPCHF=X', 'CHF'),
  forex('AUDCAD', 'Australian Dollar / Canadian Dollar', 'AUDCAD=X', 'CAD'),
  forex('CADCHF', 'Canadian Dollar / Swiss Franc', 'CADCHF=X', 'CHF'),
  forex('NZDCHF', 'New Zealand Dollar / Swiss Franc', 'NZDCHF=X', 'CHF'),

  // Additional commodity futures reference markets.
  commodity('PLATUSD', 'PLATINUM/USD', 'Platinum', 'PL=F', 'COMEX', 0.01, 50),
  commodity('PALLUSD', 'PALLADIUM/USD', 'Palladium', 'PA=F', 'NYMEX', 0.01, 100),
  commodity('COPPERUSD', 'COPPER/USD', 'Copper', 'HG=F', 'COMEX', 0.0001, 25000),
  commodity('SUGARUSD', 'SUGAR/USD', 'Sugar #11', 'SB=F', 'ICE', 0.0001, 112000),
  commodity('COFFEEUSD', 'COFFEE/USD', 'Coffee C', 'KC=F', 'ICE', 0.0001, 37500),
  commodity('COCOAUSD', 'COCOA/USD', 'Cocoa', 'CC=F', 'ICE', 0.01, 10),
  commodity('WHEATUSD', 'WHEAT/USD', 'Wheat', 'ZW=F', 'CBOT', 0.0001, 5000),
  commodity('CORNUSD', 'CORN/USD', 'Corn', 'ZC=F', 'CBOT', 0.0001, 5000),

  // Additional global index reference markets.
  index('AUS200', 'AUS200 (ASX 200)', 'ASX 200 Index', '^AXJO', 'AUD', 'ASX'),
  index('HK50', 'HK50 (Hang Seng)', 'Hang Seng Index', '^HSI', 'HKD', 'HKEX'),
  index('FRA40', 'FRA40 (CAC 40)', 'CAC 40 Index', '^FCHI', 'EUR', 'Euronext Paris'),
  index('JPN225', 'JPN225 (Nikkei 225)', 'Nikkei 225 Index', '^N225', 'JPY', 'Tokyo Stock Exchange'),
  index('IND50', 'IND50 (Sensex)', 'S&P BSE Sensex Index', '^BSESN', 'INR', 'BSE'),
  index('CHN50', 'CHN50 (Shanghai Composite)', 'Shanghai Composite Index', '000001.SS', 'CNY', 'SSE'),
  index('SPA35', 'SPA35 (IBEX 35)', 'IBEX 35 Index', '^IBEX', 'EUR', 'BME'),

  // Additional US-listed share reference markets. These use Yahoo's chart
  // endpoint so they do not depend on a Finnhub key being configured.
  share('GOOG', 'Alphabet Class C', 'NASDAQ'),
  share('JPM', 'JPMorgan Chase', 'NYSE'),
  share('WMT', 'Walmart', 'NYSE'),
  share('XOM', 'Exxon Mobil', 'NYSE'),
  share('UNH', 'UnitedHealth Group', 'NYSE'),
  share('LLY', 'Eli Lilly', 'NYSE'),
  share('ORCL', 'Oracle', 'NYSE'),
  share('CRM', 'Salesforce', 'NYSE'),
  share('ADBE', 'Adobe', 'NASDAQ'),
  share('PYPL', 'PayPal', 'NASDAQ'),
  share('DIS', 'Walt Disney', 'NYSE'),
  share('BA', 'Boeing', 'NYSE'),
];
