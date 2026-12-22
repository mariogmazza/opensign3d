import * as THREE from 'three';
import { currentDisplay, currentLayout, currentLed } from '../state/derived';
import { project } from '../state/project';
import { ledProduct } from '../led/products';
import { material } from '../data/materials';
import { meshObject } from './Viewport3D';
import { ledScenePoints, nightGlow } from './scene-data';
import {
  registerPresentBuilder,
  type PresentBuildResult,
  type PresentCameraPreset,
} from './present-registry';
import { presentSceneMeta } from './present-suggest';
import type { PresentPreset, PresentSceneId } from '../state/ui';

export { suggestScene, PRESENT_SCENES, presentSceneMeta } from './present-suggest';

/**
 * Wave 9 — "Present my sign" scene builders (spec §2). Ports of the
 * verified prototype (prototypes/wave9-presentation/) into the app:
 * the sign is the user's REAL sign (currentDisplay meshes, real
 * colours, real glow mode) at true scale; the room is built around
 * it in metres, Y-up, wall front surface at z=0, camera at +z. The
 * returned root group carries rotation.x = +90° into the stage's
 * Z-up world (see present-registry.ts). All textures are procedural
 * canvas — no external assets, offline-safe.
 *
 * Polish over the prototype (Mario's review): bakery/retail windows
 * are shadow-boxes with real interior silhouettes (shelves, jars,
 * counter, lamps) behind a glass sheen; bar bottles are lathe-turned
 * silhouettes with necks; the sign glow uses the prototype's gentle
 * light curve (0.10 + 0.80k) so faces don't blow out at dusk/night.
 */

/* ---------------- deterministic rng (stable screenshots) ---------------- */
let seed = 1234567;
function rnd(): number {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

/* ---------------- procedural textures (prototype ports) ---------------- */
function canvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  rx = 1,
  ry = 1,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const brickTex = (base: string, mortar: string) =>
  canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = mortar;
    g.fillRect(0, 0, w, h);
    g.fillStyle = base;
    const bh = 30, bw = 82;
    for (let y = 0, i = 0; y < h; y += bh, i++) {
      const off = (i % 2) * bw / 2;
      for (let x = -bw; x < w + bw; x += bw) g.fillRect(x + off + 3, y + 3, bw - 6, bh - 6);
    }
    g.fillStyle = 'rgba(0,0,0,0.05)';
    for (let i = 0; i < 900; i++) g.fillRect(rnd() * w, rnd() * h, 2, 2);
  }, 3, 1.6);
const plasterTex = (base: string, soft = false) =>
  canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    /* `soft` halves the speckle contrast — at night a wall should go
     * quiet so the sign can be loud (design review: bar sparkle). */
    const a = soft ? 0.45 : 1;
    const n = soft ? 800 : 1600;
    g.fillStyle = `rgba(255,255,255,${0.05 * a})`;
    for (let i = 0; i < n; i++) g.fillRect(rnd() * w, rnd() * h, 2, 2);
    g.fillStyle = `rgba(0,0,0,${0.04 * a})`;
    for (let i = 0; i < n / 2; i++) g.fillRect(rnd() * w, rnd() * h, 2, 2);
  }, 2, 1);
const woodTex = (base: string, line: string) =>
  canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const ph = 64;
    for (let y = 0; y < h; y += ph) {
      g.fillStyle = line;
      g.fillRect(0, y, w, 3);
      g.fillStyle = 'rgba(0,0,0,0.06)';
      for (let i = 0; i < 26; i++) g.fillRect(rnd() * w, y + 6 + rnd() * (ph - 12), 20 + rnd() * 60, 1.5);
    }
  }, 2.5, 2.5);
const stripesTex = (a: string, b: string) =>
  canvasTex(256, 256, (g, w, h) => {
    const sw = 32;
    for (let x = 0, i = 0; x < w; x += sw, i++) {
      g.fillStyle = i % 2 ? a : b;
      g.fillRect(x, 0, sw, h);
    }
    g.fillStyle = 'rgba(0,0,0,0.05)';
    g.fillRect(0, h - 10, w, 10);
  }, 3, 1);
const concreteTex = () =>
  canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#9aa0a3';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i < 2600; i++) g.fillRect(rnd() * w, rnd() * h, 2, 2);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 1600; i++) g.fillRect(rnd() * w, rnd() * h, 2, 2);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 3;
    g.strokeRect(1, 1, w - 2, h - 2);
  }, 4, 4);
const rugTex = () =>
  canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#C96F4A';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#E8B04B';
    g.lineWidth = 6;
    g.strokeRect(18, 18, w - 36, h - 36);
    g.strokeStyle = '#7A9B76';
    g.lineWidth = 3;
    g.strokeRect(34, 34, w - 68, h - 68);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    for (let y = 52; y < h - 40; y += 24)
      for (let x = 52; x < w - 40; x += 24) {
        g.beginPath();
        g.arc(x, y, 3.5, 0, 7);
        g.fill();
      }
  });
