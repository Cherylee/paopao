/**
 * 入口集成测试：假 DOM + 假时钟驱动 game.js，走闯关全流程。
 * node test/game.integration.js
 */
var assert = require('assert');
var path = require('path');
var config = require('../src/config.js');
var logic = require('../src/logic.js');
var parkLogic = require('../src/park.js');

var clock = 1700000000000;
var realNow = Date.now;
Date.now = function () { return clock; };

var handlers = {};
var gradient = { addColorStop: function () {} };
var ctx = new Proxy({
  fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: '', lineCap: '',
  globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
  createLinearGradient: function () { return gradient; },
  createRadialGradient: function () { return gradient; },
  measureText: function (t) { return { width: String(t).length * 12 }; }
}, {
  get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
  set: function (obj, prop, value) { obj[prop] = value; return true; }
});

var canvas = {
  width: 0, height: 0, style: {},
  getContext: function () { return ctx; },
  addEventListener: function (type, fn) { handlers[type] = fn; },
  getBoundingClientRect: function () { return { left: 0, top: 0 }; }
};

var store = {};
global.window = {
  innerWidth: 390, innerHeight: 844, devicePixelRatio: 3,
  localStorage: {
    getItem: function (k) { return store[k] || null; },
    setItem: function (k, v) { store[k] = v; }
  },
  addEventListener: function () {},
  console: { log: function () {} }
};
global.document = { getElementById: function () { return canvas; } };
global.requestAnimationFrame = function () {};

var game = require(path.join(__dirname, '..', 'game.js'));
game.step(clock, 16);

function tap(x, y) { handlers.mousedown({ clientX: x, clientY: y }); }
function tapButton(action) {
  var btn = game.getButtons().filter(function (b) { return b.action === action; })[0];
  assert.ok(btn, '找不到按钮: ' + action);
  tap(btn.rect.x + btn.rect.w / 2, btn.rect.y + btn.rect.h / 2);
}
function tapModal(action) {
  var btn = game.getButtons().filter(function (b) { return b.action === action; })[0];
  assert.ok(btn, '找不到弹窗按钮: ' + action);
  tap(btn.rect.x + btn.rect.w / 2, btn.rect.y + btn.rect.h / 2);
}
function waitModal(maxMs) {
  var waited = 0;
  while (!game.getModal() && waited < (maxMs || 2500)) {
    clock += 50;
    game.step(clock, 16);
    waited += 50;
  }
}
function findBubble(colorId) {
  var g = game.getGame();
  for (var i = 0; i < g.bubbles.length; i++) {
    var b = g.bubbles[i];
    if (b.state === 'floating' && (!colorId || b.colorId === colorId)) return b;
  }
  return null;
}
// 启动：先到首页，领今日贴纸后再闯关
assert.strictEqual(game.getScreen(), 'home', '启动在首页');
assert.ok(game.getButtons().some(function (b) { return b.action === 'home-claim'; }), '首页可领今日贴纸');
assert.ok(game.getButtons().some(function (b) { return b.action === 'home-play'; }), '首页可开始闯关');
assert.ok(game.getButtons().some(function (b) { return b.action === 'home-wall'; }), '首页可去拼形状');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'stages' || b.action === 'home'; }), '首页不叠游戏内 HUD 按钮');
assert.ok(game.getSharePayload().title.indexOf('你能过几关') >= 0, '未通关时分享文案带钩子');
assert.strictEqual(canvas.width, 390 * 3, '画布按 dpr 放大');
tapButton('home-claim');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getRecord().stickers, 3, '领取今日贴纸');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'home-claim'; }), '领过后当天不能再领');
tapButton('home-play');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'play', '从首页进入闯关');
assert.strictEqual(game.getMode(), 'play', '模式为闯关');
assert.ok(game.getStageState(), '有关卡状态');
assert.strictEqual(game.getStageState().stage.rule, 'clearColor', '第1关是色彩入门');
assert.strictEqual(game.getInfo().level, 1, '等级=第1关');
assert.ok(game.getButtons().some(function (b) { return b.action === 'home'; }), '领过后闯关页仍有今日入口');
tapButton('home');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'home', '今日入口回到首页');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'home-claim'; }), '回到首页后当天仍不能再领');
tapButton('home-play');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'play', '从首页再次进入闯关');

