import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  server: {
    port: 8080
  },
  build: {
    rolldownOptions: {
      onLog(level, log, handler) {
        // libheif.js has a Node-only branch requiring fs/path/crypto; it never runs in the browser
        if (
          log.message.includes('externalized for browser compatibility') &&
          log.message.includes('libheif')
        )
          return
        handler(level, log)
      }
    }
  },
  plugins: [
    tailwindcss(),
    vue(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png'],
      workbox: {
        // On-demand WASM decoders: don't make every PWA install download them upfront
        globIgnores: ['**/libheif-*.wasm', '**/ort-wasm-*.wasm'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024
      },
      manifest: {
        name: 'Biset Report',
        short_name: 'Biset',
        description: 'Receipt management for copy to sheets report',
        theme_color: '#ffffff',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  }
})
