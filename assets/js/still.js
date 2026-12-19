/* Roots of the Future · picture renderer  (written by the lead; see _dev/SPEC.md 6.2)
   Draws the concept pictures in Zaid/refs on a canvas as if through one lens:
   - fit: 'cover' fills the frame; 'band' (tall phone screens) shows the picture as a wide
     window with soft edges over a dark, blurred copy of itself; 'auto' picks between them.
   - a camera: view = { zoom, fx, fy } keeps an image pixel at the centre of the frame.
   - cross-dissolves between pictures, each picture keeping its own camera, light and overlays.
   - light: overlays (additive drawing in image coordinates), reveal (the picture lit through a
     soft mask, dim elsewhere) and wash (a colour grade).
   - a lens: highlight bloom, vignette and a fine moving grain, so a small picture reads as a
     photograph on a large screen instead of an enlargement.
   - living pictures: a picture may carry a film clip (Zaid/media). The clip plays silently in
     the picture's place, through the same camera, light and lens, and rests on its last frame.

   Safe from the file protocol: pixels are never read back from a canvas that drew a picture.

   const s = Roots.Still.create(canvas, { maxPixels });
   s.load(src, opts) → Promise          cut to a picture
   s.swap(src, seconds, opts) → Promise dissolve to a picture; resolves when it starts to show
   s.set(opts)                          restyle the picture that is up
     opts: { fit, view, overlays, reveal, wash, dim, band, mend, clip }   every new picture starts from defaults
     band: { centre, height, maxZoom }  the wide window on tall screens, as fractions of the
                                        canvas height (0.37, 0.46) and the most the sides may be cropped (1.9)
     clip: { src, lead, fit, from, loop, mix, wait, poster, armed, force, onstate }   only with load and swap
       src      the film clip. It is never heard here.
       lead     'first': the clip opens on this very picture, so the picture shows at once and the clip
                takes over when it is ready.  'none': the clip is its own picture; it is waited for, and
                the still is only the stand-in if the clip cannot play.
       fit      { s, cx, cy }: the window of the still that the clip's frame covers, in fractions of the
                still (1, 0.5, 0.5 = the same framing)
       from     second to start from          loop    true = repeat; false = play once, rest on the last frame
       mix      seconds for the clip to take over from the still (0.6)
       wait     longest wait for a clip that leads with its own picture (2.5)
       poster   second shown when motion is reduced (the clip does not play then)
       armed    true = stand on the `from` frame until s.playClip()
       force    true = the visitor asked for this clip, so it plays even when motion is reduced
       onstate  function (state, info): 'playing' | 'held' | 'failed'
     A frozen clock (?t=3) shows the clip's frame three seconds after `from`, without playing.
   s.fit, s.view, s.overlays, s.reveal, s.wash, s.dim   act on the incoming picture while one is
                                        loading, otherwise on the picture that is up
   s.setView(view); s.tweenView(view, seconds, easeName) → Promise
   s.draw(time); s.resize();
   s.toScreen(x, y) → { x, y, s } canvas px     s.toCss(x, y) → { x, y, s } CSS px
   s.window() → { x, y, w, h } CSS px of the part of the canvas the picture occupies
   s.grain, s.vignette, s.bloom         0..1 lens controls for the whole canvas
   s.clipInfo() → { state, time, duration, from } of the clip on the picture that is up, or null
   s.replayClip()                       run that clip again from its start
   s.playClip()                         let an armed clip go
   s.holdClip(on)                       a chapter's own pause for the clips
   s.setPaused(on)                      the page holds every clip (the film is open, the picture is hidden)
   s.preload(clip)                      open a clip ahead of the picture that will use it
   overlay:  function (ctx, toScreen, time, pxPerImagePx, fade)   toScreen([x, y]) → [x, y]
   mend:     function (ctx, toScreen, time, pxPerImagePx)   paint over a detail; it becomes part of the picture
   reveal:   function (g, w, h, toMask, time)   draw WHITE where the picture should be lit */
