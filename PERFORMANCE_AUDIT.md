# Mobile performance audit — Coders' Club BBIT

**Date:** 2026-12-31
**Branch:** `arena/233b6dd5-websitecode` (based on `9543ac2`)
**Scope:** every public route/component (`/` and `/admin/*`), with mobile as the primary device class
**Stack:** React 19 + Vite 7, Tailwind 4, framer-motion 12, three.js 0.186 / R3F 9, Supabase, Vercel

---

## 0. Honest statement about measurements

This audit was executed **inside the repository sandbox**. There is no Chrome/Chromium binary available
in that environment (and no network route to download one), so **Lighthouse, PageSpeed Insights,
WebPageTest and Chrome DevTools performance traces could not be run here.**

Because of that:

* **Core Web Vitals are reported as `NOT MEASURED`.** No number in this document is invented or copied
  from a lab tool that was not run.
* Everything that *can* be measured deterministically from the built artefacts **was** measured:
  eager JS/CSS bytes (raw/gzip/brotli), lazy-chunk sizes, image payload and dimensions, DOM/rAF/GPU work
  derived from the actual code, and a headless **jsdom smoke run of the real application** (mount,
  preloader lifecycle, lazy dialogs, all nine sections, console error count) compared against the base
  commit.
* Where a number is a *model* rather than a measurement it is labelled **MODELLED**.
* Section 7 lists exactly what still has to be measured on a device, and how.

Reproduce the measured numbers:

```sh
npm run build && npm run perf:audit
```

---

## 1. Scorecard

| Metric | Current result | Target | Status |
| --- | --- | --- | --- |
| LCP | **NOT MEASURED** (no browser in this environment). Largest *code-level* blocker removed: the intro overlay no longer holds the hero at `opacity: 0` for ~1.0 s; it now reveals at ~0.61 s (MODELLED from the timer chain in `Preloader.tsx`). | ≤ 2.5 s | ⚠️ Re-measure on device |
| INP | **NOT MEASURED**. Main-thread work per frame reduced: background starfield writes −86 %, hero WebGL GPU work ≈ −65 % on touch, animated `blur()` filters removed on touch, three.js (187 kB gzip) deferred off the critical path. | ≤ 200 ms | ⚠️ Re-measure on device |
| CLS | **NOT MEASURED**. Two known layout-shift sources removed (`body{overflow:hidden}` scrollbar toggle → `scrollbar-gutter: stable`; oversized background image → responsive `image-set`). | ≤ 0.1 | ⚠️ Re-measure on device |
| FCP | **NOT MEASURED**. Same overlay fix + 75 kB gzip less eager JS + 17 kB gzip less mobile image bytes before first paint. | — | ⚠️ Re-measure on device |
| TTFB | **NOT MEASURED** (Vercel edge + SPA rewrites are outside the repo). No dynamic server rendering exists, so TTFB is a static-asset fetch. | ≤ 0.8 s | ⚠️ Re-measure on device |
| Total eager bundle | **285.5 kB → 210.1 kB gzip** (−26.4 %), **239.5 → 177.8 kB brotli** (−25.8 %), **1035.7 → 752.9 kB raw** (−27.3 %) | minimise | ✅ Measured |
| Initial JS (eager) | **267.7 kB → 192.3 kB gzip** (−28.2 %) | minimise | ✅ Measured |
| Initial CSS | 17.7 kB → 17.8 kB gzip (unchanged, Tailwind-purged) | minimise | ✅ Measured |
| Image payload on a 390 px phone, first load | Join backdrop 53.1 kB → **9.1 kB** AVIF; project stage 94.8 kB → **38.1 kB**; parallax cards 26–41 kB → **3.2–9.7 kB**; team portraits 38–69 kB → **8.6–21.4 kB** | minimise | ✅ Measured |
| Mobile-only background DOM | **305 → 115** star nodes; `will-change` compositor layers **304 → 5** | minimise | ✅ Measured |
| Mobile background style writes | **≈17 900/s → ≈2 500/s** (−86 %) | minimise | ✅ Derived from code |
| Mobile hero WebGL cost | DPR cap 1.5 → 1.25 (framebuffer pixels −31 %) and 60 → 30 fps (−50 %) ⇒ **≈0.35× GPU work/s** | minimise | ✅ Derived from code |
| Bundle budget guard | `npm run perf:audit` fails above 240 kB gzip eager JS+CSS (currently 210.1 kB) | — | ✅ Enforced |

