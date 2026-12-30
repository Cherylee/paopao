/**
 * 泡泡乐园：吹泡泡、吹爆、点破飘泡、拖进光圈、贴纸墙。
 * 和闯关的「点一颗、同色一起爆」分开，只在每 5 关后的奖励场景里玩。
 */

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function createBlow(field, now, config) {
  var park = (config && config.park) || {};
  return {
    kind: 'blow',
    field: field,
    startedAt: now,
    duration: park.blowDuration || 25000,
    holding: false,
    holdX: field.x + field.w / 2,
    holdY: field.y + field.h * 0.72,
    growR: park.blowMinR || 16,
    bubbles: [],
    released: 0,
    nextId: 1
  };
}

function createBurst(field, now, config) {
  var park = (config && config.park) || {};
  var minR = park.burstMinR || 28;
  return {
    kind: 'burst',
    field: field,
    startedAt: now,
    duration: park.burstDuration || 22000,
    cx: field.x + field.w / 2,
    cy: field.y + field.h * 0.52,
    minR: minR,
    maxR: Math.min(park.burstMaxR || 92, field.w * 0.28),
    r: minR,
    holding: false,
    shake: 0,
    pops: 0,
    colorIndex: 0,
    popping: null,
    popEvent: null
  };
}

function parkColors() {
  return ['blue', 'red', 'green', 'yellow', 'purple', 'orange'];
}

function spawnPopBubble(park, now) {
  var field = park.field;
  var r = 18 + Math.random() * 12;
  var colors = parkColors();
  park.bubbles.push({
    id: park.nextId++,
    x: field.x + 24 + Math.random() * Math.max(20, field.w - 48),
    y: field.y + field.h - 20,
    r: r,
    vx: (Math.random() - 0.5) * 0.03,
    vy: -0.038 - Math.random() * 0.02,
    phase: Math.random() * Math.PI * 2,
    colorId: colors[park.nextId % colors.length],
    born: now
  });
}

function createPop(field, now, config) {
  var park = (config && config.park) || {};
  var state = {
    kind: 'pop',
    field: field,
    startedAt: now,
    duration: park.popDuration || 20000,
    bubbles: [],
    popped: 0,
    nextId: 1,
    lastSpawn: 0,
    popEvent: null
  };
  for (var i = 0; i < 5; i++) spawnPopBubble(state, now);
  return state;
}

function updatePop(park, now, dt) {
  if (now - park.lastSpawn > 420 && park.bubbles.length < 8) {
    spawnPopBubble(park, now);
    park.lastSpawn = now;
  }
  var field = park.field;
  for (var i = park.bubbles.length - 1; i >= 0; i--) {
    var b = park.bubbles[i];
    b.y += b.vy * dt;
    b.x += b.vx * dt + Math.sin(now * 0.002 + b.phase) * 0.012 * dt;
    if (b.x - b.r < field.x + 8) { b.x = field.x + 8 + b.r; b.vx = Math.abs(b.vx); }
    if (b.x + b.r > field.x + field.w - 8) { b.x = field.x + field.w - 8 - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y + b.r < field.y - 8) park.bubbles.splice(i, 1);
  }
  if (now - park.startedAt >= park.duration) return 'ended';
  return park.popEvent ? 'popped' : null;
}

function popAt(park, x, y, now) {
  for (var i = park.bubbles.length - 1; i >= 0; i--) {
    var b = park.bubbles[i];
    var dx = x - b.x;
    var dy = y - b.y;
    if (dx * dx + dy * dy <= (b.r + 6) * (b.r + 6)) {
      park.popEvent = { x: b.x, y: b.y, r: b.r, colorId: b.colorId };
      park.bubbles.splice(i, 1);
      park.popped += 1;
      return true;
    }
  }
  return false;
}

function placeDragTarget(park) {
  var field = park.field;
  park.tx = field.x + 48 + Math.random() * Math.max(20, field.w - 96);
  park.ty = field.y + 70 + Math.random() * Math.max(20, field.h - 180);
  park.tr = 42;
}

function placeDragBubble(park) {
  var field = park.field;
  park.bx = field.x + field.w / 2;
  park.by = field.y + field.h * 0.72;
  park.br = 28;
  park.colorId = parkColors()[park.score % parkColors().length];
}

