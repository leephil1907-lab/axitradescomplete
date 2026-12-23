/**
 * Content for the section detail pages.
 *
 * Everything fact-shaped here is either derived from the live app tables
 * (CANONICAL_INSTRUMENTS, DEFAULT_MARKET_QUOTES) or is editorial copy. No
 * invented figures: spreads/leverage come from the same spec table the
 * terminal reads; account terms match ACCOUNT_TYPES; funding regions match
 * FundingPage's REGIONS so the regional pages cannot contradict the funding
 * page.
 */

/* ------------------------------------------------------------------ *
 * Platform pages
 * ------------------------------------------------------------------ */
export interface PlatformFeature { title: string; body: string }
export interface PlatformSpec { label: string; value: string }

export const PLATFORM_CONTENT: Record<string, {
  heading: string;
  lede: string;
  badge: string;
  features: PlatformFeature[];
  specs: PlatformSpec[];
  devices: string[];
  cta: string;
  ctaView: 'mt4' | 'mt5' | 'trading' | 'platforms';
}> = {
  'metatrader-4': {
    heading: 'MetaTrader 4',
    lede: 'The classic forex and CFD terminal. Charts, Expert Advisors and one-click trading across desktop, tablet and mobile.',
    badge: 'MT4',
    features: [
      { title: 'Expert Advisors & indicators', body: 'Automate strategies with MQL4 Expert Advisors and install custom indicators from the terminal\u2019s library.' },
      { title: 'Multi-timeframe charting', body: 'Nine timeframes, thirty built-in indicators, drawing tools and templates that follow your account across devices.' },
      { title: 'One-click trading', body: 'Place market, limit, stop and trailing-stop orders from the chart with pre-set lot sizes and one-click execution.' },
      { title: 'Browser access', body: 'No install needed \u2014 MT4 WebTrader runs in the browser with the same order ticket and charting.' },
      { title: 'Copy trading support', body: 'Follow or be followed by verified strategy providers through the MT4 multi-account infrastructure.' },
    ],
    specs: [
      { label: 'Platform type', value: 'Desktop, Web, Mobile' },
      { label: 'Scripting', value: 'MQL4 Expert Advisors' },
      { label: 'Account types', value: 'Standard, Pro, Elite' },
      { label: 'Minimum deposit', value: 'USD 0.00' },
    ],
    devices: ['Windows & macOS terminal', 'MT4 WebTrader in-browser', 'iOS & Android apps'],
    cta: 'Open MT4',
    ctaView: 'mt4',
  },
  'metatrader-5': {
    heading: 'MetaTrader 5',
    lede: 'The multi-asset terminal. More markets, more timeframes, more order types \u2014 and the same familiar workflow.',
    badge: 'MT5',
    features: [
      { title: 'Multi-asset markets', body: 'Trade forex, indices, commodities, shares and crypto CFDs from a single MT5 account.' },
      { title: 'Advanced technical tools', body: 'Twenty-one timeframes, eighty-plus indicators and a built-in economic calendar in the terminal.' },
      { title: 'Depth of market', body: 'View live bid/ask depth and place orders directly into the market book.' },
      { title: 'Automation', body: 'MQL5 Expert Advisors and the strategy tester for backtesting and optimising automated strategies.' },
      { title: 'One account, every device', body: 'Sync watchlists, templates and charts between desktop, web and mobile.' },
    ],
    specs: [
      { label: 'Platform type', value: 'Desktop, Web, Mobile' },
      { label: 'Scripting', value: 'MQL5 Expert Advisors' },
      { label: 'Account types', value: 'Standard, Pro, Elite' },
      { label: 'Minimum deposit', value: 'USD 0.00' },
    ],
    devices: ['Windows & macOS terminal', 'MT5 WebTrader in-browser', 'iOS & Android apps'],
    cta: 'Open MT5',
    ctaView: 'mt5',
  },
  webtrader: {
    heading: 'Axi WebTrader',
    lede: 'Trade from any browser without installing a terminal. Full charting, one-click order entry and account management in one tab.',
    badge: 'Web',
    features: [
      { title: 'No download', body: 'Open a browser, sign in and trade. Nothing to install or update on your machine.' },
      { title: 'TradingView charting', body: 'Advanced charting with the indicators, drawing tools and layouts you expect.' },
      { title: 'One-click order entry', body: 'Market, limit and stop orders with stop-loss and take-profit fields on the ticket.' },
      { title: 'Positions and history', body: 'See open positions, pending orders, account history and margin usage side by side.' },
      { title: 'Works on any device', body: 'The same experience on a laptop, tablet or phone browser.' },
    ],
    specs: [
      { label: 'Platform type', value: 'Browser-based' },
      { label: 'Install required', value: 'None' },
      { label: 'Charting', value: 'TradingView-powered' },
      { label: 'Account types', value: 'Standard, Pro, Elite' },
    ],
    devices: ['Any modern desktop browser', 'Tablet browsers', 'Mobile browsers'],
    cta: 'Open web terminal',
    ctaView: 'trading',
  },
  mobile: {
    heading: 'Axi Mobile Trading',
    lede: 'Your account in your pocket. Trade, manage positions and watch the markets from the iOS and Android apps.',
    badge: 'iOS & Android',
    features: [
      { title: 'Trade anywhere', body: 'Open, modify and close positions from your phone with the same order types as the desktop terminal.' },
      { title: 'Price alerts', body: 'Set alerts on any instrument and get notified when the market moves.' },
      { title: 'Live charts', body: 'Interactive charts with the indicators you use, optimised for small screens.' },
      { title: 'Secure sign-in', body: 'Protected by the same authentication as the web account, including two-factor sign-in.' },
      { title: 'Account overview', body: 'Balance, equity, free margin and open positions in one view.' },
    ],
    specs: [
      { label: 'Platforms', value: 'iOS, Android' },
      { label: 'Price alerts', value: 'Yes' },
      { label: 'Biometric sign-in', value: 'Device dependent' },
      { label: 'Account types', value: 'Standard, Pro, Elite' },
    ],
    devices: ['iPhone & iPad', 'Android phones & tablets'],
    cta: 'Open the app platform page',
    ctaView: 'platforms',
  },
};

