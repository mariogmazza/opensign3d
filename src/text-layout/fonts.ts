import type opentype from 'opentype.js';
import { parseFont } from './layout';

/**
 * The curated launch font set (TECH-PLAN §1.1: a small curated bundle ships
 * in the precache; the long-tail catalog is a later phase). All three are
 * SIL OFL 1.1 — see public/fonts/FONTS.md for credits.
 */
export interface FontDef {
  id: string;
  /** Plain-words card name (Bright Studio voice). */
  cardName: string;
  /** CSS family name used for live previews. */
  cssFamily: string;
  file: string;
}

export const FONTS: FontDef[] = [
  {
    id: 'anton',
    cardName: 'Workshop Block',
    cssFamily: 'Anton',
    file: 'fonts/Anton-Regular.ttf',
  },
  {
    id: 'archivo-black',
    cardName: 'Heavy Poster',
    cssFamily: 'Archivo Black',
    file: 'fonts/ArchivoBlack-Regular.ttf',
  },
  {
    id: 'poppins-bold',
    cardName: 'Friendly Bold',
    cssFamily: 'Poppins',
    file: 'fonts/Poppins-Bold.ttf',
  },
];

export function fontDef(id: string): FontDef {
  return FONTS.find((f) => f.id === id) ?? FONTS[0]!;
}

const cache = new Map<string, Promise<opentype.Font>>();

export function loadFont(id: string): Promise<opentype.Font> {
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
