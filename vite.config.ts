import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

const THEME = '#0F0B09'

/*
 * Content-Security-Policy as a <meta> tag in production builds, so it also protects the Android app (the
 * host's response headers in netlify.toml / vercel.json only apply on the web, where both are enforced and
 * the stricter header wins). 'unsafe-inline' scripts are allowed here only because very old Android WebViews
 * inject Capacitor's bridge as an inline script; the web header still forbids them. Not added in dev, where
 * Vite's React refresh needs inline scripts.
 */
const META_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://images.openfoodfacts.org",
  "connect-src 'self' https://generativelanguage.googleapis.com https://world.openfoodfacts.org",
  "font-src 'self' data:",
  "worker-src 'self'",
  "manifest-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ')

const cspMeta: Plugin = {
  name: 'csp-meta',
  apply: 'build',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: META_CSP }, injectTo: 'head-prepend' }],
}
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string }

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  // The privacy notice and About screen show this address. Set it before publishing (see README).
  if (command === 'build' && !loadEnv(mode, process.cwd(), 'VITE_').VITE_CONTACT_EMAIL) {
    console.warn('VITE_CONTACT_EMAIL is not set: the privacy notice will have no contact address. See README, "Before you publish".')
  }
  return {
    define: { __APP_VERSION__: JSON.stringify(version) },
    plugins: [
      react(),
      cspMeta,
      // Self-signed cert so the camera works when testing on a phone over Wi-Fi (camera needs HTTPS).
      // `--mode http` skips it for plain http://localhost (already a secure context on the computer itself).
      mode !== 'http' && basicSsl({ name: 'gym-diet-tracker' }),
      VitePWA({
        // 'prompt' rather than auto-reload so an update never interrupts a live workout.
        registerType: 'prompt',
        injectRegister: false,
        pwaAssets: { config: true, overrideManifestIcons: true },
        manifest: {
          name: 'Gym & Diet Tracker',
          short_name: 'Gym & Diet',
          description: 'Track workouts, Indian-friendly diet, body metrics and progress. Local-first.',
          theme_color: THEME,
          background_color: THEME,
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          lang: 'en-IN',
          categories: ['health', 'fitness', 'lifestyle'],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}', '**/*latin-*.woff2', '**/*latin-wght*.woff2'],
          // The Gemini SDK and ZXing are big and only needed when scanning (Gemini needs internet anyway;
          // ZXing is the iOS barcode fallback), so they're cached on first use instead of at install.
          // Capacitor is only used inside the Android app, which never runs the service worker.
          globIgnores: ['**/vendor-genai-*.js', '**/vendor-zxing-*.js', '**/vendor-capacitor-*.js'],
          navigateFallback: 'index.html',
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: ({ url }) => /\/assets\/vendor-(genai|zxing)-/.test(url.pathname),
              handler: 'CacheFirst',
              options: { cacheName: 'lazy-vendor', expiration: { maxEntries: 8 } },
            },
            {
              // Product photos from Open Food Facts, so saved products still show their pack offline.
              urlPattern: ({ url }) => url.hostname === 'images.openfoodfacts.org',
              handler: 'CacheFirst',
              options: {
                cacheName: 'off-images',
                expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 60, purgeOnQuotaError: true },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
          // Opens the app on the right screen when a reminder notification is tapped.
          importScripts: ['sw-notifications.js'],
        },
        devOptions: { enabled: false },
      }),
    ],
    build: {
      rolldownOptions: {
        output: {
          // Stable names for the heavy on-demand libraries (see globIgnores above).
          codeSplitting: {
            groups: [
              { name: 'vendor-genai', test: /node_modules[\\/]@google[\\/]genai/ },
              { name: 'vendor-zxing', test: /node_modules[\\/]@zxing[\\/]/ },
              { name: 'vendor-capacitor', test: /node_modules[\\/]@capacitor[\\/]/ },
            ],
          },
        },
      },
    },
    server: {
      host: true,
    },
  }
})
