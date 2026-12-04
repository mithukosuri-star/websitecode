import path from 'node:path'
import { defineConfig, loadEnv } from 'vite'
import type { UserConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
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
            if (
              id.includes('/@react-three/') ||
              id.includes('/three-stdlib/') ||
              id.includes('/camera-controls/') ||
              id.includes('/maath/')
            ) {
              return 'vendor-r3f';
            }
            if (id.includes('/three/')) return 'vendor-three';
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
