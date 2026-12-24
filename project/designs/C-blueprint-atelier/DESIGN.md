# Design Direction C — Blueprint Atelier

OpenSign3D v2 · clean-sheet concept prototype · `index.html` (self-contained)

## Palette

| Role | Hex | Use |
|---|---|---|
| Blueprint deep | `#06204A` | App background, darkest field |
| Blueprint | `#0A2C63` | Plates, dimension-label backing |
| Panel blue | `#0D3577` | Raised elements, strip body |
| Line work | `#EAF4FF` | Primary strokes, letter outlines, headings |
| Drafting cyan | `#3FD6FF` | Dimensions, callouts, primary actions, selection |
| Soft ink | `#B9D6F7` | Secondary text, notes |
| Pencil amber | `#FFD98A` | Cut lines, warnings, LED glow |
| Check green | `#5DF0A5` | Passed checks, completed steps |
| Grid line | `rgba(130,185,255,.16)` | The graph-paper field under everything |

Background is a true drafting sheet: deep blue with a fine 20–24 px grid and a
second, offset dashed plate edge on key drawings.

## Type

- **Archivo** (Google Fonts) — display and UI. Heavy weights, wide letter
  spacing, small-caps labels: the voice of a title block.
- **IBM Plex Mono** — every number in the product. Dimensions, part numbers,
  bed sizes, wattages. Numerals are data, and data is mono: `486 MM`,
  `DIFFUSION 62 MM`, `PART 03 · QTY 6`.
- Labels follow drafting convention: `FIG. 2 — BED PLATE, TOP VIEW`,
  `DWG NO. OS3D-2026-C`, `SECTION A–A′`, `DO NOT SCALE`.

## The 3 ideas that make this direction distinct

1. **The drawing IS the interface.** There are no settings forms. The sign is
   always on screen as a dimensioned drawing — front elevation on the landing,
   bed plate in Step 2, section view in Step 3 — and you edit it by tapping
   the dimension itself (tap `150 MM ✎` on the height dimension and a stepper
   opens). Every state change redraws the sheet and recomputes the numbers,
   so what you see is literally what will be printed.

2. **Drafting conventions replace app chrome.** Steps are *sheets* (Sheet 1
   of 6). Pieces are *figures* with numbered balloons ①–⑥. Cuts are dashed
   amber lines, connectors are dovetail glyphs on the seam, the parts list is
   a *drawing index* (Part / Description / Qty / Material). A beginner learns
   one visual language on screen 1 and it never changes — the exported pack
   (assembly drawing, wiring diagram) speaks the same language on paper.

3. **Precision that reassures instead of intimidating.** The technical look
   is carried by friendly, plain-language callouts with a draftsman's stamp:
   "✓ Drafter's check passed — strip spacing 30 MM vs. diffusion 62 MM, the
   glow fully blends." Every guardrail (oversize, hot spots, stroke too
   narrow) appears as a note *on the drawing, at the place it matters*, with
   the fix already drawn in — never as an error dialog.

## How it stays beginner-friendly despite the technical look

- **One decision per sheet, six sheets total.** Words → Size → Light →
  Place → Look → Print. The bottom bar is a title block, not a menu: six
  numbered chips, Back always free, Next always ≥52 px, all targets ≥48 px.
- **Defaults are pre-drawn.** The printer bed, the LED depth, the cut plan
  are already chosen sensibly; the user confirms a drawing instead of
  configuring parameters.
- **Mistakes are impossible, not punished.** Oversize doesn't error — it
  redraws with cut lines and numbered pieces. Wrong choices are blocked at
  the sheet where they're drawn, with the correction shown, not described.
- **The jargon is translated in place.** Every technical term carries its
  plain meaning next to it ("Diffusion 62 MM — the gap that lets the glow
  spread evenly"), in the same mono voice, so the precision reads as care.
- **Touch and stylus native.** Dimensions, plates and pieces are the tap
  targets — big, drawn objects, not list rows. A pencil is the natural tool
  of this world, so pen input feels like marking up a drawing, not fighting
  a form.

## Prototype notes

- `index.html` is self-contained (Google Fonts only). Screens: Landing,
  Step 1 Words, Step 2 Size & printer (live oversize/cut state), Step 3
  Light (section view with day/night toggle), Step 6 Print & build
  (drawing index + build cards). Steps 4–5 open as honest "sheet in draft"
  placeholders in the same language.
- Landing input redraws the dimensioned hero live; Step 2's height
  dimension is tappable with a working stepper.
- Frame toggle switches the device plate between 390×844 and 820×1180;
  `phone.png` / `tablet.png` are the landing sheet at those sizes.