function createDrag(field, now, config) {
  var park = (config && config.park) || {};
  var state = {
    kind: 'drag',
    field: field,
    startedAt: now,
    duration: park.dragDuration || 22000,
    dragging: false,
    score: 0,
    tx: 0,
    ty: 0,
    tr: 42,
    bx: 0,
    by: 0,
    br: 28,
    colorId: 'blue'
  };
  placeDragTarget(state);
  placeDragBubble(state);
  return state;
}

function updateDrag(park, now) {
  if (now - park.startedAt >= park.duration) return 'ended';
  return null;
}

var HEART_ROWS = [
  '..........',
  '..XX..XX..',
  '.XXoXXoXX.',
  '.XXXXXXXX.',
  '.XXXXXXXX.',
  '..XXXXXX..',
  '...XXXX...',
  '....XX....',
  '..........',
  '..........',
  '..........',
  '..........'
];

/**
 * 泡泡图形状图鉴：11 种 10×12 轮廓清晰的形象图案 + 1 种「自由」随心创作，与墙面格子一一对应。
 * 'X' 主色、'o' 点缀色（都算贴纸）、'.' 为形状外区域（渲染时用对比底色）。
 * 留白多、轮廓分明，避免实心糊成一团；按所需贴纸数递增排列，最后一张为无固定轮廓的自由拼。
 * 所有形状（含自由拼）都按格消耗泡泡贴纸；自由拼只是不限轮廓、可贴完一张再继续贴下一张。
 */
var SHAPE_DEFS = [
  { name: '火箭', rows: [
    '....XX....', '...XXXX...', '...XooX...',
    '..XXXXXX..', '..XXXXXX..', '..XXXXXX..',
    '...XXXX...', '..XX..XX..', '.X......X.',
    '..........', '..........', '..........'
  ] },
  { name: '爱心', rows: HEART_ROWS },
  { name: '蝴蝶结', rows: [
    '..........', '.XXXX.XXXX', '.XXoXXoXX.',
    '..XXXXXX..', '...XXXX...', '..XXXXXX..',
    '.XXXX.XXXX', '...X..X...', '..........',
    '..........', '..........', '..........'
  ] },
  { name: '钻石', rows: [
    '..........', '..XXXXXX..', '.XXXXXXXX.',
    'XXXXXXXXXX', '.XXXXXXXX.', '..XXXXXX..',
    '...XXXX...', '....XX....', '..........',
    '..........', '..........', '..........'
  ] },
  { name: '四叶草', rows: [
    '..........', '.XXX..XXX.', 'XXXX..XXXX',
    '.XXX..XXX.', '...XXXX...', '.XXX..XXX.',
    'XXXX..XXXX', '.XXX..XXX.', '....XX....',
    '....XX....', '..........', '..........'
  ] },
  { name: '皇冠', rows: [
    '..........', '.X..X..X..', '.XX.XX.XX.',
    '.XXXXXXXX.', '.XXXXXXXX.', '.XXXXXXXX.',
    '.XXoXXoXX.', '.XXXXXXXX.', '..........',
    '..........', '..........', '..........'
  ] },
  { name: '兔子', rows: [
    '..XX..XX..', '..XX..XX..', '..XX..XX..',
    '..XXXXXX..', '.XXXXXXXX.', '.XXoXXoXX.',
    '.XXXXXXXX.', '..X.oo.X..', '..XXXXXX..',
    '...XXXX...', '..........', '..........'
  ] },
  { name: '蝴蝶', rows: [
    '..........', 'X........X', 'XXXX..XXXX',
    'XXoXXXXoXX', 'XXXXXXXXXX', 'XXXXXXXXXX',
    '.XXXXXXXX.', '..XXXXXX..', '...X..X...',
    '..XX..XX..', '..........', '..........'
  ] },
  { name: '蘑菇', rows: [
    '..........', '...XXXX...', '.XXXXXXXX.',
    'XXXoXXoXXX', 'XXXXXXXXXX', '.XXXXXXXX.',
    '..XXXXXX..', '...XooX...', '...XXXX...',
    '...XXXX...', '..XXXXXX..', '..........'
  ] },
  { name: '猫咪', rows: [
    '.XX....XX.', '.XXX..XXX.', 'XXXXXXXXXX',
    'XXoXXXXoXX', 'XXXXXXXXXX', 'XXX.oo.XXX',
    '.XXXXXXXX.', '..XXXXXX..', '...XXXX...',
    '..........', '..........', '..........'
  ] },
  { name: '小熊', rows: [
    '..........', '..XX..XX..', '.XXXXXXXX.',
    '.XXXXXXXX.', '.XXoXXoXX.', '.XXXXXXXX.',
    '..XXXXXX..', '...XXXX...', '..XXXXXX..',
    '.XXXXXXXX.', '.XXXXXXXX.', '..XXXXXX..'
  ] },
  { name: '自由', free: true, rows: [
    '..........', '..........', '..........',
    '..........', '..........', '..........',
    '..........', '..........', '..........',
    '..........', '..........', '..........'
  ] }
];

