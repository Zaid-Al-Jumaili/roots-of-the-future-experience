/* Roots of the Future · chapter 5: the sky
   "Lift your eyes." After the tree wakes, the story leaves the ground.

   Beat 1, the photograph: the dotted oryx leaping over the lit tree (picture 2). The camera
   lifts from the tree to the sky, the drone lights twinkle one by one and a faint thread of
   sparks climbs from the crown toward them.
   Beat 2, the live sky: the light model seen from the sky camera. Seven formations retell the
   story above the tree, and the viewer compares what 300, 500 and 800 drones can draw.
   The sky is always a layer on top of a complete ground show; the note under the controls says so.

   Arrival: Roots.App.skyHandoff (set by the launch chapter) goes straight to beat 2 and plays
   the sky story from the first formation. Every other arrival starts on the photograph; if the
   launch sets Roots.App.skyFromFilm (its footage has already looked up) the photograph opens
   whole, without the camera lift.

   Review frames (with #sky; parameters go before the hash, add t=<seconds> for an exact frame):
     ?beat=1 | 2          which beat is up
     ?formation=0..6      the formation held in beat 2 (on its own it implies beat 2)
     ?count=300|500|800   the drone count (on its own it implies beat 2)
   Example: index.html?t=3&formation=4&count=300#sky */
