// مخزون بواقي الألواح — يُستخدم قبل فتح لوح جديد، ويُحسب الوفر
const KEY = 'orbitKitchen.offcuts.v1';

export const MIN_OFFCUT = 20;   // أقل مقاس بقية مفيدة (سم)

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch (e) { return []; }
}

function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* المخزن ممتلئ */ }
}

export function listOffcuts(filter) {
  const all = read();
  if (!filter) return all;
  return all.filter((o) => (!filter.mat || o.mat === filter.mat) && (!filter.thk || Number(o.thk) === Number(filter.thk)));
}

export function addOffcut(o) {
  const list = read();
  list.push({
    id: 'o' + Math.random().toString(36).slice(2, 8),
    mat: o.mat || 'MDF',
    thk: Number(o.thk) || 1.8,
    len: Math.round(o.len),
    wid: Math.round(o.wid),
    from: o.from || '',
    date: new Date().toISOString().slice(0, 10),
  });
  write(list);
}

export function removeOffcut(id) {
  write(read().filter((o) => o.id !== id));
}

export function clearOffcuts() { write([]); }

/**
 * استخراج البواقي من نتيجة رصّ: شبكة 5 سم ثم أكبر مستطيل فاضي متكرر.
 * @returns {Array} [{mat, thk, len, wid}]
 */
export function leftoversFromSheets(sheets, mat, thk, minSize = MIN_OFFCUT) {
  const out = [];
  const CELL = 5;
  for (const sh of sheets) {
    const cols = Math.floor(sh.w / CELL);
    const rows = Math.floor(sh.h / CELL);
    const grid = Array.from({ length: rows }, () => new Array(cols).fill(false));
    for (const pl of sh.placements) {
      const c0 = Math.max(0, Math.floor(pl.x / CELL));
      const c1 = Math.min(cols, Math.ceil((pl.x + pl.w) / CELL));
      const r0 = Math.max(0, Math.floor(pl.y / CELL));
      const r1 = Math.min(rows, Math.ceil((pl.y + pl.h) / CELL));
      for (let r = r0; r < r1; r += 1) for (let c = c0; c < c1; c += 1) grid[r][c] = true;
    }
    // أكبر مستطيلات فاضية (جشع: نجيب الأكبر ونعلّمه مشغول ونكرر)
    for (let guard = 0; guard < 12; guard += 1) {
      const best = largestFreeRect(grid, cols, rows);
      if (!best) break;
      const w = best.w * CELL;
      const h = best.h * CELL;
      if (Math.min(w, h) >= minSize) out.push({ mat, thk, len: Math.max(w, h), wid: Math.min(w, h) });
      for (let r = best.y; r < best.y + best.h; r += 1) for (let c = best.x; c < best.x + best.w; c += 1) grid[r][c] = true;
    }
  }
  return out;
}

function largestFreeRect(grid, cols, rows) {
  const heights = new Array(cols).fill(0);
  let best = null;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) heights[c] = grid[r][c] ? 0 : heights[c] + 1;
    // أكبر مستطيل في الهستوجرام
    const stack = [];
    for (let c = 0; c <= cols; c += 1) {
      const h = c === cols ? 0 : heights[c];
      while (stack.length && heights[stack[stack.length - 1]] >= h) {
        const top = stack.pop();
        const height = heights[top];
        const width = stack.length ? c - stack[stack.length - 1] - 1 : c;
        const area = height * width;
        if (height > 0 && (!best || area > best.area)) {
          best = { x: stack.length ? stack[stack.length - 1] + 1 : 0, y: r - height + 1, w: width, h: height, area };
        }
      }
      stack.push(c);
    }
  }
  return best;
}

/**
 * استخدام البواقي قبل فتح لوح جديد: كل بقية تاخد قطعة واحدة تناسبها.
 * @returns {{rest:Array, used:Array, savedArea:number}}
 */
export function consumeOffcuts(parts, mat, thk) {
  const stock = listOffcuts({ mat, thk }).sort((a, b) => b.len * b.wid - a.len * a.wid);
  const rest = [];
  const used = [];
  const pool = parts.slice().sort((a, b) => b.len * b.wid - a.len * a.wid);
  const remaining = pool.map((p) => ({ ...p, __qty: Math.max(1, Number(p.qty) || 1) }));
  for (const o of stock) {
    // أكبر قطعة تناسب البقية
    let pick = null;
    for (const p of remaining) {
      if (p.__qty <= 0) continue;
      const fits = (p.len <= o.len && p.wid <= o.wid) || (p.len <= o.wid && p.wid <= o.len);
      if (fits && (!pick || p.len * p.wid > pick.len * pick.wid)) pick = p;
    }
    if (!pick) continue;
    pick.__qty -= 1;
    used.push({ offcut: o, part: pick, area: (o.len * o.wid) / 10000 });
  }
  for (const p of remaining) if (p.__qty > 0) rest.push({ ...p, qty: p.__qty });
  const savedArea = used.reduce((a, u) => a + u.area, 0);
  return { rest, used, savedArea: Math.round(savedArea * 100) / 100 };
}
