import { TYPES, TYPE_ORDER, DEFAULT_PRICES, LINEARS, DECOR } from './catalog.js';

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
  // قطع خطية: الرخامة + البلاك + الإفريز + الكورنيش (أمتار محسوبة من الوحدات)
  const linearRows = [];
  const enabledLinears = project.linears || { top: true, plinth: true, pelmet: false, cornice: false };
  const topLen = baseCm;
  const wallCm = project.units.filter(u => u.type === 'wall').reduce((s, u) => s + (Number(u.width) || 0), 0);
  const tallCm = project.units.filter(u => u.type === 'tall').reduce((s, u) => s + (Number(u.width) || 0), 0);
  for (const key of Object.keys(LINEARS)) {
    if (!enabledLinears[key]) continue;
    const len = key === 'top' ? topLen : (key === 'plinth' ? baseCm : wallCm);
    const meters = len / 100;
    const price = Number(prices[key]) || 0;
    linearRows.push({
      key, label: LINEARS[key].label, cm: len, meters, price,
      total: Math.round(meters * price), count: 1,
    });
  }
  // ديكور وأجهزة (اختياري)
  const decorRows = (project.decor || []).map(d => {
    const def = DECOR[d.type] || {};
    const price = Number(d.price) || 0;
    return { key: d.id, label: def.label || d.type, count: Number(d.qty) || 1, price, total: (Number(d.qty) || 1) * price };
  });
  // أصناف تسعير فقط
  const extraRows = (project.extras || []).map(e => ({
    key: e.id, label: e.name || 'بند', count: Number(e.qty) || 1, price: Number(e.price) || 0, total: (Number(e.qty) || 1) * (Number(e.price) || 0),
  }));
  const total = rows.reduce((s, r) => s + r.total, 0)
    + linearRows.reduce((s, r) => s + r.total, 0)
    + decorRows.reduce((s, r) => s + r.total, 0)
    + extraRows.reduce((s, r) => s + r.total, 0);
  return {
    rows, linearRows, decorRows, extraRows,
    top: { meters: topMeters, price: topPrice, total: topTotal },
    includeTop: enabledLinears.top,
    currency: prices.currency || 'ج.م',
    total,
    unitCount: project.units.length,
    tallCm,
    totalMeters: rows.reduce((s, r) => s + r.meters, 0) + linearRows.reduce((s, r) => s + r.meters, 0),
  };
}