function glowSprite(color: string): THREE.Sprite {
  const t = canvasTex(256, 256, (g) => {
    // Design review §F: feathered falloff with NO detectable edge —
    // a long, low tail instead of a plateau that reads as a disc.
    const r = g.createRadialGradient(128, 128, 4, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,255,255,0.55)');
    r.addColorStop(0.35, 'rgba(255,255,255,0.20)');
    r.addColorStop(0.7, 'rgba(255,255,255,0.05)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
  });
  const m = new THREE.SpriteMaterial({
    map: t,
    color: new THREE.Color(color),
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Sprite(m);
}
/** Round soft dot texture for the neon point trail. */
function dotTexture(): THREE.CanvasTexture {
  return canvasTex(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
}

/* ---------------- small builders (prototype ports) ---------------- */
type MatOpts = {
  rough?: number;
  metal?: number;
  map?: THREE.Texture;
  emissive?: string | number;
  ei?: number;
  transparent?: boolean;
  opacity?: number;
};
function M(color: string | number, o: MatOpts = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color as string),
    roughness: o.rough ?? 0.85,
    metalness: o.metal ?? 0,
    ...(o.map ? { map: o.map } : {}),
    ...(o.emissive !== undefined
      ? { emissive: new THREE.Color(o.emissive as string), emissiveIntensity: o.ei ?? 1 }
      : {}),
    ...(o.transparent ? { transparent: true, opacity: o.opacity ?? 1 } : {}),
  });
}
function box(
  parent: THREE.Object3D, w: number, h: number, d: number, mat: THREE.Material,
  x = 0, y = 0, z = 0, shadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (shadow) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  parent.add(m);
  return m;
}
function cyl(
  parent: THREE.Object3D, rt: number, rb: number, h: number, mat: THREE.Material,
  x = 0, y = 0, z = 0, seg = 20,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function ball(
  parent: THREE.Object3D, r: number, mat: THREE.Material,
  x = 0, y = 0, z = 0, sy = 1,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), mat);
  m.position.set(x, y, z);
  m.scale.y = sy;
  m.castShadow = true;
  parent.add(m);
  return m;
}
function plane(
  parent: THREE.Object3D, w: number, h: number, mat: THREE.Material,
  x = 0, y = 0, z = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/* ---------------- the user's real sign ---------------- */

export interface SignBuild {
  /** Metre-space mount: origin at sign centre-x, sign bottom, back
   *  plane z=0. Position it, then it stands at true scale. */
  mount: THREE.Group;
  wM: number;
  hM: number;
  dM: number;
  /** Cross-fade the sign's own glow: k = 0 daylight … 1 full night. */
  applyGlow: (k: number) => void;
  glowColor: string;
}

function buildSign(): SignBuild | null {
  const display = currentDisplay.value;
  if (!display || display.length === 0) return null;
  const p = project.value;
  const colors = p.colors;
  const led = currentLed.value;
  const plan = nightGlow(
    p.lightingMode,
    colors,
    led?.diffusion ?? { verdict: 'even', pMm: 10 },
  );
  const inner = new THREE.Group();
  const faceMats: THREE.MeshStandardMaterial[] = [];
  const shellMats: THREE.MeshStandardMaterial[] = [];
  for (const glyph of display) {
    const base = meshObject(glyph.base, colors.base, 1);
    if (base) {
      (base.material as THREE.MeshStandardMaterial).roughness = 0.6;
      base.position.set(glyph.minX, glyph.minY, 0);
      inner.add(base);
    }
    const shell = meshObject(glyph.shell, colors.shell, 1, {
      emissive: plan.shellColor,
      emissiveIntensity: 0,
    });
    if (shell) {
      shellMats.push(shell.material as THREE.MeshStandardMaterial);
      shell.position.set(glyph.minX, glyph.minY, 0);
      inner.add(shell);
    }
    const face = meshObject(glyph.face, colors.face, 1, {
      emissive: plan.faceColor,
      emissiveIntensity: 0,
    });
    if (face) {
      const fm = face.material as THREE.MeshStandardMaterial;
      fm.roughness = 0.42;
      faceMats.push(fm);
      face.position.set(glyph.minX, glyph.minY, 0);
      inner.add(face);
    }
  }
  if (inner.children.length === 0) return null;

  /* Neon: the tube lives at the real LED path. pathPoints are
   * medial-axis grid samples (scan order, not a path), so — exactly
   * like the Wave 7 glow stage — the tube is drawn as a dense trail
   * of glowing points at the real pitch, over the coral-lit face. */
  let neonPoints: THREE.Points | null = null;
  let neonMat: THREE.PointsMaterial | null = null;
  if (p.lightingMode === 'neon' && led) {
    const product = ledProduct(p.ledProductId);
    const prod = product.kind === 'neon' ? product : ledProduct('neon-6x12');
    const baseMm = material(p.material).adhesion.baseMinMm;
    const pts: number[] = [];
    for (const g of led.glyphs) {
      const scene = ledScenePoints(g, prod, p.depthMm, baseMm);
      for (const pt of scene.points) pts.push(pt.x, pt.y, pt.z);
    }
    if (pts.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
      neonMat = new THREE.PointsMaterial({
        color: new THREE.Color('#FF8A75'),
        // PointsMaterial size is a world-unit uniform — it is NOT
        // scaled by the parent group (positions are, via the model
        // matrix). The group is scaled 0.001 into metres, so the
        // tube width is set in metres here: ~6mm of glowing core.
        size: 0.0062,
        sizeAttenuation: true,
        map: dotTexture(),
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      neonPoints = new THREE.Points(geo, neonMat);
      inner.add(neonPoints);
    }
  }

  const bbox = new THREE.Box3().setFromObject(inner);
  const size = new THREE.Vector3();
  bbox.getSize(size);
  inner.position.set(-(bbox.min.x + bbox.max.x) / 2, -bbox.min.y, -bbox.min.z);

  const scaled = new THREE.Group();
  scaled.scale.setScalar(0.001);
  scaled.add(inner);
  const mount = new THREE.Group();
  mount.add(scaled);

  const wM = size.x / 1000;
  const hM = size.y / 1000;
  const dM = size.z / 1000;

  /* Glow sprite + point light, in metre space around the mount.
   * The shared glow recipe (design review §F, all scenes): peak
   * capped below clipping, falloff feathered with no visible edge,
   * pool elliptical (wider than tall, like real wall-wash), and ZERO
   * halo in day states — a lit sign at noon is a physics error. */
  const glowColor =
    p.lightingMode === 'halo' ? '#FFC53D' : p.lightingMode === 'neon' ? '#FF5A3C' : plan.faceColor;
  const sprite = glowSprite(glowColor);
  const halo = p.lightingMode === 'halo';
  sprite.scale.set(wM * (halo ? 1.8 : 1.65), Math.max(hM * 2.7, 0.45), 1);
  sprite.position.set(0, hM / 2, halo ? -0.1 : -dM * 0.4);
  mount.add(sprite);
  const lightBase = 2.4 * Math.min(3, Math.max(0.6, wM));
  const light = new THREE.PointLight(
    new THREE.Color(glowColor),
    0,
    Math.max(7, wM * 4),
    1.6,
  );
  light.position.set(0, hM / 2, halo ? -0.42 : dM + 1.2);
  mount.add(light);

  const lit = p.lightingMode !== 'none';
  const applyGlow = (k: number) => {
    const kk = Math.min(1.15, Math.max(0, k));
    const k1 = Math.min(1, kk);
    // Faces read as coloured plastic in day (~10% emissive), light
    // sources only as k → 1.
    const emissiveCurve = 0.05 + 0.95 * k1 * k1;
    for (const m of faceMats) {
      m.emissiveIntensity = Math.min(1.05, plan.faceEmissive * emissiveCurve);
    }
    for (const m of shellMats) {
      m.emissiveIntensity = Math.min(0.85, plan.shellEmissive * emissiveCurve);
    }
    if (neonMat) {
      neonMat.opacity = lit ? 0.25 + 0.75 * k1 : 0;
    }
    if (neonPoints) neonPoints.visible = lit;
    sprite.visible = lit;
    // Halo fades IN only past k=0.25: day states get none at all.
    const haloT = Math.min(1, Math.max(0, (kk - 0.25) / 0.75));
    (sprite.material as THREE.SpriteMaterial).opacity = lit
      ? Math.min(0.62, 0.46 * haloT * (halo ? 1.3 : 1))
      : 0;
    light.intensity = lit ? lightBase * Math.min(1, Math.max(0, (kk - 0.2) / 0.8)) * 0.95 : 0;
  };
  applyGlow(0.2);
  return { mount, wM, hM, dM, applyGlow, glowColor };
}

/* ---------------- scene scaffolding ---------------- */

interface SceneLights {
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
}

function baseLights(root: THREE.Group, s: number): SceneLights {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a68, 0.9);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.position.set(4.5 * s, 7 * s, 6 * s);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  const sc = sun.shadow.camera;
  sc.left = -9 * s;
  sc.right = 9 * s;
  sc.top = 9 * s;
  sc.bottom = -4 * s;
  sc.near = 0.5;
  sc.far = 40 * s;
  sun.shadow.bias = -0.0004;
  root.add(sun);
  root.add(sun.target);
  return { hemi, sun };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

interface PresetOpts {
  cx: number;
  cy: number;
  w: number;
  h: number;
  /** Room-family scenes frame wider by default (furniture matters). */
  roomy?: boolean;
  street: PresentCameraPreset;
  threeQuarter?: PresentCameraPreset;
}

function presetsFor(o: PresetOpts): Record<PresentPreset, PresentCameraPreset> {
  /* Design review §A: the default cameras frame the SIGN, not the
   * set — hero ≥ ~45% of portrait frame width, dead area above the
   * set ≤ ~10%. Distances scale off the sign's real width (portrait
   * half-HFOV ≈ 17.3° after the stage's 1.3× pull-back), so a small
   * desk sign gets a close camera and a long shop sign a wide one.
   * The wide "street/door" preset carries the room context. */
  const frontDist = clamp(o.w * 1.9, 1.5, 15);
  const tqDist = clamp(o.w * 2.2, 1.7, 17);
  return {
    front: {
      target: [o.cx, o.cy, 0.2],
      pos: [o.cx, o.cy + o.h * 0.05, frontDist],
    },
    'three-quarter': o.threeQuarter ?? {
      target: [o.cx, o.cy, 0.2],
      pos: [o.cx + tqDist * 0.36, o.cy + o.h * 0.4 + 0.25, tqDist * 0.93],
    },
    street: o.street,
    closeup: {
      target: [o.cx, o.cy, 0.1],
      pos: [o.cx + o.w * 0.16, o.cy + o.h * 0.12, clamp(o.w * 0.85, 1.0, 6)],
    },
  };
}

interface SceneCtx {
  sign: SignBuild;
  /** Room scale: the room grows around a wide sign; the sign never shrinks. */
  s: number;
  fits: boolean;
}

/** Room scale from the sign's true width vs the scene's native wall. */
function roomScale(signWM: number, wallWidthM: number): { s: number; fits: boolean } {
  const maxSign = wallWidthM * 0.66;
  const s = signWM > maxSign ? signWM / maxSign : 1;
  return { s, fits: s <= 2.5 };
}

function finishRoot(
  root: THREE.Group,
  parts: {
    applyMode: (dark: boolean) => void;
    presets: Record<PresentPreset, PresentCameraPreset>;
    bg: { bright: string; dark: string };
    fits: boolean;
    sign: SignBuild;
  },
): PresentBuildResult {
  root.rotation.x = Math.PI / 2; // prototype space → stage Z-up space
  return {
    group: root,
    applyMode: parts.applyMode,
    presets: parts.presets,
    bg: parts.bg,
    fitsRoom: parts.fits,
    signSizeM: { w: parts.sign.wM, h: parts.sign.hM },
  };
}

/* ---------------- plain-wall fallback (sign too wide for a room) ------- */

function buildPlainWall(sign: SignBuild): PresentBuildResult {
  const root = new THREE.Group();
  const { hemi, sun } = baseLights(root, 1);
  const wallW = Math.max(sign.wM * 1.4, 4.5);
  const wallH = Math.max(sign.hM * 3.4, 3.4);
  box(root, wallW, wallH, 0.25, M(0xffffff, { map: plasterTex('#EFE6D8'), rough: 0.95 }), 0, wallH / 2, -0.13, false);
  const floor = plane(root, wallW * 1.6, 7, M(0xffffff, { map: woodTex('#B0824F', '#8A6136'), rough: 0.85 }), 0, 0, 3.2);
  floor.rotation.x = -Math.PI / 2;
  const cy = Math.max(1.5, wallH / 2);
  sign.mount.position.set(0, cy - sign.hM / 2, 0.05);
  root.add(sign.mount);
  const applyMode = (dark: boolean) => {
    hemi.intensity = dark ? 0.35 : 0.9;
    sun.intensity = dark ? 0.15 : 2.2;
    sign.applyGlow(dark ? 1 : 0.2);
  };
  applyMode(false);
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: 0, cy, w: sign.wM, h: sign.hM, roomy: true,
      street: { target: [0, cy, 0.2], pos: [1.2, cy + 0.3, clamp(sign.wM * 3.2, 5, 18)] },
    }),
    bg: { bright: '#E8DFD2', dark: '#232A36' },
    fits: false,
    sign,
  });
}

