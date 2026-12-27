import type opentype from 'opentype.js';
import { parseFont } from './layout';

/**
 * The curated launch font set (TECH-PLAN §1.1: a small curated bundle ships
 * in the precache; the long-tail catalog is a later phase). All five are
 * SIL OFL 1.1 — see public/fonts/FONTS.md for credits. Wave 10 added the
 * two scripts: the aesthetic references Mario supplied are dominated by
 * script signage (neon name signs, beauty-brand logos), and a sign app
 * without a script font cannot make the most-wanted sign in its market.
 */
export interface FontDef {
  id: string;
  /** Plain-words card name (Bright Studio voice). */
  cardName: string;
  /** CSS family name used for live previews. */
  cssFamily: string;
  /** One distinguishing fact line under the card name (§1.1). */
  blurb: string;
  file: string;
}

export const FONTS: FontDef[] = [
  {
    id: 'anton',
    cardName: 'Workshop Block',
    cssFamily: 'Anton',
    blurb: 'Tall and tight — fits narrow walls',
    file: 'fonts/Anton-Regular.ttf',
  },
  {
    id: 'archivo-black',
    cardName: 'Heavy Poster',
    cssFamily: 'Archivo Black',
    blurb: 'The loudest — widest, heaviest letters',
    file: 'fonts/ArchivoBlack-Regular.ttf',
  },
  {
    id: 'poppins-bold',
    cardName: 'Friendly Bold',
    cssFamily: 'Poppins',
    blurb: 'Round and friendly — easy to read up close',
    file: 'fonts/Poppins-Bold.ttf',
  },
  {
    id: 'great-vibes',
    cardName: 'Wedding Script',
    cssFamily: 'Great Vibes',
    blurb: 'Flowing handwriting — names, weddings, beauty brands',
    file: 'fonts/GreatVibes-Regular.ttf',
  },
  {
    id: 'sacramento',
    cardName: 'Skinny Script',
    cssFamily: 'Sacramento',
    blurb: 'Thin monoline script — the classic neon name look',
    file: 'fonts/Sacramento-Regular.ttf',
  },
  /* Mario, 2026-12-22 (22:29): "I want font that is not the one
   * you're using now, I want better font." Four faces in styles the
   * library had none of — geometric sans, retro display, serif
   * display, rounded — each a different character, not more of the
   * same. All OFL, via Google Fonts. */
  {
    id: 'jost',
    cardName: 'Metro Geometric',
    cssFamily: 'Jost',
    blurb: 'Clean circles and lines — the modern shopfront look',
    file: 'fonts/Jost-SemiBold.ttf',
  },
  {
    id: 'bungee',
    cardName: 'Retro Marquee',
    cssFamily: 'Bungee',
    blurb: 'Vintage theatre letters — diners, barbers, arcades',
    file: 'fonts/Bungee-Regular.ttf',
  },
  {
    id: 'playfair',
    cardName: 'Elegant Serif',
    cssFamily: 'Playfair Display',
    blurb: 'High-fashion serif — boutiques, salons, jewellery',
    file: 'fonts/PlayfairDisplay-Bold.ttf',
  },
  {
    id: 'baloo2',
    cardName: 'Soft Rounded',
    cssFamily: 'Baloo 2',
    blurb: 'Chunky rounded letters — bakeries, kids, ice cream',
    file: 'fonts/Baloo2-Bold.ttf',
  },
];

export function fontDef(id: string): FontDef {
  return FONTS.find((f) => f.id === id) ?? FONTS[0]!;
}

const cache = new Map<string, Promise<opentype.Font>>();

export function loadFont(id: string): Promise<opentype.Font> {
  if(id.startsWith('custom:')) return import('./private').then(m=>m.restore(id,''));
  const existing = cache.get(id);
  if (existing) return existing;
  const def = fontDef(id);
  const url = `${import.meta.env.BASE_URL}${def.file}`;
  const promise = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`Font failed to load: ${def.file}`);
      return res.arrayBuffer();
    })
    .then((buf) => parseFont(buf));
  cache.set(id, promise);
  return promise;
}

/** §1.1 font-card sample (pure, so it is unit-testable): the user's
 *  own words, or OPEN as a marked example when they have typed
 *  nothing. Size rule: clamp(20px, 300 / max(3, chars) × 1.6, 40px)
 *  so long words shrink instead of overflowing the card. */
export function fontSample(text: string): { sample: string; isExample: boolean; fontSizePx: number } {
  const trimmed = text.trim();
  const sample = trimmed || 'OPEN';
  const chars = sample.length;
  const fontSizePx = Math.min(40, Math.max(20, (300 / Math.max(3, chars)) * 1.6));
  return { sample, isExample: trimmed.length === 0, fontSizePx };
}
