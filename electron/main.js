const { app, BrowserWindow, ipcMain, dialog, protocol, net, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const ROOT = path.join(__dirname, '..');
const ICON = path.join(ROOT, 'assets', 'icon.png');
const DATA_DIR = path.join(app.getPath('documents'), 'OrbitKitchen');
const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
const SETTINGS = path.join(DATA_DIR, 'settings.json');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

function ensureDirs() {
  try { fs.mkdirSync(PROJECTS_DIR, { recursive: true }); } catch (e) { /* ignore */ }
}

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; }
}

function writeJSON(file, obj) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function readSettings() { return readJSON(SETTINGS) || {}; }
function writeSettings(s) { try { writeJSON(SETTINGS, s); } catch (e) { /* ignore */ } }

function projectFile(id) {
  return path.join(PROJECTS_DIR, String(id).replace(/[^a-zA-Z0-9_-]/g, '') + '.json');
}

ipcMain.handle('projects:list', () => {
  ensureDirs();
  const out = [];
  for (const f of fs.readdirSync(PROJECTS_DIR)) {
    if (!f.endsWith('.json')) continue;
    const p = readJSON(path.join(PROJECTS_DIR, f));
    if (!p || !p.id) continue;
    out.push({ id: p.id, name: p.name || 'مشروع', updatedAt: p.updatedAt || '', unitCount: (p.units || []).length });
  }
  out.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return out;
});

ipcMain.handle('projects:get', (e, id) => readJSON(projectFile(id)));

ipcMain.handle('projects:save', (e, project) => {
  ensureDirs();
  if (!project || !project.id) throw new Error('مشروع غير صالح');
  writeJSON(projectFile(project.id), project);
  const s = readSettings();
  s.lastId = project.id;
  writeSettings(s);
  return { ok: true, path: projectFile(project.id) };
});

ipcMain.handle('projects:remove', (e, id) => {
  try { fs.unlinkSync(projectFile(id)); } catch (err) { /* already gone */ }
  const s = readSettings();
  if (s.lastId === id) { delete s.lastId; writeSettings(s); }
  return { ok: true };
});

ipcMain.handle('projects:last', () => {
  const s = readSettings();
  if (!s.lastId) return null;
  return readJSON(projectFile(s.lastId));
});

ipcMain.handle('app:export', async (e, project, name) => {
  const win = BrowserWindow.getFocusedWindow();
  const res = await dialog.showSaveDialog(win, {
    title: 'تصدير المشروع',
    defaultPath: path.join(app.getPath('documents'), (name || 'مشروع') + '.orbitkitchen.json'),
    filters: [{ name: 'OrbitKitchen Project', extensions: ['json'] }],
  });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  writeJSON(res.filePath, project);
  return { ok: true, path: res.filePath };
});

ipcMain.handle('app:import', async () => {
  const win = BrowserWindow.getFocusedWindow();
  const res = await dialog.showOpenDialog(win, {
    title: 'استيراد مشروع',
    properties: ['openFile'],
    filters: [{ name: 'OrbitKitchen Project', extensions: ['json'] }],
  });
  if (res.canceled || !res.filePaths.length) return null;
  const obj = readJSON(res.filePaths[0]);
  if (!obj || !obj.room) return null;
  return obj;
});

ipcMain.handle('app:info', () => ({
  version: app.getVersion(),
  dataDir: DATA_DIR,
  electron: process.versions.electron,
}));

function buildMenu() {
  const template = [
    {
      label: 'عرض',
      submenu: [
        { label: 'تكبير', role: 'zoomIn', accelerator: 'CommandOrControl+Plus' },
        { label: 'تصغير', role: 'zoomOut', accelerator: 'CommandOrControl+-' },
        { label: 'الحجم الطبيعي', role: 'resetZoom' },
        { type: 'separator' },
        { label: 'ملء الشاشة', role: 'togglefullscreen' },
        { label: 'إعادة تحميل', role: 'reload' },
        { label: 'أدوات المطور', role: 'toggleDevTools' },
      ],
    },
    {
      label: 'مساعدة',
      submenu: [
        {
          label: 'مجلد المشاريع',
          click: () => { ensureDirs(); shell.openPath(PROJECTS_DIR); },
        },
        {
          label: 'عن البرنامج',
          click: () => {
            const win = BrowserWindow.getFocusedWindow();
            if (win) win.webContents.send('show-about');
          },
        },
        { label: 'إغلاق', role: 'quit' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#f6f2ec',
    title: 'أوربت كيتشن — تصميم المطابخ',
    icon: fs.existsSync(ICON) ? ICON : undefined,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL('app://kitchen/index.html');
  if (process.env.ORBIT_SMOKE) {
    win.webContents.on('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const img = await win.capturePage();
          fs.writeFileSync(process.env.ORBIT_SMOKE, img.toPNG());
          const errs = await win.webContents.executeJavaScript('window.__errs || []');
          const info = await win.webContents.executeJavaScript('({title: document.title, units: document.querySelectorAll(".unit-row").length, api: !!window.orbit})');
          console.log('SMOKE_OK', JSON.stringify({ errs, info }));
        } catch (e) {
          console.log('SMOKE_FAIL', e.message);
        }
        app.quit();
      }, 4500);
    });
  }
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http')) shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.setAppUserModelId('com.orbittech.kitchen');

app.whenReady().then(() => {
  ensureDirs();
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    let rel = decodeURIComponent(url.pathname || '/');
    if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (!file.startsWith(ROOT)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  buildMenu();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
