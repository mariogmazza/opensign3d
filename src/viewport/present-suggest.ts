import type { PresentSceneId } from '../state/ui';

/**
 * Wave 9 — the context-matching table (prototype README, spec §3) as a
 * pure helper: given the sign's own words, its letter height and the
 * Step 4 environment, which presentation scene fits it best? Keyword
 * match is case-insensitive on the whole sign text, first hit wins, in
 * table order; then the size/environment override; then the default.
 * No three, no signals — unit-tested in tests/present-suggest.test.ts.
 * (Re-exported from present-scenes.ts, where the spec names it.)
 * Round 8: suggestScene itself lives in ./scene-suggest (the
 * entry chunk imports it via the launcher; this table rides the
 * lazy Present chunk) and is re-exported here unchanged.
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


export { suggestScene } from './scene-suggest';
