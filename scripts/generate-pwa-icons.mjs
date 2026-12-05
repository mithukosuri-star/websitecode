#!/usr/bin/env node
/**
 * Generates the PWA icon set in public/ from public/favicon.svg (the gradient
 * club mark). Run it whenever the logo changes:
 *
 *   npm install --no-save sharp && node scripts/generate-pwa-icons.mjs
 *
 * Outputs (committed):
 *   public/pwa-192x192.png          - standard icon (purpose "any")
 *   public/pwa-512x512.png          - standard icon (purpose "any")
 *   public/maskable-icon-512x512.png- maskable icon, mark inside the 80% safe zone
 *   public/apple-touch-icon.png     - iOS home-screen icon (opaque, 180x180)
 *
 * The dark background (#07060B, the app theme color) is painted edge-to-edge so
 * the icon reads the same on light and dark launchers, and maskable variants
 * never show transparent slivers after OS masking.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

let sharp;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.error('[pwa-icons] sharp is required. Run: npm install --no-save sharp');
  process.exit(1);
}

const ROOT = path.resolve(process.cwd());
const SVG = path.join(ROOT, 'public', 'favicon.svg');
// Theme background #07060B
const BG = { r: 0x07, g: 0x06, b: 0x0b, alpha: 1 };

const svgBuffer = readFileSync(SVG);

/**
 * Compose one icon: a solid background square of `size`, with the logo mark
 * scaled to `markFraction` of the canvas and centered.
 */
async function renderIcon({ out, size, markFraction }) {
  const inner = Math.round(size * markFraction);
  const mark = await sharp(svgBuffer, { density: 384 })
    .resize(inner, inner, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: BG } })
    .composite([{ input: mark, gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(ROOT, 'public', out));
  console.log(`[pwa-icons] wrote public/${out} (${size}x${size}, mark ${(markFraction * 100).toFixed(0)}%)`);
}

// "any" purpose icons: mark fills ~72% of the canvas.
await renderIcon({ out: 'pwa-192x192.png', size: 192, markFraction: 0.72 });
await renderIcon({ out: 'pwa-512x512.png', size: 512, markFraction: 0.72 });

// Maskable: the visible safe zone is the central circle of 80% diameter, and the
// mark's arrow tips reach the corners of its square — so keep the mark at ~55%
// to survive circle/squircle masking on every launcher.
await renderIcon({ out: 'maskable-icon-512x512.png', size: 512, markFraction: 0.55 });

// iOS home screen: opaque 180x180 (Apple masks corners aggressively; the mark
// sits at 62% so no arrow tip gets clipped).
await renderIcon({ out: 'apple-touch-icon.png', size: 180, markFraction: 0.62 });

console.log('[pwa-icons] done');
