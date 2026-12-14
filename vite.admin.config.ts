import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: path.resolve(root, 'admin-console'),
  /*
   * The console is deployed two ways: as its own static site at the root, and
   * from the main app at /admin/. BASE_PATH lets one build serve both, and keeps
   * the asset URLs inside the admin bundle independent of where it is mounted.
   */
  base: process.env.ADMIN_BASE_PATH || './',
  plugins: [react()],
  build: {
    outDir: path.resolve(root, 'dist-admin'),
    emptyOutDir: true,
    sourcemap: false
  }
});