/**
 * 渲染层冒烟测试：假 ctx 跑一遍所有绘制函数，多分辨率不抛错。
 * node test/render.smoke.js
 */
var assert = require('assert');
var render = require('../src/render.js');
var config = require('../src/config.js');
var parkLogic = require('../src/park.js');

var pass = 0;
function ok(name) { pass++; console.log('  ok  ' + name); }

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

var theme = config.theme;
var sizes = [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024]];

var stageHud = { mode: 'stage', level: 1, stageName: '色彩入门', target: '珊瑚红 ×5', progress: '3/5', ratio: 0.6, timeLeft: 47 };
var relaxHud = { mode: 'relax', timeLeft: 25, ratio: 0.17 };
var endlessHud = { mode: 'endless', score: 12340, popped: 56, maxCombo: 8, skinName: '晨曦海蓝' };

sizes.forEach(function (sz) {
  var w = sz[0], h = sz[1];
  render.drawBackground(ctx, w, h, theme, 1000);
  ok('渐变背景 ' + w + 'x' + h);

  var b = { x: 100, y: 200, r: 30, state: 'floating', color: config.colors[0] };
  render.drawBubble(ctx, b, theme, 1000, 260);
  render.drawBubble(ctx, { x: 120, y: 220, r: 28, state: 'floating', color: config.colors[1], special: 'gold' }, theme, 1000, 260);
  render.drawBubble(ctx, { x: 150, y: 240, r: 26, state: 'floating', color: config.colors[2], special: 'gift' }, theme, 1000, 260);
  ok('漂浮泡泡 ' + w + 'x' + h);

  render.drawFlashes(ctx, [{ x: 100, y: 200, r: 30, color: config.colors[0], born: 1000, duration: 180 }], theme, 1050);
  render.drawRipples(ctx, [{ x: 100, y: 200, r: 30, color: config.colors[0], born: 1000, life: 500 }], theme, 1050);
  render.drawParticles(ctx, [{ x: 100, y: 200, vx: 0.1, vy: 0.1, size: 4, color: '#FFF', born: 1000, duration: 560 }], theme, 1050);
  render.drawCombos(ctx, [{ x: 100, y: 200, combo: 5, born: 1000, duration: 900 }], theme, 1050);
  ok('涟漪与液滴 ' + w + 'x' + h);

  render.drawHud(ctx, w, theme, stageHud, 20);
  render.drawHud(ctx, w, theme, {
    mode: 'stage', level: 7, stageName: '顺序色',
    target: '按顺序爆：红→黄→蓝', progress: '红→黄→蓝',
    brief: '按红→黄→蓝爆；点错清零，点起始色可重来', ratio: 0.2, timeLeft: 40
  }, 20);
  render.drawHud(ctx, w, theme, {
    mode: 'stage', level: 9, stageName: '三色盛宴',
    target: '红×10 黄×10 蓝×10', progress: '红0/10 黄0/10 蓝0/10',
    brief: '红、黄、蓝分别凑满10个', ratio: 0, timeLeft: 40
  }, 20);
  var layout = render.hudLayout(w, 20, null, 'stage');
  if (!(layout.bottom > layout.panelY && layout.headRight < w)) throw new Error('HUD 布局无效 ' + w);
  var menu = { left: w - 97, top: 48, right: w - 10, bottom: 80, width: 87, height: 32 };
  var hud = render.drawHud(ctx, w, theme, stageHud, 47, menu);
  if (!(hud.levelButton.y >= menu.bottom)) throw new Error('按钮未避开胶囊 ' + w);
  var dailyHud = render.drawHud(ctx, w, theme, {
    mode: 'stage', level: 17, stageName: '色彩入门', target: '珊瑚红 ×67', progress: '0/67', ratio: 0, timeLeft: 19,
    dailyLabel: '今日好礼 ›', dailyReady: false
  }, 47, menu);
  if (!dailyHud.dailyButton) throw new Error('闯关 HUD 缺少今日入口 ' + w);
  if (!(dailyHud.dailyButton.y + dailyHud.dailyButton.h <= dailyHud.levelButton.y)) {
    throw new Error('今日入口应在关卡按钮上方一行 ' + w);
  }
  if (!(dailyHud.dailyButton.x + dailyHud.dailyButton.w <= menu.left)) {
    throw new Error('今日入口未避开系统胶囊 ' + w);
  }
  var stageLayout = render.hudLayout(w, 47, menu, 'stage');
  if (dailyHud.levelButton.w < w - stageLayout.pad * 2 - 24) throw new Error('关卡按钮未占满融合卡宽度 ' + w);
  if (dailyHud.dailyButton.w < 90) throw new Error('今日入口过窄，文案放不下 ' + w);
  render.drawHud(ctx, w, theme, {
    mode: 'stage', level: 17, stageName: '色彩入门', target: '珊瑚红 ×67', progress: '0/67', ratio: 0, timeLeft: 19,
    dailyLabel: '领今日贴纸', dailyReady: true
  }, 47, menu);
  ok('闯关 HUD ' + w + 'x' + h);
  render.drawHud(ctx, w, theme, relaxHud, 20);
  ok('解压 HUD ' + w + 'x' + h);
  render.drawHud(ctx, w, theme, { mode: 'park', parkName: '吹泡泡', parkHint: '按住吹大，松手飞走', timeLeft: 18, ratio: 0.3 }, 20);
  var wallHud = render.drawHud(ctx, w, theme, { mode: 'wall', stickers: 2, skinName: '晨曦海蓝' }, 47, menu);
  if (wallHud.backButton) throw new Error('贴纸墙顶部不应重复显示返回按钮 ' + w);
  if (wallHud.skinButton && wallHud.skinButton.x + wallHud.skinButton.w > menu.left) {
    throw new Error('贴纸墙皮肤按钮超出右边界 ' + w);
  }
  if (wallHud.playButton) throw new Error('贴纸墙不应出现闯关入口 ' + w);
  assert.ok(!wallHud.levelButton, '贴纸墙不显示关卡按钮 ' + w);
  assert.ok(wallHud.skinButton && wallHud.skinButton.x <= w * 0.06 + 1, '贴纸墙皮肤入口贴左 ' + w);
  // 图鉴榜按钮：拼图视图并入顶部三栏信息条末尾（拼贴进度后），显眼单行胶囊；关闭时隐藏
  var wallStats = [
    { label: '剩余泡泡贴纸', value: '0' },
    { label: '当前形状', value: '火箭' },
    { label: '拼贴进度', value: '0/38' }
  ];
  var wallFabHud = render.drawHud(ctx, w, theme, {
    mode: 'wall', stickers: 2, skinName: '晨曦海蓝', albumRankOn: true, wallStats: wallStats
  }, 47, menu);
  assert.ok(wallFabHud.albumRankButton, '图鉴界面有图鉴榜按钮 ' + w);
  assert.ok(wallFabHud.albumRankButton.x > w * 0.6, '图鉴榜按钮在三栏信息条末尾 ' + w);
  assert.ok(wallFabHud.albumRankButton.x + wallFabHud.albumRankButton.w <= w - 12, '图鉴榜按钮不超出信息条 ' + w);
  assert.ok(wallFabHud.albumRankButton.w >= 60 && wallFabHud.albumRankButton.h <= 40,
    '图鉴榜按钮为单行显眼胶囊 ' + w);
  var wallNoFab = render.drawHud(ctx, w, theme, {
    mode: 'wall', stickers: 2, skinName: '晨曦海蓝', wallStats: wallStats
  }, 47, menu);
  assert.ok(!wallNoFab.albumRankButton, '图鉴榜关闭时按钮隐藏 ' + w);
  render.drawBlowPark(ctx, { bubbles: [{ x: 80, y: 200, r: 22, colorId: 'blue' }], holding: true, holdX: 100, holdY: 300, growR: 28 }, theme, 1000, function (id) { return config.colors[0]; });
  render.drawBurstPark(ctx, { cx: 160, cy: 320, minR: 28, maxR: 92, r: 70, holding: true, shake: 0.8, colorIndex: 0, popping: null }, theme, 1000, function () { return config.colors[4]; });
  render.drawPopPark(ctx, { bubbles: [{ x: 80, y: 240, r: 22, colorId: 'green' }] }, theme, 1000, function () { return config.colors[3]; });
  render.drawDragPark(ctx, { tx: 180, ty: 260, tr: 42, bx: 120, by: 420, br: 28, colorId: 'blue' }, theme, 1000, function () { return config.colors[2]; });
  var wl = parkLogic.wallLayout({ x: 0, y: 180, w: w, h: 400 }, 10, 12);
  var colorStub = function (id) { return id === 'red' ? config.colors[1] : config.colors[0]; };
  var wallBase = { field: { x: 0, y: 180, w: w, h: 400 }, board: wl.board, palette: wl.palette, sample: wl.sample, grid: wl.grid };
  render.drawWall(ctx, Object.assign({}, wallBase, { placed: [{ x: wl.grid.x + 20, y: wl.grid.y + 20, r: 8, colorId: 'red' }], viewAlbum: -1 }), theme, 1000, colorStub);
  var guide = render.drawWall(ctx, Object.assign({}, wallBase, { placed: [], stickers: parkLogic.SHAPES[0].need, selectedShape: 0, viewAlbum: -1 }), theme, 1000, colorStub);
  assert.strictEqual(guide.shapes.length, 12, '形状图鉴展示 11 种形状 + 自由拼');
  assert.strictEqual(guide.shapes.filter(function (card) { return card.unlocked; }).length, 12, '泡泡墙样例与自由拼全部直接开放');
  assert.ok(guide.shapes.every(function (card) { return card.rect.y + card.rect.h <= wl.sample.y + wl.sample.h + 1; }), '形状卡片不超出图鉴条带');
  var guideFab = render.drawWall(ctx, Object.assign({}, wallBase, { placed: [], stickers: parkLogic.SHAPES[0].need, selectedShape: 0, viewAlbum: -1, showAlbumFab: true }), theme, 1000, colorStub);
  assert.deepStrictEqual(guideFab.shapes.map(function (c) { return c.rect; }), guide.shapes.map(function (c) { return c.rect; }),
    '开启图鉴榜悬浮按钮时底部图鉴条带卡片布局不变（不挤压换行）');
  assert.ok(wl.board.w >= wl.sample.h, '拼图画板横向铺满，图鉴为下方横条 ' + w);
  var arcCount = 0;
  var liveCtx = new Proxy({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: '', lineCap: '',
    globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
    createLinearGradient: function () { return gradient; },
    createRadialGradient: function () { return gradient; },
    measureText: function (t) { return { width: String(t).length * 12 }; },
    arc: function () { arcCount++; }
  }, {
    get: function (o, p) { if (p in o) return o[p]; return function () {}; },
    set: function (o, p, v) { o[p] = v; return true; }
  });
  var freeIdx = parkLogic.SHAPES.length - 1;
  var freeBase = Object.assign({}, wallBase, { selectedShape: freeIdx, placed: [], viewAlbum: -1 });
  var freeGuide = render.drawWall(liveCtx, freeBase, theme, 1000, colorStub);
  assert.ok(freeGuide.nameButton, '自由拼左下角预览提供命名入口');
  var arcsEmpty = arcCount;
  render.drawWall(liveCtx, Object.assign({}, freeBase, {
    placed: [{ x: wl.grid.x + wl.grid.cell / 2, y: wl.grid.y + wl.grid.cell / 2, r: wl.grid.r, colorId: 'red', col: 0, row: 0 }]
  }), theme, 1000, colorStub);
  assert.ok(arcCount > arcsEmpty, '贴上泡泡后图鉴预览同步绘制已贴泡泡');
  var albumWalls = [];
  for (var ai = 0; ai < 10; ai++) albumWalls.push([{ col: 2, row: 2, colorId: 'red' }]);
  var albumDraw = render.drawAlbum(ctx, { field: { x: 0, y: 180, w: w, h: 280 }, grid: { cols: 10, rows: 12 }, albumPage: 1, walls: albumWalls }, theme, 1000, function () { return config.colors[1]; });
  if (!(albumDraw.pageCount >= 2)) throw new Error('收藏册分页无效 ' + w);
  if (albumDraw.thumbs.some(function (thumb) { return thumb.rect.h < 70; })) throw new Error('收藏册缩略图过小 ' + w);
  var albumPark = { field: { x: 0, y: 180, w: w, h: 280 }, grid: { cols: 10, rows: 12 }, albumPage: 0, walls: albumWalls };
  var manageDraw = render.drawAlbum(ctx, albumPark, theme, 1000, function () { return config.colors[1]; }, { manage: true });
  assert.ok(manageDraw.thumbs.every(function (thumb) { return !!thumb.hideRect; }), '管理模式每幅都有隐藏按钮 ' + w);
  var hiddenPark = Object.assign({}, albumPark, {
    walls: albumWalls.map(function (item) { return { name: '作品', hidden: true, placed: item }; })
  });
  var hiddenDraw = render.drawAlbum(ctx, hiddenPark, theme, 1000, function () { return config.colors[1]; }, { hidden: true });
  assert.ok(hiddenDraw.thumbs.every(function (thumb) { return !!thumb.restoreRect && !!thumb.deleteRect; }),
    '隐藏列表每幅都有恢复与删除按钮 ' + w);
  render.drawRewardFx(ctx, w, h, theme, { born: 1000, duration: 1100, title: '通关！', sub: '新主题 · 森林薄荷', colors: config.colors }, 1400);
  render.drawRewardFx(ctx, w, h, theme, { born: 1000, duration: 1100, hookOnly: true, sub: '下一关双色同时凑，脑子手一起动！', colors: config.colors }, 1200);
  ok('乐园与奖励演出 ' + w + 'x' + h);
  var endlessHudBtns = render.drawHud(ctx, w, theme, endlessHud, 20);
  assert.ok(!endlessHudBtns.levelButton, '无尽 HUD 不显示关卡入口 ' + w);
  assert.ok(!endlessHudBtns.playButton, '无尽 HUD 不显示闯关入口 ' + w);
  assert.ok(endlessHudBtns.homeButton, '无尽 HUD 有返回按钮 ' + w);
  assert.ok(endlessHudBtns.rankButton, '无尽 HUD 有无尽榜按钮 ' + w);
  assert.ok(endlessHudBtns.rankButton.x > w * 0.6, '无尽榜按钮在统计三栏末尾 ' + w);
  assert.ok(endlessHudBtns.rankButton.x + endlessHudBtns.rankButton.w <= w - 12, '无尽榜按钮不超出信息条 ' + w);
  assert.ok(endlessHudBtns.rankButton.w >= 60 && endlessHudBtns.rankButton.h <= 40,
    '无尽榜按钮为单行显眼胶囊 ' + w);
  assert.ok(!endlessHudBtns.backButton, '无尽 HUD 不显示贴纸墙返回 ' + w);
  assert.ok(!endlessHudBtns.skinButton, '无尽 HUD 不显示皮肤入口 ' + w);
  ok('无尽 HUD ' + w + 'x' + h);

  render.drawHint(ctx, w, h, theme, 0);
  render.drawHint(ctx, w, h, theme, 0, '等红泡攒够一次连爆再戳', true, 1200, 3);
  render.drawQuote(ctx, w, h, theme, { text: '加油', born: 1000, duration: 2800 }, 1200);
  ok('提示与弹句 ' + w + 'x' + h);

  render.drawModal(ctx, w, h, theme, {
    title: '通关！', accent: theme.star, lines: ['第1关 · 色彩入门 通关', '解锁皮肤 · 森林薄荷'],
    primary: { label: '下一关', action: 'next' }, secondary: { label: '看关卡', action: 'stages' }
  }, 1000);
  render.drawModal(ctx, w, h, theme, {
    title: '差一点！', accent: theme.fail, lines: ['第4关 · 避雷指南'],
    primary: null, extra: null, secondary: { label: '关卡进度', action: 'stages' }
  }, 1000);
  var failBtns = render.drawModal(ctx, w, h, theme, {
    title: '差一点！', accent: theme.fail, lines: ['第4关 · 避雷指南', '重试会清空本关进度，看广告可保留进度'],
    extra: { label: '看广告复活', action: 'revive' },
    primary: null, secondary: { label: '重试本关', action: 'retry' }
  }, 1000);
  assert.deepStrictEqual(failBtns.map(function (b) { return b.action; }), ['retry', 'revive'], '失败弹窗只有重试与复活');
  assert.strictEqual(failBtns[0].rect.y, failBtns[1].rect.y, '失败弹窗两个按钮并排');
  assert.ok(failBtns[0].rect.x + failBtns[0].rect.w <= failBtns[1].rect.x, '失败弹窗两个按钮不重叠');
  var wonBtns = render.drawModal(ctx, w, h, theme, {
    title: '第 6 关通关！', accent: theme.star, lines: ['积分 +10', '下一关走顺序'],
    extra: { label: '看广告 积分翻倍', action: 'double-score' },
    primary: { label: '下一关', action: 'next' }, secondary: null
  }, 1000);
  assert.deepStrictEqual(wonBtns.map(function (b) { return b.action; }), ['double-score', 'next'], '通关弹窗广告入口与下一关并排');
  assert.strictEqual(wonBtns[0].rect.y, wonBtns[1].rect.y, '通关弹窗两个按钮同一行');
  assert.strictEqual(wonBtns[0].rect.w, wonBtns[1].rect.w, '通关弹窗两个按钮等宽');
  assert.ok(wonBtns[0].rect.x + wonBtns[0].rect.w <= wonBtns[1].rect.x, '通关弹窗两个按钮不重叠');
  var pairShareBtns = render.drawModal(ctx, w, h, theme, {
    title: '终于过了！', lines: ['连着失败 3 次，这关还是被你捏下来了'],
    share: { label: '分享得 1 个降难度道具', shortLabel: '分享得道具', action: 'share-reward', source: 'comeback', fails: 3 },
    primary: { label: '下一关', action: 'next' }, secondary: null
  }, 1000);
  assert.deepStrictEqual(pairShareBtns.map(function (b) { return b.action; }),
    ['share-reward', 'next'], '逆袭弹窗分享与下一关并排 ' + w);
  assert.strictEqual(pairShareBtns[0].rect.y, pairShareBtns[1].rect.y, '分享与下一关同一行 ' + w);
  assert.strictEqual(pairShareBtns[0].rect.w, pairShareBtns[1].rect.w, '分享与下一关等宽 ' + w);
  assert.ok(pairShareBtns[0].rect.x + pairShareBtns[0].rect.w <= pairShareBtns[1].rect.x, '分享与下一关不重叠 ' + w);
  var shareBtns = render.drawModal(ctx, w, h, theme, {
    title: '第 6 关通关！', lines: ['积分 +10', '下一关走顺序'],
    share: { label: '分享得 1 个降难度道具', shortLabel: '分享得道具', action: 'share-reward', source: 'comeback', fails: 3 },
    extra: { label: '看广告 积分翻倍', action: 'double-score' },
    primary: { label: '下一关', action: 'next' }, secondary: null
  }, 1000);
  assert.deepStrictEqual(shareBtns.map(function (b) { return b.action; }),
    ['double-score', 'share-reward', 'next'], '通关弹窗带分享、翻倍与下一关 ' + w);
  assert.ok(shareBtns[0].rect.y + shareBtns[0].rect.h <= shareBtns[1].rect.y, '翻倍行在分享并排行上方 ' + w);
  assert.strictEqual(shareBtns[1].rect.y, shareBtns[2].rect.y, '分享与下一关在翻倍行下方并排 ' + w);
  assert.ok(shareBtns[1].rect.x + shareBtns[1].rect.w <= shareBtns[2].rect.x, '分享与下一关不重叠 ' + w);
  ok('通关/失败弹窗 ' + w + 'x' + h);

  render.drawStages(ctx, w, h, theme, {
    cleared: 3, level: 4, stages: config.stages.map(function (st, i) { return { level: i + 1, name: st.name, theme: st.theme }; }), themes: config.themes, unlockAt: 12
  }, 20, 0);
  render.drawStages(ctx, w, h, theme, {
    cleared: 64, level: 65, stages: require('../src/logic.js').roundStages(config, 64), themes: config.themes, unlockAt: 12
  }, 20, 0);
  ok('关卡一览 ' + w + 'x' + h);

  render.drawSkinTip(ctx, w, h, theme, { text: '已切换皮肤', born: 1000, duration: 1600 }, 1100);
  ok('皮肤提示 ' + w + 'x' + h);

  // 泡泡外形皮肤：六种外形路径不抛错
  config.bubbleSkins.forEach(function (sk) {
    render.drawBubble(ctx, { x: 100, y: 200, r: 30, state: 'floating', color: config.colors[0] }, theme, 1000, 260, sk);
  });
  ok('泡泡外形 ' + w + 'x' + h);

  // 泡泡排行榜面板：好友榜降级预览 + 全国榜真实行
  var lbFriend = render.drawLeaderboard(ctx, w, h, theme, { score: 320, rankName: '白银泡', tab: 'friend', canvas: null }, 20, 0, null);
  assert.ok(lbFriend.closeButton && lbFriend.tabs.national, '好友榜有关闭与页签');
  assert.ok(!lbFriend.tabs.endless, '首页排行榜不出现无尽榜页签');
  var lbNat = render.drawLeaderboard(ctx, w, h, theme, {
    score: 320, rankName: '白银泡', tab: 'national', nationalStatus: 'done',
    nationalRows: [{ nickname: '泡泡小王子', score: 3820 }, { nickname: '我', score: 320, isSelf: true }]
  }, 20, 0, null);
  assert.ok(lbNat.backButton && lbNat.tabs.friend, '全国榜有返回与页签');
  assert.ok(!lbNat.tabs.endless, '首页全国榜也不出现无尽榜页签');
  var lbEndless = render.drawLeaderboard(ctx, w, h, theme, {
    onlyEndless: true, endlessBest: 1280, endlessStatus: 'done',
    endlessRows: [{ nickname: '连爆达人', score: 9800 }, { nickname: '我', score: 1280, isSelf: true }]
  }, 20, 0, null);
  assert.ok(lbEndless.backButton && !lbEndless.tabs.friend && !lbEndless.tabs.national && !lbEndless.tabs.endless, '无尽榜是无尽界面专属单榜，不带页签');
  ok('排行榜面板 ' + w + 'x' + h);

  // 图鉴排行榜：专属单榜，行展示「谁 · 收藏 N 张图鉴」
  var lbAlbum = render.drawLeaderboard(ctx, w, h, theme, {
    onlyAlbum: true, albumStatus: 'done', albumCount: 12,
    albumRows: [{ nickname: '泡泡圈圈', score: 18 }, { nickname: '我', score: 12, isSelf: true }]
  }, 20, 0, null);
  assert.ok(lbAlbum.backButton && !lbAlbum.tabs.friend && !lbAlbum.tabs.national, '图鉴榜是专属单榜，不带页签');
  var lbAlbumEmpty = render.drawLeaderboard(ctx, w, h, theme, {
    onlyAlbum: true, albumStatus: 'fail', albumCount: 3, albumRows: []
  }, 20, 0, null);
  assert.ok(lbAlbumEmpty.backButton, '图鉴榜空态也有关闭按钮');
  ok('图鉴排行榜面板 ' + w + 'x' + h);

  // 等级说明弹窗：12 大档卡片 + 关闭 + 遮罩
  var helpTiers = [];
  for (var ht = 0; ht < 12; ht++) helpTiers.push({ name: '档' + (ht + 1), mins: [ht * 100, ht * 100 + 80, ht * 100 + 160] });
  var helpPanel = render.drawRankHelp(ctx, w, h, theme, {
    rank: { tier: 1, infinite: false },
    mascotImgs: [], mascotImg: null,
    tiers: helpTiers, infStep: 39000
  }, 20, 0, null);
  assert.ok(helpPanel.backButton && helpPanel.closeButton && helpPanel.panelRect, '等级说明弹窗有关闭与遮罩区域');
  // tips 浮层始终位于弹框下方且不越出屏幕
  var helpTipPanel = render.drawRankHelp(ctx, w, h, theme, {
    rank: { tier: 1, infinite: false, score: 500 },
    score: 500, mascotImgs: [], mascotImg: null,
    tiers: helpTiers, infStep: 39000,
    tip: '点亮会发光的萤火泡', tipSub: '还差 1740 分解锁 萤火泡', tipAge: 400
  }, 20, 0, null);
  assert.ok(helpTipPanel.tipRect, '等级说明有 tips 浮层区域');
  assert.ok(Math.abs((helpTipPanel.tipRect.x + helpTipPanel.tipRect.w / 2) - w / 2) < 1, 'tips 浮层水平居中');
  assert.ok(Math.abs((helpTipPanel.tipRect.y + helpTipPanel.tipRect.h / 2) - h / 2) < 1, 'tips 浮层位于屏幕正中');
  assert.ok(helpTipPanel.tipRect.y + helpTipPanel.tipRect.h <= h, 'tips 浮层不越出屏幕');
  ok('等级说明弹窗 ' + w + 'x' + h);

  // 今日补给弹窗：领贴纸 / 三选一道具 / 广告入口 / 道具使用
  var sup = render.drawSupply(ctx, w, h, theme, {
    pick: null, canClaimSticker: true, reward: 3, bonus: 3,
    canClaimItem: true, canAd: true, adOn: true, adRetry: true,
    shareOn: true, canShare: true, shareReward: 1, shareLimit: 3, shareLeft: 2,
    bag: { time: 1, ease: 0, hint: 0 }, items: config.items
  }, 20, 0, null);
  assert.ok(sup.buttons.some(function (b) { return b.action === 'supply-sticker'; }), '补给有领贴纸 ' + w);
  assert.ok(sup.buttons.some(function (b) { return b.action === 'supply-pick-daily'; }), '补给有领每日道具 ' + w);
  assert.ok(sup.buttons.some(function (b) { return b.action === 'supply-ad'; }), '补给有广告入口 ' + w);
  assert.ok(sup.buttons.some(function (b) { return b.action === 'supply-share'; }), '补给第四行有分享得道具入口 ' + w);
  assert.ok(sup.panelRect.y + sup.panelRect.h <= h, '四行补给面板不越界 ' + w + 'x' + h);
  var supPick = render.drawSupply(ctx, w, h, theme, {
    pick: 'daily', canClaimItem: true, adOn: true,
    bag: { time: 0, ease: 0, hint: 0 }, items: config.items
  }, 20, 0, null);
  assert.strictEqual(supPick.buttons.filter(function (b) { return b.action === 'supply-choose'; }).length, 3,
    '每日道具三选一显示 3 张卡片 ' + w);
  var iu = render.drawItemUse(ctx, w, h, theme, {
    bag: { time: 1, ease: 0, hint: 0 }, items: config.items
  }, 20, 0, null);
  assert.strictEqual(iu.buttons.filter(function (b) { return b.action === 'item-use'; }).length, 1,
    '道具使用只列出有库存的道具 ' + w);
  ok('今日补给与道具使用弹窗 ' + w + 'x' + h);

  var homeOpen = render.drawHome(ctx, w, h, theme, {
    canClaim: true, reward: 3, dailyLine: '今天可领 3 张贴纸',
    wallLine: '墙上还有 8 张，形状还没拼完', stickerLine: '手头还有 2 张贴纸',
    stageLine: '下一关 · 第 4 关', stageName: '避雷指南', playLabel: '继续第 4 关'
  }, 20, 0, menu);
  var homeSupply = homeOpen.buttons.filter(function (b) { return b.action === 'home-supply'; })[0];
  var homePlay = homeOpen.buttons.filter(function (b) { return b.action === 'home-play'; })[0];
  var homeWall = homeOpen.buttons.filter(function (b) { return b.action === 'home-wall'; })[0];
  if (!homeSupply || !homePlay || !homeWall) throw new Error('首页按钮缺失 ' + w);
  if (homeSupply.rect.y + homeSupply.rect.h > h || homePlay.rect.y + homePlay.rect.h > h) {
    throw new Error('首页按钮超出屏幕 ' + w);
  }
  if (homeWall.rect.y < homePlay.rect.y + homePlay.rect.h) throw new Error('首页卡片和开始按钮重叠 ' + w);
  var playCenterRatio = (homePlay.rect.y + homePlay.rect.h / 2) / h;
  if (playCenterRatio < 0.4 || playCenterRatio > 0.6) throw new Error('继续闯关按钮未居中 ' + w);
  // 等级卡问号入口：有等级数据时出现；排行榜关闭时不出现排行榜按钮
  var homeRankCard = render.drawHome(ctx, w, h, theme, {
    canClaim: false, reward: 3, dailyLine: '今日已领', wallLine: '', stickerLine: '',
    stageLine: '下一关', stageName: '色彩入门', playLabel: '开始闯关', leaderboardOn: false,
    rank: { name: '萌芽泡 Ⅱ', tier: 0, step: 1, stepLabel: 'Ⅱ', score: 320, progress: 0.4, next: '萌芽泡 Ⅲ', toNext: 80, line: '', index: 1 },
    mascotImgs: [], homeEnterAt: 0
  }, 20, 0, menu, 1000);
  assert.ok(homeRankCard.buttons.some(function (b) { return b.action === 'rank-help'; }), '首页等级卡有问号说明入口 ' + w);
  assert.ok(!homeRankCard.buttons.some(function (b) { return b.action === 'home-rank'; }), '排行榜关闭时等级卡不出排行榜按钮 ' + w);
  var homeDone = render.drawHome(ctx, w, h, theme, {
    canClaim: false, reward: 3, dailyLine: '今日已领，连续 2 天',
    wallLine: '还没有形状，领了贴纸就能开始拼', stickerLine: '闯关点开礼物泡泡，还能再收集',
    stageLine: '从第 1 关开始', stageName: '色彩入门', playLabel: '开始闯关'
  }, 47, 0, menu);
  if (!homeDone.buttons.some(function (b) { return b.action === 'home-supply'; })) {
    throw new Error('已领取后今日补给整卡入口仍应可点 ' + w);
  }
  if (homeDone.buttons.some(function (b) { return b.action === 'home-endless'; })) {
    throw new Error('未解锁无尽时首页不应出现无尽入口 ' + w);
  }
  var homeEndless = render.drawHome(ctx, w, h, theme, {
    canClaim: false, dailyLine: '今日泡泡贴纸已领', wallLine: '墙上还有 1 张', stickerLine: '手头还有 13 张泡泡贴纸',
    endlessOn: true, endlessBest: 1280, endlessLine: '连爆分 1280 · 无限戳不限时',
    stageLine: '下一关 · 第 13 关', stageName: '只戳大泡', playLabel: '开始闯关'
  }, 47, 0, menu);
  var homeEnd = homeEndless.buttons.filter(function (b) { return b.action === 'home-endless'; })[0];
  if (!homeEnd) throw new Error('解锁无尽后首页缺少无尽入口 ' + w);
  if (homeEnd.rect.y + homeEnd.rect.h > h) throw new Error('首页无尽入口超出屏幕 ' + w);
  var homeWall2 = homeEndless.buttons.filter(function (b) { return b.action === 'home-wall'; })[0];
  if (homeEnd.rect.y < homeWall2.rect.y + homeWall2.rect.h) throw new Error('首页无尽行与贴纸墙行重叠 ' + w);
  // 排行榜关闭时首页不出现排行入口，但段位区仍在
  var homeNoRank = render.drawHome(ctx, w, h, theme, {
    canClaim: false, reward: 3, dailyLine: '今日已领',
    wallLine: '还没有形状', stickerLine: '手头还有 2 张贴纸',
    stageLine: '下一关 · 第 4 关', stageName: '避雷指南', playLabel: '继续第 4 关',
    leaderboardOn: false,
    rank: { name: '萌芽泡', tier: 0, step: 0, stepLabel: 'Ⅰ', badge: '#B07B4F', emblem: 'ring', score: 120, progress: 0.4, next: '萌芽泡 Ⅱ', toNext: 180 }
  }, 47, 0, menu);
  if (homeNoRank.buttons.some(function (b) { return b.action === 'home-rank'; })) {
    throw new Error('排行榜关闭时首页仍显示排行入口 ' + w);
  }
  var homeWithRank = render.drawHome(ctx, w, h, theme, {
    canClaim: false, reward: 3, dailyLine: '今日已领',
    wallLine: '还没有形状', stickerLine: '手头还有 2 张贴纸',
    stageLine: '下一关 · 第 4 关', stageName: '避雷指南', playLabel: '继续第 4 关',
    leaderboardOn: true,
    rank: { name: '萌芽泡', tier: 0, step: 0, stepLabel: 'Ⅰ', badge: '#B07B4F', emblem: 'ring', score: 120, progress: 0.4, next: '萌芽泡 Ⅱ', toNext: 180 }
  }, 47, 0, menu);
  if (!homeWithRank.buttons.some(function (b) { return b.action === 'home-rank'; })) {
    throw new Error('排行榜开启时首页缺少排行入口 ' + w);
  }
  ok('打开首页 ' + w + 'x' + h);
});

