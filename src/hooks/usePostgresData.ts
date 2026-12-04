import { useState, useCallback, useEffect } from 'react';
import { auth } from '../firebase';
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  FacebookAuthProvider,
  signOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';

const safeStorage = {
  getItem: (key: string) => { try { return localStorage.getItem(key); } catch { return null; } },
  setItem: (key: string, value: string) => { try { localStorage.setItem(key, value); } catch {} },
  removeItem: (key: string) => { try { localStorage.removeItem(key); } catch {} },
};

export interface PostgresUser { id: string; email: string; displayName: string; kycStatus: string; createdAt: string; }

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
  const authHeaders = useCallback((): Record<string, string> => {
    const token = safeStorage.getItem('axi_auth_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const syncSessionFromServer = useCallback(async () => {
    try {
      let token = safeStorage.getItem('axi_auth_token');
      if (auth.currentUser) {
        try { token = await auth.currentUser.getIdToken(); if (token) safeStorage.setItem('axi_auth_token', token); } catch { /* keep stored copy */ }
      }
      if (!token) { setUser(null); return; }
      const res = await fetch(`${API_BASE}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        if (data.user) { setUser(data.user); setBalance(data.balance || 0); setLiveBalance(data.liveBalance || 0); setKycStatus(data.kycStatus || 'NOT_STARTED'); }
      } else if (res.status === 401 || res.status === 403) {
        safeStorage.removeItem('axi_auth_token');
        setUser(null);
      }
    } catch (err) { console.error('Session check failed:', err); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void syncSessionFromServer();
    // Keep the stored Bearer token aligned with the auto-refreshing Firebase session.
    const unsubscribe = onAuthStateChanged(auth, firebaseUser => {
      if (firebaseUser) firebaseUser.getIdToken().then(token => safeStorage.setItem('axi_auth_token', token)).catch(() => {});
    });
    // The registration wizard signs the user in and announces it here.
    const onSessionChanged = () => { void syncSessionFromServer(); };
    window.addEventListener('axi_session_changed', onSessionChanged);
    return () => { unsubscribe(); window.removeEventListener('axi_session_changed', onSessionChanged); };
  }, [syncSessionFromServer]);

  const hydrateAfterSignIn = useCallback(async (firebaseUser: FirebaseUser) => {
    const token = await firebaseUser.getIdToken();
    safeStorage.setItem('axi_auth_token', token);
    let profile: any = null;
    let balance = 0;
    let liveBalance = 0;
    let kyc = 'NOT_STARTED';
    try {
      const res = await fetch(`${API_BASE}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        profile = data.user || null;
        balance = Number(data.balance || 0);
        liveBalance = Number(data.liveBalance || 0);
        kyc = data.kycStatus || 'NOT_STARTED';
      }
    } catch { /* offline: fall back to the identity we already hold */ }
    if (!profile) {
      profile = { id: firebaseUser.uid, email: firebaseUser.email || '', name: firebaseUser.displayName || String(firebaseUser.email || '').split('@')[0], status: 'Active', kycStatus: kyc, balance };
    }
    setUser(profile); setBalance(balance); setLiveBalance(liveBalance); setKycStatus(kyc);
    return { token, user: profile, balance, liveBalance };
  }, []);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
      return await hydrateAfterSignIn(credential.user);
    } catch (error: any) {
      const code = String(error?.code || error?.message || '');
      if (/invalid-credential|wrong-password|user-not-found|invalid-email|missing-password|INVALID_LOGIN_CREDENTIALS/i.test(code)) throw new Error('Invalid email or password.');
      if (/network|too-many-requests|operation-not-allowed/i.test(code)) throw new Error('Sign-in is temporarily unavailable. Please try again.');
      if (/^auth\//.test(code)) throw new Error('Unable to sign in right now. Please try again.');
      throw error;
    }
  }, [hydrateAfterSignIn]);

  const loginWithSocial = useCallback(async (provider: 'google' | 'facebook') => {
    try {
      const credential = await signInWithPopup(auth, provider === 'google' ? new GoogleAuthProvider() : new FacebookAuthProvider());
      return await hydrateAfterSignIn(credential.user);
    } catch (error: any) {
      const code = String(error?.code || error?.message || '');
      if (/popup-closed|cancelled|user-cancelled/i.test(code)) throw new Error('Sign-in was cancelled.');
      if (/network|too-many-requests|operation-not-allowed/i.test(code)) throw new Error('Sign-in is temporarily unavailable. Please try again.');
      if (/^auth\//.test(code)) throw new Error('Social sign-in could not be completed. Please try again.');
      throw error;
    }
  }, [hydrateAfterSignIn]);

  const loginWithGoogle = useCallback(() => loginWithSocial('google'), [loginWithSocial]);
  const loginWithFacebook = useCallback(() => loginWithSocial('facebook'), [loginWithSocial]);

  const logout = useCallback(async () => {
    try { await signOut(auth); } catch (err) { console.error('Firebase sign-out failed:', err); }
    try { await fetch(`${API_BASE}/auth/logout`, { method: 'POST', headers: authHeaders() }); } catch (err) { console.error('Logout failed:', err); }
    safeStorage.removeItem('axi_auth_token'); setUser(null); setBalance(0); setLiveBalance(0); setKycStatus('NOT_STARTED');
  }, [authHeaders]);

  // Optimistic local add — persistence happens through the explicit
  // /api/transactions/create calls at each deposit/withdrawal site, so this
  // must not POST as well (it would duplicate every record).
  const addTransaction = useCallback((tx: any) => { setTransactions(prev => [tx, ...prev]); }, []);

  const updateTransactionStatus = useCallback(async (id: string, status: string) => {
    try { const res = await fetch(`${API_BASE}/transactions/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({ status }) }); if (res.ok) setTransactions(prev => prev.map(t => t.id === id ? { ...t, status } : t)); }
    catch (err) { console.error('Update transaction failed:', err); }
  }, [authHeaders]);

  const addOpenPosition = useCallback((pos: any) => setOpenPositions(prev => [...prev, pos]), []);
  const removeOpenPosition = useCallback((id: string) => setOpenPositions(prev => prev.filter(p => p.id !== id)), []);
  const addClosedPosition = useCallback((pos: any) => setClosedPositions(prev => [...prev, pos]), []);
  const addPriceAlert = useCallback((alert: any) => setPriceAlerts(prev => [...prev, alert]), []);
  const removePriceAlert = useCallback((id: string) => setPriceAlerts(prev => prev.filter(a => a.id !== id)), []);
  const addPaymentMethod = useCallback(async (method: any) => {
    try { const res = await fetch(`${API_BASE}/payment-methods`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(method) }); if (res.ok) { const data = await res.json(); setPaymentMethods(prev => [...prev, data]); return data; } }
    catch (err) { console.error('Add payment method failed:', err); }
  }, [authHeaders]);
  const removePaymentMethod = useCallback(async (id: string) => {
    try { await fetch(`${API_BASE}/payment-methods/${id}`, { method: 'DELETE', headers: authHeaders() }); setPaymentMethods(prev => prev.filter(m => m.id !== id)); } catch (err) { console.error('Remove payment method failed:', err); }
  }, [authHeaders]);
  const addReferralInvite = useCallback((invite: any) => setReferralInvites(prev => [...prev, invite]), []);
  const updateReferralInviteStatus = useCallback((id: string, status: string) => setReferralInvites(prev => prev.map(i => i.id === id ? { ...i, status } : i)), []);
  const claimReferralBonus = useCallback((_amount: number, _friendName: string) => { /* server-side */ }, []);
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