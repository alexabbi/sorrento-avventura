import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base: './' fa funzionare il sito sia su GitHub Pages (utente.github.io/nome-repo/)
// sia su Cloudflare Pages o in locale, senza toccare niente.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 2000 },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: "L'Isola dei Numeri",
        short_name: 'Isola',
        description: 'Esplora un isola 3D, apri i forzieri e sconfiggi il Re Slime risolvendo problemi di matematica.',
        lang: 'it',
        display: 'standalone',
        orientation: 'any',
        background_color: '#1b2a3a',
        theme_color: '#1b2a3a',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,json}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024
      }
    })
  ]
});