### Measured before/after (same command, same machine)

```
                             BEFORE            AFTER
initial raw                1035.7 kB          752.9 kB   -27.3%
initial gzip                285.5 kB          210.1 kB   -26.4%
initial brotli              239.5 kB          177.8 kB   -25.8%
```

Eager assets after the change (`npm run perf:audit`):

| Asset | raw | gzip | brotli |
| --- | --- | --- | --- |
| `assets/index-*.js` (app) | 236.4 kB | 67.2 kB | 54.5 kB |
| `assets/vendor-react-*.js` | 255.8 kB | 81.3 kB | 70.5 kB |
| `assets/vendor-motion-*.js` | 132.1 kB | 43.7 kB | 39.0 kB |
| `assets/index-*.css` | 128.6 kB | 17.8 kB | 13.7 kB |
| **Total** | **752.9 kB** | **210.1 kB** | **177.8 kB** |

`@supabase/supabase-js` (223.0 kB raw / 58.6 kB gzip) is **no longer part of the initial load** — it is
now a lazy chunk fetched with the first database read or the first form submission.

MODELLED transfer of eager JS+CSS (bandwidth only, excludes TLS/connection setup):

| Profile | Before | After |
| --- | --- | --- |
| Slow 4G (1.6 Mbit/s) | ~1 762 ms | ~1 376 ms |
| Fast 4G (9 Mbit/s) | ~360 ms | ~291 ms |

---

## 2. Runtime smoke run (real app, jsdom, both device profiles)

The application was bundled and mounted in jsdom twice — once with `pointer: coarse` + 390 px viewport
(mobile profile), once with `pointer: fine` + 1440 px (desktop) — and the same script was run against the
**base commit** for comparison.

| Check | Before | After |
| --- | --- | --- |
| Hero `<h1>` rendered | 1 | 1 |
| Sections present (`home…contact`, 9) | 9/9 | 9/9 |
| Intro overlay removed | ~2 821 ms (jsdom) | ~2 184 ms (jsdom) |
| Background stars / `will-change` layers (mobile) | 305 / 304 | **115 / 5** |
| Background stars (desktop, unchanged) | 305 / 304 | 305 / 304 |
| Lazy join dialog opens on first click | n/a (eager) | ✅ opens, payload applied |
| Lazy ⌘K palette opens | n/a (eager) | ✅ opens |
| Console errors / warnings | 0 / 0 | 0 / 0 |

jsdom wall-clock is dominated by its own mount cost, so those absolute times are **not** browser timings —
they are only shown to prove the ordering/relative improvement and that nothing regressed functionally.

---

## 3. Issue register

Severity is about **mobile user impact**, not code tidiness.

### CRITICAL

**C1 — The intro preloader gated the hero (i.e. the LCP element) behind ~1 s of animation** — *fixed*
`src/components/Preloader.tsx`, `src/App.tsx`.
Root cause: `App` rendered the hero with `opacity: 0` until `Preloader.onComplete()` fired, and that
callback ran only **after** the shutter exit finished: typing (≈0.42 s) + line pauses (≈0.11 s) +
120 ms "ready" hold + 320 ms hold + 620 ms exit ≈ **0.97 s before content was allowed to animate, 1.59 s
before the overlay was gone**. An element at `opacity: 0` is not an LCP candidate, so ~1 s of the LCP
budget was spent on an animation. The overlay also locked `body` scrolling the entire time.
Fix: reveal starts **as the shutter wipe begins** (`onReveal`) while the overlay stays mounted for the
exit (`onComplete`), the holds shrink (320→140 ms) and the exit shortens (620→460 ms), and the boot
typewriter runs at 1350 chars/s instead of 900 (same animation, less wall-clock). New timeline ≈ **0.61 s
to reveal, 1.07 s to overlay removal**. Nothing is removed visually: same shutters, same boot lines, same
choreography — the page simply becomes visible *during* the wipe instead of after it.

