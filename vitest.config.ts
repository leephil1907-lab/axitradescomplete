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
    include: ['src/test/**/*.test.{ts,tsx}'],
  },
});
