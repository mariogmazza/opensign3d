/* OpenSign3D service worker — release assets are precached atomically. */
const RELEASE = 'source-v33';
const LOCAL_BUILD = false;
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './css/simple.css',
  './js/app.js',
  './js/launcher.js',
  './js/deep-link.js',
  './js/pwa.js',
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
  './js/letter-dimensions.js',
  './js/letter-placement.js',
  './js/letter-placement-ui.js',
  './js/letter-menu.js',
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

const SCOPE = self.registration.scope;
const PREFIX = 'opensign3d-shell:' + SCOPE + ':';
const CACHE = PREFIX + RELEASE;
const FONTS = 'opensign3d-fonts:' + SCOPE;
const shellUrls = new Set(APP_SHELL.map(path => new URL(path, SCOPE).href));
const cdnUrls = new Set(CDN_ASSETS);

// Do not activate an update while the previous version has open clients.
// A failed precache leaves the active version and all local projects intact.
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      await cache.addAll(APP_SHELL.map(path => new Request(new URL(path, SCOPE), {cache:'reload'})));
      if (!LOCAL_BUILD) await Promise.allSettled(CDN_ASSETS.map(url => cache.add(url)));
    } catch (err) {
      await caches.delete(CACHE);
      throw err;
    }
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'os3d-release') event.ports[0]?.postMessage({type:'os3d-release',release:RELEASE,local:LOCAL_BUILD});
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'raw.githubusercontent.com' &&
      url.pathname.startsWith('/google/fonts/') && url.pathname.endsWith('.ttf')) {
    event.respondWith((async () => {
      const cache = await caches.open(FONTS);
      const hit = await cache.match(req) || await (await caches.open('os3d-font-cache-v1')).match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) {
        try {
          await cache.put(req, res.clone());
          const keys = await cache.keys();
          for (const key of keys.slice(0, Math.max(0, keys.length - 24))) await cache.delete(key);
        } catch {}
      }
      return res;
    })());
    return;
  }
  // Only serve the explicitly versioned assets, not arbitrary host paths or
  // API requests. Query strings are ignored solely for the app's entry pages.
  const navigation = req.mode === 'navigate' &&
    (url.origin + url.pathname === SCOPE || url.origin + url.pathname === new URL('index.html', SCOPE).href);
  if (!navigation && !shellUrls.has(url.href) && !cdnUrls.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(navigation ? new URL('index.html', SCOPE).href : req);
    if (hit) return hit;
    const res = await fetch(req);
    if (!LOCAL_BUILD && res.ok && cdnUrls.has(url.href)) {
      try { await cache.put(req, res.clone()); } catch {}
    }
    return res;
  })());
});
