// كتالوج الوحدات القياسية + الأسعار الافتراضية (كلها من عندنا).
export const TYPES = {
  base: {
    key: 'base', label: 'أرضي', depth: 60, height: 85,
    widths: [40, 45, 50, 60, 80, 90, 100, 120],
    color: '#d9b48f', edge: '#b98a5f',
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
};

export const TYPE_ORDER = ['base', 'wall', 'tall'];

export const LINEARS = {
  top:    { key: 'top',    label: 'سطح عمل (رخامة)', priceKey: 'top',    color: '#40372e' },
  plinth: { key: 'plinth', label: 'بلاك (قاعدة)',    priceKey: 'plinth', color: '#8a7358' },
  pelmet: { key: 'pelmet', label: 'إفريز علوي',      priceKey: 'pelmet', color: '#cbb79a' },
  cornice:{ key: 'cornice',label: 'كورنيش',          priceKey: 'cornice',color: '#c2ad8f' },
  edge:   { key: 'edge',   label: 'حواف',            priceKey: 'edge',   color: '#6b6257' },
};

export const DECOR = {
  sink:    { key: 'sink',    label: 'حوض',        w: 80, d: 50, h: 8,  color: '#c9ced6', price: 1400 },
  hob:     { key: 'hob',     label: 'بوتاجاز',    w: 60, d: 50, h: 6,  color: '#3b3f46', price: 2600 },
  hood:    { key: 'hood',    label: 'شفاط',       w: 60, d: 45, h: 15, color: '#b9c0c9', price: 1900 },
  fridge:  { key: 'fridge',  label: 'تلاجة',      w: 70, d: 65, h: 180,color: '#dfe3e8', price: 14000 },
  table:   { key: 'table',   label: 'طربيزة',     w: 120,d: 80, h: 75, color: '#a9784f', price: 2200 },
  chair:   { key: 'chair',   label: 'كرسي',       w: 45, d: 45, h: 45, color: '#8f6b47', price: 450 },
  radiator:{ key: 'radiator',label: 'مشعاع',      w: 80, d: 12, h: 60, color: '#e9e7e2', price: 1800 },
};

export const DEFAULT_PRICES = {
  base: 3200,   // سعر المتر الطولي للوحدة الأرضية
  wall: 2400,   // سعر المتر الطولي للوحدة العلوية
  tall: 3800,   // سعر المتر الطولي للوحدة الطويلة
  top: 950,     // سعر المتر الطولي لسطح العمل (الرخامة)
  plinth: 180,  // سعر المتر الطولي للبلاك
  pelmet: 220,  // سعر المتر الطولي للإفريز
  cornice: 260, // سعر المتر الطولي للكورنيش
  edge: 140,    // سعر المتر الطولي للحواف
  edgeRadius: 90,  // إضافة للمتر لتشكيل نصف قطر
  edgePolish: 45,  // إضافة للمتر للتجليخ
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
  base: 'Base', wall: 'Wall unit', tall: 'Tall unit',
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
