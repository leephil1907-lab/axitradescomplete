export type ViewType = 'cfds' | 'perpetuals' | 'spot' | 'home' | 'markets' | 'trading' | 'assets' | 'login' | 'platforms' | 'accounts' | 'tools' | 'about' | 'funds' | 'select' | 'blog' | 'support' | 'legal' | 'dashboard' | 'academy' | 'admin' | 'settings' | 'quick_deposit' | 'partners' | 'promotions' | 'forex_vps' | 'economic_calendar' | 'deposit' | 'profile' | 'funding_history' | 'mt4' | 'mt5' | 'webtrade' | 'copy_trading' | 'fees' | 'getting_started' | 'bot';
export type DisplayCurrency = 'USD' | 'EUR' | 'GBP';

export type KYCStatus = 'NOT_STARTED' | 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface UserPaymentMethod {
  id: string;
  userId: string;
  type: 'bank_wire' | 'skrill' | 'neteller' | 'crypto_wallet' | 'card';
  title: string;
  isDefault?: boolean;
  createdAt: string;
  updatedAt?: string;
  details: {
    bankName?: string;
    accountHolder?: string;
    accountNumber?: string;
    iban?: string;
    swiftBic?: string;
    routingNumber?: string;
    bankCountry?: string;
    walletEmail?: string;
    accountId?: string;
    cryptoAsset?: 'BTC' | 'ETH' | 'USDT' | 'USDC' | 'SOL';
    network?: string;
    walletAddress?: string;
    cardLast4?: string;
    cardBrand?: string;
    expiryMonth?: string;
    expiryYear?: string;
    instructions?: string;
  };
}

export interface CanonicalInstrument {
  id: string;
  symbol: string;
  displaySymbol: string;
  name: string;
  assetClass: 'Forex' | 'Crypto' | 'Commodities' | 'Indices' | 'Shares';
  provider: 'Finnhub' | 'Binance' | 'Kraken' | 'Coinbase' | 'CoinGecko' | 'Alpha Vantage' | 'Yahoo Finance';
  providerSymbol: string;
  currency: string;
  exchange: string;
  pipSize: number;
  lotSize: number;
  minVolume: number;
  maxLeverage: string;
}

export interface LedgerTransaction {
  id: string;
  userId: string;
  userEmail: string;
  userName?: string;
  amount: number;
  currency: string;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'TRADE_PNL' | 'FEE' | 'BONUS' | 'ADJUSTMENT';
  source: 'STRIPE' | 'CRYPTO_TRANSFER' | 'BANK_WIRE' | 'SKRILL' | 'NETELLER' | 'ADMIN_ADJUSTMENT' | 'INTERNAL';
  status: 'PENDING_PAYMENT' | 'PAYMENT_CONFIRMED' | 'PENDING_ADMIN_REVIEW' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  createdAt: string;
  updatedAt: string;
  approvedBy?: string;
  approvedAt?: string;
  adminNote?: string;
  externalReference?: string;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  receiptProofUrl?: string;
  destinationDetails?: Record<string, any>;
}

export interface MarketQuote {
  symbol: string;
  name: string;
  category: 'Forex' | 'Crypto' | 'Commodities' | 'Indices' | 'Shares';
  price: number;
  /** Optional exchange fields; absent values are never treated as live book data. */
  bid?: number;
  ask?: number;
  high?: number;
  low?: number;
  change: number;
  changeAvailable?: boolean;
  bookAvailable?: boolean;
  bidDiff: number;
  askDiff: number;
  spread: number;
  history: number[];
  stale?: boolean;
  status?: 'live' | 'stale' | 'delayed' | 'closed' | 'unavailable';
  lastUpdated?: number;
  source?: string;
  /** Provider-specific freshness window, in milliseconds. */
  maxAgeMs?: number;
}

export interface MasterTrader {
  id: string;
  name: string;
  avatar: string;
  roi: number;
  winRate: number;
  copiers: number;
  riskScore: number;
  profitGraph: number[];
  assetClass: string;
}

export interface TradeOrder {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  entryPrice: number;
  /** Server payloads sometimes expose the fill price under this alias. */
  openPrice?: number;
  currentPrice: number;
  volume: number;
  profit: number;
  timestamp: string;
  sl?: number;
  tp?: number;
}

export interface ClosedPosition {
  id: string;
  symbol: string;
  type: 'BUY' | 'SELL';
  volume: number;
  entryPrice: number;
  exitPrice: number;
  profit: number;
  entryTime: string;
  exitTime: string;
  openPrice?: number;
  closePrice?: number;
  closeTime?: string;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  targetPrice: number;
  condition: 'ABOVE' | 'BELOW';
  direction?: 'ABOVE' | 'BELOW';
  createdAt: string;
  isTriggered: boolean;
  active?: boolean;
}

export interface Transaction {
  id: string;
  type: 'Deposit' | 'Withdraw';
  amount: number;
  method: string;
  refCode?: string;
  proofNote?: string;
  date: string;
  status: 'Pending Verification' | 'Completed' | 'Rejected' | 'Proof Requested';
  account: string;
  user?: string;
  userId?: string;
}

export interface SupportMessage {
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  sources?: Array<{ title: string; uri: string }>;
}

export interface KYCDocument {
  id: string;
  type: 'Passport / National ID' | 'Proof of Address' | 'Bank Statement / Wealth Proof';
  fileName: string;
  fileSize?: string;
  submittedAt: string;
  status: 'Verified' | 'Under Review' | 'Action Required' | 'Not Uploaded';
  reviewStep: 1 | 2 | 3 | 4;
  adminNote?: string;
  refCode: string;
}

export interface ReferralInvite {
  id: string;
  email: string;
  name?: string;
  status: 'Invited' | 'Registered' | 'Funded' | 'Claimed';
  reward: number;
  sentAt: string;
  refCode: string;
  claimed?: boolean;
}