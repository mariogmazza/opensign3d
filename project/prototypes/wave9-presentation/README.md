# Wave 9 prototype — "Present my sign"

Standalone Three.js prototype (one `index.html`, 28 KB, no build step, no
network assets) showing the finished sign presented in a built-out 3D
environment matched to its context. Open it through any static server
(module CORS blocks `file://`):

```bash
cd ~/workspace/opensign3d-v2
python3 -m http.server 4189
# → http://127.0.0.1:4189/prototypes/wave9-presentation/
# add ?still=1 to disable auto-rotate (used for screenshots)
```

Three.js loads from the app's installed package via import map
(`../../app/node_modules/three/...`, r0.170); the sign typeface is
`helvetiker_bold.typeface.json` from the same package. All textures are
procedural canvas textures (brick, plaster, wood planks, awning stripes,
concrete, rug) — the technique ports 1:1 to the offline app.

UI: scene chips across the top, one Day/Night (or Day/Dusk) toggle,
caption card naming the scene + sample word, orbit (touch) with
auto-rotate until first interaction. Portrait phones get a widened
lens (FOV 68 vs 42) plus a 1.3× camera pull-back so the whole set fits —
this framing rule is part of the design, not a prototype accident.

## The sign (shared recipe)

`makeSign(text, opts)` builds one `TextGeometry` per letter so letters
can take individual face colours (PLAY). Materials: face =
`MeshStandardMaterial` with warm emissive (the glow), sides = shell
colour. Two cheap tricks make it read as *lit*:

- an additive radial-gradient **sprite** behind the letters (halo), and
- one **PointLight** in front of the sign in the glow colour.

`signGlow(sign, k)` cross-fades both plus face emissive between day
(k≈0.2) and night (k≈1) — every scene's Day/Night is mostly this one
function plus ambient/sun changes. Sign point-light intensity uses a
gentle multiplier (0.12 + 0.85·k) × base: stronger blows out the wall
behind small signs (learned in screenshot review).

## Per-scene recipes

Units are metres-ish; wall at z=0, camera at +z. One directional "sun"
with 1024px soft shadows + hemisphere ambient per scene; ACES tone
mapping, exposure 1.05.

### 1 · Bakery storefront — "BAKERY" (Day / Dusk)
- **Props:** painted-brick wall (15 × 5.6, cream brick canvas texture),
  cornice strip, two shop windows (dark frames, warm emissive glass,
  interior counter silhouette + 3 hanging lamp balls each), panel door,
  red/cream **striped awning** (sloped box + valance), 7 string bulbs
  under the awning, 2 planters with blob foliage, concrete sidewalk,
  darker street strip.
- **Palette:** cream brick, awning red #B8452F, door green #3E6B5E,
  sign shell terracotta #A63D2A, face warm cream, glow #FFB45E.
- **Lights:** day — sky #BFE0EE, hemi 0.95, sun 2.4 warm from upper
  right. Dusk — sky #2E3A5C, hemi 0.30, sun 0.22 orange low from the
  left, window emissive 0.35→1.5, string bulbs 0.15→1.6, signGlow 1.
- **Camera:** (0.6, 2.6, 8.6) → target (−0.3, 2.4, 0); sign at y≈3.95
  above the awning, size 0.62, depth 0.16.

