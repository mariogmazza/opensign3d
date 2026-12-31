import { useEffect, useRef, useState } from 'preact/hooks';
import { effect } from '@preact/signals';
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { meshObject } from '../viewport/Viewport3D';
import { building, buildError, currentDisplay, currentLayout } from '../state/derived';
import { project } from '../state/project';
import { stageNight } from '../state/preview';
import { facesLifted } from '../state/ui';
import { ringsToSvgPath } from '../text-layout/layout';
import './studio-stage.css';

const views = {
  '3D view': [-0.49, 0.32, 1], Front: [0, 0, 1], Right: [1, 0, 0],
  Top: [0, 1, 0.0001], Back: [0, 0, -1],
} as const;
type View = keyof typeof views;
const paths = {
  cube: 'M12 2 3 7v10l9 5 9-5V7L12 2Zm-9 5 9 5 9-5M12 12v10',
  orbit: 'M9 3a9.2 9.2 0 0 0-6 9c0 5 4 9 9 9 2 0 4-.6 5.5-2M15 3a9.4 9.4 0 0 1 6 9c0 1-.2 2-.5 3M2 17c4 1 13-3 19-10M2 7c3 5 11 10 19 10M9 3a3 3 0 1 0 6 0 3 3 0 0 0-6 0',
  pan: 'M8 11V4a1.5 1.5 0 0 1 3 0v7m0-6V3a1.5 1.5 0 0 1 3 0v8m0-6a1.5 1.5 0 0 1 3 0v7m0-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-7 7c-3 0-5-1-7-4l-3-5a1.8 1.8 0 0 1 2.8-2L8 14v-3',
  grid: 'M3 4a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4ZM12 3v18M3 12h18',
  fit: 'M3 8V4a1 1 0 0 1 1-1h4m8 0h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m8 0h4a1 1 0 0 0 1-1v-4',
  lift: 'm2 8 10-5 10 5-10 5L2 8Zm0 5 10 5 10-5M2 17l10 5 10-5',
  plus: 'M5 12h14M12 5v14', minus: 'M5 12h14', chevron: 'm6 9 6 6 6-6',
};
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d={paths[name]} /></svg>;
}

