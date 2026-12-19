/* Roots of the Future · what is in this folder, and how it is timed.
   Read by the picture engine (assets/js/still.js, through Roots.App.clip) and by the film player
   (assets/js/film.js). A plain script, so the site still opens straight from disk.

   The files are copies of what Zaid supplied in Zaid/1080p and Zaid (project root). Nothing here is
   renamed: change a name on disk and the same name must change below.

   Every figure below was measured from the files themselves (December 2026):
   - each clip is 1920x1080, 24 frames a second, 241 frames = 10.0417 s, with one keyframe;
   - the soundtrack is the finished mix (voice over a quiet bed), 110.458 s = eleven shots;
   - `voiceAt` is where each voice take starts inside its shot in that mix, `voiceGain` the level
     it was given there, in dB;
   - `cues` are the caption phrases: [number of words, second it appears], counted on the line in
     Zaid/shots.js with the [tags] removed, and `end` is when the last phrase leaves. The split
     points follow the subtitles in the supplied film; the times follow the voice itself.
     Rewrite a line in shots.js and its word counts here must be brought back in step
     (_dev/tools/check_site.py checks it). */
(function () {
  'use strict';
  var R = (window.Roots = window.Roots || {});
  R.media = {
    base: 'Zaid/media/',
    shotSeconds: 241 / 24,

    clips: { 1: '01.mp4', 2: '02.mp4', 3: '03.mp4', 4: '04.mp4', 5: '05.mp4', 6: '06.mp4', 7: '07.mp4', 8: '08.mp4', 9: '09.mp4', 10: '10.mp4', 11: '11.mp4' },
    voices: { 1: '01.mp3', 2: '02.mp3', 3: '03.mp3', 4: '04.mp3', 5: '05.mp3', 6: '06.mp3', 7: '07.mp3', 8: '08.mp3', 9: '09.mp3', 10: '10.mp3', 11: '11.mp3' },
    soundtrack: { src: 'Ghaf_Voiceover_updated.wav', seconds: 110.458 },

    /* How a clip relates to its concept still (the still each shot names in shots.js):
       'first' = the clip opens on that very picture, so the still can show at once and hand over;
       'none'  = the clip is its own picture (a new angle, or the still is where it ends). */
    lead: { 1: 'none', 2: 'first', 3: 'none', 4: 'first', 5: 'none', 6: 'none', 7: 'none', 8: 'first', 9: 'none', 10: 'first', 11: 'none' },
    /* the second of each clip that stands for it when nothing may move */
    poster: { 1: 5.0, 2: 0.0, 3: 9.0, 4: 0.0, 5: 9.6, 6: 9.6, 7: 9.6, 8: 0.0, 9: 9.6, 10: 0.5, 11: 0.5 },

    voiceAt: { 1: 0.41, 2: 1.01, 3: 1.46, 4: 0.96, 5: 0.42, 6: 0.32, 7: 1.01, 8: 1.01, 9: 0.36, 10: 1.45, 11: 0.68 },
    voiceGain: { 1: -0.1, 2: -1.2, 3: 1.3, 4: -0.2, 5: 0.5, 6: -1.1, 7: -3.3, 8: 4.0, 9: 0.2, 10: -0.7, 11: -0.1 },

    cues: {
      1: { parts: [[3, 0.36], [5, 2.52], [4, 6.34]], end: 9.69 },
      2: { parts: [[5, 0.98], [8, 4.15]], end: 8.37 },
      3: { parts: [[6, 1.48], [5, 4.84]], end: 7.56 },
      4: { parts: [[6, 0.92], [6, 4.56]], end: 8.68 },
      5: { parts: [[4, 0.39], [3, 4.10], [5, 7.03]], end: 9.70 },
      6: { parts: [[4, 0.27], [3, 2.34], [3, 4.21]], end: 6.03 },
      7: { parts: [[4, 0.97], [6, 3.44]], end: 7.17 },
      8: { parts: [[4, 1.03], [2, 4.21], [5, 5.81]], end: 8.86 },
      9: { parts: [[3, 0.31], [5, 4.85], [3, 7.32]], end: 9.62 },
      10: { parts: [[6, 1.39], [4, 4.17]], end: 7.58 },
      11: { parts: [[4, 0.68], [2, 4.78], [4, 6.36]], end: 8.92 }
    }
  };

  /* The caption phrases of shot n (1-11) as [{ text, from, to }], seconds into the shot; [] if the
     line and the counts above have drifted apart, so the caller can fall back to the whole line. */
  R.media.phrases = function (n) {
    var c = R.media.cues[n], shots = R.shots ? R.shots() : [], row = shots[n - 1];
    if (!c || !row || !R.stripTags) return [];
    var words = R.stripTags(row[2]).split(' '), total = 0, out = [], k = 0, i;
    for (i = 0; i < c.parts.length; i++) total += c.parts[i][0];
    if (total !== words.length) return [];
    for (i = 0; i < c.parts.length; i++) {
      out.push({ text: words.slice(k, k + c.parts[i][0]).join(' '), from: c.parts[i][1], to: i + 1 < c.parts.length ? c.parts[i + 1][1] : c.end });
      k += c.parts[i][0];
    }
    return out;
  };
})();
