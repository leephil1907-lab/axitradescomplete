import { useState, useCallback, useEffect } from 'react';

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

  useEffect(() => {
    const checkSession = async () => {
      try { const res = await fetch(`${API_BASE}/auth/me`, { headers: authHeaders() }); if (res.ok) { const data = await res.json(); setUser(data.user); setBalance(data.balance || 0); setLiveBalance(data.liveBalance || 0); setKycStatus(data.kycStatus || 'NOT_STARTED'); } }
      catch (err) { console.error('Session check failed:', err); }
      finally { setLoading(false); }
    };
    checkSession();
  }, [authHeaders]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    const res = await fetch(`${API_BASE}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
    if (!res.ok) throw new Error('Invalid email or password.');
    const data = await res.json();
    safeStorage.setItem('axi_auth_token', data.token);
    setUser(data.user); setBalance(data.balance || 0); setLiveBalance(data.liveBalance || 0);
    return data;
  }, []);

  const loginWithGoogle = useCallback(() => { window.location.href = `${API_BASE}/auth/google`; }, []);
  const loginWithFacebook = useCallback(() => { window.location.href = `${API_BASE}/auth/facebook`; }, []);

  const logout = useCallback(async () => {
    try { await fetch(`${API_BASE}/auth/logout`, { method: 'POST', headers: authHeaders() }); } catch (err) { console.error('Logout failed:', err); }
    safeStorage.removeItem('axi_auth_token'); setUser(null); setBalance(0); setLiveBalance(0); setKycStatus('NOT_STARTED');
  }, [authHeaders]);

  const addTransaction = useCallback(async (tx: any) => {
    try { const res = await fetch(`${API_BASE}/transactions`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(tx) }); if (res.ok) { const data = await res.json(); setTransactions(prev => [data, ...prev]); return data; } }
    catch (err) { console.error('Add transaction failed:', err); }
  }, [authHeaders]);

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
    loginWithEmail, loginWithGoogle, loginWithFacebook, logout,
  };
}