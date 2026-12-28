// مواد واقعية مولّدة بالكود (بدون أي صور أو أصول خارجية) — خشب، رخام، كوارتز، ستانلس، سيراميك، زجاج.
import * as THREE from 'three';

const cache = new Map();
const memo = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return { c, x: c.getContext('2d') };
}

function finishTex(c, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// عروق خشب: خطوط طولية متعرجة + تفاوت لوني
export function woodTexture(base = '#b98a5f', dark = '#8a5f3c', light = '#d2a878') {
  return memo('wood' + base + dark + light, () => {
    const { c, x } = canvas2d(512, 512);
    x.fillStyle = base; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const y = Math.random() * 512;
      const amp = 2 + Math.random() * 7;
      const hue = Math.random();
      x.strokeStyle = hue > 0.55 ? dark : light;
      x.globalAlpha = 0.06 + Math.random() * 0.22;
      x.lineWidth = 0.6 + Math.random() * 2.4;
      x.beginPath();
      for (let px = 0; px <= 512; px += 16) {
        const yy = y + Math.sin((px / 512) * Math.PI * (1 + Math.random() * 0.2) + i) * amp;
        px === 0 ? x.moveTo(px, yy) : x.lineTo(px, yy);
      }
      x.stroke();
    }
    x.globalAlpha = 0.05;
    for (let i = 0; i < 900; i++) {
      x.fillStyle = Math.random() > 0.5 ? dark : light;
      x.fillRect(Math.random() * 512, Math.random() * 512, 2, 1);
    }
    x.globalAlpha = 1;
    return finishTex(c, 2);
  });
}

// رخام: أرضية فاتحة + عروق بيضاء/رمادية
export function marbleTexture(base = '#ddd5c7', vein = '#9a9285', vein2 = '#5f5b53') {
  return memo('marble' + base + vein + vein2, () => {
    const { c, x } = canvas2d(512, 512);
    const g = x.createLinearGradient(0, 0, 512, 512);
    g.addColorStop(0, base); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, base);
    x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26; i++) {
      x.strokeStyle = i % 3 === 0 ? vein2 : vein;
      x.globalAlpha = 0.10 + Math.random() * 0.25;
      x.lineWidth = 0.5 + Math.random() * 2.6;
      x.beginPath();
      let px = -40, py = Math.random() * 512;
      x.moveTo(px, py);
      while (px < 560) {
        px += 20 + Math.random() * 40;
        py += (Math.random() - 0.5) * 60;
        x.quadraticCurveTo(px - 20, py + (Math.random() - 0.5) * 40, px, py);
      }
      x.stroke();
    }
    x.globalAlpha = 1;
    return finishTex(c, 2);
  });
}

// كوارتز: أرضية سادة + حبيبات صغيرة
export function quartzTexture(base = '#e9e6df') {
  return memo('quartz' + base, () => {
    const { c, x } = canvas2d(512, 512);
    x.fillStyle = base; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6000; i++) {
      const r = Math.random();
      x.fillStyle = r > 0.7 ? '#ffffff' : r > 0.4 ? '#cfcac1' : '#8d8880';
      x.globalAlpha = 0.25 + Math.random() * 0.5;
      const s = 1 + Math.random() * 2.2;
      x.fillRect(Math.random() * 512, Math.random() * 512, s, s);
    }
    x.globalAlpha = 1;
    return finishTex(c, 3);
  });
}

// ستانلس: خطوط صنفرة أفقية
export function brushedMetal() {
  return memo('steel', () => {
    const { c, x } = canvas2d(512, 512);
    x.fillStyle = '#c9ced4'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      x.strokeStyle = Math.random() > 0.5 ? '#e6ebf0' : '#9aa2aa';
      x.globalAlpha = 0.05 + Math.random() * 0.15;
      x.lineWidth = 0.5 + Math.random();
      const y = Math.random() * 512;
      x.beginPath(); x.moveTo(0, y); x.lineTo(512, y + (Math.random() - 0.5) * 2); x.stroke();
    }
    x.globalAlpha = 1;
    return finishTex(c, 2);
  });
}

