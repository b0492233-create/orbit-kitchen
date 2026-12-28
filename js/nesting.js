// توزيع القطع على ألواح (nesting) — خوارزمية skyline / bottom-left مع دوران مسموح
// كل المقاسات بالسنتيمتر. اللوح الافتراضي 244×122 سم (2440×1220 مم).

export const SHEETS = [
  { key: '244x122', label: '2440×1220 مم', w: 244, h: 122 },
  { key: '305x122', label: '3050×1220 مم', w: 305, h: 122 },
];

const EPS = 1e-6;

// سكاي لاين: قائمة مقاطع {x, w, y}
function makeSkyline(w) { return [{ x: 0, w, y: 0 }]; }

function heightAt(sky, x0, x1) {
  let y = 0;
  for (const s of sky) {
    const a = Math.max(x0, s.x);
    const b = Math.min(x1, s.x + s.w);
    if (b - a > EPS) y = Math.max(y, s.y);
  }
  return y;
}

function raiseSkyline(sky, x0, x1, y, sheetW) {
  const out = [];
  for (const s of sky) {
    const a = Math.max(x0, s.x);
    const b = Math.min(x1, s.x + s.w);
    if (b - a <= EPS) { out.push(s); continue; }        // مقطاع مش متأثر
    if (s.x < a - EPS) out.push({ x: s.x, w: a - s.x, y: s.y });
    out.push({ x: a, w: b - a, y });
    if (s.x + s.w > b + EPS) out.push({ x: b, w: s.x + s.w - b, y: s.y });
  }
  // دمج المقاطع المتساوية في الارتفاع والمتلاصقة
  out.sort((p, q) => p.x - q.x);
  const merged = [];
  for (const s of out) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(last.y - s.y) < EPS && Math.abs(last.x + last.w - s.x) < EPS) last.w += s.w;
    else merged.push({ ...s });
  }
  return merged.filter((s) => s.w > EPS && s.x < sheetW - EPS);
}

/**
 * توزيع قائمة قطع على ألواح.
 * @param {Array} parts [{len, wid, qty, key, name, mat, thk, noRotate}]
 * @param {{w:number,h:number}} sheet
 * @param {number} gap مسافة القص بين القطع (سم)
 */
export function packSheets(parts, sheet, gap = 0.6, grainAxis = 'x', sortMode = 'area') {
  const SW = sheet.w;
  const SH = sheet.h;
  // نفرد الكميات
  const list = [];
  for (const p of parts) {
    const qty = Math.max(1, Number(p.qty) || 1);
    for (let i = 0; i < qty; i += 1) list.push({ ...p, wid: Number(p.wid) || 1, len: Number(p.len) || 1 });
  }
  if (sortMode === 'long') list.sort((a, b) => Math.max(b.len, b.wid) - Math.max(a.len, a.wid) || b.len * b.wid - a.len * a.wid);
  else list.sort((a, b) => b.len * b.wid - a.len * a.wid);

  const sheets = [];
  let cur = null;
  const newSheet = () => {
    cur = { index: sheets.length + 1, sky: makeSkyline(SW), placements: [], used: 0 };
    sheets.push(cur);
  };
  newSheet();

  const tryPlace = (p) => {
    // اتجاه العرق: عرق اللوح لازم يمشي في اتجاه واحد على اللوح كله
    let orients;
    if (p.noRotate) orients = [[p.len, p.wid]];
    else if (p.grain) orients = grainAxis === 'x' ? [[p.len, p.wid]] : [[p.wid, p.len]];
    else orients = [[p.len, p.wid], [p.wid, p.len]];
    let best = null;
    for (const [w0, h0] of orients) {
      const w = w0 + gap;
      const h = h0 + gap;
      if (w > SW + EPS || h > SH + EPS) continue;
      for (const s of cur.sky) {
        const x = s.x;
        if (x + w > SW + EPS) continue;
        const y = heightAt(cur.sky, x, x + w);
        if (y + h > SH + EPS) continue;
        const score = y * 1000 + x; // أسفل ثم يسار
        if (!best || score < best.score) best = { x, y, w, h, w0, h0, score, rotated: w0 !== p.len };
      }
    }
    return best;
  };

  const unplaced = [];
  for (const p of list) {
    let spot = tryPlace(p);
    if (!spot) {
      newSheet();
      spot = tryPlace(p);
    }
    if (!spot) { unplaced.push(p); continue; }
    cur.placements.push({ part: p, x: spot.x, y: spot.y, w: spot.w0, h: spot.h0, rotated: spot.rotated });
    cur.used += spot.w0 * spot.h0;
    cur.sky = raiseSkyline(cur.sky, spot.x, spot.x + spot.w, spot.y + spot.h, SW);
  }

  const sheetArea = SW * SH;
  const result = sheets.map((s) => ({
    index: s.index,
    w: SW,
    h: SH,
    placements: s.placements,
    used: Math.round(s.used),
    waste: Math.round((1 - s.used / sheetArea) * 1000) / 10,
    count: s.placements.length,
  }));
  const totalUsed = result.reduce((a, s) => a + s.used, 0);
  return {
    sheet,
    sheets: result,
    unplaced,
    sheetCount: result.length,
    usedArea: Math.round(totalUsed / 100) / 100,          // م²
    sheetArea: Math.round((sheetArea * result.length) / 100) / 100,
    wastePct: result.length ? Math.round((1 - totalUsed / (sheetArea * result.length)) * 1000) / 10 : 0,
  };
}

/** تجميع قطع المشروع بحسب المادة والسماكة ثم توزيعها */
export function nestGroups(groups, sheet, gap = 0.6) {
  const byKey = new Map();
  for (const g of groups) {
    for (const p of g.panels) {
      const k = `${p.mat}|${p.thk}`;
      const arr = byKey.get(k) || [];
      arr.push({ ...p, unit: g.label, wall: g.wallId });
      byKey.set(k, arr);
    }
  }
  const out = [];
  for (const [k, parts] of byKey) {
    const [mat, thk] = k.split('|');
    // نجرب اتجاه العرق × ترتيب الفرز ونختار الأفضل (أقل ألواح ثم أقل هالك)
    const combos = [];
    for (const ax of ['x', 'y']) for (const sm of ['area', 'long']) combos.push({ ax, sm, r: packSheets(parts, sheet, gap, ax, sm) });
    combos.sort((a, b) => (a.r.sheetCount - b.r.sheetCount) || (a.r.wastePct - b.r.wastePct));
    const best = combos[0];
    out.push({ key: k, mat, thk: Number(thk), grainAxis: best.ax, sortMode: best.sm, ...best.r });
  }
  return out;
}
