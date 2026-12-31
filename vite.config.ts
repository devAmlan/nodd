import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The API runs next to Vite, started by the same command.
  server: { proxy: { '/api': 'http://localhost:8787' } },
  optimizeDeps: {
    // Only the worker imports these, so Vite would otherwise prepare them during the first import.
    include: ['fflate', 'fzstd', 'kiwi-schema'],
  },
})
