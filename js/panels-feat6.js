// تفكيك الوحدة لألواح — أساس الإنتاج (مقاسات بالسنتيمتر)
// القاعدة: الجوانب بارتفاع الوحدة كامل، والأرضية/السقف بينهم = العرض − 2×السماكة.
// كل المقاسات صافية (من غير خصم شريط الحواف).
import { TYPES } from './catalog.js';
import { drawerRows } from './drawers.js';
import { getWorkshop } from './workshop.js';
import { panelColor } from './colors.js';

export const TH = {
  body: 1.8,   // جسم الوحدة 18 مم
  door: 1.8,   // الواجهات 18 مم
  back: 0.6,   // الظهر 6 مم
  shelf: 1.8,  // الرفوف 18 مم
  rail: 1.8,   // العوارض
  drawerBox: 1.2, // جوانب الدرج 12 مم
};

export const MATERIALS = ['MDF', 'كونتر', 'HPL', 'بولي لاك'];
export const FINISHES = ['ميلامين', 'لاكي', 'أكريليك', 'قشرة خشب', 'بدون'];

// حروف شريط الحواف: فوق / تحت / يمين / شمال (بالنسبة للوح في الرسم)
export const EDGE_LETTERS = ['ف', 'ت', 'ي', 'ش'];
export const EDGE_NAMES = ['فوق', 'تحت', 'يمين', 'شمال'];
export const edgeText = (e) => {
  const s = EDGE_LETTERS.filter((_, i) => e && e[i]).join(' ');
  return s || '—';
};

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
const round1 = (v) => Math.round(v * 10) / 10;

function mk(o) {
  return {
    key: o.key,
    name: o.name,
    len: round1(o.len),
    wid: round1(o.wid),
    thk: o.thk,
    mat: o.mat || 'MDF',
    finish: o.finish || '',
    edges: o.edges || [false, false, false, false],
    qty: o.qty || 1,
    grain: o.grain || null,   // اتجاه العرق: 'v' طولي، 'h' عرضي، null حر
    note: o.note || '',
  };
}


/** عدد ضلف الباب حسب عرض الوحدة: أقل من 60 = ضلفة، 60–119 = ضلفتين، 120+ = 3 */
export function doorCountFor(u) {
  const W = num(u && u.width, 60);
  const n = Number(u && u.drawers) || 0;
  if (n > 0) return 0;
  if (W >= 120) return 3;
  if (W >= 60) return 2;
  return 1;
}

/**
 * المقبض — مصدر واحد لكل الوجوه (3D / واجهة / طباعة).
 * HANDLE_ORIENTATION: 'vertical' أو 'horizontal'. غيّرها هنا وكل المشروع يتغيّر معاها.
 */
export const HANDLE_ORIENTATION = 'vertical';
export const HANDLE = {
  orientation: HANDLE_ORIENTATION,
  inset: 4,        // من حرف الفتح لجسم المقبض (سم) — نفس المسافة على كل ضلفة
  len: 16,         // طول المقبض (سم) — بيتقصّر لو الضلفة صغيرة
  heightRatio: 0.62, // ارتفاع مركز المقبض من أسفل الضلفة (نسبة من ارتفاعها) — نفسه على كل الأبواب
  standoff: 1.4,   // بروز المقبض قدام وش الضلفة (سم)
  dia: 0.85,       // نصف قطر البار (سم)
};

/** اتجاه مقبض وش الدرج: أفقي هو الافتراضي في النجارة، ويتغيّر للوحدة أو للمشروع */
export const DRAWER_HANDLE_ORIENTATION = 'horizontal';
export function drawerHandleSpec(u, p, faceW) {
  const o = (u && u.drawerHandle) || (p && p.settings && p.settings.drawerHandle) || DRAWER_HANDLE_ORIENTATION;
  const len = Math.max(8, Math.min(HANDLE.len, Math.max(8, (Number(faceW) || 60) * 0.42)));
  return {
    side: 'center',
    orientation: o === 'vertical' ? 'vertical' : 'horizontal',
    inset: 0,
    len,
    y: 0,
    standoff: HANDLE.standoff,
    dia: HANDLE.dia,
  };
}

/** مقبض ضلفة واحدة: جهة الفتح = عكس جهة المفصلة */
export function handleSpec(u, leaf, nLeaves, faceH) {
  const hinge = hingeSideOf(u, leaf, nLeaves);
  const side = hinge === 'left' ? 'right' : 'left';
  const len = Math.max(8, Math.min(HANDLE.len, Math.max(8, faceH * 0.55)));
  return {
    side,
    orientation: HANDLE_ORIENTATION,
    inset: HANDLE.inset,
    len,
    y: Math.max(6, faceH * HANDLE.heightRatio),
    standoff: HANDLE.standoff,
    dia: HANDLE.dia,
  };
}

