/* TwiShell site interactions: header, reveal, hero preview, copy, Pocket-8 art, and demo shortcuts. */
(function () {
  'use strict';

  var root = document.documentElement;
  if (root.getAttribute('data-embed') === 'shell') return;

  var prefersReduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function motionOff() {
    return prefersReduce || root.dataset.reduce === 'true';
  }
  function shellToast(msg) {
    if (window.TwiShell && typeof window.TwiShell.toast === 'function') window.TwiShell.toast(msg);
  }

  /* ---------------------------------------------------------------- header */
  function initHeader() {
    var header = document.querySelector('.site-header');
    var toggle = document.querySelector('.nav-toggle');
    var menu = document.getElementById('mobileMenu');
    var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-links a[href^="#"]'));
    var sectionIds = ['moods', 'demo', 'store', 'browser', 'emulators', 'devices', 'install'];
    var ticking = false;

    function closeMenu() {
      if (!menu || !toggle) return;
      menu.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'Open menu');
    }
    function openMenu() {
      if (!menu || !toggle) return;
      menu.classList.add('is-open');
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'Close menu');
    }

    if (toggle && menu) {
      toggle.addEventListener('click', function (e) {
        e.stopPropagation();
        if (menu.classList.contains('is-open')) closeMenu(); else openMenu();
      });
      menu.addEventListener('click', function (e) {
        if (e.target && e.target.closest && e.target.closest('a')) closeMenu();
      });
      document.addEventListener('click', function (e) {
        if (!menu.classList.contains('is-open')) return;
        if (header && !header.contains(e.target)) closeMenu();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeMenu();
      });
      window.addEventListener('resize', function () {
        if (window.innerWidth > 960) closeMenu();
      });
    }

    function update() {
      ticking = false;
      if (header) header.classList.toggle('is-scrolled', (window.scrollY || 0) > 8);
      var probe = (window.scrollY || 0) + 150;
      var current = '';
      sectionIds.forEach(function (id) {
        var el = document.getElementById(id);
        if (el && el.offsetTop <= probe) current = id;
      });
      navLinks.forEach(function (a) {
        a.classList.toggle('is-current', current !== '' && a.getAttribute('href') === '#' + current);
      });
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
  }

  /* ---------------------------------------------------------------- reveals */
  function initReveal() {
    var els = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!els.length) return;
    if (motionOff() || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -36px 0px' });
    els.forEach(function (el) { io.observe(el); });
    // Safety net: anything still hidden after the load event gets shown.
    window.setTimeout(function () {
      els.forEach(function (el) {
        var rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight && rect.bottom > 0) el.classList.add('is-visible');
      });
    }, 600);
  }

  /* ------------------------------------------------------------- hero switch */
  function initHero() {
    var hero = document.getElementById('heroDevice');
    var buttons = Array.prototype.slice.call(document.querySelectorAll('[data-hero-mode]'));
    if (!hero || !buttons.length) return;
    function apply(mode) {
      mode = mode === '3ds' ? '3ds' : 'ds';
      hero.setAttribute('data-mode', mode);
      buttons.forEach(function (btn) {
        var on = btn.getAttribute('data-hero-mode') === mode;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    buttons.forEach(function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-hero-mode') === hero.getAttribute('data-mode') ? 'true' : 'false');
      btn.addEventListener('click', function () {
        apply(btn.getAttribute('data-hero-mode'));
      });
    });
    apply(hero.getAttribute('data-mode') || 'ds');
  }

  /* --------------------------------------------------------------------- FAQ */
  function initFaq() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.faq-item'));
    items.forEach(function (item) {
      item.addEventListener('toggle', function () {
        if (!item.open) return;
        items.forEach(function (other) {
          if (other !== item && other.open) other.open = false;
        });
      });
    });
  }

  /* -------------------------------------------------------------------- copy */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }
  function handleCopy(btn) {
    var id = btn.getAttribute('data-copy-target');
    var el = id ? document.getElementById(id) : null;
    if (!el) return;
    var text = (el.innerText || el.textContent || '').replace(/\u00a0/g, ' ');
    var original = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', original);
    copyText(text).then(function (ok) {
      btn.textContent = ok ? 'Copied!' : 'Copy failed';
      shellToast(ok ? 'Commands copied to clipboard' : 'Could not copy \u2014 select the text and copy it manually');
      window.clearTimeout(btn._copyTimer);
      btn._copyTimer = window.setTimeout(function () { btn.textContent = original; }, 1800);
    });
  }

  /* ------------------------------------------------------- site hooks → demo */
  function scrollToDemo() {
    var demo = document.getElementById('demo');
    if (!demo) return;
    try { demo.scrollIntoView({ behavior: motionOff() ? 'auto' : 'smooth', block: 'start' }); }
    catch (e) { demo.scrollIntoView(); }
  }

  function initSiteHooks() {
    var demoSection = document.getElementById('demo');
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;

      var copyBtn = t.closest('[data-copy-target]');
      if (copyBtn) { handleCopy(copyBtn); return; }

      var heroBtn = t.closest('[data-hero-mode]');
      if (heroBtn) return; // handled by initHero

      var modeBtn = t.closest('[data-set-mode]');
      if (modeBtn && !modeBtn.closest('#device') && window.TwiShell) {
        e.preventDefault();
        window.TwiShell.setMode(modeBtn.getAttribute('data-set-mode'), { toast: true });
        if (modeBtn.hasAttribute('data-jump-demo') || !modeBtn.closest('#demo')) scrollToDemo();
        return;
      }

      var gameBtn = t.closest('[data-demo-game]');
      if (gameBtn) {
        e.preventDefault();
        scrollToDemo();
        if (window.TwiShell) window.TwiShell.launchGame(gameBtn.getAttribute('data-demo-game'));
        return;
      }

      var browserBtn = t.closest('[data-demo-browser]');
      if (browserBtn) {
        e.preventDefault();
        scrollToDemo();
        if (window.TwiShell) {
          var target = browserBtn.getAttribute('data-demo-browser');
          if (typeof window.TwiShell.openBrowser === 'function') window.TwiShell.openBrowser(target);
          else window.TwiShell.openApp('browser');
        }
        return;
      }

      var openBtn = t.closest('[data-demo-open]');
      if (openBtn) {
        var appId = openBtn.getAttribute('data-demo-open');
        if (!demoSection || !demoSection.contains(openBtn)) {
          e.preventDefault();
          scrollToDemo();
        }
        if (window.TwiShell) window.TwiShell.openApp(appId);
        return;
      }
    });
  }

  /* ------------------------------------------------- Pocket-8 decorative LCDs */
  function initPocketDemo() {
    if (!window.Pocket8 || !window.POCKET8_ROMS) return;
    var beat = window.POCKET8_ROMS.filter(function (r) { return r.id === 'bytebeat'; })[0];
    if (!beat) return;
    var canvases = [
      document.getElementById('p8Preview'),
      document.getElementById('heroPocketCanvas')
    ].filter(Boolean);
    if (!canvases.length) return;

    // The big card preview runs Byte Beat, so highlight that chip.
    var chips = document.querySelectorAll('.p8-games span');
    Array.prototype.forEach.call(chips, function (chip, i) { chip.classList.toggle('is-on', i === 2); });

    var cpu;
    try {
      cpu = new window.Pocket8.Chip8();
      cpu.load(window.Pocket8.decodeRom(beat));
    } catch (e) { return; }

    var visible = !('IntersectionObserver' in window);
    if (!visible) {
      var seen = new Map();
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) { seen.set(entry.target, entry.isIntersecting); });
        visible = false;
        seen.forEach(function (on) { if (on) visible = true; });
      }, { threshold: 0.02 });
      canvases.forEach(function (c) { seen.set(c, false); io.observe(c); });
      visible = false;
      seen.forEach(function (on) { if (on) visible = true; });
    }

    function paint() {
      canvases.forEach(function (c) {
        try { cpu.render(c, beat.lcd); } catch (e) {}
      });
    }

    var last = 0, acc = 0, tapFrames = 0, staticDrawn = false;
    function loop(now) {
      window.requestAnimationFrame(loop);
      if (!visible) { last = now; return; }
      if (!last) last = now;
      var dt = Math.min(100, Math.max(0, now - last));
      last = now;
      if (motionOff()) {
        if (!staticDrawn) {
          staticDrawn = true;
          for (var i = 0; i < 24; i++) { cpu.tickTimers(); cpu.cycle(); }
          paint();
        }
        return;
      }
      staticDrawn = false;
      acc += dt;
      var steps = 0;
      var frameMs = 1000 / 60;
      while (acc >= frameMs && steps < 4) {
        if (tapFrames > 0) {
          tapFrames--;
          if (tapFrames === 0) cpu.setKey(5, false);
        } else if (cpu.V[3] >= cpu.V[5] && cpu.V[3] <= cpu.V[5] + 11) {
          cpu.setKey(5, true);
          tapFrames = 4;
        }
        cpu.tickTimers();
        cpu.cycle();
        acc -= frameMs;
        steps++;
      }
      if (acc > 120) acc = 0;
      paint();
    }
    window.requestAnimationFrame(loop);
  }

  /* --------------------------------------------------------------------- init */
  initHeader();
  initReveal();
  initHero();
  initFaq();
  initSiteHooks();
  initPocketDemo();
})();
