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

// 集成测试验证排行榜全链路：临时打开排行榜开关（线上默认关闭全部排行榜入口）
config.leaderboard.enabled = true;
config.leaderboard.national.enabled = true;
config.leaderboard.endless.enabled = true;
config.leaderboard.album.enabled = true;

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
assert.ok(game.getButtons().some(function (b) { return b.action === 'home-supply'; }), '首页今日贴纸整卡可点进补给');
assert.ok(game.getButtons().some(function (b) { return b.action === 'home-play'; }), '首页可开始闯关');
assert.ok(game.getButtons().some(function (b) { return b.action === 'home-wall'; }), '首页可去拼形状');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'stages' || b.action === 'home'; }), '首页不叠游戏内 HUD 按钮');
assert.ok(game.getSharePayload().title.indexOf('你能过几关') >= 0, '未通关时分享文案带钩子');
assert.strictEqual(canvas.width, 390 * 3, '画布按 dpr 放大');
tapButton('home-supply');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'supply', '今日贴纸卡打开今日补给弹窗');
tapButton('supply-sticker');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getRecord().stickers, 3, '在补给弹窗领取今日贴纸');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'supply-sticker'; }), '领过后当天不能再领');
assert.ok(game.getButtons().some(function (b) { return b.action === 'supply-share'; }), '今日补给第四行有分享得道具入口');
var itemsBeforeShare = game.getItems().total;
tapButton('supply-share');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getRecord().stickers, 3, '分享不发贴纸，不解锁壁纸');
assert.strictEqual(game.getItems().total, itemsBeforeShare + 1, '领贴纸后分享得 1 个降难度道具');
assert.strictEqual(game.getShareRewardStatus().left, 2, '分享次数按日扣减');
assert.ok(game.getSkinTip().text.indexOf('失败重启可降难度') >= 0, '奖励提示说明失败重启可降难度');
tapButton('supply-close');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'home', '关闭补给回首页');
tapButton('home-play');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'play', '从首页进入闯关');
assert.strictEqual(game.getMode(), 'play', '模式为闯关');
assert.ok(game.getStageState(), '有关卡状态');
assert.strictEqual(game.getStageState().stage.rule, 'clearColor', '第1关是色彩入门');
assert.strictEqual(game.getInfo().level, 1, '等级=第1关');
assert.ok(game.getButtons().some(function (b) { return b.action === 'supply'; }), '领过后闯关页仍有今日补给入口');
assert.strictEqual(game.getDailyChip().dot, true, '今日任务未全部完成时显示红点');
tapButton('supply');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'supply', '闯关页打开今日补给');
var supplyHome = game.getButtons().filter(function (b) { return b.action === 'supply-home'; })[0];
assert.ok(supplyHome && supplyHome.rect.w >= 160, '返回泡泡圈首页是显眼宽按钮');
tapButton('supply-home');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'home', '闯关页补给可直接回首页');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'supply-sticker'; }), '回到首页后当天仍不能再领');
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
assert.ok(modal.share && modal.share.action === 'share-reward', '通关弹窗有分享得道具引导');
assert.ok(modal.share.label.indexOf('降难度道具') >= 0, '分享按钮写明得降难度道具');
var shareItemsBefore = game.getItems().total;
var shareStickersBefore = game.getRecord().stickers;
tapModal('share-reward');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getRecord().stickers, shareStickersBefore, '通关分享不发贴纸');
assert.strictEqual(game.getItems().total, shareItemsBefore + 1, '通关分享得 1 个降难度道具');
assert.strictEqual(game.getShareRewardStatus().left, 1, '当日分享额度剩 1 次');
assert.strictEqual(game.getRecord().cleared, cleared0 + 1, '通关数+1');
assert.ok(game.getSharePayload('clear').title.indexOf('第 ' + game.getRecord().cleared + ' 关') >= 0, '通关分享文案带当前关数');
assert.ok(game.getSharePayload('clear').title.indexOf('你能撑到第几关') >= 0, '通关分享文案有挑战钩子');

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
assert.ok(fmodal.primary && fmodal.primary.action === 'itemuse', '分享得道具后失败弹窗出现「用道具降难度」');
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
assert.deepStrictEqual(game.getButtons().map(function (b) { return b.action; }), ['revive', 'retry', 'itemuse'], '只有弹窗按钮可点（含道具降难度）');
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
assert.ok(!game.getButtons().some(function (b) { return b.action === 'stages'; }),
  '泡泡墙不再显示关卡按钮');