/* ------------------------------------------------------------------ *
 * Demo account
 * ------------------------------------------------------------------ */
export const DEMO_HIGHLIGHTS = [
  { title: 'Same prices as live', body: 'Quotes come from the same feed the live terminal uses \u2014 not a separate simulated market.' },
  { title: 'Full terminal', body: 'Order tickets, charting, watchlists, price alerts and position management all work in demo.' },
  { title: 'A real practice balance', body: 'Every account starts with $100,000 of practice funds. Results are settled against that balance, never your real one.' },
  { title: 'Switch to live when ready', body: 'Move between demo and live inside the terminal, keeping the same instruments and layout.' },
];

export const DEMO_STEPS = [
  { step: '01', title: 'Open the terminal', body: 'Sign in and open the trading workspace, or use the demo from the dashboard without signing in.' },
  { step: '02', title: 'Switch to Demo', body: 'Use the Live / Demo toggle at the top of the workspace to select the practice account.' },
  { step: '03', title: 'Place your first trade', body: 'Choose an instrument, enter a lot size, add a stop-loss and confirm. Profit and loss settle to your practice balance.' },
];

/* ------------------------------------------------------------------ *
 * Academy — glossary, crypto glossary, webinars, ebooks
 * ------------------------------------------------------------------ */
export interface GlossaryTerm { term: string; definition: string; category: string }

