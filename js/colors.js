// الألوان والتشطيبات — مصدر واحد لكل الأجزاء.
// الترتيب: تجاوز الجزء الواحد (unit.partColors) ← تجاوز الوحدة (unit.colors) ← افتراضي المشروع (project.parts) ← افتراضي البرنامج.
export const PARTS = {
  door:      { label: 'باب (ضلفة)',        def: '#f3ece0' },
  drawer:    { label: 'وش درج',            def: '#f3ece0' },
  body:      { label: 'جسم الوحدة',        def: '#d9b48f' },
  shelf:     { label: 'رف',                def: '#efe7da' },
  back:      { label: 'ظهر',               def: '#cbb79a' },
  top:       { label: 'سطح عمل (رخامة)',   def: '#40372e' },
  plinth:    { label: 'قايمة (بلاك)',      def: '#3b3733' },
  filler:    { label: 'فيلر',              def: '#d9b48f' },
  handle:    { label: 'مقبض',              def: '#c9ccd1' },
  cornice:   { label: 'كورنيش',            def: '#cbb79a' },
  appliance: { label: 'وش جهاز',           def: '#dfe3e8' },
};

export const PART_ORDER = ['door', 'drawer', 'body', 'shelf', 'back', 'top', 'plinth', 'filler', 'handle', 'cornice', 'appliance'];

// ملامس الورشة الشائعة: خشب بأسماء + ألوان سادة
export const PALETTE = [
  { name: 'بلوط طبيعي', hex: '#d9b48f' },
  { name: 'زان أبيض', hex: '#f3ece0' },
  { name: 'زان فاتح', hex: '#e8d8c1' },
  { name: 'جوز', hex: '#8a6242' },
  { name: 'ونج', hex: '#6d4326' },
  { name: 'رمادي بيج', hex: '#cfc6bb' },
  { name: 'أبيض مطفي', hex: '#f7f5f2' },
  { name: 'كريمي', hex: '#efe3cf' },
  { name: 'أخضر زيتي', hex: '#7d8a6a' },
  { name: 'أزرق كحلي', hex: '#3a4a63' },
  { name: 'رمادي غامق', hex: '#5a5f66' },
  { name: 'أسود مطفي', hex: '#2b2b2b' },
  { name: 'كوارتز فاتح', hex: '#e6e2da' },
  { name: 'جرانيت غامق', hex: '#40372e' },
  { name: 'ستانلس', hex: '#c9ccd1' },
  { name: 'نحاسي', hex: '#b98a5f' },
];

export const DEFAULT_PARTS = Object.fromEntries(PART_ORDER.map((k) => [k, PARTS[k].def]));

export function partLabel(k) { return (PARTS[k] && PARTS[k].label) || k; }
// أسماء الألوان الافتراضية للأجزاء — عشان المستندات متطبعش كود لون خام
const DEFAULT_NAMES = {
  '#f3ece0': 'زان أبيض',
  '#d9b48f': 'بلوط طبيعي',
  '#efe7da': 'زان فاتح',
  '#cbb79a': 'بلوط غامق',
  '#40372e': 'جرانيت غامق',
  '#3b3733': 'أسود مطفي',
  '#c9ccd1': 'ستانلس',
  '#dfe3e8': 'ستانلس فاتح',
};

export function colorName(hex) {
  const h = String(hex || '').toLowerCase();
  const f = PALETTE.find((x) => x.hex.toLowerCase() === h);
  if (f) return f.name;
  return DEFAULT_NAMES[h] || '';
}
export function isHex(v) { return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(v || '').trim()); }

/** هل اللون موروث (مش متحدد على الوحدة/الجزء)؟ */
export function isInherited(project, unit, part, panelKey) {
  if (unit && panelKey && unit.partColors && unit.partColors[panelKey]) return false;
  if (unit && unit.colors && unit.colors[part]) return false;
  if (part === 'door' && unit && unit.color) return false;   // التوافق القديم: لون الوحدة الواحد
  return true;
}

/** اللون النهائي لجزء في وحدة */
export function resolveColor(project, unit, part, panelKey) {
  const p = project || {};
  if (unit && panelKey && unit.partColors && isHex(unit.partColors[panelKey])) return unit.partColors[panelKey];
  if (unit && unit.colors && isHex(unit.colors[part])) return unit.colors[part];
  if (part === 'door' && unit && isHex(unit.color)) return unit.color;   // مشاريع قديمة: لون الوحدة = لون الباب
  if (p.parts && isHex(p.parts[part])) return p.parts[part];
  return (PARTS[part] && PARTS[part].def) || '#cccccc';
}

/** لون لوح في قائمة القطع: لكل لوح مفتاحه، وبيرجع للجزء المناسب */
const PANEL_PART = (key) => {
  if (!key) return 'body';
  if (key === 'filler') return 'filler';
  if (key.startsWith('door')) return 'door';
  if (key.startsWith('front') || key.startsWith('dbox')) return 'drawer';
  if (key === 'shelf') return 'shelf';
  if (key === 'back') return 'back';
  return 'body';
};
export function panelColor(project, unit, panel) {
  const key = panel && panel.key;
  return resolveColor(project, unit, PANEL_PART(key), key);
}
export function panelColorLabel(project, unit, panel) {
  const hex = panelColor(project, unit, panel);
  const nm = colorName(hex);
  return nm ? `${nm} ${hex}` : hex;
}
