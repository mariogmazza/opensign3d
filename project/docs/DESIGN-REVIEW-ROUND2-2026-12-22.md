# Design Review — Round 2 — 2026-12-22
**Reviewer:** Design critic (UI / interior & set design / photography & cinematography / usability)
**Scope:** Wave 9 in-app presentation scenes (9 shots) + Wave 8 camera fixes (2 shots), re-review of Round 1 REDOs.
**Gate rule (Mario, standing, all projects):** nothing reaches Mario unless it passes this review. REDO = do not show.

Builder's claims were checked frame by frame, not taken on trust. Credit where earned: this round fixed real things. It did not fix the main one.

---

## Wave 9 — Present mode (in-app)

### 1. wave9app-bakery-day.png — **REDO**
Round 1 fixes verified: windows are now dark glass with shelf silhouettes and hanging lamps behind them (§B done), the noon glow is gone — letters are flat coloured plastic, as physics requires (§F done), dead sky is gone, and the fake door is out of frame. What remains is the sign itself.
1. **The sign washes into the wall.** White letters on cream brick at ~28% of frame width — in daylight the hero of the scene is the awning, not the sign. This is a "present your sign" feature; the default Day camera must move in until the sign is ≥45% of frame width, and the letters need the contact shadow / edge shading a real acrylic letter throws on brick so white-on-cream reads as an object, not a watermark.
2. Everything else in frame is presentable. This is a one-fix redo: framing + letter contrast.

### 2. wave9app-bakery-dusk.png — **PASS**
The Round 1 money shot now earns it. Centre blowout is gone — the glow is a soft spill on brick with no clipped core and no visible halo edge (§F done). Windows are a genuine second light source: warm glass, shelf silhouettes, pendant globes. The sign is the brightest thing in frame and the eye lands on it first, which is what a dusk hero needs. Non-blocking polish: the copy's "string lights come on" still describes something I cannot clearly find in frame (the visible globes are the interior pendants) — when the long-sign framing is fixed, audit this line against the frame or drop it (§E residue, not a hold).

### 3. wave9app-living-night.png — **REDO**
Sofa is fixed — two seat cushions, two back cushions, seams read (§C credit). The halo disc edge is gone; the light pool feathers into the wall (§F credit). Two Round 1 problems survive in new clothes:
1. **The floor lamp is still clipped.** The shade's left side is cut by the frame edge — the same amputation as Round 1, a few percent less severe. The lamp is the room's light source; it is fully in frame or it is out of the set. Move it in ~10% or pull the camera right.
2. **"Night" renders as evening.** The wall is bright warm beige, the room fully readable — this is 7 pm with a lamp on, not night. The builder admits this. Either deepen the night grade (ambient down until the sign and lamp are clearly the only light sources) or relabel the mode "Evening." A Night button that shows evening is a copy/render mismatch (§E).
3. The throw cushion stands on the seat like an upright slab — see image 8, same defect, worse. One fix covers both frames: cushion lies/leans at an angle with a soft top edge, or remove it.

### 4. wave9app-bar-night.png — **PASS**
Every Round 1 bar fix is verifiably done: bottles have necks, shoulders and height variation in loose clusters (§C done); stools have disc bases and footrings and stand in a warm pool on the floor; the counter front is a lit wood band, not a black void (§B done); the glitter wall is gone — the wall is quiet and the sign is loud (§F done). Copy audit passes: pendants do pool warm light on the counter, shelves are moody. Non-blocking note: the sign is small in a wide establishing frame (~16% of width) — acceptable here because it is centred, lit, and the only text in the room; if the hero-framing fix (Pattern §A) touches this scene, nudge the default camera in slightly, do not re-stage it.

### 5. wave9app-playroom-day.png — **REDO**
The error-chair is gone and the desk lamp is now a believable angled task lamp (§C credit). The room that remains is an empty wall with a desk under it.
1. **The copy promises what the frame doesn't show (§E, direct hit).** "…homework-and-games desk under it, shelves of books beside it" — there are no shelves and no books anywhere in this frame. Either build the shelf run with books inside the frame, as the copy says, or rewrite the copy to describe the room that exists. Copy is audited against the final frame, always.
2. **A desk with a monitor and no chair reads as abandoned, not tidy.** Deleting the broken chair was the right instinct; leaving nothing was not. Add one simple, complete seating prop (stool or a plain chair, slight angle) or crop the desk lower in frame so its emptiness isn't the subject.
3. **Sign is high, small (~30%), and alone on a vast blank wall.** Tighten the default camera: sign ≥45% of frame width, desk in the lower third. Right now neither sign nor room is the hero — the wall is.

