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

function wallGrid(field, max) {
  var cols = 6;
  var rows = Math.ceil((max || 36) / cols);
  var padX = 28;
  var padY = 22;
  var innerW = Math.max(120, field.w - padX * 2);
  var innerH = Math.max(160, field.h - padY * 2 - 8);
  var cell = Math.min(innerW / cols, innerH / rows);
  var gridW = cell * cols;
  var gridH = cell * rows;
  return {
    cols: cols,
    rows: rows,
    cell: cell,
    x: field.x + (field.w - gridW) / 2,
    y: field.y + padY,
    w: gridW,
    h: gridH,
    r: Math.max(12, Math.min(18, cell * 0.32))
  };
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
      ? { col: b.col, row: b.row }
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
  var max = parkCfg.wallMax || 36;
  var park = {
    kind: 'wall',
    field: field,
    stickers: Math.max(0, (record && record.stickers) || 0),
    placed: ((record && record.wall) || []).slice(),
    max: max,
    colors: ((config && config.colors) || []).map(function (c) { return c.id; }),
    grid: wallGrid(field, max)
  };
  snapWall(park);
  return park;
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
  if (park.kind === 'wall') placeSticker(park, x, y);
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
  }
}

function pointerUp(park, now) {
  if (!park) return;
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
  var list = park.placed || [];
  for (var i = list.length - 1; i >= 0; i--) {
    var b = list[i];
    var dx = x - b.x;
    var dy = y - b.y;
    if (dx * dx + dy * dy <= (b.r + 6) * (b.r + 6)) return i;
  }
  return -1;
}

function placeSticker(park, x, y) {
  if (!park || park.kind !== 'wall') return false;
  var hit = findPlacedAt(park, x, y);
  if (hit >= 0) {
    park.placed.splice(hit, 1);
    park.stickers += 1;
    return true;
  }
  if (park.stickers <= 0 || park.placed.length >= park.max) return false;
  var grid = park.grid || wallGrid(park.field, park.max);
  park.grid = grid;
  if (x < grid.x || x > grid.x + grid.w || y < grid.y || y > grid.y + grid.h) return false;
  var cell = nearestCell(grid, x, y);
  var used = occupiedMap(park.placed);
  if (used[cellKey(cell.col, cell.row)]) return false;
  var pos = cellCenter(grid, cell.col, cell.row);
  var colors = park.colors.length ? park.colors : ['blue'];
  park.placed.push({
    x: pos.x,
    y: pos.y,
    r: grid.r,
    colorId: colors[park.placed.length % colors.length],
    col: cell.col,
    row: cell.row
  });
  park.stickers -= 1;
  return true;
}

module.exports = {
  createBlow: createBlow,
  createBurst: createBurst,
  createPop: createPop,
  createDrag: createDrag,
  createWall: createWall,
  wallGrid: wallGrid,
  parkTimeLeft: parkTimeLeft,
  updatePark: updatePark,
  pointerDown: pointerDown,
  pointerMove: pointerMove,
  pointerUp: pointerUp,
  placeSticker: placeSticker,
  releaseBlow: releaseBlow
};