var shapeCards = game.getButtons().filter(function (b) { return b.action === 'wall-shape'; });
assert.strictEqual(shapeCards.length, 12, '图鉴展示 11 种形状 + 自由拼');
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
assert.ok(Math.abs(bottomRects[0].w - bottomRects[3].w) < 1, '清空与返回同宽小胶囊');
assert.ok(bottomRects[1].w > bottomRects[0].w, '收藏主操作比功能小胶囊宽');
assert.ok(bottomRects[2].w > bottomRects[1].w * 1.8, '收藏册入口明显更宽，作为页面入口');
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

// 自由拼：贴纸按格消耗；收藏后仍保持自由图鉴选中，可继续贴下一幅
game.getRecord().stickers = 3;
game.getRecord().wall = [];
game.startWall();
game.step(clock, 16);
var freeCard = game.getButtons().filter(function (b) {
  return b.action === 'wall-shape' && b.index === parkLogic.SHAPES.length - 1;
})[0];
assert.ok(freeCard && freeCard.unlocked !== false, '自由拼直接开放');
tap(freeCard.rect.x + freeCard.rect.w / 2, freeCard.rect.y + freeCard.rect.h / 2);
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getPark().selectedShape, parkLogic.SHAPES.length - 1, '已选中自由拼');
var fg = game.getPark().grid;
for (var fi = 0; fi < 3; fi++) {
  var fx = fg.x + fi * fg.cell + fg.cell / 2, fy = fg.y + fg.cell / 2;
  game.pointerDown(fx, fy);
  game.pointerUp(fx, fy);
}
assert.strictEqual(game.getPark().placed.length, 3, '3 张贴纸贴出 3 个位置');
assert.strictEqual(game.getRecord().stickers, 0, '自由拼正常消耗贴纸');
clock += 20; game.step(clock, 16);
assert.ok(game.getButtons().some(function (b) { return b.action === 'wall-ad'; }), '自由拼贴纸用完也可看广告领取');
var fx4 = fg.x + 3 * fg.cell + fg.cell / 2, fy4 = fg.y + fg.cell / 2;
game.pointerDown(fx4, fy4);
game.pointerUp(fx4, fy4);
assert.strictEqual(game.getPark().placed.length, 3, '贴纸用完不能再贴');
tapButton('wall-archive');
clock += 20; game.step(clock, 16);
tapModal('wall-archive-confirm');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getModal().title, '拼好啦！', '拼好图鉴弹分享得道具引导');
var shareBeforeItems = game.getItems().total;
var shareBeforeStickers = game.getRecord().stickers;
tapModal('share-reward');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getRecord().stickers, shareBeforeStickers, '拼好图鉴分享不发贴纸');
assert.strictEqual(game.getItems().total, shareBeforeItems + 1, '拼好图鉴分享得 1 个降难度道具');
game.getRecord().shareRewardCount = 0;
tapModal('wall-archive-done');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getPark().selectedShape, parkLogic.SHAPES.length - 1, '收藏后仍保持自由图鉴选中');
assert.strictEqual(game.getPark().stickers, 0, '收藏不返还贴纸，贴纸已用在作品里');
assert.strictEqual(game.getRecord().stickers, 0, '存档同步贴纸归零');
assert.strictEqual(game.getPark().viewAlbum, -2, '收藏后进入收藏册预览');
tapButton('wall-album-back');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getPark().selectedShape, parkLogic.SHAPES.length - 1, '回到画板后仍是自由拼，补领贴纸后可继续贴下一幅');
game.pointerDown(fx4, fy4);
game.pointerUp(fx4, fy4);
assert.strictEqual(game.getPark().placed.length, 0, '收藏后没有新贴纸不能再贴');
tapButton('wall-done');
clock += 20; game.step(clock, 16);

game.getRecord().stickers = 0;
game.startWall();
game.step(clock, 16);
assert.ok(game.getButtons().some(function (b) { return b.action === 'wall-ad'; }), '贴纸为0时出现看广告领贴纸');
tapButton('wall-ad');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getPark().stickers, 3, '看完广告领到3张贴纸');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'wall-ad'; }), '领到贴纸后收起广告按钮');
game.getPark().stickers = 0;
clock += 20; game.step(clock, 16);
assert.ok(!game.getButtons().some(function (b) { return b.action === 'wall-ad'; }), '同日贴纸再次用完不再出现广告按钮');
tapButton('wall-done');
clock += 20; game.step(clock, 16);
clock += 86400000; // 隔天重置贴纸广告次数

