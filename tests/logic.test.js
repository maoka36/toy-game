/* 可复跑逻辑测试：在项目目录运行  node tests/logic.test.js  */
'use strict';
var assert = require('assert');
var B = require('../balance.js');
var Sim = require('../sim.js');

var results = [];
function test(name, fn) {
  try { fn(); results.push({ name: name, ok: true }); console.log('通过  ' + name); }
  catch (e) { results.push({ name: name, ok: false }); console.log('失败  ' + name + '\n      ' + e.message); }
}
function fresh() { return Sim.create(B); }
function runWave(sim, hook) {
  assert.strictEqual(sim.startWave().ok, true);
  var guard = 0;
  while (sim.inBattle()) {
    if (hook) hook(sim);
    sim.step();
    if (++guard > 60 * 600) throw new Error('一波超过 600 秒没结束');
  }
}
function shotsPerVolley(sim) {
  sim.state.events.length = 0;
  var guard = 0;
  while (!sim.state.events.some(function (e) { return e.type === 'shot'; })) {
    sim.step();
    if (++guard > 600) throw new Error('10 秒内没有开火');
  }
  return sim.state.events.filter(function (e) { return e.type === 'shot'; }).length;
}

test('第一波只放一台邻床打印机、不开开关，清完 181 元', function () {
  var sim = fresh();
  assert.strictEqual(sim.build('printer', 2, 2).ok, true);
  assert.strictEqual(sim.state.money, 40);
  runWave(sim);
  assert.strictEqual(sim.state.stats.kills, 12);
  assert.strictEqual(sim.state.stats.revenue, 8 * 13);
  assert.strictEqual(sim.state.door, 120);
  assert.strictEqual(sim.state.money, 181);
  assert.strictEqual(sim.state.phase, 'prep');
  assert.strictEqual(sim.state.wave, 2);
});

test('未开打不计时、不产钱', function () {
  var sim = fresh();
  sim.build('printer', 2, 2);
  var before = sim.snapshot();
  sim.advance(30);
  assert.strictEqual(sim.snapshot(), before);
});

test('同级打印机移出床边，每跳从 10 回落为 5', function () {
  var sim = fresh();
  var id = sim.build('printer', 2, 2).id;
  assert.strictEqual(sim.layout().incomeById[id], 10);
  assert.strictEqual(sim.previewMove(id, 2, 3).incomeDelta, -5);
  assert.strictEqual(sim.move(id, 2, 3).ok, true);
  assert.strictEqual(sim.layout().incomeById[id], 5);
  sim.move(id, 1, 3);
  assert.strictEqual(sim.layout().incomeById[id], 10);
  sim.move(id, 1, 3);
  sim.move(id, 1, 1);
  assert.strictEqual(sim.layout().incomeById[id], 10, '来回搬不叠加旧倍率');
});

test('两台打印机夹击拖鞋塔多发一枚，拆掉一台恢复单发', function () {
  var sim = fresh();
  sim.state.money = 1000;
  var bed = sim.at(1, 2), tower = sim.at(2, 1);
  sim.move(bed.id, 2, 2);
  sim.move(tower.id, 1, 2);
  var p1 = sim.build('printer', 1, 1).id;
  sim.build('printer', 1, 3);
  assert.strictEqual(sim.layout().pincerById[tower.id], true);
  assert.strictEqual(sim.sell(p1).ok, true);
  assert.strictEqual(!!sim.layout().pincerById[tower.id], false);
  sim.build('printer', 1, 1);
  sim.startWave();
  assert.strictEqual(shotsPerVolley(sim), 2, '夹击时每次两枚');

  var single = fresh();
  single.startWave();
  assert.strictEqual(shotsPerVolley(single), 1, '无夹击每次一枚');
});

test('第 1 秒按开关，第一波示例少收 26 元', function () {
  var sim = fresh();
  sim.build('printer', 2, 2);
  var pressed = false;
  runWave(sim, function (s) {
    if (!pressed && s.state.waveTick === 60) {
      assert.strictEqual(s.switchLoss(), 26);
      assert.strictEqual(s.pressSwitch().ok, true);
      assert.strictEqual(s.pressSwitch().ok, false, '每波只能按一次');
      pressed = true;
    }
  });
  assert.strictEqual(sim.state.money, 181 - 26);
  assert.strictEqual(sim.state.stats.revenue, 6 * 13);
});

