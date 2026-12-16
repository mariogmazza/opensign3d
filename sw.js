/* OpenSign3D service worker — cache-first for the app shell and CDN
   libraries, so the studio keeps working offline after the first visit. */
const CACHE = 'opensign3d-v28-front-tools';
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './css/simple.css',
  './js/app.js',
  './js/launcher.js',
  './js/simple-shell.js',
  './js/oversize-ui.js',
  './js/cut-editor.js',
  './js/front-plan.js',
  './js/print-plan.js',
  './js/print-kit.js',
  './js/tour.js',
  './js/geometry.js',
  './js/lighting.js',
  './js/io.js',
  './js/project.js',
  './js/font-library.js',
  './fonts/catalog.json',
  './js/workplane.js',
  './js/object-data.js',
  './js/arrangement.js',
  './js/construction-plane.js',
  './js/guide-checks.js',
  './js/guide-ui.js',
  './js/text-layout.js',
  './js/templates.js',
  './js/object-editor.js',
  './js/solid-mesh.js',
  './js/solid-worker.js',
  './js/raster.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './fonts/Anton-Regular.ttf',
  './fonts/ArchivoBlack-Regular.ttf',
  './fonts/Bungee-Regular.ttf',
  './fonts/AlfaSlabOne-Regular.ttf',
  './fonts/LilitaOne-Regular.ttf',
  './fonts/LuckiestGuy-Regular.ttf',
  './fonts/PassionOne-Black.ttf',
  './fonts/Righteous-Regular.ttf',
  './fonts/Poppins-Bold.ttf',
  './fonts/licenses/poppins-OFL.txt',
  './fonts/BebasNeue-Regular.ttf',
  './fonts/licenses/bebasneue-OFL.txt',
  './fonts/Pacifico-Regular.ttf',
  './fonts/licenses/pacifico-OFL.txt',
  './fonts/Audiowide-Regular.ttf',
  './fonts/licenses/audiowide-OFL.txt',
  './fonts/AbrilFatface-Regular.ttf',
  './fonts/licenses/abrilfatface-OFL.txt',
  './fonts/BlackOpsOne-Regular.ttf',
  './fonts/licenses/blackopsone-OFL.txt',
  './fonts/Barlow-Black.ttf',
  './fonts/licenses/barlow-OFL.txt',
  './fonts/GreatVibes-Regular.ttf',
  './fonts/licenses/greatvibes-OFL.txt',
  './fonts/DMSerifDisplay-Regular.ttf',
  './fonts/licenses/dmserifdisplay-OFL.txt'
];
const CDN_ASSETS = [
  'https://unpkg.com/manifold-3d@3.5.4/manifold.js',
  'https://unpkg.com/manifold-3d@3.5.4/manifold.wasm',
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/controls/TransformControls.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/loaders/FontLoader.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/loaders/STLLoader.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/loaders/SVGLoader.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/loaders/OBJLoader.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/loaders/PLYLoader.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/exporters/STLExporter.js',
  'https://unpkg.com/three@0.160.0/examples/jsm/utils/BufferGeometryUtils.js',
  'https://unpkg.com/three@0.160.0/examples/fonts/helvetiker_bold.typeface.json',
  'https://unpkg.com/opentype.js@1.3.4/dist/opentype.min.js',
  'https://unpkg.com/jszip@3.10.1/dist/jszip.min.js'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(APP_SHELL);
    // CDN assets are best-effort: a failed precache must not block install.
    await Promise.allSettled(CDN_ASSETS.map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('opensign3d-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url=new URL(req.url);
  if(url.hostname==='raw.githubusercontent.com'&&url.pathname.startsWith('/google/fonts/')&&url.pathname.endsWith('.ttf')){
    event.respondWith((async()=>{
      const cache=await caches.open('os3d-font-cache-v1'),hit=await cache.match(req);if(hit)return hit;
      const res=await fetch(req);
      if(res.ok){try{await cache.put(req,res.clone());const keys=await cache.keys();for(const key of keys.slice(0,Math.max(0,keys.length-24)))await cache.delete(key);}catch{}}
      return res;
    })());return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res && (res.status === 200 || res.type === 'opaque')) {
        cache.put(req, res.clone());
      }
      return res;
    } catch (err) {
      // Offline and uncached: for navigations, fall back to the shell.
      if (req.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
