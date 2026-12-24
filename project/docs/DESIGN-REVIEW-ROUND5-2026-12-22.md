# Design Review — Round 5 — 2026-12-22
**Reviewer:** Design critic (UI / interior & set design / photography & cinematography / usability)
**Scope:** Re-review of 5 re-shot frames: bakery-dusk (phone + tablet, re-verification against the Round 2 pass), playroom-day, bar-neon, Step 2 wall — plus the escalated chip-clipping item, now a formal finding.
**Gate rule (Mario, standing, all projects):** nothing reaches Mario unless it passes this review. REDO = do not show.

Builder's claims were verified against the frames, as always. Four of the five hold. The fifth — the chip fade — does not: the labels are still being sliced, whatever the code says. Details below.

---

## The headline question: do the dusk frames restore the Round 2 pass?

**YES.** Both re-shots are the passed framing, not a third variant. Verified in frame, phone and tablet alike: the three-quarter shop camera from the passed bakery-day family; windows in frame with lit interiors (shelves, bottle silhouettes, hanging bulbs) acting as the second light source; string bulbs whole under the awning, none amputated at an edge; the sign lit, legible, and the brightest thing on the wall; and no black wedge beyond the small corner sky triangle at top-left — the same triangle the passed bakery-day frame carries, so it is a property of the passed framing, not a regression. The copy is true in both frames: windows warm up (they're lit), string lights come on (they're visible), the sign becomes the brightest thing on the street (it is). Round 4's re-verification failure is closed. These two frames join the passed archive under the new guard — and the guard itself is noted with approval: a passed-frame archive with md5 verification and restore-before-exit is exactly the process fix Round 4 demanded, and it has already caught one overwrite attempt. That is how a gate is supposed to work.

---

## Per-frame verdicts

### 1. wave9app-bakery-dusk.png — **PASS** (restores the Round 2 pass)
As above. Windows + interiors in frame, bulbs whole, sign lit and first, copy true, corner triangle within the passed frame's own tolerance. The Round 4 tight-crop regression is gone. **Cleared to show, and to archive as passed.**

### 2. wave9app-bakery-dusk-tablet.png — **PASS** (restores the Round 2 pass)
Same verification on the bigger canvas: shop in frame at dusk, two string bulbs whole under the awning, window interiors lit with shelves and bottles, sign centred and glowing at ~30% of width (in family with the other passed storefront frames). No brick-field, no amputated bulbs — the two Round 4 defects are dead. **Cleared to show, and to archive as passed.**

### 3. wave9app-playroom-day.png — **PASS**
The Round 4 fix is verified in frame: BAKERY now carries the navy edge and contact shadow and reads instantly at full frame — solid letters on the wall, not a watermark. The walls receive the day light and shadow (desk shadow lands, the grade is directional, not flat), and the room holds together: chair reads (orange seat, four legs, in front of the desk), monitor has content, lamp, books, shelf. Copy is true — bright wall, desk under it, shelves of books beside it, all present. The sign is modest on its wall, but it is legible and it is an object; that was the defect, and it's fixed. **Cleared to show.**

### 4. wave9app-bar-neon.png — **PASS** (with a non-blocking note)
Copy audit, verified line by line against this frame: "Lights down" ✓ (the scene is dark). "The shelves go moody" ✓. "The bottles fade to silhouettes" ✓ — two shelf rows of necked bottles reading as silhouettes, exactly as written. "The sign runs the room" ✓ — the coral OPEN tube is the only real light in the frame and the eye goes nowhere else. No pendants are promised; none are needed. The Round 4 copy defect — four rounds old — is closed, and the neon itself remains what Round 4 ruled it: a continuous tube, letters resolving first. This frame may ship with this copy.
- *Non-blocking note:* the composition is still darker and looser than bar-night — the sign sits at ~25% of width and the lower frame is near-black. It reads as a moody bar, not a broken one, so it does not block; but if the camera ever gets its nudge in toward the bar-night framing, take it.

### 5. wave8fix-step2-wall250-phone.png — **PASS** (fourth round on this item — closed)
Judge the frame, not the luminance numbers — and the frame is changed. The wall is a full step deeper (tan, no longer cream-on-cream), and the letters now separate from it: BAKERY reads instantly at full frame, at arm's length, with a soft contact shadow seating the letters on the wall. Round 4's fix was disjunctive — the Present material treatment *or* a deeper wall value until white letters separate — and the builder took the second branch and landed it. The letters are flatter than the Present views (no navy edge), but this is a scale diagram that labels itself "Preview — for scale," and the defect was never flatness; it was illegibility. That is fixed. Door (warm, reads well), person, chips, and copy all hold, and the Round 2 camera fix stands. **Cleared to show. This item does not come back a fifth time.**

---

## Formal finding — chip-row label clipping: **NOT CLOSED**

