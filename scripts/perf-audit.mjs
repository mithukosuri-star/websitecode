#!/usr/bin/env node
/**
 * Static performance budget audit for the production build.
 *
 * This script does NOT pretend to be Lighthouse. It measures the things that can
 * be measured deterministically from `dist/` after `npm run build`:
 *
 *   1. The *initial* (eager) JS + CSS the browser must fetch before first paint,
 *      derived from the emitted `index.html` (entry script + modulepreload +
 *      stylesheet links).
 *   2. Every lazily-fetched JS chunk, sorted by size, so lazy loading decisions
 *      stay visible.
 *   3. The static image payload under `public/` including dimensions, and flags
 *      oversized images.
 *   4. Modelled transfer time for common mobile network profiles, so a budget
 *      regression shows up in CI instead of on a phone.
 *
 * Usage:
 *   npm run build && node scripts/perf-audit.mjs [--json]
 *   node scripts/perf-audit.mjs --baseline .perf/baseline.json   # compare
 */
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import process from 'node:process';

const distDir = path.resolve(process.cwd(), 'dist');
const publicDir = path.resolve(process.cwd(), 'public');

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const baselineIdx = args.indexOf('--baseline');
const baselinePath = baselineIdx >= 0 ? args[baselineIdx + 1] : null;

const KB = 1024;

function fileBytes(file) {
  return statSync(file).size;
}

function gzipBytes(file) {
  return zlib.gzipSync(readFileSync(file), { level: 9 }).length;
}

function brotliBytes(file) {
  return zlib.brotliCompressSync(readFileSync(file), {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: fileBytes(file),
    },
  }).length;
}

function measure(file) {
  const raw = fileBytes(file);
  return {
    file,
    raw,
    gzip: gzipBytes(file),
    brotli: brotliBytes(file),
  };
}

/**
 * Vercel serves pre-compressed Brotli/Gzip, so the numbers a phone actually
 * downloads are the compressed ones. We report gzip (the floor every host
 * supports) and brotli (what Vercel actually negotiates).
 */
function parseInitialAssets() {
  const htmlPath = path.join(distDir, 'index.html');
  const html = readFileSync(htmlPath, 'utf8');

  const refs = new Set();
  // Entry module(s)
  for (const m of html.matchAll(/<script[^>]*src="([^"]+\.js)"/g)) refs.add(m[1]);
  // <link rel="modulepreload" href="...">
  for (const m of html.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="([^"]+\.js)"/g)) refs.add(m[1]);
  // Stylesheets
  for (const m of html.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+\.css)"/g)) refs.add(m[1]);
  // Cross-check: some Vite versions emit href before rel.
  for (const m of html.matchAll(/<link[^>]*href="([^"]+\.(?:js|css))"[^>]*rel="(?:modulepreload|stylesheet)"/g)) refs.add(m[1]);

  const assets = [];
  for (const ref of refs) {
    const abs = path.join(distDir, ref.replace(/^\//, ''));
    try {
      assets.push({ ref, ...measure(abs) });
    } catch {
      /* referenced asset missing — build validation catches that elsewhere */
    }
  }
  return { html, assets };
}

function listChunks(initialRefs) {
  const assetDir = path.join(distDir, 'assets');
  let names = [];
  try {
    names = readdirSync(assetDir).filter((n) => n.endsWith('.js'));
  } catch {
    return [];
  }
  const initialFiles = new Set(initialRefs.map((r) => path.basename(r)));
  return names
    .filter((n) => !initialFiles.has(n))
    .map((n) => ({ name: n, ...measure(path.join(assetDir, n)) }))
    .sort((a, b) => b.raw - a.raw);
}

function walkImages(dir, base = '') {
  let out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry);
    const rel = base ? `${base}/${entry}` : entry;
    if (statSync(full).isDirectory()) out = out.concat(walkImages(full, rel));
    else if (/\.(?:png|jpe?g|webp|avif|svg)$/i.test(entry)) {
      out.push({ rel, bytes: fileBytes(full) });
    }
  }
  return out;
}