// 戳一个泡泡：产生粒子涟漪音效
// 积分翻倍入口真实规则是随机且不频繁，集成测试里临时调成必定出现来验证入口接好
config.doubleOffer = { chance: 1, minGap: 0, minLevel: 0 };
// 本轮验证「通关弹窗」本身：临时冻结连爆分，只保留通关 +15 分，避免第一关就触发升段弹窗覆盖通关弹窗
var savedComboTiers = config.scoreRule.comboTiers;
config.scoreRule.comboTiers = [0, 0, 0, 0];
var cleared0 = game.getRecord().cleared; // 在戳之前取基准
var first = findBubble();
assert.ok(first, '有可戳泡泡');
first.x = 100; first.y = 400; first.baseX = 100;
tap(100, 400);
assert.ok(game.getParticles().length > 0, '生成粒子');
assert.ok(game.getRipples().length > 0, '生成涟漪');
assert.ok(game.getAudioStats().pop >= 1, '戳破响一声');

// 推进爆破动画
clock += config.bubble.popAnimDuration + 20;
game.step(clock, 16);

// 戳目标色直到通关（红色够一次连爆门槛就戳红，不够就戳别的促补泡，贴近真实玩家打法）
var needPop = game.getStageState().stage.params.minPop || 1;
var tries = 0;
while (!game.getModal() && tries < 200) {
  var reds = game.getGame().bubbles.filter(function (b) { return b.state === 'floating' && b.colorId === 'red'; });
  if (reds.length >= needPop) {
    var red = reds[0];
    red.x = 120; red.y = 400; red.baseX = 120; tap(120, 400);
  } else {
    var others = game.getGame().bubbles.filter(function (b) { return b.state === 'floating' && b.colorId !== 'red'; });
    if (others.length) {
      var other = others[0];
      other.x = 140; other.y = 400; other.baseX = 140; tap(140, 400);
    }
  }
  clock += config.bubble.popAnimDuration + 20; game.step(clock, 16);
  tries++;
}
waitModal(2500);
var modal = game.getModal();
assert.ok(modal, '应出现通关弹窗');
assert.strictEqual(modal.title, '第 1 关通关！', '通关弹窗标题带关卡数');
assert.ok(modal.lines[0].indexOf('积分 +') >= 0, '通关弹窗第一行是积分');
assert.ok(modal.lines[1] && modal.lines[1].length > 0, '通关弹窗带下一局钩子');
assert.ok(modal.extra && modal.extra.action === 'double-score', '通关弹窗有积分翻倍入口');
assert.strictEqual(game.getRecord().cleared, cleared0 + 1, '通关数+1');
assert.strictEqual(game.getSharePayload().title, '我通关了第' + game.getRecord().cleared + '关，你能过几关？', '通关后分享文案带当前关数');

// 点"下一关"进第2关
tapModal('next');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'play', '进入下一关');
assert.strictEqual(game.getStageState().stage.rule, 'dualColor', '第2关是双色挑战');

assert.ok(!game.getButtons().some(function (b) { return b.action === 'rank'; }), '界面不再显示排行榜');

// 关卡一览页进出
tapButton('stages');
assert.strictEqual(game.getScreen(), 'stages', '切到关卡一览');
game.step(clock, 16);
assert.ok(game.getButtons().some(function (b) { return b.action === 'back'; }), '关卡页有返回');
tapButton('back');
assert.strictEqual(game.getScreen(), 'play', '返回闯关');
game.step(clock, 16);

// 存档：写入通关数
assert.ok(store[config.storage.record], '存档已写入');
var saved = JSON.parse(store[config.storage.record]);
assert.strictEqual(saved.cleared, game.getRecord().cleared, '通关数已存档');