### 6. wave9app-long-sign.png — **REDO**
1. **The default camera crops the user's sign.** "GRAND BAKERY EMPORIUM" runs off the right edge of the frame — EMPORIUM is cut mid-word, and the G at the left is at the frame edge. A presentation view that amputates the product it exists to present fails on its one job, however nice the windows look (and they do — interiors and dusk glow verified again here). The default framing must be fit-to-sign: camera distance computed from the sign's real width so the whole sign is inside the frame with a small margin, for any sign width. Three-quarter angle is fine; cropping is not.
2. After fit-to-sign, re-shoot this frame: a long sign will sit smaller relative to the shop, which is honest — but the whole word must be visible.

### 7. wave9app-small-sign.png — **REDO** (weakest frame in the set)
The builder flagged the half-cropped lamp. The lamp is the least of it.
1. **The camera is at a Dutch angle and the sign is marooned in the top-right corner** at ~16% of frame width, italic, floating over empty wall while a sofa fills the bottom diagonally. For a desk-size sign the camera must do the opposite of this: level, close, sign centred and ≥40% of frame width. Small signs need the closest cameras, not the widest.
2. **Lamp half-cropped at the left edge** (builder-flagged, confirmed) and the picture frame is cropped at the top-left corner — two edge amputations in one frame. Props are in or out.
3. The dark unlit wedge in the top-left corner of the stage (also visible in both living-room frames) reads as a rendering artifact, not a room corner. Light it, angle it out of the default frame, or remove the geometry.

### 8. wave9app-bakery-dusk-tablet.png — **PASS**
Same scene on the tablet canvas, and it holds up at size: windows with shelves and pendants read clearly, glow is soft with no blowout, brick fills the frame with no dead area, UI chrome is clean and the full camera-preset row is visible. This is the frame that proves the dusk recipe works. Non-blocking: sign is ~22% of the wider frame — acceptable at tablet size where the whole storefront is the context; no change requested.

### 9. wave9app-living-night-tablet.png — **REDO**
The tablet canvas exposes what the phone crop hid:
1. **The throw cushion is a rectangular slab standing on end on the seat.** At this size it reads as a book or a box, not a cushion — the single most "tech demo" object in the round. Fix with image 3 (shared sofa fix): angled, soft-edged, or removed.
2. **Lampshade cropped at the left edge, again** — and the orange picture frame floats high with dead wall under it. The left third of this set is not composed; it's leftover.
3. **Dark navy wedge in the top-left corner** of the stage — unlit geometry showing as a hard diagonal. See image 7, fix 3; one fix covers all three frames.
4. Sign is ~20% of frame width over a large empty wall (Pattern §A). After the sofa/lamp fixes, tighten the default three-quarter framing.

---

## Wave 8 — Camera fixes

### 10. wave8fix-step2-wall250-phone.png — **REDO**
The camera fix itself is verified: the wall stands up, the door is a door (frame, handle, head height), the person stands at true height beside it — Round 1's "floor with decals" is gone, and the UI/captions remain sound. One defect keeps it back:
1. **The sign renders as a ghost.** BAKERY on the wall is pale, washed, semi-transparent-looking — a watermark, not a physical sign. In every other view these letters are solid objects; here a first-time user will read their sign as see-through. Render the sign in this view at the same opacity and colour saturation as the "Just the sign" view, with a slight contact shadow on the wall. The view exists to judge the sign's size — the sign has to look like itself.

