import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En développement, /api et /health sont relayés vers l'api-gateway :
// même origine pour le navigateur, donc pas besoin de CORS dans le back.
const gateway = process.env.GATEWAY_URL || 'http://localhost:8080'

const ia = process.env.IA_URL || 'http://localhost:8090'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: { '/api': gateway, '/health': gateway, '/ia': ia },
  },
})