function rowsToCells(rows) {
  var cells = [];
  for (var r = 0; r < rows.length; r++) {
    var line = rows[r];
    for (var c = 0; c < line.length; c++) {
      var ch = line.charAt(c);
      if (ch === 'X' || ch === 'o') cells.push({ col: c, row: r, accent: ch === 'o' });
    }
  }
  return cells;
}

var SHAPES = SHAPE_DEFS.map(function (def, index) {
  var cells = rowsToCells(def.rows);
  return {
    index: index, name: def.name, free: !!def.free, rows: def.rows, cols: def.rows[0].length,
    cells: cells, need: cells.length, bounds: cellsBounds(def.rows, cells)
  };
});

/** 自由拼：无固定轮廓，收藏后仍可选中继续创作新的一幅；贴纸照常按格消耗 */
function isFreeShape(park) {
  var cur = currentShape(park);
  return !!(cur && cur.free);
}

/** 图案实际占用的行列范围，缩略图按此裁切以放大细节 */
function cellsBounds(rows, cells) {
  var minR = rows.length, maxR = -1, minC = rows[0].length, maxC = -1;
  cells.forEach(function (p) {
    if (p.row < minR) minR = p.row;
    if (p.row > maxR) maxR = p.row;
    if (p.col < minC) minC = p.col;
    if (p.col > maxC) maxC = p.col;
  });
  return { minR: minR, maxR: maxR, minC: minC, maxC: maxC };
}

function heartCells() {
  return rowsToCells(HEART_ROWS);
}

/** 样例形状全部直接开放（不锁）：贴纸够了就能拼，不再按需求解锁 */
function shapeUnlocked(park, shape) {
  return !!(park && shape);
}

/** 当前可照着拼的形状：优先玩家上次选的，否则默认第一个（样例全开放） */
function currentShape(park) {
  var picked = park && typeof park.selectedShape === 'number' ? park.selectedShape : -1;
  if (picked >= 0 && picked < SHAPES.length) return SHAPES[picked];
  return SHAPES[0];
}

function wallLayout(field, cols, rows, withSample) {
  cols = cols || 10;
  rows = rows || 12;
  // 图鉴改为画板下方的横向条带，画板得以横向铺满整块区域、格子明显变大
  var guideH = withSample === false ? 0 : Math.min(160, Math.max(112, Math.round(field.h * 0.27)));
  var gapV = guideH ? 8 : 0;
  // 画板右侧留一条竖排调色板：选完颜色紧接着点格子，不用再跑到屏幕底部
  var strip = guideH ? 26 : 0;
  var gap = guideH ? 6 : 0;
  var boardX = field.x + 10;
  var boardY = field.y + 4;
  var boardW = Math.max(120, field.w - 20 - strip - gap);
  var boardH = Math.max(150, field.h - 8 - guideH - gapV);
  var sample = guideH ? {
    x: field.x + 10,
    y: boardY + boardH + gapV,
    w: Math.max(0, field.w - 20),
    h: Math.max(0, field.y + field.h - (boardY + boardH + gapV))
  } : { x: 0, y: 0, w: 0, h: 0 };
  var padX = 8;
  var padY = 8;
  var innerW = Math.max(100, boardW - padX * 2);
  var innerH = Math.max(120, boardH - padY * 2);
  var cell = Math.min(innerW / cols, innerH / rows);
  var gridW = cell * cols;
  var gridH = cell * rows;
  var fittedH = Math.min(boardH, gridH + padY * 2);
  var fittedY = boardY + Math.max(0, (boardH - fittedH) / 2);
  // 调色板与画板等高等齐，色圈正好落在拼图区旁边
  var palette = { x: boardX + boardW + gap, y: fittedY, w: strip, h: fittedH };
  return {
    board: { x: boardX, y: fittedY, w: boardW, h: fittedH },
    palette: palette,
    sample: sample,
    grid: {
      cols: cols,
      rows: rows,
      cell: cell,
      x: boardX + (boardW - gridW) / 2,
      y: fittedY + (fittedH - gridH) / 2,
      w: gridW,
      h: gridH,
      r: Math.max(4, Math.min(14, cell * 0.42))
    }
  };
}

