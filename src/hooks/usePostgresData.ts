import { useState, useCallback, useEffect } from 'react';
import { auth } from '../firebase';
import { signInWithEmailAndPassword, signInWithPopup, FacebookAuthProvider, signOut } from 'firebase/auth';

export interface PostgresUser { id: string; email: string; displayName: string; kycStatus: string; createdAt: string; }

const apiFetch = (path: string, init: RequestInit = {}) => fetch(path, {
  ...init,
  credentials: 'include',
  cache: 'no-store',
  headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers || {}) },
});

export function usePostgresData() {
  const [user, setUser] = useState<PostgresUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [balance, setBalance] = useState<number>(0);
  const [liveBalance, setLiveBalance] = useState<number>(0);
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

  const syncSessionFromServer = useCallback(async () => {
    try {
      const res = await apiFetch(`${API_BASE}/auth/me`);
      if (!res.ok) {
        if (res.status === 401 || res.status === 403 || res.status === 404) {
          setUser(null); setBalance(0); setLiveBalance(0); setKycStatus('NOT_STARTED');
        }
        return;
      }
      const data = await res.json();
      if (!data.user) throw new Error('The account service returned no user profile.');
      setUser(data.user);
      setBalance(Number(data.balance || 0));
      setLiveBalance(Number(data.liveBalance || 0));
      setKycStatus(String(data.kycStatus || data.user.kycStatus || 'NOT_STARTED'));
      const history = await apiFetch(`${API_BASE}/transactions`);
      if (history.ok) { const historyData = await history.json(); setTransactions(Array.isArray(historyData.transactions) ? historyData.transactions : []); }
    } catch (error) {
      console.error('Persistent account session could not be restored:', error);
      setUser(null); setBalance(0); setLiveBalance(0); setKycStatus('NOT_STARTED');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void syncSessionFromServer();
    const onSessionChanged = () => { void syncSessionFromServer(); };
    window.addEventListener('axi_session_changed', onSessionChanged);
    return () => window.removeEventListener('axi_session_changed', onSessionChanged);
  }, [syncSessionFromServer]);

  const refreshAccount = useCallback(async () => {
    const res = await apiFetch(`${API_BASE}/auth/me`);
    if (!res.ok) throw new Error('The account session could not be restored from the server.');
    const data = await res.json();
    if (!data.user) throw new Error('The account service returned no user profile.');
    setUser(data.user); setBalance(Number(data.balance || 0));
    setLiveBalance(Number(data.liveBalance || 0)); setKycStatus(String(data.kycStatus || 'NOT_STARTED'));
    const history = await apiFetch(`${API_BASE}/transactions`);
    if (history.ok) { const historyData = await history.json(); setTransactions(Array.isArray(historyData.transactions) ? historyData.transactions : []); }
    return { user: data.user, balance: Number(data.balance || 0), liveBalance: Number(data.liveBalance || 0) };
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const response = await apiFetch(`${API_BASE}/auth/login`, {
      method: 'POST', body: JSON.stringify({ email: normalizedEmail, password }),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok) return refreshAccount();

    // One-time compatibility bridge: authenticate an older Firebase account,
    // exchange its verified identity for a revocable AXI session, and migrate
    // the supplied password into the new server-side password hash.
    if (response.status === 401) {
      try {
        const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password);
        const firebaseToken = await credential.user.getIdToken(true);
        const migrated = await apiFetch(`${API_BASE}/auth/migrate-firebase`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${firebaseToken}` },
          body: JSON.stringify({ email: normalizedEmail, password, provider: 'Firebase legacy migration' }),
        });
        const migratedResult = await migrated.json().catch(() => ({}));
        if (!migrated.ok) throw new Error(migratedResult.error || 'Existing account migration failed.');
        return await refreshAccount();
      } catch (error: any) {
        const code = String(error?.code || '');
        if (/invalid-credential|wrong-password|user-not-found|invalid-email|missing-password/i.test(code)) {
          throw new Error('Invalid email or password.');
        }
        if (error?.message && !/^Firebase:/.test(error.message)) throw error;
        throw new Error('Invalid email or password.');
      } finally {
        try { await signOut(auth); } catch { /* legacy SDK session is not the AXI session */ }
      }
    }
    throw new Error(result.error || 'Unable to sign in. Please try again.');
  }, [refreshAccount]);

  const loginWithSocial = useCallback(async (provider: 'google' | 'facebook') => {
    if (provider === 'google') {
      window.location.assign('/api/auth/google/start');
      return;
    }
    // Facebook remains available only as a verified legacy-provider bridge.
    const credential = await signInWithPopup(auth, new FacebookAuthProvider());
    const token = await credential.user.getIdToken(true);
    const response = await apiFetch(`${API_BASE}/auth/migrate-firebase`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ email: credential.user.email, provider: 'Facebook legacy migration' }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Facebook sign-in could not be completed.');
    try { await signOut(auth); } catch { /* session is now server-managed */ }
    return refreshAccount();
  }, [refreshAccount]);

  const loginWithGoogle = useCallback(() => loginWithSocial('google'), [loginWithSocial]);
  const loginWithFacebook = useCallback(() => loginWithSocial('facebook'), [loginWithSocial]);

  const logout = useCallback(async () => {
    try {
      const response = await apiFetch(`${API_BASE}/auth/logout`, { method: 'POST' });
      if (!response.ok) throw new Error('The server did not confirm session revocation.');
    } catch (error) { console.error('Server logout failed:', error); throw error; }
    try { await signOut(auth); } catch { /* ignore legacy Firebase client state */ }
    setUser(null); setBalance(0); setLiveBalance(0); setKycStatus('NOT_STARTED');
    setOpenPositions([]); setClosedPositions([]); setTransactions([]); setPriceAlerts([]);
  }, []);

  const addTransaction = useCallback((tx: any) => { setTransactions(prev => [tx, ...prev]); }, []);
  const updateTransactionStatus = useCallback(async (id: string, status: string) => {
    try { const res = await apiFetch(`${API_BASE}/transactions/${id}`, { method: 'PATCH', headers: authHeaders(), body: JSON.stringify({ status }) }); if (res.ok) setTransactions(prev => prev.map(t => t.id === id ? { ...t, status } : t)); }
    catch (err) { console.error('Update transaction failed:', err); }
  }, [authHeaders]);

  const addOpenPosition = useCallback((pos: any) => setOpenPositions(prev => [...prev, pos]), []);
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

  return {
    user, loading, balance, setBalance, liveBalance, setLiveBalance, kycStatus, setKycStatus,
    openPositions, setOpenPositions, addOpenPosition, removeOpenPosition,
    closedPositions, setClosedPositions, addClosedPosition,
    transactions, setTransactions, addTransaction, updateTransactionStatus,
    priceAlerts, setPriceAlerts, addPriceAlert, removePriceAlert,
    paymentMethods, setPaymentMethods, addPaymentMethod, removePaymentMethod,
    referralInvites, setReferralInvites, addReferralInvite, updateReferralInviteStatus, claimReferralBonus,
    savedVoiceNotes, setSavedVoiceNotes, handleSaveVoiceNote, handleDeleteVoiceNote,
    loginWithEmail, loginWithSocial, loginWithGoogle, loginWithFacebook, logout,
  };
}
