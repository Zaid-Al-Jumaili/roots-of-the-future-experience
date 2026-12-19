/* Roots of the Future · chapter 3: the stage
   "This is our stage." The viewer looks around the venue from every angle and touches the five
   things that matter: the tree, the two LED wings, the roots of light, the launch table and the
   troupe's space. Pictures first; a short glass panel only when a point is pressed.

   Views (one row of chips): a concept picture · the live light model seen from the side · a line
   plan drawn in SVG over a darkened picture.
   Hotspots: four breathing points on the front view, one on the view from the launch table.
   Opening one pushes the camera in, lets the rest of the picture fall back, plays one light loop
   on the element and shows the panel. One at a time. Escape, the close button, a click on the
   picture, next / previous or another view closes it.

   Every frame is a function of (clock, state): the light of a hotspot is drawn from the time it
   was opened, and a frozen clock (?t=) shows the finished state with t as the phase of its loop.

   Review parameters (before the hash, with #stage):
     ?view=front|vip|above|side|sky|seed|leaves|plan     the view that is up
     ?hot=tree|wings|roots|table|troupe                  opens that hotspot on its own view
     ?t=<seconds>                                        with ?hot=, the moment of its light loop
                                                         (tree 7.2 s, wings 6.5, roots 6.4, table 5.6, troupe 6) */