// 全部皮肤主题下画一遍背景+HUD，并验证首页主按钮跟随主题配色
config.themes.forEach(function (skin) {
  var t = {};
  Object.keys(theme).forEach(function (k) { t[k] = theme[k]; });
  Object.keys(skin).forEach(function (k) { if (k !== 'name') t[k] = skin[k]; });
  render.drawBackground(ctx, 390, 844, t, 1000);
  render.drawHud(ctx, 390, t, stageHud, 20);
  var stops = [];
  var capture = new Proxy({
    fillStyle: '', strokeStyle: '', lineWidth: 1, lineJoin: '', lineCap: '',
    globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
    createLinearGradient: function () {
      return { addColorStop: function (p, c) { stops.push(c); } };
    },
    createRadialGradient: function () { return gradient; },
    measureText: function (s) { return { width: String(s).length * 12 }; }
  }, {
    get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
    set: function (obj, prop, value) { obj[prop] = value; return true; }
  });
  render.drawHome(capture, 390, 844, t, { playLabel: '继续第 1 关' }, 20, 0, null);
  assert.ok(stops.indexOf(skin.homeButtonTop) >= 0 && stops.indexOf(skin.homeButtonBottom) >= 0,
    '主题「' + skin.name + '」首页按钮未跟随主题配色');
  ok('主题「' + skin.name + '」背景+HUD+首页按钮');
});

