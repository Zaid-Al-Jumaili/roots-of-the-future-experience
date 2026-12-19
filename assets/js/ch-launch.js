/* Roots of the Future · chapter 4: the launch
   The viewer does what the guest of honour will do: carries the golden seed to the circle on
   the black glass. Then the 60-second signature cue answers.

   The cue can be seen two ways:
   - video: the supplied footage (shots 6, 7 and 9 in Zaid/media), started by the seed. The
     picture is the console seen over the guest of honour's shoulder. The seed that already
     lies on the glass in that footage is painted out until the viewer has placed theirs.
   - model: the live light model, which the scrubber walks through second by second.
   The footage is used when it is there and can play; without it the chapter runs on the model
   alone. Taking hold of the scrubber always goes to the model: footage cannot be scrubbed
   smoothly, the model can.

   This is a picture of the idea only. It sends nothing to any show equipment.

   States: ready → flying → playing ⇄ paused → ended → handoff (model only: 60–75 s, then the sky chapter).
   Test hooks: ?cue=35 holds the cue at second 35 on the model (use with #launch);
               add &look=film to hold the footage at that second instead. */
(function () {
  'use strict';
  var R = window.Roots, C = R.copy, App = R.App, L = C.launch;

  var CUE_IDLE = 3.2, CUE_DROP = 6.4, CUE_END = 60, CUE_HANDOFF = 75;
  var SPEEDS = { fast: 2.4, real: 1 };
  /* one-shot sounds as the playhead passes these seconds */
  var SOUNDS = [[7, 'ring'], [10, 'roots'], [15, 'pulse'], [22.5, 'rise'], [28, 'ignite'], [35, 'bloom'], [45.5, 'rise']];
  /* the seed in Zaid/refs/4.png (image pixels), used when the traced outline is not available */
  var SEED_FALLBACK = [[359, 200], [366, 183], [385, 171], [410, 165], [440, 164], [468, 170], [495, 184], [518, 205], [535, 228],
    [545, 251], [536, 262], [510, 267], [480, 268], [450, 266], [420, 258], [392, 245], [372, 228], [361, 212]];

  /* The footage of the cue, in the order it plays. Each part: the film shot, the still that
     stands in for it, the second of the clip it starts from, and pairs of
     [second of the clip, second of the cue] that tie the picture to the cue's clock
     (read off the clips: roots leave the seed at 4.1 s of shot 6; in shot 7 the light reaches
     the trunk at 3.8 s, the crown at 5.8 s and the screens turn green from 7.4 s). */
  var FILM = [
    { shot: 6, still: 1, from: 3.3, map: [[3.3, 6.4], [4.1, 10], [10.04, 15]] },
    { shot: 7, still: 1, from: 0, map: [[0, 15], [3.8, 22], [5.8, 28], [7.4, 35], [10.04, 45]] },
    { shot: 9, still: 2, from: 0, map: [[0, 45], [10.04, 60]] }
  ];
  /* where the seed lies on the glass in shot 6, in the 832 x 466 space of the stills */
  var SEED_AT = [426.8, 351.2];

  var el, head, seed, seedImg, target, arc, arcPath, deck, beatEl, beatTitle, beatLine, clock, playBtn, scrub, strip, endRow, speedChips, viewChips;
  var state = 'ready', cue = CUE_IDLE, speed = SPEEDS.fast, beatIndex = -1, soundsDone = {};
  var rest = { x: 0, y: 0 }, pos = { x: 0, y: 0, k: 1 }, tgt = { x: 0, y: 0, r: 60, k: 0.3 }, vw = 1, vh = 1, seedW = 150;
  var drag = null, fly = null, active = false, swapTimer = 0;
  var forced = R.params.has('cue') ? parseFloat(R.params.get('cue')) : null;
  var view = 'model';                     /* what the cue is seen through: 'film' or 'model' */
  var part = -1, filmToken = 0, partUp = -1, filmWaiting = false;
  var cover = 1, coverTo = 1;             /* how much of the footage's own seed is painted out */

  function m() { return App.maquette; }
  function pic() { return App.still; }
  function sec(v) { return R.arDigits(Math.floor(v)) + ' ' + L.secondsUnit; }

  /* ----- the footage ----- */
  function canFilm() { return !!(pic() && pic().playClip && App.clip && App.clip(FILM[0].shot)); }

  /* the second of the cue that a second of a clip stands for */
  function cueOf(p, t) {
    var mp = p.map;
    if (t <= mp[0][0]) return mp[0][1];
    for (var i = 1; i < mp.length; i++) if (t <= mp[i][0]) return R.lerp(mp[i - 1][1], mp[i][1], (t - mp[i - 1][0]) / (mp[i][0] - mp[i - 1][0]));
    return mp[mp.length - 1][1];
  }
  /* and back: which part, and which second of its clip, shows a second of the cue */
  function placeOf(v) {
    for (var i = FILM.length - 1; i >= 0; i--) {
      var mp = FILM[i].map;
      if (v >= mp[0][1] || i === 0) {
        for (var k = 1; k < mp.length; k++) {
          if (v <= mp[k][1]) return { part: i, t: R.lerp(mp[k - 1][0], mp[k][0], R.clamp01((v - mp[k - 1][1]) / (mp[k][1] - mp[k - 1][1]))) };
        }
        return { part: i, t: mp[mp.length - 1][0] };
      }
    }
    return { part: 0, t: FILM[0].from };
  }

  /* shot 6 already has the seed on the glass: a patch of the glass's own dark hides it until ours lands */
  function mend(g, to, time, s) {
    if (cover <= 0.004) return;
    var c = to(SEED_AT), rx = 50 * s, ry = 27 * s;
    g.translate(c[0], c[1]); g.scale(1, ry / rx);
    var gr = g.createRadialGradient(0, 0, rx * 0.42, 0, 0, rx);
    gr.addColorStop(0, 'rgba(5,4,6,' + cover.toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(5,4,6,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
  }

  /* put a part of the footage on the picture. o: { from, armed, seconds, cut } */
  function showPart(i, o) {
    o = o || {};
    var p = FILM[i], token = ++filmToken;
    part = i;
    return App.showStill(p.still, {
      fit: 'auto', again: true, cut: !!o.cut, seconds: o.seconds == null ? 0.5 : o.seconds, mend: i === 0 ? mend : null,
      clip: {
        shot: p.shot, from: o.from == null ? p.from : o.from, armed: !!o.armed, force: true, wait: 4,
        onstate: function (st) {
          if (token !== filmToken) return;
          if (st === 'held') partEnded(i);
          else if (st === 'failed') filmFailed();
        }
      }
    }).then(function () {
      if (token !== filmToken) return;
      var info = pic().clipInfo();
      if (!info || info.state === 'failed') filmFailed(); else partUp = token;
    });
  }

  function partEnded(i) {
    if (view !== 'film' || part !== i || !active) return;
    if (i < FILM.length - 1) {
      showPart(i + 1, { seconds: 0.5 });
      if (FILM[i + 2]) App.preloadClip({ shot: FILM[i + 2].shot, force: true });
    } else {
      var before = cue;
      setCue(CUE_END); sounds(before, CUE_END);
      if (state === 'playing') setState('ended');
    }
  }

  /* the footage is not there, or stopped being playable: carry on with the model, from the same second */
  function filmFailed() {
    filmToken++; part = -1; partUp = -1; filmWaiting = false;
    if (viewChips) viewChips.el.hidden = true;
    if (view === 'film') { setView('model'); if (state === 'ready' || state === 'flying') layout(); }
  }

  function setView(v) {
    view = v;
    if (el) el.setAttribute('data-view', v);
    if (viewChips) viewChips.set(v);
    if (active) App.setBackdrop(v === 'film' ? 'still' : 'maquette');
  }

  /* bring the first frame up behind the model, with its seed painted out; tick() shows it once it is there */
  function armFilm(dissolve) {
    var ok = canFilm();
    if (viewChips) viewChips.el.hidden = !ok;
    if (!ok) { filmWaiting = false; return; }
    cover = coverTo = 1;
    filmWaiting = true;
    showPart(0, dissolve ? { armed: true, seconds: 0.7 } : { armed: true, cut: true });
  }

  /* show a second of the cue in the footage, playing on from there or standing still */
  function seekFilm(v, play) {
    v = R.clamp(v, CUE_DROP, CUE_END);
    var at = placeOf(v);
    soundsDone = {};
    cover = coverTo = 0; filmWaiting = false;
    setView('film');
    setCue(v);
    setState(play ? 'playing' : 'paused');
    showPart(at.part, { from: at.t, armed: !play, seconds: 0.45 });
    if (FILM[at.part + 1]) App.preloadClip({ shot: FILM[at.part + 1].shot, force: true });
  }

  function toModel() {
    if (view !== 'film') return;
    if (pic().holdClip) pic().holdClip(true);          /* the frame stands while the model fades in over it */
    filmWaiting = false;
    setView('model');
    setCue(cue);
  }

  /* ----- the seed: a real picture of it, cut out of the concept render ----- */
  function dressSeed() {
    var pts = SEED_FALLBACK;
    try {
      var traced = R.shapes && R.shapes.stills && R.shapes.stills[4] && R.shapes.stills[4].seedOutline;
      if (traced && traced.length >= 8) pts = traced;
    } catch (e) { /* keep the fallback */ }
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    var w = x1 - x0, h = y1 - y0;
    seedImg.style.aspectRatio = w + ' / ' + h;
    seedImg.style.backgroundImage = 'url("' + App.ref(4) + '")';
    seedImg.style.backgroundSize = (832 / w * 100) + '% ' + (466 / h * 100) + '%';
    seedImg.style.backgroundPosition = (x0 / (832 - w) * 100) + '% ' + (y0 / (466 - h) * 100) + '%';
    seedImg.style.clipPath = 'polygon(' + pts.map(function (p) {
      return ((p[0] - x0) / w * 100).toFixed(2) + '% ' + ((p[1] - y0) / h * 100).toFixed(2) + '%';
    }).join(',') + ')';
  }

  function layout() {
    vw = el.clientWidth; vh = el.clientHeight;
    seedW = R.clamp(Math.min(vw * 0.13, vh * 0.26), 96, 230);
    seed.style.width = seedW + 'px';
    var portrait = vh > vw * 1.1;
    /* the seed waits on the reading side (right), low, within reach of a thumb */
    rest = portrait ? { x: vw * 0.72, y: vh * 0.7 } : { x: vw * 0.8, y: vh * 0.66 };
    if (state === 'ready' && !drag) { pos.x = rest.x; pos.y = rest.y; pos.k = 1; }
    findTarget();
    place();
  }

  function findTarget() {
    var found = false;
    if (view === 'film') {
      /* the circle is where the seed lies in the footage */
      var p = pic() && pic().toCss(SEED_AT[0], SEED_AT[1]);
      if (p && isFinite(p.x) && isFinite(p.y)) {
        var pw = 832 * p.s;
        tgt.x = p.x; tgt.y = p.y;
        tgt.r = R.clamp(pw * 0.048, 24, Math.min(vw, vh) * 0.16);
        tgt.k = R.clamp(pw * 0.043 / seedW, 0.1, 0.6);          /* the size of the footage's own seed */
        found = true;
      }
    }
    if (!found) {
      var a = null, mq = m();
      if (mq && mq.anchors) { try { a = mq.anchors(); } catch (e) { a = null; } }
      var c = a && a.console;
      if (c && isFinite(c.x) && isFinite(c.y) && c.x > vw * 0.08 && c.x < vw * 0.92 && c.y > vh * 0.25 && c.y < vh * 0.9) {
        tgt.x = c.x; tgt.y = c.y;
        tgt.r = R.clamp((c.s || 120) * 0.2, 30, Math.min(vw, vh) * 0.16);   /* a little wider than the rings drawn on the glass */
      } else {
        tgt.x = vw * 0.5; tgt.y = vh * 0.62; tgt.r = R.clamp(Math.min(vw, vh) * 0.09, 40, 110);
      }
      tgt.k = R.clamp((tgt.r * 0.62) / seedW, 0.12, 0.6);
    }
    target.style.transform = 'translate(' + tgt.x.toFixed(1) + 'px,' + tgt.y.toFixed(1) + 'px)';
    target.style.setProperty('--tr', tgt.r.toFixed(1) + 'px');
    if (state === 'ready') {
      var mx = (rest.x + tgt.x) / 2, my = Math.min(rest.y, tgt.y) - vh * 0.16;
      arcPath.setAttribute('d', 'M' + rest.x.toFixed(1) + ' ' + (rest.y - seedW * 0.2).toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + tgt.x.toFixed(1) + ' ' + (tgt.y - tgt.r * 0.5).toFixed(1));
    }
  }

  function place() {
    seed.style.transform = 'translate(' + pos.x.toFixed(1) + 'px,' + pos.y.toFixed(1) + 'px) translate(-50%,-50%) scale(' + pos.k.toFixed(3) + ')';
  }

  function near() { return Math.hypot(pos.x - tgt.x, (pos.y - tgt.y) * 1.6) < tgt.r * 1.5 + seedW * 0.2; }

  /* ----- states ----- */
  function setState(s) {
    state = s;
    el.setAttribute('data-state', s);
    var playing = s === 'playing' || s === 'handoff';
    playBtn.innerHTML = playing ? R.icons.pause : R.icons.play;
    playBtn.setAttribute('aria-label', playing ? C.ui.pause : C.ui.play);   /* "replay" is the other button's name: that one hands the seed back */
    seed.tabIndex = s === 'ready' ? 0 : -1;
    seed.setAttribute('aria-hidden', s === 'ready' ? 'false' : 'true');
    deck.setAttribute('aria-hidden', s === 'ready' || s === 'flying' ? 'true' : 'false');
  }

  function setCue(v, fromUser) {
    cue = R.clamp(v, 0, CUE_HANDOFF);
    var mq = m();
    if (mq) mq.setCue(cue);                       /* the model keeps step even while the footage is up */
    var shown = Math.min(cue, CUE_END);
    if (!fromUser) scrub.set(shown);
    clock.textContent = sec(shown);
    if (R.Audio) R.Audio.setIntensity(R.clamp01((cue - 7) / 38));
    var bi = -1;
    for (var i = 0; i < L.beats.length; i++) if (shown >= L.beats[i].from && (shown < L.beats[i].to || i === L.beats.length - 1)) bi = i;
    if (bi !== beatIndex) showBeat(bi);
  }

  function showBeat(i) {
    beatIndex = i;
    var b = L.beats[i]; if (!b) return;
    Array.prototype.forEach.call(strip.children, function (c, k) { c.classList.toggle('is-on', k === i); c.classList.toggle('is-past', k < i); });
    window.clearTimeout(swapTimer);
    if (R.prefs.reducedMotion || R.frozenTime != null) { beatTitle.textContent = b.title; beatLine.textContent = b.line; return; }
    beatEl.classList.add('is-swapping');
    swapTimer = window.setTimeout(function () { beatTitle.textContent = b.title; beatLine.textContent = b.line; beatEl.classList.remove('is-swapping'); }, 260);
  }

  function sounds(from, to) {
    if (!R.Audio) return;
    SOUNDS.forEach(function (s) { if (from < s[0] && to >= s[0] && !soundsDone[s[0]]) { soundsDone[s[0]] = true; R.Audio.play(s[1]); } });
  }

  function drop() {
    if (state !== 'ready' && state !== 'flying') return;
    fly = null; drag = null;
    pos.x = tgt.x; pos.y = tgt.y; pos.k = tgt.k; place();
    soundsDone = {};
    if (R.Audio) { R.Audio.unlock(); R.Audio.play('seed'); App.paintSound(); }
    filmWaiting = false;
    setCue(CUE_DROP);
    setState('playing');
    if (view === 'film') {
      /* our seed fades into the one in the footage, and the footage answers */
      coverTo = 0;
      pic().playClip();
      App.preloadClip({ shot: FILM[1].shot, force: true });
    }
    try { playBtn.focus({ preventScroll: true }); } catch (e) { /* not focusable yet */ }
  }

  function flyToTarget() {
    if (state !== 'ready') return;
    if (R.Audio) R.Audio.unlock();
    if (R.prefs.reducedMotion || R.frozenTime != null) { drop(); return; }
    setState('flying');
    fly = { t: 0, x: pos.x, y: pos.y, k: pos.k };
  }

  function reset() {
    fly = null; drag = null; soundsDone = {};
    pos.x = rest.x; pos.y = rest.y; pos.k = 1;
    setState('ready');
    setCue(CUE_IDLE);
    place();
  }

  /* back to the seed in the hand */
  function again() {
    var wasFilm = view === 'film';
    reset();
    if (wasFilm && canFilm()) { cover = coverTo = 1; filmWaiting = false; showPart(0, { armed: true, seconds: 0.7 }); }
    else armFilm(false);
    layout();
  }

  function replayFilm() {
    soundsDone = {};
    cover = coverTo = 0;
    setCue(CUE_DROP);
    setState('playing');
    showPart(0, { seconds: 0.6 });
    App.preloadClip({ shot: FILM[1].shot, force: true });
  }

  function togglePlay() {
    var film = view === 'film';
    if (state === 'playing') { setState('paused'); if (film) pic().holdClip(true); }
    else if (state === 'paused') {
      if (film && cue >= CUE_END - 0.05) { replayFilm(); return; }
      if (film) { pic().holdClip(false); pic().playClip(); }
      setState(!film && cue > CUE_END ? 'handoff' : 'playing');   /* paused on the way up to the sky: carry on up */
    }
    else if (state === 'ended') { soundsDone = {}; if (film) replayFilm(); else { setCue(CUE_DROP); setState('playing'); } }
    else if (state === 'handoff') setState('paused');
  }

  function toSky() {
    if (view === 'film') { App.skyHandoff = false; App.skyFromFilm = true; App.go('sky'); return; }   /* the footage has already looked up */
    if (R.prefs.reducedMotion || !m()) { App.skyHandoff = true; App.go('sky'); return; }
    if (cue < CUE_END) setCue(CUE_END);
    setState('handoff');
  }

  function chooseView(k) {
    if (k === view) return;
    if (k === 'model') { toModel(); return; }
    if (state === 'ready' || state === 'flying' || !canFilm()) { viewChips.set(view); return; }
    var ended = state === 'ended' || state === 'handoff';
    seekFilm(Math.min(cue, CUE_END), state === 'playing');
    if (ended) setState('ended');
  }

  /* ----- build ----- */
  R.App.register({
    id: 'launch',
    backdrop: 'maquette',
    scrim: 'edges',
    scene: 'launch',

    mount: function (section) {
      el = section;
      el.setAttribute('data-view', view);
      head = R.el('div', { class: 'ch-head la-head' }, [
        R.el('h2', { class: 'h-1 rise', style: '--i:0' }, [L.headline]),
        R.el('p', { class: 'lede rise', style: '--i:1' }, [L.hint])
      ]);

      arcPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      arc = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      arc.setAttribute('class', 'la-arc'); arc.setAttribute('aria-hidden', 'true');
      arc.appendChild(arcPath);

      target = R.el('div', { class: 'la-target', 'aria-hidden': 'true' }, [R.el('i'), R.el('span', null, [L.target])]);

      seedImg = R.el('i', { class: 'la-seed-img' });
      seed = R.el('button', { class: 'la-seed', type: 'button', 'aria-label': L.seedLabel, 'data-nogesture': '' }, [seedImg]);
      dressSeed();

      seed.addEventListener('pointerdown', function (e) {
        if (state !== 'ready' || (e.button != null && e.button > 0)) return;
        drag = { id: e.pointerId, dx: pos.x - e.clientX, dy: pos.y - e.clientY, x0: e.clientX, y0: e.clientY, moved: false };
        try { seed.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
        el.classList.add('is-dragging');
        if (R.Audio) R.Audio.unlock();
        e.preventDefault();
      });
      seed.addEventListener('pointermove', function (e) {
        if (!drag || e.pointerId !== drag.id) return;
        if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) drag.moved = true;
        pos.x = R.clamp(e.clientX + drag.dx, seedW * 0.3, vw - seedW * 0.3);
        pos.y = R.clamp(e.clientY + drag.dy, seedW * 0.3, vh - seedW * 0.3);
        /* the seed settles toward the size it will have on the glass as it nears the circle */
        var d = Math.hypot(pos.x - tgt.x, pos.y - tgt.y), d0 = Math.hypot(rest.x - tgt.x, rest.y - tgt.y) || 1;
        pos.k = R.lerp(tgt.k, 1, R.smooth(R.clamp01(d / d0)) * 0.85 + 0.15);
        el.classList.toggle('is-near', near());
        place();
      });
      var release = function (e) {
        if (!drag || (e.pointerId != null && e.pointerId !== drag.id)) return;
        var moved = drag.moved; drag = null;
        el.classList.remove('is-dragging'); el.classList.remove('is-near');
        if (state !== 'ready') return;
        if (!moved || near()) flyToTarget();            /* a tap, or let go over the circle */
        else fly = { t: 0, x: pos.x, y: pos.y, k: pos.k, home: true };
      };
      seed.addEventListener('pointerup', release);
      seed.addEventListener('pointercancel', release);
      seed.addEventListener('click', function (e) { if (e.detail === 0) flyToTarget(); });   /* keyboard activation */

      beatTitle = R.el('p', { class: 'beat-title' });
      beatLine = R.el('p', { class: 'beat-line' });
      beatEl = R.el('div', { class: 'beat', 'aria-live': 'polite' }, [beatTitle, beatLine]);

      playBtn = R.el('button', { class: 'btn btn--icon la-play', type: 'button', onclick: togglePlay });
      clock = R.el('span', { class: 'la-clock num', 'aria-hidden': 'true' });
      scrub = R.ui.scrubber({
        min: 0, max: CUE_END, value: 0, step: 0.25, big: 5, label: L.scrubLabel,
        marks: L.beats.slice(1).map(function (b) { return b.from; }),
        text: function (v) {
          /* spoken value: the second in words, and the beat that second belongs to */
          var b = null;
          for (var i = 0; i < L.beats.length; i++) if (v >= L.beats[i].from && (v < L.beats[i].to || i === L.beats.length - 1)) b = L.beats[i];
          return (L.secondWord ? L.secondWord + ' ' + R.arDigits(Math.floor(v)) : sec(v)) + (b ? C.ui.sep + b.title : '');
        },
        onStart: function () {
          toModel();                                    /* second by second belongs to the model */
          if (state === 'playing' || state === 'handoff' || state === 'ended') setState('paused');
        },
        onInput: function (v) {
          /* whatever lies ahead of the playhead may sound again */
          Object.keys(soundsDone).forEach(function (k) { if (k === 'handoff' || +k >= v) delete soundsDone[k]; });
          setCue(v, true);
        }
      });
      strip = R.el('div', { class: 'la-strip', 'aria-hidden': 'true' }, L.beats.map(function (b) {
        var s = R.el('button', { type: 'button', tabindex: '-1', onclick: function () {
          if (view === 'film' && canFilm()) { seekFilm(b.from + 0.01, true); return; }
          soundsDone = {}; setCue(b.from + 0.01); if (state === 'ended') setState('paused');
        } }, [b.title]);
        s.style.flexGrow = String(b.to - b.from);
        return s;
      }));

      viewChips = R.ui.chips({
        small: true, label: L.viewLabel, value: view,
        items: [{ key: 'film', label: L.viewFilm }, { key: 'model', label: L.viewModel }],
        onChange: chooseView
      });
      viewChips.el.classList.add('la-view');
      viewChips.el.hidden = true;
      speedChips = R.ui.chips({
        small: true, label: L.speedLabel, value: 'fast',
        items: [{ key: 'fast', label: L.speedFast }, { key: 'real', label: L.speedReal }],
        onChange: function (k) { speed = SPEEDS[k]; }
      });
      speedChips.el.classList.add('la-speed');
      var replay = R.el('button', { class: 'btn', type: 'button', onclick: again });
      replay.innerHTML = R.icons.replay; replay.appendChild(R.el('span', null, [L.replay]));
      var sky = R.el('button', { class: 'btn btn--gold', type: 'button', onclick: toSky }, [L.toSky]);
      endRow = R.el('div', { class: 'la-end row' }, [replay, sky]);

      deck = R.el('div', { class: 'la-deck' }, [
        beatEl,
        R.el('div', { class: 'la-transport' }, [playBtn, R.el('div', { class: 'la-line' }, [scrub.el, strip]), clock]),
        R.el('div', { class: 'la-foot' }, [R.el('div', { class: 'la-modes' }, [viewChips.el, speedChips.el]), R.el('p', { class: 'note' }, [L.simNote]), endRow])
      ]);

      [head, arc, target, seed, deck].forEach(function (n) { el.appendChild(n); });
      setState('ready');
      beatTitle.textContent = L.beats[0].title; beatLine.textContent = L.beats[0].line;
    },

    /* the chapter before this one is on screen: open the first clip, so the seed has its glass at once */
    warm: function () {
      if (forced == null && canFilm()) App.preloadClip({ shot: FILM[0].shot, from: FILM[0].from, armed: true, force: true });
    },

    enter: function () {
      active = true;
      var mq = m();
      if (mq) { mq.setShot(null); mq.ease = 0.5; }
      filmToken++; partUp = -1;                       /* whatever an earlier visit asked the picture for no longer counts */
      if (forced != null) {
        pos.x = -999;
        if (R.params.get('look') === 'film' && canFilm()) seekFilm(forced, false);
        else { setView('model'); setState('paused'); setCue(forced); }
      } else if (canFilm()) {
        /* every visit starts with the seed in the hand */
        setView('model'); reset(); armFilm(false);
      } else {
        setView('model');
        if (viewChips) viewChips.el.hidden = true;
        if (state === 'ready' || state === 'flying') reset();
        else { if (state === 'playing' || state === 'handoff') setState('paused'); setCue(Math.min(cue, CUE_END)); }
      }
      layout();
    },

    leave: function () {
      active = false;
      filmWaiting = false;
      if (state === 'playing' || state === 'handoff') setState(cue >= CUE_END ? 'ended' : 'paused');
      if (state === 'flying') reset();
      if (view === 'film' && pic() && pic().holdClip) pic().holdClip(true);   /* the next picture that is asked for lets go of it */
      if (R.Audio) R.Audio.setIntensity(0);
    },

    step: function () { return false; },

    key: function (e) {
      var onControl = e.target && e.target.closest && e.target.closest('button, summary, [role="slider"], [role="radio"]');
      if (onControl) return false;
      if (e.key === 'Enter' || e.key === ' ') {
        if (e.repeat || state === 'flying') return true;   /* a second press while the seed is in the air is not "next" */
        if (state === 'ready') { flyToTarget(); return true; }
        togglePlay(); return true;
      }
      return false;
    },

    tick: function (time, dt) {
      if (!active) return;
      /* the first frame of the footage is up behind the model: change over, unless the seed is already on its way */
      if (filmWaiting && partUp === filmToken && state === 'ready' && !drag && !fly) {
        var first = pic().clipInfo();
        if (first && first.state === 'ready') { filmWaiting = false; setView('film'); layout(); }
      }
      if (cover !== coverTo) {
        var stepBy = R.frozenTime != null || R.prefs.reducedMotion ? 1 : dt / 0.4;
        cover = coverTo > cover ? Math.min(coverTo, cover + stepBy) : Math.max(coverTo, cover - stepBy);
      }
      if (state === 'ready' || state === 'flying') findTarget();
      if (fly) {
        fly.t += dt / (fly.home ? 0.5 : 0.75);
        var t = R.ease.inOut(R.clamp01(fly.t)), to = fly.home ? { x: rest.x, y: rest.y, k: 1 } : tgt;
        pos.x = R.lerp(fly.x, to.x, t);
        pos.y = R.lerp(fly.y, to.y, t) - (fly.home ? 0 : Math.sin(t * Math.PI) * vh * 0.07);
        pos.k = R.lerp(fly.k, to.k, t);
        place();
        if (fly.t >= 1) { var home = fly.home; fly = null; if (!home) drop(); }
      }
      if (state === 'playing' && view === 'film') {
        /* the footage is the clock */
        var info = partUp === filmToken ? pic().clipInfo() : null;
        if (info && part >= 0 && (info.state === 'playing' || info.state === 'held')) {
          var was = cue, now = cueOf(FILM[part], info.time);
          if (now > was) { setCue(now); sounds(was, now); }
        }
      } else if (state === 'playing') {
        var before = cue, next = cue + dt * speed;
        if (next >= CUE_END) { setCue(CUE_END); sounds(before, CUE_END); setState('ended'); }
        else { setCue(next); sounds(before, next); }
      } else if (state === 'handoff') {
        var n2 = cue + dt * 1.6;
        if (n2 >= CUE_HANDOFF) { setCue(CUE_HANDOFF); setState('ended'); App.skyHandoff = true; App.go('sky'); }   /* the sky chapter picks the story up in the air */
        else { if (!soundsDone.handoff && R.Audio) { soundsDone.handoff = true; R.Audio.play('rise'); } setCue(n2); }
      }
    },

    resize: function () { layout(); }
  });
})();