// 重置：回到当前关（不丢通关数）
var clearedBefore = game.getRecord().cleared;
game.resetGame();
assert.strictEqual(game.getRecord().cleared, clearedBefore, '重置不丢通关数');
assert.strictEqual(game.getScreen(), 'play', '重置后回到闯关');

// 失败流程：让时间走完（限时到）
game.startStage(game.getRecord().cleared);
clock += 200; game.step(clock, 16);
// 快进到限时结束
var stage = game.getStageState();
var skip = stage.rule.timeLimit + 200;
clock += skip;
game.step(clock, 16);
var fmodal = game.getModal();
assert.ok(fmodal && fmodal.title === '差一点！', '限时到判失败弹窗');
assert.ok(config.ads.enabled && config.ads.rewardedReviveId, '已填入激励视频广告位');
assert.ok(fmodal.extra && fmodal.extra.action === 'revive', '失败弹窗出现看广告复活');
assert.ok(fmodal.secondary && fmodal.secondary.action === 'retry', '失败弹窗提供重试本关');
assert.ok(!fmodal.primary, '失败弹窗不出现额外主按钮');
tapModal('revive');
clock += 20; game.step(clock, 16);
assert.ok(!game.getModal(), '看完广告后关闭失败弹窗');
assert.strictEqual(game.getStageState().status, 'playing', '复活后继续本关');
assert.ok(game.getStageState().revived, '本关本轮已复活');
assert.ok(logic.timeLeft(game.getStageState(), clock) >= 19, '复活后补回继续时间');

// 复活后再失败，本轮不能再复活
clock += game.getStageState().rule.timeLimit + 200;
game.step(clock, 16);
fmodal = game.getModal();
assert.ok(fmodal && fmodal.title === '差一点！', '复活后再次失败');
assert.ok(!fmodal.extra, '每关每次尝试只能复活一次');

// 失败后从关卡进度返回：不能静默重开本关，必须重新给出选择
tapModal('retry');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getStageState().status, 'playing', '重试本关重新开始');
assert.strictEqual(game.getStageState().stage.level, game.getRecord().cleared + 1, '重试的是当前关卡');

// 失败弹窗期间屏蔽页面按钮，彻底杜绝从 HUD 关卡入口绕过弹窗
clock += game.getStageState().rule.timeLimit + 200;
game.step(clock, 16);
fmodal = game.getModal();
assert.ok(fmodal && fmodal.title === '差一点！', '再次失败弹窗');
var stageBtn = game.getButtons().filter(function (b) { return b.action === 'stages'; })[0];
assert.ok(!stageBtn, '失败弹窗期间 HUD 关卡入口不可点击');
assert.deepStrictEqual(game.getButtons().map(function (b) { return b.action; }), ['retry', 'revive'], '只有弹窗按钮可点');
tapModal('retry');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getStageState().status, 'playing', '重试后恢复可玩');

// 泡泡乐园：通关到第5关后触发吹泡泡
game.getRecord().cleared = 4; // 假设已通关4关
game.startStage(4);
clock += 200; game.step(clock, 16);
var stage5 = game.getStageState();
var need5 = stage5.stage.params.minSize;
for (var b5 = 0; b5 < stage5.stage.params.times; b5++) {
  stage5.rule.onPop({ colorId: 'red', count: need5 }, clock);
}
clock += 20; game.step(clock, 16);
waitModal(2500);
var m5 = game.getModal();
assert.ok(m5 && m5.primary && m5.primary.action === 'park', '第5关后进入乐园');
tapModal('park');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getMode(), 'park', '进入泡泡乐园');
assert.strictEqual(game.getPark().kind, 'blow', '第5关后是吹泡泡');
game.pointerDown(180, 520);
game.pointerMove(190, 500);
clock += 400; game.step(clock, 16);
game.pointerUp(190, 500);
assert.ok(game.getPark().released >= 1, '松手后吹出泡泡');
clock += config.park.blowDuration + 200;
game.step(clock, 16);
assert.ok(game.getModal() && game.getModal().primary.action === 'wall', '乐园结束可去贴纸墙');
tapModal('wall');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getMode(), 'wall', '进入贴纸墙');
game.getRecord().stickers = 2;
game.startWall();
game.step(clock, 16);
assert.strictEqual(game.getButtons().filter(function (b) { return b.action === 'wall-done'; }).length, 1, '贴纸墙只在底部保留一个返回游戏入口');
var wallGrid = game.getPark().grid;
game.pointerDown(wallGrid.x + wallGrid.cell / 2, wallGrid.y + wallGrid.cell / 2);
assert.strictEqual(game.getPark().placed.length, 1, '贴纸贴上墙');
assert.strictEqual(game.getRecord().stickers, 1, '贴纸数量减少');
tapButton('wall-done');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getMode(), 'play', '贴纸墙后回闯关');
game.startWall();
game.step(clock, 16);
var wallBacks = game.getButtons().filter(function (b) { return b.action === 'wall-done'; });
tap(wallBacks[wallBacks.length - 1].rect.x + 20, wallBacks[wallBacks.length - 1].rect.y + 16);
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getMode(), 'play', '底部返回游戏可回闯关');