/** جهة المفصلة على الضلفة: 'left' أو 'right' = الحرف اللي المفصلة عليه (بالنسبة للضلفة في الواجهة) */
export function hingeSideOf(u, leaf, nLeaves) {
  const n = Number(nLeaves) || 1;
  if (n > 1) return (leaf && leaf.i === 0) ? 'left' : 'right';   // ضلفتين+: المفصلة على الحرفين الخارجيين
  const h = u && u.hinge;
  return h === 'right' ? 'right' : 'left';                        // ضلفة واحدة: افتراضي شمال
}

/** ضلف الباب بمقاساتها وموقعها من يسار الوحدة (سم) */
export function doorLeaves(u) {
  const W = num(u && u.width, 60);
  const n = doorCountFor(u);
  if (!n) return [];
  const gap = 0.2;      // فاصل بين الضلف
  const edge = 0.1;     // هامش عند طرف الوحدة
  const w = round1((W - edge * 2 - gap * (n - 1)) / n);
  return Array.from({ length: n }, (_, i) => ({ i, x: round1(edge + i * (w + gap)), w }));
}

// يقرأ التجاوزات اللي المستخدم عملها على ألواح الوحدة (u.panels[key])
function applyOverride(p, u) {
  const ov = u && u.panels && u.panels[p.key];
  if (!ov) return p;
  return {
    ...p,
    thk: Number.isFinite(Number(ov.thk)) ? Number(ov.thk) : p.thk,
    mat: ov.mat || p.mat,
    finish: ov.finish !== undefined ? ov.finish : p.finish,
    edges: Array.isArray(ov.edges) ? ov.edges.map(Boolean) : p.edges,
    qty: Number.isFinite(Number(ov.qty)) && Number(ov.qty) > 0 ? Number(ov.qty) : p.qty,
    overridden: true,
  };
}

/**
 * تفكيك وحدة لقائمة ألواح.
 * @returns {Array} ألواح بمقاسات صافية بالسنتيمتر
 */
/** خطة الرفوف: عدد + ارتفاعات (سم من أرضية الوحدة) — نفس المصدر للـ3D وقائمة القطع */
export function shelfPlan(u, t, p) {
  const T = (Number((getWorkshop(p).thk.body)) || 18) / 10;
  const H = Number(u && u.height) || Number(t && t.height) || 85;
  const innerH = Math.max(10, H - 2 * T);
  const type = (u && u.type) || 'base';
  const drawers = Number(u && u.drawers) || 0;
  if (type === 'drawers' || drawers > 0 || type === 'filler') return [];
  const explicit = Number(u && u.shelves);
  const n = Number.isFinite(explicit) && explicit >= 0 ? Math.min(8, Math.round(explicit))
    : Math.max(1, Math.round(innerH / 38) - 1);
  if (!n) return [];
  const heights = Array.isArray(u && u.shelfHeights) && u.shelfHeights.length
    ? u.shelfHeights.slice(0, n).map((v) => Math.max(8, Math.min(H - 4, Number(v) || 0)))
    : Array.from({ length: n }, (_, i) => T + (innerH * (i + 1)) / (n + 1));
  return heights;
}

/** صندوق الدرج: جنبين + قاع + ضهر لكل درج — مقفول بـflag لحد ما المستخدم يقرر */
export const DRAWER_BOX_ENABLED = true;

export function drawerBoxPanels(u, t, p) {
  if (!DRAWER_BOX_ENABLED) return [];
  // المستخدم يقدر يقفلها من إعدادات المشروع
  if (p && p.settings && p.settings.drawerBox === false) return [];
  const WS = getWorkshop(p);
  const T = (Number(WS.thk.body) || 18) / 10;
  const W = Number(u && u.width) || 60;
  const D = Number(u && u.depth) || 60;
  const rows = drawerRows(u, t, p);
  const out = [];
  const innerW = Math.max(8, W - 2 * T - 2.6);          // بين الجوانب ناقص خلوص المسار
  const boxD = Math.max(20, D - 12);                     // عمق الصندوق أقل من عمق الوحدة
  const sideH = Math.max(7, Math.min(18, (rows[0] && rows[0].h ? rows[0].h : 20) - 6));
  for (const r of rows) {
    const h = Math.max(7, Math.min(sideH, r.h - 6));
    out.push({ key: 'drw_side', name: 'جنب درج', len: boxD, wid: h, thk: T, edges: [false, false, false, true], qty: 2, grain: 'h' });
    out.push({ key: 'drw_bottom', name: 'قاع درج', len: innerW, wid: boxD, thk: T, edges: [false, false, false, false], qty: 1, grain: 'h' });
    out.push({ key: 'drw_back', name: 'ضهر درج', len: innerW, wid: h, thk: T, edges: [false, false, false, false], qty: 1, grain: 'h' });
  }
  return out;
}

