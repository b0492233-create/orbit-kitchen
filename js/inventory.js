// مخزون الخامات والاكسسوار + التكلفة الفعلية للمشروع
// كل الأرقام في مكان واحد: رصيد ألواح وأسعارها، رصيد اكسسوار وأسعاره، مصنعية، وسجل مشتريات وخصم.
const KEY = 'orbitKitchen.stock.v1';

export const ACC = [
  { key: 'hinge', label: 'مفصلة' },
  { key: 'slide', label: 'مسار (زوج)' },
  { key: 'handle', label: 'مقبض' },
  { key: 'shelfPin', label: 'حامل رف' },
  { key: 'leg', label: 'رجل' },
  { key: 'confirmat', label: 'كونفرماتيك' },
  { key: 'tape', label: 'شريط حواف (متر)' },
];

export const accLabel = (k) => (ACC.find((a) => a.key === k) || {}).label || k;

const empty = () => ({ panels: [], acc: [], labour: { perPanel: 0, perUnit: 0 }, log: [] });

function clean(s) {
  const o = Object.assign(empty(), s || {});
  o.panels = (o.panels || []).map((r) => ({
    id: r.id || 'p' + Math.random().toString(36).slice(2, 8),
    mat: r.mat || 'MDF',
    thk: Number(r.thk) || 18,
    size: r.size || '2440x1220',
    qty: Math.max(0, Number(r.qty) || 0),
    price: Math.max(0, Number(r.price) || 0),
  }));
  o.acc = (o.acc || []).map((r) => ({
    id: r.id || 'a' + Math.random().toString(36).slice(2, 8),
    kind: r.kind || 'hinge',
    qty: Math.max(0, Number(r.qty) || 0),
    price: Math.max(0, Number(r.price) || 0),
  }));
  o.labour = { perPanel: Number((o.labour || {}).perPanel) || 0, perUnit: Number((o.labour || {}).perUnit) || 0 };
  o.log = Array.isArray(o.log) ? o.log : [];
  return o;
}

export function readStock() {
  try {
    const raw = localStorage.getItem(KEY);
    return clean(raw ? JSON.parse(raw) : null);
  } catch (e) { return empty(); }
}

export function saveStock(s) {
  try { localStorage.setItem(KEY, JSON.stringify(clean(s))); } catch (e) { /* المخزن ممتلئ */ }
  return readStock();
}

const round2 = (v) => Math.round(v * 100) / 100;

/** إضافة رصيد/شراء لوح — لو نفس المادة والسماكة والمقاس، بيزوّد العدد ويحدّث السعر */
export function addPanel(row) {
  const s = readStock();
  const mat = (row.mat || 'MDF').trim();
  const thk = Number(row.thk) || 18;
  const size = row.size || '2440x1220';
  const qty = Math.max(0, Number(row.qty) || 0);
  const price = Math.max(0, Number(row.price) || 0);
  const hit = s.panels.find((r) => r.mat === mat && Number(r.thk) === thk && r.size === size);
  if (hit) {
    hit.qty += qty;
    if (price > 0) hit.price = price;
  } else {
    s.panels.push({ id: 'p' + Math.random().toString(36).slice(2, 8), mat, thk, size, qty, price });
  }
  if (qty > 0) s.log.unshift({ date: new Date().toISOString().slice(0, 10), kind: 'لوح', name: `${mat} ${thk} مم ${size}`, qty, price, dir: 'in' });
  return saveStock(s);
}

/** إضافة رصيد/شراء اكسسوار */
export function addAcc(row) {
  const s = readStock();
  const kind = row.kind || 'hinge';
  const qty = Math.max(0, Number(row.qty) || 0);
  const price = Math.max(0, Number(row.price) || 0);
  const hit = s.acc.find((r) => r.kind === kind);
  if (hit) {
    hit.qty += qty;
    if (price > 0) hit.price = price;
  } else {
    s.acc.push({ id: 'a' + Math.random().toString(36).slice(2, 8), kind, qty, price });
  }
  if (qty > 0) s.log.unshift({ date: new Date().toISOString().slice(0, 10), kind: 'اكسسوار', name: accLabel(kind), qty, price, dir: 'in' });
  return saveStock(s);
}

