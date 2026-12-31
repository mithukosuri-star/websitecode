import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import type { UserConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import {
  assertPublicEnvIsSafe,
  securityHeaders,
  stripPlatformPublicEnv,
  stripPreviewTelemetryPlugin,
} from './scripts/securityConfig.mjs'

// https://vite.dev/config/
export default defineConfig(async ({ mode, command }) => {
  const isProductionBuild = command === 'build' && mode === 'production';
  const arenaPreviewOptIn = process.env.ARENA_PREVIEW_BUILD === 'true';

  // Inspect every env source (process + .env files), but ONLY expose VITE_*.
  // Never `define` process.env.* or enable NEXT_PUBLIC_: doing so can silently
  // bake server-only secrets into the client bundle.
  const fileEnv = loadEnv(mode, process.cwd(), '');
  assertPublicEnvIsSafe(process.env, 'process.env');
  assertPublicEnvIsSafe(fileEnv, `.env (${mode})`);
  // Prevent Vercel's injected VITE_VERCEL_* system vars from entering import.meta.env.
  stripPlatformPublicEnv(process.env);

  const plugins: NonNullable<UserConfig['plugins']> = [
    react(),
    tailwindcss(),
    // Installable PWA: web app manifest + service worker for install prompts
    // (Chrome/Edge desktop & Android, iOS "Add to Home Screen"). Offline
    // support is intentionally NOT a goal — we only precache the static app
    // shell so the app qualifies as installable and updates cleanly.
    VitePWA({
      registerType: 'autoUpdate',
      // Emit an external registerSW.js (not an inline script): the production
      // CSP in scripts/securityConfig.mjs / vercel.json is `script-src 'self'`.
      injectRegister: 'script',
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'maskable-icon-512x512.png',
      ],
      manifest: {
        id: '/',
        name: "Coders' Club BBIT",
        short_name: "Coders' Club",
        description:
          "Coders' Club BBIT — a student-led technology community at Budge Budge Institute of Technology, Kolkata. We build what's next.",
        theme_color: '#07060B',
        background_color: '#07060B',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        categories: ['education', 'technology'],
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
          {
            src: '/maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache the document shell and its eager entry dependencies only.
        // Lazy 3D scenes, admin code, and other feature chunks are fetched only
        // when used; they should not compete with mobile startup or updates.
        globPatterns: [
          'index.html',
          'registerSW.js',
          'assets/index-*.js',
          'assets/index-*.css',
          'assets/vendor-react-*.js',
          'assets/vendor-motion-*.js',
          // NOTE: vendor-supabase is intentionally NOT precached. Since the
          // Supabase client moved behind a lazy import it is no longer part of
          // the app shell, and precaching it would push ~59 kB gzip onto every
          // first visit (and every SW update) for nothing.
        ],
        // No runtime caching whatsoever: Supabase (public views, admin data,
        // auth, RPCs) must never be cached by the service worker — those
        // responses are private/session-scoped. Keep this empty.
        runtimeCaching: [],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
    }),
    stripPreviewTelemetryPlugin({ strip: isProductionBuild && !arenaPreviewOptIn }),
  ];

  if (!isProductionBuild || arenaPreviewOptIn) {
    try {
      // @ts-expect-error optional Arena source-tag plugin injected in preview sandboxes
      const m = await import('./.vite-source-tags.js');
      plugins.push(m.sourceTags());
    } catch {
      // Optional plugin not present in standard builds.
    }
  }

  const config: UserConfig = {
    plugins,
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), 'src'),
      },
    },
    envPrefix: 'VITE_',
    server: {
      // Bind on all interfaces for Arena's live preview proxy (*.e2b.app) and
      // deployed preview hosts (*.arcada.app). IP hosts & localhost are always
      // accepted by Vite; disallowing arbitrary Host headers prevents DNS rebinding.
      host: '0.0.0.0',
      port: 5173,
      strictPort: false,
      allowedHosts: ['.e2b.app', '.arcada.app'],
      headers: securityHeaders({ dev: true }),
    },
    preview: {
      host: '0.0.0.0',
      allowedHosts: ['.e2b.app', '.arcada.app'],
      headers: securityHeaders({ dev: false }),
    },
    esbuild: {
      // Remove console.log/debugger statements from production bundles while
      // preserving console.warn/error for real diagnostics.
      drop: isProductionBuild ? ['debugger'] : [],
      pure: isProductionBuild ? ['console.log', 'console.debug', 'console.info'] : [],
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 650,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/framer-motion/')) return 'vendor-motion';
            if (id.includes('/@supabase/')) return 'vendor-supabase';
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/react-router') ||
              id.includes('/scheduler/')
            ) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
  };

  return config;
})
