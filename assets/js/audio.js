/* Roots of the Future · soundscape  →  Roots.Audio
   Synthesised entirely with the Web Audio API. There are no audio files, so it works offline
   and from the file protocol. Restrained on purpose: desert wind, a pad of open fifths, a high
   sheen for the sky, and a handful of short gestures that follow the light. No melody, no
   rhythm, no voices.

     Roots.Audio.unlock()                  call inside a user gesture; idempotent; false if there is no Web Audio
     Roots.Audio.unlocked                  true once unlock() has been called and audio exists
     Roots.Audio.setScene(name, { fade })  bed mix, cross-faded over `fade` seconds (default 2)
     Roots.Audio.play(name, opts)          one-shot; opts { gain, pan, delay, rate, dur, dir }, all optional:
                                             gain 0..2 (1)   pan -1..1 (0)   delay in seconds (0)
                                             rate 0.5..2: pitch of seed, drone and tick
                                             dur 2..12 s: length of roots, pulse, ignite and rise
                                             dir -1 or 1: whoosh travels right-to-left or left-to-right
     Roots.Audio.setIntensity(v)           0..1, swells the 'launch' and 'evening' beds
     Roots.Audio.duck(amount, seconds)     0..1, lowers only the beds (for narration); 0.5 is -12 dB, 1 is silent
     Roots.Audio.setMuted(bool) / .muted   persisted; mirrors Roots.prefs.muted; emits 'audio:muted'
     Roots.Audio.scenes / .shots           the valid names

   On the Roots bus: 'audio:unlocked' {} once, when the graph exists, and 'audio:muted' { muted }
   on every change of the mute state.

   Good to know
   - Unknown names and arguments that are not numbers are ignored; nothing here throws.
   - A gesture asked for while the sound is muted, the page hidden or the context asleep is
     dropped, not queued. Repeats of one gesture within about a tenth of a second collapse into
     one, and at most MAX_STRIPS gestures sound together.
   - The context sleeps while the page is hidden and, a few seconds later, while muted. A
     visitor who muted on an earlier visit costs nothing until the unmute.
   - Roots.Audio._render(what, seconds) plays the same graph offline and resolves with
     { peak, rms, peakDb, rmsDb, buffer }; _state() reports what is running. _dev/audio.html
     measures every scene and gesture with them, _dev/audio-live.html checks the live path.

   How it is put together
   - Bank: every raw sound (noise, reverb impulse, glass tone, thump, grain clouds, sheen loop,
     slow random control curves) is computed once as plain seeded arrays, so every machine and
     every test hears the same material.
   - Engine: one graph, built on any BaseAudioContext. The live AudioContext and the
     OfflineAudioContext behind Roots.Audio._render() run exactly the same code.
   - Facade: Roots.Audio remembers what was asked for (scene, intensity, duck, mute), so calls
     made before unlock() take effect afterwards. Nothing here throws; without Web Audio every
     method is a no-op. */