/* ---------------- storefronts: bakery + retail ---------------- */

function buildStorefront(sign: SignBuild, variant: 'bakery' | 'retail'): PresentBuildResult {
  const meta = presentSceneMeta(variant);
  const { s, fits } = roomScale(sign.wM, meta.wallWidthM);
  if (!fits) return buildPlainWall(sign);
  const root = new THREE.Group();
  const room = new THREE.Group();
  room.scale.setScalar(s);
  root.add(room);
  const { hemi, sun } = baseLights(room, 1);
  const bakery = variant === 'bakery';

  const brick = M(0xffffff, { map: brickTex('#E9DFCE', '#CBB99E'), rough: 0.95 });
  box(room, 15, 5.6, 0.3, brick, 0, 2.8, -0.15, false); // wall
  box(room, 15, 0.5, 0.34, M(0x51606e), 0, 5.85, -0.15); // cornice
  const ground = plane(room, 15, 6, M(0xffffff, { map: concreteTex(), rough: 1 }), 0, 0, 3);
  ground.rotation.x = -Math.PI / 2;
  box(room, 15, 0.06, 1.6, M(0x5d6468, { rough: 1 }), 0, 0.03, 6.4, false); // street

  /* Windows as shadow-boxes: frame proud of the wall, warm lit back
   * plane, real silhouettes inside, glass sheen in front. */
  const frame = M(0x2f3e46, { rough: 0.5, metal: 0.3 });
  const winBackMat = new THREE.MeshStandardMaterial({
    color: 0xffd9a0, emissive: 0xffb45e, emissiveIntensity: 0.5, roughness: 0.4,
  });
  const silhouette = M(0x6b4226, { rough: 1 });
  const sheen = new THREE.MeshStandardMaterial({
    color: 0xcfe4ef, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.16,
  });
  /* Day glass (design review): dark teal-grey with a dim interior
   * behind it and a diagonal reflection streak — lit cream panels
   * are a dusk behaviour only. Streaks show in day, hide at dusk. */
  const streakMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false,
  });
  const streaks: THREE.Mesh[] = [];
  const windowInterior = (wx: number, ww: number, kind: 'bakery' | 'goods' | 'rail') => {
    // Border frame (jambs + head + sill), never a solid block — the
    // interior must be visible through the opening.
    box(room, ww + 0.26, 0.13, 0.26, frame, wx, 2.635, 0.13);
    box(room, ww + 0.26, 0.13, 0.26, frame, wx, 0.265, 0.13);
    box(room, 0.13, 2.24, 0.26, frame, wx - ww / 2 - 0.065, 1.45, 0.13);
    box(room, 0.13, 2.24, 0.26, frame, wx + ww / 2 + 0.065, 1.45, 0.13);
    plane(room, ww, 2.24, winBackMat, wx, 1.45, 0.03); // interior back
    if (kind === 'bakery') {
      // shelves with jars + bread silhouettes, counter, lamp balls
      for (const sy of [1.15, 1.85]) {
        box(room, ww * 0.82, 0.05, 0.1, silhouette, wx, sy, 0.1, false);
        for (let i = 0; i < 4; i++) {
          const jx = wx - ww * 0.32 + i * ww * 0.21;
          cyl(room, 0.055, 0.055, 0.16 + (i % 2) * 0.07, silhouette, jx, sy + 0.12, 0.1, 10);
        }
      }
      box(room, ww * 0.84, 0.5, 0.12, silhouette, wx, 0.42, 0.1, false); // counter
      for (let i = -1; i <= 1; i++) {
        cyl(room, 0.008, 0.008, 0.35, silhouette, wx + i * ww * 0.26, 2.42, 0.12, 6);
        const lamp = ball(room, 0.085, M(0xffc978, { emissive: 0xffb45e, ei: 0.7 }), wx + i * ww * 0.26, 2.2, 0.12, 1);
        lamp.castShadow = false;
      }
    } else if (kind === 'goods') {
      for (const sy of [1.0, 1.7]) {
        box(room, ww * 0.82, 0.05, 0.1, silhouette, wx, sy, 0.1, false);
        for (let i = 0; i < 3; i++) {
          box(room, 0.22, 0.3 + (i % 2) * 0.12, 0.14, silhouette, wx - ww * 0.28 + i * ww * 0.27, sy + 0.2, 0.1, false);
        }
      }
    } else {
      // clothing rail: bar + hanging garment silhouettes
      const rail = cyl(room, 0.02, 0.02, ww * 0.8, M(0x9aa3ab, { metal: 0.7, rough: 0.3 }), wx, 1.95, 0.1, 8);
      rail.rotation.z = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        box(room, 0.3, 0.85 - (i % 2) * 0.18, 0.06, silhouette, wx - ww * 0.3 + i * ww * 0.2, 1.5, 0.1, false);
      }
      box(room, ww * 0.8, 0.45, 0.12, silhouette, wx, 0.4, 0.1, false);
    }
    plane(room, ww, 2.24, sheen, wx, 1.45, 0.235); // glass sheen
    box(room, 0.07, 2.24, 0.05, frame, wx, 1.45, 0.2, false); // mullions
    box(room, ww, 0.07, 0.05, frame, wx, 1.45, 0.2, false);
    const streak = plane(room, ww * 0.42, 3.1, streakMat, wx - ww * 0.12, 1.45, 0.245);
    streak.rotation.z = 0.55;
    streaks.push(streak);
  };
  if (bakery) {
    windowInterior(-3.6, 2.6, 'bakery');
    windowInterior(-0.7, 2.6, 'bakery');
  } else {
    windowInterior(-3.6, 2.6, 'goods');
    windowInterior(-0.7, 2.6, 'rail');
  }
  /* Door (design review): a door must read as a door — recessed
   * frame, a slab set back in it, glass over the top half, a handle
   * at believable height, and a threshold step. */
  box(room, 0.13, 2.9, 0.26, frame, 2.9 - 0.565, 1.45, 0.13);
  box(room, 0.13, 2.9, 0.26, frame, 2.9 + 0.565, 1.45, 0.13);
  box(room, 1.26, 0.13, 0.26, frame, 2.9, 2.835, 0.13);
  box(room, 1.0, 2.78, 0.07, M(bakery ? 0x3e6b5e : 0x33475b, { rough: 0.6 }), 2.9, 1.39, 0.075);
  plane(room, 0.78, 1.45, winBackMat, 2.9, 2.0, 0.115);
  plane(room, 0.78, 1.45, sheen, 2.9, 2.0, 0.125);
  box(room, 0.05, 0.24, 0.03, M(0xc9a227, { metal: 0.8, rough: 0.35 }), 3.28, 1.05, 0.115, false);
  ball(room, 0.045, M(0xc9a227, { metal: 0.8, rough: 0.35 }), 3.28, 1.05, 0.14, 1);
  box(room, 1.5, 0.07, 0.6, M(0x9aa0a3, { rough: 1 }), 2.9, 0.035, 0.45);

  const bulbs: THREE.Mesh[] = [];
  const bulbSprites: THREE.Sprite[] = [];
  let lanternMats: THREE.MeshStandardMaterial[] = [];
  if (bakery) {
    const awnMat = M(0xffffff, { map: stripesTex('#B8452F', '#F3E7D3'), rough: 0.9 });
    const awn = box(room, 7.6, 0.08, 1.7, awnMat, -1.6, 3.06, 0.85);
    awn.rotation.x = 0.32;
    const awnSide = box(room, 7.6, 0.22, 0.06, awnMat, -1.6, 2.83, 1.68);
    awnSide.rotation.x = 0.1;
    for (let i = 0; i < 7; i++) {
      const bx = -4.9 + i * 1.1;
      const by = 2.62 - Math.sin((i / 6) * Math.PI) * 0.12;
      const b = ball(room, 0.055, M(0xffd9a0, { emissive: 0xffc978, ei: 0.15 }), bx, by, 1.55, 1);
      b.castShadow = false;
      bulbs.push(b);
      /* Each bulb gets a tiny halo sprite so the string lights
       * actually READ at dusk (design review: the caption promised
       * them; four faint dots don't count). Day: halos off. */
      const halo = glowSprite('#FFC978');
      halo.scale.set(0.34, 0.34, 1);
      halo.position.set(bx, by, 1.55);
      (halo.material as THREE.SpriteMaterial).opacity = 0;
      room.add(halo);
      bulbSprites.push(halo);
    }
  } else {
    // fascia band + sun strip + two lanterns by the door
    box(room, 9.6, 0.95, 0.2, M(0x33475b, { rough: 0.6 }), -1.15, 3.45, 0.1);
    box(room, 9.6, 0.07, 0.24, M(0xffc53d, { emissive: 0xffb45e, ei: 0.25 }), -1.15, 2.94, 0.11);
    for (const lx of [1.9, 3.9]) {
      box(room, 0.16, 0.3, 0.16, frame, lx, 2.6, 0.14);
      const lm = M(0xffd9a0, { emissive: 0xffc978, ei: 0.4 });
      const lb = ball(room, 0.055, lm, lx, 2.6, 0.2, 1);
      lb.castShadow = false;
      lanternMats.push(lm);
    }
  }
  for (const px of [-5.4, 4.6]) {
    box(room, 1.1, 0.55, 0.55, M(0x6b4a2f), px, 0.28, 0.7);
    ball(room, 0.42, M(0x5c7a45, { rough: 1 }), px - 0.2, 0.85, 0.7);
    ball(room, 0.34, M(0x6e8c52, { rough: 1 }), px + 0.25, 0.78, 0.65);
  }

  /* The sign: storefront mounting — bakery above the awning, retail
   * centred on the fascia band. Room coordinates scale by s; the
   * sign itself never does. */
  const signCx = bakery ? 0 : -1.15 * s;
  const signBottom = bakery ? 3.8 * s : Math.max(2.98 * s, 3.45 * s - sign.hM / 2);
  sign.mount.position.set(signCx, signBottom, 0.07 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;

  const applyMode = (dark: boolean) => {
    hemi.intensity = dark ? 0.3 : 0.95;
    sun.intensity = dark ? 0.22 : 2.4;
    sun.color.set(dark ? 0xff9a5c : 0xfff1d6);
    sun.position.set(dark ? -5 * s : 4.5 * s, dark ? 2.2 * s : 7 * s, 6 * s);
    // Windows: day = dark glass + dim interior + reflection streaks;
    // dusk = the shop's second light source, silhouettes against it.
    winBackMat.color.set(dark ? 0xffd9a0 : 0x3a4a52);
    winBackMat.emissiveIntensity = dark ? 1.55 : 0.06;
    silhouette.color.set(dark ? 0x6b4226 : 0x232d33);
    sheen.opacity = dark ? 0.1 : 0.22;
    for (const st of streaks) st.visible = !dark;
    for (const b of bulbs) (b.material as THREE.MeshStandardMaterial).emissiveIntensity = dark ? 1.6 : 0.15;
    for (const sp of bulbSprites) (sp.material as THREE.SpriteMaterial).opacity = dark ? 0.5 : 0;
    for (const m of lanternMats) m.emissiveIntensity = dark ? 1.5 : 0.4;
    sign.applyGlow(dark ? 1 : 0.25);
  };
  applyMode(false);
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: signCx, cy: signCy, w: sign.wM, h: sign.hM,
      // Raised three-quarter: over the awning, sign-first — the
      // first capture sat under the awning and lost the shop.
      // Pedestrian three-quarter: eye height, looking UP at the
      // sign — the awning reads as a thin band under it instead of
      // a striped table filling the lower frame (first captures).
      threeQuarter: {
        target: [signCx, signCy - 0.55 * s, 0.2],
        pos: [signCx + 0.95 * s, 2.65 * s, 2.9 * s],
      },
      street: {
        target: [signCx * 0.6, 1.9 * s, 0],
        pos: [signCx + 1.4 * s, 1.7 * s, clamp(9.6 * s, 6, 22)],
      },
    }),
    bg: { bright: '#BFE0EE', dark: '#2E3A5C' },
    fits,
    sign,
  });
}

