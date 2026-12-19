/* Roots of the Future · core utilities
   Classic script with no dependencies. Safe when index.html is opened straight from disk
   (file protocol): no modules, no fetch, no reading pixels back from images. */
(function () {
  'use strict';
  var R = (window.Roots = window.Roots || {});

  /* ---------- script errors ----------
     Kept from the very first script on, so a file that fails to load or to run is on the list
     whichever file it is. Review aid: ?debug=1 in the address prints the list on the page. */
  R.errors = [];
  R.note = function (msg) {
    if (R.errors.length >= 200) return;                /* a fault that repeats must not grow for a whole meeting */
    R.errors.push(String(msg));
    if (window.console) window.console.error('[roots]', msg);
    if (!/[?&]debug(=|&|$)/.test(window.location.search) || !document.body) return;
    var box = document.getElementById('debug-errors');
    if (!box) {
      box = document.createElement('pre');
      box.id = 'debug-errors'; box.dir = 'ltr';
      box.style.cssText = 'position:fixed;z-index:999;left:0;right:0;top:0;margin:0;padding:10px 14px;background:#400;color:#fff;font:13px/1.4 Consolas,monospace;white-space:pre-wrap;text-align:left';
      document.body.appendChild(box);
    }
    box.textContent = R.errors.join('\n');
  };
  window.addEventListener('error', function (e) {
    R.note(e && e.message ? e.message + '  (' + String(e.filename || '').split('/').pop() + ':' + e.lineno + ')' : 'resource failed: ' + ((e && e.target && (e.target.src || e.target.href)) || '?'));
  }, true);
  window.addEventListener('unhandledrejection', function (e) { R.note('promise: ' + (e && e.reason && e.reason.message ? e.reason.message : e && e.reason)); });

  /* ---------- math ---------- */
  R.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  R.clamp01 = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  R.lerp = function (a, b, t) { return a + (b - a) * t; };
  R.invLerp = function (a, b, v) { return a === b ? 0 : R.clamp01((v - a) / (b - a)); };
  R.remap = function (v, a, b, c, d) { return R.lerp(c, d, R.invLerp(a, b, v)); };
  R.smooth = function (t) { t = R.clamp01(t); return t * t * (3 - 2 * t); };
  R.ease = {
    linear: function (t) { return t; },
    inOut: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    out: function (t) { return 1 - Math.pow(1 - t, 3); },
    in: function (t) { return t * t * t; },
    outExpo: function (t) { return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); },
    outBack: function (t) { var c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  };

  /* colours are [r, g, b] in 0-255 */
  R.hex = function (h) {
    h = String(h).replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  };
  R.mixRGB = function (a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  R.rgba = function (c, a) {
    return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : Math.round(R.clamp01(a) * 1000) / 1000) + ')';
  };

  /* shared palette for canvas work; the same hues are in base.css as custom properties */
  R.pal = {
    night: [5, 8, 14],        /* page black, slightly blue */
    ink: [247, 236, 214],     /* warm white for text and specular cores */
    gold: [243, 200, 119],    /* human, heritage, the tree when lit */
    goldHi: [255, 227, 166],
    amber: [240, 168, 81],    /* arrival, sunset */
    ember: [255, 157, 60],    /* the travelling pulse */
    bronze: [168, 105, 42],   /* unlit metal of the tree and the seed */
    sand: [217, 185, 138],
    leaf: [159, 217, 143],    /* life returning */
    forest: [15, 42, 28],
    turq: [111, 230, 211],    /* night screens and sky accents */
    indigo: [12, 20, 64],
    moon: [196, 214, 255]
  };

  /* seeded random: the same seed gives the same sequence on every machine */
  R.rng = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------- text ---------- */
  /* Numbers for display. UAE official and press Arabic normally uses 0-9, so that is the
     default; set Roots.digits = 'arab' (see the top of copy.js) to show ٠-٩ everywhere. */
  R.digits = 'latn';
  R.arDigits = function (v) {
    var s = String(v);
    return R.digits === 'arab' ? s.replace(/\d/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.charAt(+d); }) : s;
  };
  /* "[warmly] text [short pause] more" becomes "text more" */
  R.stripTags = function (line) {
    /* the script types three full stops where the site's own lines use the single ellipsis sign */
    return String(line).replace(/\[[^\]]*\]/g, ' ').replace(/\.{3}/g, '…').replace(/\s+/g, ' ').trim();
  };
  /* the same line as caption parts, split where the performer pauses */
  R.captionParts = function (line) {
    return String(line).split(/\[(?:short|long) pause\]/i).map(R.stripTags).filter(Boolean);
  };

  /* ---------- environment ---------- */
  R.params = new URLSearchParams(window.location.search);
  R.store = {
    get: function (k, d) { try { var v = window.localStorage.getItem('roots.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { window.localStorage.setItem('roots.' + k, JSON.stringify(v)); } catch (e) { /* private mode or file protocol */ } }
  };

  var listeners = {};
  R.on = function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); return function () { R.off(name, fn); }; };
  R.off = function (name, fn) { var l = listeners[name]; if (!l) return; var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); };
  R.emit = function (name, data) { var l = listeners[name]; if (!l) return; l.slice().forEach(function (fn) { fn(data); }); };

  var rm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  R.prefs = {
    /* ?motion=reduce forces the calm version, ?motion=full forces the animated one */
    reducedMotion: R.params.get('motion') === 'reduce' ? true : R.params.get('motion') === 'full' ? false : !!(rm && rm.matches),
    /* A mute lasts until the page is closed and is not carried to the next opening: a mute left
       over from a rehearsal must never make the showing silent. (To remember it across openings,
       read it back here: !!R.store.get('muted', false).) */
    muted: false
  };
  if (rm && !R.params.has('motion')) {
    var onRm = function () { R.prefs.reducedMotion = rm.matches; R.emit('prefs', R.prefs); };
    if (rm.addEventListener) rm.addEventListener('change', onRm); else if (rm.addListener) rm.addListener(onRm);
  }

  /* ---------- clock and ticker ----------
     One requestAnimationFrame loop for the whole site. Listeners get (time, dt) in seconds.
     ?t=12.5 freezes time at 12.5 s so a page renders one exact, repeatable frame. */
  R.frozenTime = R.params.has('t') ? parseFloat(R.params.get('t')) || 0 : null;
  var ticks = [], raf = 0, last = 0, t0 = 0, now = 0;
  function frame(ms) {
    raf = -1;                          /* inside a frame: a listener added now must not start a second loop */
    if (!t0) { t0 = ms; last = ms; }
    var dt = Math.min(0.1, (ms - last) / 1000);
    last = ms;
    if (R.frozenTime != null) { now = R.frozenTime; dt = 0; } else { now += dt; }
    ticks.slice().forEach(function (fn) {
      /* one listener that throws must not stop the others, or the next frame */
      try { fn(now, dt); } catch (e) { if (!fn.rootsFailed) { fn.rootsFailed = true; R.note('tick: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); } }
    });
    raf = ticks.length && !document.hidden ? window.requestAnimationFrame(frame) : 0;
  }
  function kick() { if (!raf && ticks.length && !document.hidden) { last = 0; t0 = 0; raf = window.requestAnimationFrame(function (ms) { t0 = ms; last = ms; frame(ms); }); } }
  R.ticker = {
    add: function (fn) { ticks.push(fn); kick(); return function () { var i = ticks.indexOf(fn); if (i >= 0) ticks.splice(i, 1); }; },
    get time() { return now; }
  };
  document.addEventListener('visibilitychange', kick);

  /* ---------- canvas helpers ---------- */
  /* Size a canvas to its CSS box times device pixel ratio, capped by a pixel budget. */
  R.fitCanvas = function (canvas, maxPixels) {
    var cw = canvas.clientWidth || canvas.parentNode.clientWidth || 1;
    var ch = canvas.clientHeight || canvas.parentNode.clientHeight || 1;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var budget = maxPixels || 2600000;
    if (cw * ch * dpr * dpr > budget) dpr = Math.sqrt(budget / (cw * ch));
    var w = Math.max(1, Math.round(cw * dpr)), h = Math.max(1, Math.round(ch * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    return { w: w, h: h, dpr: dpr, cw: cw, ch: ch };
  };

  /* Soft round light sprite, cached. Draw it with globalCompositeOperation = 'lighter'. */
  var glowCache = {};
  R.glow = function (color, size) {
    size = Math.max(4, Math.round(size));
    var key = (color[0] | 0) + ',' + (color[1] | 0) + ',' + (color[2] | 0) + '@' + size;
    var c = glowCache[key];
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = size;
    var g = c.getContext('2d'), r = size / 2, grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, R.rgba(R.mixRGB(color, [255, 255, 255], 0.55), 1));
    grad.addColorStop(0.18, R.rgba(color, 0.85));
    grad.addColorStop(0.5, R.rgba(color, 0.22));
    grad.addColorStop(1, R.rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    glowCache[key] = c;
    return c;
  };

  /* Tiny DOM builder: R.el('button', { class: 'x', 'aria-label': '…', onclick: fn }, [children or text]) */
  R.el = function (tag, attrs, children) {
    var e = document.createElement(tag), k;
    if (attrs) for (k in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, k) || attrs[k] == null) continue;
      if (k.slice(0, 2) === 'on' && typeof attrs[k] === 'function') e.addEventListener(k.slice(2), attrs[k]);
      else if (k === 'text') e.textContent = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    if (children != null) (Array.isArray(children) ? children : [children]).forEach(function (ch) {
      if (ch == null) return;
      e.appendChild(typeof ch === 'string' ? document.createTextNode(ch) : ch);
    });
    return e;
  };

  /* The narration script lives in Zaid/shots.js as a top-level const, which is visible by
     bare name but not on window. Returns [[refIndex, title, taggedLine], ...] or []. */
  R.shots = function () {
    try { return typeof shots !== 'undefined' && Array.isArray(shots) ? shots : []; } catch (e) { return []; }
  };
})();