// 贴纸墙信息条：三栏数据、无空泛文案、无副标题行
var menuObj = { left: 293, top: 48, right: 380, bottom: 80, width: 87, height: 32 };
var wallLy = render.hudLayout(390, 47, menuObj, 'wall');
var relaxLy = render.hudLayout(390, 47, menuObj, 'relax');
assert.strictEqual(wallLy.panelH, 56, '贴纸墙信息条高度紧凑');
assert.ok(wallLy.panelY < relaxLy.panelY, '贴纸墙去掉副标题行，画板区上移');
var hudTexts = [];
var hudCapture = new Proxy({
  fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
  createLinearGradient: function () { return gradient; },
  createRadialGradient: function () { return gradient; },
  measureText: function (s) { return { width: String(s).length * 12 }; },
  fillText: function (t) { hudTexts.push(String(t)); }
}, {
  get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
  set: function (obj, prop, value) { obj[prop] = value; return true; }
});
render.drawHud(hudCapture, 390, theme, {
  mode: 'wall',
  wallStats: [{ label: '剩余贴纸', value: '3' }, { label: '当前形状', value: '爱心' }, { label: '拼贴进度', value: '0/40' }]
}, 47, menuObj);
assert.ok(['剩余贴纸', '当前形状', '拼贴进度', '3', '爱心', '0/40'].every(function (t) {
  return hudTexts.indexOf(t) >= 0;
}), '三栏数据齐全');
assert.ok(hudTexts.indexOf('对照样例，自由拼形状') < 0, '不再显示空泛文案');
ok('贴纸墙三栏信息条');

