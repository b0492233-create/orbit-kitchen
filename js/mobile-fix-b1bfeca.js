/* إصلاحات موبايل — أوربت كيتشن (390/360)
   بيحمّل ملف css/mobile-fix-b1bfeca.css، ودوس أي تبويب بيفتح الشيت */
(function () {
  if (!document.querySelector('link[data-ok-mobile-fix]')) {
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'css/mobile-fix-b1bfeca.css';
    l.setAttribute('data-ok-mobile-fix', '1');
    document.head.appendChild(l);
  }
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('.tabs .tab') : null;
    if (!t) return;
    if (!window.matchMedia('(max-width:900px)').matches) return;
    var p = document.querySelector('#panel');
    if (p && !p.classList.contains('open')) p.classList.add('open');
  }, true);
})();
