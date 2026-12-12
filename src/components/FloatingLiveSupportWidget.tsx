import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X, Minimize2, RefreshCw, ShieldCheck, LogIn } from 'lucide-react';
import { ViewType } from '../types';

type Message = {
  id: string;
  sender_role: 'CUSTOMER' | 'ADMIN';
  body: string;
  created_at: string;
};

type Conversation = {
  id: string;
  status: 'OPEN' | 'CLOSED';
  subject: string;
  last_message_at: string;
};

interface FloatingLiveSupportWidgetProps {
  setView: (view: ViewType) => void;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
}

function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function FloatingLiveSupportWidget({ setView, showToast }: FloatingLiveSupportWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [unread, setUnread] = useState(0);
  const endRef = useRef<HTMLDivElement>(null);
  const lastSeenRef = useRef('');

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const response = await fetch('/api/support/conversation', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store'
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setAuthenticated(false);
        setConversation(null);
        setMessages([]);
        setError('');
        return;
      }
      if (!response.ok || data.success !== true) throw new Error(data.error || 'Support inbox is unavailable.');
      setAuthenticated(true);
      setError('');
      setConversation(data.conversation || null);
      const next = Array.isArray(data.messages) ? data.messages : [];
      const last = next[next.length - 1];
      if (last?.id && last.id !== lastSeenRef.current && last.sender_role === 'ADMIN' && !isOpen) {
        setUnread((n) => n + 1);
      }
      if (last?.id) lastSeenRef.current = last.id;
      setMessages(next);
    } catch (err: any) {
      setError(err?.message || 'Support inbox is unavailable.');
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const open = () => { setIsOpen(true); setIsMinimized(false); setUnread(0); };
    window.addEventListener('axi-open-live-support', open);
    return () => window.removeEventListener('axi-open-live-support', open);
  }, []);

  useEffect(() => {
    if (!isOpen || isMinimized) return;
    void refresh();
    const poll = window.setInterval(() => void refresh(true), 4500);
    return () => window.clearInterval(poll);
  }, [isOpen, isMinimized, refresh]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      setUnread(0);
    }
  }, [messages, isOpen, isMinimized]);

  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || sending) return;
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/support/messages', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setAuthenticated(false);
        throw new Error('Sign in to your Axi Trades account before sending a message.');
      }
      if (!response.ok || data.success !== true) throw new Error(data.error || 'Your message was not saved.');
      setMessage('');
      await refresh(true);
    } catch (err: any) {
      setError(err?.message || 'Your message was not sent.');
      showToast?.(err?.message || 'Your message was not sent.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-[80] flex flex-col items-end pointer-events-auto">
      {(!isOpen || isMinimized) && (
        <button
          type="button"
          onClick={() => { setIsOpen(true); setIsMinimized(false); setUnread(0); }}
          className="relative flex items-center gap-3 rounded-full border border-slate-700 bg-slate-950 px-4 py-3 text-white shadow-2xl hover:bg-slate-900"
          aria-label="Open Axi support chat"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E3000F]"><MessageCircle size={18}/></span>
          <span className="hidden sm:flex flex-col text-left"><b className="text-xs uppercase tracking-wide">Axi Support</b><small className="text-[10px] text-slate-300">Secure account messaging</small></span>
          {unread > 0 && <span className="absolute -left-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E3000F] px-1 text-[10px] font-bold">{unread}</span>}
        </button>
      )}

      {isOpen && !isMinimized && (
        <section className="mb-2 flex h-[min(570px,calc(100dvh-7rem))] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 text-white shadow-2xl">
          <header className="flex items-center justify-between border-b border-slate-800 bg-slate-900 px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E3000F]"><ShieldCheck size={19}/></span>
              <div><h3 className="text-sm font-bold">Axi Client Support</h3><p className="text-[10px] text-slate-400">Messages are attached to your account</p></div>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => void refresh()} disabled={loading} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Refresh messages"><RefreshCw size={15}/></button>
              <button type="button" onClick={() => setIsMinimized(true)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Minimize chat"><Minimize2 size={15}/></button>
              <button type="button" onClick={() => setIsOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white" aria-label="Close chat"><X size={16}/></button>
            </div>
          </header>

          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-950 px-3 py-4">
            {authenticated === false ? (
              <div className="mx-auto mt-10 max-w-[270px] text-center">
                <LogIn className="mx-auto mb-3 text-slate-400" size={28}/>
                <h4 className="font-semibold">Sign in to contact support</h4>
                <p className="mt-2 text-xs leading-5 text-slate-400">Your conversation will be linked to your registered Axi Trades account so the support team can see your account record.</p>
                <button type="button" onClick={() => setView('login')} className="mt-4 rounded-lg bg-[#E3000F] px-4 py-2 text-xs font-bold text-white">Sign in</button>
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto mt-12 max-w-[260px] text-center text-sm text-slate-400">
                <MessageCircle className="mx-auto mb-3 opacity-60" size={28}/>
                <p className="font-semibold text-slate-200">Start a support conversation</p>
                <p className="mt-2 text-xs leading-5">Send your question. Your message will appear in the AXI administrator inbox and replies will appear here.</p>
              </div>
            ) : messages.map((item) => (
              <div key={item.id} className={item.sender_role === 'CUSTOMER' ? 'flex justify-end' : 'flex justify-start'}>
                <div className={item.sender_role === 'CUSTOMER' ? 'max-w-[84%] rounded-2xl rounded-br-sm bg-[#E3000F] px-3 py-2.5 text-sm text-white' : 'max-w-[84%] rounded-2xl rounded-bl-sm border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100'}>
                  <p className="whitespace-pre-wrap break-words">{item.body}</p>
                  <p className="mt-1 text-right text-[9px] opacity-65">{item.sender_role === 'ADMIN' ? 'Axi Support' : 'You'} · {timeLabel(item.created_at)}</p>
                </div>
              </div>
            ))}
            {loading && messages.length === 0 && <p className="text-center text-xs text-slate-500">Loading account messages…</p>}
            <div ref={endRef}/>
          </div>

          {error && <div className="border-t border-rose-900/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">{error}</div>}
          {authenticated !== false && (
            <form onSubmit={sendMessage} className="flex items-end gap-2 border-t border-slate-800 bg-slate-900 p-3">
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={2}
                maxLength={3000}
                placeholder="Write a message to Axi Support…"
                className="max-h-28 min-h-11 flex-1 resize-y rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#E3000F]"
              />
              <button type="submit" disabled={sending || !message.trim()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E3000F] text-white disabled:cursor-not-allowed disabled:opacity-40" aria-label="Send message">
                <Send size={17}/>
              </button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
