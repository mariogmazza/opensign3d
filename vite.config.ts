import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

// Static, base-path-agnostic build: the whole app can be served from any
// static host (GitHub Pages included) under any path. No backend.
export default defineConfig({
  base: './',
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'install.js', 'fonts/*.ttf', 'fonts/FONTS.md', 'fonts/catalog.json', 'cut-guide.mp4', 'cut-guide.webm'],
      manifest: {
        name: 'OpenSign3D — make a light-up sign',
        short_name: 'OpenSign3D',
        description:
          'Design a 3D-printed LED sign on your phone, guided step by step.',
        theme_color: '#121212',
        background_color: '#121212',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        // Precache everything the app needs offline, WASM kernel and fonts
        // included (TECH-PLAN §1.4). OCCT/STEP is never precached.
        // png added in Wave 10: the Code2Image scene artwork in
        // public/art/ must be available offline like everything else.
        globPatterns: ['**/*.{js,css,html,wasm,ttf,svg,md,png}'],
        maximumFileSizeToCacheInBytes: 16 * 1024 * 1024,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  worker: {
    format: 'es',
  },
});
