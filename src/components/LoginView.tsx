import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, AlertCircle, ArrowRight } from 'lucide-react';
import AxiLogo from './AxiLogo';

interface LoginViewProps {
  setView: (view: string) => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  openSignUp: () => void;
  openForgotPassword: () => void;
  loginWithEmail: (email: string, password: string) => Promise<any>;
  loginWithSocial?: (provider: 'google' | 'facebook') => Promise<any>;
}

// Brand glyphs (lucide has no brand icons) — matches the reference login exactly.
function GoogleGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.81z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.87-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.28a7.2 7.2 0 0 1 0-4.56V6.63H1.29a12 12 0 0 0 0 10.74l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.63l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  );
}
function AppleGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="#111111" aria-hidden="true">
      <path d="M16.37 12.76c.03 3.1 2.72 4.13 2.75 4.14-.02.07-.43 1.47-1.42 2.91-.86 1.25-1.75 2.49-3.15 2.52-1.38.03-1.82-.81-3.39-.81-1.57 0-2.06.79-3.36.84-1.35.05-2.38-1.35-3.25-2.59-1.78-2.54-3.14-7.2-1.31-10.34.91-1.56 2.53-2.55 4.29-2.58 1.32-.03 2.57.89 3.38.89.81 0 2.34-1.1 3.94-.94.67.03 2.55.27 3.75 2.03-.1.06-2.24 1.31-2.23 3.93zM13.9 4.62c.72-.87 1.2-2.08 1.07-3.28-1.03.04-2.28.69-3.02 1.55-.66.77-1.24 2-1.09 3.18 1.15.09 2.33-.58 3.04-1.45z" />
    </svg>
  );
}
function FacebookGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="#1877F2" aria-hidden="true">
      <path d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z" />
    </svg>
  );
}

export default function LoginView({ setView, showToast, openSignUp, openForgotPassword, loginWithEmail, loginWithSocial }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) { setError('Password must be at least 6 characters.'); return; }
    setBusy(true);
    try {
      await loginWithEmail(email, password);
      setView('dashboard');
    } catch (err: any) {
      const message = err?.message || 'Invalid email or password.';
      setError(message);
      showToast(message, 'error');
    } finally { setBusy(false); }
  };

  const handleSocialLogin = async (provider: 'google' | 'facebook') => {
    setError('');
    try {
      await loginWithSocial?.(provider);
      setView('dashboard');
    } catch (err: any) {
      if (err?.message && !/closed|popup/i.test(err.message)) {
        setError(err.message);
        showToast(err.message, 'error');
      }
    }
  };

  return (
    <div className="min-h-screen bg-white flex items-center justify-center py-10 px-4">
      <div className="w-full max-w-[27rem]">
        <div className="text-center mb-7">
          <button onClick={() => setView('home')} className="inline-block" aria-label="Axi home">
            <span className="inline-flex items-center bg-[#0C0C0D] rounded-xl px-4 py-3"><AxiLogo variant="white" size="lg" /></span>
          </button>
          <h1 className="mt-6 text-[1.75rem] font-medium text-[#16161A] tracking-tight">Log in</h1>
        </div>

        {error && (
          <div className="mb-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-3.5">
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="Email address *"
            required
            aria-label="Email address"
            className="w-full h-[3.25rem] px-4 text-[1rem] text-[#16161A] placeholder:text-[#8A8A8E] bg-white border border-[#E2E2E2] rounded-lg outline-none focus:border-[#16161A] transition-colors"
          />
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Password *"
              required
              aria-label="Password"
              className="w-full h-[3.25rem] pl-4 pr-12 text-[1rem] text-[#16161A] placeholder:text-[#8A8A8E] bg-white border border-[#E2E2E2] rounded-lg outline-none focus:border-[#16161A] transition-colors"
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-[#8A8A8E] hover:text-[#16161A]"
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>

          <button
            type="button"
            onClick={openForgotPassword}
            className="text-[0.95rem] font-bold text-[#5C5FEE] hover:underline"
          >
            Forgot password?
          </button>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-[3.4rem] rounded-lg text-[1.05rem] font-semibold text-[#16161A] bg-[#FDD758] hover:bg-[#F5CB3B] transition-colors disabled:opacity-60"
          >
            {busy ? 'Logging in…' : 'Login'}
          </button>
        </form>

        <p className="text-center text-[1rem] text-[#16161A] mt-6">
          No Axi account yet?{' '}
          <button onClick={openSignUp} className="font-bold text-[#5C5FEE] hover:underline">
            Sign up
          </button>
        </p>

        <p className="text-center mt-6">
          <button
            onClick={() => showToast('The old client portal is no longer available — use Log in above.', 'info')}
            className="text-[0.95rem] text-[#16161A] underline underline-offset-4 hover:text-[#5C5FEE]"
          >
            Looking for the old Client Portal?
          </button>
        </p>

        <div className="flex items-center gap-4 my-6">
          <div className="flex-1 border-t border-[#E2E2E2]" />
          <span className="text-xs font-semibold text-[#8A8A8E] tracking-wider">OR</span>
          <div className="flex-1 border-t border-[#E2E2E2]" />
        </div>

        <div className="space-y-3">
          <button
            onClick={() => handleSocialLogin('google')}
            className="relative w-full h-[3.25rem] rounded-lg border border-[#E2E2E2] bg-white text-[1rem] text-[#16161A] hover:bg-[#FAFAFA] transition-colors"
          >
            <span className="absolute left-4 top-1/2 -translate-y-1/2"><GoogleGlyph /></span>
            Log In with Google
          </button>
          <button
            onClick={() => showToast('Apple sign-in is not available yet.', 'info')}
            className="relative w-full h-[3.25rem] rounded-lg border border-[#E2E2E2] bg-white text-[1rem] text-[#16161A] hover:bg-[#FAFAFA] transition-colors"
          >
            <span className="absolute left-4 top-1/2 -translate-y-1/2"><AppleGlyph /></span>
            Log In with Apple
          </button>
          <button
            onClick={() => handleSocialLogin('facebook')}
            className="relative w-full h-[3.25rem] rounded-lg border border-[#E2E2E2] bg-white text-[1rem] text-[#16161A] hover:bg-[#FAFAFA] transition-colors"
          >
            <span className="absolute left-4 top-1/2 -translate-y-1/2"><FacebookGlyph /></span>
            Log In with Facebook
          </button>
        </div>

        <p className="text-center mt-8 text-sm text-slate-500">
          <button onClick={() => setView('home')} className="inline-flex items-center gap-1 hover:text-slate-700">
            Back to home <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </p>
      </div>
    </div>
  );
}
