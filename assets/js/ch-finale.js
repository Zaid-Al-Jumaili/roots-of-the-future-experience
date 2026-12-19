/* Roots of the Future · chapter 8: the finale
   The last screen of the pitch, on one picture (Zaid/refs/3.png: the tree under gold willow
   light, the troupe on stage, seen from above the audience). It holds two beats:

     1  the pledge    the title of its shot as the headline and its line, word by word
     2  the closing   the title of the whole piece, the last line in its two parts with the
                      narrator's pause held between them, then two quiet choices: back to the
                      start, or the film

   Next / previous step between the two beats before the deck moves on.

   The picture is quietly alive: a very slow push toward the tree and one light overlay made out
   of the picture itself (its willow strands keep falling, beads of light run off their ends, a
   few embers drift down, the crown glitters). When beat 2 arrives the gold swells once and
   settles. With reduced motion the camera and the falling light hold still and the gold simply
   cross-fades to its new level.

   No words live here. The headline of beat 1 and both lines come from Zaid/shots.js (the shots
   named in Roots.copy.finale), the hero title is Roots.copy.title, the buttons are
   Roots.copy.finale.replay and .watch.

   Review: ?beat=1 or ?beat=2 opens on that beat (first visit only): index.html?t=12&beat=2#finale
   With ?t=<seconds> the beat is shown that many seconds in, camera and light included:
     beat 1   t=0.4 empty picture   t=1 headline   t=2 first half of the line   t=6 everything
     beat 2   t=1.6 the gold at its fullest, title   t=3.5 first part, the pause   t=6 both parts
              t=12 everything, the two buttons, the gold settled */
