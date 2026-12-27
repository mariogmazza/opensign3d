# Design Review — Blender Photoreal Track, Fix Round Re-Review — 2026-12-23

**Frame:** `blender-track/shots/blender-bedroom-night.png` (verified byte-identical to
`blender-bedroom-night-v17.png`, md5 2af513b3…; Blender Cycles, 1280×1280)
**Benchmark:** `references/aesthetic/ref-03-sophia-bedroom.png` + ref-01..09 set
**Prior verdict:** DESIGN-REVIEW-BLENDER-2026-12-22.md — REDO, narrow (sign + light
passed and frozen; six surface items blocking)
**Reviewer:** independent design critic (Mario's standing gate). Same standard as
Round 6 and the first Blender review — no discount for being a render, and no
credit for effort: claims were checked against the pixels, including native-res
crops of the prints, pillows, throw and shelves, a pixel measurement of the
sign's frame share, and an A/B against v11.

## VERDICT: PASS — `blender-bedroom-night.png` may be shown to Mario as passed.

All six blocking items from the first review are cured. What remains is a quality
gradient toward the studio bar, recorded honestly below — it is not a defect list,
and none of it blocks this frame's actual job (see studio-bar assessment).

## Builder's claims — verified or refuted from the pixels

| Claim | Finding |
|---|---|
| Prints were genuinely flipped in v12–v16; v17 mapping (1, −1, 1) fixes them | **VERIFIED, with A/B evidence.** In v11 the fern print hangs upside-down (fronds drooping into a W/M shape) and the eucalyptus caption is garbled. In v17 the fern fronds stand upright and "FERN" reads correctly, left-to-right, at the bottom of the lower print; the upper print's "…LYPTUS" also reads correctly left-to-right (the "EUCA" sits outside the frame edge — composition, not mirroring). The rolled-test-camera diagnosis is consistent with what the two versions show. Item closed on pixel evidence, as claimed. |
| Throw poke-through fixed; throw is real drape | **VERIFIED.** Native-res crop of the rail crossing: cloth is continuous over the rail, no pale triangle, no rail showing through. The throw hangs in fold columns with real shadow in the valleys, carries a visible knit/check texture and a woven stripe band at the hem. It reads as a blanket over a rail, not a slab. |
| Sign ≈52% of frame width (item 7) | **VERIFIED by measurement.** Clipped-core (>0.985 luminance) bounding box measured from the delivered pixels: x 0.272–0.796 → **52.4%** of frame width; clipped fraction 0.43%, matching the builder's grade numbers exactly. Ref-03 measures ≈55% — the sign's presence now matches the reference's dominance. |
| Pillows rebuilt: flange, seams, lean on headboard, 2 + 2 layering | **VERIFIED as to construction; smoothness conceded and confirmed.** Oxford flange rims are visible on the front pillows, the layering is two large + two shams against the headboard as in ref-03, and the backward lean that made them read as propped stones is gone — they rest. They are still the smoothest surfaces in the frame (see item 2). |
| Grade discipline: clipped whites only inside the sign, no crushed shadows | **CONSISTENT with the pixels.** The only clipped region is the tube core; corners fall off smoothly with no black crush; the warm counter-glow at frame-right is unchanged from the approved rig. |

## Per-item verdicts (the original six blocking items + camera)

1. **Bedding — PASS.** The mid-bed dome is gone and the regular sine "snowdrift"
   is gone with it: the duvet now carries irregular, low billows with shadowed
   valleys, a turned-down band at the head end, and weave texture that is
   genuinely visible on the bed skirt and front drape. It reads as a plump duvet,
   not sculpted foam. Reservation, on the record: the folds are gentle — this is
   a freshly-made bed's smoothness, not ref-03's lived-in rumple. That is a
   taste distance from the reference, not the defect that was cited.
2. **Pillows — PASS (narrow).** The cited defects are cured: seams/flange exist,
   count and layering match ref-03, rest angles are natural, and they no longer
   read as stones or loaves. The builder's concession stands and I confirm it:
   they remain the smoothest element in the frame, with less visible rumple and
   fabric texture than the reference's knit and linen. Recorded as the frame's
   chief residual CG tell — below the blocking line because the forms now read
   unmistakably as pillows at frame scale.
3. **Throw — PASS.** The mauve slab is gone. Real drape over the rail, fold
   columns with shadowing, knit texture, stripe band, poke-through fixed and
   verified in crop. The single most improved surface in the frame.
4. **Bed frame — PASS.** Finer slats (11/15 vs 8/13), slimmer posts and rails;
   in frame it no longer reads as a chunky toddler catalogue bed. The white
   finish is still clean, but proportion — the thing that dated the room — is
   fixed.
5. **Shelf props — PASS.** The snowman is gone. The unicorn reads unmistakably
   (gold horn, pink muzzle, mane, recumbent body); the books carry cream spine
   bands and gold title plates and read as books, not slabs. The bunny is the
   softest read of the set — a plush silhouette whose ears are subtle at this
   distance — but it is plush-class dressing, which is what was required.
6. **Print text — PASS.** Verified from the pixels, both prints, against v11.
   "FERN" upright and legible; fronds upright; eucalyptus caption reading
   correctly. The builder's root-cause story (a rolled test camera validating a
   double flip for five versions) is exactly the kind of error this gate exists
   to catch late rather than never — it is caught, fixed, and proven.
