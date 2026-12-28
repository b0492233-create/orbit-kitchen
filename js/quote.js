import { TYPES, TYPE_ORDER, CORNER_ORDER, DEFAULT_PRICES, LINEARS, DECOR, EDGE_PROFILES } from './catalog.js';

// جدول كميات وأسعار من الوحدات المستخدمة
export function computeQuote(project) {
  const LANG = (project.settings && project.settings.lang) === 'en' ? 'en' : 'ar';
  const prices = Object.assign({}, DEFAULT_PRICES, project.prices || {});
  // موردون ومعاملات: قيمة النقطة + معامل الشراء + معامل البيع
  const sups = (project.settings && project.settings.suppliers) || [];
  const useCoef = !!(project.settings && project.settings.useSupplierCoef);
  const supByName = (name) => (name ? sups.find(x => x.name === name) : null);
  const unitSupplier = (u) => {
    if (u.supplier) return u.supplier;
    const ci = (project.catalog || []).find(c => c.type === u.type
      && Math.abs((Number(c.w) || 0) - (Number(u.width) || 0)) < 0.6
      && Math.abs((Number(c.d) || 0) - (Number(u.depth) || 0)) < 0.6);
    return (ci && ci.supplier) || '';
  };
  const rows = TYPE_ORDER.map(t => {
    const units = project.units.filter(u => u.type === t && !(Number(u.price) > 0));
    const cm = units.reduce((s, u) => s + (Number(u.width) || 0), 0);
    const meters = cm / 100;
    const price = Number(prices[t]) || 0;
    return {
      type: t, label: TYPES[t].label, count: units.length,
      cm, meters, price, total: Math.round(meters * price),
    };
  });
  // وحدات الركنة — بنود لوحدها في المقايسة
  for (const t of CORNER_ORDER) {
    const units = project.units.filter(u => u.type === t && !(Number(u.price) > 0));
    if (!units.length) continue;
    const cm = units.reduce((s, u) => s + (Number(u.width) || 0), 0);
    const meters = cm / 100;
    const price = Number(prices[t]) || 0;
    rows.push({ type: t, label: TYPES[t].label, count: units.length, cm, meters, price, total: Math.round(meters * price) });
  }
  // وحدات بسعر خاص لكل وحدة
  const specialRows = project.units.filter(u => Number(u.price) > 0).map(u => {
    const sp = supByName(unitSupplier(u));
    const coef = useCoef && sp ? (Number(sp.sale) || 1) : 1;
    const price = Math.round(Number(u.price) * coef);
    return {
      key: u.id, label: LANG === 'en' ? `${TYPES[u.type].label} (special price)` : `${TYPES[u.type].label} بسعر خاص`,
      sub: `${Math.round(u.width)}×${Math.round(u.depth)} سم`,
      count: 1, price, total: price,
      supplier: (sp && sp.name) || unitSupplier(u), coef,
    };
  });
  const baseCm = project.units.filter(u => u.type === 'base' || u.type === 'drawers' || u.type === 'cornerBase' || u.type === 'corner45' || u.type === 'cornerCarousel').reduce((s, u) => s + (Number(u.width) || 0), 0);
  const topMeters = baseCm / 100;
  const topPrice = Number(prices.top) || 0;
  const topTotal = Math.round(topMeters * topPrice);
  // قطع خطية: الرخامة + البلاك + الإفريز + الكورنيش (أمتار محسوبة من الوحدات)
  const linearRows = [];
  const enabledLinears = project.linears || { top: true, plinth: true, pelmet: false, cornice: false, edge: false };
  const topLen = baseCm;
  const wallCm = project.units.filter(u => u.type === 'wall' || u.type === 'cornerWall' || u.type === 'cornerWall45').reduce((s, u) => s + (Number(u.width) || 0), 0);
  const tallCm = project.units.filter(u => u.type === 'tall').reduce((s, u) => s + (Number(u.width) || 0), 0);
  for (const key of Object.keys(LINEARS)) {
    if (!enabledLinears[key]) continue;
    const len = (key === 'top' || key === 'edge') ? topLen : (key === 'plinth' ? baseCm : wallCm);
    const meters = len / 100;
    const price = Number(prices[key]) || 0;
    linearRows.push({
      key, label: LINEARS[key].label, cm: len, meters, price,
      total: Math.round(meters * price), count: 1,
    });
  }
  // تشكيل حواف سطح العمل (نصف قطر / تجليخ) — بيضاف على متر الحواف
  const prof = EDGE_PROFILES[(project.settings && project.settings.edgeProfile) || 'straight'] || EDGE_PROFILES.straight;
  if (prof.add > 0) {
    const meters = topLen / 100;
    const price = Number(prices[prof.addKey]) || prof.add;
    linearRows.push({
      key: 'edgeProfile', label: (LANG === 'en' ? 'Edge profile — ' : 'تشكيل الحواف — ') + (LANG === 'en' ? prof.labelEn : prof.label),
      cm: topLen, meters, price, total: Math.round(meters * price), count: 1,
    });
  }
  // ديكور وأجهزة (اختياري)
  // بند واحد لكل نوع جهاز/قطعة، بالعدد
  const decorMap = new Map();
  for (const d of (project.decor || [])) {
    const def = DECOR[d.type] || {};
    const e = decorMap.get(d.type) || { key: 't:' + d.type, label: def.label || d.type, count: 0, price: Number(def.price) || 0 };
    e.count += Number(d.qty) || 1;
    if (Number(d.price) > 0) e.price = Number(d.price);
    decorMap.set(d.type, e);
  }
  const decorRows = [...decorMap.values()].map(r => {
    const price = r.price > 0 ? r.price : 0;
    return { ...r, price, total: r.count * price };
  });
  // ——— أرجل وفيلر كبنود منفصلة ———
  const fittingRows = [];
  const floorUnits = project.units.filter(u => !['wall', 'cornerWall', 'cornerWall45'].includes(u.type));
  const legUnits = project.units.filter(u => u.legs === true);
  const legCount = legUnits.length ? legUnits.length * 4 : floorUnits.length * 4;
  const legPrice = Number(prices.legs) || 0;
  if (legCount && legPrice > 0) {
    fittingRows.push({ key: 'legs', label: 'أرجل', sub: `${legCount} قطعة`, count: legCount, price: legPrice, total: legCount * legPrice });
  }
  let fillerCm = 0;
  let fillerCount = 0;
  for (const w of (project.room.walls || [])) {
    const us = project.units.filter(u => u.wallId === w.id).sort((a, b) => (a.offset || 0) - (b.offset || 0));
    if (!us.length) continue;
    const left = Number(us[0].offset) || 0;
    const last = us[us.length - 1];
    const right = (Number(w.len) || 0) - ((Number(last.offset) || 0) + (Number(last.width) || 0));
    for (const g of [left, right]) if (g >= 2 && g <= 12) { fillerCm += g; fillerCount += 1; }
  }
  const fillerPrice = Number(prices.filler) || 0;
  if (fillerCount && fillerPrice > 0) {
    fittingRows.push({ key: 'filler', label: 'فيلر', sub: `${fillerCount} قطعة · ${Math.round(fillerCm)} سم`, count: fillerCount, price: fillerPrice, total: Math.round((fillerCm / 100) * fillerPrice) });
  }

  // أصناف تسعير فقط
  const extraRows = (project.extras || []).map(e => ({
    key: e.id, label: e.name || (LANG === 'en' ? 'Item' : 'بند'), count: Number(e.qty) || 1, price: Number(e.price) || 0, total: (Number(e.qty) || 1) * (Number(e.price) || 0),
  }));
  // تكلفة الشراء من معاملات الموردين (تُستخدم في هامش الربح والإحصائيات)
  let cost = 0;
  if (useCoef) {
    for (const u of project.units) {
      const sp = supByName(unitSupplier(u));
      if (!sp) continue;
      const base = Number(u.price) > 0
        ? Number(u.price)
        : (Number(prices[u.type]) || 0) * (Number(u.width) || 0) / 100;
      cost += base * (Number(sp.purchase) || 1);
    }
  }
  const total = rows.reduce((s, r) => s + r.total, 0) + specialRows.reduce((s, r) => s + r.total, 0)
    + linearRows.reduce((s, r) => s + r.total, 0)
    + decorRows.reduce((s, r) => s + r.total, 0)
    + fittingRows.reduce((s, r) => s + r.total, 0)
    + extraRows.reduce((s, r) => s + r.total, 0);
  return {
    rows, specialRows, linearRows, decorRows, fittingRows, extraRows,
    top: { meters: topMeters, price: topPrice, total: topTotal },
    includeTop: enabledLinears.top,
    currency: prices.currency || 'ج.م',
    total,
    suppliers: sups,
    useCoef,
    cost: Math.round(cost),
    margin: Math.round(total - cost),
    unitCount: project.units.length,
    tallCm,
    totalMeters: rows.reduce((s, r) => s + r.meters, 0) + linearRows.reduce((s, r) => s + r.meters, 0),
  };
}
