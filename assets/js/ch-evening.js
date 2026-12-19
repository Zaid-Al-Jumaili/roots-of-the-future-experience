/* Roots of the Future · chapter 7: the whole evening
   The 45-minute ceremony in one frame. The live light model holds its master shot of the plaza
   and one line of time runs under it: press play and the evening goes by at a minute a second,
   or drag across it and watch the stage change state, from the amber reception through the
   launch at minute 29 and the sky at minute 32 to the gold finale. It stands in for a
   running-order table.

   The picture belongs to the model. This file only tells it which minute it is
   (Maquette.setMinute) and which shot to hold (Maquette.setShot): the model's own evening
   camera, which lifts to the sky for the drones, and the master for the finale (see HOLD_FROM).
   It sends nothing to any show equipment.

   The formal opening (minutes 0 to 12: anthem, Quran, welcome, speeches) is shown in the four
   pictures Zaid supplied, in Zaid/evening; the model has no figures for those moments. The
   model keeps the minute underneath and takes the screen back at minute 12.

   States: rest (the reception, nothing touched; the headline is up) → playing ⇄ paused → ended.
   Review parameters (before the hash, with #evening):
     ?minute=<-1..45>   hold that minute, paused (-1 is the reception before the ceremony)
     &play=1            show that minute as playing; with ?t= the clock is frozen, so it stays there */
