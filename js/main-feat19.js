window.__errs = [];
// طباعة A4 دائمًا + ألوان إجبارية
(function ensurePrintCss() {
  if (document.getElementById('okPrintCss')) return;
  const st = document.createElement('style');
  st.id = 'okPrintCss';
  st.textContent = '@page{size:A4 portrait;margin:0}@media print{*{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;color-adjust:exact !important}}';
  document.head.appendChild(st);
})();
window.addEventListener('error', (e) => window.__errs.push(String(e.message || e)));
window.addEventListener('unhandledrejection', (e) => window.__errs.push('rejection ' + String(e.reason)));

import { buildRoom, money, fmtM, fmtArea, wallPoint } from './geometry.js';
import { DEFAULT_PARTS, PARTS, PART_ORDER, PALETTE, resolveColor, isInherited, colorName, isHex, partLabel } from './colors.js';
import { TYPES, TYPE_ORDER, CORNER_ORDER, DEFAULT_PRICES, LINEARS, DECOR, EDGE_PROFILES, typeLabel, setCatalogLang, registerCustomDecor, powerSockets, decorDef, isFloorItem, freeSlots, decorOverlaps } from './catalog.js';
import { computeQuote } from './quote.js';
import { toDisplay, toCm, fmtLen, fmtArea as fmtAreaU } from './units.js';
import { drawerCount, drawerRows, drawerBand, equalHeights, DRAWER_MAX } from './drawers.js';
import { unitPanels, projectPanels, panelsSummary, edgeText, edgeBandTotals, panelList, MATERIALS, FINISHES, TH, shelfPlan, doorCountFor, doorLeaves, hingeSideOf } from './panels-feat6.js';
import { nestGroups, packBest, SHEETS } from './nesting.js';
import { listOffcuts, addOffcut, removeOffcut, clearOffcuts, leftoversFromSheets, consumeOffcuts } from './offcuts.js';
import { getWorkshop, resetWorkshop, SHEET_SIZES, ASSEMBLY, sheetOf } from './workshop.js';
import { readStock, saveStock, addPanel, addAcc, removePanel, removeAcc, setLabour, demoStock, costOf, applyConsumption, ACC, accLabel } from './inventory.js';
import { currentRole, setRole, can, docAllowed, roleLabel, ROLES, hasPin, setPin, checkPin } from './roles.js';
import { projectHardware, unitHardware, hingePositions, unitDrilling, DRILL } from './hardware-feat6.js';
import { setLang, observeDom, currentLanguage } from './i18n.js';
import * as store from './storage.js';
import { planSVG, elevationSVG , legendHTML } from './vectorsvg-feat6.js';
import { PlanView } from './plan2d-feat6.js';
import { open3D, close3D, isOpen, snapshot3D, panorama3D, vrStatus3D, startVR3D, resetView3D, cameraState3D } from './view3d-feat10.js';

const $ = (s) => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const nowISO = () => new Date().toISOString();

const state = {
  project: null,
  geo: null,
  selection: null,
  mode: 'plan',
  wallId: null,
  history: [],
  multi: new Set(),
  lastPush: 0,
  dirty: false,
};

const plan = new PlanView($('#canvas2d'), {
  onSelect: (sel) => select(sel),
  onUnitMove: (id, patch) => moveUnit(id, patch, true),
  onDecorMove: (id, patch) => moveDecor(id, patch, true),
  onDragEnd: () => endDrag(),
  onToggleUnit: (id) => toggleMulti(id),
  canEdit: () => can('design'),
  onBlocked: () => toast('الدور الحالي مش مسموح له بالتعديل'),
  onLasso: (ids) => { state.multi = new Set(ids); plan.setMulti(state.multi); refreshEditor(); refreshStatus(); },
  onDimension: (a, b) => {
    pushHistory();
    state.project.dims.push({ id: uid(), a, b });
    state.dirty = true;
    commit();
  },
});

/* ---------------- مشاريع ---------------- */
function blankProject(name = 'مشروع جديد') {
  const w = [['حيطة 1', 320], ['حيطة 2', 260], ['حيطة 3', 320], ['حيطة 4', 260]];
  return {
    id: uid(), name, createdAt: nowISO(), updatedAt: nowISO(), app: 'OrbitKitchen', version: 1,
    room: {
      walls: w.map(([n, len]) => ({ id: uid(), name: n, len })),
      angles: [90, 90, 90, 90],
      height: 280,
      floorType: 'سيراميك',
      ceilingType: 'جبسوم بورد',
    },
    units: [],
    catalog: [],
    dims: [],
    wallColor: '#3b4653',
    openings: [],
    decor: [],
    extras: [],
    prices: { ...DEFAULT_PRICES },
    includeTop: true,
    linears: { top: true, plinth: true, pelmet: false, cornice: false, edge: false },
    info: { client: '', company: '', phone: '', address: '', notes: '' },
    settings: { currency: 'ج.م', units: 'cm', lang: 'ar', lighting: 'day' },
  };
}

function presetPoints(kind) {
  if (kind === 'l') {
    return [[0, 0], [320, 0], [320, 260], [180, 260], [180, 140], [0, 140]];
  }
  if (kind === 'u') {
    return [[0, 0], [360, 0], [360, 280], [260, 280], [260, 120], [100, 120], [100, 280], [0, 280]];
  }
  return [[0, 0], [360, 0], [360, 220], [0, 220]];
}

function wallsFromPoints(pts) {
  const n = pts.length;
  const walls = [], angles = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[(i + 1) % n], c = pts[(i + 2) % n];
    walls.push({ id: uid(), name: `حيطة ${i + 1}`, len: Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])) });
    const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let turn = ((h2 - h1) * 180) / Math.PI;
    while (turn <= -180) turn += 360;
    while (turn > 180) turn -= 360;
    angles.push(Math.round(180 - turn));
  }
  return { walls, angles };
}

function applyShape(kind) {
  if (!state.project) return;
  pushHistory();
  if (kind === 'free') { toast('الوضع الحر: عدّل الأطوال والزوايا من القايمة'); refreshRoom(); return; }
  const { walls, angles } = wallsFromPoints(presetPoints(kind));
  const oldWallIds = new Set(state.project.room.walls.map(w => w.id));
  state.project.room.walls = walls;
  state.project.room.angles = angles;
  state.project.units = state.project.units.filter(u => false);
  state.wallId = walls[0].id;
  state.selection = null;
  void oldWallIds;
  commit({ fit: true });
  toast('تم تطبيق القالب — الوحدات اتشالت');
}

function normalize(p) {
  const q = JSON.parse(JSON.stringify(p || {}));
  q.id = q.id || uid();
  q.name = q.name || 'مشروع جديد';
  q.createdAt = q.createdAt || nowISO();
  q.updatedAt = q.updatedAt || q.createdAt;
  q.room = q.room || {};
  q.room.walls = (q.room.walls || []).map((w, i) => ({
    id: w.id || uid(), name: w.name || `حيطة ${i + 1}`, len: Number(w.len) || 100,
  }));
  if (!q.room.walls.length) {
    const b = blankProject();
    q.room.walls = b.room.walls;
    q.room.angles = b.room.angles;
  }
  q.room.angles = (q.room.angles || []).slice(0, q.room.walls.length);
  while (q.room.angles.length < q.room.walls.length) q.room.angles.push(90);
  q.room.angles = q.room.angles.map(a => Number(a) || 90);
  q.room.height = Number(q.room.height) || 280;
  // لو نوع الوحدة غير معروف (ملف مستورد بإصدار تاني) بنحولها لأرضي بدل ما تختفي
  q.units = (q.units || []).map(u => (TYPES[u.type] ? u : Object.assign({}, u, { type: 'base', _coerced: true }))).map(u => ({
    id: u.id || uid(),
    type: u.type,
    wallId: q.room.walls.some(w => w.id === u.wallId) ? u.wallId : q.room.walls[0].id,
    offset: Math.max(0, Number(u.offset) || 0),
    rot: ((Number(u.rot) || 0) % 360 + 360) % 360,
    dy: Number(u.dy) || 0,
    width: Math.max(10, Number(u.width) || TYPES[u.type].widths[0]),
    depth: Math.max(10, Number(u.depth) || TYPES[u.type].depth),
    height: Math.max(10, Number(u.height) || TYPES[u.type].height),
    // خصائص كانت بتضيع مع الحفظ/التحميل (الأدراج والرفوف واللون والأرجل)
    drawers: u.drawers == null
      ? (u.type === 'drawers' ? Math.max(1, Math.min(4, Math.round(Number(TYPES[u.type].drawers) || 3))) : undefined)
      : Math.max(0, Math.min(4, Math.round(Number(u.drawers) || 0))),
    drawerH: Array.isArray(u.drawerH) ? u.drawerH.slice(0, 4).map(Number) : undefined,
    shelves: u.shelves == null ? undefined : Math.max(0, Math.min(6, Math.round(Number(u.shelves) || 0))),
    shelfHeights: Array.isArray(u.shelfHeights) ? u.shelfHeights.map(Number) : undefined,
    color: u.color || undefined,
    colors: (u.colors && typeof u.colors === 'object') ? Object.fromEntries(Object.entries(u.colors).filter(([k, v]) => isHex(v))) : undefined,
    partColors: (u.partColors && typeof u.partColors === 'object') ? Object.fromEntries(Object.entries(u.partColors).filter(([k, v]) => isHex(v))) : undefined,
    hinge: u.hinge === 'right' ? 'right' : (u.hinge === 'left' ? 'left' : undefined),
    legs: !!u.legs,
    glass: !!u.glass,
    price: Number(u.price) || 0,
  }));
  q.parts = Object.assign({}, DEFAULT_PARTS, q.parts || {});   // ألوان المشروع الافتراضية
  q.prices = Object.assign({}, DEFAULT_PRICES, q.prices || {});
  q.includeTop = q.includeTop !== false;
  q.linears = Object.assign({ top: q.includeTop !== false, plinth: true, pelmet: false, cornice: false, edge: false }, q.linears || {});
  q.openings = (q.openings || []).filter(o => q.room.walls.some(w => w.id === o.wallId)).map(o => ({
    id: o.id || uid(),
    wallId: o.wallId,
    type: ['door', 'window', 'radiator'].includes(o.type) ? o.type : 'window',
    offset: Math.max(0, Number(o.offset) || 0),
    width: Math.max(30, Number(o.width) || 100),
    height: Math.max(30, Number(o.height) || (o.type === 'door' ? 210 : o.type === 'radiator' ? 60 : 120)),
    sill: Math.max(0, Number(o.sill) || (o.type === 'door' ? 0 : 110)),
  }));
  q.catalog = (q.catalog || []).map(c => ({
    id: c.id || uid(), code: c.code || 'صنف', type: TYPES[c.type] ? c.type : 'base',
    w: Math.max(20, Number(c.w) || 60), d: Math.max(20, Number(c.d) || 60),
    h: Math.max(20, Number(c.h) || 85), price: Math.max(0, Number(c.price) || 0),
    supplier: c.supplier || '',
  }));
  q.obstacles = (q.obstacles || []).map(o => ({
    id: o.id || uid(), x: Number(o.x) || 0, y: Number(o.y) || 0,
    w: Math.max(10, Number(o.w) || 40), d: Math.max(10, Number(o.d) || 40),
  }));
  q.settings = Object.assign({ lighting: 'day' }, q.settings || {});
  q.symbols = (q.symbols || []).filter(sy => q.room.walls.some(w => w.id === sy.wallId)).map(sy => ({
    id: sy.id || uid(), wallId: sy.wallId,
    type: ['socket', 'water', 'gas', 'switch'].includes(sy.type) ? sy.type : 'socket',
    offset: Math.max(0, Number(sy.offset) || 0), height: Math.max(0, Number(sy.height) || 110),
  }));
  q.room.floorType = q.room.floorType || 'سيراميك';
  q.room.ceilingType = q.room.ceilingType || 'جبسوم بورد';
  q.dims = (q.dims || []).filter(d => d && d.a && d.b).map(d => ({
    id: d.id || uid(), a: { x: Number(d.a.x) || 0, y: Number(d.a.y) || 0 }, b: { x: Number(d.b.x) || 0, y: Number(d.b.y) || 0 },
  }));
  q.wallColor = q.wallColor || '#3b4653';
  q.settings = q.settings || {};
  q.settings.topMaterial = q.settings.topMaterial || 'marble';
  q.settings.topColor = q.settings.topColor || '#3d3831';
  q.settings.wallPaint = q.settings.wallPaint || '#f3f2ef';
  q.customDecor = (q.customDecor || []).map(c => ({ id: c.id || uid(), label: c.label || 'قطعة', grp: c.grp === 'app' ? 'app' : 'decor', w: Number(c.w) || 60, d: Number(c.d) || 60, h: Number(c.h) || 85, power: !!c.power, price: Number(c.price) || 0 }));
  registerCustomDecor(q.customDecor);
  q.decor = (q.decor || []).map(d => ({ id: d.id || uid(), type: d.type, wallId: d.wallId || null, offset: Number(d.offset) || 0, rot: Number(d.rot) || 0, dy: Number(d.dy) || 0, qty: Number(d.qty) || 1, price: Number(d.price) || 0 }));
  q.extras = (q.extras || []).map(e => ({ id: e.id || uid(), name: e.name || 'بند', qty: Number(e.qty) || 1, price: Number(e.price) || 0 }));
  q.info = Object.assign({ client: '', company: '', phone: '', address: '', notes: '' }, q.info || {});
  q.crm = Object.assign({ status: 'new', note: '', followUp: '', versions: [] }, q.crm || {});
  q.crm.versions = (q.crm.versions || []).map(v => ({ no: Number(v.no) || 1, date: v.date || '', status: v.status || 'draft', total: Number(v.total) || 0, note: v.note || '' }));
  q.settings = Object.assign({ currency: 'ج.م', units: 'cm', lang: 'ar' }, q.settings || {});
  return q;
}

function demoProject() {
  const p = blankProject('مثال — مطبخ على شكل L');
  p.id = 'sample-l-kitchen';   // id ثابت: فتح المثال أكتر من مرة بيحدّث نفس المشروع بدل ما يعمل نسخة مكررة
  p.room.height = 270;
  // غرفة مستطيلة واسعة (480×360) عشان المنظور الداخلي يبان زي صورة معمارية
  const { walls, angles } = wallsFromPoints([[0, 0], [480, 0], [480, 360], [0, 360]]);
  p.room.walls = walls;
  p.room.angles = angles;
  const w1 = walls[0].id;   // الحيطة الرئيسية (480)
  const w2 = walls[1].id;   // الحيطة اليمين (360)
  const w3 = walls[2].id;   // الحيطة المقابلة (480)
  const add = (type, wallId, offset, width) => p.units.push({
    id: uid(), type, wallId, offset, width,
    depth: TYPES[type].depth, height: TYPES[type].height,
  });
  // صف أرضي: ثلاجة في الأول، ثم وحدات، ثم غسالة أطباق وفريزر وغسالة
  add('base', w1, 0, 60);
  // وحدة أدراج للاختبار (٣ أدراج) — عشان سحب الأدراج يبان في المشهد التجريبي
  const du = { id: uid(), type: 'drawers', wallId: w1, offset: 60, width: 60, depth: TYPES.drawers.depth, height: TYPES.drawers.height };
  du.drawers = 3;
  p.units.push(du);
  add('base', w1, 120, 80);
  // وحدات علوية فوق الصف (ما عدا فوق الشفاط)
  add('wall', w1, 0, 60);
  add('wall', w1, 60, 60);
  add('wall', w1, 260, 60);
  // الوحدة الطويلة على الحيطة الجانبية عند الركن
  add('tall', w2, 210, 70);
  // ديكور وأجهزة
  p.decor = p.decor || [];
  const dec = (type, wallId, offset) => p.decor.push({ id: uid(), type, wallId, offset, qty: 1, price: 0 });
  dec('sink', w1, 10);           // فوق الوحدة 0–120
  dec('hob', w1, 130);           // فوق الوحدة 120–200
  dec('hood', w1, 130);
  dec('dishwasher', w1, 200);    // 200–260 تحت الرخامة
  dec('freezer', w1, 260);       // 260–320
  dec('washer', w1, 320);        // 320–380
  dec('fridge', w1, 380);        // 380–450 — في الآخر بعيد عن الكاميرا
  // شباك على الحيطة المقابلة + باب على الحيطة الجانبية
  p.openings = p.openings || [];
  p.openings.push({ id: uid(), type: 'window', wallId: w3, offset: 330, width: 130, height: 125, sill: 100 });
  p.openings.push({ id: uid(), type: 'door', wallId: walls[3].id, offset: 120, width: 90, height: 210, sill: 0 });
  return p;
}

function setProject(p, fit) {
  const _pnl = document.querySelector('#panel'); if (_pnl) _pnl.classList.remove('open');
  state.project = normalize(p);
  state.selection = null;
  state.history = [];
  state.wallId = (state.project.room.walls[0] || {}).id || null;
  state.dirty = false;
  commit({ fit: fit !== false });
  updateProjectName();
}

let autosaveTimer = null;
function scheduleAutosave() {
  if (autosaveTimer) clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(async () => {
    try {
      await saveCurrent(false);
      const el = document.getElementById('saveBadge');
      if (el) { el.textContent = 'محفوظ ✓'; el.classList.add('on'); setTimeout(() => el.classList.remove('on'), 1800); }
    } catch (e) { /* الحفظ التلقائي اختياري */ }
  }, 1200);
}

function commit(opts = {}) {
  setTimeout(syncAppBrandName, 0);
  const p = state.project;
  state.geo = buildRoom(p.room);
  if (!state.geo.walls.some(w => w.id === state.wallId)) {
    state.wallId = (state.geo.walls[0] || {}).id || null;
  }
  plan.setProject(p, state.geo);
  plan.setSelection(state.selection);
  plan.setFlags({ overlap: overlapSet() });
  if (opts.fit) plan.fit();
  refreshRoom();
  refreshCatalog();
  refreshQuote();
  refreshEditor();
  refreshWallChips();
  refreshStatus();
  renderStage();
  if (!opts.noAutosave) scheduleAutosave();
}

function overlapSet() {
  const bad = new Set();
  const byWall = {};
  for (const u of state.project.units) {
    (byWall[u.wallId] = byWall[u.wallId] || []).push(u);
  }
  for (const k in byWall) {
    const arr = byWall[k].sort((a, b) => a.offset - b.offset);
    for (let i = 1; i < arr.length; i++) {
      if (arr[i].offset < arr[i - 1].offset + arr[i - 1].width - 0.5) {
        bad.add(arr[i].id); bad.add(arr[i - 1].id);
      }
    }
  }
  return bad;
}

/* ---------------- تحديد + تعديل ---------------- */
function select(sel) {
  state.selection = sel;
  if (sel && sel.kind === 'wall') state.wallId = sel.id;
  if (sel && sel.kind === 'unit') {
    const u = state.project.units.find(x => x.id === sel.id);
    if (u) state.wallId = u.wallId;
  }
  if (state.mode === 'elevation' && sel && sel.kind === 'unit') {
    plan.setWall(state.wallId);
  }
  plan.setSelection(sel);
  plan.render();
  refreshRoom();
  refreshCatalog();
  refreshEditor();
  refreshWallChips();
  refreshStatus();
}

function addUnit(type, width, depth, height) {
  if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }   // الورشة بتشوف وتطبع، مش بتصمّم
  const t = TYPES[type];
  if (!t) return;
  pushHistory();
  const wall = state.geo.walls.find(w => w.id === state.wallId) || state.geo.walls[0];
  if (!wall) return;
  const u = {
    id: uid(), type, wallId: wall.id, offset: 0,
    width: Number(width) || t.widths[0],
    depth: Number(depth) || t.depth,
    height: Number(height) || t.height,
  };
  if (t.drawers) u.drawers = t.drawers;
  const onWall = state.project.units.filter(x => x.wallId === wall.id);
  let off = 0;
  if (t.corner) {
    // الركنة بتتحط في أقرب طرف فاضي من الحيطة
    const startFree = !onWall.some(x => x.offset < u.width - 1);
    const endFree = !onWall.some(x => x.offset + x.width > wall.len - u.width + 1);
    if (!startFree && !endFree) {
      toast('الزاوية مشغولة — فاضي مكان الركنة الأول (امسح أو حرّك الوحدة اللي في الطرف)');
      state.selection = null;
      commit();
      return;
    }
    off = startFree ? 0 : Math.max(0, wall.len - u.width);
    u.offset = Math.round(off / 5) * 5;
    u.cornerEnd = off === 0 ? 'start' : 'end';
  } else {
    onWall.forEach(x => { off = Math.max(off, x.offset + x.width); });
    if (off + u.width > wall.len) off = Math.max(0, wall.len - u.width);
    u.offset = Math.round(off / 5) * 5;
  }
  if (u.drawers) u.drawerH = equalHeights(u, t, state.project);
  state.project.units.push(u);
  state.selection = { kind: 'unit', id: u.id };
  state.dirty = true;
  commit();
  plan.fit();
  if (off + u.width > wall.len) toast('الحيطة ضيقة على الوحدة — كبّر الحيطة أو صغّر العرض');
}

function moveUnit(id, patch, live) {
  if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }   // سحب/تحريك الوحدة
  const u = state.project.units.find(x => x.id === id);
  if (!u) return;
  if (Date.now() - state.lastPush > 700) pushHistory();
  Object.assign(u, patch);
  state.selection = { kind: 'unit', id: id };
  state.wallId = u.wallId;
  state.dirty = true;
  plan.setProject(state.project, state.geo);
  plan.setFlags({ overlap: overlapSet() });
  plan.scheduleRender();
  if (live) { state.liveDrag = true; return; }
  refreshCatalog();
  refreshEditor();
  refreshQuote();
  refreshWallChips();
  refreshStatus();
}

// نهاية السحب: تحديث واحد كامل للوحة والكميات
function endDrag() {
  if (!state.liveDrag) return;
  state.liveDrag = false;
  plan.render();
  refreshCatalog();
  refreshEditor();
  refreshQuote();
  refreshWallChips();
  refreshStatus();
}

function moveDecor(id, patch) {
  if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
  const d = state.project.decor.find(x => x.id === id);
  if (!d) return;
  const def = decorDef(d);
  const wallId = patch.wallId || d.wallId;
  const wall = state.geo.walls.find(w => w.id === wallId);
  if (!def || !wall) return;
  let off = Number(patch.offset);
  if (!isFinite(off)) return;
  const opts = { excludeId: d.id, withUnits: isFloorItem(def) };
  if (decorOverlaps(state.project, wallId, off, def.w, opts)) {
    // أقرب مساحة فاضية على نفس الحيطة، وإلا نرجّع الجهاز مكانه
    const slots = freeSlots(state.project, wall.len, wallId, def.w, opts);
    if (!slots.length) { toast('مفيش مساحة فاضية على الحيطة دي', 2200); return; }
    off = slots.reduce((best, s) => (Math.abs(s - off) < Math.abs(best - off) ? s : best), slots[0]);
  }
  off = Math.max(0, Math.min(Math.max(0, wall.len - def.w), off));
  patch = { ...patch, offset: off };
  if (Date.now() - state.lastPush > 700) pushHistory();
  Object.assign(d, patch);
  state.selection = { kind: 'decor', id: id };
  state.wallId = d.wallId;
  state.dirty = true;
  plan.setProject(state.project, state.geo);
  plan.scheduleRender();
  if (live) { state.liveDrag = true; return; }
  refreshCatalog();
  refreshQuote();
  refreshStatus();
}

function deleteUnit(id) {
  if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
  const i = state.project.units.findIndex(u => u.id === id);
  if (i < 0) return;
  pushHistory();
  const u = state.project.units[i];
  state.project.units.splice(i, 1);
  // الأجهزة/التجهيزات اللي كانت على القطعة دي بتتمسح معاها (مش تفضل معلقة في الهوا)
  const x0 = Number(u.offset) || 0, x1 = x0 + (Number(u.width) || 0);
  const gone = [];
  state.project.decor = (state.project.decor || []).filter(d => {
    if (d.wallId !== u.wallId) return true;
    const def = decorDef(d);
    if (!def) return true;
    const c = (Number(d.offset) || 0) + (Number(def.w) || 0) / 2;
    if (c < x0 || c > x1) return true;
    gone.push(def.label || d.type);
    return false;
  });
  if (state.selection && state.selection.id === id) state.selection = null;
  state.dirty = true;
  commit();
  if (gone.length) toast(`اتمسح مع القطعة: ${gone.join('، ')} — تراجع بـCtrl+Z لو مش قاصد`, 3200);
}

function deleteDecor(id) {
  const i = (state.project.decor || []).findIndex(d => d.id === id);
  if (i < 0) return;
  pushHistory();
  state.project.decor.splice(i, 1);
  if (state.selection && state.selection.id === id) state.selection = null;
  state.dirty = true;
  commit();
}

function duplicateUnit(id) {
  const u = state.project.units.find(x => x.id === id);
  if (!u) return;
  const wall = state.geo.walls.find(w => w.id === u.wallId);
  pushHistory();
  const copy = { ...u, id: uid(), offset: Math.min(u.offset + u.width, Math.max(0, wall.len - u.width)) };
  state.project.units.push(copy);
  state.selection = { kind: 'unit', id: copy.id };
  state.dirty = true;
  commit();
}

/* ---------------- سجل التعديلات ---------------- */
function pushHistory() {
  state.lastPush = Date.now();
  state.history.push(JSON.stringify({
    room: state.project.room, units: state.project.units, prices: state.project.prices,
    includeTop: state.project.includeTop, decor: state.project.decor || [], openings: state.project.openings || [],
  }));
  if (state.history.length > 40) state.history.shift();
}
function undo() {
  const snap = state.history.pop();
  if (!snap) { toast('مفيش تعديل أرجعه'); return; }
  const o = JSON.parse(snap);
  state.project.room = o.room;
  state.project.units = o.units;
  state.project.prices = o.prices;
  state.project.includeTop = o.includeTop;
  if (o.decor) state.project.decor = o.decor;
  if (o.openings) state.project.openings = o.openings;
  state.selection = null;
  commit();
  toast('تم التراجع');
}

/* ---------------- تشغيل ---------------- */
async function init() {
  bindUI();
  applyRole();
  const savedLang = localStorage.getItem('orbitKitchen.lang') || 'ar';
  setLang(savedLang);
  setCatalogLang(savedLang);
  observeDom();
  const last = await store.lastProject();
  setProject(last ? normalize(last) : demoProject(), true);
  setTimeout(() => { plan.resize(); plan.fit(); plan.render(); }, 60);
  if (!last) showWelcome(); else openOn3D();
}

/* ---------------- شاشة البداية ---------------- */
async function showWelcome() {
  const box = $('#welcome');
  if (!box) return;
  box.classList.remove('hidden');
  const list = (await store.listProjects()).slice(0, 5);
  const recent = $('#wcRecent');
  recent.innerHTML = list.length
    ? list.map(p => `<button data-open="${p.id}"><span>${escapeHtml(p.name)}</span><span class="dt">${new Date(p.updatedAt).toLocaleDateString('ar-EG-u-nu-latn', { dateStyle: 'medium' })} · ${p.unitCount || 0} وحدة</span></button>`).join('')
    : '<div class="empty">مفيش مشاريع محفوظة لسه — ابدأ بمشروع جديد أو افتح المثال</div>';
  recent.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', async () => {
    const pr = await store.getProject(b.dataset.open);
    if (pr) { setProject(normalize(pr), true); box.classList.add('hidden'); openOn3D(); }
  }));
  $('#wcNew').onclick = () => { setProject(blankProject('مشروع جديد'), true); box.classList.add('hidden'); openOn3D(); if (!tourDone()) setTimeout(() => startTour(), 1200); };
  $('#wcDemo').onclick = () => { setProject(demoProject(), true); saveCurrent(false); box.classList.add('hidden'); openOn3D(); };
  $('#wcOpen').onclick = () => openProjectsModal();
}

// افتح على المنظور ثلاثي الأبعاد على الشاشات الكبيرة (المسقط أوضح على الموبايل)
function openOn3D() {
  if (window.matchMedia && window.matchMedia('(max-width: 900px)').matches) return;
  const tab = document.querySelector('.vtab[data-view="three"]');
  if (tab) setTimeout(() => tab.click(), 120);
}

init();

// للتشخيص والاختبار الآلي فقط
window.__orbitState = state;
window.__orbitCommit = (o) => commit(o || {});
window.__orbitRender = () => { plan.render(); };
window.__plan = plan;

/* ---------------- أدوات عرض ---------------- */
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function busy(on, msg) {
  let el = document.getElementById('busy');
  if (!el) {
    el = document.createElement('div');
    el.id = 'busy';
    el.innerHTML = '<div class="busy-card"><div class="busy-spin"></div><span id="busyMsg"></span></div>';
    document.body.appendChild(el);
  }
  const m = el.querySelector('#busyMsg');
  if (m && msg) m.textContent = msg;
  el.classList.toggle('on', !!on);
}
function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}
function openModal(html) {
  $('#modalCard').innerHTML = html;
  $('#modal').classList.remove('hidden');
}
function closeModal() {
  $('#modal').classList.add('hidden');
  $('#modalCard').innerHTML = '';
}
function updateProjectName() {
  $('#projectName').textContent = state.project ? state.project.name : 'مشروع جديد';
}

/* ---------------- لوحة الغرفة ---------------- */
function isEn() { return currentLanguage() === 'en'; }
const CUR_EN = { 'ج.م': 'EGP', 'ر.س': 'SAR', 'د.ك': 'KWD', 'د.إ': 'AED' };
function curLabel(c) { return isEn() ? (CUR_EN[c] || c) : c; }
function unitsOf() { return (state.project.settings || {}).units || 'cm'; }
function dv(cm) { return Math.round(toDisplay(cm, unitsOf()) * (unitsOf() === 'cm' ? 1 : 100)) / (unitsOf() === 'cm' ? 1 : 100); }
function cv(v) { return Math.round(toCm(v, unitsOf())); }

function refreshRoom() {
  const p = state.project;
  if (!p) return;
  const hEl = $('#wallHeight');
  if (document.activeElement !== hEl) hEl.value = dv(p.room.height);
  const rows = p.room.walls.map((w, i) => {
    const sel = state.selection && state.selection.kind === 'wall' && state.selection.id === w.id;
    return `<div class="wall-row${sel ? ' sel' : ''}" data-wall="${w.id}">
      <span class="wall-tag">${escapeHtml(w.name)}</span>
      <div class="wall-inputs">
        <label>${isEn() ? 'Length' : 'الطول'} (${unitsOf()})<input type="number" inputmode="numeric" min="1" step="5" value="${dv(w.len)}" data-field="len"></label>
        <label>${isEn() ? 'Angle' : 'الزاوية'} (°)<input type="number" inputmode="numeric" min="10" max="350" step="5" value="${Math.round(p.room.angles[i] || 90)}" data-field="angle"></label>
      </div>
      <button class="wall-del" data-del="${w.id}" title="حذف الحيطة">✕</button>
    </div>`;
  }).join('');
  $('#wallList').innerHTML = rows;

  const openings = p.openings || [];
  const oList = $('#openingList');
  if (oList) {
    oList.innerHTML = openings.length ? openings.map(o => {
      const wall = p.room.walls.find(w => w.id === o.wallId) || {};
      const typeLabel = o.type === 'door' ? 'باب' : o.type === 'radiator' ? 'مشعاع' : 'شباك';
      return `<div class="wall-row" data-opening="${o.id}">
        <span class="wall-tag">${typeLabel}</span>
        <div class="wall-inputs">
          <label>من بداية ${escapeHtml(wall.name || 'الحيطة')}<input type="number" inputmode="numeric" step="5" value="${Math.round(o.offset)}" data-of="offset"></label>
          <label>العرض<input type="number" inputmode="numeric" step="5" value="${Math.round(o.width)}" data-of="width"></label>
          <label>الارتفاع<input type="number" inputmode="numeric" step="5" value="${Math.round(o.height)}" data-of="height"></label>
          <label>عتبة<input type="number" inputmode="numeric" step="5" value="${Math.round(o.sill)}" data-of="sill"></label>
          <label>النوع<select data-of="type">
            <option value="window"${o.type === 'window' ? ' selected' : ''}>شباك</option>
            <option value="door"${o.type === 'door' ? ' selected' : ''}>باب</option>
            <option value="radiator"${o.type === 'radiator' ? ' selected' : ''}>مشعاع</option>
          </select></label>
        </div>
        <button class="wall-del" data-delopening="${o.id}" title="حذف">✕</button>
      </div>`;
    }).join('') : '<div class="empty">مفيش أبواب أو شبابيك — اضغط «+ فتحة»</div>';
  }

  const syms = p.symbols || [];
  const sList = $('#symbolList');
  if (sList) {
    const SYM = { socket: 'كهرباء', water: 'مياه', gas: 'غاز', switch: 'مفتاح' };
    sList.innerHTML = syms.length ? syms.map(sy => {
      const wall = p.room.walls.find(w => w.id === sy.wallId) || {};
      return `<div class="wall-row" data-symbol="${sy.id}">
        <select class="wall-tag" data-sy="type" title="نوع الرمز" style="font-weight:600">
          ${Object.keys(SYM).map(t => `<option value="${t}"${t === sy.type ? ' selected' : ''}>${SYM[t]}</option>`).join('')}
        </select>
        <div class="wall-inputs">
          <label>على ${escapeHtml(wall.name || 'الحيطة')}<input type="number" inputmode="numeric" step="5" value="${Math.round(sy.offset)}" data-sy="offset"></label>
          <label>الارتفاع<input type="number" inputmode="numeric" step="5" value="${Math.round(sy.height)}" data-sy="height"></label>
        </div>
        <button class="wall-del" data-delsymbol="${sy.id}" title="حذف">✕</button>
      </div>`;
    }).join('') : '<div class="empty">مفيش رموز — اضغط «+ رمز»</div>';
  }
  const dList = $('#decorList');
  if (dList) {
    const items = p.decor || [];
    dList.innerHTML = items.length ? items.map(d => {
      const def = decorDef(d) || { label: d.type, w: 60, d: 60, h: 60 };
      return `<div class="wall-row" data-decoritem="${d.id}">
        <span class="wall-tag">${escapeHtml(def.label)}${def.power ? ' <span class="pw" title="مأخذ كهرباء">⚡</span>' : ''}</span>
        <div class="wall-inputs">
          <label>المسافة<input type="number" inputmode="numeric" step="5" value="${Math.round(d.offset)}" data-dc="offset"></label>
          <label>العرض<input type="number" inputmode="numeric" step="5" value="${Math.round(def.w)}" data-dc="w"></label>
          <label>العمق<input type="number" inputmode="numeric" step="5" value="${Math.round(def.d)}" data-dc="d"></label>
          <label>الارتفاع<input type="number" inputmode="numeric" step="5" value="${Math.round(def.h)}" data-dc="h"></label>
          <label>الدوران (°)<input type="number" inputmode="numeric" step="45" value="${Math.round(d.rot || 0)}" data-dc="rot"></label>
        </div>
        <button class="wall-del" data-deldecor="${d.id}">✕</button>
      </div>`;
    }).join('') : '<div class="empty">مفيش ديكور</div>';
  }
  const obList = $('#obstacleList');
  if (obList) {
    const obs = p.obstacles || [];
    obList.innerHTML = obs.length ? obs.map(o => `
      <div class="wall-row" data-obstacle="${o.id}">
        <span class="wall-tag">عمود</span>
        <div class="wall-inputs">
          <label>س (سم)<input type="number" inputmode="numeric" step="5" value="${Math.round(o.x)}" data-ob="x"></label>
          <label>ص (سم)<input type="number" inputmode="numeric" step="5" value="${Math.round(o.y)}" data-ob="y"></label>
          <label>العرض<input type="number" inputmode="numeric" step="5" value="${Math.round(o.w)}" data-ob="w"></label>
          <label>العمق<input type="number" inputmode="numeric" step="5" value="${Math.round(o.d)}" data-ob="d"></label>
        </div>
        <button class="wall-del" data-delobstacle="${o.id}">✕</button>
      </div>`).join('') : '<div class="empty">مفيش أعمدة</div>';
  }
  const fEl = $('#floorType'), cEl = $('#ceilingType');
  if (fEl && document.activeElement !== fEl) fEl.value = p.room.floorType || '';
  if (cEl && document.activeElement !== cEl) cEl.value = p.room.ceilingType || '';

  const geo = state.geo;
  const note = $('#roomNote');
  if (geo && geo.gap > 1) {
    note.className = 'note warn';
    note.innerHTML = isEn()
      ? `Walls are not closed: gap of ${Math.round(geo.gap)} cm — <button class="mini" id="fixGap" style="margin-inline-start:6px">Auto close</button>`
      : `الحيطان مش مقفولة: فيه فرق ${Math.round(geo.gap)} سم — <button class="mini" id="fixGap" style="margin-inline-start:6px">إغلاق تلقائي</button>`;
  } else {
    note.className = 'note';
    note.textContent = isEn() ? 'Walls and angles are closed.' : 'الزوايا والحيطان مقفولة صح.';
  }
  const perim = geo ? geo.walls.reduce((s, w) => s + w.len, 0) : 0;
  $('#roomStats').innerHTML = `
    <span>${isEn() ? 'Area' : 'المساحة'}</span><span class="v">${fmtArea(geo ? geo.area : 0)} ${isEn() ? 'm²' : 'م²'}</span>
    <span>${isEn() ? 'Perimeter' : 'محيط الغرفة'}</span><span class="v">${fmtM(perim)} ${isEn() ? 'm' : 'م'}</span>
    <span>${isEn() ? 'Walls' : 'عدد الحيطان'}</span><span class="v">${p.room.walls.length}</span>
    <span>${isEn() ? 'Wall height' : 'ارتفاع الحيطة'}</span><span class="v">${Math.round(p.room.height)} ${isEn() ? 'cm' : 'سم'}</span>`;
}

/* ---------------- لوحة الكتالوج ---------------- */
function refreshCatalog() {
  const p = state.project;
  if (!p) return;
  const wrap = $('#catalogGroups');
  if (!wrap.dataset.built) {
    wrap.innerHTML = TYPE_ORDER.map(t => `
      <div class="cat-group">
        <div class="cat-head"><strong>${TYPES[t].label}</strong><span>${isEn() ? 'depth' : 'عمق'} ${TYPES[t].depth} · ${isEn() ? 'height' : 'ارتفاع'} ${TYPES[t].height}</span></div>
        <div class="widths">${TYPES[t].widths.map(w => `<button class="chip" data-add="${t}" data-w="${w}">${w}</button>`).join('')}</div>
      </div>`).join('')
      + `<div class="cat-group">
        <div class="cat-head"><strong>ركنة</strong><span>${isEn() ? 'corner units' : '90×90 — بتتحط في زاوية الحيطة'}</span></div>
        <div class="widths">${CORNER_ORDER.map(t => `<button class="chip" data-add="${t}" data-w="90">${TYPES[t].label}</button>`).join('')}</div>
      </div>`;
    wrap.dataset.built = '1';
  }
  const mc = $('#myCatalog');
  if (mc) {
    mc.innerHTML = (p.catalog || []).length
      ? p.catalog.map(c => `<button class="chip" data-myitem="${c.id}">${escapeHtml(c.code)} · ${Math.round(c.w)}×${Math.round(c.d)}</button>`).join('')
      : `<span class="hintline">${isEn() ? 'No custom items yet - tap "+ Item"' : 'مفيش أصناف مخصصة — اضغط «+ صنف»'}</span>`;
  }
  const dg = $('#decorGroup');
  if (dg && !dg.dataset.built) {
    const all = Object.values(DECOR);
    const chip = (d) => `<button class="chip" data-decor="${d.key}">${escapeHtml(d.label)}${d.custom ? ' <span class="chip-x">★</span>' : ''}</button>`;
    dg.innerHTML = `<div class="chip-head">أجهزة</div>` + all.filter(d => d.grp === 'app').map(chip).join('')
      + `<div class="chip-head">تجهيزات وديكور</div>` + all.filter(d => d.grp !== 'app').map(chip).join('');
    dg.dataset.built = '1';
  }
  const list = $('#unitList');
  const units = p.units.slice().sort((a, b) => {
    const wa = p.room.walls.findIndex(w => w.id === a.wallId);
    const wb = p.room.walls.findIndex(w => w.id === b.wallId);
    return wa - wb || a.offset - b.offset;
  });
  $('#unitCount').textContent = String(units.length);
  if (!units.length) {
    list.innerHTML = `<div class="empty">${isEn() ? 'No units yet - pick a width above or add a custom size' : 'مفيش وحدات لسه — اختار مقاس من فوق أو أضف مقاس مخصص'}</div>`;
  } else {
    list.innerHTML = units.map(u => {
      const t = TYPES[u.type];
      const wall = p.room.walls.find(w => w.id === u.wallId);
      const sel = state.selection && state.selection.kind === 'unit' && state.selection.id === u.id;
      return `<div class="unit-row${sel ? ' sel' : ''}" data-unit="${u.id}">
        <span class="dot" style="background:${t.color};border:1px solid ${t.edge}"></span>
        <span class="nm">${t.label}</span>
        <span class="dim">${Math.round(u.width)}×${Math.round(u.depth)} ${isEn() ? 'cm' : 'سم'} · ${escapeHtml(wall ? wall.name : '')}</span>
        <span class="sp">
          <button data-dup="${u.id}" title="نسخ">⧉</button>
          <button data-del-unit="${u.id}" title="حذف">✕</button>
        </span>
      </div>`;
    }).join('');
  }
  refreshEditor();
}

function toggleMulti(id) {
  if (state.multi.has(id)) state.multi.delete(id);
  else state.multi.add(id);
  plan.setMulti(state.multi);
  refreshEditor();
  refreshStatus();
}

/* تعديل جماعي: ارتفاع/عمق/مفصلة لكل المحدد */
function bulkApply() {
  const p = state.project;
  if (!p || !state.multi || !state.multi.size) return;
  if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
  const box = document.querySelector('.editor');
  if (!box) return;
  const hv = box.querySelector('[data-bulkf="height"]');
  const dv2 = box.querySelector('[data-bulkf="depth"]');
  const hg = box.querySelector('[data-bulkf="hinge"]');
  const h = hv && hv.value !== '' ? toCm(Number(hv.value), state.units) : null;
  const d = dv2 && dv2.value !== '' ? toCm(Number(dv2.value), state.units) : null;
  const hinge = hg ? hg.value : '';
  if (h === null && d === null && !hinge) { toast('اكتب ارتفاع أو عمق أو اختار جهة مفصلة'); return; }
  pushHistory();
  let n = 0;
  for (const u of p.units) {
    if (!state.multi.has(u.id) || u.locked) continue;
    if (h !== null && h > 0) u.height = Math.round(h * 10) / 10;
    if (d !== null && d > 0) u.depth = Math.round(d * 10) / 10;
    if (hinge) u.hinge = hinge;
    n++;
  }
  state.dirty = true;
  commit();
  refreshEditor();
  refreshStatus();
  toast(`اتعدّل ${n} وحدة`);
}

/* مرايا / تدوير 180 / قفل */
function unitAction(kind) {
  const p = state.project;
  if (!p || !state.selection || state.selection.kind !== 'unit') return;
  const u = p.units.find(x => x.id === state.selection.id);
  if (!u) return;
  if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
  pushHistory();
  if (kind === 'mirror') {
    u.hinge = u.hinge === 'right' ? 'left' : 'right';
    if (u.handleSide) u.handleSide = u.handleSide === 'right' ? 'left' : 'right';
  } else if (kind === 'rot180') {
    u.rot = ((Math.round(Number(u.rot) || 0) + 180) % 360);
    u.hinge = u.hinge === 'right' ? 'left' : 'right';
    if (u.handleSide) u.handleSide = u.handleSide === 'right' ? 'left' : 'right';
  } else if (kind === 'lock') {
    u.locked = true;
  }
  state.dirty = true;
  commit();
  refreshEditor();
  refreshStatus();
  toast(kind === 'mirror' ? 'الوحدة اتعملت مرايا' : kind === 'rot180' ? 'الوحدة اتلفتت 180°' : 'الوحدة اتقفلت');
}

function unitUnlock() {
  const p = state.project;
  if (!p || !state.selection || state.selection.kind !== 'unit') return;
  const u = p.units.find(x => x.id === state.selection.id);
  if (!u) return;
  if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
  pushHistory();
  u.locked = false;
  state.dirty = true;
  commit();
  refreshEditor();
  refreshStatus();
  toast('القفل اتفك');
}

function panelEditReset(key) {
  const p = state.project;
  if (!p || !state.selection || state.selection.kind !== 'unit') return;
  const u = p.units.find(x => x.id === state.selection.id);
  if (!u || !u.panelEdit) return;
  pushHistory();
  delete u.panelEdit[key];
  if (!Object.keys(u.panelEdit).length) delete u.panelEdit;
  state.dirty = true;
  commit();
  refreshEditor();
}

/* استيراد أسعار: key,price أو label,price — بترجع عدد اللي اتطبّق واللي اتجاهل */
function applyPricesCsv(text) {
  const byKey = new Set(Object.keys(TYPES));
  Object.values(LINEARS || {}).forEach(v => { if (v && v.key) byKey.add(v.key); });
  const labelToKey = {};
  for (const k of Object.keys(TYPES)) labelToKey[TYPES[k].label] = k;
  const applied = [];
  const skippedList = [];
  let skipped = 0;
  const lines = String(text || '').split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    const cells = line.split(',').map(x => x.trim().replace(/^"|"$/g, ''));
    const name = cells[0] || '';
    const priceRaw = String(cells[cells.length - 1] || '').trim();
    const numStr = priceRaw.replace(/[^0-9.\-]/g, '');
    const price = priceRaw === '' || numStr === '' ? NaN : Number(numStr);
    // سطر العنوان (key,price) مش خطأ
    if (idx === 0 && cells.length >= 2 && !Number.isFinite(price)) return;
    if (cells.length < 2) { skipped++; skippedList.push({ name: name || line.slice(0, 18), why: 'سطر مش مفهوم' }); return; }
    if (!Number.isFinite(price)) { skipped++; skippedList.push({ name, why: 'مفيش سعر' }); return; }
    const key = byKey.has(name) ? name : labelToKey[name];
    if (!key) { skipped++; skippedList.push({ name, why: 'الكود مش موجود' }); return; }
    state.project.prices[key] = Math.max(0, price);
    applied.push(key);
  });
  return { applied: applied.length, keys: applied, skipped, skippedList };
}

/* استيراد أسعار من CSV: key,price أو label,price */
function importPricesCsv() {
  const p = state.project;
  if (!p) return;
  if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.csv,text/csv';
  inp.onchange = () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const res = applyPricesCsv(String(r.result || ''));
      if (res.applied) {
        state.dirty = true;
        commit();
        refreshQuote();
        // نعيد رسم شاشة الأسعار عشان الأرقام المستوردة تبان بدل القديمة
        try { if (document.querySelector('#btnImportPrices')) pricesPage(); } catch (err) {}
      }
      const sk = res.skippedList || [];
      let extra = '';
      if (res.skipped) {
        const pairs = sk.slice(0, 3).map((x) => `${x.name}: ${x.why}`).filter(Boolean).join(' · ');
        const more = sk.length > 3 ? ' …' : '';
        extra = ` — ${res.skipped} سطر اتجاهل${pairs ? ` (${pairs}${more})` : ''}`;
      }
      toast(`اتحدّث ${res.applied} سعر${extra}`, 6000);
    };
    r.readAsText(f);
  };
  inp.click();
}

function bulkDelete() {
  if (!state.multi.size) return;
  pushHistory();
  state.project.units = state.project.units.filter(u => !(state.multi.has(u.id) && !u.locked));
  state.multi.clear();
  plan.setMulti(state.multi);
  state.dirty = true;
  commit();
  toast('تم حذف المحدد');
}

function bulkShift(delta) {
  if (!state.multi.size) return;
  pushHistory();
  for (const u of state.project.units) {
    if (!state.multi.has(u.id) || u.locked) continue;
    const wall = state.geo.walls.find(w => w.id === u.wallId);
    const max = Math.max(0, (wall ? wall.len : 0) - u.width);
    u.offset = Math.max(0, Math.min(max, u.offset + delta));
  }
  state.dirty = true;
  commit();
}

/** تغيير لون: 2D فورًا، والـ3D بعد ما المستخدم يبطّل (مفيش إعادة بناء مع كل حركة في البيكر) */
let colorTimer = null;
function applyColorChange(rebuildEditor) {
  if (rebuildEditor) refreshEditor();
  try { plan.render(); } catch (e) { /* مفيش كانفس */ }
  refreshQuote();
  if (colorTimer) clearTimeout(colorTimer);
  colorTimer = setTimeout(() => { colorTimer = null; commit(); }, 260);
}

function refreshEditor() {
  const p = state.project;
  let box = document.getElementById('unitEditor');
  if (!box) {
    box = document.createElement('div');
    box.id = 'unitEditor';
    box.className = 'editor hidden';
    const tab = $('#tab-catalog');
    tab.appendChild(box);
  }
  if (state.multi && state.multi.size > 0) {
    box.classList.remove('hidden');
    box.innerHTML = `
      <h4><span>${state.multi.size} وحدة محددة</span><button class="mini" id="bulkClear">إلغاء التحديد</button></h4>
      <div class="row nudge">
        <button data-bulk="-10">◀ 10</button>
        <button data-bulk="-5">◀ 5</button>
        <button data-bulk="5">5 ▶</button>
        <button data-bulk="10">10 ▶</button>
      </div>
      <div class="grid">
        <label>الارتفاع (${unitsOf()})<input type="number" inputmode="numeric" step="5" data-bulkf="height" placeholder="—"></label>
        <label>العمق (${unitsOf()})<input type="number" inputmode="numeric" step="5" data-bulkf="depth" placeholder="—"></label>
        <label>جهة المفصلة<select data-bulkf="hinge"><option value="">— بدون تغيير —</option><option value="left">شمال</option><option value="right">يمين</option></select></label>
      </div>
      <div class="row">
        <button class="btn small block" id="bulkApply">طبّق على المحدد</button>
      </div>
      <div class="row">
        <button class="btn danger small block" id="bulkDel">حذف المحدد</button>
      </div>`;
    return;
  }
  const sel = state.selection && state.selection.kind === 'unit'
    ? p.units.find(u => u.id === state.selection.id) : null;
  if (!sel) { box.classList.add('hidden'); box.innerHTML = ''; return; }
  if (sel.locked) {
    box.classList.remove('hidden');
    box.innerHTML = `
      <h4><span>🔒 ${TYPES[sel.type].label} — مقفولة</span><button class="mini" id="unlockUnit">فتح القفل</button></h4>
      <p class="hintline">الوحدة مقفولة: مش بتتحرك ومش بتتعدّل بالغلط. افتح القفل عشان تعدّلها.</p>
      <div class="row nudge"><button data-nudge="-10">◀ 10</button><button data-nudge="5">5 ▶</button></div>`;
    return;
  }
  const wall = state.geo.walls.find(w => w.id === sel.wallId);
  const maxOff = Math.max(0, Math.round((wall ? wall.len : 0) - sel.width));
  box.classList.remove('hidden');
  box.innerHTML = `
    <h4><span>تعديل ${TYPES[sel.type].label}</span><button class="mini" data-del-unit="${sel.id}">حذف</button></h4>
    <div class="grid">
      <label>العرض (${unitsOf()})<input type="number" inputmode="numeric" step="5" value="${dv(sel.width)}" data-u="width"></label>
      <label>${isEn() ? 'Depth' : 'العمق'} (${unitsOf()})<input type="number" inputmode="numeric" step="5" value="${dv(sel.depth)}" data-u="depth"></label>
      <label>الارتفاع (${unitsOf()})<input type="number" inputmode="numeric" step="5" value="${dv(sel.height)}" data-u="height"></label>
      <label>المسافة من بداية الحيطة (${unitsOf()})<input type="number" inputmode="numeric" step="5" value="${dv(sel.offset)}" data-u="offset"></label>
      <label>الدوران (°)<input type="number" inputmode="numeric" step="45" value="${Math.round(Number(sel.rot) || 0)}" data-u="rot"></label>
      <label>إزاحة رأسية (${unitsOf()})<input type="number" inputmode="numeric" step="5" value="${dv(Number(sel.dy) || 0)}" data-u="dy"></label>
      <label>الحيطة<select data-u="wallId">${p.room.walls.map(w => `<option value="${w.id}"${w.id === sel.wallId ? ' selected' : ''}>${escapeHtml(w.name)}</option>`).join('')}</select></label>
      <label>سعر خاص للوحدة (اختياري)<input type="number" inputmode="numeric" min="0" step="50" value="${Number(sel.price) > 0 ? Math.round(sel.price) : ''}" data-u="price" placeholder="سعر المتر"></label>
      <label>لون الوحدة<input type="color" value="${sel.color || TYPES[sel.type].color}" data-u="color" style="padding:2px;height:38px"></label>
      ${doorCountFor(sel) ? `<label>جهة المفصلة<select data-u="hinge"><option value="left"${sel.hinge !== 'right' ? ' selected' : ''}>شمال (المفصلة على الحرف الشمال)</option><option value="right"${sel.hinge === 'right' ? ' selected' : ''}>يمين (المفصلة على الحرف اليمين)</option></select></label>` : ''}
      <label class="chk"><input type="checkbox" data-u="legs"${sel.legs ? ' checked' : ''}> أرجل قابلة للتعديل (4 قطع)</label>
      ${drawerCount(sel) ? `<label>اتجاه مقبض الدرج<select data-u="drawerHandle"><option value=""${!sel.drawerHandle ? ' selected' : ''}>افتراضي المشروع (أفقي)</option><option value="horizontal"${sel.drawerHandle === 'horizontal' ? ' selected' : ''}>أفقي</option><option value="vertical"${sel.drawerHandle === 'vertical' ? ' selected' : ''}>رأسي</option></select></label>` : ''}
    </div>
    <div class="drwrap">
      <div class="drhead"><strong>الأدراج</strong><span>${drawerCount(sel) ? 'الوش متقسم أدراج — بيترسم في الواجهة والـ3D' : 'باب واحد'}</span></div>
      <label>عدد الأدراج<select data-u="drawers">${Array.from({ length: DRAWER_MAX + 1 }, (_, n) => `<option value="${n}"${drawerCount(sel) === n ? ' selected' : ''}>${n === 0 ? 'مفيش' : n}</option>`).join('')}</select></label>
      ${drawerCount(sel) ? `<div class="drh">${drawerRows(sel, TYPES[sel.type], p).slice().reverse().map((r, k) => `<label>ارتفاع الدرج ${drawerCount(sel) - k} (${unitsOf()})<input type="number" inputmode="numeric" step="1" value="${Math.round(toDisplay(r.h, state.units) * 10) / 10}" data-dh="${drawerCount(sel) - 1 - k}"></label>`).join('')}</div>` : ''}
    </div>
    ${(() => {
      const sYs = shelfPlan(sel, TYPES[sel.type], p);
      const cur = Number(sel.shelves);
      const shown = Number.isFinite(cur) && cur >= 0 ? cur : sYs.length;
      return `<div class="drwrap">
      <div class="drhead"><strong>الرفوف</strong><span>${shown ? 'بتترسم جوّه الوحدة وبتدخل قائمة القطع' : 'مفيش رفوف'}</span></div>
      <label>عدد الرفوف<select data-u="shelves">${[0, 1, 2, 3, 4, 5, 6].map((n) => `<option value="${n}"${shown === n ? ' selected' : ''}>${n === 0 ? 'مفيش' : n}</option>`).join('')}</select></label>
      ${sYs.length ? `<div class="drh">${sYs.slice().reverse().map((y, k) => `<label>ارتفاع الرف ${sYs.length - k} من الأرضية (${unitsOf()})<input type="number" inputmode="numeric" step="1" value="${Math.round(toDisplay(y, state.units) * 10) / 10}" data-sh="${sYs.length - 1 - k}"></label>`).join('')}</div>` : ''}
    </div>`;
    })()}
    ${(() => {
      const parts = ['door', 'drawer', 'body', 'shelf', 'back', 'top', 'plinth'];
      const cur = parts.includes(state.colorPart) ? state.colorPart : 'door';
      const hex = resolveColor(p, sel, cur);
      const inh = isInherited(p, sel, cur);
      return `<div class="drwrap" id="colorWrap">
      <div class="drhead"><strong>الألوان والتشطيب</strong><span>${inh ? 'موروث من المشروع' : 'محدد على الوحدة'}</span></div>
      <label>الجزء<select data-clr="part">${parts.map(k => `<option value="${k}"${k === cur ? ' selected' : ''}>${partLabel(k)}</option>`).join('')}</select></label>
      <div class="clr-row">
        <input type="color" data-clr="pick" value="${hex}" title="اختار اللون">
        <input type="text" data-clr="hex" value="${hex}" dir="ltr" placeholder="#d9b48f">
        <button class="mini" data-clr="reset"${inh ? ' disabled' : ''}>⟲ موروث</button>
      </div>
      <div class="clr-pal">${PALETTE.map(x => `<button class="clr-chip" data-clr-set="${x.hex}" title="${x.name}" style="background:${x.hex}"></button>`).join('')}</div>
      <div class="clr-hint">${colorName(hex) ? colorName(hex) + ' · ' : ''}${hex}</div>
      <div class="row">
        <button class="mini" data-clr-all="doors">طبّق على كل الأبواب</button>
        <button class="mini" data-clr-all="unit">طبّق على الوحدة كلها</button>
      </div>
      </div>`;
    })()}
    <div class="row">
      <button class="mini" data-u-act="mirror">↔ مرايا</button>
      <button class="mini" data-u-act="rot180">⟳ تدوير 180°</button>
      <button class="mini" data-u-act="lock">🔒 قفل الوحدة</button>
    </div>
    <div class="drwrap" id="panelEditWrap">
      <div class="drhead"><strong>تعديل لوح يدوي</strong><span>سم — بيتطبّق على قائمة القطع</span></div>
      <div class="drh">${panelEditRows(sel, p)}</div>
    </div>
    <div class="row nudge">
      <button data-nudge="-10">◀ 10</button>
      <button data-nudge="-5">◀ 5</button>
      <button data-nudge="5">5 ▶</button>
      <button data-nudge="10">10 ▶</button>
    </div>`;
}

/* صفوف تعديل الألواح اليدوي — مفتاح اللوح ثابت */
function panelEditRows(u, p) {
  const seen = new Map();
  for (const pn of unitPanels(u, p)) if (!seen.has(pn.key)) seen.set(pn.key, pn);
  const ov = u.panelEdit || {};
  return [...seen.values()].map(pn => {
    const o = ov[pn.key] || {};
    const len = Number(o.len) > 0 ? o.len : pn.len;
    const wid = Number(o.wid) > 0 ? o.wid : pn.wid;
    const changed = Number(o.len) > 0 || Number(o.wid) > 0;
    return `<label>${pn.name}${changed ? ' ✎' : ''}
      <div class="row">
        <input type="number" inputmode="decimal" step="0.5" value="${len}" data-pe="${pn.key}:len" title="طول">
        <input type="number" inputmode="decimal" step="0.5" value="${wid}" data-pe="${pn.key}:wid" title="عرض">
        <button class="mini" data-pe-reset="${pn.key}"${changed ? '' : ' disabled'}>⟲</button>
      </div></label>`;
  }).join('');
}

/* قائمة الألواح مع التعديلات اليدوية */
function projectPanelsEdited(p) {
  const groups = projectPanels(p);
  for (const g of groups) {
    const ov = (g.unit && g.unit.panelEdit) || null;
    if (!ov) continue;
    for (const pn of g.panels) {
      const o = ov[pn.key];
      if (!o) continue;
      if (Number(o.len) > 0) pn.len = Math.round(Number(o.len) * 10) / 10;
      if (Number(o.wid) > 0) pn.wid = Math.round(Number(o.wid) * 10) / 10;
      pn.edited = true;
    }
  }
  return groups;
}

/* ---------------- الكميات ---------------- */
function refreshQuote() {
  const p = state.project;
  if (!p) return;
  const q = computeQuote(p);
  const cur = isEn() ? ((p.settings && p.settings.currency) === 'ج.م' ? 'EGP' : ((p.settings && p.settings.currency) || q.currency)) : ((p.settings && p.settings.currency) || q.currency);
  const unitRows = q.rows.filter(r => r.count > 0).map(r => `
    <tr>
      <td><span class="nm">${r.label}</span><span class="sub">${r.count} ${isEn() ? 'units' : 'وحدة'} · ${fmtM(r.cm)} ${isEn() ? 'm' : 'م'}</span></td>
      <td class="num"><input type="number" inputmode="numeric" min="0" step="50" value="${Math.round(r.price)}" data-price="${r.type}"></td>
      <td class="num">${money(r.total)}</td>
    </tr>`).join('');
  const specialRows = (q.specialRows || []).map(r => `
    <tr>
      <td><span class="nm">${r.label}</span><span class="sub">${r.sub || ''}</span></td>
      <td class="num">${money(r.price)}</td>
      <td class="num">${money(r.total)}</td>
    </tr>`).join('');
  const linearRows = q.linearRows.map(r => `
    <tr>
      <td><span class="nm">${r.label}</span><span class="sub">${fmtM(r.cm)} ${isEn() ? 'm' : 'م'}</span></td>
      <td class="num"><input type="number" inputmode="numeric" min="0" step="50" value="${Math.round(r.price)}" data-price="${r.key}"></td>
      <td class="num">${money(r.total)}</td>
    </tr>`).join('');
  const decorRows = q.decorRows.map(r => `
    <tr>
      <td><span class="nm">${r.label}</span><span class="sub">${r.count} ${isEn() ? 'pcs' : 'قطعة'}</span></td>
      <td class="num"><input type="number" inputmode="numeric" min="0" step="50" value="${Math.round(r.price)}" data-decorprice="${r.key}"></td>
      <td class="num">${money(r.total)}</td>
    </tr>`).join('');
  const fittingRows = (q.fittingRows || []).map(r => `
    <tr>
      <td><span class="nm">${r.label}</span><span class="sub">${r.sub || ''}</span></td>
      <td class="num"><input type="number" inputmode="numeric" min="0" step="10" value="${Math.round(r.price)}" data-fittingprice="${r.key}"></td>
      <td class="num">${money(r.total)}</td>
    </tr>`).join('');
  const extraRows = q.extraRows.map(r => `
    <tr>
      <td><span class="nm">${escapeHtml(r.label)}</span><span class="sub">${r.count} ×</span></td>
      <td class="num"><input type="number" inputmode="numeric" min="0" step="50" value="${Math.round(r.price)}" data-extraprice="${r.key}"></td>
      <td class="num">${money(r.total)}</td>
    </tr>`).join('');
  $('#quoteBody').innerHTML = `
    <table class="qtable">
      <thead><tr><th>البند</th><th>السعر</th><th>الإجمالي</th></tr></thead>
      <tbody>
        ${unitRows}
        ${specialRows}
        ${linearRows}
        ${decorRows}
        ${fittingRows}
        ${extraRows}
        <tr class="total"><td>الإجمالي</td><td class="num cur">${cur}</td><td class="num">${money(q.total)}</td></tr>
      </tbody>
    </table>
    ${q.unitCount ? '' : `<p class="hintline" style="font-weight:700">مفيش وحدات لسه — ضيف وحدة من الكتالوج أو ارسم حيطة في تاب الغرفة، والكميات هتتحسب لوحدها.</p>`}
    <div class="q-actions">
      <button class="btn ghost small" id="btnLinears">القطع الخطية</button>
      <button class="btn ghost small" id="btnAddExtra">+ بند إضافي</button>
      <button class="btn ghost small" id="btnPrintQuote">طباعة عرض السعر</button>
      <button class="btn ghost small" id="btnImportPrices">استيراد أسعار CSV</button>
    </div>
    <p class="hintline">${isEn()
      ? `Prices are per linear metre and editable at any time. Units: ${q.unitCount} · Total metres: ${fmtM(q.totalMeters * 100)} m`
      : `الأسعار لكل متر طولي، وتقدر تعدّلها في أي وقت. عدد الوحدات: ${q.unitCount} · إجمالي الأمتار: ${fmtM(q.totalMeters * 100)} م`}</p>`;
}

/* ---------------- شرائط الحيطان + الحالة ---------------- */
function refreshWallChips() {
  const wrap = $('#wallChips');
  const show = state.mode === 'elevation';
  wrap.classList.toggle('hidden', !show);
  if (!show || !state.geo) return;
  wrap.innerHTML = state.geo.walls.map((w, i) =>
    `<button class="chip${w.id === state.wallId ? ' active' : ''}" data-wallchip="${w.id}">${escapeHtml(w.name || `حيطة ${i + 1}`)}</button>`
  ).join('');
}

function refreshStatus() {
  const el = $('#status');
  if (state.multi && state.multi.size) { el.textContent = isEn() ? `${state.multi.size} units selected · Shift+click to add/remove` : `${state.multi.size} وحدة محددة · Shift+ضغط لإضافة/إزالة`; return; }
  const sel = state.selection;
  if (sel && sel.kind === 'unit') {
    const u = state.project.units.find(x => x.id === sel.id);
    if (u) {
      const wall = state.project.room.walls.find(w => w.id === u.wallId);
      el.textContent = isEn()
        ? `${TYPES[u.type].label} ${Math.round(u.width)}×${Math.round(u.depth)} cm on ${wall ? wall.name : ''} · drag to move`
        : `${TYPES[u.type].label} ${Math.round(u.width)}×${Math.round(u.depth)} سم على ${wall ? wall.name : ''} · اسحبها لتتحرك`;
      return;
    }
  }
  if (sel && sel.kind === 'wall') {
    const w = state.project.room.walls.find(x => x.id === sel.id);
    if (w) { el.textContent = isEn() ? `${w.name} · length ${Math.round(w.len)} cm` : `${w.name} · طول ${Math.round(w.len)} سم`; return; }
  }
  el.textContent = isEn()
    ? (state.mode === 'elevation' ? 'Pick a unit in the elevation to edit' : 'Tap a wall or unit to select')
    : (state.mode === 'elevation' ? 'اختر وحدة من الواجهة لتعديلها' : 'اضغط على حيطة أو وحدة لتحديدها');
}

function renderStage() {
  const threeWrap = $('#threeWrap');
  const c2 = $('#canvas2d');
  const isThree = state.mode === 'three';
  threeWrap.classList.toggle('hidden', !isThree);
  c2.style.display = isThree ? 'none' : 'block';
  $('#hud').classList.remove('hidden');
  // الشريط الجانبي على الموبايل: نثبّته جوه الشاشة بهامش 10px (الـCSS كان بيسيبه ملزوق في الطرف)
  const pinHud = () => {
    const hud = $('#hud');
    if (!hud) return;
    const small = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
    if (small) {
      hud.style.setProperty('right', '10px', 'important');
      hud.style.setProperty('left', 'auto', 'important');
      hud.style.setProperty('bottom', '118px', 'important'); // فوق شريط الحالة عشان مفيش تراكب
    } else {
      hud.style.removeProperty('right');
      hud.style.removeProperty('left');
      hud.style.removeProperty('bottom');
    }
  };
  pinHud();
  window.addEventListener('resize', pinHud);
  ['#zoomIn', '#zoomOut', '#zoomFit', '#btnDim'].forEach(sel => {
    const b = $(sel);
    if (b) b.style.display = isThree ? 'none' : 'grid';
  });
  ['#btnShot', '#btnNight', '#btnPano', '#btnVR', '#btnFronts', '#btnDoorsOpen', '#btnDoorsClose', '#btnQuality', '#btnViewFront', '#btnViewCorner', '#btnViewCounter', '#btnViewReset'].forEach(sel => {
    const b = $(sel);
    if (!b) return;
    b.classList.remove('hidden');
    b.style.display = isThree ? 'grid' : 'none';
  });
  document.querySelectorAll('.vtab').forEach(b => b.classList.toggle('active', b.dataset.view === state.mode));
  if (isThree) {
    if (isOpen()) close3D(threeWrap);
    threeWrap.innerHTML = '';
    open3D(threeWrap, state.project, state.geo, {
      lighting: (state.project.settings && state.project.settings.lighting) || 'day',
      quality: (state.project.settings && state.project.settings.quality) || 'realistic',
      view: (state.project.settings && state.project.settings.view3d) || 'corner',
      showFronts: !(state.project.settings && state.project.settings.showFronts === false),
    });
    if (!threeWrap.querySelector('.three-note')) {
      const n = document.createElement('div');
      n.className = 'three-note';
      n.textContent = 'اسحب للتدوير · بإصبعين أو العجلة للتقريب';
      threeWrap.appendChild(n);
    }
  } else if (isOpen()) {
    close3D(threeWrap);
  }
  plan.setMode(state.mode, state.wallId);
  if (state.mode !== 'three') { plan.resize(); plan.render(); }
}

/* ---------------- ربط الأحداث ---------------- */
function bindUI() {
  document.querySelectorAll('.tab').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === b));
      ['room', 'catalog', 'quote'].forEach(k => {
        $('#tab-' + k).classList.toggle('hidden', k !== b.dataset.tab);
      });
    });
  });

  document.querySelectorAll('.vtab').forEach(b => {
    b.addEventListener('click', () => {
      state.mode = b.dataset.view;
      if (state.mode !== 'three' && isOpen()) close3D($('#threeWrap'));
      renderStage();
      if (state.mode !== 'three') { plan.fit(); plan.render(); }
      refreshWallChips();
      refreshStatus();
    });
  });

  document.querySelectorAll('[data-shape]').forEach(b => {
    b.addEventListener('click', () => applyShape(b.dataset.shape));
  });

  document.addEventListener('click', (e) => {
    if (e.target.id !== 'fixGap') return;
    const geo = state.geo;
    if (!geo || geo.gap <= 1) return;
    const n = state.project.room.walls.length;
    const last = geo.walls[n - 1];
    const first = geo.walls[0];
    // المسافة المطلوبة على اتجاه آخر حيطة لإغلاق الفرق
    const dx = first.a.x - last.b.x, dy = first.a.y - last.b.y;
    const proj = dx * last.dir.x + dy * last.dir.y;
    pushHistory();
    state.project.room.walls[n - 1].len = Math.max(20, Math.round((last.len + proj) / 5) * 5);
    state.dirty = true;
    commit({ fit: true });
    toast('تم إغلاق الغرفة');
  });

  $('#wallHeight').addEventListener('change', (e) => {
    pushHistory();
    state.project.room.height = Math.max(200, Math.min(400, cv(e.target.value) || 280));
    state.dirty = true;
    commit();
  });

  $('#btnAddWall').addEventListener('click', () => {
    pushHistory();
    const i = state.project.room.walls.length + 1;
    state.project.room.walls.push({ id: uid(), name: isEn() ? `Wall ${i}` : `حيطة ${i}`, len: 200 });
    state.project.room.angles.push(90);
    state.dirty = true;
    commit({ fit: true });
  });

  $('#wallList').addEventListener('input', (e) => {
    const row = e.target.closest('[data-wall]');
    if (!row || !e.target.dataset.field) return;
    const w = state.project.room.walls.find(x => x.id === row.dataset.wall);
    if (!w) return;
    const field = e.target.dataset.field;
    if (field === 'len') {
      w.len = Math.max(20, Math.min(3000, cv(e.target.value) || 20));
    } else {
      const idx = state.project.room.walls.indexOf(w);
      state.project.room.angles[idx] = Math.max(10, Math.min(350, Number(e.target.value) || 90));
    }
    state.dirty = true;
    state.geo = buildRoom(state.project.room);
    plan.setProject(state.project, state.geo);
    plan.setFlags({ overlap: overlapSet() });
    plan.render();
    refreshRoom();
    refreshStatus();
  });
  $('#wallList').addEventListener('change', () => { plan.fit(); plan.render(); });

  $('#wallList').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]');
    if (del) {
      if (state.project.room.walls.length <= 3) { toast('لازم 3 حيطان على الأقل'); return; }
      pushHistory();
      const id = del.dataset.del;
      state.project.room.walls = state.project.room.walls.filter(w => w.id !== id);
      state.project.room.angles = state.project.room.angles.slice(0, state.project.room.walls.length);
      state.project.units = state.project.units.filter(u => u.wallId !== id);
      state.dirty = true;
      commit({ fit: true });
      return;
    }
    const row = e.target.closest('[data-wall]');
    if (row && e.target.tagName !== 'INPUT') select({ kind: 'wall', id: row.dataset.wall });
  });

  $('#btnAddOpening').addEventListener('click', () => {
    const wall = state.geo.walls.find(w => w.id === state.wallId) || state.geo.walls[0];
    if (!wall) return;
    pushHistory();
    state.project.openings.push({
      id: uid(), wallId: wall.id, type: 'window',
      offset: Math.min(40, Math.max(0, wall.len - 100)), width: 100, height: 120, sill: 110,
    });
    state.dirty = true;
    commit();
  });

  $('#openingList').addEventListener('input', (e) => {
    const row = e.target.closest('[data-opening]');
    if (!row || !e.target.dataset.of) return;
    const o = state.project.openings.find(x => x.id === row.dataset.opening);
    if (!o) return;
    const f = e.target.dataset.of;
    const v = Number(e.target.value);
    if (!isFinite(v)) return;
    if (Date.now() - state.lastPush > 700) pushHistory();
    if (f === 'offset') o.offset = Math.max(0, Math.round(v / 5) * 5);
    if (f === 'width') o.width = Math.max(30, Math.round(v / 5) * 5);
    if (f === 'height') o.height = Math.max(30, Math.round(v / 5) * 5);
    if (f === 'sill') o.sill = Math.max(0, Math.round(v / 5) * 5);
    if (f === 'type') {
      o.type = ['window', 'door', 'radiator'].includes(e.target.value) ? e.target.value : 'window';
      if (o.type === 'door') { o.sill = 0; o.height = 210; }
      if (o.type === 'radiator') { o.sill = 15; o.height = 60; }
    }
    state.dirty = true;
    state.geo = buildRoom(state.project.room);
    plan.setProject(state.project, state.geo);
    plan.render();
    refreshRoom();
  });

  $('#decorList').addEventListener('input', (e) => {
    const row = e.target.closest('[data-decoritem]');
    if (!row || !e.target.dataset.dc) return;
    const d = state.project.decor.find(x => x.id === row.dataset.decoritem);
    if (!d) return;
    const v = Number(e.target.value);
    if (!isFinite(v)) return;
    if (e.target.dataset.dc === 'offset') d.offset = Math.max(0, Math.round(v / 5) * 5);
    if (e.target.dataset.dc === 'rot') d.rot = Math.round(v / 45) * 45;
    if (e.target.dataset.dc === 'w') d.w = Math.max(10, Math.round(v / 5) * 5);
    if (e.target.dataset.dc === 'd') d.d = Math.max(10, Math.round(v / 5) * 5);
    if (e.target.dataset.dc === 'h') d.h = Math.max(5, Math.round(v / 5) * 5);
    state.dirty = true;
    plan.render();
    if (e.target.dataset.dc !== 'offset' && e.target.dataset.dc !== 'rot') refreshQuote();
  });

  $('#decorList').addEventListener('click', (e) => {
    const del = e.target.closest('[data-deldecor]');
    if (!del) return;
    pushHistory();
    state.project.decor = state.project.decor.filter(x => x.id !== del.dataset.deldecor);
    state.dirty = true;
    commit();
  });

  $('#btnAddObstacle').addEventListener('click', () => {
    pushHistory();
    state.project.obstacles.push({ id: uid(), x: 0, y: 0, w: 40, d: 40 });
    state.dirty = true;
    commit();
  });

  $('#obstacleList').addEventListener('input', (e) => {
    const row = e.target.closest('[data-obstacle]');
    if (!row || !e.target.dataset.ob) return;
    const ob = state.project.obstacles.find(x => x.id === row.dataset.obstacle);
    if (!ob) return;
    const v = Number(e.target.value);
    if (!isFinite(v)) return;
    const f = e.target.dataset.ob;
    if (f === 'w') ob.w = Math.max(10, Math.round(v / 5) * 5);
    else if (f === 'd') ob.d = Math.max(10, Math.round(v / 5) * 5);
    else ob[f] = Math.round(v / 5) * 5;
    state.dirty = true;
    plan.render();
  });

  $('#obstacleList').addEventListener('click', (e) => {
    const del = e.target.closest('[data-delobstacle]');
    if (!del) return;
    pushHistory();
    state.project.obstacles = state.project.obstacles.filter(x => x.id !== del.dataset.delobstacle);
    state.dirty = true;
    commit();
  });

  $('#btnAddSymbol').addEventListener('click', () => {
    const wall = state.geo.walls.find(w => w.id === state.wallId) || state.geo.walls[0];
    if (!wall) return;
    pushHistory();
    // نحط الرمز الجديد في أول مسافة فاضية على الحيطة بدل ما يتراكب على اللي قبله
    const onWall = state.project.symbols.filter(x => x.wallId === wall.id).map(x => Number(x.offset) || 0).sort((a, b) => a - b);
    let pos = 50;
    while (onWall.some(o => Math.abs(o - pos) < 30) && pos < wall.len - 20) pos += 40;
    state.project.symbols.push({ id: uid(), wallId: wall.id, type: 'socket', offset: Math.max(0, Math.min(wall.len - 20, pos)), height: 110 });
    state.dirty = true;
    commit();
  });

  $('#symbolList').addEventListener('change', (e) => {
    if (e.target && e.target.dataset && e.target.dataset.sy === 'type') {
      const row = e.target.closest('[data-symbol]');
      const sy = row && state.project.symbols.find(x => x.id === row.dataset.symbol);
      if (sy && ['socket', 'water', 'gas', 'switch'].includes(e.target.value)) {
        pushHistory(); sy.type = e.target.value; state.dirty = true; commit();
      }
    }
  });

  $('#symbolList').addEventListener('input', (e) => {
    const row = e.target.closest('[data-symbol]');
    if (!row || !e.target.dataset.sy) return;
    const sy = state.project.symbols.find(x => x.id === row.dataset.symbol);
    if (!sy) return;
    if (e.target.dataset.sy === 'type') {
      const t = e.target.value;
      if (['socket', 'water', 'gas', 'switch'].includes(t)) { pushHistory(); sy.type = t; state.dirty = true; commit(); }
      return;
    }
    const v = Number(e.target.value);
    if (!isFinite(v)) return;
    if (e.target.dataset.sy === 'offset') sy.offset = Math.max(0, Math.round(v / 5) * 5);
    if (e.target.dataset.sy === 'height') sy.height = Math.max(0, Math.round(v / 5) * 5);
    state.dirty = true;
    plan.render();
  });

  $('#symbolList').addEventListener('click', (e) => {
    const del = e.target.closest('[data-delsymbol]');
    if (!del) return;
    pushHistory();
    state.project.symbols = state.project.symbols.filter(x => x.id !== del.dataset.delsymbol);
    state.dirty = true;
    commit();
  });

  $('#floorType').addEventListener('change', (e) => { state.project.room.floorType = e.target.value; state.dirty = true; saveCurrent(false); });
  $('#ceilingType').addEventListener('change', (e) => { state.project.room.ceilingType = e.target.value; state.dirty = true; saveCurrent(false); });

  $('#catSearch').addEventListener('input', (e) => {
    const q = e.target.value.trim();
    document.querySelectorAll('#catalogGroups .cat-group').forEach(g => {
      const t = g.innerText;
      g.style.display = (!q || t.includes(q) || /[0-9]/.test(q)) ? '' : 'none';
    });
  });

  $('#openingList').addEventListener('click', (e) => {
    const del = e.target.closest('[data-delopening]');
    if (!del) return;
    pushHistory();
    state.project.openings = state.project.openings.filter(o => o.id !== del.dataset.delopening);
    state.dirty = true;
    commit();
  });

  $('#catalogGroups').addEventListener('click', (e) => {
    const b = e.target.closest('[data-add]');
    if (b) addUnit(b.dataset.add, Number(b.dataset.w), null, null);
  });

  $('#btnAddCatalogItem').addEventListener('click', () => catalogItemModal(null));
  { const bp = $('#btnPrices'); if (bp) bp.addEventListener('click', () => pricesPage()); }
  $('#myCatalog').addEventListener('click', (e) => {
    const b = e.target.closest('[data-myitem]');
    if (!b) return;
    const c = state.project.catalog.find(x => x.id === b.dataset.myitem);
    if (!c) return;
    addUnit(c.type, c.w, c.d, c.h);
    if (c.price > 0) {
      const u = state.project.units[state.project.units.length - 1];
      u.price = c.price;
      state.dirty = true;
      commit();
    }
    toast('تمت إضافة ' + c.code);
  });
  // كليك يمين على المسقط/الواجهة → قائمة مختصرة فيها حذف
  const closeCtx = () => { const m = document.getElementById('ctxMenu'); if (m) m.remove(); };
  $('#canvas2d').addEventListener('contextmenu', (e) => {
    e.preventDefault();
    closeCtx();
    const hit = plan.pickAt(e.clientX, e.clientY);
    if (!hit || (hit.kind !== 'unit' && hit.kind !== 'decor')) return;
    select({ kind: hit.kind, id: hit.id });
    const isUnit = hit.kind === 'unit';
    const m = document.createElement('div');
    m.id = 'ctxMenu';
    m.className = 'ctxmenu';
    m.style.left = `${Math.min(e.clientX, window.innerWidth - 190)}px`;
    m.style.top = `${Math.min(e.clientY, window.innerHeight - 120)}px`;
    m.innerHTML = isUnit
      ? `<button data-ctx="del">حذف القطعة</button><button data-ctx="dup">تكرار</button><button data-ctx="cancel">إلغاء</button>`
      : `<button data-ctx="del">حذف الجهاز/التجهيز</button><button data-ctx="cancel">إلغاء</button>`;
    document.body.appendChild(m);
    m.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-ctx]');
      if (!b) return;
      const act = b.dataset.ctx;
      closeCtx();
      if (act === 'del') { if (isUnit) deleteUnit(hit.id); else deleteDecor(hit.id); }
      else if (act === 'dup' && isUnit) duplicateUnit(hit.id);
    });
  });
  document.addEventListener('pointerdown', (e) => {
    const m = document.getElementById('ctxMenu');
    if (m && !m.contains(e.target)) m.remove();
  }, true);

  $('#myCatalog').addEventListener('contextmenu', (e) => {
    const b = e.target.closest('[data-myitem]');
    if (!b) return;
    e.preventDefault();
    const c = state.project.catalog.find(x => x.id === b.dataset.myitem);
    if (c) catalogItemModal(c);
  });

  $('#decorGroup').addEventListener('click', (e) => {
    const b = e.target.closest('[data-decor]');
    if (!b) return;
    const d = DECOR[b.dataset.decor];
    const cur = state.geo.walls.find(w => w.id === state.wallId) || state.geo.walls[0];
    const opts = { withUnits: isFloorItem(d) };
    // أول مساحة فاضية تكفي العرض: الحيطة المختارة الأول، وبعدها باقي الحيطان
    const order = cur ? [cur, ...state.geo.walls.filter(w => w.id !== cur.id)] : state.geo.walls.slice();
    let target = null, off = 0;
    for (const w of order) {
      const slots = freeSlots(state.project, w.len, w.id, d.w, opts);
      if (slots.length) { target = w; off = slots[0]; break; }
    }
    if (!target) {
      toast(`مفيش مساحة على الحيطة — ${Math.round(cur ? cur.len : 0)} سم مش كفاية، شيل وحدة أو غيّر الحيطة`, 3200);
      return;
    }
    pushHistory();
    state.project.decor.push({ id: uid(), type: d.key, wallId: target.id, offset: Math.round(off / 5) * 5, qty: 1, price: d.price || 0 });
    state.wallId = target.id;
    state.dirty = true;
    commit();
    toast('تمت إضافة ' + d.label);
  });

  $('#btnAddPiece').addEventListener('click', () => pieceModal());

  $('#btnAddCustom').addEventListener('click', () => {
    addUnit($('#customType').value, Number($('#customW').value), Number($('#customD').value), Number($('#customH').value));
  });
  $('#customType').addEventListener('change', () => {
    const t = TYPES[$('#customType').value];
    $('#customD').value = t.depth;
    $('#customH').value = t.height;
  });

  // حذف القطعة من أي مكان فيه [data-del-unit] (لوحة التعديل أو قائمة الوحدات)
  document.addEventListener('click', (e) => {
    const del = e.target.closest('[data-del-unit]');
    if (!del) return;
    e.preventDefault();
    e.stopPropagation();
    deleteUnit(del.dataset.delUnit);
  }, true);

  $('#unitList').addEventListener('click', (e) => {
    const dup = e.target.closest('[data-dup]');
    if (dup) { duplicateUnit(dup.dataset.dup); return; }
    const row = e.target.closest('[data-unit]');
    if (row) select({ kind: 'unit', id: row.dataset.unit });
  });

  // ——— الألوان: تغيير الجزء أو اللون ———
  document.addEventListener('input', (e) => {
    const cl = e.target.closest('[data-clr]');
    if (cl) {
      const sel0 = state.selection;
      if (!sel0 || sel0.kind !== 'unit') return;
      const u0 = state.project.units.find((x) => x.id === sel0.id);
      if (!u0) return;
      const mode = cl.dataset.clr;
      if (mode === 'part') { state.colorPart = cl.value; refreshEditor(); return; }
      if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
      const val = String(cl.value || '').trim();
      if (!isHex(val)) return;
      pushHistory();
      const part = state.colorPart || 'door';
      u0.colors = Object.assign({}, u0.colors || {}, { [part]: val });
      state.dirty = true;
      applyColorChange(false);
      return;
    }
  }, true);

  // ——— الألوان: باليت الورشة + رجوع للموروث + تطبيق جماعي ———
  document.addEventListener('click', (e) => {
    const set = e.target.closest('[data-clr-set]');
    const reset = e.target.closest('[data-clr="reset"]');
    const all = e.target.closest('[data-clr-all]');
    if (!set && !reset && !all) return;
    const sel0 = state.selection;
    if (!sel0 || sel0.kind !== 'unit') return;
    const u0 = state.project.units.find((x) => x.id === sel0.id);
    if (!u0) return;
    if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
    const part = state.colorPart || 'door';
    pushHistory();
    if (reset) {
      if (u0.colors) { delete u0.colors[part]; if (!Object.keys(u0.colors).length) delete u0.colors; }
      if (part === 'door') delete u0.color;
    } else {
      const hex = set ? set.dataset.clrSet : resolveColor(state.project, u0, part);
      if (!isHex(hex)) return;
      if (all && all.dataset.clrAll === 'unit') {
        u0.colors = Object.assign({}, u0.colors || {}, { door: hex, drawer: hex, body: hex, shelf: hex, back: hex, filler: hex });
        u0.color = hex;
      } else if (all) {
        // «كل الأبواب» = كل أبواب المشروع، مش الوحدة المختارة بس
        for (const uu of state.project.units) {
          uu.colors = Object.assign({}, uu.colors || {}, { door: hex });
          uu.color = hex;
        }
      } else {
        u0.colors = Object.assign({}, u0.colors || {}, { [part]: hex });
        if (part === 'door') u0.color = hex;
      }
    }
    state.dirty = true;
    applyColorChange(true);
  });

  document.addEventListener('input', (e) => {
    const box = e.target.closest('#unitEditor');
    if (box && e.target.dataset.u && !can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
    if (box && e.target.dataset.u) {
      const sel = state.selection;
      if (!sel || sel.kind !== 'unit') return;
      const u = state.project.units.find(x => x.id === sel.id);
      if (!u) return;
      const f = e.target.dataset.u;
      if (f === 'wallId') {
        pushHistory();
        u.wallId = e.target.value;
        const wall = state.geo.walls.find(w => w.id === u.wallId);
        if (wall) u.offset = Math.min(u.offset, Math.max(0, wall.len - u.width));
        state.wallId = u.wallId;
      } else if (f === 'hinge') {
        pushHistory();
        u.hinge = e.target.value === 'right' ? 'right' : 'left';
        state.dirty = true;
        commit();
        return;
      } else if (f === 'legs') {
        pushHistory();
        u.legs = !!e.target.checked;
        state.dirty = true;
        commit();
        return;
      } else if (f === 'drawers') {
        pushHistory();
        const n = Math.max(0, Math.min(DRAWER_MAX, Math.round(Number(e.target.value) || 0)));
        u.drawers = n;
        u.drawerH = n ? equalHeights(u, TYPES[u.type], state.project) : [];
        state.dirty = true;
        commit();
        refreshEditor();
        return;
      } else if (f === 'shelves') {
        pushHistory();
        const n = Math.max(0, Math.min(6, Math.round(Number(e.target.value) || 0)));
        u.shelves = n;
        delete u.shelfHeights;
        state.dirty = true;
        commit();
        refreshEditor();
        return;
      } else if (f === 'color') {
        pushHistory();
        u.color = e.target.value;
        state.dirty = true;
        commit();
        return;
      } else {
        const raw = Number(e.target.value);
        if (!isFinite(raw)) return;
        const v = cv(raw);
        if (Date.now() - state.lastPush > 700) pushHistory();
        if (f === 'width') u.width = Math.max(20, Math.min(200, v));
        if (f === 'depth') u.depth = Math.max(20, Math.min(90, v));
        if (f === 'height') {
          u.height = Math.max(20, Math.min(240, v));
          if (drawerCount(u)) u.drawerH = equalHeights(u, TYPES[u.type], state.project);
        }
        if (f === 'offset') {
          const wall = state.geo.walls.find(w => w.id === u.wallId);
          const max = Math.max(0, (wall ? wall.len : 0) - u.width);
          u.offset = Math.max(0, Math.min(max, Math.round(v)));
        }
        if (f === 'rot') u.rot = ((Math.round(v) % 360) + 360) % 360;
        if (f === 'dy') u.dy = Math.max(-100, Math.min(150, Math.round(v)));
        if (f === 'price') {
          u.price = v > 0 ? v : null;
        }
      }
      state.dirty = true;
      commit();
      return;
    }
    const shEl = e.target.closest('[data-sh]');
    if (shEl && box) {
      const sel3 = state.selection;
      if (!sel3 || sel3.kind !== 'unit') return;
      const u3 = state.project.units.find((x) => x.id === sel3.id);
      if (!u3) return;
      const ys = shelfPlan(u3, TYPES[u3.type], state.project).slice();
      const idx3 = Number(shEl.dataset.sh);
      if (ys[idx3] == null) return;
      const H3 = Number(u3.height) || TYPES[u3.type].height || 85;
      ys[idx3] = Math.max(8, Math.min(H3 - 4, cv(Number(shEl.value) || 0)));
      ys.sort((a, b) => a - b);
      if (Date.now() - state.lastPush > 700) pushHistory();
      u3.shelfHeights = ys.map((v) => Math.round(v * 10) / 10);
      state.dirty = true;
      commit();
      return;
    }
    const dhEl = e.target.closest('[data-dh]');
    if (dhEl && box) {
      const sel2 = state.selection;
      if (!sel2 || sel2.kind !== 'unit') return;
      const u2 = state.project.units.find(x => x.id === sel2.id);
      if (!u2) return;
      const rows = drawerRows(u2, TYPES[u2.type], state.project);
      const idx = Number(dhEl.dataset.dh);
      if (!rows[idx]) return;
      const band = drawerBand(u2, TYPES[u2.type], state.project);
      const v = Math.max(5, Math.min(band.h, cv(Number(dhEl.value) || 0)));
      const others = rows.reduce((s, r, i) => (i === idx ? s : s + r.h), 0);
      const rest = band.h - v;
      if (rows.length > 1 && rest < 5 * (rows.length - 1)) {
        toast('ارتفاع الدرج كبير — سيب 5 سم على الأقل لكل درج');
        return;
      }
      const scale = others > 0 ? rest / others : 0;
      if (Date.now() - state.lastPush > 700) pushHistory();
      u2.drawerH = rows.map((r, i) => (i === idx ? Math.round(v * 10) / 10 : Math.round(r.h * scale * 10) / 10));
      state.dirty = true;
      commit();
      return;
    }
    const dp = e.target.closest('[data-decorprice]');
    if (dp) {
      const key = dp.dataset.decorprice;
      const v = Math.max(0, Number(dp.value) || 0);
      if (key.startsWith('t:')) {
        state.project.decor.filter(x => x.type === key.slice(2)).forEach(x => { x.price = v; });
      } else {
        const d = state.project.decor.find(x => x.id === key);
        if (d) d.price = v;
      }
      state.dirty = true; refreshQuote();
      return;
    }
    const ep = e.target.closest('[data-extraprice]');
    if (ep) {
      const x = state.project.extras.find(y => y.id === ep.dataset.extraprice);
      if (x) { x.price = Math.max(0, Number(ep.value) || 0); state.dirty = true; refreshQuote(); }
      return;
    }
    const pr = e.target.closest('[data-price]');
    if (pr) {
      if (Date.now() - state.lastPush > 700) pushHistory();
      state.project.prices[pr.dataset.price] = Math.max(0, Number(pr.value) || 0);
      state.dirty = true;
      refreshQuote();
    }
  });

  // تعديل لوح يدوي: بيتطبّق عند الخروج من الحقل (change)
  document.addEventListener('change', (e) => {
    const pe = e.target.closest && e.target.closest('[data-pe]');
    if (!pe) return;
    const sel = state.selection;
    if (!sel || sel.kind !== 'unit') return;
    const u = state.project.units.find(x => x.id === sel.id);
    if (!u || u.locked) return;
    if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
    const parts = pe.dataset.pe.split(':');
    const key = parts[0], prop = parts[1];
    const v = Math.max(0, Number(pe.value) || 0);
    pushHistory();
    u.panelEdit = u.panelEdit || {};
    u.panelEdit[key] = Object.assign({}, u.panelEdit[key] || {});
    if (v > 0) u.panelEdit[key][prop] = v; else delete u.panelEdit[key][prop];
    if (!Object.keys(u.panelEdit[key]).length) delete u.panelEdit[key];
    state.dirty = true;
    commit();
    refreshEditor();
    toast('اللوح اتعدّل — قائمة القطع اتحدّثت');
  });

  document.addEventListener('click', (e) => {
    const n = e.target.closest('[data-nudge]');
    if (n) {
      if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
      const sel = state.selection;
      if (!sel || sel.kind !== 'unit') return;
      const u = state.project.units.find(x => x.id === sel.id);
      if (u && u.locked) { toast('الوحدة مقفولة — افتح القفل الأول'); return; }
      const wall = state.geo.walls.find(w => w.id === u.wallId);
      pushHistory();
      const max = Math.max(0, (wall ? wall.len : 0) - u.width);
      u.offset = Math.max(0, Math.min(max, u.offset + Number(n.dataset.nudge)));
      state.dirty = true;
      commit();
      return;
    }
    if (e.target.id === 'bulkClear') { state.multi.clear(); plan.setMulti(state.multi); refreshEditor(); refreshStatus(); return; }
    if (e.target.id === 'bulkDel') { bulkDelete(); return; }
    if (e.target.id === 'bulkApply') { bulkApply(); return; }
    if (e.target.id === 'unlockUnit') { unitUnlock(); return; }
    if (e.target.id === 'btnImportPrices') { importPricesCsv(); return; }
    const act = e.target.closest('[data-u-act]');
    if (act) { unitAction(act.dataset.uAct); return; }
    const peReset = e.target.closest('[data-pe-reset]');
    if (peReset) { panelEditReset(peReset.dataset.peReset); return; }
    const bulk = e.target.closest('[data-bulk]');
    if (bulk && !can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
    if (bulk) { bulkShift(Number(bulk.dataset.bulk)); return; }
    if (e.target.id === 'toggleTop') {
      pushHistory();
      state.project.includeTop = !state.project.includeTop;
      state.dirty = true;
      commit();
      return;
    }
    if (e.target.id === 'btnPrintQuote') { printQuote(); return; }
    if (e.target.id === 'btnAddExtra') { addExtraModal(); return; }
    if (e.target.id === 'btnLinears') { linearsModal(); return; }
  });

  // ——— حفظ الصور على الجهاز: اسم ملف سليم، بلوب مش data URL، وتنزيل حقيقي في كروم وسفاري وأندرويد ———
  const safeImageName = (base, suffix) => {
    const clean = String(base == null ? '' : base)
      .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 70);
    return ((clean || 'orbit-kitchen') + suffix).replace(/ /g, '-');
  };
  const saveImageData = async (dataUrl, filename) => {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 8000);
      return true;
    } catch (e) {
      toast(isEn() ? 'Saving the image failed' : 'حفظ الصورة فشل — جرّب تاني', 3000);
      return false;
    }
  };
  const isSmallScreen = () => Math.min(window.innerWidth, window.innerHeight) < 620 || (navigator.maxTouchPoints > 1 && window.innerWidth < 900);

  async function exportA4Png() {
    const p = state.project;
    if (!p) return;
    const isEn_ = isEn();
    toast(isEn_ ? 'Rendering A4 at 300 DPI...' : 'بنجهّز A4 بدقة 300 نقطة/بوصة...', 3000);
    try {
      const wall = (state.geo.walls.find(w => w.id === state.wallId)) || state.geo.walls[0];
      const kind = state.mode === 'elevation' ? 'elevation' : 'plan';
      const AREA = { x: 10, y: 30, w: 190, h: 236 };   // منطقة الرسم داخل هوامش آمنة (10 مم يمين/شمال، فوق 26، تحت 26)
      const cands = [20, 25, 30, 40, 50, 75, 100];
      let pick = null;
      for (const sc of cands) {
        let r = null;
        try {
          r = kind === 'elevation'
            ? elevationSVG(p, state.geo, wall, { paper: { w: 210, h: 297 }, scale: sc })
            : planSVG(p, state.geo, { paper: { w: 210, h: 297 }, scale: sc });
        } catch (e) { r = null; }
        if (!r || !r.svg || !(r.drawWmm > 0) || !(r.drawHmm > 0)) continue;
        pick = { svg: r.svg, sc, w: r.drawWmm, h: r.drawHmm };
        if (r.drawWmm <= AREA.w && r.drawHmm <= AREA.h) break;
      }
      if (!pick) { toast(isEn_ ? 'A4 export failed' : 'تصدير A4 فشل', 3000); return; }
      const PPM = 2480 / 210;                 // 11.81 px لكل مم = 300 نقطة/بوصة بالظبط
      const dx = AREA.x + (AREA.w - pick.w) / 2;
      const dy = AREA.y + (AREA.h - pick.h) / 2;
      const img = new Image();
      img.onload = () => {
        const W = 2480, H = 3508;
        const cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
        // الرسم بمقاسه الحقيقي — نفس نسبة الأبعاد، مش ممدود
        ctx.drawImage(img, Math.round(dx * PPM), Math.round(dy * PPM), Math.round(pick.w * PPM), Math.round(pick.h * PPM));
        // إطار الصفحة والهيدر والفوتر — كله جوه هوامش آمنة
        const mm = (v) => Math.round(v * PPM);
        ctx.strokeStyle = '#1F3A5F'; ctx.lineWidth = Math.max(2, mm(0.4));
        ctx.beginPath(); ctx.moveTo(mm(AREA.x), mm(26)); ctx.lineTo(mm(AREA.x + AREA.w), mm(26)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mm(AREA.x), mm(272)); ctx.lineTo(mm(AREA.x + AREA.w), mm(272)); ctx.stroke();
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#1B1F24';
        ctx.font = `700 ${mm(5.2)}px system-ui, sans-serif`;
        ctx.fillText(p.name || '', mm(105), mm(16));
        ctx.fillStyle = '#5b6470';
        ctx.font = `${mm(3.5)}px system-ui, sans-serif`;
        ctx.fillText(`${kind === 'elevation' ? 'واجهة' : 'مسقط'} — مقياس 1:${pick.sc} — A4`, mm(105), mm(22));
        ctx.font = `${mm(3.3)}px system-ui, sans-serif`;
        ctx.fillStyle = '#444444';
        ctx.textAlign = 'right';
        ctx.fillText((brand().company || 'أوربت كيتشن'), mm(AREA.x + AREA.w), mm(279));
        ctx.textAlign = 'left';
        ctx.fillText(new Date().toLocaleDateString('ar-EG-u-nu-latn'), mm(AREA.x), mm(279));
        ctx.textAlign = 'center';
        ctx.fillText(`مقياس الرسم 1:${pick.sc} — اطبع بمقاس 100% بدون «ملاءمة الصفحة»`, mm(105), mm(279));
        const brandLogo = brand().logo;
        const finish = () => cv.toBlob((blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = safeImageName(brand().company || p.name, '-A4-300dpi.png');
          a.rel = 'noopener';
          a.style.display = 'none';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 8000);
          toast(isEn_ ? 'A4 image exported (2480x3508)' : 'صورة A4 اتصدّرت (2480x3508)', 3000);
        }, 'image/png');
        if (brandLogo) {
          const li = new Image();
          li.onload = () => {
            const hMM = 10, wMM = Math.min(46, (li.width / li.height) * hMM);
            ctx.drawImage(li, mm(AREA.x + AREA.w - wMM), mm(6), mm(wMM), mm(hMM));
            finish();
          };
          li.onerror = () => finish();
          li.src = brandLogo;
        } else finish();
      };
      img.onerror = () => toast(isEn_ ? 'A4 export failed' : 'تصدير A4 فشل', 3000);
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pick.svg);
    } catch (e) { toast(isEn_ ? 'A4 export failed' : 'تصدير A4 فشل', 3000); }
  }

  $('#btnShot').addEventListener('click', () => {
    openModal(`
      <h3>${isEn() ? 'Export a realistic image' : 'تصدير صورة واقعية'}</h3>
      <p class="hintline">${isEn() ? 'Higher scale = sharper image and slower render.' : 'كل ما المقاس يكبر الصورة تبقى أوضح والرندر ياخد وقت أطول.'}</p>
      <div class="menu-list">
        <button data-shot="1">${isEn() ? 'Normal (1x)' : 'عادي (1x)'}</button>
        <button data-shot="2">${isEn() ? 'High (2x)' : 'عالي (2x)'}</button>
        <button data-shot="4">${isEn() ? 'Ultra (4x)' : 'فائق (4x)'}</button>
        <button data-shot="a4">${isEn() ? 'A4 print quality — 300 DPI (2480×3508)' : 'A4 جودة طباعة — 300 نقطة/بوصة (2480×3508)'}</button>
      </div>
      <div class="modal-actions"><button class="btn ghost" id="shotCancel">${isEn() ? 'Cancel' : 'إلغاء'}</button></div>`);
    $('#shotCancel').addEventListener('click', closeModal);
    bindModalClick( async (e) => {
      const b = e.target.closest('[data-shot]');
      if (!b) return;
      if (b.dataset.shot === 'a4') { closeModal(); exportA4Png(); return; }
      const kReq = Number(b.dataset.shot) || 1;
      const k = isSmallScreen() ? Math.min(kReq, 2) : kReq;   // على الموبايل: أقصى 2x عشان الملف يبقى بحجم صورة عادية
      closeModal();
      toast(isEn() ? 'Rendering the image...' : 'بنجهّز الصورة...', 2500);
      const data = await snapshot3D(k);
      if (!data) {
        toast(isEn() ? 'That size is too large — pick a smaller scale or make the window smaller'
                     : 'المقاس ده كبير أوي — اختار مقاس أقل أو صغّر النافذة، أو افتح المنظور الأول', 3500);
        return;
      }
      const labelled = await brandStripImage(data, state.mode === 'elevation' ? 'واجهة' : 'منظور', `${k}x`);
      const okSave = await saveImageData(labelled, safeImageName(brand().company || state.project.name, `-${k}x.png`));
      if (okSave) toast(isEn() ? `Image exported (${k}x)` : `تم تصدير الصورة (${k}x)`);
    });
  });

  const refresh3D = () => {
    const wrap = $('#threeWrap');
    if (!wrap || state.mode !== 'three') return;
    const cam = cameraState3D();          // نحتفظ بزاوية الكاميرا قبل إعادة البناء
    if (isOpen()) close3D(wrap);
    wrap.innerHTML = '';
    open3D(wrap, state.project, state.geo, {
      lighting: (state.project.settings && state.project.settings.lighting) || 'day',
      quality: (state.project.settings && state.project.settings.quality) || 'realistic',
      view: (state.project.settings && state.project.settings.view3d) || 'corner',
      showFronts: !(state.project.settings && state.project.settings.showFronts === false),
      camera: cam || undefined,
    });
  };
  if (typeof window !== 'undefined') window.__okRefresh3D = refresh3D;

  const setView = (v) => {
    state.project.settings = state.project.settings || {};
    state.project.settings.view3d = v;
    close3D($('#threeWrap'));
    $('#threeWrap').innerHTML = '';
    open3D($('#threeWrap'), state.project, state.geo, {
      lighting: state.project.settings.lighting || 'day',
      quality: state.project.settings.quality || 'realistic',
      view: v,
    });
  };
  $('#btnViewFront').addEventListener('click', () => setView('front'));  $('#btnViewCorner').addEventListener('click', () => setView('corner'));
  $('#btnViewCounter').addEventListener('click', () => setView('counter'));
  const btnViewReset = $('#btnViewReset');
  if (btnViewReset) btnViewReset.addEventListener('click', () => {
    resetView3D();
    toast(isEn() ? 'Back to the original view' : 'رجعت للزاوية الأصلية', 1600);
  });
  window.addEventListener('ok-snapshot-progress', (e) => {
    const d = (e && e.detail) || {};
    if (!d.total || d.total < 2) return;
    toast(isEn() ? `Part ${d.done} of ${d.total}` : `جزء ${d.done} من ${d.total}`, 700);
  });

  $('#btnQuality').addEventListener('click', () => {
    const st = state.project.settings = state.project.settings || {};
    st.quality = (st.quality || 'realistic') === 'realistic' ? 'fast' : 'realistic';
    state.dirty = true;
    close3D($('#threeWrap'));
    $('#threeWrap').innerHTML = '';
    open3D($('#threeWrap'), state.project, state.geo, {
      lighting: st.lighting || 'day',
      quality: st.quality,
      view: st.view3d || 'corner',
    });
    toast(st.quality === 'fast'
      ? (isEn() ? 'Fast quality (smooth on mobile)' : 'جودة سريعة (أخف على الموبايل)')
      : (isEn() ? 'Realistic quality' : 'جودة واقعية'));
  });

  // لمس وماوس: بنربط pointerup كمان لأن اللمس على الموبايل مش دايمًا بيولّد click فوق الكانفس
  const onTap = (el, fn) => {
    if (!el) return;
    let last = 0;
    const run = (e) => {
      const t = Date.now();
      if (t - last < 350) return;
      last = t;
      if (e && e.cancelable) e.preventDefault();
      fn();
    };
    el.addEventListener('pointerup', run, { passive: false });
    el.addEventListener('touchend', run, { passive: false });
    el.addEventListener('click', run);
  };
  const doorsOpen = $('#btnDoorsOpen');
  onTap(doorsOpen, () => { if (window.__okDoors) { window.__okDoors.openAll(); toast('الأبواب والأدراج اتفتحت'); } });
  const doorsClose = $('#btnDoorsClose');
  onTap(doorsClose, () => { if (window.__okDoors) { window.__okDoors.closeAll(); toast('الأبواب والأدراج اتقفلت'); } });
  const frontsBtn = $('#btnFronts');
  if (frontsBtn) frontsBtn.addEventListener('click', () => {
    const st = state.project.settings = state.project.settings || {};
    st.showFronts = st.showFronts === false;      // قلب الحالة
    state.dirty = true;
    const v = st.view3d || 'corner';
    close3D($('#threeWrap'));
    $('#threeWrap').innerHTML = '';
    open3D($('#threeWrap'), state.project, state.geo, {
      lighting: st.lighting || 'day',
      quality: st.quality || 'realistic',
      view: v,
      showFronts: st.showFronts !== false,
    });
    toast(st.showFronts ? 'الواجهات ظاهرة' : 'الواجهات مخفية — بتشوف الجسم من جوه');
  });

  $('#btnNight').addEventListener('click', () => {
    state.project.settings.lighting = state.project.settings.lighting === 'night' ? 'day' : 'night';
    state.dirty = true;
    close3D($('#threeWrap'));
    $('#threeWrap').innerHTML = '';
    open3D($('#threeWrap'), state.project, state.geo, {
      lighting: state.project.settings.lighting,
      quality: state.project.settings.quality || 'realistic',
    });
    toast(state.project.settings.lighting === 'night' ? 'إضاءة ليل' : 'إضاءة نهار');
  });

  $('#btnPano').addEventListener('click', async () => {
    const data = panorama3D();
    if (!data) { toast(isEn() ? 'Open the 3D view first' : 'افتح المنظور الأول'); return; }
    const labelled = await brandStripImage(data, 'بانوراما 360');
    const ok = await saveImageData(labelled, safeImageName(brand().company || state.project.name, '-360.png'));
    if (ok) toast(isEn() ? 'Panorama exported (2048x1024)' : 'تم تصدير البانوراما 360');
  });

  $('#btnVR').addEventListener('click', async () => {
    const st = await vrStatus3D();
    if (!st.supported) {
      const reason = st.reason === 'no-xr-api'
        ? (isEn()
          ? 'This browser has no WebXR support. VR needs a WebXR-capable browser over HTTPS and a connected headset (or the phone in a Cardboard-style viewer).'
          : 'المتصفح ده مش بيدعم WebXR. الواقع الافتراضي محتاج متصفح يدعم WebXR على HTTPS وسماعة موصولة (أو الموبايل في حامل Cardboard).')
        : st.reason === 'no-immersive-vr-device'
          ? (isEn()
            ? 'WebXR is available but no VR headset is connected, so an immersive-vr session cannot start here.'
            : 'WebXR موجود لكن مفيش سماعة VR موصولة، فمش ممكن تبدأ جلسة immersive-vr هنا.')
          : (isEn() ? 'VR check failed: ' : 'فحص الواقع الافتراضي فشل: ') + String(st.reason || '');
      openModal(`<h3>${isEn() ? 'VR / WebXR' : 'الواقع الافتراضي / WebXR'}</h3>
        <p class="hintline">${escapeHtml(reason)}</p>
        <div class="modal-actions"><button class="btn ghost" id="vrClose">${isEn() ? 'Close' : 'إغلاق'}</button></div>`);
      $('#vrClose').addEventListener('click', closeModal);
      return;
    }
    const res = await startVR3D();
    if (!res.started) toast(isEn() ? 'Could not start the VR session' : 'مش ممكن تبدأ جلسة الواقع الافتراضي');
    else toast(isEn() ? 'VR session started - put the headset on' : 'جلسة الواقع الافتراضي بدأت — البس السماعة');
  });

  $('#btnDim').addEventListener('click', () => {
    plan.dimMode = !plan.dimMode;
    plan.dimStart = null;
    $('#btnDim').classList.toggle('active', plan.dimMode);
    toast(plan.dimMode ? 'المقاس اليدوي: اضغط نقطتين على الرسم' : 'المقاس اليدوي اتقفل');
  });

  $('#zoomIn').addEventListener('click', () => plan.zoomAt(1.2));
  $('#zoomOut').addEventListener('click', () => plan.zoomAt(1 / 1.2));
  $('#zoomFit').addEventListener('click', () => { plan.fit(); plan.render(); });

  $('#wallChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-wallchip]');
    if (!b) return;
    state.wallId = b.dataset.wallchip;
    plan.setWall(state.wallId);
    refreshWallChips();
  });

  $('#projectName').addEventListener('click', renameModal);
  $('#btnUndo').addEventListener('click', undo);
  $('#btnInfo').addEventListener('click', infoModal);
  // لوحة الموبايل: bottom sheet بيتسحب
  (() => {
    const panel = $('#panel'), handle = $('#sheetHandle');
    if (!panel || !handle) return;
    let drag = null;
    const sheetH = () => panel.getBoundingClientRect().height;
    const peek = () => 58;
    handle.addEventListener('pointerdown', (e) => {
      drag = { y: e.clientY, open: panel.classList.contains('open') };
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* مش لازم */ }
    });
    handle.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dy = e.clientY - drag.y;
      if (Math.abs(dy) < 8) return;
      const isOpen = dy < 0 ? true : false;
      panel.classList.toggle('open', isOpen ? true : (dy > 40 ? false : drag.open));
    });
    handle.addEventListener('pointerup', () => {
      if (!drag) return;
      const dy = 0;
      void dy; drag = null;
    });
    handle.addEventListener('click', () => panel.classList.toggle('open'));
  })();

  $('#btnDocs').addEventListener('click', documentsModal);
  if (typeof window !== 'undefined') { window.__okClientImage = clientImage; window.__okSaveImage = saveImage; }
  const bqi = $('#btnHQ'); if (bqi) bqi.addEventListener('click', () => clientImage());
  const bsi = $('#btnSaveImg'); if (bsi) bsi.addEventListener('click', () => { const v = state.mode; saveImage(v === 'three' ? 'three' : v === 'elevation' ? 'elevation' : 'plan'); });
  const bc = $('#btnClient'); if (bc) bc.addEventListener('click', () => { if (!can('clientExport')) { toast('الدور الحالي مش مسموح له بالتصدير للعميل'); return; } closeModal(); clientExport(); });
  { const bh = $('#btnHelp'); if (bh) bh.addEventListener('click', () => helpModal()); }
  $('#btnSettings').addEventListener('click', settingsModal);
  $('#btnNew').addEventListener('click', newProjectModal);
  $('#btnSave').addEventListener('click', () => saveCurrent(true));
  $('#btnOpen').addEventListener('click', openProjectsModal);
  $('#btnSuppliers').addEventListener('click', () => suppliersModal());
  $('#btnMore').addEventListener('click', moreMenu);

  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });

  $('#importFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const obj = await store.importProject(file);
      if (obj) {
        obj.id = obj.id || uid();
        setProject(obj, true);
        toast('تم استيراد المشروع');
      }
    } catch (err) { toast('الملف مش صالح'); }
  });

  document.addEventListener('keydown', (e) => {
    const typing0 = /INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName);
    if (!typing0 && (e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
      e.preventDefault(); saveCurrent(true); return;
    }
    if (!typing0 && state.selection && state.selection.kind === 'unit' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
      const u = state.project.units.find(x => x.id === state.selection.id);
      const wall = u && state.geo.walls.find(w => w.id === u.wallId);
      if (u && wall) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 5;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const d = e.key === 'ArrowRight' ? step : -step;
          u.offset = Math.max(0, Math.min(wall.len - u.width, (Number(u.offset) || 0) + d));
        } else {
          const d = e.key === 'ArrowUp' ? step : -step;
          u.dy = (Number(u.dy) || 0) + d;
        }
        state.dirty = true;
        commit();
      }
    }
    if (e.key === 'Escape') { closeModal(); return; }
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName);
    if (typing) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.selection && state.selection.kind === 'unit') {
      e.preventDefault();
      deleteUnit(state.selection.id);
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveCurrent(true);
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      documentsModal();
    }
    if (e.key === 'F5') { e.preventDefault(); state.mode = 'plan'; renderStage(); plan.fit(); plan.render(); refreshWallChips(); }
    if (e.key === 'F11') { e.preventDefault(); state.mode = 'elevation'; renderStage(); plan.fit(); plan.render(); refreshWallChips(); }
    if (e.key === 'F3') { e.preventDefault(); state.mode = 'three'; renderStage(); }
    if (e.key === '+' || e.key === '=') plan.zoomAt(1.15);
    if (e.key === '-') plan.zoomAt(1 / 1.15);
    if (state.selection && state.selection.kind === 'unit' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      const u = state.project.units.find(x => x.id === state.selection.id);
      const wall = state.geo.walls.find(w => w.id === u.wallId);
      const max = Math.max(0, (wall ? wall.len : 0) - u.width);
      const step = (e.shiftKey ? 1 : 5) * (e.key === 'ArrowRight' ? 1 : -1);
      pushHistory();
      u.offset = Math.max(0, Math.min(max, u.offset + step));
      state.dirty = true;
      commit();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && state.selection && state.selection.kind === 'unit') {
      e.preventDefault();
      duplicateUnit(state.selection.id);
    }
  });

  setInterval(() => { if (state.dirty) saveCurrent(false); }, 30000);
}

/* ---------------- حفظ وفتح ---------------- */
async function saveCurrent(loud) {
  if (!state.project) return;
  try {
    await store.saveProject(state.project);
    state.dirty = false;
    if (loud) toast('تم حفظ المشروع');
  } catch (e) {
    toast('الحفظ فشل: ' + (e && e.message ? e.message : ''));
  }
}

function renameModal() {
  openModal(`
    <h3>اسم المشروع</h3>
    <p class="sub">الاسم بيظهر في قائمة المشاريع وفي الملف المصدَّر.</p>
    <label class="field"><span>الاسم</span><input type="text" id="renameInput" value="${escapeHtml(state.project.name)}"></label>
    <div class="modal-actions">
      <button class="btn primary" id="renameOk">حفظ الاسم</button>
      <button class="btn ghost" id="renameCancel">إلغاء</button>
    </div>`);
  const inp = $('#renameInput');
  inp.focus(); inp.select();
  $('#renameOk').addEventListener('click', () => {
    const v = inp.value.trim();
    if (v) { state.project.name = v; state.dirty = true; updateProjectName(); saveCurrent(false); }
    closeModal();
  });
  $('#renameCancel').addEventListener('click', closeModal);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#renameOk').click(); });
}

function newProjectModal() {
  openModal(`
    <h3>مشروع جديد</h3>
    <p class="sub">اختار شكل الغرفة وابدأ.</p>
    <label class="field"><span>اسم المشروع</span><input type="text" id="newName" value="مشروع جديد"></label>
    <label class="field"><span>شكل الغرفة</span>
      <select id="newShape">
        <option value="line">مستطيل (خط مستقيم)</option>
        <option value="l">شكل L</option>
        <option value="u">شكل U</option>
        <option value="free">حر (أنا هعدّل الحيطان)</option>
      </select>
    </label>
    <div class="modal-actions">
      <button class="btn primary" id="newOk">إنشاء</button>
      <button class="btn ghost" id="newCancel">إلغاء</button>
    </div>`);
  $('#newOk').addEventListener('click', () => {
    const name = ($('#newName').value || 'مشروع جديد').trim();
    const shape = $('#newShape').value;
    const p = blankProject(name);
    if (shape !== 'free') {
      const { walls, angles } = wallsFromPoints(presetPoints(shape));
      p.room.walls = walls; p.room.angles = angles;
    }
    setProject(p, true);
    saveCurrent(false);
    closeModal();
    toast('مشروع جديد جاهز');
    if (!tourDone()) setTimeout(() => startTour(), 900);
  });
  $('#newCancel').addEventListener('click', closeModal);
}

async function openProjectsModal() {
  const list = await store.listProjects();
  const items = list.length ? list.map(p => `
    <div class="proj-item" data-open="${p.id}">
      <div class="meta">
        <div class="nm">${escapeHtml(p.name)}</div>
        <div class="dt">${new Date(p.updatedAt).toLocaleString('ar-EG-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })} · ${p.unitCount || 0} وحدة</div>
      </div>
      <button class="btn ghost small" data-open="${p.id}">فتح</button>
      <button class="btn danger small" data-delproj="${p.id}">حذف</button>
    </div>`).join('') : '<div class="empty">مفيش مشاريع محفوظة لسه</div>';
  openModal(`
    <h3>المشاريع المحفوظة</h3>
    <p class="sub">كل المشاريع على جهازك.</p>
    ${items}
    <div class="modal-actions">
      <button class="btn ghost" id="impBtn">استيراد ملف</button>
      <button class="btn ghost" id="openCancel">إغلاق</button>
    </div>`);
  $('#openCancel').addEventListener('click', closeModal);
  $('#impBtn').addEventListener('click', async () => {
    closeModal();
    const obj = await store.importProject(null);
    if (obj) { obj.id = obj.id || uid(); setProject(obj, true); toast('تم استيراد المشروع'); }
  });
  bindModalClick( async (e) => {
    const del = e.target.closest('[data-delproj]');
    if (del) {
      e.stopPropagation();
      await store.deleteProject(del.dataset.delproj);
      openProjectsModal();
      return;
    }
    const op = e.target.closest('[data-open]');
    if (op) {
      const p = await store.getProject(op.dataset.open);
      if (p) { setProject(normalize(p), true); closeModal(); toast('تم فتح المشروع'); }
    }
  });
}

function moreMenu() {
  openModal(`
    <h3>المزيد</h3>
    <div class="menu-list">
      <button id="mExport">نسخة احتياطية (JSON)</button>
      <button id="mImport">استيراد مشروع من ملف</button>
      <button id="mDemo">${isEn() ? 'Open the sample project' : 'فتح المثال الجاهز'}</button>
      <button id="mInfo">بيانات المشروع والعميل</button>
      ${can('settings') ? '<button id="mSettings">إعدادات (العملة والأسعار)</button>' : ''}
      <button id="mStats">إحصائيات المشروع</button>
      <button id="mDxf">استيراد غرفة من ملف DXF</button>
      <button id="mDocs">المستندات (فاتورة، أمر شراء، قوائم قطع، رسم رخامة)</button>
      <button id="mUndo">تراجع عن آخر تعديل</button>
      <button id="mHome">الشاشة الرئيسية</button>
      ${can('crm') ? '<button id="mCrm">حالة العميل وعروض السعر</button>' : ''}
      ${can('stock') ? '<button id="mOffcuts">مخزون بواقي الألواح</button>' : ''}
      ${can('stock') ? '<button id="mStock">المخزون والتكلفة الفعلية</button>' : ''}
      ${can('rules') ? '<button id="mWorkshop">قواعد الورشة</button>' : ''}
      <button id="mRole">المستخدم والدور (${roleLabel(currentRole())})</button>
      <button id="mInstall">تثبيت البرنامج على الجهاز</button>
      <button id="mAbout">${isEn() ? 'About' : 'عن البرنامج'}</button>
    </div>
    <div class="modal-actions"><button class="btn ghost" id="mClose">إغلاق</button></div>`);
  const on = (sel, fn) => { const el = $(sel); if (el) el.addEventListener('click', fn); };
  on('#mClose', closeModal);
  const mWs = $('#mWorkshop');
  if (mWs) mWs.addEventListener('click', () => { closeModal(); workshopModal(); });
  const mInst = $('#mInstall');
  if (mInst) mInst.addEventListener('click', async () => {
    const ev = window.__okInstall;
    if (ev && ev.prompt) { ev.prompt(); const r = await ev.userChoice; window.__okInstall = null; toast(r && r.outcome === 'accepted' ? 'البرنامج بيتثبت' : 'تقدر تثبته من قائمة المتصفح'); return; }
    toast('من قائمة المتصفح: تثبيت / إضافة للشاشة الرئيسية');
  });
  const mRoleBtn = $('#mRole');
  if (mRoleBtn) mRoleBtn.addEventListener('click', () => { closeModal(); switchRoleModal(); });
  const mStk = $('#mStock');
  if (mStk) mStk.addEventListener('click', () => { closeModal(); stockModal(); });
  const mOff = $('#mOffcuts');
  if (mOff) mOff.addEventListener('click', () => { closeModal(); offcutsModal(); });
  const mCrm = $('#mCrm');
  if (mCrm) mCrm.addEventListener('click', () => { closeModal(); crmModal(); });
  const mHome = $('#mHome');
  if (mHome) mHome.addEventListener('click', () => { closeModal(); showWelcome(); });
  on('#mExport', async () => {
    await store.exportProject(state.project);
    closeModal();
    toast('تم تصدير الملف');
  });
  on('#mImport', async () => {
    closeModal();
    const obj = await store.importProject(null);
    if (obj) { obj.id = obj.id || uid(); setProject(obj, true); toast('تم استيراد المشروع'); }
  });
  on('#mDemo', () => { setProject(demoProject(), true); saveCurrent(false); closeModal(); toast('تم فتح المثال'); });
  on('#mInfo', () => { closeModal(); infoModal(); });
  on('#mSettings', () => { closeModal(); settingsModal(); });
  on('#mStats', () => { closeModal(); statsModal(); });
  on('#mDxf', () => { closeModal(); dxfImport(); });
  on('#mDocs', () => { closeModal(); documentsModal(); });
  on('#mUndo', () => { closeModal(); undo(); });
  on('#mAbout', () => {
    openModal(`
      <h3>أوربت كيتشن</h3>
      <p class="sub">برنامج تصميم مطابخ — نسخة 1.0</p>
      <p class="hintline">رسم الغرفة، تركيب الوحدات على الحيطان، واجهة لكل حيطة، منظور ثلاثي الأبعاد، جدول كميات وأسعار، وحفظ المشاريع على جهازك. البرنامج بيشتغل من غير إنترنت.</p>
      <div class="modal-actions"><button class="btn ghost" id="abClose">إغلاق</button></div>`);
    $('#abClose').addEventListener('click', closeModal);
  });
}

function printQuote() {
  const p = state.project;
  const q = computeQuote(p);
  const rows = q.rows.map(r => `<tr><td>${r.label}</td><td>${r.count}</td><td>${fmtM(r.cm)}</td><td>${money(r.price)}</td><td>${money(r.total)}</td></tr>`).join('');
  const top = `<tr><td>سطح العمل (رخامة)</td><td>-</td><td>${fmtM(q.top.meters * 100)}</td><td>${money(q.top.price)}</td><td>${q.includeTop ? money(q.top.total) : '—'}</td></tr>`;
  let area = document.getElementById('printArea');
  if (!area) {
    area = document.createElement('div');
    area.id = 'printArea';
    document.body.appendChild(area);
  }
  area.innerHTML = `
    ${brandHeaderHTML({ big: false }).replace(/class="br-/g, 'style="margin:0" class="pr-brand br-')}
    <div class="print-head">
      <div>
        <h1>عرض سعر — ${escapeHtml(p.name)}</h1>
        <div class="print-sub">${brand().company ? escapeHtml(brand().company) : 'أوربت كيتشن · تصميم مطابخ'}</div>
      </div>
      <div class="print-date">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
    </div>
    <table class="print-table">
      <thead><tr><th>البند</th><th>العدد</th><th>الأمتار</th><th>سعر المتر</th><th>الإجمالي</th></tr></thead>
      <tbody>${rows}${top}<tr class="ptotal"><td colspan="4">الإجمالي</td><td>${money(q.total)} ${curLabel(q.currency)}</td></tr></tbody>
    </table>
    <div class="print-foot">${isEn() ? 'Room area' : 'مساحة الغرفة'}: ${fmtArea(state.geo ? state.geo.area : 0)} ${isEn() ? 'm²' : 'م²'} · ${isEn() ? 'Units' : 'عدد الوحدات'}: ${q.unitCount}${brand().foot1 ? `<br>${escapeHtml(brand().foot1)}` : ''}${brand().foot2 ? `<br>${escapeHtml(brand().foot2)}` : ''}</div>`;
  document.body.classList.add('printing');
  setTimeout(() => {
    try { paginateArea(area); } catch (e) { /* لو التقسيم فشل نطبع زي ما هو */ }
    window.print();
    document.body.classList.remove('printing');
  }, 60);
}


function addExtraModal() {
  openModal(`
    <h3>بند إضافي</h3>
    <p class="sub">بند بدون رسم — بيظهر في عرض السعر بس (زي جهاز أو تركيب).</p>
    <label class="field"><span>الاسم</span><input type="text" id="exName" placeholder="مثال: تركيب وضبط"></label>
    <label class="field"><span>العدد</span><input type="number" id="exQty" value="1" min="1" step="1"></label>
    <label class="field"><span>السعر</span><input type="number" id="exPrice" value="0" min="0" step="50"></label>
    <div class="modal-actions">
      <button class="btn primary" id="exOk">إضافة</button>
      <button class="btn ghost" id="exCancel">إلغاء</button>
    </div>`);
  $('#exCancel').addEventListener('click', closeModal);
  $('#exOk').addEventListener('click', () => {
    const name = ($('#exName').value || '').trim() || 'بند';
    pushHistory();
    state.project.extras.push({ id: uid(), name, qty: Math.max(1, Number($('#exQty').value) || 1), price: Math.max(0, Number($('#exPrice').value) || 0) });
    state.dirty = true;
    commit();
    closeModal();
  });
}

function linearsModal() {
  const l = state.project.linears;
  openModal(`
    <h3>القطع الخطية</h3>
    <p class="sub">بتتحسب أوتوماتيك من الوحدات: الرخامة والبلاك من الوحدات الأرضية، والإفريز والكورنيش من العلوية.</p>
    ${[['top', 'سطح عمل (رخامة)'], ['plinth', 'بلاك (قاعدة)'], ['pelmet', 'إفريز علوي'], ['cornice', 'كورنيش'], ['edge', 'حواف']].map(([k, n]) => `
      <label class="field"><span>${n}</span><input type="checkbox" id="lin_${k}" ${l[k] ? 'checked' : ''} style="width:auto"></label>`).join('')}
    <h4 style="margin-top:14px">تشكيل حافة سطح العمل</h4>
    <label class="field"><span>نوع الحافة</span>
      <select id="edgeProfile">${Object.values(EDGE_PROFILES).map(pf => `<option value="${pf.key}"${((state.project.settings || {}).edgeProfile || 'straight') === pf.key ? ' selected' : ''}>${isEn() ? pf.labelEn : pf.label}${pf.add ? ` (+${pf.add}/م)` : ''}</option>`).join('')}</select>
    </label>
    <div class="modal-actions"><button class="btn primary" id="linOk">تم</button></div>`);
  $('#linOk').addEventListener('click', () => {
    pushHistory();
    for (const k of ['top', 'plinth', 'pelmet', 'cornice', 'edge']) {
      state.project.linears[k] = $('#lin_' + k).checked;
    }
    state.project.settings = state.project.settings || {};
    state.project.settings.edgeProfile = $('#edgeProfile').value;
    if (state.project.settings.edgeProfile !== 'straight') state.project.linears.edge = true;
    state.project.includeTop = state.project.linears.top;
    state.dirty = true;
    commit();
    closeModal();
  });
}


function pieceModal() {
  openModal(`
    <h3>قطعة مخصصة</h3>
    <p class="sub">أي جهاز أو قطعة مش في المكتبة — اسمها وأبعادها، وتتضاف للمكتبة وتتكرر زي باقي الأجهزة.</p>
    <label class="field"><span>الاسم</span><input type="text" id="pcName" placeholder="مثال: غسالة فوق أوتوماتيك 8 كيلو"></label>
    <label class="field"><span>النوع</span>
      <select id="pcGrp">
        <option value="app">جهاز (بيحتاج مأخذ كهرباء)</option>
        <option value="decor">قطعة / تجهيز</option>
      </select>
    </label>
    <div class="editor" style="margin-top:0">
      <div class="grid">
        <label>العرض (سم)<input type="number" id="pcW" value="60" step="5" min="10"></label>
        <label>العمق (سم)<input type="number" id="pcD" value="60" step="5" min="10"></label>
        <label>الارتفاع (سم)<input type="number" id="pcH" value="85" step="5" min="5"></label>
        <label>السعر<input type="number" id="pcPrice" value="0" step="100" min="0"></label>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn primary" id="pcOk">أضف للمكتبة</button>
      <button class="btn ghost" id="pcCancel">إلغاء</button>
    </div>`);
  $('#pcCancel').addEventListener('click', closeModal);
  $('#pcOk').addEventListener('click', () => {
    const label = ($('#pcName').value || '').trim();
    if (!label) { toast('اكتب اسم القطعة'); return; }
    const grp = $('#pcGrp').value;
    const val = {
      id: 'cd_' + uid(), label, grp,
      w: Math.max(10, Number($('#pcW').value) || 60),
      d: Math.max(10, Number($('#pcD').value) || 60),
      h: Math.max(5, Number($('#pcH').value) || 85),
      power: grp === 'app',
      price: Math.max(0, Number($('#pcPrice').value) || 0),
    };
    pushHistory();
    state.project.customDecor = state.project.customDecor || [];
    state.project.customDecor.push(val);
    registerCustomDecor([val]);
    const dg = $('#decorGroup'); if (dg) { dg.dataset.built = ''; delete dg.dataset.built; }
    state.dirty = true;
    commit();
    closeModal();
    toast('اتضافت للمكتبة: ' + label);
  });
}



/* ---------------- جولة سريعة + مساعدة ---------------- */
const TOUR_STEPS = [
  { sel: '[data-tab="catalog"]', title: '1) منين تجيب القطع', text: 'تبويب «الكتالوج» فيه كل حاجة: أرضي، علوي، طويل، وأجهزة.' },
  { sel: '#catWidths, .widths', title: '2) نزّل قطعة على الحيطة', text: 'دوس على المقاس الجاهز (40…120) فينزل على الحيطة فورًا، أو اكتب مقاسك في «مقاس مخصص».' },
  { sel: '.vtab[data-view="plan"]', title: '3) حرّك وغيّر المقاس', text: 'اسحب القطعة بالماوس على المسقط، ولوحة «تعديل» بتغيّر العرض والعمق والارتفاع.' },
  { sel: '[data-tab="room"]', title: '4) غيّر شكل المطبخ', text: 'من «الغرفة» → «قالب سريع»: خط مستقيم / شكل L / شكل U / حر، وكذلك سُمك الحيطة.' },
  { sel: '.vtab[data-view="three"]', title: '5) شوفه 3D واطلع صورة', text: '«منظور 3D» للعرض، وزرار «صورة للعميل» في الشريط الجانبي بيطلع رندر بجودة عالية بالبراندنج.' },
];
function tourDone() { return localStorage.getItem('orbitKitchen.tour.v1') === '1'; }
function endTour() { localStorage.setItem('orbitKitchen.tour.v1', '1'); const o = document.getElementById('tour'); if (o) o.remove(); }
function startTour() {
  if (document.getElementById('tour')) return;
  try {
    const planTab = document.querySelector('.vtab[data-view="plan"]');
    if (planTab && !planTab.classList.contains('on')) planTab.click();
    const catTab = document.querySelector('[data-tab="catalog"]');
    if (catTab) catTab.click();
  } catch (e) { /* ignore */ }
  let i = 0;
  const root = document.createElement('div');
  root.id = 'tour';
  root.innerHTML = '<div class="tour-hole"></div><div class="tour-card"><div class="tour-step"></div><h4></h4><p></p><div class="tour-actions"><button class="btn primary small" id="tourNext">التالي</button><button class="btn ghost small" id="tourSkip">تخطي</button></div></div>';
  document.body.appendChild(root);
  const hole = root.querySelector('.tour-hole'), card = root.querySelector('.tour-card');
  const place = () => {
    const st = TOUR_STEPS[i];
    const el = document.querySelector(st.sel);
    if (!el) { i++; if (i >= TOUR_STEPS.length) { endTour(); return; } place(); return; }
    const r = el.getBoundingClientRect();
    const pad = 8;
    hole.style.left = (r.left - pad) + 'px'; hole.style.top = (r.top - pad) + 'px';
    hole.style.width = (r.width + pad * 2) + 'px'; hole.style.height = (r.height + pad * 2) + 'px';
    const cw = 300;
    let left = Math.min(window.innerWidth - cw - 16, Math.max(16, r.left + r.width / 2 - cw / 2));
    let top = r.bottom + 14;
    if (top + 190 > window.innerHeight) top = Math.max(16, r.top - 200);
    card.style.left = left + 'px'; card.style.top = top + 'px';
    card.querySelector('.tour-step').textContent = `${i + 1} / ${TOUR_STEPS.length}`;
    card.querySelector('h4').textContent = st.title;
    card.querySelector('p').textContent = st.text;
    card.querySelector('#tourNext').textContent = i === TOUR_STEPS.length - 1 ? 'تمام' : 'التالي';
  };
  place();
  root.querySelector('#tourSkip').addEventListener('click', endTour);
  root.querySelector('#tourNext').addEventListener('click', () => {
    i++;
    if (i >= TOUR_STEPS.length) { endTour(); return; }
    place();
  });
  window.addEventListener('resize', () => { const o = document.getElementById('tour'); if (o) place(); }, { once: true });
}

function helpModal() {
  openModal(`
    <h3>مساعدة سريعة</h3>
    <p class="sub">ست خطوات بتغطي كل اللي محتاجه في البرنامج.</p>
    <ol class="help-list">
      <li><b>حيطة:</b> تبويب «الغرفة» → «حيطان الغرفة» → «+ حيطة»، والطول والارتفاع من نفس التبويب.</li>
      <li><b>إضافة وحدة:</b> «الكتالوج» → أرضي/علوي/طويل → دوس المقاس، أو «مقاس مخصص» واكتب العرض/العمق/الارتفاع.</li>
      <li><b>تحريك ومقاس:</b> اسحب القطعة على «مسقط علوي»، ولوحة «تعديل» فيها العرض/العمق/الارتفاع.</li>
      <li><b>جهاز:</b> «الكتالوج» → «أجهزة وتجهيزات» → «+ قطعة» (حوض، بوتاجاز، تلاجة…) وبعدين دوس مكانه على الحيطة.</li>
      <li><b>مسح:</b> علامة «✕» جانب العنصر، أو «حذف» في لوحة التعديل، أو زرار Delete من الكيبورد.</li>
      <li><b>شكل المطبخ:</b> «الغرفة» → «قالب سريع» → خط مستقيم / شكل L / شكل U / حر.</li>
    </ol>
    <div class="modal-actions">
      <button class="btn primary" id="helpTour">ابدأ الجولة السريعة</button>
      <button class="btn ghost" id="helpClose">إغلاق</button>
    </div>`);
  $('#helpClose').addEventListener('click', closeModal);
  $('#helpTour').addEventListener('click', () => { closeModal(); startTour(); });
}

/* ---------------- صفحة الأصناف والأسعار ---------------- */
function pricesPage() {
  if (!can('prices')) { toast('الأسعار مش مسموحة للدور الحالي'); return; }
  const p = state.project;
  if (!p) return;
  const prices = Object.assign({}, DEFAULT_PRICES, p.prices || {});
  const typeRows = TYPE_ORDER.map(t => `<tr><td>${TYPES[t].label}</td>
      <td class="c"><input type="number" id="pr_${t}" value="${Math.round(Number(prices[t]) || 0)}" step="50" min="0" style="width:120px;padding:6px 8px;border:1px solid #E7E4DE;border-radius:8px"></td></tr>`).join('');
  const linRows = Object.keys(LINEARS).map(k => `<tr><td>${LINEARS[k].label}</td>
      <td class="c"><input type="number" id="pl_${k}" value="${Math.round(Number(prices[k]) || 0)}" step="25" min="0" style="width:120px;padding:6px 8px;border:1px solid #E7E4DE;border-radius:8px"></td></tr>`).join('');
  const items = (p.catalog || []).map((c, i) => `<tr>
      <td>${escapeHtml(c.code || 'صنف')}</td>
      <td>${(TYPES[c.type] || {}).label || c.type}</td>
      <td class="c">${Math.round(c.w)}×${Math.round(c.d)}×${Math.round(c.h)}</td>
      <td class="c">${money(c.price)}</td>
      <td class="c"><button class="btn ghost small" data-pedit="${i}">تعديل</button>
        <button class="btn danger small" data-pdel="${i}">حذف</button></td></tr>`).join('')
    || `<tr><td colspan="5" class="c" style="color:#8A9099">مفيش أصناف مخصصة لسه — اضغط «+ صنف جديد»</td></tr>`;
  openModal(`
    <h3>الأصناف والأسعار</h3>
    <p class="sub">أسعار المتر لكل نوع + أصنافك المخصصة. بتتحفظ مع المشروع ومع بروفايل العميل.</p>
    <div class="editor" style="margin-top:0">
      <div class="grid" style="grid-template-columns:1fr 1fr;gap:14px">
        <div>
          <h4 style="margin:0 0 6px;font-size:13px;color:#6E7681">أسعار المتر (${curLabel((p.settings && p.settings.currency) || 'ج.م')})</h4>
          <table class="pg-table"><tbody>${typeRows}</tbody></table>
        </div>
        <div>
          <h4 style="margin:0 0 6px;font-size:13px;color:#6E7681">القطع الخطية (بالمتر)</h4>
          <table class="pg-table"><tbody>${linRows}</tbody></table>
        </div>
      </div>
    </div>
    <h4 style="margin:14px 0 6px;font-size:13px;color:#6E7681">أصنافي المخصصة</h4>
    <table class="pg-table"><thead><tr><th>الاسم</th><th>النوع</th><th>المقاس</th><th>السعر</th><th></th></tr></thead>
      <tbody>${items}</tbody></table>
    <div class="modal-actions" style="flex-wrap:wrap;gap:8px">
      <button class="btn primary" id="prSave">حفظ</button>
      <button class="btn ghost" id="prToProfile">حفظ في بروفايل العميل</button>
      <button class="btn ghost" id="prNew">+ صنف جديد</button>
      <button class="btn ghost" id="prClose">إغلاق</button>
    </div>`);
  const collect = () => {
    const out = Object.assign({}, p.prices || {});
    TYPE_ORDER.forEach(t => { const el = $('#pr_' + t); if (el) out[t] = Math.max(0, Number(el.value) || 0); });
    Object.keys(LINEARS).forEach(k => { const el = $('#pl_' + k); if (el) out[k] = Math.max(0, Number(el.value) || 0); });
    return out;
  };
  $('#prClose').addEventListener('click', closeModal);
  $('#prNew').addEventListener('click', () => catalogItemModal(null));
  $('#prSave').addEventListener('click', () => {
    pushHistory();
    p.prices = collect();
    state.dirty = true;
    commit();
    closeModal();
    toast('الأسعار اتحفظت');
  });
  $('#prToProfile').addEventListener('click', () => {
    const b = brand();
    if (!b.company) { toast('اكتب اسم الشركة في البروفايل الأول'); return; }
    p.prices = collect();
    const list = brandProfiles();
    const i = list.findIndex(x => x.company === b.company);
    const prof = i >= 0 ? list[i] : Object.assign({}, b);
    prof.prices = p.prices;
    prof.catalog = JSON.parse(JSON.stringify(p.catalog || []));
    if (i >= 0) list[i] = prof; else list.push(prof);
    saveBrandProfiles(list);
    state.dirty = true;
    commit();
    closeModal();
    toast('الأسعار اتحفظت في بروفايل ' + b.company);
  });
  document.querySelectorAll('#modal [data-pedit]').forEach(btn => btn.addEventListener('click', () => {
    const it = (p.catalog || [])[Number(btn.dataset.pedit)];
    if (it) catalogItemModal(it);
  }));
  document.querySelectorAll('#modal [data-pdel]').forEach(btn => btn.addEventListener('click', () => {
    const i = Number(btn.dataset.pdel);
    if (!(p.catalog || [])[i]) return;
    pushHistory();
    p.catalog.splice(i, 1);
    state.dirty = true;
    commit();
    closeModal();
    pricesPage();
    toast('الصنف اتحذف');
  }));
}

function catalogItemModal(item) {
  const isNew = !item;
  const c = item || { id: uid(), code: '', type: 'base', w: 60, d: 60, h: 85, price: 0, supplier: '' };
  openModal(`
    <h3>${isNew ? 'صنف جديد' : 'تعديل صنف'}</h3>
    <p class="sub">الأصناف المخصصة بتظهر كأزرار جوه الكتالوج، وبتحمل أبعادها وسعرها.</p>
    <label class="field"><span>الكود / الاسم</span><input type="text" id="ciCode" value="${escapeHtml(c.code)}" placeholder="مثال: BA60"></label>
    <label class="field"><span>النوع</span>
      <select id="ciType">${Object.values(TYPES).map(t => `<option value="${t.key}"${t.key === c.type ? ' selected' : ''}>${t.label}</option>`).join('')}</select>
    </label>
    <div class="editor" style="margin-top:0">
      <div class="grid">
        <label>العرض (سم)<input type="number" id="ciW" value="${Math.round(c.w)}" step="5"></label>
        <label>${isEn() ? 'Depth (cm)' : 'العمق (سم)'}<input type="number" id="ciD" value="${Math.round(c.d)}" step="5"></label>
        <label>الارتفاع (سم)<input type="number" id="ciH" value="${Math.round(c.h)}" step="5"></label>
        <label>سعر الوحدة<input type="number" id="ciPrice" value="${Math.round(c.price)}" step="50"></label>
      </div>
    </div>
    <label class="field" style="margin-top:10px"><span>المورد</span><input type="text" id="ciSupplier" value="${escapeHtml(c.supplier || '')}"></label>
    <div class="modal-actions">
      <button class="btn primary" id="ciOk">حفظ</button>
      ${isNew ? '' : '<button class="btn danger" id="ciDel">حذف</button>'}
      <button class="btn ghost" id="ciCancel">إلغاء</button>
    </div>`);
  $('#ciCancel').addEventListener('click', closeModal);
  if (!isNew) {
    $('#ciDel').addEventListener('click', () => {
      state.project.catalog = state.project.catalog.filter(x => x.id !== c.id);
      state.dirty = true;
      commit();
      closeModal();
    });
  }
  $('#ciOk').addEventListener('click', () => {
    const val = {
      id: c.id,
      code: ($('#ciCode').value || '').trim() || 'صنف',
      type: $('#ciType').value,
      w: Math.max(20, Number($('#ciW').value) || 60),
      d: Math.max(20, Number($('#ciD').value) || 60),
      h: Math.max(20, Number($('#ciH').value) || 85),
      price: Math.max(0, Number($('#ciPrice').value) || 0),
      supplier: ($('#ciSupplier').value || '').trim(),
    };
    pushHistory();
    if (isNew) state.project.catalog.push(val);
    else Object.assign(state.project.catalog.find(x => x.id === c.id), val);
    state.dirty = true;
    commit();
    closeModal();
  });
}

/* ---------------- المستندات والتقارير ---------------- */
function docHead(title) {
  const p = state.project;
  const b = brand();
  const bName = (b.company || '').trim() || 'أوربت كيتشن';
  const bLine = `<div style="display:flex;align-items:center;gap:3mm;margin:0 0 2.5mm">
    ${b.logo ? `<img src="${b.logo}" alt="" style="height:11mm;width:auto;max-width:48mm;object-fit:contain">` : ''}
    <div style="min-width:0">
      <div style="font-weight:800;font-size:13pt;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130mm">${escapeHtml(bName)}</div>
      ${b.tagline ? `<div style="font-size:8.5pt;color:#555;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130mm">${escapeHtml(b.tagline)}</div>` : ''}
    </div>
  </div>`;
  return `<div style="height:1.4mm;background:#1F3A5F;border-radius:1mm;margin:0 0 3mm"></div>
  ${bLine}
  <div class="print-head">
    <div>
      <h1>${escapeHtml(title)}</h1>
      <div class="print-sub">${escapeHtml(p.name)}${p.info.client ? (isEn() ? ' · Client: ' : ' · العميل: ') + escapeHtml(p.info.client) : ''}${p.info.phone ? ' · ' + ltrHTML(p.info.phone) : ''}</div>
    </div>
    <div class="print-date">${new Date().toLocaleDateString(isEn() ? 'en-GB' : 'ar-EG-u-nu-latn')}</div>
  </div>`;
}

function quoteRowsHTML(q) {
  const rows = [];
  const unitWord = (n) => isEn() ? (n === 1 ? 'unit' : 'units') : 'وحدة';
  const U = isEn() ? 'units' : 'وحدة', M = isEn() ? 'm' : 'م', PC = isEn() ? 'pcs' : 'قطعة';
  q.rows.forEach(r => { if (r.count) rows.push([r.label, r.count + ' ' + unitWord(r.count), fmtM(r.cm) + ' ' + M, money(r.price), money(r.total)]); });
  (q.specialRows || []).forEach(r => rows.push([r.label, '1', '-', money(r.price), money(r.total)]));
  q.linearRows.forEach(r => rows.push([r.label, '-', fmtM(r.cm) + ' ' + M, money(r.price), money(r.total)]));
  q.decorRows.forEach(r => rows.push([r.label, r.count + ' ' + PC, '-', money(r.price), money(r.total)]));
  (q.fittingRows || []).forEach(r => rows.push([r.label, (r.count || 1) + ' ' + PC, '-', money(r.price), money(r.total)]));
  q.extraRows.forEach(r => rows.push([r.label, r.count + ' ×', '-', money(r.price), money(r.total)]));
  return rows;
}

function docQuote() {
  const q = computeQuote(state.project);
  const rows = quoteRowsHTML(q).map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
  return docHead(isEn() ? 'Quotation' : 'عرض سعر') + `<table class="print-table">
    <thead><tr><th>${isEn() ? 'Item' : 'البند'}</th><th>${isEn() ? 'Qty' : 'العدد'}</th><th>${isEn() ? 'Quantity' : 'الكمية'}</th><th>${isEn() ? 'Price' : 'السعر'}</th><th>${isEn() ? 'Total' : 'الإجمالي'}</th></tr></thead>
    <tbody>${rows}<tr class="ptotal"><td colspan="4">${isEn() ? 'Total' : 'الإجمالي'}</td><td>${money(q.total)} ${curLabel(q.currency)}</td></tr></tbody>
  </table>
  <div class="print-foot">${isEn() ? 'Room area' : 'مساحة الغرفة'}: ${fmtArea(state.geo ? state.geo.area : 0)} ${isEn() ? 'm²' : 'م²'} · ${isEn() ? 'Units' : 'عدد الوحدات'}: ${q.unitCount}${state.project.info.notes ? '<br>' + escapeHtml(state.project.info.notes) : ''}</div>`;
}

function docInvoice() {
  const q = computeQuote(state.project);
  const rows = quoteRowsHTML(q).map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
  const vat = Math.round(q.total * 0.14);
  return docHead(isEn() ? 'Invoice' : 'فاتورة') + `<table class="print-table">
    <thead><tr><th>${isEn() ? 'Item' : 'البند'}</th><th>${isEn() ? 'Qty' : 'العدد'}</th><th>${isEn() ? 'Quantity' : 'الكمية'}</th><th>${isEn() ? 'Price' : 'السعر'}</th><th>${isEn() ? 'Total' : 'الإجمالي'}</th></tr></thead>
    <tbody>${rows}
      <tr><td colspan="4">${isEn() ? 'Subtotal before VAT' : 'الإجمالي قبل الضريبة'}</td><td>${money(q.total)}</td></tr>
      <tr><td colspan="4">${isEn() ? 'VAT 14%' : 'ضريبة القيمة المضافة 14٪'}</td><td>${money(vat)}</td></tr>
      <tr class="ptotal"><td colspan="4">${isEn() ? 'Total due' : 'الإجمالي المستحق'}</td><td>${money(q.total + vat)} ${curLabel(q.currency)}</td></tr>
    </tbody></table>
    <div class="print-foot">${isEn() ? 'Payment: 50% on signing, the balance on delivery.' : 'الدفع: 50٪ مقدم عند التعاقد، والباقي عند التسليم.'}</div>`;
}

function docPurchaseOrder() {
  const p = state.project;
  const groups = {};
  for (const u of p.units) {
    const ci = (p.catalog || []).find(c => Math.abs(c.w - u.width) < 0.6 && Math.abs(c.d - u.depth) < 0.6 && c.type === u.type);
    const sup = (ci && ci.supplier) || (isEn() ? 'No supplier set' : 'بدون مورد محدد');
    (groups[sup] = groups[sup] || []).push(u);
  }
  const blocks = Object.keys(groups).map(sup => {
    const rows = groups[sup].map(u => `<tr><td>${TYPES[u.type].label}</td><td>${Math.round(u.width)}</td><td>${Math.round(u.depth)}</td><td>${Math.round(u.height)}</td><td>1</td></tr>`).join('');
    return `<h2 style="font-size:12pt;margin:6mm 0 2mm">${escapeHtml(sup)}</h2>
      <table class="print-table"><thead><tr><th>${isEn() ? 'Type' : 'النوع'}</th><th>${isEn() ? 'Width' : 'العرض'}</th><th>${isEn() ? 'Depth' : 'العمق'}</th><th>${isEn() ? 'Height' : 'الارتفاع'}</th><th>${isEn() ? 'Qty' : 'العدد'}</th></tr></thead><tbody>${rows}</tbody></table>`;
  }).join('');
  const sups = (p.settings && p.settings.suppliers) || [];
  const coefTable = sups.length ? `<h2 style="font-size:12pt;margin:8mm 0 2mm">${isEn() ? 'Supplier coefficients' : 'معاملات الموردين'}</h2>
    <table class="print-table"><thead><tr><th>${isEn() ? 'Supplier' : 'المورد'}</th><th>${isEn() ? 'Point value' : 'قيمة النقطة'}</th><th>${isEn() ? 'Purchase coef.' : 'معامل الشراء'}</th><th>${isEn() ? 'Sale coef.' : 'معامل البيع'}</th></tr></thead>
    <tbody>${sups.map(x => `<tr><td>${escapeHtml(x.name || '')}</td><td>${Number(x.pointValue) || 0}</td><td>${Number(x.purchase) || 1}</td><td>${Number(x.sale) || 1}</td></tr>`).join('')}</tbody></table>` : '';
  return docHead(isEn() ? 'Purchase order' : 'أمر شراء') + (blocks || `<p>${isEn() ? 'No units yet.' : 'مفيش وحدات.'}</p>`) + coefTable;
}

function docPartsList() {
  const p = state.project;
  const rows = p.units.map((u, i) => `<tr><td>${i + 1}</td><td>${TYPES[u.type].label}</td><td>${Math.round(u.width)}×${Math.round(u.depth)}×${Math.round(u.height)}</td><td>${escapeHtml((p.room.walls.find(w => w.id === u.wallId) || {}).name || '')}</td><td>${Math.round(u.offset)}</td></tr>`).join('');
  return docHead(isEn() ? 'Parts list (installation)' : 'قائمة الوحدات للتركيب') + `<table class="print-table">
    <thead><tr><th>#</th><th>${isEn() ? 'Type' : 'النوع'}</th><th>${isEn() ? 'Size (W×D×H)' : 'المقاس (ع×ع×ا)'}</th><th>${isEn() ? 'Wall' : 'الحيطة'}</th><th>${isEn() ? 'From wall start' : 'من بداية الحيطة'}</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

function docCuttingList() {
  const p = state.project;
  const rows = p.units.map((u, i) => {
    const w = Math.round(u.width), d = Math.round(u.depth), h = Math.round(u.height);
    return `<tr><td>${i + 1}</td><td>${TYPES[u.type].label}</td><td>${w}</td><td>${d}</td><td>${h}</td>
      <td>${w - 3}</td><td>${h - 3}</td><td>${d}</td><td>${w - 3}</td><td>${h - 3}</td><td>${d}</td></tr>`;
  }).join('');
  const c = isEn() ? ['Type', 'W', 'D', 'H', 'Door 1', 'Door 1', 'Side', 'Door 2', 'Door 2', 'Side']
                   : ['النوع', 'ع', 'ع', 'ا', 'باب 1', 'باب 1', 'جنب', 'باب 2', 'باب 2', 'جنب'];
  return docHead(isEn() ? 'Cutting list' : 'قائمة القطع') + `<table class="print-table">
    <thead><tr><th>#</th>${c.map(x => `<th>${x}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody></table>
    <div class="print-foot">${isEn() ? 'Sizes are nominal for initial fabrication (3 mm edge allowance).' : 'المقاسات تقريبية للتصنيع المبدئي (خصم 3 مم للحواف).'}</div>`;
}

function docWorktop() {
  const p = state.project;
  const segs = p.units.filter(u => u.type === 'base' || u.type === 'drawers');
  const byWall = {};
  segs.forEach(u => { (byWall[u.wallId] = byWall[u.wallId] || []).push(u); });
  const WSD = getWorkshop(p);
  const thk = 4;
  const over = 2;
  let grand = 0;
  const tableRows = [];
  const blocks = Object.keys(byWall).map((wid, wi) => {
    const wall = p.room.walls.find(w => w.id === wid) || {};
    const units = byWall[wid].sort((a, b) => a.offset - b.offset);
    const total = units.reduce((s, u) => s + u.width, 0);
    grand += total;
    const depth = 60;
    const holes = (p.decor || []).filter(d => d.wallId === wid && (d.type === 'sink' || d.type === 'hob'));
    const padL = 70, padR = 40, padT = 46, padB = 46;
    const svgW = 900, drawW = svgW - padL - padR;
    const scale = drawW / Math.max(total, 1);
    const drawD = depth * scale * 0.9;
    const y0 = padT, y1 = padT + drawD;
    const body = `<rect x="${padL}" y="${y0}" width="${total * scale}" height="${drawD}" fill="#efe7da" stroke="#3a3a3a" stroke-width="1.4"/>`;
    const divs = units.slice(1).map((u, i) => {
      const x = padL + units.slice(0, i + 1).reduce((s, z) => s + z.width, 0) * scale;
      return `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="#b9ae9c" stroke-dasharray="4 3"/>`;
    }).join('');
    const front = `<line x1="${padL}" y1="${y1}" x2="${padL + total * scale}" y2="${y1}" stroke="#1F3A5F" stroke-width="3"/>`;
    const dimY = y0 - 22;
    const dim = `<line x1="${padL}" y1="${dimY}" x2="${padL + total * scale}" y2="${dimY}" stroke="#333"/>
      <line x1="${padL}" y1="${dimY - 6}" x2="${padL}" y2="${dimY + 6}" stroke="#333"/>
      <line x1="${padL + total * scale}" y1="${dimY - 6}" x2="${padL + total * scale}" y2="${dimY + 6}" stroke="#333"/>
      <text x="${padL + total * scale / 2}" y="${dimY - 6}" text-anchor="middle" font-size="13" fill="#111">${Math.round(total)} سم</text>`;
    const dimX = padL - 26;
    const dimD = `<line x1="${dimX}" y1="${y0}" x2="${dimX}" y2="${y1}" stroke="#333"/>
      <line x1="${dimX - 6}" y1="${y0}" x2="${dimX + 6}" y2="${y0}" stroke="#333"/>
      <line x1="${dimX - 6}" y1="${y1}" x2="${dimX + 6}" y2="${y1}" stroke="#333"/>
      <text x="${dimX - 10}" y="${(y0 + y1) / 2}" text-anchor="middle" font-size="12" fill="#111" transform="rotate(-90 ${dimX - 10} ${(y0 + y1) / 2})">${depth} سم</text>`;
    const holesSvg = holes.map(d => {
      const def = DECOR[d.type] || { w: 60, d: 50 };
      const hw = Math.min(def.w || 60, 90);
      const hd = Math.min(def.d || 50, 50);
      const x = padL + (Number(d.offset) || 0) * scale;
      const y = y0 + (drawD - hd * scale * 0.9) / 2;
      const label = d.type === 'sink' ? (isEn() ? 'Sink' : 'حوض') : (isEn() ? 'Hob' : 'بوتاجاز');
      return `<rect x="${x}" y="${y}" width="${hw * scale}" height="${hd * scale * 0.9}" fill="#fff" stroke="#b03a2e" stroke-dasharray="5 3"/>
        <text x="${x + (hw * scale) / 2}" y="${y - 4}" text-anchor="middle" font-size="11" fill="#b03a2e">${label} ${hw}×${hd}</text>`;
    }).join('');
    let acc = 0;
    const unitTicks = units.map(u => {
      const x = padL + acc * scale;
      acc += u.width;
      return `<text x="${padL + (acc - u.width / 2) * scale}" y="${y1 + 18}" text-anchor="middle" font-size="11" fill="#555">${Math.round(u.width)}</text>`;
    }).join('');
    tableRows.push(`<tr><td>${escapeHtml(wall.name || `حيطة ${wi + 1}`)}</td><td class="c">${Math.round(total)}</td><td class="c">${depth}</td><td class="c">${holes.length}</td><td>${holes.map(d => (d.type === 'sink' ? 'حوض' : 'بوتاجاز') + ' @ ' + Math.round(Number(d.offset) || 0)).join(' · ') || '—'}</td></tr>`);
    return `<div style="margin-bottom:6mm">
      <h2 style="font-size:11.5pt;margin:4mm 0 1mm">${escapeHtml(wall.name || (isEn() ? 'Wall' : 'حيطة'))} — ${isEn() ? 'piece' : 'قطعة'} ${wi + 1}</h2>
      <svg viewBox="0 0 ${svgW} ${padT + drawD + padB}" style="width:100%;max-width:900px">${body}${divs}${front}${dim}${dimD}${holesSvg}${unitTicks}</svg>
    </div>`;
  }).join('');
  const notes = `<div style="display:flex;gap:6mm;margin-top:4mm;font-size:9.5pt">
    <div style="flex:1;border:0.3mm solid #bbb;border-radius:2mm;padding:3mm">
      <div style="font-weight:700;margin-bottom:2mm">${isEn() ? 'Notes' : 'ملاحظات تنفيذية'}</div>
      <div>• ${isEn() ? 'Thickness' : 'السماكة'}: ${thk} ${isEn() ? 'cm' : 'سم'} · ${isEn() ? 'overhang' : 'بروز أمامي'}: ${over} ${isEn() ? 'cm' : 'سم'}</div>
      <div>• ${isEn() ? 'Front edge' : 'الحرف الأمامي'} — ${escapeHtml(String(WSD.edgeProfile || (isEn() ? 'straight' : 'مستقيم')))}</div>
      <div>• ${isEn() ? 'Cutouts are dashed; measure on site before cutting' : 'القطع (حوض/بوتاجاز) مرسومة بخط متقطع — تتقاس على الطبيعة قبل القص'}</div>
      <div>• ${isEn() ? 'Leave 2 mm silicone gap at walls' : 'سيبة ٢ مم سيليكون عند الحيطة'}</div>
    </div>
    <div style="flex:1">
      <table style="width:100%;border-collapse:collapse;font-size:9.5pt">
        <thead><tr><th style="border-bottom:0.3mm solid #333;text-align:start">${isEn() ? 'Wall' : 'الحيطة'}</th><th>${isEn() ? 'Length' : 'الطول'}</th><th>${isEn() ? 'Depth' : 'العمق'}</th><th>${isEn() ? 'Cutouts' : 'قطع'}</th><th style="text-align:start">${isEn() ? 'Positions' : 'المواضع'}</th></tr></thead>
        <tbody>${tableRows.join('')}</tbody>
        <tfoot><tr><td style="font-weight:700">${isEn() ? 'Total' : 'الإجمالي'}</td><td class="c" style="font-weight:700">${Math.round(grand)}</td><td colspan="3"></td></tr></tfoot>
      </table>
    </div>
  </div>`;
  const support = `<div style="margin-top:6mm">
    <div style="font-weight:700;font-size:10.5pt;margin-bottom:2mm">${isEn() ? 'Base units under the worktop' : 'الوحدات الأرضية اللي شايلة الرخامة'}</div>
    <table style="width:100%;border-collapse:collapse;font-size:9.5pt">
      <thead><tr><th style="border-bottom:0.3mm solid #333;text-align:start">#</th><th style="text-align:start">${isEn() ? 'Unit' : 'الوحدة'}</th><th>${isEn() ? 'Width' : 'العرض'}</th><th>${isEn() ? 'Depth' : 'العمق'}</th><th>${isEn() ? 'Height' : 'الارتفاع'}</th><th>${isEn() ? 'Start from' : 'بداية من'}</th><th style="text-align:start">${isEn() ? 'Wall' : 'الحيطة'}</th></tr></thead>
      <tbody>${segs.slice().sort((a, b) => (a.wallId === b.wallId ? a.offset - b.offset : String(a.wallId).localeCompare(String(b.wallId)))).map((u, i) => {
        const wall = p.room.walls.find(w => w.id === u.wallId) || {};
        return `<tr><td class="c">${i + 1}</td><td>${escapeHtml((TYPES[u.type] || TYPES.base).label)}</td><td class="c">${Math.round(u.width)}</td><td class="c">${Math.round(u.depth)}</td><td class="c">${Math.round(u.height)}</td><td class="c">${Math.round(Number(u.offset) || 0)}</td><td>${escapeHtml(wall.name || '—')}</td></tr>`;
      }).join('')}</tbody>
    </table>
  </div>`;
  return docHead(isEn() ? 'Worktop drawing' : 'رسم سطح العمل (الرخامة)') + (blocks ? blocks + notes + support : `<p>${isEn() ? 'No base units yet.' : 'مفيش وحدات أرضية.'}</p>`);
}

function canvasDoc(kind) {
  const p = state.project;
  const canvas = document.querySelector('#canvas2d');
  const head = (title) => docHead(title);
  const block = (scaleLabel) => `<div class="print-titleblock">
      <div><strong>المشروع:</strong> ${escapeHtml(p.name)}</div>
      <div><strong>المقياس:</strong> ${scaleLabel}</div>
      <div><strong>التاريخ:</strong> ${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
      <div><strong>${isEn() ? 'Area:' : 'المساحة:'}</strong> ${fmtArea(state.geo ? state.geo.area : 0)} ${isEn() ? 'm²' : 'م²'}</div>
    </div>`;

  // الواجهة: رسم متجهي للحيطة الحالية — مش صورة من الكانفس
  if (kind === 'elevation') {
    let svg = '';
    let scaleLabel = '—';
    try {
      const wall = (state.geo.walls.find(w => w.id === state.wallId)) || state.geo.walls[0];
      const wallLen = (wall && wall.len) || 0;
      const wallH = state.geo.wallHeight || 270;
      const need = Math.max((wallLen * 10) / 190, (wallH * 10) / 200, 1);
      const sc = Math.max(5, Math.ceil(need / 5) * 5);
      const r = elevationSVG(p, state.geo, wall, { paper: { w: 210, h: 297 }, scale: sc });
      svg = r.svg || '';
      scaleLabel = `1:${sc}${wall && wall.name ? ' · ' + escapeHtml(wall.name) : ''}`;
    } catch (e) { svg = ''; }
    return head('واجهة') + `<div class="print-canvas">${svg || '<p>الواجهة مش متاحة — اتأكد إن فيه حيطة مرسومة.</p>'}</div>` + block(scaleLabel);
  }

  const img = canvas ? canvas.toDataURL('image/png') : '';
  // المقياس: عرض الرسم على الورق 17 سم (A4 بهوامش 1 سم)
  const pxPerCm = plan && plan.view ? plan.view.scale : 0;
  const worldWidthCm = pxPerCm > 0 ? plan.w / pxPerCm : 0;
  const paperCm = 17;
  const n = worldWidthCm > 0 ? worldWidthCm / paperCm : 0;
  const nice = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200];
  let label = '—';
  if (n > 0) {
    const near = nice.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a), nice[0]);
    label = `≈ 1:${near}`;
  }
  return head('مسقط علوي') + `<div class="print-canvas"><img src="${img}" alt=""></div>` + block(label);
}

const DOCS = {
  plan: { title: 'طباعة المسقط (مقياس تقريبي)', build: () => canvasDoc('plan') },
  elevprint: { title: 'طباعة الواجهة (مقياس تقريبي)', build: () => canvasDoc('elevation') },
  scaled: { title: 'طباعة هندسية بمقياس دقيق (A4/A3)', build: null },
  quote: { title: 'عرض سعر', build: docQuote },
  invoice: { title: 'فاتورة', build: docInvoice },
  po: { title: 'أمر شراء', build: docPurchaseOrder },
  parts: { title: 'قائمة وحدات', build: docPartsList },
  cutting: { title: 'قائمة قطع', build: docCuttingList },
  worktop: { title: 'رسم رخامة', build: docWorktop },
  cutlist: { title: 'قائمة قص للنجار (A4)', build: cutListPage },
  panels: { title: 'قائمة ألواح للورشة (A4)', build: panelsPage },
  nesting: { title: 'تخطيط القص على الألواح (A4)', build: nestingPage },
  hardware: { title: 'الاكسسوار والحفر (A4)', build: hardwarePage },
  labels: { title: 'ليبلات الألواح (A4)', build: labelsPage },
  crm: { title: 'سجل عروض السعر وحالة العميل', build: crmPage },
  offcuts: { title: 'تقرير بواقي الألواح', build: offcutsPage },
  cost: { title: 'ورقة تكلفة داخلية (مش للعميل)', build: costPage },
};

// ——— ترقيم صفحات A4: بنقسّم المستند لصفحات حقيقية وكل صفحة عليها «صفحة n من N» ———
// ملاحظة: القياس لازم يكون والعنصر معروض، و# printArea مخفي على الشاشة، فبنعرضه بره الشاشة.
function paginateArea(area) {
  const prevStyle = area.getAttribute('style') || '';
  area.style.cssText = 'display:block;position:absolute;left:-20000px;top:0;width:210mm;background:#fff;z-index:-1;';
  let n = 0;
  try { n = paginateAreaInner(area); }
  catch (e) { if (typeof window !== 'undefined') window.__okPagErr = String(e && e.message || e); n = 0; }
  finally { if (prevStyle) area.setAttribute('style', prevStyle); else area.removeAttribute('style'); }
  if (n > 0) {
    // مهم: الـpadding بتاع #printArea في الطباعة 10مم حوالين كل صفحة، وده بيزوّد صفحة فاضية
    area.style.padding = '0';
    area.style.margin = '0';
  }
  return n;
}

if (typeof window !== 'undefined') { window.__okPaginate = paginateArea; }

function paginateAreaInner(area) {
  // 1) نوحّد الشكل: دايمًا جذر واحد بعرض صفحة A4
  if (!area.firstElementChild) return 0;
  if (area.children.length > 1) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'width:210mm;padding:10mm;box-sizing:border-box;position:relative;background:#fff;font:10pt system-ui,sans-serif;color:#1b1b1b';
    while (area.firstChild) wrap.appendChild(area.firstChild);
    area.appendChild(wrap);
  }
  const root = area.firstElementChild;
  if (root.dataset && root.dataset.paged === '1') return 0;

  const pxMm = 96 / 25.4;
  const PAGE_H = 297 * pxMm;
  const cs = getComputedStyle(root);
  const padT = parseFloat(cs.paddingTop) || 0;
  const padB = parseFloat(cs.paddingBottom) || 0;
  const kids = [...root.children];
  const footer = kids.find((el) => getComputedStyle(el).position === 'absolute');
  const flow = kids.filter((el) => el !== footer);
  if (!flow.length) return 0;

  // 2) الهيدر = كل اللي قبل أول بلوك كبير (جدول أو جريد)
  let headEnd = 0;
  for (let i = 0; i < flow.length; i++) {
    const el = flow[i];
    const bulk = el.tagName === 'TABLE' || el.querySelectorAll(':scope > *').length > 8;
    if (bulk) break;
    headEnd = i + 1;
  }
  if (headEnd === 0) headEnd = Math.min(1, flow.length);
  let headerEls = flow.slice(0, headEnd);
  let bodyEls = flow.slice(headEnd);
  if (!bodyEls.length && flow.length) {
    // مستند صفحة واحدة (رسم/كانفس): آخر عنصر هو الجسم، والباقي هيدر
    bodyEls = [flow[flow.length - 1]];
    headerEls = flow.slice(0, flow.length - 1);
  }
  if (!bodyEls.length) return 0;
  const headH = headerEls.reduce((s, el) => s + el.getBoundingClientRect().height, 0);
  const footH = footer ? footer.getBoundingClientRect().height : 12 * pxMm;
  const bottomPad = Math.max(padB, footH);          // الفوتر المطلق قاعد في مساحة الـpadding

  // 3) نحوّل الجسم لوحدات قابلة للتقسيم (الجداول بتتقسّم صفوف)
  const units = [];
  for (const el of bodyEls) {
    if (el.tagName === 'TABLE') {
      const thead = el.querySelector('thead');
      const tbody = el.querySelector('tbody') || el;
      const rows = [...tbody.children];
      const theadH = thead ? thead.getBoundingClientRect().height : 0;
      if (!rows.length) { units.push({ node: el.cloneNode(true), h: el.getBoundingClientRect().height }); continue; }
      let chunk = [], chunkH = theadH;
      const flush = () => {
        if (!chunk.length) return;
        const t = el.cloneNode(false);
        if (thead) t.appendChild(thead.cloneNode(true));
        const tb = document.createElement('tbody');
        chunk.forEach((r) => tb.appendChild(r.cloneNode(true)));
        t.appendChild(tb);
        units.push({ node: t, h: chunkH });
        chunk = []; chunkH = theadH;
      };
      for (const r of rows) {
        const rh = r.getBoundingClientRect().height || 0;
        if (chunk.length && chunkH + rh > PAGE_H * 0.62) flush();   // سقف مؤقت، التقسيم النهائي تحت
        chunk.push(r); chunkH += rh;
      }
      flush();
    } else {
      units.push({ node: el.cloneNode(true), h: el.getBoundingClientRect().height || 0 });
    }
  }

  // 4) التقسيم مع تحقق: لو صفحة طلعت أطول من المسموح، بنقلّل المساحة ونعيد
  const build = (avail) => {
    const pages = [];
    let cur = [], curH = 0;
    for (const u of units) {
      if (cur.length && curH + u.h > avail) { pages.push(cur); cur = []; curH = 0; }
      cur.push(u); curH += u.h;
    }
    if (cur.length) pages.push(cur);
    return pages;
  };
  // عنوان مقطوع في آخر الصفحة: ننقله مع اللي بعده
  const isHeadUnit = (u) => {
    const n = u && u.node;
    if (!n || n.nodeType !== 1 || n.tagName === 'TABLE') return false;
    if (/^H[1-6]$/.test(n.tagName)) return true;
    const txt = (n.textContent || '').trim();
    return u.h > 0 && u.h < 42 && txt.length > 0 && txt.length < 60;
  };
  const keepWithNext = (pages) => {
    for (let i = 0; i < pages.length - 1; i++) {
      const pg = pages[i], nx = pages[i + 1];
      while (pg.length > 1 && isHeadUnit(pg[pg.length - 1])) {
        nx.unshift(pg.pop());
      }
    }
    return pages;
  };
  const baseAvail = PAGE_H - padT - bottomPad - headH - 6;
  if (baseAvail < 120) return 0;
  let avail = baseAvail;
  let pages = keepWithNext(build(avail));
  let guard = 0;
  while (guard++ < 6 && pages.some((pg) => pg.reduce((s, u) => s + u.h, 0) > avail)) {
    avail = avail * 0.9;
    pages = keepWithNext(build(avail));
  }
  const N = pages.length;
  if (!N) return 0;

  // 5) بناء الصفحات
  const out = pages.map((items, idx) => {
    const pageEl = root.cloneNode(false);
    pageEl.dataset.paged = '1';
    pageEl.style.height = '292mm';
    pageEl.style.position = 'relative';
    pageEl.style.overflow = 'hidden';
    pageEl.style.breakAfter = idx < N - 1 ? 'page' : 'auto';
    pageEl.style.pageBreakAfter = idx < N - 1 ? 'always' : 'auto';
    headerEls.forEach((h) => pageEl.appendChild(h.cloneNode(true)));
    items.forEach((u) => pageEl.appendChild(u.node));
    let foot;
    if (footer) foot = footer.cloneNode(true);
    else {
      foot = document.createElement('div');
      foot.style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:12mm;border-top:0.4mm solid #333;padding:2.5mm 10mm;box-sizing:border-box;font:8.5pt system-ui,sans-serif;color:#333;display:flex;justify-content:space-between;align-items:center';
      foot.innerHTML = `<span>${escapeHtml((brand() && brand().company) || 'أوربت كيتشن')}</span><span class="ok-pg"></span>`;
    }
    const stamp = document.createElement('div');
    stamp.className = 'ok-pg';
    stamp.style.cssText = 'font-size:8.5pt;color:#222;font-weight:700;margin-top:1mm';
    stamp.textContent = `صفحة ${idx + 1} من ${N}`;
    const holder = foot.querySelector('.ok-pg');
    if (holder) holder.textContent = `صفحة ${idx + 1} من ${N}`;
    else foot.appendChild(stamp);
    pageEl.appendChild(foot);
    return pageEl.outerHTML;
  });
  area.innerHTML = out.join('');
  area.style.padding = '0';      // الصفحات نفسها فيها الهوامش، فمفيش padding بره
  area.style.margin = '0';
  return N;
}

function printDoc(kind) {
  const doc = DOCS[kind];
  if (!doc) return;
  if (!docAllowed(kind)) { toast('الدور الحالي مش مسموح له بالمستند ده'); return; }
  let area = document.getElementById('printArea');
  if (!area) {
    area = document.createElement('div');
    area.id = 'printArea';
    document.body.appendChild(area);
  }
  area.innerHTML = doc.build();
  document.body.classList.add('printing');
  setTimeout(() => {
    try { paginateArea(area); } catch (e) { /* لو التقسيم فشل نطبع زي ما هو */ }
    window.print();
    document.body.classList.remove('printing');
  }, 60);
}

// ورقة قائمة قص للنجار: كل قطعة بمقاساتها، مجمّعة بالحيطة وبالنوع، والأدراج بنود منفصلة
function cutListData() {
  const p = state.project;
  const board = (p.settings && p.settings.board) || 'MDF 18 مم';
  const rows = new Map();
  const put = (kind, name, w, d, h, wallName, finish, note) => {
    const key = [kind, name, Math.round(w), Math.round(d), Math.round(h), wallName, finish, note || ''].join('|');
    const r = rows.get(key) || { kind, name, w: Math.round(w), d: Math.round(d), h: Math.round(h), wallName, finish, note: note || '', count: 0 };
    r.count += 1;
    rows.set(key, r);
  };
  for (const u of p.units) {
    const wall = p.room.walls.find(w => w.id === u.wallId) || {};
    const t = TYPES[u.type] || TYPES.base;
    const finish = resolveColor(p, u, 'door');   // لون الباب من نظام الألوان
    // جهة المفصلة على سطر الوحدة — النجار بيعرف يحفر الكبس على أي حرف
    const lvs = doorLeaves(u);
    const sides = [...new Set(lvs.map(lf => hingeSideOf(u, lf, lvs.length)))];
    const hingeNote = sides.length ? 'المفصلة على الحرف ' + sides.map(x => (x === 'left' ? 'الشمال' : 'اليمين')).join(' + ') : '';
    put('وحدة', t.label, u.width, u.depth, u.height, wall.name || '', finish, hingeNote);
    for (const r of drawerRows(u, t, p)) put('درج', `درج — ${t.label}`, Math.max(10, u.width - 4), Math.max(10, u.depth - 2), r.h, wall.name || '', resolveColor(p, u, 'drawer'));
  }
  // الرخامة والبلاك: قطعة لكل حيطة بطول الوحدات الأرضية عليها
  for (const w of p.room.walls) {
    const baseCm = p.units.filter(u => u.wallId === w.id && (u.type === 'base' || u.type === 'drawers' || u.type === 'cornerBase' || u.type === 'corner45' || u.type === 'cornerCarousel')).reduce((s, u) => s + (Number(u.width) || 0), 0);
    if (!baseCm) continue;
    put('رخامة', 'سطح عمل (رخامة)', baseCm, 60, 4, w.name || '', '');
    put('بلاك', 'بلاك (قاعدة)', baseCm, 12, 12, w.name || '', '');
  }
  const list = [...rows.values()];
  const groups = [];
  for (const wall of p.room.walls) {
    const items = list.filter(r => r.wallName === (wall.name || ''));
    if (items.length) groups.push({ title: wall.name || '', items });
  }
  const orphan = list.filter(r => !groups.some(g => g.title === r.wallName));
  if (orphan.length) groups.push({ title: 'بدون حيطة', items: orphan });
  return { groups, board };
}


// ورقة ألواح الورشة: كل سطر لوح واحد بمقاسه وسماكته ومادته وشريط حوافه
function panelsPage() {
  const p = state.project;
  const groups = projectPanelsEdited(p);
  const sum = panelsSummary(groups);
  const wallName = (id) => {
    const w = (p.room.walls || []).find((x) => x.id === id);
    return (w && w.name) || '';
  };
  let n = 0;
  let u = 0;
  const body = groups.map((g) => {
    u += 1;
    const uCode = 'U' + String(u).padStart(2, '0');
    const t = TYPES[g.unit.type] || TYPES.base;
    const head = `<tr class="uh"><td colspan="10">${uCode} · ${escapeHtml(t.label)} ${Math.round(g.unit.width)}×${Math.round(g.unit.depth)}×${Math.round(g.unit.height)} · ${escapeHtml(wallName(g.unit.wallId))}</td></tr>`;
    const rows = g.panels.map((x) => {
      n += 1;
      return `<tr><td class="c">${'P' + String(n).padStart(3, '0')}</td><td>${escapeHtml(x.name)}</td><td class="c">${x.len}</td><td class="c">${x.wid}</td><td class="c">${x.thk * 10}</td><td class="c">${escapeHtml(x.mat)}</td><td>${x.finish ? `<span class="sw" style="background:${escapeHtml(x.finish)}"></span><span style="font-size:7.5pt;direction:ltr">${escapeHtml(colorName(x.finish) || x.finish)}</span>` : '—'}</td><td class="c ed">${edgeText(x.edges)}</td><td class="c">${x.qty}</td></tr>`;
    }).join('');
    return head + rows;
  }).join('');
  const th = '<th>الكود</th><th>اسم اللوح</th><th>الطول</th><th>العرض</th><th>السماكة</th><th>المادة</th><th>التشطيب</th><th>الحواف</th><th>العدد</th>';
  const summary = sum.rows.map((r) => `<tr><td>${escapeHtml(r.mat)}</td><td class="c">${r.thk * 10} مم</td><td class="c">${r.qty}</td><td class="c">${r.area}</td></tr>`).join('');
  const edges = edgeBandTotals(groups);
  const edgeTotal = Math.round(edges.reduce((a, e) => a + e.meters, 0) * 100) / 100;
  const edgeRows = edges.map((e) => `<tr><td>${escapeHtml(e.mat)}</td><td class="c">${e.thk * 10} مم</td><td>${e.finish ? `<span class="sw" style="background:${escapeHtml(e.finish)}"></span>` : '—'}</td><td class="c">${e.pieces}</td><td class="c">${e.sides}</td><td class="c">${e.meters}</td></tr>`).join('');
  return `<div style="position:relative;width:210mm;min-height:297mm;background:#fff;padding:9mm 9mm 40mm;box-sizing:border-box;font:9pt system-ui,sans-serif;color:#1b1b1b">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:0.5mm solid #333;padding-bottom:2mm;margin-bottom:2.5mm">
      <div style="font-weight:700;font-size:14pt">${brandNameInline()}</div>
      <div style="font-size:9pt;color:#333">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
    </div>
    <div style="font-weight:700;font-size:12pt;margin-bottom:1mm">قائمة ألواح للورشة</div>
    ${sum.count ? '' : '<div style="margin:6mm 0;font-weight:700">مفيش ألواح — ضيف وحدات الأول من الكتالوج.</div>'}
    <div style="font-size:8.5pt;color:#333;margin-bottom:2.5mm">المشروع: ${escapeHtml(p.name || 'مشروع')}${p.info && p.info.client ? ' · العميل: ' + escapeHtml(p.info.client) : ''} · عدد الألواح: ${sum.count} · مساحة اللوح: ${sum.area} م² · المقاسات صافية بالسنتيمتر</div>
    <table style="width:100%;border-collapse:collapse;font-size:8.2pt">
      <thead><tr>${th}</tr></thead>
      <tbody>${body}</tbody>
    </table>
    <div style="margin-top:3mm;font-weight:700;font-size:10pt">ملخّص الخامات</div>
    <table style="width:70%;border-collapse:collapse;font-size:8.5pt;margin-top:1mm">
      <thead><tr><th>المادة</th><th>السماكة</th><th>العدد</th><th>المساحة (م²)</th></tr></thead>
      <tbody>${summary}</tbody>
    </table>
    <div style="margin-top:3mm;font-weight:700;font-size:10pt">شريط الحواف المطلوب (بالمتر)</div>
    <table style="width:70%;border-collapse:collapse;font-size:8.5pt;margin-top:1mm">
      <thead><tr><th>المادة</th><th>السماكة</th><th>اللون</th><th>عدد الألواح</th><th>عدد الأضلاع</th><th>الأمتار</th></tr></thead>
      <tbody>${edgeRows}<tr class="uh"><td colspan="5">الإجمالي</td><td class="c">${edgeTotal}</td></tr></tbody>
    </table>
    <div style="position:absolute;left:0;right:0;bottom:0;height:34mm;border-top:0.5mm solid #333;font:9pt system-ui,sans-serif;padding:2mm 9mm;box-sizing:border-box">
      <div style="font-weight:700;font-size:11pt">${escapeHtml((brand() && brand().company) || 'أوربت كيتشن')}</div>
      <div style="font-size:9pt;margin-top:0.8mm">المشروع: ${escapeHtml(p.name || 'مشروع')} · ألواح: ${sum.count} · ${sum.area} م²</div>
      <div style="font-size:8.5pt;color:#555;margin-top:0.8mm">حواف: ف = فوق · ت = تحت · ي = يمين · ش = شمال · «—» = بدون شريط</div>
    </div>
    <style>
      table thead th{border-bottom:0.4mm solid #333;padding:1.2mm 1mm;text-align:right;font-size:8pt;background:#faf8f4}
      table td{border-bottom:0.2mm solid #ddd;padding:0.9mm 1mm;font-size:8.2pt}
      table td.c{text-align:center}
      table td.ed{letter-spacing:0.4px;font-weight:600}
      tr.uh td{background:#eef1f5;font-weight:700;font-size:8.6pt}
      .sw{display:inline-block;width:3.4mm;height:2.8mm;border:0.2mm solid #888;vertical-align:middle;border-radius:0.5mm}
    </style>
  </div>`;
}


// ورقة تخطيط القص: توزيع الألواح على 2440×1220 مع الهالك ورسم كل لوح
function nestingPage() {
  const p = state.project;
  const groups = projectPanelsEdited(p);
  const WS = getWorkshop(p);
  const sheet = sheetOf(WS, 'body');
  const nestO = nestWithOffcuts(p, sheet);
  const res = nestO.groups;
  const alt = nestGroups(groups, SHEETS[1]);
  // أفضل مقاس لكل مادة على حدة (أقل مساحة ألواح = أقل تكلفة)
  const bestPer = res.map((g, i) => {
    const a = alt[i];
    const areaA = g.sheetCount * SHEETS[0].w * SHEETS[0].h;
    const areaB = a.sheetCount * SHEETS[1].w * SHEETS[1].h;
    const useB = areaB < areaA;
    return {
      mat: g.mat, thk: g.thk,
      pick: useB ? SHEETS[1].label : SHEETS[0].label,
      sheets: useB ? a.sheetCount : g.sheetCount,
      used: g.usedArea,
      area: (useB ? areaB : areaA) / 10000,
    };
  });
  const bestTotal = bestPer.reduce((x, b) => ({ sheets: x.sheets + b.sheets, used: x.used + b.used, area: x.area + b.area }), { sheets: 0, used: 0, area: 0 });
  const bestUsePct = bestTotal.area ? Math.round((bestTotal.used / bestTotal.area) * 1000) / 10 : 0;
  const totals = res.reduce((a, g) => ({ sheets: a.sheets + g.sheetCount, used: a.used + g.usedArea, area: a.area + g.sheetArea }), { sheets: 0, used: 0, area: 0 });
  const altTotals = alt.reduce((a, g) => ({ sheets: a.sheets + g.sheetCount, used: a.used + g.usedArea, area: a.area + g.sheetArea }), { sheets: 0, used: 0, area: 0 });
  const pct = (u, a) => (a ? Math.round((1 - u / a) * 1000) / 10 : 0);
  const emptyNest = !res.length ? `<div style="margin:6mm 0;font-weight:700">مفيش ألواح للقص — ضيف وحدات الأول من الكتالوج أو المسقط.</div>` : '';
  const summaryRows = res.map((g) => `<tr><td>${escapeHtml(g.mat)}</td><td class="c">${g.thk * 10} مم</td><td class="c">${g.sheetCount}</td><td class="c">${g.usedArea}</td><td class="c">${g.usePct}%</td><td class="c">${g.wastePct}%</td></tr>`).join('');
  const altRows = alt.map((g) => `<tr><td>${escapeHtml(g.mat)}</td><td class="c">${g.thk * 10} مم</td><td class="c">${g.sheetCount}</td><td class="c">${g.wastePct}%</td></tr>`).join('');

  const sheetSVG = (g, sh) => {
    const mm = (v) => (v * 10).toFixed(0);
    const parts = sh.placements.map((pl) => {
      const x = mm(pl.x), y = mm(pl.y), w = mm(pl.w), h = mm(pl.h);
      const big = pl.w > 18 && pl.h > 8;
      const label = big ? `${escapeHtml(pl.part.name)} ${Math.round(pl.part.len)}×${Math.round(pl.part.wid)}` : '';
      return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f3efe7" stroke="#5b4a38" stroke-width="6"/>`
        + (label ? `<text x="${Number(x) + Number(w) / 2}" y="${Number(y) + Number(h) / 2}" font-size="${Math.max(28, Math.min(60, w / 12))}" text-anchor="middle" dominant-baseline="middle" fill="#3a2f24">${label}</text>` : '')
        + '</g>';
    }).join('');
    return `<div style="break-inside:avoid;margin:0 0 3mm">
      <div style="font-size:8pt;font-weight:700;margin-bottom:0.8mm">لوح ${sh.index} · ${escapeHtml(g.mat)} ${g.thk * 10} مم · ${sh.count} قطعة · هالك ${sh.waste}%</div>
      <svg xmlns="http://www.w3.org/2000/svg" width="180mm" height="${(180 * sheet.h / sheet.w).toFixed(1)}mm" viewBox="0 0 ${mm(sheet.w)} ${mm(sheet.h)}" style="display:block;border:0.4mm solid #333;background:#fff">
        ${parts}
      </svg>
      <div style="font-size:7pt;color:#777;margin-top:0.6mm">${sheet.label} · مستخدم ${Math.round(sh.used / 100) / 100} م² من ${Math.round(sh.w * sh.h / 100) / 100} م²</div>
    </div>`;
  };

  const sheetsHTML = res.map((g) => g.sheets.map((sh) => sheetSVG(g, sh)).join('')).join('');

  return `<div style="position:relative;width:210mm;min-height:297mm;background:#fff;padding:9mm 9mm 12mm;box-sizing:border-box;font:9pt system-ui,sans-serif;color:#1b1b1b">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:0.5mm solid #333;padding-bottom:2mm;margin-bottom:2.5mm">
      <div style="font-weight:700;font-size:14pt">${brandNameInline()}</div>
      <div style="font-size:9pt;color:#333">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
    </div>
    <div style="font-weight:700;font-size:12pt;margin-bottom:1mm">تخطيط القص على الألواح</div>
    ${emptyNest}
    <div style="font-size:8.5pt;color:#333;margin-bottom:2.5mm">المشروع: ${escapeHtml(p.name || 'مشروع')} · لوح ${sheet.label} · إجمالي الألواح: <b>${totals.sheets}</b> · الاستغلال: <b>${totals.area ? Math.round(totals.used / totals.area * 1000) / 10 : 0}%</b> · الهالك: <b>${pct(totals.used, totals.area)}%</b> · بأفضل مقاس لكل مادة: <b>${bestTotal.sheets} لوح · ${bestUsePct}%</b> · مساحة مستخدمة ${Math.round(totals.used * 100) / 100} م²</div>
    <table style="width:100%;border-collapse:collapse;font-size:8.5pt;margin-bottom:3mm">
      <thead><tr><th>المادة</th><th>السماكة</th><th>عدد الألواح</th><th>مساحة مستخدمة (م²)</th><th>الاستغلال</th><th>الهالك</th></tr></thead>
      <tbody>${summaryRows}</tbody>
    </table>
    <div style="font-size:8.5pt;margin-bottom:1mm"><b>لو غيّرنا مقاس اللوح إلى ${SHEETS[1].label}:</b> ${altTotals.sheets} لوح · استغلال ${Math.round(altTotals.used / altTotals.area * 1000) / 10}% · هالك ${pct(altTotals.used, altTotals.area)}% · مساحة ألواح ${Math.round(altTotals.area * 100) / 100} م² (${totals.sheets > altTotals.sheets ? 'أوفر بـ' + (totals.sheets - altTotals.sheets) + ' لوح' : 'مش أوفر'})</div>
    <div style="font-size:8.5pt;margin-bottom:2mm"><b>الأنسب لكل مادة:</b> ${bestPer.map((b) => `${b.mat} ${b.thk * 10}مم → ${b.pick} (${b.sheets} لوح)`).join(' · ')} — <b>الإجمالي بأفضل مقاس: ${bestTotal.sheets} لوح · استغلال ${bestUsePct}% · ${Math.round(bestTotal.area * 100) / 100} م²</b></div>
    <div style="font-size:8.5pt;margin-bottom:1mm">${nestO.usedOffcuts.length ? `<b>بواقي مستخدمة: ${nestO.usedOffcuts.length}</b> · وفر ${nestO.savedArea} م² قبل فتح لوح جديد` : 'مفيش بواقي في المخزون مطابقة — كل القطع على ألواح جديدة'}</div>
    <div style="font-size:8pt;color:#555;margin-bottom:3mm">3 استراتيجيات (skyline/shelf/maxrects) × 4 ترتيبات × اتجاه العرق · كيرف 3 مم · تشذيب 5 مم · العرق محترم</div>
    ${sheetsHTML}
    <div style="font-size:8pt;color:#555;margin-top:3mm">راجع اتجاه العرق والتشطيب قبل القص · الهالك محسوب على مساحة اللوح كاملة</div>
  </div>`;
}


// ورقة الاكسسوار والحفر: أعداد المفصلات/المسارات/المقابض لكل وحدة + إجمالي المشروع
function hardwarePage() {
  const p = state.project;
  const { rows, sum } = projectHardware(p);
  const wallName = (id) => {
    const w = (p.room.walls || []).find((x) => x.id === id);
    return (w && w.name) || '';
  };
  const body = rows.map((r, i) => {
    const u = r.unit;
    const leaves = Math.max(0, r.handles - r.slides);
    return `<tr>
      <td class="c">U${String(i + 1).padStart(2, '0')}</td>
      <td>${escapeHtml(r.label)} ${Math.round(u.width)}×${Math.round(u.depth)}×${Math.round(u.height)}</td>
      <td class="c">${escapeHtml(wallName(u.wallId))}</td>
      <td class="c">${leaves}</td>
      <td class="c">${r.hinges}</td>
      <td class="c">${r.slides}</td>
      <td class="c">${r.handles}</td>
      <td class="c">${r.shelfPins}</td>
      <td class="c">${r.legs}</td>
      <td style="font-size:7.5pt">${escapeHtml(r.notes.join(' · '))}</td>
    </tr>`;
  }).join('');
  const list = [
    ['مفصلات 110° (ضلف)', sum.hinges, 'قطعة'],
    ['مسار أدراج (زوج)', sum.slides, 'زوج'],
    ['مقابض', sum.handles, 'قطعة'],
    ['حوامل رفوف (طقم 4)', Math.ceil(sum.shelfPins / 4), 'طقم'],
    ['أرجل/قواعد', sum.legs, 'قطعة'],
  ].map(([n, q, u]) => `<tr><td>${n}</td><td class="c">${q}</td><td class="c">${u}</td></tr>`).join('');
  // مواضع المفصلات لأول 3 وحدات فيها أبواب
  const hingeRows = rows.filter((r) => r.hinges).slice(0, 6).map((r, i) => {
    const h = Math.round((r.unit.height || 85) - 0.3);
    return `<tr><td class="c">U${String(rows.indexOf(r) + 1).padStart(2, '0')}</td><td class="c">${h}</td><td class="c">${r.hinges}</td><td class="c">${hingePositions(h, p).map((x) => Math.round(x)).join(' · ')}</td></tr>`;
  }).join('');

  // جدول الحفر: كبسات المفصلات وثقوب المسارات لكل وحدة
  const drillRows = [];
  rows.forEach((r, i) => {
    const d = unitDrilling(r.unit, p);
    const code = 'U' + String(i + 1).padStart(2, '0');
    d.doorRows.forEach((dr) => {
      drillRows.push(`<tr><td class="c">${code}</td><td>ضلفة ${dr.leaf}</td><td class="c">${dr.height}</td><td class="c">${dr.hinges.join(' · ')}</td><td class="c">المفصلة ${dr.hingeSideLabel} · كبس ${dr.cupDia} مم على ${dr.cupFromEdge} مم من الحرف · عمق ${dr.cupDepth} · ${dr.cupFromFace} مم من الوش</td><td>—</td></tr>`);
    });
    d.drawerRows.forEach((dr) => {
      drillRows.push(`<tr><td class="c">${code}</td><td>درج ${dr.index}</td><td class="c">${dr.frontH}</td><td class="c">${dr.slideLen} سم</td><td class="c">${dr.holes} ثقب/جانب على ${dr.up} مم من القاع و${dr.fromEnds} مم من المقدمة والخلف</td><td>${escapeHtml(dr.handleHoles || '—')}</td></tr>`);
    });
  });

  return `<div style="width:210mm;min-height:297mm;background:#fff;padding:9mm;box-sizing:border-box;font:9pt system-ui,sans-serif;color:#1b1b1b">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:0.5mm solid #333;padding-bottom:2mm;margin-bottom:2.5mm">
      <div style="font-weight:700;font-size:14pt">${brandNameInline()}</div>
      <div style="font-size:9pt;color:#333">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
    </div>
    <div style="font-weight:700;font-size:12pt;margin-bottom:1mm">الاكسسوار والحفر</div>
    ${(p.units || []).length ? '' : '<div style="margin:6mm 0;font-weight:700">مفيش وحدات — مفيش اكسسوار ولا حفر يتحسب.</div>'}
    <div style="font-size:8.5pt;color:#333;margin-bottom:2.5mm">المشروع: ${escapeHtml(p.name || 'مشروع')}${p.info && p.info.client ? ' · العميل: ' + escapeHtml(p.info.client) : ''} · الوحدات: ${rows.length}</div>
    <table style="width:100%;border-collapse:collapse;font-size:8.2pt">
      <thead><tr><th>كود</th><th>الوحدة</th><th>الحيطة</th><th>ضلف</th><th>مفصلات</th><th>مسارات</th><th>مقابض</th><th>حوامل</th><th>أرجل</th><th>ملاحظات</th></tr></thead>
      <tbody>${body}
        <tr class="tot"><td colspan="3">الإجمالي</td><td class="c">—</td><td class="c">${sum.hinges}</td><td class="c">${sum.slides}</td><td class="c">${sum.handles}</td><td class="c">${sum.shelfPins}</td><td class="c">${sum.legs}</td><td></td></tr>
      </tbody>
    </table>
    <div style="display:flex;gap:6mm;margin-top:5mm">
      <div style="flex:1">
        <div style="font-weight:700;font-size:10pt;margin-bottom:1mm">قائمة شراء الاكسسوار</div>
        <table style="width:100%;border-collapse:collapse;font-size:8.5pt"><thead><tr><th>البند</th><th>العدد</th><th>الوحدة</th></tr></thead><tbody>${list}</tbody></table>
      </div>
      <div style="flex:1">
        <div style="font-weight:700;font-size:10pt;margin-bottom:1mm">مواضع المفصلات (سم من أسفل الضلفة)</div>
        <table style="width:100%;border-collapse:collapse;font-size:8.5pt"><thead><tr><th>الوحدة</th><th>ارتفاع الضلفة</th><th>العدد</th><th>المواضع</th></tr></thead><tbody>${hingeRows}</tbody></table>
      </div>
    </div>
    <div style="font-weight:700;font-size:10pt;margin-top:5mm;margin-bottom:1mm">جدول الحفر (مم)</div>
    <table style="width:100%;border-collapse:collapse;font-size:8.2pt">
      <thead><tr><th>الوحدة</th><th>القطعة</th><th>الارتفاع (سم)</th><th>المواضع</th><th>الحفر</th><th>فتحات المقبض</th></tr></thead>
      <tbody>${drillRows.join('') || '<tr><td colspan="5">مفيش أبواب ولا أدراج</td></tr>'}</tbody>
    </table>
    <div style="font-size:7.5pt;color:#555;margin-top:1.5mm">${(() => { const ws = getWorkshop(p); return ws.assembly === 'confirmat' ? `كونفرماتيك ${ws.confirmat.dia}×${ws.confirmat.len} مم: ${ws.confirmat.perJoint} في كل وصلة، على ${ws.confirmat.fromEnds} مم من الأطراف.` : (ws.assembly === 'cam' ? 'تجميع كام وقفل: كام 15 مم + قفل 5 مم في كل وصلة.' : 'تجميع خشب ومسامير: مسامير 4×50 مم + غراء.'); })()}</div>
    <div style="font-size:7.5pt;color:#555;margin-top:4mm">قاعدة المفصلات: حتى 90 سم = 2 · حتى 160 = 3 · حتى 200 = 4 · أعلى من كده = 5. المسارات زوج لكل درج. الحوامل 4 لكل رف.</div>
    <style>
      table thead th{border-bottom:0.4mm solid #333;padding:1.2mm 1mm;text-align:right;font-size:8pt;background:#faf8f4}
      table td{border-bottom:0.2mm solid #ddd;padding:0.9mm 1mm;font-size:8.2pt}
      table td.c{text-align:center}
      tr.tot td{font-weight:700;background:#f2efe9}
    </style>
  </div>`;
}


// ——— باركود Code 39 بسيط (SVG) ———
const C39 = {
  '0': '101001101101', '1': '110100101011', '2': '101100101011', '3': '110110010101', '4': '101001101011',
  '5': '110100110101', '6': '101100110101', '7': '101001011011', '8': '110100101101', '9': '101100101101',
  A: '110101001011', B: '101101001011', C: '110110100101', D: '101011001011', E: '110101100101',
  F: '101101100101', G: '101010011011', H: '110101001101', I: '101101001101', J: '101011001101',
  K: '110101010011', L: '101101010011', M: '110110101001', N: '101011010011', O: '110101101001',
  P: '101101101001', Q: '101010110011', R: '110101011001', S: '101101011001', T: '101011011001',
  U: '110010101011', V: '100110101011', W: '110011010101', X: '100101101011', Y: '110010110101',
  Z: '100110110101', '-': '100101011011', '.': '110010101101', ' ': '100110101101', '*': '100101101101',
};
function barcode39(text, height = 9, unit = 0.28) {
  const chars = ('*' + String(text).toUpperCase().replace(/[^0-9A-Z\-. ]/g, '') + '*').split('');
  let x = 0;
  const rects = [];
  for (const ch of chars) {
    const pat = C39[ch] || C39['-'];
    for (let i = 0; i < pat.length; i += 1) {
      const w = (pat[i] === '1' ? 1 : 1) * unit * (i % 2 === 0 ? 1 : 1);
      if (pat[i] === '1') rects.push(`<rect x="${(x).toFixed(2)}" y="0" width="${w.toFixed(2)}" height="${height}"/>`);
      x += w;
    }
    x += unit; // مسافة بين الحروف
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${x.toFixed(1)}mm" height="${height}mm" viewBox="0 0 ${x.toFixed(1)} ${height}" preserveAspectRatio="none" style="display:block"><g fill="#111">${rects.join('')}</g></svg>`;
}

// خريطة كود اللوح → رقم اللوح في تخطيط القص
function sheetIndexOf(project) {
  const { rows } = panelList(project);
  const byKey = new Map();
  for (const r of rows) {
    const k = `${r.mat}|${r.thk}`;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(r);
  }
  const map = new Map();
  for (const parts of byKey.values()) {
    const best = packBest(parts, SHEETS[0], {});
    for (const sh of best.sheets) for (const pl of sh.placements) map.set(pl.part.code, sh.index);
  }
  return map;
}

// ورقة ليبلات: شبكة 3×8 على A4 — كل ليبل بلوح واحد
function labelsPage() {
  const p = state.project;
  const { rows } = panelList(p);
  const sheetMap = sheetIndexOf(p);
  const wallName = (id) => {
    const w = (p.room.walls || []).find((x) => x.id === id);
    return (w && w.name) || '';
  };
  const cell = (r) => `<div style="border:0.3mm dashed #999;border-radius:2mm;padding:1.6mm;box-sizing:border-box;height:32mm;overflow:hidden">
      <div style="display:flex;justify-content:space-between;align-items:baseline">
        <div style="font-weight:800;font-size:11pt">${escapeHtml(r.code)}</div>
        <div style="font-size:7.5pt;color:#333">لوح ${sheetMap.get(r.code) || '—'} · ${escapeHtml(r.unitCode)}</div>
      </div>
      <div style="font-size:8pt;font-weight:600;margin-top:0.4mm">${escapeHtml(r.name)} · ${escapeHtml(r.unitLabel)}${r.wall ? ' · ' + escapeHtml(wallName(r.wall)) : ''}</div>
      <div style="font-size:9.5pt;font-weight:700;margin-top:0.6mm">${r.len} × ${r.wid} سم · ${r.thk * 10} مم</div>
      <div style="font-size:7.5pt;color:#333;margin-top:0.3mm">${escapeHtml(r.mat)} · ${escapeHtml(r.finish || 'بدون تشطيب')} · حواف: ${edgeText(r.edges)}</div>
      <div style="margin-top:0.8mm">${barcode39(r.code, 8, 0.22)}</div>
    </div>`;
  const cells = rows.map(cell).join('');
  return `<div style="width:210mm;background:#fff;padding:8mm;box-sizing:border-box;font:9pt system-ui,sans-serif;color:#1b1b1b">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:0.5mm solid #333;padding-bottom:2mm;margin-bottom:2.5mm">
      <div style="font-weight:700;font-size:13pt">${brandNameInline()} — ليبلات الألواح</div>
      <div style="font-size:8.5pt">${escapeHtml(p.name || 'مشروع')} · ${rows.length} لوح · ${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:2.5mm">${cells}</div>
    <div style="font-size:7.5pt;color:#555;margin-top:3mm">اقطع الليبل ولسقه على اللوح بعد القص · الكود P### هو نفس الكود في قائمة الألواح وتخطيط القص · حواف: ف/ت/ي/ش</div>
  </div>`;
}

// ——— تصدير DXF (R12) لكل الألواح بطبقة لكل لوح ———
function dxfExport() {
  const p = state.project;
  const { rows } = panelList(p);
  // نفس الرصّ بالظبط: كل قطعة في مكانها على اللوح
  const byKey = new Map();
  for (const r of rows) {
    const k = `${r.mat}|${r.thk}`;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(r);
  }
  const packed = [];
  for (const [k, parts] of byKey) {
    const best = packBest(parts, SHEETS[0], {});
    best.sheets.forEach((sh) => packed.push({ key: k, sheet: sh }));
  }
  const lines = ['0', 'SECTION', '2', 'ENTITIES'];
  const addRect = (x, y, w, h, layer) => {
    const pts = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    for (let i = 0; i < 4; i += 1) {
      const a = pts[i], b = pts[(i + 1) % 4];
      lines.push('0', 'LINE', '8', layer, '10', a[0].toFixed(2), '20', a[1].toFixed(2), '11', b[0].toFixed(2), '21', b[1].toFixed(2));
    }
  };
  let sheetNo = 0;
  let yOffset = 0;
  const groups = new Map();
  for (const pk of packed) {
    sheetNo += 1;
    const layer = `SHEET_${String(sheetNo).padStart(2, '0')}`;
    // إطار اللوح
    addRect(0, yOffset, SHEETS[0].w * 10, SHEETS[0].h * 10, layer);
    for (const pl of pk.sheet.placements) {
      const x = pl.x * 10;
      const y = yOffset + (SHEETS[0].h - pl.y - pl.h) * 10;
      addRect(x, y, pl.w * 10, pl.h * 10, layer);
      if (pl.part.code) {
        lines.push('0', 'TEXT', '8', layer, '10', (x + 5).toFixed(2), '20', (y + 5).toFixed(2), '40', '10', '1', pl.part.code);
      }
    }
    yOffset += SHEETS[0].h * 10 + 150;   // اللوح اللي بعده فوقه بمسافة
  }
  lines.push('0', 'ENDSEC', '0', 'EOF');
  const text = lines.join('\n');
  downloadText(text, `${(p.name || 'orbit').replace(/[\\/:*?"<>|]+/g, '-')}-panels.dxf`, 'application/dxf');
  toast(`DXF اتصدّر — ${rows.length} قطعة في ${packed.length} لوح/طبقة`);
}

function csvExportPanels() {
  const p = state.project;
  const { rows } = panelList(p);
  const sheetMap = sheetIndexOf(p);
  const head = ['code', 'unit', 'unit_type', 'wall', 'name', 'len_cm', 'wid_cm', 'thk_mm', 'material', 'finish', 'edges', 'sheet'];
  const lines = [head.join(',')];
  for (const r of rows) {
    lines.push([r.code, r.unitCode, r.unitLabel, (p.room.walls.find(w => w.id === r.wall) || {}).name || '', r.name, r.len, r.wid, r.thk * 10, r.mat, r.finish || '', edgeText(r.edges), sheetMap.get(r.code) || ''].join(','));
  }
  downloadText('\ufeff' + lines.join('\r\n'), `${(p.name || 'orbit').replace(/[\\/:*?"<>|]+/g, '-')}-panels.csv`, 'text/csv;charset=utf-8');
  toast('CSV اتصدّر');
}

function downloadText(text, name, mime) {
  const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 800);
}

if (typeof window !== 'undefined') window.__okProd = { dxfExport, csvExportPanels, labelsPage, panelList, sheetIndexOf };
if (typeof window !== 'undefined') window.__okFeat = { unitAction, unitUnlock, bulkApply, applyPricesCsv, projectPanelsEdited, get: () => ({ project: state.project, multi: [...(state.multi || [])], sel: state.selection }) };


// ——— حالة العميل ونسخ عرض السعر (CRM بسيط) ———
const CRM_STATUS = [
  ['new', 'عميل جديد'], ['quote', 'عرض مرسل'], ['nego', 'تفاوض'], ['won', 'تم البيع'], ['done', 'منفذ'],
];
const VER_STATUS = [
  ['draft', 'مسودة'], ['sent', 'مرسل'], ['accepted', 'مقبول'], ['rejected', 'مرفوض'],
];
const crmLabel = (list, k) => (list.find((x) => x[0] === k) || [k, k])[1];

function crmModal() {
  if (!can('crm')) { toast('سجل العملاء متاح للمدير والمبيعات'); return; }
  const p = state.project;
  p.crm = p.crm || { status: 'new', note: '', followUp: '', versions: [] };
  const q = computeQuote(p);
  const render = () => {
    const c = p.crm;
    const rows = (c.versions || []).slice().sort((a, b) => b.no - a.no).map((v) => `
      <tr>
        <td class="c">${v.no}</td>
        <td class="c">${escapeHtml(v.date || '')}</td>
        <td class="num">${money(v.total)}</td>
        <td class="c"><select data-vst="${v.no}">${VER_STATUS.map(([k, l]) => `<option value="${k}"${v.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
        <td><input type="text" data-vnote="${v.no}" value="${escapeHtml(v.note || '')}" placeholder="ملاحظة"></td>
        <td class="c"><button class="mini" data-vdel="${v.no}">حذف</button></td>
      </tr>`).join('');
    const last = (c.versions || []).slice().sort((a, b) => b.no - a.no)[0];
    const diff = last ? q.total - last.total : 0;
    openModal(`
      <h3>حالة العميل وعروض السعر</h3>
      <div class="grid2">
        <label class="field"><span>حالة العميل</span>
          <select id="crmStatus">${CRM_STATUS.map(([k, l]) => `<option value="${k}"${c.status === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
        </label>
        <label class="field"><span>موعد المتابعة</span><input type="date" id="crmFollow" value="${escapeHtml(c.followUp || '')}"></label>
      </div>
      <label class="field"><span>ملاحظة</span><input type="text" id="crmNote" value="${escapeHtml(c.note || '')}" placeholder="مثال: مستني رد العميل على الرخامة"></label>
      <div class="row" style="justify-content:space-between;align-items:center;margin:10px 0 6px">
        <strong>نسخ عرض السعر</strong>
        <span class="hintline">الإجمالي الحالي: <b>${money(q.total)}</b>${last ? ` · الفرق عن آخر نسخة: <b>${diff >= 0 ? '+' : ''}${money(diff)}</b>` : ''}</span>
      </div>
      <table class="qtable">
        <thead><tr><th>نسخة</th><th>التاريخ</th><th>الإجمالي</th><th>الحالة</th><th>ملاحظة</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6">مفيش نسخ لسه</td></tr>'}</tbody>
      </table>
      <div class="modal-actions">
        <button class="btn primary" id="crmSaveVer">حفظ نسخة من العرض الحالي</button>
        <button class="btn ghost" id="crmClose">إغلاق</button>
      </div>`);
    $('#crmClose').addEventListener('click', () => { closeModal(); state.dirty = true; });
    $('#crmSaveVer').addEventListener('click', () => {
      const no = (p.crm.versions.reduce((a, v) => Math.max(a, v.no), 0) || 0) + 1;
      p.crm.versions.push({ no, date: new Date().toISOString().slice(0, 10), status: 'draft', total: Math.round(q.total), note: '' });
      state.dirty = true;
      toast(`نسخة عرض سعر رقم ${no} اتحفظت`);
      render();
    });
    $('#crmStatus').addEventListener('change', (e) => { p.crm.status = e.target.value; state.dirty = true; });
    $('#crmNote').addEventListener('input', (e) => { p.crm.note = e.target.value; state.dirty = true; });
    $('#crmFollow').addEventListener('change', (e) => { p.crm.followUp = e.target.value; state.dirty = true; });
    document.querySelectorAll('[data-vst]').forEach((el) => el.addEventListener('change', (e) => {
      const v = p.crm.versions.find((x) => x.no === Number(el.dataset.vst));
      if (v) { v.status = e.target.value; state.dirty = true; }
    }));
    document.querySelectorAll('[data-vnote]').forEach((el) => el.addEventListener('input', (e) => {
      const v = p.crm.versions.find((x) => x.no === Number(el.dataset.vnote));
      if (v) { v.note = e.target.value; state.dirty = true; }
    }));
    document.querySelectorAll('[data-vdel]').forEach((el) => el.addEventListener('click', () => {
      p.crm.versions = p.crm.versions.filter((x) => x.no !== Number(el.dataset.vdel));
      state.dirty = true;
      render();
    }));
  };
  render();
}

// مستند سجل عروض السعر وحالة العميل
function crmPage() {
  const p = state.project;
  const c = p.crm || { status: 'new', note: '', followUp: '', versions: [] };
  const q = computeQuote(p);
  const rows = (c.versions || []).slice().sort((a, b) => a.no - b.no).map((v, i, arr) => {
    const prev = arr[i - 1];
    const d = prev ? v.total - prev.total : 0;
    return `<tr><td class="c">${v.no}</td><td class="c">${escapeHtml(v.date || '')}</td><td class="num">${money(v.total)}</td><td class="c">${prev ? (d >= 0 ? '+' : '') + money(d) : '—'}</td><td class="c">${crmLabel(VER_STATUS, v.status)}</td><td>${escapeHtml(v.note || '')}</td></tr>`;
  }).join('');
  return `<div style="width:210mm;min-height:297mm;background:#fff;padding:9mm;box-sizing:border-box;font:9pt system-ui,sans-serif;color:#1b1b1b">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:0.5mm solid #333;padding-bottom:2mm;margin-bottom:2.5mm">
      <div style="font-weight:700;font-size:14pt">${brandNameInline()}</div>
      <div style="font-size:9pt">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
    </div>
    <div style="font-weight:700;font-size:12pt;margin-bottom:2mm">سجل عروض السعر وحالة العميل</div>
    <table style="width:100%;border-collapse:collapse;font-size:9pt;margin-bottom:4mm">
      <tr><td style="width:35mm;font-weight:700">المشروع</td><td>${escapeHtml(p.name || 'مشروع')}</td></tr>
      <tr><td style="font-weight:700">العميل</td><td>${escapeHtml((p.info && p.info.client) || '—')}</td></tr>
      <tr><td style="font-weight:700">حالة العميل</td><td>${crmLabel(CRM_STATUS, c.status)}</td></tr>
      <tr><td style="font-weight:700">موعد المتابعة</td><td>${escapeHtml(c.followUp || '—')}</td></tr>
      <tr><td style="font-weight:700">ملاحظة</td><td>${escapeHtml(c.note || '—')}</td></tr>
      <tr><td style="font-weight:700">الإجمالي الحالي</td><td><b>${money(q.total)}</b></td></tr>
    </table>
    <div style="font-weight:700;font-size:10pt;margin-bottom:1mm">نسخ العرض</div>
    <table style="width:100%;border-collapse:collapse;font-size:8.5pt">
      <thead><tr><th>نسخة</th><th>التاريخ</th><th>الإجمالي</th><th>الفرق</th><th>الحالة</th><th>ملاحظة</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="6">مفيش نسخ محفوظة</td></tr>'}</tbody>
    </table>
    <div style="font-size:7.5pt;color:#555;margin-top:4mm">النسخة بتتحفظ بالإجمالي وقت الحفظ · الفرق محسوب عن النسخة اللي قبلها</div>
  </div>`;
}


// ——— رصّ مع استخدام البواقي أولًا ———
function nestWithOffcuts(project, sheetIn) {
  const WS = getWorkshop(project);
  const sheet = sheetIn || sheetOf(WS, 'body');
  const opt = { kerf: WS.kerf, trim: WS.trim };
  const { rows } = panelList(project);
  const byKey = new Map();
  for (const r of rows) {
    const k = `${r.mat}|${r.thk}`;
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k).push(r);
  }
  const out = [];
  let savedArea = 0;
  const usedOffcuts = [];
  for (const [k, parts] of byKey) {
    const [mat, thk] = k.split('|');
    const cons = consumeOffcuts(parts, mat, Number(thk));
    savedArea += cons.savedArea;
    usedOffcuts.push(...cons.used);
    const best = packBest(cons.rest, sheet, opt);
    out.push({ key: k, mat, thk: Number(thk), ...best, usedOffcuts: cons.used, savedArea: cons.savedArea });
  }
  return { groups: out, savedArea: Math.round(savedArea * 100) / 100, usedOffcuts };
}

// مخزون البواقي: عرض/إضافة/حذف + توليد من القص الحالي
function offcutsModal() {
  if (!can('stock')) { toast('مخزون البواقي متاح للمدير بس'); return; }
  const render = () => {
    const list = listOffcuts().sort((a, b) => b.len * b.wid - a.len * a.wid);
    const rows = list.map((o) => `<tr>
      <td>${escapeHtml(o.mat)}</td><td class="c">${o.thk * 10} مم</td>
      <td class="c">${o.len} × ${o.wid}</td>
      <td class="c">${Math.round(o.len * o.wid / 100) / 100}</td>
      <td>${escapeHtml(o.from || '')}</td><td class="c">${escapeHtml(o.date || '')}</td>
      <td class="c"><button class="mini" data-odel="${o.id}">حذف</button></td>
    </tr>`).join('');
    const area = list.reduce((a, o) => a + (o.len * o.wid) / 10000, 0);
    openModal(`
      <h3>مخزون بواقي الألواح</h3>
      <p class="hintline">البرنامج بيستخدم البواقي دي قبل ما يفتح لوح جديد — ${list.length} بقية · ${Math.round(area * 100) / 100} م²</p>
      <table class="qtable">
        <thead><tr><th>المادة</th><th>السماكة</th><th>المقاس (سم)</th><th>المساحة (م²)</th><th>من مشروع</th><th>التاريخ</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7">المخزون فاضي</td></tr>'}</tbody>
      </table>
      <div class="grid2" style="margin-top:10px">
        <label class="field"><span>المادة</span><input type="text" id="offMat" value="MDF"></label>
        <label class="field"><span>السماكة (مم)</span><select id="offThk"><option value="1.8">18</option><option value="1.2">12</option><option value="0.6">6</option><option value="0.3">3</option></select></label>
        <label class="field"><span>الطول (سم)</span><input type="number" id="offLen" value="120"></label>
        <label class="field"><span>العرض (سم)</span><input type="number" id="offWid" value="60"></label>
      </div>
      <div class="modal-actions">
        <button class="btn ghost" id="offAdd">إضافة بقية</button>
        <button class="btn primary" id="offGen">احفظ بواقي القص الحالي</button>
        <button class="btn ghost" id="offClose">إغلاق</button>
      </div>`);
    $('#offClose').addEventListener('click', closeModal);
    $('#offAdd').addEventListener('click', () => {
      addOffcut({ mat: $('#offMat').value.trim() || 'MDF', thk: Number($('#offThk').value) || 1.8, len: Number($('#offLen').value) || 0, wid: Number($('#offWid').value) || 0, from: 'إدخال يدوي' });
      toast('البقية اتضافت');
      render();
    });
    $('#offGen').addEventListener('click', () => {
      const { groups } = nestWithOffcuts(state.project, SHEETS[0]);
      let n = 0;
      for (const g of groups) {
        const gen = leftoversFromSheets(g.sheets, g.mat, g.thk);
        for (const o of gen) { addOffcut({ ...o, from: state.project.name || 'مشروع' }); n += 1; }
      }
      toast(`اتحفظ ${n} بقية في المخزون`);
      render();
    });
    document.querySelectorAll('[data-odel]').forEach((b) => b.addEventListener('click', () => { removeOffcut(b.dataset.odel); render(); }));
  };
  render();
}

// مستند تقرير البواقي
function offcutsPage() {
  const p = state.project;
  const { groups, savedArea, usedOffcuts } = nestWithOffcuts(p, SHEETS[0]);
  const generated = [];
  for (const g of groups) for (const o of leftoversFromSheets(g.sheets, g.mat, g.thk)) generated.push(o);
  const balance = listOffcuts();
  const balArea = balance.reduce((a, o) => a + (o.len * o.wid) / 10000, 0);
  const genArea = generated.reduce((a, o) => a + (o.len * o.wid) / 10000, 0);
  const rowsUsed = usedOffcuts.map((u) => `<tr><td>${escapeHtml(u.offcut.mat)}</td><td class="c">${u.offcut.thk * 10} مم</td><td class="c">${u.offcut.len} × ${u.offcut.wid}</td><td>${escapeHtml(u.part.code || '')} ${escapeHtml(u.part.name || '')}</td><td class="c">${Math.round(u.area * 100) / 100}</td></tr>`).join('');
  const rowsGen = generated.map((o) => `<tr><td>${escapeHtml(o.mat)}</td><td class="c">${o.thk * 10} مم</td><td class="c">${o.len} × ${o.wid}</td><td class="c">${Math.round(o.len * o.wid / 100) / 100}</td></tr>`).join('');
  const rowsBal = balance.map((o) => `<tr><td>${escapeHtml(o.mat)}</td><td class="c">${o.thk * 10} مم</td><td class="c">${o.len} × ${o.wid}</td><td class="c">${Math.round(o.len * o.wid / 100) / 100}</td><td>${escapeHtml(o.from || '')}</td></tr>`).join('');
  return `<div style="width:210mm;min-height:297mm;background:#fff;padding:9mm;box-sizing:border-box;font:9pt system-ui,sans-serif;color:#1b1b1b">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:0.5mm solid #333;padding-bottom:2mm;margin-bottom:2.5mm">
      <div style="font-weight:700;font-size:14pt">${brandNameInline()}</div>
      <div style="font-size:9pt">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
    </div>
    <div style="font-weight:700;font-size:12pt;margin-bottom:2mm">تقرير بواقي الألواح</div>
    <div style="font-size:8.5pt;margin-bottom:3mm">المشروع: ${escapeHtml(p.name || 'مشروع')} · بواقي مستخدمة: ${usedOffcuts.length} (وفر ${savedArea} م²) · بواقي مولّدة: ${generated.length} (${Math.round(genArea * 100) / 100} م²) · رصيد المخزون: ${balance.length} بقية (${Math.round(balArea * 100) / 100} م²)</div>
    <div style="font-weight:700;font-size:10pt;margin:2mm 0 1mm">1) بواقي اتستخدمت قبل فتح لوح جديد</div>
    <table style="width:100%;border-collapse:collapse;font-size:8.5pt"><thead><tr><th>المادة</th><th>السماكة</th><th>المقاس</th><th>القطعة</th><th>المساحة (م²)</th></tr></thead><tbody>${rowsUsed || '<tr><td colspan="5">مفيش بواقي مستخدمة</td></tr>'}</tbody></table>
    <div style="font-weight:700;font-size:10pt;margin:4mm 0 1mm">2) بواقي هتتولد من القص الحالي</div>
    <table style="width:100%;border-collapse:collapse;font-size:8.5pt"><thead><tr><th>المادة</th><th>السماكة</th><th>المقاس</th><th>المساحة (م²)</th></tr></thead><tbody>${rowsGen || '<tr><td colspan="4">مفيش</td></tr>'}</tbody></table>
    <div style="font-weight:700;font-size:10pt;margin:4mm 0 1mm">3) رصيد المخزون الحالي</div>
    <table style="width:100%;border-collapse:collapse;font-size:8.5pt"><thead><tr><th>المادة</th><th>السماكة</th><th>المقاس</th><th>المساحة (م²)</th><th>من مشروع</th></tr></thead><tbody>${rowsBal || '<tr><td colspan="5">المخزون فاضي</td></tr>'}</tbody></table>
    <div style="font-size:7.5pt;color:#555;margin-top:4mm">أقل بقية مفيدة 20×20 سم · البواقي بتتحفظ من زرار «احفظ بواقي القص الحالي» في شاشة مخزون البواقي</div>
  </div>`;
}


// ——— شاشة قواعد الورشة: كل أرقام التصنيع في مكان واحد ———
function workshopModal() {
  if (!can('rules')) { toast('قواعد الورشة متاحة للمدير والمبيعات والورشة'); return; }
  const p = state.project;
  const w = getWorkshop(p);
  const bandH = (i) => (w.hinge.table[i] ? w.hinge.table[i].count : [2, 3, 4, 5][i]);
  const bandD = (i) => (w.slide.lenByDepth[i] ? w.slide.lenByDepth[i].len : [35, 45, 50][i]);
  const save = () => {
    p.settings = p.settings || {};
    p.settings.workshop = w;
    state.dirty = true;
  };
  const num = (id, val, step = 1) => `<input type="number" id="${id}" value="${val}" step="${step}" inputmode="numeric">`;
  openModal(`
    <h3>قواعد الورشة</h3>
    <p class="hintline">الأرقام دي بتحكم قائمة الألواح والحفر والرصّ — محفوظة مع المشروع</p>
    <div class="br-section">
      <h4>1) السماكات ومقاسات الخام</h4>
      <div class="grid2 ws-grid">
        <label class="field"><span>سماكة الجسم (مم)</span>${num('wsBody', w.thk.body)}</label>
        <label class="field"><span>سماكة الواجهات (مم)</span>${num('wsFront', w.thk.front)}</label>
        <label class="field"><span>سماكة الظهر (مم)</span>${num('wsBack', w.thk.back)}</label>
        <label class="field"><span>سماكة الدرج (مم)</span>${num('wsDrawer', w.thk.drawer)}</label>
        <label class="field"><span>مقاس لوح الجسم</span><select id="wsSheetBody">${SHEET_SIZES.map((x) => `<option value="${x.key}"${w.sheet.body === x.key ? ' selected' : ''}>${x.label}</option>`).join('')}</select></label>
        <label class="field"><span>مقاس لوح الظهر</span><select id="wsSheetBack">${SHEET_SIZES.map((x) => `<option value="${x.key}"${w.sheet.back === x.key ? ' selected' : ''}>${x.label}</option>`).join('')}</select></label>
        <label class="field"><span>كيرف القص (سم)</span>${num('wsKerf', w.kerf, 0.1)}</label>
        <label class="field"><span>تشذيب الحواف (سم)</span>${num('wsTrim', w.trim, 0.1)}</label>
      </div>
    </div>
    <div class="br-section">
      <h4>2) المفصلات</h4>
      <div class="grid2 ws-grid">
        <label class="field"><span>قطر الكبس (مم)</span>${num('wsHingeDia', w.hinge.dia)}</label>
        <label class="field"><span>من حرف الضلفة (مم)</span>${num('wsHingeEdge', w.hinge.edge, 0.5)}</label>
        <label class="field"><span>عمق الكبس (مم)</span>${num('wsHingeDepth', w.hinge.depth)}</label>
        <label class="field"><span>من وش الضلفة (مم)</span>${num('wsHingeFace', w.hinge.fromFace, 0.5)}</label>
      </div>
      <div class="grid2 ws-grid" style="margin-top:6px">
        <label class="field"><span>عدد المفصلات حتى 90 سم</span>${num('wsH90', bandH(0))}</label>
        <label class="field"><span>حتى 160 سم</span>${num('wsH160', bandH(1))}</label>
        <label class="field"><span>حتى 200 سم</span>${num('wsH200', bandH(2))}</label>
        <label class="field"><span>أعلى من 200 سم</span>${num('wsH999', bandH(3))}</label>
      </div>
    </div>
    <div class="br-section">
      <h4>3) المسارات</h4>
      <div class="grid2 ws-grid">
        <label class="field"><span>من قاع الدرج (مم)</span>${num('wsSlideUp', w.slide.fromBottom)}</label>
        <label class="field"><span>من المقدمة والخلف (مم)</span>${num('wsSlideEnds', w.slide.fromFront)}</label>
        <label class="field"><span>مسار لدرج حتى 45 سم عمق</span>${num('wsS45', bandD(0))}</label>
        <label class="field"><span>مسار لدرج حتى 55 سم عمق</span>${num('wsS55', bandD(1))}</label>
        <label class="field"><span>مسار لدرج أعمق من 55 سم</span>${num('wsS99', bandD(2))}</label>
      </div>
    </div>
    <div class="br-section">
      <h4>4) طريقة التجميع والكونفرماتيك</h4>
      <div class="grid2 ws-grid">
        <label class="field"><span>طريقة التجميع</span><select id="wsAsm">${ASSEMBLY.map((a) => `<option value="${a.key}"${w.assembly === a.key ? ' selected' : ''}>${a.label}</option>`).join('')}</select></label>
        <label class="field"><span>قطر الكونفرماتيك (مم)</span>${num('wsConfDia', w.confirmat.dia)}</label>
        <label class="field"><span>طوله (مم)</span>${num('wsConfLen', w.confirmat.len)}</label>
        <label class="field"><span>من الأطراف (مم)</span>${num('wsConfEnds', w.confirmat.fromEnds)}</label>
        <label class="field"><span>عدد في الوصلة</span>${num('wsConfPer', w.confirmat.perJoint)}</label>
      </div>
    </div>
    <div class="br-section">
      <h4>5) شريط الحواف</h4>
      <div class="grid2 ws-grid">
        <label class="field"><span>سماكة الشريط (مم)</span>${num('wsTape', w.edge.tape, 0.1)}</label>
        <label class="field"><span>زيادة الشريط (مم)</span>${num('wsOver', w.edge.overhang, 0.1)}</label>
      </div>
    </div>
    <div class="modal-actions">
      <button class="btn ghost" id="wsReset">استرجاع الافتراضي</button>
      <button class="btn primary" id="wsDone">تم</button>
    </div>`);
  const bind = (id, fn) => { const el = $('#' + id); if (el) el.addEventListener('change', () => { fn(el.value); save(); }); };
  bind('wsBody', (v) => { w.thk.body = Number(v) || 18; });
  bind('wsFront', (v) => { w.thk.front = Number(v) || 18; });
  bind('wsBack', (v) => { w.thk.back = Number(v) || 6; });
  bind('wsDrawer', (v) => { w.thk.drawer = Number(v) || 12; });
  bind('wsSheetBody', (v) => { w.sheet.body = v; });
  bind('wsSheetBack', (v) => { w.sheet.back = v; });
  bind('wsKerf', (v) => { w.kerf = Number(v) || 0.3; });
  bind('wsTrim', (v) => { w.trim = Number(v) || 0.5; });
  bind('wsHingeDia', (v) => { w.hinge.dia = Number(v) || 35; });
  bind('wsHingeEdge', (v) => { w.hinge.edge = Number(v) || 22.5; });
  bind('wsHingeDepth', (v) => { w.hinge.depth = Number(v) || 13; });
  bind('wsHingeFace', (v) => { w.hinge.fromFace = Number(v) || 3; });
  bind('wsH90', (v) => { w.hinge.table[0].count = Number(v) || 2; });
  bind('wsH160', (v) => { w.hinge.table[1].count = Number(v) || 3; });
  bind('wsH200', (v) => { w.hinge.table[2].count = Number(v) || 4; });
  bind('wsH999', (v) => { w.hinge.table[3].count = Number(v) || 5; });
  bind('wsSlideUp', (v) => { w.slide.fromBottom = Number(v) || 16; });
  bind('wsSlideEnds', (v) => { w.slide.fromFront = Number(v) || 37; w.slide.fromBack = w.slide.fromFront; });
  bind('wsS45', (v) => { w.slide.lenByDepth[0].len = Number(v) || 35; });
  bind('wsS55', (v) => { w.slide.lenByDepth[1].len = Number(v) || 45; });
  bind('wsS99', (v) => { w.slide.lenByDepth[2].len = Number(v) || 50; });
  bind('wsAsm', (v) => { w.assembly = v; });
  bind('wsConfDia', (v) => { w.confirmat.dia = Number(v) || 5; });
  bind('wsConfLen', (v) => { w.confirmat.len = Number(v) || 50; });
  bind('wsConfEnds', (v) => { w.confirmat.fromEnds = Number(v) || 37; });
  bind('wsConfPer', (v) => { w.confirmat.perJoint = Number(v) || 2; });
  bind('wsTape', (v) => { w.edge.tape = Number(v) || 0.4; });
  bind('wsOver', (v) => { w.edge.overhang = Number(v) || 0.1; });
  {
    const mdl = document.querySelector('#modalCard') || document.querySelector('.modal');
    if (mdl && !document.getElementById('prodSettings')) {
      p.settings = p.settings || {};
      const box = document.createElement('div');
      box.className = 'br-section';
      box.id = 'prodSettings';
      box.innerHTML = `
        <h4 style="margin:0 0 6px">إعدادات التصنيع</h4>
        <label class="chk"><input type="checkbox" id="psDrawerBox"${p.settings.drawerBox !== false ? ' checked' : ''}> درج الوحدة (صندوق معدني) — داخل قائمة القطع</label>
        <label class="field"><span>اتجاه مقبض الدرج</span>
          <select id="psDrawerHandle">
            <option value="horizontal"${(p.settings.drawerHandle || 'horizontal') === 'horizontal' ? ' selected' : ''}>أفقي (الافتراضي)</option>
            <option value="vertical"${p.settings.drawerHandle === 'vertical' ? ' selected' : ''}>رأسي</option>
          </select>
        </label>
        <label class="field"><span>ماكينة CNC (صيغة تصدير DXF)</span>
          <select id="psCnc">
            <option value="dxf-mm"${(p.settings.cncUnit || 'dxf-mm') === 'dxf-mm' ? ' selected' : ''}>DXF عام — ملّيمتر (Biesse / SCM / Homag)</option>
            <option value="dxf-inch"${p.settings.cncUnit === 'dxf-inch' ? ' selected' : ''}>DXF — بوصة</option>
          </select>
        </label>`;
      const acts = mdl.querySelector('.modal-actions');
      if (acts) mdl.insertBefore(box, acts); else mdl.appendChild(box);
      box.querySelector('#psDrawerBox').addEventListener('change', (e) => {
        p.settings.drawerBox = !!e.target.checked; state.dirty = true; commit(); toast(e.target.checked ? 'درج الوحدة اتفعّل' : 'درج الوحدة اتقفل');
      });
      box.querySelector('#psDrawerHandle').addEventListener('change', (e) => {
        p.settings.drawerHandle = e.target.value; state.dirty = true; commit(); toast('اتجاه مقبض الدرج اتحدد');
      });
      box.querySelector('#psCnc').addEventListener('change', (e) => {
        p.settings.cncUnit = e.target.value; state.dirty = true; commit(); toast('صيغة تصدير CNC اتحددت');
      });
    }
  }
  $('#wsReset').addEventListener('click', () => { resetWorkshop(p); state.dirty = true; toast('رجع للافتراضي'); workshopModal(); });
  $('#wsDone').addEventListener('click', () => { closeModal(); toast('قواعد الورشة اتحدثت'); });
}

function cutListPage() {
  const p = state.project;
  const { groups, board } = cutListData();
  const th = '<th>الكود</th><th>القطعة</th><th>العرض</th><th>العمق</th><th>الارتفاع</th><th>العدد</th><th>اللوح</th><th>اللون/التشطيب</th><th>ملاحظات</th>';
  let n = 0;
  const body = groups.map(g => {
    const head = `<tr class="gh"><td colspan="9">${escapeHtml(g.title)}</td></tr>`;
    const rows = g.items.map(r => {
      n += 1;
      const code = `${r.kind === 'وحدة' ? 'U' : r.kind === 'درج' ? 'D' : r.kind === 'رخامة' ? 'T' : 'P'}-${String(n).padStart(2, '0')}`;
      return `<tr><td class="c">${code}</td><td>${escapeHtml(r.name)}</td><td class="c">${r.w}</td><td class="c">${r.d}</td><td class="c">${r.h}</td><td class="c">${r.count}</td><td>${escapeHtml(r.kind === 'رخامة' || r.kind === 'بلاك' ? (r.kind === 'رخامة' ? 'رخام/كوارتز' : 'بلاك') : board)}</td><td>${r.finish ? `<span class="sw" style="background:${escapeHtml(r.finish)}"></span><span style="font-size:7.5pt;direction:ltr">${escapeHtml(colorName(r.finish) || r.finish)}</span>` : 'افتراضي'}</td><td style="font-size:8.5pt">${escapeHtml(r.note || '—')}</td></tr>`;
    }).join('');
    return head + rows;
  }).join('');
  const totalPieces = groups.reduce((s, g) => s + g.items.reduce((a, r) => a + r.count, 0), 0);
  return `<div style="position:relative;width:210mm;height:297mm;background:#fff;padding:10mm 10mm 44mm;box-sizing:border-box;font:10pt system-ui,sans-serif;color:#1b1b1b">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:0.5mm solid #333;padding-bottom:2mm;margin-bottom:3mm">
      <div style="font-weight:700;font-size:14pt">${brandNameInline()}</div>
      <div style="font-size:9pt;color:#333">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
    </div>
    <div style="font-weight:700;font-size:12pt;margin-bottom:1mm">قائمة قص للنجار</div>
    <div style="font-size:9pt;color:#333;margin-bottom:3mm">المشروع: ${escapeHtml(p.name || 'مشروع')}${p.info && p.info.client ? ' · العميل: ' + escapeHtml(p.info.client) : ''} · عدد القطع: ${totalPieces} · المقاسات صافية بالسنتيمتر (من غير خصم حواف)</div>
    <table style="width:100%;border-collapse:collapse;font-size:9pt">
      <thead><tr>${th}</tr></thead>
      <tbody>${body}</tbody>
    </table>
    <div style="position:absolute;left:0;right:0;bottom:0;height:40mm;border-top:0.5mm solid #333;font:9pt system-ui,sans-serif;padding:2mm 10mm;box-sizing:border-box">
      <div style="font-weight:700;font-size:11pt">${escapeHtml((brand() && brand().company) || 'أوربت كيتشن')}</div>
      ${(brand() && (brand().phones || brand().address)) ? `<div style="font-size:8.5pt;color:#333">${[escapeHtml(brand().address), ltrHTML(brand().phones)].filter(Boolean).join(' · ')}</div>` : ''}
      <div style="font-size:9pt;margin-top:0.8mm">المشروع: ${escapeHtml(p.name || 'مشروع')}${p.info && p.info.client ? ' · العميل: ' + escapeHtml(p.info.client) : ''}</div>
      <div style="font-size:8.5pt;color:#333;margin-top:0.5mm">قائمة قص — Cut list · A4 · المقاسات صافية (بدون خصم حواف)</div>
      <div style="font-size:8.5pt;color:#555;margin-top:1mm">اللوح الافتراضي: ${escapeHtml(board)} · للورشة: راجع المقاسات على الطبيعة قبل القص</div>
    </div>
    <style>
      table thead th{border-bottom:0.4mm solid #333;padding:1.4mm 1mm;text-align:right;font-size:8.5pt}
      table td{border-bottom:0.2mm solid #ddd;padding:1.2mm 1mm;font-size:9pt}
      table td.c{text-align:center}
      tr.gh td{background:#f2efe9;font-weight:700;font-size:9.5pt}
      .sw{display:inline-block;width:4mm;height:3mm;border:0.2mm solid #888;vertical-align:middle;margin-inline-end:1mm;border-radius:0.5mm}
    </style>
  </div>`;
}

function cuttingCSV() {
  const p = state.project;
  const lines = [['#', 'النوع', 'العرض', 'العمق', 'الارتفاع', 'الحيطة', 'من بداية الحيطة'].join(',')];
  p.units.forEach((u, i) => {
    const wall = p.room.walls.find(w => w.id === u.wallId) || {};
    lines.push([i + 1, TYPES[u.type].label, Math.round(u.width), Math.round(u.depth), Math.round(u.height), wall.name || '', Math.round(u.offset)].join(','));
  });
  const csv = '\ufeff' + lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = (p.name || 'مشروع').replace(/[\\/:*?"<>|]+/g, '-') + '-cutting.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * ربط مستمع واحد للمودال: كل فتح بيشيل مستمع اللي قبله، فمفيش تراكم
 * (كان كل فتح للمودال بيضيف مستمع جديد → التصدير/الحذف بيتنفذ أكتر من مرة)
 */
function bindModalClick(handler) {
  const card = document.getElementById('modalCard');
  if (!card) return;
  if (card.__okClick) card.removeEventListener('click', card.__okClick);
  card.__okClick = handler;
  card.addEventListener('click', handler);
}

function documentsModal() {
  openModal(`
    <h3>المستندات</h3>
    <p class="sub">${isEn() ? 'Every document is built from the current project data.' : 'كل مستند بيتولد من بيانات المشروع الحالية.'}</p>
    <div class="menu-list">
      ${Object.keys(DOCS).map(k => `<button data-doc="${k}">${DOCS[k].title}</button>`).join('')}
      <button data-doc="csv">قائمة قطع CSV (تنزيل)</button>
      <button data-export="dxf">تصدير DXF للماكينة (لكل الألواح)</button>
      <button data-export="panelscsv">تصدير CSV بكل الألواح</button>
    </div>
    <div class="modal-actions"><button class="btn ghost" id="docClose">إغلاق</button></div>`);
  $('#docClose').addEventListener('click', closeModal);
  bindModalClick( (e) => {
    const ex = e.target.closest('[data-export]');
    if (ex) {
      closeModal();
      if (ex.dataset.export === 'dxf') setTimeout(dxfExport, 120);
      else setTimeout(csvExportPanels, 120);
      return;
    }
    const b = e.target.closest('[data-doc]');
    if (!b) return;
    closeModal();
    if (b.dataset.doc === 'csv') cuttingCSV();
    else if (b.dataset.doc === 'scaled') setTimeout(printScaledModal, 120);
    else setTimeout(() => printDoc(b.dataset.doc), 120);
  });
}


function infoModal() {
  const i = state.project.info;
  openModal(`
    <h3>بيانات المشروع والعميل</h3>
    <p class="sub">بتظهر في رأس كل المستندات المطبوعة.</p>
    <label class="field"><span>العميل</span><input type="text" id="inClient" value="${escapeHtml(i.client || '')}"></label>
    <label class="field"><span>الشركة</span><input type="text" id="inCompany" value="${escapeHtml(i.company || '')}"></label>
    <label class="field"><span>الهاتف</span><input type="text" id="inPhone" value="${escapeHtml(i.phone || '')}"></label>
    <label class="field"><span>العنوان</span><input type="text" id="inAddress" value="${escapeHtml(i.address || '')}"></label>
    <label class="field"><span>ملاحظات</span><input type="text" id="inNotes" value="${escapeHtml(i.notes || '')}"></label>
    <div class="modal-actions">
      <button class="btn primary" id="inOk">حفظ</button>
      <button class="btn ghost" id="inCancel">إلغاء</button>
    </div>`);
  $('#inCancel').addEventListener('click', closeModal);
  $('#inOk').addEventListener('click', () => {
    state.project.info = {
      client: $('#inClient').value.trim(),
      company: $('#inCompany').value.trim(),
      phone: $('#inPhone').value.trim(),
      address: $('#inAddress').value.trim(),
      notes: $('#inNotes').value.trim(),
    };
    state.dirty = true;
    saveCurrent(false);
    closeModal();
    toast('تم حفظ البيانات');
  });
}

function readBrandForm() {
  const v = (id) => { const el = $('#' + id); return el ? String(el.value || '').trim() : ''; };
  return {
    company: v('brCompany'), logo: v('brLogo'), address: v('brAddress'), phones: v('brPhones'),
    tax: v('brTax'), cr: v('brCr'), email: v('brEmail'), site: v('brSite'), foot1: v('brFoot1'), foot2: v('brFoot2'), tagline: v('brTagline'),
  };
}

function settingsModal() {
  const st = state.project.settings || { currency: 'ج.م' };
  openModal(`
    <h3>الإعدادات</h3>
    <div class="br-section">
      <div class="section-head" style="margin-top:0"><span>بيانات الشركة (بتطلع في كل المخرجات)</span></div>
      <div class="br-prof-row">
        <select id="brProfile" aria-label="بروفايل الشركة">
          <option value="">— بروفايل محفوظ —</option>
          ${brandProfiles().map((b, i) => `<option value="${i}"${b.company && b.company === brand().company ? ' selected' : ''}>${escapeHtml(b.company || 'بدون اسم')}</option>`).join('')}
        </select>
        <button class="btn ghost small" id="brSave">حفظ كبروفايل</button>
        <button class="btn ghost small" id="brDel">حذف</button>
      </div>
      <label class="field"><span>اسم المعمل / الشركة</span><input type="text" id="brCompany" value="${escapeHtml(brand().company)}" placeholder="مثال: ورشة النور للمطابخ"></label>
      <label class="field"><span>جملة قصيرة (تاجلاين)</span><input type="text" id="brTagline" value="${escapeHtml(brand().tagline || '')}" placeholder="مثال: مطابخ بمعايير هندسية"></label>
      <label class="field"><span>سماكة الظهر (مم)</span>
        <select id="setBackThk">
          <option value="6"${(Number((state.project.settings || {}).backThk) || 6) === 6 ? ' selected' : ''}>6 مم</option>
          <option value="3"${Number((state.project.settings || {}).backThk) === 3 ? ' selected' : ''}>3 مم</option>
          <option value="10"${Number((state.project.settings || {}).backThk) === 10 ? ' selected' : ''}>10 مم</option>
        </select>
      </label>
      <div class="field"><span>اللوجو</span>
        <div style="display:flex;align-items:center;gap:8px;flex:1">
          ${brand().logo ? `<img src="${brand().logo}" style="height:34px;width:auto;max-width:90px;object-fit:contain;border:1px solid var(--line);border-radius:8px;padding:3px;background:#fff">` : '<span class="hintline" style="margin:0">مفيش لوجو</span>'}
          <label class="btn ghost small" style="cursor:pointer;margin:0">اختيار صورة<input type="file" id="brLogoFile" accept="image/png,image/jpeg,image/svg+xml,image/webp" style="display:none"></label>
          ${brand().logo ? '<button class="btn ghost small" id="brLogoClear">شيل</button>' : ''}
        </div>
      </div>
      <input type="hidden" id="brLogo" value="${brand().logo}">
      <label class="field"><span>العنوان</span><input type="text" id="brAddress" value="${escapeHtml(brand().address)}" placeholder="المدينة — الشارع"></label>
      <label class="field"><span>أرقام التليفون</span><input dir="ltr" style="text-align:left" type="text" id="brPhones" value="${escapeHtml(brand().phones)}" placeholder="0100… / 0122…"></label>
      <label class="field"><span>الرقم الضريبي</span><input dir="ltr" style="text-align:left" type="text" id="brTax" value="${escapeHtml(brand().tax)}" placeholder="اختياري"></label>
      <label class="field"><span>السجل التجاري</span><input dir="ltr" style="text-align:left" type="text" id="brCr" value="${escapeHtml(brand().cr)}" placeholder="اختياري"></label>
      <label class="field"><span>الإيميل</span><input dir="ltr" style="text-align:left" type="text" id="brEmail" value="${escapeHtml(brand().email)}" placeholder="اختياري"></label>
      <label class="field"><span>الموقع الإلكتروني</span><input dir="ltr" style="text-align:left" type="text" id="brSite" value="${escapeHtml(brand().site)}" placeholder="اختياري"></label>
      <label class="field"><span>سطر الفوتر 1</span><input type="text" id="brFoot1" value="${escapeHtml(brand().foot1)}" placeholder="مثال: العرض ساري 15 يوم من التاريخ"></label>
      <label class="field"><span>سطر الفوتر 2</span><input type="text" id="brFoot2" value="${escapeHtml(brand().foot2)}" placeholder="مثال: الدفع 50٪ مقدم و50٪ قبل التركيب"></label>
    </div>
    <label class="field"><span>العملة</span>
      <select id="setCur">
        ${['ج.م', 'ر.س', 'د.ك', 'د.إ', '$', '€'].map(c => `<option value="${c}"${c === st.currency ? ' selected' : ''}>${curLabel(c)}</option>`).join('')}
      </select>
    </label>
    <label class="field"><span>لون خط الحيطان في المسقط</span><input type="color" id="setWall" value="${state.project.wallColor || '#3b4653'}" style="padding:2px;height:38px"></label>
    <div class="br-section" id="prjColors">
      <div class="section-head" style="margin-top:0"><span>ألوان المشروع الافتراضية — 11 جزء</span></div>
      <p class="hintline">اللون هنا هو الافتراضي لكل المشروع: أي وحدة معندهاش لون محدد بنفسها بتتبع اللي مكتوب هنا.</p>
      ${PART_ORDER.map((k) => {
        const cur = resolveColor(state.project, null, k);
        return `<div class="fin-row"><span class="fin-lbl">${partLabel(k)}</span>
          <div style="display:flex;align-items:center;gap:6px">
            <input type="color" data-prjclr="${k}" value="${cur}" style="width:46px;height:30px;padding:2px;border-radius:6px;border:1px solid var(--line)">
            <span dir="ltr" data-prjhex="${k}" style="font-size:12px;color:#555;min-width:66px">${cur}</span>
            <button type="button" class="mini" data-prjreset="${k}" title="رجوع لافتراضي البرنامج">⟲</button>
          </div></div>`;
      }).join('')}
    </div>
    <div class="fin-block">
      <h4>ألوان العرض ثلاثي الأبعاد (للعرض فقط — لا تغيّر المستندات)</h4>
      <div class="fin-row"><span class="fin-lbl">أبواب الوحدات</span><div class="fin-sw">
        ${[['wood-light', '#e8cba6', 'خشب فاتح'], ['wood-mid', '#c9a074', 'خشب متوسط'], ['wood-dark', '#7a5638', 'خشب غامق'], ['white', '#f5f5f2', 'أبيض'], ['cream', '#efe6d3', 'كريمي'], ['grey', '#b6bbc1', 'رمادي'], ['navy', '#23374e', 'كحلي'], ['green', '#4b6350', 'أخضر'], ['black', '#26282b', 'أسود']].map(([v, c, n]) => `<button type="button" class="fin-dot${((st.finish || {}).door || 'wood-mid') === v ? ' on' : ''}" data-fin="door" data-val="${v}" title="${n}" style="background:${c}"></button>`).join('')}
      </div></div>
      <div class="fin-row"><span class="fin-lbl">سطح العمل</span><div class="fin-sw">
        ${[['marble-white', '#f4f1ea', 'رخام أبيض'], ['marble-black', '#3c3b3c', 'رخام أسود'], ['marble-beige', '#dbcfb8', 'رخام بيج'], ['granite', '#8b8b8d', 'جرانيت'], ['quartz', '#f2efe8', 'كوارتز'], ['wood', '#c9a878', 'خشب']].map(([v, c, n]) => `<button type="button" class="fin-dot${((st.finish || {}).top || 'marble-white') === v ? ' on' : ''}" data-fin="top" data-val="${v}" title="${n}" style="background:${c}"></button>`).join('')}
      </div></div>
      <div class="fin-row"><span class="fin-lbl">الأرضية</span><div class="fin-sw">
        ${[['#e6ded0', 'بيج فاتح'], ['#cfc9bd', 'رمادي فاتح'], ['#a99b86', 'بيج غامق'], ['#6f6a63', 'رمادي غامق'], ['#8a6f52', 'بني']].map(([c, n]) => `<button type="button" class="fin-dot${((st.finish || {}).floor || '#e6ded0') === c ? ' on' : ''}" data-fin="floor" data-val="${c}" title="${n}" style="background:${c}"></button>`).join('')}
      </div></div>
      <div class="fin-row"><span class="fin-lbl">الأجهزة</span><div class="fin-sw">
        ${[['steel', '#dfe4ea', 'ستانلس'], ['black', '#2b2f36', 'أسود'], ['white', '#eff0f1', 'أبيض']].map(([v, c, n]) => `<button type="button" class="fin-dot${((st.finish || {}).appliance || 'steel') === v ? ' on' : ''}" data-fin="appliance" data-val="${v}" title="${n}" style="background:${c}"></button>`).join('')}
      </div></div>
      <p class="hintline">الاختيارات دي للعرض ثلاثي الأبعاد وصور العميل بس. المستندات المطبوعة بتتبع ألوان المشروع الافتراضية اللي فوق.</p>
    </div>
    <div class="field"><span>دهان الحيطان (في المنظور 3D)</span>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">
        ${[['#f3f2ef', 'أوف-وايت'], ['#dfdcd5', 'رمادي فاتح'], ['#e6dcc8', 'بيج'], ['#ffffff', 'أبيض'], ['#7c8567', 'أخضر زيتي'], ['#c2d4e0', 'أزرق فاتح']].map(([c, n]) => `
          <button type="button" class="swatch" data-paint="${c}" title="${n}" style="width:34px;height:30px;border-radius:8px;border:2px solid ${(st.wallPaint || '#f3f2ef').toLowerCase() === c ? '#b96a2c' : '#d8d2c8'};background:${c};cursor:pointer"></button>`).join('')}
      </div>
      <label style="display:flex;align-items:center;gap:8px;margin-top:6px;font-size:13px"><span>لون مخصص</span><input type="color" id="setPaint" value="${st.wallPaint || '#f3f2ef'}" style="padding:2px;height:34px;flex:1"></label>
    </div>
    <p class="hintline">العملة بتظهر في جدول الكميات وكل المستندات.</p>
    <label class="field"><span>سُمك الحيطان (سم)</span>
      <select id="setWallT">
        ${[10, 15, 20, 25].map(t => `<option value="${t}"${Number(st.wallThickness || 10) === t ? ' selected' : ''}>${t} سم</option>`).join('')}
      </select>
    </label>
    <label class="field"><span>جودة «صورة للعميل»</span>
      <select id="setHq">
        <option value="high"${(st.hqQuality || 'high') === 'high' ? ' selected' : ''}>عالية (2× بتنعيم — الأجود)</option>
        <option value="fast"${st.hqQuality === 'fast' ? ' selected' : ''}>سريعة (أسرع بكتير)</option>
      </select>
    </label>
    <label class="field"><span>اللغة</span>
      <select id="setLang">
        <option value="ar"${(localStorage.getItem('orbitKitchen.lang') || 'ar') === 'ar' ? ' selected' : ''}>العربية</option>
        <option value="en"${localStorage.getItem('orbitKitchen.lang') === 'en' ? ' selected' : ''}>English</option>
      </select>
    </label>
    <label class="field"><span>وحدة القياس</span>
      <select id="setUnits">
        ${[['cm', isEn() ? 'Centimetre' : 'سنتيمتر'], ['m', isEn() ? 'Metre' : 'متر'], ['inch', isEn() ? 'Inch' : 'بوصة']].map(([k, n]) => `<option value="${k}"${(st.units || 'cm') === k ? ' selected' : ''}>${n}</option>`).join('')}
      </select>
    </label>
    <label class="field"><span>تعديل كل الأسعار</span><input type="number" id="setAdj" value="0" step="5" placeholder="٪"></label>
    <p class="hintline">اكتب مثلًا 10 لزيادة 10٪ على كل الأسعار، أو ‎-5 لخصم 5٪ (بيتطبق مرة واحدة عند الحفظ).</p>
    <div class="modal-actions">
      <button class="btn primary" id="setOk">حفظ</button>
      <button class="btn ghost" id="setCancel">إلغاء</button>
    </div>`);
  $('#setCancel').addEventListener('click', closeModal);
  // ألوان المشروع الافتراضية: تتكتب على project.parts وتنزل لكل وحدة مش متحددة
  document.querySelectorAll('[data-prjclr]').forEach((inp) => {
    inp.addEventListener('input', (e) => {
      if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
      const k = e.target.dataset.prjclr;
      const val = String(e.target.value || '').trim();
      if (!isHex(val)) return;
      pushHistory();
      state.project.parts = Object.assign({}, state.project.parts || {}, { [k]: val });
      state.dirty = true;
      const lab = document.querySelector(`[data-prjhex="${k}"]`);
      if (lab) lab.textContent = val;
      try { applyColorChange(false); } catch (err) {}
    });
  });
  document.querySelectorAll('[data-prjreset]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (!can('design')) { toast('الدور الحالي مش مسموح له بالتعديل'); return; }
      const k = e.target.dataset.prjreset;
      pushHistory();
      if (state.project.parts) delete state.project.parts[k];
      state.dirty = true;
      const inp = document.querySelector(`[data-prjclr="${k}"]`);
      const def = resolveColor(state.project, null, k);
      if (inp) inp.value = def;
      const lab = document.querySelector(`[data-prjhex="${k}"]`);
      if (lab) lab.textContent = def;
      try { applyColorChange(false); } catch (err) {}
    });
  });
  (() => {
    const file = $('#brLogoFile');
    if (file) file.addEventListener('change', () => {
      const f = file.files && file.files[0];
      if (!f) return;
      if (f.size > 900 * 1024) { toast('اللوجو كبير — اختار صورة أصغر من 900 كيلوبايت'); return; }
      const r = new FileReader();
      r.onload = () => { const h = $('#brLogo'); if (h) h.value = String(r.result || ''); toast('اللوجو اتقرأ — اضغط حفظ'); };
      r.readAsDataURL(f);
    });
    const clr = $('#brLogoClear');
    if (clr) clr.addEventListener('click', () => { const h = $('#brLogo'); if (h) h.value = ''; toast('اللوجو هيتشال بعد الحفظ'); });
    const sel = $('#brProfile');
    if (sel) sel.addEventListener('change', () => {
      const list = brandProfiles();
      const b = list[Number(sel.value)];
      if (!b) return;
      const set = (id, v) => { const el = $('#' + id); if (el) el.value = v || ''; };
      set('brCompany', b.company); set('brAddress', b.address); set('brPhones', b.phones); set('brTax', b.tax);
      set('brCr', b.cr); set('brEmail', b.email); set('brSite', b.site); set('brFoot1', b.foot1); set('brFoot2', b.foot2);
      const h = $('#brLogo'); if (h) h.value = b.logo || '';
      if (b.prices) { state.project.prices = Object.assign({}, b.prices); state.dirty = true; }
      if (Array.isArray(b.catalog)) { state.project.catalog = JSON.parse(JSON.stringify(b.catalog)); state.dirty = true; }
      toast('البروفايل اتحدد — اضغط حفظ');
    });
    const bthk = $('#setBackThk');
    if (bthk) bthk.addEventListener('change', () => {
      state.project.settings = state.project.settings || {};
      state.project.settings.backThk = Number(bthk.value) || 6;
      state.project.settings.workshop = state.project.settings.workshop || {};
      state.project.settings.workshop.thk = Object.assign({}, (state.project.settings.workshop.thk || {}), { back: Number(bthk.value) || 6 });
      state.dirty = true;
      toast(`سماكة الظهر بقت ${bthk.value} مم — قائمة الألواح والتخطيط هيتحدّثوا`);
    });
    const save = $('#brSave');
    if (save) save.addEventListener('click', () => {
      const cur = readBrandForm();
      if (!cur.company) { toast('اكتب اسم الشركة الأول'); return; }
      const list = brandProfiles();
      const i = list.findIndex(x => x.company === cur.company);
      if (i >= 0) list[i] = cur; else list.push(cur);
      saveBrandProfiles(list);
      toast('البروفايل اتحفظ');
    });
    const del = $('#brDel');
    if (del) del.addEventListener('click', () => {
      const list = brandProfiles();
      const i = Number($('#brProfile').value);
      if (!list[i]) { toast('اختار بروفايل الأول'); return; }
      list.splice(i, 1); saveBrandProfiles(list); toast('البروفايل اتحذف');
      const sel2 = $('#brProfile'); if (sel2) sel2.selectedIndex = 0;
    });
  })();
  document.querySelectorAll('#modal [data-fin]').forEach(btn => btn.addEventListener('click', () => {
    const st = state.project.settings = state.project.settings || {};
    st.finish = st.finish || {};
    st.finish[btn.dataset.fin] = btn.dataset.val;
    state.dirty = true;
    document.querySelectorAll(`#modal [data-fin="${btn.dataset.fin}"]`).forEach(x => x.classList.remove('on'));
    btn.classList.add('on');
    if (window.__okRefresh3D) window.__okRefresh3D();
  }));
  document.querySelectorAll('#modal .swatch').forEach(b => b.addEventListener('click', () => {
    const inp = $('#setPaint'); if (inp) inp.value = b.dataset.paint;
    document.querySelectorAll('#modal .swatch').forEach(x => x.style.borderColor = '#d8d2c8');
    b.style.borderColor = '#b96a2c';
  }));
  $('#setOk').addEventListener('click', () => {
    state.project.settings = Object.assign({}, state.project.settings, {
      currency: $('#setCur').value,
      topMaterial: state.project.settings.topMaterial || 'marble',
      topColor: state.project.settings.topColor || '#3d3831',
      wallPaint: ($('#setPaint') && $('#setPaint').value) || state.project.settings.wallPaint || '#f3f2ef',
      brand: (() => { const b = readBrandForm(); setTimeout(syncAppBrandName, 0); return b; })(),
      wallThickness: Number(($('#setWallT') || {}).value || 10),
      hqQuality: ($('#setHq') || {}).value || 'high',
    });
    state.project.wallColor = $('#setWall').value;
    state.project.settings.units = $('#setUnits').value;
    const newLang = $('#setLang').value;
    localStorage.setItem('orbitKitchen.lang', newLang);
    // اسم المشروع الافتراضي يتبع اللغة (اسم المستخدم نفسه لا يتغير)
    const AR_DEF = 'مثال — مطبخ على شكل L', EN_DEF = 'Sample - L-shaped kitchen';
    if (state.project && Array.isArray(state.project.room.walls)) {
      state.project.room.walls.forEach(w => {
        const m1 = /^حيطة\s*(\d+)$/.exec(w.name || '');
        const m2 = /^Wall\s*(\d+)$/.exec(w.name || '');
        if (newLang === 'en' && m1) w.name = 'Wall ' + m1[1];
        else if (newLang === 'ar' && m2) w.name = 'حيطة ' + m2[1];
      });
    }
    if (state.project && state.project.name === AR_DEF && newLang === 'en') { state.project.name = EN_DEF; updateProjectName(); }
    else if (state.project && state.project.name === EN_DEF && newLang === 'ar') { state.project.name = AR_DEF; updateProjectName(); }
    setLang(newLang);
    setCatalogLang(newLang);
    state.project.settings.lang = newLang;
    ['#catalogGroups', '#decorGroup'].forEach(sel => { const el = $(sel); if (el) delete el.dataset.built; });
    const dg = $('#decorGroup'); if (dg) dg.dataset.built = '';
    const cg = $('#catalogGroups'); if (cg) cg.dataset.built = '';
    const adj = Number($('#setAdj').value) || 0;
    if (adj !== 0) {
      const f = 1 + adj / 100;
      for (const k of Object.keys(state.project.prices)) {
        if (typeof state.project.prices[k] === 'number') state.project.prices[k] = Math.round(state.project.prices[k] * f);
      }
    }
    state.dirty = true;
    commit();
    saveCurrent(false);
    if (typeof window !== 'undefined' && window.__okRefresh3D) setTimeout(() => window.__okRefresh3D(), 60);
    closeModal();
  });
}


function suppliersModal() {
  const st = state.project.settings = state.project.settings || {};
  st.suppliers = st.suppliers || [];
  const render = () => {
    const rows = st.suppliers.map((x, i) => `
      <tr>
        <td><input type="text" data-sup="name" data-i="${i}" value="${escapeHtml(x.name || '')}"></td>
        <td><input type="number" step="0.01" data-sup="pointValue" data-i="${i}" value="${Number(x.pointValue) || 0}"></td>
        <td><input type="number" step="0.01" data-sup="purchase" data-i="${i}" value="${Number(x.purchase) || 1}"></td>
        <td><input type="number" step="0.01" data-sup="sale" data-i="${i}" value="${Number(x.sale) || 1}"></td>
        <td><button class="mini" data-del="${i}">✕</button></td>
      </tr>`).join('');
    openModal(`
      <h3>${isEn() ? 'Suppliers and coefficients' : 'الموردون ومعاملاتهم'}</h3>
      <p class="hintline">${isEn()
        ? 'Point value turns catalog points into money, the purchase coefficient gives your cost, and the sale coefficient gives the customer price.'
        : 'قيمة النقطة بتحوّل نقاط الكتالوج لفلوس، ومعامل الشراء بيدي تكلفتك، ومعامل البيع بيدي سعر العميل.'}</p>
      <label class="sup-use"><input type="checkbox" id="supUse" ${st.useSupplierCoef ? 'checked' : ''}> <span>${isEn() ? 'Apply supplier coefficients to prices' : 'طبّق معاملات الموردين على الأسعار'}</span></label>
      <table class="sup-table"><thead><tr>
        <th>${isEn() ? 'Supplier' : 'المورد'}</th><th>${isEn() ? 'Point value' : 'قيمة النقطة'}</th>
        <th>${isEn() ? 'Purchase coef.' : 'معامل الشراء'}</th><th>${isEn() ? 'Sale coef.' : 'معامل البيع'}</th><th></th>
      </tr></thead><tbody>${rows || `<tr><td colspan="5" class="hintline">${isEn() ? 'No suppliers yet' : 'مفيش موردين لسه'}</td></tr>`}</tbody></table>
      <div class="modal-actions">
        <button class="btn ghost" id="supAdd">${isEn() ? '+ Supplier' : '+ مورد'}</button>
        <button class="btn ghost" id="supClose">${isEn() ? 'Close' : 'إغلاق'}</button>
        <button class="btn primary" id="supSave">${isEn() ? 'Save' : 'حفظ'}</button>
      </div>`);
    document.querySelectorAll('[data-sup]').forEach(inp => {
      inp.addEventListener('change', () => {
        const i = Number(inp.dataset.i);
        const f = inp.dataset.sup;
        if (!st.suppliers[i]) return;
        st.suppliers[i][f] = f === 'name' ? inp.value.trim() : (Number(inp.value) || (f === 'purchase' || f === 'sale' ? 1 : 0));
      });
    });
    document.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
      st.suppliers.splice(Number(b.dataset.del), 1);
      render();
    }));
    $('#supUse').addEventListener('change', e => { st.useSupplierCoef = e.target.checked; });
    $('#supAdd').addEventListener('click', () => {
      st.suppliers.push({ name: isEn() ? 'Supplier ' + (st.suppliers.length + 1) : 'مورد ' + (st.suppliers.length + 1), pointValue: 0, purchase: 1, sale: 1 });
      render();
    });
    $('#supClose').addEventListener('click', closeModal);
    $('#supSave').addEventListener('click', () => {
      state.dirty = true;
      saveCurrent(false);
      closeModal();
      commit();
      toast(isEn() ? 'Suppliers saved' : 'اتحفظ الموردون');
    });
  };
  render();
}

function statsModal() {
  const p = state.project;
  const q = computeQuote(p);
  const geo = state.geo;
  const byType = q.rows.map(r => `${r.label}: ${r.count} ${isEn() ? (r.count === 1 ? 'unit' : 'units') : 'وحدة'} · ${fmtM(r.cm)} ${isEn() ? 'm' : 'م'}`).join('<br>');
  const avgM = q.totalMeters > 0 ? Math.round(q.total / (q.totalMeters)) : 0;
  openModal(`
    <h3>${isEn() ? 'Project statistics' : 'إحصائيات المشروع'}</h3>
    <div class="kv" style="margin-top:8px">
      <span>${isEn() ? 'Area' : 'المساحة'}</span><span class="v">${fmtArea(geo ? geo.area : 0)} ${isEn() ? 'm²' : 'م²'}</span>
      <span>${isEn() ? 'Walls' : 'عدد الحيطان'}</span><span class="v">${p.room.walls.length}</span>
      <span>${isEn() ? 'Units' : 'عدد الوحدات'}</span><span class="v">${q.unitCount}</span>
      <span>${isEn() ? 'Total metres' : 'إجمالي الأمتار'}</span><span class="v">${fmtM(q.totalMeters * 100)} ${isEn() ? 'm' : 'م'}</span>
      <span>${isEn() ? 'Total price' : 'إجمالي السعر'}</span><span class="v">${money(q.total)} ${curLabel(q.currency)}</span>
      <span>${isEn() ? 'Average price per metre' : 'متوسط سعر المتر'}</span><span class="v">${money(avgM)} ${curLabel(q.currency)}</span>
      <span>${isEn() ? 'Price per floor m²' : 'سعر المتر المسطح'}</span><span class="v">${money(geo && geo.area ? Math.round(q.total / (geo.area / 10000)) : 0)} ${curLabel(q.currency)}</span>
      ${q.useCoef ? `<span>${isEn() ? 'Purchase cost (supplier coefficients)' : 'تكلفة الشراء (معامل الموردين)'}</span><span class="v">${money(q.cost)} ${curLabel(q.currency)}</span>
      <span>${isEn() ? 'Margin' : 'هامش الربح'}</span><span class="v">${money(q.margin)} ${curLabel(q.currency)}</span>` : ''}
      <span>${isEn() ? 'Doors / windows' : 'عدد الأبواب/الشبابيك'}</span><span class="v">${(p.openings || []).length}</span>
      <span>${isEn() ? 'Technical symbols' : 'عدد الرموز الفنية'}</span><span class="v">${(p.symbols || []).length}</span>
    </div>
    <p class="hintline" style="margin-top:10px">${byType}</p>
    <div class="modal-actions"><button class="btn ghost" id="stClose">إغلاق</button></div>`);
  $('#stClose').addEventListener('click', closeModal);
}

function dxfImport() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.dxf,text/plain';
  inp.addEventListener('change', () => {
    const file = inp.files && inp.files[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const pts = parseDXF(String(r.result));
        if (!pts || pts.length < 3) { toast('ملف DXF مفيهوش حدود غرفة'); return; }
        pushHistory();
        const { walls, angles } = wallsFromPoints(pts);
        state.project.room.walls = walls;
        state.project.room.angles = angles;
        state.project.units = [];
        state.project.openings = [];
        state.project.symbols = [];
        state.wallId = walls[0].id;
        state.selection = null;
        state.dirty = true;
        commit({ fit: true });
        toast('تم استيراد الغرفة من DXF');
      } catch (e) { toast('تعذر قراءة الملف'); }
    };
    r.readAsText(file);
  });
  inp.click();
}

function parseDXF(text) {
  const lines = text.split(/\r?\n/);
  let i = 0;
  const pts = [];
  while (i < lines.length) {
    const code = lines[i].trim();
    const val = (lines[i + 1] || '').trim();
    if (code === '0' && val === 'LWPOLYLINE') {
      i += 2;
      let cur = null;
      while (i < lines.length) {
        const c = lines[i].trim(), v = (lines[i + 1] || '').trim();
        if (c === '0') break;
        if (c === '10') cur = { x: parseFloat(v) };
        if (c === '20' && cur) { cur.y = parseFloat(v); pts.push(cur); cur = null; }
        i += 2;
      }
      continue;
    }
    if (code === '0' && (val === 'LINE')) {
      i += 2;
      let x1 = null, y1 = null, x2 = null, y2 = null;
      while (i < lines.length) {
        const c = lines[i].trim(), v = (lines[i + 1] || '').trim();
        if (c === '0') break;
        if (c === '10') x1 = parseFloat(v);
        if (c === '20') y1 = parseFloat(v);
        if (c === '11') x2 = parseFloat(v);
        if (c === '21') y2 = parseFloat(v);
        i += 2;
      }
      if ([x1, y1, x2, y2].every(n => isFinite(n))) {
        if (!pts.length) pts.push({ x: x1, y: y1 });
        pts.push({ x: x2, y: y2 });
      }
      continue;
    }
    i += 2;
  }
  // إزالة النقاط المكررة
  const out = [];
  for (const p of pts) {
    if (!isFinite(p.x) || !isFinite(p.y)) continue;
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    out.push({ x: p.x, y: p.y });
  }
  if (out.length > 2) {
    const f = out[0], l = out[out.length - 1];
    if (Math.abs(f.x - l.x) < 0.01 && Math.abs(f.y - l.y) < 0.01) out.pop();
  }
  return out;
}

/* ---------------- طباعة هندسية بمقياس دقيق ---------------- */
const PAPERS = { A4: { w: 210, h: 297 }, A3: { w: 297, h: 420 } };

function renderPlanPrint(paperKey, scaleN, kind) {
  const paper = PAPERS[paperKey] || PAPERS.A4;
  const DPI = 150;
  const pxPerMm = DPI / 25.4;
  const W = Math.round(paper.w * pxPerMm);
  const H = Math.round(paper.h * pxPerMm);
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);

  const marginMm = 12, titleMm = 28;
  const areaX = marginMm * pxPerMm;
  const areaY = marginMm * pxPerMm;
  const areaW = W - 2 * areaX;
  const areaH = H - 2 * areaY - titleMm * pxPerMm;

  const geo = state.geo;
  const project = state.project;
  const bb = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const consider = (x, y) => {
    bb.minX = Math.min(bb.minX, x); bb.maxX = Math.max(bb.maxX, x);
    bb.minY = Math.min(bb.minY, y); bb.maxY = Math.max(bb.maxY, y);
  };
  if (kind === 'elevation') {
    const wall = geo.walls.find(w => w.id === state.wallId) || geo.walls[0];
    const h = Number(project.room.height) || 280;
    consider(0, 0); consider(wall.len, h);
  } else {
    geo.points.forEach(pt => consider(pt.x, pt.y));
  }
  const spanX = Math.max(bb.maxX - bb.minX, 10);
  const spanY = Math.max(bb.maxY - bb.minY, 10);
  const pxPerCm = (pxPerMm * 10) / scaleN; // مقياس هندسي: 1 سم حقيقي = 1/N سم على الورق
  const fitScale = Math.min(areaW / (spanX * pxPerCm), areaH / (spanY * pxPerCm));
  if (fitScale < 1) {
    // الرسم أكبر من الورقة بالمقياس المطلوب: نرسمه عند حدود الورقة مع تنبيه
  }
  const cx = areaX + areaW / 2;
  const cy = areaY + areaH / 2;
  const tx = cx - ((bb.minX + bb.maxX) / 2) * pxPerCm;
  const ty = cy + ((bb.minY + bb.maxY) / 2) * pxPerCm;
  const w2p = (pt) => ({ x: pt.x * pxPerCm + tx, y: -pt.y * pxPerCm + ty });

  ctx.save();
  ctx.strokeStyle = '#c9c2b6';
  ctx.lineWidth = 1;
  ctx.strokeRect(areaX, areaY, areaW, areaH);
  ctx.restore();

  if (kind === 'elevation') {
    const wall = geo.walls.find(w => w.id === state.wallId) || geo.walls[0];
    const H2 = Number(project.room.height) || 280;
    const p0 = w2p({ x: 0, y: 0 }), p1 = w2p({ x: wall.len, y: H2 });
    ctx.strokeStyle = '#2f3a46'; ctx.lineWidth = 2;
    ctx.strokeRect(Math.min(p0.x, p1.x), Math.min(p0.y, p1.y), Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y));
    const units = project.units.filter(u => u.wallId === wall.id);
    units.forEach(u => {
      const t = TYPES[u.type] || TYPES.base;
      const yB = u.type === 'wall' ? 145 : 0;
      const yT = yB + (u.type === 'wall' ? t.height : (Number(u.height) || t.height));
      const a = w2p({ x: u.offset, y: yB }), b2 = w2p({ x: u.offset + u.width, y: yT });
      ctx.fillStyle = u.color || t.color;
      ctx.fillRect(Math.min(a.x, b2.x), Math.min(a.y, b2.y), Math.abs(b2.x - a.x), Math.abs(b2.y - a.y));
      ctx.strokeStyle = t.edge; ctx.lineWidth = 1;
      ctx.strokeRect(Math.min(a.x, b2.x), Math.min(a.y, b2.y), Math.abs(b2.x - a.x), Math.abs(b2.y - a.y));
      ctx.fillStyle = '#3b3227'; ctx.font = '600 11px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(String(Math.round(u.width)), (a.x + b2.x) / 2, (a.y + b2.y) / 2 + 4);
    });
    (project.openings || []).filter(o => o.wallId === wall.id).forEach(o => {
      const a = w2p({ x: o.offset, y: o.sill }), b2 = w2p({ x: o.offset + o.width, y: o.sill + o.height });
      ctx.fillStyle = '#d7e8f4';
      ctx.fillRect(Math.min(a.x, b2.x), Math.min(a.y, b2.y), Math.abs(b2.x - a.x), Math.abs(b2.y - a.y));
      ctx.strokeStyle = '#5f7f99'; ctx.strokeRect(Math.min(a.x, b2.x), Math.min(a.y, b2.y), Math.abs(b2.x - a.x), Math.abs(b2.y - a.y));
    });
    // مقاس الطول
    ctx.strokeStyle = '#6f675c'; ctx.lineWidth = 1;
    const d0 = w2p({ x: 0, y: -25 }), d1 = w2p({ x: wall.len, y: -25 });
    ctx.beginPath(); ctx.moveTo(d0.x, d0.y); ctx.lineTo(d1.x, d1.y); ctx.stroke();
    ctx.fillStyle = '#3b3227'; ctx.font = '700 12px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(wall.len)} ${isEn() ? 'cm' : 'سم'}`, (d0.x + d1.x) / 2, d0.y - 6);
  } else {
    // المسقط
    ctx.save();
    ctx.beginPath();
    geo.points.forEach((pt, i) => { const q = w2p(pt); if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y); });
    ctx.closePath();
    ctx.fillStyle = '#fffdf9'; ctx.fill();
    ctx.strokeStyle = project.wallColor || '#3b4653';
    ctx.lineWidth = Math.max(2, 10 * pxPerCm);
    ctx.lineJoin = 'miter';
    ctx.stroke();
    ctx.restore();

    // الوحدات
    for (const u of project.units) {
      const wall = geo.walls.find(w => w.id === u.wallId);
      if (!wall) continue;
      const corners = [wallPoint(wall, u.offset, 0), wallPoint(wall, u.offset + u.width, 0), wallPoint(wall, u.offset + u.width, u.depth), wallPoint(wall, u.offset, u.depth)].map(w2p);
      const t = TYPES[u.type] || TYPES.base;
      ctx.beginPath();
      corners.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
      ctx.closePath();
      ctx.fillStyle = u.color || t.color; ctx.fill();
      ctx.strokeStyle = t.edge; ctx.lineWidth = 1; ctx.stroke();
      if (u.width * pxPerCm > 22) {
        const c = { x: (corners[0].x + corners[2].x) / 2, y: (corners[0].y + corners[2].y) / 2 };
        ctx.fillStyle = '#3b3227'; ctx.font = '600 10px system-ui,sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(String(Math.round(u.width)), c.x, c.y + 3);
      }
    }
    // مقاسات الحيطان
    geo.walls.forEach(w => {
      const a = w2p(w.a), b2 = w2p(w.b);
      const off = 26;
      const ax = a.x - w.normal.x * off, ay = a.y + w.normal.y * off;
      const bx = b2.x - w.normal.x * off, by = b2.y + w.normal.y * off;
      ctx.strokeStyle = '#9a8f7f'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(ax, ay); ctx.moveTo(b2.x, b2.y); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      let rot = Math.atan2(by - ay, bx - ax);
      if (rot > Math.PI / 2) rot -= Math.PI;
      if (rot < -Math.PI / 2) rot += Math.PI;
      ctx.save();
      ctx.translate((ax + bx) / 2, (ay + by) / 2);
      ctx.rotate(rot);
      ctx.fillStyle = '#4a4238'; ctx.font = '700 11px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(w.len)} ${isEn() ? 'cm' : 'سم'}`, 0, -4);
      ctx.restore();
    });
  }

  // إطار العنوان
  const tbY = H - marginMm * pxPerMm - titleMm * pxPerMm;
  ctx.strokeStyle = '#2f3a46'; ctx.lineWidth = 1.5;
  ctx.strokeRect(areaX, tbY, areaW, titleMm * pxPerMm);
  ctx.fillStyle = '#1e2530';
  ctx.textAlign = 'right';
  ctx.font = '700 15px system-ui,sans-serif';
  ctx.fillText(isEn()
    ? `Orbit Kitchen — ${kind === 'elevation' ? 'Wall elevation' : 'Top view'}`
    : `أوربت كيتشن — ${kind === 'elevation' ? 'واجهة حيطة' : 'مسقط علوي'}`, areaX + areaW - 8, tbY + 22);
  ctx.font = '600 12px system-ui,sans-serif';
  const info = isEn() ? [
    `Project: ${project.name}`,
    `Client: ${project.info.client || '—'}`,
    `Scale: 1:${scaleN} on ${paperKey}`,
    `Date: ${new Date().toLocaleDateString('en-GB')}`,
    `Area: ${fmtArea(geo ? geo.area : 0)} m²`,
  ] : [
    `المشروع: ${project.name}`,
    `العميل: ${project.info.client || '—'}`,
    `المقياس: 1:${scaleN} على ${paperKey}`,
    `التاريخ: ${new Date().toLocaleDateString('ar-EG-u-nu-latn')}`,
    `المساحة: ${fmtArea(geo ? geo.area : 0)} م²`,
  ];
  info.forEach((line, i) => {
    ctx.fillText(line, areaX + areaW - 8, tbY + 44 + i * 16);
  });
  return cv.toDataURL('image/png');
}

function printScaled(paperKey, scaleN, kind) {
  let area = document.getElementById('printArea');
  if (!area) {
    area = document.createElement('div');
    area.id = 'printArea';
    document.body.appendChild(area);
  }
  const paper = PAPERS[paperKey] || PAPERS.A4;
  let st = document.getElementById('printPageStyle');
  if (!st) {
    st = document.createElement('style');
    st.id = 'printPageStyle';
    document.head.appendChild(st);
  }
  st.textContent = `@page { size: ${paper.w}mm ${paper.h}mm; margin: 0 } #printArea { padding: 0 !important; margin: 0 !important } * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }`;
  // متجهات أولًا (مقياس مضمون)، وصورة نقطية كاحتياطي
  let html = '';
  const tb = (label) => `<div style="position:absolute;left:0;right:0;bottom:0;height:40mm;border-top:0.5mm solid #333;font:9pt system-ui,sans-serif;line-height:1.3;padding:2mm 9mm;box-sizing:border-box;background:#fff">
      <div style="display:flex;justify-content:space-between;align-items:baseline">
        <div style="font-weight:700;font-size:11pt">${escapeHtml((brand() && brand().company) || 'أوربت كيتشن')}</div>
        <div style="font-size:8pt;color:#333">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
      </div>
      ${(brand() && (brand().phones || brand().address)) ? `<div style="font-size:8pt;color:#333;margin-top:0.3mm">${[escapeHtml(brand().address), ltrHTML(brand().phones)].filter(Boolean).join(' · ')}</div>` : ''}
      <div style="font-size:9.5pt;color:#111;margin-top:0.6mm">المشروع: ${escapeHtml(state.project.name || 'مشروع')}${state.project.info && state.project.info.client ? ' · العميل: ' + escapeHtml(state.project.info.client) : ''}</div>
      <div style="font-size:7.5pt;color:#333;margin-top:0.4mm">${label} · ${paperKey}</div>
      <div style="font-size:8.5pt;color:#222;margin-top:0.6mm"><strong>المفتاح:</strong>${legendHTML(state.project)}</div>
    </div>`;
  if (kind === 'three') {
    const shot = snapshot3D(2);
    if (!shot) { toast('افتح المنظور ثلاثي الأبعاد الأول بعدين اطبع الصفحة'); return; }
    html = `<div style="position:relative;width:${paper.w}mm;height:${paper.h}mm;background:#fff;overflow:hidden">
      <img src="${shot}" style="position:absolute;left:8mm;top:8mm;width:${paper.w - 16}mm;height:${paper.h - 16 - 40}mm;object-fit:cover;object-position:center">
      ${tb('منظور داخلي ملوّن — 3D view')}
    </div>`;
    area.innerHTML = html;
    document.body.classList.add('printing');
    setTimeout(() => { window.print(); document.body.classList.remove('printing'); }, 120);
    return;
  }
  try {
    const wall = state.geo.walls.find(w => w.id === state.wallId) || state.geo.walls[0];
    const availW = paper.w - 18, availH = paper.h - 8 - 44 - 4;   // مكان إطار العنوان
    const build = (sc) => kind === 'elevation'
      ? elevationSVG(state.project, state.geo, wall, { paper, scale: sc })
      : planSVG(state.project, state.geo, { paper, scale: sc });
    let sc = scaleN, r = build(sc), fits = false;
    for (const cand of [scaleN, 25, 30, 35, 40, 50, 60, 75, 100, 150, 200]) {
      if (cand < scaleN) continue;
      const t = build(cand);
      if (t.drawWmm <= availW && t.drawHmm <= availH) { sc = cand; r = t; fits = true; break; }
    }
    if (!fits) { toast(`الرسم أكبر من مقاس ${paperKey} حتى بمقياس 1:200 — اطبعه على A3`); }
    else if (sc !== scaleN) { toast(`الرسم مش داخل على ${paperKey} بمقياس 1:${scaleN} — اتبعت بمقياس 1:${sc}`); }
    const titleBlock = `<div style="position:absolute;left:0;right:0;bottom:0;height:40mm;border-top:0.5mm solid #333;font:9pt system-ui,sans-serif;line-height:1.3;padding:2mm 9mm;box-sizing:border-box;background:#fff">
      <div style="display:flex;justify-content:space-between;align-items:baseline">
        <div style="font-weight:700;font-size:11pt">أوربت كيتشن — Orbit Kitchen</div>
        <div style="font-size:8pt;color:#333">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
      </div>
      <div style="font-size:9.5pt;color:#111;margin-top:0.6mm">المشروع: ${escapeHtml(state.project.name || 'مشروع')}${state.project.info && state.project.info.client ? ' · العميل: ' + escapeHtml(state.project.info.client) : ''}${state.project.info && state.project.info.phone ? ' · ' + ltrHTML(state.project.info.phone) : ''}</div>
      <div style="font-size:8.5pt;color:#333;margin-top:0.3mm">${kind === 'elevation' ? 'واجهة — Elevation' : 'مسقط علوي — Plan'} · مقياس ${'1:' + sc} · ${paperKey} · ${Math.round(wall.len || 0)} سم</div>
      <div style="font-size:8.5pt;color:#222;margin-top:0.6mm"><strong>المفتاح:</strong>${legendHTML(state.project)}</div>
    </div>`;
    html = `<div style="position:relative;width:${paper.w}mm;height:${paper.h}mm;background:#fff;overflow:hidden"><div style="position:absolute;left:0;right:0;top:8mm;bottom:44mm;display:flex;align-items:center;justify-content:center">${r.svg}</div>${titleBlock}</div>`;
  } catch (e) {
    const img = renderPlanPrint(paperKey, scaleN, kind);
    html = `<img src="${img}" style="width:${paper.w}mm;height:${paper.h}mm;display:block">`;
  }
  area.innerHTML = html;
  // على الموبايل بنفتح الورقة في تاب لوحدها عشان تتحفظ PDF من سفاري/كروم
  const mobilePrint = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
  if (mobilePrint) {
    const css = `@page{size:${paper.w}mm ${paper.h}mm;margin:0} html,body{margin:0;padding:0;background:#fff} *{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important}`;
    const doc = '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + (state.project.name || 'Orbit Kitchen') + '</title><style>' + css + '</style></head><body>' + html + '<' + 'script>window.addEventListener("load",function(){setTimeout(function(){window.print()},500)});<' + '/script></body></html>';
    const url = URL.createObjectURL(new Blob([doc], { type: 'text/html;charset=utf-8' }));
    const w = window.open(url, '_blank');
    if (w) {
      setTimeout(() => URL.revokeObjectURL(url), 120000);
      toast('الورقة اتفتحت في تاب جديد — من هناك اختار «حفظ كـ PDF» أو اطبع');
      return;
    }
    URL.revokeObjectURL(url);
  }
  document.body.classList.add('printing');
  setTimeout(() => {
    window.print();
    document.body.classList.remove('printing');
  }, 80);
}



/* ---------------- البراندنج: بيانات الشركة لكل عميل ---------------- */
const BRAND_KEY = 'orbitKitchen.brands.v1';
// اسم الشركة في شريط البرنامج — بيتحدّث مع الملف النشط
function syncAppBrandName() {
  const el = document.querySelector('.brand-name');
  if (!el) return;
  const name = (brand() && brand().company) || 'أوربت كيتشن';
  el.textContent = name;
  document.title = `${name} — تصميم المطابخ`;
}

function brand() {
  const b = (state.project && state.project.settings && state.project.settings.brand) || {};
  return {
    company: b.company || '', logo: b.logo || '', address: b.address || '', phones: b.phones || '',
    tax: b.tax || '', cr: b.cr || '', email: b.email || '', site: b.site || '',
    foot1: b.foot1 || '', foot2: b.foot2 || '', tagline: b.tagline || '',
  };
}
function brandHasData(b) { return !!(b && (b.company || b.logo || b.address || b.phones || b.tax || b.cr || b.email || b.site || b.foot1 || b.foot2)); }
function brandProfiles() { try { return JSON.parse(localStorage.getItem(BRAND_KEY) || '[]'); } catch (e) { return []; } }
function saveBrandProfiles(list) { localStorage.setItem(BRAND_KEY, JSON.stringify(list)); }

// هيدر مختصر للمخرجات: لوجو + اسم + بيانات تواصل (بدون فراغات لو فاضي)
function brandNameInline() {
  const b = brand();
  const name = escapeHtml((b.company || '').trim() || 'أوربت كيتشن');
  const logo = b.logo ? `<img src="${b.logo}" alt="" style="height:9mm;width:auto;max-width:42mm;object-fit:contain;vertical-align:middle;margin-inline-end:2mm">` : '';
  return `${logo}<span style="display:inline-block;max-width:150mm;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle">${name}</span>`;
}
// أرقام وتليفونات وأكواد لازم تفضل LTR جوه نص عربي
function ltrHTML(v) {
  const t = (v == null ? '' : String(v)).trim();
  if (!t) return '';
  return `<bdi dir="ltr" style="unicode-bidi:isolate;direction:ltr">${escapeHtml(t)}</bdi>`;
}
function ltrCanvas(v) {
  const t = (v == null ? '' : String(v)).trim();
  if (!t) return '';
  return '\u2066' + t + '\u2069';
}
function brandHeaderHTML({ big } = {}) {
  const b = brand();
  if (!brandHasData(b)) return '';
  const contact = [ltrHTML(b.phones), ltrHTML(b.email), ltrHTML(b.site)].filter(Boolean).join(' · ');
  const legal = [b.tax ? `الرقم الضريبي: ${ltrHTML(b.tax)}` : '', b.cr ? `السجل التجاري: ${ltrHTML(b.cr)}` : ''].filter(Boolean).join(' · ');
  const logo = b.logo ? `<img src="${b.logo}" style="height:${big ? 20 : 12}mm;width:auto;object-fit:contain;display:block">` : '';
  return `<div class="br-head">
      ${logo}
      <div class="br-txt">
        ${b.company ? `<div class="br-name">${escapeHtml(b.company)}</div>` : ''}
        ${b.address ? `<div class="br-line">${escapeHtml(b.address)}</div>` : ''}
        ${contact ? `<div class="br-line">${contact}</div>` : ''}
        ${legal ? `<div class="br-line">${legal}</div>` : ''}
      </div>
    </div>`;
}
function brandFooterHTML() {
  const b = brand();
  const lines = [b.foot1, b.foot2].filter(Boolean);
  if (!lines.length) return '';
  return `<div class="br-foot">${lines.map(l => `<div>${escapeHtml(l)}</div>`).join('')}</div>`;
}

/* ---------------- حفظ صورة نظيفة للعميل (PNG) ---------------- */
function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('img')); im.src = src; });
}
function svgImage(svg) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  return loadImage(url).then(im => { setTimeout(() => URL.revokeObjectURL(url), 500); return im; });
}
function slugName() {
  const p = state.project || {};
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const base = String(p.name || 'مشروع').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-').slice(0, 40);
  return `${base}-${stamp}`;
}

// شريط براند تحت أي صورة منظور (1x/2x/4x/بانوراما) — اسم المعمل + اللوجو + التاريخ
async function brandStripImage(dataUrl, label, meta) {
  const b = brand();
  const name = (b.company || '').trim() || 'أوربت كيتشن';
  try {
    const img = await loadImage(dataUrl);
    const W = img.width, bandH = Math.max(56, Math.round(W * 0.055));
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = img.height + bandH;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(img, 0, 0);
    ctx.fillStyle = '#1F3A5F'; ctx.fillRect(0, img.height, W, Math.max(2, Math.round(W * 0.0016)));
    const pad = Math.round(W * 0.025);
    const fs = Math.round(bandH * 0.36);
    ctx.textBaseline = 'middle';
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1B1F24';
    ctx.font = `700 ${fs}px "Segoe UI","Noto Kufi Arabic",system-ui,sans-serif`;
    ctx.fillText(name, W - pad, img.height + bandH / 2);
    let leftX = pad;
    if (b.logo) {
      const li = await loadImage(b.logo).catch(() => null);
      if (li) {
        const lh = Math.round(bandH * 0.66), lw = Math.min(Math.round(W * 0.22), Math.round((li.width / li.height) * lh));
        ctx.drawImage(li, pad, img.height + (bandH - lh) / 2, lw, lh);
        leftX = pad + lw + Math.round(bandH * 0.22);
      }
    }
    const smallFs = Math.round(fs * 0.72);
    ctx.font = `${smallFs}px "Segoe UI","Noto Kufi Arabic",system-ui,sans-serif`;
    ctx.fillStyle = '#555555';
    const baseY = img.height + bandH / 2;
    // الكلمة العربية لوحدها، وبعدها الأرقام لوحدها — عشان مفيش تعارض اتجاهات
    ctx.direction = 'rtl';
    ctx.textAlign = 'left';
    const lbl = label || '';
    ctx.fillText(lbl, leftX, baseY);
    const lblW = ctx.measureText(lbl).width;
    // الأرقام على الكانفاس بتتقلب مع الاتجاه العربي، فبنكتب المقاس لوحده وبمحاذاة صريحة
    if (meta) {
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillText(String(meta), leftX + lblW + Math.round(bandH * 0.25), baseY);
    }
    return cv.toDataURL('image/png');
  } catch (e) { return dataUrl; }
}

async function saveImage(kind, preset) {
  const p = state.project;
  if (!p) return;
  if (!preset) toast('بنجهّز الصورة...', 2500);
  const b = brand();
  let img = null, tag = 'منظور';
  if (preset) { img = await loadImage(preset); tag = 'منظور-عميل'; }
  try {
    if (preset) throw { skip: true };
    if (kind === 'three') {
      if (!isOpen()) {
        const tab = document.querySelector('.vtab[data-view="three"]');
        if (tab) tab.click();
        await waitFor(() => isOpen(), 120, 100);
        await sleepMs(1200);
      }
      const d = snapshot3D(2);
      if (!d) throw new Error('no 3d');
      img = await loadImage(d);
      tag = 'منظور-3D';
    } else if (kind === 'plan') {
      const r = planSVG(p, state.geo, { paper: { w: 210, h: 297 }, scale: 20 });
      img = await svgImage(r.svg);
      tag = 'مسقط';
    } else {
      const wall = state.geo.walls.find(w => w.id === state.wallId) || state.geo.walls[0];
      const r = elevationSVG(p, state.geo, wall, { paper: { w: 210, h: 297 }, scale: 20 });
      img = await svgImage(r.svg);
      tag = 'واجهة-' + String((wall && wall.name) || '').replace(/\s+/g, '');
    }
  } catch (e) { if (!preset) { toast('مش قادر أجهّز الصورة — جرّب تاني'); return; } }

  if (!img) { toast('مش قادر أجهّز الصورة — جرّب تاني'); return; }
  const K = Math.max(1, Math.min(5, Math.max(1, img.width) / 900));   // عناصر البراندنج بتكبر مع الصورة                                   // 2× على الأقل
  const pad = 44 * K;
  const hasHead = !!(b.company || b.logo || b.phones || b.address);
  const hasFoot = !!(b.foot1 || b.foot2);
  const headH = hasHead ? 104 * K : 0;
  const footH = hasFoot ? 74 * K : 0;
  const dw = Math.round(img.width * K), dh = Math.round(img.height * K);
  const cv = document.createElement('canvas');
  cv.width = dw + pad * 2;
  cv.height = dh + pad * 2 + headH + footH;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#F7F6F3';
  ctx.fillRect(0, 0, cv.width, cv.height);
  // كارت أبيض للرسم
  const cardX = pad, cardY = pad + headH, cardW = dw, cardH = dh;
  ctx.fillStyle = '#fff';
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // هيدر البراندنج
  if (hasHead) {
    let x = cv.width - pad;
    const y0 = pad;
    if (b.logo) {
      try {
        const lg = await loadImage(b.logo);
        const lh = 84 * K / 2, lw = lg.width * (lh / lg.height);
        ctx.drawImage(lg, cv.width - pad - lw, y0, lw, lh);
        x = cv.width - pad - lw - 24 * K / 2;
      } catch (e) { /* لوجو تالف */ }
    }
    ctx.textAlign = 'right';
    ctx.direction = 'rtl';
    ctx.fillStyle = '#1B1F24';
    ctx.font = `700 ${22 * K / 2}px "Segoe UI","Noto Kufi Arabic",system-ui,sans-serif`;
    if (b.company) ctx.fillText(b.company, x, y0 + 26 * K / 2);
    ctx.fillStyle = '#6E7681';
    ctx.font = `${14 * K / 2}px "Segoe UI","Noto Kufi Arabic",system-ui,sans-serif`;
    const line2 = [b.address, ltrCanvas(b.phones)].filter(Boolean).join(' · ');
    if (line2) ctx.fillText(line2, x, y0 + 50 * K / 2);
    const line3 = [b.tax ? 'ضريبي: ' + ltrCanvas(b.tax) : '', b.cr ? 'س.ت: ' + ltrCanvas(b.cr) : '', ltrCanvas(b.email), ltrCanvas(b.site)].filter(Boolean).join(' · ');
    if (line3) ctx.fillText(line3, x, y0 + 72 * K / 2);
  }

  ctx.drawImage(img, cardX, cardY, cardW, cardH);
  ctx.strokeStyle = '#E7E4DE';
  ctx.lineWidth = K;
  ctx.strokeRect(cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1);

  // فوتر
  if (hasFoot) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#6E7681';
    ctx.font = `${13 * K / 2}px "Segoe UI","Noto Kufi Arabic",system-ui,sans-serif`;
    const fy = cardY + cardH + 30 * K / 2;
    if (b.foot1) ctx.fillText(b.foot1, cv.width - pad, fy);
    if (b.foot2) ctx.fillText(b.foot2, cv.width - pad, fy + 22 * K / 2);
  }
  // اسم المشروع + التاريخ (على الشمال)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8A9099';
  ctx.font = `${12 * K / 2}px "Segoe UI","Noto Kufi Arabic",system-ui,sans-serif`;
  ctx.fillText(`${p.name || ''} · ${new Date().toLocaleDateString('ar-EG-u-nu-latn')}`, pad, cv.height - pad * 0.5);

  const url = cv.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugName()}-${tag}.png`;
  document.body.appendChild(a); a.click(); a.remove();
  toast('الصورة اتحفظت');
}

/* ---------------- «صورة للعميل»: رندر بجودة عالية + براندنج ---------------- */
async function clientImage() {
  const p = state.project;
  if (!p) return;
  if (state.mode !== 'three') {
    const tab = document.querySelector('.vtab[data-view="three"]');
    if (tab) tab.click();
    await waitFor(() => isOpen(), 120, 100);
    await sleepMs(1400);
  }
  if (!isOpen()) { toast('افتح المنظور الأول'); return; }
  busy(true, 'بنجهّز صورة العميل بجودة عالية…');
  await sleepMs(400);
  let data = null;
  try {
    const hqFast = ((state.project.settings || {}).hqQuality === 'fast');
    data = hqFast ? snapshot3D(1, 1) : snapshot3D(2, 2);   // عالية: 2× بتنعيم — سريعة: لقطة فورية
  } catch (e) { data = null; }
  if (!data) { try { data = snapshot3D(1, 1); } catch (e) { data = null; } }   // خطة بديلة لو الرندر العالي فشل
  busy(false);
  if (!data) { toast('مش قادر أطلع الرندر — جرّب تاني'); return; }
  await saveImage('three', data);
}
/* ---------------- تصدير للعميل: ملف PDF واحد بكل الصفحات ---------------- */
function sleepMs(ms) { return new Promise(r => setTimeout(r, ms)); }
function waitFor(fn, tries = 80, ms = 100) {
  return new Promise(res => {
    let n = 0;
    const tick = () => { if (fn() || n++ >= tries) return res(!!fn()); setTimeout(tick, ms); };
    tick();
  });
}

// يحط رسم SVG على ورقة A4 بأكبر مقياس يدخل

function bestScale(wcm, hcm, availWmm, availHmm) {
  const nW = (wcm * 10) / Math.max(1, availWmm);
  const nH = (hcm * 10) / Math.max(1, availHmm);
  const n = Math.min(nW, nH);
  return Math.max(5, Math.floor(n));
}
function planExtent(geo) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const w of geo.walls) {
    for (const pt of [w.a, w.b]) { minX = Math.min(minX, pt.x); maxX = Math.max(maxX, pt.x); minY = Math.min(minY, pt.y); maxY = Math.max(maxY, pt.y); }
  }
  if (!isFinite(minX)) return { w: 400, h: 300 };
  return { w: Math.max(50, maxX - minX), h: Math.max(50, maxY - minY) };
}
function fittedSVG(build, availW, availH, startScale) {
  let sc = startScale, r = build(startScale), ok = false;
  for (const cand of [startScale, 25, 30, 35, 40, 50, 60, 75, 100, 150, 200]) {
    if (cand < startScale) continue;
    const t = build(cand);
    if (t.drawWmm <= availW && t.drawHmm <= availH) { sc = cand; r = t; ok = true; }  // آخر مقياس داخل = الأكبر
  }
  return { ...r, scale: sc, fits: ok };
}

function clientSheet(inner, { w = 210, h = 297, last = false } = {}) {
  return `<section class="pg" style="width:${w}mm;height:${h}mm;${last ? '' : 'page-break-after:always;break-after:page;'}">${inner}${brandFooterHTML()}</section>`;
}

async function clientExport() {
  const p = state.project;
  if (!p) return;
  toast('بنجهّز ملف العميل...', 4000);
  const paper = { w: 210, h: 297 };
  // 1) صورة المنظور
  let shot = null;
  try {
    if (!isOpen()) {
      const tab = document.querySelector('.vtab[data-view="three"]');
      if (tab) tab.click();
      await waitFor(() => isOpen(), 120, 100);
      await sleepMs(1200);
    }
    shot = snapshot3D(2);
  } catch (e) { shot = null; }

  const dateStr = new Date().toLocaleDateString('ar-EG-u-nu-latn', { dateStyle: 'long' });
  const info = p.info || {};
  const q = computeQuote(p);
  const cur = (p.settings && p.settings.currency) || q.currency || 'ج.م';
  const projName = escapeHtml(p.name || 'مشروع مطبخ');
  const clientName = escapeHtml(info.client || '—');
  const phone = escapeHtml(info.phone || '');
  const addr = escapeHtml(info.address || info.notes || '');

  const bh = brandHeaderHTML({ big: false });
  const bf = brandFooterHTML();
  const head = (title, sub) => `${bh}
    <div class="pg-head">
      <div class="pg-brand">أوربت كيتشن — Orbit Kitchen</div>
      <div class="pg-title">${title}</div>
      <div class="pg-sub">${sub}</div>
    </div>`;

  // غلاف
  const coverBrand = brandHeaderHTML({ big: true });
  const cover = clientSheet(`
    <div class="cover">
      ${coverBrand}
      <div class="cover-top">
        <div class="cover-brand">أوربت كيتشن — Orbit Kitchen</div>
        <div class="cover-date">${dateStr}</div>
      </div>
      <h1>${projName}</h1>
      <div class="cover-client">العميل: <strong>${clientName}</strong>${phone ? ' · ' + phone : ''}</div>
      ${addr ? `<div class="cover-addr">${addr}</div>` : ''}
      ${shot ? `<img class="cover-shot" src="${shot}" alt="منظور">` : '<div class="cover-shot cover-noshot">المنظور ثلاثي الأبعاد</div>'}
      <div class="cover-stats">
        <div><span>${p.units.length}</span>وحدة</div>
        <div><span>${(p.decor || []).length}</span>جهاز/قطعة</div>
        <div><span>${(p.room.walls || []).length}</span>حيطة</div>
        <div><span>${money(q.total)} ${cur}</span>إجمالي تقديري</div>
      </div>
    </div>`, { last: false });

  // المسقط
  const pex = planExtent(state.geo);
  const pScale = bestScale(pex.w, pex.h, 210 - 20, 297 - 90);
  const planR = { ...planSVG(p, state.geo, { paper, scale: pScale }), scale: pScale };
  const planPage = clientSheet(`${head('المسقط العلوي — Plan', `مقياس 1:${planR.scale} · A4`)}
    <div class="pg-draw">${planR.svg}</div>`);

  // واجهة كل حيطة
  const elevPages = state.geo.walls.map(w => {
    const eScale = bestScale(w.len, (state.geo.wallHeight || 270), 210 - 20, 297 - 90);
    const r = { ...elevationSVG(p, state.geo, w, { paper, scale: eScale }), scale: eScale };
    return clientSheet(`${head('واجهة — Elevation', `${escapeHtml(w.name || 'حيطة')} · طول ${Math.round(w.len)} سم · مقياس 1:${r.scale}`)}
      <div class="pg-draw">${r.svg}</div>`);
  }).join('');

  // صفحة المنظور
  const threePage = shot ? clientSheet(`${head('المنظور ثلاثي الأبعاد — 3D view', 'منظور داخلي ملوّن')}
    <div class="pg-shot"><img src="${shot}" alt="منظور"></div>`) : '';

  // المقايسة
  const rowsHtml = [
    ...q.rows.filter(r => r.count > 0).map(r => `<tr><td>${r.label}</td><td class="c">${r.count}</td><td class="c">${fmtM(r.cm)} م</td><td class="c">${money(r.price)}</td><td class="c">${money(r.total)}</td></tr>`),
    ...(q.specialRows || []).map(r => `<tr><td>${escapeHtml(r.label)}</td><td class="c">1</td><td class="c">—</td><td class="c">${money(r.price)}</td><td class="c">${money(r.total)}</td></tr>`),
    ...q.linearRows.map(r => `<tr><td>${r.label}</td><td class="c">—</td><td class="c">${fmtM(r.cm)} م</td><td class="c">${money(r.price)}</td><td class="c">${money(r.total)}</td></tr>`),
    ...q.decorRows.map(r => `<tr><td>${r.label}</td><td class="c">${r.count}</td><td class="c">—</td><td class="c">${money(r.price)}</td><td class="c">${money(r.total)}</td></tr>`),
    ...(q.extraRows || []).map(r => `<tr><td>${escapeHtml(r.label)}</td><td class="c">${r.count}</td><td class="c">—</td><td class="c">${money(r.price)}</td><td class="c">${money(r.total)}</td></tr>`),
  ].join('');
  const quotePage = clientSheet(`${head('المقايسة — Quotation', `عدد الوحدات ${q.unitCount} · إجمالي الأمتار ${fmtM(q.totalMeters * 100)} م`)}
    <table class="pg-table">
      <thead><tr><th>البند</th><th>العدد</th><th>الأمتار</th><th>السعر</th><th>الإجمالي</th></tr></thead>
      <tbody>${rowsHtml}
        <tr class="tot"><td colspan="4">الإجمالي (${cur})</td><td class="c">${money(q.total)}</td></tr>
      </tbody>
    </table>
    <div class="pg-note">الأسعار تقديرية وقابلة للتغيير حسب الخامات والموردين. الملف صادر من أوربت كيتشن في ${dateStr}.</div>`, { last: true });

  const css = `
    @page { size: A4; margin: 0 }
    html,body{margin:0;padding:0;background:#fff;color:#1B1F24;font-family:"Segoe UI","Noto Kufi Arabic","Cairo",system-ui,sans-serif}
    *{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important;box-sizing:border-box}
    .pg{position:relative;overflow:hidden;background:#fff;padding:12mm 10mm;display:flex;flex-direction:column}
    .pg-head{border-bottom:0.4mm solid #1F3A5F;padding-bottom:2.5mm;margin-bottom:4mm}
    .pg-brand{font-size:8.5pt;color:#6E7681;letter-spacing:.3px}
    .pg-title{font-size:15pt;font-weight:700;margin-top:1mm;color:#1F3A5F}
    .pg-sub{font-size:9pt;color:#6E7681;margin-top:.6mm}
    .pg-draw{flex:1;display:flex;align-items:center;justify-content:center;min-height:0}
    .pg-draw svg{max-width:100%;max-height:100%;height:auto}
    .pg-shot{flex:1;display:flex;align-items:center;justify-content:center}
    .pg-shot img{max-width:100%;max-height:100%;object-fit:contain;border:0.3mm solid #E7E4DE}
    .cover{display:flex;flex-direction:column;height:100%}
    .cover-top{display:flex;justify-content:space-between;align-items:baseline;font-size:9pt;color:#6E7681}
    .cover-brand{font-weight:700;color:#1F3A5F;font-size:11pt}
    .cover h1{font-size:26pt;margin:8mm 0 2mm;color:#1B1F24}
    .cover-client{font-size:12pt;color:#333A42}
    .cover-addr{font-size:9.5pt;color:#6E7681;margin-top:1mm}
    .cover-shot{width:100%;height:118mm;object-fit:cover;border-radius:3mm;margin:6mm 0;border:0.3mm solid #E7E4DE}
    .cover-noshot{display:flex;align-items:center;justify-content:center;background:#F7F6F3;color:#6E7681;font-size:11pt}
    .cover-stats{display:flex;gap:4mm;margin-top:auto}
    .cover-stats>div{flex:1;background:#F7F6F3;border:0.3mm solid #E7E4DE;border-radius:3mm;padding:4mm;font-size:8.5pt;color:#6E7681}
    .cover-stats span{display:block;font-size:14pt;font-weight:700;color:#1F3A5F;margin-bottom:1mm}
    .pg-table{width:100%;border-collapse:collapse;font-size:9.5pt}
    .pg-table th{background:#F2F5F9;color:#1F3A5F;font-size:8.5pt;text-align:right;padding:2mm;border-bottom:0.3mm solid #D9DEE6}
    .pg-table td{padding:2mm;border-bottom:0.25mm solid #EDEAE4}
    .pg-table .c{text-align:center;white-space:nowrap}
    .pg-table tr.tot td{font-weight:700;background:#F7F6F3;border-bottom:0}
    .pg-note{margin-top:5mm;font-size:8.5pt;color:#6E7681}
    .br-head{display:flex;align-items:center;gap:4mm;border-bottom:0.3mm solid #E7E4DE;padding-bottom:2.5mm;margin-bottom:3mm}
    .br-name{font-size:11pt;font-weight:700;color:#1B1F24}
    .br-line{font-size:8pt;color:#6E7681;margin-top:.4mm}
    .br-foot{margin-top:auto;padding-top:3mm;border-top:0.25mm solid #E7E4DE;font-size:7.8pt;color:#6E7681;line-height:1.5}
  `;

  const body = cover + planPage + elevPages + threePage + quotePage;
  const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${projName} — أوربت كيتشن</title><style>${css}</style></head><body>${body}</body></html>`;
  window.__clientHTML = html;
  const w = window.open('', '_blank');
  if (!w) { toast('المتصفح منع فتح نافذة الطباعة — اسمح بالنوافذ المنبثقة'); return; }
  w.document.open(); w.document.write(html); w.document.close();
  w.addEventListener('load', () => setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* المستخدم يطبع يدوي */ } }, 700));
  toast('الملف اتفتح في تاب جديد — اختار «حفظ كـ PDF»');
}

function fittedScaleFor(kind, paperKey, scaleN) {
  try {
    const paper = PAPERS[paperKey] || PAPERS.A4;
    const availW = paper.w - 18, availH = paper.h - 8 - 44 - 4;
    const wall = state.geo.walls.find((w) => w.id === state.wallId) || state.geo.walls[0];
    const build = (sc) => kind === 'elevation'
      ? elevationSVG(state.project, state.geo, wall, { paper, scale: sc })
      : planSVG(state.project, state.geo, { paper, scale: sc });
    for (const cand of [scaleN, 25, 30, 35, 40, 50, 60, 75, 100, 150, 200]) {
      if (cand < scaleN) continue;
      const t = build(cand);
      if (t.drawWmm <= availW && t.drawHmm <= availH) return cand;
    }
    return null;
  } catch (e) { return null; }
}

function printScaledModal() {
  openModal(`
    <h3>طباعة هندسية بمقياس</h3>
    <p class="sub">الرسم بيتطبع بمقاس ورقة حقيقي ومقياس مضبوط مع إطار عنوان.</p>
    <p class="warnline" style="background:#fff4e5;border:1px solid #e0a458;border-radius:8px;padding:8px 10px;font-size:13px;color:#7a4a12;margin:8px 0">الطباعة بالألوان — لو طبعت أبيض وأسود الرموز مش هتتفرق. اختار طباعة ملوّنة من إعدادات الطابعة.</p>
    <p class="hintline">لو الرسم كبير على A4، اختار A3 أو مقياس أصغر — البرنامج بيكبّر المقياس تلقائيًا لو الرسم مش داخل، وبيقولك المقياس اللي اتطبع بيه في إطار العنوان.</p>
    <p style="background:#eef4ec;border:1px solid #9dbb92;border-radius:8px;padding:8px 10px;font-size:13px;color:#2f4a26;margin:8px 0;line-height:1.55"><strong>في نافذة الطباعة اللي هتفتح:</strong> اختار الطابعة، وخلي «الهوامش / Margins» = <b>بلا / None</b>، وشيل علامة <b>«ملاءمة الصفحة / Fit to page»</b>، وخلي «المقياس / Scale» = <b>100%</b>. لو غيّرت أي واحدة منهم الرسم هيتصغّر والمقاس يبوظ.</p>
    <label class="field"><span>العرض</span>
      <select id="psKind">
        <option value="plan">مسقط علوي</option>
        <option value="elevation">واجهة الحيطة الحالية</option>
        <option value="three">منظور 3D ملوّن</option>
      </select>
    </label>
    <label class="field"><span>الورقة</span>
      <select id="psPaper"><option value="A4">A4 (210×297)</option><option value="A3">A3 (297×420)</option></select>
    </label>
    <label class="field"><span>المقياس</span>
      <select id="psScale"><option value="20">1:20</option><option value="25">1:25</option><option value="50">1:50</option></select>
    </label>
    <p class="hintline" id="psPreview" style="font-weight:700"></p>
    <div class="modal-actions">
      <button class="btn primary" id="psOk">طباعة</button>
      <button class="btn ghost" id="psCancel">إلغاء</button>
    </div>`);
  const updatePsPreview = () => {
    const el = $('#psPreview');
    if (!el) return;
    const kind = $('#psKind').value, paperKey = $('#psPaper').value, sc = Number($('#psScale').value) || 20;
    if (kind === 'three') { el.textContent = 'المنظور بيتطبع صورة على الورقة كاملة — مفيش مقياس هندسي.'; return; }
    const fit = fittedScaleFor(kind, paperKey, sc);
    if (fit == null) { el.textContent = `الرسمة أكبر من ${paperKey} حتى بمقياس 1:200 — اختار A3.`; return; }
    el.textContent = fit === sc
      ? `هيطلع بمقياس 1:${sc} زي ما هو مطلوب.`
      : `هيطلع بمقياس 1:${fit} — الرسمة أكبر من الورقة بمقياس 1:${sc}.`;
  };
  ['#psKind', '#psPaper', '#psScale'].forEach((sel) => { const e = $(sel); if (e) e.addEventListener('change', updatePsPreview); });
  updatePsPreview();
  $('#psCancel').addEventListener('click', closeModal);
  $('#psOk').addEventListener('click', () => {
    const kind = $('#psKind').value, paper = $('#psPaper').value, sc = Number($('#psScale').value) || 20;
    closeModal();
    if (kind === 'three') {
      // لازم المنظور ثلاثي الأبعاد يكون مفتوح ومحمّل قبل أخذ الصورة
      const tab = document.querySelector('.vtab[data-view="three"]');
      if (tab) tab.click();
      setTimeout(() => printScaled(paper, sc, kind), 2600);
    } else {
      setTimeout(() => printScaled(paper, sc, kind), 120);
    }
  });
}

// ——— مخزون الخامات والتكلفة الفعلية ———

/** الأرقام اللي التكلفة بتتحسب منها: ألواح مطلوبة، اكسسوار، شريط حواف، سعر البيع */
function costInputs(p) {
  const WS = getWorkshop(p);
  const sheet = sheetOf(WS, 'body');
  const nest = nestWithOffcuts(p, sheet);
  const sheets = nest.groups.map((g) => ({ mat: g.mat, thk: Math.round(g.thk * 10), count: g.sheetCount, size: sheet.key }));
  const { rows } = panelList(p);
  const sum = projectHardware(p).sum;
  const hw = { hinge: sum.hinges, slide: sum.slides, handle: sum.handles, shelfPin: sum.shelfPins, leg: sum.legs };
  let confirmat = 0;
  for (const u of (p.units || [])) {
    const d = unitDrilling(u, p);
    confirmat += d.joints.reduce((a, j) => a + (Number(j.count) || 0), 0);
  }
  const edge = edgeBandTotals(projectPanelsEdited(p)).reduce((a, r) => a + r.meters, 0);
  const q = computeQuote(p);
  return {
    sheets, hw: Object.assign({}, hw, { confirmat }),
    edgeMeters: Math.round(edge * 100) / 100, saleTotal: q.total,
    panelCount: rows.length, unitCount: (p.units || []).length,
  };
}

function shortageLine(cost) {
  if (!cost || !cost.missing.length) return '';
  const items = cost.missing.map((m) => `${escapeHtml(m.name)} ناقص ${Math.round((m.need - m.have) * 10) / 10}`).join(' · ');
  return `<div class="stk-warn">⚠ الخام مش كافي للمشروع: ${items}</div>`;
}

function stockModal() {
  if (!can('stock')) { toast('المخزون متاح للمدير بس'); return; }
  const p = state.project;
  const cur = curLabel((p.settings && p.settings.currency) || 'ج.م');
  const render = () => {
    const s = readStock();
    const need = costInputs(p);
    const cost = costOf(p, need);
    const lastDeduct = (p.settings && p.settings.stockDeductedAt) || '';
    const panelRows = s.panels.map((r) => `<tr>
      <td>${escapeHtml(r.mat)}</td>
      <td class="num">${r.thk} مم</td>
      <td class="num">${escapeHtml(String(r.size).replace('x', '×'))}</td>
      <td class="num">${r.qty}</td>
      <td class="num">${money(r.price)}</td>
      <td class="num"><button class="mini" data-stkdel="p:${r.id}">حذف</button></td></tr>`).join('');
    const accRows = s.acc.map((r) => `<tr>
      <td>${escapeHtml(accLabel(r.kind))}</td>
      <td class="num">${r.qty}</td>
      <td class="num">${money(r.price)}</td>
      <td class="num"><button class="mini" data-stkdel="a:${r.id}">حذف</button></td></tr>`).join('');
    const costRows = cost.lines.map((l) => `<tr>
      <td style="color:#6E7681;font-size:12px">${l.group}</td>
      <td>${escapeHtml(l.name)}${l.note ? `<span class="sub">${escapeHtml(l.note)}</span>` : ''}</td>
      <td class="num">${l.qty}</td>
      <td class="num">${money(l.unitPrice)}</td>
      <td class="num">${money(l.total)}</td></tr>`).join('');
    openModal(`
      <h3>المخزون والتكلفة الفعلية</h3>
      <p class="hintline">الرصيد بيتخصم لما تنفّذ المشروع · التكلفة بتتحسب من أسعارك إنت مش من معامل تقديري${lastDeduct ? ` · آخر خصم: ${escapeHtml(lastDeduct)}` : ''}</p>
      ${shortageLine(cost)}
      <div class="br-section">
        <h4>1) رصيد ألواح</h4>
        <table class="qtable"><thead><tr><th>المادة</th><th>السماكة</th><th>المقاس</th><th>العدد</th><th>سعر اللوح</th><th></th></tr></thead>
          <tbody>${panelRows || '<tr><td colspan="6" class="num" style="color:#8A9099">مفيش رصيد مسجّل — أضف من تحت</td></tr>'}</tbody></table>
        <div class="grid2 ws-grid" style="margin-top:8px">
          <label class="field"><span>المادة</span><select id="stkMat">${MATERIALS.map((m) => `<option value="${m}">${m}</option>`).join('')}</select></label>
          <label class="field"><span>السماكة (مم)</span><select id="stkThk"><option value="18">18</option><option value="16">16</option><option value="12">12</option><option value="6">6</option><option value="3">3</option></select></label>
          <label class="field"><span>المقاس</span><select id="stkSize">${SHEET_SIZES.map((x) => `<option value="${x.key}">${x.label}</option>`).join('')}</select></label>
          <label class="field"><span>عدد الألواح</span><input type="number" id="stkQty" value="0" min="0" inputmode="numeric"></label>
          <label class="field"><span>سعر اللوح (${cur})</span><input type="number" id="stkPrice" value="0" min="0" inputmode="numeric"></label>
        </div>
        <button class="btn ghost small" id="stkAddPanel">+ إضافة / شراء ألواح</button>
      </div>
      <div class="br-section">
        <h4>2) رصيد اكسسوار</h4>
        <table class="qtable"><thead><tr><th>الصنف</th><th>العدد</th><th>سعر الوحدة</th><th></th></tr></thead>
          <tbody>${accRows || '<tr><td colspan="4" class="num" style="color:#8A9099">مفيش رصيد مسجّل</td></tr>'}</tbody></table>
        <div class="grid2 ws-grid" style="margin-top:8px">
          <label class="field"><span>الصنف</span><select id="stkAcc">${ACC.map((a) => `<option value="${a.key}">${a.label}</option>`).join('')}</select></label>
          <label class="field"><span>العدد</span><input type="number" id="stkAccQty" value="0" min="0" inputmode="numeric"></label>
          <label class="field"><span>سعر الوحدة (${cur})</span><input type="number" id="stkAccPrice" value="0" min="0" inputmode="numeric"></label>
        </div>
        <button class="btn ghost small" id="stkAddAcc">+ إضافة / شراء اكسسوار</button>
      </div>
      <div class="br-section">
        <h4>3) مصنعية (اختيارية)</h4>
        <div class="grid2 ws-grid">
          <label class="field"><span>لكل لوح (${cur})</span><input type="number" id="stkLabPanel" value="${s.labour.perPanel}" min="0" inputmode="numeric"></label>
          <label class="field"><span>لكل وحدة (${cur})</span><input type="number" id="stkLabUnit" value="${s.labour.perUnit}" min="0" inputmode="numeric"></label>
        </div>
      </div>
      <div class="br-section">
        <h4>4) تكلفة المشروع الحالي</h4>
        <table class="qtable"><thead><tr><th>البند</th><th>التفصيل</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead>
          <tbody>${costRows || '<tr><td colspan="5" class="num" style="color:#8A9099">مفيش بنود</td></tr>'}</tbody></table>
        <table class="qtable" style="margin-top:8px"><tbody>
          <tr><td>ألواح</td><td class="num">${money(cost.panelsTotal)}</td></tr>
          <tr><td>اكسسوار</td><td class="num">${money(cost.accTotal)}</td></tr>
          <tr><td>شريط حواف</td><td class="num">${money(cost.tapeTotal)}</td></tr>
          <tr><td>مصنعية</td><td class="num">${money(cost.labourTotal)}</td></tr>
          <tr class="total"><td>التكلفة الفعلية</td><td class="num">${money(cost.total)}</td></tr>
          <tr><td>سعر البيع (المقايسة)</td><td class="num">${money(cost.sale)}</td></tr>
          <tr class="total"><td>الهامش</td><td class="num">${money(cost.margin)} · ${cost.marginPct}%</td></tr>
        </tbody></table>
        ${cost.pricesMissing ? `<p class="hintline">${cost.pricesMissing} بند من غير سعر — اكتب أسعارك فوق عشان التكلفة تبقى حقيقية</p>` : ''}
      </div>
      <div class="modal-actions" style="flex-wrap:wrap;gap:8px">
        <button class="btn primary" id="stkDeduct">خصم خام المشروع</button>
        <button class="btn ghost" id="stkDoc">ورقة التكلفة الداخلية</button>
        <button class="btn ghost" id="stkDemo">أرقام تجريبية</button>
        <button class="btn ghost" id="stkClose">إغلاق</button>
      </div>`);
    $('#stkClose').addEventListener('click', closeModal);
    $('#stkAddPanel').addEventListener('click', () => {
      addPanel({ mat: $('#stkMat').value, thk: Number($('#stkThk').value), size: $('#stkSize').value, qty: Number($('#stkQty').value), price: Number($('#stkPrice').value) });
      toast('الرصيد اتحدّث');
      render();
    });
    $('#stkAddAcc').addEventListener('click', () => {
      addAcc({ kind: $('#stkAcc').value, qty: Number($('#stkAccQty').value), price: Number($('#stkAccPrice').value) });
      toast('الرصيد اتحدّث');
      render();
    });
    ['stkLabPanel', 'stkLabUnit'].forEach((id) => {
      const el = $('#' + id);
      if (el) el.addEventListener('change', () => {
        setLabour(Number($('#stkLabPanel').value), Number($('#stkLabUnit').value));
        render();
      });
    });
    document.querySelectorAll('[data-stkdel]').forEach((b) => b.addEventListener('click', () => {
      const [kind, id] = b.dataset.stkdel.split(':');
      if (kind === 'p') removePanel(id); else removeAcc(id);
      render();
    }));
    $('#stkDemo').addEventListener('click', () => {
      if (!window.confirm('أحمّل أرقام تجريبية للمخزون (تتعدل أو تتمسح)؟')) return;
      demoStock();
      toast('أرقام تجريبية اتحمّلت');
      render();
    });
    $('#stkDeduct').addEventListener('click', () => {
      const c = costOf(p, costInputs(p));
      const q = c.missing.length
        ? `الخام مش كافي: ${c.missing.map((m) => m.name).join('، ')}. أخصم المتاح وأسجّل النقص؟`
        : 'أخصم خام المشروع من المخزون؟';
      if (!window.confirm(q)) return;
      const r = applyConsumption(p, costInputs(p));
      p.settings = p.settings || {};
      p.settings.stockDeductedAt = new Date().toISOString().slice(0, 10);
      state.dirty = true;
      commit();
      toast(`اتخصم ${r.deductedPanels} لوح و${r.deductedAcc} قطعة اكسسوار`);
      render();
    });
    $('#stkDoc').addEventListener('click', () => { closeModal(); printDoc('cost'); });
  };
  render();
}

function costPage() {
  const p = state.project;
  const cost = costOf(p, costInputs(p));
  const cur = curLabel((p.settings && p.settings.currency) || 'ج.م');
  const rows = cost.lines.map((l) => `<tr><td>${escapeHtml(l.group)}</td><td>${escapeHtml(l.name)}</td><td style="text-align:center">${l.qty}</td><td style="text-align:center">${money(l.unitPrice)}</td><td style="text-align:center">${money(l.total)}</td></tr>`).join('');
  const miss = cost.missing.length
    ? `<div style="margin-top:3mm;font-weight:700;border:0.4mm solid #1F3A5F;padding:2mm">تنبيه نقص خام: ${cost.missing.map((m) => `${escapeHtml(m.name)} (مطلوب ${m.need} · متاح ${m.have})`).join(' · ')}</div>`
    : '';
  return `<div style="width:210mm;min-height:297mm;background:#fff;padding:9mm;box-sizing:border-box;font:9pt system-ui,sans-serif;color:#1b1b1b">
    <div style="display:flex;justify-content:space-between;align-items:baseline;border-bottom:0.5mm solid #333;padding-bottom:2mm;margin-bottom:2.5mm">
      <div style="font-weight:700;font-size:14pt">${brandNameInline()}</div>
      <div style="font-size:9pt">${new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
    </div>
    <div style="font-weight:700;font-size:12pt;margin-bottom:1mm">ورقة تكلفة داخلية</div>
    <div style="font-size:8.5pt;color:#333;margin-bottom:3mm">داخلية — متطلعش للعميل · المشروع: ${escapeHtml(p.name || 'مشروع')} · العملة: ${cur}</div>
    <table style="width:100%;border-collapse:collapse;font-size:8.5pt"><thead><tr><th>البند</th><th>التفصيل</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5">مفيش بنود</td></tr>'}</tbody></table>
    <table style="width:60%;border-collapse:collapse;font-size:9pt;margin-top:4mm">
      <tbody>
        <tr><td>ألواح</td><td style="text-align:center">${money(cost.panelsTotal)}</td></tr>
        <tr><td>اكسسوار</td><td style="text-align:center">${money(cost.accTotal)}</td></tr>
        <tr><td>شريط حواف</td><td style="text-align:center">${money(cost.tapeTotal)}</td></tr>
        <tr><td>مصنعية</td><td style="text-align:center">${money(cost.labourTotal)}</td></tr>
        <tr style="font-weight:700"><td>التكلفة الفعلية</td><td style="text-align:center">${money(cost.total)}</td></tr>
        <tr><td>سعر البيع (المقايسة)</td><td style="text-align:center">${money(cost.sale)}</td></tr>
        <tr style="font-weight:700"><td>الهامش</td><td style="text-align:center">${money(cost.margin)} · ${cost.marginPct}%</td></tr>
      </tbody></table>
    ${miss}
    <div style="font-size:7.5pt;color:#555;margin-top:4mm">التكلفة محسوبة من رصيد المخزون وأسعاره الفعلية (شاشة المخزون والتكلفة) — مش من معامل تقديري. سعر البيع من المقايسة.</div>
  </div>`;
}

// ——— المستخدمون والأدوار محليًا ———
function applyRole() {
  const role = currentRole();
  document.body.dataset.role = role;
  const qTab = document.querySelector('.tab[data-tab="quote"]');
  if (qTab) qTab.style.display = can('prices') ? '' : 'none';
  if (qTab && !can('prices') && qTab.classList.contains('active')) {
    const roomTab = document.querySelector('.tab[data-tab="room"]');
    if (roomTab) roomTab.click();
  }
  const client = $('#btnClient');
  if (client) client.style.display = can('clientExport') ? '' : 'none';
  const settings = $('#btnSettings');
  if (settings) settings.style.display = can('settings') ? '' : 'none';
  const info = $('#btnInfo');
  if (info) info.style.display = can('design') ? '' : 'none';
  let chip = $('#btnRole');
  if (!chip) {
    chip = document.createElement('button');
    chip.id = 'btnRole';
    chip.className = 'btn ghost role-chip';
    chip.title = 'تبديل المستخدم';
    chip.addEventListener('click', (e) => { e.stopPropagation(); setTimeout(() => switchRoleModal(), 0); });
    const box = document.querySelector('.top-actions');
    if (box) box.prepend(chip);
  }
  chip.textContent = roleLabel(role);
  const quoteBody = $('#tab-quote');
  if (quoteBody && !can('prices') && !quoteBody.classList.contains('hidden')) {
    const roomTab = document.querySelector('.tab[data-tab="room"]');
    if (roomTab) roomTab.click();
  }
}

async function enterRole(key) {
  if (hasPin(key)) {
    const v = window.prompt(`اكتب PIN ${roleLabel(key)}`);
    if (v === null) return;
    if (!(await checkPin(key, v))) { toast('PIN غلط'); return; }
  }
  setRole(key);
  applyRole();
  closeModal();
  toast(`دخلت كـ${roleLabel(key)}`);
}

function switchRoleModal() {
  const cur = currentRole();
  const rows = ROLES.map((r) => `<tr>
    <td><b>${r.label}</b><span class="sub">${r.desc}</span></td>
    <td class="num">${r.key === cur ? 'الحالي' : ''}</td>
    <td class="num">${hasPin(r.key) ? 'PIN' : '—'}</td>
    <td class="num">${r.key === cur ? '' : `<button class="mini" data-role="${r.key}">دخول</button>`}</td></tr>`).join('');
  openModal(`
    <h3>المستخدم والدور</h3>
    <p class="hintline">الصلاحيات على الجهاز ده · الدور بيتحفظ وبيتطبق كل مرة تفتح البرنامج</p>
    <table class="qtable"><thead><tr><th>الدور</th><th></th><th>PIN</th><th></th></tr></thead><tbody>${rows}</tbody></table>
    ${can('settings') ? `<div class="grid2 ws-grid" style="margin-top:10px">
      <label class="field"><span>PIN للمدير (فاضي = يلغيه)</span><input type="password" id="pinAdmin" inputmode="numeric" placeholder="••••"></label>
      <label class="field"><span>PIN للمبيعات</span><input type="password" id="pinSales" inputmode="numeric" placeholder="••••"></label>
      <label class="field"><span>PIN للورشة</span><input type="password" id="pinWorkshop" inputmode="numeric" placeholder="••••"></label>
    </div>
    <div class="modal-actions" style="flex-wrap:wrap;gap:8px">
      <button class="btn primary" id="pinSave">حفظ الـPIN</button>
      <button class="btn ghost" id="roleClose">إغلاق</button>
    </div>` : `<div class="modal-actions"><button class="btn ghost" id="roleClose">إغلاق</button></div>`}`);
  $('#roleClose').addEventListener('click', closeModal);
  document.querySelectorAll('[data-role]').forEach((b) => b.addEventListener('click', () => enterRole(b.dataset.role)));
  const save = $('#pinSave');
  if (save) save.addEventListener('click', async () => {
    for (const [id, key] of [['pinAdmin', 'admin'], ['pinSales', 'sales'], ['pinWorkshop', 'workshop']]) {
      const el = $('#' + id);
      if (!el) continue;
      const v = el.value.trim();
      if (v) await setPin(key, v);
      else if (hasPin(key)) {
        if (window.confirm(`ألغي PIN ${roleLabel(key)}؟`)) await setPin(key, '');
      }
    }
    toast('الـPIN اتحفظ');
    switchRoleModal();
  });
}
// تفويض عام لأزرار الهيدر: يشتغل حتى لو اتغيّر الـDOM أو اتعاد بناؤه
document.addEventListener('click', (e) => {
  const hit = (sel) => e.target && e.target.closest ? e.target.closest(sel) : null;
  if (hit('#btnRole')) { e.preventDefault(); e.stopPropagation(); setTimeout(() => switchRoleModal(), 0); return; }
  if (hit('#btnMore') && !hit('.modal')) { e.preventDefault(); e.stopPropagation(); moreMenu(); return; }
  if (hit('#btnDocs') && !hit('.modal')) { e.preventDefault(); e.stopPropagation(); documentsModal(); return; }
  if (hit('.modal')) return;
  const map = {
    btnUndo: () => undo(),
    btnInfo: () => infoModal(),
    btnNew: () => newProjectModal(),
    btnOpen: () => openProjectsModal(),
    btnSave: () => saveCurrent(true),
    btnHelp: () => helpModal(),
    btnSettings: () => { if (!can('settings')) { toast('الإعدادات للمدير بس'); return; } settingsModal(); },
    btnClient: () => { if (!can('clientExport')) { toast('الدور الحالي مش مسموح له بالتصدير للعميل'); return; } closeModal(); clientExport(); },
  };
  for (const id of Object.keys(map)) {
    if (hit('#' + id)) { e.preventDefault(); e.stopPropagation(); map[id](); return; }
  }
}, true);

window.__roles = { applyRole, switchRoleModal, currentRole, can, ROLES, enterRole, moreMenu, documentsModal, printDoc, isDirty: () => !!state.dirty };
