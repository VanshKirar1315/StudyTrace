import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Same-origin /api in development, matching the Vercel rewrite in production.
    proxy: { '/api': { target: 'http://localhost:8000', ws: true } },
  },
})