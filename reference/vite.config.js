import { defineConfig } from 'vite';

// The single source of truth for sizes, bodies and fit targets lives in
// ../inputs/fitting-data.json, so the dev server needs access to the parent.
export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    fs: { allow: ['..'] },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
  },
});
