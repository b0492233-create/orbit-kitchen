// توزيع القطع على ألواح (nesting) — skyline + shelf/guillotine، كيرف وتشذيب قابلين للتعديل
// كل المقاسات بالسنتيمتر. اللوح الافتراضي 244×122 سم (2440×1220 مم).

export const SHEETS = [
  { key: '244x122', label: '2440×1220 مم', w: 244, h: 122 },
  { key: '305x122', label: '3050×1220 مم', w: 305, h: 122 },
];

export const DEFAULTS = { kerf: 0.3, trim: 0.5 };   // ٣ مم كيرف · ٥ مم تشذيب من كل ضلع

const EPS = 1e-6;

function heightAt(sky, x0, x1) {
  let y = 0;
  for (const s of sky) {
    const a = Math.max(x0, s.x);
    const b = Math.min(x1, s.x + s.w);
    if (b - a > EPS) y = Math.max(y, s.y);
  }
  return y;
}

function raiseSkyline(sky, x0, x1, y, W) {
  const out = [];
  for (const s of sky) {
    const a = Math.max(x0, s.x);
    const b = Math.min(x1, s.x + s.w);
    if (b - a <= EPS) { out.push(s); continue; }
    if (s.x < a - EPS) out.push({ x: s.x, w: a - s.x, y: s.y });
    out.push({ x: a, w: b - a, y });
    if (s.x + s.w > b + EPS) out.push({ x: b, w: s.x + s.w - b, y: s.y });
  }
  out.sort((p, q) => p.x - q.x);
  const merged = [];
  for (const s of out) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(last.y - s.y) < EPS && Math.abs(last.x + last.w - s.x) < EPS) last.w += s.w;
    else merged.push({ ...s });
  }
  return merged.filter((s) => s.w > EPS && s.x < W - EPS);
}

const SORTS = {
  area: (a, b) => b.len * b.wid - a.len * a.wid,
  long: (a, b) => Math.max(b.len, b.wid) - Math.max(a.len, a.wid) || b.len * b.wid - a.len * a.wid,
  wide: (a, b) => Math.max(b.len, b.wid) - Math.max(a.len, a.wid) || b.wid - a.wid,
  tall: (a, b) => Math.max(b.len, b.wid) - Math.max(a.len, a.wid) || b.len - a.len,
};

// اتجاهات مسموحة للقطعة حسب العرق
function orientsFor(p, grainAxis) {
  if (p.noRotate) return [[p.len, p.wid]];
  if (p.grain) return grainAxis === 'x' ? [[p.len, p.wid]] : [[p.wid, p.len]];
  return [[p.len, p.wid], [p.wid, p.len]];
}

function packSkyline(list, W, H, kerf, grainAxis) {
  const sky = [{ x: 0, w: W, y: 0 }];
  const out = [];
  const skipped = [];
  let used = 0;
  for (const p of list) {
    let best = null;
    for (const [w0, h0] of orientsFor(p, grainAxis)) {
      const w = w0 + kerf;
      const h = h0 + kerf;
      if (w > W + EPS || h > H + EPS) continue;
      for (const s of sky) {
        const x = s.x;
        if (x + w > W + EPS) continue;
        const y = heightAt(sky, x, x + w);
        if (y + h > H + EPS) continue;
        const score = y * 1000 + x;
        if (!best || score < best.score) best = { x, y, w, h, w0, h0, score, rotated: w0 !== p.len };
      }
    }
    if (!best) { skipped.push(p); continue; }
    out.push({ part: p, x: best.x, y: best.y, w: best.w0, h: best.h0, rotated: best.rotated });
    used += best.w0 * best.h0;
    const ns = raiseSkyline(sky, best.x, best.x + best.w, best.y + best.h, W);
    sky.length = 0; sky.push(...ns);
  }
  return { placements: out, used, skipped };
}