(function () {
  'use strict';
  var R = window.Roots, C = R.copy, App = R.App, S = C.stage;
  var IW = 832, IH = 466, TAU = Math.PI * 2;
  var DIM = 0.22;                       /* how bright the rest of the picture stays behind an open hotspot */
  var PUSH = 1.1;                       /* seconds of camera travel, in and out */
  var LOOK = 'heritage';                /* the look of the live model: the same sunset as the front picture */

  /* ---------- cameras, in image pixels ----------
     tall: the centre of the picture window on a phone held upright, where about half the width
     shows. drift: [zoom, dx, dy], where the camera settles while nothing else moves. */
  var CAM = {
    0: { tall: 408, drift: [1.04, 0, 8] },
    1: { tall: 470, drift: [1.045, 14, 4] },
    2: { tall: 404, drift: [1.04, 0, -10] },
    3: { tall: 450, drift: [1.045, 10, 0] },
    4: { tall: 452, drift: [1.06, 12, 0] },
    5: { tall: 430, drift: [1.05, 8, -6] }
  };
  var PLAN_IMG = 3, PLAN_CAM = { zoom: 1.14, fx: 430, fy: 256 };
  var BAND = { centre: 0.35, height: 0.48, maxZoom: 1.9 };   /* the picture window on a phone held upright */

  /* ---------- registration ----------
     Where things are in the pictures, image pixels (832 x 466, y down). Roots.shapes
     (data-shapes.js) wins whenever it has a sound entry; the values below were measured on the
     pictures themselves and are used otherwise. */
  var FALLBACK = {
    0: {
      treeBase: [407.6, 270],
      canopy: [[153, 150], [170, 133], [205, 124], [240, 111], [257, 100], [232, 93], [206, 85], [225, 76], [262, 73], [295, 92],
        [347, 95], [386, 95], [408, 79], [440, 72], [475, 71], [485, 96], [512, 110], [536, 101], [560, 116], [602, 122], [590, 141],
        [620, 135], [653, 142], [684, 163], [668, 175], [625, 170], [590, 176], [547, 184], [504, 186], [468, 190], [420, 180],
        [380, 178], [351, 188], [330, 184], [300, 180], [264, 178], [232, 180], [194, 167], [176, 161]],
      trunkOutline: [[468, 191], [459, 207], [440, 213], [428, 230], [426, 247], [434, 267], [431, 270], [384, 270], [381, 267],
        [394, 240], [395, 231], [382, 217], [358, 207], [351, 188], [356, 175], [376, 174], [385, 190], [403, 200], [401, 174],
        [410, 174], [412, 207], [430, 204], [458, 192], [466, 175]],
      trunk: [[407.6, 270], [408, 260], [408.5, 250], [410, 240], [411.5, 232], [411.5, 224], [410.5, 216], [408.5, 207], [407.5, 198], [407, 190], [405.6, 180], [405.6, 174]],
      /* centre lines of the two great limbs, from the trunk out under the crown (no registered entry) */
      limbs: [
        [[406, 234], [399, 224], [391, 214], [382, 205], [371, 199], [361, 194], [355, 186], [352, 177], [346, 167], [336, 157], [322, 149]],
        [[409, 240], [413, 231], [420, 220], [430, 210], [443, 204], [456, 199], [463, 190], [472, 183], [488, 180], [506, 181], [523, 183]]
      ],
      wingL: [[80, 208], [100, 200], [130, 195], [162, 196], [190, 201], [215, 207], [240, 213], [270, 218], [300, 221], [330, 222],
        [360, 226], [384, 236], [389, 243], [383, 258], [345, 262], [310, 269], [203, 269], [178, 265], [150, 256], [120, 247], [95, 243], [80, 242]],
      wingR: [[434, 248], [440, 238], [458, 227], [478, 223], [500, 221], [540, 220], [580, 216], [610, 211], [640, 204], [665, 198],
        [690, 196], [720, 198], [750, 205], [760, 209], [760, 246], [725, 248], [700, 256], [672, 266], [650, 268], [625, 261],
        [600, 255], [560, 261], [510, 268], [470, 263], [432, 259]],
      aisleRoots: [
        [[295.5, 465.5], [304, 454], [310, 445], [314, 433], [317, 419], [321, 408], [326, 402], [341, 389], [374, 375], [381, 370],
          [376, 356], [375, 348], [379, 340], [391, 328], [393, 324], [386.5, 320], [380, 314], [384, 308.5], [397, 304.5], [398.4, 302.6]],
        [[559, 465.5], [550, 455], [546.6, 447.6], [540.7, 439.4], [529, 427], [513, 414], [491, 400], [490.3, 395.6], [493.6, 387.6],
          [493.5, 379.5], [494.9, 374.5], [492.5, 368.5], [488.3, 363.8], [481.5, 358.9], [474.5, 355], [455.4, 346.8], [452.5, 343.6],
          [459.3, 331.5], [459.1, 327.5], [453.5, 322.5], [435, 314.5], [428, 310.6], [429.8, 304.5], [429.6, 302.6]]
      ],
      aisleBranches: [],
      performers: [[237.5, 247, 82.5, 31], [505, 248, 95, 30.5]],
      hotspots: { tree: [414, 140], wings: [165, 222], roots: [352, 384.7], troupe: [552, 263] }
    },
    1: {
      seed: [429.9, 347.3],
      seedRing: [429.2, 356.5, 27.9, 6.5],
      tableGlass: [[201, 292.5], [335, 296.4], [500, 301.1], [680, 306.2], [695, 308.8], [711.8, 340], [741.4, 395], [746.5, 406], [738, 413],
        [720, 414.6], [500, 405.8], [325, 399.5], [338, 380], [353, 350], [351.7, 321.2], [343.3, 315.3], [300, 323], [276, 334.8],
        [252, 320.8], [236, 324.7], [216, 313.8], [200, 296.7]],
      tableRoots: [],
      tableBranches: [],
      aisleRoots: [[[518.9, 294], [513.5, 285], [521.4, 279.7], [537.4, 276.2], [551, 267.5], [544.4, 262], [516.4, 255.5], [502, 247],
        [508.6, 239.5], [499.3, 234.6], [489.6, 228.7], [475, 227.8], [462, 223.6], [476.8, 221.1], [495.5, 217.1], [493.4, 211.3]]],
      treeBase: [475.5, 187.5],
      hotspots: { table: [590, 366] }
    }
  };
  /* The guest's hand and the seed, picture 1: light on the glass passes behind them. Measured;
     there is no registered entry for this one. */
  var HAND = [[352, 296], [372, 291], [392, 290], [404, 294], [414, 302], [422, 314], [427, 326], [431, 333], [438, 335], [443, 340],
    [446, 347], [445, 353], [440, 358], [431, 360], [421, 359], [414, 355], [405, 355], [394, 351], [382, 348], [368, 349], [356, 346],
    [349, 340], [346, 318]];

  function isPt(p) { return !!p && p.length >= 2 && isFinite(p[0]) && isFinite(p[1]); }
  function isLine(a) { return Array.isArray(a) && a.length >= 2 && a.every(isPt); }
  function isPoly(a) { return Array.isArray(a) && a.length >= 3 && a.every(isPt); }
  function isLines(a) { return Array.isArray(a) && a.length > 0 && a.every(isLine); }
  function isBoxes(a) { return Array.isArray(a) && a.length > 0 && a.every(function (b) { return b && b.length >= 4 && isFinite(b[0] + b[1] + b[2] + b[3]) && b[2] > 0 && b[3] > 0; }); }
  function isRing(a) { return Array.isArray(a) && a.length >= 4 && isFinite(a[0] + a[1] + a[2] + a[3]) && a[2] > 0 && a[3] > 0; }
  /* the registered entry when it is there and sound, otherwise the measured one */
  function reg(n, key, ok) {
    var v = null;
    try { v = R.shapes && R.shapes.stills && R.shapes.stills[n] ? R.shapes.stills[n][key] : null; } catch (e) { v = null; }
    return v != null && (!ok || ok(v)) ? v : FALLBACK[n][key];
  }
  function hotAt(n, key) {
    var h = reg(n, 'hotspots'), p = h && h[key];
    return isPt(p) ? [p[0], p[1]] : FALLBACK[n].hotspots[key];
  }

  /* ---------- small geometry ---------- */
  function bounds(pts) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    pts.forEach(function (p) { b.x0 = Math.min(b.x0, p[0]); b.y0 = Math.min(b.y0, p[1]); b.x1 = Math.max(b.x1, p[0]); b.y1 = Math.max(b.y1, p[1]); });
    return b;
  }
  function inside(p, poly) {
    var c = false, i, j, a, b;
    for (i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      a = poly[i]; b = poly[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  /* a polyline with its running length, so light can travel along it at an even pace */
  function measured(pts) {
    var cum = [0], i;
    for (i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts: pts, cum: cum, len: cum[cum.length - 1] || 1 };
  }
  function at(line, u) {
    var d = R.clamp01(u) * line.len, c = line.cum, i = 1;
    while (i < c.length - 1 && c[i] < d) i++;
    var a = line.pts[i - 1], b = line.pts[i], t = (d - c[i - 1]) / ((c[i] - c[i - 1]) || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
  /* path of a line from its start to fraction u; P maps image pixels to the target's pixels */
  function trace(ctx, P, line, u) {
    var d = R.clamp01(u) * line.len, c = line.cum, pts = line.pts, p = P(pts[0]), i;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    for (i = 1; i < pts.length && c[i] <= d; i++) { p = P(pts[i]); ctx.lineTo(p[0], p[1]); }
    if (i < pts.length) { p = P(at(line, u)); ctx.lineTo(p[0], p[1]); }
  }
  function addPoly(ctx, P, poly) {
    var p = P(poly[0]), i;
    ctx.moveTo(p[0], p[1]);
    for (i = 1; i < poly.length; i++) { p = P(poly[i]); ctx.lineTo(p[0], p[1]); }
    ctx.closePath();
  }
  function tracePoly(ctx, P, poly) { ctx.beginPath(); addPoly(ctx, P, poly); }

  /* light sprites: R.glow has a hot core, for points; soft() is an even bloom, for washes */
  var softCache = {};
  function soft(c) {
    var key = c.join(','), s = softCache[key];
    if (s) return s;
    s = document.createElement('canvas'); s.width = s.height = 128;
    var g = s.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, R.rgba(c, 1)); gr.addColorStop(0.22, R.rgba(c, 0.7)); gr.addColorStop(0.46, R.rgba(c, 0.28));
    gr.addColorStop(0.72, R.rgba(c, 0.07)); gr.addColorStop(1, R.rgba(c, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    softCache[key] = s;
    return s;
  }
  function oval(ctx, spr, p, w, h, alpha) {
    if (!(alpha > 0.004) || !(w > 0) || !(h > 0)) return;
    ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    ctx.drawImage(spr, p[0] - w / 2, p[1] - h / 2, w, h);
    ctx.globalAlpha = 1;
  }
  function spot(ctx, spr, p, size, alpha) { oval(ctx, spr, p, size, size, alpha); }

  /* ---------- everything the light needs, worked out once ---------- */
  var cache = null;
  function data() {
    if (cache) return cache;
    var d = (cache = {}), rnd = R.rng(73), guard = 0, i, p;

    /* picture 0 · the tree */
    d.treeBase = reg(0, 'treeBase', isPt);
    d.canopy = reg(0, 'canopy', isPoly);
    d.trunk = reg(0, 'trunkOutline', isPoly);
    d.crownBox = bounds(d.canopy);
    d.crownMid = [(d.crownBox.x0 + d.crownBox.x1) / 2, (d.crownBox.y0 + d.crownBox.y1) / 2 + 8];
    var stem = reg(0, 'trunk', isLine), tb = bounds(d.trunk);
    d.trunkTop = tb.y0; d.trunkFoot = tb.y1;
    d.fork = [stem[stem.length - 1][0], stem[stem.length - 1][1] + 8];       /* where the trunks enter the crown */
    d.limbs = [measured(stem)].concat(FALLBACK[0].limbs.map(measured));
    d.reach = 1;
    d.canopy.forEach(function (q) { d.reach = Math.max(d.reach, Math.hypot(q[0] - d.fork[0], q[1] - d.fork[1])); });
    d.leaves = [];
    while (d.leaves.length < 210 && guard++ < 9000) {
      p = [d.crownBox.x0 + rnd() * (d.crownBox.x1 - d.crownBox.x0), d.crownBox.y0 + rnd() * (d.crownBox.y1 - d.crownBox.y0)];
      if (!inside(p, d.canopy)) continue;
      p.dist = Math.hypot(p[0] - d.fork[0], p[1] - d.fork[1]) + (rnd() - 0.5) * 26;
      p.r = 7 + rnd() * 8; p.ph = rnd() * TAU;
      d.leaves.push(p);
    }

    /* the wings: inner is the end that tucks in behind the tree */
    d.wings = [reg(0, 'wingL', isPoly), reg(0, 'wingR', isPoly)].map(function (poly, k) {
      var b = bounds(poly);
      return { poly: poly, box: b, inner: k ? b.x0 : b.x1, outer: k ? b.x1 : b.x0, mid: [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2] };
    });

    /* the floor roots, carried on up the steps to the foot of the tree */
    d.roots = reg(0, 'aisleRoots', isLines).map(function (pts) {
      var last = pts[pts.length - 1], b = d.treeBase;
      var ln = measured(pts.concat([[R.lerp(last[0], b[0], 0.45), R.lerp(last[1], b[1], 0.42)], [R.lerp(last[0], b[0], 0.8), R.lerp(last[1], b[1], 0.76)], [b[0], b[1] + 1]]));
      ln.own = ln.cum[pts.length - 1] / ln.len;        /* where the root in the floor ends and the steps begin */
      return ln;
    });
    d.rootBox = bounds([].concat.apply([], d.roots.map(function (l) { return l.pts; })));
    /* each offshoot lights when the pulse passes the place it leaves its root */
    d.twigs = (reg(0, 'aisleBranches', isLines) || []).map(function (pts) {
      var best = { d: Infinity, at: 0 };
      d.roots.forEach(function (ln) {
        ln.pts.forEach(function (q, j) {
          var dd = Math.min(Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1]), Math.hypot(q[0] - pts[pts.length - 1][0], q[1] - pts[pts.length - 1][1]));
          if (dd < best.d) best = { d: dd, at: ln.cum[j] / ln.len };
        });
      });
      return { line: measured(pts), at: best.at };
    });

    /* the performers: two groups, one either side of the tree; a box each when the registration has them */
    var boxes = reg(0, 'performers', isBoxes), sides = [[], []];
    boxes.forEach(function (b) { sides[b[0] + b[2] / 2 < d.treeBase[0] ? 0 : 1].push(b); });
    d.groups = sides.filter(function (g) { return g.length; }).map(function (g) {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      g.forEach(function (b) { x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[0] + b[2]); y1 = Math.max(y1, b[1] + b[3]); });
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    });
    d.people = boxes.length > d.groups.length ? boxes : [];
    if (!d.people.length) d.groups.forEach(function (g) {          /* only the groups are known: stand people along them */
      var n = Math.max(2, Math.round(g.w / 11));
      for (i = 0; i < n; i++) d.people.push([g.x + (i + 0.5) * g.w / n - 4.5, g.y, 9, g.h]);
    });

    /* picture 1 · the launch table, seen from beside it */
    d.seed = reg(1, 'seed', isPt);
    d.ring = reg(1, 'seedRing', isRing);
    d.glass = reg(1, 'tableGlass', isPoly);
    d.glassBox = bounds(d.glass);
    d.aisle1 = reg(1, 'aisleRoots', isLines).map(measured);
    d.treeBase1 = reg(1, 'treeBase', isPt);
    /* the hairline roots in the glass */
    d.veins = (reg(1, 'tableRoots', isLines) || []).concat(reg(1, 'tableBranches', isLines) || []);
    return d;
  }

  /* ---------- hotspots: what the camera frames, how the element is lit ----------
     box(d, point, tall) is the part of the picture the camera should hold, in image pixels. */
  var HOT_DEF = {
    tree: {
      img: 0, zmin: 1.2, zmax: 1.3,
      box: function (d) { return [d.crownBox.x0 + 30, d.crownBox.y0 - 10, d.crownBox.x1 - 30, d.treeBase[1] + 14]; },
      reveal: revealTree, light: lightTree, sound: ['ignite', { gain: 0.5, dur: 3.2 }]
    },
    wings: {
      img: 0, zmin: 1.18, zmax: 1.45,
      /* beside a panel only the left screen can be framed whole; on a phone, the one that was touched */
      box: function (d, pt, tall) { var w = d.wings[tall && pt[0] > d.treeBase[0] ? 1 : 0].box; return [w.x0 - 20, w.y0 - 26, w.x1 + 10, w.y1 + 18]; },
      reveal: revealWings, light: lightWings, sound: ['bloom', { gain: 0.55 }]
    },
    roots: {
      img: 0, zmin: 1.18, zmax: 1.4,
      box: function (d) { return [d.rootBox.x0 - 10, d.treeBase[1] - 12, d.rootBox.x1 + 10, IH]; },
      reveal: revealRoots, light: lightRoots, sound: ['pulse', { gain: 0.7, dur: 3.4 }]
    },
    troupe: {
      img: 0, zmin: 1.18, zmax: 1.5,
      box: function (d, pt) {
        var g = d.groups[0], best = Infinity;
        d.groups.forEach(function (o) { var dd = Math.abs(o.x + o.w / 2 - pt[0]); if (dd < best) { best = dd; g = o; } });
        return [g.x - 40, g.y - 46, g.x + g.w + 40, g.y + g.h + 34];
      },
      reveal: revealTroupe, light: lightTroupe, sound: ['bloom', { gain: 0.38 }]
    },
    table: {
      img: 1, zmin: 1.18, zmax: 1.5,
      box: function (d) { return [d.seed[0] - 128, d.treeBase1[1] + 16, d.seed[0] + 150, d.glassBox.y1 + 6]; },
      reveal: revealTable, light: lightTable, sound: ['ring', { gain: 0.8 }]
    }
  };

  /* ---------- state ---------- */
  var el, head, hotLayer, panel, panelIn, panelTitle, panelBody, panelMore, foot, chips, noteEl, planEl, sheet, planSvg, planLabels = {}, planBlock;
  var views = [], VIEW = {}, hots = [], HOT = {};
  var active = false, viewKey = '', viewTok = 0, camTok = 0, ready = false, showAt = 0, hotKey = null, light = null, explored = false;
  var M = { vw: 1, vh: 1, tall: false, footUp: false, padL: 0, padR: 0, padT: 0, padB: 0, panelL: 0, footTop: 0, footBottom: 0, footLeft: 0, headTop: 0, top: 0, bottom: 1 };
  var plan = { key: '', sig: '', lines: [], pulses: [], crown: null };

  function sfx(name, o) { if (R.Audio) { try { R.Audio.play(name, o); } catch (e) { /* sound is optional */ } } }
  function still() { return App.still; }
  function imgOf(v) { return v.plan ? PLAN_IMG : v.img; }
  function hotsOn(img) { return hots.filter(function (h) { return h.img === img; }); }
  function calm() { return !!R.prefs.reducedMotion; }

  /* ---------- the light of an open hotspot ----------
     L = { t0, t1, a0 }: opened at t0, closing since t1. lightAmount is how much of the element's
     own light is up; dimAmount is how far the rest of the picture has fallen back (it starts
     from a0, so going straight from one point to another never flashes the picture bright). */
  function lightAmount(L, time) {
    if (R.frozenTime != null || calm()) return L.t1 == null ? 1 : 0;
    var a = R.smooth((time - L.t0) / 0.9);
    if (L.t1 != null) a *= 1 - R.smooth((time - L.t1) / 0.7);
    return a;
  }
  function dimAmount(L, time) {
    if (R.frozenTime != null || calm()) return L.t1 == null ? 1 : 0;
    var a = R.lerp(L.a0 || 0, 1, R.smooth((time - L.t0) / 0.9));
    if (L.t1 != null) a *= 1 - R.smooth((time - L.t1) / 0.7);
    return a;
  }
  function loopTime(L, time, T) { return Math.max(0, time - L.t0) % T; }

  /* mask helpers. The mask is a quarter of the picture's size: 4 here is 16 image pixels. */
  function disc(g, p, r, alpha) {
    if (!(alpha > 0.003) || !(r > 0)) return;
    var gr = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r), a = g.globalAlpha;
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.globalAlpha = a * Math.min(1, alpha);
    g.fillStyle = gr; g.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
    g.fillStyle = '#fff'; g.globalAlpha = a;
  }
  function maskPoly(g, Mk, poly, grow) {
    tracePoly(g, Mk, poly); g.fill();
    if (grow) { g.lineWidth = grow; g.stroke(); }
  }
  function maskLine(g, Mk, pts, width) {
    var p = Mk(pts[0]), i;
    g.beginPath(); g.moveTo(p[0], p[1]);
    for (i = 1; i < pts.length; i++) { p = Mk(pts[i]); g.lineTo(p[0], p[1]); }
    g.lineWidth = width; g.stroke();
  }

  /* --- tree: light gathers at the foot, climbs the trunks, and wakes the crown outward from the
     fork. The picture's own lit tree is what appears: the mask opens with the light. (7.2 s) */
  var TREE_T = 7.2;
  function treePhase(L, time) {
    if (calm()) return { foot: 1, climb: 1, crown: 1, keep: 1 };
    var u = loopTime(L, time, TREE_T);
    return { foot: R.smooth(u / 0.7), climb: R.smooth((u - 0.25) / 2.2), crown: R.clamp01((u - 1.8) / 3.1), keep: 1 - R.smooth((u - 6.3) / 0.9) };
  }
  function revealTree(L) {
    var d = data();
    return function (g, w, h, Mk, time) {
      var p = treePhase(L, time), f = Mk(d.fork), k = w / IW, gr, y, front;
      disc(g, Mk(d.crownMid), 88, 0.14 + 0.3 * p.crown * p.keep);              /* the air around it warms as it wakes */
      g.globalAlpha = 0.4;                                                      /* the bronze never goes out */
      maskPoly(g, Mk, d.canopy, 3); maskPoly(g, Mk, d.trunk, 3);
      g.globalAlpha = p.keep;
      /* the trunks, from the foot up */
      y = R.lerp(d.trunkFoot + 10, d.trunkTop - 22, p.climb) * k;
      gr = g.createLinearGradient(0, y, 0, y + 22 * k);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
      g.save(); tracePoly(g, Mk, d.trunk); g.clip();
      g.fillStyle = gr; g.fillRect(0, y, w, h - y);
      g.restore();
      /* the crown, outward from the fork */
      front = p.crown * (d.reach + 70) * k;
      if (front > 0.5) {
        gr = g.createRadialGradient(f[0], f[1], Math.max(0, front - 70 * k), f[0], f[1], front);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.save(); tracePoly(g, Mk, d.canopy); g.clip();
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.restore();
      }
      g.globalAlpha = 1; g.fillStyle = '#fff';
      disc(g, Mk([d.treeBase[0], d.treeBase[1] + 2]), 26, 0.5 + 0.4 * p.foot * p.keep);
    };
  }
  function lightTree(L) {
    var d = data(), spr = R.glow(R.pal.goldHi, 64), amber = soft(R.pal.amber);
    return function (ctx, P, time, k, fade) {
      var a = lightAmount(L, time) * fade;
      if (a <= 0.003) return;
      var p = treePhase(L, time), still_ = calm(), front = p.crown * (d.reach + 70), i, ln, c, q, lf, on, flash, tw, line;
      q = P(d.treeBase);
      oval(ctx, amber, [q[0], q[1] - 3 * k], 200 * k, 60 * k, a * p.keep * (0.5 * p.foot - 0.24 * p.crown));
      if (!still_) {
        line = p.keep * (1 - 0.75 * p.crown);                    /* the line of light relaxes once the crown is awake */
        for (i = 0; i < d.limbs.length; i++) {
          ln = d.limbs[i]; c = R.clamp01(i === 0 ? p.climb / 0.6 : (p.climb - 0.36) / 0.64);
          if (c <= 0) continue;
          trace(ctx, P, ln, c);
          ctx.lineWidth = 7 * k; ctx.strokeStyle = R.rgba(R.pal.amber, 0.17 * a * line); ctx.stroke();
          ctx.lineWidth = 1.8 * k; ctx.strokeStyle = R.rgba(R.pal.goldHi, 0.55 * a * line); ctx.stroke();
          if (c < 1) spot(ctx, spr, P(at(ln, c)), 36 * k, a * p.keep);
        }
      }
      for (i = 0; i < d.leaves.length; i++) {
        lf = d.leaves[i];
        on = R.smooth((front - 30 - lf.dist) / 34);
        if (on <= 0) continue;
        flash = on * (1 - on) * 4;
        tw = still_ ? 0.7 : 0.6 + 0.4 * Math.sin(time * 1.9 + lf.ph);
        spot(ctx, spr, P(lf), lf.r * k * (1 + 0.7 * flash), a * p.keep * (0.16 * on * tw + 0.36 * flash));
      }
    };
  }

  /* --- wings: a slow blade of light leaves the tree and crosses both screens to their outer ends (6.5 s) */
  var WING_T = 6.5;
  function revealWings() {
    var d = data();
    return function (g, w, h, Mk) {
      d.wings.forEach(function (wg) { disc(g, Mk(wg.mid), 44, 0.2); maskPoly(g, Mk, wg.poly, 4); });
    };
  }
  function lightWings(L) {
    var d = data(), WARM = [255, 238, 198];
    return function (ctx, P, time, k, fade) {
      var a = lightAmount(L, time) * fade;
      if (a <= 0.003) return;
      var still_ = calm(), u = still_ ? 0 : loopTime(L, time, WING_T);
      var run = R.clamp01((u - 0.5) / 4.1), pos = R.ease.inOut(run), env = still_ ? 0 : Math.pow(Math.sin(Math.PI * run), 0.6);
      d.wings.forEach(function (wg) {
        tracePoly(ctx, P, wg.poly);
        ctx.fillStyle = R.rgba(R.pal.goldHi, (still_ ? 0.1 : 0.04) * a); ctx.fill();
        if (env <= 0) return;
        var dir = wg.outer > wg.inner ? 1 : -1, x = R.lerp(wg.inner - 30 * dir, wg.outer + 30 * dir, pos), half = 62;
        var p0 = P([x - half * dir, wg.box.y0]), p1 = P([x + half * dir, wg.box.y0 + 30]), g, s;
        for (s = 0; s < 2; s++) {
          g = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
          g.addColorStop(0, R.rgba(WARM, 0)); g.addColorStop(0.5, R.rgba(WARM, (s ? 0.95 : 0.42) * env * a)); g.addColorStop(1, R.rgba(WARM, 0));
          if (s) { ctx.strokeStyle = g; ctx.lineWidth = 1.6 * k; ctx.stroke(); } else { ctx.fillStyle = g; ctx.fill(); }
        }
      });
    };
  }

  /* --- roots: one pulse runs both floor roots, from the camera toward the tree, and lands at its
     foot. The roots stay lit behind it, then settle. (6.4 s) */
  var ROOT_T = 6.4;
  function rootPhase(L, time) {
    if (calm()) return { run: 1, pos: 1, hold: 1, arrive: 1, moving: false };
    var u = loopTime(L, time, ROOT_T), run = R.clamp01((u - 0.3) / 3.4);
    return { run: run, pos: R.lerp(run, R.smooth(run), 0.5), hold: 1 - R.smooth((u - 5.2) / 1.2), arrive: R.clamp01((u - 3.55) / 1.6), moving: run < 1 };
  }
  function revealRoots(L) {
    var d = data();
    return function (g, w, h, Mk, time) {
      var p = rootPhase(L, time), a = d.roots[0], b = d.roots[d.roots.length - 1];
      g.globalAlpha = 0.3;
      maskPoly(g, Mk, a.pts.concat(b.pts.slice().reverse()), 0);        /* the aisle between the two roots */
      g.globalAlpha = 0.42;
      d.roots.forEach(function (ln) { maskLine(g, Mk, ln.pts, 8); });   /* the roots never go out */
      g.globalAlpha = p.hold;
      d.roots.forEach(function (ln) { trace(g, Mk, ln, Math.min(p.pos, ln.own)); g.lineWidth = 11; g.stroke(); });
      g.globalAlpha = 1;
      disc(g, Mk(d.treeBase), 34, 0.3 + 0.6 * R.smooth(p.arrive * 2.5) * p.hold);
    };
  }
  function lightRoots(L) {
    var d = data(), headSpr = R.glow(R.pal.goldHi, 64), ember = soft(R.pal.ember), gold = soft(R.pal.gold);
    function near(y) { return R.lerp(0.55, 1.55, R.clamp01((y - 300) / 166)); }      /* closer to the camera, larger */
    return function (ctx, P, time, k, fade) {
      var a = lightAmount(L, time) * fade;
      if (a <= 0.003) return;
      var p = rootPhase(L, time), j, q, f, bloom;
      d.roots.forEach(function (ln) {
        trace(ctx, P, ln, Math.min(p.pos, ln.own));
        ctx.lineWidth = 8 * k; ctx.strokeStyle = R.rgba(R.pal.amber, 0.13 * a * p.hold); ctx.stroke();
        ctx.lineWidth = 1.8 * k; ctx.strokeStyle = R.rgba(R.pal.goldHi, 0.4 * a * p.hold); ctx.stroke();
        if (!p.moving) return;
        if (p.pos > ln.own) {                           /* on the steps: a glow that climbs, no line */
          q = P(at(ln, p.pos)); f = 1 - (p.pos - ln.own) / (1 - ln.own);
          oval(ctx, gold, q, 74 * k, 30 * k, a * (0.25 + 0.4 * f));
          return;
        }
        for (j = 12; j >= 0; j--) {
          q = at(ln, p.pos - j * 0.012); f = near(q[1]);
          spot(ctx, j ? ember : headSpr, P(q), (j ? 30 - j * 1.5 : 26) * f * k, a * (j ? 0.3 * Math.pow(1 - j / 13, 1.5) : 1));
        }
      });
      d.twigs.forEach(function (tw) {
        var on = R.smooth((p.pos - tw.at) / 0.05) * p.hold;
        if (on <= 0) return;
        trace(ctx, P, tw.line, 1);
        ctx.lineWidth = 1.5 * k; ctx.strokeStyle = R.rgba(R.pal.goldHi, 0.4 * a * on); ctx.stroke();
      });
      if (p.moving || (p.arrive > 0 && p.arrive < 1)) {
        q = P(d.treeBase); f = R.ease.out(p.arrive); bloom = Math.pow(1 - p.arrive, 1.3) * Math.min(1, p.arrive * 9);
        oval(ctx, gold, [q[0], q[1] + 6 * k], (110 + 340 * f) * k, (38 + 70 * f) * k, 0.7 * a * bloom);
      }
    };
  }

  /* --- table: rings leave the seed across the glass, three to a breath, and the hairline roots
     in the glass catch each one as it passes. (5.6 s) */
  var TABLE_T = 5.6, RING_STILL = [0.16, 0.42, 0.74];
  function revealTable() {
    var d = data();
    return function (g, w, h, Mk) {
      g.globalAlpha = 0.5;
      d.aisle1.forEach(function (ln) { maskLine(g, Mk, ln.pts, 7); });       /* the way the light will go */
      g.globalAlpha = 1;
      disc(g, Mk(d.treeBase1), 22, 0.5);
      maskPoly(g, Mk, d.glass, 5);
      disc(g, Mk([d.seed[0] - 22, d.seed[1] - 14]), 30, 1);                 /* the hand and the seed */
    };
  }
  function lightTable(L) {
    var d = data(), spr = soft(R.pal.goldHi), q = d.ring[3] / d.ring[2], r0 = d.ring[2];
    /* a ring of radius r as it is drawn on the glass: centre and half-heights in picture pixels */
    function ringCy(r) { return d.ring[1] + (r - r0) * 0.035; }             /* nearer rings sit a little lower: perspective */
    function ringRy(r) { return r * q * (1 + r * 0.0005); }
    /* 1 on the ring, less inside it, more outside */
    function onRing(x, y, r) { var dx = (x - d.ring[0]) / r, dy = (y - ringCy(r)) / ringRy(r); return Math.sqrt(dx * dx + dy * dy); }
    return function (ctx, P, time, k, fade) {
      var a = lightAmount(L, time) * fade;
      if (a <= 0.003) return;
      var still_ = calm(), u = still_ ? 0 : loopTime(L, time, TABLE_T), c, i, v, r, al, j, n, m, pts, e, g0, g1, gm, x, y;
      spot(ctx, spr, P(d.seed), (78 + (still_ ? 0 : 16 * Math.sin(u / TABLE_T * TAU))) * k, 0.4 * a);
      ctx.save();
      tracePoly(ctx, P, d.glass); ctx.clip();
      ctx.beginPath(); ctx.rect(-30000, -30000, 60000, 60000); addPoly(ctx, P, HAND); ctx.clip('evenodd');   /* behind the hand and the seed */
      for (i = 0; i < 3; i++) {
        v = still_ ? RING_STILL[i] : (u - i * 0.95) / 3.5;
        if (v <= 0 || v >= 1) continue;
        r = r0 + 310 * R.ease.out(v);
        al = a * (still_ ? 0.4 : Math.pow(1 - v, 1.4) * Math.min(1, v * 9));
        c = P([d.ring[0], ringCy(r)]);
        ctx.beginPath(); ctx.ellipse(c[0], c[1], r * k, ringRy(r) * k, 0, 0, TAU);
        /* a filament of light with a soft skirt, never a drawn line */
        ctx.strokeStyle = R.rgba(R.pal.amber, 1);
        ctx.globalAlpha = al * 0.07; ctx.lineWidth = 17 * k; ctx.stroke();
        ctx.globalAlpha = al * 0.15; ctx.lineWidth = 6.5 * k; ctx.stroke();
        ctx.strokeStyle = R.rgba(R.pal.goldHi, 1);
        ctx.globalAlpha = al * 0.85; ctx.lineWidth = (1.3 - 0.6 * v) * k; ctx.stroke();
        /* each hairline root glints at the point where this ring crosses it */
        ctx.globalAlpha = 1;
        for (j = 0; j < d.veins.length; j++) {
          pts = d.veins[j]; n = pts.length;
          g0 = onRing(pts[0][0], pts[0][1], r);
          for (m = 1; m < n; m++, g0 = g1) {
            g1 = onRing(pts[m][0], pts[m][1], r);
            if (g0 === g1 || (g0 - 1) * (g1 - 1) > 0) continue;
            e = (g0 - 1) / (g0 - g1);
            x = R.lerp(pts[m - 1][0], pts[m][0], e); y = R.lerp(pts[m - 1][1], pts[m][1], e);
            gm = onRing(x, y, r);                                         /* one more step: the measure is not straight along a long piece */
            if (gm !== g0 && (g0 - 1) * (gm - 1) <= 0) e *= (g0 - 1) / (g0 - gm);
            else if (gm !== g1) e += (1 - e) * (gm - 1) / (gm - g1);
            c = P([R.lerp(pts[m - 1][0], pts[m][0], e), R.lerp(pts[m - 1][1], pts[m][1], e)]);
            spot(ctx, spr, c, 8 * k, al * 0.42);
            spot(ctx, spr, c, 3 * k, al * 0.8);
          }
        }
      }
      ctx.restore();
    };
  }

  /* --- troupe: a warm breath over the performers, passing along the line (6 s) */
  var TROUPE_T = 6;
  function breath(L, time, lag) { return calm() ? 0.7 : 0.5 - 0.5 * Math.cos((Math.max(0, time - L.t0) - (lag || 0)) / TROUPE_T * TAU); }
  function revealTroupe(L) {
    var d = data();
    return function (g, w, h, Mk, time) {
      var b = breath(L, time);
      d.groups.forEach(function (o) {
        var c = Mk([o.x + o.w / 2, o.y + o.h / 2]);
        disc(g, c, 30, 0.26 + 0.2 * b);
        g.globalAlpha = 0.66 + 0.34 * b;
        g.beginPath(); g.ellipse(c[0], c[1] + 1, o.w / 8 + 4, o.h / 8 + 4, 0, 0, TAU); g.fill();
        g.globalAlpha = 1;
      });
    };
  }
  function lightTroupe(L) {
    var d = data(), warm = soft(R.pal.amber), spr = soft(R.pal.goldHi);
    return function (ctx, P, time, k, fade) {
      var a = lightAmount(L, time) * fade;
      if (a <= 0.003) return;
      var b = breath(L, time);
      d.groups.forEach(function (o) {
        oval(ctx, warm, P([o.x + o.w / 2, o.y + o.h * 0.4]), (o.w * 1.9 + 80) * k, (o.h * 2.6 + 26) * k, a * (0.06 + 0.22 * b));
        oval(ctx, warm, P([o.x + o.w / 2, o.y + o.h + 2]), (o.w * 1.5 + 50) * k, 20 * k, a * (0.1 + 0.26 * b));
      });
      d.people.forEach(function (m, i) {
        spot(ctx, spr, P([m[0] + m[2] / 2, m[1] + m[3] * 0.32]), 20 * k, a * 0.26 * breath(L, time, i * 0.1));
      });
    };
  }

  /* ---------- measuring and cameras ---------- */
  function measure() {
    if (!el) return;
    var cs = window.getComputedStyle(el);
    M.vw = el.clientWidth || 1; M.vh = el.clientHeight || 1;
    M.tall = M.vh > M.vw * 1.15;                      /* the same rule the picture uses to become a band */
    M.padL = parseFloat(cs.paddingLeft) || 0; M.padR = parseFloat(cs.paddingRight) || 0;
    M.padT = parseFloat(cs.paddingTop) || 0; M.padB = parseFloat(cs.paddingBottom) || 0;
    M.panelL = panel.offsetLeft; M.headTop = head.offsetTop;
    M.footTop = foot.offsetTop; M.footBottom = foot.offsetTop + foot.offsetHeight; M.footLeft = foot.offsetLeft;
    M.footUp = M.footBottom < M.vh * 0.5;             /* short screens: the views row sits at the top */
    hots.forEach(function (h) { h.lw = h.label.offsetWidth; });
    /* the part of the screen a picture's points may use */
    M.top = M.padT;
    M.bottom = M.footUp ? M.vh - M.padB : (M.tall ? M.headTop : M.footTop) - 8;
  }
  /* A landscape frame fills the screen. Keep every point of this picture clear of the bars: on a
     short screen the picture is taller than the frame, so it can slide. */
  function safeView(img, base) {
    var pts = hotsOn(img), v = { zoom: base.zoom, fx: base.fx, fy: base.fy };
    if (!pts.length) return v;
    var s = Math.max(M.vw / IW, M.vh / IH) * v.zoom, half = M.vh / s / 2;
    /* a point may sit a little into the bottom bar, which lets touches through; never under the top bar */
    var bot = M.footUp ? M.bottom - 8 : M.bottom - 26, top = M.top + (M.footUp ? 22 : 16);
    var ys = pts.map(function (h) { return h.at[1]; }), lo = Math.max.apply(null, ys) - bot / s + half, hi = Math.min.apply(null, ys) - top / s + half;
    v.fy = R.clamp(lo > hi ? (lo + hi) / 2 : R.clamp(v.fy, lo, hi), half, Math.max(half, IH - half));
    return v;
  }
  /* On a phone held upright the picture is a wide window. Make sure every point of this picture
     is inside it: widen the window if the points are far apart, slide it if they are off centre. */
  function tallFrame(img, base) {
    var band = { centre: BAND.centre, height: BAND.height, maxZoom: BAND.maxZoom }, fx = base.fx, xs = hotsOn(img).map(function (h) { return h.at[0]; });
    if (xs.length) {
      var lo = Math.min.apply(null, xs) - 46, hi = Math.max.apply(null, xs) + 46;
      band.maxZoom = R.clamp(IW / (hi - lo), 1, BAND.maxZoom);
      var boost = R.clamp((M.vh * band.height) / (IH * M.vw / IW), 1, band.maxZoom), half = IW / boost / 2;
      fx = hi - lo >= half * 2 ? (lo + hi) / 2 : R.clamp(fx, hi - half, lo + half);
    }
    return { band: band, view: { zoom: base.zoom, fx: fx, fy: base.fy } };
  }
  function frameOf(v) {
    if (v.plan) return { band: BAND, view: PLAN_CAM };
    var c = CAM[v.img] || {}, base = { zoom: 1, fx: M.tall && c.tall ? c.tall : IW / 2, fy: IH / 2 };
    return M.tall ? tallFrame(v.img, base) : { band: BAND, view: safeView(v.img, base) };
  }
  /* the camera that puts an image box in the part of the screen the panel leaves free */
  function pushView(h) {
    var s = still(), w = s.window(), d = data(), box = h.def.box(d, h.at, w.band);
    var s1 = w.band ? w.h / IH : Math.max(w.w / IW, w.h / IH);          /* CSS px per image px at zoom 1 */
    var free = w.band ? { x: w.x + 10, y: w.y + w.h * 0.06, w: w.w - 20, h: w.h * 0.88 }
      : { x: M.padL, y: M.top, w: Math.max(120, M.panelL - 30 - M.padL), h: Math.max(120, M.bottom - M.top) };
    var zoom = R.clamp(Math.min(free.w / ((box[2] - box[0]) * s1), free.h / ((box[3] - box[1]) * s1)), w.band ? 1 : h.def.zmin, h.def.zmax);
    var sc = s1 * zoom, hx = w.w / (2 * sc), hy = w.h / (2 * sc);
    var fx = (box[0] + box[2]) / 2 + (w.x + w.w / 2 - (free.x + free.w / 2)) / sc;
    var fy = (box[1] + box[3]) / 2 + (w.y + w.h / 2 - (free.y + free.h / 2)) / sc;
    return { zoom: zoom, fx: hx * 2 >= IW ? IW / 2 : R.clamp(fx, hx, IW - hx), fy: hy * 2 >= IH ? IH / 2 : R.clamp(fy, hy, IH - hy) };
  }
  /* one camera move at a time; `then` runs only if nothing else has moved the camera since */
  function cam(view, seconds, ease, then) {
    var s = still(), tok = ++camTok;
    if (!s) return;
    var p = s.tweenView(view, seconds, ease);
    if (then) p.then(function () { if (tok === camTok && active) then(); });
  }
  /* while nothing else moves, the camera leans in a little, very slowly */
  function drift() {
    var v = VIEW[viewKey], s = still();
    if (!s || !v || v.model || v.plan || hotKey || calm() || R.frozenTime != null) return;
    var d = (CAM[v.img] || {}).drift || [1.04, 0, 0], base = frameOf(v).view;
    var to = { zoom: base.zoom * d[0], fx: base.fx + (M.tall ? 0 : d[1]), fy: base.fy + (M.tall ? 0 : d[2]) };
    cam(M.tall ? to : safeView(v.img, to), 44, 'out');
  }

  /* ---------- views ---------- */
  function paintView() {
    var v = VIEW[viewKey], pic = !v.model && !v.plan;
    el.setAttribute('data-view', viewKey);
    el.classList.toggle('has-points', pic && hotsOn(v.img).length > 0);
    el.classList.toggle('is-explored', explored);
    var note = v.model ? S.modelNote : v.plan ? '' : C.ui.illustrative;
    if (noteEl.textContent !== (note || '')) noteEl.textContent = note || '';
    planEl.setAttribute('aria-hidden', v.plan ? 'false' : 'true');
    if (chips && chips.value !== viewKey) chips.set(viewKey);
  }

  /* the row of views scrolls sideways on small screens: keep the chosen one in sight (the page itself never scrolls) */
  function showChip(key) {
    var b = chips && chips.buttons[views.indexOf(VIEW[key])], box = chips && chips.el;
    if (!b || !box || box.scrollWidth <= box.clientWidth + 1) return;
    var r = b.getBoundingClientRect(), c = box.getBoundingClientRect();
    if (r.left < c.left + 6) box.scrollLeft -= c.left + 6 - r.left;
    else if (r.right > c.right - 6) box.scrollLeft += r.right - (c.right - 6);
  }

  function selectView(key, o) {
    o = o || {};
    var v = VIEW[key];
    if (!v) return;
    var s = still(), from = VIEW[viewKey], tok = ++viewTok;
    camTok++;
    if (hotKey) closeHot({ keep: true });         /* the picture leaves with its light; nothing pops */
    light = null;
    viewKey = key; ready = false;
    paintView();
    showChip(key);

    if (v.model) {
      App.setBackdrop('maquette'); App.setScrim('edges');
      try { App.maquette.setLook(LOOK); App.maquette.setShot(v.model); } catch (e) { /* the model is optional */ }
      return;
    }
    App.setBackdrop('still'); App.setScrim(v.plan ? 'dark' : 'edges');
    if (v.plan) layoutPlan();
    /* "the same picture" as the shell means it: this still, and no film clip playing in its place */
    var img = imgOf(v), same = App.stillIndex === img && !App.stillClip, first = App.stillIndex < 0, f = frameOf(v), opts = { fit: 'auto', band: f.band, seconds: o.seconds || 0.9 };
    if (!same) { opts.view = f.view; if (from && from.model) opts.cut = true; }
    App.showStill(img, opts).then(function () {
      if (tok !== viewTok || !active) return;
      ready = true;
      /* the new picture is now fading in over the old one: its points wait until it is mostly there */
      showAt = same || first || R.frozenTime != null ? 0 : R.ticker.time + opts.seconds * 0.7;
      /* the same picture was already up (another chapter, or the view before): travel, never jump */
      if (same && s) { if (o.then) { camTok++; s.setView(f.view); } else { cam(f.view, 1.2, 'inOut', drift); return; } }
      if (o.then) o.then(); else drift();
    });
  }

  /* ---------- hotspots ---------- */
  function fillPanel(h) {
    panelTitle.textContent = h.copy.title;
    panelBody.textContent = h.copy.body;
    panelMore.textContent = '';
    if (h.copy.more) panelMore.appendChild(R.ui.more(h.copy.more));
    panelIn.scrollTop = 0;
  }

  function openHot(key, o) {
    o = o || {};
    var h = HOT[key], s = still(), v = VIEW[viewKey];
    if (!h || !s || !v || v.model || v.plan || v.img !== h.img || !ready) return;
    var now = R.ticker.time, instant = !!o.instant || R.frozenTime != null || calm();
    var a0 = light && !instant ? dimAmount(light, now) : 0;
    hotKey = key; explored = true;
    light = { t0: R.frozenTime != null ? 0 : now - (o.instant ? 30 : 0), t1: null, a0: a0 };
    s.reveal = h.def.reveal(light); s.overlays = [h.def.light(light)];
    s.dim = R.lerp(1, DIM, instant ? 1 : a0);
    if (instant) { camTok++; s.setView(pushView(h)); } else cam(pushView(h), PUSH, 'inOut');
    fillPanel(h);
    el.classList.add('is-hot'); el.classList.add('is-explored'); el.setAttribute('data-hot', key);
    hots.forEach(function (q) { q.btn.setAttribute('aria-expanded', q === h ? 'true' : 'false'); });
    panel.setAttribute('aria-hidden', 'false');
    placeHots();
    if (o.focus) { try { panel.focus({ preventScroll: true }); } catch (e) { panel.focus(); } }
    if (!o.silent) sfx(h.def.sound[0], h.def.sound[1]);
  }

  function clearLight() {
    var s = still();
    light = null;
    if (!s) return;
    s.reveal = null; s.overlays = []; s.dim = 0.1;
  }

  /* o.keep: the picture is about to leave, so its light and camera stay as they are.
     o.focus: true returns the focus to the point; 'auto' only when the focus is inside the panel. */
  function closeHot(o) {
    o = o || {};
    if (!hotKey) return false;
    var h = HOT[hotKey], s = still(), hadFocus = panel.contains(document.activeElement);
    hotKey = null;
    el.classList.remove('is-hot'); el.removeAttribute('data-hot');
    h.btn.setAttribute('aria-expanded', 'false');
    panel.setAttribute('aria-hidden', 'true');
    if (o.keep) light = null;
    else if (s) {
      if (o.instant || R.frozenTime != null || calm() || !light) clearLight(); else light.t1 = R.ticker.time;
      if (o.instant) { camTok++; s.setView(frameOf(VIEW[viewKey]).view); } else cam(frameOf(VIEW[viewKey]).view, PUSH, 'inOut', drift);
    }
    placeHots();                                   /* the points are back before the focus needs one */
    if ((o.focus === true || (o.focus === 'auto' && hadFocus)) && !h.btn.classList.contains('is-off')) {
      try { h.btn.focus({ preventScroll: true }); } catch (e) { h.btn.focus(); }
    } else if (hadFocus && document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (!o.silent && !o.keep) sfx('tick', { rate: 0.8 });
    return true;
  }

  /* every frame: each point rides its place in the picture; one that leaves the picture window hides */
  function placeHots() {
    var s = still(), v = VIEW[viewKey], show = active && ready && !hotKey && !!s && !!v && !v.model && !v.plan && R.ticker.time >= showAt;
    var w = show ? s.window() : null, i, h, p, on, up, t, half, dx;
    for (i = 0; i < hots.length; i++) {
      h = hots[i]; on = false;
      if (show && h.img === v.img) {
        p = s.toCss(h.at[0], h.at[1]);
        on = !!p && p.x > w.x + 26 && p.x < w.x + w.w - 26 && p.y > Math.max(w.y + 20, M.top - 4) &&
          p.y < Math.min(w.y + w.h - 22, M.bottom + (M.footUp ? 10 : -6));
        if (on) {
          t = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
          if (t !== h.t) { h.t = t; h.btn.style.transform = t; }
          up = p.y + 60 > M.bottom + (M.footUp ? 18 : 0);       /* no room underneath: the name goes above */
          if (up !== h.up) { h.up = up; h.btn.classList.toggle('is-up', up); }
          half = h.lw / 2 + 8;                                  /* near a side edge the name slides inward */
          dx = Math.round(p.x - half < 0 ? half - p.x : p.x + half > M.vw ? M.vw - half - p.x : 0);
          if (dx !== h.dx) { h.dx = dx; h.btn.style.setProperty('--sg-dx', dx + 'px'); }
        }
      }
      if (on !== h.on) { h.on = on; h.btn.classList.toggle('is-off', !on); }
    }
  }

  /* ---------- the plan ----------
     A top-down drawing in metres from the world model (SPEC.md section 4, the same numbers the
     live model is built from): x to the audience's right, z from the audience toward the stage,
     which sits at the top of the sheet. Sheet units are tenths of a metre. Two layouts: wide,
     with the notes in a margin either side, and tall, with the notes inside the drawing. */
  var PL = { half: 18, back: 11, bulge: 2, treeZ: 5.5, crown: 8, wingIn: 3.5, wingOut: 18, wingZ: 9.5, wingCurve: 2.4, wingDeep: 0.55, aisle: 2.25, tableZ: -30, dimZ: 15.4 };
  var TREES = [[-18.6, -9.5, 7.6], [-21.6, -2.5, 8.6], [-24.2, 5.5, 7.2], [-22, 13.5, 9], [-17.2, -21, 7], [-19.6, -30, 8],
    [18.9, -8, 8.1], [21.3, -1, 7.3], [23.8, 7, 8.7], [21.6, 14.5, 7.6], [17.5, -19.5, 7.3], [20.1, -29, 8.3]];   /* x, z, height */
  function sx(x) { return (x * 10).toFixed(1); }
  function sz(z) { return (-z * 10).toFixed(1); }
  function pt(x, z) { return sx(x) + ' ' + sz(z); }
  function wingZ(x) { var u = R.clamp01((Math.abs(x) - PL.wingIn) / (PL.wingOut - PL.wingIn)); return PL.wingZ - PL.wingCurve * Math.pow(u, 2.4); }
  function rowZ(z, x) { return z + 0.008 * x * x; }                      /* rows curve gently toward the stage */
  function polyD(pts) { return 'M' + pts.map(function (p) { return pt(p[0], p[1]); }).join('L'); }

  /* the two floor roots: console, aisle, steps, deck, foot of the tree */
  function planRoots() {
    var z0 = PL.tableZ + 0.6, phase = [[0.6, 2.1], [3.9, 5.2]];
    return [-1, 1].map(function (sgn, j) {
      var pts = [], z, g, spread, x, k, n = 12, a, e, u;
      for (z = z0; z < -3.05; z += 0.35) {
        g = R.smooth((z - z0) / 2.6);
        spread = 0.98 * R.smooth((z - z0) / 3.4) * (1 - 0.25 * R.smooth((z + 11) / 7));
        x = sgn * (spread + g * (0.3 * Math.sin(z * 0.46 + phase[j][0]) + 0.12 * Math.sin(z * 1.17 + phase[j][1])));
        pts.push([x, z]);
      }
      x = pts[pts.length - 1][0];
      for (k = 0; k < 4; k++) { pts.push([x, -3 + k]); x *= 0.97; }
      a = pts[pts.length - 1]; e = [sgn * 0.55, PL.treeZ - 0.7];
      for (k = 1; k <= n; k++) { u = k / n; pts.push([R.lerp(a[0], e[0], R.smooth(u)) + 0.22 * Math.sin(u * 7 + phase[j][0]) * Math.sin(Math.PI * u), R.lerp(a[1], e[1], u)]); }
      return pts;
    });
  }
  function planTwigs(mains) {
    var rnd = R.rng(31), out = [];
    mains.forEach(function (pts, j) {
      var sgn = j ? 1 : -1, i, k, x, z, ang, len, o, side;
      for (i = 9; i < pts.length - 22; i += 6 + Math.floor(rnd() * 4)) {
        side = rnd() < 0.72 ? sgn : -sgn;
        ang = Math.atan2(pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]) + side * (0.55 + rnd() * 0.5);
        len = 0.8 + rnd() * 1.4; x = pts[i][0]; z = pts[i][1]; o = [[x, z]];
        for (k = 0; k < Math.ceil(len / 0.2); k++) {
          ang += -ang * 0.07 + (rnd() - 0.5) * 0.3;
          x += Math.sin(ang) * 0.2; z += Math.cos(ang) * 0.2;
          if (Math.abs(x) > 2.05) { x = x < 0 ? -2.05 : 2.05; ang *= 0.4; }
          o.push([x, z]);
        }
        out.push(o);
      }
    });
    return out;
  }

  function drawPlan(L) {
    var o = [], k, i, s, half, zm, ze, d, u, x, rnd = R.rng(19);
    function g(n, inner) { o.push('<g class="p-in" style="--i:' + n + '">' + inner + '</g>'); }

    /* the sheet: a border, survey crosses on open ground, the living trees around the plaza */
    var m = 0.9, c = 1.5, X0 = L.x0 + m, X1 = L.x1 - m, Z0 = L.z0 + m, Z1 = L.z1 - m;
    d = '';
    [[X0, Z1, 1, -1], [X1, Z1, -1, -1], [X0, Z0, 1, 1], [X1, Z0, -1, 1]].forEach(function (q) { d += 'M' + pt(q[0] + q[2] * c, q[1]) + 'L' + pt(q[0], q[1]) + 'L' + pt(q[0], q[1] + q[3] * c); });
    s = '<path class="p-corner" d="' + d + '"/>';
    d = '';
    [-20, -10, 10, 20].forEach(function (cx) {
      [10, 0, -10, -20, -30].forEach(function (cz) {
        if (cx < L.x0 + 3 || cx > L.x1 - 3) return;
        if (Math.abs(cx) <= 19.6 && cz >= -3.5) return;                    /* not on the stage */
        if (Math.abs(cx) <= 11.6 && cz <= -5 && cz >= -28) return;         /* not in the seats */
        if (L.trees && TREES.some(function (t) { return Math.hypot(t[0] - cx, t[1] - cz) < t[2] * 0.3 + 1.6; })) return;   /* not in a tree */
        d += 'M' + pt(cx - 0.45, cz) + 'h9M' + pt(cx, cz + 0.45) + 'v9';
      });
    });
    if (d) s += '<path class="p-cross" d="' + d + '"/>';
    if (L.trees) TREES.forEach(function (t) {
      if (t[1] > 10) return;                                               /* the ones behind the stage would crowd the dimension */
      s += '<circle class="p-tree" cx="' + sx(t[0]) + '" cy="' + sz(t[1]) + '" r="' + (t[2] * 3).toFixed(1) + '"/>' +
        '<path class="p-dot" d="M' + pt(t[0] - 0.3, t[1]) + 'h6M' + pt(t[0], t[1] + 0.3) + 'v6"/>';
    });
    g(0, s);

    /* stage: the deck, and three curved steps with their edge lights */
    s = '<path class="p-deck" d="M' + pt(-PL.half, PL.back) + 'L' + pt(PL.half, PL.back) + 'L' + pt(PL.half, PL.bulge) + 'Q' + pt(0, -PL.bulge) + ' ' + pt(-PL.half, PL.bulge) + 'Z"/>';
    d = ''; var ends = [[], []];
    for (k = 0; k < 4; k++) {
      half = PL.half + 0.5 * (3 - k); zm = -3 + k; ze = zm + PL.bulge * (half / PL.half) * (half / PL.half);
      ends[0].push([-half, ze]); ends[1].push([half, ze]);
      if (k < 3) d += 'M' + pt(-half, ze) + 'Q' + pt(0, 2 * zm - ze) + ' ' + pt(half, ze);
    }
    s += '<path class="p-step" d="' + d + '"/><path class="p-line" d="' + polyD(ends[0]) + polyD(ends[1]) + '"/>';
    g(1, s);

    /* wings: two shallow bands that curve forward at their outer ends; the bright edge faces the seats */
    s = '';
    [-1, 1].forEach(function (sgn) {
      var front = [], backLine = [];
      for (i = 0; i <= 18; i++) { x = sgn * (PL.wingIn + (PL.wingOut - PL.wingIn) * i / 18); front.push([x, wingZ(x)]); backLine.push([x, wingZ(x) + PL.wingDeep]); }
      s += '<path class="p-wing" d="' + polyD(front) + 'L' + backLine.reverse().map(function (p) { return pt(p[0], p[1]); }).join('L') + 'Z"/>' +
        '<path class="p-led" d="' + polyD(front) + '"/>';
    });
    g(2, s);

    /* tree: the crown as a dashed circle, a few limbs, the trunks */
    s = '<circle class="p-crown" cx="0" cy="' + sz(PL.treeZ) + '" r="' + (PL.crown * 10) + '"/>';
    d = '';
    for (i = 0; i < 9; i++) {
      var ang = i / 9 * TAU + (rnd() - 0.5) * 0.5, len = (0.52 + 0.4 * rnd()) * PL.crown, bend = (rnd() - 0.5) * 2.4;
      var ex = Math.sin(ang) * len, ez = Math.cos(ang) * len, mx = ex / 2 + Math.cos(ang) * bend, mz = ez / 2 - Math.sin(ang) * bend;
      d += 'M' + pt(Math.sin(ang) * 0.5, PL.treeZ + Math.cos(ang) * 0.5) + 'Q' + pt(mx, PL.treeZ + mz) + ' ' + pt(ex, PL.treeZ + ez);
      var ta = ang + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.4), tl = 1.2 + rnd() * 1.3;
      d += 'M' + pt(ex * 0.62 + mx * 0.2, PL.treeZ + ez * 0.62 + mz * 0.2) + 'l' + (Math.sin(ta) * tl * 10).toFixed(1) + ' ' + (-Math.cos(ta) * tl * 10).toFixed(1);
    }
    s += '<path class="p-limb" d="' + d + '"/><circle class="p-base" cx="0" cy="' + sz(PL.treeZ) + '" r="16"/>';
    [[-0.32, 0.12], [0.36, -0.1], [0.04, 0.42]].forEach(function (q) { s += '<circle class="p-trunk" cx="' + sx(q[0]) + '" cy="' + sz(PL.treeZ + q[1]) + '" r="4.6"/>'; });
    g(3, s);

    /* seats: four blocks, one dot a guest */
    s = ''; d = '';
    [[-6, 10], [-18.6, 9]].forEach(function (blk) {
      var zf = blk[0] + 0.6, zb = blk[0] - (blk[1] - 1) * 1.05 - 0.6, a = PL.aisle, b = 11.25, r, q;
      [-1, 1].forEach(function (sgn) {
        s += '<path class="p-block" d="M' + pt(sgn * a, rowZ(zf, a)) + 'Q' + pt(sgn * (a + b) / 2, zf + 0.008 * a * b) + ' ' + pt(sgn * b, rowZ(zf, b)) +
          'L' + pt(sgn * b, rowZ(zb, b)) + 'Q' + pt(sgn * (a + b) / 2, zb + 0.008 * a * b) + ' ' + pt(sgn * a, rowZ(zb, a)) + 'Z"/>';
        for (r = 0; r < blk[1]; r++) for (q = 0; q < 13; q++) { x = sgn * (2.65 + q * 0.683); d += 'M' + pt(x, rowZ(blk[0] - r * 1.05, x)) + 'h.1'; }
      });
    });
    s += '<path class="p-seat" d="' + d + '"/>';
    g(4, s);

    /* the launch table, and the two roots of light that run from it to the tree */
    var mains = planRoots(), twigs = planTwigs(mains);
    s = '<circle class="p-halo" cx="0" cy="' + sz(PL.tableZ) + '" r="26"/>';
    s += '<path class="p-rootglow" d="' + mains.map(polyD).join('') + '"/><path class="p-twig" d="' + twigs.map(polyD).join('') + '"/><path class="p-root" d="' + mains.map(polyD).join('') + '"/>';
    s += '<rect class="p-plinth" x="-8" y="' + sz(PL.tableZ + 0.58) + '" width="16" height="11.6" rx="1.8"/>' +
      '<rect class="p-glass" x="-6.5" y="' + sz(PL.tableZ + 0.46) + '" width="13" height="9.2" rx="1.2"/>' +
      '<circle class="p-ring" cx="0" cy="' + sz(PL.tableZ) + '" r="3"/><circle class="p-seed" cx="0" cy="' + sz(PL.tableZ) + '" r="1"/>';
    s += '<g class="p-pulse"><circle class="p-pulse-halo" r="9"/><circle class="p-pulse-core" r="2.6"/></g><g class="p-pulse"><circle class="p-pulse-halo" r="9"/><circle class="p-pulse-core" r="2.6"/></g>';
    g(5, s);

    /* dimensions and leaders */
    d = 'M' + pt(-PL.half, PL.back + 0.6) + 'V' + sz(PL.dimZ + 0.7) + 'M' + pt(PL.half, PL.back + 0.6) + 'V' + sz(PL.dimZ + 0.7) + 'M' + pt(-PL.half - 0.7, PL.dimZ) + 'H' + sx(PL.half + 0.7);
    d += 'M' + pt(-PL.aisle - 0.7, L.aisleZ) + 'H' + sx(PL.aisle + 0.7);
    s = '<path class="p-dim" d="' + d + '"/>';
    d = '';
    [[-PL.half, PL.dimZ], [PL.half, PL.dimZ], [-PL.aisle, L.aisleZ], [PL.aisle, L.aisleZ]].forEach(function (q) { d += 'M' + pt(q[0] - 0.42, q[1] - 0.42) + 'l8.4 -8.4'; });
    s += '<path class="p-tick" d="' + d + '"/>';
    d = ''; u = '';
    L.leaders.forEach(function (ld) {
      d += polyD(ld.pts);
      if (ld.dot) u += '<circle class="p-end" cx="' + sx(ld.pts[0][0]) + '" cy="' + sz(ld.pts[0][1]) + '" r="1.7"/>';
    });
    s += '<path class="p-leader" d="' + d + '"/>' + u;
    g(6, s);

    plan.lines = mains.map(function (pts) { return measured(pts.map(function (p) { return [p[0] * 10, -p[1] * 10]; })); });
    return o.join('');
  }

  function wideLayout(gut, small) {
    var edge = small ? 20.5 : 27, z1 = 19, z0 = -35.4, lx = edge + 1.4;
    return {
      key: 'wide', x0: -edge - gut, x1: edge + gut, z1: z1, z0: z0, trees: !small, aisleZ: -16.6, edge: edge, gut: gut,
      leaders: [
        { pts: [[-13.1, 8.6], [-lx + 0.6, 8.6]], dot: true },             /* wings */
        { pts: [[7.6, 3], [lx - 0.6, 3]], dot: true },                    /* crown */
        { pts: [[11.25, small ? -8.5 : -13], [lx - 0.6, small ? -8.5 : -13]], dot: true },   /* seats */
        { pts: [[-PL.aisle - 0.7, -16.6], [-lx + 0.6, -16.6]] }           /* aisle */
      ],
      labels: {
        stage: { x: 0, z: PL.dimZ + 1.5, a: 'c' }, wings: { x: -lx, z: 8.6, a: 'r' }, crown: { x: lx, z: 3, a: 'l' },
        seats: { x: lx, z: small ? -8.5 : -13, a: 'l' }, aisle: { x: -lx, z: -16.6, a: 'r' }, table: { x: 0, z: PL.tableZ - 2.6, a: 'c' }
      },
      block: { x: lx, z: z0 + 1.8, w: gut - 2.6 }
    };
  }
  function tallLayout() {
    return {
      key: 'tall', x0: -20, x1: 20, z1: 19, z0: -39, trees: false, aisleZ: -16.6,
      leaders: [
        { pts: [[12.6, wingZ(12.6) - 0.1], [12.6, 6.6]], dot: true },
        { pts: [[-PL.crown, PL.treeZ], [-PL.crown - 1.3, PL.treeZ]], dot: true },
        { pts: [[11.25, -11], [12.5, -11]], dot: true },
        { pts: [[-PL.aisle - 0.7, -16.6], [-12.4, -16.6]] }
      ],
      labels: {
        stage: { x: 0, z: PL.dimZ + 1.5, a: 'c' }, wings: { x: 12.6, z: 5.3, a: 'c', w: 7.4 }, crown: { x: -PL.crown - 1.8, z: PL.treeZ, a: 'r', w: 8.4 },
        seats: { x: 13, z: -11, a: 'l', w: 6.6 }, aisle: { x: -12.9, z: -16.6, a: 'r', w: 6.7 }, table: { x: 0, z: PL.tableZ - 2.6, a: 'c' }
      },
      block: { x: 4.6, z: -37.8, w: 14.4 }
    };
  }

  /* size the sheet to the room it has, draw it, and hang the labels on it */
  function layoutPlan() {
    if (!sheet || !el) return;
    measure();
    var em = parseFloat(window.getComputedStyle(planLabels.stage).fontSize) || 14, small = M.footUp, gut = em * (small ? 9.6 : 11.5);
    var left = M.padL, top = M.padT + 2;
    var aw = Math.max(60, (small ? M.footLeft - 10 : M.vw - M.padR) - left), ah = Math.max(60, (small ? M.vh - M.padB : M.footTop - 12) - top);
    var W = wideLayout(1, small), T = tallLayout();
    var pw = Math.min(ah / (W.z1 - W.z0), (aw - 2 * gut) / (W.edge * 2)), ptl = Math.min(aw / (T.x1 - T.x0), ah / (T.z1 - T.z0));
    var wide = small || pw * 1.08 >= ptl, pxm = Math.max(1, wide ? pw : ptl), L = wide ? wideLayout(gut / pxm, small) : T;
    var w = (L.x1 - L.x0) * pxm, h = (L.z1 - L.z0) * pxm, k;
    sheet.style.width = w.toFixed(1) + 'px'; sheet.style.height = h.toFixed(1) + 'px';
    sheet.style.left = (left + (aw - w) / 2).toFixed(1) + 'px'; sheet.style.top = (top + (ah - h) / 2).toFixed(1) + 'px';
    sheet.setAttribute('data-layout', small ? 'small' : L.key);
    sheet.style.setProperty('--sg-w', R.clamp(pxm / 12, 0.7, 1.5).toFixed(2));
    var key = L.key + '|' + Math.round(w) + 'x' + Math.round(h);
    if (key === plan.key) return;
    plan.key = key;
    planSvg.setAttribute('viewBox', [sx(L.x0), sz(L.z1), ((L.x1 - L.x0) * 10).toFixed(1), ((L.z1 - L.z0) * 10).toFixed(1)].join(' '));
    planSvg.innerHTML = drawPlan(L);
    plan.sig = '';
    plan.pulses = Array.prototype.slice.call(planSvg.querySelectorAll('.p-pulse'));
    plan.crown = planSvg.querySelector('.p-crown');
    function fx(x) { return (x - L.x0) / (L.x1 - L.x0) * 100; }
    function fz(z) { return (L.z1 - z) / (L.z1 - L.z0) * 100; }
    for (k in planLabels) {
      var lb = L.labels[k], n = planLabels[k];
      if (!lb || !n.textContent) { n.hidden = true; continue; }
      n.hidden = false;
      n.setAttribute('data-a', lb.a);
      n.style.top = fz(lb.z).toFixed(2) + '%';
      n.style.left = lb.a === 'r' ? 'auto' : fx(lb.x).toFixed(2) + '%';
      n.style.right = lb.a === 'r' ? (100 - fx(lb.x)).toFixed(2) + '%' : 'auto';
      n.style.maxWidth = lb.w ? (lb.w / (L.x1 - L.x0) * 100).toFixed(2) + '%' : L.gut && lb.a !== 'c' ? ((L.gut - 2) / (L.x1 - L.x0) * 100).toFixed(2) + '%' : 'none';
    }
    planBlock.style.left = fx(L.block.x).toFixed(2) + '%';
    planBlock.style.bottom = (100 - fz(L.block.z)).toFixed(2) + '%';
    planBlock.style.width = (L.block.w / (L.x1 - L.x0) * 100).toFixed(2) + '%';
  }

  /* one small pulse runs each root from the table to the tree: the idea of the evening, on paper */
  function planTick(time) {
    if (!plan.pulses.length) return;
    var still_ = calm(), u = still_ ? 0 : time % 6.5, run = R.clamp01((u - 0.5) / 3.8), pos = R.smooth(run);
    var vis = still_ ? 0 : Math.pow(Math.sin(Math.PI * run), 0.5), glow = still_ ? 0 : R.smooth((u - 3.9) / 0.5) * (1 - R.smooth((u - 4.6) / 1.6));
    var sig = pos.toFixed(4) + '|' + vis.toFixed(3) + '|' + glow.toFixed(3);
    if (sig === plan.sig) return;                   /* nothing moved (a frozen clock, the calm version) */
    plan.sig = sig;
    plan.pulses.forEach(function (n, i) {
      var ln = plan.lines[i], p;
      if (!ln) return;
      p = at(ln, pos);
      n.setAttribute('transform', 'translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ')');
      n.style.opacity = vis.toFixed(3);
    });
    if (plan.crown) plan.crown.style.strokeOpacity = (0.7 + 0.3 * glow).toFixed(3);
  }

  /* ---------- build ---------- */
  function svgEl(tag, attrs) {
    var n = document.createElementNS('http://www.w3.org/2000/svg', tag), k;
    for (k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  }

  R.App.register({
    id: 'stage',
    backdrop: 'still',
    scrim: 'edges',
    scene: 'stage',

    mount: function (section) {
      el = section;

      /* views: the side view needs the live model */
      (S.views || []).forEach(function (v) {
        if (!v || !v.key || !v.label) return;
        if (v.model && !App.maquette) return;
        if (!v.model && !v.plan && v.img == null) return;
        views.push(v); VIEW[v.key] = v;
      });

      head = R.el('div', { class: 'ch-head sg-head' }, [
        R.el('div', { class: 'rise', style: '--i:0' }, [R.el('h2', { class: 'h-1 sg-title' }, [S.headline])]),
        R.el('div', { class: 'rise', style: '--i:2' }, [R.el('p', { class: 'lede sg-sub' }, [S.sub])])
      ]);

      /* hotspots: real buttons, named by their title */
      hotLayer = R.el('div', { class: 'sg-hots' });
      (S.hotspots || []).forEach(function (hc, i) {
        var def = HOT_DEF[hc.key];
        if (!def || !hc.title) return;
        var h = { key: hc.key, copy: hc, def: def, img: def.img, at: hotAt(def.img, hc.key), on: false, up: false, t: '', lw: 0, dx: 0 };
        h.label = R.el('span', null, [hc.title]);
        h.btn = R.el('button', {
          class: 'hotspot sg-hot is-off', type: 'button', style: '--i:' + i, 'data-hot': hc.key,
          'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-controls': 'sg-panel',
          onclick: function () { openHot(h.key, { focus: true }); }
        }, [h.label]);
        hots.push(h); HOT[h.key] = h;
        hotLayer.appendChild(h.btn);
      });

      /* the glass panel */
      panelTitle = R.el('h3', { class: 'h-2 sg-panel-title', id: 'sg-panel-title' });
      panelBody = R.el('p', { class: 'lede sg-panel-body', id: 'sg-panel-body' });
      panelMore = R.el('div', { class: 'sg-panel-more' });
      panelIn = R.el('div', { class: 'sg-panel-in scroll' }, [panelTitle, panelBody, panelMore]);
      var close = R.el('button', { class: 'btn btn--icon sg-close', type: 'button', 'aria-label': C.ui.close, title: C.ui.close, onclick: function () { closeHot({ focus: true }); } });
      close.innerHTML = R.icons.close;
      panel = R.el('aside', {
        class: 'panel sg-panel', id: 'sg-panel', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'sg-panel-title',
        'aria-describedby': 'sg-panel-body', 'aria-hidden': 'true', tabindex: '-1'
      }, [close, panelIn]);

      /* the views row and the small note beside it */
      chips = R.ui.chips({
        label: S.viewsLabel, value: views.length ? views[0].key : null,
        items: views.map(function (v) { return { key: v.key, label: v.label }; }),
        onChange: function (key) {
          if (key === viewKey) { if (hotKey) closeHot({}); return; }
          explored = true;
          sfx('tick');
          selectView(key);
        }
      });
      noteEl = R.el('p', { class: 'note illus sg-note', 'aria-live': 'polite' });
      foot = R.el('div', { class: 'sg-foot' }, [
        R.el('div', { class: 'sg-views rise', style: '--i:4' }, [R.el('span', { class: 'tag sg-tag', 'aria-hidden': 'true' }, [S.viewsLabel]), chips.el]),
        R.el('div', { class: 'sg-note-wrap rise', style: '--i:5' }, [noteEl])
      ]);

      /* the plan: an SVG drawing, with every word as real text hung on it */
      var P = S.plan || {};
      planSvg = svgEl('svg', { class: 'sg-plan-svg', 'aria-hidden': 'true', focusable: 'false', preserveAspectRatio: 'xMidYMid meet' });
      var list = R.el('ul', { class: 'sg-plan-labels' });
      ['stage', 'wings', 'crown', 'seats', 'aisle', 'table'].forEach(function (k) {
        planLabels[k] = R.el('li', { class: 'sg-plan-label num' }, [P[k] || '']);
        list.appendChild(planLabels[k]);
      });
      planBlock = R.el('div', { class: 'sg-plan-block' }, [
        P.title ? R.el('h3', { class: 'sg-plan-title' }, [P.title]) : null,
        P.note ? R.el('p', { class: 'note sg-plan-note' }, [P.note]) : null
      ]);
      sheet = R.el('div', { class: 'sg-sheet' }, [planSvg, list, planBlock]);
      planEl = R.el('div', { class: 'sg-plan', role: 'group', 'aria-label': P.title || P.label || null, 'aria-hidden': 'true' }, [sheet]);

      [planEl, hotLayer, head, panel, foot].forEach(function (n) { el.appendChild(n); });

      /* a click on the picture itself backs out of an open hotspot */
      el.addEventListener('click', function (e) { if (hotKey && (e.target === el || e.target === hotLayer)) closeHot({}); });
      viewKey = views.length ? views[0].key : '';
    },

    enter: function () {
      active = true;
      measure();
      if (!views.length) return;
      var q = R.params, askHot = HOT[q.get('hot')] || null, start = VIEW[q.get('view')] || views[0];
      if (askHot) {                                  /* a hotspot is asked for: it opens on the view it belongs to */
        var home = views.filter(function (v) { return !v.model && !v.plan && v.img === askHot.img; })[0];
        if (home) start = home; else askHot = null;
      }
      /* a clean slate, whatever was open when the chapter was left */
      hotKey = null; light = null; ready = false; viewKey = '';
      explored = !!askHot || start !== views[0];
      el.classList.remove('is-hot'); el.removeAttribute('data-hot');
      panel.setAttribute('aria-hidden', 'true');
      hots.forEach(function (h) { h.on = false; h.t = ''; h.btn.classList.add('is-off'); h.btn.setAttribute('aria-expanded', 'false'); });
      selectView(start.key, { seconds: 1.1, then: askHot ? function () { openHot(askHot.key, { instant: true, silent: true }); } : null });
    },

    leave: function () {
      active = false;
      viewTok++; camTok++;
      var s = still();
      if (hotKey) closeHot({ keep: true, silent: true });
      light = null;
      if (s) { s.reveal = null; s.overlays = []; s.dim = 0.1; }      /* nothing of ours stays on the shared picture */
      if (App.maquette) { try { App.maquette.setShot(null); } catch (e) { /* optional */ } }
    },

    /* next and previous back out of an open hotspot first; views are chosen with the chips */
    step: function () {
      if (hotKey) { closeHot({ focus: 'auto' }); return true; }
      return false;
    },

    key: function (e) {
      if (e.key === 'Escape' && hotKey) { closeHot({ focus: true }); return true; }
      var t = e.target;
      if ((e.key === 'Enter' || e.key === ' ') && t && t.closest && panel.contains(t)) {
        /* inside the panel these keys belong to the panel, not to the deck */
        var sum = t.closest('summary');
        if (sum) { sum.parentNode.open = !sum.parentNode.open; return true; }
        if (!t.closest('button')) return true;
      }
      return false;
    },

    tick: function (time) {
      if (!active) return;
      var s = still();
      if (light && s) {
        s.dim = R.lerp(1, DIM, dimAmount(light, time));         /* the rest of the picture falls back, and returns */
        if (light.t1 != null && lightAmount(light, time) <= 0.001) clearLight();
      }
      placeHots();
      if (viewKey && VIEW[viewKey] && VIEW[viewKey].plan) planTick(time);
    },

    resize: function () {
      if (!active) return;
      measure();
      var s = still(), v = VIEW[viewKey];
      if (!v) return;
      if (v.plan) layoutPlan();
      if (!s || v.model) return;
      var f = frameOf(v);
      camTok++;
      s.band = f.band;
      s.setView(hotKey && ready ? pushView(HOT[hotKey]) : f.view);
      if (!hotKey) drift();
    }
  });
})();
