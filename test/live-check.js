const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const URL = process.argv[2] || 'https://orbit-kitchen.vercel.app/';

(async () => {
  const b = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push('CONSOLE ' + m.text().slice(0, 160)); });
  const results = {};
  const shot = async (name) => { await p.screenshot({ path: `/downloads/live-${name}.png` }); };
  const setVal = async (sel, v) => p.evaluate((s, val) => {
    const el = document.querySelector(s);
    if (!el) return false;
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    set.call(el, val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }, sel, v);
  const click = async (sel, w = 450) => { await p.click(sel); await sleep(w); };

  await p.setViewport({ width: 1440, height: 900 });
  await p.goto(URL, { waitUntil: 'networkidle2' });
  await sleep(1600);
  results.loaded = await p.evaluate(() => document.title);

  // 1) مشروع جديد
  await click('#btnNew', 700);
  await setVal('#newName', 'شقة العميل — مطبخ رئيسي');
  await p.select('#newShape', 'l');
  await click('#newOk', 900);
  results.projectCreated = await p.evaluate(() => document.querySelector('#projectName').textContent);

  // 2) الغرفة
  await click('.tab[data-tab="room"]', 300);
  await setVal('.wall-row input[data-field="len"]', '340');
  await setVal('#wallHeight', '270');
  await setVal('#floorType', 'باركيه');
  await setVal('#ceilingType', 'جبسوم بورد');
  await click('#btnAddOpening', 500);
  await click('#btnAddSymbol', 500);
  await click('#btnAddObstacle', 500);
  await shot('room');
  results.room = await p.evaluate(() => {
    const s = window.__orbitState;
    return { walls: s.project.room.walls.length, h: s.project.room.height, openings: s.project.openings.length, symbols: s.project.symbols.length, obstacles: s.project.obstacles.length, gap: Math.round(s.geo.gap) };
  });

  // 3) الكتالوج
  await click('.tab[data-tab="catalog"]', 400);
  for (const [t, w] of [['base', 90], ['base', 60], ['base', 60], ['wall', 90], ['wall', 60], ['tall', 60]]) {
    await p.click(`[data-add="${t}"][data-w="${w}"]`); await sleep(320);
  }
  await click('[data-decor="sink"]', 300);
  await click('[data-decor="hob"]', 300);
  await click('#btnAddCatalogItem', 500);
  await setVal('#ciCode', 'BA90');
  await setVal('#ciPrice', '4200');
  await click('#ciOk', 500);
  await click('[data-myitem]', 500);
  results.catalog = await p.evaluate(() => {
    const s = window.__orbitState;
    return { units: s.project.units.length, catalog: s.project.catalog.length, decor: s.project.decor.length };
  });

  // 4) تعديل وحدة
  await p.evaluate(() => { const s = window.__orbitState; const u = s.project.units[0]; s.selection = { kind: 'unit', id: u.id }; window.__plan.setSelection(s.selection); window.__plan.render(); });
  await click('.tab[data-tab="catalog"]', 400);
  await setVal('#unitEditor [data-u="width"]', '70');
  await setVal('#unitEditor [data-u="offset"]', '10');
  await sleep(500);
  results.unitEdit = await p.evaluate(() => {
    const u = window.__orbitState.project.units[0];
    return { width: u.width, offset: u.offset };
  });
  await shot('catalog');

  // 5) تحديد متعدد
  const pt = await p.evaluate(() => {
    const s = window.__orbitState;
    const u = s.project.units[1];
    const w = s.geo.walls.find(x => x.id === u.wallId);
    const q = window.__plan.w2s({ x: w.a.x + w.dir.x * (u.offset + u.width / 2), y: w.a.y + w.dir.y * (u.offset + u.width / 2) + w.normal.y * (u.depth / 2) });
    const r = document.querySelector('#canvas2d').getBoundingClientRect();
    return { x: r.left + q.x, y: r.top + q.y };
  });
  await p.keyboard.down('Shift'); await p.mouse.click(pt.x, pt.y); await p.keyboard.up('Shift');
  await sleep(400);
  results.multi = await p.evaluate(() => window.__orbitState.multi.size);

  // 6) الواجهة + مقاس يدوي
  await click('.vtab[data-view="elevation"]', 900);
  await shot('elevation');
  await click('#btnDim', 300);
  await p.mouse.click(500, 400); await sleep(200); await p.mouse.click(700, 400); await sleep(500);
  results.dims = await p.evaluate(() => (window.__orbitState.project.dims || []).length);
  await click('#btnDim', 200);

  // 7) 3D
  await click('.vtab[data-view="three"]', 2600);
  await p.mouse.move(600, 480); await p.mouse.down();
  for (let i = 0; i < 8; i++) { await p.mouse.move(600 + i * 14, 480 - i * 3); await sleep(40); }
  await p.mouse.up(); await sleep(600);
  await shot('3d');
  await click('#btnNight', 1800);
  await shot('3d-night');
  await click('#btnNight', 1500);
  results.gl = await p.evaluate(() => !!document.querySelector('#threeWrap canvas'));

  // 8) الكميات
  await click('.vtab[data-view="plan"]', 700);
  await click('.tab[data-tab="quote"]', 700);
  await setVal('#quoteBody [data-price="base"]', '3500');
  await sleep(600);
  await click('#btnAddExtra', 400);
  await setVal('#exName', 'تركيب');
  await setVal('#exPrice', '1800');
  await click('#exOk', 600);
  results.quote = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('#quoteBody tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim());
    const totalCell = document.querySelector('#quoteBody .total td:last-child');
    return { rows: rows.length, total: totalCell ? totalCell.textContent : null };
  });
  await shot('quote');

  // 9) المستندات
  const docs = ['quote', 'invoice', 'po', 'parts', 'cutting', 'worktop', 'plan'];
  results.docs = {};
  for (const d of docs) {
    await click('#btnDocs', 400);
    await p.click(`[data-doc="${d}"]`); await sleep(650);
    results.docs[d] = await p.evaluate(() => {
      const a = document.getElementById('printArea');
      return a ? a.innerText.replace(/\s+/g, ' ').trim().length : 0;
    });
  }
  await shot('doc');

  // 10) إحصائيات
  await click('#btnMore', 400);
  await click('#mStats', 600);
  results.stats = await p.evaluate(() => document.querySelector('#modalCard').innerText.replace(/\s+/g, ' ').slice(0, 200));
  await click('#stClose', 300);

  // 11) حفظ + إعادة تحميل
  await click('#btnSave', 900);
  await p.reload({ waitUntil: 'networkidle2' });
  await sleep(1600);
  results.afterReload = await p.evaluate(() => ({ name: document.querySelector('#projectName').textContent, units: window.__orbitState.project.units.length }));

  // 12) تراجع
  await click('.tab[data-tab="catalog"]', 300);
  const before = await p.evaluate(() => window.__orbitState.project.units.length);
  await p.click('[data-add="base"][data-w="40"]'); await sleep(500);
  await click('#btnUndo', 600);
  const after = await p.evaluate(() => window.__orbitState.project.units.length);
  results.undo = { before, after };

  // 13) موبايل
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await sleep(900);
  await shot('mobile');

  console.log(JSON.stringify({ errs, results }, null, 1));
  await b.close();
})().catch(e => { console.log('FAIL ' + e.message); process.exit(1); });