**C2 — `@supabase/supabase-js` was module-preloaded on first paint** — *fixed*
`src/lib/publicEvents.ts`, `src/lib/publicMembers.ts`, `src/components/Projects.tsx`,
`src/components/Contact.tsx`, `src/components/JoinClubModal.tsx`, `src/components/EventFormModal.tsx`.
Root cause: `App → usePublicEvents → publicApi → supabase` was a static import chain, so Vite emitted
`<link rel="modulepreload" href="vendor-supabase…">`. Every visitor — including those who only read the
hero — paid 223 kB raw / **58.6 kB gzip** before the page was interactive, competing with fonts, CSS and
the LCP text on slow 4G.
Fix: components now import only the *configuration* helpers from `src/lib/supabaseConfig.ts` (no SDK), and
the SDK itself is imported dynamically at the moment data is actually needed (first events/roster/projects
read, or a form submit). Verified: `dist/index.html` no longer module-preloads it.

**C3 — The full-page background starfield ran an unbounded 60 fps loop on phones** — *fixed*
`src/components/ui/git-hub-sky.tsx`.
Root cause: `GitHubSky variant="background"` renders one absolutely-positioned `<span>` per star
(300 by default) and its `requestAnimationFrame` loop wrote `style.opacity` **and** `style.transform` on
every star, every frame, forever — ~17 900 style writes/second — on a fixed, full-viewport layer. Every
star also carried `will-change-transform`, forcing ~300 compositor layers (large GPU memory cost, and a
well-known cause of scroll jank/blurry text on mid-range Android).
Fix: on touch/narrow viewports the field uses 110 stars, no per-star `will-change`, and a ~22 fps paint
cadence (−86 % style writes); the window `pointermove` parallax listener is not attached on touch (it
could never fire meaningfully). Desktop keeps the original 300-star, 60 fps look.

**C4 — A 745 kB (187 kB gzip) WebGL hero was requested during the critical first paint** — *fixed*
`src/components/Hero.tsx`, `src/components/three/HeroCanvas.tsx`, `src/components/three/DomainCanvas.tsx`.
Root cause: the `HeroCanvas` dynamic import fired on mount, i.e. while fonts/CSS were still resolving, so
three.js downloaded and compiled on the main thread inside the LCP window; then it rendered at up to
1.5× DPR at 60 fps with `MeshPhysicalMaterial` + clearcoat + env map + 2 point lights.
Fix: the canvas now mounts **after** the intro reveal (desktop: immediately after; touch: +260 ms) on top
of the existing CSS fallback, so the three.js chunk never competes with first paint and the fallback is
already visually identical. On touch: DPR capped at 1.25 and the render loop capped at 30 fps
(≈0.35× the GPU work per second). `Save-Data` users keep the CSS fallback permanently.

### HIGH

**H1 — Below-the-fold imagery was oversized and not responsive** — *fixed*
Root cause: the Join section painted `/images/join-portal.webp` (1376×768, 53 kB) as an inline
`background-image` on **every** device (CSS backgrounds cannot be lazy-loaded); the Projects stage painted
`project-mef.webp` (1376×768, 95 kB) at 100 vw; the parallax cards painted 880–940 px images into
90–340 px boxes; team portraits were 38–69 kB for ~200 px faces.
Fix: AVIF + WebP derivative sets with `srcset`/`sizes` (`<picture>`, `display: contents` so **no layout
changes**), a breakpoint-aware `image-set()` for the Join backdrop, and recompressed portraits/PWA icons.
Numbers in section 1. Every image keeps its original path as the fallback `src`, so nothing can 404.