/** PNG/JPEG intrinsic size read straight from the header (no image libs). */
function imageSize(file) {
  const buf = readFileSync(file);
  if (buf.slice(1, 4).toString() === 'PNG') {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: 'png' };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let off = 2;
    while (off < buf.length) {
      if (buf[off] !== 0xff) {
        off += 1;
        continue;
      }
      const marker = buf[off + 1];
      const len = buf.readUInt16BE(off + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { w: buf.readUInt16BE(off + 7), h: buf.readUInt16BE(off + 5), type: 'jpeg' };
      }
      off += 2 + len;
    }
    return null;
  }
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') {
    const fmt = buf.slice(12, 16).toString();
    if (fmt === 'VP8X') {
      return {
        w: 1 + buf.readUIntLE(24, 3),
        h: 1 + buf.readUIntLE(27, 3),
        type: 'webp',
      };
    }
    if (fmt === 'VP8 ') {
      return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff, type: 'webp' };
    }
    if (fmt === 'VP8L') {
      const b = buf.readUInt32LE(21);
      return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1, type: 'webp' };
    }
    return { w: 0, h: 0, type: 'webp' };
  }
  if (buf.slice(4, 12).toString().includes('avif')) {
    // AVIF: walk to the `ispe` (image spatial extents) box for real dimensions.
    const idx = buf.indexOf(Buffer.from('ispe'));
    if (idx > 0) {
      return { w: buf.readUInt32BE(idx + 8), h: buf.readUInt32BE(idx + 12), type: 'avif' };
    }
    return { w: 0, h: 0, type: 'avif' };
  }
  return null;
}

// --- network models -------------------------------------------------------
// Downstream throughput after TCP/TLS ramp-up, roughly matching Chrome
// DevTools "Slow 4G" (1.6 Mbit/s, 300 ms RTT) and "Fast 4G" (9 Mbit/s, 100 ms).
const PROFILES = [
  { name: 'Slow 4G', kbps: 1600, rttMs: 300 },
  { name: 'Fast 4G', kbps: 9000, rttMs: 100 },
];

function modelledTransfer(bytes, profile) {
  // bytes * 8 / kbps -> ms, plus one RTT for connection setup (preconnected
  // hosts excluded by the caller where relevant).
  return Math.round((bytes * 8) / profile.kbps + profile.rttMs);
}

function fmt(n) {
  return `${(n / KB).toFixed(1)} kB`;
}

