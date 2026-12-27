import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TYPES, TOP_HEIGHT, WALL_UNIT_ALT, DECOR } from './catalog.js';

let S = null;

export function isOpen() { return !!S; }

export function open3D(container, project, geo, opts = {}) {
  close3D(container);
  if (!container || !geo || !geo.walls.length) return;

  const width = container.clientWidth || 600;
  const height = container.clientHeight || 400;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1b222a');
  scene.fog = new THREE.Fog('#1b222a', 1800, 5200);

  const camera = new THREE.PerspectiveCamera(42, width / height, 2, 12000);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const night = opts.lighting === 'night';
  if (night) {
    scene.background = new THREE.Color('#0b0f14');
    scene.fog = new THREE.Fog('#0b0f14', 1200, 4200);
  }
  const hemi = new THREE.HemisphereLight(night ? '#8fa8c8' : '#ffffff', night ? '#2a2118' : '#6b5b48', night ? 0.55 : 1.05);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(night ? '#9fb6d6' : '#fff4e2', night ? 0.55 : 1.55);
  dir.position.set(420, 620, 260);
  dir.castShadow = true;
  dir.shadow.mapSize.set(1024, 1024);
  dir.shadow.camera.left = -600;
  dir.shadow.camera.right = 600;
  dir.shadow.camera.top = 600;
  dir.shadow.camera.bottom = -600;
  scene.add(dir);
  const fill = new THREE.DirectionalLight('#cfe0ff', 0.45);
  fill.position.set(-320, 300, -420);
  scene.add(fill);

  const H = Number(project.room.height) || 280;
  const to3 = (p) => new THREE.Vector3(p.x, 0, -p.y);

  // الأرضية
  const shape = new THREE.Shape();
  geo.points.forEach((p, i) => (i === 0 ? shape.moveTo(p.x, p.y) : shape.lineTo(p.x, p.y)));
  shape.closePath();
  const floorGeo = new THREE.ShapeGeometry(shape);
  const floorMat = new THREE.MeshStandardMaterial({ color: '#cdbfa9', roughness: 0.92, metalness: 0.02, side: THREE.DoubleSide });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0;
  scene.add(floor);

  const groundGeo = new THREE.PlaneGeometry(6000, 6000);
  const groundMat = new THREE.MeshStandardMaterial({ color: '#252c34', roughness: 1, metalness: 0 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.2;
  scene.add(ground);

  // الحيطان (شفافة شوية عشان تشوف اللي جوّه)
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#efe8dc', roughness: 0.95, metalness: 0, transparent: true, opacity: 0.22,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const wallEdgeMat = new THREE.LineBasicMaterial({ color: '#9aa7b4', transparent: true, opacity: 0.55 });
  for (const w of geo.walls) {
    const a = to3(w.a), b = to3(w.b);
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const g = new THREE.BoxGeometry(len, H, 10);
    const m = new THREE.Mesh(g, wallMat);
    m.position.set((a.x + b.x) / 2, H / 2, (a.z + b.z) / 2);
    m.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
    scene.add(m);
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g), wallEdgeMat);
    edges.position.copy(m.position);
    edges.rotation.copy(m.rotation);
    scene.add(edges);
  }

  // الوحدات
  const group = new THREE.Group();
  scene.add(group);
  for (const u of project.units) {
    const wall = geo.walls.find(w => w.id === u.wallId);
    if (!wall) continue;
    const t = TYPES[u.type] || TYPES.base;
    const w = Number(u.width) || t.widths[0];
    const d = Number(u.depth) || t.depth;
    const h = u.type === 'wall' ? t.height : (Number(u.height) || t.height);
    const yBase = u.type === 'wall' ? WALL_UNIT_ALT : 0;

    const cx = wall.a.x + wall.dir.x * (u.offset + w / 2) + wall.normal.x * (d / 2);
    const cy = wall.a.y + wall.dir.y * (u.offset + w / 2) + wall.normal.y * (d / 2);
    const g = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.72, metalness: 0.04 });
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(cx, yBase + h / 2, -cy);
    mesh.rotation.y = Math.atan2(-wall.dir.y, wall.dir.x) * -1;
    group.add(mesh);

    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(g),
      new THREE.LineBasicMaterial({ color: t.edge, transparent: true, opacity: 0.55 })
    );
    edge.position.copy(mesh.position);
    edge.rotation.copy(mesh.rotation);
    group.add(edge);

    // سطح العمل فوق الوحدات الأرضية
    if (u.type === 'base') {
      const tg = new THREE.BoxGeometry(w, TOP_HEIGHT, d + 3);
      const tm = new THREE.MeshStandardMaterial({ color: '#40372e', roughness: 0.35, metalness: 0.15 });
      const top = new THREE.Mesh(tg, tm);
      top.position.set(cx, (Number(u.height) || t.height) + TOP_HEIGHT / 2, -cy);
      top.rotation.copy(mesh.rotation);
      group.add(top);
    }
  }

  // ديكور وأجهزة
  for (const d of (project.decor || [])) {
    const def = DECOR[d.type];
    if (!def) continue;
    const wall = geo.walls.find(w => w.id === d.wallId);
    if (!wall) continue;
    const cx = wall.a.x + wall.dir.x * (d.offset + def.w / 2) + wall.normal.x * (def.d / 2);
    const cy = wall.a.y + wall.dir.y * (d.offset + def.w / 2) + wall.normal.y * (def.d / 2);
    const g = new THREE.BoxGeometry(def.w, def.h, def.d);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.55, metalness: 0.12 }));
    m.position.set(cx, def.h / 2, -cy);
    m.rotation.y = Math.atan2(wall.dir.y, wall.dir.x);
    scene.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: '#6f675c', transparent: true, opacity: 0.5 }));
    e.position.copy(m.position);
    e.rotation.copy(m.rotation);
    scene.add(e);
  }

  const bb = new THREE.Box3();
  bb.expandByObject(floor);
  bb.expandByObject(group);
  const center = bb.isEmpty() ? new THREE.Vector3(0, 80, 0) : bb.getCenter(new THREE.Vector3());
  const size = bb.isEmpty() ? new THREE.Vector3(320, 280, 260) : bb.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.z, size.y * 1.4, 220);
  const fovRad = (camera.fov * Math.PI) / 180;
  const dist = (maxDim / 2) / Math.tan(fovRad / 2) * 1.95;
  const az = Math.PI * 0.22, el = Math.PI * 0.17;
  const dirv = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  camera.position.copy(center).add(dirv.multiplyScalar(dist));
  camera.near = Math.max(2, dist / 200);
  camera.far = dist * 12;
  camera.updateProjectionMatrix();

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(center);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 60;
  controls.maxDistance = 4000;
  controls.update();

  let raf = 0;
  const tick = () => {
    raf = requestAnimationFrame(tick);
    controls.update();
    renderer.render(scene, camera);
  };
  tick();

  const onResize = () => {
    const w2 = container.clientWidth, h2 = container.clientHeight;
    if (!w2 || !h2) return;
    camera.aspect = w2 / h2;
    camera.updateProjectionMatrix();
    renderer.setSize(w2, h2);
  };
  window.addEventListener('resize', onResize);

  S = { scene, camera, renderer, controls, raf, container, onResize };

  // لقطة عالية الجودة من المنظور الحالي
  S.snapshot = () => {
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  };

  // بانوراما: ٤ زوايا أفقية من مركز الغرفة ثم دمجها في شريط واحد
  S.panorama = () => {
    const w = 640, h = 400;
    const cam = new THREE.PerspectiveCamera(75, w / h, 2, 12000);
    cam.position.set(center.x, 150, center.z);
    const shots = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      cam.lookAt(center.x + Math.sin(a) * 500, 150, center.z + Math.cos(a) * 500);
      renderer.setSize(w, h, false);
      renderer.render(scene, cam);
      shots.push(renderer.domElement.toDataURL('image/png'));
    }
    renderer.setSize(width, height);
    return shots;
  };
}

export function close3D(container) {
  if (!S) return;
  const { renderer, raf, container: c, onResize, scene } = S;
  cancelAnimationFrame(raf);
  window.removeEventListener('resize', onResize);
  scene.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
      else o.material.dispose();
    }
  });
  renderer.dispose();
  if (renderer.domElement && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
  if (container && container !== c) container.innerHTML = '';
  S = null;
}


export function snapshot3D() {
  return S && S.snapshot ? S.snapshot() : null;
}


export function panorama3D() {
  return S && S.panorama ? S.panorama() : null;
}