### 2 · Living room — "HOME" (Day / Night)
- **Props:** wood-plank floor, warm plaster walls (+ side wall), sofa
  (base/back/arms/2 cushions, sage #7A9B76) with a mustard cushion,
  patterned rug, coffee table + plant ball, floor lamp (pole + warm
  emissive shade + PointLight), 2 framed prints flanking the sign.
- **Palette:** warm whites, sage, walnut #6B4A2F, glow #FFC978.
- **Lights:** day — hemi 0.9, sun 2.2, lamp 3. Night — background
  #232A36, hemi 0.38, sun 0.15, lamp 13 (the room's real light source),
  shade emissive 1.1, signGlow 1.
- **Camera:** (0.4, 1.9, 6.4) → (0, 1.7, 0.4); sign small (0.42) over
  the sofa at y≈2.85 — true small-sign scale against furniture.

### 3 · Bar — neon night — "OPEN" (Lights up / Night)
- **Props:** near-black green plaster wall, dark wood floor, back-bar
  with 2 shelves × 11 bottles (6 glass colours, varied heights, neck
  cylinders), long counter with lighter wood top, 4 stools (red seats,
  chrome posts), 2 pendant lamps (cone shades, warm bulbs, PointLights).
- **Palette:** #1E2B26 wall, bottle glass jewel tones, neon coral
  glow #FF5A3C, face #FFD9CF, emissive 1.5 — the sign is the hero
  light; its PointLight (26 base) tints the whole back bar.
- **Lights:** "Lights up" — hemi 0.55, sun 0.7 (shadowless). Night —
  hemi 0.16, sun 0.05, background #0E1116, signGlow 1.15.
- **Camera:** (0.5, 2.0, 6.8) → (0, 1.9, 0.3); sign y≈2.9 over shelves.

### 4 · Kids / game room — "PLAY" (Day / Night)
- **Props:** mint plaster wall + butter side wall, light wood floor,
  desk (white top, steel legs) with monitor + keyboard, orange chair
  (seat/back/post), desk lamp (warm PointLight), 2 wall shelves with
  colourful book blocks, blue beanbag (squashed sphere), yellow ball.
- **Palette:** mint #CFE8D8, per-letter faces orange/blue/yellow/green,
  glow #FFD98A.
- **Lights:** day — hemi 0.95, sun 2.3. Night — background #1F2733,
  hemi 0.25, desk lamp 2→7, signGlow 1.
- **Camera:** (0.6, 2.0, 6.6) → (−0.2, 1.8, 0.4); sign (0.5) over the
  desk at y≈2.75.

## Context matching (for the real app)

Auto-suggest the first scene from the sign's own words + the Step 4
environment/size answers; the user can always switch. Keyword match is
case-insensitive on the whole sign text, first hit wins, in this order:

| Sign says / context | Suggested scene | Status |
|---|---|---|
| bakery, bread, pastry, cake, cafe, café, coffee, pizza, burger, food, kitchen, deli, donut, ice cream | **Bakery storefront** (food storefront) | ✅ built (re-skin awning/sign colours per trade) |
| bar, pub, tavern, beer, wine, cocktails, "open" (late-night context), club | **Bar — neon night** | ✅ built |
| shop, store, salon, barber, boutique, market, flowers, pharmacy | **Generic retail storefront** | ◐ variant of Bakery: same set, awning → flat fascia band, planters stay, window goods change |
| home, family names (e.g. "The Mazzas"), welcome, love, family, surname signs, small indoor signs | **Living room** | ✅ built |
| play, game, gaming, kids, child name + age signs, arcade, stream(er) | **Kids / game room** | ✅ built |
| office, studio, desk name plates, agency, design, photo | **Office** | ○ variant of Playroom set: desk stays, beanbag → couch, shelves → monitor wall, wall colour neutral grey-blue |
| anything else / no hit | Living room if indoor + small, else Bakery storefront | default rule |

Size also steers: letter height ≥ 200 mm or environment = outdoors →
prefer a storefront; ≤ 150 mm + indoors → prefer a room scene. The
picker always shows all scenes; the suggestion is just first + badged
"Picked for your words".

## Swapping in the user's REAL sign (app integration)

The prototype's `TextGeometry` letters are stand-ins. In the app the
sign group is built from **`currentDisplay`** (`src/state/derived.ts`):
an array of `DisplayGlyph { glyphIndex, base, shell, face, minX, minY }`
where `base/shell/face` are `BuiltMesh { vertProperties, triVerts,
numProp, volumeMm3 }` — the real hollow channel-letter parts the
Manifold kernel built, in **millimetres, glyph-local coordinates**
(mesh x/y start at the glyph's own min corner; z = depth from the
back). `Viewport3D.tsx` already converts exactly this to Three
geometry (`meshObject()`); Present mode reuses that conversion, then:

1. Build one group per glyph from base+shell+face, positioned at
   `(glyph.minX, glyph.minY, 0)` in sign space — same as the viewport.
2. Apply the user's real colours (`project.colors`: face / shell /
   base) and lighting mode: face material gets the emissive treatment
   for front/halo/sides per `project.lightingMode`; neon mode keeps
   the Wave 7 pathPoints tube instead of the face glow.
3. Scale: convert mm → scene metres (×0.001) and centre the group on
   its bounding box. **The sign keeps its true size** — a 150 mm HOME
   is 0.15 m in the room, a 250 mm BAKERY is 0.25 m per letter on the
   shop. If the true sign is wider than the scene's wall, scale the
   *room* up (wall width, camera distance, furniture spacing all ×
   signWidth/sceneNativeWidth), never shrink the sign silently; if it
   still can't fit (very long words), Present says so and offers the
   plain-wall scene. Mounting height: storefront = above awning/fascia
   line; rooms = centred over the sofa/desk at 1.5 m to sign centre,
   clamped so the sign never intersects the furniture.
4. The glow sprite + point light attach to the sign group, sized from
   its real bounding box (sprite ≈ 1.45 × width, 3.4 × letter height;
   light distance ≈ 4 × sign width), intensity driven by the same
   day/night `k`.

## Day/Night + "Save a photo"

- The toggle is per scene (storefront calls it Dusk; rooms call it
  Night; bar calls its bright state "Lights up"). One button, ≥48px,
  cycles the scene's two states; the choice persists per scene for the
  session.
- **Save a photo:** render one frame at 2× pixel ratio with the UI
  hidden, `renderer.domElement.toBlob()` → download
  `opensign3d-present-<scene>-<day|night>.png`. Needs
  `preserveDrawingBuffer` only for the snapshot render — cheaper:
  re-render once synchronously right before `toBlob` in the same task
  (the Wave 9 spec uses this; no permanent buffer cost). Snapshot
  framing = the current camera preset, auto-rotate paused.

## Performance budget

- Whole prototype page: **28 KB** excluding three.js itself (three
  r0.170 module + addons ≈ 700 KB uncompressed / ~190 KB gzip — in the
  app it is already the lazy viewport chunk, so Present adds no new
  library weight).
- Per scene: < 250 draw calls (props are boxes/cylinders/spheres,
  8–20 segments), one shadow-casting light at 1024px, pixel ratio
  capped at 2, no post-processing. Textures: 7 canvas textures ≤
  512², generated in < 50 ms total.
- Only the visible scene is rendered; hidden scenes are not in the
  render loop (in the app: the shared Scene3D canvas hosts Present as
  one more stage — one WebGL context total, per the Wave 8 rule).
- Target: steady 60 fps on a mid-range phone GPU in all four scenes;
  SwiftShader (headless) screenshots render correctly, which is the
  floor, not the target.

## Screenshots (Playwright, 390×700, DPR 2, `?still=1`)

`~/workspace/opensign3d-v2/shots/`: `wave9-bakery-day.png`,
`wave9-bakery-dusk.png`, `wave9-living-night.png`,
`wave9-bar-night.png`, `wave9-playroom-day.png` — all verified
visually (sign is the hero in each) with **zero console errors**.
