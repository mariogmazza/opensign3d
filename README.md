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
npm ci             # clean-checkout install (verified 2026-12-22:
                   # clone → npm ci → build → 103/103 tests green)
npm run dev        # dev server
npm run build      # typecheck + static build into dist/
npm run preview    # serve dist/ locally (any static host works)
```

`dist/` is fully static — drop it on GitHub Pages or any static host,
under any base path. There is no backend.

### Install as an app

Open the deployed HTTPS address in Chrome or Edge on Windows/Android,
then choose **Install OpenSign3D** on the landing page. On iPhone/iPad,
open Safari, tap Share, then Add to Home Screen. If the browser does not
offer installation, the button explains the menu-based option. Load the
app once online so its service worker can cache all required files before
using it offline. No Node.js, server process, or account is needed to use
the deployed PWA. A separate native MSI/EXE is not part of this build.

## Test it

```sh
npm test           # Vitest: automated tests — layout, state, splitting,
                   # kernel volumes/witnesses, LED + power + weather
                   # gates, printability, exporters
npm run shots      # Playwright: full walk at 390×844, 820×1180 and a
                   # 1280 desktop sanity, zero page errors,
                   # screenshots to ../shots/
node scripts/touch-audit.mjs   # every interactive element ≥ 48 px at
                   # phone size, no title= tooltips (Phase 9)
npm run test:offline   # service-worker check: cold reload fully offline
```

Release additionally requires the physical pass in
`docs/DEVICE-GATE.md` (real iPad + Pencil) — emulation alone never
ships.

PR validation installs Chromium and runs the release browser suites. For
a local system Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its binary
for Wave 9, Wave 10, the guided cut check, and the offline check.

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
- **All 6 steps** — functional (see the phase notes below). No fake
  functionality anywhere: a control exists only when the geometry and
  checks behind it are real.

## Known debt / deviations (recorded, not hidden)

- ~~Three.js and the Manifold glue ride in the main bundle~~ — retired
  in Phase 9: Three.js is a lazy chunk behind the wizard, the Manifold
  main-thread fallback is dynamic-imported, and the initial load is
  119.8 kB gzip (was 259.3). See the Phase 9 notes.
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

## Phase 4 (this wave)

TECH-PLAN Phase 4: the printability engine, the hollow shell, the
structural export gate, and the first real kit.

- **Hollow shell kernel** (`src/kernel/build-parts.ts`) — the
  solid-prism deviation of Phases 1–3 is RETIRED. Every letter is a
  real channel letter built in the Manifold worker: `shell` (the wall
  ring: outline minus the outline offset inward by exactly the
  material wall, so the channel clear width is stroke − 2·wall — the
  exact interior the Phase 3 LED layout assumed), `base` (back plate
  at the material's base thickness, with the LED engine's planned wire
  hole drilled through), and `face` (a separate 2 mm diffuser plate).
  Split pieces are Manifold intersections with the planner's rects;
  Σ piece volumes = source is measured pre-connector (PR-11).
  Connectors are real geometry, witness-probed per ENG §2.3: rear
  bridge plates, flush keys + base pockets (needs a ≥2.7 mm base),
  dowel bores + flat-chord pins and plug/tongue joints on thick solid
  material, screw bosses honestly omitted (the base is thinner than
  the 6 mm backing they need). A connector that fails its witness is
  omitted with a reason (PR-10), never faked. Letters too fine to
  hollow fall back to a solid shell with a PR-06 warning. The planner
  now takes its hollow branch: the rear bridge is the default seam
  connector for indoor letters.
- **Printability engine** (`src/printability/`) — PR-01…12 over the
  real triangles: per-part orientation choice (base back-down, shell
  open-up, face face-down then face-up), the flat bed face rule
  (≥25 mm² and ≥8 % of the part's *projected solid* footprint — a
  rasterised shadow, not the bounding box, so hollow rings aren't
  punished for being hollow), overhang vs the material limits with
  forbidden zones (channel interior, face emitting surface, seam
  faces) and the bridging exception, wall quantisation, ASA warp,
  connector outcomes, volume conservation, face-orientation data. The
  resolution chain is rotate → re-split (a working fix button that
  adds the manual cut) → parametric fix → block, naming the region.
- **The gate** (`src/checks/assess.ts`) — Step 2 + EL + PR verdicts
  merge into one `assess()`. Export is structural: the exporters take
  an `ExportPermit` issued only by this module when no verdict is an
  error, tracked in a module-private WeakSet and re-verified at
  runtime inside every exporter entry point. A failing design (and a
  forged permit) provably downloads nothing.
- **Exporters** (`src/export/`) — hand-written binary STL per part
  (baked into the approved orientation), one 3MF with every part named
  in print order, DXF + SVG face outlines, and the kit ZIP (fflate):
  part STLs + the 3MF + `assembly.json` (ENG §2.5 schema, printOrder
  with the fit-test piece first) + assembly-map SVG + build-cards HTML
  + START-HERE with the material's slicer settings and adhesive.
  Filament grams come from real kernel volumes × material density.
- **Steps 5–6** — Step 5 keeps its colours and gains the guided
  inspection: every piece with its pose and bed contact, every PR
  verdict in plain words with its fix as a button. Step 6 is the kit:
  parts in print order with real grams, downloads per format + the
  full ZIP — disabled with the blocking check named when the gate
  refuses. The 3D viewport now renders the real base/shell/face per
  glyph, with a "Lift the faces" inspection toggle; the Step 3 section
  plate reads its face thickness from the kernel's `FACE_T_MM`, so
  the drawing and the geometry share one source.

Verified this wave: vitest 76/76 (16 new: shell invariants, PR
fixtures incl. the sphere/cylinder/ledge chain cases, gate refusal +
forged-permit refusal, STL/3MF/kit parse-backs, BAKERY end-to-end),
Playwright zero page errors at phone + tablet, offline check OK.

## Phases 5 + 6 (this wave)

TECH-PLAN Phase 5 (power picture) and Phase 6 (weatherproof geometry),
delivered together so the Step 4 outdoors UI ships in the same wave as
the geometry it promises — the plan's sequencing rule.

- **Power plan** (`src/led/power.ts`) — the supply feeds every letter
  on its OWN fused branch (parallel, never series, R11): per-branch
  fuse sizing (smallest fuse carrying the branch at ≤80%), wire gauge
  chosen so the branch's own voltage drop stays ≤3% (feed wire at full
  current + strip at half-current-equivalent length — a documented,
  conservative model), and injection (re-feed) points where the drop
  math demands them plus the standing R9 rule (12 V strips re-fed at
  least every 5 m). PSU placement positions and the EL-05 fit witness
  are computed here for Step 4's cards, and the plan emits the
  plain-words buy list (supply, fuse holders, wire by gauge, Wagos).
- **Weatherproof module** (`src/weather/weatherproof.ts`) — ENG §4.1
  profiles as parameters (drains, gland, gasket, seam seal, wall floor
  in lines) and ONE resolved wall for the whole pipeline: LED clear
  widths, the kernel ring and PR-05 all use it. A gasket profile
  raises the wall to 4.0 mm — ENG §4.2's 3.2 mm groove plus lands
  cannot fit the §4.1 line floor alone (2.4 mm); the spec's own groove
  dimensions force the thicker wall, and narrow letters feel it
  honestly through EL-01. Drain planning finds each letter's true low
  points (interior, ≥15 mm from the wire hole, ≥25 mm apart, never on
  a split seam); face-screw candidates sit on the wall centreline.
- **Kernel weather deltas** (`build-parts.ts`) — applied to the whole
  solids before piece intersection (so PR-11 conservation is intact):
  weep holes through the base at the planned low points; the gland
  boss at the exit letter's wire hole (OD 20 × 6 mm proud, Ø12.5
  through for M12/PG7) behind an 80%-footprint witness; the gasket
  groove cut into the shell rim with the TPU cord emitted as its own
  printable part; face-screw pilots witness-probed into the rim
  (starting below the groove floor when a groove exists) with matching
  face clearance holes. Every delta reports an outcome per glyph —
  WP checks read those, never the plan's intentions. A gland base
  prints boss-up: printability offers that pose as a second candidate.
- **Checks** (`src/checks/step4.ts`) — PW-01/02 (worst branch drop,
  injection plan) and WP-01…06 into the single `assess()` gate: PLA
  blocked outdoors (and, lit, under shelter per §4.3), drain/gland/
  gasket verification from kernel outcomes, outdoor PSU placement
  (WP-05), drain-vs-flush-mount warning (WP-06). The permit now also
  carries the led/power/weather snapshots, so the kit renders exactly
  what the checks approved.
- **Step 4 is functional** — environment cards (ASA auto-selected with
  a spoken reason when open weather replaces PLA), material verdicts,
  a FIG. 4 weather section plate + what-changed notes read from the
  kernel's outcomes, PSU placement cards with real fit verdicts
  (inside-a-letter disabled outdoors, with the reason), cable-exit
  letter chips, the FIG. 5 wiring plate drawn from the live branch
  plan, and the step's checks with fix buttons. Outdoor copy says
  "built for outdoor weather" as design intent — never a certified
  IP rating (ENG §4 honesty rule).
- **Kit** — `assembly.json` gains `wiring` (branches, fuses, gauges,
  buy list) and `weather` (drains, gland letter, gasket, screws,
  notes) sections; the ZIP gains `wiring-diagram.svg`; build cards
  gain the wiring page and weather kit; START-HERE gains the buy list
  and weather notes. Step 6 shows the buy list.

Verified this wave: vitest 94/94 (18 new: fuse/gauge/injection/PSU-fit
fixtures, wall resolution, drain placement on a real glyph, kernel
drain/gland/gasket volume fixtures incl. the gland witness refusal,
WP-01/WP-05 gate blocks, and an end-to-end outdoor CAFE whose kit
contains the weather geometry), Playwright zero page errors at phone
+ tablet, offline check OK.

## Phases 8 + 9 (final wave, Wave V2-6)

TECH-PLAN Phase 8 (remaining connectors + full landing) and Phase 9
(STEP decision, touch hardening, bundle diet, release readiness).

- **Dovetail slide key** (ENG §2.3) — real. The spec keyway is cut into
  ≥ 5 mm of solid; a channel letter's back plate is 2.4–3 mm, so the
  keyway is *formed*: two trapezoid rails printed on the outer back
  face (the gland-boss precedent) leave the spec channel between them
  — neck 6 mm, flare 10 mm, 3 mm deep, ≤ 40 mm long. The key is the
  spec profile shrunk 0.25 mm/side with a 1×45° entry chamfer, a
  separate printed part. Witnesses: plate run ≥ 22 mm with the seam
  ≥ 6 mm from an edge, straight-exit curvature probe (±5 mm samples,
  > 4 mm drift refuses), rail-band backing ≥ 85 %, key collision vs
  rails and the gland boss. Manual-mode only — the planner matrix
  never picks it blind (spec), the cut editor's connector picker is
  its route.
- **Screw bosses + M3 heat-sets** — real where the backing allows.
  Two Ø9 posts stand on the back plate's inner face, faces meeting at
  the seam; Ø5.0 × 5.5 insert pocket in one, Ø3.4 screw clearance in
  the other (spec dims, spec reversible joint). Footprint (≥ 90 % of
  the post disc on its own plate — the operative form of the "≥ 6 mm
  from any edge/hole" rule), containment and pocket witnesses decide;
  a channel under 9 mm deep or a post over the wire hole gets the
  honest PR-10 refusal, exactly as before. Assembly cards gain the
  insert/bolt steps (hand-tight ≤ 0.4 N·m); Step 6's buy list gains
  the inserts + screws line when a boss seam was applied.
- **Tongue-and-groove** — groove depth corrected to the spec's exact
  2.8 mm (was ≈3.1 mm through the shared plug path); a volume test
  proves 2.8 deep / 2.5 proud. Planner seams are straight by
  construction, so the radius < 50 mm rejection is structural.
- **Landing, full build** (UX §5) — `?words=` / `#words=` deep-link
  lands with the words in the hero and Start carries them into
  Step 1; a quiet "Continue your last sign" chip appears when an
  autosaved design is in progress; How-it-works in the 6 steps; an
  honest capability card (fit/light/nothing-in-the-air checks;
  outdoor weather = design intent, **not** a certified IP rating;
  offline, no account). No testimonials, no invented stats.
