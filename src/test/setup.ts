import { afterEach, afterAll, vi } from 'vitest';

// Firebase's client SDK talks to Google servers. The app now signs users in
// through it (email/password + social popups), so stub the entry points the
// app calls — flows stay deterministic and offline. Real provider classes and
// registration helpers are preserved via importOriginal.
vi.mock('firebase/auth', async importOriginal => {
  const actual: Record<string, any> = await importOriginal();
  return {
    ...actual,
    signInWithEmailAndPassword: vi.fn(async () => {
      const error: any = new Error('Firebase: Invalid login credentials.');
      error.code = 'auth/invalid-credential';
      throw error;
    }),
    signInWithPopup: vi.fn(async () => {
      const error: any = new Error('Firebase: The popup has been closed by the user before finalizing the operation.');
      error.code = 'auth/popup-closed-by-user';
      throw error;
    }),
    signOut: vi.fn(async () => {}),
    onAuthStateChanged: vi.fn((_auth: unknown, callback: (user: unknown) => void) => {
      callback(null);
      return () => {};
    }),
    createCustomToken: vi.fn(async (uid: string) => `test-token-${uid}`),
    createAuthUserResolver: vi.fn(() => ({
      user: {
        uid: 'demo-uid',
        email: 'demo@example.com',
        displayName: 'Demo User',
        getIdToken: async () => 'demo-id-token',
      },
    })),
    verifyPasswordResetCode: vi.fn(async () => {
      const error: any = new Error('Firebase: The action code is invalid.');
      error.code = 'auth/invalid-action-code';
      throw error;
    }),
    applyActionCode: vi.fn(async () => {}),
    confirmPasswordReset: vi.fn(async () => {}),
  };
});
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