export function unitPanels(u, project) {
  const p = project || {};
  const t = TYPES[u && u.type] || TYPES.base;
  const st = (p.settings || {});
  const mat = u && u.material ? u.material : (st.material || 'MDF');
  const finish = (u && u.finish) || st.finish || '';
  const W = num(u && u.width, t.width || 60);
  const D = num(u && u.depth, t.depth || 60);
  const H = num(u && u.height, t.height || 85);
  const WS = getWorkshop(p);                                        // قواعد الورشة للمشروع
  const T = (Number(WS.thk.body) || 18) / 10;
  const backT = (st.backThk ? Number(st.backThk) : (Number(WS.thk.back) || 6)) / 10;   // سماكة الظهر (مم → سم)
  const frontT = (Number(WS.thk.front) || 18) / 10;
  const drawerT = (Number(WS.thk.drawer) || 12) / 10;
  const shelfT = T;
  const inner = round1(W - 2 * T);      // بين الجوانب
  const isWall = u && (u.type === 'wall' || u.type === 'cornerWall' || u.type === 'cornerWall45');
  const type = (u && u.type) || 'base';
  const corner = !!(t.corner);
  const out = [];
  const cornerNote = corner ? 'ركنة — راجع القص على الطبيعة' : '';

  const push = (o) => out.push(mk({ ...o, mat: o.mat || mat, finish: o.finish !== undefined ? o.finish : finish, note: o.note || cornerNote }));

  // الفيلر: لوح واحد فقط بعرضه وارتفاعه
  if (type === 'filler') {
    out.push(mk({ key: 'filler', name: 'فيلر', len: H, wid: W, thk: T, mat, finish, edges: [true, true, true, true], qty: 1, grain: 'v' }));
    return out.map((x) => applyOverride(x, u));
  }

  // ——— الجسم: جوانب + أرضية + سقف/عارضة + ظهر ———
  push({ key: 'side_l', name: 'جانب', len: D, wid: H, thk: T, edges: [false, false, false, true], qty: 2, grain: 'v' });
  push({ key: 'bottom', name: 'أرضية', len: inner, wid: D - backT, thk: T, edges: [true, false, false, false], grain: 'h' });

  const drawers = Number(u && u.drawers) || 0;
  if (type === 'drawers' || drawers > 0) {
    push({ key: 'top', name: 'سقف', len: inner, wid: D - backT, thk: T, edges: [true, false, false, false], grain: 'h' });
  } else if (isWall) {
    push({ key: 'top', name: 'سقف', len: inner, wid: D - backT, thk: T, edges: [true, false, false, false], grain: 'h' });
  } else {
    push({ key: 'rail', name: 'عارضة علوية', len: inner, wid: 8, thk: T, edges: [true, false, false, false], grain: 'h' });
  }

  // الرفوف — العدد من نفس دالة الـ3D عشان القطع والرسم ما يختلفوش
  const shelfYs = shelfPlan(u, t, p);
  if (shelfYs.length) {
    push({ key: 'shelf', name: 'رف', len: round1(inner - 0.2), wid: round1(D - backT - 2), thk: shelfT, edges: [true, false, false, false], qty: shelfYs.length, grain: 'h' });
  }

  // صندوق الدرج (لو الفلاج مفتوح)
  for (const bx of drawerBoxPanels(u, t, p)) push({ ...bx, note: bx.note || cornerNote });

  // الظهر (6 مم) — بين الجوانب وفوق الأرضية
  push({ key: 'back', name: 'ظهر', len: inner, wid: round1(H - T), thk: backT, edges: [false, false, false, false], mat: mat });

  // ——— الواجهات ———
  if (type === 'drawers' || drawers > 0) {
    const rows = drawerRows(u, t, p);
    const n = Math.max(1, rows.length || drawers || 3);
    const frontW = round1(W - 0.3);
    rows.forEach((r, i) => {
      push({
        key: 'front' + i,
        name: `واجهة درج ${i + 1}`,
        len: frontW,
        wid: round1(Math.max(6, r.h - 0.3)),
        thk: frontT,
        edges: [true, true, true, true],
        grain: 'v',
        mat: mat,
        finish: u && u.color ? u.color : finish,
      });
    });
    // جسم الدرج الداخلي لكل درج
    const boxW = round1(inner - 2.4);
    const boxD = round1(D - 2 - 4);
    const boxH = 12;
    push({ key: 'dbox_side', name: 'جانب درج داخلي', len: boxD, wid: boxH, thk: drawerT, edges: [true, false, false, false], qty: 2 * n });
    push({ key: 'dbox_front', name: 'وش درج داخلي', len: round1(boxW - 2 * drawerT), wid: boxH, thk: drawerT, edges: [true, false, false, false], qty: n });
    push({ key: 'dbox_back', name: 'ظهر درج داخلي', len: round1(boxW - 2 * drawerT), wid: boxH, thk: drawerT, edges: [false, false, false, false], qty: n });
    push({ key: 'dbox_base', name: 'قاع درج داخلي', len: round1(boxW - 2 * drawerT), wid: round1(boxD - drawerT), thk: backT, edges: [false, false, false, false], qty: n });
  } else {
    const leaves = doorLeaves(u);
    const doorH = round1(H - 0.3);
    leaves.forEach((lf) => {
      const side = hingeSideOf(u, lf, leaves.length);
      const hingeNote = `المفصلة على الحرف ${side === 'left' ? 'الشمال' : 'اليمين'}`;
      push({
        key: 'door' + lf.i,
        name: leaves.length > 1 ? `ضلفة باب ${lf.i + 1}` : 'ضلفة باب',
        len: lf.w,
        wid: doorH,
        thk: frontT,
        edges: [true, true, true, true],
        grain: 'v',
        mat: mat,
        finish: u && u.color ? u.color : finish,
        note: cornerNote ? `${hingeNote} · ${cornerNote}` : hingeNote,
      });
    });
  }

  // لون كل لوح من نظام الألوان (الجزء الواحد ← الوحدة ← المشروع) — نفس المصدر للـ3D والمستندات
  return out.map((x) => applyOverride(x, u)).map((x) => ({ ...x, color: panelColor(p, u, x), finish: panelColor(p, u, x) }));
}