- **STEP export — CUT, with reason** (the TECH-PLAN §1.3/§6 quarantine
  outcome; the Step 6 button is absent, not broken). Genuine effort,
  2026-12-22: (1) `opencascade.js@2.0.0-beta` — the published package
  is missing its main `opencascade.wasm` (only modular TK*.wasm
  pieces ship) and its ESM entry crashes on load; (2)
  `opencascade.js@1.1.4` — the package entry assumes a webpack-style
  asset import of the .wasm binary, and the raw Emscripten glue
  references `__dirname`, so it cannot run as an ES module in the
  browser worker or Node without deep shims of an unmaintained (2021)
  build; (3) the wasm alone is 63 MB — an unreasonable opt-in
  download for a format 3MF/STL/DXF/SVG already cover for printing
  and laser/CNC hand-off. Revisit if a maintained, modular OCCT WASM
  build appears.
- **Touch hardening** — `scripts/touch-audit.mjs` walks the landing,
  all 6 steps, the cut editor and its sheet at 390×844: 158
  interactive elements, all ≥ 48×48 px after two fixes — the
  dimension plates' SVG hit rects rendered as thin as 29 px on long
  words (SVG units scale down), replaced by px-sized HTML overlay
  buttons (the landing's dimension groups were `role="button"` with
  no handler at all — fake targets, now honestly visual there); and
  the Step 2 flush checkbox's 26 px input now covers its whole label
  row with a custom visual box. Global `:focus-visible` ring added.
  No `title=` tooltips anywhere (the StepperSheet `title` hits are a
  visible-heading prop, not tooltips). Palm rejection re-verified in
  the cut editor walk.
- **Bundle diet** — Three.js lazy behind the wizard (122.5 kB gzip
  chunk, same-size placeholder, no layout jump); the Manifold
  main-thread fallback is dynamic-imported (19.2 kB gzip chunk, only
  on worker failure); `FACE_T_MM` moved to the light part-set module
  (it was dragging the kernel into the entry graph). Initial load:
  **259.3 → 119.8 kB gzip** (entry JS 255.0 → 115.6, CSS 3.5, HTML
  0.8). The geometry worker + Manifold wasm were already async
  worker assets, never in the initial load.