/* ---------------- living room ---------------- */

function buildLiving(sign: SignBuild): PresentBuildResult {
  const meta = presentSceneMeta('living');
  const { s, fits } = roomScale(sign.wM, meta.wallWidthM);
  if (!fits) return buildPlainWall(sign);
  const root = new THREE.Group();
  const room = new THREE.Group();
  room.scale.setScalar(s);
  root.add(room);
  const { hemi, sun } = baseLights(room, 1);

  const floor = plane(room, 11, 8, M(0xffffff, { map: woodTex('#B0824F', '#8A6136'), rough: 0.8 }), 0, 0, 2.5);
  floor.rotation.x = -Math.PI / 2;
  box(room, 11, 4.4, 0.25, M(0xffffff, { map: plasterTex('#EFE6D8') }), 0, 2.2, -0.12, false);
  box(room, 0.25, 4.4, 8, M(0xffffff, { map: plasterTex('#E4D8C6') }), -5.4, 2.2, 2.5, false);
  // sofa — two seat cushions with a seam gap, two back cushions,
  // two throw cushions (design review: one centred cushion reads as
  // a mistake; three boxes don't read as a sofa)
  const sofa = M(0x7a9b76, { rough: 0.95 });
  const sofaSoft = M(0x86a982, { rough: 0.95 });
  box(room, 3.4, 0.75, 1.15, sofa, 0, 0.55, 0.85);
  box(room, 3.4, 1.0, 0.3, sofa, 0, 1.25, 0.38);
  box(room, 0.35, 0.55, 1.15, sofa, -1.7, 0.95, 0.85);
  box(room, 0.35, 0.55, 1.15, sofa, 1.7, 0.95, 0.85);
  box(room, 1.42, 0.22, 0.95, sofaSoft, -0.83, 0.98, 0.92);
  box(room, 1.42, 0.22, 0.95, sofaSoft, 0.83, 0.98, 0.92);
  box(room, 1.42, 0.52, 0.16, sofaSoft, -0.83, 1.32, 0.52).rotation.x = -0.1;
  box(room, 1.42, 0.52, 0.16, sofaSoft, 0.83, 1.32, 0.52).rotation.x = -0.1;
  box(room, 0.55, 0.55, 0.18, M(0xe8b04b, { rough: 0.95 }), -1.25, 1.35, 0.62).rotation.x = -0.15;
  box(room, 0.5, 0.5, 0.17, M(0xc96f4a, { rough: 0.95 }), 1.28, 1.33, 0.63).rotation.x = -0.15;
  // rug + coffee table — a low bowl and a stack of books on top
  // (rectangles read "books"; a lone sphere read "bowling ball")
  const rug = plane(room, 4.4, 2.6, M(0xffffff, { map: rugTex(), rough: 1 }), 0, 0.012, 2.6);
  rug.rotation.x = -Math.PI / 2;
  box(room, 1.7, 0.09, 0.85, M(0x6b4a2f), 0, 0.42, 2.4);
  box(room, 0.09, 0.4, 0.7, M(0x6b4a2f), -0.75, 0.2, 2.4);
  box(room, 0.09, 0.4, 0.7, M(0x6b4a2f), 0.75, 0.2, 2.4);
  cyl(room, 0.17, 0.1, 0.08, M(0x8a6136, { rough: 0.6 }), 0.42, 0.5, 2.35, 18);
  box(room, 0.3, 0.045, 0.22, M(0x9b2226, { rough: 0.8 }), -0.38, 0.49, 2.42, false);
  box(room, 0.26, 0.04, 0.19, M(0x33475b, { rough: 0.8 }), -0.38, 0.53, 2.42, false).rotation.y = 0.18;
  /* Floor lamp (the night light source). Design review: never a
   * HALF prop at the frame edge — the sign-first default camera
   * leaves it fully out of frame; the wide "From the door" view
   * includes it whole. It sits beside the sofa's left arm. */
  cyl(room, 0.16, 0.2, 0.05, M(0x33475b, { metal: 0.4, rough: 0.4 }), -2.45, 0.03, 0.7);
  cyl(room, 0.025, 0.025, 1.7, M(0x33475b, { metal: 0.4, rough: 0.4 }), -2.45, 0.88, 0.7);
  const shadeMat = M(0xffe3b3, { emissive: 0xffc978, ei: 0.25, rough: 0.9 });
  const shade = cyl(room, 0.3, 0.38, 0.42, shadeMat, -2.45, 1.85, 0.7);
  shade.castShadow = false;
  const lampLight = new THREE.PointLight(0xffc978, 3, 6 * s, 1.8);
  lampLight.position.set(-2.45 * s, 1.8 * s, 0.9 * s);
  root.add(lampLight);
  // frames flanking the sign
  for (const [fx, fw, col] of [[-3.3, 0.85, 0xc96f4a], [3.35, 0.7, 0x7a9b76]] as const) {
    box(room, fw + 0.08, fw * 1.25 + 0.08, 0.05, M(0x6b4a2f), fx, 2.5, 0.03);
    box(room, fw, fw * 1.25, 0.03, M(col, { rough: 0.9 }), fx, 2.5, 0.05, false);
  }

  const signBottom = Math.max(1.98 * s, 3.0 * s - sign.hM / 2);
  sign.mount.position.set(0, signBottom, 0.05 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;

  /* Default-camera distance follows the sign's real width: a 21 cm
   * desk sign gets a ~1.2 m camera, a 1 m sign ~2.9 m — the hero
   * keeps its frame share instead of shrinking into the wall. */
  const tqD = clamp(sign.wM * 3.4, 1.15, 2.9) * s;
  const applyMode = (dark: boolean) => {
    hemi.intensity = dark ? 0.24 : 0.9;
    sun.intensity = dark ? 0.15 : 2.2;
    lampLight.intensity = dark ? 13 : 3;
    shadeMat.emissiveIntensity = dark ? 1.1 : 0.25;
    sign.applyGlow(dark ? 1 : 0.2);
  };
  applyMode(false);
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: 0, cy: signCy, w: sign.wM, h: sign.hM, roomy: true,
      // Biased down-left so the sofa's cushions read under the sign
      // (the critic's night frame showed a wall with a sofa sliver).
      threeQuarter: {
        target: [-0.3 * s, signCy - 0.4 * s, 0.3],
        pos: [tqD * 0.42, signCy + 0.1 * s, tqD * 0.9],
      },
      street: { // "From the door" — the wide view, lamp included whole
        target: [0, signCy - 0.4 * s, 0.3],
        pos: [3.9 * s, 1.8 * s, 7.0 * s],
      },
    }),
    bg: { bright: '#E8DFD2', dark: '#232A36' },
    fits,
    sign,
  });
}

