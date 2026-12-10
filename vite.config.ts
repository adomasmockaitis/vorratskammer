import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Vorratskammer – smart kochen',
        short_name: 'Vorratskammer',
        description: 'Kochen aus dem Vorrat, Makros tracken, Geschmack lernen – alles lokal.',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#FAF8F5',
        theme_color: '#FAF8F5',
        categories: ['food', 'health', 'lifestyle'],
        shortcuts: [
          { name: 'Rezepte vorschlagen', short_name: 'Kochen', url: './#/kochen', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Vorrat & Scanner', short_name: 'Vorrat', url: './#/vorrat', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Angebote', short_name: 'Angebote', url: './#/vorrat?tab=angebote', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,mjs}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
    }),
  ],
})
