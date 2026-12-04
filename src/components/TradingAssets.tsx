import { useState } from 'react';
import { Search, TrendingUp, TrendingDown, Star } from 'lucide-react';

interface Asset {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  category: 'forex' | 'indices' | 'commodities' | 'crypto' | 'stocks';
  icon: string;
}

const ASSETS: Asset[] = [
  { symbol: 'EUR/USD', name: 'Euro / US Dollar', price: 1.08542, change: 0.00231, changePercent: 0.21, category: 'forex', icon: '🇪🇺' },
  { symbol: 'GBP/USD', name: 'British Pound / US Dollar', price: 1.27341, change: -0.00156, changePercent: -0.12, category: 'forex', icon: '🇬🇧' },
  { symbol: 'USD/JPY', name: 'US Dollar / Japanese Yen', price: 155.842, change: 0.342, changePercent: 0.22, category: 'forex', icon: '🇯🇵' },
  { symbol: 'AUD/USD', name: 'Australian Dollar / US Dollar', price: 0.65234, change: 0.00089, changePercent: 0.14, category: 'forex', icon: '🇦🇺' },
  { symbol: 'USD/CAD', name: 'US Dollar / Canadian Dollar', price: 1.36789, change: -0.00234, changePercent: -0.17, category: 'forex', icon: '🇨🇦' },
  { symbol: 'EUR/GBP', name: 'Euro / British Pound', price: 0.85234, change: 0.00123, changePercent: 0.14, category: 'forex', icon: '🇪🇺' },
  { symbol: 'NZD/USD', name: 'New Zealand Dollar / US Dollar', price: 0.60123, change: -0.00045, changePercent: -0.07, category: 'forex', icon: '🇳🇿' },
  { symbol: 'USD/CHF', name: 'US Dollar / Swiss Franc', price: 0.90234, change: 0.00112, changePercent: 0.12, category: 'forex', icon: '🇨🇭' },
  { symbol: 'US30', name: 'Dow Jones 30', price: 39842.50, change: 124.30, changePercent: 0.31, category: 'indices', icon: '🇺🇸' },
  { symbol: 'US500', name: 'S&P 500', price: 5234.18, change: 18.92, changePercent: 0.36, category: 'indices', icon: '🇺🇸' },
  { symbol: 'NAS100', name: 'NASDAQ 100', price: 18542.30, change: -42.15, changePercent: -0.23, category: 'indices', icon: '🇺🇸' },
  { symbol: 'UK100', name: 'FTSE 100', price: 8234.50, change: 12.30, changePercent: 0.15, category: 'indices', icon: '🇬🇧' },
  { symbol: 'GER40', name: 'DAX 40', price: 18234.70, change: 89.40, changePercent: 0.49, category: 'indices', icon: '🇩🇪' },
  { symbol: 'JPN225', name: 'Nikkei 225', price: 39842.00, change: -123.50, changePercent: -0.31, category: 'indices', icon: '🇯🇵' },
  { symbol: 'AUS200', name: 'ASX 200', price: 7823.40, change: 23.10, changePercent: 0.30, category: 'indices', icon: '🇦🇺' },
  { symbol: 'XAU/USD', name: 'Gold', price: 2342.50, change: 8.20, changePercent: 0.35, category: 'commodities', icon: '🥇' },
  { symbol: 'XAG/USD', name: 'Silver', price: 28.42, change: -0.15, changePercent: -0.52, category: 'commodities', icon: '🥈' },
  { symbol: 'WTI', name: 'Crude Oil WTI', price: 78.92, change: 1.23, changePercent: 1.58, category: 'commodities', icon: '🛢️' },
  { symbol: 'BRENT', name: 'Brent Crude Oil', price: 82.45, change: 1.05, changePercent: 1.29, category: 'commodities', icon: '🛢️' },
  { symbol: 'NATGAS', name: 'Natural Gas', price: 2.45, change: -0.08, changePercent: -3.16, category: 'commodities', icon: '🔥' },
  { symbol: 'COPPER', name: 'Copper', price: 4.52, change: 0.03, changePercent: 0.67, category: 'commodities', icon: '🟤' },
  { symbol: 'BTC/USD', name: 'Bitcoin', price: 67842.50, change: 1242.30, changePercent: 1.86, category: 'crypto', icon: '₿' },
  { symbol: 'ETH/USD', name: 'Ethereum', price: 3542.18, change: 89.42, changePercent: 2.59, category: 'crypto', icon: 'Ξ' },
  { symbol: 'XRP/USD', name: 'Ripple', price: 0.5423, change: -0.0123, changePercent: -2.22, category: 'crypto', icon: '✕' },
  { symbol: 'SOL/USD', name: 'Solana', price: 162.45, change: 8.23, changePercent: 5.34, category: 'crypto', icon: '◎' },
  { symbol: 'DOGE/USD', name: 'Dogecoin', price: 0.1623, change: 0.0045, changePercent: 2.85, category: 'crypto', icon: 'Ð' },
  { symbol: 'AAPL', name: 'Apple Inc.', price: 189.42, change: 2.34, changePercent: 1.25, category: 'stocks', icon: '🍎' },
  { symbol: 'TSLA', name: 'Tesla Inc.', price: 242.18, change: -5.67, changePercent: -2.29, category: 'stocks', icon: '⚡' },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', price: 875.34, change: 12.45, changePercent: 1.44, category: 'stocks', icon: '🟢' },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', price: 185.23, change: 1.89, changePercent: 1.03, category: 'stocks', icon: '📦' },
  { symbol: 'MSFT', name: 'Microsoft Corp.', price: 415.67, change: 3.21, changePercent: 0.78, category: 'stocks', icon: '🪟' },
];

