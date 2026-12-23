/* 宿舍保卫战 · 绘制、输入、音效。规则全部在 sim.js，数值全部在 balance.js。
   画面：像素层画在 180×320 的小画布上整数放大（1 美术像素 = 2 逻辑像素），中文字单独清晰绘制。
   坐标约定：本文件里的 x/y 一律是美术像素；字号是逻辑像素（360×640）。 */
(function () {
  'use strict';

  var B = window.DORM_BALANCE, Sim = window.DormSim, SP = window.DormSprites;
  var W = 360, H = 640, AW = 180, AH = 320;
  var FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC","WenQuanYi Micro Hei",sans-serif';
  var C = {
    wall: '#C18B61', corridor: '#44736A', dark: '#282337', paper: '#F7E5B9', paperShade: '#D9C48F',
    red: '#DD4838', redDark: '#A8322B', gold: '#FFD45A', ink: '#2A2233', wood: '#8A5A3C', woodDark: '#5E3B2A',
    steel: '#5F6780', steelLight: '#9AA0B4', brownInk: '#5E3B2A'
  };
  var GRID_Y = 113, CW = 45, CH = 44, DESK_Y = 245;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var art = document.createElement('canvas');
  art.width = AW; art.height = AH;
  var a = art.getContext('2d');
  var sprites = SP.build();
  var view = { k: 1 };

  /* ---------- 本地存储：不可用时退回内存 ---------- */
  var mem = {};
  var store = {
    get: function (key, fallback) {
      try {
        var v = window.localStorage.getItem(key);
        if (v !== null) return JSON.parse(v);
      } catch (e) { /* 存储被禁用 */ }
      return key in mem ? mem[key] : fallback;
    },
    set: function (key, v) {
      mem[key] = v;
      try { window.localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 只留在内存 */ }
    }
  };
  var settings = store.get('dorm404.settings', null) || { muted: false, reduce: false };
  var best = store.get('dorm404.best', 0) || 0;

  /* ---------- Web Audio 合成音效 ---------- */
  var audio = { ctx: null, last: {} };
  var SFX_GAP = { slap: 70, pop: 60, cash: 150, print: 250, door: 90, pot: 90, gust: 200, click: 40, deny: 120 };
  function audioInit() {
    if (audio.ctx) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      audio.ctx = new AC();
      audio.out = audio.ctx.createGain();
      audio.out.gain.value = 0.5;
      audio.out.connect(audio.ctx.destination);
    } catch (e) { audio.ctx = null; }
  }
  function tone(type, f0, f1, dur, vol, delay) {
    var t = audio.ctx.currentTime + (delay || 0);
    var o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(audio.out);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, cutoff, delay) {
    var sr = audio.ctx.sampleRate, n = Math.max(1, Math.floor(sr * dur));
    var buf = audio.ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = audio.ctx.createBufferSource(), f = audio.ctx.createBiquadFilter(), g = audio.ctx.createGain();
    src.buffer = buf; f.type = 'lowpass'; f.frequency.value = cutoff; g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(audio.out);
    src.start(audio.ctx.currentTime + (delay || 0));
  }
  function sfx(name) {
    if (settings.muted || !audio.ctx) return;
    var now = performance.now();
    if (now - (audio.last[name] || 0) < (SFX_GAP[name] || 50)) return;
    audio.last[name] = now;
    switch (name) {
      case 'slap': noise(0.05, 0.5, 900); tone('sine', 190, 80, 0.07, 0.35); break;
      case 'pop': tone('square', 760, 240, 0.05, 0.12); break;
      case 'cash': tone('square', 1320, 1320, 0.05, 0.1); tone('square', 1760, 1760, 0.09, 0.1, 0.06); break;
      case 'print': tone('sawtooth', 95, 120, 0.16, 0.1); noise(0.14, 0.12, 2400); break;
      case 'door': tone('square', 196, 150, 0.14, 0.2); tone('square', 293, 220, 0.12, 0.12); break;
      case 'pot': tone('triangle', 540, 500, 0.3, 0.25); tone('square', 811, 790, 0.22, 0.08); tone('sine', 1130, 1100, 0.18, 0.1); break;
      case 'gust': noise(0.22, 0.18, 600); break;
      case 'click': tone('square', 520, 320, 0.03, 0.12); break;
      case 'deny': tone('square', 160, 110, 0.12, 0.14); break;
      case 'power': tone('sawtooth', 420, 50, 0.35, 0.22); break;
      case 'powerBack': tone('sawtooth', 70, 440, 0.3, 0.16); break;
      case 'win': tone('square', 523, 523, 0.12, 0.14); tone('square', 659, 659, 0.12, 0.14, 0.13); tone('square', 784, 784, 0.3, 0.14, 0.26); break;
      case 'lose': tone('square', 330, 300, 0.2, 0.16); tone('square', 247, 220, 0.2, 0.16, 0.2); tone('square', 165, 120, 0.45, 0.16, 0.4); break;
    }
  }

  /* ---------- 一局的状态 ---------- */
  var sim, ui, fx, shown;
  var clock = 0, speed = 1, lastFrame = 0;
  var regions = [], texts = [], curLayer = 0;

  function newGame() {
    sim = Sim.create(B);
    ui = {
      panel: null, panelAt: 0, moveId: 0, modal: null, modalAt: 0,
      note: null, press: null, lastTap: {}, roommateLines: 0, doorShake: -9
    };
    fx = { shots: [], bits: [], floats: [], gusts: [], bounce: {}, muzzle: {} };
    shown = { money: sim.state.money };
  }

  function cellRect(col, row) { return { x: (col - 1) * CW, y: GRID_Y + (row - 1) * CH, w: CW, h: CH }; }
  function spriteName(type, level, frame) {
    return type === 'fan' ? 'fan' + level + '_' + (frame || 0) : type + level;
  }
  function enemyPos(p, row, id) {
    var rowY = 44 + row * 9;
    if (p <= 88) return { x: 1 + p * (149 / 88), y: rowY };
    var f = (p - 88) / 12;
    var j = ((id * 7) % 9) - 4;
    return { x: 152 + j * f, y: rowY + f * (62 - rowY) };
  }

  function note(text, speech) {
    if (speech) {
      if (ui.roommateLines >= 3) return;
      ui.roommateLines++;
    }
    ui.note = { text: text, until: clock + (speech ? 3 : 2.2), speech: !!speech };
  }
  function openPanel(p) { ui.panel = p; ui.panelAt = clock; ui.moveId = 0; }
  function closePanel() { ui.panel = null; ui.moveId = 0; }
  function setModal(m) {
    ui.modal = m; ui.modalAt = clock; ui.confirmRestart = false;
    if (m) ui.note = null;
    sim.state.paused = m === 'pause';
  }
  function guard(id) {
    if (clock - (ui.lastTap[id] || -9) < 0.25) return false;
    ui.lastTap[id] = clock;
    return true;
  }

  /* ---------- 玩家操作 ---------- */
  function tapCell(col, row) {
    var st = sim.state;
    if (st.phase === 'won' || st.phase === 'lost') return;
    var b = sim.at(col, row);
    if (ui.moveId) {
      var mv = sim.byId(ui.moveId);
      if (!mv || (mv.col === col && mv.row === row)) { ui.moveId = 0; if (mv) openPanel({ kind: 'ticket', id: mv.id }); return; }
      if (!sim.cellOpen(col, row)) { note('纸箱还没清走，放不下'); sfx('deny'); return; }
      if (b) { note('这格已经有东西了'); sfx('deny'); return; }
      sim.move(mv.id, col, row);
      openPanel({ kind: 'ticket', id: mv.id });
      return;
    }
    if (!sim.cellOpen(col, row)) { closePanel(); note('纸箱先堆着，正式版再清'); sfx('deny'); return; }
    if (b) {
      if (ui.panel && ui.panel.kind === 'ticket' && ui.panel.id === b.id) closePanel();
      else openPanel({ kind: 'ticket', id: b.id });
    } else if (ui.panel && ui.panel.kind === 'catalog' && ui.panel.col === col && ui.panel.row === row) {
      closePanel();
    } else {
      openPanel({ kind: 'catalog', col: col, row: row });
    }
    sfx('click');
  }

  function buy(type) {
    var p = ui.panel;
    if (!p || p.kind !== 'catalog' || !guard('buy')) return;
    var r = sim.build(type, p.col, p.row);
    if (r.ok) closePanel();
    else if (r.reason === 'money') { note('还差 ' + r.short + ' 元'); sfx('deny'); }
  }
  function doUpgrade(id) {
    if (!guard('up')) return;
    var r = sim.upgrade(id);
    if (!r.ok) {
      if (r.reason === 'money') note('还差 ' + r.short + ' 元');
      else if (r.reason === 'maxLevel') note('已经满级了');
      sfx('deny');
    }
  }
  function doMove(id) {
    if (sim.state.phase !== 'prep') { note('开打后不能搬家和卖出'); sfx('deny'); return; }
    ui.moveId = id;
    ui.panel = { kind: 'move', id: id };
    ui.panelAt = clock - 1;
    sfx('click');
  }
  function doSell(id) {
    var b = sim.byId(id);
    if (!b) return;
    if (B.furniture[b.type].sellable === false) { note('床是寝室的根，不卖'); sfx('deny'); return; }
    if (sim.state.phase !== 'prep') { note('开打后不能搬家和卖出'); sfx('deny'); return; }
    if (!ui.panel.confirm) { ui.panel.confirm = true; sfx('click'); return; }
    if (sim.sell(id).ok) closePanel();
  }
  function doStart() {
    if (sim.startWave().ok) { closePanel(); ui.note = null; }
  }
  function doSwitch() {
    var st = sim.state;
    if (sim.canPressSwitch()) { sim.pressSwitch(); return; }
    sfx('deny');
    if (st.phase === 'prep') note('开打以后才能按');
    else if (st.power.used) note('这一波已经按过了');
    else if (st.phase === 'spawn' || st.phase === 'clear') note('过了前 18 秒，下波再按');
  }
  function doRepair() {
    if (!guard('repair')) return;
    var r = sim.repair();
    if (r.ok) return;
    sfx('deny');
    if (r.reason === 'money') note('修门还差 ' + r.short + ' 元');
    else if (r.reason === 'full') note('门还是好的');
    else if (r.reason === 'used') note('这波已经修过一次');
  }
  function togglePause() {
    if (ui.modal === 'pause') setModal(null);
    else if (!ui.modal) { setModal('pause'); sfx('click'); }
  }
  function toggleMute() {
    settings.muted = !settings.muted;
    store.set('dorm404.settings', settings);
    if (!settings.muted) sfx('click');
  }
  function toggleReduce() {
    settings.reduce = !settings.reduce;
    store.set('dorm404.settings', settings);
    sfx('click');
  }
  function restart() { newGame(); sfx('click'); }

  /* ---------- 把模拟事件变成演出 ---------- */
  function addFloat(x, y, text, color) {
    if (fx.floats.length > 14) fx.floats.shift();
    fx.floats.push({ x: x, y: y, text: text, color: color, t: 0 });
  }
  function processEvents() {
    var st = sim.state, ev = st.events, i, e, b, r, pos;
    for (i = 0; i < ev.length; i++) {
      e = ev[i];
      switch (e.type) {
        case 'shot':
          b = sim.byId(e.id);
          if (b) {
            r = cellRect(b.col, b.row);
            pos = enemyPos(e.p, e.row, e.eid);
            if (fx.shots.length > 40) fx.shots.shift();
            fx.shots.push({ x0: r.x + 22, y0: r.y + 8, x1: pos.x + 8, y1: pos.y + 8, t: 0, dur: st.power.left > 0 ? 0.07 : 0.12 });
            fx.bounce[b.id] = clock;
            fx.muzzle[b.id] = clock;
          }
          sfx('slap');
          break;
        case 'gust':
          if (fx.gusts.length > 6) fx.gusts.shift();
          fx.gusts.push({ p: e.p, range: e.range, t: 0 });
          fx.bounce[e.id] = clock; fx.muzzle[e.id] = clock;
          sfx('gust');
          break;
        case 'kill':
          pos = enemyPos(e.p, e.row, e.eid);
          var count = settings.reduce ? 2 : 6;
          for (var k = 0; k < count && fx.bits.length < 70; k++) {
            fx.bits.push({
              x: pos.x + 8, y: pos.y + 8, vx: (Math.random() - 0.5) * 90, vy: -20 - Math.random() * 70,
              col: [C.gold, C.red, C.steelLight, C.paper][k % 4], t: 0
            });
          }
          addFloat(Math.max(pos.x + 4, 57), pos.y - 2, '+' + e.bounty, C.gold);
          sfx('pop');
          break;
        case 'income':
          for (var id in e.byId) {
            b = sim.byId(+id);
            if (!b || !e.byId[id]) continue;
            r = cellRect(b.col, b.row);
            addFloat(r.x + 14, r.y + 2, '+' + e.byId[id], C.gold);
            fx.bounce[b.id] = clock;
          }
          sfx('cash'); sfx('print');
          break;
        case 'doorHit':
          ui.doorShake = clock;
          sfx(st.door < st.doorMax * 0.3 ? 'pot' : 'door');
          break;
        case 'powerOff': sfx('power'); break;
        case 'powerBack':
          sfx('powerBack');
          if (st.buildings.some(function (x) { return x.type === 'printer'; })) note(B.lines.powerBack, true);
          break;
        case 'waveStart': sfx('click'); break;
        case 'waveEnd':
          addFloat(80, 31, '+' + e.bonus, C.gold);
          sfx('cash');
          if (e.wave === 1 && !e.switchUsed) note(B.lines.switchUnused, true);
          if (e.wave > best) { best = e.wave; store.set('dorm404.best', best); }
          break;
        case 'won': closePanel(); setModal('result'); sfx('win'); break;
        case 'lost': closePanel(); setModal('result'); sfx('lose'); break;
        case 'build': case 'upgrade': case 'move':
          fx.bounce[e.id] = clock; sfx('click'); break;
        case 'sell': sfx('cash'); break;
        case 'repair': sfx('door'); break;
      }
    }
    ev.length = 0;
  }

  function updateFx(dt) {
    var i;
    for (i = fx.shots.length - 1; i >= 0; i--) { fx.shots[i].t += dt; if (fx.shots[i].t > fx.shots[i].dur + 0.05) fx.shots.splice(i, 1); }
    for (i = fx.bits.length - 1; i >= 0; i--) {
      var p = fx.bits[i];
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt;
      if (p.t > 0.25) fx.bits.splice(i, 1);
    }
    for (i = fx.floats.length - 1; i >= 0; i--) { fx.floats[i].t += dt; if (fx.floats[i].t > 0.8) fx.floats.splice(i, 1); }
    for (i = fx.gusts.length - 1; i >= 0; i--) { fx.gusts[i].t += dt; if (fx.gusts[i].t > 0.25) fx.gusts.splice(i, 1); }
    var diff = sim.state.money - shown.money;
    if (diff) shown.money += (diff > 0 ? 1 : -1) * Math.max(1, Math.ceil(Math.abs(diff) / 5));
    if (ui.note && clock > ui.note.until) ui.note = null;
  }

  /* ---------- 绘制工具 ---------- */
  function R(x, y, w, h, col) { a.fillStyle = col; a.fillRect(Math.round(x), Math.round(y), w, h); }
  function box(x, y, w, h, fill, line) { R(x, y, w, h, line || C.dark); R(x + 1, y + 1, w - 2, h - 2, fill); }
  function spr(name, x, y, shadow, white) {
    var s = sprites[name];
    if (!s) return;
    x = Math.round(x); y = Math.round(y);
    if (shadow) a.drawImage(s.shadow, x, y);
    a.drawImage(white ? s.white : s.c, x, y);
  }
  function num(str, x, y, color, outline) {
    x = Math.round(x); y = Math.round(y);
    if (outline) {
      a.fillStyle = outline;
      a.fillRect(x - 1, y - 1, SP.numWidth(str) + 2, 9);
    }
    return SP.drawNum(a, str, x, y, color);
  }
  function numC(str, cx, y, color, outline) { return num(str, cx - SP.numWidth(str) / 2, y, color, outline); }
  function T(str, x, y, size, color, align, bold) {
    texts.push({ s: str, x: x * 2, y: y * 2, size: size || 14, color: color || C.ink, align: align || 'left', bold: !!bold });
  }
  function region(id, x, y, w, h, fn) {
    regions.push({ id: id, x: x, y: y, w: w, h: h, fn: fn, layer: curLayer });
  }
  function pressed(id) { return ui.press && ui.press.id === id && clock < ui.press.until ? 1 : 0; }
  function dashRect(x, y, w, h, col) {
    var ph = settings.reduce ? 0 : Math.floor(clock * 8);
    var i;
    for (i = 0; i < w; i++) if (((i + ph) >> 1) % 2 === 0) { R(x + i, y, 1, 1, col); R(x + w - 1 - i, y + h - 1, 1, 1, col); }
    for (i = 0; i < h; i++) if (((i + ph) >> 1) % 2 === 0) { R(x + w - 1, y + i, 1, 1, col); R(x, y + h - 1 - i, 1, 1, col); }
  }
  function link(c1, r1, c2, r2, col, dashed) {
    var p1 = cellRect(c1, r1), p2 = cellRect(c2, r2);
    var x1 = p1.x + 22, y1 = p1.y + 22, x2 = p2.x + 22, y2 = p2.y + 22;
    var n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    var ph = settings.reduce ? 0 : Math.floor(clock * 10);
    for (var i = 0; i <= n; i++) {
      var x = x1 + Math.round((x2 - x1) * i / n), y = y1 + Math.round((y2 - y1) * i / n);
      if (dashed) { if (((i + ph) >> 1) % 2 === 0) R(x, y, 1, 1, col); }
      else {
        R(x - 1, y - 1, 3, 3, C.dark);
      }
    }
    if (!dashed) {
      for (i = 0; i <= n; i++) {
        x = x1 + Math.round((x2 - x1) * i / n); y = y1 + Math.round((y2 - y1) * i / n);
        R(x, y, 1, 1, (i + ph) % 6 < 2 ? '#FFFFFF' : col);
      }
    }
  }
  function disc(cx, cy, r, col, y0, y1) {
    for (var dy = -r; dy <= r; dy++) {
      var y = cy + dy;
      if (y < y0 || y >= y1) continue;
      var w = Math.floor(Math.sqrt(r * r - dy * dy));
      R(cx - w, y, w * 2 + 1, 1, col);
    }
  }
  function paper(x, y, w, h) {
    R(x, y, w, h, C.dark);
    R(x + 1, y + 1, w - 2, h - 2, C.paper);
    R(x + 1, y + h - 3, w - 2, 2, C.paperShade);
    // 折角、订书钉、墨迹
    R(x + w - 7, y + 1, 6, 6, C.paperShade);
    for (var i = 0; i < 6; i++) R(x + w - 7 + i, y + 1 + i, 1, 1, C.dark);
    R(x + w - 6, y + 1, 5, 1, C.dark);
    R(x + 5, y + 3, 6, 1, C.steel); R(x + 5, y + 4, 1, 1, C.steel); R(x + 10, y + 4, 1, 1, C.steel);
    R(x + w - 16, y + h - 8, 3, 2, C.dark); R(x + w - 13, y + h - 7, 1, 1, C.dark); R(x + w - 18, y + h - 6, 1, 1, C.dark);
  }
  function button(id, x, y, w, h, label, o, fn) {
    o = o || {};
    var off = pressed(id);
    var fill = o.fill || C.gold;
    R(x + 1, y + 1, w, h, 'rgba(40,35,55,0.45)');
    R(x, y + off, w, h, C.dark);
    R(x + 1, y + 1 + off, w - 2, h - 2, fill);
    R(x + 1, y + h - 3 + off, w - 2, 2, o.shade || 'rgba(40,35,55,0.22)');
    R(x + 1, y + 1 + off, w - 2, 1, 'rgba(255,255,255,0.35)');
    T(label, x + w / 2, y + h / 2 + off, o.size || 14, o.color || C.ink, 'center', o.bold !== false);
    region(id, x, y, w, h, fn);
  }

  /* ---------- 场景 ---------- */
  function drawHud() {
    var st = sim.state;
    R(0, 0, AW, 30, C.dark);
    R(0, 28, AW, 2, '#3A3350');
    // 墙上电子钟：第几波 + 倒计时
    box(3, 3, 46, 24, '#15121F', C.steel);
    T('第' + st.wave + '/' + st.totalWaves + '波', 26, 10, 14, C.paper, 'center');
    var clockStr = '23:00';
    if (st.phase === 'spawn') {
      var left = Math.max(0, Math.ceil(B.wave.spawnSeconds - st.waveTick / B.tickRate));
      clockStr = '0:' + (left < 10 ? '0' : '') + left;
    } else if (st.phase === 'clear') clockStr = '0:00';
    else if (st.phase === 'won') clockStr = '06:00';
    numC(clockStr, 26, 17, st.phase === 'clear' && Math.floor(clock * 4) % 2 ? '#7A2A24' : C.red);
    // 寝室费小黑板
    box(53, 3, 68, 24, '#2F524C', C.wood);
    R(54, 25, 66, 1, '#B87A4A');
    R(112, 24, 5, 1, C.paper);
    T('寝室费', 87, 10, 14, C.paper, 'center');
    numC(String(shown.money), 87, 17, C.gold);
    // 静音铃铛
    var mo = pressed('mute');
    spr('bell', 131, 9 + mo);
    if (settings.muted) for (var i = 0; i < 13; i++) { R(130 + i, 21 - i + mo, 2, 1, C.red); }
    region('mute', 124, 0, 26, 30, toggleMute);
    // 暂停拉绳
    var po = pressed('pause') * 2;
    R(164, 0, 2, 12 + po, C.paper);
    box(159, 11 + po, 12, 13, C.red);
    R(163, 14 + po, 1, 7, C.paper); R(166, 14 + po, 1, 7, C.paper);
    region('pause', 152, 0, 28, 30, togglePause);
  }

  function drawCorridor() {
    R(0, 30, AW, 58, C.corridor);
    R(0, 30, AW, 9, '#2F524C');
    R(0, 39, AW, 1, C.dark);
    for (var i = 0; i < 4; i++) {
      box(12 + i * 44, 30, 12, 9, '#3A625A');
      R(15 + i * 44, 32, 4, 2, C.paperShade);
      R(21 + i * 44, 35, 1, 1, C.gold);
    }
    for (var x = 8; x < AW; x += 18) R(x, 40, 1, 48, '#3D685F');
    R(0, 63, AW, 1, '#3D685F');
    R(0, 40, 5, 48, 'rgba(40,35,55,0.45)');
    R(5, 40, 4, 48, 'rgba(40,35,55,0.2)');
    var st = sim.state;
  }

  function drawDoor() {
    var st = sim.state;
    var ratio = st.door / st.doorMax;
    var low = ratio < 0.3;
    var sh = 0;
    if (!settings.reduce && clock - ui.doorShake < 0.15) sh = Math.floor(clock * 40) % 2 ? 1 : -1;
    var x = 152 + sh, y = 57;
    R(x - 3, y - 2, 30, 31, C.woodDark);
    R(x - 2, y - 1, 28, 30, C.dark);
    R(x, y + 1, 24, 28, st.door > 0 ? C.steel : '#15121F');
    if (st.door > 0) {
      R(x, y + 1, 2, 28, C.steelLight);
      R(x + 22, y + 1, 2, 28, '#3F4660');
      R(x + 4, y + 14, 16, 12, '#3F4660'); R(x + 5, y + 15, 14, 10, '#4C5470');
      R(x, y + 4, 2, 3, C.dark); R(x, y + 23, 2, 3, C.dark);
      R(x + 20, y + 16, 2, 4, C.dark); R(x + 20, y + 17, 1, 2, C.gold);
      // 横木：裂痕随耐久增加，低于三成时一头松脱
      var tilt = low ? 1 : 0;
      R(x, y + 18, 12, 5, C.dark); R(x, y + 19, 12, 3, '#B87A4A');
      R(x + 12, y + 18 + tilt, 12, 5, C.dark); R(x + 12, y + 19 + tilt, 12, 3, '#B87A4A');
      var cracks = Math.min(5, Math.ceil((1 - ratio) * 5));
      for (var i = 0; i < cracks; i++) {
        var cx = x + 3 + i * 4, cy = y + 19 + (i >= 3 ? tilt : 0);
        R(cx, cy, 1, 1, C.dark); R(cx + 1, cy + 1, 1, 1, C.dark); R(cx, cy + 2, 1, 1, C.dark);
      }
    }
    var str = String(st.door);
    var w = SP.numWidth(str);
    R(x + 12 - w / 2 - 2, y + 2, w + 4, 10, C.dark);
    numC(str, x + 12, y + 3, low ? C.red : C.gold);

  }

  function drawBand() {
    var st = sim.state;
    R(0, 88, AW, 25, C.wall);
    R(0, 88, AW, 2, C.dark);
    R(0, 90, AW, 1, '#A87550');
    R(0, 111, AW, 2, C.wood);
    // 发黄的课表、晾着的那只袜子、拖线板
    box(5, 93, 22, 15, '#E8D48F', C.wood);
    for (var i = 1; i < 4; i++) R(6, 93 + i * 4, 20, 1, '#C9B56F');
    for (i = 1; i < 5; i++) R(5 + i * 4, 94, 1, 13, '#C9B56F');
    R(6, 94, 20, 3, '#DD8A5A');
    R(15, 91, 2, 3, C.red);
    R(32, 94, 50, 1, C.dark);
    spr('sock', 42, 95);
    R(62, 94, 1, 4, C.dark);
    box(70, 103, 18, 6, C.paper);
    R(73, 105, 1, 2, C.dark); R(76, 105, 1, 2, C.dark); R(81, 105, 1, 2, C.dark); R(84, 105, 1, 2, C.dark);
    R(88, 106, 6, 1, C.dark);

    if (ui.note) {
      box(2, 91, 91, 20, ui.note.speech ? '#FFFFFF' : C.paper);
      if (ui.note.speech) { R(10, 110, 5, 1, '#FFFFFF'); R(11, 111, 3, 1, C.dark); R(12, 112, 1, 1, C.dark); }
      T(ui.note.text, 47.5, 101, 14, C.ink, 'center');
    }

    if (st.phase === 'prep') {
      var off = pressed('start');
      var blink = Math.floor(clock * 2.5) % 2 === 0 && !settings.reduce;
      R(95, 91, 53, 21, 'rgba(40,35,55,0.45)');
      box(94, 90 + off, 53, 21, C.paper, blink ? C.gold : C.dark);
      box(96, 92 + off, 51 - 2, 17, C.paper);
      box(98, 94 + off, 9, 13, C.red);
      R(99, 95 + off, 7, 5, '#F07A68');
      T('熄灯开打', 127.5, 100.5 + off, 16, C.ink, 'center', true);
      region('start', 92, 88, 56, 25, doStart);
    } else if (st.phase === 'spawn' || st.phase === 'clear') {
      var leftCount = st.enemies.length + (st.pending.length - st.spawnIdx);
      box(98, 94, 9, 13, C.redDark);
    }
    drawDoor();
  }

  function drawRoom() {
    var st = sim.state, lay = sim.layout();
    var col, row, r, b, i;
    R(0, GRID_Y, AW, CH * 3, '#8F6347');
    for (col = 1; col <= B.grid.cols; col++) {
      for (row = 1; row <= B.grid.rows; row++) {
        r = cellRect(col, row);
        var open = sim.cellOpen(col, row);
        R(r.x + 1, r.y + 1, CW - 2, CH - 2, open ? '#B98A62' : '#9C7050');
        R(r.x + 1, r.y + 1, CW - 2, 1, open ? '#CDA077' : '#A87C5A');
        R(r.x + 1, r.y + 1, 1, CH - 2, open ? '#CDA077' : '#A87C5A');
        (function (c2, r2) { region('cell' + c2 + '_' + r2, r.x, r.y, CW, CH, function () { tapCell(c2, r2); }); })(col, row);
        if (!open) {
          spr('box' + ((col + row) % 3), r.x + 4, r.y + 6, true);
        } else if (!sim.at(col, row)) {
          var m = '#9C6C45';
          R(r.x + 5, r.y + 5, 5, 1, m); R(r.x + 5, r.y + 5, 1, 5, m);
          R(r.x + CW - 10, r.y + 5, 5, 1, m); R(r.x + CW - 6, r.y + 5, 1, 5, m);
          R(r.x + 5, r.y + CH - 6, 5, 1, m); R(r.x + 5, r.y + CH - 10, 1, 5, m);
          R(r.x + CW - 10, r.y + CH - 6, 5, 1, m); R(r.x + CW - 6, r.y + CH - 10, 1, 5, m);
        }
      }
    }

    // 已接通的插线
    for (i = 0; i < lay.links.length; i++) {
      var L = lay.links[i];
      link(L.ac, L.ar, L.bc, L.br, L.kind === 'bed' ? C.gold : C.red, false);
    }

    // 进货前的虚线预览
    var p = ui.panel;
    if (p && p.kind === 'catalog') {
      r = cellRect(p.col, p.row);
      dashRect(r.x + 2, r.y + 2, CW - 4, CH - 4, C.gold);
      var pv = sim.previewBuild('printer', p.col, p.row);
      for (i = 0; i < pv.links.length; i++) {
        var pl = pv.links[i];
        if (pl.a === -1 || (pl.kind === 'pincer' && pv.pincerDelta > 0)) {
          link(pl.ac, pl.ar, pl.bc, pl.br, pl.kind === 'bed' ? C.gold : C.red, true);
        }
      }
    }

    // 开局便签
    var hc = B.grid.hintCell;
    var hasPrinter = st.buildings.some(function (x) { return x.type === 'printer'; });
    if (st.wave === 1 && st.phase === 'prep' && !hasPrinter && !sim.at(hc.col, hc.row) &&
      !(p && p.kind === 'catalog' && p.col === hc.col && p.row === hc.row) && !ui.moveId) {
      r = cellRect(hc.col, hc.row);
      var bob = settings.reduce ? 0 : (Math.floor(clock * 2) % 2);
      R(r.x + 6, r.y + 8 + bob, 35, 30, 'rgba(40,35,55,0.4)');
      box(r.x + 4, r.y + 6 + bob, 36, 30, C.gold);
      R(r.x + 34, r.y + 30 + bob, 5, 5, '#E0B040');
      R(r.x + 20, r.y + 4 + bob, 4, 4, C.red);
      T(B.lines.hint[0], r.x + 22, r.y + 16 + bob, 14, C.ink, 'center', true);
      T(B.lines.hint[1], r.x + 22, r.y + 26 + bob, 14, C.ink, 'center', true);
    }

    // 家具
    var blackout = st.power.left > 0;
    var fanFrame = sim.inBattle() && !st.paused ? Math.floor(clock * (blackout ? 30 : 12)) % 3 : 0;
    for (i = 0; i < st.buildings.length; i++) {
      b = st.buildings[i];
      r = cellRect(b.col, b.row);
      var bounce = clock - (fx.bounce[b.id] || -9) < 0.08 ? -1 : 0;
      var lifted = ui.moveId === b.id ? -2 : 0;
      spr(spriteName(b.type, b.level, fanFrame), r.x + 6, r.y + 4 + bounce + lifted, true);
      for (var lv = 0; lv < b.level; lv++) {
        R(r.x + 3 + lv * 4, r.y + CH - 7, 4, 4, C.dark);
        R(r.x + 4 + lv * 4, r.y + CH - 6, 2, 2, C.gold);
      }
      if ((p && (p.kind === 'ticket' || p.kind === 'move') && p.id === b.id)) {
        var g = C.gold;
        R(r.x + 1, r.y + 1, 7, 2, g); R(r.x + 1, r.y + 1, 2, 7, g);
        R(r.x + CW - 8, r.y + 1, 7, 2, g); R(r.x + CW - 3, r.y + 1, 2, 7, g);
        R(r.x + 1, r.y + CH - 3, 7, 2, g); R(r.x + 1, r.y + CH - 8, 2, 7, g);
        R(r.x + CW - 8, r.y + CH - 3, 7, 2, g); R(r.x + CW - 3, r.y + CH - 8, 2, 7, g);
      }
    }

    // 搬家：每个空位标出实际增减
    if (ui.moveId && sim.byId(ui.moveId)) {
      for (col = 1; col <= B.grid.openCols; col++) {
        for (row = 1; row <= B.grid.rows; row++) {
          if (sim.at(col, row)) continue;
          r = cellRect(col, row);
          dashRect(r.x + 2, r.y + 2, CW - 4, CH - 4, C.gold);
          var mvp = sim.previewMove(ui.moveId, col, row);
          if (mvp.incomeDelta) {
            numC((mvp.incomeDelta > 0 ? '+' : '') + mvp.incomeDelta, r.x + 22, r.y + 14,
              mvp.incomeDelta > 0 ? C.gold : C.red, C.dark);
          }
          if (mvp.pincerDelta) {
            spr('shoe', r.x + 14, r.y + 26);
            num(mvp.pincerDelta > 0 ? '+' : '-', r.x + 24, r.y + 24, mvp.pincerDelta > 0 ? C.gold : C.red, C.dark);
          }
        }
      }
    }
  }

  function drawEnemies() {
    var st = sim.state;
    var list = st.enemies.slice().sort(function (x, y) { return x.row - y.row || x.id - y.id; });
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      var pos = enemyPos(e.pf / 600, e.row, e.id);
      var frame = (Math.floor(st.tick / 8) + e.id) % 2;
      var hop = e.atDoor && (Math.floor(st.tick / 6) + e.id) % 2 ? -1 : 0;
      var flash = st.tick - e.hitTick < 4;
      spr('alarm' + frame, pos.x, pos.y + hop, true, flash);
      if (e.slow > 0) { R(pos.x + 3, pos.y - 2, 2, 1, '#A8D8CF'); R(pos.x + 8, pos.y - 3, 3, 1, '#A8D8CF'); }
    }
    if (st.phase === 'spawn' || st.phase === 'clear') {
      var leftCount = st.enemies.length + (st.pending.length - st.spawnIdx);
      box(3, 76, 52, 12, 'rgba(40,35,55,0.88)', 'rgba(40,35,55,0.88)');
      T('剩 ' + leftCount + ' 只', 29, 82, 14, C.paper, 'center');
    }
  }

  function drawLighting() {
    var st = sim.state;
    var blackout = st.power.left > 0;
    if (blackout) {
      R(0, 30, AW, DESK_Y - 30, 'rgba(14,10,26,0.8)');
      // 只亮室友的眼睛和枪口
      for (var i = 0; i < st.buildings.length; i++) {
        var b = st.buildings[i], r = cellRect(b.col, b.row);
        if (b.type === 'bed') {
          var blink = Math.floor(clock * 3) % 5 === 0;
          if (!blink) { R(r.x + 13, r.y + 11, 1, 1, C.gold); R(r.x + 15, r.y + 11, 1, 1, C.gold); }
        } else if (B.furniture[b.type].kind === 'attack' && clock - (fx.muzzle[b.id] || -9) < 0.09) {
          R(r.x + 18, r.y + 4, 8, 8, C.gold); R(r.x + 20, r.y + 6, 4, 4, '#FFFFFF');
        }
      }
    } else if (sim.inBattle()) {
      R(0, 88, AW, DESK_Y - 88, 'rgba(40,35,55,0.3)');
      disc(12, DESK_Y + 6, 62, 'rgba(255,212,90,0.10)', GRID_Y, DESK_Y);
      disc(12, DESK_Y + 6, 40, 'rgba(255,212,90,0.10)', GRID_Y, DESK_Y);
    }
  }

  function drawFx() {
    var i, blackout = sim.state.power.left > 0;
    for (i = 0; i < fx.gusts.length; i++) {
      var gu = fx.gusts[i];
      var x1 = enemyPos(Math.min(88, gu.p), 0, 0).x + 12;
      var x0 = enemyPos(Math.max(0, Math.min(88, gu.p) - gu.range), 0, 0).x;
      var sweep = gu.t / 0.25;
      for (var rr = 0; rr < 4; rr++) {
        var gx = x0 + (x1 - x0) * sweep + (rr % 2) * 5;
        R(gx - 10, 47 + rr * 9, 10, 1, '#CFEDE6');
        R(gx - 5, 48 + rr * 9, 7, 1, '#A8D8CF');
      }
    }
    for (i = 0; i < fx.shots.length; i++) {
      var s = fx.shots[i];
      var f = Math.min(1, s.t / s.dur);
      if (s.t <= s.dur) {
        if (blackout && !settings.reduce) {
          for (var g = 1; g <= 3; g++) {
            var fg = Math.max(0, f - g * 0.18);
            a.globalAlpha = 0.5 - g * 0.13;
            spr('shoe', s.x0 + (s.x1 - s.x0) * fg - 4, s.y0 + (s.y1 - s.y0) * fg - 2);
          }
          a.globalAlpha = 1;
        }
        spr('shoe', s.x0 + (s.x1 - s.x0) * f - 4, s.y0 + (s.y1 - s.y0) * f - 2);
      } else {
        R(s.x1 - 2, s.y1 - 2, 4, 4, '#FFFFFF');
      }
    }
    for (i = 0; i < fx.bits.length; i++) R(fx.bits[i].x, fx.bits[i].y, 2, 2, fx.bits[i].col);
    for (i = 0; i < fx.floats.length; i++) {
      var fl = fx.floats[i];
      var fw = SP.numWidth(fl.text);
      num(fl.text, Math.max(2, Math.min(AW - fw - 2, fl.x)), fl.y - fl.t * 14, fl.color, C.dark);
    }
  }

  function switchState() {
    var st = sim.state;
    if (st.power.left > 0) return 'on';
    if (sim.canPressSwitch()) return 'ready';
    if (st.phase === 'prep') return 'idle';
    if (st.power.used) return 'used';
    if (st.phase === 'spawn' || st.phase === 'clear') return 'late';
    return 'idle';
  }

  function drawDesk() {
    var st = sim.state, lay = sim.layout();
    R(0, DESK_Y, AW, AH - DESK_Y, C.wood);
    R(0, DESK_Y, AW, 2, '#B87A4A');
    R(0, DESK_Y + 2, AW, 1, C.woodDark);
    R(0, DESK_Y + 6, 122, 1, '#3A2418');
    for (var i = 0; i < 5; i++) R(10 + i * 37, 262 + (i % 3) * 17, 22, 1, '#7B4F35');
    spr('lamp', 3, 254, true);
    if (st.phase === 'prep') disc(10, 259, 9, 'rgba(255,212,90,0.25)', DESK_Y + 3, AH);

    // 桌面左侧：当前该干什么
    var tx = 22;
    if (st.phase === 'prep') {
      T('第 ' + st.wave + ' 波准备中，不限时', tx, 259, 14, C.paper);
      T(st.wave === 1 ? '点空位进货，点家具升级' : '每跳现在 +' + lay.incomePerTick + ' 元', tx, 269, 14, C.paper);
      var canRepair = st.door < st.doorMax && !st.repairUsed;
      if (canRepair) {
        var short = B.repair.cost - st.money;
        button('repair', 22, 284, 96, 24,
          short > 0 ? '修门差 ' + short + ' 元' : '修门 +' + B.repair.heal + '，' + B.repair.cost + ' 元',
          { fill: C.paper, color: short > 0 ? C.red : C.ink }, doRepair);
      } else if (st.wave > 1) {
        T(st.repairUsed ? '这波的门已经修过' : '门是满的，不用修', tx, 296, 14, '#E8C79A');
      }
    } else if (st.phase === 'spawn') {
      T(st.power.left > 0 ? '断电中，全寝停产' : '每 3 秒到账 +' + lay.incomePerTick + ' 元', tx, 259, 14, st.power.left > 0 ? C.gold : C.paper);
      T('开打后能新建和升级', tx, 269, 14, '#E8C79A');
    } else if (st.phase === 'clear') {
      T('清场中，不再产钱', tx, 259, 14, C.paper);
      T('把剩下的闹钟打完', tx, 269, 14, '#E8C79A');
    }

    // 红插排「全寝供火」
    var ss = switchState();
    var statusText = { idle: '开打后可按', used: '本波已用', late: '已过 18 秒' }[ss];
    if (ss === 'ready') statusText = '按下少收 ' + sim.switchLoss() + ' 元';
    if (ss === 'on') statusText = '断电 ' + Math.ceil(st.power.left / B.tickRate) + ' 秒';
    T(statusText, 151.5, 255, 14, ss === 'ready' || ss === 'on' ? C.gold : C.paper, 'center', ss === 'ready');
    var off = pressed('switch');
    R(128, 263, 50, 55, 'rgba(40,35,55,0.45)');
    box(126, 261, 50, 55, C.paper);
    R(127, 313, 48, 2, C.paperShade);
    for (i = 0; i < 3; i++) { R(133 + i * 15, 265, 1, 3, C.dark); R(136 + i * 15, 265, 1, 3, C.dark); }
    R(176, 280, 4, 2, C.dark);
    var live = ss === 'ready';
    var down = ss === 'on' || ss === 'used';
    var face = live ? C.red : down ? C.redDark : '#B5665C';
    box(133, 271 + off, 36, 25, face);
    if (!down) { R(134, 272 + off, 34, 3, live ? '#F07A68' : '#C98379'); R(134, 293 + off, 34, 2, C.redDark); }
    else R(134, 272, 34, 3, '#7A2A24');
    if (live && Math.floor(clock * 3) % 2 === 0) R(164, 265, 3, 3, C.gold);
    if (ss === 'on') numC(String(Math.ceil(st.power.left / B.tickRate)), 151, 281, '#FFFFFF');
    T('全寝供火', 151, 306, 14, C.ink, 'center', true);
    region('switch', 124, 259, 56, 61, doSwitch);
  }

  function drawScene() {
    drawHud();
    drawCorridor();
    drawBand();
    drawRoom();
    drawLighting();
    drawEnemies();
    drawFx();
    drawDesk();
  }

  /* ---------- 进货单 / 保修票（从桌缝抽出） ---------- */
  function effectText(type, col, row) {
    var def = B.furniture[type];
    if (type === 'printer') return def.verb + ' +' + sim.previewBuild(type, col, row).incomeDelta + '/跳';
    if (type === 'slipper') return def.verb + ' ' + def.damage + (sim.previewBuild(type, col, row).pincerDelta > 0 ? ' 双发' : ' 伤害');
    if (type === 'fan') return def.verb + ' ' + def.damage + ' 群伤';
    return def.verb + ' ' + def.damage + ' 全场';
  }

  function drawPanel() {
    var p = ui.panel, st = sim.state;
    var t = settings.reduce ? 1 : Math.min(1, (clock - ui.panelAt) / 0.12);
    var y0 = DESK_Y - 1 + Math.round((1 - t) * 76);
    paper(3, y0, 118, 76);
    region('panel', 3, y0, 118, 76, function () {});

    if (p.kind === 'catalog') {
      var items = B.catalogOrder.filter(function (k) { return B.furniture[k].unlockWave <= st.wave; });
      items.forEach(function (type, i) {
        var def = B.furniture[type];
        var cx = 5 + i * 38;
        var short = def.base - st.money;
        var off = pressed('buy_' + type);
        if (i > 0) for (var d = 0; d < 66; d += 3) R(cx - 1, y0 + 4 + d, 1, 2, C.paperShade);
        if (short > 0) a.globalAlpha = 0.45;
        spr(spriteName(type, 1, 0), cx + 2, y0 + 1 + off, true);
        a.globalAlpha = 1;
        T(def.name, cx + 18.5, y0 + 40 + off, 14, C.ink, 'center', true);
        if (short > 0) {
          T('差 ' + short + ' 元', cx + 18.5, y0 + 51 + off, 14, C.red, 'center', true);
        } else {
          var w = SP.numWidth(def.base);
          num(def.base, cx + 18 - (w + 8) / 2, y0 + 48 + off, C.red);
          T('元', cx + 18 - (w + 8) / 2 + w + 1.5, y0 + 51.5 + off, 14, C.ink, 'left');
        }
        T(effectText(type, p.col, p.row), cx + 18.5, y0 + 62 + off, 14, C.brownInk, 'center');
        region('buy_' + type, cx, y0, 37, 74, function () { buy(type); });
      });
      return;
    }

    var b = sim.byId(p.id);
    if (!b) { closePanel(); return; }
    var def = B.furniture[b.type];
    var lay = sim.layout();

    if (p.kind === 'move') {
      spr(spriteName(b.type, b.level, 0), 6, y0 + 2, true);
      T('搬' + def.name, 42, y0 + 10, 14, C.ink, 'left', true);
      T('点亮虚线的空位放下', 42, y0 + 20, 14, C.ink);
      T('数字是每跳的实际增减', 8, y0 + 37, 14, C.brownInk);
      button('mvCancel', 5, y0 + 45, 114, 24, '不搬了（或点原位）', { fill: C.paper }, function () {
        ui.moveId = 0; openPanel({ kind: 'ticket', id: b.id });
      });
      return;
    }

    // 保修票
    spr(spriteName(b.type, b.level, 0), 6, y0 + 2, true);
    T(def.name + ' ' + b.level + ' 级', 42, y0 + 10, 14, C.ink, 'left', true);
    var cost = sim.upgradeCost(b);
    var line2, line3;
    if (def.kind === 'income') {
      var cur = lay.incomeById[b.id];
      line2 = cost === null ? '每跳 ' + cur + ' 元' : '每跳 ' + cur + ' → ' + cur * 2 + ' 元';
      if (b.type === 'bed') line3 = '室友梦游接单中';
      else line3 = cur > def.income * Math.pow(2, b.level - 1) ? '挨着床：产量 ×2' : '没挨床：只有一半';
    } else {
      var dmg = sim.damageOf(b);
      var word = b.type === 'slipper' ? '伤害 ' : '群伤 ';
      line2 = cost === null ? word + dmg : word + dmg + ' → ' + dmg * 2;
      if (b.type === 'slipper') line3 = lay.pincerById[b.id] ? '打印机夹击：双发' : '抽走廊最前面那只';
      else line3 = '吹一串，减速 30%';
    }
    T(line2, 42, y0 + 20, 14, C.ink);
    T(line3, 42, y0 + 30, 14, C.brownInk);

    var by = y0 + 45;
    var battle = st.phase !== 'prep';
    if (cost === null) {
      button('up', 5, by, 46, 24, '已满级', { fill: C.paperShade, color: C.brownInk }, function () { doUpgrade(b.id); });
    } else if (st.money < cost) {
      button('up', 5, by, 46, 24, '升级差' + (cost - st.money), { fill: C.paper, color: C.red }, function () { doUpgrade(b.id); });
    } else {
      button('up', 5, by, 46, 24, '升级 ' + cost, { fill: C.gold }, function () { doUpgrade(b.id); });
    }
    button('mv', 53, by, 31, 24, '搬家', { fill: battle ? C.paperShade : C.paper, color: battle ? '#8C7A5A' : C.ink }, function () { doMove(b.id); });
    if (def.sellable === false) {
      button('sell', 86, by, 33, 24, '不可卖', { fill: C.paperShade, color: '#8C7A5A' }, function () { doSell(b.id); });
    } else if (p.confirm) {
      button('sell', 86, by, 33, 24, '确认卖', { fill: C.red, color: '#FFFFFF' }, function () { doSell(b.id); });
    } else {
      button('sell', 86, by, 33, 24, '卖 ' + sim.sellValue(b), { fill: battle ? C.paperShade : C.paper, color: battle ? '#8C7A5A' : C.ink }, function () { doSell(b.id); });
    }
  }

  /* ---------- 暂停单 / 结算单 ---------- */
  function suggestion() {
    var st = sim.state;
    var towers = st.buildings.filter(function (b) { return b.type === 'slipper'; });
    var topLevel = towers.reduce(function (m, b) { return Math.max(m, b.level); }, 0);
    if (!towers.length) return ['拖鞋塔别卖，', '没它闹钟直接拆门'];
    if (topLevel < 2) return ['开打前先给拖鞋', '升一级，只要 40 元'];
    if (!st.buildings.some(function (b) { return b.type === 'fan'; })) return ['添一台风扇，', '成串的闹钟一起吹'];
    return ['怪最密的时候', '按下红色插排'];
  }

  function drawModal() {
    var st = sim.state;
    R(0, 0, AW, AH, 'rgba(24,20,36,0.62)');
    region('dim', 0, 0, AW, AH, function () {});
    var t = settings.reduce ? 1 : Math.min(1, (clock - ui.modalAt) / 0.14);
    var dy = Math.round((1 - t) * 40);

    if (ui.modal === 'pause') {
      paper(22, 64 + dy, 136, 182);
      T('暂停中', 90, 80 + dy, 20, C.ink, 'center', true);
      button('resume', 34, 94 + dy, 112, 26, '继续', { fill: C.gold, size: 16 }, togglePause);
      button('muteBtn', 34, 126 + dy, 112, 26, '声音：' + (settings.muted ? '关' : '开'), { fill: C.paper }, toggleMute);
      button('reduceBtn', 34, 158 + dy, 112, 26, '减弱动态：' + (settings.reduce ? '开' : '关'), { fill: C.paper }, toggleReduce);
      if (ui.confirmRestart) {
        button('restart', 34, 190 + dy, 112, 26, '确定重开？', { fill: C.red, color: '#FFFFFF' }, restart);
      } else {
        button('restart', 34, 190 + dy, 112, 26, '重开一局', { fill: C.paper, color: C.red }, function () { ui.confirmRestart = true; sfx('click'); });
      }
      T(best ? '最佳纪录：第 ' + best + ' 波' : '还没有通关纪录', 90, 230 + dy, 14, C.brownInk, 'center');
      return;
    }

    var won = st.phase === 'won';
    paper(18, 50 + dy, 144, 214);
    for (var x = 20; x < 160; x += 4) R(x, 49 + dy, 2, 2, C.paper);
    box(42, 62 + dy, 96, 26, C.paper, C.red);
    box(44, 64 + dy, 92, 22, C.paper, C.red);
    T(won ? '试营业通过' : '门被拆了', 90, 75 + dy, 20, C.red, 'center', true);

    var rows = [
      ['波次', (won ? st.totalWaves : st.stats.lostWave) + ' / ' + st.totalWaves],
      ['营业额', st.stats.revenue + ' 元'],
      ['击杀', st.stats.kills + ' 只'],
      ['门血', st.door + ' / ' + st.doorMax]
    ];
    rows.forEach(function (row, i) {
      var y = 102 + i * 13 + dy;
      T(row[0], 30, y, 14, C.brownInk);
      T(row[1], 150, y, 14, C.ink, 'right', true);
      for (var d = 62; d < 112; d += 4) R(d, y + 4, 2, 1, C.paperShade);
    });
    for (x = 26; x < 154; x += 3) R(x, 156 + dy, 2, 1, C.dark);
    if (won) {
      T('三波全清，寝室还亮着灯', 90, 170 + dy, 14, C.ink, 'center');
      T('正式版共 10 波，还在装修', 90, 182 + dy, 14, C.brownInk, 'center');
    } else {
      var tip = suggestion();
      T('破门的是：' + B.enemies[st.stats.doorBreaker || 'alarm'].name, 90, 168 + dy, 14, C.ink, 'center', true);
      T(tip[0], 90, 182 + dy, 14, C.brownInk, 'center');
      T(tip[1], 90, 193 + dy, 14, C.brownInk, 'center');
    }
    T('手里 ' + st.money + ' 元 · ' + (best ? '最佳第 ' + best + ' 波' : '还没有通关纪录'), 90, 208 + dy, 14, C.brownInk, 'center');
    button('again', 34, 224 + dy, 112, 28, won ? '再来一局' : '重开', { fill: C.gold, size: 16 }, restart);
  }

  /* ---------- 合成一帧 ---------- */
  function layerBegin(layer) {
    curLayer = layer;
    a.clearRect(0, 0, AW, AH);
    texts.length = 0;
  }
  function layerEnd() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art, 0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
    ctx.textBaseline = 'middle';
    for (var i = 0; i < texts.length; i++) {
      var t = texts[i];
      ctx.font = (t.bold ? 'bold ' : '') + t.size + 'px ' + FONT;
      ctx.textAlign = t.align;
      ctx.fillStyle = t.color;
      ctx.fillText(t.s, t.x, t.y);
    }
  }
  function render() {
    regions.length = 0;
    layerBegin(0); drawScene(); layerEnd();
    if (ui.panel) { layerBegin(1); drawPanel(); layerEnd(); }
    if (ui.modal) { layerBegin(2); drawModal(); layerEnd(); }
  }

  /* ---------- 输入 ---------- */
  function tap(lx, ly) {
    audioInit();
    var ax = lx / 2, ay = ly / 2;
    var minLayer = ui.modal ? 2 : 0;
    for (var i = regions.length - 1; i >= 0; i--) {
      var r = regions[i];
      if (r.layer < minLayer) continue;
      if (ax >= r.x && ax < r.x + r.w && ay >= r.y && ay < r.y + r.h) {
        ui.press = { id: r.id, until: clock + 0.08 };
        r.fn();
        return;
      }
    }
    if (!ui.modal) closePanel();
  }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    var rect = canvas.getBoundingClientRect();
    tap((e.clientX - rect.left) / rect.width * W, (e.clientY - rect.top) / rect.height * H);
  });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (ui.modal !== 'result') togglePause();
    }
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && !ui.modal) setModal('pause');
  });

  function resize() {
    var dpr = window.devicePixelRatio || 1;
    var fit = Math.min(window.innerWidth / W, window.innerHeight / H);
    var k = fit * dpr;
    // 1 美术像素 = 2 逻辑像素，所以 k 取 0.5 的整数倍就能保证像素整数放大
    if (k >= 0.5) k = Math.floor(k * 2) / 2;
    canvas.width = Math.round(W * k);
    canvas.height = Math.round(H * k);
    canvas.style.width = (canvas.width / dpr) + 'px';
    canvas.style.height = (canvas.height / dpr) + 'px';
    view.k = k;
  }
  window.addEventListener('resize', resize);

  function frame(now) {
    var dt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    clock += dt;
    sim.advance(dt * speed);
    processEvents();
    updateFx(dt);
    render();
    window.requestAnimationFrame(frame);
  }

  newGame();
  resize();

  if (B.debugEntry && /[?&]debug=1/.test(window.location.search)) {
    window.__dorm = {
      get sim() { return sim; },
      get ui() { return ui; },
      get regions() { return regions; },
      setSpeed: function (v) { speed = v; },
      newGame: newGame
    };
  }

  lastFrame = performance.now();
  window.requestAnimationFrame(frame);
})();