test('开关只在出怪期前 18 秒可按，任何时刻按下都正好损失两次收入', function () {
  [1, 60, 179, 180, 181, 1080].forEach(function (at) {
    var sim = fresh();
    sim.build('printer', 2, 2);
    var shown = -1;
    runWave(sim, function (s) {
      if (s.state.waveTick === at && !s.state.power.used) { shown = s.switchLoss(); s.pressSwitch(); }
    });
    assert.strictEqual(shown, 26, '第 ' + at + ' 步按下前显示的损失');
    assert.strictEqual(sim.state.stats.revenue, 6 * 13, '第 ' + at + ' 步按下');
  });
  var late = fresh();
  late.startWave();
  while (late.state.waveTick <= 1080) late.step();
  assert.strictEqual(late.pressSwitch().ok, false);
});

test('开关期间攻击间隔除以 3，并立即齐射', function () {
  var sim = fresh();
  sim.startWave();
  for (var i = 0; i < 10; i++) sim.step();
  sim.state.events.length = 0;
  sim.pressSwitch();
  sim.step();
  assert.strictEqual(sim.state.events.filter(function (e) { return e.type === 'shot'; }).length, 1, '按下后下一步立刻开火');
  assert.strictEqual(sim.at(2, 1).cd, 12);
});

test('连点不重复扣款', function () {
  var sim = fresh();
  assert.strictEqual(sim.build('printer', 2, 2).ok, true);
  assert.strictEqual(sim.build('printer', 2, 2).ok, false);
  assert.strictEqual(sim.build('slipper', 2, 2).ok, false);
  assert.strictEqual(sim.state.money, 40);
  assert.strictEqual(sim.build('fan', 1, 1).ok, false, '钱不够不扣款');
  assert.strictEqual(sim.state.money, 40);
  var tower = sim.at(2, 1);
  assert.strictEqual(sim.sell(tower.id).ok, true);
  assert.strictEqual(sim.sell(tower.id).ok, false);
  assert.strictEqual(sim.state.money, 40);
});

test('赠送塔直接卖得 0，升过级按实际支出 70% 向下取整', function () {
  var sim = fresh();
  var tower = sim.at(2, 1);
  assert.strictEqual(sim.sellValue(tower), 0);
  assert.strictEqual(sim.sell(tower.id).refund, 0);
  assert.strictEqual(sim.state.money, 100);

  var sim2 = fresh();
  var t2 = sim2.at(2, 1);
  assert.strictEqual(sim2.upgradeCost(t2), 40);
  sim2.upgrade(t2.id);
  assert.strictEqual(sim2.upgradeCost(t2), 80);
  assert.strictEqual(sim2.sell(t2.id).refund, 28);
  var p = sim2.build('printer', 2, 2).id;
  assert.strictEqual(sim2.sell(p).refund, 42);
});

test('床唯一、不可卖、可搬；战斗中禁止搬卖但能新建和升级', function () {
  var sim = fresh();
  var bed = sim.at(1, 2);
  assert.strictEqual(sim.build('bed', 1, 1).ok, false);
  assert.strictEqual(sim.sell(bed.id).ok, false);
  assert.strictEqual(sim.move(bed.id, 1, 3).ok, true);
  assert.strictEqual(sim.build('printer', 3, 1).ok, false, '纸箱列未开放');
  sim.startWave();
  assert.strictEqual(sim.move(bed.id, 1, 2).ok, false);
  assert.strictEqual(sim.sell(sim.at(2, 1).id).ok, false);
  assert.strictEqual(sim.build('printer', 2, 2).ok, true);
  assert.strictEqual(sim.upgrade(sim.at(2, 1).id).ok, true);
});

test('门血归零立即失败，只结算一次，之后交易锁定', function () {
  var sim = fresh();
  sim.sell(sim.at(2, 1).id);
  sim.startWave();
  for (var i = 0; i < 60 * 120; i++) sim.step();
  assert.strictEqual(sim.state.phase, 'lost');
  assert.strictEqual(sim.state.door, 0);
  assert.strictEqual(sim.state.stats.lossCount, 1);
  assert.strictEqual(sim.state.stats.doorBreaker, 'alarm');
  var lostEvents = sim.state.events.filter(function (e) { return e.type === 'lost'; }).length;
  assert.strictEqual(lostEvents, 1);
  var snap = sim.snapshot();
  sim.advance(30);
  assert.strictEqual(sim.snapshot(), snap);
  assert.strictEqual(sim.build('printer', 2, 2).ok, false);
  assert.strictEqual(sim.startWave().ok, false);
});

