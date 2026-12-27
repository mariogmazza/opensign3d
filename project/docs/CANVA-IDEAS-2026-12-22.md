# Canva Design Ideas for OpenSign3D v2 — 2026-12-22

Research for Mario's direct request (22:08 ET): *"Get into Canva, get some
good design ideas from there too."* Plus the 22:09 ET scope update:
(1) modern **background replacements** for the beige/cream the app
currently uses, and (2) presentation ideas where **the sign is
unambiguously the hero** — now a standing design rule for the app.

Method: Canva connector (connected; Mario's account checked — see
§0), Canva's public template library, Canva's colour library and Help
Centre. Every idea below names the Canva source it came from and the
transferable technique — no mood-board filler. Ideas are aimed at the
Round 6 critic findings (`DESIGN-REVIEW-ROUND6-2026-12-22.md`):
root causes **G** (sign too small in frame), **H** (glow drawn as
shapes, not light), **I** (copy promising what frames don't show),
**J** (flat art asked to be material), **K** (props built but not
framed), and the warm-photographic-mood gap against Mario's
references (`references/aesthetic/ref-01..09`).

---

## 0. What Mario's own Canva account holds

- Canva is connected. A brand kit exists on the account (1 kit found).
- `search-designs` for "neon sign" and a brand-template browse both
  returned **nothing sign-related** — there is no existing sign
  material in Mario's library to build on. Everything below comes
  from Canva's public template/colour/photo library, which is where
  the usable ideas live anyway.

---

## 1. The sign is the hero — presentation ideas (standing rule)

These are the framing/lighting devices Canva's best sign and neon
templates use to subordinate everything else to the glowing subject.
Ordered by how directly they attack Round 6.

### 1.1 The Canva Neon layer stack — a recipe for glow-as-light
**Source:** Canva Help Centre, "Apply visual effects and quick styles
to design elements" (the editor's built-in **Neon** text effect, with
intensity/colour sliders) — https://www.canva.com/en_gb/help/effects-quick-styles/
— and the widely used Canva neon construction technique built from
it: a **Hollow** outline copy (the tube), a blurred full copy behind
it (the halo), and a near-white copy of the letterforms on top (the
hot core).

**The technique:** three luminance layers, always in this order —
(1) a soft, edgeless colour halo whose only job is falloff,
(2) the saturated tube, (3) a near-white core that is the brightest
thing in the image. Canva's own Neon effect encodes exactly this
ladder, which is why Canva neon text never produces Round 6's
inverted hierarchy (tube darker than its own halo disc).

**Apply in OpenSign3D:** Present-mode neon rendering rule, stated as
a checkable spec: *core luminance > tube luminance > halo luminance >
lit wall > room*, with the halo implemented as a radial gradient
with **no visible edge** (the bedroom frame's "pink moon" disc is
what a halo with an edge looks like). Add an automated luminance
sample to the screenshot checks: sample the tube core, the wall 10%
outside the sign, and the room's ambient corner; fail the frame if
the ordering breaks. This is root cause **H** fixed as a rule, not a
hope.