(function () {
  'use strict';
  var R = window.Roots, C = R.copy, App = R.App, F = C.finale || {};

  var PIC = 3, IW = 832, IH = 466;      /* every coordinate below is in pixels of the 832 x 466 picture */
  var SKY_H = 208;                      /* the rows that hold the sky, the bursts and the crown */
  var GOLD_H = 316;                     /* the rows the gold of the swell reaches: sky, tree and stage, not the audience */
  var GOLD = 0.36, HAZE = 0.56, CROWN = 0.42;   /* how strong that gold is at its fullest; the warm air in it, relative to that */
  var BAND = { centre: 0.36, height: 0.48, maxZoom: 1.9 };   /* the picture window on tall phones */
  var PUSH = 0.07, PUSH_BAND = 0.05;    /* how far the camera closes in, in the end */
  var PUSH_TAU = 24;                    /* seconds: it covers two thirds of that in the first 26 s and never quite stops */
  var CALM_T = 7.3;                     /* the one moment of light shown when motion is reduced */
  var SWELL = 1.6, FALL = 2.6, SETTLE = 0.28;   /* the gold of beat 2: seconds to its fullest, how fast it eases, where it rests */
  var WORD = 0.15, WORD_LEAD = 0.12, WORD_IN = 0.6;   /* pace of a line in seconds; keep in step with ch-finale.css */
  var TAU = Math.PI * 2, pal = R.pal;

  /* ---------- where things are in the picture (measured; Roots.shapes.stills[3] is used where it has an entry) ---------- */
  /* the four bursts: hub x, hub y, half the width of the dome, how far below the hub the middle strands end (in half widths) */
  var WILLOWS = [[245, 60, 84, 1.19], [405, 38, 80, 1.12], [565, 36, 77, 1.12], [715, 62, 93, 1.08]];
  var TREE_BASE = [455, 258];
  var SKYLINE = [[0, 176], [760, 176], [764, 140], [832, 140]];                  /* light never falls below this line */
  var CANOPY = [[268, 157], [276, 149], [288, 145], [300, 141], [312, 139], [322, 137], [328, 133], [322, 126], [310, 122],
    [300, 118], [295, 112], [298, 105], [310, 100], [330, 98], [345, 102], [356, 108], [368, 104], [382, 104], [392, 109],
    [399, 108], [404, 100], [412, 95], [424, 93], [434, 96], [441, 98], [447, 89], [456, 85], [466, 81], [478, 79], [488, 80],
    [497, 84], [501, 90], [498, 96], [506, 100], [516, 105], [528, 108], [540, 110], [553, 112], [566, 113], [576, 116],
    [588, 120], [600, 123], [609, 127], [613, 134], [618, 141], [628, 141], [640, 140], [650, 141], [657, 144], [664, 149],
    [672, 153], [682, 156], [690, 160], [700, 165], [690, 168], [678, 169], [668, 171], [658, 173], [646, 174], [634, 173],
    [622, 172], [612, 174], [602, 178], [590, 181], [580, 178], [572, 176], [566, 183], [556, 180], [545, 178], [532, 178],
    [520, 176], [508, 177], [498, 179], [485, 176], [470, 175], [455, 176], [440, 175], [430, 173], [420, 172], [408, 170],
    [398, 168], [388, 171], [376, 173], [364, 176], [352, 178], [340, 176], [330, 173], [318, 170], [306, 169], [296, 167],
    [286, 163], [277, 160]];
  /* bright leaves of the crown, where it glitters */
  var GLINTS = [[421, 133], [382, 132], [514, 163], [557, 165], [523, 132], [523, 163], [411, 136], [517, 129], [575, 165],
    [537, 137], [454, 130], [512, 155], [511, 170], [546, 162], [357, 156], [431, 127], [362, 131], [376, 126], [441, 127],
    [377, 141], [584, 165], [488, 146], [605, 162], [519, 169], [397, 134], [401, 126], [431, 138], [448, 116], [434, 119],
    [525, 152], [505, 122], [551, 125], [623, 155], [445, 149], [577, 172], [496, 129], [504, 152], [430, 111], [467, 138],
    [567, 159], [524, 116], [389, 142], [448, 105], [419, 140], [535, 122], [340, 152], [468, 160], [479, 140], [529, 137],
    [486, 128], [593, 162], [398, 144], [363, 160], [493, 90], [639, 161], [533, 163], [572, 136], [456, 145], [432, 100],
    [298, 153], [535, 154], [479, 172], [587, 174], [607, 150], [416, 123], [483, 99], [615, 153], [330, 154], [632, 152],
    [362, 114], [325, 147], [312, 144], [436, 156], [599, 165], [338, 131], [559, 157], [470, 94], [514, 116], [459, 120],
    [458, 164], [480, 91], [475, 165], [549, 143], [325, 105], [496, 161], [346, 120], [504, 167], [371, 136], [448, 157],
    [467, 122], [621, 167], [306, 153], [438, 103], [472, 132], [354, 138], [419, 168], [488, 168], [560, 131], [594, 149],
    [613, 146], [423, 100], [414, 113], [460, 171], [590, 128], [336, 146], [500, 175], [453, 169], [447, 142], [305, 144],
    [472, 102], [321, 158], [583, 143], [468, 172], [467, 88], [350, 158], [575, 144], [406, 118], [464, 99], [491, 110],
    [342, 160], [473, 146], [385, 119], [286, 158], [305, 114], [460, 92], [544, 173], [368, 151], [665, 168], [346, 169],
    [341, 106], [428, 158], [371, 108], [561, 174], [605, 173], [598, 175], [541, 149], [572, 123], [560, 149], [665, 156]];

  var el, liveEl, actionsEl, beats = [], img = null;
  var frozen = R.frozenTime != null;
  var active = false, beat = 1, enterAt = 0, beatAt = 0, goldFrom = 0, sounded = false, cueSig = -1;
  var vw = 1, vh = 1, band = false, boost = 1, applied = null, blend = null;
  var liveTimer = 0, tidyTimer = 0;
  var model = null, plates = null, platesTried = false, fxC = null, fxG = null, bandC = null, bandG = null;
  var wanted = R.params.has('beat') ? parseInt(R.params.get('beat'), 10) : null;
  if (wanted !== 1 && wanted !== 2) wanted = null;

  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function frac(v) { return v - Math.floor(v); }
  /* a clean list of [x, y] pairs, or null when there are too few to trust */
  function pairs(list, min) {
    if (!list || !list.length) return null;
    var out = [], i, p;
    for (i = 0; i < list.length; i++) { p = list[i]; if (p && isFinite(+p[0]) && isFinite(+p[1])) out.push([+p[0], +p[1]]); }
    return out.length >= min ? out : null;
  }

  /* ---------- the light, as data: built once, before any picture exists ---------- */
  function buildModel() {
    var s3 = null, rnd = R.rng(2011), i;
    try { s3 = (R.shapes && R.shapes.stills && R.shapes.stills[PIC]) || null; } catch (e) { s3 = null; }
    var canopy = pairs(s3 && s3.canopy, 12) || CANOPY;
    var sky = pairs(s3 && s3.skyline, 6);
    sky = sky ? sky.slice().sort(function (a, b) { return a[0] - b[0]; }) : SKYLINE;
    var base = s3 && s3.treeBase && isFinite(+s3.treeBase[0]) && isFinite(+s3.treeBase[1]) ? [+s3.treeBase[0], +s3.treeBase[1]] : TREE_BASE;

    /* the four bursts; a traced one is taken only where it agrees with what was measured here */
    var willows = WILLOWS.map(function (w) { return { x: w[0], y: w[1], r: w[2], fall: w[3], span: w[2] }; });
    if (s3 && s3.willows && s3.willows.length) {
      s3.willows.forEach(function (t) {
        var o = t && t.origin, r = t && +t.radius, drop = t && +t.drop;
        if (!o || !isFinite(+o[0]) || !isFinite(+o[1])) return;
        willows.forEach(function (w) {
          if (Math.abs(+o[0] - w.x) > w.r * 0.4 || Math.abs(+o[1] - w.y) > w.r * 0.4) return;
          var ends = w.y + w.r * w.fall;                   /* where its middle strands end, as measured here */
          w.x = +o[0]; w.y = +o[1];
          if (isFinite(r) && r > w.r * 0.8 && r < w.r * 1.25) w.r = r;
          if (isFinite(drop) && drop > 0 && Math.abs(w.y + drop - ends) < 24) ends = w.y + drop;
          w.fall = (ends - w.y) / w.r;
          w.span = Math.max(w.span, w.r);                  /* its cut-out keeps the widest measure */
        });
      });
    }
    var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, mid = 0;
    canopy.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    willows.forEach(function (w) { mid += w.x / willows.length; });
    willows.forEach(function (w, n) {
      w.top = Math.max(0, w.y - 0.52 * w.r);               /* the top of its dome (two of them leave the picture) */
      w.period = [11.4, 13.6, 12.3, 10.6][n % 4];          /* seconds for one slow fall of its strands */
      w.phase = [0, 0.37, 0.71, 0.18][n % 4];
      w.stretch = [0.17, 0.15, 0.16, 0.18][n % 4];
      w.delay = Math.abs(w.x - mid) / IW * 1.6;            /* the swell of beat 2 opens from the middle outward */
    });

    function skyAt(x) {
      var n = sky.length, k, a, b, d;
      if (x <= sky[0][0]) return sky[0][1];
      for (k = 1; k < n; k++) if (x <= sky[k][0]) { a = sky[k - 1]; b = sky[k]; d = b[0] - a[0]; return d > 0 ? R.lerp(a[1], b[1], (x - a[0]) / d) : Math.min(a[1], b[1]); }
      return sky[n - 1][1];
    }
    function crownTopAt(x) {
      var top = Infinity, n = canopy.length, k, a, b, y;
      for (k = 0; k < n; k++) {
        a = canopy[k]; b = canopy[(k + 1) % n];
        if ((a[0] <= x && b[0] > x) || (b[0] <= x && a[0] > x)) { y = R.lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0])); if (y < top) top = y; }
      }
      return top;
    }
    /* how far down light may fall at x before it would cross the crown or the horizon */
    function limitAt(x) {
      var lim = Infinity, dx;
      for (dx = -4; dx <= 4; dx += 4) lim = Math.min(lim, skyAt(x + dx), crownTopAt(x + dx));
      return lim;
    }

    /* beads of light that slide off the ends of the strands, wherever there is open sky under them
       (the strands of the two middle bursts end behind the crown: there the crown glitters instead) */
    var sparks = [];
    willows.forEach(function (w, b) {
      var n = Math.round(w.r * 0.32), j;
      for (j = 0; j < n; j++) {
        var a = -1 + 2 * (j + 0.1 + rnd() * 0.8) / n;      /* where across the dome: -1 its left edge, 1 its right */
        var x = w.x + a * w.r * 0.95;
        var end = w.y + w.r * (w.fall - 0.42 * a * a);     /* where the painted strand ends */
        var ya = Math.min(end + w.r * (0.3 + rnd() * 0.32), limitAt(x) - 3);
        var yb = end - w.r * (0.2 + rnd() * 0.1);
        var speed = 3.6 + rnd() * 2.6, ph = rnd(), size = 0.75 + rnd() * 0.5, tw = rnd() * TAU;
        if (ya - yb < w.r * 0.26 || x < 3 || x > IW - 3) continue;
        sparks.push({ b: b, x: x, lean: a * 0.07, y0: yb, y1: ya, period: (ya - yb) / speed, phase: ph, size: size, tw: tw });
      }
    });

    /* a few embers, slower and softer, where there is open sky under a burst */
    var embers = [], tries = 0;
    while (embers.length < 10 && tries < 120) {
      var bi = tries % willows.length, w = willows[bi], a = (rnd() * 2 - 1) * 0.92, x = w.x + a * w.r;
      var end = w.y + w.r * (w.fall - 0.08 - 0.4 * a * a);
      var ya = Math.min(end + w.r * (0.5 + rnd() * 0.35), limitAt(x) - 6), yb = end - w.r * (0.1 + rnd() * 0.2);
      var speed = 2.2 + rnd() * 1.3, ph = rnd(), size = 0.8 + rnd() * 0.5, sw = rnd() * TAU;
      tries++;
      if (ya - yb < 28 || x < 8 || x > IW - 8) continue;
      embers.push({ b: bi, x: x, y0: yb, y1: ya, period: (ya - yb) / speed, phase: ph, size: size, sway: sw });
    }

    var glints = GLINTS.map(function (p) { return { x: p[0], y: p[1], w: 0.45 + rnd() * 0.8, ph: rnd() * TAU, size: 0.6 + rnd() * 0.8 }; });

    return {
      canopy: canopy, sky: sky, willows: willows, sparks: sparks, embers: embers, glints: glints,
      crown: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, rx: (x1 - x0) * 0.58, ry: (y1 - y0) * 0.92 },
      aim: [base[0] + 15, 120],                            /* the heart of the crown: it holds still while the camera closes in */
      centre: mid                                          /* the middle of the four bursts */
    };
  }

  /* warm air around each burst and over the crown; g draws additively, a and b are their strengths */
  function warmAir(g, ox, oy, k, a, b) {
    var M = model, haze = R.glow(pal.amber, 256), cr = M.crown, i, w, s;
    g.globalAlpha = a;
    for (i = 0; i < M.willows.length; i++) {
      w = M.willows[i]; s = w.r * 2.7 * k;
      g.drawImage(haze, ox + w.x * k - s / 2, oy + (w.y + w.r * 0.15) * k - s / 2, s, s);
    }
    g.globalAlpha = b;
    g.drawImage(R.glow(pal.gold, 256), ox + (cr.x - cr.rx) * k, oy + (cr.y - cr.ry) * k, cr.rx * 2 * k, cr.ry * 2 * k);
  }

  /* ---------- the light, as pictures: made from the concept picture itself once it has loaded ----------
     Nothing is ever read back from these canvases, so this is safe from the file protocol. */
  function buildPlates() {
    platesTried = true;
    try {
      var M = model, g, i;

      /* where the open sky is: above the horizon, and not the crown; soft at its edges */
      var mask = canvasOf(IW, SKY_H);
      g = mask.getContext('2d');
      g.fillStyle = '#fff';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(IW, 0); g.lineTo(IW, M.sky[M.sky.length - 1][1]);
      for (i = M.sky.length - 1; i >= 0; i--) g.lineTo(M.sky[i][0], M.sky[i][1]);
      g.lineTo(0, M.sky[0][1]); g.closePath(); g.fill();
      g.globalCompositeOperation = 'destination-out';
      g.beginPath();
      M.canopy.forEach(function (p, n) { if (n) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
      g.closePath(); g.fill();
      var soft = canvasOf(IW / 4, SKY_H / 4), sg = soft.getContext('2d');
      sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'high';
      sg.drawImage(mask, 0, 0, soft.width, soft.height);
      g.globalCompositeOperation = 'destination-in';
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(soft, 0, 0, IW, SKY_H);

      /* the willow light alone: the picture's upper rows multiplied by themselves, sky only */
      var sky = canvasOf(IW, SKY_H);
      g = sky.getContext('2d');
      g.drawImage(img, 0, 0, IW, IH);
      g.globalCompositeOperation = 'multiply';
      g.drawImage(img, 0, 0, IW, IH);
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(mask, 0, 0);

      /* one soft-edged cut-out for each burst, so each can fall at its own pace */
      var bursts = M.willows.map(function (w) {
        var hw = Math.ceil(w.span * 1.14), x0 = Math.round(w.x - hw), c = canvasOf(hw * 2, SKY_H), bg = c.getContext('2d');
        bg.drawImage(sky, -x0, 0);
        var gr = bg.createLinearGradient(0, 0, hw * 2, 0);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.12, 'rgba(0,0,0,1)');
        gr.addColorStop(0.88, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        bg.globalCompositeOperation = 'destination-in'; bg.fillStyle = gr; bg.fillRect(0, 0, hw * 2, SKY_H);
        return { c: c, x0: x0 };
      });

      /* the gold of the swell, in one plate: the picture's light without its colour, highlights only,
         warmed, with warm air around each burst and over the crown. It stops above the audience. */
      var gold = canvasOf(IW, GOLD_H);
      g = gold.getContext('2d');
      g.drawImage(img, 0, 0, IW, IH);
      g.globalCompositeOperation = 'saturation';
      if (g.globalCompositeOperation === 'saturation') { g.fillStyle = '#808080'; g.fillRect(0, 0, IW, GOLD_H); }
      g.globalCompositeOperation = 'multiply';
      g.drawImage(gold, 0, 0);
      g.fillStyle = 'rgb(255,206,134)'; g.fillRect(0, 0, IW, GOLD_H);
      g.globalCompositeOperation = 'lighter';
      warmAir(g, 0, 0, 1, HAZE, CROWN);
      var foot = g.createLinearGradient(0, GOLD_H - 80, 0, GOLD_H);
      foot.addColorStop(0, 'rgba(0,0,0,1)'); foot.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.fillStyle = foot;
      g.fillRect(0, 0, IW, GOLD_H);

      /* a bead of gold with a few fainter beads above it, like the ends of the painted strands */
      var bead = canvasOf(16, 80);
      g = bead.getContext('2d');
      [[72, 7, 1], [58, 6, 0.62], [45, 5.2, 0.38], [33, 4.4, 0.22], [22, 3.8, 0.11]].forEach(function (d) {
        var rg = g.createRadialGradient(8, d[0], 0, 8, d[0], d[1]);
        rg.addColorStop(0, R.rgba([255, 222, 150], d[2])); rg.addColorStop(0.4, R.rgba([255, 184, 92], d[2] * 0.8)); rg.addColorStop(1, R.rgba([240, 150, 60], 0));
        g.fillStyle = rg; g.fillRect(0, d[0] - d[1], 16, d[1] * 2);
      });

      fxC = canvasOf(IW, SKY_H); fxG = fxC.getContext('2d');
      plates = { mask: mask, sky: sky, bursts: bursts, gold: gold, bead: bead };
    } catch (e) { plates = null; }
  }

  /* ---------- the gold level: 0 on the pledge; on the closing it swells once and settles ---------- */
  function swell(u) {
    if (u <= 0) return 0;
    if (R.prefs.reducedMotion) return SETTLE * R.smooth(u / 1.2);
    return R.smooth(u / SWELL) * (SETTLE + (1 - SETTLE) * Math.exp(-Math.max(0, u - SWELL) / FALL));
  }
  function goldAt(time, delay) {
    var u = time - beatAt, g = goldFrom > 0 ? goldFrom * (1 - R.smooth(u / 1.4)) : 0;
    if (beat === 2) g += swell(u - (delay || 0));
    return g > 1.15 ? 1.15 : g;
  }

  /* one frame of light. g draws additively; (ox, oy) is where the picture's corner is and k its scale */
  function paint(g, ox, oy, k, time) {
    var calm = R.prefs.reducedMotion, t = calm ? CALM_T : time, M = model, P = plates;
    var gold = goldAt(time, 0), i, j, a, w, gb, q, env, x, y, s;
    var glow = R.glow(pal.goldHi, 64);

    /* the strands of the picture itself keep falling: three faint copies of each burst slide down
       and stretch, each fading in and out so that their sum never changes */
    if (P && !calm) {
      var f = fxG;
      f.setTransform(1, 0, 0, 1, 0, 0); f.globalAlpha = 1; f.globalCompositeOperation = 'source-over';
      f.clearRect(0, 0, IW, SKY_H);
      f.globalCompositeOperation = 'lighter';
      for (i = 0; i < M.willows.length; i++) {
        w = M.willows[i]; gb = goldAt(time, w.delay);
        var cut = P.bursts[i], amp = 0.2 + 0.26 * gb;
        for (j = 0; j < 3; j++) {
          q = frac(t / w.period + w.phase + j / 3);
          a = Math.sin(Math.PI * q); a = amp * a * a;
          if (a < 0.004) continue;
          var sx = 1 + 0.035 * q, sy = 1 + w.stretch * q;
          f.globalAlpha = a;
          f.drawImage(cut.c, w.x - (w.x - cut.x0) * sx, w.top * (1 - sy), cut.c.width * sx, SKY_H * sy);
        }
      }
      f.globalCompositeOperation = 'destination-in'; f.globalAlpha = 1;   /* and they pass behind the crown, never over it */
      f.drawImage(P.mask, 0, 0);
      g.globalAlpha = 1;
      g.drawImage(fxC, ox, oy, IW * k, SKY_H * k);
    }

    /* the gold of the whole picture: nothing on the pledge; it swells when the closing arrives, and
       once it has settled it breathes very slightly */
    a = GOLD * gold * (calm ? 1 : 1 + 0.07 * Math.sin(t * 0.55));
    if (a > 0.004) {
      if (P) { g.globalAlpha = a > 1 ? 1 : a; g.drawImage(P.gold, ox, oy, IW * k, GOLD_H * k); }
      else warmAir(g, ox, oy, k, R.clamp01(a * HAZE), R.clamp01(a * CROWN));
    }
    var gc = goldAt(time, 0.45);                            /* the crown answers a moment after the sky */

    /* beads of light running off the ends of the strands */
    if (P) {
      for (i = 0; i < M.sparks.length; i++) {
        var sp = M.sparks[i];
        q = calm ? 0.18 + 0.5 * sp.phase : frac(t / sp.period + sp.phase);
        env = R.smooth(q / 0.14) * (1 - R.smooth((q - 0.42) / 0.58));
        a = env * (calm ? 0.8 : 0.72 + 0.28 * Math.sin(t * 5.3 + sp.tw)) * (0.5 + 0.5 * goldAt(time, M.willows[sp.b].delay));
        if (a < 0.02) continue;
        y = sp.y0 + q * (sp.y1 - sp.y0);
        x = sp.x + sp.lean * (y - sp.y0) + (calm ? 0 : 0.5 * Math.sin(t * 0.7 + sp.tw));
        var bw = 3.4 * sp.size * k, bh = 17 * sp.size * k;
        g.globalAlpha = a > 1 ? 1 : a;
        g.drawImage(P.bead, ox + x * k - bw / 2, oy + y * k - bh * 0.9, bw, bh);
      }
    }

    /* a few embers drifting down through the open sky (none when motion is reduced) */
    if (!calm) {
      for (i = 0; i < M.embers.length; i++) {
        var em = M.embers[i];
        q = frac(t / em.period + em.phase);
        env = R.smooth(q / 0.2) * (1 - R.smooth((q - 0.5) / 0.5));
        a = env * (0.34 + 0.2 * goldAt(time, M.willows[em.b].delay)) * (0.8 + 0.2 * Math.sin(t * 2.1 + em.sway));
        if (a < 0.02) continue;
        y = em.y0 + q * (em.y1 - em.y0);
        x = em.x + 3 * Math.sin(t * 0.45 + em.sway) * q;
        s = 6.5 * em.size * k;
        g.globalAlpha = a;
        g.drawImage(R.glow(pal.ember, 64), ox + x * k - s / 2, oy + y * k - s / 2, s, s);
      }
    }

    /* the crown glitters: each bright leaf catches the light now and then, more of them on the swell */
    for (i = 0; i < M.glints.length; i++) {
      var gl = M.glints[i];
      a = Math.sin(t * gl.w + gl.ph);
      a = a > 0 ? Math.pow(a, 9) : 0;
      a = a * (0.55 + 0.6 * gc) + 0.1 * gc;
      if (a < 0.03) continue;
      s = (3.2 + 2.3 * gl.size + 1.5 * gc) * k;
      g.globalAlpha = a > 1 ? 1 : a;
      g.drawImage(glow, ox + gl.x * k - s / 2, oy + gl.y * k - s / 2, s, s);
    }
    g.globalAlpha = 1;
  }

  /* the overlay handed to the picture canvas */
  function light(ctx, toScreen, time, k) {
    if (!model) return;
    if (!plates && !platesTried && img && img.complete && img.naturalWidth) buildPlates();
    var o = toScreen(0, 0), W = ctx.canvas.width, H = ctx.canvas.height;
    if (!(H > W * 1.15)) { paint(ctx, o[0], o[1], k, time); return; }

    /* a tall phone: the picture is a window with soft upper and lower edges, and its light fades with it */
    var base = W / IW, bz = R.clamp((H * BAND.height) / (IH * base), 1, BAND.maxZoom);
    var bh = IH * base * bz, y0 = Math.max(0, H * BAND.centre - bh / 2), y1 = Math.min(H, y0 + bh);
    var top = Math.floor(y0), hh = Math.ceil(y1) - top;
    if (hh < 2) return;
    if (!bandC) { bandC = canvasOf(W, hh); bandG = bandC.getContext('2d'); }
    if (bandC.width !== W || bandC.height !== hh) { bandC.width = W; bandC.height = hh; }
    var g = bandG, fade = 0.13, grad = g.createLinearGradient(0, y0 - top, 0, y1 - top);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, hh);
    g.globalCompositeOperation = 'lighter';
    paint(g, o[0], o[1] - top, k, time);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(fade, 'rgba(0,0,0,1)');
    grad.addColorStop(1 - fade, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.fillStyle = grad;
    g.fillRect(0, 0, W, hh);
    ctx.globalAlpha = 1;
    ctx.drawImage(bandC, 0, top);

    /* the bursts stand at the very top of the picture, where the window's soft edge takes it away:
       give the willow light back there, so they keep their fire and only the sky around them fades */
    var zone = Math.min(hh, Math.ceil(y0 - top + (y1 - y0) * fade));
    if (plates && zone > 2) {
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, W, zone);
      g.save();
      g.beginPath(); g.rect(0, 0, W, zone); g.clip();
      g.drawImage(plates.sky, o[0], o[1] - top, IW * k, SKY_H * k);
      g.restore();
      grad = g.createLinearGradient(0, y0 - top, 0, zone);
      grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.3, 'rgba(0,0,0,0.78)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalCompositeOperation = 'destination-in'; g.fillStyle = grad;
      g.fillRect(0, 0, W, zone);
      ctx.drawImage(bandC, 0, 0, W, zone, 0, top, W, zone);
    }
  }

  /* take the light off the shared picture once the chapter has been left and it has faded */
  function tidy() {
    var s = App.still;
    if (active || !s) return;
    try {
      var list = s.overlays || [], kept = list.filter(function (fn) { return fn !== light; });
      if (kept.length !== list.length) s.overlays = kept;
    } catch (e) { /* nothing to take off */ }
  }

  /* ---------- camera: a very slow push toward the tree, across both beats ---------- */
  /* how much of the picture the frame shows at a zoom, in picture pixels */
  function visible(zoom) {
    var ratio = vw / vh;
    if (band) return [IW / (boost * zoom), IH / zoom];
    if (ratio >= IW / IH) return [IW / zoom, IW / (ratio * zoom)];
    return [IH * ratio / zoom, IH / zoom];
  }
  function viewAt(time) {
    var u = Math.max(0, time - enterAt), M = model;
    var p = R.prefs.reducedMotion ? 0 : 1 - Math.exp(-u / PUSH_TAU);
    var z = 1 + (band ? PUSH_BAND : PUSH) * p, v0 = visible(1), v = visible(z);
    /* it starts on the four bursts with the whole sky in frame, and closes in around the heart of the crown */
    var x0 = v0[0] >= IW ? 0 : R.clamp(M.centre - v0[0] / 2, 0, IW - v0[0]);
    var ax = (M.aim[0] - x0) / v0[0], ay = M.aim[1] / v0[1];
    var view = { zoom: z, fx: M.aim[0] + (0.5 - ax) * v[0], fy: M.aim[1] + (0.5 - ay) * v[1] };
    if (blend) {                                           /* the same picture was already up with another camera: glide from it */
      var e = R.smooth(u / 2);
      if (e >= 1) blend = null;
      else view = { zoom: blend.zoom * Math.pow(view.zoom / blend.zoom, e), fx: R.lerp(blend.fx, view.fx, e), fy: R.lerp(blend.fy, view.fy, e) };
    }
    return view;
  }

  /* ---------- layout: type low on the reading side, or under the picture window on a tall phone ---------- */
  function layout() {
    vw = el.clientWidth || window.innerWidth || 1;
    vh = el.clientHeight || window.innerHeight || 1;
    band = vh > vw * 1.15;                                 /* the rule the picture canvas uses for fit 'auto' */
    var base = vw / IW;
    boost = R.clamp((vh * BAND.height) / (IH * base), 1, BAND.maxZoom);
    var bh = IH * base * boost, y0 = Math.max(0, vh * BAND.centre - bh / 2), y1 = Math.min(vh, y0 + bh);
    el.classList.toggle('fi-band', band);
    el.style.setProperty('--fi-top', Math.round(y0 + (y1 - y0) * 0.985) + 'px');
    applied = null;
  }

  /* ---------- type ---------- */
  function wordsIn(text) { return String(text).split(/\s+/).filter(Boolean).length; }

  /* one beat: a headline, a line in parts, and the second at which each of them arrives */
  function makeBeat(kind, title, shot, headClass, sayClass, headAt, lineAt, pause) {
    var parts = shot ? R.ui.parts(shot) : [], line = shot ? R.ui.line(shot) : '', kids = [], cues = [], t = lineAt, end = headAt + 1;
    if (title) {
      var head = R.el('h2', { class: headClass + ' fi-head fi-in' }, [title]);
      kids.push(head); cues.push({ el: head, at: headAt });
    }
    if (parts.length) {
      var say = R.el('p', { class: sayClass + ' fi-say', 'aria-hidden': 'true' });
      parts.forEach(function (text) {
        var part = R.ui.words(R.el('span', { class: 'fi-part is-held' }), text, 0);
        say.appendChild(part);
        cues.push({ el: part, at: t, words: true });
        end = t + WORD_LEAD + (wordsIn(text) - 1) * WORD + WORD_IN;   /* this part has arrived */
        t = end + pause - WORD_LEAD;                                  /* the next one waits for the narrator's pause */
      });
      kids.push(say);
      kids.push(R.el('p', { class: 'sr-only' }, [line]));             /* the same line in one piece, for screen readers */
    }
    return { el: R.el('div', { class: 'fi-beat fi-beat--' + kind }, kids), title: title, line: line, cues: cues, end: end };
  }

  /* show what has arrived by this second of the beat (driven from tick, so ?t= gives the same frame every time) */
  function cue(time) {
    var b = beats[beat - 1];
    if (!b) return;
    var u = time - beatAt, sig = 0, i;
    for (i = 0; i < b.cues.length; i++) if (u >= b.cues[i].at) sig |= 1 << i;
    if (sig === cueSig) return;
    cueSig = sig;
    b.cues.forEach(function (c, n) {
      var on = !!(sig & (1 << n));
      if (c.words) c.el.classList.toggle('is-held', !on); else c.el.classList.toggle('is-on', on);
    });
  }

  function announce(b) {
    window.clearTimeout(liveTimer);
    liveEl.textContent = '';
    if (b.title) liveEl.appendChild(R.el('span', null, [b.title]));
    liveEl.appendChild(document.createTextNode(' '));
    if (b.line) liveEl.appendChild(R.el('span', null, [b.line]));
    liveTimer = window.setTimeout(function () { liveEl.textContent = ''; }, 9000);
  }

  function setBeat(n, user) {
    var now = R.ticker.time, b = beats[n - 1], ae = document.activeElement;
    if (!b) return;
    var stranded = !!(user && ae && (ae.id === 'btn-next' || (actionsEl && actionsEl.contains(ae))));
    goldFrom = user && !frozen ? R.clamp01(goldAt(now, 0)) : 0;        /* the light carries on from where it is */
    beat = n; beatAt = frozen ? 0 : now;
    el.setAttribute('data-beat', String(n));

    /* the arriving beat starts from nothing, without playing anything backwards */
    var fresh = user ? [b.el] : beats.map(function (x) { return x.el; });
    if (actionsEl && (n === 2 || !user)) fresh.push(actionsEl);
    fresh.forEach(function (node) { node.classList.add('fi-cut'); });
    b.cues.forEach(function (c) { if (c.words) c.el.classList.add('is-held'); else c.el.classList.remove('is-on'); });
    if (actionsEl && n !== 2) actionsEl.classList.remove('is-on');
    beats.forEach(function (x, i) {
      var on = i === n - 1;
      x.el.classList.toggle('is-live', on);
      if (on) x.el.removeAttribute('aria-hidden'); else x.el.setAttribute('aria-hidden', 'true');
    });
    void el.offsetWidth;
    fresh.forEach(function (node) { node.classList.remove('fi-cut'); });
    cueSig = -1;
    cue(now);

    if (n === 2 && !sounded) { sounded = true; if (R.Audio) R.Audio.play('willow'); }
    if (user) announce(b);
    /* the control that had the focus has just left the screen: keep the focus in the chapter */
    if (stranded) { el.setAttribute('tabindex', '-1'); try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  }

  R.App.register({
    id: 'finale',
    backdrop: 'still',
    scrim: 'none',                    /* the shared scrims would dim the willows; the chapter shades only under its type */
    scene: 'finale',

    mount: function (section) {
      el = section;
      model = buildModel();
      img = new window.Image();       /* the picture, for the light made out of it (and it warms the cache) */
      img.src = App.ref(PIC);

      var shots = R.shots();
      var titleOf = function (n) { var s = shots[n - 1]; return s && s[1] ? String(s[1]) : ''; };
      beats = [
        makeBeat('pledge', titleOf(F.pledgeShot), F.pledgeShot, 'h-1', 'say', 0.5, 1.4, 0.6),
        makeBeat('close', C.title || '', F.shot, 'h-hero', 'say say--s', 0.9, 2.2, 1.5)
      ];

      var buttons = [];
      if (F.replay) {
        var again = R.el('button', { class: 'btn fi-btn', type: 'button', onclick: function () { App.go('opening', { focus: true }); } });
        again.innerHTML = R.icons.replay;
        again.appendChild(R.el('span', null, [F.replay]));
        buttons.push(again);
      }
      if (F.watch && R.Film) {
        var watch = R.el('button', { class: 'btn fi-btn', type: 'button', onclick: function () { App.openFilm(1); } });
        watch.innerHTML = R.icons.play;
        watch.appendChild(R.el('span', null, [F.watch]));
        buttons.push(watch);
      }
      if (buttons.length) {
        actionsEl = R.el('div', { class: 'row fi-actions' }, buttons);
        beats[1].cues.push({ el: actionsEl, at: beats[1].end + 1.3 });   /* after a breath */
      }

      liveEl = R.el('p', { class: 'sr-only', 'aria-live': 'polite' });
      el.appendChild(R.el('div', { class: 'fi-shade', 'aria-hidden': 'true' }));
      el.appendChild(R.el('div', { class: 'fi-stage' }, [
        R.el('div', { class: 'fi-beats' }, beats.map(function (b) { return b.el; })),
        actionsEl
      ]));
      el.appendChild(liveEl);
      el.setAttribute('data-beat', '1');
    },

    enter: function () {
      active = true; sounded = false;
      window.clearTimeout(tidyTimer);
      enterAt = frozen ? 0 : R.ticker.time;
      layout();

      var s = App.still, shown = false;
      if (s && s.canvas) { try { shown = parseFloat(window.getComputedStyle(s.canvas).opacity) > 0.5; } catch (e) { shown = false; } }
      blend = null;
      if (s && shown && App.stillIndex === PIC && !frozen && !R.prefs.reducedMotion) {
        try { var v = s.view; blend = { zoom: v.zoom, fx: v.fx, fy: v.fy }; } catch (e) { blend = null; }
      }
      /* a picture nobody could see is cut to; one that was on screen dissolves */
      App.showStill(PIC, { cut: !shown, seconds: 1.6, fit: 'auto', band: BAND, view: viewAt(R.ticker.time), overlays: [light] });

      var n = 1;
      if (wanted != null) { n = wanted; wanted = null; }
      setBeat(n, false);
    },

    leave: function () {
      active = false;
      window.clearTimeout(liveTimer);
      if (liveEl) liveEl.textContent = '';
      window.clearTimeout(tidyTimer);
      tidyTimer = window.setTimeout(tidy, 1600);
    },

    step: function (dir) {
      if (dir > 0 && beat === 1) { setBeat(2, true); return true; }
      if (dir < 0 && beat === 2) { setBeat(1, true); return true; }
      return false;
    },

    tick: function (time) {
      if (!active) return;
      cue(time);
      var s = App.still;
      if (!s || App.stillIndex !== PIC) return;
      var v = viewAt(time);
      if (applied && Math.abs(v.zoom - applied.zoom) < 1e-5 && Math.abs(v.fx - applied.fx) < 1e-3 && Math.abs(v.fy - applied.fy) < 1e-3) return;
      applied = v;
      s.setView(v);
    },

    resize: function () { layout(); }
  });
})();
