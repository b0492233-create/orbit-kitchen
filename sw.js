// Service worker — البرنامج يفتح ويشتغل كامل بدون إنترنت
const VERSION = 'orbit-kitchen-v1';
const SHELL = VERSION + '-shell';
const RUNTIME = VERSION + '-runtime';

// كل ملفات البرنامج نفسه (الكود والواجهة) — تتخزن أول مرة
const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/main.js',
  './js/catalog.js',
  './js/drawers.js',
  './js/geometry.js',
  './js/hardware.js',
  './js/i18n.js',
  './js/i18n-map.js',
  './js/inventory.js',
  './js/materials.js',
  './js/nesting.js',
  './js/offcuts.js',
  './js/panels.js',
  './js/plan2d.js',
  './js/quote.js',
  './js/roles.js',
  './js/storage.js',
  './js/units.js',
  './js/vectorsvg.js',
  './js/view3d.js',
  './js/workshop.js',
  './vendor/three.module.js',
  './vendor/addons/controls/OrbitControls.js',
  './vendor/addons/lights/RectAreaLightUniformsLib.js',
  './vendor/addons/loaders/RGBELoader.js',
  './vendor/addons/geometries/RoundedBoxGeometry.js',
  './assets/icon.png',
];

const WARM = [
  './assets/hdri/brown_photostudio_02.hdr',
  './assets/hdri/lebombo.hdr',
  './assets/hdri/studio_small_09.hdr',
  './assets/hdri/venice_sunset.hdr',
  './assets/textures/marble/map.jpg',
  './assets/textures/marble/normal.jpg',
  './assets/textures/marble/rough.jpg',
  './assets/textures/metal/map.jpg',
  './assets/textures/metal/normal.jpg',
  './assets/textures/metal/rough.jpg',
  './assets/textures/tiles/map.jpg',
  './assets/textures/tiles/normal.jpg',
  './assets/textures/tiles/rough.jpg',
  './assets/textures/wood_body/map.jpg',
  './assets/textures/wood_body/normal.jpg',
  './assets/textures/wood_body/rough.jpg',
  './assets/textures/wood_door/map.jpg',
  './assets/textures/wood_door/normal.jpg',
  './assets/textures/wood_door/rough.jpg',
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // كل ملف لوحده: لو واحد فشل، الباقي يكمل
    await Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
    await self.clients.claim();
    // تسخين الصور والخامات في الخلفية (مش بيأخّر أول فتح)
    const runtime = await caches.open(RUNTIME);
    for (const url of WARM) {
      runtime.match(url).then((hit) => { if (!hit) return fetch(url).then((r) => (r && r.ok ? runtime.put(url, r) : null)).catch(() => null); }).catch(() => null);
    }
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // صفحات: جرّب الشبكة الأول، ولو النت مقطوع هات النسخة المخزنة
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const cache = await caches.open(SHELL);
        cache.put('./index.html', fresh.clone()).catch(() => null);
        return fresh;
      } catch (err) {
        const cache = await caches.open(SHELL);
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }

  // باقي الملفات: الكاش الأول (أسرع وبيشتغل أوفلاين)، وبعدين الشبكة
  e.respondWith((async () => {
    const shell = await caches.open(SHELL);
    const hit = await shell.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const runtime = await caches.open(RUNTIME);
    const rHit = await runtime.match(req);
    if (rHit) return rHit;
    try {
      const fresh = await fetch(req);
      if (fresh && fresh.ok) runtime.put(req, fresh.clone()).catch(() => null);
      return fresh;
    } catch (err) {
      return new Response('', { status: 504, statusText: 'offline' });
    }
  })());
});