(function () {
  'use strict';
  var R = window.Roots, C = R.copy, App = R.App, K = C.sky;

  /* ---------- the photograph: picture 2, in image pixels (832 x 466) ---------- */
  var IW = 832, IH = 466;
  var ORYX_RIGHT = 580;                          /* the nose of the leaping oryx: the headline starts to the right of it */
  var AISLE_RIGHT = 486;                         /* right edge of the glowing aisle: the narrator's line starts to the right of it */
  var STAGE_FOOT = 378;                          /* front edge of the stage; below it, the audience */
  var CROWN = [424, 246];                        /* top of the lit crown, where the sparks leave */
  var BELLY = 170;                               /* the underside of the oryx, where they arrive */
  var FULL = { zoom: 1, fx: 404, fy: 190 };      /* the whole picture; a wider frame keeps the horns and gives up audience rows */
  var LOW = { zoom: 1.3, fx: 404, fy: 466 };     /* arrival starts down on the tree, then the camera lifts and holds */
  var BAND = { centre: 0.35, height: 0.46, maxZoom: 1.9 };   /* the picture window on tall phones */
  var LIFT = 2.4;                                /* seconds of the lift */
  var TRACE = 7.5, TAIL = 70;                    /* one pass of light along the drawing, and how many lights it holds */
  var THREAD_N = 20, THREAD_V = 1 / 9;           /* sparks in the thread, and how much of the climb one makes in a second */
  /* every fifth drone light of the oryx, used when Roots.shapes has no registration for picture 2 */
  var DOTS_FALLBACK = [
    [525,67], [521,74], [514,89], [502,93], [490,99], [481,105], [468,104], [457,107], [447,112], [435,120], [419,121], [401,125], [383,122],
    [366,125], [356,133], [345,138], [337,138], [315,144], [295,142], [284,156], [284,150], [289,143], [273,152], [267,164], [281,163], [294,154],
    [298,148], [310,148], [341,142], [336,149], [335,158], [331,166], [369,167], [390,150], [432,166], [464,159], [475,151], [477,130], [491,116],
    [506,130], [523,110], [537,100], [539,82], [536,74], [530,79], [532,64], [519,57], [503,51], [486,46], [469,41], [451,37], [431,33], [410,30],
    [414,12], [433,17], [451,21], [468,27], [485,33], [501,39], [518,50], [530,58], [540,69], [548,72], [562,83], [557,86], [563,87], [575,101],
    [571,113], [563,108], [546,105], [532,108], [520,123], [512,133], [532,146], [514,146], [505,140], [496,143], [487,159], [502,157], [522,155],
    [532,160], [522,172], [529,169], [542,158], [538,145], [554,149], [551,161], [558,167], [558,182], [551,182], [546,192], [542,186], [515,177],
    [507,186], [496,186], [490,163], [472,162], [458,166], [443,169], [424,169], [410,166], [398,162], [388,164], [373,169], [360,175], [346,182],
    [335,186], [322,190], [309,197], [290,212], [281,220], [272,228], [254,236], [262,224], [251,219], [236,222], [234,220], [248,215], [258,209],
    [271,204], [293,192], [297,193], [310,182], [327,171], [318,171], [298,179], [282,188], [252,162], [252,158]
  ];

  /* ---------- the live sky ---------- */
  var SKY = [0, 78, 170], SKY_HALF_W = 62, SKY_HALF_H = 32;   /* the formation frame in the world model, metres (SPEC section 4) */
  if (R.Sky && R.Sky.frame && R.Sky.frame.w > 0 && R.Sky.frame.h > 0) {
    SKY = [+R.Sky.frame.x || 0, +R.Sky.frame.y || 0, +R.Sky.frame.z || 0]; SKY_HALF_W = R.Sky.frame.w / 2; SKY_HALF_H = R.Sky.frame.h / 2;
  }
  var CROWN_EDGE = [9.6, 9.4, 5.5];              /* just outside the right edge of the crown */
  var HOLD = 3.2, TRAVEL = 1.8, SEG = HOLD + TRAVEL;         /* the sky story: hold, then fly on */
  var CHOOSE = 1.6;                              /* flying to a formation that was picked */
  var MODEL_EASE = 0.16;                         /* how closely the model follows the step it is given */
  var FORMS = (K.formations || []).slice(0, 7), N = FORMS.length;
  var COUNTS = (K.counts || []).map(function (c) { return c.n; });
  var HERO = Math.max(0, FORMS.map(function (f) { return f.key; }).indexOf('oryx'));   /* the formation the photograph shows */

  var el, photo, live, title, sayEl, exploreBtn, cap, capIdx, nameEl, numEl, playBtn, playIcon, formChips, countChips, backBtn, formsEl, countsEl;
  var ready = false, active = false, started = false, beat = 1, seq = 0, swapTimer = 0, settled = 0;
  var form = HERO, step = HERO, shown = -1, tw = null;
  var count = COUNTS.indexOf(500) >= 0 ? 500 : (COUNTS[Math.floor(COUNTS.length / 2)] || 500), numShown = -1, roll = null;
  var story = { on: false, t0: 0, q: 0, lead: 0, from: 0, skip: 0, stopAt: null, live: false, said: -1 };
  var vw = 1, vh = 1, padStart = 0, padEnd = 0, top0 = 0, bot0 = 0, titleEm = 3.1, nameEm = 4.6, sayEm = 17.6, meter = null, placed = {};
  var capMax = 1e9, capDirty = false;           /* how far down the caption may sit before it would push the controls */
  var backdropSeen = null;                      /* the backdrop that was up before the chapter change under way */
  var dots = null, sparks = [], threadTo = [CROWN[0], BELLY], sayLines = [];

  /* review parameters: they only select a state */
  var qBeat = R.params.has('beat') ? parseInt(R.params.get('beat'), 10) : null;
  var qForm = R.params.has('formation') ? parseInt(R.params.get('formation'), 10) : null;
  var qCount = R.params.has('count') ? parseInt(R.params.get('count'), 10) : null;
  if (!(qForm >= 0 && qForm < N)) qForm = null;
  if (COUNTS.indexOf(qCount) < 0) qCount = null;
  if (qBeat !== 1 && qBeat !== 2) qBeat = qForm != null || qCount != null ? 2 : null;

  function m() { return App.maquette; }
  /* the model keeps its own unhurried ease while the chapter arrives (the camera may be travelling
     from another view), then follows the step it is given closely */
  function modelEase(time) { return R.prefs.reducedMotion ? 0 : R.lerp(0.6, MODEL_EASE, R.clamp01((time - settled) / 1.5)); }
  function still() { return R.prefs.reducedMotion || R.frozenTime != null; }
  function icon(name) { return (R.icons && R.icons[name]) || ''; }
  function setVar(name, value) { if (placed[name] !== value) { placed[name] = value; el.style.setProperty(name, value); } }

  /* ---------- beat 1: light over the photograph ---------- */
  function buildLight() {
    var src = null, i;
    try {
      var st = R.shapes && R.shapes.stills && R.shapes.stills[2], leap = R.shapes && R.shapes.oryxLeap;
      if (st && st.oryxDots && st.oryxDots.length >= 60) src = st.oryxDots;
      else if (leap && leap.points && leap.points.length >= 60 && leap.inStill && leap.inStill.still === 2) {
        src = leap.points.map(function (q) { return [leap.inStill.x + q[0] * leap.inStill.scale, leap.inStill.y - q[1] * leap.inStill.scale]; });
      }
      /* the highest point of the traced crown near the trunk line */
      if (st && st.canopy && st.canopy.length > 8) {
        var best = null;
        st.canopy.forEach(function (c) { if (Math.abs(c[0] - 420) < 40 && (!best || c[1] < best[1])) best = c; });
        if (best && best[1] > 200 && best[1] < 290) CROWN = [best[0], best[1] + 3];
      }
    } catch (e) { src = null; }
    if (!src) src = DOTS_FALLBACK;
    src = src.filter(function (q) { return q && isFinite(q[0]) && isFinite(q[1]) && q[0] >= 0 && q[0] <= IW && q[1] >= 0 && q[1] <= IH; });
    if (src.length < 40) src = DOTS_FALLBACK;

    var n = src.length, rnd = R.rng(205);
    dots = { n: n, x: new Float32Array(n), y: new Float32Array(n), w: new Float32Array(n), ph: new Float32Array(n), w2: new Float32Array(n), ph2: new Float32Array(n) };
    for (i = 0; i < n; i++) {
      dots.x[i] = src[i][0]; dots.y[i] = src[i][1];
      dots.w[i] = 0.5 + rnd() * 0.9; dots.ph[i] = rnd() * 6.2832;        /* a slow breath */
      dots.w2[i] = 0.42 + rnd() * 0.5; dots.ph2[i] = rnd() * 6.2832;     /* a rare glint */
    }

    /* the thread: sparks leave the top of the crown one after another and climb, in a single
       swaying line, to the drone light of the oryx that hangs right above it */
    var near = 1e9, d;
    threadTo = [CROWN[0], BELLY];
    for (i = 0; i < n; i++) {
      if (dots.y[i] < BELLY - 22 || dots.y[i] > BELLY + 26) continue;
      d = Math.abs(dots.x[i] - CROWN[0]) + Math.abs(dots.y[i] - BELLY) * 0.5;
      if (d < near) { near = d; threadTo = [dots.x[i], dots.y[i]]; }
    }
    sparks = [];
    for (i = 0; i < THREAD_N; i++) {
      sparks.push({ u0: (i + (rnd() - 0.5) * 0.8) / THREAD_N, dx: (rnd() - 0.5) * 7, ph: rnd() * 6.2832, a: 0.45 + rnd() * 0.55, size: 0.6 + rnd() * rnd() * 1.1 });
    }
  }

  /* the drone lights: each breathes on its own, now and then one glints, and a soft pass of
     light runs along the drawing in the order it was drawn */
  /* On arrival the photograph is film shot 9: sparks rise and draw the oryx, and by the eighth
     second it stands on this picture's own outline. Until then the light drawn over it waits. */
  function formed() {
    var c = App.still && App.still.clipInfo && App.still.clipInfo();
    return !c || c.state === 'failed' || c.state === 'closed' ? 1 : R.smooth((c.time - 6.9) / 1.5);
  }
  function twinkle(ctx, toScreen, time, k) {
    if (!dots) return;
    var up = formed(); if (up <= 0.004) return;
    var calm = R.prefs.reducedMotion, t = calm ? 0 : time, n = dots.n, spr = R.glow(R.pal.goldHi, 64);
    var head = calm ? -1e9 : ((t / TRACE) % 1) * (n + TAIL), i, a, s, d, p, r;
    for (i = 0; i < n; i++) {
      a = 0.05 + 0.1 * (0.5 + 0.5 * Math.sin(t * dots.w[i] + dots.ph[i]));
      if (!calm) {
        s = Math.sin(t * dots.w2[i] + dots.ph2[i]);
        if (s > 0.972) { s = (s - 0.972) / 0.028; a += 0.6 * s * s; }
        d = head - i;
        if (d >= 0 && d < TAIL) { d = 1 - d / TAIL; a += 0.42 * d * d; }
      }
      p = toScreen(dots.x[i], dots.y[i]);
      r = (2.4 + 4.6 * a) * k;
      ctx.globalAlpha = (a > 1 ? 1 : a) * up;
      ctx.drawImage(spr, p[0] - r, p[1] - r, r * 2, r * 2);
    }
  }

  function thread(ctx, toScreen, time, k) {
    var calm = R.prefs.reducedMotion, t = calm ? 0 : time, halo = R.glow(R.pal.gold, 48), core = R.glow(R.pal.goldHi, 32);
    var x0 = CROWN[0], y0 = CROWN[1], x1 = threadTo[0], y1 = threadTo[1], i, sp, u, w, p, r, a, up = formed();
    if (up <= 0.004) return;
    for (i = 0; i < sparks.length; i++) {
      sp = sparks[i];
      u = (t * THREAD_V + sp.u0) % 1; if (u < 0) u += 1;
      w = Math.sin(Math.PI * u);                                         /* gathered at both ends, loose in between */
      p = toScreen(R.lerp(x0, x1, u) + (Math.sin(u * 4.4 - t * 0.42) * 6 + sp.dx) * w, R.lerp(y0, y1, u));
      a = up * Math.pow(w, 0.6) * sp.a * (calm ? 0.55 : 0.72 + 0.28 * Math.sin(t * 2.3 + sp.ph));
      r = (2.6 + 2.2 * (1 - u)) * sp.size * k;
      ctx.globalAlpha = a * 0.5; ctx.drawImage(halo, p[0] - r, p[1] - r, r * 2, r * 2);
      r *= 0.42;
      ctx.globalAlpha = a; ctx.drawImage(core, p[0] - r, p[1] - r, r * 2, r * 2);
    }
  }

  /* where picture 2 sits on the screen, CSS px: the fit rules of Roots.Still for a given camera */
  function frameOf(view) {
    var tall = vh > vw * 1.15, s, y0 = 0, y1 = vh;
    if (!tall) s = Math.max(vw / IW, vh / IH) * view.zoom;
    else {
      var base = vw / IW, boost = R.clamp((vh * BAND.height) / (IH * base), 1, BAND.maxZoom), bh = IH * base * boost;
      y0 = Math.max(0, vh * BAND.centre - bh / 2); y1 = Math.min(vh, y0 + bh);
      s = base * boost * view.zoom;
    }
    return {
      tall: tall, s: s, y0: y0, y1: y1,
      ox: R.clamp(vw / 2 - view.fx * s, vw - IW * s, 0),
      oy: tall ? y0 : R.clamp(vh / 2 - view.fy * s, vh - IH * s, 0)
    };
  }

  /* the type of beat 1 keeps clear of the oryx, the tree and the line of light between them:
       side   a wide screen: headline and button in the sky beside the oryx, the narrator's line
              low on the reading side, over the audience and right of the aisle
       stack  less room beside the oryx or under the stage: everything in the sky beside the oryx
       low    no room beside it at all: everything low on the reading side
       under  a tall phone: the picture is a window and the type sits under it */
  function placeType(fromEngine) {
    var f = frameOf(FULL), nose = f.ox + ORYX_RIGHT * f.s, aisle = f.ox + AISLE_RIGHT * f.s, foot = f.oy + STAGE_FOOT * f.s;
    var under = f.y1, tall = f.tall, s = App.still;
    if (fromEngine && s && App.stillIndex === 2) {
      try {
        var w = s.window && s.window(), p = s.toCss && s.toCss(ORYX_RIGHT, 100), q = s.toCss && s.toCss(AISLE_RIGHT, STAGE_FOOT);
        if (w && isFinite(w.y) && isFinite(w.h)) { tall = !!w.band; under = w.y + w.h; }
        if (p && isFinite(p.x)) nose = p.x;
        if (q && isFinite(q.x) && isFinite(q.y)) { aisle = q.x; foot = q.y; }
      } catch (e) { /* keep the estimate */ }
    }
    var gap = R.clamp(vw * 0.022, 14, 44), col = vw - padStart - nose - gap, sayCol = vw - padStart - aisle - gap * 0.6;
    var sayPx = R.clamp(Math.min(vw * 0.02, sayCol / sayEm), 18, 40);      /* the size the stylesheet will give the line */
    var room = vh - bot0 - foot;                                           /* between the stage and the bar */
    var lay = tall ? 'under' : col >= Math.max(228, vw * 0.15) && room >= sayPx * 2.2 ? 'side' : col >= 118 ? 'stack' : 'low';
    if (el.getAttribute('data-lay') !== lay) el.setAttribute('data-lay', lay);
    setVar('--sk-col', Math.max(118, Math.round(col)) + 'px');
    setVar('--sk-saycol', Math.max(200, Math.round(sayCol)) + 'px');
    setVar('--sk-under', Math.max(0, Math.round(under - (f.y1 - f.y0) * 0.05 - top0)) + 'px');
  }

  /* ---------- beat 2: the caption keeps clear of the formation ---------- */
  function placeCap() {
    var mq = m(), c = null, e = null;
    if (mq) {
      try {
        c = mq.anchors ? mq.anchors().sky : null;
        if (!c && mq.project) c = mq.project(SKY[0], SKY[1], SKY[2]);
        e = mq.project ? mq.project(CROWN_EDGE[0], CROWN_EDGE[1], CROWN_EDGE[2]) : null;
      } catch (err) { c = null; }
    }
    var ok = c && isFinite(c.x) && isFinite(c.y) && c.s > 0;
    var x1 = ok ? c.x + SKY_HALF_W * c.s : vw * 0.78, y0 = ok ? c.y - SKY_HALF_H * c.s : 0, y1 = ok ? c.y + SKY_HALF_H * c.s : vh * 0.5;
    var gap = R.clamp(vw * 0.016, 12, 32), side = vw - padStart - x1 - gap, mode, col, y = 0;
    if (side >= (vh <= 520 ? 88 : 168)) { mode = 'side'; col = side; }             /* a short screen sets small type: a narrow column will do */
    else if (y0 - top0 >= 104) { mode = 'top'; col = vw - padStart - padEnd; }
    else {
      /* neither beside nor above: the pocket of sky right of the crown, under the formation,
         and never so low that it would push the controls off the frame */
      mode = 'pocket';
      col = Math.max(150, vw - padStart - (e && isFinite(e.x) && e.x > 0 ? e.x : vw * 0.7) - gap);
      y = Math.max(0, Math.min(y1 + gap * 0.5 - top0, capMax));
    }
    if (cap.getAttribute('data-at') !== mode) { cap.setAttribute('data-at', mode); capDirty = true; }
    /* written only when it moves by more than a couple of pixels, so an easing camera does not thrash the layout */
    if (placed.capcol == null || Math.abs(placed.capcol - col) > 2) { placed.capcol = col; el.style.setProperty('--sk-capcol', Math.round(col) + 'px'); }
    if (placed.capy == null || Math.abs(placed.capy - y) > 2) { placed.capy = y; el.style.setProperty('--sk-capy', Math.round(y) + 'px'); }
  }

  /* the room between the caption and the controls; read on enter, on resize and when the caption changes place */
  function measureCap() {
    capDirty = false;
    var ft = formsEl.offsetTop, fh = formsEl.offsetHeight, ct = countsEl.offsetTop, ch = countsEl.offsetHeight;
    var deck = ct >= ft + fh - 1 || ft >= ct + ch - 1 ? fh + ch + 10 : Math.max(ft + fh, ct + ch) - Math.min(ft, ct);   /* stacked, or side by side */
    capMax = Math.max(0, live.clientHeight - cap.offsetHeight - deck - 28);
  }
  function settleCap() { placeCap(); measureCap(); placeCap(); }

  /* widest of some strings in em of an element's font (nothing is drawn) */
  function emWidth(node, texts) {
    try {
      var cs = window.getComputedStyle(node);
      meter = meter || document.createElement('canvas').getContext('2d');
      meter.font = (cs.fontWeight || '300') + ' 100px ' + cs.fontFamily;
      var w = 0;
      texts.forEach(function (t) { w = Math.max(w, meter.measureText(t).width); });
      return w / 100;
    } catch (e) { return 0; }
  }

  function measure() {
    vw = el.clientWidth || window.innerWidth || 1;
    vh = el.clientHeight || window.innerHeight || 1;
    var cs = window.getComputedStyle(el);
    padStart = parseFloat(cs.paddingInlineStart) || parseFloat(cs.paddingRight) || 0;
    padEnd = parseFloat(cs.paddingInlineEnd) || parseFloat(cs.paddingLeft) || 0;
    top0 = parseFloat(cs.paddingTop) || 0;
    bot0 = parseFloat(cs.paddingBottom) || 0;
    var t = emWidth(title, String(K.headline || '').split(/\s+/)), nm = emWidth(nameEl, FORMS.map(function (f) { return f.label; }));
    var sm = sayLines.length ? emWidth(sayEl, sayLines) : 0;
    if (t > 0.5) titleEm = t * 1.04;
    if (nm > 0.5) nameEm = nm * 1.04;
    if (sm > 2) sayEm = sm * 1.03;
    setVar('--sk-tem', titleEm.toFixed(3));
    setVar('--sk-nem', nameEm.toFixed(3));
    setVar('--sk-sem', sayEm.toFixed(3));
  }

  /* ---------- the sky story ---------- */
  /* a formation further away is a longer flight: the drones pass through the ones in between */
  function travelTime(d) { return CHOOSE * (d < 1 ? Math.max(0.5, d) : 1 + 0.34 * (d - 1)); }

  /* q seconds into the story: where the drones are, which travel is under way, whether it is over */
  function storyAt(q, calm) {
    if (q < story.lead) return { step: R.lerp(story.from, 0, R.ease.inOut(q / story.lead)), travel: null, done: false };
    var p = q - story.lead + story.skip, k = Math.min(N - 1, Math.floor(p / SEG)), u = p - k * SEG;
    if (k >= N - 1) return { step: N - 1, travel: null, done: u >= HOLD };
    if (u <= HOLD) return { step: k, travel: null, done: false };
    u = (u - HOLD) / TRAVEL;
    return { step: k + (calm ? (u > 0.5 ? 1 : 0) : R.ease.inOut(u)), travel: k, done: false };
  }

  function haltStory() { story.on = false; story.live = false; story.stopAt = null; story.q = 0; story.lead = 0; story.skip = 0; }
  function playing() { return story.on && story.stopAt == null; }

  function startStory(byUser) {
    var now = R.ticker.time;
    tw = null;
    if (story.live && story.q > 0) story.t0 = now - story.q;        /* carry on from where it was paused */
    else {
      /* from the top: fly back to the first formation if need be, then hold it */
      var far = Math.abs(step);
      story.lead = far > 0.01 && !still() ? travelTime(far) : 0;
      story.from = step;
      if (!story.lead) step = 0;
      story.skip = byUser && far <= 0.01 ? HOLD - 1.1 : 0;          /* already there: do not make the viewer wait */
      story.t0 = now; story.q = 0; story.said = -1;
      if (byUser && R.Audio) R.Audio.play('rise');
    }
    story.stopAt = null; story.live = true; story.on = true;
    paintPlay();
  }

  function pauseStory() {
    if (!story.on) return;
    var q = R.ticker.time - story.t0, p = q - story.lead + story.skip, k = Math.floor(p / SEG), u = p - k * SEG, land = null;
    if (!still()) {                                                  /* drones in flight land first, then it rests */
      if (q < story.lead) land = story.lead;
      else if (k < N - 1 && u > HOLD) land = story.lead - story.skip + (k + 1) * SEG;
    }
    if (land != null) story.stopAt = land; else { story.on = false; story.q = q; }
    paintPlay();
  }

  function togglePlay() {
    if (beat !== 2) return;
    if (playing()) pauseStory();
    else if (story.on) { story.stopAt = null; paintPlay(); }         /* changed their mind while it was landing */
    else startStory(true);
  }

  /* a formation was picked: fly there */
  function choose(i, byUser) {
    i = R.clamp(i, 0, N - 1);
    var far = Math.abs(i - step);
    haltStory();
    form = i;
    if (still() || far < 0.001) { step = i; tw = null; }
    else tw = { from: step, to: i, t0: R.ticker.time, dur: travelTime(far) };
    if (byUser && far > 0.001 && R.Audio) R.Audio.play('drone');
    paintPlay();
    paintForm(false);
  }

  function runStep(time) {
    if (tw) {
      var u = tw.dur > 0 ? (time - tw.t0) / tw.dur : 1;
      if (u >= 1 || still()) { step = tw.to; tw = null; }
      else step = R.lerp(tw.from, tw.to, R.ease.inOut(R.clamp01(u)));
      return;
    }
    if (!story.on) return;
    var q = time - story.t0, landed = story.stopAt != null && q >= story.stopAt;
    if (landed) q = story.stopAt;
    var r = storyAt(q, R.prefs.reducedMotion);
    step = r.step;
    story.q = q;
    if (r.travel != null && r.travel !== story.said) { story.said = r.travel; if (R.Audio) R.Audio.play('drone'); }
    if (r.done) { haltStory(); paintPlay(); }
    else if (landed) { story.on = false; story.stopAt = null; paintPlay(); }
  }

  /* the formation the chips and the caption name: the one being flown to, not every one passed on the way */
  function target() {
    if (tw) return tw.to;
    if (story.on && R.ticker.time - story.t0 < story.lead) return 0;
    return R.clamp(Math.round(step), 0, N - 1);
  }

  function paintForm(force) {
    var k = target();
    if (k === shown && !force) return;
    var first = force || shown < 0;
    shown = k; form = k;
    formChips.set(FORMS[k].key);
    capIdx.textContent = R.arDigits(k + 1) + ' ' + ((C.ui && C.ui.of) || '/') + ' ' + R.arDigits(N);
    window.clearTimeout(swapTimer);
    if (first || still()) { cap.classList.remove('is-swapping'); nameEl.textContent = FORMS[k].label; return; }
    cap.classList.add('is-swapping');
    swapTimer = window.setTimeout(function () { nameEl.textContent = FORMS[shown].label; cap.classList.remove('is-swapping'); }, 260);
  }

  function paintNum(v) { if (v !== numShown) { numShown = v; numEl.textContent = R.arDigits(v); } }

  function setCount(n, byUser) {
    if (COUNTS.indexOf(n) < 0 || n === count) return;
    count = n;
    countChips.set(String(n));
    if (still() || numShown < 0) { roll = null; paintNum(n); }
    else roll = { from: numShown, to: n, t0: R.ticker.time };
    if (byUser && R.Audio) R.Audio.play('tick');
  }

  function paintPlay() {
    var on = playing();
    playBtn.setAttribute('data-on', on ? '1' : '0');
    playBtn.setAttribute('aria-label', on ? C.ui.pause : K.play);
    if (playIcon.getAttribute('data-icon') !== (on ? 'pause' : 'play')) {
      playIcon.setAttribute('data-icon', on ? 'pause' : 'play');
      playIcon.innerHTML = icon(on ? 'pause' : 'play');
    }
  }

  /* ---------- the two beats ---------- */
  function hide(node, off) {
    if (off) { node.setAttribute('inert', ''); node.setAttribute('aria-hidden', 'true'); }
    else { node.removeAttribute('inert'); node.removeAttribute('aria-hidden'); }
  }
  function focusOn(node) { try { node.focus({ preventScroll: true }); } catch (e) { node.focus(); } }

  function showPhoto(how) {
    var s = App.still, mine = seq, moving = !!how.lift && !still();
    App.setBackdrop('still');
    App.setScrim('none');
    placeType(false);
    var opts = { fit: 'auto', band: BAND, view: moving ? LOW : FULL, overlays: [twinkle, thread] };
    if (how.cut) opts.cut = true; else opts.seconds = 1.1;
    /* arriving: the oryx is drawn before the viewer's eyes. Coming back from the live sky, or out
       of the launch's own footage, it is already there, and the still is the right picture. */
    if (how.lift && !R.prefs.reducedMotion) opts.clip = 9;
    App.showStill(2, opts).then(function () {
      if (!s || !active || seq !== mine || beat !== 1) return;
      if (!moving) { placeType(true); return; }
      s.tweenView(FULL, LIFT, 'inOut').then(function () {
        if (active && seq === mine && beat === 1) placeType(true);
      });
    });
  }

  function showLive() {
    var mq = m();
    App.setBackdrop('maquette');
    App.setScrim('none');
    if (mq) { mq.setShot(null); mq.ease = modelEase(R.ticker.time); mq.setSky({ step: step, count: count }); }
    roll = null;
    paintForm(true);
    paintNum(count);
    countChips.set(String(count));
    paintPlay();
    settleCap();
  }

  function showBeat(b, how) {
    var at = document.activeElement, inOld = !!(at && (b === 2 ? photo : live).contains(at));
    beat = b; seq++;
    /* the type waits for the camera only when the chapter is arrived at; set before anything is measured */
    el.classList.toggle('is-arriving', b === 1 && !!(how && how.lift) && !still());
    el.classList.toggle('is-opening', b === 1 && !!(how && how.open) && !still());      /* no camera move: the type only waits for the dissolve */
    el.setAttribute('data-beat', String(b));
    hide(photo, b !== 1); hide(live, b !== 2);
    if (b === 1) showPhoto(how || {}); else showLive();
    if (inOld) focusOn(b === 2 ? playBtn : exploreBtn);
  }

  function toLive() {
    if (!m() || beat === 2) return false;
    showBeat(2);
    return true;
  }

  function toPhoto() {
    if (beat === 1) return false;
    choose(HERO, false);          /* the drones fly back to the oryx while the photograph of it returns */
    showBeat(1, {});
    return true;
  }

  /* a click or a key press is the only place where sound may be woken */
  function gesture() { if (R.Audio && !R.Audio.unlocked) { R.Audio.unlock(); if (App.paintSound) App.paintSound(); } }

  /* ---------- build ---------- */
  R.App.register({
    id: 'sky',
    backdrop: 'still',
    scrim: 'none',
    scene: 'sky',

    mount: function (section) {
      el = section;
      el.setAttribute('data-beat', '1');
      el.setAttribute('data-lay', 'side');

      /* beat 1: headline, the narrator's line, one gold button */
      title = R.el('h2', { class: 'h-1 sk-title rise' }, [K.headline]);
      sayEl = R.el('p', { class: 'say say--s sk-say' });
      /* the headline is the narrator's first sentence, so the line under it carries on from there */
      var parts = R.ui.parts(K.skyShot) || [];
      if (parts.length > 1 && parts[0].indexOf(K.headline) >= 0) parts = parts.slice(1);
      var line = parts.join(' ');
      if (line) {
        R.ui.words(sayEl, line, 0);
        /* the narrator pauses between the two sentences: so do the words, and on a wide screen each sentence has its own line */
        var spans = sayEl.querySelectorAll('span'), at = 0, total = 0;
        parts.forEach(function (p) { total += p.split(/\s+/).filter(Boolean).length; });
        if (parts.length > 1 && total === spans.length) {
          parts.forEach(function (p, pi) {
            var c = p.split(/\s+/).filter(Boolean).length, j;
            if (pi) sayEl.insertBefore(document.createElement('br'), spans[at]);
            for (j = 0; j < c; j++) spans[at + j].style.setProperty('--i', at + j + pi * 6);
            at += c;
          });
          sayLines = parts;
        } else {
          /* one sentence: it will wrap by itself into two lines of about half its length */
          var half = line.split(/\s+/).filter(Boolean);
          sayLines = [half.slice(0, Math.ceil(half.length * 0.6)).join(' ')];
        }
      } else sayEl.hidden = true;
      exploreBtn = R.el('button', { class: 'btn btn--gold btn--big sk-explore rise', type: 'button', onclick: function () { gesture(); toLive(); } }, [K.explore]);
      photo = R.el('div', { class: 'sk-beat sk-photo' }, [title, sayEl, exploreBtn]);

      /* beat 2: a caption for the sky, and a quiet deck of controls */
      capIdx = R.el('span', { class: 'num sk-idx' });
      nameEl = R.el('p', { class: 'sk-name', 'aria-live': 'polite' });
      numEl = R.el('b', { class: 'num' });
      cap = R.el('div', { class: 'sk-cap rise', 'data-at': 'side' }, [
        R.el('p', { class: 'tag sk-tag' }, [R.el('span', null, [K.formationsLabel]), capIdx]),
        nameEl,
        R.el('p', { class: 'sk-count' }, [numEl, R.el('span', null, [K.dronesWord])])
      ]);

      playIcon = R.el('span', { class: 'sk-play-icon', 'aria-hidden': 'true' });
      playBtn = R.el('button', { class: 'btn btn--accent sk-play', type: 'button', onclick: function () { gesture(); togglePlay(); } }, [
        playIcon,
        R.el('span', { class: 'sk-play-text', 'aria-hidden': 'true' }, [R.el('span', null, [K.play]), R.el('span', null, [C.ui.pause])])
      ]);
      formChips = R.ui.chips({
        label: K.formationsLabel, items: FORMS, value: FORMS[form] ? FORMS[form].key : null,
        onChange: function (key, i) { gesture(); choose(i, true); }
      });
      formChips.el.classList.add('sk-forms');
      countChips = R.ui.chips({
        small: true, label: K.countsLabel, value: String(count),
        items: (K.counts || []).map(function (c) { return { key: String(c.n), label: R.arDigits(c.label) }; }),
        onChange: function (key) { setCount(+key, true); }
      });
      backBtn = R.el('button', { class: 'btn sk-back', type: 'button', 'aria-label': K.backToPhoto, onclick: function () { toPhoto(); } });
      backBtn.innerHTML = icon('prev');
      backBtn.appendChild(R.el('span', null, [K.backToPhoto]));

      /* two quiet groups, low, that leave the middle of the frame, where the trunk stands, free */
      formsEl = R.el('div', { class: 'sk-side sk-side--forms rise' }, [
        playBtn, formChips.el,
        R.el('p', { class: 'note sk-fallback' }, [K.fallback])
      ]);
      countsEl = R.el('div', { class: 'sk-side sk-side--counts rise' }, [
        R.el('div', { class: 'sk-counts' }, [R.el('span', { class: 'sk-lab', 'aria-hidden': 'true' }, [K.countsLabel]), countChips.el]),
        R.el('div', { class: 'sk-foot' }, [R.el('p', { class: 'note sk-countnote' }, [K.countNote]), backBtn])
      ]);
      live = R.el('div', { class: 'sk-beat sk-live' }, [cap, formsEl, countsEl]);

      [R.el('div', { class: 'sk-shade', 'aria-hidden': 'true' }), photo, live].forEach(function (n) { el.appendChild(n); });
      hide(photo, false); hide(live, true);
      buildLight();
      paintPlay();
      paintNum(count);
      if (App.ref) new window.Image().src = App.ref(2);          /* warm the cache for the photograph */
      /* the film covers the sky: the story does not run on, or sound, behind it */
      if (R.on) R.on('film:open', function () { if (active && playing()) pauseStory(); });
      /* Which backdrop was up before a chapter change. A neighbour may swap its own while it is up
         (the launch can be watched as footage), so the backdrop it declares does not say whether
         the picture canvas is already showing. The observer is told after the change, so on enter
         this still holds what the viewer was looking at. */
      try {
        backdropSeen = document.body.getAttribute('data-backdrop');
        new window.MutationObserver(function () { backdropSeen = document.body.getAttribute('data-backdrop'); })
          .observe(document.body, { attributes: true, attributeFilter: ['data-backdrop'] });
      } catch (e) { backdropSeen = null; }
      ready = true;
    },

    enter: function (info) {
      if (!ready) return;                           /* the chapter could not be built: leave the frame to the shell */
      active = true;
      /* the type is held until the first frame after the measurements below, so that it rises on a
         deep link exactly as it does when the chapter is arrived at from its neighbour */
      started = false; el.classList.remove('sk-go');
      var mq = m(), handoff = !!App.skyHandoff, prev = info && info.from ? App.defs[info.from] : null;
      /* the launch, watched as footage, has already lifted the eyes: the photograph then opens whole */
      var lifted = !!App.skyFromFilm;
      App.skyHandoff = false; App.skyFromFilm = false;
      var wasPicture = backdropSeen != null ? backdropSeen === 'still' : !!(prev && prev.backdrop === 'still');
      var b = qBeat != null ? qBeat : handoff ? 2 : 1;
      if (b === 2 && !mq) b = 1;
      /* first thing, before anything is measured: on arrival the type waits for the camera */
      el.classList.toggle('is-arriving', b === 1 && !lifted && !still());
      el.classList.toggle('is-opening', b === 1 && lifted && !still());
      el.classList.toggle('no-model', !mq);
      el.setAttribute('data-beat', String(b));

      haltStory(); tw = null; roll = null;
      if (qCount != null) count = qCount;
      form = qForm != null ? qForm : handoff && qBeat == null ? 0 : HERO;
      step = form;
      measure();
      /* the model tilts to the sky behind the photograph too, so the step from one to the other is only a dissolve */
      settled = R.ticker.time + 1;
      if (mq) { mq.setShot(null); mq.ease = modelEase(R.ticker.time); mq.setSky({ step: step, count: count }); }
      /* dissolve from a picture; cut when the picture canvas itself is only now fading in */
      showBeat(b, { lift: !lifted, open: lifted, cut: !(prev && wasPicture && App.stillIndex >= 0) });
      if (b === 2 && handoff && qBeat == null) startStory(false);
    },

    leave: function () {
      if (!ready) return;
      active = false; seq++;
      if (tw) { step = tw.to; tw = null; } else step = R.clamp(Math.round(step), 0, N - 1);
      haltStory();
      roll = null; paintNum(count);
      window.clearTimeout(swapTimer); cap.classList.remove('is-swapping');
      paintPlay();
      el.classList.remove('is-arriving', 'is-opening', 'sk-go');
      started = false;
      var mq = m();
      if (mq) { mq.setShot(null); mq.ease = 0.6; }
    },

    step: function (dir) {
      if (!active) return false;
      if (beat === 1 && dir > 0) return toLive();
      if (beat === 2 && dir < 0) return toPhoto();
      return false;
    },

    key: function (e) {
      if (!active || beat !== 2 || (e.key !== ' ' && e.key !== 'Enter')) return false;
      var t = e.target;
      if (t && t.closest && t.closest('button, a[href], input, select, textarea, [role="slider"], [role="radio"], [contenteditable="true"]')) return false;
      gesture();
      togglePlay();
      return true;
    },

    tick: function (time) {
      if (!active) return;
      if (!started) { started = true; el.classList.add('sk-go'); }
      var mq = m();
      if (beat === 2) { if (capDirty) measureCap(); placeCap(); }   /* read first, write after */
      runStep(time);
      if (mq) {
        if (beat === 2) mq.ease = modelEase(time);
        mq.setSky({ step: step, count: count });
      }
      if (beat !== 2) return;
      paintForm(false);
      if (roll) {
        var u = (time - roll.t0) / 0.6;
        if (u >= 1 || still()) { paintNum(roll.to); roll = null; }
        else paintNum(Math.round(R.lerp(roll.from, roll.to, R.ease.out(R.clamp01(u)))));
      }
    },

    resize: function () {
      if (!ready) return;
      measure();
      placeType(false);
      if (beat === 2) settleCap();
    }
  });
})();