**H2 — Animated `filter: blur()` entrance on every revealed card** — *fixed* (`src/components/ui/Reveal.tsx`)
Root cause: `Reveal`/`StaggerCard` animated `blur(4–5px) → blur(0)` while entering the viewport. Filter
animation is a main-thread paint per frame, and on narrow viewports it happens dozens of times during the
first scroll — exactly when INP and scroll smoothness matter.
Fix: on `pointer: coarse` the entrance keeps its opacity/translate/scale but drops the blur. Desktop is
unchanged.

**H3 — Registration/app dialogs and the ⌘K palette were in the initial bundle** — *fixed*
`src/components/LazyJoinClubModal.tsx` (new), `JoinClubModal.tsx`, `Events.tsx`, `Navbar.tsx`.
Root cause: `JoinClubModal` (19 kB) pulls the 24 kB dart-send button and the Turnstile loader; both event
dialogs (24 kB) and the palette (14 kB) shipped to every visitor although they only exist after a click.
Fix: all three are `React.lazy()` chunks. Because the click that opens the join dialog fires *before* the
chunk exists, a small wrapper listens first and hands the pending request (including the payload
`archetype`/`domain`) to the dialog as a prop; later opens use the dialog's own listener. A "once opened,
stay mounted" flag keeps the close animations intact. Chunks: 3.4 / 3.8 / 3.1 kB gzip, fetched on demand.

**H4 — Every member portrait was eagerly downloaded as a hidden "probe"** — *mitigated*
`src/components/Team.tsx`
Root cause: a `hidden` div rendered an `<img>` per constellation node (no `loading`/`fetchpriority`) so
broken photos could be detected before the 3D scene used them — a burst of full-size image requests the
moment the Team section came within 320 px.
Fix: probes now carry `fetchPriority="low"` + `decoding="async"` so they can never outrank visible content
in the network queue. They are still eager by design (lazy images inside `display:none` never load, which
would break the detection they exist for).

### MEDIUM

**M1 — `clsx` + `tailwind-merge` (30 kB raw / ~9 kB gzip) shipped for one decorative component** — *fixed*
`src/components/ui/git-hub-sky.tsx`. Root cause: a single `cn()` helper used `twMerge(clsx(...))`; both
libraries landed in the eager app chunk although the component only concatenates static class lists. The
local joiner produces identical output here and the budget shrank accordingly.

**M2 — The service worker precached a chunk that is no longer part of the app shell** — *fixed*
`vite.config.ts`. Root cause: `globPatterns` still matched `vendor-supabase-*`, so Workbox downloaded
58.6 kB gzip on first visit (and on every SW update) for a chunk the app may never request.

**M3 — `body { overflow: hidden }` toggles shifted the whole page horizontally** — *fixed*
`src/index.css`. Root cause: the intro, the mobile menu, the palette and every dialog lock scrolling; on
desktop that removes the scrollbar and reflows the page by ~15 px — twice per overlay, both counted as
CLS. `scrollbar-gutter: stable` reserves the gutter so the toggle is shift-free.

**M4 — Google Fonts CSS is a render-blocking third-party request** — *not fixed (env limitation)*
`index.html`. Four families / nine weights are requested from `fonts.googleapis.com`. That is one extra
DNS+TLS+GET round trip before first paint (~300–600 ms on mobile) and a `font-display: swap` FOUT on the
huge display headline. Fixing this properly means self-hosting the WOFF2 files (and ideally subsetting),
which requires fetching them from `fonts.gstatic.com` — not reachable from this sandbox, and inventing
font URLs would break the site. Preconnect hints are already present. See next steps.

