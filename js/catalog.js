// كتالوج الوحدات القياسية + الأسعار الافتراضية (كلها من عندنا).
export const TYPES = {
  base: {
    key: 'base', label: 'أرضي', depth: 60, height: 85,
    widths: [40, 45, 50, 60, 80, 90, 100, 120],
    color: '#d9b48f', edge: '#b98a5f',
  },
  drawers: {
    key: 'drawers', label: 'وحدة أدراج', depth: 60, height: 85,
    widths: [40, 45, 50, 60, 80, 90],
    color: '#d9b48f', edge: '#b98a5f', drawers: 3,
  },
  wall: {
    key: 'wall', label: 'علوي', depth: 35, height: 70,
    widths: [40, 45, 50, 60, 80, 90, 100, 120],
    color: '#e8d8c1', edge: '#c6a884',
  },
  tall: {
    key: 'tall', label: 'طويل', depth: 60, height: 210,
    widths: [40, 45, 50, 60, 80, 90],
    color: '#c9a074', edge: '#a87d50',
  },
  cornerBase: {
    key: 'cornerBase', label: 'ركنة أرضية', depth: 60, height: 85,
    widths: [90], color: '#d2ad86', edge: '#b98a5f', corner: true, like: 'base',
  },
  cornerWall: {
    key: 'cornerWall', label: 'ركنة علوية', depth: 35, height: 70,
    widths: [90], color: '#e3d2ba', edge: '#c6a884', corner: true, like: 'wall',
  },
  corner45: {
    key: 'corner45', label: 'ركنة 45° أرضية', depth: 60, height: 85,
    widths: [90], color: '#d9b48f', edge: '#b98a5f', corner: true, diag: true, like: 'base',
  },
  cornerWall45: {
    key: 'cornerWall45', label: 'ركنة 45° علوية', depth: 35, height: 70,
    widths: [90], color: '#e8d8c1', edge: '#c6a884', corner: true, diag: true, like: 'wall',
  },
  cornerCarousel: {
    key: 'cornerCarousel', label: 'ركنة كاروسيل', depth: 60, height: 85,
    widths: [90], color: '#c9a074', edge: '#a87d50', corner: true, like: 'base',
  },
  filler: {
    key: 'filler', label: 'فيلر (ملء)', depth: 60, height: 85,
    widths: [2, 3, 4, 5, 8, 10, 12],
    color: '#d9b48f', edge: '#b98a5f', thin: true,
  },
  cornerPlinth: {
    key: 'cornerPlinth', label: 'قاعدة ركنة', depth: 60, height: 12,
    widths: [90], color: '#8a7358', edge: '#6f5c46', corner: true, like: 'base',
  },
};

export const TYPE_ORDER = ['base', 'drawers', 'wall', 'tall', 'filler'];
export const CORNER_ORDER = ['cornerBase', 'cornerWall', 'corner45', 'cornerWall45', 'cornerCarousel', 'cornerPlinth'];

export const LINEARS = {
  top:    { key: 'top',    label: 'سطح عمل (رخامة)', priceKey: 'top',    color: '#40372e' },
  plinth: { key: 'plinth', label: 'بلاك (قاعدة)',    priceKey: 'plinth', color: '#8a7358' },
  pelmet: { key: 'pelmet', label: 'إفريز علوي',      priceKey: 'pelmet', color: '#cbb79a' },
  cornice:{ key: 'cornice',label: 'كورنيش',          priceKey: 'cornice',color: '#c2ad8f' },
  edge:   { key: 'edge',   label: 'حواف',            priceKey: 'edge',   color: '#6b6257' },
};

