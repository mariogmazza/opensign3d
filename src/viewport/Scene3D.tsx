import { useEffect, useRef } from 'preact/hooks';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { currentDisplay } from '../state/derived';
import { project } from '../state/project';
import { meshObject } from './Viewport3D';
import type { LedScene, Vec3, WeatherScene, WiringScene, CutPlaneItem, StripSample } from './scene-data';

/**
 * Scene3D — the friendly 3D stage (Wave 7). ONE WebGL canvas exists for
 * the whole app: stages register a plain-data SceneSpec, an
 * IntersectionObserver picks the stage most on screen, and the shared
 * canvas moves into it. Card minis are SVG/CSS — never WebGL — so a
 * step never holds more than one live context. Three.js stays in this
 * lazy chunk (loaded via SceneLazy, exactly like Viewport3D).
 *
 * SceneSpec API (for Wave 8 reuse):
 * - key: cache key — MUST change whenever anything visual changes.
 * - glyphs: glyph indices to draw, or 'all'.
 * - view: camera preset ('front' | 'back' | 'lowback' | 'closeup').
 * - night: dim lights (the container also gets the .night CSS look).
 * - wall: draw a wall plane behind the sign (+ optional halo glow).
 * - shellOpacity / faceLifted / faceOpacity / faceEmissive /
 *   shellEmissive: per-part material behaviour.
 * - ledSets: real LED path points (scene-data.ledScenePoints).
 * - faceDots: points drawn ON the face (night diffusion dots, step C).
 * - wireOut / wiring / weather / cuts / sample: real-data overlays
 *   built by scene-data.ts helpers. Nothing decorative is drawn.
 */
export interface SceneSpec {
  key: string;
  glyphs: number[] | 'all';
  view: 'front' | 'back' | 'lowback' | 'closeup';
  /** Flip the sign over (rotate 180° around the height axis) so the
   *  BACK faces the camera — letters read mirrored, as a real back
   *  view should. For the wiring + weather stages. */
  flipBack?: boolean;
  night?: boolean;
  wall?: { color: string; haloColor?: string } | null;
  shellOpacity?: number;
  faceColor?: string;
  shellColor?: string;
  faceLifted?: boolean;
  faceOpacity?: number;
  faceEmissive?: number;
  shellEmissive?: number;
  ledSets?: Array<{ scene: LedScene; pointSize: number; color: string }>;
  faceDots?: { points: Vec3[]; size: number; color: string } | null;
  wireOut?: { from: Vec3; to: Vec3; diameterMm: number } | null;
  wiring?: WiringScene | null;
  weather?: WeatherScene | null;
  cuts?: CutPlaneItem[] | null;
  depthMm?: number;
  sample?: { sample: StripSample; origin: Vec3; color: string } | null;
}

/* ---------------- single-canvas stage manager ---------------- */

interface Registration {
  el: HTMLDivElement;
  spec: SceneSpec | null;
  ratio: number;
}

const registrations = new Map<number, Registration>();
let nextId = 1;
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let controls: OrbitControls | null = null;
let hemi: THREE.HemisphereLight | null = null;
let builtFor: { id: number; key: string } | null = null;
let builtGroup: THREE.Group | null = null;
let raf = 0;
let resizeObs: ResizeObserver | null = null;

function ensureStage(): boolean {
  if (renderer) return true;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return false;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 4 / 3, 1, 40000);
  camera.up.set(0, 0, 1);
  hemi = new THREE.HemisphereLight(0xffffff, 0xbfd4ea, 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.0);
  sun.position.set(220, -260, 420);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9cc2ff, 0.7);
  rim.position.set(-260, 200, 160);
  scene.add(rim);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.rotateSpeed = 0.85;
  controls.minDistance = 40;
  controls.maxDistance = 6000;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (controls && renderer && scene && camera && builtGroup) {
      controls.update();
      renderer.render(scene, camera);
    }
  };
  loop();
  return true;
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
      obj.geometry.dispose();
      const m = obj.material as THREE.Material | THREE.Material[];
      (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
    }
  });
}