// 版面自检回归：贴纸耗尽即便漏掉显式同步，每帧自检也会重排，图鉴条带不压广告按钮
game.getRecord().stickers = 4;
game.startWall();
game.step(clock, 16);
var beforeReflow = game.getPark();
assert.ok(beforeReflow && beforeReflow.sample, '拼图视图有图鉴条带');
game.getPark().stickers = 0; // 模拟漏同步：直接置 0 不调 syncWallLayout
clock += 20; game.step(clock, 16);
clock += 20; game.step(clock, 16);
var afterReflow = game.getPark();
var adBtn = game.getButtons().filter(function (b) { return b.action === 'wall-ad'; })[0];
assert.ok(adBtn, '贴纸耗尽出现广告按钮');
assert.ok(afterReflow.sample.y + afterReflow.sample.h <= adBtn.rect.y - 4,
  '自检重排后图鉴条带在广告按钮上方，不压盖');
assert.ok(afterReflow.board.y + afterReflow.board.h <= afterReflow.sample.y + 1, '画板在图鉴条带上方');
tapButton('wall-done');
clock += 20; game.step(clock, 16);

// 自由拼自定义名称：左下角预览命名入口 → 存档 → 收藏册同步
game.getRecord().stickers = 2;
game.startWall();
game.step(clock, 16);
var freeCard2 = game.getButtons().filter(function (b) {
  return b.action === 'wall-shape' && b.index === parkLogic.SHAPES.length - 1;
})[0];
tap(freeCard2.rect.x + freeCard2.rect.w / 2, freeCard2.rect.y + freeCard2.rect.h / 2);
clock += 20; game.step(clock, 16);
assert.ok(game.getButtons().some(function (b) { return b.action === 'wall-name'; }), '自由拼左下角预览提供命名入口');
window.prompt = function () { return '小星星月亮船'; };
tapButton('wall-name');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getPark().freeName, '小星星月', '自由拼名称最多 4 字符，超长自动截断');
assert.strictEqual(game.getRecord().freeName, '小星星月', '名称写入存档');
var ng = game.getPark().grid;
game.pointerDown(ng.x + ng.cell / 2, ng.y + ng.cell / 2);
game.pointerUp(ng.x + ng.cell / 2, ng.y + ng.cell / 2);
assert.strictEqual(game.getPark().placed.length, 1, '命名后仍可正常贴泡泡');
tapButton('wall-archive');
clock += 20; game.step(clock, 16);
tapModal('wall-archive-confirm');
clock += 20; game.step(clock, 16);
tapModal('wall-archive-done');
clock += 20; game.step(clock, 16);
assert.strictEqual(parkLogic.wallEntryName(game.getPark().walls[game.getPark().walls.length - 1]), '小星星月', '收藏作品保留自定义名称');
delete window.prompt;
tapButton('wall-album-exit');
clock += 20; game.step(clock, 16);
assert.strictEqual(game.getPark().viewAlbum, -1, '收藏册点返回回到泡泡图鉴画板，不是首页');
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
// 无尽界面：入口胶囊全部收起，「无尽榜」并入统计三栏末尾
var endlessBtns = game.getButtons();
assert.ok(!endlessBtns.some(function (b) { return b.action === 'stages' || b.action === 'go-play'; }), '无尽界面不显示关卡/闯关入口');
var floatRank = endlessBtns.filter(function (b) { return b.action === 'endless-rank'; })[0];
assert.ok(floatRank, '无尽界面有无尽榜按钮');
assert.ok(floatRank.rect.x > 230 && floatRank.rect.x + floatRank.rect.w <= 378, '无尽榜按钮在统计三栏末尾且不越界');
var endlessHomeBtn = endlessBtns.filter(function (b) { return b.action === 'endless-home'; })[0];
assert.ok(endlessHomeBtn, '无尽界面有返回按钮');
tapButton('endless-rank');
game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'board', '无尽界面可打开无尽排行榜');
assert.ok(!game.getButtons().some(function (b) { return b.action === 'board-tab-friend' || b.action === 'board-tab-national'; }), '无尽排行榜是专属单榜，不含好友/全国页签');
tapButton('board-close');
game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'endless', '关闭无尽排行榜回到无尽界面');
// 入口收起后，离开无尽走「‹ 返回」：直接回首页并同步最高连爆分
tapButton('endless-home');
game.step(clock, 16);
assert.strictEqual(game.getScreen(), 'home', '无尽返回按钮直接回首页');
assert.ok((game.getRecord().endlessBest || 0) > 0, '离开无尽已同步最高连爆分');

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

