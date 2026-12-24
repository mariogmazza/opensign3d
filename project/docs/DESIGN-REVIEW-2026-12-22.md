# Design Review — 2026-12-22
**Reviewer:** Design critic (UI / interior & set design / photography & cinematography / usability)
**Scope:** Wave 9 presentation prototype (5 shots) + Wave 8 app screens (3 shots), phone/tablet captures as delivered.
**Gate rule (Mario, 2026-12-22):** nothing reaches Mario unless it passes this review. REDO = do not show.

---

## Wave 9 — Presentation prototype

### 1. wave9-bakery-day.png — **REDO**
The awning and brick are charming; everything the light touches is wrong.
1. **Windows are flat cream panels in broad daylight.** Lit-interior cream is a dusk behaviour. In day mode the glass must go dark-teal/grey with a hint of interior behind it (shelf silhouettes, counter line) and a soft diagonal reflection streak. Same-value cream at noon reads "cardboard cut-out."
2. **The sign glows at noon.** There is a visible warm halo and emissive face in full daylight. Kill the halo entirely in Day; face emissive down to ~10–15% so the letters read as coloured plastic, not a light source. A lit sign at midday is a physics error every viewer feels.
3. **Top ~30% of the frame is empty sky.** See Patterns §A — reframe so the storefront fills the portrait frame.
4. **The door is a flat board** (cream top, green slab bottom, no handle, no step, no frame depth). Add a handle at believable height, a recessed frame, and a threshold step, or crop it out of the default camera. A fake door undermines the one real thing in frame: the sign.

### 2. wave9-bakery-dusk.png — **REDO** (closest of the five — two fixes from passing)
This is the money shot and it's 80% there. It fails on light discipline.
1. **Blowout behind the K–E.** The glow pools to near-white at the centre of BAKERY and eats the letter edges. Soften the falloff: peak intensity down ~35%, radius up ~20%, so the halo reads as spill on brick, not a flashlight behind the sign.
2. **Windows are still flat cream rectangles** — at dusk they should be the second light source with a visible interior: dark shelf/counter silhouettes and a hanging lamp or two behind warm glass. Flat panels at dusk read "backlit plastic," not "open bakery."
3. **Caption promises string lights that aren't visible.** I can find ~4 faint dots under the awning. Either make the string bulbs actually read (visible warm points with tiny halos along the awning edge) or cut the line from the copy. Never let copy describe what the picture doesn't show.

