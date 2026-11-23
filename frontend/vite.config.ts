import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development Vite forwards /api to Flask, so the browser sees one origin and the
// session cookie works. `npm run build` writes dist/, which Flask serves for the demo.
// If Flask runs on another port: SIMRIG_API=http://127.0.0.1:5001 npm run dev
const api = process.env.SIMRIG_API ?? 'http://127.0.0.1:5000'

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': api } },
  build: {
    // three.js, React Three Fiber and drei share one lazily loaded chunk of about 1 MB.
    chunkSizeWarningLimit: 1200,
  },
})