// 月度赛季：上月通关满一章（75 关）→ 次月重置回第 1 关，积分/段位/贴纸保留
var seasonClock = new Date(2023, 10, 1, 12, 0, 0).getTime(); // 2023-11
Date.now = function () { return seasonClock; };
var rec = game.getRecord();
rec.seasonMonth = '2023-11';
rec.cleared = 75;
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
// 未通关一章：跨月不重置、不打扰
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

// 收藏二次确认 + 收藏册管理（隐藏 / 隐藏列表 / 恢复 / 永久删除）
game.getRecord().walls = [
  { name: '作品A', hidden: false, placed: [{ x: 40, y: 80, r: 16, colorId: 'blue', col: 1, row: 2 }] },
  { name: '作品B', hidden: false, placed: [{ x: 60, y: 80, r: 16, colorId: 'red', col: 2, row: 2 }] }
];
game.getRecord().stickers = 1;
game.startWall();
seasonClock += 20; game.step(seasonClock, 16);
var gArch = game.getPark().grid;
game.pointerDown(gArch.x + gArch.cell / 2, gArch.y + gArch.cell / 2);
game.pointerUp(gArch.x + gArch.cell / 2, gArch.y + gArch.cell / 2);
var wallCount = game.getPark().walls.length;
tapButton('wall-archive');
seasonClock += 20; game.step(seasonClock, 16);
assert.ok(game.getModal() && game.getModal().title.indexOf('确定收藏') >= 0, '收藏前提示收藏后不能再改');
tapModal('wall-archive-cancel');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getPark().walls.length, wallCount, '取消收藏不新增作品');
assert.strictEqual(game.getPark().placed.length, 1, '取消后画板仍可继续修改');
tapButton('wall-archive');
seasonClock += 20; game.step(seasonClock, 16);
tapModal('wall-archive-confirm');
seasonClock += 20; game.step(seasonClock, 16);
tapModal('wall-archive-done');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getPark().walls.length, wallCount + 1, '确认后收藏成功');
assert.ok(game.getButtons().some(function (b) { return b.action === 'wall-manage'; }), '收藏册新增管理按钮');
assert.strictEqual(game.getButtons().filter(function (b) { return b.action === 'wall-album-open'; }).length, wallCount + 1, '正常收藏册展示全部作品');
tapButton('wall-album-open');
seasonClock += 20; game.step(seasonClock, 16);
assert.ok(game.getPark().viewAlbum >= 0, '正常视图点图鉴可打开查看');
tapButton('wall-piece-back');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getPark().viewAlbum, -2, '查看单幅作品点返回回到收藏册');

tapButton('wall-manage');
seasonClock += 20; game.step(seasonClock, 16);
var hideBtn = game.getButtons().filter(function (b) { return b.action === 'wall-hide'; })[0];
assert.ok(hideBtn, '管理模式每幅作品点整卡即可隐藏');
assert.strictEqual(game.getButtons().filter(function (b) { return b.action === 'wall-album-open'; }).length, 0,
  '管理模式下点击图鉴不再打开查看，而是直接隐藏');
// 点卡片中间而非右上角胶囊，验证整卡点击直接隐藏
tap(hideBtn.rect.x + hideBtn.rect.w / 2, hideBtn.rect.y + hideBtn.rect.h / 2);
seasonClock += 20; game.step(seasonClock, 16);
assert.ok(parkLogic.wallEntryHidden(game.getPark().walls[hideBtn.index]), '作品已隐藏');
assert.strictEqual(game.getPark().viewAlbum, -2, '隐藏后仍留在收藏册');
assert.strictEqual(game.getButtons().filter(function (b) { return b.action === 'wall-album-open'; }).length, 0, '管理模式不出现打开图鉴入口');
assert.ok(game.getButtons().some(function (b) { return b.action === 'wall-hidden-list'; }), '管理模式可进入隐藏列表');

