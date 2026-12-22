# OpenSign3D v2

The brand-new OpenSign3D: a **mobile-first** PWA that guides a beginner
through designing a 3D-printed LED channel-letter sign in 6 steps —
Words, Size, Light, Place, Look, Print. Design picked by Mario
(2026-12-22): Bright Studio (B) as the base experience, Blueprint
Atelier (C) as the language of every technical view.

**Mobile first is a hard rule** (Mario, 2026-12-22): design *and*
functionality are built for the phone first — the 390px layout and touch
interactions are the primary product; tablet adapts the phone design up;
desktop is last and never the reference layout. Where any choice
conflicts, mobile wins.

Architecture: `../docs/TECH-PLAN.md`. Requirements: the research,
engineering and UX specs in `../../opensign3d-reimagined/docs/`.

## Run it

```sh
npm install
npm run dev        # dev server
npm run build      # typecheck + static build into dist/
npm run preview    # serve dist/ locally (any static host works)
```

`dist/` is fully static — drop it on GitHub Pages or any static host,
under any base path. There is no backend.

## Test it

```sh
npm test           # Vitest: text-layout measurement, state defaults,
                   # Manifold kernel extrusion volumes (13 tests)
npm run shots      # Playwright: landing + Step 1 at 390×844 and
                   # 820×1180, zero page errors, screenshots to ../shots/
npm run test:offline   # service-worker check: cold reload fully offline
```

Playwright uses the locally installed Chromium via a fixed
`executablePath` in `scripts/shots.mjs` (`playwright install` downloads
are unreliable in this environment).

## What's built (Wave V2-1 = TECH-PLAN Phase 0 + Phase 1)

- **Phase 0 scaffold** — Vite + TypeScript (strict) + Preact + signals,
  PWA manifest + Workbox service worker (app shell, WASM kernel and
  fonts precached; offline cycle verified), module folders per the plan,
  GitHub-Pages-ready static build.
- **Design system** — B tokens (warm paper `#FFF9F1`, 24px cards, coral
  `#FF6B57`, blue `#2E7CF6`, Fredoka/Nunito) + C plates (blueprint
  `#0A2C63`, cyan line work, IBM Plex Mono numerals) as CSS variables;
  shared `Card`, `BigButton`, `StepBar`, `StepperSheet` (bottom sheet),
  `DimensionPlate` (SVG drawing plate, dimensions tappable to edit).
  All targets ≥48px; primary buttons 56–60px.
- **Landing** — B layout, live type-your-words glowing hero, and under it
  a C front-elevation plate of the same word with real measured mm.
- **Step 1 (Words) — functional end-to-end** — text input, 3 bundled OFL
  fonts (Anton, Archivo Black, Poppins Bold; credits in
  `public/fonts/FONTS.md`), opentype.js text layout, Manifold-kernel
  extrusion in a Web Worker (main-thread fallback on the same code),
  Three.js viewport with finger-tuned touch orbit, dimension plate with
  real measurements, letter-height stepper sheet, depth stepper.
  Designs autosave to IndexedDB and survive reload.
- **Steps 2–6** — honest placeholders in the design language, each
  labelled with the phase that builds it. Step 5 colours are already
  live. No fake functionality anywhere.

## Known debt / deviations (recorded, not hidden)

- Three.js and the Manifold glue ride in the main bundle for now
  (~750 KB, 205 KB gzip); the plan's lazy-loading split is Phase 9
  hardening. The main-thread kernel fallback is why the glue is in the
  main chunk at all.
- UI fonts (Fredoka, Nunito, IBM Plex Mono) load from Google Fonts as
  progressive enhancement with strong system fallbacks; self-hosting
  them belongs with the offline-polish work.
- PWA icons ship as one SVG (any-size); PNG icon set comes with the
  install-prompt work in a later phase.
- Counters/multi-line: multi-line text lays out and extrudes, but the
  letter-height semantics are per line — revisit with Step 2 sizing.

## Phase 2 (this wave)

Step 2 is fully functional: materials (`src/data/materials.ts`, ENG §1.4 —
densities, wall quantisation, adhesives) and the 12-printer preset library
(`src/data/printers.ts`, ENG §2.1) feed a cost-based splitting planner
(`src/splitting/planner.ts`, ENG §2.2 cost function, §2.3 connector matrix
with the spec's bridge/flush-key/dowel/plug dimensions). Oversize signs are
split inside Step 2 on the blueprint bed plate (assembly map + true-scale
bed loads), piece 1 is always the fit-test piece, and the touch cut editor
(`src/ui/cut-editor.tsx`) supports pen drag with palm rejection, ≥48px hit
areas, and a numeric bottom sheet. Project files migrate through
`src/state/migrate.ts` (TECH-PLAN §3.2 chain).

## Phase 3 (this wave)

Step 3 is fully functional. The LED engine lives in `src/led/`:

- `products.ts` — the ENG §3.1 product library (5/8/10 mm strips at
  60/120 LED/m, 3-LED modules, two neon flex sizes; width, density,
  voltage, W/m, cut interval, bend radius per product), the stocked PSU
  table with representative brick dimensions, ×1.3 auto-size headroom,
  and the voltage-drop model (35 mΩ/m loop, ≤3 % target / >5 % block,
  re-feed every 5 m at 12 V). Picking a product locks the sign's
  voltage to it (R7).
- `layout.ts` — the layout itself. **Solid-vs-hollow, stated plainly:**
  the kernel still extrudes solid letter prisms (the hollow shell
  arrives with the printability phase), so the engine never reads the
  mesh. Per ENG §3.2 it builds a clearance grid over each glyph's 2D
  outline (exact distance-to-wall per point), thins it to the stroke
  centreline, and lays the strip along that centreline of the *future*
  channel — every fit number is computed against clear width =
  stroke − 2 printed walls. Runs are per connected region (counters get
  their own), ends snap down to the product's cut points with offcuts
  reported, the wire hole sits at the roomiest point, and the D/P
  diffusion rule (ENG §3.3) verdicts even / scallop / dots.
- `src/checks/step3.ts` — EL-01…07 as blocking/warning verdicts with
  plain-words fixes that the UI renders as buttons (narrower strip,
  bigger letters, deeper, denser strip, auto PSU, PSU outside, lock
  voltage), plus R7 voltage-lock and voltage-drop verdicts.

The Step 3 screen (`src/ui/step-light.tsx`) is picture cards for the six
light styles, the product picker, an even-glow/dots quality choice, and
the blueprint **section plate**: the narrowest letter cut open at its
widest stroke, strip inside at true size, a tappable light-room
dimension (opens the depth stepper and re-runs the layout), the wire
exit, and a day/night toggle whose night side draws hot spots exactly
where the D/P rule predicts them — labelled as a preview. The split
planner's `ledPath` seam cost now consumes the real centreline points,
so seams avoid running under the strip. Step 2 polish: on phones the
bed loads hide behind a "See how each piece sits on the bed"
disclosure (tablets start expanded); the assembly map is unchanged.
