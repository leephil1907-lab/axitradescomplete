import { afterEach, afterAll, vi } from 'vitest';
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
    let body: unknown = { ok: true };
    if (url.includes('/api/auth/me')) body = { ok: true, user: null };
    if (url.includes('/api/markets/quotes')) body = {};
    if (url.includes('/api/support/whatsapp')) body = { enabled: false };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  })
);

afterEach(() => {
  cleanup();
});

afterAll(() => {
  liveMarketFeed.stop();
  vi.unstubAllGlobals();
});