// 无尽模式标题与各按钮不重叠（窄屏空间不足时允许不画标题）
var titleTexts = [];
var titleCapture = new Proxy({
  fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
  createLinearGradient: function () { return gradient; },
  createRadialGradient: function () { return gradient; },
  measureText: function (s) { return { width: String(s).length * 12 }; },
  fillText: function (t, x, y) { titleTexts.push({ text: String(t), x: x, y: y, align: this.textAlign }); }
}, {
  get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
  set: function (obj, prop, value) { obj[prop] = value; return true; }
});
[[320, 568], [390, 844]].forEach(function (sz) {
  titleTexts.length = 0;
  var menuT = { top: 47, bottom: 80, left: sz[0] - 95, right: sz[0] - 8 };
  var btnsT = render.drawHud(titleCapture, sz[0], theme, endlessHud, 47, menuT);
  var title = titleTexts.filter(function (o) { return o.text === '无尽模式'; })[0];
  assert.ok(title && title.align === 'center', '无尽标题在吸顶栏居中 ' + sz[0]);
  assert.ok(title.x - title.text.length * 6 >= btnsT.homeButton.x + btnsT.homeButton.w + 8, '无尽标题不压返回按钮 ' + sz[0]);
  assert.ok(title.x + title.text.length * 6 <= menuT.left - 8, '无尽标题不压微信胶囊 ' + sz[0]);
  assert.ok(btnsT.rankButton.x + btnsT.rankButton.w <= sz[0] - 12, '无尽榜按钮不越界 ' + sz[0]);
  assert.ok(btnsT.rankButton.y > 120, '无尽榜按钮在统计条内，不压吸顶栏 ' + sz[0]);
  assert.ok(btnsT.homeButton.x + btnsT.homeButton.w <= menuT.left - 8, '返回按钮避开微信胶囊 ' + sz[0]);
});
ok('无尽模式标题与返回不重叠，无尽榜并入统计条末尾');