// 形状图鉴：泡泡墙样例全部直接开放，随时可以选用任意形状
var heartShape = parkLogic.SHAPES.filter(function (s) { return s.name === '爱心'; })[0];
game.getRecord().stickers = parkLogic.SHAPES[0].need;
game.startWall();
game.step(clock, 16);
var shapeCards = game.getButtons().filter(function (b) { return b.action === 'wall-shape'; });
assert.strictEqual(shapeCards.length, 11, '图鉴展示 11 种形状');
var colorBtns = game.getButtons().filter(function (b) { return b.action === 'wall-color'; });
assert.strictEqual(colorBtns.length, config.colors.length, '六个颜色圈都在');
var pal = game.getPark().palette;
assert.ok(pal && pal.w > 0, '画板旁有调色板区域');
assert.ok(colorBtns.every(function (b) {
  return b.rect.x >= pal.x - 1 && b.rect.x + b.rect.w <= pal.x + pal.w + 1
    && b.rect.y >= pal.y - 1 && b.rect.y + b.rect.h <= pal.y + pal.h + 1;
}), '颜色圈竖排在画板旁边，不再堆在屏幕底部');
var wp = game.getPark();
assert.ok(pal.x >= wp.board.x + wp.board.w, '调色板紧贴画板右侧');
assert.ok(wp.sample.y >= wp.board.y + wp.board.h, '形状图鉴移到画板下方横向条带');
assert.ok(wp.board.w >= 300, '拼图画板横向铺满，不再被图鉴挤窄');
assert.ok(wp.grid.cell >= 28, '拼图格子明显变大');
var bottomRects = ['wall-clear', 'wall-archive', 'wall-album'].map(function (a) {
  return game.getButtons().filter(function (b) { return b.action === a; })[0].rect;
});
bottomRects.push(game.getButtons().filter(function (b) { return b.action === 'wall-done'; })
  .map(function (b) { return b.rect; }).sort(function (a, b) { return b.y - a.y; })[0]);
assert.ok(bottomRects.every(function (r) { return Math.abs(r.w - bottomRects[0].w) < 1; }), '底部四个操作按钮等宽');
var byX = bottomRects.slice().sort(function (a, b) { return a.x - b.x; });
for (var bi = 1; bi < byX.length; bi++) {
  assert.ok(byX[bi].x >= byX[bi - 1].x + byX[bi - 1].w, '底部按钮不重叠');
}
// 样例全开放：贴纸再少也能直接选用爱心
game.getRecord().stickers = 0;
game.startWall();
game.step(clock, 16);
var heartCard = game.getButtons().filter(function (b) { return b.action === 'wall-shape' && b.index === heartShape.index; })[0];
assert.ok(heartCard && heartCard.unlocked !== false, '爱心样例直接开放');
tap(heartCard.rect.x + heartCard.rect.w / 2, heartCard.rect.y + heartCard.rect.h / 2);
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getPark().selectedShape, heartShape.index, '零贴纸也能直接选用爱心');
var firstCard = game.getButtons().filter(function (b) { return b.action === 'wall-shape' && b.index === 0; })[0];
tap(firstCard.rect.x + firstCard.rect.w / 2, firstCard.rect.y + firstCard.rect.h / 2);
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getPark().selectedShape, 0, '随时可以换回' + parkLogic.SHAPES[0].name);

