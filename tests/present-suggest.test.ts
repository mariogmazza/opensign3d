import { describe, expect, it } from 'vitest';
import { suggestScene, presentSceneMeta, PRESENT_SCENES } from '../src/viewport/present-suggest';

/**
 * Wave 9 acceptance §8.1: suggestScene covers every row of the
 * context-matching table, both size/environment override rules, and
 * the defaults. Keyword rows use a mid size + indoor so only the
 * keyword can steer the answer.
 */
describe('suggestScene — context table rows', () => {
  const mid = (text: string) => suggestScene(text, 175, 'indoor');

  it('food words → bakery storefront', () => {
    for (const w of ['BAKERY', 'Bread & Butter', 'PASTRY', 'Cake Shop', 'CAFE', 'Café Noir',
      'COFFEE', 'PIZZA', 'Burger Barn', 'Food Truck', 'KITCHEN', 'Deli', 'DONUTS',
      'Ice Cream', 'BISTRO', 'Restaurant', 'TACO', 'Sushi', 'BBQ Pit', 'Pizzeria']) {
      expect(mid(w), w).toBe('bakery');
    }
  });

  it('bar words → bar (OPEN is the late-night case)', () => {
    for (const w of ['BAR', 'The Pub', 'TAVERN', 'Beer Garden', 'WINE', 'Cocktails', 'CLUB 54', 'OPEN', 'Brew Co']) {
      expect(mid(w), w).toBe('bar');
    }
  });

  it('retail words → retail storefront (barber is retail, not bar)', () => {
    for (const w of ['SHOP', 'Store', 'Barber', 'BOUTIQUE', 'Market', 'FLOWERS',
      'Florist', 'PHARMACY', 'Books', 'SHOES', 'Jewel', 'OPTICAL', 'Pet Care']) {
      expect(mid(w), w).toBe('retail');
    }
  });

  it('beauty words → beauty studio (Wave 10: salon/studio moved here)', () => {
    for (const w of ['BEAUTY', 'Aesthetics', 'SALON', 'Lash Lounge', 'NAILS', 'Spa Day',
      'Brows & Co', 'MAKEUP', 'Glam Room', 'Studio', 'Hair Studio']) {
      expect(mid(w), w).toBe('studio');
    }
    // 'spa' is exact-only: it must not fire on 'space'.
    expect(mid('SPACE AGE')).not.toBe('studio');
  });

  it('home words → living room', () => {
    for (const w of ['HOME', 'Family', 'WELCOME', 'Love', 'HOUSE', 'Sweet Home', 'FARM', 'Cottage']) {
      expect(mid(w), w).toBe('living');
    }
  });

  it('play words → playroom', () => {
    for (const w of ['PLAY', 'Game Room', 'GAMING', 'KIDS', 'Arcade', 'STREAM', 'Toy Box']) {
      expect(mid(w), w).toBe('playroom');
    }
  });

  it('office words → office', () => {
    for (const w of ['OFFICE', 'AGENCY', 'Design', 'PHOTO', 'Law Firm', 'DENTAL', 'Clinic', 'REALTY']) {
      expect(mid(w), w).toBe('office');
    }
  });

  it('a single name-like word indoors → bedroom (Wave 10 name rule)', () => {
    expect(suggestScene('Sophia', 150, 'indoor')).toBe('bedroom');
    expect(suggestScene('Olivia', 250, 'indoor')).toBe('bedroom');
    expect(suggestScene('Emma', 100, 'indoor', 'neon')).toBe('bedroom');
    // No size cap: a 400 mm name sign indoors is still a bedroom
    // piece (over-bed signs run to a metre wide).
    expect(suggestScene('Sophia', 400, 'indoor', 'neon')).toBe('bedroom');
    // All-caps signage words are not names — the Wave 9 defaults hold.
    expect(suggestScene('MAZZA', 150, 'indoor')).toBe('living');
    // A name outdoors is a shop sign, not a bedroom sign.
    expect(suggestScene('Sophia', 150, 'exposed')).not.toBe('bedroom');
    // Two-word names keep the older reading.
    expect(suggestScene('THE MAZZAS', 120, 'indoor')).toBe('living');
  });

  it('unsteered neon → textured backdrops (Wave 10 neon rule)', () => {
    expect(suggestScene('XYZ', 150, 'indoor', 'neon')).toBe('greenery');
    expect(suggestScene('XYZ', 250, 'indoor', 'neon')).toBe('brick');
    expect(suggestScene('XYZ', 150, 'exposed', 'neon')).toBe('brick');
    // Keywords still outrank the neon rule.
    expect(suggestScene('BAR', 150, 'indoor', 'neon')).toBe('bar');
    expect(suggestScene('BAKERY', 150, 'indoor', 'neon')).toBe('bakery');
    // Without neon, the old defaults are untouched.
    expect(suggestScene('XYZ', 150, 'indoor', 'front')).toBe('living');
  });

  it('table order wins: food before retail (Cake Shop is a bakery)', () => {
    expect(mid('Cake Shop')).toBe('bakery');
    expect(mid('Coffee Studio')).toBe('bakery');
  });

  it('no false hits from substrings (Barber, Opening)', () => {
    expect(mid('Barber')).toBe('retail');
    expect(suggestScene('GRAND OPENING', 300, 'exposed')).toBe('bakery');
  });
});

