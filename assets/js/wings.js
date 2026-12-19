/* Roots of the Future · wings.js  →  Roots.Wings
   The pictures on the two LED wings beside the tree, painted procedurally: no images, no text.

     Roots.Wings.paint(ctx, x, y, w, h, scene, time, { side: 'L' | 'R', progress: 0..1, run: 0..1 })
     Roots.Wings.scenes     ['neutral','reception','film','oasis','night','roots','renewal','sky','gold']

   ONE PANORAMA
   The two wings are the left and right halves of one picture and the tree stands in the gap, so
   everything is placed in metres across the stage (the maquette's x): the left wing shows
   -18 .. -3.5, the right wing 3.5 .. 18. Horizon, ridges and the direction of the light therefore
   agree across the gap. The sun or the moon stands at LIGHT_X, two thirds of the way out on the
   right wing. "Toward the tree" means toward the inner edge of each wing.
   Sizes of things (oryx, trees, palms) follow the height of the wing; positions follow its width.

   ONE LAND, MANY LIGHTS
   night, renewal, sky and gold relight the same desert (LAND: four dune ridges, a dry wadi, two
   ghaf trees, the standing oryx), so a cross-fade between them reads as a lighting change, not a
   cut. oasis and reception share its far range. roots is the same place seen under the ground.

   HOW IT STAYS CHEAP
   paint() is called every frame for both wings. Everything that does not move is painted once
   per scene, side and pixel size into offscreen canvases (see entry()); a frame is then one or
   two blits plus a few dozen small sprites and points of light. Growth (roots, renewal) is
   cached as a short series of finished steps and only the moving front is drawn live. Nothing
   integrates: every frame is a pure function of (scene, time, progress, run, size), so ?t= gives
   a repeatable frame. Measured with _dev/wings.html?perf=300 in Chrome's software canvas on the
   build machine, both wings together take 0.1 to 0.8 ms a frame at the maquette's 448 x 160
   (the busiest: the sliding sheets of film and reception, gold, and roots or renewal in
   mid-change) and up to about 1.2 ms at 560 x 200.

   The frame behind which the maquette shows a wing is dune-shaped: full height two thirds of the
   way out, sweeping down to about 30 % of the height at the inner edge. The pictures are composed
   for that: tall things stand in the outer half, the ground and the water run through to the tree.

   Reduced motion (Roots.prefs.reducedMotion): drifting, travelling and rising stop at a still
   pose; light still breathes.

   Extras beside the contract: Roots.Wings.clear() drops every cached layer; Roots.Wings.info()
   reports the cache. paint() resets and restores the context state; it ignores the caller's
   globalAlpha (a wing is painted opaque, fade it afterwards). */
