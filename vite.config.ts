import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'src/arayuz',
  base: './',
  plugins: [react()],
  build: {
    outDir: '../../dist/arayuz', emptyOutDir: true, target: 'chrome156', assetsInlineLimit: 0,
    modulePreload: { polyfill: false }, reportCompressedSize: false, chunkSizeWarningLimit: 4000,
  },
  test: { root: '.', include: ['test/**/*.test.{ts,tsx}'], testTimeout: 60000 },
} as Parameters<typeof defineConfig>[0]);
