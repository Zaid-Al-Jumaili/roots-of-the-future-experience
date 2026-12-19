/* Roots of the Future · application shell
   One chapter on screen at a time, like a cinematic deck. This file owns navigation
   (keys, wheel, swipe, deep links), the site chrome, and the two shared backdrops:
   the photoreal still canvas and the live light model. Chapters register themselves
   with Roots.App.register(def) from their own ch-*.js files.

   Chapter definition:
     { id,                          // must match an id in Roots.copy.chapters
       backdrop: 'still' | 'maquette' | 'none',
       scrim: 'bottom' | 'side' | 'edges' | 'dark' | 'none',
       scene: 'story',              // Roots.Audio scene name
       mount(el, app),              // build DOM once, at start
       enter({ from, dir, first }), leave({ to, dir }),
       step(dir) -> true if the chapter used the next/previous press itself,
       key(event) -> true if the chapter used the key,
       tick(time, dt),              // every frame while active, before the backdrop draws
       resize() }
*/
(function () {
  'use strict';
  var R = window.Roots, C = R.copy;
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body;

  /* ---------- icons (decorative; every button also carries an Arabic aria-label) ---------- */
  var svg = function (inner) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + inner + '</svg>'; };
  R.icons = {
    play: svg('<path class="solid" d="M8 5.5v13l11-6.5z"/>'),
    pause: svg('<path class="solid" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>'),
    soundOn: svg('<path d="M4 10v4h3.5L12 18V6L7.5 10z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'),
    soundOff: svg('<path d="M4 10v4h3.5L12 18V6L7.5 10z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
    expand: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    compress: svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
    menu: svg('<path d="M5 7h14M5 12h14M5 17h9"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    down: svg('<path d="M6 9.5l6 6 6-6"/>'),
    up: svg('<path d="M6 14.5l6-6 6 6"/>'),
    next: svg('<path d="M14.5 6l-6 6 6 6"/>'),   /* points left: forward in a right-to-left page */
    prev: svg('<path d="M9.5 6l6 6-6 6"/>'),
    replay: svg('<path d="M5 12a7 7 0 1 0 2.2-5.1"/><path d="M5 4.5V8h3.5"/>')
  };

  var App = (R.App = {
    defs: {},
    order: C.chapters,
    index: -1,
    still: null,
    maquette: null,
    stillIndex: -1,
    stillClip: '',
    sections: {},
    register: function (def) { App.defs[def.id] = def; }
  });

  var visited = {}, started = false, sheetOpen = false, lastFocus = null;

  /* ---------- errors: the list and the ?debug=1 box live in core.js (Roots.note), so every file is covered ---------- */
  var note = R.note;
  var noted = {};
  function noteOnce(key, e) { if (noted[key]) return; noted[key] = true; note(key + ': ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }

  function current() { return App.index < 0 ? null : App.defs[App.order[App.index].id] || null; }
  function indexOfId(id) { for (var i = 0; i < App.order.length; i++) if (App.order[i].id === id) return i; return -1; }
  /* a chapter that throws must never take the whole deck down with it */
  function safe(fn, ctx, a, b) { try { return fn ? fn.call(ctx, a, b) : undefined; } catch (e) { note((ctx && ctx.id ? ctx.id + ': ' : '') + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); } }

  /* ---------- shared backdrops ---------- */
  /* 0-7 are the concept stills; a name is a picture of the evening's programme */
  App.ref = function (n) { return typeof n === 'string' ? 'Zaid/evening/' + n + '.webp' : 'Zaid/refs/' + n + '.png'; };

  /* Film clips for the pictures. The clips sit in Zaid/media and are listed in Zaid/media/media.js.
     App.clip(3) or App.clip({ shot: 3, from, loop, mix, wait, armed, force, onstate }) gives what the picture engine
     needs to play shot 3, or null when there is no such clip, when it failed to load before, when
     clips are switched off (?clips=0, or the browser asks to save data), or when motion is reduced
     and the still is that very frame anyway. Clips are opened only when a picture asks for one. */
  App.clipsOff = R.params.get('clips') === '0' || !!(window.navigator.connection && window.navigator.connection.saveData);
  App.clip = function (arg) {
    var M = R.media, o = arg && typeof arg === 'object' ? arg : { shot: arg }, n = +o.shot;
    if (!M || !M.clips || !M.clips[n] || App.clipsOff || (M.missing && M.missing[n])) return null;
    var lead = (M.lead && M.lead[n]) || 'none';
    if (R.prefs.reducedMotion && lead === 'first') return null;
    return {
      key: n + '@' + (+o.from || 0) + (o.armed ? 'a' : ''), shot: n,
      src: (M.base || '') + M.clips[n], lead: lead, fit: M.fit ? M.fit[n] : null,
      from: o.from, loop: o.loop, mix: o.mix, wait: o.wait, armed: o.armed, force: o.force,
      poster: o.poster != null ? o.poster : M.poster ? M.poster[n] : null,
      onstate: function (state, info) {
        if (state === 'failed') (M.missing = M.missing || {})[n] = true;   /* not there: do not ask again */
        if (typeof o.onstate === 'function') o.onstate(state, info);
      }
    };
  };
  /* open a clip a moment before its picture is asked for, so it starts without a wait */
  App.preloadClip = function (arg) { var c = App.still && App.still.preload ? App.clip(arg) : null; if (c) App.still.preload(c); };

  /* Show concept still n (0-7) on the shared canvas, cross-dissolving from whatever is there.
     Every call fully describes the picture, so nothing leaks from the chapter before:
       seconds   length of the dissolve (0.9)          cut      true = no dissolve
       fit       'auto' | 'cover' | 'band' ('auto')    view     { zoom, fx, fy } in image pixels
       tween     seconds to travel to that view        ease     name of the easing ('inOut')
       overlays  [fn] light drawn over the picture     reveal   fn, the picture lit through a mask
       wash      { color, amount }                     dim      brightness outside the reveal
       band      { centre, height, maxZoom } the picture window on tall phone screens
       clip      a film shot (1-11) that plays in the picture's place, see App.clip; the still is
                 what shows if the clip is not there, cannot play, or motion is reduced
       again     true = ask for the picture afresh even if it is the one already up
       mend      function (ctx, toScreen, time, pxPerImagePx): paint over a detail of the picture
     Resolves when the picture starts to show. */
  App.showStill = function (n, opts) {
    opts = opts || {};
    var s = App.still;
    if (!s) return Promise.resolve();
    var src = App.ref(n), p;
    var clip = opts.clip != null ? App.clip(opts.clip) : null, key = clip ? clip.key : '';
    var look = { fit: opts.fit || 'auto', overlays: opts.overlays, reveal: opts.reveal, wash: opts.wash, dim: opts.dim, band: opts.band, mend: opts.mend };
    if (App.stillIndex === n && App.stillClip === key && !opts.again) { s.set(look); p = App.stillReady || Promise.resolve(); }
    else {
      if (s.holdClip) s.holdClip(false);              /* a new picture never inherits a chapter's pause */
      /* the incoming picture starts where this call says, or centred; it never inherits a camera */
      if (opts.view && !opts.tween) look.view = opts.view;
      look.clip = clip;
      p = App.stillIndex < 0 || opts.cut ? s.load(src, look) : s.swap(src, opts.seconds == null ? 0.9 : opts.seconds, look);
    }
    App.stillIndex = n; App.stillClip = key;
    $('still-canvas').setAttribute('aria-label', C.alt[n] || (C.altEvening && C.altEvening[n]) || '');
    if (opts.view) { if (opts.tween) s.tweenView(opts.view, opts.tween, opts.ease || 'inOut'); else s.setView(opts.view); }
    App.stillReady = p.catch(function () { /* a missing picture must never stop the show */ });
    return App.stillReady;
  };

  function setBackdrop(kind) {
    kind = kind || 'none';
    /* both canvases are drawn only while one fades into the other, not at every chapter change */
    if (body.getAttribute('data-backdrop') !== kind) backdropChangedAt = R.ticker.time;
    body.setAttribute('data-backdrop', kind);
    /* only the picture that is showing is described to a screen reader */
    [['still-canvas', 'still'], ['maquette-canvas', 'maquette']].forEach(function (c) {
      var n = $(c[0]); if (!n) return;
      if (kind === c[1]) n.removeAttribute('aria-hidden'); else n.setAttribute('aria-hidden', 'true');
    });
  }
  /* a chapter may switch between the picture and the live model while it is on screen */
  App.setBackdrop = setBackdrop;
  App.setScrim = function (kind) { body.setAttribute('data-scrim', kind || 'none'); };
  var backdropChangedAt = -10;

  function drawBackdrops(time, dt) {
    var s = App.still, canPause = s && s.setPaused;
    /* under the film everything waits: the chapter, its timed sounds and its picture */
    if (R.Film && R.Film.isOpen) { if (canPause) s.setPaused(true); return; }
    var def = current();
    if (def && def.tick) { try { def.tick(time, dt); } catch (e) { noteOnce(def.id + '.tick', e); } }
    var kind = body.getAttribute('data-backdrop'), fading = time - backdropChangedAt < 1.3;
    if (canPause) s.setPaused(!(kind === 'still' || fading));       /* a clip nobody can see does not run */
    /* a drawing error is reported once and must never stop the loop */
    if (App.still && (kind === 'still' || fading)) { try { App.still.draw(time); } catch (e) { noteOnce('still.draw', e); } }
    if (App.maquette && (kind === 'maquette' || fading)) { try { App.maquette.draw(time, dt); } catch (e) { noteOnce('maquette.draw', e); } }
  }

  /* ---------- navigation ---------- */
  App.go = function (target, opts) {
    opts = opts || {};
    var i = typeof target === 'string' ? indexOfId(target) : target;
    if (i < 0 || i >= App.order.length || i === App.index) return false;
    var from = App.index, dir = i > from ? 1 : -1;
    var prevMeta = from >= 0 ? App.order[from] : null, prevDef = current();
    var prevBackdrop = body.getAttribute('data-backdrop');   /* what the viewer is actually looking at (a chapter may have switched it) */
    if (prevDef) safe(prevDef.leave, prevDef, { to: App.order[i].id, dir: dir });
    if (prevMeta) App.sections[prevMeta.id].classList.remove('is-active');

    App.index = i;
    var meta = App.order[i], def = App.defs[meta.id] || {};
    body.setAttribute('data-chapter', meta.id);
    body.setAttribute('data-palette', meta.palette);
    setBackdrop(def.backdrop);
    App.setScrim(def.scrim);
    App.sections[meta.id].classList.add('is-active');
    safe(def.enter, def, { from: prevMeta ? prevMeta.id : null, dir: dir, first: !visited[meta.id], fromBackdrop: prevBackdrop });
    visited[meta.id] = true;

    if (R.Audio) {
      R.Audio.setScene(def.scene || meta.id, { fade: 1.6 });
      if (from >= 0) R.Audio.play('whoosh');
    }
    updateChrome();
    if (!opts.silent) { try { window.history.replaceState(null, '', '#' + meta.id); } catch (e) { /* file protocol in some browsers */ } }
    $('live').textContent = meta.label;
    if (opts.focus) { var sec = App.sections[meta.id]; sec.setAttribute('tabindex', '-1'); try { sec.focus({ preventScroll: true }); } catch (e) { sec.focus(); } }
    R.emit('chapter', { id: meta.id, index: i, from: prevMeta ? prevMeta.id : null });
    /* once this chapter has settled, the one that follows may open what it will need (a film clip) */
    window.clearTimeout(warmTimer);
    if (R.frozenTime == null) warmTimer = window.setTimeout(function () {
      var nx = App.order[App.index + 1], nd = nx && App.defs[nx.id];
      if (App.index === i && nd && nd.warm && !document.hidden && !body.classList.contains('is-gate')) safe(nd.warm, nd);
    }, 1400);
    return true;
  };
  var warmTimer = 0;

  App.next = function () {
    var def = current();
    if (def && def.step && safe(def.step, def, 1)) return;
    if (App.index < App.order.length - 1) App.go(App.index + 1);
  };
  App.prev = function () {
    var def = current();
    if (def && def.step && safe(def.step, def, -1)) return;
    if (App.index > 0) App.go(App.index - 1);
  };

  /* The opening holds everything behind the seed until it is touched. */
  App.setGate = function (on) { body.classList.toggle('is-gate', !!on); };

  App.openFilm = function (shot) {
    if (!R.Film) return;
    if (R.Audio) R.Audio.unlock();
    R.Film.open({ shot: shot || 1, base: '' });
  };

  function updateChrome() {
    var n = App.order.length, i = App.index;
    $('pager-count').textContent = R.arDigits(i + 1) + ' ' + (C.ui.of || '/') + ' ' + R.arDigits(n);
    $('btn-prev').style.visibility = i > 0 ? 'visible' : 'hidden';
    $('btn-next').style.visibility = i < n - 1 ? 'visible' : 'hidden';
    var nav = $('rootnav');
    nav.style.setProperty('--p', n > 1 ? i / (n - 1) : 0);
    Array.prototype.forEach.call(nav.querySelectorAll('button'), function (b, k) {
      b.classList.toggle('is-past', k < i);
      b.classList.toggle('is-current', k === i);
      if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    Array.prototype.forEach.call($('sheet').querySelectorAll('li button'), function (b, k) {
      if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  }

  /* ---------- sound and full screen ---------- */
  function soundIsOn() { return !!(R.Audio && R.Audio.unlocked && !R.Audio.muted); }
  function paintSound() {
    var on = soundIsOn(), b = $('btn-sound');
    b.innerHTML = on ? R.icons.soundOn : R.icons.soundOff;
    b.setAttribute('data-on', on ? '1' : '0');          /* the label names what a press will do, so no pressed state is announced */
    b.setAttribute('aria-label', on ? C.ui.mute : C.ui.unmute);
    b.title = on ? C.ui.mute : C.ui.unmute;
  }
  App.toggleSound = function () {
    if (!R.Audio) return;
    if (!R.Audio.unlocked) { R.Audio.unlock(); R.Audio.setMuted(false); var d = current(); if (d) R.Audio.setScene(d.scene || App.order[App.index].id, { fade: 1.2 }); }
    else R.Audio.setMuted(!R.Audio.muted);
    paintSound();
  };
  App.paintSound = paintSound;

  var fsEl = document.documentElement;
  var fsRequest = fsEl.requestFullscreen || fsEl.webkitRequestFullscreen;
  var fsExit = document.exitFullscreen || document.webkitExitFullscreen;
  function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function paintFull() {
    var b = $('btn-full'), on = isFull();
    b.innerHTML = on ? R.icons.compress : R.icons.expand;
    b.setAttribute('aria-label', on ? C.ui.exitFullscreen : C.ui.fullscreen);
    b.title = on ? C.ui.exitFullscreen : C.ui.fullscreen;
  }
  App.toggleFull = function () {
    if (!fsRequest) return;
    try { if (isFull()) fsExit.call(document); else { var p = fsRequest.call(fsEl); if (p && p.catch) p.catch(function () {}); } } catch (e) { /* not allowed here */ }
  };

  /* ---------- chapter sheet ---------- */
  /* while the list is open nothing behind it can take the focus or a key */
  function setBehindSheet(on) { ['topbar', 'chapters', 'rootnav', 'pager'].forEach(function (id) { var n = $(id); if (n) n.inert = on; }); }
  function openSheet() {
    sheetOpen = true; lastFocus = document.activeElement;
    setBehindSheet(true);
    var s = $('sheet'); s.classList.add('is-open'); s.setAttribute('aria-hidden', 'false');
    var cur = s.querySelector('[aria-current="true"]') || s.querySelector('li button');
    if (cur) cur.focus();
  }
  function closeSheet() {
    sheetOpen = false;
    setBehindSheet(false);
    var s = $('sheet'); s.classList.remove('is-open'); s.setAttribute('aria-hidden', 'true');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ---------- input ---------- */
  function overlayOpen() { return sheetOpen || (R.Film && R.Film.isOpen); }
  /* true when the gesture belongs to something under the pointer rather than to the deck */
  function ownedByTarget(target, dy) {
    if (!target || !target.closest) return false;
    if (target.closest('[data-nogesture]')) return true;
    var sc = target.closest('.scroll');
    if (sc && sc.scrollHeight > sc.clientHeight + 2) {
      if (dy > 0 && sc.scrollTop + sc.clientHeight < sc.scrollHeight - 1) return true;
      if (dy < 0 && sc.scrollTop > 0) return true;
    }
    return false;
  }

  /* a page that has been pinch-zoomed is being looked around, not paged */
  function zoomedIn() { return !!(window.visualViewport && window.visualViewport.scale > 1.01); }

  var wheelAcc = 0, wheelLockUntil = 0, wheelTimer = 0;
  window.addEventListener('wheel', function (e) {
    if (!started || overlayOpen() || e.ctrlKey || zoomedIn() || ownedByTarget(e.target, e.deltaY)) return;
    var now = window.performance.now();
    /* one gesture, one step: the lock holds until the stream of events has paused (touchpad inertia) */
    if (now < wheelLockUntil) { if (wheelLockUntil - now < 200) wheelLockUntil = now + 200; return; }
    wheelAcc += e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1);   /* lines and pages, where a browser reports those */
    window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(function () { wheelAcc = 0; }, 220);
    if (Math.abs(wheelAcc) >= 50) {                    /* one notch still counts with the page zoomed to 200 % */
      if (wheelAcc > 0) App.next(); else App.prev();
      wheelAcc = 0; wheelLockUntil = now + 1150;
    }
  }, { passive: true });

  var touch = null;
  window.addEventListener('touchstart', function (e) {
    if (!started || overlayOpen() || zoomedIn() || e.touches.length !== 1) { touch = null; return; }
    var t = e.touches[0];
    touch = { x: t.clientX, y: t.clientY, at: window.performance.now(), target: e.target };
  }, { passive: true });
  window.addEventListener('touchend', function (e) {
    if (!touch || overlayOpen()) { touch = null; return; }
    var t = e.changedTouches[0], dx = t.clientX - touch.x, dy = t.clientY - touch.y;
    var quick = window.performance.now() - touch.at < 900, tg = touch.target;
    touch = null;
    if (!quick || Math.abs(dy) < 64 || Math.abs(dy) < Math.abs(dx) * 1.4) return;
    if (ownedByTarget(tg, -dy)) return;
    if (dy < 0) App.next(); else App.prev();
  }, { passive: true });

  window.addEventListener('keydown', function (e) {
    if (!started || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (R.Film && R.Film.isOpen) return;                 /* the film has its own keys */
    if (sheetOpen) { if (e.key === 'Escape') { closeSheet(); e.preventDefault(); } return; }
    /* a key held down is one press: a leaning hand or a clicker kept down must not run through the deck */
    if (e.repeat && /^(?:Arrow(?:Left|Right|Up|Down)|Page(?:Up|Down)|Home|End|Enter| )$/.test(e.key)) { e.preventDefault(); return; }
    var def = current();
    if (def && def.key && safe(def.key, def, e)) { e.preventDefault(); return; }
    var t = e.target, gate = body.classList.contains('is-gate');
    var onControl = !!(t && t.closest && t.closest('button, summary, a[href], input, select, textarea, [role="slider"], [contenteditable="true"]'));
    var ownsArrows = !!(t && t.closest && t.closest('[role="slider"], input[type="range"], [role="tablist"], [role="radiogroup"], [data-keys]'));
    /* the page keys are what a presentation clicker sends: only a slider keeps them for itself */
    var ownsPage = !!(t && t.closest && t.closest('[role="slider"], input[type="range"], [data-keys]'));
    var used = true;
    switch (e.key) {
      case 'ArrowLeft': case 'ArrowDown': if (ownsArrows) return; App.next(); break;
      case 'PageDown': if (ownsPage) return; App.next(); break;
      case 'ArrowRight': case 'ArrowUp': if (ownsArrows) return; App.prev(); break;
      case 'PageUp': if (ownsPage) return; App.prev(); break;
      case ' ': case 'Enter': if (onControl) return; App.next(); break;
      case 'Home': if (!gate) App.go(0); break;        /* the seed is the only way through the gate */
      case 'End': if (!gate) App.go(App.order.length - 1); break;
      default:
        if (e.code === 'KeyM') App.toggleSound();
        else if (e.code === 'KeyF') App.toggleFull();
        else if (/^Digit[1-9]$/.test(e.code) && !gate) App.go(+e.code.slice(5) - 1);
        else used = false;
    }
    if (used) e.preventDefault();
  });

  /* chrome dims when nobody is touching anything */
  var idleTimer = 0;
  function poke() {
    body.classList.remove('is-idle');
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(function () { if (!sheetOpen) body.classList.add('is-idle'); }, 5200);
  }
  ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (n) { window.addEventListener(n, poke, { passive: true }); });

  var resizeTimer = 0;
  function onResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(function () {
      if (App.still) try { App.still.resize(); } catch (e) { /* ignore */ }
      if (App.maquette) try { App.maquette.resize(); } catch (e) { /* ignore */ }
      var def = current(); if (def) safe(def.resize, def);
    }, 60);
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  /* ---------- start ---------- */
  function buildChrome() {
    document.title = C.title + ' | ' + C.kicker.split(' · ')[0];
    $('brand').querySelector('span').textContent = C.title;
    $('brand').querySelector('small').textContent = C.kicker;
    $('brand').setAttribute('aria-label', C.title + '. ' + C.chapters[0].label);
    $('brand').addEventListener('click', function () { if (!body.classList.contains('is-gate')) App.go(0, { focus: true }); });

    var w = $('btn-watch');
    w.innerHTML = R.icons.play + '<span class="hide-s">' + C.ui.watch + '</span>';   /* on a phone the bar keeps the round gold button, without the words */
    w.setAttribute('aria-label', C.ui.watch); w.title = C.ui.watch;
    w.addEventListener('click', function () { App.openFilm(1); });
    if (!R.Film) w.hidden = true;

    $('btn-sound').addEventListener('click', App.toggleSound);
    if (!R.Audio) $('btn-sound').hidden = true;
    paintSound();
    R.on('audio:muted', paintSound);
    R.on('audio:unlocked', paintSound);                /* a chapter may have started the sound itself */

    $('btn-full').addEventListener('click', App.toggleFull);
    if (!fsRequest) $('btn-full').hidden = true;
    paintFull();
    document.addEventListener('fullscreenchange', paintFull);
    document.addEventListener('webkitfullscreenchange', paintFull);

    var m = $('btn-menu');
    m.innerHTML = R.icons.menu; m.setAttribute('aria-label', C.ui.menu); m.title = C.ui.menu;
    m.addEventListener('click', openSheet);

    var p = $('btn-prev'), n = $('btn-next');
    p.innerHTML = R.icons.up + '<span>' + C.ui.prev + '</span>';
    n.innerHTML = '<span>' + C.ui.next + '</span>' + R.icons.down;
    /* the second click of a double-click is not a second step */
    p.addEventListener('click', function (e) { if (e.detail > 1) return; App.prev(); });
    n.addEventListener('click', function (e) { if (e.detail > 1) return; App.next(); });

    var nav = $('rootnav');
    nav.setAttribute('aria-label', C.a11y.chapterNav);
    nav.appendChild(R.el('i', { class: 'root-fill', 'aria-hidden': 'true' }));
    var list = $('sheet').querySelector('ol');
    $('sheet').setAttribute('aria-label', C.ui.menu);
    var closeBtn = $('sheet').querySelector('.sheet-close');
    closeBtn.innerHTML = R.icons.close; closeBtn.setAttribute('aria-label', C.ui.close);
    closeBtn.addEventListener('click', closeSheet);
    $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) closeSheet(); });

    App.order.forEach(function (meta, i) {
      nav.appendChild(R.el('button', { type: 'button', 'aria-label': meta.label, onclick: function () { App.go(i, { focus: true }); } }, [R.el('span', { text: meta.label })]));
      list.appendChild(R.el('li', null, [R.el('button', { type: 'button', onclick: function () { closeSheet(); App.go(i, { focus: true }); } }, [
        R.el('span', { class: 'n num', text: R.arDigits(i + 1) }), R.el('span', { text: meta.label })
      ])]));
    });

    R.on('film:open', function () { body.classList.add('is-film'); });
    R.on('film:close', function () {
      body.classList.remove('is-film');
      var d = current();
      if (R.Audio && d) R.Audio.setScene(d.scene || App.order[App.index].id, { fade: 1.2 });
      paintSound();
    });
  }

  function start() {
    if (started) return;
    /* ?t=<seconds> asks for one exact frame: skip every CSS transition so nothing is caught mid-fade */
    if (R.frozenTime != null) body.classList.add('snap');
    if (R.prefs.reducedMotion) body.classList.add('calm');
    R.on('prefs', function () { body.classList.toggle('calm', R.prefs.reducedMotion); });

    buildChrome();

    var sc = $('still-canvas'), mc = $('maquette-canvas');
    if (R.Still) { try { App.still = R.Still.create(sc, { maxPixels: 2600000 }); } catch (e) { note('still: ' + e); } }
    if (R.Maquette) { try { App.maquette = R.Maquette.create(mc, { seed: 7 }); mc.setAttribute('aria-label', C.a11y.maquette); } catch (e) { note('maquette: ' + e); } }

    App.order.forEach(function (meta) {
      var el = $('ch-' + meta.id), def = App.defs[meta.id];
      App.sections[meta.id] = el;
      el.setAttribute('aria-label', meta.label);
      if (def) safe(def.mount, def, el, App);
    });

    R.ticker.add(drawBackdrops);
    started = true;
    /* let the browser take in the resting state of every chapter first, so the type of the first
       one makes its entrance on a deep link as it does on arrival from a neighbour */
    void body.offsetHeight;

    var hashId = (window.location.hash || '').replace('#', ''), startAt = indexOfId(hashId);
    App.go(startAt > 0 ? startAt : 0, { silent: true });
    poke();

    /* an address typed or picked from a bookmark while the site is open */
    window.addEventListener('hashchange', function () {
      var i = indexOfId((window.location.hash || '').replace('#', ''));
      if (i >= 0 && !body.classList.contains('is-gate')) App.go(i, { silent: true });
    });

    /* A reload or a bookmark in the middle of the deck has no seed to wake the sound, so the first
       click or key does it. The sound button and the M key keep their own meaning. */
    if (startAt > 0 && R.Audio) {
      var wake = function (e) {
        if (e.type === 'keydown' && (e.key === 'Escape' || e.key === 'Tab' || e.key === 'Shift' || e.altKey || e.ctrlKey || e.metaKey)) return;
        window.removeEventListener('click', wake, true); window.removeEventListener('keydown', wake, true);
        if (R.Audio.unlocked || e.code === 'KeyM' || (e.target && e.target.closest && e.target.closest('#btn-sound'))) return;
        R.Audio.unlock();
        var d = current(); if (d) R.Audio.setScene(d.scene || App.order[App.index].id, { fade: 1.2 });
        paintSound();
      };
      window.addEventListener('click', wake, true); window.addEventListener('keydown', wake, true);
    }

    /* lift the loader when the first picture is ready, or after a short grace period */
    var lifted = false, lift = function () { if (lifted) return; lifted = true; body.classList.remove('is-loading'); R.emit('ready'); };
    window.setTimeout(lift, 2600);
    if (App.stillReady) App.stillReady.then(lift, lift);
    else window.setTimeout(lift, 350);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
