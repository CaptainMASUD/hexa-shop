import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'motion-vendor': ['framer-motion'],
          'charts-vendor': ['recharts'],
          'icons-vendor': ['@hugeicons/react', '@hugeicons/core-free-icons', 'react-icons'],
          'http-vendor': ['axios'],
        },
      },
    },
  },
})