### 3. wave9-living-night.png — **REDO**
Good instinct (sign as the room's nightlight), executed like a dollhouse render.
1. **The floor lamp is amputated at the left edge** — half a shade and a sliver of stand, floating at frame edge. It's the room's supposed light source; either bring it fully into frame (move camera right / lamp in ~8% from edge) or remove it. A half-prop at the edge is the first thing a photographer's eye catches.
2. **The halo is a visible disc.** There is a distinct circular edge to the light pool on the wall — real light falloff has no edge. Feather the gradient until the falloff is undetectable, and let the pool go elliptical (wider than tall), the way wall-wash actually spreads.
3. **The sofa is three boxes and one orange cushion.** One cushion, perfectly centred-left, reads as a mistake. Give it two seat cushions with a seam gap, two back cushions, and either two throw cushions or none. The dark green sphere on the coffee table reads as a bowling ball — replace with a low bowl or a small stack of books (rectangles read "books" instantly; a sphere reads "ball" in every room in this set).

### 4. wave9-bar-night.png — **REDO**
Mood: right. Set dressing: fails at a glance, which is the only test that matters here.
1. **The bottles are candles.** Two rows of identical straight cylinders with coloured caps — no necks, no shoulders, no height variation. Bottles are the most recognisable silhouette in a bar; use a lathed bottle profile (base, shoulder, neck) in 3 heights, vary spacing in loose clusters of 2–4 with gaps, and drop the count. Twelve believable bottles beat twenty-two candles.
2. **The stools float.** Red discs on single thin legs, no bases, no footrings, hovering over a floor that falls to black. Add a disc base and footring to each stool, and give the floorboards a faint warm pool under the counter light so the stools stand on something.
3. **The counter front is a black void** — a full third of the frame is featureless black. Add a dim panelled counter front or a low brass rail catching the sign's colour; black should be background, not a missing render.
4. **The wall sparkle reads as glitter/noise,** not texture. Reduce speckle contrast by ~half; at night a wall should go quiet so the sign can be loud.

### 5. wave9-playroom-day.png — **REDO**
The weakest of the five. The room doesn't yet know what it is.
1. **The chair is wrong.** An orange backrest slab floating above a seat slab on one visible leg, facing away at desk centre — it reads as a construction error, not furniture. Give the chair a believable profile (seat, back, 4 legs or a 5-star base, slight angle ~15° off-axis like someone just left it). Chairs are the hardest primitive prop; a slightly rotated, complete chair sells the room, a centred slab kills it.
2. **The beanbag is cropped by the right edge** and the shelves are cropped mid-run on the same side — the set extends past the camera on the right while the left half of the wall is empty. Reframe: pull the set into the frame or centre the desk under the sign and let the shelves end inside the frame with a visible last book.
3. **The sign is too small for its wall.** PLAY occupies ~25% of the wall width over a full desk set — in the frame it competes with the monitor. This scene is for small signs, so either move the camera closer (sign ~45% of frame width) or accept the desk in the lower third only. Right now neither sign nor room is the hero.
4. **The desk lamp is a tiny house-shaped icon** floating left of the monitor. Replace with a simple angled task lamp at believable scale (~35 cm tall) or delete it — at this size it reads as a UI glyph that fell into the scene.

---

## Wave 8 — App screens

### 6. wave8a-step6-build-half-tablet.png — **PASS**
The only frame in the set I'd hand to a client today. Clean hierarchy, one primary action, the playhead + "Part 9 of 18 — Piece 2 · R — letter shell" status line is exactly how you narrate an assembly, and the honesty chip ("Exact — your real shapes") earns trust. Two polish notes, neither blocking: the sign floats in a pale void with no ground shadow, so mid-assembly parts read weightless (a soft contact shadow under the assembled mass would anchor it); and the stage's empty pale area is ~50% of the card — the camera could sit ~15% closer during the build. Fix opportunistically with Pattern §A, do not hold the screen for it.

### 7. wave8b-step2-wall250-phone.png — **REDO**
The feature is "your sign on a wall, true scale." The picture shows a floor.
1. **The wall renders as a horizontal plane.** The camera looks down at ~50°+, so wall + door + person read as a rug with decals lying on it — the person silhouette is lying flat like a floor sticker. This destroys the one thing the view exists for: height judgement. Default camera must be near-frontal at standing eye height (pitch ≤ ~10° down), wall vertical and filling the frame, door recognisably a door with its head near frame top.
2. **The sign is illegible at this distance** — BAKERY is a blue smudge occupying ~15% of frame width. After the camera fix, frame so sign + door + person share the frame with the sign at ≥35% width; the caption already carries the millimetres, the picture must carry the feeling of size.
3. Everything else here is fine — chips, caption, honesty line ("Preview — for scale…") are good. This is a camera redo, not a UI redo.

### 8. wave8c-step3-inside-letter-phone.png — **REDO**
Real data, honestly labelled — and framed like a diagram anyway.
1. **The subject is too small in its stage.** The letter assembly occupies ~35% of the stage width, marooned in pale empty space, while the caption stack below does the explaining the picture should do. Tighten the closeup until the letter fills ~70% of stage width; the strip sample can overlap the frame edge-to-edge at the bottom.
2. **The strip sample collides with the "Drag to spin · pinch to zoom" pill** — the sample strip passes directly behind/through the pill's line and the pill sits on top of the workpiece. Move the hint pill to the stage's top corner, or fade it out after first drag; never park chrome on the subject.
3. **The lifted face plate reads as a stray slab** hovering disconnected above-left of the shell. At this angle there's no visual tether. Either drop the lift to ~half and align it directly over the shell's footprint (reads as "lid lifted straight up"), or add the thinnest hint of the shell's rim highlight under it. As shot, first-time users will read it as a rendering bug.

---

## Patterns (root causes, fix once — everywhere)

**§A — Cameras are framing sets, not subjects.** Every prototype shot wastes the top 25–35% of the portrait frame on empty sky/void, and both failing app stages shoot their subject too small or from a diagram angle. Rule for every scene and stage: the hero (sign / workpiece) fills ≥45% of frame width in the default camera, dead area above the set ≤10% of frame height, default pitch is eye-level unless the view is *about* looking down. Verify per scene with a fresh screenshot, not by eye in the editor.

**§B — Flat emissive panels instead of places.** Bakery windows (day + dusk), bar counter front: large flat single-value surfaces wherever an interior or a material should be. One silhouette layer behind glass and one value step (lit face / shadow face) per large surface fixes most of it. Flat + bright is what makes all five scenes read "tech demo" instead of "somewhere."

**§C — Props at primitive stage.** Sofa, chair, bottles, stools, lamp: single-primitive props with no secondary detail (seams, bases, necks, second cushions) and two outright errors (sphere-as-vase, house-glyph lamp). A prop needs its one recognisable silhouette feature or it should be cut from the set. Fewer, finished props beat more, approximate ones — in every room.

**§D — Chrome collides with content.** In all five prototype shots the "Drag to look around" pill is half-buried under the caption card and its text is clipped — a shipped-overlap bug, identical in every frame, meaning nobody looked at a full frame before delivery. Caption card + hint pill need one owner: pill docks above the card or auto-fades; they never overlap. (The Step 3 sample/pill collision in image 8 is the same root cause inside the app.)

**§E — Copy promises what the render doesn't show.** "String lights come on" (invisible), "warm windows" (flat panels), "the way customers will see it" (noon glow). Caption copy must be audited against the final frame, line by line, after the render is approved — not written from the feature list before it.

**§F — Light has no discipline yet.** Centre blowout (bakery dusk), a visible-edged halo disc (living room), daylight glow (bakery day): three versions of the same miss. One shared glow recipe — soft falloff with no detectable edge, peak capped below clipping, zero emissive halo in day modes — applied to all scenes and the Step 5 night view, ends this class of failure.

---

## Gate summary

| Image | Verdict |
|---|---|
| wave9-bakery-day | REDO |
| wave9-bakery-dusk | REDO (2 fixes from passing) |
| wave9-living-night | REDO |
| wave9-bar-night | REDO |
| wave9-playroom-day | REDO |
| wave8a-step6-build-half-tablet | **PASS — may be shown as-is** |
| wave8b-step2-wall250 | REDO (camera only) |
| wave8c-step3-inside-letter | REDO (framing/chrome) |

**1 of 8 passes.** The Wave 9 prototype proves the concept and fails the finish: cameras, interiors, props, and light discipline (Patterns §A–§C, §F) must be fixed in the in-app build, and no Wave 9 scene screenshot goes to Mario until it passes re-review. Wave 8's Step 6 screen is approved; Step 2's wall view and Step 3's inside-letter view go back for camera/framing fixes only — their UI and data are sound.
