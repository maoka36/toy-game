/* 宿舍保卫战 · 全部可调参数集中在这里。金额全用整数，时间单位为秒。 */
(function (root) {
  'use strict';

  var BALANCE = {
    version: '0.1.0-trial',
    // 试玩版只开 3 波；正式版改成 10。
    totalWaves: 3,
    // 调试入口（网址后加 ?debug=1 才生效）。正式发布前改成 false。
    debugEntry: true,

    tickRate: 60,

    startMoney: 100,
    doorMax: 120,

    grid: {
      cols: 4,
      rows: 3,
      openCols: 2,
      // 右两列纸箱的清理价，试玩版只画出来，不可清。
      expandCosts: [180, 750],
      bed: { col: 1, row: 2 },
      gift: { type: 'slipper', col: 2, row: 1 },
      hintCell: { col: 2, row: 2 }
    },

    maxLevel: 5,
    sellRefund: 0.7,

    repair: { cost: 40, heal: 35 },

    furniture: {
      bed: {
        name: '上床下铺', kind: 'income', base: 50, income: 3,
        unique: true, sellable: false, buildable: false, unlockWave: 1,
        verb: '睡'
      },
      printer: {
        name: '二手打印机', kind: 'income', base: 60, income: 5,
        bedAdjacentMult: 2, unlockWave: 1,
        verb: '印'
      },
      slipper: {
        name: '自动拖鞋', kind: 'attack', base: 40, damage: 9, interval: 0.6,
        unlockWave: 1,
        verb: '抽'
      },
      fan: {
        name: '宿舍风扇', kind: 'attack', base: 85, damage: 6, interval: 1.5,
        range: 16, slow: 0.3, slowTime: 1, unlockWave: 1,
        verb: '吹'
      },
      projector: {
        name: '高数投影仪', kind: 'attack', base: 240, damage: 24, interval: 3,
        wholePath: true, unlockWave: 4,
        verb: '挂'
      }
    },
    catalogOrder: ['printer', 'slipper', 'fan', 'projector'],

    // 每波第 3、6、…、24 秒统一结算一次生产。
    incomeEvery: 3,

    wave: {
      spawnSeconds: 24,
      batches: 12,
      batchGap: 2,
      batchSpread: 0.8,
      bonusPerWave: 25
    },
    // 下标 0 = 第 1 波。
    waves: [
      { count: 12, hp: 10 },
      { count: 20, hp: 14 },
      { count: 32, hp: 18 },
      { count: 48, hp: 24 },
      { count: 72, hp: 34 },
      { count: 105, hp: 48 },
      { count: 150, hp: 65 },
      { count: 210, hp: 90 },
      { count: 300, hp: 125 },
      { count: 420, hp: 170 }
    ],

    enemies: {
      alarm: {
        name: '早八闹钟', speed: 8, hpMult: 1, doorDamage: 4, doorEvery: 1, bounty: 1
      }
    },

    pathLength: 100,

    // 插排开关「全寝供火」
    powerSwitch: {
      duration: 6,
      usableUntil: 18,
      intervalDivisor: 3
    },

    lines: {
      switchUnused: '电费都交了，你倒是按啊',
      powerBack: '刚才谁拔了我的毕业论文？',
      hint: ['在床边', '开打印店']
    }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BALANCE;
  root.DORM_BALANCE = BALANCE;
})(typeof window !== 'undefined' ? window : globalThis);
