import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        app: fileURLToPath(new URL('./index.html', import.meta.url)),
        cartelera: fileURLToPath(new URL('./cartelera/index.html', import.meta.url)),
      },
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon-32.png', 'icon-192.png', 'icon-512.png', 'icon-brand.svg', 'apple-touch-icon.png'],
      manifest: {
        // Brand book v.2.6 — League × Kinetic. Navy uniform, lava accent.
        // PWA install identity reflects the brand even when classic skin is
        // also available inside the app (user-toggleable at runtime).
        name: 'Hexa Oracle · League',
        short_name: 'HEXA',
        description: 'Hexa Oracle — la liga del análisis. Inteligencia MLB · NBA en tiempo real.',
        theme_color: '#0B2540',
        background_color: '#0B2540',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        categories: ['sports', 'productivity', 'utilities'],
        icons: [
          // Scalable brand mark — first so modern browsers (Android, desktop)
          // prefer it over the PNG fallbacks.
          {
            src: 'icon-brand.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any'
          },
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable'
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Cache the build output + brand SVG icon. PNG screenshots like
        // hexa-mascot-*.png are excluded by the negative glob so they
        // don't bloat the SW precache; icon SVG is small and worth caching.
        globPatterns: ['**/*.{js,css,html,svg}', '**/!(icon-*|favicon-*|apple-touch-icon).png'],
        // The standalone, precached scoreboard must not resolve to the React SPA.
        navigateFallbackDenylist: [/^\/cartelera(?:\/|\?|$)/],
        runtimeCaching: [
          {
            // A cached response must never decide if a session can access the studio.
            urlPattern: ({ url }) => url.pathname === '/api/auth/is-admin' || url.pathname.startsWith('/api/studio-scripts/') || url.pathname.startsWith('/api/cartelera/'),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url }) => url.pathname === '/api/nfl/games',
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^https:\/\/hexa-v4-production\.up\.railway\.app\/api/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              expiration: { maxEntries: 50, maxAgeSeconds: 300 }
            }
          }
        ]
      }
    })
  ],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
