import { buildRoom, bbox, unitCorners, pointInCorners, distToSegment, projectOnWall, wallPoint } from './geometry.js';
import { fmtLen, toDisplay } from './units.js';
import { currentLanguage } from './i18n.js';
const LANG = () => currentLanguage();
import { doorLeaves, hingeSideOf, handleSpec } from './panels-feat6.js';
import { resolveColor } from './colors.js';
import { TYPES, TOP_HEIGHT, WALL_UNIT_ALT, DECOR, decorDef, powerSockets } from './catalog.js';
import { drawerRows } from './drawers.js';
const isWallUnit = (u) => u && (u.type === 'wall' || u.type === 'cornerWall' || u.type === 'cornerWall45');

let WALL_T = 10;          // سماكة الحيطة في المسقط (سم) — بتتجاب من إعدادات المشروع
const MIN_SCALE = 0.04;
const MAX_SCALE = 3.2;

export class PlanView {
  constructor(canvas, hooks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks;
    this.project = null;
    this.geo = null;
    this.mode = 'plan';
    this.wallId = null;
    this.selection = null;
    this.flags = { overlap: new Set() };
    this.multi = new Set();
    this.lasso = null;
    this.view = { scale: 0.35, tx: 0, ty: 0 };
    this.drag = null;
    this.pointers = new Map();
    this.pinch = null;
    this._bind();
    this._resizeObserver();
  }

  setProject(project, geo) { this.project = project; this.geo = geo; }
  setSelection(sel) { this.selection = sel; this.render(); }
  setMulti(ids) { this.multi = new Set(ids || []); this.render(); }
  setFlags(flags) { this.flags = Object.assign({ overlap: new Set() }, flags); this.render(); }
  setMode(mode, wallId) { this.mode = mode; if (wallId !== undefined) this.wallId = wallId; this.render(); }
  setWall(wallId) { this.wallId = wallId; this.fit(); this.render(); }

  _resizeObserver() {
    const ro = new ResizeObserver(() => { this.resize(); });
    ro.observe(this.canvas.parentElement || this.canvas);
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  }

  // ---------- transform ----------
  w2s(p) {
    return { x: p.x * this.view.scale + this.view.tx, y: -p.y * this.view.scale + this.view.ty };
  }
  s2w(sx, sy) {
    return { x: (sx - this.view.tx) / this.view.scale, y: -(sy - this.view.ty) / this.view.scale };
  }

  fit() {
    if (!this.geo) return;
    if (this.mode === 'elevation') {
      const wall = this.currentWall();
      if (!wall) return;
      const H = Number(this.project.room.height) || 280;
      const pad = 74;
      const sx = (this.w - pad * 2) / Math.max(wall.len, 100);
      const sy = (this.h - pad * 2) / Math.max(H, 100);
      const s = Math.max(MIN_SCALE, Math.min(sx, sy, MAX_SCALE));
      this.view.scale = s;
      this.view.tx = (this.w - wall.len * s) / 2;
      this.view.ty = (this.h + H * s) / 2;
      return;
    }
    const bb = bbox(this.geo.points);
    const pad = Math.min(126, Math.max(54, this.w * 0.19));   // على الموبايل هامش أصغر
    const sx = (this.w - pad * 2) / Math.max(bb.w, 120);
    const sy = (this.h - pad * 2) / Math.max(bb.h, 120);
    const s = Math.max(MIN_SCALE, Math.min(sx, sy, MAX_SCALE));
    this.view.scale = s;
    this.view.tx = this.w / 2 - ((bb.minX + bb.maxX) / 2) * s;
    this.view.ty = this.h / 2 + ((bb.minY + bb.maxY) / 2) * s;
  }