game.getRecord().stickers = 0;
game.startWall();
game.step(clock, 16);
assert.ok(game.getButtons().some(function (b) { return b.action === 'wall-ad'; }), '贴纸为0时出现看广告领贴纸');
tapButton('wall-ad');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getPark().stickers, 3, '看完广告领到3张贴纸');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'wall-ad'; }), '领到贴纸后收起广告按钮');
tapButton('wall-done');
clock += 20; game.step(clock, 16);

// 无尽模式：通关12关解锁
game.getRecord().cleared = 12;
game.startStage(12);
clock += 200; game.step(clock, 16);
assert.strictEqual(game.getStageState().stage.rule, 'bigBubble', '第13关是只戳大泡');
// 直接测试无尽模式入口
game.startEndless();
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getMode(), 'endless', '进入无尽模式');
assert.ok(game.getGame(), '无尽模式有泡泡场');
// 无尽模式戳泡泡累加 relaxPopped，且攒积分
var rp0 = game.getRecord().relaxPopped;
var score0 = game.getRecord().score || 0;
var eb = findBubble();
if (eb) { eb.x = 160; eb.y = 400; eb.baseX = 160; tap(160, 400); }
clock += 20; game.step(clock, 16);
assert.ok(game.getRecord().relaxPopped >= rp0, '解压戳破数累加');
assert.strictEqual(game.getRecord().score || 0, score0, '无尽模式不计入积分与段位');
// 无尽模式顶栏 A：无尽模式 → 关卡 › → 闯关 › 靠左成组
var goPlay = game.getButtons().filter(function (b) { return b.action === 'go-play'; })[0];
assert.ok(goPlay, '无尽模式有返回闯关的入口');
var levelBtn = game.getButtons().filter(function (b) { return b.action === 'stages'; })[0];
assert.ok(goPlay.rect.x > levelBtn.rect.x + levelBtn.rect.w, '闯关入口紧跟关卡按钮，不与关卡按钮重叠');
// 离开无尽先弹结算（只结算连爆分）：主按钮对齐点击意图，且必须能返回无尽
tapButton('stages');
game.step(clock, 16);
var esModal = game.getModal();
assert.ok(esModal && esModal.title === '无尽结算', '离开无尽先弹结算');
assert.ok((game.getRecord().endlessBest || 0) > 0, '离开无尽记录最高连爆分');
assert.ok(!esModal.extra, '无尽结算不再出现积分翻倍广告');
assert.ok(esModal.primary && esModal.primary.action === 'stages', '点关卡按钮后主按钮是关卡进度');
assert.ok(esModal.secondary && esModal.secondary.action === 'back-endless', '点关卡按钮后仍可返回无尽');
tapModal('back-endless');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'endless', '结算弹窗返回无尽后留在无尽');
assert.strictEqual(game.getMode(), 'endless', '返回无尽不改变模式');
tapButton('stages');
game.step(clock, 16);
tapModal('stages');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'stages', '结算后进入关卡进度');
// 关卡进度页点「闯关」：页面按钮直接一步回闯关，不重复弹结算
tapButton('go-play');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getMode(), 'play', '关卡进度页一步回闯关');
assert.strictEqual(game.getStageState().stage.level, game.getRecord().cleared + 1, '从当前关卡继续');
// 无尽界面：专属「无尽榜」入口 + 胶囊行「返回」按钮
game.startEndless();
clock += 20; game.step(clock, 16);
assert.ok(game.getButtons().some(function (b) { return b.action === 'endless-rank'; }), '无尽界面有无尽榜入口');
var endlessHomeBtn = game.getButtons().filter(function (b) { return b.action === 'endless-home'; })[0];
assert.ok(endlessHomeBtn, '无尽界面有返回按钮');
tapButton('endless-rank');
game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'board', '无尽界面可打开无尽排行榜');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'board-tab-friend' || b.action === 'board-tab-national'; }), '无尽排行榜是专属单榜，不含好友/全国页签');
tapButton('board-close');
game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'endless', '关闭无尽排行榜回到无尽界面');
tapButton('endless-home');
game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'home', '无尽界面返回按钮直接回首页');
game.startEndless();
clock += 20; game.step(clock, 16);
tapButton('go-play');
clock += 20; game.step(clock, 16);
assert.ok(game.getModal(), 'HUD 闯关入口先弹无尽结算');
assert.ok(game.getModal().secondary && game.getModal().secondary.action === 'back-endless', '闯关结算可返回无尽');
tapModal('next');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getMode(), 'play', '结算确认后回到闯关玩法');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'go-play'; }), '闯关模式下不显示该入口');

