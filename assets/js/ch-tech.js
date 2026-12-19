/* Roots of the Future · chapter 6: the technologies
   "What is behind the story?" Eight technologies, each one shown rather than explained: a
   full-screen photograph with one loop of light that demonstrates the idea, a title and a line.
   The sentence of production truth waits behind the disclosure.

   One card is on stage at a time. Next and previous walk through the eight cards before the deck
   moves on, and the rail of small pictures along the bottom jumps to any of them. Nothing
   advances by itself.

   No words live here: the cards are Roots.copy.tech.cards, in that order, matched by key.

   Every loop is light drawn in the pixels of the 832 x 466 pictures, closed-form in time and
   repeating every 7 to 8 seconds: a reveal (the picture's own light let through a soft mask while
   the rest of it falls back) and a little additive light on top. Registration comes from
   Roots.shapes.stills where it has the entry, and from the measurements below where it has not.

   Review: ?card=1..8 opens on that card (first visit only): index.html?t=3&card=2#tech
   With ?t=<seconds> the loop of the card is shown at that second (t=0 is its first frame).
   ?motion=reduce shows every card as one held moment of its light. */
(function () {
  'use strict';
  var R = window.Roots, C = R.copy, App = R.App, T = C.tech || {};

  var IW = 832, IH = 466;              /* every coordinate below is in pixels of the 832 x 466 pictures */
  var BAND = { centre: 0.31, height: 0.4, maxZoom: 1.9 };   /* the picture window on tall phones */
  var THUMB = 2;                       /* width / height of a rail picture (see ch-tech.css) */
  var TAU = Math.PI * 2;
  var pal = R.pal;

  /* ---------- where things are in the pictures (measured; used when Roots.shapes has no entry) ---------- */
  /* picture 4: the seed on the glass */
  var SEED = [[359, 197], [361, 187], [367, 181], [380, 172], [395, 167], [410, 165], [425, 165], [440, 166], [455, 170],
    [470, 177], [485, 187], [498, 198], [510, 211], [520, 222], [530, 234], [538, 244], [545, 252], [543, 258], [535, 262],
    [520, 265], [500, 267], [480, 268], [460, 267], [440, 264], [420, 258], [400, 251], [385, 243], [373, 233], [365, 222],
    [360, 210]];
  var RING_CENTRE = [455, 274];
  /* its innermost and its outermost whole ring of light, as ellipses [x, y, rx, ry]: they are not concentric */
  var RINGS4 = [[459.5, 277, 144.5, 37], [419, 300, 329, 76]];
  /* picture 0: the tree, and the screen on its left */
  var TRUNK0 = [[407.6, 270], [408, 252], [410, 238], [411, 226], [409.5, 212], [407.5, 198], [405.6, 180]];
  var CANOPY0 = [[351, 188], [329, 182], [316, 173], [296, 169], [274, 182], [240, 179], [234, 176], [225, 168], [204, 167],
    [194, 162], [178, 162], [174, 154], [154, 148], [170, 136], [174, 130], [202, 126], [224, 119], [249, 110], [257, 100],
    [240, 99], [233, 92], [218, 94], [218, 90], [205, 86], [216, 78], [230, 78], [252, 75], [265, 78], [257, 82], [280, 86],
    [294, 92], [306, 91], [322, 92], [364, 95], [366, 87], [382, 94], [402, 88], [416, 75], [432, 70], [462, 70], [464, 83],
    [476, 90], [477, 100], [492, 108], [512, 111], [522, 99], [537, 112], [562, 115], [584, 116], [602, 124], [587, 136],
    [598, 143], [598, 136], [616, 144], [620, 135], [642, 140], [653, 146], [660, 157], [678, 160], [682, 169], [668, 175],
    [652, 173], [626, 170], [618, 175], [600, 171], [584, 185], [560, 185], [524, 183], [482, 184], [466, 184], [442, 178],
    [411, 181], [390, 177], [360, 182]];
  var BOLE0 = [[468, 191], [464, 204], [446, 210], [433, 222], [426, 236], [428, 252], [434, 269], [384, 270], [381, 268],
    [394, 240], [395, 230], [388, 223], [378, 215], [358, 207], [353, 192], [356, 175], [377, 181], [385, 190], [398, 196],
    [405, 202], [404, 190], [401, 180], [410, 174], [411, 200], [414, 214], [425, 208], [432, 202], [450, 196], [463, 187],
    [466, 175]];
  /* its five great limbs, in the order they light: the two low wide ones, the two upper ones, then the crown */
  var LIMBS0 = [
    [[400, 216], [386, 206], [370, 196], [355, 172], [330, 150], [300, 137], [262, 128], [222, 138], [185, 150], [160, 150]],
    [[420, 214], [440, 202], [462, 188], [490, 180], [525, 174], [560, 166], [600, 160], [640, 160], [678, 166]],
    [[400, 210], [386, 186], [372, 158], [357, 132], [332, 108], [300, 95], [262, 84], [232, 84]],
    [[414, 208], [430, 188], [442, 160], [452, 132], [472, 110], [500, 103], [528, 104]],
    [[406, 208], [404, 182], [404, 152], [408, 122], [420, 98], [440, 80], [462, 74]]
  ];
  var WING0 = [[80, 208], [100, 199], [130, 195], [160, 196], [190, 203], [210, 209], [230, 215], [255, 219], [280, 221],
    [305, 223], [330, 224], [355, 226], [375, 233], [386, 240], [387, 247], [378, 257], [343, 263], [318, 266], [190, 268],
    [170, 266], [150, 261], [130, 252], [105, 245], [80, 243]];
  /* the lit edges of its dune-shaped frame, left to right */
  var FRAME0_TOP = [[62, 204], [80, 196], [105, 190], [135, 186], [155, 187], [180, 192], [205, 200], [225, 206], [243, 208],
    [260, 207], [280, 211], [300, 217], [330, 222], [355, 225], [376, 232], [386, 240]];
  var FRAME0_LOW = [[62, 250], [80, 251], [105, 256], [130, 264], [155, 269], [190, 271]];
  /* picture 1: the seed on the table, the roots of light and the tree beyond */
  var SEED1 = [430, 349];
  var TABLE1 = [
    [[446, 353], [460, 340], [470, 335], [490, 330], [505, 323], [520, 315], [537, 308], [555, 307]],
    [[450, 354], [480, 350], [505, 350], [530, 351], [555, 345], [570, 340], [605, 344], [630, 342], [655, 344], [685, 342]],
    [[448, 357], [470, 362], [490, 367], [520, 369], [542, 372], [565, 382], [592, 389], [617, 397], [642, 406]],
    [[436, 362], [438, 368], [440, 380], [450, 390], [460, 400]],
    [[410, 355], [402, 355], [380, 357], [355, 362]],
    [[452, 348], [455, 340], [453, 330], [452, 322]]
  ];
  var AISLE1 = [[519, 294], [513, 285], [522, 279], [537, 277], [547, 270], [552, 266], [540, 262], [530, 258], [517, 254],
    [507, 250], [501, 247], [508, 241], [504, 236], [497, 232], [495, 222], [494, 213]];
  var BASE1 = [470, 185];
  var TRUNK1 = [[470, 185], [463, 165], [457, 145], [458, 125], [466, 108], [478, 92]];
  var CANOPY1 = [[209, 76], [228, 67], [258, 62], [243, 54], [254, 41], [290, 43], [310, 44], [312, 33], [336, 26], [364, 34],
    [387, 34], [406, 19], [436, 12], [476, 14], [498, 9], [528, 14], [550, 27], [570, 27], [592, 30], [615, 38], [626, 52],
    [652, 51], [676, 57], [696, 70], [684, 76], [666, 90], [630, 86], [594, 78], [605, 92], [600, 99], [570, 102], [544, 99],
    [510, 106], [438, 109], [390, 104], [368, 100], [346, 99], [314, 98], [270, 92], [244, 87]];
  /* picture 7: the moon, and the line of the oryx's back from rump to brow */
  var MOON7 = [707.6, 47.9, 20.6];
  var BACK7 = [[335, 268], [348, 255], [370, 245], [400, 242], [450, 243], [480, 235], [505, 228], [525, 222], [531, 205],
    [538, 188], [560, 185]];
  /* picture 2: the oryx of drone lights (every fourth light, in drawing order) and the crown under it */
  var DOTS2 = [[525, 67], [520, 71], [520, 87], [510, 92], [500, 97], [490, 99], [482, 102], [472, 104], [464, 105], [456, 110],
    [447, 112], [438, 116], [426, 120], [412, 122], [399, 122], [383, 122], [371, 124], [361, 130], [350, 134], [346, 141],
    [337, 138], [318, 144], [304, 143], [294, 150], [281, 159], [284, 150], [292, 144], [279, 148], [271, 157], [271, 163],
    [281, 163], [291, 156], [300, 153], [303, 150], [314, 147], [341, 142], [337, 152], [332, 157], [333, 162], [346, 177],
    [369, 167], [387, 154], [424, 166], [450, 160], [466, 154], [475, 151], [478, 134], [482, 112], [499, 121], [513, 129],
    [523, 110], [533, 100], [538, 90], [548, 75], [533, 76], [530, 79], [535, 66], [524, 60], [513, 54], [500, 50], [486, 46],
    [472, 42], [458, 39], [443, 36], [427, 32], [410, 30], [410, 12], [426, 15], [440, 18], [454, 22], [468, 27], [482, 32],
    [495, 37], [508, 43], [521, 51], [530, 58], [542, 65], [546, 69], [552, 78], [556, 85], [557, 86], [562, 98], [570, 96],
    [579, 106], [568, 112], [563, 108], [550, 105], [536, 105], [527, 112], [518, 126], [512, 133], [513, 140], [522, 146],
    [506, 146], [506, 136], [496, 143], [483, 159], [498, 161], [510, 158], [526, 154], [532, 160], [524, 170], [525, 174],
    [534, 164], [544, 153], [538, 145], [551, 146], [547, 155], [554, 156], [560, 170], [558, 182], [555, 180], [551, 189],
    [539, 195], [546, 182], [515, 177], [511, 184], [497, 188], [501, 184], [486, 164], [472, 162], [460, 162], [449, 168],
    [438, 170], [420, 168], [410, 166], [401, 164], [390, 160], [384, 165], [371, 171], [360, 175], [351, 181], [338, 181],
    [330, 188], [320, 188], [309, 197], [293, 208], [282, 213], [275, 219], [268, 229], [254, 236], [259, 227], [272, 222],
    [245, 222], [234, 225], [234, 220], [246, 216], [258, 214], [266, 208], [275, 201], [293, 192], [295, 196], [303, 185],
    [316, 179], [329, 171], [318, 171], [304, 177], [288, 182], [277, 193], [255, 161], [252, 158]];
  var CANOPY2 = [[264, 290], [276, 284], [294, 278], [318, 270], [328, 260], [310, 258], [324, 250], [346, 248], [352, 256],
    [390, 254], [414, 248], [432, 245], [449, 252], [458, 262], [480, 262], [506, 266], [516, 284], [526, 282], [552, 282],
    [550, 294], [571, 296], [566, 303], [542, 301], [521, 304], [504, 310], [480, 309], [454, 312], [448, 308], [434, 315],
    [420, 310], [406, 308], [393, 316], [366, 310], [348, 307], [326, 308], [294, 300], [275, 292]];
  /* picture 3: the four gold willows, the crown under them, and the ground the guests sit on */
  var WILLOWS3 = [{ origin: [246, 62], radius: 78 }, { origin: [399, 38], radius: 78 }, { origin: [568, 40], radius: 80 },
    { origin: [718, 62], radius: 82 }];
  var CANOPY3 = [[272, 158], [278, 145], [302, 140], [330, 124], [306, 119], [326, 99], [358, 106], [404, 110], [408, 100],
    [442, 96], [460, 88], [482, 79], [504, 91], [493, 100], [512, 108], [546, 114], [570, 113], [594, 124], [609, 128],
    [620, 142], [636, 148], [673, 158], [692, 162], [664, 173], [630, 174], [590, 178], [568, 185], [520, 181], [498, 190],
    [488, 184], [474, 182], [463, 188], [438, 174], [426, 190], [400, 182], [378, 175], [356, 177], [334, 172], [308, 170],
    [292, 166]];
  /* a circle on that ground around the seating nearest the camera, as the camera sees it: centre, and its two half-axes */
  var GROUND3 = { c: [205, 345], a: [180, 14], b: [70, -88] };

  /* ---------- the eight cards ----------
     img    which picture            loop   seconds of one loop of light
     calm   the second of the loop held when motion is reduced
     side   camera on wide screens, band on tall phones: picture point s sits at share `at` of the
            frame (0,0 top left) at that zoom; the type is low on the reading side, so subjects sit left and high
     thumb  the rail crop: centre x, y and the width of picture it shows
     sound  one soft gesture for the hand that chose the card: name, seconds into the loop, options */
  var SETUP = {
    seed: {
      img: 4, loop: 7, calm: 1.9, make: seedLight,
      side: { zoom: 1.42, s: [452, 224], at: [0.4, 0.45] }, band: { zoom: 1.1, s: [452, 232], at: [0.5, 0.5] },
      thumb: [452, 226, 300], sound: ['ring', 0.25, { gain: 0.6 }]
    },
    tree: {
      img: 0, loop: 8, calm: 6.2, make: treeLight,
      side: { zoom: 1.28, s: [418, 150], at: [0.44, 0.33] }, band: { zoom: 1.12, s: [418, 176], at: [0.5, 0.5] },
      thumb: [418, 165, 560], sound: ['ignite', 0.5, { gain: 0.7, dur: 4.6 }]
    },
    roots: {
      img: 1, loop: 8, calm: 6.7, make: rootsLight,
      side: { zoom: 1, s: [416, 240], at: [0.5, 0.5] }, band: { zoom: 1, s: [478, 233], at: [0.5, 0.5] },
      thumb: [500, 300, 330], sound: ['pulse', 0.4, { gain: 0.75, dur: 5.6 }]
    },
    wings: {
      img: 0, loop: 7, calm: 2.9, make: wingsLight,
      side: { zoom: 1.55, s: [226, 230], at: [0.37, 0.43] }, band: { zoom: 1.45, s: [226, 232], at: [0.5, 0.5] },
      thumb: [230, 228, 330], sound: ['bloom', 0.6, { gain: 0.7 }]
    },
    wildlife: {
      img: 7, loop: 8, calm: 4.7, make: wildlifeLight,
      side: { zoom: 1.3, s: [551, 214], at: [0.55, 0.6] }, band: { zoom: 1, s: [500, 233], at: [0.5, 0.5] },
      thumb: [500, 170, 330], sound: ['rise', 2.1, { gain: 0.5, dur: 3.4 }]
    },
    sound: {
      img: 3, loop: 7.5, calm: 1.2, make: soundLight,
      side: { zoom: 1.3, s: [280, 345], at: [0.46, 0.6] }, band: { zoom: 1.25, s: [300, 330], at: [0.5, 0.5] },
      thumb: [330, 361, 420], sound: ['whoosh', 0.2, { gain: 0.8, dir: -1 }]
    },
    drones: {
      img: 2, loop: 8, calm: 6.8, make: dronesLight,
      side: { zoom: 1.18, s: [404, 124], at: [0.38, 0.31] }, band: { zoom: 1, s: [404, 233], at: [0.5, 0.5] },
      thumb: [404, 125, 400], sound: ['drone', 2.7, { gain: 0.9 }]
    },
    finale: {
      img: 3, loop: 8, calm: 6.4, make: finaleLight,
      side: { zoom: 1.06, s: [480, 110], at: [0.48, 0.27] }, band: { zoom: 1, s: [440, 233], at: [0.5, 0.5] },
      thumb: [480, 130, 520], sound: ['willow', 0.4, { gain: 0.8 }]
    },
    plain: {
      img: 0, loop: 8, calm: 0, make: null,
      side: { zoom: 1.04, s: [416, 233], at: [0.4, 0.5] }, band: { zoom: 1, s: [416, 233], at: [0.5, 0.5] },
      thumb: [416, 233, 700], sound: null
    }
  };

  var el, copyEl, typeEl, countEl, titleEl, lineEl, moreEl, moreText, picker, rail, liveEl;
  var cards = [], index = 0, active = false, band = false, boost = 1, vw = 1, vh = 1, winY0 = 0, winY1 = 1;
  var leftAt = null, startAt = 0, drawn = -1, swapTimer = 0, tidyTimer = 0, liveTimer = 0, soundTimer = 0;
  var wanted = R.params.has('card') ? parseInt(R.params.get('card'), 10) - 1 : null;

  /* ---------- small geometry ---------- */
  function shapesOf(n) { try { return (R.shapes && R.shapes.stills && R.shapes.stills[n]) || {}; } catch (e) { return {}; } }
  function point(a, n) { return Array.isArray(a) && a.length >= (n || 2) && isFinite(a[0]) && isFinite(a[1]) ? a : null; }
  function points(a, min) { return Array.isArray(a) && a.length >= (min || 2) && point(a[0]) && point(a[a.length - 1]) ? a : null; }
  function polylines(a, min) {
    if (!Array.isArray(a)) return null;
    var out = a.filter(function (p) { return points(p, min || 2); });
    return out.length ? out : null;
  }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function wave(v) { return 0.5 + 0.5 * Math.sin(v); }
  function frac(v) { return v - Math.floor(v); }
  function seg(t, a, b) { return R.clamp01((t - a) / (b - a)); }
  function white(a) { return 'rgba(255,255,255,' + Math.round(R.clamp01(a) * 1000) / 1000 + ')'; }
  function boundsOf(p) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    p.forEach(function (q) { b.x0 = Math.min(b.x0, q[0]); b.y0 = Math.min(b.y0, q[1]); b.x1 = Math.max(b.x1, q[0]); b.y1 = Math.max(b.y1, q[1]); });
    return b;
  }
  /* a closed shape with its points always running the same way round, so two shapes filled together make their union */
  function wound(p) {
    var a = 0, i, q, n;
    for (i = 0; i < p.length; i++) { q = p[i]; n = p[(i + 1) % p.length]; a += q[0] * n[1] - n[0] * q[1]; }
    return a >= 0 ? p : p.slice().reverse();
  }
  function inside(poly, x, y) {
    var c = false, i, j, a, b;
    for (i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      a = poly[i]; b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  /* the highest point of a closed shape above x */
  function topOf(poly, x) {
    var best = Infinity, i, a, b, y;
    for (i = 0; i < poly.length; i++) {
      a = poly[i]; b = poly[(i + 1) % poly.length];
      if (a[0] === b[0] || Math.min(a[0], b[0]) > x || Math.max(a[0], b[0]) < x) continue;
      y = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
      if (y < best) best = y;
    }
    return best;
  }
  /* the upper edge of a closed shape, from its leftmost point to its rightmost */
  function upperEdge(poly) {
    var n = poly.length, l = 0, r = 0, a = [], b = [], i;
    for (i = 1; i < n; i++) { if (poly[i][0] < poly[l][0]) l = i; if (poly[i][0] > poly[r][0]) r = i; }
    for (i = l; ; i = (i + 1) % n) { a.push(poly[i]); if (i === r) break; }
    for (i = l; ; i = (i - 1 + n) % n) { b.push(poly[i]); if (i === r) break; }
    function meanY(p) { var s = 0; p.forEach(function (q) { s += q[1]; }); return s / p.length; }
    return meanY(a) < meanY(b) ? a : b;
  }
  /* y of a left-to-right line at x */
  function yAt(p, x) {
    var i = 1;
    if (x <= p[0][0]) return p[0][1];
    while (i < p.length - 1 && p[i][0] < x) i++;
    if (x >= p[i][0]) return p[i][1];
    return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (x - p[i - 1][0]) / ((p[i][0] - p[i - 1][0]) || 1);
  }
  /* a line turned so that it starts at its end nearer to `from` */
  function outward(p, from) { return dist(p[0], from) <= dist(p[p.length - 1], from) ? p : p.slice().reverse(); }
  /* a traced line sometimes runs out along a side branch and back: join the two near points and drop the detour */
  function despike(p) {
    var out = p.slice(), i, j, k, run, d, cut = true;
    while (cut) {
      cut = false;
      for (i = 0; i < out.length - 2 && !cut; i++) {
        run = dist(out[i], out[i + 1]);
        for (j = i + 2; j < out.length; j++) {
          run += dist(out[j - 1], out[j]);
          d = dist(out[i], out[j]);
          if (d < 14 && run > 3 * d + 20) { k = j; cut = true; }
        }
        if (cut) out.splice(i + 1, k - i - 1);
      }
    }
    return out;
  }

  /* a polyline with running lengths, so a point can be found by its share of the way along */
  function pathOf(p) {
    var len = [0], i;
    for (i = 1; i < p.length; i++) len.push(len[i - 1] + dist(p[i], p[i - 1]));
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

  /* drawing: an image pixel (x, y) is at (ox + x k, oy + y k) on the canvas being drawn */
  function trace(g, pts, ox, oy, k, close) {
    g.moveTo(ox + pts[0][0] * k, oy + pts[0][1] * k);
    for (var i = 1; i < pts.length; i++) g.lineTo(ox + pts[i][0] * k, oy + pts[i][1] * k);
    if (close) g.closePath();
  }
  /* the part of a path between two shares of its length, added to the current path of g */
  function tracePart(g, P, s0, s1, ox, oy, k) {
    var d0 = R.clamp01(s0) * P.total, d1 = R.clamp01(s1) * P.total, p = P.p, len = P.len, open = false, i, a, b, f;
    if (d1 - d0 < 0.01) return;
    for (i = 1; i < p.length; i++) {
      if (len[i] <= d0 && i < p.length - 1) continue;
      a = p[i - 1]; b = p[i];
      if (!open) {
        f = R.clamp01((d0 - len[i - 1]) / ((len[i] - len[i - 1]) || 1));
        g.moveTo(ox + (a[0] + (b[0] - a[0]) * f) * k, oy + (a[1] + (b[1] - a[1]) * f) * k);
        open = true;
      }
      if (len[i] >= d1) {
        f = R.clamp01((d1 - len[i - 1]) / ((len[i] - len[i - 1]) || 1));
        g.lineTo(ox + (a[0] + (b[0] - a[0]) * f) * k, oy + (a[1] + (b[1] - a[1]) * f) * k);
        return;
      }
      g.lineTo(ox + b[0] * k, oy + b[1] * k);
    }
  }
  /* one soft light: sprite centred on image point (x, y), half-size rx by ry in image pixels */
  function spot(g, spr, ox, oy, k, x, y, rx, ry, a) {
    if (!(a > 0.003)) return;
    g.globalAlpha = a > 1 ? 1 : a;
    g.drawImage(spr, ox + (x - rx) * k, oy + (y - ry) * k, rx * 2 * k, ry * 2 * k);
  }
  /* on the reveal mask (m = mask pixels per image pixel): a soft pool of light, brightest at its centre */
  function pool(g, m, x, y, rx, ry, a) {
    if (!(a > 0.004)) return;
    var r = rx * m, grad;
    g.save();
    g.translate(x * m, y * m); g.scale(1, ry / rx);
    grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
    grad.addColorStop(0, white(a)); grad.addColorStop(0.55, white(a * 0.8)); grad.addColorStop(1, white(0));
    g.fillStyle = grad;
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.restore();
  }
  /* a point of travelling light with a short tail, at share s of a path */
  function comet(g, ox, oy, k, P, s, tail, a, size, sprites, tmp) {
    var n = 9, ds = tail / P.total, i, q, w;
    if (!(a > 0.01)) return;
    for (i = n; i >= 1; i--) {
      q = s - ds * i / n;
      if (q < 0) continue;
      along(P, q, tmp); w = 1 - i / (n + 1);
      spot(g, sprites[0], ox, oy, k, tmp[0], tmp[1], (5 + 13 * w) * size, (5 + 13 * w) * size, a * 0.34 * w * w);
    }
    along(P, s, tmp);
    spot(g, sprites[0], ox, oy, k, tmp[0], tmp[1], 30 * size, 30 * size, a * 0.5);
    spot(g, sprites[1], ox, oy, k, tmp[0], tmp[1], 13 * size, 13 * size, a * 0.9);
    spot(g, sprites[2], ox, oy, k, tmp[0], tmp[1], 4.2 * size, 4.2 * size, a);
  }

  /* ---------- the eight loops ----------
     Each maker runs once and returns { dim, mask(g, m, t), draw(g, ox, oy, k, t, on) }:
       mask  white on the small reveal mask where the picture is lit at second t of the loop
             (m = mask pixels per image pixel); the rest of the picture stays at brightness dim
       draw  additive light on top; image pixel (x, y) is canvas pixel (ox + x k, oy + y k)
     Both are closed-form in t: nothing is stored between frames. */

  /* seed: rings of light leave the seed across the glass, then a glint turns on the bronze */
  function seedLight() {
    var d = shapesOf(4), outline = points(d.seedOutline, 8) || SEED, c = point(d.ringCentre) || RING_CENTRE;
    var b = boundsOf(outline), mid = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
    var rim = pathOf(upperEdge(outline)), tip = rim.p[rim.p.length - 1], blunt = rim.p[0];
    var axis = Math.atan2(tip[1] - blunt[1], tip[0] - blunt[0]);
    var amber = R.glow(pal.amber, 128), hi = R.glow(pal.goldHi, 128), core = R.glow(pal.ink, 48), tmp = [0, 0];
    var AT = [0.25, 1.35, 2.45], LIFE = 3.3, G0 = 4.4, G1 = 6.2;
    /* the rings in the picture are not concentric: as they widen their centre slides toward the camera and they
       flatten. A ring of half-width a lies on the ellipse that runs from the innermost ring of the picture to the outermost */
    var ell = Array.isArray(d.ringEllipses) ? d.ringEllipses : [], e0 = ell[0], e1 = ell[ell.length - 1], ring = [0, 0, 0];
    function four(q) { return Array.isArray(q) && q.length >= 4 && isFinite(q[0]) && isFinite(q[1]) && q[2] > 0 && q[3] > 0; }
    if (!(four(e0) && four(e1) && e1[2] > e0[2] + 20)) { e0 = RINGS4[0]; e1 = RINGS4[1]; }
    function ringOf(a) {                                                  /* -> [centre x, centre y, half-height] */
      var f = (a - e0[2]) / (e1[2] - e0[2]);
      ring[0] = e0[0] + (e1[0] - e0[0]) * f; ring[1] = e0[1] + (e1[1] - e0[1]) * f;
      ring[2] = Math.max(0.12 * a, e0[3] + (e1[3] - e0[3]) * f);
      return ring;
    }
    /* one ripple on the glass: that ellipse, with an edge that wanders a little, like the rings in the picture */
    function ripple(g, ox, oy, k, a0, j, age) {
      var n = 72, q = ringOf(a0), sq = q[2] / a0, i, th, r;
      g.beginPath();
      for (i = 0; i < n; i++) {
        th = TAU * i / n;
        r = a0 * (1 + 0.03 * Math.sin(3 * th + 1.7 * j + 0.5 * age) + 0.018 * Math.sin(5 * th - 2.3 * j - 0.8 * age));
        if (i) g.lineTo(ox + (q[0] + r * Math.cos(th)) * k, oy + (q[1] + sq * r * Math.sin(th)) * k);
        else g.moveTo(ox + (q[0] + r) * k, oy + q[1] * k);
      }
      g.closePath();
    }
    return {
      dim: 0.46,
      mask: function (g, m, t) {
        var j, age, u, a0, A;
        pool(g, m, mid[0], mid[1] + 14, 172, 104, 0.92);                 /* the seed itself never goes dark */
        for (j = 0; j < AT.length; j++) {
          age = t - AT[j];
          if (age <= 0 || age >= LIFE) continue;
          u = age / LIFE; a0 = 60 + 480 * Math.pow(u, 0.8); A = R.smooth(u / 0.1) * Math.pow(1 - u, 0.9);
          ringOf(a0);
          g.beginPath(); g.ellipse(ring[0] * m, ring[1] * m, a0 * m, ring[2] * m, 0, 0, TAU);
          g.lineWidth = (48 + 70 * u) * m; g.strokeStyle = white(0.5 * A); g.stroke();
          g.lineWidth = (20 + 30 * u) * m; g.strokeStyle = white(0.9 * A); g.stroke();
        }
      },
      draw: function (g, ox, oy, k, t, on) {
        var W = g.canvas.width, H = g.canvas.height, pulse = 0, j, age, u, a0, A, e, env, s, grad, w;
        for (j = 0; j < AT.length; j++) {
          age = t - AT[j];
          if (age > 0 && age < LIFE) pulse += Math.exp(-age / 0.8) * (1 - Math.exp(-age / 0.1));
        }
        spot(g, amber, ox, oy, k, c[0], c[1] - 4, 160, 50, on * 0.2 * pulse);       /* the glass warms as each ring leaves */
        g.save();
        g.beginPath(); g.rect(0, 0, W, H); trace(g, outline, ox, oy, k, true); g.clip('evenodd');   /* rings pass behind the seed */
        for (j = 0; j < AT.length; j++) {
          age = t - AT[j];
          if (age <= 0 || age >= LIFE) continue;
          u = age / LIFE; a0 = 60 + 480 * Math.pow(u, 0.8); A = on * R.smooth(u / 0.1) * Math.pow(1 - u, 1.2);
          if (A < 0.006 || (u > 0.5 && A < 0.1)) continue;                /* far out it is too faint to see, and wide: not worth its paint */
          ripple(g, ox, oy, k, a0, j, age);
          g.globalAlpha = 1;
          g.lineWidth = (5 + 12 * u) * k; g.strokeStyle = R.rgba(pal.gold, 0.14 * A); g.stroke();
          /* the bright edge of the ripple: strongest on the side nearest the camera, almost nothing at the back */
          grad = g.createLinearGradient(ox + (ring[0] + 0.5 * a0) * k, oy + (ring[1] - ring[2]) * k,
            ox + (ring[0] - 0.5 * a0) * k, oy + (ring[1] + ring[2]) * k);
          grad.addColorStop(0, R.rgba(pal.goldHi, 0.07 * A * (1 - u)));
          grad.addColorStop(0.5, R.rgba(pal.goldHi, 0.26 * A * (1 - u)));
          grad.addColorStop(1, R.rgba(pal.goldHi, 0.6 * A * (1 - u)));
          g.lineWidth = (1.2 + 1.4 * u) * k; g.strokeStyle = grad; g.stroke();
        }
        g.restore();
        e = seg(t, G0, G1);
        if (e <= 0 || e >= 1) return;
        s = R.ease.inOut(e); env = on * Math.pow(Math.sin(Math.PI * e), 0.8);
        along(rim, 0.08 + 0.9 * s, tmp);
        tmp[0] += (mid[0] - tmp[0]) * 0.1; tmp[1] += (mid[1] - tmp[1]) * 0.1;        /* just inside the edge */
        g.save();
        g.beginPath(); trace(g, outline, ox, oy, k, true); g.clip();                 /* a sheen that slides over the metal */
        g.translate(ox + tmp[0] * k, oy + tmp[1] * k); g.rotate(axis + Math.PI / 2 - 0.42);
        w = 24 * k;
        grad = g.createLinearGradient(0, -w, 0, w);
        grad.addColorStop(0, R.rgba(pal.goldHi, 0)); grad.addColorStop(0.5, R.rgba([255, 243, 214], 0.4 * env)); grad.addColorStop(1, R.rgba(pal.goldHi, 0));
        g.globalAlpha = 1; g.fillStyle = grad; g.fillRect(-150 * k, -w, 300 * k, 2 * w);
        g.restore();
        spot(g, hi, ox, oy, k, tmp[0], tmp[1], 30, 30, env * 0.5);
        spot(g, core, ox, oy, k, tmp[0], tmp[1], 7, 7, env * 0.95);
        g.globalAlpha = 1; g.lineWidth = 0.9 * k;                                    /* the glint itself: a small four-point flare */
        grad = g.createLinearGradient(ox + (tmp[0] - 26) * k, 0, ox + (tmp[0] + 26) * k, 0);
        grad.addColorStop(0, R.rgba(pal.ink, 0)); grad.addColorStop(0.5, R.rgba(pal.ink, 0.7 * env * env)); grad.addColorStop(1, R.rgba(pal.ink, 0));
        g.strokeStyle = grad;
        g.beginPath(); g.moveTo(ox + (tmp[0] - 26) * k, oy + tmp[1] * k); g.lineTo(ox + (tmp[0] + 26) * k, oy + tmp[1] * k); g.stroke();
        grad = g.createLinearGradient(0, oy + (tmp[1] - 15) * k, 0, oy + (tmp[1] + 15) * k);
        grad.addColorStop(0, R.rgba(pal.ink, 0)); grad.addColorStop(0.5, R.rgba(pal.ink, 0.5 * env * env)); grad.addColorStop(1, R.rgba(pal.ink, 0));
        g.strokeStyle = grad;
        g.beginPath(); g.moveTo(ox + tmp[0] * k, oy + (tmp[1] - 15) * k); g.lineTo(ox + tmp[0] * k, oy + (tmp[1] + 15) * k); g.stroke();
      }
    };
  }

  /* tree: light climbs the trunk, then limb by limb into the crown; the leaves catch as it passes, and it holds */
  function treeLight() {
    var d = shapesOf(0), canopy = wound(points(d.canopy, 8) || CANOPY0), bole = wound(points(d.trunkOutline, 6) || BOLE0);
    var base = point(d.treeBase) || TRUNK0[0], trunk = pathOf(outward(points(d.trunk, 3) || TRUNK0, base));
    var limbs = LIMBS0.map(pathOf), b = boundsOf(canopy), rnd = R.rng(206), leaves = [], tries = 0, x, y, j, n, best;
    var warm = R.glow(pal.amber, 128), gold = R.glow(pal.goldHi, 64), core = R.glow(pal.ink, 32), tmp = [0, 0];
    var START = 1.5, GAP = 0.6, RUN = 1.5, FULL0 = 4.6, FULL1 = 5.6, OUT0 = 6.8, OUT1 = 7.7;
    function front(e) { return 1 - Math.pow(1 - e, 1.6); }                /* how far along a limb the light is */
    function when(s) { return 1 - Math.pow(1 - s, 0.625); }               /* and when it gets that far */
    while (leaves.length < 130 && tries++ < 5000) {
      x = R.lerp(b.x0, b.x1, rnd()); y = R.lerp(b.y0, b.y1, rnd());
      if (!inside(canopy, x, y) || !inside(canopy, x - 7, y) || !inside(canopy, x + 7, y) || !inside(canopy, x, y - 6) || !inside(canopy, x, y + 6)) continue;
      best = null;
      for (j = 0; j < limbs.length; j++) { n = nearest(limbs[j], x, y); if (!best || n.dist < best.dist) { best = n; best.limb = j; } }
      leaves.push({ x: x, y: y, at: Math.min(FULL1, START + GAP * best.limb + RUN * when(best.s) + best.dist * 0.007 + rnd() * 0.2),
        ph: rnd() * TAU, sp: 1.2 + rnd() * 2.2, sz: 0.75 + rnd() * 0.6 });
    }
    return {
      dim: 0.36,
      mask: function (g, m, t) {
        var out = 1 - R.smooth(seg(t, OUT0, OUT1)), u, f;
        if (out <= 0) return;
        g.globalAlpha = out; g.strokeStyle = '#fff'; g.fillStyle = '#fff';
        u = R.smooth(seg(t, 0.5, 1.7));
        if (u > 0) { g.lineWidth = 54 * m; g.beginPath(); tracePart(g, trunk, 0, u, 0, 0, m); g.stroke(); }
        for (j = 0; j < limbs.length; j++) {
          u = front(seg(t, START + GAP * j, START + GAP * j + RUN));
          if (u <= 0) continue;
          g.lineWidth = 66 * m; g.beginPath(); tracePart(g, limbs[j], 0, u, 0, 0, m); g.stroke();
        }
        f = R.smooth(seg(t, FULL0, FULL1));
        if (f > 0) { g.globalAlpha = out * f; g.beginPath(); trace(g, canopy, 0, 0, m, true); g.fill(); }
        g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in';     /* only the tree itself takes the light */
        g.beginPath(); trace(g, canopy, 0, 0, m, true); trace(g, bole, 0, 0, m, true); g.fill();
      },
      draw: function (g, ox, oy, k, t, on) {
        var out = on * (1 - R.smooth(seg(t, OUT0, OUT1))), e, a, i, q, age, s, flash;
        if (out <= 0) return;
        e = seg(t, 0.5, 1.7);
        if (e > 0 && e < 1) {
          along(trunk, R.smooth(e), tmp); a = out * Math.sin(Math.PI * e);
          spot(g, warm, ox, oy, k, tmp[0], tmp[1], 40, 40, a * 0.5);
          spot(g, core, ox, oy, k, tmp[0], tmp[1], 8, 8, a * 0.8);
        }
        for (j = 0; j < limbs.length; j++) {
          e = seg(t, START + GAP * j, START + GAP * j + RUN);
          if (e <= 0 || e >= 1) continue;
          along(limbs[j], front(e), tmp); a = out * Math.sin(Math.PI * Math.pow(e, 0.7));
          spot(g, warm, ox, oy, k, tmp[0], tmp[1], 34, 34, a * 0.4);
          spot(g, core, ox, oy, k, tmp[0], tmp[1], 5, 5, a * 0.7);
        }
        for (i = 0; i < leaves.length; i++) {
          q = leaves[i]; age = t - q.at;
          if (age <= 0) continue;
          flash = Math.exp(-age / 0.4);
          a = out * (0.95 * flash + 0.2 + 0.14 * Math.sin(t * q.sp + q.ph));
          s = (3.2 + 4.6 * flash) * q.sz;
          spot(g, gold, ox, oy, k, q.x, q.y, s, s, a * 0.8);
          spot(g, core, ox, oy, k, q.x, q.y, 1.2 * q.sz, 1.2 * q.sz, a);
        }
      }
    };
  }

  /* roots: a pulse runs from the seed along the table roots, down the aisle, up the steps and into the tree */
  function rootsLight() {
    var d = shapesOf(1), seed = point(d.seed) || SEED1, base = point(d.treeBase) || BASE1;
    var table = (polylines(d.tableRoots, 3) || TABLE1).map(function (p) { return pathOf(outward(p, seed)); });
    var twigs = (polylines(d.tableBranches, 3) || []).map(function (p) { return pathOf(outward(p, seed)); });
    var lanes = polylines(d.aisleRoots, 3) || [AISLE1], canopy = points(d.canopy, 8) || CANOPY1, cb = boundsOf(canopy);
    var trunk = pathOf(outward(points(d.trunk, 3) || TRUNK1, base));
    var sprites = [R.glow(pal.ember, 128), R.glow(pal.goldHi, 64), R.glow(pal.ink, 32)], amber = R.glow(pal.amber, 128), tmp = [0, 0];
    var main = 0, longest = 0, aisle, side = [], steps, i, n, best, r;
    var T0 = 0.4, T1 = 2.0, A0 = 1.9, A1 = 4.5, S1 = 5.0, K0 = 4.9, K1 = 5.9, C0 = 5.6, C1 = 6.5, OUT0 = 7.1, OUT1 = 7.9;
    function reach(e) { return R.ease.out(e); }                           /* how far out along the table roots */
    function reachWhen(s) { return 1 - Math.pow(1 - R.clamp01(s), 1 / 3); }
    for (i = 1; i < table.length; i++) if (table[i].p[table[i].p.length - 1][1] < table[main].p[table[main].p.length - 1][1]) main = i;
    for (i = 1; i < lanes.length; i++) if (pathOf(lanes[i]).total > pathOf(lanes[longest]).total) longest = i;
    aisle = pathOf(despike(outward(lanes[longest], seed)));
    lanes.forEach(function (p, li) {                                      /* side lines join the main one: light arrives with it */
      if (li === longest) return;
      var P = pathOf(outward(p, seed)), end = P.p[P.p.length - 1], at = nearest(aisle, end[0], end[1]);
      if (at.dist < 30) side.push({ P: P, s: at.s });
    });
    steps = pathOf([aisle.p[aisle.p.length - 1], [(aisle.p[aisle.p.length - 1][0] + base[0]) / 2 + 3, (aisle.p[aisle.p.length - 1][1] + base[1]) / 2], base]);
    twigs = twigs.map(function (P) {                                      /* a twig lights when the light on its root passes */
      best = null;
      for (r = 0; r < table.length; r++) { n = nearest(table[r], P.p[0][0], P.p[0][1]); if (!best || n.dist < best.dist) best = n; }
      return { P: P, at: T0 + (T1 - T0) * reachWhen(best.s) };
    });
    function aisleAt(t) { return R.ease.inOut(seg(t, A0, A1)); }
    return {
      dim: 0.5,
      mask: function (g, m, t) {
        var out = 1 - R.smooth(seg(t, OUT0, OUT1)), u, f, e;
        pool(g, m, seed[0] + 10, seed[1] + 6, 64, 34, 0.92);              /* the seed and its ring wait, lit */
        if (out <= 0) return;
        g.globalAlpha = out; g.strokeStyle = '#fff'; g.fillStyle = '#fff';
        u = reach(seg(t, T0, T1));
        if (u > 0) {
          g.lineWidth = 26 * m; g.beginPath();
          for (i = 0; i < table.length; i++) tracePart(g, table[i], 0, u, 0, 0, m);
          for (i = 0; i < twigs.length; i++) tracePart(g, twigs[i].P, 0, seg(t, twigs[i].at, twigs[i].at + 0.7), 0, 0, m);
          g.stroke();
        }
        u = aisleAt(t);
        if (u > 0) {
          g.lineWidth = 30 * m; g.beginPath(); tracePart(g, aisle, 0, u, 0, 0, m);
          for (i = 0; i < side.length; i++) tracePart(g, side[i].P, 0, R.clamp01(u / side[i].s), 0, 0, m);
          g.stroke();
        }
        u = seg(t, A1, S1);
        if (u > 0) { g.lineWidth = 36 * m; g.beginPath(); tracePart(g, steps, 0, u, 0, 0, m); g.stroke(); }
        u = R.smooth(seg(t, K0, K1));
        if (u > 0) { g.lineWidth = 58 * m; g.beginPath(); tracePart(g, trunk, 0, u, 0, 0, m); g.stroke(); }
        f = R.smooth(seg(t, C0, C1));
        if (f > 0) {
          g.globalAlpha = out * f; g.beginPath(); trace(g, canopy, 0, 0, m, true); g.fill();
          g.globalAlpha = 1;
          pool(g, m, (cb.x0 + cb.x1) / 2, cb.y1 + 30, (cb.x1 - cb.x0) * 0.62, 110, 0.7 * out * f);   /* and the stage under it */
        }
        g.globalAlpha = 1;
        e = seg(t, A0, A1);                                               /* the floor brightens around the travelling light */
        if (e > 0 && e < 1) { along(aisle, aisleAt(t), tmp); pool(g, m, tmp[0], tmp[1], 70, 44, 0.85 * out); }
      },
      draw: function (g, ox, oy, k, t, on) {
        var out = on * (1 - R.smooth(seg(t, OUT0, OUT1))), e, u, a, f;
        if (out <= 0) return;
        e = seg(t, T0, T1);
        if (e > 0 && e < 1) {
          u = reach(e); a = out * R.smooth(e / 0.08) * (1 - R.smooth(seg(e, 0.78, 1)));
          spot(g, amber, ox, oy, k, seed[0] + 14, seed[1] + 6, 70, 30, a * 0.3);
          for (i = 0; i < table.length; i++) comet(g, ox, oy, k, table[i], u, 44, a * (i === main ? 1 : 0.6), i === main ? 0.95 : 0.7, sprites, tmp);
        }
        e = seg(t, A0, A1);
        if (e > 0 && e < 1) {
          u = aisleAt(t); a = out * R.smooth(e / 0.1) * (1 - R.smooth(seg(e, 0.95, 1)) * 0.4);
          comet(g, ox, oy, k, aisle, u, 54, a, R.lerp(0.95, 0.62, u), sprites, tmp);
          for (i = 0; i < side.length; i++) {
            f = u / side[i].s;
            if (f < 1) comet(g, ox, oy, k, side[i].P, f, 36, a * 0.55 * R.smooth(f / 0.2), 0.6, sprites, tmp);
          }
        }
        e = seg(t, A1, S1);
        if (e > 0 && e < 1) comet(g, ox, oy, k, steps, e, 24, out, 0.62, sprites, tmp);
        e = seg(t, K0, K1);
        if (e > 0 && e < 1) comet(g, ox, oy, k, trunk, R.smooth(e), 40, out * (1 - R.smooth(seg(e, 0.75, 1))), 0.9, sprites, tmp);
        f = R.smooth(seg(t, C0, C1));                                     /* the crown takes it and glows */
        if (f > 0) spot(g, amber, ox, oy, k, (cb.x0 + cb.x1) / 2, (cb.y0 + cb.y1) / 2 + 6, (cb.x1 - cb.x0) * 0.62, (cb.y1 - cb.y0) * 1.1, out * f * (0.16 + 0.05 * wave(t * 2.2)));
      }
    };
  }

  /* wings: a slow band of light crosses the screen, outward from the tree, and the dune-shaped frame catches it */
  function wingsLight() {
    var d = shapesOf(0), wing = points(d.wingL, 8) || WING0, b = boundsOf(wing), yc = (b.y0 + b.y1) / 2;
    var X0 = b.x1 + 46, X1 = b.x0 - 60, B0 = 0.6, B1 = 4.9, SLANT = -0.22, hi = R.glow(pal.goldHi, 128);
    function bandAt(t) { return R.lerp(X0, X1, R.smooth(seg(t, B0, B1))); }
    function bandOn(t) { var e = seg(t, B0, B1); return e > 0 && e < 1 ? Math.min(1, e / 0.07, (1 - e) / 0.07) : 0; }
    /* a lit edge of the frame near x: one stroke whose paint is brightest at the band */
    function edge(g, line, ox, oy, k, x, a) {
      var grad = g.createLinearGradient(ox + (x - 84) * k, 0, ox + (x + 84) * k, 0);
      grad.addColorStop(0, R.rgba(pal.goldHi, 0)); grad.addColorStop(0.3, R.rgba(pal.goldHi, 0.22 * a));
      grad.addColorStop(0.5, R.rgba([255, 246, 226], 0.95 * a)); grad.addColorStop(0.7, R.rgba(pal.goldHi, 0.22 * a)); grad.addColorStop(1, R.rgba(pal.goldHi, 0));
      g.beginPath(); trace(g, line, ox, oy, k, false);
      g.globalAlpha = 0.22; g.lineWidth = 8 * k; g.strokeStyle = grad; g.stroke();
      g.globalAlpha = 1; g.lineWidth = 1.9 * k; g.stroke();
    }
    return {
      dim: 0.42,
      mask: function (g, m, t) {
        var x = bandAt(t), env = bandOn(t), rest = seg(t, B0, B1) > 0 ? 1 - R.smooth(seg(t, 5.9, 6.9)) : 0, grad;
        g.save();
        g.beginPath(); trace(g, wing, 0, 0, m, true); g.clip();
        g.fillStyle = white(0.3); g.fillRect((b.x0 - 4) * m, (b.y0 - 4) * m, (b.x1 - b.x0 + 8) * m, (b.y1 - b.y0 + 8) * m);   /* the screen is on, quietly */
        if (rest > 0) {                                                   /* where the band has been, it stays awake */
          grad = g.createLinearGradient((x - 34) * m, 0, (x + 34) * m, 0);
          grad.addColorStop(0, white(0)); grad.addColorStop(1, white(0.85 * rest));
          g.fillStyle = grad; g.fillRect((x - 34) * m, (b.y0 - 4) * m, (b.x1 + 60 - x) * m, (b.y1 - b.y0 + 8) * m);
        }
        if (env > 0) {
          g.translate(x * m, yc * m); g.rotate(SLANT);
          grad = g.createLinearGradient(-40 * m, 0, 40 * m, 0);
          grad.addColorStop(0, white(0)); grad.addColorStop(0.5, white(env)); grad.addColorStop(1, white(0));
          g.fillStyle = grad; g.fillRect(-40 * m, -90 * m, 80 * m, 180 * m);
        }
        g.restore();
        if (env > 0) {                                                    /* the frame around it takes the light */
          pool(g, m, x, yAt(FRAME0_TOP, x) - 4, 52, 24, 0.8 * env);
          if (x < FRAME0_LOW[FRAME0_LOW.length - 1][0] + 30) pool(g, m, x, yAt(FRAME0_LOW, x) + 2, 62, 14, 0.4 * env);
        }
      },
      draw: function (g, ox, oy, k, t, on) {
        var x = bandAt(t), env = on * bandOn(t), e, a, grad;
        if (env > 0) {
          g.save();
          g.beginPath(); trace(g, wing, ox, oy, k, true); g.clip();
          g.translate(ox + x * k, oy + yc * k); g.rotate(SLANT);
          grad = g.createLinearGradient(-30 * k, 0, 30 * k, 0);
          grad.addColorStop(0, R.rgba(pal.goldHi, 0)); grad.addColorStop(0.5, R.rgba([255, 244, 220], 0.26 * env)); grad.addColorStop(1, R.rgba(pal.goldHi, 0));
          g.globalAlpha = 1; g.fillStyle = grad; g.fillRect(-30 * k, -100 * k, 60 * k, 200 * k);
          g.restore();
          edge(g, FRAME0_TOP, ox, oy, k, x, env);
          edge(g, FRAME0_LOW, ox, oy, k, x, env * 0.8);
          spot(g, hi, ox, oy, k, x, yAt(FRAME0_TOP, x), 26, 14, env * 0.34);
        }
        e = seg(t, 5.0, 6.7);                                             /* then the whole dune line glows once and rests */
        if (e > 0 && e < 1) {
          a = on * Math.pow(Math.sin(Math.PI * e), 2);
          g.beginPath(); trace(g, FRAME0_TOP, ox, oy, k, false);
          g.globalAlpha = 1;
          g.lineWidth = 7 * k; g.strokeStyle = R.rgba(pal.gold, 0.07 * a); g.stroke();
          g.lineWidth = 1.5 * k; g.strokeStyle = R.rgba(pal.goldHi, 0.42 * a); g.stroke();
        }
      }
    };
  }

  /* wildlife: the oryx stands, the moonlight breathes once, and a few sparks lift off its back toward the sky */
  function wildlifeLight() {
    var d = shapesOf(7), moon = point(d.moon, 3) || MOON7, back = pathOf(BACK7);
    var rnd = R.rng(707), sparks = [], LOOP = SETUP.wildlife.loop, i, p;
    var cool = R.glow(pal.moon, 128), gold = R.glow(pal.goldHi, 48), dot = R.glow([255, 244, 214], 24);
    for (i = 0; i < 15; i++) {
      p = along(back, 0.05 + 0.92 * (i + rnd()) / 15, [0, 0]);
      sparks.push({ x: p[0], y: p[1] - 2, at: 2 + 2.6 * frac(i * 0.618 + 0.21), life: 2.4 + rnd() * 0.7, rise: 78 + rnd() * 100,
        drift: (rnd() - 0.42) * 36, sway: 2.5 + rnd() * 4.5, w: 2 + rnd() * 2.5, ph: rnd() * TAU, sz: 0.7 + rnd() * 0.45 });
    }
    return {
      dim: 0.68,
      mask: function (g, m, t) {
        var b = 0.5 - 0.5 * Math.cos(TAU * t / LOOP);
        pool(g, m, 520, 205, 540, 340, 0.25 + 0.75 * b);
      },
      draw: function (g, ox, oy, k, t, on) {
        var b = 0.5 - 0.5 * Math.cos(TAU * t / LOOP), q, age, u, a, x, y;
        spot(g, cool, ox, oy, k, moon[0], moon[1], moon[2] * (4.6 + 1.2 * b), moon[2] * (4.6 + 1.2 * b), on * (0.08 + 0.16 * b));
        spot(g, cool, ox, oy, k, moon[0], moon[1], moon[2] * 2.2, moon[2] * 2.2, on * (0.06 + 0.1 * b));
        for (i = 0; i < sparks.length; i++) {
          q = sparks[i]; age = t - q.at;
          if (age <= 0 || age >= q.life) continue;
          u = age / q.life;
          a = on * R.smooth(u / 0.12) * (1 - R.smooth(seg(u, 0.5, 1))) * (0.78 + 0.22 * Math.sin(t * 7 + q.ph));
          x = q.x + q.drift * u + q.sway * Math.sin(u * q.w * TAU * 0.5 + q.ph);
          y = q.y - q.rise * (1 - Math.pow(1 - u, 1.7));
          spot(g, gold, ox, oy, k, x, y, 6 * q.sz, 6 * q.sz, a * 0.75);
          spot(g, dot, ox, oy, k, x, y, 1.4 * q.sz, 1.4 * q.sz, a);
        }
      }
    };
  }

  /* sound: thin arcs travel around the seating like wind through the crowd, and the heads nearest catch a little light */
  function soundLight() {
    var E = GROUND3, LOOP = SETUP.sound.loop, SPAN = 1.25, STEPS = 30, cool = [222, 234, 255], pt = [0, 0], tail = [0, 0], head = [0, 0];
    var LINES = [1, 0.93, 0.86];                                            /* three lines to an arc, like a gust */
    /* how bright the arc is along its length: nothing at the tail, most a little behind the head */
    var FADE = [0, 0.3, 0.5, 0.64, 0.76, 0.86, 0.94, 1].map(function (q) { return [q, Math.pow(Math.sin(Math.PI * Math.pow(q, 2.4)), 1.25)]; });
    function at(rho, th, out) {
      var c = Math.cos(th), s = Math.sin(th);
      out[0] = E.c[0] + rho * (E.a[0] * c + E.b[0] * s); out[1] = E.c[1] + rho * (E.a[1] * c + E.b[1] * s);
      return out;
    }
    function paint(g, ox, oy, k, rgb, a) {
      var grad = g.createLinearGradient(ox + tail[0] * k, oy + tail[1] * k, ox + head[0] * k, oy + head[1] * k), i;
      for (i = 0; i < FADE.length; i++) grad.addColorStop(FADE[i][0], R.rgba(rgb, a * FADE[i][1]));
      return grad;
    }
    return {
      dim: 0.5,
      mask: function (g, m, t) {
        var turn = Math.PI * t / LOOP, i, j;                              /* two arcs half a turn apart: half a turn is one loop */
        pool(g, m, 470, 205, 320, 135, 0.4);                              /* the stage keeps some of its light */
        for (i = 0; i < 2; i++) {
          for (j = 0; j < 4; j++) {
            at(0.9, turn + i * Math.PI - 0.1 - j * 0.26, pt);
            pool(g, m, pt[0], pt[1] + 4, 78 - j * 10, 46 - j * 6, 0.95 - j * 0.2);
          }
        }
      },
      draw: function (g, ox, oy, k, t, on) {
        var turn = Math.PI * t / LOOP, i, l, j, rho, th, a, far;
        for (i = 0; i < 2; i++) {
          for (l = 0; l < LINES.length; l++) {
            rho = LINES[l]; th = turn + i * Math.PI - 0.07 * l;
            at(rho, th - SPAN, tail); at(rho, th, head);
            at(rho, th - SPAN * 0.2, pt);
            far = 1 - R.clamp01((pt[1] - 250) / 190);                     /* farther from the camera: finer and fainter */
            a = on * (1 - 0.26 * l) * (1 - 0.45 * far);
            g.beginPath();
            for (j = 0; j <= STEPS; j++) {
              at(rho, th - SPAN * (1 - j / STEPS), pt);
              if (j) g.lineTo(ox + pt[0] * k, oy + pt[1] * k); else g.moveTo(ox + pt[0] * k, oy + pt[1] * k);
            }
            g.globalAlpha = 1;
            g.lineCap = 'round';
            g.lineWidth = (19 - 11 * far) * k; g.strokeStyle = paint(g, ox, oy, k, cool, 0.075 * a); g.stroke();
            g.lineWidth = (6 - 3.2 * far) * k; g.strokeStyle = paint(g, ox, oy, k, cool, 0.2 * a); g.stroke();
            g.lineWidth = (1.3 - 0.55 * far) * k; g.strokeStyle = paint(g, ox, oy, k, [246, 249, 255], 0.66 * a); g.stroke();
          }
        }
      }
    };
  }

  /* drones: a faint trail of sparks rises from the crown, then the oryx twinkles on point by point, the way it is drawn */
  function dronesLight() {
    var d = shapesOf(2), dots = points(d.oryxDots, 40) || DOTS2, canopy = points(d.canopy, 8) || CANOPY2;
    var n = dots.length, b = boundsOf(dots), cb = boundsOf(canopy), rnd = R.rng(212), tw = [], sparks = [], i, x;
    var halo = R.glow([255, 240, 214], 48), dot = R.glow(pal.ink, 24), warm = R.glow(pal.goldHi, 48);
    var W0 = 2.7, WAVE = 3.7, OUT0 = 7.1, OUT1 = 7.9;
    for (i = 0; i < n; i++) tw.push({ sp: 1.5 + rnd() * 3, ph: rnd() * TAU, sz: 0.8 + rnd() * 0.5 });
    for (i = 0; i < 18; i++) {
      x = R.lerp(cb.x0 + 44, cb.x1 - 44, (i + rnd()) / 18);
      sparks.push({ x0: x, y0: Math.min(cb.y1, topOf(canopy, x) + 5), x1: R.lerp(x, (b.x0 + b.x1) / 2, 0.45) + (rnd() - 0.5) * 30,
        y1: R.lerp(b.y0, b.y1, 0.6 + 0.32 * rnd()), at: 0.3 + 2.3 * frac(i * 0.618 + 0.3), life: 1.5 + rnd() * 0.6,
        sway: 2 + rnd() * 4, ph: rnd() * TAU, sz: 0.8 + rnd() * 0.5 });
    }
    return {
      dim: 0.42,
      mask: function (g, m, t) {
        var out = 1 - R.smooth(seg(t, OUT0, OUT1)), lit = Math.floor(n * seg(t, W0, W0 + WAVE)), r = 6.5 * m;
        pool(g, m, (cb.x0 + cb.x1) / 2, (cb.y0 + cb.y1) / 2 + 6, (cb.x1 - cb.x0) * 0.78, (cb.y1 - cb.y0) * 1.5, 0.85);   /* the tree stays lit under it */
        if (out <= 0 || lit <= 0) return;
        g.globalAlpha = out; g.fillStyle = '#fff'; g.beginPath();
        for (i = 0; i < lit; i++) { g.moveTo(dots[i][0] * m + r, dots[i][1] * m); g.arc(dots[i][0] * m, dots[i][1] * m, r, 0, TAU); }
        g.fill();
      },
      draw: function (g, ox, oy, k, t, on) {
        var out = on * (1 - R.smooth(seg(t, OUT0, OUT1))), q, age, u, a, e, y, s, flash;
        for (i = 0; i < sparks.length; i++) {
          q = sparks[i]; age = t - q.at;
          if (age <= 0 || age >= q.life) continue;
          u = age / q.life; e = R.ease.inOut(u);
          a = on * R.smooth(u / 0.15) * (1 - R.smooth(seg(u, 0.62, 1))) * (0.75 + 0.25 * Math.sin(t * 8 + q.ph));
          x = R.lerp(q.x0, q.x1, e) + q.sway * Math.sin(u * TAU + q.ph); y = R.lerp(q.y0, q.y1, e);
          spot(g, warm, ox, oy, k, x, y, 5 * q.sz, 5 * q.sz, a * 0.6);
          spot(g, dot, ox, oy, k, x, y, 1.3 * q.sz, 1.3 * q.sz, a * 0.9);
        }
        if (out <= 0) return;
        for (i = 0; i < n; i++) {
          age = t - (W0 + WAVE * i / n);
          if (age <= 0) break;                                            /* the lights are stored in drawing order */
          q = tw[i]; flash = Math.exp(-age / 0.2);
          a = out * (0.7 * flash + 0.3 + 0.16 * Math.sin(t * q.sp + q.ph));
          s = (2.6 + 2.2 * flash) * q.sz;
          spot(g, halo, ox, oy, k, dots[i][0], dots[i][1], s, s, a * (0.85 - 0.3 * flash));
          if (flash > 0.04) spot(g, dot, ox, oy, k, dots[i][0], dots[i][1], 1.2 * q.sz, 1.2 * q.sz, a * flash);
        }
      }
    };
  }

  /* finale: one after another the gold willows light above the tree, and their strands go on falling slowly, like branches */
  function finaleLight() {
    var d = shapesOf(3), found = Array.isArray(d.willows) ? d.willows.filter(function (q) { return q && point(q.origin) && q.radius > 0; }) : [];
    var w = found.length ? found : WILLOWS3, canopy = points(d.canopy, 8) || CANOPY3, cb = boundsOf(canopy), cx = (cb.x0 + cb.x1) / 2;
    var rnd = R.rng(308), bursts = [], gold = R.glow(pal.gold, 48), hi = R.glow(pal.goldHi, 48), warm = R.glow(pal.amber, 128), p0 = [0, 0], p1 = [0, 0];
    var OUT0 = 7, OUT1 = 7.8, GLITTER = 11, STEP = 0.085, i, j, n;
    w.map(function (q, wi) { return wi; }).sort(function (a, b) {         /* the ones over the tree first */
      return Math.abs(w[a].origin[0] - cx) - Math.abs(w[b].origin[0] - cx);
    }).forEach(function (wi, rank) {
      var q = w[wi], strands = [], f, unit = q.radius / 80, count = 15;
      for (j = 0; j < count; j++) {
        f = -1 + 2 * (j + 0.2 + 0.6 * rnd()) / count;
        strands.push({
          x: q.origin[0] + f * q.radius * 0.98,                           /* where it lets go of the willow: its hanging fringe */
          y: q.origin[1] + q.radius * (0.95 + 0.55 * rnd() - 0.25 * f * f),
          lag: 0.5 + 2.7 * frac(j * 0.618 + 0.37 * rank), life: 2.7 + rnd() * 0.9,
          fall: (58 + 44 * rnd()) * unit, drift: f * 9 + (rnd() - 0.5) * 6,
          sway: 1.2 + rnd() * 2.2, ph: rnd() * TAU, sz: 0.8 + rnd() * 0.5
        });
      }
      bursts.push({ x: q.origin[0], y: q.origin[1], r: q.radius, at: 0.4 + 0.75 * rank, strands: strands });
    });
    /* where a strand's glitter is at share u of its fall: quick to let go, then slowed by the air */
    function fall(S, u, out) {
      var e = 1 - Math.pow(1 - R.clamp01(u), 1.5);
      out[0] = S.x + S.drift * u + S.sway * Math.sin(u * 3.2 + S.ph); out[1] = S.y + S.fall * e;
      return out;
    }
    return {
      dim: 0.5,
      mask: function (g, m, t) {
        var out = 1 - R.smooth(seg(t, OUT0, OUT1)), B, age, g1, g2, lift;
        g.fillStyle = '#fff'; g.globalAlpha = 0.5;                        /* the tree waits, half lit */
        g.beginPath(); trace(g, canopy, 0, 0, m, true); g.fill();
        g.globalAlpha = 1;
        if (out <= 0) return;
        for (i = 0; i < bursts.length; i++) {
          B = bursts[i]; age = t - B.at;
          if (age <= 0) continue;
          g1 = R.ease.out(R.clamp01(age / 1.1)); g2 = R.clamp01(age / 3.2);
          pool(g, m, B.x, B.y + B.r * (0.15 + 0.62 * g2), B.r * (0.5 + 0.95 * g1), B.r * (0.45 + 1.2 * g2), out * R.smooth(age / 0.25));
        }
        lift = out * R.smooth(seg(t, 2.6, 5.6));                          /* and the gold falls on the whole place */
        if (lift > 0) pool(g, m, IW / 2, IH * 0.56, IW * 0.82, IH * 0.9, 0.85 * lift);
      },
      draw: function (g, ox, oy, k, t, on) {
        var out = on * (1 - R.smooth(seg(t, OUT0, OUT1))), B, S, age, tau, u, A, a, grad, q, r;
        if (out <= 0) return;
        for (i = 0; i < bursts.length; i++) {
          B = bursts[i]; age = t - B.at;
          if (age <= 0) continue;
          a = Math.exp(-age / 0.45) * (1 - Math.exp(-age / 0.07));        /* the willow blooms as it lights */
          spot(g, warm, ox, oy, k, B.x, B.y + B.r * 0.25, B.r * 1.25, B.r * 1.05, out * 0.3 * a);
          for (j = 0, n = B.strands.length; j < n; j++) {
            S = B.strands[j]; tau = age - S.lag;
            if (tau <= 0 || tau >= S.life) continue;
            u = tau / S.life;
            A = out * R.smooth(u / 0.12) * (1 - R.smooth(seg(u, 0.58, 1)));
            if (A < 0.01) continue;
            fall(S, Math.max(0, tau - GLITTER * STEP) / S.life, p0); fall(S, u, p1);
            grad = g.createLinearGradient(ox + p0[0] * k, oy + p0[1] * k, ox + p1[0] * k, oy + p1[1] * k + 0.01);
            grad.addColorStop(0, R.rgba(pal.gold, 0)); grad.addColorStop(1, R.rgba(pal.goldHi, 0.42 * A));
            g.beginPath(); g.moveTo(ox + p0[0] * k, oy + p0[1] * k); g.lineTo(ox + p1[0] * k, oy + p1[1] * k);
            g.globalAlpha = 1; g.lineWidth = 0.9 * k * S.sz; g.strokeStyle = grad; g.stroke();
            for (q = 0; q < GLITTER; q++) {                               /* a trail of glitter, flickering, fainter toward its tail */
              if (tau - q * STEP <= 0) break;
              fall(S, (tau - q * STEP) / S.life, p0);
              a = A * Math.pow(1 - q / GLITTER, 1.3) * (0.5 + 0.5 * Math.sin(t * 11 + q * 2.4 + S.ph));
              r = (q ? 1.9 - 0.08 * q : 2.6) * S.sz;
              spot(g, q ? gold : hi, ox, oy, k, p0[0], p0[1], r, r, a);
            }
            spot(g, hi, ox, oy, k, p1[0], p1[1], 5.5 * S.sz, 5.5 * S.sz, A * 0.4);
          }
        }
      }
    };
  }

  /* ---------- a card's light on the shared picture ---------- */
  function loopAt(c, time) {
    if (R.prefs.reducedMotion) return c.calm;
    var t = (time - startAt) % c.loop;
    return t < 0 ? t + c.loop : t;
  }
  /* our light lets go of the picture by itself once the chapter has been left */
  function presence(time) {
    if (active || leftAt == null) return 1;
    if (R.frozenTime != null || R.prefs.reducedMotion) return 0;
    return 1 - R.smooth((time - leftAt) / 0.9);
  }
  /* what App.showStill needs to put this card's light on its picture, timed from second t0 */
  function lookOf(c, t0) {
    var L = c.light, look = { overlays: [], reveal: null, dim: undefined }, over, mask;
    function at(time) {
      if (R.prefs.reducedMotion) return c.calm;
      var t = (time - t0) % c.loop;
      return t < 0 ? t + c.loop : t;
    }
    if (!L) return look;
    if (L.draw) {
      over = function (g, toScreen, time, k) {
        var on = presence(time), o, sc;
        if (on <= 0) return;
        o = toScreen(0, 0);
        g.beginPath(); g.rect(o[0], o[1], IW * k, IH * k); g.clip();     /* light never leaves the picture, */
        if (band) {                                                      /* nor its window on a tall phone */
          sc = g.canvas.height / vh;
          g.beginPath(); g.rect(0, winY0 * sc, g.canvas.width, (winY1 - winY0) * sc); g.clip();
        }
        L.draw(g, o[0], o[1], k, at(time), on);
      };
      over.tc = true;
      look.overlays = [over];
    }
    if (L.mask) {
      mask = function (g, w, h, toMask, time) { L.mask(g, w / IW, at(time)); };
      mask.tc = true;
      look.reveal = mask; look.dim = L.dim;
    }
    return look;
  }

  /* ---------- camera ---------- */
  function viewOf(c) {
    var L = band ? c.band : c.side, z = L.zoom, ratio = vw / vh, visW, visH, fx, fy;
    if (band) { visW = IW / (boost * z); visH = IH / z; }
    else if (ratio >= IW / IH) { visW = IW / z; visH = IW / (ratio * z); }
    else { visH = IH / z; visW = IH * ratio / z; }
    fx = L.s[0] + (0.5 - L.at[0]) * visW; fy = L.s[1] + (0.5 - L.at[1]) * visH;
    return {
      zoom: z,
      fx: visW >= IW ? IW / 2 : R.clamp(fx, visW / 2, IW - visW / 2),
      fy: visH >= IH ? IH / 2 : R.clamp(fy, visH / 2, IH - visH / 2)
    };
  }

  /* ---------- layout: type low on the reading side, or under the picture window on a tall phone ---------- */
  function layout() {
    vw = el.clientWidth || window.innerWidth || 1;
    vh = el.clientHeight || window.innerHeight || 1;
    band = vh > vw * 1.15;                               /* the rule the picture canvas uses for fit 'auto' */
    var base = vw / IW;
    boost = R.clamp((vh * BAND.height) / (IH * base), 1, BAND.maxZoom);
    var bh = IH * base * boost, y0 = Math.max(0, vh * BAND.centre - bh / 2), y1 = Math.min(vh, y0 + bh);
    winY0 = y0; winY1 = y1;                              /* where the picture window is on a tall phone, CSS px */
    el.classList.toggle('tc-band', band);
    el.classList.toggle('tc-side', !band);
    el.style.setProperty('--tc-top', Math.round(y0 + (y1 - y0) * 0.95) + 'px');
  }
  /* the rail scrolls sideways when it does not fit: keep the card on stage in the middle of it */
  function keepInView(smooth) {
    var b = picker && picker.buttons[index], r, q, delta;
    if (!b || !rail || rail.scrollWidth <= rail.clientWidth + 1) return;
    r = rail.getBoundingClientRect(); q = b.getBoundingClientRect();
    delta = (q.left + q.width / 2) - (r.left + r.width / 2);
    if (Math.abs(delta) < 2) return;
    try {
      if (smooth && rail.scrollBy && !R.prefs.reducedMotion && R.frozenTime == null) rail.scrollBy({ left: delta, behavior: 'smooth' });
      else rail.scrollLeft += delta;
    } catch (e) { rail.scrollLeft += delta; }
  }

  /* ---------- type ---------- */
  function setType(c) {
    titleEl.textContent = c.title;
    lineEl.textContent = c.line;
    moreEl.open = false;
    moreEl.hidden = !c.more;
    moreText.textContent = c.more || '';
    copyEl.classList.remove('is-more');
  }
  function showType(c, animate) {
    window.clearTimeout(swapTimer);
    if (!animate || R.prefs.reducedMotion || R.frozenTime != null) { typeEl.classList.remove('is-swapping'); setType(c); return; }
    typeEl.classList.add('is-swapping');
    swapTimer = window.setTimeout(function () { setType(c); typeEl.classList.remove('is-swapping'); }, 280);
  }
  /* said politely to screen readers; the rail already speaks the title of the card it lands on */
  function announce(c, how) {
    window.clearTimeout(liveTimer);
    liveEl.textContent = '';
    if (how !== 'rail') { liveEl.appendChild(R.el('span', null, [c.title])); liveEl.appendChild(document.createTextNode(' ')); }
    liveEl.appendChild(R.el('span', null, [c.line]));
    liveTimer = window.setTimeout(function () { liveEl.textContent = ''; }, 9000);
  }

  /* ---------- thumbnails: a crop of the card's picture, as a CSS background (works from disk) ---------- */
  function cropThumb(node, c) {
    var t = c.thumb, wp = IW / t[2], hp = wp * THUMB * IH / IW, px, py;     /* picture size as a multiple of the box */
    if (hp < 1) { wp /= hp; hp = 1; }
    px = wp > 1 ? R.clamp01((t[0] / IW * wp - 0.5) / (wp - 1)) : 0.5;
    py = hp > 1 ? R.clamp01((t[1] / IH * hp - 0.5) / (hp - 1)) : 0.5;
    node.style.backgroundImage = 'url("' + App.ref(c.img) + '")';
    node.style.backgroundSize = (wp * 100).toFixed(1) + '% ' + (hp * 100).toFixed(1) + '%';
    node.style.backgroundPosition = (px * 100).toFixed(1) + '% ' + (py * 100).toFixed(1) + '%';
  }

  /* was the shared picture on screen a moment ago? The chapter before may have been on the live model, with
     some other picture waiting unseen behind it (read once, on enter) */
  function pictureUp() {
    var s = App.still;
    if (!s || !s.canvas) return true;
    try { return parseFloat(window.getComputedStyle(s.canvas).opacity) > 0.5; } catch (e) { return true; }
  }

  /* ---------- one card on stage ----------
     how   'rail' or 'step' when a hand chose it, false on enter; seen: the picture canvas was on screen just before */
  function select(i, how, seen) {
    var c = cards[i], s = App.still, look, opts, user = !!how;
    if (!c) return;
    if (user) seen = true;
    index = i;
    picker.set(c.key);
    el.setAttribute('data-card', c.key);
    countEl.textContent = R.arDigits(i + 1) + ' ' + ((C.ui && C.ui.of) || '/') + ' ' + R.arDigits(cards.length);   /* worded like the deck's own pager */
    startAt = R.frozenTime != null ? 0 : R.ticker.time;
    drawn = -1;
    if (c.light === undefined) { try { c.light = c.make ? c.make() : null; } catch (e) { c.light = null; } }
    look = lookOf(c, startAt);
    /* a picture nobody could see is cut to (the canvas itself is fading in); one that was on screen dissolves */
    opts = { seconds: user ? 1.2 : 1, cut: !seen, fit: 'auto', band: BAND, view: viewOf(c), overlays: look.overlays, reveal: look.reveal, dim: look.dim };
    if (seen && s && s.swap && App.stillIndex === c.img && !App.stillClip && R.frozenTime == null) {
      /* the same picture is already up in another framing (two cards share one, or the chapter before showed it):
         dissolve between the two framings instead of cutting the camera and the light */
      try {
        if (s.holdClip) s.holdClip(false);
        s.swap(App.ref(c.img), opts.seconds, opts).catch(function () { /* the picture that is up stays */ });
      } catch (e) { App.showStill(c.img, opts); }
    } else App.showStill(c.img, opts);
    showType(c, user);
    keepInView(user);
    /* a page turn while the keyboard is in the rail: focus follows the card, so the arrows go on from it */
    if (rail.contains(document.activeElement) && document.activeElement !== picker.buttons[i]) {
      try { picker.buttons[i].focus({ preventScroll: true }); } catch (e) { picker.buttons[i].focus(); }
    }
    window.clearTimeout(soundTimer);
    if (user) {
      announce(c, how);
      if (c.sound && R.Audio && R.Audio.play) {
        soundTimer = window.setTimeout(function () {
          try { if (active && cards[index] === c) R.Audio.play(c.sound[0], c.sound[2]); } catch (e) { /* silence is fine */ }
        }, R.prefs.reducedMotion ? 0 : c.sound[1] * 1000);
      }
    }
  }

  /* take our light off the shared picture once it has faded (the chapter has been left) */
  function tidy() {
    var s = App.still;
    if (active || !s) return;
    try {
      var list = s.overlays || [], kept = list.filter(function (f) { return !f.tc; });
      if (kept.length !== list.length) s.overlays = kept;
      if (s.reveal && s.reveal.tc) { s.reveal = null; s.dim = 0.1; }
    } catch (e) { /* nothing to take off */ }
  }

  R.App.register({
    id: 'tech',
    backdrop: 'still',
    scrim: 'edges',
    scene: 'tech',

    mount: function (section) {
      el = section;
      cards = (T.cards || []).map(function (c) {
        var s = SETUP[c.key] || SETUP.plain;
        return { key: c.key, title: c.title || '', line: c.line || '', more: c.more || '', img: s.img, loop: s.loop, calm: s.calm,
          make: s.make, side: s.side, band: s.band, thumb: s.thumb, sound: s.sound, light: undefined, fill: null };
      });
      if (!cards.length) return;
      if (wanted != null) wanted = isFinite(wanted) ? R.clamp(wanted, 0, cards.length - 1) : null;

      countEl = R.el('span', { class: 'tc-count num', 'aria-hidden': 'true' });
      titleEl = R.el('h2', { class: 'h-1 tc-title' });
      lineEl = R.el('p', { class: 'lede tc-line' });
      moreEl = R.ui.more(cards[0].more);
      moreText = moreEl.querySelector('p');
      moreEl.addEventListener('toggle', function () { copyEl.classList.toggle('is-more', moreEl.open); });
      /* the deck would take Enter and Space on the disclosure as "next": chapter.key opens it instead, and
         nothing may open it a second time when the key comes up */
      moreEl.querySelector('summary').addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); });

      typeEl = R.el('div', { class: 'tc-type' }, [
        R.el('div', { class: 'tc-head rise', style: '--i:1' }, [titleEl]),
        R.el('div', { class: 'tc-body rise', style: '--i:2' }, [lineEl]),
        R.el('div', { class: 'tc-how rise', style: '--i:3' }, [moreEl])
      ]);
      copyEl = R.el('div', { class: 'tc-copy' }, [
        R.el('p', { class: 'tc-kicker rise', style: '--i:0' }, [
          countEl,
          T.headline ? R.el('span', { class: 'tag' }, [T.headline]) : null,
          T.sub ? R.el('span', { class: 'tc-sub' }, [T.sub]) : null
        ]),
        typeEl
      ]);

      picker = R.ui.chips({
        label: T.cardsLabel || '', value: cards[0].key,
        items: cards.map(function (c) { return { key: c.key, label: c.title }; }),
        onChange: function (key, i) { if (active && i !== index) select(i, 'rail'); else picker.set(cards[index].key); }
      });
      rail = picker.el;
      rail.classList.add('tc-rail');
      picker.buttons.forEach(function (b, i) {
        var img = R.el('i', { class: 'tc-thumb', 'aria-hidden': 'true' });
        cards[i].fill = R.el('b');
        cropThumb(img, cards[i]);
        b.textContent = '';
        b.appendChild(img);
        b.appendChild(R.el('i', { class: 'tc-bar', 'aria-hidden': 'true' }, [cards[i].fill]));
        b.appendChild(R.el('span', { class: 'tc-name' }, [cards[i].title]));
      });

      liveEl = R.el('p', { class: 'sr-only', 'aria-live': 'polite' });
      el.appendChild(R.el('div', { class: 'tc-shade', 'aria-hidden': 'true' }));
      el.appendChild(copyEl);
      el.appendChild(R.el('div', { class: 'tc-foot rise', style: '--i:4' }, [rail]));
      el.appendChild(liveEl);
    },

    enter: function (info) {
      if (!cards.length) return;
      active = true; leftAt = null;
      window.clearTimeout(tidyTimer);
      var i = info && info.dir < 0 ? cards.length - 1 : 0;      /* coming back from a later chapter: the last card */
      if (wanted != null) { i = wanted; wanted = null; }
      layout();
      select(i, false, pictureUp());
    },

    leave: function () {
      active = false; leftAt = R.ticker.time;
      window.clearTimeout(swapTimer); window.clearTimeout(liveTimer); window.clearTimeout(soundTimer);
      if (typeEl) typeEl.classList.remove('is-swapping');
      if (liveEl) liveEl.textContent = '';
      window.clearTimeout(tidyTimer);
      tidyTimer = window.setTimeout(tidy, 1500);
    },

    step: function (dir) {
      var n = index + (dir > 0 ? 1 : -1);
      if (!cards.length || n < 0 || n >= cards.length) return false;
      select(n, 'step');
      return true;
    },

    key: function (e) {
      var t = e.target;
      if (!t || !t.closest || !cards.length) return false;
      /* the shell leaves page keys alone while focus is in a radio group; here they should still turn the page */
      if ((e.key === 'PageDown' || e.key === 'PageUp') && rail.contains(t)) {
        if (e.key === 'PageDown') App.next(); else App.prev();
        return true;
      }
      if ((e.key === 'Enter' || e.key === ' ') && moreEl.contains(t) && t.closest('summary')) {
        moreEl.open = !moreEl.open;
        return true;
      }
      return false;
    },

    /* the hairline under the lit thumbnail fills over the length of the loop */
    tick: function (time) {
      var c = cards[index], p;
      if (!active || !c || !c.fill) return;
      p = R.prefs.reducedMotion ? 1 : loopAt(c, time) / c.loop;
      if (Math.abs(p - drawn) < 0.0008) return;
      drawn = p;
      c.fill.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    },

    resize: function () {
      var c = cards[index], s = App.still;
      if (!cards.length) return;
      layout();
      if (active && c && s && App.stillIndex === c.img) s.setView(viewOf(c));
      keepInView(false);
    }
  });
})();
