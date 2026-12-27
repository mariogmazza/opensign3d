# Wave 9 — "Present my sign" (app integration spec)

**Status:** spec for build. Prototype + evidence:
`prototypes/wave9-presentation/` (README has per-scene recipes,
palettes, lights, cameras) and `shots/wave9-*.png` (5 verified frames,
zero console errors). Mario's direction (2026-12-22): the final
presentation shows the sign in a semi-realistic 3D room/place built
around its context — a business sign in a small business front, a
room sign in a room — several options, day and night, beautiful and
stylish, so people can imagine it in real life.

## 1 · Where it lives

- **Present mode** is a full-screen overlay launched from:
  - **Step 6 (Print)** — primary: a "Present my sign" big button in
    the kit card area (this is the *final presentation*, after the
    design passes the gate; enabled even when export is blocked? —
    No: enabled whenever a sign display exists, blocked state not
    required, since presenting is also how users fall in love before
    fixing red checks; the button never implies the kit is ready).
  - **Step 5 (Look)** — secondary: "See it in a room" chip next to
    the inline 3D, same overlay.
- Exit: one ≥48px "← Back" chip, top-left; returns to the step and
  the exact scroll position. No wizard state changes while presenting
  (Present is read-only over the project; scene/mode/camera choices
  are session state in `src/state/ui.ts`, never in the project file).

## 2 · The stage

- Present reuses the Wave 7 **Scene3D shared canvas** (one WebGL
  context for the whole app — no second renderer) as a new stage
  kind: `present`. Three.js stays in the lazy chunk; Present code +
  scene builders live in a new lazy module
  `src/viewport/present-scenes.ts`, loaded on first launch.
- The sign in the scene is the user's **real sign**: built from
  `currentDisplay` (derived.ts) exactly as the README's "Swapping in
  the user's REAL sign" section specifies — real glyph meshes, real
  colours, true scale (mm → m), room scaled around the sign, honest
  refusal + plain-wall fallback when a very long word cannot fit a
  room. Lighting mode from `project.lightingMode` (front / halo /
  sides / front+sides / neon via Wave 7 pathPoints tube / none =
  daylight sign, glow controls hidden).
- Scene builders are ports of the prototype's four functions
  (bakery / living / bar / playroom), procedural canvas textures
  included — **no external assets, offline-safe**. Two variant
  re-skins ship in the same wave if time allows, else Wave 9.1:
  Retail storefront (bakery set, fascia band instead of awning) and
  Office (playroom set re-dressed). The picker shows variants greyed
  "soon" rather than omitting them if they slip.

## 3 · Scene picker

- A chip row (≥48px, horizontally scrollable) across the top of the
  overlay: one chip per scene, **auto-suggested scene first** with a
  "Picked for your words" badge. Suggestion logic = the README's
  context-matching table (keyword order: food → storefront; bar/pub/
  open-late → bar; retail keywords → retail storefront; home/family/
  names → living room; play/game/kids → playroom; office/studio →
  office), then the size/environment override (≥200 mm letters or
  outdoor → storefront family; ≤150 mm + indoor → room family), then
  the default rule. The matching function is a pure helper
  `suggestScene(text, letterHeightMm, environment)` in
  `present-scenes.ts` with unit tests covering every table row.
- Switching scenes keeps the current Day/Night state where the target
  scene has an equivalent (Day↔Lights up counts as the bright state).

## 4 · Camera presets + motion

Four preset chips under the scene row (≥48px), animating the camera
over ~0.8 s (ease, skipped under `prefers-reduced-motion`):

| Preset | Storefront scenes | Room scenes |
|---|---|---|
| **Front** | straight on, sign centred, sidewalk in frame | straight on, sign over furniture centred |
| **Three-quarter** | the prototype's default framing (≈25° off axis) | same |
| **From the street** | pulled back + lower (eye 1.6 m), whole frontage + street strip | — replaced by **From the door**: pulled back to the room's entrance corner |
| **Close-up** | sign fills the frame, glow detail, slight low angle | same, over the furniture |

- Free orbit (touch: 1-finger rotate, pinch zoom, 2-finger pan)
  always available; touching the canvas cancels any preset animation.
- **Auto-spin:** slow auto-rotate on open, stops permanently on
  first interaction (prototype behaviour). A small "Spin" toggle chip
  can restart it. Paused while a snapshot renders.
- Portrait framing rule from the prototype is mandatory: FOV 68 +
  1.3× pull-back under aspect 1 (apply per preset, not per scene).

## 5 · Day/Night

- One toggle chip (≥48px) cycling the scene's two states, labelled
  with the scene's own words: Day/Dusk (storefronts), Day/Night
  (rooms), Lights up/Night (bar). State cross-fades lights, sky,
  window/lamp emissives and the sign glow factor `k` (no geometry
  changes, no kernel rebuild — same rule as Wave 8 stage intents).
- Honest caption under the stage, one line, plain words, e.g.
  "Preview — how it should look at dusk. Your real sign, in a
  made-up shop." (the "Preview" caption class from Wave 8 §0 — the
  geometry is exact, the *place* is illustrative, and it says so).

## 6 · Save a photo

- "Save a photo" big button (≥56px) in the overlay's bottom bar.
- Behaviour: pause auto-spin → set pixel ratio 2 → render one frame
  → `canvas.toBlob('image/png')` in the same task (no
  `preserveDrawingBuffer`) → download
  `opensign3d-present-<scene>-<mode>.png` → restore pixel ratio.
- The photo contains **no app UI** (chips/cards are DOM, never in the
  canvas) — it is a clean picture of the sign in its place, sized to
  the current viewport × 2. Confirmation line after save:
  "Saved — it's in your downloads."

## 7 · Performance + safety rails

- Budgets from the prototype README: < 250 draw calls/scene, one
  1024px shadow light, DPR ≤ 2, procedural textures ≤ 512², no
  post-processing, only the active scene rendered. Present module is
  lazy; initial bundle stays ≤ 125 KB gzip class.
- `prefers-reduced-motion`: no auto-spin, no camera animation, no
  glow pulsing (there is none by design).
- Building state: if `currentDisplay` is null (kernel still working)
  the launch button shows "Building your sign…" and Present opens
  when the display lands; a build error shows the existing Step 1
  heads-up copy, never a blank room.
- No changes to checks, exporters, catalog, or the export permit.
  Present never enables a download the gate blocks — its only
  download is the PNG photo.

## 8 · Acceptance checks

1. Unit: `suggestScene` covers every context-table row + both
   override rules + defaults.
2. Playwright (390×844 + 820×1180): open Present from Step 6 and
   Step 5; switch all scenes; toggle both modes per scene; tap all
   4 camera presets; save a photo (assert a download fires and the
   PNG is > 50 KB and non-blank); zero page errors; `building` never
   flips from any Present interaction.
3. Screenshots: the 5 prototype frames re-taken in-app
   (`shots/wave9-app-*.png`) with a real project (BAKERY + HOME),
   visually compared — sign is the hero, framing matches the
   prototype's approved look.
4. Offline cold reload with Present visited once: scenes still open
   (all assets procedural/bundled).
5. Touch audit: every Present control ≥ 48px.
