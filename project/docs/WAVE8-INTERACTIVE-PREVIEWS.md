# Wave 8 — "Every selection shows you what it means"

**Status:** SPEC ONLY (2026-12-22). No app source was changed to produce this document.
**Direction (Mario, 2026-12-22):** every menu and every selection shows a sample — 3D or
video-like interactive preview, viewable in different areas/contexts. *"The more
interactive the better, take your time and do it well, make this the best app ever."*
**Scope:** the previews Wave 7 does **not** already cover. Wave 7 (in flight) replaces the
blueprint plates with friendly 3D stages and adds the Step 3 glow-mode + LED-product
preview stages. Wave 8 covers Steps 1, 2, 4, 5, 6 and the Landing — every remaining
selection — plus the shared plumbing that lets a tap anywhere in a step drive that step's
one 3D stage.

**How to use this spec:** every selection below is fully decided — preview type, the real
data it draws from (named signal/module), the interaction, what visually differs between
options, mobile performance notes, and acceptance checks (screenshot filename + test).
A builder should not need to make a design decision. Where a name from Wave 7 is assumed
(`Scene3D`, `scene-data.ts`), the intent is defined semantically; if Wave 7 landed with
different names, map the intents onto what exists — do not redesign.

---

## 0. Shared architecture (build this first, it serves every section)

### 0.1 Preview types

| Type | Name | Tech | Rule |
|---|---|---|---|
| **A** | Shared stage | The step's ONE WebGL canvas (Wave 7 `Scene3D`, lazy Three.js chunk) | Max **one** live WebGL context per step. Selections *steer* it (focus, view, context, timeline); they never spawn a second one. |
| **B** | Card mini | Inline SVG / CSS, static | **Never WebGL.** Zero animation frames. Renders from the same real data as the stage, simplified. |
| **C** | Weather overlay | 2D `<canvas>` absolutely positioned over the Type A stage | Only for rain (§4.1). Capped 30 fps, pauses offscreen / hidden tab / reduced-motion. |
| **D** | Step-through | A timeline signal driving Type A visibility (§6.1) | rAF runs **only while playing**. Scrubbing is instant and paused. |

### 0.2 Stage intents — the one new plumbing piece

Wave 8 adds one UI-state module, `src/state/preview.ts` (signals only, no Three import,
so it stays in the initial bundle at ~0 cost):

```ts
export type StageView = 'front' | 'three-quarter' | 'side' | 'back' | 'top' | 'bed' | 'wall';
export type StageFocus =
  | { kind: 'none' }
  | { kind: 'glyph'; glyphIndex: number }          // §4.3 cable exit, §4.2 PSU host
  | { kind: 'piece'; pieceNumber: number }         // §5.2 inspection
  | { kind: 'parts'; partIds: string[] }           // §6.2 buy-item anchors
  | { kind: 'psu' }                                // §4.2 / §6.2
  | { kind: 'connectors' };                        // §5.2 joints row
export const stageView = signal<StageView>('three-quarter');
export const stageFocus = signal<StageFocus>({ kind: 'none' });
export const stageNight = signal(false);           // §5.1 (Step 3 keeps its own local toggle)
export const stageContext = signal<'none' | 'indoor' | 'sheltered' | 'exposed'>('none'); // §4.1
export const assemblyT = signal(1);                // §6.1: 0..1, 1 = fully assembled
```

Contract for the stage (Wave 7 component, extended):

- **Focus is a material/visibility change, never a rebuild.** Applying a focus dims
  non-focused meshes (opacity 0.15, `transparent` on) and/or tints the focused ones; it
  must NOT touch `currentDisplay` / `currentParts`, must NOT set `building.value`, and
  must NOT re-run the kernel. (Acceptance test in §0.5.)
- **View presets** move the camera only: `front` = camera on −Y axis; `side` = on +X axis
  (profile — shows depth); `back` = on +Y axis (sign reads mirrored — that is correct, it
  is the back); `top` = above, looking down −Z; `bed` = top, framed on the bed plate;
  `wall` = front three-quarter pulled back to include the scale context (§2.1). All
  presets respect the existing Box3 framing math in `Viewport3D.applyDisplay` (target =
  framed centre; `wall` frames the wall group instead).
- **Night mode** (`stageNight`) changes: scene background to a dark blue-grey, hemisphere
  light down, face/shell emissive per §5.1. No geometry changes.
- **The debug hook stays:** `window.__os3dViewport` must keep exposing the scene state and
  additionally report `{ view, focusKind, visiblePartCount, cameraTarget }` — the
  Playwright checks below read it, exactly as today's screenshot checks use it.

### 0.3 Which meshes each step's stage draws

| Step | Stage draws | Source signal |
|---|---|---|
| 1 | Whole glyphs (base+shell+face) | `currentDisplay` |
| 2 | Whole glyphs + context (wall / bed footprints / back connectors) | `currentDisplay`, `currentPlan`, `currentParts` (connectors only) |
| 3 | Wave 7 stages | — (out of Wave 8 scope) |
| 4 | Whole glyphs + wiring layer (Wave 7) + context scenes | `currentDisplay`, `currentPower`, `currentWeather`, `currentLed` |
| 5 | Individual parts in assembled positions | `currentParts` |
| 6 | Individual parts in assembled positions + timeline / anchors | `currentParts`, `currentPermit` |

**Assembled position of a `KitPart`** (Steps 5–6): `mesh` is glyph-local; world position =
`translate(glyphMin[0], glyphMin[1], 0)`. `preRotZ` is the *bed* pose and is **never**
applied in assembled views. This matches how `currentDisplay` places whole glyphs
(`obj.position.set(glyph.minX, glyph.minY, 0)`).

### 0.4 Honesty labels — two classes, always captioned

Every stage and mini carries one of two caption chips (small pill, top-left of the stage,
≥11.5px text, not interactive):

- **"Exact — your real shapes"** — geometry from `currentDisplay` / `currentParts`
  (Steps 1, 2-bed, 2-back, 5, 6; Step 4 wiring positions).
- **"Preview — how it should look"** — anything predicted or illustrative: glow and
  hot-spots (from `currentLed.diffusion` — a spacing-rule prediction, already worded that
  way in Step 3), material finish (§2.3), weather scenes (§4.1), scale silhouettes (§2.1),
  night glow (§5.1).

Copy rule: the caption names the class in plain words, e.g.
`Preview — the glow is a prediction from the LED spacing rule`. Never let a preview wear
the "Exact" chip.

### 0.5 Global rules (apply to every section; acceptance in §8)

1. **One WebGL context per step.** The wizard renders one step at a time
   (`wizard.tsx`), so one stage mount per step is automatic — do not mount a second
   stage inside a card. The Landing has **no** WebGL (TECH-PLAN module 13) and stays
   that way; all Landing previews are Type B.
2. **Three stays lazy.** All Wave 8 code that imports `three` lives in the existing lazy
   viewport chunk. `state/preview.ts`, minis and overlays import no Three.
3. **Bundle budget:** initial load ≤ **125 kB gzip** (Wave 6 baseline: 119.8 kB). Wave 8's
   initial-bundle allowance is +5 kB total (minis are inline SVG/CSS; the timeline,
   focus and context logic rides the lazy chunk). Report before/after in the wave notes.
