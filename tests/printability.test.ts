import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import ManifoldModule from 'manifold-3d';
import { setWasmLocator, type BuiltMesh } from '../src/kernel/build-solid';
import { material } from '../src/data/materials';
import {
  analysePart,
  assessPrintability,
  GENERIC_ORIENTATIONS,
  type PrintabilityContext,
} from '../src/printability/printability';
import type { KitPart } from '../src/kernel/part-set';

const require = createRequire(import.meta.url);
setWasmLocator(() => require.resolve('manifold-3d/manifold.wasm'));

const PETG = material('petg');
const CTX: PrintabilityContext = {
  material: PETG,
  nozzleMm: 0.4,
  usableBed: { x: 344, y: 344, z: 327 },
  wallMm: 2.4,
  baseMm: 2.4,
  faceMm: 2,
  depthMm: 40,
  plan: null,
  kernel: null,
};

type ManifoldObj = InstanceType<Awaited<ReturnType<typeof ManifoldModule>>['Manifold']>;

async function manifoldOf(build: (M: Awaited<ReturnType<typeof ManifoldModule>>) => ManifoldObj): Promise<BuiltMesh> {
  const wasm = await ManifoldModule({
    locateFile: () => require.resolve('manifold-3d/manifold.wasm'),
  });
  wasm.setup();
  const obj = build(wasm);
  const mesh = obj.getMesh();
  return {
    vertProperties: new Float32Array(mesh.vertProperties),
    triVerts: new Uint32Array(mesh.triVerts),
    numProp: mesh.numProp,
    volumeMm3: obj.volume(),
  };
}

function fixturePart(mesh: BuiltMesh, extra: Partial<KitPart> = {}): KitPart {
  return {
    id: 'fx-1',
    glyphIndex: 0,
    char: 'X',
    pieceNumber: null,
    role: 'connector',
    name: 'Fixture part',
    file: 'parts/fx-1.stl',
    mesh,
    volumeMm3: mesh.volumeMm3,
    grams: 1,
    sizeMm: [10, 10, 10],
    preRotZ: 0,
    printOrder: 1,
    glyphMin: [0, 0],
    ...extra,
  };
}

describe('printability fixtures (ENG §1, TECH-PLAN §4.3)', () => {
  it('a prismatic box passes in its role orientation', async () => {
    const mesh = await manifoldOf(({ Manifold }) =>
      Manifold.cube([60, 40, 10], true).translate([30, 20, 5]),
    );
    const { report, verdicts } = analysePart(fixturePart(mesh, { role: 'base' }), CTX);
    expect(report.resolution).toBe('pass');
    expect(report.bedFace!.areaMm2).toBeCloseTo(60 * 40, -1);
    expect(verdicts.filter((v) => v.level === 'error')).toHaveLength(0);
  });

  it('a part resting on a curved edge fails the flat bed face rule (PR-03)', async () => {
    // A sphere touches the bed at a point in EVERY orientation — the
    // purest "prints in the air" shape there is.
    const mesh = await manifoldOf(({ Manifold }) => Manifold.sphere(20, 48));
    const { report, verdicts } = analysePart(fixturePart(mesh), CTX, GENERIC_ORIENTATIONS);
    expect(report.resolution).toBe('blocked');
    const pr03 = verdicts.find((v) => v.id === 'PR-03');
    expect(pr03?.level).toBe('error');
    expect(pr03?.message).toContain('no flat face');
  });

  it('a cylinder on its side is rescued by rotation onto its end (chain step 1)', async () => {
    const mesh = await manifoldOf(({ Manifold }) =>
      Manifold.cylinder(60, 20, 20, 32, true).rotate([90, 0, 0]),
    );
    const { report } = analysePart(fixturePart(mesh), CTX, GENERIC_ORIENTATIONS);
    expect(report.resolution).toBe('rotated');
    expect(report.orientation.name).not.toBe('As designed');
    expect(report.bedFace!.areaMm2).toBeGreaterThan(1000); // the round end, π·20²
  });

  it('a ledge inside the channel is a forbidden zone and blocks (PR-04)', async () => {
    // An upside-down U: two feet on the bed, a 52 mm unsupported span
    // of ceiling between them — past PETG's 10 mm bridge limit, and as
    // a shell part the ceiling is the channel interior: forbidden.
    const mesh = await manifoldOf(({ Manifold }) => {
      const top = Manifold.cube([60, 40, 4], true).translate([30, 20, 8]);
      const legA = Manifold.cube([4, 40, 6], true).translate([2, 20, 3]);
      const legB = Manifold.cube([4, 40, 6], true).translate([58, 20, 3]);
      return Manifold.union([top, legA, legB]);
    });
    const part = fixturePart(mesh, { role: 'shell' });
    const { report, verdicts } = analysePart(part, CTX);
    expect(report.resolution).toBe('blocked');
    expect(report.overhang.forbiddenMm2).toBeGreaterThan(0.5);
    const pr04 = verdicts.find((v) => v.id === 'PR-04');
    expect(pr04?.level).toBe('error');
    expect(pr04?.message).toContain('print in the air');
  });

  it('the same ledge on a splittable piece offers the re-split fix (chain step 2)', async () => {
    const mesh = await manifoldOf(({ Manifold }) => {
      const top = Manifold.cube([60, 40, 4], true).translate([30, 20, 8]);
      const legA = Manifold.cube([4, 40, 6], true).translate([2, 20, 3]);
      const legB = Manifold.cube([4, 40, 6], true).translate([58, 20, 3]);
      return Manifold.union([top, legA, legB]);
    });
    const part = fixturePart(mesh, {
      role: 'shell',
      pieceNumber: 3,
      rect: { x0: 0, y0: 0, x1: 60, y1: 40 },
    });
    const { report, verdicts } = analysePart(part, CTX);
    expect(report.resolution).toBe('resplit');
    const fix = verdicts.find((v) => v.fix === 'resplit');
    expect(fix?.level).toBe('error');
    expect(fix?.data).toEqual({ glyphIndex: 0, axis: 'x', atMm: 30 });
  });

  it('sign-level list: thin walls block (PR-05) and ASA flats warn (PR-09)', async () => {
    const mesh = await manifoldOf(({ Manifold }) =>
      Manifold.cube([220, 60, 3], true).translate([110, 30, 1.5]),
    );
    const part = fixturePart(mesh, { role: 'base', sizeMm: [220, 60, 3] });
    const thin = assessPrintability([part], { ...CTX, wallMm: 1.2 });
    expect(thin.verdicts.some((v) => v.id === 'PR-05' && v.level === 'error')).toBe(true);
    const asa = assessPrintability([part], { ...CTX, material: material('asa') });
    expect(asa.verdicts.some((v) => v.id === 'PR-09' && v.level === 'warning')).toBe(true);
    const petg = assessPrintability([part], CTX);
    expect(petg.verdicts.some((v) => v.id === 'PR-09')).toBe(false);
  });
});
