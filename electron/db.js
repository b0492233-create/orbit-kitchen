// طبقة قاعدة البيانات المحلية (SQLite) — تشتغل جوّه الـmain process بس.
// لو better-sqlite3 مش متسطّب، بنرجع تلقائيًا لتخزين JSON على نفس المسار (بدون أي اتصال شبكة).
const path = require('path');
const fs = require('fs');

let Database = null;
try { Database = require('better-sqlite3'); } catch (e) { Database = null; }

const SCHEMA_VERSION = 1;

const MIGRATIONS = [
  // 1 — السكيما الأساسية
  `
  CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    client TEXT,
    updated_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT, height_cm REAL, floor_type TEXT, ceiling_type TEXT
  );
  CREATE TABLE IF NOT EXISTS walls (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT, length_cm REAL, angle_deg REAL, sort_order INTEGER
  );
  CREATE TABLE IF NOT EXISTS units (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    wall_id TEXT REFERENCES walls(id) ON DELETE SET NULL,
    type TEXT NOT NULL, width_cm REAL, depth_cm REAL, height_cm REAL,
    offset_cm REAL, rot_deg REAL DEFAULT 0, dy_cm REAL DEFAULT 0,
    price REAL, color TEXT, supplier TEXT
  );
  CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, ref_id TEXT, qty REAL, price REAL, meta TEXT
  );
  CREATE TABLE IF NOT EXISTS catalog_items (
    id TEXT PRIMARY KEY,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    code TEXT, type TEXT, w_cm REAL, d_cm REAL, h_cm REAL, price REAL, supplier TEXT
  );
  CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY,
    project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT, point_value REAL, buy_coef REAL, sell_coef REAL
  );
  CREATE TABLE IF NOT EXISTS settings (
    project_id TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    data TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_units_project ON units(project_id);
  CREATE INDEX IF NOT EXISTS idx_walls_project ON walls(project_id);
  CREATE INDEX IF NOT EXISTS idx_items_project ON items(project_id);
  `,
];

function open(dbFile) {
  if (!Database) return null;
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  const db = new Database(dbFile);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  return db;
}

function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
  const applied = new Set(db.prepare('SELECT version FROM schema_migrations').all().map(r => r.version));
  MIGRATIONS.forEach((sql, i) => {
    const v = i + 1;
    if (applied.has(v)) return;
    const tx = db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(v, new Date().toISOString());
      db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run('schema_version', String(SCHEMA_VERSION));
    });
    tx();
  });
}

