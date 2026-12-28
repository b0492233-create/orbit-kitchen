// هندسة الغرفة: من أطوال الحيطان وزواياها إلى مضلع بمقاسات حقيقية بالسنتيمتر.
export const DEFAULT_ANGLE = 90;

export function buildRoom(room) {
  const n = room.walls.length;
  const angles = room.angles || [];
  const pts = [];
  let x = 0, y = 0, heading = 0;
  pts.push({ x, y });
  for (let i = 0; i < n; i++) {
    const len = Number(room.walls[i].len) || 0;
    x += len * Math.cos(heading);
    y += len * Math.sin(heading);
    pts.push({ x, y });
    const a = ((Number(angles[i]) || DEFAULT_ANGLE) * Math.PI) / 180;
    heading += Math.PI - a;
  }
  const gap = Math.hypot(pts[n].x - pts[0].x, pts[n].y - pts[0].y);
  const poly = pts.slice(0, n);

  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    area2 += a.x * b.y - b.x * a.y;
  }
  const area = Math.abs(area2) / 2;
  const ccw = area2 > 0;

  let cx = 0, cy = 0;
  poly.forEach(p => { cx += p.x; cy += p.y; });
  cx /= n || 1; cy /= n || 1;
  const P = poly.map(p => ({ x: p.x - cx, y: p.y - cy }));

  const walls = P.map((a, i) => {
    const b = P[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const dir = { x: dx / len, y: dy / len };
    const normal = ccw ? { x: -dir.y, y: dir.x } : { x: dir.y, y: -dir.x };
    return {
      id: room.walls[i].id,
      name: room.walls[i].name,
      index: i,
      a, b, len, dir, normal,
    };
  });

  return { points: P, walls, area, gap, ccw };
}

export function bbox(points) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  if (!isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0 };
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

// نقطة على الحيطة على مسافة t من بدايتها، وعلى عمق s للداخل
export function wallPoint(wall, t, s = 0) {
  return {
    x: wall.a.x + wall.dir.x * t + wall.normal.x * s,
    y: wall.a.y + wall.dir.y * t + wall.normal.y * s,
  };
}

// أركان الوحدة في المسقط العلوي
export function unitCorners(wall, unit) {
  const t0 = unit.offset, t1 = unit.offset + unit.width;
  const d = unit.depth;
  const base = [wallPoint(wall, t0, 0), wallPoint(wall, t1, 0), wallPoint(wall, t1, d), wallPoint(wall, t0, d)];
  const rot = Number(unit.rot) || 0;
  if (!rot) return base;
  // دوران حر حول مركز الوحدة (درجات، موجب = عكس عقارب الساعة في المسقط)
  const cx = (base[0].x + base[1].x + base[2].x + base[3].x) / 4;
  const cy = (base[0].y + base[1].y + base[2].y + base[3].y) / 4;
  const a = rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  return base.map(p => ({ x: cx + (p.x - cx) * ca - (p.y - cy) * sa, y: cy + (p.x - cx) * sa + (p.y - cy) * ca }));
}

export function pointInCorners(pt, corners) {
  let inside = true;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i], b = corners[(i + 1) % corners.length];
    const cross = (b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x);
    if (cross < -1e-6) { inside = false; break; }
  }
  if (inside) return true;
  // تحقق بالاتجاه المعاكس (حسب ترتيب الأركان)
  inside = true;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i], b = corners[(i + 1) % corners.length];
    const cross = (b.x - a.x) * (pt.y - a.y) - (b.y - a.y) * (pt.x - a.x);
    if (cross > 1e-6) { inside = false; break; }
  }
  return inside;
}

export function distToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy || 1;
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  const px = a.x + t * dx, py = a.y + t * dy;
  return { dist: Math.hypot(p.x - px, p.y - py), t };
}

// إسقاط نقطة على محور الحيطة -> المسافة من بدايتها
export function projectOnWall(wall, p) {
  return (p.x - wall.a.x) * wall.dir.x + (p.y - wall.a.y) * wall.dir.y;
}

export function fmtCm(v, digits = 0) {
  const n = Number(v) || 0;
  return n.toFixed(digits);
}

export function fmtM(cm) {
  return (Math.round((Number(cm) / 100) * 100) / 100).toFixed(2);
}

export function money(v) {
  const n = Number(v) || 0;
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

export function fmtArea(cm2) {
  return ((Number(cm2) || 0) / 10000).toFixed(2);
}
