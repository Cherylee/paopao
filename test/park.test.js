/**
 * 泡泡乐园单元测试：吹泡泡、吹爆、贴纸墙。
 * node test/park.test.js
 */
var assert = require('assert');
var park = require('../src/park.js');
var config = require('../src/config.js');

var pass = 0;
function test(name, fn) {
  fn();
  pass += 1;
  console.log('  ok  ' + name);
}

var field = { x: 0, y: 180, w: 390, h: 560 };

test('吹泡泡：按住长大，松手飞出', function () {
  var p = park.createBlow(field, 1000, config);
  park.pointerDown(p, 120, 500);
  park.updatePark(p, 1400, 400);
  assert.ok(p.growR > 16, '按住后泡泡变大');
  park.pointerUp(p, 1500);
  assert.strictEqual(p.released, 1);
  assert.strictEqual(p.bubbles.length, 1);
  assert.ok(p.bubbles[0].vy < 0, '松手后向上飘');
});

test('吹泡泡：到时结束', function () {
  var p = park.createBlow(field, 1000, config);
  var ev = park.updatePark(p, 1000 + config.park.blowDuration, 16);
  assert.strictEqual(ev, 'ended');
});

test('吹爆：按住变大，松手瘪回去', function () {
  var p = park.createBurst(field, 1000, config);
  var start = p.r;
  park.pointerDown(p, 120, 400);
  park.updatePark(p, 1400, 400, config);
  assert.ok(p.r > start, '按住后泡泡变大');
  var grown = p.r;
  park.pointerUp(p, 1400);
  park.updatePark(p, 1600, 200, config);
  assert.ok(p.r < grown, '松手后瘪回去');
  assert.ok(!p.holding);
});

test('吹爆：吹到临界点就爆开', function () {
  var p = park.createBurst(field, 1000, config);
  park.pointerDown(p, 120, 400);
  var guard = 0;
  while (!p.popEvent && guard < 80) {
    park.updatePark(p, 1000 + guard * 50, 50, config);
    guard += 1;
  }
  assert.ok(p.popEvent, '吹到极限会爆开');
  assert.strictEqual(p.pops, 1);
  assert.strictEqual(p.r, p.minR);
  assert.ok(p.holding, '爆开后仍按住就继续吹下一颗');
});

test('点破飘泡：点中泡泡会计数', function () {
  var p = park.createPop(field, 1000, config);
  assert.ok(p.bubbles.length >= 1);
  var b = p.bubbles[0];
  park.pointerDown(p, b.x, b.y);
  assert.strictEqual(p.popped, 1);
  assert.ok(p.popEvent);
});

test('拖进光圈：拖进圆圈才得分', function () {
  var p = park.createDrag(field, 1000, config);
  park.pointerDown(p, p.bx, p.by);
  park.pointerMove(p, p.tx, p.ty);
  park.pointerUp(p, 1200);
  assert.strictEqual(p.score, 1);
  park.pointerDown(p, p.bx, p.by);
  park.pointerMove(p, p.field.x + 10, p.field.y + 10);
  park.pointerUp(p, 1400);
  assert.strictEqual(p.score, 1, '没拖进光圈不得分');
});

function cellAt(p, col, row) {
  return {
    x: p.grid.x + col * p.grid.cell + p.grid.cell / 2,
    y: p.grid.y + row * p.grid.cell + p.grid.cell / 2
  };
}

test('贴纸墙：格子加密成细点阵', function () {
  var p = park.createWall(field, { stickers: 1, wall: [] }, config);
  assert.strictEqual(p.grid.cols, 10);
  assert.strictEqual(p.grid.rows, 12);
  assert.strictEqual(p.max, 120);
  assert.ok(p.sample && p.sample.w > 0, '旁边有爱心样例');
  assert.ok(park.heartCells().length >= 30, '爱心样例有足够格子');
});