- **Release readiness** — vitest 103/103; Playwright matrix phone
  390×844 + tablet 820×1180 + desktop 1280 sanity, zero page errors;
  offline cold-reload re-verified; clean-checkout build proven
  (clone → `npm ci` → build → tests green). The remaining gate is
  physical: `docs/DEVICE-GATE.md`, Mario's iPad + Pencil pass.

## Wave 7 — Friendly 3D, not blueprints (2026-12-22)

Mario's direction: the section/wiring plates felt like engineering
drawings; selections should be SAMPLES you can spin. The blueprint
plates are gone from the wizard:

- **Scene3D stage** (`src/viewport/Scene3D.tsx`) — one shared WebGL
  canvas for the whole app, arbitrated to whichever stage is on
  screen (mobile context limits are real); stages take a plain-data
  `SceneSpec` (glyphs, view, wall, emissives, overlays) built by the
  pure, unit-tested helpers in `src/viewport/scene-data.ts`. All
  overlay geometry is REAL data: LED points at the glyphs' true
  pathPoints (z from the same base/emitter constants the old FIG. 3
  plate used), wire runs PSU→wireHole with the real PSU brick dims,
  drains at the planned low points, cut planes at the planner's real
  cut positions. Coordinate spaces are documented in scene-data.ts.
- **Step 3** — FIG. 3 replaced by a see-through 3D narrowest letter
  (face lifted, glowing LED path, green wire out the back, Day/Night
  drives the scene) + a real-scale strip sample (dots at real pitch,
  coral cut marks at real cutEveryMm, modules as blocks, neon as a
  tube). New "See it like this" glow stage: the whole sign on a wall,
  lit per the selected mode (front/halo/sides/front+sides/neon/none),
  Day/Night + Dark room / Living room / Outside wall contexts; at
  night with a "dots" diffusion verdict and the standard quality
  target, the face shows the predicted dots. Mode/product cards got
  animated SVG minis (never WebGL). Depth edits via the friendly
  "Room for the light to spread: N mm" chip (same StepperSheet).
- **Step 4** — FIG. 5 → 3D back-of-sign (sign flipped over: PSU box
  at its planned position, one fused wire per letter, gland letter's
  wire orange); FIG. 4 → 3D weather view (teal drain markers at the
  real low points, orange gland at the wire hole).
- **Step 2** — 3D split view with translucent amber cut planes at the
  real cuts; the flat bed plan lives behind a "See the flat bed plan"
  disclosure (open ≥760px, closed below).
- **Step 1 + landing** — DimensionPlate restyled soft/light: "Your
  sign, to scale", measurement pills ("↕ 150 mm — tap to change"),
  the 48px HTML tap overlays unchanged. BedPlate/CutEditor restyled
  to match; "FIG. 3 — CUT EDITOR" is now "Move the cut — letter X";
  "Drafter is…" copy is now "Building…"/"Checking…".
- Verification: vitest 117/117 (14 new scene-data tests), Playwright
  zero page errors at 390×844 + 820×1180 across all 6 steps
  (`scripts/wave7-check.mjs`), touch audit clean (all ≥48px), offline
  cold-reload OK. Initial bundle 116.4 KB gzip JS + 3.9 KB CSS
  (Three stays in its lazy chunk; Scene3D adds a 3.7 KB gzip chunk).
  Shots: `../shots/wave7-*.png`.

## Wave 8A — The payoff stage (2026-12-22)

First phase of `docs/WAVE8-INTERACTIVE-PREVIEWS.md` (§0 plumbing →
§6.1 → §5.2 → §5.1), local commits on `opensign3d-v2` only:

- **Stage intents** (`src/state/preview.ts`, signals only, no Three):
  `stageView` / `stageFocus` / `stageNight` / `stageContext` /
  `assemblyT` / `reducedMotion`. Scene3D honours the §0.2 contract —
  focus, timeline and night-emissive changes on the parts stage are
  material + visibility writes on the meshes already on stage (same
  `buildKey`), never a rebuild; view presets move the camera only;
  the debug hook `window.__os3dStage` now also reports
  `{view, focusKind, visiblePartCount, cameraTarget}`; the render
  loop pauses while the stage is offscreen or the tab is hidden; the
  wizard resets focus on every step change.
- **Parts stage** (Steps 5–6): `currentParts` in assembled positions
  (glyph-local mesh + `glyphMin` offset; `preRotZ` never applied),
  per-role colours (project colours; gasket TPU amber, connectors
  coral), built by the pure `buildPartsScene` helper in scene-data.ts.
- **Step 6 "Watch it come together"**: parts appear in real print
  order (`timelineVisibility`), newest part drops in from +18mm over
  300ms (instant under reduced-motion), 52px play/pause + native
  range slider (≥48px hit area), one part per 450ms capped at 12s,
  no loop, no autoplay under reduced-motion; print-order rows are
  buttons that scrub the timeline; the stage renders even when the
  kit is gate-blocked, captioned with the blocking reason.
- **Step 5 inspection**: piece rows are ≥48px buttons driving
  `stageFocus` (piece isolated at full opacity, rest at 0.15, camera
  frames the piece; problem pieces carry a coral tint even
  unfocused; "Joints & connectors" row focuses connector parts);
  focused caption reuses the row's own data.
- **Step 5 night + finishes**: Day / "Lit at night" chips; the
  `nightGlow` plan per lighting mode drives per-role emissives, plus
  a sign-space glow CanvasTexture (≤512², regenerated only when
  `currentLed` changes) with hot-spots at the real LED pitch and the
  verdict's strength (even 0 / scallop 0.35 / dots 0.85) under the
  mandatory Preview caption; `finishFor` (PLA Satin 0.55 / PETG
  Glossy 0.30 / ASA Matte 0.72 — hard-coded in scene-data until 8B's
  `Material.finish` field) sets stage roughness (face +0.05) and the
  key-light boost.
- Verification: vitest 133/133 (117 + 16 new: timelineVisibility,
  focusParts/connectors, nightGlow all six modes, verdict→strength
  table, finishFor); `scripts/wave8a-check.mjs` — Playwright zero page
  errors at 390×844 and 820×1180 across landing + all 6 steps,
  including the §0.2 focus-contract poll (`building` never flipped
  during a Step 5 row tap) and visiblePartCount timeline assertions;
  Wave 7 check re-run clean; touch audit clean; offline OK. Initial
  bundle 116.4 → 120.0 KB gzip JS (+3.6, budget ≤125), CSS 4.1 KB.
  Shots: `wave8a-step5-{day,night,piece1}-phone.png`,
  `wave8a-step6-build-{first,half,full}-phone.png`,
  `wave8a-step6-build-half-tablet.png` in `../shots/`.
- Bug found by screenshot review: three.js only honours a runtime
  `transparent` toggle with `material.needsUpdate` — the first
  focus-tap build ghosted nothing until that was set in the in-place
  update path.

## Wave 8B — Context is king (2026-12-22)

Second phase of `docs/WAVE8-INTERACTIVE-PREVIEWS.md` (§2 Step 2
context scenes + §1.2 Step 1 depth), local commits on
`opensign3d-v2` only (65e2a0b, fdbcf38, 8ab1572, 8148b28, bab9c74):

- **Step 2 context chip row** (≥48px, single-select): "Just the sign
  · On a wall · On the bed · The back" steers the step's ONE shared
  stage via `stageView`. The Wave 7 split view (amber cut planes) is
  the default "Just the sign" content; the flat BedPlate stays behind
  its disclosure toggle.