describe('suggestScene — overrides and defaults', () => {
  it('≥200 mm letters with no keyword → storefront', () => {
    expect(suggestScene('XYZ', 200, 'indoor')).toBe('bakery');
    expect(suggestScene('XYZ', 400, 'indoor')).toBe('bakery');
  });

  it('non-indoor home with no keyword → storefront', () => {
    expect(suggestScene('XYZ', 100, 'sheltered')).toBe('bakery');
    expect(suggestScene('XYZ', 100, 'exposed')).toBe('bakery');
  });

  it('≤150 mm + indoors with no keyword → living room', () => {
    expect(suggestScene('MAZZA', 150, 'indoor')).toBe('living');
    expect(suggestScene('MAZZA', 50, 'indoor')).toBe('living');
  });

  it('defaults: mid-size indoor → living; mid-size outdoor → bakery', () => {
    expect(suggestScene('MAZZA', 175, 'indoor')).toBe('living');
    expect(suggestScene('MAZZA', 175, 'exposed')).toBe('bakery');
    expect(suggestScene('', 175, 'indoor')).toBe('living');
  });

  it('a family name at desk size stays a living-room sign', () => {
    expect(suggestScene('THE MAZZAS', 120, 'indoor')).toBe('living');
  });
});

describe('scene meta', () => {
  it('all ten scenes exist with labels, mode words and captions', () => {
    expect(PRESENT_SCENES.map((s) => s.id)).toEqual([
      'bakery', 'retail', 'living', 'bar', 'playroom', 'office',
      'bedroom', 'studio', 'brick', 'greenery',
    ]);
    for (const s of PRESENT_SCENES) {
      expect(s.label.length).toBeGreaterThan(3);
      expect(s.brightLabel.length).toBeGreaterThan(0);
      expect(s.darkLabel.length).toBeGreaterThan(0);
      expect(s.caption.bright.length).toBeGreaterThan(20);
      expect(s.caption.dark.length).toBeGreaterThan(20);
      expect(presentSceneMeta(s.id)).toBe(s);
    }
  });

  it('mode words follow the spec: Day/Dusk storefronts, Lights up/Night bar', () => {
    expect(presentSceneMeta('bakery').darkLabel).toBe('Dusk');
    expect(presentSceneMeta('retail').darkLabel).toBe('Dusk');
    expect(presentSceneMeta('bar').brightLabel).toBe('Lights up');
    expect(presentSceneMeta('bar').darkLabel).toBe('Night');
    expect(presentSceneMeta('living').darkLabel).toBe('Night');
  });
});