function wallGrid(field, max, spec) {
  spec = spec || {};
  var cols = spec.cols || 10;
  var rows = spec.rows || Math.max(1, Math.ceil((max || 120) / cols));
  if (!spec.rows && !max) rows = 12;
  return wallLayout(field, cols, rows, false).grid;
}

function cellCenter(grid, col, row) {
  return {
    x: grid.x + col * grid.cell + grid.cell / 2,
    y: grid.y + row * grid.cell + grid.cell / 2
  };
}

function cellKey(col, row) {
  return col + ':' + row;
}

function nearestCell(grid, x, y) {
  var col = clamp(Math.floor((x - grid.x) / grid.cell), 0, grid.cols - 1);
  var row = clamp(Math.floor((y - grid.y) / grid.cell), 0, grid.rows - 1);
  return { col: col, row: row };
}

function occupiedMap(placed) {
  var map = {};
  (placed || []).forEach(function (b) {
    if (typeof b.col === 'number' && typeof b.row === 'number') map[cellKey(b.col, b.row)] = b;
  });
  return map;
}

function snapWall(park) {
  var grid = park.grid;
  var used = {};
  var next = [];
  (park.placed || []).forEach(function (b) {
    var cell = (typeof b.col === 'number' && typeof b.row === 'number')
      ? {
        col: clamp(Math.floor(b.col), 0, grid.cols - 1),
        row: clamp(Math.floor(b.row), 0, grid.rows - 1)
      }
      : nearestCell(grid, b.x, b.y);
    var key = cellKey(cell.col, cell.row);
    if (used[key]) {
      var found = false;
      for (var r = 0; r < grid.rows && !found; r++) {
        for (var c = 0; c < grid.cols && !found; c++) {
          if (!used[cellKey(c, r)]) {
            cell = { col: c, row: r };
            key = cellKey(c, r);
            found = true;
          }
        }
      }
      if (!found) return;
    }
    used[key] = true;
    var pos = cellCenter(grid, cell.col, cell.row);
    next.push({
      x: pos.x,
      y: pos.y,
      r: grid.r,
      colorId: b.colorId || 'blue',
      col: cell.col,
      row: cell.row
    });
  });
  park.placed = next;
}

function createWall(field, record, config) {
  var parkCfg = (config && config.park) || {};
  var cols = parkCfg.wallCols || 10;
  var rows = parkCfg.wallRows || 12;
  var max = parkCfg.wallMax || (cols * rows);
  var layout = wallLayout(field, cols, rows);
  var park = {
    kind: 'wall',
    field: field,
    stickers: Math.max(0, (record && record.stickers) || 0),
    placed: ((record && record.wall) || []).slice(),
    max: max,
    colors: ((config && config.colors) || []).map(function (c) { return c.id; }),
    paintColor: (record && record.paintColor) || 'blue',
    freeName: (record && typeof record.freeName === 'string' && record.freeName) ? record.freeName.slice(0, 4) : '自由拼',
    walls: ((record && record.walls) || []).map(function (entry) {
      return {
        name: (!Array.isArray(entry) && entry && typeof entry.name === 'string') ? entry.name.slice(0, 4) : '',
        hidden: !Array.isArray(entry) && entry && !!entry.hidden,
        placed: (Array.isArray(entry) ? entry : (entry && entry.placed) || []).slice()
      };
    }),
    viewAlbum: -1,
    albumPage: 0,
    selectedShape: (record && typeof record.selectedShape === 'number'
      && record.selectedShape >= 0 && record.selectedShape < SHAPES.length)
      ? record.selectedShape : 0,
    board: layout.board,
    palette: layout.palette,
    sample: layout.sample,
    grid: layout.grid,
    stroke: null
  };
  if (park.colors.indexOf(park.paintColor) < 0) park.paintColor = park.colors[0] || 'blue';
  if (park.selectedShape < 0 || park.selectedShape >= SHAPES.length || !shapeUnlocked(park, SHAPES[park.selectedShape])) {
    for (var si = 0; si < SHAPES.length; si++) {
      if (shapeUnlocked(park, SHAPES[si])) { park.selectedShape = si; break; }
    }
  }
  snapWall(park);
  park.walls = park.walls.map(function (entry) {
    var view = { grid: park.grid, placed: (entry.placed || []).slice() };
    snapWall(view);
    return { name: entry.name || '', hidden: !!entry.hidden, placed: view.placed };
  });
  return park;
}