- **§2.1 Wall scene**: pure `wallScene(layout)` (door 826×2040,
  person 1700 tall / 460 shoulder, sign centre mounted at 1500mm —
  the only hard-coded dimensions in the wave, stated on the caption).
  Wall plane (warm off-white) + floor strip + flat door slab with
  handle dot + grey person silhouette at true heights; cut planes
  off; orbit clamped (azimuth ±50°, polar 60–110°). Size cards and
  the stepper switch the stage to wall; the caption is a Preview
  chip: "Preview — for scale: door 2,040 mm, person 1,700 mm. Your
  sign is {W} × {H} mm" with W/H from the real layout.
- **§2.2 Bed scene + printer minis**: `shelfPack` exported from
  bedplate.tsx (never duplicated); `bedLoads(plan, printer)` groups
  its output by load; the step-size memo now keeps the FULL
  `SplitPlan` per printer (`plansByPrinter`, presets + custom — no
  new planner runs). The stage draws the full bed dashed, the usable
  area solid with the margin band visible, and 6mm footprint slabs
  in stage colours (fit-test piece gold ★), paged by a ≥48px
  stepper "Bed load {b} of {B} — {printer}". Caption is the Exact
  chip with the usable dims. Bed orbit is a locked-azimuth top view.
  Each printer card gains a BedMini (SVG, true bed aspect, dots =
  real piece count, cap 24 then "+N", selected accent-filled);
  tapping a card selects it AND shows its bed.
- **§2.4 Flush back view**: `connectorVisibility(plan)` implements
  the spec table exactly (bridge/dovetail → back, tongue/plug →
  edge, flush-key/dowel/boss → hidden). The back view draws the
  connector KitParts at assembled positions (glyphMin offset, never
  preRotZ; −4mm z presentation nudge so they sit ON the back face
  instead of inside the whole-glyph solid) in coral over the whole
  sign. "See the back of the sign" chip sits beside the flush
  toggle (hidden when the sign fits whole); flipping the toggle in
  back view pulses connector opacity 1→0.4→1 over 600ms (skipped
  under reduced motion). Captions count only 'back'-class joins as
  sticking out and word 'edge' joins honestly.
- **§2.3 Material finishes**: `Material.finish` in
  data/materials.ts is now the single source (PLA Satin 0.55 /
  PETG Glossy 0.30 / ASA Matte 0.72); `finishFor` reads it (8A's
  hard-coded copy removed). The Step 2 whole-glyph stage applies
  roughness (face +0.05) + key-light boost, as the Step 5 parts
  stage already did. FinishStrip minis (56×36 SVG "A": PLA soft
  gradient, PETG hard diagonal band, ASA flat) + finish label appear
  on the Step 2 material chips and the Step 4 material cards.
- **§1.2 Step 1 depth**: the depth stepper switches `stageView` to
  `side` (Viewport3D follows the preset — a plain camera jump, that
  viewport has no tween support); "Back to the front view" restores
  three-quarter. Live line "Depth {d} mm · room for the light to
  spread {dMm} mm · {verdict}" (Step 3 wording) + a Type B
  glow-evenness strip (dots at the real LED pitch scaled to strip
  width, verdict blur/opacity from `spotStrengthForVerdict`),
  captioned "Preview — glow prediction, checked properly in
  Step 3"; hidden when lighting is off, side view still applies.
- **Stage fix found by screenshot review**: orbit clamps are now
  applied BEFORE framing — `frameOn`'s `controls.update()` was
  clamping the new camera with the PREVIOUS spec's limits (the wall
  azimuth clamp silently rotated the back and bed cameras).
- Verification: vitest 143/143 (133 + 10 new: wallScene constants +
  ratio, bedLoads vs shelfPack, plansByPrinter 12 presets + custom,
  connectorVisibility incl. mixed plan, finishFor vs the table);
  `scripts/wave8b-check.mjs` — Playwright zero page errors at
  390×844 and 820×1180 across landing + all 6 steps, 21 assertions
  (Shopfront wall caption = real layout width 1,644mm > door 826 in
  Archivo Black — in the default font BAKERY at 250 is 793mm, under
  the door; A1 mini bed caption "174 × 174", 25 loads at 250; Kobra
  "Bed load 1 of 1" at Desk size — at 250 the real shelf pack needs
  several loads even on the Kobra; ASA tap → stage shell roughness
  0.72 via `__os3dStage`; flush flip changes the plan's connectors
  bridge→flush-key and the back caption — note `planKeyFor` does
  NOT include flushMount, so planKey itself does not change);
  wave8a-check + wave7-check re-run clean; touch audit clean;
  offline OK. Initial bundle 119.99 → 123.00 KB gzip JS (budget
  ≤125), CSS 4.07 → 4.17 KB. Shots: `wave8b-step2-wall100-phone.png`,
  `wave8b-step2-wall250-phone.png`, `wave8b-step2-bed-a1mini-phone.png`,
  `wave8b-step2-bed-kobra-phone.png`, `wave8b-step2-materials-phone.png`,
  `wave8b-step2-back-proud-phone.png`, `wave8b-step2-back-flush-phone.png`,
  `wave8b-step1-depth24-phone.png`, `wave8b-step1-depth120-phone.png`,
  `wave8b-step2-wall250-tablet.png` in `../shots/`.

## Wave 8C — Places, wires and the front door (2026-12-22)

Third and final phase of `docs/WAVE8-INTERACTIVE-PREVIEWS.md`
(§4 Step 4, §6.2 buy anchors, §1.1/§1.3 Step 1 cards/states,
§7 landing, plus the Wave 7 Step 3 sample nit), local commits on
`opensign3d-v2` only (185232b data layer, cc98878 §4 stage + Step 4,
9ae4843 §6.2, 9985793 §1.1/§1.3, 3736fca §7, 998a283 nit,
fb28e18 bundle diet + check fixes):

- **§4.1 Environment scenes**: tapping an environment card (existing
  behaviour incl. the forced PLA→ASA switch + note) also sets
  `stageContext` and steers Step 4's new env stage. Pure
  `contextScene(env)` (roof / rain zone / light values, vitested for
  all three): Indoors = wall context, warm hemisphere ground
  (0xffe8c8), no overlay, dry-room caption; Sheltered = porch roof
  slab (600mm out from the wall at 2,600mm height — scenery, not
  framing, or the sign shrinks to a speck), cooler light, rain only
  in the left/right 18% gutters (sign stays dry); Exposed = storm
  gradient stage class, cooler/harder key light, wall ×0.8 wet look,
  full-frame rain, mandatory honesty caption. Rain is one 2D canvas
  (Type C): ~60 streaks, 10–16px, ~1,200px/s, slant −4° (gutters
  −10°), 30fps timestamp gate, pauses hidden, pointer-events none;
  reduced motion = one static frame at 40% opacity
  (`data-anim="static"`, live = `"live"`, absent indoors). Switching
  to an outdoor env pulses the Wave 7 weather markers for 1s. Each
  env card gains an EnvMini scene strip (Type B, static SVG).
