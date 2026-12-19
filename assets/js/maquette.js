/* Roots of the Future · the maquette
   A lighting designer's pre-visualisation of the plaza, drawn as light on near-black: the
   sculptural ghaf, the two dune-shaped LED wings, the stage steps, the floor roots through the
   audience, the launch console and the sky. Everything is procedural and seeded, so a frame is
   a pure function of (mode value, time, canvas size). No images, no text, no network.

   World (SPEC section 4): metres. x to the audience's right, y up, z from the audience toward
   the stage. Origin on the ground at the centre of the stage front edge.

   Seams for the two sibling modules. Both are optional and looked up at draw time. If one is
   missing, or throws once, the built-in stand-in is drawn from then on and the error goes to
   console.error.

   Wings:  Roots.Wings.paint(g, 0, 0, 448, 160, scene, time, { side: 'L' | 'R', progress, run })
     - g is the context of a small offscreen canvas, one per wing; the rectangle is always
       0, 0, 448, 160. The canvas is filled near-black before the call; g is saved before it and
       restored after it.
     - The two pictures are the left and right halves of one panorama and are never mirrored:
       the left edge of 'L' is that wing's outer end, the left edge of 'R' is its inner end, by
       the tree. The bottom edge stands on the deck, the top edge is 5.2 m above it.
     - The engine cuts the picture to the dune silhouette (Roots.Maquette.wingTop), dims it to
       the look's wing level, lays it on the curved wing in vertical strips, and adds bloom, a
       reflection in the deck and the edge light. The lowest tenth or so is partly hidden by
       the low sand berms that lie in front of the screen.
     - scene is one of Roots.Maquette.scenes. progress is the growth of 'roots' or 'renewal'
       (1 for every other scene), run is the oryx run, both 0..1. While one scene gives way to
       another, the two strongest are painted and cross-faded, so paint can be called twice
       per wing in a frame.
     - It is called every frame for each wing that is in view, so it has to be cheap.

   Sky:    sky = Roots.Sky.create({ seed: 11 }), once, then every frame
           sky.draw(ctx, view, time, { stars, drones, step, count, fireworks, fireTime })
     - ctx is the main canvas, saved and restored round the call and clipped to the rows above
       the far dunes. The night gradient and the haze are already painted; the stage is painted
       afterwards, so the tree always stands in front of what the sky draws.
     - view = { w, h, horizon, project(x, y, z) -> { x, y, s } | null }, all in canvas pixels;
       s is pixels per metre at that depth, null means behind the camera. horizon (the row of
       the horizon) is an extra the sky may ignore.
     - fireTime counts the seconds since fireworks rose above zero; on a frozen clock it is the
       frozen time itself.
   Both modules get the real clock and look after reduced motion themselves; the stand-ins are
   given a still clock when motion is reduced.

   Public API: see the end of create(). */
