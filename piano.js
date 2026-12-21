/* ================== 钢琴模块（独立模块，可单独修改） ==================
 * 手动弹奏：键盘 1-7 = do re mi fa sol la si（C 大调白键）
 *           单独按 Shift = 升高一个八度；单独按 Ctrl = 降低一个八度（范围 C2-C6）
 * 跟弹练习：复刻吉他练习方式（严格模式弹对才进下一个音 / 节奏模式滚动判定），
 *           支持内置乐谱、打开本地乐谱、拖拽、编辑应用、听一遍、速度、节拍器、自动八度。
 * 乐谱格式（首调数字简谱，C 调白键）：
 *   1 2 3 4 5 6 7 中音；1' 高八度；5, 低八度；0 或 - 休止；1:0.5 表示时值 0.5 拍。
 *   也兼容固定音名：C4 D4 E4（含黑键时需自行用数字简谱移到 C 调）。
 * 对外 API：window.PIANO_API
 */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }

  var SOLFEGE = ['do', 're', 'mi', 'fa', 'sol', 'la', 'si'];
  var WHITE_SEMI = [0, 2, 4, 5, 7, 9, 11];
  var WHITE_NAME = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  /* 物理键盘只保留 1-7 = 当前八度 do~si；单独按 Shift / Ctrl 切换八度（见 initKeyboard） */
  var KEY_DIGITS = [['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Digit5', '5'], ['Digit6', '6'], ['Digit7', '7']];
  var KEY_MAP = {};
  KEY_DIGITS.forEach(function (kv, i) { KEY_MAP[kv[0]] = { deg: i + 1, label: kv[1] }; });
  /* 目标音 → 物理键提示：仅当前八度内的白键可直接按 1-7；跨八度提示先切音区 */
  function physKey(n) {
    if (!n || !n.deg || n.oct == null) return '';
    if (n.oct === octave && n.deg >= 1 && n.deg <= 7) return KEY_MAP['Digit' + n.deg].label;
    return '';
  }
  function keyHint(n) {
    var p = physKey(n);
    if (p) return '按 ' + p;
    if (n && n.oct != null && n.deg) return '切 C' + n.oct + ' 按 ' + n.deg;
    return n && n.deg ? '简谱 ' + n.deg : '音名';
  }
  var OCT_MIN = 2, OCT_MAX = 6;
  var STORE_KEY = 'gt_piano_v1';

  var octave = 4;
  var volume = 0.7;
  var ctx = null, master = null;

  /* ---------------- 本地记忆（音区 / 音量） ---------------- */
  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return {};
      var s = JSON.parse(raw);
      return (s && typeof s === 'object') ? s : {};
    } catch (e) { return {}; }
  }
  function saveState() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ octave: octave, volume: volume })); } catch (e) {}
  }

  /* ---------------- 音频 ---------------- */
  function ensureCtx() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = volume;
      /* 轻量压缩：平滑不同八度 / 多音叠加的响度差，避免低音显弱、高频过响 */
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 18; comp.ratio.value = 3;
      comp.attack.value = 0.003; comp.release.value = 0.25;
      master.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function midiForDegree(deg, oct) { return ((oct == null ? octave : oct) + 1) * 12 + WHITE_SEMI[deg - 1]; }
  /* 不同八度的感知响度 / 音色归一化：低频适度增益补偿、滤波下限抬高保证谐波，避免低音听起来像“音量小” */
  function voiceParams(midi, vel) {
    var freq = midiToFreq(midi);
    var comp = 1 + Math.max(0, (57 - midi)) * 0.006;   /* 低于 A3(57) 越多增益略增，最高约 +12% */
    var peak = Math.min(0.62, (vel == null ? 0.5 : vel) * comp);
    var filterFreq = Math.min(9000, Math.max(1100, freq * 6));
    return { freq: freq, peak: peak, filterFreq: filterFreq };
  }
  function midiName(m) { return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }

  function playMidi(midi, when, vel, dest) {
    var ac = ensureCtx();
    if (!ac) return;
    var now = (when && when > 0) ? when : ac.currentTime;
    var vp = voiceParams(midi, vel);
    var freq = vp.freq, peak = vp.peak;

    var noteGain = ac.createGain();
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);

    var filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = vp.filterFreq;
    filter.Q.value = 0.4;

    var parts = [[1, 'triangle', 1.0], [2, 'sine', 0.30], [3, 'sine', 0.13], [4, 'sine', 0.05]];
    parts.forEach(function (p) {
      var o = ac.createOscillator();
      o.type = p[1];
      o.frequency.value = freq * p[0];
      var g = ac.createGain();
      g.gain.value = p[2];
      o.connect(g); g.connect(noteGain);
      o.start(now); o.stop(now + 2.0);
      if (dest) demoOscs.push(o);
    });
    noteGain.connect(filter);
    filter.connect(dest || master);
  }

  /* ---------------- 长按持续音（note-on / note-off） ---------------- */
  var activeNotes = {};   /* midi -> {gain, oscs} */
  var mouseHeld = null;
  function noteOn(midi, vel) {
    var ac = ensureCtx();
    if (!ac) return;
    if (activeNotes[midi]) noteOff(midi, true);
    var now = ac.currentTime, vp = voiceParams(midi, vel);
    var freq = vp.freq, peak = vp.peak;
    var noteGain = ac.createGain();
    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.exponentialRampToValueAtTime(peak, now + 0.012);  /* 起音后保持，松开才淡出 */
    var filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = vp.filterFreq;
    filter.Q.value = 0.4;
    var parts = [[1, 'triangle', 1.0], [2, 'sine', 0.30], [3, 'sine', 0.13], [4, 'sine', 0.05]];
    var oscs = [];
    parts.forEach(function (p) {
      var o = ac.createOscillator();
      o.type = p[1]; o.frequency.value = freq * p[0];
      var g = ac.createGain(); g.gain.value = p[2];
      o.connect(g); g.connect(noteGain); o.start(now); oscs.push(o);
    });
    noteGain.connect(filter); filter.connect(master);
    activeNotes[midi] = { gain: noteGain, oscs: oscs };
  }
  function noteOff(midi, immediate) {
    var n = activeNotes[midi];
    if (!n) return;
    var ac = ctx, t = ac ? ac.currentTime : 0;
    try {
      n.gain.gain.cancelScheduledValues(t);
      n.gain.gain.setValueAtTime(Math.max(0.0001, n.gain.gain.value), t);
      n.gain.gain.exponentialRampToValueAtTime(0.0001, t + (immediate ? 0.05 : 0.28));
      n.oscs.forEach(function (o) { try { o.stop(t + (immediate ? 0.07 : 0.32)); } catch (e) {} });
    } catch (e) {}
    delete activeNotes[midi];
  }
  function releaseAllNotes() { Object.keys(activeNotes).forEach(function (m) { noteOff(Number(m)); }); }

  var flashTimers = {};
  function flashMidi(midi, hold) {
    var key = document.querySelector('.pkey[data-midi="' + midi + '"]');
    if (!key) return;
    key.classList.add('active');
    if (hold) return;   /* 长按：高亮保持到松开 */
    var tk = 'm' + midi;
    if (flashTimers[tk]) clearTimeout(flashTimers[tk]);
    flashTimers[tk] = setTimeout(function () { key.classList.remove('active'); }, 220);
  }
  function unflashMidi(midi) {
    var key = document.querySelector('.pkey[data-midi="' + midi + '"]');
    if (key) key.classList.remove('active');
  }
  function playMidiKey(midi, oct, deg, hold) {
    if (hold === false) { playMidi(midi, 0, 0.5); flashMidi(midi); }
    else { noteOn(midi, 0.5); flashMidi(midi, true); }
    var nm = midiName(midi);
    var nowEl = $('pianoNow');
    if (nowEl) nowEl.textContent = nm + (deg ? ' · ' + SOLFEGE[deg - 1] : '');
    var hint = $('pianoHint');
    if (hint) hint.textContent = '已弹 ' + nm;
    practiceOnKey(deg, oct, midi);
  }
  function releaseMidiKey(midi) { noteOff(midi); unflashMidi(midi); }
  function playNote(deg, oct, acc, hold) {
    var useOct = (oct == null ? octave : oct);
    var midi = midiForDegree(deg, useOct) + (acc ? 1 : 0);
    var pc = ((midi % 12) + 12) % 12;
    if (acc && [1, 3, 6, 8, 10].indexOf(pc) < 0) return null; /* E# / B# 没有黑键 */
    playMidiKey(midi, useOct, deg, hold);
    return midi;
  }

  /* ---------------- 八度切换 ---------------- */
  function setOctave(o, save) {
    if (o < OCT_MIN || o > OCT_MAX) return;
    octave = o;
    if (save !== false) saveState();
    refreshOctaveUI();
  }
  function shiftOctave(d) {
    var next = Math.max(OCT_MIN, Math.min(OCT_MAX, octave + d));
    if (next === octave) {
      var h = $('pianoHint');
      if (h) h.textContent = d > 0 ? '已是最高音区 C' + OCT_MAX + '，再按 Shift 也不会更高' : '已是最低音区 C' + OCT_MIN + '，再按 Ctrl 也不会更低';
      return;
    }
    setOctave(next, true);
  }
  /* 切八度后重建屏幕琴键、同步音区标签与练习目标高亮 */
  function refreshOctaveUI() {
    buildKeys();
    var tag = $('pianoOctLabel');
    if (tag) tag.textContent = 'C' + octave;
    var km = $('kmOctTag');
    if (km) km.textContent = 'C' + octave;
    updateTargetUI();
  }

  /* ---------------- 琴键 UI ---------------- */
  /* 每组黑键位于第 after 个白键之后：C# D# F# G# A# */
  var BLACK_AFTER = [0, 1, 3, 4, 5];
  function buildKeys() {
    var wrap = $('pianoKeys');
    if (!wrap) return;
    wrap.innerHTML = '';
    /* 只渲染当前八度一组：7 白键 + 5 黑键；Shift/Ctrl 切八度后整体重建 */
    var rowEl = document.createElement('div');
    rowEl.className = 'pianoRow';
    rowEl.dataset.oct = octave;
    var lab = document.createElement('div');
    lab.className = 'pianoRowLabel';
    lab.innerHTML = 'C' + octave + '<small>音区</small>';
    rowEl.appendChild(lab);

    var white = document.createElement('div');
    white.className = 'pianoWhite';
    KEY_DIGITS.forEach(function (kv, i) {
      var deg = i + 1;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'pkey white';
      b.dataset.deg = deg;
      b.dataset.oct = octave;
      b.dataset.midi = midiForDegree(deg, octave);
      b.setAttribute('aria-label', 'C' + octave + ' ' + WHITE_NAME[deg - 1]);
      b.innerHTML =
        '<span class="pkKey">' + kv[1] + '</span>' +
        '<span class="pkNum">' + deg + '</span>' +
        '<span class="pkName">' + WHITE_NAME[deg - 1] + octave + '</span>' +
        '<span class="pkSol">' + SOLFEGE[deg - 1] + '</span>';
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        mouseHeld = Number(this.dataset.midi);
        playMidiKey(mouseHeld, Number(this.dataset.oct), Number(this.dataset.deg), true);
      });
      white.appendChild(b);
    });

    BLACK_AFTER.forEach(function (after) {
      var deg = after + 1;
      var midi = midiForDegree(deg, octave) + 1;
      var bk = document.createElement('button');
      bk.type = 'button';
      bk.className = 'pkey black';
      bk.dataset.oct = octave;
      bk.dataset.midi = midi;
      bk.style.left = ((after + 1) * 100 / 7) + '%';
      bk.setAttribute('aria-label', midiName(midi));
      bk.innerHTML = '<span class="pkName">' + midiName(midi) + '</span>';
      bk.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        mouseHeld = Number(this.dataset.midi);
        playMidiKey(mouseHeld, Number(this.dataset.oct), null, true);
      });
      white.appendChild(bk);
    });

    rowEl.appendChild(white);
    wrap.appendChild(rowEl);
    /* 鼠标 / 触摸按住持续发声，松开即淡出；只绑定一次，避免切八度重建时重复监听 */
    if (!wrap._boundUp) {
      wrap._boundUp = true;
      window.addEventListener('pointerup', function () {
        if (mouseHeld != null) { releaseMidiKey(mouseHeld); mouseHeld = null; }
      });
      window.addEventListener('pointercancel', function () {
        if (mouseHeld != null) { releaseMidiKey(mouseHeld); mouseHeld = null; }
      });
    }
  }

  /* ---------------- 乐谱解析 ---------------- */
  function nameToMidi(tok) {
    var m = /^([A-G])([#b]?)(-?\d)$/.exec(tok);
    if (!m) return null;
    var base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
    var acc = m[2] === '#' ? 1 : (m[2] === 'b' ? -1 : 0);
    var oct = parseInt(m[3], 10);
    return (oct + 1) * 12 + base + acc;
  }

  function parseScore(text) {
    var sc = { title: '自定义乐谱', bpm: 80, notes: [], totalBeats: 0 };
    var tokens = [];
    text.split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line) return;
      if (line.charAt(0) === '@') {
        var mm = /^@(\w+)\s*(.*)$/.exec(line);
        if (mm) {
          var k = mm[1].toLowerCase(), v = mm[2].trim();
          if (k === 'bpm') sc.bpm = Math.max(40, Math.min(180, parseInt(v, 10) || 80));
          else if (k === 'title') sc.title = v;
        }
        return;
      }
      if (line.charAt(0) === '#') {
        if (sc.title === '自定义乐谱') sc.title = line.replace(/^#+\s*/, '');
        return;
      }
      line.split(/[\s|]+/).filter(Boolean).forEach(function (t) { tokens.push(t); });
    });

    var beat = 0;
    tokens.forEach(function (tok) {
      var dur = 1;
      var dm = /^(.+?):([\d.]+)$/.exec(tok);
      if (dm) { dur = Math.max(0.0625, parseFloat(dm[2]) || 1); tok = dm[1]; }
      if (tok === '0' || tok === '-') { beat += dur; return; }

      var midi = null, deg = null;
      var nm = /^([1-7])(['’,]*)$/.exec(tok);
      if (nm) {
        deg = parseInt(nm[1], 10);
        var marks = nm[2] || '';
        var up = (marks.match(/'/g) || []).length;
        var down = (marks.match(/,/g) || []).length;
        midi = 60 + WHITE_SEMI[deg - 1] + 12 * (up - down);
      } else {
        midi = nameToMidi(tok);
      }
      if (midi !== null) {
        sc.notes.push({
          midi: midi, deg: deg, oct: Math.floor(midi / 12) - 1,
          name: midiName(midi), dur: dur, beat: beat,
          t: 0, done: false, state: ''
        });
      }
      beat += dur;
    });
    sc.totalBeats = beat;
    return sc;
  }

  /* ---------------- 内置乐谱（入门简化主旋律 · 首调 C 调） ---------------- */
  var PIANO_SONGS = {
    '送别（C调简化）': [
      '# 送别 · 入门简化主旋律（C调首调）', '@bpm 72',
      '5 3 5 1\' 6 1\' 5 -',
      '5 3 5 1\' 7 6 1\' 6 5 -',
      '1 2 3 5 6 5 3 2 1 -',
      '5 3 5 1\' 6 1\' 5 -',
      '5 3 5 1\' 7 6 1\' 6 5 -',
      '1 2 3 5 6 5 3 2 1 -'
    ].join('\n'),
    '千与千寻 Always with Me（C调简化）': [
      '# 千与千寻 · Always with Me 简化主旋律（C调首调）', '@bpm 96',
      '1 2 3 1 5 3 2 5 2 1 6, 3 1 7,',
      '7, 6, 7, 1 2 5, 1 2 3 4 4 3 2 1',
      '2 1 2 3 1 5 3 2 5 2 2 1 6,',
      '6, 7, 1 5, 5, 6, 7, 1 2 5, 1 1 2 4 4 3 2 1 1 -'
    ].join('\n'),
    '成都（C调简化）': [
      '# 成都 · 入门简化主旋律（C调首调，节奏简化）', '@bpm 76',
      '3 5 5 5 3 5 6 6 3 2 1 5 6 1 2 3 2',
      '3 3 3 5 5 3 5 6 6 3 2 1 5 6 1 2 3 2 1 -',
      '1 2 3 5 3 3 3 6 1 1 2 1 6 5 5 5',
      '1 2 3 6 3 5 5 3 2 1 1 2 5 2 2 3',
      '5 5 5 3 5 6 6 3 2 1 5 2 3 2 1 1 -'
    ].join('\n'),
    '平凡之路（主歌简化片段）': [
      '# 平凡之路 · 主歌简化片段（C调首调，非完整原谱）', '@bpm 80',
      '0 3 3 5 5 5 1 2 3 3 3 0 0 0',
      '0 3 3 5 5 5 5 5 4 4 3 3 0 0',
      '0 3 3 5 5 1 2 3 3 0 0 0',
      '0 3 3 1 3 3 4 4 3 1 0 0'
    ].join('\n'),
    '荒 · 郑鱼（副歌简化片段）': [
      '# 荒（郑鱼）· 副歌简化片段（C调首调，非完整原谱）', '@bpm 88',
      '5, 3 2 1 7, 5, 5, 3 5 5 5 5 5',
      '5, 3 2 1 7, 5, 5, 5 5 5 2 3 5,',
      '5, 5, 5 3 2 3 5, 5, 5 5 5 2 4 3',
      '3 2 3 1 1 7, 5, 5, 5 5 2 3 4 3',
      '3 2 3 1 1 7, 5, 5 3 2 3 5, 5 -'
    ].join('\n')
  };

  var score = { title: '', bpm: 80, notes: [], totalBeats: 0, text: '' };

  /* ---------------- 练习状态 ---------------- */
  var prac = {
    on: false, strict: true, idx: 0, hit: 0, judged: 0, combo: 0, maxCombo: 0,
    raf: 0, t0: 0, beat: 0, end: 0, nextClick: 0, beatCount: 0,
    missIdx: 0, visStart: 0, manualOct: null
  };
  var lanePool = [];
  var demoOn = false, demoTimer = null, demoBus = null, demoOscs = [];

  function buildLanePool() {
    var lane = $('pianoLane');
    if (!lane || lanePool.length) return;
    for (var i = 0; i < 16; i++) {
      var el = document.createElement('div');
      el.className = 'nbox';
      el.style.display = 'none';
      lane.appendChild(el);
      lanePool.push(el);
    }
  }

  function loadScoreText(text, name) {
    score = parseScore(text);
    score.text = text;
    if (name) score.title = name;
    var ta = $('pianoScoreText');
    if (ta) ta.value = text;
    var psv = $('pianoScoreView');
    if (psv) psv.textContent = text;
    stopPractice(true);
    updateTargetUI();
    var stat = $('pianoPracStat');
    if (stat) stat.textContent = '已载入「' + score.title + '」· ' + score.notes.length + ' 个音 · ' + score.bpm + ' BPM';
  }

  function buildSongSelect() {
    var sel = $('pianoSongSel');
    if (!sel) return;
    sel.innerHTML = '';
    Object.keys(PIANO_SONGS).forEach(function (k) {
      var o = document.createElement('option');
      o.value = k; o.textContent = k;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      var k = this.value;
      if (PIANO_SONGS[k]) loadScoreText(PIANO_SONGS[k], k);
    });
  }

  /* ---------------- 文件导入 / 拖拽 / 应用 ---------------- */
  function initFileImport() {
    var btn = $('pianoOpenBtn'), input = $('pianoFileInput');
    if (btn && input) {
      btn.addEventListener('click', function () { input.click(); });
      input.addEventListener('change', function () {
        var f = this.files && this.files[0];
        if (!f) return;
        var r = new FileReader();
        r.onload = function () { loadScoreText(String(r.result || ''), f.name); };
        r.readAsText(f, 'utf-8');
        this.value = '';
      });
    }
  }
  function initDrop() {
    var dz = $('pianoDropZone');
    if (!dz) return;
    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('over'); });
    });
    dz.addEventListener('drop', function (e) {
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () { loadScoreText(String(r.result || ''), f.name); };
      r.readAsText(f, 'utf-8');
    });
  }
  function initApply() {
    var btn = $('pianoApplyBtn'), ta = $('pianoScoreText');
    if (btn && ta) btn.addEventListener('click', function () { loadScoreText(ta.value, '自定义乐谱'); });
  }

  /* ---------------- 练习控制 ---------------- */
  function flashJudge(txt, cls) {
    var j = $('pianoJudge');
    if (!j) return;
    j.textContent = txt;
    j.className = cls || '';
  }

  function updateProgress() {
    var bar = $('pianoProgBar');
    var stat = $('pianoPracStat');
    var total = score.notes.length;
    if (prac.strict) {
      if (bar) bar.style.width = (total ? prac.idx / total * 100 : 0) + '%';
      if (stat) stat.textContent = '严格模式　已弹对 ' + prac.idx + '/' + total + '　' + (total ? Math.round(prac.idx / total * 100) : 0) + '%';
    } else {
      var acc = prac.judged ? Math.round(prac.hit / prac.judged * 100) : 0;
      if (stat) stat.textContent = '命中 ' + prac.hit + '/' + total + '　连击 ' + prac.combo + '　准确率 ' + acc + '%';
    }
  }

  function updateTargetUI() {
    var t = $('pianoTargetNote'), n = $('pianoNextNote');
    var keys = document.querySelectorAll('#pianoKeys .pkey');
    keys.forEach(function (k) { k.classList.remove('target'); });
    if (!prac.on || !score.notes.length) {
      if (t) t.textContent = '—';
      if (n) n.textContent = '—';
      return;
    }
    if (prac.strict) {
      var cur = score.notes[prac.idx];
      if (!cur) { if (t) t.textContent = '完成'; return; }
      if (t) t.textContent = cur.name + (cur.deg ? '（' + keyHint(cur) + '）' : '');
      var nx = score.notes[prac.idx + 1];
      if (n) n.textContent = nx ? nx.name : '—';
      if (cur.midi != null) {
        var k = document.querySelector('.pkey[data-midi="' + cur.midi + '"]');
        if (k) k.classList.add('target');
      }
    } else {
      if (t) t.textContent = '跟着黄线弹';
      if (n) n.textContent = '—';
    }
  }

  function startPractice() {
    ensureCtx();
    if (!score.notes.length) { alert('这首谱子里没有可弹的音。'); return; }
    if (demoOn) stopDemo();
    stopPractice(true);
    prac.manualOct = octave;
    score.notes.forEach(function (x) { x.done = false; x.state = ''; });
    prac.on = true;
    prac.strict = $('pianoStrictChk').checked;
    prac.idx = 0; prac.hit = 0; prac.judged = 0; prac.combo = 0; prac.maxCombo = 0;
    var btn = $('pianoBtnPractice');
    if (btn) { btn.textContent = '■ 结束'; btn.classList.add('playing'); }
    var hint = $('pianoLaneHint');
    if (hint) hint.style.display = 'none';
    var cd = $('pianoCountdown');
    if (cd) cd.textContent = '';

    if (prac.strict) {
      updateTargetUI();
      updateProgress();
      flashJudge('弹对才进下一个音', 'muted');
      prac.raf = requestAnimationFrame(frame);
      return;
    }

    var beat = 60 / score.bpm;
    prac.beat = beat;
    var start = ctx.currentTime + 0.35 + beat * 4;
    score.notes.forEach(function (x) { x.t = start + x.beat * beat; });
    prac.t0 = start;
    prac.end = start + score.totalBeats * beat + beat;
    prac.nextClick = start - 0.35;
    prac.beatCount = 0;
    prac.missIdx = 0; prac.visStart = 0;
    updateTargetUI();
    flashJudge('准备…', 'muted');
    prac.raf = requestAnimationFrame(frame);
  }

  function stopPractice(keepSound) {
    var wasOn = prac.on;
    prac.on = false;
    if (prac.raf) cancelAnimationFrame(prac.raf);
    prac.raf = 0;
    var btn = $('pianoBtnPractice');
    if (btn) { btn.textContent = '▶ 开始跟弹'; btn.classList.remove('playing'); }
    var hint = $('pianoLaneHint');
    if (hint) hint.style.display = 'flex';
    var cd = $('pianoCountdown');
    if (cd) cd.textContent = '';
    if (!keepSound) {
      var t = $('pianoTargetNote'), n = $('pianoNextNote');
      if (t) t.textContent = '—';
      if (n) n.textContent = '—';
      document.querySelectorAll('#pianoKeys .pkey').forEach(function (k) { k.classList.remove('target'); });
      var j = $('pianoJudge');
      if (j) { j.textContent = '—'; j.className = ''; }
      var st = $('pianoPracStat');
      if (st) st.textContent = '未开始';
      var pb = $('pianoProgBar');
      if (pb) pb.style.width = '0%';
    }
    lanePool.forEach(function (el) { el.style.display = 'none'; });
    if (wasOn && prac.manualOct != null) setOctave(prac.manualOct, false);
  }

  function clickAt(when, accent) {
    var ac = ensureCtx();
    if (!ac) return;
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = accent ? 1500 : 1000;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(accent ? 0.22 : 0.12, when + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
    o.connect(g); g.connect(master);
    o.start(when); o.stop(when + 0.08);
  }

  function frame() {
    if (!prac.on) return;
    var lane = $('pianoLane');
    var W = lane ? (lane.clientWidth || 800) : 800;
    var hitX = W * 0.2, pps = (W * 0.74) / 4;

    if (prac.strict) {
      var k = 0;
      for (var j = prac.idx; j < score.notes.length && k < lanePool.length; j++) {
        var nn = score.notes[j], el = lanePool[k++];
        el.style.display = 'block';
        el.style.left = (hitX + (j - prac.idx) * 108) + 'px';
        if (el._note !== nn) {
          el._note = nn;
          el.innerHTML = '<span class="nm">' + nn.name + '</span><span class="sub">' + (nn.deg ? keyHint(nn) : '音名') + '</span>';
        }
        el.className = 'nbox' + (j === prac.idx ? ' now' : '');
      }
      for (; k < lanePool.length; k++) lanePool[k].style.display = 'none';
      prac.raf = requestAnimationFrame(frame);
      return;
    }

    var now = ctx.currentTime;
    var i = prac.visStart;
    while (i < score.notes.length && score.notes[i].t < now - 1.5) i++;
    prac.visStart = i;
    var k2 = 0;
    for (var j2 = i; j2 < score.notes.length && k2 < lanePool.length; j2++) {
      var n2 = score.notes[j2], dt = n2.t - now;
      if (dt > 4.2) break;
      var e2 = lanePool[k2++];
      e2.style.display = 'block';
      e2.style.left = (hitX + dt * pps) + 'px';
      if (e2._note !== n2) {
        e2._note = n2;
        e2.innerHTML = '<span class="nm">' + n2.name + '</span><span class="sub">' + (n2.deg ? keyHint(n2) : '') + '</span>';
      }
      e2.className = 'nbox' + (n2.state ? ' ' + n2.state : '') + ((!n2.done && dt > -0.12 && dt < 0.14) ? ' now' : '');
    }
    for (; k2 < lanePool.length; k2++) lanePool[k2].style.display = 'none';

    if ($('pianoMetroChk').checked) {
      while (prac.nextClick < now + 0.16) {
        clickAt(prac.nextClick, prac.beatCount % 4 === 0);
        prac.beatCount++;
        prac.nextClick += prac.beat;
      }
    }
    for (var mi = prac.missIdx; mi < score.notes.length; mi++) {
      var mn = score.notes[mi];
      if (mn.t > now + 0.5) break;
      if (!mn.done && now - mn.t > 0.32) judge(mn, null);
    }
    while (prac.missIdx < score.notes.length && score.notes[prac.missIdx].done) prac.missIdx++;

    var rel = now - prac.t0;
    var cd = prac.t0 - now;
    var cdEl = $('pianoCountdown');
    if (cdEl) cdEl.textContent = cd > 0 ? '预备 ' + Math.max(1, Math.ceil(cd / prac.beat)) : '';
    var bar = $('pianoProgBar');
    if (bar) bar.style.width = Math.min(100, Math.max(0, rel) / (score.totalBeats * prac.beat) * 100) + '%';
    updateProgress();
    if (now > prac.end) {
      flashJudge('完成 · 命中 ' + prac.hit + '/' + score.notes.length, 'perfect');
      stopPractice(true);
      return;
    }
    prac.raf = requestAnimationFrame(frame);
  }

  function judge(n, off) {
    n.done = true;
    prac.judged++;
    if (off === null) {
      n.state = 'bad'; prac.combo = 0;
      flashJudge('漏音', 'bad');
      updateProgress();
      return;
    }
    var a = Math.abs(off);
    if (a > 0.26) {
      n.state = 'bad'; prac.combo = 0;
      flashJudge(off > 0 ? '偏晚' : '偏早', 'bad');
      updateProgress();
      return;
    }
    prac.hit++; prac.combo++;
    if (prac.combo > prac.maxCombo) prac.maxCombo = prac.combo;
    n.state = 'ok';
    flashJudge((a <= 0.09 ? '完美' : (a <= 0.16 ? '很好' : '跟上')) + ' ' + (off >= 0 ? '+' : '') + (off * 1000).toFixed(0) + 'ms', 'perfect');
    updateProgress();
  }

  function practiceOnKey(deg, oct, midi) {
    if (!prac.on) return;
    if (prac.strict) {
      var n = score.notes[prac.idx];
      if (!n) return;
      if (midi === n.midi) {
        n.done = true; n.state = 'ok';
        prac.idx++; prac.hit++; prac.judged++; prac.combo++;
        flashJudge('✔ ' + n.name + (n.deg ? ' · ' + keyHint(n) : ''), 'good');
        updateTargetUI();
        updateProgress();
        if (prac.idx >= score.notes.length) {
          var bar = $('pianoProgBar');
          if (bar) bar.style.width = '100%';
          flashJudge('弹完了 · ' + score.notes.length + ' 个音全对', 'perfect');
          stopPractice(true);
        }
      } else {
        /* 自由弹奏优先：非目标音照常发声，不判错、不清连击、不推进进度 */
        flashJudge('自由弹奏中 · 目标 ' + n.name + (n.deg ? '（' + keyHint(n) + '）' : ''), 'muted');
      }
      return;
    }
    var now = ctx.currentTime;
    var best = null, bd = 1e9;
    for (var i = 0; i < score.notes.length; i++) {
      var x = score.notes[i];
      if (x.done) continue;
      if (x.t > now + 0.35) break;
      var d = Math.abs(x.t - now);
      if (d < bd) { bd = d; best = x; }
    }
    /* 不在判定窗口：视为自由弹奏，静默不统计 */
    if (!best || bd > 0.26) return;
    /* 窗口内但音高不符：同样按自由弹奏处理，不判错、不消耗该音符（超时由漏音逻辑处理） */
    if (best.midi !== midi) return;
    judge(best, now - best.t);
  }

  /* ---------------- 听一遍 ---------------- */
  function stopDemo() {
    demoOn = false;
    if (demoTimer) { clearTimeout(demoTimer); demoTimer = null; }
    var ac = ctx;
    if (ac) {
      var t = ac.currentTime;
      demoOscs.forEach(function (o) { try { o.stop(t + 0.02); } catch (e) {} });
      demoOscs = [];
      if (demoBus) {
        try {
          demoBus.gain.cancelScheduledValues(t);
          demoBus.gain.setTargetAtTime(0, t, 0.01);
          var bus = demoBus;
          setTimeout(function () { try { bus.disconnect(); } catch (e) {} }, 150);
        } catch (e) {}
        demoBus = null;
      }
    }
    var btn = $('pianoBtnDemo');
    if (btn) btn.textContent = '🔊 先听一遍';
  }
  function demoPlay() {
    ensureCtx();
    if (demoOn) { stopDemo(); return; }
    if (!score.notes.length) { alert('这首谱子里没有可播放的音。'); return; }
    stopPractice(false);
    demoOn = true;
    demoOscs = [];
    demoBus = ctx.createGain();
    demoBus.gain.value = 1;
    demoBus.connect(master);
    var beat = 60 / score.bpm;
    var start = ctx.currentTime + 0.3;
    score.notes.forEach(function (n) { playMidi(n.midi, start + n.beat * beat, 0.6, demoBus); });
    var btn = $('pianoBtnDemo');
    if (btn) btn.textContent = '⏹ 停止播放';
    demoTimer = setTimeout(stopDemo, (score.totalBeats * beat + 1) * 1000);
  }

  /* ---------------- 键盘：三排固定映射 QWERTYU / 1-7 / F1-F7 ---------------- */
  var heldKeys = {};
  function initKeyboard() {
    window.addEventListener('keydown', function (e) {
      var page = $('page-piano');
      if (!page || !page.classList.contains('on')) return;
      var tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
      if (tag === 'input' && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
      if (e.repeat) return;
      /* 单独按 Shift / Ctrl 切换八度（点按一次切一档，按住不重复）；不再把 Shift 当升半音 */
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') { e.preventDefault(); shiftOctave(+1); return; }
      if (e.code === 'ControlLeft' || e.code === 'ControlRight') { e.preventDefault(); shiftOctave(-1); return; }
      var map = KEY_MAP[e.code];
      if (map) {
        e.preventDefault();
        var midi = playNote(map.deg, octave, false, true);
        if (midi != null) heldKeys[e.code] = midi;
      }
    });
    window.addEventListener('keyup', function (e) {
      var midi = heldKeys[e.code];
      if (midi != null) { releaseMidiKey(midi); delete heldKeys[e.code]; }
    });
    /* 切窗 / 失焦时释放所有按住的音，避免长鸣 */
    window.addEventListener('blur', releaseAllNotes);
  }

  /* ---------------- 初始化 ---------------- */
  function init() {
    var saved = loadState();
    if (saved.octave >= OCT_MIN && saved.octave <= OCT_MAX) octave = saved.octave;
    if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) volume = saved.volume;
    var vol = $('pianoVol');
    if (vol) vol.value = Math.round(volume * 100);

    refreshOctaveUI();

    if (vol) vol.addEventListener('input', function () {
      volume = Number(vol.value) / 100;
      if (master && ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02);
      saveState();
    });

    initKeyboard();
    buildSongSelect();
    initFileImport();
    initDrop();
    initApply();
    buildLanePool();

    var first = Object.keys(PIANO_SONGS)[0];
    loadScoreText(PIANO_SONGS[first], first);

    var pb = $('pianoBtnPractice');
    if (pb) pb.addEventListener('click', function () { prac.on ? stopPractice(false) : startPractice(); });
    var db = $('pianoBtnDemo');
    if (db) db.addEventListener('click', demoPlay);
    var bpm = $('pianoBpm');
    if (bpm) bpm.addEventListener('change', function () {
      var v = Math.max(40, Math.min(180, parseInt(bpm.value, 10) || score.bpm));
      score.bpm = v; bpm.value = v;
    });
  }

  window.PIANO_API = {
    version: '1.8.0',
    play: function (deg, oct) { if (deg >= 1 && deg <= 7) playNote(deg, oct, false, false); },
    setOctave: function (o) { setOctave(o, true); },
    getOctave: function () { return octave; },
    startPractice: startPractice,
    stopPractice: function () { stopPractice(false); },
    loadScore: function (text, name) { loadScoreText(text, name); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