/* ---------------- bar ---------------- */

/** Lathe-turned bottle silhouette (necked profile — prototype polish). */
function bottleGeometry(): THREE.LatheGeometry {
  const pts: Array<[number, number]> = [
    [0, 0], [0.04, 0], [0.044, 0.015], [0.044, 0.15], [0.038, 0.19],
    [0.017, 0.235], [0.015, 0.29], [0.019, 0.3], [0.019, 0.315], [0, 0.315],
  ];
  return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 12);
}

function buildBar(sign: SignBuild): PresentBuildResult {
  const meta = presentSceneMeta('bar');
  const { s, fits } = roomScale(sign.wM, meta.wallWidthM);
  if (!fits) return buildPlainWall(sign);
  const root = new THREE.Group();
  const room = new THREE.Group();
  room.scale.setScalar(s);
  root.add(room);
  const { hemi, sun } = baseLights(room, 1);
  sun.castShadow = false;

  const floor = plane(room, 11, 8, M(0xffffff, { map: woodTex('#4A3220', '#33220F'), rough: 0.7 }), 0, 0, 2.5);
  floor.rotation.x = -Math.PI / 2;
  box(room, 11, 4.6, 0.25, M(0xffffff, { map: plasterTex('#1E2B26', true) }), 0, 2.3, -0.12, false);
  // back-bar shelves + bottles
  const shelfMat = M(0x2a1d12, { rough: 0.6 });
  const glassCols = [0x7fb069, 0xe0a526, 0x9b2226, 0x577590, 0xbc6c25, 0x606c38];
  const bottleGeo = bottleGeometry();
  const bottleMats = glassCols.map((c) =>
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(c), roughness: 0.15, metalness: 0.1,
      emissive: new THREE.Color(c), emissiveIntensity: 0.07,
    }),
  );
  /* Bottles in loose clusters of 2–3 with real gaps, three height
   * classes (design review: an even row of identical cylinders reads
   * as candles; sixteen believable bottles beat twenty-two). */
  const heightClass = [1.0, 1.24, 0.84];
  const clusters: Record<string, Array<{ x: number; n: number }>> = {
    low: [{ x: -2.35, n: 2 }, { x: -1.2, n: 3 }, { x: 0.05, n: 2 }, { x: 1.35, n: 2 }],
    high: [{ x: -2.05, n: 3 }, { x: -0.6, n: 2 }, { x: 0.95, n: 2 }],
  };
  let bi = 0;
  for (const sy of [1.15, 1.75]) {
    box(room, 5.6, 0.07, 0.42, shelfMat, 0, sy, 0.25);
    for (const c of clusters[sy < 1.5 ? 'low' : 'high']!) {
      for (let j = 0; j < c.n; j++) {
        const b = new THREE.Mesh(bottleGeo, bottleMats[bi % 6]);
        b.position.set(c.x + (j - (c.n - 1) / 2) * 0.24, sy + 0.035, 0.25);
        const hs = heightClass[(bi + j) % 3]!;
        b.scale.set(0.95, hs, 0.95);
        b.castShadow = true;
        room.add(b);
        bi++;
      }
    }
  }
  // counter: panelled front + a brass rail catching the sign's light
  // (design review: a featureless black third of the frame reads as
  // a missing render, not a bar)
  box(room, 6.2, 1.05, 0.8, M(0x241a10, { rough: 0.55 }), 0, 0.53, 1.7);
  box(room, 6.5, 0.09, 1.0, M(0x8a6136, { rough: 0.35 }), 0, 1.1, 1.7);
  for (const px of [-2.32, -0.78, 0.78, 2.32]) {
    box(room, 1.3, 0.68, 0.04, M(0x3a2a1a, { rough: 0.5 }), px, 0.52, 2.12, false);
  }
  const rail = cyl(room, 0.025, 0.025, 6.0, M(0xc9a227, { metal: 0.8, rough: 0.35 }), 0, 0.94, 2.17, 10);
  rail.rotation.z = Math.PI / 2;
  // stools stand on disc bases with footrings, in a warm pool of
  // counter light on the floorboards (no floating, no black floor)
  const stoolMetal = M(0x9aa3ab, { metal: 0.7, rough: 0.3 });
  for (const sx of [-2.2, -0.75, 0.75, 2.2]) {
    cyl(room, 0.3, 0.3, 0.09, M(0x7a2e2e, { rough: 0.8 }), sx, 0.78, 2.6);
    cyl(room, 0.035, 0.035, 0.75, stoolMetal, sx, 0.38, 2.6);
    cyl(room, 0.26, 0.28, 0.03, stoolMetal, sx, 0.015, 2.6);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.014, 8, 24), stoolMetal);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx, 0.28, 2.6);
    room.add(ring);
  }
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(7.5, 3.4),
    new THREE.MeshBasicMaterial({
      map: dotTexture(), color: 0xff9a5c, transparent: true, opacity: 0.15,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.02, 2.35);
  room.add(pool);
  // pendants
  const pendantLights: THREE.PointLight[] = [];
  const bulbMat = M(0xffc978, { emissive: 0xffb45e, ei: 1.2 });
  for (const px of [-1.8, 1.8]) {
    cyl(room, 0.012, 0.012, 0.8, M(0x111111), px, 3.9, 1.7, 6);
    const sh = cyl(room, 0.09, 0.3, 0.28, M(0x1c1c1e, { metal: 0.4, rough: 0.4 }), px, 3.45, 1.7);
    sh.castShadow = false;
    const bulb = ball(room, 0.055, bulbMat, px, 3.32, 1.7, 1);
    bulb.castShadow = false;
    const pl = new THREE.PointLight(0xffb45e, 5, 5, 1.8);
    pl.position.set(px, 3.25, 1.7);
    room.add(pl);
    pendantLights.push(pl);
  }

  const signBottom = 2.52 * s;
  sign.mount.position.set(0, signBottom, 0.06 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;

  const applyMode = (dark: boolean) => {
    hemi.intensity = dark ? 0.22 : 0.55;
    sun.intensity = dark ? 0.05 : 0.7;
    bulbMat.emissiveIntensity = dark ? 1.6 : 1.0;
    for (const pl of pendantLights) pl.intensity = dark ? 7 : 5;
    sign.applyGlow(dark ? 1.12 : 0.7);
  };
  applyMode(false);
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: 0, cy: signCy, w: sign.wM, h: sign.hM, roomy: true,
      // Biased down so the counter front and stools share the frame
      // (the first capture was sign + shelves over a black void).
      threeQuarter: {
        target: [0, signCy - 0.75 * s, 0.3],
        pos: [1.5 * s, 1.95 * s, 4.6 * s],
      },
      street: { // "From the door"
        target: [0, signCy - 0.5 * s, 0.3],
        pos: [4.1 * s, 1.9 * s, 7.2 * s],
      },
    }),
    bg: { bright: '#232830', dark: '#0E1116' },
    fits,
    sign,
  });
}