(function () {
  'use strict';
  var R = (window.Roots = window.Roots || {});
  var AC = window.AudioContext || window.webkitAudioContext;
  var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  var TAU = Math.PI * 2;

  var SCENE_NAMES = ['silence', 'opening', 'story', 'stage', 'launch', 'sky', 'tech', 'evening', 'finale', 'film'];
  var SHOT_NAMES = ['seed', 'ring', 'roots', 'pulse', 'ignite', 'bloom', 'rise', 'drone', 'willow', 'tick', 'whoosh'];
  var MAX_OSC = 14;      // oscillators allowed to run at once; the pad holds eight of them
  var MAX_STRIPS = 12;   // one-shots allowed to sound at once
  var HIDDEN_SLEEP = 350, MUTED_SLEEP = 12000;   // ms of silence before the context is suspended

  /* One pitch set for everything: D, A and E in octaves. Stacked fifths have no third, so the
     harmony is neither major nor minor and belongs to no tradition. */
  var D2 = 73.416, A2 = 110, D3 = 146.832, A3 = 220, E4 = 329.628;
  var HIGH = [293.665, 329.628, 440, 587.33, 659.255, 880, 1174.659, 1318.51, 1760, 2349.318, 2637.02, 3520]; // D4 … A7
  var GLASS_HZ = 880;    // pitch of the glass sample at playback rate 1
  var GLASS_TOP = 4.4;   // fastest playback that keeps its highest partial under Nyquist

  /* Bed mix per scene. A number is a level; [a, b] means a at intensity 0, changing by b as
     setIntensity goes to 1. wind / root / fifth / upper / ninth / sheen are layer levels,
     cut is the pad lowpass in hertz, trim scales the whole bed. The trims are what the offline
     self-test in _dev/audio.html is calibrated against (bed loudness between -34 and -22 dBFS). */
  var SCENES = {
    silence: {},
    opening: { wind: 0.85, root: 0.4, fifth: 0.3, upper: 0.15, sheen: 0.05, cut: 520, trim: 1.35 },                // wind, a faint pad
    story: { wind: 0.22, root: 0.7, fifth: 0.7, upper: 0.6, ninth: 0.45, sheen: 0.1, cut: 1100, trim: 1.36 },       // warm pad
    stage: { wind: 0.18, root: 0.6, fifth: 0.55, upper: 0.4, cut: 800, trim: 1.5 },                                 // neutral: no ninth
    launch: { wind: 0.5, root: [0, 0.63], fifth: [0, 0.56], upper: [0, 0.41], ninth: [0, 0.33], sheen: [0, 0.22], cut: [450, 750], trim: 1.8 }, // only wind; intensity brings the pad in over it
    sky: { wind: 0.4, root: 0.2, fifth: 0.3, upper: 0.35, ninth: 0.3, sheen: 0.5, cut: 800, trim: 1.32 },           // airy
    tech: { wind: 0.1, root: 0.4, fifth: 0.3, upper: 0.18, cut: 560, trim: 2.14 },                                  // minimal
    evening: { wind: [0.35, -0.1], root: [0.3, 0.4], fifth: [0.25, 0.4], upper: [0.1, 0.35], ninth: [0, 0.25], sheen: [0.05, 0.3], cut: [520, 600], trim: [1.97, -0.27] }, // neutral, follows intensity
    finale: { wind: 0.22, root: 1, fifth: 0.9, upper: 0.75, ninth: 0.55, sheen: 0.5, cut: 1350, trim: 1.37 },       // the fullest and warmest
    film: { wind: 0.25, root: 0.4, fifth: 0.28, sheen: 0.04, cut: 380, trim: 1.96 }                                 // dark and low, under narration
  };
  SCENE_NAMES.forEach(function (n) {
    var s = SCENES[n], k;
    for (k in s) if (Array.isArray(s[k])) s.moves = true;   // only these scenes react to setIntensity
  });

  /* Internal gain staging. Layer gains put each bed layer at a comparable loudness for a table
     level of 1; fx and room are the one-shot bus and the reverb return. */
  var MIX = { wind: 1, pad: 0.045, padRoom: 0.35, sheen: 0.44, sheenDry: 0.6, sheenRoom: 0.8, fx: 1, room: 1 };
  var COMP = { threshold: -14, knee: 8, ratio: 3, attack: 0.008, release: 0.3 };
  var CLIP = { knee: 0.5, top: 0.82 };   // linear below -6 dBFS, never above about -2 dBFS

  /* Shortest time between two plays of the same gesture: a flood of calls collapses into one. */
  var GAP = { tick: 0.03, whoosh: 0.25 }, GAP_DEFAULT = 0.12;

  var rng = R.rng || function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  function clamp(v, lo, hi) { return v > lo ? (v < hi ? v : hi) : lo; }   // NaN falls to lo
  function num(v, fallback) { v = +v; return v === v && v !== Infinity && v !== -Infinity ? v : fallback; }   // tolerate junk options
  function dB(x) { return x > 0 ? 20 * Math.log(x) / Math.LN10 : -Infinity; }

  /* ------------------------------------------------------------------ bank
     Raw material as plain arrays. No AudioContext is needed to make it, so it can be prepared
     while the page is idle, in pieces small enough not to disturb an animation. Everything is
     seeded, and random material is made at one reference rate: the same sound on every machine. */

  /* Pink noise that loops without a seam: the extra tail is cross-faded into the head. */
  function pink(sr, seconds, seed) {
    var n = Math.round(sr * seconds), x = Math.round(sr * 0.25), raw = new Float32Array(n + x), out = new Float32Array(n);
    var rnd = rng(seed), b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, w, i, t;
    for (i = -2048; i < n + x; i++) {            // Paul Kellet's filter; the negative start settles it
      w = rnd() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
      if (i >= 0) raw[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
    }
    out.set(raw.subarray(0, n));
    for (i = 0; i < x; i++) { t = i / x * Math.PI / 2; out[i] = raw[i] * Math.sin(t) + raw[n + i] * Math.cos(t); }
    return out;
  }

  /* Reverb impulse: decaying noise that darkens as it fades and carries no lows, so thumps do
     not boom in the tail. Unit energy, so the send level alone sets how wet a sound is. */
  function tail(sr, seconds, seed) {
    var n = Math.round(sr * seconds), out = new Float32Array(n), rnd = rng(seed);
    var pre = Math.round(sr * 0.012), kHp = 1 - Math.exp(-TAU * 140 / sr), kLp = 1, lp = 0, hp = 0, e = 0, i, t, s;
    for (i = pre; i < n; i++) {
      t = (i - pre) / sr;
      if (!((i - pre) & 63)) kLp = 1 - Math.exp(-TAU * (1000 + 7000 * Math.exp(-t / 0.6)) / sr);   // 8 kHz closing to 1 kHz
      lp += kLp * (rnd() * 2 - 1 - lp);
      hp += kHp * (lp - hp);
      s = (lp - hp) * Math.exp(-6.908 * t / 3) * Math.min(1, t / 0.012) * Math.min(1, (seconds - 0.012 - t) / 0.2);
      out[i] = s; e += s * s;
    }
    e = 1 / Math.sqrt(e);
    for (i = 0; i < n; i++) out[i] *= e;
    return out;
  }

  /* A slow random curve 0..1 that loops: three octaves of spline noise, given as [knots per
     lap, weight]. skew > 1 gives long calm stretches with short swells (wind gusts). The curve
     is smooth, so some thousands of points are plenty: the engine reads between them. */
  var CURVE_N = 16384, LAP = 65.536;   // points in a control curve; seconds the engine takes for one lap at speed 1
  function wander(seed, skew, octaves) {
    var n = CURVE_N, out = new Float32Array(n), rnd = rng(seed), lo = Infinity, hi = -Infinity, i;
    octaves.forEach(function (o) {
      var k = o[0], p = [], j, u, a, f, p0, p1, p2, p3;
      for (j = 0; j < k; j++) p.push(rnd());
      for (i = 0; i < n; i++) {
        u = i / n * k; a = Math.floor(u); f = u - a;
        p0 = p[(a + k - 1) % k]; p1 = p[a % k]; p2 = p[(a + 1) % k]; p3 = p[(a + 2) % k];
        out[i] += o[1] * 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
      }
    });
    for (i = 0; i < n; i++) { if (out[i] < lo) lo = out[i]; if (out[i] > hi) hi = out[i]; }
    for (i = 0; i < n; i++) out[i] = Math.pow((out[i] - lo) / (hi - lo), skew);
    return out;
  }

  /* Add a sine that falls 60 dB in t60 seconds (Infinity: steady) to a, starting at sample
     `from`. Two multiplies a sample: y[n] = 2r·cos(w)·y[n-1] - r²·y[n-2]. */
  function ring(a, sr, freq, amp, t60, from, phase) {
    var w = TAU * freq / sr, r = t60 === Infinity ? 1 : Math.pow(0.001, 1 / (t60 * sr));
    var c1 = 2 * r * Math.cos(w), c2 = r * r, ph = phase || 0;
    var y1 = amp * Math.sin(ph - w) / r, y2 = amp * Math.sin(ph - 2 * w) / c2, y, i;
    var end = r === 1 ? a.length : Math.min(a.length, (from | 0) + Math.ceil(t60 * sr * 1.25));   // stop 75 dB down
    for (i = from | 0; i < end; i++) { y = c1 * y1 - c2 * y2; y2 = y1; y1 = y; a[i] += y; }
  }

  /* A stereo cloud of tiny decaying sine grains at random moments, as a generator in two steps
     (one channel each). c.density (grains a second), c.pitch (Hz), c.ringMs (decay) and c.gain
     are functions of the position x = 0..1 in the cloud. Each grain's level is
     floor + (1 - floor) · random^power: a high power with a low floor gives a few bright grains
     among many faint ones, the opposite gives an even, fine texture. */
  function cloud(c) {
    return {
      steps: 2,
      step: function (sr, i, w) {
        var a = new Float32Array(Math.round(sr * c.secs)), rnd = w.rnd || (w.rnd = rng(c.seed)), t = 0, x;
        for (;;) {
          t += -Math.log(1 - rnd()) / c.density(t / c.secs);
          if (t >= c.secs - 0.1) break;
          x = t / c.secs;
          ring(a, sr, c.pitch(x) * Math.pow(2, (rnd() - 0.5) * c.octaves),
            c.gain(x) * (c.floor + (1 - c.floor) * Math.pow(rnd(), c.power)),
            c.ringMs(x) * (0.5 + rnd()) / 1000, t * sr, 0);
        }
        (w.ch = w.ch || []).push(a);
      },
      done: function (sr, w) { return { ch: level(w.ch, 0.9), rate: sr }; }
    };
  }

  /* Read a signal made at REF hertz at another sample rate (four-point interpolation), so that
     random material is the same sound on every device and not a new throw of the dice per rate.
     wrap: the signal is a loop. gain: 1 keeps the signal; REF / sr keeps a filter's response. */
  var REF = 48000;
  function resample(a, sr, wrap, gain) {
    var len = a.length, n, out, step = REF / sr, i, x, j, f, p0, p1, p2, p3;
    function at(k) { return wrap ? a[(k % len + len) % len] : k < 0 || k >= len ? 0 : a[k]; }
    if (sr === REF) return a;
    n = Math.round(len / step); out = new Float32Array(n);
    for (i = 0; i < n; i++) {
      x = i * step; j = Math.floor(x); f = x - j;
      if (j > 0 && j < len - 2) { p0 = a[j - 1]; p1 = a[j]; p2 = a[j + 1]; p3 = a[j + 2]; }
      else { p0 = at(j - 1); p1 = at(j); p2 = at(j + 1); p3 = at(j + 2); }     // only at the two ends
      out[i] = gain * 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
    }
    return out;
  }

  /* Scale all channels by one factor to a target RMS (rms = true) or peak. */
  function level(chs, target, rms) {
    var peak = 0, sq = 0, count = 0, c, i, v, k;
    for (c = 0; c < chs.length; c++) for (i = 0; i < chs[c].length; i++) { v = chs[c][i]; sq += v * v; count++; if (v < 0) v = -v; if (v > peak) peak = v; }
    k = rms ? Math.sqrt(sq / count) : peak;
    k = k > 0 ? target / k : 0;
    for (c = 0; c < chs.length; c++) for (i = 0; i < chs[c].length; i++) chs[c][i] *= k;
    return chs;
  }
  function fadeEnds(a, sr, inSec, outSec) {
    var m = Math.round(sr * inSec), f = Math.round(sr * outSec), n = a.length, i;
    for (i = 0; i < m; i++) a[i] *= 0.5 - 0.5 * Math.cos(Math.PI * i / m);
    for (i = 0; i < f; i++) a[n - 1 - i] *= i / f;
    return a;
  }

  /* The sounds. A generator is either a function of the sample rate, or, where the work is
     long, { steps, step(sr, i, work), done(sr, work) } so it can be done a piece at a time; work
     is a scratch object kept between the pieces. Listed in the order the graph needs them. */
  var SHEEN_HZ = [1174.659, 1318.51, 1760, 2349.318, 2637.02, 3520, 4698.636];   // D6 … D8
  var GEN = {
    /* pink noise, stereo and decorrelated */
    noise: {
      steps: 4,
      step: function (sr, i, w) {
        if (i < 2) { (w.raw = w.raw || []).push(pink(REF, 6, i ? 202 : 101)); return; }
        if (i === 2) level(w.raw, 0.25, true);
        (w.ch = w.ch || []).push(resample(w.raw[i - 2], sr, true, 1));
      },
      done: function (sr, w) { return { ch: w.ch, rate: sr }; }
    },
    /* the reverb */
    space: {
      steps: 2,
      step: function (sr, i, w) { (w.ch = w.ch || []).push(resample(tail(REF, 3.2, i ? 404 : 303), sr, false, REF / sr)); },
      done: function (sr, w) { return { ch: w.ch, rate: sr }; }
    },
    /* control curves; the engine reads them far below their nominal rate, one lap in LAP seconds */
    drift: function (sr) { return { ch: [wander(505, 1, [[9, 0.62], [22, 0.27], [50, 0.11]])], rate: sr }; },   // pad and sheen breathing: 7 s features
    gust: function (sr) { return { ch: [wander(606, 1.6, [[9, 0.22], [22, 0.5], [50, 0.28]])], rate: sr }; },   // wind: swells of about 3 s
    /* The airy sheen: D, A and E far up, each a cluster of three sines a fraction of a hertz
       apart so they beat slowly, differently in each ear. Whole cycles per loop: no seam.
       One pitch a step. */
    sheen: {
      steps: SHEEN_HZ.length,
      step: function (sr, i, w) {
        var secs = 5, f = SHEEN_HZ[i], amp = Math.pow(SHEEN_HZ[0] / f, 1.9), c, j, cycles;   // the top falls away quickly: sweet, never piercing
        if (!w.ch) { w.ch = [new Float32Array(Math.round(sr * secs)), new Float32Array(Math.round(sr * secs))]; w.rnd = rng(909); }
        for (c = 0; c < 2; c++) for (j = 0; j < 3; j++) {
          cycles = Math.round(f * secs) + (j === 0 ? 0 : (j === 1 ? 1 : -1) * (1 + Math.floor(w.rnd() * 4)));
          ring(w.ch[c], sr, cycles / secs, amp * (j ? 0.7 : 1), Infinity, 0, w.rnd() * TAU);
        }
      },
      done: function (sr, w) { return { ch: level(w.ch, 0.1, true), rate: sr }; }
    },
    /* A struck-glass tone at 880 Hz. Each row: frequency ratio, level, seconds to fall 60 dB;
       upper partials die first, and a close neighbour of the fundamental makes it shimmer. */
    glass: function (sr) {
      var a = new Float32Array(Math.round(sr * 3));
      [[1, 1, 2.7], [1.0023, 0.45, 2.7], [2, 0.1, 1.8], [2.756, 0.27, 1.2], [5.404, 0.085, 0.55]].forEach(function (p) {
        ring(a, sr, GLASS_HZ * p[0], p[1], p[2], 0, 0);
      });
      return { ch: level([fadeEnds(a, sr, 0.004, 0.08)], 0.9), rate: sr };   // 4 ms raised-cosine attack: soft, no click
    },
    /* A soft low thump: a sine falling from 105 to 50 Hz, two harmonics so small speakers can
       hear it, and a puff of low air on the hit. Every envelope is an exponential, so each is
       one multiply a sample. */
    thump: function (sr) {
      var n = Math.round(sr * 1.5), a = new Float32Array(n), rnd = rng(31), dt = 1 / sr, kLp = 1 - Math.exp(-TAU * 312 / sr), lp = 0, i, ph;
      var body = 1, kBody = Math.exp(-dt / 0.21), rise = 1, kRise = Math.exp(-dt / 0.005), fall = 1, kFall = Math.exp(-dt / 0.045);
      var h2 = 0.24, k2 = Math.exp(-dt / 0.09), h3 = 0.09, k3 = Math.exp(-dt / 0.05), puff = 0.9, kPuff = Math.exp(-dt / 0.035), edge = 1, kEdge = Math.exp(-dt / 0.002);
      for (i = 0; i < n; i++) {
        ph = TAU * (50 * i * dt + 55 * 0.045 * (1 - fall));
        lp += kLp * (rnd() * 2 - 1 - lp);
        a[i] = (1 - rise) * body * (Math.sin(ph) + h2 * Math.sin(2 * ph) + h3 * Math.sin(3 * ph)) + puff * lp * (1 - edge);
        body *= kBody; rise *= kRise; fall *= kFall; h2 *= k2; h3 *= k3; puff *= kPuff; edge *= kEdge;
      }
      return { ch: level([fadeEnds(a, sr, 0, 0.04)], 0.9), rate: sr };
    },
    /* interface tick: 30 ms, two damped sines */
    tick: function (sr) {
      var n = Math.round(sr * 0.03), a = new Float32Array(n), i, t;
      for (i = 0; i < n; i++) {
        t = i / sr;
        a[i] = (1 - Math.exp(-t / 0.0003)) * (Math.sin(TAU * 1900 * t) * Math.exp(-t / 0.0032) + 0.45 * Math.sin(TAU * 3100 * t) * Math.exp(-t / 0.002));
      }
      return { ch: level([fadeEnds(a, sr, 0, 0.004)], 0.9), rate: sr };
    },
    /* fine crackle that thickens and climbs: the roots of light, sparks, leaves switching on.
       Even grains: a texture, not separate pops. */
    crackle: cloud({
      secs: 5, seed: 707, octaves: 1.5, floor: 0.3, power: 2,
      density: function (x) { return 18 + 150 * Math.pow(x, 1.7); },
      pitch: function (x) { return 2600 * (1 + 0.9 * x); },
      ringMs: function (x) { return 9 - 5 * x; },
      gain: function () { return 1; }
    }),
    /* a long thinning fall of small glassy sparks, mostly faint with a few bright glints: the willow tail */
    sparkle: cloud({
      secs: 7, seed: 808, octaves: 1.6, floor: 0.12, power: 3,
      density: function (x) { return 70 * Math.exp(-3.2 * x) + 5; },
      pitch: function (x) { return 4200 * (1 - 0.3 * x); },
      ringMs: function () { return 65; },
      gain: function (x) { return Math.exp(-1.6 * x); }
    })
  };

  var banks = {};
  function bankFor(sr) {
    return banks[sr] || (banks[sr] = {
      sr: sr, data: {}, work: {},
      /* do one piece of work toward a sound; true once it is ready */
      step: function (name) {
        var g = GEN[name], w;
        if (this.data[name]) return true;
        if (typeof g === 'function') { this.data[name] = g(sr); return true; }
        w = this.work[name] || (this.work[name] = { i: 0 });
        if (w.i < g.steps) { g.step(sr, w.i++, w); return false; }
        this.data[name] = g.done(sr, w);
        delete this.work[name];
        return true;
      },
      /* the sound, finished on the spot if need be */
      get: function (name) {
        while (!this.step(name)) { /* keep going */ }
        return this.data[name];
      }
    });
  }

  /* ------------------------------------------------------------------ small graph helpers */

  /* Glide an AudioParam toward a value. Everything long-lived (scene mix, intensity, duck,
     mute) goes through here: setTargetAtTime starts from wherever the value is at that moment,
     so a new call can interrupt an old one at any time without a step. tau <= 0 snaps. */
  function glide(param, value, tau, now) {
    param.cancelScheduledValues(now);
    if (!(tau > 0)) { param.setValueAtTime(value, now); return; }
    param.setTargetAtTime(value, now, tau);
    if (value === 0) param.setValueAtTime(0, now + tau * 10);   // land on true zero, 87 dB down
  }
  function filter(ctx, type, freq, q) {
    var f = ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq;
    // lowpass and highpass take a resonance in dB (-3 is flat); bandpass takes an ordinary Q
    f.Q.value = q != null ? q : (type === 'bandpass' ? 0.8 : -3);
    return f;
  }
  function panner(ctx, v) {
    var p;
    if (ctx.createStereoPanner) { p = ctx.createStereoPanner(); p.pan.value = v || 0; return p; }
    return ctx.createGain();   // very old engines: centre everything
  }
  function scaled(curve, k) {
    var c = new Float32Array(curve.length), i;
    for (i = 0; i < c.length; i++) c[i] = curve[i] * k;
    return c;
  }

  /* Envelope shapes for setValueCurveAtTime, cached. */
  var shapes = {};
  function memo(key, make) { return shapes[key] || (shapes[key] = make()); }
  var curve = {
    flat: function () { return memo('flat', function () { return new Float32Array([1, 1]); }); },
    /* 0 → 1 at `peak` (0..1 of the length) → 0, sine-squared both ways */
    bump: function (peak) {
      return memo('bump' + peak, function () {
        var n = 128, c = new Float32Array(n), i, x;
        for (i = 0; i < n; i++) {
          x = i / (n - 1);
          c[i] = Math.pow(x < peak ? Math.sin(Math.PI / 2 * x / peak) : Math.cos(Math.PI / 2 * (x - peak) / (1 - peak)), 2);
        }
        c[n - 1] = 0;
        return c;
      });
    },
    /* quick rise over `attack` of the length, then an exponential fall that lands on zero */
    strike: function (attack, k) {
      return memo('strike' + attack + '/' + k, function () {
        var n = 384, c = new Float32Array(n), i, x;
        for (i = 0; i < n; i++) {
          x = i / (n - 1);
          c[i] = x < attack ? Math.pow(Math.sin(Math.PI / 2 * x / attack), 2) : Math.exp(-k * (x - attack) / (1 - attack)) * Math.min(1, (1 - x) / 0.12);
        }
        return c;
      });
    },
    /* fades in, keeps growing, lets go at the end */
    swell: function () {
      return memo('swell', function () {
        var n = 128, c = new Float32Array(n), i, x;
        for (i = 0; i < n; i++) {
          x = i / (n - 1);
          c[i] = Math.min(1, x / 0.1) * (0.55 + 0.45 * Math.min(1, x / 0.8)) * Math.pow(Math.cos(Math.PI / 2 * Math.max(0, (x - 0.82) / 0.18)), 2);
        }
        return c;
      });
    },
    /* rings spreading on water: a tremolo that starts quick and deep, then slows and calms (3.6 s) */
    ripple: function () {
      return memo('ripple', function () {
        var n = 512, c = new Float32Array(n), i, t;
        for (i = 0; i < n; i++) {
          t = i / (n - 1) * 3.6;
          c[i] = 1 - 0.55 * Math.exp(-t / 1.3) * (0.5 - 0.5 * Math.cos(TAU * (2.6 * t + 4.6 * 0.9 * (1 - Math.exp(-t / 0.9)))));
        }
        return c;
      });
    },
    /* the travelling throb: a soft beat that quickens and grows as it runs, with its own fade in and out */
    throb: function (d) {
      return memo('throb' + d, function () {
        var n = Math.max(64, Math.round(96 * d)), c = new Float32Array(n), i, x, env;
        for (i = 0; i < n; i++) {
          x = i / (n - 1);
          env = Math.pow(Math.sin(Math.PI / 2 * Math.min(1, x / 0.15)), 2) * (x > 0.7 ? Math.pow(Math.cos(Math.PI / 2 * (x - 0.7) / 0.3), 2) : 1) * (0.55 + 0.45 * x);
          c[i] = env * (1 - 0.8 * (0.5 + 0.5 * Math.cos(TAU * d * (2.1 * x + 0.65 * x * x))));
        }
        c[n - 1] = 0;
        return c;
      });
    },
    /* a slow left-right wander around `centre` */
    sway: function (centre, amount, d) {
      var n = Math.max(16, Math.round(12 * d)), c = new Float32Array(n), i;
      for (i = 0; i < n; i++) c[i] = clamp(centre + amount * Math.sin(TAU * 0.45 * d * i / (n - 1)), -1, 1);
      return c;
    }
  };

  /* DynamicsCompressorNode adds make-up gain of its own. This mirrors the reference algorithm
     so the chain can take it back off, and quiet material passes at unity. */
  function makeup(threshold, knee, ratio) {
    function lin(db) { return Math.pow(10, db / 20); }
    var T = lin(threshold), xk = lin(threshold + knee), lo = 0.1, hi = 10000, k = 5, i, a, b;
    function kneeCurve(x) { return x < T ? x : T + (1 - Math.exp(-k * (x - T))) / k; }
    for (i = 0; i < 15; i++) {
      a = kneeCurve(xk); b = kneeCurve(xk * 1.001);
      if ((dB(b) - dB(a)) / dB(1.001) < 1 / ratio) hi = k; else lo = k;
      k = Math.sqrt(lo * hi);
    }
    return Math.pow(1 / lin(dB(kneeCurve(xk)) - (threshold + knee) / ratio), 0.6);
  }
  /* Soft limiter curve: straight below the knee, then bending toward a ceiling it never reaches. */
  function softClip() {
    return memo('clip', function () {
      var n = 4097, c = new Float32Array(n), i, x, a, y;
      for (i = 0; i < n; i++) {
        x = i / (n - 1) * 2 - 1; a = x < 0 ? -x : x;
        y = a <= CLIP.knee ? a : CLIP.knee + (CLIP.top - CLIP.knee) * Math.tanh((a - CLIP.knee) / (CLIP.top - CLIP.knee));
        c[i] = x < 0 ? -y : y;
      }
      return c;
    });
  }

  /* ------------------------------------------------------------------ engine */

  /* Two oscillators a voice, a few cents apart and far apart in the stereo field. The detune
     is small on purpose: the pair drifts in and out of phase over several seconds, which reads
     as slow movement in space, not as a tremolo. */
  var PAD = [
    { key: 'root', freq: D2, wave: 'warm', cents: [-1.5, 1.5], pan: [-0.6, 0.6], at: 0.21, speed: 0.71 },
    { key: 'fifth', freq: A2, wave: 'warm', cents: [2, -2.5], pan: [0.7, -0.7], at: 0.43, speed: 0.93 },
    { key: 'upper', freq: A3, wave: 'soft', cents: [-2, 2.5], pan: [-0.8, 0.8], at: 0.67, speed: 1.17 },
    { key: 'ninth', freq: E4, wave: 'pure', cents: [2, -2], pan: [0.9, -0.9], at: 0.89, speed: 1.31 }
  ];

  function Engine(ctx, bank, masterOn) {
    var self = this, t0 = ctx.currentTime;
    this.ctx = ctx; this.bank = bank; this.bufs = {}; this.t0 = t0;
    this.rnd = rng(1971);                 // play-time variation; the same sequence in every engine
    this.scene = 'silence'; this.table = SCENES.silence; this.intensity = 0;
    this.fadeEnd = 0; this.fadeTau = 0;
    this.oscs = 0; this.strips = 0; this.last = {};

    /* master: sum → subsonic cut → gentle compressor → make-up trim → soft clip → mute */
    var sum = this.sum = ctx.createGain(), sub = filter(ctx, 'highpass', 28);
    var trim = ctx.createGain(), clip = ctx.createWaveShaper(), master = this.master = ctx.createGain();
    var comp = ctx.createDynamicsCompressor ? ctx.createDynamicsCompressor() : null;
    sum.connect(sub);
    if (comp) {
      comp.threshold.value = COMP.threshold; comp.knee.value = COMP.knee; comp.ratio.value = COMP.ratio;
      comp.attack.value = COMP.attack; comp.release.value = COMP.release;
      trim.gain.value = 1 / makeup(COMP.threshold, COMP.knee, COMP.ratio);
      sub.connect(comp); comp.connect(trim);
    } else sub.connect(trim);
    clip.curve = softClip();
    master.gain.value = masterOn ? 1 : 0;
    trim.connect(clip); clip.connect(master); master.connect(ctx.destination);

    /* one shared space: the beds reach it after the duck, the gestures directly */
    var room = ctx.createConvolver(), roomIn = ctx.createGain(), roomOut = ctx.createGain();
    room.normalize = false; room.buffer = this.buffer('space');
    roomOut.gain.value = MIX.room;
    roomIn.connect(room); room.connect(roomOut); roomOut.connect(sum);

    var dry = ctx.createGain(), wet = ctx.createGain();
    this.duckDry = ctx.createGain(); this.duckWet = ctx.createGain();
    dry.connect(this.duckDry); this.duckDry.connect(sum);
    wet.connect(this.duckWet); this.duckWet.connect(roomIn);

    this.fx = ctx.createGain(); this.fx.gain.value = MIX.fx; this.fx.connect(sum);
    this.fxSend = ctx.createGain(); this.fxSend.gain.value = MIX.fx; this.fxSend.connect(roomIn);

    /* --- wind: two band-passed voices, left and right, each with its own gusts, over a low body.
       A gust lifts level and pitch together. Nothing above about 1.5 kHz survives: no hiss. */
    var windSum = ctx.createGain(), windCut = filter(ctx, 'highpass', 110);
    var body = this.loop('noise', 4.4, 0.5), bodyLp = filter(ctx, 'lowpass', 240), bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.16;
    this.windOut = ctx.createGain(); this.windOut.gain.value = 0;
    [{ off: 0, rate: 1, pan: -0.55, freq: 360, at: 0.07, speed: 1 }, { off: 2.9, rate: 0.91, pan: 0.55, freq: 430, at: 0.55, speed: 0.83 }].forEach(function (w) {
      var src = self.loop('noise', w.off, w.rate), mono = ctx.createGain(), bp = filter(ctx, 'bandpass', w.freq, 0.9);
      var lp = filter(ctx, 'lowpass', 1500), gust = ctx.createGain(), pn = panner(ctx, w.pan), air = self.wander('gust', w.at, w.speed);
      mono.channelCount = 1; mono.channelCountMode = 'explicit';
      try { bp.detune.automationRate = 'k-rate'; } catch (e) { /* older engines: audio-rate is fine */ }
      gust.gain.value = 0.2;                    // the air never stops: a lull is 14 dB under a full gust
      self.sway(air, gust.gain, 0.8);
      self.sway(air, bp.detune, 1300);
      self.sway(air, bodyGain.gain, 0.08);      // the low body rises a little with either gust
      src.connect(mono); mono.connect(bp); bp.connect(lp); lp.connect(gust); gust.connect(pn); pn.connect(windSum);
    });
    body.connect(bodyLp); bodyLp.connect(bodyGain); bodyGain.connect(windSum);
    windSum.connect(windCut); windCut.connect(this.windOut); this.windOut.connect(dry);

    /* --- pad: open fifths and a ninth. The waves carry only harmonics 1, 2, 3, 4, 6, 8, 9, 12
       and 16: octaves and fifths of the note, nothing else, so even the overtones stay open.
       Each voice breathes on its own slow curve; one lowpass sets how warm or dark the scene is. */
    var waves = {
      warm: this.wave([0, 0.42, 1, 0.66, 0.44, 0, 0.26, 0, 0.15, 0.1, 0, 0, 0.07, 0, 0, 0, 0.04]),   // strongest an octave up: small speakers still hear it
      soft: this.wave([0, 1, 0.3, 0.12, 0.06, 0, 0.03]),
      pure: this.wave([0, 1, 0.25, 0, 0.06])
    };
    var padSum = ctx.createGain(), padOut = ctx.createGain(), padRoom = ctx.createGain();
    this.waves = waves;
    this.padLP = filter(ctx, 'lowpass', 600);
    this.pad = {};
    PAD.forEach(function (p) {
      var breath = ctx.createGain(), lvl = self.pad[p.key] = ctx.createGain(), i, osc, pn;
      breath.gain.value = 0.55; lvl.gain.value = 0;
      self.sway(self.wander('drift', p.at, p.speed), breath.gain, 0.45);
      for (i = 0; i < 2; i++) {
        osc = ctx.createOscillator(); pn = panner(ctx, p.pan[i]);
        osc.setPeriodicWave(waves[p.wave]); osc.frequency.value = p.freq; osc.detune.value = p.cents[i];
        osc.connect(pn); pn.connect(breath); osc.start(t0); self.oscs++;
      }
      breath.connect(lvl); lvl.connect(padSum);
    });
    padOut.gain.value = MIX.pad; padRoom.gain.value = MIX.padRoom;
    padSum.connect(this.padLP); this.padLP.connect(padOut); padOut.connect(dry); padOut.connect(padRoom); padRoom.connect(wet);

    /* --- sheen: the high airy layer for sky scenes, mostly heard through the reverb */
    var sheen = this.loop('sheen', 0, 1), sheenBreath = ctx.createGain(), sheenDry = ctx.createGain(), sheenRoom = ctx.createGain();
    var airSrc = this.loop('noise', 1.3, 1.7), airBp = filter(ctx, 'bandpass', 3400, 0.8), airGain = ctx.createGain();
    this.sheenOut = ctx.createGain(); this.sheenOut.gain.value = 0;
    sheenBreath.gain.value = 0.45; airGain.gain.value = 0.012;
    this.sway(this.wander('drift', 0.33, 1.47), sheenBreath.gain, 0.55);
    this.sway(this.wander('drift', 0.77, 1.09), airGain.gain, 0.02);
    sheenDry.gain.value = MIX.sheen * MIX.sheenDry; sheenRoom.gain.value = MIX.sheen * MIX.sheenRoom;
    sheen.connect(sheenBreath); sheenBreath.connect(this.sheenOut);
    airSrc.connect(airBp); airBp.connect(airGain); airGain.connect(this.sheenOut);
    this.sheenOut.connect(sheenDry); sheenDry.connect(dry);
    this.sheenOut.connect(sheenRoom); sheenRoom.connect(wet);
  }

  Engine.prototype.buffer = function (name) {
    var b = this.bufs[name], d, i;
    if (b) return b;
    d = this.bank.get(name);
    b = this.ctx.createBuffer(d.ch.length, d.ch[0].length, d.rate);
    for (i = 0; i < d.ch.length; i++) b.getChannelData(i).set(d.ch[i]);
    return (this.bufs[name] = b);
  };
  Engine.prototype.wave = function (harmonics) {
    return this.ctx.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics));
  };
  /* a bed source that plays for ever, entered `offset` seconds into its buffer */
  Engine.prototype.loop = function (name, offset, rate) {
    var src = this.ctx.createBufferSource();
    src.buffer = this.buffer(name); src.loop = true; src.playbackRate.value = rate;
    src.start(this.t0, offset);
    return src;
  };
  /* A slow control signal 0..1: one of the control curves, entered at `where` (0..1 of the lap)
     and read at its own speed, so no two movements in the bed ever line up. */
  Engine.prototype.wander = function (name, where, speed) {
    var src = this.ctx.createBufferSource(), buf = this.buffer(name);
    src.buffer = buf; src.loop = true; src.playbackRate.value = buf.duration / LAP * speed;   // one lap takes LAP / speed seconds
    src.start(this.t0, where * buf.duration);
    return src;
  };
  /* add `depth` times a control signal to an AudioParam */
  Engine.prototype.sway = function (signal, param, depth) {
    var g = this.ctx.createGain();
    g.gain.value = depth;
    signal.connect(g); g.connect(param);
  };

  /* Send every bed level toward what the current scene and intensity ask for. */
  Engine.prototype.mix = function (tau) {
    var sc = this.table, k = this.intensity, now = this.ctx.currentTime, self = this, trim;
    function at(key) { var d = sc[key]; return d == null ? 0 : typeof d === 'number' ? d : d[0] + d[1] * k; }
    trim = sc.trim == null ? 1 : at('trim');
    glide(this.windOut.gain, Math.max(0, at('wind')) * trim * MIX.wind, tau, now);
    PAD.forEach(function (p) { glide(self.pad[p.key].gain, Math.max(0, at(p.key)) * trim, tau, now); });
    glide(this.sheenOut.gain, Math.max(0, at('sheen')) * trim, tau, now);
    if (sc.cut != null) glide(this.padLP.frequency, at('cut'), tau, now);
  };
  /* name is a scene name, or a table like the ones in SCENES (used by tests) */
  Engine.prototype.setScene = function (name, fade) {
    var table = typeof name === 'string' ? SCENES[name] : name;
    if (!table) return;
    this.scene = name; this.table = table;
    this.fadeTau = fade > 0 ? fade / 4 : 0;               // an exponential glide is 98 % there after four time constants
    this.fadeEnd = this.ctx.currentTime + (fade > 0 ? fade : 0);
    this.mix(this.fadeTau);
  };
  Engine.prototype.setIntensity = function (v) {
    this.intensity = v;
    if (this.table.moves) this.mix(this.ctx.currentTime < this.fadeEnd ? this.fadeTau : 0.3);
  };
  Engine.prototype.duck = function (amount, seconds) {
    var g = (1 - amount) * (1 - amount), now = this.ctx.currentTime;   // 0.5 is -12 dB, 1 is silent
    glide(this.duckDry.gain, g, seconds / 4, now);
    glide(this.duckWet.gain, g, seconds / 4, now);
  };
  Engine.prototype.setMaster = function (on, tau) { glide(this.master.gain, on ? 1 : 0, tau, this.ctx.currentTime); };

  /* --- one-shots */

  /* The bus of one playing gesture: level → pan → dry out and reverb send. */
  Engine.prototype.strip = function (lvl, pan, send) {
    var ctx = this.ctx, input = ctx.createGain(), pn = panner(ctx, pan), wet = null;
    input.gain.value = lvl;
    input.connect(pn); pn.connect(this.fx);
    if (send > 0) { wet = ctx.createGain(); wet.gain.value = send; pn.connect(wet); wet.connect(this.fxSend); }
    this.strips++;
    return { in: input, pan: pn.pan || null, nodes: [input, pn, wet], lastSrc: null, lastEnd: 0 };
  };
  function track(strip, src, end) { if (end > strip.lastEnd) { strip.lastEnd = end; strip.lastSrc = src; } }
  /* When the last source of a gesture has ended, take its bus out of the graph. */
  Engine.prototype.seal = function (strip) {
    var self = this;
    function done() {
      strip.nodes.forEach(function (n) { if (n) try { n.disconnect(); } catch (e) { /* already gone */ } });
      self.strips--;
    }
    if (strip.lastSrc) strip.lastSrc.addEventListener('ended', done); else done();
  };

  /* One sample voice: buffer → optional filters → envelope → optional pan → the strip.
     v: rate, rateTo, offset, dur, loop, gain, attack, release, curve, pan, into,
        hp / bp / lp as a frequency or a sweep [from, to] or [from, via, to], q for the bandpass. */
  Engine.prototype.voice = function (strip, name, t, v) {
    var ctx = this.ctx, buf = this.buffer(name), src = ctx.createBufferSource(), env = ctx.createGain(), node = src;
    var rate = v.rate || 1, off = v.offset || 0, g = v.gain == null ? 1 : v.gain;
    var whole = (buf.duration - off) / rate, dur = v.loop ? v.dur : Math.min(v.dur || whole, whole), a, r, pn;
    function filt(type, f) {
      var b = filter(ctx, type, typeof f === 'number' ? f : f[0], type === 'bandpass' ? v.q : null), fr = b.frequency;
      if (typeof f !== 'number') {
        fr.setValueAtTime(f[0], t);
        if (f.length === 3) { fr.exponentialRampToValueAtTime(f[1], t + dur * 0.4); fr.exponentialRampToValueAtTime(f[2], t + dur); }
        else fr.exponentialRampToValueAtTime(f[1], t + dur);
      }
      node.connect(b); node = b;
    }
    src.buffer = buf; src.loop = !!v.loop;
    src.playbackRate.setValueAtTime(rate, t);
    if (v.rateTo) src.playbackRate.linearRampToValueAtTime(v.rateTo, t + dur);
    if (v.hp) filt('highpass', v.hp);
    if (v.bp) filt('bandpass', v.bp);
    if (v.lp) filt('lowpass', v.lp);
    if (v.curve) env.gain.setValueCurveAtTime(scaled(v.curve, g), t, dur);
    else {
      a = Math.min(v.attack || 0, dur * 0.5);
      r = Math.min(v.release || (dur < whole - 0.001 || v.loop ? 0.03 : 0), dur - a);   // a cut-short sample still fades
      env.gain.setValueAtTime(a > 0 ? 0 : g, t);
      if (a > 0) env.gain.linearRampToValueAtTime(g, t + a);
      if (r > 0) { env.gain.setValueAtTime(g, t + dur - r); env.gain.linearRampToValueAtTime(0, t + dur); }
    }
    node.connect(env); node = env;
    if (v.pan) { pn = panner(ctx, v.pan); node.connect(pn); node = pn; }
    node.connect(v.into || strip.in);
    src.start(t, off); src.stop(t + dur + 0.03);
    track(strip, src, t + dur + 0.03);
  };

  /* One oscillator with a drawn envelope. Left out when the oscillator budget is used up. */
  Engine.prototype.tone = function (strip, t, v) {
    var self = this, ctx = this.ctx, osc, env;
    if (this.oscs >= MAX_OSC) return;
    osc = ctx.createOscillator(); env = ctx.createGain();
    if (v.wave) osc.setPeriodicWave(v.wave);
    osc.frequency.value = v.freq;
    env.gain.setValueCurveAtTime(scaled(v.curve, v.gain), t, v.dur);
    osc.connect(env); env.connect(v.into || strip.in);
    osc.start(t); osc.stop(t + v.dur + 0.03);
    this.oscs++;
    osc.addEventListener('ended', function () { self.oscs--; });
    track(strip, osc, t + v.dur + 0.03);
  };

  /* The gestures. Each runs as a method of the engine: (t = start time, o = cleaned options). */
  var SHOTS = {
    /* the seed touches the glass: a soft glassy ping with a little weight under it */
    seed: function (t, o) {
      var s = this.strip(0.38 * o.gain, o.pan, 0.4);
      this.voice(s, 'glass', t, { rate: HIGH[6] / GLASS_HZ * o.rate, lp: 6500 });                   // D6
      this.voice(s, 'glass', t + 0.015, { rate: HIGH[8] / GLASS_HZ * o.rate, gain: 0.28, lp: 7000 }); // A6, a hair late
      this.voice(s, 'thump', t, { rate: 2.3, gain: 0.2, lp: 480 });
      this.seal(s);
    },
    /* the locator answers: a low luminous tone whose surface ripples like rings on water */
    ring: function (t, o) {
      var s = this.strip(0.54 * o.gain, o.pan, 0.45), rip = this.ctx.createGain();
      rip.gain.setValueCurveAtTime(curve.ripple(), t, 3.6); rip.connect(s.in);
      this.tone(s, t, { freq: D3, gain: 0.36, dur: 3.6, curve: curve.strike(0.02, 3.2), into: rip });
      this.tone(s, t, { freq: A3 * 1.0015, gain: 0.28, dur: 3.6, curve: curve.strike(0.03, 3.6), into: rip });
      this.tone(s, t, { freq: D3 * 2.003, gain: 0.28, dur: 3.6, curve: curve.strike(0.04, 4.2), into: rip });
      // the luminous edge: soft-entering glass an octave and more above, which small speakers carry
      this.voice(s, 'glass', t + 0.02, { rate: HIGH[3] / GLASS_HZ, gain: 0.78, attack: 0.09, lp: 3200, into: rip });   // D5
      this.voice(s, 'glass', t + 0.05, { rate: HIGH[5] / GLASS_HZ, gain: 0.26, attack: 0.14, lp: 4200, into: rip });   // A5
      this.seal(s);
    },
    /* hairline roots of light spread over the glass: fine crackle that thickens and climbs */
    roots: function (t, o) {
      var d = o.dur || 5, s = this.strip(0.58 * o.gain, o.pan, 0.5);
      this.voice(s, 'crackle', t, { rate: 5 / d, curve: curve.swell(), hp: 1300, lp: [4200, 9500] });
      this.voice(s, 'sheen', t, { loop: true, dur: d + 0.8, gain: 0.5, curve: curve.bump(0.72), hp: 1500 });
      this.seal(s);
    },
    /* the pulse runs down the floor roots: a soft throb that quickens, grows and wanders */
    pulse: function (t, o) {
      var d = o.dur || 6, s = this.strip(0.46 * o.gain, o.pan, 0.3), beat = this.ctx.createGain(), soft = filter(this.ctx, 'lowpass', 1400);
      beat.gain.setValueCurveAtTime(curve.throb(d), t, d); beat.connect(soft); soft.connect(s.in);
      this.tone(s, t, { freq: D2, gain: 0.2, dur: d, curve: curve.flat(), into: beat });                                // weight, for speakers that have it
      this.tone(s, t, { freq: D3 * 1.003, wave: this.waves.warm, gain: 0.44, dur: d, curve: curve.flat(), into: beat }); // the body every speaker carries
      this.voice(s, 'noise', t, { loop: true, offset: this.rnd() * 4, dur: d, gain: 1.6, bp: [230, 430], q: 1.3, into: beat });
      if (s.pan) s.pan.setValueCurveAtTime(curve.sway(o.pan, 0.3, d), t, d);
      this.seal(s);
    },
    /* The tree lights from trunk to leaves. A cloud of soft glass tones that climbs: timing and
       pitch are loosened on purpose so it never reads as a scale or a tune. Low and centred at
       the trunk, high and wide at the leaves, with a rush of air and fine crackle at the top. */
    ignite: function (t, o) {
      var d = o.dur || 4, n = 26, rnd = this.rnd, s = this.strip(0.5 * o.gain, o.pan, 0.55), soft = filter(this.ctx, 'lowpass', 5200), i, x, rate;
      soft.connect(s.in);
      for (i = 0; i < n; i++) {
        x = i / (n - 1);
        rate = HIGH[clamp(Math.round(x * 10 + (rnd() - 0.5) * 2.6), 0, 10)] / GLASS_HZ * Math.pow(2, (rnd() - 0.5) / 100);
        this.voice(s, 'glass', t + d * 0.92 * Math.pow(x, 0.9) + (i ? (rnd() - 0.5) * 0.1 : 0), {
          rate: rate, gain: (0.16 + 0.2 * rnd()) * Math.pow(rate, -0.5) * (0.65 + 0.35 * x),
          attack: 0.015 + 0.05 * (1 - x), dur: 2.6, release: 0.5, pan: (rnd() * 2 - 1) * (0.1 + 0.65 * x), into: soft
        });
      }
      this.voice(s, 'crackle', t + d * 0.4, { offset: 2, rate: 1.2, dur: d * 0.8, gain: 0.45, curve: curve.bump(0.6), hp: 2600, lp: 9000 });
      this.voice(s, 'noise', t, { loop: true, offset: rnd() * 4, dur: d + 1, gain: 0.3, curve: curve.bump(0.7), bp: [480, 2600], q: 0.8 });
      this.tone(s, t, { freq: D3, gain: 0.2, dur: 3, curve: curve.strike(0.12, 3) });
      this.tone(s, t, { freq: A3, gain: 0.1, dur: 3, curve: curve.strike(0.16, 3) });
      this.seal(s);
    },
    /* the screens turn green: a soft low thump, then air opening above it */
    bloom: function (t, o) {
      var s = this.strip(0.5 * o.gain, o.pan, 0.32);
      this.voice(s, 'thump', t, { lp: 420 });
      this.voice(s, 'noise', t, { loop: true, offset: this.rnd() * 4, dur: 4.4, gain: 0.6, curve: curve.bump(0.3), bp: [650, 1900], q: 0.7 });
      this.voice(s, 'sheen', t + 0.25, { loop: true, dur: 4.6, gain: 0.85, curve: curve.bump(0.4) });
      this.tone(s, t, { freq: D3, gain: 0.18, dur: 3.8, curve: curve.bump(0.3) });
      this.tone(s, t, { freq: A3 * 0.9985, gain: 0.12, dur: 3.8, curve: curve.bump(0.36) });
      this.seal(s);
    },
    /* sparks lift off the crown */
    rise: function (t, o) {
      var d = o.dur || 3.2, rnd = this.rnd, s = this.strip(0.86 * o.gain, o.pan, 0.5), i, x;
      this.voice(s, 'crackle', t, { offset: 1.5, rate: 1.3, dur: d, gain: 0.8, curve: curve.bump(0.4), bp: [1700, 6200], q: 0.9 });
      this.voice(s, 'noise', t, { loop: true, offset: rnd() * 4, dur: d, gain: 0.25, curve: curve.bump(0.45), bp: [650, 3200], q: 1 });
      for (i = 0; i < 7; i++) {
        x = i / 6;
        this.voice(s, 'glass', t + d * 0.7 * Math.pow(x, 1.15) + rnd() * 0.08, {
          rate: HIGH[6 + clamp(Math.round(x * 4 + (rnd() - 0.5) * 1.5), 0, 4)] / GLASS_HZ,
          gain: 0.1 + 0.08 * rnd(), attack: 0.008, dur: 1.2, release: 0.35, pan: (rnd() * 2 - 1) * 0.8
        });
      }
      this.seal(s);
    },
    /* the drones: a few gentle high twinkles, scattered */
    drone: function (t, o) {
      var rnd = this.rnd, s = this.strip(0.32 * o.gain, o.pan, 0.6), soft = filter(this.ctx, 'lowpass', 7500), i, rate;
      soft.connect(s.in);
      for (i = 0; i < 9; i++) {
        rate = Math.min(GLASS_TOP, HIGH[6 + Math.floor(rnd() * 6)] / GLASS_HZ * o.rate);
        this.voice(s, 'glass', t + i * 0.27 + rnd() * 0.3, {
          rate: rate, gain: (0.4 + 0.6 * rnd()) * Math.pow(rate, -0.7), attack: 0.012, dur: 1.5, release: 0.5,
          pan: (rnd() * 2 - 1) * 0.85, into: soft
        });
      }
      this.seal(s);
    },
    /* a gold willow: a soft distant thump, then a long quiet fall of sparks */
    willow: function (t, o) {
      var s = this.strip(0.6 * o.gain, o.pan, 0.5);
      this.voice(s, 'thump', t, { rate: 1.1, gain: 0.75, attack: 0.015, lp: 240 });   // distance takes the edge off
      this.voice(s, 'noise', t, { offset: this.rnd() * 4, dur: 1.4, gain: 0.7, curve: curve.strike(0.04, 5), lp: 320 });
      this.voice(s, 'sparkle', t + 0.3, { rateTo: 0.78, gain: 0.7, curve: curve.strike(0.06, 2.2), hp: 1800, lp: 9000 });
      this.seal(s);
    },
    /* interface tick, barely there; pitch varies a little so repeats do not sound mechanical */
    tick: function (t, o) {
      var s = this.strip(0.07 * o.gain, o.pan, 0);
      this.voice(s, 'tick', t, { rate: (0.96 + 0.08 * this.rnd()) * o.rate });
      this.seal(s);
    },
    /* chapter change: a short movement of air. dir -1 travels right to left (forward in RTL), 1 the other way */
    whoosh: function (t, o) {
      var d = 1.3, s = this.strip(0.42 * o.gain, o.pan, 0.18);
      this.voice(s, 'noise', t, { loop: true, offset: this.rnd() * 4, dur: d, curve: curve.bump(0.4), bp: [320, 1150, 430], q: 0.85 });
      if (o.dir && s.pan) { s.pan.setValueAtTime(-0.7 * o.dir, t); s.pan.linearRampToValueAtTime(0.7 * o.dir, t + d); }
      this.seal(s);
    }
  };

  Engine.prototype.play = function (name, o) {
    var make = SHOTS[name], t, gap;
    if (!make) return;
    o = o || {};
    t = this.ctx.currentTime + 0.012 + clamp(num(o.delay, 0), 0, 600);
    gap = GAP[name] || GAP_DEFAULT;
    if ((this.last[name] !== undefined && Math.abs(t - this.last[name]) < gap) || this.strips >= MAX_STRIPS) return;
    this.last[name] = t;
    make.call(this, t, {
      gain: clamp(num(o.gain, 1), 0, 2),
      pan: clamp(num(o.pan, 0), -1, 1),
      rate: clamp(num(o.rate, 1), 0.5, 2),
      dur: num(o.dur, 0) > 0 ? clamp(+o.dur, 2, 12) : 0,
      dir: o.dir > 0 ? 1 : o.dir < 0 ? -1 : 0
    });
  };

  /* ------------------------------------------------------------------ facade */

  var store = R.store || { get: function (k, d) { return d; }, set: function () {} };
  var prefs = R.prefs || (R.prefs = { muted: false });
  var want = { scene: 'silence', intensity: 0, duck: 0 };   // what the page asked for, kept for unlock()
  var muted = !!prefs.muted, armed = false, dead = !AC;
  var ctx = null, engine = null, sleepTimer = 0, askedAt = 0, errors = [], bankMs = 0;

  function note(e) { if (errors.length < 20) errors.push(String((e && e.message) || e)); }
  function safe(fn) {
    return function () {
      try { return fn.apply(null, arguments); } catch (e) { note(e); }
    };
  }
  /* tell the rest of the site; a listener that throws is its own problem, never the sound's */
  function announce(name, data) {
    try { if (R.emit) R.emit(name, data); } catch (e) { note(e); }
  }
  function resume() {
    var p;
    askedAt = Date.now();
    try { p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) { note(e); }
  }
  function suspend() {
    var p;
    try { p = ctx.suspend(); if (p && p.catch) p.catch(function () {}); } catch (e) { note(e); }
  }
  /* Run or rest the context: silent and asleep while the page is hidden or the sound is muted.
     Hidden: sleep at once, so sound and picture pause and resume together. Muted: stay awake
     long enough for every gesture in the air to finish unheard, so nothing stale plays on unmute. */
  function power() {
    var on = !muted && !document.hidden;
    if (!engine) return;
    clearTimeout(sleepTimer);
    if (on) {
      if (ctx.state !== 'running') resume();
      engine.setMaster(true, 0.1);
    } else {
      engine.setMaster(false, 0.045);    // about a third of a second down to silence
      sleepTimer = setTimeout(function () { if (muted || document.hidden) suspend(); }, document.hidden ? HIDDEN_SLEEP : MUTED_SLEEP);
    }
  }
  /* if the browser parks the context by itself (a phone call, an autoplay policy), the next gesture wakes it */
  function wake() {
    if (engine && !muted && !document.hidden && ctx.state !== 'running') resume();
  }
  function boot() {
    var t;
    if (engine || dead) return;
    try {
      ctx = new AC();
      t = Date.now();
      engine = new Engine(ctx, bankFor(ctx.sampleRate), !muted && !document.hidden);
      bankMs = Date.now() - t;
      engine.intensity = want.intensity;
      engine.setScene(want.scene, 1.5);
      engine.duck(want.duck, 0);
      power();
    } catch (e) {
      note(e); dead = true; engine = null;
      try { if (ctx && ctx.close) ctx.close(); } catch (x) { /* nothing to close */ }
      ctx = null;
      return;
    }
    document.addEventListener('visibilitychange', safe(power));
    ['pointerdown', 'keydown', 'touchend'].forEach(function (type) { window.addEventListener(type, safe(wake), true); });
    Object.keys(banks).forEach(function (k) {          // a bank prepared for a rate the device does not run at: let it go
      if (+k !== ctx.sampleRate) { banks[k].stale = true; delete banks[k]; }
    });
    warm(ctx.sampleRate, engine);                      // the gesture samples, before the first gesture needs them
    announce('audio:unlocked', {});
  }
  /* may sounds be scheduled right now? Not into a sleeping context: they would all fire on waking */
  function live() {
    return !!engine && !muted && !document.hidden && (ctx.state === 'running' || Date.now() - askedAt < 1500);
  }

  R.Audio = {
    scenes: SCENE_NAMES.slice(),
    shots: SHOT_NAMES.slice(),

    unlock: safe(function () {
      if (dead) return false;
      armed = true;
      if (!engine) { if (!muted) boot(); }       // muted from a previous visit: wait for the unmute before spending anything
      else if (!muted && !document.hidden && ctx.state !== 'running') resume();
      return !dead;
    }),
    get unlocked() { return armed && !dead; },

    setScene: safe(function (name, o) {
      if (!SCENES[name]) return;
      want.scene = name;
      if (engine && engine.scene !== name) engine.setScene(name, clamp(num(o && o.fade, 2), 0.05, 60));
    }),
    play: safe(function (name, o) { if (live()) engine.play(name, o); }),
    setIntensity: safe(function (v) {
      v = num(v, NaN);
      if (v !== v) return;                                   // not a number: keep the value we have
      v = clamp(v, 0, 1);
      // a scrub sends a new value every frame: skip the ones that change nothing, but always land on the ends
      if (v === want.intensity || (Math.abs(v - want.intensity) < 0.002 && v !== 0 && v !== 1)) return;
      want.intensity = v;
      if (engine) engine.setIntensity(v);
    }),
    duck: safe(function (amount, seconds) {
      amount = num(amount, NaN);
      if (amount !== amount) return;
      amount = clamp(amount, 0, 1);
      if (amount === want.duck) return;
      want.duck = amount;
      if (engine) engine.duck(amount, clamp(num(seconds, 0.6), 0.03, 30));
    }),
    setMuted: safe(function (m) {
      var changed;
      m = !!m; changed = m !== muted;
      muted = m; prefs.muted = m;
      if (!m && armed && !engine) boot(); else power();      // the sound first, then the news
      if (changed) { store.set('muted', m); announce('audio:muted', { muted: m }); }
    }),
    get muted() { return muted; },
    set muted(m) { R.Audio.setMuted(m); },

    /* Offline twin of the live graph, for tests. `what` is a scene ('finale'), a gesture
       ('seed'), a combination ('finale@1+bloom': scene, @intensity, + gestures) or an object
       { scene, intensity, duck, shots: [{ name, at, opts }], script: [{ at, run(engine) }], probe: { freq, amp } }.
       Resolves with { peak, rms, peakDb, rmsDb, seconds, sampleRate, buffer }; never rejects. */
    _render: function (what, seconds, opt) {
      return new Promise(function (resolve) {
        var spec, sr, off, eng, done = false;
        function finish(buf, err) {
          var peak = 0, sq = 0, count = 0, c, d, i, v, rms;
          if (done) return;
          done = true;
          if (!buf) { note(err || 'offline rendering is not available'); resolve({ peak: 0, rms: 0, peakDb: -Infinity, rmsDb: -Infinity, seconds: 0, sampleRate: 0, buffer: null, error: String((err && err.message) || err || 'unavailable') }); return; }
          for (c = 0; c < buf.numberOfChannels; c++) {
            d = buf.getChannelData(c);
            for (i = 0; i < d.length; i++) { v = d[i]; sq += v * v; count++; if (v < 0) v = -v; if (v > peak) peak = v; }
          }
          rms = Math.sqrt(sq / (count || 1));
          resolve({ peak: peak, rms: rms, peakDb: dB(peak), rmsDb: dB(rms), seconds: buf.duration, sampleRate: buf.sampleRate, buffer: buf });
        }
        try {
          if (!OAC) { finish(null); return; }
          spec = parse(what);
          sr = (opt && opt.sampleRate) || 48000;
          seconds = +seconds > 0 ? +seconds : 6;
          off = new OAC(2, Math.ceil(sr * seconds), sr);
          eng = new Engine(off, bankFor(sr), true);
          eng.master.gain.setValueAtTime(0, 0);                 // the render begins mid-sound: fade it in
          eng.master.gain.linearRampToValueAtTime(1, 0.03);
          eng.intensity = clamp(+spec.intensity, 0, 1);
          eng.setScene(spec.scene || 'silence', 0);
          if (spec.duck) eng.duck(clamp(+spec.duck, 0, 1), 0);
          (spec.shots || []).forEach(function (s) {
            var o = {}, k;
            for (k in s.opts) o[k] = s.opts[k];
            o.delay = (s.at || 0) + (+o.delay || 0);
            eng.play(s.name, o);
          });
          if (spec.probe) (function (p) {                       // a bare sine into the master chain, to check its gain
            var osc = off.createOscillator(), g = off.createGain();
            osc.frequency.value = p.freq || 440; g.gain.value = p.amp;
            osc.connect(g); g.connect(eng.sum); osc.start(0);
          })(spec.probe);
          (spec.script || []).forEach(function (step) {         // live-style calls at exact moments of the render
            off.suspend(step.at).then(function () { try { step.run(eng); } catch (e) { note(e); } off.resume(); });
          });
          off.oncomplete = function (e) { finish(e.renderedBuffer); };
          var p = off.startRendering();
          if (p && p.then) p.then(function (buf) { finish(buf); }, function (e) { finish(null, e); });
        } catch (e) { finish(null, e); }
      });
    },
    /* for the dev harness */
    _state: function () {
      return {
        available: !!AC, offline: !!OAC, dead: dead, unlocked: armed && !dead, booted: !!engine, muted: muted,
        context: ctx ? ctx.state : 'none', sampleRate: ctx ? ctx.sampleRate : 0, time: ctx ? ctx.currentTime : 0,
        scene: want.scene, intensity: want.intensity, duck: want.duck,
        oscillators: engine ? engine.oscs : 0, gestures: engine ? engine.strips : 0, buildMs: bankMs, errors: errors.slice()
      };
    },
    get _engine() { return engine; }
  };

  /* 'finale@0.5+bloom+seed' → { scene, intensity, shots }. A lone gesture plays into silence. */
  function parse(what) {
    var spec = { scene: 'silence', intensity: 0, shots: [] }, at = 0.25;
    if (what && typeof what === 'object') return what;
    String(what || '').split('+').forEach(function (part) {
      var bits = part.split('@');
      if (SCENES[bits[0]]) { spec.scene = bits[0]; if (bits[1] != null) spec.intensity = +bits[1]; at = 1; }
    });
    String(what || '').split('+').forEach(function (part) {
      if (SHOTS[part]) spec.shots.push({ name: part, at: at });
    });
    return spec;
  }

  /* Prepare a bank while the page is idle, a piece at a time, so that neither the first touch
     nor the first gesture has to wait for it. Before any context exists the device rate is a
     guess (48 kHz, the usual one); boot() calls this again with the real rate and its engine. */
  function warm(sr, eng) {
    var bank = bankFor(sr), names = Object.keys(GEN).filter(function (n) { return !bank.data[n] || (eng && !eng.bufs[n]); }), i = 0;
    var idle = window.requestIdleCallback ? function (fn) { window.requestIdleCallback(fn, { timeout: 250 }); } : function (fn) { setTimeout(function () { fn(null); }, 60); };
    var waiting = Date.now();
    if (!names.length) return;
    (function next() {
      idle(function (deadline) {
        function spare() { return deadline && !deadline.didTimeout ? deadline.timeRemaining() : 0; }
        if (bank.stale) return;                       // the device turned out to run at another rate
        try {
          /* A piece takes a few milliseconds. Wait for a frame with that much to spare; under a
             heavy animation there is none, and then one late frame every quarter of a second is
             a better price than a long stall at the first touch. */
          if (!deadline || deadline.didTimeout || spare() > 6 || Date.now() - waiting > 250) {
            do {
              if (bank.step(names[i])) { if (eng) eng.buffer(names[i]); i++; }
            } while (i < names.length && spare() > 8);
            waiting = Date.now();
          }
        } catch (e) { note(e); return; }
        if (i < names.length) next();
      });
    })();
  }
  if (AC && !muted && R.frozenTime == null) {       // frozen time means a screenshot run: stay out of its way
    if (document.readyState === 'complete') warm(48000);
    else window.addEventListener('load', function () { setTimeout(function () { warm(48000); }, 300); });
  }
})();
