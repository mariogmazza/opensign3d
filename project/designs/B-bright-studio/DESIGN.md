# Design B — "Bright Studio"

A bright, friendly, consumer-app direction for the brand-new OpenSign3D v2.
White and warm, one decision per screen, and a sign that glows while you type.

## Palette

| Role | Hex | Used for |
|---|---|---|
| Warm paper | `#FFF9F1` | App background — warm off-white, never cold grey |
| Surface | `#FFFFFF` | Cards, inputs, sheets |
| Ink | `#21303E` | Primary text — soft near-black, never pure black |
| Muted | `#71808E` | Secondary text, captions |
| Fresh blue | `#2E7CF6` | Primary actions, selection, links (dark: `#1B5FD9`) |
| Blue wash | `#E7F1FF` | Selected card fills, focus rings |
| Warm coral | `#FF6B57` | The "fun" accent — Start button, step progress, split-it moment |
| Coral wash | `#FFE9E4` | Split / heads-up card background |
| Sun | `#FFC53D` | LED glow, highlights, night preview |
| Mint | `#2FBF9B` | "All good" checks, done states (wash: `#E2F7F0`) |
| Hairline | `#F0E7DB` | Card borders — warm, not grey |

Rule: blue = "do this", coral = "good news / fun moment", mint = "checked and
safe", sun = light itself. Grey is banned from surfaces; even shadows are
tinted warm (`rgba(33,48,62,.08)`).

## Type

- **Fredoka** (600/700) — headlines, buttons, the sign preview word. Rounded
  geometric letterforms that feel like signage and a toy at the same time.
- **Nunito** (700–900 for UI labels, 400–700 body) — everything else. Round,
  legible at small sizes, friendly without being childish.
- Font-card styles in Step 1 are real choices rendered in the user's own
  word: Friendly Bold (Fredoka), Diner Script (Pacifico), Modern Block
  (Space Grotesk), Round & Soft (Nunito 900), Classic Serif (Georgia),
  Workshop Mono (Courier New).
- Minimum body size 13.5px; step questions are 30–36px questions, not labels.

## Shape & layout language

- Cards are big and soft: **24px radius**, soft warm shadows, no hard panels,
  no sidebars, no grey chrome anywhere.
- One decision per screen, generous whitespace, everything else decided or
  checked by the app.
- Phone: content scrolls, a persistent **bottom step bar** (Back · "Step N of
  6" · Next) is always within thumb reach. Tablet: same flow, wider cards,
  3-up font grid — never a stretched desktop layout.
- Every tappable thing is **≥48px** (primary buttons 60px); selected states
  use a blue border + blue wash + soft ring, visible at arm's length.
- Progress is a friendly header — "Step 2 of 6 — How big?" — plus a 6-dot
  segmented bar (coral = where you are, blue = done).

## The 3 ideas that make Bright Studio distinct

1. **The sign is alive from the first second.** The landing hero is a glowing
   sign with the user's own word in it, updating as they type — no stock
   photo, no "create project" empty state. Every later preview (printer bed,
   cutaway, night view) is the same live sign, so the user always sees *their*
   thing, never a diagram of someone else's.
2. **Problems arrive as good news.** Oversize isn't an error — it's a coral
   card that says "Too big for one print? No problem," shows the 4 numbered
   pieces and promises the assembly map. Checks end in plain-language
   reassurance ("Nothing prints in the air") with the one heads-up written
   like a helpful human, not a warning dialog. The app absorbs the expertise;
   the user only ever meets confidence.
3. **Peek inside the letter.** Step 3's cutaway — the strip drawn inside a
   real letter, with a Day/Night toggle that reveals hot spots — turns the
   scariest invisible part of sign-making (will it light evenly?) into a
   picture a first-timer understands in five seconds.

## Plain-words tone rules

- Questions, not labels: "What should it say?", "How big?", "Pick the glow" —
  never "Text content", "Dimensions", "Lighting configuration".
- Say what happens, not what it's called: "We'll split it for you," "sits on
  the printer bed — flat, no supports," "test it lit before sealing."
- Numbers always come with a meaning: "Letters 150 mm tall," not "150 mm";
  watts and volts appear only inside a sentence that says why they matter.
- One idea per sentence, sentences under ~15 words on cards. Encouragement is
  factual ("Fits your printer in one piece per letter"), never hype.
- Errors don't exist in this voice — there are only "heads-ups" with the fix
  already attached, and the fix is one tap.
- British-neutral, warm, zero jargon: no "extrusion", "substrate", "PSU",
  "diffusion" in user-facing copy (say "power supply", "glow spread").
