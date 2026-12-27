# Direction A — NEON WORKSHOP

A sign shop at night. The app is dark like a workshop after hours, and the
only thing lit is the sign you're making — it glows on screen the way it
will glow on the wall.

## Palette

| Role | Hex | Use |
|---|---|---|
| Workshop black | `#0B0D10` | App background, device canvas |
| Coal panel | `#15181D` / `#1B1F26` | Cards and sheets (never side panels) |
| Hairline | `#262B34` | Card borders, dividers |
| Neon amber | `#FFB02E` (hot `#FF9E1B`, soft `#FFD27A`) | Primary accent, primary buttons, the sign's glow |
| Electric cyan | `#22D3EE` (hot `#00E5FF`) | Secondary accent: seams, measurements, technical callouts |
| Warm white | `#FFF6E5` | Lit face colour, primary text |
| Dim steel | `#9AA3AF` | Secondary text |
| Go green | `#3DDC84` | Passed checks |
| Stop red | `#FF5A5A` | Oversize / blocked states only |

## Type

- **Anton** — condensed display caps for headings and the sign itself.
  It's a lettering face: the UI talks in the same voice as the product.
- **Oswald 600/700** — sub-heads, labels on cards, numbers that matter.
- **Inter** — body and controls; neutral, legible at small sizes on OLED.
- Font *cards* in Step 1 preview the user's own words in Anton, Bebas
  Neue, Oswald and Pacifico — the picker is a lit sample board, not a
  dropdown list.

## The 3 ideas that make this direction distinct

1. **The sign is always lit.** Every screen keeps the product glowing —
   neon-tube hero on the landing screen, glowing previews on the font
   cards, a lit cutaway in Step 3. The user is never looking at settings;
   they're looking at their sign, and controls orbit it. Day/night toggle
   in Step 3 sells the result, not the parameters.
2. **The workshop teaches with objects, not options.** The printer bed is
   a physical plate the sign sits on; oversize isn't an error, it's the
   sign visibly spilling past a red line with numbered pieces and
   connector callouts (dovetail here, pins there, fit-test first).
   Electronics are a cut-open letter with the strip, wire and diffusion
   distance drawn in — the knowledge is in the pictures.
3. **Chunky, gloved-hand controls.** Everything is a card, a chip or a
   pill at least 48px tall, with a fixed 6-step bar glued to the bottom
   thumb zone on phone (left rail thinking is banned). Primary actions
   are full-width amber pills with a real glow shadow — one obvious
   button per screen, like the big switch on a shop tool.

## Borrowed from real sign-shop / neon aesthetics

- **Neon tube signage**: double-glow text shadows (tight white core,
  amber halo, wide bloom), a bordered "cabinet" frame with hanging
  chains, and one deliberate flicker in the animation cycle — neon signs
  are imperfect and alive.
- **Channel-letter shop practice**: the Step 3 cutaway is drawn like the
  cross-section diagrams on LED module datasheets (shell, strip on the
  back plate, diffuser face, depth = glow room), and the build cards use
  the trade's real sequence — fit-test, dry-fit, wire in parallel, light
  test *before* sealing.
- **Workshop wayfinding**: pegboard dot texture on the walls, stencil-
  style numbered piece badges, dashed cut lines and measurement green —
  the visual language of a bench covered in drawings, not an office app.
- **Trade colour discipline**: amber = the product and the action,
  cyan = the technical/measuring layer, red = only ever "stop". A user
  learns the code in one screen and can read every later screen by
  colour alone.
