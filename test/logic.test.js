/**
 * 逻辑层单元测试：闯关规则引擎 + 泡泡物理。
 * node test/logic.test.js
 */
var assert = require('assert');
var logic = require('../src/logic.js');
var config = require('../src/config.js');

var pass = 0;
function test(name, fn) {
  fn();
  pass += 1;
  console.log('  ok  ' + name);
}

function seededRng(seed) {
  var s = seed;
  return function () {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

var FIELD = { x: 0, y: 140, w: 390, h: 600 };

// —— 泡泡物理 ——
test('createGame 生成正确数量漂浮泡泡', function () {
  var g = logic.createGame(config, FIELD, seededRng(7), 1000);
  assert.strictEqual(g.bubbles.length, config.bubble.maxCount);
  g.bubbles.forEach(function (b) {
    assert.strictEqual(b.state, logic.states.floating);
    assert.ok(b.r >= config.bubble.minRadius && b.r <= config.bubble.maxRadius);
    assert.ok(b.fall > 0);
  });
});

test('makeBubble 屏内生成', function () {
  var b = logic.makeBubble(config, FIELD, seededRng(1), 1000, true);
  assert.ok(b.y >= FIELD.y && b.y <= FIELD.y + FIELD.h);
});

test('pickSpawnPoint：屏内落点不越界', function () {
  var rng = seededRng(9);
  var others = [
    { state: 'floating', x: 60, y: 200, r: 30 },
    { state: 'floating', x: 320, y: 500, r: 30 }
  ];
  for (var i = 0; i < 20; i++) {
    var p = logic.pickSpawnPoint(FIELD, 26, others, rng);
    assert.ok(p.x >= FIELD.x + 26 && p.x <= FIELD.x + FIELD.w - 26);
    assert.ok(p.y >= FIELD.y + 26 && p.y <= FIELD.y + FIELD.h - 26);
  }
});

test('advance：下落 + 出界重生', function () {
  var g = logic.createGame(config, FIELD, seededRng(3), 1000);
  var b = g.bubbles[0];
  var y0 = b.y;
  logic.advance(g, config, 1200, 100);
  assert.ok(b.y > y0, '下落');
});

test('hitTest 命中圆心', function () {
  var g = logic.createGame(config, FIELD, seededRng(5), 1000);
  g.bubbles = [g.bubbles[0]];
  var b = g.bubbles[0];
  assert.strictEqual(logic.hitTest(g, b.x, b.y), 0);
  logic.popBubble(g, 0, 1000);
  assert.strictEqual(logic.hitTest(g, b.x, b.y), -1);
});

test('popColor：可见同色一起爆', function () {
  var g = logic.createGame(config, FIELD, seededRng(2), 1000);
  var target = config.colors[0].id;
  g.bubbles = [
    { id: 1, state: 'floating', x: 100, y: 300, r: 20, baseX: 100, fall: 0.01, swayAmp: 0, swaySpeed: 0, phase: 0, colorId: target, color: logic.colorDef(config, target), born: 1000, popAt: 0 },
    { id: 2, state: 'floating', x: 200, y: 320, r: 20, baseX: 200, fall: 0.01, swayAmp: 0, swaySpeed: 0, phase: 0, colorId: target, color: logic.colorDef(config, target), born: 1000, popAt: 0 }
  ];
  var res = logic.popColor(g, target, 1000, { originX: 100, originY: 300, stagger: 20 });
  assert.strictEqual(res.count, 2);
  assert.ok(res.score > 0);
});

test('chainScore 纯线性每颗5分，大连爆不再平方爆炸', function () {
  assert.strictEqual(logic.chainScore(2, config), 10);
  assert.strictEqual(logic.chainScore(10, config), 50);
  assert.strictEqual(logic.chainScore(28, config), 140);
  assert.strictEqual(logic.chainScore(0, config), 0);
});

// —— 闯关：关卡定义 ——
test('stageDef：前25关各一种玩法，第26关循环+难度递增', function () {
  assert.strictEqual(config.stages.length, 25);
  assert.strictEqual(logic.stageDef(config, 0).rule, 'clearColor');
  assert.strictEqual(logic.stageDef(config, 0).level, 1);
  assert.strictEqual(logic.stageDef(config, 11).rule, 'avoidOrder');
  assert.strictEqual(logic.stageDef(config, 12).rule, 'bigBubble');
  assert.strictEqual(logic.stageDef(config, 15).rule, 'bombBig');
  assert.strictEqual(logic.stageDef(config, 16).rule, 'focusColor');
  assert.strictEqual(logic.stageDef(config, 24).rule, 'overtime');
  var s26 = logic.stageDef(config, 25);
  assert.strictEqual(s26.rule, 'clearColor');
  assert.strictEqual(s26.loop, 1);
  assert.ok(s26.params.count > config.stages[0].params.count, '数量递增');
  assert.ok(s26.params.time <= config.stages[0].params.time, '时限递减');
});

test('stageScale.startLoop：难度起点前移，前几关即原100关左右难度', function () {
  var startLoop = config.stageScale.startLoop || 0;
  assert.ok(startLoop >= 1, '已启用难度起点前移');
  var s1 = logic.stageDef(config, 0);
  var s4 = logic.stageDef(config, 3);
  assert.strictEqual(s1.loop, 0, '玩法轮次不变');
  assert.deepStrictEqual(s1.params, logic.scaleParams(config.stages[0].params, startLoop, config.stageScale));
  assert.deepStrictEqual(s4.params, logic.scaleParams(config.stages[3].params, startLoop, config.stageScale));
  assert.ok(s1.params.minPop > config.stages[0].params.minPop, '第1关比原始第1关更难');
  assert.ok(s1.brief.indexOf(String(s1.params.count)) >= 0, '关卡说明跟随新难度');
});

test('themeForStage：每关对应主题', function () {
  var s = logic.stageDef(config, 2);
  var t = logic.themeForStage(config, s);
  assert.strictEqual(t.name, config.themes[s.theme].name);
});

// —— 闯关：等级与皮肤 ——
test('levelInfo：等级=通关数+1', function () {
  assert.strictEqual(logic.levelInfo(0, config).level, 1);
  assert.strictEqual(logic.levelInfo(5, config).level, 6);
  assert.strictEqual(logic.levelInfo(5, config).cleared, 5);
});

test('isSkinUnlocked：通关第N关解锁第N套', function () {
  assert.ok(!logic.isSkinUnlocked(0, 0, config), '未通关不解锁');
  assert.ok(logic.isSkinUnlocked(0, 1, config), '通关第1关解锁第1套');
  assert.ok(logic.isSkinUnlocked(4, 5, config), '通关第5关解锁第5套');
  assert.ok(!logic.isSkinUnlocked(9, 5, config), '未通关第10关不解锁第10套');
});

test('equippedSkin：选已解锁的生效', function () {
  assert.strictEqual(logic.equippedSkin({ skin: 0 }, 1, config).name, config.themes[0].name);
  assert.strictEqual(logic.equippedSkin({ skin: 0 }, 0, config), null, '未解锁不返回');
  assert.strictEqual(logic.equippedSkin({ skin: null }, 5, config), null, '未选返回 null');
});

test('normalizeRecord：兼容旧存档，保留皮肤', function () {
  var r = logic.normalizeRecord({ total: 99999, skin: 2 });
  assert.strictEqual(r.cleared, 0, '旧 total 不迁移为通关数');
  assert.strictEqual(r.skin, 2, '保留已选皮肤');
  assert.strictEqual(r.relaxPopped, 0);
  assert.strictEqual(r.dailyDate, '', '旧存档没有领取日期');
  assert.ok(logic.canClaimDaily(r, Date.now()), '旧存档当天仍可领贴纸');
});

// —— 闯关：规则引擎 ——
test('clearColor 规则：戳够目标色通关', function () {
  var ss = logic.createStage(config, 0, FIELD, seededRng(1), 1000, false);
  var need = ss.stage.params.count;
  assert.strictEqual(ss.stage.rule, 'clearColor');
  ss.rule.onPop({ colorId: 'red', count: (ss.stage.params.minPop || 1) - 1 }, 1050);
  assert.ok(!ss.rule.checkWin(ss.game, 1050), '一次不够不计数');
  ss.rule.onPop({ colorId: 'red', count: need - 1 }, 1100);
  assert.ok(!ss.rule.checkWin(ss.game, 1100), '未达目标不通关');
  ss.rule.onPop({ colorId: 'red', count: ss.stage.params.minPop || 1 }, 1200);
  assert.ok(ss.rule.checkWin(ss.game, 1200), '达到目标通关');
});

test('avoidColor 规则：碰炸弹色判失败', function () {
  var ss = logic.createStage(config, 3, FIELD, seededRng(1), 1000, false);
  assert.strictEqual(ss.stage.rule, 'avoidColor');
  var bomb = { colorId: ss.stage.params.bomb };
  assert.strictEqual(ss.rule.beforePop(bomb, 1100), 'fail', '碰炸弹返回 fail');
  var safe = { colorId: 'red' };
  assert.strictEqual(ss.rule.beforePop(safe, 1100), null, '安全色放行');
});

test('precise 规则：限击数用完未达标判失败', function () {
  var ss = logic.createStage(config, 9, FIELD, seededRng(1), 1000, false);
  assert.strictEqual(ss.stage.rule, 'precise');
  var taps = ss.stage.params.taps;
  for (var i = 0; i < taps; i++) ss.rule.onTap(1100);
  assert.ok(ss.rule.checkFail(ss.game, 1100), '击数用完未达标判失败');
});

test('orderColor 规则：按顺序爆色推进', function () {
  var ss = logic.createStage(config, 6, FIELD, seededRng(1), 1000, false);
  var order = ss.stage.params.order;
  var mb = ss.stage.params.minBurst;
  ss.rule.onPop({ colorId: order[0], count: mb }, 1100);
  ss.rule.onPop({ colorId: order[1], count: mb - 1 }, 1200);
  assert.ok(!ss.rule.checkWin(ss.game, 1200), '连爆不够不推进');
  ss.rule.onPop({ colorId: order[1], count: mb }, 1250);
  ss.rule.onPop({ colorId: order[2], count: mb + 1 }, 1300);
  assert.ok(!ss.rule.checkWin(ss.game, 1300), '一轮未完成');
  ss.rule.onPop({ colorId: order[0], count: mb }, 1350);
  ss.rule.onPop({ colorId: order[1], count: mb }, 1400);
  ss.rule.onPop({ colorId: order[2], count: mb + 1 }, 1450);
  assert.ok(ss.rule.checkWin(ss.game, 1450), '两轮完成通关');
  var ss2 = logic.createStage(config, 6, FIELD, seededRng(2), 1000, false);
  ss2.rule.onPop({ colorId: order[0], count: mb }, 1100);
  ss2.rule.onPop({ colorId: order[2], count: 1 }, 1200);
  assert.ok(!ss2.rule.checkWin(ss2.game, 1200), '顺序错误重置进度');
  var ss3 = logic.createStage(config, 6, FIELD, seededRng(3), 1000, false);
  ss3.rule.onPop({ colorId: order[0], count: mb - 1 }, 1100);
  ss3.rule.onPop({ colorId: order[2], count: 1 }, 1200);
  ss3.rule.onPop({ colorId: order[0], count: mb }, 1300);
  ss3.rule.onPop({ colorId: order[1], count: mb }, 1400);
  ss3.rule.onPop({ colorId: order[2], count: mb + 1 }, 1500);
  ss3.rule.onPop({ colorId: order[0], count: mb }, 1550);
  ss3.rule.onPop({ colorId: order[1], count: mb }, 1600);
  ss3.rule.onPop({ colorId: order[2], count: mb + 1 }, 1650);
  assert.ok(ss3.rule.checkWin(ss3.game, 1650), '点错后点回起始色可重新起步');
});

test('popCluster：只爆挨着的同色，远处同色留下', function () {
  var g = logic.createGame(config, FIELD, seededRng(2), 1000);
  var target = 'red';
  g.bubbles = [
    { id: 1, state: 'floating', x: 100, y: 300, r: 20, baseX: 100, fall: 0, swayAmp: 0, swaySpeed: 0, phase: 0, colorId: target, color: logic.colorDef(config, target), born: 1000, popAt: 0 },
    { id: 2, state: 'floating', x: 128, y: 300, r: 20, baseX: 128, fall: 0, swayAmp: 0, swaySpeed: 0, phase: 0, colorId: target, color: logic.colorDef(config, target), born: 1000, popAt: 0 },
    { id: 3, state: 'floating', x: 320, y: 300, r: 20, baseX: 320, fall: 0, swayAmp: 0, swaySpeed: 0, phase: 0, colorId: target, color: logic.colorDef(config, target), born: 1000, popAt: 0 }
  ];
  var res = logic.popCluster(g, 0, 1000, { originX: 100, originY: 300, stagger: 0 });
  assert.strictEqual(res.count, 2, '近处两颗一起爆');
  assert.strictEqual(g.bubbles[2].state, 'floating', '远处同色还在');
});

test('clearScreen 规则：局部连锁且不补泡，清完才通关', function () {
  var ss = logic.createStage(config, 7, FIELD, seededRng(4), 1000, false);
  assert.strictEqual(ss.stage.rule, 'clearScreen');
  assert.ok(ss.game.noRespawn, '清屏关关闭补泡');
  assert.ok(ss.rule.localPop, '清屏关只用局部连锁');
  var start = logic.floatingCount(ss.game);
  var same = ss.game.bubbles.filter(function (b) { return b.colorId === ss.game.bubbles[0].colorId; }).length;
  var res = logic.popCluster(ss.game, 0, 1000, {});
  assert.ok(res.count >= 1, '至少爆掉点中的泡泡');
  assert.ok(res.count <= same, '不会超过该色总数');
  if (same > 1) assert.ok(res.count < start, '一击不会清完全场');
  var afterPop = logic.floatingCount(ss.game);
  assert.ok(!ss.rule.checkWin(ss.game, 1000), '没清完不通关');
  logic.advance(ss.game, config, 1000 + config.bubble.popAnimDuration + 20, 16);
  assert.strictEqual(logic.floatingCount(ss.game), afterPop, '动画结束后不补回');
});

test('scaleParams：循环关会收紧清屏时限、精准击和连击窗口', function () {
  var loopedClear = logic.stageDef(config, 25 + 7);
  assert.strictEqual(loopedClear.rule, 'clearScreen');
  assert.ok(loopedClear.params.time < config.stages[7].params.time, '清屏时限下降');
  var loopedPrecise = logic.stageDef(config, 25 + 9);
  assert.strictEqual(loopedPrecise.rule, 'precise');
  assert.ok(loopedPrecise.params.count > config.stages[9].params.count, '精准目标增加');
  assert.ok(loopedPrecise.params.taps <= config.stages[9].params.taps, '精准击数不增加');
  var loopedKeep = logic.stageDef(config, 25 + 10);
  assert.strictEqual(loopedKeep.rule, 'keepChain');
  assert.ok(loopedKeep.params.window <= config.stages[10].params.window, '连击窗口收紧');
  assert.ok(loopedKeep.params.duration <= config.stages[10].params.duration, '连击时长收紧');
});

test('avoidOrder 规则：按顺序推进，碰炸弹失败，点回起始色可重来', function () {
  var ss = logic.createStage(config, 11, FIELD, seededRng(5), 1000, false);
  assert.strictEqual(ss.stage.rule, 'avoidOrder');
  var order = ss.stage.params.order;
  var mb = ss.stage.params.minBurst;
  assert.strictEqual(ss.rule.beforePop({ colorId: ss.stage.params.bomb }, 1100), 'fail', '碰炸弹失败');
  assert.strictEqual(ss.rule.beforePop({ colorId: order[0] }, 1100), null, '顺序色放行');
  ss.rule.onPop({ colorId: order[0], count: mb }, 1100);
  ss.rule.onPop({ colorId: order[2], count: mb - 1 }, 1200);
  assert.ok(!ss.rule.checkWin(ss.game, 1200), '顺序错误未通关');
  ss.rule.onPop({ colorId: order[0], count: mb }, 1300);
  ss.rule.onPop({ colorId: order[1], count: mb - 1 }, 1400);
  assert.ok(!ss.rule.checkWin(ss.game, 1400), '连爆不够不推进');
  ss.rule.onPop({ colorId: order[1], count: mb }, 1450);
  ss.rule.onPop({ colorId: order[2], count: mb + 1 }, 1500);
  assert.ok(!ss.rule.checkWin(ss.game, 1500), '一轮未完成');
  ss.rule.onPop({ colorId: order[0], count: mb }, 1550);
  ss.rule.onPop({ colorId: order[1], count: mb }, 1600);
  ss.rule.onPop({ colorId: order[2], count: mb + 1 }, 1650);
  assert.ok(ss.rule.checkWin(ss.game, 1650), '重来后按顺序完成通关');
});

// —— 闯关：第 17~25 关新增玩法 ——
test('focusColor：戳错颜色进度清零', function () {
  var ss = logic.createStage(config, 16, FIELD, seededRng(1), 1000, false);
  assert.strictEqual(ss.stage.rule, 'focusColor');
  ss.rule.onPop({ colorId: 'red', count: 5 }, 1100);
  ss.rule.onPop({ colorId: 'yellow', count: 9 }, 1200);
  assert.ok(!ss.rule.checkWin(ss.game, 1200), '戳错后未通关');
  assert.ok(ss.rule.hud(ss.game, 1200).progress.indexOf('0/') === 0, '进度已清零');
  ss.rule.onPop({ colorId: 'red', count: ss.stage.params.count }, 1300);
  assert.ok(ss.rule.checkWin(ss.game, 1300), '重新凑满通关');
});

test('tinyBubble：只数小泡，大泡忽略', function () {
  var ss = logic.createStage(config, 17, FIELD, seededRng(1), 1000, false);
  assert.strictEqual(ss.stage.rule, 'tinyBubble');
  var maxR = ss.stage.params.maxR;
  assert.strictEqual(ss.rule.beforePop({ colorId: 'yellow', r: maxR + 2 }, 1000), 'ignore', '大泡忽略');
  assert.strictEqual(ss.rule.beforePop({ colorId: 'yellow', r: maxR - 2 }, 1000), null, '小泡放行');
  ss.rule.beforePop({ colorId: 'yellow', r: maxR - 2 }, 1000);
  ss.rule.onPop({ colorId: 'yellow', count: 3, bubbles: [{ r: maxR - 2 }, { r: maxR + 2 }, { r: maxR - 4 }] }, 1000);
  assert.strictEqual(ss.rule.hud(ss.game, 1000).progress.split('/')[0], '2', '只计小泡');
});

test('pairChain：同色连续两次达标连爆记 1 对，小连爆打断', function () {
  var ss = logic.createStage(config, 18, FIELD, seededRng(1), 1000, false);
  var mc = ss.stage.params.minChain;
  ss.rule.onPop({ colorId: 'red', count: mc }, 1000);
  ss.rule.onPop({ colorId: 'red', count: mc }, 1000);
  assert.strictEqual(ss.rule.hud(ss.game, 1000).progress, '1/' + ss.stage.params.pairs, '成 1 对');
  ss.rule.onPop({ colorId: 'red', count: 2 }, 1000);
  ss.rule.onPop({ colorId: 'red', count: mc }, 1000);
  assert.strictEqual(ss.rule.hud(ss.game, 1000).progress, '1/' + ss.stage.params.pairs, '小连爆打断不成对');
});

test('chainScore：只有达标连爆计分，累计到目标通关', function () {
  var ss = logic.createStage(config, 19, FIELD, seededRng(1), 1000, false);
  var mc = ss.stage.params.minChain;
  ss.rule.onPop({ colorId: 'red', count: 2 }, 1000);
  ss.rule.onPop({ colorId: 'red', count: mc + 1 }, 1000);
  assert.strictEqual(ss.rule.hud(ss.game, 1000).progress.split('/')[0], String(mc + 1), '落单不计分');
  ss.rule.onPop({ colorId: 'blue', count: ss.stage.params.target }, 1000);
  assert.ok(ss.rule.checkWin(ss.game, 1000), '积分达标通关');
});

test('shuffleBomb：炸弹色按时间轮换，HUD 同步显示', function () {
  var ss = logic.createStage(config, 20, FIELD, seededRng(1), 1000, false);
  var bombs = ss.stage.params.bombColors;
  var swap = ss.stage.params.swapEvery * 1000;
  assert.strictEqual(ss.rule.beforePop({ colorId: bombs[0] }, 1000), 'fail', '当前炸弹色失败');
  assert.strictEqual(ss.rule.beforePop({ colorId: bombs[1] }, 1000), null, '另一色放行');
  assert.strictEqual(ss.rule.beforePop({ colorId: bombs[1] }, 1000 + swap), 'fail', '时间到轮换炸弹');
  assert.strictEqual(ss.rule.hud(ss.game, 1000 + swap).chips[0].colorId, bombs[1], 'HUD 跟随轮换');
});

test('ninjaHold：撑满时长通关，超容忍失败', function () {
  var ss = logic.createStage(config, 21, FIELD, seededRng(1), 1000, false);
  var dur = ss.stage.params.duration * 1000;
  assert.ok(ss.rule.checkWin(ss.game, 1000 + dur), '忍住撑满通关');
  assert.ok(!ss.rule.checkFail(ss.game, 1000 + 500), '容忍内不失败');
  ss.rule.onPop({ colorId: 'red', count: 1 }, 1100);
  ss.rule.onPop({ colorId: 'red', count: 1 }, 1200);
  assert.ok(!ss.rule.checkFail(ss.game, 1200), '刚好容忍不失败');
  ss.rule.onPop({ colorId: 'red', count: 1 }, 1300);
  assert.ok(ss.rule.checkFail(ss.game, 1300), '超过容忍失败');
});

test('lockColor：第一击锁定目标色', function () {
  var ss = logic.createStage(config, 22, FIELD, seededRng(1), 1000, false);
  assert.strictEqual(ss.rule.hud(ss.game, 1000).progress, '未锁定', '开局未锁定');
  ss.rule.onPop({ colorId: 'blue', count: 1 }, 1000);
  var hud = ss.rule.hud(ss.game, 1000);
  assert.ok(hud.target.indexOf('天空蓝') >= 0, '第一击锁定目标色');
  ss.rule.onPop({ colorId: 'blue', count: ss.stage.params.count }, 1000);
  assert.ok(ss.rule.checkWin(ss.game, 1000), '锁定后凑满通关');
});

test('frenzy：泡泡生成速度加倍', function () {
  var ss = logic.createStage(config, 23, FIELD, seededRng(1), 1000, false);
  assert.strictEqual(ss.stage.rule, 'frenzy');
  assert.strictEqual(ss.rule.speed, ss.stage.params.speed, '生成速度跟随配置');
  ss.rule.onPop({ colorId: 'red', count: ss.stage.params.count }, 1000);
  assert.ok(ss.rule.checkWin(ss.game, 1000), '戳满通关');
});

test('overtime：达标连爆续时，凑满通关', function () {
  var ss = logic.createStage(config, 24, FIELD, seededRng(1), 1000, false);
  var base = ss.rule.timeLimit;
  var mc = ss.stage.params.minChain;
  ss.rule.onPop({ colorId: 'red', count: 2 }, 1000);
  assert.strictEqual(ss.rule.timeLimit, base, '落单不加时');
  ss.rule.onPop({ colorId: 'red', count: mc }, 1000);
  assert.strictEqual(ss.rule.timeLimit, base + ss.stage.params.bonus * 1000, '连爆加时');
  ss.rule.onPop({ colorId: 'red', count: ss.stage.params.count }, 1000);
  assert.ok(ss.rule.checkWin(ss.game, 1000), '凑满通关');
});

test('keepChain HUD：显示连爆窗口剩余时间', function () {
  var ss = logic.createStage(config, 10, FIELD, seededRng(1), 1000, false);
  var hud = ss.rule.hud(ss.game, 1000);
  assert.ok(hud.progress.indexOf('剩') >= 0, '进度里有窗口剩余');
});

test('keepChain 规则：撑满时长通关，超窗失败', function () {
  var ss = logic.createStage(config, 10, FIELD, seededRng(1), 1000, false);
  var dur = ss.stage.params.duration * 1000;
  assert.ok(ss.rule.checkWin(ss.game, 1000 + dur), '撑满时长通关');
  var win = ss.stage.params.window * 1000;
  assert.ok(ss.rule.checkFail(ss.game, 1000 + win + 600), '超过窗口判失败');
});

test('updateStage：达标判通关', function () {
  var ss = logic.createStage(config, 0, FIELD, seededRng(1), 1000, false);
  ss.rule.onPop({ colorId: 'red', count: ss.stage.params.count }, 1100);
  var ev = logic.updateStage(ss, config, 1200, 16);
  assert.strictEqual(ev, 'won', '达标判通关');
});

test('parkKind：乐园四种玩法轮流出现', function () {
  assert.strictEqual(logic.parkKind(5), 'blow');
  assert.strictEqual(logic.parkKind(10), 'burst');
  assert.strictEqual(logic.parkKind(15), 'pop');
  assert.strictEqual(logic.parkKind(20), 'drag');
  assert.strictEqual(logic.parkKind(4), null);
  assert.strictEqual(logic.parkKind(12), null);
  assert.strictEqual(logic.parkKind(25), 'blow');
});

test('roundStages：无限关卡下展示当前章节一轮（25 种玩法循环）', function () {
  // 通关 59 关（正在打第 60 关）：第 3 轮 51~75 关，共 25 关
  var rows = logic.roundStages(config, 59);
  assert.strictEqual(rows.length, 25);
  assert.strictEqual(rows[0].level, 51);
  assert.strictEqual(rows[0].name, '色彩入门');
  // 通关 20 关：第 1 轮 1~25 关
  var mid = logic.roundStages(config, 20);
  assert.strictEqual(mid.length, 25);
  assert.strictEqual(mid[0].level, 1);
  assert.strictEqual(mid[16].level, 17);
});

test('chapterInfo：无限关卡下每 75 关 = 1 章（25 种玩法 × 3 轮），章节名循环', function () {
  var c1 = logic.chapterInfo(0, config);
  assert.strictEqual(c1.chapter, 1);
  assert.strictEqual(c1.size, 75);
  assert.strictEqual(c1.name, '初识泡泡');
  var c3 = logic.chapterInfo(150, config);
  assert.strictEqual(c3.chapter, 3);
  assert.strictEqual(c3.name, '连爆高手');
  // 第 76 关进入第 2 章；第 6 章章节名循环回第一个
  var c6 = logic.chapterInfo(449, config);
  assert.strictEqual(c6.chapter, 6);
  assert.strictEqual(c6.name, '初识泡泡');
});

test('stageFinished/canStartStage：无限关卡永不 finished', function () {
  assert.ok(!logic.stageFinished(0, config));
  assert.ok(!logic.stageFinished(59, config));
  assert.ok(!logic.stageFinished(60, config), '无限关卡通关 60 关也不 finished');
  assert.ok(!logic.stageFinished(1000, config), '无限关卡通关 1000 关也不 finished');
  assert.ok(logic.canStartStage(60, config));
});

test('stageStars：按剩余时间与连爆数给 1~3 星', function () {
  var s3 = logic.stageStars({ rule: { timeLimit: 40000 }, startedAt: 0, now: 5000, game: { maxCombo: 9 } }, config);
  assert.strictEqual(s3.stars, 3, '剩余多+大连爆=3星');
  var s1 = logic.stageStars({ rule: { timeLimit: 40000 }, startedAt: 0, now: 39000, game: { maxCombo: 2 } }, config);
  assert.strictEqual(s1.stars, 1, '时间耗尽+无连爆=1星');
  // 剩余 40%（≥25% 但 <50%）= 时间2星，连爆5 = 2星，平均2星
  var s2 = logic.stageStars({ rule: { timeLimit: 40000 }, startedAt: 0, now: 24000, game: { maxCombo: 5 } }, config);
  assert.strictEqual(s2.stars, 2, '中间档=2星');
  // 无时限关卡（keepChain）直接满时间星
  var sKeep = logic.stageStars({ rule: { timeLimit: 0 }, startedAt: 0, now: 0, game: { maxCombo: 3 } }, config);
  assert.strictEqual(sKeep.timeStar, 3);
});

test('rebirth 转生：集星门槛、奖励与加成', function () {
  assert.strictEqual(logic.rebirthCount(74, config), 0);
  assert.strictEqual(logic.rebirthCount(75, config), 1, '满一章（75 关）可转生');
  assert.strictEqual(logic.rebirthCount(150, config), 2);
  assert.strictEqual(logic.rebirthStarGoal(0, config), 150);
  assert.strictEqual(logic.rebirthStarGoal(1, config), 160);
  assert.strictEqual(logic.rebirthStarGoal(5, config), 200);
  assert.strictEqual(logic.rebirthStarGoal(9, config), 225, '封顶满分 225');
  var rw = logic.rebirthReward(1, config);
  assert.strictEqual(rw.bonusPct, 5);
  assert.strictEqual(rw.skin, '轮回·青');
  var rw7 = logic.rebirthReward(7, config);
  assert.strictEqual(rw7.bonusPct, 30, '加成封顶 30%');
});

test('monthKey/prevMonthKey：月份与上月计算', function () {
  var may = new Date(2026, 4, 15, 12, 0, 0).getTime();
  assert.strictEqual(logic.monthKey(may), '2026-05');
  assert.strictEqual(logic.prevMonthKey('2026-05'), '2026-04');
  assert.strictEqual(logic.prevMonthKey('2026-01'), '2025-12');
});

test('seasonCheck：只有上月通关满一章（75 关）才次月重置，积分/段位/贴纸永不重置', function () {
  var may = new Date(2026, 4, 20, 12, 0, 0).getTime();
  var jun = new Date(2026, 5, 1, 12, 0, 0).getTime();
  var jul = new Date(2026, 6, 1, 12, 0, 0).getTime();

  // 老存档首次检查只标记月份，不误清进度
  var r = logic.createRecord();
  r.cleared = 23; r.score = 1200; r.stickers = 7; r.dailyStreak = 4;
  var rankBefore = logic.rankInfo(r.score, config).name;
  assert.strictEqual(logic.seasonCheck(r, config, may).reset, false);
  assert.strictEqual(r.seasonMonth, '2026-05');
  assert.strictEqual(r.cleared, 23);

  // 5 月未通关一章（75 关），6 月不重置
  assert.strictEqual(logic.seasonCheck(r, config, jun).reset, false);
  assert.strictEqual(r.cleared, 23, '未通关一章保留当前关卡');
  assert.strictEqual(r.seasonMonth, '2026-06');

  // 6 月通关满一章
  r.cleared = 75; r.clearedMonth = '2026-06';
  assert.strictEqual(logic.seasonCheck(r, config, jun).reset, false, '同月不重复结算');
  var res = logic.seasonCheck(r, config, jul);
  assert.ok(res.reset, '上月通关满一章，次月重置');
  assert.strictEqual(r.cleared, 0, '关卡回到第 1 关');
  assert.strictEqual(r.clearedMonth, '');
  assert.strictEqual(r.monthBadges, 1, '获得 1 枚月度纪念徽章');
  assert.strictEqual(r.score, 1200 + (config.season.bonusScore || 50), '积分不清零，另给纪念奖励');
  assert.strictEqual(r.stickers, 7, '贴纸保留');
  assert.strictEqual(r.dailyStreak, 4, '签到天数保留');
  assert.strictEqual(logic.rankInfo(r.score, config).name, rankBefore, '段位不重置');

  // 同月再次检查不再重置
  assert.strictEqual(logic.seasonCheck(r, config, jul).reset, false);
  assert.strictEqual(r.monthBadges, 1);

  // 跨月未打开游戏（跳过了 8 月），9 月回来也不误重置
  var sep = new Date(2026, 8, 1, 12, 0, 0).getTime();
  r.cleared = 75; r.clearedMonth = '2026-07';
  assert.strictEqual(logic.seasonCheck(r, config, sep).reset, false, '非上月通关不重置');
  assert.strictEqual(r.cleared, 75);
});

test('rankInfo：36 阶按积分递进，带小阶与升级进度', function () {
  var r0 = logic.rankInfo(0, config);
  assert.strictEqual(r0.name, '萌芽泡');
  assert.strictEqual(r0.tier, 0);
  assert.strictEqual(r0.stepLabel, 'Ⅰ');
  assert.strictEqual(r0.next, '萌芽泡 Ⅱ');
  assert.strictEqual(r0.toNext, config.ranks[1].min);
  var r1 = logic.rankInfo(config.ranks[1].min, config);
  assert.strictEqual(r1.name, '萌芽泡 Ⅱ');
  assert.strictEqual(r1.step, 1);
  assert.strictEqual(r1.next, '萌芽泡 Ⅲ');
  var r3 = logic.rankInfo(config.ranks[3].min, config);
  assert.strictEqual(r3.name, '水灵泡');
  assert.strictEqual(r3.tier, 1);
  assert.strictEqual(r3.next, '水灵泡 Ⅱ');
  var top = logic.rankInfo(config.ranks[config.ranks.length - 1].min, config);
  assert.strictEqual(top.baseName, '永恒泡');
  assert.strictEqual(top.step, 2);
  assert.strictEqual(top.infinite, false);
  assert.strictEqual(top.progress, 1);
  var inf = logic.rankInfo(config.ranks[config.ranks.length - 1].min + config.rankInfinite.stepScore, config);
  assert.strictEqual(inf.infinite, true);
  assert.strictEqual(inf.name, '永恒泡 Ⅱ');
  assert.strictEqual(inf.infLevel, 2);
  var inf3 = logic.rankInfo(config.ranks[config.ranks.length - 1].min + config.rankInfinite.stepScore * 2, config);
  assert.strictEqual(inf3.name, '永恒泡 Ⅲ');
  var mid = logic.rankInfo(150, config);
  assert.ok(mid.progress > 0 && mid.progress < 1, '进度在 0~1 之间');
});

test('addScore：加积分并返回是否升段位', function () {
  var rec = logic.createRecord();
  var up = logic.addScore(rec, config.ranks[1].min, config);
  assert.ok(up.up, '达到第二小阶门槛即升段');
  assert.strictEqual(up.rank.name, '萌芽泡 Ⅱ');
  var no = logic.addScore(rec, 5, config);
  assert.ok(!no.up, '小积分不升段');
  assert.strictEqual(rec.score, config.ranks[1].min + 5);
});

test('shouldOfferDouble：积分翻倍入口随机出现且不频繁', function () {
  var rec = logic.createRecord();
  var alwaysYes = function () { return 0; };
  var alwaysNo = function () { return 0.99; };
  assert.strictEqual(logic.shouldOfferDouble(rec, 1, config, alwaysYes), false, '新手前 3 关不弹广告');
  assert.strictEqual(logic.shouldOfferDouble(rec, 3, config, alwaysNo), false, '随机未命中不出现');
  assert.strictEqual(logic.shouldOfferDouble(rec, 3, config, alwaysYes), true, '随机命中才出现');
  rec.lastDoubleOffer = 3;
  assert.strictEqual(logic.shouldOfferDouble(rec, 5, config, alwaysYes), false, '间隔不足 4 关不重复出现');
  assert.strictEqual(logic.shouldOfferDouble(rec, 7, config, alwaysYes), true, '间隔够了可再次出现');
});

test('comboScore/goldScore/stageClearScore：积分规则', function () {
  assert.strictEqual(logic.comboScore(1, config), 0, '落单不计分');
  assert.strictEqual(logic.comboScore(3, config), 1, '2-3 连 +1');
  assert.strictEqual(logic.comboScore(4, config), 2, '4-6 连 +2');
  assert.strictEqual(logic.comboScore(8, config), 3, '7-9 连 +3');
  assert.strictEqual(logic.comboScore(12, config), 5, '10 连以上 +5');
  assert.strictEqual(logic.goldScore(config), 5);
  assert.strictEqual(logic.stageClearScore(config), 15);
});

test('grantStickers：贴纸上限自动折积分', function () {
  var rec = logic.createRecord();
  var g1 = logic.grantStickers(rec, 5, config);
  assert.strictEqual(g1.added, 5);
  assert.strictEqual(rec.stickers, 5);
  rec.stickers = config.stickerCap - 2;
  var g2 = logic.grantStickers(rec, 5, config);
  assert.strictEqual(g2.added, 2, '只补到上限');
  assert.strictEqual(g2.overflowScore, 6, '超出的 3 张按 2 分/张折算');
  assert.strictEqual(rec.stickers, config.stickerCap);
  assert.strictEqual(rec.score, 6);
});

test('describeStage：循环关说明跟当前目标一致', function () {
  var stage = logic.stageDef(config, 54); // 54 % 25 = 4 → bigChain
  assert.strictEqual(stage.rule, 'bigChain');
  assert.ok(stage.brief.indexOf(String(stage.params.times)) >= 0);
  assert.ok(stage.brief.indexOf(String(stage.params.minSize)) >= 0);
});

test('bigBubble：只有够大的目标色计数', function () {
  var ss = logic.createStage(config, 12, FIELD, seededRng(2), 1000, false);
  assert.strictEqual(ss.stage.rule, 'bigBubble');
  assert.ok(ss.rule.localPop, '只戳大泡只用局部连锁');
  var minR = ss.stage.params.minR;
  assert.strictEqual(ss.rule.beforePop({ colorId: 'red', r: minR - 1 }, 1100), 'ignore', '小红泡点了不算');
  assert.strictEqual(ss.rule.beforePop({ colorId: 'red', r: minR }, 1100), null, '大红泡可以戳');
  ss.rule.onPop({ colorId: 'red', count: 2, bubbles: [{ r: minR - 1 }, { r: minR }] }, 1100);
  assert.strictEqual(ss.rule.hud().progress, '1/' + ss.stage.params.count);
});

test('mustChain：放宽后落单不失败、不计次，连爆计数', function () {
  var ss = logic.createStage(config, 13, FIELD, seededRng(2), 1000, false);
  assert.strictEqual(ss.stage.name, '连爆冲锋');
  assert.ok(!ss.rule.localPop, '放宽后同色全屏连爆，不再限制相邻');
  ss.rule.onPop({ colorId: 'blue', count: ss.stage.params.minChain }, 1100);
  assert.ok(!ss.rule.checkFail(), '不因落单失败');
  var counted = ss.rule.hud().progress;
  ss.rule.onPop({ colorId: 'red', count: 1 }, 1200);
  assert.ok(!ss.rule.checkFail(), '落单也不失败（挫败感来源已移除）');
  assert.strictEqual(ss.rule.hud().progress, counted, '落单不计次');
  for (var i = 0; i < ss.stage.params.times; i++) {
    ss.rule.onPop({ colorId: 'red', count: ss.stage.params.minChain }, 1300 + i * 100);
  }
  assert.ok(ss.rule.checkWin(), '连爆次数够了通关');
});

test('switchTarget：当前颜色凑满后才换下一种', function () {
  var ss = logic.createStage(config, 14, FIELD, seededRng(2), 1000, false);
  assert.ok(ss.rule.localPop, '换色收集只用局部连锁');
  var need = ss.stage.params.colors[0].count;
  ss.rule.onPop({ colorId: 'blue', count: need }, 1100);
  assert.ok(ss.rule.hud().target.indexOf('珊瑚红') >= 0, '还没轮到蓝色');
  ss.rule.onPop({ colorId: 'red', count: need }, 1200);
  assert.ok(ss.rule.hud().target.indexOf('天空蓝') >= 0, '红色够了换蓝色');
  assert.strictEqual(ss.rule.mainColor, 'blue', '换色后主色跟着变');
});

test('每日贴纸：同一天只能领一次，隔天可再领，附签到积分', function () {
  var rec = logic.createRecord();
  var day1 = new Date(2026, 11, 25, 10, 0, 0).getTime();
  var day2 = new Date(2026, 11, 26, 9, 0, 0).getTime();
  var day4 = new Date(2026, 11, 28, 9, 0, 0).getTime();
  assert.ok(logic.canClaimDaily(rec, day1), '新存档当天可领');
  assert.strictEqual(logic.claimDaily(rec, config, day1), 3);
  assert.strictEqual(rec.stickers, 3);
  assert.strictEqual(rec.score, logic.dailyScoreBonus(rec, config), '签到同时加积分');
  assert.strictEqual(rec.dailyStreak, 1);
  assert.strictEqual(logic.claimDaily(rec, config, day1), 0, '同一天不能再领');
  assert.strictEqual(rec.stickers, 3);
  assert.ok(logic.canClaimDaily(rec, day2), '第二天可再领');
  var scoreBefore = rec.score;
  assert.strictEqual(logic.claimDaily(rec, config, day2), 3);
  assert.strictEqual(rec.dailyStreak, 2, '连续领取天数累加');
  assert.strictEqual(logic.dailyScoreBonus(rec, config), 5, '连续 2 天签到积分升档');
  assert.ok(rec.score > scoreBefore);
  assert.strictEqual(logic.claimDaily(rec, config, day4), 3);
  assert.strictEqual(rec.dailyStreak, 1, '中间断了就重新算');
});

test('homeStatus：展示未完成形状和下一关', function () {
  var now = new Date(2026, 11, 26, 12, 0, 0).getTime();
  var fresh = logic.homeStatus(logic.createRecord(), config, now);
  assert.ok(fresh.canClaim);
  assert.strictEqual(fresh.playLabel, '开始闯关');
  assert.ok(fresh.wallLine.indexOf('还没有作品') >= 0);
  var rec = logic.normalizeRecord({
    cleared: 3,
    stickers: 2,
    wall: [{ x: 40, y: 80, r: 8, colorId: 'red', col: 1, row: 1 }],
    walls: [[{ x: 40, y: 80, r: 8, colorId: 'blue', col: 2, row: 2 }]],
    dailyDate: logic.dayKey(now),
    dailyStreak: 2
  });
  var home = logic.homeStatus(rec, config, now);
  assert.ok(!home.canClaim);
  assert.ok(home.wallLine.indexOf('还没拼完') >= 0);
  assert.ok(home.stickerLine.indexOf('2 张泡泡贴纸') >= 0);
  assert.strictEqual(home.level, 4);
  assert.strictEqual(home.playLabel, '继续第 4 关');
  assert.ok(home.dailyLine.indexOf('连续 2 天') >= 0);
});

test('normalizeRecord：保留贴纸和贴纸墙', function () {
  var rec = logic.normalizeRecord({ cleared: 5, stickers: 3, wall: [{ x: 40, y: 80, r: 16, colorId: 'blue' }] });
  assert.strictEqual(rec.stickers, 3);
  assert.strictEqual(rec.wall.length, 1);
  assert.strictEqual(rec.wall[0].colorId, 'blue');
  var album = logic.normalizeRecord({
    walls: [[{ x: 40, y: 80, r: 16, colorId: 'red', col: 2, row: 3 }]],
    paintColor: 'green'
  });
  assert.strictEqual(album.walls.length, 1);
  assert.strictEqual(album.walls[0].placed[0].col, 2, '旧版数组收藏册兼容');
  assert.strictEqual(album.walls[0].name, '', '旧作品无名称');
  assert.strictEqual(album.paintColor, 'green');
  var named = logic.normalizeRecord({
    freeName: '  小星星月亮  ',
    walls: [{ name: '小星星月亮', hidden: true, placed: [{ x: 40, y: 80, r: 16, colorId: 'blue', col: 1, row: 2 }] }]
  });
  assert.strictEqual(named.freeName, '小星星月', '自由拼名称最多 4 字符，超长截断');
  assert.strictEqual(named.walls[0].name, '小星星月', '收藏作品名称最多 4 字符');
  assert.strictEqual(named.walls[0].hidden, true, '隐藏状态持久化');
  assert.strictEqual(named.walls[0].placed[0].col, 1);
});

test('specialFromPop：统计金泡泡和礼物泡泡', function () {
  var got = logic.specialFromPop([{ special: 'gold' }, { special: 'gift' }, {}]);
  assert.strictEqual(got.gold, true);
  assert.strictEqual(got.gifts, 1);
});

test('shouldRelax：每5关一次，第12关不插', function () {
  assert.ok(!logic.shouldRelax(config, 0));
  assert.ok(logic.shouldRelax(config, 5), '通关5关解压');
  assert.ok(logic.shouldRelax(config, 10), '通关10关解压');
  assert.ok(!logic.shouldRelax(config, 12), '第12关不解压');
});

test('endlessUnlocked：通关12关解锁', function () {
  assert.ok(!logic.endlessUnlocked(config, 11));
  assert.ok(logic.endlessUnlocked(config, 12));
});

test('reviveStage：失败后补时并清掉失败状态', function () {
  var ss = logic.createStage(config, 0, FIELD, seededRng(1), 1000, false);
  ss.status = 'failed';
  var now = 1000 + ss.rule.timeLimit + 50;
  assert.ok(logic.reviveStage(ss, now, 20000), '失败关可以复活');
  assert.strictEqual(ss.status, 'playing');
  assert.ok(ss.revived);
  assert.ok(logic.timeLeft(ss, now) >= 19, '复活后补回继续时间');
  var precise = logic.createStage(config, 9, FIELD, seededRng(1), 1000, false);
  var taps = precise.stage.params.taps;
  for (var i = 0; i < taps; i++) precise.rule.onTap(1100);
  precise.status = 'failed';
  logic.reviveStage(precise, 1200, 20000);
  assert.ok(!precise.rule.checkFail(precise.game, 1200), '精准关复活后还能再戳');
  var keep = logic.createStage(config, 10, FIELD, seededRng(2), 1000, false);
  keep.rule.checkFail(keep.game, 1000 + keep.stage.params.window * 1000 + 100);
  keep.status = 'failed';
  logic.reviveStage(keep, 8100, 20000);
  assert.ok(!keep.rule.checkFail(keep.game, 8100), '连击关复活后窗口重置');
});

test('createStage 解压关：纯戳无目标', function () {
  var ss = logic.createStage(config, 0, FIELD, seededRng(1), 1000, true);
  assert.strictEqual(ss.stage.isRelax, true);
  assert.strictEqual(ss.rule.isRelax, true);
  assert.ok(ss.rule.timeLimit > 0);
  assert.ok(!ss.rule.checkWin(ss.game, 2000));
  assert.ok(!ss.rule.checkFail(ss.game, 2000));
});

test('道具：每日三选一、广告限 1 次、隔天清空', function () {
  var r = logic.normalizeRecord({});
  var d1 = new Date(2026, 11, 30, 9, 0).getTime();
  var d2 = d1 + 86400000;
  assert.strictEqual(logic.itemStatus(r, config, d1).canClaim, true);
  assert.strictEqual(logic.claimDailyItem(r, 'time', config, d1), true);
  assert.strictEqual(logic.claimDailyItem(r, 'ease', config, d1), false, '每日免费只能领 1 次');
  assert.strictEqual(r.items.time, 1);
  assert.strictEqual(logic.claimAdItem(r, 'hint', config, d1), true);
  assert.strictEqual(logic.claimAdItem(r, 'ease', config, d1), false, '广告每日只能解锁 1 次');
  assert.strictEqual(logic.itemStatus(r, config, d1).total, 2);
  assert.strictEqual(logic.syncItemDay(r, d2), true);
  assert.strictEqual(logic.itemStatus(r, config, d2).total, 0, '隔天背包清空');
  assert.strictEqual(logic.itemStatus(r, config, d2).canClaim, true);
  assert.strictEqual(logic.itemStatus(r, config, d2).canAd, true);
  assert.strictEqual(logic.normalizeRecord(r).items.time, 0, '存档规范化保留道具字段');
});

test('首页补给红点：只跟随今日贴纸与今日道具，不看广告道具', function () {
  var r = logic.normalizeRecord({});
  var d1 = new Date(2026, 11, 30, 9, 0).getTime();
  assert.strictEqual(logic.homeStatus(r, config, d1).supplyDot, true, '初始有任务时亮红点');
  assert.strictEqual(logic.claimDaily(r, config, d1), 3);
  assert.strictEqual(logic.homeStatus(r, config, d1).supplyDot, true, '只差今日道具时仍亮红点');
  assert.strictEqual(logic.claimDailyItem(r, 'time', config, d1), true);
  assert.strictEqual(logic.itemStatus(r, config, d1).canAd, true, '广告道具仍可看');
  assert.strictEqual(logic.homeStatus(r, config, d1).supplyDot, false, '贴纸与道具领完后不受广告道具影响，红点消失');
});

test('道具：首次卡关送应急道具，之后只引导领取', function () {
  var r = logic.normalizeRecord({});
  var d1 = new Date(2026, 11, 30, 9, 0).getTime();
  var gift = logic.grantEmergencyItem(r, config, d1);
  assert.ok(gift, '首次直接送应急道具');
  assert.strictEqual(r.emergencyGiven, true);
  assert.strictEqual(logic.grantEmergencyItem(r, config, d1 + 86400000), null, '第二天不再直接送');
  assert.strictEqual(logic.itemStatus(r, config, d1 + 86400000).emergencyGiven, true);
});

test('道具降难度：加时 / 减负 / 点睛只改当局参数', function () {
  var base = logic.stageDef(config, 0);
  var time = logic.applyItemToStage(base, 'time', config);
  assert.strictEqual(time.params.time, base.params.time + (config.items.timeBonus || 15));
  var ease = logic.applyItemToStage(base, 'ease', config);
  assert.ok(ease.params.count < base.params.count, '减负降低目标数');
  var hint = logic.applyItemToStage(base, 'hint', config);
  assert.strictEqual(hint.params.minPop, 1, '点睛把连爆门槛降到最低');
  assert.ok(base.params.minPop > 1, '原关卡定义不被改写');
  var boosted = logic.createStage(config, 0, FIELD, seededRng(1), 1000, false, 'time');
  assert.strictEqual(boosted.stage.boost, 'time');
  assert.ok(boosted.rule.timeLimit > logic.createStage(config, 0, FIELD, seededRng(1), 1000, false).rule.timeLimit);
});

test('看广告领贴纸：每日限 1 次、隔天重置、存档保留', function () {
  var r = logic.normalizeRecord({});
  var d1 = new Date(2026, 11, 30, 9, 0).getTime();
  var d2 = d1 + 86400000;
  assert.strictEqual(logic.canClaimStickerAd(r, d1), true);
  assert.strictEqual(logic.markStickerAdClaimed(r, d1), true);
  assert.strictEqual(logic.canClaimStickerAd(r, d1 + 3600000), false, '同日不能重复看广告领贴纸');
  assert.strictEqual(logic.markStickerAdClaimed(r, d1 + 3600000), false);
  assert.strictEqual(logic.canClaimStickerAd(r, d2), true, '隔天恢复');
  assert.strictEqual(logic.normalizeRecord(r).stickerAdDate, logic.dayKey(d1), '存档规范化保留日期');
});

test('分享得降难度道具：不发贴纸、每日限次、隔天背包清空且次数重置', function () {
  var r = logic.normalizeRecord({});
  var d1 = new Date(2026, 11, 30, 9, 0).getTime();
  var d2 = d1 + 86400000;
  var st = logic.shareRewardStatus(r, config, d1);
  assert.strictEqual(st.canClaim, true);
  assert.strictEqual(st.reward, config.share.itemReward);
  assert.strictEqual(st.left, config.share.dailyLimit);
  var first = logic.claimShareReward(r, config, d1, 'time');
  assert.strictEqual(first.item, 'time', '首次分享得指定降难度道具');
  assert.strictEqual(r.items.time, 1, '道具进背包');
  assert.strictEqual(r.stickers, 0, '分享不发贴纸（不解锁壁纸）');
  assert.strictEqual(first.left, config.share.dailyLimit - 1);
  for (var i = 1; i < config.share.dailyLimit; i++) {
    assert.ok(logic.claimShareReward(r, config, d1), '当日第 ' + (i + 1) + ' 次分享仍可领');
  }
  assert.strictEqual(logic.shareRewardStatus(r, config, d1).canClaim, false, '达上限后不再发放');
  assert.strictEqual(logic.claimShareReward(r, config, d1), null);
  assert.strictEqual(logic.shareRewardStatus(r, config, d2).canClaim, true, '隔天重置');
  var nextDay = logic.claimShareReward(r, config, d2, 'ease');
  assert.strictEqual(nextDay.item, 'ease', '隔天可再领道具');
  assert.strictEqual(r.items.time, 0, '隔天背包清空');
  assert.strictEqual(r.items.ease, 1, '隔天新道具入包');
  assert.strictEqual(logic.normalizeRecord(r).shareRewardCount, 1, '存档规范化保留分享次数');
});

console.log('\n' + pass + ' 项逻辑测试通过');
