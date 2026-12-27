import type { PresentSceneId } from '../state/ui';

/**
 * The context-matching core (split from present-suggest.ts in
 * Round 8): given the sign's own words, its letter height and the
 * Step 4 environment, which presentation scene fits it best?
 * Keyword match is case-insensitive on the whole sign text, first
 * hit wins, in table order; then the size/environment override;
 * then the default. No three, no signals — unit-tested via
 * present-suggest (which re-exports suggestScene).
 *
 * This module is deliberately free of the PRESENT_SCENES meta
 * table: the Step 5/6 launcher imports suggestScene from the
 * ENTRY chunk, and the caption table (~2.5 KB of copy) belongs
 * with the lazy Present overlay, not on the critical path.
 */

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