const CATEGORIES = [
  { key: 'all', label: 'All Markets' },
  { key: 'forex', label: 'Forex' },
  { key: 'indices', label: 'Indices' },
  { key: 'commodities', label: 'Commodities' },
  { key: 'crypto', label: 'Crypto' },
  { key: 'stocks', label: 'Stocks' },
];

export default function TradingAssets({ showToast }: { showToast: (msg: string, type: 'success' | 'error' | 'info') => void }) {
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [favorites, setFavorites] = useState<Set<string>>(new Set(['EUR/USD', 'BTC/USD', 'US500', 'XAU/USD']));

  const filteredAssets = ASSETS.filter(a => {
    const matchesCategory = activeCategory === 'all' || a.category === activeCategory;
    const matchesSearch = a.symbol.toLowerCase().includes(searchQuery.toLowerCase()) || a.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const toggleFavorite = (symbol: string) => {
    setFavorites(prev => {
      const next = new Set(prev);
      if (next.has(symbol)) next.delete(symbol);
      else next.add(symbol);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search assets..."
            className="w-full pl-10 pr-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E3000F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all"
          />
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto pb-2">
        {CATEGORIES.map(cat => (
          <button
            key={cat.key}
            onClick={() => setActiveCategory(cat.key)}
            className={`px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-all ${activeCategory === cat.key ? 'bg-[#E3000F] text-white shadow-md' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider w-8"></th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Asset</th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Price</th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Change</th>
                <th className="text-left px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Change %</th>
                <th className="text-right px-4 py-3 text-xs font-bold text-slate-500 uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredAssets.map(asset => (
                <tr key={asset.symbol} className="border-b border-slate-100 hover:bg-slate-50/50 transition-colors">
                  <td className="px-4 py-3">
                    <button onClick={() => toggleFavorite(asset.symbol)} className="text-slate-300 hover:text-amber-400 transition-colors">
                      <Star className={`w-4 h-4 ${favorites.has(asset.symbol) ? 'fill-amber-400 text-amber-400' : ''}`} />
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="text-lg">{asset.icon}</span>
                      <div>
                        <p className="text-sm font-bold text-slate-900 font-mono">{asset.symbol}</p>
                        <p className="text-xs text-slate-500">{asset.name}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm font-mono font-bold text-slate-900">
                    {asset.price > 100 ? asset.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : asset.price.toFixed(5)}
                  </td>
                  <td className={`px-4 py-3 text-sm font-mono font-bold ${asset.change >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {asset.change >= 0 ? '+' : ''}{asset.change.toFixed(asset.price > 100 ? 2 : 5)}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-full ${asset.changePercent >= 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                      {asset.changePercent >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {Math.abs(asset.changePercent).toFixed(2)}%
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => showToast(`Trade ${asset.symbol} opened`, 'success')} className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-[#E3000F] hover:bg-red-700 transition-colors">
                      Trade
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}