/** كل ألواح المشروع، مجمّعة بالوحدة */
export function projectPanels(project) {
  const p = project || { units: [] };
  return (p.units || []).map((u) => {
    const t = TYPES[u.type] || TYPES.base;
    return {
      unit: u,
      label: t.label,
      wallId: u.wallId,
      panels: unitPanels(u, p),
    };
  });
}

/** ملخّص: عدد الألواح لكل مادة/سماكة + إجمالي مساحة اللوح */
export function panelsSummary(groups) {
  const map = new Map();
  let count = 0;
  let area = 0;
  for (const g of groups) {
    for (const x of g.panels) {
      count += x.qty;
      area += (x.len * x.wid * x.qty) / 10000; // م²
      const k = `${x.mat}|${x.thk}`;
      const r = map.get(k) || { mat: x.mat, thk: x.thk, qty: 0, area: 0 };
      r.qty += x.qty;
      r.area += (x.len * x.wid * x.qty) / 10000;
      map.set(k, r);
    }
  }
  return { rows: [...map.values()].map((r) => ({ ...r, area: Math.round(r.area * 100) / 100 })), count, area: Math.round(area * 100) / 100 };
}

/** أمتار شريط الحواف المطلوبة، مجمّعة بالمادة/السماكة/التشطيب */
export function edgeBandTotals(groups) {
  const map = new Map();
  for (const g of groups) {
    for (const x of g.panels) {
      const e = x.edges || [];
      const cm = (e[0] ? x.len : 0) + (e[1] ? x.len : 0) + (e[2] ? x.wid : 0) + (e[3] ? x.wid : 0);
      if (!cm) continue;
      const k = `${x.mat}|${x.thk}|${x.finish || ''}`;
      const r = map.get(k) || { mat: x.mat, thk: x.thk, finish: x.finish || '', meters: 0, pieces: 0, sides: 0 };
      r.meters += (cm * x.qty) / 100;
      r.pieces += x.qty;
      r.sides += e.filter(Boolean).length * x.qty;
      map.set(k, r);
    }
  }
  return [...map.values()].map((r) => ({ ...r, meters: Math.round(r.meters * 100) / 100 })).sort((a, b) => b.meters - a.meters);
}

/** قائمة ألواح مسطّحة بكود لكل لوح — المصدر الموحّد للقائمة والليبلات والماكينة */
export function panelList(project) {
  const groups = projectPanels(project);
  const rows = [];
  let n = 0;
  groups.forEach((g, ui) => {
    const unitCode = 'U' + String(ui + 1).padStart(2, '0');
    for (const x of g.panels) {
      n += 1;
      rows.push({ ...x, code: 'P' + String(n).padStart(3, '0'), unitCode, unitLabel: g.label, wall: g.wallId });
    }
  });
  return { rows, groups };
}
