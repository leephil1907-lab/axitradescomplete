/**
 * Global payment-method catalogue, taken from Axi's own "Deposits and
 * Withdrawals" tables (Africa, Asia, Europe, Latin America, Middle East &
 * North Africa, North America).
 *
 * Everything here is reference data: the *names*, *currencies*, *limits*,
 * *timing*, brand mark and the region each method is listed for come from the
 * Axi pages fetched on 2026-12-14. Nothing about a receiving account is here —
 * bank details, wallet addresses and e-wallet accounts stay in the database and
 * are only ever written by an administrator. If a method has no administrator
 * account configured, the Funds page shows the method as unavailable rather
 * than inventing where the money should go.
 *
 * The icon files live in /public/payment-methods and are the assets Axi serves
 * from media.axiglobal.net for those rows.
 */

export type PaymentRegion =
  | 'africa'
  | 'asia'
  | 'europe'
  | 'latin-america'
  | 'middle-east-north-africa'
  | 'north-america';

export type PaymentCategory = 'card' | 'bank' | 'wallet' | 'crypto' | 'cash' | 'local';

export interface PaymentMethodCatalogEntry {
  /** Stable id used by the admin editor, the API and the Funds page. */
  id: string;
  /** Name as Axi prints it in the table. */
  name: string;
  category: PaymentCategory;
  /** Brand mark served from /payment-methods/*. */
  icon: string;
  /** Currencies Axi lists for the method, in the order the table shows them. */
  currencies: string[];
  /** Minimum deposit as Axi displays it, e.g. "USD 5". */
  minDeposit: string;
  /** Maximum deposit as Axi displays it. */
  maxDeposit: string;
  /** Time to account as Axi displays it. */
  timeToAccount: string;
  /** Fees as Axi displays it. */
  fees: string;
  /** Regions whose table lists this method. */
  regions: PaymentRegion[];
  /** True when the receiving side is one shared account (bank, e-wallet). */
  needsAccount: boolean;
  /** Short line under the tile name on the Funds page. */
  blurb: string;
  /**
   * Local-bank rows that are really one method with several currencies: this is
   * the currency the row was listed for, so a method can be shown per currency.
   */
  currencyTag?: string;
}

export const PAYMENT_REGION_LABELS: Record<PaymentRegion, string> = {
  africa: 'Africa',
  asia: 'Asia',
  europe: 'Europe',
  'latin-america': 'Latin America',
  'middle-east-north-africa': 'Middle East & North Africa',
  'north-america': 'North America',
};

const ALL_REGIONS: PaymentRegion[] = [
  'africa',
  'asia',
  'europe',
  'latin-america',
  'middle-east-north-africa',
  'north-america',
];

/** Axi's cards are accepted everywhere, in every region's table. */
const CARD_CURRENCIES = ['AED', 'CAD', 'CHF', 'EUR', 'GBP', 'HKD', 'PLN', 'SGD', 'USD', 'ZAR'];
const PAYPAL_CURRENCIES = ['AUD', 'USD', 'SGD', 'CAD', 'HKD', 'EUR', 'GBP'];
const INTL_BANK_CURRENCIES = ['CAD', 'CHF', 'EUR', 'GBP', 'HKD', 'SGD', 'USD'];
const SKRILL_CURRENCIES = ['AED', 'CAD', 'EUR', 'GBP', 'INR', 'USD'];
const NETELLER_CURRENCIES = ['CAD', 'EUR', 'GBP', 'PLN', 'USD'];
const CRYPTO_ASSETS = ['BTC', 'ETH', 'LTC', 'XRP', 'XLM', 'USDT (TRC20)', 'USDT (ERC20)'];

function localBank(id: string, currency: string, min: string, max: string, regions: PaymentRegion[], blurb: string): PaymentMethodCatalogEntry {
  return {
    id,
    name: 'Local Bank Transfer',
    category: 'local',
    icon: '/payment-methods/bank-transfer.svg',
    currencies: [currency],
    minDeposit: min,
    maxDeposit: max,
    timeToAccount: 'Instant',
    fees: 'Free',
    regions,
    needsAccount: true,
    blurb,
    currencyTag: currency,
  };
}