4. **≥48px targets:** every new control (play/pause, context chips, focus chips,
   inspection rows, buy-list rows, gallery minis) is ≥48px tall; the §6.1 slider is a
   native `<input type="range">` wrapped in a ≥48px-tall hit area.
5. **prefers-reduced-motion:** introduce it app-wide for Wave 8 surfaces (it exists
   nowhere in `src/` today): no auto-rotate anywhere, weather rain renders one static
   frame at 40% opacity, the step-through never autoplays and parts appear instantly
   (no drop-in), glow pulse animations off, camera preset changes jump instead of
   tweening. Read once via `matchMedia` in `state/preview.ts` and export a
   `reducedMotion` boolean.
6. **Offline:** no external assets. Silhouettes are inline SVG/Three shape data in the
   source; weather is generated canvas; gallery minis use the already-precached fonts.
   `npm run test:offline` must still pass.
7. **Performance floor:** stage DPR cap stays `min(devicePixelRatio, 2)`; the render
   loop pauses when the stage is offscreen (`IntersectionObserver`) or
   `document.hidden`. Minis cost zero frames. Highlight/focus changes are O(meshes)
   material writes only.
8. **Rebuild discipline:** previews read the existing derived signals
   (`currentLayout`, `currentPlan`, `currentLed`, `currentPower`, `currentWeather`,
   `currentParts`, `currentDisplay`, `currentAssessment`, `building`) — a preview never
   calls the kernel, the planner or the LED engine itself, except where §2.2 explicitly
   reuses the per-printer plan memo that `step-size.tsx` already computes.

### 0.6 Shared helpers the builder creates

| Helper | Home | Used by |
|---|---|---|
| `finishFor(materialId)` → `{ label, roughness, lightBoost }` | `viewport/scene-data.ts` (Wave 7 file) | §2.3, §5.1 |
| `shelfPack(plan, usable)` — **export the existing function from `ui/bedplate.tsx`** instead of duplicating it | `ui/bedplate.tsx` | §2.2 |
| `bedLoads(plan, printer)` → packed pieces grouped by band | `viewport/scene-data.ts` | §2.2 |
| `wallScene(layout)` → `{ signW, signH, doorW: 826, doorH: 2040, personH: 1700, ratioToDoor }` | `viewport/scene-data.ts` | §2.1 |
| `connectorVisibility(plan)` → per-cut `'back' \| 'edge' \| 'hidden'` (§2.4 table) | `viewport/scene-data.ts` | §2.4 |
| `nightGlow(mode, colors, diffusion)` → per-role emissive plan + spot-texture params | `viewport/scene-data.ts` | §5.1 |
| `focusParts(parts, pieceNumber)` / `buyItemAnchor(key, ctx)` | `viewport/scene-data.ts` | §5.2, §6.2 |
| `timelineVisibility(parts, t)` → set of visible `printOrder`s | `viewport/scene-data.ts` | §6.1 |
| `<MiniGlyph>`, `<BedMini>`, `<PsuMini>`, `<EnvMini>`, `<SampleMini>` | `ui/minis.tsx` (new, Type B) | §§1.1, 2.2, 4.1, 4.2, 7 |

---

## 1. Step 1 — Words (`ui/wizard.tsx` → `StepWords`)

Step 1 already has the live stage (whole sign, faces-lift chip) and the DimensionPlate.
Wave 8 upgrades the *cards around it*.

### 1.1 Font cards — the card itself previews the style

- **Preview type:** B (card mini, CSS text — no WebGL, no SVG path needed).
- **Draws from:** `FONTS` / `fontDef` (`text-layout/fonts.ts` — each `cssFamily` is a real
  bundled OFL font, loaded via `@font-face`), `project.text`.
