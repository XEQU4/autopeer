import { fileURLToPath, URL } from 'node:url'
import { createLogger, defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const logger = createLogger()
const logError = logger.error
logger.error = (message, options) => {
  if (message.includes('http proxy error:')) {
    logError('API proxy request failed. Check that the backend is available.', { timestamp: true })
    return
  }
  logError(message, options)
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  customLogger: logger,
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // Keep styles eager: a failed lazy CSS preload can otherwise look recovered
  // on retry while the browser still has no stylesheet for that route.
  build: { cssCodeSplit: false },
  // Root .env is never loaded here. This non-client variable is set by Compose.
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    fs: { strict: true, allow: [fileURLToPath(new URL('.', import.meta.url))] },
    proxy: {
      '^/api(?:/|$)': {
        target: process.env.API_PROXY_TARGET || 'http://127.0.0.1:8000',
        changeOrigin: true,
        // Pass the browser's address so the API can rate-limit per client, not per proxy.
        xfwd: true,
      },
    },
  },
})