export const PAYMENT_CATALOG: PaymentMethodCatalogEntry[] = [
  {
    id: 'card',
    name: 'Credit/Debit Card',
    category: 'card',
    icon: '/payment-methods/credit-card.svg',
    currencies: CARD_CURRENCIES,
    minDeposit: 'USD 5',
    maxDeposit: 'USD 100,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ALL_REGIONS,
    needsAccount: false,
    blurb: 'Visa and Mastercard, debited instantly in your card currency.',
  },
  {
    id: 'paypal',
    name: 'PayPal',
    category: 'wallet',
    icon: '/payment-methods/paypal.svg',
    currencies: PAYPAL_CURRENCIES,
    minDeposit: 'USD 10',
    maxDeposit: 'USD 10,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ALL_REGIONS,
    needsAccount: true,
    blurb: 'Pay from your PayPal balance or linked bank. Available in selected countries.',
  },
  {
    id: 'bank-transfer',
    name: 'International Bank Transfer',
    category: 'bank',
    icon: '/payment-methods/bank-transfer.svg',
    currencies: INTL_BANK_CURRENCIES,
    minDeposit: 'USD 10',
    maxDeposit: 'USD 1,000,000',
    timeToAccount: '1-3 days',
    fees: 'Free',
    regions: ALL_REGIONS,
    needsAccount: true,
    blurb: 'SWIFT transfer from your bank. Largest limits of any method.',
  },
  localBank('local-bank-zar', 'ZAR', 'USD 5', 'USD 10,000', ['africa'], 'Same-day rand transfer through a South African bank.'),
  localBank('local-bank-ngn', 'NGN', 'USD 5', 'USD 10,000', ['africa'], 'Instant naira transfer through a Nigerian bank.'),
  localBank('local-bank-cny', 'CNY', 'CNY 3,000', 'CNY 50,000', ['asia'], 'Local renminbi transfer through a Chinese bank.'),
  localBank('local-bank-idr', 'IDR', 'IDR 200,000', 'IDR 200,000,000', ['asia'], 'Local rupiah transfer through an Indonesian bank.'),
  localBank('local-bank-krw', 'KRW', 'KRW 15,000', 'KRW 6,500,000', ['asia'], 'Local won transfer through a Korean bank.'),
  localBank('local-bank-myr', 'MYR', 'MYR 50', 'MYR 50,000', ['asia'], 'Local ringgit transfer through a Malaysian bank.'),
  localBank('local-bank-php', 'PHP', 'PHP 2,500', 'PHP 250,000', ['asia'], 'Local peso transfer through a Philippine bank.'),
  localBank('local-bank-thb', 'THB', 'THB 500', 'THB 500,000', ['asia'], 'Local baht transfer through a Thai bank.'),
  localBank('local-bank-vnd', 'VND', 'VND 300,000', 'VND 300,000,000', ['asia'], 'Local dong transfer through a Vietnamese bank.'),
  {
    id: 'mobile-money',
    name: 'Local Mobile Money',
    category: 'local',
    icon: '/payment-methods/mobile-money.svg',
    currencies: ['GHS', 'KES', 'TZS', 'UGX', 'XOF'],
    minDeposit: 'USD 5',
    maxDeposit: 'USD 10,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['africa'],
    needsAccount: true,
    blurb: 'Pay from a mobile money wallet in Ghana, Kenya, Tanzania, Uganda or West Africa.',
  },
  {
    id: 'skrill',
    name: 'Skrill',
    category: 'wallet',
    icon: '/payment-methods/skrill.svg',
    currencies: SKRILL_CURRENCIES,
    minDeposit: 'EUR 5',
    maxDeposit: 'EUR 100,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ALL_REGIONS,
    needsAccount: true,
    blurb: 'Pay from your Skrill wallet in EUR, GBP or USD.',
  },
  {
    id: 'neteller',
    name: 'Neteller',
    category: 'wallet',
    icon: '/payment-methods/neteller.svg',
    currencies: NETELLER_CURRENCIES,
    minDeposit: 'USD 5',
    maxDeposit: 'USD 10,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ALL_REGIONS,
    needsAccount: true,
    blurb: 'Pay from your Neteller wallet in EUR, GBP or USD.',
  },
  {
    id: 'astropay',
    name: 'Astropay',
    category: 'wallet',
    icon: '/payment-methods/astropay.webp',
    currencies: ['USD'],
    minDeposit: 'USD 5',
    maxDeposit: 'USD 10,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['africa', 'asia', 'latin-america'],
    needsAccount: true,
    blurb: 'Pay in USD through Astropay in supported Latin American, Asian and African markets.',
  },
  {
    id: 'crypto',
    name: 'Crypto',
    category: 'crypto',
    icon: '/payment-methods/crypto.svg',
    currencies: CRYPTO_ASSETS,
    minDeposit: 'USD 30',
    maxDeposit: 'USD 250,000',
    timeToAccount: 'Up to 15 minutes',
    fees: 'Free',
    regions: ['africa', 'asia', 'europe', 'latin-america', 'north-america'],
    needsAccount: true,
    blurb: 'Send BTC, ETH, LTC, XRP, XLM or USDT on TRC20/ERC20 to your own receiving address.',
  },
  {
    id: 'p24',
    name: 'Przelewy24',
    category: 'local',
    icon: '/payment-methods/p24.svg',
    currencies: ['PLN'],
    minDeposit: 'PLN 10',
    maxDeposit: 'PLN 55,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['europe'],
    needsAccount: true,
    blurb: 'Polish online bank transfer through Przelewy24.',
  },
  {
    id: 'fasapay',
    name: 'Fasapay',
    category: 'wallet',
    icon: '/payment-methods/fasapay.svg',
    currencies: ['IDR', 'USD'],
    minDeposit: 'USD 5',
    maxDeposit: 'USD 5,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['asia'],
    needsAccount: true,
    blurb: 'Pay in USD or IDR through Fasapay.',
  },
  {
    id: 'alipay',
    name: 'Alipay',
    category: 'wallet',
    icon: '/payment-methods/alipay.png',
    currencies: ['CNY'],
    minDeposit: 'CNY 1,000',
    maxDeposit: 'CNY 30,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['asia'],
    needsAccount: true,
    blurb: 'Pay in renminbi from your Alipay wallet.',
  },
  {
    id: 'qr-hk',
    name: 'Hong Kong QR Payments',
    category: 'local',
    icon: '/payment-methods/qr-payments.svg',
    currencies: ['HKD'],
    minDeposit: 'HKD 30',
    maxDeposit: 'HKD 50,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['asia'],
    needsAccount: true,
    blurb: 'Scan a QR code with your Hong Kong banking app.',
  },
  {
    id: 'qr-sg',
    name: 'Singapore QR Payments',
    category: 'local',
    icon: '/payment-methods/qr-payments.svg',
    currencies: ['SGD'],
    minDeposit: 'SGD 10',
    maxDeposit: 'SGD 200,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['asia'],
    needsAccount: true,
    blurb: 'Scan a QR code with your Singapore banking app.',
  },
  {
    id: 'qr-th',
    name: 'Thailand QR Payments',
    category: 'local',
    icon: '/payment-methods/qr-payments.svg',
    currencies: ['THB'],
    minDeposit: 'THB 500',
    maxDeposit: 'THB 500,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['asia'],
    needsAccount: true,
    blurb: 'Scan a QR code with your Thai banking app.',
  },
  {
    id: 'qr-id',
    name: 'Indonesian QR Payments',
    category: 'local',
    icon: '/payment-methods/qr-payments.svg',
    currencies: ['IDR'],
    minDeposit: 'IDR 100,000',
    maxDeposit: 'IDR 5,000,000',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['asia'],
    needsAccount: true,
    blurb: 'Scan a QR code with your Indonesian banking app.',
  },
  {
    id: 'pix',
    name: 'PIX',
    category: 'local',
    icon: '/payment-methods/pix.svg',
    currencies: ['BRL'],
    minDeposit: 'BRL 53',
    maxDeposit: 'BRL 52,100',
    timeToAccount: 'Instant',
    fees: 'Free',
    regions: ['latin-america'],
    needsAccount: true,
    blurb: 'Instant Brazilian real transfer through PIX.',
  },
  {
    id: 'ted',
    name: 'TED',
    category: 'local',
    icon: '/payment-methods/ted.svg',
    currencies: ['BRL'],
    minDeposit: 'BRL 53',
    maxDeposit: 'BRL 52,100',
    timeToAccount: 'Up to 1 hour',
    fees: 'Free',
    regions: ['latin-america'],
    needsAccount: true,
    blurb: 'Brazilian real transfer through your bank, credited within the hour.',
  },
  {
    id: 'boleto',
    name: 'Boleto',
    category: 'cash',
    icon: '/payment-methods/boleto.svg',
    currencies: ['BRL'],
    minDeposit: 'BRL 53',
    maxDeposit: 'BRL 52,100',
    timeToAccount: 'Up to 24 hours',
    fees: 'Free',
    regions: ['latin-america'],
    needsAccount: true,
    blurb: 'Pay a boleto in Brazilian reals at a bank, lottery agent or online.',
  },
];