  zoomAt(factor, cx = this.w / 2, cy = this.h / 2) {
    const before = this.s2w(cx, cy);
    this.view.scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, this.view.scale * factor));
    const after = this.s2w(cx, cy);
    this.view.tx += (after.x - before.x) * this.view.scale;
    this.view.ty -= (after.y - before.y) * this.view.scale;
    this.scheduleRender();
  }

  // رسم واحد في كل إطار — مش رسم لكل حدث ماوس
  scheduleRender() {
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.render(); });
  }

  currentWall() {
    if (!this.geo) return null;
    return this.geo.walls.find(w => w.id === this.wallId) || this.geo.walls[0] || null;
  }

  // ---------- rendering ----------
  render() {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.w, this.h);
    if (!this.project || !this.geo || !this.geo.walls.length) return;
    if (this.mode === 'elevation') this.renderElevation();
    else this.renderPlan();
  }

  grid(step) {
    const ctx = this.ctx;
    const s = this.view.scale;
    if (s < 0.06) return;
    const w0 = this.s2w(0, this.h), w1 = this.s2w(this.w, 0);
    ctx.save();
    ctx.strokeStyle = '#e9e1d6';
    ctx.lineWidth = 1;
    const x0 = Math.floor(w0.x / step) * step, x1 = Math.ceil(w1.x / step) * step;
    const y0 = Math.floor(w0.y / step) * step, y1 = Math.ceil(w1.y / step) * step;
    ctx.beginPath();
    for (let x = x0; x <= x1; x += step) {
      const a = this.w2s({ x, y: y0 }), b = this.w2s({ x, y: y1 });
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    }
    for (let y = y0; y <= y1; y += step) {
      const a = this.w2s({ x: x0, y }), b = this.w2s({ x: x1, y });
      ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  renderPlan() {
    const ctx = this.ctx, s = this.view.scale, geo = this.geo;
    this.grid(s > 0.18 ? 50 : 100);

    // الأرضية
    ctx.save();
    ctx.beginPath();
    geo.points.forEach((p, i) => {
      const q = this.w2s(p);
      if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
    });
    ctx.closePath();
    ctx.fillStyle = '#fffdf9';
    ctx.shadowColor = 'rgba(60,44,24,.13)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
    ctx.fill();
    ctx.restore();

    WALL_T = Number((this.project.settings || {}).wallThickness) || 10;

    // الحيطان
    ctx.save();
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'butt';
    ctx.strokeStyle = (this.project.wallColor || '#3b4653');
    ctx.lineWidth = Math.max(2, WALL_T * s);
    ctx.beginPath();
    geo.walls.forEach((w, i) => {
      const a = this.w2s(w.a), b = this.w2s(w.b);
      if (i === 0) ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    });
    if (geo.gap < 1) ctx.closePath();
    ctx.stroke();
    // الحيطة المختارة
    if (this.selection && this.selection.kind === 'wall') {
      const w = geo.walls.find(x => x.id === this.selection.id);
      if (w) {
        ctx.strokeStyle = '#1F3A5F';
        ctx.lineWidth = Math.max(3, WALL_T * s * 0.55);
        const a = this.w2s(w.a), b = this.w2s(w.b);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    ctx.restore();

    // فتحة إغلاق إن الزوايا مش مضبوطة
    if (geo.gap > 1) {
      const a = this.w2s(geo.walls[geo.walls.length - 1].b);
      const b = this.w2s(geo.walls[0].a);
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = '#b03a2e';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    }

    // فتحات (أبواب/شبابيك)
    this.drawOpeningsPlan();

    // الوحدات
    for (const u of this.project.units) {
      const wall = geo.walls.find(w => w.id === u.wallId);
      if (!wall) continue;
      this.drawUnitPlan(u, wall);
    }

    // أعمدة وعوائق
    for (const ob of (this.project.obstacles || [])) {
      const p0 = this.w2s({ x: ob.x - ob.w / 2, y: ob.y - ob.d / 2 });
      const p1 = this.w2s({ x: ob.x + ob.w / 2, y: ob.y + ob.d / 2 });
      ctx.save();
      ctx.fillStyle = '#8d8578';
      ctx.strokeStyle = '#5f594f';
      ctx.lineWidth = 1.2;
      ctx.fillRect(Math.min(p0.x, p1.x), Math.min(p0.y, p1.y), Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y));
      ctx.strokeRect(Math.min(p0.x, p1.x), Math.min(p0.y, p1.y), Math.abs(p1.x - p0.x), Math.abs(p1.y - p0.y));
      ctx.restore();
    }

    // ديكور وأجهزة
    for (const d of (this.project.decor || [])) {
      const def = decorDef(d);
      if (!def) continue;
      const wall = geo.walls.find(w => w.id === d.wallId);
      if (!wall) continue;
      const t0 = d.offset, t1 = d.offset + def.w, dep = def.d;
      let pts;
      if (d.rot) {
        const cx2 = wall.a.x + wall.dir.x * (d.offset + def.w / 2) + wall.normal.x * (def.d / 2);
        const cy2 = wall.a.y + wall.dir.y * (d.offset + def.w / 2) + wall.normal.y * (def.d / 2);
        const ang = (Number(d.rot) || 0) * Math.PI / 180;
        const hw = def.w / 2, hd = def.d / 2;
        pts = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, y]) => this.w2s({
          x: cx2 + x * Math.cos(ang) - y * Math.sin(ang),
          y: cy2 + x * Math.sin(ang) + y * Math.cos(ang),
        }));
      } else {
        pts = [wallPoint(wall, t0, 0), wallPoint(wall, t1, 0), wallPoint(wall, t1, dep), wallPoint(wall, t0, dep)].map(q => this.w2s(q));
      }
      ctx.save();
      ctx.beginPath();
      pts.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
      ctx.closePath();
      ctx.fillStyle = def.color;
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#6f675c';
      ctx.lineWidth = 1;
      ctx.stroke();
      const lbl = def.label || '';
      if (def.w * s > 26 && lbl) {
        const c = { x: (pts[0].x + pts[2].x) / 2, y: (pts[0].y + pts[2].y) / 2 };
        const maxW = Math.abs(pts[1].x - pts[0].x) || def.w * s;
        const size = Math.min(12, (maxW * 0.92) / Math.max(3, lbl.length * 0.58));
        ctx.fillStyle = '#1B1F24';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // لو الاسم مش داخل في مساحة الوحدة، منكتبهوش — المقاس بيتفضل ظاهر
        if (size >= 9) {
          ctx.font = `600 ${size.toFixed(1)}px system-ui,sans-serif`;
          ctx.fillText(lbl, c.x, c.y);
        }
      }
      ctx.restore();
    }

    // مقاسات الحيطان — كل طول مرة واحدة، والمقاسات اللي في نفس الاتجاه بتتدرّج
    const seenLen = new Set(), bucket = new Map();
    geo.walls.forEach(w => {
      const len = Math.round(w.len);
      if (seenLen.has(len)) return;
      seenLen.add(len);
      const ang = Math.round(Math.atan2(-w.normal.y, -w.normal.x) / (Math.PI / 4));
      const n = bucket.get(ang) || 0;
      bucket.set(ang, n + 1);
      this.drawWallDimension(w, n * 26);
    });
    this.drawOpeningDimensions();

    if (this.lasso) {
      const a = this.w2s(this.lasso.a), b = this.w2s(this.lasso.b);
      ctx.save();
      ctx.fillStyle = 'rgba(185,106,44,.10)';
      ctx.strokeStyle = '#1F3A5F';
      ctx.setLineDash([5, 4]);
      ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      ctx.strokeRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      ctx.restore();
    }

    // مقاسات يدوية
    for (const dm of (this.project.dims || [])) {
      this.drawFreeDimension(dm.a, dm.b);
    }
    if (this.dimStart) {
      const q = this.w2s(this.dimStart);
      ctx.save();
      ctx.fillStyle = '#1F3A5F';
      ctx.beginPath(); ctx.arc(q.x, q.y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // أسماء الحيطان (بره الغرفة، فوق خط المقاس)
    geo.walls.forEach((w, i) => {
      const mid = wallPoint(w, w.len * 0.3, 0);
      const m = this.w2s(mid);
      const a = this.w2s(w.a), b = this.w2s(w.b);
      let rot = Math.atan2(b.y - a.y, b.x - a.x);
      if (rot > Math.PI / 2) rot -= Math.PI;
      if (rot < -Math.PI / 2) rot += Math.PI;
      const off = WALL_T * this.view.scale / 2 + 14;
      ctx.save();
      ctx.translate(m.x - w.normal.x * off, m.y + w.normal.y * off);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(96,88,76,.92)';
      ctx.font = '700 13px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(w.name || (LANG() === 'en' ? `Wall ${i + 1}` : `حيطة ${i + 1}`), 0, 0);
      ctx.restore();
    });
  }

  drawOpeningsPlan() {
    const ctx = this.ctx, s = this.view.scale, geo = this.geo;
    for (const o of (this.project.openings || [])) {
      const wall = geo.walls.find(w => w.id === o.wallId);
      if (!wall) continue;
      const p1 = this.w2s(wallPoint(wall, o.offset, 0));
      const p2 = this.w2s(wallPoint(wall, o.offset + o.width, 0));
      ctx.save();
      ctx.strokeStyle = '#fffdf9';
      ctx.lineWidth = Math.max(2, WALL_T * s);
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();

      const off = WALL_T / 2;
      const a1 = this.w2s(wallPoint(wall, o.offset, off));
      const a2 = this.w2s(wallPoint(wall, o.offset + o.width, off));
      const b1 = this.w2s(wallPoint(wall, o.offset, -off));
      const b2 = this.w2s(wallPoint(wall, o.offset + o.width, -off));
      ctx.strokeStyle = o.type === 'door' ? '#b08968' : o.type === 'radiator' ? '#7c8a99' : '#5f7f99';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
      if (o.type === 'door') {
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(b1.x, b1.y);
        const arc = this.w2s(wallPoint(wall, o.offset + o.width, -o.width));
        ctx.quadraticCurveTo(b1.x, arc.y, arc.x, arc.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
  }

  drawUnitPlan(u, wall) {
    const ctx = this.ctx, s = this.view.scale;
    const corners = unitCorners(wall, u);
    const pts = corners.map(p => this.w2s(p));
    const t = TYPES[u.type] || TYPES.base;
    const selected = (this.selection && this.selection.kind === 'unit' && this.selection.id === u.id) || this.multi.has(u.id);
    const bad = this.flags.overlap && this.flags.overlap.has(u.id);

    ctx.save();
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = resolveColor(this.project, u, 'body');
    if (isWallUnit(u)) ctx.globalAlpha = 0.72;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = selected ? 2.6 : 1.2;
    ctx.strokeStyle = selected ? '#1F3A5F' : (bad ? '#b03a2e' : t.edge);
    if (isWallUnit(u)) ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // علامة القفل: دايرة صغيرة بقفل في نص الوحدة
    if (u.locked) {
      const cc = { x: pts.reduce((a, q) => a + q.x, 0) / pts.length, y: pts.reduce((a, q) => a + q.y, 0) / pts.length };
      ctx.save();
      ctx.fillStyle = '#1F3A5F';
      ctx.beginPath(); ctx.arc(cc.x, cc.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cc.x, cc.y - 1, 2.6, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillRect(cc.x - 4, cc.y - 0.5, 8, 6);
      ctx.restore();
    }

    // علامة الركنة: قُطر للركنة 45° أو مربع صغير في الزاوية
    if (t.corner) {
      const cs = pts.map(q => ({ x: q.x, y: q.y }));
      ctx.save();
      ctx.strokeStyle = t.edge;
      ctx.lineWidth = 1;
      if (t.diag) {
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(cs[0].x, cs[0].y); ctx.lineTo(cs[2].x, cs[2].y); ctx.stroke();
        ctx.setLineDash([]);
      }
      const cc = { x: (cs[0].x + cs[2].x) / 2, y: (cs[0].y + cs[2].y) / 2 };
      ctx.beginPath(); ctx.arc(cc.x, cc.y, 3, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // اتجاه فتح ضلف الباب (قوس في المسقط)
    const lvs = doorLeaves(u);
    if (lvs.length) {
      const c = corners.map(q => this.w2s(q));
      const A = c[3], B = c[2];              // الحافة الأمامية
      const dx = B.x - A.x, dy = B.y - A.y;
      const L = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;
      let nx = -uy, ny = ux;
      const midX = (c[0].x + c[2].x) / 2, midY = (c[0].y + c[2].y) / 2;
      const fx = (A.x + B.x) / 2 - midX, fy = (A.y + B.y) / 2 - midY;
      if (nx * fx + ny * fy < 0) { nx = -nx; ny = -ny; }
      ctx.save();
      ctx.strokeStyle = '#8a6a4a';
      ctx.lineWidth = 1;
      for (const lf of lvs) {
        const hingeLeft = hingeSideOf(u, lf, lvs.length) === 'left';
        const t = hingeLeft ? lf.x : lf.x + lf.w;
        const H = { x: A.x + ux * (t * s), y: A.y + uy * (t * s) };
        const r = lf.w * s;
        const sgn = hingeLeft ? 1 : -1;
        const p1 = { x: H.x + ux * r * sgn, y: H.y + uy * r * sgn };   // مقفول
        const p2 = { x: H.x + nx * r, y: H.y + ny * r };                // مفتوح 90°
        ctx.beginPath(); ctx.moveTo(H.x, H.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
        const a1 = Math.atan2(p1.y - H.y, p1.x - H.x);
        const a2 = Math.atan2(p2.y - H.y, p2.x - H.x);
        let d = a2 - a1;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        ctx.beginPath(); ctx.arc(H.x, H.y, r, a1, a2, d < 0); ctx.stroke();
      }
      ctx.restore();
    }

    // شريط سطح العمل بلونه/خامته المختارة
    if (u.type === 'base' || u.type === 'cornerBase' || u.type === 'corner45' || u.type === 'cornerCarousel') {
      const wc = unitCorners(wall, u);
      const inset = 6;
      const quad = [wc[2], wc[3], { x: wc[3].x - wall.normal.x * inset, y: wc[3].y - wall.normal.y * inset }, { x: wc[2].x - wall.normal.x * inset, y: wc[2].y - wall.normal.y * inset }].map(q => this.w2s(q));
      ctx.save();
      ctx.beginPath();
      quad.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
      ctx.closePath();
      ctx.fillStyle = ((this.project.settings || {}).topColor) || '#3d3831';
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    // تشكيل حافة سطح العمل (يظهر على الوحدات الأرضية)
    if (u.type === 'base') {
      const prof = ((this.project.settings || {}).edgeProfile) || 'straight';
      const f0 = pts[2], f1 = pts[3];
      ctx.save();
      ctx.strokeStyle = '#3b3227';
      if (prof === 'radius') {
        ctx.lineWidth = 3.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(f0.x, f0.y); ctx.lineTo(f1.x, f1.y); ctx.stroke();
      } else if (prof === 'polish') {
        ctx.lineWidth = 1.6; ctx.setLineDash([6, 3]);
        ctx.beginPath(); ctx.moveTo(f0.x, f0.y); ctx.lineTo(f1.x, f1.y); ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(f0.x, f0.y); ctx.lineTo(f1.x, f1.y); ctx.stroke();
      }
      ctx.restore();
    }

    // مقبض صغير على الحافة الداخلية
    if (selected) {
      const mid = { x: (pts[2].x + pts[3].x) / 2, y: (pts[2].y + pts[3].y) / 2 };
      ctx.beginPath();
      ctx.arc(mid.x, mid.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#1F3A5F';
      ctx.fill();
    }

    // عرض الوحدة
    if (u.width * s > 34) {
      const c = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const inward = this.w2s(wallPoint(wall, u.offset + u.width / 2, u.depth / 2));
      ctx.fillStyle = '#3b3227';
      ctx.font = '600 12px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.round(toDisplay(u.width, (this.project.settings || {}).units))), inward.x, inward.y);
    }
    ctx.restore();
  }

  drawFreeDimension(a, b) {
    const ctx = this.ctx;
    const p1 = this.w2s(a), p2 = this.w2s(b);
    const ang = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    ctx.save();
    ctx.strokeStyle = '#1F3A5F';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    const tick = 6;
    [p1, p2].forEach(q => {
      ctx.beginPath();
      ctx.moveTo(q.x - Math.sin(ang) * tick, q.y + Math.cos(ang) * tick);
      ctx.lineTo(q.x + Math.sin(ang) * tick, q.y - Math.cos(ang) * tick);
      ctx.stroke();
    });
    let rot = ang;
    if (rot > Math.PI / 2) rot -= Math.PI;
    if (rot < -Math.PI / 2) rot += Math.PI;
    const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.translate(mx, my);
    ctx.rotate(rot);
    const label = fmtLen(len, (this.project.settings || {}).units, undefined, LANG());
    ctx.font = '700 13px system-ui,sans-serif';
    const wd = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(246,242,236,.94)';
    ctx.fillRect(-wd / 2, -9, wd, 18);
    ctx.fillStyle = '#a75d24';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }


  // مقاس كل فتحة (باب/شباك) على المسقط
  drawOpeningDimensions() {
    const ctx = this.ctx, geo = this.geo;
    const list = (this.project.openings || []);
    if (!list.length) return;
    ctx.save();
    ctx.strokeStyle = '#a99c88';
    ctx.lineWidth = 1;
    ctx.font = '600 12px system-ui,sans-serif';
    for (const o of list) {
      const wall = geo.walls.find(w => w.id === o.wallId);
      if (!wall) continue;
      const s = this.view.scale;
      if (o.width * s < 22) continue;                        // صغيرة أوي على الشاشة
      const off = WALL_T * s / 2 + 16;                       // بره الحيطة وقبل خط مقاس الحيطة
      const dx = -wall.normal.x, dy = -wall.normal.y;
      const p1 = this.w2s(wallPoint(wall, o.offset, 0));
      const p2 = this.w2s(wallPoint(wall, o.offset + o.width, 0));
      const ax = p1.x + dx * off, ay = p1.y - dy * off;
      const bx = p2.x + dx * off, by = p2.y - dy * off;
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(ax, ay);
      ctx.moveTo(p2.x, p2.y); ctx.lineTo(bx, by); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      const ang = Math.atan2(by - ay, bx - ax), tick = 4.5;
      [[ax, ay], [bx, by]].forEach(([x, y]) => {
        ctx.beginPath();
        ctx.moveTo(x - Math.sin(ang) * tick, y + Math.cos(ang) * tick);
        ctx.lineTo(x + Math.sin(ang) * tick, y - Math.cos(ang) * tick);
        ctx.stroke();
      });
      let rot = ang;
      if (rot > Math.PI / 2) rot -= Math.PI;
      if (rot < -Math.PI / 2) rot += Math.PI;
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      ctx.save();
      ctx.translate(mx, my); ctx.rotate(rot);
      const label = String(Math.round(o.width));
      const wd = ctx.measureText(label).width + 8;
      ctx.fillStyle = 'rgba(250,248,244,.94)';
      ctx.fillRect(-wd / 2, -7, wd, 14);
      ctx.fillStyle = o.type === 'door' ? '#8a6a4a' : '#4f6c85';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  drawWallDimension(w, extra = 0) {
    const ctx = this.ctx, s = this.view.scale;
    const off = 46 + extra; // px خارج الغرفة (بيتدرّج لو فيه أكتر من مقاس في نفس الاتجاه)
    const a = this.w2s(w.a), b = this.w2s(w.b);
    const nx = w.normal.x, ny = w.normal.y;
    // الاتجاه الخارجي = عكس الطبيعي الداخلي
    const dx = -nx, dy = -ny;
    const ax = a.x + dx * off, ay = a.y - dy * off;
    const bx = b.x + dx * off, by = b.y - dy * off;
    ctx.save();
    ctx.strokeStyle = '#9a8f7f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    // خطوط امتداد
    ctx.moveTo(a.x, a.y); ctx.lineTo(ax, ay);
    ctx.moveTo(b.x, b.y); ctx.lineTo(bx, by);
    ctx.stroke();
    // خط المقاس
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    // علامات
    const ang = Math.atan2(by - ay, bx - ax);
    const tick = 6;
    [ [ax, ay], [bx, by] ].forEach(([x, y]) => {
      ctx.beginPath();
      ctx.moveTo(x - Math.sin(ang) * tick, y + Math.cos(ang) * tick);
      ctx.lineTo(x + Math.sin(ang) * tick, y - Math.cos(ang) * tick);
      ctx.stroke();
    });
    // النص
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    let rot = ang;
    if (rot > Math.PI / 2) rot -= Math.PI;
    if (rot < -Math.PI / 2) rot += Math.PI;
    ctx.translate(mx, my);
    ctx.rotate(rot);
    const label = fmtLen(w.len, (this.project.settings || {}).units, undefined, LANG());
    ctx.font = '700 13px system-ui,sans-serif';
    const wd = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(246,242,236,.92)';
    ctx.fillRect(-wd / 2, -9, wd, 18);
    ctx.fillStyle = '#5b5347';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  renderElevation() {
    const ctx = this.ctx, s = this.view.scale, project = this.project;
    const wall = this.currentWall();
    if (!wall) return;
    const H = Number(project.room.height) || 280;
    const a = this.w2s({ x: 0, y: 0 });
    const b = this.w2s({ x: wall.len, y: H });

    // خلفية الحيطة
    ctx.save();
    ctx.fillStyle = '#fffdf9';
    ctx.strokeStyle = '#cfc4b4';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(60,44,24,.10)';
    ctx.shadowBlur = 18;
    ctx.fillRect(a.x, b.y, b.x - a.x, a.y - b.y);
    ctx.shadowColor = 'transparent';
    ctx.strokeRect(a.x, b.y, b.x - a.x, a.y - b.y);
    ctx.restore();

    // خط الأرضية
    ctx.save();
    ctx.strokeStyle = (this.project.wallColor || '#3b4653');
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, a.y);
    ctx.stroke();
    ctx.restore();

    // الفتحات على الحيطة
    for (const o of (project.openings || [])) {
      if (o.wallId !== wall.id) continue;
      const x0 = this.w2s({ x: o.offset, y: 0 }).x;
      const x1 = this.w2s({ x: o.offset + o.width, y: 0 }).x;
      const y0 = this.w2s({ x: 0, y: o.sill }).y;
      const y1 = this.w2s({ x: 0, y: o.sill + o.height }).y;
      ctx.save();
      ctx.fillStyle = o.type === 'door' ? '#f3efe6' : o.type === 'radiator' ? '#e2e6ea' : '#d7e8f4';
      ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      ctx.strokeStyle = o.type === 'door' ? '#b08968' : o.type === 'radiator' ? '#7c8a99' : '#5f7f99';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
      if (o.type === 'radiator') {
        for (let k = 1; k < 6; k++) {
          const xx = Math.min(x0, x1) + (Math.abs(x1 - x0) * k) / 6;
          ctx.beginPath(); ctx.moveTo(xx, Math.min(y0, y1)); ctx.lineTo(xx, Math.max(y0, y1)); ctx.stroke();
        }
      }
      if (o.type === 'window') {
        ctx.beginPath();
        ctx.moveTo((x0 + x1) / 2, Math.min(y0, y1));
        ctx.lineTo((x0 + x1) / 2, Math.max(y0, y1));
        ctx.stroke();
      }
      ctx.restore();
    }

    const units = project.units.filter(u => u.wallId === wall.id);
    const baseUnits = units.filter(u => u.type === 'base' || u.type === 'drawers');

    units.forEach(u => {
      const t = TYPES[u.type] || TYPES.base;
      const yBottom = isWallUnit(u) ? WALL_UNIT_ALT : 0;
      const yTop = yBottom + (isWallUnit(u) ? t.height : (Number(u.height) || t.height));
      const p0 = this.w2s({ x: u.offset, y: yBottom });
      const p1 = this.w2s({ x: u.offset + u.width, y: yTop });
      const selected = this.selection && this.selection.kind === 'unit' && this.selection.id === u.id;
      const bad = this.flags.overlap && this.flags.overlap.has(u.id);
      const x = Math.min(p0.x, p1.x), y = Math.min(p0.y, p1.y);
      const w = Math.abs(p1.x - p0.x), h = Math.abs(p1.y - p0.y);
      ctx.save();
      ctx.fillStyle = t.color;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = selected ? '#1F3A5F' : (bad ? '#b03a2e' : t.edge);
      ctx.lineWidth = selected ? 2.6 : 1.2;
      ctx.strokeRect(x, y, w, h);
      // الأدراج: فواصل أفقية + مقبض لكل درج — بدل خط منصف الباب
      const drRows = drawerRows(u, t, project);
      if (drRows.length) {
        drRows.forEach(r => {
          const yy = this.w2s({ x: 0, y: yBottom + r.y1 }).y;
          ctx.strokeStyle = 'rgba(70,55,38,.55)';
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(x + 2, yy); ctx.lineTo(x + w - 2, yy); ctx.stroke();
          const hy = this.w2s({ x: 0, y: yBottom + r.y1 - Math.max(2.4, Math.min(5, r.h * 0.24)) }).y;
          const half = Math.min(w * 0.3, 16);
          ctx.strokeStyle = '#2f2a22';
          ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.moveTo(x + w / 2 - half, hy); ctx.lineTo(x + w / 2 + half, hy); ctx.stroke();
        });
      } else {
        // الأبواب: فاصل بين الضلف + مقبض على جهة الفتح (نفس handleSpec بتاع الـ3D والطباعة)
        const leavesE = doorLeaves(u);
        const sc = w / Math.max(1, Number(u.width) || 1);
        leavesE.forEach((lf, i) => {
          // لون الضلفة من نظام الألوان
          ctx.fillStyle = resolveColor(this.project, u, 'door');
          ctx.fillRect(x + lf.x * sc, y + 1, lf.w * sc, h - 2);
          if (i > 0) {
            const gx = x + lf.x * sc;
            ctx.strokeStyle = 'rgba(70,55,38,.55)';
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(gx, y + 2); ctx.lineTo(gx, y + h - 2); ctx.stroke();
          }
          const hs = handleSpec(u, lf, leavesE.length, h / sc);
          const hx = x + (lf.x + (hs.side === 'right' ? lf.w - hs.inset : hs.inset)) * sc;
          const hy = y + h - hs.y * sc;
          ctx.strokeStyle = '#2f2a22';
          ctx.lineWidth = 2.4;
          if (hs.orientation === 'vertical') {
            const half = (hs.len / 2) * sc;
            ctx.beginPath(); ctx.moveTo(hx, hy - half); ctx.lineTo(hx, hy + half); ctx.stroke();
          } else {
            const half = (Math.min(hs.len, lf.w - 6) / 2) * sc;
            ctx.beginPath(); ctx.moveTo(hx - half, hy); ctx.lineTo(hx + half, hy); ctx.stroke();
          }
        });
      }
      if (w > 30) {
        ctx.fillStyle = '#4a3b2b';
        ctx.font = '600 12px system-ui,sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(Math.round(toDisplay(u.width, (this.project.settings || {}).units))), x + w / 2, y + h / 2);
      }
      ctx.restore();
    });

    // الأجهزة والتجهيزات على الحيطة — بترسم فوق الوحدات زي المسقط
    for (const d of (project.decor || [])) {
      if (d.wallId !== wall.id) continue;
      const def = decorDef(d);
      if (!def) continue;
      const yB = def.y == null ? ((d.type === 'sink' || d.type === 'hob') ? 85 : 0) : Number(def.y);
      const wD = Number(def.w) || 60;
      const hD = Number(def.h) || 40;
      const q0 = this.w2s({ x: d.offset, y: yB });
      const q1 = this.w2s({ x: d.offset + wD, y: yB + hD });
      const rx = Math.min(q0.x, q1.x), ry = Math.min(q0.y, q1.y);
      const rw = Math.abs(q1.x - q0.x), rh = Math.abs(q1.y - q0.y);
      ctx.save();
      ctx.fillStyle = def.color || '#cfd4da';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = '#3f4852';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(rx, ry, rw, rh);
      const lbl = def.label || '';
      if (rw > 34 && lbl) {
        const fs = Math.max(9, Math.min(12, rw / (lbl.length * 0.62)));
        ctx.fillStyle = '#182430';
        ctx.font = `600 ${fs}px system-ui,sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const ty = hD < 20 ? ry - fs : ry + rh / 2;
        ctx.fillText(lbl, rx + rw / 2, ty);
      }
      ctx.restore();
    }

    // سطح العمل فوق الوحدات الأرضية
    if (baseUnits.length) {
      const t = TYPES.base;
      baseUnits.forEach(u => {
        const x0 = this.w2s({ x: u.offset, y: 0 }).x;
        const x1 = this.w2s({ x: u.offset + u.width, y: 0 }).x;
        const y0 = this.w2s({ x: 0, y: t.height }).y;
        const y1 = this.w2s({ x: 0, y: t.height + TOP_HEIGHT }).y;
        ctx.save();
        ctx.fillStyle = '#4a4038';
        ctx.fillRect(Math.min(x0, x1), y0, Math.abs(x1 - x0), Math.abs(y1 - y0));
        ctx.restore();
      });
    }

    // مآخذ الكهرباء المطلوبة للأجهزة — بتتحسب من الأجهزة نفسها
    for (const ps of powerSockets(project)) {
      if (ps.wallId !== wall.id) continue;
      const q = this.w2s({ x: ps.offset, y: 110 });
      ctx.save();
      ctx.beginPath();
      ctx.arc(q.x, q.y, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.lineWidth = 1.6; ctx.strokeStyle = '#b03a2e'; ctx.stroke();
      ctx.fillStyle = '#b03a2e';
      ctx.font = '700 13px system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('ك', q.x, q.y + 0.5);
      ctx.restore();
    }

    // الرموز الفنية
    for (const sy of (project.symbols || [])) {
      if (sy.wallId !== wall.id) continue;
      const q = this.w2s({ x: sy.offset, y: sy.height });
      const label = sy.type === 'socket' ? 'ك' : sy.type === 'water' ? 'م' : sy.type === 'gas' ? 'غ' : 'S';
      const color = sy.type === 'socket' ? '#b03a2e' : sy.type === 'water' ? '#1f6f9c' : sy.type === 'gas' ? '#b8860b' : '#5b5347';
      ctx.save();
      ctx.beginPath();
      ctx.arc(q.x, q.y, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = '700 13px system-ui,sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, q.x, q.y + 0.5);
      ctx.font = '600 12px system-ui,sans-serif';
      ctx.fillStyle = '#6f675c';
      ctx.fillText(String(Math.round(toDisplay(sy.height, (project.settings || {}).units))), q.x, q.y - 18);
      ctx.restore();
    }

    // مقاسات أفقية
    ctx.save();
    ctx.fillStyle = '#5b5347';
    ctx.font = '700 13px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const yDim = a.y + 26;
    ctx.strokeStyle = '#9a8f7f';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(a.x, yDim); ctx.lineTo(b.x, yDim); ctx.stroke();
    [a.x, b.x].forEach(x => {
      ctx.beginPath(); ctx.moveTo(x, yDim - 5); ctx.lineTo(x, yDim + 5); ctx.stroke();
    });
    ctx.fillText(fmtLen(wall.len, (project.settings || {}).units, undefined, LANG()), (a.x + b.x) / 2, yDim + 14);

    // مقاس الارتفاع
    const xDim = a.x - 26;
    ctx.beginPath(); ctx.moveTo(xDim, a.y); ctx.lineTo(xDim, b.y); ctx.stroke();
    ctx.save();
    ctx.translate(xDim - 12, (a.y + b.y) / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(fmtLen(H, (project.settings || {}).units, undefined, LANG()), 0, 0);
    ctx.restore();
    ctx.restore();
  }

  // ---------- interaction ----------
  _bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', e => this.onDown(e));
    c.addEventListener('pointermove', e => this.onMove(e));
    c.addEventListener('pointerup', e => this.onUp(e));
    c.addEventListener('pointercancel', e => this.onUp(e));
    c.addEventListener('wheel', e => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      this.zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
  }

  local(e) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  hitUnit(world) {
    const list = this.project ? this.project.units.slice().reverse() : [];
    for (const u of list) {
      const wall = this.geo.walls.find(w => w.id === u.wallId);
      if (!wall) continue;
      if (pointInCorners(world, unitCorners(wall, u))) return u;
    }
    return null;
  }

  hitDecor(world) {
    const list = this.project ? (this.project.decor || []).slice().reverse() : [];
    for (const d of list) {
      const def = decorDef(d);
      if (!def) continue;
      const wall = this.geo.walls.find(w => w.id === d.wallId);
      if (!wall) continue;
      const t = projectOnWall(wall, world);
      const n = (world.x - wall.a.x) * wall.normal.x + (world.y - wall.a.y) * wall.normal.y;
      if (t >= (Number(d.offset) || 0) - 1 && t <= (Number(d.offset) || 0) + def.w + 1 && n >= -1 && n <= def.d + 1) return d;
    }
    return null;
  }

  hitWall(world) {
    let best = null;
    const tol = Math.max(14 / this.view.scale, 12);
    for (const w of this.geo.walls) {
      const { dist } = distToSegment(world, w.a, w.b);
      if (dist < tol && (!best || dist < best.dist)) best = { wall: w, dist };
    }
    return best ? best.wall : null;
  }

  // اللي تحت الماوس بالظبط (للقيام اليمين والقائمة المختصرة)
  pickAt(clientX, clientY) {
    if (!this.project) return null;
    const p = this.local({ clientX, clientY });
    const world = this.s2w(p.x, p.y);
    if (this.mode === 'elevation') {
      const wall = this.currentWall();
      if (!wall) return null;
      const u = this.project.units.slice().reverse().find(u => {
        if (u.wallId !== wall.id) return false;
        const t = TYPES[u.type] || TYPES.base;
        const yB = isWallUnit(u) ? WALL_UNIT_ALT : 0;
        const yT = yB + (isWallUnit(u) ? t.height : (Number(u.height) || t.height));
        return world.x >= u.offset && world.x <= u.offset + u.width && world.y >= yB && world.y <= yT;
      });
      return u ? { kind: 'unit', id: u.id } : null;
    }
    const unit = this.hitUnit(world);
    if (unit) return { kind: 'unit', id: unit.id };
    const dec = this.hitDecor(world);
    if (dec) return { kind: 'decor', id: dec.id };
    const wall = this.hitWall(world);
    if (wall) return { kind: 'wall', id: wall.id };
    return null;
  }

  onDown(e) {
    if (!this.project) return;
    try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* pointer ملغي */ }
    const p = this.local(e);
    this.pointers.set(e.pointerId, p);

    if (this.pointers.size === 2) {
      const [p1, p2] = [...this.pointers.values()];
      this.pinch = {
        dist: Math.hypot(p1.x - p2.x, p1.y - p2.y),
        scale: this.view.scale,
        mid: { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 },
        tx: this.view.tx, ty: this.view.ty,
      };
      this.drag = null;
      return;
    }

    const world = this.s2w(p.x, p.y);

    if (this.mode === 'elevation') {
      const wall = this.currentWall();
      const u = this.project.units.slice().reverse().find(u => {
        if (u.wallId !== wall.id) return false;
        const t = TYPES[u.type] || TYPES.base;
        const yB = isWallUnit(u) ? WALL_UNIT_ALT : 0;
        const yT = yB + (isWallUnit(u) ? t.height : (Number(u.height) || t.height));
        return world.x >= u.offset && world.x <= u.offset + u.width && world.y >= yB && world.y <= yT;
      });
      if (u) {
        this.drag = { kind: 'unit', id: u.id, grab: world.x - u.offset };
        this.hooks.onSelect && this.hooks.onSelect({ kind: 'unit', id: u.id });
      } else {
        this.drag = { kind: 'pan', sx: p.x, sy: p.y, tx: this.view.tx, ty: this.view.ty };
        this.hooks.onSelect && this.hooks.onSelect(null);
      }
      return;
    }

    if (this.dimMode) {
      if (!this.dimStart) {
        this.dimStart = world;
      } else {
        this.hooks.onDimension && this.hooks.onDimension(this.dimStart, world);
        this.dimStart = null;
      }
      this.render();
      return;
    }

    const unit = this.hitUnit(world);
    if (e.shiftKey) {
      if (unit) {
        this.hooks.onToggleUnit && this.hooks.onToggleUnit(unit.id);
      } else {
        this.lasso = { a: world, b: world };
        this.drag = { kind: 'lasso' };
      }
      return;
    }
    if (unit) {
      // وحدة مقفولة: تتحدد وتتشاف بس ما تتحركش
      if (unit.locked) {
        this.hooks.onSelect && this.hooks.onSelect({ kind: 'unit', id: unit.id });
        this.hooks.onBlocked && this.hooks.onBlocked('locked');
        this.drag = null;
        return;
      }
      // الدور اللي مش مسموح له بالتصميم (ورشة) يقدر يحدد ويشوف، مش يحرّك
      if (this.hooks.canEdit && !this.hooks.canEdit()) {
        this.hooks.onSelect && this.hooks.onSelect({ kind: 'unit', id: unit.id });
        this.hooks.onBlocked && this.hooks.onBlocked();
        this.drag = null;
        return;
      }
      this.drag = { kind: 'unit', id: unit.id, grab: world.x * 0 + projectOnWall(this.geo.walls.find(w => w.id === unit.wallId), world) - unit.offset };
      this.hooks.onSelect && this.hooks.onSelect({ kind: 'unit', id: unit.id });
      return;
    }
    const dec = this.hitDecor(world);
    if (dec) {
      if (this.hooks.canEdit && !this.hooks.canEdit()) {
        this.hooks.onSelect && this.hooks.onSelect({ kind: 'decor', id: dec.id });
        this.hooks.onBlocked && this.hooks.onBlocked();
        this.drag = null;
        return;
      }
      const dWall = this.geo.walls.find(w => w.id === dec.wallId);
      this.drag = { kind: 'decor', id: dec.id, grab: projectOnWall(dWall, world) - (Number(dec.offset) || 0) };
      this.hooks.onSelect && this.hooks.onSelect({ kind: 'decor', id: dec.id });
      return;
    }
    const wall = this.hitWall(world);
    if (wall) {
      this.hooks.onSelect && this.hooks.onSelect({ kind: 'wall', id: wall.id });
      this.drag = { kind: 'pan', sx: p.x, sy: p.y, tx: this.view.tx, ty: this.view.ty, moved: false };
      return;
    }
    this.hooks.onSelect && this.hooks.onSelect(null);
    this.drag = { kind: 'pan', sx: p.x, sy: p.y, tx: this.view.tx, ty: this.view.ty, moved: false };
  }

  onMove(e) {
    if (!this.project) return;
    const p = this.local(e);
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, p);

    if (this.pinch && this.pointers.size === 2) {
      const [p1, p2] = [...this.pointers.values()];
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
      const factor = d / (this.pinch.dist || d);
      const target = Math.max(MIN_SCALE, Math.min(MAX_SCALE, this.pinch.scale * factor));
      const before = this.s2w(mid.x, mid.y);
      this.view.scale = target;
      this.view.tx = mid.x - before.x * target;
      this.view.ty = mid.y + before.y * target;
      this.scheduleRender();
      return;
    }

    if (!this.drag) return;
    if (this.drag.kind === 'lasso') {
      this.lasso.b = this.s2w(p.x, p.y);
      this.scheduleRender();
      return;
    }
    if (this.drag.kind === 'pan') {
      this.view.tx = this.drag.tx + (p.x - this.drag.sx);
      this.view.ty = this.drag.ty + (p.y - this.drag.sy);
      this.drag.moved = true;
      this.scheduleRender();
      return;
    }
    if (this.drag.kind === 'decor') {
      this.snapDecorMove(this.s2w(p.x, p.y), this.drag);
      return;
    }
    if (this.drag.kind === 'unit') {
      const world = this.s2w(p.x, p.y);
      const unit = this.project.units.find(u => u.id === this.drag.id);
      if (!unit) return;

      if (this.mode === 'elevation') {
        const wall = this.currentWall();
        let off = world.x - this.drag.grab;
        off = this.snapOffset(unit, wall, off);
        this.hooks.onUnitMove && this.hooks.onUnitMove(unit.id, { wallId: wall.id, offset: off });
        return;
      }

      // اختيار أقرب حيطة (يسمح بسحب الوحدة من حيطة للتانية)
      let best = null;
      for (const w of this.geo.walls) {
        const { dist } = distToSegment(world, w.a, w.b);
        if (!best || dist < best.dist) best = { wall: w, dist };
      }
      if (!best) return;
      const wall = best.wall;
      let off = projectOnWall(wall, world) - this.drag.grab;
      off = this.snapOffset(unit, wall, off);
      const delta = off - (Number(unit.offset) || 0);
      this.hooks.onUnitMove && this.hooks.onUnitMove(unit.id, { wallId: wall.id, offset: off });
      // سحب مجموعة محددة: الباقي بيتحرك معاها بنفس المسافة
      if (this.multi && this.multi.size > 1 && this.multi.has(unit.id)) {
        for (const id of this.multi) {
          if (id === unit.id) continue;
          const other = this.project.units.find(x => x.id === id);
          if (!other || other.locked || other.wallId !== unit.wallId) continue;
          this.hooks.onUnitMove && this.hooks.onUnitMove(id, { wallId: unit.wallId, offset: Math.round((Number(other.offset) || 0) + delta) });
        }
      }
    }
  }

  snapDecorMove(world, drag) {
    const d = (this.project.decor || []).find(x => x.id === drag.id);
    if (!d) return;
    const def = decorDef(d);
    if (!def) return;
    let best = null;
    for (const w of this.geo.walls) {
      const { dist } = distToSegment(world, w.a, w.b);
      if (!best || dist < best.dist) best = { wall: w, dist };
    }
    if (!best) return;
    const wall = best.wall;
    let off = projectOnWall(wall, world) - drag.grab;
    off = Math.max(0, Math.min(Math.max(0, wall.len - def.w), Math.round(off / 5) * 5));
    this.hooks.onDecorMove && this.hooks.onDecorMove(d.id, { wallId: wall.id, offset: off });
  }

  snapOffset(unit, wall, off) {
    const max = Math.max(0, wall.len - unit.width);
    let v = Math.max(0, Math.min(max, off));
    // شبكة 5 سم
    v = Math.round(v / 5) * 5;
    // لزق على أطراف الحيطة والوحدات المجاورة
    const edges = [0, max];
    for (const o of this.project.units) {
      if (o.id === unit.id || o.wallId !== wall.id) continue;
      edges.push(o.offset, o.offset + o.width, o.offset - unit.width, o.offset + o.width - unit.width);
    }
    let best = v, bestD = 9;
    for (const e of edges) {
      if (e < -1 || e > max + 1) continue;
      const d = Math.abs(e - v);
      if (d < bestD) { bestD = d; best = e; }
    }
    return Math.max(0, Math.min(max, Math.round(best / 5) * 5));
  }

  onUp(e) {
    if (this.lasso) {
      const a = this.lasso.a, b = this.lasso.b;
      const rect = { minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) };
      const ids = [];
      for (const u of this.project.units) {
        const wall = this.geo.walls.find(w => w.id === u.wallId);
        if (!wall) continue;
        const c = wallPoint(wall, u.offset + u.width / 2, u.depth / 2);
        if (c.x >= rect.minX && c.x <= rect.maxX && c.y >= rect.minY && c.y <= rect.maxY) ids.push(u.id);
      }
      this.lasso = null;
      this.hooks.onLasso && this.hooks.onLasso(ids);
      this.render();
    }
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.drag && this.drag.kind === 'pan' && !this.drag.moved && this.drag.onTap) this.drag.onTap();
    const wasDrag = this.drag && (this.drag.kind === 'unit' || this.drag.kind === 'decor');
    this.drag = null;
    if (wasDrag && this.hooks.onDragEnd) this.hooks.onDragEnd();
  }
}