(function () {
  'use strict';
  var R = (window.Roots = window.Roots || {});
  if (!R.clamp || !R.rng || !R.glow) {
    if (window.console) console.error('[roots] wings.js needs core.js loaded first');
    return;
  }

  var TAU = Math.PI * 2;
  var clamp = R.clamp, clamp01 = R.clamp01, lerp = R.lerp, smooth = R.smooth, rgba = R.rgba, pal = R.pal;
  function ramp(v, a, b) { return smooth((v - a) / (b - a)); }
  function frac(v) { return v - Math.floor(v); }
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

  var SCENES = ['neutral', 'reception', 'film', 'oasis', 'night', 'roots', 'renewal', 'sky', 'gold'];

  /* ------------------------------------------------------------------ the panorama */
  var SPAN = 14.5, INNER = 3.5, OUTER = 18;      /* metres: a wing is 14.5 wide and starts 3.5 from the centre line */
  var LIGHT_X = 13;                              /* where the sun or the moon stands */
  var MAX_W = 1024;                              /* layers are never cached wider than this; larger wings are scaled up */

  /* One wing at one pixel size. x() and X() convert between metres and pixels. */
  function Frame(side, W, H) {
    this.L = side !== 'R'; this.side = this.L ? 'L' : 'R';
    this.W = W; this.H = H; this.U = H / 160;    /* U: one pixel at the maquette's 160-pixel wing height */
    this.k = W / SPAN; this.x0 = this.L ? -OUTER : INNER;
    this.inner = this.L ? W : 0;                 /* pixel x of the edge next to the tree */
    this.dir = this.L ? 1 : -1;                  /* pixel direction that points to the tree */
  }
  Frame.prototype.x = function (X) { return (X - this.x0) * this.k; };
  Frame.prototype.X = function (x) { return this.x0 + x / this.k; };
  Frame.prototype.u = function (x) { return this.L ? 1 - x / this.W : x / this.W; };       /* 0 at the tree, 1 at the outer end */
  Frame.prototype.xu = function (u) { return this.L ? (1 - u) * this.W : u * this.W; };

  /* ------------------------------------------------------------------ noise (build time only) */
  function hash(ix, iy, s) {
    var h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(s + 1, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /* smooth value noise; wrap > 0 makes it repeat every `wrap` cells along x */
  function vnoise(x, y, s, wrap) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ix1 = ix + 1;
    if (wrap) { ix = ((ix % wrap) + wrap) % wrap; ix1 = (ix + 1) % wrap; }
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    var a = hash(ix, iy, s), b = hash(ix1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix1, iy + 1, s);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  function fbm(x, y, s, oct, wrap) {
    var v = 0, a = 0.5, n = 0, i;
    for (i = 0; i < oct; i++) { v += a * vnoise(x, y, s + i * 19, wrap); n += a; x *= 2; y *= 2; a *= 0.5; if (wrap) wrap *= 2; }
    return v / n;
  }

  /* ------------------------------------------------------------------ small painting tools */
  function vgrad(g, y0, y1, stops) {
    var gr = g.createLinearGradient(0, y0, 0, y1), i;
    for (i = 0; i < stops.length; i += 2) gr.addColorStop(stops[i], rgba(stops[i + 1]));
    return gr;
  }
  /* a soft elliptical pool of colour; op is the blend ('screen' adds light without burning out) */
  function glowAt(g, x, y, rx, ry, c, a, op) {
    if (a <= 0 || rx <= 0 || ry <= 0) return;
    g.save();
    g.globalCompositeOperation = op || 'screen';
    g.translate(x, y); g.scale(1, ry / rx);
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, rgba(c, a)); gr.addColorStop(0.3, rgba(c, a * 0.6)); gr.addColorStop(0.62, rgba(c, a * 0.2)); gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr; g.fillRect(-rx, -rx, 2 * rx, 2 * rx);
    g.restore();
  }
  /* fills the current path with a colour that falls off elliptically from (x, y) */
  function fadeFill(g, x, y, rx, ry, c, a) {
    g.save();
    g.translate(x, y); g.scale(1, ry / rx);
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, rgba(c, a)); gr.addColorStop(0.55, rgba(c, a * 0.5)); gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr; g.fill();
    g.restore();
  }
  /* closed path through points given y UP around an origin (the traced shapes) */
  function poly(g, pts, ox, oy, sx, sy) {
    var i;
    g.beginPath();
    for (i = 0; i < pts.length; i++) { if (i) g.lineTo(ox + pts[i][0] * sx, oy - pts[i][1] * sy); else g.moveTo(ox + pts[i][0] * sx, oy - pts[i][1] * sy); }
    g.closePath();
  }

  /* film grain and a soft mottle, laid over finished layers so nothing is a flat digital fill */
  var grainC = null, mottleC = null;
  function grainTile() {
    if (grainC) return grainC;
    var n = 128, g, im, d, rnd = R.rng(9001), i, v;
    grainC = makeCanvas(n, n); g = grainC.getContext('2d'); im = g.createImageData(n, n); d = im.data;
    for (i = 0; i < n * n; i++) { v = 128 + (rnd() + rnd() - 1) * 74; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    return grainC;
  }
  function mottleTile() {
    if (mottleC) return mottleC;
    var w = 224, h = 80, g, im, d, x, y, i = 0, v;
    mottleC = makeCanvas(w, h); g = mottleC.getContext('2d'); im = g.createImageData(w, h); d = im.data;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++, i += 4) {
      v = 128 + (fbm((x * 0.83 + y * 0.56) / 24, (y * 0.83 - x * 0.56) / 17, 311, 4) - 0.5) * 300;      /* turned, so the lattice of the noise never lines up with the pixels */
      d[i] = d[i + 1] = d[i + 2] = clamp(v, 0, 255); d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return mottleC;
  }
  function texture(g, W, H, grain, mottle) {
    g.save();
    if (mottle) { g.globalCompositeOperation = 'soft-light'; g.globalAlpha = mottle; g.drawImage(mottleTile(), 0, 0, W, H); }
    if (grain) { g.globalCompositeOperation = 'overlay'; g.globalAlpha = grain; g.fillStyle = g.createPattern(grainTile(), 'repeat'); g.fillRect(0, 0, W, H); }
    g.restore();
  }

  /* ------------------------------------------------------------------ light sprites (drawn with 'lighter') */
  var spriteCache = {};
  /* soft: a round gaussian-like blob.  dash: the same squeezed flat, for glints on water and sand. */
  function sprite(kind, c) {
    var key = kind + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0), s = spriteCache[key], g, gr;
    if (s) return s;
    if (kind === 'soft') {
      s = makeCanvas(64, 64); g = s.getContext('2d');
      gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, rgba(c, 1)); gr.addColorStop(0.16, rgba(c, 0.78)); gr.addColorStop(0.34, rgba(c, 0.44)); gr.addColorStop(0.55, rgba(c, 0.17)); gr.addColorStop(0.78, rgba(c, 0.04)); gr.addColorStop(1, rgba(c, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    } else {
      s = makeCanvas(96, 24); g = s.getContext('2d');
      g.translate(48, 12); g.scale(4, 1);
      gr = g.createRadialGradient(0, 0, 0, 0, 0, 12);
      gr.addColorStop(0, rgba(R.mixRGB(c, [255, 255, 255], 0.6), 1)); gr.addColorStop(0.2, rgba(c, 0.8)); gr.addColorStop(0.5, rgba(c, 0.24)); gr.addColorStop(1, rgba(c, 0));
      g.fillStyle = gr; g.fillRect(-12, -12, 24, 24);
    }
    spriteCache[key] = s;
    return s;
  }
  /* a falling willow ember: bright head at the bottom, long fading tail above it */
  var streakC = null;
  function streakSprite() {
    if (streakC) return streakC;
    var w = 12, h = 128, g, gr;
    streakC = makeCanvas(w, h); g = streakC.getContext('2d');
    gr = g.createLinearGradient(0, 0, 0, h - 6);
    gr.addColorStop(0, 'rgba(255,170,70,0)'); gr.addColorStop(0.6, 'rgba(255,180,84,0.05)'); gr.addColorStop(1, 'rgba(255,200,110,0.24)');
    g.fillStyle = gr; g.fillRect(w / 2 - 3, 0, 6, h - 6);
    gr = g.createLinearGradient(0, 0, 0, h - 6);
    gr.addColorStop(0, 'rgba(255,196,96,0)'); gr.addColorStop(0.55, 'rgba(255,206,116,0.2)'); gr.addColorStop(1, 'rgba(255,232,170,0.88)');
    g.fillStyle = gr; g.fillRect(w / 2 - 1, 0, 2, h - 6);
    g.drawImage(R.glow(pal.goldHi, 16), 0, h - 12, 12, 12);
    return streakC;
  }
  /* a rising spark with the wake it leaves below it, in one sprite */
  function cometSprite(c) {
    var key = 'comet' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0), cv = spriteCache[key], g, gr;
    if (cv) return cv;
    cv = makeCanvas(16, 56); g = cv.getContext('2d');
    g.save(); g.translate(8, 8); g.scale(1, 9);
    gr = g.createRadialGradient(0, 0, 0, 0, 0, 5.2);
    gr.addColorStop(0, rgba(c, 0.3)); gr.addColorStop(0.5, rgba(c, 0.1)); gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr; g.fillRect(-6, 0, 12, 5.3);
    g.restore();
    g.drawImage(R.glow(c, 16), 0, 0, 16, 16);
    spriteCache[key] = cv;
    return cv;
  }

  /* ------------------------------------------------------------------ cache of painted layers
     One entry per scene, side and pixel size; reception and film share one entry between the
     sides. Least recently used entries are dropped when the pixel budget is passed. */
  var store = {}, storePx = 0, stamp = 0, BUDGET = 18e6;
  function Entry() { this.px = 0; this.used = 0; this.list = []; }
  Entry.prototype.canvas = function (w, h) {
    var c = makeCanvas(w, h);
    this.list.push(c); this.px += c.width * c.height; storePx += c.width * c.height;
    return c;
  };
  function entry(name, side, W, H, build) {
    var key = name + '|' + side + '|' + W + 'x' + H, e = store[key];
    if (!e) {
      e = store[key] = new Entry();
      e.f = new Frame(side, W, H);
      build(e, e.f);
    }
    e.used = ++stamp;
    return e;
  }
  function trim() {
    var keys = Object.keys(store).sort(function (a, b) { return store[a].used - store[b].used; }), i, e, j;
    for (i = 0; i < keys.length - 2 && storePx > BUDGET * 0.6; i++) {
      e = store[keys[i]];
      for (j = 0; j < e.list.length; j++) e.list[j].width = e.list[j].height = 0;      /* give the memory back now */
      storePx -= e.px; delete store[keys[i]];
    }
  }
  /* A soft elliptical glow rendered once at the size it is shown, so that a frame lays it down as
     a plain unscaled blit (scaling a small sprite up to that size every frame costs far more). */
  function haloLayer(e, rx, ry, c) {
    var w = Math.max(2, Math.round(rx) * 2), h = Math.max(2, Math.round(ry) * 2), cv = e.canvas(w, h);
    glowAt(cv.getContext('2d'), w / 2, h / 2, w / 2, h / 2, c, 1, 'source-over');
    return cv;
  }
  function clearAll() { var k, e, j; for (k in store) { e = store[k]; for (j = 0; j < e.list.length; j++) e.list[j].width = e.list[j].height = 0; } store = {}; storePx = 0; }

  /* ------------------------------------------------------------------ silhouettes
     Traced from the stills by data-shapes.js; coarse built-in copies stand in when it is absent. */
  var FALLBACK = {
    oryx: [[-0.531,0.349],[-0.439,0.602],[-0.33,0.697],[-0.247,0.723],[-0.001,0.712],[0.14,0.768],[0.252,0.778],[0.285,0.855],[0.197,0.922],[0.182,0.985],[0.244,0.968],[0.299,0.922],[0.414,0.919],[0.469,0.979],[0.531,0.996],[0.513,0.931],[0.433,0.855],[0.394,0.573],[0.225,0.258],[0.199,0.06],[0.226,0.002],[0.153,0.02],[0.165,0.201],[0.131,0.099],[0.14,0.005],[0.095,0.016],[0.104,0.357],[-0.106,0.308],[-0.19,0.352],[-0.289,0.211],[-0.276,0.025],[-0.324,0.038],[-0.357,0.197],[-0.312,0.334],[-0.44,0.15],[-0.431,0.038],[-0.457,0.033],[-0.477,0.052],[-0.481,0.15],[-0.508,0.186],[-0.509,0.291]],
    horns: [[[0.32,0.918],[0.272,1.173],[0.201,1.525]],[[0.391,0.918],[0.41,1.082],[0.46,1.525]]],
    canopy: [[-1.269,0.601],[-1.187,0.642],[-1.202,0.694],[-1.091,0.686],[-0.967,0.755],[-0.798,0.79],[-0.751,0.835],[-0.808,0.876],[-0.878,0.85],[-0.883,0.897],[-0.962,0.875],[-0.946,0.91],[-1.008,0.93],[-0.933,0.966],[-0.738,0.987],[-0.712,0.96],[-0.751,0.94],[-0.719,0.913],[-0.614,0.924],[-0.559,0.885],[-0.459,0.909],[-0.3,0.869],[-0.22,0.873],[-0.205,0.912],[-0.105,0.87],[0.044,0.972],[0.269,1],[0.337,0.99],[0.272,0.915],[0.384,0.872],[0.354,0.824],[0.483,0.833],[0.523,0.792],[0.568,0.85],[0.638,0.845],[0.645,0.79],[0.698,0.769],[0.827,0.78],[0.967,0.744],[0.894,0.671],[0.907,0.634],[0.947,0.633],[0.947,0.67],[1.037,0.631],[1.057,0.674],[1.201,0.654],[1.221,0.582],[1.38,0.531],[1.331,0.474],[0.957,0.493],[0.882,0.425],[0.792,0.443],[0.668,0.408],[0.374,0.428],[0.304,0.393],[0.284,0.451],[-0.088,0.464],[-0.282,0.406],[-0.384,0.427],[-0.414,0.483],[-0.529,0.45],[-0.559,0.503],[-0.644,0.481],[-0.669,0.437],[-0.863,0.442],[-0.918,0.525],[-1.053,0.503],[-1.093,0.56],[-1.142,0.537],[-1.167,0.58]],
    trunk: [[0.304,0.393],[0.281,0.332],[0.159,0.282],[0.104,0.202],[0.093,0.117],[0.134,0.005],[-0.115,0],[-0.133,0.017],[-0.067,0.147],[-0.062,0.197],[-0.13,0.262],[-0.25,0.314],[-0.282,0.406],[-0.26,0.474],[-0.155,0.479],[-0.155,0.404],[-0.078,0.384],[-0.014,0.342],[-0.03,0.479],[0.011,0.479],[0.032,0.279],[0.124,0.341],[0.253,0.386],[0.291,0.474]]
  };
  var shapeSet = null;
  function shapes() {
    if (shapeSet) return shapeSet;
    var S = R.shapes || {}, o = S.oryxStanding || {}, t = S.ghaf || {}, l = S.oryxLeap || {};
    function ok(a, n) { return Array.isArray(a) && a.length >= n && Array.isArray(a[0]); }
    shapeSet = {
      oryx: ok(o.outline, 12) ? o.outline : FALLBACK.oryx,
      horns: ok(o.horns, 1) && ok(o.horns[0], 2) ? o.horns : FALLBACK.horns,
      canopy: ok(t.canopy, 12) ? t.canopy : FALLBACK.canopy,
      trunk: ok(t.trunk, 6) ? t.trunk : FALLBACK.trunk,
      leap: ok(l.points, 40) ? l.points : null
    };
    return shapeSet;
  }

  /* ------------------------------------------------------------------ the land
     A ridge is a base line minus a few dunes. bump: [centre X in metres, height as a fraction of
     the wing height, half-width toward -X, half-width toward +X]; unequal half-widths give the
     long windward slope and the short slip face of a real dune. y() is a fraction of the height. */
  function Ridge(base, wob, bumps, period) {
    var X, y, t = 9;
    this.base = base; this.wob = wob; this.bumps = bumps; this.period = period || 0;
    for (X = period ? 0 : -OUTER; X <= (period || OUTER); X += 0.25) { y = this.y(X); if (y < t) t = y; }
    this.top = t;                                 /* the highest point, for gradients and tiles */
  }
  Ridge.prototype.y = function (X) {
    var w = this.wob, y = this.base - w[0] * Math.sin(X * w[1] + w[2]), b = this.bumps, P = this.period, i, d, t;
    for (i = 0; i < b.length; i++) {
      d = X - b[i][0];
      if (P) d -= P * Math.round(d / P);
      t = d / (d < 0 ? b[i][2] : b[i][3]);
      if (t > -3 && t < 3) y -= b[i][1] * Math.exp(-t * t);
    }
    return y;
  };
  var LAND = [
    new Ridge(0.668, [0.010, 0.33, 0.6], [[-16.4, 0.082, 5.2, 4.4], [-8.4, 0.046, 3.4, 4.6], [-0.8, 0.03, 4, 4], [6.2, 0.04, 3.2, 3.6], [11.5, 0.088, 4.4, 3.4], [16.9, 0.056, 3, 3.4]]),      /* the far range */
    new Ridge(0.752, [0.008, 0.52, 2.1], [[-13.2, 0.062, 5.2, 2.8], [-5.6, 0.036, 3.2, 2.6], [2.2, 0.026, 3, 3.4], [8.6, 0.044, 2.6, 4.4], [15.2, 0.058, 3, 4.8]]),                           /* far dunes */
    new Ridge(0.862, [0.007, 0.61, 4.4], [[-16.8, 0.078, 4.2, 4.6], [-10.4, 0.05, 4.4, 3], [-3.4, 0.028, 3.2, 3], [4.6, 0.03, 3, 3.4], [10.9, 0.054, 3.2, 4.2], [17.2, 0.074, 4.4, 3.6]]),      /* the dunes the oryx stand on */
    new Ridge(1.02, [0.006, 0.45, 1.2], [[-17.6, 0.105, 3.6, 5.6], [-7.4, 0.04, 4, 4], [0, 0.03, 4, 4], [8.4, 0.045, 4.4, 3.8], [17.8, 0.11, 5.4, 3.4]])                                     /* foreground, rising at the outer ends */
  ];
  /* the wadi between the oryx dunes and the foreground: dry bed at night, water in renewal */
  function bedY(X) { return 0.912 + 0.02 * Math.sin(X * 0.41 + 0.7) + 0.011 * Math.sin(X * 1.07 + 2.2); }
  function bedT(X) { return 0.026 + 0.009 * Math.sin(X * 0.63 + 1.1); }
  /* ghaf trees: [X, ridge, set below the ridge line, height, squeeze, mirrored, seed] */
  var TREES = [
    [-7.8, 1, 0.012, 0.15, 0.8, false, 11], [7.4, 1, 0.012, 0.14, 0.8, true, 12], [-12.0, 1, 0.012, 0.1, 0.85, true, 15], [13.9, 1, 0.014, 0.11, 0.85, false, 16],
    [-14.9, 2, 0.02, 0.46, 0.72, false, 13], [16.3, 2, 0.02, 0.36, 0.74, true, 14]
  ];
  /* the oryx: [X, set below the ridge line, body height, delay before it starts to run] */
  var ACTORS = { L: [[-11.2, 0.03, 0.27, 0.05], [-9.2, 0.008, 0.2, 0]], R: [[10.4, 0.03, 0.27, 0.03]] };

  function ridgePath(g, f, r, step) {
    var x, W = f.W, H = f.H;
    g.beginPath(); g.moveTo(-2, H + 2);
    for (x = -2; x <= W + 2 + step; x += step) g.lineTo(x, r.y(f.X(x)) * H);
    g.lineTo(W + 2 + step, H + 2); g.closePath();
  }
  /* One dune: a knife-edge crest runs from the peak toward the viewer. The face turned away from
     the light falls into shadow right up to that edge and the other face catches the light, so
     the edge is the meeting of two tones with only a breath of light on it, never a drawn line. */
  function dune(g, f, r, b, c, lightX, shift) {
    var H = f.H, U = f.U, k = f.k, X0 = b[0] + shift, xp = f.x(X0), yp = r.y(X0) * H;
    if (xp < -10 * k || xp > f.W + 10 * k) return;
    var d = X0 <= lightX ? 1 : -1, lean = c.lean == null ? 0.6 : c.lean;
    var wSh = (d > 0 ? b[2] : b[3]) * k, wLit = (d > 0 ? b[3] : b[2]) * k;
    var drop = b[1] * H * 1.5 + 0.035 * H;
    var xe = xp - d * lean * wSh * 0.75, ye = yp + drop, qx = xp - d * lean * wSh * 0.1, qy = yp + drop * 0.62, gr;
    g.beginPath(); g.moveTo(xp, yp); g.quadraticCurveTo(qx, qy, xe, ye); g.lineTo(xp - d * wSh * 1.8, ye); g.lineTo(xp - d * wSh * 1.8, yp - 0.3 * H); g.closePath();
    fadeFill(g, lerp(xp, xe, 0.3), lerp(yp, ye, 0.3), wSh * 1.3, drop * 0.72, c.sh, c.shA);
    g.beginPath(); g.moveTo(xp, yp); g.quadraticCurveTo(qx, qy, xe, ye); g.lineTo(xp + d * wLit * 1.6, ye); g.lineTo(xp + d * wLit * 1.6, yp - 0.3 * H); g.closePath();
    fadeFill(g, lerp(xp, xe, 0.2), lerp(yp, ye, 0.2), wLit * 1.15, drop * 0.8, c.hi, c.hiA);
    gr = g.createLinearGradient(xp, yp, xe, ye);
    gr.addColorStop(0, rgba(c.rim, c.rimA * 0.34)); gr.addColorStop(0.55, rgba(c.rim, c.rimA * 0.1)); gr.addColorStop(1, rgba(c.rim, 0));
    g.beginPath(); g.moveTo(xp, yp); g.quadraticCurveTo(qx, qy, xe, ye);
    g.strokeStyle = gr; g.lineWidth = Math.max(0.8, 1.5 * U); g.lineCap = 'round'; g.stroke();
  }
  /* c: { top, mid, low, rim, rimA, sh, shA, hi, hiA, lean, haze, hazeA, light, lightA }
     tex: [grain, mottle] laid inside the ridge only (for layers that stay transparent above it) */
  function paintRidge(g, f, r, c, lightX, tex) {
    var W = f.W, H = f.H, U = f.U, step = Math.max(1, 1.5 * U), yTop = r.top * H, i, gr, gr2, n, x, X, d, s, a;
    g.save();
    ridgePath(g, f, r, step); g.clip();
    gr = g.createLinearGradient(0, yTop, 0, Math.min(H * 1.05, (r.base + 0.15) * H));
    gr.addColorStop(0, rgba(c.top)); gr.addColorStop(0.5, rgba(c.mid)); gr.addColorStop(1, rgba(c.low));
    g.fillStyle = gr; g.fillRect(0, yTop - 2, W, H - yTop + 4);
    if (c.lightA && Math.abs(lightX) < 100) glowAt(g, f.x(lightX), (r.base - 0.02) * H, 10 * f.k, 0.3 * H, c.light, c.lightA, 'screen');
    if (c.shA) for (i = 0; i < r.bumps.length; i++) {
      dune(g, f, r, r.bumps[i], c, lightX, 0);
      if (r.period) { dune(g, f, r, r.bumps[i], c, lightX, r.period); dune(g, f, r, r.bumps[i], c, lightX, -r.period); }
    }
    if (c.hazeA) {                                 /* the foot of the ridge sinks into haze before the next crest */
      gr = g.createLinearGradient(0, (r.base - 0.035) * H, 0, (r.base + 0.075) * H);
      gr.addColorStop(0, rgba(c.haze, 0)); gr.addColorStop(1, rgba(c.haze, c.hazeA));
      g.fillStyle = gr; g.fillRect(0, (r.base - 0.035) * H, W, H);
    }
    if (tex) texture(g, W, H, tex[0], tex[1]);
    g.restore();
    if (!c.rimA) return;
    /* rim light along the skyline, strongest where the ground falls away toward the light */
    n = 72; gr = g.createLinearGradient(0, 0, W, 0); gr2 = g.createLinearGradient(0, 0, W, 0);
    for (i = 0; i <= n; i++) {
      x = i / n * W; X = f.X(x); d = X <= lightX ? 1 : -1;
      s = (r.y(X + 0.2) - r.y(X - 0.2)) * H / (0.4 * f.k) * d;
      a = c.rimA * clamp01(0.1 + s * 3);
      gr.addColorStop(i / n, rgba(c.rim, a * 0.7)); gr2.addColorStop(i / n, rgba(c.rim, a * 0.22));
    }
    g.beginPath();
    for (x = -2; x <= W + 2 + step; x += step) { if (x > -2) g.lineTo(x, r.y(f.X(x)) * H); else g.moveTo(x, r.y(f.X(x)) * H); }
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = gr2; g.lineWidth = 4.2 * U; g.stroke();          /* a soft bloom of light on the crest, then its bright core */
    g.strokeStyle = gr; g.lineWidth = Math.max(0.7, 0.9 * U); g.stroke();
  }

  /* ------------------------------------------------------------------ points of light
     Stars, glints, glitter and the sparks of the running oryx are collected in these arrays and
     drawn together by flushDots(). Measured in Chrome's software canvas, a small sprite costs
     about 3 microseconds whatever its size, a disc in a path more, but a plain source-over
     square only 0.4. So a point is built from squares. At the size of the maquette's wing it is
     a pixel or two and one square does. Where the wing is painted large it is four: two wide
     faint bars for the glow and two short strong ones for the point, each pair crossing, so the
     light steps down from a hot centre in rings much as a blurred point would.
     dotS is the half-size of a point in pixels. */
  var DOTS = 720, dotX = new Float32Array(DOTS), dotY = new Float32Array(DOTS), dotA = new Float32Array(DOTS), dotS = new Float32Array(DOTS), dotN = 0;
  var BIG = 1.3;                                  /* from this half-size on a point gets its glow */
  function flushDots(ctx, style) {
    var i, a, r, h, x, y;
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = style;
    for (i = 0; i < dotN; i++) {
      a = dotA[i]; if (a < 0.04) continue;
      if (a > 1) a = 1;
      r = dotS[i]; x = dotX[i]; y = dotY[i];
      if (r < BIG) { ctx.globalAlpha = a; ctx.fillRect(x - r, y - r, r * 2, r * 2); continue; }
      h = r * 0.5;
      ctx.globalAlpha = a * 0.11; ctx.fillRect(x - r * 2.2, y - r, r * 4.4, r * 2); ctx.fillRect(x - r, y - r * 2.2, r * 2, r * 4.4);
      ctx.globalAlpha = a * 0.7; ctx.fillRect(x - r, y - h, r * 2, r); ctx.fillRect(x - h, y - r, r, r * 2);
    }
    ctx.globalAlpha = 1; dotN = 0;
  }

  function paintStars(g, f, amount, moon) {
    var rnd = R.rng(4242), i, X, v, b, s, x, y, a, dm, sz;
    for (i = 0; i < 190; i++) {
      X = (rnd() * 2 - 1) * OUTER; v = Math.pow(rnd(), 1.5) * 0.6; b = rnd(); s = rnd();
      x = f.x(X); if (x < -3 || x > f.W + 3) continue;
      y = v * f.H;
      a = amount * (0.2 + 0.8 * b * b) * (1 - 0.7 * v / 0.6);
      if (moon) { dm = Math.sqrt((X - LIGHT_X) * (X - LIGHT_X) * f.k * f.k + (y - moon.v * f.H) * (y - moon.v * f.H)) / f.H; a *= clamp01((dm - 0.2) / 0.55); }
      if (a < 0.03) continue;
      sz = (0.55 + 0.75 * s * s) * f.U;
      g.fillStyle = rgba(b > 0.82 ? [255, 236, 208] : [208, 222, 255], a);
      g.beginPath(); g.arc(x, y, sz * 0.6, 0, TAU); g.fill();
    }
  }
  /* stars that twinkle, drawn live: [x, y, phase, speed, half-size] */
  function twinklers(f, n, seed, vMax) {
    var rnd = R.rng(seed), out = [], i, X, v, ph, x;
    for (i = 0; i < n; i++) {
      X = (rnd() * 2 - 1) * OUTER; v = 0.04 + rnd() * vMax; ph = rnd() * TAU; x = f.x(X);
      if (x < 2 || x > f.W - 2 || Math.abs(X - LIGHT_X) < 2.2) continue;
      out.push(x, v * f.H, ph, 0.6 + (ph % 1) * 1.4, (0.55 + (ph * 7 % 1) * 0.5) * f.U);
    }
    return new Float32Array(out);
  }
  function drawTwinklers(ctx, tw, time, amount) {
    var i, a, n = 0;
    for (i = 0; i < tw.length && n < DOTS; i += 5, n++) {
      a = 0.5 + 0.5 * Math.sin(time * tw[i + 3] + tw[i + 2]);
      dotX[n] = tw[i]; dotY[n] = tw[i + 1]; dotA[n] = amount * (0.1 + 0.9 * a * a); dotS[n] = tw[i + 4];
    }
    dotN = n; flushDots(ctx, 'rgb(226,234,255)');
  }

  /* a full moon with soft maria, painted pixel by pixel once */
  function moonCanvas(r) {
    var n = Math.ceil(r * 2 + 4), c = makeCanvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data, x, y, dx, dy, q, i, m, sh, a;
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      dx = x + 0.5 - n / 2; dy = y + 0.5 - n / 2; q = Math.sqrt(dx * dx + dy * dy) / r;
      a = clamp01((1 - q) * r + 0.5); if (a <= 0) continue;
      m = fbm(dx / r * 1.6 + 5.2, dy / r * 1.6 + 1.3, 77, 4);
      sh = (1 - 0.09 * q * q * q) * (1 - 0.2 * smooth((m - 0.48) / 0.16));
      i = (y * n + x) * 4; d[i] = 246 * sh; d[i + 1] = 248 * sh; d[i + 2] = 255 * sh; d[i + 3] = a * 255;
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  function paintBody(g, f, b) {
    var x = f.x(LIGHT_X), y = b.v * f.H, r = b.r * f.H, gr, m;
    if (x < -r * 2 || x > f.W + r * 2) return;
    if (b.kind === 'moon') { m = moonCanvas(r); g.drawImage(m, x - m.width / 2, y - m.height / 2); return; }
    /* the sun: a white heart that melts into its own glare, with no drawn edge */
    gr = g.createRadialGradient(x, y, 0, x, y, r * 1.5);
    gr.addColorStop(0, rgba(b.core || [255, 252, 232], 1)); gr.addColorStop(0.42, rgba(b.core || [255, 252, 232], 0.97)); gr.addColorStop(0.62, rgba(b.c || [255, 236, 180], 0.7));
    gr.addColorStop(0.8, rgba(b.c || [255, 226, 160], 0.26)); gr.addColorStop(1, rgba(b.c || [255, 214, 140], 0));
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 1.5, 0, TAU); g.fill();
  }

  /* A ghaf: trunk, then the crown. The crown is filled once in the rim colour and again, nudged
     away from the light, in its own colours, which leaves a thin lit edge on the side of the
     light. Inside, the light lies on the top of the crown and the underside sinks into shade;
     fine horizontal flecks give it the feathery leaf of the ghaf without ever reading as dots. */
  function paintGhaf(g, f, X, v, hh, squeeze, flip, c, lightX, seed) {
    var S = shapes(), H = f.H, U = f.U, x = f.x(X), y = v * H, h = hh * H, kx = h * squeeze * (flip ? -1 : 1), ax = Math.abs(kx);
    var d = X <= lightX ? 1 : -1, rnd = R.rng(seed), i, n, px, py, t, lt, r, gr;
    if (x < -1.5 * h || x > f.W + 1.5 * h) return;
    glowAt(g, x - d * h * 0.3, y + 0.012 * H, h * 0.78, Math.max(1.5 * U, h * 0.06), c.shadow, c.shadowA, 'source-over');
    poly(g, S.trunk, x, y, kx, h);
    gr = g.createLinearGradient(x - d * h * 0.16, 0, x + d * h * 0.16, 0);
    gr.addColorStop(0, rgba(c.trunk)); gr.addColorStop(1, rgba(R.mixRGB(c.trunk, c.rim, 0.3)));
    g.fillStyle = gr; g.fill();
    poly(g, S.canopy, x, y, kx, h); g.fillStyle = rgba(c.rim, c.rimA); g.fill();
    g.save();
    g.translate(-d * Math.max(0.6, h * 0.011), Math.max(0.6, h * 0.012));
    poly(g, S.canopy, x, y, kx, h);
    gr = g.createLinearGradient(0, y - h, 0, y - h * 0.38);
    gr.addColorStop(0, rgba(c.top)); gr.addColorStop(0.55, rgba(R.mixRGB(c.top, c.bot, 0.62))); gr.addColorStop(1, rgba(c.bot));
    g.fillStyle = gr; g.fill(); g.clip();
    glowAt(g, x + d * ax * 0.55, y - h * 0.96, ax * 1.25, h * 0.26, c.fleckHi, 0.5, 'screen');            /* light on the crown */
    glowAt(g, x - d * ax * 0.35, y - h * 0.46, ax * 1.5, h * 0.2, c.fleckLo, 0.75, 'source-over');        /* shade under it */
    n = Math.round(260 * clamp(hh / 0.4, 0.2, 1.3));
    for (i = 0; i < n; i++) {
      px = x + (rnd() * 2.7 - 1.3) * ax; t = rnd(); py = y - h * (0.4 + 0.6 * t);
      lt = 0.62 * t + 0.38 * (0.5 + 0.5 * d * (px - x) / (1.3 * ax)) + (rnd() - 0.5) * 0.45;
      r = (0.006 + rnd() * 0.011) * h;
      g.fillStyle = lt > 0.6 ? rgba(c.fleckHi, 0.08 + 0.26 * clamp01((lt - 0.6) * 2.2)) : rgba(c.fleckLo, 0.1 + 0.24 * clamp01((0.6 - lt) * 2));
      g.beginPath(); g.ellipse(px, py, r * 2.6, r, 0, 0, TAU); g.fill();
    }
    g.restore();
  }

  /* desert tufts along a ridge */
  function paintTufts(g, f, r, c, lightX, seed, n, size) {
    var rnd = R.rng(seed), i, X, s, off, ph, x, y, j, a, len, bl, d;
    g.lineCap = 'round';
    for (i = 0; i < n; i++) {
      X = (rnd() * 2 - 1) * OUTER; s = (0.55 + rnd() * 0.9) * size * f.H; off = rnd() * 0.03; ph = rnd() * TAU; bl = 5 + Math.floor(rnd() * 4);
      x = f.x(X); if (x < -s || x > f.W + s) continue;
      y = (r.y(X) + 0.006 + off) * f.H; d = X <= lightX ? 1 : -1;
      g.beginPath();
      for (j = 0; j < bl; j++) {
        a = (j / (bl - 1) - 0.5) * 1.7 + Math.sin(ph + j * 1.9) * 0.16; len = s * (0.55 + 0.45 * Math.abs(Math.sin(ph * 2 + j * 2.3)));
        g.moveTo(x, y); g.quadraticCurveTo(x + Math.sin(a) * len * 0.3, y - Math.cos(a) * len * 0.75, x + Math.sin(a) * len, y - Math.cos(a) * len);
      }
      g.strokeStyle = rgba(c.c, c.a == null ? 0.7 : c.a); g.lineWidth = Math.max(0.5, 0.75 * f.U); g.stroke();
      g.beginPath();
      for (j = 0; j < bl; j++) {
        a = (j / (bl - 1) - 0.5) * 1.7 + Math.sin(ph + j * 1.9) * 0.16; if (Math.sin(a) * d < 0.1) continue;
        len = s * (0.55 + 0.45 * Math.abs(Math.sin(ph * 2 + j * 2.3)));
        g.moveTo(x + Math.sin(a) * len * 0.45, y - Math.cos(a) * len * 0.5); g.lineTo(x + Math.sin(a) * len, y - Math.cos(a) * len);
      }
      g.strokeStyle = rgba(c.rim, c.rimA * 0.8); g.lineWidth = Math.max(0.5, 0.55 * f.U); g.stroke();
    }
  }

  /* the wadi as a band; grow thins it, lift moves it */
  function bedPath(g, f, grow, lift) {
    var H = f.H, step = Math.max(1, 2 * f.U), x, X;
    g.beginPath();
    for (x = -2; x <= f.W + 2 + step; x += step) { X = f.X(x); if (x > -2) g.lineTo(x, (bedY(X) - bedT(X) * grow + lift) * H); else g.moveTo(x, (bedY(X) - bedT(X) * grow + lift) * H); }
    for (x = f.W + 2 + step; x >= -2; x -= step) { X = f.X(x); g.lineTo(x, (bedY(X) + bedT(X) * grow + lift) * H); }
    g.closePath();
  }
  function paintBed(g, f, b, lightX) {
    var H = f.H, U = f.U, rnd, i, X, x, y;
    if (!b) return;
    if (b.water) {
      /* Water is painted as what it mirrors: deep toward the viewer, the bright sky lying on its
         far side, broken by short ripples; no edge is drawn, the wet bank only darkens round it. */
      bedPath(g, f, 1.5, 0.006); g.fillStyle = rgba(b.bank, 0.28); g.fill();
      bedPath(g, f, 1.2, 0.004); g.fillStyle = rgba(b.bank, 0.5); g.fill();
      bedPath(g, f, 1, 0); g.fillStyle = rgba(b.deep); g.fill();
      g.save(); g.clip();
      for (i = 1; i <= 7; i++) { bedPath(g, f, 1 - i * 0.12, -0.0034 * i); g.fillStyle = rgba(R.mixRGB(b.c, b.sky, i / 7), 0.3); g.fill(); }
      rnd = R.rng(909);
      for (i = 0; i < 300; i++) {                                                                 /* ripples: slivers of sky and of depth */
        X = (rnd() * 2 - 1) * OUTER; y = (bedY(X) + (rnd() * 2 - 1) * 0.9 * bedT(X)) * H; x = f.x(X);
        g.fillStyle = rnd() < 0.62 ? rgba(b.sky, 0.1 + 0.34 * rnd()) : rgba(b.deep, 0.16 + 0.3 * rnd());
        g.beginPath(); g.ellipse(x, y, (1.5 + rnd() * 6) * U, Math.max(0.35, (0.3 + rnd() * 0.4) * U), 0, 0, TAU); g.fill();
      }
      glowAt(g, f.x(lightX), bedY(lightX) * H, 5.5 * f.k, 0.09 * H, b.sun, b.sunA, 'screen');     /* the sun, or the tree, lying in it */
      g.restore();
      return;
    }
    bedPath(g, f, 1.15, 0); g.fillStyle = rgba(b.c, b.a * 0.45); g.fill();
    bedPath(g, f, 0.7, 0); g.fillStyle = rgba(b.c, b.a * 0.55); g.fill();
    rnd = R.rng(808);                                                                             /* cracks and pebbles in the dry bed */
    g.strokeStyle = rgba(b.crack, b.crackA); g.lineWidth = Math.max(0.5, 0.6 * U); g.beginPath();
    for (i = 0; i < 70; i++) {
      X = (rnd() * 2 - 1) * OUTER; y = (bedY(X) + (rnd() * 2 - 1) * bedT(X) * 0.75) * H; x = f.x(X);
      g.moveTo(x, y); g.lineTo(x + (2 + rnd() * 5) * U, y + (rnd() - 0.5) * 1.6 * U);
    }
    g.stroke();
  }

  function paintSky(g, f, k) {
    var H = f.H, i, q;
    g.fillStyle = vgrad(g, 0, H * 0.72, k.sky); g.fillRect(0, 0, f.W, H);
    for (i = 0; i < k.glows.length; i++) { q = k.glows[i]; glowAt(g, f.x(q[0]), q[1] * H, q[2] * H, q[3] * H, q[4], q[5], 'screen'); }
  }

  /* the whole land under one light (a "look") */
  function paintLand(g, f, k) {
    var i, t, r;
    paintSky(g, f, k);
    if (k.stars) paintStars(g, f, k.stars, k.body && k.body.kind === 'moon' ? k.body : null);
    if (k.body) paintBody(g, f, k.body);
    for (i = 0; i < 4; i++) {
      paintRidge(g, f, LAND[i], k.ridges[i], k.lightX);
      if (i === 2) { paintBed(g, f, k.bed, k.lightX); paintTufts(g, f, LAND[2], k.tuft, k.lightX, 61, k.tufts, 0.03); }
      if (i === 3) paintTufts(g, f, LAND[3], k.tuft, k.lightX, 67, Math.round(k.tufts * 0.7), 0.05);
      for (t = 0; t < TREES.length; t++) {
        r = TREES[t];
        if (r[1] === i) paintGhaf(g, f, r[0], LAND[i].y(r[0]) + r[2], r[3], r[4], r[5], i === 1 ? k.treeFar : k.tree, k.lightX, r[6]);
      }
    }
    texture(g, f.W, f.H, k.grain, k.mottle);
  }

  /* ------------------------------------------------------------------ looks: the same land under different light */
  var NIGHT = {
    lightX: LIGHT_X, stars: 1, grain: 0.07, mottle: 0.16, tufts: 12,
    sky: [0, [4, 9, 32], 0.42, [11, 25, 70], 0.8, [30, 55, 112], 1, [58, 88, 146]],
    glows: [[LIGHT_X, 0.24, 2.1, 1.5, [104, 136, 220], 0.5], [LIGHT_X, 0.24, 0.42, 0.42, [196, 214, 255], 0.55], [LIGHT_X - 1, 0.67, 3.4, 0.26, [128, 158, 220], 0.36]],
    body: { kind: 'moon', v: 0.24, r: 0.082 },
    ridges: [
      { top: [40, 62, 118], mid: [31, 50, 102], low: [26, 44, 92], rim: [156, 182, 236], rimA: 0.55, haze: [74, 104, 164], hazeA: 0.6 },
      { top: [98, 126, 188], mid: [62, 88, 150], low: [38, 58, 114], rim: [216, 230, 255], rimA: 0.85, sh: [20, 34, 84], shA: 0.5, hi: [204, 220, 252], hiA: 0.34, lean: 0.6, haze: [66, 94, 156], hazeA: 0.42, light: [170, 196, 255], lightA: 0.2 },
      { top: [150, 174, 226], mid: [90, 116, 178], low: [42, 62, 120], rim: [238, 244, 255], rimA: 0.95, sh: [18, 30, 78], shA: 0.62, hi: [226, 236, 255], hiA: 0.46, lean: 0.7, haze: [48, 70, 130], hazeA: 0.3, light: [176, 200, 255], lightA: 0.22 },
      { top: [64, 86, 146], mid: [30, 46, 96], low: [10, 17, 46], rim: [196, 214, 250], rimA: 0.6, sh: [8, 13, 40], shA: 0.6, hi: [140, 164, 220], hiA: 0.22, lean: -0.4 }
    ],
    bed: { c: [186, 206, 244], a: 0.3, crack: [20, 32, 78], crackA: 0.35 },
    tree: { top: [44, 72, 104], bot: [9, 16, 38], trunk: [10, 14, 32], rim: [196, 218, 252], rimA: 0.85, fleckHi: [128, 160, 208], fleckLo: [5, 9, 24], shadow: [8, 14, 40], shadowA: 0.6 },
    treeFar: { top: [40, 62, 108], bot: [20, 34, 76], trunk: [20, 32, 72], rim: [170, 194, 240], rimA: 0.6, fleckHi: [96, 124, 180], fleckLo: [14, 24, 58], shadow: [16, 26, 66], shadowA: 0.4 },
    tuft: { c: [12, 20, 48], rim: [158, 184, 236], rimA: 0.7 },
    oryx: { lit: [238, 243, 255], mid: [176, 195, 236], shade: [92, 114, 172], leg: [34, 44, 84], rim: [252, 253, 255], horn: [18, 24, 50], hornRim: [176, 196, 240], halo: [170, 196, 255], haloA: 0.2, shadow: [8, 14, 40], shadowA: 0.55 }
  };
  var DRY = {
    lightX: LIGHT_X, stars: 0.35, grain: 0.07, mottle: 0.16, tufts: 14,
    sky: [0, [11, 11, 20], 0.5, [30, 27, 40], 0.85, [72, 56, 60], 1, [108, 82, 70]],
    glows: [[LIGHT_X, 0.66, 2.4, 0.7, [156, 104, 72], 0.4]],
    body: null,
    ridges: [
      { top: [72, 62, 68], mid: [60, 52, 60], low: [52, 46, 54], rim: [176, 146, 124], rimA: 0.4, haze: [100, 84, 82], hazeA: 0.55 },
      { top: [128, 106, 86], mid: [90, 74, 64], low: [60, 50, 48], rim: [216, 186, 152], rimA: 0.6, sh: [36, 28, 32], shA: 0.5, hi: [174, 150, 120], hiA: 0.3, lean: 0.6, haze: [94, 78, 72], hazeA: 0.38, light: [220, 170, 130], lightA: 0.12 },
      { top: [152, 126, 98], mid: [100, 82, 66], low: [52, 42, 38], rim: [232, 202, 162], rimA: 0.7, sh: [30, 22, 24], shA: 0.6, hi: [194, 164, 128], hiA: 0.36, lean: 0.7, haze: [72, 58, 52], hazeA: 0.26, light: [220, 170, 130], lightA: 0.14 },
      { top: [86, 70, 56], mid: [46, 36, 30], low: [16, 12, 11], rim: [184, 154, 120], rimA: 0.45, sh: [10, 8, 9], shA: 0.6, hi: [124, 102, 80], hiA: 0.2, lean: -0.4 }
    ],
    bed: { c: [196, 172, 140], a: 0.42, crack: [44, 32, 28], crackA: 0.5 },
    tree: { top: [60, 52, 46], bot: [18, 14, 14], trunk: [16, 12, 11], rim: [184, 154, 124], rimA: 0.5, fleckHi: [100, 88, 74], fleckLo: [10, 8, 9], shadow: [14, 10, 12], shadowA: 0.55 },
    treeFar: { top: [70, 60, 58], bot: [44, 36, 40], trunk: [40, 32, 36], rim: [160, 134, 114], rimA: 0.4, fleckHi: [100, 86, 76], fleckLo: [30, 24, 28], shadow: [30, 24, 28], shadowA: 0.35 },
    tuft: { c: [24, 18, 15], rim: [156, 128, 100], rimA: 0.5 }
  };
  var LUSH = {
    lightX: LIGHT_X, stars: 0, grain: 0.07, mottle: 0.2, tufts: 22,
    sky: [0, [16, 40, 88], 0.34, [46, 96, 146], 0.62, [140, 178, 190], 0.84, [246, 214, 160], 1, [255, 232, 180]],
    glows: [[LIGHT_X, 0.6, 2.2, 1.1, [255, 226, 176], 0.5], [LIGHT_X, 0.59, 0.5, 0.42, [255, 240, 204], 0.8], [LIGHT_X - 4, 0.67, 6, 0.2, [255, 222, 160], 0.42]],
    body: { kind: 'sun', v: 0.588, r: 0.07 },
    ridges: [
      { top: [96, 128, 100], mid: [70, 106, 90], low: [56, 96, 86], rim: [255, 228, 154], rimA: 0.9, haze: [176, 200, 152], hazeA: 0.55 },
      { top: [152, 188, 104], mid: [78, 134, 84], low: [40, 98, 72], rim: [255, 238, 172], rimA: 0.92, sh: [20, 70, 56], shA: 0.5, hi: [232, 228, 140], hiA: 0.42, lean: 0.6, haze: [112, 162, 120], hazeA: 0.36, light: [255, 226, 150], lightA: 0.3 },
      { top: [178, 208, 110], mid: [84, 148, 82], low: [28, 92, 62], rim: [255, 242, 184], rimA: 0.96, sh: [14, 60, 48], shA: 0.62, hi: [242, 234, 150], hiA: 0.46, lean: 0.7, haze: [58, 120, 90], hazeA: 0.24, light: [255, 228, 156], lightA: 0.3 },
      { top: [72, 130, 70], mid: [30, 86, 52], low: [8, 38, 28], rim: [222, 238, 150], rimA: 0.7, sh: [5, 28, 22], shA: 0.6, hi: [152, 202, 110], hiA: 0.3, lean: -0.4 }
    ],
    bed: { water: true, c: [70, 168, 176], deep: [12, 70, 92], sky: [236, 246, 226], bank: [8, 44, 36], sun: [255, 240, 196], sunA: 0.95 },
    tree: { top: [126, 186, 92], bot: [18, 70, 44], trunk: [38, 28, 16], rim: [255, 238, 164], rimA: 0.9, fleckHi: [224, 238, 142], fleckLo: [10, 46, 32], shadow: [6, 40, 30], shadowA: 0.55 },
    treeFar: { top: [112, 160, 96], bot: [48, 104, 76], trunk: [44, 80, 60], rim: [255, 232, 160], rimA: 0.7, fleckHi: [200, 222, 140], fleckLo: [36, 84, 62], shadow: [30, 84, 62], shadowA: 0.4 },
    tuft: { c: [20, 78, 42], rim: [214, 238, 142], rimA: 0.8 },
    oryx: { lit: [255, 248, 230], mid: [232, 214, 186], shade: [150, 134, 114], leg: [66, 50, 38], rim: [255, 240, 184], horn: [48, 36, 24], hornRim: [255, 218, 154], halo: [255, 238, 194], haloA: 0.2, shadow: [6, 40, 30], shadowA: 0.5 }
  };
  var GOLD = {                                    /* the finale: the tree in the gap is the light */
    lightX: 0, stars: 0, grain: 0.07, mottle: 0.16, tufts: 12,
    sky: [0, [40, 22, 5], 0.4, [118, 76, 20], 0.78, [222, 164, 70], 1, [255, 224, 146]],
    glows: [[0, 0.68, 4.6, 1.4, [255, 226, 150], 0.55], [0, 0.7, 6.5, 0.26, [255, 240, 196], 0.5]],
    body: null,
    ridges: [
      { top: [182, 128, 50], mid: [156, 104, 38], low: [134, 88, 30], rim: [255, 238, 186], rimA: 0.75, haze: [240, 190, 100], hazeA: 0.55 },
      { top: [238, 186, 94], mid: [178, 124, 48], low: [122, 80, 26], rim: [255, 246, 210], rimA: 0.92, sh: [96, 58, 16], shA: 0.5, hi: [255, 228, 152], hiA: 0.42, lean: 0.6, haze: [216, 162, 74], hazeA: 0.36, light: [255, 236, 180], lightA: 0.3 },
      { top: [250, 208, 120], mid: [184, 130, 50], low: [96, 60, 18], rim: [255, 250, 224], rimA: 0.96, sh: [76, 44, 11], shA: 0.62, hi: [255, 238, 172], hiA: 0.46, lean: 0.7, haze: [172, 118, 44], hazeA: 0.24, light: [255, 238, 186], lightA: 0.32 },
      { top: [152, 102, 36], mid: [84, 52, 14], low: [28, 17, 4], rim: [255, 228, 162], rimA: 0.7, sh: [22, 13, 3], shA: 0.6, hi: [204, 152, 70], hiA: 0.3, lean: -0.4 }
    ],
    bed: { water: true, c: [255, 222, 140], deep: [150, 96, 26], sky: [255, 248, 214], bank: [60, 36, 8], sun: [255, 250, 226], sunA: 0.9 },
    tree: { top: [230, 180, 86], bot: [72, 44, 10], trunk: [44, 26, 6], rim: [255, 246, 212], rimA: 0.92, fleckHi: [255, 234, 164], fleckLo: [52, 30, 6], shadow: [50, 28, 5], shadowA: 0.55 },
    treeFar: { top: [214, 160, 74], bot: [140, 92, 30], trunk: [120, 78, 24], rim: [255, 240, 196], rimA: 0.7, fleckHi: [255, 226, 150], fleckLo: [110, 70, 20], shadow: [110, 70, 20], shadowA: 0.4 },
    tuft: { c: [46, 27, 6], rim: [255, 228, 152], rimA: 0.8 }
  };
  var DEEP = {                                    /* sky: the land steps back to a silhouette under deep blue */
    lightX: 0, stars: 0.55, grain: 0.06, mottle: 0.12, tufts: 8,
    sky: [0, [2, 4, 16], 0.5, [6, 13, 42], 1, [15, 30, 82]],
    glows: [[0, 0.7, 5.5, 0.7, [36, 66, 150], 0.4]],
    body: null,
    ridges: [
      { top: [13, 24, 62], mid: [11, 20, 52], low: [9, 16, 44], rim: [84, 116, 190], rimA: 0.4, haze: [22, 40, 96], hazeA: 0.45 },
      { top: [15, 26, 66], mid: [11, 19, 50], low: [8, 14, 38], rim: [96, 128, 204], rimA: 0.5, sh: [4, 7, 22], shA: 0.4, hi: [40, 62, 126], hiA: 0.25, lean: 0.6, haze: [16, 30, 76], hazeA: 0.3, light: [60, 90, 170], lightA: 0.14 },
      { top: [14, 24, 60], mid: [9, 16, 42], low: [5, 9, 26], rim: [110, 140, 214], rimA: 0.55, sh: [3, 5, 16], shA: 0.5, hi: [44, 66, 130], hiA: 0.25, lean: 0.7, haze: [10, 20, 54], hazeA: 0.2, light: [60, 90, 170], lightA: 0.14 },
      { top: [7, 12, 32], mid: [4, 7, 20], low: [2, 3, 10], rim: [80, 108, 176], rimA: 0.4, sh: [1, 2, 8], shA: 0.5, hi: [24, 38, 84], hiA: 0.2, lean: -0.4 }
    ],
    bed: { c: [70, 100, 176], a: 0.2, crack: [4, 8, 24], crackA: 0.3 },
    tree: { top: [10, 18, 46], bot: [3, 5, 16], trunk: [3, 5, 14], rim: [104, 134, 208], rimA: 0.5, fleckHi: [30, 48, 100], fleckLo: [2, 3, 10], shadow: [2, 4, 12], shadowA: 0.5 },
    treeFar: { top: [12, 22, 56], bot: [8, 15, 40], trunk: [8, 14, 38], rim: [84, 112, 184], rimA: 0.35, fleckHi: [24, 40, 90], fleckLo: [6, 10, 30], shadow: [6, 10, 30], shadowA: 0.3 },
    tuft: { c: [3, 5, 14], rim: [84, 112, 184], rimA: 0.45 }
  };

  /* ------------------------------------------------------------------ the oryx
     Standing: the traced silhouette painted as a lit white animal, cached as a sprite.
     Running (run > 0): it turns into a figure of light points in a leaping pose, bounds toward
     the tree and comes apart from the tail forward into sparks that rise: the bridge to the drones. */
  function oryxSprite(e, hB, flip, c, d, U) {
    var S = shapes(), padX = Math.ceil(hB * 0.42), padB = Math.ceil(hB * 0.16), w = Math.ceil(hB * 1.08) + 2 * padX, h = Math.ceil(hB * 1.6) + padB + 4;
    var cv = e.canvas(w, h), g = cv.getContext('2d'), ox = Math.round(w / 2), oy = h - padB, kx = hB * (flip ? -1 : 1), gr, i, j, hp, t, wd, p0, p1, nx, ny, l, left, right;
    glowAt(g, ox, oy - hB * 0.56, hB * 0.86, hB * 0.66, c.halo, c.haloA, 'source-over');
    glowAt(g, ox - d * hB * 0.2, oy + hB * 0.015, hB * 0.66, Math.max(1.2 * U, hB * 0.055), c.shadow, c.shadowA, 'source-over');
    for (i = 0; i < S.horns.length; i++) {         /* horns: thin tapered blades behind the head */
      hp = S.horns[i]; left = []; right = [];
      for (j = 0; j < hp.length; j++) {
        p0 = hp[Math.max(0, j - 1)]; p1 = hp[Math.min(hp.length - 1, j + 1)];
        nx = -(p1[1] - p0[1]); ny = p1[0] - p0[0]; l = Math.sqrt(nx * nx + ny * ny) || 1; nx /= l; ny /= l;
        t = j / (hp.length - 1); wd = lerp(0.024, 0.006, t);
        left.push([hp[j][0] + nx * wd, hp[j][1] + ny * wd]); right.push([hp[j][0] - nx * wd, hp[j][1] - ny * wd]);
      }
      poly(g, left.concat(right.reverse()), ox, oy, kx, hB); g.fillStyle = rgba(c.horn); g.fill();
      g.beginPath();
      for (j = 0; j < hp.length; j++) { if (j) g.lineTo(ox + hp[j][0] * kx + d * 0.5 * U, oy - hp[j][1] * hB); else g.moveTo(ox + hp[j][0] * kx + d * 0.5 * U, oy - hp[j][1] * hB); }
      g.strokeStyle = rgba(c.hornRim, 0.7); g.lineWidth = Math.max(0.5, 0.55 * U); g.stroke();
    }
    poly(g, S.oryx, ox, oy, kx, hB); g.fillStyle = rgba(c.rim); g.fill();
    g.save(); g.clip();
    g.translate(-d * Math.max(0.7, hB * 0.02), Math.max(0.6, hB * 0.018));
    poly(g, S.oryx, ox, oy, kx, hB);
    gr = g.createLinearGradient(0, oy - hB, 0, oy);
    gr.addColorStop(0, rgba(c.lit)); gr.addColorStop(0.3, rgba(c.lit)); gr.addColorStop(0.5, rgba(c.mid)); gr.addColorStop(0.66, rgba(c.shade)); gr.addColorStop(0.8, rgba(c.leg)); gr.addColorStop(1, rgba(c.leg));
    g.fillStyle = gr; g.fill();
    g.restore();
    g.save(); poly(g, S.oryx, ox, oy, kx, hB); g.clip();
    glowAt(g, ox + d * hB * 0.5, oy - hB * 0.75, hB * 0.7, hB * 0.5, c.lit, 0.4, 'screen');                    /* the light falls across the shoulder */
    glowAt(g, ox + kx * 0.47, oy - hB * 0.9, hB * 0.07, hB * 0.06, c.horn, 0.7, 'source-over');                /* the dark of the face */
    g.restore();
    return { c: cv, ox: ox, oy: oy };
  }

  /* the figure of light: point offsets from the middle of the body, y down, in pixels */
  function leapDots(hB, flip, seed, target) {
    var S = shapes(), src = S.leap, pts = [], rnd = R.rng(seed), i, n, k, sc, o, a, b, t, per = 0, acc, need, j;
    if (src) {
      k = Math.max(1, Math.round(src.length / target)); sc = hB * 0.8;
      for (i = 0; i < src.length; i += k) pts.push([src[i][0] * sc, -src[i][1] * sc, (src[i][0] + 1) / 2]);
    } else {                                       /* no leaping figure: walk the standing outline instead */
      o = S.oryx;
      for (i = 0; i < o.length; i++) { a = o[i]; b = o[(i + 1) % o.length]; per += Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1])); }
      need = per / target; acc = 0;
      for (i = 0; i < o.length; i++) {
        a = o[i]; b = o[(i + 1) % o.length]; t = Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]));
        for (j = acc; j < t; j += need) pts.push([lerp(a[0], b[0], j / t) * hB, -(lerp(a[1], b[1], j / t) - 0.5) * hB, lerp(a[0], b[0], j / t) + 0.5]);
        acc = j - t;
      }
    }
    n = pts.length;
    var D = { n: n, x: new Float32Array(n), y: new Float32Array(n), rel: new Float32Array(n), ph: new Float32Array(n), rise: new Float32Array(n), dr: new Float32Array(n), sz: new Float32Array(n),
      rx: new Float32Array(n), ry: new Float32Array(n) };
    for (i = 0; i < n; i++) {
      D.x[i] = pts[i][0] * (flip ? -1 : 1); D.y[i] = pts[i][1];
      D.rel[i] = clamp01(0.82 * pts[i][2] + 0.18 * rnd());     /* the tail lets go first, the head last */
      D.ph[i] = rnd() * TAU; D.rise[i] = 0.55 + rnd() * 0.9; D.dr[i] = 0.1 + rnd() * 0.5;
      D.sz[i] = Math.max(1.1, hB * (0.032 + 0.02 * rnd()));
    }
    return D;
  }
  var RUN = { t0: 0.07, t1: 0.76, rel0: 0.42, rel1: 0.76, life: 0.24, leaps: 3 };
  var bx = 0, by = 0, bt = 0;                     /* pose of the running figure, written by bodyAt() */
  function bodyAt(f, a, q) {
    var s = clamp01((q - RUN.t0) / (RUN.t1 - RUN.t0)), tr = Math.pow(s, 1.5), X = lerp(a.X, (f.L ? -1 : 1) * (INNER + 0.06 * SPAN), tr);
    var ph = tr * RUN.leaps, fr = ph - Math.floor(ph), on = Math.min(1, s * 7);
    bx = f.x(X);
    by = (LAND[2].y(X) + a.dv) * f.H - a.hB * 0.5 - Math.sin(Math.PI * fr) * (0.045 + 0.05 * tr) * f.H * on;
    bt = -Math.cos(Math.PI * fr) * 0.3 * on * f.dir;          /* nose up while rising, down while falling */
  }
  function buildActors(e, f, c, lightX) {
    e.softGold = sprite('soft', pal.goldHi);
    e.actors = ACTORS[f.side].map(function (a, i) {
      var hB = a[2] * f.H, o = { X: a[0], dv: a[1], hB: hB, delay: a[3] }, D, j, co, si;
      o.spr = oryxSprite(e, hB, !f.L, c, a[0] <= lightX ? 1 : -1, f.U);
      D = o.dots = leapDots(hB, !f.L, 900 + i * 7 + (f.L ? 0 : 50), hB > 60 ? 230 : 160);
      for (j = 0; j < D.n; j++) {                  /* where each point is when it lets go */
        bodyAt(f, o, RUN.rel0 + (RUN.rel1 - RUN.rel0) * D.rel[j]); co = Math.cos(bt); si = Math.sin(bt);
        D.rx[j] = bx + D.x[j] * co - D.y[j] * si; D.ry[j] = by + D.x[j] * si + D.y[j] * co;
      }
      return o;
    });
  }
  /* vis: how present the animals are (renewal brings them in); run: 0 standing .. 1 gone */
  function drawActors(ctx, e, time, vis, run) {
    var f = e.f, H = f.H, n = 0, i, a, q, x, y, solid, appear, D, j, rel, age, al, co, si, r;
    if (vis <= 0.004) return;
    for (i = 0; i < e.actors.length; i++) {
      a = e.actors[i];
      q = run <= 0 ? 0 : clamp01((run - a.delay) / (1 - a.delay));
      solid = vis * (1 - ramp(q, 0.05, 0.19));
      if (solid > 0.004) {
        x = Math.round(f.x(a.X)); y = Math.round((LAND[2].y(a.X) + a.dv) * H);
        ctx.globalAlpha = solid; ctx.drawImage(a.spr.c, x - a.spr.ox, y - a.spr.oy);
      }
      if (q <= 0 || q >= 1) continue;
      appear = ramp(q, 0, 0.13) * vis; D = a.dots;
      bodyAt(f, a, q); co = Math.cos(bt); si = Math.sin(bt);
      al = 0.36 * appear * (1 - ramp(q, RUN.rel0, RUN.rel1));
      if (al > 0.01) {                             /* the figure carries one soft bloom with it */
        r = a.hB; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al;
        ctx.drawImage(e.softGold, bx - r, by - r * 0.7, r * 2, r * 1.4);
        ctx.globalCompositeOperation = 'source-over';
      }
      for (j = 0; j < D.n && n < DOTS; j++) {
        rel = RUN.rel0 + (RUN.rel1 - RUN.rel0) * D.rel[j];
        if (q <= rel) {                            /* still part of the figure */
          dotX[n] = bx + D.x[j] * co - D.y[j] * si; dotY[n] = by + D.x[j] * si + D.y[j] * co;
          dotA[n] = appear * (0.72 + 0.28 * Math.sin(time * 6 + D.ph[j])); dotS[n] = D.sz[j] * 0.52;
        } else {                                   /* let go: it drifts on toward the tree and rises */
          age = (q - rel) / RUN.life; if (age >= 1) continue;
          dotX[n] = D.rx[j] + f.dir * age * D.dr[j] * 0.3 * H + Math.sin(age * 6 + D.ph[j]) * 0.012 * H;
          dotY[n] = D.ry[j] - (0.1 * age + 0.34 * age * age) * D.rise[j] * H;
          dotA[n] = vis * (1 - age) * (1 - age) * (0.65 + 0.35 * Math.sin(time * 10 + D.ph[j] * 3)); dotS[n] = D.sz[j] * 0.52 * (1 - 0.3 * age);
        }
        n++;
      }
    }
    ctx.globalAlpha = 1;
    if (n) { dotN = n; flushDots(ctx, 'rgb(255,240,204)'); }
  }

  /* ================================================================== scenes
     Each draw(ctx, W, H, side, time, tm, progress, run) paints 0..W by 0..H. tm is the clock for
     things that travel (0 when motion is reduced); time is the clock for light that breathes. */

  /* ---- neutral: a plain deep wash, quite still; the land is only a breath of tone ---- */
  function drawNeutral(ctx, W, H, side) {
    var e = entry('neutral', side, W, H, function (e, f) {
      var g = (e.base = e.canvas(W, H)).getContext('2d'), i, step = Math.max(1, 1.5 * f.U), x;
      g.fillStyle = vgrad(g, 0, H, [0, [9, 12, 24], 0.55, [20, 26, 46], 0.82, [26, 32, 54], 1, [12, 15, 28]]); g.fillRect(0, 0, W, H);
      glowAt(g, f.x(0), 0.8 * H, 20 * f.k, 0.7 * H, [78, 92, 140], 0.3, 'screen');          /* a little more light toward the tree */
      for (i = 0; i < 4; i++) {
        ridgePath(g, f, LAND[i], step); g.fillStyle = rgba([150, 168, 220], 0.035); g.fill();
        g.beginPath();
        for (x = -2; x <= W + 2 + step; x += step) { if (x > -2) g.lineTo(x, LAND[i].y(f.X(x)) * H); else g.moveTo(x, LAND[i].y(f.X(x)) * H); }
        g.strokeStyle = rgba([190, 204, 240], 0.07); g.lineWidth = Math.max(0.6, 0.8 * f.U); g.stroke();
      }
      texture(g, W, H, 0.06, 0.14);
    });
    ctx.drawImage(e.base, 0, 0);
  }

  /* ---- reception: dunes in low amber, drifting very slowly past ----
     The sky and the far range stand still; three dune layers are wide tiles that repeat every
     PERIOD metres and slide at different speeds, so both wings look into the same moving desert. */
  var PERIOD = 36;
  var DRIFT = [
    { r: new Ridge(0.76, [0.008, TAU * 2 / PERIOD, 1.2], [[3, 0.06, 4.6, 2.6], [10.5, 0.04, 3, 2.4], [17, 0.066, 5, 3], [24.5, 0.046, 3.4, 2.4], [31, 0.058, 4.4, 2.8]], PERIOD), speed: 0.07,
      c: { top: [156, 96, 46], mid: [108, 62, 29], low: [66, 37, 18], rim: [255, 216, 152], rimA: 0.9, sh: [38, 19, 9], shA: 0.6, hi: [232, 156, 84], hiA: 0.36, lean: -0.5, haze: [124, 68, 31], hazeA: 0.4 } },
    { r: new Ridge(0.865, [0.007, TAU * 3 / PERIOD, 4.0], [[5.5, 0.07, 5, 3], [14, 0.045, 3.4, 2.6], [21.5, 0.075, 5.4, 3.2], [29.5, 0.05, 4, 2.6]], PERIOD), speed: 0.14,
      c: { top: [132, 78, 35], mid: [82, 45, 20], low: [40, 22, 10], rim: [255, 222, 162], rimA: 0.92, sh: [24, 11, 5], shA: 0.62, hi: [216, 142, 72], hiA: 0.32, lean: -0.5, haze: [72, 39, 17], hazeA: 0.3 } },
    { r: new Ridge(1.01, [0.006, TAU * 2 / PERIOD, 2.4], [[2, 0.1, 5, 3.6], [12, 0.05, 4.4, 3], [20.5, 0.095, 5.6, 3.4], [30, 0.06, 4.6, 3]], PERIOD), speed: 0.25,
      c: { top: [74, 42, 19], mid: [38, 20, 9], low: [11, 6, 3], rim: [255, 204, 134], rimA: 0.75, sh: [7, 3, 1], shA: 0.6, hi: [156, 94, 42], hiA: 0.26, lean: -0.6 } }
  ];
  function drawReception(ctx, W, H, side, time, tm) {
    var e = entry('reception', '*', W, H, function (e, f) {      /* one entry for both sides: the tiles are shared */
      var k = W / SPAN, tw = Math.round(PERIOD * k), tf, c, g, top, rnd = R.rng(77), i, j, X;
      e.k = k; e.tw = tw; e.tiles = []; e.base = {}; e.glints = [];
      for (i = 0; i < DRIFT.length; i++) {
        top = Math.floor((DRIFT[i].r.top - 0.03) * H);
        c = e.canvas(tw + W + 2, H - top); g = c.getContext('2d');
        tf = { W: tw, H: H, U: H / 160, k: k, x: function (X) { return X * k; }, X: function (x) { return x / k; } };
        g.save(); g.translate(0, -top);
        paintRidge(g, tf, DRIFT[i].r, DRIFT[i].c, 1e6, [0.07, 0.2]);      /* the afterglow is far to the right for every dune */
        g.restore();
        g.clearRect(tw, 0, W + 2, c.height);
        g.drawImage(c, 0, 0, W + 2, c.height, tw, 0, W + 2, c.height);       /* repeat the start after the end: any window is one blit */
        e.tiles.push({ c: c, top: top, h: H - top });
        for (j = 0; j < (i ? 22 : 0); j++) {       /* glints of sand on the two nearer layers: [layer, X, height above the ridge, phase] */
          X = rnd() * PERIOD;
          e.glints.push(i, X, 0.012 + rnd() * 0.05, rnd() * TAU);
        }
      }
    });
    if (!e.base[side]) {                           /* the still part differs per side */
      e.base[side] = (function () {
        var f = new Frame(side, W, H), c = e.canvas(W, H), g = c.getContext('2d');
        g.fillStyle = vgrad(g, 0, H * 0.72, [0, [9, 6, 7], 0.4, [26, 15, 11], 0.78, [84, 44, 19], 1, [142, 78, 31]]); g.fillRect(0, 0, W, H);
        glowAt(g, f.x(17.5), 0.69 * H, 13 * f.k, 0.5 * H, [255, 168, 78], 0.5, 'screen');
        glowAt(g, f.x(16.5), 0.68 * H, 7 * f.k, 0.13 * H, [255, 208, 130], 0.6, 'screen');
        paintStars(g, f, 0.3, null);
        paintRidge(g, f, LAND[0], { top: [78, 44, 26], mid: [64, 35, 21], low: [54, 29, 17], rim: [255, 196, 116], rimA: 0.6, haze: [158, 88, 40], hazeA: 0.5 }, 1e6);
        texture(g, W, H, 0.07, 0.16);
        return c;
      })();
    }
    var f = e.f, k = e.k, x0 = (side === 'R' ? INNER : -OUTER) + OUTER, i, t, off, gl = e.glints, L, X, x, a, n = 0;
    ctx.drawImage(e.base[side], 0, 0);
    for (i = 0; i < e.tiles.length; i++) {
      t = e.tiles[i];
      off = frac((x0 + DRIFT[i].speed * tm) / PERIOD) * PERIOD * k;       /* where this wing's window starts on the tile */
      ctx.drawImage(t.c, off, 0, W, t.h, 0, t.top, W, t.h);               /* a fraction of a pixel at a time: the crests are sharp and whole steps would show */
    }
    for (i = 0; i < gl.length && n < DOTS; i += 4) {     /* grains of sand catching the light for a moment */
      L = gl[i]; X = gl[i + 1];
      x = frac((X - x0 - DRIFT[L].speed * tm) / PERIOD) * PERIOD * k; if (x > W + 6) continue;
      a = 0.5 + 0.5 * Math.sin(time * (0.7 + (gl[i + 3] % 1)) + gl[i + 3]); a = a * a * a * 0.85; if (a < 0.04) continue;
      dotX[n] = x; dotY[n] = (DRIFT[L].r.y(X) + gl[i + 2]) * H; dotA[n] = a; dotS[n] = (0.45 + 0.12 * L) * f.U; n++;        /* kept tiny at any size: grains, not lamps */
    }
    dotN = n; flushDots(ctx, 'rgb(255,226,170)');
  }

  /* ---- film: abstract soft moving light, standing in for the film that plays on the wings ----
     Two wide sheets of light, one cool and one warm, are painted once and repeat every PERIOD
     metres: broad pools of colour, long veils, and out-of-focus discs like lights seen through a
     lens. Nothing in them has an edge. A frame lays both over a dark ground and slides them
     against each other, so the light folds and unfolds without anything being drawn anew; a few
     motes float in front. Both wings look into the same sheets, so the light passes behind the
     tree from one wing to the other.
     pool: [colour, X in the period, height, half-width in metres, half-height, strength]
     veil: [colour, height, swing, waves per period (whole), phase, thickness, strength] */
  var FILM = [
    { speed: 0.42, bob: 0.05, wb: 0.11, ph: 0.4, seed: 4101, nd: 17, discs: [pal.turq, pal.moon, [120, 168, 255]],
      pools: [[[30, 132, 156], 8, 0.62, 8, 0.55, 0.62], [[58, 88, 206], 25, 0.3, 9.5, 0.5, 0.66], [[40, 110, 190], 33, 0.82, 6, 0.4, 0.4]],
      veils: [[pal.turq, 0.46, 0.17, 1, 0.4, 0.15, 0.5], [[168, 196, 255], 0.25, 0.1, 2, 4.4, 0.09, 0.36]] },
    { speed: -0.3, bob: 0.06, wb: 0.08, ph: 2.6, seed: 4202, nd: 14, add: true, discs: [pal.gold, pal.goldHi, pal.amber],
      pools: [[pal.amber, 4, 0.76, 8.5, 0.42, 0.5], [pal.goldHi, 21, 0.5, 6, 0.32, 0.3]],
      veils: [[pal.gold, 0.66, 0.13, 1, 2.6, 0.11, 0.42]] }
  ];
  /* The pools and veils of one sheet, worked out pixel by pixel at a quarter of the size.
     (Stacking many faint canvas gradients instead leaves a visible lattice: each one is rounded
     to whole colour steps with the same ordered pattern, and the patterns add up.) */
  function filmLight(L, sw, sh) {
    var cv = makeCanvas(sw, sh), g = cv.getContext('2d'), im = g.createImageData(sw, sh), d = im.data, rnd = R.rng(L.seed + 3);
    var nv = L.veils.length, vy = new Float32Array(sw * nv), vt = new Float32Array(sw * nv), vs = new Float32Array(sw * nv);
    var x, y, i = 0, j, q, t, w, X, v, dx, dv, r, gg, bb, cov;
    for (x = 0; x < sw; x++) for (j = 0; j < nv; j++) {      /* a veil follows a slow wave, swelling and thinning as it goes */
      q = L.veils[j]; t = TAU * (x + 0.5) / sw; w = 0.55 + 0.45 * Math.sin(t * 2 + q[4] * 1.7);
      vy[x * nv + j] = q[1] + q[2] * Math.sin(t * q[3] + q[4]) + 0.03 * Math.sin(t * 3 + q[4] * 2.3);
      vt[x * nv + j] = q[5] * (0.6 + 0.4 * w) * 0.5; vs[x * nv + j] = q[6] * (0.25 + 0.75 * w * w);
    }
    for (y = 0; y < sh; y++) {
      v = (y + 0.5) / sh * 1.2 - 0.1;              /* the sheet is a fifth taller than the wing, so it can bob */
      for (x = 0; x < sw; x++, i += 4) {
        X = (x + 0.5) / sw * PERIOD; r = gg = bb = cov = 0;
        for (j = 0; j < L.pools.length; j++) {
          q = L.pools[j]; dx = X - q[1]; dx -= PERIOD * Math.round(dx / PERIOD); dx /= q[3]; dv = (v - q[2]) / q[4]; t = dx * dx + dv * dv;
          if (t < 1.5) { w = q[5] * Math.exp(-5.5 * t); r += q[0][0] * w; gg += q[0][1] * w; bb += q[0][2] * w; cov += w; }
        }
        for (j = 0; j < nv; j++) {
          dv = (v - vy[x * nv + j]) / vt[x * nv + j]; t = dv * dv;
          if (t < 8) { q = L.veils[j]; w = vs[x * nv + j] * Math.exp(-t); r += q[0][0] * w; gg += q[0][1] * w; bb += q[0][2] * w; cov += w; }
        }
        if (cov < 0.003) continue;
        d[i] = r / cov; d[i + 1] = gg / cov; d[i + 2] = bb / cov;
        d[i + 3] = Math.min(255, 255 * (1 - Math.exp(-1.6 * cov)) + rnd());      /* light saturates softly; the noise hides the last banding */
      }
    }
    g.putImageData(im, 0, 0);
    return cv;
  }
  function drawFilm(ctx, W, H, side, time, tm) {
    var e = entry('film', '*', W, H, function (e) {      /* one entry for both sides: the sheets are shared */
      var k = W / SPAN, U = H / 160, tw = Math.round(PERIOD * k), th = Math.round(H * 1.2), i, j, n, L, q, c, g, X, x, y, r, a, t, rnd, gr;
      e.tw = tw; e.th = th; e.sheets = []; e.side = {};
      for (i = 0; i < FILM.length; i++) {
        L = FILM[i]; rnd = R.rng(L.seed);
        c = e.canvas(tw + W + 2, th); g = c.getContext('2d');
        g.save(); g.beginPath(); g.rect(0, 0, tw, th); g.clip();
        g.drawImage(filmLight(L, Math.max(16, Math.round(tw / 4)), Math.max(8, Math.round(th / 4))), 0, 0, tw, th);      /* blown up: smooth by itself */
        g.globalCompositeOperation = 'lighter';
        for (j = 0; j < L.nd; j++) {               /* discs of light out of focus: flat, a little brighter at the rim, soft at the edge */
          X = rnd() * PERIOD; y = (0.18 + rnd() * 0.84) / 1.2 * th; t = rnd(); r = (5 + 24 * t * t) * U; a = (0.07 + 0.14 * rnd()) * (1 - 0.45 * t); q = L.discs[j % L.discs.length];
          for (n = -1; n <= 1; n++) {              /* a period apart as well, so the tile wraps */
            x = (X + n * PERIOD) * k; if (x < -r || x > tw + r) continue;
            gr = g.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, rgba(q, a * 0.72)); gr.addColorStop(0.66, rgba(q, a * 0.8)); gr.addColorStop(0.86, rgba(q, a)); gr.addColorStop(1, rgba(q, 0));
            g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
          }
        }
        g.restore();
        g.drawImage(c, 0, 0, W + 2, th, tw, 0, W + 2, th);                   /* repeat the start after the end: any window lies inside the canvas */
        e.sheets.push(c);
      }
      e.soft = [sprite('soft', pal.turq), sprite('soft', pal.goldHi), sprite('soft', pal.moon)];
    });
    var S = e.side[side], f, i, L, off, x, y, a, s, m;
    if (!S) {                                      /* the still ground and the motes differ per side */
      S = e.side[side] = { f: new Frame(side, W, H), base: e.canvas(W, H), motes: new Float32Array(10 * 5) };
      (function () {
        var g = S.base.getContext('2d'), rnd = R.rng(S.f.L ? 311 : 322), i;
        g.fillStyle = vgrad(g, 0, H, [0, [5, 8, 20], 0.6, [9, 15, 34], 1, [6, 10, 24]]); g.fillRect(0, 0, W, H);
        glowAt(g, S.f.inner, 0.6 * H, 0.8 * W, 0.7 * H, [30, 52, 96], 0.3, 'screen');
        texture(g, W, H, 0.05, 0.1);
        for (i = 0; i < 10; i++) { S.motes[i * 5] = S.f.x0 + rnd() * SPAN; S.motes[i * 5 + 1] = 0.12 + rnd() * 0.76; S.motes[i * 5 + 2] = rnd() * TAU; S.motes[i * 5 + 3] = 0.5 + rnd(); S.motes[i * 5 + 4] = rnd(); }
      })();
    }
    f = S.f; m = S.motes;
    ctx.drawImage(S.base, 0, 0);
    /* The sheets go down whole, shifted, and the wing's own edge cuts them: measured in Chrome's
       software canvas that costs a third of copying a window out of them. Whole pixels: they are
       too soft for the step to show. The warm sheet is added as light ('lighter'), so that warm
       over cool mixes to a pale glow and not to grey. */
    for (i = 0; i < FILM.length; i++) {
      L = FILM[i];
      ctx.globalCompositeOperation = L.add ? 'lighter' : 'source-over';
      off = Math.round(frac((f.x0 + OUTER - L.speed * tm) / PERIOD) * e.tw);
      ctx.globalAlpha = 0.86 + 0.14 * Math.sin(time * 0.27 + L.ph * 3);
      ctx.drawImage(e.sheets[i], -off, Math.round((-0.1 + L.bob * Math.sin(tm * L.wb + L.ph)) * H));
    }
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < m.length; i += 5) {
      x = f.x(m[i] + 1.6 * Math.sin(tm * 0.05 * m[i + 3] + m[i + 2])); y = (m[i + 1] + 0.07 * Math.sin(tm * 0.09 * m[i + 3] + m[i + 2] * 2)) * H;
      a = 0.5 + 0.5 * Math.sin(time * 0.5 * m[i + 3] + m[i + 2] * 3); s = (2.5 + 4 * m[i + 4]) * f.U;
      ctx.globalAlpha = 0.1 + 0.3 * a * a; ctx.drawImage(e.soft[i / 5 % 3], x - s, y - s, s * 2, s * 2);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  /* ---- oasis: sunset over the old town: date palms, a mud fort tower, the falaj catching the light ---- */
  var SUN_V = 0.578;
  /* The falaj runs through the whole panorama: from a far glint under the sun on the right wing,
     behind the tree, to the near left foreground, where it opens into a basin among the palms.
     t = 0 at the left end, 1 under the sun. falajW is its half-width; the bump is the basin. */
  var BASIN_X = -12.6;
  function falajT(X) { return clamp01((X + OUTER) / 32); }
  function falajY(X) { return 0.955 - 0.25 * Math.pow(falajT(X), 0.75) + 0.008 * Math.sin(X * 0.55 + 1); }
  function falajW(X) { var b = (X - BASIN_X) / 2.7; return 0.016 * Math.pow(1 - falajT(X), 1.4) + 0.0036 + 0.036 * Math.exp(-b * b); }
  var PALMS = [   /* [X, foot (fraction of height), height, lean, seed]: three groups, never a row */
    [-17.0, 0.8, 0.5, 0.05, 1], [-15.6, 0.775, 0.4, -0.07, 2], [-14.5, 0.825, 0.58, 0.03, 3], [-11.4, 0.79, 0.47, -0.04, 4], [-10.3, 0.765, 0.36, 0.08, 5], [-8.1, 0.755, 0.27, -0.05, 6],
    [8.6, 0.75, 0.28, 0.06, 8], [9.9, 0.785, 0.45, -0.05, 9], [11.1, 0.752, 0.34, 0.07, 10], [12.35, 0.742, 0.26, 0.04, 11], [17.6, 0.81, 0.5, -0.05, 12]
  ];
  /* A date palm against the sunset: a stout trunk and a full round crown. Each frond is one
     feathered shape (the leaflets hang from its rib), so the crown reads as a mass with a broken
     edge and not as a comb of lines. far > 0: a small palm on the horizon, paler by `far`. */
  function paintPalm(g, f, X, v, hh, lean, c, seed, far) {
    var H = f.H, U = f.U, x = f.x(X), y = v * H, h = hh * H, rnd = R.rng(seed * 131 + 7), d = X <= LIGHT_X ? 1 : -1;
    if (x < -h || x > f.W + h) return;
    var warm = clamp01(1 - Math.abs(X - LIGHT_X) / 15);                  /* how much of the sunset this palm catches */
    var col = far ? R.mixRGB(R.mixRGB(c.palm, c.haze, far), c.hazeWarm, far * warm * 0.6) : c.palm;
    var th = h * 0.74, tx = x + lean * h, ty = y - th, qx = x + lean * h * 0.12, qy = y - th * 0.55;
    var w0 = Math.max(1.1 * U, h * 0.042), w1 = Math.max(0.8 * U, h * 0.028), n = far ? 3 : 10, i, j, t, px = 0, py = 0, w = 0, gr;
    function trunkAt(t) {
      px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * qx + t * t * tx; py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * qy + t * t * ty;
      w = lerp(w0, w1, t) * (1 + 0.8 * Math.pow(1 - t, 6));              /* it flares where it meets the ground */
    }
    if (!far) {                                    /* the long shadow thrown away from the sun */
      gr = g.createLinearGradient(x, 0, x - d * h * 1.4, 0); gr.addColorStop(0, rgba(c.shadow, 0.42)); gr.addColorStop(1, rgba(c.shadow, 0));
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - d * w0, y - 0.6 * U); g.lineTo(x - d * h * 1.4, y + h * 0.04); g.lineTo(x - d * h * 1.4, y + h * 0.085); g.lineTo(x + d * w0 * 0.5, y + 1.2 * U); g.closePath(); g.fill();
    }
    g.beginPath();
    for (i = 0; i <= n; i++) { trunkAt(i / n); if (i) g.lineTo(px - w / 2, py); else g.moveTo(px - w / 2, py); }
    for (i = n; i >= 0; i--) { trunkAt(i / n); g.lineTo(px + w / 2, py); }
    g.closePath(); g.fillStyle = rgba(col); g.fill();
    if (!far) {                                    /* the side of the trunk that faces the sun */
      g.beginPath();
      for (i = 0; i <= n; i++) { trunkAt(i / n); if (i) g.lineTo(px + d * w * 0.4, py); else g.moveTo(px + d * w * 0.4, py); }
      gr = g.createLinearGradient(0, y, 0, ty); gr.addColorStop(0, rgba(c.rim, 0)); gr.addColorStop(0.35, rgba(c.rim, 0.2 + 0.45 * warm)); gr.addColorStop(1, rgba(c.rim, 0.1 + 0.25 * warm));
      g.strokeStyle = gr; g.lineWidth = Math.max(0.6, w1 * 0.4); g.lineCap = 'round'; g.stroke();
    }
    var nf = far ? 9 : 21, m = far ? 4 : 14, fl = h * (0.4 + rnd() * 0.06), crown = new Path2D(), lit = new Path2D(), a, a0, L, cx, cy, ex, ey, bx2, by2, tgx, tgy, l, nx, ny, wv, jag, up, lo;
    for (i = 0; i < nf; i++) {
      a = ((i + (rnd() - 0.5) * 0.7) / (nf - 1) * 2 - 1) * 2.2;        /* angle from straight up; past a right angle the frond hangs below the crown */
      L = fl * (0.74 + 0.36 * rnd()) * (0.82 + 0.18 * Math.min(1, Math.abs(a) / 1.1));     /* the young fronds at the top are shorter */
      a0 = a * 0.5;                                                      /* a frond leaves the crown steeper than it ends */
      cx = tx + Math.sin(a0) * L * 0.6; cy = ty - Math.cos(a0) * L * 0.6;
      ex = tx + Math.sin(a) * L; ey = ty - Math.cos(a) * L * 0.8 + L * 0.3 * Math.abs(Math.sin(a));
      up = []; lo = [];
      for (j = 0; j <= m; j++) {
        t = j / m;
        bx2 = (1 - t) * (1 - t) * tx + 2 * (1 - t) * t * cx + t * t * ex; by2 = (1 - t) * (1 - t) * ty + 2 * (1 - t) * t * cy + t * t * ey;
        tgx = 2 * (1 - t) * (cx - tx) + 2 * t * (ex - cx); tgy = 2 * (1 - t) * (cy - ty) + 2 * t * (ey - cy); l = Math.sqrt(tgx * tgx + tgy * tgy) || 1;
        nx = -tgy / l; ny = tgx / l; if (ny > 0) { nx = -nx; ny = -ny; }                   /* the normal that points up */
        wv = L * 0.135 * Math.pow(Math.sin(Math.PI * (0.1 + 0.9 * t)), 0.7); jag = j % 2 ? 1.3 : 0.7;
        up.push(bx2 + nx * wv * 0.42 * jag, by2 + ny * wv * 0.42 * jag);
        wv *= j % 2 ? 0.5 : 1.3;                                                            /* the broken lower edge: leaflets hanging */
        lo.push(bx2 - nx * wv * 0.7, by2 - ny * wv * 0.7 + wv * 0.6);
      }
      crown.moveTo(tx, ty);
      for (j = 0; j <= m; j++) crown.lineTo(up[j * 2], up[j * 2 + 1]);
      for (j = m; j >= 0; j--) crown.lineTo(lo[j * 2], lo[j * 2 + 1]);
      crown.closePath();
      if (!far && Math.sin(a) * d > -0.35) { lit.moveTo(up[2], up[3]); for (j = 2; j <= m; j++) lit.lineTo(up[j * 2], up[j * 2 + 1]); }
    }
    g.fillStyle = rgba(col); g.fill(crown);
    g.beginPath(); g.arc(tx, ty + 0.012 * h, Math.max(1 * U, h * 0.04), 0, TAU); g.fill();
    if (far) return;
    g.strokeStyle = rgba(c.rim, 0.06 + 0.2 * warm); g.lineWidth = Math.max(0.5, 0.55 * U); g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(lit);
    for (i = 0; i < 2; i++) {                      /* dates under the crown, catching the low sun */
      g.fillStyle = rgba(c.dates, 0.55); g.beginPath(); g.ellipse(tx + (i ? -1 : 1) * h * 0.04, ty + h * 0.065, Math.max(0.8 * U, h * 0.014), Math.max(1.2 * U, h * 0.028), 0, 0, TAU); g.fill();
    }
  }
  function paintFort(g, f, c) {
    var H = f.H, U = f.U, x = f.x(15.45), base = 0.735 * H, tw = 0.25 * H, th = 0.41 * H, top = base - th, tt = tw * 0.83, i, gr, mx, mw, mh, wallTop, x1, n;
    if (x < -H || x > f.W + H) return;
    /* curtain wall running off to the right, a lower piece to the left */
    wallTop = base - 0.17 * H; x1 = f.W + 4;
    gr = g.createLinearGradient(x, 0, x1, 0); gr.addColorStop(0, rgba(c.wallLit)); gr.addColorStop(1, rgba(c.wallShade));
    g.fillStyle = gr; g.fillRect(x, wallTop, x1 - x, base - wallTop + 0.02 * H);
    mw = 0.03 * H; mh = 0.022 * H;
    for (mx = x + tw * 0.5 + mw * 0.3; mx < x1; mx += mw * 1.7) g.fillRect(mx, wallTop - mh, mw, mh + 1);
    gr = g.createLinearGradient(x - 0.55 * H, 0, x, 0); gr.addColorStop(0, rgba(c.wallShade, 0)); gr.addColorStop(0.3, rgba(c.wallShade)); gr.addColorStop(1, rgba(c.wallLit));
    g.fillStyle = gr; g.fillRect(x - 0.55 * H, base - 0.105 * H, 0.55 * H, 0.125 * H);
    gr = g.createLinearGradient(x, 0, x1, 0); gr.addColorStop(0, rgba(c.rim, 0.5)); gr.addColorStop(1, rgba(c.rim, 0.12));
    g.fillStyle = gr; g.fillRect(x + tw * 0.5, wallTop - 0.6 * U, x1 - x - tw * 0.5, Math.max(0.6, 0.8 * U));
    /* the tower: battered walls, stepped merlons, a string course, a few unequal openings */
    g.beginPath(); g.moveTo(x - tw / 2, base + 0.02 * H); g.lineTo(x - tt / 2, top); g.lineTo(x + tt / 2, top); g.lineTo(x + tw / 2, base + 0.02 * H); g.closePath();
    gr = g.createLinearGradient(x - tw / 2, 0, x + tw / 2, 0);
    gr.addColorStop(0, rgba(c.lit)); gr.addColorStop(0.16, rgba(c.face)); gr.addColorStop(0.7, rgba(c.shade)); gr.addColorStop(1, rgba(c.deep));
    g.fillStyle = gr; g.fill();
    g.save(); g.clip();
    gr = g.createLinearGradient(0, top, 0, base); gr.addColorStop(0, rgba(c.lit, 0.22)); gr.addColorStop(0.5, rgba(c.lit, 0)); gr.addColorStop(1, rgba(c.deep, 0.55));
    g.fillStyle = gr; g.fillRect(x - tw, top, tw * 2, th + 0.03 * H);
    glowAt(g, x - tw * 0.55, base - th * 0.45, tw * 0.6, th * 0.7, c.glow, 0.5, 'screen');     /* the sun wraps round the near corner */
    g.fillStyle = rgba(c.deep, 0.45); g.fillRect(x - tw, top + 0.05 * H, tw * 2, Math.max(0.8, 1.1 * U));
    g.fillStyle = rgba(c.lit, 0.3); g.fillRect(x - tw, top + 0.05 * H + 1.1 * U, tw * 2, Math.max(0.6, 0.7 * U));
    g.fillStyle = rgba(c.hole, 0.8);
    /* openings sit off the centre line and at unequal heights, so the wall can never read as a face */
    g.beginPath(); g.ellipse(x - 0.048 * H, top + 0.165 * H, Math.max(0.8, 1.1 * U), 0.027 * H, 0, 0, TAU); g.fill();
    g.fillRect(x + 0.036 * H, top + 0.115 * H, Math.max(0.8, 0.9 * U), 0.026 * H);
    g.fillRect(x + 0.036 * H, top + 0.215 * H, Math.max(0.8, 0.9 * U), 0.03 * H);
    n = 7;
    for (i = 0; i < n; i++) { g.beginPath(); g.arc(x - tt * 0.36 + i * tt * 0.72 / (n - 1), top + 0.075 * H, Math.max(0.5, 0.6 * U), 0, TAU); g.fill(); }
    g.restore();
    n = 5; mw = tt / (n * 1.5 - 0.5); mh = 0.034 * H;
    for (i = 0; i < n; i++) {
      mx = x - tt / 2 + i * mw * 1.5;
      gr = g.createLinearGradient(mx, 0, mx + mw, 0); gr.addColorStop(0, rgba(i ? c.face : c.lit)); gr.addColorStop(1, rgba(c.shade));
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(mx, top + 1); g.lineTo(mx, top - mh * 0.55); g.lineTo(mx + mw * 0.28, top - mh * 0.55); g.lineTo(mx + mw * 0.28, top - mh); g.lineTo(mx + mw * 0.72, top - mh); g.lineTo(mx + mw * 0.72, top - mh * 0.55); g.lineTo(mx + mw, top - mh * 0.55); g.lineTo(mx + mw, top + 1); g.closePath(); g.fill();
    }
    gr = g.createLinearGradient(0, base, 0, top - mh);                                           /* the lit corner */
    gr.addColorStop(0, rgba(c.rim, 0.25)); gr.addColorStop(0.5, rgba(c.rim, 0.85)); gr.addColorStop(1, rgba(c.rim, 0.6));
    g.strokeStyle = gr; g.lineWidth = Math.max(0.7, 0.9 * U); g.lineCap = 'round';
    g.beginPath(); g.moveTo(x - tw / 2, base); g.lineTo(x - tt / 2, top - mh * 0.5); g.stroke();
  }
  var OASIS = {
    palm: [24, 18, 12], rim: [255, 184, 98], dates: [255, 176, 70], shadow: [10, 6, 5], haze: [96, 54, 64], hazeWarm: [186, 98, 52],
    fort: { lit: [255, 196, 124], face: [196, 122, 76], shade: [104, 60, 46], deep: [56, 32, 30], wallLit: [150, 92, 60], wallShade: [66, 38, 34], rim: [255, 214, 150], glow: [255, 170, 90], hole: [34, 18, 18] }
  };
  function buildOasis(e, f) {
    var W = f.W, H = f.H, U = f.U, g = (e.base = e.canvas(W, H)).getContext('2d'), sx = f.x(LIGHT_X), sy = SUN_V * H, rnd = R.rng(1907), i, X, x, y, h, a, gr, s, step = Math.max(1, 2 * U), w, t;
    /* sky: indigo down to gold, brightest round the sun */
    g.fillStyle = vgrad(g, 0, H * 0.68, [0, [30, 24, 70], 0.3, [84, 46, 92], 0.56, [176, 82, 78], 0.8, [240, 140, 72], 1, [255, 200, 120]]); g.fillRect(0, 0, W, H);
    glowAt(g, sx, sy, 2.6 * H, 1.5 * H, [255, 176, 96], 0.6, 'screen');
    glowAt(g, sx, sy, 0.8 * H, 0.62 * H, [255, 222, 160], 0.75, 'screen');
    glowAt(g, sx - 3 * f.k, 0.66 * H, 9 * f.k, 0.13 * H, [255, 204, 130], 0.55, 'screen');
    /* long soft clouds, dusky above and lit from below */
    for (i = 0; i < 13; i++) {
      X = (rnd() * 2 - 1) * (OUTER + 3); y = (0.09 + rnd() * 0.36) * H; w = (2.6 + rnd() * 5) * f.k; h = (0.018 + rnd() * 0.03) * H; a = 0.22 + rnd() * 0.26; t = rnd();
      x = f.x(X); if (x < -w || x > W + w) continue;
      s = clamp01(1 - Math.abs(X - LIGHT_X) / 22);
      glowAt(g, x, y, w, h * 1.3, [70, 44, 86], a * 0.8, 'source-over');
      glowAt(g, x + (t - 0.5) * w * 0.3, y + h * 0.7, w * 0.85, h * 0.75, R.mixRGB([255, 150, 120], [255, 220, 150], s), a * (0.5 + 0.9 * s), 'screen');
    }
    /* the sun, half down behind the far range */
    paintBody(g, f, { kind: 'sun', v: SUN_V, r: 0.062, core: [255, 252, 236], c: [255, 226, 160] });
    paintRidge(g, f, LAND[0], { top: [112, 62, 76], mid: [96, 52, 66], low: [88, 48, 58], rim: [255, 190, 120], rimA: 0.85, haze: [214, 128, 84], hazeA: 0.7 }, LIGHT_X);
    glowAt(g, sx, sy + 0.02 * H, 0.42 * H, 0.2 * H, [255, 214, 150], 0.6, 'screen');               /* the sun burns through the ridge line */
    /* the ground: warm where the low light rakes it, dark toward the viewer */
    g.fillStyle = vgrad(g, 0.665 * H, H, [0, [156, 90, 50], 0.14, [112, 62, 36], 0.45, [60, 34, 22], 1, [18, 11, 9]]); g.fillRect(0, 0.665 * H, W, H);
    glowAt(g, sx, 0.675 * H, 6.5 * f.k, 0.1 * H, [255, 190, 110], 0.7, 'screen');
    for (i = 0; i < 9; i++) {                      /* long bars of late light and of shade lying across the plain */
      X = (rnd() * 2 - 1) * OUTER; y = (0.7 + rnd() * 0.2) * H; w = (2 + rnd() * 4) * f.k; a = rnd();
      glowAt(g, f.x(X), y, w, (0.006 + 0.012 * rnd()) * H, a < 0.55 ? [255, 176, 104] : [20, 10, 10], a < 0.55 ? 0.2 : 0.3, a < 0.55 ? 'screen' : 'source-over');
    }
    /* a far line of palms and scrub along the horizon, soft in the haze */
    for (i = 0; i < 110; i++) {
      X = (rnd() * 2 - 1) * OUTER; h = 0.05 + rnd() * 0.085; t = rnd(); a = rnd(); s = (rnd() - 0.5) * 0.14;
      X += 1.6 * Math.sin(X * 1.3);                /* gathered into groves */
      if (a < 0.6) paintPalm(g, f, X, 0.668 + t * 0.016, h, s, OASIS, 100 + i, 0.42 + 0.36 * (1 - t));
      else {
        x = f.x(X); if (x < -0.2 * H || x > W + 0.2 * H) continue;
        glowAt(g, x, (0.668 + t * 0.014) * H, h * H * 1.2, h * H * 0.3, R.mixRGB([64, 38, 40], [130, 66, 38], clamp01(1 - Math.abs(X - LIGHT_X) / 9) * 0.7), 0.85, 'source-over');
      }
    }
    if (!f.L) paintFort(g, f, OASIS.fort);
    /* the falaj: a stone lip, then the water as what it mirrors: dusk at the left, gold under the sun */
    function band(grow, lift) {
      g.beginPath();
      for (x = -2; x <= W + 2 + step; x += step) { X = f.X(x); if (x > -2) g.lineTo(x, (falajY(X) - falajW(X) * grow + lift) * H); else g.moveTo(x, (falajY(X) - falajW(X) * grow + lift) * H); }
      for (x = W + 2 + step; x >= -2; x -= step) { X = f.X(x); g.lineTo(x, (falajY(X) + falajW(X) * grow + lift) * H); }
      g.closePath();
    }
    function fade(c0, c1, al) {                    /* the channel runs out under the sun */
      gr = g.createLinearGradient(f.x(-OUTER), 0, f.x(LIGHT_X + 2.5), 0);
      gr.addColorStop(0, rgba(c0, al)); gr.addColorStop(0.75, rgba(c1, al)); gr.addColorStop(0.93, rgba(c1, al)); gr.addColorStop(1, rgba(c1, 0));
      return gr;
    }
    band(1.6, 0.004); g.fillStyle = fade([14, 8, 7], [60, 34, 22], 0.6); g.fill();
    band(1.3, -0.003); g.fillStyle = fade([112, 70, 48], [226, 150, 92], 0.9); g.fill();              /* the lit top of the far lip */
    band(1, 0); g.fillStyle = fade([56, 28, 54], [128, 70, 52], 1); g.fill();
    g.save(); g.clip();
    for (i = 1; i <= 6; i++) { band(1 - i * 0.13, -0.004 * i); g.fillStyle = fade(R.mixRGB([150, 66, 84], [255, 170, 98], i / 6), R.mixRGB([220, 130, 80], [255, 240, 204], i / 6), 0.4); g.fill(); }
    PALMS.forEach(function (p) {                   /* the trunks behind the basin stand in it, upside down */
      var b = (p[0] - BASIN_X) / 2.7, px = f.x(p[0]), y0 = (falajY(p[0]) - falajW(p[0])) * H, hh = falajW(p[0]) * 2 * H, ww = Math.max(1.2 * U, p[2] * H * 0.05);
      if (Math.abs(b) > 1.5 || p[1] > falajY(p[0]) - falajW(p[0]) + 0.02) return;
      gr = g.createLinearGradient(0, y0, 0, y0 + hh); gr.addColorStop(0, rgba([24, 14, 20], 0.7)); gr.addColorStop(1, rgba([24, 14, 20], 0.1));
      g.fillStyle = gr; g.beginPath(); g.moveTo(px - ww / 2, y0); g.lineTo(px + ww / 2, y0);
      g.quadraticCurveTo(px + ww * 0.9, y0 + hh * 0.5, px + ww * 0.2 - p[3] * hh, y0 + hh); g.lineTo(px - ww * 0.5 - p[3] * hh, y0 + hh); g.quadraticCurveTo(px - ww * 0.2, y0 + hh * 0.5, px - ww / 2, y0); g.fill();
    });
    rnd = R.rng(1911);
    for (i = 0; i < 150; i++) {                    /* ripples */
      X = (rnd() * 2 - 1) * OUTER; y = (falajY(X) + (rnd() * 2 - 1) * 0.85 * falajW(X)) * H; x = f.x(X); s = clamp01(1 - Math.abs(X - LIGHT_X) / 20);
      g.fillStyle = rnd() < 0.55 ? rgba(R.mixRGB([255, 206, 150], [255, 236, 190], s), 0.1 + 0.3 * rnd()) : rgba([52, 24, 44], 0.16 + 0.3 * rnd());
      g.beginPath(); g.ellipse(x, y, (1.5 + rnd() * 6) * U, Math.max(0.35, (0.3 + rnd() * 0.4) * U), 0, 0, TAU); g.fill();
    }
    glowAt(g, sx, falajY(LIGHT_X) * H, 7 * f.k, 0.1 * H, [255, 244, 210], 1, 'screen');
    g.restore();
    /* palms, far to near */
    PALMS.slice().sort(function (a, b) { return a[1] - b[1]; }).forEach(function (p) { paintPalm(g, f, p[0], p[1], p[2], p[3], OASIS, p[4], 0); });
    /* grasses on the near bank */
    paintTufts(g, f, { y: function (X) { return falajY(X) + falajW(X) * 1.5 + 0.004; } }, { c: [14, 12, 8], a: 0.8, rim: [255, 190, 110], rimA: 0.55 }, LIGHT_X, 51, 26, 0.042);
    glowAt(g, sx, sy, 1.5 * H, 1.0 * H, [255, 190, 110], 0.2, 'screen');                             /* the whole right wing swims in the sunset */
    texture(g, W, H, 0.07, 0.18);

    /* live light: glints that ride the falaj, motes of dust in the sun */
    e.glints = new Float32Array(30 * 4); rnd = R.rng(f.L ? 2301 : 2302);
    for (i = 0; i < 30; i++) { e.glints[i * 4] = rnd(); e.glints[i * 4 + 1] = (rnd() * 2 - 1) * 0.6; e.glints[i * 4 + 2] = rnd() * TAU; e.glints[i * 4 + 3] = 0.6 + rnd() * 1.6; }
    e.motes = new Float32Array(12 * 4);
    for (i = 0; i < 12; i++) { e.motes[i * 4] = LIGHT_X + (rnd() * 2 - 1) * 5.5; e.motes[i * 4 + 1] = 0.3 + rnd() * 0.34; e.motes[i * 4 + 2] = rnd() * TAU; e.motes[i * 4 + 3] = 0.5 + rnd(); }
    e.dash = sprite('dash', [255, 226, 170]); e.soft = sprite('soft', [255, 206, 140]);
    e.sun = sx > -H && sx < W + H ? haloLayer(e, 0.62 * H, 0.44 * H, [255, 214, 150]) : null;
  }
  function drawOasis(ctx, W, H, side, time, tm) {
    var e = entry('oasis', side, W, H, buildOasis), f = e.f, gl = e.glints, m = e.motes, i, X, x, y, a, s, sx = f.x(LIGHT_X), sy = SUN_V * H;
    ctx.drawImage(e.base, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    if (e.sun) {                                   /* the sun breathes */
      ctx.globalAlpha = 0.2 + 0.08 * Math.sin(time * 0.45);
      ctx.drawImage(e.sun, Math.round(sx - e.sun.width / 2), Math.round(sy - e.sun.height / 2));
    }
    for (i = 0; i < gl.length; i += 4) {           /* water moving toward the near foreground */
      X = LIGHT_X - frac(gl[i] + tm * 0.012 * gl[i + 3]) * (LIGHT_X + OUTER);
      x = f.x(X); if (x < -8 || x > W + 8) continue;
      a = 0.5 + 0.5 * Math.sin(time * gl[i + 3] * 1.7 + gl[i + 2]); a = a * a * (0.4 + 0.6 * falajT(X)); if (a < 0.03) continue;
      y = (falajY(X) + gl[i + 1] * falajW(X)) * H; s = (1.3 + 30 * falajW(X)) * f.U;
      ctx.globalAlpha = a; ctx.drawImage(e.dash, x - s * 2, y - s * 0.5, s * 4, s);
    }
    for (i = 0; i < m.length; i += 4) {            /* dust hanging in the light */
      x = f.x(m[i] + 0.8 * Math.sin(tm * 0.06 * m[i + 3] + m[i + 2])); if (x < -6 || x > W + 6) continue;
      y = (m[i + 1] - 0.03 * Math.sin(tm * 0.08 * m[i + 3] + m[i + 2] * 2)) * H;
      a = 0.5 + 0.5 * Math.sin(time * 0.8 * m[i + 3] + m[i + 2] * 3); s = (1.6 + 1.6 * m[i + 3]) * f.U;
      ctx.globalAlpha = 0.12 + 0.5 * a * a; ctx.drawImage(e.soft, x - s, y - s, s * 2, s * 2);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  /* ---- night: blue desert under the moon, the ghaf and the standing oryx ---- */
  /* a band of ground mist that repeats every PERIOD metres and drifts */
  function mistTile(e, f, c) {
    var W = f.W, H = f.H, tw = Math.round(PERIOD * f.k), h = Math.max(4, Math.round(0.2 * H)), cv = e.canvas(tw + W + 2, h), g = cv.getContext('2d');
    var sw = Math.max(8, Math.round(tw / 3)), sh = Math.max(4, Math.round(h / 3)), sc = makeCanvas(sw, sh), sg = sc.getContext('2d'), im = sg.createImageData(sw, sh), d = im.data, x, y, i = 0, n, env;
    for (y = 0; y < sh; y++) for (x = 0; x < sw; x++, i += 4) {
      n = fbm(x / sw * 14, y / sh * 1.6, 501, 3, 14);
      env = Math.pow(Math.sin(Math.PI * (y + 0.5) / sh), 1.6);
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255 * env * smooth((n - 0.36) / 0.4);
    }
    sg.putImageData(im, 0, 0);
    g.drawImage(sc, 0, 0, tw, h);
    g.drawImage(cv, 0, 0, W + 2, h, tw, 0, W + 2, h);                    /* repeat the start after the end: any window is one blit */
    return { c: cv, h: h, tw: tw };
  }
  function drawNight(ctx, W, H, side, time, tm, p, run) {
    var e = entry('night', side, W, H, function (e, f) {
      paintLand((e.land = e.canvas(W, H)).getContext('2d'), f, NIGHT);
      buildActors(e, f, NIGHT.oryx, LIGHT_X);
      e.tw = twinklers(f, 26, 9191, 0.5);
      e.mist = mistTile(e, f, [150, 178, 232]);
      e.halo = f.x(LIGHT_X) > -H && f.x(LIGHT_X) < W + H ? haloLayer(e, 0.42 * H, 0.42 * H, [150, 180, 255]) : null;
    });
    var f = e.f, m = e.mist, off, mx = f.x(LIGHT_X);
    ctx.drawImage(e.land, 0, 0);
    off = Math.round(frac((f.x0 + OUTER + 0.11 * tm) / PERIOD) * m.tw);
    ctx.globalAlpha = 0.34; ctx.drawImage(m.c, -off, Math.round(0.6 * H));                /* mist between the range and the dunes (the whole tile, shifted: see drawFilm) */
    ctx.globalAlpha = 1;
    drawTwinklers(ctx, e.tw, time, 0.9);
    ctx.globalCompositeOperation = 'lighter';
    if (e.halo) { ctx.globalAlpha = 0.16 + 0.07 * Math.sin(time * 0.4); ctx.drawImage(e.halo, Math.round(mx - e.halo.width / 2), Math.round(0.24 * H - e.halo.height / 2)); }      /* the moon's halo breathes */
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    drawActors(ctx, e, time, 1, run);
  }

  /* ---- roots: the same ground from below; the roots of the tree grow out through it as light ----
     The network belongs to the tree in the gap: three main roots enter thick at the inner edge
     and thin to hairs at the far ends, each putting out side roots that fork once or twice.
     progress grows it outward from the tree: every point of the network knows its distance from
     the tree along the root (d), and what is alight is simply everything with d below the front.
     Once it is fully grown, pulses of light keep running back along the main roots to the tree. */
  var RSTEPS = 10;
  var ROOT_W = [3.5, 2.5, 1.7, 1.1, 0.7];        /* stroke width of the five thickness classes, in U */
  var ROOT_HALO = [22, 17, 12.5, 8, 4], ROOT_HALO_A = [0.09, 0.09, 0.08, 0.06, 0.05];      /* the ember halo thins with the root, down to nothing at the tips */
  function buildRoots(e, f) {
    var W = f.W, H = f.H, U = f.U, rnd = R.rng(f.L ? 5101 : 5202), seg = 4 * U, cls = [[], [], [], [], []], dMax = 0, mains = [], forks = [], i;
    /* One root is stored as runs of equal thickness class, so each class is one stroke.
       pts: [s, y, d, width in U] per vertex; s is the distance from the inner edge in pixels. */
    function put(pts) {
      var n = pts.length / 4, i, w, c, c0 = -1, run = null;
      for (i = 0; i < n - 1; i++) {
        w = (pts[i * 4 + 3] + pts[i * 4 + 7]) / 2;
        c = w >= 3 ? 0 : w >= 2.1 ? 1 : w >= 1.4 ? 2 : w >= 0.9 ? 3 : 4;
        if (c !== c0) {
          if (run) cls[c0].push({ p: new Float32Array(run), n: run.length / 3 });
          run = [pts[i * 4], pts[i * 4 + 1], pts[i * 4 + 2]]; c0 = c;
        }
        run.push(pts[i * 4 + 4], pts[i * 4 + 5], pts[i * 4 + 6]);
      }
      if (run) cls[c0].push({ p: new Float32Array(run), n: run.length / 3 });
      if (pts[pts.length - 2] > dMax) dMax = pts[pts.length - 2];
    }
    /* a side root: wanders off at an angle, thins to a hair, forks now and then */
    function branch(s, y, ang, len, w, depth, d) {
      var pts = [s, y, d, w], n = Math.max(4, Math.round(len / seg)), i, a = ang, t, ww, kids = [], bend = 0;
      for (i = 1; i <= n; i++) {
        t = i / n;
        bend += (rnd() - 0.5) * 0.11; bend *= 0.9;                 /* a slow curve with a little tremor on it */
        a += bend + (rnd() - 0.5) * 0.32 + (ang - a) * 0.13;
        s += Math.cos(a) * seg; y += Math.sin(a) * seg; d += seg;
        if (y < 0.045 * H || y > 0.97 * H) { a = -a; ang = -ang; y = clamp(y, 0.045 * H, 0.97 * H); }
        ww = Math.max(0.55, w * (1 - 0.82 * t));
        pts.push(s, y, d, ww);
        if (depth < 3 && i > 2 && i < n - 2 && rnd() < (depth === 1 ? 0.085 : 0.05))
          kids.push([s, y, a + (rnd() < 0.5 ? -1 : 1) * (0.42 + rnd() * 0.45), len * (0.3 + rnd() * 0.3) * (1 - 0.5 * t), ww * 0.72, d]);
      }
      put(pts);
      for (i = 0; i < kids.length; i++) branch(kids[i][0], kids[i][1], kids[i][2], kids[i][3], kids[i][4], depth + 1, kids[i][5]);
    }
    /* the three main roots follow guide lines (fraction of the height against distance from the tree) */
    var guides = [
      function (u) { return 0.925 + 0.03 * smooth(u / 0.12) - 0.05 * Math.sin(u * 2.7) + 0.02 * u; },
      function (u) { return 0.885 - 0.375 * smooth(u / 0.9); },
      function (u) { return 0.845 - 0.705 * smooth((u - 0.01) / 0.54) + 0.1 * smooth((u - 0.6) / 0.5); }      /* climbs just under the dune-shaped frame */
    ];
    guides.forEach(function (gd, m) {
      var s, y, py = 0, ps = 0, d = 0, all = [], tri = [], ph = rnd() * 20, w, a0, a1, side = rnd() < 0.5 ? 1 : -1, next = (0.05 + rnd() * 0.05) * W, len, yy, nv;
      for (s = 0; s <= W * 1.07; s += seg) {
        yy = gd(s / W) * H + (fbm(s / H * 1.4 + ph, m * 3.7, 71, 3) - 0.5) * 0.13 * H * Math.min(1, s / (0.1 * W)) + (rnd() - 0.5) * 0.5 * U;
        y = clamp(yy, 0.035 * H, 0.975 * H);
        if (s > 0) d += Math.sqrt((s - ps) * (s - ps) + (y - py) * (y - py));
        w = lerp(3.7, 1.0, Math.pow(Math.min(1, s / W), 0.75)) * (m === 1 ? 1 : 0.86);
        all.push(s, y, d, w); tri.push(s, y, d); ps = s; py = y;
        if (s >= next && s < W * 0.96) {           /* a side root, alternately above and below */
          nv = all.length / 4;
          a0 = Math.atan2(y - all[Math.max(0, nv - 4) * 4 + 1], seg * Math.min(3, nv - 1) || seg);
          len = (0.14 + rnd() * 0.2) * W * (1 - 0.3 * s / W);
          a1 = a0 + side * (0.48 + rnd() * 0.5); side = -side;
          forks.push(s, y, a1, len, Math.max(0.9, w * 0.62), d);
          next = s + (0.085 + rnd() * 0.085) * W;
        }
      }
      put(all);
      mains.push({ p: new Float32Array(tri), n: tri.length / 3, len: d });
    });
    for (i = 0; i < forks.length; i += 6) branch(forks[i], forks[i + 1], forks[i + 2], forks[i + 3], forks[i + 4], 1, forks[i + 5]);
    e.cls = cls; e.dMax = dMax; e.mains = mains;

    /* the soil: dark, warm, veined like rock, a little warmer where the roots enter */
    var soil = e.soil = e.canvas(W, H), g = soil.getContext('2d'), im = g.createImageData(W, H), dd = im.data, x, y, n, v, vg, j = 0, o = f.L ? 0 : 40;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++, j += 4) {
      n = fbm(x / H * 3 + o, y / H * 3, 61, 4); v = smooth((n - 0.3) / 0.45) * 0.78 + vnoise(x / H * 17 + o, y / H * 17, 67) * 0.22;
      v *= 0.55 + 0.45 * smooth(Math.abs(fbm(x / H * 1.7 + o, y / H * 5, 93, 3) - 0.5) * 9);       /* dark veins */
      vg = 0.55 + 0.45 * Math.pow(y / H, 0.8);
      dd[j] = (12 + 64 * v) * vg; dd[j + 1] = (5 + 17 * v) * vg; dd[j + 2] = (6 + 10 * v) * vg; dd[j + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    glowAt(g, f.inner, 0.92 * H, 0.9 * W, 0.6 * H, [120, 38, 10], 0.3, 'screen');
    texture(g, W, H, 0.07, 0);
    e.steps = [soil];
    e.small = e.canvas(Math.max(8, Math.round(W / 3)), Math.max(4, Math.round(H / 3))); e.sg = e.small.getContext('2d');
    e.tip = R.glow(pal.ember, 32); e.hot = R.glow([255, 226, 170], 32); e.breath = haloLayer(e, 0.5 * H, 0.36 * H, pal.ember);
  }
  /* adds to the path every stretch of one thickness class whose distance from the tree lies in dA..dB */
  var netX0 = 0, netX1 = 0;                       /* the span across the wing of what netPath last added (reset by the caller) */
  function netPath(g, f, list, dA, dB) {
    var W = f.W, L = f.L, i, b, p, n, j, d0, d1, t0, t1, on, k, x;
    for (i = 0; i < list.length; i++) {
      b = list[i]; p = b.p; n = b.n;
      if (p[(n - 1) * 3 + 2] <= dA || p[2] >= dB) continue;
      on = false;
      for (j = 0; j < n - 1; j++) {
        k = j * 3; d0 = p[k + 2]; d1 = p[k + 5];
        if (d1 <= dA) continue;
        if (d0 >= dB) break;
        t0 = d0 < dA ? (dA - d0) / (d1 - d0) : 0; t1 = d1 > dB ? (dB - d0) / (d1 - d0) : 1;
        if (!on) { x = L ? W - lerp(p[k], p[k + 3], t0) : lerp(p[k], p[k + 3], t0); g.moveTo(x, lerp(p[k + 1], p[k + 4], t0)); on = true; if (x < netX0) netX0 = x; if (x > netX1) netX1 = x; }
        x = L ? W - lerp(p[k], p[k + 3], t1) : lerp(p[k], p[k + 3], t1); g.lineTo(x, lerp(p[k + 1], p[k + 4], t1));
        if (x < netX0) netX0 = x; if (x > netX1) netX1 = x;
      }
    }
  }
  /* The network between two distances as light, in two parts.
     strokeHalo: the ember glow, drawn on a canvas a third of the size that is then blown up,
     which blurs it for free. Because blur is linear, the glow of the cached part and the glow
     of the stretch grown since simply add up to one seamless glow.
     strokeCores: the pale hot core of every root, sharp, on top. */
  function strokeHalo(e, dA, dB) {
    var f = e.f, U = f.U, g = e.sg, c;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.small.width, e.small.height);
    g.setTransform(e.small.width / f.W, 0, 0, e.small.height / f.H, 0, 0);
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'butt'; g.lineJoin = 'round';        /* butt ends: the glows of neighbouring runs must not pile up */
    netX0 = 1e9; netX1 = -1e9;
    for (c = 0; c < 5; c++) {
      g.beginPath(); netPath(g, f, e.cls[c], dA, dB);
      g.strokeStyle = rgba([255, 92, 22], ROOT_HALO_A[c]); g.lineWidth = ROOT_HALO[c] * U; g.stroke();
      g.strokeStyle = rgba([255, 136, 50], c < 3 ? 0.32 : 0.22); g.lineWidth = (ROOT_W[c] * 2.1 + 1.6) * U; g.stroke();
    }
  }
  function strokeCores(g, e, dA, dB) {
    var f = e.f, U = f.U, c;
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (c = 0; c < 5; c++) {
      g.beginPath(); netPath(g, f, e.cls[c], dA, dB);
      g.strokeStyle = rgba(c < 2 ? [255, 238, 196] : c < 4 ? [255, 206, 136] : [255, 178, 104], c < 4 ? 0.96 : 0.72); g.lineWidth = Math.max(0.55, ROOT_W[c] * U); g.stroke();
    }
  }
  function litNet(g, e, dA, dB) {
    var f = e.f, kx = e.small.width / f.W, pad = 16 * f.U, s0, s1;
    strokeHalo(e, dA, dB);
    if (netX1 < netX0) return;
    s0 = Math.max(0, Math.floor((netX0 - pad) * kx)); s1 = Math.min(e.small.width, Math.ceil((netX1 + pad) * kx));      /* only the strip that holds something */
    g.globalCompositeOperation = 'lighter'; g.drawImage(e.small, s0, 0, s1 - s0, e.small.height, s0 / kx, 0, (s1 - s0) / kx, f.H); g.globalCompositeOperation = 'source-over';
    strokeCores(g, e, dA, dB);
  }
  function rootStep(e, k) {                        /* the network alight from the tree out to step k of RSTEPS */
    var c = e.steps[k], g;
    if (c) return c;
    c = e.steps[k] = e.canvas(e.f.W, e.f.H); g = c.getContext('2d');
    g.drawImage(e.soil, 0, 0);
    litNet(g, e, -1, e.dMax * k / RSTEPS);
    return c;
  }
  function pointAt(m, d, f) {                      /* the point of a main root at distance d from the tree → bx, by */
    var p = m.p, n = m.n, j, k, t;
    for (j = 0; j < n - 2 && p[(j + 1) * 3 + 2] < d; j++) { /* walk */ }
    k = j * 3; t = clamp01((d - p[k + 2]) / ((p[k + 5] - p[k + 2]) || 1));
    bx = f.L ? f.W - lerp(p[k], p[k + 3], t) : lerp(p[k], p[k + 3], t); by = lerp(p[k + 1], p[k + 4], t);
  }
  function drawRoots(ctx, W, H, side, time, tm, p) {
    var e = entry('roots', side, W, H, buildRoots), f = e.f, U = f.U, D = e.dMax, q = p * RSTEPS, k = Math.min(RSTEPS, Math.floor(q + 1e-6)), front = D * p, c, i, j, b, pp, n, kk, t, s, a, m, d, list;
    ctx.drawImage(rootStep(e, k), 0, 0);
    if (p > 0 && p < 1) {
      if (q - k > 0.002) litNet(ctx, e, D * k / RSTEPS, front);                     /* the stretch grown since the cached step */
      ctx.globalCompositeOperation = 'lighter';
      for (c = 0; c < 4; c++) {                    /* a bright head on every root that is growing */
        list = e.cls[c]; s = (10.5 - c * 2) * U;
        for (i = 0; i < list.length; i++) {
          b = list[i]; pp = b.p; n = b.n;
          if (pp[2] >= front || pp[(n - 1) * 3 + 2] <= front) continue;
          for (j = 0; j < n - 2 && pp[(j + 1) * 3 + 2] < front; j++) { /* walk */ }
          kk = j * 3; t = clamp01((front - pp[kk + 2]) / ((pp[kk + 5] - pp[kk + 2]) || 1));
          bx = f.L ? W - lerp(pp[kk], pp[kk + 3], t) : lerp(pp[kk], pp[kk + 3], t); by = lerp(pp[kk + 1], pp[kk + 4], t);
          ctx.globalAlpha = c < 3 ? 0.95 : 0.7; ctx.drawImage(c < 2 ? e.hot : e.tip, bx - s, by - s, s * 2, s * 2);
        }
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    if (p >= 1) {                                  /* grown: pulses run back along the main roots to the tree */
      for (m = 0; m < e.mains.length; m++) for (i = 0; i < 2; i++) {
        t = frac(0.5 * i + 0.21 * m - tm * 0.085);
        d = t * e.mains[m].len;
        for (j = 0; j < 3; j++) {
          pointAt(e.mains[m], Math.min(e.mains[m].len, d + j * 7 * U), f);
          a = Math.sin(Math.PI * Math.min(1, t * 1.15)) * (1 - j * 0.3); s = (10 - j * 2.2) * U * (0.8 + 0.5 * (1 - t));
          ctx.globalAlpha = 0.85 * a; ctx.drawImage(j ? e.tip : e.hot, bx - s, by - s, s * 2, s * 2);
        }
      }
    }
    if (p > 0.01) {                                /* the network breathes where it enters the tree */
      a = ramp(p, 0, 0.25);
      ctx.globalAlpha = (0.16 + 0.16 * p) * a * (0.8 + 0.2 * Math.sin(time * 1.3)); ctx.drawImage(e.breath, Math.round(f.inner - e.breath.width / 2), Math.round(0.9 * H - e.breath.height / 2));
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  /* ---- renewal: progress 0 dry dunes before dawn → 1 water, green and the oryx at sunrise ----
     Life spreads out from the tree: water runs down the wadi from the inner edge, green climbs
     from its banks, and the dawn rises in the sky last of all. Each pixel has an arrival value
     (e.arr); the change is cached as RNSTEPS finished frames and two neighbours are cross-faded.
     Shoots come up along the banks as the water passes. Each is painted once, fully grown, into
     an atlas: a shoot on its way up is its tile scaled up from its foot, and once it has finished
     it is part of every later step (see drawRenewal for how the two meet without a jump). */
  var RNSTEPS = 10, RN_SOFT = 0.17;
  var SHOOT_T = 0.2;                               /* how long a shoot takes to come up, in arrival units */
  function arrival(u, dv, above, n) {              /* the land: 0 early .. 1 late */
    return clamp01((0.5 * u + (above ? 0.52 * Math.pow(Math.min(1, dv / 0.62), 0.85) : 0.26 * Math.min(1, dv / 0.09)) + 0.11 * (n - 0.5) * 2) / 1.08);
  }
  function buildRenewal(e, f) {
    var W = f.W, H = f.H, x, y, i = 0, X, v, dv, rnd = R.rng(f.L ? 7101 : 7202), k, u, uc, a, ok, t, j, m, q, sk, near, kind, hz = new Float32Array(W), bd = new Float32Array(W);
    paintLand((e.dry = e.canvas(W, H)).getContext('2d'), f, DRY);
    paintLand((e.lush = e.canvas(W, H)).getContext('2d'), f, LUSH);
    e.arr = new Uint8Array(W * H);
    for (x = 0; x < W; x++) { X = f.X(x + 0.5); hz[x] = LAND[0].y(X); bd[x] = bedY(X); }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++, i++) {
      v = (y + 0.5) / H; u = f.u(x + 0.5);
      sk = clamp01(hz[x] * H - y);                                                                 /* how much of this pixel is sky: the skyline stays soft */
      a = 0;
      if (sk > 0) a = sk * clamp01(0.56 + 0.26 * (1 - Math.min(1, v / hz[x])) + 0.1 * u);          /* the sky: an even dawn climbing from the horizon */
      if (sk < 1) { dv = v - bd[x]; a += (1 - sk) * arrival(u, Math.abs(dv), dv < 0, fbm(x / H * 2.4 + (f.L ? 0 : 30), y / H * 2.4, 31, 3)); }
      e.arr[i] = 255 * a;
    }
    e.steps = []; e.steps[0] = e.dry;
    e.scratch = e.canvas(W, H);
    /* shoots in clumps along both banks, as things grow where the water reaches; none where an oryx stands */
    e.shoots = [];
    for (k = 0; k < 14; k++) {
      uc = 0.05 + (k + rnd() * 0.7) / 14 * 0.92; m = 2 + Math.floor(rnd() * 4); near = rnd() < 0.4;
      for (q = 0; q < m; q++) {
        u = clamp(uc + (rnd() - 0.5) * 0.055, 0.02, 0.99); t = rnd(); a = rnd(); j = rnd();
        x = Math.round(f.xu(u)); X = f.X(x);
        ok = true;
        ACTORS[f.side].forEach(function (ac) { if (Math.abs(X - ac[0]) < 1.25) ok = false; });
        kind = t < 0.5 ? 0 : t < 0.76 ? 1 : 2;
        y = Math.round((bedY(X) + (near ? 1 : -1) * bedT(X) * 1.02 + (near ? 0.012 + 0.012 * rnd() : -0.004 - 0.01 * rnd())) * H);
        a = (kind === 0 ? 0.045 + a * 0.04 : kind === 1 ? 0.07 + a * 0.04 : 0.1 + a * 0.06) * (near ? 1.3 : 1) * H;
        if (ok) e.shoots.push({ x: x, y: y, kind: kind, near: near, h: a, ph: j * TAU, arr: arrival(u, 0.03, !near, 0.5) + 0.05 + 0.05 * rnd(), lean: (rnd() - 0.5) * 0.5, n: 5 + Math.floor(rnd() * 4), d: X <= LIGHT_X ? 1 : -1 });   /* arr: the stage at which it starts to come up */
      }
    }
    /* Every shoot fully grown, each alone in its own tile of one atlas (tile tw x th at ax, ay;
       its foot stands at bx, by inside the tile). Shoots stand on whole pixels, so laying a
       finished tile is an exact copy. */
    var ax = 0, ay = 0, rowH = 0, aw = Math.max(96, W), g;
    e.shoots.forEach(function (sh) {
      sh.end = sh.arr + SHOOT_T;                                                  /* the stage at which it stands fully grown */
      sh.tip = (sh.kind === 0 ? 0 : sh.kind === 1 ? 0.4 : 0.6) * sh.lean * sh.h;  /* how far its tip leans from its foot */
      sh.tw = Math.ceil(sh.h * 1.8) + 8; sh.th = Math.ceil(sh.h * 1.25) + 8; sh.bx = Math.round(sh.tw / 2); sh.by = sh.th - 4;
      if (ax + sh.tw > aw) { ax = 0; ay += rowH; rowH = 0; }
      sh.ax = ax; sh.ay = ay; ax += sh.tw; if (sh.th > rowH) rowH = sh.th;
    });
    g = (e.atlas = e.canvas(aw, ay + rowH + 1)).getContext('2d');
    e.shoots.forEach(function (sh) {
      g.save(); g.beginPath(); g.rect(sh.ax, sh.ay, sh.tw, sh.th); g.clip();
      g.translate(sh.ax + sh.bx - sh.x, sh.ay + sh.by - sh.y);
      paintShoots(g, f.U, [sh]);
      g.restore();
    });
    /* the finished picture, which is also the last step: the lush land with every tile laid on it */
    g = (e.done = e.steps[RNSTEPS] = e.canvas(W, H)).getContext('2d');
    g.drawImage(e.lush, 0, 0); grownShoots(g, e, -1, 9);
    /* glints on the water: [u, offset across, phase, speed] */
    e.glints = new Float32Array(22 * 4);
    for (k = 0; k < 22; k++) { e.glints[k * 4] = rnd(); e.glints[k * 4 + 1] = (rnd() * 2 - 1) * 0.62; e.glints[k * 4 + 2] = rnd() * TAU; e.glints[k * 4 + 3] = 0.6 + rnd() * 1.5; }
    e.dash = sprite('dash', [236, 255, 240]); e.head = sprite('soft', [226, 255, 236]); e.bud = R.glow([214, 255, 170], 16); e.bloom = sprite('soft', [255, 240, 204]);
    e.sun = f.x(LIGHT_X) > -H && f.x(LIGHT_X) < W + H ? haloLayer(e, 0.62 * H, 0.44 * H, [255, 226, 160]) : null;
    buildActors(e, f, LUSH.oryx, LIGHT_X);
  }
  function renewStep(e, k) {
    var c = e.steps[k], g, s, im, d, arr, n, i, T, lut, v;
    if (c) return c;
    T = k / RNSTEPS * (1 + RN_SOFT); lut = new Uint8Array(256);
    for (v = 0; v < 256; v++) lut[v] = 255 * smooth((T - v / 255) / RN_SOFT);
    s = e.scratch.getContext('2d'); im = s.createImageData(e.f.W, e.f.H); d = im.data; arr = e.arr; n = arr.length;
    for (i = 0; i < n; i++) d[i * 4 + 3] = lut[arr[i]];
    s.globalCompositeOperation = 'source-over'; s.putImageData(im, 0, 0);
    s.globalCompositeOperation = 'source-in'; s.drawImage(e.lush, 0, 0);
    c = e.steps[k] = e.canvas(e.f.W, e.f.H); g = c.getContext('2d');
    g.drawImage(e.dry, 0, 0); g.drawImage(e.scratch, 0, 0);
    grownShoots(g, e, -1, T);                      /* with every shoot that stands by then */
    return c;
  }
  /* lays down the tile of every shoot that finished growing after stage T0 and by stage T1 */
  function grownShoots(ctx, e, T0, T1) {
    var list = e.shoots, i, sh;
    for (i = 0; i < list.length; i++) {
      sh = list[i];
      if (sh.end > T0 && sh.end <= T1) ctx.drawImage(e.atlas, sh.ax, sh.ay, sh.tw, sh.th, sh.x - sh.bx, sh.y - sh.by, sh.tw, sh.th);
    }
  }
  /* The shoots on their way up at stage T whose growth ends after T0 and by T1: the finished
     tile, rising and opening by being scaled from its foot, so it arrives at exactly the tile
     grownShoots lays. Their tips are noted for shootLights. */
  var tipBuf = new Float32Array(3 * 80), tipN = 0;
  function risingShoots(ctx, e, T, T0, T1) {
    var list = e.shoots, i, sh, gr, kx;
    for (i = 0; i < list.length; i++) {
      sh = list[i]; if (sh.arr >= T || sh.end <= T0 || sh.end > T1) continue;
      gr = (T - sh.arr) / SHOOT_T; gr = 1 - (1 - gr) * (1 - gr);                  /* quick at first, then it settles */
      kx = 0.4 + 0.6 * gr;
      ctx.drawImage(e.atlas, sh.ax, sh.ay, sh.tw, sh.th, sh.x - sh.bx * kx, sh.y - sh.by * gr, sh.tw * kx, sh.th * gr);
      if (gr < 0.97 && tipN < tipBuf.length) { tipBuf[tipN++] = sh.x + sh.tip * kx; tipBuf[tipN++] = sh.y - sh.h * gr; tipBuf[tipN++] = Math.sin(Math.PI * gr); }
    }
  }
  /* a point of light at the tip of every shoot that is rising */
  function shootLights(ctx, e) {
    var i, s = 3.2 * e.f.U;
    if (!tipN) return;
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < tipN; i += 3) { ctx.globalAlpha = 0.55 * tipBuf[i + 2]; ctx.drawImage(e.bud, tipBuf[i] - s, tipBuf[i + 1] - s, s * 2, s * 2); }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; tipN = 0;
  }
  /* Paints shoots fully grown (build time: the atlas). Three kinds, all slim tapering blades and
     leaves: a fan of grass, a sprout with two open leaves, a reed with a seed head. U is the
     pixel unit of the wing. */
  var SH = { stem: [34, 104, 56], stemNear: [14, 64, 38], hi: [190, 230, 124], leaf: [58, 140, 66], leafHi: [220, 244, 150] };
  /* one blade: a slim shape from a base of half-width hw, bending through (cx, cy), to a point */
  function blade(path, x, y, cx, cy, tx, ty, hw) {
    path.moveTo(x - hw, y); path.quadraticCurveTo(cx - hw * 0.7, cy, tx, ty); path.quadraticCurveTo(cx + hw * 0.7, cy, x + hw, y); path.closePath();
  }
  function paintShoots(g, U, list) {
    var stemFar = new Path2D(), stemNear = new Path2D(), stem, hi = new Path2D(), leaf = new Path2D(), leafHi = new Path2D(), i, s, h, x, y, j, a, len, tx, ty, rot, la, ll, ex, ey, nx, ny, mx, my, bw, sg, hw;
    for (i = 0; i < list.length; i++) {
      s = list[i]; h = s.h; x = s.x; y = s.y;
      stem = s.near ? stemNear : stemFar;          /* the near bank is darker and stronger: it is closer */
      hw = Math.max(0.45, (s.near ? 1.05 : 0.75) * U);
      if (s.kind === 0) {                          /* grass: a fan of blades */
        for (j = 0; j < s.n; j++) {
          a = (j / (s.n - 1) - 0.5) * 1.3 + Math.sin(s.ph + j * 1.7) * 0.14; len = h * (0.55 + 0.45 * Math.abs(Math.sin(s.ph * 3 + j * 2.1)));
          tx = x + Math.sin(a) * len; ty = y - Math.cos(a) * len;
          blade(stem, x + (j - s.n / 2) * 0.4 * U, y, x + Math.sin(a) * len * 0.2, y - Math.cos(a) * len * 0.75, tx, ty, hw);
          if (Math.sin(a) * s.d > -0.1) { hi.moveTo(x + Math.sin(a) * len * 0.5, y - Math.cos(a) * len * 0.62); hi.lineTo(tx, ty); }
        }
      } else if (s.kind === 1) {                   /* a sprout: a stem and two slim leaves open in a V */
        tx = x + s.lean * h * 0.4; ty = y - h * 0.5;
        blade(stem, x, y, x, y - h * 0.3, tx, ty, hw * 0.8);
        for (rot = -1; rot <= 1; rot += 2) {
          la = rot * 0.8 + s.lean * 0.3; ll = h * 0.56 * (rot > 0 ? 1 : 0.86);
          ex = tx + Math.sin(la) * ll; ey = ty - Math.cos(la) * ll; nx = Math.cos(la); ny = Math.sin(la); bw = ll * 0.2;
          mx = (tx + ex) / 2; my = (ty + ey) / 2;
          leaf.moveTo(tx, ty); leaf.quadraticCurveTo(mx + nx * bw, my + ny * bw, ex, ey); leaf.quadraticCurveTo(mx - nx * bw, my - ny * bw, tx, ty);
          sg = nx * s.d > 0 ? 1 : -1;                                             /* the half of the leaf that faces the light */
          leafHi.moveTo(tx, ty); leafHi.quadraticCurveTo(mx + sg * nx * bw, my + sg * ny * bw, ex, ey); leafHi.quadraticCurveTo(mx + sg * nx * bw * 0.3, my + sg * ny * bw * 0.3, tx, ty);
        }
      } else {                                     /* a reed: one tall stem with a seed head, two long blades beside it */
        tx = x + s.lean * h * 0.6; ty = y - h;
        blade(stem, x, y, x + s.lean * h * 0.05, y - h * 0.6, tx, ty, hw * 0.8);
        blade(stem, x, y, x - s.lean * h * 0.2, y - h * 0.45, x - s.lean * h * 0.8 - s.d * h * 0.14, y - h * 0.66, hw * 1.3);
        blade(stem, x, y, x + s.d * h * 0.1, y - h * 0.35, x + s.d * h * 0.32, y - h * 0.5, hw * 1.3);
        hi.moveTo(x + s.lean * h * 0.2 + s.d * 0.5 * U, y - h * 0.5); hi.lineTo(tx + s.d * 0.5 * U, ty);
        leafHi.moveTo(tx + h * 0.02, ty); leafHi.ellipse(tx, ty - h * 0.05, Math.max(0.5, h * 0.016), h * 0.085 + 0.3, s.lean * 0.5, 0, TAU);
      }
    }
    g.lineCap = 'round';
    g.fillStyle = rgba(SH.stem); g.fill(stemFar);
    g.fillStyle = rgba(SH.stemNear); g.fill(stemNear);
    g.fillStyle = rgba(SH.leaf); g.fill(leaf);
    g.fillStyle = rgba(SH.leafHi, 0.85); g.fill(leafHi);
    g.strokeStyle = rgba(SH.hi, 0.65); g.lineWidth = Math.max(0.45, 0.5 * U); g.stroke(hi);
  }
  function drawRenewal(ctx, W, H, side, time, tm, p, run) {
    var e = entry('renewal', side, W, H, buildRenewal), f = e.f, U = f.U, T = p * (1 + RN_SOFT), q, k, fr, Tk, Tn, gl = e.glints, i, u, X, x, y, a, s, uf, vis;
    if (p <= 0.003) ctx.drawImage(e.dry, 0, 0);
    else if (p >= 0.997) ctx.drawImage(e.done, 0, 0);
    else {
      /* Between step k and step k + 1. The next step already holds every shoot that stands by
         its stage Tn, so those go UNDER the cross-fade: the finished ones as they are, the ones
         still rising at their present size (the fade carries them to full size without a jump).
         Shoots that finish later rise on top. */
      q = p * RNSTEPS; k = Math.floor(q); fr = q - k;
      Tk = k / RNSTEPS * (1 + RN_SOFT); Tn = (k + 1) / RNSTEPS * (1 + RN_SOFT);
      ctx.drawImage(renewStep(e, k), 0, 0);
      grownShoots(ctx, e, Tk, T);
      tipN = 0; risingShoots(ctx, e, T, T, Tn);
      if (fr > 0.004) { ctx.globalAlpha = fr; ctx.drawImage(renewStep(e, k + 1), 0, 0); ctx.globalAlpha = 1; }
      risingShoots(ctx, e, T, Tn, 9);
      shootLights(ctx, e);
    }
    if (p > 0.003) {
      uf = (T - 0.04) * 1.08 / 0.5;                /* how far down the wadi the water has come, as distance from the tree */
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < gl.length; i += 4) {         /* glints ride the water outward */
        u = frac(gl[i] + tm * 0.014 * gl[i + 3]); if (u > uf) continue;
        x = f.xu(u); X = f.X(x);
        a = 0.5 + 0.5 * Math.sin(time * gl[i + 3] * 1.9 + gl[i + 2]); a = a * a * Math.min(1, (uf - u) * 8) * Math.min(1, u * 12); if (a < 0.03) continue;
        y = (bedY(X) + gl[i + 1] * bedT(X)) * H; s = (2.4 + 1.3 * gl[i + 3]) * U;
        ctx.globalAlpha = a * 0.9; ctx.drawImage(e.dash, x - s * 2, y - s * 0.5, s * 4, s);
      }
      if (uf > 0 && uf < 1.06) {                   /* the head of the water: a low bright tongue (not before it has entered: a negative alpha would be ignored and leave the last one standing) */
        x = f.xu(uf); X = f.X(x); y = bedY(X) * H; s = 8 * U; a = Math.min(1, uf * 10) * Math.min(1, (1.06 - uf) * 12);
        ctx.globalAlpha = 0.34 * a; ctx.drawImage(e.head, x - s * 2.2, y - s * 0.5, s * 4.4, s);
        ctx.globalAlpha = 0.5 * a; ctx.drawImage(e.dash, x - s, y - s * 0.25, s * 2, s * 0.5);
      }
      a = ramp(p, 0.55, 0.95);
      if (e.sun && a > 0.01) {                     /* the sunrise breathes once it has come */
        ctx.globalAlpha = a * (0.2 + 0.08 * Math.sin(time * 0.45)); ctx.drawImage(e.sun, Math.round(f.x(LIGHT_X) - e.sun.width / 2), Math.round(0.588 * H - e.sun.height / 2));
      }
      vis = ramp(p, 0.6, 0.88);
      a = ramp(p, 0.5, 0.68) * (1 - ramp(p, 0.7, 0.95));
      if (a > 0.01 && run <= 0) {                  /* the oryx return out of a soft bloom of light */
        for (i = 0; i < e.actors.length; i++) {
          x = f.x(e.actors[i].X); y = (LAND[2].y(e.actors[i].X) + e.actors[i].dv) * H - e.actors[i].hB * 0.55; s = e.actors[i].hB * 1.05;
          ctx.globalAlpha = 0.42 * a; ctx.drawImage(e.bloom, x - s, y - s * 0.8, s * 2, s * 1.6);
        }
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      drawActors(ctx, e, time, vis, run);
    }
  }

  /* ---- sky: deep blue, the land a silhouette, sparks drifting up toward the tree ---- */
  function drawSky(ctx, W, H, side, time, tm) {
    var e = entry('sky', side, W, H, function (e, f) {
      var rnd = R.rng(f.L ? 8101 : 8202), i, n = 40;
      paintLand((e.land = e.canvas(W, H)).getContext('2d'), f, DEEP);
      e.sp = new Float32Array(n * 6);              /* [u, cycle, phase, drift, sway, size] */
      for (i = 0; i < n; i++) { e.sp[i * 6] = rnd(); e.sp[i * 6 + 1] = 9 + rnd() * 11; e.sp[i * 6 + 2] = rnd(); e.sp[i * 6 + 3] = 0.05 + rnd() * 0.3; e.sp[i * 6 + 4] = rnd() * TAU; e.sp[i * 6 + 5] = rnd(); }
      e.dots = [cometSprite(pal.goldHi), cometSprite(pal.gold), cometSprite(pal.ember)];
      e.tw = twinklers(f, 18, 9292, 0.45);
    });
    var f = e.f, sp = e.sp, i, t, x, y, a, s, u, X;
    ctx.drawImage(e.land, 0, 0);
    drawTwinklers(ctx, e.tw, time, 0.65);
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < sp.length; i += 6) {
      t = frac(tm / sp[i + 1] + sp[i + 2]);
      u = sp[i]; X = f.X(f.xu(u));
      x = f.xu(u) + f.dir * sp[i + 3] * t * H + Math.sin(t * 9 + sp[i + 4]) * 0.014 * H;
      y = (LAND[2].y(X) + 0.02 - 1.0 * Math.pow(t, 0.92)) * H;
      a = Math.pow(Math.sin(Math.PI * t), 0.6) * (0.55 + 0.45 * Math.sin(time * (1.3 + sp[i + 5] * 2) + sp[i + 4] * 3));
      s = (2.3 + 3.8 * sp[i + 5] * sp[i + 5]) * f.U;
      ctx.globalAlpha = 0.95 * a; ctx.drawImage(e.dots[i / 6 % 3], x - s, y - s, s * 2, s * 7);        /* the spark and the wake below it */
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  /* ---- gold: the land washed in gold by the tree, willow light falling ---- */
  function drawGold(ctx, W, H, side, time, tm) {
    var e = entry('gold', side, W, H, function (e, f) {
      var rnd = R.rng(f.L ? 9101 : 9202), i, n = 34;
      paintLand((e.land = e.canvas(W, H)).getContext('2d'), f, GOLD);
      e.st = new Float32Array(n * 7);              /* [u, cycle, phase, start height, fall, droop, tail] */
      for (i = 0; i < n; i++) { e.st[i * 7] = Math.pow(rnd(), 1.35); e.st[i * 7 + 1] = 5.5 + rnd() * 5; e.st[i * 7 + 2] = rnd(); e.st[i * 7 + 3] = -0.14 + rnd() * 0.3; e.st[i * 7 + 4] = 0.5 + rnd() * 0.36; e.st[i * 7 + 5] = (rnd() - 0.4) * 0.16; e.st[i * 7 + 6] = 0.3 + rnd() * 0.3; }
      e.gl = new Float32Array(40 * 4);             /* glitter in the air: [u, v, phase, size] */
      for (i = 0; i < 40; i++) { e.gl[i * 4] = rnd(); e.gl[i * 4 + 1] = 0.06 + rnd() * 0.8; e.gl[i * 4 + 2] = rnd() * TAU; e.gl[i * 4 + 3] = rnd(); }
      e.streak = streakSprite(); e.warm = haloLayer(e, 0.95 * H, 0.6 * H, [255, 226, 160]);
    });
    var f = e.f, st = e.st, gl = e.gl, U = f.U, S = e.streak, i, t, x, y, a, len, fall, w = 4.6 * U, n = 0;
    ctx.drawImage(e.land, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.18 + 0.06 * Math.sin(time * 0.6);                                 /* the tree's gold breathing on the inner side */
    ctx.drawImage(e.warm, Math.round(f.inner - e.warm.width / 2), Math.round(0.7 * H - e.warm.height / 2));
    for (i = 0; i < st.length; i += 7) {
      t = frac(tm / st[i + 1] + st[i + 2]);
      fall = 1 - Math.pow(1 - t, 1.9);            /* quick at first, then it hangs */
      x = f.xu(st[i]) - f.dir * st[i + 5] * fall * H; y = (st[i + 3] + st[i + 4] * fall) * H;
      a = Math.min(1, t * 9) * Math.pow(1 - t, 0.8) * (0.75 + 0.25 * Math.sin(time * 7 + st[i + 2] * 40));
      len = st[i + 6] * H * (0.45 + 0.75 * (1 - t));
      ctx.globalAlpha = a; ctx.drawImage(S, x - w / 2, y - len + w / 2, w, len);          /* upright: the fall is nearly straight down */
    }
    ctx.globalCompositeOperation = 'source-over';
    for (i = 0; i < gl.length && n < DOTS; i += 4) {      /* glitter hanging in the air */
      a = 0.5 + 0.5 * Math.sin(time * (1.1 + gl[i + 3] * 2.2) + gl[i + 2]); a = a * a * a; if (a < 0.04) continue;
      dotX[n] = f.xu(gl[i]); dotY[n] = gl[i + 1] * H; dotA[n] = a; dotS[n] = (0.6 + 0.6 * gl[i + 3]) * U; n++;
    }
    dotN = n; flushDots(ctx, 'rgb(255,246,214)');
  }

  var DRAW = { neutral: drawNeutral, reception: drawReception, film: drawFilm, oasis: drawOasis, night: drawNight, roots: drawRoots, renewal: drawRenewal, sky: drawSky, gold: drawGold };
  var FLAT = { neutral: [16, 21, 38], reception: [70, 40, 18], film: [14, 26, 46], oasis: [120, 70, 60], night: [30, 50, 104], roots: [40, 14, 8], renewal: [60, 110, 80], sky: [8, 14, 44], gold: [170, 120, 50] };
  var broken = {};

  /* ================================================================== public */
  function paint(ctx, x, y, w, h, scene, time, o) {
    if (!ctx || !(w > 0) || !(h > 0)) return;
    o = o || {};
    var name = DRAW[scene] ? scene : 'neutral', side = o.side === 'R' ? 'R' : 'L';
    var p = o.progress == null ? 1 : clamp01(+o.progress || 0), run = clamp01(+o.run || 0), sx = 1, sy = 1, m, W, H, cap;
    time = +time || 0;
    if (ctx.getTransform) { m = ctx.getTransform(); sx = Math.sqrt(m.a * m.a + m.b * m.b) || 1; sy = Math.sqrt(m.c * m.c + m.d * m.d) || 1; }
    W = Math.round(w * sx); H = Math.round(h * sy);            /* layers are cached at the size they land on in device pixels */
    cap = Math.min(1, MAX_W / W); W = Math.round(W * cap); H = Math.round(H * cap);
    ctx.save();
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingEnabled = true;
    if (W < 24 || H < 10 || broken[name]) {                      /* too small to compose, or a scene that failed: its average colour */
      ctx.fillStyle = rgba(FLAT[name]); ctx.fillRect(x, y, w, h);
      ctx.restore(); return;
    }
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.translate(x, y); ctx.scale(w / W, h / H);
    if (storePx > BUDGET) trim();
    try {
      DRAW[name](ctx, W, H, side, time, R.prefs && R.prefs.reducedMotion ? 0 : time, p, run);
    } catch (err) {
      broken[name] = true;
      if (window.console) console.error('[roots] wings: scene "' + name + '" failed and is replaced by a plain wash', err);
    }
    ctx.restore();
  }

  R.Wings = {
    paint: paint,
    scenes: SCENES.slice(),
    clear: clearAll,
    info: function () { return { entries: Object.keys(store).length, pixels: storePx, budget: BUDGET, shapes: !!(R.shapes && R.shapes.oryxStanding) }; }
  };
})();
