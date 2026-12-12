import { afterEach, afterAll, vi } from 'vitest';

// Authentication is handled by the PostgreSQL-backed AXI session API.
import { cleanup } from '@testing-library/react';
import { liveMarketFeed } from '../services/liveMarketFeed';

// ---------------------------------------------------------------------------
// jsdom is missing a handful of browser APIs the app touches on mount.
// ---------------------------------------------------------------------------

class IntersectionObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
}
(globalThis as any).IntersectionObserver =
  (globalThis as any).IntersectionObserver || IntersectionObserverStub;

window.scrollTo = (() => {}) as any;

class WebSocketStub {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = WebSocketStub.OPEN;
  onopen: ((event: any) => void) | null = null;
  onmessage: ((event: any) => void) | null = null;
  onerror: ((event: any) => void) | null = null;
  onclose: ((event: any) => void) | null = null;
  constructor(public url: string) {}
  addEventListener() {}
  removeEventListener() {}
  send() {}
  close() { this.readyState = WebSocketStub.CLOSED; }
}
vi.stubGlobal('WebSocket', WebSocketStub);


if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as any;
}

// jsdom lacks the <dialog> methods used by the signup dialog.
const dialogProto = HTMLDialogElement.prototype as any;
if (dialogProto && !dialogProto.showModal) {
  dialogProto.showModal = function () {
    this.open = true;
    this.setAttribute('open', '');
  };
  dialogProto.close = function () {
    this.open = false;
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

// ---------------------------------------------------------------------------
// Network: every fetch resolves with an empty-but-valid JSON payload so no
// mount-time request can reject (relative URLs are illegal in Node fetch).
// ---------------------------------------------------------------------------
vi.stubGlobal(
  'fetch',
  vi.fn(async (input: any) => {
    const url = String(input);
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (url.includes('/api/auth/login')) return json({ error: 'Invalid email or password.' }, 401);
    if (url.includes('/api/auth/password-reset/request')) return json({ ok: true });
    if (url.includes('/api/auth/me')) return json({ ok: true, user: null });
    if (url.includes('/api/markets/quotes')) return json({});
    if (url.includes('/api/support/whatsapp')) return json({ enabled: false });
    return json({ ok: true });
  })
);

afterEach(() => {
  cleanup();
});

afterAll(() => {
  liveMarketFeed.stop();
  vi.unstubAllGlobals();
});