// ---------- طبقة التخزين الموحّدة ----------
class SqliteStore {
  constructor(db) { this.db = db; }
  list() {
    return this.db.prepare('SELECT id, name, updated_at FROM projects ORDER BY updated_at DESC').all()
      .map(r => {
        const p = this.get(r.id);
        return { id: r.id, name: r.name, updatedAt: r.updated_at, unitCount: (p && p.units ? p.units.length : 0) };
      });
  }
  get(id) {
    const row = this.db.prepare('SELECT data FROM projects WHERE id = ?').get(String(id));
    if (!row) return null;
    try { return JSON.parse(row.data); } catch (e) { return null; }
  }
  save(project) {
    if (!project || !project.id) throw new Error('مشروع غير صالح');
    const now = new Date().toISOString();
    const data = JSON.stringify(project);
    const tx = this.db.transaction((p) => {
      const exists = this.db.prepare('SELECT id FROM projects WHERE id = ?').get(p.id);
      if (exists) {
        this.db.prepare('UPDATE projects SET name = ?, client = ?, updated_at = ?, data = ? WHERE id = ?')
          .run(p.name || 'مشروع', (p.client && p.client.name) || null, p.updatedAt || now, data, p.id);
      } else {
        this.db.prepare('INSERT INTO projects (id, name, client, updated_at, created_at, data) VALUES (?,?,?,?,?,?)')
          .run(p.id, p.name || 'مشروع', (p.client && p.client.name) || null, p.updatedAt || now, now, data);
      }
      // مرايا مفهرسة للاستعلام (المصدر الحقيقي هو عمود data)
      this.db.prepare('DELETE FROM units WHERE project_id = ?').run(p.id);
      this.db.prepare('DELETE FROM walls WHERE project_id = ?').run(p.id);
      this.db.prepare('DELETE FROM rooms WHERE project_id = ?').run(p.id);
      this.db.prepare('DELETE FROM catalog_items WHERE project_id = ?').run(p.id);
      this.db.prepare('DELETE FROM suppliers WHERE project_id = ?').run(p.id);
      const roomId = 'room-' + p.id;
      const room = p.room || {};
      this.db.prepare('INSERT INTO rooms (id, project_id, name, height_cm, floor_type, ceiling_type) VALUES (?,?,?,?,?,?)')
        .run(roomId, p.id, p.name || null, room.height || null, room.floorType || null, room.ceilingType || null);
      (room.walls || []).forEach((w, i) => {
        this.db.prepare('INSERT INTO walls (id, room_id, project_id, name, length_cm, angle_deg, sort_order) VALUES (?,?,?,?,?,?,?)')
          .run(w.id, roomId, p.id, w.name || null, w.len || null, (room.angles && room.angles[i]) || null, i);
      });
      (p.units || []).forEach(u => {
        this.db.prepare('INSERT INTO units (id, project_id, wall_id, type, width_cm, depth_cm, height_cm, offset_cm, rot_deg, dy_cm, price, color, supplier) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(u.id, p.id, u.wallId || null, u.type, u.width || null, u.depth || null, u.height || null,
               u.offset || 0, u.rot || 0, u.dy || 0, u.price || null, u.color || null, u.supplier || null);
      });
      (p.catalog || []).forEach(c => {
        this.db.prepare('INSERT INTO catalog_items (id, project_id, code, type, w_cm, d_cm, h_cm, price, supplier) VALUES (?,?,?,?,?,?,?,?,?)')
          .run(c.id || ('cat-' + Math.random().toString(36).slice(2)), p.id, c.code || null, c.type || null, c.w || null, c.d || null, c.h || null, c.price || null, c.supplier || null);
      });
      ((p.settings && p.settings.suppliers) || []).forEach(s2 => {
        this.db.prepare('INSERT INTO suppliers (id, project_id, name, point_value, buy_coef, sell_coef) VALUES (?,?,?,?,?,?)')
          .run(s2.id || ('sup-' + Math.random().toString(36).slice(2)), p.id, s2.name || null, s2.point || null, s2.buy || null, s2.sale || null);
      });
      this.db.prepare('INSERT INTO settings (project_id, data) VALUES (?,?) ON CONFLICT(project_id) DO UPDATE SET data = excluded.data')
        .run(p.id, JSON.stringify(p.settings || {}));
    });
    tx(project);
    return { ok: true, path: 'sqlite' };
  }
  remove(id) {
    this.db.prepare('DELETE FROM projects WHERE id = ?').run(String(id));
    return { ok: true };
  }
  backup(dest) {
    try { this.db.pragma('wal_checkpoint(TRUNCATE)'); } catch (e) { /* ignore */ }
    fs.copyFileSync(this.db.name, dest);
    return { ok: true, path: dest };
  }
}

class JsonStore {
  constructor(dir) { this.dir = dir; fs.mkdirSync(dir, { recursive: true }); }
  file(id) { return path.join(this.dir, String(id).replace(/[^a-zA-Z0-9_-]/g, '') + '.json'); }
  list() {
    const out = [];
    for (const f of fs.readdirSync(this.dir)) {
      if (!f.endsWith('.json')) continue;
      try {
        const p = JSON.parse(fs.readFileSync(path.join(this.dir, f), 'utf8'));
        if (p && p.id) out.push({ id: p.id, name: p.name || 'مشروع', updatedAt: p.updatedAt || '', unitCount: (p.units || []).length });
      } catch (e) { /* skip broken file */ }
    }
    out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    return out;
  }
  get(id) { try { return JSON.parse(fs.readFileSync(this.file(id), 'utf8')); } catch (e) { return null; } }
  save(p) {
    const tmp = this.file(p.id) + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(p, null, 2), 'utf8');
    fs.renameSync(tmp, this.file(p.id));
    return { ok: true, path: this.file(p.id) };
  }
  remove(id) { try { fs.unlinkSync(this.file(id)); } catch (e) { /* already gone */ } return { ok: true }; }
  backup(dest) { return { ok: false, reason: 'json-fallback' }; }
}

function createStore({ dbFile, jsonDir }) {
  const db = open(dbFile);
  return db ? { store: new SqliteStore(db), engine: 'sqlite', db } : { store: new JsonStore(jsonDir), engine: 'json', db: null };
}

module.exports = { createStore, SCHEMA_VERSION };
