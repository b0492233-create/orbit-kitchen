import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { doorLeaves, shelfPlan, hingeSideOf, handleSpec, drawerHandleSpec, HANDLE } from './panels-feat6.js';
import { hingePositions } from './hardware.js';
import { TYPES, TOP_HEIGHT, WALL_UNIT_ALT, DECOR, decorDef } from './catalog.js';
import { drawerRows } from './drawers.js';
import { getWorkshop } from './workshop.js';
import { resolveColor, isInherited } from './colors.js';
import { materials, pbrMaterials, envEquirect, subwayTileTexture } from './materials.js';

let S = null;

export function isOpen() { return !!S; }

export function open3D(container, project, geo, opts = {}) {
  close3D(container);
  if (!container || !geo || !geo.walls.length) return;

  const night = opts.lighting === 'night';
  const showFronts = opts.showFronts !== false;   // مفتاح «إظهار الواجهات»
  const LIN = Object.assign({ top: true, plinth: true, pelmet: false, cornice: false, edge: false }, project.linears || {});
  const width = container.clientWidth || 600;
  const height = container.clientHeight || 400;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e8f0f8');
  scene.fog = new THREE.Fog('#1b222a', 1800, 5200);

  const camera = new THREE.PerspectiveCamera(56, width / height, 2, 12000);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  container.appendChild(renderer.domElement);

  // لوح بحواف مدوّرة — الحواف الحادة هي اللي بتخلّي الشكل «بلوك»
  const rbox = (w, h, d, r) => {
    const rr = Math.max(0.15, Math.min(r == null ? 0.7 : r, Math.min(w, h, d) / 4));
    try { return new RoundedBoxGeometry(w, h, d, 2, rr); } catch (e) { return new THREE.BoxGeometry(w, h, d); }
  };
  // ظل تلامس ناعم تحت القطع (texture متدرّج مرسوم بـcanvas)
  let __contactTex = null;
  const contactTex = () => {
    if (__contactTex) return __contactTex;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g2 = c.getContext('2d');
    // مستطيل ناعم الحواف (blur) = ظل تلامس حقيقي تحت القطعة
    if ('filter' in g2) g2.filter = 'blur(7px)';
    g2.fillStyle = 'rgba(0,0,0,0.62)';
    g2.fillRect(16, 16, 96, 96);
    g2.filter = 'none';
    __contactTex = new THREE.CanvasTexture(c);
    return __contactTex;
  };
  const addContact = (parent, cx, cy, cz, w, d, rotY, y = 0.5) => {
    const mat = new THREE.MeshBasicMaterial({
      map: contactTex(), transparent: true, opacity: 0.75, depthWrite: false, depthTest: true,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    const side = Math.max(w, d) + 46;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(side, side), mat);
    pl.rotation.x = -Math.PI / 2;
    pl.position.set(cx, 6, cz);
    pl.renderOrder = 1;
    parent.add(pl);
    return pl;
  };

  // نتوء مجهري لخامة اللامينيت/الميلامين (كانت الوشوش البيضا بلاستيك فلات)
  let __lamBump = null;
  const laminateBump = () => {
    if (__lamBump) return __lamBump;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = '#808080'; x.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) {
      const v = 118 + Math.floor(Math.random() * 22);
      x.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.5)';
      x.fillRect(Math.random() * 128, Math.random() * 128, 1.6, 1.6);
    }
    __lamBump = new THREE.CanvasTexture(c);
    __lamBump.wrapS = __lamBump.wrapT = THREE.RepeatWrapping;
    __lamBump.repeat.set(3, 3);
    return __lamBump;
  };

  const mobile = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 760px)').matches;
  const quality = opts.quality || (project.settings && project.settings.quality) || 'realistic';
  // الموبايل بقى بياخد نفس جودة الوضع الواقعي (DPR لحد 2×) — «جودة سريعة» هي اللي بتنزّل
  const hi = quality !== 'fast';
  const M = pbrMaterials(quality);
  // معدن المقابض: معدن حقيقي بلمعة عالية وانعكاس بيئة قوي (كان بيقرا بار أبيض)
  if (M.handle) { M.handle.metalness = 1; M.handle.roughness = 0.2; M.handle.color = new THREE.Color('#c9ccd1'); M.handle.envMapIntensity = 2.2; M.handle.needsUpdate = true; }
  const isWallUnit = (u) => u && (u.type === 'wall' || u.type === 'cornerWall' || u.type === 'cornerWall45');
  // ---- خامات وألوان يختارها المستخدم (بتتحفظ مع المشروع) ----
  const FIN = (project.settings && project.settings.finish) || {};
  const DOOR_FINISH = {
    'wood-light': { map: true, color: '#f2ddbe', roughness: 0.52 },
    'wood-mid': { map: true, color: '#d3ab80', roughness: 0.46 },
    'wood-dark': { map: true, color: '#8a6444', roughness: 0.42 },
    'white': { map: false, color: '#f5f5f2', roughness: 0.34 },
    'cream': { map: false, color: '#efe6d3', roughness: 0.36 },
    'grey': { map: false, color: '#b6bbc1', roughness: 0.34 },
    'navy': { map: false, color: '#23374e', roughness: 0.3 },
    'green': { map: false, color: '#4b6350', roughness: 0.33 },
    'black': { map: false, color: '#26282b', roughness: 0.3 },
  };
  const TOP_FINISH = {
    'marble-white': { base: 'marble', color: '#f4f1ea' },
    'marble-black': { base: 'marble', color: '#3c3b3c' },
    'marble-beige': { base: 'marble', color: '#dbcfb8' },
    'granite': { base: 'granite', color: '#ffffff' },
    'wood': { base: 'wood', color: '#c9a878' },
    'quartz': { base: 'quartz', color: '#f2efe8' },
  };
  const APPLIANCE_FINISH = { steel: '#dfe4ea', black: '#2b2f36', white: '#eff0f1' };
  const APPL_TYPES = ['fridge', 'freezer', 'washer', 'dishwasher', 'ovenBuilt', 'ovenFree', 'microwave', 'hood', 'heater'];
  // أجزاء بتتفتح بالضغط: أبواب بمفصلة + أدراج بتتسحب
  const openables = [];
  const drawerSlides = [];

  if (hi) {
    try {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envRT = pmrem.fromEquirectangular(envEquirect());
      scene.environment = envRT.texture;
      scene.environmentIntensity = night ? 0.3 : 0.55;
      pmrem.dispose();
    } catch (e) { /* البيئة اختيارية */ }
  }
  // بيئة HDRI فوتوغرافية حقيقية (CC0 من Poly Haven) — هي أساس الإضاءة والانعكاسات
  const HDRI_MAP = { studio: 'assets/hdri/studio_small_09.hdr', lebombo: 'assets/hdri/lebombo.hdr', warm: 'assets/hdri/brown_photostudio_02.hdr', outdoor: 'assets/hdri/venice_sunset.hdr' };
  const hdriKey = (typeof window !== 'undefined' && window.__HDRI_OVERRIDE) || opts.hdri || (project && project.settings && project.settings.hdri) || 'studio';
  const hdriPath = HDRI_MAP[hdriKey];
  if (hi && hdriPath) {
    new RGBELoader().load(hdriPath, (tex) => {
      try {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        const pmrem2 = new THREE.PMREMGenerator(renderer);
        pmrem2.compileEquirectangularShader();
        const env = pmrem2.fromEquirectangular(tex).texture;
        scene.environment = env;
        scene.environmentIntensity = night ? 0.3 : 0.8;
        tex.dispose();
        pmrem2.dispose();
      } catch (e) { /* لو فشل التحميل نفضل على البيئة الإجرائية */ }
    });
  }
  renderer.setPixelRatio(hi ? Math.min(window.devicePixelRatio || 1, 2) : 1);

  if (night) {
    scene.background = new THREE.Color('#0b0f14');
    scene.fog = new THREE.Fog('#0b0f14', 1200, 4200);
  }
  const hemi = new THREE.HemisphereLight(night ? '#8fa8c8' : '#ffffff', night ? '#2a2118' : '#c9c3b8', night ? 0.4 : 0.55);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(night ? '#9fb6d6' : '#fff4e2', night ? 0.22 : 0.16);
  dir.position.set(420, 620, 260);
  dir.castShadow = true;
  const shadowSize = mobile ? 1024 : (hi ? 2048 : 1024);
  dir.shadow.mapSize.set(shadowSize, shadowSize);
  dir.shadow.radius = hi ? (mobile ? 2 : 4) : 1;
  dir.shadow.camera.left = -600;
  dir.shadow.camera.right = 600;
  dir.shadow.camera.top = 600;
  dir.shadow.camera.bottom = -600;
  scene.add(dir);
  const fill = new THREE.DirectionalLight('#cfe0ff', 0.34);
  fill.position.set(-320, 300, -420);
  scene.add(fill);

  const H = Number(project.room.height) || 280;
  const to3 = (p) => new THREE.Vector3(p.x, 0, -p.y);

  // الأرضية
  const shape = new THREE.Shape();
  geo.points.forEach((p, i) => (i === 0 ? shape.moveTo(p.x, p.y) : shape.lineTo(p.x, p.y)));
  shape.closePath();
  const floorGeo = new THREE.ShapeGeometry(shape);
  const floorMat = M.tiles.clone();
  if (FIN.floor) floorMat.color.set(FIN.floor);
  floorMat.side = THREE.DoubleSide;
  floorMat.roughness = Math.min(floorMat.roughness == null ? 0.5 : floorMat.roughness, 0.3);
  floorMat.metalness = 0.03;
  floorMat.envMapIntensity = 0.55;
  if (floorMat.map) {
    const ft = floorMat.map.clone();
    ft.repeat.set(1 / 120, 1 / 120); // بلاطة 120 سم (الشيت الأصلي 120 سم)
    ft.needsUpdate = true;
    floorMat.map = ft;
    if (floorMat.normalMap) { const fn = floorMat.normalMap.clone(); fn.repeat.copy(ft.repeat); fn.needsUpdate = true; floorMat.normalMap = fn; }
    if (floorMat.roughnessMap) { const fr = floorMat.roughnessMap.clone(); fr.repeat.copy(ft.repeat); fr.needsUpdate = true; floorMat.roughnessMap = fr; }
  }
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  scene.add(floor);

  const groundGeo = new THREE.PlaneGeometry(6000, 6000);
  const groundMat = new THREE.MeshStandardMaterial({ color: night ? '#1a2028' : '#d9d4cc', roughness: 1, metalness: 0 });   // أرضية الاستوديو بره الغرفة — فاتحة نهارًا
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.2;
  scene.add(ground);

  // الحيطان (شفافة شوية عشان تشوف اللي جوّه)
  const wallMat = M.paint.clone();
  if (project.settings && project.settings.wallPaint) wallMat.color.set(project.settings.wallPaint);
  wallMat.side = THREE.DoubleSide;
  const wallEdgeMat = new THREE.LineBasicMaterial({ color: '#b9b0a2', transparent: true, opacity: 0.25 });
  const wallMeshes = [];
  for (const w of geo.walls) {
    const a = to3(w.a), b = to3(w.b);
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const rotY = Math.atan2(-(b.z - a.z), b.x - a.x);
    // الحيطة بتتقطع حوالين فتحاتها (شباك/باب) عشان النور يدخل من الفتحة فعلاً
    const ops = (project.openings || [])
      .filter(o => o.wallId === w.id)
      .map(o => {
        const s0 = Math.max(0, Math.min(len, Number(o.offset) || 0));
        const s1 = Math.max(s0, Math.min(len, s0 + (Number(o.width) || 100)));
        const sill = Math.max(0, Number(o.sill) || 0);
        const top = Math.min(H, sill + (Number(o.height) || 120));
        return { s0, s1, sill, top };
      })
      .sort((p1, p2) => p1.s0 - p2.s0);
    const segs = [];
    let cursor = 0;
    for (const o of ops) {
      if (o.s0 > cursor) segs.push({ f: cursor, t: o.s0, y0: 0, y1: H });
      if (o.sill > 0) segs.push({ f: o.s0, t: o.s1, y0: 0, y1: o.sill });
      if (o.top < H) segs.push({ f: o.s0, t: o.s1, y0: o.top, y1: H });
      cursor = Math.max(cursor, o.s1);
    }
    if (cursor < len) segs.push({ f: cursor, t: len, y0: 0, y1: H });
    if (!segs.length) segs.push({ f: 0, t: len, y0: 0, y1: H });

    for (const sg of segs) {
      const sl = Math.max(1, sg.t - sg.f);
      const sh = Math.max(1, sg.y1 - sg.y0);
      const g = new THREE.BoxGeometry(sl, sh, 10);
      const wm = wallMat.clone();
      wm.transparent = true;
      wm.opacity = 0.96;
      const m = new THREE.Mesh(g, wm);
      m.castShadow = true;
      m.receiveShadow = true;
      const mx = a.x + (b.x - a.x) * ((sg.f + sg.t) / 2 / len);
      const mz = a.z + (b.z - a.z) * ((sg.f + sg.t) / 2 / len);
      const my = (sg.y0 + sg.y1) / 2;
      wallMeshes.push({ mesh: m, normal: { x: w.normal.x, y: w.normal.y }, cx: mx, cz: mz });
      m.position.set(mx, my, mz);
      m.rotation.y = rotY;
      scene.add(m);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g), wallEdgeMat);
      edges.position.copy(m.position);
      edges.rotation.copy(m.rotation);
      scene.add(edges);
    }
  }

  // السقف
  const ceilGeo = new THREE.ShapeGeometry(shape);
  const ceilMat = M.ceiling.clone();
  ceilMat.color = new THREE.Color('#f7f6f2');
  if ('emissive' in ceilMat) { ceilMat.emissive = new THREE.Color('#ffffff'); ceilMat.emissiveIntensity = 0.16; }
  ceilMat.roughness = 0.95;
  ceilMat.transparent = true;
  ceilMat.opacity = 0.05;
  const ceil = new THREE.Mesh(ceilGeo, ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  scene.add(ceil);

  // عين سبوت مدمجة في السقف (شكل ظاهر من تحت)
  const spotFixtures = new THREE.Group();
  scene.add(spotFixtures);

  // ضوء نهاري من الشباك (لو فيه شباك في المشروع)
  const win = (project.openings || []).find(o => (o.type || '').toLowerCase().indexOf('window') >= 0 || o.kind === 'window');
  if (win) {
    const wWall = geo.walls.find(x => x.id === win.wallId) || geo.walls[0];
    const midOff = (Number(win.offset) || 0) + (Number(win.width) || 100) / 2;
    // الشمس بره الحيطة (عكس اتجاه النورمال الداخلي) عشان تدخل من فتحة الشباك
    const outx = -wWall.normal.x, outy = -wWall.normal.y;
    const wcx = wWall.a.x + wWall.dir.x * midOff;
    const wcy = wWall.a.y + wWall.dir.y * midOff;
    const px = wcx + outx * 500;
    const py = wcy + outy * 500;
    const sun = new THREE.DirectionalLight('#fff6ea', hi ? 6.0 : 4.5);
    sun.position.set(px, 430, -py);
    sun.target.position.set(wcx - outx * 300, 0, -(wcy - outy * 300));
    scene.add(sun.target);
    sun.castShadow = true;
    sun.shadow.mapSize.set(hi ? 2048 : 1024, hi ? 2048 : 1024);
    sun.shadow.radius = hi ? 2 : 1;
    sun.shadow.bias = -0.0008;
    sun.shadow.camera.left = -420; sun.shadow.camera.right = 420;
    sun.shadow.camera.top = 420; sun.shadow.camera.bottom = -420;
    sun.shadow.camera.near = 10; sun.shadow.camera.far = 3000;
    scene.add(sun);
    // منظر خارجي: تدرّج سماوي ناعم ورا الشباك
    const wW = Number(win.width) || 100, wH = Number(win.height) || 120, wSill = Number(win.sill) || 100;
    const cv = document.createElement('canvas'); cv.width = 8; cv.height = 256;
    const cx2 = cv.getContext('2d');
    const gg = cx2.createLinearGradient(0, 0, 0, 256);
    gg.addColorStop(0, '#9dc4e8'); gg.addColorStop(0.55, '#cfe2f2'); gg.addColorStop(0.82, '#eef4f8'); gg.addColorStop(1, '#dfe7e2');
    cx2.fillStyle = gg; cx2.fillRect(0, 0, 8, 256);
    const skyTex = new THREE.CanvasTexture(cv); skyTex.colorSpace = THREE.SRGBColorSpace;
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, fog: false });
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(wW * 1.45, wH * 1.45), skyMat);
    sky.position.set(wcx + outx * 22, wSill + wH / 2, -(wcy + outy * 22));
    sky.lookAt(new THREE.Vector3(wcx, wSill + wH / 2, -wcy));
    scene.add(sky);
  }

  // الوحدات
  const group = new THREE.Group();
  scene.add(group);
  let lights = 0;
  for (const u of project.units) {
    const wall = geo.walls.find(w => w.id === u.wallId);
    if (!wall) continue;
    const t = TYPES[u.type] || TYPES.base;
    const w = Number(u.width) || t.widths[0];
    const d = Number(u.depth) || t.depth;
    const h = isWallUnit(u) ? t.height : (Number(u.height) || t.height);
    const yBase = (isWallUnit(u) ? WALL_UNIT_ALT : 0) + (Number(u.dy) || 0);

    const cx = wall.a.x + wall.dir.x * (u.offset + w / 2) + wall.normal.x * (d / 2);
    const cy = wall.a.y + wall.dir.y * (u.offset + w / 2) + wall.normal.y * (d / 2);
    const PLINTH = isWallUnit(u) ? 0 : 10; // ارتفاع البطانة (قاعدة الوحدة)
    const g = rbox(w, h - PLINTH, d, 0.9);
    const mat = M.wood.clone();
    if (mat.map) { mat.map = mat.map.clone(); mat.map.repeat.set(Math.max(0.8, w / 70), Math.max(0.8, h / 70)); mat.map.needsUpdate = true; }
    mat.roughness = Math.min(0.62, (mat.roughness || 0.5) + 0.06);
    mat.color = new THREE.Color(resolveColor(project, u, 'body'));   // لون الجسم من نظام الألوان (موروث أو متحدد)
    if (!isInherited(project, u, 'body')) { mat.map = null; }
    // وضع «من غير واجهات»: الجسم شفاف خفيف والأرفف بتظهر من جوه
    if (!showFronts) {
      mat.transparent = true;
      mat.opacity = 0.26;
      mat.depthWrite = false;
      mat.needsUpdate = true;
    }
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(cx, yBase + PLINTH + (h - PLINTH) / 2, -cy);
    mesh.rotation.y = Math.atan2(-wall.dir.y, wall.dir.x) * -1 + (Number(u.rot) || 0) * Math.PI / 180;
    group.add(mesh);
    // جسم الوحدة = هيكل مفتوح من قدام (جنبين + قمة + قاع + ظهر) عشان الرفوف تبان لما الباب يتفتح
    {
      const bt = 1.8;
      const body = new THREE.Group();
      body.position.copy(mesh.position);
      body.rotation.copy(mesh.rotation);
      const W2 = w, H2 = h - PLINTH, D2 = d;
      const panels = [
        [bt, H2, D2, -W2 / 2 + bt / 2, 0, 0],
        [bt, H2, D2, W2 / 2 - bt / 2, 0, 0],
        [W2 - 2 * bt, bt, D2, 0, H2 / 2 - bt / 2, 0],
        [W2 - 2 * bt, bt, D2, 0, -H2 / 2 + bt / 2, 0],
        [W2 - 2 * bt, Math.max(4, H2 - 2 * bt), bt, 0, 0, D2 / 2 - bt / 2],
      ];
      for (const [pw, ph2, pd, px, py, pz] of panels) {
        const pm = new THREE.Mesh(new THREE.BoxGeometry(pw, ph2, pd), mat);
        pm.position.set(px, py, pz);
        pm.castShadow = true; pm.receiveShadow = true;
        body.add(pm);
      }
      mesh.visible = false;   // المكعب القديم بقى مرساة للتحويلات بس
      group.add(body);
    }
    // أرجل قابلة للتعديل: 4 قطع في الأركان تحت الوحدة
    if (u.legs && !isWallUnit(u)) {
      if (!M.__leg) M.__leg = new THREE.MeshStandardMaterial({ color: '#2b2b2b', roughness: 0.55, metalness: 0.15 });
      const legH = 10;
      const inset = Math.min(6, Math.max(3, w / 6));
      const insD = Math.min(6, Math.max(3, d / 6));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.0, legH, 10), M.__leg);
        const lLocal = new THREE.Vector3(sx * (w / 2 - inset), 0, sz * (d / 2 - insD));
        lLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
        leg.position.copy(mesh.position).add(lLocal);
        leg.position.y = yBase + legH / 2;
        leg.castShadow = true;
        group.add(leg);
      }
    }
    // أرفف داخلية — بتترسم دايمًا عشان تبان لما الباب يتفتح
    {
      const shelfMat = M.wood.clone();
      shelfMat.transparent = false; shelfMat.opacity = 1;
      shelfMat.color = new THREE.Color(resolveColor(project, u, 'shelf'));
      shelfMat.roughness = 0.7; shelfMat.metalness = 0.02;
      const shelfYs = shelfPlan(u, t, project);
      for (const hy of shelfYs) {
        const sh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(6, w - 4), 1.8, Math.max(6, d - 4)), shelfMat);
        sh.castShadow = true; sh.receiveShadow = true;
        sh.position.copy(mesh.position);
        sh.position.y = yBase + PLINTH + hy;
        sh.rotation.copy(mesh.rotation);
        sh.userData.shelf = true;
        group.add(sh);
      }
    }

    // بطانة (plinth): قطعة غاطسة 5 سم للخلف، بلون غامق، تحت كل وحدة أرضية
    if (PLINTH > 0 && LIN.plinth !== false) {
      const plinthHex = resolveColor(project, u, 'plinth');
      const plinthMat = (M.__plinth && M.__plinth.userData.hex === plinthHex) ? M.__plinth
        : Object.assign(new THREE.MeshStandardMaterial({ color: plinthHex, roughness: 0.82, metalness: 0.02 }), { userData: { hex: plinthHex } });
      M.__plinth = plinthMat;
      const kick = new THREE.Mesh(rbox(w - 3, PLINTH, d - 5, 0.35), plinthMat);
      const kLocal = new THREE.Vector3(0, 0, -2.5);
      kLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
      kick.position.copy(mesh.position).add(kLocal);
      kick.position.y = yBase + PLINTH / 2;
      kick.rotation.copy(mesh.rotation);
      kick.castShadow = true; kick.receiveShadow = true;
      group.add(kick);
    }

    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(g),
      new THREE.LineBasicMaterial({ color: t.edge, transparent: true, opacity: 0.35 })
    );
    edge.position.copy(mesh.position);
    edge.rotation.copy(mesh.rotation);
    group.add(edge);

    // باب + مقبض (تفاصيل مش مكعب)
    const doorMat = M.door.clone();
    const dfin = DOOR_FINISH[FIN.door] || null;
    if (dfin) {
      doorMat.map = dfin.map ? M.door.map : null;
      doorMat.color = new THREE.Color(dfin.color);
      doorMat.roughness = dfin.roughness;
      doorMat.metalness = dfin.map ? 0.03 : 0.06;
      if ('clearcoat' in doorMat) { doorMat.clearcoat = dfin.map ? 0.25 : 0.45; doorMat.clearcoatRoughness = 0.22; }
      doorMat.needsUpdate = true;
    } else doorMat.color = new THREE.Color(resolveColor(project, u, 'door'));
    // لامينيت: نتوء ناعم + لمعة خفيفة + فرق درجة بين الجسم والباب
    if (dfin && !dfin.map) {
      const lb = laminateBump();
      doorMat.bumpMap = lb; doorMat.bumpScale = 0.3;
      doorMat.roughness = Math.max(0.34, Math.min(0.44, dfin.roughness || 0.38));
      doorMat.metalness = 0.02;
      if ('clearcoat' in doorMat) { doorMat.clearcoat = 0.3; doorMat.clearcoatRoughness = 0.14; }
      doorMat.envMapIntensity = 1.15;
      doorMat.color.offsetHSL(0, 0, 0.018); // الباب أفتح شعرة من الجسم
      mat.map = null;
      mat.color = new THREE.Color(dfin.color).multiplyScalar(0.97);
      mat.roughness = 0.58; mat.metalness = 0.02;
      mat.bumpMap = lb; mat.bumpScale = 0.4;
      mat.needsUpdate = true;
      doorMat.needsUpdate = true;
    }
    // لون الباب النهائي من نظام الألوان — بعد كل تشطيبات المادة عشان مفيش حاجة تسبقه
    doorMat.color = new THREE.Color(resolveColor(project, u, 'door'));
    // لو المستخدم اختار لون صريح للباب، نشيل تكستشر الخشب عشان اللون يبان زي ما هو مش مضروب في العرق
    if (!isInherited(project, u, 'door')) { doorMat.map = null; doorMat.bumpMap = null; }
    // الباب لازم يكون مصمت زي الوحدة بالظبط — ممنوع أي شفافية/transmission
    doorMat.transparent = false;
    doorMat.opacity = 1;
    doorMat.depthWrite = true;
    doorMat.side = THREE.FrontSide;
    doorMat.alphaTest = 0;
    if ('transmission' in doorMat) { doorMat.transmission = 0; doorMat.thickness = 0; }
    doorMat.needsUpdate = true;
    // أدراج: الوش بيتقسم على عدد الأدراج بدل باب واحد
    const drRows = drawerRows(u, t, project);
    // اتجاه الوش: الوحدة مركّبة على خط الحيط+نص العمق، فالوش بيطلع في اتجاه -z المحلي
    const F = -1;
    const dOff = F * (d / 2 + 1.1);
    const unitPivots = [];
    if (!drRows.length) {
    // ضلف الباب: كل ضلفة قطعة منفصلة بفاصل واضح (مش سطح واحد ملزوق)
    if (showFronts) {
    const faceH = Math.max(4, h - PLINTH - 6);
    const leaves3d = doorLeaves(u);
    for (const lf of (leaves3d.length ? leaves3d : [{ i: 0, x: 0.2, w: Math.max(4, w - 0.4) }])) {
      const lw = Math.max(3, lf.w - 0.25);
      const doorG = rbox(lw, faceH, 2, 0.55);
      const door = new THREE.Mesh(doorG, isWallUnit(u) && u.glass ? M.glass : doorMat);
      door.userData.door = true;
      door.castShadow = true;
      // جهة المفصلة من نفس مصدر قائمة القطع (hingeSideOf) — مش تقدير من موضع الضلفة
      const hingeLeft = hingeSideOf(u, lf, leaves3d.length || 1) === 'left';
      const pivot = new THREE.Group();
      pivot.position.copy(mesh.position);
      pivot.rotation.copy(mesh.rotation);
      pivot.position.y = yBase + PLINTH + faceH / 2;
      const hingeX = (hingeLeft ? lf.x : lf.x + lf.w) - w / 2;
      const pLocal = new THREE.Vector3(hingeX, 0, dOff);
      pLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
      pivot.position.add(pLocal);
      group.add(pivot);
      door.position.set(hingeLeft ? lw / 2 : -lw / 2, 0, 0);
      pivot.add(door);
      // اتجاه الفتح: الباب بيفتح لبرّه (ناحية الغرفة) حوالين حرف المفصلة — مش لجوه الجسم
      const item = { pivot, angle: 0, target: 0, dir: hingeLeft ? 1 : -1 };
      door.userData.openable = item;
      openables.push(item);
      unitPivots.push(pivot);
      // ——— مقبض واحد لكل ضلفة: على جهة الفتح (عكس المفصلة)، نفس الاتجاه ونفس الارتفاع على كل الأبواب ———
      {
        const hs = handleSpec(u, lf, leaves3d.length || 1, faceH);
        const hx = (lf.x + (hs.side === 'right' ? lf.w - hs.inset : hs.inset)) - w / 2;
        const hLen = hs.orientation === 'vertical' ? hs.len : Math.min(hs.len, Math.max(8, lf.w - 6));
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(hs.dia, hs.dia, hLen, 14), M.handle);
        const bLocal = new THREE.Vector3(hx, 0, dOff + F * hs.standoff);
        bLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
        bar.position.copy(mesh.position).add(bLocal);
        bar.position.y = yBase + PLINTH + hs.y;
        bar.quaternion.copy(mesh.quaternion);
        if (hs.orientation !== 'vertical') bar.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
        bar.castShadow = true;
        group.add(bar);
        // مشبكان بيربطوا البار بالوش
        for (const sgn of [-1, 1]) {
          const st = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, hs.standoff + 0.4, 8), M.handle);
          const sLocal = new THREE.Vector3(hx, 0, dOff + F * (hs.standoff / 2));
          if (hs.orientation === 'vertical') sLocal.y = sgn * (hLen / 2 - 2.4);
          else sLocal.x = sgn * (hLen / 2 - 2.4);
          sLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
          st.position.copy(mesh.position).add(sLocal);
          st.position.y = yBase + PLINTH + hs.y;
          st.quaternion.copy(mesh.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
          group.add(st);
          pivot.attach(st);
        }
        pivot.attach(bar);   // المقبض بيتحرك مع ضلفته
      }
      // مفصلة ظاهرة على حرف الباب — ثابتة على الجسم والباب بيلف حوالينها
      if (!M.__hinge) M.__hinge = new THREE.MeshStandardMaterial({ color: '#b9bec4', metalness: 0.95, roughness: 0.32, envMapIntensity: 1.1 });
      // ——— المفصلة: كبسة غاطسة في الوش الداخلي للباب + دراع على جنب الوحدة ———
      // الباب مقفول: مفيش أي جزء من المفصلة بيبان من برّه. الوش الداخلي = +z محلي (الوش الخارجي = -z).
      const hPos = hingePositions(faceH, project);
      const wsH = getWorkshop(project || {});
      const cupR = Math.max(1.2, (Number(wsH.hinge.dia) || 35) / 20);        // نصف القطر (سم) من نفس مصدر ورقة الحفر
      const cupD = Math.max(0.6, (Number(wsH.hinge.depth) || 13) / 10);      // عمق الكبسة (سم)
      const cupFromEdge = Math.max(1.5, (Number(wsH.hinge.edge) || 22.5) / 10); // من حرف الضلفة (سم)
      const doorT = 2;                                                       // سماكة الضلفة (سم)
      for (const hy of hPos) {
        // الكبسة: جوه الضلفة، غاطسة من الوش الداخلي — بتتحرك مع الباب
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(cupR, cupR, cupD, 16), M.__hinge);
        cup.rotation.x = Math.PI / 2;                                        // المحور في اتجاه عمق الضلفة
        cup.position.set(hingeLeft ? cupFromEdge : -cupFromEdge, hy - faceH / 2, doorT / 2 - cupD / 2);
        pivot.add(cup);
        // دراع المفصلة: راكب على جنب الوحدة من جوه، عند نفس ارتفاع الكبسة
        const plate = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 4.2), M.__hinge);
        const aLocal = new THREE.Vector3(hingeX + (hingeLeft ? 1.6 : -1.6), (hy - faceH / 2), dOff + 2.6);
        aLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
        plate.position.copy(mesh.position).add(aLocal);
        plate.position.y = yBase + PLINTH + hy;
        plate.rotation.copy(mesh.rotation);
        group.add(plate);
      }
    }
    // فاصل غامق عند طرف كل ضلفة عشان الفصل يبان
    if (!M.__seam) M.__seam = new THREE.MeshStandardMaterial({ color: '#2a231c', roughness: 0.85 });
    for (const lf of leaves3d.slice(1)) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.35, faceH, 0.5), M.__seam);
      const seamLocal = new THREE.Vector3((lf.x - 0.1) - w / 2, 0, dOff + F * 1.05);
      seamLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
      seam.position.copy(mesh.position).add(seamLocal);
      seam.position.y = yBase + PLINTH + faceH / 2;
      seam.rotation.copy(mesh.rotation);
      group.add(seam);
      if (unitPivots[0]) unitPivots[0].attach(seam);
    }
    }

    if (isWallUnit(u)) {
      // كورنيش أعلى الدولاب بنفس لون الباب + مقبض معدني أفقي تحت
      const corMat = doorMat.clone();
      corMat.color = new THREE.Color(resolveColor(project, u, 'cornice'));
      if (LIN.cornice) {
        const cor = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, d + 1), corMat);
        cor.position.set(cx, yBase + h + 1.2, -cy);
        cor.rotation.copy(mesh.rotation);
        cor.castShadow = true;
        group.add(cor);
      }
    }

    }
    if (showFronts) for (const r of drRows) {
      const fg = rbox(Math.max(4, w - 4), Math.max(3, r.h - 1.4), 2, 0.55);
      const front = new THREE.Mesh(fg, doorMat);
      front.castShadow = true; front.receiveShadow = true;
      const fl = new THREE.Vector3(0, 0, F * (d / 2 + 1.1));
      fl.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
      front.position.copy(mesh.position).add(fl);
      front.position.y = yBase + r.y0 + r.h / 2;
      front.rotation.copy(mesh.rotation);
      group.add(front);
      const slide = { mesh: front, base: front.position.clone(), out: 0, target: 0, depth: d, axis: new THREE.Vector3(0, 0, F).applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y) };
      front.userData.slide = slide;
      drawerSlides.push(slide);
      const dSpec = drawerHandleSpec(u, project, w - 4);
      const hbw = dSpec.orientation === 'vertical'
        ? Math.max(8, Math.min(16, r.h * 0.6))
        : Math.min(30, Math.max(10, w - 14));
      const hb = new THREE.Mesh(new THREE.CylinderGeometry(dSpec.dia, dSpec.dia, hbw, 14), M.handle);
      hb.rotation.z = dSpec.orientation === 'vertical' ? 0 : Math.PI / 2;
      const hl = new THREE.Vector3(0, 0, F * (d / 2 + 3.0));
      hl.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
      hb.position.copy(mesh.position).add(hl);
      hb.position.y = yBase + r.y1 - Math.max(2.4, Math.min(5, r.h * 0.24));
      hb.quaternion.copy(mesh.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
      hb.castShadow = true;
      group.add(hb);
      front.attach(hb);   // المقبض بيتسحب مع الدرج
      // فاصل رفيع بين الأدراج
      const sm = new THREE.Mesh(new THREE.BoxGeometry(Math.max(4, w - 4), 0.7, 0.6), M.__seam || (M.__seam = new THREE.MeshStandardMaterial({ color: '#2a231c', roughness: 0.85 })));
      sm.position.copy(front.position); sm.position.y = yBase + r.y1 - 0.35;
      sm.rotation.copy(mesh.rotation);
      group.add(sm);
      front.attach(sm);
    }

    // AO رفيع بين الوحدة والحيطة (تدرّج رمادي على ظهر الوحدة)
    if (!isWallUnit(u)) {
      const aoGeo = new THREE.PlaneGeometry(w - 2, Math.min(26, h * 0.45));
      const aoCanvas = document.createElement('canvas'); aoCanvas.width = 4; aoCanvas.height = 64;
      const ac = aoCanvas.getContext('2d');
      const ag = ac.createLinearGradient(0, 0, 0, 64);
      ag.addColorStop(0, 'rgba(0,0,0,0.55)'); ag.addColorStop(1, 'rgba(0,0,0,0)');
      ac.fillStyle = ag; ac.fillRect(0, 0, 4, 64);
      const aoTex = new THREE.CanvasTexture(aoCanvas);
      const aoMesh = new THREE.Mesh(aoGeo, new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false }));
      const backLocal = new THREE.Vector3(0, 0, -d / 2 - 0.6);
      backLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
      aoMesh.position.copy(mesh.position).add(backLocal);
      aoMesh.position.y = yBase + Math.min(26, h * 0.45) / 2;
      aoMesh.rotation.copy(mesh.rotation);
      group.add(aoMesh);
    }
    // ظل تلامس ناعم على الأرضية تحت أي وحدة واقفة
    if (!isWallUnit(u)) addContact(group, cx, 6, -cy, w + 4, d + 4, mesh.rotation.y);
    // ظل تماس تحت الوحدة (خط رفيع غامق ملتصق بالحيطة/الأرضية)
    if (!M.__aoMat) M.__aoMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
    if (u.type === 'wall') {
      const aoG = new THREE.PlaneGeometry(w, Math.min(14, h * 0.3));
      const ao = new THREE.Mesh(aoG, M.__aoMat);
      const aoLocal = new THREE.Vector3(0, 0, -d / 2 + 0.6);
      aoLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
      ao.position.copy(mesh.position).add(aoLocal);
      ao.position.y = yBase + h / 2 + Math.min(14, h * 0.3) / 2 + 0.4;
      ao.rotation.copy(mesh.rotation);
      group.add(ao);
    } else {

    }
    // إضاءة تحت الوحدة العلوية: ضوء خفيف من غير أي جسم ظاهر (كان بيبان كلوح رمادي)
    if (u.type === 'wall' && hi && lights < 4) {
      lights++;
      const pl = new THREE.PointLight('#ffe6bd', 0.18, 150, 2);
      pl.position.set(mesh.position.x, yBase - 3, mesh.position.z);
      scene.add(pl);
    }

    // سطح العمل فوق الوحدات الأرضية
    if (u.type === 'base' || u.type === 'cornerBase' || u.type === 'corner45' || u.type === 'cornerCarousel') {
      const tg = rbox(w + 1, TOP_HEIGHT, d + 3, 0.45);
      const TOP_MATS = { marble: M.marble, quartz: M.quartz, granite: M.granite, wood: M.wood, steel: M.steel };
      const tfin = TOP_FINISH[FIN.top] || null;
      const topKey = tfin ? tfin.base : ((project.settings && project.settings.topMaterial) || 'marble');
      const topMat = TOP_MATS[topKey] || M.marble;
      const tm = topMat.clone();
      tm.map = topMat.map ? topMat.map.clone() : null;
      if (tm.map) { tm.map.repeat.set(Math.max(1.5, w / 90), Math.max(1, (d + 3) / 90)); tm.map.needsUpdate = true; }
      // لون المشروع زي ما هو بالظبط — العروق بتتقوّى بالتكرار والتباين مش بتخفيف اللون
      tm.color = new THREE.Color(resolveColor(project, u, 'top'));   // لون سطح العمل من نظام الألوان
      tm.roughnessMap = null; tm.metalnessMap = null;
      tm.roughness = (topKey === 'marble' || topKey === 'quartz' || topKey === 'granite') ? 0.3 : Math.min(0.6, Math.max(0.28, Number(topMat.roughness) || 0.5));
      if (topKey === 'marble' || topKey === 'quartz') { if ('clearcoat' in tm) { tm.clearcoat = 0.22; tm.clearcoatRoughness = 0.18; } }
      tm.metalness = Number(topMat.metalness) || 0;
      tm.envMapIntensity = topKey === 'steel' ? 1 : 0.75;
      tm.clearcoat = topKey === 'quartz' ? 0.5 : 0;
      if ('specularIntensity' in tm) tm.specularIntensity = 0.3;
      const top = new THREE.Mesh(tg, tm);
      top.name = 'worktop';
      const prof = (project.settings && project.settings.edgeProfile) || 'straight';
      const edgeColor = prof === 'polish' ? '#565046' : '#4a443a';
      const edgeMat = new THREE.MeshStandardMaterial({ color: edgeColor, roughness: prof === 'polish' ? 0.12 : 0.5, metalness: prof === 'polish' ? 0.15 : 0 });
      const feLocal = new THREE.Vector3(0, 0, (d + 3) / 2 - 0.1);
      feLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), mesh.rotation.y);
      let fe;
      if (prof === 'radius') {
        // حافة نصف قطر: أسطوانة أفقية على الحرف الأمامي
        fe = new THREE.Mesh(new THREE.CylinderGeometry(TOP_HEIGHT / 2, TOP_HEIGHT / 2, w + 1, 16), edgeMat);
        fe.rotation.z = Math.PI / 2;
        fe.position.set(cx + feLocal.x, (Number(u.height) || t.height) + TOP_HEIGHT / 2, -cy + feLocal.z);
        fe.rotation.y = mesh.rotation.y;
        const q1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, mesh.rotation.y, Math.PI / 2, 'YXZ'));
        fe.quaternion.copy(q1);
      } else {
        fe = new THREE.Mesh(new THREE.BoxGeometry(w + 1, TOP_HEIGHT, 0.5), edgeMat);
        fe.position.set(cx + feLocal.x, (Number(u.height) || t.height) + TOP_HEIGHT / 2, -cy + feLocal.z);
        fe.rotation.copy(top.rotation);
      }
      group.add(fe);
      top.position.set(cx, (Number(u.height) || t.height) + TOP_HEIGHT / 2, -cy);
      top.rotation.copy(mesh.rotation);
      group.add(top);
    }
  }

  // ظهر سيراميك بين الرخامة والوحدات العلوية — ورا كل وحدة أرضية فقط
  for (const u of (project.units || [])) {
    if (u.type !== 'base') continue;
    const w = geo.walls.find(x => x.id === u.wallId);
    if (!w) continue;
    const len = Number(u.width) || 60;
    const g = new THREE.PlaneGeometry(len, 58);
    const bsMat = M.tiles.clone();
    const sub = subwayTileTexture().clone();
    sub.repeat.set(Math.max(1, len / 90), 1);
    sub.needsUpdate = true;
    bsMat.map = sub;
    bsMat.roughnessMap = null;
    bsMat.color = new THREE.Color('#d8d0c2');
    bsMat.roughness = 0.25;
    bsMat.side = THREE.DoubleSide;
    const cx = w.a.x + w.dir.x * (u.offset + len / 2) + w.normal.x * 6.5;
    const cy = w.a.y + w.dir.y * (u.offset + len / 2) + w.normal.y * 6.5;
    const plane = new THREE.Mesh(g, bsMat);
    plane.position.set(cx, 90 + 23, -cy);
    plane.rotation.y = Math.atan2(-w.dir.y, w.dir.x) * -1;
    plane.receiveShadow = true;
    scene.add(plane);
  }

  // ديكور وأجهزة
  for (const d of (project.decor || [])) {
    const def = decorDef(d);
    if (!def) continue;
    const wall = geo.walls.find(w => w.id === d.wallId);
    if (!wall) continue;
    const cx = wall.a.x + wall.dir.x * (d.offset + def.w / 2) + wall.normal.x * (def.d / 2);
    const cy = wall.a.y + wall.dir.y * (d.offset + def.w / 2) + wall.normal.y * (def.d / 2);
    const g = APPL_TYPES.indexOf(d.type) >= 0 ? rbox(def.w, def.h, def.d, 1.2) : new THREE.BoxGeometry(def.w, def.h, def.d);
    let dmat;
    if (d.type === 'sink') dmat = M.steel;
    else if (d.type === 'hob') dmat = new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.94, metalness: 0.04 });
    else if (d.type === 'hood') dmat = new THREE.MeshStandardMaterial({ color: '#b8bcc0', metalness: 0.95, roughness: 0.28 });
    else if (d.type === 'fridge' || d.type === 'washer' || d.type === 'dishwasher' || d.type === 'freezer') dmat = new THREE.MeshPhysicalMaterial({ color: def.color || '#f4f6f8', metalness: 0.04, roughness: 0.34, clearcoat: 0.45, clearcoatRoughness: 0.12, envMapIntensity: 1.1 });
    else if (d.type === 'heater') dmat = new THREE.MeshStandardMaterial({ color: '#eef0f2', metalness: 0.2, roughness: 0.45 });
    else if (d.type === 'ovenBuilt' || d.type === 'ovenFree' || d.type === 'microwave') dmat = new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: 0.65, roughness: 0.3 });
    else dmat = new THREE.MeshStandardMaterial({ color: (project.parts && project.parts.appliance) || def.color, roughness: 0.5, metalness: 0.1 });
    if (FIN.appliance && APPL_TYPES.indexOf(d.type) >= 0) {
      const ac = APPLIANCE_FINISH[FIN.appliance] || APPLIANCE_FINISH.steel;
      dmat = new THREE.MeshStandardMaterial({
        color: ac, roughness: FIN.appliance === 'steel' ? 0.3 : 0.42,
        metalness: FIN.appliance === 'steel' ? 0.88 : 0.32,
        envMapIntensity: FIN.appliance === 'steel' ? 1.1 : 0.6,
      });
    }
    const m = new THREE.Mesh(g, dmat);
    const counterY = 85 + TOP_HEIGHT;
    let dy = (def.y || 0) + def.h / 2;
    if (d.type === 'sink') dy = counterY - def.h / 2 - 0.6;
    else if (d.type === 'hob') dy = counterY - def.h / 2 + 0.4;
    else if (d.type === 'hood') dy = 150 + def.h / 2;
    else if (d.type === 'fridge') dy = def.h / 2;
    dy += Number(d.dy) || 0;
    m.position.set(cx, dy, -cy);
    m.rotation.y = Math.atan2(wall.dir.y, wall.dir.x);
    scene.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: '#6f675c', transparent: true, opacity: 0.28 }));
    e.position.copy(m.position);
    e.rotation.copy(m.rotation);
    scene.add(e);

    // تفاصيل وجه الجهاز: أبواب، فواصل، مقابض، لوحة تحكم
    addContact(scene, m.position.x, 0, m.position.z, def.w, def.d, 0, 6); // ظل تلامس تحت الأجهزة
    const DET = { fridge: 1, freezer: 1, washer: 1, dishwasher: 1, ovenBuilt: 1, ovenFree: 1, microwave: 1 };
    if (DET[d.type]) {
      m.castShadow = true;
      m.receiveShadow = true;
      const gp = new THREE.Group();
      gp.position.copy(m.position);
      gp.rotation.copy(m.rotation);
      scene.add(gp);
      // اتجاه +z المحلي في إحداثيات المسقط، عشان نعرف الوش اللي جوّه الأوضة
      const lz = { x: Math.sin(m.rotation.y), y: -Math.cos(m.rotation.y) };
      const sgn = (wall.normal.x * lz.x + wall.normal.y * lz.y) >= 0 ? 1 : -1;
      const fz = sgn * (def.d / 2 + 0.4);
      const seamMat = new THREE.MeshStandardMaterial({ color: '#8d949c', metalness: 0.55, roughness: 0.45 });
      const darkMat = new THREE.MeshStandardMaterial({ color: '#23262b', metalness: 0.45, roughness: 0.5 });
      const glassMat = new THREE.MeshStandardMaterial({ color: '#1b1e24', metalness: 0.72, roughness: 0.12 });
      const addD = (geo, mat, x, y, z) => { const q = new THREE.Mesh(geo, mat); q.position.set(x, y, z); q.castShadow = true; gp.add(q); return q; };
      const seamH = (y) => addD(new THREE.BoxGeometry(def.w * 0.985, 0.8, 0.5), seamMat, 0, y, fz);
      const barH = (x, y, w) => addD(new THREE.BoxGeometry(w, 2.6, 2.6), M.handle, x, y, fz + sgn * 2.4);
      const barV = (x, y, h) => addD(new THREE.BoxGeometry(2.6, h, 2.6), M.handle, x, y, fz + sgn * 2.4);
      const half = def.h / 2;
      if (d.type === 'fridge') {
        const sy = half * 0.22;
        seamH(sy);
        barV(-(def.w / 2 - 8), sy + half * 0.30, Math.min(34, half * 0.55));
        barV(def.w / 2 - 8, sy - half * 0.30, Math.min(34, half * 0.55));
        // بابين منفصلين بفاصل 3 مم — شكل التلاجة الحقيقية
        const doorMat = new THREE.MeshPhysicalMaterial({ color: '#f2f4f6', metalness: 0.05, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.1, envMapIntensity: 1.1 });
        const dTop = new THREE.Mesh(rbox(def.w - 1.6, half - sy - 1.5, 3.2, 0.8), doorMat);
        dTop.position.set(0, sy + (half - sy) / 2, fz);
        dTop.castShadow = true; gp.add(dTop);
        const dBot = new THREE.Mesh(rbox(def.w - 1.6, half + sy - 1.5, 3.2, 0.8), doorMat);
        dBot.position.set(0, (sy - half) / 2, fz);
        dBot.castShadow = true; gp.add(dBot);
      } else if (d.type === 'freezer') {
        seamH(half - 7);
        barH(0, half - 14, def.w * 0.42);
      } else if (d.type === 'washer') {
        addD(new THREE.BoxGeometry(def.w * 0.94, 9, 0.8), darkMat, 0, half - 8, fz);
        const rr = Math.min(def.w, def.h) * 0.29;
        const ring = addD(new THREE.TorusGeometry(rr, 1.6, 8, 28), seamMat, 0, -def.h * 0.06, fz + sgn * 0.5);
        ring.rotation.y = sgn > 0 ? 0 : Math.PI;
        const dglass = addD(new THREE.CylinderGeometry(rr - 1.4, rr - 1.4, 1.2, 28), glassMat, 0, -def.h * 0.06, fz);
        dglass.rotation.x = Math.PI / 2;
        addD(new THREE.BoxGeometry(3, 3, 2.4), seamMat, def.w * 0.36, half - 8, fz + sgn * 2.2);
      } else if (d.type === 'dishwasher') {
        addD(new THREE.BoxGeometry(def.w * 0.94, 9, 0.8), darkMat, 0, half - 8, fz);
        barH(0, half - 20, def.w * 0.56);
      } else if (d.type === 'ovenBuilt' || d.type === 'ovenFree') {
        addD(new THREE.BoxGeometry(def.w * 0.82, def.h * 0.5, 0.9), glassMat, 0, -def.h * 0.06, fz);
        barH(0, def.h * 0.36, def.w * 0.86);
        addD(new THREE.BoxGeometry(def.w * 0.9, 6, 0.8), darkMat, 0, half - 5, fz);
      } else if (d.type === 'microwave') {
        addD(new THREE.BoxGeometry(def.w * 0.62, def.h * 0.62, 0.9), glassMat, -def.w * 0.12, 0, fz);
        barV(def.w * 0.36, 0, def.h * 0.6);
      }
    }

    if (d.type === 'hood') {
      // فلتر شبكة تحت جسم الشفاط
      const fMat = new THREE.MeshStandardMaterial({ color: '#9aa1a8', metalness: 0.9, roughness: 0.42 });
      const filt = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.82, 0.8, def.d * 0.66), fMat);
      filt.position.set(m.position.x, m.position.y - def.h / 2 - 0.6, m.position.z);
      filt.rotation.y = m.rotation.y;
      scene.add(filt);
      for (let i = 0; i < 7; i += 1) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.82, 0.35, 0.7), fMat);
        bar.position.set(m.position.x, filt.position.y - 0.5, m.position.z + (i - 3) * (def.d * 0.66 / 8));
        bar.rotation.y = m.rotation.y;
        scene.add(bar);
      }
      const chH = Math.max(10, H - (150 + def.h));
      const ch = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.5, chH, def.d * 0.5), new THREE.MeshStandardMaterial({ color: '#b8bcc0', metalness: 0.95, roughness: 0.28 }));
      ch.position.set(cx, 150 + def.h + chH / 2, -cy);
      ch.rotation.y = m.rotation.y;
      ch.castShadow = true;
      scene.add(ch);
    }

    if (d.type === 'sink') {
      // حوض غاطس + حنفية
      // فتحة غاطسة: قاع غامق + حافة ستانلس رفيعة على سطح البلاطة
      const openW = def.w * 0.74, openD = def.d * 0.58;
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(openW, openD), new THREE.MeshStandardMaterial({ color: '#2c2d30', metalness: 0.6, roughness: 0.45 }));
      hole.rotation.x = -Math.PI / 2;
      hole.rotation.z = m.rotation.y;
      hole.position.set(m.position.x, counterY + 0.12, m.position.z);
      scene.add(hole);
      const rimMat = M.handle;
      const rimT = 1.6, rimH = 0.9;
      const rimSpecs = [[openW + rimT * 2, rimT, 0, openD / 2 + rimT / 2], [openW + rimT * 2, rimT, 0, -openD / 2 - rimT / 2], [rimT, openD + rimT * 2, openW / 2 + rimT / 2, 0], [rimT, openD + rimT * 2, -openW / 2 - rimT / 2, 0]];
      for (const [rw, rd, ox, oz] of rimSpecs) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(rw, rimH, rd), rimMat);
        const oLocal = new THREE.Vector3(ox, 0, oz);
        oLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), m.rotation.y);
        bar.position.set(m.position.x + oLocal.x, counterY + 0.5, m.position.z + oLocal.z);
        bar.rotation.y = m.rotation.y;
        scene.add(bar);
      }
      const faucet = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 22, 12), M.handle);
      const fLocal = new THREE.Vector3(0, 0, -def.d * 0.42);
      fLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), m.rotation.y);
      faucet.position.set(m.position.x + fLocal.x, m.position.y + def.h + 11, m.position.z + fLocal.z);
      scene.add(faucet);
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 16, 12), M.handle);
      spout.rotation.z = Math.PI / 2.4;
      spout.position.set(faucet.position.x, faucet.position.y + 9, faucet.position.z);
      scene.add(spout);
      // فتحة الصنبور + مقبض الحنفية
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.2, 3.5, 12), M.handle);
      tip.position.set(spout.position.x - 5.6, spout.position.y + 6.2, spout.position.z);
      scene.add(tip);
      const lever = new THREE.Mesh(new THREE.BoxGeometry(9, 1.6, 1.6), M.handle);
      lever.position.set(faucet.position.x + 3.6, faucet.position.y - 6, faucet.position.z);
      lever.castShadow = true;
      scene.add(lever);
      // بلاعة الحوض
      const drain = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.6, 18), new THREE.MeshStandardMaterial({ color: '#7d848b', metalness: 0.95, roughness: 0.25 }));
      drain.position.set(m.position.x, counterY + 0.5, m.position.z);
      scene.add(drain);
      const drainHole = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.7, 14), new THREE.MeshStandardMaterial({ color: '#14161a', metalness: 0.2, roughness: 0.7 }));
      drainHole.position.set(drain.position.x, counterY + 0.55, drain.position.z);
      scene.add(drainHole);
    }
    if (d.type === 'radiator') {
      m.visible = false; e.visible = false;
      // مشعاع: زعانف + شبكة علوية + صمام
      const finMat = new THREE.MeshStandardMaterial({ color: '#f2f1ee', roughness: 0.42, metalness: 0.15 });
      const finCount = Math.max(8, Math.round(def.w / 6));
      const finW = def.w / finCount * 0.72;
      const gap = def.w / finCount;
      const bodyH = def.h * 0.86;
      for (let i = 0; i < finCount; i++) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(finW, bodyH, def.d * 0.72), finMat);
        const off = -def.w / 2 + gap * (i + 0.5);
        const oLocal = new THREE.Vector3(off, 0, 0);
        oLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), m.rotation.y);
        fin.position.set(m.position.x + oLocal.x, m.position.y, m.position.z + oLocal.z);
        fin.rotation.y = m.rotation.y;
        fin.castShadow = true;
        scene.add(fin);
      }
      const grille = new THREE.Mesh(new THREE.BoxGeometry(def.w, 2.2, def.d * 0.9), finMat);
      grille.position.set(m.position.x, m.position.y + def.h * 0.5 - 1.2, m.position.z);
      grille.rotation.y = m.rotation.y;
      scene.add(grille);
      const valveMat = new THREE.MeshStandardMaterial({ color: '#b8bcc0', metalness: 0.9, roughness: 0.3 });
      const valve = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 10, 12), valveMat);
      const vLocal = new THREE.Vector3(def.w / 2 + 4, 0, def.d * 0.25);
      vLocal.applyAxisAngle(new THREE.Vector3(0, 1, 0), m.rotation.y);
      valve.position.set(m.position.x + vLocal.x, m.position.y + 8, m.position.z + vLocal.z);
      scene.add(valve);
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 1.6, 16), valveMat);
      knob.position.set(valve.position.x, valve.position.y + 6, valve.position.z);
      scene.add(knob);
    }

    if (d.type === 'hob') {
      // 4 شعلات
      for (let i = 0; i < 4; i++) {
        const r = 6 + (i % 2) * 2;
        if (!M.__iron) M.__iron = new THREE.MeshStandardMaterial({ color: '#26262a', metalness: 0.75, roughness: 0.5 });
        if (!M.__ironDark) M.__ironDark = new THREE.MeshStandardMaterial({ color: '#15151a', metalness: 0.5, roughness: 0.6 });
        const burner = new THREE.Mesh(new THREE.TorusGeometry(r, 1.1, 8, 24), M.__iron);
        burner.rotation.x = Math.PI / 2;
        const bx = (i % 2 ? 1 : -1) * def.w * 0.22;
        const bz = (i < 2 ? 1 : -1) * def.d * 0.18;
        burner.position.set(m.position.x + bx, counterY + 0.9, m.position.z + bz);
        scene.add(burner);
        // شبكة حديد زهر فوق الشعلة
        for (let gi = 0; gi < 2; gi++) {
          const gbar = new THREE.Mesh(new THREE.BoxGeometry(r * 2.1, 0.5, 0.9), M.__iron);
          gbar.position.set(burner.position.x, counterY + 2.2, burner.position.z);
          gbar.rotation.y = m.rotation.y + gi * Math.PI / 2;
          gbar.castShadow = true;
          scene.add(gbar);
        }

      }
    }
  }


  const bb = new THREE.Box3();
  bb.expandByObject(floor);
  bb.expandByObject(group);
  const center = bb.isEmpty() ? new THREE.Vector3(0, 80, 0) : bb.getCenter(new THREE.Vector3());
  const size = bb.isEmpty() ? new THREE.Vector3(320, 280, 260) : bb.getSize(new THREE.Vector3());

  // كاميرا جوّه الغرفة على ارتفاع نظر 160 سم، مع زوايا جاهزة
  const units = project.units || [];
  const wallScore = {};
  units.forEach(u => { wallScore[u.wallId] = (wallScore[u.wallId] || 0) + (Number(u.width) || 60); });
  let mainWall = geo.walls[0];
  let best = -1;
  geo.walls.forEach(w => { const sc = wallScore[w.id] || 0; if (sc > best) { best = sc; mainWall = w; } });
  const midOff = (() => {
    const us = units.filter(u => u.wallId === mainWall.id).sort((a, b) => a.offset - b.offset);
    if (!us.length) return mainWall.len / 2;
    return (us[0].offset + (us[us.length - 1].offset + (Number(us[us.length - 1].width) || 60))) / 2;
  })();
  const focusX = mainWall.a.x + mainWall.dir.x * midOff;
  const focusY = mainWall.a.y + mainWall.dir.y * midOff;
  const roomSpan = Math.max(size.x, size.z, 200);
  // نقطة داخل الغرفة (متوسط الرؤوس) — نستخدمها كاتجاه للكاميرا
  const pts = geo.points || [];
  const minXp = Math.min(...pts.map(q => q.x)), maxXp = Math.max(...pts.map(q => q.x));
  const minYp = Math.min(...pts.map(q => q.y)), maxYp = Math.max(...pts.map(q => q.y));
  const centroid = pts.reduce((a, q) => ({ x: a.x + q.x / pts.length, y: a.y + q.y / pts.length }), { x: 0, y: 0 });
  const inPoly = (px, py) => {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x, yi = pts[i].y, xj = pts[j].x, yj = pts[j].y;
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-6) + xi)) inside = !inside;
    }
    return inside;
  };
  const view = opts.view || 'corner';
  const toCenter = new THREE.Vector2(mainWall.normal.x, mainWall.normal.y);
  if (toCenter.length() < 0.1) toCenter.set(centroid.x - focusX, centroid.y - focusY);
  toCenter.normalize();
  // ---------- كاميرا: جوّه الغرفة على 160 سم، وإلا دولهاوس ----------
  const planUnits = (project.units || []).map(u => {
    const w = geo.walls.find(x => x.id === u.wallId);
    if (!w) return null;
    return { a: w.a, dir: w.dir, n: w.normal, off: Number(u.offset) || 0, W: Number(u.width) || 60, D: Number(u.depth) || 60 };
  }).filter(Boolean);

  const insideUnit = (px, py) => planUnits.some(u => {
    const dx = px - u.a.x, dy = py - u.a.y;
    const t = dx * u.dir.x + dy * u.dir.y;
    const n = dx * u.n.x + dy * u.n.y;
    return t > -14 && t < u.W + 14 && n > -14 && n < u.D + 14;
  });
  const wallGap = (px, py) => {
    let m = Infinity;
    for (const w of geo.walls) {
      const vx = w.b.x - w.a.x, vy = w.b.y - w.a.y;
      const L2 = vx * vx + vy * vy || 1;
      let t = ((px - w.a.x) * vx + (py - w.a.y) * vy) / L2;
      t = Math.max(0, Math.min(1, t));
      m = Math.min(m, Math.hypot(px - (w.a.x + vx * t), py - (w.a.y + vy * t)));
    }
    return m;
  };
  const spotOk = (px, py) => inPoly(px, py) && wallGap(px, py) >= 80 && !insideUnit(px, py);

  const ub = new THREE.Box3();
  group.children.forEach(o => { if (o.isMesh) ub.expandByObject(o); });
  const uCenter = ub.isEmpty() ? new THREE.Vector3(focusX, 100, -focusY) : ub.getCenter(new THREE.Vector3());
  const kc = { x: uCenter.x, y: -uCenter.z };

  // كاميرا على بعد ~3 م من صف الرخامة، في الفراغ، ومش جوّه أي وحدة
  const perp = { x: mainWall.normal.x, y: mainWall.normal.y };
  const pl = Math.hypot(perp.x, perp.y) || 1;
  perp.x /= pl; perp.y /= pl;
  if (!inPoly(focusX + perp.x * 120, focusY + perp.y * 120)) { perp.x *= -1; perp.y *= -1; }
  let camPt = null;
  for (let d = 330; d >= 150; d -= 25) {
    const px = focusX + perp.x * d, py = focusY + perp.y * d;
    if (inPoly(px, py) && !insideUnit(px, py) && wallGap(px, py) >= 25) { camPt = { x: px, y: py, d }; break; }
  }
  const cands = [];
  const scored = camPt ? [camPt] : [];
  const dbg = { perp, camPt };
  const interior = opts.mode !== 'dollhouse' && scored.length > 0;

  let camPos, look, dist;
  if (interior) {
    const pick = scored[0];
    dist = pick.d;
    camPos = new THREE.Vector3(pick.x, 160, -pick.y);
    const farOff = mainWall.len * 0.18;
    look = new THREE.Vector3(
      kc.x + mainWall.dir.x * 40,
      156,
      -(kc.y + mainWall.dir.y * farOff * 0.6)
    );
    // 78° زاوية أفقية (زاوية عدسة معمارية) — مش رأسية
    const aspect = Math.max(0.6, (camera.aspect || 1.6));
    // عدسة معمارية 58° رأسية (كانت 75° → تشوه في الأطراف)
    const oldFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan((80 * Math.PI / 180) / 2) / aspect));
    camera.fov = 58;
    camera.near = 5;
    camera.far = 6000;
  } else {
    // دولهاوس (احتياطي أو اختياري)
    const center2 = bb.isEmpty() ? new THREE.Vector3(0, 80, 0) : bb.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.z, size.y * 1.4, 220);
    const fovRad = (42 * Math.PI) / 180;
    dist = (maxDim / 2) / Math.tan(fovRad / 2) * 1.72;
    const az = Math.PI * 0.2, el = Math.PI * 0.105;
    const dirv = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    camPos = center2.clone().add(dirv.multiplyScalar(dist));
    look = new THREE.Vector3(center2.x, 95, center2.z);
    camera.fov = 42;
    camera.near = Math.max(2, dist / 400);
    camera.far = dist * 14;
  }
  camera.position.copy(camPos);
  camera.updateProjectionMatrix();
  camera.lookAt(look);
  // رجوع لنفس زاوية الكاميرا اللي كانت قبل إعادة البناء (مفيش قفزة عند تغيير لون أو اختيار وحدة)
  if (opts.camera && opts.camera.pos && opts.camera.target) {
    try {
      camera.position.fromArray(opts.camera.pos);
      look = new THREE.Vector3().fromArray(opts.camera.target);
      camera.lookAt(look);
      camPos = camera.position.clone();
      dist = camera.position.distanceTo(look);
    } catch (e) { /* تجاهل */ }
  }
  // السقف مصمت في المنظور الداخلي + سبوتات مدمجة
  if (interior) {
    ceilMat.opacity = 1;
    ceilMat.transparent = false;
    ceilMat.needsUpdate = true;
    try {
      RectAreaLightUniformsLib.init();
      const area = new THREE.RectAreaLight('#fff6ea', hi ? 0.08 : 0.08, Math.max(120, size.x * 0.6), Math.max(120, size.z * 0.6));
      area.position.set(center.x, H - 6, center.z);
      area.lookAt(center.x, 0, center.z);
      scene.add(area);
    } catch (e) { /* لو الإضافة مش متاحة */ }
    const spotCount = hi ? 3 : 2;
    for (let i = 0; i < spotCount; i++) {
      const sp = new THREE.SpotLight('#fff3e2', hi ? 7.5 : 6, Math.max(600, H * 2.6), Math.PI * 0.42, 0.6, 1.1);
      const t = (i + 1) / (spotCount + 1);
      sp.position.set(center.x + (t - 0.5) * size.x * 0.5, H - 8, center.z + (t - 0.5) * size.z * 0.5);
      sp.target.position.set(sp.position.x, 0, sp.position.z);
      scene.add(sp.target);
      if (hi && i < 2) { sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.001; }
      scene.add(sp);
    }
    // أقراص السبوت الظاهرة في السقف
    const discMat = new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.35, metalness: 0.1, emissive: new THREE.Color('#ffe9c4'), emissiveIntensity: 0.55 });
    const ringMat = new THREE.MeshStandardMaterial({ color: '#cfc7b8', roughness: 0.5, metalness: 0.35 });
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 115;
      const fx = focusX + mainWall.dir.x * off + perp.x * 100;
      const fy = focusY + mainWall.dir.y * off + perp.y * 100;
      const px = fx, pz = -fy;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 9.5, 1.2, 28), ringMat);
      ring.position.set(px, H - 0.8, pz);
      spotFixtures.add(ring);
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 7.4, 0.8, 28), discMat);
      disc.position.set(px, H - 1.5, pz);
      spotFixtures.add(disc);
    }
  }

  // دولهاوس: الحيطة اللي بين الكاميرا والمطبخ تبقى شفافة
  for (const wm of (interior ? [] : wallMeshes)) {
    const toCam = { x: camPos.x - wm.cx, z: camPos.z - wm.cz };
    const L = Math.hypot(toCam.x, toCam.z) || 1;
    const dot = (wm.normal.x * toCam.x + wm.normal.y * (-toCam.z)) / L;
    if (dot < 0) {
      wm.mesh.material.opacity = 0.1;
      wm.mesh.material.depthWrite = false;
    }
  }
  if (typeof window !== 'undefined') window.__ok3d = { doors: () => { const out = []; scene.traverse((o) => { if (o.userData && o.userData.door && o.material) out.push({ c: '#' + o.material.color.getHexString(), map: !!o.material.map }); }); return out; }, dbg, interior: !!interior, cam: camPos.toArray().map(Math.round), target: look.toArray().map(Math.round), dist: Math.round(dist), pts: (geo.points || []).map(q => [Math.round(q.x), Math.round(q.y)]), centroid: [Math.round(centroid.x), Math.round(centroid.y)] };

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(look);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  // حدود الزاوية: مفيش قلب فوق السقف ولا نزول تحت الأرض
  controls.minPolarAngle = THREE.MathUtils.degToRad(8);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(84);
  // حدود المسافة مربوطة بحجم الغرفة — لا اختراق للحيطان ولا تصغير المطبخ لنقطة
  const roomBox = new THREE.Box3().setFromObject(floor);
  const roomSize = roomBox.isEmpty() ? new THREE.Vector3(600, 270, 600) : roomBox.getSize(new THREE.Vector3());
  const roomDiag = Math.max(200, roomSize.length());
  controls.minDistance = Math.max(70, roomDiag * 0.22);
  controls.maxDistance = Math.max(520, roomDiag * 2.4);
  controls.rotateSpeed = 1.0;
  controls.zoomSpeed = 0.9;
  controls.panSpeed = 0.8;
  controls.screenSpacePanning = false;
  controls.enablePan = true;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  // بنثبّت نقطة الدوران جوه الغرفة بس — الكاميرا نفسها من غير شدّ عشان السحب ميقاومش الإيد
  const clampTarget = () => {
    if (roomBox.isEmpty()) return;
    const m = 10;
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, roomBox.min.x + m, roomBox.max.x - m);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, roomBox.min.z + m, roomBox.max.z - m);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, 30, H - 15);
  };
  controls.addEventListener('change', clampTarget);
  clampTarget();
  controls.update();
  const homePos = camera.position.clone();
  const homeTarget = controls.target.clone();
  const resetView = () => {
    camera.position.copy(homePos);
    controls.target.copy(homeTarget);
    camera.updateProjectionMatrix();
    controls.update();
  };
  const getCamera = () => ({ pos: camera.position.toArray(), target: controls.target.toArray() });

  // الضغط على باب يفتحه، وعلى درج يسحبه
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pick = (ev) => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
    ray.setFromCamera(ndc, camera);
    const targets = [];
    for (const o of openables) targets.push(o.pivot.children[0]);
    for (const d of drawerSlides) targets.push(d.mesh);
    const hits = ray.intersectObjects(targets, false);
    if (!hits.length) return false;
    const obj = hits[0].object;
    if (obj.userData.openable) {
      const it = obj.userData.openable;
      it.target = it.target ? 0 : (Math.PI * DOOR_MAX_DEG) / 180;
      return true;
    }
    if (obj.userData.slide) {
      const sl = obj.userData.slide;
      sl.target = sl.target ? 0 : Math.max(18, Math.min(45, (Number(sl.depth) || 60) * 0.55));
      return true;
    }
    return false;
  };
  renderer.domElement.addEventListener('click', (ev) => { if (!pick(ev)) return; });
  renderer.domElement.style.cursor = 'pointer';
  const DOOR_MAX_DEG = 105;                       // حد فتح الباب (درجات) — أقل من 110
  const setDoors = (open, snap) => {
    const ang = open ? (Math.PI * DOOR_MAX_DEG) / 180 : 0;
    for (const o of openables) {
      o.target = ang;
      if (snap) { o.angle = ang; if (o.pivot.userData.baseY == null) o.pivot.userData.baseY = o.pivot.rotation.y; o.pivot.rotation.y = o.pivot.userData.baseY + o.angle * o.dir; }
    }
    for (const d of drawerSlides) {
      d.target = open ? 30 : 0;
      if (snap) { d.out = d.target; d.mesh.position.copy(d.base).addScaledVector(d.axis, d.out); }
    }
  };
  window.__okDoors = {
    setAngle: (deg) => {                        // للاختبار: زاوية فتح محددة لكل الأبواب
      const a = Math.max(0, Math.min(DOOR_MAX_DEG, Number(deg) || 0)) * Math.PI / 180;
      for (const o of openables) {
        if (o.pivot.userData.baseY == null) o.pivot.userData.baseY = o.pivot.rotation.y;
        o.target = a; o.angle = a;
        o.pivot.rotation.y = o.pivot.userData.baseY + a * o.dir;
      }
    },
    maxDeg: DOOR_MAX_DEG,
    openAll: (snap) => setDoors(true, snap),
    closeAll: (snap) => setDoors(false, snap),
    count: () => ({ doors: openables.length, drawers: drawerSlides.length }),
  };

  // جودة تلقائية: بتنزل لو الإطار بقى تقيل وبترجع تطلع لو الجهاز اتنفّس، بدل ما يفضل واقع طول الجلسة
  let slowFrames = 0, fastFrames = 0, lastT = performance.now(), qStep = 0;
  const applyQuality = () => {
    if (qStep === 0) { renderer.setPixelRatio(hi ? Math.min(window.devicePixelRatio || 1, 2) : 1); renderer.shadowMap.enabled = true; }
    else if (qStep === 1) renderer.setPixelRatio(1);
    else if (qStep === 2) { renderer.shadowMap.enabled = false; renderer.shadowMap.needsUpdate = true; }
    else renderer.setPixelRatio(0.75);
  };
  const adaptQuality = () => {
    const now = performance.now();
    const dt = now - lastT; lastT = now;
    if (dt > 55 && dt < 900) { slowFrames++; fastFrames = 0; } else if (dt < 26) { fastFrames++; slowFrames = 0; }
    if (slowFrames > 45 && qStep < 3) { slowFrames = 0; fastFrames = 0; qStep++; applyQuality(); }
    else if (fastFrames > 150 && qStep > 0) { fastFrames = 0; slowFrames = 0; qStep--; applyQuality(); }
  };
  const tick = () => {
    if (renderer.xr.isPresenting) { renderer.render(scene, camera); return; }
    adaptQuality();
    let moving = false;
    for (const o of openables) {
      if (o.pivot.userData.baseY == null) o.pivot.userData.baseY = o.pivot.rotation.y;
      if (Math.abs(o.target - o.angle) > 0.002) { o.angle += (o.target - o.angle) * 0.18; moving = true; }
      o.pivot.rotation.y = o.pivot.userData.baseY + o.angle * o.dir;
    }
    for (const d of drawerSlides) {
      if (Math.abs(d.target - d.out) > 0.2) { d.out += (d.target - d.out) * 0.18; moving = true; }
      d.mesh.position.copy(d.base).addScaledVector(d.axis, d.out);
    }
    controls.update();
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(tick);
  const raf = 0;

  const onResize = () => {
    const w2 = container.clientWidth, h2 = container.clientHeight;
    if (!w2 || !h2) return;
    camera.aspect = w2 / h2;
    camera.updateProjectionMatrix();
    renderer.setSize(w2, h2);
  };
  window.addEventListener('resize', onResize);

  S = { scene, camera, renderer, controls, raf, container, onResize, resetView, getCamera };
  if (typeof window !== 'undefined') window.__ok3dCam = getCamera;

  // لقطة عالية الجودة من المنظور الحالي — بتركات (tiles) عشان الصفحة متتجمّدش
  S.snapshot = async (scale = 1, samples = 1) => {
    const k = Math.max(1, Math.min(4, Number(scale) || 1));
    const ow = width, oh = height;
    if (!ow || !oh) return null;
    const W = Math.round(ow * k), Hh = Math.round(oh * k);
    if (W * Hh > 80e6) return null;
    const prevShadow = renderer.shadowMap.type;
    const prevRatio = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const out = document.createElement('canvas');
    out.width = W; out.height = Hh;
    const ctx = out.getContext('2d');
    ctx.fillStyle = (scene.background && scene.background.isColor) ? '#' + scene.background.getHexString() : '#e8f0f8';
    ctx.fillRect(0, 0, W, Hh);
    // الكانفاس الداخلي يفضل بحجم الشاشة — بنرسم كل تركة لوحدها ونركّبها في الصورة
    renderer.setPixelRatio(1);
    renderer.setSize(ow, oh, false);
    camera.aspect = W / Hh;
    camera.updateProjectionMatrix();
    const cols = k, rows = k;
    const tw = W / cols, th = Hh / rows;
    const yieldFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
    for (let ry = 0; ry < rows; ry++) {
      for (let rx = 0; rx < cols; rx++) {
        const tx = Math.round(rx * tw), ty = Math.round(ry * th);
        const cw = Math.round((rx + 1) * tw) - tx, ch = Math.round((ry + 1) * th) - ty;
        camera.setViewOffset(W, Hh, tx, ty, cw, ch);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        ctx.drawImage(renderer.domElement, 0, 0, renderer.domElement.width, renderer.domElement.height, tx, ty, cw, ch);
        try { window.dispatchEvent(new CustomEvent('ok-snapshot-progress', { detail: { done: ry * cols + rx + 1, total: cols * rows } })); } catch (e) {}
        await yieldFrame();
      }
    }
    camera.clearViewOffset();
    camera.updateProjectionMatrix();
    const data = out.toDataURL('image/png');
    renderer.setSize(ow, oh);
    renderer.setPixelRatio(hi ? Math.min(window.devicePixelRatio || 1, 2) : prevRatio);
    renderer.setSize(ow, oh);
    renderer.shadowMap.type = prevShadow;
    camera.aspect = ow / oh;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    return data;
  };

  if (typeof window !== 'undefined') { window.__okS = S; window.__okShot = S.snapshot; window.__okScene = scene; window.__okRay = THREE.Raycaster; }

  // نسخة مشهد منضّفة للـpath tracer: Meshes بس، uv كامل، مواد Standard/Physical
  const buildRenderScene = (src) => {
    const out = new THREE.Scene();
    out.background = (src.background && src.background.isColor) ? src.background.clone() : new THREE.Color('#e8f0f8');
    const conv = (m) => {
      if (!m) return new THREE.MeshStandardMaterial({ color: 0xcccccc });
      if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return m;
      return new THREE.MeshStandardMaterial({
        color: m.color ? m.color.clone() : new THREE.Color(0xcccccc),
        map: m.map || null, roughness: 0.6, metalness: 0,
        transparent: !!m.transparent, opacity: m.opacity == null ? 1 : m.opacity,
        side: m.side == null ? THREE.FrontSide : m.side,
      });
    };
    src.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSprite || o.isLine || o.isPoints) return;
      if (o.visible === false) return;
      // أي لوح أفقي فوق 240 سم = سقف/غطاء → يتشال، وهنحط سقف جديد
      o.updateWorldMatrix(true, false);
      const wy = o.matrixWorld.elements[13] || 0;
      const g0 = o.geometry;
      if (wy > 240 && g0 && g0.boundingBox) { return; }
      if (wy > 240) return;
      const g = o.geometry;
      if (!g || !g.attributes || !g.attributes.position) return;
      const geo = g.clone();
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (!geo.attributes.uv) {
        geo.computeBoundingBox();
        const bb = geo.boundingBox, pos = geo.attributes.position;
        const sx = Math.max(1e-3, bb.max.x - bb.min.x), sy = Math.max(1e-3, bb.max.y - bb.min.y);
        const uv = new Float32Array(pos.count * 2);
        for (let i = 0; i < pos.count; i++) {
          uv[i * 2] = (pos.getX(i) - bb.min.x) / sx;
          uv[i * 2 + 1] = (pos.getY(i) - bb.min.y) / sy;
        }
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      }
      o.updateWorldMatrix(true, false);
      const isCeil = (o.matrixWorld.elements[13] || 0) > (H - 12);
      const m = new THREE.Mesh(geo, isCeil ? new THREE.MeshStandardMaterial({ color: '#f7f7f4', roughness: 0.92, metalness: 0 }) : conv(o.material));
      m.matrixAutoUpdate = false;
      m.matrix.copy(o.matrixWorld);
      out.add(m);
    });
    src.traverse(o => {
      if (o.isDirectionalLight) {
        const l = new THREE.DirectionalLight(o.color, o.intensity);
        l.position.copy(o.position);
        out.add(l);
      } else if (o.isPointLight) {
        const l = new THREE.PointLight(o.color, o.intensity, 0, 1);
        l.position.copy(o.position);
        out.add(l);
      }
    });
    // سقف جديد أبيض بمقاس الغرفة
    try {
      const bx = new THREE.Box3().setFromObject(src);
      const sx = Math.max(60, bx.max.x - bx.min.x), sz = Math.max(60, bx.max.z - bx.min.z);
      const ceil2 = new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), new THREE.MeshStandardMaterial({ color: '#f2f0ec', roughness: 0.9, metalness: 0, side: THREE.DoubleSide }));
      ceil2.rotation.x = Math.PI / 2;
      ceil2.position.set((bx.max.x + bx.min.x) / 2, H, (bx.max.z + bx.min.z) / 2);
      out.add(ceil2);
      // سبوتات السقف كإضاءة حقيقية
      const n = 3;
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / (n + 1);
        const sp = new THREE.SpotLight('#fff3e2', 1.6, Math.max(500, H * 2.4), Math.PI * 0.36, 0.6, 1.2);
        sp.position.set(bx.min.x + sx * t, H - 6, (bx.max.z + bx.min.z) / 2 + (i - 1) * sz * 0.18);
        sp.target.position.set(sp.position.x, 0, sp.position.z);
        out.add(sp); out.add(sp.target);
      }
    } catch (e) { /* ignore */ }
    out.add(new THREE.HemisphereLight('#ffffff', '#d8d3c9', 0.5));
    return out;
  };

  // path tracing حقيقي لوضع «صورة العميل» (تحميل lazy، مش محمّل مع البرنامج)
  S.pathTrace = async (w = 1280, h = 960, samples = 64) => {
    const mod = await import('/vendor/pathtracer/index.module.js');
    const r2 = new THREE.WebGLRenderer({ preserveDrawingBuffer: true, antialias: false });
    r2.setSize(w, h, false);
    r2.toneMapping = THREE.ACESFilmicToneMapping;
    r2.toneMappingExposure = renderer.toneMappingExposure;
    const pt = new mod.WebGLPathTracer(r2);
    const cam2 = camera.clone();
    cam2.aspect = w / h; cam2.updateProjectionMatrix();
    const rs = buildRenderScene(scene);
    pt.setScene(rs, cam2);
    const t0 = performance.now();
    for (let i = 0; i < samples; i++) pt.renderSample();
    r2.getContext().finish();
    const ms = Math.round(performance.now() - t0);
    const data = r2.domElement.toDataURL('image/png');
    r2.dispose();
    return { data, ms, samples, meshes: rs.children.length };
  };

  // بانوراما 360 حقيقية: 6 أوجه CubeCamera ثم إعادة إسقاط لتكوين equirectangular 2:1
  S.panorama = () => {
    const size = 512;
    const rt = new THREE.WebGLCubeRenderTarget(size, {
      generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    const cubeCam = new THREE.CubeCamera(1, 30000, rt);
    cubeCam.position.set(center.x, 150, center.z);
    const prevExposure = renderer.toneMappingExposure;
    renderer.toneMappingExposure = Math.min(2.4, prevExposure * 1.7); // البانوراما أوضح شوية من المعاينة
    cubeCam.update(renderer, scene);
    renderer.toneMappingExposure = prevExposure;

    const buf = new Uint8Array(size * size * 4);
    const faces = [];
    for (let f = 0; f < 6; f++) {
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, buf, f);
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      const c2 = cv.getContext('2d');
      const img = c2.createImageData(size, size);
      // readPixels يبدأ من أسفل، فنقلب الصفوف لترتيب من أعلى
      for (let y = 0; y < size; y++) {
        const src = (size - 1 - y) * size * 4;
        img.data.set(buf.subarray(src, src + size * 4), y * size * 4);
      }
      c2.putImageData(img, 0, 0);
      faces.push(img.data);
    }

    const W = 2048, H = 1024;
    const out = new ImageData(W, H);
    for (let y = 0; y < H; y++) {
      const lat = Math.PI / 2 - ((y + 0.5) / H) * Math.PI;
      const cl = Math.cos(lat), sl = Math.sin(lat);
      for (let x = 0; x < W; x++) {
        const lon = ((x + 0.5) / W) * Math.PI * 2 - Math.PI;
        const dx = cl * Math.sin(lon), dy = sl, dz = cl * Math.cos(lon);
        const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
        let f, sc, tc, ma;
        if (ax >= ay && ax >= az) {
          if (dx > 0) { f = 0; sc = -dz; tc = -dy; ma = dx; } else { f = 1; sc = dz; tc = -dy; ma = -dx; }
        } else if (ay >= ax && ay >= az) {
          if (dy > 0) { f = 2; sc = dx; tc = dz; ma = dy; } else { f = 3; sc = dx; tc = -dz; ma = -dy; }
        } else {
          if (dz > 0) { f = 4; sc = dx; tc = -dy; ma = dz; } else { f = 5; sc = -dx; tc = -dy; ma = -dz; }
        }
        const u = 0.5 * (sc / ma + 1), v = 0.5 * (tc / ma + 1);
        const px = Math.min(size - 1, Math.max(0, Math.floor(u * size)));
        const py = Math.min(size - 1, Math.max(0, Math.floor((1 - v) * size)));
        const si = (py * size + px) * 4, di = (y * W + x) * 4;
        const src = faces[f];
        out.data[di] = src[si];
        out.data[di + 1] = src[si + 1];
        out.data[di + 2] = src[si + 2];
        out.data[di + 3] = 255;
      }
    }
    const cv2 = document.createElement('canvas');
    cv2.width = W; cv2.height = H;
    cv2.getContext('2d').putImageData(out, 0, 0);
    rt.dispose();
    return cv2.toDataURL('image/png');
  };

  // الواقع الافتراضي: WebXR immersive-vr لو المتصفح والجهاز بيدعموه
  S.vrStatus = async () => {
    if (!navigator.xr) return { supported: false, reason: 'no-xr-api' };
    try {
      const ok = await navigator.xr.isSessionSupported('immersive-vr');
      return { supported: !!ok, reason: ok ? '' : 'no-immersive-vr-device' };
    } catch (e) {
      return { supported: false, reason: 'error:' + (e && e.message ? e.message : 'unknown') };
    }
  };

  S.startVR = async () => {
    const st = await S.vrStatus();
    if (!st.supported) return st;
    const session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor'],
    });
    renderer.xr.setReferenceSpaceType('local-floor');
    await renderer.xr.setSession(session);
    session.addEventListener('end', () => {
      try { renderer.setAnimationLoop(tick); } catch (e) { /* ignore */ }
    });
    return { supported: true, started: true };
  };
}

export function close3D(container) {
  if (!S) return;
  const { renderer, raf, container: c, onResize, scene } = S;
  try { renderer.setAnimationLoop(null); } catch (e) { /* ignore */ }
  if (raf) cancelAnimationFrame(raf);
  window.removeEventListener('resize', onResize);
  scene.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
      else o.material.dispose();
    }
  });
  renderer.dispose();
  if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
  if (container && container !== c) container.innerHTML = '';
  S = null;
}


export async function snapshot3D(scale = 1) {
  return S && S.snapshot ? await S.snapshot(scale, 1) : null;
}

export function resetView3D() {
  if (S && S.resetView) S.resetView();
}

export function cameraState3D() {
  return S && S.getCamera ? S.getCamera() : null;
}


export function panorama3D() {
  return S && S.panorama ? S.panorama() : null;
}

export async function vrStatus3D() {
  return S && S.vrStatus ? S.vrStatus() : { supported: false, reason: 'no-scene' };
}

export async function startVR3D() {
  return S && S.startVR ? S.startVR() : { supported: false, reason: 'no-scene' };
}