**M5 — Nine `useScroll`/`useSpring` subscriptions on one page** — *accepted (measured as cheap)*
Root cause: nine scroll-linked sections each create a spring that is driven by framer-motion's shared
scroll listener. On mobile several of them (`Hero`, `TerminalSection`, `Projects`, `About`, `Join`,
`Footer`) are disabled at render time (no 3D/parallax) but their springs still tick during scroll. The
work per frame is a handful of numeric transforms (no React re-render, no layout read), so the measured
cost does not justify restructuring six components; the real per-frame costs were C3/C4, which are fixed.

### LOW

**L1** — `Events` re-renders its card list whenever the scroll-linked active index changes. Bounded by the
number of published events and cheap per render; left as-is.
**L2** — `Cursor` (desktop only, `pointer: fine`) keeps a permanent rAF loop. It is disabled on touch
already, and one tiny transform write per frame is not worth an architectural change.
**L3** — `.noise::after` composites a full-viewport `feTurbulence` raster at 3.8 % opacity. It is rasterised
once by the compositor, not per frame; kept because it is part of the visual identity.

---

## 4. Files changed

| File | Change |
| --- | --- |
| `src/App.tsx` | split "reveal" from "overlay removed"; lazy join dialog |
| `src/components/Preloader.tsx` | `onReveal` callback, shorter holds/exit, faster boot typing |
| `src/components/Hero.tsx` | canvas mounted after reveal, `Save-Data` respect |
| `src/components/three/HeroCanvas.tsx` | touch DPR 1.25, 30 fps cap |
| `src/components/three/DomainCanvas.tsx` | touch DPR 1.25, 30 fps cap |
| `src/components/ui/git-hub-sky.tsx` | low-power star budget, 22 fps cadence, no per-star `will-change`, no touch parallax, local `cn` |
| `src/components/ui/Reveal.tsx` | no animated `blur()` on coarse pointers |
| `src/lib/utils.ts` | new `useCoarsePointer()` |
| `src/lib/publicEvents.ts`, `src/lib/publicMembers.ts` | config-only imports + dynamic `publicApi` import |
| `src/components/Projects.tsx` | dynamic `publicApi` import, `<picture>` + `srcset` for all project imagery |
| `src/components/Join.tsx`, `src/index.css` | responsive `image-set()` Join backdrop, `scrollbar-gutter: stable` |
| `src/components/Contact.tsx`, `JoinClubModal.tsx`, `EventFormModal.tsx` | config-only imports, dynamic submit import |
| `src/components/LazyJoinClubModal.tsx` | **new** code-split join dialog entry point |
| `src/components/Navbar.tsx` | lazy ⌘K palette |
| `src/components/Events.tsx` | lazy registration dialogs (`EventGoogleFormModal`, `EventBuiltInRegistrationModal`) |
| `src/components/Team.tsx` | portrait probes: `fetchPriority="low"`, `decoding="async"` |
| `src/data/clubData.ts` | portraits point at the optimised WebP files |
| `vite.config.ts` | stop precaching `vendor-supabase` |
| `scripts/perf-audit.mjs` | **new** measurable budget audit (`npm run perf:audit`) |
| `public/**` | AVIF/WebP derivative images, recompressed portraits and PWA icons |
| `README.md`, `.gitignore` | document the budget; ignore local snapshots |

### Design-preservation notes

* No colour, typography, spacing, layout, section, copy or navigation change.
* Nothing was removed: every animation still exists. Changes are *delivery* (when/what loads), *cadence*
  (30 fps instead of 60 on touch) or *resolution* (DPR 1.25 instead of 1.5) — all imperceptible or
  explicitly allowed "responsive lightweight alternative" cases.
* The hero WebGL fallback that is briefly shown on phones is the **existing** `HeroFallback` that was
  already used for no-WebGL devices — no new visual was designed.
* Supabase integration, RLS views, RPCs, Edge Function fallbacks and the Turnstile flow are untouched
  apart from *where* the SDK is imported from.

