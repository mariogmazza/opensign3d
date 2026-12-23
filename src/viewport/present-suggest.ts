import type { PresentSceneId } from '../state/ui';

/**
 * Wave 9 — the context-matching table (prototype README, spec §3) as a
 * pure helper: given the sign's own words, its letter height and the
 * Step 4 environment, which presentation scene fits it best? Keyword
 * match is case-insensitive on the whole sign text, first hit wins, in
 * table order; then the size/environment override; then the default.
 * No three, no signals — unit-tested in tests/present-suggest.test.ts.
 * (Re-exported from present-scenes.ts, where the spec names it.)
 */

export interface PresentSceneMeta {
  id: PresentSceneId;
  label: string;
  family: 'storefront' | 'room';
  /** The two Day/Night state labels, in the scene's own words (§5). */
  brightLabel: string;
  darkLabel: string;
  /** Native wall width of the built set, metres — the room grows
   *  (never the sign shrinks) past 66% of this. */
  wallWidthM: number;
  /** One-line captions per state: plain words, illustrative place.
   *  `darkNeon`: the dark caption when the sign itself is a neon
   *  tube — the neon framing is a different composition (sign-first,
   *  counter out of frame), so it may only promise what THAT frame
   *  shows (design review Round 4, bar-neon: the pendant line was
   *  true in bar-night and false in bar-neon, four rounds running). */
  caption: { bright: string; dark: string; darkNeon?: string };
}

export const PRESENT_SCENES: PresentSceneMeta[] = [
  {
    id: 'bakery',
    label: 'Bakery storefront',
    family: 'storefront',
    brightLabel: 'Day',
    darkLabel: 'Dusk',
    wallWidthM: 15,
    caption: {
      bright:
        'Painted brick, striped awning, the shop in daylight — your sign over the front, the way customers will see it from the sidewalk.',
      dark:
        'Same shop at dusk. The windows warm up, the string lights come on, and the sign becomes the brightest thing on the street.',
    },
  },
  {
    id: 'retail',
    label: 'Shop storefront',
    family: 'storefront',
    brightLabel: 'Day',
    darkLabel: 'Dusk',
    wallWidthM: 15,
    caption: {
      bright:
        'A clean shop front with a fascia band — your sign where the shop name goes, over the windows and the door.',
      dark:
        'Dusk on the high street. The windows glow, the street quiets down, and the sign carries the shop.',
    },
  },
  {
    id: 'living',
    label: 'Living room',
    family: 'room',
    brightLabel: 'Day',
    darkLabel: 'Night',
    wallWidthM: 11,
    caption: {
      bright:
        'A small sign over the sofa, at the size it will really be — warm wood, soft wall, daylight from the side.',
      dark:
        'Night in. The room drops away, and the sign\u2019s lit face holds the wall over the sofa.',
    },
  },
  {
    id: 'bar',
    label: 'Bar — neon night',
    family: 'room',
    brightLabel: 'Lights up',
    darkLabel: 'Night',
    wallWidthM: 11,
    caption: {
      bright:
        'The bar with the house lights up — bottles, counter and stools read clearly, and the sign still holds its own.',
      dark:
        'Lights down. The shelves go moody, the pendants pool warm light on the counter, and the sign runs the room.',
      darkNeon:
        'Lights down. The shelves go moody, the bottles fade to silhouettes, and the sign runs the room.',
    },
  },
  {
    id: 'playroom',
    label: 'Kids / game room',
    family: 'room',
    brightLabel: 'Day',
    darkLabel: 'Night',
    wallWidthM: 11,
    caption: {
      bright:
        'Over the desk where it will live — bright wall, homework-and-games desk under it, shelves of books beside it.',
      dark: 'Bedtime mode: desk lamp on, room low, and the sign still glowing soft over the desk.',
    },
  },
  {
    id: 'office',
    label: 'Office / studio',
    family: 'room',
    brightLabel: 'Day',
    darkLabel: 'Night',
    wallWidthM: 11,
    caption: {
      bright:
        'A calm studio wall over the desk — your sign as the name plate the room is built around.',
      dark:
        'After hours. One lamp, a quiet room, and the sign lit like the studio never really closes.',
    },
  },
  {
    id: 'bedroom',
    label: 'Bedroom',
    family: 'room',
    brightLabel: 'Day',
    darkLabel: 'Night',
    wallWidthM: 11,
    caption: {
      bright:
        'Over the bed where it will live — a slatted headboard, two pillow sizes, a throw, one lamp, daylight over the duvet.',
      dark:
        'Lights out. The lamp drops to a warm glow at the edge, and the sign takes over — its colour washes the wall and spills over the bedding.',
    },
  },
  {
    id: 'studio',
    label: 'Beauty studio',
    family: 'room',
    brightLabel: 'Day',
    darkLabel: 'Evening',
    wallWidthM: 11,
    caption: {
      bright:
        'A beauty studio wall over the curved reception desk — a column of white bottles, gold pendants, pampas grass, your name centred over it all.',
      dark:
        'Evening appointments. The pendants warm up, the room settles, and your name holds the light over the curved desk.',
    },
  },
  {
    id: 'brick',
    label: 'Brick wall',
    family: 'storefront',
    brightLabel: 'Day',
    darkLabel: 'Night',
    wallWidthM: 15,
    caption: {
      bright:
        'Nothing but brick and your sign — the exposed-brick wall bars and cafés put their neon on.',
      dark:
        'Night on brick. The wall falls dark around it, and the sign is the whole show.',
    },
  },
  {
    id: 'greenery',
    label: 'Greenery wall',
    family: 'room',
    brightLabel: 'Day',
    darkLabel: 'Night',
    wallWidthM: 11,
    caption: {
      bright:
        'A living wall of leaves with your sign mounted on it — the event-wall look, in daylight.',
      dark:
        'Night on the leaf wall. The leaves stay green in the dim, and the sign\u2019s glow catches their edges.',
    },
  },
];

