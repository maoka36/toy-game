/* 宿舍保卫战 · 原创像素精灵。每个字符是一个像素，'.' 为透明。
   统一左上光源；右下两档硬阴影由 bake() 按轮廓自动生成。 */
(function (root) {
  'use strict';

  var PAL = {
    k: '#282337', // 描边、暗部
    d: '#15121F',
    w: '#F7E5B9', // 票据、纸
    W: '#FFFFFF',
    e: '#D9C48F',
    r: '#DD4838', // 危险朱红
    R: '#A8322B',
    y: '#FFD45A', // 收益亮黄
    o: '#E0913A',
    m: '#B87A4A',
    b: '#8A5A3C',
    B: '#5E3B2A',
    n: '#C18B61', // 寝室墙
    g: '#44736A', // 走廊冷绿
    G: '#2F524C',
    l: '#A8D8CF',
    s: '#9AA0B4',
    S: '#5F6780',
    p: '#6C5B9E',
    P: '#463A6E',
    c: '#4FA3C7',
    C: '#2E6F91',
    f: '#F2B8A0'
  };

  function rep(ch, n) { var s = ''; while (n-- > 0) s += ch; return s; }
  function bedRow(inner) { return '.kmbk' + inner + 'kmbk.'; }

  var DOTS22 = rep('.', 22);
  var LADDER_A = '..............kBk.kBk.';
  var LADDER_B = '..............kBkkkBk.';
  var LADDER_C = '..............kBmmmBk.';
  var BOARD_A = '.k' + rep('m', 27) + 'bk.';
  var BOARD_B = '.km' + rep('b', 26) + 'bk.';

  var M = {};

  // 上床下铺：上铺睡着室友，下铺一张凉席，右侧爬梯
  M.bed = [
    rep('.', 32),
    '..kk' + rep('.', 24) + 'kk..',
    bedRow(DOTS22),
    bedRow(DOTS22),
    bedRow('.kkkkk................'),
    bedRow('kBBBBBkkkkkkkkkkkkkkkk'),
    bedRow('BBBBBBkppppppppppppppp'),
    bedRow('wfkfkfkppppppppppppppp'),
    bedRow('wwffffkpPpPpPpPpPpPpPp'),
    bedRow(rep('k', 22)),
    BOARD_A,
    BOARD_B,
    bedRow(rep('k', 22)),
    bedRow(LADDER_A),
    bedRow(LADDER_B),
    bedRow(LADDER_C),
    bedRow(LADDER_B),
    bedRow(LADDER_A),
    bedRow(LADDER_B),
    bedRow(LADDER_C),
    bedRow('kkkkkkkkkkkkkkkBkkkBkk'),
    bedRow('eyeyeyeyeyeyeykBk.kBke'),
    bedRow('yeyeyeyeyeyeyekBkkkBky'),
    bedRow(rep('k', 22)),
    BOARD_A,
    BOARD_B,
    bedRow(rep('k', 22)),
    bedRow(DOTS22),
    bedRow(DOTS22),
    '.kBBk' + DOTS22 + 'kBBk.',
    '.kkkk' + DOTS22 + 'kkkk.',
    rep('.', 32)
  ];

  // 二手打印机：机身贴着一块黄胶布，顶上进纸，正面出纸口
  M.printer = [
    rep('.', 32), rep('.', 32), rep('.', 32), rep('.', 32), rep('.', 32),
    rep('.', 10) + rep('k', 12) + rep('.', 10),
    rep('.', 10) + 'k' + rep('w', 10) + 'k' + rep('.', 10),
    rep('.', 10) + 'kweeeeeeeewk' + rep('.', 10),
    '....' + rep('k', 7) + rep('w', 10) + rep('k', 7) + '....',
    '...k' + rep('s', 7) + rep('k', 10) + rep('s', 7) + 'k...',
    '...k' + rep('s', 23) + 'Sk...',
    '...kseee' + rep('s', 14) + 'rsyssSk...',
    '...kseee' + rep('s', 19) + 'Sk...',
    '...k' + rep('S', 24) + 'k...',
    '...ks' + rep('k', 21) + 'sSk...',
    '...ksk' + rep('d', 19) + 'ksSk...',
    '...ks' + rep('k', 21) + 'sSk...',
    '...k' + rep('s', 23) + 'Sk...',
    '...k' + rep('S', 24) + 'k...',
    '...' + rep('k', 26) + '...',
    '....kBk' + rep('.', 18) + 'kBk....',
    '....kkk' + rep('.', 18) + 'kkk....'
  ];

  // 拖鞋：一只人字拖（炮弹头）
  M.slipperHead = [
    '......kkk...........',
    '.....krrrk..........',
    '....krk.krkk........',
    '.kkkkrkkkkrrkkkkkkk.',
    'kcccccccccccccccccck',
    'kC' + rep('c', 17) + 'k',
    '.kkkkkkkkkkkkkkkkkk.'
  ];
  // 弹簧和小板凳，凳下压着另一只
  M.slipperBase = [
    '......kssk........',
    '.....kssk.........',
    '......kssk........',
    '.....kssk.........',
    '......kssk........',
    '.kkkkkkkkkkkkkkkk.',
    'kmmmmmmmmmmmmmmmmk',
    'kbbbbbbbbbbbbbbbbk',
    'kkkkkkkkkkkkkkkkkk',
    '.kbk..........kbk.',
    '.kbk..kkkkkk..kbk.',
    '.kbk.kcccccck.kbk.',
    '.kbk..kkkkkk..kbk.',
    '.kBk..........kBk.',
    '.kkk..........kkk.'
  ];

  // 长了腿的早八闹钟，两帧走路
  var ALARM_TOP = [
    '..kk........kk..',
    '.kyyk..kk..kyyk.',
    '.kyykkkrrkkkyyk.',
    '..kkrrrrrrrrkk..',
    '..krrwwwwwwrrk..',
    '.krrwkkwwkkwrrk.',
    '.krwwwkwwkwwwrk.',
    '.krwwwwwwwwwwrk.',
    '.krwwwkkkkwwwrk.',
    '.krrwwwwwwwwrrk.',
    '..krrwwwwwwrrk..',
    '..kkrrrrrrrrkk..',
    '...kkkkkkkkkk...'
  ];
  M.alarm0 = ALARM_TOP.concat([
    '...kk......kk...',
    '..kk........kk..',
    '..kkk.......kkk.'
  ]);
  M.alarm1 = ALARM_TOP.concat([
    '....kk....kk....',
    '....kk....kk....',
    '...kkk....kkk...'
  ]);

  M.shoe = [
    '..rr....',
    '.kkkkkk.',
    'kcccccck',
    '.kkkkkk.'
  ];

  M.sock = [
    '..kkkk..',
    '..kwwk..',
    '..krrk..',
    '..kwwk..',
    '..kwwk..',
    '.kwwwk..',
    'kwwwwk..',
    'kwwwk...',
    '.kkk....'
  ];

  M.lamp = [
    '.....kkkkkk...',
    '....kyyyyyyk..',
    '...kyyyyyyyyk.',
    '..kyyyyyyyyyyk',
    '..kkkkkkkkkkkk',
    '.......kk.....',
    '.......kk.....',
    '......kk......',
    '......kk......',
    '.......kk.....',
    '.......kk.....',
    '....kkkkkkk...',
    '...kSSSSSSSk..',
    '...kkkkkkkkk..'
  ];

  M.bell = [
    '.....kk.....',
    '....kyyk....',
    '...kyWyyk...',
    '..kyWyyyyk..',
    '..kyyyyyyk..',
    '..kyyyyyyk..',
    '.kyyyyyyyyk.',
    'kyyyyyyyyyyk',
    'kkkkkkkkkkkk',
    '....kook....',
    '.....kk.....'
  ];

  // 5×7 像素数字，只用于数字和少量符号
  var FONT = {
    '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
    '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
    '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
    '3': ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
    '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
    '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
    '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
    '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
    '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
    '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
    '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
    '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
    '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
    ':': ['.....', '..#..', '..#..', '.....', '..#..', '..#..', '.....'],
    ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....']
  };

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function paint(ctx, rows, ox, oy, swap) {
    for (var y = 0; y < rows.length; y++) {
      var row = rows[y];
      for (var x = 0; x < row.length; x++) {
        var ch = row.charAt(x);
        if (ch === '.') continue;
        if (swap && swap[ch]) ch = swap[ch];
        ctx.fillStyle = PAL[ch] || '#FF00FF';
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }

  /* 由一张画好的小画布生成：本体、受击白闪、两档硬阴影。 */
  function bake(c) {
    var w = c.width, h = c.height;
    var src = c.getContext('2d').getImageData(0, 0, w, h).data;
    var white = makeCanvas(w, h), wc = white.getContext('2d');
    var shadow = makeCanvas(w + 2, h + 2), sc = shadow.getContext('2d');
    var x, y;
    sc.fillStyle = 'rgba(40,35,55,0.28)';
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (src[(y * w + x) * 4 + 3]) sc.fillRect(x + 2, y + 2, 1, 1);
    sc.fillStyle = 'rgba(40,35,55,0.5)';
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      if (src[(y * w + x) * 4 + 3]) { sc.clearRect(x + 1, y + 1, 1, 1); sc.fillRect(x + 1, y + 1, 1, 1); }
    }
    wc.fillStyle = '#FFFFFF';
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (src[(y * w + x) * 4 + 3]) wc.fillRect(x, y, 1, 1);
    return { c: c, w: w, h: h, white: white, shadow: shadow };
  }

  function fromMatrix(rows, swap) {
    var w = 0;
    for (var i = 0; i < rows.length; i++) w = Math.max(w, rows[i].length);
    var c = makeCanvas(w, rows.length);
    paint(c.getContext('2d'), rows, 0, 0, swap);
    return c;
  }

  function px(ctx, x, y, w, h, col) { ctx.fillStyle = PAL[col] || col; ctx.fillRect(x, y, w, h); }

  /* 每升一级都加一件看得见的附件，轮廓跟着变。 */
  function bedCanvas(level) {
    var c = makeCanvas(32, 32), g = c.getContext('2d');
    paint(g, M.bed, 0, 0);
    if (level >= 2) { // 收款码牌挂在床柱上
      px(g, 22, 13, 6, 7, 'k'); px(g, 23, 14, 4, 5, 'w');
      px(g, 23, 14, 1, 1, 'k'); px(g, 26, 14, 1, 1, 'k'); px(g, 24, 16, 2, 1, 'k'); px(g, 23, 18, 1, 1, 'k');
    }
    if (level >= 3) { // 床帘
      px(g, 12, 3, 16, 1, 'k'); px(g, 12, 4, 15, 5, 'c');
      for (var i = 0; i < 5; i++) px(g, 13 + i * 3, 4, 1, 5, 'C');
    }
    if (level >= 4) { // 四柱豪华床：金顶和横梁
      px(g, 2, 0, 2, 2, 'y'); px(g, 28, 0, 2, 2, 'y');
      px(g, 4, 1, 24, 1, 'o'); px(g, 4, 2, 24, 1, 'k');
    }
    if (level >= 5) { // 床帘上挂招股书
      px(g, 14, 3, 9, 7, 'k'); px(g, 15, 4, 7, 5, 'w');
      px(g, 16, 5, 5, 1, 'S'); px(g, 16, 7, 3, 1, 'S'); px(g, 19, 6, 2, 2, 'r');
    }
    return c;
  }

  function printerCanvas(level) {
    var c = makeCanvas(32, 32), g = c.getContext('2d');
    paint(g, M.printer, 0, 0);
    var len = 1 + level * 3;
    if (level >= 5) { // 传送带
      px(g, 2, 27, 28, 5, 'k'); px(g, 3, 28, 26, 3, 'S');
      for (var i = 0; i < 6; i++) px(g, 4 + i * 4, 29, 2, 1, 'y');
      len = 13;
    }
    px(g, 8, 15, 15, len + 1, 'k');
    px(g, 9, 15, 13, len, 'w');
    for (var y = 2; y < len - 1; y += 2) px(g, 11, 15 + y, 9 - (y % 4), 1, 'S');
    if (level >= 3) px(g, 18, 15 + len - 3, 3, 2, 'r'); // 印歪的红章
    return c;
  }

  function slipperCanvas(level) {
    var c = makeCanvas(32, 32), g = c.getContext('2d');
    var stool = level >= 4 ? { m: 's', b: 'S', B: 'k' } : null;
    var sole = level >= 5 ? { c: 'o', C: 'R' } : null;
    paint(g, M.slipperBase, 7, 17, stool);
    for (var i = 0; i < level; i++) paint(g, M.slipperHead, 6, 10 - i * 2, i === level - 1 ? sole : null);
    return c;
  }

  function fanCanvas(level, frame) {
    var c = makeCanvas(32, 32), g = c.getContext('2d');
    var cx = 15.5, cy = 12.5;
    var r = Math.min(11, 7 + level);
    var blades = level >= 5 ? 6 : level >= 3 ? 4 : 3;
    var cage = level >= 4 ? 'y' : 's';
    var blade = level >= 5 ? 's' : 'c';
    var step = (Math.PI * 2) / blades;
    var rot = frame * step / 3;
    // 立杆与底座
    px(g, 14, 22, 4, 7, 'k'); px(g, 15, 22, 2, 6, 'S');
    px(g, 8, 28, 16, 4, 'k'); px(g, 9, 29, 14, 2, level >= 5 ? 'y' : 's');
    if (level >= 5) for (var i = 0; i < 4; i++) px(g, 10 + i * 4, 29, 2, 2, 'k');
    if (level >= 2) px(g, 20, 24, 3, 3, 'r'); // 加装的红色档位旋钮
    for (var y = 0; y < 26; y++) {
      for (var x = 0; x < 32; x++) {
        var dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy);
        if (d > r + 1.2) continue;
        var col;
        if (d > r + 0.2) col = 'k';
        else if (d > r - 1) col = cage;
        else if (d < 1.6) col = level >= 2 ? 'r' : 'S';
        else {
          var a = Math.atan2(dy, dx) - rot;
          a = ((a % step) + step) % step;
          col = Math.min(a, step - a) < 0.42 ? blade : 'G';
        }
        px(g, x, y, 1, 1, col);
      }
    }
    px(g, 11, 6, 2, 1, 'W'); // 左上高光
    return c;
  }

  function boxCanvas(variant) {
    var c = makeCanvas(36, 34), g = c.getContext('2d');
    px(g, 1, 6, 34, 28, 'k'); px(g, 2, 7, 32, 26, 'o');
    px(g, 2, 7, 32, 2, 'm'); px(g, 26, 9, 8, 24, 'b');
    px(g, 0, 3, 36, 5, 'k'); px(g, 1, 4, 34, 3, 'e');
    px(g, 15, 4, 6, 20, 'w'); px(g, 15, 24, 6, 1, 'e');
    px(g, 5, 14, 6, 1, 'B'); px(g, 5, 17, 8, 1, 'B'); px(g, 5, 27, 4, 4, 'B');
    if (variant === 1) { // 露出一截旧袜子
      px(g, 22, 0, 6, 5, 'k'); px(g, 23, 1, 4, 4, 'w'); px(g, 23, 2, 4, 1, 'r');
    }
    if (variant === 2) { px(g, 6, 0, 10, 4, 'k'); px(g, 7, 1, 8, 3, 'S'); }
    return c;
  }

  var cache = null;

  function build() {
    if (cache) return cache;
    var s = {};
    var lv, f;
    for (lv = 1; lv <= 5; lv++) {
      s['bed' + lv] = bake(bedCanvas(lv));
      s['printer' + lv] = bake(printerCanvas(lv));
      s['slipper' + lv] = bake(slipperCanvas(lv));
      for (f = 0; f < 3; f++) s['fan' + lv + '_' + f] = bake(fanCanvas(lv, f));
    }
    s.alarm0 = bake(fromMatrix(M.alarm0));
    s.alarm1 = bake(fromMatrix(M.alarm1));
    s.shoe = bake(fromMatrix(M.shoe));
    s.sock = bake(fromMatrix(M.sock));
    s.lamp = bake(fromMatrix(M.lamp));
    s.bell = bake(fromMatrix(M.bell));
    s.box0 = bake(boxCanvas(0));
    s.box1 = bake(boxCanvas(1));
    s.box2 = bake(boxCanvas(2));
    cache = s;
    return s;
  }

  /* 画像素数字，返回占用宽度。 */
  function drawNum(ctx, str, x, y, color) {
    str = String(str);
    ctx.fillStyle = color;
    for (var i = 0; i < str.length; i++) {
      var g = FONT[str.charAt(i)];
      if (g) {
        for (var r = 0; r < 7; r++) for (var c = 0; c < 5; c++) {
          if (g[r].charAt(c) === '#') ctx.fillRect(x + i * 6 + c, y + r, 1, 1);
        }
      }
    }
    return str.length * 6 - 1;
  }
  function numWidth(str) { return String(str).length * 6 - 1; }

  var api = { PAL: PAL, M: M, FONT: FONT, build: build, drawNum: drawNum, numWidth: numWidth };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DormSprites = api;
})(typeof window !== 'undefined' ? window : globalThis);