// 三色目标 + 三色进度 + 色块 chips 不重叠（HUD 布局回归）
var hudTexts2 = [], hudDots = [];
var hudGeo = new Proxy({
  fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textAlign: '', textBaseline: '',
  createLinearGradient: function () { return gradient; },
  createRadialGradient: function () { return gradient; },
  measureText: function (s) { return { width: String(s).length * 12 }; },
  fillText: function (t, x, y) { hudTexts2.push({ text: String(t), x: x, y: y, align: this.textAlign }); },
  arc: function (x, y, r) { if (r === 6) hudDots.push({ x: x, y: y }); }
}, {
  get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
  set: function (obj, prop, value) { obj[prop] = value; return true; }
});
render.drawHud(hudGeo, 390, theme, {
  mode: 'stage', level: 4, stageName: '三色同消', target: '红×18 黄×18 蓝×18',
  progress: '红12/18 黄5/18 蓝0/18', brief: '红、黄、蓝分别凑满18个',
  chips: [{ colorId: 'red' }, { colorId: 'yellow' }, { colorId: 'blue' }],
  timeLeft: 23, ratio: 0.5
}, 20);
var progItem = hudTexts2.filter(function (o) { return o.text.indexOf('红12/18') === 0; })[0];
assert.ok(progItem && hudDots.length === 3, '进度文案与 3 个色块都绘制');
var lastDot = hudDots[hudDots.length - 1];
var progLeft = progItem.align === 'right'
  ? progItem.x - progItem.text.length * 12 : progItem.x;
