import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH wird im GitHub-Pages-Workflow gesetzt (z. B. "/Gym-Progress-Tracker/").
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev') },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // 3D-Figur gleich mit der App laden: Animationen starten sofort und gehen auch ohne Empfang im Gym
        globPatterns: ['**/*.{js,css,html}', 'assets/human-*.bin', 'galan/*'],
        // Muskelbilder im Training: einmal geladen, auch ohne Empfang im Gym da
        runtimeCaching: [
          { urlPattern: ({ url }) => url.pathname.includes('/muskeln/'), handler: 'StaleWhileRevalidate', options: { cacheName: 'muskeln', expiration: { maxEntries: 80 } } },
          { urlPattern: ({ url }) => url.pathname.includes('/technik/'), handler: 'StaleWhileRevalidate', options: { cacheName: 'technik', expiration: { maxEntries: 300 } } },
        ],
      },
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'HopTrack',
        short_name: 'HopTrack',
        description: 'Dein Gym-Tracker für mehr als ein Studio',
        lang: 'de',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
