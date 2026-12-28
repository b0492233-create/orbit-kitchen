// قواعد الورشة — كل الأرقام اللي بتتحكم في تفكيك الألواح والحفر والرصّ
// القيم بالسنتيمتر إلا السماكات (مم) عشان تبقى زي كتالوج الخام.

export const SHEET_SIZES = [
  { key: '2440x1220', label: '2440×1220', w: 244, h: 122 },
  { key: '3050x1220', label: '3050×1220', w: 305, h: 122 },
  { key: '2800x2070', label: '2800×2070', w: 280, h: 207 },
];

export const ASSEMBLY = [
  { key: 'confirmat', label: 'كونفرماتيك' },
  { key: 'wood', label: 'خشب ومسامير' },
  { key: 'cam', label: 'كام وقفل' },
];

export const DEFAULT_WORKSHOP = {
  thk: { body: 18, front: 18, back: 6, drawer: 12 },      // مم
  sheet: { body: '2440x1220', back: '2440x1220' },
  kerf: 0.3,                                              // سم
  trim: 0.5,                                              // سم
  hinge: {
    dia: 35, edge: 22.5, depth: 13, fromFace: 3,
    table: [ { maxH: 90, count: 2 }, { maxH: 160, count: 3 }, { maxH: 200, count: 4 }, { maxH: 999, count: 5 } ],
  },
  slide: { fromBottom: 16, fromFront: 37, fromBack: 37, lenByDepth: [ { maxDepth: 45, len: 35 }, { maxDepth: 55, len: 45 }, { maxDepth: 65, len: 50 } ] },
  confirmat: { dia: 5, len: 50, fromEnds: 37, perJoint: 2 },
  assembly: 'confirmat',
  edge: { tape: 0.4, overhang: 0.1, defaults: { door: 'all', side: 'front', shelf: 'front', back: 'none' } },
};

const clone = (o) => JSON.parse(JSON.stringify(o));

export function getWorkshop(project) {
  const w = (project && project.settings && project.settings.workshop) || {};
  const d = clone(DEFAULT_WORKSHOP);
  return {
    ...d, ...w,
    thk: { ...d.thk, ...(w.thk || {}) },
    sheet: { ...d.sheet, ...(w.sheet || {}) },
    hinge: { ...d.hinge, ...(w.hinge || {}), table: (w.hinge && w.hinge.table) || d.hinge.table },
    slide: { ...d.slide, ...(w.slide || {}), lenByDepth: (w.slide && w.slide.lenByDepth) || d.slide.lenByDepth },
    confirmat: { ...d.confirmat, ...(w.confirmat || {}) },
    edge: { ...d.edge, ...(w.edge || {}) },
  };
}

export function setWorkshop(project, w) {
  project.settings = project.settings || {};
  project.settings.workshop = w;
}

export function resetWorkshop(project) {
  project.settings = project.settings || {};
  project.settings.workshop = clone(DEFAULT_WORKSHOP);
}

/** عدد المفصلات من جدول الورشة */
export function hingeCount(w, doorHeightCm) {
  const t = (w.hinge.table || []).slice().sort((a, b) => a.maxH - b.maxH);
  const h = Number(doorHeightCm) || 0;
  for (const row of t) if (h <= row.maxH) return row.count;
  return t.length ? t[t.length - 1].count : 3;
}

/** طول المسار المناسب لعمق الدرج */
export function slideLen(w, drawerDepthCm) {
  const t = (w.slide.lenByDepth || []).slice().sort((a, b) => a.maxDepth - b.maxDepth);
  for (const row of t) if (Number(drawerDepthCm) <= row.maxDepth) return row.len;
  return t.length ? t[t.length - 1].len : 45;
}

export function sheetOf(w, kind) {
  const key = (w.sheet && w.sheet[kind]) || '2440x1220';
  return SHEET_SIZES.find((s) => s.key === key) || SHEET_SIZES[0];
}
