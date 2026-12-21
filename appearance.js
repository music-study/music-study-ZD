/* ================= 界面风格切换 ================= */
(function () {
  function $(id) { return document.getElementById(id); }
  var THEMES = [
    { id: 'modern', name: '现代', dot: '#6b8bff' },
    { id: 'cyber', name: '赛博朋克', dot: '#00e5ff' },
    { id: 'retro', name: '复古', dot: '#c4592b' },
    { id: 'forest', name: '森野', dot: '#2f9e5f' },
    { id: 'fresh', name: '小清新', dot: '#3aa79c' },
    { id: 'mono', name: '极简黑白', dot: '#ffffff' }
  ];
  var KEY = 'gt_theme_v1', KEY2 = 'gt_theme_auto_v1';
  var cur = 'modern', timer = 0;

  var box = $('themeSelect');
  THEMES.forEach(function (t) {
    var o = document.createElement('option');
    o.value = t.id; o.textContent = t.name;
    box.appendChild(o);
  });
  box.addEventListener('change', function () {
    apply(this.value); if (timer) startAuto();   /* 手动切换后重新计时 */
  });
  function step(dir) {
    var i = 0;
    for (var k = 0; k < THEMES.length; k++) if (THEMES[k].id === cur) i = k;
    apply(THEMES[(i + dir + THEMES.length) % THEMES.length].id);
    if (timer) startAuto();
  }
  $('themePrev').addEventListener('click', function () { step(-1); });
  $('themeNext').addEventListener('click', function () { step(1); });

  var firstThemeApply = true;
  function apply(id) {
    if (!THEMES.some(function (t) { return t.id === id; })) id = 'modern';
    var run = function () {
      cur = id;
      document.body.setAttribute('data-theme', id);
      if (window.__setPal) window.__setPal(id);
      if (window.__applyDiy) window.__applyDiy();
      box.value = id;
      try { localStorage.setItem(KEY, id); } catch (e) {}
      /* 让画布用新配色重绘 */
      window.dispatchEvent(new Event('resize'));
    };
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var useVT = !firstThemeApply && !reduceMotion && typeof document.startViewTransition === 'function';
    firstThemeApply = false;
    if (useVT) {
      try { document.startViewTransition(run); return; } catch (e) {}
    }
    run();
  }

  function next() {
    var i = 0;
    for (var k = 0; k < THEMES.length; k++) if (THEMES[k].id === cur) i = k;
    apply(THEMES[(i + 1) % THEMES.length].id);
  }
  function randomNext() {
    var pool = THEMES.filter(function (t) { return t.id !== cur; });
    apply(pool[Math.floor(Math.random() * pool.length)].id);
  }

  function secs() { return Math.max(10, parseInt($('autoThemeEvery').value, 10) || 45); }

  function startAuto() {
    clearInterval(timer);
    timer = setInterval(randomNext, secs() * 1000);
    $('tbDot').classList.add('on');
    try { localStorage.setItem(KEY2, JSON.stringify({ on: true, every: secs() })); } catch (e) {}
  }
  function stopAuto() {
    clearInterval(timer); timer = 0;
    $('tbDot').classList.remove('on');
    try { localStorage.setItem(KEY2, JSON.stringify({ on: false, every: secs() })); } catch (e) {}
  }

  $('autoTheme').addEventListener('change', function () { this.checked ? startAuto() : stopAuto(); });
  $('autoThemeEvery').addEventListener('change', function () { if ($('autoTheme').checked) startAuto(); });

  /* 启动：读上次风格 + 自动轮换设置 */
  var saved = null, auto = null;
  try { saved = localStorage.getItem(KEY); auto = JSON.parse(localStorage.getItem(KEY2) || 'null'); } catch (e) {}
  apply(saved || 'modern');
  if (auto && auto.every) {
    var opt = $('autoThemeEvery');
    for (var i = 0; i < opt.options.length; i++) if (Number(opt.options[i].value) === auto.every) opt.value = String(auto.every);
  }
  if (auto && auto.on) { $('autoTheme').checked = true; startAuto(); }
})();

/* ===== 以下为 DIY 配色 + 衣柜模块（原第 4 段，合并到本文件末尾执行） ===== */

