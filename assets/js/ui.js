/* Roots of the Future · shared interface pieces
   Small accessible controls every chapter reuses so the site feels like one hand made it:
   a scrubber (slider), a chip row (single choice), a word-by-word line, a "how does it work"
   disclosure. Right to left: forward is LEFT, so ArrowLeft increases a scrubber and moves to
   the next chip. Styles are in chapters.css. */
(function () {
  'use strict';
  var R = window.Roots;
  var ui = (R.ui = {});

  /* narration of shot n (1-based) from Zaid/shots.js, performance tags removed */
  ui.line = function (n) { var s = R.shots()[n - 1]; return s ? R.stripTags(s[2]) : ''; };
  ui.parts = function (n) { var s = R.shots()[n - 1]; return s ? R.captionParts(s[2]) : []; };

  /* Fill an element with a line whose words rise one after another.
     Whole words are wrapped, never letters, so Arabic joining is untouched. */
  ui.words = function (el, text, startIndex) {
    el.textContent = '';
    el.classList.add('words');
    el.setAttribute('aria-label', text);
    String(text).split(/\s+/).filter(Boolean).forEach(function (w, i) {
      var s = document.createElement('span');
      s.setAttribute('aria-hidden', 'true');
      s.style.setProperty('--i', (startIndex || 0) + i);
      s.textContent = w;
      el.appendChild(s);
      el.appendChild(document.createTextNode(' '));
    });
    return el;
  };

  /* Scrubber.
     opts: { min, max, value, step, big, label, text(v) -> string for screen readers,
             marks: [values], onInput(v), onStart(), onEnd(v) }
     returns { el, value, set(v), setText(fn) } ; set() moves the thumb without calling back */
  ui.scrubber = function (opts) {
    var min = opts.min || 0, max = opts.max == null ? 1 : opts.max, step = opts.step || (max - min) / 100;
    var big = opts.big || step * 5, value = R.clamp(opts.value == null ? min : opts.value, min, max);
    var fill = R.el('i', { class: 'scrub-fill' }), thumb = R.el('i', { class: 'scrub-thumb' });
    var marks = R.el('div', { class: 'scrub-marks', 'aria-hidden': 'true' });
    (opts.marks || []).forEach(function (m) {
      var k = R.el('i'); k.style.setProperty('--at', (m - min) / (max - min)); marks.appendChild(k);
    });
    var track = R.el('div', { class: 'scrub-track' }, [marks, fill, thumb]);
    var el = R.el('div', {
      class: 'scrub', role: 'slider', tabindex: '0', 'data-nogesture': '',
      'aria-label': opts.label || '', 'aria-valuemin': min, 'aria-valuemax': max, 'aria-orientation': 'horizontal'
    }, [track]);
    var api = { el: el, value: value };

    function paint() {
      el.style.setProperty('--v', (value - min) / (max - min));
      el.setAttribute('aria-valuenow', Math.round(value * 100) / 100);
      if (opts.text) el.setAttribute('aria-valuetext', opts.text(value));
    }
    function commit(v, fire) {
      v = R.clamp(v, min, max);
      if (fire && step) v = Math.round((v - min) / step) * step + min;
      value = api.value = v;
      paint();
      if (fire && opts.onInput) opts.onInput(v);
    }
    api.set = function (v) { commit(v, false); };

    var dragging = false;
    function fromPointer(e) {
      var r = track.getBoundingClientRect();
      var rtl = window.getComputedStyle(el).direction === 'rtl';
      var f = R.clamp01(rtl ? (r.right - e.clientX) / r.width : (e.clientX - r.left) / r.width);
      return min + f * (max - min);
    }
    el.addEventListener('pointerdown', function (e) {
      if (e.button != null && e.button > 0) return;
      dragging = true; el.classList.add('is-dragging');
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      if (opts.onStart) opts.onStart();
      commit(fromPointer(e), true);
      e.preventDefault();
      el.focus({ preventScroll: true });
    });
    el.addEventListener('pointermove', function (e) { if (dragging) commit(fromPointer(e), true); });
    var end = function () {
      if (!dragging) return;
      dragging = false; el.classList.remove('is-dragging');
      /* after a drag the deck's keys (and a presenter's clicker) work again; tabbing to the line keeps its keys */
      if (document.activeElement === el) el.blur();
      if (opts.onEnd) opts.onEnd(value);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);

    el.addEventListener('keydown', function (e) {
      var d = 0;
      switch (e.key) {
        case 'ArrowLeft': case 'ArrowUp': d = step; break;       /* forward in a right-to-left page */
        case 'ArrowRight': case 'ArrowDown': d = -step; break;
        case 'PageUp': d = big; break;
        case 'PageDown': d = -big; break;
        case 'Home': d = min - value; break;
        case 'End': d = max - value; break;
        default: return;
      }
      e.preventDefault(); e.stopPropagation();
      if (opts.onStart) opts.onStart();
      commit(value + d, true);
      if (opts.onEnd) opts.onEnd(value);
    });

    paint();
    return api;
  };

  /* Chip row: one choice out of a few.
     opts: { label, items: [{ key, label }], value, onChange(key, index) , small }
     returns { el, value, set(key) } */
  ui.chips = function (opts) {
    var el = R.el('div', { class: 'chips' + (opts.small ? ' chips--s' : ''), role: 'radiogroup', 'aria-label': opts.label || '', 'data-nogesture': '' });
    var api = { el: el, value: opts.value }, buttons = [];
    function paint() {
      buttons.forEach(function (b, i) {
        var on = opts.items[i].key === api.value;
        b.setAttribute('aria-checked', on ? 'true' : 'false');
        b.tabIndex = on || (api.value == null && i === 0) ? 0 : -1;
      });
    }
    function choose(i, focus) {
      api.value = opts.items[i].key; paint();
      if (focus) buttons[i].focus();
      if (opts.onChange) opts.onChange(api.value, i);
    }
    opts.items.forEach(function (it, i) {
      /* a chip chosen with the pointer lets go of the focus, so the arrows and a clicker still turn the page */
      var b = R.el('button', { class: 'chip', type: 'button', role: 'radio', onclick: function (e) { choose(i, false); if (e && e.detail) b.blur(); } }, [it.label]);
      if (it.title) b.title = it.title;
      buttons.push(b); el.appendChild(b);
    });
    el.addEventListener('keydown', function (e) {
      var i = buttons.indexOf(document.activeElement), n = buttons.length;
      if (i < 0) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') choose((i + 1) % n, true);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') choose((i - 1 + n) % n, true);
      else if (e.key === 'Home') choose(0, true);
      else if (e.key === 'End') choose(n - 1, true);
      else return;
      e.preventDefault(); e.stopPropagation();
    });
    api.set = function (key) { api.value = key; paint(); };
    api.buttons = buttons;
    paint();
    return api;
  };

  /* "How does it work?" disclosure: one line of plain production truth behind a quiet button. */
  ui.more = function (text, label) {
    var d = R.el('details', { class: 'more' }, [
      R.el('summary', null, [label || R.copy.ui.how]),
      R.el('p', null, [text])
    ]);
    return d;
  };

  /* The standing reminder that pictures are illustrative, used once per picture-led chapter. */
  ui.illustrative = function () { return R.el('p', { class: 'note illus' }, [R.copy.ui.illustrative]); };

  /* Promise that resolves after s seconds of ticker time (so a frozen clock resolves at once). */
  ui.wait = function (s) {
    return new Promise(function (resolve) {
      if (R.frozenTime != null || s <= 0) { resolve(); return; }
      window.setTimeout(resolve, s * 1000);
    });
  };
})();