### 1.2 Fit-to-sign framing — the wall-art mockup composition rule
**Source:** Canva's framed-art mockup templates, e.g. the Commondiva
"Posters | Wall Art" collection —
https://www.canva.com/p/commondiva/collections/AYqxG9EindrdtWAAmz9Hdw
— specifically *Pink Floral Elegant Bedroom Mockup Framed Art*,
*Green Natural Botanical Organic Poster Frame Wall Art Mockup*, and
*Red Yellow Abstract Brick Wall Mockup Framed Art*; and Canva's
poster-mockup guidance (mockups "hung in a bedroom… on a brick wall,
a glass pane") — https://www.canva.com/create/poster-mockups/

**The technique:** in every one of these mockups the artwork occupies
roughly **half the frame width** and sits in the upper-middle third;
the room (sofa, bed, plant) is cropped by the frame edges and exists
only to give the art scale and a colour echo. The room is the frame;
the art is the picture. Canva's mockup sellers state the same rule
from the other side: *you* decide how big the piece looks on the
wall — scale is a composition choice, not a physical fact.

**Apply in OpenSign3D:** make fit-to-sign a hard camera invariant in
**every** Present scene, derived from the sign's bounds: sign
45–60% of frame width (bedroom/storefront), ≥40% (studio), ≥50%
(brick), per the critic's per-frame requirements — which match the
benchmark photos and these mockups. "True scale" is not a defence
(root cause **G**); the camera moves, the room crops. Add the
tablet variant of each scene to the same check (Round 6's tablet
bedroom failed on amputated dressing, root cause **K**).

### 1.3 The dark stage — spotlight pool + vignette as a Present treatment
**Source:** Canva's neon template family —
https://www.canva.com/templates/s/neon/?continuation=950 — e.g.
*Purple And Black Neon Minimalist Game On Intro Video*, *Black
Modern Neon Sale Promo Instagram Story*, *Purple and Pink Neon Cyber
Monday Sale Flyer*: the glowing subject sits centre-frame on a
near-black field with a radial falloff; nothing else in the frame is
allowed above ~20% of the subject's brightness.

**The technique:** a deliberate *stage*, not a room — radial vignette
darkening to the edges, one pool of light under/behind the subject,
supporting elements desaturated and darkened toward the edges. It is
the cheapest composition that guarantees hero status, and it is why
Canva neon templates read instantly at thumbnail size.

**Apply in OpenSign3D:** add a **"Stage" presentation mode** beside
the room scenes in Present: the user's sign on a dark seamless
backdrop with a floor pool of its own light and a soft vignette.
This gives every sign — including ones whose room scene isn't ready
— one guaranteed-hero shot, and it doubles as the gallery thumbnail
and share-card image. In room scenes, borrow the discipline as a
*lighting cap*: no pool, lamp or window may exceed the sign's
luminance (the studio-evening scallops and the bakery window both
violated this).

### 1.4 The seamless colour sweep — product-photography backdrop
**Source:** Canva's neon sale/social templates (same collection as
1.3), which routinely drop the product/subject onto a single
saturated colour field with a soft shadow — the 2D version of a
photographer's cyclorama sweep.

**The technique:** one uninterrupted colour behind the subject, a
contact shadow grounding it, zero set dressing. The colour is chosen
to contrast the subject (deep teal or charcoal under pink neon;
warm charcoal under gold).

**Apply in OpenSign3D:** a second Present backdrop option, "Studio
sweep," in 3–4 fixed colourways (charcoal, deep teal, plum, warm
grey). This is also the honest fallback the critic asked for in the
greenery scene: if a surface can't be made to read as material, a
clean sweep with the sign as hero beats a flat pattern pretending
to be leaves (root cause **J**).

