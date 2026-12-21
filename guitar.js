(function () {
  'use strict';

  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  /* ================= 基础乐理 ================= */
  var TUNING = [40, 45, 50, 55, 59, 64];      // 6→1 弦 MIDI：E2 A2 D3 G3 B3 E4
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  var capo = 0;
  var octShift = 0;              // 单音谱整体移八度：0 或 -1
  var lastText = '';
  var manualChord = true;          // 左手自己按和弦（关掉则程序自动换）

  function noteName(midi) {
    return NAMES[((midi % 12) + 12) % 12] + (Math.floor(midi / 12) - 1);
  }
  function freqOf(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  function nameToMidi(s) {
    var m = /^([A-G])(#|b)?(-?\d+)$/.exec(String(s).trim());
    if (!m) return null;
    var v = NAMES.indexOf(m[1]);
    if (v < 0) return null;
    if (m[2] === '#') v += 1;
    if (m[2] === 'b') v -= 1;
    return (parseInt(m[3], 10) + 1) * 12 + v;
  }
  /* 把一个音高映射到最省力的把位（品数优先，其次用细弦） */
  function mapPos(midi) {
    var best = null;
    for (var s = 0; s < 6; s++) {
      var f = midi - TUNING[s];
      if (f < 0 || f > 7) continue;
      if (!best || f < best.f || (f === best.f && s < best.s)) best = { s: s, f: f };
    }
    return best;
  }
  function stringLabel(s) { return (6 - s) + '弦'; }
  /* 分解和弦时左手已按住和弦，右手只管弦；单音才需要报品 */
  function posText(n) {
    if (n.chord) return stringLabel(n.s);                    // 左手按着和弦：只说拨哪根弦
    return stringLabel(n.s) + (n.f === 0 ? ' 空弦' : ' ' + n.f + ' 品');
  }

  /* ================= 和弦库 ================= */
  var CHORDS = [
    { n: 'C',  f: [null, 3, 2, 0, 1, 0], g: [null, 3, 2, null, 1, null] },
    { n: 'G',  f: [3, 2, 0, 0, 0, 3],    g: [3, 2, null, null, null, 4] },
    { n: 'D',  f: [null, null, 0, 2, 3, 2], g: [null, null, null, 1, 3, 2] },
    { n: 'A',  f: [null, 0, 2, 2, 2, 0], g: [null, null, 1, 2, 3, null] },
    { n: 'E',  f: [0, 2, 2, 1, 0, 0],    g: [null, 2, 3, 1, null, null] },
    { n: 'Am', f: [null, 0, 2, 2, 1, 0], g: [null, null, 2, 3, 1, null] },
    { n: 'Em', f: [0, 2, 2, 0, 0, 0],    g: [null, 2, 3, null, null, null] },
    { n: 'Dm', f: [null, null, 0, 2, 3, 1], g: [null, null, null, 2, 3, 1] },
    { n: 'F',  f: [1, 3, 3, 2, 1, 1],    g: [1, 3, 4, 2, 1, 1], barre: 1 }
  ];
  function findChord(name) {
    var key = String(name).replace(/\/.*$/, '').trim();
    for (var i = 0; i < CHORDS.length; i++) if (CHORDS[i].n === key) return CHORDS[i];
    return null;
  }

  /* ================= 音频：Karplus-Strong 拨弦 ================= */
  var ctx = null, master = null, active = [];

  function ensureAudio() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.9;
      var hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 62;
      var b1 = ctx.createBiquadFilter(); b1.type = 'peaking'; b1.frequency.value = 200; b1.Q.value = 0.8; b1.gain.value = 2.6;
      var b2 = ctx.createBiquadFilter(); b2.type = 'peaking'; b2.frequency.value = 900; b2.Q.value = 1.1; b2.gain.value = -2;
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -15; comp.knee.value = 22; comp.ratio.value = 5;
      comp.attack.value = 0.004; comp.release.value = 0.22;
      master.connect(hp); hp.connect(b1); b1.connect(b2); b2.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function pluckBuffer(freq, vel, dur) {
    var sr = ctx.sampleRate, len = Math.floor(sr * dur);
    var buf = ctx.createBuffer(1, len, sr), out = buf.getChannelData(0);
    var T = sr / freq, N = Math.floor(T), frac = T - N;
    var combLen = Math.max(2, Math.round(N * 0.16));
    var exc = new Float32Array(N), comb = new Float32Array(combLen);
    var lp = 0, ptr = 0, tone = 0.26 + vel * 0.46;
    for (var i = 0; i < N; i++) {
      var noise = Math.random() * 2 - 1;
      lp += (noise - lp) * tone;
      var delayed = comb[ptr]; comb[ptr] = lp; ptr = (ptr + 1) % combLen;
      exc[i] = lp - delayed * 0.85;
    }
    var total = len + N + 2, y = new Float32Array(total);
    for (var j = 0; j < N; j++) y[j] = exc[j];
    var g = Math.pow(0.05, 1 / Math.max(1, freq * dur));
    var damp = 0.04 + (1 - vel) * 0.12, lpState = 0;
    for (var n = N; n < total; n++) {
      var a = y[n - N], b = (n - N - 1 >= 0) ? y[n - N - 1] : 0;
      var d = a * (1 - frac) + b * frac;
      lpState = d * (1 - damp) + lpState * damp;
      y[n] = lpState * g;
    }
    var peak = 0;
    for (var k = 0; k < len; k++) { var v = Math.abs(y[k]); if (v > peak) peak = v; }
    var norm = peak > 1e-6 ? 1 / peak : 1;
    for (var m = 0; m < len; m++) {
      var t = m / sr;
      var fin = t < 0.0012 ? t / 0.0012 : 1;
      var fout = Math.min(1, (dur - t) / 0.12);
      out[m] = y[m] * norm * fin * (fout > 0 ? fout : 0) * vel;
    }
    return buf;
  }

  function pluck(s, fret, when, vel, dir) {
    ensureAudio();
    if (fret === null || fret === undefined) return;
    vel = Math.max(0.08, Math.min(1, vel || 0.75));
    var midi = TUNING[s] + fret + capo;
    var buf = pluckBuffer(freqOf(midi), vel, 3.0);
    var src = ctx.createBufferSource(); src.buffer = buf;
    var gain = ctx.createGain(); gain.gain.value = 0.55;
    src.connect(gain); gain.connect(master);
    var t = Math.max(ctx.currentTime + 0.001, when || 0);
    src.start(t);
    var rec = { src: src, g: gain };
    active.push(rec);
    src.onended = function () { var i = active.indexOf(rec); if (i >= 0) active.splice(i, 1); };
    var delay = Math.max(0, (t - ctx.currentTime) * 1000);
    var gen = vibGen;
    setTimeout(function () {
      if (gen !== vibGen) return;          // 已经停止，别再点亮振动
      vib[s].a = 3 + vel * 10; vib[s].t = performance.now(); vib[s].dir = dir || 1;
      var chordNote = state.chord && state.chord.f[s] === fret;
      document.getElementById('curNote').textContent =
        (chordNote ? stringLabel(s) : stringLabel(s) + ' ' + fret + ' 品') +
        ' · ' + noteName(midi) + ' · ' + freqOf(midi).toFixed(1) + ' Hz';
    }, delay);
    return t;
  }

  function dampAll(fade) {
    if (!ctx) return;
    var now = ctx.currentTime, f = fade || 0.07;
    active.slice().forEach(function (r) {
      try {
        r.g.gain.cancelScheduledValues(now);
        r.g.gain.setValueAtTime(r.g.gain.value, now);
        r.g.gain.linearRampToValueAtTime(0, now + f);
        r.src.stop(now + f + 0.02);
      } catch (e) {}
    });
  }

  function clickAt(t, strong) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = strong ? 1580 : 1060;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(strong ? 0.2 : 0.1, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + 0.07);
  }

  /* ================= 状态 ================= */
  var state = { chord: null, target: null };

  /* ================= 指板绘制 ================= */
  var fbCanvas = document.getElementById('fb');
  var fbx = fbCanvas.getContext('2d');
  var FB = { nutX: 96, top: 34, gap: 26, frets: 7, right: 88, W: 2400, w: 800, h: 200 };
  var THICK = [4.6, 3.7, 2.9, 2.2, 1.6, 1.1];

  function layoutFb() {
    FB.frets = 7 + capo;
    var cssW = fbCanvas.clientWidth || 800;
    var cssH = FB.top * 2 + FB.gap * 5 + 20;
    fbCanvas.width = Math.round(cssW * dpr);
    fbCanvas.height = Math.round(cssH * dpr);
    fbCanvas.style.height = cssH + 'px';
    fbx.setTransform(dpr, 0, 0, dpr, 0, 0);
    FB.W = (cssW - FB.nutX - FB.right) / (1 - Math.pow(2, -FB.frets / 12));
    FB.w = cssW; FB.h = cssH;
  }
  function fretX(n) { return FB.nutX + FB.W * (1 - Math.pow(2, -n / 12)); }
  function stringY(i) { return FB.top + i * FB.gap; }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function drawFb(now) {
    var W = FB.w, H = FB.h;
    fbx.clearRect(0, 0, W, H);
    var y0 = stringY(0) - 16, y1 = stringY(5) + 16;

    var neckGrad = fbx.createLinearGradient(0, y0, 0, y1);
    neckGrad.addColorStop(0, '#20242c'); neckGrad.addColorStop(0.5, '#171a20'); neckGrad.addColorStop(1, '#20242c');
    fbx.fillStyle = neckGrad;
    fbx.fillRect(FB.nutX, y0, W - FB.right - FB.nutX, y1 - y0);

    for (var n = 1; n <= FB.frets; n++) {
      fbx.strokeStyle = '#444b57'; fbx.lineWidth = 2;
      fbx.beginPath(); fbx.moveTo(fretX(n), y0); fbx.lineTo(fretX(n), y1); fbx.stroke();
    }
    fbx.fillStyle = '#d6dae2';
    fbx.fillRect(FB.nutX - 4, y0, 4, y1 - y0);

    [3, 5, 7, 9, 12].forEach(function (k) {
      if (k > FB.frets) return;
      fbx.fillStyle = 'rgba(255,255,255,0.09)';
      fbx.beginPath(); fbx.arc((fretX(k - 1) + fretX(k)) / 2, (stringY(2) + stringY(3)) / 2, 6.5, 0, Math.PI * 2); fbx.fill();
    });

    fbx.font = '11px system-ui,sans-serif';
    fbx.textAlign = 'center'; fbx.textBaseline = 'middle';
    for (var fn = 1; fn <= FB.frets; fn++) {
      fbx.fillStyle = fn === capo ? 'rgba(230,164,75,.9)' : 'rgba(255,255,255,0.28)';
      fbx.fillText(String(fn), (fretX(fn - 1) + fretX(fn)) / 2, y1 + 12);
    }

    for (var s = 0; s < 6; s++) {
      var sy = stringY(s);
      fbx.strokeStyle = 'rgba(198,205,218,0.82)'; fbx.lineWidth = THICK[s];
      fbx.beginPath(); fbx.moveTo(FB.nutX, sy); fbx.lineTo(W - FB.right - 2, sy); fbx.stroke();
      fbx.strokeStyle = 'rgba(198,205,218,0.25)'; fbx.lineWidth = Math.max(0.8, THICK[s] * 0.7);
      fbx.beginPath(); fbx.moveTo(FB.nutX - 32, sy); fbx.lineTo(FB.nutX - 4, sy); fbx.stroke();
    }

    if (capo > 0) {
      var capX = fretX(capo - 1) + (fretX(capo) - fretX(capo - 1)) * 0.82;
      var capGrad = fbx.createLinearGradient(capX - 7, 0, capX + 7, 0);
      capGrad.addColorStop(0, '#8a5f2b'); capGrad.addColorStop(0.45, '#e0ab63'); capGrad.addColorStop(1, '#8a5f2b');
      fbx.fillStyle = capGrad;
      roundRect(fbx, capX - 7, y0 - 8, 14, (y1 - y0) + 16, 6); fbx.fill();
      fbx.fillStyle = 'rgba(230,164,75,0.9)';
      fbx.font = 'bold 11px system-ui,sans-serif'; fbx.textAlign = 'left';
      fbx.fillText('CAPO ' + capo, capX + 10, y0 - 6);
    }

    /* 和弦按点 */
    if (state.chord) {
      var c = state.chord;
      if (c.barre) {
        var bn = c.barre + capo, bx = (fretX(bn - 1) + fretX(bn)) / 2;
        fbx.fillStyle = '#e6a44b';
        roundRect(fbx, bx - 10, stringY(0) - 11, 20, stringY(5) - stringY(0) + 22, 10); fbx.fill();
      }
      for (var i = 0; i < 6; i++) {
        var fr = c.f[i];
        if (fr === null) continue;
        if (fr === 0) {                       /* 空弦：琴枕左侧画个圈 */
          fbx.strokeStyle = 'rgba(111,208,140,0.9)'; fbx.lineWidth = 2;
          fbx.beginPath(); fbx.arc(FB.nutX - 20, stringY(i), 6, 0, Math.PI * 2); fbx.stroke();
          continue;
        }
        if (c.barre && fr === c.barre) continue;
        var at = fr + capo;
        var cx = (fretX(at - 1) + fretX(at)) / 2;
        fbx.fillStyle = '#e6a44b';
        fbx.beginPath(); fbx.arc(cx, stringY(i), 10, 0, Math.PI * 2); fbx.fill();
        fbx.fillStyle = '#241a08'; fbx.font = 'bold 12px system-ui,sans-serif';
        fbx.textAlign = 'center'; fbx.textBaseline = 'middle';
        fbx.fillText(c.g && c.g[i] ? String(c.g[i]) : '', cx, stringY(i) + 0.5);
      }
    }

    /* 目标音高亮（跟弹时提示这里） */
    if (state.target) {
      var tg = state.target, ty = stringY(tg.s);
      var pulse = (prac.on || demoOn) ? 0.5 + 0.5 * Math.sin(now / 240) : 0.5;
      if (tg.chord) {
        fbx.strokeStyle = 'rgba(111,208,140,' + (0.22 + 0.28 * pulse) + ')';
        fbx.lineWidth = 10;
        fbx.beginPath(); fbx.moveTo(FB.nutX, ty); fbx.lineTo(W - FB.right, ty); fbx.stroke();
        fbx.strokeStyle = 'rgba(111,208,140,0.9)'; fbx.lineWidth = 2.5;
        fbx.beginPath(); fbx.moveTo(FB.nutX, ty); fbx.lineTo(W - FB.right, ty); fbx.stroke();
        fbx.fillStyle = 'rgba(169,230,189,0.95)';
        fbx.font = 'bold 12px system-ui,sans-serif'; fbx.textAlign = 'right'; fbx.textBaseline = 'middle';
        fbx.fillText('拨这根', FB.nutX - 12, ty - 13);
      } else {
        var tAt = tg.f + capo;
        var tx = (fretX(tAt - 1) + fretX(tAt)) / 2;
        fbx.strokeStyle = 'rgba(111,208,140,' + (0.55 + 0.45 * pulse) + ')';
        fbx.lineWidth = 3;
        fbx.beginPath(); fbx.arc(tx, ty, 13 + pulse * 2, 0, Math.PI * 2); fbx.stroke();
        fbx.fillStyle = 'rgba(111,208,140,0.95)';
        fbx.beginPath(); fbx.arc(tx, ty, 4, 0, Math.PI * 2); fbx.fill();
        var tag = (tg.f === 0 ? '空弦' : tg.f + ' 品');
        fbx.font = 'bold 12px system-ui,sans-serif';
        fbx.textAlign = 'center'; fbx.textBaseline = 'middle';
        var tw = fbx.measureText(tag).width + 14;
        if (tg.f === 0) tx += 38;
        fbx.fillStyle = 'rgba(23,35,28,0.95)';
        fbx.beginPath(); fbx.rect(tx - tw / 2, ty - 35, tw, 18); fbx.fill();
        fbx.strokeStyle = 'rgba(111,208,140,0.75)'; fbx.lineWidth = 1;
        fbx.beginPath(); fbx.rect(tx - tw / 2, ty - 35, tw, 18); fbx.stroke();
        fbx.fillStyle = '#a9e6bd';
        fbx.fillText(tag, tx, ty - 25.5);
      }
    }

    /* 右侧音高标注 */
    fbx.textAlign = 'left'; fbx.textBaseline = 'middle';
    for (var q = 0; q < 6; q++) {
      var fq = state.chord ? state.chord.f[q] : 0;
      var ly = stringY(q);
      if (fq === null) {
        fbx.fillStyle = 'rgba(226,96,79,0.8)'; fbx.font = 'bold 13px system-ui,sans-serif';
        fbx.fillText('×', W - FB.right + 8, ly);
        continue;
      }
      var mid = TUNING[q] + fq + capo;
      fbx.fillStyle = fq === 0 ? '#6fd08c' : '#ffd79a';
      fbx.font = 'bold 13px system-ui,sans-serif';
      fbx.fillText(noteName(mid), W - FB.right + 8, ly - 5);
      fbx.fillStyle = 'rgba(139,147,161,0.85)'; fbx.font = '10px system-ui,sans-serif';
      fbx.fillText(freqOf(mid).toFixed(1) + 'Hz', W - FB.right + 8, ly + 8);
    }
  }

  /* ================= 拨弦区 ================= */
  var stCanvas = document.getElementById('st');
  var stx = stCanvas.getContext('2d');
  var ST = { left: 30, right: 78, top: 26, gap: 26, w: 800, h: 182 };
  var vib = [];
  var vibGen = 0;            // 每次停止就 +1，让还没触发的振动定时器全部作废
  for (var v0 = 0; v0 < 6; v0++) vib.push({ a: 0, t: 0, dir: 1 });

  /* 让所有弦立刻静止，并把画布重画成水平直线 */
  function stillStrings() {
    vibGen++;
    for (var k = 0; k < vib.length; k++) { vib[k].a = 0; vib[k].t = 0; }
    drawSt(performance.now());
  }

  function layoutSt() {
    var cssW = stCanvas.clientWidth || 800;
    var cssH = ST.top * 2 + ST.gap * 5;
    stCanvas.width = Math.round(cssW * dpr);
    stCanvas.height = Math.round(cssH * dpr);
    stCanvas.style.height = cssH + 'px';
    stx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ST.w = cssW; ST.h = cssH;
  }

  function drawSt(now) {
    var W = ST.w, H = ST.h;
    stx.clearRect(0, 0, W, H);
    var bodyGrad = stx.createRadialGradient(W * 0.5, H * 0.5, 10, W * 0.5, H * 0.5, W * 0.5);
    bodyGrad.addColorStop(0, 'rgba(255,255,255,0.035)');
    bodyGrad.addColorStop(1, 'rgba(255,255,255,0)');
    stx.fillStyle = bodyGrad;
    stx.beginPath(); stx.ellipse(W * 0.5, H * 0.5, W * 0.46, H * 0.5, 0, 0, Math.PI * 2); stx.fill();

    for (var i = 0; i < 6; i++) {
      var y = ST.top + i * ST.gap, v = vib[i];

      if (state.target && state.target.s === i) {
        var pulse2 = (prac.on || demoOn) ? 0.5 + 0.5 * Math.sin(now / 240) : 0.5;
        stx.fillStyle = 'rgba(111,208,140,' + (0.07 + 0.06 * pulse2) + ')';
        roundRect(stx, ST.left - 6, y - 13, W - ST.left - ST.right + 12, 26, 13); stx.fill();
      }

      var fretForLabel = state.chord ? state.chord.f[i] : 0;
      if (fretForLabel === null) {
        stx.fillStyle = 'rgba(226,96,79,0.75)';
        stx.font = 'bold 12px system-ui,sans-serif';
        stx.textAlign = 'left'; stx.textBaseline = 'middle';
        stx.fillText('×', W - ST.right + 12, y);
      } else {
        var lm = TUNING[i] + fretForLabel + capo;
        stx.fillStyle = state.target && state.target.s === i ? '#a9e6bd' : (fretForLabel === 0 ? '#6fd08c' : '#ffd79a');
        stx.font = 'bold 12px system-ui,sans-serif';
        stx.textAlign = 'left'; stx.textBaseline = 'middle';
        stx.fillText(noteName(lm), W - ST.right + 12, y);
      }

      var age = (now - v.t) / 1000, amp = v.a * Math.exp(-age * 2.4);
      var span = W - ST.left - ST.right;
      stx.lineWidth = THICK[i];
      stx.strokeStyle = 'rgba(198,205,218,0.9)';
      stx.beginPath();
      if (amp > 0.35) {
        for (var x = 0; x <= span; x += 5) {
          var p = x / span;
          var off = amp * (v.dir || 1) * Math.sin(p * Math.PI * 4) * Math.sin(p * Math.PI) * Math.cos(age * 28);
          if (x === 0) stx.moveTo(ST.left + x, y + off); else stx.lineTo(ST.left + x, y + off);
        }
      } else {
        stx.moveTo(ST.left, y); stx.lineTo(W - ST.right, y);
      }
      stx.stroke();

      stx.fillStyle = 'rgba(255,255,255,0.45)';
      stx.font = '11px system-ui,sans-serif';
      stx.textAlign = 'left'; stx.textBaseline = 'middle';
      stx.fillText(String(6 - i), 8, y);
    }
  }

  /* ================= 乐谱 ================= */
  var SONGS = {};

  SONGS['小星星（单音）'] = [
    '# 小星星', '@type melody', '@bpm 88', '@capo 0',
    'C4 C4 G4 G4 A4 A4 G4 -',
    'F4 F4 E4 E4 D4 D4 C4 -',
    'C4 C4 G4 G4 A4 A4 G4 -',
    'F4 F4 E4 E4 D4 D4 C4 -'
  ].join('\n');

  SONGS['两只老虎（单音）'] = [
    '# 两只老虎', '@type melody', '@bpm 96', '@capo 0',
    'C4 D4 E4 C4 C4 D4 E4 C4',
    'E4 F4 G4 - E4 F4 G4 -',
    'G4 A4 G4 F4 E4 C4 - -',
    'G4 A4 G4 F4 E4 C4 - -'
  ].join('\n');

  SONGS['欢乐颂（单音）'] = [
    '# 欢乐颂', '@type melody', '@bpm 92', '@capo 0',
    'E4 E4 F4 G4 G4 F4 E4 D4',
    'C4 C4 D4 E4 E4 D4 D4 -',
    'E4 E4 F4 G4 G4 F4 E4 D4',
    'C4 C4 D4 E4 D4 C4 C4 -'
  ].join('\n');

  SONGS['小蜜蜂（单音）'] = [
    '# 小蜜蜂', '@type melody', '@bpm 100', '@capo 0',
    'G4 G4 A4 B4 B4 A4 G4 F4',
    'E4 E4 F4 G4 G4 F4 F4 -',
    'G4 G4 A4 B4 B4 A4 G4 F4',
    'E4 E4 F4 G4 F4 E4 E4 -'
  ].join('\n');

  SONGS['分解和弦练习（C G Am Em）'] = [
    '# 分解和弦练习', '@type arp', '@bpm 72', '@capo 0', '@pattern R 3 2 3 1 3 2 3',
    'C G Am Em', 'C G Am Em', 'C G Am Em', 'C G Am Em'
  ].join('\n');

  SONGS['变调夹练习（G指法 · 夹4品）'] = [
    '# 变调夹练习 · G 指法夹 4 品', '@type arp', '@bpm 72', '@capo 4', '@pattern R 3 2 3 1 3 2 3',
    'G D Em C', 'G D Em C', 'G D Em C', 'G D Em C'
  ].join('\n');

  SONGS['平凡之路 · 四和弦完整版（Em-C-G-D · 夹2品）'] = [
    '# 平凡之路 · 四和弦完整版', '@type arp', '@bpm 80', '@capo 2', '@pattern R 3 2 3 1 3 2 3',
    'Em C G D', 'Em C G D', 'Em C G D', 'Em C G D', 'Em C D G'
  ].join('\n');

  /* 成都：原调 1=D，C 调指法 + Capo 2；前奏 C-Am-F-G-C，主歌 1-5-6m-3m-4-1-2m-5 */
  SONGS['成都 · 和弦分解（C指法 · 夹2品）'] = [
    '# 成都 · 弹奏版', '@type arp', '@bpm 70', '@capo 2', '@pattern R 3 2 3 1 3 2 3',
    'C Am F G C',
    'C G Am Em', 'F C Dm G',
    'C G Am Em', 'F C Dm G',
    'F G C Am', 'F G C C'
  ].join('\n');

  /* 前奏：按 1=A 换算 3=C# / 6=F# / 1=A / 2=B / 4=D / 5=E / 7=G#（低音区，接近唱片前奏） */
  SONGS['平凡之路 · 前奏（A调 · 低音区）'] = [
    '# 平凡之路 · 前奏', '@type melody', '@bpm 80', '@capo 2',
    '-:1 B2:1 B2:1 B2:1 E3:1 E3:1 G3:1 A3:1 B3:1 B3:1 -:1 -:1 -:1',
    'B3:1 B3:1 B3:1 C4:1 C4:1 C4:1 B3:1 G3:1 -:1 -:1 D4:1 E4:1 F#4:1'
  ].join('\n');

  /* 照谱录入：原调 1=A，选调 1=G，Capo=2，吉他部分 Em → C → G 循环 */
  SONGS['平凡之路 · 原谱（原调A / 选调G / Capo2）'] = [
    '# 平凡之路 · 原谱 Em-C-G', '@type arp', '@bpm 80', '@capo 2', '@pattern R 3 2 3 1 3 2 3',
    'Em C G', 'Em C G', 'Em C G', 'Em C G', 'Em C G', 'Em C G'
  ].join('\n');

  /* 主歌旋律：按 1=A 简谱逐音录入；写法用"夹2品的指法音"（比实际发声低 2 个半音），
     所以夹 2 品后响的就是 A 调原调的高度 */
  SONGS['平凡之路 · 原谱主歌旋律（A调 · 夹2品）'] = [
    '# 平凡之路 · 原谱主歌旋律（A调）', '@type melody', '@bpm 80', '@capo 2',
    '-:0.5 B3:0.5 B3:0.5 E4:0.25 E4:0.25 E4:0.5 G4:0.5 A4:0.5 B4:0.25 B4:0.25 B4:4',
    '-:0.5 B3:0.5 B3:0.5 E4:0.25 E4:0.25 E4:0.75 D4:0.25 D4:0.75 C4:0.25 B3:4',
    '-:0.5 B3:0.5 B3:0.5 E4:0.5 E4:0.5 G4:0.5 A4:0.5 B4:0.5 B4:4',
    '-:0.5 B3:0.5 B3:0.5 G4:0.5 C4:0.5 C4:0.25 C4:0.25 C4:0.5 B3:0.5 G4:4'
  ].join('\n');

  var current = { title: '', type: 'melody', bpm: 90, pattern: ['R', 3, 2, 3, 1, 3, 2, 3], tokens: [], bars: [], notes: [] };

  function parseScore(text) {
    var sc = { title: '自定义乐谱', type: 'melody', bpm: 90, capo: null, pattern: ['R', 3, 2, 3, 1, 3, 2, 3], tokens: [], bars: [] };
    var hasTitle = false;

    text.split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line) return;

      if (line.charAt(0) === '@') {
        var m = /^@(\w+)\s*(.*)$/.exec(line);
        if (!m) return;
        var key = m[1].toLowerCase(), val = m[2].trim();
        if (key === 'type') sc.type = (val === 'arp' ? 'arp' : 'melody');
        else if (key === 'bpm') sc.bpm = Math.max(40, Math.min(180, parseInt(val, 10) || 90));
        else if (key === 'capo') {
          var cv = parseInt(val, 10);
          sc.capo = isNaN(cv) ? null : Math.max(0, Math.min(5, cv));
        }
        else if (key === 'title') { sc.title = val; hasTitle = true; }
        else if (key === 'pattern') {
          var p = val.split(/[\s,]+/).map(function (t) {
            var u = String(t).toUpperCase();
            return u === 'R' ? 'R' : Number(t);
          }).filter(function (n) { return n === 'R' || (n >= 1 && n <= 6); });
          if (p.length) sc.pattern = p;
        }
        return;
      }
      if (line.charAt(0) === '#') {
        if (!hasTitle) { sc.title = line.replace(/^#+\s*/, ''); hasTitle = true; }
        return;
      }

      var toks = line.split(/[\s|]+/).filter(Boolean);
      if (sc.type === 'arp') toks.forEach(function (t) { sc.bars.push(t); });
      else toks.forEach(function (t) { sc.tokens.push(t); });
    });

    return sc;
  }

  /* 把谱子翻译成"时间点 + 弦 + 品"的事件序列 */
  function buildNotes(sc) {
    var beat = 60 / sc.bpm, ev = [], totalBeats = 0;

    if (sc.type === 'melody') {
      var b = 0;
      sc.tokens.forEach(function (tok) {
        var dur = 1, md = /^(?:(-)|([A-G][#b]?-?\d)):([\d.]+)$/.exec(tok);
        if (md) {
          dur = Math.max(0.0625, parseFloat(md[3]) || 1);
          tok = md[1] ? '-' : md[2];
        }
        if (tok !== '-') {
          var pos = null;
          var mp = /^(\d)\s*:\s*(\d+)$/.exec(tok);
          if (mp) pos = { s: 6 - parseInt(mp[1], 10), f: parseInt(mp[2], 10) };
          else {
            var midi = nameToMidi(tok);
            if (midi !== null) { midi += 12 * octShift; pos = mapPos(midi); }
          }
          if (pos) ev.push({ beat: b, s: pos.s, f: pos.f, chord: null });
        }
        b += dur;
      });
      totalBeats = b;
    } else {
      var step = 4 / sc.pattern.length;
      sc.bars.forEach(function (nm, i) {
        var c = findChord(nm);
        if (!c) { totalBeats = (i + 1) * 4; return; }
        var rootS = 0;
        for (var rs = 0; rs < 6; rs++) { if (c.f[rs] !== null) { rootS = rs; break; } }
        sc.pattern.forEach(function (n, k) {
          var idx = (String(n).toUpperCase() === 'R') ? rootS : 6 - n;
          var fr = c.f[idx];
          if (fr === null || fr === undefined) return;
          ev.push({ beat: i * 4 + k * step, s: idx, f: fr, chord: c.n });
        });
        totalBeats = (i + 1) * 4;
      });
    }

    ev.sort(function (a, b) { return a.beat - b.beat; });
    ev.forEach(function (e) {
      e.t = e.beat * beat;
      e.name = noteName(TUNING[e.s] + e.f + capo);
      e.done = false;
      e.state = '';
    });
    return { notes: ev, beat: beat, totalBeats: totalBeats };
  }

  function loadScoreText(text, songName) {
    lastText = text;
    var sc = parseScore(text);
    current = sc;
    if (sc.capo !== null && sc.capo !== capo) {
      capo = sc.capo;
      syncCapoButtons();
      layoutFb();
    }
    var built = buildNotes(sc);
    current.notes = built.notes;
    current.beat = built.beat;
    current.totalBeats = built.totalBeats;

    document.getElementById('bpm').value = sc.bpm;
    document.getElementById('scoreText').value = text;
    var gsv = document.getElementById('guitarScoreView');
    if (gsv) gsv.textContent = text;
    document.getElementById('scoreInfo').textContent =
      (sc.type === 'arp' ? '分解和弦' : '单音旋律') + ' · ' + sc.notes.length + ' 个音 · ' + sc.bpm + ' BPM';

    stopPractice(true);
    if (demoOn) stopDemo();          // 换谱时把还在排队的试听一起停掉
    resetLane();
    if (songName) document.getElementById('songSel').value = songName;

    /* 若和弦型谱子，先把第一个和弦按上、指板先显示出来 */
    if (sc.type === 'arp' && sc.bars.length) setChord(sc.bars[0]);
    else { state.chord = null; setChordLabel('—'); }

    state.target = sc.notes.length ? { s: sc.notes[0].s, f: sc.notes[0].f, chord: sc.notes[0].chord || null } : null;
    updateCapoHint();
    updateTargetText();
    drawFb(performance.now());
  }

  /* ---------- 变调夹提示 ---------- */
  function updateCapoHint() {
    var box = document.getElementById('capoHint');
    if (!box) return;
    var want = (current && current.capo !== null && current.capo !== undefined) ? current.capo : null;
    if (want === null) {
      box.className = 'capoHint';
      box.innerHTML = '<span>本谱没写变调夹要求</span><span style="color:#6f7784">当前 ' +
        (capo ? '夹 ' + capo + ' 品' : '无变调夹') + '</span>';
      return;
    }
    if (want === capo) {
      box.className = 'capoHint ok';
      box.innerHTML = '<span>✔ 本谱' + (want === 0 ? '不用变调夹' : '把变调夹夹在 <b>' + want + ' 品</b>') +
        '，和当前设置一致</span>';
      return;
    }
    box.className = 'capoHint warn';
    box.innerHTML = '<span>⚠ 本谱请把变调夹夹在 <b>' + want + ' 品</b>，当前是 ' +
      (capo ? capo + ' 品' : '无') + '（音会不对）</span>' +
      '<button data-fixcapo="' + want + '">设为 ' + want + ' 品</button>';
  }

  function setCapo(n) {
    capo = Math.max(0, Math.min(5, n | 0));
    syncCapoButtons();
    layoutFb();
    current.notes = buildNotes(current).notes;
    state.target = null;
    updateCapoHint();
    updateTargetText();
    drawFb(performance.now());
  }

  function syncCapoButtons() {
    var all = document.querySelectorAll('#capoRow .capo');
    for (var k = 0; k < all.length; k++) all[k].classList.toggle('on', +all[k].dataset.capo === capo);
  }

  function setChordLabel(t) { document.getElementById('curChord').textContent = t; }

  function setChord(name) {
    var c = findChord(name);
    if (!c) return;
    if (!prac.on) state.target = null;
    state.chord = c;
    setChordLabel(c.n);
    var btns = document.querySelectorAll('#chordRow button');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].dataset.name === c.n);
    drawFb(performance.now());
    if (prac && prac.on && manualChord) {
      var need = null;
      var nn = (prac.strict ? current.notes[prac.idx] : firstPending());
      if (nn && nn.chord) need = nn.chord;
      if (need && c.n !== need) flashJudge('现在不是 ' + c.n + ' 和弦，该按 ' + need, 'bad');
      else if (need) flashJudge('✔ 左手 ' + need + ' 已按住', 'good');
    }
    updateTargetText();
  }

  function firstPending() {
    for (var i = 0; i < current.notes.length; i++) if (!current.notes[i].done) return current.notes[i];
    return null;
  }

  /* ================= 拨弦 / 扫弦 ================= */
  function fretForString(s) {
    if (state.chord && state.chord.f[s] !== null) return state.chord.f[s];
    if (state.target && state.target.s === s) return state.target.f;
    return 0;
  }

  function userPluck(s) {
    ensureAudio();
    pluck(s, fretForString(s), ctx.currentTime, 0.75);
    onUserPluck(s);
  }

  function strumAll(dir) {
    ensureAudio();
    var t0 = ctx.currentTime + 0.02;
    var order = dir > 0 ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
    order.forEach(function (s, k) {
      var f = state.chord ? state.chord.f[s] : 0;
      if (f === null) return;
      pluck(s, f, t0 + k * 0.012, 0.8);
    });
  }

  var ARP = [5, 3, 2, 3, 1, 3, 2, 3];
  function arpeggio() {
    ensureAudio();
    var t0 = ctx.currentTime + 0.02;
    ARP.forEach(function (n, k) {
      var s = 6 - n, f = state.chord ? state.chord.f[s] : 0;
      if (f === null) return;
      pluck(s, f, t0 + k * 0.28, 0.7);
    });
  }

  /* ================= 跟弹练习 ================= */
  var prac = { on: false, t0: 0, end: 0, timer: null, raf: 0, missIdx: 0, visStart: 0,
               judged: 0, hit: 0, combo: 0, maxCombo: 0, sumOff: 0, nextClick: 0, beatCount: 0, lastBar: -1 };

  var pool = [];

  function ensurePool(n) {
    var lane = document.getElementById('lane');
    while (pool.length < n) {
      var d = document.createElement('div');
      d.className = 'nbox';
      d.style.display = 'none';
      lane.appendChild(d);
      pool.push(d);
    }
  }

  function resetLane() {
    pool.forEach(function (p) { p.style.display = 'none'; p._note = null; });
    document.getElementById('progBar').style.width = '0%';
    document.getElementById('pracStat').textContent = '未开始';
    document.getElementById('judge').textContent = '—';
  }

  function flashJudge(text, cls) {
    var el = document.getElementById('judge');
    el.textContent = text;
    el.className = cls || '';
  }

  function updateTargetText() {
    if (!current || !current.notes) return;
    var nxt = null;
    for (var i = 0; i < current.notes.length; i++) {
      if (!current.notes[i].done) { nxt = current.notes[i]; break; }
    }
    state.target = nxt ? { s: nxt.s, f: nxt.f, chord: nxt.chord || null } : null;
    document.getElementById('targetNote').textContent = nxt
      ? (posText(nxt) + ' · ' + nxt.name) : '—';
    var after = null;
    if (nxt) {
      for (var j = current.notes.indexOf(nxt) + 1; j < current.notes.length; j++) { after = current.notes[j]; break; }
    }
    document.getElementById('nextNote').textContent = after
      ? (posText(after) + ' · ' + after.name) : '—';

    /* 两步提示：左手（和弦/品位）→ 右手（拨哪根弦） */
    var nh = document.getElementById('nextHint');
    if (!nh) return;
    if (!nxt) {
      nh.innerHTML = '<span class="dim">没有待弹的音了</span>';
      return;
    }

    var left;
    if (nxt.chord) {
      var chordOK = state.chord && state.chord.n === nxt.chord;
      left = '<span class="lh' + (chordOK ? ' ok' : '') + '">左手 按住 <b>' + nxt.chord + '</b>' +
        (chordOK ? ' ✔' : '') + '</span>';
      if (!chordOK && manualChord) left += '<span class="dim">（点上面的和弦按钮 = 左手按下去）</span>';
    } else {
      left = '<span class="lh ok">左手 按 <b>' + stringLabel(nxt.s) +
        (nxt.f === 0 ? ' 空弦' : ' ' + nxt.f + ' 品') + '</b></span>';
    }

    nh.innerHTML = left +
      '<span class="sep">→</span>' +
      '<span class="rh">右手 拨 <b>' + stringLabel(nxt.s) + '</b> ' +
      '<b class="name">' + nxt.name + '</b></span>' +
      '<span class="arrow">键 <kbd>' + (6 - nxt.s) + '</kbd></span>';
  }

  function startPractice() {
    ensureAudio();
    if (!current.notes.length) { alert('这首谱子里没有可弹的音。'); return; }
    stopPractice(true);

    current.notes.forEach(function (n) { n.done = false; n.state = ''; });
    var beat = current.beat;

    var strict = document.getElementById('strictChk').checked;
    prac.strict = strict;
    manualChord = document.getElementById('leftHandChk').checked;

    /* 左手自己按和弦：开始练习时先把和弦“松开”，等你自己按上去 */
    if (manualChord && current.type === 'arp') {
      state.chord = null;
      setChordLabel('—');
      var cb = document.querySelectorAll('#chordRow button');
      for (var ci = 0; ci < cb.length; ci++) cb[ci].classList.remove('on');
      drawFb(performance.now());
    }

    if (strict) {
      var startS = ctx.currentTime;
      current.notes.forEach(function (n) { n.t = startS; });
      prac.on = true;
      prac.idx = 0;
      prac.t0 = startS;
      prac.end = Infinity;
      prac.missIdx = 0; prac.visStart = 0;
      prac.judged = 0; prac.hit = 0; prac.combo = 0; prac.maxCombo = 0; prac.sumOff = 0;
      ensurePool(16);
      var bs = document.getElementById('btnPractice');
      bs.textContent = '■ 结束'; bs.classList.add('playing');
      document.getElementById('laneHint').style.display = 'none';
      document.getElementById('countdown').textContent = '';
      flashJudge('弹对才进下一个音', 'muted');
      updateTargetText();
      prac.timer = setInterval(tick, 60);
      prac.raf = requestAnimationFrame(frame);
      return;
    }

    var start = ctx.currentTime + 0.35 + beat * 4;
    current.notes.forEach(function (n) { n.t = start + n.beat * beat; });

    prac.on = true;
    prac.t0 = start;
    prac.end = start + current.totalBeats * beat + beat;
    prac.missIdx = 0; prac.visStart = 0;
    prac.judged = 0; prac.hit = 0; prac.combo = 0; prac.maxCombo = 0; prac.sumOff = 0;
    prac.beatCount = 0; prac.nextClick = ctx.currentTime + 0.35; prac.lastBar = -1;

    ensurePool(16);
    var btn = document.getElementById('btnPractice');
    btn.textContent = '■ 结束'; btn.classList.add('playing');
    document.getElementById('laneHint').style.display = 'none';
    flashJudge('准备…', 'muted');

    prac.timer = setInterval(tick, 25);
    prac.raf = requestAnimationFrame(frame);
  }

  function stopPractice(keepSound) {
    prac.on = false;
    clearInterval(prac.timer); prac.timer = null;
    cancelAnimationFrame(prac.raf); prac.raf = 0;
    var btn = document.getElementById('btnPractice');
    btn.textContent = '▶ 开始跟弹'; btn.classList.remove('playing');
    document.getElementById('laneHint').style.display = 'flex';
    document.getElementById('countdown').textContent = '';
    document.getElementById('targetNote').textContent = '—';
    document.getElementById('nextNote').textContent = '—';
    if (!keepSound) {
      dampAll(0.08);
      stillStrings();
      state.target = null;                     // 不再有呼吸高亮
      drawFb(performance.now());
    }
  }

  function tick() {
    if (!prac.on) return;
    var now = ctx.currentTime;
    var beat = current.beat;

    if (prac.strict) {
      var cn = current.notes[prac.idx];
      if (!manualChord && cn && cn.chord && (!state.chord || state.chord.n !== cn.chord)) setChord(cn.chord);
      var tot = current.notes.length;
      document.getElementById('pracStat').textContent =
        '严格模式　已弹对 ' + prac.idx + '/' + tot + '　' + (tot ? Math.round(prac.idx / tot * 100) : 0) + '%';
      document.getElementById('progBar').style.width = (tot ? prac.idx / tot * 100 : 0) + '%';
      return;
    }

    if (document.getElementById('metroChk').checked) {
      while (prac.nextClick < now + 0.16) {
        clickAt(prac.nextClick, prac.beatCount % 4 === 0);
        prac.beatCount++;
        prac.nextClick += beat;
      }
    }

    /* 分解谱：自动换和弦（只有关掉“左手自己按”时才自动） */
    if (current.type === 'arp' && !manualChord) {
      var rel = now - prac.t0;
      if (rel >= 0) {
        var bi = Math.floor((rel + 0.05) / (beat * 4));
        if (bi !== prac.lastBar && current.bars[bi]) {
          prac.lastBar = bi;
          setChord(current.bars[bi]);
        }
      }
    }

    /* 漏音判定 */
    for (var i = prac.missIdx; i < current.notes.length; i++) {
      var n = current.notes[i];
      if (n.t > now + 0.5) break;
      if (!n.done && now - n.t > 0.32) judge(n, null);
    }
    while (prac.missIdx < current.notes.length && current.notes[prac.missIdx].done) prac.missIdx++;

    /* 进度条和倒数 */
    var rel2 = now - prac.t0;
    var cd = prac.t0 - now;
    document.getElementById('countdown').textContent = cd > 0 ? '预备 ' + Math.max(1, Math.ceil(cd / beat)) : '';
    document.getElementById('progBar').style.width =
      Math.min(100, Math.max(0, rel2) / (current.totalBeats * beat) * 100) + '%';

    var acc = prac.judged ? Math.round(prac.hit / prac.judged * 100) : 0;
    document.getElementById('pracStat').textContent =
      '命中 ' + prac.hit + '/' + current.notes.length + '　连击 ' + prac.combo + '　准确率 ' + acc + '%';

    if (now > prac.end) {
      flashJudge('完成 · 命中 ' + prac.hit + '/' + current.notes.length +
        '｜准确率 ' + acc + '%', 'perfect');
      stopPractice(true);
    }
  }

  function judge(n, off) {
    n.done = true;
    prac.judged++;
    if (off === null) {
      n.state = 'bad'; prac.combo = 0;
      flashJudge('漏音', 'bad');
      updateTargetText();
      return;
    }
    var a = Math.abs(off);
    if (a > 0.26) { n.state = 'bad'; prac.combo = 0; flashJudge(off > 0 ? '偏晚' : '偏早', 'bad'); updateTargetText(); return; }

    prac.hit++; prac.combo++; prac.sumOff += off;
    if (prac.combo > prac.maxCombo) prac.maxCombo = prac.combo;
    n.state = 'ok';

    var label, cls;
    if (a <= 0.09) { label = '完美'; cls = 'perfect'; }
    else if (a <= 0.16) { label = '很好'; cls = 'good'; }
    else { label = '跟上'; cls = 'good'; }
    flashJudge(label + ' ' + (off >= 0 ? '+' : '') + (off * 1000).toFixed(0) + 'ms', cls);
    updateTargetText();
  }

  function onUserPluck(s, at) {
    if (!prac.on) return;
    if (prac.strict) { strictPluck(s); return; }
    var now = (at && at > 0) ? at : ctx.currentTime;
    if (now < prac.t0 - 0.6) return;

    var best = null, bd = 1e9;
    for (var i = 0; i < current.notes.length; i++) {
      var n = current.notes[i];
      if (n.done) continue;
      if (n.t > now + 0.35) break;
      var d = Math.abs(n.t - now);
      if (d < bd) { bd = d; best = n; }
    }
    if (!best || bd > 0.26) { flashJudge('空挥 · 跟着黄线拨', 'muted'); return; }
    if (manualChord && best.chord && (!state.chord || state.chord.n !== best.chord)) {
      flashJudge('左手先按住 ' + best.chord + ' 和弦', 'bad');
      return;
    }
    if (best.s !== s) {
      best.done = true; best.state = 'bad'; prac.judged++; prac.combo = 0;
      flashJudge('弹错弦 · 该弹 ' + stringLabel(best.s), 'bad');
      updateTargetText();
      return;
    }
    judge(best, now - best.t);
  }

  /* 严格模式：弹错就停在这个音，弹对了才进下一个 */
  function strictPluck(s) {
    var n = current.notes[prac.idx];
    if (!n) return;
    if (manualChord && n.chord && (!state.chord || state.chord.n !== n.chord)) {
      flashJudge('左手先按住 ' + n.chord + ' 和弦', 'bad');
      return;
    }
    if (s !== n.s) {
      flashJudge('弹错了 · 该弹 ' + posText(n) + '（' + n.name + '）', 'bad');
      return;
    }
    n.done = true; n.state = 'ok';
    prac.idx++; prac.hit++;
    flashJudge('✔ ' + n.name + '　' + posText(n), 'good');
    updateTargetText();
    if (prac.idx >= current.notes.length) {
      document.getElementById('progBar').style.width = '100%';
      document.getElementById('pracStat').textContent =
        '完成 ' + current.notes.length + '/' + current.notes.length + '　全对';
      flashJudge('弹完了 · ' + current.notes.length + ' 个音全对', 'perfect');
      stopPractice(true);
    }
  }

  function frame() {
    if (!prac.on) return;
    var now = ctx.currentTime;
    var lane = document.getElementById('lane');
    var W = lane.clientWidth || 800;
    var hitX = W * 0.2, pps = (W * 0.74) / 4;

    if (prac.strict) {
      var kk = 0;
      for (var jj = prac.idx; jj < current.notes.length && kk < pool.length; jj++) {
        var nn = current.notes[jj], el2 = pool[kk++];
        el2.style.display = 'block';
        el2.style.left = (hitX + (jj - prac.idx) * 108) + 'px';
        if (el2._note !== nn) {
          el2._note = nn;
          el2.innerHTML = '<span class="nm">' + nn.name + '</span><span class="sub">' +
            posText(nn) + '</span>';
        }
        el2.className = 'nbox' + (jj === prac.idx ? ' now' : '');
      }
      for (; kk < pool.length; kk++) pool[kk].style.display = 'none';
      prac.raf = requestAnimationFrame(frame);
      return;
    }

    var i = prac.visStart;
    while (i < current.notes.length && current.notes[i].t < now - 1.5) i++;
    prac.visStart = i;

    var k = 0;
    for (var j = i; j < current.notes.length && k < pool.length; j++) {
      var n = current.notes[j];
      var dt = n.t - now;
      if (dt > 4.2) break;
      var el = pool[k++];
      el.style.display = 'block';
      el.style.left = (hitX + dt * pps) + 'px';
      if (el._note !== n) {
        el._note = n;
        el.innerHTML = '<span class="nm">' + n.name + '</span><span class="sub">' +
          posText(n) + '</span>';
      }
      el.className = 'nbox' + (n.state ? ' ' + n.state : '') +
        ((!n.done && dt > -0.12 && dt < 0.14) ? ' now' : '');
    }
    for (; k < pool.length; k++) pool[k].style.display = 'none';

    prac.raf = requestAnimationFrame(frame);
  }

  /* ================= 示范播放 ================= */
  var demoOn = false, demoTimer = null;
  function stopDemo() {
    demoOn = false;
    stillStrings();
    if (demoTimer) { clearTimeout(demoTimer); demoTimer = null; }
    for (var i = active.length - 1; i >= 0; i--) {
      try { active[i].src.stop(); } catch (e) {}
      try { active[i].g.disconnect(); } catch (e) {}
      active.splice(i, 1);
    }
    document.getElementById('btnDemo').textContent = '🔊 先听一遍';
  }
  function demoPlay() {
    ensureAudio();
    if (demoOn) { stopDemo(); return; }
    stopPractice(false);
    demoOn = true;
    var beat = current.beat;
    var start = ctx.currentTime + 0.35;
    current.notes.forEach(function (n) {
      pluck(n.s, n.f, start + n.beat * beat, 0.72);
    });
    if (current.type === 'arp' && current.bars.length) {
      setChord(current.bars[0]);
      current.bars.forEach(function (nm, i) {
        setTimeout(function () {
          if (demoOn) setChord(nm);
        }, Math.max(0, (start + i * 4 * beat - ctx.currentTime) * 1000));
      });
    }
    document.getElementById('btnDemo').textContent = '⏹ 停止播放';
    demoTimer = setTimeout(function () {
      demoOn = false; demoTimer = null;
      document.getElementById('btnDemo').textContent = '🔊 先听一遍';
    }, (current.totalBeats * beat + 1) * 1000);
  }

  /* ================= 交互 ================= */
  function position(e, canvas) {
    var r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * ((canvas.clientWidth || r.width) / r.width),
      y: (e.clientY - r.top) * ((canvas.clientHeight || r.height) / r.height)
    };
  }

  /* 在弦上按住拖动 = 用拨片划过去：划过哪根响哪根，速度决定力度，方向决定起振方向 */
  var pick = null;

  function nearestString(y) {
    var best = 0, bd = Infinity;
    for (var i = 0; i < 6; i++) {
      var d = Math.abs(ST.top + i * ST.gap - y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function pickString(s, dir, speed) {
    var f = fretForString(s);
    if (f === null || f === undefined) return;
    var vel = Math.max(0.28, Math.min(1, 0.38 + speed * 0.8));
    pluck(s, f, 0, vel, dir);
  }

  stCanvas.addEventListener('pointerdown', function (e) {
    ensureAudio();
    var p = position(e, stCanvas);
    pick = { lastY: p.y, lastT: performance.now(), crossed: 0, first: null };
    try { stCanvas.setPointerCapture(e.pointerId); } catch (err) {}
  });

  stCanvas.addEventListener('pointermove', function (e) {
    if (!pick) return;
    var p = position(e, stCanvas);
    var nowT = performance.now();
    var dy = p.y - pick.lastY;
    if (Math.abs(dy) < 0.4) { pick.lastY = p.y; return; }

    var dt = Math.max(1, nowT - pick.lastT);
    var speed = Math.abs(dy) / dt;             // 像素 / 毫秒
    var dir = dy > 0 ? 1 : -1;                 // 往下划 = +1
    var y0 = pick.lastY, y1 = p.y;
    var lo = Math.min(y0, y1), hi = Math.max(y0, y1);

    for (var i = 0; i < 6; i++) {
      var sy = ST.top + i * ST.gap;
      if (sy >= lo && sy <= hi) {
        pickString(i, dir, speed);
        pick.crossed++;
        if (!pick.first) pick.first = { i: i, t: ctx.currentTime };
      }
    }
    pick.lastY = p.y; pick.lastT = nowT;
  });

  stCanvas.addEventListener('pointerup', function (e) {
    if (!pick) return;
    var crossed = pick.crossed, first = pick.first;
    pick = null;
    if (crossed === 0) {
      /* 没划过任何弦 = 单点，拨最近那根 */
      var p = position(e, stCanvas);
      userPluck(nearestString(p.y));
    } else if (crossed === 1 && first) {
      /* 只划过一根弦 = 拨单音，按真正拨响的时刻判定 */
      onUserPluck(first.i, first.t);
    }
    /* 划过两根以上 = 扫弦，只发声不判定 */
  });
  stCanvas.addEventListener('pointercancel', function () { pick = null; });

  window.addEventListener('keydown', function (e) {
    if (e.repeat) return;
    var pp = document.getElementById('page-practice');
    if (!pp || !pp.classList.contains('on')) return;  // 仅吉他练习页响应，避免与钢琴等模块冲突
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'input' || tag === 'select' || e.target.isContentEditable) return;
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= 6) userPluck(6 - n);
  });

  (function buildCapo() {
    var row = document.getElementById('capoRow');
    for (var i = 0; i <= 5; i++) {
      var b = document.createElement('button');
      b.className = 'capo' + (i === 0 ? ' on' : '');
      b.textContent = i === 0 ? '无' : i + ' 品';
      b.dataset.capo = i;
      b.addEventListener('click', function () {
        setCapo(parseInt(this.dataset.capo, 10));
      });
      row.appendChild(b);
    }
    document.getElementById('capoHint').addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-fixcapo]') : null;
      if (t) setCapo(parseInt(t.dataset.fixcapo, 10));
    });
  })();

  (function buildChords() {
    var row = document.getElementById('chordRow');
    CHORDS.forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'chord';
      b.textContent = c.n;
      b.dataset.name = c.n;
      b.addEventListener('click', function () { ensureAudio(); setChord(c.n); });
      row.appendChild(b);
    });
  })();

  (function buildSongList() {
    var sel = document.getElementById('songSel');
    Object.keys(SONGS).forEach(function (k) {
      var o = document.createElement('option');
      o.value = k; o.textContent = k;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () { loadScoreText(SONGS[this.value], this.value); });
  })();

  document.getElementById('leftHandChk').addEventListener('change', function () {
    manualChord = this.checked;
    updateTargetText();
  });

  document.getElementById('btnPractice').addEventListener('click', function () {
    if (prac.on) stopPractice(false); else startPractice();
  });
  document.getElementById('btnDemo').addEventListener('click', demoPlay);
  document.getElementById('octChk').addEventListener('change', function () {
    octShift = this.checked ? -1 : 0;
    if (lastText) loadScoreText(lastText, document.getElementById('songSel').value);
  });
  document.getElementById('btnArp').addEventListener('click', arpeggio);
  document.getElementById('btnDown').addEventListener('click', function () { strumAll(1); });
  document.getElementById('btnUp').addEventListener('click', function () { strumAll(-1); });
  document.getElementById('btnMute').addEventListener('click', function () { ensureAudio(); dampAll(0.05); });
  document.getElementById('btnApply').addEventListener('click', function () {
    loadScoreText(document.getElementById('scoreText').value, document.getElementById('songSel').value);
  });

  /* 打开本地乐谱文件 */
  document.getElementById('btnOpen').addEventListener('click', function () {
    document.getElementById('fileInput').click();
  });
  document.getElementById('fileInput').addEventListener('change', function () {
    var f = this.files && this.files[0];
    if (!f) return;
    readScoreFile(f);
    this.value = '';
  });

  function readScoreFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result);
      var name = file.name.replace(/\.[^.]+$/, '');
      SONGS[name] = text;
      var sel = document.getElementById('songSel');
      if (!sel.querySelector('option[value="' + name.replace(/"/g, '\\"') + '"]')) {
        var o = document.createElement('option');
        o.value = name; o.textContent = name + '（本地）';
        sel.appendChild(o);
      }
      sel.value = name;
      loadScoreText(text, name);
    };
    reader.readAsText(file, 'utf-8');
  }

  /* 拖拽文件 */
  (function () {
    var zone = document.getElementById('dropZone');
    zone.addEventListener('dragover', function (e) { e.preventDefault(); zone.classList.add('over'); });
    zone.addEventListener('dragleave', function () { zone.classList.remove('over'); });
    zone.addEventListener('drop', function (e) {
      e.preventDefault();
      zone.classList.remove('over');
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (f) readScoreFile(f);
    });
  })();

  /* 尺寸 */
  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      layoutFb(); layoutSt(); drawFb(performance.now());
      var bpmEl = document.getElementById('bpm');
      if (bpmEl.value !== String(current.bpm)) current.bpm = parseInt(bpmEl.value, 10) || current.bpm;
      current.notes = buildNotes(current).notes;
      updateTargetText();
    }, 120);
  });

  document.getElementById('bpm').addEventListener('input', function () {
    var v = parseInt(this.value, 10);
    if (v >= 40 && v <= 180) {
      current.bpm = v;
      var rebuilt = buildNotes(current);
      current.beat = rebuilt.beat;
      current.notes = rebuilt.notes;
      document.getElementById('scoreInfo').textContent =
        (current.type === 'arp' ? '分解和弦' : '单音旋律') + ' · ' + current.notes.length +
        ' 个音 · ' + v + ' BPM';
    }
  });

  /* 渲染循环 */
  function raf(now) {
    drawSt(now);
    drawFb(now);
    requestAnimationFrame(raf);
  }

  /* 初始化 */
  layoutFb();
  layoutSt();
  ensurePool(16);
  requestAnimationFrame(raf);

  var first = Object.keys(SONGS)[0];
  document.getElementById('songSel').value = first;
  loadScoreText(SONGS[first], first);
})();