function cylinderBetween(a: Vec3, b: Vec3, radius: number, color: string): THREE.Mesh {
  const va = new THREE.Vector3(a.x, a.y, a.z);
  const vb = new THREE.Vector3(b.x, b.y, b.z);
  const dir = vb.clone().sub(va);
  const len = Math.max(dir.length(), 0.001);
  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.55 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(va).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

function buildGroup(spec: SceneSpec): THREE.Group | null {
  const display = currentDisplay.value;
  if (!display || !scene) return null;
  const colors = project.value.colors;
  const group = new THREE.Group();
  const wanted = Array.isArray(spec.glyphs)
    ? display.filter((g) => (spec.glyphs as number[]).includes(g.glyphIndex))
    : display;
  const box = new THREE.Box3();
  const add = (obj: THREE.Object3D) => {
    group.add(obj);
    obj.updateMatrixWorld(true);
    box.union(new THREE.Box3().setFromObject(obj));
  };

  for (const glyph of wanted) {
    const base = meshObject(glyph.base, colors.base, 1);
    if (base) {
      base.position.set(glyph.minX, glyph.minY, 0);
      add(base);
    }
    const shell = meshObject(glyph.shell, spec.shellColor ?? colors.shell, spec.shellOpacity ?? 1, {
      emissive: spec.shellColor ?? colors.shell,
      emissiveIntensity: spec.shellEmissive ?? 0,
    });
    if (shell) {
      shell.position.set(glyph.minX, glyph.minY, 0);
      add(shell);
    }
    const faceO = spec.faceOpacity ?? 1;
    const face = meshObject(glyph.face, spec.faceColor ?? colors.face, faceO, {
      emissive: spec.faceColor ?? colors.face,
      emissiveIntensity: spec.faceEmissive ?? 0,
    });
    if (face) {
      face.position.set(glyph.minX, glyph.minY, spec.faceLifted ? 34 : 0);
      add(face);
    }
  }
  if (group.children.length === 0) return null;

  // Wall behind the sign (z = −8) + optional halo glow wash on it.
  if (spec.wall) {
    const size = new THREE.Vector3();
    box.getSize(size);
    const centre = new THREE.Vector3();
    box.getCenter(centre);
    const wallMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(spec.wall.color),
      roughness: 0.95,
    });
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(size.x * 1.7 + 80, size.y * 1.9 + 80),
      wallMat,
    );
    wall.position.set(centre.x, centre.y, -8);
    wall.userData.noFrame = true;
    group.add(wall);
    if (spec.wall.haloColor) {
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(size.x * 1.45 + 50, size.y * 1.6 + 50),
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(spec.wall.haloColor),
          transparent: true,
          opacity: spec.night ? 0.55 : 0.3,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.position.set(centre.x, centre.y, -5);
      glow.userData.noFrame = true;
      group.add(glow);
    }
  }

  for (const set of spec.ledSets ?? []) {
    if (set.scene.points.length === 0) continue;
    const arr = new Float32Array(set.scene.points.length * 3);
    set.scene.points.forEach((p, i) => {
      arr[i * 3] = p.x;
      arr[i * 3 + 1] = p.y;
      arr[i * 3 + 2] = p.z;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.PointsMaterial({
      color: new THREE.Color(set.color),
      size: set.pointSize,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.95,
    });
    group.add(new THREE.Points(geo, mat));
  }

  if (spec.faceDots && spec.faceDots.points.length > 0) {
    const arr = new Float32Array(spec.faceDots.points.length * 3);
    spec.faceDots.points.forEach((p, i) => {
      arr[i * 3] = p.x;
      arr[i * 3 + 1] = p.y;
      arr[i * 3 + 2] = p.z;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    group.add(
      new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          color: new THREE.Color(spec.faceDots.color),
          size: spec.faceDots.size,
          sizeAttenuation: true,
          transparent: true,
          opacity: 0.85,
        }),
      ),
    );
  }

  if (spec.wireOut) {
    group.add(
      cylinderBetween(spec.wireOut.from, spec.wireOut.to, Math.max(1.4, spec.wireOut.diameterMm / 2.5), '#1FA97A'),
    );
  }

  if (spec.wiring) {
    const { psu, runs } = spec.wiring;
    const psuMesh = new THREE.Mesh(
      new THREE.BoxGeometry(psu.dims[0], psu.dims[1], psu.dims[2]),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#33475B'), roughness: 0.6 }),
    );
    psuMesh.position.set(psu.centre.x, psu.centre.y, psu.centre.z);
    group.add(psuMesh);
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(psu.dims[0] * 0.7, psu.dims[1] * 0.7, 2),
      new THREE.MeshStandardMaterial({ color: new THREE.Color('#FFC53D'), roughness: 0.5 }),
    );
    cap.position.set(psu.centre.x, psu.centre.y, psu.centre.z + psu.dims[2] / 2 + 1);
    group.add(cap);
    for (const run of runs) {
      group.add(cylinderBetween(run.from, run.to, 2.2, run.isGland ? '#FF6B57' : '#E8A100'));
    }
  }

  if (spec.weather) {
    for (const d of spec.weather.drains) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(Math.max(3, d.diameterMm / 2), Math.max(3, d.diameterMm / 2), 2.4, 14),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color('#35E0C8'),
          emissive: new THREE.Color('#35E0C8'),
          emissiveIntensity: 0.35,
          roughness: 0.4,
        }),
      );
      disc.rotation.x = Math.PI / 2;
      disc.position.set(d.x, d.y, 1);
      group.add(disc);
    }
    if (spec.weather.gland) {
      const g = new THREE.Mesh(
        new THREE.CylinderGeometry(6, 6, 14, 14),
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#FF6B57'), roughness: 0.45 }),
      );
      g.rotation.x = Math.PI / 2;
      g.position.set(spec.weather.gland.pos.x, spec.weather.gland.pos.y, spec.weather.gland.pos.z);
      group.add(g);
    }
  }

  if (spec.cuts && spec.depthMm) {
    for (const cut of spec.cuts) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#FFB020'),
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      // The sheet extends well past the letter on every side — a plane
      // that stops at the outline would hide inside the solid letter,
      // and at whole-sign zoom a small lip is only a couple of pixels.
      let plane: THREE.Mesh;
      if (cut.axis === 'x') {
        plane = new THREE.Mesh(new THREE.PlaneGeometry(cut.heightMm + 60, spec.depthMm + 48), mat);
        plane.rotation.y = Math.PI / 2;
        plane.position.set(cut.atMm, cut.minY + cut.heightMm / 2, spec.depthMm / 2);
      } else {
        plane = new THREE.Mesh(new THREE.PlaneGeometry(cut.widthMm + 60, spec.depthMm + 48), mat);
        plane.rotation.x = Math.PI / 2;
        plane.position.set(cut.minX + cut.widthMm / 2, cut.atMm, spec.depthMm / 2);
      }
      group.add(plane);
    }
  }

  if (spec.sample) {
    const { sample, origin, color } = spec.sample;
    const sg = new THREE.Group();
    if (sample.isNeon) {
      const tube = cylinderBetween(
        { x: 0, y: 0, z: sample.heightMm / 2 },
        { x: sample.lengthMm, y: 0, z: sample.heightMm / 2 },
        sample.heightMm / 2,
        color,
      );
      (tube.material as THREE.MeshStandardMaterial).emissive = new THREE.Color(color);
      (tube.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.9;
      sg.add(tube);
    } else {
      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(sample.lengthMm, sample.widthMm, Math.max(1, sample.heightMm * 0.4)),
        new THREE.MeshStandardMaterial({ color: new THREE.Color('#33475B'), roughness: 0.6 }),
      );
      pcb.position.set(sample.lengthMm / 2, 0, Math.max(1, sample.heightMm * 0.4) / 2);
      sg.add(pcb);
      for (const x of sample.emitterXs) {
        const dot = sample.isModule
          ? new THREE.Mesh(
              new THREE.BoxGeometry(Math.min(22, sample.widthMm + 6), sample.widthMm + 4, sample.heightMm),
              new THREE.MeshStandardMaterial({
                color: new THREE.Color('#FFC53D'),
                emissive: new THREE.Color('#FFC53D'),
                emissiveIntensity: 0.55,
                roughness: 0.4,
              }),
            )
          : new THREE.Mesh(
              new THREE.SphereGeometry(Math.max(1.6, sample.widthMm * 0.22), 10, 8),
              new THREE.MeshStandardMaterial({
                color: new THREE.Color('#FFE9A8'),
                emissive: new THREE.Color('#FFC53D'),
                emissiveIntensity: 0.8,
                roughness: 0.35,
              }),
            );
        dot.position.set(x, 0, sample.heightMm * 0.4 + sample.heightMm * 0.4);
        sg.add(dot);
      }
      sample.cutXs.forEach((x, i) => {
        const mark = new THREE.Mesh(
          new THREE.BoxGeometry(1, sample.widthMm + 3, sample.heightMm + 2.5),
          new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF6B57') }),
        );
        mark.position.set(x, 0, sample.heightMm * 0.55);
        sg.add(mark);
        if (i === 0) {
          const flag = new THREE.Mesh(
            new THREE.OctahedronGeometry(3.2),
            new THREE.MeshBasicMaterial({ color: new THREE.Color('#FF6B57') }),
          );
          flag.position.set(x, 0, sample.heightMm + 8);
          sg.add(flag);
        }
      });
    }
    sg.position.set(origin.x, origin.y, origin.z);
    group.add(sg);
    box.union(new THREE.Box3().setFromObject(sg));
  }

  // Optional flip: rotate the whole sign 180° around the height axis
  // (through the letters' centre) so the back faces the camera.
  let root: THREE.Group = group;
  if (spec.flipBack) {
    const c = new THREE.Vector3();
    box.getCenter(c);
    const outer = new THREE.Group();
    group.rotation.y = Math.PI;
    group.position.set(2 * c.x, 0, 2 * c.z);
    outer.add(group);
    root = outer;
  }

  // Frame the whole group — including the PSU, wires and sample, which
  // can sit outside the letters' own bounds (but not the wall planes,
  // which are scenery sized FROM the letters).
  if (scene && camera && controls) {
    const frameBox = new THREE.Box3();
    root.updateMatrixWorld(true);
    for (const child of root.children) {
      if (child.userData.noFrame) continue;
      frameBox.union(new THREE.Box3().setFromObject(child));
    }
    const centre = new THREE.Vector3();
    frameBox.getCenter(centre);
    const size = new THREE.Vector3();
    frameBox.getSize(size);
    const radius = Math.max(size.x, size.y, size.z) * 0.72 + 40;
    controls.target.copy(centre);
    const dir =
      spec.view === 'back'
        ? new THREE.Vector3(-0.35, 1, 0.52)
        : spec.view === 'lowback'
          ? new THREE.Vector3(0.55, 0.9, 0.38)
          : spec.view === 'closeup'
            ? new THREE.Vector3(0.3, -1, 0.38)
            : new THREE.Vector3(0.35, -1, 0.52);
    dir.normalize();
    const dist = radius * (spec.view === 'closeup' ? 1.7 : 2.1);
    camera.position.copy(centre).addScaledVector(dir, dist);
    camera.near = Math.max(1, radius / 60);
    camera.far = radius * 40;
    camera.updateProjectionMatrix();
    controls.update();
  }
  if (hemi) hemi.intensity = spec.night ? 0.3 : 1.15;
  return root;
}

