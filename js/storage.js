// التخزين: على الديسكتوب (Electron) ملفات JSON على الجهاز، وفي المتصفح localStorage للتجربة.
const KEY = 'orbitKitchen.projects.v1';
const LAST = 'orbitKitchen.last.v1';

const desktop = () => (typeof window !== 'undefined' && window.orbit && window.orbit.projects);

function readAll() {
  try {
    const raw = localStorage.getItem(KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch (e) { return {}; }
}
function writeAll(obj) { localStorage.setItem(KEY, JSON.stringify(obj)); }

export function isDesktop() { return !!desktop(); }

export async function listProjects() {
  if (desktop()) return window.orbit.projects.list();
  const all = readAll();
  return Object.values(all)
    .map(p => ({ id: p.id, name: p.name, updatedAt: p.updatedAt, unitCount: (p.units || []).length }))
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
}

export async function getProject(id) {
  if (desktop()) return window.orbit.projects.get(id);
  return readAll()[id] || null;
}

export async function saveProject(project) {
  project.updatedAt = new Date().toISOString();
  if (desktop()) return window.orbit.projects.save(JSON.parse(JSON.stringify(project)));
  const all = readAll();
  all[project.id] = JSON.parse(JSON.stringify(project));
  writeAll(all);
  localStorage.setItem(LAST, project.id);
  return project;
}

export async function deleteProject(id) {
  if (desktop()) return window.orbit.projects.remove(id);
  const all = readAll();
  delete all[id];
  writeAll(all);
  if (localStorage.getItem(LAST) === id) localStorage.removeItem(LAST);
}

export async function lastProject() {
  if (desktop()) return window.orbit.projects.last();
  const id = localStorage.getItem(LAST);
  return id ? (readAll()[id] || null) : null;
}

export async function exportProject(project) {
  const name = (project.name || 'مشروع').replace(/[\\/:*?"<>|]+/g, '-');
  if (desktop()) return window.orbit.exportProject(JSON.parse(JSON.stringify(project)), name);
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name + '.orbitkitchen.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return { ok: true, path: name + '.orbitkitchen.json' };
}

export async function importProject(fileFromInput) {
  if (desktop()) return window.orbit.importProject();
  return new Promise((resolve, reject) => {
    const file = fileFromInput;
    if (!file) return resolve(null);
    const r = new FileReader();
    r.onload = () => {
      try {
        const obj = JSON.parse(String(r.result));
        if (!obj || !obj.room || !Array.isArray(obj.room.walls)) throw new Error('ملف غير صالح');
        resolve(obj);
      } catch (e) { reject(e); }
    };
    r.onerror = () => reject(r.error || new Error('قراءة الملف فشلت'));
    r.readAsText(file);
  });
}
