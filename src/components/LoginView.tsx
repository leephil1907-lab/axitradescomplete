import { useEffect, useState, type FormEvent } from 'react';
import { Eye, EyeOff, AlertCircle, ArrowRight, Check } from 'lucide-react';
import AxiLogo from './AxiLogo';
import { LanguageSelector } from '../i18n/LanguageContext';
import campaignGroup from '../assets/axi-official/campaign-copy.jpg';

interface LoginViewProps {
  setView: (view: string) => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  openSignUp: () => void;
  openForgotPassword: () => void;
  loginWithEmail: (email: string, password: string, mfaCode?: string) => Promise<any>;
  loginWithSocial?: (provider: 'google') => Promise<any>;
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


export default function LoginView({ setView, showToast, openSignUp, openForgotPassword, loginWithEmail, loginWithSocial }: LoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /*
   * Set when the server answers mfa_required. The password has already been
   * accepted at that point, so the form switches to a code prompt instead of
   * making the user re-enter everything.
   */
  const [mfaCode, setMfaCode] = useState('');
  const [mfaNeeded, setMfaNeeded] = useState(false);
  const [googleFailed, setGoogleFailed] = useState(false);
  /** Set when Google sign-in was held for a second factor. */
  const [mfaTicket, setMfaTicket] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('error');
    const messages: Record<string, string> = {
      google_unavailable: 'Google sign-in is not currently available. Use email and password, or contact support.',
      google_redirect_mismatch: "Google sign-in could not be completed because this site's callback address is not authorized. Use email and password, or contact support.",
      google_cancelled: 'Google sign-in was cancelled.',
      google_state: 'The Google sign-in session expired. Please try again.',
      google_exchange: 'Google could not complete the sign-in exchange.',
      google_profile: 'Google did not return a valid verified account.',
      google_email_unverified: 'Your Google email address must be verified before sign-in.',
      google_link_required: 'A different Google account is already linked to this email.',
      account_inactive: 'This account is not active. Contact support.',
      service_unavailable: 'The account service is temporarily unavailable.',
      google_signin_failed: 'Google sign-in could not be completed. Please try again.',
    };
    if (code) {
      setError(messages[code] || 'Sign-in could not be completed. Please try again.');
      // Enable the retry affordance so the user is not left staring at a dead
      // form: the state cookie is cleared on failure, so a second attempt is the
      // correct next step and needs no manual cleanup.
      setGoogleFailed(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
    if (params.get('mfa') === 'google') {
      /*
       * Google proved the identity but the account has a second factor. Show the
       * code prompt; the ticket is the credential until the code is accepted.
       */
      setMfaTicket(params.get('ticket') || '');
      setMfaNeeded(true);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    /* Google held this sign-in for a second factor: complete it with the code. */
    if (mfaTicket) {
      if (!/^\d{6}$/.test(mfaCode) && mfaCode.replace(/[\s-]/g, '').length < 6) { setError('Enter the 6-digit code from your authenticator app.'); return; }
      setBusy(true);
      try {
        const res = await fetch('/api/auth/mfa/google-complete', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticket: mfaTicket, code: mfaCode }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw Object.assign(new Error(data.error || 'That code is not valid.'), { code: data.code });
        setMfaTicket('');
        setMfaNeeded(false);
        setView('dashboard');
      } catch (err: any) {
        setError(err?.message || 'That code is not valid.');
      } finally { setBusy(false); }
      return;
    }
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    setBusy(true);
    try {
      await loginWithEmail(email, password, mfaNeeded ? mfaCode : undefined);
      setView('dashboard');
    } catch (err: any) {
      const message = err?.message || 'Invalid email or password.';
      if (err?.code === 'mfa_required' || err?.code === 'mfa_invalid') {
        // Keep the user on the form with the code field open.
        setMfaNeeded(true);
        setError(message);
        return;
      }
      setError(message);
      showToast(message, 'error');
    } finally { setBusy(false); }
  };

  const handleSocialLogin = async (provider: 'google') => {
    setError('');
    if (provider === 'google') {
      // Google sign-in must navigate immediately. Awaiting anything first (even
      // a cheap config check) both delays the redirect and breaks the contract
      // the auth test asserts: one click, one navigation to /start.
      try { await loginWithSocial?.('google'); } catch (err: any) {
        const message = err?.message || 'Google sign-in could not be completed.';
        setError(message); showToast(message, 'error');
      }
      return;
    }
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
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F5F2EC]">
      {/*
        Left panel: matches the Axi auth reference — cream ground, the red
        diagonal wedge anchored off the top-right corner, and the campaign
        portrait sitting in the photo channel at the bottom. Decorative only,
        so it is absent below lg where the form takes the full width.
      */}
      <aside className="relative hidden lg:block lg:w-[46%] shrink-0 overflow-hidden bg-[#F5F2EC]">
        {/*
          Layering copied from the reference: the portrait fills the lower part
          of the panel, and the red wedge is drawn OVER its top edge so the
          photo appears to tuck underneath the diagonal. A cream ground shows in
          the gap above the wedge, exactly as on the reference.
        */}
        {/*
          The wedge is the LEFT triangle: its hypotenuse runs from the top edge
          down to the bottom-left corner, leaving cream visible above the photo
          on the right — the composition the reference uses.
        */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: '#D51F38', clipPath: 'polygon(0 0, 58% 0, 0 100%)' }}
        />
        {/* The photo sits OVER the wedge, as on the reference, with a clean
            horizontal top edge — no fade, which read as a grey haze. */}
        <img
          src={campaignGroup}
          alt=""
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[52%] w-full object-cover object-[50%_28%]"
        />
        <div className="relative z-10 p-10 xl:p-14">
          <button onClick={() => setView('home')} className="inline-flex" aria-label="Axi home">
            <AxiLogo variant="white" size="xl" />
          </button>
        </div>
      </aside>

      {/* Right: form column — the login contract itself is unchanged */}
      <main className="flex-1 flex items-start lg:items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-[25.5rem] bg-white rounded-[1.25rem] shadow-[0_18px_50px_-24px_rgba(20,20,25,0.28)] px-6 sm:px-10 py-9 sm:py-12">
          <div className="flex justify-end mb-3"><LanguageSelector wrapperClassName="max-w-[132px]" className="w-full rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none" /></div>

          <div className="text-center">
            <button onClick={() => setView('home')} className="inline-flex" aria-label="Axi home">
              <AxiLogo variant="red" size="xl" />
            </button>
            <h1 className="mt-5 text-[1.5rem] font-normal text-[#16161A] tracking-tight">Welcome</h1>
            <p className="mt-2 text-[0.95rem] leading-[1.5] text-[#3D3D42]">
              Log in or create your new account by switching to &lsquo;Sign up&rsquo; below.
            </p>
          </div>

        {error && (
          <div className="mb-4 flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="mt-8 space-y-4">
          {/*
            The reference uses a Material-style fieldset: the label sits ON the
            top border in violet, and the border itself turns violet on focus.
            Reproduced with fieldset/legend rather than faking it with padding,
            so the notch stays correct at every font size.
          */}
          {!mfaTicket && (<fieldset className="axi-field">
            <legend className="axi-legend">Email address <span aria-hidden="true">*</span></legend>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder=" "
              required
              autoComplete="email"
              aria-label="Email address"
              className="axi-field-input"
            />
          </fieldset>)}

          {!mfaTicket && (<fieldset className="axi-field">
            <legend className="axi-legend">Password <span aria-hidden="true">*</span></legend>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder=" "
                required
                autoComplete="current-password"
                aria-label="Password"
                className="axi-field-input pr-12"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#8A8A8E] hover:text-[#16161A]"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </fieldset>)}

          {/*
            Second factor. Only rendered once the server has confirmed the
            password and asked for a code, so it never clutters the normal form.
          */}
          {mfaNeeded && (
            <fieldset className="axi-field">
              <legend className="axi-legend">Authentication code <span aria-hidden="true">*</span></legend>
              <input
                type="text"
                value={mfaCode}
                onChange={e => setMfaCode(e.target.value.replace(/[^0-9A-Fa-f-]/g, '').slice(0, 12))}
                placeholder="123456"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required={Boolean(mfaTicket)}
                aria-label="Six digit authentication code"
                aria-describedby="mfa-help"
                className="axi-field-input tracking-[0.35em] font-mono"
              />
              <p id="mfa-help" className="mt-2 text-xs text-[#6B6B70]">
                Enter the 6-digit code from your authenticator app, or one of your recovery codes.
              </p>
            </fieldset>
          )}

          <button
            type="button"
            onClick={openForgotPassword}
            className="block text-[0.95rem] font-medium text-[#635DFF] hover:underline underline-offset-4"
          >
            Forgot password?
          </button>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-[3.25rem] rounded-md text-[1rem] font-medium text-[#16161A] bg-[#FCD758] hover:bg-[#F6CB3C] transition-colors disabled:opacity-60"
          >
            {busy ? 'Logging in…' : mfaTicket ? 'Verify and continue' : 'Log In'}
          </button>
        </form>

        <p className="text-center text-[0.95rem] text-[#16161A] mt-5">
          No Axi account yet?{' '}
          <button onClick={openSignUp} className="font-semibold text-[#635DFF] hover:underline underline-offset-4">
            Sign up
          </button>
        </p>

        <p className="text-center mt-5">
          <button
            onClick={() => showToast('The old client portal is no longer available — use Log In above.', 'info')}
            className="text-[0.9rem] text-[#16161A] underline underline-offset-4 hover:text-[#635DFF]"
          >
            Looking for the old Client Portal?
          </button>
        </p>

        <div className="flex items-center gap-4 my-6">
          <div className="flex-1 border-t border-[#DCDCE0]" />
          <span className="text-[0.7rem] font-medium text-[#8A8A8E] tracking-[0.14em]">OR</span>
          <div className="flex-1 border-t border-[#DCDCE0]" />
        </div>

        <div className="space-y-3">
          <button
            onClick={() => handleSocialLogin('google')}
            className="relative w-full h-[3.25rem] rounded-md border border-[#DCDCE0] bg-white text-[0.95rem] text-[#16161A] hover:bg-[#FAFAFA] transition-colors"
          >
            <span className="absolute left-4 top-1/2 -translate-y-1/2"><GoogleGlyph /></span>
            {googleFailed ? 'Try Google again' : 'Log In with Google'}
          </button>
          {googleFailed && (
            <p className="text-center text-[0.75rem] leading-5 text-[#8A8A8E]">
              A second attempt usually clears this. If it keeps failing, use email and password and
              contact support so we can check the sign-in setup.
            </p>
          )}
          <button
            onClick={() => showToast('Apple sign-in is not available yet.', 'info')}
            className="relative w-full h-[3.25rem] rounded-md border border-[#DCDCE0] bg-white text-[0.95rem] text-[#16161A] hover:bg-[#FAFAFA] transition-colors"
          >
            <span className="absolute left-4 top-1/2 -translate-y-1/2"><AppleGlyph /></span>
            Log In with Apple
          </button>
        </div>

        <p className="text-center mt-8 text-sm text-[#8A8A8E]">
          <button onClick={() => setView('home')} className="inline-flex items-center gap-1 hover:text-[#16161A]">
            Back to home <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </p>
        </div>
      </main>
    </div>
  );
}
