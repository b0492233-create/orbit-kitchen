// طباعة هندسية متجهات (SVG) — مقياس مضمون على أي طابعة لأن الوحدات مليمتر حقيقية.
import { doorLeaves, handleSpec } from './panels-feat6.js';
import { resolveColor } from './colors.js';
import { TYPES, DECOR, decorDef, powerSockets } from './catalog.js';
import { drawerRows } from './drawers.js';
import { unitCorners } from './geometry.js';
const isWallUnit = (u) => u && (u.type === 'wall' || u.type === 'cornerWall' || u.type === 'cornerWall45');

const SYM_COLOR = { socket: '#c0392b', water: '#1f6fb2', gas: '#c9a227', switch: '#2f8f4e' };
const SYM_LABEL = { socket: 'كهرباء', water: 'مياه', gas: 'غاز', switch: 'مفتاح' };

// مفتاح الألوان (legend) — بيتحط أسفل الورقة في إطار العنوان
// رمز مختلف لكل نوع جهاز — شكل مش لون بس، عشان يتفرق في الأبيض والأسود
function decorGlyph(def) {
  const c = def.color || '#cfd4da';
  const st = 'stroke="#1B1F24" stroke-width="0.35"';
  const inner = {
    fridge: '<line x1="2.6" y1="0.35" x2="2.6" y2="3.65"/><line x1="2.6" y1="1.9" x2="5.65" y2="1.9"/>',
    freezer: '<line x1="0.35" y1="1.6" x2="5.65" y2="1.6"/><line x1="3" y1="1.6" x2="3" y2="3.65"/>',
    ovenBuilt: '<line x1="0.35" y1="1.2" x2="5.65" y2="1.2"/><line x1="0.35" y1="2.4" x2="5.65" y2="2.4"/><line x1="2.6" y1="1.2" x2="2.6" y2="3.65"/>',
    ovenFree: '<circle cx="3" cy="2.4" r="0.9"/><line x1="0.35" y1="1.2" x2="5.65" y2="1.2"/>',
    microwave: '<line x1="0.35" y1="1.4" x2="5.65" y2="1.4"/><line x1="1.2" y1="1.4" x2="4.8" y2="3.65"/>',
    dishwasher: '<circle cx="1.4" cy="2.5" r="0.42"/><circle cx="3" cy="2.5" r="0.42"/><circle cx="4.6" cy="2.5" r="0.42"/><line x1="0.35" y1="1.3" x2="5.65" y2="1.3"/>',
    washer: '<circle cx="3" cy="2.4" r="1.05"/><line x1="0.35" y1="1.15" x2="5.65" y2="1.15"/>',
    heater: '<path d="M1.3 1.6 q0.9 0.6 0 1.2 q-0.9 0.6 0 1.2"/><path d="M4.7 1.6 q-0.9 0.6 0 1.2 q0.9 0.6 0 1.2"/>',
    hood: '<path d="M1.2 0.5 L4.8 0.5 L5.6 3.5 L0.4 3.5 Z"/>',
    sink: '<rect x="1" y="1.1" width="4" height="1.8" rx="0.3"/>',
    hob: '<circle cx="1.7" cy="1.4" r="0.5"/><circle cx="4.3" cy="1.4" r="0.5"/><circle cx="1.7" cy="2.9" r="0.5"/><circle cx="4.3" cy="2.9" r="0.5"/>',
    table: '<line x1="0.4" y1="2" x2="5.6" y2="2"/><line x1="1" y1="2" x2="1" y2="3.6"/><line x1="5" y1="2" x2="5" y2="3.6"/>',
    chair: '<rect x="1.2" y="1.4" width="3.6" height="1.2" rx="0.3"/><line x1="1.2" y1="2.6" x2="1.2" y2="3.5"/><line x1="4.8" y1="2.6" x2="4.8" y2="3.5"/>',
    radiator: '<line x1="1" y1="0.7" x2="1" y2="3.3"/><line x1="2.2" y1="0.7" x2="2.2" y2="3.3"/><line x1="3.4" y1="0.7" x2="3.4" y2="3.3"/><line x1="4.6" y1="0.7" x2="4.6" y2="3.3"/>',
  }[def.key] || '<line x1="0.6" y1="3.2" x2="5.4" y2="0.8"/>';
  return `<svg width="6mm" height="4mm" viewBox="0 0 6 4" style="vertical-align:middle"><rect x="0.2" y="0.2" width="5.6" height="3.6" fill="${c}" fill-opacity="0.85" ${st}/>${inner.replace(/<(line|circle|path|rect)/g, m => m.replace(/stroke/g,'stroke'))}</svg>`;
}