test('重开十次无加速', function () {
  var snaps = [];
  for (var i = 0; i < 11; i++) {
    var sim = fresh();
    sim.startWave();
    var n = 0;
    for (var f = 0; f < 60; f++) n += sim.advance(1 / 60);
    assert.strictEqual(n, 60);
    assert.strictEqual(sim.state.waveTick, 60, '第 ' + i + ' 次重开后 1 秒仍只走 60 步');
    snaps.push(sim.snapshot());
  }
  assert.strictEqual(snaps[10], snaps[0], '重开后的状态与第一局完全一致');
});

test('暂停 10 秒不改变任何战斗状态', function () {
  var sim = fresh();
  sim.build('printer', 2, 2);
  sim.startWave();
  sim.advance(7.3);
  sim.pressSwitch();
  sim.advance(1.2);
  var snap = sim.snapshot();
  sim.state.paused = true;
  for (var i = 0; i < 600; i++) sim.advance(1 / 60);
  assert.strictEqual(sim.snapshot(), snap);
  sim.state.paused = false;
  sim.advance(1 / 60);
  assert.notStrictEqual(sim.snapshot(), snap);
});

test('修门每波准备一次：40 元修 35，满血禁用，上限 120', function () {
  var sim = fresh();
  assert.strictEqual(sim.repair().ok, false, '满血禁用');
  sim.state.door = 100;
  assert.strictEqual(sim.repair().ok, true);
  assert.strictEqual(sim.state.door, 120);
  assert.strictEqual(sim.state.money, 60);
  sim.state.door = 50;
  assert.strictEqual(sim.repair().ok, false, '每波准备只一次');
});

test('出怪批次：12 批、余数给前几批、总数对得上', function () {
  [12, 20, 32].forEach(function (count, i) {
    var sim = fresh();
    sim.state.wave = i + 1;
    sim.startWave();
    assert.strictEqual(sim.state.pending.length, count);
    var perBatch = {};
    sim.state.pending.forEach(function (p) {
      var k = Math.floor(p.tick / 120);
      perBatch[k] = (perBatch[k] || 0) + 1;
      assert.ok(p.tick - k * 120 <= 48);
    });
    assert.strictEqual(Object.keys(perBatch).length, 12);
    assert.ok(perBatch[0] >= perBatch[11]);
  });
});

/* 三条路线的账本，结果写进 PROGRESS.md */
function route(name, plan) {
  var sim = fresh();
  var lines = [];
  for (var w = 1; w <= B.totalWaves && sim.state.phase === 'prep'; w++) {
    if (plan.prep) plan.prep(sim, w);
    runWave(sim, plan.tick);
    var led = sim.state.stats.ledger[w - 1];
    lines.push(led ? '第' + w + '波 余额' + led.money + ' 门' + led.door + ' 清场' + led.clearSeconds + '秒'
      : '第' + w + '波 失败（门被' + B.enemies[sim.state.stats.doorBreaker].name + '拆了）');
  }
  console.log('路线[' + name + '] ' + sim.state.phase + '：' + lines.join('；'));
  return sim;
}

test('三条路线：完全不操作、经济优先、火力优先', function () {
  route('完全不操作', {});
  var eco = route('经济优先', {
    prep: function (sim, w) {
      if (w === 1) sim.build('printer', 2, 2);
      if (w === 2) { sim.build('printer', 1, 1); sim.upgrade(sim.at(2, 1).id); }
      if (w === 3) { sim.upgrade(sim.at(2, 1).id); sim.build('fan', 1, 3); }
    }
  });
  assert.strictEqual(eco.state.phase, 'won');
  var fire = route('火力优先', {
    prep: function (sim, w) {
      if (w === 1) sim.upgrade(sim.at(2, 1).id);
      if (w === 2) sim.build('fan', 2, 2);
      if (w === 3) sim.upgrade(sim.at(2, 1).id);
    },
    tick: function (sim) { if (sim.state.waveTick === 600 && sim.canPressSwitch()) sim.pressSwitch(); }
  });
  assert.strictEqual(fire.state.phase, 'won');
  var sellAll = route('卖掉拖鞋塔裸奔', { prep: function (sim, w) { if (w === 1) sim.sell(sim.at(2, 1).id); } });
  assert.strictEqual(sellAll.state.phase, 'lost');
});

var failed = results.filter(function (r) { return !r.ok; }).length;
console.log('\n共 ' + results.length + ' 项，失败 ' + failed + ' 项');
process.exit(failed ? 1 : 0);