function makeGrid() {
  // Draw in world space so floor lines remain anchored during orbit, zoom and pan.
  const material = new T.ShaderMaterial({
    uniforms: { spacing: { value: 20 }, fade: { value: 1000 } },
    depthWrite: false, transparent: true,
    vertexShader: `varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `varying vec3 world; uniform float spacing; uniform float fade;
      float grid(vec2 uv) {
        vec2 fw = max(fwidth(uv),vec2(.00001));
        vec2 dist = abs(fract(uv - .5) - .5) / fw;
        vec2 lines = (1. - smoothstep(vec2(.0),vec2(1.05),dist)) * (1. - smoothstep(vec2(.15),vec2(.5),fw));
        return max(lines.x,lines.y);
      }
      void main() {
        vec2 uv = world.xz/spacing;
        float a = max(.17*grid(uv),.27*grid(uv/5.));
        gl_FragColor = vec4(.53,.62,.73,a*(1.-smoothstep(.22,1.,length(world.xz)/fade)));
      }`,
  });
  const floor = new T.Mesh(new T.PlaneGeometry(1, 1), material);
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -3;
  return floor;
}

function createStage(host: HTMLDivElement, axis: HTMLDivElement) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', '3D sign preview');
  host.append(canvas);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, 1, 10000);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = false;
  orbit.screenSpacePanning = true;
  orbit.rotateSpeed = .72;
  orbit.zoomSpeed = .85;
  const group = new T.Group(), grid = makeGrid();
  const receiver = new T.Mesh(new T.PlaneGeometry(1,1), new T.ShadowMaterial({ opacity: .20, color: 0x263854, depthWrite: false }));
  receiver.rotation.x = -Math.PI/2;
  receiver.receiveShadow = true;
  receiver.renderOrder = -2;
  const key = new T.DirectionalLight(0xfff8ee, 1.8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.bias = -.00025;
  const rim = new T.DirectionalLight(0xa8ccff, 2.2);
  rim.position.set(2, 2, -2);
  const fill = new T.DirectionalLight(0xe4efff, .7);
  fill.position.set(-2, .3, -.6);
  const ambient = new T.HemisphereLight(0xffffff, 0xcad8eb, 1.6);
  scene.add(ambient, key, key.target, fill, rim, receiver, grid, group);
  const box = new T.Box3(), size = new T.Vector3(300, 150, 40), center = new T.Vector3();
  let direction = new T.Vector3(...views['3D view']).normalize();
  let frame = 0, lastDraw = -Infinity;
  const axes = [new T.Vector3(1,0,0), new T.Vector3(0,1,0), new T.Vector3(0,0,1)];
  const projected = new T.Vector3();
  function paint(time: number) {
    if (time - lastDraw < 1000/30 - .5) { frame = requestAnimationFrame(paint); return; }
    frame = 0;
    lastDraw = time;
    renderer.render(scene, camera);
    axes.forEach((vec, i) => {
      projected.copy(vec).transformDirection(camera.matrixWorldInverse);
      const el = axis.children[i] as HTMLElement;
      el.style.transform = 'translate(' + (projected.x * 27) + 'px,' + (-projected.y * 27) + 'px)';
      el.style.zIndex = String(Math.round(10 + projected.z * 9));
      el.style.setProperty('--axis-size', Math.hypot(projected.x, projected.y) * 27 + 'px');
      el.style.setProperty('--axis-angle', Math.atan2(projected.y, -projected.x) + 'rad');
    });
  }
  function redraw() { if (!frame) frame = requestAnimationFrame(paint); }
  orbit.addEventListener('change', redraw);
  function fit() {
    if (!host.clientWidth || !host.clientHeight) return;
    orbit.target.copy(center);
    camera.position.copy(center).add(direction);
    camera.lookAt(center);
    const rot = camera.quaternion.clone().invert();
    const tangent = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    const w = host.clientWidth, h = host.clientHeight;
    const marginX = w < 540 ? .79 : .76;
    const marginY = h < 300 ? .49 : h < 400 ? .61 : .71;
    let distance = 1;
    for (const x of [-.5,.5]) for (const y of [-.5,.5]) for (const z of [-.5,.5]) {
      const v = new T.Vector3(x*size.x,y*size.y,z*size.z).applyQuaternion(rot);
      distance = Math.max(distance, v.z + Math.max(Math.abs(v.x)/(camera.aspect*marginX),Math.abs(v.y)/marginY)/tangent);
    }
    camera.position.copy(center).addScaledVector(direction, distance);
    orbit.minDistance = distance * .08;
    orbit.maxDistance = distance * 7;
    camera.near = distance * .002;
    camera.far = distance * 25;
    camera.updateProjectionMatrix();
    orbit.update();
    redraw();
  }
  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w,h,false);
    camera.aspect = w/h;
    fit();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  function clear() {
    for (const child of group.children) {
      if (child instanceof T.Mesh) {
        child.geometry.dispose();
        child.material.dispose();
      }
    }
    group.clear();
    group.position.set(0,0,0);
  }
  let showGrid = true;
  const unsubscribe = effect(() => {
    const display = currentDisplay.value, { colors, lightingMode } = project.value;
    const lift = facesLifted.value;
    const night = stageNight.value && lightingMode !== 'none';
    ambient.intensity = night ? .14 : 1.6;
    key.intensity = night ? .19 : 1.8;
    fill.intensity = night ? .11 : .7;
    rim.intensity = night ? .5 : 2.2;
    const previous = group.children.length ? size.clone() : null;
    clear();
    if (!display?.length) { grid.visible = false; receiver.visible = false; redraw(); return; }
    receiver.visible = true;
    grid.visible = showGrid;
    for (const glyph of display) for (const role of ['shell','face','base'] as const) {
      const lit = role === 'face' ? ['front','front-sides','neon'].includes(lightingMode) :
        role === 'base' ? lightingMode === 'halo' : ['sides','front-sides'].includes(lightingMode);
      const obj = meshObject(glyph[role], colors[role], role === 'face' && lift ? .55 : 1,
        { emissive: lit ? colors[role] : undefined, emissiveIntensity: lit ? (night ? 1.25 : .18) : 0 });
      if (!obj) continue;
      obj.position.set(glyph.minX,glyph.minY,role === 'face' && lift ? 40 : 0);
      const material = obj.material as T.MeshStandardMaterial;
      material.roughness = .42;
      material.metalness = .07;
      obj.castShadow = true;
      group.add(obj);
    }
    box.setFromObject(group);
    if (box.isEmpty()) { redraw(); return; }
    box.getSize(size);
    box.getCenter(center);
    const span = Math.max(size.x,size.y,size.z);
    const ground = box.min.y - .05;
    // Centre the ground in sign coordinates. The grid shader fades from its origin.
    group.position.sub(center);
    receiver.position.set(0, ground-center.y, 0);
    grid.position.copy(receiver.position);
    center.set(0,0,0);
    receiver.scale.setScalar(span * 6);
    grid.scale.setScalar(span * 8);
    grid.material.uniforms.spacing.value = 10 * 2 ** Math.round(Math.log2(span / 280));
    grid.material.uniforms.fade.value = span * 1.9;
    key.position.set(-1.7, 3, 1.45).multiplyScalar(span);
    const sc = key.shadow.camera;
    sc.left = sc.bottom = -span; sc.right = sc.top = span;
    sc.near = .05 * span; sc.far = 6 * span;
    sc.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    if (previous?.equals(size)) redraw();
    else fit();
  });
  return {
    fit,
    view(v: View) { direction = new T.Vector3(...views[v]).normalize(); fit(); },
    pan(on: boolean) {
      orbit.mouseButtons.LEFT = on ? T.MOUSE.PAN : T.MOUSE.ROTATE;
      orbit.touches.ONE = on ? T.TOUCH.PAN : T.TOUCH.ROTATE;
      canvas.style.cursor = on ? 'move' : 'grab';
    },
    grid(on: boolean) { showGrid = on; grid.visible = on && !!group.children.length; redraw(); },
    zoom(factor: number) {
      camera.position.sub(orbit.target).multiplyScalar(factor).add(orbit.target);
      orbit.update();
      redraw();
    },
    destroy() {
      unsubscribe();
      observer.disconnect();
      cancelAnimationFrame(frame);
      orbit.dispose();
      clear();
      grid.material.dispose(); grid.geometry.dispose();
      receiver.material.dispose(); receiver.geometry.dispose();
      key.shadow.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

export function StudioStage() {
  const host = useRef<HTMLDivElement>(null), axis = useRef<HTMLDivElement>(null);
  const stage = useRef<ReturnType<typeof createStage>>();
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<View>('3D view');
  const [panning, pan] = useState(false), [grid, setGrid] = useState(true);
  const layout = currentLayout.value, hasModel = !!currentDisplay.value?.length;
  useEffect(() => {
    if (!host.current || !axis.current) return;
    try {
      const api = createStage(host.current, axis.current);
      stage.current = api;
      return () => { api.destroy(); stage.current = undefined; };
    } catch {
      setFailed(true);
    }
  }, []);
  function selectView(v: View) { setView(v); stage.current?.view(v); }
  const tools = (icon: keyof typeof paths, label: string, action: () => void, pressed?: boolean) =>
    <button type="button" title={label} aria-label={label} aria-pressed={pressed} onClick={action}><Icon name={icon} /></button>;
  return <section class={stageNight.value && project.value.lightingMode !== 'none' ? 'os-stage os-night' : 'os-stage'} aria-label="Model workspace">
    <div class="os-render" ref={host} />
    {failed && layout && layout.widthMm > 0 && <div class="os-fallback">
      <svg viewBox={'0 0 ' + layout.widthMm + ' ' + layout.heightMm} aria-label="2D sign outline">
        <path fill-rule="evenodd" fill={project.value.colors.shell} d={ringsToSvgPath(layout.rings,layout.heightMm)} />
      </svg>
      <span>2D preview · 3D is unavailable on this device</span>
    </div>}
    {!failed && <>
      <label class="os-view os-float"><Icon name="cube"/><span>{view}</span><Icon name="chevron"/>
        <select aria-label="Camera view" value={view} onChange={e => selectView(e.currentTarget.value as View)}>
          {(Object.keys(views) as View[]).map(v => <option key={v} value={v}>{v}</option>)}
        </select>
      </label>
      <div class="os-axis" aria-hidden="true" ref={axis}><span>X</span><span>Y</span><span>Z</span></div>
      <div class="os-tools os-float" role="group" aria-label="Camera controls">
        {tools('orbit','Orbit model',()=>{ pan(false); stage.current?.pan(false); },!panning)}
        {tools('pan','Pan model',()=>{ pan(true); stage.current?.pan(true); },panning)}
        <i/>
        {tools('grid','Show grid',()=>{ setGrid(!grid); stage.current?.grid(!grid); },grid)}
        {tools('lift','Lift sign faces',()=>{ facesLifted.value = !facesLifted.value; },facesLifted.value)}
        <i/>
        {tools('fit','Fit sign to view',()=>stage.current?.fit())}
      </div>
      <div class="os-zoom os-float" role="group" aria-label="Zoom">
        {tools('minus','Zoom out',()=>stage.current?.zoom(1.2))}
        {tools('plus','Zoom in',()=>stage.current?.zoom(1/1.2))}
      </div>
      <div class="os-hint">
        <svg width="15" height="18" viewBox="0 0 15 18" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">
          <rect x="2" y="1" width="11" height="16" rx="5.5"/><path d="M7.5 5v3"/>
        </svg>
        Drag to {panning ? 'pan' : 'orbit'} <span>·</span> Scroll to zoom
      </div>
    </>}
    {(buildError.value || !hasModel || building.value) && <div role="status" class={'os-build' + (hasModel ? ' os-refresh' : '')}>
      {buildError.value || (building.value ? 'Building sign…' : 'Enter your text to preview the sign')}
    </div>}
  </section>;
}
