import { defineConfig } from 'vite'

const proxy = { '/api': process.env.TICKET_API_URL || 'http://127.0.0.1:8000' }

export default defineConfig({
  cacheDir: '.vite-cache',
  esbuild: { jsx: 'automatic' },
  server: { proxy },
  preview: { proxy },
})
