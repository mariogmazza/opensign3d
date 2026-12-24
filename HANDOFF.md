# OpenSign3D v2 — COMPLETE HANDOFF (pause point: 2026-12-23, ~05:30 ET)

**Read this first. It is written so any competent AI or engineer can pick the
project up cold and continue exactly where work stopped, and so the owner can
later audit what was done.**

- Owner: Mario Mazza. Coordinator/critic of record: Mia (Muse). Mario ordered
  this pause on 2026-12-23: another AI will continue the build; Mia returns
  afterwards as critic/analyst.
- Repo: github.com/mariogmazza/opensign3d — **this branch:
  `handoff/pause-2026-12-23`** (forked from `opensign3d-v2` tip `d4efb18`,
  plus one WIP commit `721a08f`, see §7).
- Live site (OLD build, pre-Wave-7): https://mariogmazza.github.io/opensign3d/
  — main branch still serves the first v2 build. Nothing in Waves 7–10 has
  been deployed. **Do not push to main or deploy without Mario's explicit word.**

---

## 1. What this product is

OpenSign3D v2: a clean-room, mobile-first PWA that lets a customer design a
real, buildable illuminated sign (channel letters or LED-neon style), see it
in a photorealistic room at true scale, and export a fabrication kit
(STL/3MF/DXF/SVG, assembly data, build cards, buy list).

- TypeScript + Vite + Preact + signals. Manifold geometry kernel in a Web
  Worker. Three.js viewport. Workbox PWA, fully offline.
- ONE shared WebGL canvas app-wide (`src/viewport/Scene3D.tsx`,
  `src/viewport/scene-data.ts`); wizard steps import only `SceneLazy`.
- Six steps, all functional: 1 Words/font, 2 Size + panel splitting,
  3 Light (LED engine), 4 Place (power, wiring, weatherproofing),
  5 Look (inspection), 6 Print (kit export).
- Hollow channel-letter kernel with connectors (dovetail + screw bosses);
  PR/EL/WP structural checks gate the export permit; kit ZIP includes
  STL/3MF/DXF/SVG/assembly.json/build cards/buy list.
- STEP export was CUT with documented evidence (OCCT WASM broken + 63 MB).
  Do not re-add without new evidence.