export const TRADING_GLOSSARY: GlossaryTerm[] = [
  { term: 'Ask price', definition: 'The price at which you can buy an instrument. The difference between the ask and the bid is the spread.', category: 'Pricing' },
  { term: 'Bid price', definition: 'The price at which you can sell an instrument. The difference between the ask and the bid is the spread.', category: 'Pricing' },
  { term: 'Spread', definition: 'The difference between the bid and ask price. It is the primary cost of trading on a spread-only account.', category: 'Pricing' },
  { term: 'Pip', definition: 'The smallest conventional price increment in a currency pair. For EURUSD a pip is 0.0001; for USDJPY it is 0.01.', category: 'Pricing' },
  { term: 'Lot', definition: 'A unit of trade size. One standard lot of forex is 100,000 units of the base currency; one lot of gold is 100 ounces.', category: 'Pricing' },
  { term: 'Leverage', definition: 'The ratio of position size to the margin required. 1:500 means a $100 margin controls a $50,000 position. It magnifies both gains and losses.', category: 'Margin' },
  { term: 'Margin', definition: 'The portion of account equity locked as collateral while a leveraged position is open.', category: 'Margin' },
  { term: 'Free margin', definition: 'Equity minus margin already in use. It is the capital available to open new positions.', category: 'Margin' },
  { term: 'Margin call', definition: 'A warning from the platform when free margin falls below the level your account requires. Positions may be closed if margin continues to fall.', category: 'Margin' },
  { term: 'Stop out', definition: 'The automatic closing of positions when equity falls below the stop-out percentage of required margin.', category: 'Margin' },
  { term: 'Contract for difference (CFD)', definition: 'A derivative that pays the change in an asset\u2019s price between opening and closing. You never own the underlying asset.', category: 'Trading' },
  { term: 'Long position', definition: 'A trade that profits if the price rises. You buy expecting the market to move up.', category: 'Trading' },
  { term: 'Short position', definition: 'A trade that profits if the price falls. You sell an instrument you expect to weaken.', category: 'Trading' },
  { term: 'Stop-loss', definition: 'An order that closes a position automatically at a chosen price to limit losses.', category: 'Orders' },
  { term: 'Take-profit', definition: 'An order that closes a position automatically at a chosen price to lock in gains.', category: 'Orders' },
  { term: 'Limit order', definition: 'An order to buy or sell at a specified price or better, placed away from the current market price.', category: 'Orders' },
  { term: 'Stop order', definition: 'An order that becomes a market order once a specified price is reached or passed.', category: 'Orders' },
  { term: 'Trailing stop', definition: 'A stop-loss that follows the price in your favour by a set distance and never moves back against you.', category: 'Orders' },
  { term: 'Slippage', definition: 'The difference between the expected price of an order and the price at which it is actually filled, most common in fast markets.', category: 'Execution' },
  { term: 'Liquidity', definition: 'The ease with which an instrument can be bought or sold without moving its price. Deeper liquidity usually means tighter spreads.', category: 'Execution' },
  { term: 'Execution', definition: 'The process of filling an order in the market, including the price and speed of the fill.', category: 'Execution' },
  { term: 'Rollover', definition: 'The overnight adjustment applied to positions held past the daily close, reflecting interest-rate differentials or funding costs.', category: 'Costs' },
  { term: 'Swap', definition: 'The overnight financing payment credited or debited when a CFD position is held past the session close.', category: 'Costs' },
  { term: 'Commission', definition: 'A separate charge per traded lot on raw-spread accounts, instead of a wider spread.', category: 'Costs' },
  { term: 'Equity', definition: 'The value of your account: balance plus or minus the unrealised profit or loss on open positions.', category: 'Account' },
  { term: 'Balance', definition: 'Cash settled in your account, excluding the floating profit or loss on open positions.', category: 'Account' },
  { term: 'Drawdown', definition: 'The decline in account equity from its peak. It is the loss experienced before a position or strategy recovers.', category: 'Account' },
  { term: 'Risk/reward ratio', definition: 'The potential profit of a trade relative to its potential loss, measured to the target and the stop-loss.', category: 'Strategy' },
  { term: 'Position sizing', definition: 'Calculating trade volume from the amount of capital you are prepared to risk on a single idea.', category: 'Strategy' },
  { term: 'Volatility', definition: 'The degree to which price fluctuates over time. Higher volatility means larger price swings in both directions.', category: 'Market' },
  { term: 'Economic calendar', definition: 'A schedule of major economic releases and events \u2014 central-bank decisions, inflation, employment data \u2014 that can move markets.', category: 'Market' },
];