function report() {
  let initial;
  try {
    initial = parseInitialAssets();
  } catch {
    console.error('[perf-audit] dist/ not found. Run `npm run build` first.');
    process.exit(1);
  }

  const initialJS = initial.assets.filter((a) => a.file.endsWith('.js'));
  const initialCSS = initial.assets.filter((a) => a.file.endsWith('.css'));
  const sum = (rows, key) => rows.reduce((acc, r) => acc + r[key], 0);

  const initialTotals = {
    jsRaw: sum(initialJS, 'raw'),
    jsGzip: sum(initialJS, 'gzip'),
    jsBrotli: sum(initialJS, 'brotli'),
    cssRaw: sum(initialCSS, 'raw'),
    cssGzip: sum(initialCSS, 'gzip'),
    cssBrotli: sum(initialCSS, 'brotli'),
  };
  const initialTotal = {
    raw: initialTotals.jsRaw + initialTotals.cssRaw,
    gzip: initialTotals.jsGzip + initialTotals.cssGzip,
    brotli: initialTotals.jsBrotli + initialTotals.cssBrotli,
  };

  const lazy = listChunks(initial.assets.map((a) => a.ref));
  const images = walkImages(publicDir)
    .map((img) => {
      const size = imageSize(path.join(publicDir, img.rel));
      return { ...img, ...(size ?? {}), oversized: size ? size.w > 1024 || img.bytes > 120 * KB : false };
    })
    .sort((a, b) => b.bytes - a.bytes);

  const result = {
    generatedAt: new Date().toISOString(),
    initial: {
      assets: initial.assets.map((a) => ({
        ref: a.ref,
        raw: a.raw,
        gzip: a.gzip,
        brotli: a.brotli,
      })),
      totals: initialTotals,
      total: initialTotal,
    },
    modelled: PROFILES.map((p) => ({
      profile: p.name,
      initialJsCssMs: modelledTransfer(initialTotal.gzip, p),
      initialWithFontsMs: modelledTransfer(initialTotal.gzip + 240 * KB, p),
    })),
    lazyChunks: lazy.map((l) => ({ name: l.name, raw: l.raw, gzip: l.gzip, brotli: l.brotli })),
    images: images.map((i) => ({
      rel: i.rel,
      bytes: i.bytes,
      width: i.w ?? null,
      height: i.h ?? null,
      type: i.type ?? null,
      oversized: i.oversized,
    })),
    imageTotals: {
      bytes: images.reduce((acc, i) => acc + i.bytes, 0),
      oversized: images.filter((i) => i.oversized).length,
    },
  };

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log('\n=== INITIAL (EAGER) ASSETS — what a phone must fetch before paint ===');
    for (const a of result.initial.assets) {
      console.log(
        `  ${a.ref.padEnd(46)} ${fmt(a.raw).padStart(10)} raw  ${fmt(a.gzip).padStart(10)} gzip  ${fmt(a.brotli).padStart(10)} br`
      );
    }
    console.log(
      `  ${'TOTAL'.padEnd(46)} ${fmt(initialTotal.raw).padStart(10)} raw  ${fmt(initialTotal.gzip).padStart(10)} gzip  ${fmt(initialTotal.brotli).padStart(10)} br`
    );
    console.log(`  (JS ${fmt(initialTotals.jsGzip)} gzip + CSS ${fmt(initialTotals.cssGzip)} gzip)`);

    console.log('\n=== MODELLED INITIAL TRANSFER (not a lab measurement) ===');
    for (const m of result.modelled) {
      console.log(`  ${m.profile.padEnd(8)} JS+CSS ~${m.initialJsCssMs} ms (+fonts ~${m.initialWithFontsMs} ms)`);
    }

    console.log('\n=== LAZY CHUNKS (fetched only when needed) ===');
    for (const l of result.lazyChunks) {
      console.log(`  ${l.name.padEnd(40)} ${fmt(l.raw).padStart(10)} raw  ${fmt(l.gzip).padStart(10)} gzip`);
    }

    console.log('\n=== IMAGES (public/) ===');
    for (const i of result.images) {
      const dims = i.width ? `${i.width}x${i.height}` : '—';
      console.log(
        `  ${i.rel.padEnd(34)} ${fmt(i.bytes).padStart(10)}  ${dims.padStart(11)}  ${i.oversized ? 'OVERSIZED' : ''}`
      );
    }
    console.log(`  total ${fmt(result.imageTotals.bytes)}, ${result.imageTotals.oversized} flagged oversized`);
  }

  if (baselinePath) {
    try {
      const base = JSON.parse(readFileSync(baselinePath, 'utf8'));
      const delta = (key) => {
        const before = base.initial.total[key] ?? 0;
        const after = result.initial.total[key] ?? 0;
        const pct = before ? (((after - before) / before) * 100).toFixed(1) : '0.0';
        return `${fmt(before)} -> ${fmt(after)} (${pct}%)`;
      };
      if (!asJson) {
        console.log('\n=== DELTA VS BASELINE ===');
        console.log(`  initial raw    ${delta('raw')}`);
        console.log(`  initial gzip   ${delta('gzip')}`);
        console.log(`  initial brotli ${delta('brotli')}`);
      } else {
        console.log(JSON.stringify({ baseline: base.initial.total, current: result.initial.total }));
      }
    } catch (err) {
      console.error(`[perf-audit] could not read baseline ${baselinePath}: ${err.message}`);
    }
  }

  if (process.env.PERF_AUDIT_WRITE) {
    const out = path.resolve(process.env.PERF_AUDIT_WRITE);
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(result, null, 2));
    if (!asJson) console.log(`\n[perf-audit] wrote ${out}`);
  }

  // Hard budget on the eager path. Raise deliberately, never accidentally.
  const BUDGET_GZIP = 240 * KB;
  if (initialTotal.gzip > BUDGET_GZIP) {
    console.error(
      `\n[perf-audit] BUDGET EXCEEDED: initial JS+CSS is ${fmt(initialTotal.gzip)} gzip (budget ${fmt(BUDGET_GZIP)})`
    );
    process.exitCode = 1;
  } else if (!asJson) {
    console.log(`\n[perf-audit] budget OK: ${fmt(initialTotal.gzip)} gzip <= ${fmt(BUDGET_GZIP)}`);
  }
}

report();