function snapshotStage(): void {
  // Dev/diagnostic hook (same precedent as __os3dViewport).
  (window as unknown as { __os3dStage?: unknown }).__os3dStage = {
    regs: [...registrations.entries()].map(([id, r]) => ({
      id,
      ratio: Math.round(r.ratio * 100) / 100,
      hasSpec: !!r.spec,
      key: r.spec?.key,
    })),
    builtFor,
    camPos: camera ? camera.position.toArray().map((v) => Math.round(v)) : null,
    camTarget: controls ? controls.target.toArray().map((v) => Math.round(v)) : null,
    canvasParent: renderer?.domElement.parentElement?.className ?? null,
    groupChildren: builtGroup
      ? builtGroup.children.map((c) => `${c.type}:${(c as THREE.Mesh).geometry?.type ?? ''}`)
      : [],
  };
}

function arbitrate(): void {
  let winner: { id: number; reg: Registration } | null = null;
  for (const [id, reg] of registrations) {
    if (reg.ratio >= 0.2 && reg.spec && (!winner || reg.ratio > winner.reg.ratio)) {
      winner = { id, reg };
    }
  }
  if (!winner) return;
  if (!ensureStage() || !renderer || !scene || !camera) return;
  const { id, reg } = winner;
  if (renderer.domElement.parentElement !== reg.el) {
    reg.el.appendChild(renderer.domElement);
    resizeObs?.disconnect();
    resizeObs = new ResizeObserver(() => {
      if (!renderer || !camera) return;
      const w = reg.el.clientWidth || 320;
      const h = reg.el.clientHeight || 240;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    resizeObs.observe(reg.el);
    builtFor = null; // force rebuild + reframe in the new home
  }
  const w2 = reg.el.clientWidth || 320;
  const h2 = reg.el.clientHeight || 240;
  renderer.setSize(w2, h2);
  camera.aspect = w2 / h2;
  camera.updateProjectionMatrix();
  if (!builtFor || builtFor.id !== id || builtFor.key !== reg.spec!.key) {
    if (builtGroup) {
      scene.remove(builtGroup);
      disposeGroup(builtGroup);
      builtGroup = null;
    }
    builtGroup = buildGroup(reg.spec!);
    if (builtGroup) scene.add(builtGroup);
    builtFor = { id, key: reg.spec!.key };
  }
  snapshotStage();
}

/* ---------------- the component ---------------- */

export function Scene3D(props: {
  spec: SceneSpec | null;
  label: string;
  legend?: string[];
  night?: boolean;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(0);
  if (idRef.current === 0) idRef.current = nextId++;

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const id = idRef.current;
    const reg: Registration = { el, spec: props.spec, ratio: 0 };
    registrations.set(id, reg);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) reg.ratio = e.intersectionRatio;
        arbitrate();
      },
      { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] },
    );
    io.observe(el);
    arbitrate();
    return () => {
      io.disconnect();
      registrations.delete(id);
      if (builtFor?.id === id) builtFor = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const reg = registrations.get(idRef.current);
    if (reg) {
      reg.spec = props.spec;
      arbitrate();
    }
  });

  // ONE stable box element for the component's whole life (the stage
  // manager registers this exact node) — the building placeholder is
  // content inside it, never a different element.
  return (
    <div class="scene-wrap">
      <div
        class={`scene-box ${props.night ? 'night' : ''} ${!props.spec ? 'scene-placeholder' : ''}`}
        ref={boxRef}
        role={props.spec ? 'img' : 'status'}
        aria-label={props.label}
      >
        {props.spec ? (
          <span class="viewport-status">Drag to spin · pinch to zoom</span>
        ) : (
          <p class="scene-building">Building your letter…</p>
        )}
      </div>
      {props.legend && props.legend.length > 0 && (
        <div class="chip-row scene-legend" aria-hidden="true">
          {props.legend.map((l) => (
            <span key={l} class="legend-chip">
              {l}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** NOTE: the lazy wrapper lives in src/ui/scene-lazy.tsx — it must NOT
 *  live here, or statically importing it would pull Three.js into the
 *  initial bundle. Step files import SceneLazy from there. */