test('贴纸墙：有贴纸才能贴上', function () {
  var p = park.createWall(field, { stickers: 1, wall: [] }, config);
  var a = cellAt(p, 2, 3);
  var b = cellAt(p, 5, 6);
  assert.ok(park.placeSticker(p, a.x, a.y));
  assert.strictEqual(p.placed.length, 1);
  assert.strictEqual(p.stickers, 0);
  assert.ok(!park.placeSticker(p, b.x, b.y), '没有贴纸就不能再贴');
});

test('贴纸墙：按所选颜色贴上', function () {
  var p = park.createWall(field, { stickers: 1, wall: [], paintColor: 'purple' }, config);
  var a = cellAt(p, 2, 3);
  assert.ok(park.placeSticker(p, a.x, a.y));
  assert.strictEqual(p.placed[0].colorId, 'purple');
});

test('贴纸墙：换颜色可改已贴的格子，同色再点取下', function () {
  var p = park.createWall(field, { stickers: 1, wall: [], paintColor: 'blue' }, config);
  var a = cellAt(p, 2, 3);
  var b = cellAt(p, 4, 5);
  assert.ok(park.placeSticker(p, a.x, a.y));
  p.paintColor = 'red';
  var first = p.placed[0];
  assert.ok(park.placeSticker(p, first.x, first.y), '换色后点贴纸');
  assert.strictEqual(p.placed[0].colorId, 'red', '已贴贴纸改成所选颜色');
  assert.strictEqual(p.stickers, 0, '改颜色不消耗新贴纸');
  assert.ok(park.placeSticker(p, first.x, first.y), '同色再点');
  assert.strictEqual(p.placed.length, 0, '同色再点会取下');
  assert.strictEqual(p.stickers, 1);
  p.stickers = 2;
  park.placeSticker(p, a.x, a.y);
  park.placeSticker(p, b.x, b.y);
  assert.ok(park.clearWall(p), '可以清空重拼');
  assert.strictEqual(p.placed.length, 0);
  assert.strictEqual(p.stickers, 2);
});

test('贴纸墙：拼好形状可收进收藏册，贴纸收回', function () {
  var p = park.createWall(field, { stickers: 4, wall: [], paintColor: 'red' }, config);
  var a = cellAt(p, 3, 2);
  var b = cellAt(p, 4, 2);
  var c = cellAt(p, 3, 3);
  assert.ok(park.placeSticker(p, a.x, a.y));
  assert.ok(park.placeSticker(p, b.x, b.y));
  assert.ok(park.placeSticker(p, c.x, c.y));
  var empty = park.createWall(field, { stickers: 2, wall: [] }, config);
  assert.ok(!park.archiveWall(empty), '空墙不能收藏');
  assert.ok(park.archiveWall(p), '拼好后可以收藏');
  assert.strictEqual(p.walls.length, 1);
  assert.strictEqual(p.walls[0].length, 3);
  assert.strictEqual(p.placed.length, 0, '收藏后当前墙清空');
  assert.strictEqual(p.stickers, 4, '收藏后贴纸收回，方便再拼');
  assert.strictEqual(p.viewAlbum, -2, '收藏后进入收藏册');
  p.viewAlbum = 0;
  assert.ok(!park.placeSticker(p, a.x, a.y), '看收藏时不能改墙');
});

test('贴纸墙：拖动可以连续拼格子', function () {
  var p = park.createWall(field, { stickers: 3, wall: [], paintColor: 'green' }, config);
  var a = cellAt(p, 1, 1);
  var b = cellAt(p, 2, 1);
  var c = cellAt(p, 3, 1);
  park.pointerDown(p, a.x, a.y);
  park.pointerMove(p, b.x, b.y);
  park.pointerMove(p, c.x, c.y);
  park.pointerUp(p, 1000);
  assert.strictEqual(p.placed.length, 3);
  assert.strictEqual(p.stickers, 0);
  assert.strictEqual(p.placed[2].colorId, 'green');
});

