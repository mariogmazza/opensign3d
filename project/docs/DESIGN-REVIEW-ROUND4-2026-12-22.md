# Design Review — Round 4 — 2026-12-22
**Reviewer:** Design critic (UI / interior & set design / photography & cinematography / usability)
**Scope:** Re-review of the 8 Round 3 REDOs + re-verification of the 3 incident frames (bakery-dusk phone/tablet, bar-night) whose Round 2 byte-exact backups were lost.
**Gate rule (Mario, standing, all projects):** nothing reaches Mario unless it passes this review. REDO = do not show.

Builder's claims were verified frame by frame, as always. Most of them hold this round — the copy audit is real, the living room is rebuilt, the long sign glows. Two claims do not survive contact with the frames: the Step 2 "frontal fill," and the incident claim that the re-shot dusk frames reproduce what passed in Round 2. They do not. Details below.

---

## The two questions I was asked, answered first

### Neon: **NEON TUBE — the concept defect is RESOLVED.**
In `wave9app-bar-neon.png` the eye resolves the letterforms first and the coral strokes read as one continuous line of light through dark letter bodies — the opposite of Round 3, where the dots resolved first. Whatever the builder changed (raw path points vs. the stride cap), the eye test is the test, and it passes: this is a neon sign, not a marquee. The mode may ship labelled "neon." (The frame itself still fails on copy/scene grounds — see §7.)

