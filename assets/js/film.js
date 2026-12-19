/* Roots of the Future · the 110-second preview film  →  Roots.Film      (key: film · _dev/SPEC.md 6.3)

   The "watch" path: eleven shots of ten seconds each, full screen, over black.

   For shot n the player looks for two files next to the site, relative to `base`:
     Zaid/media/NN.mp4   the picture (played muted and inline)
     Zaid/media/NN.mp3   the narration (a plain audio element; it ducks the Roots.Audio bed)
   When the page has loaded Zaid/media/media.js (Roots.media), that list is followed instead:
   its folder and file names, where each voice take starts inside its shot (voiceAt), the level
   it was mixed at (voiceGain) and the caption phrases as timed on the voice (phrases).
   A shot whose clip is not there plays as the fallback, and the fallback is a film of its own:
   the concept picture of the shot (Zaid/refs) under a slow camera move and a pass of light
   that follows the English direction for that shot in Zaid/README.md. A missing file is
   found through the media element's own error event. Nothing is fetched and no pixel is read
   back, so the film also runs when index.html is opened straight from disk.

   Public API
     Roots.Film.open({ shot: 1, base: '' })   mounts the overlay and starts at that shot (1 to 11)
        more options: at (seconds inside the shot), paused (true = open on that frame and wait),
        idle (true = start with the controls stepped back), opener (element that gets the
        focus back; default: whatever had it), clips (false = never the clips, always the
        animated stills; ?clips=0 in the address does the same), and three for development only:
        media ({ 1: { video: url, audio: url } } replaces the files of a shot),
        from (shot number: show `shot` dissolving out of that one, `at` seconds into the dissolve)
        and light (false = the bare picture, to compare)
     Roots.Film.close()
     Roots.Film.isOpen
     Roots.Film.toggle() · play() · pause() · next() · prev() · seek(shot, seconds) · state()
     emits through Roots.emit:  'film:open' { shot }   'film:shot' { index, shot, title }   'film:close'
       (index counts from 0, shot from 1)
     keys while open: Space pause · ArrowLeft next · ArrowRight previous (the page reads right
       to left, so forward is left) · Escape exit · M sound · F full screen

   Address parameters (read once, when the page has loaded)
     index.html?film=5            open the film at shot 5 and play
     index.html?film=5&ft=2.5     open it paused, 2.5 seconds into shot 5 (ft=10 on shot 11: the end card)
       &fplay=1  play from there instead of pausing      &fui=0  controls stepped back
   _dev/film.html is the harness (shot, t, at, paused, from, video, ...).

   How it is put together
   - Clock: one number, `pos`, in seconds of play time (0 to 110). It only moves while the film
     is playing, on the site ticker (Roots.ticker), so a shot is exactly ten seconds of play time
     however often it is paused. There is no loop of its own.
   - Picture: two slots, each a canvas with its own Roots.Still, and a <video> in its place
     when the shot has a clip. Only the shot on screen and the next one are ever loaded. A cut
     is a cross-dissolve of the two slots; the outgoing shot keeps moving under it.
   - A clip follows the film clock, not the other way round. It is one long run of frames
     behind a single key frame, so its time is never set while it runs: a small difference is
     closed by playing a touch faster or slower (see syncVideo).
   - Every frame of a still shot is a pure function of (shot, seconds inside the shot): the
     camera is set in closed form each frame and the light is drawn from the same number. That
     is what makes pausing, jumping, deep links and review frames exact.
   - Light is made of the picture itself: a soft white mask is drawn where the light should be
     (along a registered root, on a registered leaf point, ...) and the picture's own highlights
     are added back through it. So a root that brightens is the painted root, not a line drawn
     over it. Small points of light (drone dots, falling gold) are soft additive sprites.
   - Reduced motion: every still shot is one frame with its light at rest; cuts stay
     cross-fades; captions are unchanged. Real footage still plays: opening the film is the
     visitor asking to watch it (open({ clips: false }) is the switch for stills only). */