export const PAYMENT_CATALOG_BY_ID: Record<string, PaymentMethodCatalogEntry> = Object.fromEntries(
  PAYMENT_CATALOG.map(entry => [entry.id, entry]),
);

/**
 * Legacy ids the app used before the global catalogue existed, mapped onto the
 * catalogue entry that now owns them. Keeps saved admin rows and old links
 * resolving without a migration.
 */
const LEGACY_ALIASES: Record<string, string> = {
  bank: 'bank-transfer',
  banktransfer: 'bank-transfer',
  banktransfer_instant: 'bank-transfer',
  local_bank: 'bank-transfer',
  mobilemoney: 'mobile-money',
  bank_wire: 'bank-transfer',
  bank_instant: 'bank-transfer',
  card_payment: 'card',
  crypto_wallet: 'crypto',
  'local-bank': 'bank-transfer',
  mobile_money: 'mobile-money',
  prudential: 'bank-transfer',
};

export function resolveCatalogId(id: string): string {
  const key = String(id || '').trim().toLowerCase();
  return LEGACY_ALIASES[key] || key;
}

export function catalogEntry(id: string): PaymentMethodCatalogEntry | undefined {
  return PAYMENT_CATALOG_BY_ID[resolveCatalogId(id)];
}

/** Regional grouping for the Funds page selector. */
export const PAYMENT_REGIONS: PaymentRegion[] = ALL_REGIONS;

/**
 * The "global first" order the Funds page uses: methods available in the most
 * regions first, local methods last, so a customer anywhere sees the methods
 * that work for them at the top.
 */
export const GLOBAL_FIRST_ORDER: string[] = [
  'card',
  'crypto',
  'bank-transfer',
  'paypal',
  'skrill',
  'neteller',
  'mobile-money',
  'astropay',
  'p24',
  'alipay',
  'fasapay',
  'pix',
  'ted',
  'boleto',
  'qr-hk',
  'qr-sg',
  'qr-th',
  'qr-id',
  'local-bank-ngn',
  'local-bank-zar',
  'local-bank-cny',
  'local-bank-idr',
  'local-bank-krw',
  'local-bank-myr',
  'local-bank-php',
  'local-bank-thb',
  'local-bank-vnd',
];