export const DECOR = {
  // ——— أجهزة (بتتحسب في المقايسة كبند لوحده، وبتحتاج مأخذ كهرباء) ———
  fridge:    { key:'fridge',    label:'تلاجة',        grp:'app', w:70, d:65, h:180, y:0,   power:true,  color:'#dfe3e8', price:14000 },
  freezer:   { key:'freezer',   label:'فريزر',        grp:'app', w:60, d:60, h:85,  y:0,   power:true,  color:'#e6eaef', price:11000 },
  ovenBuilt: { key:'ovenBuilt', label:'فرن بلت إن',   grp:'app', w:60, d:55, h:60,  y:0,   power:true,  color:'#33363c', price:9500 },
  ovenFree:  { key:'ovenFree',  label:'فرن قائم',     grp:'app', w:60, d:60, h:85,  y:0,   power:true,  color:'#c9ced6', price:8000 },
  microwave: { key:'microwave', label:'ميكروويف',     grp:'app', w:50, d:35, h:30,  y:145, power:true,  color:'#3b3f46', price:3500 },
  dishwasher:{ key:'dishwasher',label:'غسالة أطباق',  grp:'app', w:60, d:60, h:82,  y:0,   power:true,  color:'#d8dde3', price:12000 },
  washer:    { key:'washer',    label:'غسالة',        grp:'app', w:60, d:60, h:85,  y:0,   power:true,  color:'#e2e6ea', price:10000 },
  heater:    { key:'heater',    label:'سخان',         grp:'app', w:30, d:25, h:45,  y:150, power:true,  color:'#eef0f2', price:4000 },
  hood:      { key:'hood',      label:'شفاط',         grp:'app', w:60, d:45, h:15,  y:150, power:true,  color:'#b9c0c9', price:1900 },
  // ——— تجهيزات وديكور ———
  sink:      { key:'sink',      label:'حوض',          grp:'decor', w:80, d:50, h:8,  y:null, color:'#c9ced6', price:1400 },
  hob:       { key:'hob',       label:'بوتاجاز',      grp:'decor', w:60, d:50, h:6,  y:null, color:'#3b3f46', price:2600 },
  table:     { key:'table',     label:'طربيزة',       grp:'decor', w:120,d:80, h:75, y:0,   color:'#a9784f', price:2200 },
  chair:     { key:'chair',     label:'كرسي',         grp:'decor', w:45, d:45, h:45, y:0,   color:'#8f6b47', price:450 },
  radiator:  { key:'radiator',  label:'مشعاع',        grp:'decor', w:80, d:12, h:60, y:0,   color:'#e9e7e2', price:1800 },
};

// القطع المخصصة اللي المستخدم بيضيفها — بتتسجّل في نفس كتالوج الديكور عشان ترسم وتتحسب زي الأجهزة
export const CUSTOM_PREFIX = 'cd_';
export function registerCustomDecor(list) {
  for (const c of (list || [])) {
    if (!c || !c.id) continue;
    DECOR[c.id] = { key: c.id, label: c.label || 'قطعة', grp: c.grp || 'decor', w: Number(c.w) || 60, d: Number(c.d) || 60, h: Number(c.h) || 85, y: c.grp === 'app' ? 0 : 0, power: !!c.power, color: c.color || '#cfd4da', price: Number(c.price) || 0, custom: true };
  }
}

// أبعاد القطعة بعد أي تعديل يدوي على نسخة معيّنة
export function decorDef(d) {
  const def = DECOR[d && d.type];
  if (!def) return def;
  return { ...def, w: Number(d.w) || def.w, d: Number(d.d) || def.d, h: Number(d.h) || def.h };
}

// ——— حساب المساحة الفاضية على الحيطة ———
export function isFloorItem(def) { return !!def && Number(def.y) === 0; }

// المسافات المشغولة على حيطة: الوحدات + الأجهزة التانية
export function occupiedSpans(project, wallId, { excludeId = null, withUnits = true } = {}) {
  const spans = [];
  if (withUnits) {
    for (const u of project.units || []) {
      if (u.wallId !== wallId) continue;
      spans.push([Number(u.offset) || 0, (Number(u.offset) || 0) + (Number(u.width) || 0)]);
    }
  }
  for (const d of project.decor || []) {
    if (d.wallId !== wallId || d.id === excludeId) continue;
    const def = decorDef(d);
    if (!def) continue;
    const a = Number(d.offset) || 0;
    spans.push([a, a + def.w]);
  }
  return spans.sort((x, y) => x[0] - y[0]);
}

