# Design Review — Round 6 (Wave 10, "The aesthetic pass") — 2026-12-22

Critic: independent veteran designer persona (20+ yrs UI, interior/set
design, photography/cinematography, usability), per Mario's standing
design-review gate. This round is judged against a new standard:
**Mario's own reference photographs** (`references/aesthetic/ref-01..09`,
targets T1–T10 in `BENCHMARK.md`) — real Etsy/Amazon sign photography.
Not against the app's previous rounds, and not against the builder's
self-assessment. Every frame below was read pixel-by-pixel against the
photo it claims to evoke.

## Verdict: 0 / 9 PASS

Wave 10 built the right *inventory* — script fonts, a bedroom, a studio,
brick, greenery, light spill — and then framed, lit, and captioned it
below the benchmark in every single frame. The recurring failures are
not effort; they are three disciplines this project already learned
once and did not carry into the new scenes: **fit the camera to the
sign, make the sign the luminance hero, and never let copy promise
what the frame doesn't show.** Details per frame; root causes G–K at
the end. The builder's own residuals are audited separately — they
were honest but understated, and one is refuted.

---

## The benchmark frame — wave10-bedroom-night.png — REDO

This is the frame the whole wave exists for, judged against ref-03
(the pink "Sophia" bedroom). Side by side:

- **In the photo**, the sign spans ~55% of the frame width, its tube is
  the brightest object in the image — a near-white-hot pink core — and
  its colour *owns* the room: walls, bedding, ceiling corner all pink.
  The lamps are small warm accents at the edges.