(function () {
  'use strict';
  var R = (window.Roots = window.Roots || {});
  if (!R.clamp || !R.rng || !R.fitCanvas) {
    if (window.console) console.error('[roots] maquette.js needs core.js loaded first');
    return;
  }

  var TAU = Math.PI * 2, DEG = Math.PI / 180;
  var clamp = R.clamp, clamp01 = R.clamp01, lerp = R.lerp, smooth = R.smooth, mixRGB = R.mixRGB, rgba = R.rgba, pal = R.pal;

  /* 0 at a, 1 at b, eased in between; a may be larger than b */
  function ramp(v, a, b) { return smooth((v - a) / (b - a)); }
  function smoother(t) { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); }
  function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function len3(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
  function dist3(a, b) { return len3(sub3(a, b)); }
  function norm3(a) { var l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* ------------------------------------------------------------------ world */
  var DECK_Y = 1.1, DECK_HALF = 18, DECK_BACK = 11, BULGE = 2.0, RISER = 0.275;
  var TREE = [0, DECK_Y, 5.5], TREE_H = 9.5, LEAVES = 900;
  var WING_IN = 3.5, WING_OUT = 17.6, WING_Z = 9.5, WING_CURVE = 2.4, WING_H = 5.2;   /* screens stop 0.4 m short of the deck end, where the sand surround wraps them */
  var CONSOLE = [0, 0, -30], CONSOLE_H = 1.0, PLINTH_HX = 0.8, PLINTH_HZ = 0.58, GLASS_HX = 0.65, GLASS_HZ = 0.46;
  var SEED_LEN = 0.14;                       /* a palm-sized seed, long axis in metres */
  var SKY_CENTRE = [0, 78, 170];

  var COL = {
    gold: pal.gold, goldHi: pal.goldHi, amber: pal.amber, ember: pal.ember, bronze: pal.bronze, sand: pal.sand,
    leaf: pal.leaf, turq: pal.turq, moon: pal.moon, ink: pal.ink,
    white: [255, 240, 214],                  /* warm white for the formal looks */
    green: [146, 214, 128]                   /* fresh green, slightly stronger than pal.leaf so small lights read */
  };

  /* Cameras: [eye x, y, z, look-at x, y, z, vertical FOV at 16:9, fit].
     "fit" is the horizontal half-angle in degrees that must stay in frame; on narrow screens the
     vertical FOV widens until it does (crown plus about half of each wing for the stage shots). */
  var SHOTS = {
    master: [0, 4.4, -49, 0, 5.4, 4, 30, 11.4],
    console: [-0.9, 1.75, -32.6, 0.1, 1.0, -29.6, 30, 15.5],
    sky: [0, 3.2, -52, 0, 46, 170, 30, 16.5],
    oblique: [-27, 15, -44, 0, 5, 3, 30, 11.4]
  };
  /* over the glass: where the cue leans in after the seed lands, to watch the hairline roots grow */
  var POSE_GLASS = [-0.55, 2.3, -31.8, 0.02, 1.0, -29.95, 32, 19];
  function mixPose(a, b, t) { var o = new Array(8), i; for (i = 0; i < 8; i++) o[i] = a[i] + (b[i] - a[i]) * t; return o; }

  /* ------------------------------------------------------------------ sprites */
  var LADDER = [4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192, 256];
  function ladderIndex(px) { for (var i = 0; i < LADDER.length - 1; i++) if (LADDER[i] >= px) return i; return LADDER.length - 1; }

  /* 'glint': hot core and quick falloff, for points of light. 'soft': gaussian, for glow and haze. */
  function makeRadial(kind, c, size) {
    var cv = makeCanvas(size, size), g = cv.getContext('2d'), r = size / 2, gr = g.createRadialGradient(r, r, 0, r, r, r), i, x;
    if (kind === 'glint') {
      gr.addColorStop(0, rgba(mixRGB(c, [255, 255, 255], 0.72), 1));
      gr.addColorStop(0.09, rgba(mixRGB(c, [255, 255, 255], 0.35), 0.95));
      gr.addColorStop(0.24, rgba(c, 0.5));
      gr.addColorStop(0.5, rgba(c, 0.13));
      gr.addColorStop(0.78, rgba(c, 0.03));
      gr.addColorStop(1, rgba(c, 0));
    } else {
      for (i = 0; i <= 12; i++) { x = i / 12; gr.addColorStop(x, rgba(c, i === 12 ? 0 : Math.exp(-(x * x) / 0.15) * (1 - x * x * x * x))); }
    }
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    return cv;
  }
  /* a sprite set is one colour at every ladder size, filled in as sizes are asked for */
  function spriteSet(kind, c) { var s = []; s.kind = kind; s.c = c; return s; }
  function pick(set, px) { var i = ladderIndex(px); return set[i] || (set[i] = makeRadial(set.kind, set.c, LADDER[i])); }
  /* sets for colours that move with the look, quantised so the cache stays small */
  var tintCache = {}, tintCount = 0;
  function tintSet(kind, c) {
    var r = clamp(c[0], 0, 255) >> 3, g = clamp(c[1], 0, 255) >> 3, b = clamp(c[2], 0, 255) >> 3, key = kind + r + ',' + g + ',' + b, s = tintCache[key];
    if (!s) {
      if (tintCount++ > 220) { tintCache = {}; tintCount = 0; }
      s = tintCache[key] = spriteSet(kind, [r * 8 + 4, g * 8 + 4, b * 8 + 4]);
    }
    return s;
  }

  /* A standing performer, small and soft: a long robe that falls almost straight from the
     shoulders and a head cloth that drapes onto them. Returned twice: 'lit' in warm off-white,
     and 'dark', the same shape as a shadow, so that a figure can be drawn solid first and then
     given as much light as falls on it. */
  var FIG_W = 64, FIG_H = 200;
  function figureSprite(v) {
    var cv = makeCanvas(FIG_W, FIG_H), g = cv.getContext('2d'), c = FIG_W / 2, sw = 18.5 + v * 1.3, hem = 20 + v * 1.2, top = 42, gr, sh;
    gr = g.createLinearGradient(0, top, 0, FIG_H);
    gr.addColorStop(0, 'rgba(250,238,214,1)'); gr.addColorStop(0.45, 'rgba(236,220,190,1)'); gr.addColorStop(0.9, 'rgba(192,172,140,1)'); gr.addColorStop(1, 'rgba(150,130,104,0.5)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(c - hem, FIG_H);
    g.bezierCurveTo(c - hem, 160, c - sw - 4.5, 132, c - sw - 4, 98); g.lineTo(c - sw, top + 9); g.quadraticCurveTo(c - sw, top + 1.5, c - sw + 7, top);      /* arm, shoulder tip */
    g.lineTo(c - 8, top - 4); g.lineTo(c + 8, top - 4); g.lineTo(c + sw - 7, top);                                                                          /* the slope of the shoulders */
    g.quadraticCurveTo(c + sw, top + 1.5, c + sw, top + 9); g.lineTo(c + sw + 4, 98); g.bezierCurveTo(c + sw + 4.5, 132, c + hem, 160, c + hem, FIG_H); g.closePath(); g.fill();
    sh = g.createLinearGradient(c - sw, 0, c + sw, 0);                   /* the round of the body: darker toward the sides */
    sh.addColorStop(0, 'rgba(44,28,14,0.6)'); sh.addColorStop(0.3, 'rgba(44,28,14,0.02)'); sh.addColorStop(0.7, 'rgba(44,28,14,0.06)'); sh.addColorStop(1, 'rgba(44,28,14,0.64)');
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(0, 0, FIG_W, FIG_H);
    g.strokeStyle = 'rgba(60,40,26,0.4)'; g.lineWidth = 2.2; g.lineCap = 'round';             /* arms at rest against the robe */
    g.beginPath(); g.moveTo(c - sw + 8, top + 14); g.quadraticCurveTo(c - sw + 6.5, 88, c - sw + 9, 120);
    g.moveTo(c + sw - 8, top + 14); g.quadraticCurveTo(c + sw - 6.5, 88, c + sw - 9, 120); g.stroke();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgb(226,208,176)'; g.beginPath();                     /* the head cloth, falling wide from the cord onto the shoulders: no neck shows */
    g.moveTo(c - 11.5, 12); g.bezierCurveTo(c - 15, 26, c - 17, 40, c - 18.5, top + 16); g.quadraticCurveTo(c, top + 25, c + 18.5, top + 16);
    g.bezierCurveTo(c + 17, 40, c + 15, 26, c + 11.5, 12); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(70,48,30,0.3)'; g.lineWidth = 1.8; g.stroke();
    gr = g.createRadialGradient(c - 3, 9, 1, c, 15, 14);                 /* the head, wrapped in its cloth */
    gr.addColorStop(0, 'rgb(252,240,214)'); gr.addColorStop(0.7, 'rgb(232,212,178)'); gr.addColorStop(1, 'rgb(196,174,140)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(c, 15.5, 11.5, 13.5, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(138,96,68,0.7)'; g.beginPath(); g.ellipse(c, 19.5, 5.6, 7.2, 0, 0, TAU); g.fill();       /* the face, in shadow */
    g.strokeStyle = 'rgba(24,18,16,0.85)'; g.lineWidth = 2.4;                                                  /* the cord that holds the cloth */
    g.beginPath(); g.moveTo(c - 10, 9.5); g.quadraticCurveTo(c, 6.2, c + 10, 9.5); g.stroke();
    var dk = makeCanvas(FIG_W, FIG_H), d = dk.getContext('2d');
    d.drawImage(cv, 0, 0); d.globalCompositeOperation = 'source-in'; d.fillStyle = 'rgb(9,8,10)'; d.fillRect(0, 0, FIG_W, FIG_H);
    return { lit: cv, dark: dk };
  }

  /* the golden seed: a smooth almond, lit from the upper left, with a warm bounce underneath */
  function seedSprite() {
    var cv = makeCanvas(256, 176), g = cv.getContext('2d');
    g.translate(128, 90);
    function almond() {
      g.beginPath(); g.moveTo(-114, 6);
      g.bezierCurveTo(-98, -56, -10, -82, 58, -68); g.bezierCurveTo(106, -57, 122, -22, 118, 8);
      g.bezierCurveTo(113, 46, 62, 76, 0, 74); g.bezierCurveTo(-60, 72, -106, 44, -114, 6); g.closePath();
    }
    var gr = g.createRadialGradient(-34, -36, 4, 4, 0, 136);
    gr.addColorStop(0, '#fff7dc'); gr.addColorStop(0.1, '#ffe4a2'); gr.addColorStop(0.36, '#eab653'); gr.addColorStop(0.66, '#a96a2a'); gr.addColorStop(1, '#43260c');
    almond(); g.fillStyle = gr; g.fill();
    g.save(); almond(); g.clip();
    var b = g.createLinearGradient(0, 30, 0, 78);                       /* light bounced up from the glass */
    b.addColorStop(0, 'rgba(255,170,70,0)'); b.addColorStop(1, 'rgba(255,186,96,0.62)');
    g.fillStyle = b; g.fillRect(-128, 20, 256, 70);
    g.strokeStyle = 'rgba(60,32,8,0.2)'; g.lineWidth = 2.2;              /* two faint ridges along the shell */
    g.beginPath(); g.moveTo(-104, 10); g.bezierCurveTo(-50, -34, 40, -40, 112, -4); g.stroke();
    g.beginPath(); g.moveTo(-100, 22); g.bezierCurveTo(-44, 4, 44, 6, 112, 14); g.stroke();
    g.translate(-38, -40); g.rotate(-0.34);                             /* specular streak */
    var sp = g.createRadialGradient(0, 0, 0, 0, 0, 40);
    sp.addColorStop(0, 'rgba(255,255,255,0.85)'); sp.addColorStop(0.5, 'rgba(255,246,214,0.28)'); sp.addColorStop(1, 'rgba(255,240,200,0)');
    g.scale(1, 0.3); g.fillStyle = sp; g.fillRect(-44, -44, 88, 88);
    g.restore();
    return cv;
  }

  /* ------------------------------------------------------------------ the tree
     A seeded sculptural ghaf, local to the base and moved to world space as it is stored.
     Structure: about fifty leaf pads fill a flat umbrella envelope; they are cut into five
     sectors; five trunk strands twist round each other from flared root toes and each feeds
     one sector through limbs that fork again and again until every pad has its own branch;
     each pad then carries sub-twigs and drooping twiglets with a leaf light at every end.
     Every point knows d, its path distance from the foot of the tree (0..1), which is what
     lets the launch front climb through wood and leaves in the right order. */
  function buildTree(seed) {
    var rnd = R.rng(seed * 9973 + 101);
    function rr(a, b) { return a + (b - a) * rnd(); }
    var BX = TREE[0], BY = TREE[1], BZ = TREE[2];
    var AXL = 8.7, AXR = 8.2, AZ = 4.1;                 /* crown half-widths: a little wider to the left */

    function rho(x, z) { return Math.hypot(x / (x < 0 ? AXL : AXR), z / AZ); }
    function topAt(x, z) {                               /* flat in the middle, drooping at the rim, a little lumpy */
      var q = Math.min(1.1, rho(x, z));
      return TREE_H - 0.34 - 1.8 * Math.pow(q, 2.6) + 0.24 * Math.sin(0.6 * x + 0.9) + 0.1 * Math.sin(1.37 * x - 2.1) + 0.1 * Math.sin(1.1 * z + 0.4);
    }
    function radiusFor(n) { return 0.05 * Math.pow(n, 0.48); }   /* branch radius by the number of pads it feeds */

    /* 1. leaf pads: an even but irregular scatter under the top surface, then a few lower ones */
    var pads = [], tries = 0, i, k, a, q, x, z, ok, dx, dz;
    while (pads.length < 48 && tries++ < 9000) {
      a = rnd() * TAU; q = Math.sqrt(rnd()) * 0.98;
      x = Math.cos(a) * q; z = Math.sin(a) * q * AZ; x *= x < 0 ? AXL : AXR;
      ok = true;
      for (i = 0; i < pads.length && ok; i++) { dx = x - pads[i].x; dz = (z - pads[i].z) / 0.6; if (dx * dx + dz * dz < 2.62) ok = false; }
      if (!ok) continue;
      pads.push({ x: x, z: z, y: topAt(x, z) - rr(0.36, 0.7), rx: rr(1.15, 1.7) * (1 - 0.15 * q), rz: rr(0.85, 1.25), ry: rr(0.3, 0.46), edge: q, lower: false });
    }
    var nTop = pads.length; tries = 0;
    while (pads.length < nTop + 9 && tries++ < 4000) {
      a = rnd() * TAU; q = rr(0.42, 0.96);
      x = Math.cos(a) * q; z = Math.sin(a) * q * AZ; x *= x < 0 ? AXL : AXR;
      ok = true;
      for (i = nTop; i < pads.length && ok; i++) { dx = x - pads[i].x; dz = z - pads[i].z; if (dx * dx + dz * dz < 5.5) ok = false; }
      if (!ok) continue;
      pads.push({ x: x, z: z, y: topAt(x, z) - rr(1.35, 2.05) - 0.5 * Math.max(0, q - 0.8), rx: rr(0.8, 1.2), rz: rr(0.6, 0.9), ry: rr(0.24, 0.36), edge: q, lower: true });
    }
    var wsum = 0, left = LEAVES;
    pads.forEach(function (p) { p.w = p.rx * p.rz; wsum += p.w; });
    pads.forEach(function (p, j) {
      p.nLeaves = j === pads.length - 1 ? Math.max(4, left) : Math.max(6, Math.round(LEAVES * p.w / wsum));
      left -= p.nLeaves; p.index = j;
    });

    /* 2. five sectors by bearing round the trunk */
    pads.forEach(function (p) { p.az = Math.atan2(p.z / AZ, p.x / (p.x < 0 ? AXL : AXR)); });
    var sorted = pads.slice().sort(function (p, o) { return p.az - o.az; });
    var NS = 5, off = Math.floor(rnd() * sorted.length), groups = [];
    for (k = 0; k < NS; k++) groups.push([]);
    sorted.forEach(function (p, j) { groups[Math.floor(((j + off) % sorted.length) * NS / sorted.length)].push(p); });

    var paths = [], limbs = [], subList = [], twList = [], toes = [], maxLen = 0;
    var LF = { x: [], y: [], z: [], d: [], ph: [], fr: [], ph2: [], fr2: [], size: [], u: [], b: [], pad: [] };
    var FK = { x: [], y: [], z: [], d: [], size: [], u: [], b: [] };

    function centroid(g) {
      var c = [0, 0, 0];
      g.forEach(function (p) { c[0] += p.x; c[1] += p.y; c[2] += p.z; });
      return [c[0] / g.length, c[1] / g.length, c[2] / g.length];
    }
    function endTangent(pts) { var n = pts.length; return norm3(sub3(pts[n - 1], pts[n - 2])); }

    /* a Hermite curve from P (tangent T) to E (tangent Te) with a slow sideways wander that
       dies away at both ends, so joints stay smooth and limbs still look hand-forged */
    function curve(P, T, E, Te, amp) {
      var L = dist3(P, E), n = clamp(Math.ceil(L / 0.42), 4, 16), out = [], ch = norm3(sub3(E, P));
      var n1 = norm3(cross3(ch, Math.abs(ch[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), n2 = cross3(ch, n1);
      var p1 = rnd() * TAU, p2 = rnd() * TAU, f1 = rr(0.8, 1.5), f2 = rr(1.3, 2.4), A = amp * L, K = L * 0.9, j, u, u2, u3, h00, h10, h01, h11, env, w1, w2, c;
      for (j = 0; j <= n; j++) {
        u = j / n; u2 = u * u; u3 = u2 * u;
        h00 = 2 * u3 - 3 * u2 + 1; h10 = u3 - 2 * u2 + u; h01 = -2 * u3 + 3 * u2; h11 = u3 - u2;
        env = Math.sin(Math.PI * u); env *= env;
        w1 = A * env * Math.sin(TAU * f1 * u + p1); w2 = A * 0.55 * env * Math.sin(TAU * f2 * u + p2);
        c = [0, 0, 0];
        for (k = 0; k < 3; k++) c[k] = h00 * P[k] + h10 * K * T[k] + h01 * E[k] + h11 * K * Te[k] + n1[k] * w1 + n2[k] * w2;
        out.push(c);
      }
      return out;
    }

    function newPath(pts, rad, dist, trunk) {
      var n = pts.length, p = {
        n: n, trunk: !!trunk, hp: rnd() * TAU,
        P: new Float32Array(n * 3), r: new Float32Array(n), d: new Float32Array(n), l: new Float32Array(n),
        sx: new Float32Array(n), sy: new Float32Array(n), hw: new Float32Array(n), cz: new Float32Array(n)
      }, len = 0, j;
      for (j = 0; j < n; j++) {
        if (j) len += dist3(pts[j], pts[j - 1]);
        p.P[j * 3] = BX + pts[j][0]; p.P[j * 3 + 1] = BY + pts[j][1]; p.P[j * 3 + 2] = BZ + pts[j][2];
        p.r[j] = rad[j]; p.d[j] = dist + len; p.l[j] = len;
      }
      p.len = len;
      paths.push(p);
      return p;
    }
    /* a limb: radius runs r0 to r1, flared at its root to rJoin so it grows out of its parent */
    function emit(pts, rJoin, r0, r1, dist) {
      var n = pts.length, rad = [], j, u, r;
      for (j = 0; j < n; j++) {
        u = j / (n - 1); r = lerp(r0, r1, u);
        if (rJoin > r0) r += (rJoin - r0) * (1 - smooth(u / 0.3));
        rad.push(r);
      }
      var p = newPath(pts, rad, dist, false);
      limbs.push({ path: p, i0: 0, i1: n - 1 });
      return p.len;
    }
    function quad(list, A, M, E, d) { list.push(BX + A[0], BY + A[1], BZ + A[2], BX + M[0], BY + M[1], BZ + M[2], BX + E[0], BY + E[1], BZ + E[2], d); }
    function leaf(pos, d, pad) {
      LF.x.push(BX + pos[0]); LF.y.push(BY + pos[1]); LF.z.push(BZ + pos[2]); LF.d.push(d);
      LF.ph.push(rnd() * TAU); LF.fr.push(rr(0.7, 2.2)); LF.ph2.push(rnd() * TAU); LF.fr2.push(rr(0.22, 0.6));
      LF.size.push(rnd() < 0.08 ? rr(1.5, 1.9) : rr(0.72, 1.38)); LF.u.push(rnd()); LF.b.push(rnd() < 0.1 ? rr(1.05, 1.3) : rr(0.5, 1)); LF.pad.push(pad.index);
      if (d > maxLen) maxLen = d;
      var nf = rnd() < 0.36 ? 2 : 1;                     /* unlit metal leaves around each light */
      while (nf--) {
        FK.x.push(BX + pos[0] + rr(-0.32, 0.32)); FK.y.push(BY + pos[1] + rr(-0.02, 0.36)); FK.z.push(BZ + pos[2] + rr(-0.32, 0.32));
        FK.d.push(d - 0.1); FK.size.push(rr(0.6, 1.35)); FK.u.push(rnd()); FK.b.push(rr(0.4, 1));
      }
    }

    function buildPad(pad, hub, d0) {
      var nL = pad.nLeaves, rim = pad.edge > 0.72 && !pad.lower;
      var nHang = Math.round(nL * (rim ? 0.3 : pad.lower ? 0.22 : 0.08)), nNorm = nL - nHang;
      var nSub = clamp(Math.round(nNorm / 3.2), 4, 8), a0 = rnd() * TAU, j, t, m, u, v, an, reach, E, M, S, Et, Mt, Ls, ox, oz, ol, ln, droop, dS;
      pad.hubD = d0;
      for (j = 0; j < nSub; j++) {
        an = a0 + (j + rr(-0.28, 0.28)) / nSub * TAU; reach = rr(0.5, 1.0);
        E = [pad.x + Math.cos(an) * pad.rx * reach, pad.y + rr(-0.15, 0.3), pad.z + Math.sin(an) * pad.rz * reach];
        M = [lerp(hub[0], E[0], 0.4), Math.max(hub[1], E[1]) + rr(0.12, 0.34), lerp(hub[2], E[2], 0.4)];
        Ls = dist3(hub, M) + dist3(M, E);
        quad(subList, hub, M, E, d0);
        m = Math.floor(nNorm / nSub) + (j < nNorm % nSub ? 1 : 0);
        for (t = 0; t < m; t++) {
          u = m === 1 ? 1 : lerp(0.3, 1, t / (m - 1)); v = 1 - u;
          S = [v * v * hub[0] + 2 * u * v * M[0] + u * u * E[0], v * v * hub[1] + 2 * u * v * M[1] + u * u * E[1], v * v * hub[2] + 2 * u * v * M[2] + u * u * E[2]];
          ox = S[0] - pad.x + rr(-0.5, 0.5); oz = S[2] - pad.z + rr(-0.5, 0.5); ol = Math.hypot(ox, oz) || 1;
          ln = rr(0.22, 0.5); droop = rr(0.08, 0.3);
          Et = [S[0] + ox / ol * ln, S[1] - droop, S[2] + oz / ol * ln];
          Mt = [S[0] + ox / ol * ln * 0.6, S[1] + rr(0.03, 0.14), S[2] + oz / ol * ln * 0.6];
          dS = d0 + Ls * u;
          quad(twList, S, Mt, Et, dS);
          leaf(Et, dS + ln + droop * 0.5, pad);
        }
      }
      /* weeping twigs: long hanging ends, mostly on the rim and the lower pads */
      for (j = 0; j < nHang;) {
        an = rim ? Math.atan2(pad.z, pad.x) + rr(-1.2, 1.2) : rnd() * TAU; reach = rr(0.6, 1.05);
        S = [pad.x + Math.cos(an) * pad.rx * reach, pad.y + rr(-0.08, 0.16), pad.z + Math.sin(an) * pad.rz * reach];
        M = [lerp(hub[0], S[0], 0.5), Math.max(hub[1], S[1]) + rr(0.1, 0.25), lerp(hub[2], S[2], 0.5)];
        quad(subList, hub, M, S, d0);
        droop = rr(0.45, 1.1); ln = rr(0.14, 0.4); dS = d0 + dist3(hub, S);
        Et = [S[0] + Math.cos(an) * ln, S[1] - droop, S[2] + Math.sin(an) * ln];
        Mt = [S[0] + Math.cos(an) * ln * 0.95, S[1] + 0.06, S[2] + Math.sin(an) * ln * 0.95];
        quad(twList, S, Mt, Et, dS);
        leaf(Et, dS + droop, pad); j++;
        if (j < nHang) { leaf([(S[0] + 2 * Mt[0] + Et[0]) / 4, (S[1] + 2 * Mt[1] + Et[1]) / 4, (S[2] + 2 * Mt[2] + Et[2]) / 4], dS + droop * 0.5, pad); j++; }
      }
      /* foliage through the body of the pad, denser toward its top, so the crown reads as soft
         layered clouds and not only as points on twigs */
      for (j = 0; j < 30; j++) {
        an = rnd() * TAU; reach = Math.sqrt(rnd()) * 1.06; u = rnd();
        FK.x.push(BX + pad.x + Math.cos(an) * pad.rx * reach); FK.y.push(BY + pad.y + pad.ry * lerp(-0.75, 1.05, Math.sqrt(u)) * (1 - 0.45 * reach * reach)); FK.z.push(BZ + pad.z + Math.sin(an) * pad.rz * reach);
        FK.d.push(d0 + 0.6); FK.size.push(rr(0.55, 1.3)); FK.u.push(rnd()); FK.b.push(rr(0.3, 0.85));
      }
    }

    /* limbs: go part of the way to the middle of the pads still to be fed, fork, repeat */
    function grow(P, T, grp, dist, depth, rJoin) {
      var n = grp.length, C = centroid(grp), pts, L, Te;
      if (n === 1) {
        var pad = grp[0], hub = [pad.x, pad.y - pad.ry * 0.5, pad.z];
        Te = norm3(mix3(norm3(sub3(hub, P)), [0, 1, 0], 0.35));
        pts = curve(P, T, hub, Te, 0.05);
        L = emit(pts, rJoin, radiusFor(1), 0.026, dist);
        buildPad(pad, hub, dist + L);
        return;
      }
      var ddx = C[0] - P[0], ddz = C[2] - P[2], dh = Math.hypot(ddx, ddz) || 1e-6;
      var f = depth === 1 ? rr(0.4, 0.5) : rr(0.36, 0.58), yT = C[1] - 0.5;      /* limbs run just under the leaf layer */
      var B = [P[0] + ddx * f, P[1] + (yT - P[1]) * (1 - Math.pow(1 - f, 2.1)), P[2] + ddz * f];
      Te = norm3([ddx / dh, (yT - B[1]) / Math.max(1, dh * (1 - f)), ddz / dh]);
      pts = curve(P, T, B, Te, 0.07);
      var rEnd = radiusFor(n);
      L = emit(pts, rJoin, rEnd * 1.06, rEnd * 0.95, dist);
      /* split across the wider of the two horizontal spreads: side to side, or near and far */
      var ux = ddx / dh, uz = ddz / dh, sl = 0, sa = 0, ml = 0, ma = 0;
      grp.forEach(function (p) { p._l = (p.x - B[0]) * -uz + (p.z - B[2]) * ux; p._a = (p.x - B[0]) * ux + (p.z - B[2]) * uz; ml += p._l; ma += p._a; });
      ml /= n; ma /= n;
      grp.forEach(function (p) { sl += (p._l - ml) * (p._l - ml); sa += (p._a - ma) * (p._a - ma); });
      var key = sl * 1.25 >= sa ? '_l' : '_a';
      var order = grp.slice().sort(function (p, o) { return p[key] - o[key]; });
      var cut = clamp(Math.round(n * rr(0.38, 0.62)), 1, n - 1), tEnd = endTangent(pts);
      [order.slice(0, cut), order.slice(cut)].forEach(function (g) {
        var Tc = norm3(mix3(tEnd, norm3(sub3(centroid(g), B)), 0.6));
        grow(B, Tc, g, dist + L, depth + 1, rEnd * 0.95);
      });
    }

    /* 3. trunk strands: root toe on the deck, a twisting climb, then out toward their sector */
    var twist = (rnd() < 0.5 ? -1 : 1) * rr(0.5, 0.66);
    groups.forEach(function (grp, gi) {
      if (!grp.length) return;
      var C = centroid(grp), phi = Math.atan2(C[2], C[0]), forkH = rr(2.7, 3.5), rLimb = radiusFor(grp.length) * 1.08;
      function ang(h) { return phi - twist * (forkH - h) + 0.2 * Math.sin(h * 1.3 + gi * 1.7) * (1 - h / forkH); }
      function lean(h) { var m = Math.min(1, h / 2.5); return [0.24 * Math.sin(h * 0.55 + 0.4) * m, 0.1 * Math.sin(h * 0.8 + 1.2) * m]; }
      var pts = [], rad = [], a0 = ang(0), h, t, aR, ax, j;
      pts.push([Math.cos(a0 - twist * 0.42) * 2.2, 0.02, Math.sin(a0 - twist * 0.42) * 2.2]); rad.push(0.035);
      pts.push([Math.cos(a0 - twist * 0.24) * 1.68, 0.06, Math.sin(a0 - twist * 0.24) * 1.68]); rad.push(0.16);
      pts.push([Math.cos(a0 - twist * 0.09) * 1.24, 0.16, Math.sin(a0 - twist * 0.09) * 1.24]); rad.push(0.3);
      for (h = 0.42; h < forkH - 0.1; h += 0.26) {
        aR = 0.38 + 0.8 * Math.exp(-h / 0.5) + 0.08 * Math.pow(Math.max(0, h - 1.7), 1.6);
        ax = lean(h); t = ang(h);
        pts.push([ax[0] + Math.cos(t) * aR, h, ax[1] + Math.sin(t) * aR]);
        rad.push(lerp(0.29, rLimb, smooth((h - 1.3) / (forkH - 1.3))) * (1 + 0.45 * Math.exp(-h / 0.35)));
      }
      aR = 0.6 + 0.08 * Math.pow(forkH - 1.7, 1.6); ax = lean(forkH);
      pts.push([ax[0] + Math.cos(phi) * aR, forkH, ax[1] + Math.sin(phi) * aR]); rad.push(rLimb);
      var p = newPath(pts, rad, 0, true);
      /* strands are cut into overlapping pieces so they can be depth-sorted where they braid */
      for (j = 0; j < p.n - 1; j += 3) limbs.push({ path: p, i0: j, i1: Math.min(p.n - 1, j + 5) });
      toes.push([BX + pts[0][0], BY + pts[0][1], BZ + pts[0][2]]);
      var T = norm3(mix3(endTangent(pts), [Math.cos(phi) * 0.6, 0.8, Math.sin(phi) * 0.6], 0.5));
      grow(pts[pts.length - 1], T, grp, p.len, 1, rLimb);
    });

    /* 4. normalise path distance and pack */
    paths.forEach(function (p) { for (var j = 0; j < p.n; j++) p.d[j] /= maxLen; });
    function packQuads(list) {
      var n = list.length / 10, idx = [], j, c;
      for (j = 0; j < n; j++) idx.push(j);
      idx.sort(function (s, t) { return list[s * 10 + 9] - list[t * 10 + 9]; });
      var qd = new Float32Array(n * 9), d = new Float32Array(n);
      for (j = 0; j < n; j++) { for (c = 0; c < 9; c++) qd[j * 9 + c] = list[idx[j] * 10 + c]; d[j] = list[idx[j] * 10 + 9] / maxLen; }
      return { n: n, q: qd, d: d };
    }
    function pack(o) {
      var out = { n: o.x.length }, key;
      for (key in o) out[key] = new Float32Array(o[key]);
      for (i = 0; i < out.n; i++) out.d[i] = clamp01(out.d[i] / maxLen);
      return out;
    }
    var padOut = pads.map(function (p) { return { x: BX + p.x, y: BY + p.y, z: BZ + p.z, rx: p.rx, ry: p.ry, rz: p.rz, d: clamp01((p.hubD || maxLen * 0.7) / maxLen + 0.06) }; });
    return { paths: paths, limbs: limbs, sub: packQuads(subList), tw: packQuads(twList), leaves: pack(LF), flecks: pack(FK), pads: padOut, toes: toes, maxLen: maxLen };
  }

  /* ------------------------------------------------------------------ floor roots
     Two meandering light tracks from the console down the aisle, up the steps and across the
     deck to two root toes of the tree, with short offshoots. d is the path distance from the
     console (0) to the tree (1): the launch pulse is a position on that scale. */
  function buildRoots(seed, toes) {
    var rnd = R.rng(seed * 131 + 17);
    function rr(a, b) { return a + (b - a) * rnd(); }
    var z0 = CONSOLE[2] + PLINTH_HZ + 0.02, lines = [], mains = [];

    function makeLine(pts, d0, total, main) {
      var n = pts.length, ln = {
        n: n, main: main, P: new Float32Array(n * 3), d: new Float32Array(n), wf: new Float32Array(n),
        sx: new Float32Array(n), sy: new Float32Array(n), ss: new Float32Array(n)
      }, len = 0, j;
      for (j = 0; j < n; j++) {
        if (j) len += dist3(pts[j], pts[j - 1]);
        ln.P[j * 3] = pts[j][0]; ln.P[j * 3 + 1] = pts[j][1]; ln.P[j * 3 + 2] = pts[j][2];
        ln.d[j] = len;
      }
      ln.len = len;
      /* wf is the width of the line at each point: a main line swells and thins as it goes and is
         fullest where it leaves the console and where it meets the tree; an offshoot tapers away */
      var p1 = rnd() * TAU, p2 = rnd() * TAU, m, u;
      for (j = 0; j < n; j++) {
        m = ln.d[j]; u = m / (len || 1);
        if (main) { ln.wf[j] = 0.62 + 0.2 * Math.sin(m * 1.3 + p1) + 0.12 * Math.sin(m * 3.1 + p2) + 0.4 * Math.exp(-u * 24) + 0.3 * Math.exp(-(1 - u) * 20); ln.d[j] = u; }
        else { ln.wf[j] = lerp(0.5, 0.07, u); ln.d[j] = d0 + m / total; }
      }
      lines.push(ln);
      return ln;
    }

    var front = toes.filter(function (t) { return t[2] < TREE[2] - 0.15; }).sort(function (a, b) { return a[0] - b[0]; });
    if (!front.length) front = toes.slice(0, 1);
    var ends = [front[0], front[front.length - 1]];

    [0, 1].forEach(function (j) {
      var sgn = j ? 1 : -1, p1 = rnd() * TAU, p2 = rnd() * TAU, pts = [], z, x, g, spread, k;
      for (z = z0; z < -3.05; z += 0.2) {
        g = smooth((z - z0) / 2.6);
        spread = 0.9 * smooth((z - z0) / 3.4) * (1 - 0.3 * smooth((z + 11) / 7));
        x = sgn * spread + g * (0.4 * Math.sin(z * 0.46 + p1) + 0.16 * Math.sin(z * 1.17 + p2));
        pts.push([x, 0.015, z]);
      }
      var nAisle = pts.length;
      x = pts[nAisle - 1][0];
      for (k = 0; k < 4; k++) {                                   /* up four risers, along three treads */
        z = -3 + k;
        pts.push([x, RISER * k + 0.015, z - 0.015]); pts.push([x, RISER * (k + 1) + 0.015, z + 0.015]);
        if (k < 3) { x *= 0.97; pts.push([x, RISER * (k + 1) + 0.015, z + 0.5]); }
      }
      var A = pts[pts.length - 1], E = ends[j], Tin = norm3([TREE[0] - E[0], 0, TREE[2] - E[2]]), L = Math.hypot(E[0] - A[0], E[2] - A[2]), n = 14, u, u2, u3, h00, h10, h01, h11;
      for (k = 1; k <= n; k++) {                                  /* across the deck into a root toe */
        u = k / n; u2 = u * u; u3 = u2 * u; h00 = 2 * u3 - 3 * u2 + 1; h10 = u3 - 2 * u2 + u; h01 = -2 * u3 + 3 * u2; h11 = u3 - u2;
        pts.push([
          h00 * A[0] + h01 * E[0] + h11 * L * Tin[0] + 0.22 * Math.sin(u * 7 + p1) * Math.sin(Math.PI * u),
          DECK_Y + 0.015,
          h00 * A[2] + h10 * L + h01 * E[2] + h11 * L * Tin[2]
        ]);
      }
      var ln = makeLine(pts, 0, 1, true);
      ln.nAisle = nAisle; ln.pts = pts;
      mains.push(ln);
    });

    mains.forEach(function (m, j) {
      var pts = m.pts, sgn = j ? 1 : -1, acc = 0, next = rr(1.0, 2.0), i, k;
      function shoot(x, z, ang, len, d0) {
        var step = 0.17, n = Math.ceil(len / step), o = [[x, 0.015, z]];
        for (k = 0; k < n; k++) {
          ang += -ang * 0.07 + (rnd() - 0.5) * 0.3;               /* drifts back toward the stage, with small kinks */
          x += Math.sin(ang) * step; z += Math.cos(ang) * step;
          if (Math.abs(x) > 2.12) { x = x < 0 ? -2.12 : 2.12; ang *= 0.4; }
          o.push([x, 0.015, z]);
        }
        return makeLine(o, d0, m.len, false);
      }
      for (i = 6; i < m.nAisle - 4; i++) {
        acc += dist3(pts[i], pts[i - 1]);
        if (acc < next) continue;
        acc = 0; next = rr(1.7, 3.2);
        var side = rnd() < 0.7 ? sgn : -sgn, base = Math.atan2(pts[i + 1][0] - pts[i - 1][0], pts[i + 1][2] - pts[i - 1][2]);
        var ln = shoot(pts[i][0], pts[i][2], base + side * rr(0.55, 1.1), rr(0.8, 2.3), m.d[i]);
        if (ln.n > 8 && rnd() < 0.45) {
          var q = Math.floor(ln.n * rr(0.3, 0.55));
          shoot(ln.P[q * 3], ln.P[q * 3 + 2], base - side * rr(0.2, 0.7), rr(0.5, 1.1), ln.d[q]);
        }
      }
      /* on the deck: rootlets fan toward the other front toes */
      toes.forEach(function (t) {
        if (t === ends[0] || t === ends[1] || t[2] > TREE[2] + 0.3) return;
        if ((t[0] < 0) !== (sgn < 0) && Math.abs(t[0]) > 0.4) return;
        var s = pts[pts.length - 9], o = [], u;
        for (k = 0; k <= 10; k++) { u = k / 10; o.push([lerp(s[0], t[0], u) + 0.3 * Math.sin(u * Math.PI) * sgn, DECK_Y + 0.015, lerp(s[2], t[2], smooth(u))]); }
        var ln = makeLine(o, m.d[pts.length - 9], m.len, false);
        for (k = 0; k < ln.n; k++) ln.wf[k] = 0.6;
      });
    });
    return { lines: lines, mains: mains, dSteps: (mains[0].d[mains[0].nAisle - 1] + mains[1].d[mains[1].nAisle - 1]) / 2 };
  }

  /* ------------------------------------------------------------------ stage, wings, people, surroundings */
  function buildStage() {
    var N = 56, edges = [], k, i, x;
    for (k = 0; k < 4; k++) {                              /* nosing of each step; the fourth is the deck edge */
      var half = DECK_HALF + 0.5 * (3 - k), e = new Float32Array((N + 1) * 3);
      for (i = 0; i <= N; i++) {
        x = -half + 2 * half * i / N;
        e[i * 3] = x; e[i * 3 + 1] = RISER * (k + 1); e[i * 3 + 2] = -3 + k + BULGE * (x / DECK_HALF) * (x / DECK_HALF);
      }
      edges.push({ P: e, n: N + 1, half: half, sx: new Float32Array(N + 1), sy: new Float32Array(N + 1), ss: new Float32Array(N + 1) });
    }
    return { edges: edges };
  }

  /* Height of a wing screen above the deck. u = 0 at the inner end, behind the tree; u = 1 at
     the outer end. Low by the tree, a crest two thirds of the way out, then a shoulder. */
  function duneBase(u) {
    u = clamp01(u);
    return u <= 0.67 ? lerp(1.5, WING_H, smoother(u / 0.67)) : WING_H - 1.75 * Math.pow(smooth((u - 0.67) / 0.33), 1.3);
  }
  /* the same with the rounded outer corner of the screen itself */
  function duneTop(u) {
    var c = (clamp01(u) - 0.935) / 0.065;
    return c > 0 ? duneBase(u) - 1.15 * (1 - Math.sqrt(Math.max(0, 1 - c * c))) : duneBase(u);
  }
  function wingX(sgn, u) { return sgn * (WING_IN + (WING_OUT - WING_IN) * u); }
  function wingZ(u) { return WING_Z - WING_CURVE * Math.pow(clamp(u, 0, 1.1), 2.4); }   /* the outer ends curve forward a little */

  function buildWings() {
    var N = 18, UEND = (DECK_HALF - WING_IN) / (WING_OUT - WING_IN);      /* where the deck ends, on the u scale */
    return [-1, 1].map(function (sgn) {
      var n = N + 1, s = {
        key: sgn < 0 ? 'L' : 'R', sgn: sgn, n: n, x: new Float32Array(n), z: new Float32Array(n),
        bx: new Float32Array(n), by: new Float32Array(n), tx: new Float32Array(n), ty: new Float32Array(n),
        edge: [], frame: [], berms: []
      }, i, u, h, c;
      /* strip columns in order of world x, which is the texture's left to right */
      for (i = 0; i < n; i++) { u = sgn < 0 ? 1 - i / N : i / N; s.x[i] = wingX(sgn, u); s.z[i] = wingZ(u); }
      /* the lit top edge, sampled more finely toward the rounded corner, then down the outer end */
      for (i = 0; i <= 80; i++) { u = 1 - Math.pow(1 - i / 80, 1.7); s.edge.push([wingX(sgn, u), DECK_Y + duneTop(u), wingZ(u)]); }
      s.edge.push([wingX(sgn, 1), DECK_Y, wingZ(1)]);
      /* sand surround: the same dune a little larger, wrapping the outer end, and running on
         behind the tree to meet the other wing */
      for (i = 0; i <= 90; i++) {
        u = lerp(-WING_IN / (WING_OUT - WING_IN), UEND, i / 90);
        h = u < 0 ? lerp(1.94, 1.62, smooth(-u * (WING_OUT - WING_IN) / WING_IN)) : duneBase(u) + 0.44 + 0.07 * Math.sin(u * 5.2 + 1);
        c = (u - (UEND - 0.075)) / 0.075;
        if (c > 0) h *= Math.sqrt(Math.max(0, 1 - c * c));
        s.frame.push([wingX(sgn, u), DECK_Y + h, wingZ(u) + 0.14]);
      }
      /* two low sand berms in front of the foot of the screen, each with a line of light on its crest */
      [[0.12, 0.55, 1.02, 9.2, 0.7], [0.4, 1.15, 0.6, 7.1, 2.3]].forEach(function (b) {
        var pts = [], e;
        for (i = 0; i <= 64; i++) {
          u = lerp(b[0], UEND, i / 64);
          e = smooth((u - b[0]) / 0.22); c = (u - (UEND - 0.13)) / 0.13;
          if (c > 0) e *= Math.sqrt(Math.max(0, 1 - c * c));
          pts.push([wingX(sgn, u), DECK_Y + b[2] * e * (0.66 + 0.34 * Math.sin(u * b[3] + b[4])), wingZ(u) - b[1]]);
        }
        s.berms.push(pts);
      });
      return s;
    });
  }

  function buildCrowd(seed) {
    var rnd = R.rng(seed * 733 + 41), list = [], rows = [], i;
    for (i = 0; i < 10; i++) rows.push(-6 - i * 1.05);
    for (i = 0; i < 9; i++) rows.push(-18.6 - i * 1.05);     /* cross aisle between the blocks at about z = -17 */
    rows.forEach(function (rz) {
      [-1, 1].forEach(function (sgn) {
        for (var s = 0; s < 13; s++) {
          var x = sgn * (2.65 + s * 0.683) + (rnd() - 0.5) * 0.12;
          list.push({ x: x, z: rz + 0.008 * x * x + (rnd() - 0.5) * 0.16, y: 1.2 + (rnd() - 0.5) * 0.1, b: 0.72 + rnd() * 0.28, dark: rnd() < 0.13 ? 1 : 0 });
        }
      });
    });
    list.sort(function (a, b) { return b.z - a.z; });       /* far rows first: painter's order from the audience side */
    var n = list.length, o = { n: n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), b: new Float32Array(n), dark: new Uint8Array(n) };
    list.forEach(function (p, j) { o.x[j] = p.x; o.y[j] = p.y; o.z[j] = p.z; o.b[j] = p.b; o.dark[j] = p.dark; });
    return o;
  }

  /* Performers: two loose rows either side of the tree, in front of the wings. Height, build and
     spacing differ a little from one to the next, so that they read as people and not as a fence. */
  function buildTroupe(seed) {
    var rnd = R.rng(seed * 389 + 7), list = [];
    [-1, 1].forEach(function (sgn) {
      for (var row = 0; row < 2; row++) {
        var n = row ? 4 : 6, x = 4.9 + row * 0.5 + rnd() * 0.3, i;
        for (i = 0; i < n; i++) {
          list.push({ x: sgn * x, z: 2.3 + row * 1.25 + 0.22 * Math.sin(x * 0.7) + (rnd() - 0.5) * 0.3, h: 1.62 + rnd() * 0.2, ph: rnd() * TAU, v: (rnd() * 3) | 0, w: 0.9 + rnd() * 0.2 });
          x += 0.78 + rnd() * 0.5;
        }
      }
    });
    list.sort(function (a, b) { return b.z - a.z; });       /* far row first */
    return list;
  }

  /* Trees round the plaza: each a few lobes of soft blobs on a pair of leaning stems. They are
     drawn as silhouettes that can take light from below. */
  function buildPerimeter(seed) {
    var rnd = R.rng(seed * 211 + 9);
    var spots = [[-18.6, -9.5, 7.6], [-21.6, -2.5, 8.6], [-24.2, 5.5, 7.2], [-22, 13.5, 9], [-17.2, -21, 7], [-19.6, -30, 8],
      [18.9, -8, 8.1], [21.3, -1, 7.3], [23.8, 7, 8.7], [21.6, 14.5, 7.6], [17.5, -19.5, 7.3], [20.1, -29, 8.3]];
    var trees = spots.map(function (s) {
      var h = s[2], n = 56, b = new Float32Array(n * 6), lobes = [], stems = [], i, a, q, v, L, k;
      for (i = 0; i < 4; i++) {
        a = rnd() * TAU; q = i ? 0.2 + 0.55 * Math.sqrt(rnd()) : 0;
        lobes.push([Math.cos(a) * q * h * 0.36, h * (0.67 + (rnd() - 0.5) * 0.16), Math.sin(a) * q * h * 0.36, h * (0.2 + rnd() * 0.08)]);
      }
      for (i = 0; i < n; i++) {
        L = lobes[i % 4]; a = rnd() * TAU; q = Math.sqrt(rnd()); v = rnd() * 2 - 1; k = L[3] * 1.25 * Math.sqrt(1 - v * v * 0.7);
        b[i * 6] = s[0] + L[0] + Math.cos(a) * q * k; b[i * 6 + 1] = L[1] + v * L[3] * 0.62; b[i * 6 + 2] = s[1] + L[2] + Math.sin(a) * q * k;
        b[i * 6 + 3] = h * (0.1 + rnd() * 0.08);             /* blob size, metres */
        b[i * 6 + 4] = (v + 1) / 2;                          /* 0 at the underside of the crown, 1 at the top */
        b[i * 6 + 5] = 0.5 + rnd() * 0.5;
      }
      for (i = 0; i < 2; i++) {
        L = lobes[i]; a = (rnd() - 0.5) * 0.7;
        stems.push([s[0] + a * 0.4, 0, s[1], s[0] + a + L[0] * 0.3, h * 0.36, s[1] + L[2] * 0.3, s[0] + L[0], L[1] - L[3] * 0.35, s[1] + L[2]]);
      }
      return { x: s[0], z: s[1], h: h, n: n, blobs: b, stems: stems };
    });
    trees.sort(function (a, b) { return b.z - a.z; });
    return trees;
  }

  /* hairline roots on the black glass, in glass coordinates (x across, z toward the stage) */
  function buildGlassRoots(seed) {
    var rnd = R.rng(seed * 577 + 23), raw = [], maxD = 0, HX = GLASS_HX - 0.035, HZ = GLASS_HZ - 0.03, k;
    function walk(x, z, ang, len, cls, d) {
      var step = 0.014, n = Math.ceil(len / step), i, nx, nz;
      for (i = 0; i < n; i++) {
        ang += (rnd() - 0.5) * (cls ? 0.55 : 0.36);
        if (rnd() < 0.1) ang += (rnd() - 0.5) * 1.2;         /* the occasional sharp kink of a real root */
        nx = x + Math.cos(ang) * step; nz = z + Math.sin(ang) * step;
        if (Math.abs(nx) > HX || Math.abs(nz) > HZ) return;
        raw.push([x, z, nx, nz, d, cls]);
        x = nx; z = nz; d += step; if (d > maxD) maxD = d;
        if (cls < 2 && rnd() < (cls ? 0.05 : 0.075)) walk(x, z, ang + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.7), (n - i) * step * (0.3 + rnd() * 0.45), cls + 1, d);
      }
    }
    for (k = 0; k < 13; k++) {
      var a = (k + (rnd() - 0.5) * 0.7) / 13 * TAU;
      walk(Math.cos(a) * 0.03, Math.sin(a) * 0.03, a, 0.3 + 0.5 * Math.abs(Math.cos(a)) + rnd() * 0.15, 0, 0.03);
    }
    raw.sort(function (p, q) { return p[4] - q[4]; });
    var n = raw.length, o = { n: n, s: new Float32Array(n * 4), d: new Float32Array(n), cls: new Uint8Array(n) };
    raw.forEach(function (r, j) { o.s[j * 4] = r[0]; o.s[j * 4 + 1] = r[1]; o.s[j * 4 + 2] = r[2]; o.s[j * 4 + 3] = r[3]; o.d[j] = r[4] / maxD; o.cls[j] = r[5]; });
    return o;
  }

  /* stand-in stars, as directions on the sky so they stay put when the camera tilts */
  function buildStars(seed) {
    var rnd = R.rng(seed * 811 + 3), n = 1500, o = { n: n, v: new Float32Array(n * 3), m: new Float32Array(n), ph: new Float32Array(n), fr: new Float32Array(n), warm: new Uint8Array(n) }, i, az, el;
    for (i = 0; i < n; i++) {
      az = (rnd() * 2 - 1) * 62 * DEG; el = (-2 + 66 * Math.pow(rnd(), 0.85)) * DEG;
      o.v[i * 3] = Math.sin(az) * Math.cos(el); o.v[i * 3 + 1] = Math.sin(el); o.v[i * 3 + 2] = Math.cos(az) * Math.cos(el);
      o.m[i] = Math.pow(rnd(), 2.6); o.ph[i] = rnd() * TAU; o.fr[i] = 0.6 + rnd() * 1.8; o.warm[i] = rnd() < 0.2 ? 1 : 0;
    }
    return o;
  }

  /* a low line of far dunes just above the horizon */
  function buildFar() {
    var pts = [], x;
    for (x = -760; x <= 760; x += 20) pts.push([x, Math.max(0.4, 2.6 + 1.9 * Math.sin(x * 0.0061 + 1) + 1.3 * Math.sin(x * 0.0173 + 4) + 0.7 * Math.sin(x * 0.041)), 420]);
    return pts;
  }

  /* ------------------------------------------------------------------ looks
     A look is a full set of numbers. The displayed state chases a target look; the target is a
     pure function of the minute or the cue second.

     Pre and post pairs: the launch front (rise), the floor pulse (pulse) and the step sweep
     (sweep) each divide the scene into "not reached yet" and "already passed". Ordinary looks
     set both halves to the same level, so the position does not matter; the cue sets them
     apart and moves the position. That keeps every transition free of flashes. */
  var SCENES = ['neutral', 'reception', 'film', 'oasis', 'night', 'roots', 'renewal', 'sky', 'gold'];
  var WKEYS = SCENES.map(function (s) { return 'w_' + s; });
  var BASE = {
    leafPre: 0, leafPost: 0,                 /* leaf lights */
    cAmber: 0, cGold: 1, cWhite: 0, cGreen: 0,   /* share of leaf lights in each colour */
    shimmer: 0, breathe: 0,
    branchPre: 0, branchPost: 0,             /* light inside trunk and limbs */
    rimCool: 0,                              /* 0 warm bronze rim, 1 moonlit rim */
    rise: 0, flare: 0, baseGlow: 0,          /* launch front along the tree (0..1.3), its brightness, glow gathering at the foot */
    wing: 0, wingWarm: 0, pRoots: 0, pRenewal: 0, run: 0,
    floorPre: 0, floorPost: 0, floorGold: 0, pulse: -0.06, pulseHead: 0,
    stepPre: 0.2, stepPost: 0.2, sweep: 0,
    house: 0.3, perim: 0.08, performers: 0,
    stars: 0.6, drones: 0, droneStep: 0, fireworks: 0,
    pool: 0.1, locator: 0.3, breath: 0, seed: 0, seedDrop: 1, flash: 2, glassRoots: 0, glassLit: 0,
    sparks: 0, skyCool: 0.4, skyWarm: 0
  };
  WKEYS.forEach(function (k) { BASE[k] = 0; });
  var KEYS = Object.keys(BASE);
  /* how each number is smoothed: 0 with m.ease, 1 quickly (positions), 2 not at all (animation clocks) */
  var KCLASS = KEYS.map(function (k) {
    return k === 'flash' || k === 'seedDrop' || k === 'sparks' ? 2 : k === 'rise' || k === 'pulse' || k === 'sweep' || k === 'glassRoots' || k === 'pRoots' || k === 'pRenewal' || k === 'run' ? 1 : 0;
  });

  function look(o) {
    var s = {}, k, v;
    for (k in BASE) s[k] = BASE[k];
    for (k in o) {
      v = o[k];
      if (k === 'leaf') s.leafPre = s.leafPost = v;
      else if (k === 'branch') s.branchPre = s.branchPost = v;
      else if (k === 'floor') s.floorPre = s.floorPost = v;
      else if (k === 'steps') s.stepPre = s.stepPost = v;
      else if (k === 'scene') s['w_' + v] = 1;
      else s[k] = v;
    }
    return s;
  }
  function copyS(a) { var s = {}, i; for (i = 0; i < KEYS.length; i++) s[KEYS[i]] = a[KEYS[i]]; return s; }
  function mixS(a, b, t) { var s = {}, i, k; for (i = 0; i < KEYS.length; i++) { k = KEYS[i]; s[k] = a[k] + (b[k] - a[k]) * t; } return s; }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }

  var AFTER = { seed: 1, glassRoots: 1.06, glassLit: 0.5, locator: 0.55, pool: 0.4 };   /* the console once the seed is down */
  var LOOKS = {
    reception: look({ leaf: 0.35, cAmber: 1, cGold: 0, breathe: 1, branch: 0.22, wing: 0.32, scene: 'reception', floor: 0.25, steps: 0.3, house: 0.5, stars: 0.55, perim: 0.14, skyCool: 0.3, skyWarm: 0.25 }),
    anthem: look({ leaf: 0.5, cWhite: 0.55, cGold: 0.45, branch: 0.3, wing: 0.25, scene: 'neutral', floor: 0.15, steps: 0.3, house: 0.42, stars: 0.6, perim: 0.08 }),
    quran: look({ leaf: 0.3, cWhite: 0.8, cGold: 0.2, branch: 0.16, wing: 0.12, scene: 'neutral', floor: 0.05, steps: 0.14, house: 0.3, stars: 0.6, perim: 0.05, locator: 0.2 }),
    welcome: look({ leaf: 0.5, cAmber: 0.7, cGold: 0.3, branch: 0.34, wing: 0.45, scene: 'reception', floor: 0.25, steps: 0.35, house: 0.46, stars: 0.5, perim: 0.14, skyWarm: 0.2 }),
    speeches: look({ leaf: 0.5, cAmber: 0.55, cGold: 0.45, branch: 0.34, wing: 0.3, wingWarm: 1, scene: 'neutral', floor: 0.22, steps: 0.32, house: 0.46, stars: 0.5, perim: 0.12, skyWarm: 0.15 }),
    film: look({ leaf: 0.15, cAmber: 0.4, cGold: 0.6, branch: 0.07, wing: 0.95, scene: 'film', floor: 0.06, steps: 0.08, house: 0.12, stars: 0.7, perim: 0.04 }),
    heritage: look({ leaf: 0.85, cAmber: 0.45, cGold: 0.55, shimmer: 0.35, branch: 0.75, wing: 0.9, scene: 'oasis', floor: 0.35, steps: 0.55, house: 0.34, performers: 1, stars: 0.35, perim: 0.32, skyCool: 0.15, skyWarm: 0.7 }),
    night: look({ leaf: 0.08, cWhite: 0.6, cGold: 0.4, branch: 0.03, rimCool: 1, wing: 0.85, scene: 'night', floor: 0.08, steps: 0.12, house: 0.16, stars: 1, perim: 0.06, skyCool: 1 }),
    handover: look({ leaf: 0.06, cWhite: 0.5, cGold: 0.5, branch: 0.02, rimCool: 0.6, wing: 0.25, scene: 'night', floor: 0.06, steps: 0.08, house: 0.1, stars: 0.9, perim: 0.04, pool: 0.9, locator: 0.85, breath: 1, skyCool: 0.7 }),
    drones: look(merge(AFTER, { leaf: 0.6, cGold: 0.55, cGreen: 0.45, shimmer: 0.2, branch: 0.45, wing: 0.32, scene: 'sky', floor: 0.3, floorGold: 1, steps: 0.25, house: 0.15, stars: 0.9, drones: 1, perim: 0.35, skyCool: 0.75 })),
    'return': look(merge(AFTER, { leaf: 0.9, cGold: 0.85, cGreen: 0.15, shimmer: 0.3, branch: 0.8, wing: 0.85, scene: 'renewal', pRenewal: 1, floor: 0.5, floorGold: 1, steps: 0.5, house: 0.3, performers: 1, stars: 0.7, perim: 0.5, skyCool: 0.5 })),
    finale: look(merge(AFTER, { leaf: 1, cGold: 0.8, cWhite: 0.2, shimmer: 0.8, branch: 1, wing: 1, scene: 'gold', floor: 0.8, floorGold: 1, steps: 0.8, house: 0.4, performers: 1, stars: 0.6, perim: 0.6, skyCool: 0.3, skyWarm: 0.35 }))
  };
  var LOOK_KEYS = ['reception', 'anthem', 'quran', 'welcome', 'speeches', 'film', 'heritage', 'night', 'handover', 'launch', 'drones', 'return', 'finale'];

  /* ---- 5b: the 60-second cue, plus the hand-off to the sky (60 to 75) ----
     standalone: the launch chapter starts from a slightly brighter scenic look and dims into the
     hush; inside the evening the hush is already there. dSteps: where the foot of the stage
     steps sits on the floor-root scale. */
  function cueState(sec, standalone, dSteps) {
    sec = clamp(sec, 0, 75);
    var H = LOOKS.handover, s = copyS(H), k, t;
    if (standalone) { k = 1 - ramp(sec, 0.4, 5); if (k > 0) s = mixS(s, LOOKS.night, 0.55 * k); }

    /* console: rings breathe, the seed comes down and lands at 7, a ring of light, then hairline roots */
    s.pool = lerp(s.pool, 0.45, ramp(sec, 16, 24));
    s.breath = 1 - ramp(sec, 6.7, 7.3);
    s.locator = sec < 7 ? 0.85 : lerp(1, 0.6, ramp(sec, 9, 16));
    s.seed = ramp(sec, 5.6, 6.3);
    t = clamp01((sec - 5.6) / 1.4); s.seedDrop = 1 - (1 - t) * (1 - t);
    s.flash = sec >= 7 ? (sec - 7) / 2.2 : 2;
    s.glassRoots = 1.06 * R.ease.inOut(clamp01((sec - 10) / 5));
    s.glassLit = lerp(1, 0.55, ramp(sec, 16, 26));

    /* wings: night, then the same roots the guest sees on the glass, then renewal */
    s.w_night = 1 - ramp(sec, 9.6, 12);
    s.w_roots = ramp(sec, 9.6, 12) * (1 - ramp(sec, 32.5, 35.6));
    s.w_renewal = ramp(sec, 32.5, 35.6);
    s.wing = lerp(s.wing, 0.1, ramp(sec, 3, 8));
    s.wing = lerp(s.wing, 0.8, ramp(sec, 9.6, 14));
    s.wing = lerp(s.wing, 1, ramp(sec, 28, 36));
    s.pRoots = clamp01((sec - 10.5) / 16.5);
    s.pRenewal = smooth((sec - 35) / 10);
    s.run = clamp01((sec - 55) / 5);

    /* the pulse leaves the console at 15, reaches the steps at 22 and the tree at about 26.6 */
    if (sec < 15) s.pulse = -0.06;
    else if (sec < 22) { t = (sec - 15) / 7; s.pulse = dSteps * lerp(t, smooth(t), 0.5); }
    else if (sec < 26.6) { t = (sec - 22) / 4.6; s.pulse = lerp(dSteps, 1, lerp(t, smooth(t), 0.5)); }
    else s.pulse = Math.min(1.4, 1 + (sec - 26.6) * 0.25);
    s.pulseHead = ramp(sec, 14.8, 15.4) * (1 - ramp(sec, 26.4, 27.6));
    s.floorPost = lerp(0.95, 0.55, ramp(sec, 30, 45));
    s.floorGold = ramp(sec, 28, 40);
    s.stepPost = lerp(0.9, 0.6, ramp(sec, 30, 45));
    s.sweep = clamp((sec - 22) / 5.2, 0, 1.3);

    /* light gathers at the foot of the tree, climbs from 28, leaves switch on in a rising front */
    s.baseGlow = ramp(sec, 24.5, 28) * (1 - 0.6 * ramp(sec, 31, 37));
    t = clamp01((sec - 28) / 7); s.rise = sec < 28 ? 0 : 1.3 * lerp(t, smoother(t), 0.6);
    s.flare = ramp(sec, 27.8, 28.6) * (1 - ramp(sec, 35, 37.5));
    s.leafPost = 1; s.branchPost = 0.9;
    s.cAmber = 0; s.cWhite = 0; k = 0.45 * ramp(sec, 37, 47); s.cGold = 1 - k; s.cGreen = k;
    s.shimmer = 0.55 * ramp(sec, 31, 37);
    s.rimCool = s.rimCool * (1 - ramp(sec, 26, 31));
    s.perim = lerp(s.perim, 0.6, ramp(sec, 37, 44));
    s.house = lerp(s.house, 0.22, ramp(sec, 30, 40));
    s.stars = lerp(s.stars, 0.75, ramp(sec, 30, 40));
    s.skyCool = lerp(s.skyCool, 0.45, ramp(sec, 30, 40));

    /* hand-off: the stage steps back to the drones look, sparks leave the crown, the first formation gathers */
    if (sec > 60) {
      var keep = { rise: s.rise, pulse: s.pulse, sweep: s.sweep, seed: s.seed, seedDrop: s.seedDrop, flash: s.flash, glassRoots: s.glassRoots, run: s.run, pRenewal: s.pRenewal, pRoots: s.pRoots };
      s = mixS(s, LOOKS.drones, ramp(sec, 61, 72));
      for (k in keep) s[k] = keep[k];
      s.sparks = clamp01((sec - 60) / 12.5);
      s.drones = ramp(sec, 66.5, 73.5); s.droneStep = 0;
    }
    return s;
  }

  /* camera for the cue: the spec console shot, a lean in over the glass once the seed is down,
     then one long lift that follows the pulse to the master shot; a tilt to the sky at the end */
  function cuePose(sec, reduced) {
    var C = SHOTS.console, M = SHOTS.master, K = SHOTS.sky, G = POSE_GLASS;
    if (reduced) return sec < 7.3 ? C : sec < 16.5 ? G : sec < 64 ? M : K;       /* cuts, cross-faded by the renderer */
    if (sec < 7.3) return C;
    if (sec < 10.5) return mixPose(C, G, R.ease.inOut((sec - 7.3) / 3.2));
    if (sec < 14) return G;
    if (sec < 27) {
      var u = (sec - 14) / 13, e = smoother(u), l = smooth(u), a = (1 - e) * (1 - e), b = 2 * e * (1 - e), c = e * e, la = (1 - l) * (1 - l), lb = 2 * l * (1 - l), lc = l * l;
      return [
        a * G[0] + b * -0.5 + c * M[0], a * G[1] + b * 4.6 + c * M[1], a * G[2] + b * -35.5 + c * M[2],       /* eye: up first, then back */
        la * G[3] + lc * M[3], la * G[4] + lb * -0.3 + lc * M[4], la * G[5] + lb * -11 + lc * M[5],             /* look-at: down the aisle after the pulse, then up into the tree */
        lerp(G[6], M[6], e) + 8 * Math.sin(Math.PI * e), lerp(G[7], M[7], e)
      ];
    }
    if (sec < 60) return M;
    if (sec < 72.5) return mixPose(M, K, smoother((sec - 60) / 12.5));
    return K;
  }

  /* ---- 5a: the 45-minute evening ---- */
  var EVENING = [['reception', -1, 0], ['anthem', 0, 2], ['quran', 2, 4], ['welcome', 4, 6], ['speeches', 6, 12], ['film', 12, 16], ['heritage', 16, 21],
    ['night', 21, 26], ['handover', 26, 29], ['launch', 29, 32], ['drones', 32, 39], ['return', 39, 43], ['finale', 43, 45]];
  function droneStepAt(min) {                    /* seven formations, about one a minute, each held then morphed */
    var u = clamp((min - 32.45) / 6.2 * 6, 0, 6), f = Math.floor(u);
    return Math.min(6, f + smoother((u - f - 0.42) / 0.58));
  }
  function segState(i, min, dSteps) {
    var key = EVENING[i][0], s;
    if (key === 'launch') return min < 29.6 ? LOOKS.handover : cueState(Math.min(60, (min - 29.6) * 60), false, dSteps);
    if (key === 'drones') { s = copyS(LOOKS.drones); s.drones = ramp(min, 32.05, 32.5); s.droneStep = droneStepAt(min); return s; }
    if (key === 'return') { s = copyS(LOOKS['return']); s.drones = 1 - ramp(min, 39.15, 39.85); s.droneStep = 6; return s; }
    if (key === 'finale') { s = copyS(LOOKS.finale); s.fireworks = ramp(min, 43.2, 43.4) * (1 - ramp(min, 44.35, 44.6)); s.shimmer = lerp(0.8, 0.35, ramp(min, 44.5, 44.9)); return s; }
    return LOOKS[key];
  }
  function eveningState(min, dSteps) {
    min = clamp(min, -1, 45);
    var i = 0, H = 0.125;
    while (i < EVENING.length - 1 && min >= EVENING[i][2]) i++;
    var s = segState(i, min, dSteps), from = EVENING[i][1], to = EVENING[i][2];
    if (i > 0 && min - from < H) s = mixS(segState(i - 1, from, dSteps), s, smooth(0.5 + (min - from) / (2 * H)));
    else if (i < EVENING.length - 1 && to - min < H) s = mixS(s, segState(i + 1, to, dSteps), smooth(0.5 - (to - min) / (2 * H)));
    return s;
  }
  /* The evening is watched from the master shot, tilting up to the sky shot while the drones fly.
     The finale stays in the master shot: the willows open in the room it leaves above the crown. */
  function eveningPose(min, reduced) {
    var k = ramp(min, 32.05, 32.7) * (1 - ramp(min, 39.25, 39.95));
    if (reduced) k = k > 0.5 ? 1 : 0;
    return k <= 0 ? SHOTS.master : k >= 1 ? SHOTS.sky : mixPose(SHOTS.master, SHOTS.sky, smoother(k));
  }

  /* ------------------------------------------------------------------ stand-in wing content
     Used only when Roots.Wings is absent: soft washes and a few shapes per scene name, enough
     to carry the colour story. Same call shape as Roots.Wings.paint with x = y = 0. The two
     wings are the left and right halves of one panorama. */
  function standInWing(g, w, h, scene, time, o) {
    var L = o.side === 'L', p = o.progress == null ? 1 : clamp01(o.progress), x, k, gr;
    function pan(px) { return (L ? px : px + w) / (2 * w); }                    /* this wing's pixel to 0..1 across both */
    function px(u) { return (u - (L ? 0 : 0.5)) * 2 * w; }                      /* and back */
    function wash(stops) { gr = g.createLinearGradient(0, 0, 0, h); for (k = 0; k < stops.length; k += 2) gr.addColorStop(stops[k], rgba(stops[k + 1])); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    /* a dune: lit along its crest, falling into shadow below */
    function dune(top, amp, ph, c, a) {
      g.beginPath(); g.moveTo(0, h);
      for (x = 0; x <= w + 1; x += w / 32) g.lineTo(x, h * (top - amp * Math.sin(pan(x) * 7.3 + ph) - amp * 0.45 * Math.sin(pan(x) * 17.1 + ph * 1.7)));
      g.lineTo(w, h); g.closePath();
      gr = g.createLinearGradient(0, h * (top - amp * 1.45), 0, h * Math.min(1, top + 0.4));
      gr.addColorStop(0, rgba(c, a)); gr.addColorStop(1, rgba([c[0] * 0.22, c[1] * 0.22, c[2] * 0.22], a));
      g.fillStyle = gr; g.fill();
    }
    function glow(u, v, r, c, a) {
      x = px(u);
      gr = g.createRadialGradient(x, v * h, 0, x, v * h, r * h); gr.addColorStop(0, rgba(c, a)); gr.addColorStop(0.5, rgba(c, a * 0.32)); gr.addColorStop(1, rgba(c, 0));
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    }
    switch (scene) {
      case 'reception':
        wash([0, [22, 13, 8], 0.55, [70, 40, 18], 1, [120, 76, 32]]);
        glow(0.5, 0.95, 1.5, [255, 176, 92], 0.32);
        dune(0.52, 0.07, 0.6 + time * 0.02, [176, 112, 50], 0.7); dune(0.7, 0.08, 2.4 - time * 0.015, [120, 72, 30], 0.85); dune(0.88, 0.06, 4.4 + time * 0.01, [60, 34, 14], 0.95);
        break;
      case 'film':
        wash([0, [7, 10, 20], 1, [13, 20, 36]]);
        glow(0.5 + 0.34 * Math.sin(time * 0.21), 0.5, 1.0, pal.turq, 0.4); glow(0.5 + 0.4 * Math.sin(time * 0.17 + 2), 0.35, 0.9, pal.gold, 0.46); glow(0.5 + 0.42 * Math.sin(time * 0.13 + 4), 0.7, 1.1, pal.moon, 0.32);
        break;
      case 'oasis':
        wash([0, [34, 36, 84], 0.36, [136, 76, 78], 0.58, [232, 150, 84], 0.7, [255, 206, 138], 0.72, [70, 58, 30], 1, [14, 24, 14]]);
        glow(0.84, 0.66, 0.8, [255, 222, 160], 0.85);
        dune(0.7, 0.03, 1.4, [88, 70, 40], 0.9);
        dune(0.79, 0.022, 3.3, [50, 42, 26], 0.95);
        g.save(); g.translate(px(0.62), h * 0.9); g.scale(w * 0.34, h * 0.014);     /* the falaj catching the last of the sky */
        gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, 'rgba(255,226,178,0.6)'); gr.addColorStop(1, 'rgba(255,226,178,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();
        break;
      case 'night':
        wash([0, [6, 12, 44], 0.6, [26, 54, 104], 0.82, [56, 86, 136]]);
        glow(0.86, 0.3, 0.7, [150, 180, 255], 0.4); glow(0.86, 0.3, 0.13, [240, 245, 255], 1);
        dune(0.72, 0.05, 1, [112, 138, 184], 0.92); dune(0.87, 0.05, 3, [58, 80, 124], 0.96);
        break;
      case 'roots':
        wash([0, [5, 3, 5], 1, [16, 8, 4]]);
        glow(0.5, 1.05, 1.4, [255, 140, 50], 0.22 * p);
        g.lineCap = 'round'; g.lineJoin = 'round';
        for (k = 0; k < 10; k++) {                                             /* roots spreading out from the foot of the tree */
          var a0 = (L ? Math.PI : 0) + (L ? 1 : -1) * (0.05 + k * 0.15), len = w * (0.55 + 0.4 * Math.sin(k * 1.9 + 1)) * p, n = 26, j, q;
          g.beginPath(); g.moveTo(L ? w : 0, h * 0.97);
          for (j = 1; j <= n; j++) { q = j / n * len; g.lineTo((L ? w : 0) + Math.cos(a0) * q + Math.sin(q * 0.06 + k) * 6, h * 0.97 - Math.abs(Math.sin(a0)) * q - Math.sin(q * 0.045 + k * 2) * 7); }
          g.strokeStyle = 'rgba(255,150,60,0.14)'; g.lineWidth = 6; g.stroke();
          g.strokeStyle = 'rgba(255,200,126,0.9)'; g.lineWidth = 1.3; g.stroke();
        }
        break;
      case 'renewal':
        wash([0, mixRGB([46, 32, 26], [22, 78, 104], p), 0.6, mixRGB([156, 104, 60], [118, 204, 196], p), 1, mixRGB([96, 60, 30], [24, 70, 48], p)]);
        glow(0.5, 0.62, 1.3, mixRGB([255, 190, 120], [220, 255, 236], p), 0.3);
        dune(0.6, 0.06, 1.2, mixRGB([170, 116, 60], [96, 176, 104], p), 0.9); dune(0.8, 0.05, 3.3, mixRGB([112, 72, 34], [40, 112, 66], p), 0.96);
        gr = g.createLinearGradient(0, h * 0.86, 0, h * 0.94);                   /* water arriving */
        gr.addColorStop(0, rgba(pal.turq, 0)); gr.addColorStop(0.5, rgba(pal.turq, 0.6 * p)); gr.addColorStop(1, rgba(pal.turq, 0));
        g.fillStyle = gr; g.fillRect(L ? w * (1 - p) : 0, h * 0.86, w * p, h * 0.08);
        break;
      case 'sky':
        wash([0, [4, 8, 26], 1, [14, 30, 74]]);
        g.fillStyle = 'rgba(255,224,160,0.85)';
        for (k = 0; k < 30; k++) { var sy = 1 - ((k * 0.137 + time * 0.03 * (1 + (k % 5) * 0.2)) % 1); g.fillRect(((k * 0.618) % 1) * w, sy * h, 1.5, 1.5); }
        break;
      case 'gold':
        wash([0, [60, 38, 12], 0.5, [176, 126, 46], 1, [243, 200, 119]]);
        glow(0.5, 1.0, 1.5, [255, 236, 190], 0.4);
        g.strokeStyle = 'rgba(255,244,210,0.45)'; g.lineWidth = 1;
        for (k = 0; k < 34; k++) { var gx = ((k * 0.618) % 1) * w, gy = ((k * 0.29 + time * 0.07) % 1) * h; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx, gy + h * 0.14); g.stroke(); }
        break;
      default:
        wash([0, [22, 28, 44], 1, [8, 10, 18]]);
        dune(0.74, 0.05, 2.2, [52, 60, 84], 0.7); dune(0.9, 0.04, 4.1, [26, 30, 44], 0.9);
    }
  }

  /* ================================================================== the instance */
  function create(canvas, options) {
    options = options || {};
    var seed = options.seed == null ? 7 : options.seed | 0;
    var maxPixels = options.maxPixels || 2600000;
    var screen = canvas.getContext('2d', { alpha: false });
    var ctx = screen;                  /* where drawing goes: the screen, or a layer that is being rebuilt */

    var tree = buildTree(seed), roots = buildRoots(seed, tree.toes), stage = buildStage(), wings = buildWings(), crowd = buildCrowd(seed),
      troupe = buildTroupe(seed), perim = buildPerimeter(seed), glass = buildGlassRoots(seed), starField = buildStars(seed), far = buildFar();
    var dSteps = roots.dSteps;

    var GL = { amber: spriteSet('glint', COL.amber), gold: spriteSet('glint', COL.gold), white: spriteSet('glint', COL.white), green: spriteSet('glint', COL.green),
      hi: spriteSet('glint', COL.goldHi), ember: spriteSet('glint', COL.ember), moon: spriteSet('glint', COL.moon) };
    var SO = { amber: spriteSet('soft', COL.amber), gold: spriteSet('soft', COL.gold), white: spriteSet('soft', COL.white), green: spriteSet('soft', COL.green),
      hi: spriteSet('soft', COL.goldHi), ember: spriteSet('soft', COL.ember), bronze: spriteSet('soft', [150, 96, 44]), cool: spriteSet('soft', [118, 146, 214]),
      shade: spriteSet('soft', [3, 5, 8]) };
    var leafGl = [GL.amber, GL.gold, GL.white, GL.green], leafSo = [SO.amber, SO.gold, SO.white, SO.green];
    var figures = [figureSprite(0), figureSprite(1), figureSprite(2)], seedSpr = seedSprite(), clothSet = spriteSet('soft', [206, 196, 176]);
    /* The plinth's stone: wandering strata and a fine speckle. It is kept as shadow only, so it
       darkens whatever light is on a face and can never glow by itself. */
    var stoneTex = (function () {
      var w = 256, h = 128, c = makeCanvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, rnd = R.rng(seed + 463),
        band = new Float32Array(h + 28), x, y, i, v;
      for (y = 0; y < band.length; y++) band[y] = rnd();
      for (i = 0; i < 2; i++) for (y = 1; y < band.length - 1; y++) band[y] = (band[y - 1] + 2 * band[y] + band[y + 1]) / 4;
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        v = band[(y + 12 + 7 * Math.sin(x * 0.019 + y * 0.011) + 3 * Math.sin(x * 0.063 + 1.3)) | 0];
        v = clamp01((v - 0.36) * 2.2) * 0.42 + rnd() * rnd() * 0.2;
        i = (y * w + x) * 4; d[i] = 4; d[i + 1] = 3; d[i + 2] = 2; d[i + 3] = (Math.min(0.6, v) * 255) | 0;
      }
      g.putImageData(im, 0, 0);
      return c;
    })();

    /* Each wing owns: its content texture, a second one for cross-fades, the dune-shaped mask
       in texture space, and three very small canvases that blur the content into a bloom. */
    var TW = 448, TH = 160, BW = 28, BH = 15, BX0 = 4, BY0 = 3.9, BCW = 20, BCH = 7.2, wingsBroken = false;
    wings.forEach(function (sd) {
      function make(name, w, h) { sd[name] = makeCanvas(w, h); sd[name + 'G'] = sd[name].getContext('2d'); }
      make('tex', TW, TH); make('tex2', TW, TH); make('mask', TW, TH); make('mid', 112, 40); make('blurA', BW, BH); make('blurB', BW, BH);
      var g = sd.maskG, i, f;
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, TH);
      for (i = 0; i <= 224; i++) { f = i / 224; g.lineTo(f * TW, TH * (1 - duneTop(sd.sgn < 0 ? 1 - f : f) / WING_H)); }
      g.lineTo(TW, TH); g.closePath(); g.fill();
    });

    /* film grain: a small tile of faint additive noise, which also hides banding in the dark gradients */
    var grainTile = (function () {
      var c = makeCanvas(192, 192), g = c.getContext('2d'), im = g.createImageData(192, 192), d = im.data, rnd = R.rng(seed + 991), i, v;
      for (i = 0; i < d.length; i += 4) { v = (rnd() * rnd() * 9) | 0; d[i] = v; d[i + 1] = v; d[i + 2] = Math.min(255, v * 1.15) | 0; d[i + 3] = 255; }
      g.putImageData(im, 0, 0);
      return c;
    })();
    var grainPattern = screen.createPattern(grainTile, 'repeat');

    var size = { w: 0, h: 0, dpr: 1, cw: 0, ch: 0 }, U = 1, vignette = null, vR0 = 1, vR1 = 2;
    var mode = 'minute', modeValue = -1, lookKey = 'reception', skyStep = 0, skyCount = 500, shotOverride = null;
    var S = null, T = null, camPose = null, camVel = [0, 0, 0, 0, 0, 0, 0, 0], camKey = '', dip = 0, lastWall = -1e9, fireStart = null, fireTime = 0;
    var skyObj = null, skyBroken = false, cacheOn = true;
    var api = {};

    /* ---------------------------------------------------------------- camera */
    var cam = { ex: 0, ey: 0, ez: 0, rx: 1, rz: 0, ux: 0, uy: 1, uz: 0, fx: 0, fy: 0, fz: 1, F: 1000, cx: 0, cy: 0, near: 0.25, horizon: 0 };
    var PX = 0, PY = 0, PS = 0, PZ = 0;
    /* world point to canvas pixels: sets PX, PY, PS (pixels per metre at that depth), PZ (depth) */
    function P(x, y, z) {
      var dx = x - cam.ex, dy = y - cam.ey, dz = z - cam.ez;
      PZ = dx * cam.fx + dy * cam.fy + dz * cam.fz;
      if (PZ < cam.near) return false;
      PS = cam.F / PZ;
      PX = cam.cx + (dx * cam.rx + dz * cam.rz) * PS;
      PY = cam.cy - (dx * cam.ux + dy * cam.uy + dz * cam.uz) * PS;
      return true;
    }
    function focal(pose, w, h) {
      var fov = Math.min(76, Math.max(pose[6], 2 * Math.atan(Math.tan(pose[7] * DEG) / (w / h)) / DEG));
      return (h / 2) / Math.tan(fov * DEG / 2);
    }
    function aim(pose) {
      var w = size.w, h = size.h, fx = pose[3] - pose[0], fy = pose[4] - pose[1], fz = pose[5] - pose[2], fl = Math.sqrt(fx * fx + fy * fy + fz * fz) || 1;
      fx /= fl; fy /= fl; fz /= fl;
      var rx = fz, rz = -fx, rl = Math.sqrt(rx * rx + rz * rz) || 1;       /* right = up x forward, no roll */
      rx /= rl; rz /= rl;
      cam.ex = pose[0]; cam.ey = pose[1]; cam.ez = pose[2];
      cam.fx = fx; cam.fy = fy; cam.fz = fz; cam.rx = rx; cam.rz = rz;
      cam.ux = fy * rz; cam.uy = fz * rx - fx * rz; cam.uz = -fy * rx;       /* up = forward x right */
      cam.F = focal(pose, w, h); cam.cx = w / 2; cam.cy = h / 2;
      cam.horizon = cam.cy + cam.F * fy / Math.sqrt(Math.max(1e-6, 1 - fy * fy));
    }

    /* polygon in world space to a canvas path, clipped at the near plane */
    var polyIn = new Float64Array(3 * 160), polyOut = new Float64Array(3 * 200), shapePts = new Float64Array(3 * 150);
    function polyPath(pts, n) {
      var i, j, m = 0, dx, dy, dz, ax, ay, az, bx, by, bz, t, near = cam.near, ina, inb;
      for (i = 0; i < n; i++) {
        dx = pts[i * 3] - cam.ex; dy = pts[i * 3 + 1] - cam.ey; dz = pts[i * 3 + 2] - cam.ez;
        polyIn[i * 3] = dx * cam.rx + dz * cam.rz; polyIn[i * 3 + 1] = dx * cam.ux + dy * cam.uy + dz * cam.uz; polyIn[i * 3 + 2] = dx * cam.fx + dy * cam.fy + dz * cam.fz;
      }
      for (i = 0; i < n; i++) {
        j = (i + 1) % n;
        ax = polyIn[i * 3]; ay = polyIn[i * 3 + 1]; az = polyIn[i * 3 + 2]; bx = polyIn[j * 3]; by = polyIn[j * 3 + 1]; bz = polyIn[j * 3 + 2];
        ina = az >= near; inb = bz >= near;
        if (ina) { polyOut[m * 3] = ax; polyOut[m * 3 + 1] = ay; polyOut[m * 3 + 2] = az; m++; }
        if (ina !== inb) { t = (near - az) / (bz - az); polyOut[m * 3] = ax + (bx - ax) * t; polyOut[m * 3 + 1] = ay + (by - ay) * t; polyOut[m * 3 + 2] = near; m++; }
      }
      ctx.beginPath();
      for (i = 0; i < m; i++) {
        t = cam.F / polyOut[i * 3 + 2];
        if (i) ctx.lineTo(cam.cx + polyOut[i * 3] * t, cam.cy - polyOut[i * 3 + 1] * t); else ctx.moveTo(cam.cx + polyOut[i * 3] * t, cam.cy - polyOut[i * 3 + 1] * t);
      }
      ctx.closePath();
      return m;
    }
    var quadPts = new Float64Array(12);
    function quadPath(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3) {
      quadPts[0] = x0; quadPts[1] = y0; quadPts[2] = z0; quadPts[3] = x1; quadPts[4] = y1; quadPts[5] = z1;
      quadPts[6] = x2; quadPts[7] = y2; quadPts[8] = z2; quadPts[9] = x3; quadPts[10] = y3; quadPts[11] = z3;
      return polyPath(quadPts, 4);
    }
    /* a strip standing on the deck: the given top line, closed along the deck below it */
    function wallPath(top) {
      var n = top.length, i;
      shapePts[0] = top[0][0]; shapePts[1] = DECK_Y; shapePts[2] = top[0][2];
      for (i = 0; i < n; i++) { shapePts[(i + 1) * 3] = top[i][0]; shapePts[(i + 1) * 3 + 1] = top[i][1]; shapePts[(i + 1) * 3 + 2] = top[i][2]; }
      shapePts[(n + 1) * 3] = top[n - 1][0]; shapePts[(n + 1) * 3 + 1] = DECK_Y; shapePts[(n + 1) * 3 + 2] = top[n - 1][2];
      return polyPath(shapePts, n + 2);
    }
    /* a world polyline as a canvas path; false if any of it is behind the camera */
    function linePath(pts) {
      var i;
      ctx.beginPath();
      for (i = 0; i < pts.length; i++) {
        if (!P(pts[i][0], pts[i][1], pts[i][2])) return false;
        if (i) ctx.lineTo(PX, PY); else ctx.moveTo(PX, PY);
      }
      return true;
    }

    /* The drawing target is the screen, or a smaller picture of it (TSX, TSY: its scale), or a
       cut-out of it (TOX, TOY: minus the cut-out's corner). resetT sets that base transform. */
    var TSX = 1, TSY = 1, TOX = 0, TOY = 0;
    function resetT() { ctx.setTransform(TSX, 0, 0, TSY, TOX, TOY); }

    /* a soft elliptical pool of light lying on a horizontal surface */
    function groundGlow(x, y, z, rx, rz, set, alpha) {
      if (alpha < 0.004) return;
      if (!P(x, y, z)) return;
      var cx = PX, cy = PY;
      if (!P(x + 0.5, y, z)) return;
      var ax = (PX - cx) * 2 * rx, ay = (PY - cy) * 2 * rx;
      if (!P(x, y, z + 0.5)) return;
      var bx = (PX - cx) * 2 * rz, by = (PY - cy) * 2 * rz;
      ctx.setTransform(ax * TSX, ay * TSY, bx * TSX, by * TSY, cx * TSX + TOX, cy * TSY + TOY);
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(pick(set, Math.max(Math.abs(ax) + Math.abs(bx), Math.abs(ay) + Math.abs(by)) * 1.2), -1, -1, 2, 2);
      resetT();
    }
    /* lay a picture over a flat face, given three of its corners (top left, top right, bottom
       left); the current path clips it */
    function skin(img, x0, y0, z0, x1, y1, z1, x2, y2, z2) {
      var ax, ay, bx, by, ox, oy;
      if (!P(x0, y0, z0)) return; ox = PX; oy = PY;
      if (!P(x1, y1, z1)) return; ax = (PX - ox) / img.width; ay = (PY - oy) / img.width;
      if (!P(x2, y2, z2)) return; bx = (PX - ox) / img.height; by = (PY - oy) / img.height;
      ctx.save(); ctx.clip();
      ctx.setTransform(ax * TSX, ay * TSY, bx * TSX, by * TSY, ox * TSX + TOX, oy * TSY + TOY);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    }
    /* a round glow facing the camera, sized in metres */
    function glowAt(x, y, z, wM, hM, set, alpha) {
      if (alpha < 0.004 || !P(x, y, z)) return;
      var w = wM * PS, h = hM * PS;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(pick(set, Math.max(w, h)), PX - w / 2, PY - h / 2, w, h);
    }
    /* The vignette is painted into the backdrop. Things drawn later near the frame edge ask
       here for the same darkening. */
    function vig(x, y) {
      var dx = x - size.w / 2, dy = y - size.h * 0.52, u = (Math.sqrt(dx * dx + dy * dy) - vR0) / (vR1 - vR0);
      return u <= 0 ? 1 : u >= 1 ? 0.4 : u < 0.55 ? 1 - 0.364 * u : 0.8 - 0.889 * (u - 0.55);
    }

    /* ---------------------------------------------------------------- layer caches
       Most of the picture only changes when the camera or a lighting level changes. Each such
       group of things is drawn through a cache: while its key keeps changing, the group is
       drawn straight to the screen; once the key has held for a few frames, it is drawn once
       into canvases of its own and copied from there. Whatever moves by itself (leaf shimmer,
       wing content, the sky, the console rings) is always drawn live. */
    function newLayer(n) {
      var L = { cv: [], g: [], key: null, still: 0, ready: false, box: [] }, i;
      for (i = 0; i < n; i++) { L.cv.push(makeCanvas(1, 1)); L.g.push(L.cv[i].getContext('2d')); }
      return L;
    }
    var bgL = { key: null, still: 0, ready: false }, treeL = newLayer(3), frontL = newLayer(2), builtThisFrame = false;
    var bgFull = makeCanvas(1, 1), bgFullG = bgFull.getContext('2d', { alpha: false }), bgSmall = makeCanvas(1, 1), bgSmallG = bgSmall.getContext('2d', { alpha: false });
    /* true once the key has held for 'hold' frames in a row */
    function settled(L, key, hold) {
      if (key !== L.key) { L.key = key; L.still = 0; L.ready = false; return false; }
      return ++L.still >= hold;
    }
    /* at most one layer is rebuilt per frame, so that the cost of rebuilding is spread out */
    function buildSlot() { if (builtThisFrame) return false; builtThisFrame = true; return true; }
    /* A layer canvas is only as large as the box of screen it covers: small canvases are cheap to
       copy, and a browser that defers canvas drawing is not pushed into flushing early. */
    function openLayer(L, i, box) {
      var c = L.cv[i], g = L.g[i];
      L.box[i] = box;
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (c.width !== box[2] || c.height !== box[3]) { c.width = box[2]; c.height = box[3]; } else g.clearRect(0, 0, box[2], box[3]);
      ctx = g; TOX = -box[0]; TOY = -box[1]; resetT(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    function closeLayer() { ctx = screen; TOX = TOY = 0; }
    function stamp(L, i, op) {
      var b = L.box[i];
      if (!b) return;
      ctx.globalCompositeOperation = op; ctx.globalAlpha = 1;
      ctx.drawImage(L.cv[i], b[0], b[1]);
    }
    function pixelBox(x0, y0, x1, y1) {
      x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(size.w, Math.ceil(x1)); y1 = Math.min(size.h, Math.ceil(y1));
      return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
    }
    /* screen box of a box in the world, or the whole canvas if part of it is behind the camera */
    function worldBox(xa, xb, ya, yb, za, zb, pad) {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
      for (i = 0; i < 8; i++) {
        if (!P(i & 1 ? xb : xa, i & 2 ? yb : ya, i & 4 ? zb : za)) return [0, 0, size.w, size.h];
        if (PX < x0) x0 = PX; if (PX > x1) x1 = PX; if (PY < y0) y0 = PY; if (PY > y1) y1 = PY;
      }
      return pixelBox(x0 - pad, y0 - pad, x1 + pad, y1 + pad);
    }
    function q8(v) { return (v * 255 + 0.5) | 0; }

    /* ---------------------------------------------------------------- targets and smoothing */
    function lookState(key) {
      var s;
      if (key === 'launch') return cueState(52, false, dSteps);          /* the hero hold in green and gold */
      s = LOOKS[key] || LOOKS.reception;
      if (key === 'finale') { s = copyS(s); s.fireworks = 1; }
      if (key === 'drones') { s = copyS(s); s.droneStep = skyStep; }
      return s;
    }
    function target(reduced) {
      var s, pose;
      if (mode === 'cue') { s = cueState(modeValue, true, dSteps); pose = cuePose(modeValue, reduced); }
      else if (mode === 'sky') { s = copyS(LOOKS.drones); s.droneStep = skyStep; pose = SHOTS.sky; }
      else if (mode === 'look') { s = lookState(lookKey); pose = SHOTS.master; }
      else { s = eveningState(modeValue, dSteps); pose = eveningPose(modeValue, reduced); }
      if (shotOverride && SHOTS[shotOverride]) pose = SHOTS[shotOverride];
      return { s: s, pose: pose };
    }
    function poseGap(a, b) { var m = 0, i; for (i = 0; i < 8; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; }
    function advance(tgt, dt, snap, reduced) {
      var i, k, c, moving;
      T = tgt.s;
      if (snap || !S || !camPose) {
        S = copyS(T); camPose = tgt.pose.slice();
        for (i = 0; i < 8; i++) camVel[i] = 0;
        dip = 0;
        return;
      }
      var ease = Math.max(0.02, +api.ease || 0), a = 1 - Math.exp(-dt / ease), aFast = 1 - Math.exp(-dt / Math.min(ease, 0.22));
      for (i = 0; i < KEYS.length; i++) {
        k = KEYS[i]; c = KCLASS[i];
        if (c === 2) { S[k] = T[k]; continue; }
        S[k] += (T[k] - S[k]) * (c === 1 ? aFast : a);
        if (Math.abs(T[k] - S[k]) < 3e-4) S[k] = T[k];                     /* arrive, so that the caches can settle */
      }
      if (reduced) {
        /* no camera travel: dip to dark, cut, come back */
        if (poseGap(camPose, tgt.pose) > 1e-3) { dip = Math.min(1, dip + dt / 0.35); if (dip >= 1) camPose = tgt.pose.slice(); }
        else dip = Math.max(0, dip - dt / 0.5);
      } else {
        /* critically damped spring toward the target pose: smooth starts and stops, no overshoot */
        var st = clamp(ease * 1.3, 0.05, 3), om = 2 / st, x = om * dt, ex = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), ch, tmp;
        moving = false;
        for (i = 0; i < 8; i++) {
          ch = camPose[i] - tgt.pose[i]; tmp = (camVel[i] + om * ch) * dt;
          camVel[i] = (camVel[i] - om * tmp) * ex; camPose[i] = tgt.pose[i] + (ch + tmp) * ex;
          if (Math.abs(camPose[i] - tgt.pose[i]) > 4e-4 || Math.abs(camVel[i]) > 4e-3) moving = true;
        }
        if (!moving) for (i = 0; i < 8; i++) { camPose[i] = tgt.pose[i]; camVel[i] = 0; }
        dip = Math.max(0, dip - dt / 0.5);
      }
    }

    /* ---------------------------------------------------------------- frame-wide derived values */
    var crownLevel = 0, trunkLevel = 0, crownCol = COL.gold, hazeCol = COL.gold, tA = 0, tG = 1, tW = 1, spanL = 0, spanR = 1;
    function derive() {
      var sum = S.cAmber + S.cGold + S.cWhite + S.cGreen || 1, a = S.cAmber / sum, g = S.cGold / sum, w = S.cWhite / sum, n = S.cGreen / sum;
      tA = a; tG = a + g; tW = a + g + w;
      crownCol = [COL.amber[0] * a + COL.gold[0] * g + COL.white[0] * w + COL.green[0] * n, COL.amber[1] * a + COL.gold[1] * g + COL.white[1] * w + COL.green[1] * n, COL.amber[2] * a + COL.gold[2] * g + COL.white[2] * w + COL.green[2] * n];
      crownLevel = lerp(S.leafPre, S.leafPost, clamp01((S.rise - 0.45) / 0.55));
      trunkLevel = lerp(S.branchPre, S.branchPost, clamp01(S.rise / 0.35));
      /* the air round the stage takes the colour of whatever is brightest: the crown, or the night */
      hazeCol = mixRGB(mixRGB([120, 150, 226], [230, 150, 96], S.skyWarm), crownCol, clamp01(crownLevel * 1.5));
      /* left and right ends of the stage on screen, for fills and lines that fade toward them */
      spanL = P(-DECK_HALF - 1.5, DECK_Y, -1.5) ? PX : 0; spanR = P(DECK_HALF + 1.5, DECK_Y, -1.5) ? PX : size.w;
      if (!(spanR - spanL > 8)) { spanL = 0; spanR = size.w; }
    }
    function fadeFill(c) {
      var g = ctx.createLinearGradient(spanL, 0, spanR, 0), d = rgba([c[0] * 0.2, c[1] * 0.2, c[2] * 0.2]), m = rgba([c[0] * 0.78, c[1] * 0.78, c[2] * 0.78]), f = rgba(c);
      g.addColorStop(0, d); g.addColorStop(0.15, m); g.addColorStop(0.3, f); g.addColorStop(0.7, f); g.addColorStop(0.85, m); g.addColorStop(1, d);
      return g;
    }
    function fadeLine(c, a) {
      var g = ctx.createLinearGradient(spanL, 0, spanR, 0);
      g.addColorStop(0, rgba(c, 0)); g.addColorStop(0.07, rgba(c, a * 0.4)); g.addColorStop(0.2, rgba(c, a)); g.addColorStop(0.8, rgba(c, a)); g.addColorStop(0.93, rgba(c, a * 0.4)); g.addColorStop(1, rgba(c, 0));
      return g;
    }

    /* ---------------------------------------------------------------- backdrop: sky, ground, surroundings */
    function skyColours() {
      var c = S.skyCool, w = S.skyWarm;
      return {
        top: [3 + c, 5 + 3 * c, 11 + 9 * c],
        mid: [6 + 2 * c + 10 * w, 10 + 6 * c + 3 * w, 22 + 19 * c - 2 * w],
        haze: [14 + 6 * c + 50 * w, 20 + 13 * c + 20 * w, 38 + 30 * c - 4 * w]
      };
    }
    /* The surrounding trees. Their soft parts (the dark mass of each crown and the light it
       holds) belong to the small backdrop picture; stems and glints are drawn sharp on top. */
    function perimeterSoft() {
      var lit = S.perim, w = size.w, i, j, t, b, px;
      var light = tintSet('soft', mixRGB(mixRGB([50, 62, 54], [44, 56, 88], S.skyCool), mixRGB(COL.leaf, COL.gold, 0.45), clamp01(lit * 1.6)));
      for (i = 0; i < perim.length; i++) {
        t = perim[i]; b = t.blobs;
        if (!P(t.x, t.h * 0.6, t.z)) continue;
        if (PX < -t.h * PS || PX > w + t.h * PS) continue;
        ctx.globalCompositeOperation = 'source-over';
        for (j = 0; j < t.n; j += 2) {                                        /* the mass of the crown, against the sky */
          if (!P(b[j * 6], b[j * 6 + 1], b[j * 6 + 2])) continue;
          px = b[j * 6 + 3] * PS * 1.7;
          ctx.globalAlpha = 0.6; ctx.drawImage(pick(SO.shade, px), PX - px / 2, PY - px / 2, px, px);
        }
        ctx.globalCompositeOperation = 'lighter';
        for (j = 0; j < t.n; j++) {                                           /* the light it holds: strongest on the underside */
          if (!P(b[j * 6], b[j * 6 + 1], b[j * 6 + 2])) continue;
          px = b[j * 6 + 3] * PS * 0.95;
          ctx.globalAlpha = Math.min(1, (0.05 + lit * (0.6 - 0.46 * b[j * 6 + 4])) * b[j * 6 + 5]);
          ctx.drawImage(pick(light, px), PX - px / 2, PY - px / 2, px, px);
        }
        if (lit > 0.03) groundGlow(t.x, 0.02, t.z, t.h * 0.3, t.h * 0.3, SO.gold, lit * 0.2);      /* its uplight on the ground */
      }
    }
    function perimeterSharp() {
      var lit = S.perim, w = size.w, i, j, t, b, px, py, ps, st, dim, stem = mixRGB([18, 16, 14], [104, 78, 46], clamp01(lit * 1.2));
      ctx.lineCap = 'round';
      for (i = 0; i < perim.length; i++) {
        t = perim[i]; b = t.blobs;
        if (!P(t.x, t.h * 0.6, t.z)) continue;
        if (PX < -t.h * PS || PX > w + t.h * PS) continue;
        dim = vig(PX, PY);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.strokeStyle = rgba(stem, (0.34 + 0.3 * lit) * dim);
        for (j = 0; j < t.stems.length; j++) {
          st = t.stems[j];
          if (!P(st[0], st[1], st[2])) continue;
          ctx.beginPath(); ctx.moveTo(PX, PY);
          if (!P(st[3], st[4], st[5])) continue;
          px = PX; py = PY; ps = PS;
          if (!P(st[6], st[7], st[8])) continue;
          ctx.quadraticCurveTo(px, py, PX, PY);
          ctx.lineWidth = Math.max(0.7 * U, 0.1 * ps); ctx.stroke();
        }
        if (lit > 0.05) {                                                    /* a few leaves catching the uplight */
          ctx.globalCompositeOperation = 'lighter';
          for (j = 0; j < t.n; j += 3) {
            if (!P(b[j * 6], b[j * 6 + 1], b[j * 6 + 2])) continue;
            px = Math.max(2.4 * U, 0.26 * PS);
            ctx.globalAlpha = Math.min(1, lit * 0.5 * b[j * 6 + 5] * dim); ctx.drawImage(pick(GL.gold, px), PX - px / 2, PY - px / 2, px, px);
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }

    /* Everything soft behind the stage: night sky, far dunes, ground, the haze round the stage,
       the masses of the surrounding trees, pools of light on the ground, and the vignette. It is
       painted at a quarter of the size and scaled up, which is all a picture this soft needs. */
    function paintSoft() {
      var w = size.w, h = size.h, hy = cam.horizon, k = skyColours(), g, i, started = false, lastX = 0;
      var floorAvg = (S.floorPre + S.floorPost) / 2, stepAvg = (S.stepPre + S.stepPost) / 2, ground = [6 + S.skyCool, 8 + S.skyCool, 14 + 3 * S.skyCool];
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgb(3,4,7)'; ctx.fillRect(0, 0, w, h);
      if (hy > 0) {
        g = ctx.createLinearGradient(0, hy, 0, hy - cam.F * 0.62);
        g.addColorStop(0, rgba(k.haze)); g.addColorStop(0.07, rgba(mixRGB(k.haze, k.mid, 0.5))); g.addColorStop(0.3, rgba(k.mid)); g.addColorStop(1, rgba(k.top));
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, Math.min(h, Math.ceil(hy) + 1));
      }
      if (hy < h) {                                                          /* the ground leaves the horizon in the colour of the haze */
        g = ctx.createLinearGradient(0, hy, 0, hy + cam.F * 0.5);
        g.addColorStop(0, rgba(k.haze)); g.addColorStop(0.025, rgba(mixRGB(k.haze, ground, 0.4))); g.addColorStop(0.08, rgba(mixRGB(k.haze, ground, 0.75)));
        g.addColorStop(0.2, rgba(ground)); g.addColorStop(1, 'rgb(3,4,7)');
        ctx.fillStyle = g; ctx.fillRect(0, Math.max(0, hy), w, h - Math.max(0, hy));
      }
      if (hy > -40 && hy < h + 40) {                                          /* far dunes: a quiet edge to the horizon */
        ctx.beginPath();
        for (i = 0; i < far.length; i++) {
          if (!P(far[i][0], far[i][1], far[i][2])) continue;
          if (!started) { ctx.moveTo(PX, hy + 2); started = true; }
          ctx.lineTo(PX, PY); lastX = PX;
        }
        if (started) { ctx.lineTo(lastX, hy + 2); ctx.closePath(); ctx.fillStyle = rgba(mixRGB(k.haze, ground, 0.3)); ctx.fill(); }
      }
      ctx.globalCompositeOperation = 'lighter';
      glowAt(0, DECK_Y + 3.5, 18, 104, 26, tintSet('soft', hazeCol), 0.07 + 0.2 * crownLevel + 0.09 * S.wing);      /* the air round the stage, lit by it */
      perimeterSoft();
      /* light spilled on the ground: in front of the steps, along the aisle, round the console */
      ctx.globalCompositeOperation = 'lighter';
      groundGlow(0, 0.01, -6.5, 19, 5.6, tintSet('soft', mixRGB(COL.amber, crownCol, 0.5)), 0.05 + 0.1 * stepAvg + 0.15 * crownLevel);
      groundGlow(0, 0.01, -16.5, 2.7, 14.5, tintSet('soft', mixRGB(COL.amber, COL.gold, S.floorGold)), 0.22 * floorAvg);
      groundGlow(CONSOLE[0], 0.01, CONSOLE[2] - 0.2, 3.6, 3.2, SO.hi, 0.3 * S.pool);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      if (vignette) { ctx.fillStyle = vignette; ctx.fillRect(0, 0, w, h); }
    }
    /* the small picture scaled up, the sharp details over it, and film grain if asked for */
    function finishBackdrop(sw, sh, gr) {
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.drawImage(bgSmall, 0, 0, sw, sh, 0, 0, size.w, size.h);
      perimeterSharp();
      if (gr > 0.01) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp01(gr);
        ctx.fillStyle = grainPattern; ctx.fillRect(0, 0, size.w, size.h);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      }
    }
    function backdrop() {
      var w = size.w, h = size.h, sw = Math.ceil(w / 4), sh = Math.ceil(h / 4), gr = +api.grain || 0, still;
      var key = camKey + '|' + q8(S.skyCool) + ',' + q8(S.skyWarm) + ',' + q8(S.perim) + ',' + q8(crownLevel) + ',' + q8(S.wing) + ',' + (crownCol[0] >> 2) + ',' + (crownCol[1] >> 2) + ',' + (crownCol[2] >> 2) +
        ',' + q8(S.floorPre + S.floorPost) + ',' + q8(S.stepPre + S.stepPost) + ',' + q8(S.pool) + ',' + q8(S.floorGold) + ',' + q8(gr);
      still = cacheOn && settled(bgL, key, 2);
      if (still && bgL.ready) { ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.drawImage(bgFull, 0, 0); return; }
      if (bgSmall.width !== sw || bgSmall.height !== sh) { bgSmall.width = sw; bgSmall.height = sh; }
      ctx = bgSmallG; TSX = sw / w; TSY = sh / h; resetT();
      paintSoft();
      TSX = TSY = 1; ctx = screen; resetT();
      if (still && buildSlot()) {
        /* nothing is changing: keep the finished picture, grain and all, and copy it from now on */
        if (bgFull.width !== w || bgFull.height !== h) { bgFull.width = w; bgFull.height = h; }
        ctx = bgFullG; resetT();
        finishBackdrop(sw, sh, gr);
        ctx = screen; bgL.ready = true;
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        ctx.drawImage(bgFull, 0, 0);
        return;
      }
      finishBackdrop(sw, sh, cacheOn ? 0 : gr);            /* in motion the grain is left out; it costs more than it shows */
    }

    /* ---------------------------------------------------------------- sky
       The seam: view.project(x, y, z) answers in canvas pixels, or null behind the camera.
       view.horizon (the horizon's row) is an extra the sky module may ignore. Drawing is
       clipped to the part of the frame above the far dunes. */
    var skyView = { w: 0, h: 0, horizon: 0, project: function (x, y, z) { return P(x, y, z) ? { x: PX, y: PY, s: PS } : null; } };
    function drawSky(time, animT) {
      var opts = { stars: S.stars, drones: S.drones, step: S.droneStep, count: skyCount, fireworks: S.fireworks, fireTime: fireTime };
      var bottom = Math.min(size.h, cam.horizon - cam.F * 0.011);
      if (bottom <= 0) return;
      if (!skyObj && !skyBroken && R.Sky && typeof R.Sky.create === 'function') {
        try { skyObj = R.Sky.create({ seed: 11 }); } catch (e) { skyBroken = true; if (window.console) console.error('[roots] sky.create failed, using the stand-in', e); }
      }
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, size.w, bottom); ctx.clip();
      if (skyObj && !skyBroken) {
        skyView.w = size.w; skyView.h = size.h; skyView.horizon = cam.horizon;
        try { skyObj.draw(ctx, skyView, time, opts); ctx.restore(); return; }
        catch (e2) { skyBroken = true; if (window.console) console.error('[roots] sky.draw failed, using the stand-in', e2); }
        ctx.restore(); ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, size.w, bottom); ctx.clip();
      }
      standInSky(animT, opts);
      ctx.restore();
    }
    /* stand-in sky: seeded stars, and very plain drones and willows so the timeline still reads */
    function standInSky(t, o) {
      var w = size.w, h = size.h, n = starField.n, v = starField.v, i, cz, k, x, y, a, s, sp;
      ctx.globalCompositeOperation = 'lighter';
      if (o.stars > 0.01) {
        for (i = 0; i < n; i++) {
          cz = v[i * 3] * cam.fx + v[i * 3 + 1] * cam.fy + v[i * 3 + 2] * cam.fz;
          if (cz < 0.2) continue;
          k = cam.F / cz;
          x = cam.cx + (v[i * 3] * cam.rx + v[i * 3 + 2] * cam.rz) * k; if (x < -4 || x > w + 4) continue;
          y = cam.cy - (v[i * 3] * cam.ux + v[i * 3 + 1] * cam.uy + v[i * 3 + 2] * cam.uz) * k; if (y < -4 || y > h) continue;
          a = o.stars * (0.16 + 0.84 * starField.m[i]) * clamp01(v[i * 3 + 1] * 9 + 0.1) * (0.82 + 0.18 * Math.sin(t * starField.fr[i] + starField.ph[i]));
          s = (2.2 + 4.4 * starField.m[i]) * U; sp = pick(starField.warm[i] ? GL.hi : GL.moon, s);
          ctx.globalAlpha = Math.min(1, a); ctx.drawImage(sp, x - s / 2, y - s / 2, s, s);
        }
      }
      if (o.drones > 0.01) {                                                /* a seed-shaped ring of points, nothing more */
        var cnt = o.count || 500, st = o.step || 0, ring, tt, sc;
        for (i = 0; i < cnt; i++) {
          ring = i % 3; tt = i / cnt * TAU * 3 + ring; sc = (1 - ring * 0.27) * (1 + 0.06 * Math.sin(st * 1.3));
          if (!P(SKY_CENTRE[0] + 48 * sc * Math.cos(tt + st * 0.5), SKY_CENTRE[1] + 26 * sc * Math.sin(tt) * (1 + 0.3 * Math.cos(tt)), SKY_CENTRE[2])) continue;
          s = 5 * U; ctx.globalAlpha = o.drones * 0.9; ctx.drawImage(pick(GL.hi, s), PX - s / 2, PY - s / 2, s, s);
        }
      }
      if (o.fireworks > 0.01) {                                             /* five slow gold willows on a loop */
        var b, j, q, age, life, ang, spd, ta, drag, ox, oy;
        for (b = 0; b < 5; b++) {
          if (o.fireTime - b * 1.05 < 0) continue;
          age = (o.fireTime - b * 1.05) % 5.4; life = age / 4.8; if (life >= 1) continue;
          ox = (b - 2) * 27 + 8 * Math.sin(b * 2.3); oy = 98 + 10 * Math.cos(b * 1.7);
          for (j = 0; j < 26; j++) {
            ang = j / 26 * TAU + b; spd = 13 + 5 * Math.sin(j * 7.3 + b);
            for (q = 0; q < 7; q++) {
              ta = age - q * 0.1; if (ta <= 0) break;
              drag = 1 - Math.exp(-ta * 1.1);
              if (!P(ox + Math.cos(ang) * spd * drag * 1.6, oy + Math.sin(ang) * spd * drag * 0.9 - 2.9 * ta * ta, SKY_CENTRE[2])) continue;
              s = (4.6 - q * 0.4) * U; ctx.globalAlpha = Math.min(1, o.fireworks * Math.pow(1 - life, 1.5) * (1 - q / 7) * 0.85);
              ctx.drawImage(pick(q ? GL.gold : GL.hi, s), PX - s / 2, PY - s / 2, s, s);
            }
          }
        }
      }
    }

    /* ---------------------------------------------------------------- deck */
    var deckPts = new Float64Array(3 * 64), deckN = 0;
    function drawDeck() {
      var e = stage.edges[3], n = 0, i;
      /* deck top: every second nosing point of the front edge, then the two back corners */
      for (i = 0; i < e.n; i += 2) { deckPts[n * 3] = clamp(e.P[i * 3], -DECK_HALF, DECK_HALF); deckPts[n * 3 + 1] = DECK_Y; deckPts[n * 3 + 2] = e.P[i * 3 + 2]; n++; }
      deckPts[n * 3] = DECK_HALF; deckPts[n * 3 + 1] = DECK_Y; deckPts[n * 3 + 2] = DECK_BACK; n++;
      deckPts[n * 3] = -DECK_HALF; deckPts[n * 3 + 1] = DECK_Y; deckPts[n * 3 + 2] = DECK_BACK; n++;
      deckN = n;
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      if (polyPath(deckPts, n) < 3) { deckN = 0; return; }
      ctx.fillStyle = fadeFill([11 + 34 * crownLevel + 9 * S.wing, 10 + 25 * crownLevel + 9 * S.wing, 11 + 12 * crownLevel + 10 * S.wing]);
      ctx.fill();
      ctx.save(); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      groundGlow(TREE[0], DECK_Y + 0.01, TREE[2] - 0.8, 10.5, 5.4, tintSet('soft', crownCol), 0.36 * crownLevel + 0.22 * trunkLevel);   /* pool of light under the crown */
      groundGlow(TREE[0], DECK_Y + 0.01, TREE[2] - 0.4, 3.6, 2.6, SO.ember, 0.8 * S.baseGlow);
      ctx.restore();
    }

    /* ---------------------------------------------------------------- wings
       The seam: Roots.Wings.paint(g, 0, 0, TW, TH, scene, time, { side, progress, run }) paints
       one wing's half of the panorama into a small texture. The texture is cut to the dune
       shape and laid onto the wing in vertical strips. Up to two scenes are cross-faded. */
    function paintScene(g, sd, scene, time, animT) {
      var o = { side: sd.key, progress: scene === 'roots' ? S.pRoots : scene === 'renewal' ? S.pRenewal : 1, run: S.run }, W = R.Wings;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#04060b'; g.fillRect(0, 0, TW, TH);
      if (W && typeof W.paint === 'function' && !wingsBroken) {
        g.save();
        try { W.paint(g, 0, 0, TW, TH, scene, time, o); g.restore(); return; }
        catch (e) { g.restore(); wingsBroken = true; if (window.console) console.error('[roots] wings.paint failed, using the stand-in', e); }
        g.fillRect(0, 0, TW, TH);
      }
      g.save(); standInWing(g, TW, TH, scene, animT, o); g.restore();
    }
    function sandFill(y0, y1, lit) {
      var g = ctx.createLinearGradient(0, y0, 0, y1), s = COL.sand;
      g.addColorStop(0, rgba([s[0] * lit * 1.3, s[1] * lit * 1.3, s[2] * lit * 1.3])); g.addColorStop(0.5, rgba([s[0] * lit * 0.8, s[1] * lit * 0.8, s[2] * lit * 0.8])); g.addColorStop(1, rgba([s[0] * lit * 0.42, s[1] * lit * 0.42, s[2] * lit * 0.42]));
      return g;
    }
    function drawWings(time, animT) {
      var s1 = null, s2 = null, w1 = 0, w2 = 0, i, v, mixB, level = clamp01(S.wing), si, sd, g, a, b, n, sw, x0, x1, y0, y1, bw, bh, ok, sx, sy, bi, flat;
      for (i = 0; i < SCENES.length; i++) {
        v = S[WKEYS[i]];
        if (v > w1) { s2 = s1; w2 = w1; s1 = SCENES[i]; w1 = v; } else if (v > w2) { s2 = SCENES[i]; w2 = v; }
      }
      if (!s1) { s1 = 'neutral'; w1 = 1; }
      mixB = w2 > 0.02 ? w2 / (w1 + w2) : 0;
      var edge = mixRGB(COL.gold, COL.turq, clamp01(S.skyCool * 1.15 - 0.25));     /* gold edge light on warm looks, turquoise at night */
      var sand = 0.05 + 0.1 * level + 0.1 * crownLevel, lineLit = 0.25 + 0.75 * clamp01((S.stepPre + S.stepPost) * 0.6);

      for (si = 0; si < 2; si++) {
        sd = wings[si]; n = sd.n; ok = true; x0 = 1e9; x1 = -1e9; y0 = 1e9; y1 = -1e9;
        for (i = 0; i < n; i++) {
          if (!P(sd.x[i], DECK_Y, sd.z[i])) { ok = false; break; }
          sd.bx[i] = PX; sd.by[i] = PY; if (PX < x0) x0 = PX; if (PX > x1) x1 = PX; if (PY > y1) y1 = PY;
          P(sd.x[i], DECK_Y + WING_H, sd.z[i]); sd.tx[i] = PX; sd.ty[i] = PY; if (PY < y0) y0 = PY;
        }
        if (!ok || x1 < -40 || x0 > size.w + 40 || y0 > size.h + 40 || y1 < -40) continue;
        bw = x1 - x0; bh = y1 - y0;

        /* the sand surround, behind the screen */
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        if (wallPath(sd.frame) >= 3) { ctx.fillStyle = sandFill(y0 - bh * 0.1, y1, sand); ctx.fill(); }
        if (linePath(sd.frame)) {                                             /* a hairline along its top, which carries the dune line on behind the tree */
          ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round';
          ctx.strokeStyle = rgba(COL.gold, 0.05 + 0.15 * lineLit); ctx.lineWidth = 1 * U; ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
        }

        /* content into the texture: scene, cross-fade, level, then the dune cut */
        g = sd.texG;
        if (level > 0.004) {
          paintScene(g, sd, s1, time, animT);
          if (mixB > 0) { paintScene(sd.tex2G, sd, s2, time, animT); g.globalAlpha = mixB; g.drawImage(sd.tex2, 0, 0); }
          if (S.wingWarm > 0.01) { g.globalAlpha = 0.2 * S.wingWarm; g.fillStyle = rgba(COL.amber); g.fillRect(0, 0, TW, TH); }
          g.globalAlpha = 1 - level; g.fillStyle = '#020306'; g.fillRect(0, 0, TW, TH); g.globalAlpha = 1;
        } else {
          g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
          g.fillStyle = '#020306'; g.fillRect(0, 0, TW, TH);
        }
        g.globalCompositeOperation = 'destination-in'; g.drawImage(sd.mask, 0, 0); g.globalCompositeOperation = 'source-over';

        /* onto the wing, strip by strip. Seen square-on the strips are upright rectangles, which
           are much the cheaper thing to draw; otherwise each is its own small parallelogram. */
        sw = TW / (n - 1); flat = true;
        for (i = 0; i < n - 1 && flat; i++) flat = Math.abs(sd.ty[i + 1] - sd.ty[i]) < 0.4 && Math.abs(sd.by[i + 1] - sd.by[i]) < 0.4 && Math.abs(sd.bx[i] - sd.tx[i]) < 1 && sd.tx[i + 1] > sd.tx[i];
        for (i = 0; i < n - 1; i++) {
          if (flat) {
            v = (sd.ty[i] + sd.ty[i + 1]) / 2;
            ctx.drawImage(sd.tex, i * sw, 0, sw, TH, (sd.tx[i] + sd.bx[i]) / 2, v, (sd.tx[i + 1] + sd.bx[i + 1] - sd.tx[i] - sd.bx[i]) / 2 + 0.6, (sd.by[i] + sd.by[i + 1]) / 2 - v);
            continue;
          }
          ctx.setTransform((sd.tx[i + 1] - sd.tx[i]) / sw, (sd.ty[i + 1] - sd.ty[i]) / sw, (sd.bx[i] - sd.tx[i]) / TH, (sd.by[i] - sd.ty[i]) / TH, sd.tx[i], sd.ty[i]);
          ctx.drawImage(sd.tex, i * sw, 0, sw, TH, 0, 0, sw + 0.6, TH);
        }
        resetT();

        ctx.globalCompositeOperation = 'lighter';
        if (level > 0.02) {
          /* bloom: the content shrunk to a few pixels and box-blurred twice, then stretched back
             over the wing and a margin round it; and the same, mirrored, on the deck in front */
          sd.midG.clearRect(0, 0, 112, 40); sd.midG.drawImage(sd.tex, 0, 0, 112, 40);
          a = sd.blurAG; b = sd.blurBG;
          a.globalCompositeOperation = 'source-over'; a.globalAlpha = 1; a.clearRect(0, 0, BW, BH); a.drawImage(sd.mid, BX0, BY0, BCW, BCH);
          b.clearRect(0, 0, BW, BH); b.globalCompositeOperation = 'lighter'; b.globalAlpha = 1 / 9;
          for (bi = 0; bi < 9; bi++) b.drawImage(sd.blurA, bi % 3 - 1, (bi / 3 | 0) - 1);
          a.clearRect(0, 0, BW, BH); a.globalCompositeOperation = 'lighter'; a.globalAlpha = 1 / 9;
          for (bi = 0; bi < 9; bi++) a.drawImage(sd.blurB, bi % 3 - 1, (bi / 3 | 0) - 1);
          sx = bw / BCW; sy = bh / BCH;
          ctx.globalAlpha = 0.42 * level;
          ctx.drawImage(sd.blurA, x0 - BX0 * sx, y0 - BY0 * sy, BW * sx, BH * sy);
          if (deckN && polyPath(deckPts, deckN) >= 3) {
            ctx.save(); ctx.clip();
            ctx.setTransform(1, 0, 0, -1, 0, 2 * y1);
            ctx.globalAlpha = 0.5 * level; ctx.drawImage(sd.blurA, BX0, BY0, BCW, BCH, x0, y1 - bh * 0.62, bw, bh * 0.62);
            ctx.restore();
          }
        }
        /* edge light along the dune and down the outer end */
        v = 0.3 + 0.55 * level;
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.globalAlpha = 1;
        if (linePath(sd.edge)) {
          ctx.strokeStyle = rgba(edge, 0.13 * v); ctx.lineWidth = 7 * U; ctx.stroke();
          ctx.strokeStyle = rgba(mixRGB(edge, [255, 255, 255], 0.25), 0.3 + 0.6 * v); ctx.lineWidth = 1.2 * U; ctx.stroke();
        }
        /* the sand berms in front, each with a line of light along its crest */
        for (i = 0; i < sd.berms.length; i++) {
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
          if (wallPath(sd.berms[i]) < 3) continue;
          ctx.fillStyle = sandFill(y1 - bh * 0.24, y1, sand * (i ? 0.75 : 0.9)); ctx.fill();
          ctx.globalCompositeOperation = 'lighter';
          if (linePath(sd.berms[i])) {
            ctx.strokeStyle = rgba(COL.gold, 0.1 * lineLit); ctx.lineWidth = 5 * U; ctx.stroke();
            ctx.strokeStyle = rgba(COL.goldHi, 0.18 + 0.62 * lineLit); ctx.lineWidth = 1.05 * U; ctx.stroke();
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }

    /* ---------------------------------------------------------------- the tree */
    var NXs = new Float32Array(128), NYs = new Float32Array(128), WXs = new Float32Array(128), WYs = new Float32Array(128), CXs = new Float32Array(128), CYs = new Float32Array(128),
      limbOrder = tree.limbs.map(function (l, i) { return i; }), edgeLUT = [], bodyLUT = [], hiLUT = [], streakLUT = [], LUTN = 28, heads = [];
    var LIGHT_X = -0.55, LIGHT_Y = -0.83;       /* where the key light sits on screen: up and to the left */

    /* A limb as a ribbon in screen space. sc narrows it and off moves it toward the light, so
       three calls give a dark edge, a body and a highlight band: a round bar of metal. */
    function ribbonPath(p, i0, i1, disc, sc, off) {
      var sx = p.sx, sy = p.sy, hw = p.hw, last = p.n - 1, i, a, b, tx, ty, l, nx, ny, f;
      for (i = i0; i <= i1; i++) {
        a = i > 0 ? i - 1 : 0; b = i < last ? i + 1 : last;
        tx = sx[b] - sx[a]; ty = sy[b] - sy[a]; l = Math.sqrt(tx * tx + ty * ty) || 1;
        nx = -ty / l; ny = tx / l;
        f = (nx * LIGHT_X + ny * LIGHT_Y) * 2.2; f = f < -1 ? -1 : f > 1 ? 1 : f;
        WXs[i] = nx * hw[i]; WYs[i] = ny * hw[i];
        CXs[i] = sx[i] + WXs[i] * off * f; CYs[i] = sy[i] + WYs[i] * off * f;
        NXs[i] = WXs[i] * sc; NYs[i] = WYs[i] * sc;
      }
      ctx.beginPath();
      /* edges run through the midpoints of neighbouring samples with the samples as control points,
         so the outline is one smooth curve and overlapping pieces of a strand meet exactly */
      if (i0 === 0) ctx.moveTo(CXs[0] + NXs[0], CYs[0] + NYs[0]);
      else ctx.moveTo((CXs[i0] + NXs[i0] + CXs[i0 + 1] + NXs[i0 + 1]) / 2, (CYs[i0] + NYs[i0] + CYs[i0 + 1] + NYs[i0 + 1]) / 2);
      for (i = i0 + 1; i < i1; i++) ctx.quadraticCurveTo(CXs[i] + NXs[i], CYs[i] + NYs[i], (CXs[i] + NXs[i] + CXs[i + 1] + NXs[i + 1]) / 2, (CYs[i] + NYs[i] + CYs[i + 1] + NYs[i + 1]) / 2);
      if (i1 === last) { ctx.lineTo(CXs[i1] + NXs[i1], CYs[i1] + NYs[i1]); ctx.lineTo(CXs[i1] - NXs[i1], CYs[i1] - NYs[i1]); }
      else ctx.lineTo((CXs[i1] - NXs[i1] + CXs[i1 - 1] - NXs[i1 - 1]) / 2, (CYs[i1] - NYs[i1] + CYs[i1 - 1] - NYs[i1 - 1]) / 2);
      for (i = i1 - 1; i > i0; i--) ctx.quadraticCurveTo(CXs[i] - NXs[i], CYs[i] - NYs[i], (CXs[i] - NXs[i] + CXs[i - 1] - NXs[i - 1]) / 2, (CYs[i] - NYs[i] + CYs[i - 1] - NYs[i - 1]) / 2);
      if (i0 === 0) ctx.lineTo(CXs[0] - NXs[0], CYs[0] - NYs[0]);
      ctx.closePath();
      if (disc && hw[i0] * sc > 1.2) { ctx.moveTo(CXs[i0] + hw[i0] * sc, CYs[i0]); ctx.arc(CXs[i0], CYs[i0], hw[i0] * sc, 0, TAU, true); }   /* knuckle where it leaves its parent */
    }
    /* a line along the limb, off-centre by a slowly changing amount: reads as the twist of the metal */
    function streakPath(p, i0, i1) {
      var sx = p.sx, sy = p.sy, last = p.n - 1, i, o, x, y, px = 0, py = 0;
      ctx.beginPath();
      for (i = i0; i <= i1; i++) {
        o = 0.2 + 0.42 * Math.sin(p.hp + p.l[i] * 1.9);
        x = sx[i] + WXs[i] * o; y = sy[i] + WYs[i] * o;
        if (i === i0) { if (i0 === 0) ctx.moveTo(x, y); }
        else if (i === i0 + 1) { if (i0 === 0) ctx.lineTo((px + x) / 2, (py + y) / 2); else ctx.moveTo((px + x) / 2, (py + y) / 2); }
        else ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        px = x; py = y;
      }
      if (i1 === last) ctx.lineTo(px, py);
    }
    function drawLimbPiece(p, i0, i1, level, disc) {
      var q = clamp(Math.round(level * (LUTN - 1) / 1.4), 0, LUTN - 1), w = (p.hw[i0] + p.hw[i1]) / 2;
      if (w < 1.05) { ribbonPath(p, i0, i1, false, 1, 0); ctx.fillStyle = bodyLUT[q]; ctx.fill(); return; }
      ribbonPath(p, i0, i1, disc, 1, 0); ctx.fillStyle = edgeLUT[q]; ctx.fill();
      ribbonPath(p, i0, i1, disc, 0.72, 0.16); ctx.fillStyle = bodyLUT[q]; ctx.fill();
      if (w >= 2.1) { ribbonPath(p, i0, i1, false, 0.3, 0.46); ctx.fillStyle = hiLUT[q]; ctx.fill(); }
      streakPath(p, i0, i1);
      ctx.lineCap = i0 === 0 && i1 === p.n - 1 ? 'round' : 'butt';
      ctx.strokeStyle = streakLUT[q]; ctx.lineWidth = Math.max(0.6 * U, w * 0.13); ctx.stroke();
    }

    /* light in the air behind the wood: a wide halo, a tighter cloud, then one soft cloud per pad */
    function treeGlow() {
      var cset = tintSet('soft', crownCol), rise = S.rise, pre = S.leafPre, post = S.leafPost, i, p, lvl, x, y;
      ctx.globalCompositeOperation = 'lighter';
      glowAt(TREE[0], TREE[1] + 7.2, TREE[2], 25, 12.5, cset, 0.15 * crownLevel + 0.06 * S.flare * clamp01(rise));
      glowAt(TREE[0], TREE[1] + 7.7, TREE[2], 17.5, 6.6, cset, 0.2 * crownLevel);
      glowAt(TREE[0], TREE[1] + 2.2, TREE[2], 8, 7.5, SO.amber, 0.13 * trunkLevel + 0.34 * S.baseGlow);
      for (i = 0; i < tree.pads.length; i++) {
        p = tree.pads[i];
        lvl = pre + (post - pre) * clamp01((rise - p.d) * 14);
        if (lvl < 0.01 || !P(p.x, p.y, p.z)) continue;
        x = p.rx * 3.5 * PS; y = Math.max(p.ry * 6.5 * PS, x * 0.44);
        ctx.globalAlpha = Math.min(1, 0.11 * lvl);
        ctx.drawImage(pick(cset, x), PX - x / 2, PY - y / 2, x, y);
      }
    }

    /* trunk strands, limbs and twigs */
    function treeWood() {
      var rise = S.rise, bPre = S.branchPre, bPost = S.branchPost, flare = S.flare, cool = S.rimCool, minHw = 0.42 * U, i, j, k, p, n, lm, a, b, u, v, lvl, x, y;
      for (i = 0; i < tree.paths.length; i++) {
        p = tree.paths[i]; n = p.n;
        for (j = 0; j < n; j++) {
          if (P(p.P[j * 3], p.P[j * 3 + 1], p.P[j * 3 + 2])) { p.sx[j] = PX; p.sy[j] = PY; p.hw[j] = Math.max(minHw, p.r[j] * PS); p.cz[j] = PZ; }
          else { p.sx[j] = p.sy[j] = -1e4; p.hw[j] = 0; p.cz[j] = 0; }
        }
      }
      limbOrder.sort(function (m, o) { var A = tree.limbs[m], B = tree.limbs[o]; return B.path.cz[(B.i0 + B.i1) >> 1] - A.path.cz[(A.i0 + A.i1) >> 1]; });
      /* metal by light level: dark bronze with a faint rim when unlit (a cool rim at night),
         glowing brass when lit, nearly white where the launch front has just passed */
      var e0 = mixRGB([11, 8, 6], [5, 6, 10], cool), b0 = mixRGB([34, 24, 15], [15, 18, 28], cool), h0 = mixRGB([78, 54, 28], [44, 56, 86], cool), s0 = mixRGB([132, 92, 46], [118, 146, 204], cool);
      for (i = 0; i < LUTN; i++) {
        lvl = i / (LUTN - 1) * 1.4; u = Math.pow(Math.min(1, lvl), 0.8); v = clamp01((lvl - 1) / 0.4);
        edgeLUT[i] = rgba(mixRGB(mixRGB(e0, [88, 48, 15], u), [156, 100, 42], v));
        bodyLUT[i] = rgba(mixRGB(mixRGB(b0, [190, 124, 50], u), [240, 184, 100], v));
        hiLUT[i] = rgba(mixRGB(mixRGB(h0, [248, 198, 112], u), [255, 234, 176], v));
        streakLUT[i] = rgba(mixRGB(mixRGB(s0, [255, 238, 190], u), [255, 250, 232], v), 0.55 + 0.45 * u);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineJoin = 'round';
      heads.length = 0;
      for (i = 0; i < limbOrder.length; i++) {
        lm = tree.limbs[limbOrder[i]]; p = lm.path; a = lm.i0; b = lm.i1;
        if (p.cz[a] <= 0 || p.cz[b] <= 0) continue;
        if (rise <= p.d[a]) drawLimbPiece(p, a, b, bPre, !p.trunk);
        else if (rise >= p.d[b]) drawLimbPiece(p, a, b, bPost + flare * 0.5 * Math.exp(-(rise - p.d[b]) * 9), !p.trunk);
        else {
          /* the front is inside this piece: unlit beyond it, lit and flaring behind it */
          for (k = a + 1; k < b && p.d[k] < rise; k++) { /* find the first sample past the front */ }
          if (b - k >= 1) drawLimbPiece(p, Math.max(a, k - 2), b, bPre, false);
          if (k - a >= 1) drawLimbPiece(p, a, Math.min(b, k + 1), bPost + flare * 0.5, !p.trunk);
          u = clamp01((rise - p.d[k - 1]) / ((p.d[k] - p.d[k - 1]) || 1));
          heads.push(lerp(p.sx[k - 1], p.sx[k], u), lerp(p.sy[k - 1], p.sy[k], u), lerp(p.hw[k - 1], p.hw[k], u));
        }
      }
      /* twigs: hairlines, bronze where unlit, gold behind the front */
      var groups = [tree.sub, tree.tw], wd = [Math.max(0.75 * U, 0.028 * cam.F / 56), Math.max(0.55 * U, 0.014 * cam.F / 56)], g, q, qd, cut, pass, from, to, twigCol = mixRGB([92, 62, 32], [72, 88, 126], cool);
      ctx.lineCap = 'round';
      for (g = 0; g < 2; g++) {
        q = groups[g]; qd = q.q;
        for (cut = 0; cut < q.n && q.d[cut] < rise; cut++) { /* pieces are sorted by d */ }
        for (pass = 0; pass < 2; pass++) {
          from = pass ? 0 : cut; to = pass ? cut : q.n; lvl = pass ? bPost : bPre;
          if (to <= from) continue;
          ctx.beginPath();
          for (i = from; i < to; i++) {
            j = i * 9;
            if (!P(qd[j], qd[j + 1], qd[j + 2])) continue; ctx.moveTo(PX, PY);
            if (!P(qd[j + 3], qd[j + 4], qd[j + 5])) continue; x = PX; y = PY;
            if (!P(qd[j + 6], qd[j + 7], qd[j + 8])) continue; ctx.quadraticCurveTo(x, y, PX, PY);
          }
          ctx.lineWidth = wd[g];
          ctx.strokeStyle = rgba(mixRGB(twigCol, [224, 170, 88], clamp01(lvl)), 0.42 + 0.34 * clamp01(lvl)); ctx.stroke();
        }
      }
    }

    /* the small lights: unlit metal leaves (flecks) and the leaf lights themselves */
    function treeSparks(t, withFlecks, withLeaves) {
      var w = size.w, h = size.h, rise = S.rise, pre = S.leafPre, post = S.leafPost, flare = S.flare, cool = S.rimCool, i, k, n, a, lvl, on, px, x, y, cz, kk, spr, set, u, br, tw;
      var ex = cam.ex, ey = cam.ey, ez = cam.ez, fx = cam.fx, fy = cam.fy, fz = cam.fz, rx = cam.rx, rz = cam.rz, ux = cam.ux, uy = cam.uy, uz = cam.uz, F = cam.F, ccx = cam.cx, ccy = cam.cy, dx, dy, dz;
      ctx.globalCompositeOperation = 'lighter';
      if (withFlecks) {
        var FKs = tree.flecks, amb = 0.085 + 0.05 * cool, dimSet = cool > 0.5 ? SO.cool : SO.bronze;
        n = FKs.n;
        for (i = 0; i < n; i++) {
          dx = FKs.x[i] - ex; dy = FKs.y[i] - ey; dz = FKs.z[i] - ez;
          cz = dx * fx + dy * fy + dz * fz; if (cz < 0.5) continue;
          kk = F / cz; x = ccx + (dx * rx + dz * rz) * kk; if (x < -12 || x > w + 12) continue;
          y = ccy - (dx * ux + dy * uy + dz * uz) * kk; if (y < -12 || y > h + 12) continue;
          on = (rise - FKs.d[i]) * 28; on = on < 0 ? 0 : on > 1 ? 1 : on;
          lvl = pre + (post - pre) * on;
          px = FKs.size[i] * 0.17 * kk; if (px < 2.4 * U) px = 2.4 * U;
          u = FKs.u[i];
          if (lvl * 0.5 > amb) { set = leafSo[u < tA ? 0 : u < tG ? 1 : u < tW ? 2 : 3]; a = lvl * 0.5 * FKs.b[i]; }
          else { set = dimSet; a = amb * FKs.b[i] + lvl * 0.2; }
          ctx.globalAlpha = a > 1 ? 1 : a;
          k = px <= 4 ? 0 : px <= 6 ? 1 : px <= 8 ? 2 : ladderIndex(px);
          spr = set[k] || pick(set, px);
          ctx.drawImage(spr, x - px / 2, y - px / 2, px, px);
        }
      }
      if (withLeaves) {
        var LFs = tree.leaves, breathe = 1 + 0.16 * S.breathe * Math.sin(t * 0.55), sh = S.shimmer;
        n = LFs.n;
        for (i = 0; i < n; i++) {
          dx = LFs.x[i] - ex; dy = LFs.y[i] - ey; dz = LFs.z[i] - ez;
          cz = dx * fx + dy * fy + dz * fz; if (cz < 0.5) continue;
          kk = F / cz; x = ccx + (dx * rx + dz * rz) * kk; if (x < -16 || x > w + 16) continue;
          y = ccy - (dx * ux + dy * uy + dz * uz) * kk; if (y < -16 || y > h + 16) continue;
          on = (rise - LFs.d[i]) * 28; on = on < 0 ? 0 : on > 1 ? 1 : on;
          br = (pre + (post - pre) * on) * LFs.b[i] * breathe;
          if (sh > 0.01) { tw = Math.sin(t * LFs.fr2[i] * 2.2 + LFs.ph2[i]); tw = tw > 0 ? Math.pow(tw, 10) : 0; br *= 1 + sh * (0.38 * Math.sin(t * LFs.fr[i] + LFs.ph[i]) + 1.0 * tw - 0.2); }
          if (flare > 0.01 && on > 0) br += flare * on * Math.exp(-(rise - LFs.d[i]) * 13) * 1.1;       /* the pop as a light comes on */
          if (br < 0.012) continue;
          px = LFs.size[i] * 0.21 * kk; px = (px < 3 * U ? 3 * U : px) * (0.8 + 0.45 * (br > 1.6 ? 1.6 : br));
          u = LFs.u[i]; set = leafGl[u < tA ? 0 : u < tG ? 1 : u < tW ? 2 : 3];
          k = px <= 4 ? 0 : px <= 6 ? 1 : px <= 8 ? 2 : px <= 12 ? 3 : ladderIndex(px);
          spr = set[k] || pick(set, px);
          ctx.globalAlpha = br > 1 ? 1 : br;
          ctx.drawImage(spr, x - px / 2, y - px / 2, px, px);
        }
        /* the travelling heads of the launch front on trunk and limbs */
        if (flare > 0.01) {
          for (i = 0; i < heads.length; i += 3) {
            px = heads[i + 2] * 3 + 7 * U;
            ctx.globalAlpha = Math.min(1, flare * 0.85); ctx.drawImage(pick(GL.hi, px), heads[i] - px / 2, heads[i + 1] - px / 2, px, px);
            ctx.globalAlpha = Math.min(1, flare * 0.3); ctx.drawImage(pick(SO.gold, px * 3), heads[i] - px * 1.5, heads[i + 1] - px * 1.5, px * 3, px * 3);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    /* The glow is soft enough to be painted at a quarter of the size, like the backdrop; it is
       only repainted when something it depends on has changed. */
    var glowCv = makeCanvas(1, 1), glowG = glowCv.getContext('2d'), glowKey = null, glowBox = null;
    function paintGlow() {
      var w = size.w, h = size.h, sw = Math.ceil(w / 4), sh = Math.ceil(h / 4);
      var key = camKey + '|' + q8(S.leafPre) + ',' + q8(S.leafPost) + ',' + q8(S.rise / 1.3) + ',' + q8(crownLevel) + ',' + q8(trunkLevel) + ',' + q8(S.baseGlow) + ',' + q8(S.flare) +
        ',' + (crownCol[0] >> 2) + ',' + (crownCol[1] >> 2) + ',' + (crownCol[2] >> 2);
      if (key === glowKey && cacheOn) return;
      glowKey = key;
      if (glowCv.width !== sw || glowCv.height !== sh) { glowCv.width = sw; glowCv.height = sh; }
      else { glowG.setTransform(1, 0, 0, 1, 0, 0); glowG.clearRect(0, 0, sw, sh); }      /* (the scale of the last painting is still set) */
      ctx = glowG; TSX = sw / w; TSY = sh / h; resetT(); ctx.globalAlpha = 1;
      treeGlow();
      TSX = TSY = 1; ctx = screen; resetT();
      glowBox = worldBox(-13.5, 13.5, DECK_Y - 2, DECK_Y + 14, TREE[2], TREE[2], 2);
    }
    function stampGlow() {
      var b = glowBox, kx = glowCv.width / size.w, ky = glowCv.height / size.h;
      if (!b) return;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1;
      ctx.drawImage(glowCv, b[0] * kx, b[1] * ky, b[2] * kx, b[3] * ky, b[0], b[1], b[2], b[3]);
    }
    /* While a light or the camera is moving the settled cache cannot hold, and drawing the whole
       tree afresh every frame is what makes a machine stutter. So the wood and the fine flecks are
       redrawn only every fourth frame, in turns, and carried along with the camera in between; the
       glow and the leaf lights, which the eye follows, stay live in every frame. */
    var QUICK = 4, quickL = newLayer(2), quickAt = [0, 0], quickRef = [null, null], quickNo = 0, quickWall = 0;
    function quickBox() {
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, m = 96, i;
      for (i = 0; i < 8; i++) {
        if (!P(i & 1 ? 10.4 : -10.4, DECK_Y + (i & 2 ? TREE_H + 1.2 : -0.3), TREE[2] + (i & 4 ? 5 : -5))) { x0 = y0 = -1e9; x1 = y1 = 1e9; break; }
        if (PX < x0) x0 = PX; if (PX > x1) x1 = PX; if (PY < y0) y0 = PY; if (PY > y1) y1 = PY;
      }
      x0 = Math.max(-m, Math.floor(x0 - 16 * U)); y0 = Math.max(-m, Math.floor(y0 - 16 * U));
      x1 = Math.min(size.w + m, Math.ceil(x1 + 16 * U)); y1 = Math.min(size.h + m, Math.ceil(y1 + 16 * U));
      if (x1 <= x0 || y1 <= y0) return null;
      return [x0, y0, Math.ceil((x1 - x0) / 64) * 64, Math.ceil((y1 - y0) / 64) * 64];       /* in steps, so the canvas is not made anew each time */
    }
    function quickPoint() { return P(TREE[0], DECK_Y + TREE_H * 0.6, TREE[2]) ? [PX, PY, PS] : null; }
    function quickTree(t) {
      var wall = now(), here, j, r, k, box, due;
      if (wall - quickWall > 300) quickRef[0] = quickRef[1] = null;
      quickWall = wall; quickNo++;
      here = quickPoint();
      if (!here) return false;
      for (j = 0; j < 2; j++) {
        r = quickRef[j];
        due = !r || r[3] !== size.w || r[4] !== size.h || Math.abs(here[2] / r[2] - 1) > 0.05 || Math.abs(here[0] - r[0]) > 60 || Math.abs(here[1] - r[1]) > 60;
        if (!due) due = quickNo - quickAt[j] >= QUICK;
        if (!due) continue;
        box = quickBox();
        if (!box) return false;
        openLayer(quickL, j, box);
        if (j) treeSparks(t, true, false); else treeWood();
        closeLayer();
        quickRef[j] = [here[0], here[1], here[2], size.w, size.h];
        quickAt[j] = r ? quickNo : quickNo - j * (QUICK >> 1);               /* the two take turns */
      }
      stampGlow();
      for (j = 0; j < 2; j++) {
        r = quickRef[j]; box = quickL.box[j]; k = here[2] / r[2];
        ctx.globalCompositeOperation = j ? 'lighter' : 'source-over'; ctx.globalAlpha = 1;
        ctx.drawImage(quickL.cv[j], here[0] + (box[0] - r[0]) * k, here[1] + (box[1] - r[1]) * k, box[2] * k, box[3] * k);
      }
      treeSparks(t, false, true);
      return true;
    }
    function drawTree(t) {
      var moving = S.shimmer > 0.004 || S.breathe > 0.004 || S.flare > 0.004;         /* leaf lights that change by themselves */
      var key = camKey + '|' + q8(S.branchPre) + ',' + q8(S.branchPost) + ',' + q8(S.rise / 1.3) + ',' + q8(S.rimCool) + ',' + q8(S.leafPre) + ',' + q8(S.leafPost) + ',' +
        q8(tA) + ',' + q8(tG) + ',' + q8(tW) + ',' + q8(S.baseGlow) + ',' + q8(S.flare) + (moving ? 'm' : 's'), box;
      paintGlow();
      if (cacheOn && settled(treeL, key, 3) && !treeL.ready && glowBox && buildSlot()) {
        box = worldBox(-10.4, 10.4, DECK_Y - 0.3, DECK_Y + TREE_H + 1.2, TREE[2] - 5, TREE[2] + 5, 16 * U);
        if (box) {
          openLayer(treeL, 0, box); treeWood();
          openLayer(treeL, 1, box); treeSparks(t, true, !moving);
          openLayer(treeL, 2, glowBox); stampGlow();         /* the glow at full size: copying it is cheaper than scaling it every frame */
          closeLayer();
          treeL.ready = true;
        }
      }
      if (cacheOn && !treeL.ready && R.frozenTime == null && quickTree(t)) return;
      if (!cacheOn || !treeL.ready) { stampGlow(); treeWood(); treeSparks(t, true, true); return; }
      stamp(treeL, 2, 'lighter'); stamp(treeL, 0, 'source-over'); stamp(treeL, 1, 'lighter');
      if (moving) treeSparks(t, false, true);
    }

    /* ---------------------------------------------------------------- performers */
    function drawTroupe(t) {
      var a = S.performers, i, f, wpx, hpx, lit = Math.min(0.94, 0.52 + 0.2 * crownLevel + 0.26 * S.wing);      /* lit softly by the wings; never as bright as the tree */
      if (a < 0.01) return;
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < troupe.length; i++) groundGlow(troupe[i].x, DECK_Y + 0.01, troupe[i].z, 0.55, 0.4, SO.white, 0.05 * a);
      ctx.globalCompositeOperation = 'source-over';
      for (i = 0; i < troupe.length; i++) {
        f = troupe[i];
        if (!P(f.x + 0.05 * Math.sin(t * 0.9 + f.ph), DECK_Y + f.h / 2, f.z)) continue;      /* a slow sway */
        hpx = f.h * PS; wpx = hpx * FIG_W / FIG_H * f.w;
        ctx.globalAlpha = Math.min(1, a);                                   /* the body hides what is behind it */
        ctx.drawImage(figures[f.v].dark, PX - wpx / 2, PY - hpx / 2, wpx, hpx);
        ctx.globalAlpha = Math.min(1, a * lit);                             /* and carries as much light as falls on it */
        ctx.drawImage(figures[f.v].lit, PX - wpx / 2, PY - hpx / 2, wpx, hpx);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------------------------------------------------------- steps, floor roots, audience
       These share one cache: a layer of solid things (the step faces) and a layer of light (edge
       lights, roots, the audience), which is added on top. */
    function stepFills() {
      var E = stage.edges, k, i, e;
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      var stepAvg = (S.stepPre + S.stepPost) / 2, tone = 9 + 24 * stepAvg + 14 * crownLevel;
      var tread = fadeFill([tone * 1.15, tone * 0.95, tone * 0.72]), riser = fadeFill([tone * 0.8, tone * 0.64, tone * 0.47]);
      for (k = 3; k >= 0; k--) {                                           /* far to near */
        e = E[k];
        if (k < 3) {                                                      /* tread k: from this nosing back to the next riser */
          ctx.beginPath();
          for (i = 0; i < e.n; i += 2) { if (!P(e.P[i * 3], e.P[i * 3 + 1], e.P[i * 3 + 2])) continue; if (i) ctx.lineTo(PX, PY); else ctx.moveTo(PX, PY); }
          for (i = e.n - 1; i >= 0; i -= 2) { if (P(e.P[i * 3], e.P[i * 3 + 1], e.P[i * 3 + 2] + 1)) ctx.lineTo(PX, PY); }
          ctx.closePath(); ctx.fillStyle = tread; ctx.fill();
        }
        ctx.beginPath();                                                  /* riser under nosing k */
        for (i = 0; i < e.n; i += 2) { if (!P(e.P[i * 3], e.P[i * 3 + 1], e.P[i * 3 + 2])) continue; if (i) ctx.lineTo(PX, PY); else ctx.moveTo(PX, PY); }
        for (i = e.n - 1; i >= 0; i -= 2) { if (P(e.P[i * 3], e.P[i * 3 + 1] - RISER, e.P[i * 3 + 2])) ctx.lineTo(PX, PY); }
        ctx.closePath(); ctx.fillStyle = riser; ctx.fill();
      }
    }
    /* brass edge lights; during the cue a sweep runs from both ends toward the centre */
    function stepLights() {
      var E = stage.edges, k, i, e, x0, x1, on, q, xb, half, lit, a, core, glowW, head;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (k = 0; k < 4; k++) {
        e = E[k]; half = e.half;
        for (i = 0; i < e.n; i++) {
          if (P(e.P[i * 3], e.P[i * 3 + 1], e.P[i * 3 + 2])) { e.sx[i] = PX; e.sy[i] = PY; e.ss[i] = PS; } else e.ss[i] = 0;
        }
        q = clamp01((S.sweep - 0.07 * k) / 0.8); xb = half * (1 - q);        /* beyond xb the sweep has passed */
        core = clamp(0.035 * e.ss[e.n >> 1], 0.9 * U, 2.6 * U); glowW = core * 4.2;
        for (lit = 0; lit < 2; lit++) {
          a = lit ? S.stepPost : S.stepPre;
          if (a < 0.01) continue;
          ctx.beginPath(); on = 0;
          for (i = 0; i < e.n - 1; i++) {
            x0 = e.P[i * 3]; x1 = e.P[(i + 1) * 3];
            if ((Math.abs((x0 + x1) / 2) >= xb) !== !!lit || !e.ss[i] || !e.ss[i + 1]) { on = 0; continue; }
            if (!on) { ctx.moveTo(e.sx[i], e.sy[i]); on = 1; }
            ctx.lineTo(e.sx[i + 1], e.sy[i + 1]);
          }
          ctx.strokeStyle = fadeLine(COL.gold, 0.16 * a + 0.04); ctx.lineWidth = glowW; ctx.stroke();
          ctx.strokeStyle = fadeLine(mixRGB(COL.gold, COL.goldHi, a), Math.min(1, 0.22 + 0.78 * a)); ctx.lineWidth = core; ctx.stroke();
        }
        if (q > 0.001 && q < 0.999) {                                       /* the two travelling heads */
          for (lit = -1; lit <= 1; lit += 2) {
            x0 = lit * xb;
            if (!P(x0, e.P[1], -3 + k + BULGE * (x0 / DECK_HALF) * (x0 / DECK_HALF))) continue;
            head = Math.max(10 * U, 0.75 * PS);
            ctx.globalAlpha = 0.9; ctx.drawImage(pick(GL.hi, head), PX - head / 2, PY - head / 2, head, head);
            ctx.globalAlpha = 0.5; ctx.drawImage(pick(SO.gold, head * 3), PX - head * 1.5, PY - head * 0.9, head * 3, head * 1.8);
          }
          ctx.globalAlpha = 1;
        }
      }
    }

    var RB_L = 10, RB_W = 5, rootBuckets = new Array(RB_L * RB_W), pulsePos = [0, 0, 0];
    function pointAt(ln, d) {                                              /* world position at distance d along a main line */
      var i = 1, u;
      if (d > 0) { while (i < ln.n - 1 && ln.d[i] < d) i++; }
      u = clamp01((d - ln.d[i - 1]) / ((ln.d[i] - ln.d[i - 1]) || 1));
      pulsePos[0] = lerp(ln.P[(i - 1) * 3], ln.P[i * 3], u); pulsePos[1] = lerp(ln.P[(i - 1) * 3 + 1], ln.P[i * 3 + 1], u); pulsePos[2] = lerp(ln.P[(i - 1) * 3 + 2], ln.P[i * 3 + 2], u);
      return pulsePos;
    }
    function headVisible() {                                               /* hide the head while the display is catching up after a jump */
      return S.pulseHead * clamp01(1.3 - Math.abs(S.pulse - T.pulse) * 3);
    }
    /* Floor roots. Each piece of line falls into one of a few brightness and width classes, and
       each class is stroked once: thin where the line is thin or far away, never thick. */
    function drawRoots() {
      var lines = roots.lines, pulse = S.pulse, pre = S.floorPre, post = S.floorPost, head = headVisible(), li, ln, i, n, dm, passed, B, wpx, lv, wb, key, path, lastKey, s0, s1;
      var w1 = 0.8 * U, w2 = 1.25 * U, w3 = 1.8 * U, w4 = 2.6 * U, WID = [0.65 * U, 1.0 * U, 1.5 * U, 2.2 * U, 3.1 * U], col = mixRGB(COL.amber, COL.gold, S.floorGold);
      for (i = 0; i < rootBuckets.length; i++) rootBuckets[i] = null;
      for (li = 0; li < lines.length; li++) {
        ln = lines[li]; n = ln.n; lastKey = -1;
        for (i = 0; i < n; i++) {
          if (P(ln.P[i * 3], ln.P[i * 3 + 1], ln.P[i * 3 + 2])) { ln.sx[i] = PX; ln.sy[i] = PY; ln.ss[i] = PS; } else ln.ss[i] = 0;
        }
        for (i = 0; i < n - 1; i++) {
          s0 = ln.ss[i]; s1 = ln.ss[i + 1];
          if (!s0 || !s1) { lastKey = -1; continue; }
          dm = (ln.d[i] + ln.d[i + 1]) / 2;
          passed = (pulse - dm) * 45; passed = passed < 0 ? 0 : passed > 1 ? 1 : passed;
          B = pre + (post - pre) * passed;
          if (head > 0.01) B += head * (passed * 1.1 * Math.exp(-(pulse - dm) * 9) + (1 - passed) * 0.5 * Math.exp(-(dm - pulse) * 70));   /* bright head, soft tail */
          B *= 0.4 + 0.6 * Math.min(1, ln.wf[i]);
          wpx = 0.055 * ln.wf[i] * (s0 + s1) / 2;
          lv = B * 6.5 | 0; if (lv > RB_L - 1) lv = RB_L - 1;
          wb = wpx < w1 ? 0 : wpx < w2 ? 1 : wpx < w3 ? 2 : wpx < w4 ? 3 : 4;
          key = lv * RB_W + wb;
          path = rootBuckets[key] || (rootBuckets[key] = new Path2D());
          if (key !== lastKey) path.moveTo(ln.sx[i], ln.sy[i]);
          path.lineTo(ln.sx[i + 1], ln.sy[i + 1]);
          lastKey = key;
        }
      }
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 1; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (key = 0; key < rootBuckets.length; key++) {
        path = rootBuckets[key]; if (!path) continue;
        B = ((key / RB_W | 0) + 0.5) / 6.5; wb = key % RB_W;
        ctx.strokeStyle = rgba(col, 0.035 + 0.17 * Math.min(1, B)); ctx.lineWidth = WID[wb] * 3.4; ctx.stroke(path);
        ctx.strokeStyle = rgba(mixRGB(col, [255, 244, 214], clamp01(B - 0.5)), Math.min(1, 0.13 + 0.87 * B)); ctx.lineWidth = WID[wb]; ctx.stroke(path);
      }
      if (head > 0.01 && pulse > -0.01 && pulse < 1.02) {
        for (li = 0; li < 2; li++) {
          var q = pointAt(roots.mains[li], pulse);
          groundGlow(q[0], q[1], q[2], 2.6, 2.6, SO.ember, 0.5 * head);
          if (!P(q[0], q[1] + 0.03, q[2])) continue;
          wpx = clamp(0.9 * PS, 12 * U, 46 * U);
          ctx.globalAlpha = Math.min(1, head); ctx.drawImage(pick(GL.ember, wpx), PX - wpx / 2, PY - wpx / 2, wpx, wpx);
          ctx.globalAlpha = Math.min(1, head * 0.9); ctx.drawImage(pick(GL.hi, wpx * 0.5), PX - wpx / 4, PY - wpx / 4, wpx / 2, wpx / 2);
        }
        ctx.globalAlpha = 1;
      }
    }

    /* The audience: each guest is one small soft point, the head cloth catching what light there
       is. Far rows are smaller and dimmer, the rows by the stage pick up a little of its spill,
       and a guest warms as the pulse passes in the aisle. */
    function drawCrowd() {
      var n = crowd.n, w = size.w, h = size.h, head = headVisible(), zp = 0, i, x, z, px, lvl, g, dz, boost;
      var base = 0.34 * S.house + 0.05, spill = 0.22 * crownLevel + 0.08 * S.wing, lo = 4 * U, hi = 21 * U;
      if (head > 0.01) zp = pointAt(roots.mains[0], clamp(S.pulse, 0, 1))[2];
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < n; i++) {
        x = crowd.x[i]; z = crowd.z[i];
        if (!P(x, crowd.y[i], z)) continue;
        if (PX < -hi || PX > w + hi || PY > h + hi || PY < -hi) continue;
        px = 0.36 * PS; px = px < lo ? lo : px > hi ? hi : px;
        lvl = (base * clamp(30 / PZ, 0.5, 1.15) + spill * clamp01((z + 30) / 26)) * (crowd.b[i] - 0.6) * 2.5 * (crowd.dark[i] ? 0.35 : 1);
        lvl *= clamp01((PZ - 2.5) / 7) * vig(PX, PY);                      /* nobody looms in a close shot */
        if (lvl > 0.006) { ctx.globalAlpha = lvl > 1 ? 1 : lvl; ctx.drawImage(pick(clothSet, px), PX - px / 2, PY - px / 2, px, px); }
        if (head > 0.01) {                                                 /* the pulse passing in the aisle */
          dz = z - zp; g = dz > 0 ? Math.exp(-dz / 1.3) : Math.exp(dz / 4.5);
          boost = head * g * Math.exp(-Math.max(0, Math.abs(x) - 2.6) / 3.4) * clamp01((PZ - 2) / 5);
          if (boost > 0.03) {
            px *= 1.35;
            ctx.globalAlpha = Math.min(1, boost * 0.9); ctx.drawImage(pick(GL.ember, px), PX - px / 2, PY - px / 2, px, px);
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    function drawFront() {
      var key = camKey + '|' + q8(S.stepPre) + ',' + q8(S.stepPost) + ',' + q8(S.sweep / 1.3) + ',' + q8(crownLevel) + ',' + q8(S.floorPre) + ',' + q8(S.floorPost) + ',' +
        q8((S.pulse + 0.1) / 1.5) + ',' + q8(headVisible()) + ',' + q8(S.floorGold) + ',' + q8(S.house) + ',' + q8(S.wing), box;
      if (cacheOn && settled(frontL, key, 2) && !frontL.ready && buildSlot()) {
        /* everything in this group lies on or near the ground, from the deck's front part toward the camera */
        box = worldBox(-DECK_HALF - 2, DECK_HALF + 2, 0, DECK_Y + 0.9, -3.2, TREE[2] + 0.7, 18 * U);
        if (box) {
          box = [0, box[1], size.w, size.h - box[1]];
          openLayer(frontL, 0, box); stepFills();
          openLayer(frontL, 1, box); stepLights(); drawRoots(); drawCrowd();
          closeLayer();
          frontL.ready = true;
        }
      }
      if (!cacheOn || !frontL.ready) { stepFills(); stepLights(); drawRoots(); drawCrowd(); return; }
      stamp(frontL, 0, 'source-over'); stamp(frontL, 1, 'lighter');
    }

    /* ---------------------------------------------------------------- console */
    var glassShape = (function () {                                        /* rounded rectangle of the glass, in world space */
      var pts = [], r = 0.07, c, a, cx, cz, corners = [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]];
      for (c = 0; c < 4; c++) {
        cx = CONSOLE[0] + corners[c][0] * (GLASS_HX - r); cz = CONSOLE[2] + corners[c][1] * (GLASS_HZ - r);
        for (a = 0; a <= 5; a++) pts.push(cx + Math.cos((corners[c][2] + a * 18) * DEG) * r, CONSOLE_H + 0.002, cz + Math.sin((corners[c][2] + a * 18) * DEG) * r);
      }
      return new Float64Array(pts);
    })();
    function ringPath(r, y) {
      var i, a, first = true;
      ctx.beginPath();
      for (i = 0; i <= 44; i++) {
        a = i / 44 * TAU;
        if (!P(CONSOLE[0] + Math.cos(a) * r, y, CONSOLE[2] + Math.sin(a) * r)) { first = true; continue; }
        if (first) { ctx.moveTo(PX, PY); first = false; } else ctx.lineTo(PX, PY);
      }
    }
    function stoneFace(x0, z0, x1, z1, shade) {                             /* one vertical face of the plinth */
      var lit = (0.028 + 0.155 * S.pool + 0.036 * S.locator) * shade, s = COL.sand, slab = CONSOLE_H - 0.05, yt, yb, xt, g;
      if (!P((x0 + x1) / 2, CONSOLE_H, (z0 + z1) / 2)) return;
      xt = PX; yt = PY;
      if (!P((x0 + x1) / 2, 0, (z0 + z1) / 2)) { PX = xt; PY = yt + size.h; }
      yb = PY;
      g = ctx.createLinearGradient(xt, yt, PX, yb);
      g.addColorStop(0, rgba([s[0] * lit, s[1] * lit, s[2] * lit])); g.addColorStop(0.5, rgba([s[0] * lit * 0.5, s[1] * lit * 0.48, s[2] * lit * 0.46])); g.addColorStop(1, rgba([s[0] * lit * 0.2, s[1] * lit * 0.19, s[2] * lit * 0.18]));
      if (quadPath(x0, CONSOLE_H, z0, x1, CONSOLE_H, z1, x1, 0, z1, x0, 0, z0) < 3) return;
      ctx.fillStyle = g; ctx.fill();
      skin(stoneTex, x0, CONSOLE_H, z0, x1, CONSOLE_H, z1, x0, 0, z0);
      /* the top is a separate slab: its edge catches the light, with a line of shadow under it */
      if (quadPath(x0, CONSOLE_H, z0, x1, CONSOLE_H, z1, x1, slab, z1, x0, slab, z0) >= 3) { ctx.fillStyle = rgba([s[0] * lit, s[1] * lit, s[2] * lit], 0.55); ctx.fill(); }
      if (P(x0, slab, z0)) {
        xt = PX; yt = PY;
        if (P(x1, slab, z1)) { ctx.beginPath(); ctx.moveTo(xt, yt); ctx.lineTo(PX, PY); ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = Math.max(0.6 * U, 0.009 * PS); ctx.lineCap = 'butt'; ctx.stroke(); }
      }
    }
    function drawConsole(t) {
      var cx = CONSOLE[0], cz = CONSOLE[2], top = CONSOLE_H, w = size.w, h = size.h, s = COL.sand, ks, k, kc, i, j, a, lit, g, r, f, n, vis, sw, sh, sx, sy, maxCl;
      if (!P(cx, top, cz)) return;
      ks = PS; k = ks / (500 * U); kc = clamp(k, 0.3, 1.7);                   /* k: about 1 in the close shot, 0.17 in the master */
      if (PX < -2 * ks || PX > w + 2 * ks || PY < -ks || PY > h + 2 * ks) return;
      var x0 = cx - PLINTH_HX, x1 = cx + PLINTH_HX, z0 = cz - PLINTH_HZ, z1 = cz + PLINTH_HZ;

      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      if (cam.ex < x0) stoneFace(x0, z1, x0, z0, 0.6);
      if (cam.ex > x1) stoneFace(x1, z0, x1, z1, 0.6);
      if (cam.ez < z0) stoneFace(x0, z0, x1, z0, 1);
      if (cam.ez > z1) stoneFace(x1, z1, x0, z1, 1);
      /* a thin brass band near the foot, on the face toward the guest */
      if (cam.ez < z0 && k > 0.12) {
        ctx.beginPath();
        if (P(x0, 0.12, z0 - 0.002)) { ctx.moveTo(PX, PY); if (P(x1, 0.12, z0 - 0.002)) { ctx.lineTo(PX, PY); ctx.strokeStyle = rgba(COL.gold, 0.12 + 0.3 * S.pool); ctx.lineWidth = Math.max(0.7 * U, 0.012 * ks); ctx.lineCap = 'butt'; ctx.stroke(); } }
      }
      /* top slab, the light catching its front edge, and the black glass set into it */
      lit = 0.05 + 0.24 * S.pool + 0.06 * S.locator;
      if (quadPath(x0, top, z0, x1, top, z0, x1, top, z1, x0, top, z1) >= 3) {
        ctx.fillStyle = rgba([s[0] * lit, s[1] * lit, s[2] * lit]); ctx.fill();
        skin(stoneTex, x0, top, z1, x1, top, z1, x0, top, z0);
        ctx.save(); ctx.clip(); ctx.globalCompositeOperation = 'lighter';       /* the glass lights the stone round it */
        groundGlow(cx, top + 0.001, cz, 1.25, 1.0, SO.gold, 0.1 * S.pool + 0.16 * S.locator + 0.3 * S.seed);
        ctx.restore();
      }
      if (cam.ez < z0 && P(x0, top, z0)) {
        ctx.beginPath(); ctx.moveTo(PX, PY);
        if (P(x1, top, z0)) { ctx.lineTo(PX, PY); ctx.strokeStyle = rgba([s[0] * Math.min(1, lit * 2.2), s[1] * Math.min(1, lit * 2.2), s[2] * Math.min(1, lit * 2.2)], 0.9); ctx.lineWidth = Math.max(0.7 * U, 0.007 * ks); ctx.lineCap = 'butt'; ctx.stroke(); }
      }
      if (polyPath(glassShape, glassShape.length / 3) < 3) return;
      P(cx, top, cz - GLASS_HZ); sx = PX; sy = PY; P(cx, top, cz + GLASS_HZ);
      g = ctx.createLinearGradient(sx, sy, PX, PY);
      g.addColorStop(0, 'rgb(2,3,5)'); g.addColorStop(1, rgba([8 + 6 * S.skyCool, 11 + 8 * S.skyCool, 20 + 16 * S.skyCool]));     /* the night sky lying on the glass */
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(COL.gold, 0.2 + 0.35 * S.pool + 0.2 * S.locator); ctx.lineWidth = Math.max(0.6 * U, 0.006 * ks); ctx.stroke();   /* a brass inlay round the glass */

      /* everything that glows on the glass stays inside it */
      ctx.save(); ctx.clip();
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      var breath = S.breath, loc = S.locator;
      groundGlow(cx, top + 0.003, cz, 0.5, 0.5, SO.gold, loc * (0.5 + 0.16 * breath * Math.sin(t * 1.9)));
      if (k > 0.28) {
        var radii = [0.085, 0.135, 0.195], wgt = [1, 0.7, 0.42];
        for (j = 0; j < 3; j++) {
          a = loc * wgt[j] * (1 - 0.45 * breath + 0.45 * breath * (0.5 + 0.5 * Math.sin(t * 1.9 - j * 0.95)));
          if (a < 0.01) continue;
          ringPath(radii[j] * (1 + 0.03 * breath * Math.sin(t * 1.9 - j * 0.95)), top + 0.003);
          ctx.strokeStyle = rgba(COL.gold, Math.min(1, 0.34 * a)); ctx.lineWidth = 7 * U * kc; ctx.stroke();
          ctx.strokeStyle = rgba(COL.goldHi, Math.min(1, 1.5 * a)); ctx.lineWidth = 1.9 * U * kc; ctx.stroke();
        }
      } else if (loc > 0.04) {                                              /* from far away: one fine ring */
        ringPath(0.17, top + 0.003);
        ctx.strokeStyle = rgba(COL.goldHi, Math.min(1, loc * (0.75 + 0.2 * breath * Math.sin(t * 1.9)))); ctx.lineWidth = 0.9 * U; ctx.stroke();
      }
      /* the ring of light when the seed touches down */
      f = S.flash;
      if (f >= 0 && f < 1) {
        a = (1 - f) * (1 - f);
        groundGlow(cx, top + 0.003, cz, 0.5 + 0.6 * f, 0.5 + 0.6 * f, SO.hi, 0.95 * a * (1 - f));
        if (k > 0.28) {
          ringPath(0.09 + 0.62 * R.ease.out(f), top + 0.003);
          ctx.strokeStyle = rgba(COL.gold, 0.3 * a); ctx.lineWidth = 12 * U * kc * (1 - 0.5 * f); ctx.stroke();
          ctx.strokeStyle = rgba([255, 244, 214], a); ctx.lineWidth = lerp(3.4, 1, f) * U * kc; ctx.stroke();
        }
      }
      /* hairline roots growing out from under the seed; fewer orders of branching from further away */
      g = S.glassRoots;
      if (g > 0.002) {
        lit = g < 1.04 ? lerp(1, S.glassLit, clamp01((g - 0.9) / 0.14)) : S.glassLit;
        groundGlow(cx, top + 0.003, cz, 0.3 + 0.5 * Math.min(1, g), 0.24 + 0.3 * Math.min(1, g), SO.ember, 0.34 * lit * Math.min(1, g * 2));
        if (k > 0.07) {
          n = glass.n; maxCl = k > 0.45 ? 2 : k > 0.2 ? 1 : 0;
          for (vis = 0; vis < n && glass.d[vis] < g; vis++) { /* sorted by distance from the seed */ }
          var paths = [new Path2D(), new Path2D(), new Path2D()], cl, tipA = clamp01((1.04 - g) * 12), tips = [];
          for (i = 0; i < vis; i++) {
            cl = glass.cls[i]; if (cl > maxCl) continue;
            if (!P(cx + glass.s[i * 4], top + 0.003, cz + glass.s[i * 4 + 1])) continue; sx = PX; sy = PY;
            if (!P(cx + glass.s[i * 4 + 2], top + 0.003, cz + glass.s[i * 4 + 3])) continue;
            paths[cl].moveTo(sx, sy); paths[cl].lineTo(PX, PY);                 /* pieces are sorted by distance, not chained */
            if (tipA > 0.01 && glass.d[i] > g - 0.022) tips.push(PX, PY, cl);
          }
          var cw = [1.7, 1.1, 0.75], ca = [1, 0.85, 0.6], ws = Math.max(0.55, kc);
          for (cl = 0; cl <= maxCl; cl++) {
            if (k > 0.2) { ctx.strokeStyle = rgba(COL.ember, 0.16 * lit * ca[cl]); ctx.lineWidth = cw[cl] * 4.2 * U * kc; ctx.stroke(paths[cl]); }
            ctx.strokeStyle = rgba(mixRGB(COL.goldHi, [255, 255, 255], 0.2 * lit), Math.min(1, lit * ca[cl])); ctx.lineWidth = Math.max(0.6 * U, cw[cl] * U * (k > 0.2 ? kc : 0.5)); ctx.stroke(paths[cl]);
          }
          for (i = 0; i < tips.length; i += 3) {
            r = (9 - tips[i + 2] * 2.4) * U * ws;
            ctx.globalAlpha = tipA; ctx.drawImage(pick(GL.hi, r), tips[i] - r / 2, tips[i + 1] - r / 2, r, r);
          }
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
      if (k <= 0.28 && S.locator > 0.04) {                                    /* from far away the locator is a small warm glow over the console */
        ctx.globalCompositeOperation = 'lighter';
        a = S.locator * (1 + 0.15 * S.breath * Math.sin(t * 1.9));
        glowAt(cx, top + 0.06, cz, 1.5, 0.9, SO.gold, 0.5 * a);
        glowAt(cx, top + 0.012, cz, 0.6, 0.15, SO.hi, 0.9 * a);              /* and a lens of light lying on the glass */
      }

      /* the seed: comes down between 5.6 and 7, then rests in the rings */
      a = S.seed;
      if (a > 0.01) {
        var lift = (1 - S.seedDrop) * 0.3;
        ctx.globalCompositeOperation = 'lighter';
        groundGlow(cx, top + 0.004, cz, 0.2 + lift * 0.5, 0.2 + lift * 0.5, SO.gold, a * Math.max(0, 0.8 - lift * 2));
        if (P(cx, top + 0.034 + lift, cz)) {
          sw = Math.max(5 * U, SEED_LEN * PS); sh = sw * 176 / 256; sx = PX; sy = PY;
          if (k > 0.3 && P(cx, top - 0.034 - lift, cz)) {                    /* its reflection in the glass */
            ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a * 0.22 * Math.max(0, 1 - lift * 3);
            ctx.setTransform(1, 0, 0, -1, PX, PY); ctx.drawImage(seedSpr, -sw / 2, -sh / 2, sw, sh); resetT();
          }
          ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a;
          ctx.drawImage(seedSpr, sx - sw / 2, sy - sh / 2, sw, sh);
          ctx.globalCompositeOperation = 'lighter';
          r = Math.max(9 * U, sw * 0.9);
          ctx.globalAlpha = a * (k > 0.3 ? 0.35 : 0.8); ctx.drawImage(pick(GL.hi, r), sx - sw * 0.14 - r / 2, sy - sh * 0.2 - r / 2, r, r);
        }
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------------------------------------------------------- hand-off sparks */
    function drawSparks() {
      var k = S.sparks, L = tree.leaves, i, t, e, x, y, z, s;
      if (k <= 0.002 || k >= 0.998) return;
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < L.n; i += 5) {
        t = (k - L.u[i] * 0.5) / 0.5; if (t <= 0 || t >= 1) continue;
        e = t * t * (3 - 2 * t);
        /* from its leaf toward the place where the first formation gathers */
        x = lerp(L.x[i], SKY_CENTRE[0] + (L.ph[i] / TAU - 0.5) * 76, e) + Math.sin(t * 9 + L.ph[i]) * 1.4 * (1 - e);
        y = lerp(L.y[i], SKY_CENTRE[1] + (L.ph2[i] / TAU - 0.5) * 34, Math.pow(e, 1.25));
        z = lerp(L.z[i], SKY_CENTRE[2], e);
        if (!P(x, y, z)) continue;
        s = clamp(0.6 * PS, 3.5 * U, 8 * U);
        ctx.globalAlpha = Math.pow(Math.sin(Math.PI * t), 0.7);
        ctx.drawImage(pick(GL.hi, s), PX - s / 2, PY - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
    }

    /* ---------------------------------------------------------------- frame */
    function render(time, reduced) {
      var t = reduced ? 0 : time, i;
      aim(camPose);
      derive();
      camKey = size.w + 'x' + size.h;
      for (i = 0; i < 8; i++) camKey += ',' + camPose[i].toFixed(3);
      cacheOn = api.cache !== false;
      if (S.fireworks > 0.001) { if (fireStart == null) fireStart = R.frozenTime != null ? 0 : time; fireTime = time - fireStart; } else { fireStart = null; fireTime = 0; }

      var pf = api.profile, t0 = pf ? now() : 0;
      function lap(name) {
        if (!pf) return;
        if (pf.flush) screen.getImageData(0, 0, 1, 1);        /* make the rasteriser finish this stage before timing it */
        var n = now(); pf[name] = (pf[name] || 0) + n - t0; t0 = n;
      }

      ctx = screen; TSX = TSY = 1; resetT(); builtThisFrame = false;
      backdrop(); lap('backdrop');
      drawSky(time, t); lap('sky');
      drawDeck(); lap('deck');
      drawWings(time, t); lap('wings');
      drawTree(t); lap('tree');
      drawTroupe(t); lap('troupe');
      drawFront(); lap('front');
      drawConsole(t); lap('console');
      if (!reduced) drawSparks();
      ctx.globalCompositeOperation = 'source-over';
      if (dip > 0.003) { ctx.globalAlpha = smooth(dip); ctx.fillStyle = rgba(pal.night); ctx.fillRect(0, 0, size.w, size.h); }
      ctx.globalAlpha = 1;
      lap('end');
    }

    /* ---------------------------------------------------------------- public API */
    function resize() {
      size = R.fitCanvas(canvas, maxPixels);
      var w = size.w, h = size.h;
      U = clamp(focal(SHOTS.master, w, h) / 1679, 0.45, 3);                    /* line and sprite unit: 1 at 1600 x 900 */
      vR0 = Math.min(w, h) * 0.34; vR1 = Math.sqrt(w * w + h * h) * 0.6;
      vignette = screen.createRadialGradient(w / 2, h * 0.52, vR0, w / 2, h * 0.52, vR1);
      vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(0.55, 'rgba(0,0,0,0.2)'); vignette.addColorStop(1, 'rgba(0,0,0,0.6)');
      bgL.key = treeL.key = frontL.key = glowKey = null;                                 /* the caches belong to the old size */
    }
    function checkSize() {
      var cw = canvas.clientWidth || (canvas.parentNode && canvas.parentNode.clientWidth) || 1, ch = canvas.clientHeight || (canvas.parentNode && canvas.parentNode.clientHeight) || 1;
      if (!size.w || cw !== size.cw || ch !== size.ch) resize();
    }
    function now() { return window.performance && performance.now ? performance.now() : Date.now(); }

    function draw(time, dt) {
      time = +time || 0; dt = +dt || 0;
      checkSize();
      var reduced = !!(R.prefs && R.prefs.reducedMotion), wall = now();
      /* snap when the clock is frozen, on the first frame, when ease is off, or after a pause in drawing */
      var snap = R.frozenTime != null || dt <= 0 || !(api.ease > 0) || wall - lastWall > 450;
      lastWall = wall;
      advance(target(reduced), dt, snap, reduced);
      render(time, reduced);
    }

    /* the camera a DOM overlay should line up with: the one last drawn, or the target if nothing was drawn lately */
    function overlayCamera() {
      checkSize();
      if (!camPose || now() - lastWall > 450) aim(target(!!(R.prefs && R.prefs.reducedMotion)).pose);
    }
    function toCss(x, y, z) {
      var ok = P(x, y, z), kx = size.cw / size.w, ky = size.ch / size.h;
      if (!ok) return { x: -1e5, y: -1e5, s: 0, visible: false };
      return { x: PX * kx, y: PY * ky, s: PS * ky, visible: PX >= 0 && PX <= size.w && PY >= 0 && PY <= size.h };
    }

    api.setMinute = function (min) { mode = 'minute'; modeValue = +min || 0; };
    api.setCue = function (sec) { mode = 'cue'; modeValue = +sec || 0; };
    api.setSky = function (o) {
      o = o || {};
      mode = 'sky';
      if (o.step != null) skyStep = clamp(+o.step || 0, 0, 6);
      if (o.count != null) skyCount = +o.count || 500;
    };
    api.setLook = function (key) { mode = 'look'; lookKey = LOOKS[key] || key === 'launch' ? key : 'reception'; };
    api.setShot = function (name) { shotOverride = name && SHOTS[name] ? name : null; };
    api.ease = 0.6;
    api.grain = 0.6;                    /* extra: strength of the film grain in the backdrop, 0 switches it off */
    api.cache = true;                   /* extra: false draws everything live every frame (for comparing and debugging) */
    api.profile = null;                 /* extra, for harnesses: set to {} to collect milliseconds per drawing stage */
    api.draw = draw;
    api.resize = resize;
    api.project = function (x, y, z) { overlayCamera(); return toCss(x, y, z); };
    api.anchors = function () {
      overlayCamera();
      return {
        console: toCss(CONSOLE[0], CONSOLE_H, CONSOLE[2]),
        treeBase: toCss(TREE[0], TREE[1], TREE[2]),
        crownTop: toCss(TREE[0], TREE[1] + TREE_H, TREE[2]),
        /* extras, handy for labels */
        wingL: toCss(-(WING_IN + WING_OUT) / 2, DECK_Y + 2.6, WING_Z - 0.6),
        wingR: toCss((WING_IN + WING_OUT) / 2, DECK_Y + 2.6, WING_Z - 0.6),
        aisle: toCss(0, 0, -16),
        sky: toCss(SKY_CENTRE[0], SKY_CENTRE[1], SKY_CENTRE[2])
      };
    };
    /* read-only peeks for harnesses and debugging */
    api.info = function () {
      return { mode: mode, value: modeValue, look: lookKey, shot: shotOverride, size: size, state: S, pose: camPose, leaves: tree.leaves.n, flecks: tree.flecks.n, heads: crowd.n,
        wingsModule: !!(R.Wings && !wingsBroken), skyModule: !!(skyObj && !skyBroken), cached: { backdrop: bgL.ready, tree: treeL.ready, front: frontL.ready } };
    };
    resize();
    return api;
  }

  R.Maquette = {
    create: create,
    looks: LOOK_KEYS.slice(),
    shots: Object.keys(SHOTS),
    scenes: SCENES.slice(),
    cueLength: 75,
    /* extras for whoever paints the wings: the size of the picture asked for, and the height in
       metres of a wing's top edge above the deck, from u = 0 (inner end, by the tree) to 1 (outer end) */
    wingPicture: [448, 160],
    wingHeight: WING_H,
    wingTop: duneTop
  };
})();