(function () {
  'use strict';
  var R = window.Roots;
  if (!R) return;

  var TAU = Math.PI * 2;
  var COUNT = 11;                /* shots */
  /* seconds of play time each: the clips' own length, so that the film clock and the finished
     soundtrack (Roots.media.soundtrack) are the same clock from the first shot to the last */
  var SHOT = R.media && +R.media.shotSeconds > 0 ? +R.media.shotSeconds : 10;
  var MIX = 0.8;                 /* cross-dissolve between two shots, seconds */
  var MIX_JUMP = 0.4;            /* the shorter one after a jump by hand */
  var TAIL = SHOT + MIX;         /* a shot keeps moving under the dissolve that replaces it */
  var IDLE_MS = 3200;            /* controls and titles step back after this long without input */
  var NOTE_S = 6;                /* play time the "stills for now" label stays up */
  var TITLE_S = 3.6;             /* a shot's title stays this long on its own, then follows the controls */
  var WAIT_NOW = 4000;           /* ms a shot that must show at once waits for its clip to answer */
  var WAIT_AHEAD = 8500;         /* and a shot loaded ahead, during the one before it; after that it plays as a still */
  var DUCK = 0.55;               /* how far the sound bed steps down under the narration (Roots.Audio.duck) */
  var VOICE_LEAD = 0.08;         /* a take is started this much early: an audio element needs about that long to sound */
  var IW = 832, IH = 466;        /* the concept pictures, and the pixels the registration is measured in */
  /* the wide window on a tall phone screen, as fractions of the screen height (see still.js) */
  var BAND = { centre: 0.335, height: 0.325, maxZoom: 1.3 };
  /* captions: where the voice starts and stops inside the ten seconds, and how long it pauses */
  var SAY_FROM = 0.55, SAY_TO = 8.9, CAP_END = 9.5, GAP_SHORT = 0.45, GAP_LONG = 0.95;
  var CAP_LAST = 9.75;           /* no caption stays past this: the cut belongs to the picture */

  var clamp = R.clamp, clamp01 = R.clamp01, lerp = R.lerp, smooth = R.smooth, inv = R.invLerp;
  var pal = R.pal || {};
  var GOLD = pal.gold || [243, 200, 119], GOLD_HI = pal.goldHi || [255, 227, 166], EMBER = pal.ember || [255, 157, 60];
  var MOON = pal.moon || [196, 214, 255], DRONE = [255, 208, 146];

  function frac(v) { return v - Math.floor(v); }
  function bell(x) { return Math.exp(-x * x); }
  function breath(u, period, phase) { return 0.5 + 0.5 * Math.sin(TAU * (u / period + (phase || 0))); }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function canvasOf(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function first() { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'string' && arguments[i]) return arguments[i]; return ''; }

  /* ================================================================== registration
     Where the light goes in each picture: image pixels of Zaid/refs/<n>.png (832 x 466, origin
     top-left, y down). Roots.shapes.stills is the source whenever it carries the key. The
     numbers below are a thinned copy of the same measurements, plus my own for what that file
     does not carry (leaf points, water, rings), so the film keeps its light if data-shapes.js
     is missing or changes. Light paths are ordered the way the light travels. */
  var FB = {
    0: {
      aisleRoots: [[[295.5,465.5],[309.8,445.5],[316.7,418.6],[325.6,401.6],[341.4,389.4],[381,370.3],[375.7,355.7],[375.1,347.6],[379,340.4],[393,324.4],[391.6,321.3],[381.4,317.1],[379.5,313.3],[384.4,308.5],[398.4,302.6]], [[559,465.5],[540.7,439.4],[529.2,427],[491.1,399.9],[490.3,395.6],[493.6,387.6],[494.9,374.5],[492.5,368.5],[481.5,358.9],[453,345.1],[453.1,341.2],[459.3,331.5],[459.1,327.5],[453.5,322.5],[428,310.6],[429.6,302.6]]],
      aisleBranches: [[[318.4,414.4],[315.7,418.8],[308.8,410.3],[296.5,404.6]], [[382.1,369.7],[386.9,365.4],[389.8,357],[397.6,349.6],[399.6,342]], [[374.8,348.7],[363.7,342.9],[348.6,340.1]], [[544,443.7],[541.8,433.4],[543.6,425.6],[553.2,417.6],[559,416.6]], [[490.7,399.9],[470.5,388.3],[457,375]], [[495.4,373.5],[510.5,367.7]], [[452.5,345.1],[439.6,330]], [[459.7,328.4],[476,324.6]]],
      stageSteps: [[[362.5,301.7],[474.5,301.9]], [[38.5,286.2],[360.2,297.4],[538.5,296.3]], [[42.5,283.8],[257.4,290.5],[406.5,293.2],[550.5,291.8],[790.5,285.9]], [[50.5,280.6],[250.5,287.3],[398.5,289.8],[566.5,288.5],[782.5,282.6]], [[58.5,277.7],[246.5,283.3],[414.5,285.9],[566.5,284.6],[774.5,279.9]], [[38.5,274],[386.5,282.2],[574.5,281.1],[766.5,277.5]]],
      performers: [[237.5,247,82.5,31], [505,248,95,30.5]],
      treeBase: [407.6,270]
    },
    1: {
      seed: [429.9,347.3],
      seedRing: [429.2,356.5,27.9,6.5],
      tableRoots: [[[454.5,351.5],[453.8,349.4],[458.6,345.4],[461.7,339.5],[471.5,334.8],[491.4,330.8],[504.5,320.9],[518.6,317.6],[534.8,311.3],[557.9,308.7]], [[457.8,353.5],[461.8,351.6],[481.4,348.7],[514.5,350.9],[526.4,350.3],[560.5,344.3],[589.6,344],[601.5,345.8],[622.1,343.2],[642.5,344.9],[651.2,347.3],[670.7,347.3]], [[455.8,358.1],[495.4,367.2],[518.3,367.8],[544.6,372.8],[554.4,379.1],[565.3,383.3],[593.4,389],[619.5,398.7],[632.1,409.4]], [[435.5,364],[440.4,375.8],[448.8,383.1],[453.7,393.4],[459.7,398.6],[460.9,402.6]], [[414.5,361.9],[404.7,361.1],[388.1,365.8],[377.7,371.7],[361.3,375.4],[350.4,382.8]], [[401.3,355.6],[391.3,352.9],[367.5,352.9],[353.6,350]]],
      tableBranches: [[[461.1,339.8],[459.6,331.8],[452.5,327.3],[451.3,323]], [[471.6,362.7],[475.5,365.3],[483.3,374.9],[491.3,379.8],[525.6,388]], [[556.7,344.8],[561.5,343.6],[571.4,337.5],[594.6,330.3],[625,327.1],[635,319.4]], [[606.6,345.5],[610.9,345.2],[625.6,350.1],[655.2,355.1],[663.3,357.8]], [[595.2,389.1],[611.2,386.5],[623.7,387.4],[644.9,391.7],[659.7,392.2],[677.9,390.1]]],
      aisleRoots: [[[518.9,294],[513.3,286.5],[514.8,283.1],[521.4,279.7],[537.4,276.2],[549.6,269.1],[551.1,265.7],[544.4,262],[516.4,255.5],[503.6,249.3],[501.5,246.4],[508.6,239.5],[493.8,230],[475,227.8],[461.8,223.6],[467.7,221.6],[490.6,219.4],[495.5,217.1],[492.4,214],[493.4,211.3]], [[446.4,279.3],[444.8,274.9],[447.7,267.1],[460.4,260.5],[477.7,256.4],[484.5,249.9],[500.9,246.5]]],
      trunk: [[475.5,187.5],[477.2,172],[471,156],[461.4,144],[460.2,136],[463,120],[463,112],[468,88]]
    },
    2: {
      oryxDots: [[524.7,66.8],[517.7,69.5],[523.5,76.6],[516.4,85.9],[509.9,91.7],[502.5,92.8],[495.1,96.7],[489.6,102],[481.8,102],[475,103.5],[468.1,104.1],[461.8,108.2],[456.5,109.9],[451.3,112.4],[445.5,116],[434.9,120.1],[425.7,120],[414.8,124.3],[405.9,122.2],[394.1,124.1],[383,122.1],[374.2,126.2],[366.9,128.2],[357,128.3],[350.3,133.5],[345.4,137.5],[343.2,134.5],[332.8,139],[318.3,143.5],[307.1,143.5],[295.2,141.8],[290.9,151.4],[280.9,158.8],[280.8,151.6],[289.8,147],[289.2,142.7],[279.3,147.5],[269.6,154.2],[265.3,159.3],[274.4,161.4],[280.9,163.1],[293.2,157.8],[296.1,152.5],[299.3,150.4],[303.3,150.2],[310.5,148.5],[322.3,144.7],[339.6,147.4],[337,151.7],[335.9,155.3],[334.7,158.2],[329.1,162.5],[346.5,176.9],[360.1,167],[381.3,160.5],[390,150.3],[424,165.7],[440.8,162.3],[457.1,158],[470.3,158.5],[475,151.1],[477.1,138.1],[475.5,125.7],[486.6,113.3],[499.1,121.2],[505.7,129.6],[516.2,120.5],[525.9,106.5],[533,99.6],[536.4,92.8],[539.1,81.9],[543.6,74.7],[533.4,76.4],[525.6,81.3],[533.4,71.6],[532.3,64.2],[524.5,60],[516.1,55.8],[506.7,52.2],[496.7,48.8],[486.5,45.7],[476.1,42.9],[465.1,40.2],[454.2,37.7],[443.3,35.5],[431.4,33.2],[418.5,30.9],[405.8,28.7],[409.5,11.8],[421.6,14.2],[432.8,16.8],[443.7,19.3],[453.9,22.2],[464.7,25.8],[475,29.2],[484.9,33.1],[494.6,36.9],[504.7,41],[515.1,46.6],[524.3,51.6],[530.1,58.4],[539.2,62.8],[541.7,71.3],[545.3,71.7],[551.5,78.5],[562.1,83.4],[548.6,82.9],[556.8,88.6],[562.2,98.3],[567.2,92.6],[574.6,101],[577.6,111.7],[568.5,111.5],[565.9,109.4],[556.7,106.4],[546.5,104.7],[536.4,104.6],[529.4,110.3],[522.4,119.6],[517,129.2],[512.2,133],[511.2,142.4],[527.9,145.8],[517.7,146.6],[505.5,145.5],[505.3,139.6],[502,134.2],[496.5,146.6],[482.9,159.3],[494.5,158.8],[501.6,157.3],[514.6,156.6],[525.8,154.5],[533.7,156.4],[527.6,165.9],[521.7,172.2],[524.9,173.7],[531.2,166.6],[539.5,159.6],[539.9,152.3],[538.3,144.9],[548.5,144.5],[553.5,152],[549.4,158.5],[554.5,156],[558.4,167],[562.5,176.4],[556,173.3],[554.6,179.5],[553.1,187.3],[545.5,191.9],[539.7,192.5],[546.3,182],[515.8,182.2],[508,179.2],[506.8,186.1],[497.3,188],[498.5,183.5],[493.4,161.9],[482.3,164.1],[472.3,161.5],[462.3,164.6],[453.9,167],[445.8,165],[437.7,169.9],[424.5,169],[415,167.1],[405.8,164.7],[401.1,163.8],[395.4,158.9],[388,164],[380.5,165.9],[370.6,171.2],[363,176.3],[355.7,179.5],[346.5,182.3],[337.5,181],[332,183.5],[326.1,189],[313.5,188.5],[308.9,197],[296,206.1],[286.8,213.4],[284.2,216.3],[275.4,219.4],[271.6,227.7],[260.4,233.7],[251.7,236.6],[259,226.9],[268,224.9],[251.2,218.7],[240.7,223.1],[234.5,225.2],[231.5,222.5],[240.4,214.9],[248,214.9],[257.8,213.8],[261.9,206.3],[269,200.8],[279.1,198.8],[293.1,191.9],[292.9,199.9],[299.2,189.8],[306.9,183.7],[316,179.1],[326.6,170.7],[325,167.2],[315.3,172.7],[303.6,177.3],[291.3,179.8],[282.5,187.9],[275.1,195.7],[255.4,161.3],[255.8,158.9],[244.4,159.5]]
    },
    3: {
      willows: [{ x: 246, y: 62, r: 78, drop: 100 }, { x: 399, y: 38, r: 78, drop: 100 }, { x: 568, y: 40, r: 80, drop: 100 }, { x: 718, y: 62, r: 82, drop: 100 }],
      skyline: [[0,197],[17.5,189],[32.5,195],[38.5,186],[57.5,191],[69.5,185],[75.5,191],[95.5,192],[107.5,184],[124.5,195],[136.5,173],[144.5,176],[146.5,190],[160.5,188],[162.5,198],[175.5,190],[176.5,182],[192.5,190],[209.5,189],[214.5,179],[221.5,181],[225.5,195],[270.5,178],[276.5,145],[297.5,144],[298.5,112],[318.5,102],[351.5,96],[357.5,106],[375.5,105],[401.5,115],[412.5,95],[442.5,97],[447.5,86],[459.5,89],[478.5,79],[505.5,85],[510.5,108],[534.5,114],[547.5,114],[549.5,109],[570.5,112],[597.5,129],[608.5,124],[610.5,139],[624.5,148],[643.5,142],[664.5,149],[672.5,158],[693.5,162],[695.5,185],[716.5,183],[770.5,197],[771.5,179],[783.5,181],[797.5,146],[812.5,154],[822.5,144],[826.5,154],[832,153]],
      canopy: [[272.2,157.5],[281,154.5],[278.5,145.4],[324.3,135.5],[329.5,117.9],[314.5,120.7],[298.9,113.5],[326.5,98.9],[349.5,96.2],[358.5,105.9],[400.5,114.6],[415.1,106.5],[408.3,99.5],[411.5,95.9],[442.5,96.3],[448.5,86.8],[459.5,88.4],[481.5,79],[505.2,86.5],[494.2,95.5],[494.5,102.7],[536.5,113.8],[552.5,109.2],[570.5,112.7],[597.5,128.2],[608.5,125.2],[603.8,137.5],[624.5,147.1],[642.5,142.3],[692.5,162.4],[683.5,173.8],[616.5,170.5],[604.5,180.7],[567.5,184.9],[519.5,181.1],[500.5,190.9],[495.5,181.2],[486.5,190.2],[475.5,189.5],[469.5,178.4],[460.5,189.3],[455.6,179.5],[438.5,173.5],[436.5,189.2],[425.5,190],[392.5,175.2],[347.5,178.7],[278.5,161.8]]
    },
    4: { seed: [444.3,218.4], ringEllipses: [[459.5,277,144.5,37], [459,282,188,45], [439,288,247,63], [419,300,329,76]] },
    5: {
      branch: [[0,166],[50,138.5],[100,118],[150,108],[200,93.5],[250,85],[300,71],[337.5,68.8],[387,76.5],[437,87.5],[467,102.5],[487,122.5],[517,134],[545,152],[572.5,176.3],[604,213.5]],
      /* the brightest points of the sharp leaf veins, at least 33 px apart */
      glints: [[124,188.9],[144.1,104.7],[156.4,152.6],[157.5,205.5],[193.2,205.3],[195.5,133.6],[202.9,280.6],[243.9,247.9],[246.4,82.6],[246.6,208.6],[247.6,364.3],[248.2,123.9],[253.4,160.2],[257.6,281.3],[272.2,57.5],[279.4,231.4],[282.1,318],[305.7,251.3],[307.3,107.5],[307.3,176.1],[316.4,320],[323,205.2],[334.8,155.2],[336.8,274],[338.5,69.8],[356.3,22.7],[368.7,327.7],[368.9,249.9],[370.7,284.8],[386.7,392.3],[392.2,10],[394.7,77.3],[403.3,332.7],[404.6,292.3],[408.6,222.8],[413.3,157.5],[415.3,257.4],[415.9,109.1],[418,412.1],[422.3,369.6],[426.3,43.7],[435.5,312.8],[450,241.2],[456.2,9.9],[459.5,287.4],[464.1,56.9],[464.7,186.9],[474.9,111.7],[482.4,322.6],[489.3,232.6],[496,7.6],[497.7,64.8],[517.2,138],[517.8,178],[533.5,35.1],[547.1,119.8],[551.4,206.3],[554.5,260.9],[564.3,69.7],[571.3,290.8],[580.4,160.3],[590.3,252.4],[598.1,207.4],[600.4,53.6],[610.9,118.9],[619.5,275.5],[628.8,71.5],[629,35.8],[638.4,201.8],[643,236.1],[647.6,153.4],[655.1,324.1],[665.8,92.9],[672.7,216.6],[681.4,260.8],[681.5,23.5],[692.9,113.4],[698.2,346.4],[702.2,168.9],[705.7,230.7],[722.2,385.7],[723.6,307.8],[731.1,348.9],[740.7,273.7],[741.7,145.5],[755.9,237],[776.8,334.9],[778,267.8]]
    },
    6: { vanishing: [433,275], sun: [446,172], water: [[412,297], [451,297], [622,466], [289,466]] },
    7: { moon: [707.6,47.9,20.6], oryxBox: [306,164.3,293.7,276.7], oryxHead: [551.5,214], oryxHorns: [[[541.5,187],[528.5,120],[518.9,71.5],[508.5,19]], [[561,187],[566.2,141.5],[576.2,45.5],[580,19]]] }
  };
  /* the crown of the tree in the four wide pictures: [centre x, centre y, half width, half height] */
  var CROWN = { 0: [418.7,130.3,265.5,60.9], 1: [456.4,58.9,247.4,50.2], 2: [418.1,279.5,153.9,36.3], 3: [483,134.9,210.9,56] };

  function isPt(p) { return !!p && p.length >= 2 && isFinite(p[0]) && isFinite(p[1]); }
  function isCircle(p) { return isPt(p) && p.length >= 3 && p[2] > 0; }
  function isPath(a) { return Array.isArray(a) && a.length >= 2 && isPt(a[0]) && isPt(a[a.length - 1]); }
  function isPaths(a) { return Array.isArray(a) && a.length > 0 && a.every(isPath); }
  function isPts(a) { return Array.isArray(a) && a.length >= 12 && isPt(a[0]) && isPt(a[a.length - 1]); }
  function isBoxes(a) { return Array.isArray(a) && a.length > 0 && a.every(function (b) { return isPt(b) && b.length >= 4; }); }
  function isEllipse(p) { return isPt(p) && p.length >= 4 && p[2] > 0 && p[3] > 0; }
  function isEllipses(a) { return Array.isArray(a) && a.length >= 2 && a.every(isEllipse); }
  function shapeKey(n, key) { var S = R.shapes && R.shapes.stills && R.shapes.stills[n]; return S ? S[key] : null; }
  function reg(n, key, test) { var v = shapeKey(n, key); return test(v) ? v : FB[n][key]; }

  /* a polyline as points a fixed distance apart, so light can be laid along it by arc length */
  function resample(path, step) {
    var xs = [path[0][0]], ys = [path[0][1]], carry = 0, i, a, b, d, t;
    for (i = 1; i < path.length; i++) {
      a = path[i - 1]; b = path[i];
      d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!(d > 0)) continue;
      for (t = step - carry; t <= d; t += step) { xs.push(a[0] + (b[0] - a[0]) * t / d); ys.push(a[1] + (b[1] - a[1]) * t / d); }
      carry = d - (t - step);
    }
    return { x: xs, y: ys, n: xs.length, step: step, len: (xs.length - 1) * step };
  }

  /* centre and half extents of a polygon: [cx, cy, half width, half height] */
  function extent(poly) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i;
    for (i = 0; i < poly.length; i++) { x0 = Math.min(x0, poly[i][0]); x1 = Math.max(x1, poly[i][0]); y0 = Math.min(y0, poly[i][1]); y1 = Math.max(y1, poly[i][1]); }
    return [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
  }
  /* where a horizontal line at y crosses a polygon: [left, right], or null */
  function spanAt(poly, y) {
    var lo = 1e9, hi = -1e9, i, a, b, x;
    for (i = 0; i < poly.length; i++) {
      a = poly[i]; b = poly[(i + 1) % poly.length];
      if (a[1] === b[1] || (a[1] - y) * (b[1] - y) > 0) continue;
      x = a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]);
      lo = Math.min(lo, x); hi = Math.max(hi, x);
    }
    return hi > lo ? [lo, hi] : null;
  }
  /* the ring on the water at a given radius: [cx, cy, rx, ry], between the registered rings
     (they drift and flatten as they grow), and a little way inside the first and past the last */
  function ringAt(rings, rx) {
    var i = 0, a, b, t;
    while (i < rings.length - 2 && rx > rings[i + 1][2]) i++;
    a = rings[i]; b = rings[i + 1];
    t = clamp((rx - a[2]) / ((b[2] - a[2]) || 1), -0.6, 1.4);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), rx, rx * lerp(a[3] / a[2], b[3] / b[2], clamp01(t))];
  }
  function crownOf(n) { var c = shapeKey(n, 'canopy'); return isPath(c) && c.length > 8 ? extent(c) : CROWN[n]; }

  var TABLE_SPEED = 80;          /* image px a second for the pulses on the glass table */
  var PREP = {};
  /* everything a shot needs to know about its picture, built once per picture */
  function prep(n) {
    if (PREP[n]) return PREP[n];
    var P = {}, v, roots, twigs, aisle, trunk;
    if (n === 0) {
      P.roots = reg(0, 'aisleRoots', isPaths).map(function (p) { return resample(p, 3); });
      P.twigs = reg(0, 'aisleBranches', isPaths).map(function (p) { return resample(p, 3); });
      P.steps = reg(0, 'stageSteps', isPaths).map(function (p) { return resample(p, 5); });
      P.troupe = reg(0, 'performers', isBoxes);
      P.base = reg(0, 'treeBase', isPt);
      P.crown = crownOf(0);
    } else if (n === 1) {
      P.seed = reg(1, 'seed', isPt);
      P.ring = reg(1, 'seedRing', isEllipse);              /* the ring of light the seed sits in */
      roots = reg(1, 'tableRoots', isPaths); twigs = reg(1, 'tableBranches', isPaths);
      /* root after root: each main root starts half a second after the one before; a side
         branch starts when the pulse on its parent reaches the place where it leaves */
      P.table = roots.map(function (p, i) { var q = resample(p, 2.5); q.delay = i * 0.5; return q; });
      twigs.forEach(function (p) {
        var q = resample(p, 2.5), best = 1e9, bi = 0, bs = 0;
        roots.forEach(function (unused, i) {
          var r = P.table[i], k, d;
          for (k = 0; k < r.n; k++) { d = Math.hypot(r.x[k] - p[0][0], r.y[k] - p[0][1]); if (d < best) { best = d; bi = i; bs = k * r.step; } }
        });
        q.delay = P.table[bi].delay + bs / TABLE_SPEED;
        P.table.push(q);
      });
      aisle = reg(1, 'aisleRoots', isPaths); trunk = reg(1, 'trunk', isPath);
      P.route = resample(aisle[0].concat(trunk), 3);      /* the floor root, then on up the trunk */
      P.side = aisle[1] ? resample(aisle[1], 3) : null;
      P.crown = crownOf(1);
    } else if (n === 2) {
      P.dots = reg(2, 'oryxDots', isPts);
      P.crown = crownOf(2);
    } else if (n === 3) {
      v = shapeKey(3, 'willows'); P.willows = [];
      if (Array.isArray(v)) v.forEach(function (w) {
        var o = w && (w.origin || w), r = w && (w.radius || w.r || (w.length > 2 && w[2]));
        if (isPt(o) && r > 0) P.willows.push({ x: +o[0], y: +o[1], r: +r, drop: +(w.drop || r * 1.25) });
      });
      if (!P.willows.length) P.willows = FB[3].willows;
      P.sky = reg(3, 'skyline', isPath);
      P.canopy = reg(3, 'canopy', isPath);
      P.crown = extent(P.canopy);
    } else if (n === 4) {
      P.seed = reg(4, 'seed', isPt);
      P.rings = reg(4, 'ringEllipses', isEllipses).slice().sort(function (a, b) { return a[2] - b[2]; });
    } else if (n === 5) {
      /* every leaf point with how far along the branch it sits (s), so light can travel the
         way the branch grows: the distance along the branch to the nearest place on it, plus
         a little for the way out along the leaf */
      v = resample(reg(5, 'branch', isPath), 4);
      P.glints = []; P.s0 = 1e9; P.s1 = -1e9;
      twigs = function (p, w) {
        var best = 1e9, at = 0, k, d;
        for (k = 0; k < v.n; k++) { d = Math.hypot(v.x[k] - p[0], v.y[k] - p[1]); if (d < best) { best = d; at = k * v.step; } }
        at += 0.35 * best;
        P.glints.push({ x: p[0], y: p[1], s: at, w: w });
        P.s0 = Math.min(P.s0, at); P.s1 = Math.max(P.s1, at);
      };
      roots = reg(5, 'glints', isPts);
      roots.forEach(function (p) { twigs(p, 1); });
      /* between the registered points, my own measurements of the same veins, more softly */
      if (roots !== FB[5].glints) FB[5].glints.forEach(function (p) {
        if (!roots.some(function (r) { return Math.hypot(r[0] - p[0], r[1] - p[1]) < 30; })) twigs(p, 0.55);
      });
    } else if (n === 6) {
      P.vanish = reg(6, 'vanishing', isPt);
      P.sun = reg(6, 'sun', isPt);
      P.water = reg(6, 'water', isPath);                   /* the channel, as a polygon */
      v = extent(P.water);
      P.far = v[1] - v[3];                                 /* where the water meets the far wall */
    } else if (n === 7) {
      P.moon = reg(7, 'moon', isCircle);
      v = reg(7, 'oryxBox', isEllipse); roots = reg(7, 'oryxHead', isPt);
      P.veil = [v[0] - 6, v[1] + v[3] * 0.56, roots[0] + 58, roots[1] + 1];   /* the way moonlight crosses the animal: rump to head */
      P.horns = reg(7, 'oryxHorns', isPaths).map(function (p) { return resample(p, 2.5); });
    }
    return (PREP[n] = P);
  }

  /* ================================================================== light kit
     K is handed to a shot's light function once per frame. The shot draws a soft white mask
     in image pixels (dot, oval, ring, trail), then calls lit(): the picture's own highlights
     ('hi') or the picture itself ('img', a gentle lift of exposure) are added to the frame
     through that mask. glow() puts a small additive sprite straight on the frame. On a tall
     phone screen everything fades with the soft top and bottom edges of the picture window. */
  var DOT = null;
  function dotSprite() {
    if (DOT) return DOT;
    var n = 96, c = canvasOf(n, n), g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    [[0, 1], [0.2, 0.86], [0.42, 0.5], [0.66, 0.17], [0.85, 0.04], [1, 0]].forEach(function (s) { gr.addColorStop(s[0], 'rgba(255,255,255,' + s[1] + ')'); });
    g.fillStyle = gr; g.fillRect(0, 0, n, n);
    return (DOT = c);
  }

  var K = {
    c: null, m: null, mc: null, ox: 0, oy: 0, k: 1, q: 1, W: 0, H: 0, band: false, y0: 0, y1: 0, maps: null, dirty: false,

    begin: function (ctx, toScreen, k, slot) {
      var o = toScreen(0, 0), w, h, d = slot.size ? slot.size.dpr : 1, win = slot.win;
      this.c = ctx; this.ox = o[0]; this.oy = o[1]; this.k = k;
      this.W = ctx.canvas.width; this.H = ctx.canvas.height;
      this.q = Math.min(1, 900 / this.W);                 /* the mask is soft: half the pixels are plenty */
      w = Math.max(1, Math.round(this.W * this.q)); h = Math.max(1, Math.round(this.H * this.q));
      if (!this.mc) { this.mc = canvasOf(w, h); this.m = this.mc.getContext('2d'); }
      if (this.mc.width !== w || this.mc.height !== h) { this.mc.width = w; this.mc.height = h; }
      this.band = !!(win && win.band);
      this.y0 = win ? win.y * d : 0; this.y1 = win ? (win.y + win.h) * d : this.H;
      this.maps = slot.maps;
      this.dirty = false;
      dotSprite();
      this._reset(true);
    },
    /* mask context back to "draw in image pixels" */
    _reset: function (clear) {
      var m = this.m, s = this.k * this.q;
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.globalCompositeOperation = 'source-over'; m.globalAlpha = 1;
      if (clear) m.clearRect(0, 0, this.mc.width, this.mc.height);
      m.setTransform(s, 0, 0, s, this.ox * this.q, this.oy * this.q);
    },
    /* how much of a light survives at canvas row Y: 1, or the soft edge of the phone window */
    edge: function (Y) {
      if (!this.band) return 1;
      var f = 0.13 * (this.y1 - this.y0);
      return clamp01((Y - this.y0) / f) * clamp01((this.y1 - Y) / f);
    },

    dot: function (x, y, r, a) {
      if (!(a > 0.004)) return;
      this.m.globalAlpha = a > 1 ? 1 : a;
      this.m.drawImage(DOT, x - r, y - r, r * 2, r * 2);
      this.dirty = true;
    },
    oval: function (x, y, rx, ry, a, rot) {
      var m = this.m;
      if (!(a > 0.004)) return;
      m.globalAlpha = a > 1 ? 1 : a;
      if (rot) { m.save(); m.translate(x, y); m.rotate(rot); m.drawImage(DOT, -rx, -ry, rx * 2, ry * 2); m.restore(); }
      else m.drawImage(DOT, x - rx, y - ry, rx * 2, ry * 2);
      this.dirty = true;
    },
    /* a soft elliptical ring; w is its half width as a fraction of the radius */
    ring: function (x, y, rx, ry, w, a) {
      var m = this.m, g;
      if (!(a > 0.004) || !(rx > 0) || !(ry > 0)) return;
      m.save(); m.translate(x, y); m.scale(rx, ry);
      g = m.createRadialGradient(0, 0, Math.max(0, 1 - w), 0, 0, 1 + w);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + clamp01(a).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
      m.globalAlpha = 1; m.fillStyle = g;
      m.beginPath(); m.arc(0, 0, 1 + w, 0, TAU); m.fill();
      m.restore();
      this.dirty = true;
    },
    /* light laid along a resampled path between two arc lengths; r and a may be functions of (s, x, y) */
    trail: function (p, s0, s1, r, a) {
      var m = this.m, i0 = Math.max(0, Math.ceil(s0 / p.step)), i1 = Math.min(p.n - 1, Math.floor(s1 / p.step));
      var rf = typeof r === 'function', af = typeof a === 'function', i, x, y, rr, aa;
      for (i = i0; i <= i1; i++) {
        x = p.x[i]; y = p.y[i];
        aa = af ? a(i * p.step, x, y) : a;
        if (!(aa > 0.004)) continue;
        rr = rf ? r(i * p.step, x, y) : r;
        m.globalAlpha = aa > 1 ? 1 : aa;
        m.drawImage(DOT, x - rr, y - rr, rr * 2, rr * 2);
        this.dirty = true;
      }
    },
    /* add the picture back through the mask drawn so far, then start a clean mask */
    lit: function (name, gain, tint) {
      var m = this.m, c = this.c, q = this.q, map, g, f;
      if (!this.dirty) return;
      map = mapOf(this.maps, name, tint);
      m.setTransform(1, 0, 0, 1, 0, 0);
      if (map) {
        m.globalAlpha = 1; m.globalCompositeOperation = 'source-in';
        m.imageSmoothingEnabled = true; m.imageSmoothingQuality = 'high';
        m.drawImage(map, this.ox * q, this.oy * q, this.maps.iw * this.k * q, this.maps.ih * this.k * q);
        if (this.band) {
          f = 0.13;
          g = m.createLinearGradient(0, this.y0 * q, 0, this.y1 * q);
          g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(f, 'rgba(0,0,0,1)'); g.addColorStop(1 - f, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
          m.globalCompositeOperation = 'destination-in'; m.fillStyle = g;
          m.fillRect(0, 0, this.mc.width, this.mc.height);
        }
        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalCompositeOperation = 'lighter'; c.imageSmoothingEnabled = true;
        c.globalAlpha = Math.min(1, gain); c.drawImage(this.mc, 0, 0, this.W, this.H);
        if (gain > 1) { c.globalAlpha = Math.min(1, gain - 1); c.drawImage(this.mc, 0, 0, this.W, this.H); }
        c.restore();
      }
      this.dirty = false;
      this._reset(true);
    },
    /* a small additive sprite on the frame itself; size is its diameter in image pixels */
    glow: function (x, y, size, a, col) {
      var c = this.c, S = size * this.k, X = this.ox + x * this.k, Y = this.oy + y * this.k;
      if (this.band) a *= this.edge(Y);
      if (!(a > 0.004) || !R.glow) return;
      c.globalAlpha = a > 1 ? 1 : a;
      c.drawImage(R.glow(col, S > 90 ? 128 : 64), X - S / 2, Y - S / 2, S, S);
    },
    /* run fn with drawing limited to everything outside a polygon (image pixels) */
    outside: function (poly, fn) {
      var c = this.c, i;
      c.save();
      c.beginPath(); c.rect(0, 0, this.W, this.H);
      for (i = 0; i < poly.length; i++) c[i ? 'lineTo' : 'moveTo'](this.ox + poly[i][0] * this.k, this.oy + poly[i][1] * this.k);
      c.closePath();
      c.clip('evenodd');
      try { fn(); } finally { c.restore(); }
    }
  };

  /* a pulse with a bright head and a fading tail, travelling along a path */
  function comet(K, p, head, tail, r, gain, col) {
    var i;
    if (head <= 0 || head - tail >= p.len) return;
    K.trail(p, head - tail, head, r, function (s) { var t = 1 - (head - s) / tail; return gain * t * t; });
    if (head <= p.len && col) {
      i = clamp(Math.round(head / p.step), 0, p.n - 1);
      K.glow(p.x[i], p.y[i], (typeof r === 'function' ? r(head, p.x[i], p.y[i]) : r) * 5, 0.42 * gain, col);
    }
  }

  /* the four gold willows of the finale picture: the bursts shimmer, and sparks fall from them
     behind the crown. One clock for shots 10 and 11, so the fall carries across the cut. */
  function willows(K, u, P, gain) {
    var wl = P.willows, n = 64, b, i, w, id, th, rho, x0, y0, T, p, x, y, a;
    if (!(gain > 0.01)) return;
    for (b = 0; b < wl.length; b++) {
      w = wl[b];
      K.dot(w.x, w.y + w.r * 0.2, w.r * 1.5, gain * (0.12 + 0.24 * breath(u, 2.4 + 0.5 * b, 0.37 * b) * breath(u, 0.83 + 0.17 * b, 0.61 * b)));
    }
    K.lit('hi', 1);
    K.outside(P.canopy, function () {
      for (b = 0; b < wl.length; b++) {
        w = wl[b];
        for (i = 0; i < n; i++) {
          id = b * 100 + i;
          th = (hash(id) * 2 - 1) * 2;                              /* which way it left the burst, from straight up */
          rho = w.r * (0.45 + 0.6 * Math.sqrt(hash(id + 0.31)));
          x0 = w.x + Math.sin(th) * rho;
          y0 = w.y - Math.cos(th) * rho * 0.8 + w.r * 0.25;
          T = 3 + 2.8 * hash(id + 0.53);                            /* seconds one spark lives */
          p = frac((u + 20 * hash(id + 0.71)) / T);
          y = y0 + w.drop * (0.22 * p + 0.78 * p * p) * (0.55 + 0.6 * hash(id + 0.17));
          x = x0 + Math.sin(th) * 9 * p + 2.2 * Math.sin(p * T * 2.3 + id);
          a = smooth(p / 0.1) * (1 - smooth((p - 0.45) / 0.55)) * (0.5 + 0.5 * Math.sin(p * T * (7 + 5 * hash(id + 0.9)) + id)) * (1 - smooth((y - 150) / 40));
          K.glow(x, y, 5 + 5.5 * hash(id + 0.43), a * gain, i % 3 ? GOLD : GOLD_HI);
        }
      }
    });
  }

  /* ================================================================== the eleven shots
     ref     the picture (Zaid/refs/<ref>.png); the camera and light below are made for it
     view    (u) → { zoom, fx, fy }: the camera, u = seconds inside the shot (0 to 10.8)
     light   (K, u, P, slot): the pass of light, P = prep(ref)
     calm    the moment shown as a still frame when motion is reduced
     sound   one quiet gesture of the sound engine, only when there is no narration
     The quoted line is the direction for the shot in Zaid/README.md. */
  function cam(z0, x0, y0, z1, x1, y1) {
    return function (u) { var p = clamp01(u / TAIL); return { zoom: z0 * Math.pow(z1 / z0, p), fx: lerp(x0, x1, p), fy: lerp(y0, y1, p) }; };
  }

  var SHOTS = [
    /* 01 "Very slow push from rear of audience toward the bronze ghaf. Keep the entire crown
       framed. Soft amber lights breathe." */
    {
      ref: 0, calm: 5,
      view: cam(1, 416, 236, 1.15, 413, 207),
      light: function (K, u, P) {
        var b = breath(u, 6.4, -0.2);
        function root(p, gain) {
          K.trail(p, 0, p.len, function (s, x, y) { return 2.4 + Math.max(0, y - 300) * 0.05; }, function (s) {
            var w = 0.5 + 0.5 * Math.sin(TAU * (s / 300 - u / 5.2));      /* a slow swell that drifts toward the tree */
            return gain * (0.12 + 0.2 * b + 0.42 * w * w);
          });
        }
        P.roots.forEach(function (p) { root(p, 1); });
        P.twigs.forEach(function (p) { root(p, 0.7); });
        K.lit('hi', 1.1);
        K.oval(P.crown[0], P.crown[1], P.crown[2] * 0.93, P.crown[3] * 1.5, 0.08 + 0.13 * breath(u, 6.4, -0.45));   /* the crown answers, a quarter breath later */
        K.lit('img', 1);
      }
    },
    /* 02 "Macro dolly past the perforated bronze leaves. Gentle glints advance along the veins.
       Keep focus on metalwork." */
    {
      ref: 5, calm: 5, sound: { name: 'drone', at: 1.2, opts: { gain: 0.5 } },
      view: cam(1.2, 484, 222, 1.26, 354, 232),
      light: function (K, u, P) {
        var g = P.glints, span = P.s1 - P.s0 + 220, i, j, p, a;
        for (i = 0; i < g.length; i++) {
          p = g[i]; a = 0;
          for (j = 0; j < 3; j++) a += bell((p.s - (P.s0 - 110 + frac(u / 15.8 + j / 3) * span)) / 74);   /* three bands of light travel out along the branch */
          a = p.w * Math.min(1, a + 0.28 * Math.pow(Math.max(0, Math.sin(u * (1.1 + 1.7 * hash(i)) + TAU * hash(i + 40))), 5));
          if (a < 0.02) continue;
          K.dot(p.x, p.y, 15, 0.8 * a);
          K.glow(p.x, p.y, 8 + 12 * a, 0.5 * a, GOLD_HI);
        }
        K.lit('hi', 1.2);
      }
    },
    /* 03 "Medium wide on performers. Subtle synchronized gentle swaying, drummers keep time.
       Camera tracks slowly right." Same picture as shot 1: a tighter frame on the stage. */
    {
      ref: 0, calm: 5,
      view: cam(1.68, 322, 246, 1.74, 492, 242),
      light: function (K, u, P) {
        var ph = frac(u / 1.3), hit = Math.pow(1 - ph, 2), front = 30 + 340 * Math.sqrt(ph);   /* the drum: a beat of light runs out along the steps */
        P.steps.forEach(function (p) {
          K.trail(p, 0, p.len, 4, function (s, x) { return 0.06 + 0.5 * hit * bell((Math.abs(x - P.base[0]) - front) / 55); });
        });
        K.lit('hi', 0.9);
        P.troupe.forEach(function (b, i) {                               /* the two rows sway in the light, one after the other */
          K.oval(b[0] + b[2] / 2, b[1] + b[3] / 2 - 2, b[2] * 0.7, b[3] * 1.5, 0.14 + 0.17 * breath(u, 2.6, i * 0.5));
        });
        K.lit('img', 1);
      }
    },
    /* 04 "Glide gently along the channel at water level. Keep architecture fixed. Subtle moving
       fronds and reflections." The far end of the channel stays put while the frame grows. */
    {
      ref: 6, calm: 5,
      view: function (u) {
        var z = Math.pow(1.22, clamp01(u / TAIL)), v = prep(6).vanish;
        return { zoom: z, fx: v[0] + (IW / 2 - v[0]) / z, fy: v[1] + (IH / 2 - v[1]) / z };
      },
      light: function (K, u, P) {
        var i, p, pp, y, w;
        for (i = 0; i < 10; i++) {                                       /* glitter slides down the water toward the lens */
          p = frac(i / 10 + u * 0.075); pp = p * p;
          y = P.far + (IH - P.far) * pp;
          w = spanAt(P.water, Math.min(y, IH - 0.5));                    /* the two banks at that depth */
          if (!w) continue;
          K.oval((w[0] + w[1]) / 2 + 6 * Math.sin(i * 2.4 + u * 0.7), y, (w[1] - w[0]) * 0.5, 1.5 + 13 * pp, 0.8 * Math.sin(Math.PI * p));
        }
        K.dot(P.sun[0], P.sun[1], 80, 0.18 + 0.12 * breath(u, 5.6));     /* the low sun breathes */
        for (i = 0; i < 6; i++) {                                        /* and flickers through the fronds */
          K.dot(150 + 520 * hash(i + 3) + 16 * Math.sin(u * 0.5 + i), 40 + 120 * hash(i + 11), 62, 0.08 + 0.16 * Math.pow(breath(u, 3.2 + 0.7 * i, hash(i)), 2));
        }
        K.lit('hi', 1);
      }
    },
    /* 05 "Slow macro push into the stationary seed. Golden rings pulse softly. No hands." */
    {
      ref: 4, calm: 5, sound: { name: 'ring', at: 0.9, opts: { gain: 0.6 } },
      view: cam(1, 416, 233, 1.3, 452, 222),
      light: function (K, u, P) {
        var j, p, e;
        for (j = 0; j < 3; j++) {                                        /* three wave fronts cross the rings, one every 2.4 s */
          p = frac(u / 7.2 + j / 3);
          e = ringAt(P.rings, 60 + 380 * p);
          K.ring(e[0], e[1], e[2], e[3], 0.16 + 0.1 * p, 0.9 * Math.sin(Math.PI * Math.pow(p, 0.8)));
        }
        K.lit('hi', 1.15);
        K.dot(P.seed[0], P.seed[1], 125, 0.08 + 0.13 * breath(u, 4.8, -0.25));
        K.lit('img', 1);
      }
    },
    /* 06 "The hand releases the existing seed once and withdraws. Thin amber light pulses follow
       the tabletop roots." Close on the hand and the seed. */
    {
      ref: 1, calm: 7.4, sound: { name: 'roots', at: 3, opts: { gain: 0.55, dur: 6 } },
      view: cam(1.74, 466, 340, 1.9, 506, 340),
      light: function (K, u, P) {
        var ring = P.ring, period = 3.6, tail = 62;
        K.oval(ring[0], ring[1], ring[2] * 1.6, ring[3] * 2.4, 0.2 + 0.6 * bell((u - 2.3) / 0.9) + 0.12 * breath(u, 3.8));   /* the ring under the seed answers once */
        P.table.forEach(function (p) {                                   /* then the light walks out, root after root */
          var t = u - 3 - p.delay, n, k, head;
          if (t <= 0) return;
          K.trail(p, 0, Math.min(p.len, t * TABLE_SPEED), 3.2, 0.1);     /* a root that has been reached stays awake */
          for (k = 0; k < 2; k++) {
            n = Math.floor(t / period) - k;
            if (n < 0) continue;
            head = (t - n * period) * TABLE_SPEED;
            comet(K, p, head, tail, 3.6, 0.9, EMBER);
          }
        });
        K.lit('hi', 1.3);
      }
    },
    /* 07 "Tilt up from the console along aisle. A single wave of light follows ground roots
       toward the stage, then climbs the bronze trunk." Same picture as shot 6. */
    {
      ref: 1, calm: 8.6, sound: { name: 'pulse', at: 1.1, opts: { gain: 0.5, dur: 6 } },
      view: function (u) {
        var p = R.ease.inOut(inv(0.5, 8.7, u));
        return { zoom: lerp(1.5, 1.27, p), fx: lerp(486, 468, p), fy: lerp(310, 184, p) };
      },
      light: function (K, u, P) {
        var route = P.route, head = route.len * inv(1.2, 7.3, u), c = P.crown, b;
        function width(s, x, y) { return y > 212 ? 3 + (y - 212) * 0.05 : 8; }   /* thin on the floor, the whole trunk above it */
        if (u > 1.2) {
          K.trail(route, 0, Math.min(head, route.len), width, 0.14);     /* what the wave has passed keeps a low glow */
          comet(K, route, head, 110, width, 1, EMBER);
          if (P.side) comet(K, P.side, P.side.len * inv(1.5, 4, u) * 1.6, 60, 4, 0.7, null);
          K.lit('hi', 1.3);
        }
        b = smooth(inv(7, 8.8, u));                                      /* the crown takes the light */
        if (b > 0) {
          K.oval(c[0], c[1], c[2] * (0.28 + 0.8 * b), c[3] * (0.52 + 0.8 * b), 0.8 * b);
          K.lit('hi', 1);
          K.oval(c[0], c[1], c[2] * (0.28 + 0.8 * b), c[3] * (0.52 + 0.8 * b), 0.3 * b);
          K.lit('img', 1);
        }
      }
    },
    /* 08 "Gentle wildlife close-up, oryx blinks and turns slightly toward the breeze. Keep both
       horns rigid. Moonlight on fur." */
    {
      ref: 7, calm: 5.5,
      headClip: 0.16,                                                    /* the clip has its moon in the corner where the heading sits */
      view: cam(1.2, 485, 196, 1.36, 524, 174),
      light: function (K, u, P) {
        var m = P.moon, b = breath(u, 7.5, -0.25), p = inv(-0.5, 10.5, u), i;
        K.glow(m[0], m[1], m[2] * 13, 0.1 + 0.07 * b, MOON);             /* the moon's halo breathes */
        K.glow(m[0], m[1], m[2] * 30, 0.06 + 0.04 * b, MOON);
        K.oval(lerp(P.veil[0], P.veil[2], p), lerp(P.veil[1], P.veil[3], p), 85, 170, 0.5, -0.5);   /* a veil of moonlight crosses the animal, rump to head */
        K.lit('hi', 0.55, MOON);
        p = R.ease.inOut(inv(2.4, 6.6, u));                              /* one gleam climbs the horns, which do not move */
        if (p > 0 && p < 1) {
          P.horns.forEach(function (h) { comet(K, h, (h.len + 70) * p, 70, 3.4, 0.6, null); });
          K.lit('img', 1);
        }
        for (i = 0; i < 7; i++) {                                        /* and the breeze turns the leaves in it */
          K.dot(60 + 380 * hash(i + 2) + 14 * Math.sin(u * 0.6 + i * 1.7), 30 + 150 * hash(i + 21) + 8 * Math.cos(u * 0.5 + i), 46, 0.5 * Math.pow(breath(u, 2.6 + 1.9 * hash(i + 5), hash(i + 9)), 2));
        }
        K.lit('hi', 0.9);
      }
    },
    /* 09 "Smooth tilt up from the crown to reveal entire dotted oryx constellation. Hold final
       composition. Dots twinkle subtly without changing the outline." */
    {
      ref: 2, calm: 9, sound: { name: 'rise', at: 0.8, opts: { gain: 0.5 } },
      view: function (u) {
        var p = R.ease.inOut(inv(0.4, 6.6, u));
        return { zoom: lerp(1.5, 1.1, p), fx: lerp(414, 408, p), fy: lerp(310, 212, p) };
      },
      light: function (K, u, P) {
        var d = P.dots, n = d.length, on = u > 6.2 && u < 9.3, front = lerp(190, 650, inv(6.2, 9, u)), i, p, tw, sw;
        for (i = 0; i < n; i++) {
          p = d[i];
          tw = Math.pow(Math.max(0, Math.sin(u * (0.9 + 2.1 * hash(i)) + TAU * hash(i + 70))), 8);   /* each light on its own slow clock */
          sw = on ? bell((p[0] - front) / 46) : 0;                       /* once revealed, one ripple from the tail to the horns */
          K.glow(p[0], p[1], 5.5 + 4 * tw + 4 * sw, 0.06 + 0.4 * tw + 0.34 * sw, DRONE);
        }
        K.oval(P.crown[0], P.crown[1], P.crown[2] * 1.1, P.crown[3] * 1.45, 0.07 + 0.08 * breath(u, 6));   /* the tree keeps its warm breath under the sky */
        K.lit('img', 1);
      }
    },
    /* 10 "Wide slow lateral glide. One distant gold willow firework blooms and falls behind the
       tree. Keep all sky free of drones." */
    {
      ref: 3, calm: 5, sound: { name: 'willow', at: 1, opts: { gain: 0.5 } },
      view: cam(1.14, 466, 214, 1.14, 367, 214),
      light: function (K, u, P) {
        willows(K, u, P, 1);
        K.oval(P.crown[0], P.crown[1], P.crown[2] * 1.02, P.crown[3] * 1.1, 0.07 + 0.07 * breath(u, 5.5));
        K.lit('img', 1);
      }
    },
    /* 11 "Locked hero shot. Existing fireworks gently fade to black sky. Hold warm tree and
       audience for final three seconds. No new bursts." Same picture as shot 10: locked and
       wide, the sky going dark through the renderer's reveal mask (everything under the
       skyline stays lit). */
    {
      ref: 3, calm: 10,
      view: function () { return { zoom: 1, fx: IW / 2, fy: IH / 2 }; },
      dim: function (u) { return 1 - 0.985 * smooth(inv(0.8, 6.6, u)); },
      reveal: function (g, toMask, P) {
        var s = P.sky, i, q;
        g.beginPath();
        q = toMask(-8, IH + 8); g.moveTo(q[0], q[1]);
        q = toMask(-8, s[0][1]); g.lineTo(q[0], q[1]);
        for (i = 0; i < s.length; i++) { q = toMask(s[i][0], s[i][1]); g.lineTo(q[0], q[1]); }
        q = toMask(IW + 8, s[s.length - 1][1]); g.lineTo(q[0], q[1]);
        q = toMask(IW + 8, IH + 8); g.lineTo(q[0], q[1]);
        g.closePath(); g.fill();
        /* the crown keeps its own light, and a little of the air around its leaves */
        s = P.canopy;
        g.beginPath();
        for (i = 0; i < s.length; i++) { q = toMask(s[i][0], s[i][1]); g[i ? 'lineTo' : 'moveTo'](q[0], q[1]); }
        g.closePath(); g.fill();
        g.lineWidth = 7 * Math.abs(toMask(1, 0)[0] - toMask(0, 0)[0]); g.stroke();
      },
      light: function (K, u, P) {
        willows(K, u + SHOT, P, 1 - smooth(inv(0.2, 4.4, u)));           /* the last sparks fall and are not replaced */
        K.oval(P.crown[0], P.crown[1], P.crown[2] * 1.02, P.crown[3] * 1.1, 0.07 + 0.07 * breath(u + SHOT, 5.5));
        K.lit('img', 1);
      }
    }
  ];
  /* a picture the table above was not made for (shots.js changed): a plain slow push, no light */
  var PLAIN = { ref: -1, calm: 5, view: cam(1, 416, 233, 1.12, 416, 228), light: null };

  /* ================================================================== state */
  var Film = (R.Film = { isOpen: false, missingCopy: [] });
  var root = null, ui = {}, L = {}, slots = [], layout = null, built = false;
  var opt = { base: '', media: null, idle: false, light: true, clips: true };
  var st = null;                 /* the showing: see freshState() */
  var shotList = [], cues = [];
  var removeTick = null, idleTimer = 0, resizeTimer = 0, closeTimer = 0;
  var opener = null, inerted = [], tapOnly = false, byHand = false;
  var uiLevel = 1;               /* 1 = controls up, 0 = stepped back; eased, so the title can follow it */
  var missing = {};              /* media addresses known to be absent: each is asked for once per page */
  var said = false;              /* the one console line */
  var noteFrom = null, noteDone = false;   /* play time the stills label came up; null = not yet */
  var voice = null;
  var captionsOn = R.store ? R.store.get('film.captions', true) !== false : true;
  var localMuted = !!(R.prefs && R.prefs.muted);
  var mapCache = {};
  var lastStamp = 0;             /* real time of the last frame, in ms (see tick) */

  function freshState(index, u) {
    return {
      index: index,              /* shot on screen, 0 to 10 */
      pos: index * SHOT + u,     /* seconds of play time since the start of shot 1 */
      playing: true, ended: false,
      cur: null,                 /* slot showing the shot */
      nxt: null,                 /* slot loading (or holding) the shot that comes next */
      mix: null,                 /* { slot, t0, dur, u0 }: the outgoing picture during a dissolve */
      from: null, endOnShow: false, jumpMix: 0,
      voice: 'none',             /* none | loading (waiting for its moment) | on | done */
      voiceUrl: '',
      voiceAt: 0,                /* seconds into the shot at which the take begins */
      voiceLive: false,          /* its moment has come: it runs with the clock */
      voiceBlocked: false,       /* the browser wants a gesture first */
      gDone: -1, seen: -1
    };
  }
  function defOf(index) {
    var d = SHOTS[index], s = shotList[index];
    if (s && typeof s[0] === 'number' && s[0] !== d.ref) { d = Object.create(PLAIN); d.ref = s[0]; }
    return d;
  }

  /* ================================================================== picture slots */
  /* Stand-in for Roots.Still when still.js is absent: the same calls, a plain picture
     (no lens, no reveal). The film must open and run either way. */
  function PlainStill(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.img = null; this.size = null;
    this.fit = 'cover'; this.band = BAND; this.view = { zoom: 1, fx: IW / 2, fy: IH / 2 }; this.overlays = []; this.reveal = null; this.dim = 1;
  }
  PlainStill.prototype = {
    load: function (src, o) {
      var me = this; o = o || {};
      return new Promise(function (ok, fail) {
        var img = new window.Image();
        img.onload = function () { me.img = img; me.fit = o.fit || 'cover'; me.band = o.band || BAND; me.overlays = o.overlays || []; if (o.view) me.view = o.view; ok(); };
        img.onerror = function () { fail(new Error('picture not found: ' + src)); };
        img.src = src;
      });
    },
    setView: function (v) { this.view = v; return this; },
    resize: function () { this.size = R.fitCanvas(this.canvas, 2600000); return this.size; },
    _x: function () {
      var W = this.size.w, H = this.size.h, iw = this.img ? this.img.naturalWidth : IW, ih = this.img ? this.img.naturalHeight : IH, v = this.view, b = this.band;
      var band = this.fit === 'band', s, y0 = 0, y1 = H, base, boost, bh;
      if (!band) s = Math.max(W / iw, H / ih) * v.zoom;
      else { base = W / iw; boost = clamp((H * b.height) / (ih * base), 1, b.maxZoom); bh = ih * base * boost; y0 = Math.max(0, H * b.centre - bh / 2); y1 = Math.min(H, y0 + bh); s = base * boost * v.zoom; }
      return { s: s, ox: clamp(W / 2 - v.fx * s, W - iw * s, 0), oy: clamp((y0 + y1) / 2 - v.fy * s, y1 - ih * s, y0), y0: y0, y1: y1, band: band, iw: iw, ih: ih };
    },
    window: function () { if (!this.size) this.resize(); var X = this._x(), d = this.size.dpr || 1; return { x: 0, y: X.y0 / d, w: this.size.w / d, h: (X.y1 - X.y0) / d, band: X.band }; },
    draw: function (time) {
      if (!this.size) this.resize();
      var g = this.ctx, W = this.size.w, H = this.size.h, X, i;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#04060a'; g.fillRect(0, 0, W, H);
      if (!this.img) return;
      X = this._x();
      g.save(); g.beginPath(); g.rect(0, X.y0, W, X.y1 - X.y0); g.clip();
      g.drawImage(this.img, X.ox, X.oy, X.iw * X.s, X.ih * X.s);
      g.restore();
      for (i = 0; i < this.overlays.length; i++) {
        g.save(); g.globalCompositeOperation = 'lighter';
        try { this.overlays[i](g, function (x, y) { return [X.ox + x * X.s, X.oy + y * X.s]; }, time, X.s, 1); } catch (e) { /* the picture still shows */ }
        g.restore();
      }
    }
  };

  function makeSlot(name) {
    var canvas = R.el('canvas', { 'class': 'film-canvas', 'aria-hidden': 'true' });
    var slot = {
      name: name, el: R.el('div', { 'class': 'film-slot' }, [canvas]), canvas: canvas, still: null,
      shot: -1, def: null, token: 0,
      pic: false,                /* the picture is in */
      done: false,               /* the picture has loaded or failed */
      ready: false,              /* may be shown: picture settled and the video question answered */
      late: false,               /* waited long enough for the video */
      live: false,               /* on screen */
      video: null, probe: null, videoState: 'none', videoOn: false,
      ran: false,                /* its clip has run since it was last put in place (see syncVideo) */
      maps: null, size: null, win: null, sig: '', drawn: false, u: 0, uu: 0
    };
    slot.still = R.Still ? R.Still.create(canvas, { maxPixels: 2600000, grain: 0.6, vignette: 0.36, bloom: 0.55 }) : new PlainStill(canvas);
    slot.overlay = function (ctx, toScreen, time, k) {
      var def = slot.def;
      if (!def || !def.light || !slot.maps || opt.light === false) return;
      K.begin(ctx, toScreen, k, slot);
      def.light(K, slot.uu, prep(def.ref), slot);
    };
    slot.reveal = function (g, w, h, toMask) { if (slot.def && slot.def.reveal) slot.def.reveal(g, toMask, prep(slot.def.ref)); };
    return slot;
  }

  function refSrc(n) { return opt.base + 'Zaid/refs/' + n + '.png'; }
  /* What the media folder holds. Zaid/media/media.js (Roots.media), when the page loads it,
     lists the files; without it they are looked for by number. '' = there is no such file. */
  function listed(kind) { var M = R.media, l = M && typeof M === 'object' ? M[kind] : null; return l && typeof l === 'object' ? l : null; }
  function replaced(index, kind) { var o = opt.media && opt.media[index + 1]; return o && o[kind] ? String(o[kind]) : ''; }
  function mediaUrl(index, kind) {
    var n = index + 1, own = replaced(index, kind), list;
    if (own) return own;
    if (kind === 'video' && !opt.clips) return '';
    list = listed(kind === 'video' ? 'clips' : 'voices');
    if (!list) return opt.base + 'Zaid/media/' + pad2(n) + (kind === 'video' ? '.mp4' : '.mp3');
    if (typeof list[n] !== 'string' || !list[n]) return '';
    return opt.base + (typeof R.media.base === 'string' ? R.media.base : 'Zaid/media/') + list[n];
  }
  /* A clip that failed for a chapter's picture is not asked for again here, and the other way
     round: Roots.App.clip keeps the same note in Roots.media.missing. */
  function clipGone(index, url) {
    var M = R.media;
    return !url || !!missing[url] || (!replaced(index, 'video') && !!(M && M.missing && M.missing[index + 1]));
  }
  function noteClipGone(index, url) {
    missing[url] = true;
    if (!replaced(index, 'video') && listed('clips')) { try { (R.media.missing = R.media.missing || {})[index + 1] = true; } catch (e) { /* a frozen list */ } }
  }

  /* the two small pictures the light is made of: the picture itself, and its highlights
     (the picture multiplied by itself, plus a soft halo of the same). Built without reading
     a pixel back, so it works from the file protocol. */
  function buildMaps(img) {
    var iw = img.naturalWidth || IW, ih = img.naturalHeight || IH, w = 640, h = Math.max(1, Math.round(w * ih / iw));
    var a = canvasOf(w, h), b = canvasOf(w, h), s = canvasOf(80, 80 * ih / iw), g = a.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
    g = b.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    g.globalCompositeOperation = 'multiply'; g.drawImage(img, 0, 0, w, h);
    s.getContext('2d').drawImage(b, 0, 0, s.width, s.height);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.7; g.drawImage(s, 0, 0, w, h);
    return { w: w, h: h, iw: iw, ih: ih, img: a, hi: b };
  }
  function mapOf(maps, name, tint) {
    var key, c, g;
    if (!maps) return null;
    if (!tint) return maps[name];
    key = name + '*' + tint.join(',');
    c = maps[key];
    if (!c) {
      c = maps[key] = canvasOf(maps.w, maps.h); g = c.getContext('2d');
      g.drawImage(maps[name], 0, 0);
      g.globalCompositeOperation = 'multiply'; g.fillStyle = R.rgba(tint, 1); g.fillRect(0, 0, maps.w, maps.h);
    }
    return c;
  }
  function mapsFor(ref, src, cb) {
    var e = mapCache[ref], img;
    if (e && e.src === src) { if (e.maps) cb(e.maps); else e.wait.push(cb); return; }
    e = mapCache[ref] = { src: src, maps: null, wait: [cb] };
    img = new window.Image();
    img.onload = function () {
      try { e.maps = buildMaps(img); } catch (err) { e.maps = null; }
      e.wait.splice(0).forEach(function (f) { if (e.maps) f(e.maps); });
    };
    img.onerror = function () { e.wait.length = 0; };
    img.src = src;
  }
  /* keep the light maps of the pictures in the two slots, drop the rest */
  function trimMaps() {
    Object.keys(mapCache).forEach(function (k) {
      if (!slots.some(function (s) { return s.def && s.shot >= 0 && String(s.def.ref) === k; })) delete mapCache[k];
    });
  }

  function hideSlot(slot) { slot.el.classList.remove('is-on'); slot.el.style.opacity = '0'; }
  function blank(slot) {
    var g = slot.canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000'; g.fillRect(0, 0, slot.canvas.width, slot.canvas.height);
  }
  function sizeSlot(slot) {
    try { slot.size = slot.still.resize(); slot.win = slot.still.window(); } catch (e) { slot.size = null; slot.win = null; }
    slot.sig = '';
    placeVideo(slot);
  }
  function settle(slot) { slot.ready = slot.done && (slot.videoState !== 'probing' || slot.late); }

  function dropVideo(slot) {
    var v = slot.video || slot.probe;
    slot.video = null; slot.probe = null; slot.videoState = 'none'; slot.videoOn = false;
    slot.el.classList.remove('has-video');
    if (!v) return;
    try { v.pause(); } catch (e) { /* never started */ }
    if (v.parentNode) v.parentNode.removeChild(v);
    v.removeAttribute('src');
    try { v.load(); } catch (e) { /* nothing to release */ }
  }
  function release(slot) {
    slot.token++;
    dropVideo(slot);
    hideSlot(slot);
    slot.live = false; slot.ready = false; slot.done = false; slot.shot = -1;
  }

  /* Ask for the video of a shot with a detached element: when the file is missing its error
     event answers, and because the element is not in the page that event reaches nobody else. */
  function probeVideo(slot, index, tk) {
    var url = mediaUrl(index, 'video'), v, answered = false;
    if (clipGone(index, url)) { slot.videoState = 'missing'; return; }
    v = document.createElement('video');
    v.muted = true; v.defaultMuted = true; v.playsInline = true; v.loop = false; v.preload = 'auto';
    try { v.volume = 0; v.disableRemotePlayback = true; v.disablePictureInPicture = true; } catch (e) { /* older browsers */ }
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.setAttribute('aria-hidden', 'true'); v.setAttribute('tabindex', '-1');
    v.className = 'film-video';
    slot.videoState = 'probing'; slot.probe = v;
    function ok() {
      if (answered) return;
      answered = true;
      if (slot.token !== tk || slot.probe !== v) return;
      slot.probe = null;
      if (slot.live) { slot.video = v; dropVideo(slot); slot.videoState = 'late'; return; }   /* its shot has already begun as a still */
      slot.video = v; slot.videoState = 'ok';
      settle(slot);
    }
    function bad() {
      if (answered) return;
      answered = true;
      if (slot.token !== tk || slot.probe !== v) return;                 /* let go meanwhile: that says nothing about the file */
      noteClipGone(index, url);
      slot.probe = null; slot.videoState = 'missing';
      settle(slot);
    }
    v.addEventListener('canplay', ok); v.addEventListener('loadeddata', ok);
    v.addEventListener('error', bad);
    try { v.src = url; } catch (e) { bad(); }
  }
  function placeVideo(slot) {
    var v = slot.video, w = slot.win;
    if (!v) return;
    if (layout && layout.mode === 'tall' && w) { v.style.top = w.y + 'px'; v.style.height = w.h + 'px'; }
    else { v.style.top = ''; v.style.height = ''; }
  }
  function playEl(el) { var p; try { p = el.play(); if (p && p.then) p.then(null, function () { /* a later frame tries again */ }); } catch (e) { /* not ready */ } return p; }
  /* the clip takes the place of the still (which rests, unseen, under it: see film.css) */
  function startVideo(slot) {
    var v = slot.video;
    if (!v || slot.videoOn) return;
    slot.videoOn = true; slot.ran = false;
    slot.el.appendChild(v);
    slot.el.classList.add('has-video');
    placeVideo(slot);
    v.addEventListener('error', function () {                           /* the file broke off mid-shot: back to the still */
      if (slot.video === v) { dropVideo(slot); slot.sig = ''; slot.drawn = false; placeHeading(); }
    });
  }
  /* The film clock leads and the clip follows, loosely. A clip is one long run of frames behind
     a single key frame, so setting its time makes the decoder start again from the first frame,
     and a machine that is short of breath falls further behind for it. So:
     - a clip is put where the clock is only before it runs (a shot joined part way in: a deep
       link, a review frame, a jump inside the shot);
     - once it runs it is never moved. A small difference is closed by playing a touch slower
       or faster; a clip that cannot keep up simply trails, and the cut takes it where it is.
     A clip shorter than its ten seconds rests on its last frame; a longer one is cut by the
     shot that follows. */
  function syncVideo(slot, u, run) {
    var v = slot.video, d, want, off, rate;
    if (!v || !slot.videoOn) return;
    if (!run && !v.paused) v.pause();
    if (v.seeking) return;
    d = v.duration; want = isFinite(d) && d > 0 ? Math.min(u, d) : u;
    off = v.currentTime - want;
    if (Math.abs(off) > (slot.ran ? 2 : run ? 0.4 : 0.12)) { try { v.currentTime = want; } catch (e) { /* not seekable yet */ } return; }
    if (!run || v.ended || (isFinite(d) && u >= d)) return;
    slot.ran = true;
    rate = Math.abs(off) < 0.03 ? 1 : Math.round(clamp(1 - off * 0.9, 0.85, 1.1) * 50) / 50;
    if (v.playbackRate !== rate) { try { v.playbackRate = rate; } catch (e) { /* it stays at 1 */ } }
    if (v.paused) playEl(v);
  }

  function loadSlot(slot, index, urgent) {
    var def = defOf(index), tk, src = refSrc(def.ref), p;
    release(slot);
    tk = slot.token;
    slot.shot = index; slot.def = def; slot.pic = false; slot.late = false; slot.maps = null; slot.drawn = false; slot.u = 0; slot.uu = 0;
    trimMaps();
    try {
      p = slot.still.load(src, {
        fit: layout ? layout.fit : 'cover', band: BAND, view: viewOf(def, 0),
        overlays: [slot.overlay], reveal: def.reveal ? slot.reveal : null, dim: 1
      });
    } catch (e) { p = Promise.reject(e); }
    p.then(function () {
      if (slot.token !== tk) return;
      slot.pic = true; slot.done = true; sizeSlot(slot); settle(slot);
    }, function () {
      if (slot.token !== tk) return;
      slot.pic = false; slot.done = true; settle(slot);                  /* no picture: the shot runs on black with its words */
      blank(slot);
    });
    mapsFor(def.ref, src, function (maps) { if (slot.token === tk) { slot.maps = maps; slot.sig = ''; } });
    probeVideo(slot, index, tk);
    /* a video that takes longer than this to answer is not waited for; its shot plays as a still */
    window.setTimeout(function () { if (slot.token === tk) { slot.late = true; settle(slot); } }, urgent ? WAIT_NOW : WAIT_AHEAD);
  }

  function viewOf(def, u) {
    var v = def.view(u), z = v.zoom;
    /* a frame wider than 16:9 crops the picture top and bottom: pull back as far as it allows */
    if (layout && layout.wide < 1) z = Math.max(1, z * layout.wide);
    return { zoom: z, fx: v.fx, fy: v.fy };
  }

  function drawSlot(slot, u) {
    var def = slot.def, uu, sig;
    slot.u = u;
    if (!def || !slot.pic || !slot.size) return;
    if (slot.videoOn) return;                                            /* the clip is the picture */
    uu = R.prefs.reducedMotion ? def.calm : u;
    sig = slot.shot + '|' + uu.toFixed(3) + '|' + (def.dim ? u.toFixed(3) : '') + '|' + slot.size.w + 'x' + slot.size.h + '|' + (slot.maps ? 1 : 0);
    if (sig === slot.sig) return;
    slot.sig = sig; slot.uu = uu; slot.drawn = true;
    try {
      slot.still.setView(viewOf(def, uu));
      if (def.dim) slot.still.dim = def.dim(u);
      slot.still.draw(st ? st.pos : 0);
    } catch (e) { /* one bad frame must not stop the film */ }
  }

  /* ================================================================== sound */
  function soundOn() { return R.Audio ? !R.Audio.muted : !localMuted; }
  /* under the finished soundtrack the site's own bed is silent; under a single take it steps down */
  function duck(on) {
    var whole = Film.isOpen && st && !st.ended && !!mixUrl();
    if (R.Audio && R.Audio.duck) R.Audio.duck(whole ? 1 : on ? DUCK : 0, on || whole ? 0.5 : 1.2);
  }

  /* The finished soundtrack: one file with voice and music for the whole film, as it was mixed.
     When the folder has it, it is what is heard (st.voice = 'mix'): it is never cut at a shot
     change, and the film clock follows it. The single takes below are for when it is missing. */
  var music = null;
  function mixUrl() {
    var M = R.media, t = M && M.soundtrack, url;
    if (!t || !t.src || opt.media || !window.Audio) return '';
    url = opt.base + (typeof M.base === 'string' ? M.base : 'Zaid/media/') + t.src;
    return missing[url] ? '' : url;
  }
  function startMix(url) {
    var s = st;
    if (s.voice === 'mix') return;
    stopVoice();
    if (!music) {
      music = new window.Audio(); music.preload = 'auto';
      music.addEventListener('error', function () {
        if (!music.getAttribute('src')) return;
        missing[music.getAttribute('src')] = true;                       /* not there: the single takes do the talking */
        music.removeAttribute('src');
        if (st && st.voice === 'mix') { st.voice = 'none'; if (!st.ended) startVoice(st.index); }
      });
    }
    s.voice = 'mix'; s.voiceBlocked = false;
    if (music.getAttribute('src') !== url) {
      music.src = url;
      music.muted = true; playEl(music);                                  /* started, unheard, inside the opening click: see startVoice */
      try { music.pause(); } catch (e) { /* never started */ }
    }
    music.muted = !soundOn();
    duck(true);
  }
  function playMix() {
    var p = playEl(music);
    if (p && p.then) p.then(null, function (e) { if (st && e && e.name === 'NotAllowedError') st.voiceBlocked = true; });
  }
  function stopMix() { if (music && !music.paused) { try { music.pause(); } catch (e) { /* not playing */ } } }
  function syncMix(run, dt) {
    var s = st, a = music, off;
    if (!a || s.voice !== 'mix') return;
    if (!run) { stopMix(); return; }
    if (s.voiceBlocked || a.seeking || a.readyState < 2 || a.ended) return;
    off = a.currentTime - s.pos;
    if (a.paused) {
      if (off > 0.03 && off < 1.5 && s.mixWaits) return;                  /* the picture was held up: the sound waits for it */
      s.mixWaits = false;
      if (Math.abs(off) > 0.15) { try { a.currentTime = s.pos + VOICE_LEAD; } catch (e) { /* from where it is */ } return; }
      playMix();
    } else if (off > 0.4) { s.mixWaits = true; stopMix(); }
    else if (off < -0.4) stopMix();                                       /* the next frame puts it where the clock is */
    else s.pos = Math.max(s.index * SHOT, s.pos + clamp(off, -0.3 * dt, 0.3 * dt));
  }

  /* Narration. One audio element for every take: started inside the click that opened the film,
     it may go on to later files without another gesture (phones insist on that). A take does
     not begin with its shot: Roots.media.voiceAt says how far in, and voiceGain the level the
     take was given in the finished mix. So the element stands at its beginning until its moment
     comes and is started then (syncVoice). Its time is only ever set while it stands still: an
     element that is moved while it plays falls silent for most of a second. */
  function voiceAtOf(index) {
    var M = R.media, t = !replaced(index, 'audio') && M && M.voiceAt ? +M.voiceAt[index + 1] : 0;
    return isFinite(t) && t > 0 ? Math.min(t, SHOT - 1) : 0;
  }
  /* the take that was raised the most plays at full level and the others sit under it, as mixed */
  function voiceLevel(index) {
    var M = R.media, g = M && M.voiceGain, top = -1e9, k, db;
    if (!g || typeof g !== 'object' || replaced(index, 'audio')) return 1;
    for (k in g) if (Object.prototype.hasOwnProperty.call(g, k) && isFinite(+g[k])) top = Math.max(top, +g[k]);
    db = +g[index + 1];
    return isFinite(db) && top > -1e9 ? clamp(Math.pow(10, (db - top) / 20), 0.05, 1) : 1;
  }
  function voiceEl() {
    if (voice) return voice;
    voice = new window.Audio();
    voice.preload = 'auto';
    voice.addEventListener('ended', function () { if (st && st.voiceUrl) { st.voice = 'done'; duck(false); } });
    voice.addEventListener('error', function () {
      if (!st || !st.voiceUrl || voice.getAttribute('src') !== st.voiceUrl) return;
      missing[st.voiceUrl] = true;                                       /* no narration for this shot: the sound gesture takes over */
      st.voiceUrl = ''; st.voice = 'none'; st.voiceLive = false; duck(false);
    });
    return voice;
  }
  function playVoice() {
    var p;
    if (!voice || !st || !st.voiceUrl) return;
    p = playEl(voice);
    if (p && p.then) p.then(null, function (e) { if (st && e && e.name === 'NotAllowedError') st.voiceBlocked = true; });
  }
  function stopVoice() {
    stopMix();
    if (voice && st && st.voiceUrl) {
      try { voice.pause(); } catch (e) { /* not playing */ }
      voice.removeAttribute('src');
      try { voice.load(); } catch (e) { /* nothing loaded */ }
    }
    if (st) { st.voiceUrl = ''; st.voice = 'none'; st.voiceBlocked = false; st.voiceLive = false; }
    duck(false);
  }
  function startVoice(index) {
    var s = st, url = R.frozenTime == null ? mixUrl() : '', a;
    if (url) { startMix(url); return; }
    url = mediaUrl(index, 'audio');
    if (s.voiceUrl && s.voiceUrl === url && s.voice === 'loading') return;   /* already waiting for its moment in this shot */
    stopVoice();
    if (R.frozenTime != null || !url || missing[url]) return;
    a = voiceEl();
    s.voiceUrl = url; s.voice = 'loading'; s.voiceAt = voiceAtOf(index);
    try { a.volume = voiceLevel(index); } catch (e) { /* some phones keep their own level */ }
    try { a.src = url; } catch (e) { s.voiceUrl = ''; s.voice = 'none'; return; }
    /* A phone lets an element play later only if it was first started inside a gesture, and
       the click that opened the film is the one there is: start it, unheard, and stop it again
       at once. It stands at its beginning until syncVoice lets it go. */
    a.muted = true;
    playEl(a);
    try { a.pause(); } catch (e) { /* never started */ }
    a.muted = !soundOn();
  }
  /* Every frame, with the seconds inside the shot. A take is put where the clock is before it
     starts (at its beginning, or further in when the shot was joined part way) and then left
     alone: like the clip, a voice that is moved while it sounds is worse than one that trails. */
  function syncVoice(u, run) {
    var s = st, a = voice, w, d;
    if (!a || !s.voiceUrl || s.voice === 'done') return;
    if (!run) { if (!a.paused) { try { a.pause(); } catch (e) { /* not playing */ } } return; }
    w = u - s.voiceAt;
    if (w < -VOICE_LEAD || s.voiceBlocked || a.seeking) return;          /* not its moment yet · the browser wants a gesture · being moved */
    d = a.duration;
    if (!s.voiceLive) {
      if (Math.abs(a.currentTime - w) > 0.2) {
        if (a.readyState < 1) return;                                    /* still opening: it cannot be moved yet */
        if (!a.paused) { try { a.pause(); } catch (e) { /* not playing */ } }
        if (isFinite(d) && w > d - 0.25) { s.voice = 'done'; duck(false); return; }   /* nothing left of it worth joining */
        try { a.currentTime = Math.max(0, w) + VOICE_LEAD; } catch (e) { /* it plays from where it is */ }
        return;
      }
      s.voiceLive = true; s.voice = 'on'; a.muted = !soundOn(); duck(true);
    }
    if (a.paused && !a.ended && !(isFinite(d) && a.currentTime > d - 0.1)) playVoice();   /* (an element that has run out would start over) */
  }
  function gesture(u) {
    var s = st, g = defOf(s.index).sound;
    if (!g || s.gDone === s.index || u < g.at) return;
    s.gDone = s.index;
    if (u - g.at < 0.3 && s.voice === 'none' && R.Audio && R.Audio.play) R.Audio.play(g.name, g.opts);
  }
  /* the first real input inside the film: wake what the browser held back until a gesture */
  function unlockSound() {
    if (!Film.isOpen) return;
    if (R.Audio && R.Audio.unlock && !R.Audio.unlocked && soundOn()) { R.Audio.unlock(); R.Audio.setScene('film', { fade: 1.2 }); }
    /* a take the browser held back until somebody touched something: started inside this
       gesture; the next frame puts it where the clock is */
    if (st && st.voiceBlocked && st.playing) { st.voiceBlocked = false; st.voiceLive = false; if (st.voice === 'mix') playMix(); else playVoice(); }
  }
  function setSound(on) {
    if (R.Audio) {
      if (on && R.Audio.unlock && !R.Audio.unlocked) { R.Audio.unlock(); R.Audio.setScene('film', { fade: 1.2 }); }
      R.Audio.setMuted(!on);
    } else {
      localMuted = !on;
      if (R.prefs) R.prefs.muted = !on;
      if (R.store) R.store.set('muted', !on);
    }
    if (voice) voice.muted = !on;
    if (music) music.muted = !on;
    paintSound();
  }

  /* ================================================================== captions */
  function partsOf(line) {
    if (R.captionParts) return R.captionParts(line);
    return [String(line).replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim()].filter(Boolean);
  }
  /* The caption phrases of a shot as [{ text, from, to }], seconds inside the shot.
     With Zaid/media/media.js loaded they are the folder's own: split and timed on the voice.
     Otherwise the tagged line is split where the performer pauses and spread over the spoken
     part of the ten seconds in proportion to the length of each part. */
  function cueList(index) {
    var row = shotList[index], line = row && typeof row[2] === 'string' ? row[2] : '', M = R.media, own = null;
    var parts, gaps = [], re = /\[(short|long) pause\]/gi, m, total, w, sum = 0, t = SAY_FROM, out;
    if (M && typeof M.phrases === 'function') { try { own = M.phrases(index + 1); } catch (e) { own = null; } }
    if (Array.isArray(own) && own.length && own.every(function (p) { return p && typeof p.text === 'string' && p.text && isFinite(+p.from) && isFinite(+p.to); })) {
      return own.map(function (p) { var from = clamp(+p.from, 0, SHOT - 1); return { text: p.text, from: from, to: clamp(+p.to, from + 0.5, CAP_LAST) }; });
    }
    parts = partsOf(line);
    while ((m = re.exec(line))) gaps.push(/long/i.test(m[1]) ? GAP_LONG : GAP_SHORT);
    while (gaps.length > parts.length - 1) gaps.pop();
    while (gaps.length < parts.length - 1) gaps.push(GAP_SHORT);
    total = SAY_TO - SAY_FROM - gaps.reduce(function (a, b) { return a + b; }, 0);
    w = parts.map(function (p) { var n = p.length + 8; sum += n; return n; });
    out = parts.map(function (text, i) {
      var cue = { text: text, from: t, to: CAP_END };
      t += total * w[i] / sum + (gaps[i] || 0);
      return cue;
    });
    out.forEach(function (c, i) { if (out[i + 1]) c.to = out[i + 1].from - 0.18; });
    return out;
  }
  function paintCaption(u) {
    var s = st, list = cues[s.index] || [], k = -1, a = 0, i, c, out, key, live;
    if (!s.ended && captionsOn) {
      for (i = 0; i < list.length; i++) if (u >= list[i].from) k = i;
      if (k >= 0) {
        c = list[k];
        out = list[k + 1] && list[k + 1].from - c.to < 0.3 ? 0.16 : 0.3;   /* a quick hand-over to the next phrase, an easy leave at the end */
        a = smooth((u - c.from) / 0.24) * (1 - smooth((u - (c.to - out)) / out));
      }
    }
    key = s.index + ':' + k;
    if (k >= 0 && ui.capKey !== key) { ui.capKey = key; ui.cap.textContent = list[k].text; }
    a = Math.round(a * 1000) / 1000;
    if (a !== ui.capA) { ui.capA = a; ui.cap.style.opacity = a; }
    live = s.voice === 'on' && soundOn() ? 'off' : 'polite';             /* a voice is reading it: do not read it twice */
    if (live !== ui.capLive) { ui.capLive = live; ui.cap.setAttribute('aria-live', live); }
  }

  /* ================================================================== DOM */
  var svg = function (inner) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + inner + '</svg>'; };
  /* the same drawing style as the site's icons (app.js loads after this file, so they are repeated here) */
  var ICON = {
    play: svg('<path class="solid" d="M8 5.5v13l11-6.5z"/>'),
    pause: svg('<path class="solid" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>'),
    next: svg('<path class="solid" d="M17.5 6v12L8.5 12z"/><path d="M6 6.5v11"/>'),      /* points left: forward on a right-to-left page */
    prev: svg('<path class="solid" d="M6.5 6v12l9-6z"/><path d="M18 6.5v11"/>'),
    soundOn: svg('<path d="M4 10v4h3.5L12 18V6L7.5 10z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'),
    soundOff: svg('<path d="M4 10v4h3.5L12 18V6L7.5 10z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
    capsOn: svg('<rect x="3.5" y="5.5" width="17" height="13" rx="2.6"/><path d="M7.5 11h3.5M13.5 11h3M7.5 14.5h7"/>'),
    capsOff: svg('<rect x="3.5" y="5.5" width="17" height="13" rx="2.6"/><path d="M7.5 11h3.5M13.5 11h3M7.5 14.5h7" opacity="0.35"/><path d="M4 3.5l16 17"/>'),
    expand: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
    compress: svg('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    replay: svg('<path d="M5 12a7 7 0 1 0 2.2-5.1"/><path d="M5 4.5V8h3.5"/>')
  };

  /* every word comes from Roots.copy; a key that is missing is listed in Roots.Film.missingCopy */
  function labels() {
    var C = R.copy || {}, F = C.film || {}, U = C.ui || {}, A = C.a11y || {}, miss = [];
    function need(name, v) { if (!v) miss.push(name); return v; }
    var o = {
      film: need('film.label', first(F.label, C.title)),
      pause: need('film.pause', first(F.pause, U.pause)),
      resume: need('film.resume', first(F.resume, U.resume, U.play)),
      mute: need('film.mute', first(F.mute, U.mute)),
      unmute: need('film.unmute', first(F.unmute, U.unmute)),
      next: need('film.next', first(F.next, U.next)),
      prev: need('film.prev', first(F.prev, U.prev)),
      exit: need('film.exit', first(F.exit, U.close)),
      capOn: need('film.captionsOn', first(F.captionsOn)),
      capOff: need('film.captionsOff', first(F.captionsOff)),
      full: need('ui.fullscreen', first(U.fullscreen)),
      unfull: need('ui.exitFullscreen', first(U.exitFullscreen)),
      replay: need('ui.replay', first(U.replay)),
      progress: need('a11y.progress', first(A.progress)),
      of: need('film.of', first(F.of)),
      note: need('film.stillsNote', first(F.stillsNote)),
      title: need('title', first(C.title)),
      sep: first(U.sep, ' · '),
      groups: Array.isArray(F.groups) ? F.groups : [],
      alt: Array.isArray(C.alt) ? C.alt : []
    };
    if (!o.groups.length) miss.push('film.groups');
    Film.missingCopy = miss;
    return o;
  }
  function tagOf(n) { for (var i = 0; i < L.groups.length; i++) if (n <= L.groups[i].upTo) return L.groups[i].tag || ''; return ''; }
  function counter(i) { return R.arDigits(i + 1) + ' ' + (L.of || '/') + ' ' + R.arDigits(COUNT); }

  function setBtn(b, icon, label) {
    if (b._icon !== icon) { b._icon = icon; b.innerHTML = icon; }
    if (label) { b.setAttribute('aria-label', label); b.title = label; }
  }
  function button(cls, icon, label, fn) {
    var b = R.el('button', { type: 'button', 'class': cls, onclick: fn });
    setBtn(b, icon, label);
    return b;
  }
  function pill(cls, icon, text, fn) {
    var b = R.el('button', { type: 'button', 'class': cls, onclick: fn });
    b.innerHTML = icon;
    b.appendChild(R.el('span', { text: text }));
    return b;
  }

  function build() {
    var mk = R.el, i, seg, fill, groupA, groupB;
    L = labels();
    root = mk('div', { 'class': 'film', role: 'dialog', 'aria-modal': 'true', 'aria-label': L.film || null, dir: 'rtl', lang: 'ar', tabindex: '-1', hidden: '' });

    ui.picture = mk('div', { 'class': 'film-picture', role: 'img' });
    slots = [makeSlot('a'), makeSlot('b')];
    slots.forEach(function (s) { ui.picture.appendChild(s.el); });
    ui.stage = mk('div', { 'class': 'film-stage' }, [ui.picture]);
    ui.shadeTop = mk('div', { 'class': 'film-shade film-shade--top', 'aria-hidden': 'true' });
    ui.shadeBottom = mk('div', { 'class': 'film-shade film-shade--bottom', 'aria-hidden': 'true' });

    ui.cap = mk('p', { 'class': 'film-caption', 'aria-live': 'polite', 'aria-atomic': 'true' });
    ui.capzone = mk('div', { 'class': 'film-capzone' }, [ui.cap]);
    ui.note = mk('p', { 'class': 'film-note', role: 'status' });

    ui.tag = mk('span', { 'class': 'film-tag' });
    ui.title = mk('h2', { 'class': 'film-title' });
    ui.heading = mk('div', { 'class': 'film-heading' }, [ui.tag, ui.title]);
    ui.exit = button('film-btn film-exit', ICON.close, L.exit, function () { Film.close(); });
    ui.top = mk('div', { 'class': 'film-top' }, [ui.heading, ui.exit]);

    ui.prev = button('film-btn film-prev', ICON.prev, L.prev, function () { Film.prev(); });
    ui.pause = button('film-btn film-btn--main film-pause', ICON.pause, L.pause, function () { Film.toggle(); });
    ui.next = button('film-btn film-next', ICON.next, L.next, function () { Film.next(); });
    ui.count = mk('span', { 'class': 'film-count' });
    ui.mute = button('film-btn film-mute', ICON.soundOn, L.mute, function () { setSound(!soundOn()); });
    ui.caps = button('film-btn film-caps', ICON.capsOn, L.capOff, function () { setCaptions(!captionsOn); });
    ui.full = button('film-btn film-full', ICON.expand, L.full, toggleFull);
    if (!L.capOn || !L.capOff) ui.caps.hidden = true;                    /* no words for it: no control */
    if (!canFull() || !L.full || !L.unfull) ui.full.hidden = true;
    groupA = mk('div', { 'class': 'film-group film-group--a' }, [ui.prev, ui.pause, ui.next, ui.count]);
    groupB = mk('div', { 'class': 'film-group film-group--b' }, [ui.mute, ui.caps, ui.full]);

    ui.progress = mk('div', { 'class': 'film-progress', role: 'group', 'aria-label': L.progress || null });
    ui.segs = []; ui.fills = []; ui.fillV = [];
    for (i = 0; i < COUNT; i++) {
      fill = mk('i', { 'aria-hidden': 'true' });
      seg = mk('button', { type: 'button', 'class': 'film-seg', 'data-shot': i + 1 }, [fill]);
      seg.addEventListener('click', (function (n) { return function () { Film.seek(n + 1, 0); }; })(i));
      ui.segs.push(seg); ui.fills.push(fill); ui.fillV.push(-1);
      ui.progress.appendChild(seg);
    }
    ui.bottom = mk('div', { 'class': 'film-bottom' }, [groupA, groupB, ui.progress]);

    ui.endTitle = mk('h2', { 'class': 'film-end-title', text: L.title });
    ui.replay = pill('film-pill film-pill--gold', ICON.replay, L.replay, replay);
    ui.endExit = pill('film-pill', ICON.close, L.exit, function () { Film.close(); });
    ui.end = mk('div', { 'class': 'film-end' }, [ui.endTitle, mk('div', { 'class': 'film-end-actions' }, [ui.replay, ui.endExit])]);

    [ui.stage, ui.shadeTop, ui.shadeBottom, ui.capzone, ui.note, ui.top, ui.bottom, ui.end].forEach(function (n) { root.appendChild(n); });
    document.body.appendChild(root);

    /* a click on the picture pauses; on a touch screen the first tap only brings the controls back */
    ui.stage.addEventListener('click', function () {
      if (tapOnly) { tapOnly = false; return; }
      if (st && !st.ended) Film.toggle();
    });
    root.addEventListener('pointerdown', function (e) {
      tapOnly = e.pointerType === 'touch' && root.classList.contains('is-idle') && ui.stage.contains(e.target);
      unlockSound(); poke();
    }, true);
    ['pointermove', 'touchstart', 'wheel'].forEach(function (n) { root.addEventListener(n, poke, { passive: true }); });
    built = true;
  }

  function paintPlay() {
    var on = !!(st && st.playing);
    setBtn(ui.pause, on ? ICON.pause : ICON.play, on ? L.pause : L.resume);
    root.classList.toggle('is-paused', !on);
  }
  function paintSound() { var on = soundOn(); setBtn(ui.mute, on ? ICON.soundOn : ICON.soundOff, on ? L.mute : L.unmute); }
  function paintCaps() { setBtn(ui.caps, captionsOn ? ICON.capsOn : ICON.capsOff, captionsOn ? L.capOff : L.capOn); root.classList.toggle('no-captions', !captionsOn); }
  function paintFull() { var on = isFull(); setBtn(ui.full, on ? ICON.compress : ICON.expand, on ? L.unfull : L.full); }
  function setCaptions(on) {
    captionsOn = !!on;
    if (R.store) R.store.set('film.captions', captionsOn);
    paintCaps();
  }

  var docEl = document.documentElement;
  function canFull() { return !!(docEl.requestFullscreen || docEl.webkitRequestFullscreen); }
  function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function toggleFull() {
    var req, exit, p;
    if (R.App && R.App.toggleFull) { R.App.toggleFull(); return; }
    req = docEl.requestFullscreen || docEl.webkitRequestFullscreen; exit = document.exitFullscreen || document.webkitExitFullscreen;
    try {
      if (isFull()) { if (exit) exit.call(document); }
      else if (req) { p = req.call(docEl); if (p && p.then) p.then(null, function () { /* not allowed here */ }); }
    } catch (e) { /* not allowed here */ }
  }

  /* The heading sits in the top corner of the screen. Where a clip has something of its own
     there (the moon of shot 8), the shot says how far down the picture the heading must start:
     `headClip`, a fraction of the picture's height. The still of the same shot needs no such
     thing: its camera is set to keep that corner clear. */
  function placeHeading() {
    var s = st, slot = s && s.cur, def = slot && slot.def, dy = 0;
    if (def && def.headClip && slot.videoOn && slot.shot === s.index && layout && layout.mode !== 'tall') {
      dy = Math.max(0, Math.round(layout.y + layout.h * def.headClip - ui.heading.offsetTop));
    }
    if (dy !== ui.headDy) { ui.headDy = dy; ui.heading.style.transform = dy ? 'translateY(' + dy + 'px)' : ''; }
  }

  /* the words that belong to the shot: tag, title, counter, the marked segment, the picture's description */
  function announce() {
    var s = st, sh = shotList[s.index] || [], title = typeof sh[1] === 'string' ? sh[1] : '', tag;
    if (s.seen === s.index) return;
    s.seen = s.index;
    tag = tagOf(s.index + 1);
    ui.tag.textContent = tag; ui.tag.hidden = !tag;
    ui.title.textContent = title;
    ui.count.textContent = counter(s.index);
    ui.segs.forEach(function (b, i) { if (i === s.index) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    ui.picture.setAttribute('aria-label', L.alt[defOf(s.index).ref] || title);
    R.emit('film:shot', { index: s.index, shot: s.index + 1, title: title });
  }

  /* everything that changes with the clock: progress, caption, title fade, the stills label */
  function paint(u) {
    var s = st, i, f, a, t;
    for (i = 0; i < COUNT; i++) {
      f = s.ended || i < s.index ? 1 : i === s.index ? u / SHOT : 0;
      f = Math.round(f * 2000) / 2000;
      if (f !== ui.fillV[i]) { ui.fillV[i] = f; ui.fills[i].style.transform = 'scaleX(' + f + ')'; }
    }
    paintCaption(u);
    /* the title: up while the controls are up, and on its own for the first seconds of every
       shot. While the film runs it comes in with its shot and leaves just before the cut. */
    a = Math.max(uiLevel, 1 - smooth((u - TITLE_S) / 0.9));
    if (s.ended) a = 0;
    else if (s.playing && R.frozenTime == null) a *= smooth(u / 0.7) * (1 - smooth((u - 9.45) / 0.55));
    else if (!s.playing) a = 1;
    a = Math.round(a * 100) / 100;
    if (a !== ui.headA) { ui.headA = a; ui.heading.style.opacity = a; }
    a = s.ended ? 0 : Math.max(a, Math.round(uiLevel * 100) / 100);     /* the shade behind the title and the exit button */
    if (a !== ui.shadeA) { ui.shadeA = a; ui.shadeTop.style.opacity = a; }
    a = 0;
    if (noteFrom != null && !s.ended) {
      t = s.pos - noteFrom;
      if (t >= NOTE_S) { noteFrom = null; noteDone = true; }
      else if (t >= 0) a = smooth(t / 0.5) * (1 - smooth((t - (NOTE_S - 0.8)) / 0.8));
    }
    a = Math.round(a * 100) / 100;
    if (a !== ui.noteA) { ui.noteA = a; ui.note.style.opacity = a; }
  }

  /* ================================================================== layout
     box   the largest centred 16:9 picture                    (desktop and tablets)
     fill  the picture covers the whole screen                 (phone landscape, and screens a little wider than 16:9)
     tall  the picture is a wide window, words and controls under it   (phone portrait) */
  function layoutNow() {
    var vw, vh, ar, mode, x = 0, y = 0, w, h, ps, win, bar, cap;
    if (!Film.isOpen || !root) return;
    vw = root.clientWidth || window.innerWidth; vh = root.clientHeight || window.innerHeight; ar = vw / vh;
    w = vw; h = vh;
    if (vh > vw * 1.15) mode = 'tall';
    else if (ar >= 16 / 9 && (vh <= 560 || ar <= 2)) mode = 'fill';
    else { mode = 'box'; w = Math.min(vw, vh * 16 / 9); h = w * 9 / 16; x = (vw - w) / 2; y = (vh - h) / 2; }
    root.setAttribute('data-layout', mode);
    ps = ui.picture.style;
    ps.left = x + 'px'; ps.top = y + 'px'; ps.width = w + 'px'; ps.height = h + 'px';
    layout = { mode: mode, vw: vw, vh: vh, x: x, y: y, w: w, h: h, fit: mode === 'tall' ? 'band' : 'cover', wide: mode === 'tall' ? 1 : Math.min(1, (16 / 9) / (w / h)) };
    slots.forEach(function (s) {
      try { s.still.fit = layout.fit; s.still.band = BAND; } catch (e) { /* stand-in renderer */ }
      sizeSlot(s);
    });
    bar = ui.bottom.offsetHeight || 0;
    root.style.setProperty('--film-ui', bar + 'px');
    /* the words sit inside the picture, clear of the controls (which may lie in a black bar
       under it); when the controls step back the words come down into the room they leave */
    cap = Math.round(Math.max(bar + 12, vh - (y + h) + h * 0.075));
    root.style.setProperty('--film-cap-bottom', cap + 'px');
    root.style.setProperty('--film-cap-drop', Math.max(0, cap - Math.round(Math.max(14, vh - (y + h) + h * 0.05))) + 'px');
    placeHeading();
    win = slots[0].win;
    if (mode === 'tall' && win) {
      root.style.setProperty('--film-band-top', win.y + 'px');
      root.style.setProperty('--film-band-bottom', (win.y + win.h) + 'px');
    } else {
      root.style.removeProperty('--film-band-top');
      root.style.removeProperty('--film-band-bottom');
    }
  }
  function onResize() { window.clearTimeout(resizeTimer); resizeTimer = window.setTimeout(layoutNow, 60); }

  /* ================================================================== the clock */
  /* start loading a shot into the slot that is not on screen */
  function want(index, urgent) {
    var s = st, free;
    if (s.nxt && s.nxt.shot === index) return;
    endMix();
    free = s.cur === slots[0] ? slots[1] : slots[0];
    s.nxt = free;
    loadSlot(free, index, urgent);
  }
  function endMix() {
    var s = st, o;
    if (!s || !s.mix) return;
    o = s.mix.slot; s.mix = null;
    if (s.cur) s.cur.el.style.opacity = '1';
    release(o);
  }
  /* the loaded slot becomes the picture; the one before it dissolves out under it */
  function promote(dur, t0, u0, force) {
    var s = st, old = s.cur, slot = s.nxt;
    endMix();
    s.cur = slot; s.nxt = null; s.jumpMix = 0;
    slot.live = true;
    slot.el.style.zIndex = '2';
    slot.el.classList.add('is-on');
    if (old && old !== slot && old.pic && dur > 0 && (force || (s.playing && R.frozenTime == null))) {
      old.el.style.zIndex = '1';
      s.mix = { slot: old, t0: t0 == null ? s.pos : t0, dur: dur, u0: u0 == null ? old.u : u0 };
      slot.el.style.opacity = '0';
    } else {
      slot.el.style.opacity = '1';
      if (old && old !== slot) release(old);
    }
    startVideo(slot);
    placeHeading();
    startVoice(s.index);
    s.gDone = -1;
    if (!slot.video) {
      /* the one line the console gets, and the small label the viewer gets once */
      if (!said) { said = true; if (window.console && console.info) console.info('[film] no footage in Zaid/media yet for this shot: playing the animated still'); }
      if (!noteDone && noteFrom == null && L.note) { noteFrom = s.playing && R.frozenTime == null ? s.pos : s.index * SHOT - 0.6; ui.note.textContent = L.note; }
    }
    announce();
  }

  function finish() {
    var s = st;
    if (s.ended) return;
    s.ended = true; s.pos = COUNT * SHOT;
    endMix(); stopVoice();
    window.clearTimeout(idleTimer); setIdle(false);
    root.classList.add('is-ended');
    if (root.contains(document.activeElement) || document.activeElement === document.body) focusOn(ui.replay);
  }

  function tick(time, dt, hand) {
    var s = st, frozen = R.frozenTime != null, showing, run, edge, u, age, e, now, real;
    if (!Film.isOpen || !s) return;
    /* The ticker never hands out more than a tenth of a second at a time. The film runs beside
       a voice and footage that keep real time, so after a slow frame it takes the time that
       really passed. (A second or more was not a slow frame but an absence, and the voice and
       the clip were stopped for it.) */
    if (!hand) {
      now = window.performance && performance.now ? performance.now() : Date.now();
      real = (now - lastStamp) / 1000; lastStamp = now;
      if (dt >= 0.099 && real > dt && real < 1) dt = real;
    }
    e = root.classList.contains('is-idle') ? 0 : 1;                     /* real time, also while the film clock is driven by hand */
    if (!hand) uiLevel = frozen || !(dt > 0) ? e : uiLevel + (e - uiLevel) * Math.min(1, dt * 4.5);
    if (byHand && !hand) { paint(s.ended ? SHOT : clamp(s.pos - s.index * SHOT, 0, SHOT)); return; }

    if (s.from) {                                                        /* development: one frame of a dissolve */
      if (!(s.from.ready && s.nxt && s.nxt.ready)) return;
      s.cur = s.from; s.from = null;
      s.cur.live = true; s.cur.el.classList.add('is-on'); s.cur.el.style.opacity = '1';
      promote(MIX, s.index * SHOT, SHOT, true);
    }
    /* a picture that was waited for comes up as soon as it can be shown */
    if (!(s.cur && s.cur.shot === s.index) && s.nxt && s.nxt.shot === s.index && s.nxt.ready) promote(s.jumpMix);

    showing = !!(s.cur && s.cur.shot === s.index);
    if (showing && s.endOnShow) { s.endOnShow = false; finish(); }
    run = s.playing && !s.ended && showing && !frozen && !document.hidden;

    /* only play time counts: the clock stands still while paused, loading or hidden */
    if (run) {
      edge = (s.index + 1) * SHOT;
      s.pos += dt;
      if (s.pos >= edge) {
        if (s.index >= COUNT - 1) finish();
        else if (s.nxt && s.nxt.shot === s.index + 1 && s.nxt.ready) { s.index++; promote(MIX, edge, SHOT); }
        else { s.pos = edge - 0.0005; want(s.index + 1, true); }         /* hold the last frame until the next picture is in */
      }
      showing = !!(s.cur && s.cur.shot === s.index);
    }
    u = s.ended ? SHOT : clamp(s.pos - s.index * SHOT, 0, SHOT);

    if (s.mix) {
      age = s.pos - s.mix.t0; e = s.mix.dur > 0 ? age / s.mix.dur : 1;
      if (e >= 1 || e < 0 || s.ended) endMix();
      else {
        s.cur.el.style.opacity = smooth(e).toFixed(4);
        drawSlot(s.mix.slot, s.mix.u0 + age);
        syncVideo(s.mix.slot, s.mix.u0 + age, run);
      }
    }
    /* when the dissolve is over its slot is free again: fetch the shot after this one */
    if (showing && !s.mix && !s.nxt && !s.ended && s.index < COUNT - 1) want(s.index + 1, false);

    if (showing) {
      drawSlot(s.cur, u);
      syncVideo(s.cur, u, run);
      if (run) gesture(u);
    }
    syncVoice(u, run);
    syncMix(run, dt);
    paint(u);
  }

  function jump(index, u0) {
    var s = st;
    if (!s) return;
    index = clamp(index | 0, 0, COUNT - 1); u0 = clamp(+u0 || 0, 0, SHOT - 0.001);
    endMix();
    stopVoice();
    s.ended = false; s.endOnShow = false;
    root.classList.remove('is-ended');
    s.index = index; s.pos = index * SHOT + u0; s.gDone = -1;
    if (s.cur && s.cur.shot === index) {                                 /* the same picture: only the clock moves */
      s.cur.sig = ''; s.cur.ran = false;
      startVoice(index);
    } else {
      s.jumpMix = MIX_JUMP;
      want(index, true);
    }
    announce();
    poke();
  }
  function replay() {
    if (!st) return;
    st.playing = true;
    jump(0, 0);
    paintPlay();
    focusOn(ui.pause);
  }
  function setPlaying(on) {
    var s = st;
    if (!s || s.ended) return;
    s.playing = !!on;
    if (voice && s.voiceUrl && s.voice === 'on') { if (on) playVoice(); else { try { voice.pause(); } catch (e) { /* not playing */ } } }
    duck(s.playing && s.voice === 'on');
    paintPlay();
    poke();
  }

  /* ================================================================== controls */
  function setIdle(on) { if (root) root.classList.toggle('is-idle', !!on); }
  function poke() {
    if (!Film.isOpen) return;
    setIdle(false);
    window.clearTimeout(idleTimer);
    /* never while paused, on the end card, or on a frozen review frame: there the controls are the point */
    idleTimer = window.setTimeout(function () { if (Film.isOpen && st && st.playing && !st.ended && !document.hidden && R.frozenTime == null) setIdle(true); }, IDLE_MS);
  }
  function focusOn(el) { if (!el) return; try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (x) { /* gone */ } } }
  function focusables() {
    var zones = st && st.ended ? [ui.end] : [ui.top, ui.bottom], out = [];
    zones.forEach(function (z) {
      Array.prototype.forEach.call(z.querySelectorAll('button'), function (b) { if (!b.hidden && !b.disabled && b.getClientRects().length) out.push(b); });
    });
    return out;
  }
  function onKey(e) {
    var k, code, t, onControl, used = true, f, i;
    if (!Film.isOpen || e.altKey || e.ctrlKey || e.metaKey) return;
    k = e.key; code = e.code || ''; t = e.target;
    onControl = !!(t && t.closest && t.closest('button, a[href], input, select, textarea'));
    if (k === 'Tab') {                                                   /* the focus stays inside the film */
      f = focusables(); i = f.indexOf(document.activeElement);
      if (!f.length) e.preventDefault();
      else if (e.shiftKey ? i <= 0 : i < 0 || i === f.length - 1) { e.preventDefault(); focusOn(f[e.shiftKey ? f.length - 1 : 0]); }
      used = false;
    }
    else if (k === 'Escape' || k === 'Esc') Film.close();
    else if (k === ' ' || k === 'Spacebar' || code === 'Space') { if (onControl) used = false; else Film.toggle(); }   /* on a button, Space presses that button */
    else if (k === 'ArrowLeft') Film.next();
    else if (k === 'ArrowRight') Film.prev();
    else if (code === 'KeyM' || k === 'm' || k === 'M') setSound(!soundOn());
    else if (code === 'KeyF' || k === 'f' || k === 'F') toggleFull();
    else used = false;
    unlockSound(); poke();
    if (used) { e.preventDefault(); e.stopPropagation(); }
  }
  function onVisibility() {
    if (!Film.isOpen || !st) return;
    if (document.hidden) {
      if (voice && st.voiceUrl) { try { voice.pause(); } catch (e) { /* not playing */ } }
      stopMix();
      slots.forEach(function (s) { if (s.video && s.videoOn) { try { s.video.pause(); } catch (e) { /* not playing */ } } });
    } else if (st.playing && !st.ended) poke();                          /* the next frame picks the clip and the voice up again */
  }
  function onMuted() { if (voice) voice.muted = !soundOn(); if (music) music.muted = !soundOn(); if (built) paintSound(); }
  /* everything else on the page is out of reach while the film is up */
  function setInert(on) {
    if (on) {
      inerted = [];
      Array.prototype.forEach.call(document.body.children, function (n) {
        if (n === root || n.tagName === 'SCRIPT' || n.hasAttribute('inert')) return;
        n.setAttribute('inert', ''); inerted.push(n);
      });
    } else { inerted.forEach(function (n) { n.removeAttribute('inert'); }); inerted = []; }
  }

  /* ================================================================== public */
  Film.open = function (o) {
    var shot, at, i;
    o = o || {};
    if (!document.body) return false;
    if (!built) build();
    shot = clamp(parseInt(o.shot, 10) || 1, 1, COUNT); at = +o.at || 0;
    if (Film.isOpen) { jump(shot - 1, at); return true; }

    window.clearTimeout(closeTimer);
    opt = {
      base: o.base == null ? '' : String(o.base), media: o.media || null, idle: !!o.idle, light: o.light !== false,
      clips: o.clips !== false && !(R.params && R.params.get('clips') === '0')
    };
    opener = o.opener || (document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
    shotList = R.shots ? R.shots() : [];
    cues = [];
    for (i = 0; i < COUNT; i++) cues.push(cueList(i));

    Film.isOpen = true;
    root.hidden = false;
    root.classList.remove('is-ended', 'is-idle');
    root.classList.toggle('is-snap', R.frozenTime != null);
    setInert(true);
    slots.forEach(function (s) { release(s); });
    st = freshState(shot - 1, clamp(at, 0, SHOT - 0.001));
    st.playing = !o.paused;
    st.endOnShow = shot === COUNT && at >= 10;
    if (st.endOnShow) st.pos = COUNT * SHOT - 0.0005;
    byHand = false; tapOnly = false;
    ui.capKey = ''; ui.capA = -1; ui.capLive = ''; ui.headA = -1; ui.shadeA = -1; ui.noteA = -1; ui.cap.textContent = '';
    ui.headDy = 0; ui.heading.style.transform = '';
    uiLevel = o.idle ? 0 : 1;
    for (i = 0; i < COUNT; i++) {
      ui.fillV[i] = -1;
      ui.segs[i].setAttribute('aria-label', first(shotList[i] && shotList[i][1]) + (shotList[i] && shotList[i][1] ? L.sep : '') + counter(i));
    }
    paintPlay(); paintSound(); paintCaps(); paintFull();
    layoutNow();

    if (o.from && o.from >= 1 && o.from <= COUNT && o.from !== shot) {  /* development: the dissolve out of another shot */
      st.from = slots[0]; loadSlot(slots[0], (o.from | 0) - 1, true);
      st.nxt = slots[1]; loadSlot(slots[1], st.index, true);
    } else want(st.index, true);

    if (R.Audio) { R.Audio.setScene('film', { fade: 1.4 }); duck(false); }
    if (st.playing) startVoice(st.index);                               /* asked for inside the opening click */

    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', paintFull);
    document.addEventListener('webkitfullscreenchange', paintFull);
    lastStamp = window.performance && performance.now ? performance.now() : Date.now();
    removeTick = R.ticker.add(tick);

    void root.offsetWidth;                                              /* so the fade-in runs from zero */
    root.classList.add('is-open');
    /* somebody pressed a button to get here: the focus goes to pause. Opened by the address
       alone it rests on the dialog itself, and the first Tab goes to the first control. */
    focusOn(opener ? ui.pause : root);
    R.emit('film:open', { shot: shot });
    announce();
    paint(clamp(at, 0, SHOT));
    if (opt.idle) setIdle(true); else poke();
    return true;
  };

  Film.close = function () {
    var back = opener;
    if (!Film.isOpen) return;
    Film.isOpen = false;
    window.clearTimeout(idleTimer); window.clearTimeout(resizeTimer);
    if (removeTick) { removeTick(); removeTick = null; }
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    document.removeEventListener('visibilitychange', onVisibility);
    document.removeEventListener('fullscreenchange', paintFull);
    document.removeEventListener('webkitfullscreenchange', paintFull);
    stopVoice();
    slots.forEach(function (s) { release(s); });
    st = null; opener = null; mapCache = {};
    if (!noteDone) noteFrom = null;
    setInert(false);
    root.classList.remove('is-open');
    closeTimer = window.setTimeout(function () { if (!Film.isOpen) root.hidden = true; }, 480);
    if (back && back.focus && document.contains(back)) focusOn(back);
    R.emit('film:close', {});
  };

  Film.toggle = function () { if (!st) return; if (st.ended) replay(); else setPlaying(!st.playing); };
  Film.play = function () { setPlaying(true); };
  Film.pause = function () { setPlaying(false); };
  Film.next = function () {
    if (!st || st.ended) return;
    if (st.index >= COUNT - 1) { if (st.cur && st.cur.shot === st.index) finish(); }
    else jump(st.index + 1, 0);
  };
  Film.prev = function () { if (st) jump(st.ended ? COUNT - 1 : Math.max(0, st.index - 1), 0); };
  Film.seek = function (shot, seconds) { if (st) jump((parseInt(shot, 10) || 1) - 1, seconds); };
  Film.state = function () {
    var s = st;
    if (!s) return { open: false };
    return {
      open: Film.isOpen, shot: s.index + 1, seconds: Math.round((s.ended ? SHOT : s.pos - s.index * SHOT) * 1000) / 1000,
      playing: s.playing, ended: s.ended, layout: layout ? layout.mode : '',
      picture: s.cur && s.cur.shot === s.index ? (s.cur.videoOn ? 'video' : s.cur.pic ? 'still' : 'none') : 'loading',
      mixing: !!s.mix, voice: s.voice, idle: root.classList.contains('is-idle'), missingCopy: Film.missingCopy.slice(),
      /* for whoever checks the timing: where the clip and the take stand right now */
      clipTime: s.cur && s.cur.videoOn && s.cur.video ? Math.round(s.cur.video.currentTime * 1000) / 1000 : null,
      mixTime: music && s.voice === 'mix' ? Math.round(music.currentTime * 1000) / 1000 : null, mixOn: !!(music && !music.paused && !music.muted),
      voiceTime: voice && s.voiceUrl ? Math.round(voice.currentTime * 1000) / 1000 : null
    };
  };
  /* development only (the harness): move the clock by hand, dt seconds of play time at a call.
     From the first call on the site ticker no longer moves this film. */
  Film._drive = function (dt) { byHand = true; tick(0, +dt || 0, true); };

  R.on('audio:muted', onMuted);

  /* index.html?film=<shot>[&ft=<seconds inside the shot>]: see the header */
  function fromAddress() {
    var p = R.params, o;
    if (!p || !p.has('film') || Film.isOpen) return;
    o = { shot: parseInt(p.get('film'), 10) || 1, base: '' };
    if (p.has('ft')) { o.at = parseFloat(p.get('ft')) || 0; o.paused = p.get('fplay') !== '1'; }
    if (p.get('fui') === '0') o.idle = true;
    Film.open(o);
  }
  if (document.readyState === 'complete') window.setTimeout(fromAddress, 0);
  else window.addEventListener('load', function () { window.setTimeout(fromAddress, 0); });
})();
