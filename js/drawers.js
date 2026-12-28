// الأدراج: تقسيم وش القطعة على عدد الأدراج، مع مراعاة الأجهزة اللي في القطعة.
import { DECOR, decorDef } from './catalog.js';

export const DRAWER_MAX = 4;

export function drawerCount(u) {
  const n = Math.round(Number(u && u.drawers) || 0);
  return Math.max(0, Math.min(DRAWER_MAX, n));
}

// أجهزة بتاخد وش القطعة نفسها (مش الحيطة بس)
const FRONT_APPLIANCES = ['ovenBuilt', 'ovenFree', 'dishwasher', 'sink', 'hob', 'microwave', 'washer'];

// المدى الرأسي الفاضي للأدراج جوه القطعة (سم من قاعها)
export function drawerBand(u, def, project) {
  const H = Math.max(12, Number(u.height) || (def && def.height) || 85);
  let y0 = 0, y1 = H;
  const blocked = [];
  for (const d of ((project && project.decor) || [])) {
    if (d.wallId !== u.wallId) continue;
    if (FRONT_APPLIANCES.indexOf(d.type) < 0) continue;
    const dd = DECOR[d.type] || decorDef(d);
    if (!dd) continue;
    const dw = Number(dd.w) || 60;
    const x0 = Number(d.offset) || 0, x1 = x0 + dw;
    const ux1 = Number(u.offset) + (Number(u.width) || 60);
    if (x1 <= Number(u.offset) + 0.5 || x0 >= ux1 - 0.5) continue;      // مش فوق القطعة
    const overlap = Math.min(x1, ux1) - Math.max(x0, Number(u.offset));
    if (overlap < (Number(u.width) || 60) * 0.55) continue;              // جزء صغير من الوش
    const dy = (dd.y == null ? 0 : Number(dd.y)) + (Number(d.dy) || 0);
    const dh = Number(dd.h) || 40;
    blocked.push({ type: d.type, y0: dy, y1: dy + dh });
    if (dy <= 3) y0 = Math.max(y0, dy + dh);          // جهاز من الأرض → الأدراج فوقه
    else if (dy + dh >= H - 3) y1 = Math.min(y1, dy); // جهاز من فوق → الأدراج تحته
  }
  if (y1 - y0 < 12) { y0 = 0; y1 = H; }
  return { y0, y1, h: y1 - y0, blocked };
}

// صفوف الأدراج من تحت لفوق
export function drawerRows(u, def, project) {
  const n = drawerCount(u);
  if (!n) return [];
  const band = drawerBand(u, def, project);
  const hs = Array.isArray(u.drawerH) ? u.drawerH.map(x => Number(x) || 0) : [];
  const sum = hs.reduce((s, x) => s + x, 0);
  const custom = hs.length === n && hs.every(x => x > 0) && Math.abs(sum - band.h) <= 2.5;
  const out = [];
  let y = band.y0;
  for (let i = 0; i < n; i++) {
    const h = custom ? hs[i] : band.h / n;
    out.push({ y0: y, y1: y + h, h });
    y += h;
  }
  return out;
}

// توزيع متساوي (بيتستخدم لما نغيّر العدد أو الارتفاع)
export function equalHeights(u, def, project) {
  const n = drawerCount(u);
  if (!n) return [];
  const band = drawerBand(u, def, project);
  const h = Math.round((band.h / n) * 10) / 10;
  const arr = new Array(n).fill(h);
  arr[n - 1] = Math.round((band.h - h * (n - 1)) * 10) / 10;
  return arr;
}
