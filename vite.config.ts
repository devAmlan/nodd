import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: {
    // Only the worker imports these, so Vite would otherwise prepare them during the first import.
    include: ['fflate', 'fzstd', 'kiwi-schema'],
  },
})
