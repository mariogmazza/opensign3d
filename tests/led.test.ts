import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseFont, layoutText, type GlyphLayout } from '../src/text-layout/layout';
import { layoutLeds, diffusionVerdict } from '../src/led/layout';
import { ledProduct, autoPsu, psuPlan, estimateDrop, LED_PRODUCTS } from '../src/led/products';
import { assessStep3 } from '../src/checks/step3';
import { defaultProject, type SignProject } from '../src/state/project';
import { scoreSeam } from '../src/splitting/planner';

function loadFontFile(name: string) {
  const path = fileURLToPath(new URL(`../public/fonts/${name}`, import.meta.url));
  const buf = readFileSync(path);
  return parseFont(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

const BASE = { wallMm: 2.4, baseMm: 2.4, depthMm: 40, lit: true };

function frameGlyph(stroke: number, size = 100): GlyphLayout {
  const inset = stroke;
  return {
    char: 'O',
    rings: [
      { points: [[0, 0], [size, 0], [size, size], [0, size]] },
      {
        points: [
          [inset, inset],
          [size - inset, inset],
          [size - inset, size - inset],
          [inset, size - inset],
        ],
      },
    ],
    minX: 0,
    minY: 0,
    widthMm: size,
    heightMm: size,
    areaMm2: size * size - (size - 2 * stroke) * (size - 2 * stroke),
  };
}

function projectWith(patch: Partial<SignProject>): SignProject {
  return { ...defaultProject('OPEN'), ...patch };
}

describe('LED product library (ENG §3.1)', () => {
  it('every product carries the quantitative fields the engine needs', () => {
    for (const p of LED_PRODUCTS) {
      expect(p.widthMm).toBeGreaterThan(0);
      expect(p.ledsPerM).toBeGreaterThan(0);
      expect(p.cutEveryMm).toBeGreaterThan(0);
      expect([5, 12, 24]).toContain(p.voltage);
      if (p.kind === 'module') expect(p.wattsPerModule).toBeGreaterThan(0);
      else expect(p.wattsPerM).toBeGreaterThan(0);
    }
  });
  it('the default project product exists and is the 5 V maker strip (dossier R1)', () => {
    const p = ledProduct(defaultProject().ledProductId);
    expect(p.kind).toBe('strip');
    expect(p.voltage).toBe(5);
  });
});

describe('centreline layout on real glyphs', () => {
  const anton = loadFontFile('Anton-Regular.ttf');

  it('I at 150 mm: strip length is sane (a centreline, not a perimeter)', () => {
    const layout = layoutText(anton, 'I', 150);
    const led = layoutLeds(layout.glyphs, { ...BASE, product: ledProduct('strip-10mm-60') });
    const g = led.glyphs[0]!;
    // The stem centreline runs most of the letter height — and is NOT
    // the ~358 mm outline perimeter a broken skeleton would report.
    expect(g.totalLengthMm).toBeGreaterThan(90);
    expect(g.totalLengthMm).toBeLessThan(200);
    expect(g.runs.length).toBe(1);
    expect(g.wireHole).not.toBeNull();
    expect(g.minClearWidthMm).toBeGreaterThan(10); // fits the 10 mm strip
  });

  it('O at 150 mm: one loop run, length near the centreline perimeter', () => {
    const layout = layoutText(anton, 'O', 150);
    const led = layoutLeds(layout.glyphs, { ...BASE, product: ledProduct('strip-10mm-60') });
    const g = led.glyphs[0]!;
    expect(g.totalLengthMm).toBeGreaterThan(250);
    expect(g.totalLengthMm).toBeLessThan(430);
    expect(g.joints).toBeLessThanOrEqual(6);
  });

  it('cut points snap down to the product interval and report the offcut', () => {
    const layout = layoutText(anton, 'I', 150);
    const led = layoutLeds(layout.glyphs, { ...BASE, product: ledProduct('strip-10mm-60') });
    const run = led.glyphs[0]!.runs[0]!;
    expect(run.fittedMm % 50).toBe(0);
    expect(run.fittedMm).toBeLessThanOrEqual(run.lengthMm);
    expect(run.offcutMm).toBeCloseTo(run.lengthMm - run.fittedMm, 6);
  });

  it('watts come from the fitted length × the product W/m, and the PSU rounds up a stocked size', () => {
    const layout = layoutText(anton, 'OPEN', 150);
    const led = layoutLeds(layout.glyphs, { ...BASE, product: ledProduct('strip-10mm-60') });
    expect(led.totalWatts).toBeCloseTo((led.fittedLengthMm / 1000) * 14.4, 1);
    expect(led.psu.watts).toBe(autoPsu(led.totalWatts).watts);
    expect(led.psu.loadPct).toBeLessThanOrEqual(100 / 1.25 + 0.01);
  });
});

describe('fit gate fixtures (EL-01 / EL-06)', () => {
  it('an 8 mm stroke cannot fit a 10 mm strip: EL-01 blocks with the letter named', () => {
    const led = layoutLeds([frameGlyph(8)], { ...BASE, product: ledProduct('strip-10mm-60') });
    expect(led.glyphs[0]!.minClearWidthMm).toBeLessThan(10);
    const verdicts = assessStep3(projectWith({}), led);
    const el01 = verdicts.find((v) => v.id === 'EL-01');
    expect(el01?.level).toBe('error');
    expect(el01?.message).toContain('Letter O');
    expect(el01?.fix).toBe('narrower-strip');
  });

  it('the same letter passes with room to spare at a 30 mm stroke', () => {
    const led = layoutLeds([frameGlyph(30)], { ...BASE, product: ledProduct('strip-10mm-60') });
    const verdicts = assessStep3(projectWith({}), led);
    expect(verdicts.some((v) => v.id === 'EL-01' && v.level === 'error')).toBe(false);
  });

  it('a 3 mm slit has nowhere for a wire hole: EL-06 blocks (never silent)', () => {
    const led = layoutLeds([frameGlyph(3)], { ...BASE, product: ledProduct('strip-10mm-60') });
    expect(led.glyphs[0]!.wireHole).toBeNull();
    const verdicts = assessStep3(projectWith({}), led);
    expect(verdicts.find((v) => v.id === 'EL-06')?.level).toBe('error');
  });

  it('neon in a thin letter breaks the groove-wall rule: EL-02 blocks', () => {
    const led = layoutLeds([frameGlyph(8)], { ...BASE, product: ledProduct('neon-6x12') });
    const verdicts = assessStep3(projectWith({ lightingMode: 'neon', ledProductId: 'neon-6x12' }), led);
    expect(verdicts.find((v) => v.id === 'EL-02')?.level).toBe('error');
  });
});

describe('diffusion D/P (ENG §3.3)', () => {
  it('the verdict table: ≥1.5 even, 1.0–1.5 scallop, <1.0 dots', () => {
    expect(diffusionVerdict(2.14)).toBe('even');
    expect(diffusionVerdict(1.5)).toBe('even');
    expect(diffusionVerdict(1.2)).toBe('scallop');
    expect(diffusionVerdict(1.0)).toBe('scallop');
    expect(diffusionVerdict(0.8)).toBe('dots');
  });

  it('the verdict flips with depth: shallow dots, deeper even', () => {
    const anton = loadFontFile('Anton-Regular.ttf');
    const layout = layoutText(anton, 'I', 150);
    const product = ledProduct('strip-10mm-60'); // P = 16.7 mm
    const shallow = layoutLeds(layout.glyphs, { ...BASE, depthMm: 18, product });
    expect(shallow.diffusion.verdict).toBe('dots');
    const deep = layoutLeds(layout.glyphs, { ...BASE, depthMm: 60, product });
    expect(deep.diffusion.verdict).toBe('even');
  });

  it('dots block only when the user asked for an even glow (EL-07)', () => {
    const anton = loadFontFile('Anton-Regular.ttf');
    const layout = layoutText(anton, 'I', 150);
    const led = layoutLeds(layout.glyphs, {
      ...BASE,
      depthMm: 18,
      product: ledProduct('strip-10mm-60'),
    });
    const even = assessStep3(projectWith({ qualityTarget: 'even', depthMm: 18 }), led);
    expect(even.find((v) => v.id === 'EL-07')?.level).toBe('error');
    const standard = assessStep3(projectWith({ qualityTarget: 'standard', depthMm: 18 }), led);
    expect(standard.find((v) => v.id === 'EL-07')?.level).toBe('warning');
  });

  it('a denser strip halves the pitch and rescues a shallow letter', () => {
    const anton = loadFontFile('Anton-Regular.ttf');
    const layout = layoutText(anton, 'I', 150);
    const sparse = layoutLeds(layout.glyphs, { ...BASE, depthMm: 24, product: ledProduct('strip-10mm-60') });
    const dense = layoutLeds(layout.glyphs, { ...BASE, depthMm: 24, product: ledProduct('strip-10mm-120') });
    expect(dense.diffusion.ratio).toBeGreaterThan(sparse.diffusion.ratio * 1.9);
    expect(dense.diffusion.verdict).toBe('even');
  });
});

describe('power: PSU + voltage drop (ENG §3.4, R9)', () => {
  it('autoPsu picks the smallest LRS size over load × 1.25 (dossier R4/R10)', () => {
    expect(autoPsu(10).watts).toBe(35);
    expect(autoPsu(40).watts).toBe(50);
    expect(autoPsu(100).watts).toBe(150);
  });

  it('blocks automatic catalog overloads, but not the exact 80% boundary', () => {
    const p = projectWith({ ledProductId: 'strip-10mm-60', voltage: 12 });
    const led = layoutLeds([frameGlyph(30)], { ...BASE, product: ledProduct(p.ledProductId) });
    for (const load of [160, 160.01, 180, 501]) {
      const plan = psuPlan(load);
      expect(plan.overridden).toBe(false);
      const verdict = assessStep3(p, { ...led, psu: plan }).find((v) => v.id === 'EL-04');
      if (load === 160) expect(verdict).toBeUndefined();
      else {
        expect(verdict?.level).toBe('error');
        expect(verdict?.fix).toBeUndefined();
      }
    }
  });

  it('a manual override loaded past 80% blocks (EL-04)', () => {
    const anton = loadFontFile('Anton-Regular.ttf');
    const layout = layoutText(anton, 'OPEN', 150);
    const led = layoutLeds(layout.glyphs, {
      ...BASE,
      product: ledProduct('strip-10mm-120'),
      psuOverrideW: 15,
    });
    expect(led.psu.loadPct).toBeGreaterThan(80);
    const verdicts = assessStep3(
      projectWith({ psuOverrideW: 15, ledProductId: 'strip-10mm-120' }),
      led,
    );
    expect(verdicts.find((v) => v.id === 'EL-04')?.level).toBe('error');
  });

  it('drop estimate: 60 W at the end of 4 m of 12 V feed loses >5%', () => {
    const drop = estimateDrop(60, 12, 4000);
    expect(drop.pct).toBeGreaterThan(5);
    const ok = estimateDrop(10, 12, 1000);
    expect(ok.pct).toBeLessThan(3);
    expect(ok.injectionPoints).toBe(0);
  });

  it('a long 12 V chain earns injection points and a DROP verdict', () => {
    const glyphs = Array.from({ length: 30 }, (_, i) => {
      const base = frameGlyph(30);
      const dx = i * 110;
      return {
        ...base,
        char: 'O',
        minX: dx,
        rings: base.rings.map((r) => ({
          points: r.points.map(([x, y]) => [x + dx, y] as [number, number]),
        })),
      };
    });
    const led = layoutLeds(glyphs, { ...BASE, product: ledProduct('strip-10mm-120') });
    expect(led.longestFeedMm).toBeGreaterThan(5000);
    expect(led.drop.injectionPoints).toBeGreaterThanOrEqual(1);
    const verdicts = assessStep3(projectWith({ ledProductId: 'strip-10mm-120' }), led);
    expect(verdicts.some((v) => v.id === 'DROP')).toBe(true);
  });

  it('a voltage mismatch between product and project is stopped (R7)', () => {
    const anton = loadFontFile('Anton-Regular.ttf');
    const layout = layoutText(anton, 'I', 150);
    const led = layoutLeds(layout.glyphs, { ...BASE, product: ledProduct('strip-10mm-120-24v') });
    const verdicts = assessStep3(
      projectWith({ ledProductId: 'strip-10mm-120-24v', voltage: 12 }),
      led,
    );
    expect(verdicts.find((v) => v.id === 'R7')?.level).toBe('error');
  });

  it('PSU inside the largest letter: a brick that cannot fit blocks (EL-05)', () => {
    const small = { ...frameGlyph(30), widthMm: 60, heightMm: 60 };
    const led = layoutLeds([small], { ...BASE, product: ledProduct('strip-10mm-120'), psuOverrideW: undefined });
    // Force a big load so the auto PSU is a big brick: use many letters.
    const many = Array.from({ length: 12 }, () => ({ ...small }));
    const big = layoutLeds(many, { ...BASE, product: ledProduct('strip-10mm-120') });
    void led;
    const verdicts = assessStep3(
      projectWith({ ledProductId: 'strip-10mm-120', psuLocation: 'inside-largest-letter' }),
      big,
    );
    expect(verdicts.find((v) => v.id === 'EL-05')?.level).toBe('error');
  });
});

describe('planner ledPath cost (ENG §2.2)', () => {
  it('a seam running along the LED path costs more than one crossing it', () => {
    const g = frameGlyph(30, 200);
    // LED path: the frame centreline — a horizontal run at y = 100.
    const alongPath: Array<[number, number]> = [];
    for (let x = 2; x <= 198; x += 4) alongPath.push([x, 100]);
    // A vertical seam at x=100 crosses the horizontal path once.
    const crossing = scoreSeam(g, 'x', 100, alongPath);
    // A horizontal seam at y=100 runs along the path.
    const running = scoreSeam(g, 'y', 100, alongPath);
    expect(crossing.ledPath).toBeLessThan(0.35);
    expect(running.ledPath).toBeGreaterThan(0.6);
    expect(running.cost).toBeGreaterThan(crossing.cost);
    // And without LED data the term is zero (Phase 2 behaviour kept).
    expect(scoreSeam(g, 'y', 100).ledPath).toBe(0);
  });
});