export function presentSceneMeta(id: PresentSceneId): PresentSceneMeta {
  return PRESENT_SCENES.find((s) => s.id === id) ?? PRESENT_SCENES[2]!;
}

const FOOD = [
  'bakery', 'bread', 'pastry', 'cake', 'cafe', 'café', 'coffee', 'pizza', 'pizzeria',
  'burger', 'food', 'kitchen', 'deli', 'donut', 'ice cream',
  'bistro', 'restaurant', 'taco', 'sushi', 'bbq',
];
const BAR = ['bar', 'pub', 'tavern', 'beer', 'wine', 'cocktail', 'club', 'open', 'brew'];
/* Wave 10 — the beauty row (Mario's reference set is dominated by
 * beauty-business signage: MATISEN AESTHETICS, LUMI, Cherry Lash).
 * It sits BEFORE retail/office: 'salon' and 'studio' used to land in
 * those rows, but a salon sign's home is the beauty studio scene. */
const BEAUTY = [
  'beauty', 'aesthetics', 'aesthetic', 'salon', 'lash', 'nails', 'spa',
  'brows', 'makeup', 'glam', 'studio',
];
const RETAIL = [
  'shop', 'store', 'barber', 'boutique', 'market', 'flowers',
  'florist', 'pharmacy', 'books', 'shoes', 'jewel', 'optical', 'pet',
];
const HOME = ['home', 'family', 'welcome', 'love', 'house', 'sweet', 'farm', 'cottage'];
const PLAY = ['play', 'game', 'gaming', 'kids', 'kid', 'arcade', 'stream', 'toy'];
const OFFICE = ['office', 'agency', 'design', 'photo', 'law', 'dental', 'clinic', 'realty'];

/** Short words that must match a whole token ('bar' must not fire on
 *  'barber', 'open' not on 'opening'). Longer words may also match as
 *  a token prefix ('cafe' → 'cafeteria'; 'pizzeria' is listed
 *  separately — it does not start with 'pizza'). 'spa' is exact-only
 *  so it can't fire on 'space'. */
const EXACT_ONLY = new Set(['bar', 'pub', 'open', 'law', 'pet', 'kid', 'toy', 'bbq', 'spa']);

/** A single name-like word, typed the way people type a name —
 *  'Sophia', 'Olivia' — title case, letters only. All-caps words
 *  ('MAZZA', 'DESK') read as signage words, not names, and keep the
 *  older defaults (Wave 9 tests pin that behaviour). */
function isNameLike(text: string): boolean {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  if (tokens.length !== 1) return false;
  return /^[A-Z][a-z]{2,}$/.test(tokens[0]!);
}

function hit(text: string, words: string[]): boolean {
  const tokens = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const padded = ` ${text.toLowerCase()} `;
  return words.some((w) => {
    if (w.includes(' ')) return padded.includes(` ${w} `);
    return tokens.some((tok) => tok === w || (!EXACT_ONLY.has(w) && tok.startsWith(w)));
  });
}

/**
 * The suggestion. Keyword rows first (table order: food → bar →
 * beauty → retail → home → play → office); then the Wave 10 name
 * rule (a single name-like word indoors is a bedroom name sign —
 * the reference set's biggest category); then the Wave 10 neon
 * rule (an unsteered neon sign belongs on the textured backdrops —
 * brick for big/outdoor, greenery for room-scale indoor); then the
 * size/environment override for wordless matches (≥200 mm letters
 * or a non-indoor home prefers a storefront; ≤150 mm + indoors
 * prefers a room); then the default (indoor → living room,
 * otherwise the bakery storefront).
 */
export function suggestScene(
  text: string,
  letterHeightMm: number,
  environment: 'indoor' | 'sheltered' | 'exposed',
  lightingMode?: string,
): PresentSceneId {
  const t = text;
  if (hit(t, FOOD)) return 'bakery';
  if (hit(t, BAR)) return 'bar';
  if (hit(t, BEAUTY)) return 'studio';
  if (hit(t, RETAIL)) return 'retail';
  if (hit(t, HOME)) return 'living';
  if (hit(t, PLAY)) return 'playroom';
  if (hit(t, OFFICE)) return 'office';
  /* Name rule: no size cap — an indoor name sign is a bedroom
   * sign at any size the app builds (over-bed name signs run to
   * a metre wide; the 250 mm cap in the first cut sent a 400 mm
   * 'Sophia' to the brick wall, which is a storefront reading of
   * an indoor piece). Outdoors, a name is a shop sign and the
   * rows below decide. */
  if (environment === 'indoor' && isNameLike(t)) return 'bedroom';
  if (lightingMode === 'neon') {
    return environment !== 'indoor' || letterHeightMm >= 200 ? 'brick' : 'greenery';
  }
  if (letterHeightMm >= 200 || environment !== 'indoor') return 'bakery';
  if (letterHeightMm <= 150 && environment === 'indoor') return 'living';
  return environment === 'indoor' ? 'living' : 'bakery';
}