// 无尽入口收拢：关卡一览页不再放无尽按钮，解锁后只在首页「今日泡泡贴纸」卡里出现
game.startStage(game.getRecord().cleared);
clock += 20; game.step(clock, 16);
tapButton('stages');
game.step(clock, 16);
assert.ok(!game.getButtons().some(function (b) { return b.action === 'endless'; }), '关卡一览页不再重复放无尽入口');
tapButton('back');
game.step(clock, 16);
game.startHome();
clock += 20; game.step(clock, 16);
assert.ok(game.getButtons().some(function (b) { return b.action === 'home-endless'; }), '解锁后首页贴纸卡有唯一无尽入口');

// 月度赛季：上月通关 60 关 → 次月重置回第 1 关，积分/段位/贴纸保留
var seasonClock = new Date(2023, 10, 1, 12, 0, 0).getTime(); // 2023-11
Date.now = function () { return seasonClock; };
var rec = game.getRecord();
rec.seasonMonth = '2023-11';
rec.cleared = 60;
rec.clearedMonth = '2023-11';
rec.score = 900;
rec.stickers = 6;
seasonClock = new Date(2023, 11, 1, 12, 0, 0).getTime(); // 2023-12
game.step(seasonClock, 16);
assert.strictEqual(rec.cleared, 0, '跨月重置回第 1 关');
assert.ok(rec.score >= 900, '积分不清零');
assert.strictEqual(rec.stickers, 6, '贴纸保留');
var sm = game.getModal();
assert.ok(sm && sm.title === '新月开启！', '弹出新月提示');
tapModal('season-ok');
game.step(seasonClock, 16);
assert.ok(!game.getModal(), '确认后关闭提示');
// 未通关 60 关：跨月不重置、不打扰
rec.seasonMonth = '2023-12';
rec.cleared = 17;
rec.clearedMonth = '';
seasonClock = new Date(2024, 0, 1, 12, 0, 0).getTime(); // 2024-01
game.step(seasonClock, 16);
assert.strictEqual(rec.cleared, 17, '未通关 60 关不重置');
assert.ok(!game.getModal(), '未通关不弹新月提示');

// 泡泡排行榜：打开 → 切全国榜 → 关闭确定回首页
game.startHome();
game.step(seasonClock, 16);
tapButton('home-rank');
assert.strictEqual(game.getScreen(), 'board', '首页可打开泡泡排行榜');
game.step(seasonClock, 16);
assert.ok(game.getButtons().some(function (b) { return b.action === 'board-tab-national'; }), '排行榜有全国榜页签');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'board-tab-endless'; }), '首页排行榜不放无尽榜');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'home'; }), '排行榜屏蔽底层 HUD 入口');
tapButton('board-tab-national');
assert.strictEqual(game.getScreen(), 'board', '切换全国榜保持打开');
tapButton('board-close');
assert.strictEqual(game.getScreen(), 'home', '关闭排行榜回到首页');

Date.now = realNow;
console.log('入口集成测试通过（闯关 → 通关弹窗 → 下一关 → 失败重试 → 关卡页 → 解压关 → 无尽模式 → 存档 → 月度赛季 → 泡泡排行榜开关）');
