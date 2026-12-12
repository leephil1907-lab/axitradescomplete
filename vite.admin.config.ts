import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: path.resolve(root, 'admin-console'),
  plugins: [react()],
  build: {
    outDir: path.resolve(root, 'dist-admin'),
    emptyOutDir: true,
    sourcemap: false
  }
});