/* ================== 标签页切换 ================== */
(function () {
  var tabs = [].slice.call(document.querySelectorAll('.tab'));
  var pages = [].slice.call(document.querySelectorAll('.page'));
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      tabs.forEach(function (x) { x.classList.remove('on'); });
      pages.forEach(function (x) { x.classList.remove('on'); });
      t.classList.add('on');
      document.getElementById('page-' + t.dataset.page).classList.add('on');
      if (t.dataset.page === 'practice' || t.dataset.page === 'tuner') {
        setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 20);
      }
    });
  });
})();
/* ================== 节拍器 ================== */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var ac = null, noiseBuf = null, bus = null;
  /* 微信内置浏览器（X5/WKWebView）对高频短音频节点回收不稳定，进入安全模式 */
  var WX_SAFE = /MicroMessenger/i.test(navigator.userAgent || '') || /miniProgram/i.test(navigator.userAgent || '');
  var activeAudioNodes = [];

  function trackAudioNode(source, output) {
    if (!source) return;
    activeAudioNodes.push(source);
    source.onended = function () {
      try { source.disconnect(); } catch (e) {}
      if (output) { try { output.disconnect(); } catch (e) {} }
      var idx = activeAudioNodes.indexOf(source);
      if (idx >= 0) activeAudioNodes.splice(idx, 1);
    };
  }

  function stopAllAudioNodes() {
    activeAudioNodes.forEach(function (node) {
      try { node.onended = null; node.stop(); } catch (e) {}
      try { node.disconnect(); } catch (e) {}
    });
    activeAudioNodes.length = 0;
  }

  function makeIR(c, sec, decay) {
    var n = Math.floor(c.sampleRate * sec), buf = c.createBuffer(2, n, c.sampleRate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch);
      for (var i = 0; i < n; i++) {
        var t = i / n;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * 0.5;
      }
    }
    return buf;
  }

  function AC() {
    if (!ac) {
      var C = window.AudioContext || window.webkitAudioContext;
      ac = new C();
      var n = Math.floor(ac.sampleRate * 0.4);
      noiseBuf = ac.createBuffer(1, n, ac.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      /* 主总线：先压缩防爆音，再走一点点房间混响，听起来不干、不刺 */
      bus = ac.createGain();
      bus.gain.value = 2.2;
      var comp = ac.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 3.5;
      comp.attack.value = 0.003; comp.release.value = 0.15;
      var hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45;
      var dry = ac.createGain(); dry.gain.value = 1;
      var rev = ac.createConvolver(); rev.buffer = makeIR(ac, 0.30, 2.6);
      var wet = ac.createGain(); wet.gain.value = 0.09;
      bus.connect(comp);
      comp.connect(hp); hp.connect(dry); dry.connect(ac.destination);
      comp.connect(rev); rev.connect(wet); wet.connect(ac.destination);
    }
    if (ac.state === 'suspended') {
      var resumePromise = ac.resume();
      if (resumePromise && typeof resumePromise.catch === 'function') resumePromise.catch(function () {});
    }
    return ac;
  }

  var M = {
    bpm: 90, beats: 4, sub: 1, sound: 'click', vol: 0.75,
    accent: true, bell: true, accentOn: 0, accentPend: null, anim: 'ring', visBeat: 0,
    lastHitT: 0, hitCount: 0,
    run: false, next: 0, beat: 0, si: 0, bar: 0, timer: 0, queue: [],
    countIn: 0, cinLeft: 0, cinBeats: 0, cinTotal: 0, preLeft: 0, preActive: false, lastBeatT: 0, totalBeats: 0,
    tr: { on: false, bars: 8, step: 5, target: 160, cnt: 0, lastUp: 0 }
  };

  /* ---- 音色 ---- */
  function env(t, peak, atk, dec) {
    var g = AC().createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0004), t + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t + atk + dec);
    return g;
  }

  function tone(time, freq, dec, peak, type, atk) {
    var o = AC().createOscillator(), g = env(time, peak, atk || 0.002, dec);
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, time);
    o.connect(g); g.connect(bus);
    o.start(time); o.stop(time + dec + 0.06);
    trackAudioNode(o, g);
  }

  function noise(time, peak, freq, q, dec, hp) {
    var s = AC().createBufferSource(), f = AC().createBiquadFilter(), g = env(time, peak, 0.0015, dec);
    s.buffer = noiseBuf;
    f.type = hp ? 'highpass' : 'bandpass';
    f.frequency.setValueAtTime(freq, time);
    if (!hp) f.Q.value = q || 2;
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(time); s.stop(time + dec + 0.05);
    trackAudioNode(s, g);
  }

  /* 预备节的数拍声：固定用干净短咔哒，和正式音色区分，重拍略高 */
  function preTick(time, accent) {
    var v = M.vol;
    if (!v) return;
    var a = accent ? 1 : 0.62;
    tone(time, accent ? 1568 : 2093, 0.05, 0.22 * v * a, 'sine', 0.0012);
    tone(time, accent ? 3136 : 4186, 0.018, 0.05 * v * a, 'sine', 0.001);
  }

  function hit(time, accent) {
    var v = M.vol;
    if (!v) return;
    var a = accent ? 1 : 0.7;
    if (M.sound === 'wood') {
      noise(time, 0.40 * v * a, accent ? 1250 : 1700, 6.5, 0.055);
      tone(time, accent ? 560 : 760, 0.075, 0.20 * v * a, 'sine', 0.002);
      noise(time + 0.001, 0.09 * v * a, 3200, 8, 0.028);
    } else if (M.sound === 'click') {
      tone(time, accent ? 1568 : 2093, 0.045, 0.26 * v * a, 'sine', 0.0012);
      tone(time, accent ? 3136 : 4186, 0.018, 0.055 * v * a, 'sine', 0.001);
    } else if (M.sound === 'mech') {
      noise(time, 0.34 * v * a, 2600, 4, 0.020);
      tone(time, accent ? 1800 : 2400, 0.030, 0.17 * v * a, 'triangle', 0.001);
      noise(time + 0.013, 0.15 * v * a, 4200, 3, 0.016);
    } else if (M.sound === 'hat') {
      noise(time, 0.20 * v * a, 7800, 0.7, 0.06, true);
    } else {
      tone(time, accent ? 1318 : 1046, 0.075, 0.25 * v * a, 'sine', 0.005);
    }
    if (accent && M.bell) {
      tone(time, 2093, 0.34, 0.05 * v, 'sine', 0.005);
      tone(time, 3136, 0.17, 0.02 * v, 'sine', 0.005);
    }
  }

  function preview() {
    var keepBell = M.bell, keepVol = M.vol;
    M.bell = false; M.vol = keepVol * 0.75;
    hit(AC().currentTime + 0.03, false);
    M.vol = keepVol; M.bell = keepBell;
  }

  /* ---- 调度 ---- */
  function schedule() {
    var c = AC();
    var ahead = 0.12;
    var now = c.currentTime;
    /* 微信切后台/定时器被节流后，不能把漏掉的拍一次性补排，防止瞬间大量音频节点 */
    if (M.next < now - 0.25) {
      M.next = now + 0.06;
      M.queue.length = 0;
      M.lastHitT = now;
      M.lastBeatT = now;
    }
    /* 限制队列最大长度，防止内存暴涨 */
    const MAX_QUEUE = 40;
    while (M.next < c.currentTime + ahead && M.queue.length < MAX_QUEUE) {
      var strong = (M.si === 0);
      if (strong && M.beat === 0 && M.accentPend !== null) {
        M.accentOn = M.accentPend; M.accentPend = null;
        M.accent = M.accentOn !== 2;
        buildDots(); setAccHint('');
      }
      var isAcc = strong && (M.accentOn === 0 ? M.beat === 0 : M.accentOn === 1 ? true : false);
      var inPre = M.cinBeats > 0;
      var preLeft = 0;
      if (inPre) {
        if (strong) {
          preLeft = M.cinBeats;
          M.cinBeats--;
          preTick(M.next, M.beat === 0);
        } else if (M.sub > 1) preTick(M.next, false);
      } else if (strong) hit(M.next, isAcc);
      else if (M.sub > 1) {
        var keep = M.vol; M.vol = keep * 0.42; hit(M.next, false); M.vol = keep;
      }
      M.queue.push({ t: M.next, beat: strong ? M.beat : -1, acc: isAcc, bar: M.bar,
        tick: M.beat * M.sub + M.si, pre: inPre, preLeft: preLeft });
      M.si++;
      if (M.si >= M.sub) {
        M.si = 0;
        M.beat++;
        if (M.beat >= M.beats) { M.beat = 0; M.bar++; onBar(); }
      }
      M.next += (60 / M.bpm) / M.sub;
    }
  }

  function onBar() {
    if (M.cinBeats > 0 || M.preActive) return;
    var t = M.tr;
    t.cnt++;
    if (t.on && M.bpm < t.target && t.cnt % t.bars === 0) {
      var nv = Math.min(t.target, M.bpm + t.step);
      t.lastUp = nv;
      setBpm(nv);
      bumpBpm(nv);
    }
    updateStat();
  }

  function bumpBpm(v) {
    var num = $('mBpm');
    if (num) {
      num.classList.remove('bump');
      void num.offsetWidth;
      num.classList.add('bump');
      setTimeout(function () { num.classList.remove('bump'); }, 620);
    }
    var tip = $('trToast');
    if (tip) {
      tip.textContent = '速度 ↑ ' + v + ' BPM';
      tip.classList.add('on');
      clearTimeout(bumpBpm._t);
      bumpBpm._t = setTimeout(function () { tip.classList.remove('on'); }, 1400);
    }
    if (M.tr.on) {
      var s = $('trStat');
      if (s) s.classList.add('hot');
      setTimeout(function () { var e = $('trStat'); if (e) e.classList.remove('hot'); }, 900);
    }
  }

  /* ---- 视觉 ---- */
  function buildDots() {
    var row = $('beatRow');
    row.innerHTML = '';
    for (var i = 0; i < M.beats; i++) {
      var d = document.createElement('div');
      var isAcc = (M.accentOn === 0 && i === 0) || M.accentOn === 1;
      d.className = 'dot' + (isAcc ? ' accent' : '');
      d.textContent = i + 1;
      row.appendChild(d);
    }
  }

  function flashDot(i, acc) {
    var kids = $('beatRow').children, n = kids.length;
    for (var k = 0; k < n; k++) kids[k].className = kids[k].className
      .replace(/\s*(hit|tail1|tail2)/g, '');
    var d = kids[i];
    if (!d) return;
    void d.offsetWidth;
    d.classList.add('hit');
    if (kids[i - 1]) kids[i - 1].classList.add('tail1');
    if (kids[i - 2]) kids[i - 2].classList.add('tail2');
  }

  var pend = $('pendulum'), pctx = pend.getContext('2d');
  function layoutPend() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = pend.clientWidth || 600, h = 215;
    pend.style.width = w + 'px'; pend.style.height = h + 'px';
    pend.width = Math.round(w * dpr); pend.height = Math.round(h * dpr);
    pctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pend._w = w; pend._h = h;
  }

  function pulseOf(now) {
    if (!M.run) return 0;
    var dt = now - (M.lastHitT || M.lastBeatT);
    if (dt < 0) dt = 0;
    return Math.max(0, 1 - dt / 0.22);
  }

  function roundRect(x, y, w, h, r) {
    pctx.beginPath();
    pctx.moveTo(x + r, y);
    pctx.arcTo(x + w, y, x + w, y + h, r);
    pctx.arcTo(x + w, y + h, x, y + h, r);
    pctx.arcTo(x, y + h, x, y + h, r);
    pctx.arcTo(x, y, x + w, y, r);
    pctx.closePath();
  }

  function swingLift(ph, amp) {
    return amp * Math.sin(Math.PI * Math.min(ph, 1));
  }

  /* ---------- 1. 木鱼 ---------- */
  function drawMuyu(w, h, ph, pl, run) {
    var cx = w / 2, cy = h * 0.64;
    var w2 = Math.min(w * 0.15, h * 0.38, 76), h2 = w2 * 0.60;
    if (pl > 0) {
      for (var k = 0; k < 2; k++) {
        var t = 1 - pl + k * 0.3;
        if (t <= 0 || t > 1) continue;
        pctx.strokeStyle = 'rgba(255,179,71,' + (0.30 * (1 - t)).toFixed(3) + ')';
        pctx.lineWidth = 2;
        var rr2 = w2 * 1.02 + t * w2 * 1.25;
        pctx.beginPath();
        pctx.ellipse(cx, cy, rr2, rr2 * 0.46, 0, 0, 6.2832);
        pctx.stroke();
      }
    }
    pctx.fillStyle = 'rgba(0,0,0,.34)';
    pctx.beginPath(); pctx.ellipse(cx + w2 * 0.05, cy + h2 * 1.18, w2 * 0.88, h2 * 0.14, 0, 0, 6.2832); pctx.fill();
    var A = { x: cx + w2 * 0.80, y: cy - h2 * 0.40 };
    pctx.beginPath();
    pctx.moveTo(A.x, A.y);
    pctx.bezierCurveTo(cx + w2 * 0.62, cy - h2 * 0.92, cx + w2 * 0.28, cy - h2 * 1.02, cx - w2 * 0.06, cy - h2 * 1.00);
    pctx.bezierCurveTo(cx - w2 * 0.62, cy - h2 * 0.96, cx - w2 * 0.94, cy - h2 * 0.46, cx - w2 * 0.92, cy + h2 * 0.10);
    pctx.bezierCurveTo(cx - w2 * 0.90, cy + h2 * 0.62, cx - w2 * 0.62, cy + h2 * 0.98, cx - w2 * 0.18, cy + h2 * 1.00);
    pctx.bezierCurveTo(cx + w2 * 0.26, cy + h2 * 1.00, cx + w2 * 0.62, cy + h2 * 0.86, cx + w2 * 0.84, cy + h2 * 0.36);
    pctx.bezierCurveTo(cx + w2 * 0.92, cy + h2 * 0.10, cx + w2 * 0.87, cy - h2 * 0.16, A.x, A.y);
    pctx.closePath();
    var bg = pctx.createLinearGradient(cx - w2 * 0.9, cy - h2, cx + w2 * 0.6, cy + h2 * 1.1);
    bg.addColorStop(0, '#dda264'); bg.addColorStop(0.36, '#b3762f');
    bg.addColorStop(0.76, '#7d4715'); bg.addColorStop(1, '#4a2608');
    pctx.fillStyle = bg; pctx.fill();
    pctx.strokeStyle = 'rgba(30,15,4,.5)'; pctx.lineWidth = 2; pctx.stroke();
    pctx.save(); pctx.clip();
    var ig = pctx.createLinearGradient(cx, cy - h2, cx, cy + h2);
    ig.addColorStop(0, 'rgba(255,228,180,.20)');
    ig.addColorStop(0.5, 'rgba(0,0,0,0)');
    ig.addColorStop(1, 'rgba(0,0,0,.34)');
    pctx.fillStyle = ig; pctx.fillRect(cx - w2 * 1.2, cy - h2 * 1.2, w2 * 2.4, h2 * 2.4);
    pctx.restore();
    var ML = { x: cx - w2 * 0.78, y: cy + h2 * 0.46 };
    pctx.beginPath();
    pctx.moveTo(ML.x, ML.y);
    pctx.quadraticCurveTo(cx - w2 * 0.04, cy - h2 * 0.02, A.x, A.y);
    pctx.quadraticCurveTo(cx - w2 * 0.10, cy + h2 * 0.46, ML.x, ML.y);
    pctx.closePath();
    var mg = pctx.createLinearGradient(cx, cy - h2 * 0.3, cx, cy + h2 * 0.4);
    mg.addColorStop(0, '#2b1305'); mg.addColorStop(0.5, '#120801'); mg.addColorStop(1, '#3a1a06');
    pctx.fillStyle = mg; pctx.fill();
    pctx.beginPath();
    pctx.moveTo(ML.x, ML.y);
    pctx.quadraticCurveTo(cx - w2 * 0.10, cy + h2 * 0.46, A.x, A.y);
    pctx.strokeStyle = 'rgba(200,142,76,.50)'; pctx.lineWidth = h2 * 0.10; pctx.lineCap = 'butt';
    pctx.stroke();
    pctx.beginPath();
    pctx.moveTo(ML.x, ML.y);
    pctx.quadraticCurveTo(cx - w2 * 0.04, cy - h2 * 0.02, A.x, A.y);
    pctx.strokeStyle = 'rgba(56,26,6,.45)'; pctx.lineWidth = 1.4; pctx.lineCap = 'round';
    pctx.stroke();
    pctx.strokeStyle = 'rgba(122,70,24,.75)'; pctx.lineWidth = 2;
    pctx.beginPath(); pctx.arc(ML.x + w2 * 0.02, ML.y - h2 * 0.02, h2 * 0.15, 0.5, 6.0); pctx.stroke();
    pctx.strokeStyle = 'rgba(255,214,150,.22)'; pctx.lineWidth = 1.1;
    pctx.beginPath(); pctx.arc(ML.x + w2 * 0.02, ML.y - h2 * 0.02, h2 * 0.15, 3.6, 5.6); pctx.stroke();
    pctx.strokeStyle = 'rgba(126,74,28,.62)'; pctx.lineWidth = 2.2;
    pctx.beginPath(); pctx.arc(cx - w2 * 1.00, cy + h2 * 0.70, h2 * 0.26, -0.9, 4.2); pctx.stroke();
    pctx.beginPath(); pctx.arc(cx - w2 * 1.00, cy + h2 * 0.70, h2 * 0.12, -0.7, 4.0); pctx.stroke();
    pctx.strokeStyle = 'rgba(88,44,12,.18)'; pctx.lineWidth = 1.4;
    pctx.beginPath();
    pctx.moveTo(cx - w2 * 0.30, cy - h2 * 0.86);
    pctx.bezierCurveTo(cx + w2 * 0.16, cy - h2 * 0.88, cx + w2 * 0.56, cy - h2 * 0.62, cx + w2 * 0.68, cy - h2 * 0.40);
    pctx.stroke();
    pctx.beginPath();
    pctx.moveTo(cx - w2 * 0.52, cy - h2 * 0.62);
    pctx.bezierCurveTo(cx - w2 * 0.10, cy - h2 * 0.64, cx + w2 * 0.24, cy - h2 * 0.50, cx + w2 * 0.40, cy - h2 * 0.34);
    pctx.stroke();
    pctx.fillStyle = 'rgba(255,236,196,.24)';
    pctx.beginPath();
    pctx.ellipse(cx - w2 * 0.34, cy - h2 * 0.62, w2 * 0.30, h2 * 0.13, -0.34, 0, 6.2832);
    pctx.fill();
    var T = { x: cx - w2 * 0.45, y: cy - h2 * 0.98 };
    var P = { x: cx - w2 * 1.20, y: cy + h2 * 1.32 };
    var a0 = Math.atan2(T.y - P.y, T.x - P.x);
    var ang = a0 - (run ? swingLift(ph, 0.30) : 0.26);
    var hr = Math.max(6, w2 * 0.105);
    var L = Math.sqrt((T.x - P.x) * (T.x - P.x) + (T.y - P.y) * (T.y - P.y));
    var ex = P.x + Math.cos(ang) * L, ey = P.y + Math.sin(ang) * L;
    var nx = -Math.sin(ang), ny = Math.cos(ang);
    pctx.beginPath();
    pctx.moveTo(P.x + nx * 2.2, P.y + ny * 2.2);
    pctx.lineTo(ex + nx * 1.0, ey + ny * 1.0);
    pctx.lineTo(ex - nx * 1.0, ey - ny * 1.0);
    pctx.lineTo(P.x - nx * 2.2, P.y - ny * 2.2);
    pctx.closePath();
    var rg = pctx.createLinearGradient(P.x, P.y, ex, ey);
    rg.addColorStop(0, '#7d5525'); rg.addColorStop(0.55, '#c79a5f'); rg.addColorStop(1, '#edd7b4');
    pctx.fillStyle = rg; pctx.fill();
    var hg = pctx.createRadialGradient(ex - hr * 0.35, ey - hr * 0.38, hr * 0.12, ex, ey, hr);
    hg.addColorStop(0, '#fffdf6'); hg.addColorStop(0.62, '#f2e2c6'); hg.addColorStop(1, '#c2a173');
    pctx.fillStyle = hg;
    pctx.beginPath(); pctx.arc(ex, ey, hr, 0, 6.2832); pctx.fill();
    pctx.strokeStyle = 'rgba(90,55,20,.25)'; pctx.lineWidth = 1; pctx.stroke();
  }

  /* ---------- 2. 机械节拍器 ---------- */
  function drawPendulum(w, h, bf, pl, run) {
    var cx = w / 2;
    var botY = h * 0.84, topY = h * 0.16;
    var H = botY - topY;
    var halfB = Math.min(w * 0.155, 92);
    var halfT = halfB * 0.20;
    var baseH = H * 0.20;
    var halfBaseB = halfB * 1.14, halfBaseT = halfB * 1.02;
    var shellBot = botY - baseH;
    pctx.fillStyle = 'rgba(0,0,0,.35)';
    pctx.beginPath(); pctx.ellipse(cx, botY + 4, halfBaseB * 1.02, 5, 0, 0, 6.2832); pctx.fill();
    pctx.beginPath();
    pctx.moveTo(cx - halfBaseT, shellBot);
    pctx.lineTo(cx + halfBaseT, shellBot);
    pctx.lineTo(cx + halfBaseB, botY);
    pctx.lineTo(cx - halfBaseB, botY);
    pctx.closePath();
    var bd = pctx.createLinearGradient(cx - halfBaseB, shellBot, cx + halfBaseB, botY);
    bd.addColorStop(0, '#8a5a2c'); bd.addColorStop(0.30, '#b9823f');
    bd.addColorStop(0.62, '#7c4a1e'); bd.addColorStop(1, '#4d2a0e');
    pctx.fillStyle = bd; pctx.fill();
    pctx.strokeStyle = 'rgba(28,14,4,.55)'; pctx.lineWidth = 1.2; pctx.stroke();
    pctx.save(); pctx.clip();
    pctx.strokeStyle = 'rgba(60,30,8,.22)'; pctx.lineWidth = 1.2;
    for (var gi = 0; gi < 5; gi++) {
      var yy = shellBot + baseH * (0.18 + gi * 0.17);
      pctx.beginPath();
      pctx.moveTo(cx - halfBaseB, yy);
      pctx.bezierCurveTo(cx - halfBaseB * 0.3, yy - 2.4, cx + halfBaseB * 0.3, yy + 2.4, cx + halfBaseB, yy - 1);
      pctx.stroke();
    }
    pctx.restore();
    pctx.strokeStyle = 'rgba(255,214,150,.45)'; pctx.lineWidth = 1.6;
    pctx.beginPath(); pctx.moveTo(cx - halfBaseT, shellBot + 1); pctx.lineTo(cx + halfBaseT, shellBot + 1); pctx.stroke();
    pctx.fillStyle = '#12151c';
    roundRect(cx - halfBaseB * 0.78, botY - 1, halfBaseB * 0.30, 6, 2.5); pctx.fill();
    roundRect(cx + halfBaseB * 0.48, botY - 1, halfBaseB * 0.30, 6, 2.5); pctx.fill();
    pctx.beginPath();
    pctx.moveTo(cx - halfT, topY);
    pctx.lineTo(cx + halfT, topY);
    pctx.lineTo(cx + halfB, shellBot);
    pctx.lineTo(cx - halfB, shellBot);
    pctx.closePath();
    var cg = pctx.createLinearGradient(cx - halfB, topY, cx + halfB, shellBot);
    cg.addColorStop(0, '#5b3613'); cg.addColorStop(0.32, '#3a2110');
    cg.addColorStop(0.66, '#22140a'); cg.addColorStop(1, '#150c06');
    pctx.fillStyle = cg; pctx.fill();
    pctx.strokeStyle = run ? 'rgba(255,179,71,.75)' : 'rgba(255,214,150,.28)';
    pctx.lineWidth = 1.6; pctx.stroke();
    pctx.save(); pctx.clip();
    pctx.strokeStyle = 'rgba(255,200,140,.07)'; pctx.lineWidth = 1;
    for (var gk = -4; gk <= 4; gk++) {
      pctx.beginPath();
      pctx.moveTo(cx + gk * halfT * 0.8, topY);
      pctx.lineTo(cx + gk * halfB * 0.9, shellBot);
      pctx.stroke();
    }
    pctx.restore();
    pctx.beginPath();
    pctx.moveTo(cx - halfT * 1.5, topY);
    pctx.lineTo(cx, topY - H * 0.075);
    pctx.lineTo(cx + halfT * 1.5, topY);
    pctx.closePath();
    var tg = pctx.createLinearGradient(cx - halfT, topY - H * 0.08, cx + halfT, topY);
    tg.addColorStop(0, '#8a5a2c'); tg.addColorStop(1, '#4a2a12');
    pctx.fillStyle = tg; pctx.fill();
    var stripW = Math.max(15, w * 0.017), stripT = topY + H * 0.05, stripB = shellBot - 3;
    var sd = pctx.createLinearGradient(cx - stripW / 2, 0, cx + stripW / 2, 0);
    sd.addColorStop(0, '#cfc9b8'); sd.addColorStop(0.35, '#f4efe2');
    sd.addColorStop(0.7, '#ded8c7'); sd.addColorStop(1, '#b3ac9a');
    pctx.fillStyle = sd;
    roundRect(cx - stripW / 2, stripT, stripW, stripB - stripT, 2.5); pctx.fill();
    pctx.strokeStyle = 'rgba(40,32,20,.55)'; pctx.lineWidth = 1;
    var nTick = 16;
    for (var ti = 1; ti < nTick; ti++) {
      var ty2 = stripT + (stripB - stripT) * ti / nTick;
      var long = ti % 5 === 0;
      pctx.beginPath();
      pctx.moveTo(cx - stripW * 0.42, ty2);
      pctx.lineTo(cx + (long ? stripW * 0.42 : stripW * 0.12), ty2);
      pctx.stroke();
    }
    var pivotY = topY + H * 0.09, Lp = H * 0.72;
    var ang = Math.cos(Math.PI * bf) * (run ? 0.50 : 0.17);
    var x2 = cx + Math.sin(ang) * Lp, y2 = pivotY + Math.cos(ang) * Lp;
    pctx.strokeStyle = run ? '#e6e9ef' : '#8d939f';
    pctx.lineWidth = 2.2; pctx.lineCap = 'round';
    pctx.beginPath(); pctx.moveTo(cx, pivotY); pctx.lineTo(x2, y2); pctx.stroke();
    var wx = cx + Math.sin(ang) * Lp * 0.62, wy = pivotY + Math.cos(ang) * Lp * 0.62;
    var wr = Math.max(7, stripW * 0.62);
    pctx.save(); pctx.translate(wx, wy); pctx.rotate(ang);
    var wg = pctx.createLinearGradient(-wr, -wr, wr, wr);
    wg.addColorStop(0, run ? '#f6d9a8' : '#9aa1ad');
    wg.addColorStop(1, run ? '#b8823c' : '#616875');
    pctx.fillStyle = wg;
    roundRect(-wr, -wr * 0.78, wr * 2, wr * 1.56, 2.4); pctx.fill();
    pctx.strokeStyle = 'rgba(30,20,10,.5)'; pctx.lineWidth = 1; pctx.stroke();
    pctx.fillStyle = 'rgba(40,28,14,.75)';
    for (var di = 0; di < 4; di++) {
      pctx.beginPath();
      pctx.arc((di % 2 ? 1 : -1) * wr * 0.45, (di < 2 ? -1 : 1) * wr * 0.30, Math.max(1.1, wr * 0.13), 0, 6.2832);
      pctx.fill();
    }
    pctx.restore();
    pctx.fillStyle = '#c9ced8';
    pctx.beginPath(); pctx.arc(cx, pivotY, 2.6, 0, 6.2832); pctx.fill();
    var kx = cx + halfBaseB * 0.86, ky = shellBot + baseH * 0.42;
    pctx.strokeStyle = '#b9bfc9'; pctx.lineWidth = 2.2;
    pctx.beginPath(); pctx.moveTo(cx + halfBaseT * 0.86, ky); pctx.lineTo(kx, ky); pctx.stroke();
    pctx.beginPath(); pctx.arc(kx + 4, ky, 5.2, 0, 6.2832); pctx.stroke();
    pctx.strokeStyle = '#dfe4ec'; pctx.lineWidth = 1.4;
    pctx.beginPath(); pctx.arc(kx + 4, ky, 5.2, -1.2, 1.0); pctx.stroke();
  }

  var THEME_PAL = {
    modern: {ghost:0.5, a1:'#3d7bf0', a2:'#8b5cf6', a3:'#f59e0b', base:'rgba(61,123,240,.12)',
      tickS:'rgba(255,255,255,.96)', tickW:'rgba(255,255,255,.62)',
      up:'rgba(61,123,240,.30)', up2:'rgba(139,92,246,.18)',
      light:'#1d2433', lightOn:'#3d7bf0', glow:'rgba(91,124,250,.5)',
      passBeat:'rgba(61,123,240,.30)', passSub:'rgba(139,92,246,.22)',
      center:'#1d2433', label:'rgba(102,112,138,.95)', sub:'rgba(61,123,240,.9)',
      halo:'rgba(91,124,250,.14)', halo2:'rgba(139,92,246,.06)'},
    cyber: {ghost:0.55, a1:'#00e5ff', a2:'#ff2bd6', a3:'#ffe14d', base:'rgba(0,229,255,.10)',
      tickS:'rgba(4,2,10,.95)', tickW:'rgba(4,2,10,.55)',
      up:'rgba(0,229,255,.35)', up2:'rgba(0,229,255,.18)',
      light:'#ffffff', lightOn:'#d8feff', glow:'rgba(0,229,255,.95)',
      passBeat:'rgba(0,229,255,.35)', passSub:'rgba(255,43,214,.28)',
      center:'#e4fbff', label:'rgba(121,215,230,.9)', sub:'rgba(255,43,214,.9)',
      halo:'rgba(255,43,214,.18)', halo2:'rgba(0,229,255,.06)'},
    retro: {ghost:0.52, a1:'#2f7268', a2:'#c4592b', a3:'#e3a83c', base:'rgba(47,114,104,.16)',
      tickS:'rgba(250,242,224,.95)', tickW:'rgba(250,242,224,.60)',
      up:'rgba(47,114,104,.34)', up2:'rgba(47,114,104,.18)',
      light:'#2b241c', lightOn:'#c4592b', glow:'rgba(196,89,43,.55)',
      passBeat:'rgba(47,114,104,.34)', passSub:'rgba(196,89,43,.18)',
      center:'#2b241c', label:'rgba(107,92,72,.9)', sub:'rgba(196,89,43,.85)',
      halo:'rgba(196,89,43,.14)', halo2:'rgba(47,114,104,.06)'},
    forest: {ghost:0.52, a1:'#2f9e5f', a2:'#8bc34a', a3:'#f0b429', base:'rgba(47,158,95,.14)',
      tickS:'rgba(252,255,244,.95)', tickW:'rgba(252,255,244,.62)',
      up:'rgba(47,158,95,.30)', up2:'rgba(139,195,74,.20)',
      light:'#1f3a26', lightOn:'#237a49', glow:'rgba(47,158,95,.5)',
      passBeat:'rgba(47,158,95,.30)', passSub:'rgba(240,180,41,.24)',
      center:'#1f3a26', label:'rgba(95,124,102,.9)', sub:'rgba(47,158,95,.85)',
      halo:'rgba(47,158,95,.14)', halo2:'rgba(240,180,41,.06)'},
    fresh: {ghost:0.52, a1:'#3aa79c', a2:'#6fa8dc', a3:'#ffb27a', base:'rgba(58,167,156,.16)',
      tickS:'rgba(255,255,255,.95)', tickW:'rgba(255,255,255,.62)',
      up:'rgba(58,167,156,.30)', up2:'rgba(111,168,220,.18)',
      light:'#255049', lightOn:'#1f7d76', glow:'rgba(58,167,156,.5)',
      passBeat:'rgba(58,167,156,.30)', passSub:'rgba(111,168,220,.24)',
      center:'#255049', label:'rgba(111,140,133,.9)', sub:'rgba(58,167,156,.85)',
      halo:'rgba(58,167,156,.14)', halo2:'rgba(111,168,220,.06)'},
    mono: {a1:'#ffffff', a2:'#b9c0cc', a3:'#5d6672', base:'rgba(255,255,255,.10)',
      tickS:'rgba(0,0,0,.95)', tickW:'rgba(0,0,0,.55)',
      up:'rgba(255,255,255,.35)', up2:'rgba(255,255,255,.18)',
      light:'#ffffff', lightOn:'#dfe4ec', glow:'rgba(255,255,255,.6)',
      passBeat:'rgba(255,255,255,.35)', passSub:'rgba(255,255,255,.18)',
      center:'#f2f4f7', label:'rgba(142,147,156,.95)', sub:'rgba(200,206,216,.9)',
      halo:'rgba(255,255,255,.10)', halo2:'rgba(255,255,255,.03)'}
  };
  var PAL = Object.assign({}, THEME_PAL.modern);
  window.__setPal = function (id) { PAL = Object.assign({}, THEME_PAL[id] || THEME_PAL.modern); };
  window.__palPatch = function (o) {
    for (var k in o) if (o[k]) PAL[k] = o[k];
    if (o.a1 && !o.a3) PAL.a3 = o.a1;
    if (o.a1 && PAL.halo) PAL.halo = hexA(o.a1, .17);
    if (o.a2 && PAL.halo2) PAL.halo2 = hexA(o.a2, .07);
  };
  function hexA(hex, a) {
    hex = String(hex).replace('#', '');
    if (hex.length === 3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2];
    var n = parseInt(hex, 16);
    return 'rgba(' + ((n>>16)&255) + ',' + ((n>>8)&255) + ',' + (n&255) + ',' + a + ')';
  }

  function paintRing(ctx, w, h, st, pal, run, tickIdx, radius) {
    var pctx = ctx, M = st, PAL = pal;
    var isMainRing = !radius;
    var inPre = run && (M.cinBeats > 0 || M.preActive);
    var cx = w / 2;
    var cy = isMainRing ? (inPre ? h * 0.6 : h * 0.5) : h * 0.5;
    var R = radius || (inPre ? Math.min(w * 0.18, h * 0.3, 70) : Math.min(w * 0.2, h * 0.38, 92));
    var nb = Math.max(1, M.beats || 4) || 1, sub = Math.max(1, M.sub || 1) || 1;
    var total = Math.max(1, nb * sub);
    var step = 6.2832 / total;
    var cur = Math.max(0, Math.min(total, tickIdx || 0));
    var gapBeat = step * 0.16;
    var gapSub = step * 0.055;
    function segColor(bi, isDown) {
      if (isDown) return PAL.a3;
      return (bi % 2 === 1) ? PAL.a1 : PAL.a2;
    }
    for (var i = 0; i < total; i++) {
      var isBeat = (i % sub === 0);
      var bi = Math.floor(i / sub);
      var g = isBeat ? gapBeat : gapSub;
      var s0 = -Math.PI / 2 + i * step + g / 2;
      var s1 = -Math.PI / 2 + (i + 1) * step - g / 2;
      var col = segColor(bi, bi === 0);
      var lw = (bi === 0) ? 11.5 : 10;
      pctx.globalAlpha = (PAL.ghost || 0.42);
      pctx.strokeStyle = col; pctx.lineWidth = lw; pctx.lineCap = 'butt';
      pctx.beginPath(); pctx.arc(cx, cy, R, s0, Math.max(s0 + 0.002, s1)); pctx.stroke();
      if (run && cur > i) {
        var frac = Math.min(1, cur - i);
        pctx.globalAlpha = 1;
        pctx.strokeStyle = col;
        if (frac >= 0.999) {
          pctx.beginPath(); pctx.arc(cx, cy, R, s0, s1); pctx.stroke();
        } else {
          pctx.beginPath(); pctx.arc(cx, cy, R, s0, s0 + (s1 - s0) * frac); pctx.stroke();
        }
      }
      pctx.globalAlpha = 1;
    }
    for (var k = 0; k < nb; k++) {
      var ak = -Math.PI / 2 + k * step * sub;
      var down = (k === 0);
      pctx.strokeStyle = PAL.center;
      pctx.globalAlpha = down ? 1 : 0.72;
      pctx.lineWidth = down ? 2.6 : 2;
      pctx.lineCap = 'round';
      pctx.beginPath();
      pctx.moveTo(cx + Math.cos(ak) * (R - 11), cy + Math.sin(ak) * (R - 11));
      pctx.lineTo(cx + Math.cos(ak) * (R + 12), cy + Math.sin(ak) * (R + 12));
      pctx.stroke();
      pctx.globalAlpha = 1;
    }
    for (var i = 0; i < total; i++) {
      var a = -Math.PI / 2 + i * step;
      var ax = cx + Math.cos(a) * (R + 12), ay = cy + Math.sin(a) * (R + 12);
      var isBeatD = (i % sub === 0);
      var base = isBeatD ? 3.5 : 2.7;
      var back = run ? (cur - i) : -1;
      if (run && back >= 0 && back < 1) {
        pctx.shadowColor = PAL.glow; pctx.shadowBlur = 15;
        pctx.fillStyle = isBeatD ? PAL.light : PAL.lightOn;
        pctx.beginPath(); pctx.arc(ax, ay, base + 1.9, 0, 6.2832); pctx.fill();
        pctx.shadowBlur = 0;
      } else if (run && back >= 1 && back < 2) {
        pctx.fillStyle = PAL.glow;
        pctx.globalAlpha = 0.55;
        pctx.beginPath(); pctx.arc(ax, ay, base + 0.6, 0, 6.2832); pctx.fill();
        pctx.globalAlpha = 1;
      } else if (run && back >= 2 && back < 3) {
        pctx.fillStyle = PAL.glow;
        pctx.globalAlpha = 0.22;
        pctx.beginPath(); pctx.arc(ax, ay, base + 0.1, 0, 6.2832); pctx.fill();
        pctx.globalAlpha = 1;
      } else {
        pctx.fillStyle = isBeatD ? PAL.up : PAL.up2;
        pctx.beginPath(); pctx.arc(ax, ay, base, 0, 6.2832); pctx.fill();
      }
    }
    if (run) {
      var ah = -Math.PI / 2 + (cur / total) * 6.2832;
      pctx.shadowColor = PAL.light; pctx.shadowBlur = 10;
      pctx.fillStyle = '#ffffff';
      pctx.beginPath();
      pctx.arc(cx + Math.cos(ah) * R, cy + Math.sin(ah) * R, 3.6, 0, 6.2832);
      pctx.fill();
      pctx.shadowBlur = 0;
    }
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    if (inPre) {
      pctx.fillStyle = PAL.lightOn;
      pctx.font = '700 30px -apple-system,BlinkMacSystemFont,sans-serif';
      pctx.fillText(String(Math.max(1, M.preLeft || 1)), cx, cy - 10);
      pctx.fillStyle = PAL.label;
      pctx.font = '600 12.5px -apple-system,BlinkMacSystemFont,sans-serif';
      pctx.fillText('预备', cx, cy + 14);
      return;
    }
    pctx.fillStyle = run ? PAL.center : PAL.label;
    pctx.font = '700 32px -apple-system,BlinkMacSystemFont,sans-serif';
    var beatNo = Math.min(nb, Math.floor(cur / sub) + 1);
    pctx.fillText(run ? String(beatNo) : '—', cx, cy - 10);
    pctx.fillStyle = PAL.label;
    pctx.font = '600 13px -apple-system,BlinkMacSystemFont,sans-serif';
    pctx.fillText('/ ' + nb, cx, cy + 14);
    if (sub > 1) {
      pctx.fillStyle = PAL.sub;
      pctx.font = '600 11.5px -apple-system,BlinkMacSystemFont,sans-serif';
      pctx.fillText(total + ' 格', cx, cy + 32);
    }
  }

  function drawRing(w, h, ph, pl, run, tickIdx) {
    paintRing(pctx, w, h, M, PAL, run, tickIdx);
  }

  var BEAT_RING = {
    mount: function (canvas, opts) {
      if (!canvas || !canvas.getContext) return null;
      var ctx = canvas.getContext('2d');
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var st = { beats: 4, sub: 1, run: false, cinBeats: 0, preActive: false, preLeft: 0 };
      var phase = 0, last = 0, lastDraw = 0, raf = 0;
      function resize() {
        var w = canvas.clientWidth || 200, h = canvas.clientHeight || 188;
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      function frame(now) {
        raf = requestAnimationFrame(frame);
        if (WX_SAFE && now - lastDraw < 33) return;
        lastDraw = now;
        if (!last) last = now;
        var dt = Math.min(0.05, (now - last) / 1000); last = now;
        var bpm = 90, run = false, beats = 4, sub = 1;
        try {
          if (opts.getBpm) bpm = Number(opts.getBpm()) || 90;
          if (opts.isRunning) run = !!opts.isRunning();
          if (opts.getBeats) beats = Number(opts.getBeats()) || 4;
          if (opts.getSub) sub = Number(opts.getSub()) || 1;
        } catch (e) {}
        st.beats = beats; st.sub = sub; st.run = run;
        var total = Math.max(1, beats * sub);
        phase = run ? (phase + dt * (bpm / 60) * sub) % total : 0;
        var w = canvas.clientWidth || 200, h = canvas.clientHeight || 188;
        if (!w || !h) return;
        if (canvas.width !== Math.round(w * dpr)) resize();
        ctx.clearRect(0, 0, w, h);
        paintRing(ctx, w, h, st, PAL, run, phase, Math.min(w * 0.30, h * 0.34, 54));
      }
      resize();
      raf = requestAnimationFrame(frame);
      return { stop: function () { cancelAnimationFrame(raf); }, getPhase: function () { return phase; } };
    }
  };
  window.BEAT_RING = BEAT_RING;

  function guitarPracticeOn() {
    var b = $('btnPractice');
    return !!(b && (b.classList.contains('playing') || /结束/.test(b.textContent)));
  }
  function pianoPracticeOn() {
    var b = $('pianoBtnPractice');
    return !!(b && (b.classList.contains('playing') || /结束/.test(b.textContent)));
  }

  function mountPageRings() {
    var g = $('gRing');
    if (g) window.__pageRings = window.__pageRings || {};
    if (g) window.__pageRings.g = BEAT_RING.mount(g, {
      getBpm: function () {
        if (guitarPracticeOn()) { var b = $('bpm'); return b ? Number(b.value) : 90; }
        if (M.run) return M.bpm;
        var b2 = $('bpm'); return b2 ? Number(b2.value) : 90;
      },
      isRunning: function () { return guitarPracticeOn() || M.run; },
      getBeats: function () { return guitarPracticeOn() ? 4 : M.beats; },
      getSub: function () { return guitarPracticeOn() ? 1 : M.sub; }
    });
    var p = $('pRing');
    if (p) window.__pageRings.p = BEAT_RING.mount(p, {
      getBpm: function () {
        if (pianoPracticeOn()) { var b = $('pianoBpm'); return b ? Number(b.value) : 80; }
        if (M.run) return M.bpm;
        var b2 = $('pianoBpm'); return b2 ? Number(b2.value) : 80;
      },
      isRunning: function () { return pianoPracticeOn() || M.run; },
      getBeats: function () { return pianoPracticeOn() ? 4 : M.beats; },
      getSub: function () { return pianoPracticeOn() ? 1 : M.sub; }
    });
  }
  mountPageRings();

  (function () {
    var KEY = 'gt_page_ring_pos_v1';
    var store = {};
    try { store = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { store = {}; }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
    function clamp(v, max) { return Math.max(0, Math.min(max, v)); }
    function currentPageId() { var on = document.querySelector('.page.on'); return on ? on.id : ''; }
    var PAGE_OF = { g: 'page-practice', p: 'page-piano' };
    var EST = { g: { w: 230, h: 250 }, p: { w: 200, h: 210 } };
    function ringEl(canvas) { return canvas.closest('.beatRingStage') || canvas.closest('.keyMapRing') || canvas; }
    function syncVisibility() {
      ['g', 'p'].forEach(function (k) {
        var c = k === 'g' ? $('gRing') : $('pRing');
        if (!c) return;
        var el = ringEl(c);
        if (el.parentNode === document.body) {
          el.style.display = (currentPageId() === PAGE_OF[k]) ? '' : 'none';
        }
      });
    }
    function floatToBody(el, x, y) {
      if (el.parentNode !== document.body) document.body.appendChild(el);
      el.classList.add('ringFloating');
      el.style.position = 'fixed';
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.style.zIndex = '900';
      el.style.margin = '0';
    }
    function applySaved(canvas, key) {
      var p = store[key];
      if (!p || typeof p.x !== 'number' || typeof p.y !== 'number') return;
      var el = ringEl(canvas), e = EST[key] || { w: 220, h: 220 };
      floatToBody(el, clamp(p.x, window.innerWidth - e.w), clamp(p.y, window.innerHeight - e.h));
    }
    function makeDraggable(canvas, key) {
      if (!canvas) return;
      var dragEl = ringEl(canvas);
      var origParent = dragEl.parentNode;
      var origNext = dragEl.nextSibling;
      dragEl.classList.add('ringDrag');
      applySaved(canvas, key);
      var dragging = false, moved = false, sx = 0, sy = 0, ox = 0, oy = 0;
      canvas.addEventListener('pointerdown', function (e) {
        dragging = true; moved = false;
        sx = e.clientX; sy = e.clientY;
        var r0 = dragEl.getBoundingClientRect();
        ox = r0.left; oy = r0.top;
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        e.preventDefault();
      });
      canvas.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (!moved && Math.abs(dx) + Math.abs(dy) > 4) {
          moved = true;
          floatToBody(dragEl, ox, oy);
        }
        if (!moved) return;
        var w = dragEl.offsetWidth || (EST[key] && EST[key].w) || 220;
        var h = dragEl.offsetHeight || (EST[key] && EST[key].h) || 220;
        dragEl.style.left = clamp(ox + dx, window.innerWidth - w) + 'px';
        dragEl.style.top = clamp(oy + dy, window.innerHeight - h) + 'px';
      });
      function endDrag(e) {
        if (!dragging) return;
        dragging = false;
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        if (moved) {
          var r = dragEl.getBoundingClientRect();
          store[key] = { x: Math.round(r.left), y: Math.round(r.top) };
          save();
        }
      }
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);
      dragEl.addEventListener('dblclick', function () {
        delete store[key]; save();
        if (origParent && origParent !== dragEl.parentNode) {
          origParent.insertBefore(dragEl, origNext);
        }
        dragEl.classList.remove('ringFloating');
        dragEl.style.position = ''; dragEl.style.left = ''; dragEl.style.top = '';
        dragEl.style.zIndex = ''; dragEl.style.margin = ''; dragEl.style.display = '';
      });
    }
    makeDraggable($('gRing'), 'g');
    makeDraggable($('pRing'), 'p');
    document.querySelectorAll('.tab').forEach(function (t) {
      t.addEventListener('click', function () { setTimeout(syncVisibility, 80); });
    });
    syncVisibility();
    window.addEventListener('resize', function () {
      ['g', 'p'].forEach(function (k) {
        var c = k === 'g' ? $('gRing') : $('pRing');
        if (!c) return;
        var el = ringEl(c);
        if (el.parentNode === document.body && el.classList.contains('ringFloating')) {
          var w = el.offsetWidth || (EST[k] && EST[k].w) || 220;
          var h = el.offsetHeight || (EST[k] && EST[k].h) || 220;
          var l = parseFloat(el.style.left) || 0, t = parseFloat(el.style.top) || 0;
          el.style.left = clamp(l, window.innerWidth - w) + 'px';
          el.style.top = clamp(t, window.innerHeight - h) + 'px';
        }
      });
    });
  })();

  /* ---------- 5. 三角铁（吊绳 + 金属光泽 + 落槌微颤） ---------- */
  function drawTriangle(w, h, ph, pl, run) {
    var cx = w / 2 - w * 0.02, cy = h * 0.60;
    var R = Math.min(w * 0.095, h * 0.32, 68);
    var wob = (run ? pl : 0) * 0.045 * Math.sin((M.totalBeats + ph) * 11);
    var P1 = { x: cx, y: cy - R };
    var P2 = { x: cx - R * 0.94, y: cy + R * 0.64 };
    var P3 = { x: cx + R * 0.94, y: cy + R * 0.64 };
    /* 吊绳 + 挂钩 */
