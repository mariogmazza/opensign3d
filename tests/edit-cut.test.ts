import { describe, expect, it } from 'vitest';
import { clampCutPosition, pinManualCut } from '../src/splitting/edit-cut';
import type { ManualCut } from '../src/splitting/planner';

describe('guided cut editing', () => {
  const original: ManualCut = { glyphIndex: 0, axis: 'x', atMm: 35, connector: 'dovetail' };
  it('pins once and keeps the connector on repeated nudges', () => {
    const pinned = pinManualCut([], original, 100)!;
    const nudged = pinManualCut(pinned.cuts, { glyphIndex: 0, axis: 'x', atMm: 36 }, 100, pinned.index)!;
    expect(nudged.cuts).toEqual([{ ...original, atMm: 36 }]);
    expect(nudged.index).toBe(0);
    expect(pinManualCut(nudged.cuts, { glyphIndex: 0, axis: 'x', atMm: 36 }, 100)!.cuts).toHaveLength(1);
  });
  it('clamps drags to safe edge margins and rejects tiny axes', () => {
    expect(clampCutPosition(-1, 100)).toBe(12);
    expect(clampCutPosition(102, 100)).toBe(88);
    expect(clampCutPosition(12, 24)).toBeNull();
    expect(clampCutPosition(NaN, 100)).toBeNull();
  });
  it('does not overwrite a different cut when dragged onto it', () => {
    const cuts: ManualCut[] = [original, { ...original, atMm: 55, connector: 'boss' }];
    expect(pinManualCut(cuts, { ...original, atMm: 55 }, 100, 0)).toBeNull();
    expect(cuts[1]!.connector).toBe('boss');
  });
});
