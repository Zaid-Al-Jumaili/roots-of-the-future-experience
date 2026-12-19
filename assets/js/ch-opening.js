/* Roots of the Future · chapter 1: the opening
   The page begins the way the ceremony does: a golden ghaf seed alone in the dark. The first
   touch is the seed. It unlocks the sound, sends rings and hairline roots of light across the
   glass, and the dark opens onto the stage with the title.

   States: gate (waiting for the touch) → opening (about 3 s) → open.
   Test hooks: ?gate=0 starts already open; ?gate=1.4 freezes the transition 1.4 s in. */
(function () {
  'use strict';
  var R = window.Roots, C = R.copy, App = R.App, O = C.opening;

  var SEED = { x: 452, y: 224 };                 /* the seed in Zaid/refs/4.png, image pixels */
  var GATE_VIEW = { zoom: 1.14, fx: SEED.x, fy: SEED.y };
  var GATE_BAND = { centre: 0.45, height: 0.62, maxZoom: 2.4 };   /* on a tall phone the seed keeps its place */
  var FULL_VIEW = { zoom: 1, fx: 416, fy: 233 };
  var STAGE_DRIFT = { zoom: 1.055, fx: 412, fy: 228 };
  var SQUASH = 0.46;                             /* the glass is seen at a shallow angle */

  var el, fx, g, veil, hit, ring, gateText, main, watchBtn, titleEl, writing = false;
  var WRITE_FROM = 3.25, WRITE_FOR = 1.9;        /* seconds into the transition */
  var state = 'gate', openAt = 0, fired = {}, size = { w: 1, h: 1, cw: 1, ch: 1, dpr: 1 };
  var seedPx = { x: 0, y: 0 }, r0 = 240, roots = [], active = false, fxLive = true;
  var forced = R.params.has('gate') ? parseFloat(R.params.get('gate')) : null;

  /* ----- hairline roots, generated once, in units of half the screen diagonal ----- */
  function buildRoots() {
    var rnd = R.rng(41), out = [], N = 12, i;
    function walk(x, y, a, len, wobble) {
      var pts = [[x, y]], steps = Math.max(12, Math.round(len * 90)), ds = len / steps;
      var p1 = rnd() * 6.28, p2 = rnd() * 6.28, f1 = 3 + rnd() * 4, f2 = 9 + rnd() * 8;
      for (var s = 1; s <= steps; s++) {
        var t = s / steps;
        var h = a + wobble * (Math.sin(p1 + t * f1) * 0.55 + Math.sin(p2 + t * f2) * 0.22);
        x += Math.cos(h) * ds; y += Math.sin(h) * ds;
        pts.push([x, y]);
      }
      return pts;
    }
    for (i = 0; i < N; i++) {
      var a = (i / N) * Math.PI * 2 + (rnd() - 0.5) * 0.42;
      var len = 0.62 + rnd() * 0.55;
      var main = walk(Math.cos(a) * 0.03, Math.sin(a) * 0.03, a, len, 0.9);
      out.push({ pts: main, delay: rnd() * 0.16, w: 1.25, a: 1 });
      var kids = 1 + (rnd() * 3 | 0);
      for (var k = 0; k < kids; k++) {
        var at = 0.18 + rnd() * 0.6, idx = Math.floor(at * (main.length - 1));
        var side = rnd() < 0.5 ? -1 : 1;
        var child = walk(main[idx][0], main[idx][1], a + side * (0.5 + rnd() * 0.7), len * (0.22 + rnd() * 0.3), 1.2);
        out.push({ pts: child, delay: 0.16 + at * 0.55, w: 0.8, a: 0.7 });
      }
    }
    return out;
  }

  function measure() {
    size = R.fitCanvas(fx, 1800000);
    var s = App.still, p = null;
    if (s && s.toCss && state !== 'open') { try { p = s.toCss(SEED.x, SEED.y); } catch (e) { p = null; } }
    if (p && p.length) p = { x: p[0], y: p[1] };
    if (!p || !isFinite(p.x) || !isFinite(p.y) || p.x < size.cw * 0.2 || p.x > size.cw * 0.8 || p.y < size.ch * 0.2 || p.y > size.ch * 0.8) {
      p = { x: size.cw / 2, y: size.ch / 2 };
    }
    seedPx = p;
    r0 = R.clamp(Math.min(size.cw, size.ch) * 0.36, 150, 440);
    el.style.setProperty('--sx', p.x.toFixed(1) + 'px');
    el.style.setProperty('--sy', p.y.toFixed(1) + 'px');
    el.style.setProperty('--r0', r0.toFixed(0) + 'px');
    /* the invitation sits just under the seed's reflection, wherever the picture puts it */
    var under = null;
    if (s && s.toCss && state === 'gate') { try { under = s.toCss(SEED.x, 322); } catch (e) { under = null; } }
    var ty = under && isFinite(under.y) ? under.y : p.y + r0 * 0.56;
    el.style.setProperty('--ty', R.clamp(ty, size.ch * 0.4, Math.min(size.ch * 0.84, size.ch - 72)).toFixed(1) + 'px');   /* both lines stay on a short screen */
  }

  function strokeRoot(root, upto, unit, alpha) {
    var pts = root.pts, n = Math.floor(upto * (pts.length - 1));
    if (n < 1) return null;
    g.beginPath();
    g.moveTo(seedPx.x * size.dpr + pts[0][0] * unit, seedPx.y * size.dpr + pts[0][1] * unit * SQUASH);
    for (var i = 1; i <= n; i++) g.lineTo(seedPx.x * size.dpr + pts[i][0] * unit, seedPx.y * size.dpr + pts[i][1] * unit * SQUASH);
    g.lineWidth = root.w * 5 * size.dpr; g.strokeStyle = R.rgba(R.pal.amber, 0.1 * alpha * root.a); g.stroke();
    g.lineWidth = root.w * size.dpr; g.strokeStyle = R.rgba(R.pal.goldHi, 0.85 * alpha * root.a); g.stroke();
    return pts[n];
  }

  function drawFx(time, u) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size.w, size.h);
    var calm = R.prefs.reducedMotion, d = size.dpr, cx = seedPx.x * d, cy = seedPx.y * d;
    var unit = Math.hypot(size.w, size.h) * 0.5;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.globalCompositeOperation = 'lighter';

    if (state === 'gate') {
      /* an invitation: the seed glints, one slow ring keeps leaving it */
      var breath = calm ? 0.6 : 0.5 + 0.5 * Math.sin(time * 1.5);
      var spr = R.glow(R.pal.goldHi, 256), gs = r0 * d * (1.25 + 0.2 * breath);
      g.globalAlpha = 0.1 + 0.1 * breath;
      g.drawImage(spr, cx - gs / 2, cy - gs * SQUASH * 0.9, gs, gs * SQUASH * 1.8);
      var loops = calm ? [0.55] : [(time / 3.4) % 1, (time / 3.4 + 0.5) % 1];
      loops.forEach(function (v) {
        g.globalAlpha = Math.pow(1 - v, 1.6) * 0.5;
        g.lineWidth = 1.2 * d; g.strokeStyle = R.rgba(R.pal.goldHi, 1);
        g.beginPath(); g.ellipse(cx, cy + r0 * d * 0.1, r0 * d * (0.3 + v * 0.75), r0 * d * (0.3 + v * 0.75) * SQUASH, 0, 0, 6.2832); g.stroke();
      });
      g.globalAlpha = 1;
      return;
    }

    /* the touch: three rings, then roots */
    var fade = 1 - R.smooth(R.invLerp(2.3, 3.8, u));
    if (fade <= 0) { g.globalAlpha = 1; return; }
    for (var k = 0; k < 3; k++) {
      var v = R.clamp01((u - k * 0.16) / 1.5);
      if (v <= 0 || v >= 1) continue;
      var rr = unit * 0.95 * R.ease.out(v);
      g.globalAlpha = Math.pow(1 - v, 1.4) * 0.85;
      g.lineWidth = (2.2 - k * 0.5) * d; g.strokeStyle = R.rgba(R.pal.goldHi, 1);
      g.beginPath(); g.ellipse(cx, cy, rr, rr * SQUASH, 0, 0, 6.2832); g.stroke();
    }
    var flash = 1 - R.clamp01(u / 0.7);
    if (flash > 0) {
      var fs = r0 * d * (1.6 + (1 - flash) * 1.6);
      g.globalAlpha = flash * 0.75;
      g.drawImage(R.glow(R.pal.goldHi, 256), cx - fs / 2, cy - fs / 2, fs, fs);
    }
    var prog = R.ease.out(R.clamp01((u - 0.12) / 2.5)), tip = R.glow(R.pal.goldHi, 48);
    g.globalAlpha = 1;
    roots.forEach(function (root) {
      var p = R.clamp01((prog - root.delay) / (1 - root.delay));
      if (p <= 0) return;
      var head = strokeRoot(root, p, unit, fade);
      if (head && p < 1) {
        var ts = 30 * d;
        g.globalAlpha = fade * root.a;
        g.drawImage(tip, cx + head[0] * unit - ts / 2, cy + head[1] * unit * SQUASH - ts / 2, ts, ts);
        g.globalAlpha = 1;
      }
    });
    g.globalAlpha = 1;
  }

  function setVeil(u) {
    if (state === 'open') { veil.style.opacity = '0'; return; }
    var breathe = state === 'gate' && !R.prefs.reducedMotion ? 1 + 0.035 * Math.sin(R.ticker.time * 1.5) : 1;
    var k = state === 'gate' ? 0 : R.ease.inOut(R.clamp01(u / 2.3));
    var far = Math.hypot(size.cw, size.ch) * 1.5;
    veil.style.setProperty('--r', (R.lerp(r0 * breathe, far, k)).toFixed(1) + 'px');
    veil.style.opacity = String(1 - R.smooth(R.invLerp(1.7, 2.6, u)));
  }

  function stopWriting() { writing = false; if (el) el.classList.remove('is-writing'); }

  function clearFx() { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, size.w, size.h); fxLive = false; }

  function showOpen(instant) {
    var hadFocus = document.activeElement === hit;
    state = 'open';
    el.classList.add('is-open');
    el.classList.remove('is-opening');
    App.setGate(false);
    if (active) App.setScrim('bottom');
    hit.hidden = true;
    gateText.classList.add('is-gone');
    main.removeAttribute('aria-hidden');
    veil.style.opacity = '0';
    if (instant) clearFx();
    /* the title is written from the right, the way the roots travel (driven from tick) */
    if (!instant && !R.prefs.reducedMotion && titleEl) {
      writing = true;
      titleEl.style.setProperty('--w', '0%');
      el.classList.add('is-writing');
    } else stopWriting();
    if (hadFocus && watchBtn && !watchBtn.hidden) { try { watchBtn.focus({ preventScroll: true }); } catch (e) { watchBtn.focus(); } }
  }

  /* the stage picture; keepView leaves a camera move that is already running alone */
  function stageStill(seconds, keepView) {
    var s = App.still;
    var opts = { seconds: seconds, fit: 'auto', clip: 1 };          /* film shot 1 is this very stage, moving */
    if (!keepView) opts.view = FULL_VIEW;
    return App.showStill(0, opts).then(function () {
      if (!s || !active || state === 'gate' || App.stillIndex !== 0 || R.prefs.reducedMotion || R.frozenTime != null) return;
      s.tweenView(STAGE_DRIFT, 30, 'out');
    });
  }

  function begin() {
    if (state !== 'gate') return;
    if (R.Audio) {
      R.Audio.unlock();
      R.Audio.setScene('opening', { fade: 2.5 });
      R.Audio.play('seed');
      App.paintSound();
    }
    gateText.classList.add('is-gone');
    if (R.prefs.reducedMotion || R.frozenTime != null) { showOpen(true); stageStill(0.8); return; }
    state = 'opening'; openAt = R.ticker.time; fired = {}; fxLive = true;
    el.classList.add('is-opening');
    if (App.still) App.still.tweenView(FULL_VIEW, 2.0, 'inOut');
  }

  /* things that happen once at a given second of the transition */
  function at(u, sec, name, fn) { if (u >= sec && !fired[name]) { fired[name] = true; fn(); } }

  R.App.register({
    id: 'opening',
    backdrop: 'still',
    scrim: 'none',
    scene: 'opening',

    mount: function (section) {
      el = section;
      roots = buildRoots();
      veil = R.el('div', { class: 'op-veil', 'aria-hidden': 'true' });
      fx = R.el('canvas', { class: 'op-fx', 'aria-hidden': 'true' });
      g = fx.getContext('2d');
      ring = R.el('i', { 'aria-hidden': 'true' });
      hit = R.el('button', { class: 'op-hit', type: 'button', 'aria-label': O.seedLabel, onclick: begin }, [ring]);
      gateText = R.el('div', { class: 'op-gate', 'aria-hidden': 'true' }, [
        R.el('p', { class: 'op-touch' }, [O.touch]),
        R.el('p', { class: 'note' }, [O.touchHint])
      ]);

      var watch = watchBtn = R.el('button', { class: 'btn btn--gold btn--big', type: 'button', onclick: function () { App.openFilm(1); } });
      watch.innerHTML = R.icons.play;
      watch.appendChild(R.el('span', null, [O.watch]));
      watch.appendChild(R.el('small', null, [O.watchSub]));
      if (!R.Film) watch.hidden = true;
      var explore = R.el('button', { class: 'btn btn--big', type: 'button', onclick: function () { App.next(); } }, [O.explore]);

      var stats = R.el('div', { class: 'op-stats rise', style: '--i:5' }, O.stats.map(function (s) {
        return R.el('div', { class: 'stat' }, [R.el('b', { class: 'num' }, [s.n]), R.el('span', null, [s.l])]);
      }));

      main = R.el('div', { class: 'op-main', 'aria-hidden': 'true' }, [
        R.el('div', { class: 'op-title' }, [
          R.el('p', { class: 'tag rise', style: '--i:0' }, [C.kicker]),
          titleEl = R.el('h1', { class: 'h-hero rise', style: '--i:1' }, [C.title]),
          R.el('p', { class: 'lede rise', style: '--i:3' }, [O.line]),
          R.el('div', { class: 'row op-actions rise', style: '--i:6' }, [watch, explore])
        ]),
        R.el('div', { class: 'op-side' }, [stats, R.el('p', { class: 'note illus rise', style: '--i:7' }, [C.ui.illustrative])])
      ]);

      [veil, fx, hit, gateText, main].forEach(function (n) { el.appendChild(n); });
      new window.Image().src = App.ref(0);       /* warm the cache for the reveal */
    },

    enter: function (info) {
      active = true;
      /* arriving from another chapter, or asked to skip: no gate */
      if (state !== 'open' && (info.from || forced === 0)) showOpen(true);
      if (state === 'open') {
        clearFx();
        App.setScrim('bottom');
        stageStill(App.stillIndex < 0 ? 0 : 1.1);
        return;
      }
      App.setGate(true);
      var s = App.still;
      App.showStill(4, { cut: true, band: GATE_BAND, view: GATE_VIEW });
      if (App.preloadClip) App.preloadClip(1);     /* the stage behind the seed is opened while the seed waits */
      if (forced != null && forced > 0) {          /* frozen mid-transition, for review frames */
        state = 'opening'; fired = {}; fxLive = true;
        el.classList.add('is-opening'); gateText.classList.add('is-gone');
        if (s) s.setView(FULL_VIEW);
      }
      measure();
    },

    leave: function () {
      active = false;
      stopWriting();
      if (state !== 'open') showOpen(true);
      clearFx();
      App.setGate(false);
    },

    step: function (dir) {
      if (state === 'gate' && dir > 0) {
        /* a scroll is not a touch: the browser would keep the sound asleep, so the gate waits for a
           click, a tap or a key (which all count) */
        var ua = window.navigator.userActivation;
        if (ua && !ua.hasBeenActive) return true;
        begin(); return true;
      }
      return state === 'opening';
    },

    key: function (e) {
      if (state === 'gate' && (e.key === 'Enter' || e.key === ' ')) { begin(); return true; }
      return false;
    },

    tick: function (time) {
      if (!fxLive) return;
      var u = state === 'gate' ? 0 : (forced != null && forced > 0 ? forced : time - openAt);
      measure();                                   /* the light stays on the seed while the camera moves */
      setVeil(u);
      drawFx(time, u);
      if (state === 'gate') return;
      at(u, 0.12, 'roots', function () { if (R.Audio) R.Audio.play('roots'); });
      at(u, 1.85, 'stage', function () { if (R.Audio) R.Audio.play('bloom'); stageStill(2.0, true); });
      at(u, 2.9, 'open', function () { showOpen(false); });
      if (writing) {
        var w = R.clamp01((u - WRITE_FROM) / WRITE_FOR);
        if (w >= 1) stopWriting(); else titleEl.style.setProperty('--w', (R.ease.inOut(w) * 100).toFixed(2) + '%');
      }
      if (u > 4.2 && state === 'open' && !writing) clearFx();   /* the last roots have faded and the title is written */
    },

    resize: function () { measure(); }
  });
})();
