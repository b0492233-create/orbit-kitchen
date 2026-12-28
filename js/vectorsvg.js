// طباعة هندسية متجهات (SVG) — مقياس مضمون على أي طابعة لأن الوحدات مليمتر حقيقية.
import { TYPES, DECOR } from './catalog.js';
import { unitCorners } from './geometry.js';

const SYM_COLOR = { socket: '#c0392b', water: '#1f6fb2', gas: '#c9a227', switch: '#2f8f4e' };
const SYM_LABEL = { socket: 'كهرباء', water: 'مياه', gas: 'غاز', switch: 'مفتاح' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function bboxOf(geo) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const w of geo.walls) {
    for (const p of [w.a, w.b]) {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    }
  }
  if (!isFinite(minX)) return { minX: 0, minY: 0, w: 100, h: 100 };
  return { minX, minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
}

// إطار عنوان + حدود الورقة
function sheet(paper, inner) {
  const m = 12, titleH = 26;
  const title = `
  <g font-family="system-ui,sans-serif">
    <rect x="${m}" y="${paper.h - m - titleH}" width="${paper.w - 2 * m}" height="${titleH}" fill="none" stroke="#333" stroke-width="0.35"/>
    <line x1="${m + 120}" y1="${paper.h - m - titleH}" x2="${m + 120}" y2="${paper.h - m}" stroke="#333" stroke-width="0.35"/>
    <text x="${m + 3}" y="${paper.h - m - titleH + 7}" font-size="4.2" fill="#111">أوربت كيتشن — Orbit Kitchen</text>
    <text x="${m + 3}" y="${paper.h - m - titleH + 14}" font-size="3.4" fill="#444">رسم هندسي بمقياس — Scale drawing</text>
    <text x="${m + 3}" y="${paper.h - m - titleH + 21}" font-size="3.2" fill="#666">${esc(new Date().toLocaleDateString('ar-EG'))}</text>
  </g>`;
  return { m, titleH, title };
}

