# Design Review — Blender Photoreal Track, Hero Frame — 2026-12-22

**Frame:** `blender-track/shots/blender-bedroom-night.png` (Blender Cycles, procedural)
**Benchmark:** `references/aesthetic/ref-03-sophia-bedroom.png` + REAL-PLACES.md §8 extraction
**Reviewer:** independent design critic (Mario's standing gate) — same standard as Round 6, no discount for being a render.

## VERDICT: REDO — narrow, targeted. Do NOT show to Mario as passed.

This is the closest any frame in this project has come to the benchmark, and it fails on
surfaces, not on light. The sign and its light are at the photograph's level; the room's
materials are not. That is the same failure class as Round 6's greenery (flat print asked
to be foliage) and brick (flat vector asked to be masonry) — a PASS here would be a
discount, and the gate does not discount.

## Builder's claims — verified or refuted from the pixels

| Claim | Finding |
|---|---|
| Sign is the room's key light; pink cast comes BY the sign | **VERIFIED.** Brightest at the tube, smooth falloff into all four corners; wall, prints, bedding and shelf all carry the sign's pink; warm counter-glow at frame-right is consistent with the admitted out-of-crop lamp. This is light behaving as light. |
| Continuous tube script, not dots/discs | **VERIFIED.** Unbroken Sacramento strokes, white-hot core, halo edgeless and subordinate. Luminance order core > tube > halo > wall — the Round 6 bedroom inversion is fully resolved. |
| Sign ≈46% of frame width; ratio 1.32 vs headboard | **CONSISTENT with the pixels; reads acceptably, not ideally.** The sign is the focal point and clearly belongs to the bed. But the camera is wider than ref-03's — the photo's sign overwhelms its frame more, and there the sign sits over the bed's head; here it centres over the bed's length. The number is inside the band; the *presence* is a notch below the reference. |
| Two plump pillows | **REFUTED as stated.** Two pillow-shaped forms exist; they read as smooth white loaves/stones — no seams, piping, fabric texture or rumple. "Plump" is doing unearned work in that sentence. |
| Code2Image prints read as framed art | **PARTIAL.** At a glance, yes — two framed botanical prints, correctly placed. At reading distance the text inside them is mirrored/garbled. In a hero frame that invites a close look, that is a defect, not a detail. |
| Warm photographic grade | **VERIFIED for light and colour; surfaces exempt.** The grade is genuinely warm and photographic. It cannot rescue geometry that reads as foam. |

## Findings (in order of damage)

1. **Bedding reads as sculpted foam, not fabric.** The duvet's waves are smooth snowdrift
   undulations (builder admits) with an unexplained dome mid-bed; there is no weave,
   no fold shadowing, no weight. Bedding is the second-largest surface in the frame —
   in ref-03, rumpled linen and knit throws carry half the photo's realism.
2. **Pillows read as stones.** Two smooth, seamless loaves, one propped at an angle no
   pillow holds without support. Ref-03 has multiple textured, rumpled pillows.
3. **The foreground blanket slab.** A large flat mauve rectangle draped over the foot
   rail dominates the lower-right foreground with one small white dash on it. It reads
   as an artifact, not a throw — no fold over the rail, no fringe, no texture.
4. **Bed frame is toy CG.** Chunky rounded slats read as a toddler bed rendered for a
   catalogue, against ref-03's finer white frame. It dates the whole room as a model.
5. **Shelf props are blocks.** Plain book slabs and a two-sphere figure that reads as a
   snowman, where the reference shelves hold plush toys (bunny, unicorn). In a child's
   bedroom presentation this is the dressing detail customers look at second.
6. **Mirrored text in the framed prints.** See claim table — fix the texture orientation.
7. **Composition a touch wide.** Optional but recommended: tighten the camera ~10% so
   the sign's presence matches ref-03's, or accept and note. Not a blocker on its own.

## Product-decision input (the question this frame exists to answer)

**The pre-rendered path is PROVEN for the thing that matters most: the sign and its
light.** No real-time frame in six rounds achieved what this render does — a tube that
is the brightest object in frame, casting its own colour across a room, in a composition
a seller would recognise from the Etsy listings Mario supplied. If every scene reached
*this frame's light standard*, the presentation problem is solved in kind.

**It does not yet satisfy Mario's demand as-is.** Put this frame beside ref-03 at full
size and a buyer still says "render" — because of bedding, pillows and props, not the
sign. The gap is now one material pass deep, not architectural: cloth behaviour and
texture on the bed, finer furniture geometry, real plush/prop dressing, print texture
fixed. Those are known, bounded fixes in a render pipeline in a way they never were in
real-time Three.js. Recommendation: proceed with the pre-rendered direction, gated
per scene at this same standard — light at this level AND surfaces at the photo's level.

## Required fixes for re-review

1. Bedding: fabric material with weave/fold texture and weight — duvet folds that
   shadow like cloth, the mid-bed dome removed or explained as a tucked form.
2. Pillows: seams/piping, fabric texture, natural rumple and rest angles; match
   ref-03's pillow count and layering more closely.
3. Foreground throw: real drape over the rail (fold, thickness, texture) or remove it
   from the composition.
4. Bed frame: finer slat proportions and a finish that doesn't read as moulded plastic.
5. Shelf dressing: plush-toy-class props (soft forms, ears/manes as applicable) and
   books with covers/spines that read as books.
6. Framed prints: correct the mirrored text orientation.
7. Recommended: tighten camera ~10% toward ref-03's sign presence.

When 1–6 land, this frame comes back for re-review. The light rig, sign geometry,
composition and grade are APPROVED as the template for the remaining scenes — do not
rebuild them while fixing the surfaces.
