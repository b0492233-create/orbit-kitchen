// طبقة تخزين واحدة بواجهة ثابتة — الويب على localStorage، الديسكتوب على SQLite عبر IPC.
// أي محرك جديد يتعمل كـadapter بنفس الدوال الخمسة + التصدير/الاستيراد، من غير ما نلمس باقي الكود.
const KEY = 'orbitKitchen.projects.v1';
const LAST = 'orbitKitchen.last.v1';

const desktopBridge = () => (typeof window !== 'undefined' && window.orbit && window.orbit.projects);

function readAll() {
  try {
    const raw = localStorage.getItem(KEY);
    const obj = raw ? JSON.parse(raw) : {};
    return obj && typeof obj === 'object' ? obj : {};
  } catch (e) { return {}; }
}
function writeAll(obj) { localStorage.setItem(KEY, JSON.stringify(obj)); }

/* ---------- محرك المتصفح ---------- */
const webAdapter = {
  name: 'localStorage',
  async list() {
    const all = readAll();
    return Object.values(all)
      .map(p => ({ id: p.id, name: p.name, updatedAt: p.updatedAt, unitCount: (p.units || []).length }))
      .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  },
  async get(id) { return readAll()[id] || null; },
  async save(project) {
    project.updatedAt = new Date().toISOString();
    const all = readAll();
    all[project.id] = JSON.parse(JSON.stringify(project));
    writeAll(all);
    localStorage.setItem(LAST, project.id);
    return { ok: true };
  },
  async remove(id) {
    const all = readAll();
    delete all[id];
    writeAll(all);
    if (localStorage.getItem(LAST) === id) localStorage.removeItem(LAST);
    return { ok: true };
  },
  async last() {
    const id = localStorage.getItem(LAST);
    return id ? (readAll()[id] || null) : null;
  },
  async exportFile(project) {
    const name = (project.name || 'مشروع').replace(/[\\/:*?"<>|]+/g, '-');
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
  },
  async importFile(file) {
    if (!file) return null;
    return new Promise((resolve, reject) => {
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
  },
};

/* ---------- محرك الديسكتوب (SQLite عبر IPC) ---------- */
const desktopAdapter = {
  name: 'sqlite',
  async list() { return desktopBridge().list(); },
  async get(id) { return desktopBridge().get(id); },
  async save(project) {
    project.updatedAt = new Date().toISOString();
    return desktopBridge().save(JSON.parse(JSON.stringify(project)));
  },
  async remove(id) { return desktopBridge().remove(id); },
  async last() { return desktopBridge().last(); },
  async exportFile(project) {
    const name = (project.name || 'مشروع').replace(/[\\/:*?"<>|]+/g, '-');
    return window.orbit.exportProject(JSON.parse(JSON.stringify(project)), name);
  },
  async importFile() { return window.orbit.importProject(); },
};

export function adapter() { return desktopBridge() ? desktopAdapter : webAdapter; }
export function engineName() { return adapter().name; }
export function isDesktop() { return !!desktopBridge(); }

export const listProjects = (...a) => adapter().list(...a);
export const getProject = (...a) => adapter().get(...a);
export const saveProject = (...a) => adapter().save(...a);
export const deleteProject = (...a) => adapter().remove(...a);
export const lastProject = (...a) => adapter().last(...a);
export const exportProject = (...a) => adapter().exportFile(...a);
export const importProject = (...a) => adapter().importFile(...a);

export async function dbInfo() {
  if (desktopBridge() && window.orbit.db) return window.orbit.db.info();
  return { engine: 'localStorage' };
}
export async function dbBackup() {
  if (desktopBridge() && window.orbit.db) return window.orbit.db.backup();
  return { ok: false, reason: 'web' };
}
export async function dbRestore() {
  if (desktopBridge() && window.orbit.db) return window.orbit.db.restore();
  return { ok: false, reason: 'web' };
}