### Small-sign impossibility claim: **ACCEPTED.**
The builder declared `wave9app-small-sign.png` their weakest frame and argued that at a 21 cm sign's fit distance, a whole sofa *and* a 40% sign is geometrically impossible. The frame backs them: sign centred at ~40% of width, glow pool on the wall, and the sofa's top line present as a band at the bottom of frame — and the copy now says only what the frame shows ("glows over the sofa," and the sofa's top line is there). The crop works as a presentation: hero sign, one true room cue, no promises the frame can't keep. The green band reads abstract for half a second until the copy lands it — acceptable. Claim accepted, frame passes (§6).

---

## Per-frame verdicts — the 8 re-shot Round 3 frames

### 1. wave9app-bakery-day.png — **PASS**
Round 3's overshoot is corrected. Verified in frame: pulled back to sign ≈48% of width, window tops and glass back in frame (hanging bulbs and bottle silhouettes visible behind the glass), roofline band at top-left gone, sign unlit in daylight (honest), letters carry edge shading and contact shadow on the brick. Copy matches the frame. Non-blocking note: the awning takes the entire lower half — it's a storefront truth, not a defect.

### 2. wave9app-living-night.png — **PASS**
Both Round 3 fixes verified. (a) Copy reconciled: "the sign's own glow takes over the wall over the sofa — a nightlight for the room" — no lamp is promised and none is needed. (b) The sofa is rebuilt as a loveseat: both arms in frame, two seat cushions, two back cushions — it reads as a sofa at a glance, not slabs. Night grade and glow pool hold. Non-blocking note: still a low-poly sofa, but it *reads*, which was the standard.

### 3. wave9app-living-night-tablet.png — **PASS**
Same two fixes, verified on the bigger canvas: loveseat whole with both arms, sign whole at ~40%, lamp copy gone, warm pool on the left wall now has the sign's glow as its explanation. The wall field is large but it's a night scene and the composition breathes. Passes.

### 4. wave9app-playroom-day.png — **REDO** (polish-level, one fix)
The builder's chair claim is TRUE this time: the chair/stool sits in front of the desk, orange seat and four legs, reads instantly — Round 3's illegible-prop defect is dead. Books, shelf, monitor (now with screen content and a proper reflection) all hold, and the copy is true. One defect remains, and it's the hero:
1. **The sign is nearly illegible.** BAKERY renders as pale outline letters on a pale wall — no edge shading, no contact shadow, none of the depth the same letters carry in bakery-day. In a daytime scene the unlit sign still has to read as an object; here it reads as a watermark. Fix: give the playroom's day lighting the same letter treatment as bakery-day (navy edge + soft contact shadow). One material/lighting fix, re-shoot, done.

### 5. wave9app-long-sign.png — **PASS**
Both Round 3 fixes verified: the dead sky band is trimmed to a thin roofline strip, and the sign now glows at dusk — luminous letters with a concentrated halo, whole sign in frame at a natural angle. The windows are warm and bright, but the sign is lit and reads first among the lettering on the street; the copy's "brightest thing" line is close enough to the frame to stand (the string bulbs it mentions are visible in the windows). Passes.

### 6. wave9app-small-sign.png — **PASS**
See the ruling above. Framing, copy, and honesty all hold: sign ~40% centred, level camera, glow pool, sofa top-line in frame, no lamp promised. The builder's self-declared weakest frame passes — because they declared the constraint and composed within it instead of cropping the room away and hoping.

### 7. wave9app-bar-neon.png — **REDO** (polish-level — neon resolved, copy/scene not)
The neon itself passes (§above) and the set is partly restored: bottles are necked silhouettes again, in two shelf groups. But the frame around the sign still fails the audit the builder says is now standing:
1. **Copy still promises what the frame doesn't show — fourth round, same defect class.** "The pendants pool warm light on the counter": there are no pendants in frame and no pooled light visible — the counter is a near-black band and the bottom third of the frame is void. The builder's caveat (pendants can't enter a sign-first frame; the pooled light is the evidence) is **rejected**: in this frame there is no readable pool of light on any counter. Compare their own bar-night frame, where the counter is warm, present, and the same sentence is true. Fix, either direction: change this scene's copy to match this frame (drop the pendant line; the sign running the room is the story), or stage the counter with a visible warm pool as in bar-night. Copy is cheaper.
2. Sign sits at ~30% of frame width with dead black above the shelves — after the copy fix, nudge the camera in toward the bar-night composition.

### 8. wave8fix-step2-wall250-phone.png — **REDO** (polish-level, third round on the same defect)
The claim was a frontal fill light making the letters full-saturation. The frame does not show it: BAKERY still renders pale and desaturated on the cream wall, with none of the navy edge and depth the same sign carries in every Present view — a washed letter, now with a shadow and a fill that washed it further. The door warmed up (verified, it reads well now), the person and UI are sound, the camera fix from Round 2 still holds. One fix remains, unchanged since Round 2: render the sign in this view with the same material treatment as the Present views — navy edge, depth, full value contrast against the wall — or deepen the wall's value behind the sign until white letters separate from it. Do not re-shoot until the letters read at arm's length.

---

## Re-verification of the 3 incident frames

The builder states the rendering code paths were left byte-identical and the deterministic pipeline reproduces the passed frames visually. **That claim is rejected for the two bakery-dusk frames, on the evidence of the frames themselves.** Whatever the pipeline now produces, it is not what passed in Round 2 — and in this gate, the frame in hand is the only evidence that counts.

### 9. wave9app-bakery-dusk.png — **REDO — does NOT meet the Round 2 PASS standard as it now stands**
The current frame is the tight pre-fix crop: brick and awning only, no windows, no glass — while its own copy says "the windows warm up, the string lights come on." There are no windows in this frame to warm up. A black diagonal wedge sits at the top-left (the roofline artifact species, back again). The Round 2 pass had the shop in frame at dusk; this does not. Note the internal inconsistency: this round's bakery-*day* frame has the windows — the dusk re-shot was taken with a materially different, tighter framing than the day frame of the same scene, which is not what "byte-identical reproduction" means.

### 10. wave9app-bakery-dusk-tablet.png — **REDO — does NOT meet the Round 2 PASS standard as it now stands**
Worse than the phone frame: a vast brick field, sign at ~35%, the awning as a band across the bottom, and two string-bulb discs amputated at the frame's bottom edge — the edge-amputation defect, in a frame whose copy promises windows and string lights that are otherwise absent. This is not the frame that passed Round 2.

### 11. wave9app-bar-night.png — **PASS — re-verified, stands**
This one does reproduce the Round 2 standard: necked bottle silhouettes on moody shelves, the warm counter front present and lit across the lower third (the pendant sentence is true here — the counter carries the pooled warmth), sign glowing and running the room. Sign is ~30% of width — noted in earlier rounds, non-blocking. **What Mario saw stands.**

**On what Mario already saw:** the Round 2 versions of bakery-dusk (phone + tablet) that Mario was shown were genuinely passed frames — that showing was legitimate and nothing about it is retracted. But the files as they stand today are regressed re-shots, not those frames. Until the dusk scene is re-shot at the framing that passed (windows in frame, as in this round's bakery-day, with the dusk grade), the current bakery-dusk files must not be shown again or shipped as "the passed frames." The builder's reproduction claim should be treated as disproven and the lost-backup process fixed before the next incident, not after.

---

## Carried note (non-blocking, third round running)
Horizontally scrolling chip rows still clip labels mid-word at the right edge in most frames ("Shop st…", "From the stre…", "Close…"). It has survived three rounds as a note. Next round it becomes a finding if still present — a fade edge costs an afternoon at most.

---

## Gate summary

| Image | Verdict |
|---|---|
| wave9app-bakery-day | **PASS** |
| wave9app-living-night | **PASS** |
| wave9app-living-night-tablet | **PASS** |
| wave9app-playroom-day | REDO (polish: sign illegible — pale outline letters on pale wall; restore letter edge/shadow) |
| wave9app-long-sign | **PASS** |
| wave9app-small-sign | **PASS** (impossibility claim accepted; crop works, copy true) |
| wave9app-bar-neon | REDO (polish: **neon question RESOLVED — continuous tube**; but pendant/counter copy still false in this frame, bottom third void) |
| wave8fix-step2-wall250 | REDO (polish: sign still washed on cream — third round; full material treatment or deeper wall value) |
| wave9app-bakery-dusk (incident re-verify) | REDO — **re-verification FAILED**: tight crop, no windows, copy false; not the frame that passed Round 2 |
| wave9app-bakery-dusk-tablet (incident re-verify) | REDO — **re-verification FAILED**: brick field, bulbs amputated at frame edge; not the frame that passed Round 2 |
| wave9app-bar-night (incident re-verify) | **PASS — re-verified**: reproduces the Round 2 standard; what Mario saw stands |

**5 of 8 re-shot frames pass, plus 1 of 3 incident frames re-verified.** The Round 3 concept defect (neon) is dead, the copy audit is real in four scenes, and the living room is a room. What remains: three polish REDOs (playroom sign legibility, bar-neon copy, Step 2 sign material — each one bounded fix) and one process failure: the two bakery-dusk re-shots regressed from the passed framing while claiming to reproduce it.

**Mario may see:** wave9app-bakery-day, wave9app-living-night, wave9app-living-night-tablet, wave9app-long-sign, wave9app-small-sign, wave9app-bar-night (re-verified) — plus the still-standing earlier passes (step6 assembly, step3 inside-letter).
**Mario may NOT see:** wave9app-playroom-day, wave9app-bar-neon, wave8fix-step2-wall250, and the current files of wave9app-bakery-dusk / wave9app-bakery-dusk-tablet. What he saw of bakery-dusk in Round 2 was a genuinely passed frame and that stands — but these re-shots are not that frame, and they go back for a re-shoot at the passed framing before they are shown or shipped as such.