// مفتاح الألوان (legend) — بيتحط أسفل الورقة في إطار العنوان
export function legendHTML(project, lang) {
  const items = Object.keys(SYM_COLOR).map(t =>
    `<span style="display:inline-flex;align-items:center;gap:3px;margin-inline-end:8px"><span style="width:4mm;height:4mm;border:0.35mm solid ${SYM_COLOR[t]};background:#fff;border-radius:50%;display:inline-block;position:relative"><span style="position:absolute;inset:1.1mm;background:${SYM_COLOR[t]};border-radius:50%;display:block"></span></span><span style="font-size:8pt;color:#222">${SYM_LABEL[t]}</span></span>`).join('');
  const used = new Map();
  for (const d of (project && project.decor) || []) {
    const def = decorDef(d);
    if (!def) continue;
    used.set(d.type, def);
  }
  const decItems = [...used.values()].map(def =>
    `<span style="display:inline-flex;align-items:center;gap:3px;margin:0 0 0.8mm 0;min-width:30mm;white-space:nowrap">${decorGlyph(def)}<span style="font-size:8.5pt;color:#111">${def.label}</span></span>`).join('');
  const row1 = `<div style="margin-top:1.2mm;display:flex;flex-wrap:wrap;align-items:center"><span style="font-size:8.5pt;color:#444;margin-inline-end:6px">الرموز:</span>${items}</div>`;
  const row2 = decItems ? `<div style="margin-top:1mm;display:flex;flex-wrap:wrap;align-items:center"><span style="font-size:8.5pt;color:#444;margin-inline-end:6px">الأجهزة والقطع:</span>${decItems}</div>` : '';
  return row1 + row2;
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
    <text x="${m + 3}" y="${paper.h - m - titleH + 21}" font-size="3.2" fill="#666">${esc(new Date().toLocaleDateString('ar-EG-u-nu-latn'))}</text>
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
  // فتحات (أبواب/شبابيك) — فتح في الحيطة + إطار + قوس الباب
  {
    const WT = Number(project.settings && project.settings.wallThickness) || 10;
    for (const o of (project.openings || [])) {
      const wall = geo.walls.find(x => x.id === o.wallId);
      if (!wall || !(Number(o.width) > 0)) continue;
      const L = Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y) || 1;
      const dir = wall.dir || { x: (wall.b.x - wall.a.x) / L, y: (wall.b.y - wall.a.y) / L };
      let nx = wall.normal ? wall.normal.x : 0, ny = wall.normal ? wall.normal.y : 0;
      if (!nx && !ny) { nx = (wall.b.y - wall.a.y) / L; ny = -(wall.b.x - wall.a.x) / L; }
      const P = (t) => ({ x: wall.a.x + dir.x * t - bb.minX + margin, y: wall.a.y + dir.y * t - bb.minY + margin });
      const t0 = Number(o.offset) || 0, wd = Number(o.width);
      const p1 = P(t0), p2 = P(t0 + wd);
      parts.push(`<line x1="${p1.x.toFixed(2)}" y1="${p1.y.toFixed(2)}" x2="${p2.x.toFixed(2)}" y2="${p2.y.toFixed(2)}" stroke="#ffffff" stroke-width="${WT}" stroke-linecap="butt"/>`);
      const half = WT / 2;
      const col = o.type === 'door' ? '#8a6a4a' : '#6E7681';
      const a1 = { x: p1.x + nx * half, y: p1.y + ny * half }, a2 = { x: p2.x + nx * half, y: p2.y + ny * half };
      const b1 = { x: p1.x - nx * half, y: p1.y - ny * half }, b2 = { x: p2.x - nx * half, y: p2.y - ny * half };
      parts.push(`<line x1="${a1.x.toFixed(2)}" y1="${a1.y.toFixed(2)}" x2="${a2.x.toFixed(2)}" y2="${a2.y.toFixed(2)}" stroke="${col}" stroke-width="0.35"/>`);
      parts.push(`<line x1="${b1.x.toFixed(2)}" y1="${b1.y.toFixed(2)}" x2="${b2.x.toFixed(2)}" y2="${b2.y.toFixed(2)}" stroke="${col}" stroke-width="0.35"/>`);
      if (o.type === 'window') {
        parts.push(`<line x1="${((a1.x + b1.x) / 2).toFixed(2)}" y1="${((a1.y + b1.y) / 2).toFixed(2)}" x2="${((a2.x + b2.x) / 2).toFixed(2)}" y2="${((a2.y + b2.y) / 2).toFixed(2)}" stroke="${col}" stroke-width="0.3" stroke-dasharray="2 1.4"/>`);
      } else if (o.type === 'door') {
        const hinge = b1;
        const end = { x: hinge.x + nx * wd, y: hinge.y + ny * wd };
        parts.push(`<path d="M ${(hinge.x + dir.x * wd).toFixed(2)} ${(hinge.y + dir.y * wd).toFixed(2)} A ${wd.toFixed(1)} ${wd.toFixed(1)} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}" fill="none" stroke="${col}" stroke-width="0.3" stroke-dasharray="2 1.4"/>`);
      }
    }
  }

  // الوحدات
  for (const u of project.units) {
    const wall = geo.walls.find(x => x.id === u.wallId);
    if (!wall) continue;
    const t = TYPES[u.type] || TYPES.base;
    const pts = unitCorners(wall, u).map(p => `${(p.x - bb.minX + margin).toFixed(2)},${(p.y - bb.minY + margin).toFixed(2)}`).join(' ');
    parts.push(`<polygon points="${pts}" fill="${resolveColor(project, u, 'body')}" fill-opacity="${isWallUnit(u) ? 0.55 : 0.9}" stroke="#5b4a38" stroke-width="0.6"${isWallUnit(u) ? ' stroke-dasharray="4 3"' : ''}/>`);
    if (u.type === 'base') {
      const wc = unitCorners(wall, u), ins = 6;
      const quad = [wc[2], wc[3], { x: wc[3].x - wall.normal.x * ins, y: wc[3].y - wall.normal.y * ins }, { x: wc[2].x - wall.normal.x * ins, y: wc[2].y - wall.normal.y * ins }]
        .map(q => `${(q.x - bb.minX + margin).toFixed(2)},${(q.y - bb.minY + margin).toFixed(2)}`).join(' ');
      parts.push(`<polygon points="${quad}" fill="${(project.settings && project.settings.topColor) || '#3d3831'}" fill-opacity="0.92"/>`);
    }
  }
  // الديكور
  let labelStep = 0;
  for (const d of (project.decor || [])) {
    const def = decorDef(d); const wall = geo.walls.find(x => x.id === d.wallId);
    if (!def || !wall) continue;
    const c = { x: wall.a.x + wall.dir.x * (d.offset + def.w / 2) + wall.normal.x * (def.d / 2), y: wall.a.y + wall.dir.y * (d.offset + def.w / 2) + wall.normal.y * (def.d / 2) };
    const lblTxt = def.label || '';
    const fsFit = Math.min(3.0 / k, (def.w * 0.9) / Math.max(3, lblTxt.length * 0.62));
    const fsLbl = fsFit.toFixed(2);
    const fsMin = 1.35 / k;              // أصغر حجم مقروء على الورق
    const fsUse = Math.max(fsMin, fsFit);
    const fitsInside = fsUse <= fsFit + 1e-6;
    parts.push(`<g transform="translate(${(c.x - bb.minX + margin).toFixed(2)} ${(c.y - bb.minY + margin).toFixed(2)}) rotate(${Number(d.rot) || 0})"><rect x="${-def.w / 2}" y="${-def.d / 2}" width="${def.w}" height="${def.d}" fill="${def.color || '#cfd4da'}" fill-opacity="0.92" stroke="#5b6470" stroke-width="0.5"/>`
      + `<text x="0" y="${(fsUse * 0.36).toFixed(2)}" font-size="${fsUse.toFixed(2)}" text-anchor="middle" fill="#1B1F24">${esc(lblTxt)}</text>`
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

  // مقاس كل فتحة (باب/شباك) — نفس منطق الشاشة، بره الحيطة
  const ccx = bb.minX + bb.w / 2, ccy = bb.minY + bb.h / 2;
  for (const o of (project.openings || [])) {
    const wall = geo.walls.find(x => x.id === o.wallId);
    if (!wall || !(Number(o.width) > 0)) continue;
    let nx = wall.normal ? wall.normal.x : 0, ny = wall.normal ? wall.normal.y : 0;
    if (!nx && !ny) {
      const dx = wall.b.x - wall.a.x, dy = wall.b.y - wall.a.y, L = Math.hypot(dx, dy) || 1;
      nx = dy / L; ny = -dx / L;
    }
    const mid = { x: (wall.a.x + wall.b.x) / 2, y: (wall.a.y + wall.b.y) / 2 };
    if ((mid.x - ccx) * nx + (mid.y - ccy) * ny < 0) { nx = -nx; ny = -ny; }   // بره الغرفة (الطبيعي بيشاور لجوه)
    const t0 = Number(o.offset) || 0, t1 = t0 + Number(o.width);
    const off = (7.0 / k) + (Number(project.settings && project.settings.wallThickness) || 10) / 2;
    const dir = wall.dir || { x: (wall.b.x - wall.a.x) / (wall.len || 1), y: (wall.b.y - wall.a.y) / (wall.len || 1) };
    const p1 = { x: wall.a.x + dir.x * t0 + nx * off, y: wall.a.y + dir.y * t0 + ny * off };
    const p2 = { x: wall.a.x + dir.x * t1 + nx * off, y: wall.a.y + dir.y * t1 + ny * off };
    const X1 = (p1.x - bb.minX + margin).toFixed(2), Y1 = (p1.y - bb.minY + margin).toFixed(2);
    const X2 = (p2.x - bb.minX + margin).toFixed(2), Y2 = (p2.y - bb.minY + margin).toFixed(2);
    const sw2 = (0.3 / k).toFixed(2);
    parts.push(`<line x1="${X1}" y1="${Y1}" x2="${X2}" y2="${Y2}" stroke="#8a7f6d" stroke-width="${sw2}"/>`);
    const mx2 = ((p1.x + p2.x) / 2 - bb.minX + margin).toFixed(2);
    const my2 = ((p1.y + p2.y) / 2 - bb.minY + margin).toFixed(2);
    let rot2 = Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180 / Math.PI;
    if (rot2 > 90) rot2 -= 180;
    if (rot2 < -90) rot2 += 180;
    const fsz = (2.6 / k).toFixed(2);
    parts.push(`<text x="${mx2}" y="${my2}" font-size="${fsz}" font-weight="600" text-anchor="middle" dominant-baseline="middle" fill="${o.type === 'door' ? '#8a6a4a' : '#6E7681'}" transform="rotate(${rot2.toFixed(1)} ${mx2} ${my2})" stroke="#fff" stroke-width="${(0.5 / k).toFixed(2)}" paint-order="stroke">${Math.round(o.width)}</text>`);
  }

  // المقاسات — كل مقاس مرة واحدة، بره الحيطة، بخط مقروء من متر
  const cx = bb.minX + bb.w / 2, cy = bb.minY + bb.h / 2;
  const fsDim = (3.6 / k).toFixed(2);      // 3.6 مم على الورق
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
    parts.push(`<line x1="${margin}" y1="${dimY}" x2="${margin + bb.w}" y2="${dimY}" stroke="#1F3A5F" stroke-width="${(0.35 / k).toFixed(2)}"/>`);
    parts.push(`<text x="${margin + bb.w / 2}" y="${(dimY - 1.5).toFixed(2)}" font-size="${fsBig}" text-anchor="middle" fill="#1F3A5F">${wLen}</text>`);
  }
  if (!drawn.has(hLen)) {
    const lx = margin - 12;
    parts.push(`<line x1="${lx}" y1="${margin}" x2="${lx}" y2="${margin + bb.h}" stroke="#1F3A5F" stroke-width="${(0.35 / k).toFixed(2)}"/>`);
    parts.push(`<text x="${(lx - 1.6).toFixed(2)}" y="${margin + bb.h / 2}" font-size="${fsBig}" text-anchor="middle" fill="#1F3A5F" transform="rotate(-90 ${(lx - 1.6).toFixed(2)} ${margin + bb.h / 2})">${hLen}</text>`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${drawWmm.toFixed(1)}mm" height="${drawHmm.toFixed(1)}mm" viewBox="${(-pad).toFixed(1)} ${(-pad).toFixed(1)} ${(viewW + pad * 2).toFixed(1)} ${(viewH + pad * 2).toFixed(1)}" style="display:block">
  <rect x="${(-pad).toFixed(1)}" y="${(-pad).toFixed(1)}" width="100%" height="100%" fill="#fff"/>
  <g font-family="system-ui,sans-serif">${parts.join('\n')}</g>
</svg>`;
  return { svg, drawWmm, drawHmm };
}

export function elevationSVG(project, geo, wall, { paper, scale, label }) {
  const k = 10 / scale;
  const H = project.room.height || 270;
  const margin = 14;
  const topPad = 11;   // شريط فوق الرسم لاسم الحيطة — عشان ميتقصش ولا يتراكب مع إطار الحيطة
  const fsD0 = 3.6 / k;
  const padL = fsD0 * 2.2, padB = fsD0 * 2.4;
  const viewW = wall.len + margin * 2 + padL, viewH = H + margin * 2 + padB + topPad;
  const drawWmm = viewW * k, drawHmm = viewH * k;
  const parts = [];
  const X = (t) => (t + margin).toFixed(2);
  const Y = (y) => (H - y + margin + topPad).toFixed(2);

  // الأجهزة على الحيطة دي — بتتحسب الأول عشان أي حاجة وراها تتقص
  const decos = (project.decor || []).filter(d => d.wallId === wall.id).map(d => {
    const def = decorDef(d);
    if (!def) return null;
    const yB = def.y == null ? (d.type === 'sink' || d.type === 'hob' ? 85 : 0) : Number(def.y);
    return { d, def, x: Number(d.offset) || 0, y: yB, w: def.w, h: Number(def.h) || 40 };
  }).filter(Boolean);

  // الوحدات والأبواب/الشبابيك — بتترسم جوه قناع، وأي جهاز بيقص اللي وراه
  const behind = [];
  for (const u of project.units.filter(u => u.wallId === wall.id)) {
    const t = TYPES[u.type] || TYPES.base;
    const yB = (isWallUnit(u) ? 145 : 0) + (Number(u.dy) || 0);
    const h = isWallUnit(u) ? t.height : (Number(u.height) || t.height);
    behind.push(`<rect x="${X(u.offset)}" y="${Y(yB + h)}" width="${u.width}" height="${h}" fill="${resolveColor(project, u, 'body')}" fill-opacity="0.9" stroke="#5b4a38" stroke-width="0.6"/>`);
    // ضلف الباب: كل ضلفة إطارها وفاصلها ومقاسها ومقبضها
    const leavesE = doorLeaves(u);
    leavesE.forEach((lf) => {
      behind.push(`<rect x="${X(u.offset + lf.x)}" y="${Y(yB + h - 0.15)}" width="${lf.w.toFixed(2)}" height="${Math.max(1, h - 0.3).toFixed(2)}" fill="none" stroke="#33291d" stroke-width="0.7"/>`);
      if (lf.w >= 18) {
        behind.push(`<text x="${(u.offset + lf.x + lf.w / 2 + margin).toFixed(2)}" y="${(Number(Y(yB + h - 6))).toFixed(2)}" font-size="${(2.3 / k).toFixed(2)}" text-anchor="middle" fill="#4a3a28" stroke="#fff" stroke-width="${(0.4 / k).toFixed(2)}" paint-order="stroke">${Math.round(lf.w)}</text>`);
      }
      // مقبض على جهة الفتح — من نفس مصدر الـ3D (handleSpec)
      if (lf.w >= 14 && h > 24) {
        const hs = handleSpec(u, lf, leavesE.length, h - 0.3);
        const hx = u.offset + lf.x + (hs.side === 'right' ? lf.w - hs.inset : hs.inset);
        const hy = yB + hs.y;
        if (hs.orientation === 'vertical') {
          const half = hs.len / 2;
          behind.push(`<line x1="${X(hx)}" y1="${Y(hy + half)}" x2="${X(hx)}" y2="${Y(hy - half)}" stroke="#2f2a22" stroke-width="1.4" stroke-linecap="round"/>`);
        } else {
          const half = Math.min(hs.len, lf.w - 6) / 2;
          behind.push(`<line x1="${X(hx - half)}" y1="${Y(hy)}" x2="${X(hx + half)}" y2="${Y(hy)}" stroke="#2f2a22" stroke-width="1.4" stroke-linecap="round"/>`);
        }
      }
    });
    if (u.type === 'base' || u.type === 'drawers') {
      behind.push(`<rect x="${X(u.offset)}" y="${Y(yB + h + 4)}" width="${u.width}" height="5" fill="${(project.settings && project.settings.topColor) || '#3d3831'}" stroke="#5b4a38" stroke-width="0.45"/>`);
    }
    // الأدراج: فاصل أفقي + مقبض أفقي لكل درج
    for (const r of drawerRows(u, t, project)) {
      const yTop = yB + r.y1;
      behind.push(`<rect x="${X(u.offset + 0.6)}" y="${Y(yTop - 0.6)}" width="${(u.width - 1.2).toFixed(2)}" height="${Math.max(0.6, r.h - 1.2).toFixed(2)}" fill="none" stroke="#4a3d2e" stroke-width="0.5"/>`);
      const hw = Math.min(28, u.width * 0.62);
      const hy = yTop - Math.max(2.2, Math.min(5, r.h * 0.24));
      behind.push(`<line x1="${X(u.offset + (u.width - hw) / 2)}" y1="${Y(hy)}" x2="${X(u.offset + (u.width + hw) / 2)}" y2="${Y(hy)}" stroke="#2f2a22" stroke-width="1.1" stroke-linecap="round"/>`);
    }
  }
  for (const o of project.openings.filter(o => o.wallId === wall.id)) {
    const yb = Number(o.sill) || 0, oh = Number(o.height) || 120;
    behind.push(`<rect x="${X(o.offset)}" y="${Y(yb + oh)}" width="${o.width}" height="${oh}" fill="#eaf1f7" stroke="#3c4a58" stroke-width="0.7"/>`);
  }

  parts.push(`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(wall.len)}" y2="${Y(0)}" stroke="#2f3a46" stroke-width="2"/>`);
  parts.push(`<line x1="${X(0)}" y1="${Y(H)}" x2="${X(wall.len)}" y2="${Y(H)}" stroke="#2f3a46" stroke-width="1.2"/>`);
  parts.push(`<line x1="${X(0)}" y1="${Y(0)}" x2="${X(0)}" y2="${Y(H)}" stroke="#2f3a46" stroke-width="1.2"/>`);
  parts.push(`<line x1="${X(wall.len)}" y1="${Y(0)}" x2="${X(wall.len)}" y2="${Y(H)}" stroke="#2f3a46" stroke-width="1.2"/>`);
  const maskId = 'em' + Math.random().toString(36).slice(2, 8);
  if (decos.length) {
    const holes = decos.map(o => `<rect x="${X(o.x)}" y="${Y(o.y + o.h)}" width="${o.w}" height="${o.h}" fill="#000"/>`).join('');
    parts.push(`<defs><mask id="${maskId}" maskUnits="userSpaceOnUse" x="${(-padL).toFixed(1)}" y="0" width="${viewW.toFixed(1)}" height="${viewH.toFixed(1)}"><rect x="${(-padL).toFixed(1)}" y="0" width="${viewW.toFixed(1)}" height="${viewH.toFixed(1)}" fill="#fff"/>${holes}</mask></defs>`);
    parts.push(`<g mask="url(#${maskId})">${behind.join('')}</g>`);
  } else {
    parts.push(behind.join(''));
  }

  // الأجهزة فوق — بترسم فوق أي حاجة في نفس المدى (بتغطيها)
  for (const o of decos) {
    parts.push(`<rect x="${X(o.x)}" y="${Y(o.y + o.h)}" width="${o.w}" height="${o.h}" fill="${o.def.color || '#cfd4da'}" fill-opacity="0.98" stroke="#3f4852" stroke-width="0.7"/>`);
    const lblTxt = o.def.label || '';
    const fsD = Math.max(1.5 / k, Math.min(3.0 / k, (o.w * 0.9) / Math.max(3, lblTxt.length * 0.62)));
    // العناصر القصيرة (حوض/بوتاجاز/شفاط) اسمها فوقها بمسافة، والعناصر العالية اسمها في نصها
    const nameY = o.h < 20 ? Y(o.y + o.h + 9) : Y(o.y + o.h / 2);
    if (o.w > 22) parts.push(`<text x="${(o.x + o.w / 2 + margin).toFixed(2)}" y="${nameY}" font-size="${fsD.toFixed(2)}" text-anchor="middle" fill="#182430" stroke="#fff" stroke-width="${(0.4 / k).toFixed(2)}" paint-order="stroke">${esc(lblTxt)}</text>`);
  }
  // المقاسات — الطول الكلي والارتفاع الكلي وعرض كل وحدة
  const fsDim = 3.6 / k, fsSm = 3.0 / k, sw = 0.35 / k;
  const dimY = H + margin + 12;
  parts.push(`<line x1="${X(0)}" y1="${dimY.toFixed(2)}" x2="${X(wall.len)}" y2="${dimY.toFixed(2)}" stroke="#1F3A5F" stroke-width="${sw.toFixed(2)}"/>`);
  parts.push(`<line x1="${X(0)}" y1="${(dimY - 2).toFixed(2)}" x2="${X(0)}" y2="${(dimY + 2).toFixed(2)}" stroke="#1F3A5F" stroke-width="${sw.toFixed(2)}"/>`);
  parts.push(`<line x1="${X(wall.len)}" y1="${(dimY - 2).toFixed(2)}" x2="${X(wall.len)}" y2="${(dimY + 2).toFixed(2)}" stroke="#1F3A5F" stroke-width="${sw.toFixed(2)}"/>`);
  parts.push(`<text x="${(margin + wall.len / 2).toFixed(2)}" y="${(dimY + fsDim * 1.35).toFixed(2)}" font-size="${fsDim.toFixed(2)}" font-weight="600" text-anchor="middle" fill="#1F3A5F">${Math.round(wall.len)}</text>`);
  const lx = margin - 9;
  parts.push(`<line x1="${lx.toFixed(2)}" y1="${Y(0)}" x2="${lx.toFixed(2)}" y2="${Y(H)}" stroke="#1F3A5F" stroke-width="${sw.toFixed(2)}"/>`);
  parts.push(`<text x="${(lx - fsDim * 0.55).toFixed(2)}" y="${Y(H / 2)}" font-size="${fsDim.toFixed(2)}" font-weight="600" text-anchor="middle" fill="#1F3A5F" transform="rotate(-90 ${(lx - fsDim * 0.55).toFixed(2)} ${Y(H / 2)})">${Math.round(H)}</text>`);
  for (const u of project.units.filter(u => u.wallId === wall.id)) {
    if (Number(u.width) < 45) continue;
    const yB = (isWallUnit(u) ? 145 : 0) + (Number(u.dy) || 0);
    const h = isWallUnit(u) ? (TYPES[u.type] ? TYPES[u.type].height : 145) : (Number(u.height) || (TYPES[u.type] ? TYPES[u.type].height : 90));
    // الأرضية: الرقم جوّه الوحدة تحت شريط الرخامة | العلوية: الرقم فوق الوحدة
    const ty = isWallUnit(u)
      ? (Number(Y(yB + h)) - fsSm * 0.5).toFixed(2)
      : (Number(Y(yB + h - 9)) + fsSm * 0.35).toFixed(2);
    parts.push(`<text x="${(u.offset + u.width / 2 + margin).toFixed(2)}" y="${ty}" font-size="${fsSm.toFixed(2)}" text-anchor="middle" fill="#1F3A5F" stroke="#fff" stroke-width="${(0.45 / k).toFixed(2)}" paint-order="stroke">${Math.round(u.width)}</text>`);
  }
  const wallName = label || (wall && wall.name) || '';
  if (wallName) {
    const fsLbl = 3.6 / k;
    const txt = `${wallName} — طول ${Math.round(wall.len)} سم`;
    const boxW = Math.min(viewW - 4, txt.length * fsLbl * 0.62 + 4);
    parts.push(`<rect x="${margin.toFixed(2)}" y="${(topPad - fsLbl - 3).toFixed(2)}" width="${boxW.toFixed(2)}" height="${(fsLbl + 2.4).toFixed(2)}" fill="#fff" stroke="none"/>`);
    parts.push(`<text x="${(margin + 1.5).toFixed(2)}" y="${(topPad - 3.4).toFixed(2)}" font-size="${fsLbl.toFixed(2)}" font-weight="700" fill="#1B1F24">${esc(txt)}</text>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${drawWmm.toFixed(1)}mm" height="${drawHmm.toFixed(1)}mm" viewBox="${(-padL).toFixed(1)} 0 ${viewW.toFixed(1)} ${viewH.toFixed(1)}" style="display:block">
  <rect x="${(-padL).toFixed(1)}" y="0" width="100%" height="100%" fill="#fff"/>
  <g font-family="system-ui,sans-serif">${parts.join('\n')}</g>
</svg>`;
  return { svg, drawWmm, drawHmm };
}