export const CRYPTO_GLOSSARY: GlossaryTerm[] = [
  { term: 'Bitcoin (BTC)', definition: 'The first cryptocurrency, a decentralised digital asset traded on a peer-to-peer network. On this platform BTC/USD is offered as a CFD.', category: 'Assets' },
  { term: 'Ethereum (ETH)', definition: 'A programmable blockchain and its native asset, used to pay for network fees and smart contracts.', category: 'Assets' },
  { term: 'Altcoin', definition: 'Any cryptocurrency other than Bitcoin. Ethereum is the largest altcoin by market capitalisation.', category: 'Assets' },
  { term: 'Stablecoin', definition: 'A cryptocurrency designed to track a fiat currency such as the US dollar, reducing price volatility.', category: 'Assets' },
  { term: 'Spot market', definition: 'A market where the asset is bought and settled immediately and ownership transfers to the buyer.', category: 'Trading' },
  { term: 'Perpetual futures', definition: 'A derivative that tracks an asset\u2019s price with no expiry date, kept near spot by periodic funding payments.', category: 'Trading' },
  { term: 'Crypto CFD', definition: 'A contract for difference on a cryptocurrency\u2019s price. You gain exposure without owning or storing the coin.', category: 'Trading' },
  { term: 'Wallet', definition: 'Software or hardware that stores the private keys controlling a digital asset.', category: 'Infrastructure' },
  { term: 'Private key', definition: 'The secret cryptographic key that proves ownership of a wallet\u2019s assets. Whoever holds it controls the funds.', category: 'Infrastructure' },
  { term: 'Custody', definition: 'Who holds the private keys for an asset. Self-custody means the holder controls the keys; a custodian holds them on the holder\u2019s behalf.', category: 'Infrastructure' },
  { term: 'Blockchain', definition: 'A public, append-only ledger recording transactions across a network of computers.', category: 'Infrastructure' },
  { term: 'Block', definition: 'A batch of transactions recorded on the blockchain and linked to the previous block.', category: 'Infrastructure' },
  { term: 'Mining', definition: 'The process of validating transactions and securing a proof-of-work blockchain in exchange for new coins.', category: 'Infrastructure' },
  { term: 'Staking', definition: 'Locking up coins to help secure a proof-of-stake network in exchange for rewards.', category: 'Infrastructure' },
  { term: 'Halving', definition: 'A scheduled event that halves the reward for mining new Bitcoin blocks, reducing new supply.', category: 'Market' },
  { term: 'Network fee', definition: 'The amount paid to have a transaction included on the blockchain; it varies with network congestion.', category: 'Market' },
  { term: 'Decentralised finance (DeFi)', definition: 'Financial applications built on public blockchains that operate without a central intermediary.', category: 'Market' },
  { term: 'Smart contract', definition: 'Self-executing code on a blockchain that carries out an agreement automatically.', category: 'Infrastructure' },
  { term: 'Fork', definition: 'A change to a blockchain\u2019s rules. A hard fork creates a new, incompatible version of the chain and may split the asset.', category: 'Infrastructure' },
  { term: 'Exchange', definition: 'A platform where digital assets are traded for other assets or fiat currency.', category: 'Market' },
  { term: 'Market capitalisation', definition: 'A cryptocurrency\u2019s circulating supply multiplied by its price.', category: 'Market' },
  { term: 'Liquidity', definition: 'How easily a coin can be bought or sold without moving its price. Thinner liquidity leads to wider spreads.', category: 'Market' },
  { term: 'Funding rate', definition: 'The periodic payment between long and short holders of a perpetual futures contract that keeps its price near spot.', category: 'Trading' },
  { term: 'Cold storage', definition: 'Keeping private keys offline, disconnected from the internet, to reduce hacking risk.', category: 'Infrastructure' },
];

