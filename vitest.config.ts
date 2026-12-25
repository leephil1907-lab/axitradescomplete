import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Test-only config: deliberately does NOT reuse vite.config.ts so the
// Tailwind v4 plugin and Express server config stay out of the test graph.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    testTimeout: 10000,
    hookTimeout: 10000,
    // Server-side unit tests live next to the modules they cover under server/.
    // They were previously never collected by vitest at all, which is how the
    // MFA routes kept reading req.user.id (undefined) without a failing test.
    include: ['src/test/**/*.test.{ts,tsx}', 'server/**/*.test.ts'],
  },
});
