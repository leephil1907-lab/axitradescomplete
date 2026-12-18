import { useState, useCallback, useEffect, useRef } from 'react';

export interface PostgresUser { id: string; email: string; displayName: string; kycStatus: string; createdAt: string; }

const apiFetch = (path: string, init: RequestInit = {}) => fetch(path, {
  ...init,
  credentials: 'include',
  cache: 'no-store',
  headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers || {}) },
});

export function usePostgresData() {
  /*
   * Begin life trusting a remembered session.
   *
   * /api/auth/me is asynchronous, so on a cold load every visitor was briefly
   * `user = null` -- which renders the header's "Log in / Open account" pair. A
   * returning customer saw a sign-up prompt for as long as that request took and
   * concluded they had been logged out. `signedInHint` is set on any successful
   * session and cleared only when the server says the session is gone, so the
   * first paint matches reality. It grants nothing: every protected route and API
   * call still checks the real session server-side.
   */
  const [user, setUser] = useState<PostgresUser | null>(() => {
    try {
      return localStorage.getItem('axi_signed_in') === '1'
        ? ({ id: '', email: '', displayName: '', kycStatus: '', createdAt: '' } as PostgresUser)
        : null;
    } catch { return null; }
  });
  /** True until the first session check completes; guards "not signed in" copy. */
  const [sessionChecked, setSessionChecked] = useState(false);
  /** True when the session could not be determined; never treat this as signed out. */
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [balance, setBalance] = useState<number>(0);
  const [liveBalance, setLiveBalance] = useState<number>(0);
  const [demoBalance, setDemoBalance] = useState<number>(0);
  const [kycStatus, setKycStatus] = useState<string>('NOT_STARTED');
  const [openPositions, setOpenPositions] = useState<any[]>([]);
  const [closedPositions, setClosedPositions] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [priceAlerts, setPriceAlerts] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [referralInvites, setReferralInvites] = useState<any[]>([]);
  const [savedVoiceNotes, setSavedVoiceNotes] = useState<any[]>([]);
  const API_BASE = '/api';

  const authHeaders = useCallback((): Record<string, string> => ({}), []);

  /*
   * Retries a failed session refresh with backoff. Without this a single dropped
   * request left the page believing the visitor was logged out until a reload.
   */
  const retryRef = useRef(0);
  const retryTimer = useRef<number | null>(null);
  const scheduleRetry = useCallback(() => {
    if (retryTimer.current) return;
    const attempt = Math.min(retryRef.current + 1, 5);
    retryRef.current = attempt;
    const delay = Math.min(2000 * attempt, 15000);
    retryTimer.current = window.setTimeout(() => {
      retryTimer.current = null;
      void syncSessionFromServerRef.current();
    }, delay);
  }, []);

  const syncSessionFromServerRef = useRef<() => Promise<void>>(async () => {});

  const syncSessionFromServer = useCallback(async () => {
    // A later transactions request must not turn a successfully confirmed auth
    // response into an unknown session if that secondary request fails.
    let sessionConfirmed = false;
    try {
      const res = await apiFetch(`${API_BASE}/auth/me`);
      if (!res.ok) {
        /*
         * Only an explicit signed-out response may sign somebody out. A 5xx,
         * 503, or network failure leaves the session unknown and translation
         * fail-closed; it is not evidence that the visitor is a stranger.
         */
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          sessionConfirmed = true;
          setSessionUnavailable(false);
          try { localStorage.removeItem('axi_signed_in'); } catch { /* ignore */ }
          setUser(null); setBalance(0); setLiveBalance(0); setDemoBalance(0); setKycStatus('NOT_STARTED');
        } else {
          setSessionUnavailable(true);
        }
        setSessionChecked(true);
        return;
      }
      const data = await res.json();
      if (!data.user) {
        sessionConfirmed = true;
        setSessionUnavailable(false);
        try { localStorage.removeItem('axi_signed_in'); } catch { /* ignore */ }
        setUser(null); setBalance(0); setLiveBalance(0); setDemoBalance(0); setKycStatus('NOT_STARTED');
        setSessionChecked(true);
        return;
      }
      sessionConfirmed = true;
      setSessionUnavailable(false);
      try { localStorage.setItem('axi_signed_in', '1'); } catch { /* ignore */ }
      retryRef.current = 0;
      setSessionChecked(true);
      setUser(data.user);
      setBalance(Number(data.balance || 0));
      setLiveBalance(Number(data.liveBalance || 0));
      setDemoBalance(Number(data.demoBalance ?? data.user?.demoBalance ?? 0));
      setKycStatus(String(data.kycStatus || data.user.kycStatus || 'NOT_STARTED'));
      const history = await apiFetch(`${API_BASE}/transactions`);
      if (history.ok) { const historyData = await history.json(); setTransactions(Array.isArray(historyData.transactions) ? historyData.transactions : []); }
    } catch (error) {
      // Network failure, not an authentication failure. Keep whatever we have,
      // and retry shortly instead of logging the customer out.
      setSessionUnavailable(!sessionConfirmed);
      console.warn('Session refresh failed; keeping the current session:', error);
      scheduleRetry();
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { syncSessionFromServerRef.current = syncSessionFromServer; }, [syncSessionFromServer]);

  useEffect(() => {
    void syncSessionFromServer();
    const onSessionChanged = () => { void syncSessionFromServer(); };
    window.addEventListener('axi_session_changed', onSessionChanged);
    // Coming back to the tab re-checks the session, which recovers a login that
    // expired while the device was asleep without forcing a manual reload.
    const onVisible = () => { if (document.visibilityState === 'visible') void syncSessionFromServer(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('axi_session_changed', onSessionChanged);
      document.removeEventListener('visibilitychange', onVisible);
      if (retryTimer.current) { window.clearTimeout(retryTimer.current); retryTimer.current = null; }
    };
  }, [syncSessionFromServer]);

  const refreshAccount = useCallback(async () => {
    const res = await apiFetch(`${API_BASE}/auth/me`);
    if (!res.ok) throw new Error('The account session could not be restored from the server.');
    const data = await res.json();
    if (!data.user) throw new Error('No authenticated customer session was returned by the server.');
    setUser(data.user); setBalance(Number(data.balance || 0));
    setLiveBalance(Number(data.liveBalance || 0));
    setDemoBalance(Number(data.demoBalance ?? data.user?.demoBalance ?? 0));
    setKycStatus(String(data.kycStatus || 'NOT_STARTED'));
    const history = await apiFetch(`${API_BASE}/transactions`);
    if (history.ok) { const historyData = await history.json(); setTransactions(Array.isArray(historyData.transactions) ? historyData.transactions : []); }
    return {
      user: data.user,
      balance: Number(data.balance || 0),
      liveBalance: Number(data.liveBalance || 0),
      demoBalance: Number(data.demoBalance ?? data.user?.demoBalance ?? 0),
    };
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string, mfaCode?: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const response = await apiFetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ email: normalizedEmail, password, ...(mfaCode ? { mfaCode } : {}) }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok) return refreshAccount();

    /*
     * A second factor is not a credentials failure, so it must not be reported
     * as one. The code is carried on the error so the login form can swap to a
     * code prompt instead of telling the user their password was wrong.
     */
    const error: any = new Error(result.error || 'Unable to sign in. Please try again.');
    if (result.code) error.code = result.code;
    throw error;
  }, [refreshAccount]);

  const loginWithSocial = useCallback(async (provider: 'google') => {
    window.open('/api/auth/google/start', '_self');
  }, []);

  const loginWithGoogle = useCallback(() => loginWithSocial('google'), [loginWithSocial]);

  const logout = useCallback(async () => {
    try {
      const response = await apiFetch(`${API_BASE}/auth/logout`, { method: 'POST' });
      if (!response.ok) throw new Error('The server did not confirm session revocation.');
    } catch (error) { console.error('Server logout failed:', error); throw error; }
    setUser(null); setBalance(0); setLiveBalance(0); setKycStatus('NOT_STARTED');
    setOpenPositions([]); setClosedPositions([]); setTransactions([]); setPriceAlerts([]);
  }, []);

  const addTransaction = useCallback((tx: any) => { setTransactions(prev => [tx, ...prev]); }, []);
  const updateTransactionStatus = useCallback(async (id: string, status: string) => {
    try { const res = await apiFetch(`${API_BASE}/transactions/${id}`, { method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ status }) }); if (res.ok) setTransactions(prev => prev.map(t => t.id === id ? { ...t, status } : t)); }
    catch (err) { console.error('Update transaction failed:', err); }
  }, [authHeaders]);

  /**
   * Opening a position now goes through the server, not local state.
   *
   * This used to append the position to a React array. The ticket looked like it
   * filled, the blotter showed it, and then a reload erased it because nothing
   * had ever been written down — a trade that never existed is worse than a
   * rejected trade, especially on an account showing a real balance. The server
   * refuses order submission while no broker adapter is connected, returning
   * 503 BROKER_ADAPTER_UNAVAILABLE, and that refusal is now what the trader
   * sees. A position is only added to the blotter when the server accepts it.
   */
  const addOpenPosition = useCallback(async (pos: any): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await apiFetch(`${API_BASE}/orders`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(pos)
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, message: body?.error || 'Order was not accepted. No position was opened.' };
      }
      setOpenPositions(prev => [...prev, body?.order || pos]);
      return { ok: true, message: 'Order accepted.' };
    } catch (err: any) {
      return { ok: false, message: err?.message || 'Order could not be submitted. No position was opened.' };
    }
  }, [authHeaders]);
  const removeOpenPosition = useCallback((id: string) => setOpenPositions(prev => prev.filter(p => p.id !== id)), []);
  const addClosedPosition = useCallback((pos: any) => setClosedPositions(prev => [...prev, pos]), []);
  const addPriceAlert = useCallback((alert: any) => setPriceAlerts(prev => [...prev, alert]), []);
  const removePriceAlert = useCallback((id: string) => setPriceAlerts(prev => prev.filter(a => a.id !== id)), []);
  const addPaymentMethod = useCallback(async (method: any) => {
    try { const res = await apiFetch(`${API_BASE}/payment-methods`, { method: 'POST', headers: authHeaders(), body: JSON.stringify(method) }); if (res.ok) { const data = await res.json(); setPaymentMethods(prev => [...prev, data]); return data; } }
    catch (err) { console.error('Add payment method failed:', err); }
  }, [authHeaders]);
  const removePaymentMethod = useCallback(async (id: string) => {
    try { const res = await apiFetch(`${API_BASE}/payment-methods/${id}`, { method: 'DELETE', headers: authHeaders() }); if (res.ok) setPaymentMethods(prev => prev.filter(m => m.id !== id)); } catch (err) { console.error('Remove payment method failed:', err); }
  }, [authHeaders]);
  const addReferralInvite = useCallback((invite: any) => setReferralInvites(prev => [...prev, invite]), []);
  const updateReferralInviteStatus = useCallback((id: string, status: string) => setReferralInvites(prev => prev.map(i => i.id === id ? { ...i, status } : i)), []);
  const claimReferralBonus = useCallback((_amount: number, _friendName: string) => { /* server-side only */ }, []);
  const handleSaveVoiceNote = useCallback((note: any) => setSavedVoiceNotes(prev => [...prev, note]), []);
  const handleDeleteVoiceNote = useCallback((id: string) => setSavedVoiceNotes(prev => prev.filter(n => n.id !== id)), []);

  /** Resets the practice account: closes demo positions, restores the practice balance. */
  const resetDemoAccount = useCallback(async () => {
    try {
      const res = await apiFetch(`${API_BASE}/demo/reset`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({}) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        return { ok: false, message: String(data?.error || 'The practice account could not be reset.') };
      }
      const next = Number(data.demoBalance ?? 0);
      setDemoBalance(next);
      window.dispatchEvent(new Event('axi_session_changed'));
      return { ok: true, message: String(data?.message || 'Practice account reset.') };
    } catch {
      return { ok: false, message: 'The practice account could not be reset. Check your connection.' };
    }
  }, [authHeaders]);

  return {
    user, loading, sessionChecked, sessionUnavailable, balance, setBalance, liveBalance, setLiveBalance,
    demoBalance, setDemoBalance, resetDemoAccount, kycStatus, setKycStatus,
    openPositions, setOpenPositions, addOpenPosition, removeOpenPosition,
    closedPositions, setClosedPositions, addClosedPosition,
    transactions, setTransactions, addTransaction, updateTransactionStatus,
    priceAlerts, setPriceAlerts, addPriceAlert, removePriceAlert,
    paymentMethods, setPaymentMethods, addPaymentMethod, removePaymentMethod,
    referralInvites, setReferralInvites, addReferralInvite, updateReferralInviteStatus, claimReferralBonus,
    savedVoiceNotes, setSavedVoiceNotes, handleSaveVoiceNote, handleDeleteVoiceNote,
    loginWithEmail, loginWithSocial, loginWithGoogle, logout,
  };
}
