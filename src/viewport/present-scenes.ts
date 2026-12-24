import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { currentDisplay, currentLayout, currentLed } from '../state/derived';
import { project } from '../state/project';
import { meshObject } from './Viewport3D';
import { nightGlow } from './scene-data';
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
const rugTex = (cw = 256, ch = 256) =>
  canvasTex(cw, ch, (g, w, h) => {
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
/* Wave 10 — richer surfaces (BENCHMARK T10): fabric weave, leaf
 * clusters, dark florals. All procedural canvas, drawn once. */
const fabricTex = (base: string, thread: string) =>
  canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    // woven cross-hatch: alternating thread lines both ways
    g.fillStyle = thread;
    for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1.4);
    g.globalAlpha = 0.5;
    for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1.4, h);
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(0,0,0,0.05)';
    for (let i = 0; i < 500; i++) g.fillRect(rnd() * w, rnd() * h, 2, 1.4);
  }, 3, 3);
const leafTex = (size = 512) =>
  canvasTex(size, size, (g, w, h) => {
    g.fillStyle = '#1C3320';
    g.fillRect(0, 0, w, h);
    const greens = ['#2E5B33', '#3E7A3E', '#57A047', '#274D2A', '#6FA856', '#22401F'];
    for (let i = 0; i < 760; i++) {
      const x = rnd() * w, y = rnd() * h;
      const len = 10 + rnd() * 20, wid = len * (0.36 + rnd() * 0.14);
      const ang = rnd() * Math.PI * 2;
      g.save();
      g.translate(x, y);
      g.rotate(ang);
      g.fillStyle = greens[Math.floor(rnd() * greens.length)]!;
      g.beginPath();
      g.moveTo(-len / 2, 0);
      g.quadraticCurveTo(0, -wid, len / 2, 0);
      g.quadraticCurveTo(0, wid, -len / 2, 0);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.18)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(-len / 2, 0);
      g.lineTo(len / 2, 0);
      g.stroke();
      g.restore();
    }
    // a few lit tips so the wall sparkles like leaves, not felt
    g.fillStyle = 'rgba(214,236,180,0.20)';
    for (let i = 0; i < 130; i++) g.fillRect(rnd() * w, rnd() * h, 2.4, 1.4);
  }, 4, 2.4);
const floralTex = (size = 512) =>
  canvasTex(size, size, (g, w, h) => {
    g.fillStyle = '#2B2129';
    g.fillRect(0, 0, w, h);
    const petals = ['#8A5568', '#A9717F', '#C4A0A8', '#7A4A5E'];
    for (let i = 0; i < 26; i++) {
      const x = rnd() * w, y = rnd() * h, r = 12 + rnd() * 26;
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2 + rnd() * 0.4;
        g.fillStyle = petals[Math.floor(rnd() * petals.length)]!;
        g.globalAlpha = 0.5 + rnd() * 0.3;
        g.beginPath();
        g.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.42, 0, 7);
        g.fill();
      }
      g.globalAlpha = 0.9;
      g.fillStyle = '#D8B7A0';
      g.beginPath();
      g.arc(x, y, r * 0.16, 0, 7);
      g.fill();
      g.globalAlpha = 1;
    }
    g.fillStyle = 'rgba(46,66,44,0.8)';
    for (let i = 0; i < 60; i++) {
      g.beginPath();
      g.ellipse(rnd() * w, rnd() * h, 10 + rnd() * 12, 4 + rnd() * 4, rnd() * 3, 0, 7);
      g.fill();
    }
  }, 1.6, 1.6);
/* Round 6 root cause J — brick as MATERIAL, not print: every brick
 * gets its own hue from a fired-clay palette plus a value jitter, a
 * top-light gradient and pits, over LIGHT warm mortar (the first
 * cut was one flat red over dark red — vector wallpaper). A
 * dedicated height canvas (mortar near-black/recessed, brick faces
 * light with per-brick offsets) drives the bump so a grazing light
 * rakes relief into every joint. The storefront keeps brickTex —
 * its frames are passed and must not move. */
function brickWallCanvases(): {
  map: THREE.CanvasTexture;
  height: THREE.CanvasTexture;
  rough: THREE.CanvasTexture;
} {
  const W = 1024, H = 512;
  /* Round 8: IRREGULAR stock (Round 7: "uniform clean-edged
   * bricks" — relief that doesn't read). Every brick now has its
   * own width/height (±12%), chipped jittered corners, a per-brick
   * depth level across a wider range, per-brick pitting density
   * and a roughness value — ref-04's hand-made stock, not a
   * extruded grid. Rows/bricks are width-normalized so the canvas
   * still tiles seamlessly.
   *
   * The drawing uses a LOCAL rng: the module-global stream is
   * shared by every scene built later in the session — the
   * passed greenery frame's foliage was drawn from it AFTER a
   * brick build, so this function must leave the stream exactly
   * as it found it. The old implementation consumed exactly
   * 4,680 draws (1,500×2 mortar speckle + 80 bricks × 21); they
   * are replayed at the end so downstream scenes are
   * bit-identical. */
  let lseed = 20261223;
  const lrnd = () => {
    lseed = (lseed * 16807) % 2147483647;
    return (lseed - 1) / 2147483646;
  };
  const mc = document.createElement('canvas');
  mc.width = W; mc.height = H;
  const hc = document.createElement('canvas');
  hc.width = W; hc.height = H;
  const rc = document.createElement('canvas');
  rc.width = W; rc.height = H;
  const g = mc.getContext('2d')!;
  const hg = hc.getContext('2d')!;
  const rg = rc.getContext('2d')!;
  g.fillStyle = '#B3A08A'; // warm light mortar
  g.fillRect(0, 0, W, H);
  hg.fillStyle = '#141414'; // recessed joints
  hg.fillRect(0, 0, W, H);
  rg.fillStyle = '#FFFFFF'; // mortar: fully rough
  rg.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(70,50,35,0.16)';
  for (let i = 0; i < 1500; i++) g.fillRect(lrnd() * W, lrnd() * H, 2.4, 1.6);
  const palette = ['#9A4A30', '#8A3E2A', '#A5573A', '#7E3B28', '#96502F', '#87452E', '#A05238'];
  const pathOf = (ctx: CanvasRenderingContext2D, pts: Array<[number, number]>) => {
    ctx.beginPath();
    ctx.moveTo(pts[0]![0], pts[0]![1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]![0], pts[i]![1]);
    ctx.closePath();
  };
  /* A brick is generated ONCE (shape, colour, level, pits, chip)
   * and painted at each wrap offset — copies that re-rolled their
   * own jitter would break the tile seam. */
  interface BrickSpec {
    pts: Array<[number, number]>;
    color: string;
    jitter: number;
    y0: number;
    y1: number;
    pits: Array<[number, number]>;
    hv: number;
    rv: number;
    chip: Array<[number, number]> | null;
  }
  const genBrick = (bx: number, by: number, bw: number, bh: number): BrickSpec => {
    const inset = 3 + lrnd() * 2.5;
    const x0 = bx + inset, y0 = by + inset, x1 = bx + bw - inset, y1 = by + bh - inset;
    const j = () => (lrnd() - 0.5) * 5;
    const pts: Array<[number, number]> = [
      [x0 + Math.abs(j()), y0 + Math.abs(j()) * 0.6],
      [(x0 + x1) / 2 + j(), y0 + j() * 0.5],
      [x1 - Math.abs(j()), y0 + Math.abs(j()) * 0.6],
      [x1 - j() * 0.5, (y0 + y1) / 2 + j()],
      [x1 - Math.abs(j()), y1 - Math.abs(j()) * 0.6],
      [(x0 + x1) / 2 + j(), y1 - j() * 0.5],
      [x0 + Math.abs(j()), y1 - Math.abs(j()) * 0.6],
      [x0 + j() * 0.5, (y0 + y1) / 2 + j()],
    ];
    // pitting: density is per-brick — some faces are holed, some clean
    const pitCount = 4 + Math.floor(lrnd() * 14);
    const pits: Array<[number, number]> = [];
    for (let k = 0; k < pitCount; k++) {
      pits.push([x0 + 2 + lrnd() * (x1 - x0 - 4), y0 + 2 + lrnd() * (y1 - y0 - 4)]);
    }
    // ~1 in 3 bricks loses a corner chip to the mortar
    let chip: Array<[number, number]> | null = null;
    if (lrnd() < 0.32) {
      const c = Math.floor(lrnd() * 4);
      const cxp = c % 2 === 0 ? x0 : x1;
      const cyp = c < 2 ? y0 : y1;
      const s1 = 6 + lrnd() * 9, s2 = 5 + lrnd() * 7;
      chip = [
        [cxp, cyp],
        [cxp + (c % 2 === 0 ? s1 : -s1), cyp],
        [cxp, cyp + (c < 2 ? s2 : -s2)],
      ];
    }
    return {
      pts,
      color: palette[Math.floor(lrnd() * palette.length)]!,
      jitter: (lrnd() - 0.5) * 0.32,
      y0,
      y1,
      pits,
      hv: 148 + Math.floor(lrnd() * 98),
      rv: 205 + Math.floor(lrnd() * 50),
      chip,
    };
  };
  const paintBrick = (spec: BrickSpec, ox: number) => {
    const pts = spec.pts.map(([px, py]) => [px + ox, py] as [number, number]);
    pathOf(g, pts);
    g.fillStyle = spec.color;
    g.fill();
    g.fillStyle = spec.jitter > 0 ? `rgba(255,236,212,${spec.jitter})` : `rgba(24,10,5,${-spec.jitter})`;
    g.fill();
    const grad = g.createLinearGradient(0, spec.y0, 0, spec.y1);
    grad.addColorStop(0, 'rgba(255,240,220,0.10)');
    grad.addColorStop(1, 'rgba(30,10,5,0.16)');
    g.fillStyle = grad;
    g.fill();
    g.fillStyle = 'rgba(30,12,6,0.22)';
    for (const [px, py] of spec.pits) g.fillRect(px + ox, py, 2.6, 1.8);
    pathOf(hg, pts);
    hg.fillStyle = `rgb(${spec.hv},${spec.hv},${spec.hv})`;
    hg.fill();
    hg.fillStyle = 'rgba(10,10,10,0.35)';
    for (let k = 0; k < Math.floor(spec.pits.length / 2); k++) {
      hg.fillRect(spec.pits[k]![0] + ox, spec.pits[k]![1], 3, 2.2);
    }
    pathOf(rg, pts);
    rg.fillStyle = `rgb(${spec.rv},${spec.rv},${spec.rv})`;
    rg.fill();
    if (spec.chip) {
      const tri = spec.chip.map(([px, py]) => [px + ox, py] as [number, number]);
      pathOf(g, tri);
      g.fillStyle = '#B3A08A';
      g.fill();
      pathOf(hg, tri);
      hg.fillStyle = '#141414';
      hg.fill();
      pathOf(rg, tri);
      rg.fillStyle = '#FFFFFF';
      rg.fill();
    }
  };
  // rows: jittered heights normalized to sum exactly H
  const rowHs: number[] = [];
  {
    let acc = 0;
    while (acc < H) {
      const bh = 64 * (0.9 + lrnd() * 0.2);
      rowHs.push(bh);
      acc += bh;
    }
    const sum = rowHs.reduce((a, b) => a + b, 0);
    for (let i = 0; i < rowHs.length; i++) rowHs[i] = (rowHs[i]! / sum) * H;
  }
  let y = 0;
  rowHs.forEach((bh, row) => {
    // bricks: jittered widths normalized to sum exactly W,
    // running-bond offset by half the row's first brick
    const widths: number[] = [];
    let acc = 0;
    while (acc < W) {
      const bw = 128 * (0.88 + lrnd() * 0.24);
      widths.push(bw);
      acc += bw;
    }
    const sum = widths.reduce((a, b) => a + b, 0);
    for (let i = 0; i < widths.length; i++) widths[i] = (widths[i]! / sum) * W;
    let x = row % 2 ? -widths[0]! / 2 : 0;
    for (const bw of widths) {
      // paint wrapped copies so the canvas tiles seamlessly
      const spec = genBrick(x, y, bw, bh);
      for (const ox of [-W, 0, W]) paintBrick(spec, ox);
      x += bw;
    }
    y += bh;
  });
  // keep the shared stream bit-identical for later scenes (above)
  for (let i = 0; i < 4680; i++) rnd();
  const mk = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(11, 8.8);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: mk(mc, true), height: mk(hc, false), rough: mk(rc, false) };
}
const printArtTex = (bg: string, shapes: string[], cw = 256, ch = 320) =>
  canvasTex(cw, ch, (g, w, h) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    shapes.forEach((col, i) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(w * (0.3 + 0.2 * i), h * (0.34 + 0.13 * i), 34 - i * 6, 0, 7);
      g.fill();
    });
    g.fillStyle = shapes[0];
    g.fillRect(w * 0.18, h * 0.68, w * 0.64, 7);
    g.fillStyle = 'rgba(0,0,0,0.16)';
    g.fillRect(w * 0.18, h * 0.74, w * 0.44, 5);
  });

/* Wave 10 — Code2Image art layer (Mario's addition, 20:00 ET;
 * assets LANDED 2026-12-23, independent acceptance 15/15 —
 * ~/workspace/opensign3d-v2/assets-c2i/README.md). The scenes' flat
 * artwork is real drawn artwork (native-code SVG→PNG, no image
 * models): four framed botanical prints, the dark floral wallpaper
 * (true half-drop tile — plain grid repeat is correct), the
 * foliage wall, two terracotta rugs (the bordered one is a single
 * composition — map ONCE, never tile), and the bakery's chalkboard
 * menu board + window card. Each surface registers its public
 * path; the surface is built with a procedural texture and the
 * real file is swapped into the same texture object when it
 * loads (same tick in practice — the files ship in public/art/
 * and are precached). A missing file (404) silently keeps the
 * procedural art, so a scene never renders blank. */
const ART_PATHS: Record<string, string> = {
  'print-eucalyptus': 'art/print-eucalyptus.png',
  'print-peony': 'art/print-peony.png',
  'print-citrus': 'art/print-citrus.png',
  'print-fern': 'art/print-fern.png',
  'floral-wallpaper': 'art/wallpaper-floral-dark.png',
  'greenery': 'art/foliage-greenery.png',
  'rug-bordered': 'art/rug-terracotta-bordered.png',
  'rug-tile': 'art/rug-terracotta-tile.png',
  'menu-board': 'art/bakery-menu-board.png',
  'window-card': 'art/bakery-window-card.png',
};
interface ArtOpts {
  /** Texture repeat for this surface (the artwork's own wrap
   *  rules: seamless tiles repeat; prints/rug map once). */
  repeat?: [number, number];
  /** Clamp instead of repeat-wrapping (single compositions). */
  clamp?: boolean;
}
function artTex(key: string, fallback: THREE.CanvasTexture, opts: ArtOpts = {}): THREE.Texture {
  if (opts.repeat) fallback.repeat.set(opts.repeat[0], opts.repeat[1]);
  if (opts.clamp) fallback.wrapS = fallback.wrapT = THREE.ClampToEdgeWrapping;
  const path = ART_PATHS[key];
  if (!path || typeof Image === 'undefined') return fallback;
  const img = new Image();
  img.onload = () => {
    /* Size-matched swap only: if the loaded art's dimensions
     * differ from the fallback canvas, three.js attempts a
     * texSubImage2D into the existing allocation, which ANGLE
     * rejects ("Offset overflows texture dimensions") — the old
     * texture then silently stays on screen (found the hard way:
     * swaps logged fine while frames kept the fallback). The art
     * surfaces below therefore build their fallbacks at the art's
     * native size; for any surprise mismatch, paint the art into
     * the existing canvas instead — a same-size full upload that
     * always lands. */
    const c = fallback.image as HTMLCanvasElement;
    if (c && typeof c.getContext === 'function' && (c.width !== img.naturalWidth || c.height !== img.naturalHeight)) {
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    } else {
      fallback.image = img;
    }
    fallback.needsUpdate = true;
  };
  img.src = `${import.meta.env.BASE_URL}${path}`;
  return fallback;
}