assert.ok(Math.abs(progItem.y - lastDot.y) >= 16 || progLeft >= lastDot.x + 10,
  '规则色块与进度文案分行或留出间距，互不重叠');
ok('HUD 色块与进度文案不重叠');

// 多色目标只画一行「色点 + 已凑/需凑」，不重复目标文案/进度文案/说明文案
var goalTexts = [];
var goalDots = 0;
var goalCtx = new Proxy({
  createLinearGradient: function () { return gradient; },
  createRadialGradient: function () { return gradient; },
  measureText: function (s) { return { width: String(s).length * 10 }; },
  fillText: function (t) { goalTexts.push(String(t)); },
  arc: function (x, y, r) { if (r === 6) goalDots++; }
}, {
  get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
  set: function (obj, prop, value) { obj[prop] = value; return true; }
});
render.drawHud(goalCtx, 390, theme, {
  mode: 'stage', level: 9, stageName: '三色盛宴',
  target: '红×18 黄×18 蓝×18', progress: '红18/18 黄0/18 蓝0/18',
  brief: '红、黄、蓝分别凑满18个',
  goals: [{ colorId: 'red', got: 18, count: 18 }, { colorId: 'yellow', got: 0, count: 18 }, { colorId: 'blue', got: 0, count: 18 }],
  timeLeft: 23, ratio: 0.33
}, 20);
assert.strictEqual(goalDots, 3, '每个目标色一个色点');
assert.ok(goalTexts.indexOf('18/18') >= 0 && goalTexts.indexOf('0/18') >= 0, '显示各色进度');
assert.ok(!goalTexts.some(function (t) { return t.indexOf('红×18') >= 0 || t.indexOf('分别凑满') >= 0; }), '不再重复目标与说明文案');
ok('多色目标 HUD 单行展示，无重复解释');

