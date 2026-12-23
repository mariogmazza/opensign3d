# Blender bedroom hero — critic fix round report

Status: **AWAITING DESIGN REVIEW**
Final render: `shots/blender-bedroom-night-v17.png` (1280×1280, 160
samples, 4330 s), copied to `shots/blender-bedroom-night.png`
(versioned history v1–v17 intact; v14 was lost mid-render, see
incident note). Sign, light rig, compositor: untouched in substance,
per the verdict.

## Per-fix evidence (critic items 1–7)

1. **Bedding cloth-true** — Duvet rebuilt: the old low-frequency sine
   "snowdrift" field (and its mid-bed dome) is gone by construction.
   New zero-mean anisotropic fold field (smooth value noise: mid folds
   across the bed width + fine rumple), three deliberate gaussian crease
   valleys, a turned-down fold band near the head end, fold columns
   continuing down the front drape. Grid density 110×64 → 150×84,
   Subsurf 2. Fabric material: procedural plain-weave texture drives
   bump AND roughness; subtle subsurface whisper (0.05).
2. **Pillows** — Rebuilt: plumper superellipsoid (expo 0.50), seam
   groove at the face/edge junction, an oxford flange rim (wavy flat
   fabric ring ~21 mm past the outline) on every pillow, per-pillow
   wrinkle field + one diagonal crease, SSS 0.08. Root cause of the
   "stones" read found and fixed: the old pillows leaned AWAY from the
   headboard (negative Y-rotation); the new ones lean ON it, layered
   two large + two shams like ref-03.
3. **Throw** — The mauve slab is gone. Real draped throw: profile grid
   over the foot rail with hanging fold columns (displacement normal to
   the hang), striped knit texture on generated UVs, fringe of 34 thin
   cylinders on the hanging hem. v17 fix: hang base pushed out
   (1.067 → 1.092) and fold amplitude ramped near the crest — in v15 a
   fold valley at the first hang row pulled cloth to y≈1.030, inside
   the top rail (front face 1.067), and the rail showed through as a
   small pale triangle. Verified fixed in v17: throw crop and full
   frame show clean cloth over the rail, no poke-through.
4. **Bed frame** — Finer throughout: posts 0.050 → 0.042 sq, top rail
   0.045×0.070 → 0.034×0.055, head/foot slats 8 → 11 at 0.020 thick,
   guard slats 13 → 15. Finish: white paint roughness 0.38 → 0.52 with
   noise bump (no more flat CG white).
5. **Shelf props** — Snowman deleted. Sitting plush bunny (body, head,
   white muzzle + tail, one ear up / one flopped, feet, arms) and a
   unicorn (horizontal body, head, pink muzzle, gold horn, alternating
   pink/lilac mane, three-ball tail), both in fuzz-bumped plush
   materials. Books rebuilt with covers, cream spine bands and gold
   title plates; a flat two-book stack shows cream page blocks.
6. **Prints** — FIXED, and the diagnosis is worth recording: with the
   print planes' rotation (-90°, 0, 180°) + Generated coordinates, the
   artwork lands rotated 180° (captions upside down AND mirrored). The
   v12-era "fix" (mapping scale -1 on X) was validated with a hand-set
   Euler test camera that was itself rolled 180°, so the double flip
   read as correct — v12–v16 all shipped the flipped prints. Correct
   value, proven with a track-quat camera test: mapping scale
   (1, -1, 1) (REPEAT wraps -v to 1-v). Verified in the v17 print
   crop: fern fronds upright, "FERN" caption at the bottom reading
   correctly; eucalyptus leaves grow downward with "…LYPTUS" legible
   at the bottom edge.
7. **Camera** — Lens 35 → 38 mm, position pulled in; sign now ~52% of
   frame width (critic measured ~46% in v11; ref-03 ≈ 55%).

## Realism layer (Mario, 23:55 ET directive)
- Procedural weave (512², 120 threads, per-thread tint) on all bedding
  fabrics: bump + roughness variation + sheen; nothing CG-clean.
- Wall paint: large-scale colour mottling + fine orange-peel bump.
- Nightstand wood: generated walnut texture (grain streaks + pore
  speckle) with bump; mattress/ceiling/drawer micro-bump.
- Light transport: diffuse bounces 4 → 6, max bounces 8 → 10 (rig
  positions/energies untouched) so the sign's pink bounce reads on
  secondary surfaces with distance falloff.
- Grade discipline, measured on the final v17: clipped pixels
  (>0.985 luminance) 0.43% of frame, bounding box (x 0.27–0.80,
  y 0.15–0.36) exactly the neon sign; 0.00% of pixels below 0.02
  luminance (no crushed shadows); median luminance 0.376.

## Incidents on record
Two final renders were lost to runtime restarts killing the detached
Blender process despite setsid/nohup: v14 at ~sample 95–100/160 (its
/tmp log wiped with it), and the first v17 attempt at sample 82/160.
All script edits survived on disk both times; render logs now live in
the workspace. v15 completed (3534 s) and carried the frame until the
relaunched v17 finished (4330 s).

## Honest comparison vs the Pixar/Disney studio-still bar
Where it stands: the sign and its light are at the benchmark
photograph's level (critic's words, held since v11); composition,
grade discipline and material micro-texture now read as a considered
still rather than a clean CG render.
What still separates it from a studio still:
- No true cloth simulation: folds are procedural displacement fields,
  not simulated drape — a studio frame's bedding has contact-accurate
  compression where bodies/pillows press, and seam-level stitching.
- No groom/fur: plush toys use bump-based fuzz, not strand fur.
- Textures are procedural/generated, not sculpted and hand-painted;
  at close inspection the weave and wood read synthetic.
- Single-pass CPU Cycles at 160 samples: studio frames use far higher
  sample counts, denoising models and compositing paint-overs.
- Set dressing is sparse versus a studio set (which is also the
  ref-03 Etsy-photo aesthetic — minimal set — so this gap is partly
  by design).

## Transferable notes for the Three.js team
- Luminance stack discipline: sign core > tube > halo > wall, halo
  edgeless; verify by pixel sampling, not by eye. Clipped whites only
  inside the tube core (<1% of frame, bbox = the sign).
- The sign must be the room's key light: cast its colour with distance
  falloff onto bedding/walls; keep one warm low counter-light so the
  pink doesn't flatten.
- Micro-imperfection sells realism at real-time budgets too: weave-
  scale roughness variation on fabrics, faint mottling on walls —
  cheap noise textures, large perceptual payoff.
- Fit-to-sign framing: sign ≈ 50–55% of frame width for a name sign
  over a bed; sign width 115–125% of headboard width, ~0.5 m above it.
- Cloth reads as cloth when folds have SHADOWING (deep narrow creases
  + a turned-down band), not from high-frequency noise alone.

## Tools note
JumpStart 3D and Canva were authorised for this round; neither was
used — Blender's own tooling covered the surface work. No app code
changed; nothing pushed or deployed.