Escalated in Round 4, now a finding on the evidence of this round's own frames. The claim was nowrap + an edge-fade mask so labels fade instead of slicing mid-word. In the frames, they still slice:

1. **bakery-dusk (phone):** scene row cuts at "Shop st…" at the right edge; camera row cuts at "From the stre…" — hard vertical slices through live text, no visible gradient.
2. **playroom-day:** a chip sliver at the right edge is cut through a letterform; camera row cuts at "Clos…" mid-word.
3. **bar-neon:** scene row cuts through the "Bakery" chip at the right edge; camera row cuts at "From the doo…" mid-word.

If a fade mask exists in code, it is doing no visible work at the frame edge in any of these frames — the last visible chip is amputated, not dissolved. This is the same defect photographed in Round 2, noted in Rounds 3 and 4, and claimed fixed in Round 5. Fix it so the *rendered frame* shows it: the row's right edge must dissolve the outgoing chip into the background (a real gradient over the last ~24–32px of the row), or the row must snap so no chip sits half-in at rest. Verify it the way this gate does — in a still frame, not in the CSS. **Scope of the block:** this finding does not pull back the five frames above — the clipping sits in chrome, not in the scenes, and those frames pass on their merits. But it is now a standing finding against the app chrome: it must be fixed and re-verified in frame before the *next* round of new screens is presented as finished, and it should not survive a sixth round.

---

## Gate summary

| Image | Verdict |
|---|---|
| wave9app-bakery-dusk | **PASS — restores the Round 2 pass; archive as passed** |
| wave9app-bakery-dusk-tablet | **PASS — restores the Round 2 pass; archive as passed** |
| wave9app-playroom-day | **PASS** (sign legible — edge + contact shadow verified) |
| wave9app-bar-neon | **PASS** (copy now true to the frame; neon stands; framing note non-blocking) |
| wave8fix-step2-wall250 | **PASS** (letters separate on the deepened wall; item closed after four rounds) |
| Chip-row clipping (cross-frame) | **FINDING — NOT CLOSED**: mid-word slicing still visible in 3 of 5 frames; fix must be verified in a still frame |

**5 of 5 frames pass.** Every scene and screen that has ever failed this gate has now passed it. The only open item is chrome, not content: the chip-row clipping, formally a finding as of this round.

**Mario may see (full passed inventory, all rounds):**
- Round 1: wave8a-step6-build-half-tablet
- Round 2 (standing): wave9app-bar-night (re-verified Round 4)
- Round 3: wave8c-step3-inside-letter-phone
- Round 4: wave9app-bakery-day, wave9app-living-night, wave9app-living-night-tablet, wave9app-long-sign, wave9app-small-sign
- Round 5: wave9app-bakery-dusk, wave9app-bakery-dusk-tablet, wave9app-playroom-day, wave9app-bar-neon, wave8fix-step2-wall250-phone

**13 frames cleared.** With the dusk pair restored and archived under the md5 guard, the lost-frame incident is fully closed: what Mario saw in Round 2 is again what the files contain. Nothing in this round is held back. The chip-clipping finding goes to the builder as the one open item — fix it, prove it in a frame, and it closes without another full round.

## Round 5 addendum — chip finding

**VERDICT: FINDING CLOSED.** The chip-edge finding does not survive Round 5.

Verified in frame (full frames + zoom crops: `wave9app-chipfix-bakery-dusk.png`, `wave9app-chipfix-bakery-dusk-toprow.png`, `wave9app-chipfix-bakery-dusk-ctlrows.png`, `wave9app-chipfix-bar-neon.png`, `wave9app-chipfix-bar-neon-toprow.png`, `wave9app-chipfix-step2-wall.png`):

1. **Still frames now show the dissolve.** In the bakery top-row crop, "Shop st…" loses opacity progressively — letterforms and chip border wash into the background together. Same in the bakery camera row ("From the stre…") and both bar rows ("Bakery…", "From the doo…"). No hard vertical slice anywhere in any of the six frames. The builder's root cause (mask percentages resolving against the 998px content width instead of the 262px visible box) explains why the Round-5 fade sat off-screen; the painted overlays pinned to the visible edges do the job the mask never did.
2. **Fade appears only where a row truly overflows.** The fitting "Dusk / Spin off" row shows no fade — both chips rest whole and crisp. Step-stage rows wrap instead of scrolling (step2-wall frame: "Just the sign / On a wall / On the bed / The back" all whole across two rows, no overlay, nothing sliced).
3. **No collateral damage.** Overlay tint matches the page background with no visible band or seam in either Present frame; every fully-in-view chip ("Bakery storefront," "Bar — neon night," "Three-quarter," "Front") stays fully legible — the wash touches only the chip genuinely running off the row.

**Mario may see the chipfix frames.** All Round 5 items, content and chrome, are now closed.
