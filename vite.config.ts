import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png', 'version.json'],
      manifest: {
        name: 'Floda: Çağların Hükümdarı',
        short_name: 'Floda',
        description:
          'Floda: Çağların Hükümdarı — duraklatılabilir gerçek zamanlı dünya haritası, derin diplomasi, ekonomi, teknoloji ve ordu yönetimi sunan büyük strateji oyunu.',
        theme_color: '#15120F',
        background_color: '#110F0D',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
        // Precache only the app shell. Large art/audio files are cached on demand below,
        // so a small UI update does not force an iPhone to download the whole library again.
        globPatterns: ['**/*.{js,css,html,ico,svg,json,woff2}'],
        globIgnores: ['assets/aistudio/**/*', 'assets/images/**/*', 'assets/audio/**/*'],
        navigateFallbackDenylist: [/^\/api\//, /^\/ws\b/],
        runtimeCaching: [
          {
            urlPattern: ({ request }) =>
              request.destination === 'image' || request.destination === 'audio',
            handler: 'CacheFirst',
            options: {
              cacheName: 'floda-media-v1',
              cacheableResponse: { statuses: [0, 200] },
              expiration: {
                maxEntries: 220,
                maxAgeSeconds: 60 * 60 * 24 * 30,
                purgeOnQuotaError: true,
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
