import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X, Minimize2, RefreshCw, ShieldCheck, LogIn, Paperclip, Download, FileText, Mic } from 'lucide-react';
import { ViewType } from '../types';

type Attachment = {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  kind: 'image' | 'audio' | 'file';
};

type Message = {
  id: string;
  sender_role: 'CUSTOMER' | 'ADMIN';
  body: string;
  created_at: string;
  attachments?: Attachment[];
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
  const [messages, setMessages] = useState<Message[]>([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [unread, setUnread] = useState(0);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [attaching, setAttaching] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
        setMessages([]);
        setError('');
        return;
      }
      if (!response.ok || data.success !== true) throw new Error(data.error || 'Support inbox is unavailable.');
      setAuthenticated(true);
      setError('');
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

  /** Send a message, with an optional attached screenshot, file or audio clip. */
  const sendMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = message.trim();
    if ((!text && !pendingFile) || sending) return;
    setSending(true);
    setError('');
    try {
      let response: Response;
      if (pendingFile) {
        /*
         * Attachments go up as the raw body so the server can sniff the real file
         * type rather than trusting a filename. The text rides in a header because
         * the body is the file itself.
         */
        response = await fetch('/api/support/messages', {
          method: 'POST',
          credentials: 'include',
          headers: {
            // A single raw-body content type lets the server read every accepted
            // format; X-File-Type retains the browser's original MIME hint.
            'Content-Type': 'application/octet-stream',
            'X-File-Type': pendingFile.type || 'application/octet-stream',
            'X-File-Name': encodeURIComponent(pendingFile.name),
            'X-Message': encodeURIComponent(text.slice(0, 3000)),
          },
          body: pendingFile,
        });
      } else {
        response = await fetch('/api/support/messages', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: text })
        });
      }
      const data = await response.json().catch(() => ({}));
      if (response.status === 401) {
        setAuthenticated(false);
        throw new Error('Sign in to your Axi account before sending a message.');
      }
      if (!response.ok || data.success !== true) throw new Error(data.error || 'Your message was not saved.');
      setMessage('');
      setPendingFile(null);
      await refresh(true);
    } catch (err: any) {
      setError(err?.message || 'Your message was not sent.');
      showToast?.(err?.message || 'Your message was not sent.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="axi-support-launcher fixed bottom-5 right-5 z-[80] flex flex-col items-end pointer-events-auto">
      {(!isOpen || isMinimized) && (
        /* The reference has ONE small red circular launcher bottom-right, not a
           labelled pill stacked with a second WhatsApp disc. The label is kept
           for screen readers only, and the pill is gone. */
        <button
          type="button"
          onClick={() => { setIsOpen(true); setIsMinimized(false); setUnread(0); }}
          className="relative flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#E3000F] text-white shadow-[0_10px_28px_-8px_rgba(227,0,15,0.75)] transition-transform hover:scale-105"
          aria-label="Open Axi support chat"
          title="Axi Support"
        >
          <MessageCircle size={24} aria-hidden="true" />
          {unread > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-[#E3000F] shadow">{unread}</span>}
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
                <p className="mt-2 text-xs leading-5 text-slate-400">Your conversation will be linked to your registered Axi account so the support team can see your account record.</p>
                <button type="button" onClick={() => setView('login')} className="mt-4 rounded-lg bg-[#E3000F] px-4 py-2 text-xs font-bold text-white">Sign in</button>
              </div>
            ) : messages.length === 0 ? (
              <div className="mx-auto mt-12 max-w-[260px] text-center text-sm text-slate-400">
                <MessageCircle className="mx-auto mb-3 opacity-60" size={28}/>
                <p className="font-semibold text-slate-200">Start a support conversation</p>
                <p className="mt-2 text-xs leading-5">Send a question, screenshot, file or audio clip. Your message will appear in the Axi support inbox and replies will appear here.</p>
              </div>
            ) : messages.map((item) => (
              <div key={item.id} className={item.sender_role === 'CUSTOMER' ? 'flex justify-end' : 'flex justify-start'}>
                <div className={item.sender_role === 'CUSTOMER' ? 'max-w-[84%] rounded-2xl rounded-br-sm bg-[#E3000F] px-3 py-2.5 text-sm text-white' : 'max-w-[84%] rounded-2xl rounded-bl-sm border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-slate-100'}>
                  {item.body && <p className="whitespace-pre-wrap break-words">{item.body}</p>}
                  {(item.attachments || []).map((att) => (
                    <a
                      key={att.id}
                      href={`/api/support/attachments/${att.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={att.kind === 'file' ? att.fileName : undefined}
                      className="mt-1.5 block overflow-hidden rounded-lg border border-white/20 bg-black/20"
                    >
                      {att.kind === 'image' ? (
                        <img src={`/api/support/attachments/${att.id}`} alt={att.fileName} className="max-h-52 w-full object-cover" loading="lazy" />
                      ) : att.kind === 'audio' ? (
                        <span className="flex flex-col gap-1 px-2.5 py-2">
                          <span className="flex items-center gap-2">
                            <Mic size={14} />
                            <span className="truncate text-[11px]">{att.fileName}</span>
                          </span>
                          <audio src={`/api/support/attachments/${att.id}`} controls className="w-full" preload="none" />
                        </span>
                      ) : (
                        <span className="flex items-center gap-2 px-2.5 py-2">
                          <FileText size={14} />
                          <span className="truncate text-[11px]">{att.fileName}</span>
                          <Download size={13} className="ml-auto shrink-0" />
                        </span>
                      )}
                    </a>
                  ))}
                  <p className="mt-1 text-right text-[9px] opacity-65">{item.sender_role === 'ADMIN' ? 'Axi Support' : 'You'} · {timeLabel(item.created_at)}</p>
                </div>
              </div>
            ))}
            {loading && messages.length === 0 && <p className="text-center text-xs text-slate-500">Loading account messages…</p>}
            <div ref={endRef}/>
          </div>

          {error && <div className="border-t border-rose-900/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">{error}</div>}
          {authenticated !== false && (
            <form onSubmit={sendMessage} className="flex flex-col gap-2 border-t border-slate-800 bg-slate-900 p-3">
              {pendingFile && (
                <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs">
                  <Paperclip size={13} className="shrink-0" />
                  <span className="truncate">{pendingFile.name}</span>
                  <span className="ml-auto shrink-0 text-[10px] text-slate-400">{(pendingFile.size / 1024 / 1024).toFixed(1)} MB</span>
                  <button type="button" onClick={() => setPendingFile(null)} className="rounded p-1 text-slate-400 hover:text-white" aria-label="Remove attachment"><X size={13}/></button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,audio/*,.pdf,.txt,.csv,.md,.zip,.doc,.docx,.xls,.xlsx"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    if (file && file.size > 5 * 1024 * 1024) {
                      setError('Attachments must be 5 MB or smaller.');
                      e.target.value = '';
                      return;
                    }
                    if (file && file.size === 0) {
                      setError('Empty files cannot be attached.');
                      e.target.value = '';
                      return;
                    }
                    setError('');
                    setPendingFile(file);
                    // Allow selecting the same file again after removing it.
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={attaching}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-40"
                  aria-label="Attach a screenshot, file or audio clip"
                  title="Attach a screenshot, file or audio clip"
                >
                  <Paperclip size={17}/>
                </button>
                <textarea
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  rows={2}
                  maxLength={3000}
                  placeholder="Write a message to Axi Support…"
                  className="max-h-28 min-h-11 flex-1 resize-y rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-500 focus:border-[#E3000F]"
                />
                <button type="submit" disabled={sending || (!message.trim() && !pendingFile)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E3000F] text-white disabled:cursor-not-allowed disabled:opacity-40" aria-label="Send message">
                  <Send size={17}/>
                </button>
              </div>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