function packShelf(list, W, H, kerf, grainAxis) {
  const out = [];
  const skipped = [];
  let x = 0, y = 0, rowH = 0, used = 0;
  for (const p of list) {
    const opts = orientsFor(p, grainAxis);
    let placed = null;
    for (const [w0, h0] of opts) {
      if (w0 > W + EPS || h0 > H + EPS) continue;
      if (x + w0 + kerf > W + EPS) continue;            // محتاج سطر جديد
      if (y + h0 + kerf > H + EPS) continue;            // محتاج لوح جديد
      placed = { w0, h0 };
      break;
    }
    if (!placed) {
      // سطر جديد
      if (x > EPS) { y += rowH + kerf; x = 0; rowH = 0; }
      for (const [w0, h0] of opts) {
        if (w0 > W + EPS || h0 > H + EPS) continue;
        if (y + h0 + kerf > H + EPS) continue;          // اللوح خلص
        placed = { w0, h0 };
        break;
      }
      if (!placed) { skipped.push(p); continue; }
    }
    out.push({ part: p, x, y, w: placed.w0, h: placed.h0, rotated: placed.w0 !== p.len });
    used += placed.w0 * placed.h0;
    x += placed.w0 + kerf;
    rowH = Math.max(rowH, placed.h0);
  }
  return { placements: out, used, skipped };
}


// ——— MaxRects: توزيع أدق من skyline (أفضل تلافي للفراغات) ———
function packMaxRects(list, W, H, kerf, grainAxis) {
  const out = [];
  const skipped = [];
  let used = 0;
  let free = [{ x: 0, y: 0, w: W, h: H }];
  const prune = () => {
    for (let i = 0; i < free.length; i += 1) {
      for (let j = i + 1; j < free.length; j += 1) {
        const a = free[i], b = free[j];
        if (a.x <= b.x + EPS && a.y <= b.y + EPS && a.x + a.w >= b.x + b.w - EPS && a.y + a.h >= b.y + b.h - EPS) { free.splice(j, 1); j -= 1; }
        else if (b.x <= a.x + EPS && b.y <= a.y + EPS && b.x + b.w >= a.x + a.w - EPS && b.y + b.h >= a.y + a.h - EPS) { free.splice(i, 1); i -= 1; break; }
      }
    }
  };
  const split = (fr, x, y, w, h) => {
    const next = [];
    for (const f of free) {
      if (x >= f.x + f.w - EPS || x + w <= f.x + EPS || y >= f.y + f.h - EPS || y + h <= f.y + EPS) { next.push(f); continue; }
      if (y > f.y + EPS) next.push({ x: f.x, y: f.y, w: f.w, h: y - f.y });
      if (y + h < f.y + f.h - EPS) next.push({ x: f.x, y: y + h, w: f.w, h: f.y + f.h - (y + h) });
      if (x > f.x + EPS) next.push({ x: f.x, y, w: x - f.x, h });
      if (x + w < f.x + f.w - EPS) next.push({ x: x + w, y, w: f.x + f.w - (x + w), h });
    }
    free = next;
    prune();
  };
  for (const p of list) {
    let best = null;
    for (const [w0, h0] of orientsFor(p, grainAxis)) {
      const w = w0 + kerf;
      const h = h0 + kerf;
      if (w > W + EPS || h > H + EPS) continue;
      for (const f of free) {
        if (w <= f.w + EPS && h <= f.h + EPS) {
          const shortSide = Math.min(f.w - w, f.h - h);
          const longSide = Math.max(f.w - w, f.h - h);
          const score = shortSide * 10000 + longSide;
          if (!best || score < best.score) best = { x: f.x, y: f.y, w, h, w0, h0, score };
        }
      }
    }
    if (!best) { skipped.push(p); continue; }
    out.push({ part: p, x: best.x, y: best.y, w: best.w0, h: best.h0, rotated: best.w0 !== p.len });
    used += best.w0 * best.h0;
    split(null, best.x, best.y, best.w, best.h);
  }
  return { placements: out, used, skipped };
}

/**
 * توزيع قائمة قطع على ألواح باستراتيجية واحدة.
 * @param {Array} parts [{len,wid,qty,grain}]
 * @param {{w:number,h:number}} sheet
 * @param {{kerf?:number,trim?:number,grainAxis?:'x'|'y',sort?:string,strategy?:'skyline'|'shelf'}} opt
 */
