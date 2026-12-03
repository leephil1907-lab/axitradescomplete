import { useState } from 'react';
import { motion } from 'motion/react';
import { Globe, Monitor, Smartphone, CheckCircle2, ArrowRight, Shield, Zap, BarChart3, TrendingUp, Clock } from 'lucide-react';

interface WebTradeProps { showToast: (msg: string, type: 'success' | 'error' | 'info') => void; setView: (view: string) => void; }

const FEATURES = [
  { icon: <Globe className="w-5 h-5" />, title: 'No Download', desc: 'Trade directly from your browser — no installation required' },
  { icon: <Zap className="w-5 h-5" />, title: 'Fast & Responsive', desc: 'Optimized for speed with real-time price updates' },
  { icon: <BarChart3 className="w-5 h-5" />, title: 'Advanced Charts', desc: 'Interactive charts with indicators and drawing tools' },
  { icon: <Shield className="w-5 h-5" />, title: 'Secure', desc: 'SSL encrypted connection with session management' },
  { icon: <TrendingUp className="w-5 h-5" />, title: 'Multi-Device', desc: 'Works on desktop, tablet, and mobile browsers' },
  { icon: <Clock className="w-5 h-5" />, title: '24/7 Access', desc: 'Trade anytime, anywhere with internet connection' },
];

export default function WebTrade({ showToast, setView }: WebTradeProps) {
  const [isLaunching, setIsLaunching] = useState(false);
  const handleLaunch = () => { setIsLaunching(true); showToast('Launching WebTrader...', 'info'); setTimeout(() => setIsLaunching(false), 2000); };

  return (
    <div className="min-h-screen bg-slate-50">
      <section className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 py-16 px-4"><div className="max-w-6xl mx-auto text-center"><div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-white/80 text-xs font-bold uppercase tracking-wider mb-4"><Globe className="w-3.5 h-3.5" /> WebTrader</div><h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-tight mb-4">Trade in Your <span className="text-[#E61C3F]">Browser</span></h1><p className="text-slate-300 text-lg max-w-2xl mx-auto mb-8">No downloads, no installations. Access your trading account from any device with a web browser.</p><div className="flex flex-col sm:flex-row gap-3 justify-center"><button onClick={handleLaunch} disabled={isLaunching} className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/30 disabled:opacity-50">{isLaunching ? 'Launching...' : <><Globe className="w-4 h-4" /> Launch WebTrader</>}</button><button onClick={() => setView('platforms')} className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-white/10 hover:bg-white/20 transition-all border border-white/20"><Monitor className="w-4 h-4" /> Download Platform</button></div></div></section>
      <section className="py-12 px-4 bg-white"><div className="max-w-6xl mx-auto"><h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight text-center mb-8">Why WebTrader?</h2><div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">{FEATURES.map(f => (<div key={f.title} className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-3"><div className="w-10 h-10 rounded-xl bg-[#E61C3F]/10 flex items-center justify-center text-[#E61C3F]">{f.icon}</div><h3 className="font-black text-slate-900 text-sm uppercase tracking-tight">{f.title}</h3><p className="text-xs text-slate-500 font-medium">{f.desc}</p></div>))}</div></div></section>
      <section className="py-12 px-4"><div className="max-w-4xl mx-auto"><div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6"><h2 className="text-lg font-black text-slate-900 uppercase tracking-tight mb-4">System Requirements</h2><div className="grid grid-cols-1 sm:grid-cols-3 gap-4"><div className="bg-slate-50 rounded-xl p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Browser</p><p className="font-bold text-slate-900 mt-1">Chrome, Firefox, Safari, Edge</p></div><div className="bg-slate-50 rounded-xl p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Connection</p><p className="font-bold text-slate-900 mt-1">Stable internet required</p></div><div className="bg-slate-50 rounded-xl p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Devices</p><p className="font-bold text-slate-900 mt-1">Desktop, tablet, mobile</p></div></div><div className="mt-6 flex flex-col sm:flex-row gap-3"><button onClick={handleLaunch} className="flex-1 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20"><Globe className="w-4 h-4 inline mr-1" /> Launch WebTrader</button><button onClick={() => setView('mt4')} className="flex-1 py-3 rounded-xl text-sm font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all">Download MT4 Instead</button></div></div></div></section>
    </div>
  );
}