### 11. wave8fix-step3-inside-letter-phone.png — **PASS**
All three Round 1 fixes verified: the letter assembly now fills ~75% of the stage width (builder's figure checks out), the hint pill sits in the stage's top corner with nothing parked on the workpiece, and the lifted face — lift halved, aligned over the shell's footprint — now reads as the letter's own T-shaped lid, tethered to the shell below it, not a stray slab. The strip sample runs along the bottom clear of the chrome. This screen may be shown.

---

## Builder's flags — judged

- **Neon as glow-point trail, not a tube:** NOT VERIFIED — and that is a finding in itself. Not one of the 11 frames shows a neon-mode sign (every frame's sign is a front-lit BAKERY or the small DESK), so the claim cannot be checked and the bar scene — named "neon night" — is demonstrated with a non-neon sign. Round 3 must include a neon-mode frame. The reasoning (kernel path data can't support an honest tube) is sound and the honesty is appreciated; an honest point-trail still has to be seen before it passes.
- **Small-sign lamp crop:** confirmed, and understated — the whole frame fails composition (image 7).
- **Living "night" reads as evening:** confirmed (image 3, fix 2).
- **Step 2 wall "stands up" into an elevation:** confirmed and correct — that was the fix. The residual defect there is the ghost sign, not the camera (image 10).
- **Step 3 at ~75%, lift halved, pill moved:** confirmed on all three counts (image 11).

---

## Round 1 root causes — status

| # | Root cause | Status | Evidence |
|---|---|---|---|
| §A | Cameras frame sets, not subjects | **PARTIALLY resolved** | Dead sky/void is eliminated in all 11 frames — real progress. But the hero-size half of the rule is unmet almost everywhere: signs sit at ~16–30% of frame width (bar, living, playroom, day bakery), the long sign is cropped by its own presentation camera (img 6), and the small sign is exiled to a corner (img 7). One systematic fix remains: default camera distance derived from sign width — fit the whole sign, sign ≥40–45% of frame width, set dressing fills what's left. |
| §B | Flat emissive panels instead of places | **RESOLVED** | Bakery windows have interiors day and dusk (imgs 1, 2, 6, 8); bar counter front is a lit material band (img 4). No large flat bright panel survives in the set. |
| §C | Props at primitive stage | **PARTIALLY resolved** | Bottles, stools, sofa cushions, task lamp: fixed and credited (imgs 3, 4, 5). Still primitive or wrong: the throw cushion is an upright slab in both living frames (imgs 3, 9); the playroom chair was deleted rather than solved, leaving the desk abandoned (img 5); the floor lamp is still edge-cropped in three frames (imgs 3, 7, 9). |
| §D | Chrome collides with content | **RESOLVED** | The hint pill docks at the stage's top corner in all 11 frames and is never under the caption card; the Step 3 pill no longer touches the workpiece (img 11). Minor, non-blocking: horizontally scrolling chip rows clip labels mid-word at the right edge ("Shop st…", "From the stre…") — a fade edge on the scroll row would close this properly. |
| §E | Copy promises what the render doesn't show | **PARTIALLY resolved** | Bar and dusk copy now match their frames (imgs 2, 4). Still promising undelivered goods: playroom's "shelves of books" that don't exist (img 5); bakery dusk's "string lights" that can't be found (img 2, polish); a "Night" mode that renders evening (img 3). Copy audit happens against the final frame — it still isn't happening before delivery. |
| §F | No shared glow discipline | **RESOLVED** | No centre blowout in any dusk frame (imgs 2, 6, 8); no visible halo-disc edge in the living room (imgs 3, 9); zero daylight glow in Day mode (img 1). The shared recipe exists and works. (Neon trail rendering untested — see flags.) |

Score: 3 resolved, 3 partially, 0 untouched. The remaining work concentrates in one place — §A hero framing — plus the sofa/lamp details and the copy audit.

---

## Gate summary

| Image | Verdict |
|---|---|
| wave9app-bakery-day | REDO (sign washes into brick; hero framing) |
| wave9app-bakery-dusk | **PASS — may be shown** |
| wave9app-living-night | REDO (lamp still clipped; "Night" is evening; cushion slab) |
| wave9app-bar-night | **PASS — may be shown** |
| wave9app-playroom-day | REDO (copy promises missing shelves; no chair; sign small) |
| wave9app-long-sign | REDO (default camera crops the sign itself) |
| wave9app-small-sign | REDO (Dutch angle; sign in corner; two cropped props) |
| wave9app-bakery-dusk-tablet | **PASS — may be shown** |
| wave9app-living-night-tablet | REDO (cushion slab; lamp crop; unlit corner wedge) |
| wave8fix-step2-wall250 | REDO (camera fixed; sign renders as a ghost) |
| wave8fix-step3-inside-letter | **PASS — may be shown** |

**4 of 11 pass.** Mario may see exactly these four: `wave9app-bakery-dusk.png`, `wave9app-bakery-dusk-tablet.png`, `wave9app-bar-night.png`, `wave8fix-step3-inside-letter-phone.png`. (Round 1's PASS, wave8a-step6-build-half-tablet, still stands.) The other seven go back: one systematic camera fix (fit-to-sign, hero ≥40–45%) clears most of them, the sofa cushion and lamp placement clear the living room, the playroom needs its shelves built or its copy rewritten, Step 2 needs its sign rendered solid — and Round 3 must include a neon-mode frame, because the one mode this app is named for has still never been shown to the gate.