- **What changes on the card (build exactly this):**
  1. The sample stays the user's own words (`p.text.trim() || 'OPEN'`), but becomes a
     *mini sign*: the sample text gets a CSS extrusion — the same word stacked behind
     itself offset down-left in the current shell colour (`project.colors.shell`) via
     `text-shadow` layers (2 layers, 1px + 2px), so the card reads as a little channel
     letter, not a type specimen. This is a style illustration → the card needs no
     honesty chip (it makes no measurement claim), but the sample size rule below is
     mandatory so long words never overflow the card.
  2. **Sample sizing rule:** font-size = `clamp(20px, 300 / max(3, chars) * 1.6, 40px)`
     where `chars` = sample length; single line, `overflow: hidden`.
  3. Each card gains one distinguishing fact line under the name. Add a `blurb` field to
     `FontDef` with exactly this copy:
     - `anton` / Workshop Block — "Tall and tight — fits narrow walls"
     - `archivo-black` / Heavy Poster — "The loudest — widest, heaviest letters"
     - `poppins-bold` / Friendly Bold — "Round and friendly — easy to read up close"
  4. When the text is empty, the sample renders `OPEN` at 40% opacity with the class
     `sample-example` (it is an example, not the user's word — see §1.3).
- **Interaction:** tap = select (existing `updateProject({ fontId })`); the Step 1 stage
  re-renders in the new font through the existing pipeline (layout → kernel → display).
  No hold/hover behaviours (touch-first).
- **Option differences at a glance:** Anton = condensed, tall, tight spacing; Archivo
  Black = visibly wider and heavier (a long word shrinks more under the sizing rule —
  that shrinkage *is* the comparison); Poppins = round bowls, even spacing. The
  extrusion colour is identical across cards (user's shell colour) so typeface is the
  only variable.
- **Mobile perf:** pure CSS; `text-shadow` on ≤24 chars is free. No frames.
- **Acceptance:**
  - Screenshot `wave8-step1-fonts-phone.png` (390×844, text `BAKERY`): three visibly
    different samples, extrusion visible, no overflow.
  - Vitest: font-card sample text equals `project.text` when non-empty, `OPEN` +
    `sample-example` class when empty.
  - Playwright: tapping the Heavy Poster card sets `fontId='archivo-black'` and the stage
    canvas changes (screenshot diff on the stage region) after `building` clears.

### 1.2 Depth stepper — see the depth, feel the glow link

- **Preview type:** A (Step 1 stage) + B (glow-evenness strip under the stepper).
- **Draws from:** `project.depthMm` (`clampDepth`, 24–120mm), stage meshes rebuilt by the
  pipeline at the new depth (exact geometry), `currentLed.diffusion`
  (`{ dMm, pMm, ratio, verdict }` from `led/layout.ts`) for the glow link.
- **Interaction (build exactly this):**
  1. The existing −/+ stepper stays. While the user changes depth, the stage view preset
     switches to `side` (§0.2) so the channel depth change is actually visible; a chip
     under the stage, "Back to the front view", restores `three-quarter`. Switching is a
     camera jump under reduced-motion, a 350ms tween otherwise.
  2. Under the stepper value, one line, live: `Depth {depthMm} mm · room for the light
     to spread {Math.round(dMm)} mm` and the verdict word from `diffusion.verdict`
     (`even` → "Even glow", `scallop` → "Slight ripple likely", `dots` → "Dots will
     show") — same wording as Step 3's verdict copy.
  3. **Glow-evenness strip (Type B):** a 100% × 14px rounded SVG strip directly under
     that line: a warm gradient bar; over it, dots at the LED pitch scaled to the strip
     width, whose blur/opacity encodes the verdict — `even`: no visible dots (uniform
     wash); `scallop`: soft blurred dots at 35% opacity; `dots`: hard dots at 85%
     opacity. This is the Step 1 → Step 3 link: the strip is captioned
     `Preview — glow prediction, checked properly in Step 3`.
- **Option differences:** depth 24mm = shallow letter in profile, strip shows dots;
  120mm = deep channel in profile, strip washes even (for the default strip product).
  The numbers move with the *actual* selected LED product, because `diffusion` does.
- **Mobile perf:** profile view is a camera move; the strip is a static SVG re-rendered
  on signal change. When `lightingMode === 'none'`, the strip and glow line are hidden
  (no light to spread) and the side-view switch still applies.
- **Acceptance:**
  - Screenshots `wave8-step1-depth24-phone.png` / `wave8-step1-depth120-phone.png`:
    profile view, visibly different channel depth, strip dots hard vs washed.
  - Vitest: `nightGlow`/strip mapping — verdict→dot-opacity table (`even 0`,
    `scallop 0.35`, `dots 0.85`).
  - Playwright: tapping + on the depth stepper sets `stageView='side'` and the caption
    contains the new depth in mm.

### 1.3 Text length / empty states

- **Empty / whitespace-only text:** stage shows no sign and the existing status line
  (`TYPE YOUR WORDS TO BUILD` — Wave 7 restyle may reword; keep one clear prompt);
  font cards show the §1.1 example state; DimensionPlate keeps its existing fallback.
  Nothing in Step 1 may show a stale sign from previous text.
- **Long text (up to the 24-char input cap):** stage auto-frames (existing Box3 math);
  font samples shrink per §1.1 rule 2; the DimensionPlate already scales. No truncation
  of the user's text anywhere except inside font-card samples (ellipsis after the
  sizing rule bottoms out at 20px).
- **Build error** (`buildError` signal): the existing heads-up stays; the stage keeps
  showing the last good sign *dimmed* with the overlay chip "Couldn't build those words
  — try different letters" (do not blank the stage; a vanished sign reads as a crash).
- **Acceptance:** screenshots `wave8-step1-empty-phone.png`,
  `wave8-step1-long-phone.png` (24 chars); Playwright: clearing the input leaves zero
  non-dimmed sign meshes in the debug hook and the prompt is visible.

---

## 2. Step 2 — Size & printer (`ui/step-size.tsx`)

Step 2's stage (Wave 7) shows the split sign with cut planes and the bed plan behind a
toggle. Wave 8 adds the *context* views and per-card previews. The step's stage gets a
context chip row (≥48px chips, single-select): **Just the sign · On a wall · On the bed ·
The back** — these set `stageView`/context: `three-quarter`, `wall`, `bed`, `back`.

### 2.1 Size cards — true-scale wall context

- **Preview type:** A, `wall` context.
- **Draws from:** `currentLayout` (`widthMm`, `heightMm` — real), `currentDisplay`
  meshes. Reference dimensions are fixed constants, stated on the caption:
  **door 826 wide × 2,040 high mm** (standard 2'8" × 6'8" interior door),
  **person 1,700 mm tall, ~460 mm shoulder width**, sign centre mounted **1,500 mm**
  above the floor.
- **Scene (build exactly this):** a wall plane (matte, warm off-white) spanning the
  framed view; a floor strip along the bottom; the sign mounted with its vertical
  centre at 1,500mm; to the left, a flat door slab outline (rounded-top? no — plain
  rectangle with a handle dot) standing on the floor; to the right, a person silhouette
  (simple rounded capsule body + circle head, flat mid-grey, no facial detail) standing
  on the floor. Door and person are flat `THREE.ShapeGeometry` shapes in the wall plane
  — generic shapes, true *heights*. Orbit is clamped in wall context
  (azimuth ±50°, polar 60–110°) so the user can't go behind the wall.
- **Selecting a size card** (Desk 100 / Wall 150 / Shopfront 250, or the stepper)
  switches the stage context to `wall` if it isn't already, and the sign rescales
  through the real pipeline. Caption (Exact chip does **not** apply):
  `Preview — for scale: door 2,040 mm, person 1,700 mm. Your sign is {W} × {H} mm.`
- **Option differences at a glance:** Desk (100mm letters; `OPEN` ≈ 430mm wide) = the
  sign is a quarter of the door's width, below its handle height in feel; Shopfront
  (250mm; `BAKERY` ≈ 1,650mm wide) = wider than the door, taller than the person's
  shoulders are wide — the comparison lands without reading a number.
- **Mobile perf:** two flat shapes + two planes; negligible. Wall context disables the
  cut-plane layer (Step 2's split view) to keep the frame readable.
- **Acceptance:**
  - Screenshots `wave8-step2-wall100-phone.png` / `wave8-step2-wall250-phone.png`
    (text `BAKERY`): at 250 the sign is visibly wider than the door; at 100 it is
    roughly a quarter of the door's width. The shot script asserts both from the real
    layout width (`layout.widthMm > 826` at 250; `< 826` at 100) — never by eye.
  - Vitest: `wallScene(layout)` returns `ratioToDoor = widthMm / 826` and the constants
    above.
  - Playwright: tapping Shopfront sets the caption text to the new real width in mm.

### 2.2 Printer cards — the bed, live

- **Preview type:** A, `bed` context (stage) + B (bed mini on each card).
- **Draws from:** `PRINTERS` / `resolvePrinter` / `usableBed` (`data/printers.ts`);
  the per-printer plans from the **existing** `badgeByPrinter` memo in `step-size.tsx`
  — Wave 8 extends that memo to keep the full `SplitPlan` per printer (today it keeps
  only `pieces.length`); `shelfPack` exported from `ui/bedplate.tsx`; `currentParts`
  for piece identity.
- **Stage scene (build exactly this):** a bed plate at the selected printer's
  **usable** size (`usableBed` = bed − 2×margin per axis; draw the full bed outline
  dashed and the usable area solid, margin band visible — the margin is the lesson).
  On it, **piece footprint slabs**: one flat slab per planner piece (piece `rect`
  width × height, 6mm tall, in the piece's stage colour, fit-test piece ★ in the
  legend), shelf-packed with the *same* `shelfPack` the BedPlate uses, so the 3D bed
  and the flat bed plan can never disagree. Loads beyond the first are paged with a
  ≥48px stepper: `Bed load 1 of 3 — {printer.name}` (chips/stepper above the stage).
  Slabs are footprints, honestly captioned: `Exact sizes — piece outlines at true
  scale. Tap a piece in Step 5 to see it in 3D.` (Chip class: Exact, because the
  footprints are real planner numbers.)
  Selecting a printer card switches the stage to `bed` context for that printer
  (previewing a printer is not selecting it — see Interaction).
- **Card mini (Type B):** each printer card gains a bed mini: an SVG rectangle with the
  bed's true aspect ratio (x:y), inside it a grid of dots = the real piece count on
  that printer (from the memo; cap drawn dots at 24, then label `+N`); the selected
  printer's mini is accent-filled. The existing pieces badge stays.
- **Interaction:** **hover doesn't exist — use tap-twice semantics:** tapping a printer
  card once selects it (existing behaviour) *and* shows its bed in the stage; there is
  no separate preview state to get stuck in. The bed-load stepper is the only new
  control. Orbit in bed context = top view with pan/zoom (azimuth locked).
- **Option differences at a glance:** A1 mini (174mm usable) under a 250mm `BAKERY` =
  many slabs, several loads; Kobra 3 Max (414mm usable) = everything on one load,
  stepper reads `Bed load 1 of 1`. The card minis make the same point before any tap:
  dot count per card.
- **Mobile perf:** slabs are boxes (12 tris each); ≤ ~90 pieces worst case is trivial.
  Per-printer plans are already computed by the existing memo — no new planner runs.
- **Acceptance:**
  - Screenshots `wave8-step2-bed-a1mini-phone.png` / `wave8-step2-bed-kobra-phone.png`
    (text `BAKERY`, 250mm): load stepper ≥2 vs 1.
  - Vitest: `bedLoads` bands match `shelfPack` output for a fixture plan; per-printer
    memo returns a plan for all 12 presets + custom.
  - Playwright: selecting A1 mini shows the usable-bed dims `174 × 174` in the caption.

### 2.3 Material chips — surface finish

- **Preview type:** A (stage material parameters) + B (finish strip on each material
  card in Step 4 / chip row in Step 2 — one implementation, both places).
- **Draws from:** `MATERIALS` (`data/materials.ts`). Wave 8 adds one field to the
  `Material` table — `finish: { label: string; roughness: number }` — with exactly:
  PLA `{ label: 'Satin', roughness: 0.55 }`, PETG `{ label: 'Glossy', roughness: 0.30 }`,
  ASA `{ label: 'Matte', roughness: 0.72 }`. These are *illustrative* render parameters
  (labelled Preview), while the material's real effects (wall quantisation, ASA's
  3.0mm base vs 2.4mm, environment blocks) already flow through the pipeline as exact
  geometry.
- **Stage behaviour:** shell/base/face `MeshStandardMaterial.roughness` =
  `finish.roughness` (face keeps a +0.05 offset, it's a diffuser), and the key
  directional light intensity scales `1 + (0.55 − roughness) × 0.6` so glossy actually
  glints when orbited. `finishFor()` (§0.6) is the single source.
- **Card mini (Type B):** under each material name, a "surface strip": a 56×36px SVG
  tile showing the letter `A` in the material's finish — PLA: soft even gradient;
  PETG: hard diagonal white highlight band at 30°; ASA: flat fill, no highlight — plus
  the finish label word (`Satin` / `Glossy` / `Matte`) next to the existing
  environment note.
- **Option differences:** orbit the sign: PETG throws a moving highlight, ASA stays
  flat, PLA in between. The mini makes it readable without orbiting.
- **Mobile perf:** material parameter writes only; no new geometry, no env-map (a
  PMREM RoomEnvironment was considered and **rejected** — cost on low-end phones,
  marginal gain over roughness + light).
- **Acceptance:**
  - Screenshot `wave8-step2-materials-phone.png` showing the three finish strips.
  - Vitest: `finishFor` covers every `MaterialId` and returns the table above.
  - Playwright: tapping ASA sets the stage shell material roughness to 0.72 (read via
    the debug hook).

### 2.4 Flush-mount toggle — what the back looks like

- **Preview type:** A, `back` view.
- **Draws from:** `project.flushMount`; `currentPlan.cuts[].connector` (planner's real
  choices — the connector matrix flips with flushMount, ENG §2.3); connector `KitPart`s
  (`role: 'connector'`) from `currentParts`, drawn at assembled positions in accent
  coral; `CONNECTORS` (`splitting/planner.ts`) for names.
- **Visibility classification (build exactly this table in `connectorVisibility`):**
  - `bridge` → **back** (plate glued across the seam on the back face — sticks out)
  - `dovetail` → **back** (keyway formed on the back face)
  - `tongue`, `plug` → **edge** (visible at the seam edge, nothing on the back face)
  - `flush-key`, `dowel`, `boss` → **hidden** (inside the seam / inner face — the back
    stays flat)
- **Interaction:** the existing toggle stays. Beside it, a ≥48px chip "See the back of
  the sign" switches the stage to `back`. When the toggle flips, the stage (if in back
  view) pulses the connector parts (opacity 1 → 0.4 → 1 over 600ms; instant under
  reduced-motion) and the caption updates: flush off → `{n} joins stick out from the
  back — the sign stands off the wall by their thickness`; flush on (all hidden) →
  `Nothing sticks out — every join is hidden, the sign sits flat`. If the sign fits
  whole (no cuts), the chip and caption are hidden — there are no joins to show.
- **Option differences:** non-flush = coral plates/keys visible across seams on the
  back; flush = a clean flat back. unmistakable at a glance.
- **Mobile perf:** connector parts are few and small; back view is a camera preset.
- **Acceptance:**
  - Screenshots `wave8-step2-back-proud-phone.png` / `wave8-step2-back-flush-phone.png`
    (oversize sign so cuts exist).
  - Vitest: `connectorVisibility` table above, incl. a mixed plan.
  - Playwright: flipping the toggle changes `currentPlan.planKey` (existing behaviour)
    and the caption text.

---

## 3. Step 3 — Light

**Out of Wave 8 scope** — Wave 7 owns the glow-mode cards, LED-product cards, the
inside-the-letter stage, quality chips and Day/Night there. Wave 8 touches Step 3 only
through §1.2 (the depth→glow link *from Step 1*) and §5.1 (the night toggle in Step 5,
which reuses Step 3's honesty wording for glow predictions). If Wave 7 slips, Wave 8
phases (§9) still stand — nothing here depends on Step 3 internals beyond
`currentLed.diffusion`, which already exists.

---

## 4. Step 4 — Place & power (`ui/step-place.tsx`)

Wave 7 replaces FIG. 4 / FIG. 5 with back-of-sign and weather 3D stages. Wave 8 makes
Step 4's *selections* drive those stages: environment = context scenes, PSU cards =
camera + highlight, cable-exit chips = glyph highlight.

### 4.1 Environment cards — context scenes around your sign

- **Preview type:** A (stage context, sets `stageContext`) + C (rain overlay, exposed /
  sheltered only) + B (scene mini on each card).
- **Draws from:** `project.environment`; the sign meshes are **unchanged by the scene**
  — but note the pipeline's real response to environment (drains, gland, gasket, wall
  floor via `currentWeather` / kernel) is already *in* the meshes; the scene is the
  storytelling layer around exact geometry. Light rig values below are render-only.
- **Scenes (build exactly this):**
  - **Indoors:** wall context (§2.1 wall, no door/person) in warm light — hemisphere
    ground colour warm (`0xffe8c8` tint), no overlay. Caption: `Preview — a dry room.
    Your sign needs no weather kit indoors.`
  - **Sheltered outdoors:** the wall gains a **porch roof** slab above the sign
    (extends 600mm out from the wall, at 2,600mm height) and cooler light; the Type C
    rain overlay draws streaks **only in the left/right 18% frame gutters** — the sign
    stays dry, which is the entire point of "sheltered". Caption: `Preview — under a
    porch. Rain mostly kept off; your sign still gets drains and a gland.`
  - **Open weather:** no roof; background shifts to a blue-grey storm gradient (stage
    container CSS class), key light cooler and harder (sun glare from top-right),
    rain overlay across the **full** frame, and the wall plane darkens (wet look —
    wall material colour × 0.8). Caption: `Preview — full sun and rain. The weather
    kit in your sign is real geometry; the rain is just a picture.` (This caption is
    mandatory — it is the honesty line for the whole section.)
  - Rain overlay implementation: one `<canvas>` over the stage, ~60 streaks, each a
    10–16px line falling at ~1,200px/s with slight wind slant (−4°; sheltered gutters
    −10° blowing in at the edges), recycled; 30fps cap via rAF timestamp gate; pauses
    when offscreen/hidden; reduced-motion → draw one static frame, streaks at 40%
    opacity, no loop. Overlay is `pointer-events: none` — orbit still works through it.
- **Card minis (Type B):** each environment card gains a 100%×54px SVG scene strip:
  indoor = house interior (wall + lamp dot), sheltered = house + roof line + rain
  dashes outside the roof, exposed = cloud + sun + rain dashes everywhere. Static,
  three fixed drawings (they depict *places*, not the user's sign — no honesty chip
  needed, no data).
- **Interaction:** tapping a card selects the environment (existing behaviour,
  including the forced PLA→ASA switch and its note) and sets the stage context with a
  300ms overlay crossfade (instant under reduced-motion). Orbit stays live under the
  overlay. A "weather kit" pulse: when switching to an outdoor env, the stage briefly
  highlights (1s) the gland/drain markers from the Wave 7 weather layer, if present.
- **Option differences:** warm dry room vs roof-with-dry-sign vs full-frame rain — the
  three scenes cannot be confused, and the sign in the middle never changes shape
  except by the pipeline's real weather geometry.
- **Mobile perf:** overlay canvas is 2D, ≤60 lines; scene adds ≤2 planes. The overlay
  canvas resizes with the stage (ResizeObserver, shared with the stage's).
- **Acceptance:**
  - Screenshots `wave8-step4-env-indoor-phone.png`, `…-sheltered-…`, `…-exposed-…`
    (exposed shot must show rain streaks over the sign; sheltered must show a dry sign
    with rain only at the edges).
  - Vitest: `contextScene(env)` mapping (roof on/off, rain zone, light values) for all
    three environments.
  - Playwright with `reducedMotion: 'reduce'`: overlay canvas carries
    `data-anim="static"`; with no preference, `data-anim="live"` outdoors and the
    overlay is absent indoors.

### 4.2 PSU location cards — the back view shows where it goes

- **Preview type:** A, `back` view on the Wave 7 wiring stage + B (PSU mini per card).
- **Draws from:** `currentPower` (`led/power.ts`): `psuPos` (sign space, per location),
  `psuHost` (`{ hostGlyphIndex, hostChar, fits, shadowPct }`), `branches[]`
  (`feedMm`, `fuseA`, `gauge`), `totalWireMm`; PSU box size = `currentLed.psu.dims`
  (real stocked brick dims). Wire runs = psuPos → each glyph's `wireHole`
  (`currentLed.glyphs[].wireHole`) — the same data Wave 7's wiring stage draws.
- **Behaviour per option (build exactly this):**
  - **Inside the biggest letter:** camera frames the host glyph
    (`psuHost.hostGlyphIndex`); that glyph's face goes translucent (0.35) and the PSU
    brick (real dims) sits inside at the host's wire-hole position — where `planPower`
    puts it. Caption: fits → `It fits inside letter {hostChar}`; shadow > 25% →
    `…but it would shade about {shadowPct}% of that letter's glow`; doesn't fit →
    brick shown in coral outline beside the letter with `The {watts} W brick is
    {dims} — it doesn't fit inside letter {hostChar}` (never draw it inside when
    `fits` is false).
  - **Behind the sign:** camera = full-sign back view; brick at `psuPos` (below-centre
    behind the sign), wire cylinders fan out to every letter (Wave 7 layer, all
    branches at full opacity).
  - **Remote (indoors, away):** brick at `psuPos` (off-sign, lower-left in sign space);
    the stage floor gains a rounded "Indoors" platform slab under the brick, labelled
    in the legend; one long cable cylinder runs from the brick to the sign's cable-exit
    glyph, then the branch wires as usual. Caption includes the real run:
    `Only the low-voltage cable runs out — about {(totalWireMm/1000).toFixed(1)} m of
    wire in the whole plan`.
  - Selecting a card sets `stageFocus = { kind: 'psu' }` and the view/camera above;
    the outdoor block on "inside" (existing `disabled` logic) also disables its mini.
- **Card mini (Type B):** `<PsuMini location>` — a static SVG from real data at render
  time: the sign's outline path (`ringsToSvgPath(layout.rings, …)`, as `WiringPlate`
  uses today) in back-view grey, a brick rectangle at the normalised `psuPos`, and
  straight lines brick→each wire hole. One drawing function, three data-driven
  results — the mini *is* the wiring diagram, shrunk. (This replaces nothing: FIG. 5
  is already Wave 7's to remove; the mini keeps its information on the card.)
- **Option differences:** brick inside a letter vs tucked below the sign vs off on its
  own platform with a long cable — position is the whole story and it reads instantly.
- **Mobile perf:** camera moves + ≤ (glyphs + 2) extra objects; minis are one SVG path
  each.
- **Acceptance:**
  - Screenshots `wave8-step4-psu-inside-phone.png`, `…-behind-…`, `…-remote-…`.
  - Vitest: `psuSceneFocus(location, power)` → inside: target = host glyph centre;
    remote: target x < layout minX; behind: target = sign centre.
  - Playwright: tapping the Remote card moves the debug-hook camera target to
    `psuPos.x` within 1mm.

### 4.3 Cable-exit letter chips — see the exit on the sign

- **Preview type:** A, `back` view highlight (`stageFocus = { kind: 'glyph' }`).
- **Draws from:** `project.cableExit.letterIndex`; the **real** exit point =
  `currentLed.glyphs[i].wireHole` (the LED engine's computed hole — not
  `cableExit.u/v`, which are stored intent; the stage always marks the computed
  hole); outdoors, `currentWeather.glandGlyphIndex` (which `resolveWeather` sets to
  the cable-exit letter) and the gland marker from Wave 7's weather layer.
- **Interaction:** tapping a letter chip (existing) also: switches the stage to `back`
  view if it isn't there, sets the glyph focus (that glyph at full opacity + accent
  ring marker at its wire hole; all other glyphs at 0.35), and drops a cable cylinder
  from the wire hole straight down past the sign's bottom edge (the drip-loop side is
  build-card territory — the stage shows the exit, not the loop). A caption under the
  stage: indoors → `The cable leaves through letter {char}`; outdoors → `…through the
  M12 gland on letter {char} — it enters from below, so rain can't follow it in`.
  **No-hole case:** if `wireHole` is null for the chosen glyph, the marker goes at the
  glyph's bottom-centre, in coral, with caption `No room for a cable hole in letter
  {char} — pick another letter` (this is the EL-06 situation; if the assessment
  carries that verdict, its fix flow is unchanged).
- **Option differences:** the ring + cable visibly jump letter to letter; outdoors the
  orange gland marker moves with it.
- **Mobile perf:** one ring mesh + one cylinder; focus is material writes.
- **Acceptance:**
  - Screenshot `wave8-step4-exit-lastletter-phone.png` (text `CAFE`, exit on `E`).
  - Playwright: tapping chip `E` sets `stageFocus.glyphIndex` to the last glyph and
    the debug-hook camera view is `back`.
  - Vitest: exit marker position equals `wireHole` when present, bottom-centre
    fallback when null (fixture glyphs).

---

## 5. Step 5 — Look (`ui/step-look.tsx`)

Wave 7 gives Step 5 its own inline stage with an in-place faces-lift toggle. Wave 8
builds the two selections on top of it: colours get a night mode, and the inspection
list gets wired to the stage. Step 5's stage draws `currentParts` (§0.3).

### 5.1 Colour swatches — finishes and "Lit at night"

- **Preview type:** A (stage, day + night modes).
- **Draws from:** `project.colors` (`face`, `shell`, `base` — already live in
  `Viewport3D.applyDisplay`); finish table from §2.3 (`finishFor(project.material)`);
  night glow plan from `nightGlow(lightingMode, colors, currentLed.diffusion)`.
- **Day behaviour (spec the delta from today):** swatch taps already recolour the
  sign; Wave 8 adds the §2.3 finish (roughness per material) to the Step 5 stage
  materials, so "blue shell in PETG" and "blue shell in ASA" don't look identical.
  The stale copy `Live — the 3D sign in Step 1 wears these` is replaced: Step 5 has
  its own stage now — copy becomes `Live — watch the sign above as you tap`.
- **Night behaviour ("Lit at night" toggle, ≥48px chip next to Day):** sets
  `stageNight`. `nightGlow` returns, per lighting mode:
  - `front` / `front-sides`: face material emissive = face colour, intensity 0.85;
    shell emissive 0 (front) or 0.25 × shell colour (front-sides).
  - `sides`: shell emissive 0.7 × shell colour; face emissive 0.
  - `halo`: face/shell emissive ~0.03; a warm PointLight behind the sign (at sign
    centre, z = −40mm) + the §2.1-style wall plane behind the sign catching a light
    pool — the only mode that adds a light and a plane.
  - `neon`: face emissive 0.5 × `#FF6B57` labelled as an approximation (the tube
    itself is Step 3's preview).
  - `none`: toggle disabled, caption `No lights in this sign — nothing to light up`.
  - **Hot-spot honesty layer:** in night mode the face also gets a generated
    `CanvasTexture` (≤512×512, regenerated only when `currentLed` changes): radial
    spots at the real LED pitch (`diffusion.pMm`) with strength from
    `diffusion.verdict` (even → uniform, no spots; scallop → soft spots 0.35;
    dots → hard spots 0.85 — same table as §1.2). Caption (mandatory, Preview chip):
    `Preview — glow predicted from the LED spacing rule ({verdict wording as Step 3}).
    The real strip will vary a little.`
- **Interaction:** Day/Night chips toggle; swatches recolour in both modes (emissive
  follows the face colour live); orbit unchanged; faces-lift toggle (Wave 7) composes
  with night (lifted translucent face + emissive is allowed and looks great).
- **Option differences:** the six face swatches × six shell swatches read instantly in
  day; at night, warm-white face glows warm, blue face glows blue, dark `#21303E`
  face barely glows (emissive of a dark colour is dim — physically suggestive and a
  genuinely useful warning, captioned when face is the darkest swatch: `Dark faces
  glow dim — that's real, not a bug`).
- **Mobile perf:** one canvas texture; halo adds one light + one plane; emissive is a
  material write. No per-frame cost beyond the existing loop.
- **Acceptance:**
  - Screenshots `wave8-step5-day-phone.png` / `wave8-step5-night-phone.png` (default
    BAKERY, blue shell, cream face): night shot's stage background is dark and the
    faces visibly glow.
  - Vitest: `nightGlow` mapping for all six modes incl. `none` → disabled, and the
    verdict→spot-strength table.
  - Playwright: toggling Night changes the debug-hook-reported face emissive
    intensity from 0 to 0.85 (front mode) and the stage container gains the night
    class.

### 5.2 Guided inspection — tap a piece, see it

- **Preview type:** A (`stageFocus = { kind: 'piece' }`).
- **Draws from:** `currentParts` (`KitPart`: `pieceNumber`, `role`, `id`, `mesh`,
  `glyphMin`, `sizeMm`); `currentAssessment.print.parts` (`PartPrintReport` by
  `partId`: `bedFace.areaMm2`, `resolution`, `fitsBed`) — the same join `step-look.tsx`
  already builds (`reportById`).
- **Interaction (build exactly this):**
  1. Each piece row in the inspection list becomes a real `<button>` (full row,
     ≥48px, `aria-pressed`) — today they are `<li>`s. Tap → focus that piece: its
     parts (all roles with that `pieceNumber`) at full opacity in their colours;
     every other part at 0.15 opacity; camera frames the piece's bbox
     (from its parts' `sizeMm` + `glyphMin`). Tap again, or the "Show everything"
     chip above the stage, → focus clears.
  2. Pieces with a problem (`resolution` is `blocked`/`resplit`, or `!fitsBed` — the
     exact predicate already in `pieceLine`) carry a coral emissive tint in the stage
     **even when unfocused**, so the stage and the list agree about what's wrong.
  3. One extra row at the end, **"Joints & connectors"**, focuses all
     `role: 'connector'` parts together (`stageFocus = { kind: 'connectors' }`); the
     row is hidden when there are no connector parts (sign fits whole).
  4. The focused piece's caption under the stage reuses the row's own data:
     `Piece {n} · {char} — {roles} · sits on {bedArea} mm² of bed{ · needs a fix
     below | · ✓ ready}`.
- **Option differences:** each piece isolates in place — because parts render in
  assembled positions, the user sees *which part of which letter* a row means, which
  is the entire comprehension problem with a 23-part list.
- **Mobile perf:** opacity writes + one camera move per tap; no rebuilds (§0.2
  contract, tested in §8).
- **Acceptance:**
  - Screenshot `wave8-step5-piece1-phone.png`: piece 1 isolated, rest ghosted,
    caption matches row 1.
  - Vitest: `focusParts(parts, n)` returns exactly the ids with `pieceNumber === n`;
    connectors focus returns only `role: 'connector'`.
  - Playwright: tapping row 2 sets the debug hook `focusKind='piece'` and
    `building.value` never became true during the tap (hook polls during the
    interaction).

---

## 6. Step 6 — Print & build (`ui/step-print.tsx`)

Step 6 today is lists and download buttons. Wave 8 gives it the payoff stage: the sign
assembling itself, and a buy list that points at the sign. The stage (Wave 7 or 8A)
draws `currentParts` in assembled positions; when the gate blocks the kit
(`currentPermit === null`), the stage still renders (the parts exist — only the
*download* is locked) and the step-through is available, captioned with the blocking
reason. Downloads and the gate are untouched by this wave.

### 6.1 "Watch it come together" — build-order step-through

- **Preview type:** D (timeline) on A.
- **Draws from:** `currentParts` sorted by `printOrder` (the same
  `[...parts].sort((a, b) => a.printOrder - b.printOrder)` Step 6 already uses;
  `printOrder` is assigned in `assemblePartSet` — fit-test piece first, then
  base → shell → connector → face → gasket by piece). `totalGrams(parts)` for the
  closing caption.
- **What it shows (build exactly this):** parts appear **in print order, in their
  finished assembled places** — the pile becomes the sign in the order you'll print
  it. Caption (mandatory, honest): `Parts appear in print order, in their finished
  places — piece 1 is your fit test.` The newest part animates in: drops from
  +18mm Z and fades 0→1 over 300ms (instant under reduced-motion). All earlier parts
  solid; later parts invisible (not ghosted — the build-up is the story).
- **Controls (all ≥48px):** Play/Pause button (round, 52px); a native range slider
  (`min 0, max N, step 1`) in a ≥48px hit area; a label line
  `Part {k} of {N} — {KitPart.name}` for the newest visible part (or `Ready to
  print — {N} parts, about {totalGrams} g` at k = N). Scrubbing pauses playback and
  sets `assemblyT = k / N`. Playback speed: one part per 450ms, total capped at 12s
  (interval = min(450, 12000 / N) ms). At the end, playback stops (no loop). Tapping
  a row in the existing print-order list below sets the slider to that part's
  `printOrder` (rows become buttons, as in §5.2).
- **Interaction with the stage:** orbiting while playing is allowed and doesn't
  disturb the timeline; changing any project setting that rebuilds parts resets
  `assemblyT` to 1 (fully assembled — never leave the user staring at a half sign
  after an edit) and pauses.
- **Option differences:** n/a (one timeline per design) — but the *content* differs
  per design: split signs show connectors arriving between shells and faces;
  whole-fit signs assemble in a handful of parts; outdoor signs end with gasket
  cords (role rank last) — the weather kit visibly lands last.
- **Mobile perf:** visibility toggles + one transform animation on one mesh at a
  time; rAF only while playing (§0.1 Type D). Part meshes already exist for the kit
  — no new geometry.
- **Acceptance:**
  - Screenshots `wave8-step6-build-first-phone.png` (k=1), `…-build-half-…`
    (k≈N/2), `…-build-full-…` (k=N).
  - Vitest: `timelineVisibility(parts, t)` — t=0 → ∅; t=1 → all; t=k/N → exactly
    printOrders 1..k.
  - Playwright: press Play, wait 1s, debug-hook `visiblePartCount` increased;
    drag slider to max → all parts visible and the label reads `Part N of N`.

### 6.2 Buy list — tap an item, see where it goes

- **Preview type:** A focus (`stageFocus = { kind: 'parts' | 'psu' | 'glyph' }` per
  mapping) + a focus-chip strip.
- **Draws from:** `currentPermit.power.partsList` (`BuyItem { label, qty, note }` —
  the rows Step 6 already renders), plus the extra rows Step 6 builds inline (gland,
  sealant, M3 inserts), `currentLed` (strip), `currentWeather`
  (`glandGlyphIndex`, `drainsPerGlyph`), `currentPlan.cuts`, `currentParts`
  (roles/connectors), Wave 7's wiring layer (PSU box, wire cylinders).
- **Two entry points (build both):**
  1. **Focus chips** above the stage — a chip row, always available when lit:
     `Power supply · LED strip · Cable gland · Gasket · Fuses & wire · Seams ·
     Joints` — each chip appears only when its anchor exists (table below), sets the
     focus, and switches the stage to the view named in the table.
  2. **Tappable buy rows:** rows whose label matches a mapping become buttons
     (≥48px) doing exactly what the corresponding chip does. Rows with no stage
     anchor (e.g. Wago connectors) stay plain text — no fake targets.
- **Anchor mapping (build exactly this table in `buyItemAnchor`):**
  | Key | Source of truth | Stage focus | View |
  |---|---|---|---|
  | PSU | `power.psuPos`, `led.psu.dims` | PSU box full opacity + pulse; wires 0.25 | back |
  | LED strip | `led.glyphs[].pathPoints` (all glyphs; points already stride-capped ≤3,000/glyph in `layoutLeds`) | faces lifted; LED point layer (small emissive spheres, warm) at every path point, z = base + product height (same constants as Step 3's stage) | three-quarter |
  | Cable gland | `weather.glandGlyphIndex` + that glyph's `wireHole`; base part with `hasGlandBoss` | gland glyph focus + orange gland marker; anchor is **null indoors** (`glandGlyphIndex === null`) → chip hidden, row not tappable | back |
  | Gasket | `currentParts` where `role === 'gasket'` | those parts in TPU amber, rest 0.15; none exist indoors → chip hidden | three-quarter |
  | Fuses & wire | `power.branches` + Wave 7 wire layer | wire cylinders full, fuse dots (small spheres at branch line midpoints, labelled by the legend `Fuse {fuseA} A` for the focused branch — one branch highlighted per tap cycles? No: all wires lit, PSU dimmed; legend lists the fuse sizes from `partsList`) | back |
  | Seams (sealant row) | `currentPlan.cuts` | Wave 7 cut-plane layer on, amber, rest 0.4 | three-quarter |
  | Joints (M3 inserts row) | `currentParts` where `role === 'connector' && connector === 'boss'` | those parts coral, rest 0.15; row absent when no boss seams (existing conditional) | back |
- **One honest addition:** the strip is missing from today's on-screen buy list (it
  exists in the kit's START-HERE via the exporter). Wave 8 adds **one row** to the
  on-screen list, sourced from the permit: `LED strip — {product.name}` /
  qty `{(currentLed.fittedLengthMm / 1000).toFixed(2)} m` / note `Cut every
  {product.cutEveryMm} mm — fitted inside your letters in Step 3`. The exporter's
  ZIP list is **not** changed in this wave (flagged as a follow-up consistency item
  in the wave notes, not silently diverged: the on-screen row says the same numbers
  the ZIP already uses).
- **Interaction:** tapping a chip/row focuses; tapping it again (or "Show everything")
  clears. Focus survives step navigation away and back only within Step 6 (local
  state is fine — `stageFocus` is reset to `none` on step change by the wizard).
- **Mobile perf:** the LED point layer is the only heavy addition — cap total
  instanced points at 6,000 (stride ×2 if needed), one `InstancedMesh`, created once
  per `currentLed` change.
- **Acceptance:**
  - Screenshots `wave8-step6-focus-strip-phone.png` (faces lifted, strip points lit
    through the whole word), `wave8-step6-focus-gland-phone.png` (outdoor project).
  - Vitest: `buyItemAnchor` — gland → null indoors, glyph index outdoors; gasket →
    only `role:'gasket'` ids; boss → only boss connectors.
  - Playwright: tapping the Power supply chip sets `focusKind='psu'`; the Gasket
    chip is absent for an indoor project and present after switching Step 4 to
    exposed (fresh page flow).

---

## 7. Landing (`ui/landing.tsx`)

The Landing keeps its no-WebGL rule (§0.5.1). Its previews are Type B and — except
the hero — lazily rendered when scrolled into view (`IntersectionObserver`, render
once, disconnect).

### 7.1 Type-your-words hero — day/night

- **Preview type:** B (existing CSS glow hero + DimensionPlate below).
- **Draws from:** `project.text`, `fontDef(p.fontId)` (existing). The hero already
  re-renders the user's words in the real font with a CSS glow.
- **Wave 8 delta (build exactly this):** a Day/Night chip pair (≥48px) on the hero
  plaque. Night: plaque background goes deep navy, the glow-word's layered
  `text-shadow` glow intensifies (spread ×2, warm), the sub-line dims. Day: today's
  look. Pure CSS classes on the plaque; state is local `useState`, default Day.
  Caption under the chips: `Preview — the real glow depends on your strip and
  depth; Step 3 shows the prediction for your letters.` The sample chips
  (OPEN / CAFE / BAKERY / PIZZA) and the deep-link `?words=` behaviour are unchanged.
- **Acceptance:** screenshot `wave8-landing-night-phone.png`; Playwright: Night chip
  toggles the plaque's `night` class and no canvas element exists on the landing
  (WebGL rule).

### 7.2 Sample signs gallery — "See what's possible"

- **Preview type:** B minis in a horizontal scroll-snap row.
- **Draws from:** the real text pipeline, used directly (no kernel, no WebGL):
  `loadFont(fontId)` + `layoutText(font, word, 100)` from `text-layout/` — the same
  functions the derived pipeline uses — then `ringsToSvgPath(layout.rings,
  layout.heightMm)` (already used by DimensionPlate and WiringPlate) for the mini's
  SVG path. Layouts computed once per mini, on first visibility.
- **The four minis (build exactly these):**
  | Word | Font | Style treatment | Caption (real numbers from its layout) |
  |---|---|---|---|
  | `OPEN` | anton | Front glow — warm glow filter behind the path | `{glyphCount} letters · {widthMm} mm wide at 150 mm tall` |
  | `CAFE` | poppins-bold | Halo — glow behind a dark face | same format |
  | `BAKERY` | archivo-black | Night — dark plaque, cream lit face | same format |
  | `PIZZA` | anton | Colour — coral face, teal shell edge (SVG stroke) | same format |
  Widths in captions are computed from each mini's own layout scaled to 150mm
  (`widthMm × 1.5` from the 100mm layout) — never hand-typed numbers.
- **Interaction:** each mini is a ≥48px-tall (in practice ~120px) button. Tap →
  `updateProject({ text: word, fontId })` and `startWizard()` — one tap from "I like
  that" to editing that sign in Step 1. The treatments are style illustrations
  (glow/halo/night are Step 3's real modes, rendered here as SVG filters); the
  gallery card's header carries the Preview caption once: `Previews — tap one to
  make it yours; the glow is drawn properly in Step 3.`
- **Mobile perf:** four ≤7-glyph layouts, pure JS, after first scroll into view;
  SVG filters (`feGaussianBlur`) on static paths are composited once. No frames.
- **Acceptance:**
  - Screenshot `wave8-landing-gallery-phone.png`: four visibly different minis with
    numeric captions.
  - Vitest: gallery caption width for `BAKERY` equals `layoutText` width × 1.5
    (rounded) for the archivo-black font fixture.
  - Playwright: tapping the BAKERY mini lands in the wizard at Step 1 with the
    input value `BAKERY` and `fontId='archivo-black'`.

---

## 8. Global acceptance matrix (every Wave 8 phase)

| Check | Bar |
|---|---|
| Unit tests | All existing tests pass (103 at Wave 6 baseline + Wave 7's additions) **plus** the new per-section vitests named above |
| Playwright | Zero page errors at 390×844 and 820×1180 across landing + all 6 steps, incl. one reduced-motion pass (`reducedMotion: 'reduce'`) covering §4.1 rain and §6.1 autoplay |
| Touch audit | Every new interactive element ≥48px (extend the Phase 9 audit script's coverage to the new controls) |
| Bundle | Initial load ≤125 kB gzip; report the number in the wave notes |
| Offline | `npm run test:offline` passes; gallery + minis render with network off (fonts are precached) |
| Focus contract | §0.2: a Playwright test taps a Step 5 piece row and a Step 6 chip and asserts `building` never flipped and no kernel rebuild occurred |
| Screenshots | Every screenshot named in §§1–7 lands in `~/workspace/opensign3d-v2/shots/` |
| Honesty | Every Preview-class surface carries its caption (§0.4); no preview invents a number — grep the diff for hard-coded mm/W/A values in new UI code: only the §2.1 reference constants (826 / 2,040 / 1,700 / 1,500) and the §2.3 finish table are allowed |

## 9. Build order — 3 waves, each independently shippable

**Wave 8A — "The payoff stage" (highest delight per effort; no new scene geometry).**
§0 plumbing (`state/preview.ts`, focus/view contract on the Wave 7 stage, debug-hook
extension, reduced-motion flag) → §6.1 step-through → §5.2 piece highlight →
§5.1 night toggle + finishes on the Step 5 stage. All four ride meshes that already
exist; the only new render code is materials, visibility and one canvas texture.
Ships with: §§5–6 screenshots + tests.

**Wave 8B — "Context is king" (Step 2 scenes).**
§2.1 wall scale scene → §2.2 bed footprints + printer minis (export `shelfPack`,
extend the per-printer memo) → §2.4 flush back view → §2.3 material finishes +
finish strips (the finish table also retro-fits 8A's Step 5 stage) → §1.2 depth
side-view + glow strip. Ships with: §2 screenshots + tests.

**Wave 8C — "Places, wires and the front door" (Step 4 + Step 1 cards + Landing).**
§4.1 environment scenes + rain overlay → §4.2 PSU focus + minis → §4.3 cable-exit
highlight → §6.2 buy-item anchors (needs 8A's focus contract; the strip point layer
is the only heavy piece) → §1.1 font-card minis + §1.3 states → §7 landing night
hero + gallery. Ships with: §§1, 4, 6.2, 7 screenshots + tests.

Each wave: local commits on `opensign3d-v2` only, tests + Playwright + touch audit +
offline green, STATE.md + journal updated. **Nothing pushes or deploys without
Mario's word in the OpenSign3D thread** — he reviews screenshots first, as with
Wave 7.

## 10. Explicitly NOT in Wave 8

- No recorded/looping **video** files: every "video-like" moment is live-rendered
  (step-through, rain, glow) — real data, no media assets, offline-safe. (Mario said
  "3D or video"; live animation *is* the video, and it can never show someone else's
  sign.)
- No AR / camera placement, no photo upload of the user's wall (a v2.x idea; needs
  its own privacy + perspective spec).
- No new LED products, printers, materials or fonts — Wave 8 previews the existing
  catalog only (plus the two static data additions named in-spec: `FontDef.blurb`,
  `Material.finish`).
- No changes to the checks gate, exporters, or the kit ZIP contents (§6.2's strip
  row is on-screen only, flagged there).
- Step 3 internals (Wave 7's territory).
