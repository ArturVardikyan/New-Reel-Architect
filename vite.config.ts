/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: {
    alias: { '@engine': fileURLToPath(new URL('./src/engine', import.meta.url)) },
  },
  server: { port: 5520, strictPort: true },
  build: {
    // The only chunk above the default 500 kB is PixiJS itself (one library, cached separately).
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        // Long-lived vendor chunks cache well and keep the app chunk small.
        manualChunks: {
          pixi: ['pixi.js'],
          react: ['react', 'react-dom'],
          motion: ['gsap', 'mobx'],
        },
      },
    },
  },
  test: {
    // Engine tests run headless in node; interface tests (*.test.tsx) run in jsdom.
    environment: 'node',
    environmentMatchGlobs: [['src/**/*.test.tsx', 'jsdom']],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['src/playground/__tests__/setup.ts'],
    restoreMocks: true,
  },
});
