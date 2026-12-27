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