/* ---------------- playroom + office ---------------- */

function buildPlayroom(sign: SignBuild, variant: 'playroom' | 'office'): PresentBuildResult {
  const meta = presentSceneMeta(variant);
  const { s, fits } = roomScale(sign.wM, meta.wallWidthM);
  if (!fits) return buildPlainWall(sign);
  const office = variant === 'office';
  const root = new THREE.Group();
  const room = new THREE.Group();
  room.scale.setScalar(s);
  root.add(room);
  const { hemi, sun } = baseLights(room, 1);

  const floor = plane(room, 11, 8, M(0xffffff, { map: woodTex('#D9B98A', '#B89468'), rough: 0.85 }), 0, 0, 2.5);
  floor.rotation.x = -Math.PI / 2;
  box(room, 11, 4.4, 0.25, M(0xffffff, { map: plasterTex(office ? '#D8DEE6' : '#CFE8D8', true) }), 0, 2.2, -0.12, false);
  box(room, 0.25, 4.4, 8, M(0xffffff, { map: plasterTex(office ? '#C3CEDA' : '#F6E3B4', true) }), 5.4, 2.2, 2.5, false);
  // desk under the sign
  box(room, 3.0, 0.09, 0.95, M(0xf2efe9, { rough: 0.5 }), -0.9, 1.02, 0.55);
  for (const [lx, lz] of [[-2.25, 0.2], [-2.25, 0.9], [0.45, 0.2], [0.45, 0.9]] as const) {
    box(room, 0.08, 1.0, 0.08, M(0x9aa3ab, { metal: 0.5, rough: 0.4 }), lx, 0.5, lz);
  }
  box(room, 0.85, 0.55, 0.04, M(0x2b3440, { rough: 0.3 }), -1.15, 1.42, 0.28).rotation.x = -0.06; // monitor
  box(room, 0.7, 0.03, 0.26, M(0xe8e4dc, { rough: 0.5 }), -1.1, 1.09, 0.62, false); // keyboard
  if (office) {
    box(room, 0.62, 0.4, 0.03, M(0x2b3440, { rough: 0.3 }), -0.28, 1.32, 0.3).rotation.x = -0.06; // second screen
  }
  /* A chair that reads as a chair (design review: seat + back + four
   * legs, turned ~17° like someone just left it — the prototype's
   * slab-on-a-stick read as a build error). */
  const chairCol = office ? 0x5b7a99 : 0xe4572e;
  const chairMat = M(chairCol, { rough: 0.9 });
  const chair = new THREE.Group();
  box(chair, 0.52, 0.07, 0.47, chairMat, 0, 0.62, 0);
  box(chair, 0.5, 0.55, 0.06, chairMat, 0, 0.95, -0.22).rotation.x = -0.08;
  for (const [lx, lz] of [[-0.21, -0.18], [0.21, -0.18], [-0.21, 0.18], [0.21, 0.18]] as const) {
    cyl(chair, 0.024, 0.024, 0.6, M(0x9aa3ab, { metal: 0.5, rough: 0.4 }), lx, 0.3, lz, 8);
  }
  chair.position.set(-0.5, 0, 1.42);
  chair.rotation.y = 0.3;
  room.add(chair);
  /* Task lamp at believable scale (~55 cm over the desk): base,
   * post, angled arm, shade — not a floating house-shaped glyph. */
  cyl(room, 0.09, 0.11, 0.03, M(0x33475b, { metal: 0.4, rough: 0.4 }), -2.0, 1.08, 0.35);
  cyl(room, 0.016, 0.016, 0.3, M(0x33475b, { metal: 0.4, rough: 0.4 }), -2.0, 1.24, 0.35, 8);
  const arm = cyl(room, 0.014, 0.014, 0.36, M(0x33475b, { metal: 0.4, rough: 0.4 }), -1.87, 1.46, 0.38, 8);
  arm.rotation.z = -0.65;
  const dShadeMat = M(0xffc53d, { emissive: 0xffb45e, ei: 0.3 });
  const dShade = cyl(room, 0.04, 0.09, 0.12, dShadeMat, -1.74, 1.56, 0.4);
  dShade.rotation.z = -0.65;
  const deskLight = new THREE.PointLight(0xffc978, 2, 4 * s, 1.8);
  deskLight.position.set(-1.8 * s, 1.55 * s, 0.6 * s);
  root.add(deskLight);
  if (office) {
    // wall panels + a couch where the beanbag was + a plant
    box(room, 1.5, 1.0, 0.04, M(0xb9c6d4, { rough: 0.9 }), 2.6, 2.2, 0.03, false);
    box(room, 1.1, 0.75, 0.04, M(0xaebdcf, { rough: 0.9 }), 2.6, 0.95, 0.03, false);
    const couch = M(0x7a8aa0, { rough: 0.95 });
    box(room, 2.0, 0.5, 0.85, couch, 2.5, 0.42, 2.3);
    box(room, 2.0, 0.62, 0.24, couch, 2.5, 0.95, 2.02);
    box(room, 0.55, 0.4, 0.14, M(0xe8b04b, { rough: 0.95 }), 1.95, 0.82, 2.15).rotation.x = -0.12;
    cyl(room, 0.16, 0.12, 0.3, M(0x6b4a2f), 4.3, 0.15, 1.1);
    ball(room, 0.3, M(0x5c7a45, { rough: 1 }), 4.3, 0.55, 1.1, 1.25);
  } else {
    // shelves with colourful book blocks — pulled in from the wall
    // edge so the run ends inside the wide frame with a last book
    const cols = [0xe4572e, 0x2e7cf6, 0xffc53d, 0x2fbf9b, 0x9b5de5];
    for (const sy of [1.7, 2.3]) {
      box(room, 1.9, 0.06, 0.34, M(0xf2efe9, { rough: 0.5 }), 2.35, sy, 0.2);
      for (let i = 0; i < 6; i++) {
        box(room, 0.13, 0.34 + (i % 3) * 0.05, 0.22, M(cols[(i + (sy > 2 ? 2 : 0)) % 5]!, { rough: 0.8 }), 1.6 + i * 0.26, sy + 0.2, 0.2, false);
      }
    }
    ball(room, 0.62, M(0x2e7cf6, { rough: 1 }), 2.15, 0.32, 2.2, 0.62); // beanbag
    ball(room, 0.2, M(0xffc53d, { rough: 0.7 }), 1.2, 0.2, 2.9); // ball
  }

  const signCx = -0.9 * s;
  const signBottom = 2.45 * s;
  sign.mount.position.set(signCx, signBottom, 0.05 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;

  const applyMode = (dark: boolean) => {
    hemi.intensity = dark ? 0.25 : 0.95;
    sun.intensity = dark ? 0.1 : 2.3;
    deskLight.intensity = dark ? 7 : 2;
    dShadeMat.emissiveIntensity = dark ? 1.2 : 0.3;
    sign.applyGlow(dark ? 1 : 0.25);
  };
  applyMode(false);
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: signCx, cy: signCy, w: sign.wM, h: sign.hM, roomy: true,
      // Sign-first (design review: PLAY at ~25% of the wall competed
      // with the monitor) — the desk stays in the lower third.
      threeQuarter: {
        target: [signCx, signCy - 0.3 * s, 0.3],
        pos: [signCx + 1.0 * s, signCy + 0.05 * s, 2.3 * s],
      },
      street: { // "From the door"
        target: [signCx, signCy - 0.4 * s, 0.3],
        pos: [3.9 * s, 1.85 * s, 7.0 * s],
      },
    }),
    bg: { bright: office ? '#DDE4EC' : '#DDEEDF', dark: '#1F2733' },
    fits,
    sign,
  });
}

/* ---------------- entry point ---------------- */

/** The build key: everything that changes what the presented sign
 *  looks like. Mode / preset / spin are NOT in it (in-place writes). */
export function presentBuildKey(scene: PresentSceneId): string {
  const p = project.value;
  const layout = currentLayout.value;
  return [
    scene, p.text, p.fontId, p.letterHeightMm, p.depthMm,
    p.colors.face, p.colors.shell, p.colors.base,
    p.lightingMode, p.ledProductId, p.material,
    Math.round(layout?.widthMm ?? 0), Math.round(layout?.heightMm ?? 0),
  ].join('|');
}

function buildPresent(scene: PresentSceneId): PresentBuildResult | null {
  const sign = buildSign();
  if (!sign) return null;
  switch (scene) {
    case 'bakery':
      return buildStorefront(sign, 'bakery');
    case 'retail':
      return buildStorefront(sign, 'retail');
    case 'living':
      return buildLiving(sign);
    case 'bar':
      return buildBar(sign);
    case 'playroom':
      return buildPlayroom(sign, 'playroom');
    case 'office':
      return buildPlayroom(sign, 'office');
  }
}

registerPresentBuilder(buildPresent);