- Initial bundle budget: ≤125 KB gzip (measured with real `gzip -9`, not
  Vite's estimate). Three.js loads lazily. Current: 124,967 B — headroom is
  thin; treat every new dependency as a budget negotiation.

## 2. Mario's standing directives (these outrank any default taste)

1. **Mobile first** — design and functions. Phone viewport is the primary
   target; tablet second; desktop last.
2. **The sign is always the main focal point** of any design/frame. Rooms and
   UI are subordinate.
3. **No beige.** Adopted palette: "Stage Dark" for app chrome / Present /
   gallery (charcoals #121212 / #1E1E1E / #2D2D2D, accent = the user's own
   sign colour); "Gallery Light" (#FFFFFF / #F4F5F7 / #0E1318) is reserved
   for the standalone landing repo, NOT the in-app landing.
4. **Presentation is a fully interactive, finger-orbitable 3D room** —
   orbit, pinch close, pull far, real-time. Static renders/plates are NOT
   the product. Blender exists only as the quality reference (see §8).
5. **Quality bar: Pixar/Disney big-studio stills** as the comparison
   standard for materials, light and finish — pushed as far as a phone GPU
   allows. Trade priority when forced: (a) orbit smoothness, (b) sign
   close-up quality, (c) set dressing.
6. **Real measurements only** for electronics/hardware — datasheets and
   forum/shop practice, sourced. Anything unverified stays OUT (see
   `project/docs/REAL-HARDWARE-MEASUREMENTS.md`).
7. **Scenes are recreated from real places** found online, never invented
   rooms (see `project/docs/REAL-PLACES.md`; playroom/office are stock
   patterns and are labelled as such).
8. **Fonts:** Mario rejected the original faces ("not the one you're using
   now, better") for BOTH sign faces and the UI typeface. Current: 9 sign
   faces, UI = Space Grotesk (see §6).
9. **Motion matters:** modern, effortful transitions per the Canva-derived
   motion spec (`project/docs/CANVA-IDEAS-2-MOTION-AND-STOCK.md`).
10. **Licensing is Mario's department.** He holds all licenses required for
    this build. Do not add licensing caveats or stall on legal questions.
11. **Design-review gate (ALL of Mario's projects):** no screenshot or UI is
    presented to Mario as finished until an independent design-critic agent
    (veteran persona: 20+ yrs UI + interior/set design + photography/
    cinematography + usability) PASSes it. REDO items are fixed and
    re-reviewed first. During active design work Mario receives progress
    screenshots every 10 minutes, framed: **red border = rejected/won't be
    used, green border = passed/will be used**, unreviewed = unframed with
    an honest "progress, pre-review" label.
12. **Nothing merges to main and no push/deploy happens without Mario's
    word.** (This handoff branch is the exception he ordered on 2026-12-23.)

## 3. Aesthetic benchmark

Mario supplied 9 reference photographs (Etsy/Amazon-style sign product
photography) on 2026-12-22: `project/references/aesthetic/ref-01..09` with
targets translated in `project/references/aesthetic/BENCHMARK.md` (T1–T10).
Essentials: script neon name signs over beds in pink with colour wash
(ref-03 "Sophia"), gold/brass dimensional letters over reception desks
(ref-01), halo-backlit panels, neon on exposed brick and on greenery/floral
walls (ref-07 "Good Vibes"), warm photographic grading. **Every design
review judges against these photos, not against "better than last round."**

## 4. What is DONE (verified state at pause)

### Waves 1–6 (foundation, pre-2026-12-22)
Full six-step app, kernel, checks, kit export, PWA. See `README.md` and git
history on `opensign3d-v2`.

### Wave 7 — "Friendly 3D, not blueprints"
Step 3 see-through 3D letter with real LED path/wire hole; glow stage with
Day/Night + room contexts; Step 4 3D wiring/weather; Step 2 3D split view;
soft landing plates. 117/117 tests.

### Wave 8 — "Every selection shows you what it means"
Spec: `project/docs/` (Wave 8 notes in README). Step 6 assembly timeline,
Step 5 piece isolation + "Lit at night", Step 2 context views (wall, door
826×2040, person 1700 — true scale), Step 4 environment scenes + rain,
Step 1 font-card minis in the user's own words, landing Day/Night hero.
162/162 tests. **Known loose end:** the on-screen LED-strip buy row has no
counterpart in the kit-ZIP buy list (README-noted; exporters were frozen).

### Wave 9 — "Present my sign"
Full-screen Present mode on the shared canvas: the user's REAL current
design at true scale, six scenes, `suggestScene` helper, Day/Dusk/Night,
camera presets (Front / Three-quarter / From the street or door / Close-up),
auto-spin until first touch, Save-a-photo PNG. 177/177 tests.

### Wave 10 — "The aesthetic pass" (2026-12-22)
Commits `dd6951e`→`cdaf718` on `opensign3d-v2`. Script fonts Great Vibes +
Sacramento (full FontDefs); four new Present scenes (Bedroom, Beauty studio,
Brick, Greenery); photographic grade in Present (sign-coloured wall wash,
warm tint + vignette in saved photos); Code2Image art integrated
(`project/assets-c2i/`, 10 assets, also copied into `app/public/art/`).
**Honest block on record:** Great Vibes + neon fails check EL-02 at every
size (hairline strokes below the 8.8 mm physical minimum — the reference
name signs are all monoline; this is physics, not a bug).

### Code2Image asset set (complete, accepted 15/15)
`project/assets-c2i/final/`: wallpaper-floral-dark, foliage-greenery,
rug-terracotta-bordered, rug-terracotta-tile, prints (eucalyptus, peony,
citrus, fern), bakery-menu-board, bakery-window-card. Native code only
(hand-authored SVG → Chromium render), independent reviewer per stage;
record in `project/assets-c2i/review/REVIEW-RECORD.md`. Integration notes
in `project/assets-c2i/final/README.md` (wallpaper half-drop encoded in the
tile; bordered rug mapped once). Accepted caveats: rug weave reads as a
regular micro-checker up close; some foliage fronds are cut, not wrapped,
at tile edges.

### Wave 10 FIX ROUND 1 (complete, reviewed — Round 7)
Five commits ending `d4efb18` (= `opensign3d-v2` tip). Contents:
- Round 6 root causes G–K addressed: fit-to-sign cameras (metric bug found:
  the old metric projected the sign *mount incl. glow sprite*, inflating
  share ~40%; now projects the letter body); Present-only HDR bloom chain
  (UnrealBloomPass, threshold 1.1 — only true light sources bloom) with
  pixel-sampled luminance hierarchy core > halo > wall; caption-vs-frame
  audit in the check script; dimensional greenery (1,750 instanced leaves)
  and per-brick variation/relief.
- Stage Dark palette migration; Canva motion system implemented to its
  tokens (120–520 ms, ease-out-quint, spring cubic-bezier(0.34,1.56,0.64,1);
  neon ignition ~500–650 ms once per Present entry; idle Breathe ±3%/4 s;
  designed `prefers-reduced-motion` state).
- Hardware dossier adoptions (see §5).
- Fonts: 9 sign faces; UI typeface → Space Grotesk.
- Realism: RoomEnvironment IBL (Present only), RoundedBox bevels, contact
  shadows, micro-noise bump. Step stages keep `environment = null` so the
  passed step frames render byte-identically.
- Verification at that commit: vitest 197/197, wave10-check 59/59,
  wave9-check all-pass, bundle 124,967 B gzip-9, 13 passed frames
  byte-identical.

## 5. Hardware truth (adopted — do not re-invent)

Full dossier with sources: `project/docs/REAL-HARDWARE-MEASUREMENTS.md`.
Adopted in fix round 1: loop resistance 0.035 → **0.070 Ω/m** (the old value
was single-conductor; voltage drop was 2× optimistic); PSU ladder = **Mean
Well LRS only** with real dims (LRS-100 = 129×97×30 mm), loading rule 80%
(headroom ×1.25); invented `strip-5mm-60` deleted; strip widths/W/m
corrected (12 V 60/m = 14.4 W/m; 120/m = 24 W/m); 24 V 120/m cut interval
100 → **50 mm**; new 5 V WS2812B path (injection every ~120 LEDs) +
12 mm 144/m 5 V strip; neon bend radii → **~15 mm** (was 30/40 — diameter
had been read as radius); neon 10 W/m; modules 18×9.5 mm, 0.92 W, pitch
110 mm; **controllers added** (ESP32-DevKitC V4 48.26×27.94 mm, QuinLED
Dig-Uno ~50×40×25, Dig-Quad ~100×50×25) in products, fit check and buy
list; glands standardised to **PG7**. Confirmed-good and kept: 12 V
injection every 5 m, fuse ×1.25, 5 mm wire holes, M3 screws.
UNVERIFIED items in the dossier (neon end-cap/clip dims, Wemos mini dims,
plain-strip bend radius, drain holes, 20 mm service loop) were **excluded**
— keep them out unless newly sourced.

## 6. Fonts (current library — 9 sign faces + UI)

Original: Anton, Archivo Black, Poppins Bold. Wave 10: Great Vibes
("Wedding Script"), Sacramento ("Skinny Script"). Fix round 1: Jost
("Metro Geometric"), Bungee ("Retro Marquee"), Playfair Display
("Elegant Serif"), Baloo 2 ("Soft Rounded"). All SIL OFL 1.1; credits in
FONTS.md. UI: **Space Grotesk** (display + body by weight/tracking),
IBM Plex Mono for data. Known residual: Bungee card mini can ellipsis long
words — superseded by the Round 7 font-card ruling (§7, item 5: NO ellipsis
on a preview word, ever; shrink-to-fit).

## 7. CURRENT STATE — the pause landed mid-round (READ CAREFULLY)

### Round 7 verdict (2026-12-23, `project/docs/DESIGN-REVIEW-ROUND7-2026-12-23.md`): 1/12 PASS
- **PASSED:** `wave10-greenery-night.png` — archived in
  `project/shots/passed/` + MANIFEST.md5 (14 passed frames total now).
  Greenery scene rendering is DONE; do not touch it.
- Credited as closed: **H (glow-as-light discipline)** and substantially
  **G (fit-to-sign)**; headboard-ratio deviation ACCEPTED (true scale is
  product honesty — a real 0.789 m sign over a real bed is ~75–79% of
  headboard width; the 115–125% checklist proportion is physically
  unreachable and the app must not fake furniture size or rescale signs).
- Studio share 0.385 accepted as a set-driven exception (band [0.36, 0.60]).

### Fix round 2 (Round 8) — IN PROGRESS, work order from Round 7:
1. **Bedroom (day/night/tablet):** two separate seamed/piped pillows with
   natural rumple (currently one seamless bolster); duvet with real fold
   geometry/shadowing; composition must not read as a cropped bed fragment;
   headboard material toward ref-03's slatted wood (currently orange-brown).
   Day: caption promises "two pillow sizes, a throw" — show them or rewrite
   the caption; remove the oversized ghost drop-shadow. Tablet: remove the
   hard diagonal edge in the light wash. Keep share 0.48 + night luminance
   hierarchy.
2. **Studio (day/evening):** pendants must NOT be severed by the top frame
   edge; bottle column must NOT be half-cropped (phone AND tablet);
   evening gold/bronze needs a decisive luminance margin (critic measured
   only ~10%).
3. **Brick (night):** sign share 0.474 → ≥0.50; brick relief must actually
   read (irregular depth/edge/roughness like ref-04 stock). Keep the neon
   tube — critic called it the best in the app.
4. **Living + Bakery:** Round 6 re-shoots were never done ("verify-only"
   was an error). Living: real sofa with cushions, a lamp, and a VISIBLE
   POWER CORD. Bakery: level uncropped storefront, sign not drowned in its
   own glow pool, "brightest thing on the street" caption fixed or made
   true. (Neither frame is in the passed set; changing them is expected.)
5. **Font cards:** shrink-to-fit minis — the user's word NEVER truncates.
   Critic found THREE: Heavy Poster "Sop…", Friendly Bold "Sop…", Retro
   Marquee "SOP…". Add a check assertion.
6. **Caption audit upgrade (cause I):** assertions must verify concrete
   claims (objects, counts) against scene contents, not keyword-match.

### What the WIP commit `721a08f` contains
The fix-round agent was stopped mid-round by the pause. Its uncommitted
work was committed as-is on this branch: modified
`scripts/wave10-check.mjs`, `src/ui/present-launch.ts`, `src/ui/wizard.tsx`,
`src/viewport/Scene3D.tsx`, `src/viewport/present-registry.ts`,
`src/viewport/present-scenes.ts`, `src/viewport/present-suggest.ts`;
new `scripts/r8-shots.mjs`, `src/viewport/scene-suggest.ts`.
**UNVERIFIED:** vitest / wave10-check / wave9-check / bundle / passed-guard
had NOT been re-run on this tree. First job for whoever continues: run the
full verification (§10), fix what's red, then finish the work order above,
re-shoot the affected frames, and submit to a fresh independent critic
(Round 8) before anything is called passed.

## 8. Blender track (quality reference — PASSED)

`project/blender-track/`: Blender 4.5.18 LTS scene recreating the ref-03
bedroom. **Final frame `shots/blender-bedroom-night.png` (= v17) PASSED its
re-review on 2026-12-23** (`project/docs/DESIGN-REVIEW-BLENDER-R2-2026-12-23.md`):
all six blocking items cured and pixel-verified (prints orientation —
genuinely flipped v12–v16 due to a rolled test camera, fixed via mapping
scale (1,−1,1); throw poke-through; bedding fold field; seamed pillows;
finer bed frame; plush props). Sign ≈52.4% of frame width measured from
delivered pixels. Studio-bar ruling: sign, lighting design, composition and
grade discipline would survive in a studio still; remaining CG tells
(procedural cloth, bump-fuzz plush, generated textures at 200% zoom) sit in
the layer that cannot transfer to a phone GPU — acceptable for its job as
the reference the real-time room is measured against.
- Build: `build_bedroom.py`, `make_sign_paths.py`, `gen_textures.py`,
  `scene.blend` (+ `.blend1` backup), textures in `tex/`, renders
  v1–v17 in `shots/`, full report `FIX-ROUND-REPORT.md`.
- Transferable lessons for the real-time app are in FIX-ROUND-REPORT.md
  (luminance stack, sign-as-key-light with falloff, ~50–55% fit-to-sign,
  cloth reads via fold *shadowing*, micro-texture everywhere).
- Blender binary (portable, sha256-verified) lives OUTSIDE the repo on the
  build VM at `~/workspace/blender/4.5.18/blender`; the track's Python venv
  (`blender-track/venv`, 330 MB) is likewise not in git — recreate as needed.
- Render ops: final-quality render ≈ 49–72 min on the shared-CPU VM
  (1280², 160 samples, Cycles + OIDN). **Launch renders detached
  (setsid/nohup) and keep logs in the workspace** — two renders were lost
  to runtime restarts killing attached processes.

## 9. What's missing / deferred / open decisions

**Deferred by design (specs ready in `project/docs/CANVA-IDEAS-*.md`):**
true light-lerp Day/Dusk/Night crossfade (currently a 450 ms CSS dissolve);
Save-a-photo shutter-flash wiring; gallery Drift motion; the fixed 4-shot
Save-a-photo set (hero/detail/scale/variants); Stage presentation mode.

**Known gaps on record:**
- Kit-ZIP buy list lacks the LED-strip row the on-screen buy list shows
  (Wave 8 loose end).
- Living-room scene power cord — now inside the Round 8 work order (§7.4).
- Bundle headroom ~33 B under the cap at last measure — any addition must
  be offset or the cap renegotiated with evidence.
- Wave 10 check flake on record: one fonts-loaded timeout under doubled
  invocation; clean re-run passed; no code change. Official check scripts'
  30 s Playwright timeouts are too tight on this VM under parallel load —
  patient-timeout copies with identical assertions are the accepted
  workaround; never weaken assertions.

**Open decisions that belong to Mario (do not decide for him):**
1. **Deploy:** Waves 7–10 + fix rounds are local-only. Live site still
   serves the pre-Wave-7 build. Push/deploy only on his word.
2. **Physical device gate:** `app/docs/DEVICE-GATE.md` (in repo history) —
   ~20-min iPad + Pencil checklist only Mario can run.
3. Blender integration question is SETTLED (Mario, 2026-12-23): interactive
   room is the product; Blender = quality reference only. Do not reopen.

## 10. How to build, test, verify

From `app/`: `npm install` (deps already vendored on the build VM),
`npm run build`, `npm test` (vitest), `node scripts/wave10-check.mjs`,
`node scripts/wave9-check.mjs`, `node scripts/passed-guard.mjs` (restores +
md5-verifies passed frames — run after any check that re-exports frames).
Screenshot scripts: use ports in the 418x range (the runtime fetch blocks
port 4190) and strip proxy env vars for Node fetch. Passed frames live in
`project/shots/passed/` with `MANIFEST.md5`; a frame enters that set ONLY
via a critic PASS in a `DESIGN-REVIEW-*.md` doc.

## 11. Rules for whoever continues

- Work on this branch or a branch from it. Commits local, descriptive.
  **No push to `main`, no deploy, no merge without Mario's explicit word.**
- Every screenshot/UI change goes through an independent critic agent
  (veteran persona, judging against `project/references/aesthetic/`)
  before being called passed. Keep the red/green frame rule for anything
  shown to Mario.
- Never invent measurements. If a value isn't in the hardware dossier,
  research it from datasheets/forums and add it WITH its source, or leave
  it out.
- Never rescale the user's sign or fake furniture dimensions to hit a
  composition target.
- Passed frames are byte-protected: verify with passed-guard after runs.
- Licensing: Mario holds all required licenses; do not raise caveats.
- When the build is finished, STOP and hand back: Mia returns as critic
  to analyse the result before Mario is asked to approve anything.

## 12. File map (this branch)

- `app/` code lives at repo root (src/, scripts/, public/, README.md).
- `project/docs/` — all design/research docs: BENCHMARK pointers,
  CANVA-IDEAS-2026-12-22.md, CANVA-IDEAS-2-MOTION-AND-STOCK.md,
  REAL-HARDWARE-MEASUREMENTS.md, REAL-PLACES.md, WAVE8/WAVE9 specs,
  DESIGN-REVIEW-ROUND1..7 + DESIGN-REVIEW-BLENDER + BLENDER-R2.
- `project/references/aesthetic/` — Mario's 9 benchmark photos + BENCHMARK.md.
- `project/references/real-places/` — 24 verified real-place photos by scene.
- `project/shots/` — all review frames; `passed/` = critic-passed archive
  + MANIFEST.md5; `framed/` = red/green framed copies for Mario's feed.
- `project/assets-c2i/` — Code2Image asset set + review record.
- `project/blender-track/` — Blender scene, scripts, renders, report.
- `project/designs/`, `project/prototypes/` — earlier design explorations.

*End of handoff. State captured 2026-12-23 ~05:30 ET by Mia at Mario's order.*
