import { useEffect, useRef } from 'preact/hooks';
import { useSignalEffect } from '@preact/signals';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildError, currentDisplay, building, type DisplayGlyph } from '../state/derived';
import { project } from '../state/project';
import { facesLifted } from '../state/ui';
import { stageView } from '../state/preview';
import type { BuiltMesh } from '../kernel/build-solid';

/**
 * ui-viewport (TECH-PLAN §2, module 12): Three.js is strictly a renderer.
 * It draws meshes the Manifold kernel produced; it never creates geometry.
 * Touch orbit is the primary input: one finger rotates, pinch zooms,
 * two-finger drag pans (OrbitControls touch defaults), tuned for thumbs.
 */
export function Viewport3D() {
  const boxRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    signMesh: THREE.Object3D | null;
    frame: number;
  } | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 4 / 3, 1, 20000);
    camera.up.set(0, 0, 1);
    camera.position.set(0, -420, 260);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.12;
    controls.rotateSpeed = 0.85;
    controls.minDistance = 60;
    controls.maxDistance = 4000;
    // Touch: one finger rotate, two finger dolly + pan — finger-first.
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    scene.add(new THREE.HemisphereLight(0xffffff, 0xbfd4ea, 1.15));
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.2);
    sun.position.set(220, -260, 420);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9cc2ff, 0.8);
    rim.position.set(-260, 200, 160);
    scene.add(rim);

    const resize = () => {
      const w = box.clientWidth || 320;
      const h = box.clientHeight || 240;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(box);

    const state = { renderer, scene, camera, controls, signMesh: null as THREE.Object3D | null, frame: 0 };
    stateRef.current = state;
    // Dev/diagnostic hook (used by the screenshot checks to verify framing).
    (window as unknown as { __os3dViewport?: unknown }).__os3dViewport = state;
    const loop = () => {
      state.frame = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(state.frame);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      box.removeChild(renderer.domElement);
      stateRef.current = null;
    };
  }, []);

  useSignalEffect(() => {
    const display = currentDisplay.value;
    const colors = project.value.colors;
    const lifted = facesLifted.value;
    // §1.3: a build error keeps the last good sign on stage, DIMMED —
    // never blanked (a vanished sign reads as a crash).
    const dimmed = !!buildError.value;
    // Wave 8B §1.2: the depth stepper steers this stage to the side
    // (profile) preset via the shared stageView signal; the "Back to
    // the front view" chip restores three-quarter. Camera jumps —
    // this viewport has no tween support.
    const view = stageView.value;
    const state = stateRef.current;
    if (!state || !display) return;
    applyDisplay(state, display, colors, lifted, view, dimmed);
  });

  const totalVolume = (currentDisplay.value ?? []).reduce(
    (s, g) => s + g.base.volumeMm3 + g.shell.volumeMm3 + g.face.volumeMm3,
    0,
  );
  const status = building.value
    ? 'BUILDING…'
    : currentDisplay.value && currentDisplay.value.length > 0
      ? `${Math.round(totalVolume).toLocaleString()} MM³ · DRAG TO SPIN · PINCH TO ZOOM`
      : 'TYPE YOUR WORDS TO BUILD';

  return (
    <div class="viewport-box" ref={boxRef}>
      <span class="viewport-status">{status}</span>
    </div>
  );
}

export function meshObject(
  mesh: BuiltMesh,
  color: string,
  opacity = 1,
  opts: { emissive?: string; emissiveIntensity?: number } = {},
): THREE.Mesh | null {
  if (mesh.triVerts.length === 0) return null;
  const stride = mesh.numProp;
  const count = mesh.vertProperties.length / stride;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = mesh.vertProperties[i * stride]!;
    positions[i * 3 + 1] = mesh.vertProperties[i * stride + 1]!;
    positions[i * 3 + 2] = mesh.vertProperties[i * stride + 2]!;
  }
  let geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(new THREE.BufferAttribute(mesh.triVerts, 1));
  geometry = geometry.toNonIndexed();
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.5,
    metalness: 0.04,
    transparent: opacity < 1,
    opacity,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
  return new THREE.Mesh(geometry, material);
}

/**
 * Phase 4: the viewport draws the REAL channel-letter parts — base,
 * shell and face per glyph, in sign space. With the faces lifted, the
 * hollow channel the LEDs live in is right there to see.
 */
function applyDisplay(
  state: {
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    signMesh: THREE.Object3D | null;
  },
  display: DisplayGlyph[],
  colors: { shell: string; base: string; face: string },
  lifted: boolean,
  view: string = 'three-quarter',
  dimmed = false,
): void {
  if (state.signMesh) {
    state.scene.remove(state.signMesh);
    state.signMesh.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    state.signMesh = null;
  }
  const group = new THREE.Group();
  const box = new THREE.Box3();
  for (const glyph of display) {
    const dim = dimmed ? 0.35 : 1;
    const entries: Array<[BuiltMesh, string, number]> = [
      [glyph.base, colors.base, dim],
      [glyph.shell, colors.shell, dim],
      [glyph.face, colors.face, (lifted ? 0.45 : 1) * dim],
    ];
    for (const [mesh, color, opacity] of entries) {
      const obj = meshObject(mesh, color, opacity);
      if (!obj) continue;
      obj.position.set(glyph.minX, glyph.minY, 0);
      if (mesh === glyph.face && lifted) obj.position.z += 34; // the face, lifted clear
      group.add(obj);
      obj.geometry.computeBoundingBox();
      const bb = obj.geometry.boundingBox!.clone();
      bb.translate(obj.position);
      box.union(bb);
    }
  }
  if (group.children.length === 0) return;
  state.scene.add(group);
  state.signMesh = group;

  // Frame the sign: centre the controls target and pull the camera back.
  const centre = new THREE.Vector3();
  box.getCenter(centre);
  const size = new THREE.Vector3();
  box.getSize(size);
  const radius = Math.max(size.x, size.y, size.z) * 0.72 + 40;
  state.controls.target.copy(centre);
  const dir = (
    view === 'side'
      ? new THREE.Vector3(1, 0, 0.28)
      : view === 'front'
        ? new THREE.Vector3(0, -1, 0.3)
        : new THREE.Vector3(0.35, -1, 0.52)
  ).normalize();
  state.camera.position.copy(centre).addScaledVector(dir, radius * 2.1);
  state.camera.near = Math.max(1, radius / 50);
  state.camera.far = radius * 30;
  state.camera.updateProjectionMatrix();
  state.controls.update();
}