tapButton('wall-hidden-list');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getButtons().filter(function (b) { return b.action === 'wall-delete'; }).length, 1, '隐藏列表显示隐藏作品');
assert.ok(game.getButtons().some(function (b) { return b.action === 'wall-restore'; }), '隐藏列表可恢复作品');
tapButton('wall-delete');
seasonClock += 20; game.step(seasonClock, 16);
assert.ok(game.getModal() && game.getModal().title.indexOf('永久删除') >= 0, '删除前明确提示永久不可恢复');
tapModal('wall-delete-cancel');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getPark().walls.length, wallCount + 1, '取消删除作品保留');
tapButton('wall-delete');
seasonClock += 20; game.step(seasonClock, 16);
tapModal('wall-delete-confirm');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getPark().walls.length, wallCount, '确认后永久删除');
assert.ok(game.getSkinTip() && game.getSkinTip().text.indexOf('已永久删除') >= 0, '给出永久删除结果提示');

tapButton('wall-hidden-back');
seasonClock += 20; game.step(seasonClock, 16);
var hideBtn2 = game.getButtons().filter(function (b) { return b.action === 'wall-hide'; })[0];
tap(hideBtn2.rect.x + hideBtn2.rect.w / 2, hideBtn2.rect.y + hideBtn2.rect.h / 2);
seasonClock += 20; game.step(seasonClock, 16);
tapButton('wall-hidden-list');
seasonClock += 20; game.step(seasonClock, 16);
tapButton('wall-restore');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getButtons().filter(function (b) { return b.action === 'wall-delete'; }).length, 0, '恢复后隐藏列表为空');
assert.strictEqual(game.getPark().walls.length, wallCount, '恢复不新增或删除作品');
tapButton('wall-album-exit');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getPark().viewAlbum, -2, '隐藏列表点返回回到收藏册');
assert.ok(game.getButtons().some(function (b) { return b.action === 'wall-manage-done'; }), '回到收藏册管理模式');
tapButton('wall-album-exit');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getPark().viewAlbum, -1, '收藏册点返回回到泡泡图鉴画板');

// 图鉴排行榜：拼图视图有按钮，点击打开专属单榜，关闭回泡泡图鉴
assert.ok(game.getButtons().some(function (b) { return b.action === 'album-rank'; }), '泡泡图鉴有图鉴榜按钮');
tapButton('album-rank');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'board', '图鉴榜按钮打开排行榜');
assert.ok(game.getButtons().some(function (b) { return b.action === 'board-close'; }), '图鉴榜可关闭');
tapButton('board-close');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'wall', '图鉴榜关闭回到泡泡图鉴');
assert.strictEqual(game.getPark().viewAlbum, -1, '回到图鉴拼图画板');

game.startHome();
seasonClock += 20; game.step(seasonClock, 16);

// 等级说明弹窗：问号入口打开，关闭回首页
assert.ok(game.getButtons().some(function (b) { return b.action === 'rank-help'; }), '首页等级卡有问号说明入口');
tapButton('rank-help');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'rankhelp', '问号打开等级说明弹窗');

// 点非当前档卡片给小提示，点当前档不提示，弹窗保持打开
var helpCards = game.getRankHelpCards();
assert.ok(helpCards && helpCards.length === 12, '等级说明返回 12 张档位卡片');
var helpTier = game.getRankInfo().tier;
var otherCard = helpCards.filter(function (c) { return c.index !== helpTier; })[0];
tap(otherCard.x + otherCard.w / 2, otherCard.y + otherCard.h / 2);
seasonClock += 20; game.step(seasonClock, 16);
var helpTip = game.getRankHelpTip();
assert.ok(helpTip && helpTip.text && helpTip.sub && helpTip.card === otherCard.index, '点非当前档出现专属提示语与进度 tips');
assert.strictEqual(game.getScreen(), 'rankhelp', '点卡片不关闭弹窗');
var curCard = helpCards.filter(function (c) { return c.index === helpTier; })[0];
tap(curCard.x + curCard.w / 2, curCard.y + curCard.h / 2);
seasonClock += 20; game.step(seasonClock, 16);
assert.ok(!game.getRankHelpTip() || game.getRankHelpTip().card !== helpTier, '点当前档不提示');

tapButton('rankhelp-close');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'home', '等级说明关闭回首页');

