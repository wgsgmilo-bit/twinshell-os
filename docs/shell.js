/* TwiShell — live shell logic for the TwiShell web demo and Android preview. */
(function () {
  'use strict';

  var DATA = window.TWISHELL_DATA || {};
  var FIXED = DATA.FIXED_APPS || [];
  var STORE = DATA.STORE_APPS || [];
  var EMULATORS = DATA.EMULATORS || [];
  var device = document.getElementById('device');
  if (!device) return;
  var topView = document.getElementById('topView');
  var bottomView = document.getElementById('bottomView');
  var ANDROID = !!(window.TwiBridge && typeof window.TwiBridge.isAndroidShell === 'function' && window.TwiBridge.isAndroidShell());
  var EMBED = document.documentElement.getAttribute('data-embed') === 'shell';
  var STORAGE_KEY = 'twishell.v1';
  var CATS = ['all', 'Web', 'Art', 'Media', 'Dev', 'Office'];
  var SAMPLE_GAME_IDS = ['pong', 'starfall', 'bytebeat'];

  var saved = loadSaved();
  var state = freshState(saved);
  var p8 = null;
  var audioCtx = null, audioOsc = null, audioGain = null, audioOn = false;
  var installTimer = null;
  var noteSaveTimer = null;
  var toastTimer = null;
  var bootTimers = [];
  var shellArmed = false;
  var keyPulseTimers = {};

  /* ------------------------------------------------------------------ utils */
  function loadSaved() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') || {}; } catch (e) { return {}; }
  }

  function defaultNote() {
    return {
      id: 'welcome',
      title: 'Welcome to TwiShell',
      body: 'Two screens, one tiny universe.\n\nThis note is real: type here, press L or R to swap looks, and it stays.\n\nTry Pocket-8 from the Arcade tile, or open Store and install a Linux app in the demo.',
      updated: Date.now()
    };
  }

  function normalizeNote(n, i) {
    return {
      id: typeof n.id === 'string' && n.id ? n.id : 'n-' + i + '-' + Date.now(),
      title: typeof n.title === 'string' ? n.title.slice(0, 80) : '',
      body: typeof n.body === 'string' ? n.body.slice(0, 6000) : '',
      updated: typeof n.updated === 'number' ? n.updated : Date.now()
    };
  }

  function freshState(src) {
    var prefersReduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var notes = Array.isArray(src.notes) && src.notes.length ? src.notes.map(normalizeNote) : [defaultNote()];
    var current = notes.filter(function (n) { return n.id === src.currentNoteId; })[0] || notes[0];
    var installed = Array.isArray(src.installed) ? src.installed.filter(function (id, i, arr) {
      return arr.indexOf(id) === i && STORE.some(function (a) { return a.id === id; });
    }) : [];
    return {
      mode: src.mode === '3ds' ? '3ds' : 'ds',
      screen: 'home',
      selected: 0,
      installed: installed,
      store: { selectedId: STORE[0] ? STORE[0].id : '', filter: 'all', installing: null, progress: 0 },
      emu: {
        selected: 'pocket8',
        game: null,
        selectedGame: SAMPLE_GAME_IDS.indexOf(src.lastGame) !== -1 ? src.lastGame : 'pong'
      },
      browser: { history: [{ kind: 'start', input: '', view: { type: 'start' } }], index: 0, input: '', view: { type: 'start' } },
      browserRecents: Array.isArray(src.browserRecents) ? src.browserRecents.slice(0, 6) : [],
      notes: notes,
      currentNoteId: current.id,
      linuxApp: null,
      sound: src.sound !== false,
      reduceMotion: typeof src.reduceMotion === 'boolean' ? src.reduceMotion : prefersReduce,
      sleeping: false,
      booting: false
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        mode: state.mode,
        installed: state.installed,
        notes: state.notes,
        currentNoteId: state.currentNoteId,
        sound: state.sound,
        reduceMotion: state.reduceMotion,
        lastGame: state.emu.selectedGame,
        browserRecents: state.browserRecents
      }));
    } catch (e) {}
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ico(name, cls) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }

  function logo() {
    return '<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#i-logo"></use></svg>';
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  function modeName(mode) { return (mode || state.mode) === 'ds' ? 'DS Mode' : '3DS Mode'; }

  function timeParts() {
    var d = new Date();
    var time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    var wd = d.toLocaleDateString('en-US', { weekday: 'short' });
    var dd = String(d.getDate()).padStart(2, '0');
    var mm = String(d.getMonth() + 1).padStart(2, '0');
    var h = d.getHours();
    return {
      time: time,
      dsTime: dd + '/' + mm + ' (' + wd + ') ' + time,
      shortDate: d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase(),
      longDate: d.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' }),
      greet: h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
    };
  }

  function tickClocks() {
    var t = timeParts();
    var all = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
    all('#device .os-status-ds .os-time').forEach(function (el) { el.textContent = t.dsTime; });
    all('#device .os-status-3ds .os-time').forEach(function (el) { el.textContent = t.time; });
    all('#device .os-status-3ds .os-date').forEach(function (el) { el.textContent = t.shortDate; });
    all('#device .home-bigtime').forEach(function (el) { el.textContent = t.time; });
    all('#device .home-greet').forEach(function (el) { el.textContent = t.greet.toUpperCase(); });
    all('#device .home-bigdate').forEach(function (el) { el.textContent = t.longDate; });
    all('[data-clock-short]').forEach(function (el) { el.textContent = t.dsTime; });
    all('[data-clock-time]').forEach(function (el) { el.textContent = t.time; });
  }

  function getRoms() { return window.POCKET8_ROMS || []; }

  function getRom(id) {
    var roms = getRoms();
    return roms.filter(function (r) { return r.id === id; })[0] || roms[0] || null;
  }

  function timeAgo(ts) {
    var diff = Math.max(0, Date.now() - ts);
    var m = Math.floor(diff / 60000);
    if (m < 1) return 'now';
    if (m < 60) return m + 'm';
    var h = Math.floor(m / 60);
    if (h < 24) return h + 'h';
    return Math.floor(h / 24) + 'd';
  }

  function androidCall(name) {
    if (!ANDROID) return null;
    try {
      var fn = window.TwiBridge[name];
      if (typeof fn !== 'function') return null;
      var args = Array.prototype.slice.call(arguments, 1);
      return fn.apply(window.TwiBridge, args);
    } catch (e) { return null; }
  }

  /* ------------------------------------------------------------------ toast */
  function toast(message, ms) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, ms || 2400);
  }

  /* --------------------------------------------------------------- home apps */
  function getHomeApps() {
    var apps = FIXED.map(function (a) { return a; });
    state.installed.forEach(function (id) {
      var a = STORE.filter(function (s) { return s.id === id; })[0];
      if (!a) return;
      apps.push({
        id: a.id, title: a.name, icon: a.icon, color: a.color,
        group: 'Linux app \u00B7 ' + a.cat, short: a.tagline, tag: a.level
      });
    });
    return apps;
  }

  function clampSelection() {
    var apps = getHomeApps();
    if (!apps.length) { state.selected = 0; return; }
    if (state.selected > apps.length - 1) state.selected = apps.length - 1;
    if (state.selected < 0) state.selected = 0;
  }

  function perPage() { return state.mode === 'ds' ? 12 : 8; }

  function selectionPage() {
    var n = getHomeApps().length;
    var pages = Math.max(1, Math.ceil(n / perPage()));
    return Math.min(pages - 1, Math.floor(state.selected / perPage()));
  }

  function moveSelection(dir) {
    if (state.screen !== 'home') return;
    var apps = getHomeApps();
    var total = apps.length;
    var cols = 4, rows = state.mode === 'ds' ? 3 : 2;
    var pp = perPage();
    var page = Math.floor(state.selected / pp);
    var local = state.selected % pp;
    var col = local % cols, row = Math.floor(local / cols);
    if (dir === 'LEFT') col = Math.max(0, col - 1);
    else if (dir === 'RIGHT') col = Math.min(cols - 1, col + 1);
    else if (dir === 'UP') row = Math.max(0, row - 1);
    else if (dir === 'DOWN') row = Math.min(rows - 1, row + 1);
    var next = page * pp + row * cols + col;
    if (next >= total) next = total - 1;
    if (next !== state.selected) {
      state.selected = next;
      render();
    }
  }

  function movePage(dir) {
    if (state.screen !== 'home') return;
    var total = getHomeApps().length, pp = perPage();
    var pages = Math.max(1, Math.ceil(total / pp));
    var page = selectionPage();
    var nextPage = Math.min(pages - 1, Math.max(0, page + dir));
    if (nextPage === page) return;
    state.selected = Math.min(total - 1, nextPage * pp);
    render();
  }

  function openSelected() {
    if (state.screen === 'home') {
      var app = getHomeApps()[state.selected];
      if (app) openApp(app.id);
    } else if (state.screen === 'store') {
      storePrimary();
    } else if (state.screen === 'emu') {
      var e = selectedEmulator();
      if (state.emu.game) return;
      if (e.id === 'pocket8') launchGame(state.emu.selectedGame || 'pong');
      else openEmulator(e);
    } else if (state.screen === 'browser') {
      var input = document.getElementById('browserInput');
      if (input) input.focus();
    }
  }

  function leaveGame() {
    if (p8) stopP8();
    state.emu.game = null;
  }

  function openApp(id) {
    if (id === 'home') { goHome(); return; }
    if (id === 'emulators') id = 'emu';
    if (id === 'p8') {
      launchGame(state.emu.selectedGame || 'pong');
      return;
    }
    if (FIXED.some(function (a) { return a.id === id; })) {
      if (id !== 'emu' || state.emu.game) leaveGame();
      state.screen = id;
      if (id === 'store') ensureStoreSelection();
      render();
      return;
    }
    if (STORE.some(function (a) { return a.id === id; })) {
      if (state.installed.indexOf(id) !== -1) {
        leaveGame();
        state.linuxApp = id;
        state.screen = 'linux';
        render();
      } else {
        state.store.filter = 'all';
        state.store.selectedId = id;
        if (state.screen !== 'store') { leaveGame(); state.screen = 'store'; }
        render();
      }
    }
  }

  function goHome() {
    leaveGame();
    state.screen = 'home';
    render();
  }

  function setMode(mode, opts) {
    mode = mode === '3ds' ? '3ds' : 'ds';
    if (state.mode === mode) {
      if (opts && opts.toast) toast(modeName(mode) + ' is already on');
      return;
    }
    state.mode = mode;
    saveState();
    render();
    if (!opts || opts.toast !== false) toast(modeName(mode) + ' \u00B7 same apps, new bones');
  }

  /* -------------------------------------------------------------- top views */
  function statusBar(crumb) {
    if (state.mode === 'ds') {
      var t0 = timeParts();
      return '<div class="os-status os-status-ds">' +
        '<span class="os-pill">' + esc(crumb === 'Home' ? 'Internet' : crumb) + '</span>' +
        '<span class="os-stars">\u2726 48</span>' +
        '<div class="os-status-r"><span class="os-time">' + t0.dsTime + '</span><span class="os-batt"><i></i></span></div>' +
        '</div>';
    }
    var t = timeParts();
    return '<div class="os-status os-status-3ds">' +
      '<div class="os-status-l"><span class="os-mark">' + logo() + '</span><span class="os-status-tag">3DS MODE</span><span class="os-sep">\u00B7</span><span class="os-crumb">' + esc(crumb) + '</span></div>' +
      '<div class="os-status-r">' + ico('wifi', 'os-wifi') + '<span class="os-time">' + t.time + '</span><span class="os-date">' + t.shortDate + '</span><span class="os-batt"><i></i></span></div>' +
      '</div>';
  }

  function renderHomeTop(apps, app) {
    var t = timeParts();
    return '<div class="app-view view-home">' + statusBar('Home') +
      '<div class="home-top" style="--accent:' + app.color + '">' +
        '<div class="home-clock">' +
          '<span class="home-greet">' + esc(t.greet.toUpperCase()) + '</span>' +
          '<strong class="home-bigtime">' + t.time + '</strong>' +
          '<span class="home-bigdate">' + esc(t.longDate) + '</span>' +
          '<span class="home-pill"><i></i>' + modeName() + ' \u00B7 ' + apps.length + ' apps</span>' +
        '</div>' +
        '<div class="home-preview">' +
          '<span class="home-kicker">TwiShell \u00B7 ' + esc(app.group) + '</span>' +
          '<div class="home-icon-lg">' + ico(app.icon) + '</div>' +
          '<h2 class="home-name">' + esc(app.title) + '</h2>' +
          '<p class="home-desc">' + esc(app.short) + '</p>' +
          '<div class="home-tags"><span class="home-tag"><kbd>A</kbd> Open</span><span class="home-tag home-tag-ghost">' + esc(app.tag || 'Pre-installed') + '</span></div>' +
        '</div>' +
        '<div class="home-hints"><span><kbd>L</kbd><kbd>R</kbd> swap look</span><span>D-pad to choose \u00B7 A to open</span></div>' +
      '</div>' +
      '</div>';
  }

  function renderTop() {
    if (state.screen === 'home') {
      var apps = getHomeApps();
      var app = apps[Math.min(state.selected, apps.length - 1)] || FIXED[0];
      return renderHomeTop(apps, app);
    }
    if (state.screen === 'browser') return renderBrowserTop();
    if (state.screen === 'store') return renderStoreTop();
    if (state.screen === 'emu') return renderEmuTop();
    if (state.screen === 'settings') return renderSettingsTop();
    if (state.screen === 'notes') return renderNotesTop();
    if (state.screen === 'linux') return renderLinuxTop();
    return renderHomeTop(getHomeApps(), getHomeApps()[0]);
  }

  /* ------------------------------------------------------------ core render */
  function render() {
    clampSelection();
    device.dataset.mode = state.mode;
    device.dataset.reduce = state.reduceMotion ? 'true' : 'false';
    device.dataset.screen = state.screen;
    document.documentElement.dataset.reduce = state.reduceMotion ? 'true' : 'false';
    var topScreen = document.getElementById('screenTop');
    var bottomScreen = document.getElementById('screenBottom');
    if (topScreen) topScreen.dataset.app = state.screen;
    if (bottomScreen) bottomScreen.dataset.app = state.screen;
    topView.innerHTML = renderTop();
    bottomView.innerHTML = renderBottom();
    afterRender();
    updateSidePanel();
    applyEmbedFit();
  }

  /* ------------------------------------------------------------- browser top */
  function renderBrowserTop() {
    var b = state.browser;
    var canBack = browserCanGo(-1), canFwd = browserCanGo(1);
    return '<div class="app-view view-browser">' + statusBar('Browser') +
      '<div class="browser-chrome"><div class="b-chrome-row">' +
        '<button class="b-icon-btn" type="button" data-browser-action="back" aria-label="Back"' + (canBack ? '' : ' disabled') + '>' + ico('arrow-left') + '</button>' +
        '<button class="b-icon-btn" type="button" data-browser-action="forward" aria-label="Forward"' + (canFwd ? '' : ' disabled') + '>' + ico('arrow') + '</button>' +
        '<button class="b-icon-btn" type="button" data-browser-action="refresh" aria-label="Reload page">' + ico('refresh') + '</button>' +
        '<form class="b-omnibox" id="browserForm" autocomplete="off" role="search">' + ico('globe') +
          '<input id="browserInput" type="text" inputmode="search" enterkeyhint="go" placeholder="Search Wikipedia or enter a URL" aria-label="Search Wikipedia or enter a URL" spellcheck="false" autocapitalize="off" value="' + esc(b.input) + '">' +
          '<button class="b-go" type="submit">Go</button>' +
        '</form>' +
      '</div></div>' +
      '<div class="browser-viewport" id="browserViewport">' + renderBrowserView(b.view || { type: 'start' }) + '</div>' +
    '</div>';
  }

  function renderBrowserView(v) {
    if (v.type === 'loading') {
      return '<div class="b-state"><div class="b-spinner"></div><h3>' + esc(v.label || 'Loading\u2026') + '</h3><p>' + esc(v.note || 'Talking to Wikipedia over a real network request.') + '</p></div>';
    }
    if (v.type === 'results') {
      if (!v.results.length) {
        return '<div class="b-state"><div class="b-state-icon">' + ico('globe') + '</div><h3>No results for \u201C' + esc(v.query) + '\u201D</h3><p>Try a shorter phrase, a different spelling, or open Wikipedia directly.</p><button class="btn-os btn-os-primary" type="button" data-browser-go="handheld game console">Try \u201Chandheld game console\u201D</button></div>';
      }
      return '<div class="b-results">' +
        '<div class="b-results-head">Wikipedia results \u00B7 ' + v.results.length + ' for \u201C' + esc(v.query) + '\u201D</div>' +
        v.results.map(function (r) {
          return '<button class="b-result" type="button" data-browser-title="' + esc(r.title) + '"><strong>' + esc(r.title) + '</strong><span>' + esc(r.snippet) + '</span></button>';
        }).join('') +
        '<p class="b-results-foot">Tap a result to open it in reader mode. Summaries come live from the Wikipedia API.</p>' +
      '</div>';
    }
    if (v.type === 'article') {
      var paras = (v.extract || '').split(/\n{2,}/).map(function (p) { return p.trim(); }).filter(Boolean).slice(0, 7);
      var body = paras.length ? paras.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('')
        : '<p>Wikipedia has no intro summary for this page. Open the full article to read it on Wikipedia.</p>';
      return '<div class="b-article">' +
        '<div class="b-art-kicker"><span>Wikipedia \u00B7 reader mode</span><button type="button" data-browser-open-ext="' + esc(v.url) + '">Open on Wikipedia</button></div>' +
        '<div class="b-art-head">' +
          (v.thumb ? '<img src="' + esc(v.thumb) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' : '') +
          '<div><h3>' + esc(v.title) + '</h3><p>From Wikipedia, the free encyclopedia</p></div>' +
        '</div>' +
        '<div class="b-article-body">' + body + '</div>' +
        '<div class="b-article-foot"><small>Reader mode strips ads, scripts and clutter.</small><button class="b-link-btn" type="button" data-browser-open-ext="' + esc(v.url) + '">Full article \u2197</button></div>' +
      '</div>';
    }
    if (v.type === 'embed') {
      return '<div class="b-embed">' +
        '<div class="b-embed-bar">' + ico('lock') + '<span>' + esc(v.url) + '</span><button class="b-link-btn" type="button" data-browser-open-ext="' + esc(v.url) + '">New tab \u2197</button></div>' +
        '<iframe src="' + esc(v.url) + '" title="' + esc(v.title || 'Web page') + '" loading="lazy" referrerpolicy="no-referrer"></iframe>' +
      '</div>';
    }
    if (v.type === 'external') {
      return '<div class="b-state">' +
        '<div class="b-state-icon">' + ico('shield') + '</div>' +
        '<h3>' + esc(v.title || 'Open this site in a new tab') + '</h3>' +
        '<p>' + esc(v.host) + ' does not let other pages embed it, so it cannot load inside TwiShell\u2019s demo window. Open it in a new tab instead.</p>' +
        '<button class="btn-os btn-os-primary" type="button" data-browser-open-ext="' + esc(v.url) + '">' + ico('external') + ' Open ' + esc(v.host) + '</button>' +
        '<button class="btn-os btn-os-ghost" type="button" data-browser-go="CHIP-8">Search Wikipedia instead</button>' +
      '</div>';
    }
    if (v.type === 'error') {
      return '<div class="b-state">' +
        '<div class="b-state-icon">' + ico('globe') + '</div>' +
        '<h3>' + esc(v.title || 'Could not load that page') + '</h3>' +
        '<p>' + esc(v.message || 'Check your connection and try again.') + '</p>' +
        (v.retry ? '<button class="btn-os btn-os-primary" type="button" data-browser-action="retry">Try again</button>' : '') +
        '<button class="btn-os btn-os-ghost" type="button" data-browser-go="handheld game console">Search Wikipedia instead</button>' +
      '</div>';
    }
    return '<div class="b-start">' +
      '<div class="b-start-head"><div class="b-start-logo">' + ico('globe') + '</div><div><h2>Browser</h2><p>Search Wikipedia, read a real article, or try a site that allows embedding.</p></div></div>' +
      '<div class="b-chips">' +
        '<button class="b-chip" type="button" data-browser-go="handheld game console">' + ico('globe') + ' handheld game console</button>' +
        '<button class="b-chip" type="button" data-browser-go="pixel art">' + ico('globe') + ' pixel art</button>' +
        '<button class="b-chip" type="button" data-browser-go="CHIP-8">' + ico('globe') + ' CHIP-8</button>' +
      '</div>' +
      '<div class="b-quick">' +
        '<button type="button" data-browser-go="https://example.com"><strong>example.com</strong><small>Loads inside this window</small></button>' +
        '<button type="button" data-browser-go="https://neverssl.com"><strong>neverssl.com</strong><small>Loads inside this window</small></button>' +
        '<button type="button" data-browser-go="https://en.wikipedia.org/wiki/Handheld_game_console"><strong>Wikipedia</strong><small>Reader mode article</small></button>' +
      '</div>' +
    '</div>';
  }

  /* ------------------------------------------------------------ browser logic */
  var EMBED_HOSTS = ['example.com', 'example.org', 'example.net', 'neverssl.com'];

  function browserCurrent() {
    var b = state.browser;
    return b.index >= 0 ? b.history[b.index] || null : null;
  }

  function browserCanGo(dir) {
    var b = state.browser;
    return b.index + dir >= 0 && b.index + dir < b.history.length;
  }

  function browserGo(dir) {
    var b = state.browser;
    if (!browserCanGo(dir)) return;
    b.index += dir;
    var entry = b.history[b.index];
    b.input = entry.input || '';
    b.view = entry.view;
    render();
  }

  function browserPush(entry) {
    var b = state.browser;
    b.history = b.history.slice(0, b.index + 1);
    b.history.push(entry);
    if (b.history.length > 25) b.history.shift();
    b.index = b.history.length - 1;
    b.input = entry.input || '';
    b.view = entry.view;
    render();
  }

  function addRecent(type, label, value) {
    var list = state.browserRecents.filter(function (r) { return !(r.type === type && r.value === value); });
    list.unshift({ type: type, label: label, value: value });
    state.browserRecents = list.slice(0, 6);
    saveState();
  }

  function replayRecent(i) {
    var r = state.browserRecents[i];
    if (!r) return;
    if (r.type === 'search') startSearch(r.value);
    else if (r.type === 'article') startArticle(r.value);
    else startUrl(r.value);
  }

  function looksLikeUrl(s) {
    if (/^https?:\/\//i.test(s)) return true;
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+([\/?#:].*)?$/i.test(s) && !/\s/.test(s);
  }

  function normalizeUrl(raw) {
    var s = (raw || '').trim();
    if (!s) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = 'https://' + s;
    try {
      var u = new URL(s);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return u;
    } catch (e) { return null; }
  }

  function startInput(raw) {
    var s = (raw || '').trim();
    if (!s) return;
    if (looksLikeUrl(s)) startUrl(s);
    else startSearch(s);
  }

  function plainSnippet(html) {
    var tmp = document.createElement('div');
    tmp.innerHTML = String(html || '').replace(/<[^>]*>/g, '');
    return (tmp.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function startSearch(query) {
    query = (query || '').trim();
    if (!query) return;
    var entry = { kind: 'search', input: query, view: { type: 'loading', label: 'Searching Wikipedia\u2026', note: 'Looking for \u201C' + query + '\u201D.' } };
    browserPush(entry);
    var api = 'https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=' + encodeURIComponent(query) + '&srlimit=6&format=json&origin=*';
    fetch(api, { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var raw = (data.query && data.query.search) || [];
        var results = raw.map(function (r) { return { title: r.title, snippet: plainSnippet(r.snippet) }; });
        entry.view = { type: 'results', query: query, results: results };
        if (results.length) addRecent('search', query, query);
        if (browserCurrent() === entry) {
          state.browser.view = entry.view;
          state.browser.input = query;
          render();
        }
      })
      .catch(function (err) {
        entry.view = {
          type: 'error', title: 'Wikipedia search failed',
          message: 'The search request did not complete (' + (err.message || 'network error') + '). Check your connection and try again.',
          retry: { type: 'search', value: query }
        };
        if (browserCurrent() === entry) { state.browser.view = entry.view; render(); }
      });
  }

  function wikiTitleFromUrl(url) {
    if (!/(^|\.)wikipedia\.org$/i.test(url.hostname)) return null;
    var m = url.pathname.match(/^\/wiki\/(.+)$/);
    if (!m) return null;
    try { return decodeURIComponent(m[1]).replace(/_/g, ' ').trim(); } catch (e) { return m[1].replace(/_/g, ' ').trim(); }
  }

  function startArticle(title, inputLabel) {
    title = (title || '').replace(/_/g, ' ').trim();
    if (!title) return;
    var canonical = 'https://en.wikipedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_'));
    var entry = { kind: 'article', input: inputLabel || canonical, articleTitle: title, view: { type: 'loading', label: 'Fetching article\u2026', note: 'Loading the intro of \u201C' + title + '\u201D from Wikipedia.' } };
    browserPush(entry);
    var api = 'https://en.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages|info&inprop=url&exintro=1&explaintext=1&redirects=1&pithumbsize=480&titles=' + encodeURIComponent(title) + '&format=json&origin=*';
    fetch(api, { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var pages = data.query && data.query.pages ? Object.keys(data.query.pages).map(function (k) { return data.query.pages[k]; }) : [];
        var page = pages[0];
        if (!page) throw new Error('No article data');
        if (page.missing !== undefined) {
          entry.view = {
            type: 'error', title: 'Article not found',
            message: 'Wikipedia has no page called \u201C' + title + '\u201D. Check the spelling or search for it instead.',
            retry: null
          };
        } else {
          var realTitle = page.title || title;
          var url = page.fullurl || ('https://en.wikipedia.org/wiki/' + encodeURIComponent(realTitle.replace(/ /g, '_')));
          entry.view = {
            type: 'article', title: realTitle, extract: (page.extract || '').trim(),
            thumb: page.thumbnail && /^https?:\/\//.test(page.thumbnail.source || '') ? page.thumbnail.source : '',
            url: url
          };
          entry.input = url;
          entry.articleTitle = realTitle;
          addRecent('article', realTitle, realTitle);
        }
        if (browserCurrent() === entry) {
          state.browser.view = entry.view;
          state.browser.input = entry.input || '';
          render();
        }
      })
      .catch(function (err) {
        entry.view = {
          type: 'error', title: 'Could not load the article',
          message: 'Wikipedia did not answer (' + (err.message || 'network error') + '). Check your connection and try again.',
          retry: { type: 'article', value: entry.articleTitle || title }
        };
        if (browserCurrent() === entry) { state.browser.view = entry.view; render(); }
      });
  }

  function startUrl(raw) {
    var url = normalizeUrl(raw);
    if (!url) { startSearch(raw); return; }
    var title = wikiTitleFromUrl(url);
    if (title) { startArticle(title, url.href); return; }
    if (/(^|\.)wikipedia\.org$/i.test(url.hostname) && /\/w\/index\.php$/.test(url.pathname) && url.searchParams.get('search')) {
      startSearch(url.searchParams.get('search'));
      return;
    }
    var host = url.hostname.replace(/^www\./i, '');
    var label = url.hostname + (url.pathname && url.pathname !== '/' ? url.pathname : '');
    if (EMBED_HOSTS.indexOf(host) !== -1) {
      var embedEntry = { kind: 'url', input: url.href, view: { type: 'embed', url: url.href, title: label } };
      addRecent('url', label, url.href);
      browserPush(embedEntry);
    } else {
      var extEntry = { kind: 'url', input: url.href, view: { type: 'external', url: url.href, host: url.hostname, title: 'Open ' + url.hostname + ' in a new tab' } };
      addRecent('url', label, url.href);
      browserPush(extEntry);
    }
  }

  function browserRetry() {
    var v = state.browser.view;
    if (!v || v.type !== 'error' || !v.retry) return;
    if (v.retry.type === 'search') startSearch(v.retry.value);
    else if (v.retry.type === 'article') startArticle(v.retry.value);
    else startUrl(v.retry.value);
  }

  function browserRefresh() {
    var v = state.browser.view || {};
    var b = state.browser;
    if (v.type === 'results') startSearch(v.query);
    else if (v.type === 'article') startArticle(v.title, b.input);
    else if (v.type === 'error') browserRetry();
    else if (v.type === 'embed' || v.type === 'external') render();
  }

  function openExternalUrl(url) {
    if (!url) return;
    if (ANDROID) {
      var res = androidCall('openExternal', url);
      if (res !== null) return;
    }
    var win = null;
    try { win = window.open(url, '_blank', 'noopener'); } catch (e) {}
    if (!win) toast('Open this link in a browser tab: ' + url, 4200);
  }

  /* --------------------------------------------------------------- store top */
  function selectedStoreApp() {
    return STORE.filter(function (a) { return a.id === state.store.selectedId; })[0] || STORE[0];
  }

  function filteredStore() {
    return STORE.filter(function (a) {
      return state.store.filter === 'all' || a.cat.toLowerCase() === state.store.filter;
    });
  }

  function ensureStoreSelection() {
    var list = filteredStore();
    var ok = list.some(function (a) { return a.id === state.store.selectedId; });
    if (!ok) state.store.selectedId = list[0] ? list[0].id : (STORE[0] ? STORE[0].id : '');
  }

  function renderStoreTop() {
    var a = selectedStoreApp();
    if (!a) return '<div class="app-view view-store"></div>';
    var ins = state.installed.indexOf(a.id) !== -1;
    var installing = state.store.installing === a.id;
    var p = state.store.progress;
    var primary, secondary;
    if (installing) {
      primary = '<button class="btn-os btn-os-primary" type="button" disabled data-install-btn><span data-install-label>Installing \u00B7 ' + p + '%</span></button>';
      secondary = '<button class="btn-os btn-os-ghost" type="button" data-store-action="cancel">Cancel</button>';
    } else if (ins) {
      primary = '<button class="btn-os btn-os-primary" type="button" data-store-action="open">' + ico('play') + ' Open app</button>';
      secondary = '<button class="btn-os btn-os-ghost" type="button" data-store-action="remove">Remove</button>';
    } else {
      primary = '<button class="btn-os btn-os-primary" type="button" data-store-action="install">' + ico('arrow') + ' Install \u00B7 ' + esc(a.size) + '</button>';
      secondary = '<button class="btn-os btn-os-ghost" type="button" data-open-link="' + esc(a.link) + '">Official source</button>';
    }
    return '<div class="app-view view-store">' + statusBar('Store') +
      '<div class="store-top" style="--accent:' + a.color + '">' +
        '<div class="store-hero">' +
          '<div class="store-icon">' + ico(a.icon) + '</div>' +
          '<div class="store-info">' +
            '<span class="store-kicker">Linux shelf \u00B7 ' + esc(a.cat) + '</span>' +
            '<h2>' + esc(a.name) + '</h2>' +
            '<p class="store-tagline">' + esc(a.tagline) + '</p>' +
            '<div class="store-chips"><span>' + esc(a.size) + '</span><span>' + esc(a.level) + '</span>' + (ins ? '<span>On your shelf</span>' : '') + '</div>' +
          '</div>' +
        '</div>' +
        '<p class="store-desc">' + esc(a.desc) + '</p>' +
        '<div class="store-meta-row">' +
          '<span>' + ico('lock') + ' Rootless PRoot</span>' +
          '<span>' + ico('monitor') + ' Termux:X11 window</span>' +
          '<span>' + ico('shield') + ' Official source</span>' +
        '</div>' +
        (installing ? '<div class="store-progress"><i data-progress-bar style="width:' + p + '%"></i></div>' : '') +
        '<div class="store-action-row">' + primary + secondary + '</div>' +
        '<p class="store-demo-note">Demo install: adds a tile and remembers it in this browser. A real run needs Termux + PRoot + Termux:X11 on Android.</p>' +
      '</div>' +
    '</div>';
  }

  /* ------------------------------------------------------------- store logic */
  function storeSetFilter(cat) {
    var match = CATS.filter(function (c) { return c.toLowerCase() === cat; })[0];
    if (!match) return;
    state.store.filter = match.toLowerCase();
    ensureStoreSelection();
    render();
  }

  function storeSelect(id) {
    if (!STORE.some(function (a) { return a.id === id; })) return;
    state.store.selectedId = id;
    render();
  }

  function storePrimary() {
    var a = selectedStoreApp();
    if (!a || state.store.installing) return;
    if (state.installed.indexOf(a.id) !== -1) openApp(a.id);
    else startInstall(a.id);
  }

  function storeCancel() {
    if (!state.store.installing) return;
    clearInterval(installTimer);
    installTimer = null;
    state.store.installing = null;
    state.store.progress = 0;
    render();
    toast('Install cancelled');
  }

  function paintInstallProgress() {
    var id = state.store.installing;
    var p = state.store.progress;
    var bar = topView.querySelector('[data-progress-bar]');
    if (bar) bar.style.width = p + '%';
    var label = topView.querySelector('[data-install-label]');
    if (label) label.textContent = 'Installing \u00B7 ' + p + '%';
    if (id) {
      Array.prototype.forEach.call(bottomView.querySelectorAll('[data-row-state="' + id + '"]'), function (el) {
        el.textContent = p + '%';
      });
    }
  }

  function startInstall(id) {
    var app = STORE.filter(function (a) { return a.id === id; })[0];
    if (!app) return;
    if (state.store.installing) { toast('One install at a time \u2014 let this one finish'); return; }
    if (state.installed.indexOf(id) !== -1) { toast(app.name + ' is already installed'); return; }
    state.store.installing = id;
    state.store.progress = 0;
    render();
    clearInterval(installTimer);
    installTimer = setInterval(function () {
      if (state.store.installing !== id) { clearInterval(installTimer); installTimer = null; return; }
      state.store.progress = Math.min(100, state.store.progress + 6 + Math.floor(Math.random() * 8));
      paintInstallProgress();
      if (state.store.progress >= 100) {
        clearInterval(installTimer);
        installTimer = null;
        if (state.installed.indexOf(id) === -1) state.installed.push(id);
        state.store.installing = null;
        state.store.progress = 0;
        saveState();
        render();
        toast(app.name + ' added to your shelf \u00B7 tap its tile to open');
      }
    }, 150);
  }

  function uninstallApp(id) {
    var app = STORE.filter(function (a) { return a.id === id; })[0];
    if (!app) return;
    if (state.store.installing === id) {
      clearInterval(installTimer);
      installTimer = null;
      state.store.installing = null;
      state.store.progress = 0;
    }
    state.installed = state.installed.filter(function (x) { return x !== id; });
    saveState();
    if (state.screen === 'linux' && state.linuxApp === id) {
      state.linuxApp = null;
      goHome();
    } else {
      render();
    }
    toast(app.name + ' removed from your shelf');
  }

  /* ---------------------------------------------------------------- emulator */
  function selectedEmulator() {
    return EMULATORS.filter(function (e) { return e.id === state.emu.selected; })[0] || EMULATORS[0];
  }

  function emuSelect(id) {
    if (!EMULATORS.some(function (e) { return e.id === id; })) return;
    if (state.emu.game) { leaveGame(); }
    state.emu.selected = id;
    render();
  }

  function cycleGame(dir) {
    var roms = getRoms();
    if (!roms.length) return;
    var idx = 0;
    roms.forEach(function (r, i) { if (r.id === state.emu.selectedGame) idx = i; });
    idx = (idx + (dir || 1) + roms.length) % roms.length;
    state.emu.selectedGame = roms[idx].id;
    saveState();
    render();
  }

  function openEmulator(e) {
    if (!e) return;
    if (ANDROID) {
      var launched = false;
      try {
        (e.packages || []).forEach(function (pkg) {
          if (!launched && window.TwiBridge && window.TwiBridge.launchApp(pkg)) launched = true;
        });
      } catch (err) {}
      if (launched) { toast('Opening ' + e.title); return; }
      if (androidCall('openExternal', e.link) !== null) {
        toast(e.title + ' is not installed \u00B7 opening its official page');
        return;
      }
    }
    if (e.link) {
      openExternalUrl(e.link);
      toast('Opening the official ' + e.title + ' page');
    } else {
      toast('Pocket-8 is built in \u00B7 pick a game below');
    }
  }

  function renderEmuTop() {
    if (state.emu.game) {
      var grom = getRom(state.emu.game);
      if (grom) {
        return '<div class="app-view view-emu">' + statusBar('Pocket-8') +
          '<div class="emu-play"><div class="emu-play-col">' +
            '<div class="emu-lcd-wrap" style="--lcd-bg:' + esc(grom.lcd.bg) + '">' +
              '<canvas id="emuCanvas" width="256" height="128" aria-label="' + esc(grom.title) + ' game screen"></canvas>' +
              '<div class="emu-scan"></div>' +
            '</div>' +
            '<p class="emu-play-cap">Pocket-8 \u00B7 ' + esc(grom.title) + ' \u00B7 ' + esc(grom.controls) + '</p>' +
          '</div></div>' +
        '</div>';
      }
    }
    var e = selectedEmulator();
    if (!e) return '<div class="app-view view-emu"></div>';
    if (e.id === 'pocket8') {
      var picked = getRom(state.emu.selectedGame || 'pong');
      var roms = getRoms();
      return '<div class="app-view view-emu">' + statusBar('Arcade') +
        '<div class="emu-hub-top" style="--accent:' + e.color + '">' +
          '<div class="emu-hub-head"><div class="emu-hub-icon">' + ico('chip8') + '</div><div class="emu-hub-title"><span class="emu-hub-sys">' + esc(e.sys) + '</span><h2>' + esc(e.title) + '</h2><p>' + esc(e.sub) + '</p></div></div>' +
          '<div class="p8-demo-games">' + roms.map(function (r) { return '<span><i style="--lcd:' + r.lcd.fg + '"></i>' + esc(r.title) + '</span>'; }).join('') + '</div>' +
          '<p class="emu-hub-desc">' + esc(e.desc) + '</p>' +
          '<div class="emu-hub-tags">' + e.tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
          '<div class="emu-hub-actions">' +
            (picked ? '<button class="btn-os btn-os-sun" type="button" data-emu-game="' + esc(picked.id) + '">' + ico('play') + ' Play ' + esc(picked.title) + '</button>' : '') +
            '<button class="btn-os btn-os-ghost" type="button" data-emu-action="next-game">Pick another game</button>' +
          '</div>' +
          '<p class="emu-hub-note">Three original ROMs are built into this page. No commercial ROMs or BIOS files are shipped.</p>' +
        '</div>' +
      '</div>';
    }
    return '<div class="app-view view-emu">' + statusBar('Arcade') +
      '<div class="emu-hub-top" style="--accent:' + e.color + '">' +
        '<div class="emu-hub-head"><div class="emu-hub-icon">' + ico(e.icon) + '</div><div class="emu-hub-title"><span class="emu-hub-sys">' + esc(e.sys) + '</span><h2>' + esc(e.title) + '</h2><p>' + esc(e.sub) + '</p></div></div>' +
        '<p class="emu-hub-desc">' + esc(e.desc) + '</p>' +
        '<div class="emu-hub-tags">' + e.tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' +
        '<div class="emu-hub-actions">' +
          '<button class="btn-os btn-os-sun" type="button" data-emu-open="' + esc(e.id) + '">' + ico('external') + (ANDROID ? ' Open emulator' : ' Official build') + '</button>' +
          '<button class="btn-os btn-os-ghost" type="button" data-emu-select="pocket8">Back to Pocket-8</button>' +
        '</div>' +
        '<p class="emu-hub-note">' + (ANDROID ? 'TwiShell opens the app if it is installed, or its official download page.' : 'Links open the official project page in a new tab. TwiShell does not bundle these apps.') + '</p>' +
      '</div>' +
    '</div>';
  }

  /* ----------------------------------------------------------------- settings */
  function renderSettingsTop() {
    var dev = ANDROID ? (androidCall('getDeviceName') || 'Android device') : 'Web demo';
    return '<div class="app-view view-settings">' + statusBar('Settings') +
      '<div class="settings-top">' +
        '<div class="settings-brand"><div class="settings-brand-mark">' + logo() + '</div><div><h2>TwiShell <span>v0.1.0</span></h2><p>' + (ANDROID ? 'Android preview \u00B7 single-window home shell' : 'Solstice preview \u00B7 running in your browser') + '</p></div></div>' +
        '<div class="settings-preview-cards">' +
          '<div class="sp-card' + (state.mode === 'ds' ? ' is-on' : '') + '"><strong>DS Mode</strong><small>Cartridge card, pixel deck, red corner selection.</small></div>' +
          '<div class="sp-card' + (state.mode === '3ds' ? ' is-on' : '') + '"><strong>3DS Mode</strong><small>Big clock, glass cards, rounded touch deck.</small></div>' +
        '</div>' +
        '<p class="settings-note">' + (ANDROID ? 'Preview APK: one window holds both screens. Native two-panel hosting comes next.' : 'Your look, shelf apps, notes and sound are saved in this browser.') + ' Device: ' + esc(String(dev)) + '</p>' +
      '</div>' +
    '</div>';
  }

  /* -------------------------------------------------------------------- notes */
  function currentNote() {
    return state.notes.filter(function (n) { return n.id === state.currentNoteId; })[0] || state.notes[0];
  }

  function noteTitle(n) {
    return (n.title || '').trim() || 'Untitled note';
  }

  function notePreview(n) {
    var first = (n.body || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean)[0] || '';
    return first.slice(0, 70) || 'No text yet';
  }

  function renderNotesTop() {
    var n = currentNote();
    if (!n) return '<div class="app-view view-notes"></div>';
    return '<div class="app-view view-notes">' + statusBar('Notes') +
      '<div class="notes-top">' +
        '<input class="note-title-input" id="noteTitle" type="text" maxlength="60" placeholder="Note title" aria-label="Note title" autocomplete="off" value="' + esc(n.title) + '">' +
        '<textarea class="note-body-input" id="noteBody" placeholder="Write something\u2026" aria-label="Note text">' + '\n' + esc(n.body) + '</textarea>' +
        '<div class="notes-status"><span id="noteCount">' + n.body.length + ' characters</span><span>Saved in this browser</span></div>' +
      '</div>' +
    '</div>';
  }

  /* ------------------------------------------------------------ Linux preview */
  function linuxApp() {
    return STORE.filter(function (a) { return a.id === state.linuxApp; })[0] || STORE[0];
  }

  function renderLinuxTop() {
    var a = linuxApp();
    if (!a) return '<div class="app-view view-linux"></div>';
    return '<div class="app-view view-linux">' + statusBar(a.name) +
      '<div class="linux-top" style="--accent:' + a.color + '">' +
        '<div class="linux-window">' +
          '<div class="linux-win-bar"><span class="linux-win-dots"><i></i><i></i><i></i></span>' + esc(a.name) + ' \u00B7 Linux app preview</div>' +
          '<div class="linux-win-body"><div class="linux-win-icon">' + ico(a.icon) + '</div><div><span class="linux-kicker">On your demo shelf</span><h2>' + esc(a.name) + '</h2><p>' + esc(a.tagline) + '</p></div></div>' +
        '</div>' +
        '<div class="linux-steps">' +
          '<div><b>1</b><span>Install Termux and the Termux:X11 app on Android.</span></div>' +
          '<div><b>2</b><span>Install Debian in a rootless PRoot container.</span></div>' +
          '<div><b>3</b><span>Install ' + esc(a.name) + ' and open it on the Termux:X11 display.</span></div>' +
        '</div>' +
        '<p class="linux-demo-note">Preview only: this page cannot run desktop Linux apps. Use the official source and the setup guide on a real Android device.</p>' +
      '</div>' +
    '</div>';
  }

  /* ---------------------------------------------------------------- top-level */
  function tile(a, index, selected) {
    return '<button class="app-tile' + (selected ? ' is-selected' : '') + '" type="button" data-select-app="' + esc(a.id) + '" data-index="' + index + '" style="--tile:' + a.color + '" aria-label="' + esc(a.title) + '" aria-pressed="' + (selected ? 'true' : 'false') + '">' +
      '<span class="tile-ico">' + ico(a.icon) + '</span><span class="tile-label">' + esc(a.title) + '</span></button>';
  }

  function renderHomeDeck() {
    var apps = getHomeApps();
    var total = apps.length;
    var pp = perPage();
    var pages = Math.max(1, Math.ceil(total / pp));
    var page = Math.min(pages - 1, Math.floor(state.selected / pp));
    var slice = apps.slice(page * pp, (page + 1) * pp);
    var selApp = apps[Math.min(state.selected, total - 1)] || FIXED[0];
    var tiles = slice.map(function (a, i) { return tile(a, page * pp + i, a.id === selApp.id); }).join('');
    if (state.mode === 'ds') {
      return '<div class="deck ds-deck home-deck">' +
        '<div class="ds-tabs">' +
          '<button class="ds-tab is-on" type="button" data-go-home aria-label="Home">' + ico('home') + '</button>' +
          '<button class="ds-tab" type="button" data-open-app="store" aria-label="Store">' + ico('bag') + '</button>' +
          '<button class="ds-tab" type="button" data-open-app="browser" aria-label="Browser">' + ico('globe') + '</button>' +
          '<button class="ds-tab" type="button" data-open-app="emu" aria-label="Arcade">' + ico('gamepad') + '</button>' +
          '<button class="ds-tab" type="button" data-open-app="notes" aria-label="Notes">' + ico('note') + '</button>' +
          '<button class="ds-tab" type="button" data-open-app="settings" aria-label="Settings">' + ico('gear') + '</button>' +
          '<span class="ds-tab-spacer"></span><span class="ds-tab-note">' + (pages > 1 ? 'page ' + (page + 1) + '/' + pages : 'pick a tile') + '</span>' +
        '</div>' +
        '<div class="ds-launcher-body">' +
          '<button class="ds-page-arrow" type="button" data-page-dir="-1" aria-label="Previous page"' + (page === 0 ? ' disabled' : '') + '>\u2039</button>' +
          '<div class="ds-app-grid">' + tiles + '</div>' +
          '<button class="ds-page-arrow" type="button" data-page-dir="1" aria-label="Next page"' + (page >= pages - 1 ? ' disabled' : '') + '>\u203A</button>' +
        '</div>' +
        '<div class="ds-openbar">' +
          '<span class="ds-open-label">' + esc(selApp.title) + '</span>' +
          '<span class="ds-open-pages">' + (state.selected + 1) + ' / ' + total + '</span>' +
          '<button class="ds-open-action" type="button" data-open-selected="1" style="border:0;background:transparent;color:inherit;font:inherit;padding:0;cursor:pointer"><span class="key-a">A</span> Open</button>' +
        '</div>' +
      '</div>';
    }
    return '<div class="deck l3-deck home-deck">' +
      '<div class="l3-tabs">' +
        '<button class="l3-tab is-on" type="button" data-go-home aria-label="Home">' + ico('home') + '</button>' +
        '<button class="l3-tab" type="button" data-open-app="store" aria-label="Store">' + ico('bag') + '</button>' +
        '<button class="l3-tab" type="button" data-open-app="browser" aria-label="Browser">' + ico('globe') + '</button>' +
        '<button class="l3-tab" type="button" data-open-app="emu" aria-label="Arcade">' + ico('gamepad') + '</button>' +
        '<button class="l3-tab" type="button" data-open-app="notes" aria-label="Notes">' + ico('note') + '</button>' +
        '<button class="l3-tab" type="button" data-open-app="settings" aria-label="Settings">' + ico('gear') + '</button>' +
        '<span class="l3-tab-spacer"></span><span class="l3-tab-note">' + esc(modeName()) + '</span>' +
      '</div>' +
      '<div class="l3-grid-wrap">' +
        '<button class="l3-arrow" type="button" data-page-dir="-1" aria-label="Previous page"' + (page === 0 ? ' disabled' : '') + '>\u2039</button>' +
        '<div class="l3-app-grid">' + tiles + '</div>' +
        '<button class="l3-arrow" type="button" data-page-dir="1" aria-label="Next page"' + (page >= pages - 1 ? ' disabled' : '') + '>\u203A</button>' +
      '</div>' +
      '<div class="l3-footer">' +
        '<div class="l3-dots">' + Array.apply(null, { length: pages }).map(function (_, i) { return '<span class="l3-dot' + (i === page ? ' is-on' : '') + '"></span>'; }).join('') + '</div>' +
        '<span class="l3-selected">' + esc(selApp.title) + '</span>' +
        '<button class="l3-open" type="button" data-open-selected="1"><kbd>A</kbd> Open</button>' +
      '</div>' +
    '</div>';
  }

  function renderBrowserDeck() {
    var recent = state.browserRecents || [];
    return '<div class="deck browser-deck"><div class="deck-panel">' +
      '<div class="deck-head"><span class="deck-title">Browser deck</span><span class="deck-mini">' + (state.mode === 'ds' ? 'touch shortcuts' : 'shortcuts &amp; recents') + '</span></div>' +
      '<div class="deck-scroll">' +
        '<div class="deck-section-label">Jump in</div>' +
        '<div class="bookmark-grid">' +
          '<button class="bookmark-chip" type="button" data-browser-go="handheld game console">' + ico('globe') + '<span><strong>Wikipedia</strong><small>search \u201Chandheld game console\u201D</small></span></button>' +
          '<button class="bookmark-chip" type="button" data-browser-go="pixel art">' + ico('globe') + '<span><strong>Wikipedia</strong><small>search \u201Cpixel art\u201D</small></span></button>' +
          '<button class="bookmark-chip" type="button" data-browser-go="https://example.com">' + ico('lock') + '<span><strong>example.com</strong><small>loads in the shell</small></span></button>' +
          '<button class="bookmark-chip" type="button" data-browser-go="https://neverssl.com">' + ico('lock') + '<span><strong>neverssl.com</strong><small>loads in the shell</small></span></button>' +
        '</div>' +
        '<div class="deck-section-label">Recent pages</div>' +
        (recent.length
          ? recent.map(function (r, i) {
              return '<button class="recent-row" type="button" data-browser-recent="' + i + '"><span class="r-dot"></span><span>' + esc(r.label) + '</span><small>' + esc(r.type === 'search' ? 'search' : r.type === 'article' ? 'article' : 'site') + '</small></button>';
            }).join('')
          : '<div class="deck-empty">No recent pages yet. Search Wikipedia or open a site above.</div>') +
      '</div>' +
      '<p class="deck-foot-note">Live Wikipedia search + reader mode. Sites that block embedding open in a new tab.</p>' +
    '</div></div>';
  }

  function renderStoreDeck() {
    var filter = state.store.filter;
    var list = filteredStore();
    return '<div class="deck store-deck"><div class="deck-panel">' +
      '<div class="deck-head"><span class="deck-title">Linux shelf</span><span class="deck-mini">' + (state.installed.length ? state.installed.length + ' installed' : 'no root needed') + '</span></div>' +
      '<div class="cat-row">' +
        CATS.map(function (c) {
          return '<button class="cat-chip' + (filter === c.toLowerCase() ? ' is-on' : '') + '" type="button" data-store-cat="' + c.toLowerCase() + '">' + (c === 'all' ? 'All' : esc(c)) + '</button>';
        }).join('') +
      '</div>' +
      '<div class="store-list deck-scroll">' +
        (list.length ? list.map(function (a) {
          var ins = state.installed.indexOf(a.id) !== -1;
          var installing = state.store.installing === a.id;
          return '<button class="store-row' + (a.id === state.store.selectedId ? ' is-selected' : '') + '" type="button" data-store-select="' + a.id + '">' +
            '<span class="store-row-ico" style="--tile:' + a.color + '">' + ico(a.icon) + '</span>' +
            '<span class="store-row-main"><strong>' + esc(a.name) + '</strong><small>' + esc(a.cat) + ' \u00B7 ' + esc(a.tagline) + '</small></span>' +
            '<span class="store-row-state' + (ins ? ' is-installed' : installing ? ' is-installing' : '') + '" data-row-state="' + a.id + '">' + (ins ? 'Installed' : installing ? state.store.progress + '%' : esc(a.size.replace('~', ''))) + '</span>' +
          '</button>';
        }).join('') : '<div class="deck-empty">No apps in this category yet.</div>') +
      '</div>' +
      '<p class="deck-foot-note">Tap a row to preview it above. Installs are simulated in this demo.</p>' +
    '</div></div>';
  }

  function renderEmuDeck() {
    if (state.emu.game) {
      var rom = getRom(state.emu.game);
      if (rom) {
        return '<div class="deck p8-play-deck"><div class="deck-panel"><div class="p8-controls">' +
          '<div class="p8-meta"><strong>' + esc(rom.title) + '</strong><span>' + esc(rom.controls) + '</span></div>' +
          '<div class="p8-pad">' +
            '<div class="p8-dpad" role="group" aria-label="Pocket-8 directions">' +
              '<button class="p8-dbtn p8-up" type="button" data-p8-key="2" aria-label="Up">\u25B2</button>' +
              '<button class="p8-dbtn p8-left" type="button" data-p8-key="4" aria-label="Left">\u25C0</button>' +
              '<button class="p8-dbtn p8-right" type="button" data-p8-key="6" aria-label="Right">\u25B6</button>' +
              '<button class="p8-dbtn p8-down" type="button" data-p8-key="8" aria-label="Down">\u25BC</button>' +
              '<span class="p8-hub"></span>' +
            '</div>' +
            '<div class="p8-mid"><p>' + esc(rom.note) + '</p><button class="btn-os btn-os-ghost" type="button" data-emu-action="exit">Exit to hub</button></div>' +
            '<div class="p8-ab" role="group" aria-label="Pocket-8 action buttons">' +
              '<button class="p8-round p8-b" type="button" data-p8-key="0" aria-label="B button">B</button>' +
              '<button class="p8-round p8-a" type="button" data-p8-key="5" aria-label="A button">A</button>' +
            '</div>' +
          '</div>' +
        '</div></div></div>';
      }
    }
    var roms = getRoms();
    return '<div class="deck emu-deck"><div class="deck-panel">' +
      '<div class="deck-head"><span class="deck-title">Pocket-8 \u00B7 play now</span><span class="deck-mini">built in \u00B7 CHIP-8</span></div>' +
      '<div class="deck-scroll">' +
        '<div class="emu-quick">' + roms.map(function (r) {
          return '<button class="emu-game-card' + (state.emu.selectedGame === r.id ? ' is-on' : '') + '" type="button" data-emu-game="' + r.id + '" style="--lcd:' + r.lcd.fg + '">' +
            '<span class="egc-ico">' + ico('play') + '</span>' +
            '<span><strong>' + esc(r.title) + '</strong><small>' + esc(r.blurb) + '</small></span>' +
            '<span class="egc-go">Play</span></button>';
        }).join('') + '</div>' +
        '<div class="deck-section-label">Other emulator shelves</div>' +
        '<div class="emu-list">' + EMULATORS.filter(function (e) { return e.id !== 'pocket8'; }).map(function (e) {
          return '<button class="emu-row' + (e.id === state.emu.selected ? ' is-selected' : '') + '" type="button" data-emu-select="' + e.id + '" style="--emu:' + e.color + '">' +
            '<span class="emu-row-dot"></span><strong>' + esc(e.title) + '</strong><small>' + esc(e.sys) + '</small></button>';
        }).join('') + '</div>' +
      '</div>' +
      '<p class="deck-foot-note">Pocket-8 runs right here. Other emulators are real apps you install on Android.</p>' +
    '</div></div>';
  }

  function renderSettingsDeck() {
    return '<div class="deck settings-deck"><div class="deck-panel">' +
      '<div class="deck-head"><span class="deck-title">Settings</span><span class="deck-mini">' + (ANDROID ? 'Android preview' : 'web demo') + '</span></div>' +
      '<div class="deck-scroll settings-scroll">' +
        '<div class="set-block"><span class="set-label">Shell look</span>' +
          '<div class="segmented os-seg" role="group" aria-label="Shell look">' +
            '<button type="button" class="' + (state.mode === 'ds' ? 'is-active' : '') + '" data-set-mode="ds" aria-pressed="' + (state.mode === 'ds') + '">DS Mode</button>' +
            '<button type="button" class="' + (state.mode === '3ds' ? 'is-active' : '') + '" data-set-mode="3ds" aria-pressed="' + (state.mode === '3ds') + '">3DS Mode</button>' +
          '</div>' +
        '</div>' +
        '<div class="set-row"><div><strong>Pocket-8 sound</strong><small>Short chip beeps when something lands.</small></div>' +
          '<button class="switch' + (state.sound ? ' is-on' : '') + '" type="button" role="switch" aria-checked="' + state.sound + '" aria-label="Pocket-8 sound" data-toggle-setting="sound"><i></i></button></div>' +
        '<div class="set-row"><div><strong>Reduce motion</strong><small>Quieter transitions and no idle loops.</small></div>' +
          '<button class="switch' + (state.reduceMotion ? ' is-on' : '') + '" type="button" role="switch" aria-checked="' + state.reduceMotion + '" aria-label="Reduce motion" data-toggle-setting="motion"><i></i></button></div>' +
        '<div class="set-actions">' +
          (ANDROID ? '<button class="btn-os btn-os-primary" type="button" data-android-action="home">' + ico('home') + ' Set TwiShell as Home</button>' : '') +
          '<button class="btn-os btn-os-ghost" type="button" data-settings-action="reboot">' + ico('refresh') + ' Soft reboot</button>' +
          '<button class="btn-os btn-os-danger" type="button" data-settings-action="reset">Reset demo data</button>' +
        '</div>' +
        '<p class="deck-foot-note">' + (ANDROID ? 'TwiShell behaves as a home app. Pick another home app in Android Settings to go back.' : 'Soft reboot replays the boot screen. Reset clears this demo and returns the defaults.') + '</p>' +
      '</div>' +
    '</div></div>';
  }

  function renderNotesDeck() {
    var sorted = state.notes.slice().sort(function (a, b) { return b.updated - a.updated; });
    return '<div class="deck notes-deck"><div class="deck-panel">' +
      '<div class="deck-head"><span class="deck-title">Quick notes</span><span class="deck-mini">' + state.notes.length + ' saved</span></div>' +
      '<div class="note-actions"><button class="btn-os btn-os-primary btn-os-sm" type="button" data-note-action="new">+ New note</button><button class="btn-os btn-os-ghost btn-os-sm" type="button" data-note-action="delete">Delete note</button></div>' +
      '<div class="note-list deck-scroll">' + sorted.map(function (n) {
        return '<button class="note-row' + (n.id === state.currentNoteId ? ' is-on' : '') + '" type="button" data-note-select="' + esc(n.id) + '">' +
          '<span><strong data-note-title="' + esc(n.id) + '">' + esc(noteTitle(n)) + '</strong><small data-note-preview="' + esc(n.id) + '">' + esc(notePreview(n)) + '</small></span>' +
          '<time>' + esc(timeAgo(n.updated)) + '</time></button>';
      }).join('') + '</div>' +
      '<p class="deck-foot-note">Notes save as you type and stay when you swap looks.</p>' +
    '</div></div>';
  }

  function renderLinuxDeck() {
    var a = linuxApp();
    if (!a) return '';
    var pkg = a.pkg || a.id;
    return '<div class="deck linux-deck"><div class="deck-panel">' +
      '<div class="deck-head"><span class="deck-title">' + esc(a.name) + ' \u00B7 setup</span><span class="deck-mini">Termux + PRoot</span></div>' +
      '<div class="deck-scroll">' +
        '<div class="cmd-block"><code><span class="c"># once, in Termux</span>\n' +
          'pkg install x11-repo proot-distro termux-x11-nightly\n' +
          'proot-distro install debian\n' +
          '<span class="c"># start Termux:X11, then enter Debian</span>\n' +
          'termux-x11 :0 &amp;\n' +
          'proot-distro login debian --shared-tmp\n' +
          '<span class="c"># inside Debian</span>\n' +
          'apt update &amp;&amp; apt install ' + esc(pkg) + '</code></div>' +
        '<div class="deck-btn-row">' +
          '<button class="btn-os btn-os-primary" type="button" data-open-link="' + esc(a.link) + '">' + ico('external') + ' Official source</button>' +
          '<button class="btn-os btn-os-ghost" type="button" data-open-link="https://github.com/termux/proot-distro">Termux guide</button>' +
          '<button class="btn-os btn-os-ghost" type="button" data-linux-action="store">Back to store</button>' +
          '<button class="btn-os btn-os-ghost" type="button" data-linux-action="remove">Remove from shelf</button>' +
        '</div>' +
        '<p class="deck-foot-note">Commands are a starting point; package names differ by distro. PRoot cannot run snaps, and heavy apps need RAM.</p>' +
      '</div>' +
    '</div></div>';
  }

  function renderBottom() {
    if (state.screen === 'home') return renderHomeDeck();
    if (state.screen === 'browser') return renderBrowserDeck();
    if (state.screen === 'store') return renderStoreDeck();
    if (state.screen === 'emu') return renderEmuDeck();
    if (state.screen === 'settings') return renderSettingsDeck();
    if (state.screen === 'notes') return renderNotesDeck();
    if (state.screen === 'linux') return renderLinuxDeck();
    return renderHomeDeck();
  }

  /* ------------------------------------------------------------ Pocket-8 run */
  var PAD_KEYS = { UP: 2, LEFT: 4, RIGHT: 6, DOWN: 8, A: 5, B: 0 };
  var GAME_KEY = { ArrowUp: 2, ArrowLeft: 4, ArrowRight: 6, ArrowDown: 8, Enter: 5 };
  var gameHeld = {};
  var p8Pointers = {};

  function launchGame(gameId) {
    var rom = getRom(gameId);
    if (!rom || !window.Pocket8) { toast('Pocket-8 is not ready yet'); return; }
    if (p8) stopP8();
    var cpu;
    try {
      cpu = new window.Pocket8.Chip8();
      cpu.load(window.Pocket8.decodeRom(rom));
    } catch (e) { toast('Could not start Pocket-8'); return; }
    ensureAudio();
    p8 = { gameId: rom.id, rom: rom, cpu: cpu, raf: 0, last: 0, acc: 0 };
    state.screen = 'emu';
    state.emu.game = rom.id;
    state.emu.selectedGame = rom.id;
    state.emu.selected = 'pocket8';
    saveState();
    render();
    p8.last = performance.now();
    p8.raf = requestAnimationFrame(p8Frame);
    androidCall('vibrate', 12);
  }

  function clearKeyPulses() {
    Object.keys(keyPulseTimers).forEach(function (k) {
      clearTimeout(keyPulseTimers[k]);
      delete keyPulseTimers[k];
    });
  }

  function stopP8() {
    if (p8) {
      cancelAnimationFrame(p8.raf);
      if (p8.cpu) p8.cpu.clearKeys();
      p8 = null;
    }
    clearKeyPulses();
    gameHeld = {};
    p8Pointers = {};
    setBeep(false);
  }

  function p8Frame(now) {
    if (!p8) return;
    if (state.sleeping) {
      p8.last = now;
      p8.acc = 0;
      setBeep(false);
      p8.raf = requestAnimationFrame(p8Frame);
      return;
    }
    var dt = Math.min(100, Math.max(0, now - p8.last));
    p8.last = now;
    p8.acc += dt;
    var steps = 0;
    var frameMs = 1000 / 60;
    while (p8.acc >= frameMs && steps < 4) {
      p8.cpu.tickTimers();
      p8.cpu.cycle();
      p8.acc -= frameMs;
      steps++;
    }
    if (p8.acc > 120) p8.acc = 0;
    var canvas = document.getElementById('emuCanvas');
    if (canvas) p8.cpu.render(canvas, p8.rom.lcd);
    setBeep(p8.cpu.st > 0);
    p8.raf = requestAnimationFrame(p8Frame);
  }

  function ensureAudio() {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') { try { audioCtx.resume(); } catch (e) {} }
      return;
    }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      audioOsc = audioCtx.createOscillator();
      audioGain = audioCtx.createGain();
      audioOsc.type = 'square';
      audioOsc.frequency.value = 440;
      audioGain.gain.value = 0;
      audioOsc.connect(audioGain);
      audioGain.connect(audioCtx.destination);
      audioOsc.start();
    } catch (e) {
      audioCtx = null; audioOsc = null; audioGain = null;
    }
  }

  function setBeep(on) {
    if (!audioGain || !audioOsc) return;
    var want = !!(on && state.sound && p8 && !state.sleeping);
    if (want === audioOn) return;
    audioOn = want;
    if (want) {
      if (audioCtx && audioCtx.state === 'suspended') { try { audioCtx.resume(); } catch (e) {} }
      var freq = p8.gameId === 'pong' ? 330 : p8.gameId === 'starfall' ? 520 : 440;
      try { audioOsc.frequency.setValueAtTime(freq, audioCtx.currentTime); } catch (e) { audioOsc.frequency.value = freq; }
    }
    audioGain.gain.value = want ? 0.032 : 0;
  }

  function pressP8Key(key, down) {
    if (!p8) return;
    p8.cpu.setKey(key, down);
    var btn = bottomView.querySelector('[data-p8-key="' + key + '"]');
    if (btn) btn.classList.toggle('is-down', !!down);
    if (down) ensureAudio();
  }

  function pulseP8Key(key, ms) {
    if (!p8) return;
    pressP8Key(key, true);
    if (keyPulseTimers[key]) clearTimeout(keyPulseTimers[key]);
    keyPulseTimers[key] = setTimeout(function () {
      delete keyPulseTimers[key];
      pressP8Key(key, false);
    }, ms || 110);
  }

  function releaseP8Pointer(id) {
    if (p8Pointers[id] != null) {
      var k = p8Pointers[id];
      delete p8Pointers[id];
      pressP8Key(k, false);
    }
  }

  function releaseAllInputs() {
    Object.keys(gameHeld).forEach(function (code) {
      pressP8Key(gameHeld[code], false);
      delete gameHeld[code];
    });
    Object.keys(p8Pointers).forEach(function (id) { releaseP8Pointer(id); });
    Object.keys(keyPulseTimers).forEach(function (k) {
      clearTimeout(keyPulseTimers[k]);
      delete keyPulseTimers[k];
      if (p8) pressP8Key(Number(k), false);
    });
  }

  function exitGame() {
    leaveGame();
    render();
  }

  /* ------------------------------------------------------------ side panel */
  function sideInfo() {
    var label = 'Now on the top screen';
    if (state.screen === 'home') {
      return {
        label: 'Home \u00B7 ' + modeName(),
        title: 'Pick a tile on the bottom screen.',
        copy: state.mode === 'ds'
          ? 'DS Mode pairs a cartridge card on top with a 12-tile pixel launcher on the bottom. Red brackets mark your pick.'
          : '3DS Mode pairs a big clock and glass card on top with an 8-tile rounded launcher and circular tabs below.'
      };
    }
    if (state.screen === 'browser') {
      var v = state.browser.view || {};
      if (v.type === 'loading') return { label: label, title: 'Browser \u00B7 loading', copy: 'A real network request is on its way to Wikipedia. Back, forward and reload stay live.' };
      if (v.type === 'results') return { label: label, title: 'Results: ' + v.query, copy: 'Live Wikipedia search results. Tap one to read its intro in reader mode with no ads or scripts.' };
      if (v.type === 'article') return { label: label, title: v.title, copy: 'Reader mode loaded this intro live from Wikipedia. Back, forward and reload all work.' };
      if (v.type === 'embed') return { label: label, title: 'Embedded site', copy: 'This site allows embedding, so it loads inside the shell window. Sites that refuse get an external-open card.' };
      if (v.type === 'external') return { label: label, title: v.host, copy: 'This site blocks embedding. TwiShell shows an external-open card instead of a blank frame.' };
      if (v.type === 'error') return { label: label, title: v.title || 'Browser error', copy: 'The request did not finish. Use Try again, or pick another search or site.' };
      return { label: label, title: 'Browser', copy: 'Type a Wikipedia search or a URL. The bottom deck has shortcuts, recents and embed-friendly sites.' };
    }
    if (state.screen === 'store') {
      var a = selectedStoreApp();
      if (!a) return { label: label, title: 'Store', copy: '' };
      var ins = state.installed.indexOf(a.id) !== -1;
      var installing = state.store.installing === a.id;
      return {
        label: label,
        title: a.name + (ins ? ' \u00B7 on your shelf' : installing ? ' \u00B7 installing ' + state.store.progress + '%' : ' \u00B7 ' + a.size),
        copy: ins
          ? 'Installed apps join the home grid as extra tiles. Open it for the Linux preview and the real Termux setup steps.'
          : (installing ? 'Simulated install in progress. It adds a tile to the home grid and remembers it in this browser.' : 'Demo install adds a tile to the home grid and saves it here. The real app runs through Termux + PRoot + Termux:X11.')
      };
    }
    if (state.screen === 'emu') {
      if (state.emu.game) {
        var rom = getRom(state.emu.game);
        return { label: label, title: 'Pocket-8 \u00B7 ' + (rom ? rom.title : 'game'), copy: 'A real CHIP-8 game running in the top screen. Use the bottom deck as a D-pad and A/B, or the handheld buttons and keyboard.' };
      }
      var e = selectedEmulator();
      if (!e) return { label: label, title: 'Arcade', copy: '' };
      return {
        label: label,
        title: e.id === 'pocket8' ? 'Arcade \u00B7 Pocket-8' : 'Arcade \u00B7 ' + e.title,
        copy: e.id === 'pocket8'
          ? 'Pocket-8 runs right here. Pick a game on the bottom deck to launch it.'
          : e.title + ' is a separate Android app. The button opens the app if installed, or its official page.'
      };
    }
    if (state.screen === 'settings') return { label: label, title: 'Settings', copy: 'Flip DS and 3DS looks, toggle Pocket-8 sound and motion, soft reboot the shell, or reset demo data.' };
    if (state.screen === 'notes') {
      var n = currentNote();
      return { label: label, title: n ? noteTitle(n) : 'Notes', copy: 'A real text area on the top screen. Notes save as you type and stay across looks and reloads.' };
    }
    if (state.screen === 'linux') {
      var la = linuxApp();
      return { label: label, title: la.name + ' \u00B7 Linux preview', copy: 'A simulated preview with the real Termux + PRoot + Termux:X11 steps. Desktop Linux apps do not run in this page.' };
    }
    return { label: label, title: 'TwiShell', copy: 'Pick a tile on the bottom screen.' };
  }

  function updateSidePanel() {
    var info = sideInfo();
    var labelEl = document.getElementById('demoNowLabel');
    var titleEl = document.getElementById('demoNowTitle');
    var copyEl = document.getElementById('demoNowCopy');
    if (labelEl) labelEl.textContent = info.label;
    if (titleEl) titleEl.textContent = info.title;
    if (copyEl) copyEl.textContent = info.copy;
    Array.prototype.forEach.call(document.querySelectorAll('.demo-side .segmented [data-set-mode]'), function (btn) {
      var on = btn.getAttribute('data-set-mode') === state.mode;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function afterRender() {
    if (p8) {
      var canvas = document.getElementById('emuCanvas');
      if (canvas) p8.cpu.render(canvas, p8.rom.lcd);
    }
    if (EMBED) applyEmbedFit();
  }

  /* --------------------------------------------------------------- sleep etc. */
  function setSleep(on) {
    state.sleeping = !!on;
    var veil = document.getElementById('sleepVeil');
    if (veil) veil.hidden = !state.sleeping;
    if (state.sleeping) {
      if (p8) p8.cpu.clearKeys();
      gameHeld = {};
      p8Pointers = {};
      clearKeyPulses();
      setBeep(false);
    }
  }

  function clearBootTimers() {
    bootTimers.forEach(function (t) { clearTimeout(t); });
    bootTimers = [];
  }

  function showBoot(after) {
    var veil = document.getElementById('bootVeil');
    if (!veil) { if (after) after(); return; }
    clearBootTimers();
    state.booting = true;
    var tag = document.getElementById('bootTag');
    if (tag) tag.textContent = modeName();
    var bar = veil.querySelector('.boot-bar i');
    if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
    veil.hidden = false;
    bootTimers.push(setTimeout(function () {
      veil.hidden = true;
      state.booting = false;
      if (after) after();
    }, 1600));
  }

  function softReboot() {
    if (state.booting) return;
    leaveGame();
    state.screen = 'home';
    render();
    showBoot(function () { toast(modeName() + ' ready'); });
  }

  function resetDemo() {
    clearInterval(installTimer);
    installTimer = null;
    stopP8();
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    saved = {};
    state = freshState({});
    setSleep(false);
    render();
    toast('Demo data reset \u00B7 fresh shelf, notes and settings');
  }

  /* ------------------------------------------------------------- settings ops */
  function toggleSetting(name) {
    if (name === 'sound') {
      state.sound = !state.sound;
      if (!state.sound) setBeep(false);
      saveState();
      render();
      toast('Pocket-8 sound ' + (state.sound ? 'on' : 'off'));
    } else if (name === 'motion') {
      state.reduceMotion = !state.reduceMotion;
      saveState();
      render();
      toast('Reduce motion ' + (state.reduceMotion ? 'on' : 'off'));
    }
  }

  function settingsAction(name) {
    if (name === 'reboot') softReboot();
    else if (name === 'reset') resetDemo();
  }

  function androidAction(name) {
    if (name !== 'home') return;
    var res = androidCall('requestHomeRole');
    if (res === null) toast('Open Android Settings \u2192 Home app to pick TwiShell');
    else toast('Choose TwiShell as your home app');
  }

  /* -------------------------------------------------------------------- notes */
  function scheduleSave() {
    clearTimeout(noteSaveTimer);
    noteSaveTimer = setTimeout(function () { noteSaveTimer = null; saveState(); }, 260);
  }

  function selectNote(id) {
    var n = state.notes.filter(function (x) { return x.id === id; })[0];
    if (!n) return;
    if (state.currentNoteId !== id) {
      state.currentNoteId = id;
      saveState();
    }
    render();
  }

  function createNote() {
    var n = { id: 'n-' + Date.now().toString(36), title: '', body: '', updated: Date.now() };
    state.notes.unshift(n);
    state.currentNoteId = n.id;
    saveState();
    render();
    requestAnimationFrame(function () {
      var el = document.getElementById('noteTitle');
      if (el) el.focus();
    });
  }

  function deleteNote() {
    var n = currentNote();
    if (!n) return;
    var wasOnly = state.notes.length <= 1;
    state.notes = state.notes.filter(function (x) { return x.id !== n.id; });
    if (!state.notes.length) {
      state.notes = [{ id: 'n-' + Date.now().toString(36), title: '', body: '', updated: Date.now() }];
    }
    var sorted = state.notes.slice().sort(function (a, b) { return b.updated - a.updated; });
    state.currentNoteId = sorted[0].id;
    saveState();
    render();
    toast(wasOnly ? 'Note cleared' : 'Note deleted');
  }

  function cssAttr(id) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(id);
    return String(id).replace(/["\\]/g, '\\$&');
  }

  function handleTopInput(e) {
    var t = e.target;
    if (!t) return;
    if (t.id === 'browserInput') {
      state.browser.input = t.value;
      return;
    }
    if (t.id === 'noteTitle' || t.id === 'noteBody') {
      var n = currentNote();
      if (!n) return;
      if (t.id === 'noteTitle') n.title = t.value.slice(0, 60);
      else n.body = t.value.slice(0, 6000);
      n.updated = Date.now();
      var count = document.getElementById('noteCount');
      if (count) count.textContent = n.body.length + ' characters';
      var sel = cssAttr(n.id);
      var titleCell = bottomView.querySelector('[data-note-title="' + sel + '"]');
      var prevCell = bottomView.querySelector('[data-note-preview="' + sel + '"]');
      if (titleCell) titleCell.textContent = noteTitle(n);
      if (prevCell) prevCell.textContent = notePreview(n);
      scheduleSave();
    }
  }

  /* ------------------------------------------------------------- Linux actions */
  function linuxAction(name) {
    if (name === 'remove') uninstallApp(state.linuxApp);
    else if (name === 'store') { state.screen = 'store'; render(); }
  }

  /* ------------------------------------------------------------ controls/input */
  function flashControl(name) {
    var btn = device.querySelector('[data-control="' + name + '"]');
    if (!btn) return;
    btn.classList.add('is-pressed');
    setTimeout(function () { btn.classList.remove('is-pressed'); }, 110);
  }

  function backAction() {
    if (state.sleeping) { setSleep(false); return true; }
    if (state.screen === 'home') return false;
    if (state.screen === 'browser' && browserCanGo(-1)) { browserGo(-1); return true; }
    if (state.screen === 'linux') { state.linuxApp = null; goHome(); return true; }
    goHome();
    return true;
  }

  function handleControl(name) {
    if (state.booting) return;
    if (state.sleeping) { setSleep(false); return; }
    flashControl(name);
    if (name === 'POWER') { setSleep(true); return; }
    if (name === 'L' || name === 'R') { setMode(state.mode === 'ds' ? '3ds' : 'ds'); return; }
    if (name === 'MENU') { toast('TwiShell v0.1.0 \u00B7 ' + modeName() + ' \u00B7 press L or R to swap looks'); return; }
    if (name === 'SELECT') {
      if (state.screen === 'settings') goHome(); else openApp('settings');
      return;
    }
    if (name === 'START') {
      if (p8) exitGame(); else goHome();
      return;
    }
    if (name === 'UP' || name === 'DOWN' || name === 'LEFT' || name === 'RIGHT') {
      if (p8) pulseP8Key(PAD_KEYS[name], 140);
      else moveSelection(name);
      return;
    }
    if (name === 'A') {
      if (p8) pulseP8Key(5, 110);
      else openSelected();
      return;
    }
    if (name === 'B') {
      if (p8) exitGame();
      else backAction();
      return;
    }
    if (name === 'X') {
      if (p8) exitGame();
      openApp('browser');
      return;
    }
    if (name === 'Y') {
      if (p8) exitGame();
      openApp('store');
      return;
    }
  }

  function closest(e, selector) {
    return e.target && e.target.closest ? e.target.closest(selector) : null;
  }

  function handleTopClick(e) {
    var el;
    if ((el = closest(e, '[data-browser-action]'))) {
      var act = el.getAttribute('data-browser-action');
      if (act === 'back' && browserCanGo(-1)) browserGo(-1);
      else if (act === 'forward' && browserCanGo(1)) browserGo(1);
      else if (act === 'refresh') browserRefresh();
      else if (act === 'retry') browserRetry();
      return;
    }
    if ((el = closest(e, '[data-browser-go]'))) { startInput(el.getAttribute('data-browser-go')); return; }
    if ((el = closest(e, '[data-browser-title]'))) { startArticle(el.getAttribute('data-browser-title')); return; }
    if ((el = closest(e, '[data-browser-open-ext]'))) { openExternalUrl(el.getAttribute('data-browser-open-ext')); return; }
    if ((el = closest(e, '[data-open-link]'))) { openExternalUrl(el.getAttribute('data-open-link')); return; }
    if ((el = closest(e, '[data-store-action]'))) {
      var sa = el.getAttribute('data-store-action');
      var sid = state.store.selectedId;
      if (sa === 'install') startInstall(sid);
      else if (sa === 'open') openApp(sid);
      else if (sa === 'remove') uninstallApp(sid);
      else if (sa === 'cancel') storeCancel();
      return;
    }
    if ((el = closest(e, '[data-emu-game]'))) { launchGame(el.getAttribute('data-emu-game')); return; }
    if ((el = closest(e, '[data-emu-action]'))) {
      var ea = el.getAttribute('data-emu-action');
      if (ea === 'exit') exitGame();
      else if (ea === 'next-game') cycleGame(1);
      return;
    }
    if ((el = closest(e, '[data-emu-open]'))) {
      var oe = EMULATORS.filter(function (x) { return x.id === el.getAttribute('data-emu-open'); })[0];
      openEmulator(oe || selectedEmulator());
      return;
    }
    if ((el = closest(e, '[data-emu-select]'))) { emuSelect(el.getAttribute('data-emu-select')); return; }
    if ((el = closest(e, '[data-set-mode]'))) { setMode(el.getAttribute('data-set-mode')); return; }
    if ((el = closest(e, '[data-toggle-setting]'))) { toggleSetting(el.getAttribute('data-toggle-setting')); return; }
    if ((el = closest(e, '[data-settings-action]'))) { settingsAction(el.getAttribute('data-settings-action')); return; }
    if ((el = closest(e, '[data-android-action]'))) { androidAction(el.getAttribute('data-android-action')); return; }
    if ((el = closest(e, '[data-note-action]'))) { noteAction(el.getAttribute('data-note-action')); return; }
    if ((el = closest(e, '[data-linux-action]'))) { linuxAction(el.getAttribute('data-linux-action')); return; }
    if ((el = closest(e, '[data-go-home]'))) { goHome(); return; }
    if ((el = closest(e, '[data-open-app]'))) { openApp(el.getAttribute('data-open-app')); return; }
    if ((el = closest(e, '[data-open-selected]'))) { openSelected(); return; }
    if ((el = closest(e, '[data-store-select]'))) { storeSelect(el.getAttribute('data-store-select')); return; }
    if ((el = closest(e, '[data-store-cat]'))) { storeSetFilter(el.getAttribute('data-store-cat')); return; }
  }

  function noteAction(action) {
    if (action === 'new') createNote();
    else if (action === 'delete') deleteNote();
  }

  function handleBottomClick(e) {
    var el;
    if ((el = closest(e, '[data-p8-key]'))) {
      if (e.detail === 0) pulseP8Key(Number(el.getAttribute('data-p8-key')), 150);
      return;
    }
    if ((el = closest(e, '[data-select-app]'))) {
      var id = el.getAttribute('data-select-app');
      var idx = parseInt(el.getAttribute('data-index'), 10);
      var apps = getHomeApps();
      var targetIdx = apps.map(function (a) { return a.id; }).indexOf(id);
      if (Number.isNaN(idx) || apps[idx] == null) idx = targetIdx;
      if (idx < 0 || idx == null) return;
      if (idx === state.selected) { openApp(id); return; }
      state.selected = idx;
      render();
      return;
    }
    if ((el = closest(e, '[data-go-home]'))) { goHome(); return; }
    if ((el = closest(e, '[data-open-app]'))) { openApp(el.getAttribute('data-open-app')); return; }
    if ((el = closest(e, '[data-page-dir]'))) { movePage(parseInt(el.getAttribute('data-page-dir'), 10) || 1); return; }
    if ((el = closest(e, '[data-open-selected]'))) { openSelected(); return; }
    if ((el = closest(e, '[data-browser-go]'))) { startInput(el.getAttribute('data-browser-go')); return; }
    if ((el = closest(e, '[data-browser-recent]'))) { replayRecent(parseInt(el.getAttribute('data-browser-recent'), 10)); return; }
    if ((el = closest(e, '[data-store-cat]'))) { storeSetFilter(el.getAttribute('data-store-cat')); return; }
    if ((el = closest(e, '[data-store-select]'))) { storeSelect(el.getAttribute('data-store-select')); return; }
    if ((el = closest(e, '[data-emu-game]'))) { launchGame(el.getAttribute('data-emu-game')); return; }
    if ((el = closest(e, '[data-emu-select]'))) { emuSelect(el.getAttribute('data-emu-select')); return; }
    if ((el = closest(e, '[data-emu-action]'))) {
      var eba = el.getAttribute('data-emu-action');
      if (eba === 'exit') exitGame();
      else if (eba === 'next-game') cycleGame(1);
      return;
    }
    if ((el = closest(e, '[data-set-mode]'))) { setMode(el.getAttribute('data-set-mode')); return; }
    if ((el = closest(e, '[data-toggle-setting]'))) { toggleSetting(el.getAttribute('data-toggle-setting')); return; }
    if ((el = closest(e, '[data-settings-action]'))) { settingsAction(el.getAttribute('data-settings-action')); return; }
    if ((el = closest(e, '[data-android-action]'))) { androidAction(el.getAttribute('data-android-action')); return; }
    if ((el = closest(e, '[data-note-action]'))) { noteAction(el.getAttribute('data-note-action')); return; }
    if ((el = closest(e, '[data-note-select]'))) { selectNote(el.getAttribute('data-note-select')); return; }
    if ((el = closest(e, '[data-linux-action]'))) { linuxAction(el.getAttribute('data-linux-action')); return; }
    if ((el = closest(e, '[data-open-link]'))) { openExternalUrl(el.getAttribute('data-open-link')); return; }
  }

  function isTypingTarget(t) {
    if (!t || !t.tagName) return false;
    var tag = t.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || t.isContentEditable === true;
  }

  function isInteractiveTarget(t) {
    if (!t) return false;
    if (isTypingTarget(t)) return true;
    if (t.closest && t.closest('button, a, summary, [role="button"]')) return true;
    return false;
  }

  function onKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (isTypingTarget(t)) return;
    var active = document.activeElement;
    var focusInShell = EMBED || shellArmed || (active && device.contains(active));
    if (!focusInShell) return;
    var key = e.key;
    var lower = key.length === 1 ? key.toLowerCase() : key;

    if (p8) {
      var gk = GAME_KEY[key];
      if (gk != null) {
        e.preventDefault();
        var code = e.code || key;
        if (gameHeld[code] == null) {
          gameHeld[code] = gk;
          pressP8Key(gk, true);
        }
        return;
      }
      if (key === 'Escape' || key === 'Backspace') { e.preventDefault(); exitGame(); return; }
      if (key === ' ') { e.preventDefault(); exitGame(); return; }
      if (lower === 'l' || lower === 'r') { e.preventDefault(); setMode(state.mode === 'ds' ? '3ds' : 'ds'); return; }
      if (lower === '1' || lower === 'x') { e.preventDefault(); exitGame(); openApp('browser'); return; }
      if (lower === '2' || lower === 'y') { e.preventDefault(); exitGame(); openApp('store'); return; }
      if (lower === 's') { e.preventDefault(); exitGame(); openApp('settings'); return; }
      return;
    }

    if (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') {
      if (state.screen === 'home') {
        e.preventDefault();
        moveSelection(key.slice(5).toUpperCase());
        return;
      }
      if (state.screen === 'browser') {
        var scroller = topView.querySelector('.b-results, .b-article');
        if (scroller) {
          e.preventDefault();
          var back = key === 'ArrowUp' || key === 'ArrowLeft';
          scroller.scrollBy({ top: back ? -56 : 56, behavior: state.reduceMotion ? 'auto' : 'smooth' });
        }
      }
      return;
    }
    if (key === 'Escape' || key === 'Backspace') { e.preventDefault(); handleControl('B'); return; }
    var interactive = isInteractiveTarget(t);
    if (key === 'Enter') {
      if (interactive) return;
      e.preventDefault(); handleControl('A'); return;
    }
    if (key === ' ') {
      if (interactive) return;
      e.preventDefault(); handleControl('START'); return;
    }
    if (interactive) return;
    if (lower === 'l' || lower === 'r') { e.preventDefault(); handleControl(lower.toUpperCase()); return; }
    if (lower === '1' || lower === 'x') { e.preventDefault(); openApp('browser'); return; }
    if (lower === '2' || lower === 'y') { e.preventDefault(); openApp('store'); return; }
    if (lower === 's') { e.preventDefault(); handleControl('SELECT'); return; }
    if (lower === 'm') { e.preventDefault(); handleControl('MENU'); return; }
  }

  function onKeyUp(e) {
    if (!p8) return;
    var code = e.code || e.key;
    if (gameHeld[code] != null) {
      var k = gameHeld[code];
      delete gameHeld[code];
      pressP8Key(k, false);
    }
  }

  function releaseOnBlur() {
    if (p8) releaseAllInputs();
  }

  /* --------------------------------------------------------------- embed fit */
  function applyEmbedFit() {
    if (document.documentElement.getAttribute('data-embed') !== 'shell') return;
    var vw = window.innerWidth || document.documentElement.clientWidth || 480;
    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    var w = device.offsetWidth || 480;
    var h = device.offsetHeight || 760;
    var scale = Math.min((vw - 8) / w, (vh - 8) / h, 1.7);
    if (!isFinite(scale) || scale <= 0) scale = 1;
    device.style.transformOrigin = 'center center';
    device.style.transform = 'scale(' + Math.max(0.25, scale).toFixed(4) + ')';
  }

  /* --------------------------------------------------------------------- bind */
  function bindEvents() {
    topView.addEventListener('click', handleTopClick);
    bottomView.addEventListener('click', handleBottomClick);
    topView.addEventListener('input', handleTopInput);
    topView.addEventListener('submit', function (e) {
      if (e.target && e.target.id === 'browserForm') {
        e.preventDefault();
        var input = e.target.querySelector('#browserInput');
        var raw = input ? input.value : '';
        state.browser.input = raw;
        input = null;
        startInput(raw);
      }
    });

    bottomView.addEventListener('pointerdown', function (e) {
      var el = closest(e, '[data-p8-key]');
      if (!el || !p8) return;
      e.preventDefault();
      var key = Number(el.getAttribute('data-p8-key'));
      p8Pointers[e.pointerId] = key;
      pressP8Key(key, true);
    });
    window.addEventListener('pointerup', function (e) { releaseP8Pointer(e.pointerId); });
    window.addEventListener('pointercancel', function (e) { releaseP8Pointer(e.pointerId); });

    document.addEventListener('pointerdown', function (e) {
      shellArmed = !!(e.target && device.contains(e.target));
    }, true);

    device.addEventListener('click', function (e) {
      shellArmed = true;
      var el = closest(e, '[data-control]');
      if (!el) return;
      handleControl(el.getAttribute('data-control'));
      el.blur();
    });

    var sleepVeil = document.getElementById('sleepVeil');
    if (sleepVeil) sleepVeil.addEventListener('click', function () { setSleep(false); });

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseOnBlur);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { releaseOnBlur(); saveState(); }
    });
    window.addEventListener('pagehide', saveState);
    window.addEventListener('resize', function () { if (EMBED) applyEmbedFit(); });
    window.addEventListener('orientationchange', function () { setTimeout(applyEmbedFit, 150); });
  }

  function initShell() {
    if (ANDROID) document.documentElement.setAttribute('data-android', '1');
    if (state.screen === 'home') state.selected = Math.min(state.selected, Math.max(0, getHomeApps().length - 1));
    render();
    tickClocks();
    setInterval(tickClocks, 20000);
    bindEvents();
    if (EMBED) {
      applyEmbedFit();
      setTimeout(applyEmbedFit, 80);
      setTimeout(applyEmbedFit, 400);
    }
    if (ANDROID) {
      requestAnimationFrame(function () { showBoot(); });
    }
  }

  window.TwiShell = {
    openApp: openApp,
    openBrowser: function (target) {
      if (p8) leaveGame();
      var wasBrowser = state.screen === 'browser';
      if (!wasBrowser) state.screen = 'browser';
      if (target === 'wikipedia') { startArticle('Handheld game console'); return; }
      if (target) { startInput(target); return; }
      if (!wasBrowser) render();
    },
    setMode: function (mode, opts) { setMode(mode, opts); },
    launchGame: launchGame,
    handleBack: backAction,
    handleControl: handleControl,
    toast: toast,
    isAndroidShell: function () { return ANDROID; },
    isEmbedded: function () { return EMBED; },
    resetDemo: resetDemo
  };

  initShell();
})();
