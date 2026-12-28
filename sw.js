// Service worker — البرنامج يفتح ويشتغل كامل بدون إنترنت.
// BUILD_ID بتتحقن وقت البناء (SHA الكوميت) — كل بناء ليه كاش لوحده، والقديم بيتمسح عند التنشيط.
const BUILD = '__BUILD_ID__';
const VERSION = 'orbit-kitchen-' + BUILD;
const SHELL = VERSION + '-shell';
const RUNTIME = VERSION + '-runtime';
const ASSETS = VERSION + '-assets';
const KEEP = [SHELL, RUNTIME, ASSETS];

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
    // امسح كل كاش مش بتاع البناء الحالي
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
    // تسخين الخامات في الخلفية (مش بيأخّر أول فتح)
    const assets = await caches.open(ASSETS);
    for (const url of WARM) {
      assets.match(url).then((hit) => { if (!hit) return fetch(url).then((r) => (r && r.ok ? assets.put(url, r) : null)).catch(() => null); }).catch(() => null);
    }
  })());
});

// الصفحة تطلب من الـworker الجديد ياخد المكان فورًا
self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

const isCode = (url) => /\.(?:js|css|mjs|webmanifest)$/i.test(url.pathname) || url.pathname === '/' || url.pathname.endsWith('/index.html');

// الكود والواجهة: الشبكة الأول (عشان أي نشر جديد يبان من أول تحميل)، والكاش بديل أوفلاين
async function networkFirst(req) {
  try {
    const fresh = await fetch(req, { cache: 'no-store' });
    if (fresh && fresh.ok) {
      const shell = await caches.open(SHELL);
      shell.put(req, fresh.clone()).catch(() => null);
    }
    return fresh;
  } catch (err) {
    const shell = await caches.open(SHELL);
    const hit = (await shell.match(req, { ignoreSearch: true })) || (await shell.match('./index.html')) || (await shell.match('./'));
    return hit || Response.error();
  }
}

// الخامات التقيلة: الكاش الأول (أسرع وأوفلاين)، وهي متغيرة بالبناء فمفيش خطر نسخة قديمة
async function cacheFirst(req) {
  for (const name of [ASSETS, SHELL, RUNTIME]) {
    const cache = await caches.open(name);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
  }
  try {
    const fresh = await fetch(req);
    if (fresh && fresh.ok) {
      const assets = await caches.open(ASSETS);
      assets.put(req, fresh.clone()).catch(() => null);
    }
    return fresh;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'offline' });
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') { e.respondWith(networkFirst(req)); return; }
  if (isCode(url)) { e.respondWith(networkFirst(req)); return; }
  e.respondWith(cacheFirst(req));
});