/** 收藏册条目兼容：旧存档为泡泡数组，新存档为 { name, hidden, placed } */
function wallEntryName(entry) {
  if (!entry || Array.isArray(entry)) return '';
  return entry.name || '';
}

function wallEntryHidden(entry) {
  return !!entry && !Array.isArray(entry) && !!entry.hidden;
}

function setWallEntryHidden(park, index, hidden) {
  if (!park || !park.walls || index < 0 || index >= park.walls.length) return false;
  park.walls[index].hidden = !!hidden;
  return true;
}

function deleteWallEntry(park, index) {
  if (!park || !park.walls || index < 0 || index >= park.walls.length) return false;
  park.walls.splice(index, 1);
  return true;
}

function wallEntryPlaced(entry) {
  if (!entry) return [];
  return Array.isArray(entry) ? entry : (entry.placed || []);
}

function parkTimeLeft(park, now) {
  if (!park || !park.duration) return 0;
  return Math.max(0, Math.ceil((park.duration - (now - park.startedAt)) / 1000));
}

function updateBlow(park, now, dt) {
  var cfgMin = 16;
  if (park.holding) {
    park.growR = Math.min(62, park.growR + 0.038 * dt);
    if (park.growR >= 62) releaseBlow(park, now);
  }
  var field = park.field;
  for (var i = park.bubbles.length - 1; i >= 0; i--) {
    var b = park.bubbles[i];
    b.y += b.vy * dt;
    b.x += b.vx * dt + Math.sin(now * 0.002 + b.phase) * 0.012 * dt;
    if (b.x - b.r < field.x + 8) { b.x = field.x + 8 + b.r; b.vx = Math.abs(b.vx); }
    if (b.x + b.r > field.x + field.w - 8) { b.x = field.x + field.w - 8 - b.r; b.vx = -Math.abs(b.vx); }
    if (b.y + b.r < field.y - 10) park.bubbles.splice(i, 1);
  }
  for (var a = 0; a < park.bubbles.length; a++) {
    for (var c = a + 1; c < park.bubbles.length; c++) {
      var p = park.bubbles[a];
      var q = park.bubbles[c];
      var dx = q.x - p.x;
      var dy = q.y - p.y;
      var dist = Math.sqrt(dx * dx + dy * dy) || 0.01;
      var min = p.r + q.r;
      if (dist < min) {
        var push = (min - dist) / 2;
        var nx = dx / dist;
        var ny = dy / dist;
        p.x -= nx * push;
        p.y -= ny * push;
        q.x += nx * push;
        q.y += ny * push;
        p.vx -= nx * 0.01;
        q.vx += nx * 0.01;
      }
    }
  }
  if (now - park.startedAt >= park.duration) return 'ended';
  return null;
}

function releaseBlow(park, now) {
  if (!park.holding && park.growR <= 16) return;
  var r = clamp(park.growR, 16, 62);
  park.bubbles.push({
    id: park.nextId++,
    x: park.holdX,
    y: park.holdY,
    r: r,
    vx: (Math.random() - 0.5) * 0.04,
    vy: -0.045 - (62 - r) * 0.0004,
    phase: Math.random() * Math.PI * 2,
    colorId: ['blue', 'red', 'green', 'yellow', 'purple', 'orange'][park.released % 6],
    born: now
  });
  park.released += 1;
  park.holding = false;
  park.growR = 16;
}

function burstColors() {
  return ['purple', 'orange', 'red', 'blue', 'green', 'yellow'];
}

function popBurst(park, now) {
  var colors = burstColors();
  park.popping = {
    x: park.cx,
    y: park.cy,
    r: park.r,
    colorId: colors[park.colorIndex % colors.length],
    born: now
  };
  park.popEvent = {
    x: park.cx,
    y: park.cy,
    r: park.r,
    colorId: park.popping.colorId
  };
  park.pops += 1;
  park.colorIndex += 1;
  park.r = park.minR;
  park.shake = 0;
}

