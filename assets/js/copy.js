/* Roots of the Future · visitor-facing copy, Emirati Arabic.
   Every word a visitor can read, or hear from a screen reader, lives in this one file so a
   native Emirati speaker can proofread it in a single pass. Narration lines are NOT copied
   here: they stay in Zaid/shots.js and are referenced by shot number (shot: 2 means the
   second entry). Nothing here names the reserve, a patron, a species list or a date. */
(function () {
  'use strict';
  var R = (window.Roots = window.Roots || {});

  /* Numerals: 'latn' shows 0-9 (usual in UAE official Arabic), 'arab' shows ٠-٩. One switch
     for the whole site, including the numbers written inside the lines below. */
  R.digits = 'latn';

  R.copy = {
    title: 'جذور المستقبل',
    kicker: 'العين · تصوّر حفل الافتتاح',
    pitch: 'بذرة غاف وحدة… تحيي الغافة، والمسرح، والسما.',

    /* order here is the order of the experience; ids are internal */
    chapters: [
      { id: 'opening', label: 'البداية', palette: 'night' },
      { id: 'story', label: 'الحكاية', palette: 'sand' },
      { id: 'stage', label: 'المسرح', palette: 'bronze' },
      { id: 'launch', label: 'التدشين', palette: 'ember' },
      { id: 'sky', label: 'السما', palette: 'indigo' },
      { id: 'tech', label: 'التقنيات', palette: 'forest' },
      { id: 'evening', label: 'الليلة كلها', palette: 'night' },
      { id: 'finale', label: 'الختام', palette: 'gold' }
    ],

    ui: {
      next: 'كمّل',
      prev: 'ارجع',
      menu: 'الفصول',
      close: 'سكّر',
      mute: 'بنّد الصوت',
      unmute: 'شغّل الصوت',
      fullscreen: 'كبّر الشاشة',
      exitFullscreen: 'صغّر الشاشة',
      loading: 'لحظة… نجهّز لك المشهد',
      watch: 'شوف العرض',
      how: 'كيف تشتغل؟',
      replay: 'عيدها',
      play: 'شغّل',
      pause: 'وقّف شوي',
      resume: 'كمّل',
      of: 'من',                       /* 3 من 8 */
      illustrative: 'الصور للتوضيح بس، مب تصميم نهائي',
      sep: '، ',                      /* joins two short phrases in a spoken label */
      noscript: 'شغّل الجافاسكربت في المتصفح عشان تشوف العرض.'
    },

    opening: {
      touch: 'المس البذرة',
      touchHint: 'والصوت بيشتغل ويّاها',
      seedLabel: 'بذرة الغاف. اضغط عليها عشان تبدا الحكاية',
      line: 'بذرة غاف وحدة… تحيي الغافة، والمسرح، والسما.',
      stats: [
        { n: '500', l: 'ضيف' },
        { n: '45', l: 'دقيقة' },
        { n: '60', l: 'ثانية تدشين' }
      ],
      watch: 'شوف العرض',
      watchSub: 'دقيقة وخمسين ثانية',
      explore: 'استكشف على راحتك'
    },

    story: {
      headline: 'من هني بدت الحكاية',
      sub: 'ظلّ، وماي، وبذرة، ودار.',
      threadsLabel: 'خيوط الحكاية',
      /* img is the file number in Zaid/refs, shot is the 1-based entry in Zaid/shots.js:
         the title and the spoken line of each thread come from that shot */
      threads: [
        { key: 'shade', label: 'الظلّ', img: 5, shot: 2 },
        { key: 'water', label: 'الماي', img: 6, shot: 4 },
        { key: 'seed', label: 'البذرة', img: 4, shot: 5 },
        { key: 'home', label: 'الدار', img: 7, shot: 8 }
      ]
    },

    stage: {
      headline: 'هذا مسرحنا',
      sub: 'اضغط على النقاط، وشوف شو وراها',
      viewsLabel: 'الزوايا',
      /* img: a concept picture in Zaid/refs. model: a camera of the live light model. plan: the drawing */
      views: [
        { key: 'front', img: 0, label: 'من ورا الحضور' },
        { key: 'vip', img: 1, label: 'من عند طاولة التدشين' },
        { key: 'above', img: 3, label: 'من فوق' },
        { key: 'side', model: 'oblique', label: 'من الجنب' },
        { key: 'sky', img: 2, label: 'المسرح والسما' },
        { key: 'seed', img: 4, label: 'البذرة' },
        { key: 'leaves', img: 5, label: 'ورق الغافة' },
        { key: 'plan', plan: true, label: 'المخطط' }
      ],
      modelNote: 'مجسّم ضوئي للتوضيح',
      plan: {
        label: 'المخطط',
        title: 'المخطط من فوق',
        note: 'القياسات تقريبية لين يعتمدها المهندس والمسّاح',
        stage: 'المسرح · 32 إلى 38 م',
        crown: 'تاج الغافة · 14 إلى 18 م',
        aisle: 'الممر · 4 إلى 5 م',
        wings: 'الشاشتين',
        table: 'طاولة التدشين',
        seats: '500 ضيف'
      },
      hotspots: [
        {
          key: 'tree',
          title: 'الغافة',
          body: 'غافة برونزية طولها من 8 إلى 10 أمتار، وتاجها يفرش من 14 إلى 18 متر. ورقها معدن مخرّم، وكل غصن ينوّر بروحه.',
          more: 'القياسات تصوّر أولي. الهيكل والتثبيت وحدود الهوا يعتمدهم مهندس مختص قبل التصنيع.'
        },
        {
          key: 'wings',
          title: 'الشاشتين',
          body: 'شاشتين بانوراميتين على شكل كثبان الرمل، ياخذون الحضور من العين القديمة لين ليل الصحرا.',
          more: 'وحدات شاشات عادية ورا إطار ديكور مموّج، وهذا يوفّر في التكلفة. وننقل عليهم الإيد الكريمة والبذرة عشان آخر صف يشوف.'
        },
        {
          key: 'roots',
          title: 'جذور النور',
          body: 'خطوط نور في الأرض على شكل جذور، تمشي من طاولة التدشين لين الغافة، ومن بين الحضور.',
          more: 'مستوية ويّا الأرض، ولا سلك ظاهر في درب الضيوف. وإضاءة الممرات مستقلة عنها.'
        },
        {
          key: 'table',
          title: 'طاولة التدشين',
          body: 'طاولة زجاج سودا تفاعلية على قاعدة بلون الحجر. تنحطّ عليها البذرة… وتبدا الحكاية.',
          more: 'حسّاس مستقل يتأكد إن البذرة في مكانها، والإشارة تطلع مرة وحدة بس. ولو صار أي شي، مدير العرض يشغّلها بإيده.'
        },
        {
          key: 'troupe',
          title: 'الفرقة والكلمة',
          body: 'مساحة للفرقة الشعبية والكلمات، ودرب سهل يوصل له الكل.',
          more: 'نوع الفن الشعبي يتحدد ويّا الفرقة نفسها قبل ما نثبّت النص.'
        }
      ]
    },

    launch: {
      headline: 'جرّب التدشين بنفسك',
      hint: 'اسحب البذرة للدائرة… أو اضغط عليها',
      seedLabel: 'بذرة الغاف. اسحبها للدائرة، أو اضغط زر الإدخال',
      target: 'هني',
      scrubLabel: 'ستين ثانية… ثانية بثانية',
      secondsUnit: 'ث',
      secondWord: 'الثانية',          /* spoken by a screen reader: الثانية 35 */
      viewLabel: 'طريقة العرض',
      viewFilm: 'فيديو',
      viewModel: 'مجسّم ضوئي',
      speedLabel: 'سرعة العرض',
      speedFast: 'على السريع',
      speedReal: 'بوقتها الحقيقي',
      /* from and to are seconds inside the 60-second signature cue */
      beats: [
        { from: 0, to: 5, title: 'يهدا المكان', line: 'النور يخفّ، وما نسمع إلا الهوا.' },
        { from: 5, to: 10, title: 'البذرة على الزجاج', line: 'إيدٍ كريمة تحطّ البذرة في الدائرة.' },
        { from: 10, to: 15, title: 'الجذور تتحرك', line: 'جذور رفيعة من نور تمشي تحت البذرة.' },
        { from: 15, to: 22, title: 'النور من بيننا', line: 'النبضة تكمّل في الأرض، ومن بين الحضور.' },
        { from: 22, to: 28, title: 'عند الغافة', line: 'النور يتلاقى عند جذع الغافة.' },
        { from: 28, to: 35, title: 'الغافة تنوّر', line: 'النور يصعد من الجذع للأغصان، لين مئات الورق.' },
        { from: 35, to: 45, title: 'الحياة ترجع', line: 'الماي والخضرة والحياة الفطرية يملون الشاشتين.' },
        { from: 45, to: 60, title: 'الاسم', line: 'هني يطلع اسم المحمية وشعارها بعد اعتمادهم.' }
      ],
      replay: 'عيدها',
      toSky: 'كمّل للسما',
      simNote: 'محاكاة للفكرة بس، وما لها ربط بأجهزة الحفل'
    },

    sky: {
      headline: 'ارفعوا عيونكم',
      skyShot: 9,
      explore: 'جرّب لوحات السما',
      backToPhoto: 'ارجع للصورة',
      formationsLabel: 'لوحات السما',
      formations: [
        { key: 'seed', label: 'البذرة' },
        { key: 'roots', label: 'الجذور' },
        { key: 'ghaf', label: 'الغافة' },
        { key: 'falcon', label: 'الصقر' },
        { key: 'oryx', label: 'المها' },
        { key: 'birds', label: 'الطيور' },
        { key: 'tree', label: 'ظلّ الغافة' }
      ],
      countsLabel: 'عدد الدرونات',
      counts: [
        { n: 300, label: '300' },
        { n: 500, label: '500' },
        { n: 800, label: '800' }
      ],
      countNote: 'اللوحات والعدد للمقارنة قبل التسعير، ولا شي منهم معتمد',
      dronesWord: 'درون',
      play: 'شغّل حكاية السما',
      fallback: 'ولو ما انعطى إذن الطيران، تكمّل الحكاية على الشاشتين والغافة.'
    },

    tech: {
      headline: 'شو ورا الحكاية؟',
      sub: 'ثمان تقنيات… وحكاية وحدة',
      cardsLabel: 'تقنيات العرض',
      cards: [
        {
          key: 'seed',
          title: 'البذرة',
          line: 'مجسّم بذرة غاف بحجم الكف، بلون البرونز والذهب.',
          more: 'قاعدتها ما تخدش الزجاج، وفيه نسخ احتياط. وحسّاس مستقل يتأكد إنها في مكانها قبل ما تطلع الإشارة.'
        },
        {
          key: 'tree',
          title: 'الغافة',
          line: 'كل غصن ينوّر بروحه، والنور يصعد من الجذع لين الورق.',
          more: 'إضاءة مخفية في الأغصان تتبرمج غصن غصن. والهيكل والتثبيت يعتمدهم مهندس مختص.'
        },
        {
          key: 'roots',
          title: 'جذور النور',
          line: 'خطوط نور في الأرض، تمشي من البذرة لين الغافة.',
          more: 'كهرماني هادي وقت الاستقبال، وذهبي في الختام. مستوية ويّا الأرض وبدون أسلاك ظاهرة.'
        },
        {
          key: 'wings',
          title: 'الشاشتين',
          line: 'جناحين من نور على شكل كثبان الرمل.',
          more: 'وحدات شاشات عادية ورا إطار ديكور مموّج. وننقل عليهم البذرة والإيد الكريمة مباشر، عشان آخر صف يشوف.'
        },
        {
          key: 'wildlife',
          title: 'الحياة الفطرية',
          line: 'المها يرجع على الشاشتين… ولا حيوان حقيقي في العرض.',
          more: 'الأنواع اللي تنعرض تعتمدها جهة المحمية. والشاش الشفاف نجرّبه في الهوا الطلق قبل ما نعتمده.'
        },
        {
          key: 'sound',
          title: 'الصوت',
          line: 'هوا الصحرا وصوت الطير يدورون حوالين الحضور.',
          more: 'الصوت يتحرك ويّا المشهد، والتعليق يتم واضح. ومستوى الصوت يراعي الحياة الفطرية في المكان.'
        },
        {
          key: 'drones',
          title: 'حكاية السما',
          line: 'إذا انعطى إذن الطيران، الدرونات تكمّل الحكاية فوق: بذرة، جذور، غافة، صقر، ومها.',
          more: 'فريق مرخّص يشغّلها بروحه، وما تطير إلا بتصريح. ونقارن 300 و500 و800 درون قبل التسعير.'
        },
        {
          key: 'finale',
          title: 'الختام الذهبي',
          line: 'شلال ذهبي فوق الغافة، يشبه أغصانها.',
          more: 'ألعاب نارية ذهبية هادية إذا وافقوا المختصين. وإذا لا، نفس المشهد يكمّل على الشاشتين والغافة.'
        }
      ]
    },

    evening: {
      headline: 'الليلة كلها',
      sub: '45 دقيقة… تشوفها في 45 ثانية',
      play: 'شغّل الليلة',
      minuteWord: 'الدقيقة',
      rangeTo: 'إلى',
      rulerLabel: 'برنامج الحفل بالدقايق',
      before: { title: 'الاستقبال', line: 'الضيوف يوصلون، والغافة منوّرة بكهرماني هادي.' },
      /* from and to are minutes of the 45-minute ceremony */
      cues: [
        { key: 'anthem', from: 0, to: 2, title: 'السلام الوطني', line: 'وقفة احترام، وإضاءة هادية.' },
        { key: 'quran', from: 2, to: 4, title: 'القرآن الكريم', line: 'آيات من الذكر الحكيم، والمسرح ساكن.' },
        { key: 'welcome', from: 4, to: 6, title: 'الترحيب', line: 'عريف الحفل يرحّب بالضيوف.' },
        { key: 'speeches', from: 6, to: 12, title: 'الكلمات الرسمية', line: 'المسرح هادي، والنور ثابت.' },
        { key: 'film', from: 12, to: 16, title: 'فيلم المحمية', line: 'المكان، وشغل الحماية اللي فيه.' },
        { key: 'heritage', from: 16, to: 21, title: 'أهل العين', line: 'العين القديمة، والفلج والواحة، والفرقة الشعبية حيّة على المسرح.' },
        { key: 'night', from: 21, to: 26, title: 'ليل الصحرا', line: 'هوا، وطير، وحياة فطرية حوالينّا.' },
        { key: 'handover', from: 26, to: 29, title: 'تسليم البذرة', line: 'البذرة توصل لطاولة التدشين، حسب المراسم.' },
        { key: 'launch', from: 29, to: 32, title: 'التدشين', line: 'البذرة تنحطّ في مكانها… والغافة تنوّر.' },
        { key: 'drones', from: 32, to: 39, title: 'حكاية السما', line: 'الدرونات ترسم الحكاية فوق الغافة، إذا انعطى إذن الطيران.' },
        { key: 'return', from: 39, to: 43, title: 'رجعة الفرقة', line: 'الفرقة ترجع، والسما تتجهّز للختام.' },
        { key: 'finale', from: 43, to: 45, title: 'الختام الذهبي', line: 'ذهب فوق الغافة، وكلمة الختام.' }
      ]
    },

    finale: {
      pledgeShot: 10,
      shot: 11,
      replay: 'عيد الحكاية',
      watch: 'شوف العرض'
    },

    film: {
      label: 'العرض',
      stillsNote: 'معاينة بالصور لين توصل اللقطات',
      /* group tag by shot number: 1-4, 5-7, 8-9, 10-11 */
      groups: [
        { upTo: 4, tag: 'من سوالف أهلنا' },
        { upTo: 7, tag: 'لحظة التدشين' },
        { upTo: 9, tag: 'الحياة في محميّتنا' },
        { upTo: 11, tag: 'ختام ليلتنا' }
      ],
      of: 'من',
      pause: 'وقّف شوي',
      resume: 'كمّل',
      mute: 'بنّد الصوت',
      unmute: 'شغّل الصوت',
      next: 'اللقطة اللي عقبها',
      prev: 'اللقطة اللي قبلها',
      exit: 'اطلع من العرض',
      captionsOn: 'شغّل الكتابة',
      captionsOff: 'بنّد الكتابة'
    },

    /* descriptions for people who cannot see the pictures; index is the file number in Zaid/refs */
    alt: [
      'تصوّر للمسرح من ورا الحضور: غافة برونزية منوّرة بين شاشتين، وخطوط نور في الممر',
      'تصوّر للحظة التدشين: إيد تحطّ بذرة ذهبية على طاولة زجاج، وجذور من نور تمشي لين الغافة',
      'تصوّر لعرض الدرون: مها من نقاط ضو يقفز فوق الغافة',
      'تصوّر للختام: ألعاب نارية ذهبية فوق الغافة، والفرقة على المسرح',
      'بذرة غاف ذهبية على زجاج أسود، وحوالينها حلقات نور',
      'ورق الغافة المعدني المخرّم، منوّر بالذهبي',
      'فلج يمشي بين النخل وجدران الطين وقت المغرب',
      'مها عربي واقف تحت شجرة في ليل الصحرا، والقمر فوقه'
    ],
    /* the four pictures of the formal opening, by file name in Zaid/evening */
    altEvening: {
      anthem: 'تصوّر للسلام الوطني: علم الإمارات على الشاشتين، والحضور واقفين',
      quran: 'تصوّر لتلاوة القرآن الكريم: القارئ على المنصة، ومصحف مفتوح على الشاشتين',
      welcome: 'تصوّر للترحيب: عريف الحفل قدّام الغافة، وباب مفتوح على الواحة في الشاشتين',
      speeches: 'تصوّر للكلمات الرسمية: الحضور قاعدين، والشاشتين بلون هادي وأغصان ذهبية'
    },
    a11y: {
      maquette: 'مجسّم ضوئي للمسرح: الغافة في النص، شاشتين يمين ويسار، والحضور قدّامها',
      chapterNav: 'فصول الحكاية',
      progress: 'وين وصلنا في الحكاية'
    }
  };

  /* apply the numeral choice to every line above */
  if (R.digits === 'arab' && R.arDigits) {
    (function walk(o) {
      Object.keys(o).forEach(function (k) {
        if (typeof o[k] === 'string') o[k] = R.arDigits(o[k]);
        else if (o[k] && typeof o[k] === 'object') walk(o[k]);
      });
    })(R.copy);
  }
})();