// 无尽模式连爆飘字不出现「积分」，只保留连爆反馈
var comboTexts = [];
var comboCtx = new Proxy({
  fillText: function (t) { comboTexts.push(String(t)); },
  measureText: function (s) { return { width: String(s).length * 10 }; }
}, {
  get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
  set: function (obj, prop, value) { obj[prop] = value; return true; }
});
var bigCombo = [{ x: 100, y: 200, combo: 6, born: 1000, duration: 900 }];
render.drawCombos(comboCtx, bigCombo, theme, 1050, { noScore: true });
assert.ok(comboTexts.indexOf('6 连爆!') >= 0, '无尽仍显示连爆大字');
assert.ok(!comboTexts.some(function (t) { return t.indexOf('积分') >= 0; }), '无尽连爆飘字不出现积分');
comboTexts = [];
render.drawCombos(comboCtx, bigCombo, theme, 1050);
assert.ok(comboTexts.some(function (t) { return t.indexOf('积分') >= 0; }), '闯关连爆飘字保留积分');
ok('无尽模式连爆飘字不计积分');

// 闯关顶栏等级是纯文字信息，不画胶囊底与描边（与可点按钮区分）
function stageHudRects(rankLabel) {
  var rects = 0, texts = [];
  var c = new Proxy({
    fillText: function (t) { texts.push(String(t)); },
    measureText: function (s) { return { width: String(s).length * 10 }; },
    createLinearGradient: function () { return gradient; },
    createRadialGradient: function () { return gradient; },
    roundRect: function () { rects++; }
  }, {
    get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
    set: function (obj, prop, value) { obj[prop] = value; return true; }
  });
  render.drawHud(c, 390, theme, {
    mode: 'stage', level: 3, stageName: '连爆起步',
    target: '珊瑚红 ×8', progress: '3/8', ratio: 0.4, timeLeft: 45,
    score: 120, rankLabel: rankLabel, dailyLabel: '泡泡圈&小目标', dailyReady: false
  }, 20);
  return { rects: rects, texts: texts };
}
var withRank = stageHudRects('精灵泡 Ⅱ');
var noRank = stageHudRects(null);
assert.strictEqual(withRank.rects, noRank.rects, '等级不画任何胶囊容器');
assert.ok(withRank.texts.some(function (t) { return t.indexOf('✦ 精灵泡 Ⅱ') >= 0; }), '等级用星光纯文字展示');
ok('闯关顶栏等级为纯文字信息，不是标签按钮');