// 今日补给：每日三选一 + 广告 1 次 + 卡关 5 次首次送应急道具 + 次日引导 + 道具降难度
game.startHome();
seasonClock += 20; game.step(seasonClock, 16);
tapButton('home-supply');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'supply', '补给页从首页打开');
tapButton('supply-pick-daily');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getSupplyPick(), 'daily', '每日道具进入三选一');
var chooseTime = game.getButtons().filter(function (b) { return b.action === 'supply-choose' && b.id === 'time'; })[0];
tap(chooseTime.rect.x + chooseTime.rect.w / 2, chooseTime.rect.y + chooseTime.rect.h / 2);
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getItems().bag.time, 1, '三选一领到加时泡泡');
assert.strictEqual(game.getItems().canClaim, false, '每日免费道具只能领一次');
tapButton('supply-ad');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getSupplyPick(), 'ad', '看完广告进入道具三选一');
var chooseEase = game.getButtons().filter(function (b) { return b.action === 'supply-choose' && b.id === 'ease'; })[0];
tap(chooseEase.rect.x + chooseEase.rect.w / 2, chooseEase.rect.y + chooseEase.rect.h / 2);
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getItems().bag.ease, 1, '广告解锁减负泡泡');
assert.strictEqual(game.getItems().canAd, false, '广告道具每日限一次');
assert.strictEqual(game.getDailyChip().dot, true, '还有贴纸未领时红点保留');
assert.strictEqual(game.getDailyChip().label, '泡泡圈&今日任务', '未完成时胶囊保持今日任务文案');
tapButton('supply-sticker');
seasonClock += 20; game.step(seasonClock, 16);
tapButton('supply-close');
seasonClock += 20; game.step(seasonClock, 16);
game.startStage(0);
seasonClock += 20; game.step(seasonClock, 16);
// 贴纸与道具都领完：广告道具不算任务，红点消失、点击胶囊直达首页
assert.strictEqual(game.getItems().canAd, false, '广告道具已用完，不影响红点');
assert.strictEqual(game.getDailyChip().dot, false, '今日贴纸与今日道具都领取后红点消失');
assert.notStrictEqual(game.getDailyChip().label, '泡泡圈&今日任务', '全部完成后胶囊切换为轮换文案');
tapButton('supply');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'home', '今日任务全部完成后点击胶囊直接进入首页');
tapButton('home-play');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'play', '再次进入闯关验证胶囊点击');
tapButton('supply');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'home', '闯关页胶囊完成后也直达首页');

game.getRecord().cleared = 0;
game.startStage(0);
seasonClock += 20; game.step(seasonClock, 16);
var origTime = game.getStageState().stage.params.time;
for (var fl = 1; fl <= 5; fl++) {
  var ss = game.getStageState();
  ss.startedAt = seasonClock - ss.rule.timeLimit - 2000;
  seasonClock += 20; game.step(seasonClock, 16);
  assert.ok(game.getModal(), '第 ' + fl + ' 次失败弹出失败弹窗');
  if (fl < 5) { tapButton('retry'); seasonClock += 20; game.step(seasonClock, 16); }
}
assert.strictEqual(game.getFailStreak(), 5, '连续失败 5 次');
assert.strictEqual(game.getRecord().emergencyGiven, true, '首次卡关送出应急道具');
assert.ok(game.getModal().lines.join(' ').indexOf('明天') >= 0, '首次送道具提示明天自己来领');
tapButton('itemuse');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'itemuse', '失败弹窗可打开道具使用页');
var useTime = game.getButtons().filter(function (b) { return b.action === 'item-use' && b.id === 'time'; })[0];
tap(useTime.rect.x + useTime.rect.w / 2, useTime.rect.y + useTime.rect.h / 2);
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'play', '用道具后重开本关');
assert.strictEqual(game.getStageBoost(), 'time', '本关生效加时道具');
assert.ok(game.getStageState().stage.params.time > origTime, '道具实际加长了本关时限');
assert.ok(game.getItems().bag.time <= 1, '使用后扣减道具库存');

seasonClock += 86400000; game.step(seasonClock, 16);
assert.strictEqual(game.getItems().total, 0, '隔天背包清空');
assert.strictEqual(game.getItems().canClaim, true, '隔天免费领取重置');
// 只领取今日贴纸、未领今日道具：红点仍在，点击胶囊弹今日补给
game.startHome();
seasonClock += 20; game.step(seasonClock, 16);
tapButton('home-supply');
seasonClock += 20; game.step(seasonClock, 16);
tapButton('supply-sticker');
seasonClock += 20; game.step(seasonClock, 16);
tapButton('supply-close');
seasonClock += 20; game.step(seasonClock, 16);
game.startStage(0);
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getItems().canClaim, true, '今日道具仍未领取');
assert.strictEqual(game.getDailyChip().dot, true, '今日道具未领时红点保留');
assert.strictEqual(game.getDailyChip().label, '泡泡圈&今日任务', '只差今日道具时胶囊保持今日任务文案');
tapButton('supply');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'supply', '只差今日道具时点击胶囊弹出补给');
tapButton('supply-pick-daily');
seasonClock += 20; game.step(seasonClock, 16);
var chooseTime2 = game.getButtons().filter(function (b) { return b.action === 'supply-choose' && b.id === 'time'; })[0];
tap(chooseTime2.rect.x + chooseTime2.rect.w / 2, chooseTime2.rect.y + chooseTime2.rect.h / 2);
seasonClock += 20; game.step(seasonClock, 16);
tapButton('supply-close');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getDailyChip().dot, false, '领完今日道具后红点消失');
assert.strictEqual(game.getItems().canAd, true, '广告道具仍未看');
assert.strictEqual(logic.homeStatus(game.getRecord(), config, seasonClock).supplyDot, false,
  '首页补给卡红点同样不受广告道具影响');
