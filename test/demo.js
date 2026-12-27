const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const pages = await b.pages();
  const p = pages.find(x => x.url().includes('app://')) || pages[0];
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 160)); });
  await p.bringToFront();
  // تسجيل الشاشة عبر CDP screencast
  const fs = require('fs');
  const dir = '/tmp/frames';
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  let fi = 0;
  const stamps = [];
  const client = await p.target().createCDPSession();
  client.on('Page.screencastFrame', async (f) => {
    try {
      fs.writeFileSync(`${dir}/f${String(fi).padStart(5, '0')}.jpg`, Buffer.from(f.data, 'base64'));
      stamps.push(Date.now());
      fi++;
      await client.send('Page.screencastFrameAck', { sessionId: f.sessionId });
    } catch (e) { /* ignore */ }
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 78, maxWidth: 1360, maxHeight: 880, everyNthFrame: 1 });
  await sleep(1200);

  const click = async (sel, wait = 650) => { await p.click(sel); await sleep(wait); };
  const setVal = async (sel, v) => p.evaluate((s, val) => {
    const el = document.querySelector(s);
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, sel, v);

  // 1) مشروع جديد
  await click('#btnNew', 900);
  await setVal('#newName', 'مطبخ أبو أحمد');
  await p.select('#newShape', 'l');
  await sleep(700);
  await click('#newOk', 1800);

  // 2) الكتالوج: إضافة وحدات
  await click('.tab[data-tab="catalog"]', 800);
  for (const [t, w] of [['tall', 60], ['base', 80], ['base', 60], ['base', 60], ['wall', 80], ['wall', 60]]) {
    await p.click(`[data-add="${t}"][data-w="${w}"]`);
    await sleep(700);
  }
  await sleep(600);

  // 3) سحب وحدة على المسقط
  await click('.tab[data-tab="room"]', 500);
  await p.evaluate(() => { const u = window.__orbitState.project.units.find(x => x.type === 'base'); window.__orbitState.selection = { kind: 'unit', id: u.id }; window.__plan.setSelection(window.__orbitState.selection); window.__plan.render(); });
  await sleep(600);
  const pt = await p.evaluate(() => {
    const s = window.__orbitState;
    const u = s.project.units.find(x => x.type === 'base');
    const wall = s.geo.walls.find(w => w.id === u.wallId);
    const cx = wall.a.x + wall.dir.x * (u.offset + u.width / 2) + wall.normal.x * (u.depth / 2);
    const cy = wall.a.y + wall.dir.y * (u.offset + u.width / 2) + wall.normal.y * (u.depth / 2);
    const q = window.__plan.w2s({ x: cx, y: cy });
    const r = document.querySelector('#canvas2d').getBoundingClientRect();
    return { x: r.left + q.x, y: r.top + q.y, dx: wall.dir.x, dy: -wall.dir.y };
  });
  await p.mouse.move(pt.x, pt.y);
  await sleep(300);
  await p.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await p.mouse.move(pt.x + pt.dx * i * 8, pt.y + pt.dy * i * 8);
    await sleep(60);
  }
  await p.mouse.up();
  await sleep(900);

  // 4) تغيير مقاس الوحدة من لوحة الخصائص
  await click('.tab[data-tab="catalog"]', 600);
  await p.evaluate(() => { const s = window.__orbitState; const u = s.project.units.find(x => x.type === 'base'); s.selection = { kind: 'unit', id: u.id }; window.__plan.setSelection(s.selection); });
  await click('.tab[data-tab="catalog"]', 400);
  const hasEditor = await p.$('#unitEditor [data-u="width"]');
  if (hasEditor) {
    await setVal('#unitEditor [data-u="width"]', '100');
    await sleep(900);
  }
  // 5) الواجهة
  await click('.vtab[data-view="elevation"]', 2600);
  // 6) 3D
  await click('.vtab[data-view="three"]', 3600);
  await p.mouse.move(600, 500);
  await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(600 + i * 12, 500 - i * 3); await sleep(50); }
  await p.mouse.up();
  await sleep(900);
  // 7) الكميات وتعديل سعر
  await click('.vtab[data-view="plan"]', 900);
  await click('.tab[data-tab="quote"]', 1600);
  await setVal('#quoteBody [data-price="base"]', '3600');
  await sleep(1200);
  // 8) حفظ
  await click('#btnSave', 1600);
  // 9) قائمة المشاريع
  await click('#btnOpen', 2200);
  await sleep(1200);
  await p.evaluate(() => { const b = document.querySelector('#openCancel'); if (b) b.click(); });
  await sleep(800);

  await client.send('Page.stopScreencast');
  fs.writeFileSync('/tmp/frames/stamps.json', JSON.stringify(stamps));
  console.log(JSON.stringify({ errs, url: p.url(), frames: fi }));
  b.disconnect();
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1); });