(function () {
  'use strict';
  var R = window.Roots;
  var IW = 832, IH = 466;                       /* nominal picture size; the real one is read on load */
  var BG = '#04060a';

  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function normView(v, base) {
    v = v || {}; base = base || { zoom: 1, fx: IW / 2, fy: IH / 2 };
    return {
      zoom: Math.max(1, isFinite(+v.zoom) && v.zoom != null ? +v.zoom : base.zoom),
      fx: isFinite(+v.fx) && v.fx != null ? +v.fx : base.fx,
      fy: isFinite(+v.fy) && v.fy != null ? +v.fy : base.fy
    };
  }

  /* one mid-grey noise tile shared by every instance */
  var grainTile = null;
  function grainOf() {
    if (grainTile) return grainTile;
    var n = 192, c = canvasOf(n, n), g = c.getContext('2d'), d = g.createImageData(n, n), rnd = R.rng(977), i, v;
    for (i = 0; i < n * n; i++) {
      v = 128 + ((rnd() + rnd() + rnd()) / 3 - 0.5) * 230;
      d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v < 0 ? 0 : v > 255 ? 255 : v;
      d.data[i * 4 + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    grainTile = c;
    return c;
  }

  /* ---------- film clips ---------- */
  function fitOf(f) {
    f = f || {};
    var s = isFinite(+f.s) && +f.s > 0 ? +f.s : 1;
    return { s: s, cx: f.cx == null || !isFinite(+f.cx) ? 0.5 : +f.cx, cy: f.cy == null || !isFinite(+f.cy) ? 0.5 : +f.cy };
  }
  function covers(f) {
    return f.cx - f.s / 2 <= 0.002 && f.cx + f.s / 2 >= 0.998 && f.cy - f.s / 2 <= 0.002 && f.cy + f.s / 2 >= 0.998;
  }

  /* A <video> that is never put on the page and never heard. States:
     loading → ready → playing → held (rests on its last frame), or failed, or closed. */
  function Clip(spec) {
    var me = this, v = document.createElement('video');
    this.v = v; this.src = String(spec.src);
    this.state = 'loading';
    this.want = false;                 /* its picture is on screen */
    this.paused = false;               /* held back by the page */
    this.live = false;                 /* a frame of the clip may be drawn */
    this.shownAt = null;               /* ticker time when it first reached the screen */
    this.bloomC = null; this.wideC = null; this.lastT = -1;
    this.waiters = [];
    this.adopt(spec);
    v.muted = true; v.defaultMuted = true; v.volume = 0;
    v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.preload = 'auto';
    try { v.disableRemotePlayback = true; v.disablePictureInPicture = true; } catch (e) { /* older browsers */ }
    v.addEventListener('loadeddata', function () { me._arm(); });
    v.addEventListener('seeked', function () { if (me.state === 'loading' && me._seeking) { me._seeking = false; me._ready(); } });
    v.addEventListener('playing', function () {
      if (me.state === 'closed' || me.state === 'failed') return;
      if (me.state === 'ready' || me.state === 'held') me._set('playing');
      me.live = true;
    });
    v.addEventListener('ended', function () { if (!me.loop && me.state === 'playing') me._set('held'); });
    v.addEventListener('error', function () { me._fail(); });
    v.src = this.src;
    try { v.load(); } catch (e) { /* the error event follows */ }
  }
  Clip.prototype.adopt = function (spec) {
    this.from = Math.max(0, +spec.from || 0);
    this.loop = !!spec.loop;
    this.lead = spec.lead === 'none' ? 'none' : 'first';
    this.fit = fitOf(spec.fit);
    this.covers = covers(this.fit);
    this.mix = spec.mix == null ? 0.6 : Math.max(0, +spec.mix);
    this.wait = spec.wait == null ? 2.5 : Math.max(0, +spec.wait);
    this.poster = spec.poster == null ? null : Math.max(0, +spec.poster);
    this.armed = !!spec.armed;         /* stands on its first frame until Still.playClip() */
    this.force = !!spec.force;         /* the visitor asked for it: it plays even when motion is reduced */
    this.onstate = typeof spec.onstate === 'function' ? spec.onstate : null;
    this.v.loop = this.loop;
    return this;
  };
  Clip.prototype._set = function (state) {
    if (this.state === 'closed' || this.state === state) return;
    this.state = state;
    if (this.onstate && (state === 'playing' || state === 'held' || state === 'failed')) {
      try { this.onstate(state, this.info()); } catch (e) { /* a listener must not stop the picture */ }
    }
  };
  Clip.prototype._settle = function () { var w = this.waiters; this.waiters = []; w.forEach(function (fn) { try { fn(); } catch (e) { /* ignore */ } }); };
  /* where the clip should stand before it runs */
  Clip.prototype._start = function () {
    var d = this.v.duration, end = isFinite(d) && d > 0 ? Math.max(0, d - 0.05) : 1e9;
    if (this.armed) return Math.min(end, this.from);
    if (R.frozenTime != null) return Math.min(end, this.from + Math.max(0, R.frozenTime));
    if (R.prefs.reducedMotion && !this.force && this.poster != null) return Math.min(end, this.poster);
    return Math.min(end, this.from);
  };
  Clip.prototype._arm = function () {
    if (this.state !== 'loading') return;
    var t = this._start();
    if (Math.abs(this.v.currentTime - t) > 0.02) { this._seeking = true; try { this.v.currentTime = t; } catch (e) { this._seeking = false; this._ready(); } }
    else this._ready();
  };
  Clip.prototype._ready = function () {
    if (this.state !== 'loading') return;
    this.state = 'ready';
    this._settle();
    if (this.want) this.run();
  };
  Clip.prototype._fail = function () {
    if (this.state === 'closed' || this.state === 'failed') return;
    this.live = false;
    this._set('failed');
    this._settle();
  };
  /* call fn once the clip can show a frame, or has failed */
  Clip.prototype.whenSettled = function (fn) { if (this.state === 'loading') this.waiters.push(fn); else fn(); };
  Clip.prototype.still = function () { return R.frozenTime != null || (R.prefs.reducedMotion && !this.force); };
  Clip.prototype.run = function () {
    var me = this, v = this.v;
    this.want = true;
    if (this.state !== 'ready' && this.state !== 'held') return;
    if (this.still() || this.armed) { this.live = true; return; }   /* one frame, no motion */
    if (this.paused) return;
    var p;
    try { p = v.play(); } catch (e) { this._fail(); return; }
    if (p && p.catch) p.catch(function () {
      /* refused (power saving, a policy) or interrupted by a pause: keep the frame we have */
      if (me.state === 'ready' && !me.paused && v.paused && v.readyState >= 2) me.live = true;
    });
  };
  Clip.prototype.replay = function () {
    var v = this.v;
    if (this.state !== 'playing' && this.state !== 'held' && this.state !== 'ready') return;
    if (this.still()) return;
    try { v.currentTime = this.from; } catch (e) { return; }
    if (this.state === 'held') this.state = 'ready';
    this.run();
  };
  /* an armed clip is let go */
  Clip.prototype.go = function () {
    if (!this.armed) return;
    this.armed = false;
    if (this.want) this.run();
  };
  Clip.prototype.hold = function (on) {
    this.paused = !!on;
    if (on) { if (!this.v.paused) { try { this.v.pause(); } catch (e) { /* ignore */ } } }
    else if (this.want && (this.state === 'playing' || this.state === 'ready') && this.v.paused && !this.v.ended) this.run();
  };
  Clip.prototype.close = function () {
    if (this.state === 'closed') return;
    var v = this.v;
    this.state = 'closed'; this.live = false; this.want = false; this.onstate = null;
    this._settle();
    try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { /* ignore */ }
  };
  Clip.prototype.info = function () {
    var v = this.v;
    return { state: this.state, time: v.currentTime || 0, duration: isFinite(v.duration) ? v.duration : 0, from: this.from, src: this.src };
  };
  /* how much of the picture is the clip right now, 0..1 */
  Clip.prototype.share = function (time) {
    if (!this.live || this.state === 'failed' || this.state === 'closed' || this.v.readyState < 2) return 0;
    if (this.shownAt == null) this.shownAt = time;
    if (this.lead === 'none' || R.frozenTime != null || !(this.mix > 0)) return 1;
    return R.smooth((time - this.shownAt) / this.mix);
  };
  /* highlights of the frame that is up, for the bloom */
  Clip.prototype.glow = function () {
    var v = this.v;
    if (v.readyState < 2) return;
    if (this.bloomC && v.currentTime === this.lastT) return;
    this.lastT = v.currentTime;
    var bw = 104, bh = Math.max(1, Math.round(bw * (v.videoHeight || 9) / (v.videoWidth || 16)));
    if (!this.bloomC) {
      this.bloomC = canvasOf(bw, bh); this.bg = this.bloomC.getContext('2d');
      this.wideC = canvasOf(26, Math.max(1, Math.round(26 * bh / bw))); this.wg = this.wideC.getContext('2d');
    }
    var g = this.bg;
    try {
      g.globalCompositeOperation = 'source-over'; g.drawImage(v, 0, 0, bw, bh);
      g.globalCompositeOperation = 'multiply'; g.drawImage(v, 0, 0, bw, bh); g.drawImage(v, 0, 0, bw, bh);
      this.wg.drawImage(this.bloomC, 0, 0, this.wideC.width, this.wideC.height);
    } catch (e) { /* a frame that is not there yet */ }
  };

  function Layer(opts) {
    opts = opts || {};
    this.img = null; this.src = ''; this.iw = IW; this.ih = IH;
    this.fit = opts.fit || 'auto';
    this.view = normView(opts.view);
    this.tw = null;
    this.overlays = opts.overlays ? opts.overlays.slice() : [];
    this.reveal = opts.reveal || null;
    this.dim = opts.dim == null ? 0.1 : opts.dim;
    this.wash = opts.wash || null;
    this.mend = typeof opts.mend === 'function' ? opts.mend : null;
    this.band = bandOf(opts.band);
    this.clip = null;                  /* a Clip, when the picture moves */
    this.vm = 0;                       /* this frame's share of the clip in the picture */
    this.X = null;
  }
  function bandOf(b) {
    b = b || {};
    return { centre: b.centre == null ? 0.37 : b.centre, height: b.height == null ? 0.46 : b.height, maxZoom: b.maxZoom == null ? 1.9 : b.maxZoom };
  }

  /* small derived pictures: highlights for the bloom, and a dark blur for the band backdrop */
  function prepare(L) {
    var img = L.img;
    L.iw = img.naturalWidth || IW; L.ih = img.naturalHeight || IH;
    var bw = 104, bh = Math.max(1, Math.round(bw * L.ih / L.iw));
    var b = canvasOf(bw, bh), g = b.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, bw, bh);
    g.globalCompositeOperation = 'multiply';      /* cube the values: only the highlights survive */
    g.drawImage(img, 0, 0, bw, bh);
    g.drawImage(img, 0, 0, bw, bh);
    L.bloomC = b;
    var w = canvasOf(26, Math.max(1, Math.round(26 * L.ih / L.iw)));
    w.getContext('2d').drawImage(b, 0, 0, w.width, w.height);
    L.wideC = w;
    var t = canvasOf(32, Math.max(1, Math.round(32 * L.ih / L.iw))), tg = t.getContext('2d');
    tg.imageSmoothingQuality = 'high';
    tg.drawImage(img, 0, 0, t.width, t.height);
    tg.fillStyle = 'rgba(4,6,10,0.7)';
    tg.fillRect(0, 0, t.width, t.height);
    L.tinyC = t;
  }

  /* where the picture sits on a W x H canvas */
  function xform(L, W, H) {
    var iw = L.iw, ih = L.ih, v = L.view, band = L.band;
    var isBand = L.fit === 'band' || (L.fit !== 'cover' && H > W * 1.15);
    var s, ox, oy, y0 = 0, y1 = H;
    if (!isBand) {
      s = Math.max(W / iw, H / ih) * v.zoom;
      ox = R.clamp(W / 2 - v.fx * s, W - iw * s, 0);
      oy = R.clamp(H / 2 - v.fy * s, H - ih * s, 0);
    } else {
      var base = W / iw;
      var boost = R.clamp((H * band.height) / (ih * base), 1, band.maxZoom);
      var bh = ih * base * boost, cy = H * band.centre;
      y0 = Math.max(0, cy - bh / 2); y1 = Math.min(H, y0 + bh);
      s = base * boost * v.zoom;
      ox = R.clamp(W / 2 - v.fx * s, W - iw * s, 0);
      oy = R.clamp((y0 + y1) / 2 - v.fy * s, y1 - ih * s, y0);
    }
    return { s: s, ox: ox, oy: oy, band: isBand, y0: y0, y1: y1 };
  }

  function paintImage(g, L, X, alpha, bloom) {
    var w = L.iw * X.s, h = L.ih * X.s, c = L.clip, vm = c ? L.vm : 0;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    if (vm < 1 || !c.covers) {
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha;
      g.drawImage(L.img, X.ox, X.oy, w, h);
      if (bloom > 0 && L.bloomC && vm < 1) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = alpha * (1 - vm) * bloom * 0.55; g.drawImage(L.bloomC, X.ox, X.oy, w, h);
        g.globalAlpha = alpha * (1 - vm) * bloom * 0.4; g.drawImage(L.wideC, X.ox, X.oy, w, h);
      }
    }
    if (vm > 0) {
      /* the clip's frame, laid where it belongs on the still */
      var f = c.fit, vw = w * f.s, vh = h * f.s, vx = X.ox + (f.cx - f.s / 2) * w, vy = X.oy + (f.cy - f.s / 2) * h;
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha * vm;
      try { g.drawImage(c.v, vx, vy, vw, vh); } catch (e) { /* no frame yet: the still is underneath */ }
      if (bloom > 0 && c.bloomC) {
        /* a real 1080p frame needs less help than an enlarged still */
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = alpha * vm * bloom * 0.3; g.drawImage(c.bloomC, vx, vy, vw, vh);
        g.globalAlpha = alpha * vm * bloom * 0.26; g.drawImage(c.wideC, vx, vy, vw, vh);
      }
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }

  function stepTween(L, time) {
    var tw = L && L.tw;
    if (!tw) return;
    if (tw.t0 == null) { tw.t0 = time; tw.from = normView(L.view); }
    var u = tw.dur > 0 ? R.clamp01((time - tw.t0) / tw.dur) : 1, k = (R.ease[tw.ease] || R.ease.inOut)(u);
    L.view = {
      zoom: tw.from.zoom * Math.pow(tw.to.zoom / tw.from.zoom, k),
      fx: R.lerp(tw.from.fx, tw.to.fx, k),
      fy: R.lerp(tw.from.fy, tw.to.fy, k)
    };
    if (u >= 1) { L.tw = null; tw.done(); }
  }
  function endTween(L) { if (L && L.tw) { var tw = L.tw; L.tw = null; tw.done(); } }
  /* a picture that leaves the stage for good */
  function retire(L) { if (!L) return; endTween(L); if (L.clip) { L.clip.close(); } }

  /* this frame's share of the clip in a picture; true while the picture is moving */
  function stepClip(L, time) {
    var c = L && L.clip;
    if (!c) return false;
    var vm = c.share(time);
    L.vm = vm;
    if (vm > 0) c.glow();
    return c.state === 'playing' || (vm > 0 && vm < 1);
  }

  function Still(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.maxPixels = opts.maxPixels || 2600000;
    this.grain = opts.grain == null ? 0.55 : opts.grain;
    this.vignette = opts.vignette == null ? 0.4 : opts.vignette;
    this.bloom = opts.bloom == null ? 0.5 : opts.bloom;
    this.cur = null; this.prev = null; this.pending = null;
    this._blank = new Layer();
    this.mixT0 = null; this.mixDur = 0;
    this.size = null; this._sig = ''; this._vig = null; this._vigKey = '';
    this._off = {};
    this._paused = false; this._held = false; this._away = !!document.hidden;
    this._ahead = [];                  /* clips opened ahead of their picture */
    /* a page that is put away stops drawing, so its clips stand still with it */
    var me = this;
    document.addEventListener('visibilitychange', function () { me._away = !!document.hidden; me._hold(); });
  }

  Still.prototype._target = function () { return this.pending || this.cur || this._blank; };
  ['fit', 'overlays', 'reveal', 'wash', 'dim', 'band', 'mend'].forEach(function (k) {
    Object.defineProperty(Still.prototype, k, {
      get: function () { return this._target()[k]; },
      set: function (v) { this._target()[k] = k === 'overlays' ? (v || []) : k === 'band' ? bandOf(v) : v; }
    });
  });
  Object.defineProperty(Still.prototype, 'view', {
    get: function () { return this._target().view; },
    set: function (v) { this.setView(v); }
  });

  Still.prototype.set = function (opts) {
    opts = opts || {};
    var L = this._target();
    L.fit = opts.fit || 'auto';
    L.overlays = opts.overlays ? opts.overlays.slice() : [];
    L.reveal = opts.reveal || null;
    L.wash = opts.wash || null;
    L.mend = typeof opts.mend === 'function' ? opts.mend : null;
    L.dim = opts.dim == null ? 0.1 : opts.dim;
    L.band = bandOf(opts.band);
    if (opts.view) this.setView(opts.view);
    return this;
  };

  Still.prototype.setView = function (v) {
    var L = this._target();
    endTween(L);
    L.view = normView(v, L.view);
    return this;
  };

  Still.prototype.tweenView = function (v, seconds, easeName) {
    var L = this._target(), to = normView(v, L.view);
    endTween(L);
    if (!(seconds > 0) || R.frozenTime != null || R.prefs.reducedMotion) { L.view = to; return Promise.resolve(); }
    return new Promise(function (resolve) {
      L.tw = { to: to, dur: seconds, ease: easeName || 'inOut', t0: null, from: null, done: resolve };
    });
  };

  /* ---------- clips ---------- */
  Still.prototype._clipFor = function (spec) {
    if (!spec || !spec.src || typeof document.createElement('video').play !== 'function') return null;
    for (var i = 0; i < this._ahead.length; i++) {
      var c = this._ahead[i];
      if (c.src === String(spec.src) && c.state !== 'failed' && c.state !== 'closed') {
        this._ahead.splice(i, 1);
        var from = c.from;
        c.adopt(spec);
        if (c.state === 'ready' && Math.abs(c._start() - c.v.currentTime) > 0.02) { c.state = 'loading'; c._arm(); }
        else if (c.state === 'loading' && from !== c.from && c.v.readyState >= 2) c._arm();
        return c;
      }
    }
    var made;
    try { made = new Clip(spec); } catch (e) { return null; }
    return made;
  };
  Still.prototype.preload = function (spec) {
    if (!spec || !spec.src || R.prefs.reducedMotion) return;
    for (var i = 0; i < this._ahead.length; i++) if (this._ahead[i].src === String(spec.src)) return;
    var c;
    try { c = new Clip(spec); } catch (e) { return; }
    this._ahead.push(c);
    while (this._ahead.length > 2) this._ahead.shift().close();
  };
  Still.prototype.clipInfo = function () { var c = this.cur && this.cur.clip; return c ? c.info() : null; };
  Still.prototype.replayClip = function () { var c = this.cur && this.cur.clip; if (c) { c.replay(); this._sig = ''; } };
  /* start a clip that was asked for with armed: true */
  Still.prototype.playClip = function () { var L = this.pending || this.cur, c = L && L.clip; if (c) { c.go(); this._sig = ''; } };
  Still.prototype._hold = function () {
    var on = this._paused || this._held || this._away;
    [this.cur, this.prev, this.pending].forEach(function (L) { if (L && L.clip) L.clip.hold(on); });
  };
  /* the page holds every clip back while the pictures cannot be seen */
  Still.prototype.setPaused = function (on) { on = !!on; if (this._paused !== on) { this._paused = on; this._hold(); } };
  /* a chapter's own pause button */
  Still.prototype.holdClip = function (on) { on = !!on; if (this._held !== on) { this._held = on; this._hold(); } };

  Still.prototype._request = function (src, seconds, opts, cut) {
    var me = this, L = new Layer(opts), img = new window.Image();
    if (this.pending) { var old = this.pending; this.pending = null; retire(old); if (old.settle) old.settle(); }   /* a newer request wins */
    this.pending = L; L.src = src;
    if (opts && opts.clip) { L.clip = this._clipFor(opts.clip); if (L.clip && (this._paused || this._held || this._away)) L.clip.paused = true; }
    return new Promise(function (resolve, reject) {
      var settled = false;
      L.settle = function () { if (!settled) { settled = true; resolve(); } };
      function commit() {
        if (me.pending !== L) { retire(L); L.settle(); return; }
        me.pending = null;
        if (cut || !me.cur || !me.cur.img || !(seconds > 0) || R.frozenTime != null) { retire(me.prev); retire(me.cur); me.prev = null; }
        else { retire(me.prev); me.prev = me.cur; me.mixT0 = null; me.mixDur = seconds; }
        me.cur = L; me._sig = '';
        if (L.clip) L.clip.run();
        L.settle();
      }
      img.onload = function () {
        if (me.pending !== L) { retire(L); L.settle(); return; }
        L.img = img;
        try { prepare(L); } catch (e) { /* the picture still shows without its bloom */ }
        var c = L.clip;
        /* a clip that is its own picture is waited for, and so is any clip when one exact frame was asked for */
        if (c && c.state === 'loading' && (c.lead === 'none' || R.frozenTime != null)) {
          var done = false, timer = 0;
          var go = function () { if (done) return; done = true; window.clearTimeout(timer); commit(); };
          timer = window.setTimeout(go, Math.max(0, R.frozenTime != null ? Math.max(c.wait, 6) : c.wait) * 1000);
          c.whenSettled(go);
          return;
        }
        commit();
      };
      img.onerror = function () {
        if (me.pending === L) me.pending = null;
        retire(L);
        if (!settled) { settled = true; reject(new Error('picture not found: ' + src)); }
      };
      img.src = src;
    });
  };
  Still.prototype.load = function (src, opts) { return this._request(src, 0, opts, true); };
  Still.prototype.swap = function (src, seconds, opts) { return this._request(src, seconds == null ? 0.9 : seconds, opts, false); };

  Still.prototype.resize = function () {
    this.size = R.fitCanvas(this.canvas, this.maxPixels);
    this._sig = '';
    return this.size;
  };

  /* an offscreen canvas the size of the main one, made on first use */
  Still.prototype._canvas = function (name, w, h) {
    var o = this._off[name];
    if (!o) { o = this._off[name] = { c: canvasOf(w, h) }; o.g = o.c.getContext('2d'); }
    if (o.c.width !== w || o.c.height !== h) { o.c.width = w; o.c.height = h; }
    return o;
  };

  Still.prototype._mask = function (L, time) {
    var mw = 208, mh = Math.max(1, Math.round(mw * L.ih / L.iw));
    var a = this._canvas('maskA', mw, mh), b = this._canvas('maskB', 52, Math.max(1, Math.round(mh / 4))), f = this._canvas('maskF', mw, mh);
    a.g.setTransform(1, 0, 0, 1, 0, 0); a.g.globalAlpha = 1; a.g.globalCompositeOperation = 'source-over';
    a.g.clearRect(0, 0, mw, mh);
    a.g.save(); a.g.fillStyle = '#fff'; a.g.strokeStyle = '#fff'; a.g.lineCap = 'round'; a.g.lineJoin = 'round';
    try { L.reveal(a.g, mw, mh, function (p, y) { var x = p; if (p && p.length) { x = p[0]; y = p[1]; } return [x * mw / L.iw, y * mh / L.ih]; }, time); } catch (e) { /* an unlit frame is better than a broken one */ }
    a.g.restore();
    b.g.clearRect(0, 0, b.c.width, b.c.height); b.g.drawImage(a.c, 0, 0, b.c.width, b.c.height);
    f.g.globalCompositeOperation = 'source-over'; f.g.clearRect(0, 0, mw, mh);
    f.g.imageSmoothingEnabled = true; f.g.imageSmoothingQuality = 'high';
    f.g.drawImage(b.c, 0, 0, mw, mh);                /* a wide soft halo */
    f.g.globalCompositeOperation = 'lighter'; f.g.drawImage(a.c, 0, 0);
    return f.c;
  };

  Still.prototype._paint = function (L, alpha, time) {
    var W = this.size.w, H = this.size.h, ctx = this.ctx, X = xform(L, W, H);
    L.X = X;
    var washOn = L.wash && L.wash.amount > 0 && L.wash.color;
    if (!X.band && !L.reveal && !washOn && !L.mend) { paintImage(ctx, L, X, alpha, this.bloom); return; }

    var o = this._canvas('comp', W, H), g = o.g, iw = L.iw * X.s, ih = L.ih * X.s;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    paintImage(g, L, X, 1, this.bloom);
    if (L.mend) {
      g.save();
      try { L.mend(g, function (p, y) { var x = p; if (p && p.length) { x = p[0]; y = p[1]; } return [X.ox + x * X.s, X.oy + y * X.s]; }, time, X.s); } catch (e) { /* the picture shows unmended */ }
      g.restore();
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    if (L.reveal) {
      g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 1 - R.clamp01(L.dim);
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      var mask = this._mask(L, time), l = this._canvas('lit', W, H);
      l.g.setTransform(1, 0, 0, 1, 0, 0); l.g.globalAlpha = 1; l.g.globalCompositeOperation = 'source-over';
      l.g.clearRect(0, 0, W, H);
      paintImage(l.g, L, X, 1, this.bloom);
      l.g.globalCompositeOperation = 'destination-in'; l.g.imageSmoothingEnabled = true; l.g.imageSmoothingQuality = 'high';
      l.g.drawImage(mask, X.ox, X.oy, iw, ih);
      l.g.globalCompositeOperation = 'source-over';
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      g.drawImage(l.c, 0, 0);
    }
    if (washOn) {
      /* 'color' keeps the picture's light and takes the hue of the wash */
      g.save(); g.beginPath(); g.rect(X.ox, X.oy, iw, ih); g.clip();
      g.globalCompositeOperation = 'color'; g.globalAlpha = R.clamp01(L.wash.amount);
      g.fillStyle = R.rgba(L.wash.color, 1); g.fillRect(0, 0, W, H);
      g.restore();
    }
    if (X.band) {
      var span = X.y1 - X.y0, f = 0.13, grad = g.createLinearGradient(0, X.y0, 0, X.y1);
      grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(f, 'rgba(0,0,0,1)');
      grad.addColorStop(1 - f, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
      if (span < H) {
        g.globalCompositeOperation = 'destination-over';
        if (L.tinyC) {
          var ts = Math.max(W / L.tinyC.width, H / L.tinyC.height) * 1.1;
          g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
          g.drawImage(L.tinyC, (W - L.tinyC.width * ts) / 2, (H - L.tinyC.height * ts) / 2, L.tinyC.width * ts, L.tinyC.height * ts);
        }
        g.fillStyle = BG; g.fillRect(0, 0, W, H);
      }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = alpha;
    ctx.drawImage(o.c, 0, 0);
    ctx.globalAlpha = 1;
  };

  Still.prototype._light = function (L, alpha, time) {
    if (!L.overlays.length || alpha <= 0.002 || !L.X) return;
    var X = L.X, W = this.size.w, H = this.size.h, ctx = this.ctx;
    var toScreen = function (p, y) { var x = p; if (p && p.length) { x = p[0]; y = p[1]; } return [X.ox + x * X.s, X.oy + y * X.s]; };
    var direct = alpha >= 0.998, o = direct ? null : this._canvas('fx', W, H), g = direct ? ctx : o.g;
    if (!direct) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); }
    for (var i = 0; i < L.overlays.length; i++) {
      g.save();
      g.globalAlpha = 1; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
      try { L.overlays[i](g, toScreen, time, X.s, alpha); } catch (e) { /* one bad overlay must not stop the frame */ }
      g.restore();
    }
    if (!direct) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha;
      ctx.drawImage(o.c, 0, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
  };

  Still.prototype._lens = function (time) {
    var ctx = this.ctx, W = this.size.w, H = this.size.h;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.vignette > 0) {
      var key = W + 'x' + H + '@' + this.vignette;
      if (this._vigKey !== key) {
        var gr = ctx.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.34, W / 2, H * 0.48, Math.hypot(W, H) * 0.6);
        gr.addColorStop(0, 'rgba(0,0,0,0)');
        gr.addColorStop(1, 'rgba(0,0,0,' + R.clamp01(this.vignette).toFixed(3) + ')');
        this._vig = gr; this._vigKey = key;
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = this._vig;
      ctx.fillRect(0, 0, W, H);
    }
    if (this.grain > 0) {
      var t = grainOf();
      if (!this._pat) this._pat = ctx.createPattern(t, 'repeat');
      var k = R.prefs.reducedMotion ? 0 : Math.floor(time * 24);
      var sc = Math.max(1, this.size.dpr * 1.05), ox = Math.floor(hash(k) * t.width), oy = Math.floor(hash(k + 57) * t.height);
      ctx.save();
      ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.2 * R.clamp01(this.grain);
      ctx.scale(sc, sc); ctx.translate(-ox, -oy);
      ctx.fillStyle = this._pat;
      ctx.fillRect(ox, oy, W / sc + 1, H / sc + 1);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  };

  Still.prototype.draw = function (time) {
    if (time == null) time = R.ticker.time;
    if (!this.size) this.resize();
    var W = this.size.w, H = this.size.h, ctx = this.ctx, cur = this.cur, prev = this.prev;
    stepTween(cur, time); stepTween(prev, time);

    var m = 1;
    if (prev) {
      if (this.mixT0 == null) this.mixT0 = time;
      m = this.mixDur > 0 && R.frozenTime == null ? R.clamp01((time - this.mixT0) / this.mixDur) : 1;
      if (m >= 1) { retire(prev); prev = this.prev = null; m = 1; }
    }
    var moving = stepClip(cur, time);
    if (stepClip(prev, time)) moving = true;

    /* an idle picture is only repainted when the grain moves on (24 times a second) */
    var busy = !!prev || moving || (cur && (cur.tw || cur.overlays.length || cur.reveal || cur.mend || (cur.wash && cur.wash.amount > 0)));
    var sig = cur ? [W, H, cur.src, cur.fit, cur.view.zoom, cur.view.fx, cur.view.fy, cur.dim, this.grain, this.vignette, this.bloom,
      cur.band.centre, cur.band.height, cur.band.maxZoom, cur.vm, cur.clip ? cur.clip.v.currentTime : 0,
      this.grain > 0 && !R.prefs.reducedMotion ? Math.floor(time * 24) : 0].join('|') : W + 'x' + H;
    if (!busy && sig === this._sig) return;
    this._sig = sig;

    var e = R.smooth(m);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
    if (prev && prev.img) this._paint(prev, 1, time);
    if (cur && cur.img) this._paint(cur, prev ? e : 1, time);
    if (prev && prev.img) this._light(prev, 1 - e, time);
    if (cur && cur.img) this._light(cur, prev ? e : 1, time);
    this._lens(time);
  };

  Still.prototype.toScreen = function (x, y) {
    if (x && x.length) { y = x[1]; x = x[0]; }
    var L = this.cur;
    if (!L || !L.img) return null;
    if (!this.size) this.resize();
    var X = xform(L, this.size.w, this.size.h);
    return { x: X.ox + x * X.s, y: X.oy + y * X.s, s: X.s };
  };
  Still.prototype.toCss = function (x, y) {
    var p = this.toScreen(x, y);
    if (!p) return null;
    var d = this.size.dpr || 1;
    return { x: p.x / d, y: p.y / d, s: p.s / d };
  };
  /* the part of the canvas the picture occupies, in CSS px: the whole box, or the band on tall screens */
  Still.prototype.window = function () {
    if (!this.size) this.resize();
    var L = this.cur || this._target(), X = xform(L, this.size.w, this.size.h), d = this.size.dpr || 1;
    return { x: 0, y: X.y0 / d, w: this.size.w / d, h: (X.y1 - X.y0) / d, band: X.band };
  };

  R.Still = { create: function (canvas, opts) { return new Still(canvas, opts); } };
})();
