import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Mail, Lock, Eye, EyeOff, AlertCircle, CheckCircle2, Globe, ArrowRight } from 'lucide-react';

interface LoginViewProps {
  setView: (view: string) => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  openSignUp: () => void;
  openForgotPassword: () => void;
  loginWithEmail: (email: string, password: string) => Promise<any>;
}

export default function LoginView({ setView, showToast, openSignUp, openForgotPassword, loginWithEmail }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) return setError('Please enter your email address.');
    if (password.length < 6) return setError('Password must be at least 6 characters.');
    setBusy(true);
    try {
      await loginWithEmail(email.trim().toLowerCase(), password);
      if (rememberMe) localStorage.setItem('axi_remembered_email', email.trim().toLowerCase());
      else localStorage.removeItem('axi_remembered_email');
      showToast('Logged in successfully', 'success');
      setView('dashboard');
    } catch (err: any) {
      setError(err?.message || 'Invalid email or password.');
      showToast(err?.message || 'Login failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSocialLogin = (provider: string) => {
    showToast(`${provider} sign-in coming soon`, 'info');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center py-12 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <button onClick={() => setView('home')} className="inline-block mb-4">
            <span className="text-2xl font-black text-[#E61C3F] uppercase tracking-tight">AxiTrades</span>
          </button>
          <h1 className="text-2xl font-black text-slate-900 uppercase tracking-tight">Log In</h1>
          <p className="text-sm text-slate-500 font-medium mt-1">Access your trading account</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-6 sm:p-8">
          {error && (
            <div className="mb-4 flex gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email address *" required className="w-full pl-10 pr-4 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E61C3F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Password *" required className="w-full pl-10 pr-12 py-3 text-sm font-medium bg-white border-2 border-slate-200 rounded-xl focus:border-[#E61C3F] focus:ring-2 focus:ring-red-500/20 outline-none transition-all" />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} className="w-4 h-4 rounded border-slate-300 text-[#E61C3F] focus:ring-red-500/20" />
                <span className="text-xs font-medium text-slate-600">Remember me</span>
              </label>
              <button onClick={openForgotPassword} className="text-xs font-bold text-[#E61C3F] hover:underline">Forgot password?</button>
            </div>

            <button type="submit" disabled={busy} className="w-full py-3 rounded-xl text-sm font-bold text-white bg-[#E61C3F] hover:bg-red-700 transition-all shadow-lg shadow-red-500/20 disabled:opacity-50">
              {busy ? 'Authenticating...' : 'Log In'}
            </button>
          </form>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-slate-200" /></div>
            <div className="relative flex justify-center"><span className="bg-white px-3 text-xs font-bold text-slate-400 uppercase tracking-wider">Or continue with</span></div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button onClick={() => handleSocialLogin('Google')} className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors"><Globe className="w-4 h-4" /> Google</button>
            <button onClick={() => handleSocialLogin('Facebook')} className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition-colors"><Globe className="w-4 h-4" /> Facebook</button>
          </div>
        </div>

        <p className="text-center text-sm text-slate-500 mt-6">
          No AxiTrades account yet?{' '}
          <button onClick={openSignUp} className="font-bold text-[#E61C3F] hover:underline">Open an account <ArrowRight className="w-3 h-3 inline" /></button>
        </p>
      </div>
    </div>
  );
}