7. **Camera — PASS.** 38 mm / pulled in; sign measured at 52.4% of frame width
   against ref-03's ≈55%. The notch the first review noted is closed.

**Frozen elements:** the sign, light rig and grade were not rebuilt and did not
need to be — the tube remains the brightest object in frame, white-hot core,
edgeless halo, pink cast by the sign with distance falloff, warm counter-glow
intact. The template approval from the first review stands.

## Studio-bar assessment (Mario's standard: Pixar/Disney still quality)

**What would survive in a studio still:** the sign itself — a continuous script
tube with a hot core and physically-behaved spill is the hardest thing in this
frame and it is at that level; the lighting design (one motivated key that is
also the product, one warm counter-source, no crushed shadows, clipped whites
confined to the tube at 0.43% of frame); the composition and fit-to-sign framing;
and the grade discipline. A studio colourist would not redo this frame's light.

**What still reads CG:** surface micro-life. The pillow faces and duvet top are
procedurally smooth where a studio frame has sculpted, hand-dressed cloth with
contact compression and stitch-level detail; the plush toys are bump-fuzz forms
where a studio frame has groomed fur; the weave and wall textures are generated
patterns that stay regular under close inspection; and 160-sample CPU Cycles
with a denoise pass does not hold a candle to studio sample counts and paint-over
work. Zoomed to 200%, this is a very good render. At frame scale, it is a
convincing photograph of a room lit by a sign.

**Is the remaining gap acceptable for this frame's job? Yes — clearly.** This
frame is not a shipped still; it is the quality reference for a real-time,
finger-orbitable in-app room. What a reference must transmit is exactly what this
frame now nails: the luminance stack (core > tube > halo > wall), the sign as
the room's key light with distance falloff, fit-to-sign framing at ~50–55%,
cloth that reads through fold *shadowing*, and micro-texture on every large
surface. The Three.js team cannot import Cycles cloth or groom into a phone GPU
anyway — the transferable lessons are the ones this frame demonstrates. Judged
as a reference, the gap that remains is in the layer that does not transfer.

## Bottom line

Six for six on the blocking items, camera item landed, frozen template intact.
`blender-bedroom-night.png` **PASSES** and may be shown to Mario as passed.
If a future round wants to close on the studio bar itself, the order of attack
is pillows/duvet rumple first, plush groom second — but that is an aspiration
note for the track, not a condition on this frame.