export function removePanel(id) {
  const s = readStock();
  s.panels = s.panels.filter((r) => r.id !== id);
  return saveStock(s);
}

export function removeAcc(id) {
  const s = readStock();
  s.acc = s.acc.filter((r) => r.id !== id);
  return saveStock(s);
}

export function setLabour(perPanel, perUnit) {
  const s = readStock();
  s.labour = { perPanel: Math.max(0, Number(perPanel) || 0), perUnit: Math.max(0, Number(perUnit) || 0) };
  return saveStock(s);
}

export function clearLog() {
  const s = readStock();
  s.log = [];
  return saveStock(s);
}

/** أرقام تجريبية عشان تقدر تشوف الشاشة شغالة — تتعدل أو تتمسح */
export function demoStock() {
  const s = empty();
  s.panels = [
    { id: 'p1', mat: 'MDF', thk: 18, size: '2440x1220', qty: 24, price: 780 },
    { id: 'p2', mat: 'MDF', thk: 6, size: '2440x1220', qty: 10, price: 320 },
    { id: 'p3', mat: 'MDF', thk: 12, size: '2440x1220', qty: 6, price: 520 },
    { id: 'p4', mat: 'HPL', thk: 18, size: '3050x1220', qty: 4, price: 1450 },
  ];
  s.acc = [
    { id: 'a1', kind: 'hinge', qty: 120, price: 14 },
    { id: 'a2', kind: 'slide', qty: 40, price: 85 },
    { id: 'a3', kind: 'handle', qty: 60, price: 35 },
    { id: 'a4', kind: 'shelfPin', qty: 300, price: 1.5 },
    { id: 'a5', kind: 'leg', qty: 60, price: 12 },
    { id: 'a6', kind: 'confirmat', qty: 500, price: 1.2 },
    { id: 'a7', kind: 'tape', qty: 400, price: 6 },
  ];
  s.labour = { perPanel: 25, perUnit: 180 };
  s.log.unshift({ date: new Date().toISOString().slice(0, 10), kind: 'تجريبي', name: 'رصيد تجريبي', qty: 0, price: 0, dir: 'in' });
  return saveStock(s);
}

/**
 * التكلفة الفعلية للمشروع من المخزون.
 * @param {object} project المشروع
 * @param {object} need {sheets:[{mat,thk,count,size}], hw:{hinge,slide,...}, edgeMeters, saleTotal, panelCount, unitCount}
 */
