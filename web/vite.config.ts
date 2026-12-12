/// <reference types="vitest/config" />
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

// The server swaps __TOKEN__ in the built index.html. In dev, Vite does it with the
// token that scripts/dev.js shares with the server through MIXLANE_TOKEN.
const devToken = (): Plugin => ({
  name: 'mixlane-dev-token',
  apply: 'serve', // the production build keeps __TOKEN__ for the server to fill in
  transformIndexHtml: (html) => html.replace('__TOKEN__', process.env.MIXLANE_TOKEN ?? 'dev'),
})

const api = process.env.MIXLANE_API ?? 'http://127.0.0.1:47891'
const proxy = { target: api, changeOrigin: true } // the server checks Host, so the origin must be rewritten

export default defineConfig({
  plugins: [react(), tailwindcss(), devToken()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@core': path.resolve(import.meta.dirname, '../src/core'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    fs: { allow: ['..'] },
    proxy: { '/api': proxy, '/media': proxy, '/cache': proxy },
  },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 1000 }, // a local app: bundle size costs nothing over a network
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
