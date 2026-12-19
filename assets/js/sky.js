/* Roots of the Future · sky.js  →  Roots.Sky
   Everything above the stage: a quiet star field, the seven drone formations of the aerial
   story (seed, roots, ghaf, falcon, oryx, birds, tree) and the gold willows of the finale.

   The module owns no canvas and no clock. The owner (normally the maquette) calls
     sky.draw(ctx, view, time, opts)
   once a frame; a frame is a pure function of (opts.step, opts.count, opts.drones,
   opts.fireworks, opts.fireTime, time). One documented exception: when opts.count changes while
   the clock is running, the two sets of drones cross-dissolve for sky.countFade seconds.

   World (SPEC section 4): the drones fly in the plane z = 170, formation centre (0, 78, 170),
   inside a frame 124 m wide by 64 m tall. Formations are authored in "frame metres": x right,
   y up, origin at the formation centre. The top 5 m of the frame is left empty on purpose: in the
   maquette's sky shot the frame top is the top edge of the picture.

   How a formation is made
     build<Key>()         strokes (polylines in frame metres) with a weight, a minimum drone count
                          below which the stroke is dropped, a brightness and a reveal order
     sampleFormation()    shares exactly N drones between the strokes by length x weight and
                          places them evenly; hard corners always get a drone
     buildMatch()         pairs the drones of two consecutive formations so that the total squared
                          travel is small and no two paths swap sides (see there)
   Fewer drones cost definition twice: the spacing grows, and inner detail strokes drop out.

   Reduced motion (Roots.prefs.reducedMotion): no travel, no hover, no twinkle. Formations
   cross-fade in place and a willow is a still shape that glows up and fades.

   Public API: see the end of the file. */