// سيراميك: بلاطات بخطوط فواصل
export function tileTexture(base = '#ded7cc', grout = '#b8b0a4', size = 128) {
  return memo('tile' + base + grout + size, () => {
    const { c, x } = canvas2d(512, 512);
    x.fillStyle = grout; x.fillRect(0, 0, 512, 512);
    for (let ty = 0; ty < 512; ty += size) {
      for (let tx = 0; tx < 512; tx += size) {
        const shade = 0.94 + Math.random() * 0.12;
        x.fillStyle = base;
        x.globalAlpha = shade;
        x.fillRect(tx + 2, ty + 2, size - 4, size - 4);
      }
    }
    x.globalAlpha = 1;
    return finishTex(c, 6);
  });
}

// بيئة إضاءة إجرائية (بديل HDRI): سماء متدرجة + سوفت بوكس
export function envEquirect() {
  return memo('env', () => {
    const { c, x } = canvas2d(1024, 512);
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#e8eef5');
    g.addColorStop(0.55, '#cfc7bb');
    g.addColorStop(1, '#7a7166');
    x.fillStyle = g; x.fillRect(0, 0, 1024, 512);
    // سوفت بوكس
    const boxes = [[140, 60, 220, 120], [620, 40, 260, 140], [860, 210, 140, 90]];
    boxes.forEach(([bx, by, bw, bh]) => {
      const rg = x.createRadialGradient(bx + bw / 2, by + bh / 2, 4, bx + bw / 2, by + bh / 2, Math.max(bw, bh) / 1.4);
      rg.addColorStop(0, 'rgba(255,255,255,1)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = rg; x.fillRect(bx, by, bw, bh);
    });
    const t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

// مجموعة المواد — تُستخدم في المنظور ثلاثي الأبعاد
export function materials(quality = 'realistic') {
  const hi = quality !== 'fast';
  const woodMap = woodTexture();
  const doorMap = woodTexture('#d9b48f', '#a97f55', '#efd3ae');
  const marbleMap = marbleTexture();
  const quartzMap = quartzTexture();
  const steelMap = brushedMetal();
  const tileMap = tileTexture();
  const M = {
    wood: new THREE.MeshStandardMaterial({ map: woodMap, color: '#ffffff', roughness: hi ? 0.55 : 0.75, metalness: 0.03 }),
    door: new THREE.MeshStandardMaterial({ map: doorMap, color: '#ffffff', roughness: hi ? 0.42 : 0.7, metalness: 0.04 }),
    marble: new THREE.MeshPhysicalMaterial({
      map: marbleMap, color: '#6f675c', roughness: hi ? 0.34 : 0.5, metalness: 0.0,
      clearcoat: hi ? 0.4 : 0, clearcoatRoughness: 0.2, envMapIntensity: hi ? 0.45 : 0.25,
    }),
    quartz: new THREE.MeshPhysicalMaterial({
      map: quartzMap, color: '#ada392', roughness: hi ? 0.26 : 0.42, metalness: 0.0,
      clearcoat: hi ? 0.8 : 0, clearcoatRoughness: 0.12, envMapIntensity: hi ? 0.9 : 0.35,
    }),
    steel: new THREE.MeshStandardMaterial({ map: steelMap, color: '#dfe4ea', roughness: hi ? 0.22 : 0.4, metalness: 0.95, envMapIntensity: hi ? 1.2 : 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#dff1f5', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.28,
      transmission: hi ? 0.85 : 0, thickness: 2, envMapIntensity: 1,
    }),
    blackGlass: new THREE.MeshPhysicalMaterial({ color: '#14171b', roughness: 0.08, metalness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.1 }),
    ceramic: new THREE.MeshStandardMaterial({ map: tileMap, color: '#ffffff', roughness: hi ? 0.18 : 0.4, metalness: 0.02, envMapIntensity: hi ? 0.7 : 0.2 }),
    handle: new THREE.MeshStandardMaterial({ color: '#c8ccd2', roughness: 0.25, metalness: 0.9, envMapIntensity: 1 }),
    lightStrip: new THREE.MeshStandardMaterial({ color: '#fff6e2', emissive: '#ffe9c4', emissiveIntensity: hi ? 2.2 : 1.2, roughness: 1 }),
  };
  return M;
}


// ---------------- خامات PBR حقيقية (Poly Haven — CC0) ----------------
const loader = new THREE.TextureLoader();
const texCache = new Map();

function loadTex(slot, file, { srgb = false, repeat = 1 } = {}) {
  const key = slot + file + repeat;
  if (texCache.has(key)) return texCache.get(key).clone();
  const path = `assets/textures/${slot}/${file}`;
  const t = loader.load(path);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  texCache.set(key, t);
  return t;
}

// مواد حقيقية بخرائط: diffuse + normal + roughness
export function pbrMaterials(quality = 'realistic') {
  const hi = quality !== 'fast';
  const mk = (slot, { repeat = 1, color = '#ffffff', roughness = 1, metalness = 0, physical = false } = {}) => {
    const opts = {
      map: loadTex(slot, 'map.jpg', { srgb: true, repeat }),
      normalMap: hi ? loadTex(slot, 'normal.jpg', { repeat }) : null,
      roughnessMap: hi ? loadTex(slot, 'rough.jpg', { repeat }) : null,
      color: new THREE.Color(color),
      roughness,
      metalness,
    };
    if (opts.normalMap) opts.normalScale = new THREE.Vector2(0.9, 0.9);
    return physical ? new THREE.MeshPhysicalMaterial(opts) : new THREE.MeshStandardMaterial(opts);
  };
  const M = {
    wood: mk('wood_body', { repeat: 2, color: '#c9b193', roughness: 0.72 }),
    door: mk('wood_door', { repeat: 2, color: '#f7e6ca', roughness: 0.6 }),
    marble: mk('marble', { repeat: 2, color: '#3d3831', roughness: 0.32, metalness: 0.05, physical: true }),
    tiles: mk('tiles', { repeat: 1, color: '#efece5', roughness: 0.55 }),
    steel: mk('metal', { repeat: 1, color: '#dfe4ea', roughness: 0.45, metalness: 0.85 }),
    paint: new THREE.MeshStandardMaterial({ color: '#f3f2ef', roughness: 0.94, metalness: 0 }),
    ceiling: new THREE.MeshStandardMaterial({ color: '#f8f8f6', roughness: 0.96, metalness: 0 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#dfeef2', roughness: 0.05, metalness: 0, transparent: true, opacity: 0.25,
      transmission: hi ? 0.8 : 0, thickness: 2, envMapIntensity: 1,
    }),
    blackGlass: new THREE.MeshPhysicalMaterial({ color: '#14171b', roughness: 0.1, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1 }),
    handle: new THREE.MeshStandardMaterial({ color: '#c9ced5', roughness: 0.28, metalness: 0.92 }),
    lightStrip: new THREE.MeshStandardMaterial({ color: '#fff6e2', emissive: '#ffe9c4', emissiveIntensity: hi ? 2.2 : 1.2, roughness: 1 }),
  };
  // خامات إضافية لسطح العمل
  M.quartz = new THREE.MeshPhysicalMaterial({
    map: M.marble.map ? M.marble.map.clone() : null, color: '#e8e4dc', roughness: 0.22, metalness: 0,
    clearcoat: hi ? 0.6 : 0, clearcoatRoughness: 0.12, envMapIntensity: 0.5,
  });
  if (M.quartz.map) { M.quartz.map.repeat.set(2, 2); M.quartz.map.needsUpdate = true; }
  M.granite = new THREE.MeshStandardMaterial({
    map: M.tiles.map ? M.tiles.map.clone() : null, color: '#4a4a4c', roughness: 0.52, metalness: 0.05, envMapIntensity: 0.25,
  });
  if (M.granite.map) { M.granite.map.repeat.set(3, 3); M.granite.map.needsUpdate = true; }
  if (hi) {
    M.marble.clearcoat = 0;
    M.marble.clearcoatRoughness = 0.2;
    M.marble.envMapIntensity = 0.25;
  }
  return M;
}


// بلاط مترو (30×10 سم) للظهر — خطوط فواصل واضحة
export function subwayTileTexture() {
  return memo('subway', () => {
    const { c, x } = canvas2d(512, 512);
    x.fillStyle = '#c9c2b6'; x.fillRect(0, 0, 512, 512);
    const tw = 128, th = 42;
    for (let row = 0, y = 0; y < 512; y += th, row++) {
      const offset = row % 2 ? tw / 2 : 0;
      for (let tx = -tw; tx < 512 + tw; tx += tw) {
        const shade = 0.97 + Math.random() * 0.03;
        x.fillStyle = `rgba(255,255,255,${shade})`;
        x.fillRect(tx + offset + 2, y + 2, tw - 4, th - 4);
      }
    }
    return finishTex(c, 1);
  });
}