export function planSVG(project, geo, { paper, scale, lang }) {
  const k = 10 / scale; // مم لكل سم
  const bb = bboxOf(geo);
  const margin = 18; // سم حول الرسم
  const viewW = bb.w + margin * 2, viewH = bb.h + margin * 2;
  const drawWmm = viewW * k, drawHmm = viewH * k;
  const parts = [];

  // الحيطان
  for (const w of geo.walls) {
    parts.push(`<line x1="${(w.a.x - bb.minX + margin).toFixed(2)}" y1="${(w.a.y - bb.minY + margin).toFixed(2)}" x2="${(w.b.x - bb.minX + margin).toFixed(2)}" y2="${(w.b.y - bb.minY + margin).toFixed(2)}" stroke="#2f3a46" stroke-width="10" stroke-linecap="square"/>`);
  }
  // الوحدات
  for (const u of project.units) {
    const wall = geo.walls.find(x => x.id === u.wallId);
    if (!wall) continue;
    const t = TYPES[u.type] || TYPES.base;
    const pts = unitCorners(wall, u).map(p => `${(p.x - bb.minX + margin).toFixed(2)},${(p.y - bb.minY + margin).toFixed(2)}`).join(' ');
    parts.push(`<polygon points="${pts}" fill="${u.color || t.color}" fill-opacity="${u.type === 'wall' ? 0.55 : 0.9}" stroke="#5b4a38" stroke-width="0.6"${u.type === 'wall' ? ' stroke-dasharray="4 3"' : ''}/>`);
  }
  // الديكور
  for (const d of (project.decor || [])) {
    const def = DECOR[d.type]; const wall = geo.walls.find(x => x.id === d.wallId);
    if (!def || !wall) continue;
    const c = { x: wall.a.x + wall.dir.x * (d.offset + def.w / 2) + wall.normal.x * (def.d / 2), y: wall.a.y + wall.dir.y * (d.offset + def.w / 2) + wall.normal.y * (def.d / 2) };
    parts.push(`<g transform="translate(${(c.x - bb.minX + margin).toFixed(2)} ${(c.y - bb.minY + margin).toFixed(2)}) rotate(${Number(d.rot) || 0})"><rect x="${-def.w / 2}" y="${-def.d / 2}" width="${def.w}" height="${def.d}" fill="#cfd4da" fill-opacity="0.9" stroke="#6a7178" stroke-width="0.5"/></g>`);
  }
  // رموز كهرباء/سباكة/غاز — ألوان متمايزة
  for (const sy of (project.symbols || [])) {
    const wall = geo.walls.find(x => x.id === sy.wallId);
    if (!wall) continue;
    const px = wall.a.x + wall.dir.x * (Number(sy.offset) || 0) + wall.normal.x * 4;
    const py = wall.a.y + wall.dir.y * (Number(sy.offset) || 0) + wall.normal.y * 4;
    const col = SYM_COLOR[sy.type] || '#c0392b';
    const X = (px - bb.minX + margin).toFixed(2), Y = (py - bb.minY + margin).toFixed(2);
    parts.push(`<g transform="translate(${X} ${Y})"><circle r="6" fill="#fff" stroke="${col}" stroke-width="1.2"/><circle r="2.6" fill="${col}"/><text x="8" y="2.2" font-size="5" fill="${col}">${esc(SYM_LABEL[sy.type] || '')}</text></g>`);
  }

  // المقاسات
  // مقاسات الحيطان
  for (const w of geo.walls) {
    const mx = ((w.a.x + w.b.x) / 2 - bb.minX + margin), my = ((w.a.y + w.b.y) / 2 - bb.minY + margin);
    const nx = w.normal ? w.normal.x : 0, ny = w.normal ? w.normal.y : 0;
    parts.push(`<text x="${(mx + nx * 9).toFixed(2)}" y="${(my + ny * 9).toFixed(2)}" font-size="5.4" text-anchor="middle" fill="#334">${Math.round(w.len)}</text>`);
  }
  const dimY = bb.h + margin + 8;
  parts.push(`<line x1="${margin}" y1="${dimY}" x2="${margin + bb.w}" y2="${dimY}" stroke="#b96a2c" stroke-width="0.5"/>`);
  parts.push(`<text x="${margin + bb.w / 2}" y="${dimY - 2}" font-size="6" text-anchor="middle" fill="#b96a2c">${Math.round(bb.w)} cm</text>`);
  parts.push(`<line x1="${margin - 8}" y1="${margin}" x2="${margin - 8}" y2="${margin + bb.h}" stroke="#b96a2c" stroke-width="0.5"/>`);
  parts.push(`<text x="${margin - 10}" y="${margin + bb.h / 2}" font-size="6" text-anchor="middle" fill="#b96a2c" transform="rotate(-90 ${margin - 10} ${margin + bb.h / 2})">${Math.round(bb.h)} cm</text>`);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${drawWmm.toFixed(1)}mm" height="${drawHmm.toFixed(1)}mm" viewBox="0 0 ${viewW.toFixed(1)} ${viewH.toFixed(1)}" style="display:block">
  <rect width="100%" height="100%" fill="#fff"/>
  <g font-family="system-ui,sans-serif">${parts.join('\n')}</g>
</svg>`;
  return { svg, drawWmm, drawHmm };
}

export function elevationSVG(project, geo, wall, { paper, scale }) {
  const k = 10 / scale;
  const H = project.room.height || 270;
  const margin = 18;
  const viewW = wall.len + margin * 2, viewH = H + margin * 2;
  const drawWmm = viewW * k, drawHmm = viewH * k;
  const parts = [];
  const X = (t) => (t + margin).toFixed(2);
  const Y = (y) => (H - y + margin).toFixed(2);
  parts.push(`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(wall.len)}" y2="${Y(0)}" stroke="#2f3a46" stroke-width="2"/>`);
  parts.push(`<line x1="${X(0)}" y1="${Y(H)}" x2="${X(wall.len)}" y2="${Y(H)}" stroke="#2f3a46" stroke-width="1.2"/>`);
  parts.push(`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(0)}" y2="${Y(H)}" stroke="#2f3a46" stroke-width="1.2"/>`);
  parts.push(`<line x1="${X(wall.len)}" y1="${Y(0)}" x2="${X(wall.len)}" y2="${Y(H)}" stroke="#2f3a46" stroke-width="1.2"/>`);
  for (const u of project.units.filter(u => u.wallId === wall.id)) {
    const t = TYPES[u.type] || TYPES.base;
    const yB = (u.type === 'wall' ? 145 : 0) + (Number(u.dy) || 0);
    const h = u.type === 'wall' ? t.height : (Number(u.height) || t.height);
    parts.push(`<rect x="${X(u.offset)}" y="${Y(yB + h)}" width="${u.width}" height="${h}" fill="${u.color || t.color}" fill-opacity="0.9" stroke="#5b4a38" stroke-width="0.6"/>`);
  }
  for (const o of project.openings.filter(o => o.wallId === wall.id)) {
    const yb = Number(o.sill) || 0, oh = Number(o.height) || 120;
    parts.push(`<rect x="${X(o.offset)}" y="${Y(yb + oh)}" width="${o.width}" height="${oh}" fill="#eaf1f7" stroke="#3c4a58" stroke-width="0.7"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${drawWmm.toFixed(1)}mm" height="${drawHmm.toFixed(1)}mm" viewBox="0 0 ${viewW.toFixed(1)} ${viewH.toFixed(1)}" style="display:block">
  <rect width="100%" height="100%" fill="#fff"/>
  <g font-family="system-ui,sans-serif">${parts.join('\n')}</g>
</svg>`;
  return { svg, drawWmm, drawHmm };
}