export function costOf(project, need) {
  const s = readStock();
  const p = project || {};
  const N = need || {};
  const sheets = N.sheets || [];
  const hw = N.hw || {};
  const lines = [];
  const missing = [];

  for (const g of sheets) {
    const thk = Number(g.thk) || 18;
    const row = s.panels.find((r) => r.mat === g.mat && Number(r.thk) === thk && (!g.size || r.size === g.size))
      || s.panels.find((r) => r.mat === g.mat && Number(r.thk) === thk);
    const price = row ? Number(row.price) || 0 : 0;
    const have = row ? Number(row.qty) || 0 : 0;
    const count = Number(g.count) || 0;
    lines.push({
      group: 'ألواح', name: `${g.mat} ${thk} مم · ${(row && row.size) || g.size || '2440x1220'}`,
      qty: count, unit: 'لوح', unitPrice: price, total: round2(count * price),
      note: !row ? 'مفيش رصيد مسجّل للمقاس ده' : (have < count ? `الرصيد ${have} لوح بس` : ''),
    });
    if (count > have) missing.push({ name: `${g.mat} ${thk} مم`, need: count, have });
  }

  for (const a of ACC) {
    if (a.key === 'tape') continue;
    const qty = Number(hw[a.key]) || 0;
    if (!qty) continue;
    const row = s.acc.find((r) => r.kind === a.key);
    const price = row ? Number(row.price) || 0 : 0;
    const have = row ? Number(row.qty) || 0 : 0;
    lines.push({
      group: 'اكسسوار', name: a.label, qty, unit: 'قطعة', unitPrice: price, total: round2(qty * price),
      note: !row ? 'مفيش رصيد مسجّل' : (have < qty ? `الرصيد ${have} بس` : ''),
    });
    if (qty > have) missing.push({ name: a.label, need: qty, have });
  }

  const tapeM = Number(N.edgeMeters) || 0;
  const tapeRow = s.acc.find((r) => r.kind === 'tape');
  const tapePrice = tapeRow ? Number(tapeRow.price) || 0 : 0;
  const tapeHave = tapeRow ? Number(tapeRow.qty) || 0 : 0;
  if (tapeM > 0) {
    lines.push({
      group: 'شريط الحواف', name: 'شريط حواف', qty: tapeM, unit: 'متر', unitPrice: tapePrice,
      total: round2(tapeM * tapePrice),
      note: !tapeRow ? 'مفيش رصيد مسجّل' : (tapeHave < tapeM ? `الرصيد ${tapeHave} م بس` : ''),
    });
    if (tapeM > tapeHave) missing.push({ name: 'شريط حواف', need: Math.round(tapeM * 10) / 10, have: tapeHave });
  }

  const panelCount = Number(N.panelCount) || 0;
  const unitCount = Number(N.unitCount) || 0;
  if (s.labour.perPanel > 0 && panelCount) {
    lines.push({ group: 'مصنعية', name: 'مصنعية لكل لوح', qty: panelCount, unit: 'لوح', unitPrice: s.labour.perPanel, total: round2(panelCount * s.labour.perPanel), note: '' });
  }
  if (s.labour.perUnit > 0 && unitCount) {
    lines.push({ group: 'مصنعية', name: 'مصنعية لكل وحدة', qty: unitCount, unit: 'وحدة', unitPrice: s.labour.perUnit, total: round2(unitCount * s.labour.perUnit), note: '' });
  }

  const sumOf = (g) => round2(lines.filter((l) => l.group === g).reduce((a, l) => a + l.total, 0));
  const total = round2(lines.reduce((a, l) => a + l.total, 0));
  const sale = Number(N.saleTotal) || 0;
  const margin = round2(sale - total);
  return {
    lines, missing,
    panelsTotal: sumOf('ألواح'), accTotal: sumOf('اكسسوار'), tapeTotal: sumOf('شريط الحواف'), labourTotal: sumOf('مصنعية'),
    total, sale, margin, marginPct: sale ? Math.round((margin / sale) * 1000) / 10 : 0,
    pricesMissing: lines.filter((l) => !l.unitPrice).length,
  };
}

/**
 * خصم خام المشروع من المخزون وتسجيله. بيرجع {ok, deducted, missing}
 */
export function applyConsumption(project, need) {
  const s = readStock();
  const N = need || {};
  let deductedPanels = 0;
  let deductedAcc = 0;
  for (const g of N.sheets || []) {
    const thk = Number(g.thk) || 18;
    let left = Number(g.count) || 0;
    const rows = s.panels.filter((r) => r.mat === g.mat && Number(r.thk) === thk).sort((a, b) => b.qty - a.qty);
    for (const r of rows) {
      if (left <= 0) break;
      const take = Math.min(r.qty, left);
      r.qty -= take;
      left -= take;
      deductedPanels += take;
    }
  }
  for (const a of ACC) {
    const qty = a.key === 'tape' ? Number(N.edgeMeters) || 0 : Number((N.hw || {})[a.key]) || 0;
    if (!qty) continue;
    const row = s.acc.find((r) => r.kind === a.key);
    if (!row) continue;
    const take = Math.min(row.qty, qty);
    row.qty -= take;
    deductedAcc += take;
  }
  s.log.unshift({
    date: new Date().toISOString().slice(0, 10), kind: 'خصم', dir: 'out',
    name: (project && project.name) || 'مشروع', qty: deductedPanels, price: 0,
  });
  saveStock(s);
  return { ok: true, deductedPanels, deductedAcc };
}