test('贴纸墙：超出格子的旧坐标会收进新画板', function () {
  var p = park.createWall(field, {
    stickers: 0,
    wall: [{ x: 40, y: 80, r: 16, colorId: 'blue', col: 18, row: 22 }]
  }, config);
  assert.strictEqual(p.placed.length, 1);
  assert.ok(p.placed[0].col >= 0 && p.placed[0].col < p.grid.cols);
  assert.ok(p.placed[0].row >= 0 && p.placed[0].row < p.grid.rows);
});

test('贴纸墙：旧贴纸会归到格子上且不重叠', function () {
  var p = park.createWall(field, {
    stickers: 2,
    wall: [
      { x: 70, y: 280, r: 16, colorId: 'blue' },
      { x: 78, y: 286, r: 16, colorId: 'red' }
    ]
  }, config);
  assert.strictEqual(p.placed.length, 2);
  assert.ok(p.placed[0].col !== p.placed[1].col || p.placed[0].row !== p.placed[1].row);
  var first = p.placed[0];
  p.paintColor = first.colorId;
  assert.ok(park.placeSticker(p, first.x, first.y), '点同色贴纸可以取下');
  assert.strictEqual(p.placed.length, 1);
  assert.strictEqual(p.stickers, 3);
});

test('贴纸墙形状图鉴：11 种复杂图案，按贴纸数递增解锁', function () {
  assert.strictEqual(park.SHAPES.length, 11, '共 11 种形状');
  var heart = park.SHAPES.filter(function (s) { return s.name === '爱心'; })[0];
  assert.ok(heart, '保留爱心图案');
  assert.strictEqual(park.heartCells().length, heart.need);
  for (var i = 1; i < park.SHAPES.length; i++) {
    assert.ok(park.SHAPES[i].need > park.SHAPES[i - 1].need, '所需贴纸数递增');
  }
  assert.ok(park.SHAPES.every(function (s) { return s.cols === 10 && s.rows.length === 12 && s.need <= 120; }), '所有图案匹配 10×12 墙面');
  var wl = park.wallLayout({ x: 0, y: 0, w: 390, h: 600 }, 10, 12);
  assert.ok(wl.board.w >= 300, '拼图画板横向铺满，不再被图鉴挤窄');
  assert.ok(wl.sample.y >= wl.board.y + wl.board.h && wl.sample.w >= 300, '形状图鉴为画板下方横向条带');
  assert.ok(wl.palette.x >= wl.board.x + wl.board.w, '调色板仍紧贴画板右侧');
  assert.ok(park.SHAPES[0].need >= 38, '形状图鉴 38 张起步');
  assert.ok(park.SHAPES.some(function (s) { return s.name === '蘑菇'; }), '草莓已换成蘑菇');
  assert.ok(!park.SHAPES.some(function (s) { return s.name === '草莓'; }), '不再保留草莓图案');
  var first = park.SHAPES[0];
  var p = park.createWall(field, { stickers: first.need }, config);
  var unlocked = park.SHAPES.filter(function (s) { return park.shapeUnlocked(p, s); });
  assert.strictEqual(unlocked.length, 1, '贴纸只够拼一张时只解锁一张');
  assert.strictEqual(unlocked[0].name, first.name);
  assert.strictEqual(park.currentShape(p).name, first.name);
  assert.strictEqual(park.shapeUnlocked(p, heart), false, '爱心仍锁住');
  p.stickers = park.SHAPES[1].need;
  assert.strictEqual(park.SHAPES.filter(function (s) { return park.shapeUnlocked(p, s); }).length, 2, '贴纸够两张时解锁两张');
  p.selectedShape = 1;
  p.stickers = first.need;
  assert.strictEqual(park.currentShape(p).name, first.name, '贴纸减少后自动切回已解锁形状');
  p.stickers = 0;
  assert.strictEqual(park.currentShape(p).name, '爱心', '全部锁住时展示爱心雏形');
});

console.log('\n' + pass + ' 项乐园测试通过');
