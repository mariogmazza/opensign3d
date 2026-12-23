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
        'Night in. Everything else drops away, and the sign\u2019s own glow takes over the wall over the sofa \u2014 a nightlight for the room.',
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
const RETAIL = [
  'shop', 'store', 'salon', 'barber', 'boutique', 'market', 'flowers',
  'florist', 'pharmacy', 'books', 'shoes', 'jewel', 'optical', 'pet',
];
const HOME = ['home', 'family', 'welcome', 'love', 'house', 'sweet', 'farm', 'cottage'];
const PLAY = ['play', 'game', 'gaming', 'kids', 'kid', 'arcade', 'stream', 'toy'];
const OFFICE = ['office', 'studio', 'agency', 'design', 'photo', 'law', 'dental', 'clinic', 'realty'];

/** Short words that must match a whole token ('bar' must not fire on
 *  'barber', 'open' not on 'opening'). Longer words may also match as
 *  a token prefix ('cafe' → 'cafeteria'; 'pizzeria' is listed
 *  separately — it does not start with 'pizza'). */
const EXACT_ONLY = new Set(['bar', 'pub', 'open', 'law', 'pet', 'kid', 'toy', 'bbq']);

function hit(text: string, words: string[]): boolean {
  const tokens = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const padded = ` ${text.toLowerCase()} `;
  return words.some((w) => {
    if (w.includes(' ')) return padded.includes(` ${w} `);
    return tokens.some((tok) => tok === w || (!EXACT_ONLY.has(w) && tok.startsWith(w)));
  });
}

/**
 * The suggestion. Keyword rows first (table order: food → bar → retail
 * → home → play → office); then the size/environment override for
 * wordless matches (≥200 mm letters or a non-indoor home prefers a
 * storefront; ≤150 mm + indoors prefers a room); then the default
 * (indoor → living room, otherwise the bakery storefront).
 */
export function suggestScene(
  text: string,
  letterHeightMm: number,
  environment: 'indoor' | 'sheltered' | 'exposed',
): PresentSceneId {
  const t = text;
  if (hit(t, FOOD)) return 'bakery';
  if (hit(t, BAR)) return 'bar';
  if (hit(t, RETAIL)) return 'retail';
  if (hit(t, HOME)) return 'living';
  if (hit(t, PLAY)) return 'playroom';
  if (hit(t, OFFICE)) return 'office';
  if (letterHeightMm >= 200 || environment !== 'indoor') return 'bakery';
  if (letterHeightMm <= 150 && environment === 'indoor') return 'living';
  return environment === 'indoor' ? 'living' : 'bakery';
}