// بدايات المساحات الفاضية اللي تكفي العرض المطلوب
export function freeSlots(project, wallLen, wallId, width, opts = {}) {
  const spans = occupiedSpans(project, wallId, opts);
  const out = [];
  let cursor = 0;
  for (const [a, b] of spans) {
    if (a - cursor >= width) out.push(cursor);
    cursor = Math.max(cursor, b);
  }
  if (wallLen - cursor >= width) out.push(cursor);
  return out;
}

export function decorOverlaps(project, wallId, offset, width, opts = {}) {
  for (const [a, b] of occupiedSpans(project, wallId, opts)) {
    if (offset < b - 0.01 && offset + width > a + 0.01) return true;
  }
  return false;
}

// مآخذ الكهرباء المطلوبة للأجهزة — محسوبة من الأجهزة نفسها، مش رموز مخزّنة
export function powerSockets(project) {
  const out = [];
  for (const d of (project.decor || [])) {
    const def = DECOR[d.type];
    if (!def || !def.power || !d.wallId) continue;
    out.push({ wallId: d.wallId, offset: (Number(d.offset) || 0) + def.w / 2, label: def.label });
  }
  return out;
}

export const DEFAULT_PRICES = {
  legs: 30,        // سعر الرجل (قطعة)
  filler: 600,     // سعر الفيلر (متر طولي)
  base: 3200,   // سعر المتر الطولي للوحدة الأرضية
  drawers: 3600, // سعر المتر الطولي لوحدة الأدراج (بمقابضها)
  wall: 2400,   // سعر المتر الطولي للوحدة العلوية
  tall: 3800,   // سعر المتر الطولي للوحدة الطويلة
  top: 950,     // سعر المتر الطولي لسطح العمل (الرخامة)
  plinth: 180,  // سعر المتر الطولي للبلاك
  pelmet: 220,  // سعر المتر الطولي للإفريز
  cornice: 260, // سعر المتر الطولي للكورنيش
  edge: 140,    // سعر المتر الطولي للحواف
  edgeRadius: 90,  // إضافة للمتر لتشكيل نصف قطر
  edgePolish: 45,  // إضافة للمتر للتجليخ
  cornerBase: 4200,   // ركنة أرضية 90×90 (سعر المتر الطولي)
  cornerWall: 3200,   // ركنة علوية
  corner45: 4600,     // ركنة 45°
  cornerWall45: 3400, // ركنة 45° علوية
  cornerCarousel: 5200, // ركنة كاروسيل
  cornerPlinth: 450,  // قاعدة ركنة
  currency: 'ج.م',
};

// تشكيل حواف سطح العمل
export const EDGE_PROFILES = {
  straight: { key: 'straight', label: 'مستقيمة',      labelEn: 'Straight',       addKey: null,        add: 0 },
  radius:   { key: 'radius',   label: 'نصف قطر (R3)', labelEn: 'Radius (R3)',    addKey: 'edgeRadius', add: 90 },
  polish:   { key: 'polish',   label: 'تجليخ ولامع',  labelEn: 'Polished',       addKey: 'edgePolish', add: 45 },
};

export const TOP_HEIGHT = 4;      // سماكة سطح العمل
export const WALL_UNIT_ALT = 145; // ارتفاع تركيب الوحدة العلوية من الأرض

const EN_LABELS = {
  base: 'Base', drawers: 'Drawer unit', wall: 'Wall unit', tall: 'Tall unit',
  top: 'Worktop (counter)', plinth: 'Plinth', pelmet: 'Pelmet', cornice: 'Cornice', edge: 'Edges',
  sink: 'Sink', hob: 'Hob', hood: 'Extractor hood', fridge: 'Fridge', table: 'Table', chair: 'Chair', radiator: 'Radiator',
};
let CAT_LANG = 'ar';
export function setCatalogLang(lang) {
  CAT_LANG = lang === 'en' ? 'en' : 'ar';
  for (const group of [TYPES, LINEARS, DECOR]) {
    for (const k of Object.keys(group)) {
      const it = group[k];
      if (!it.labelAr) it.labelAr = it.label;
      it.label = CAT_LANG === 'en' ? (EN_LABELS[k] || it.labelAr) : it.labelAr;
    }
  }
}

export function typeLabel(t) {
  return (TYPES[t] && TYPES[t].label) || t;
}
