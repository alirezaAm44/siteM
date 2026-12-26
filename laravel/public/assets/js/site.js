(function () {
  'use strict';

  /* Mobile drawer */
  var openBtn = document.querySelector('[data-drawer-open]');
  var drawer = document.querySelector('.mobile-drawer');
  var backdrop = document.querySelector('.mobile-drawer-backdrop');
  function setDrawer(open) {
    if (!drawer || !backdrop) return;
    drawer.hidden = !open;
    backdrop.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
  }
  if (openBtn) openBtn.addEventListener('click', function () { setDrawer(true); });
  document.querySelectorAll('[data-drawer-close]').forEach(function (el) {
    el.addEventListener('click', function () { setDrawer(false); });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') setDrawer(false);
  });

  /* Hero slider */
  var hero = document.querySelector('[data-hero]');
  if (hero) {
    var slides = Array.prototype.slice.call(hero.querySelectorAll('[data-slide]'));
    var dots = Array.prototype.slice.call(hero.querySelectorAll('[data-hero-dot]'));
    var current = 0;
    var rtl = document.documentElement.dir === 'rtl';
    function show(index) {
      if (slides.length === 0) return;
      current = (index + slides.length) % slides.length;
      slides.forEach(function (slide, i) { slide.classList.toggle('active', i === current); });
      dots.forEach(function (dot, i) { dot.classList.toggle('dot-active', i === current); });
    }
    function next() { show(current + 1); }
    function prev() { show(current - 1); }
    var prevBtn = hero.querySelector('[data-hero-prev]');
    var nextBtn = hero.querySelector('[data-hero-next]');
    // In RTL the visual "next" chevron points left; keep semantics stable:
    // prev button moves forward in RTL layouts.
    if (prevBtn) prevBtn.addEventListener('click', function () { rtl ? next() : prev(); });
    if (nextBtn) nextBtn.addEventListener('click', function () { rtl ? prev() : next(); });
    dots.forEach(function (dot) {
      dot.addEventListener('click', function () { show(parseInt(dot.getAttribute('data-hero-dot'), 10) || 0); });
    });
    if (slides.length > 1) {
      var timer = setInterval(next, 6000);
      hero.addEventListener('mouseenter', function () { clearInterval(timer); });
      hero.addEventListener('mouseleave', function () { timer = setInterval(next, 6000); });
      var touchX = null;
      hero.addEventListener('touchstart', function (e) { touchX = e.changedTouches[0].clientX; }, { passive: true });
      hero.addEventListener('touchend', function (e) {
        if (touchX === null) return;
        var dx = e.changedTouches[0].clientX - touchX;
        if (Math.abs(dx) > 48) { dx < 0 ? next() : prev(); }
        touchX = null;
      }, { passive: true });
    }
  }

  /* Donate amount presets (Toman) */
  var presetsWrap = document.querySelector('[data-presets]');
  var amountInput = document.getElementById('amount_toman');
  if (presetsWrap && amountInput) {
    presetsWrap.querySelectorAll('.preset').forEach(function (btn) {
      btn.addEventListener('click', function () {
        presetsWrap.querySelectorAll('.preset').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        amountInput.value = btn.getAttribute('data-toman') || '';
      });
    });
    amountInput.addEventListener('input', function () {
      presetsWrap.querySelectorAll('.preset').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-toman') === amountInput.value);
      });
    });
  }

  /* Copy current page link */
  document.querySelectorAll('[data-copy-link]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var status = btn.parentElement.querySelector('[data-copy-status]');
      function done(text) { if (status) status.textContent = text; }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(window.location.href).then(
          function () { done(btn.getAttribute('data-copied') || ''); },
          function () { done(window.location.href); }
        );
      } else {
        done(window.location.href);
      }
    });
  });
})();