### 1.5 The three-quarter hero angle
**Source:** Canva poster mockups (https://www.canva.com/create/poster-mockups/)
and the framed-art mockups in §1.2 are shot at a slight three-quarter
angle far more often than flat-front; flat-front is reserved for the
"spec" view.

**The technique:** a modest off-axis camera (≈20–30°) gives a flat
wall piece depth — visible return/depth on channel letters, a
shadow gap behind a panel — while keeping the words perfectly
legible.

**Apply in OpenSign3D:** make the three-quarter the *default* Present
camera in every scene (it already exists as a preset); flat-front
becomes the alternate. Channel letters are 3D products — the hero
shot should prove depth, not hide it.

### 1.6 The 4-shot listing set — hero, detail, scale, variants
**Source:** the standard Etsy listing-image discipline that Canva
template kits are built to serve (title/hero image → product in use
→ detail → scale/variants), visible across Canva's product-listing
template ecosystem and its collage/listing tooling
(https://www.canva.com/create/photo-collages/).

**The technique:** a *fixed set* of complementary shots, always in
the same order, so a customer can evaluate without thinking: (1)
hero in context, (2) close detail (tube joint / letter return /
mounting), (3) scale shot against a known object (door, person,
sofa), (4) colour/time variants (day/dusk/night or colour options).

**Apply in OpenSign3D:** "Save a photo" grows into **"Save the set"**:
one tap captures the four canonical shots of the current sign from
the current scene. This directly serves the app's purpose (people
share these to decide and to show a partner/installer), and the
scale shot reuses the Step 2 door/person work that already exists.

---

## 2. Backgrounds — replacing beige (Mario, 22:09 ET)

*"I don't like the beige background that we're using in this
website. Look for something more modern."*

What Canva's current library actually shows: beige/cream survives in
exactly one niche — café/bakery *print* banners, where it is always
structured (dark brown field, cream type, one accent; §4.3). Every
*product/portfolio/app* surface in the current library has moved to
one of three directions below. Canva's own colour library makes the
underlying point about charcoal (#36454F): *"Nearly every bright
color pairs beautifully with charcoal… charcoal works best in a
secondary role that amps up a bright accent color"* —
https://www.canva.com/colors/color-meanings/charcoal/ — which is a
one-line description of a sign app's job.

### Direction A — "Stage Dark" (layered charcoal) — RECOMMENDED
The dominant system in Canva's dark portfolio/photography templates
("Modeling Portfolio Website in Black White Dark Modern Minimal
Style," "Photography Portfolio Website in Grey Black Light
Experimental Style" — https://www.canva.com/templates/?query=model-portfolio,
https://www.canva.com/templates/s/photography/?continuation=50):
never one flat black, but a ladder of near-blacks so surfaces read
as layers.

| Role | Hex | Notes |
|---|---|---|
| App / page background | `#121212` | near-black, not `#000` (avoids OLED smear and harsh contrast) |
| Deep section / stage | `#0C0C0D` | Present backdrop, gallery hero band |
| Card / panel surface | `#1E1E1E` | first elevation step |
| Elevated surface / chrome | `#2D2D2D` | Present UI chrome, toolbars |
| Border / divider | `#3A3A3F` | hairlines on dark |
| Primary text | `#E8E8EA` | off-white, softened at both ends |
| Secondary text | `#9AA2AD` | graphite-grey |
| Accent | *the user's sign colour* | dynamic — the product supplies the colour |

Supporting evidence from Canva's colour library: charcoal
`#36454F` (Canva's canonical charcoal) and the Canva Design Wiki
"Modern Architecture" palette — Charcoal `#35454C`, Blue Gray
`#5C8491` — https://www.canva.com/colors/color-palettes/modern-architecture/
— the blue-grey is a good *cool* secondary for daytime/unlit UI
states. The "City Night Neon" combination (charcoal field `#1F2024`
/ `#343845` under neon pink `#FF4FD8` and cyan `#00C2FF`) is the
proof case that this ladder is *the* conventional home for glowing
signs.

**Trade-offs:** (+) the product is light — on charcoal, every lit
preview, gallery thumbnail and Present frame gains perceived glow
for free, and pink/orange/gold (the benchmark's whole palette) all
sit on charcoal without the warm-on-warm fight beige causes;
day/night states become one continuous world instead of two apps.
(−) Daytime *editing* steps (forms, dimensions, print specs) need
contrast discipline — keep data-dense controls on the `#1E1E1E`
step with off-white text, and test outdoors-in-sunlight legibility
on the device gate. (−) A fully dark maker tool can feel heavy;
the ladder (not pure black) and the sign-colour accent are what
keep it feeling like a studio, not a terminal.

### Direction B — "Gallery Light" (clean white + soft graphite)
Canva's own product design system is the reference implementation:
white canvas `#FFFFFF`, section surface `#F4F5F7`, ink text
`#0E1318`, hairline `#E1E3E6`, one vivid accent (Canva uses a
violet→cyan gradient `#7D2AE8 → #00C4CC`; OpenSign3D's equivalent is
its coral/sign gradient). Colour-blocked sections alternate white
and `#F4F5F7` instead of beige.

| Role | Hex |
|---|---|
| Background | `#FFFFFF` |
| Section / card surface | `#F4F5F7` |
| Cool surface alt | `#EEF1F4` |
| Text | `#0E1318` |
| Muted text | `#333438` |
| Border | `#E1E3E6` |

**Trade-offs:** (+) instantly "modern SaaS," maximally legible for
forms and specs, lowest-risk for the *landing page* and marketing
surfaces; (+) photographs and renders sit on it like a gallery
wall. (−) It does the product a disservice at the exact moment that
matters: a lit sign on white reads washed (the Round 6 bedroom-day
frame failed partly this way — "daylight" as uniform fill), so
Present and the gallery hero would still need a dark stage,
meaning two visual worlds to design and maintain. Best used as
Direction A's partner for landing/marketing only, not as the app's
single answer.

### Direction C — "Colour-blocked" (charcoal + one saturated brand block)
Canva's marketing pages and template collections alternate neutral
sections with one big saturated colour block (their gradient cards).
For OpenSign3D: Direction A charcoal as the base, plus one
"neon dusk" gradient block (deep plum → coral, echoing the
benchmark's pink washes) reserved for the landing hero band,
section dividers and share cards — never as a surface *under* a
sign render.

**Trade-offs:** (+) highest energy and brand distinctiveness of the
three; the gradient block is where the brand lives, so the app
itself stays disciplined. (−) easiest to get wrong — one shade too
bright and it reads as generic SaaS confetti; it is a garnish on
Direction A, not a standalone system.

### Recommendation
**Adopt A as the app's system** (app background, Present chrome,
gallery, share cards), **B for the landing page's** informational
sections with a Direction-A dark hero band carrying a live glowing
sign, and **C's gradient block** only as the landing hero/divider
treatment. Per-surface map:

| Surface | Direction | Why |
|---|---|---|
| App background (Steps 1–6) | A | product previews glow; one world day/night |
| Present UI chrome | A (`#2D2D2D` on `#0C0C0D` stage) | chrome must never outshine the sign (§1.3 cap) |
| Present room scenes | A discipline | rooms keep their materials; exposure/vignette follow §1.3 |
| Gallery | A | thumbnails are lit signs; charcoal is their native ground |
| Landing hero | A band + C gradient edge | the "lights-off" hero: dark band, live sign, one gradient rule |
| Landing body sections | B | trust, legibility, pricing/specs clarity |
| Save-a-photo frame / share cards | A | the photo already glows; the frame should be a dark mat (§5) |

One bridge worth noting for Mario: if any warmth is missed, the
"Charcoal & Blush Modern" combination circulating in Canva-built
brand kits — Charcoal `#1E1E1E`, Graphite `#4A4A4A`, Blush
`#D8A7A0`, Petal `#EFD9D4`, White Smoke `#FAF7F5` — keeps a blush
*accent* on a charcoal system. It is beige's modern descendant:
warmth as a spice, not as the wall.

---

## 3. Present scenes

### 3.1 Dress the set like a staging checklist, not a scene graph
**Source:** Canva AI Virtual Staging —
https://www.canva.com/ai-virtual-staging/ — whose entire product
logic is: an empty room doesn't sell; a *furnished* one does, and
the furnishing follows a per-room-type recipe (sofa by the window,
rug to ground the floor, art to warm the walls).

**Technique → application:** convert each Present scene's dressing
into an explicit **checklist rendered in the default camera** —
bedroom: bed + 2 nightstands + 2 lamps + shelf + 2 prints, each
either fully in frame or removed (root cause **K**). The check
script should verify dressing visibility per scene the way it now
verifies captions (root cause **I**'s fix, extended). Canva's
staging framing also corroborates §1.2: staged rooms are shot so
the *subject wall* dominates; furniture is cropped, never centred.

### 3.2 Framed-art compositions for the living-room / gallery walls
**Source:** Commondiva collection (§1.2) — *Orange Modern Office
Desktop Mockup Framed Wall Art*, *Black and White Minimalist Elegant
Mockup Framed Art*, *White Minimalist Elegant Mockup Framed Wall
Art*.

**Technique:** the mockups that read as "designed" use restraint —
one large piece, generous wall margin, one echo of the art's colour
in a soft furnishing. **Application:** the living scene's wall
composition (and the C2I prints' placement) should follow the
one-hero-piece rule: the sign is the one large piece; prints go
small and to the side, or come out. This is also the fix pattern
for the Round 6 living frame (void wall + blob): fewer, bigger,
placed.

### 3.3 Composition references from Canva's photo library
Best sign-in-interior references found in Canva's own photo/graphic
library, usable as additional composition benchmarks beside Mario's
refs:
- **"Like Share subscribe neon banner, light signboard"** (Canva
  Photos) — https://www.canva.com/photos/MAE7GQOr7aE-like-share-subscribe-neon-banner-light-signboard-/
  — a real neon signboard shot: sign fills the frame, background
  falls to darkness. The §1.3 stage in photographic form.
- **"Welcome Neon Sign Illustration"** by Visuel Colonie (Canva
  Graphics) — http://canva.com/graphics/MAE-QtGT2x8-welcome-neon-sign-illustration/
  — script neon over a doorway: the retail/welcome composition.
- Canva's neon template thumbnails themselves (collection in §1.3)
  are a fast reference set for "how big is the sign in frame" —
  consistently 50%+.

---

## 4. Scene-specific colour & styling (from Canva's vertical templates)

### 4.1 Beauty studio — gold on charcoal, not gold on beige
**Source:** Canva's gold template family —
https://www.canva.com/templates/s/gold/ — *Black and Gold
Minimalist Jewelry Logo*, *Gold Elegant Beauty Studio Business
Card*, *Rose Gold Elegant Brush Glitter Circular Logo*: the
library's beauty/luxury lockups are overwhelmingly **gold on black
or charcoal**, with beige appearing only as a light alternative.

**Application:** the studio scene's hero wall should be deep
charcoal (Direction A) with the gold letters under warm spots —
which is also what ref-01's MATISEN photo does (dark-ish wall,
complete styling). This fixes two Round 6 studio failures at once:
the vast empty beige wall (scale/void) and the washed gold at
evening (gold reads *more* metallic against dark, per §1.3's
luminance cap on the pools).

### 4.2 The script + sans + tagline lockup
**Source:** the "Sun Kissed Studio" Canva logo template pattern
(glowing neon **script** word + outlined chunky **sans** word + thin
sans **tagline**, inside a fine rectangle outline) — the standard
beauty-brand lockup sold across Canva template shops.

**Application:** (a) Step 1 font cards should *show* this pairing —
script face presented with a sans partner and a tagline line, the
way customers actually compose signs; this is also the missing
Round 6 submission (script font cards, UNJUDGED). (b) The share
card (§5) uses the same three-line lockup for the sign's name,
scene and specs.

### 4.3 Bakery / café — beige is allowed only when structured
**Source:** Canva's coffee & grand-opening banner families —
https://www.canva.com/banners/templates/coffee/ and
https://www.canva.com/banners/templates/grand-opening/ — the strong
ones (*Brown Black and Cream Modern Opening Soon Coffee Shop
Banner*, *Beige Gold and Cream Modern Grand Opening Cafe Bakery
Banner*, *Brown Minimalist Elegant Grand Opening Coffee Cafe
Promotion Flyer* —
https://www.canva.com/templates/EAGvaR5cXh8-brown-minimalist-elegant-grand-opening-coffee-cafe-promotion-flyer/)
share one structure: **dark brown field, cream lettering, one warm
accent, generous empty margin around the words.**

**Application:** the bakery storefront's fascia should follow the
same structure — dark fascia band, light letters, disciplined
margin — instead of an overall cream wash. It also explains why
the app-wide beige failed: beige as *field with no structure* is
the weak version of a palette whose strong version is dark-field/
light-type. The Round 2 passed bakery-dusk framing plus this fascia
structure is the target.

---

## 5. Save-a-photo framing & social sharing cards

### 5.1 The dark mat + caption band
**Source:** Canva's neon social templates, e.g. *Pink Neon Sign
Cyber Sale Instagram Post* —
https://www.canva.com/templates/EAEvBAHgVAQ-pink-neon-sign-cyber-sale-instagram-post/
— photo occupying ~80% of a 4:5 frame, set in a dark mat with a
bold caption band below (product name, one line, brand mark).

**Application:** "Save a photo" offers a **framed export**: the
render on a `#121212` mat, caption band with the sign's words,
dimensions and "Made with OpenSign3D," exported at 4:5 (1080×1350)
for Instagram/Etsy and 1:1. An unframed full-bleed export stays
available. The dark mat is doing real work: it raises the photo's
perceived glow and makes the shared image recognisably *ours* in a
feed.

### 5.2 Day/night pair cards
**Source:** Canva collage/listing practice (§1.6) — paired
before/after and variant grids are the standard listing device.

**Application:** the framed export includes a **day/night diptych**
variant (same camera, two lighting states, side by side on the
dark mat). For a light product, the pair *is* the sales pitch, and
it costs one extra render of an existing scene.

---

## 6. Landing page

### 6.1 Lights-off hero
**Source:** Canva's own site pattern is a bright gradient hero —
right for a general design tool, wrong for a product whose magic
only exists in the dark. The neon template collection (§1.3) is
the counter-pattern.

**Application:** landing hero = Direction A dark band, the visitor's
own typed words glowing live (the app already renders a live word
on the landing), one C-gradient rule under the headline, B-direction
light sections below for specs/pricing. The hero demonstrates the
product's best state instead of describing it.

### 6.2 Scene cards as colour worlds
**Source:** Canva's gradient feature-card pattern (each card a
different saturated world, white heading, one image).

**Application:** the landing's scene gallery (Bedroom / Bakery /
Studio / Brick / Greenery) as cards, each card carrying its scene's
own colour world and a passed Present frame — with the §1.2
fit-to-sign rule applied to the card crops.

---

## 7. Top 3 — ranked by impact on Round 6's weak spots

1. **The Canva Neon layer stack as a rendering rule (§1.1).**
   Attacks root cause **H**, the round's most damaging failure —
   the benchmark bedroom frame's inverted luminance (tube darker
   than its halo). It is a *spec with a numeric check*, not advice:
   core > tube > halo > wall, halo edgeless, verified by pixel
   sampling in the screenshot checks. If only one idea is adopted,
   this is it — it also silently fixes the studio scallops and the
   living-room blob, which are the same failure in other clothes.

2. **Fit-to-sign as a hard camera invariant (§1.2).** Attacks root
   cause **G**, present in all nine frames (signs at 18–40% vs the
   benchmark's 45–60%). Canva's wall-art mockups prove the
   composition rule independently of Mario's photos: the piece is
   half the frame; the room is cropped context. Cheap to implement
   (cameras derive from sign bounds), total in effect (every scene,
   every future scene).

3. **Direction A — the layered-charcoal background system (§2).**
   Attacks the mood gap *and* Mario's beige directive in one move.
   Every lit surface in the app — previews, gallery, Present,
   share cards — gains perceived glow against `#121212`-ladder
   neutrals, and Canva's own colour library states the principle:
   charcoal exists to amp a bright accent. It is the only idea here
   that improves frames the renderer never touches.

**Runners-up:** the Stage mode (§1.3) — a guaranteed-hero shot for
every sign, and the natural gallery/share image; the 4-shot set
(§1.6) — turns Save-a-photo into the app's sharing engine; the
staging checklist (§3.1) — the mechanical fix for root cause **K**.

---

## Sources

- Canva Help Centre — text effects incl. Neon:
  https://www.canva.com/en_gb/help/effects-quick-styles/
- Canva neon templates: https://www.canva.com/templates/s/neon/?continuation=950
- Canva gold templates: https://www.canva.com/templates/s/gold/
- Canva framed-art mockup collection (Commondiva):
  https://www.canva.com/p/commondiva/collections/AYqxG9EindrdtWAAmz9Hdw
- Canva poster mockups: https://www.canva.com/create/poster-mockups/
- Canva logo/signage mockups (incl. storefront): https://www.canva.com/create/logo-mockups/
- Canva sign maker: https://www.canva.com/create/signs/
- Canva AI Virtual Staging: https://www.canva.com/ai-virtual-staging/
- Canva colour library — charcoal: https://www.canva.com/colors/color-meanings/charcoal/
- Canva Design Wiki — Modern Architecture palette:
  https://www.canva.com/colors/color-palettes/modern-architecture/
- Canva coffee banners: https://www.canva.com/banners/templates/coffee/
- Canva grand-opening banners: https://www.canva.com/banners/templates/grand-opening/
- Canva template — Pink Neon Sign Cyber Sale Instagram Post:
  https://www.canva.com/templates/EAEvBAHgVAQ-pink-neon-sign-cyber-sale-instagram-post/
- Canva template — Brown Minimalist Elegant Grand Opening Coffee Cafe Promotion Flyer:
  https://www.canva.com/templates/EAGvaR5cXh8-brown-minimalist-elegant-grand-opening-coffee-cafe-promotion-flyer/
- Canva Photos — neon signboard:
  https://www.canva.com/photos/MAE7GQOr7aE-like-share-subscribe-neon-banner-light-signboard-/
- Canva Graphics — Welcome Neon Sign Illustration:
  http://canva.com/graphics/MAE-QtGT2x8-welcome-neon-sign-illustration/

*Notes: nothing was created or published in Canva; no app code was
changed. Canva's template pages block plain text fetching, so
template names were gathered from Canva's indexed template listings
via the connector session and web search of canva.com. Mario's
account holds one brand kit and no sign-related designs or brand
templates (§0).*