/* ================= DIY：分区配色 + 乐器装饰 ================= */
(function () {
  function $(id) { return document.getElementById(id); }
  var KDIYC = 'gt_diy_color_v1', KDIYA = 'gt_diy_art_v1';

  /* ---------- 各风格默认值（改色起点） ---------- */
  var TDEF = {
    modern: { pagebg:'#eef2fb', text:'#1d2433', dim:'#66708a', a1:'#5b7cfa', a2:'#9a6bff',
      m1:'#ffb84d', m2:'#ff8a3d', card:'#ffffff', cardA:94, line:'#5b7cfa', lineA:22,
      btn:'#5b7cfa', btnA:9, arc1:'#3d7bf0', arc2:'#8b5cf6', arc3:'#f59e0b', arcBase:'#5b7cfa', arcBaseA:14 },
    cyber: { pagebg:'#04020a', text:'#e4fbff', dim:'#79d7e6', a1:'#00e5ff', a2:'#ff2bd6',
      m1:'#ffe14d', m2:'#ff9d00', card:'#00e5ff', cardA:6, line:'#00e5ff', lineA:38,
      btn:'#00e5ff', btnA:8, arc1:'#00e5ff', arc2:'#ff2bd6', arc3:'#ffe14d', arcBase:'#00e5ff', arcBaseA:10 },
    retro: { pagebg:'#f2e6cf', text:'#2b241c', dim:'#6b5c48', a1:'#2f7268', a2:'#c4592b',
      m1:'#e3a83c', m2:'#d0772f', card:'#fffdf7', cardA:90, line:'#2f7268', lineA:34,
      btn:'#2f7268', btnA:10, arc1:'#2f7268', arc2:'#c4592b', arc3:'#e3a83c', arcBase:'#2f7268', arcBaseA:16 },
    forest: { pagebg:'#f4fbe8', text:'#1f3a26', dim:'#5f7c66', a1:'#2f9e5f', a2:'#8bc34a',
      m1:'#f7c948', m2:'#e8933a', card:'#ffffff', cardA:94, line:'#2f9e5f', lineA:30,
      btn:'#2f9e5f', btnA:10, arc1:'#2f9e5f', arc2:'#8bc34a', arc3:'#f0b429', arcBase:'#2f9e5f', arcBaseA:14 },
    fresh: { pagebg:'#f2fbf8', text:'#255049', dim:'#6f8c85', a1:'#3aa79c', a2:'#6fa8dc',
      m1:'#ffd08a', m2:'#ff9d76', card:'#ffffff', cardA:92, line:'#3aa79c', lineA:30,
      btn:'#3aa79c', btnA:10, arc1:'#3aa79c', arc2:'#6fa8dc', arc3:'#ffb27a', arcBase:'#3aa79c', arcBaseA:14 },
    mono: { pagebg:'#000000', text:'#f2f4f7', dim:'#8e939c', a1:'#ffffff', a2:'#9aa3b2',
      m1:'#ffffff', m2:'#c8ced8', card:'#ffffff', cardA:5, line:'#ffffff', lineA:20,
      btn:'#ffffff', btnA:6, arc1:'#ffffff', arc2:'#c8ced8', arc3:'#8e939c', arcBase:'#ffffff', arcBaseA:10 }
  };

  var GROUPS = [
    { id:'page',  name:'① 页面背景',   tip:'整屏底色与光晕',  hl:'page' },
    { id:'top',   name:'② 顶部区',     tip:'标题 / 风格条 / 标签页', hl:'top' },
    { id:'card',  name:'③ 卡片区',     tip:'节拍器主卡与设置卡', hl:'stage' },
    { id:'btn',   name:'④ 按钮控件',   tip:'开始按钮 / 下拉 / 小按钮', hl:'btn' },
    { id:'text',  name:'⑤ 文字',       tip:'次要说明文字', hl:'text' },
    { id:'ring',  name:'⑥ 节拍环',     tip:'画布里的圆环与弧', hl:'ring' }
  ];

  var ITEMS = [
    { k:'pagebg',  g:'page', label:'页面底色' },
    { k:'text',    g:'top',  label:'标题与主文字' },
    { k:'a1',      g:'top',  label:'强调色 1（选中/高亮）' },
    { k:'a2',      g:'top',  label:'强调色 2（渐变终点）' },
    { k:'card',    g:'card', label:'卡片底色', alpha:true, alphaKey:'cardA' },
    { k:'line',    g:'card', label:'卡片描边', alpha:true, alphaKey:'lineA' },
    { k:'btn',     g:'btn',  label:'按钮底色', alpha:true, alphaKey:'btnA' },
    { k:'m1',      g:'btn',  label:'主按钮渐变（起）' },
    { k:'m2',      g:'btn',  label:'主按钮渐变（止）' },
    { k:'dim',     g:'text', label:'次要文字' },
    { k:'arc1',    g:'ring', label:'节拍弧（主）' },
    { k:'arc2',    g:'ring', label:'节拍弧（次）' },
    { k:'arc3',    g:'ring', label:'强拍弧（小节第 1 拍）' },
    { k:'arcBase', g:'ring', label:'圆环导轨', alpha:true, alphaKey:'arcBaseA' }
  ];

  /* ---------- 工具 ---------- */
  function rgb(hex) {
    hex = String(hex || '#000000').replace('#', '');
    if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
    var n = parseInt(hex, 16);
    return [ (n>>16)&255, (n>>8)&255, n&255 ];
  }
  function rgba(hex, a) { var c = rgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function lum(hex) { var c = rgb(hex); return (0.299*c[0] + 0.587*c[1] + 0.114*c[2]) / 255; }
  function onColor(hex) { return lum(hex) > 0.62 ? '#14161a' : '#ffffff'; }
  function mixHex(a, b, t) {
    var x = rgb(a), y = rgb(b), o = '#';
    for (var i = 0; i < 3; i++) {
      var v = Math.round(x[i] + (y[i] - x[i]) * t).toString(16);
      o += v.length < 2 ? '0' + v : v;
    }
    return o;
  }
  function themeId() { return document.body.getAttribute('data-theme') || 'modern'; }
  function def(k) { return (TDEF[themeId()] || TDEF.modern)[k]; }

  /* ---------- 状态 ---------- */
  var V = {};   /* 自定义：{k:{c, a}} */
  var A = { mode:'on', lay:'custom', op:{ on:16 }, size:100, front:false,
    items:{}, pos:{}, sel:'guitar', centerId:'guitar', on:['guitar','metro','fork','note'],
    autoRand:true, wm:null, wmOn:false };

  try { V = JSON.parse(localStorage.getItem(KDIYC) || '{}') || {}; } catch (e) { V = {}; }
  var oldMode = 'on';
  try {
    var sa = JSON.parse(localStorage.getItem(KDIYA) || 'null');
    if (sa) { for (var q in sa) if (sa[q] !== undefined) A[q] = sa[q]; }
    oldMode = A.mode;
  } catch (e) {}
  /* 旧版「边缘挂件 / 背景乐器」合并为统一的「开启装饰」 */
  if (oldMode === 'off') A.mode = 'off'; else A.mode = 'on';
  /* 旧版底部一排 / 边缘挂件 / 随机散落统一迁移到「自由放置」 */
  if (!A.lay || A.lay === 'scatter' || A.lay === 'bottom' || A.lay === 'pendant') A.lay = 'custom';
  if (!A.op || typeof A.op !== 'object') A.op = { on:16 };
  if (A.op.on == null) A.op.on = oldMode === 'pendant' ? 55 : 16;
  if (!A.items || typeof A.items !== 'object') A.items = {};
  if (!A.pos || typeof A.pos !== 'object') A.pos = {};
  if (!A.on || !A.on.length) A.on = ['guitar','metro','fork','note'];
  if (!A.sel || A.on.indexOf(A.sel) < 0) A.sel = A.on[0] || '';
  if (!A.centerId) A.centerId = A.sel || 'guitar';
  if (typeof A.autoRand !== 'boolean') A.autoRand = true;
  /* 中央水印按四个页面各自独立：metro=节拍器 / tuner=调音器 / practice=吉他 / piano=钢琴 */
  function defaultWm() { return { id: 'guitar', s: 100, f: 0, x: 50, y: 44, r: 0 }; }
  var WM_KEYS = ['metro', 'tuner', 'practice', 'piano'];
  if (!A.wm || typeof A.wm !== 'object') {
    /* 更早的单套水印：迁移到吉他页，其余三页复制一份 */
    var oldId = A.centerId || A.sel || 'guitar';
    var oc = (A.items && A.items[oldId]) ? A.items[oldId] : { s: 100, f: 0 };
    var op = (A.pos && A.pos[oldId]) ? A.pos[oldId] : {};
    var baseWm = { id: oldId, s: oc.s || 100, f: oc.f || 0,
      x: (op.x != null ? op.x : 50), y: (op.y != null ? op.y : 44), r: (op.r != null ? op.r : 0) };
    A.wm = { metro: Object.assign({}, baseWm), tuner: Object.assign({}, baseWm),
             practice: Object.assign({}, baseWm), piano: Object.assign({}, baseWm) };
  }
  WM_KEYS.forEach(function (k) {
    if (!A.wm[k] || typeof A.wm[k] !== 'object') A.wm[k] = defaultWm();
    var w = A.wm[k], d = defaultWm();
    ['id', 's', 'f', 'x', 'y', 'r'].forEach(function (key) { if (w[key] == null) w[key] = d[key]; });
  });
  /* v1.5.0 及以前「中央水印」是布局三选一（lay==='center'）；v1.6.0 改为独立开关 wmOn。
     老用户升级后水印保持开启，主体布局回到自由放置并清空主体列表，避免同一乐器重复显示 */
  if (A.lay === 'center') {
    A.wmOn = true;
    A.lay = 'custom';
    A.on = [];
  }
  if (typeof A.wmOn !== 'boolean') A.wmOn = false;
  /* 第10轮：出生位置改为左上→左下→右下固定序列，旧的随机/散落坐标一次性清空 */
  if (A.birthV !== 2) { A.pos = {}; A.birthV = 2; }

  function save() {
    try {
      localStorage.setItem(KDIYC, JSON.stringify(V));
      localStorage.setItem(KDIYA, JSON.stringify(A));
    } catch (e) {}
  }

  /* ---------- 应用到页面 ---------- */
  function apply() {
    var st = document.body.style;
    function simple(k, v1, v2) {
      if (V[k]) { st.setProperty(v1, V[k].c); if (v2) st.setProperty(v2, V[k].c); }
      else { st.removeProperty(v1); if (v2) st.removeProperty(v2); }
    }
    simple('text', '--t-text', '--text');
    simple('dim', '--t-dim', '--dim');
    simple('a1', '--t-a1');
    simple('a2', '--t-a2');
    simple('m1', '--t-m1');
    simple('m2', '--t-m2');

    /* 渐变上的文字色：按强调色亮度自动取黑或白 */
    if (V.a1 || V.a2) st.setProperty('--t-on', onColor((V.a1 || def('a1'))));
    else st.removeProperty('--t-on');

    if (V.card) {
      var a = V.card.a / 100;
      st.setProperty('--t-stage', 'linear-gradient(180deg,' + rgba(V.card.c, a) + ',' + rgba(V.card.c, a * 0.55) + ')');
    } else st.removeProperty('--t-stage');

    if (V.line) {
      st.setProperty('--t-line', rgba(V.line.c, V.line.a / 100));
      st.setProperty('--line', rgba(V.line.c, V.line.a / 100));
    } else { st.removeProperty('--t-line'); st.removeProperty('--line'); }

    if (V.btn) {
      st.setProperty('--t-btn', rgba(V.btn.c, V.btn.a / 100));
      st.setProperty('--t-btnb', rgba(V.btn.c, Math.min(100, V.btn.a + 16) / 100));
    } else { st.removeProperty('--t-btn'); st.removeProperty('--t-btnb'); }

    /* 页面底色层 */
    var bg = $('diyBg');
    if (V.pagebg) {
      bg.style.display = 'block';
      bg.style.background =
        'radial-gradient(900px 520px at 12% -8%,' + rgba(V.a1 ? V.a1.c : def('a1'), .20) + ',transparent 62%),' +
        'radial-gradient(760px 480px at 92% 2%,' + rgba(V.a2 ? V.a2.c : def('a2'), .17) + ',transparent 60%),' +
        V.pagebg.c;
    } else bg.style.display = 'none';

    /* 画布配色 */
    var patch = {};
    if (V.arc1) patch.a1 = V.arc1.c;
    if (V.arc2) patch.a2 = V.arc2.c;
    if (V.arc3) patch.a3 = V.arc3.c;
    else if (V.arc1) patch.a3 = mixHex(V.arc1.c, '#ffffff', .55);
    if (V.arcBase) patch.base = rgba(V.arcBase.c, V.arcBase.a / 100);
    if (window.__palPatch) window.__palPatch(patch);

    window.dispatchEvent(new Event('resize'));
    save();
  }
  window.__applyDiy = function () { apply(); syncInputs(); };

  /* ---------- 整体亮暗度 ---------- */
  function applyBrightness(v) {
    v = Math.max(55, Math.min(145, v || 100));
    var f = 'brightness(' + (v / 100) + ')';
    var w = document.querySelector('.wrap');
    if (w) w.style.filter = f;
    var bg = $('bgArt');
    if (bg) bg.style.filter = f;
  }

  /* ---------- 配色面板 ---------- */
  var inputs = {};
  function cur(k) {
    if (V[k]) return { c: V[k].c, a: V[k].a };
    var it = null;
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].k === k) it = ITEMS[i];
    return { c: def(k), a: it && it.alpha ? def(it.alphaKey) : 100 };
  }

  function buildColorPane() {
    var box = $('paneColor');
    var html = '<div class="diyHint">页面分成 6 个区，每块都能单独改色。鼠标放到分组标题上，页面里对应区域会被虚线框出来。改动即时生效，并自动记住。</div>' +
      '<div class="zGroup"><i></i>整体亮暗度 <span>55%–145% 实时预览</span></div>' +
      '<label class="aSlider" style="margin:2px 0 4px">亮度<input type="range" id="brRange" min="55" max="145" step="1" value="100"><b id="brVal">100%</b></label>' +
      '<div class="zGroup"><i></i>DIY 面板淡化 <span>抽屉透明度</span></div>' +
      '<label class="aSlider" style="margin:2px 0 4px">面板淡化<input type="range" id="pnRange" min="0" max="80" step="1" value="0"><b id="pnVal">0%</b></label>';
    GROUPS.forEach(function (g) {
      html += '<div class="zGroup" data-hl="' + g.hl + '"><i></i>' + g.name + ' <span>' + g.tip + '</span></div>';
      ITEMS.filter(function (it) { return it.g === g.id; }).forEach(function (it) {
        html += '<div class="zRow" data-k="' + it.k + '">' +
          '<span class="zName">' + it.label + '</span>' +
          '<input type="color" id="c_' + it.k + '">' +
          '<button class="zPal" data-pal="' + it.k + '" title="常用颜色">🎨</button>' +
          (it.alpha ? '<input type="range" id="a_' + it.k + '" min="0" max="100" step="1">' +
            '<span class="zA" id="av_' + it.k + '"></span>' : '') +
          '<button class="zRs" data-rs="' + it.k + '" title="恢复本风格默认">↺</button>' +
          '</div>';
      });
    });
    html += '<div class="diyFoot"><button id="diyReset" class="warn">恢复当前风格全部默认</button></div>';
    box.innerHTML = html;

    var brIn = $('brRange'), brVal = $('brVal'), brSaved = 100;
    try { brSaved = parseInt(localStorage.getItem('gt_brightness_v1') || '100', 10) || 100; } catch (e) {}
    brIn.value = brSaved; brVal.textContent = brSaved + '%';
    applyBrightness(brSaved);
    brIn.addEventListener('input', function () {
      var v = +this.value;
      brVal.textContent = v + '%';
      applyBrightness(v);
      try { localStorage.setItem('gt_brightness_v1', String(v)); } catch (e) {}
    });

    var pnIn = $('pnRange'), pnVal = $('pnVal'), pnSaved = 0;
    try { pnSaved = parseInt(localStorage.getItem('gt_diy_panel_fade_v1') || '0', 10) || 0; } catch (e) {}
    pnIn.value = pnSaved; pnVal.textContent = pnSaved + '%';
    function applyPanelFade(v) {
      v = Math.max(0, Math.min(80, v || 0));
      var pn = $('diyPanel');
      if (pn) pn.style.filter = 'opacity(' + (1 - v / 100) + ')';
    }
    applyPanelFade(pnSaved);
    pnIn.addEventListener('input', function () {
      var v = +this.value;
      pnVal.textContent = v + '%';
      applyPanelFade(v);
      try { localStorage.setItem('gt_diy_panel_fade_v1', String(v)); } catch (e) {}
    });

    ITEMS.forEach(function (it) {
      var cIn = $('c_' + it.k), v = cur(it.k);
      cIn.value = v.c;
      inputs[it.k] = cIn;
      cIn.addEventListener('input', function () {
        V[it.k] = { c: this.value, a: V[it.k] ? V[it.k].a : (it.alpha ? def(it.alphaKey) : 100) };
        apply();
      });
      if (it.alpha) {
        var aIn = $('a_' + it.k), lab = $('av_' + it.k);
        aIn.value = v.a; lab.textContent = Math.round(v.a) + '%';
        aIn.addEventListener('input', function () {
          V[it.k] = { c: V[it.k] ? V[it.k].c : def(it.k), a: Number(this.value) };
          lab.textContent = this.value + '%';
          apply();
        });
      }
    });

    box.querySelectorAll('[data-hl]').forEach(function (el) {
      el.addEventListener('mouseenter', function () { document.body.setAttribute('data-hl', el.getAttribute('data-hl')); });
      el.addEventListener('mouseleave', function () { document.body.removeAttribute('data-hl'); });
    });
    box.querySelectorAll('[data-pal]').forEach(function (b) {
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        var k = b.getAttribute('data-pal');
        if (popKey === k && !pop.hidden) closePop(); else openColorPop(b, k);
      });
    });
    box.querySelectorAll('[data-rs]').forEach(function (b) {
      b.addEventListener('click', function () {
        var k = b.getAttribute('data-rs'), it = null;
        for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].k === k) it = ITEMS[i];
        delete V[k];
        inputs[k].value = def(k);
        if (it && it.alpha) { $('a_' + k).value = def(it.alphaKey); $('av_' + k).textContent = def(it.alphaKey) + '%'; }
        apply();
      });
    });
    $('diyReset').addEventListener('click', function () {
      V = {};
      buildColorPane();
      apply();
    });
  }

  /* ---------- 常用颜色弹层 ---------- */
  var PALETTE = [
    '#000000','#1f2937','#4b5563','#6b7280','#9ca3af','#d1d5db','#e5e7eb','#ffffff',
    '#dc2626','#ef4444','#f97316','#ea580c','#f59e0b','#eab308','#facc15','#92400e',
    '#166534','#15803d','#22c55e','#4ade80','#84cc16','#a3e635','#0d9488','#14b8a6',
    '#1d4ed8','#3b82f6','#60a5fa','#0ea5e9','#06b6d4','#4f46e5','#6366f1','#8b5cf6',
    '#7c3aed','#a855f7','#ec4899','#f472b6','#be185d','#78350f','#a16207','#f5d0fe'
  ];
  var pop = $('colorPop'), popKey = null;
  function closePop() { pop.hidden = true; popKey = null; }
  function openColorPop(btn, key) {
    popKey = key;
    var it = null;
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].k === key) it = ITEMS[i];
    var html = '';
    PALETTE.forEach(function (c) {
      html += '<button class="cpSw" data-c="' + c + '" style="background:' + c + '" title="' + c + '"></button>';
    });
    pop.innerHTML =
      '<div class="cpHead"><b>常用颜色</b><button class="cpClose" id="cpClose" title="关闭">✕</button></div>' +
      '<div class="cpGrid">' + html + '</div>' +
      '<label class="cpCustom">自定义 <input type="color" id="cpCustomIn" value="' + (V[key] ? V[key].c : def(key)) + '"></label>' +
      '<div class="cpFoot"><button class="cpDone" id="cpDone">完成</button></div>';
    pop.hidden = false;
    var r = btn.getBoundingClientRect(), pw = 248, ph = pop.offsetHeight || 200;
    var left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8));
    var top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 6);
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    pop.querySelectorAll('.cpSw').forEach(function (sw) {
      sw.addEventListener('click', function () { pickColor(key, sw.getAttribute('data-c'), it); });
    });
    $('cpCustomIn').addEventListener('input', function () { pickColor(key, this.value, it); });
    $('cpClose').addEventListener('click', closePop);
    $('cpDone').addEventListener('click', closePop);
  }
  function pickColor(key, c, it) {
    var a = V[key] ? V[key].a : (it && it.alpha ? def(it.alphaKey) : 100);
    V[key] = { c: c, a: a };
    if (inputs[key]) inputs[key].value = c;
    apply();
    closePop();
  }
  document.addEventListener('pointerdown', function (e) {
    if (!pop.hidden && !pop.contains(e.target) && !e.target.closest('.zPal')) closePop();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
  window.addEventListener('resize', closePop);
  window.addEventListener('scroll', closePop, true);

  /* 换风格后刷新面板里未被自定义的项 */
  function syncInputs() {
    if (!$('paneColor').children.length) return;
    ITEMS.forEach(function (it) {
      var v = cur(it.k);
      if (inputs[it.k] && !V[it.k]) inputs[it.k].value = v.c;
      if (it.alpha) {
        var aIn = $('a_' + it.k);
        if (aIn && !V[it.k]) { aIn.value = v.a; $('av_' + it.k).textContent = Math.round(v.a) + '%'; }
      }
    });
  }

  /* ---------- 乐器装饰 ---------- */
  var INSTR = {
    guitar:    { n:'吉他',   vb:'0 0 64 64' },
    bass:      { n:'贝斯',   vb:'0 0 64 64' },
    metro:     { n:'节拍器', vb:'0 0 64 64' },
    fork:      { n:'音叉',   vb:'0 0 64 64' },
    note:      { n:'音符',   vb:'0 0 64 64' },
    keys:      { n:'钢琴键', vb:'0 0 96 64' },
    drum:      { n:'架子鼓', vb:'0 0 64 64' },
    violin:    { n:'小提琴', vb:'0 0 64 64' },
    trumpet:   { n:'小号',   vb:'0 0 96 64' },
    tri:       { n:'三角铁', vb:'0 0 64 64' },
    shaker:    { n:'沙锤',   vb:'0 0 64 64' },
    djembe:    { n:'手鼓',   vb:'0 0 64 64' },
    harp:      { n:'口琴',   vb:'0 0 96 64' },
    sax:       { n:'萨克斯', vb:'0 0 64 64' },
    flute:     { n:'长笛',   vb:'0 0 96 64' },
    mic:       { n:'麦克风', vb:'0 0 64 64' },
    tamb:      { n:'铃鼓',   vb:'0 0 64 64' },
    xylo:      { n:'木琴',   vb:'0 0 96 64' },
    accordion: { n:'手风琴', vb:'0 0 64 64' }
  };

  /* side: l 贴左 / r 贴右，x 为边距，y 为纵向百分比 */
  var PEND_SLOTS = [
    { side:'l', x:'1.4%', y:'4%',  r:-10 },
    { side:'r', x:'1.4%', y:'7%',  r:12 },
    { side:'l', x:'0.8%', y:'40%', r:7 },
    { side:'r', x:'1%',   y:'36%', r:-12 },
    { side:'l', x:'1.6%', y:'72%', r:11 },
    { side:'r', x:'1.2%', y:'68%', r:-8 },
    { side:'l', x:'46%',  y:'94%', r:5 }
  ];
  var BG_SLOTS = [
    { l:'90%', t:'-8%', w:210, r:16 }, { l:'-9%', t:'26%', w:150, r:-8 },
    { l:'-3%', t:'-2%', w:84,  r:-16 }, { l:'88%', t:'58%', w:140, r:-14 },
    { l:'2%',  t:'74%', w:100, r:10 },  { l:'64%', t:'86%', w:110, r:-9 },
    { l:'24%', t:'-7%', w:92,  r:7 }
  ];

  /* 单件乐器配置：s 大小(%) / c 颜色(空=跟随主题) / f 淡化(0-100) */
  function cfg(id) {
    var c = A.items[id];
    if (!c) { c = { s: 100, c: '', f: 0 }; A.items[id] = c; }
    if (c.s == null) c.s = 100;
    if (c.c == null) c.c = '';
    if (c.f == null) c.f = 0;
    return c;
  }
  /* centered=true 时以 left/top 为中心点摆放（拖动后的位置） */
  function svgItem(id, w, style, rot, centered, ov, isWm) {
    var m = INSTR[id].vb.split(' '), rw = +m[2], rh = +m[3];
    var c = ov || cfg(id);
    var cs = (ov && ov.s != null) ? ov.s : c.s;
    var cf = (ov && ov.f != null) ? ov.f : c.f;
    var cc = (ov && ov.c != null) ? ov.c : c.c;
    w = w * (cs / 100);
    var h = Math.round(w * rh / rw);
    var colStyle = cc ? 'color:' + cc + ';' : '';
    var opStyle = cf ? 'opacity:' + (1 - cf / 100).toFixed(2) + ';' : '';
    var tf = (centered ? 'translate(-50%,-50%) ' : '') + 'rotate(' + rot + 'deg)';
    var wmAttr = isWm ? ' data-wm="1"' : '';
    return '<svg class="art" data-drag="' + id + '" data-rot="' + rot + '"' + wmAttr + ' viewBox="' + INSTR[id].vb +
      '" style="width:' + Math.round(w) + 'px;height:' + h + 'px;' + (style || '') +
      colStyle + opStyle + '--rot:' + rot + 'deg;transform:' + tf + '">' +
      '<use href="#ic-' + id + '"/></svg>';
  }

  /* 每种乐器的初始尺寸 / 微旋转（出生坐标由 birthPos 按顺序计算） */
  var IPOS = {
    guitar:  { w:150, r:14 }, bass: { w:132, r:-8 }, metro: { w:84, r:-12 },
    fork:    { w:120, r:-12 }, note: { w:84, r:8 },   keys:  { w:150, r:-5 },
    drum:    { w:96, r:6 },    violin:{ w:104, r:10 },trumpet:{ w:128, r:-8 },
    tri:     { w:74, r:10 },   shaker:{ w:84, r:-10 },djembe:{ w:100, r:8 },
    harp:    { w:132, r:-4 },  sax:   { w:104, r:-8 },flute: { w:150, r:6 },
    mic:     { w:92, r:0 },    tamb:  { w:96, r:8 },  xylo:  { w:150, r:-4 },
    accordion:{ w:118, r:5 }
  };
  /* 出生位置：左上角起，沿左列向下到左下角，再沿底排向右到右下角，依次排列 */
  function birthPos(id) {
    var keys = Object.keys(INSTR), i = keys.indexOf(id);
    if (i < 0) i = 0;
    var leftN = Math.ceil(keys.length / 2);   /* 前一半走左列 */
    if (i < leftN) {
      var t = leftN === 1 ? 0.5 : i / (leftN - 1);
      return { x: 4.5, y: 6 + t * 78 };        /* 左列：6% → 84% */
    }
    var m = keys.length - leftN, j = i - leftN;
    var t2 = m === 1 ? 0.5 : j / (m - 1);
    return { x: 6 + t2 * 88, y: 91 };          /* 底排：6% → 94% */
  }
  var pickTimer = 0;
  function pickFlash(id) {
    var box = $('bgArt');
    if (!box) return;
    var el = box.querySelector('[data-drag="' + id + '"]');
    document.body.classList.add('artPick');
    if (el) {
      el.classList.remove('pickFlash');
      void el.getBoundingClientRect();
      el.classList.add('pickFlash');
    }
    clearTimeout(pickTimer);
    pickTimer = setTimeout(function () { document.body.classList.remove('artPick'); }, 1900);
  }

  function idxOf(id) {
    var k = Object.keys(INSTR), i = k.indexOf(id);
    return i < 0 ? 0 : i;
  }

  function renderArt() {
    var box = $('bgArt');
    box.className = 'bgArt mode-' + (A.mode === 'on' ? 'bg' : 'off');
    if (A.mode === 'off') { box.innerHTML = ''; box.style.opacity = 0; return; }
    var list = A.on.length ? A.on.slice() : [];
    var hasWm = !!A.wmOn;
    /* 既没有主体乐器、也没有开启水印：清空画布 */
    if (!list.length && !hasWm && !A.autoRand) { box.innerHTML = ''; box.style.opacity = 0; return; }

    var html = '';
    /* 1) 中央水印先画（背景层，DOM 在前 → 叠在主体乐器之下） */
    if (hasWm) {
      var wk = activeWmKey();
      var wm = A.wm[wk] || defaultWm();
      var cid = wm.id || A.centerId || 'guitar';
      var cvb = INSTR[cid].vb.split(' '), crw = +cvb[2], crh = +cvb[3];
      var baseH = 430;
      var w0 = Math.min(560, baseH * crw / crh);
      html += svgItem(cid, w0, 'left:' + wm.x + '%;top:' + wm.y + '%;', wm.r || 0, true,
        { s: wm.s, f: wm.f, c: '' }, true);
    }

    /* 2) 主体布局：随机组合 或 自由放置，叠加在水印之上 */
    if (A.autoRand) {
      box.style.opacity = Math.min(.9, A.op.on / 100 * 3.0);
      box.classList.remove('flat');
      list.forEach(function (id) {
        var rp = A.pos[id] || { x: 50, y: 50 };
        var rrot = (A.randRot && A.randRot[id]) || 0;
        html += svgItem(id, 112 * (A.size / 100), 'left:' + rp.x + '%;top:' + rp.y + '%;', rrot, true);
      });
    } else if (list.length) {
      box.style.opacity = A.op.on / 100 * 0.5;
      box.classList.remove('flat');
      list.forEach(function (id) {
        var ip = IPOS[id] || { w: 118, r: 0 };
        var p2 = A.pos[id], bp = birthPos(id);
        var x = p2 ? p2.x : bp.x;
        var y = p2 ? p2.y : bp.y;
        var rot = (p2 && p2.r != null) ? p2.r : ip.r;
        html += svgItem(id, (ip.w || 118) * 0.8 * (A.size / 100),
          'left:' + x + '%;top:' + y + '%;', rot, true);
      });
    } else {
      /* 仅水印、无主体：画布不整体压暗，水印自身淡化由 wm.f 控制 */
      box.style.opacity = 1;
      box.classList.remove('flat');
    }
    box.innerHTML = html;
    scheduleFade();
  }

  /* ---------- 拖动摆放 ---------- */
  var editing = false, dragEl = null, dragId = null, dragOff = null, dragRot = 0, dragIsWm = false;
  function setEdit(on) {
    editing = !!on;
    if (on) stopAutoRand();
    document.body.classList.toggle('artEdit', editing);
    var b = $('artDragOn'), c = $('artDragOff');
    if (b) b.classList.toggle('on', editing);
    if (c) c.classList.toggle('on', !editing);
    if (editing && A.mode === 'off') {
      A.mode = 'on'; A.lay = 'custom';
      var m = document.querySelector('#artMode button[data-m=on]');
      if (m) m.click();
    }
    renderArt();
  }
  function bindDrag() {
    var box = $('bgArt');
    box.addEventListener('pointerdown', function (e) {
      if (!editing) return;
      var el = e.target.closest ? e.target.closest('[data-drag]') : null;
      if (!el) return;
      e.preventDefault(); e.stopPropagation();
      dragEl = el; dragId = el.getAttribute('data-drag');
      dragIsWm = el.hasAttribute('data-wm');
      var r = el.getBoundingClientRect();
      dragOff = { dx: e.clientX - (r.left + r.width / 2), dy: e.clientY - (r.top + r.height / 2) };
      dragRot = parseFloat(el.getAttribute('data-rot')) || 0;
      el.setPointerCapture && el.setPointerCapture(e.pointerId);
      el.style.transition = 'none';
    });
    window.addEventListener('pointermove', function (e) {
      if (!dragEl) return;
      var x = (e.clientX - dragOff.dx) / window.innerWidth * 100;
      var y = (e.clientY - dragOff.dy) / window.innerHeight * 100;
      var dr = dragEl.getBoundingClientRect();
      var hx = (dr.width / 2) / window.innerWidth * 100;
      var hy = (dr.height / 2) / window.innerHeight * 100;
      x = Math.max(hx, Math.min(100 - hx, x));
      y = Math.max(hy, Math.min(100 - hy, y));
      if (dragIsWm) {
        /* 中央水印：写当前页独立的 A.wm[metro|tuner|practice|piano]，松手重绘不跳回 */
        var wmDrag = curWm();
        wmDrag.x = +x.toFixed(2); wmDrag.y = +y.toFixed(2);
        wmDrag.r = dragRot;
      } else {
        var prevPos = A.pos[dragId] || {};
        A.pos[dragId] = { x: +x.toFixed(2), y: +y.toFixed(2), r: (prevPos.r != null ? prevPos.r : dragRot) };
      }
      dragEl.style.left = x + '%';
      dragEl.style.top = y + '%';
      dragEl.style.right = 'auto';
      if (dragEl.classList.contains('art')) {
        dragEl.style.transform = 'translate(-50%,-50%) rotate(' + dragRot + 'deg)';
      } else {
        dragEl.style.transform = 'translate(-50%,-50%)';
      }
    }, { passive: true });
    window.addEventListener('pointerup', function () {
      if (!dragEl) return;
      dragEl = null; dragId = null; dragIsWm = false;
      save(); renderArt(); syncCenterCtl();
    });
  }

  /* ---------- 乐器压到卡片/控件上时自动淡化 ---------- */
  var fadeRaf = 0;
  function scheduleFade() {
    if (fadeRaf) return;
    fadeRaf = requestAnimationFrame(function () { fadeRaf = 0; fadeOverCards(); });
  }
  function fadeOverCards() {
    var box = $('bgArt');
    if (!box) return;
    var svgs = box.querySelectorAll('svg.art');
    if (!svgs.length) return;
    if (editing) { svgs.forEach(function (s) { s.style.opacity = ''; }); return; }
    var cards = Array.prototype.slice.call(document.querySelectorAll('.stage,.themeBar,.tabs'));
    var rects = cards.map(function (c) { return c.getBoundingClientRect(); });
    svgs.forEach(function (svg) {
      var r = svg.getBoundingClientRect();
      if (r.width < 2) { svg.style.opacity = ''; return; }
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var centerIn = false, area = 0;
      rects.forEach(function (cr) {
        if (cr.width < 2) return;
        if (cx >= cr.left && cx <= cr.right && cy >= cr.top && cy <= cr.bottom) centerIn = true;
        var ix = Math.max(0, Math.min(r.right, cr.right) - Math.max(r.left, cr.left));
        var iy = Math.max(0, Math.min(r.bottom, cr.bottom) - Math.max(r.top, cr.top));
        area += ix * iy;
      });
      var fid = svg.getAttribute('data-drag');
      var isWmSvg = svg.hasAttribute('data-wm');
      var base;
      if (isWmSvg) {
        /* 水印自身淡化取当前页 A.wm.f，再叠加卡片遮挡系数 */
        base = 1 - ((curWm().f) || 0) / 100;
      } else {
        base = fid ? 1 - (cfg(fid).f || 0) / 100 : 1;
      }
      var factor = (centerIn || area / (r.width * r.height) > 0.3) ? 0.38 : 1;
      svg.style.opacity = (base * factor).toFixed(3);
    });
  }
  window.addEventListener('scroll', scheduleFade, true);
  window.addEventListener('resize', scheduleFade);

  function accentHex() {
    var c = getComputedStyle($('bgArt')).color || '';
    var m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return '#6b8bff';
    var p = m[1].split(',').map(function (x) { return parseInt(x, 10); });
    var o = '#';
    for (var i = 0; i < 3; i++) { var v = (p[i] || 0).toString(16); o += v.length < 2 ? '0' + v : v; }
    return o;
  }

  function renderTune() {
    var box = $('artTune'), tag = $('tuneSel');
    var id = A.sel;
    var placed = id && A.on.indexOf(id) > -1;
    if (!placed) {
      if (tag) tag.textContent = '未选中';
      box.innerHTML = '<div class="diyHint">点上方乐器，它会出现在页面上并高亮闪烁；再点一次取消。找不到时可点下方「拖动摆放」，或把右侧抽屉关掉查看。</div>';
      return;
    }
    var cf = cfg(id), acc = accentHex();
    if (tag) tag.textContent = INSTR[id].n;
    box.innerHTML = '<div class="tiBox">' +
      '<div class="tiHead"><b>' + INSTR[id].n + '</b>' +
        '<input type="color" data-tc="' + id + '" value="' + (cf.c || acc) + '">' +
        '<button class="tiAuto" data-ta="' + id + '">跟随主题</button></div>' +
      '<label class="tiSl"><i>大小</i><input type="range" data-tz="' + id + '" min="40" max="260" step="5" value="' + cf.s + '"><b>' + cf.s + '%</b></label>' +
      '<label class="tiSl"><i>淡化</i><input type="range" data-tb="' + id + '" min="0" max="95" step="5" value="' + cf.f + '"><b>' + cf.f + '%</b></label>' +
      '</div>';

    var tc = box.querySelector('[data-tc]');
    tc.addEventListener('input', function () { cfg(id).c = this.value; renderArt(); save(); });
    var ta = box.querySelector('[data-ta]');
    ta.addEventListener('click', function () { cfg(id).c = ''; renderArt(); save(); renderTune(); });
    var tz = box.querySelector('[data-tz]');
    tz.addEventListener('input', function () {
      cfg(id).s = Number(this.value);
      this.parentNode.querySelector('b').textContent = this.value + '%';
      renderArt(); save();
    });
    var tb = box.querySelector('[data-tb]');
    tb.addEventListener('input', function () {
      cfg(id).f = Number(this.value);
      this.parentNode.querySelector('b').textContent = this.value + '%';
      renderArt(); save();
    });
  }

  /* 中央水印按当前页面取独立配置：节拍器 metro / 调音器 tuner / 吉他 practice / 钢琴 piano */
  function activeWmKey() {
    var p = document.querySelector('.page.on');
    if (!p) return 'practice';
    if (p.id === 'page-metro') return 'metro';
    if (p.id === 'page-tuner') return 'tuner';
    if (p.id === 'page-piano') return 'piano';
    return 'practice';
  }
  function curWm() {
    var k = activeWmKey();
    if (!A.wm[k]) A.wm[k] = defaultWm();
    return A.wm[k];
  }
  var WM_PAGE_NAMES = { metro: '节拍器页', tuner: '调音器页', practice: '吉他页', piano: '钢琴页' };
  function syncWmToggle() {
    var b = $('wmToggle');
    if (!b) return;
    b.classList.toggle('on', !!A.wmOn);
    b.textContent = A.wmOn ? '中央水印：开（点击关闭）' : '中央水印：关（点击开启）';
  }
  function syncCenterCtl() {
    var box = $('centerCtl');
    if (!box) return;
    var show = A.mode === 'on' && !!A.wmOn;
    box.hidden = !show;
    /* 水印开启时隐藏「选中乐器调整」（网格此时用于选水印）；全局浓淡/大小仍作用于随机/自由主体 */
    var tl = $('tuneLabel'), at = $('artTune');
    if (tl) tl.style.display = show ? 'none' : '';
    if (at) at.style.display = show ? 'none' : '';
    var gt = $('artGlobalTune');
    var hasBody = A.autoRand || (A.on && A.on.length > 0);
    if (gt) gt.hidden = show && !hasBody;
    if (!show) return;
    var w = curWm();
    var pg = $('cWmPage');
    if (pg) pg.textContent = '当前：' + (WM_PAGE_NAMES[activeWmKey()] || '吉他页') + '水印';
    $('cInstr').value = w.id;
    $('cSize').value = w.s; $('cSizeV').textContent = w.s + '%';
    $('cFade').value = w.f; $('cFadeV').textContent = w.f + '%';
    $('cX').value = w.x; $('cXV').textContent = w.x + '%';
    $('cY').value = w.y; $('cYV').textContent = w.y + '%';
    $('cRot').value = w.r; $('cRotV').textContent = w.r + '°';
  }

  /* 乐器格子选中态（buildArtPane 内外共用） */
  function syncCells() {
    var grid = $('artGrid');
    if (!grid) return;
    var wmId = A.wmOn ? curWm().id : null;
    grid.querySelectorAll('.aCell').forEach(function (c) {
      var id = c.getAttribute('data-id');
      if (A.wmOn) {
        c.classList.toggle('on', wmId === id);
        c.classList.toggle('sel', wmId === id);
      } else {
        c.classList.toggle('on', A.on.indexOf(id) > -1);
        c.classList.toggle('sel', A.sel === id && A.on.indexOf(id) > -1);
      }
    });
  }

  /* ---------- 随机组合：定时自动更换乐器/大小/位置（间隔 15s~10min） ---------- */
  var randTimer = 0;
  function randDelay() {
    return Math.random() * 600000; /* 0–10 分钟内任意随机间隔 */
  }
  /* 布局方式三项互斥单选：自由放置 / 中央水印 / 随机组合 */
  function syncLayoutSeg() {
    document.querySelectorAll('#artLay button').forEach(function (b) {
      b.classList.toggle('on', !A.autoRand && b.getAttribute('data-l') === A.lay);
    });
    var rb = $('artRandom');
    if (rb) {
      rb.classList.toggle('on', !!A.autoRand);
      rb.textContent = A.autoRand ? '停止随机' : '随机组合';
    }
  }
  function stopAutoRand() {
    if (!A.autoRand && !randTimer) return;
    A.autoRand = false;
    clearTimeout(randTimer); randTimer = 0;
    save();
    syncLayoutSeg();
  }
  function randomizeOnce() {
    var all = Object.keys(INSTR), n = 3 + Math.floor(Math.random() * 3), pick = [];
    while (pick.length < n && all.length) {
      pick.push(all.splice(Math.floor(Math.random() * all.length), 1)[0]);
    }
    A.on = pick; A.sel = pick[0];
    A.randRot = {};
    pick.forEach(function (id) {
      var cf = cfg(id);
      cf.s = Math.round(60 + Math.random() * 80);   /* 随机大小 60%~140% */
      A.pos[id] = { x: +(4 + Math.random() * 84).toFixed(2), y: +(10 + Math.random() * 68).toFixed(2) };
      A.randRot[id] = Math.round(-14 + Math.random() * 28);
    });
    syncCells(); renderArt(); save(); renderTune(); syncCenterCtl();
  }
  function scheduleRand() {
    clearTimeout(randTimer);
    var d = Math.max(1000, randDelay()); /* 下限 1s，防止 0 延迟连刷 */
    randTimer = setTimeout(function () {
      if (!A.autoRand) return;
      randomizeOnce();
      scheduleRand();
    }, d);
  }
  function startAutoRand() {
    A.autoRand = true;
    save();
    syncLayoutSeg();
    randomizeOnce();   /* 开启立即换一批 */
    scheduleRand();
  }
  window.__randTest = {
    start: startAutoRand,
    stop: function () { stopAutoRand(); renderArt(); syncCenterCtl(); },
    once: randomizeOnce,
    state: function () { return !!A.autoRand; },
    delay: randDelay
  };

  function buildArtPane() {
    var grid = $('artGrid'), html = '';
    for (var id in INSTR) {
      html += '<div class="aCell" data-id="' + id + '"><svg viewBox="' + INSTR[id].vb + '"><use href="#ic-' + id + '"/></svg>' +
        '<span>' + INSTR[id].n + '</span></div>';
    }
    grid.innerHTML = html;

    syncCells();
    grid.querySelectorAll('.aCell').forEach(function (c) {
      c.addEventListener('click', function () {
        var id = c.getAttribute('data-id');
        stopAutoRand();
        if (A.mode === 'off') {
          A.mode = 'on';
          syncSeg('#artMode', 'data-m', 'on');
          $('bgLayLabel').style.opacity = 1; $('artLay').style.opacity = 1;
        }
        /* 水印开启：点网格 = 为当前页选择水印乐器（不影响随机/自由主体 A.on） */
        if (A.wmOn) {
          var wmPick = curWm();
          wmPick.id = id; A.centerId = id;
          syncCells(); renderArt(); save(); syncCenterCtl(); pickFlash(id);
          return;
        }
        if (A.sel === id && A.on.indexOf(id) > -1) {
          /* 再点一次：取消它 */
          A.on = A.on.filter(function (x) { return x !== id; });
          A.sel = A.on.length ? A.on[A.on.length - 1] : '';
        } else {
          /* 切换：上一个没被拖动过的乐器让位；拖动过的留在原位 */
          var prev = A.sel;
          if (prev && prev !== id && A.on.indexOf(prev) > -1 && !A.pos[prev]) {
            A.on = A.on.filter(function (x) { return x !== prev; });
          }
          if (A.on.indexOf(id) < 0) A.on.push(id);
          A.sel = id;
        }
        syncCells(); renderArt(); save(); renderTune(); syncCenterCtl();
        if (A.sel === id) pickFlash(id);
      });
    });

    function syncSeg(sel, attr, val) {
      document.querySelectorAll(sel + ' button').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute(attr) === val);
      });
    }
    syncSeg('#artMode', 'data-m', A.mode);
    syncLayoutSeg();
    $('bgLayLabel').style.opacity = A.mode === 'on' ? 1 : .45;
    $('artLay').style.opacity = A.mode === 'on' ? 1 : .45;
    var ex0 = $('artLayExtra'); if (ex0) ex0.style.opacity = A.mode === 'on' ? 1 : .45;

    document.querySelectorAll('#artMode button').forEach(function (b) {
      b.addEventListener('click', function () {
        A.mode = b.getAttribute('data-m');
        if (A.mode === 'off') stopAutoRand();
        syncSeg('#artMode', 'data-m', A.mode);
        $('bgLayLabel').style.opacity = A.mode === 'on' ? 1 : .45;
        $('artLay').style.opacity = A.mode === 'on' ? 1 : .45;
        var ex = $('artLayExtra'); if (ex) ex.style.opacity = A.mode === 'on' ? 1 : .45;
        syncOp(); renderArt(); save(); syncCenterCtl();
      });
    });
    document.querySelectorAll('#artLay button').forEach(function (b) {
      b.addEventListener('click', function () {
        stopAutoRand();
        A.lay = b.getAttribute('data-l');
        syncLayoutSeg();
        renderArt(); save(); syncCenterCtl();
      });
    });

    function syncOp() {
      var v = A.op.on;
      $('artOp').value = v; $('artOpV').textContent = v + '%';
    }
    syncOp();
    $('artOp').addEventListener('input', function () {
      A.op.on = Number(this.value);
      $('artOpV').textContent = this.value + '%';
      renderArt(); save();
    });
    $('artSize').value = A.size; $('artSizeV').textContent = A.size + '%';
    $('artSize').addEventListener('input', function () {
      A.size = Number(this.value);
      $('artSizeV').textContent = this.value + '%';
      renderArt(); save();
    });

    $('artRandom').addEventListener('click', function () {
      if (A.autoRand) { stopAutoRand(); renderArt(); syncCenterCtl(); }
      else { startAutoRand(); }
    });
    var randNow = $('randNow');
    if (randNow) randNow.addEventListener('click', function () { randomizeOnce(); });

    $('artDragOn').addEventListener('click', function () { setEdit(true); });
    $('artDragOff').addEventListener('click', function () { setEdit(false); });
    $('editDoneBtn').addEventListener('click', function () { setEdit(false); openPanel(true); });
    $('editPanelBtn').addEventListener('click', function () { setEdit(false); openPanel(true); });

    /* 中央水印独立开关：可与随机组合 / 自由放置叠加 */
    var wmToggle = $('wmToggle');
    if (wmToggle) wmToggle.addEventListener('click', function () {
      A.wmOn = !A.wmOn;
      if (A.wmOn && A.mode === 'off') {
        A.mode = 'on';
        syncSeg('#artMode', 'data-m', 'on');
        $('bgLayLabel').style.opacity = 1; $('artLay').style.opacity = 1;
        var exW = $('artLayExtra'); if (exW) exW.style.opacity = 1;
      }
      syncWmToggle(); syncCells(); renderArt(); save(); syncCenterCtl();
    });

    /* 中央水印专属控制：乐器 / 大小 / 淡化 / 水平垂直位置 */
    var cInstr = $('cInstr');
    Object.keys(INSTR).forEach(function (id) {
      var o = document.createElement('option');
      o.value = id; o.textContent = INSTR[id].n; cInstr.appendChild(o);
    });
    cInstr.addEventListener('change', function () {
      var w = curWm(); w.id = this.value;
      A.centerId = w.id;
      syncCells(); renderArt(); save(); syncCenterCtl(); pickFlash(w.id);
    });
    $('cSize').addEventListener('input', function () {
      curWm().s = Number(this.value);
      $('cSizeV').textContent = this.value + '%'; renderArt(); save();
    });
    $('cFade').addEventListener('input', function () {
      curWm().f = Number(this.value);
      $('cFadeV').textContent = this.value + '%'; renderArt(); save();
    });
    $('cRot').addEventListener('input', function () {
      curWm().r = Number(this.value);
      $('cRotV').textContent = this.value + '°'; renderArt(); save();
    });
    $('cX').addEventListener('input', function () {
      curWm().x = Number(this.value); $('cXV').textContent = this.value + '%'; renderArt(); save();
    });
    $('cY').addEventListener('input', function () {
      curWm().y = Number(this.value); $('cYV').textContent = this.value + '%'; renderArt(); save();
    });
    syncWmToggle();
    syncCenterCtl();
  }

  /* 切换标签页时，中央水印按当前页切换为各自配置（节拍器/调音器/吉他/钢琴四页独立） */
  document.querySelectorAll('.tab[data-page]').forEach(function (t) {
    t.addEventListener('click', function () {
      setTimeout(function () {
        if (A.mode !== 'on') return;
        /* 水印按页独立：切页后重绘当前页水印并回填面板；主体（随机/自由）为全局层，一并重绘无妨 */
        syncCells(); renderArt(); syncCenterCtl();
      }, 40);
    });
  });

  /* ---------- 抽屉开关 ---------- */
  var panel = $('diyPanel');
  function openPanel(v) {
    panel.classList.toggle('open', v);
  }
  var DOCK_KEY = 'gt_diy_dock_v1', GEOM_KEY = 'gt_diy_panel_geom_v1';
  function clearGeomInline() {
    panel.style.left = ''; panel.style.top = ''; panel.style.right = '';
    panel.style.width = ''; panel.style.height = '';
  }
  function applyDock(d, silent) {
    document.body.classList.toggle('diyLeft', d === 'left');
    document.querySelectorAll('#dockSeg button').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-dock') === d);
    });
    if (!silent) {
      /* 用户主动切换停靠：回到贴边全屏，清掉自由位置 */
      clearGeomInline();
      try { localStorage.removeItem(GEOM_KEY); } catch (e) {}
    }
    try { localStorage.setItem(DOCK_KEY, d); } catch (e) {}
  }
  document.querySelectorAll('#dockSeg button').forEach(function (b) {
    b.addEventListener('click', function () { applyDock(b.getAttribute('data-dock')); });
  });
  var dockSaved = 'right';
  try { dockSaved = localStorage.getItem(DOCK_KEY) || 'right'; } catch (e) {}
  applyDock(dockSaved, true);

  /* 面板自由拖动（拖标题栏，按钮除外） */
  var head = panel.querySelector('.diyHead'), drag = null;
  head.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button')) return;
    var r = panel.getBoundingClientRect();
    /* 全屏高面板开始拖动时先收进视口，避免底部拖出屏幕 */
    if (panel.offsetHeight >= window.innerHeight - 4) {
      panel.style.height = (window.innerHeight - 16) + 'px';
    }
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    panel.style.right = 'auto';
    try { head.setPointerCapture(e.pointerId); } catch (err) {}
  });
  head.addEventListener('pointermove', function (e) {
    if (!drag) return;
    var pw = panel.offsetWidth, ph = panel.offsetHeight;
    var maxX = Math.max(4, window.innerWidth - pw - 4);
    var maxY = Math.max(4, window.innerHeight - ph - 4);
    var x = Math.max(4, Math.min(e.clientX - drag.dx, maxX));
    var y = Math.max(4, Math.min(e.clientY - drag.dy, maxY));
    panel.style.left = x + 'px'; panel.style.top = y + 'px';
  });
  head.addEventListener('pointerup', function () {
    if (!drag) return;
    drag = null; saveGeom();
  });
  head.addEventListener('pointercancel', function () { drag = null; });

  /* 右下角缩放手柄 */
  var rg = $('diyResize'), rsz = null;
  rg.addEventListener('pointerdown', function (e) {
    e.preventDefault(); e.stopPropagation();
    var r = panel.getBoundingClientRect();
    rsz = { sx: e.clientX, sy: e.clientY, w: r.width, h: r.height };
    try { rg.setPointerCapture(e.pointerId); } catch (err) {}
  });
  rg.addEventListener('pointermove', function (e) {
    if (!rsz) return;
    var w = Math.max(300, Math.min(rsz.w + e.clientX - rsz.sx, window.innerWidth - 12));
    var h = Math.max(320, Math.min(rsz.h + e.clientY - rsz.sy, window.innerHeight - 8));
    panel.style.width = w + 'px'; panel.style.height = h + 'px';
  });
  rg.addEventListener('pointerup', function () { if (rsz) { rsz = null; saveGeom(); } });
  rg.addEventListener('pointercancel', function () { rsz = null; });

  function saveGeom() {
    var r = panel.getBoundingClientRect();
    try {
      localStorage.setItem(GEOM_KEY, JSON.stringify({
        x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height)
      }));
    } catch (e) {}
  }
  /* 恢复上次自由位置/尺寸 */
  try {
    var g = JSON.parse(localStorage.getItem(GEOM_KEY) || 'null');
    if (g && g.w) {
      var gw = Math.min(g.w, window.innerWidth - 8);
      var gh = Math.min(g.h, window.innerHeight - 8);
      var gx = Math.max(4, Math.min(g.x, window.innerWidth - gw - 4));
      var gy = Math.max(4, Math.min(g.y, window.innerHeight - gh - 4));
      panel.style.right = 'auto';
      panel.style.left = gx + 'px'; panel.style.top = gy + 'px';
      panel.style.width = gw + 'px'; panel.style.height = gh + 'px';
    }
  } catch (e) {}
  $('diyFab').addEventListener('click', function () {
    openPanel(!panel.classList.contains('open'));
  });
  $('diyClose').addEventListener('click', function () { setEdit(false); openPanel(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !e.target.isContentEditable) openPanel(false); });

  document.querySelectorAll('.dtab').forEach(function (t) {
    t.addEventListener('click', function () {
      var tab = t.getAttribute('data-tab');
      document.querySelectorAll('.dtab').forEach(function (x) { x.classList.toggle('on', x === t); });
      $('paneColor').hidden = tab !== 'color';
      $('paneArt').hidden = tab !== 'art';
    });
  });

  /* ---------- 自定义主标题（点击即改，本地保存） ---------- */
  (function () {
    var KEY = 'gt_app_title_v1', DEF = '吉他练习台', h = $('appTitle');
    function docTitle(name) {
      document.title = name ? (name + ' · 节拍器 / 调音器 / 跟弹练习')
                            : '吉他练习台 · 节拍器 / 调音器 / 跟弹练习';
    }
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) {}
    if (saved && saved.trim()) { h.textContent = saved.trim(); docTitle(saved.trim()); }
    function commit() {
      var v = (h.textContent || '').replace(/\s+/g, ' ').trim();
      if (!v) { h.textContent = DEF; v = DEF; }
      try { localStorage.setItem(KEY, v); } catch (e) {}
      docTitle(v);
    }
    h.addEventListener('blur', commit);
    h.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); h.blur(); }
      else if (e.key === 'Escape') { h.textContent = (saved && saved.trim()) ? saved.trim() : DEF; h.blur(); }
    });
    h.addEventListener('paste', function (e) {
      e.preventDefault();
      var t = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, t);
    });
  })();

  /* ---------- 启动 ---------- */
  buildColorPane();
  buildArtPane();
  bindDrag();
  setEdit(false);
  apply();
  if (A.autoRand) { startAutoRand(); } else { renderArt(); renderTune(); }
})();