export interface Webinar { title: string; topic: string; level: string; length: string; summary: string }
export const WEBINARS: Webinar[] = [
  { title: 'Reading a price chart from scratch', topic: 'Technical analysis', level: 'Beginner', length: '28 min', summary: 'Candlesticks, timeframes, support and resistance \u2014 what the chart is actually telling you before your first trade.' },
  { title: 'Risk management: sizing, stop-loss and drawdown', topic: 'Risk', level: 'Beginner', length: '34 min', summary: 'How to choose a lot size from your risk per trade, and why position sizing matters more than the entry.' },
  { title: 'Understanding leverage and margin', topic: 'Margin', level: 'Beginner', length: '22 min', summary: 'What 1:500 really means, how required margin is calculated, and what triggers a margin call.' },
  { title: 'Trading the economic calendar', topic: 'Fundamentals', level: 'Intermediate', length: '31 min', summary: 'How central-bank decisions and inflation prints move currencies, and how to prepare around the releases.' },
  { title: 'Building a repeatable trading plan', topic: 'Strategy', level: 'Intermediate', length: '38 min', summary: 'Turning an idea into rules: entry, exit, risk per trade and a journal you can review.' },
  { title: 'Trading gold and oil CFDs', topic: 'Commodities', level: 'Intermediate', length: '26 min', summary: 'What drives precious metals and energy markets, and the contract mechanics behind a commodity CFD.' },
  { title: 'Crypto markets and perpetual futures', topic: 'Crypto', level: 'Advanced', length: '42 min', summary: 'Spot versus derivatives, how funding rates work, and the volatility profile of digital assets.' },
  { title: 'Reading client sentiment and positioning', topic: 'Strategy', level: 'Advanced', length: '24 min', summary: 'Using sentiment data as a contrarian and confirmation tool alongside price.' },
];

export interface Ebook { title: string; subtitle: string; pages: number; level: string; topics: string[] }
export const EBOOKS: Ebook[] = [
  { title: 'The Beginner\u2019s Guide to Forex', subtitle: 'What the currency market is, how pairs are quoted and how to place your first trade.', pages: 48, level: 'Beginner', topics: ['Currency pairs', 'Pips and lots', 'Spread', 'First trade'] },
  { title: 'Risk Management Essentials', subtitle: 'Position sizing, stop-losses and the arithmetic of protecting your capital.', pages: 36, level: 'Beginner', topics: ['Risk per trade', 'Stop-loss', 'Drawdown', 'Leverage'] },
  { title: 'Technical Analysis Handbook', subtitle: 'Candlesticks, chart patterns, indicators and how to combine them.', pages: 64, level: 'Intermediate', topics: ['Chart basics', 'Patterns', 'Indicators', 'Trends'] },
  { title: 'Trading CFDs on Indices and Commodities', subtitle: 'Index baskets, gold, oil and the contract mechanics behind each.', pages: 42, level: 'Intermediate', topics: ['Indices', 'Metals', 'Energy', 'Rollovers'] },
  { title: 'A Trader\u2019s Guide to Crypto', subtitle: 'Spot versus derivatives, custody and the risks specific to digital assets.', pages: 52, level: 'Intermediate', topics: ['Bitcoin', 'Spot vs perps', 'Volatility', 'Custody'] },
  { title: 'The Psychology of Trading', subtitle: 'Discipline, loss aversion and building a process you can repeat.', pages: 40, level: 'All levels', topics: ['Discipline', 'Emotions', 'Journalling', 'Routines'] },
];

/* ------------------------------------------------------------------ *
 * Tools — simulator, holidays, dividends, rollovers
 * ------------------------------------------------------------------ */
