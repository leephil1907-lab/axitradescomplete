import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle, AlertTriangle, Info, X } from 'lucide-react';
import DepositPage from './components/DepositPage';
import ProfileSettings from './components/ProfileSettings';
import FundingHistory from './components/FundingHistory';
import MT4Session from './components/MT4Session';
import MT5Session from './components/MT5Session';
import WebTrade from './components/WebTrade';
import LoginView from './components/LoginView';

function App() {
  const [activeTab, setActiveTab] = useState<'deposit' | 'history' | 'profile' | 'mt4' | 'mt5' | 'webtrade' | 'login'>('deposit');

  const showToast = (msg: string, type: 'success' | 'error' | 'info') => {
    console.log(`[${type}] ${msg}`);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-white border-b border-slate-200 sticky top-0 z-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex gap-1 py-2 overflow-x-auto">
            {[
              { key: 'deposit' as const, label: 'Deposit' },
              { key: 'history' as const, label: 'Funding History' },
              { key: 'profile' as const, label: 'Profile & Settings' },
              { key: 'mt4' as const, label: 'MT4' },
              { key: 'mt5' as const, label: 'MT5' },
              { key: 'webtrade' as const, label: 'WebTrader' },
              { key: 'login' as const, label: 'Login' },
            ].map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'bg-[#E61C3F] text-white shadow-md shadow-red-500/20'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={activeTab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }}>
          {activeTab === 'deposit' && <DepositPage showToast={showToast} displayCurrency="USD" />}
          {activeTab === 'history' && <FundingHistory showToast={showToast} />}
          {activeTab === 'profile' && <ProfileSettings showToast={showToast} setView={() => {}} />}
          {activeTab === 'mt4' && <MT4Session showToast={showToast} setView={() => {}} />}
          {activeTab === 'mt5' && <MT5Session showToast={showToast} setView={() => {}} />}
          {activeTab === 'webtrade' && <WebTrade showToast={showToast} setView={() => {}} />}
          {activeTab === 'login' && <LoginView setView={() => {}} showToast={showToast} openSignUp={() => {}} openForgotPassword={() => {}} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export default App;