function updateBurst(park, now, dt, config) {
  var cfg = (config && config.park) || {};
  var grow = cfg.burstGrow || 0.034;
  var shrink = cfg.burstShrink || 0.062;
  if (park.popping && now - park.popping.born > 280) park.popping = null;
  if (park.holding) {
    park.r = Math.min(park.maxR, park.r + grow * dt);
    var t = (park.r - park.minR) / Math.max(1, park.maxR - park.minR);
    park.shake = t > 0.7 ? (t - 0.7) / 0.3 : 0;
    if (park.r >= park.maxR) popBurst(park, now);
  } else if (park.r > park.minR) {
    park.r = Math.max(park.minR, park.r - shrink * dt);
    park.shake = 0;
  }
  if (now - park.startedAt >= park.duration) return 'ended';
  return park.popEvent ? 'popped' : null;
}

function updatePark(park, now, dt, config) {
  if (!park) return null;
  if (park.kind === 'blow') return updateBlow(park, now, dt);
  if (park.kind === 'burst') return updateBurst(park, now, dt, config);
  if (park.kind === 'pop') return updatePop(park, now, dt);
  if (park.kind === 'drag') return updateDrag(park, now);
  return null;
}

function pointerDown(park, x, y) {
  if (!park) return;
  if (park.kind === 'blow') {
    park.holding = true;
    park.holdX = x;
    park.holdY = y;
    park.growR = 16;
    return;
  }
  if (park.kind === 'burst') {
    park.holding = true;
    return;
  }
  if (park.kind === 'pop') {
    popAt(park, x, y, Date.now());
    return;
  }
  if (park.kind === 'drag') {
    var dx = x - park.bx;
    var dy = y - park.by;
    if (dx * dx + dy * dy <= (park.br + 10) * (park.br + 10)) park.dragging = true;
    return;
  }
  if (park.kind === 'wall') beginWallStroke(park, x, y);
}

function wallFull(park) {
  return !!(park && park.kind === 'wall' && park.placed.length >= park.max);
}

function pointerMove(park, x, y) {
  if (!park) return;
  if (park.kind === 'blow' && park.holding) {
    park.holdX = x;
    park.holdY = y;
    return;
  }
  if (park.kind === 'drag' && park.dragging) {
    park.bx = x;
    park.by = y;
    return;
  }
  if (park.kind === 'wall' && park.stroke) applyWallStroke(park, x, y);
}

function pointerUp(park, now) {
  if (!park) return;
  if (park.kind === 'wall') park.stroke = null;
  if (park.kind === 'blow' && park.holding) releaseBlow(park, now || Date.now());
  if (park.kind === 'burst') park.holding = false;
  if (park.kind === 'drag' && park.dragging) {
    park.dragging = false;
    var dx = park.bx - park.tx;
    var dy = park.by - park.ty;
    if (dx * dx + dy * dy <= park.tr * park.tr) {
      park.score += 1;
      placeDragTarget(park);
      placeDragBubble(park);
    }
  }
}

function findPlacedAt(park, x, y) {
  var grid = park.grid;
  if (grid && x >= grid.x && x <= grid.x + grid.w && y >= grid.y && y <= grid.y + grid.h) {
    var cell = nearestCell(grid, x, y);
    for (var n = 0; n < (park.placed || []).length; n++) {
      if (park.placed[n].col === cell.col && park.placed[n].row === cell.row) return n;
    }
    return -1;
  }
  var list = park.placed || [];
  for (var i = list.length - 1; i >= 0; i--) {
    var b = list[i];
    var dx = x - b.x;
    var dy = y - b.y;
    if (dx * dx + dy * dy <= (b.r + 4) * (b.r + 4)) return i;
  }
  return -1;
}

function paintColorOf(park) {
  var colors = park.colors && park.colors.length ? park.colors : ['blue'];
  return park.paintColor && colors.indexOf(park.paintColor) >= 0 ? park.paintColor : colors[0];
}

function placeOnCell(park, col, row, colorId) {
  if (park.stickers <= 0 || park.placed.length >= park.max) return false;
  var used = occupiedMap(park.placed);
  if (used[cellKey(col, row)]) return false;
  var pos = cellCenter(park.grid, col, row);
  park.placed.push({
    x: pos.x,
    y: pos.y,
    r: park.grid.r,
    colorId: colorId,
    col: col,
    row: row
  });
  park.stickers -= 1;
  return true;
}

