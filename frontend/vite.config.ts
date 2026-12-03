import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), react()],
  server: {
    host: true,
    allowedHosts: process.env.RESQ_TUNNEL_HOST
      ? [process.env.RESQ_TUNNEL_HOST, '.trycloudflare.com']
      : ['.trycloudflare.com'],
    proxy: {
      '/api': 'http://127.0.0.1:5001',
      '/socket.io': {
        target: 'http://127.0.0.1:5001',
        ws: true,
      },
    },
  },
})
