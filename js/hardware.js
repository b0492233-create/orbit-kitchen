// الاكسسوار والحفر — حساب أعداد المفصلات والمسارات والمقابض وحوامل الرفوف لكل وحدة
import { TYPES } from './catalog.js';
import { doorLeaves } from './panels.js';
import { drawerRows } from './drawers.js';

/** عدد المفصلات حسب ارتفاع الباب (قاعدة صناعة) */
export function hingeCountFor(doorHeightCm) {
  const h = Number(doorHeightCm) || 0;
  if (h <= 90) return 2;
  if (h <= 160) return 3;
  if (h <= 200) return 4;
  return 5;
}

/** مواضع المفصلات على ارتفاع الباب (سم من أسفل الضلفة) */
export function hingePositions(doorHeightCm) {
  const h = Number(doorHeightCm) || 0;
  const n = hingeCountFor(h);
  if (n === 2) return [10, h - 10];
  if (n === 3) return [10, Math.round(h / 2), h - 10];
  if (n === 4) return [10, Math.round(h / 3), Math.round((2 * h) / 3), h - 10];
  return [10, Math.round(h / 4), Math.round(h / 2), Math.round((3 * h) / 4), h - 10];
}

const num = (v, d) => (Number(v) || d);

/**
 * اكسسوار وحدة واحدة.
 * @returns {{hinges:number,hingePos:number[],slides:number,handles:number,shelfPins:number,legs:number,notes:string[]}}
 */
export function unitHardware(u, project) {
  const t = TYPES[u && u.type] || TYPES.base;
  const H = num(u && u.height, t.height || 85);
  const W = num(u && u.width, 60);
  const leaves = doorLeaves(u);
  const drs = drawerRows(u, t, project || {});
  const notes = [];
  let hinges = 0;
  const positions = [];
  for (const lf of leaves) {
    const doorH = Math.max(10, H - 0.3);
    const n = hingeCountFor(doorH);
    hinges += n;
    if (!positions.length) positions.push(...hingePositions(doorH));
  }
  const slides = drs.length;                      // زوج مسار لكل درج
  const handles = leaves.length + drs.length;     // مقبض لكل ضلفة ولكل درج
  const shelves = (u && u.type === 'tall') ? 3 : (leaves.length || drs.length ? 1 : 0);
  const shelfPins = shelves * 4;
  const isFloor = u && !(u.type === 'wall' || u.type === 'cornerWall' || u.type === 'cornerWall45');
  const legs = isFloor ? 4 : 0;
  if (t.corner) notes.push('ركنة — راجع زوايا المفصلات على الطبيعة');
  if (u && u.glass) notes.push('باب زجاج — مفصلة زجاج خاصة');
  return { hinges, hingePos: positions, slides, handles, shelfPins, legs, shelves, notes };
}

/** إجمالي اكسسوار المشروع */
export function projectHardware(project) {
  const p = project || { units: [] };
  const rows = (p.units || []).map((u) => {
    const t = TYPES[u.type] || TYPES.base;
    return { unit: u, label: t.label, ...unitHardware(u, p) };
  });
  const sum = rows.reduce((a, r) => ({
    hinges: a.hinges + r.hinges,
    slides: a.slides + r.slides,
    handles: a.handles + r.handles,
    shelfPins: a.shelfPins + r.shelfPins,
    legs: a.legs + r.legs,
  }), { hinges: 0, slides: 0, handles: 0, shelfPins: 0, legs: 0 });
  return { rows, sum };
}

// ——— قواعد الحفر (مم) — قابلة للتعديل من مكان واحد ———
export const DRILL = {
  cupDia: 35,          // قطر كبس المفصلة
  cupFromEdge: 22.5,   // من حرف الضلفة الرأسي لمركز الكبس
  cupDepth: 13,        // عمق الكبس
  cupFromFace: 3,      // من وش الضلفة لمركز الكبس
  plateHoles: 2,       // ثقوب قاعدة المفصلة في جانب الوحدة
  slideHolesPerSide: 2,
  slideFromEnds: 37,   // من مقدمة/خلف جانب الدرج
  slideUp: 16,         // ارتفاع الثقب من قاع الدرج
  confirmat: { dia: 5, len: 50, fromEnds: 37, perJoint: 2 },
};

/** تفاصيل حفر وحدة واحدة: كبسات المفصلات + ثقوب المسارات + الكونفرماتيك */
export function unitDrilling(u, project) {
  const t = TYPES[u && u.type] || TYPES.base;
  const H = num(u && u.height, t.height || 85);
  const D = num(u && u.depth, t.depth || 60);
  const leaves = doorLeaves(u);
  const drs = drawerRows(u, t, project || {});
  const doorRows = leaves.map((lf, i) => {
    const doorH = Math.max(10, H - 0.3);
    return {
      leaf: i + 1,
      width: lf.w,
      height: Math.round(doorH * 10) / 10,
      hinges: hingePositions(doorH).map((y) => Math.round(y * 10) / 10),
      cupFromEdge: DRILL.cupFromEdge,
      cupFromFace: DRILL.cupFromFace,
      cupDia: DRILL.cupDia,
      cupDepth: DRILL.cupDepth,
      plateHoles: DRILL.plateHoles,
    };
  });
  const drawerRowsD = drs.map((r, i) => ({
    index: i + 1,
    frontH: Math.round(r.h * 10) / 10,
    slideLen: Math.round(Math.min(D - 4, 50)),
    holes: DRILL.slideHolesPerSide,
    fromEnds: DRILL.slideFromEnds,
    up: DRILL.slideUp,
  }));
  const joints = leaves.length || drs.length || true ? [
    { name: 'جانب × أرضية', count: 2 * DRILL.confirmat.perJoint },
    { name: 'جانب × سقف/عارضة', count: 2 * DRILL.confirmat.perJoint },
  ] : [];
  return { doorRows, drawerRows: drawerRowsD, joints, confirmat: DRILL.confirmat };
}