- **§4.2 PSU focus + minis**: pure `psuSceneFocus(location, power,
  glyphs)` (vitested: inside → host glyph centre; remote → target x
  < layout minX; behind → sign centre). Selecting a PSU card sets
  `stageFocus {kind:'psu'}`: inside frames the host glyph with its
  face at 0.35 and the real-dims brick at the host's wire hole —
  fits / shade-% captions from `psuHost`; a brick that doesn't fit
  is drawn in coral outline BESIDE the letter, never inside.
  Behind = full-sign back view, all branch wires full opacity.
  Remote = brick at `psuPos` on an "Indoors" platform slab, caption
  carries the real total wire metres. `<PsuMini>` draws the sign
  outline (`ringsToSvgPath`), the brick at the normalised
  per-location `psuPos`, and lines brick→each wire hole — one
  function, three data-driven results; the outdoor-disabled
  "inside" card's mini is dimmed too.
- **§4.3 Cable-exit highlight**: tapping a letter chip also sets
  `stageView='back'` + glyph focus: that glyph full opacity, the
  rest at 0.35, an accent ring at the REAL `currentLed` wire hole
  (pure `exitMarker` — hole position, or bottom-centre coral
  fallback when `wireHole` is null, both vitested), and a cable
  cylinder dropping past the sign's bottom edge. Captions: indoors
  "leaves through letter X"; outdoors "through the M12 gland on
  letter X — it enters from below…", and the gland marker
  (weather layer) moves with the exit glyph; no-hole caption points
  at picking another letter (EL-06 flow unchanged).