- **In our frame**, the sign spans ~18% of the width. The tube renders
  **darker than its own halo** — thin plum-dark script strokes floating
  in front of a soft pink disc that reads, unmistakably, as a pink
  moon / spotlight circle pasted on the wall. The luminance hierarchy
  is *inverted*: a neon sign whose light source is dimmer than the
  glow behind it. The room is lit **amber** by the two lamps — walls
  cream-yellow, bedding plum-brown — so the room's colour story is
  "warm lamp light," not "the sign's pink." The single most important
  sentence in BENCHMARK.md ("the sign is not just lit; it *lights the
  room*") is the thing the frame does not do.
- **Copy-versus-frame, the worst violation of the round:** *"the sign's
  own colour washes the wall and the bedding — the whole room glows
  its colour."* In the frame, the bedding is brown-plum and the walls
  are amber. The caption describes the photograph we were supposed to
  make. This is exactly the Round 3 failure mode, in the wave that was
  supposed to be about nothing else.
- **The pillows are not pillows.** Three identical dark plum ovals in a
  row — they read as river stones / sausage links. No seams, no
  corners, no fabric, no variance. Against a photo whose bed is all
  soft volume, this is the most CG object in the frame.
- The bed is a flat slab with a hard-edged duvet plane (no folds
  despite T10), the headboard a bare board, the right nightstand a
  dark featureless cube (its drawers vanish at night). The shelf with
  plush/books that BENCHMARK §A promises exists at the frame's right
  edge as two cropped dark slivers — built, but not framed.
- **What genuinely works:** the Code2Image fern and citrus prints on
  the left wall read instantly as framed art — the one surface where
  flat art is the *right* material. The composition skeleton (sign
  over bed, lamps flanking, prints left) is the ref-03 skeleton. The
  bones are right; the light, scale, and bedding are not.

**Required:** camera fit-to-sign (sign ≥45% of frame width, bed filling
the lower half, per ref-03); tube emissive raised to a near-white core
in the sign's colour so the tube is the brightest object in the frame;
the halo *disc* deleted — replaced by a soft wall wash with no visible
circular edge, plus a pink spill light that actually lands on the
duvet; lamp intensity roughly halved and warmed so they read as
accents; ambient down until pink, not amber, is the room's dominant
cast; pillows rebuilt as seamed, slightly irregular cushions in light
fabric; duvet given fold ridges. Then re-shoot.

## wave10-bedroom-day.png — REDO

Same camera, same small sign (~18%), now a dark maroon hairline script
that reads as wall decoration rather than a product. The room is
washed-out cream — flat, shadowless, the "daylight" a uniform fill
with no direction (BENCHMARK §D: light always has a direction). The
pillow lozenges and slab duvet fail the same way as at night, only
more visible. The one honest caption of the round ("daylight over the
duvet" — there is a pink duvet) cannot carry a frame whose hero
product occupies a fifth of the width. **Required:** same fit-to-sign
camera as the night frame; a directional daylight source with soft
shadows; the rebuilt bedding. This frame should sell the *unlit*
product — acrylic, depth, shadow on the wall — and at this distance
there is no product to sell.

## wave10-bedroom-night-tablet.png — REDO

Every night-frame defect at larger size, plus two of its own: the
shelves at the right edge show cropped dark slabs and an orange blob
(the plush, presumably) amputated by the frame edge — set dressing
that reads as clutter because it is half in frame; and a red rug
corner with a gold glyph at bottom-left that reads as a stray UI
element. The larger canvas makes the pink-moon halo *more* legible as
a disc, not less. **Required:** the night fixes, plus a tablet framing
that either includes the shelf properly or excludes it — nothing
half-in.

## wave10-studio-day.png — REDO

The LUMI letters themselves are the best sign rendering of the round —
brushed gold, dimensional, legible. Everything around them fails:

- **Copy-versus-frame:** *"two chairs, a plant, spotlights washing
  the wall."* There are **no chairs in this frame** — not occluded-
  but-implied, absent (a green sliver at the left edge is either the
  plant or a chair back; it reads as neither). The "plant" on the desk
  is a green ball on a cone — a lollipop / desk ornament, not foliage.
  The spotlights are black fixtures **clipped by the top of the
  frame**, with dark smudge-blotches on the wall beneath them.
- The sign is ~28% of frame width, floating high on a vast empty
  wall; the desk is a plain slab counter with a red-and-black block
  (a book? a card reader?) that draws the eye more than the sign does.
  Ref-01's MATISEN wall works because the letters are *big* and the
  styling is *complete* — chairs, table, plant all in frame, all
  reading. Here the set is a desk and a rumour.

**Required:** fit-to-sign (≥40%); a three-quarter that actually
contains at least one full lounge chair and a plant that reads as a
plant (foliage cluster, not a sphere); fixtures wholly in frame or
wholly out; desk dressed or the stray block removed.

## wave10-studio-evening.png — REDO

The spotlight pools blow out into three enormous white scallops that
**drown the sign** — LUMI washes to pale cream, its gold gone, letters
half-lost in the glare. The caption says *"the sign carries the
room"*; in the frame the light pools carry the room and the sign is
their victim. This is root cause H in its purest form: light drawn as
decoration *around* the product instead of illumination *of* it.
**Required:** pool intensity capped so every pool sits visibly below
the sign's luminance; tighter pools aimed to graze, not flood; the
gold must read *more* metallic at evening, not less.

## wave10-brick-night.png — REDO (the round's near miss)

Credit precisely where due: **the neon itself passes.** "Lucky" is a
warm, legible, continuous script tube with a believable glow — the
Round 4 tube discipline, intact, in a script font. The builder's
residual ("brick neon reads pale at distance") is **refuted** — the
tube is not the problem.

The wall is. The brick is a flat, uniform, saturated-red vector
pattern — every brick the same red, mortar the same dark red, zero
relief, zero variation. It reads as *wallpaper printed with bricks*,
where ref-04's Lucky photo gets half its styling from real brick:
varied reds and oranges, grey-beige mortar, relief shadow in every
joint. T10 promised bump from the same canvas; at this light angle no
relief is visible. Composition compounds it: the sign sits in the
upper-middle ~40% and the **lower half of the frame is dead, empty
brick** fading to black — while the caption claims *"the floor
catches a little light"* in a frame containing **no floor at all**.

**Required:** brick texture rebuilt with per-brick hue/value
variation and light mortar, relief made visible by a grazing light;
camera tightened (sign ≥50%, dead wall below cut); a floor plane in
the lower frame catching the sign's light — or the caption rewritten
to the frame that exists.

## wave10-greenery-night.png — REDO

This is not a greenery wall. The frame is filled edge-to-edge with
**flat illustrated fern fronds on near-black** — the dark *wallpaper*
artwork doing duty as the *foliage panel*, with no panel boundary, no
surround distinction (the promised wallpaper half-drop is indiscernible
— it is all one flat pattern), and no leaf depth anywhere. Against
ref-07's dense, lush, *green* foliage wall, this reads as a dark
botanical print in a dim room. The "Good Vibes" tube itself is good —
pink, legible, continuous — but at ~38% of frame width floating in a
black-brown field it cannot carry the scene. The caption's *"leaves go
deep green, and the sign's glow reflects off them"* describes leaves
that in the frame are mostly brown-black silhouettes. Builder's
"moody-dark" residual: confirmed, and it is not a mood, it is an
exposure and material failure.

**Required:** the panel must read as *leaves* — the denser foliage
artwork at materially higher brightness, plus procedural leaf clusters
standing proud of the surface for depth (the mechanism T7 lists first
and the frame doesn't show); exposure lifted until the wall reads
green before it reads dark; sign ≥45%. If the leaf wall cannot be made
to read as leaves, rename the scene honestly rather than captioning
foliage that isn't there.

## wave10-living-night-grade.png — REDO

Submitted as the evidence frame for the T8 grade pass on existing
scenes; it is instead the weakest frame of the round. A giant olive
slab-sofa fills the lower 60% (the Round 2 loveseat rebuild — cushions,
lamp, set dressing — is entirely out of frame), the wall above is a
brown gradient void, and the white BAKERY letters float small in the
top third with a generic amber blob behind them. The caption claims
*"the sign's own glow takes over the wall over the sofa — a nightlight
for the room"* — the sign is a face-lit channel sign, not a nightlight,
and the amber wash behind it matches nothing about the sign. No grade
is evidenced here: no falloff story, no warm direction, just brown.
(The BAKERY-in-a-living-room mismatch is a check-script artefact and
is *not* held against the frame; the emptiness is.)
**Required:** re-shoot at the Round-2 passed composition (sofa,
cushions, lamp in frame); the grade demonstrated by light behaviour,
not by a wall blob; copy corrected to what a face-lit sign actually
does to a wall.

## wave10-bakery-dusk-art.png — REDO

The Code2Image menu board **does** read inside the window (croissant,
items, prices — small but real), and the window card with it. That
integration is verified and credited. But as a frame this is a
**camera regression**: a tight, tilted crop — sign ~25% of width and
pushed high, awning slashing the middle, window amputated at the
bottom — where the Round-2 *passed* bakery-dusk was a full, level
storefront with the whole sign and whole bulbs. The caption claims
*"the sign becomes the brightest thing on the street"*; in the frame
the lit window and the wall wash are both brighter than the small
white sign. Do not let this framing anywhere near the passed one.
**Required:** re-shoot at the passed bakery-dusk framing with the art
in place; sign restored to brightest, or the caption rewritten.

## Script fonts in Step 1 font cards — UNJUDGED

No Wave 10 font-card screenshots were submitted (the only font-card
frame in `shots/` predates the script fonts). The script faces
themselves, as rendered in the bedroom/brick/greenery frames, are
legible and genuinely script — Sacramento's monoline reads as real
neon-flex calligraphy, which is the right call per BENCHMARK's own
physics note. But the cards are where a customer *chooses* the font,
and they have not been through this gate. **Submit them next round.**

## Builder's residuals — audited

| Builder claim | Critic's finding |
|---|---|
| Bedroom night warmer/brighter than ref-03; plum pillow cast | **Confirmed, and secondary.** The primary defects are the inverted tube luminance, the visible halo disc, the amber room cast, and the sign's 18% scale — none of which the residual names. |
| Greenery very dark | **Confirmed.** Plus the material failure (wallpaper ≠ leaf wall) the residual doesn't name. |
| Brick neon pale at distance (no bloom) | **Refuted.** The tube reads warm and legible. Brick's failure is texture flatness and composition, not the neon. Do not "fix" the tube and resubmit the same wall. |
| Studio chair occluded from three-quarter | **Confirmed and understated** — *both* chairs are absent from *both* studio frames. |
| 300 mm LUMI small in frame | **Confirmed.** True scale is not a defence: Present cameras fit to the sign everywhere else; the studio presets must too. |

## Root causes (new)

- **G — Fit-to-sign was not carried into the new scenes.** Rounds 2–4
  established fit-to-sign cameras for the old scenes. Every Wave 10
  scene shipped with set-framing cameras instead: signs at 18–40% of
  frame width against a benchmark where the sign is 45–60%. The
  camera work must be *derived from the sign's bounds* in every scene,
  new or old — no exceptions for "the room is the point." The room is
  the frame; the sign is the picture.
- **H — Glow drawn as shapes, not light.** A disc behind the bedroom
  sign, scallop pools over the studio sign, an amber blob behind the
  living sign: in each case a *rendered shape* stands in for light,
  and in each case it outshines or ignores the product. The discipline
  from §F stands: the emissive source is the brightest thing, washes
  are gradients with no visible edge, and pools sit below the sign.
- **I — The copy-versus-frame audit did not run on new copy.** Five
  false promises in nine frames ("the whole room glows its colour,"
  "two chairs," "the floor catches a little light," "the sign carries
  the room," "the brightest thing on the street"). This is Round 3's
  root cause returning in new scenes. The audit is a *standing section
  of the check scripts* — extend it to every Present caption, Wave 10
  scenes included, and make it fail the build.
- **J — Flat art asked to be material.** Code2Image art succeeds
  exactly where flat art belongs — framed prints (bedroom: genuinely
  good), the menu board, the window card — and fails where it is
  asked to be a *surface with relief*: the greenery panel, and beside
  it the procedural brick and the slab bedding. Surfaces need texture
  variation, relief, and light response; pictures need good art. Do
  not confuse the two budgets again.
- **K — Built is not framed.** The bedroom shelf/plush and the studio
  chairs exist in the scenes and are absent or amputated in the
  frames. A prop that isn't in the composition doesn't exist. Every
  scene's default camera must be checked against a dressing list:
  each promised prop fully in frame, or the promise and the prop both
  come out.

## What may be shown to Mario

**None of the nine Wave 10 frames.** The previously passed inventory
(13 frames, Rounds 2–5) stands untouched and remains showable. This
round's honest summary for Mario, when the fixes land: the script
fonts and the neon tube quality are real progress — the "Lucky" tube
and the gold LUMI letters prove the product renders — but the rooms
around them have not yet reached the rooms in his photographs, and
per his own gate, he sees them when they do.

## Passed frames list (Round 6)

- *(none)*

Re-submit with: bedroom night/day/tablet re-shot after the light and
camera rebuild; studio day/evening with chairs framed and pools
capped; brick with a material wall and a floor; greenery with a wall
that reads as leaves; living-grade at the passed composition;
bakery-art at the passed framing; Step 1 script font cards. Judge
them against the photographs again — that bar does not move.