game.getRecord().items = { time: 0, ease: 0, hint: 0 }; // 用掉道具，保证后续卡关引导场景背包为空
game.startStage(0);
seasonClock += 20; game.step(seasonClock, 16);
for (var fl2 = 1; fl2 <= 5; fl2++) {
  var ss2 = game.getStageState();
  ss2.startedAt = seasonClock - ss2.rule.timeLimit - 2000;
  seasonClock += 20; game.step(seasonClock, 16);
  if (fl2 < 5) { tapButton('retry'); seasonClock += 20; game.step(seasonClock, 16); }
}
assert.ok(game.getModal().lines.join(' ').indexOf('今日补给') >= 0, '第二天再卡 5 次只引导去领道具');
tapButton('supply-guide');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getScreen(), 'supply', '引导直达今日补给');
tapButton('supply-close');
seasonClock += 20; game.step(seasonClock, 16);
assert.ok(game.getModal(), '关闭补给恢复失败弹窗');

// 大连爆重震动：≥13 连 + 距上次 ≥20 秒 + 本局≤2 次 + 间隔≥3 局，四条件同时满足
game.getRecord().feltBigCombo = true; // 跳过一次性新手彩蛋，直接验证后续冷却规则
game.startEndless();
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getBigComboFx().count, 0, '新局重震动计数归零');
function forceBigPop(need) {
  var g = game.getGame();
  var pool = g.bubbles;
  for (var bi = 0; bi < pool.length; bi++) {
    var on = bi < (need || 13);
    pool[bi].state = logic.states.floating;
    pool[bi].colorId = on ? 'red' : 'blue';
    pool[bi].x = on ? (100 + bi) : -999;
    pool[bi].y = on ? 400 : -999;
    pool[bi].baseX = pool[bi].x; pool[bi].baseY = pool[bi].y;
  }
  tap(100, 400);
  seasonClock += 20; game.step(seasonClock, 16);
}
function nextComboRun(gapMs) {
  game.startEndless();
  if (gapMs) { seasonClock += gapMs; game.step(seasonClock, 16); }
}
forceBigPop(12);
assert.strictEqual(game.getBigComboFx().count, 0, '12 连不触发重震动');
forceBigPop(13);
assert.strictEqual(game.getBigComboFx().count, 1, '≥13 连触发一次重震动');
forceBigPop(13);
assert.strictEqual(game.getBigComboFx().count, 1, '20 秒冷却内不重复重震动');
seasonClock += 21000; game.step(seasonClock, 16);
forceBigPop(13);
assert.strictEqual(game.getBigComboFx().count, 2, '过 20 秒后再触发一次');
seasonClock += 21000; game.step(seasonClock, 16);
forceBigPop(13);
assert.strictEqual(game.getBigComboFx().count, 2, '本局封顶 2 次重震动');
for (var gr = 1; gr <= 3; gr++) {
  nextComboRun(21000);
  forceBigPop(13);
  assert.strictEqual(game.getBigComboFx().count, 0, '间隔第 ' + gr + ' 局不触发重震动');
}
nextComboRun(21000);
forceBigPop(13);
assert.strictEqual(game.getBigComboFx().count, 1, '间隔满 3 局后允许再次触发');
assert.strictEqual(game.getRecord().feltBigCombo, true, '重震动冷却不改写新手存档标记');

