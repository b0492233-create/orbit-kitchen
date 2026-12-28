// طباعة هندسية متجهات (SVG) — مقياس مضمون على أي طابعة لأن الوحدات مليمتر حقيقية.
import { TYPES, DECOR, decorDef, powerSockets } from './catalog.js';
import { unitCorners } from './geometry.js';

const SYM_COLOR = { socket: '#c0392b', water: '#1f6fb2', gas: '#c9a227', switch: '#2f8f4e' };
const SYM_LABEL = { socket: 'كهرباء', water: 'مياه', gas: 'غاز', switch: 'مفتاح' };

// مفتاح الألوان (legend) — بيتحط أسفل الورقة في إطار العنوان
export function legendHTML(project, lang) {
  const items = Object.keys(SYM_COLOR).map(t =>
    `<span style="display:inline-flex;align-items:center;gap:3px;margin-inline-end:8px"><span style="width:4mm;height:4mm;border:0.35mm solid ${SYM_COLOR[t]};background:#fff;border-radius:50%;display:inline-block;position:relative"><span style="position:absolute;inset:1.1mm;background:${SYM_COLOR[t]};border-radius:50%;display:block"></span></span><span style="font-size:8pt;color:#222">${SYM_LABEL[t]}</span></span>`).join('');
  // رموز الأجهزة والقطع المستخدمة في المشروع
  const used = new Map();
  for (const d of (project && project.decor) || []) {
    const def = DECOR[d.type];
    if (!def) continue;
    used.set(d.type, def);
  }
  const decItems = [...used.values()].map(def =>
    `<span style="display:inline-flex;align-items:center;gap:3px;margin-inline-end:8px"><span style="width:4mm;height:3mm;border:0.35mm solid #5b6470;background:${def.color};display:inline-block"></span><span style="font-size:8pt;color:#222">${def.label}</span></span>`).join('');
  return `<div style="margin-top:1.2mm;display:flex;flex-wrap:wrap;align-items:center">${items}</div>`
    + (decItems ? `<div style="margin-top:1mm;display:flex;flex-wrap:wrap;align-items:center"><span style="font-size:8pt;color:#444;margin-inline-end:6px">الأجهزة والقطع:</span>${decItems}</div>` : '');
}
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
  const margin = 14; // سم حول الرسم
  const pad = (7 + (3.6 / k) * 2.2);  // مساحة إضافية للمقاسات اللي بره الحدود
  const viewW = bb.w + margin * 2, viewH = bb.h + margin * 2;
  const drawWmm = (viewW + pad * 2) * k, drawHmm = (viewH + pad * 2) * k;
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
    if (u.type === 'base') {
      const wc = unitCorners(wall, u), ins = 6;
      const quad = [wc[2], wc[3], { x: wc[3].x - wall.normal.x * ins, y: wc[3].y - wall.normal.y * ins }, { x: wc[2].x - wall.normal.x * ins, y: wc[2].y - wall.normal.y * ins }]
        .map(q => `${(q.x - bb.minX + margin).toFixed(2)},${(q.y - bb.minY + margin).toFixed(2)}`).join(' ');
      parts.push(`<polygon points="${quad}" fill="${(project.settings && project.settings.topColor) || '#3d3831'}" fill-opacity="0.92"/>`);
    }
  }
  // الديكور
  for (const d of (project.decor || [])) {
    const def = decorDef(d); const wall = geo.walls.find(x => x.id === d.wallId);
    if (!def || !wall) continue;
    const c = { x: wall.a.x + wall.dir.x * (d.offset + def.w / 2) + wall.normal.x * (def.d / 2), y: wall.a.y + wall.dir.y * (d.offset + def.w / 2) + wall.normal.y * (def.d / 2) };
    const lblTxt = def.label || '';
    const fsFit = Math.min(3.0 / k, (def.w * 0.9) / Math.max(3, lblTxt.length * 0.62));
    const fsLbl = fsFit.toFixed(2);
    parts.push(`<g transform="translate(${(c.x - bb.minX + margin).toFixed(2)} ${(c.y - bb.minY + margin).toFixed(2)}) rotate(${Number(d.rot) || 0})"><rect x="${-def.w / 2}" y="${-def.d / 2}" width="${def.w}" height="${def.d}" fill="${def.color || '#cfd4da'}" fill-opacity="0.92" stroke="#5b6470" stroke-width="0.5"/>`
      + (def.w > 22 ? `<text x="0" y="${(Number(fsLbl) * 0.36).toFixed(2)}" font-size="${fsLbl}" text-anchor="middle" fill="#243040">${esc(lblTxt)}</text>` : '')
      + `</g>`);
  }
  // رموز كهرباء/سباكة/غاز — ألوان متمايزة
  for (const sy of (project.symbols || [])) {
    const wall = geo.walls.find(x => x.id === sy.wallId);
    if (!wall) continue;
    const px = wall.a.x + wall.dir.x * (Number(sy.offset) || 0) + wall.normal.x * 4;
    const py = wall.a.y + wall.dir.y * (Number(sy.offset) || 0) + wall.normal.y * 4;
    const col = SYM_COLOR[sy.type] || '#c0392b';
    const X = (px - bb.minX + margin).toFixed(2), Y = (py - bb.minY + margin).toFixed(2);
    const r1 = (3.0 / k), r2 = (1.3 / k), sw = (0.45 / k);
    parts.push(`<g transform="translate(${X} ${Y})"><circle r="${r1.toFixed(2)}" fill="#fff" stroke="${col}" stroke-width="${sw.toFixed(2)}"/><circle r="${r2.toFixed(2)}" fill="${col}"/></g>`);
  }

  // مآخذ الكهرباء المطلوبة للأجهزة (محسوبة من الأجهزة)
  for (const ps of powerSockets(project)) {
    const wall = geo.walls.find(x => x.id === ps.wallId);
    if (!wall) continue;
    const px = wall.a.x + wall.dir.x * ps.offset + wall.normal.x * 4;
    const py = wall.a.y + wall.dir.y * ps.offset + wall.normal.y * 4;
    const col = '#c0392b', r1 = (3.0 / k), r2 = (1.3 / k), sw = (0.45 / k);
    parts.push(`<g transform="translate(${(px - bb.minX + margin).toFixed(2)} ${(py - bb.minY + margin).toFixed(2)})"><circle r="${r1.toFixed(2)}" fill="#fff" stroke="${col}" stroke-width="${sw.toFixed(2)}"/><circle r="${r2.toFixed(2)}" fill="${col}"/></g>`);
  }

  // المقاسات — كل مقاس مرة واحدة، بره الحيطة، بخط مقروء من متر
  const cx = bb.minX + bb.w / 2, cy = bb.minY + bb.h / 2;
  const fsDim = (3.6 / k).toFixed(2);      // ٣.٦ مم على الورق
  const fsBig = (4.0 / k).toFixed(2);
  const drawn = new Set();
  for (const w of geo.walls) {
    const len = Math.round(w.len);
    if (!len || drawn.has(len)) continue;   // مفيش تكرار
    drawn.add(len);
    const mx = (w.a.x + w.b.x) / 2, my = (w.a.y + w.b.y) / 2;
    let nx = w.normal ? w.normal.x : 0, ny = w.normal ? w.normal.y : 0;
    if (!nx && !ny) { const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, L = Math.hypot(dx, dy) || 1; nx = dy / L; ny = -dx / L; }
    if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }   // بره الغرفة
    const off = 5.5 + Number(fsDim) * 1.75;   // بره الحيطة بمسافة تكفي نص الخط
    const X = (mx + nx * off - bb.minX + margin).toFixed(2);
    const Y = (my + ny * off - bb.minY + margin + Number(fsDim) * 0.36).toFixed(2);
    parts.push(`<text x="${X}" y="${Y}" font-size="${fsDim}" font-weight="600" text-anchor="middle" fill="#1f2933" stroke="#fff" stroke-width="${(0.6 / k).toFixed(2)}" paint-order="stroke">${len}</text>`);
  }
  // المقاس الكلي (مرة واحدة، بعيد بره الرسم)
  const wLen = Math.round(bb.w), hLen = Math.round(bb.h);
  const dimY = bb.h + margin + 13;
  if (!drawn.has(wLen)) {
    parts.push(`<line x1="${margin}" y1="${dimY}" x2="${margin + bb.w}" y2="${dimY}" stroke="#b96a2c" stroke-width="${(0.35 / k).toFixed(2)}"/>`);
    parts.push(`<text x="${margin + bb.w / 2}" y="${(dimY - 1.5).toFixed(2)}" font-size="${fsBig}" text-anchor="middle" fill="#b96a2c">${wLen}</text>`);
  }
  if (!drawn.has(hLen)) {
    const lx = margin - 12;
    parts.push(`<line x1="${lx}" y1="${margin}" x2="${lx}" y2="${margin + bb.h}" stroke="#b96a2c" stroke-width="${(0.35 / k).toFixed(2)}"/>`);
    parts.push(`<text x="${(lx - 1.6).toFixed(2)}" y="${margin + bb.h / 2}" font-size="${fsBig}" text-anchor="middle" fill="#b96a2c" transform="rotate(-90 ${(lx - 1.6).toFixed(2)} ${margin + bb.h / 2})">${hLen}</text>`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${drawWmm.toFixed(1)}mm" height="${drawHmm.toFixed(1)}mm" viewBox="${(-pad).toFixed(1)} ${(-pad).toFixed(1)} ${(viewW + pad * 2).toFixed(1)} ${(viewH + pad * 2).toFixed(1)}" style="display:block">
  <rect x="${(-pad).toFixed(1)}" y="${(-pad).toFixed(1)}" width="100%" height="100%" fill="#fff"/>
  <g font-family="system-ui,sans-serif">${parts.join('\n')}</g>
</svg>`;
  return { svg, drawWmm, drawHmm };
}

export function elevationSVG(project, geo, wall, { paper, scale }) {
  const k = 10 / scale;
  const H = project.room.height || 270;
  const margin = 14;
  const fsD0 = 3.6 / k;
  const padL = fsD0 * 2.2, padB = fsD0 * 2.4;
  const viewW = wall.len + margin * 2 + padL, viewH = H + margin * 2 + padB;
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
    if (u.type === 'base') {
      parts.push(`<rect x="${X(u.offset)}" y="${Y(yB + h + 4)}" width="${u.width}" height="5" fill="${(project.settings && project.settings.topColor) || '#3d3831'}" stroke="#5b4a38" stroke-width="0.45"/>`);
    }
  }
  for (const o of project.openings.filter(o => o.wallId === wall.id)) {
    const yb = Number(o.sill) || 0, oh = Number(o.height) || 120;
    parts.push(`<rect x="${X(o.offset)}" y="${Y(yb + oh)}" width="${o.width}" height="${oh}" fill="#eaf1f7" stroke="#3c4a58" stroke-width="0.7"/>`);
  }
  // الأجهزة والقطع على الحيطة (بأبعادها وارتفاعها)
  for (const d of (project.decor || []).filter(d => d.wallId === wall.id)) {
    const def = decorDef(d);
    if (!def) continue;
    const yB = def.y == null ? (d.type === 'sink' ? 85 : d.type === 'hob' ? 85 : 0) : def.y;
    const hh = Number(def.h) || 40;
    parts.push(`<rect x="${X(Number(d.offset) || 0)}" y="${Y(yB + hh)}" width="${def.w}" height="${hh}" fill="${def.color || '#cfd4da'}" fill-opacity="0.95" stroke="#5b6470" stroke-width="0.55"/>`);
    const lblTxt = def.label || '';
    const fsD = Math.min(3.0 / k, (def.w * 0.9) / Math.max(3, lblTxt.length * 0.62)).toFixed(2);
    if (def.w > 22) parts.push(`<text x="${(Number(d.offset) + def.w / 2 + margin).toFixed(2)}" y="${Y(yB + hh / 2)}" font-size="${fsD}" text-anchor="middle" fill="#243040" stroke="#fff" stroke-width="${(0.4 / k).toFixed(2)}" paint-order="stroke">${esc(lblTxt)}</text>`);
  }
  // المقاسات — الطول الكلي والارتفاع الكلي وعرض كل وحدة
  const fsDim = 3.6 / k, fsSm = 3.0 / k, sw = 0.35 / k;
  const dimY = H + margin + 12;
  parts.push(`<line x1="${X(0)}" y1="${dimY.toFixed(2)}" x2="${X(wall.len)}" y2="${dimY.toFixed(2)}" stroke="#b96a2c" stroke-width="${sw.toFixed(2)}"/>`);
  parts.push(`<line x1="${X(0)}" y1="${(dimY - 2).toFixed(2)}" x2="${X(0)}" y2="${(dimY + 2).toFixed(2)}" stroke="#b96a2c" stroke-width="${sw.toFixed(2)}"/>`);
  parts.push(`<line x1="${X(wall.len)}" y1="${(dimY - 2).toFixed(2)}" x2="${X(wall.len)}" y2="${(dimY + 2).toFixed(2)}" stroke="#b96a2c" stroke-width="${sw.toFixed(2)}"/>`);
  parts.push(`<text x="${(margin + wall.len / 2).toFixed(2)}" y="${(dimY + fsDim * 1.35).toFixed(2)}" font-size="${fsDim.toFixed(2)}" font-weight="600" text-anchor="middle" fill="#b96a2c">${Math.round(wall.len)}</text>`);
  const lx = margin - 9;
  parts.push(`<line x1="${lx.toFixed(2)}" y1="${Y(0)}" x2="${lx.toFixed(2)}" y2="${Y(H)}" stroke="#b96a2c" stroke-width="${sw.toFixed(2)}"/>`);
  parts.push(`<text x="${(lx - fsDim * 0.55).toFixed(2)}" y="${Y(H / 2)}" font-size="${fsDim.toFixed(2)}" font-weight="600" text-anchor="middle" fill="#b96a2c" transform="rotate(-90 ${(lx - fsDim * 0.55).toFixed(2)} ${Y(H / 2)})">${Math.round(H)}</text>`);
  for (const u of project.units.filter(u => u.wallId === wall.id)) {
    if (Number(u.width) < 45) continue;
    const yB = (u.type === 'wall' ? 145 : 0) + (Number(u.dy) || 0);
    const h = u.type === 'wall' ? (TYPES[u.type] ? TYPES[u.type].height : 145) : (Number(u.height) || (TYPES[u.type] ? TYPES[u.type].height : 90));
    parts.push(`<text x="${(u.offset + u.width / 2 + margin).toFixed(2)}" y="${(Number(Y(yB + h)) - fsSm * 0.5).toFixed(2)}" font-size="${fsSm.toFixed(2)}" text-anchor="middle" fill="#33415c" stroke="#fff" stroke-width="${(0.45 / k).toFixed(2)}" paint-order="stroke">${Math.round(u.width)}</text>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${drawWmm.toFixed(1)}mm" height="${drawHmm.toFixed(1)}mm" viewBox="${(-padL).toFixed(1)} 0 ${viewW.toFixed(1)} ${viewH.toFixed(1)}" style="display:block">
  <rect x="${(-padL).toFixed(1)}" y="0" width="100%" height="100%" fill="#fff"/>
  <g font-family="system-ui,sans-serif">${parts.join('\n')}</g>
</svg>`;
  return { svg, drawWmm, drawHmm };
}