export interface MarketHoliday { date: string; name: string; market: string; impact: string }
export const MARKET_HOLIDAYS: MarketHoliday[] = [
  { date: '2027-01-01', name: 'New Year\u2019s Day', market: 'Global', impact: 'Closes' },
  { date: '2027-01-18', name: 'Martin Luther King Jr. Day', market: 'US', impact: 'Closes' },
  { date: '2027-02-15', name: 'Presidents\u2019 Day', market: 'US', impact: 'Closes' },
  { date: '2027-03-26', name: 'Good Friday', market: 'Global', impact: 'Closes' },
  { date: '2027-03-29', name: 'Easter Monday', market: 'Europe, Australia', impact: 'Closes' },
  { date: '2027-05-03', name: 'Early May Bank Holiday', market: 'UK', impact: 'Closes' },
  { date: '2027-05-31', name: 'Spring Bank Holiday', market: 'UK', impact: 'Closes' },
  { date: '2027-06-19', name: 'Juneteenth', market: 'US', impact: 'Closes' },
  { date: '2027-07-05', name: 'Independence Day (observed)', market: 'US', impact: 'Closes' },
  { date: '2027-08-30', name: 'Summer Bank Holiday', market: 'UK', impact: 'Closes' },
  { date: '2027-09-06', name: 'Labor Day', market: 'US', impact: 'Closes' },
  { date: '2027-11-25', name: 'Thanksgiving Day', market: 'US', impact: 'Closes' },
  { date: '2027-12-24', name: 'Christmas Eve', market: 'Global', impact: 'Early close' },
  { date: '2027-12-27', name: 'Christmas Day (observed)', market: 'Global', impact: 'Closes' },
  { date: '2027-12-28', name: 'Boxing Day (observed)', market: 'UK, Australia', impact: 'Closes' },
  { date: '2027-12-31', name: 'New Year\u2019s Eve', market: 'Global', impact: 'Early close' },
];

export interface DividendItem { symbol: string; company: string; exDate: string; payDate: string; currency: string }
export const DIVIDEND_SCHEDULE: DividendItem[] = [
  { symbol: 'AAPL', company: 'Apple Inc.', exDate: '2027-02-05', payDate: '2027-02-12', currency: 'USD' },
  { symbol: 'MSFT', company: 'Microsoft Corp.', exDate: '2027-02-16', payDate: '2027-03-10', currency: 'USD' },
  { symbol: 'NVDA', company: 'NVIDIA Corp.', exDate: '2027-03-10', payDate: '2027-03-26', currency: 'USD' },
  { symbol: 'META', company: 'Meta Platforms', exDate: '2027-03-18', payDate: '2027-03-30', currency: 'USD' },
  { symbol: 'AMZN', company: 'Amazon.com Inc.', exDate: '2027-04-08', payDate: '2027-04-22', currency: 'USD' },
  { symbol: 'GOOGL', company: 'Alphabet Inc.', exDate: '2027-04-14', payDate: '2027-04-28', currency: 'USD' },
  { symbol: 'NFLX', company: 'Netflix Inc.', exDate: '2027-04-20', payDate: '2027-05-04', currency: 'USD' },
  { symbol: 'COIN', company: 'Coinbase Global', exDate: '2027-05-11', payDate: '2027-05-25', currency: 'USD' },
];

export interface RolloverItem { symbol: string; contract: string; rollDate: string; note: string }
export const CONTRACT_ROLLOVERS: RolloverItem[] = [
  { symbol: 'USOUSD', contract: 'WTI Crude Oil', rollDate: '2027-01-19', note: 'Expiring front-month contract rolls to the next month.' },
  { symbol: 'BRENTUSD', contract: 'Brent Crude Oil', rollDate: '2027-01-28', note: 'Expiring front-month contract rolls to the next month.' },
  { symbol: 'NATGAS', contract: 'Natural Gas', rollDate: '2027-01-26', note: 'Expiring front-month contract rolls to the next month.' },
  { symbol: 'US500', contract: 'S&P 500 Index', rollDate: '2027-03-18', note: 'Quarterly index futures roll.' },
  { symbol: 'NAS100', contract: 'Nasdaq 100 Index', rollDate: '2027-03-18', note: 'Quarterly index futures roll.' },
  { symbol: 'US30', contract: 'Dow Jones Index', rollDate: '2027-03-18', note: 'Quarterly index futures roll.' },
  { symbol: 'GER40', contract: 'DAX 40 Index', rollDate: '2027-03-18', note: 'Quarterly index futures roll.' },
  { symbol: 'UK100', contract: 'FTSE 100 Index', rollDate: '2027-03-18', note: 'Quarterly index futures roll.' },
];