function placeSticker(park, x, y) {
  if (!park || park.kind !== 'wall' || park.viewAlbum !== -1) return false;
  var hit = findPlacedAt(park, x, y);
  if (hit >= 0) {
    var current = park.placed[hit];
    var paint = paintColorOf(park);
    if (current.colorId !== paint) {
      current.colorId = paint;
      return true;
    }
    park.placed.splice(hit, 1);
    park.stickers += 1;
    return true;
  }
  var grid = park.grid || wallGrid(park.field, park.max);
  park.grid = grid;
  if (x < grid.x || x > grid.x + grid.w || y < grid.y || y > grid.y + grid.h) return false;
  var cell = nearestCell(grid, x, y);
  return placeOnCell(park, cell.col, cell.row, paintColorOf(park));
}

function beginWallStroke(park, x, y) {
  park.stroke = null;
  if (!park || park.viewAlbum !== -1) return false;
  var hit = findPlacedAt(park, x, y);
  var paint = paintColorOf(park);
  if (hit >= 0) {
    park.stroke = park.placed[hit].colorId === paint ? 'erase' : 'recolor';
  } else {
    park.stroke = 'paint';
  }
  return placeSticker(park, x, y);
}

function applyWallStroke(park, x, y) {
  if (!park || park.kind !== 'wall' || park.viewAlbum !== -1 || !park.stroke) return false;
  var grid = park.grid;
  if (!grid || x < grid.x || x > grid.x + grid.w || y < grid.y || y > grid.y + grid.h) return false;
  var cell = nearestCell(grid, x, y);
  var hit = findPlacedAt(park, cellCenter(grid, cell.col, cell.row).x, cellCenter(grid, cell.col, cell.row).y);
  var paint = paintColorOf(park);
  if (park.stroke === 'erase') {
    if (hit < 0) return false;
    park.placed.splice(hit, 1);
    park.stickers += 1;
    return true;
  }
  if (hit >= 0) {
    if (park.placed[hit].colorId === paint) return false;
    park.placed[hit].colorId = paint;
    return true;
  }
  if (park.stroke === 'recolor') return false;
  return placeOnCell(park, cell.col, cell.row, paint);
}

function clearWall(park) {
  if (!park || park.kind !== 'wall' || park.viewAlbum !== -1 || !park.placed.length) return false;
  park.stickers += park.placed.length;
  park.placed = [];
  return true;
}

function archiveWall(park) {
  if (!park || park.kind !== 'wall' || park.viewAlbum !== -1 || !park.placed.length) return false;
  park.walls = park.walls || [];
  if (park.walls.length >= 20) {
    // 满册时优先替换最早一张未隐藏作品，避免误挤掉玩家特意藏起来的图鉴
    var replaceIdx = -1;
    for (var wi = 0; wi < park.walls.length; wi++) {
      if (!wallEntryHidden(park.walls[wi])) { replaceIdx = wi; break; }
    }
    park.walls.splice(replaceIdx >= 0 ? replaceIdx : 0, 1);
  }
  var cur = currentShape(park);
  park.walls.push({
    name: (cur && cur.free) ? (park.freeName || '自由拼') : (cur ? cur.name : '我的作品'),
    hidden: false,
    placed: park.placed.map(function (item) {
      return { x: item.x, y: item.y, r: item.r, colorId: item.colorId, col: item.col, row: item.row };
    })
  });
  // 贴纸一旦贴上画板即消耗：收藏只保存作品，不返还贴纸，避免一份贴纸无限套娃
  park.placed = [];
  park.viewAlbum = -2;
  return true;
}

module.exports = {
  createBlow: createBlow,
  createBurst: createBurst,
  createPop: createPop,
  createDrag: createDrag,
  createWall: createWall,
  wallGrid: wallGrid,
  wallLayout: wallLayout,
  heartCells: heartCells,
  SHAPES: SHAPES,
  shapeUnlocked: shapeUnlocked,
  currentShape: currentShape,
  isFreeShape: isFreeShape,
  wallEntryName: wallEntryName,
  wallEntryHidden: wallEntryHidden,
  setWallEntryHidden: setWallEntryHidden,
  deleteWallEntry: deleteWallEntry,
  wallEntryPlaced: wallEntryPlaced,
  snapWall: snapWall,
  parkTimeLeft: parkTimeLeft,
  updatePark: updatePark,
  pointerDown: pointerDown,
  pointerMove: pointerMove,
  pointerUp: pointerUp,
  placeSticker: placeSticker,
  wallFull: wallFull,
  clearWall: clearWall,
  archiveWall: archiveWall,
  releaseBlow: releaseBlow
};
