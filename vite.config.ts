import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['cesto-cart-192.png', 'cesto-cart-512.png', 'cesto-cart-maskable-512.png', 'cesto-cart-apple.png'],
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      manifest: {
        name: 'Cesto — Tickets, Nevera y Precios',
        short_name: 'Cesto',
        description: 'Escanea tickets de supermercado, controla caducidades de tu nevera, compara precios y sincroniza con Velt vía GitHub Gist.',
        theme_color: '#0a0a0a',
        background_color: '#0a0a0a',
        display: 'standalone',
        orientation: 'any',
        lang: 'es',
        icons: [
          {
            src: 'cesto-cart-192.png?v=2',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'cesto-cart-512.png?v=2',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'cesto-cart-maskable-512.png?v=2',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