// 首页等级卡进度条为内嵌凹槽，不画圆形滑块手柄
function homeRankArcs(progress) {
  var arcs = 0;
  var c = new Proxy({
    arc: function () { arcs++; },
    measureText: function (s) { return { width: String(s).length * 12 }; },
    createLinearGradient: function () { return gradient; },
    createRadialGradient: function () { return gradient; }
  }, {
    get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
    set: function (obj, prop, value) { obj[prop] = value; return true; }
  });
  var rank = { name: '精灵泡', tier: 4, step: 0, stepLabel: 'Ⅰ', badge: '#D1698C',
    emblem: 'ring', score: 1529, progress: progress, next: '精灵泡 Ⅱ', toNext: 191, line: '灵动的小精灵，指尖起舞' };
  render.drawHome(c, 390, 844, theme, { playLabel: '继续第 1 关', rank: rank }, 20, 0, null);
  return arcs;
}
assert.strictEqual(homeRankArcs(0.4), homeRankArcs(0), '进度条不新增圆形滑块手柄');
ok('首页等级卡进度条为内嵌凹槽，无滑块手柄');

// 首页形象入场一次性摇摆：入场中执行 rotate，播完（2.4s 后）不 rotate，不循环
function mascotRotates(now, enterAt) {
  var rotates = 0;
  var c = new Proxy({
    rotate: function () { rotates++; },
    measureText: function (s) { return { width: String(s).length * 12 }; },
    createLinearGradient: function () { return gradient; },
    createRadialGradient: function () { return gradient; }
  }, {
    get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
    set: function (obj, prop, value) { obj[prop] = value; return true; }
  });
  var rank = { name: '精灵泡', tier: 3, step: 0, stepLabel: 'Ⅰ', badge: '#D1698C', score: 1529, progress: 0.4 };
  var img = { width: 256, height: 256 }; // 假 PNG 形象
  render.drawRankMascot(c, 195, 100, 30, rank, img, enterAt, now);
  return rotates;
}
assert.ok(mascotRotates(800, 0) > 0, '入场期间形象摇摆');
assert.strictEqual(mascotRotates(2400, 0), 0, '摇摆 2.4s 后静止');
assert.strictEqual(mascotRotates(5000, 0), 0, '播完不循环');
assert.strictEqual(mascotRotates(800, null), 0, '未传入场时刻时不摇摆（兼容旧调用）');
ok('首页形象入场一次性摇摆，播完静止不循环');

// 首页泡泡形象可点：点击/闲置时传入新的 homeEnterAt 即可重播晃动
function homeMascotButton() {
  var c = new Proxy({
    measureText: function (s) { return { width: String(s).length * 12 }; },
    createLinearGradient: function () { return gradient; },
    createRadialGradient: function () { return gradient; }
  }, {
    get: function (obj, prop) { if (prop in obj) return obj[prop]; return function () {}; },
    set: function (obj, prop, value) { obj[prop] = value; return true; }
  });
  var rank = { name: '精灵泡', tier: 3, step: 0, stepLabel: 'Ⅰ', badge: '#D1698C', score: 1529, progress: 0.4 };
  return render.drawHome(c, 390, 844, theme, { playLabel: '继续第 1 关', rank: rank }, 20, 0, null)
    .buttons.filter(function (b) { return b.action === 'mascot-wiggle'; })[0];
}
var mb = homeMascotButton();
assert.ok(mb && mb.rect.w > 40 && mb.rect.h > 40, '首页形象有可点击的晃动区域');
ok('首页泡泡形象支持点击晃动');

console.log('\n渲染冒烟测试全部通过（' + pass + ' 项）');