export function packSheets(parts, sheet, opt = {}) {
  const kerf = opt.kerf == null ? DEFAULTS.kerf : Number(opt.kerf);
  const trim = opt.trim == null ? DEFAULTS.trim : Number(opt.trim);
  const grainAxis = opt.grainAxis || 'x';
  const strategy = opt.strategy || 'skyline';
  const sort = opt.sort || 'area';
  const W = sheet.w - 2 * trim;
  const H = sheet.h - 2 * trim;

  const list = [];
  let seq = 0;
  for (const p of parts) {
    const qty = Math.max(1, Number(p.qty) || 1);
    for (let i = 0; i < qty; i += 1) {
      seq += 1;
      list.push({ ...p, wid: Number(p.wid) || 1, len: Number(p.len) || 1, __id: `${p.key || p.name || 'p'}#${seq}` });
    }
  }
  list.sort(SORTS[sort] || SORTS.area);

  const packer = strategy === 'shelf' ? packShelf : (strategy === 'maxrects' ? packMaxRects : packSkyline);
  const sheets = [];
  let rest = list;
  let guard = 0;
  while (rest.length && guard++ < 500) {
    const r = packer(rest, W, H, kerf, grainAxis);
    if (!r || !r.placements.length) { rest = (r && r.skipped && r.skipped.length) ? r.skipped : rest; break; }
    sheets.push({
      index: sheets.length + 1,
      placements: r.placements.map((pl) => ({ ...pl, x: pl.x + trim, y: pl.y + trim })),
      used: r.used,
    });
    const placedSet = new Set(r.placements.map((pl) => pl.part.__id));
    rest = rest.filter((p) => !placedSet.has(p.__id));
  }

  const sheetArea = sheet.w * sheet.h;
  const out = sheets.map((s) => ({
    index: s.index,
    w: sheet.w,
    h: sheet.h,
    placements: s.placements,
    used: Math.round(s.used),
    waste: Math.round((1 - s.used / sheetArea) * 1000) / 10,
    count: s.placements.length,
  }));
  const totalUsed = out.reduce((a, s) => a + s.used, 0);
  return {
    sheet,
    sheets: out,
    unplaced: rest.map((p) => p.name || 'قطعة'),
    sheetCount: out.length,
    usedArea: Math.round(totalUsed / 100) / 100,
    sheetArea: Math.round((sheetArea * out.length) / 100) / 100,
    wastePct: out.length ? Math.round((1 - totalUsed / (sheetArea * out.length)) * 1000) / 10 : 0,
    usePct: out.length ? Math.round((totalUsed / (sheetArea * out.length)) * 1000) / 10 : 0,
    opt: { kerf, trim, grainAxis, sort, strategy },
  };
}

/** أفضل توزيع: كل الاستراتيجيات × الترتيبات × اتجاه العرق */
export function packBest(parts, sheet, opt = {}) {
  const kerf = opt.kerf == null ? DEFAULTS.kerf : Number(opt.kerf);
  const trim = opt.trim == null ? DEFAULTS.trim : Number(opt.trim);
  const combos = [];
  for (const strategy of ['skyline', 'shelf', 'maxrects']) {
    for (const grainAxis of ['x', 'y']) {
      for (const sort of Object.keys(SORTS)) {
        const r = packSheets(parts, sheet, { kerf, trim, grainAxis, sort, strategy });
        combos.push(r);
      }
    }
  }
  combos.sort((a, b) => (a.unplaced.length - b.unplaced.length) || (a.sheetCount - b.sheetCount) || (a.wastePct - b.wastePct));
  return combos[0];
}

/** تجميع قطع المشروع بحسب المادة والسماكة ثم توزيعها */
export function nestGroups(groups, sheet, opt = {}) {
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
    const best = packBest(parts, sheet, opt);
    out.push({ key: k, mat, thk: Number(thk), ...best });
  }
  return out;
}
