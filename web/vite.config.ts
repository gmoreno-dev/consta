import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { PAGES, SECURITY } from './vercel'

// Same path as in production, where Vercel sends /api to Render: one domain, so the login cookie just works.
const proxy = {
  '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:8000', rewrite: (path: string) => path.slice(4) },
}

export default defineConfig({
  plugins: [react()],
  appType: 'mpa',
  build: {
    assetsInlineLimit: 0, // the security policy blocks data: URLs
    rolldownOptions: { input: ['index', '404', ...PAGES].map((page) => `${page}.html`) },
  },
  server: { proxy },
  // The tests run here, so the real security headers get tested too.
  preview: { proxy, headers: SECURITY },
})