(function () {
  'use strict';
  var R = (window.Roots = window.Roots || {});
  if (!R.clamp || !R.rng || !R.rgba) {
    if (window.console) console.error('[roots] sky.js needs core.js loaded first');
    return;
  }

  var TAU = Math.PI * 2;
  var clamp = R.clamp, clamp01 = R.clamp01, lerp = R.lerp, smooth = R.smooth, mixRGB = R.mixRGB, rgba = R.rgba, pal = R.pal;

  var SKY = { x: 0, y: 78, z: 170, w: 124, h: 64 };          /* the formation frame in the world */
  var HALF = SKY.w / 2;
  var KEYS = ['seed', 'roots', 'ghaf', 'falcon', 'oryx', 'birds', 'tree'];
  /* The grown drawings (roots, limbs, flock) come from seeded chance. These are the settings that
     were chosen by eye from many: change a seed and the drawing is another one of its family.
     tips: how many ends the branching reaches for; reach: how far a branch runs before it
     forks (a share of the way to its targets); wander / bow: metres of sideways noise and the
     upward arch of each stretch; crown calm: smoothing passes on the canopy outline. */
  var ROOT_SEED = 77, ROOT_TIPS = 42, ROOT_REACH = 0.34, ROOT_WANDER = 1, ROOT_BOW = 0.08;
  var GHAF_SEED = 1234, GHAF_TIPS = 36, GHAF_REACH = 0.36, GHAF_BOW = 0.06;
  var BIRD_SEED = 9241, CROWN_CALM = 26;

  function smoother(t) { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); }
  /* repeatable noise in 0..1 from two integers */
  function hash(i, salt) {
    var h = Math.imul(i + 1, 0x9E3779B1) ^ Math.imul(salt + 7, 0x85EBCA6B);
    h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D);
    h = Math.imul(h ^ (h >>> 12), 0x297A2D39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }

  /* ================================================================== geometry kit */
  function seg(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1]; return Math.sqrt(dx * dx + dy * dy); }

  /* Centripetal Catmull-Rom through the control points (no loops, no overshoot at uneven
     spacing). Returns a polyline with a vertex about every `step` metres. */
  function spline(c, closed, step) {
    var n = c.length, out = [], i, j, k, last = closed ? n : n - 1;
    if (n < 3) return c.slice();
    step = step || 0.5;
    function at(q) {
      if (closed) return c[(q % n + n) % n];
      if (q < 0) return [2 * c[0][0] - c[1][0], 2 * c[0][1] - c[1][1]];
      if (q >= n) return [2 * c[n - 1][0] - c[n - 2][0], 2 * c[n - 1][1] - c[n - 2][1]];
      return c[q];
    }
    for (i = 0; i < last; i++) {
      var p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      var t1 = Math.sqrt(seg(p0, p1)) || 1e-4, t2 = t1 + (Math.sqrt(seg(p1, p2)) || 1e-4), t3 = t2 + (Math.sqrt(seg(p2, p3)) || 1e-4);
      k = Math.max(2, Math.ceil(seg(p1, p2) / step));
      for (j = 0; j < k; j++) {
        var t = t1 + (t2 - t1) * j / k, d;
        for (d = 0; d < 2; d++) {
          var a1 = (t1 - t) / t1 * p0[d] + t / t1 * p1[d];
          var a2 = (t2 - t) / (t2 - t1) * p1[d] + (t - t1) / (t2 - t1) * p2[d];
          var a3 = (t3 - t) / (t3 - t2) * p2[d] + (t - t2) / (t3 - t2) * p3[d];
          var b1 = (t2 - t) / t2 * a1 + t / t2 * a2;
          var b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3;
          if (!d) out.push([(t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2, 0]);
          else out[out.length - 1][1] = (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2;
        }
      }
    }
    if (!closed) out.push(c[n - 1].slice());
    return out;
  }

  /* Smooth runs joined end to start into one outline. The joints are hard corners: the sampler
     always puts a drone on them, so beaks, wing tips and tail corners survive at 300 drones. */
  function chain(runs, closed) {
    var pts = [], corners = closed ? [0] : [], i, s;
    for (i = 0; i < runs.length; i++) {
      s = runs[i].length > 2 ? spline(runs[i], false) : runs[i].slice();
      if (pts.length) { corners.push(pts.length - 1); s = s.slice(1); }
      pts = pts.concat(s);
    }
    return { pts: pts, corners: corners };
  }
  function mirror(run) { return run.map(function (p) { return [-p[0], p[1]]; }).reverse(); }
  /* 1-2-1 smoothing. Open: the ends stay. Closed: the list is a loop (first point not repeated). */
  function relax(p, passes, closed) {
    var k, i, q, n = p.length, a, b;
    for (k = 0; k < passes; k++) {
      q = p.map(function (v) { return v.slice(); });
      for (i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
        a = p[(i + n - 1) % n]; b = p[(i + 1) % n];
        q[i][0] = (a[0] + 2 * p[i][0] + b[0]) / 4; q[i][1] = (a[1] + 2 * p[i][1] + b[1]) / 4;
      }
      p = q;
    }
    return p;
  }
  /* Wood and roots do not run straight. Extra vertices about every `every` metres, each pushed
     sideways by up to `amount`; and every stretch between two given vertices bows upward by
     `bow` times its length (a limb arches up and over, a root spreads before it dives). The
     given vertices stay where they are. */
  function wander(p, every, amount, rnd, bow) {
    var out = [p[0]], i, k, n, l, t, nx, ny, s;
    for (i = 1; i < p.length; i++) {
      l = seg(p[i - 1], p[i]) || 1; n = Math.max(l > 3 ? 2 : 1, Math.round(l / every));
      nx = -(p[i][1] - p[i - 1][1]) / l; ny = (p[i][0] - p[i - 1][0]) / l;
      if (ny < 0) { nx = -nx; ny = -ny; }                                    /* the side that points up */
      for (k = 1; k < n; k++) {
        t = k / n; s = (rnd() - 0.5) * 2 * amount + (bow || 0) * l * 4 * t * (1 - t);
        out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t + nx * s, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t + ny * s]);
      }
      out.push(p[i]);
    }
    return out;
  }
  /* A side branch runs close beside the line it leaves for its first metres; two rows of drones
     that close read as one fat line. Cut its start back to where it is `gap` clear of the lines
     drawn before it. */
  function clearStart(p, others, gap) {
    var g2 = gap * gap, i, j, k, q, close;
    for (i = 0; i < p.length - 2; i++) {
      close = false;
      for (j = 0; j < others.length && !close; j++) {
        q = others[j];
        for (k = 0; k < q.length; k++) if ((q[k][0] - p[i][0]) * (q[k][0] - p[i][0]) + (q[k][1] - p[i][1]) * (q[k][1] - p[i][1]) < g2) { close = true; break; }
      }
      if (!close) break;
    }
    return p.slice(i);
  }
  function inPoly(x, y, poly) {
    var inside = false, n = poly.length, i, j, a, b;
    for (i = 0, j = n - 1; i < n; j = i++) {
      a = poly[i]; b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
    }
    return inside;
  }
  /* true when the point is inside the polygon and at least `margin` away from its edge (cheap test) */
  function wellInside(x, y, poly, margin) {
    return inPoly(x, y, poly) && inPoly(x + margin, y, poly) && inPoly(x - margin, y, poly) && inPoly(x, y + margin, poly) && inPoly(x, y - margin, poly);
  }
  /* Blue-noise points inside a polygon, best candidate first: any prefix of the list is evenly
     spread, so "the first k" is a good k-point scatter. */
  function scatter(poly, count, margin, rnd) {
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, out = [], i, c, k, x, y, best, bx, by, d, dd, tries;
    poly.forEach(function (p) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    for (i = 0; i < count; i++) {
      best = -1;
      for (c = 0; c < 14; c++) {
        tries = 0;
        do { x = minX + rnd() * (maxX - minX); y = minY + rnd() * (maxY - minY); } while (!wellInside(x, y, poly, margin) && ++tries < 60);
        if (tries >= 60) continue;
        d = 1e9;
        for (k = 0; k < out.length; k++) { dd = (out[k][0] - x) * (out[k][0] - x) + (out[k][1] - y) * (out[k][1] - y); if (dd < d) d = dd; }
        if (d > best) { best = d; bx = x; by = y; }
      }
      if (best >= 0) out.push([bx, by]);
    }
    return out;
  }

  /* Branching wood (limbs, roots) that reaches a set of target points from its start points.
     The targets behind a fork are split into neighbouring wedges as seen from the fork; each
     wedge gets a limb that runs part of the way toward the middle of its targets and forks
     again, down to one limb per target. Limbs cannot cross, because every group is one wedge
     seen from its own fork. Targets come in priority order: at a fork the main line is the one
     toward the best target, and a branch is as important as the target it ends on.
       starts   [[x, y], …]
       groups   for each start, the indices of the targets it serves
       o.fan    how many limbs leave a start at once (further out every fork is two-way)
       o.reach  how far toward the middle of its targets a limb runs before it forks, 0..1
       o.wig    sideways wander of a fork, as a fraction of the limb's length
     Returns branches { p: polyline, best: index of the target it ends on, start: index of its
     start, o0, o1: distance along the wood from the start at its two ends, side: true when it
     leaves another branch (its first point is then the fork) }. */
  function dendrite(starts, targets, groups, o, rnd) {
    var nodes = [], out = [], todo = [], i;
    function add(x, y, parent, best) {
      var d = parent < 0 ? 0 : nodes[parent].d + seg([x, y], [nodes[parent].x, nodes[parent].y]);
      nodes.push({ x: x, y: y, kids: [], best: best, d: d });
      if (parent >= 0) nodes[parent].kids.push(nodes.length - 1);
      return nodes.length - 1;
    }
    function middle(g) { var x = 0, y = 0; g.forEach(function (t) { x += targets[t][0]; y += targets[t][1]; }); return [x / g.length, y / g.length]; }
    function grow(pi, g, parts) {
      var P = nodes[pi], c = middle(g), ux = c[0] - P.x, uy = c[1] - P.y, n = g.length, cuts = [0], k, j, lo, hi, gap, bj, sub, L, side;
      /* the targets in the order of their direction from this fork, measured from the direction of their middle */
      var s = g.map(function (t) { var dx = targets[t][0] - P.x, dy = targets[t][1] - P.y; return [Math.atan2(ux * dy - uy * dx, ux * dx + uy * dy), t]; })
        .sort(function (a, b) { return a[0] - b[0]; });
      parts = Math.min(parts, n);
      for (k = 1; k < parts; k++) {                               /* cut at the widest gap near each even share */
        lo = Math.max(cuts[k - 1] + 1, Math.round(n * (k - 0.5) / parts)); hi = Math.max(lo, Math.min(n - (parts - k), Math.round(n * (k + 0.5) / parts)));
        gap = -1; bj = lo;
        for (j = lo; j <= hi; j++) if (s[j][0] - s[j - 1][0] > gap) { gap = s[j][0] - s[j - 1][0]; bj = j; }
        cuts.push(bj);
      }
      cuts.push(n);
      for (k = 0; k < parts; k++) {
        sub = s.slice(cuts[k], cuts[k + 1]).map(function (v) { return v[1]; });
        if (sub.length === 1) { add(targets[sub[0]][0], targets[sub[0]][1], pi, sub[0]); continue; }
        c = middle(sub); ux = c[0] - P.x; uy = c[1] - P.y; L = Math.sqrt(ux * ux + uy * uy) || 1; side = (rnd() - 0.5) * 2 * o.wig * L * o.reach;
        grow(add(P.x + ux * o.reach - uy / L * side, P.y + uy * o.reach + ux / L * side, pi, 1e9), sub, 2);
      }
    }
    function follow(from, first, start, side) {
      var pts = [[nodes[from].x, nodes[from].y]], j = first, kids, k;
      for (;;) {
        pts.push([nodes[j].x, nodes[j].y]);
        kids = nodes[j].kids.slice().sort(function (a, b) { return nodes[a].best - nodes[b].best; });
        if (!kids.length) break;
        for (k = 1; k < kids.length; k++) todo.push([j, kids[k], start]);
        j = kids[0];
      }
      out.push({ p: pts, best: nodes[j].best, start: start, o0: nodes[from].d, o1: nodes[j].d, side: side });
    }
    var roots = starts.map(function (st, k) { var r = add(st[0], st[1], -1, 1e9); if (groups[k] && groups[k].length) grow(r, groups[k], o.fan || 2); return r; });
    for (i = nodes.length - 1; i >= 0; i--) nodes[i].kids.forEach(function (c) { if (nodes[c].best < nodes[i].best) nodes[i].best = nodes[c].best; });
    roots.forEach(function (r, k) {
      var kids = nodes[r].kids.slice().sort(function (a, b) { return nodes[a].best - nodes[b].best; });
      for (i = 1; i < kids.length; i++) todo.push([r, kids[i], k]);
      if (kids.length) follow(r, kids[0], k, false);
    });
    while (todo.length) { var job = todo.pop(); follow(job[0], job[1], job[2], true); }
    out.sort(function (a, b) { return a.best - b.best; });
    return out;
  }

  /* ================================================================== strokes and sampling
     A stroke is a polyline in frame metres plus:
       closed   the polyline is a loop (the first point is repeated at the end internally)
       corners  vertex indices that must carry a drone
       w        density relative to the other strokes of the formation
       min      the stroke is used only from this many drones up
       a, size  brightness and size of its drones (inner detail is drawn a little quieter)
       tint     0 gold … 1 leaf-gold
       o0, o1   reveal order at its start and end: low values form first when a formation gathers
       oy       reveal order by height instead: the y that counts as zero
       flap     { amp, ph, fr } wing beat for a bird mark (the tips move, the body stays) */
  function stroke(pts, o) {
    o = o || {};
    var p = pts, cum = [0], i, n = p.length;
    if (o.closed && (p[0][0] !== p[n - 1][0] || p[0][1] !== p[n - 1][1])) p = p.concat([p[0]]);
    for (i = 1; i < p.length; i++) cum.push(cum[i - 1] + seg(p[i - 1], p[i]));
    return {
      p: p, cum: cum, len: cum[cum.length - 1], closed: !!o.closed, corners: o.corners || null,
      w: o.w == null ? 1 : o.w, min: o.min || 0, a: o.a == null ? 1 : o.a, size: o.size == null ? 1 : o.size, tint: o.tint || 0,
      o0: o.o0 || 0, o1: o.o1 == null ? (o.o0 || 0) : o.o1, oy: o.oy == null ? null : o.oy, flap: o.flap || null
    };
  }
  function pointAt(st, d, out) {
    var cum = st.cum, lo = 0, hi = cum.length - 1, mid, t, a, b;
    if (hi < 1) { out[0] = st.p[0][0]; out[1] = st.p[0][1]; return; }
    d = clamp(d, 0, st.len);
    while (hi - lo > 1) { mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; }
    t = (d - cum[lo]) / (cum[hi] - cum[lo] || 1); a = st.p[lo]; b = st.p[hi];
    out[0] = a[0] + (b[0] - a[0]) * t; out[1] = a[1] + (b[1] - a[1]) * t;
  }
  /* share `total` between items in proportion to their weights, at least `least` each */
  function apportion(weights, total, least) {
    var n = weights.length, out = new Array(n), sum = 0, used = 0, frac = [], i, q, spare;
    if (total < n * least) least = 0;
    for (i = 0; i < n; i++) sum += weights[i];
    spare = total - n * least;
    for (i = 0; i < n; i++) { q = sum > 0 ? spare * weights[i] / sum : spare / n; out[i] = least + Math.floor(q); used += out[i]; frac.push([q - Math.floor(q), i]); }
    frac.sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; });
    for (i = 0; used < total; i++, used++) out[frac[i % n][1]]++;
    return out;
  }
  /* k arc distances along a stroke: even, with one on every corner */
  function strokeStops(st, k) {
    var L = st.len, out = [], cd = [], i, j, runs, lens, counts;
    if (k <= 0) return out;
    if (k === 1) return [L / 2];
    if (st.corners) for (i = 0; i < st.corners.length; i++) cd.push(st.cum[Math.min(st.corners[i], st.cum.length - 1)]);
    if (!st.closed) { if (!cd.length || cd[0] > 1e-6) cd.unshift(0); if (cd[cd.length - 1] < L - 1e-6) cd.push(L); }
    runs = st.closed ? cd.length : cd.length - 1;
    if (runs < 1 || k < (st.closed ? runs : runs + 1)) {              /* too few drones for the corners: plain even spacing */
      for (i = 0; i < k; i++) out.push(st.closed ? L * i / k : L * i / (k - 1));
      return out;
    }
    lens = [];
    for (i = 0; i < runs; i++) lens.push(i < cd.length - 1 ? cd[i + 1] - cd[i] : L - cd[i] + cd[0]);
    counts = apportion(lens, st.closed ? k : k - 1, 1);
    for (i = 0; i < runs; i++) for (j = 0; j < counts[i]; j++) out.push((cd[i] + lens[i] * j / counts[i]) % (L + 1e-9));
    if (!st.closed) out.push(L);
    return out;
  }

  /* ================================================================== the seven formations */

  /* 0 · seed: an almond lying at an angle, tip up to the right, with contour rings that tighten
     toward the tip, the way the rings of light sit around the seed on the glass. */
  function buildSeed() {
    var A = 41.5, B = 27, tilt = 0.4, cs = Math.cos(tilt), sn = Math.sin(tilt), fx = 0.36 * A, strokes = [];
    var scales = [1, 0.71, 0.45, 0.22], mins = [0, 0, 400, 640];
    scales.forEach(function (s, r) {
      var p = [], k, t, x, y;
      for (k = 0; k <= 200; k++) {
        t = k / 200 * TAU;
        x = A * Math.cos(t);
        y = B * Math.sin(t) * Math.sqrt(Math.max(0, Math.sin(t / 2))) * (Math.sin(t) > 0 ? 1.05 : 0.95);
        x = fx + (x - fx) * s; y *= s;
        p.push([x * cs - y * sn - 1.5, x * sn + y * cs - 3.5]);
      }
      strokes.push(stroke(p, { closed: true, corners: [0], w: r ? 0.82 : 1, min: mins[r], a: r ? 0.86 : 1, size: r ? 0.92 : 1, o0: r * 1.05, o1: r * 1.05 + 1 }));
    });
    return { strokes: strokes };
  }

  /* 1 · roots: a small seed at the top and a root system reaching down and out from it. */
  function buildRoots() {
    var rnd = R.rng(ROOT_SEED), strokes = [], S = [0.4, 17.2], run = 0;
    /* the ground the roots take: a wide bell under the seed, deepest in the middle */
    var bell = [[-4, 12], [-21, 8.5], [-41, 3], [-55, -5.5], [-59, -14], [-53, -23], [-40, -28], [-22, -30.5], [0, -31.5], [22, -30.5], [40, -28], [53, -23],
      [59, -14], [55, -5.5], [41, 3], [21, 8.5], [4, 12]];
    var tips = scatter(bell, 80, 1, rnd).filter(function (p) { return seg(p, S) > 20; }).slice(0, ROOT_TIPS);
    var done = [];
    dendrite([S], tips, [tips.map(function (p, i) { return i; })], { fan: 5, reach: ROOT_REACH, wig: 0.14 }, rnd).forEach(function (b) {
      var p = spline(wander(b.p, 5.5, ROOT_WANDER, rnd, ROOT_BOW), false, 0.6), st;
      if (b.side) p = clearStart(p, done, 1.5);
      done.push(p);
      if (p.length < 8) return;                                              /* a stub that never got clear of its neighbour */
      st = stroke(p, { o0: b.o0, o1: b.o1 });
      run += st.len;
      st.min = run < 310 ? 0 : run < 490 ? 400 : 640;                        /* the main roots first; finer ones need more drones */
      if (st.min === 640) { st.a = 0.86; st.size = 0.92; }
      strokes.push(st);
    });
    /* the seed the roots come from */
    var sp = [], k, t, x, y, cs = Math.cos(0.5), sn = Math.sin(0.5);
    for (k = 0; k <= 60; k++) {
      t = k / 60 * TAU; x = 6.4 * Math.cos(t); y = 4.2 * Math.sin(t) * Math.sqrt(Math.max(0, Math.sin(t / 2)));
      sp.push([S[0] + x * cs - y * sn - 0.3, S[1] + 5.4 + x * sn + y * cs]);
    }
    strokes.push(stroke(sp, { closed: true, corners: [0], w: 1.5, o0: -6, o1: -1 }));
    return { strokes: strokes };
  }

  /* The ghaf of still 0 placed in the frame. Without data-shapes.js a plain umbrella tree stands in. */
  var GHAF_FALLBACK = {
    canopy: [[-0.28, 0.41], [-0.55, 0.47], [-0.86, 0.45], [-1.1, 0.53], [-1.26, 0.6], [-1.19, 0.67], [-1, 0.73], [-0.82, 0.8], [-0.9, 0.9], [-0.72, 0.97],
      [-0.45, 0.9], [-0.2, 0.89], [0, 0.93], [0.2, 0.99], [0.34, 0.98], [0.36, 0.86], [0.55, 0.82], [0.75, 0.77], [0.95, 0.73], [1.05, 0.66], [1.22, 0.63],
      [1.37, 0.54], [1.3, 0.48], [1.05, 0.48], [0.85, 0.44], [0.55, 0.43], [0.3, 0.41], [0.05, 0.45], [-0.15, 0.45]],
    trunk: [[0.3, 0.4], [0.26, 0.32], [0.16, 0.28], [0.1, 0.2], [0.095, 0.1], [0.134, 0.01], [-0.134, 0.01], [-0.065, 0.15], [-0.075, 0.22], [-0.21, 0.29],
      [-0.27, 0.35], [-0.28, 0.41], [-0.26, 0.475], [-0.16, 0.475], [-0.15, 0.4], [-0.02, 0.34], [-0.03, 0.475], [0.01, 0.475], [0.03, 0.28], [0.12, 0.33],
      [0.25, 0.39], [0.29, 0.475]]
  };
  var ghafMemo = null;
  function ghafFrame() {
    if (ghafMemo) return ghafMemo;
    var g = R.shapes && R.shapes.ghaf, ok = g && Array.isArray(g.canopy) && g.canopy.length > 8 && Array.isArray(g.trunk) && g.trunk.length > 5;
    if (!ok) g = GHAF_FALLBACK;
    var minX = 1e9, maxX = -1e9, top = 0, capY = 0, i;
    g.canopy.forEach(function (p) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); top = Math.max(top, p[1]); });
    g.trunk.forEach(function (p) { capY = Math.max(capY, p[1]); });
    /* as wide as the frame allows, a little taller than the photographed tree so it carries in the sky */
    var S = Math.min(118 / (maxX - minX), 46.5 / top), VS = 1.15, mid = (minX + maxX) / 2, base = -28.5;
    function m(p) { return [(p[0] - mid) * S, base + p[1] * S * VS]; }
    /* trunk: the polygon without the flat cuts where the three limbs enter the crown */
    var n = g.trunk.length, cap = g.trunk.map(function (p) { return p[1] > capY - 0.02; }), runs = [], starts = [], start = 0, cur, acc;
    while (start < n && !(cap[start] && !cap[(start + 1) % n])) start++;       /* begin right after a cut */
    if (start >= n) { runs.push(g.trunk.map(m)); starts.push(m([0, capY])); }
    else {
      cur = []; acc = null;
      for (i = 1; i <= n; i++) {
        var q = (start + i) % n;
        if (cap[q]) {
          if (cur.length) { runs.push(cur); cur = []; }
          if (!acc) acc = [0, 0, 0];
          acc[0] += g.trunk[q][0]; acc[1] += g.trunk[q][1]; acc[2]++;
          if (!cap[(q + 1) % n]) { starts.push(m([acc[0] / acc[2], acc[1] / acc[2]])); acc = null; }
        } else cur.push(m(g.trunk[q]));
      }
      if (cur.length) runs.push(cur);
    }
    ghafMemo = { canopy: g.canopy.map(m), trunkRuns: runs, limbStarts: starts, base: base, top: base + top * S * VS };
    return ghafMemo;
  }
  function trunkStrokes(G, w) {
    return G.trunkRuns.filter(function (r) { return r.length > 1; }).map(function (r) { return stroke(r, { w: w, oy: G.base }); });
  }

  /* The limbs of the ghaf: from the three limb stubs of the trunk to points spread evenly inside
     the photographed crown, so the bare branching fills exactly that umbrella. Each stub serves
     the part of the crown that lies in its direction as seen from inside the trunk. */
  var limbMemo = null;
  function ghafLimbs() {
    if (limbMemo) return limbMemo;
    var G = ghafFrame(), rnd = R.rng(GHAF_SEED), tips = scatter(G.canopy, GHAF_TIPS, 2.6, rnd);
    var S = G.limbStarts.slice().sort(function (a, b) { return a[0] - b[0]; }), hub = [0, 1e9], groups = S.map(function () { return []; }), edges = [], k;
    S.forEach(function (s) { hub[0] += s[0] / S.length; hub[1] = Math.min(hub[1], s[1] - 14); });
    function bearing(p) { return Math.atan2(p[0] - hub[0], p[1] - hub[1]); }             /* 0 is straight up, positive to the right */
    for (k = 0; k < S.length - 1; k++) edges.push((bearing(S[k]) + bearing(S[k + 1])) / 2);
    tips.forEach(function (p, i) { var b = bearing(p), g = 0; while (g < edges.length && b > edges[g]) g++; groups[g].push(i); });
    var done = [];
    limbMemo = [];
    dendrite(S, tips, groups, { fan: 1, reach: GHAF_REACH, wig: 0.05 }, rnd).forEach(function (b) {
      var p = spline(wander(b.p, 7, 0.4, rnd, GHAF_BOW), false, 0.6), up = S[b.start][1] - G.base;
      if (b.side) p = clearStart(p, done, 1.5);
      done.push(p);
      if (p.length >= 8) limbMemo.push({ p: p, o0: up + b.o0, o1: up + b.o1 });      /* shorter: a stub that never got clear of its neighbour */
    });
    return limbMemo;
  }

  /* 2 · ghaf: the bare tree, trunk and limbs. The boughs come first; finer branches need more drones. */
  function buildGhaf() {
    var G = ghafFrame(), strokes = trunkStrokes(G, 1.2), run = 0;
    ghafLimbs().forEach(function (b) {
      var st = stroke(b.p, { o0: b.o0, o1: b.o1 });
      run += st.len;
      st.min = run < 215 ? 0 : run < 400 ? 400 : 640;
      if (st.min === 640) { st.a = 0.86; st.size = 0.92; }
      strokes.push(st);
    });
    return { strokes: strokes };
  }

  /* 6 · tree: the finished ghaf, calm and complete. Trunk, the crown as one quiet outline (the
     photographed edge with its small lobes smoothed away), and leaf lights inside the crown. */
  function buildTree() {
    var G = ghafFrame(), rnd = R.rng(2207), strokes = trunkStrokes(G, 1.1), i, n = G.canopy.length, dense = [], span = G.top - G.base;
    for (i = 0; i < n; i++) {
      var a = G.canopy[i], b = G.canopy[(i + 1) % n], k = Math.max(1, Math.round(seg(a, b) / 0.8)), j;
      for (j = 0; j < k; j++) dense.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]);
    }
    strokes.push(stroke(relax(dense, CROWN_CALM, true), { closed: true, tint: 1, o0: 0, o1: 0 }));
    return {
      strokes: strokes,
      leaves: { pts: scatter(G.canopy, 340, 2.6, rnd), tint: 1, a: 0.8, size: 0.9, share: function (N) { return clamp((N - 170) / 1900, 0.05, 0.36); } },
      /* trunk first, then the crown from the low boughs up, each light at its own moment, like leaves settling */
      order: function (pt, i) { return pt.tint < 0.5 ? (pt.y - G.base) / span * 0.25 : 0.3 + 0.55 * hash(i, 61) + 0.45 * (pt.y - G.base) / span; }
    };
  }

  /* 3 · falcon: soaring, seen from below. What says falcon and not eagle or dove: wings broad
     where they meet the body and drawn out to a single sharp point (no fingers), the hand of
     the wing angled back from the wrist; a compact head sunk between the shoulders, turned so
     the short hooked beak shows; a long tail, fanned. Inner lines join from 430 drones (body,
     the arm of the wing), 480 (primaries, tail feathers) and 640 (secondaries). */
  function buildFalcon() {
    var K = 58;                                               /* half the wingspan in metres; the drawing below is in half-spans */
    function m(run) { return run.map(function (p) { return [p[0] * K, p[1] * K + 1.1]; }); }
    var arm = m([[0.095, 0.205], [0.2, 0.258], [0.34, 0.298], [0.47, 0.306]]);                     /* shoulder to wrist */
    var hand = m([[0.47, 0.306], [0.62, 0.268], [0.77, 0.19], [0.9, 0.094], [1, 0]]);              /* wrist to tip */
    var trail = m([[1, 0], [0.9, 0.012], [0.78, 0.012], [0.66, -0.002], [0.54, -0.024], [0.42, -0.05], [0.3, -0.076], [0.19, -0.096], [0.1, -0.104]]);
    var tailR = m([[0.1, -0.104], [0.088, -0.17], [0.09, -0.26], [0.104, -0.36], [0.118, -0.432]]);
    var tailEnd = m([[0.118, -0.432], [0.064, -0.46], [0, -0.47], [-0.064, -0.46], [-0.118, -0.432]]);
    var head = m([[-0.095, 0.205], [-0.078, 0.248], [-0.066, 0.288], [-0.04, 0.325], [0, 0.338], [0.04, 0.332], [0.064, 0.318]]);
    var beakTop = m([[0.064, 0.318], [0.092, 0.318], [0.114, 0.3], [0.118, 0.268]]);
    var beakLow = m([[0.118, 0.268], [0.1, 0.284], [0.08, 0.288]]);
    var throat = m([[0.08, 0.288], [0.074, 0.258], [0.08, 0.228], [0.095, 0.205]]);
    var o = chain([head, beakTop, beakLow, throat, arm, hand, trail, tailR, tailEnd, mirror(tailR), mirror(trail), mirror(hand), mirror(arm)], true);
    var strokes = [stroke(o.pts, { closed: true, corners: o.corners })];
    function inner(run, min, w, both) {
      var p = m(run);
      if (p.length > 2) p = spline(p, false);
      strokes.push(stroke(p, { min: min, w: w, a: 0.8, size: 0.9 }));
      if (both) strokes.push(stroke(mirror(p), { min: min, w: w, a: 0.8, size: 0.9 }));
    }
    strokes.push(stroke(m([[0.034, 0.302], [0.038, 0.306]]), { w: 1 }));                           /* the eye: one drone */
    inner([[0.09, 0.17], [0.104, 0.08], [0.106, -0.02], [0.098, -0.09]], 430, 0.6, true);          /* body */
    inner([[0.16, 0.18], [0.29, 0.218], [0.43, 0.232], [0.59, 0.196], [0.75, 0.124], [0.9, 0.034]], 430, 0.6, true);   /* the arm of the wing */
    [[[0.61, 0.186], [0.68, 0.014]], [[0.71, 0.142], [0.795, 0.026]], [[0.81, 0.09], [0.89, 0.024]]].forEach(function (f) { inner(f, 480, 0.45, true); });   /* primaries */
    inner([[0, -0.2], [0, -0.458]], 480, 0.45, false);                                             /* tail feathers */
    inner([[0.036, -0.2], [0.06, -0.448]], 480, 0.45, true);
    [[[0.5, 0.218], [0.55, -0.016]], [[0.4, 0.23], [0.42, -0.042]], [[0.3, 0.22], [0.3, -0.068]], [[0.2, 0.196], [0.19, -0.088]]].forEach(function (f) { inner(f, 640, 0.45, true); });   /* secondaries */
    return {
      strokes: strokes,
      order: function (pt) { return Math.abs(pt.x) + (27 - pt.y) * 0.05; },                        /* the body first, the wings open outward */
      motion: function (pt) { pt.my = 0.7 * Math.pow(Math.abs(pt.x) / K, 2); pt.mph = 0; pt.mfr = 0.5; }   /* the wing tips flex as it soars */
    };
  }

  /* 4 · oryx: the drone lights of still 2, exactly as extracted. Fewer drones: the lights are
     thinned where they crowd, so the figure stays whole. More drones: the widest gaps along the
     drawn strokes are filled. Without data-shapes.js a plain leaping outline stands in. */
  var ORYX_FALLBACK = [
    [[-0.62, -0.1], [-0.35, -0.08], [-0.05, 0], [0.25, 0.07], [0.5, 0.15], [0.68, 0.3], [0.74, 0.36]],
    [[0.72, 0.36], [0.45, 0.45], [0.2, 0.51], [-0.01, 0.545]],
    [[0.75, 0.37], [0.5, 0.5], [0.25, 0.585], [0.01, 0.643]],
    [[0.74, 0.36], [0.84, 0.3], [0.93, 0.19], [1, 0.1], [0.97, 0.06], [0.9, 0.09], [0.8, 0.115], [0.74, 0.1]],
    [[0.74, 0.1], [0.66, 0], [0.63, -0.07], [0.56, -0.12]],
    [[0.56, -0.12], [0.7, -0.13], [0.84, -0.12], [0.85, -0.16], [0.79, -0.2], [0.72, -0.24], [0.66, -0.29]],
    [[0.5, -0.14], [0.6, -0.19], [0.74, -0.17], [0.9, -0.28], [0.87, -0.33], [0.79, -0.39]],
    [[0.5, -0.2], [0.3, -0.23], [0.1, -0.25], [-0.1, -0.23], [-0.3, -0.3]],
    [[-0.3, -0.3], [-0.45, -0.36], [-0.6, -0.45], [-0.72, -0.55], [-0.87, -0.64]],
    [[-0.43, -0.25], [-0.6, -0.31], [-0.75, -0.42], [-0.9, -0.53], [-1, -0.59]],
    [[-0.62, -0.1], [-0.72, -0.14], [-0.79, -0.2], [-0.91, -0.2]],
    [[-0.62, -0.1], [-0.6, -0.2], [-0.52, -0.27], [-0.43, -0.25]]
  ];
  function buildOryx() {
    var o = R.shapes && R.shapes.oryxLeap, ok = o && Array.isArray(o.points) && o.points.length > 60, SC = 42.5, CY = -2.5;
    if (!ok) {
      return { strokes: ORYX_FALLBACK.map(function (r) { return stroke(spline(r.map(function (p) { return [p[0] * SC, p[1] * SC + CY]; }), false)); }),
        order: function (pt) { return pt.x + pt.y * 0.5; } };
    }
    var base = o.points.map(function (p) { return [p[0] * SC, p[1] * SC + CY]; }), n = base.length;
    /* stroke membership: link[i] is set when point i and i + 1 belong to the same drawn stroke */
    var link = new Uint8Array(n), keep = new Uint8Array(n), i;
    if (Array.isArray(o.strokes)) o.strokes.forEach(function (r) { for (i = r[0]; i < r[0] + r[1] - 1 && i < n - 1; i++) link[i] = 1; if (r[1] >= 8) { keep[r[0]] = 1; keep[Math.min(n - 1, r[0] + r[1] - 1)] = 1; } });
    else for (i = 0; i < n - 1; i++) link[i] = seg(base[i], base[i + 1]) < 3 ? 1 : 0;
    return {
      dots: function (N) {
        var pts = base.map(function (p) { return p.slice(); }), a, b, j, bi, v, gaps, out = [];
        if (N < n) {
          /* sample elimination: again and again drop one of the two closest lights, the one that
             is also nearer to its next neighbour. Each light remembers its nearest neighbour. */
          var alive = new Uint8Array(n), nn = new Int32Array(n), nd = new Float32Array(n), left = n, d1, d2, drop;
          var nearest = function (q, skip) {
            var best = 1e9, bq = -1, k, d;
            for (k = 0; k < n; k++) {
              if (!alive[k] || k === q || k === skip) continue;
              d = (pts[k][0] - pts[q][0]) * (pts[k][0] - pts[q][0]) + (pts[k][1] - pts[q][1]) * (pts[k][1] - pts[q][1]);
              if (d < best) { best = d; bq = k; }
            }
            nn[q] = bq; nd[q] = best;
            return best;
          };
          for (j = 0; j < n; j++) alive[j] = 1;
          for (j = 0; j < n; j++) nearest(j, -1);
          while (left > N) {
            a = -1;
            for (j = 0; j < n; j++) if (alive[j] && (a < 0 || nd[j] < nd[a])) a = j;
            b = nn[a];
            if (keep[a] !== keep[b]) drop = keep[a] ? b : a;                 /* stroke ends (horn tips, hooves) stay */
            else { d1 = nearest(a, b); d2 = nearest(b, a); drop = d1 < d2 ? a : b; }
            alive[drop] = 0; left--;
            for (j = 0; j < n; j++) if (alive[j] && (nn[j] === drop || j === a || j === b)) nearest(j, -1);
          }
          for (j = 0; j < n; j++) if (alive[j]) out.push({ x: pts[j][0], y: pts[j][1] });
          return out;
        }
        /* densify: split the widest gap between neighbours of the same stroke, again and again */
        gaps = [];
        for (i = 0; i < n - 1; i++) if (link[i]) gaps.push([pts[i], pts[i + 1], seg(pts[i], pts[i + 1])]);
        while (pts.length < N && gaps.length) {
          bi = 0;
          for (j = 1; j < gaps.length; j++) if (gaps[j][2] > gaps[bi][2]) bi = j;
          a = gaps[bi][0]; b = gaps[bi][1]; v = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
          pts.push(v); gaps[bi] = [a, v, gaps[bi][2] / 2]; gaps.push([v, b, gaps[bi][2]]);
        }
        return pts.map(function (p) { return { x: p[0], y: p[1] }; });
      },
      outline: function () {                                              /* for previews of the drawing itself */
        var out = [], cur = [base[0]];
        for (i = 0; i < n - 1; i++) { if (link[i]) cur.push(base[i + 1]); else { out.push(cur); cur = [base[i + 1]]; } }
        out.push(cur);
        return out;
      },
      order: function (pt) { return pt.x + pt.y * 0.5; }                    /* from the hind hooves to the horn tips */
    };
  }

  /* 5 · birds: a loose flock streaming up to the right, near birds large and low, far ones small
     and high. Each mark is two arched wings meeting at the body. More drones: more birds. */
  function buildBirds() {
    var rnd = R.rng(BIRD_SEED), NB = 44, placed = [], strokes = [], i, s, span, x, y, tries, ok, k;
    function gauss() { return (rnd() + rnd() + rnd() - 1.5) / 1.5; }
    for (i = 0; i < NB; i++) {
      for (tries = 0, ok = false; tries < 400 && !ok; tries++) {
        s = rnd(); span = (12.6 - 6.2 * s) * (0.86 + 0.28 * rnd());
        x = lerp(-46, 48, s) + gauss() * 9; y = lerp(-13, 15, s) + gauss() * 12.5;
        if (Math.abs(x) > 60 - span / 2 || y > 25.5 - span * 0.14 || y < -29 + span * 0.1) continue;
        ok = true;
        for (k = 0; k < placed.length; k++) if (Math.abs(placed[k][0] - x) < (placed[k][2] + span) * 0.55 && Math.abs(placed[k][1] - y) < (placed[k][2] + span) * 0.17 + 2) { ok = false; break; }
      }
      if (!ok) continue;
      placed.push([x, y, span]);
      var hw = 0.1 + rnd() * 0.06, ht = -0.03 + rnd() * 0.14, bank = 0.12 + (rnd() - 0.5) * 0.44, cs = Math.cos(bank), sn = Math.sin(bank), lift = 0.82 + rnd() * 0.36;
      var wing = spline([[0, 0], [0.11, hw * 0.72], [0.25, hw], [0.39, lerp(hw, ht, 0.55)], [0.5, ht]], false, 0.02);
      var mark = wing.slice().reverse().map(function (p) { return [-p[0] * lift, p[1]]; }).concat(wing.slice(1));       /* left tip … body … right tip */
      mark = mark.map(function (p) { return [x + (p[0] * cs - p[1] * sn) * span, y + (p[0] * sn + p[1] * cs) * span]; });
      strokes.push(stroke(mark, { corners: [wing.length - 1], min: i < 23 ? 0 : i < 33 ? 400 : 640, o0: i, o1: i,
        flap: { amp: span * 0.07, ph: rnd() * TAU, fr: 1.5 + rnd() * 0.9 } }));
    }
    return { strokes: strokes, order: function (pt) { return hash(pt.o | 0, 23) * 10 + Math.abs(pt.u - 0.5); } };
  }

  var BUILD = { seed: buildSeed, roots: buildRoots, ghaf: buildGhaf, falcon: buildFalcon, oryx: buildOryx, birds: buildBirds, tree: buildTree };
  var specMemo = {};
  function spec(key) { return specMemo[key] || (specMemo[key] = BUILD[key]()); }

  /* ------------------------------------------------------------ formation → N drones
     Result: typed arrays per drone. g is the reveal rank 0..1; (mx, my, mph, mfr) a slow secondary
     motion (falcon wing tips, bird wings); hph and hfr the hover drift. */
  var formMemo = {};
  function normCount(c) { c = Math.round(+c || 500); return c < 60 ? 60 : c > 2000 ? 2000 : c; }
  function sampleFormation(key, N) {
    var id = key + ':' + N;
    if (formMemo[id]) return formMemo[id];
    var sp = spec(key), pts = [], tmp = [0, 0], i, leaves = 0;
    if (sp.dots) pts = sp.dots(N);
    else {
      if (sp.leaves) { leaves = Math.min(sp.leaves.pts.length, Math.round(N * sp.leaves.share(N))); }
      var act = sp.strokes.filter(function (s) { return s.min <= N; });
      var counts = apportion(act.map(function (s) { return s.len * s.w; }), N - leaves, 1);
      act.forEach(function (st, si) {
        strokeStops(st, counts[si]).forEach(function (d) {
          pointAt(st, d, tmp);
          var u = st.len > 0 ? d / st.len : 0, pt = { x: tmp[0], y: tmp[1], o: st.oy == null ? st.o0 + (st.o1 - st.o0) * u : tmp[1] - st.oy, u: u, a: st.a, size: st.size, tint: st.tint };
          if (st.flap) { pt.my = st.flap.amp * Math.pow(Math.abs(2 * u - 1), 1.6); pt.mph = st.flap.ph; pt.mfr = st.flap.fr; }
          pts.push(pt);
        });
      });
      for (i = 0; i < leaves; i++) pts.push({ x: sp.leaves.pts[i][0], y: sp.leaves.pts[i][1], o: 0, u: 0, a: sp.leaves.a, size: sp.leaves.size, tint: sp.leaves.tint });
    }
    /* never long or short: the matching needs equal sets (cannot happen with the builders above) */
    while (pts.length > N) pts.pop();
    while (pts.length < N) pts.push({ x: (hash(pts.length, 3) - 0.5) * 20, y: (hash(pts.length, 4) - 0.5) * 20, o: 0 });
    var F = { n: N, x: new Float32Array(N), y: new Float32Array(N), g: new Float32Array(N), a: new Float32Array(N), size: new Float32Array(N), tint: new Float32Array(N),
      mx: new Float32Array(N), my: new Float32Array(N), mph: new Float32Array(N), mfr: new Float32Array(N), hph: new Float32Array(N), hfr: new Float32Array(N) };
    var ord = [], salt = KEYS.indexOf(key) * 97 + 5;
    for (i = 0; i < N; i++) {
      var p = pts[i];
      if (sp.motion) sp.motion(p);
      F.x[i] = p.x; F.y[i] = p.y; F.a[i] = (p.a == null ? 1 : p.a) * (0.86 + 0.14 * hash(i, salt)); F.size[i] = p.size == null ? 1 : p.size; F.tint[i] = p.tint || 0;
      F.mx[i] = p.mx || 0; F.my[i] = p.my || 0; F.mph[i] = p.mph || 0; F.mfr[i] = p.mfr || 0;
      F.hph[i] = hash(i, salt + 1) * TAU; F.hfr[i] = 0.45 + 0.5 * hash(i, salt + 2);
      ord.push([sp.order ? sp.order(p, i) : p.o || 0, i]);
    }
    ord.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    for (i = 0; i < N; i++) F.g[ord[i][1]] = N > 1 ? i / (N - 1) : 0;
    return (formMemo[id] = F);
  }

  /* ------------------------------------------------------------ who flies where
     For two consecutive formations A and B: to[i] is the light of B that drone i of A flies to.
     First a coarse pairing by cutting both clouds in half again and again along their longer
     side; then swaps, until no two drones would both fly shorter by trading targets. For squared
     distance that end state has a simple meaning: if drone i starts to the left of drone j it
     also ends on that side of it (same for any direction), so paths never weave through each
     other and the cloud moves like a slow fluid. Identity is per transition: at a whole step
     every drone sits on a formation light, so nothing has to be carried across. */
  var TRANSIT = [
    { D: 0.52, bow: 0.1, jit: 0.05 },             /* seed → roots: the roots run out from the seed */
    { D: 0.52, bow: -0.1, jit: 0.05 },            /* roots → ghaf: trunk first, then limbs, then twigs */
    { D: 0.45, bow: 0.11, jit: 0.08 },            /* ghaf → falcon: body first, the wings open */
    { D: 0.45, bow: -0.09, jit: 0.08 },           /* falcon → oryx: drawn from the hind hooves to the horns */
    { D: 0.36, bow: 0.13, jit: 0.3 },             /* oryx → birds: the figure scatters */
    { D: 0.5, bow: 0, jit: 0.2, sway: 2.4 }       /* birds → tree: lights drift down and settle as leaves */
  ];
  var matchMemo = {};
  function buildMatch(k, N) {
    var id = k + ':' + N;
    if (matchMemo[id]) return matchMemo[id];
    var A = sampleFormation(KEYS[k], N), B = sampleFormation(KEYS[k + 1], N), ia = [], ib = [], to = new Int32Array(N), i, j;
    for (i = 0; i < N; i++) { ia.push(i); ib.push(i); }
    (function cut(lo, hi) {
      if (hi - lo < 2) return;
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, q, mid = (lo + hi) >> 1, byX, sa, sb;
      for (q = lo; q < hi; q++) { x0 = Math.min(x0, A.x[ia[q]], B.x[ib[q]]); x1 = Math.max(x1, A.x[ia[q]], B.x[ib[q]]); y0 = Math.min(y0, A.y[ia[q]], B.y[ib[q]]); y1 = Math.max(y1, A.y[ia[q]], B.y[ib[q]]); }
      byX = x1 - x0 >= y1 - y0;
      sa = ia.slice(lo, hi).sort(function (a, b) { return byX ? A.x[a] - A.x[b] : A.y[a] - A.y[b]; });
      sb = ib.slice(lo, hi).sort(function (a, b) { return byX ? B.x[a] - B.x[b] : B.y[a] - B.y[b]; });
      for (q = lo; q < hi; q++) { ia[q] = sa[q - lo]; ib[q] = sb[q - lo]; }
      cut(lo, mid); cut(mid, hi);
    })(0, N);
    for (i = 0; i < N; i++) to[ia[i]] = ib[i];
    var sx = A.x, sy = A.y, tx = B.x, ty = B.y, swapped = true, sweeps = 0, six, siy, ti, tix, tiy, a;
    while (swapped && sweeps++ < 60) {
      swapped = false;
      for (i = 0; i < N - 1; i++) {
        six = sx[i]; siy = sy[i]; ti = to[i]; tix = tx[ti]; tiy = ty[ti];
        for (j = i + 1; j < N; j++) {
          a = to[j];
          if ((six - sx[j]) * (tix - tx[a]) + (siy - sy[j]) * (tiy - ty[a]) < -1e-4) { to[i] = a; to[j] = ti; ti = a; tix = tx[a]; tiy = ty[a]; swapped = true; }
        }
      }
    }
    /* departures are staggered by the reveal order of the place each drone is going to */
    var T = TRANSIT[k], delay = new Float32Array(N);
    for (i = 0; i < N; i++) delay[i] = T.D * ((1 - T.jit) * B.g[to[i]] + T.jit * hash(i, 300 + k));
    return (matchMemo[id] = { to: to, delay: delay, sweeps: sweeps });
  }

  /* ================================================================== sprites */
  var LADDER = [4, 6, 8, 10, 12, 14, 16, 20, 24, 32, 40, 48, 64, 96, 128, 192, 256, 384];
  function ladderIndex(px) { for (var i = 0; i < LADDER.length - 1; i++) if (LADDER[i] >= px) return i; return LADDER.length - 1; }
  /* profile: [stop, [r,g,b], alpha, stop, [r,g,b], alpha, …] from the centre out */
  function spriteSet(profile) { var s = []; s.profile = profile; return s; }
  function pick(set, px) {
    var i = ladderIndex(px), c = set[i], g, r, gr, k, p = set.profile;
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = LADDER[i];
    g = c.getContext('2d'); r = LADDER[i] / 2; gr = g.createRadialGradient(r, r, 0, r, r, r);
    for (k = 0; k < p.length; k += 3) gr.addColorStop(p[k], rgba(p[k + 1], p[k + 2]));
    g.fillStyle = gr; g.fillRect(0, 0, LADDER[i], LADDER[i]);
    return (set[i] = c);
  }
  /* a drone light: hot core, tight warm halo. The lit dot is about a fifth of the sprite. */
  var TINTS = 5, DRONE = [];
  (function () {
    for (var q = 0; q < TINTS; q++) {
      var t = q / (TINTS - 1), core = mixRGB([255, 246, 222], [255, 252, 238], t), mid = mixRGB(pal.goldHi, [250, 240, 194], t), halo = mixRGB([238, 160, 72], [226, 198, 112], t);
      DRONE.push(spriteSet([0, core, 1, 0.1, mid, 0.96, 0.21, mixRGB(mid, halo, 0.55), 0.52, 0.4, halo, 0.14, 0.68, halo, 0.04, 1, halo, 0]));
    }
  })();
  var STAR_COOL = spriteSet([0, [226, 234, 255], 1, 0.4, [200, 216, 255], 0.5, 1, [170, 196, 255], 0]);
  var STAR_WARM = spriteSet([0, [255, 242, 222], 1, 0.4, [255, 226, 190], 0.5, 1, [255, 206, 160], 0]);
  var SOFT_GOLD = spriteSet([0, pal.gold, 1, 0.16, pal.gold, 0.68, 0.38, pal.amber, 0.27, 0.66, pal.amber, 0.07, 1, pal.amber, 0]);
  var SPARK = spriteSet([0, [255, 248, 226], 1, 0.14, pal.goldHi, 0.92, 0.34, pal.gold, 0.4, 0.62, pal.amber, 0.1, 1, pal.amber, 0]);

  /* ================================================================== gold willow
     One shell: about a hundred stars thrown out evenly over a sphere while the shell is still
     climbing, slowed hard by the air, then pulled down. Each star leaves embers along its path
     that hang, sink a little and die, so a trail is the star's whole arc: out, over and down,
     like a weeping branch. The strands are what the eye reads; heads and embers only glitter.
       position(tau) = r * dir * (1 - e^(-k tau))  +  fall * (tau - (1 - e^(-k tau)) / k)
     Closed form, so any age can be drawn directly.
     Cost (measured on an integrated graphics chip, where a full sky of these was the dearest
     thing in the film): a line wider than one pixel goes through the general stroker, about
     eight times the price of a hairline, so a strand is always a hairline and carries its
     weight in its alpha; a strand is three curves, not a dozen straight pieces, and all strands
     of a shell are stroked together, in three passes from the dim old end to the bright head;
     everything an ember needs is worked out once per shell pattern and not per frame; all
     sparks of a shell come from one sprite; what is too dim to see is not drawn. */
  var WILLOW_LIFE = 8, W_DRAG = 1.7, W_FALL = 0.3, W_SINK = 0.03, W_WIND = 0.012, W_MAX = 112, W_EMBERS = 3, W_PARTS = 3, W_PTS = 2 * W_PARTS + 1, PHI = 0.6180339887;
  var W_COL = [rgba([212, 138, 58], 1), rgba([236, 180, 96], 1), rgba([255, 226, 156], 1)], W_ALPHA = [0.14, 0.38, 0.92];      /* a strand from its old end to its head */
  var wTrail = new Float32Array(W_MAX * W_PTS * 2), wState = new Float32Array(W_MAX);
  var willowMemo = {};
  function willowStars(seed) {
    var id = seed & 63, o = willowMemo[id], rnd, j, m, i, zz, rr, th, v, tau, e;
    if (o) return o;
    rnd = R.rng(id * 2654435 + 97);
    o = { vx: new Float32Array(W_MAX), vy: new Float32Array(W_MAX), burn: new Float32Array(W_MAX), hold: new Float32Array(W_MAX), lit: new Float32Array(W_MAX), ph: new Float32Array(W_MAX),
      et: new Float32Array(W_MAX * W_EMBERS), ex: new Float32Array(W_MAX * W_EMBERS), ey: new Float32Array(W_MAX * W_EMBERS), ep: new Float32Array(W_MAX * W_EMBERS) };
    for (j = 0; j < W_MAX; j++) {
      zz = 1 - 2 * (j + 0.5) / W_MAX; rr = Math.sqrt(1 - zz * zz); th = j * 2.39996323 + rnd() * 0.7;       /* golden-angle spiral: even on the sphere */
      v = 0.78 + 0.34 * rnd();
      o.vx[j] = rr * Math.cos(th) * v; o.vy[j] = rr * Math.sin(th) * v + 0.24;                             /* the climb left in the shell lifts the whole crown into a dome */
      o.burn[j] = 3.4 + 1.8 * rnd(); o.hold[j] = 3 + 1.2 * rnd(); o.lit[j] = 0.65 + 0.35 * rnd(); o.ph[j] = rnd();
      for (m = 0; m < W_EMBERS; m++) {                                                                     /* embers: when each is shed, and where the star is then */
        i = j * W_EMBERS + m; tau = o.burn[j] * (0.1 + 0.88 * rnd()); e = 1 - Math.exp(-W_DRAG * tau);
        o.et[i] = tau; o.ex[i] = o.vx[j] * e + W_WIND * tau; o.ey[i] = -o.vy[j] * e + W_FALL * (tau - e / W_DRAG); o.ep[i] = rnd();
      }
    }
    return (willowMemo[id] = o);
  }
  /* top: nothing above this y can be seen (0 for a canvas, -Infinity when that is not known) */
  function drawWillow(ctx, x, y, r, age, strength, seed, calm, top) {
    if (!(age >= 0) || age >= WILLOW_LIFE || !(strength > 0.004) || !(r > 2)) return;
    var S = willowStars(seed | 0), nt = Math.round(clamp(r * 0.5 + 30, 40, W_MAX)), step = W_MAX / nt, pose = calm ? 3.1 : age;
    var env = calm ? smooth(age / 1.8) * (1 - smooth((age - 4) / 3.6)) : smooth(age / 0.16) * (1 - smooth((age - 4.6) / 3.4));
    var wt = clamp(r / 120, 0.8, 1.6), tick = Math.floor(age * 11), j, q, m, k, c, i, o, tau, e, th, tt, dead, a, u, sz, any, sp;
    var s = clamp01(strength) * env;
    if (s <= 0.015) return;
    /* the glow the shell throws on the haze around it, its hot heart, and the flash of the break */
    sz = r * 2.1;
    if (y + r * 1.35 > top) { ctx.globalAlpha = Math.min(1, 0.17 * s); ctx.drawImage(pick(SOFT_GOLD, sz), x - sz / 2, y - sz / 2 + r * 0.3, sz, sz); }
    a = 1 - smooth((pose - 1.6) / 2.6);
    if (a > 0.01) { sz = r * 0.62; ctx.globalAlpha = Math.min(1, 0.5 * s * a); ctx.drawImage(pick(SOFT_GOLD, sz), x - sz / 2, y - sz / 2, sz, sz); }
    if (!calm && age < 0.55) { a = 1 - age / 0.55; sz = r * (0.5 + age * 1.3); ctx.globalAlpha = Math.min(1, 0.6 * a * a * clamp01(strength)); ctx.drawImage(pick(SOFT_GOLD, sz), x - sz / 2, y - sz / 2, sz, sz); }
    /* every strand as W_PTS points, from its dying end to its head: the ends and the middle of each of its W_PARTS curves */
    for (q = 0; q < nt; q++) {
      j = Math.floor(q * step);
      th = Math.min(pose, S.burn[j]); tt = Math.max(0, pose - S.hold[j]);
      wState[q] = 0;
      if (tt >= th) continue;
      dead = pose > S.burn[j] ? 1 - (pose - S.burn[j]) / S.hold[j] : 1;                                    /* a burnt-out star: its trail thins away */
      for (m = 0, o = q * W_PTS * 2; m < W_PTS; m++, o += 2) {
        tau = tt + (th - tt) * m / (W_PTS - 1); e = 1 - Math.exp(-W_DRAG * tau);
        wTrail[o] = x + r * (S.vx[j] * e + W_WIND * tau);
        wTrail[o + 1] = y + r * (-S.vy[j] * e + W_FALL * (tau - e / W_DRAG) + W_SINK * (pose - tau));
      }
      /* a strand rises and then falls, so its lowest point is one of its ends */
      if (wTrail[o - 1] < top && wTrail[o - 2 * W_PTS + 1] < top) continue;
      wState[q] = Math.max(0.02, dead * S.lit[j]);
    }
    ctx.lineWidth = Math.min(1, wt); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    u = s * Math.max(1, wt);                                                                             /* the width a hairline cannot have, as brightness */
    for (c = 0; c < 2; c++) {                                                                            /* the strong strands, then the fading ones */
      for (k = 0; k < W_PARTS; k++) {
        a = W_ALPHA[k] * u * (c ? 0.34 : 0.82);
        if (a < 0.012) continue;
        ctx.beginPath(); any = false;
        for (q = 0; q < nt; q++) {
          if (wState[q] <= 0 || (wState[q] > 0.6) !== (c === 0)) continue;
          o = (q * W_PTS + k * 2) * 2;                                                                    /* a curve through three points: its control point is 2 mid - (ends) / 2 */
          ctx.moveTo(wTrail[o], wTrail[o + 1]);
          ctx.quadraticCurveTo(2 * wTrail[o + 2] - 0.5 * (wTrail[o] + wTrail[o + 4]), 2 * wTrail[o + 3] - 0.5 * (wTrail[o + 1] + wTrail[o + 5]), wTrail[o + 4], wTrail[o + 5]);
          any = true;
        }
        if (!any) continue;
        ctx.strokeStyle = W_COL[k]; ctx.globalAlpha = a > 1 ? 1 : a; ctx.stroke();
      }
    }
    sp = pick(SPARK, wt * 5.4);
    for (q = 0; q < nt; q++) {
      if (wState[q] <= 0) continue;
      j = Math.floor(q * step); o = (q * W_PTS + W_PTS - 1) * 2;
      if (pose <= S.burn[j]) {                                                                           /* the burning star at the head */
        u = S.ph[j] + tick * PHI; u -= Math.floor(u);
        sz = wt * (calm ? 4.4 : 4.4 + 2.4 * u); ctx.globalAlpha = Math.min(1, 0.95 * s * S.lit[j]);
        ctx.drawImage(sp, wTrail[o] - sz / 2, wTrail[o + 1] - sz / 2, sz, sz);
      }
      th = Math.min(pose, S.burn[j]); tt = Math.max(0, pose - S.hold[j]);
      sz = wt * 3.6; dead = 0.85 * s * (calm ? 0.5 : 1) * Math.min(1, wState[q] * 1.5);
      for (m = 0, i = j * W_EMBERS; m < W_EMBERS; m++, i++) {                                              /* embers that glitter where the star has been */
        tau = S.et[i];
        if (tau <= tt || tau >= th) continue;
        if (!calm) { u = S.ep[i] + tick * PHI; if (u - Math.floor(u) < 0.36) continue; }                   /* each one winks on its own beat */
        u = (tau - tt) / (th - tt); a = dead * u * (1.45 - 0.45 * u);                                      /* brightest where the star has just been */
        if (a < 0.04) continue;
        ctx.globalAlpha = a > 1 ? 1 : a;
        ctx.drawImage(sp, x + r * S.ex[i] - sz / 2, y + r * (S.ey[i] + W_SINK * (pose - tau)) - sz / 2, sz, sz);
      }
    }
  }

  /* The finale: shells [start second, x, y, radius] in world metres on the sky plane, behind
     the tree. The site watches it from the maquette's master shot, which sees the sky plane
     only up to y of about 67 m, as a band right above the crown: rows A and C live there (A is
     the row of four of still 3, C breaks in its gaps as A fades), so the picture always has a
     full row of gold. B and D break higher, above that picture, and only their gold rain comes
     down into it; a camera tilted to the sky (the maquette's sky shot sees up to 110 m) has
     them in view. The list repeats every W_LOOP seconds, each time a little differently. */
  var SHELLS = [
    [0, -15, 46, 18.5], [0.35, 15, 44, 18], [0.8, -45, 42, 17], [1.15, 45, 43, 17.5],                      /* A  low */
    [2.9, -31, 82, 19], [3.3, 31, 80, 18.5],                                                              /* B  high */
    [5.2, 0, 47, 18], [5.6, -30, 44, 17.5], [5.95, 30, 45, 17.5], [6.5, -61, 42, 15], [6.8, 61, 43, 15],   /* C  low */
    [8.2, 0, 88, 21]                                                                                      /* D  high */
  ];
  var W_LOOP = 10.4, W_RISE = 0.9;

  /* ================================================================== the instance */
  function buildStars(seed) {
    var rnd = R.rng(seed * 7919 + 101), n = 1500, o = { n: n, u: new Float32Array(n), e: new Float32Array(n), m: new Float32Array(n), ph: new Float32Array(n), fr: new Float32Array(n), tw: new Float32Array(n), warm: new Uint8Array(n) }, i, e;
    for (i = 0; i < n; i++) {
      do { e = rnd() * 1.16; } while (rnd() > 0.2 + 0.8 * smooth(e / 0.4));                               /* thinner toward the horizon */
      o.u[i] = rnd(); o.e[i] = e; o.m[i] = Math.pow(rnd(), 3.4); o.ph[i] = rnd() * TAU; o.fr[i] = 0.6 + rnd() * 2; o.tw[i] = 0.08 + 0.4 * rnd() * rnd(); o.warm[i] = rnd() < 0.18 ? 1 : 0;
    }
    return o;
  }

  function create(o) {
    o = o || {};
    var seed = (o.seed == null ? 11 : +o.seed) | 0, stars = buildStars(seed), api = {};
    var cur = 0, prev = 0, fadeAt = 0;                         /* drone count now, the one being faded out, and when that began */
    var bx = new Float32Array(0), by = new Float32Array(0), ba = new Float32Array(0), bt = new Float32Array(0), bs = new Float32Array(0);

    /* Drawing a formation or matching two of them for the first time takes from a few to some
       tens of milliseconds: a visible catch if it falls in a frame where wings are beating. So
       every draw that is not itself in motion does one such piece ahead of time: first the seven
       drawings, then for the count in use the seven formations and the six matchings. */
    var warmed = 0;
    function warm(N, calm) {
      var i;
      if (warmed === N) return;
      for (i = 0; i < 7; i++) if (!specMemo[KEYS[i]]) { spec(KEYS[i]); return; }
      for (i = 0; i < 7; i++) if (!formMemo[KEYS[i] + ':' + N]) { sampleFormation(KEYS[i], N); return; }
      if (!calm) for (i = 0; i < 6; i++) if (!matchMemo[i + ':' + N]) { buildMatch(i, N); return; }
      warmed = N;
    }

    function horizonOf(view) {
      var hz = view.horizon, q;
      if (typeof hz === 'number' && isFinite(hz)) return hz;
      q = view.project(0, 0, 1e6);
      return q && isFinite(q.y) ? q.y : view.h;
    }

    /* Stars live in screen space, hung from the horizon line: they follow a camera tilt and
       never depend on the projection otherwise. The field is a square of the longer canvas side,
       so the density per pixel is the same on a wall and on a phone held upright. */
    function drawStars(ctx, view, t, a, U) {
      var w = view.w, h = view.h, L = Math.max(w, h) * 1.04, hz = Math.min(horizonOf(view), h + 0.3 * L), cx = w / 2, i, x, y, e, al, sz;
      for (i = 0; i < stars.n; i++) {
        x = cx + (stars.u[i] - 0.5) * L; if (x < -3 || x > w + 3) continue;
        e = stars.e[i]; y = hz - e * L; if (y < -3 || y > h + 3) continue;
        al = a * (0.1 + 0.62 * stars.m[i]) * clamp01(e * 14) * (1 - stars.tw[i] * (0.5 + 0.5 * Math.sin(t * stars.fr[i] + stars.ph[i])));
        if (al < 0.012) continue;
        sz = (2.1 + 3.6 * stars.m[i]) * U;
        ctx.globalAlpha = al > 1 ? 1 : al;
        ctx.drawImage(pick(stars.warm[i] ? STAR_WARM : STAR_COOL, sz), x - sz / 2, y - sz / 2, sz, sz);
      }
    }

    function drawFire(ctx, view, ft, a, calm) {
      var b, sh, c, age, sd, q, r, x, y, u, hy, len, g;
      for (b = 0; b < SHELLS.length; b++) {
        sh = SHELLS[b];
        if (ft < sh[0] - W_RISE) continue;
        c = Math.floor((ft - sh[0] + W_RISE) / W_LOOP); age = ft - sh[0] - c * W_LOOP;
        if (age >= WILLOW_LIFE || (c === 0 && sh[0] < W_RISE && age < 0)) continue;
        sd = seed + b * 37 + c * 101;
        x = sh[1] + (c ? (hash(sd, 1) - 0.5) * 9 : 0); y = sh[2] + (c ? (hash(sd, 2) - 0.5) * 4 : 0); r = sh[3] * (c ? 0.94 + 0.1 * hash(sd, 3) : 1);
        q = view.project(SKY.x + x, y, SKY.z);
        if (!q) continue;
        if (age < 0) {                                                       /* the shell climbing: a thin gold thread */
          if (calm) continue;
          u = 1 + age / W_RISE; hy = q.y + r * q.s * 2.4 * (1 - u) * (1 - u); len = r * q.s * (0.1 + 0.5 * (1 - u));
          g = ctx.createLinearGradient(q.x, hy, q.x, hy + len);
          g.addColorStop(0, 'rgba(250,214,140,0.7)'); g.addColorStop(1, 'rgba(206,128,52,0)');
          ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.lineCap = 'butt'; ctx.globalAlpha = a * 0.7 * smooth(u * 4) * (1 - smooth((u - 0.8) / 0.2));
          ctx.beginPath(); ctx.moveTo(q.x, hy); ctx.lineTo(q.x + r * q.s * 0.02, hy + len); ctx.stroke();
          continue;
        }
        drawWillow(ctx, q.x, q.y, r * q.s, age, a, sd, calm, 0);
      }
    }

    /* fill the scratch buffers with every drone of count N at this step; returns how many */
    function pose(N, step, t, presence, calm, phase) {
      if (bx.length < N) { bx = new Float32Array(N); by = new Float32Array(N); ba = new Float32Array(N); bt = new Float32Array(N); bs = new Float32Array(N); }
      var k = step >= 6 ? 6 : Math.floor(step), f = step >= 6 ? 0 : step - k, A = sampleFormation(KEYS[k], N), i, x, y, al, hv = calm ? 0 : 0.15;
      if (calm && f > 1e-4) {
        /* reduced motion: phase 0 is the formation being left, phase 1 the one arriving, each in place */
        if (phase === 1) { A = sampleFormation(KEYS[k + 1], N); al = smooth((f - 0.3) / 0.7); } else al = 1 - smooth(f / 0.7);
        for (i = 0; i < N; i++) { bx[i] = A.x[i]; by[i] = A.y[i]; ba[i] = A.a[i] * al * presence; bt[i] = A.tint[i]; bs[i] = A.size[i]; }
        return N;
      }
      if (f <= 1e-4) {
        for (i = 0; i < N; i++) {
          bx[i] = A.x[i] + hv * Math.sin(t * A.hfr[i] + A.hph[i]) + (calm ? 0 : A.mx[i] * Math.sin(t * A.mfr[i] + A.mph[i]));
          by[i] = A.y[i] + hv * 1.3 * Math.cos(t * A.hfr[i] * 0.83 + A.hph[i] * 1.7) + (calm ? 0 : A.my[i] * Math.sin(t * A.mfr[i] + A.mph[i]));
          ba[i] = A.a[i]; bt[i] = A.tint[i]; bs[i] = A.size[i];
        }
      } else {
        var B = sampleFormation(KEYS[k + 1], N), M = buildMatch(k, N), T = TRANSIT[k], span = 1 - T.D, j, p, dx, dy, arc, ax, ay, hx, hy, sw;
        for (i = 0; i < N; i++) {
          j = M.to[i]; p = smoother((f - M.delay[i]) / span);
          ax = A.x[i]; ay = A.y[i]; dx = B.x[j] - ax; dy = B.y[j] - ay; arc = Math.sin(Math.PI * p);
          x = ax + dx * p - dy * T.bow * arc; y = ay + dy * p + dx * T.bow * arc;                        /* a shallow arc, the same way round for all */
          if (T.sway) { sw = T.sway * Math.sin(TAU * (1.3 * p + A.hph[i])) * (1 - p) * Math.min(1, p * 5); x += sw; y += 0.35 * Math.abs(sw) * (1 - p); }
          /* hover and wing motion belong to the place, not the drone: blend from one to the other */
          hx = lerp(Math.sin(t * A.hfr[i] + A.hph[i]), Math.sin(t * B.hfr[j] + B.hph[j]), p);
          hy = lerp(Math.cos(t * A.hfr[i] * 0.83 + A.hph[i] * 1.7), Math.cos(t * B.hfr[j] * 0.83 + B.hph[j] * 1.7), p);
          bx[i] = x + hv * hx + lerp(A.mx[i] * Math.sin(t * A.mfr[i] + A.mph[i]), B.mx[j] * Math.sin(t * B.mfr[j] + B.mph[j]), p);
          by[i] = y + hv * 1.3 * hy + lerp(A.my[i] * Math.sin(t * A.mfr[i] + A.mph[i]), B.my[j] * Math.sin(t * B.mfr[j] + B.mph[j]), p);
          ba[i] = lerp(A.a[i], B.a[j], p) * (1 - 0.3 * arc);                                              /* a light in transit is a little dimmer than one in place */
          bt[i] = lerp(A.tint[i], B.tint[j], p); bs[i] = lerp(A.size[i], B.size[j], p) * (1 - 0.12 * arc);
        }
      }
      if (presence < 0.999) {
        if (calm || api.rise === false) for (i = 0; i < N; i++) ba[i] *= presence;
        else {
          /* gathering: the lights come up from low behind the tree, the first-revealed first */
          var q, sx, sy;
          for (i = 0; i < N; i++) {
            q = smoother((presence - 0.42 * A.g[i]) / 0.58);
            sx = bx[i] * 0.34 + (hash(i, 7) - 0.5) * 16; sy = -52 - 12 * hash(i, 8);
            x = sx + (bx[i] - sx) * q; y = sy + (by[i] - sy) * q;
            bx[i] = x + (by[i] - sy) * 0.06 * Math.sin(Math.PI * q); by[i] = y;
            ba[i] *= clamp01(q * 3.5) * (0.55 + 0.45 * q); bs[i] *= 0.8 + 0.2 * q;
          }
        }
      }
      return N;
    }
    function plot(ctx, view, n, alpha, U) {
      var i, q, dot, sz, al;
      for (i = 0; i < n; i++) {
        al = ba[i] * alpha; if (al < 0.01) continue;
        q = view.project(SKY.x + bx[i], SKY.y + by[i], SKY.z);
        if (!q) continue;
        dot = clamp(0.42 * q.s, 2 * U, 4.6 * U) * bs[i]; sz = dot * 4.7;
        if (q.x < -sz || q.x > view.w + sz || q.y < -sz || q.y > view.h + sz) continue;
        ctx.globalAlpha = al > 1 ? 1 : al;
        ctx.drawImage(pick(DRONE[Math.round(clamp01(bt[i]) * (TINTS - 1))], sz), q.x - sz / 2, q.y - sz / 2, sz, sz);
      }
    }
    function drawDrones(ctx, view, t, N, step, presence, alpha, calm, U) {
      var k = step >= 6 ? 6 : Math.floor(step), cross = calm && step < 6 && step - k > 1e-4;
      plot(ctx, view, pose(N, step, t, presence, calm, 0), alpha, U);
      if (cross) plot(ctx, view, pose(N, step, t, presence, calm, 1), alpha, U);
    }

    api.draw = function (ctx, view, time, opts) {
      if (!ctx || !view || !(view.w > 0) || !(view.h > 0) || typeof view.project !== 'function') return;
      opts = opts || {};
      var calm = !!(R.prefs && R.prefs.reducedMotion), now = +time || 0, t = calm ? 0 : now;
      var U = clamp(Math.sqrt(view.w * view.h) / 1200, 0.45, 3);            /* sprite unit: 1 on a 1600 x 900 canvas */
      var aStars = clamp01(opts.stars == null ? 1 : +opts.stars || 0), aDrones = clamp01(+opts.drones || 0), aFire = clamp01(+opts.fireworks || 0);
      var step = clamp(+opts.step || 0, 0, 6), N = normCount(opts.count), fade = +api.countFade || 0, m;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (aStars > 0.004) drawStars(ctx, view, t, aStars * (1 - 0.3 * aFire), U);          /* the eye closes a little while the gold is up */
      if (aFire > 0.004) drawFire(ctx, view, Math.max(0, +opts.fireTime || 0), aFire, calm);
      if (aDrones > 0.004) {
        if (N !== cur) {
          if (cur && fade > 0 && R.frozenTime == null) { prev = cur; fadeAt = now; } else prev = 0;
          cur = N;
        }
        m = prev ? (now - fadeAt) / fade : 1;
        if (!(m >= 0 && m < 1)) { prev = 0; m = 1; }
        if (prev) drawDrones(ctx, view, t, prev, step, aDrones, 1 - smooth(m), calm, U);
        drawDrones(ctx, view, t, N, step, aDrones, prev ? smooth(m) : 1, calm, U);
      } else { cur = 0; prev = 0; }
      ctx.restore();
      if (!prev && (aDrones <= 0.004 || step === Math.floor(step))) warm(N, calm);
    };
    api.countFade = 0.6;     /* seconds of cross-dissolve when opts.count changes on a running clock; 0 = cut */
    api.rise = true;         /* opts.drones between 0 and 1 brings the lights up from behind the tree; false = plain fade */
    return api;
  }

  /* ================================================================== public API */
  R.Sky = {
    create: create,
    formations: KEYS.slice(),
    /* the drones of one formation, x in [-1, 1] across the 124 m frame, y up, same scale (so |y| <= 0.52) */
    points: function (key, count) {
      if (KEYS.indexOf(key) < 0) return [];
      var F = sampleFormation(key, normCount(count)), out = [], i;
      for (i = 0; i < F.n; i++) out.push([F.x[i] / HALF, F.y[i] / HALF]);
      return out;
    },
    /* One gold willow in screen space: (x, y) the break point, radius the spread in pixels, age in
       seconds (it lives willowLife seconds), strength 0..1. The optional seed picks one of 64
       slightly different shells. Draws additively and leaves the context as it found it. */
    willow: function (ctx, x, y, radius, age, strength, seed) {
      if (!ctx) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawWillow(ctx, +x || 0, +y || 0, +radius || 0, +age, strength == null ? 1 : +strength, seed == null ? 0 : seed | 0, !!(R.prefs && R.prefs.reducedMotion), -Infinity);
      ctx.restore();
    },
    willowLife: WILLOW_LIFE,
    frame: { x: SKY.x, y: SKY.y, z: SKY.z, w: SKY.w, h: SKY.h },
    /* for the harness: the drawing behind a formation, as polylines in frame metres */
    _strokes: function (key, count) {
      if (KEYS.indexOf(key) < 0) return [];
      var sp = spec(key), N = normCount(count);
      if (sp.outline) return sp.outline();
      return sp.strokes.filter(function (s) { return s.min <= N; }).map(function (s) { return s.p; });
    },
    _match: function (k, count) { return buildMatch(clamp(k | 0, 0, 5), normCount(count)); }
  };
})();
