import React from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import App from './App';
import AppErrorBoundary from './AppErrorBoundary';
import { LanguageProvider } from './i18n/LanguageContext';
import './index.css';
import PwaInstallPrompt from './PwaInstallPrompt';

const root = document.getElementById('root');
if (!root) throw new Error('AXI application root element was not found.');

// Register the root-scoped PWA worker without blocking startup. It caches public
// static assets only; authenticated pages and all API traffic remain network-only.
if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error) => {
      console.warn('AxiTrades offline support could not be initialized.', error);
    });
  }, { once: true });
}

// Recover once if a deployment replaces hashed Vite chunks while an older
// application document is still open.
const preloadRecoveryKey = 'axi:vite-preload-recovery';
try {
  window.setTimeout(() => sessionStorage.removeItem(preloadRecoveryKey), 15000);
} catch {
  // Storage may be disabled; the application remains usable without recovery.
}
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const lastAttempt = Number(sessionStorage.getItem(preloadRecoveryKey) || 0);
    if (Date.now() - lastAttempt < 15000) {
      console.error('A required application chunk is still unavailable after reload.');
      return;
    }
    sessionStorage.setItem(preloadRecoveryKey, String(Date.now()));
    window.location.reload();
  } catch (error) {
    console.error('Unable to recover from a stale application chunk.', error);
  }
});

window.addEventListener('error', (event) => {
  const message = event.message || '';
  if (message.includes('contentWindow') || message.includes('Script error') || message.includes('Cannot listen to the event from the provided iframe')) {
    event.preventDefault();
    event.stopPropagation();
  }
});
window.addEventListener('unhandledrejection', (event) => {
  const message = event.reason instanceof Error ? event.reason.message : String(event.reason || '');
  if (message.includes('contentWindow') || message.includes('Script error') || message.includes('Cannot listen to the event from the provided iframe')) event.preventDefault();
});

createRoot(root).render(
  <MotionConfig reducedMotion="user">
    <LanguageProvider>
      <AppErrorBoundary>
        <App />
        <PwaInstallPrompt />
      </AppErrorBoundary>
    </LanguageProvider>
  </MotionConfig>,
);
