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

test('贴纸墙：有贴纸才能贴上', function () {
  var p = park.createWall(field, { stickers: 1, wall: [] }, config);
  assert.ok(park.placeSticker(p, 120, 300));
  assert.strictEqual(p.placed.length, 1);
  assert.strictEqual(p.stickers, 0);
  assert.ok(!park.placeSticker(p, 200, 360), '没有贴纸就不能再贴');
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
  assert.ok(park.placeSticker(p, first.x, first.y), '点已贴的可以取下');
  assert.strictEqual(p.placed.length, 1);
  assert.strictEqual(p.stickers, 3);
});

console.log('\n' + pass + ' 项乐园测试通过');
