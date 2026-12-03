import { useState } from 'react';
import { motion } from 'motion/react';
import { Download, Monitor, Smartphone, Globe, CheckCircle2, ArrowRight, Shield, Zap, BarChart3 } from 'lucide-react';

interface MT4SessionProps { showToast: (msg: string, type: 'success' | 'error' | 'info') => void; setView: (view: string) => void; }

const PLATFORMS = [
  { name: 'Windows', icon: <Monitor className="w-6 h-6" />, desc: 'MetaTrader 4 for Windows', size: '45 MB' },
  { name: 'macOS', icon: <Monitor className="w-6 h-6" />, desc: 'MetaTrader 4 for Mac', size: '52 MB' },
  { name: 'iOS', icon: <Smartphone className="w-6 h-6" />, desc: 'MetaTrader 4 for iPhone/iPad', size: 'App Store' },
  { name: 'Android', icon: <Smartphone className="w-6 h-6" />, desc: 'MetaTrader 4 for Android', size: 'Google Play' },
  { name: 'WebTrader', icon: <Globe className="w-6 h-6" />, desc: 'Trade in your browser', size: 'No download' },
];

const FEATURES = [
  { icon: <Zap className="w-5 h-5" />, title: 'Fast Execution', desc: 'Ultra-low latency order execution with minimal slippage' },
  { icon: <BarChart3 className="w-5 h-5" />, title: 'Advanced Charting', desc: '30+ technical indicators and 9 timeframes' },
  { icon: <Shield className="w-5 h-5" />, title: 'Secure Trading', desc: 'Bank-grade encryption and two-factor authentication' },
  { icon: <CheckCircle2 className="w-5 h-5" />, title: 'Expert Advisors', desc: 'Automated trading with custom EAs and scripts' },
];

export default function MT4Session({ showToast, setView }: MT4SessionProps) {
  const [selectedPlatform, setSelectedPlatform] = useState('Windows');
  const handleDownload = (platform: string) => { showToast(`Downloading MT4 for ${platform}...`, 'info'); };

  return (
    <div className="min-h-screen bg-slate-50">
      <section className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 py-16 px-4"><div className="max-w-6xl mx-auto text-center"><div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 text-white/80 text-xs font-bold uppercase tracking-wider mb-4"><Monitor className="w-3.5 h-3.5" /> MetaTrader 4</div><h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-tight mb-4">Trade with <span className="text-[#E61C3F]">MetaTrader 4</span></h1><p className="text-slate-300 text-lg max-w-2xl mx-auto mb-8">The world's most popular trading platform. Fast, reliable, and packed with advanced tools for traders of all levels.</p><div className="flex flex-col sm:flex-row gap-3 justify-center"><button onClick={() => handleDownload('Windows')} className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/30"><Download className="w-4 h-4" /> Download MT4</button><button onClick={() => setView('webtrade')} className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-white/10 hover:bg-white/20 transition-all border border-white/20"><Globe className="w-4 h-4" /> Open WebTrader</button></div></div></section>
      <section className="py-12 px-4"><div className="max-w-6xl mx-auto"><h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight text-center mb-8">Choose Your Platform</h2><div className="grid grid-cols-2 md:grid-cols-5 gap-3">{PLATFORMS.map(p => (<button key={p.name} onClick={() => setSelectedPlatform(p.name)} className={`flex flex-col items-center gap-2 p-4 rounded-2xl border-2 transition-all ${selectedPlatform === p.name ? 'border-[#E61C3F] bg-red-50/50 shadow-md' : 'border-slate-200 bg-white hover:border-slate-300'}`}><div className={`w-12 h-12 rounded-xl flex items-center justify-center ${selectedPlatform === p.name ? 'bg-[#E61C3F] text-white' : 'bg-slate-100 text-slate-500'}`}>{p.icon}</div><p className="font-bold text-slate-900 text-sm">{p.name}</p><p className="text-xs text-slate-500">{p.desc}</p><p className="text-[10px] font-bold text-slate-400">{p.size}</p></button>))}</div><div className="text-center mt-6"><button onClick={() => handleDownload(selectedPlatform)} className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20"><Download className="w-4 h-4" /> Download for {selectedPlatform}</button></div></div></section>
      <section className="py-12 px-4 bg-white"><div className="max-w-6xl mx-auto"><h2 className="text-2xl font-black text-slate-900 uppercase tracking-tight text-center mb-8">Why MT4?</h2><div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">{FEATURES.map(f => (<div key={f.title} className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-3"><div className="w-10 h-10 rounded-xl bg-[#E61C3F]/10 flex items-center justify-center text-[#E61C3F]">{f.icon}</div><h3 className="font-black text-slate-900 text-sm uppercase tracking-tight">{f.title}</h3><p className="text-xs text-slate-500 font-medium">{f.desc}</p></div>))}</div></div></section>
      <section className="py-12 px-4"><div className="max-w-4xl mx-auto"><div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6"><h2 className="text-lg font-black text-slate-900 uppercase tracking-tight mb-4">Connection Details</h2><div className="grid grid-cols-1 sm:grid-cols-2 gap-4"><div className="bg-slate-50 rounded-xl p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Server</p><p className="font-mono font-bold text-slate-900 mt-1">AxiTrades-Live</p></div><div className="bg-slate-50 rounded-xl p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Port</p><p className="font-mono font-bold text-slate-900 mt-1">443</p></div><div className="bg-slate-50 rounded-xl p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Login</p><p className="font-mono font-bold text-slate-900 mt-1">Your account number</p></div><div className="bg-slate-50 rounded-xl p-4"><p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Password</p><p className="font-mono font-bold text-slate-900 mt-1">Your trading password</p></div></div><p className="text-xs text-slate-500 mt-4">Need help connecting? <button onClick={() => setView('support')} className="text-[#E61C3F] font-bold hover:underline">Contact Support</button></p></div></div></section>
    </div>
  );
}