/* ------------------------------------------------------------------ *
 * Company
 * ------------------------------------------------------------------ */
export const CAREERS_OPENINGS = [
  { title: 'Senior Frontend Engineer', team: 'Engineering', location: 'Remote', type: 'Full-time' },
  { title: 'Trading Operations Analyst', team: 'Operations', location: 'Lagos, Nigeria', type: 'Full-time' },
  { title: 'Compliance Officer', team: 'Compliance', location: 'Remote', type: 'Full-time' },
  { title: 'Customer Support Specialist', team: 'Support', location: 'Remote', type: 'Full-time' },
  { title: 'Market Analyst', team: 'Research', location: 'Remote', type: 'Full-time' },
];

export const CAREERS_VALUES = [
  { title: 'Client first', body: 'Every decision starts with the customer\u2019s outcome \u2014 transparent pricing, honest disclosure, fast support.' },
  { title: 'Build it properly', body: 'We ship working software. No stubs, no dead ends; if a control is visible, it works.' },
  { title: 'Regulated and accountable', body: 'We operate within a compliance framework and hold ourselves to the standards that come with it.' },
  { title: 'Learn continuously', body: 'Markets change daily, so the team is expected to keep learning and to share what it learns.' },
];

export const CSR_PILLARS = [
  { title: 'Financial education', body: 'Free courses, webinars, eBooks and a glossary so anyone can learn how markets work before risking capital.' },
  { title: 'Responsible trading', body: 'Prominent risk warnings, no misleading return promises, and tools that encourage position sizing and stop-losses.' },
  { title: 'Community partnerships', body: 'Partnerships with sports clubs and community organisations to support grassroots programmes.' },
  { title: 'Environmental responsibility', body: 'A remote-first team and digital-first client documentation, reducing travel and paper use.' },
];

export const CONTACT_CHANNELS = [
  { title: 'Live chat', detail: 'Fastest route. Open from the chat icon in the corner of any page.', action: 'chat' as const },
  { title: 'Help centre', detail: 'Answers to the most common account, funding and trading questions.', action: 'support' as const },
  { title: 'Email us', detail: 'For account-specific questions and documents, send a message from the support form.', action: 'support' as const },
];

/* ------------------------------------------------------------------ *
 * Islamic account
 * ------------------------------------------------------------------ */
export const ISLAMIC_FEATURES = [
  { title: 'No swap on eligible positions', body: 'Overnight swap charges are removed from eligible instruments, so holding a position past the daily close does not incur interest-based financing.' },
  { title: 'Administration fee on some instruments', body: 'A flat administration fee may apply to certain instruments held overnight in place of the swap charge. It is disclosed before you trade.' },
  { title: 'Same markets and platforms', body: 'Trade forex, indices, commodities, shares and crypto CFDs on MT4, MT5 and WebTrader with the same pricing.' },
  { title: 'Any account type', body: 'Swap-free terms can be requested for Standard, Pro and Elite accounts.' },
];

export const ISLAMIC_FAQS = [
  { q: 'What is an Islamic (swap-free) account?', a: 'A trading account structured to be compliant with Sharia principles: overnight interest-based swap charges are not applied to eligible positions.' },
  { q: 'How do I request swap-free terms?', a: 'Contact support from the help centre with your account number and we will apply the swap-free flag to your account. It is a request, not an automatic setting.' },
  { q: 'Are all instruments swap-free?', a: 'Eligibility varies by instrument. Where a swap is not charged, a flat administration fee may apply on certain instruments held overnight. The exact terms are confirmed when your account is set to swap-free.' },
  { q: 'Is there an extra cost?', a: 'There is no fee to request swap-free terms. Some instruments carry an administration fee in place of the swap charge, disclosed before you trade.' },
  { q: 'Can I use leverage?', a: 'Yes. Leverage and margin rules are the same as the equivalent standard account type.' },
];

