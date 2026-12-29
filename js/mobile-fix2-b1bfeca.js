/* إصلاحات موبايل — جولة ٢ (390/360)
   بيحمّل css/mobile-fix2-b1bfeca.css، بيفتح الشيت لما تدوس تبويب،
   وبيحوّل شريط «في تحديث جديد» لشريط مدمج جوه الشيت وهو مفتوح */
(function () {
  if (!document.querySelector('link[data-ok-mobile-fix2]')) {
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'css/mobile-fix2-b1bfeca.css';
    l.setAttribute('data-ok-mobile-fix2', '1');
    document.head.appendChild(l);
  }

  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.tabs .tab') : null;
    if (!t) return;
    if (!window.matchMedia('(max-width:900px)').matches) return;
    var p = document.querySelector('#panel');
    if (p && !p.classList.contains('open')) p.classList.add('open');
  }, true);

  function sync() {
    var upd = document.getElementById('okUpdate');
    var pnl = document.querySelector('#panel');
    if (!upd || !pnl) return;
    var mobile = window.matchMedia('(max-width:900px)').matches;
    var open = pnl.classList.contains('open');
    var docked = upd.hasAttribute('data-docked');
    if (mobile && open && !docked) {
      pnl.insertBefore(upd, pnl.firstChild);
      upd.setAttribute('data-docked', '1');
    } else if ((!mobile || !open) && docked) {
      document.body.appendChild(upd);
      upd.removeAttribute('data-docked');
    }
  }

  function boot() {
    var pnl = document.querySelector('#panel');
    if (pnl) new MutationObserver(sync).observe(pnl, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', sync);
    var tries = 0;
    (function wait() {
      if (document.getElementById('okUpdate') || tries++ > 40) { sync(); return; }
      setTimeout(wait, 100);
    })();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
