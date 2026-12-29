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

test('贴纸墙：拼好形状可收进收藏册，贴纸不返还', function () {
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
  assert.strictEqual(p.walls[0].placed.length, 3);
  assert.strictEqual(p.walls[0].name, '火箭', '收藏作品带形状名称');
  assert.strictEqual(p.placed.length, 0, '收藏后当前墙清空');
  assert.strictEqual(p.stickers, 1, '收藏不返还贴纸，贴纸已用在作品里');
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

test('泡泡墙形状图鉴：11 种复杂图案 + 自由拼，样例全部直接开放', function () {
  assert.strictEqual(park.SHAPES.length, 12, '共 11 种形状 + 自由拼');
  var fixed = park.SHAPES.slice(0, 11);
  var heart = fixed.filter(function (s) { return s.name === '爱心'; })[0];
  assert.ok(heart, '保留爱心图案');
  assert.strictEqual(park.heartCells().length, heart.need);
  for (var i = 1; i < fixed.length; i++) {
    assert.ok(fixed[i].need > fixed[i - 1].need, '所需贴纸数递增');
  }
  assert.ok(park.SHAPES.every(function (s) { return s.cols === 10 && s.rows.length === 12 && s.need <= 120; }), '所有图案匹配 10×12 墙面');
  assert.ok(park.SHAPES[11].free && park.SHAPES[11].name === '自由', '第 12 张为自由拼');
  var wl = park.wallLayout({ x: 0, y: 0, w: 390, h: 600 }, 10, 12);
  assert.ok(wl.board.w >= 300, '拼图画板横向铺满，不再被图鉴挤窄');
  assert.ok(wl.sample.y >= wl.board.y + wl.board.h && wl.sample.w >= 300, '形状图鉴为画板下方横向条带');
  assert.ok(wl.palette.x >= wl.board.x + wl.board.w, '调色板仍紧贴画板右侧');
  assert.ok(park.SHAPES[0].need >= 38, '形状图鉴 38 张起步');
  assert.ok(park.SHAPES.some(function (s) { return s.name === '蘑菇'; }), '草莓已换成蘑菇');
  assert.ok(!park.SHAPES.some(function (s) { return s.name === '草莓'; }), '不再保留草莓图案');
  // 样例贴纸不锁定直接开放：0 贴纸也能看全部形状、选中照拼
  var p = park.createWall(field, { stickers: 0 }, config);
  assert.ok(park.SHAPES.every(function (s) { return park.shapeUnlocked(p, s); }), '全部形状直接开放');
  assert.strictEqual(park.currentShape(p).name, '火箭', '默认指向第一个形状');
  p.selectedShape = 1;
  assert.strictEqual(park.currentShape(p).name, park.SHAPES[1].name, '选中的形状立即生效');
  p.selectedShape = -1;
  assert.strictEqual(park.currentShape(p).name, '火箭', '清掉选择回到第一个形状');
});

test('自由拼：贴纸按格消耗，收藏不返还，补领新贴纸后可继续贴下一幅', function () {
  var p = park.createWall(field, { stickers: 3 }, config);
  p.selectedShape = park.SHAPES.length - 1;
  assert.ok(park.isFreeShape(p), '选中自由拼');
  var g = p.grid;
  function center(c, r) {
    return { x: g.x + c * g.cell + g.cell / 2, y: g.y + r * g.cell + g.cell / 2 };
  }
  var a = center(0, 0), b = center(1, 0), c = center(2, 0), d = center(3, 0);
  assert.ok(park.placeSticker(p, a.x, a.y), '自由拼可贴任意格');
  assert.ok(park.placeSticker(p, b.x, b.y), '自由拼可贴任意格');
  assert.ok(park.placeSticker(p, c.x, c.y), '自由拼可贴任意格');
  assert.strictEqual(p.placed.length, 3, '3 张贴纸贴出 3 个位置');
  assert.strictEqual(p.stickers, 0, '自由拼同样按格消耗贴纸');
  assert.ok(!park.placeSticker(p, d.x, d.y), '贴纸用完不能再贴');
  assert.ok(park.placeSticker(p, a.x, a.y), '同色再点可擦除');
  assert.strictEqual(p.placed.length, 2, '擦除生效');
  assert.strictEqual(p.stickers, 1, '擦除返还 1 张贴纸');
  assert.ok(park.placeSticker(p, a.x, a.y), '擦除的贴纸可重新贴上');
  assert.strictEqual(p.stickers, 0, '重新贴上后贴纸归零');

  assert.ok(park.archiveWall(p), '自由作品可收藏');
  assert.strictEqual(p.walls.length, 1, '收藏册新增 1 张');
  assert.strictEqual(park.wallEntryName(p.walls[0]), '自由拼', '自由作品带自定义名称收藏');
  assert.strictEqual(park.wallEntryPlaced(p.walls[0]).length, 3, '收藏作品保留全部泡泡');
  assert.strictEqual(p.stickers, 0, '收藏不返还当前画板上的贴纸');
  assert.strictEqual(p.viewAlbum, -2, '收藏后进入收藏册预览');
  p.viewAlbum = -1;
  assert.ok(park.isFreeShape(p), '自由图鉴仍为当前形状，可继续贴下一幅');
  assert.ok(!park.placeSticker(p, d.x, d.y), '不领新贴纸不能再贴下一幅');

  p.stickers = 3;
  assert.ok(park.placeSticker(p, d.x, d.y), '补领贴纸后可继续贴自由图案');
  assert.strictEqual(p.placed.length, 1, '新作品已开始');
  assert.strictEqual(p.stickers, 2, '新作品继续正常消耗贴纸');
  assert.ok(park.clearWall(p), '清空成功');
  assert.strictEqual(p.stickers, 3, '清空重拼返还贴纸，不算新收藏作品');

  var zero = park.createWall(field, { stickers: 0 }, config);
  zero.selectedShape = park.SHAPES.length - 1;
  assert.ok(!park.placeSticker(zero, a.x, a.y), '0 贴纸时自由拼也不能贴');
});

test('自由拼自定义名称：随画板存档并写进收藏册，兼容旧数组存档', function () {
  var p = park.createWall(field, { stickers: 2, freeName: '小月亮' }, config);
  assert.strictEqual(p.freeName, '小月亮', '读取自定义名称');
  p.selectedShape = park.SHAPES.length - 1;
  var pt = cellAt(p, 1, 1);
  assert.ok(park.placeSticker(p, pt.x, pt.y));
  assert.ok(park.archiveWall(p));
  assert.strictEqual(p.walls[0].name, '小月亮', '收藏作品以自定义名称保存');
  var legacy = park.createWall(field, {
    walls: [[{ x: 1, y: 2, r: 3, colorId: 'blue', col: 0, row: 0 }]]
  }, config);
  assert.strictEqual(park.wallEntryName(legacy.walls[0]), '', '旧数组存档兼容');
  assert.strictEqual(park.wallEntryPlaced(legacy.walls[0]).length, 1);
});

test('收藏册管理：隐藏、恢复与永久删除', function () {
  var p = park.createWall(field, { stickers: 0 }, config);
  p.walls = [
    { name: 'A', hidden: false, placed: [{ x: 1, y: 1, r: 3, colorId: 'blue', col: 0, row: 0 }] },
    { name: 'B', hidden: false, placed: [{ x: 2, y: 1, r: 3, colorId: 'red', col: 1, row: 0 }] }
  ];
  assert.strictEqual(park.setWallEntryHidden(p, 0, true), true);
  assert.ok(park.wallEntryHidden(p.walls[0]), '可隐藏指定作品');
  assert.ok(!park.wallEntryHidden(p.walls[1]), '其余作品不受影响');
  assert.strictEqual(park.setWallEntryHidden(p, 0, false), true);
  assert.ok(!park.wallEntryHidden(p.walls[0]), '可恢复到收藏册');
  assert.strictEqual(park.deleteWallEntry(p, 0), true);
  assert.strictEqual(p.walls.length, 1, '永久删除后作品数减少');
  assert.strictEqual(park.wallEntryName(p.walls[0]), 'B', '删除的是指定作品');
  assert.strictEqual(park.deleteWallEntry(p, 5), false, '越界删除不生效');
});

console.log('\n' + pass + ' 项乐园测试通过');
