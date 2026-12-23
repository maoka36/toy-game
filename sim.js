/* 宿舍保卫战 · 纯逻辑模拟（不碰 DOM，可在 Node 里直接跑测试）。
   固定步长：每秒 tickRate 步。每步顺序：到期生产与出生 → 攻击、扣血与掉落 → 移动与门伤。 */
(function (root) {
  'use strict';

  var P_SCALE = 600; // 路程定点数：1 路程单位 = 600，避免浮点累积误差

  function key(col, row) { return col + ',' + row; }

  /* 只看布局，算出每件家具的实际产出、夹击和连线。预览与实际结算共用这一份。 */
  function analyze(B, list) {
    var map = {};
    var i, b;
    for (i = 0; i < list.length; i++) map[key(list[i].col, list[i].row)] = list[i];
    function typeAt(col, row) { var x = map[key(col, row)]; return x ? x.type : null; }

    var out = { incomePerTick: 0, incomeById: {}, pincerById: {}, pincerCount: 0, links: [] };
    for (i = 0; i < list.length; i++) {
      b = list[i];
      var def = B.furniture[b.type];
      if (def.kind === 'income') {
        var val = def.income * Math.pow(2, b.level - 1);
        if (def.bedAdjacentMult) {
          var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (var d = 0; d < 4; d++) {
            var nb = map[key(b.col + dirs[d][0], b.row + dirs[d][1])];
            if (nb && nb.type === 'bed') {
              val *= def.bedAdjacentMult;
              out.links.push({ kind: 'bed', a: b.id, b: nb.id, ac: b.col, ar: b.row, bc: nb.col, br: nb.row });
              break;
            }
          }
        }
        val = Math.floor(val);
        out.incomeById[b.id] = val;
        out.incomePerTick += val;
      } else if (b.type === 'slipper') {
        var h = typeAt(b.col - 1, b.row) === 'printer' && typeAt(b.col + 1, b.row) === 'printer';
        var v = typeAt(b.col, b.row - 1) === 'printer' && typeAt(b.col, b.row + 1) === 'printer';
        if (h || v) {
          out.pincerById[b.id] = true;
          out.pincerCount++;
          var pa = h ? [b.col - 1, b.row, b.col + 1, b.row] : [b.col, b.row - 1, b.col, b.row + 1];
          out.links.push({ kind: 'pincer', a: b.id, ac: pa[0], ar: pa[1], bc: pa[2], br: pa[3] });
        }
      }
    }
    return out;
  }

  function create(B, opts) {
    opts = opts || {};
    var RATE = B.tickRate;
    var INCOME_TICKS = B.incomeEvery * RATE;
    var SPAWN_TICKS = B.wave.spawnSeconds * RATE;
    var PATH_F = B.pathLength * P_SCALE;

    var s = {
      tick: 0,
      money: B.startMoney,
      door: B.doorMax,
      doorMax: B.doorMax,
      wave: 1,
      totalWaves: opts.totalWaves || B.totalWaves,
      phase: 'prep',
      waveTick: 0,
      paused: false,
      acc: 0,
      buildings: [],
      nextId: 1,
      enemies: [],
      nextEnemyId: 1,
      pending: [],
      spawnIdx: 0,
      power: { used: false, left: 0 },
      repairUsed: false,
      stats: {
        revenue: 0, kills: 0, lossCount: 0, winCount: 0,
        doorBreaker: null, lostWave: 0, switchUses: 0, ledger: []
      },
      events: []
    };

    function emit(e) {
      s.events.push(e);
      if (s.events.length > 400) s.events.splice(0, s.events.length - 400);
    }

    function place(type, col, row, spent) {
      var b = { id: s.nextId++, type: type, level: 1, col: col, row: row, spent: spent, cd: 0 };
      s.buildings.push(b);
      return b;
    }
    place('bed', B.grid.bed.col, B.grid.bed.row, 0);
    place(B.grid.gift.type, B.grid.gift.col, B.grid.gift.row, 0);

    function layout() { return analyze(B, s.buildings); }
    function cellOpen(col, row) {
      return col >= 1 && col <= B.grid.openCols && row >= 1 && row <= B.grid.rows;
    }
    function at(col, row) {
      for (var i = 0; i < s.buildings.length; i++) {
        if (s.buildings[i].col === col && s.buildings[i].row === row) return s.buildings[i];
      }
      return null;
    }
    function byId(id) {
      for (var i = 0; i < s.buildings.length; i++) if (s.buildings[i].id === id) return s.buildings[i];
      return null;
    }
    function inBattle() { return s.phase === 'spawn' || s.phase === 'clear'; }
    function canTrade() { return s.phase === 'prep' || inBattle(); }
    function fail(reason, extra) {
      var r = { ok: false, reason: reason };
      if (extra) for (var k in extra) r[k] = extra[k];
      return r;
    }

    function upgradeCost(b) {
      if (b.level >= B.maxLevel) return null;
      return B.furniture[b.type].base * Math.pow(2, b.level - 1);
    }
    function sellValue(b) { return Math.floor(b.spent * B.sellRefund + 1e-9); }
    function damageOf(b) { return B.furniture[b.type].damage * Math.pow(2, b.level - 1); }

    function build(type, col, row) {
      var def = B.furniture[type];
      if (!canTrade()) return fail('locked');
      if (!def || def.buildable === false) return fail('unavailable');
      if (def.unlockWave > s.wave) return fail('notUnlocked');
      if (!cellOpen(col, row)) return fail('closedCell');
      if (at(col, row)) return fail('occupied');
      if (s.money < def.base) return fail('money', { short: def.base - s.money });
      s.money -= def.base;
      var b = place(type, col, row, def.base);
      emit({ type: 'build', id: b.id });
      return { ok: true, id: b.id };
    }

    function upgrade(id) {
      var b = byId(id);
      if (!b) return fail('missing');
      if (!canTrade()) return fail('locked');
      var cost = upgradeCost(b);
      if (cost === null) return fail('maxLevel');
      if (s.money < cost) return fail('money', { short: cost - s.money });
      s.money -= cost;
      b.spent += cost;
      b.level++;
      emit({ type: 'upgrade', id: b.id });
      return { ok: true };
    }

    function move(id, col, row) {
      var b = byId(id);
      if (!b) return fail('missing');
      if (s.phase !== 'prep') return fail('battleLocked');
      if (!cellOpen(col, row)) return fail('closedCell');
      if (b.col === col && b.row === row) return { ok: true, moved: false };
      if (at(col, row)) return fail('occupied');
      b.col = col; b.row = row;
      emit({ type: 'move', id: b.id });
      return { ok: true, moved: true };
    }

    function sell(id) {
      var b = byId(id);
      if (!b) return fail('missing');
      if (s.phase !== 'prep') return fail('battleLocked');
      if (B.furniture[b.type].sellable === false) return fail('unsellable');
      var refund = sellValue(b);
      s.money += refund;
      s.buildings.splice(s.buildings.indexOf(b), 1);
      emit({ type: 'sell', id: b.id, refund: refund });
      return { ok: true, refund: refund };
    }

    function repair() {
      if (s.phase !== 'prep') return fail('battleLocked');
      if (s.repairUsed) return fail('used');
      if (s.door >= s.doorMax) return fail('full');
      if (s.money < B.repair.cost) return fail('money', { short: B.repair.cost - s.money });
      s.money -= B.repair.cost;
      s.door = Math.min(s.doorMax, s.door + B.repair.heal);
      s.repairUsed = true;
      emit({ type: 'repair' });
      return { ok: true };
    }

    function buildSchedule(wave) {
      var w = B.waves[wave - 1];
      var n = B.wave.batches;
      var base = Math.floor(w.count / n), rem = w.count % n;
      var list = [], idx = 0;
      for (var i = 0; i < n; i++) {
        var m = base + (i < rem ? 1 : 0);
        for (var j = 0; j < m; j++) {
          var off = m > 1 ? (j * B.wave.batchSpread) / (m - 1) : 0;
          list.push({
            tick: Math.round((i * B.wave.batchGap + off) * RATE),
            kind: 'alarm', row: idx % 3, hp: w.hp
          });
          idx++;
        }
      }
      return list;
    }

    function startWave() {
      if (s.phase !== 'prep') return fail('notPrep');
      s.phase = 'spawn';
      s.waveTick = 0;
      s.pending = buildSchedule(s.wave);
      s.spawnIdx = 0;
      s.enemies = [];
      s.power = { used: false, left: 0 };
      s.waveStartMoney = s.money;
      for (var i = 0; i < s.buildings.length; i++) s.buildings[i].cd = 0;
      emit({ type: 'waveStart', wave: s.wave });
      return { ok: true };
    }

    function canPressSwitch() {
      return s.phase === 'spawn' && !s.power.used &&
        s.waveTick <= B.powerSwitch.usableUntil * RATE;
    }
    function pressSwitch() {
      if (!canPressSwitch()) return fail(s.power.used ? 'used' : 'notNow');
      s.power.used = true;
      s.power.left = B.powerSwitch.duration * RATE;
      s.stats.switchUses++;
      // 攻击计时清零：下一步立刻齐射，之后按缩短的间隔重新计时。
      for (var i = 0; i < s.buildings.length; i++) s.buildings[i].cd = 0;
      emit({ type: 'powerOff', loss: switchLoss() });
      return { ok: true };
    }
    /* 现在按下实际会跳过的生产次数 × 当前每跳产出（断电窗口为按下后的 6 秒）。 */
    function switchLoss() {
      var from = s.phase === 'spawn' ? s.waveTick : 0;
      var to = from + B.powerSwitch.duration * RATE;
      var skipped = 0;
      for (var t = INCOME_TICKS; t <= SPAWN_TICKS; t += INCOME_TICKS) if (t >= from && t < to) skipped++;
      if (s.phase !== 'spawn') skipped = 2;
      return layout().incomePerTick * skipped;
    }

    function front() {
      var best = null;
      for (var i = 0; i < s.enemies.length; i++) {
        if (!best || s.enemies[i].pf > best.pf) best = s.enemies[i];
      }
      return best;
    }

    function hit(e, dmg, by) {
      e.hp -= dmg;
      e.hitTick = s.tick;
      if (e.hp <= 0) {
        s.enemies.splice(s.enemies.indexOf(e), 1);
        var def = B.enemies[e.kind];
        s.money += def.bounty;
        s.stats.kills++;
        emit({ type: 'kill', kind: e.kind, p: e.pf / P_SCALE, row: e.row, eid: e.id, bounty: def.bounty });
      }
    }

    function intervalTicks(b) {
      var t = Math.round(B.furniture[b.type].interval * RATE);
      if (s.power.left > 0) t = Math.max(1, Math.round(t / B.powerSwitch.intervalDivisor));
      return t;
    }

    function fire(b, pincer) {
      var def = B.furniture[b.type];
      var dmg = damageOf(b);
      var target = front();
      if (!target) return false;
      if (b.type === 'slipper') {
        emit({ type: 'shot', id: b.id, p: target.pf / P_SCALE, row: target.row, eid: target.id });
        hit(target, dmg, b);
        if (pincer) {
          var t2 = front();
          if (t2) {
            emit({ type: 'shot', id: b.id, p: t2.pf / P_SCALE, row: t2.row, eid: t2.id, extra: true });
            hit(t2, dmg, b);
          }
        }
      } else if (b.type === 'fan') {
        var edge = target.pf - def.range * P_SCALE;
        var slowTicks = Math.round(def.slowTime * RATE);
        var victims = [];
        for (var i = 0; i < s.enemies.length; i++) if (s.enemies[i].pf >= edge) victims.push(s.enemies[i]);
        emit({ type: 'gust', id: b.id, p: target.pf / P_SCALE, range: def.range });
        for (i = 0; i < victims.length; i++) {
          victims[i].slow = slowTicks;
          hit(victims[i], dmg, b);
        }
      } else if (def.wholePath) {
        var all = s.enemies.slice();
        emit({ type: 'beam', id: b.id });
        for (var k = 0; k < all.length; k++) hit(all[k], dmg, b);
      }
      return true;
    }

    function lose(e) {
      s.door = 0;
      s.phase = 'lost';
      s.stats.lossCount++;
      s.stats.doorBreaker = e.kind;
      s.stats.lostWave = s.wave;
      s.power.left = 0;
      emit({ type: 'lost', kind: e.kind });
    }

    function hitDoor(e) {
      var dmg = B.enemies[e.kind].doorDamage;
      s.door -= dmg;
      emit({ type: 'doorHit', dmg: dmg });
      if (s.door <= 0) { lose(e); return true; }
      return false;
    }

    function endWave() {
      var bonus = B.wave.bonusPerWave * s.wave;
      s.money += bonus;
      s.stats.ledger.push({
        wave: s.wave, money: s.money, door: s.door,
        clearSeconds: Math.round((s.waveTick / RATE) * 100) / 100,
        switchUsed: s.power.used
      });
      emit({ type: 'waveEnd', wave: s.wave, bonus: bonus, switchUsed: s.power.used });
      s.enemies = [];
      s.power.left = 0;
      if (s.wave >= s.totalWaves) {
        s.phase = 'won';
        s.stats.winCount++;
        emit({ type: 'won' });
      } else {
        s.wave++;
        s.phase = 'prep';
        s.repairUsed = false;
        s.power = { used: false, left: 0 };
      }
    }

    function step() {
      if (!inBattle()) return;
      var t = s.waveTick;
      var i, b, e;
      var lay = null;

      // 1. 到期生产
      if (s.phase === 'spawn' && t > 0 && t % INCOME_TICKS === 0 && t <= SPAWN_TICKS) {
        lay = layout();
        if (s.power.left > 0) {
          emit({ type: 'incomeSkipped', amount: lay.incomePerTick });
        } else if (lay.incomePerTick > 0) {
          s.money += lay.incomePerTick;
          s.stats.revenue += lay.incomePerTick;
          emit({ type: 'income', amount: lay.incomePerTick, byId: lay.incomeById });
        }
      }
      //    出生
      while (s.spawnIdx < s.pending.length && s.pending[s.spawnIdx].tick <= t) {
        var sp = s.pending[s.spawnIdx++];
        var def = B.enemies[sp.kind];
        s.enemies.push({
          id: s.nextEnemyId++, kind: sp.kind, row: sp.row,
          hp: Math.ceil(sp.hp * def.hpMult), maxHp: Math.ceil(sp.hp * def.hpMult),
          pf: 0, slow: 0, atDoor: false, doorCd: 0, hitTick: -999
        });
      }

      // 2. 攻击、扣血与掉落
      for (i = 0; i < s.buildings.length; i++) {
        b = s.buildings[i];
        if (B.furniture[b.type].kind !== 'attack') continue;
        if (b.cd > 0) b.cd--;
        if (b.cd <= 0 && s.enemies.length) {
          if (!lay) lay = layout();
          if (fire(b, !!lay.pincerById[b.id])) b.cd = intervalTicks(b);
        }
      }

      // 3. 移动和门伤
      for (i = 0; i < s.enemies.length; i++) {
        e = s.enemies[i];
        var edef = B.enemies[e.kind];
        if (e.atDoor) {
          e.doorCd--;
          if (e.doorCd <= 0) {
            e.doorCd = Math.round(edef.doorEvery * RATE);
            if (hitDoor(e)) return;
          }
        } else {
          var v = edef.speed * P_SCALE / RATE;
          if (e.slow > 0) v = Math.round(v * (1 - B.furniture.fan.slow));
          e.pf += v;
          if (e.pf >= PATH_F) {
            e.pf = PATH_F;
            e.atDoor = true;
            e.doorCd = Math.round(edef.doorEvery * RATE);
            if (hitDoor(e)) return;
          }
        }
        if (e.slow > 0) e.slow--;
      }

      if (s.power.left > 0) {
        s.power.left--;
        if (s.power.left === 0) emit({ type: 'powerBack' });
      }
      s.waveTick++;
      s.tick++;

      if (s.phase === 'spawn' && s.waveTick > SPAWN_TICKS) s.phase = 'clear';
      if (s.phase === 'clear' && s.enemies.length === 0 && s.spawnIdx >= s.pending.length) endWave();
    }

    /* 渲染循环传入真实经过的秒数；暂停时一步都不走，也不累积。 */
    function advance(dt) {
      if (s.paused) return 0;
      s.acc += dt * RATE;
      var n = Math.floor(s.acc + 1e-9);
      s.acc -= n;
      for (var i = 0; i < n; i++) step();
      return n;
    }

    function cloneList() {
      return s.buildings.map(function (b) {
        return { id: b.id, type: b.type, level: b.level, col: b.col, row: b.row };
      });
    }
    function diff(after) {
      var before = layout();
      return {
        incomeDelta: after.incomePerTick - before.incomePerTick,
        pincerDelta: after.pincerCount - before.pincerCount,
        links: after.links,
        after: after
      };
    }
    function previewBuild(type, col, row) {
      var list = cloneList();
      list.push({ id: -1, type: type, level: 1, col: col, row: row });
      return diff(analyze(B, list));
    }
    function previewMove(id, col, row) {
      var list = cloneList();
      for (var i = 0; i < list.length; i++) if (list[i].id === id) { list[i].col = col; list[i].row = row; }
      return diff(analyze(B, list));
    }

    function snapshot() {
      return JSON.stringify({
        tick: s.tick, money: s.money, door: s.door, wave: s.wave, phase: s.phase,
        waveTick: s.waveTick, buildings: s.buildings, enemies: s.enemies,
        spawnIdx: s.spawnIdx, power: s.power, repairUsed: s.repairUsed, stats: s.stats
      });
    }

    return {
      state: s, B: B,
      step: step, advance: advance,
      build: build, upgrade: upgrade, move: move, sell: sell, repair: repair,
      startWave: startWave, pressSwitch: pressSwitch, canPressSwitch: canPressSwitch,
      layout: layout, at: at, byId: byId, cellOpen: cellOpen,
      upgradeCost: upgradeCost, sellValue: sellValue, damageOf: damageOf,
      switchLoss: switchLoss, previewBuild: previewBuild, previewMove: previewMove,
      inBattle: inBattle, snapshot: snapshot
    };
  }

  var api = { create: create, analyze: analyze };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DormSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