function glowTexture(): THREE.CanvasTexture {
  return canvasTex(256, 256, (g) => {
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
}
function glowSprite(color: string): THREE.Sprite {
  const m = new THREE.SpriteMaterial({
    map: glowTexture(),
    color: new THREE.Color(color),
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  return new THREE.Sprite(m);
}
/**
 * Round 8 — the sign's wall halo as a wall-PARALLEL card, not a
 * camera-facing sprite. A billboard tilts to face the camera; on
 * the tablet's higher three-quarter its top corners swung BEHIND
 * the wall plane and the wall clipped the sprite along a straight
 * diagonal — a hard edge across the wash in the bedroom-tablet
 * frame (design review Round 7). A halo is light ON the wall: a
 * plane lying on the wall foreshortens like the real thing and
 * can never be clipped by it. Same feathered texture, same
 * opacity discipline as the sprite it replaces.
 */
function glowCard(color: string): THREE.Mesh {
  const m = new THREE.MeshBasicMaterial({
    map: glowTexture(),
    color: new THREE.Color(color),
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
  mesh.renderOrder = 1;
  return mesh;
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

/* ---------------- Realism pass (Mario, 2026-12-22 23:55) ----------
 * "Make the rendering more real life like" — real techniques, spent
 * on light and materials before props:
 * - BEVELLED edges: nothing real is razor-sharp; rbox() is box()
 *   with a small radius so edges catch a highlight line.
 * - CONTACT SHADOWS: a soft radial AO pool under furniture grounds
 *   it — PCFSoft sun shadows alone leave big pieces floating.
 * - MICRO-NOISE: a fine grayscale noise used as a bump map on the
 *   big lacquered/painted surfaces so no large area is perfectly
 *   flat CG. (IBL itself lives in Scene3D — RoomEnvironment.) */
function rbox(
  parent: THREE.Object3D, w: number, h: number, d: number, r: number, mat: THREE.Material,
  x = 0, y = 0, z = 0, shadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat);
  m.position.set(x, y, z);
  if (shadow) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  parent.add(m);
  return m;
}
let shadowBlobTex: THREE.CanvasTexture | null = null;
function contactShadow(
  parent: THREE.Object3D, w: number, d: number, x: number, z: number, opacity = 0.3, y = 0.006,
): void {
  if (!shadowBlobTex) {
    shadowBlobTex = canvasTex(128, 128, (g) => {
      const grad = g.createRadialGradient(64, 64, 6, 64, 64, 62);
      grad.addColorStop(0, 'rgba(0,0,0,0.85)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.4)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
    });
    shadowBlobTex.colorSpace = THREE.NoColorSpace;
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: shadowBlobTex, transparent: true, opacity, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, y, z);
  m.renderOrder = 1;
  parent.add(m);
}
let microNoise: THREE.CanvasTexture | null = null;
function microNoiseTex(): THREE.CanvasTexture {
  if (microNoise) return microNoise;
  microNoise = canvasTex(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 118 + Math.floor(rnd() * 26);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, 3, 3);
  microNoise.colorSpace = THREE.NoColorSpace;
  return microNoise;
}

/* ---------------- Round 6: foliage geometry + soft pillows --------
 * Root cause J: flat art was asked to be material. The greenery
 * wall and the studio plants are now real GEOMETRY — one alpha-cut
 * leaf blade, bent along its length, instanced hundreds of times
 * (one draw call per cluster) over the artwork base, so light —
 * including the sign's own colour — rakes across leaves at
 * different depths instead of printing on a flat panel. Root cause
 * K's bedding half: pillows are bulged boxes with a piped seam —
 * ellipsoids read as stones, boxes as boxes; a face that puffs
 * between pinched edges reads as a pillow. */
const leafBladeTex = () =>
  canvasTex(128, 160, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#2C5A30');
    grad.addColorStop(0.55, '#3F7D3C');
    grad.addColorStop(1, '#5DA24C');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(w / 2, 2);
    g.quadraticCurveTo(w * 0.98, h * 0.38, w * 0.72, h * 0.78);
    g.quadraticCurveTo(w * 0.6, h * 0.97, w / 2, h - 2);
    g.quadraticCurveTo(w * 0.4, h * 0.97, w * 0.28, h * 0.78);
    g.quadraticCurveTo(w * 0.02, h * 0.38, w / 2, 2);
    g.fill();
    g.strokeStyle = 'rgba(220,245,190,0.5)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(w / 2, 6);
    g.lineTo(w / 2, h - 6);
    g.stroke();
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgba(220,245,190,0.28)';
    for (let i = 1; i <= 4; i++) {
      const y = (h / 5) * i;
      g.beginPath();
      g.moveTo(w / 2, y);
      g.lineTo(w / 2 + w * 0.3, y - h * 0.07);
      g.moveTo(w / 2, y);
      g.lineTo(w / 2 - w * 0.3, y - h * 0.07);
      g.stroke();
    }
  });
function leafGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.13, 0.19, 1, 3);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + 0.095) / 0.19; // 0 base → 1 tip
    pos.setZ(i, Math.sin(t * Math.PI * 0.6) * 0.04);
  }
  geo.computeVertexNormals();
  return geo;
}
/* Instance colours MULTIPLY the blade texture (which already
 * carries the green gradient), so these are near-white TINTS, not
 * greens — the first cut multiplied green × green and every leaf
 * rendered near-black (Round 6 fix round, greenery frame). */
const LEAF_GREENS = ['#FFFFFF', '#EAF6DA', '#D2ECB4', '#FFF6D2', '#E2F2C6', '#F4FBE2', '#DCEFD0', '#FFF1C4'];
const _lm = new THREE.Matrix4();
const _lq = new THREE.Quaternion();
const _le = new THREE.Euler();
const _lv = new THREE.Vector3();
const _ls = new THREE.Vector3();
function setLeaf(inst: THREE.InstancedMesh, i: number, x: number, y: number, z: number,
  rx: number, ry: number, rz: number, s: number): void {
  _le.set(rx, ry, rz);
  _lq.setFromEuler(_le);
  _lv.set(x, y, z);
  _ls.set(s, s, s);
  _lm.compose(_lv, _lq, _ls);
  inst.setMatrixAt(i, _lm);
  inst.setColorAt(i, new THREE.Color(LEAF_GREENS[Math.floor(rnd() * LEAF_GREENS.length)]!));
}
function leafInstanced(count: number): THREE.InstancedMesh {
  const mat = new THREE.MeshStandardMaterial({
    map: leafBladeTex(), alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.85,
  });
  const m = new THREE.InstancedMesh(leafGeometry(), mat, count);
  m.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  return m;
}
/** A foliage cluster: instanced leaves over a dark core sphere —
 *  the gaps read as shadow depth, never as holes. */
function foliageBall(parent: THREE.Object3D, cx: number, cy: number, cz: number,
  r: number, count: number, leafScale = 1): void {
  /* The core is a SHADOW filler only (0.62r): at 0.84r it WAS the
   * silhouette — a dark ball wearing a leaf garnish (fix-round
   * studio frames). The leaves at 0.7–1.08r form the outline now. */
  ball(parent, r * 0.62, M(0x22331f, { rough: 1 }), cx, cy, cz, 1);
  const inst = leafInstanced(count);
  for (let i = 0; i < count; i++) {
    // random point in a flattened shell volume
    const th = rnd() * Math.PI * 2, ph = Math.acos(2 * rnd() - 1);
    const rr = r * (0.7 + rnd() * 0.38);
    const x = cx + rr * Math.sin(ph) * Math.cos(th);
    const y = cy + rr * Math.cos(ph) * 0.88;
    const z = cz + rr * Math.sin(ph) * Math.sin(th);
    setLeaf(inst, i, x, y, z, (rnd() - 0.5) * 1.6, rnd() * Math.PI * 2, (rnd() - 0.5) * 1.6,
      leafScale * (0.75 + rnd() * 0.6));
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
}
/** A wall of leaves: instanced blades standing proud of the panel
 *  at varied depths/angles over the foliage artwork base. The
 *  optional clear rect keeps the sign's own rectangle free of
 *  blades — real leaf walls are trimmed around the sign, and a
 *  blade across a letter is a readability defect, not depth
 *  (Round 6 fix round: leaves occluded "Good Vibes"). Tilts are
 *  biased toward the room so most blades present a lit face. */
function foliageWall(parent: THREE.Object3D, w: number, h: number, cy: number,
  zBase: number, count: number,
  clear?: { x0: number; x1: number; y0: number; y1: number }): void {
  const inst = leafInstanced(count);
  for (let i = 0; i < count; i++) {
    let x = (rnd() - 0.5) * w;
    let y = cy + (rnd() - 0.5) * h;
    if (clear && x > clear.x0 && x < clear.x1 && y > clear.y0 && y < clear.y1) {
      // nudge to the nearer horizontal edge of the clear zone
      x = (x - clear.x0 < clear.x1 - x) ? clear.x0 - 0.03 : clear.x1 + 0.03;
    }
    const z = zBase + rnd() * 0.24;
    setLeaf(inst, i, x, y, z, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.9, (rnd() - 0.5) * 0.9,
      0.7 + rnd() * 0.65);
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  parent.add(inst);
}

function pillowGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d, 12, 6, 10);
  const pos = geo.getAttribute('position');
  /* Rumple creases: two shallow gaussian valleys wandering across
   * the big faces — a slept-on pillow is never a smooth dome
   * (Round 7: "one seamless bolster"). Fixed paths (no rng) so
   * every build rumples identically. Distance from (nx, nz) to a
   * segment, in normalized units. */
  const creases: Array<[number, number, number, number, number]> = [
    // [x0, z0, x1, z1, depth]
    [-0.75, -0.25, 0.55, 0.45, 0.16],
    [0.1, 0.8, 0.8, -0.55, 0.12],
    [-0.6, 0.65, -0.05, -0.8, 0.09],
  ];
  const segDist = (px: number, pz: number, c: [number, number, number, number, number]) => {
    const dx = c[2] - c[0], dz = c[3] - c[1];
    const t = Math.max(0, Math.min(1, ((px - c[0]) * dx + (pz - c[1]) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(px - (c[0] + dx * t), pz - (c[1] + dz * t));
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = (x / w) * 2, ny = (y / h) * 2, nz = (z / d) * 2;
    const puff = Math.max(0, (1 - nx * nx) * (1 - nz * nz));
    /* Rounder read (fix-round frames): the first cut's puff was
     * too shy and the box's end face presented as a flat slab —
     * a stronger crown (±0.5 h) plus edges that round over in
     * x/z near the top and bottom faces. */
    let ny2 = y + Math.sign(y) * h * 0.5 * puff;
    /* The pillow silhouette (Round 8): at mid-thickness the rim
     * CAVES between the corners while the corners themselves
     * stick out as ears — the outline every real pillow has and
     * a bulged box never does. */
    const per = Math.max(Math.abs(nx), Math.abs(nz));
    const rimBand = Math.max(0, 1 - Math.abs(ny)) * Math.max(0, (per - 0.55) / 0.45);
    const ear = Math.pow(Math.abs(nx * nz), 1.5);
    const cave = per * (1 - Math.min(Math.abs(nx), Math.abs(nz)));
    const rimScale = 1 + rimBand * (0.07 * ear - 0.10 * cave);
    /* Creases bite into the big faces only (they fade toward the
     * rim, where the seam gathers the fabric). */
    if (y !== 0) {
      let dent = 0;
      for (const c of creases) {
        const dd = segDist(nx, nz, c);
        dent += c[4] * Math.exp(-(dd * dd) / (2 * 0.16 * 0.16));
      }
      const faceMask = Math.max(0, 1 - per * 0.55);
      ny2 -= Math.sign(y) * h * dent * faceMask;
      ny2 += Math.sign(y) * 0.05 * h * Math.sin(nx * 6.3 + nz * 2.1) * Math.sin(nz * 5.1 + 0.7) * faceMask;
    }
    const round = 1 - 0.16 * Math.pow(Math.abs(ny), 3);
    const pinch = 1 - 0.07 * (1 - Math.abs(ny)) * (1 - nz * nz);
    pos.setX(i, x * pinch * round * rimScale);
    pos.setY(i, ny2);
    pos.setZ(i, z * round * rimScale);
  }
  geo.computeVertexNormals();
  return geo;
}
/** A duvet with REAL folds (Round 8): four crosswise fold ridges
 *  with asymmetric profiles — a gentle rise, a steeper fall, the
 *  way cloth actually folds — over a soft lengthwise billow. The
 *  first cut's ±20 mm sine undulation plus three squashed
 *  cylinders read as a flat slab with pipes on it (Round 7: "no
 *  fold ridges, no shadowed valleys"); ridges at 30–42 mm with
 *  valleys between them give the sign's light a surface that
 *  models itself. */
function duvetGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d, 8, 2, 30);
  const pos = geo.getAttribute('position');
  const ridges: Array<[number, number, number]> = [
    // [centre nz, height m, width]
    [-0.42, 0.030, 0.11],
    [-0.02, 0.040, 0.13],
    [0.38, 0.034, 0.12],
    [0.74, 0.044, 0.14],
  ];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = (x / w) * 2;
    const nz = (z / d) * 2; // -1 head → +1 foot
    if (y > 0) {
      let lift = 0;
      for (const [c, amp, wid] of ridges) {
        const t = (nz - c) / wid;
        // asymmetric: the fall toward the foot is steeper
        lift += amp * Math.exp(-t * t) * (1 + 0.25 * Math.tanh((nz - c) * 6));
      }
      lift += 0.010 * Math.sin(nx * 3.1 + nz * 2.0) * (0.5 + 0.5 * Math.sin(nz * 1.3 + 0.4));
      lift += 0.006 * Math.sin(nx * 7.7 + 1.3) * Math.sin(nz * 9.1);
      pos.setY(i, y + lift);
      // the head edge rolls down toward the pillows
      const head = Math.max(0, (-nz - 0.55) / 0.45);
      pos.setY(i, pos.getY(i) - head * head * h * 0.5);
      // the foot edge rounds down over the bed end
      const foot = Math.max(0, (nz - 0.82) / 0.18);
      pos.setY(i, pos.getY(i) - foot * foot * h * 0.4);
    }
    // side edges soften down a touch
    const edge = Math.max(0, (Math.abs(nx) - 0.82) / 0.18);
    pos.setY(i, pos.getY(i) - edge * edge * h * 0.22);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A rounded-rectangle path in the XZ plane — the pillow's seam
 *  line, sampled on its true arcs so a tube can follow it. */
function roundedRectCurve(w: number, d: number, r: number): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  const corners: Array<[number, number, number]> = [
    [w / 2 - r, d / 2 - r, 0],
    [-(w / 2 - r), d / 2 - r, Math.PI / 2],
    [-(w / 2 - r), -(d / 2 - r), Math.PI],
    [w / 2 - r, -(d / 2 - r), Math.PI * 1.5],
  ];
  for (const [cx, cz, a0] of corners) {
    for (let i = 0; i <= 4; i++) {
      const a = a0 + (i / 4) * (Math.PI / 2);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r));
    }
  }
  return new THREE.CatmullRomCurve3(pts, true);
}

function pillow(parent: THREE.Object3D, w: number, h: number, d: number,
  mat: THREE.Material, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(pillowGeo(w, h, d), mat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  /* Round 8: the seam is a real PIPING CORD — a tube following
   * the rounded-rect seam line at mid-thickness, in the same
   * fabric a shade darker. The old scaled torus sat proud of the
   * pillow's END, where it read as a grey tag/oval (Round 7);
   * a cord hugging the perimeter reads as what it is from every
   * angle and throws its own shadow line. */
  const cordMat = (mat as THREE.MeshStandardMaterial).clone?.() ?? mat;
  if (cordMat instanceof THREE.MeshStandardMaterial) cordMat.color.multiplyScalar(0.86);
  const cord = new THREE.Mesh(
    new THREE.TubeGeometry(roundedRectCurve(w * 0.965, d * 0.965, Math.min(0.055, d * 0.2)), 72, 0.0075, 6, true),
    cordMat,
  );
  cord.castShadow = true;
  g.add(cord);
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

/* ---------------- the user's real sign ---------------- */

export interface SignBuild {
  /** Metre-space mount: origin at sign centre-x, sign bottom, back
   *  plane z=0. Position it, then it stands at true scale. */
  mount: THREE.Group;
  /** The letter group alone (no glow sprite, no lights) — the
   *  honest bbox for fit-to-sign measurement (Round 6 fix round:
   *  the mount bbox includes the 1.4× glow sprite and inflated
   *  every share reading by ~40%). */
  body: THREE.Object3D;
  wM: number;
  hM: number;
  dM: number;
  /** Cross-fade the sign's own glow: k = 0 daylight … 1 full night. */
  applyGlow: (k: number) => void;
  glowColor: string;
  /** Round 8: a scene may tame the shared wall wash for its own
   *  frame (the bakery's dusk pool, the studio's evening surround)
   *  without touching the letters' own light. 1 = full recipe. */
  setWashScale: (scale: number) => void;
  /** The letter face materials (scene-level finish work — the
   *  studio deepens its gold through these, and only its own
   *  sign instance: every scene build calls buildSign() afresh). */
  faceMaterials: THREE.MeshStandardMaterial[];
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
      base.castShadow = true;
      inner.add(base);
    }
    const shell = meshObject(glyph.shell, colors.shell, 1, {
      emissive: plan.shellColor,
      emissiveIntensity: 0,
    });
    if (shell) {
      shellMats.push(shell.material as THREE.MeshStandardMaterial);
      shell.position.set(glyph.minX, glyph.minY, 0);
      shell.castShadow = true;
      inner.add(shell);
    }
    const face = meshObject(glyph.face, colors.face, 1, {
      emissive: plan.faceColor,
      emissiveIntensity: 0,
    });
    if (face) {
      const fm = face.material as THREE.MeshStandardMaterial;
      fm.roughness = 0.42;
      /* Neon letter bodies are dark glass channel — the tube does
       * the glowing. A full-brightness face under the trail turns
       * the sign back into a front-lit one and the trail vanishes
       * into it (Round 3 fix round, bar-neon frame). Round 4: darker
       * still — at trail density the bloom needs a near-black body
       * to read against, or the whole letter fills with light and
       * the "tube" becomes a front-lit face again. */
      if (p.lightingMode === 'neon') {
        fm.userData.baseColor = fm.color.clone();
        fm.color.multiplyScalar(0.18);
      }
      faceMats.push(fm);
      face.position.set(glyph.minX, glyph.minY, 0);
      /* The letters throw a real contact shadow on the wall behind
       * them — in daylight on a light wall that shadow is what makes
       * a pale sign read as a solid object, not a watermark (design
       * review Round 2, bakery-day). */
      face.castShadow = true;
      inner.add(face);
    }
  }
  if (inner.children.length === 0) return null;

  /* Neon: the tube lives at the real LED path. pathPoints are
   * medial-axis grid samples (scan order, not a path), so — exactly
   * like the Wave 7 glow stage — the tube is drawn as a dense trail
   * of glowing points at the real pitch, over the coral-lit face. */
  /* Wave 10 — the neon tube takes the user's colour when they
   * picked a saturated one (a pink name sign is PINK, per Mario's
   * references); a near-white face keeps the signature coral the
   * design gate passed in Round 4. */
  const faceHsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(colors.face).getHSL(faceHsl);
  const neonCore = faceHsl.s > 0.45 ? colors.face : '#FF4A2E';
  const neonGlowCol = faceHsl.s > 0.45 ? colors.face : '#FF5A3C';
  /* Round 6 root cause H: the tube rendered DARKER than its own
   * halo — a ≤1.0 colour can never outshine the lit wall behind it
   * after ACES. A real tube is the brightest object in the room
   * because it IS a light source: the core colour is pushed HDR
   * (whitened toward the hot centre a real tube shows, then scaled
   * ×2.3) so it crosses the Present bloom threshold (1.1) and the
   * bloom — real light behaviour, not a drawn disc — becomes the
   * halo. The halo POINTS below stay ≤1.0 and faint: a whisper of
   * local scatter under the bloom, never a shape of their own. */
  const neonCoreHDR = new THREE.Color(neonCore)
    .lerp(new THREE.Color(0xffffff), 0.38)
    .multiplyScalar(3.1);

  let neonPoints: THREE.Points | null = null;
  let neonMat: THREE.PointsMaterial | null = null;
  let neonHaloMat: THREE.PointsMaterial | null = null;
  if (p.lightingMode === 'neon' && led) {
    const pts: number[] = [];
    for (const g of led.glyphs) {
      /* The tube is the real LED path at its REAL density. The
       * layout's pathPoints are medial-axis cells on a 1–3 mm grid;
       * ledScenePoints stride-caps them to 420/glyph for the flat
       * previews, which stretches the spacing to ~8–24 mm — and at
       * that spacing the trail reads as dotted marquee lights, not
       * a tube (design review Round 3, concept-level REDO). Present
       * uses the uncapped path: at 1–3 mm spacing the soft sprites
       * overlap and merge into a continuous line, which is exactly
       * how real LED neon-flex reads — discrete emitters inside a
       * diffuser, merged by the diffuser. The stride below only
       * caps pathological totals and keeps the spacing uniform.
       * The trail is drawn just PROUD of the face (z = depth + 3):
       * at the true emitter depth the points sit behind the opaque
       * diffuser and the tube is invisible — the presentation draws
       * the same real path, worn on the face like a mounted tube. */
      const src = g.pathPoints;
      const stride = Math.max(1, Math.ceil(src.length / 6000));
      for (let i = 0; i < src.length; i += stride) {
        pts.push(src[i]![0], src[i]![1], p.depthMm + 3);
      }
    }
    if (pts.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
      neonMat = new THREE.PointsMaterial({
        color: neonCoreHDR,
        // PointsMaterial size is a world-unit uniform — it is NOT
        // scaled by the parent group (positions are, via the model
        // matrix). The group is scaled 0.001 into metres, so the
        // tube width is set in metres here: ~9mm of glowing core.
        // Round 4: NARROWER and more saturated than the earlier
        // 11mm pale-salmon core — a tube is a thin bright line on a
        // dark body; a wide pale band fills the stroke and reads as
        // a front-lit face. Neighbours 1–3mm apart still merge.
        // Round 6: the colour is HDR now (see neonCoreHDR) — the
        // brightness comes from the value, not the width.
        // Fix round, second pass: 9 → 10.5 mm and the core ×2.3 →
        // ×2.8 — at tablet resolution the bloom dilutes over more
        // pixels and the sampled tube peak fell to 149 (phone:
        // 217); a slightly wider, hotter core holds the peak at
        // every stage size without changing the tube's character.
        // Third pass: ×3.1 / 11.5 mm — the tablet peak recovered
        // to 207.8 but the core-vs-halo margin missed by 1.1.
        size: 0.0115,
        sizeAttenuation: true,
        map: dotTexture(),
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      neonPoints = new THREE.Points(geo, neonMat);
      inner.add(neonPoints);
      /* A second, larger, fainter copy of the same points is the
       * tube's bloom — without it the 7 mm core reads as a dotted
       * line of sparks instead of a glowing tube. */
      neonHaloMat = new THREE.PointsMaterial({
        color: new THREE.Color(neonGlowCol),
        size: 0.02,
        sizeAttenuation: true,
        map: dotTexture(),
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      inner.add(new THREE.Points(geo, neonHaloMat));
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
    p.lightingMode === 'halo' ? '#FFC53D' : p.lightingMode === 'neon' ? neonGlowCol : plan.faceColor;
  /* Round 8: the halo is a wall-parallel card now (see glowCard) —
   * same size/position recipe the sprite used. */
  const sprite = glowCard(glowColor);
  const halo = p.lightingMode === 'halo';
  /* Round 6: the sprite shrinks and fades — with real bloom in the
   * Present pipeline it is only a soft local tint behind the
   * letters now, never the glow itself (a 1.65×/0.46 sprite WAS
   * the visible "pink moon" disc behind the bedroom sign). */
  sprite.scale.set(wM * (halo ? 1.55 : 1.4), Math.max(hM * 2.2, 0.4), 1);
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
  /* FRONT-LIT signs get a SPOT, not the point light: a real
   * front-lit sign is lit by a tight fixture aimed at the
   * letters. The point light sat 1.2 m out and lit the letters
   * and the wall ring almost equally (studio-evening surround
   * measured 202 vs 195 — no separation). The spot's cone is
   * fitted to the sign (+25%), so the ring outside the letters
   * gets no direct light from it and the letters win. */
  const frontSpot = p.lightingMode === 'front'
    ? new THREE.SpotLight(
        new THREE.Color(glowColor),
        0,
        Math.max(7, wM * 4),
        Math.atan((Math.max(wM, hM) / 2 * 1.25) / (dM + 1.2)),
        0.6,
        1.6,
      )
    : null;
  if (frontSpot) {
    frontSpot.position.set(0, hM / 2, dM + 1.2);
    frontSpot.target.position.set(0, hM / 2, 0);
    mount.add(frontSpot);
    mount.add(frontSpot.target);
  }

  /* Wave 10 — the colour wash (BENCHMARK T4, the references' whole
   * point): a wide soft spot in the sign's REAL colour, aimed back
   * at the wall from just in front of the sign. It has no shadows,
   * so its cone pools on the wall around and behind the letters
   * and spills onto whatever stands under the sign — bedding,
   * counter, floor. This is what makes a pink name sign turn a
   * bedroom pink. Gated by the same halo discipline as the sprite:
   * ZERO in day states — a lit sign at noon is a physics error.
   *
   * Round 6 redesign (root cause H): the first cut's cone (0.62 rad
   * from 1.15 m out) painted a POOL the size of the sign — a disc
   * with a visible edge, the "pink moon" behind the bedroom sign
   * and the amber blob in the living room. Light has no edge: the
   * spot stands 2.1 m out so its pool is several times wider than
   * any frame and only its soft centre gradient is ever visible.
   * Realism pass (2026-12-22 23:55): the cone narrows 1.05 → 0.62
   * rad and decay rises 1.5 → 1.8 — the 1.05 cone lit the whole
   * wall so evenly that the halo ring and the wall beside it
   * measured the same luminance (bedroom-night: 149 vs 148.6);
   * real wash FADES with distance from the tube. The pool edge
   * stays metres outside every frame — gradient, never a disc. */
  const wash = new THREE.SpotLight(
    new THREE.Color(glowColor),
    0,
    Math.max(10, wM * 6),
    0.62,
    1,
    1.8,
  );
  wash.position.set(0, hM / 2, dM + 2.1);
  wash.target.position.set(0, hM / 2 - 0.1, -1.4);
  mount.add(wash);
  mount.add(wash.target);
  /* Strength discipline: neon and halo signs spill the most (that
   * IS their look); a front-lit sign only breathes on the wall —
   * at 2.0 its wash is a tint you feel, not a blob you can point
   * at (Round 6, living-night-grade). */
  const washBase =
    (p.lightingMode === 'neon' || p.lightingMode === 'halo' ? 6 : 0.8) *
    Math.min(2.0, Math.max(0.6, wM));

  const lit = p.lightingMode !== 'none';
  const applyGlow = (k: number) => {
    const kk = Math.min(1.15, Math.max(0, k));
    const k1 = Math.min(1, kk);
    // Faces read as coloured plastic in day (~10% emissive), light
    // sources only as k → 1.
    const emissiveCurve = 0.05 + 0.95 * k1 * k1;
    /* Front-lit letters ARE light sources (LEDs behind the face):
     * at night their faces must out-emit the wall they light, or
     * the surround measures as bright as the sign (studio-evening
     * measured 199.5 vs 195.6 with the generic 1.05 cap). Front
     * mode gets a hotter cap + boost; neon faces are dimmed below
     * regardless, halo is unchanged. */
    const faceCap = p.lightingMode === 'front' ? 1.6 : 1.05;
    const faceBoost = p.lightingMode === 'front' ? 1.45 : 1;
    for (const m of faceMats) {
      m.emissiveIntensity = Math.min(faceCap, plan.faceEmissive * emissiveCurve * faceBoost);
      /* Neon: the TUBE is the light, not the letter body — dim the
       * faces right down so the point trail reads against them
       * (design review Round 3 gate: the trail must be SEEN). */
      if (neonPoints) m.emissiveIntensity *= 0.1;
    }
    for (const m of shellMats) {
      m.emissiveIntensity = Math.min(0.85, plan.shellEmissive * emissiveCurve);
    }
    /* Neon letter bodies in DAYLIGHT are coloured plastic, not
     * near-black glass: the 0.18 night factor (tube contrast)
     * lightens toward 0.6 as k → 0 so an unlit script on a bright
     * wall reads as a pink tube sign, not a dark decal (Round 6
     * fix round, bedroom-day). Floored at 0.18 so the passed
     * night states (k ≥ 1) are bit-identical. */
    if (p.lightingMode === 'neon') {
      /* Round 8: the day end lifts (0.6 → 0.72 base) — the bedroom
       * day frame's letters read as outlines because the acrylic
       * body was too pale against a cream wall; the night end is
       * unchanged (floored at 0.18, so every passed night state
       * is bit-identical). */
      const f = Math.max(0.18, 0.72 - 0.54 * k1);
      for (const m of faceMats) {
        const base = m.userData.baseColor as THREE.Color | undefined;
        if (base) m.color.copy(base).multiplyScalar(f);
      }
    }
    if (neonMat) {
      neonMat.opacity = lit ? 0.25 + 0.75 * k1 : 0;
    }
    if (neonHaloMat) {
      /* Additive bloom STACKS along the dense trail — hundreds of
       * sprites overlap each stretch of path, so the per-point
       * alpha must be small or the accumulation blows the stroke
       * interior to white and the tube reads as a filled face
       * (Round 4 neon fix). Round 6: the composer's real bloom
       * carries the halo now, so the points drop to a whisper
       * (0.04) — local scatter only, never a shape. */
      neonHaloMat.opacity = lit ? 0.04 * k1 : 0;
    }
    if (neonPoints) neonPoints.visible = lit;
    sprite.visible = lit;
    // Halo fades IN only past k=0.25: day states get none at all.
    const haloT = Math.min(1, Math.max(0, (kk - 0.25) / 0.75));
    (sprite.material as THREE.MeshBasicMaterial).opacity = lit
      ? Math.min(0.4, 0.3 * haloT * (halo ? 1.3 : 1))
      : 0;
    /* Neon: the sign's own front light is a room wash, not a
     * face light — at full strength it front-lights the letter
     * bodies and the tube disappears into them (Round 4). Round 6:
     * with the tube HDR-bright the wash can come back up (0.3 →
     * 0.55) — the spill onto bedding/floor is the references'
     * whole point, and the tube now outshines it by construction. */
    const lightCurve = Math.min(1, Math.max(0, (kk - 0.2) / 0.8)) * 0.95;
    light.intensity = lit && !frontSpot
      ? lightBase * lightCurve * (neonPoints ? 0.55 : 1)
      : 0;
    if (frontSpot) frontSpot.intensity = lit ? lightBase * lightCurve * 1.15 : 0;
    /* The wall wash follows the halo gate exactly (haloT is 0
     * until k passes 0.25): nothing in day, full pool at night. */
    wash.intensity = lit ? washBase * washScale * haloT : 0;
  };
  let washScale = 1;
  const setWashScale = (scale: number) => {
    washScale = Math.min(1.5, Math.max(0, scale));
  };
  applyGlow(0.2);
  return { mount, body: scaled, wM, hM, dM, applyGlow, glowColor, setWashScale, faceMaterials: faceMats };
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
  /** Three-quarter view direction (target → camera), scene-flavoured
   *  but always near-level: a presentation camera never Dutch-angles
   *  the product (design review Round 2, small-sign frame). */
  tqDir?: [number, number, number];
  /** Frame-width share the sign takes in the three-quarter view.
   *  Default 0.45 (Round 2 §A: hero ≥40–45% on phone AND tablet). */
  tqSpan?: number;
  /** How far the three-quarter target drops below the sign centre,
   *  as a fraction of the frame's half-width at the sign — RELATIVE
   *  to the camera distance, never absolute metres: an absolute
   *  drop that suits a 1 m sign at 1.9 m throws a 21 cm desk sign
   *  clean out of its own close-up frame (Round 3 fix round: the
   *  small-sign frame was an empty wall). Default 0.15. */
  tqDrop?: number;
  frontSpan?: number;
  /** Street/door view: direction + target are scene-authored, the
   *  distance is fit-derived so the whole sign stays in frame. */
  streetDir?: [number, number, number];
  streetTarget?: [number, number, number];
  streetSpan?: number;
}

/* The stage's aspect scale (Scene3D.applyPresentCamera) preserves
 * frame share exactly at tan(half-HFOV) = 0.587 — the authored
 * reference — on any canvas. So a distance derived from that
 * reference holds the sign's frame share on phone and tablet alike:
 * dist = (w/2) / (0.587 × span). Azimuth foreshortening cancels
 * against the longer path (apparent width shrinks by cos(az) while
 * the perpendicular distance shrinks by the same factor), so one
 * formula serves front, three-quarter and street alike. */
const TAN_REF = 0.587;
const norm3 = (v: [number, number, number]): [number, number, number] => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

function presetsFor(o: PresetOpts): Record<PresentPreset, PresentCameraPreset> {
  /* Design review §A + Round 2 systematic fix: EVERY preset is
   * fit-to-sign — the whole sign is always in frame and the default
   * views hold it at ≥40–45% of frame width, for any sign width: a
   * 21 cm desk sign gets a ~0.45 m camera, a 3.23 m shop sign a
   * ~6 m one. No default camera may crop the product. */
  const fit = (span: number) => (o.w / 2) / (TAN_REF * span);
  const frontDist = clamp(fit(o.frontSpan ?? 0.47), 0.4, 18);
  const tqDist = clamp(fit(o.tqSpan ?? 0.45), 0.45, 20);
  const tqDir = norm3(o.tqDir ?? [0.36, 0.1, 0.93]);
  const tqTarget: [number, number, number] = [
    o.cx, o.cy - (o.tqDrop ?? 0.15) * tqDist * TAN_REF, 0.15,
  ];
  const cuDist = clamp(fit(0.8), 0.3, 8);
  const stDir = norm3(o.streetDir ?? [0.16, -0.02, 0.99]);
  const stTarget = o.streetTarget ?? [o.cx, o.cy - o.h * 0.2, 0.15];
  const stDist = clamp(fit(o.streetSpan ?? 0.24), 1.2, 26);
  const along = (t: [number, number, number], d: [number, number, number], dist: number) =>
    [t[0] + d[0] * dist, t[1] + d[1] * dist, t[2] + d[2] * dist] as [number, number, number];
  return {
    front: {
      target: [o.cx, o.cy, 0.15],
      pos: [o.cx, o.cy + o.h * 0.03, frontDist],
    },
    'three-quarter': { target: tqTarget, pos: along(tqTarget, tqDir, tqDist) },
    street: { target: stTarget, pos: along(stTarget, stDir, stDist) },
    closeup: {
      target: [o.cx + o.w * 0.08, o.cy, 0.1],
      pos: along([o.cx + o.w * 0.08, o.cy, 0.1], norm3([0.16, 0.07, 0.98]), cuDist),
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
    presetsBright?: Record<PresentPreset, PresentCameraPreset>;
    bg: { bright: string; dark: string };
    fits: boolean;
    sign: SignBuild;
    anchors?: Record<string, THREE.Object3D>;
  },
): PresentBuildResult {
  root.rotation.x = Math.PI / 2; // prototype space → stage Z-up space
  return {
    group: root,
    applyMode: parts.applyMode,
    presets: parts.presets,
    ...(parts.presetsBright ? { presetsBright: parts.presetsBright } : {}),
    bg: parts.bg,
    fitsRoom: parts.fits,
    signSizeM: { w: parts.sign.wM, h: parts.sign.hM },
    signBody: parts.sign.body,
    ...(parts.anchors ? { anchors: parts.anchors } : {}),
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
      cx: 0, cy, w: sign.wM, h: sign.hM,
      streetDir: [0.14, -0.02, 0.99],
      streetTarget: [0, cy, 0.2],
      streetSpan: 0.2,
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

  /* Brick deepened a step from the Round 1 cream (design review
   * Round 2, bakery-day): a white/cream sign on cream brick washes
   * out in daylight — the wall tone goes down so the product reads,
   * with the letters' real contact shadow on top. The sign's own
   * colours are untouched. */
  const brickMap = brickTex('#DCC7A2', '#AC9069');
  const brick = M(0xffffff, { map: brickMap, rough: 0.95 });
  brick.bumpMap = brickMap; // Wave 10: brick relief, not just brick print
  brick.bumpScale = 0.6;
  const wallMesh = box(room, 15, 5.6, 0.3, brick, 0, 2.8, -0.15, false); // wall
  wallMesh.receiveShadow = true;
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
    const backPlane = plane(room, ww, 2.24, winBackMat, wx, 1.45, 0.03); // interior back
    if (kind === 'bakery') {
      /* The Code2Image bakery pieces (one chalkboard language):
       * the menu board on the interior wall of the left window,
       * the "Baked at Sunrise" card on the right window's glass. */
      if (wx < 0) {
        plane(room, 0.62, 0.78, M(0xffffff, {
          map: artTex('menu-board', printArtTex('#2E2A26', ['#E8B04B', '#F3E9DC', '#B8452F'], 1024, 1280), { clamp: true, repeat: [1, 1] }),
          rough: 0.9,
        }), wx + ww * 0.27, 1.58, 0.045);
      } else {
        plane(room, 0.46, 0.29, M(0xffffff, {
          map: artTex('window-card', printArtTex('#2E2A26', ['#F3E9DC', '#E8B04B', '#B8452F'], 1024, 640), { clamp: true, repeat: [1, 1] }),
          rough: 0.9,
        }), wx + ww * 0.24, 1.02, 0.05);
      }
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
    return backPlane;
  };
  let winL: THREE.Object3D | null = null;
  let winR: THREE.Object3D | null = null;
  if (bakery) {
    winL = windowInterior(-3.6, 2.6, 'bakery');
    winR = windowInterior(-0.7, 2.6, 'bakery');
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
  let awnMesh: THREE.Object3D | null = null;
  if (bakery) {
    /* Awning projection 0.95 m (a compact café awning): at the
     * fit-to-sign camera distance the old 1.7 m projection put its
     * front edge centimetres from the lens and it filled the lower
     * frame like a striped table (Round 3 fix round, bakery-day). */
    const awnMat = M(0xffffff, { map: stripesTex('#B8452F', '#F3E7D3'), rough: 0.9 });
    const awn = box(room, 7.6, 0.08, 0.95, awnMat, -1.6, 3.06, 0.475);
    awn.rotation.x = 0.32;
    awnMesh = awn;
    const awnSide = box(room, 7.6, 0.22, 0.06, awnMat, -1.6, 2.86, 0.93);
    awnSide.rotation.x = 0.1;
    for (let i = 0; i < 7; i++) {
      /* The string spans both windows (−4.55..+1.93); it starts
       * just inside the awning's left end — at −4.9 the first
       * bulb, floating 0.85 m off the wall, projected outside
       * even the widened dusk frame. */
      const bx = -4.55 + i * 1.08;
      const by = 2.8 - Math.sin((i / 6) * Math.PI) * 0.08;
      const b = ball(room, 0.055, M(0xffd9a0, { emissive: 0xffc978, ei: 0.15 }), bx, by, 0.85, 1);
      b.castShadow = false;
      bulbs.push(b);
      /* Each bulb gets a tiny halo sprite so the string lights
       * actually READ at dusk (design review: the caption promised
       * them; four faint dots don't count). Day: halos off. */
      const halo = glowSprite('#FFC978');
      halo.scale.set(0.34, 0.34, 1);
      halo.position.set(bx, by, 0.85);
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
  /* Round 8 (bakery only): the wash is cut to 0.55 — at full
   * recipe the sign sat IN its own glow pool on the brick and
   * the letters read as a smudge in it (Round 7). The letters
   * keep their fitted front spot; the pool shrinks until the
   * letters themselves are the brightest read in the frame,
   * which is what the dusk caption claims (asserted in the
   * check: sign top-3% > halo + 40 and > wall + 60). */
  if (bakery) sign.setWashScale(0.55);

  /* Wide-sign dusk glow (design review Round 3, long-sign frame):
   * past ~2 m wide the sign's own glow pool is spread so thin that
   * at fit-to-sign distance the windows outshine it and the copy's
   * "brightest thing on the street" is false. A second, wide,
   * feathered glow pool behind the sign — dusk only, wide signs
   * only — restores the balance. The passed BAKERY dusk frame
   * (0.99 m sign) never builds this sprite and does not move. */
  const wideSign = sign.wM > 2;
  let wideGlow: THREE.Sprite | null = null;
  if (wideSign) {
    wideGlow = glowSprite(sign.glowColor);
    wideGlow.scale.set(sign.wM * 1.25, Math.max(sign.hM * 2.2, 0.4), 1);
    wideGlow.position.set(signCx, signCy, 0.03 * s);
    (wideGlow.material as THREE.SpriteMaterial).opacity = 0;
    root.add(wideGlow);
  }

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
    if (wideGlow) {
      (wideGlow.material as THREE.SpriteMaterial).opacity = dark ? 0.85 : 0;
    }
    sign.applyGlow(dark ? 1 : 0.25);
  };
  applyMode(false);
  const darkPresets = presetsFor({
    cx: signCx, cy: signCy, w: sign.wM, h: sign.hM,
    // Pedestrian three-quarter: just under sign height, looking
    // slightly UP at it — the awning reads as a thin band under
    // the sign instead of a striped table filling the lower frame.
    // Distance is fit-derived (Round 2 §A): a 3.23 m sign pulls
    // the camera back until the WHOLE sign is in frame. A WIDE
    // sign also drops its target (Round 3: fit-to-sign solved the
    // width, then the top fifth of the frame was dead sky — the
    // vertical framing gets the same discipline; brick, not sky,
    // fills the top).
    // Round 5 (design review Round 4, incident re-verification
    // FAILED): the non-wide values below are the ROUND 2 PASSED
    // framing recovered from git history (bdc3faf's explicit
    // three-quarter: target dropped 0.55 m under the sign centre,
    // camera offset (0.95, −0.70, 2.70) ≈ 2.95 m out at eye
    // height). Rounds 3–4 had tightened it to span 0.42 / drop
    // 0.1 / dir y −0.34 — a steep close-up in which the windows
    // fell out of the bottom of the frame, the cornice became a
    // black wedge, and the dusk copy ("windows warm up, string
    // lights come on") described a frame that did not exist. In
    // presetsFor terms the passed geometry is span 0.29, drop
    // 0.32, dir (0.322, −0.237, 0.916): for the 0.99 m BAKERY that
    // reproduces target cy − 0.55 and camera (0.94, cy − 1.24,
    // 2.81) — the frame with the windows in shot as the second
    // light source and the sign as luminance hero. Do not tighten
    // again without re-shooting BOTH dusk frames against it.
    tqDir: wideSign ? [0.3, -0.12, 0.94] : [0.322, -0.237, 0.916],
    tqSpan: wideSign ? 0.42 : 0.29,
    tqDrop: wideSign ? 0.38 : 0.32,
    streetDir: [0.15, -0.03, 0.99],
    streetTarget: [signCx * 0.6, 1.9 * s, 0],
    streetSpan: 0.2,
  });
  /* Round 8 (bakery, standard-width sign): the Round-2 framing
   * above was authored on the old tall stage (aspect ≈0.46, where
   * the aspect scale pulled the camera ~1.9× back). On the
   * current stage (aspect ≈0.83, scale ≈1.05) the same preset
   * lands twice as close and the exported dusk frame came out a
   * tight TILTED CROP — sign blown into its glow pool, windows
   * cropped (Round 7; the Round 6 "re-shoot" never happened).
   * The bakery's dark set pulls back (span 0.29 → 0.225) and
   * levels (dir y −0.237 → −0.16, yaw 0.322 → 0.26) until the
   * frame is the passed composition again: whole storefront,
   * whole sign, windows as the second light. Retail keeps the
   * shared set above; wide signs keep theirs (their frame is
   * passed as-is). */
  const bakeryDarkPresets = presetsFor({
    cx: signCx, cy: signCy, w: sign.wM, h: sign.hM,
    /* Round 8, second pass: the frontage (both windows + awning,
     * x −4.9..+0.6, string lights to −4.9 at z 0.85) is the
     * composition — a span of 0.115 relative to the seeded sign
     * puts the camera ~7 m out, far enough for the WHOLE
     * frontage to read level and uncropped (0.16 still clipped
     * the left window and the string's first bulb), with a
     * gentle yaw (0.14) so the facade's horizontal lines stay
     * near-level instead of converging into the "tilted crop"
     * the critic rejected twice. (The first pass's 0.225 sat in
     * the non-wide branch and never even applied — the seeded
     * sign is wide.) */
    tqDir: [0.14, -0.02, 0.99],
    tqSpan: 0.1,
    tqDrop: 0.38,
    streetDir: [0.15, -0.03, 0.99],
    streetTarget: [signCx * 0.6, 1.9 * s, 0],
    streetSpan: 0.2,
  });
  const darkSet = bakery ? bakeryDarkPresets : darkPresets;
  /* Day framing (design review Round 3, bakery-day): the dusk
   * framing crops the shop out of its own day frame — from the low
   * pedestrian angle the awning fills the lower frame and the
   * windows sit below it, out of shot. Bright states get their own
   * presets: ~15% further back, a flatter angle, a lower target —
   * the windows and glass return under the awning while the sign
   * stays the hero. Dark states keep the passed framing above. */
  const brightPresets = presetsFor({
    cx: signCx, cy: signCy, w: sign.wM, h: sign.hM,
    tqDir: [0.3, -0.08, 0.93],
    tqSpan: 0.36,
    tqDrop: 0.45,
    frontSpan: 0.4,
    streetDir: [0.15, -0.03, 0.99],
    streetTarget: [signCx * 0.6, 1.9 * s, 0],
    streetSpan: 0.2,
  });
  return finishRoot(root, {
    applyMode,
    presets: darkSet,
    presetsBright: {
      ...darkSet,
      front: brightPresets.front,
      'three-quarter': brightPresets['three-quarter'],
    },
    bg: { bright: '#BFE0EE', dark: '#2E3A5C' },
    fits,
    sign,
    ...(bakery
      ? {
          anchors: {
            ...(winL ? { 'window-l': winL } : {}),
            ...(winR ? { 'window-r': winR } : {}),
            ...(bulbs[0] ? { 'string-lights': bulbs[0] } : {}),
            ...(awnMesh ? { awning: awnMesh } : {}),
          },
        }
      : {}),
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

  const livingWood = woodTex('#B0824F', '#8A6136');
  const livingFloorMat = M(0xffffff, { map: livingWood, rough: 0.8 });
  livingFloorMat.bumpMap = livingWood;
  livingFloorMat.bumpScale = 0.25;
  const floor = plane(room, 11, 8, livingFloorMat, 0, 0, 2.5);
  floor.rotation.x = -Math.PI / 2;
  const backWall = box(room, 11, 4.4, 0.25, M(0xffffff, { map: plasterTex('#EFE6D8') }), 0, 2.2, -0.12, false);
  backWall.receiveShadow = true;
  /* No side wall (design review Round 2): the unlit return wall
   * rendered as a hard navy wedge in the stage corner of every
   * living frame. The set is a single dressed wall now — the stage
   * background beyond it reads as room darkness at night. */
  // sofa — Round 8 REBUILD (the "verify-only" era is over: the
  // old loveseat's plain-box cushions read as green slabs in
  // every night frame, Round 7). A 1.78 m two-seater built the
  // way the real-places §7 checklist composes it: low back,
  // seat + back cushions as SOFT forms (the pillow geometry —
  // puffed, seamed, rumpled), one warm accent cushion against
  // the family colour, and the sign at ~56% of the sofa's width
  // (checklist band 55–65%). The frame can contain this sofa
  // whole — arms included — at fit-to-sign distance.
  const sofaWeave = fabricTex('#F2EFE9', '#D8D2C6');
  const sofa = M(0x7a9b76, { rough: 0.95, map: sofaWeave });
  const sofaSoft = M(0x86a982, { rough: 0.95, map: sofaWeave });
  const sofaBase = box(room, 1.42, 0.72, 1.1, sofa, 0, 0.53, 0.72);
  box(room, 1.42, 0.95, 0.28, sofa, 0, 1.22, 0.3);
  rbox(room, 0.22, 0.52, 1.1, 0.05, sofa, -0.82, 0.92, 0.72);
  rbox(room, 0.22, 0.52, 1.1, 0.05, sofa, 0.82, 0.92, 0.72);
  for (const cx of [-0.34, 0.34]) {
    const seat = pillow(room, 0.64, 0.17, 0.8, sofaSoft, cx, 0.96, 0.8);
    seat.rotation.y = cx < 0 ? 0.02 : -0.02;
    const back = pillow(room, 0.64, 0.52, 0.16, sofaSoft, cx, 1.34, 0.44);
    back.rotation.x = -0.13;
    back.rotation.y = cx < 0 ? -0.03 : 0.03;
  }
  /* Throw cushions: one warm accent (terracotta — the room's one
   * warm note against the green family) + one in-family, both
   * angled like cushions actually land. The Round 2 ban was on
   * BOX cushions standing like slabs; the pillow geometry at
   * cushion size, seated INTO the sofa's corner, is a cushion. */
  const accent = pillow(room, 0.36, 0.36, 0.13, M(0xffffff, { map: fabricTex('#C96F4A', '#A8563A'), rough: 1 }), -0.52, 1.3, 0.56);
  accent.rotation.set(-0.16, 0.1, 0.14);
  const family = pillow(room, 0.34, 0.34, 0.12, sofaSoft, 0.55, 1.29, 0.56);
  family.rotation.set(-0.14, -0.08, -0.1);
  contactShadow(room, 2.1, 1.5, 0, 0.75, 0.3);
  /* Wainscot line on the sign wall (real-places §7): a chair
   * rail at 1.02 m gives the wall architecture — the sofa hides
   * its middle; the ends carry the line through the frame. */
  box(room, 11, 0.09, 0.025, M(0xe2d5c0, { rough: 0.8 }), 0, 1.02, 0.012, false);
  // rug + coffee table — a low bowl and a stack of books on top
  // (rectangles read "books"; a lone sphere read "bowling ball")
  const rug = plane(room, 3.4, 2.6, M(0xffffff, {
    map: artTex('rug-bordered', rugTex(1024, 768), { clamp: true, repeat: [1, 1] }),
    rough: 1,
  }), 0, 0.012, 2.6);
  rug.rotation.x = -Math.PI / 2;
  box(room, 1.3, 0.09, 0.85, M(0x6b4a2f), 0, 0.42, 2.4);
  box(room, 0.09, 0.4, 0.7, M(0x6b4a2f), -0.55, 0.2, 2.4);
  box(room, 0.09, 0.4, 0.7, M(0x6b4a2f), 0.55, 0.2, 2.4);
  cyl(room, 0.17, 0.1, 0.08, M(0x8a6136, { rough: 0.6 }), 0.42, 0.5, 2.35, 18);
  box(room, 0.3, 0.045, 0.22, M(0x9b2226, { rough: 0.8 }), -0.38, 0.49, 2.42, false);
  box(room, 0.26, 0.04, 0.19, M(0x33475b, { rough: 0.8 }), -0.38, 0.53, 2.42, false).rotation.y = 0.18;
  /* Floor lamp (the night light source). Round 8: it moves IN
   * to −1.25, beside the rebuilt sofa's left arm, and the hero
   * camera flips to its side (see presets) — the lamp is IN the
   * night frame whole, shade to base (Round 7: "a lamp" was the
   * standing gap; at −2.3 it lived outside every hero frame and
   * only the wide door view ever showed it). The shade slims a
   * touch (0.38 → 0.33 bottom) so its whole silhouette clears
   * the frame edge at the lamp's depth. */
  cyl(room, 0.16, 0.2, 0.05, M(0x33475b, { metal: 0.4, rough: 0.4 }), -1.06, 0.03, 0.7);
  cyl(room, 0.025, 0.025, 1.7, M(0x33475b, { metal: 0.4, rough: 0.4 }), -1.06, 0.88, 0.7);
  const shadeMat = M(0xffe3b3, { emissive: 0xffc978, ei: 0.25, rough: 0.9 });
  const shade = cyl(room, 0.24, 0.31, 0.42, shadeMat, -1.06, 1.85, 0.7);
  shade.castShadow = false;
  const lampLight = new THREE.PointLight(0xffc978, 3, 6 * s, 1.8);
  lampLight.position.set(-1.06 * s, 1.8 * s, 0.9 * s);
  root.add(lampLight);
  // frames flanking the sign — the Code2Image botanical print set
  // (portrait 3:4, frames sized to match; the peony is the set's
  // hero, so it gets the larger frame)
  for (const [fx, fw, key, fb] of [
    [-3.3, 0.7, 'print-eucalyptus', printArtTex('#EFF2E4', ['#7A9B76', '#C9D6B8', '#57754A'], 768, 1024)],
    [3.35, 0.85, 'print-peony', printArtTex('#F7E3D3', ['#C96F4A', '#E8B04B', '#8A5568'], 768, 1024)],
  ] as const) {
    box(room, fw + 0.08, fw * (4 / 3) + 0.08, 0.05, M(0x6b4a2f), fx, 2.5, 0.03);
    box(room, fw, fw * (4 / 3), 0.03, M(0xffffff, {
      map: artTex(key, fb, { clamp: true, repeat: [1, 1] }),
      rough: 0.9,
    }), fx, 2.5, 0.05, false);
  }

  /* Hung where a sign over a sofa actually hangs: centre ~2.55 m,
   *  a comfortable gap over the sofa back (1.75 m) — the old 3.0 m
   *  centre put the sign and the sofa in two different frames at
   *  fit-to-sign distances (Round 3 fix round, living frames).
   *  A SMALL sign (desk-size, under ~12 cm tall) hangs the way
   *  small signs really hang — just over the sofa back — because at
   *  its fit-to-sign camera distance (~0.45 m) a 2.55 m mount puts
   *  nothing but blank wall in frame: the room vanishes, which is
   *  the one thing this feature exists to show (Round 3,
   *  small-sign frame). */
  const smallSign = sign.hM < 0.12;
  const signBottom = smallSign
    ? 2.02 * s
    : Math.max(1.95 * s, 2.55 * s - sign.hM / 2);
  sign.mount.position.set(0, signBottom, 0.05 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;

  /* The VISIBLE POWER CORD (real-places §7, the standing gap —
   * "do not hide it"): a pale cord drops from the sign's right
   * end, hangs against the wall with a slight natural sway, and
   * slips behind the sofa back. Real signs are plugged in; the
   * references show the cord, and three review rounds have asked
   * for it. Root space (the mount's own space). */
  const cordX = sign.wM / 2 - 0.06;
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(cordX, signBottom + sign.hM * 0.35, 0.045 * s),
    new THREE.Vector3(cordX + 0.02, signBottom - 0.3 * s, 0.05 * s),
    new THREE.Vector3(cordX - 0.015, signBottom - 0.75 * s, 0.05 * s),
    new THREE.Vector3(cordX + 0.01, 1.78 * s, 0.055 * s),
    new THREE.Vector3(cordX + 0.03, 1.45 * s, 0.07 * s),
  ]);
  const cordMesh = new THREE.Mesh(
    new THREE.TubeGeometry(cordCurve, 40, 0.007, 6),
    M(0xe8e2d6, { rough: 0.7 }),
  );
  cordMesh.castShadow = false;
  root.add(cordMesh);
  box(root, 0.035, 0.055, 0.025, M(0xd8d2c6, { rough: 0.6 }), cordX, signBottom + sign.hM * 0.35, 0.04 * s, false);

  const wallMat = backWall.material as THREE.MeshStandardMaterial;
  const floorMat = floor.material as THREE.MeshStandardMaterial;
  const applyMode = (dark: boolean) => {
    /* Night means NIGHT (design review Round 2): ambient drops
     * until the lamp and the sign are clearly the only light
     * sources — the old grade rendered 7 pm and called it night.
     * The wall/floor albedos drop too: near-white plaster under a
     * lamp point-light still read as daylight beige (Round 3). */
    hemi.intensity = dark ? 0.13 : 0.9;
    sun.intensity = dark ? 0.04 : 2.2;
    lampLight.intensity = dark ? 10 : 3;
    shadeMat.emissiveIntensity = dark ? 1.1 : 0.25;
    wallMat.color.set(dark ? 0x776c5c : 0xffffff);
    floorMat.color.set(dark ? 0x8a7a68 : 0xffffff);
    sign.applyGlow(dark ? 1 : 0.2);
  };
  applyMode(false);
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: 0, cy: signCy, w: sign.wM, h: sign.hM,
      // Near-level, sign-centred (Round 2 small-sign frame: the old
      // biased target + close wide lens Dutch-angled a desk sign
      // into the corner). Target dropped so the sofa reads under
      // the sign. (Round 8: the lamp is IN these frames now — see
      // the tqDir note below.)
      // Round 3: the drop deepens — at the old framing the sofa was
      // two green slabs cropped at the frame's bottom edge; the
      // room must read as a room (arms, seat cushions, back — the
      // whole sofa under the sign). A small sign drops further
      // still: its close camera needs the sofa's top line and the
      // wall in the same frame as the sign.
      // A small sign gets the decisive crop (Round 4, the critic's
      // own alternative for the living frames): at a 21 cm sign's
      // ~0.5 m fit distance the camera is inside the sofa's space
      // whatever we do, and its seat tops fill the lower frame as
      // a green slope. So the frame holds the sign and the wall,
      // with only the sofa's top line banding the very bottom —
      // furniture cropped OUT decisively rather than half-shown.
      // Round 8: the full-size camera flips to the LAMP's side
      // (−x) and eases out (span 0.40 → 0.36) — the rebuilt set
      // (sofa whole, lamp at −1.25, cord dropping at the sign's
      // right end) composes from there, lamp whole in frame.
      tqDir: smallSign ? [0.22, 0.12, 0.95] : [-0.34, 0.07, 0.94],
      tqSpan: smallSign ? 0.43 : 0.36,
      tqDrop: smallSign ? 0.36 : 0.68,
      // "From the door" — the wide view, composed wide enough that
      // the floor lamp (x −1.25, shade r 0.33) is inside the frame
      // whole, never clipped.
      streetDir: [0.49, -0.1, 0.84],
      streetTarget: [-0.2 * s, signCy - 0.5 * s, 0.3],
      streetSpan: 0.17,
    }),
    bg: { bright: '#E8DFD2', dark: '#161C28' },
    fits,
    sign,
    anchors: {
      sofa: sofaBase,
      lamp: shade,
      'power-cord': cordMesh,
    },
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
      emissive: new THREE.Color(c), emissiveIntensity: 0.12,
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
  /* Neon framing (design review Round 3): the neon frame's set had
   * regressed vs the passed bar-night frame — at fit-to-sign
   * distance for a small neon word the bottle clusters, counter and
   * pendants all fell outside the frame, leaving a black void the
   * copy then described wrongly. A neon sign therefore gets the
   * bar-night COMPOSITION: the camera distance is derived from a
   * ~2.7 m room read (span shrinks for small signs), target dropped
   * so the panelled counter and stools share the lower frame and
   * the pendants enter at the top. Front-lit signs keep the Round 2
   * hero framing exactly — the passed bar-night frame is rendered
   * by this same builder and must not move. */
  const neonSign = project.value.lightingMode === 'neon';
  const barTqSpan = neonSign
    ? clamp((sign.wM / 2) / (TAN_REF * 2.05), 0.15, 0.3)
    : 0.3;
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: 0, cy: signCy, w: sign.wM, h: sign.hM,
      // Round 2 verdict on this scene was PASS with one note: if
      // the hero-framing fix touches the bar, nudge the camera in
      // slightly — do not re-stage it. Span 0.34 (from ~0.17) is
      // that nudge: same angle, same low target so the counter
      // front and stools still share the frame's lower edge.
      tqDir: [0.33, 0.02, 0.94],
      tqSpan: barTqSpan,
      tqDrop: neonSign ? 0.64 : 0.6,
      streetDir: [0.51, -0.03, 0.86], // "From the door"
      streetTarget: [0, signCy - 0.5 * s, 0.3],
      streetSpan: 0.2,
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
  /* The walls RECEIVE shadows (design review Round 4, playroom):
   * they were built shadow-off, so the sign's contact shadow —
   * the thing that makes pale letters read as a solid object on a
   * pale wall in every other day scene (bakery-day) — had nowhere
   * to land, and the sign read as a watermark. Cast stays off
   * (walls shade nothing), receive goes on. */
  const backWallMesh = box(room, 11, 4.4, 0.25, M(0xffffff, { map: plasterTex(office ? '#D8DEE6' : '#CFE8D8', true) }), 0, 2.2, -0.12, false);
  backWallMesh.receiveShadow = true;
  const sideWallMesh = box(room, 0.25, 4.4, 8, M(0xffffff, { map: plasterTex(office ? '#C3CEDA' : '#F6E3B4', true) }), 5.4, 2.2, 2.5, false);
  sideWallMesh.receiveShadow = true;
  // desk under the sign
  box(room, 3.0, 0.09, 0.95, M(0xf2efe9, { rough: 0.5 }), -0.9, 1.02, 0.55);
  for (const [lx, lz] of [[-2.25, 0.2], [-2.25, 0.9], [0.45, 0.2], [0.45, 0.9]] as const) {
    box(room, 0.08, 1.0, 0.08, M(0x9aa3ab, { metal: 0.5, rough: 0.4 }), lx, 0.5, lz);
  }
  box(room, 0.85, 0.55, 0.04, M(0x2b3440, { rough: 0.3 }), -1.15, 1.42, 0.28).rotation.x = -0.06; // monitor
  /* A screen, not a hole (design review Round 3): the bare black
   * slab read as a missing render — a dim display with a soft
   * top-left light falloff reads as a monitor at a glance. */
  const screenTex = canvasTex(128, 84, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#3D4E63');
    grad.addColorStop(0.45, '#243144');
    grad.addColorStop(1, '#141D2A');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = 0; i < 5; i++) g.fillRect(10, 12 + i * 14, 52 - i * 7, 5);
  });
  const screenMat = M(0xffffff, { map: screenTex, rough: 0.35 });
  box(room, 0.79, 0.49, 0.012, screenMat, -1.15, 1.42, 0.303, false).rotation.x = -0.06;
  box(room, 0.7, 0.03, 0.26, M(0xe8e4dc, { rough: 0.5 }), -1.1, 1.09, 0.62, false); // keyboard
  if (office) {
    box(room, 0.62, 0.4, 0.03, M(0x2b3440, { rough: 0.3 }), -0.28, 1.32, 0.3).rotation.x = -0.06; // second screen
    box(room, 0.56, 0.34, 0.012, screenMat, -0.28, 1.32, 0.32, false).rotation.x = -0.06;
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
  /* The chair, restaged (design review Round 3): tucked into the
   * desk bay it was indistinguishable from desk clutter — "a prop
   * only its builder can identify has not been built, visually."
   * It now sits pulled OUT in front of the desk, turned to face
   * the room (seat, back and legs presented to the camera, the
   * way a chair left by a kid actually sits), and the playroom
   * camera looks down enough to keep it in frame whole. */
  chair.position.set(-1.35, 0, 0.82);
  chair.rotation.y = 0.15;
  room.add(chair);
  /* A bookshelf over the desk, with books (Round 2 §E: the caption
   * promises "shelves of books beside it" — now the default frame
   * actually contains a shelf of book spines beside the sign, not
   * just the wide wall run only the door view can see). It hangs
   * LEFT of the sign, below its line — the sign dropped to a real
   * over-desk height in Round 3 and the shelf clears it. */
  box(room, 1.3, 0.05, 0.3, M(0xf2efe9, { rough: 0.5 }), -1.85, 1.58, 0.2);
  const bookCols = [0xe4572e, 0x2e7cf6, 0xffc53d, 0x2fbf9b, 0x9b5de5, 0x577590];
  for (let i = 0; i < 6; i++) {
    const bh = 0.2 + (i % 3) * 0.04;
    box(room, 0.13, bh, 0.2, M(bookCols[i]!, { rough: 0.8 }), -2.42 + i * 0.185, 1.605 + bh / 2, 0.2, false);
  }
  /* Task lamp at believable scale (~55 cm over the desk): base,
   * post, angled arm, shade — not a floating house-shaped glyph.
   * It stands just right of the monitor, whole inside the default
   * frame (Round 4: at the desk's right end it was cropped to a
   * black sliver at the frame edge — props are in or out). */
  cyl(room, 0.09, 0.11, 0.03, M(0x33475b, { metal: 0.4, rough: 0.4 }), -0.42, 1.08, 0.35);
  cyl(room, 0.016, 0.016, 0.3, M(0x33475b, { metal: 0.4, rough: 0.4 }), -0.42, 1.24, 0.35, 8);
  const arm = cyl(room, 0.014, 0.014, 0.36, M(0x33475b, { metal: 0.4, rough: 0.4 }), -0.55, 1.46, 0.38, 8);
  arm.rotation.z = -0.65;
  const dShadeMat = M(0xffc53d, { emissive: 0xffb45e, ei: 0.3 });
  const dShade = cyl(room, 0.04, 0.09, 0.12, dShadeMat, -0.68, 1.56, 0.4);
  dShade.rotation.z = -0.65;
  const deskLight = new THREE.PointLight(0xffc978, 2, 4 * s, 1.8);
  deskLight.position.set(-0.6 * s, 1.55 * s, 0.6 * s);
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
  /* Over a desk, at the height signs over desks actually hang
   * (Round 3): the old 2.45 m bottom left a 1.4 m void between
   * desk and sign and pushed the chair out of every frame that
   * held the sign at hero size. Bottom 1.95 m — a believable
   * reach over the monitor, and desk + chair + sign finally share
   * one composition. */
  const signBottom = 1.95 * s;
  sign.mount.position.set(signCx, signBottom, 0.05 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;

  const applyMode = (dark: boolean) => {
    /* Day grade (design review Round 5, playroom): hemi down, sun
     * up — at hemi 0.95 the fill flooded the letters' contact
     * shadow back to invisibility even once the wall received it;
     * a more directional day gives the shadow depth and models
     * the letter edges, the way bakery-day reads. Still a bright
     * room — the sun does the work, not the ambient. */
    hemi.intensity = dark ? 0.25 : 0.78;
    sun.intensity = dark ? 0.1 : 2.6;
    deskLight.intensity = dark ? 7 : 2;
    dShadeMat.emissiveIntensity = dark ? 1.2 : 0.3;
    sign.applyGlow(dark ? 1 : 0.25);
  };
  applyMode(false);
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: signCx, cy: signCy, w: sign.wM, h: sign.hM,
      // Sign-first (design review Round 2: the sign sat high, small
      // and alone on a blank wall) — fit-to-sign distance, target
      // dropped so the desk, chair and book shelf share the lower
      // third under the hero. Round 3: the camera also sits HIGHER
      // and looks down the desk (tqDir y 0.38) — from a level
      // camera the pulled-out chair falls below the frame; from
      // this height its seat, back and legs all read.
      tqDir: [0.3, 0.3, 0.88],
      tqSpan: 0.4,
      tqDrop: 0.55,
      streetDir: [0.49, -0.06, 0.87], // "From the door"
      streetTarget: [signCx, signCy - 0.45 * s, 0.3],
      streetSpan: 0.2,
    }),
    bg: { bright: office ? '#DDE4EC' : '#DDEEDF', dark: '#1F2733' },
    fits,
    sign,
  });
}

/* ---------------- Wave 10: bedroom (the Sophia composition) --------
 * Round 6 restage (root causes G + K): the first cut built a double
 * bed in a wide room and framed the SET — a 0.79 m name sign sat at
 * 18% of frame width over a 1.8 m bed, its promised shelf amputated
 * at the edge. The reference room (ref-03) is a KID'S TWIN room: a
 * single bed the sign can dominate, nightstands hugging it, prints
 * and a shelf within the fit-to-sign window. The set is rebuilt at
 * that scale and the cameras are fit-derived (presetsFor spans with
 * a composition centre dropped toward the bed), so the sign holds
 * ~50% of the frame with the whole dressed bed under it. Night is
 * PINK FROM THE SIGN (root cause H): lamps demoted to warm edge
 * accents, the fill and hemisphere tinted by the sign's own colour,
 * and the HDR tube + bloom + spill do the lighting. */

function buildBedroom(sign: SignBuild): PresentBuildResult {
  const meta = presentSceneMeta('bedroom');
  const { s, fits } = roomScale(sign.wM, meta.wallWidthM);
  if (!fits) return buildPlainWall(sign);
  /* Round 8: this scene's wash runs 1.13× — the wall-parallel
   * halo card foreshortens at the three-quarter angle and the
   * night halo-over-wall margin thinned toward the assertion
   * floor. Scene-scoped on purpose: the shared wash base stays
   * at the value the PASSED greenery frame was rendered with. */
  sign.setWashScale(1.13);
  const root = new THREE.Group();
  const room = new THREE.Group();
  room.scale.setScalar(s);
  root.add(room);
  const { hemi, sun } = baseLights(room, 1);

  const floorMat = M(0xffffff, { map: woodTex('#C4A17A', '#9C7A52'), rough: 0.8 });
  const floor = plane(room, 11, 8, floorMat, 0, 0, 2.5);
  floor.rotation.x = -Math.PI / 2;
  const backWall = box(room, 11, 4.4, 0.25, M(0xffffff, { map: plasterTex('#F2E3DA') }), 0, 2.2, -0.12, false);
  backWall.receiveShadow = true;
  /* Realism: micro-noise bump so the big plaster field is never
   * perfectly flat CG (Mario, 2026-12-22 23:55). */
  (backWall.material as THREE.MeshStandardMaterial).bumpMap = microNoiseTex();
  (backWall.material as THREE.MeshStandardMaterial).bumpScale = 0.25;

  /* The twin bed, rebuilt from the REAL place (docs/REAL-PLACES.md
   * §8 — the primary Etsy "Sophia" composition, which is also
   * ref-03): a true twin ~1.0 m wide, a SLATTED WOOD headboard
   * ~1.0 m high, layered bedding with two pillow sizes. The first
   * restage's bed was a small double (1.21 m) with a white panel
   * headboard — a different, wider room than the reference's. */
  /* Round 8: the headboard goes PALE — ref-03's slatted frame is
   * white/cream painted or pale natural wood; the orange-brown
   * mid-tone fought the pink sign for the frame's warm vote
   * (Round 7). Same slatted construction, bleached palette. */
  const slatWood = M(0xffffff, { map: woodTex('#DEC79F', '#C2A87E'), rough: 0.7 });
  const headboardMesh = box(room, 1.06, 1.0, 0.04, M(0xffffff, { map: woodTex('#E4D2AC', '#C8AF85'), rough: 0.75 }), 0, 0.55, 0.08); // headboard back board
  for (let i = 0; i < 7; i++) {
    box(room, 0.095, 1.0, 0.03, slatWood, -0.45 + i * 0.15, 0.55, 0.115, false); // slats
  }
  box(room, 1.06, 0.3, 2.05, M(0xd9c3a3, { rough: 0.7 }), 0, 0.3, 1.22); // frame
  const mattressMat = M(0xffffff, { map: fabricTex('#FBF7F2', '#E7DFD4'), rough: 0.95 });
  box(room, 1.0, 0.24, 2.0, mattressMat, 0, 0.57, 1.2);
  const duvetMat = M(0xffffff, { map: fabricTex('#EDB7C8', '#D89CAF'), rough: 1 });
  duvetMat.bumpMap = duvetMat.map as THREE.Texture;
  duvetMat.bumpScale = 0.3;
  const duvet = new THREE.Mesh(duvetGeo(1.04, 0.17, 1.3), duvetMat);
  duvet.position.set(0, 0.72, 1.65);
  duvet.castShadow = true;
  duvet.receiveShadow = true;
  room.add(duvet);
  /* Round 8: the fold CYLINDERS are gone — the duvet geometry
   * carries real fold ridges now (see duvetGeo); pipes laid on a
   * slab read as pipes. The THROW is a folded blanket across the
   * duvet just below the pillows, slightly askew. Placement is
   * dictated by the fit-to-sign geometry: at ~0.50 share the
   * camera sits ~1.37 m from the wall, INSIDE the bed's own
   * footprint — the duvet's far half is behind the camera and no
   * dressing can live there. The throw therefore dresses the
   * visible duvet (its far edge cropped by the frame's bottom,
   * the way ref-03's own frame crops the bed), instead of sitting
   * at the foot where the Round 7 frame could not see it and the
   * day caption promised what wasn't there. */
  const throwMesh = new THREE.Mesh(pillowGeo(1.04, 0.055, 0.44), M(0xffffff, { map: fabricTex('#F3E3C2', '#DEC493'), rough: 1 }));
  throwMesh.position.set(0.01, 0.84, 1.02);
  throwMesh.rotation.y = 0.05;
  throwMesh.rotation.x = -0.02;
  throwMesh.castShadow = true;
  throwMesh.receiveShadow = true;
  room.add(throwMesh);
  /* Two pillow SIZES (real-places checklist), unmistakably TWO
   * (Round 7: the pair merged into one seamless bolster): a big
   * propped one leaning on the slats in warm white, a smaller
   * flat one in front of it in a cooler white, offset and turned
   * differently, with a shadow gap between them. Both carry the
   * piped seam + rumple of the new pillow geometry. */
  const pillowMat = M(0xffffff, { map: fabricTex('#FCFAF6', '#E9E2D8'), rough: 1 });
  const pillowMat2 = M(0xffffff, { map: fabricTex('#F4F6F8', '#DDE3E8'), rough: 1 });
  const propped = pillow(room, 0.62, 0.16, 0.42, pillowMat, -0.04, 0.94, 0.46);
  propped.rotation.x = -0.46;
  propped.rotation.y = 0.06;
  const flat = pillow(room, 0.48, 0.13, 0.36, pillowMat2, 0.03, 0.845, 0.88);
  flat.rotation.x = 0.04;
  flat.rotation.y = -0.2;

  /* ONE nightstand with a pleated-shade lamp (real-places §8:
   * the reference room has exactly one — the first restage's
   * symmetric pair was invented-room dressing, and its near lamp
   * fell out of the hero frame anyway). The stand sits on the
   * FAR side (+x); the three-quarter camera now comes from −x,
   * so the stand and lamp read whole across the bed. At night
   * the lamp is demoted to an accent (root cause H): the sign
   * owns the room's light. */
  const shadeMat = M(0xffffff, {
    map: stripesTex('#FFE9C0', '#F3CD8B'),
    emissive: 0xffc978, ei: 0.25, rough: 0.9,
  });
  const lampLights: THREE.PointLight[] = [];
  let lampShadeMesh: THREE.Object3D | null = null;
  for (const nx of [0.68]) {
    rbox(room, 0.46, 0.52, 0.42, 0.015, M(0xd9c3a3, { rough: 0.7 }), nx, 0.26, 0.5);
    box(room, 0.38, 0.02, 0.36, M(0xb99b72, { rough: 0.7 }), nx, 0.4, 0.52, false); // drawer line
    cyl(room, 0.09, 0.12, 0.04, M(0xefe6da, { rough: 0.5 }), nx, 0.55, 0.5);
    cyl(room, 0.02, 0.02, 0.24, M(0xefe6da, { rough: 0.5 }), nx, 0.68, 0.5, 8);
    const sh = cyl(room, 0.13, 0.17, 0.2, shadeMat, nx, 0.88, 0.5, 18);
    sh.castShadow = false;
    lampShadeMesh = sh;
    const ll = new THREE.PointLight(0xffc978, 2, 4 * s, 1.8);
    ll.position.set(nx * s, 0.92 * s, 0.75 * s);
    root.add(ll);
    lampLights.push(ll);
  }
  /* Night fill from the camera side, tinted by the SIGN's colour —
   * this is what lands the pink on the bedding (ref-03's bedding
   * is pink because the sign lights it, not because the fabric
   * is). Day: off, the sun does it. */
  const fillCol = new THREE.Color(sign.glowColor).lerp(new THREE.Color(0xfff2e2), 0.3);
  const fill = new THREE.PointLight(fillCol, 0, 11 * s, 2.1);
  fill.position.set(0, 2.4 * s, 4.4 * s);
  root.add(fill);

  /* The wall stays BARE apart from the sign (real-places §8: the
   * reference room's minimal set is bed + one stand + lamp; the
   * print/shelf/plush dressing from the first restages was
   * invented-room clutter competing with the sign — removed). */

  const rug = plane(room, 3.4, 2.4, M(0xffffff, {
    map: artTex('rug-tile', rugTex(1024, 1024), { repeat: [2, 1.4] }),
    rough: 1,
  }), 0, 0.012, 2.9);
  rug.rotation.x = -Math.PI / 2;
  /* Contact shadows ground the furniture (realism pass): the bed
   * pools its AO onto the rug, the nightstand onto the floor. */
  contactShadow(room, 1.7, 2.7, 0, 1.3, 0.32, 0.02);
  contactShadow(room, 0.75, 0.7, 0.68, 0.5, 0.3);

  /* Over the bed, over the headboard — the Sophia composition.
   * Real-places §8: the sign's baseline sits ~0.5 m above the
   * headboard top (1.05 m) → sign bottom ≈ 1.55 m, centre ≈ 1.75
   * for the 0.4 m Sophia. (The checklist's "sign = 115–125% of
   * headboard width" governs which sign a buyer picks for a bed;
   * the app never rescales the user's real sign — at true twin
   * scale the 0.79 m Sophia is ~75% of the 1.06 m headboard.) */
  const signBottom = 1.55 * s;
  sign.mount.position.set(0, signBottom, 0.05 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;

  /* The sun's shadow camera tightens to the set (±3.4 m, 2048):
   * at the shared ±9 m / 1024 the letters' contact shadow smeared
   * into a grey ghost of the word on the wall (fix-round frame). */
  sun.shadow.camera.left = -3.4 * s;
  sun.shadow.camera.right = 3.4 * s;
  sun.shadow.camera.top = 3.4 * s;
  sun.shadow.camera.bottom = -3.4 * s;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);

  const applyMode = (dark: boolean) => {
    /* Night discipline (fix-round frame, second pass): the first
     * pass's lamp + fill FLOODED the room — wall mean luminance
     * 141, the lamp a blown white blob outshining the sign (root
     * cause H, again). The lamp is an accent (0.5, shade 0.42),
     * the sign-tinted fill drops to 0.65 with a faster falloff,
     * and the hemi lifts a touch so pillow shadow-sides go plum,
     * not black. */
    hemi.intensity = dark ? 0.15 : 0.72;
    hemi.color.set(dark ? 0xa87e8c : 0xffffff);
    hemi.groundColor.set(dark ? 0x4a3438 : 0x8a7a68);
    sun.intensity = dark ? 0.05 : 1.75;
    /* Round 8 (day): the sun swings FRONTAL — at the shared
     * (4.5, 7, 6) the letters' shadows threw ~40 mm sideways and
     * read as an oversized ghost copy of the word floating off
     * the sign (Round 7). Near the wall normal, the shadow hugs
     * the real ~25 mm standoff: a contact shadow, not a ghost. */
    if (dark) sun.position.set(4.5, 7, 6);
    else sun.position.set(1.6, 6.5, 7.5);
    shadeMat.emissiveIntensity = dark ? 0.42 : 0.25;
    for (const ll of lampLights) ll.intensity = dark ? 0.5 : 0.25;
    fill.intensity = dark ? 0.45 : 0;
    sign.applyGlow(dark ? 1.05 : 0.2);
  };
  applyMode(false);
  /* Composition cameras, hand-authored from the sign's real size
   * (Round 6, root cause G — second pass). The geometry that rules
   * this room: sign centre ~1.75 m, duvet top ~0.8 m — a vertical
   * span that must share a 68° portrait frame with the sign at
   * ~50% width. A LEVEL camera at fit distance puts the whole bed
   * below the frame's bottom ray, so the hero cameras PITCH DOWN
   * from just above sign height: the sign holds the top of the
   * frame whole, the pillows and duvet spread below it, and the
   * bed is cropped by the frame's bottom edge — the decisive crop
   * ref-03 itself uses. The three-quarter now comes from −x
   * (real-places rebuild): the room's one nightstand stands at
   * +0.68, far side, and reads whole across the bed. D is
   * fit-derived (w × 2.05 ≈ 50% share at phone aspect). */
  const D = Math.max(1.5 * s, sign.wM * 2.05);
  const cu = presetsFor({ cx: 0, cy: signCy, w: sign.wM, h: sign.hM }).closeup;
  return finishRoot(root, {
    applyMode,
    /* Round 8: the hero cameras rise and pitch down further —
     * at the old near-level angle the visible bed ended mid-duvet
     * and read as a cropped fragment (Round 7). Looking down the
     * bed's length, the composition runs headboard → pillows →
     * folded duvet → throw in one recession, the way ref-03's own
     * frame is built. The sign's WIDTH share is distance-set and
     * holds at ~0.48 (asserted in wave10-check). */
    presets: {
      front: {
        pos: [0, signCy + 0.1 * s, D],
        target: [0, signCy - 0.5 * s, 0.35],
      },
      'three-quarter': {
        pos: [-D * 0.3, signCy + 0.12 * s, D * 0.92],
        target: [0, signCy - 0.5 * s, 0.35],
      },
      street: {
        pos: [D * 0.45, signCy - 0.1 * s, D * 1.5],
        target: [0, signCy - 0.55 * s, 0.35],
      },
      closeup: cu,
    },
    bg: { bright: '#F0E2D6', dark: '#20131E' },
    fits,
    sign,
    anchors: {
      headboard: headboardMesh,
      'pillow-big': propped,
      'pillow-small': flat,
      throw: throwMesh,
      ...(lampShadeMesh ? { lamp: lampShadeMesh } : {}),
    },
  });
}

/* ---------------- Wave 10: beauty studio (LUMI) -------------------
 * Rebuilt from a REAL place (docs/REAL-PLACES.md §2): the Munich
 * Kosmetikstudio reception — curved desk, bottle-shelf column,
 * gold pendants, pampas, pedestal vitrine, sign centred behind
 * the desk at desk width. Earlier cuts failed three ways (Round
 * 6, root causes G/H/K): a wide empty wall with the sign at 28%,
 * spotlight pools blowing out into white scallops that drowned
 * the gold, and a promised chair outside every camera. The set
 * now dresses only what the fit-to-sign frame holds, the ceiling
 * spots are gone entirely, and the copy promises exactly this
 * set (see present-suggest.ts). */

function buildStudio(sign: SignBuild): PresentBuildResult {
  const meta = presentSceneMeta('studio');
  const { s, fits } = roomScale(sign.wM, meta.wallWidthM);
  if (!fits) return buildPlainWall(sign);
  const root = new THREE.Group();
  const room = new THREE.Group();
  room.scale.setScalar(s);
  root.add(room);
  const { hemi, sun } = baseLights(room, 1);

  const floorMat = M(0xffffff, { map: woodTex('#D3B48C', '#B08D5E'), rough: 0.75 });
  const floor = plane(room, 11, 8, floorMat, 0, 0, 2.5);
  floor.rotation.x = -Math.PI / 2;
  const backWall = box(room, 11, 4.4, 0.25, M(0xffffff, { map: plasterTex('#EFE6D8') }), 0, 2.2, -0.12, false);
  backWall.receiveShadow = true;

  /* REAL PLACE (docs/REAL-PLACES.md §2): the Munich
   * Kosmetikstudio reception — ONE type, not blended with the
   * Drybar bar layout: a curved ~1.7 m desk ~1.1 m high, the
   * sign centred behind it at desk width, a white bottle-shelf
   * column, gold teardrop pendants, pampas in a tall vase. The
   * ceiling spots are GONE (two rounds of wall scallops, root
   * cause H) and so is the lounge chair (the Munich reception
   * has none in frame — the chair was Drybar thinking). */

  /* Two gold teardrop pendants (Ø ≈ 0.23 m) hanging at the
   * desk's back corners, flanking the sign. Placement history:
   * z 0.95 occluded the letters; ±0.58 / z 1.3 put the left shade
   * centimetres from the camera; ±0.68 / z 0.95 / centre 2.28 got
   * the shade tops severed by the frame's top edge (Round 7,
   * cause K). The Round 8 placement is computed in the pendant
   * block below and asserted whole-in-frame by the audit. Warm
   * practicals at evening, off in the day. */
  const pendantLights: THREE.PointLight[] = [];
  const pendantShades: Record<string, THREE.Object3D> = {};
  const bulbMat = M(0xffd9a8, { emissive: 0xffc978, ei: 0.4, rough: 0.6 });
  /* Round 8 (cause K, third round): the pendants were SEVERED by
   * the top frame edge and the bottle column half-cropped in the
   * exported frames — the phone stage's aspect pulls the camera
   * ~10% closer than the authored distances, and the left pendant
   * sat ~1 m along the view axis, its shade top past the 34°
   * half-FOV. The set moves IN and DOWN (pendants ±0.74, z 0.62,
   * shade centre 2.18; column centred −0.88 at 0.5 wide) and the
   * camera rises (see presets below): shade tops now clear the
   * frame top by ~6° and the column's near corner sits inside
   * the horizontal frustum — asserted whole-in-frame by the
   * wave10 anchor audit at phone AND tablet. */
  /* The shade is a lathe-turned TEARDROP (narrow neck, round
   * belly, soft point) — the scaled-ball shade read as a gold
   * EGG floating at the frame's corner in the first Round 8
   * frames; the Munich fixtures are teardrops, and the profile
   * is what the eye reads. */
  const teardropGeo = new THREE.LatheGeometry(
    [
      [0, 0.17], [0.014, 0.165], [0.03, 0.13], [0.055, 0.07], [0.085, 0],
      [0.098, -0.06], [0.09, -0.11], [0.055, -0.155], [0, -0.17],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    20,
  );
  const goldShadeMat = M(0xc9a227, { metal: 0.85, rough: 0.3 });
  for (const px of [-0.74, 0.74]) {
    cyl(room, 0.006, 0.006, 2.12, M(0x2b2b2e, { rough: 0.5 }), px, 3.34, 0.62, 6).castShadow = false;
    const shade = new THREE.Mesh(teardropGeo, goldShadeMat);
    shade.position.set(px, 2.12, 0.62);
    shade.castShadow = false;
    room.add(shade);
    pendantShades[px < 0 ? 'pendant-l' : 'pendant-r'] = shade;
    const bulb = ball(room, 0.032, bulbMat, px, 2.0, 0.62);
    bulb.castShadow = false;
    const pl = new THREE.PointLight(0xffd9a8, 0, 3.5 * s, 1.8);
    pl.position.set(px * s, 1.92 * s, 0.85 * s);
    root.add(pl);
    pendantLights.push(pl);
  }

  /* The curved desk as a 3-panel faceted arc (centre + two wings
   * angled back ~18°): 1.74 m across, 1.06 m high, warm white
   * with a gold trim line under the top. */
  const deskMat = M(0xf5efe4, { rough: 0.55 });
  /* Realism: micro-noise bump on the lacquer — a 2 m desk front in
   * perfectly flat CG white is what the eye rejects first. */
  deskMat.bumpMap = microNoiseTex();
  deskMat.bumpScale = 0.2;
  const goldTrim = M(0xc9a227, { metal: 0.85, rough: 0.35 });
  box(room, 0.92, 1.0, 0.07, deskMat, 0, 0.53, 1.3);
  /* The anchor is the desk TOP slab: the caption's claim is the
   * desk the sign hangs over — its top is what the hero frame
   * actually contains (the centre panel's middle sits below the
   * frame's bottom edge, as a desk's does). */
  const deskMesh = rbox(room, 0.98, 0.08, 0.78, 0.012, deskMat, 0, 1.05, 0.98);
  box(room, 0.94, 0.03, 0.05, goldTrim, 0, 0.99, 1.345, false);
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    box(wing, 0.64, 1.0, 0.07, deskMat, 0, 0.53, 0);
    rbox(wing, 0.68, 0.08, 0.72, 0.012, deskMat, 0, 1.05, -0.32);
    box(wing, 0.66, 0.03, 0.05, goldTrim, 0, 0.99, 0.045, false);
    wing.position.set(side * 0.74, 0, 1.24);
    wing.rotation.y = -side * 0.31;
    room.add(wing);
  }
  /* Desk props (Munich checklist: a monitor + something living):
   * a slim monitor angled at the centre panel's right end, and
   * the small potted plant at the left. */
  const monMat = M(0x1c1c1f, { rough: 0.35, metal: 0.3 });
  const mon = box(room, 0.52, 0.33, 0.02, monMat, 0.42, 1.28, 0.95);
  mon.rotation.y = -0.35;
  box(room, 0.05, 0.14, 0.05, monMat, 0.42, 1.16, 0.97, false);
  /* The plant sits mid-desk, not at the camera end: at (−0.52,
   * 0.9) it stood 0.85 m from the three-quarter camera and loomed
   * half a metre wide (fix-round frames). */
  cyl(room, 0.05, 0.065, 0.13, M(0xb08968, { rough: 0.8 }), -0.3, 1.15, 0.95);
  foliageBall(room, -0.3, 1.28, 0.95, 0.085, 85, 0.5);

  /* The white shelving column beside the desk (repetition rule:
   * rows of IDENTICAL white bottles — the Munich wall of product).
   * Round 8: centred at −0.88 and narrowed to 0.5 m — at −1.08 /
   * 0.56 wide its near top corner fell outside the phone frame's
   * horizontal frustum and the column read half-cropped (cause
   * K). 2.2 m high, four open shelves. */
  const shelfMat = M(0xf7f4ee, { rough: 0.6 });
  shelfMat.bumpMap = microNoiseTex();
  shelfMat.bumpScale = 0.2;
  /* The column is one group so the caption audit can project its
   * WHOLE bbox (sides, shelves, bottles) — "not half-cropped" is
   * a whole-object claim (Round 8 anchor). */
  const columnMesh = new THREE.Group();
  room.add(columnMesh);
  /* Round 8, second pass: at centre −0.88 / depth 0.30 the
   * column's front-top-left bbox corner still projected outside
   * the phone frustum (ndc x ≈ −1.09) — a tall piece standing
   * 0.35 m off the wall leans its near top corner out of frame.
   * It now stands AGAINST the wall like real shelving (centre
   * −0.84, depth 0.24, z 0.14..0.38); the same corner projects
   * to ≈ −0.96, inside with margin. */
  box(columnMesh, 0.04, 2.2, 0.24, shelfMat, -1.08, 1.1, 0.26);
  box(columnMesh, 0.04, 2.2, 0.24, shelfMat, -0.6, 1.1, 0.26);
  box(columnMesh, 0.48, 2.2, 0.03, M(0xefe9df, { rough: 0.7 }), -0.84, 1.1, 0.15, false);
  const bottleMat = M(0xf3efe6, { rough: 0.35 });
  const capMat = M(0xd8cfbc, { rough: 0.5 });
  for (const sy of [0.35, 0.85, 1.35, 1.85]) {
    box(columnMesh, 0.48, 0.04, 0.24, shelfMat, -0.84, sy, 0.26, false);
    for (let i = 0; i < 5; i++) {
      const bx = -1.03 + i * 0.095;
      cyl(columnMesh, 0.027, 0.027, 0.11, bottleMat, bx, sy + 0.075, 0.26, 10).castShadow = false;
      cyl(columnMesh, 0.011, 0.011, 0.03, capMat, bx, sy + 0.145, 0.26, 8).castShadow = false;
    }
  }

  /* Pampas grass in a tall floor vase, right of the desk — the
   * Munich set's soft counterweight to the gold. Round 8: it
   * stands BESIDE the desk's right wing (1.25, 0.68), not behind
   * it — at (0.92, 0.5) the desk hid the vase and only the plume
   * tips peeked over the top edge, so the day caption's "pampas
   * grass" didn't read in the frame it was promised in. The
   * plumes are thicker too (0.016 → 0.024 top radius): at thread
   * width they vanished against the pale wall. */
  const pampasMesh = cyl(room, 0.13, 0.16, 0.55, M(0xe6dcc8, { rough: 0.8 }), 1.12, 0.28, 0.72);
  const pampasMat = M(0xead9b8, { rough: 1 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const tilt = 0.14 + (i % 3) * 0.05;
    const plume = cyl(room, 0.024, 0.038, 0.82, pampasMat, 1.12 + Math.cos(a) * 0.05, 0.92, 0.72 + Math.sin(a) * 0.05, 6);
    plume.rotation.set(Math.sin(a) * tilt, 0, Math.cos(a) * tilt);
    plume.castShadow = false;
  }

  /* A white pedestal with a glass vitrine + candle, flanking the
   * desk's right — the checklist's second furniture piece. It
   * moved out (1.4 → 1.66) to clear the pampas' new stand; it
   * lives at the frame's edge / in the wide views. */
  rbox(room, 0.34, 0.95, 0.34, 0.015, shelfMat, 1.66, 0.48, 0.75);
  /* Contact shadows (realism pass): desk, column, pedestal and
   * the pampas vase all pool AO on the floor. */
  contactShadow(room, 2.4, 1.4, 0, 1.05, 0.3);
  contactShadow(room, 0.85, 0.6, -0.84, 0.26, 0.28);
  contactShadow(room, 0.6, 0.6, 1.66, 0.75, 0.28);
  contactShadow(room, 0.55, 0.55, 1.12, 0.72, 0.25);
  const glassMat = M(0xdfe8ea, { rough: 0.08, metal: 0.1 });
  glassMat.transparent = true;
  glassMat.opacity = 0.22;
  box(room, 0.3, 0.34, 0.3, glassMat, 1.66, 1.13, 0.75, false);
  cyl(room, 0.035, 0.035, 0.09, M(0xf3efe6, { rough: 0.6 }), 1.66, 1.0, 0.75, 10).castShadow = false;

  /* Sign centred behind the desk at desk width (real-places §2):
   * bottom ≈ 1.95–2.15 m so the letters clear the pendants' line
   * and own the wall band over the desk. */
  const signBottom = Math.max(1.95 * s, 2.3 * s - sign.hM / 2);
  sign.mount.position.set(0, signBottom, 0.05 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;

  /* The sun's shadow camera tightens like the bedroom's — at the
   * shared ±9 m the gold letters threw grey smudge-shadows that
   * read as dirt on the wall (fix-round day frame). */
  sun.shadow.camera.left = -4 * s;
  sun.shadow.camera.right = 4 * s;
  sun.shadow.camera.top = 4 * s;
  sun.shadow.camera.bottom = -4 * s;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);

  /* Round 8: the wash is tamed for this scene (0.45) — at full
   * recipe the sign's own wash lit the wall ring around the
   * letters and the evening surround measured within ~10% of
   * the gold (Round 7). The letters keep their fitted front
   * spot; the ring goes quieter, the margin becomes decisive. */
  sign.setWashScale(0.45);
  const applyMode = (dark: boolean) => {
    hemi.intensity = dark ? 0.1 : 0.9;
    sun.intensity = dark ? 0.12 : 2.2;
    /* Evening: the pendant practicals warm the DESK (their pools
     * land on the desk top from z 0.85), not the wall band
     * behind the sign — 0.7 and forward, down from 1.0 at z 1.15.
     * Together with the 0.45 wash this took the measured evening
     * margin from ~+19 toward decisive (asserted ≥ +25). */
    for (const pl of pendantLights) pl.intensity = dark ? 0.7 : 0;
    bulbMat.emissiveIntensity = dark ? 1.1 : 0.4;
    sign.applyGlow(dark ? 1 : 0.22);
  };
  applyMode(false);
  /* Fit-derived composition cameras (Round 6, root cause G): sign
   * ~42–46% of frame, composition centre dropped to the desk so
   * the curved desk, the bottle shelves and the pampas share the
   * frame under it. The three-quarter comes from the shelves'
   * side (negative x) — the repetition wall is the set's second
   * subject. Close-up keeps the true centre. */
  /* Round 8: the composition centre drops a touch further and
   * the three-quarter camera RISES (dir y 0.06 → 0.16) — together
   * with the moved set (pendants down/in, column in) the whole
   * set reads inside the frame at phone and tablet, sign dominant
   * at ~0.385 (the set-driven exception the critic accepted). */
  const compCy = signCy - 0.7 * s;
  const composed = presetsFor({
    cx: 0, cy: compCy, w: sign.wM, h: sign.hM,
    tqDir: [-0.3, 0.16, 0.94],
    tqSpan: 0.39,
    frontSpan: 0.42,
    tqDrop: 0.16,
    streetDir: [0.42, -0.05, 0.9],
    streetTarget: [0, signCy - 0.8 * s, 0.3],
    streetSpan: 0.26,
  });
  const cu = presetsFor({ cx: 0, cy: signCy, w: sign.wM, h: sign.hM }).closeup;
  return finishRoot(root, {
    applyMode,
    presets: { ...composed, closeup: cu },
    bg: { bright: '#EFE7DA', dark: '#241C16' },
    fits,
    sign,
    anchors: {
      desk: deskMesh,
      'bottle-column': columnMesh,
      pampas: pampasMesh,
      ...pendantShades,
    },
  });
}

/* ---------------- Wave 10: brick + greenery backdrops --------------- */

function buildBrick(sign: SignBuild): PresentBuildResult {
  const meta = presentSceneMeta('brick');
  const { s, fits } = roomScale(sign.wM, meta.wallWidthM);
  if (!fits) return buildPlainWall(sign);
  const root = new THREE.Group();
  const room = new THREE.Group();
  room.scale.setScalar(s);
  root.add(room);
  const { hemi, sun } = baseLights(room, 1);

  /* The Lucky composition: exposed brick with real relief, a dark
   * floor, nothing else — the sign is everything. The texture is
   * re-tiled to REAL brick scale for this wall (the canvas holds
   * 8 bricks × 8 courses; at repeat 11 × 8.8 over the 15 × 5.6 m
   * wall a brick lands at ~170 × 80 mm). Round 6: the wall is the
   * varied, light-mortared brickWallCanvases material now, and a
   * dim warm GRAZE light rakes across it at night so the relief
   * the height canvas carries is visible in the frame, not just
   * in the texture file. */
  const brickC = brickWallCanvases();
  const brick = M(0xffffff, { map: brickC.map, rough: 0.98 });
  brick.bumpMap = brickC.height;
  /* Round 8: deeper relief + a real roughness map — at 2.2 the
   * bump under the frontal wash read as print, not stock; the
   * irregular canvas (per-brick depth/edges) plus bump 3.0 and
   * the strengthened graze below make joints shadow and faces
   * vary the way ref-04's wall does. */
  brick.bumpScale = 3.0;
  brick.roughnessMap = brickC.rough;
  const wallMesh = box(room, 15, 5.6, 0.3, brick, 0, 2.8, -0.15, false);
  wallMesh.receiveShadow = true;
  const floor = plane(room, 15, 7, M(0xffffff, { map: woodTex('#4A3423', '#33241A'), rough: 0.9 }), 0, 0, 3.2);
  floor.rotation.x = -Math.PI / 2;
  box(room, 15, 0.14, 0.06, M(0x2e2019, { rough: 0.9 }), 0, 0.07, 0.03, false); // skirting
  const graze = new THREE.DirectionalLight(0xffd9b0, 0);
  graze.position.set(-7.5 * s, 1.7 * s, 1.1 * s);
  graze.target.position.set(0.6 * s, 1.3 * s, 0);
  root.add(graze);
  root.add(graze.target);

  /* Hung lower than the first cut (centre ~1.7 m, the height in
   * the Lucky photo) — at 2.75 m the hero frame was half dead wall
   * below the sign. */
  const signBottom = Math.max(1.5 * s, 1.72 * s - sign.hM / 2);
  sign.mount.position.set(0, signBottom, 0.05 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;

  const applyMode = (dark: boolean) => {
    /* Night: the caption says the wall FALLS DARK around the
     * sign — the first cut's hemi 0.12 + frontal graze kept the
     * whole frame evenly red (fix-round frame). Hemi drops to
     * 0.05 and the graze rakes from low-left, so the centre holds
     * the sign's wash and the edges fall away. */
    hemi.intensity = dark ? 0.05 : 0.85;
    sun.intensity = dark ? 0.04 : 2.0;
    /* Round 8: the graze strengthens (0.5 → 0.8) and drops lower
     * (see its position) — relief reads when light RAKES; the
     * sign's frontal wash alone flattens any bump map. */
    graze.intensity = dark ? 0.8 : 0;
    sign.applyGlow(dark ? 1.1 : 0.22);
  };
  applyMode(false);
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: 0, cy: signCy, w: sign.wM, h: sign.hM,
      tqDir: [0.3, 0.06, 0.95],
      /* Round 8: span 0.52 → 0.575 — measured share was 0.474
       * against the work order's ≥0.50 (critic's list: ≥0.52);
       * share scales with span here (0.474 × 0.575/0.52 ≈ 0.52),
       * and the drop eases (0.3 → 0.24) so less of the frame is
       * empty brick field below the sign. */
      tqSpan: 0.575,
      tqDrop: 0.24,
      streetDir: [0.2, -0.04, 0.98],
      streetTarget: [0, 1.15 * s, 0.2],
      streetSpan: 0.2,
    }),
    bg: { bright: '#C8D6DE', dark: '#14100E' },
    fits,
    sign,
  });
}

function buildGreenery(sign: SignBuild): PresentBuildResult {
  const meta = presentSceneMeta('greenery');
  const { s, fits } = roomScale(sign.wM, meta.wallWidthM);
  if (!fits) return buildPlainWall(sign);
  const root = new THREE.Group();
  const room = new THREE.Group();
  room.scale.setScalar(s);
  root.add(room);
  const { hemi, sun } = baseLights(room, 1);

  const floor = plane(room, 11, 8, M(0xffffff, { map: woodTex('#D9B98A', '#B89468'), rough: 0.85 }), 0, 0, 2.5);
  floor.rotation.x = -Math.PI / 2;
  /* The wall around the panel wears the Code2Image dark floral
   * wallpaper (true half-drop tile, plain grid repeat) — the
   * other half of the Good Vibes reference pairing. */
  box(room, 11, 4.4, 0.25, M(0xffffff, {
    map: artTex('floral-wallpaper', floralTex(1024), { repeat: [4, 1.6] }),
    rough: 0.95,
  }), 0, 2.2, -0.2, false);
  /* The leaf panel, brass-framed like the event walls in the
   * references, surfaced with the Code2Image foliage tile — and,
   * since Round 6 (root cause J), a field of ~1,500 instanced leaf
   * blades standing proud of it at varied depths and angles. The
   * artwork is the base layer (pictures are its budget); the
   * GEOMETRY is the foliage — light, including the sign's pink,
   * rakes across real leaves and the wall reads as leaves, not
   * wallpaper. */
  const leafMap = artTex('greenery', leafTex(1024), { repeat: [6, 3.8] });
  const leafMat = M(0xffffff, { map: leafMap, rough: 1 });
  leafMat.bumpMap = leafMap as THREE.Texture;
  leafMat.bumpScale = 0.5;
  leafMat.emissiveMap = leafMap as THREE.Texture;
  const panel = box(room, 8.4, 4.0, 0.16, leafMat, 0, 2.15, -0.02, false);
  panel.receiveShadow = true;
  const brass = M(0xc9a227, { metal: 0.8, rough: 0.35 });
  box(room, 8.56, 0.07, 0.2, brass, 0, 4.18, -0.02, false);
  box(room, 8.56, 0.07, 0.2, brass, 0, 0.12, -0.02, false);
  box(room, 0.07, 4.13, 0.2, brass, -4.28, 2.15, -0.02, false);
  box(room, 0.07, 4.13, 0.2, brass, 4.28, 2.15, -0.02, false);

  const signBottom = Math.max(1.95 * s, 2.4 * s - sign.hM / 2);
  sign.mount.position.set(0, signBottom, 0.12 * s);
  root.add(sign.mount);
  const signCy = signBottom + sign.hM / 2;
  /* ~1,750 blades (was 700, at double-dark instance colours): a
   * carpet, not a scattering — with a trimmed clear zone around
   * the sign so the words stay readable (root cause J). The
   * clear margin shrank (0.16/0.13 → 0.09/0.07): real leaf walls
   * crowd the script (ref-07), and the rim leaves are the glow's
   * RECEIVERS — the surface the sign's spill lands on. */
  foliageWall(room, 8.2, 3.8, 2.15, 0.07, 1750, {
    x0: -sign.wM / 2 - 0.09, x1: sign.wM / 2 + 0.09,
    y0: signBottom - 0.07, y1: signBottom + sign.hM + 0.07,
  });

  /* Night lift: the foliage artwork is deep-toned, and warm-only
   * light turns deep green to brown-black. A dim cool wash from
   * the room side (moonlight through leaves) keeps the wall
   * GREEN at night while the sign's pink stays the local hero. */
  const lift = new THREE.PointLight(0xcfe0cc, 0, 13 * s, 1.6);
  lift.position.set(0, 2.6 * s, 3.8 * s);
  root.add(lift);
  /* The sign's own spill, scene-local: the shared wash spotlight
   * barely registers on the panel's deep-green art (fix-round
   * sample: halo 45.6 vs wall band 45.1 — the glow wasn't
   * tinting its surround). A point light in the sign's colour
   * just off the panel rakes the leaf geometry around the words
   * — "the glow catches their edges", as the caption says. */
  const spill = new THREE.PointLight(sign.glowColor, 0, 2.6 * s, 2.0);
  spill.position.set(0, signCy * s, 1.0 * s);
  root.add(spill);

  const applyMode = (dark: boolean) => {
    hemi.intensity = dark ? 0.5 : 0.9;
    sun.intensity = dark ? 0.18 : 2.2;
    /* Tight and hot, not broad: at 1.5/5 m the spill lifted the
     * whole leaf field evenly (halo 64 vs band 75 — the band won);
     * at 2.6/3.2 m it reached −1.2. At 3.4 with a 2.6 m cutoff
     * the light is LOCAL to the words, like a real tube's. */
    spill.intensity = dark ? 4.2 : 0;
    /* Night exposure (Round 6): the first cut's wall went
     * brown-black — warm-only light on deep-green art. The lift
     * comes up (2.6 → 4.2) and the panel itself carries a low
     * green emissive through its own artwork, so the wall reads
     * GREEN before it reads dark; the sign's pink owns the centre
     * via its own lights, the leaves stay green at the edges. */
    lift.intensity = dark ? 4.2 : 0;
    leafMat.emissive.set(dark ? 0x1d3a16 : 0x000000);
    leafMat.emissiveIntensity = dark ? 0.6 : 0;
    sign.applyGlow(dark ? 1.05 : 0.22);
  };
  applyMode(false);
  return finishRoot(root, {
    applyMode,
    presets: presetsFor({
      cx: 0, cy: signCy, w: sign.wM, h: sign.hM,
      tqDir: [0.3, 0.08, 0.94],
      tqSpan: 0.5,
      tqDrop: 0.36,
      streetDir: [0.49, -0.06, 0.86],
      streetTarget: [0, signCy - 0.4 * s, 0.3],
      streetSpan: 0.19,
    }),
    bg: { bright: '#DCE8DC', dark: '#101812' },
    fits,
    sign,
  });
}

/* ---------------- entry point ---------------- */

/** The build key: everything that changes what the presented sign
 *  looks like. Mode / preset / spin are NOT in it (in-place writes). */
const displayGenerations = new WeakMap<object, number>();
let nextDisplayGeneration = 0;
function displayGeneration(display: object | null | undefined): number {
  if (!display) return 0;
  let id = displayGenerations.get(display);
  if (id === undefined) {
    id = ++nextDisplayGeneration;
    displayGenerations.set(display, id);
  }
  return id;
}

export function presentBuildKey(scene: PresentSceneId): string {
  const p = project.value;
  const layout = currentLayout.value;
  return [
    scene, displayGeneration(currentDisplay.value), p.text, p.fontId, p.letterHeightMm, p.depthMm,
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
    case 'bedroom':
      return buildBedroom(sign);
    case 'studio':
      return buildStudio(sign);
    case 'brick':
      return buildBrick(sign);
    case 'greenery':
      return buildGreenery(sign);
  }
}

registerPresentBuilder(buildPresent);
