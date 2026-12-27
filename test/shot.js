const puppeteer = require('puppeteer-core');
const fs = require('fs');

(async () => {
  const b = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--font-render-hinting=none'],
  });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 200)); });

  await p.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await p.goto('http://127.0.0.1:8123/', { waitUntil: 'networkidle2' });
  await new Promise(r => setTimeout(r, 1500));
  await p.screenshot({ path: '/downloads/ok-1-plan.png' });

  // إضافة وحدات من الكتالوج
  await p.click('.tab[data-tab="catalog"]');
  await new Promise(r => setTimeout(r, 300));
  for (const sel of ['[data-add="base"][data-w="80"]', '[data-add="base"][data-w="60"]', '[data-add="wall"][data-w="80"]', '[data-add="tall"][data-w="60"]']) {
    const el = await p.$(sel);
    if (el) await el.click();
    await new Promise(r => setTimeout(r, 150));
  }
  const counts = await p.evaluate(() => ({
    units: document.querySelectorAll('.unit-row').length,
    total: (document.querySelector('#quoteBody .total td:last-child') || {}).textContent,
    editorVisible: !document.querySelector('#unitEditor').classList.contains('hidden'),
  }));

  // كميات
  await p.click('.tab[data-tab="quote"]');
  await new Promise(r => setTimeout(r, 300));
  await p.screenshot({ path: '/downloads/ok-2-quote.png' });

  // واجهة
  await p.click('.vtab[data-view="elevation"]');
  await new Promise(r => setTimeout(r, 600));
  await p.screenshot({ path: '/downloads/ok-3-elev.png' });

  // 3D
  await p.click('.vtab[data-view="three"]');
  await new Promise(r => setTimeout(r, 2500));
  const gl = await p.evaluate(() => {
    const c = document.querySelector('#threeWrap canvas');
    return { hasCanvas: !!c, w: c ? c.width : 0, h: c ? c.height : 0 };
  });
  await p.screenshot({ path: '/downloads/ok-4-3d.png' });

  // موبايل
  await p.click('.vtab[data-view="plan"]');
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await new Promise(r => setTimeout(r, 900));
  await p.screenshot({ path: '/downloads/ok-5-mobile.png' });

  console.log(JSON.stringify({ counts, gl, errs }, null, 1));
  await b.close();
})();
