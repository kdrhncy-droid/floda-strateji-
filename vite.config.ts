import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: null,
        includeManifestIcons: true,
        manifest: {
          id: '/',
          name: 'Floda: Çağların Hükümdarı',
          short_name: 'Floda',
          description:
            '1440, 1934 ve 2026 dönemlerinde duraklatılabilir gerçek zamanlı dünya haritası, derin diplomasi, ekonomi, teknoloji ve ordu yönetimi sunan çevrimdışı büyük strateji oyunu.',
          theme_color: '#15120F',
          background_color: '#15120F',
          display: 'standalone',
          orientation: 'landscape',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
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
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: '/index.html',
          navigateFallbackAllowlist: [/^\/($|\?)/, /^\/[^.]*$/],
          navigateFallbackDenylist: [/^\/api\//, /^\/ws\b/, /^\/version\.json$/],
          ignoreURLParametersMatching: [/.*/],
          globPatterns: [
            '**/*.{js,css,html,ico,svg,json,woff,woff2,jpg,jpeg,png,webp,avif}',
            'pwa-*.png',
            'assets/audio/**/*.mp3',
          ],
          globIgnores: [
            '**/version.json',
            '**/game_map_*.png',
            '**/game_screenshot_*.png',
          ],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /\/assets\/.*\.(?:jpg|jpeg|png|webp|avif|mp3|wav|ogg)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'floda-media-assets-cache',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
        react: path.resolve(import.meta.dirname, 'node_modules/react'),
        'react-dom': path.resolve(import.meta.dirname, 'node_modules/react-dom'),
      },
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      holdUntilCrawlEnd: true,
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'zustand',
        'zustand/react/shallow',
        'lucide-react',
        'd3-geo',
        'rbush',
        'topojson-client',
        'idb-keyval',
      ],
    },
    worker: {
      format: 'es',
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (
                id.includes('/react/') ||
                id.includes('/react-dom/') ||
                id.includes('/scheduler/') ||
                id.includes('/zustand/')
              ) {
                return 'vendor-react';
              }
              if (
                id.includes('/d3-geo/') ||
                id.includes('/d3-array/') ||
                id.includes('/topojson-client/') ||
                id.includes('/rbush/') ||
                id.includes('/world-atlas/')
              ) {
                return 'vendor-geo';
              }
              if (id.includes('/lucide-react/')) {
                return 'vendor-icons';
              }
            }
            if (id.includes('/src/data/')) {
              return 'game-data';
            }
            if (id.includes('/src/engine/')) {
              return 'game-engine';
            }
            if (id.includes('/src/i18n/')) {
              return 'game-i18n';
            }
            if (id.includes('/src/components/drawers/')) {
              return 'game-drawers';
            }
            if (id.includes('/src/components/modals/')) {
              return 'game-modals';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      allowedHosts: true as const,
      hmr: process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
