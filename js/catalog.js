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

export const DEFAULT_PRICES = {
  base: 3200,   // سعر المتر الطولي للوحدة الأرضية
  wall: 2400,   // سعر المتر الطولي للوحدة العلوية
  tall: 3800,   // سعر المتر الطولي للوحدة الطويلة
  top: 950,     // سعر المتر الطولي لسطح العمل (الرخامة)
  currency: 'ج.م',
};

export const TOP_HEIGHT = 4;      // سماكة سطح العمل
export const WALL_UNIT_ALT = 145; // ارتفاع تركيب الوحدة العلوية من الأرض

export function typeLabel(t) {
  return (TYPES[t] && TYPES[t].label) || t;
}