// 首页泡泡形象：点击即晃动，长时间停留无操作也自动晃动
game.startHome();
seasonClock += 20; game.step(seasonClock, 16);
var wiggleBtn = game.getButtons().filter(function (b) { return b.action === 'mascot-wiggle'; })[0];
assert.ok(wiggleBtn && wiggleBtn.rect.w > 40, '首页泡泡形象有可点区域');
tapButton('mascot-wiggle');
assert.strictEqual(game.getHomeWiggleAt(), seasonClock, '点击形象立即触发一次晃动');
seasonClock += 5000; game.step(seasonClock, 16);
assert.strictEqual(game.getHomeWiggleAt(), seasonClock - 5000, '闲置未满时不晃动');
seasonClock += 13000; game.step(seasonClock, 16);
assert.strictEqual(game.getHomeWiggleAt(), seasonClock, '首页长时间停留后形象自动晃动');
seasonClock += 10000; tap(5, 5); // 用户有交互，重置闲置计时
var idleBase = game.getHomeWiggleAt();
seasonClock += 5000; game.step(seasonClock, 16);
assert.strictEqual(game.getHomeWiggleAt(), idleBase, '用户近期有交互时不自动打扰');

// 连败逆袭分享：同关连续失败达到阈值后通关，弹「终于过了」并给分享得道具引导
config.share.dailyLimit = 3;
config.share.comebackFails = 3;
game.getRecord().shareRewardCount = 0;
game.getRecord().shareRewardDate = '';
game.getRecord().cleared = 0; // 换到第 1 关，目标色明确；先切一关强制清零历史连败计数
game.startStage(2);
game.startStage(game.getRecord().cleared);
seasonClock += 20; game.step(seasonClock, 16);
for (var cf = 0; cf < 3; cf++) {
  assert.strictEqual(game.getFailStreak(), cf, '第 ' + cf + ' 次失败前连败计数');
  seasonClock += game.getStageState().rule.timeLimit + 300;
  game.step(seasonClock, 16);
  assert.ok(game.getModal() && game.getModal().title === '差一点！', '连败第 ' + (cf + 1) + ' 次进入失败弹窗');
  tapModal('retry');
  seasonClock += 20; game.step(seasonClock, 16);
}
assert.strictEqual(game.getFailStreak(), 3, '连续失败 3 次');
game.getStageState().rule.timeLimit += 60000; // 模拟点击耗时较长，避免脚本通关前再次超时
var comebackTarget = game.getStageState().rule.mainColor || 'red';
var comebackNeed = game.getStageState().stage.params.minPop || 1;
var comebackTries = 0;
while (!game.getModal() && comebackTries < 600) {
  var cbPool = game.getGame().bubbles.filter(function (b) { return b.state === 'floating'; });
  var cbHits = cbPool.filter(function (b) { return b.colorId === comebackTarget; });
  if (cbHits.length >= comebackNeed) {
    var cbHit = cbHits[0];
    cbHit.x = 120; cbHit.y = 400; cbHit.baseX = 120; tap(120, 400);
  } else if (cbPool.length) {
    var cbOther = cbPool[0];
    cbOther.x = 140; cbOther.y = 400; cbOther.baseX = 140; tap(140, 400);
  }
  seasonClock += config.bubble.popAnimDuration + 20; game.step(seasonClock, 16);
  comebackTries++;
}
var cbModal = game.getModal();
assert.ok(cbModal && cbModal.title === '终于过了！', '连败后通关弹「终于过了」逆袭引导');
assert.ok(cbModal.share && cbModal.share.source === 'comeback' && cbModal.share.fails === 3, '逆袭弹窗带连败次数的分享入口');
assert.ok(cbModal.share.label.indexOf('降难度道具') >= 0, '逆袭分享按钮写明得道具');
var cbTitle = game.getSharePayload('comeback', { fails: 3 }).title;
assert.ok(cbTitle.indexOf('连栽 3 次') >= 0 && cbTitle.indexOf('敢来试试吗') >= 0, '逆袭分享文案醒目有挑战钩子');
var cbItems = game.getItems().total, cbStickers = game.getRecord().stickers;
tapModal('share-reward');
seasonClock += 20; game.step(seasonClock, 16);
assert.strictEqual(game.getRecord().stickers, cbStickers, '逆袭分享不发贴纸');
assert.strictEqual(game.getItems().total, cbItems + 1, '逆袭分享得 1 个降难度道具');

Date.now = realNow;
console.log('入口集成测试通过（闯关 → 通关弹窗 → 下一关 → 失败重试 → 关卡页 → 解压关 → 无尽模式 → 存档 → 月度赛季 → 泡泡排行榜开关 → 收藏确认与管理隐藏 → 连败逆袭分享）');