- **§6.2 Buy-list anchors**: pure `buyItemAnchor(key, ctx)`
  implements the spec table exactly (gland null indoors, gasket =
  only `role:'gasket'` ids, joints = only `connector==='boss'`
  parts — all vitested). A focus-chip row above the Step 6 stage
  (Power supply · LED strip · Cable gland · Gasket · Fuses & wire ·
  Seams · Joints — each only when its anchor exists) and tappable
  ≥48px buy rows drive the parts stage: PSU back view with the box
  pulsing and wires at 0.25; strip = faces lifted + ONE
  InstancedMesh of points at every glyph's real path points
  (z = emitter centre, capped 6,000 via `stripPointLayer`); gland =
  back view, gland-glyph focus + orange marker; gasket = TPU amber
  at full, rest 0.15; fuses & wire = wires full, PSU dimmed, legend
  lists the fuse sizes from the parts list; seams = cut planes
  amber, rest 0.4; joints = boss parts coral, rest 0.15. Tapping
  again or "Show everything" clears; the wizard's step-change
  focus reset covers leaving Step 6. **On-screen strip row added**
  ("LED strip — {product}" / fitted metres / cut interval, from
  the permit's LED data). **Follow-up consistency flag (§6.2): the
  exporter's ZIP buy list is deliberately NOT changed in this wave
  — the on-screen row uses the same numbers the ZIP already
  carries; unifying the two lists is a separate, flagged item, not
  a silent divergence.** Unmapped rows (Wago) stay plain text.
- **§1.1 Font cards**: `FontDef.blurb` added with the spec's exact
  copy; the card sample is the user's own words as a mini sign —
  CSS extrusion (2 text-shadow layers, 1px + 2px down-left, in
  `project.colors.shell`) and the pure `fontSample` sizing rule
  (clamp 20–40px; vitested: sample = project text, OPEN +
  `sample-example` at 40% opacity when empty).
- **§1.3 States**: empty/whitespace text → no sign on the Step 1
  stage and the "TYPE YOUR WORDS TO BUILD" prompt (status now
  treats an empty display list as no sign); `buildError` keeps the
  last good sign DIMMED (0.35 in `applyDisplay`) with the chip
  "Couldn't build those words — try different letters" — the stage
  is never blanked.
- **§7 Landing (zero WebGL — asserted: no canvas elements)**:
  Day/Night chips (≥48px, local state) on the hero plaque — Night
  goes deep navy, the glow-word's text-shadow spread doubles and
  warms, the sub-line dims; the Preview caption sits under the
  chips. Gallery "See what's possible": four minis (OPEN/anton
  front glow, CAFE/poppins-bold halo, BAKERY/archivo-black night,
  PIZZA/anton colour) in a scroll-snap row, rendered lazily on
  first scroll into view from the real `loadFont` + `layoutText`
  at 100mm + `ringsToSvgPath`; captions are computed
  (`{glyphCount} letters · {width×1.5} mm wide at 150 mm tall` —
  BAKERY width vitested against the archivo-black fixture); tap →
  `updateProject({text, fontId})` + `startWizard()`. Sample chips
  and `?words=` deep link unchanged.
- **Wave 7 nit**: Step 3's inside-letter strip sample moved from
  floating in front of the letter (z = depth + 22) to BELOW it at
  the base plane, clear of the letter's bbox; closeup framing
  tightened (1.7 → 1.45) so the letter fills more of the stage.
  The sample's real-scale data (length/pitch/cut marks) is
  unchanged — screenshot-verified separation.
- **Bundle diet (the wave's hard constraint)**: the initial chunk
  first landed at 128.3 KB gzip — over the cap. The 8C card minis,
  rain overlay, gallery and buy-list UI now ride a lazy `minis8c`
  chunk (they are below-fold/card-level surfaces; card text carries
  the meaning until the chunk lands), the flat BedPlate and the
  CutEditor lazy-load the same way, and `shelfPack` split into
  `ui/shelf-pack.ts` (re-exported from `bedplate.tsx`, §0.6 API
  unchanged) so the BedPlate component can leave the initial
  bundle. Final: **initial JS 122.69 KB gzip (baseline 123.00, cap
  125)**, CSS 4.50 KB; Three stays in its lazy chunks.
- Bugs found by the check script + fixed: (1) the wiring spec key
  didn't carry `psuPos` — a PSU tap built one frame from the stale
  power plan and never reframed when the plan landed (remote
  camera target now equals `psuPos.x` exactly, asserted within
  1mm); (2) the env scene's floor/roof were in the framing box —
  at true scale (floor 1,500mm below centre, roof at 2,600mm) the
  sign shrank to a speck; both are scenery now (`noFrame`), the
  roof still shows at the frame edge and on orbit.
- Verification: vitest 162/162 (143 + 19 new: contextScene ×3,
  psuSceneFocus ×3, exitMarker hole + null fallback, buyItemAnchor
  table, fontSample + blurbs, gallery caption width, strip cap);
  `scripts/wave8c-check.mjs` — zero page errors at 390×844 and
  820×1180 across landing + all 6 steps, 35 assertions incl.
  reduced-motion rain static/live/absent, remote camera target,
  exit chip E → last glyph + back view, Step 6 PSU chip focusKind
  with a `building`-never-flipped poll, gasket/gland chips absent
  indoors and present after switching Step 4 to exposed (fresh
  flow), landing zero-canvas, BAKERY gallery tap → Step 1 with
  BAKERY + archivo-black. wave8a-check, wave8b-check and
  wave7-check re-run clean; touch audit clean; offline OK.
  Shots: `wave8c-step4-env-{indoor,sheltered,exposed}-phone.png`,
  `wave8c-step4-psu-{inside,behind,remote}-phone.png`,
  `wave8c-step4-exit-lastletter-phone.png`,
  `wave8c-step6-focus-{strip,gland}-phone.png`,
  `wave8c-step1-{fonts,empty,long}-phone.png`,
  `wave8c-landing-{night,gallery}-phone.png`,
  `wave8c-step3-inside-letter-phone.png`,
  `wave8c-step4-env-exposed-tablet.png` in `../shots/`.

## Wave 9 — Present my sign (2026-12-22)

Implements `docs/WAVE9-PRESENTATION-SPEC.md` (prototype:
`../prototypes/wave9-presentation/`), plus the fixes from
`docs/DESIGN-REVIEW-2026-12-22.md` — the independent design
critic's REDO list for the prototype scenes and two Wave 8
screens. Local commits on `opensign3d-v2` only; not pushed,
not deployed. **Screenshots are awaiting design review** under
Mario's gate — nothing from this wave has been shown to him.

- Present mode: full-screen overlay from Step 6 ("Present my
  sign") and Step 5 ("See it in a room") on the ONE shared
  Scene3D canvas (a priority stage registration — no second
  WebGL context; Three stays lazy; the present scenes module
  loads on first launch). The sign on stage is the user's real
  `currentDisplay` — real geometry, colours, glow mode incl.
  the neon point trail at the real LED pitch — at true scale;
  each room scales around the sign, and a sign too wide for a
  room (scale > 2.5×) gets an honest plain-wall fallback.
- Six scenes (bakery + retail storefronts, living room, bar,
  playroom, office) chosen by a pure `suggestScene` helper
  (words keywords in table order, then size/environment
  overrides, then defaults) with the suggestion first in the
  picker and badged "Picked for your words". Per-scene two
  states (Day/Dusk, Day/Night, Lights up/Night), four camera
  presets with eased moves, gentle auto-spin until first touch,
  "Save a photo" (one frame at pixel ratio 2, render-then-
  capture in the same task — no preserveDrawingBuffer), and
  the honesty caption ("Preview — how it should look").
- Design-review fixes folded in: one shared glow recipe
  (feathered elliptical halo with no visible edge, capped peak,
  zero halo in day states); bakery windows are shadow-boxes
  with real interiors day AND dusk (dark glass + streaks by
  day, silhouettes against warm light at dusk) and a door with
  frame, handle and step; bar bottles are lathe-turned in
  loose clusters of three heights, stools stand on disc bases
  with footrings, the counter front is panelled with a brass
  rail; the living-room sofa has seamed cushions and the lamp
  is never half-in-frame in the hero view; the playroom chair
  has seat, back and four legs, turned like someone just left
  it; cameras frame the sign first (aspect-compensated so the
  subject keeps its frame share on phone and tablet stages).
- Wave 8 REDO fixes (same branch): Step 2's wall context now
  STANDS UP — sign, door, person and wall rotate into a true
  elevation shot near-frontally (it rendered as a floor with
  decals); Step 3's inside-letter stage frames the letter at
  ~75% of the stage with the face lift halved (12 mm, straight
  over the footprint) and the hint pill moved to the stage's
  top corner so the strip sample never runs through it.
- Round 3 fix round (design review
  `docs/DESIGN-REVIEW-ROUND2-2026-12-22.md`: 4 of 11 passed;
  the 7 REDOs fixed): every Present preset is now fit-to-sign —
  camera distance derives from the sign's real width at the
  stage's reference half-HFOV, so the whole sign is always in
  frame at ≥40–45% of frame width on phone and tablet, for any
  sign (the 3.23 m EMPORIUM was cropped by its own camera; the
  21 cm DESK sign sat at 16% in a corner at a Dutch angle).
  Target drops are relative to distance, never absolute metres
  (an absolute drop threw the desk sign out of its close-up).
  Bakery brick deepened + the letters cast a real contact
  shadow, so a pale sign reads as a solid object in daylight.
  Living room: sign re-hung at a 2.55 m centre over the sofa,
  "Night" is now night (ambient + wall/floor albedos down; the
  lamp and sign are the only sources), the unlit side-wall
  wedge is gone, throw cushions removed (the critic's third
  option — box = slab, ellipsoid = balls at the frame edge).
  Playroom: a book shelf with spines over the desk (the caption
  promised them) and the chair tucked into the desk bay where
  the camera can see it. Step 2 wall view: the sign gets its
  own silhouette as a contact shadow on the wall — same colours
  and opacity as "Just the sign", no longer a ghost. New gated
  frame: `wave9app-bar-neon.png` — a neon-mode OPEN in the bar,
  the trail drawn proud of darkened letter bodies so the glow
  points at the real pitch actually read. The 4 Round-2 PASS
  frames are byte-untouched.
- Verification: vitest 177/177 (162 + 15 new `suggestScene`
  table/override/default tests); `scripts/wave9-check.mjs` —
  ALL PASS: zero page errors at 390×844 and 820×1180, Present
  opened from Steps 6 and 5, all six scenes, both modes,
  all four presets, photo download verified (PNG > 50 KB,
  spec filename), `building` never flips during Present
  interactions, long sign (3.23 m) and desk sign (0.21 m)
  scaling sessions. wave7/wave8a/wave8b/wave8c checks re-run
  clean; touch audit clean; offline OK. Initial bundle
  124.33 KB gzip JS (budget ≤125 — tight; the wave's code is
  in lazy chunks: present overlay 1.76 KB, scenes 7.41 KB).
  Shots: `wave9app-{bakery-day,bakery-dusk,living-night,
  bar-night,playroom-day,long-sign,small-sign}.png`,
  `wave9app-{bakery-dusk,living-night}-tablet.png`,
  `wave8fix-step2-wall250-phone.png`,
  `wave8fix-step3-inside-letter-phone.png` in `../shots/` —
  the Round-3 set (7 fixed frames + the new neon frame) is
  awaiting design review Round 3.
- Round 4 fix round (design review
  `docs/DESIGN-REVIEW-ROUND3-2026-12-22.md`: 0 of 8 passed;
  all 8 REDOs addressed): the neon trail now uses the raw LED
  path at full density (the old stride-cap stretched emitter
  spacing to 8–24 mm — that WAS the dotted-marquee read; at
  real pitch with soft additive sprites the trail merges into
  a continuous glowing line, the way real neon-flex diffuses),
  over letter bodies darkened harder; the bar's neon frame is
  framed sign-first on the restored set. Copy-versus-frame
  audit is now a standing section of the wave9-check output:
  every scene × mode caption promise is listed against the
  frame that must prove it (the living-night caption no longer
  promises a lamp that isn't in frame). Present cameras are
  per-mode: bright framings (wider, windows in frame) are
  separate from the passed dark framings, which are untouched.
  Living room is a loveseat now (the 4 m sofa could never read
  whole at fit-to-sign distance) with a slightly lifted night
  grade; the desk-size sign gets the decisive crop — sign,
  wall, and the sofa's top line only. Playroom: sign hung over
  the desk at chair height, chair pulled out in front of the
  desk in full view, monitor given a lit screen, task lamp
  whole in frame beside it. Long signs get a concentrated dusk
  halo so the sign is the bright thing on its street. Step 2
  wall letters get a frontal fill light (2.2) — full-saturation
  solids, door still warm, not clipped. Note: three Round-2
  PASS frames (bakery-dusk phone/tablet, bar-night) were
  re-rendered by the check scripts during this round from
  code paths this round deliberately left byte-identical
  (dark presets, bar front-lit framing); they are visually the
  passed frames but not byte-identical files. The fourth PASS
  frame (step3 inside-letter) is byte-untouched, md5-verified.
- Verification (Round 4): vitest 177/177; wave9-check ALL
  PASS including the printed copy-versus-frame audit;
  wave7/wave8a/wave8b/wave8c checks re-run clean; touch audit
  clean; offline OK; zero page errors at 390×844 and
  820×1180. Initial bundle ~124.2 KB gzip JS (≤125; all
  Round 4 scene work is in the lazy present chunk). The 8
  re-shot frames (`wave9app-{bakery-day,living-night,
  living-night-tablet,playroom-day,long-sign,small-sign,
  bar-neon}.png` + `wave8fix-step2-wall250-phone.png`) are
  awaiting design review Round 4.
- Round 5 fix round (design review
  `docs/DESIGN-REVIEW-ROUND4-2026-12-22.md`: 6 of 8 passed,
  bar-night re-verified; 4 REDOs + the carried chip note):
  PROCESS FIX FIRST — every critic-passed frame now lives in
  `../shots/passed/` with an md5 manifest, and every screenshot
  script restores + md5-verifies them at the end of a run
  (`scripts/passed-guard.mjs`); a check run can no longer
  overwrite a passed frame (the Round 4 incident is now
  structurally impossible — and the guard immediately caught
  one more near-miss: wave9-check's `process.exit` skipped its
  own `finally`, so the restore now also runs before exit).
  Bakery dusk (phone + tablet) is re-shot at the ROUND 2 PASSED
  framing, recovered from git history: the non-wide dark
  three-quarter returns to span 0.29 / drop 0.32 / dir
  (0.322, −0.237, 0.916) — bdc3faf's explicit camera (target
  0.55 m under the sign centre, ~2.95 m out at eye height) —
  so the windows are back in frame as the second light source
  and the string bulbs hang whole under the awning; the bright
  presets and the wide-sign dark framing are untouched.
  Playroom sign legibility: the walls were built shadow-off, so
  the letters' contact shadow had nowhere to land — walls now
  receive shadows, and the day grade goes directional (hemi
  0.78, sun 2.6) so the shadow and the blue shell edge read the
  way they do in bakery-day. Bar neon copy: a `darkNeon`
  caption ("shelves go moody, bottles fade to silhouettes, the
  sign runs the room") replaces the pendant/counter line for
  neon signs only — the pooled-light caveat was rejected, the
  passed bar set is not re-staged, and the front-lit bar-night
  keeps its (true) pendant line. Step 2 wall, third round: the
  wall value drops a full step (#EDE3D0 → #D9C49E), the Round 4
  frontal fill eases 2.2 → 1.5 (it was washing the face past
  its real colour), contact shadow 0.22 → 0.32 — verified by
  pixel sampling: letter-face luminance 240.6 in the wall view
  vs 240.4 in "Just the sign" (same materials, no wash), wall
  surface 196. Chip rows: labels are `nowrap` and the scrolling
  Present scene/preset rows carry an edge-fade mask — a chip
  sliding out fades instead of being sliced mid-word
  ("Shop st…"), in Present and everywhere chips scroll.
- Verification (Round 5): vitest 177/177; wave9-check ALL
  PASS including the copy-versus-frame audit (bar Night now
  audited separately for front-lit vs neon); wave7/wave8a/
  wave8b/wave8c checks re-run clean; touch audit clean;
  offline OK; zero page errors at 390×844 and 820×1180.
  Initial bundle 120.5 KB gzip JS (≤125). Passed frames
  restored + md5-verified after every run. Only the 5 fixed
  frames were re-shot (`wave9app-{bakery-dusk,
  bakery-dusk-tablet, playroom-day, bar-neon}.png` +
  `wave8fix-step2-wall250-phone.png`) — awaiting design
  review Round 5.

## Wave 10 — The aesthetic pass (2026-12-22)

Built against Mario's reference benchmark
(`../../references/aesthetic/BENCHMARK.md` — 9 product-photography
frames he supplied: script neon names over beds, gold dimensional
letters in beauty studios, neon on brick and greenery walls, warm
photographic grading throughout). Local commits on
`opensign3d-v2` only; not pushed, not deployed. **Screenshots are
AWAITING DESIGN REVIEW** — the critic judges them against the
reference images, not internal standards; nothing from this wave
has been shown to Mario.

- **Script fonts** (the references' dominant sign style; the app
  shipped with 3 bold sans fonts): Great Vibes ("Wedding Script")
  and Sacramento ("Skinny Script"), SIL OFL 1.1, TTFs from the
  Google Fonts GitHub, bundled like the existing fonts
  (`public/fonts/` + `licenses/`, credits in `FONTS.md`), as full
  FontDefs — layout, kernel build, font cards/minis, gallery.
  Pipeline-proven (`tests/script-fonts.test.ts`): Sacramento +
  neon-6x12 at 250 mm builds, passes all checks and earns an
  export permit — the hero combination. Great Vibes + neon is
  honestly BLOCKED by check EL-02: its hairline strokes measure
  under the 8.8 mm minimum at every app size (physics — real
  hairline-script neon is surface-mounted tube, not a groove;
  documented in BENCHMARK.md).
- **Four new Present scenes** (same Scene3D/Present architecture,
  fit-to-sign cameras, honest captions, copy-versus-frame audit):
  **Bedroom** (bed with duvet/pillows, headboard, two nightstands
  with warm lamps, shelf, framed prints — the Sophia composition;
  at night the sign's colour pools on the wall and spills across
  the room), **Beauty studio** (reception desk, two lounge chairs,
  side table, plant, ceiling spots washing a warm wall — the
  MATISEN/LUMI composition), **Brick** (exposed-brick wall at true
  215 mm brick / 75 mm course scale, dark floor, sign is
  everything — the Lucky composition), **Greenery** (leaf-wall
  panel + dark floral surround — the Good Vibes composition).
  `suggestScene` wiring: a beauty keyword row (beauty / salon /
  aesthetics / lash / nails / spa / brows / makeup / glam /
  studio → studio; salon moved out of retail, studio out of
  office; 'spa' matches exact-only so it can't fire on 'space');
  a single title-case name-like word indoors → bedroom at any
  size; neon mode boosts brick/greenery. All six Wave 9 scenes
  unchanged and still passed.
- **Photographic grade pass** (Present only — step-stage
  rendering untouched, passed frames byte-identical): a
  sign-colour wall-wash SpotLight in `buildSign` driven by the
  real face colour (disciplined like the halo wash — zero in
  day, strongest at dusk/night); neon tube colour follows the
  user's face colour when saturated (HSL s > 0.45), else the
  signature coral; Present exposure 1.05 → 1.1; a CSS vignette
  overlay in the Present UI (pointer-events none); richer
  procedural textures (brick bump at real scale, wood bump,
  fabric weaves). **Save-a-photo captures the grade**:
  `captureStagePhoto` composites the same warm tint + vignette
  onto Present captures only (pixel-verified: pink wash r−b =
  93.3 on the wall sample; vignette corners 38.5 vs centre
  170.0 luminance).
- **Code2Image artwork integrated** (Mario's order; assets
  produced with the Code2Image Master skill, independently
  accepted 15/15, mapping in `../../assets-c2i/README.md`): all
  10 PNGs in `public/art/` — framed prints (eucalyptus + peony
  in living, fern + citrus in bedroom, frames at the art's 3:4),
  dark floral wallpaper (greenery surround, true half-drop —
  plain grid repeat is correct), foliage (greenery panel),
  rugs (bordered rug mapped ONCE in living; tile rug in
  bedroom), bakery menu board (left window interior) + window
  card (right window glass). Procedural textures remain only as
  load fallbacks. Two hard-won mechanics, recorded so they are
  not re-learned: (1) texture swaps must paint into the existing
  canvas via drawImage when the loaded art's size differs from
  the fallback's — three.js r170/ANGLE silently rejects the
  mismatched texSubImage2D and the old texture stays on screen
  while onload reports success; (2) 'png' added to the Workbox
  precache globs so the art works offline (precache 42 entries).
- Verification: vitest **185/185** (177 baseline + script-font
  and suggest tests); typecheck clean; `wave10-check` ALL PASS
  (all 10 art files serve 200; 'Sophia' Sacramento 400 mm neon
  opens Present on the bedroom; draw calls 18–54 per scene,
  budget 250; saved-photo pixel checks pass; building flag never
  flips during Present); `wave9-check` ALL PASS; touch audit
  clean; offline OK; zero page errors at 390×844 and 820×1180.
  Initial bundle: index JS 124,097 B gzip ≈ 121 KiB (≤125 cap;
  Wave 10 code rides lazy chunks, art/fonts are public assets).
  Passed frames restored + md5-verified after every run (13/13).
  One flake on record: a wave10-check run under a doubled
  invocation died on a fonts-loaded timeout; the clean re-run
  passed end-to-end — no code change resulted.
- Screenshots (`../shots/wave10-*.png`): bedroom-day,
  bedroom-night (phone + tablet), studio-day, studio-evening,
  brick-night, greenery-night, living-night-grade,
  bakery-dusk-art.
- Honest residuals for the critic (also in BENCHMARK.md):
  bedroom night is warmer/brighter than ref-03's deep dim mood
  (lamps still read as room light, not accents); greenery night
  is moody-dark by design with a cool lift light keeping the
  leaves green; the brick neon reads pale at distance (glow
  sprites, no bloom — the standing budget call). The Wave 8C
  §6.2 follow-up flag still stands: the on-screen Step 6 buy
  list and the kit ZIP's buy list are not yet unified.

## Wave 10 fix round — Round 6 root causes G–K (2026-12-22/23)

Round 6 of the design gate returned 0/9. The fix round attacked
the causes; status: AWAITING DESIGN REVIEW (Round 7).

- G (fit-to-sign): the share metric had projected the sign MOUNT
  (glow sprite + lights) — it now projects the letter BODY.
  Final shares: bedroom 0.48 day/night, studio 0.385 (wider so
  the whole Munich set reads — the gate band is [0.36, 0.60]),
  brick 0.474, greenery 0.498, tablet bedroom 0.476.
- H (glow as light): Present-only bloom (UnrealBloomPass,
  threshold 1.1 HDR, lazy chunk only), HDR neon core (×3.1,
  11.5 mm points), wash cone narrowed to 0.62 rad / decay 1.8 so
  the wash fades with distance, front-lit signs lit by a fitted
  SPOT instead of a point light. Pixel-sampled hierarchy passes
  on every night frame (bedroom 235.8/146.3/136.8, brick
  243.5/85.7/64.1, bakery-dusk 245.4/163.6/95.6, tablet
  221.7/149.6/138; greenery in the documented edge form,
  halo top-decile 117.9 vs wall 84.5).
- I (copy vs frame): every Present caption audited in
  wave10-check (include + exclude sets); bedroom/studio captions
  rewritten against the rebuilt sets.
- J (flat art): greenery = 1,750 instanced leaf blades over the
  C2I panel with near-white instance tints and a tight sign spill;
  brick = per-brick palette + height-canvas bump (2.2) + raking
  graze.
- K (props in frame): bedroom rebuilt to the Etsy "Sophia"
  composition at true twin scale (slatted headboard, ONE
  nightstand, lamps demoted); studio rebuilt to the Munich
  Kosmetikstudio type (curved 3-panel desk, bottle column, gold
  pendants, pampas, pedestal vitrine; ceiling spots deleted;
  pendants repositioned twice after occlusion findings).
- Also this round (Mario's orders, same night): Direction A
  "Stage Dark" palette for app/Present chrome + in-app landing
  (Direction B scoped to the standalone landing repo); four new
  sign fonts (Jost, Bungee, Playfair Display, Baloo 2) + UI
  family replaced with Space Grotesk; the Canva pass-2 motion
  system (tokens, card Pop, step panels, Present enter/exit,
  ignition + breathe, designed reduced-motion); the
  real-hardware dossier adopted (Mean Well LRS ladder/dims,
  loop resistance 0.070 Ω/m, real W/m + cut intervals,
  strip-5mm-60 deleted, 5V WS2812B path + per-product injection,
  ESP32/Dig-Uno controllers in products + buy list, PG7 glands);
  realism pass (RoomEnvironment IBL for Present only, bevelled
  rbox edges, contact shadows, micro-noise bump).
- Deferred with designs ready (docs/CANVA-IDEAS-2026-12-22.md):
  Stage presentation mode, the fixed 4-shot Save-a-photo set,
  true light-lerp Day/Dusk/Night crossfade (a CSS dissolve covers
  switches meanwhile), gallery Drift.
- Verification: vitest 197/197; wave10-check ALL PASS in
  sections (59/59 A–D on the final build, 6/6 living+bakery,
  tablet ALL PASS, font cards ALL PASS); wave9-check ALL PASS,
  zero page errors both viewports; entry bundle 124,967 B
  gzip -9 (cap 125,000); 13 passed frames byte-identical.
  Harness note: the official scripts' 30 s Playwright timeouts
  cannot complete on this VM under the parallel Blender
  workstream's CPU contention (proven environmental — the
  pristine pre-round tree fails identically; the VM also
  rebooted three times), so verification ran through
  timeout-patience copies with identical assertions, deleted
  after the runs.
- Residuals (honest): greenery leaves read stylised (clean
  vector blades) though dimensional and green; the studio
  evening is warm-bright rather than moody; the propped bedroom
  pillow still reads smooth/bolster-like at the tq angle;
  Bungee's card mini ellipsises long words ("SOP…") — the face
  itself builds and checks clean.

## Choose a font in Step 1

Type your sign first. Choose one of nine starter faces or open **Browse
3,000+ styles**. Search by name or weight and compare the real outline
samples of your own sign words next to each font name. Tap the sample or
name to select it; open **Font licenses** below the list for source
licenses. Samples load only as their rows come into view and do not save
or select the font. The search index and selected fonts work offline;
new catalog previews and downloads need internet. The index from
studio/font-library includes 3,042 fixed styles. A sample that cannot be
loaded or lacks your letters shows an explicit message, never a substitute
typeface.

**Use my own font** accepts a fixed TTF, OTF or WOFF up to 5 MB. Check
the preview and 3D letters. A missing character means you need a different
font or wording. Downloaded and imported fonts share local browser storage
(32 fonts, 30 MB). Only a font identifier travels with the design. Keep
the original file for other devices and before clearing browser data.
To remove a font, switch to another face first and open the library.

For interface changes use the three guides in docs/design/web-design-skills.md.
Follow Remotion guidance for timed visual aids and provide a still alternative.

### First sign

Choose **Make my sign in 60 seconds**, review the card, then **Looks good — finish it** and **Download full print kit (ZIP)**. The OPEN starter uses 150 mm letters, PETG, indoor placement, a 12 V strip and a 180 × 180 mm bed. If your usable bed differs, use **Change something → Size → I know my exact printer**. Review the wiring diagram and print the first piece to check the fit before printing the rest.

The six lighting examples illustrate the effect. Drag the live sign to see your geometry. Existing projects keep their saved settings. To check the mobile path after building, run `node scripts/check-magic.mjs` with Playwright Chromium installed.