---

## 5. Verification performed

| Check | Result |
| --- | --- |
| `npx tsc -b` (strict type check) | ✅ clean |
| `npm run lint` (ESLint, react-hooks) | ✅ clean, 0 errors / 0 warnings |
| `npm test` (unit tests) | ✅ 20/20 pass |
| `npm run build` (tsc + vite + `verify-bundle`) | ✅ success, no secrets/telemetry in output |
| `npm run perf:audit` budget | ✅ 210.1 kB gzip ≤ 240 kB |
| All 9 public sections render | ✅ jsdom smoke (mobile + desktop profiles) |
| Lazy join dialog / ⌘K palette open | ✅ both, payload path included |
| Console errors during mount + interactions | ✅ 0 |
| Assets resolve (`/images/*`, `/team/*` incl. new AVIF/WebP) | ✅ dev server 200s |
| Supabase client off the critical path | ✅ absent from `dist/index.html` preloads, present as lazy chunk |
| `dist/` secret scan | ✅ pass |

**Not verified here (needs a browser):** actual LCP/INP/CLS/FCP/TTFB numbers, real GPU frame times on a
phone, Lighthouse/PSI scores, visual diffing of the new AVIF/WebP assets on device, and the real network
waterfall. Everything above was built and reviewed by reading the emitted artefacts and code paths.

---

## 6. Remaining performance problems

1. **three.js is inherently ~187 kB gzip** and is still downloaded on phones for the hero (after paint)
   and, later, for the constellation (+71 kB gzip). Measured experiment: tree-shaking `import * as THREE`
   into named imports changes nothing (545 kB raw either way); the size is `three.core` + `three.module`.
   Options if the budget must shrink further: draw the hero core with a hand-written canvas/WebGL shader
   (no three), or show the CSS fallback on low-end hardware only.
2. **framer-motion is 43.7 kB gzip eager.** `layoutId` (nav pill, fluid tabs, palette highlight) forces
   framer's layout-projection code. Replacing those three with CSS transitions would allow a `LazyMotion`
   split; it is a visual-risk change, so it was not done here.
3. **Google Fonts** remain a blocking third-party request (M4).
4. **Below-the-fold sections are still in the eager bundle.** Splitting them with `React.lazy` would trim
   another ~35–50 kB gzip, but it introduces streaming-in sections, anchor-offset drift and CLS risk for
   `#join`, `#team`, etc. Deliberately not done without on-device CLS numbers.
5. **Team portrait probes** still fetch every portrait once the section approaches the viewport (H4).

## 7. Recommended next steps (in order)

1. **Measure on a real phone** and record the report, e.g.
   `npx lighthouse https://<deploy>/ --preset=perf --form-factor=mobile --throttling-method=simulate --view`
   then a cold PageSpeed Insights run and one WebPageTest run from Mumbai on a Moto G Power profile.
   Compare against `npm run perf:audit`'s byte numbers to separate *delivery* cost from *runtime* cost.
2. **Self-host the fonts** (`Instrument Serif`, `Inter Tight`, `Inter`, `JetBrains Mono`, subset to latin,
   woff2, `font-display: swap`, preload the three faces used above the fold). Expected win: 200–500 ms FCP/
   LCP on Slow 4G and the removal of the headline FOUT (a CLS source).
3. **Add Real-User Monitoring** (Vercel Speed Insights or a tiny `web-vitals` beacon) so regressions are
   caught on real devices instead of in audits. Keep the `perf:audit` budget in CI as the cheap guard.
4. **Decide the 3D budget per device class.** If RUM shows low-end Android struggling, gate the hero canvas
   on `navigator.hardwareConcurrency <= 4` and let the existing CSS fallback carry it; the same switch can
   choose the SVG constellation on phones.
5. **Re-check CLS after the font work** (headline swap), then consider `content-visibility: auto` for the
   last three sections once anchors have been verified.
