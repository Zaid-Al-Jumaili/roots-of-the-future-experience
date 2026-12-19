/* Roots of the Future · chapter 2: the story
   Before any technology, where this comes from: old Al Ain in four threads (shade, water,
   seed, home). Each thread is one full-screen photograph that is quietly alive: a very slow
   push toward its subject and one light overlay, stepped through like slides.

   No words live here. The thread list is Roots.copy.story; the headline of a thread is the
   title of its shot in Zaid/shots.js and the line under it is that shot's narration.

   Review: ?thread=1..4 opens on that thread (first visit only): index.html?t=3&thread=2#story
   With ?t=<seconds> the camera is shown that many seconds into its 24-second push and the
   light at that second, so ?t=0 is the composed starting view and ?t=24 the end of the push. */
(function () {
  'use strict';
  var R = window.Roots, C = R.copy, App = R.App, S = C.story || {};

  var IW = 832, IH = 466;              /* every coordinate below is in pixels of the 832 x 466 pictures */
  var PUSH = 24;                       /* seconds of the slow push */
  var BAND = { centre: 0.33, height: 0.42, maxZoom: 1.9 };   /* the picture window on tall phones */
  var EDGE = 0.13;                     /* share of that window over which the picture fades, top and bottom */
  var THUMB = 1.6;                     /* width / height of a selector thumbnail (see ch-story.css) */
  var BOW = 0.32;                      /* seconds the old light takes to bow out before the picture turns */
  var TAU = Math.PI * 2;
  var pal = R.pal;
  /* colours for light that brightens what is already in the picture (drawn with 'color-dodge'):
     dark stays dark, lit veins and fur flare. Kept well under white, or dodge turns into plain glow. */
  var WARM = [186, 150, 88], COOL = [140, 158, 186];

  /* ---------- where things are in the pictures (measured; used when Roots.shapes has no entry) ---------- */
  var GLINTS = [[422, 369], [459, 125], [306, 176], [316, 320], [755, 236], [778, 267], [740, 273], [482, 322], [702, 168],
    [554, 260], [580, 160], [647, 153], [721, 385], [666, 92], [497, 64], [692, 113], [466, 263], [464, 56], [394, 77],
    [475, 111], [417, 412], [317, 202], [307, 107], [540, 227], [530, 61], [731, 365], [404, 45], [742, 145], [336, 273],
    [579, 186], [776, 334], [772, 315], [532, 126], [558, 139], [312, 260], [386, 392], [619, 275], [340, 57], [590, 267],
    [654, 219], [280, 93], [594, 201], [599, 53], [294, 132], [434, 297], [229, 85], [632, 227], [326, 153], [435, 347], [455, 326]];
  var BRANCH = [[0, 170], [26, 153], [52, 138], [78, 125], [104, 116], [128, 110], [152, 104], [178, 97], [204, 90], [230, 84],
    [256, 78], [280, 73], [305, 69], [335, 70], [365, 72], [395, 77], [425, 86], [452, 98], [470, 110], [481, 121], [500, 128],
    [520, 133], [545, 146], [575, 160], [590, 181], [600, 203]];
  var WATER = [[412, 292], [450, 290], [480, 312], [510, 342], [537, 370], [555, 395], [575, 415], [602, 445], [622, 466],
    [297, 466], [305, 455], [327, 430], [347, 405], [365, 382], [377, 365], [392, 342], [405, 315]];
  var SUN = [444, 171], HORIZON = 277;
  var SEED = [[359, 200], [366, 183], [385, 171], [410, 165], [440, 164], [468, 170], [495, 184], [518, 205], [535, 228],
    [545, 251], [536, 262], [510, 267], [480, 268], [450, 266], [420, 258], [392, 245], [372, 228], [361, 212]];
  var RINGS_SEEN = [[459.5, 277, 144.5, 37], [459, 282, 188, 45], [439, 288, 247, 63], [419, 300, 329, 76]];   /* the rings etched in the glass, as ellipses [cx, cy, rx, ry] */
  var MOON = [706.7, 47.8, 20];
  var ORYX = [[306, 344], [316, 322], [322, 302], [324, 296], [328, 280], [336, 272], [349, 258], [370, 244], [394, 241],
    [452, 244], [478, 233], [494, 229], [516, 227], [526, 224], [533, 208], [530, 202], [512, 191], [502, 174], [503, 168],
    [520, 173], [534, 184], [540, 185], [568, 187], [568, 184], [572, 181], [594, 165], [600, 166], [595, 184], [582, 192],
    [573, 204], [568, 240], [568, 250], [565, 264], [559, 286], [554, 294], [551, 306], [542, 318], [534, 335], [520, 362],
    [515, 370], [515, 382], [508, 402], [509, 432], [516, 440], [498, 439], [495, 430], [500, 398], [499, 388], [497, 386],
    [491, 402], [489, 422], [492, 434], [490, 441], [479, 436], [481, 402], [482, 384], [483, 370], [482, 350], [482, 342],
    [448, 351], [428, 352], [420, 354], [406, 345], [392, 354], [373, 382], [374, 420], [378, 434], [366, 434], [361, 416],
    [354, 380], [358, 370], [367, 352], [365, 348], [348, 370], [331, 418], [332, 432], [322, 431], [320, 400], [312, 390], [311, 356]];
  var HORN_FEET = [[541.5, 187], [561, 187]];
  var MOTES = [[232, 250], [262, 304], [286, 226], [246, 334], [298, 270], [372, 222], [446, 213]];

  /* ---------- the camera of each thread ----------
     side: wide screens, type on the right. band: tall phones, picture in a window above the type.
     A view says which picture point (s) sits at which share of the frame (at: 0,0 top left) and
     how close (zoom); the push travels from one to the other. keep: a picture point that has to stay
     inside a part of the frame (x and y ranges, as shares) whatever the shape of the screen.
     thumb: [x, y, zoom] of the crop. */
  var LOOKS = {
    shade: {
      side: { from: { zoom: 1.1, s: [360, 250], at: [0.36, 0.52] }, to: { zoom: 1.22, s: [372, 252], at: [0.35, 0.52] } },
      band: { from: { zoom: 1, s: [372, 250], at: [0.5, 0.5] }, to: { zoom: 1.12, s: [372, 250], at: [0.5, 0.5] } },
      thumb: [365, 250, 1.45]
    },
    water: {
      side: { from: { zoom: 1.16, s: [443, 250], at: [0.42, 0.44] }, to: { zoom: 1.3, s: [440, 262], at: [0.42, 0.46] } },
      band: { from: { zoom: 1, s: [445, 240], at: [0.5, 0.5] }, to: { zoom: 1.12, s: [440, 262], at: [0.5, 0.52] } },
      thumb: [440, 300, 1.5]
    },
    seed: {
      side: { from: { zoom: 1.3, s: [452, 222], at: [0.4, 0.47] }, to: { zoom: 1.46, s: [452, 222], at: [0.4, 0.48] } },
      band: { from: { zoom: 1, s: [452, 228], at: [0.5, 0.5] }, to: { zoom: 1.15, s: [452, 228], at: [0.5, 0.5] } },
      thumb: [452, 228, 2]
    },
    home: {
      side: { from: { zoom: 1.3, s: [551, 214], at: [0.56, 0.6] }, to: { zoom: 1.42, s: [551, 214], at: [0.52, 0.645] },
        keep: { s: [706.7, 47.8], x: [0.66, 0.83], y: [0.13, 0.3] } },   /* the moon stays in its corner, clear of the top bar */
      band: { from: { zoom: 1, s: [505, 233], at: [0.5, 0.5] }, to: { zoom: 1, s: [530, 233], at: [0.5, 0.5] } },
      thumb: [575, 150, 1.6]
    },
    plain: {
      side: { from: { zoom: 1.04, s: [416, 233], at: [0.4, 0.5] }, to: { zoom: 1.12, s: [416, 233], at: [0.4, 0.5] } },
      band: { from: { zoom: 1, s: [416, 233], at: [0.5, 0.5] }, to: { zoom: 1.08, s: [416, 233], at: [0.5, 0.5] } },
      thumb: [416, 233, 1.2]
    }
  };

  var el, col, typeEl, titleEl, lineEl, picker, liveEl;
  var threads = [], index = 0, active = false, band = false, boost = 1, vw = 1, vh = 1;
  var startAt = 0, leftAt = null, applied = null, shown = -1, seq = 0, turnTimer = 0, tidyTimer = 0, liveTimer = 0;
  var wanted = R.params.has('thread') ? parseInt(R.params.get('thread'), 10) - 1 : null;
  var mask = null;                     /* the picture window of a tall phone in canvas pixels, while a light is drawn */

  /* ---------- reading Roots.shapes safely (it may be missing, or still be filling up) ---------- */
  function shapesOf(n) { try { return (R.shapes && R.shapes.stills && R.shapes.stills[n]) || {}; } catch (e) { return {}; } }
  function isPoint(p) { return Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && isFinite(p[0]) && isFinite(p[1]); }
  function point(a, n) { return isPoint(a) && a.length >= (n || 2) ? a : null; }
  /* a list of points, or the longest of a list of such lists; null when it has fewer than min points */
  function polyline(a, min) {
    if (!Array.isArray(a) || !a.length) return null;
    if (!isPoint(a[0])) {
      var best = null;
      a.forEach(function (p) { if (Array.isArray(p) && isPoint(p[0]) && (!best || p.length > best.length)) best = p; });
      a = best;
    }
    return a && a.length >= (min || 2) && a.every(isPoint) ? a : null;
  }

  /* ---------- small geometry ---------- */
  /* a polyline with running lengths, so a point can be found by its share of the way along */
  function pathOf(p) {
    var len = [0], i;
    for (i = 1; i < p.length; i++) len.push(len[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    return { p: p, len: len, total: len[len.length - 1] || 1 };
  }
  function along(P, s, out) {
    var d = R.clamp01(s) * P.total, i = 1, n = P.len.length - 1;
    while (i < n && P.len[i] < d) i++;
    var a = P.p[i - 1], b = P.p[i], f = (d - P.len[i - 1]) / ((P.len[i] - P.len[i - 1]) || 1);
    out[0] = a[0] + (b[0] - a[0]) * f; out[1] = a[1] + (b[1] - a[1]) * f;
    return out;
  }
  /* the share of the way along at which the path passes nearest to (x, y), and that distance */
  function nearest(P, x, y) {
    var best = Infinity, at = 0, i, a, b, dx, dy, l2, f, d;
    for (i = 1; i < P.p.length; i++) {
      a = P.p[i - 1]; b = P.p[i]; dx = b[0] - a[0]; dy = b[1] - a[1]; l2 = dx * dx + dy * dy || 1;
      f = R.clamp01(((x - a[0]) * dx + (y - a[1]) * dy) / l2);
      d = Math.hypot(x - a[0] - dx * f, y - a[1] - dy * f);
      if (d < best) { best = d; at = (P.len[i - 1] + Math.sqrt(l2) * f) / P.total; }
    }
    return { s: at, dist: best };
  }
  /* left and right edge of a shape on every few rows, so particles can stay inside it */
  function rowsOf(poly, step) {
    var y0 = Infinity, y1 = -Infinity, rows = [], y, i, a, b, x, l, r;
    poly.forEach(function (p) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    for (y = y0; y <= y1 + 0.001; y += step) {
      l = Infinity; r = -Infinity;
      for (i = 0; i < poly.length; i++) {
        a = poly[i]; b = poly[(i + 1) % poly.length];
        if (a[1] === b[1] || Math.min(a[1], b[1]) > y || Math.max(a[1], b[1]) < y) continue;
        x = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
        l = Math.min(l, x); r = Math.max(r, x);
      }
      if (l < r) rows.push([y, l, r]);
    }
    return rows.length > 1 ? { rows: rows, y0: rows[0][0], y1: rows[rows.length - 1][0], step: step } : null;
  }
  function edges(T, y, out) {
    var f = R.clamp((y - T.y0) / T.step, 0, T.rows.length - 1), i = Math.min(T.rows.length - 2, Math.floor(f)), k = f - i;
    var a = T.rows[i], b = T.rows[i + 1];
    out[0] = a[1] + (b[1] - a[1]) * k; out[1] = a[2] + (b[2] - a[2]) * k;
    return out;
  }
  /* for a closed shape: the outward direction at every corner (shapes are clockwise on screen, or not) */
  function normals(poly) {
    var n = poly.length, area = 0, out = [], i, a, b, l, cw;
    for (i = 0; i < n; i++) { a = poly[i]; b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    cw = area >= 0 ? 1 : -1;
    for (i = 0; i < n; i++) {
      a = poly[(i + n - 1) % n]; b = poly[(i + 1) % n]; l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      out.push([cw * (b[1] - a[1]) / l, -cw * (b[0] - a[0]) / l]);
    }
    return out;
  }
  function trace(g, pts, ox, oy, k, close) {
    g.moveTo(ox + pts[0][0] * k, oy + pts[0][1] * k);
    for (var i = 1; i < pts.length; i++) g.lineTo(ox + pts[i][0] * k, oy + pts[i][1] * k);
    if (close) g.closePath();
  }
  function wave(v) { return 0.5 + 0.5 * Math.sin(v); }
  function frac(v) { return v - Math.floor(v); }

  /* ---------- drawing light ----------
     Two kinds. Glow is added on top (the canvas arrives set to 'lighter'): sparks, haloes, motes.
     Lift brightens what the picture already shows ('color-dodge'): dark stays dark, lit veins,
     etched rings and fur flare. Lift needs the finished picture under it, so it waits for a
     dissolve to end and bows out before the next one starts; and it is painted small, in picture
     pixels, then laid over the picture in a single draw (many dodge draws, or any dodge path,
     can bring a graphics card to its knees).
     On a tall phone the picture fades toward the top and bottom of its window and light has to
     fade with it: mask holds that window while a light is drawn (null on wide screens). */
  function fadeAt(py) {
    var u = (py - mask.y0) / (mask.y1 - mask.y0);
    return R.clamp01(u / EDGE) * R.clamp01((1 - u) / EDGE);
  }
  /* one soft light: sprite centred on image point (x, y), half-size rx by ry in image pixels */
  function spot(g, spr, ox, oy, k, x, y, rx, ry, a) {
    if (mask) a *= fadeAt(oy + y * k);
    if (!(a > 0.003)) return;
    g.globalAlpha = a > 1 ? 1 : a;
    g.drawImage(spr, ox + (x - rx) * k, oy + (y - ry) * k, rx * 2 * k, ry * 2 * k);
  }
  /* a round patch of one colour, falling smoothly to nothing at its rim; with hole (a share of the
     radius) the middle stays clear, so a halo does not wash out the disc it surrounds */
  function patch(rgb, size, hole) {
    var c = document.createElement('canvas'), r = size / 2, g, gr, i, t;
    c.width = c.height = size;
    g = c.getContext('2d'); gr = g.createRadialGradient(r, r, 0, r, r, r);
    if (hole) { gr.addColorStop(0, R.rgba(rgb, 0)); gr.addColorStop(hole * 0.8, R.rgba(rgb, 0)); }
    for (i = 0; i <= 8; i++) {
      t = i / 8;
      if (hole) gr.addColorStop(hole * 1.12 + (1 - hole * 1.12) * t, R.rgba(rgb, Math.pow(1 - t, 2.3)));
      else gr.addColorStop(t, R.rgba(rgb, 0.5 + 0.5 * Math.cos(Math.PI * t)));
    }
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return c;
  }
  /* a small sheet the size of the picture (s sheet pixels per picture pixel) to paint lift on */
  function sheetOf(s) {
    var c = document.createElement('canvas');
    c.width = Math.round(IW * s); c.height = Math.round(IH * s);
    return { c: c, g: c.getContext('2d'), s: s, x0: 0, y0: 0, x1: 0, y1: 0 };
  }
  function wipe(L) {
    var g = L.g;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.clearRect(0, 0, L.c.width, L.c.height);
    L.x0 = L.y0 = Infinity; L.x1 = L.y1 = -Infinity;      /* the part painted so far, in picture pixels */
    return g;
  }
  function mark(L, x0, y0, x1, y1) {
    if (x0 < L.x0) L.x0 = x0;
    if (y0 < L.y0) L.y0 = y0;
    if (x1 > L.x1) L.x1 = x1;
    if (y1 > L.y1) L.y1 = y1;
  }
  function dab(L, spr, x, y, r, a) {
    if (!(a > 0.003)) return;
    L.g.globalAlpha = a > 1 ? 1 : a;
    L.g.drawImage(spr, (x - r) * L.s, (y - r) * L.s, r * 2 * L.s, r * 2 * L.s);
    mark(L, x - r, y - r, x + r, y + r);
  }
  /* lay the painted part of the sheet over the picture: as lift, and (glow > 0) once more as plain light */
  function lay(L, g, ox, oy, k, lift, glow) {
    var s = L.s, x0 = Math.max(0, Math.floor(L.x0 * s)), y0 = Math.max(0, Math.floor(L.y0 * s));
    var w = Math.min(L.c.width, Math.ceil(L.x1 * s)) - x0, h = Math.min(L.c.height, Math.ceil(L.y1 * s)) - y0;
    if (!(w > 0 && h > 0)) return;
    if (mask) {
      var lg = L.g, gr = lg.createLinearGradient(0, (mask.y0 - oy) / k * s, 0, (mask.y1 - oy) / k * s);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(EDGE, 'rgba(0,0,0,1)'); gr.addColorStop(1 - EDGE, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'destination-in'; lg.globalAlpha = 1; lg.fillStyle = gr;
      lg.fillRect(0, 0, L.c.width, L.c.height);
    }
    var dx = ox + x0 / s * k, dy = oy + y0 / s * k, dw = w / s * k, dh = h / s * k;
    g.globalCompositeOperation = 'color-dodge'; g.globalAlpha = R.clamp01(lift);
    g.drawImage(L.c, x0, y0, w, h, dx, dy, dw, dh);
    g.globalCompositeOperation = 'lighter';
    if (glow > 0.003) { g.globalAlpha = R.clamp01(glow); g.drawImage(L.c, x0, y0, w, h, dx, dy, dw, dh); }
  }

  /* ---------- the four lights ----------
     Each is built once and returns draw(g, ox, oy, k, t, glow, lift): light at second t, where an
     image pixel (x, y) is at canvas pixel (ox + x k, oy + y k); glow and lift are 0..1.
     Closed-form in t: nothing is stored. draw.calm is the second shown, unmoving, when motion is reduced. */

  /* shade: a slow warm breath travels out along the branch and through the leaves; glints twinkle on the veins */
  function shadeLight() {
    var d = shapesOf(5), branch = pathOf(polyline(d.branch, 6) || BRANCH), rnd = R.rng(505), tmp = [0, 0];
    var glints = (polyline(d.glints, 12) || GLINTS).slice(0, 64).map(function (p) {
      var n = nearest(branch, p[0], p[1]);
      return { x: p[0], y: p[1], at: n.s + n.dist / branch.total * 0.9, ph: rnd() * TAU, sp: 0.45 + rnd() * 0.8, sz: 0.8 + rnd() * 0.5 };
    });
    var breath = patch(WARM, 96), gold = R.glow(pal.goldHi, 64), core = R.glow(pal.ink, 32), sheet = sheetOf(0.5);
    var CYCLE = 17, TRAVEL = 13;
    function draw(g, ox, oy, k, t, glow, lift) {
      var head = -0.14 + 1.8 * Math.min(1, frac(t / CYCLE) * CYCLE / TRAVEL), i, j, s, w, e, q, a;
      if (lift > 0) {
        wipe(sheet);
        for (j = 0; j < 7; j++) {                           /* along the branch */
          s = head - j * 0.04;
          if (s <= 0 || s >= 1) continue;
          w = Math.pow(1 - j / 7, 1.5); e = R.smooth(s / 0.07) * (1 - R.smooth((s - 0.9) / 0.1));
          along(branch, s, tmp);
          dab(sheet, breath, tmp[0], tmp[1], R.lerp(50, 30, s), 0.3 * w * e);
        }
        for (i = 0; i < glints.length; i++) {               /* and out through the leaves */
          q = glints[i];
          w = (q.at - head) / 0.15; w = Math.exp(-w * w);
          if (w > 0.03) dab(sheet, breath, q.x, q.y, 58, 0.2 * w);
        }
        lay(sheet, g, ox, oy, k, lift, 0);
      }
      for (i = 0; i < glints.length; i++) {
        q = glints[i];
        w = (q.at - head) / 0.12; w = Math.exp(-w * w);
        a = glow * (0.16 * Math.pow(wave(t * q.sp + q.ph), 4) + 0.7 * w);
        if (a < 0.01) continue;
        s = (4.5 + 4 * w) * q.sz;
        spot(g, gold, ox, oy, k, q.x, q.y, s, s, a * 0.8);
        spot(g, core, ox, oy, k, q.x, q.y, 1.7 * q.sz, 1.7 * q.sz, a);
      }
    }
    draw.calm = 5.6;
    return draw;
  }

  /* water: sun glitter drifts down the channel toward the viewer, and the low sun breathes */
  function waterLight() {
    var d = shapesOf(6), T = rowsOf(polyline(d.water, 4) || WATER, 6) || rowsOf(WATER, 6), sun = point(d.sun) || SUN;
    var van = point(d.vanishing), yv = Math.min(van ? van[1] : HORIZON, T.y0 - 12);
    var far = T.y0 - yv, c = far / (T.y1 - yv), rnd = R.rng(606), e2 = [0, 0], parts = [], i;
    for (i = 0; i < 84; i++) {
      parts.push({ lane: (rnd() + rnd() + rnd() - 1.5) / 1.5, ph: rnd(), sp: 0.82 + rnd() * 0.36, w: 2.1 + rnd() * 2.8, th: rnd() * TAU, sz: 0.7 + rnd() * 0.7 });
    }
    var gold = R.glow(pal.goldHi, 64), white = R.glow(pal.ink, 32), amber = R.glow(pal.amber, 128), hi = R.glow(pal.goldHi, 128);
    var DRIFT = 27;
    function draw(g, ox, oy, k, t, glow) {
      var b = wave(t * 0.42), p, u, y, near, x, hw, w, a, axis;
      spot(g, amber, ox, oy, k, sun[0], sun[1], 128 + 14 * b, 128 + 14 * b, glow * (0.1 + 0.1 * b));
      spot(g, hi, ox, oy, k, sun[0], sun[1], 44, 44, glow * (0.1 + 0.14 * b));
      spot(g, hi, ox, oy, k, sun[0] - 4, T.y0 + 22, 20, 50, glow * (0.05 + 0.07 * b));   /* its path on the far water */
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        u = frac(t / DRIFT * p.sp + p.ph);
        y = yv + far / (1 - u * (1 - c));                    /* steady speed on the water, seen in perspective */
        near = (y - T.y0) / (T.y1 - T.y0);
        a = glow * (0.72 + 0.28 * b) * R.smooth(u / 0.05) * (1 - R.smooth((near - 0.84) / 0.16)) *
          Math.pow(wave(t * p.w + p.th), 6) * (0.3 + 0.7 * Math.exp(-p.lane * p.lane * 2.4));
        if (a < 0.012) continue;
        edges(T, y, e2);
        axis = R.clamp(sun[0] - 6 + 15 * near, e2[0] + 2, e2[1] - 2);
        hw = Math.min(axis - e2[0], e2[1] - axis) * 0.94;
        x = axis + p.lane * hw;
        w = (2.4 + 15 * near) * p.sz;
        spot(g, gold, ox, oy, k, x, y, w, Math.max(1.1, w * 0.26), a);
        spot(g, white, ox, oy, k, x, y, w * 0.42, Math.max(0.7, w * 0.11), a * 0.9);
      }
    }
    draw.calm = 8;
    return draw;
  }

  /* seed: slow rings of light leave the seed across the glass, each one answered by a glint on the seed */
  /* usable ring ellipses [cx, cy, rx, ry], narrowest first; null when there are fewer than two */
  function ringsOf(a) {
    if (!Array.isArray(a)) return null;
    var out = a.filter(function (e) {
      return Array.isArray(e) && e.length >= 4 && e[2] > 0 && e[3] > 0 && e.slice(0, 4).every(function (v) { return typeof v === 'number' && isFinite(v); });
    }).sort(function (p, q) { return p[2] - q[2]; });
    return out.length >= 2 ? out : null;
  }
  /* the ellipse that a circle of half-width rx on the glass makes in the picture, read off the etched
     rings: out = [cx, cy, ry]. Narrower than the first ring it keeps that ring's centre and shape;
     wider than the last it carries on in a straight line. */
  function ringAt(fit, rx, out) {
    var n = fit.length, i = 1, a = fit[0], b, f;
    if (rx <= a[2]) { out[0] = a[0]; out[1] = a[1]; out[2] = a[3] * rx / a[2]; return out; }
    while (i < n - 1 && fit[i][2] < rx) i++;
    a = fit[i - 1]; b = fit[i]; f = (rx - a[2]) / ((b[2] - a[2]) || 1);
    out[0] = a[0] + (b[0] - a[0]) * f; out[1] = a[1] + (b[1] - a[1]) * f; out[2] = Math.max(1, a[3] + (b[3] - a[3]) * f);
    return out;
  }
  function seedLight() {
    var d = shapesOf(4), outline = polyline(d.seedOutline, 8) || SEED, fit = ringsOf(d.ringEllipses) || RINGS_SEEN;
    var c = point(d.ringCentre) || [fit[0][0], fit[0][1]], e = [0, 0, 0];
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    outline.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    var glint = [x0 + (x1 - x0) * 0.64, y0 + (y1 - y0) * 0.35], tip = [x0 + (x1 - x0) * 0.965, y0 + (y1 - y0) * 0.79];
    var hi = R.glow(pal.goldHi, 128), core = R.glow(pal.ink, 48), amber = patch(pal.amber, 128), sheet = sheetOf(0.5);
    var RINGS = 3, LIFE = 13.5, STEPS = [1, 0.84, 0.68, 0.53, 0.39, 0.26, 0.14];
    function draw(g, ox, oy, k, t, glow, lift) {
      var j, i, u, rx, A, lg, lw, sq;
      var since = frac(t * RINGS / LIFE) * LIFE / RINGS, pulse = Math.exp(-since / 1.3) * (1 - Math.exp(-since / 0.18));
      spot(g, amber, ox, oy, k, c[0], c[1] - 6, 150, 40, glow * 0.12 * pulse);            /* the glass warms under the seed */
      if (lift > 0) {                                       /* the etched rings flare as each wave crosses them */
        lg = wipe(sheet);
        lg.save();
        lg.scale(sheet.s, sheet.s);
        lg.beginPath(); lg.rect(0, 0, IW, IH); trace(lg, outline, 0, 0, 1, true);
        lg.clip('evenodd');                                 /* the waves pass behind the seed */
        for (j = 0; j < RINGS; j++) {
          u = frac(t / LIFE + j / RINGS);
          A = R.smooth(u / 0.12) * Math.pow(1 - u, 1.4);
          if (A < 0.006) continue;
          rx = 60 + 520 * (1 - Math.pow(1 - u, 1.5));       /* they slow as they spread */
          ringAt(fit, rx, e);
          sq = e[2] / rx; lw = 44 + 76 * u;                 /* a band lying on the glass: thin where it runs toward and away from us */
          lg.save();
          lg.translate(e[0], e[1]); lg.scale(1, sq);
          lg.beginPath(); lg.arc(0, 0, rx, 0, TAU);
          lg.strokeStyle = R.rgba(WARM, 0.085 * A);
          for (i = 0; i < STEPS.length; i++) { lg.lineWidth = lw * STEPS[i]; lg.stroke(); }
          lg.restore();
          mark(sheet, e[0] - rx - lw / 2, e[1] - (rx + lw / 2) * sq, e[0] + rx + lw / 2, e[1] + (rx + lw / 2) * sq);
        }
        lg.restore();
        lay(sheet, g, ox, oy, k, lift, 0.16 * lift);
      }
      spot(g, hi, ox, oy, k, glint[0], glint[1], 20 + 10 * pulse, 20 + 10 * pulse, glow * (0.08 + 0.32 * pulse));
      spot(g, core, ox, oy, k, glint[0], glint[1], 5, 5, glow * (0.12 + 0.46 * pulse));
      spot(g, hi, ox, oy, k, tip[0], tip[1], 9, 9, glow * (0.08 + 0.26 * pulse));
    }
    draw.calm = 2.2;
    return draw;
  }

  /* home: the moon's halo breathes, a few motes drift, and the faintest rim of moonlight sits on the oryx */
  function homeLight() {
    var d = shapesOf(7), moon = point(d.moon, 3) || MOON, body = polyline(d.oryxOutline, 40) || ORYX, rnd = R.rng(707), i;
    var feet = HORN_FEET;
    if (Array.isArray(d.oryxHorns) && d.oryxHorns.length && d.oryxHorns.every(function (h) { return polyline(h); })) feet = d.oryxHorns.map(function (h) { return h[0]; });
    var halo = patch(pal.moon, 256, 1 / 5.4), warm = R.glow([255, 226, 170], 48), dot = R.glow(pal.ink, 24), rim = rimOf(body, moon, feet);
    var motes = MOTES.map(function (p) {
      return { x: p[0], y: p[1], ax: 9 + rnd() * 12, ay: 5 + rnd() * 7, wx: TAU / (23 + rnd() * 18), wy: TAU / (17 + rnd() * 16),
        wb: TAU / (7 + rnd() * 6), p1: rnd() * TAU, p2: rnd() * TAU, p3: rnd() * TAU, sz: 0.8 + rnd() * 0.5 };
    });
    function draw(g, ox, oy, k, t, glow, lift) {
      var b = wave(t * 0.33), q, a, x, y, r = moon[2] * (5.2 + 0.5 * b);
      spot(g, halo, ox, oy, k, moon[0], moon[1], r, r, glow * (0.2 + 0.2 * b));
      if (lift > 0 && rim) {
        g.globalCompositeOperation = 'color-dodge';
        g.globalAlpha = lift * (0.32 + 0.3 * b);
        g.drawImage(rim.c, ox + rim.x * k, oy + rim.y * k, rim.w * k, rim.h * k);
        g.globalCompositeOperation = 'lighter';
      }
      for (i = 0; i < motes.length; i++) {
        q = motes[i];
        a = glow * 0.5 * Math.pow(wave(t * q.wb + q.p3), 2);
        if (a < 0.01) continue;
        x = q.x + q.ax * Math.sin(t * q.wx + q.p1); y = q.y + q.ay * Math.sin(t * q.wy + q.p2);
        spot(g, warm, ox, oy, k, x, y, 5.5 * q.sz, 5.5 * q.sz, a * 0.75);
        spot(g, dot, ox, oy, k, x, y, 1.3 * q.sz, 1.3 * q.sz, a);
      }
    }
    draw.calm = 4.8;
    return draw;
  }
  /* the rim, drawn once: the stretches of the animal's outline that face the moon, deepest where
     they face it most, falling off smoothly inward, and kept inside a slightly smaller copy of the
     animal so that nothing lands on the sky. Only lines are drawn here, never the picture. */
  function rimOf(body, moon, feet) {
    var n = body.length, nrm = normals(body), inner = [], facing = [], S = 2, PAD = 4, i, j, m, l, run, runs;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (i = 0; i < n; i++) {
      x0 = Math.min(x0, body[i][0]); y0 = Math.min(y0, body[i][1]); x1 = Math.max(x1, body[i][0]); y1 = Math.max(y1, body[i][1]);
      inner.push([body[i][0] - nrm[i][0] * 3, body[i][1] - nrm[i][1] * 3]);
      m = [moon[0] - body[i][0], moon[1] - body[i][1]]; l = Math.hypot(m[0], m[1]) || 1;
      l = (nrm[i][0] * m[0] + nrm[i][1] * m[1]) / l;
      for (j = 0; j < feet.length; j++) if (Math.hypot(body[i][0] - feet[j][0], body[i][1] - feet[j][1]) < 16) l = 0;   /* not across the brow, where the horns stand */
      facing.push(l);
    }
    x0 -= PAD; y0 -= PAD; x1 += PAD; y1 += PAD;
    var c = document.createElement('canvas'), g;
    c.width = Math.ceil((x1 - x0) * S); c.height = Math.ceil((y1 - y0) * S);
    g = c.getContext('2d');
    g.beginPath(); trace(g, inner, -x0 * S, -y0 * S, S, true); g.clip();
    g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = R.rgba(COOL, 1); g.globalAlpha = 0.06;
    [0.1, 0.3, 0.5, 0.7].forEach(function (level) {
      runs = []; run = [];
      for (i = 0; i <= n; i++) {
        if (i < n && facing[i] >= level) { run.push(body[i]); continue; }
        if (run.length > 1) runs.push(run);
        run = [];
      }
      if (!runs.length) return;
      g.beginPath();
      runs.forEach(function (p) { trace(g, p, -x0 * S, -y0 * S, S, false); });
      for (j = 0; j < 9; j++) { g.lineWidth = (7 + j * 2) * S; g.stroke(); }
    });
    return { c: c, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  var LIGHTS = { shade: shadeLight, water: waterLight, seed: seedLight, home: homeLight };

  /* the overlay handed to the picture canvas for one thread */
  function lightFor(th) {
    var make = LIGHTS[th.key], draw = null;
    if (!make) return null;
    try { draw = make(); } catch (e) { draw = null; }
    if (!draw) return null;
    return function (g, toScreen, time, k, fade) {
      var glow = presence(time);
      if (glow <= 0) return;
      var o = toScreen(0, 0), W = g.canvas.width, H = g.canvas.height;
      mask = null;
      if (H > W * 1.15) {                                   /* the window the picture canvas keeps on a tall phone */
        var bh = IH * (W / IW) * R.clamp((H * BAND.height) / (IH * (W / IW)), 1, BAND.maxZoom), y0 = Math.max(0, H * BAND.centre - bh / 2);
        mask = { y0: y0, y1: Math.min(H, y0 + bh) };
      }
      g.imageSmoothingQuality = 'low';                      /* soft light needs no more, and software canvases pay dearly for 'high' */
      try { draw(g, o[0], o[1], k, R.prefs.reducedMotion ? draw.calm : time, glow, glow * liftOf(th, time, fade)); } finally { mask = null; }
    };
  }
  /* all light lets go of the picture by itself once the chapter has been left */
  function presence(time) {
    if (active || leftAt == null) return 1;
    if (R.frozenTime != null || R.prefs.reducedMotion) return 0;
    return 1 - R.smooth((time - leftAt) / 0.9);
  }
  /* lift needs the finished picture under it: it wakes after the dissolve and bows out before the next */
  function liftOf(th, time, fade) {
    if (!(fade >= 0.998) || th.litAt == null) return 0;
    if (R.frozenTime != null) return 1;
    var a = R.smooth((time - th.litAt) / 1.6);
    return th.dimAt == null ? a : a * (1 - R.smooth((time - th.dimAt) / (BOW - 0.04)));
  }

  /* ---------- camera ---------- */
  function pushAt(time) {
    if (R.prefs.reducedMotion) return 0;
    var u = R.clamp01((time - startAt) / PUSH);
    return 1 - (1 - u) * (1 - u);                       /* arrives gently and never quite hurries */
  }
  function viewAt(th, p) {
    var L = band ? th.look.band : th.look.side, a = L.from, b = L.to;
    var z = a.zoom * Math.pow(b.zoom / a.zoom, p), ratio = vw / vh, visW, visH;
    if (band) { visW = IW / (boost * z); visH = IH / z; }
    else if (ratio >= IW / IH) { visW = IW / z; visH = IW / (ratio * z); }
    else { visH = IH / z; visW = IH * ratio / z; }
    var fx = R.lerp(a.s[0], b.s[0], p) + (0.5 - R.lerp(a.at[0], b.at[0], p)) * visW;
    var fy = R.lerp(a.s[1], b.s[1], p) + (0.5 - R.lerp(a.at[1], b.at[1], p)) * visH;
    if (L.keep) {
      var kx = (L.keep.s[0] - fx) / visW + 0.5, ky = (L.keep.s[1] - fy) / visH + 0.5;
      fx += (kx - R.clamp(kx, L.keep.x[0], L.keep.x[1])) * visW;
      fy += (ky - R.clamp(ky, L.keep.y[0], L.keep.y[1])) * visH;
    }
    return {
      zoom: z,
      fx: visW >= IW ? IW / 2 : R.clamp(fx, visW / 2, IW - visW / 2),
      fy: visH >= IH ? IH / 2 : R.clamp(fy, visH / 2, IH - visH / 2)
    };
  }

  /* ---------- layout: type on the reading side, or under the picture window on a tall phone ---------- */
  function layout() {
    vw = el.clientWidth || window.innerWidth || 1;
    vh = el.clientHeight || window.innerHeight || 1;
    band = vh > vw * 1.15;                               /* the rule the picture canvas uses for fit 'auto' */
    var base = vw / IW;
    boost = R.clamp((vh * BAND.height) / (IH * base), 1, BAND.maxZoom);
    var bh = IH * base * boost, y0 = Math.max(0, vh * BAND.centre - bh / 2), win = { y: y0, h: Math.min(vh, y0 + bh) - y0 };
    var s = App.still;
    if (band && s && s.window && shown === index) {       /* our picture is up: ask it where the window really is */
      try { var w = s.window(); if (w && w.band && w.h > 0) win = w; } catch (e) { /* keep the estimate */ }
    }
    el.classList.toggle('st-band', band);
    el.classList.toggle('st-side', !band);
    el.style.setProperty('--st-top', Math.round(win.y + win.h * 0.95) + 'px');
    if (active) App.setScrim(band ? 'bottom' : 'edges');
    applied = null;
  }

  /* ---------- type ---------- */
  function setType(th) {
    titleEl.textContent = th.title;
    lineEl.classList.add('is-held');
    R.ui.words(lineEl, th.line, 2);
    void lineEl.offsetWidth;                             /* the held state must exist before it is let go */
    lineEl.classList.remove('is-held');
    typeEl.classList.remove('is-swapping');
  }
  function announce(th) {
    window.clearTimeout(liveTimer);
    liveEl.textContent = '';
    liveEl.appendChild(R.el('span', null, [th.title]));
    liveEl.appendChild(document.createTextNode(' '));
    liveEl.appendChild(R.el('span', null, [th.line]));
    liveTimer = window.setTimeout(function () { liveEl.textContent = ''; }, 9000);
  }

  /* ---------- thumbnails: a crop of the same picture, as a CSS background (works from disk) ---------- */
  function cropThumb(node, th) {
    var t = th.look.thumb, z = Math.max(1, t[2]);
    var wp = z * (IW / IH) / THUMB, hp = z;              /* picture size as a multiple of the box, covering it */
    var px = wp > 1 ? R.clamp01((t[0] / IW * wp - 0.5) / (wp - 1)) : 0.5, py = hp > 1 ? R.clamp01((t[1] / IH * hp - 0.5) / (hp - 1)) : 0.5;
    node.style.backgroundImage = 'url("' + App.ref(th.img) + '")';
    node.style.backgroundSize = (wp * 100).toFixed(1) + '% ' + (hp * 100).toFixed(1) + '%';
    node.style.backgroundPosition = (px * 100).toFixed(1) + '% ' + (py * 100).toFixed(1) + '%';
  }

  /* ---------- one thread on screen ----------
     A step by the visitor: the selector and the sound answer at once, the old headline and the old
     light bow out, then the picture dissolves and the new words arrive. */
  function select(i, user) {
    var th = threads[i], old = threads[index], dir = i >= index ? 1 : -1, token = ++seq;
    if (!th) return;
    index = i;
    picker.set(th.key);
    if (user && picker.el.contains(document.activeElement) && document.activeElement !== picker.buttons[i]) picker.buttons[i].focus();   /* focus follows the lit one */
    el.setAttribute('data-thread', th.key);
    shown = -1; applied = null;
    window.clearTimeout(turnTimer);
    if (old && old !== th) old.dimAt = R.ticker.time;
    if (user && old !== th && R.frozenTime == null) {
      typeEl.classList.add('is-swapping');
      turnTimer = window.setTimeout(function () { turn(th, token, 1.5); }, BOW * 1000);
    } else turn(th, token, 1.1);
    if (user) {
      if (R.Audio) R.Audio.play('whoosh', { gain: 0.5, dir: -dir });
      announce(th);
    }
  }
  function turn(th, token, seconds) {
    if (token !== seq || !active) return;
    startAt = R.frozenTime != null ? 0 : R.ticker.time;
    th.dimAt = null; th.litAt = null;
    if (th.light === undefined) th.light = lightFor(th);
    var ready = App.showStill(th.img, {
      seconds: seconds, fit: 'auto', band: BAND,
      view: viewAt(th, pushAt(R.ticker.time)),
      overlays: th.light ? [th.light] : []
    });
    if (ready && ready.then) {
      ready.then(function () {
        if (token !== seq) return;
        th.litAt = R.frozenTime != null ? 0 : R.ticker.time + seconds + 0.15;
        if (active) { shown = index; layout(); }
      }, function () { /* the picture is missing: the type still stands */ });
    }
    setType(th);
  }

  /* take our light off the shared picture once it has faded (the chapter has been left) */
  function tidy() {
    var s = App.still;
    if (active || !s) return;
    try {
      var mine = threads.map(function (t) { return t.light; }), list = s.overlays || [];
      var kept = list.filter(function (f) { return mine.indexOf(f) < 0; });
      if (kept.length !== list.length) s.overlays = kept;
    } catch (e) { /* nothing to take off */ }
  }

  R.App.register({
    id: 'story',
    backdrop: 'still',
    scrim: 'edges',                     /* the reading side is shaded by the chapter itself (st-shade in ch-story.css) */
    scene: 'story',

    mount: function (section) {
      el = section;
      var shots = R.shots();
      threads = (S.threads || []).map(function (t) {
        var sh = shots[t.shot - 1];
        return { key: t.key, label: t.label, img: t.img, title: sh ? sh[1] : '', line: R.ui.line(t.shot), look: LOOKS[t.key] || LOOKS.plain,
          light: undefined, litAt: null, dimAt: null };
      });
      if (!threads.length) return;
      if (wanted != null) wanted = isFinite(wanted) ? R.clamp(wanted, 0, threads.length - 1) : null;

      titleEl = R.el('h2', { class: 'h-1 st-title' });
      lineEl = R.el('p', { class: 'say say--s st-line' });
      typeEl = R.el('div', { class: 'st-type' }, [
        S.headline ? R.el('p', { class: 'tag rise', style: '--i:0' }, [S.headline]) : null,
        R.el('div', { class: 'st-head rise', style: '--i:1' }, [titleEl]),
        lineEl
      ]);

      picker = R.ui.chips({
        label: S.threadsLabel || '', value: threads[0].key,
        items: threads.map(function (t) { return { key: t.key, label: t.label }; }),
        onChange: function (key, i) { if (i !== index) select(i, true); }
      });
      picker.el.classList.add('st-threads');
      picker.buttons.forEach(function (b, i) {
        var img = R.el('i', { class: 'st-thumb', 'aria-hidden': 'true' });
        if (R.params.get('x') !== 'nothumb') cropThumb(img, threads[i]);   /* DEV PROBE: remove */
        b.textContent = '';
        b.appendChild(img);
        b.appendChild(R.el('span', null, [threads[i].label]));
      });

      liveEl = R.el('p', { class: 'sr-only', 'aria-live': 'polite' });
      col = R.el('div', { class: 'st-col' }, [
        typeEl,
        R.el('div', { class: 'st-pick rise', style: '--i:4' }, [picker.el, S.sub ? R.el('p', { class: 'note st-sub' }, [S.sub]) : null])
      ]);
      el.appendChild(R.el('div', { class: 'st-shade st-shade--side', 'aria-hidden': 'true' }));
      el.appendChild(R.el('div', { class: 'st-shade st-shade--low', 'aria-hidden': 'true' }));
      el.appendChild(col);
      el.appendChild(liveEl);
    },

    enter: function (info) {
      if (!threads.length) return;
      active = true; leftAt = null;
      window.clearTimeout(tidyTimer);
      var i = info && info.dir < 0 ? threads.length - 1 : 0;   /* coming back from a later chapter: the last thread */
      if (wanted != null) { i = wanted; wanted = null; }
      shown = -1;
      layout();
      select(i, false);
    },

    leave: function () {
      active = false; leftAt = R.ticker.time;
      window.clearTimeout(turnTimer); window.clearTimeout(liveTimer);
      if (typeEl) typeEl.classList.remove('is-swapping');
      if (liveEl) liveEl.textContent = '';
      window.clearTimeout(tidyTimer);
      tidyTimer = window.setTimeout(tidy, 1500);
    },

    step: function (dir) {
      var n = index + (dir > 0 ? 1 : -1);
      if (!threads.length || n < 0 || n >= threads.length) return false;
      select(n, true);
      return true;
    },

    /* the shell leaves page keys alone while focus is in a radio group; here they should still turn the page */
    key: function (e) {
      if ((e.key !== 'PageDown' && e.key !== 'PageUp') || !picker || !picker.el.contains(e.target)) return false;
      if (e.key === 'PageDown') App.next(); else App.prev();
      return true;
    },

    tick: function (time) {
      var s = App.still, th = threads[index];
      if (!active || !s || !th || App.stillIndex !== th.img) return;
      var v = viewAt(th, pushAt(time));
      if (applied && Math.abs(v.zoom - applied.zoom) < 1e-5 && Math.abs(v.fx - applied.fx) < 1e-3 && Math.abs(v.fy - applied.fy) < 1e-3) return;
      applied = v;
      s.setView(v);
    },

    resize: function () { if (threads.length) layout(); }
  });
})();
