import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { TranslationProvider } from './i18n/TranslationProvider';
import AppErrorBoundary from './AppErrorBoundary';
import '@fontsource-variable/inter';
import '@fontsource-variable/manrope';
import '@fontsource/jetbrains-mono';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('AXI application root element was not found.');

// A deployment can replace hashed Vite chunks while a visitor still has an
// older HTML document open. Recover once by fetching the current document;
// never loop indefinitely if the new build is also missing a chunk.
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
  <TranslationProvider>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </TranslationProvider>,
);
