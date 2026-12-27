import { TYPES, TYPE_ORDER, DEFAULT_PRICES } from './catalog.js';

// جدول كميات وأسعار من الوحدات المستخدمة
export function computeQuote(project) {
  const prices = Object.assign({}, DEFAULT_PRICES, project.prices || {});
  const rows = TYPE_ORDER.map(t => {
    const units = project.units.filter(u => u.type === t);
    const cm = units.reduce((s, u) => s + (Number(u.width) || 0), 0);
    const meters = cm / 100;
    const price = Number(prices[t]) || 0;
    return {
      type: t, label: TYPES[t].label, count: units.length,
      cm, meters, price, total: Math.round(meters * price),
    };
  });
  const baseCm = project.units.filter(u => u.type === 'base').reduce((s, u) => s + (Number(u.width) || 0), 0);
  const topMeters = baseCm / 100;
  const topPrice = Number(prices.top) || 0;
  const topTotal = Math.round(topMeters * topPrice);
  const total = rows.reduce((s, r) => s + r.total, 0) + (project.includeTop === false ? 0 : topTotal);
  return {
    rows, top: { meters: topMeters, price: topPrice, total: topTotal },
    includeTop: project.includeTop !== false,
    currency: prices.currency || 'ج.م',
    total,
    unitCount: project.units.length,
    totalMeters: rows.reduce((s, r) => s + r.meters, 0),
  };
}