(function () {
  'use strict';
  var R = window.Roots, C = R.copy, App = R.App, E = C.evening;

  var MIN = -1, MAX = 45, STEP = 0.25;
  var RATE = 1;                                  /* minutes of the evening per second of play */
  var FAST = 7;                                  /* a drag quicker than this many minutes a second stays silent */
  var GOLD = { launch: true, drones: true };     /* the two boundaries the evening turns on: minute 29 and minute 32 */
  /* where a cue is best seen when it is held still; the others are held at their middle */
  var POSTER = { launch: 30.5, drones: 36.75, finale: 44 };
  /* sound: how full the bed is, minute by minute. Quiet for the formal opening, warmer for the
     heritage chapter, a hush before the launch, rising through the launch and the sky, full at
     the finale. Straight lines between these points. */
  var ARC = [[-1, 0.16], [0, 0.06], [4, 0.06], [5, 0.18], [12, 0.2], [13, 0.3], [16, 0.32], [17, 0.5], [21, 0.5], [22, 0.38],
    [26, 0.36], [27, 0.22], [29.6, 0.2], [30.6, 0.85], [32, 0.8], [33, 0.9], [39, 0.88], [40, 0.72], [43, 0.8], [43.4, 1], [45, 1]];
  /* camera: the model watches the evening from its master shot and lifts to the sky for the drones
     (minutes 32 to 39) and once more, for two minutes, for the willows of the finale. Here the
     master is held from this minute on: it shows the willows above the ghaf and the whole gold
     stage together, the stage is not hidden behind the caption, and at a minute a second a second
     lift would read as a nod. The model's own shot is the master from minute 40 to 43, so the
     hand-over is not seen. */
  var HOLD_FROM = 41;
  var UNSET = -9;
  /* a cue shown in a picture: where its slow push ends, in picture pixels, and the column it starts
     from (which only shows on a tall phone, where the sides are cropped) */
  var PHOTO = {
    anthem: { zoom: 1.06, fx: 836, fy: 500, from: 836 },
    quran: { zoom: 1.07, fx: 1010, fy: 490, from: 1010 },
    welcome: { zoom: 1.05, fx: 810, fy: 480, from: 810 },
    speeches: { zoom: 1.08, fx: 836, fy: 500, from: 836 }
  };
  var photoKey = null, photoAsk = 0, warm = [];

  var cues = E.cues;
  var el, head, deck, beatEl, beatTitle, beatLine, playBtn, scrub, line, ruler, segs = [], segBefore, clock, clockNum, sheet;
  var minute = MIN, playing = false, dragging = false, fast = false, cueIndex = UNSET, active = false;
  var shownMinute = null, shownBefore = null, shownRest = null, shownPlaying = null, swapTimer = 0, lastAt = 0, lastV = MIN;
  var forced = null, forcedPlay = R.params.get('play') === '1';
  if (R.params.has('minute')) { forced = parseFloat(R.params.get('minute')); forced = isFinite(forced) ? R.clamp(forced, MIN, MAX) : null; }

  function m() { return App.maquette; }
  function now() { return window.performance && window.performance.now ? window.performance.now() : Date.now(); }
  function whole(v) { return Math.floor(v + 1e-6); }

  /* -1 is the reception; 0 to 11 are the cues of the ceremony */
  function cueAt(v) {
    if (v < cues[0].from) return -1;
    for (var i = 0; i < cues.length - 1; i++) if (v < cues[i].to) return i;
    return cues.length - 1;
  }
  function arc(v) {
    for (var i = 1; i < ARC.length; i++) if (v <= ARC[i][0]) return R.remap(v, ARC[i - 1][0], ARC[i][0], ARC[i - 1][1], ARC[i][1]);
    return ARC[ARC.length - 1][1];
  }
  /* where a jump to cue i lands: its first minute while the evening is running, so the whole
     cue plays; a minute that shows it at its best while the evening is held still */
  function landing(i) {
    if (i < 0) return MIN;
    var c = cues[i];
    if (playing) return c.from;
    return POSTER[c.key] != null ? R.clamp(POSTER[c.key], c.from, c.to) : (c.from + c.to) / 2;
  }
  function shotFor(v) { return v >= HOLD_FROM ? 'master' : null; }
  function minuteLabel(v) { return E.minuteWord + ' ' + R.arDigits(whole(v)); }
  /* what a screen reader hears on the line of time: the minute and its cue when the evening is
     held or stepped; while it runs, the span of the cue, so that the line speaks once a cue and
     not once a second (the caption, a polite live region, gives the cue's name and line) */
  function valueText(v) {
    var i = cueAt(v);
    if (i < 0) return E.before.title;
    if (playing) return E.minuteWord + ' ' + R.arDigits(cues[i].from) + ' ' + E.rangeTo + ' ' + R.arDigits(cues[i].to);
    return minuteLabel(v) + (C.ui.sep || ' ') + cues[i].title;
  }

  /* ----- painting: each of these writes to the page only when its value has changed ----- */
  function paintState() {
    var rest = !playing && !dragging && minute < 0;
    if (rest !== shownRest) { shownRest = rest; el.classList.toggle('is-rest', rest); }
    if (playing !== shownPlaying) { shownPlaying = playing; el.classList.toggle('is-playing', playing); }
  }

  /* the reception has no minute: the readout steps back and the caption beside it names the moment */
  function paintClock() {
    var before = minute < 0, n = whole(minute);
    if (before !== shownBefore) { shownBefore = before; clock.classList.toggle('is-before', before); }
    if (!before && n !== shownMinute) { shownMinute = n; clockNum.textContent = R.arDigits(n); }
  }

  /* is-under-way goes on with the words of the first cue and off with those of the reception, so a
     layout that keeps the caption somewhere else once the ceremony has begun (a phone on its side)
     moves it while it is dark, never while it can be read */
  function writeCue(i) {
    var c = i < 0 ? E.before : cues[i];
    beatTitle.textContent = c.title; beatLine.textContent = c.line;
    el.classList.toggle('is-under-way', i >= 0);
    beatEl.classList.remove('is-swapping');
  }
  function showCue(i, instant) {
    cueIndex = i;
    segs.forEach(function (s, k) { s.classList.toggle('is-on', k === i); s.classList.toggle('is-past', k < i); });
    if (segBefore) segBefore.classList.toggle('is-on', i < 0);
    window.clearTimeout(swapTimer);
    if (instant || R.prefs.reducedMotion || R.frozenTime != null) { writeCue(i); return; }
    beatEl.classList.add('is-swapping');
    swapTimer = window.setTimeout(function () { writeCue(i); }, 260);
  }

  function showPhoto(i) {
    var c = i < 0 ? null : cues[i], p = c && App.still ? PHOTO[c.key] : null, key = p ? c.key : null;
    if (key === photoKey) return;
    var up = photoKey !== null && document.body.getAttribute('data-backdrop') === 'still', ask = ++photoAsk;
    photoKey = key;
    el.classList.toggle('is-photo', !!p);
    if (!p) { App.setBackdrop('maquette'); return; }
    App.showStill(key, { cut: !up, seconds: 0.5, fit: 'auto', view: { zoom: 1, fx: p.from, fy: 470 } }).then(function () {
      if (!active || ask !== photoAsk) return;      /* the evening has moved on, or the chapter is closed */
      App.setBackdrop('still');
      if (!R.prefs.reducedMotion && R.frozenTime == null) App.still.tweenView({ zoom: p.zoom, fx: p.fx, fy: p.fy }, 9, 'out');
    });
  }

  /* the one place the minute changes. o.fromScrub: the line of time already shows it;
     o.instant: no caption transition (a drag); o.quiet: no sound (a fast drag) */
  function setMinute(v, o) {
    o = o || {};
    minute = R.clamp(v, MIN, MAX);
    var mq = m();
    if (mq) { mq.setShot(shotFor(minute)); mq.setMinute(minute); }
    if (!o.fromScrub) scrub.set(minute);
    paintClock();
    var i = cueAt(minute);
    if (i !== cueIndex) {
      var first = cueIndex === UNSET;
      showCue(i, o.instant || first);
      showPhoto(i);
      if (!first && !o.quiet && R.Audio) R.Audio.play('tick');
    }
    if (R.Audio && !o.quiet) R.Audio.setIntensity(arc(minute));
    paintState();
  }

  function setPlaying(on) {
    playing = !!on;
    var name = playing ? C.ui.pause : E.play;
    playBtn.innerHTML = playing ? R.icons.pause : R.icons.play;
    playBtn.setAttribute('aria-label', name);
    playBtn.title = name;
    scrub.set(minute);                           /* what the line says of itself depends on this state: see valueText */
    paintState();
  }

  /* only ever called from a press, a click or a key, so the sound may start here */
  function wake() { if (R.Audio) { R.Audio.unlock(); App.paintSound(); } }

  function togglePlay() {
    wake();
    if (playing) { setPlaying(false); return; }
    if (minute < 0 || minute >= MAX - 1e-6) setMinute(0);     /* the ceremony starts at minute 0; from the end it starts again */
    setPlaying(true);
  }

  /* a jump, from the ruler or the keyboard; the evening keeps running if it was */
  function seek(v) { wake(); setMinute(v); }
  function jumpCue(dir) {
    var i = cueAt(minute) + dir;
    seek(i >= cues.length ? MAX : landing(Math.max(-1, i)));
  }

  /* a title that cannot fit its segment is left out rather than cut; the caption carries it.
     Measured in the heavier weight the current title is set in, so it still fits when its turn comes. */
  function fitRuler() {
    if (!ruler || !ruler.offsetParent) return;
    ruler.classList.add('is-measuring');
    var tight = segs.map(function (s) { var lab = s.firstChild; return !!lab && lab.scrollWidth > lab.clientWidth + 1; });
    ruler.classList.remove('is-measuring');
    segs.forEach(function (s, k) { s.classList.toggle('is-tight', tight[k]); });
  }

  function segment(i) {
    var c = i < 0 ? null : cues[i];
    var tip = c ? c.title + (C.ui.sep || ' ') + E.minuteWord + ' ' + R.arDigits(c.from) + ' ' + E.rangeTo + ' ' + R.arDigits(c.to) : E.before.title;
    var b = R.el('button', {
      type: 'button', tabindex: '-1', title: tip,
      class: 'ev-seg' + (c ? '' : ' ev-seg--before') + (c && GOLD[c.key] ? ' is-gold' : ''),
      onmousedown: function (e) { e.preventDefault(); },            /* focus stays on the line of time */
      onclick: function () {
        seek(landing(i));
        try { scrub.el.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
      }
    }, c ? [R.el('span', null, [c.title])] : null);
    /* its true share of the line, padding included, so every segment starts on its own boundary tick */
    b.style.width = ((c ? c.to - c.from : cues[0].from - MIN) / (MAX - MIN) * 100).toFixed(4) + '%';
    return b;
  }

  R.App.register({
    id: 'evening',
    backdrop: 'maquette',
    scrim: 'edges',
    scene: 'evening',

    mount: function (section) {
      el = section;
      head = R.el('div', { class: 'ch-head ev-head' }, [
        R.el('h2', { class: 'h-1 rise', style: '--i:0' }, [E.headline]),
        R.el('p', { class: 'lede rise', style: '--i:1' }, [E.sub])
      ]);

      beatTitle = R.el('p', { class: 'beat-title' });
      beatLine = R.el('p', { class: 'beat-line' });
      beatEl = R.el('div', { class: 'beat ev-beat', 'aria-live': 'polite' }, [beatTitle, beatLine]);

      playBtn = R.el('button', { class: 'btn btn--gold btn--icon ev-play', type: 'button', onclick: togglePlay });

      scrub = R.ui.scrubber({
        min: MIN, max: MAX, value: MIN, step: STEP, big: 3, label: E.rulerLabel,
        marks: cues.map(function (c) { return c.from; }),
        text: valueText,
        onStart: function () {
          wake();
          if (playing) setPlaying(false);
          /* a pointer has the thumb (the scrubber marks itself before it calls back); keys only step */
          dragging = scrub.el.classList.contains('is-dragging');
          lastAt = now(); lastV = minute; fast = false;
          paintState();
        },
        onInput: function (v) {
          var t = now(), ms = t - lastAt;
          fast = dragging && ms < 140 && Math.abs(v - lastV) / Math.max(ms, 1) * 1000 > FAST;
          lastAt = t; lastV = v;
          setMinute(v, { fromScrub: true, instant: dragging, quiet: fast });
        },
        onEnd: function () {
          dragging = false; fast = false;
          if (R.Audio) R.Audio.setIntensity(arc(minute));
          paintState();
        }
      });

      /* hairlines at every cue boundary, gold at the launch and at the start of the sky */
      var ticks = R.el('div', { class: 'ev-ticks', 'aria-hidden': 'true' }, cues.map(function (c) {
        var gold = !!GOLD[c.key];
        var k = R.el('i', gold ? { class: 'is-gold', 'data-key': c.key } : null, gold ? [R.el('b', { class: 'num' }, [R.arDigits(c.from)])] : null);
        k.style.setProperty('--at', (c.from - MIN) / (MAX - MIN));
        return k;
      }));

      /* the ruler: the programme at a glance. Pointer only; the line of time is the keyboard path. */
      segs = cues.map(function (c, i) { return segment(i); });
      segBefore = segment(-1);
      ruler = R.el('div', { class: 'ev-ruler', 'aria-hidden': 'true' }, [segBefore].concat(segs));

      line = R.el('div', { class: 'ev-line' }, [ticks, scrub.el, ruler]);
      /* Page Up and Page Down move cue by cue; caught on the way down, before the scrubber's own step */
      line.addEventListener('keydown', function (e) {
        if ((e.key !== 'PageUp' && e.key !== 'PageDown') || e.target !== scrub.el) return;
        e.preventDefault(); e.stopPropagation();
        jumpCue(e.key === 'PageUp' ? 1 : -1);
      }, true);

      clockNum = R.el('b', { class: 'ev-clock-num num' });
      clock = R.el('div', { class: 'ev-clock', 'aria-hidden': 'true' }, [
        R.el('span', { class: 'ev-clock-word' }, [E.minuteWord]),
        clockNum
      ]);
      sheet = document.getElementById('sheet');

      deck = R.el('div', { class: 'ev-deck' }, [
        beatEl,
        R.el('div', { class: 'ev-transport', 'data-nogesture': '' }, [playBtn, line, clock])
      ]);

      [head, deck].forEach(function (n) { el.appendChild(n); });
      setPlaying(false);
      writeCue(-1);
    },

    enter: function () {
      active = true;
      var mq = m();
      if (mq) mq.ease = 0.5;
      dragging = false; fast = false;
      photoKey = null;
      if (!warm.length) Object.keys(PHOTO).forEach(function (k) { var im = new Image(); im.src = App.ref(k); warm.push(im); });
      cueIndex = UNSET; shownMinute = null; shownBefore = null;
      setPlaying(false);
      setMinute(forced != null ? forced : MIN);
      if (forced != null && forcedPlay) setPlaying(true);
      fitRuler();
    },

    leave: function () {
      active = false; photoAsk++; photoKey = null;
      setPlaying(false);
      dragging = false; fast = false;
      window.clearTimeout(swapTimer);
      writeCue(cueIndex === UNSET ? -1 : cueIndex);
      var mq = m();
      if (mq) mq.setShot(null);
      if (R.Audio) R.Audio.setIntensity(0);
    },

    step: function () { return false; },

    key: function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return false;
      var t = e.target, onControl = t && t.closest && t.closest('button, a[href], input, select, textarea, summary, [role="radio"]');
      if (onControl) return false;                 /* the control under focus keeps its own key */
      if (!e.repeat) togglePlay();                 /* nothing focused, or the line of time: play or hold */
      return true;                                 /* a held key is swallowed, it must not turn the page */
    },

    tick: function (time, dt) {
      if (!active || !playing) return;
      if (R.Film && R.Film.isOpen) { setPlaying(false); return; }     /* the film has the screen and the sound: the evening holds */
      if (sheet && sheet.classList.contains('is-open')) return;       /* the chapter list covers the stage: wait for it to close */
      if (!(dt > 0)) return;
      var next = minute + dt * RATE;
      if (next >= MAX) { setMinute(MAX); setPlaying(false); }
      else setMinute(next);
    },

    resize: function () { fitRuler(); }
  });
})();