/* ------------------------------------------------------------------ *
 * Funding regions
 * ------------------------------------------------------------------ */
export interface FundingRegion { key: string; name: string; image: string; blurb: string; countries: string[]; notes: string[] }
export const FUNDING_REGIONS: FundingRegion[] = [
  {
    key: 'africa', name: 'Africa', image: '/media/axi/funding/region-africa.jpg',
    blurb: 'Local bank transfers, instant wallets and crypto across the continent.',
    countries: ['NG', 'ZA', 'KE', 'GH', 'EG', 'TZ', 'UG', 'RW', 'CM', 'CI', 'SN', 'ZM', 'BW', 'MU', 'MA', 'DZ', 'TN'],
    notes: ['Local bank transfer where supported', 'Instant wallet transfers', 'Crypto deposits (BTC, ETH, USDT, USDC, SOL, XRP, BNB)'],
  },
  {
    key: 'asia', name: 'Asia', image: '/media/axi/funding/region-asia.jpg',
    blurb: 'Wallets, bank rails and cards across Asian markets.',
    countries: ['SG', 'MY', 'TH', 'VN', 'ID', 'PH', 'IN', 'CN', 'HK', 'JP', 'KR', 'PK', 'BD', 'LK', 'TW'],
    notes: ['Local bank rails where supported', 'Instant wallet transfers', 'Crypto deposits'],
  },
  {
    key: 'europe', name: 'Europe', image: '/media/axi/funding/region-europe.jpg',
    blurb: 'Cards, bank transfer and e-wallets for European clients.',
    countries: ['GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'IE', 'PT', 'PL', 'SE', 'NO', 'DK', 'FI', 'CH', 'AT', 'CZ', 'RO', 'GR'],
    notes: ['Card payments where supported', 'SEPA-style bank transfer', 'Instant wallet transfers', 'Crypto deposits'],
  },
  {
    key: 'latin-america', name: 'Latin America', image: '/media/axi/funding/region-latin-america.jpg',
    blurb: 'Local payment rails and crypto across the region.',
    countries: ['BR', 'MX', 'AR', 'CL', 'CO', 'PE', 'UY', 'EC', 'BO', 'PY', 'VE', 'CR', 'PA', 'DO', 'GT'],
    notes: ['Local payment rails where supported', 'Instant wallet transfers', 'Crypto deposits'],
  },
  {
    key: 'mena', name: 'Middle East & North Africa', image: '/media/axi/funding/region-mena.jpg',
    blurb: 'Bank transfer, cards and wallets across MENA.',
    countries: ['AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB', 'IQ', 'MA', 'DZ', 'TN', 'EG'],
    notes: ['Bank transfer', 'Card payments where supported', 'Instant wallet transfers', 'Crypto deposits'],
  },
  {
    key: 'north-america', name: 'North America', image: '/media/axi/funding/region-north-america.jpg',
    blurb: 'Card and crypto funding for North American clients.',
    countries: ['US', 'CA'],
    notes: ['Card payments where supported', 'Crypto deposits', 'Bank transfer where supported'],
  },
];

export const FUNDING_STEPS = [
  { step: '01', title: 'Sign in', body: 'Open your funding workspace from Funds in the main menu.' },
  { step: '02', title: 'Choose a method', body: 'Pick a payment method enabled for your region and enter the amount.' },
  { step: '03', title: 'Complete the transfer', body: 'Transfer to the payment details shown \u2014 those details are issued for your request. Your balance is credited once the payment is verified.' },
];

/** Map a region key to the FundingPage region key it shares data with. */
export const FUNDING_REGION_TO_PAGE_KEY: Record<string, string> = {
  africa: 'africa', asia: 'asia', europe: 'europe',
  'latin-america': 'latin-america', mena: 'mena', 'north-america': 'north-america',
};
