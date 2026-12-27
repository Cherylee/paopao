/**
 * 入口状态机：闯关模式。
 * home(打开首页) / play(闯关) / relax(解压关) / endless(无尽) / stages / skins + modal(通关/失败/解压结束/解锁无尽)。
 * 等级=通关数；通关解锁皮肤(解压/无尽装备)；每5关解压；通关12关解锁无尽。
 */
var config = require('./src/config.js');
var logic = require('./src/logic.js');
var parkLogic = require('./src/park.js');
var render = require('./src/render.js');
var platform = require('./src/platform.js');

var screen = 'home';     // home|play|relax|endless|stages|skins
var wallFromHome = false;
var mode = 'play';       // play|relax|endless（覆盖页不改）
var stageState = null;   // 当前关 {stage,rule,game,startedAt,status}
var endlessGame = null;  // 无尽模式泡泡场
var modal = null;        // {title,lines,primary,secondary,accent}
var park = null;         // 泡泡乐园 / 贴纸墙
var rewardFx = null;     // 通关奖励演出
var pendingModal = null; // 演出结束后再弹出的通关窗
var slowUntil = 0;       // 金泡泡慢动作截止时间

var record = logic.normalizeRecord(platform.getStorage(config.storage.record));
if (!platform.getStorage(config.storage.record)) {
  var legacy = platform.getStorage(config.storage.legacy);
  if (legacy) {
    record = logic.normalizeRecord(legacy);
    platform.setStorage(config.storage.record, record);
  }
}

var buttons = [];
var quote = null;
var skinTip = null;
var lastQuoteAt = 0;
var particles = [];
var ripples = [];
var flashes = [];
var combos = [];

var sys = platform.getSystemInfo();
var canvas = platform.createCanvas();
var ctx = canvas.getContext('2d');
canvas.width = sys.width * sys.dpr;
canvas.height = sys.height * sys.dpr;
if (!platform.isWx) {
  canvas.style.width = sys.width + 'px';
  canvas.style.height = sys.height + 'px';
}

/** 把皮肤/主题对象合并到基础 theme 上（皮肤字段覆盖） */
function mergeTheme(skin) {
  var t = {};
  Object.keys(config.theme).forEach(function (k) { t[k] = config.theme[k]; });
  if (skin) Object.keys(skin).forEach(function (k) { if (k !== 'name') t[k] = skin[k]; });
  return t;
}

/** 解压/无尽主题：玩家装备的皮肤，否则跟随最高已解锁主题 */
function relaxTheme() {
  var skin = logic.equippedSkin(record, record.cleared, config);
  if (skin) return mergeTheme(skin);
  var themes = config.themes || [];
  if (themes.length) return mergeTheme(themes[Math.min(record.cleared, themes.length - 1)]);
  return config.theme;
}

/** 当前生效主题：闯关用关卡主题，解压/无尽用皮肤主题 */
function activeTheme() {
  if (mode === 'play' && stageState) return mergeTheme(logic.themeForStage(config, stageState.stage));
  return relaxTheme();
}

function activeSkin() {
  return logic.equippedSkin(record, record.cleared, config);
}

function currentInfo() {
  return logic.levelInfo(record.cleared, config);
}

function hudMode() {
  if (mode === 'play') return 'stage';
  if (mode === 'park' || mode === 'wall') return mode;
  return mode;
}

function canOfferStickerAd() {
  return mode === 'wall' && park && park.kind === 'wall' && park.viewAlbum === -1
    && park.stickers <= 0 && !parkLogic.wallFull(park) && platform.canShowRewarded(config.ads);
}

function wallHint() {
  if (!park || park.kind !== 'wall') return '';
  if (park.viewAlbum === -2) return '点一张收藏，就能看完整形状';
  if (park.viewAlbum >= 0) return '正在看收藏，可翻页或回到拼图';
  if (parkLogic.wallFull(park)) return '格子用完了，可改颜色，满意后点收藏';
  return '对照样例，选颜色后点格子或拖着拼';
}

function playField() {
  var layout = render.hudLayout(sys.width, sys.safeTop, sys.menuButton, hudMode());
  var top = layout.bottom + 8;
  var wallStickers = park && park.kind === 'wall' ? park.stickers : (record.stickers || 0);
  var wallPainting = !park || park.kind !== 'wall' || park.viewAlbum === -1;
  var wallNeedAd = hudMode() === 'wall' && wallPainting && wallStickers <= 0 && platform.canShowRewarded(config.ads);
  // 调色板已移到画板旁边，无广告时底部只留按钮行，把腾出的高度还给画板/图鉴
  var bottomReserve = hudMode() === 'wall' ? (wallNeedAd ? 156 : 70) : 60;
  return {
    x: 0,
    y: top,
    w: sys.width,
    h: Math.max(200, sys.height - top - sys.safeBottom - bottomReserve)
  };
}

function currentGame() {
  if (mode === 'endless') return endlessGame;
  return stageState ? stageState.game : null;
}

function startHome() {
  stageState = null;
  park = null;
  wallFromHome = false;
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; rewardFx = null; pendingModal = null;
  screen = 'home'; mode = 'play';
}

function startStage(cleared) {
  stageState = logic.createStage(config, cleared, playField(), Math.random, Date.now(), false);
  endlessGame = null;
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null; park = null; rewardFx = null; pendingModal = null;
  wallFromHome = false;
  lastQuoteAt = Date.now();
  screen = 'play'; mode = 'play';
}

function startRelax() {
  stageState = logic.createStage(config, record.cleared, playField(), Math.random, Date.now(), true);
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null;
  park = null;
  screen = 'relax'; mode = 'relax';
}

function startPark(kind) {
  wallFromHome = false;
  var field = playField();
  if (kind === 'burst') park = parkLogic.createBurst(field, Date.now(), config);
  else if (kind === 'pop') park = parkLogic.createPop(field, Date.now(), config);
  else if (kind === 'drag') park = parkLogic.createDrag(field, Date.now(), config);
  else park = parkLogic.createBlow(field, Date.now(), config);
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null; rewardFx = null; pendingModal = null;
  screen = 'park'; mode = 'park';
}

function startWall() {
  screen = 'wall'; mode = 'wall';
  // 先清掉上一面墙，避免用旧贴纸数算可用高度（广告按钮会与图鉴条带重叠）
  park = null;
  park = parkLogic.createWall(playField(), record, config);
  if (park) park.needAdLayout = canOfferStickerAd();
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null;
}

function leaveWall() {
  saveWall();
  park = null;
  if (wallFromHome) startHome();
  else startStage(record.cleared);
}

function claimToday() {
  var n = logic.claimDaily(record, config, Date.now());
  if (!n) {
    skinTip = { text: '今天已经领过了', born: Date.now(), duration: 1400 };
    return;
  }
  platform.setStorage(config.storage.record, record);
  skinTip = { text: '贴纸 +' + n + '，可以去拼形状', born: Date.now(), duration: 1600 };
}

function refreshWall(viewAlbum, albumPage) {
  startWall();
  if (park && typeof viewAlbum === 'number') park.viewAlbum = viewAlbum;
  if (park && typeof albumPage === 'number') park.albumPage = albumPage;
}

function syncWallLayout() {
  if (!park || park.kind !== 'wall' || park.viewAlbum !== -1) return;
  var needAd = canOfferStickerAd();
  if (!!park.needAdLayout === !!needAd) return;
  saveWall();
  refreshWall(-1);
}

function saveWall() {
  if (!park || park.kind !== 'wall') return;
  record.stickers = park.stickers;
  record.wall = park.placed.slice();
  record.walls = (park.walls || []).map(function (page) { return (page || []).slice(); });
  record.paintColor = park.paintColor || 'blue';
  platform.setStorage(config.storage.record, record);
}

function clearCurrentWall() {
  if (!parkLogic.clearWall(park)) return;
  saveWall();
  syncWallLayout();
  skinTip = { text: '墙已清空，贴纸都收回来了', born: Date.now(), duration: 1600 };
}

function archiveCurrentWall() {
  if (!park || !park.placed.length) {
    skinTip = { text: '先拼一个形状，再点收藏', born: Date.now(), duration: 1600 };
    return;
  }
  var replacing = park.walls && park.walls.length >= 20;
  if (!parkLogic.archiveWall(park)) return;
  saveWall();
  var pageSize = render.albumPageSize(park.field);
  var lastPage = Math.max(0, Math.ceil((park.walls.length || 1) / pageSize) - 1);
  refreshWall(-2, lastPage);
  skinTip = {
    text: replacing ? '收藏册已满，最早一张已替换' : '已收进收藏册，贴纸收回来了',
    born: Date.now(),
    duration: 1800
  };
}

function colorOf(id) {
  return logic.colorDef(config, id);
}

function startEndless() {
  endlessGame = logic.createGame(config, playField(), Math.random, Date.now(), { speed: 1, mainColor: null });
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null;
  screen = 'endless'; mode = 'endless';
}

function resetGame() {
  startStage(record.cleared);
}

function hit(rect, x, y) {
  return rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function spawnBurst(bubble, now) {
  var color = bubble.color || { solid: '#FFFFFF', light: 'rgba(255,255,255,0.8)' };
  var n = config.bubble.particleCount;
  for (var i = 0; i < n; i++) {
    var angle = (Math.PI * 2 / n) * i + (Math.random() - 0.5) * 0.6;
    var speed = 0.09 + Math.random() * 0.19;
    particles.push({
      x: bubble.x, y: bubble.y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.03,
      size: 2.5 + Math.random() * 4.5,
      color: Math.random() < 0.6 ? color.solid : color.light,
      born: now, duration: config.bubble.particleLife
    });
  }
  ripples.push({ x: bubble.x, y: bubble.y, r: bubble.r, color: color, born: now, life: config.bubble.rippleLife });
  flashes.push({ x: bubble.x, y: bubble.y, r: bubble.r, color: color, born: now, duration: config.bubble.flashLife });
}

// ============ 关卡事件 ============

function onStageWon() {
  record.cleared++;
  var stage = stageState.stage;
  var newCleared = record.cleared;
  var lines = ['第 ' + stage.level + ' 关 · ' + stage.name + ' 通关！'];
  if (newCleared <= (config.themes || []).length) {
    var skin = config.themes[newCleared - 1];
    if (skin) lines.push('解锁皮肤 · ' + skin.name);
  }
  platform.setStorage(config.storage.record, record);

  var firstEndless = logic.endlessUnlocked(config, newCleared) && newCleared === config.endless.unlockAt;
  var nextModal;
  if (firstEndless) {
    nextModal = {
      title: '解锁无尽模式！', accent: config.theme.star,
      lines: ['已通关 ' + config.endless.unlockAt + ' 关', '无尽模式：无限戳、用皮肤、随便玩'],
      primary: { label: '进入无尽', action: 'endless' },
      secondary: { label: '继续闯关', action: 'next' }
    };
  } else {
    var kind = logic.parkKind(newCleared);
    if (kind === 'burst') lines.push('手指按住屏幕，一直按到泡泡爆开');
    else if (kind === 'blow') lines.push('手指按住屏幕，泡泡变大，松手飞走');
    else if (kind === 'pop') lines.push('手指点破飘上来的泡泡');
    else if (kind === 'drag') lines.push('手指按住泡泡，拖进光圈');
    else lines.push('继续挑战下一关');
    nextModal = {
      title: '通关！', accent: config.theme.star, lines: lines,
      primary: { label: kind ? '进入乐园' : '下一关', action: kind ? 'park' : 'next' },
      secondary: null
    };
  }
  var skinName = '';
  if (newCleared <= (config.themes || []).length && config.themes[newCleared - 1]) {
    skinName = config.themes[newCleared - 1].name;
  }
  rewardFx = {
    born: Date.now(),
    duration: config.rewardFxMs || 1400,
    title: '通关！',
    skinName: skinName,
    colors: config.colors
  };
  pendingModal = nextModal;
  modal = null;
}

function onStageFailed() {
  var stage = stageState.stage;
  var canRevive = platform.canOfferRevive(config.ads) && stageState && !stageState.revived;
  modal = {
    title: '差一点！', accent: config.theme.fail,
    lines: canRevive
      ? ['第 ' + stage.level + ' 关 · ' + stage.name, '看完广告可继续本关']
      : ['第 ' + stage.level + ' 关 · ' + stage.name, '调整节奏，再试一次'],
    extra: canRevive ? { label: '看广告复活', action: 'revive' } : null,
    primary: null,
    secondary: { label: '关卡进度', action: 'stages' }
  };
}

function reviveCurrentStage() {
  if (!stageState || stageState.revived) return;
  platform.showRewardedVideo(config.ads, function (watched, err) {
    if (!watched) {
      onStageFailed();
      skinTip = {
        text: err ? platform.adFailMessage(err) : '看完广告才能复活',
        born: Date.now(),
        duration: 1800
      };
      return;
    }
    if (!logic.reviveStage(stageState, Date.now(), config.ads && config.ads.reviveBonusMs)) {
      onStageFailed();
      return;
    }
    modal = null;
    skinTip = { text: '复活成功，继续本关', born: Date.now(), duration: 1400 };
  });
}

function watchStickerAd() {
  if (!canOfferStickerAd()) return;
  platform.showRewardedVideo(config.ads, function (watched, err) {
    if (!watched) {
      skinTip = {
        text: err ? platform.adFailMessage(err) : '看完广告才能领贴纸',
        born: Date.now(),
        duration: 1800
      };
      return;
    }
    if (!park || park.kind !== 'wall') return;
    var n = Math.max(1, Math.round((config.ads && config.ads.stickerReward) || 3));
    park.stickers += n;
    saveWall();
    refreshWall(-1);
    skinTip = { text: '贴纸 +' + n, born: Date.now(), duration: 1400 };
  });
}

function onRelaxEnd() {
  modal = {
    title: '解压完毕', accent: config.theme.success,
    lines: ['放松一下，继续闯关第 ' + (record.cleared + 1) + ' 关'],
    primary: { label: '继续闯关', action: 'next' },
    secondary: null
  };
}

function onParkEnd() {
  var kind = park && park.kind;
  modal = {
    title: kind === 'burst' ? '吹爆啦' : (kind === 'pop' ? '点完啦' : (kind === 'drag' ? '拖完啦' : '吹完啦')),
    accent: config.theme.success,
    lines: ['轻松一下，还可以去贴纸墙'],
    primary: { label: '去贴纸墙', action: 'wall' },
    secondary: { label: '继续闯关', action: 'next' }
  };
}

function handleModalAction(action) {
  if (action === 'revive') {
    reviveCurrentStage();
    return;
  }
  modal = null;
  if (action === 'next') {
    saveWall();
    park = null;
    startStage(record.cleared);
  } else if (action === 'relax') startRelax();
  else if (action === 'park') startPark(logic.parkKind(record.cleared) || 'blow');
  else if (action === 'wall') { wallFromHome = false; startWall(); }
  else if (action === 'endless') startEndless();
  else if (action === 'stages') { screen = 'stages'; }
}

// ============ HUD 数据 ============

function buildStageHud(now) {
  if (!stageState) return { mode: 'stage' };
  var h = stageState.rule.hud(stageState.game, now);
  return {
    mode: 'stage', level: stageState.stage.level, stageName: stageState.stage.name,
    brief: stageState.stage.brief || '',
    target: h.target, progress: h.progress, ratio: h.ratio,
    timeLeft: logic.timeLeft(stageState, now),
    dailyLabel: logic.canClaimDaily(record, now) ? '领取' : '今日',
    dailyReady: logic.canClaimDaily(record, now)
  };
}

function buildRelaxHud(now) {
  if (!stageState) return { mode: 'relax' };
  var tl = logic.timeLeft(stageState, now);
  var total = stageState.rule.timeLimit / 1000;
  var ratio = total > 0 ? 1 - tl / total : 0;
  return { mode: 'relax', timeLeft: tl, ratio: Math.max(0, Math.min(1, ratio)) };
}

function buildParkHud(now) {
  if (!park) return { mode: 'park' };
  var tl = parkLogic.parkTimeLeft(park, now);
  var total = park.duration / 1000;
  var ratio = total > 0 ? 1 - tl / total : 0;
  var skin = activeSkin();
  return {
    mode: 'park',
    parkName: park.kind === 'burst' ? '吹爆' : (park.kind === 'pop' ? '点破飘泡' : (park.kind === 'drag' ? '拖进光圈' : '吹泡泡')),
    parkHint: park.kind === 'burst' ? '手指按住屏幕，一直按到爆开'
      : (park.kind === 'pop' ? '手指点破飘上来的泡泡'
        : (park.kind === 'drag' ? '手指按住泡泡，拖进光圈' : '手指按住屏幕，松手泡泡飞走')),
    parkHintShort: park.kind === 'burst' ? '按住别松，吹到爆开'
      : (park.kind === 'pop' ? ('已点破 ' + (park.popped || 0))
        : (park.kind === 'drag' ? ('已拖进 ' + (park.score || 0)) : '按住屏幕，松手飞走')),
    timeLeft: tl,
    ratio: Math.max(0, Math.min(1, ratio)),
    skinName: skin ? skin.name : ''
  };
}

function buildWallHud() {
  var albumCount = park && park.walls ? park.walls.length : ((record.walls && record.walls.length) || 0);
  var stickers = park ? park.stickers : (record.stickers || 0);
  var stats;
  if (park && park.viewAlbum === -1) {
    var cur = parkLogic.currentShape(park);
    stats = [
      { label: '剩余贴纸', value: String(stickers) },
      { label: '当前形状', value: cur ? cur.name : '爱心' },
      { label: '拼贴进度', value: (park.placed ? park.placed.length : 0) + '/' + (cur ? cur.need : 40) }
    ];
  } else if (park && park.viewAlbum >= 0) {
    stats = [
      { label: '剩余贴纸', value: String(stickers) },
      { label: '收藏册', value: albumCount + ' 张' },
      { label: '当前', value: (park.viewAlbum + 1) + '/' + Math.max(1, albumCount) }
    ];
  } else {
    stats = [
      { label: '剩余贴纸', value: String(stickers) },
      { label: '已收藏', value: albumCount + ' 张' },
      { label: '当前页', value: ((park && park.albumPage) || 0) + 1 + '/' + ((park && park.albumPageCount) || 1) }
    ];
  }
  return {
    mode: 'wall',
    stickers: stickers,
    skinName: activeSkin() ? activeSkin().name : '',
    stickerAd: canOfferStickerAd(),
    wallHint: wallHint(),
    wallStats: stats,
    viewAlbum: park ? park.viewAlbum : -1,
    albumCount: albumCount
  };
}

function buildEndlessHud() {
  var skin = activeSkin();
  return {
    mode: 'endless', skinName: skin ? skin.name : '',
    score: endlessGame ? endlessGame.score : 0,
    popped: endlessGame ? endlessGame.popped : 0,
    maxCombo: endlessGame ? endlessGame.maxCombo : 0
  };
}

// ============ 渲染 ============

function draw(now) {
  var theme = activeTheme();
  ctx.save();
  ctx.scale(sys.dpr, sys.dpr);
  render.drawBackground(ctx, sys.width, sys.height, theme, now);
  buttons = [];

  if (screen === 'home') {
    var home = render.drawHome(
      ctx, sys.width, sys.height, theme,
      logic.homeStatus(record, config, now),
      sys.safeTop, sys.safeBottom, sys.menuButton, now
    );
    (home.buttons || []).forEach(function (b) { buttons.push(b); });
    render.drawSkinTip(ctx, sys.width, sys.height, theme, skinTip, now);
    ctx.restore();
    return;
  }

  if (mode === 'park' && park) {
    if (park.kind === 'burst') render.drawBurstPark(ctx, park, theme, now, colorOf);
    else if (park.kind === 'pop') render.drawPopPark(ctx, park, theme, now, colorOf);
    else if (park.kind === 'drag') render.drawDragPark(ctx, park, theme, now, colorOf);
    else render.drawBlowPark(ctx, park, theme, now, colorOf);
    render.drawFlashes(ctx, flashes, theme, now);
    render.drawRipples(ctx, ripples, theme, now);
    render.drawParticles(ctx, particles, theme, now);
  } else if (mode === 'wall' && park) {
    if (park.viewAlbum === -2) {
      var album = render.drawAlbum(ctx, park, theme, now, colorOf);
      (album.thumbs || []).forEach(function (thumb) {
        buttons.push({ rect: thumb.rect, action: 'wall-album-open', index: thumb.index });
      });
      park.albumPageCount = album.pageCount || 1;
    } else {
      var wallView = park;
      if (park.viewAlbum >= 0 && park.walls[park.viewAlbum]) {
        var viewLayout = parkLogic.wallLayout(park.field, park.grid.cols, park.grid.rows, false);
        wallView = {
          kind: 'wall',
          field: park.field,
          board: viewLayout.board,
          grid: viewLayout.grid,
          max: park.max,
          colors: park.colors,
          placed: park.walls[park.viewAlbum].slice(),
          viewAlbum: park.viewAlbum
        };
        parkLogic.snapWall(wallView);
      }
      var wallInfo = render.drawWall(ctx, wallView, theme, now, colorOf);
      if (wallInfo && wallInfo.shapes) {
        wallInfo.shapes.forEach(function (card) {
          buttons.push({ rect: card.rect, action: 'wall-shape', index: card.index });
        });
      }
    }
  }

  // 泡泡
  var g = currentGame();
  if (g && mode !== 'park' && mode !== 'wall') {
    g.bubbles.forEach(function (b) {
      if (b.state !== logic.states.popping) render.drawBubble(ctx, b, theme, now, config.bubble.popAnimDuration);
    });
    g.bubbles.forEach(function (b) {
      if (b.state === logic.states.popping) render.drawBubble(ctx, b, theme, now, config.bubble.popAnimDuration);
    });
    render.drawFlashes(ctx, flashes, theme, now);
    render.drawRipples(ctx, ripples, theme, now);
    render.drawParticles(ctx, particles, theme, now);
    render.drawCombos(ctx, combos, theme, now);
  }

  // HUD
  var hudInfo = mode === 'play' ? buildStageHud(now)
    : (mode === 'relax' ? buildRelaxHud(now)
      : (mode === 'park' ? buildParkHud(now)
        : (mode === 'wall' ? buildWallHud() : buildEndlessHud())));
  var hud = render.drawHud(ctx, sys.width, theme, hudInfo, sys.safeTop, sys.menuButton);
  buttons.push({ rect: hud.levelButton, action: 'stages' });
  if (hud.skinButton) buttons.push({ rect: hud.skinButton, action: 'skins' });
  if (hud.backButton) buttons.push({ rect: hud.backButton, action: 'wall-done' });
  if (hud.playButton) buttons.push({ rect: hud.playButton, action: 'go-play' });
  if (hud.dailyButton) buttons.push({ rect: hud.dailyButton, action: 'home' });

  render.drawQuote(ctx, sys.width, sys.height, theme, quote, now);
  if (screen !== 'stages' && screen !== 'skins' && !modal) {
    var hintText = '';
    if (mode === 'play') hintText = (stageState && stageState.rule.hint) || '看准同色 · 一戳全爆 · 限时通关';
    else if (mode === 'relax') hintText = '放松戳，不计进度';
    else if (mode === 'park') {
      hintText = park && park.kind === 'burst' ? '手指按住屏幕，一直按到爆开'
        : (park && park.kind === 'pop' ? '手指点破飘上来的泡泡'
          : (park && park.kind === 'drag' ? '手指按住泡泡，拖进光圈' : '手指按住屏幕，松手泡泡飞走'));
    }
    if (hintText) render.drawHint(ctx, sys.width, sys.height, theme, sys.safeBottom, hintText);
  }

  if (screen === 'stages') {
    var info = currentInfo();
    var panel = render.drawStages(ctx, sys.width, sys.height, theme, {
      cleared: record.cleared, level: info.level,
      stages: logic.roundStages(config, record.cleared), themes: config.themes, unlockAt: config.endless.unlockAt
    }, sys.safeTop, sys.safeBottom, sys.menuButton);
    buttons.push({ rect: panel.backButton, action: 'back' });
    if (panel.wallButton) buttons.push({ rect: panel.wallButton, action: 'wall' });
    if (panel.endlessButton) buttons.push({ rect: panel.endlessButton, action: 'endless' });
  }

  if (screen === 'skins') {
    var skins = config.themes || [];
    var curSkin = activeSkin();
    var spanel = render.drawSkins(ctx, sys.width, sys.height, theme, {
      cleared: record.cleared, themes: skins, equippedIndex: skins.indexOf(curSkin)
    }, sys.safeTop, sys.safeBottom, sys.menuButton);
    buttons.push({ rect: spanel.backButton, action: 'back' });
    spanel.rows.forEach(function (row) {
      buttons.push({ rect: row.rect, action: 'skin', index: row.index });
    });
    if (spanel.wallButton) buttons.push({ rect: spanel.wallButton, action: 'wall' });
  }

  if (mode === 'wall' && !modal && screen === 'wall' && park) {
    var painting = park.viewAlbum === -1;
    var viewingPiece = park.viewAlbum >= 0;
    var btnY = sys.height - sys.safeBottom - 56;
    var wallBtn = { x: sys.width - 92, y: btnY, w: 80, h: 40 };
    if (painting) {
      var colors = config.colors || [];
      var dot = 22;
      // 调色板紧贴拼图画板右侧竖排，选色与点格子的手指移动距离最短
      var pal = park.palette || { x: sys.width / 2 - 13, y: park.field.y, w: 26, h: park.field.h };
      var step = Math.min(30, Math.max(23, (pal.h - 12) / Math.max(1, colors.length)));
      var stripH = dot + (colors.length - 1) * step;
      var palY = pal.y + (pal.h - stripH) / 2;
      var palX = pal.x + (pal.w - dot) / 2;
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      render.roundRect(ctx, pal.x + 1, palY - 8, Math.max(8, pal.w - 2), stripH + 16, 13);
      ctx.fill();
      colors.forEach(function (c, i) {
        var rect = { x: palX, y: palY + i * step, w: dot, h: dot };
        ctx.beginPath();
        ctx.fillStyle = c.solid;
        ctx.arc(rect.x + dot / 2, rect.y + dot / 2, 9, 0, Math.PI * 2);
        ctx.fill();
        if (park.paintColor === c.id) {
          ctx.strokeStyle = theme.primaryDark;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(rect.x + dot / 2, rect.y + dot / 2, 11, 0, Math.PI * 2);
          ctx.stroke();
        }
        buttons.push({ rect: rect, action: 'wall-color', colorId: c.id });
      });
      if (canOfferStickerAd()) {
        var adBtn = { x: sys.width / 2 - 96, y: btnY - 88, w: 192, h: 40 };
        render.drawButton(ctx, theme, adBtn, '看广告领3张贴纸', 'primary');
        buttons.push({ rect: adBtn, action: 'wall-ad' });
      }
      // 四个操作按钮等宽铺满一行，避免左侧挤成一团、中间留一大块空白
      var actionPad = 12;
      var actionGap = 8;
      var actionW = (sys.width - actionPad * 2 - actionGap * 3) / 4;
      var clearBtn = { x: actionPad, y: btnY, w: actionW, h: 40 };
      var saveBtn = { x: actionPad + (actionW + actionGap), y: btnY, w: actionW, h: 40 };
      var albumBtn = { x: actionPad + (actionW + actionGap) * 2, y: btnY, w: actionW, h: 40 };
      wallBtn = { x: sys.width - actionPad - actionW, y: btnY, w: actionW, h: 40 };
      render.drawButton(ctx, theme, clearBtn, '清空', 'ghost');
      render.drawButton(ctx, theme, saveBtn, '收藏', park.placed.length ? 'primary' : 'ghost');
      render.drawButton(ctx, theme, albumBtn, '收藏册', 'ghost');
      render.drawButton(ctx, theme, wallBtn, '返回', 'ghost');
      buttons.push({ rect: clearBtn, action: 'wall-clear' });
      buttons.push({ rect: saveBtn, action: 'wall-archive' });
      buttons.push({ rect: albumBtn, action: 'wall-album' });
    } else if (park.viewAlbum === -2) {
      wallBtn = { x: sys.width - 84, y: btnY, w: 72, h: 40 };
      var backPaintBtn = { x: 12, y: btnY, w: sys.width - 108, h: 40 };
      render.drawButton(ctx, theme, backPaintBtn, '回到拼图', 'primary');
      buttons.push({ rect: backPaintBtn, action: 'wall-album-back' });
      render.drawButton(ctx, theme, wallBtn, '返回', 'ghost');
      if ((park.albumPageCount || 1) > 1) {
        var prevPageBtn = { x: 12, y: btnY - 48, w: 84, h: 40 };
        var nextPageBtn = { x: sys.width - 96, y: btnY - 48, w: 84, h: 40 };
        render.drawButton(ctx, theme, prevPageBtn, '上一页', 'ghost');
        render.drawButton(ctx, theme, nextPageBtn, '下一页', 'ghost');
        buttons.push({ rect: prevPageBtn, action: 'wall-album-page-prev' });
        buttons.push({ rect: nextPageBtn, action: 'wall-album-page-next' });
      }
    } else if (viewingPiece) {
      var prevBtn = { x: 12, y: btnY, w: 64, h: 40 };
      var nextBtn = { x: 80, y: btnY, w: 64, h: 40 };
      var galleryBtn = { x: 148, y: btnY, w: 64, h: 40 };
      wallBtn = { x: sys.width - 84, y: btnY, w: 72, h: 40 };
      render.drawButton(ctx, theme, prevBtn, '上一张', 'ghost');
      render.drawButton(ctx, theme, nextBtn, '下一张', 'ghost');
      render.drawButton(ctx, theme, galleryBtn, '收藏册', 'primary');
      render.drawButton(ctx, theme, wallBtn, '返回', 'ghost');
      buttons.push({ rect: prevBtn, action: 'wall-album-prev' });
      buttons.push({ rect: nextBtn, action: 'wall-album-next' });
      buttons.push({ rect: galleryBtn, action: 'wall-album' });
    }
    buttons.push({ rect: wallBtn, action: 'wall-done' });
  }

  if (rewardFx) render.drawRewardFx(ctx, sys.width, sys.height, theme, rewardFx, now);
  render.drawSkinTip(ctx, sys.width, sys.height, theme, skinTip, now);

  // 模态弹窗（通关/失败/解压结束/解锁无尽）
  if (modal) {
    var mbtns = render.drawModal(ctx, sys.width, sys.height, theme, modal, now);
    mbtns.forEach(function (b) { buttons.push(b); });
  }

  ctx.restore();
}

// ============ 输入 ============

function onPointerStart(x, y) {
  platform.unlockAudio();
  if (rewardFx) return;
  if (!modal && (mode === 'park' || mode === 'wall') && park) {
    for (var i = 0; i < buttons.length; i++) {
      if (hit(buttons[i].rect, x, y)) {
        onTap(x, y);
        return;
      }
    }
    var wasFull = mode === 'wall' && parkLogic.wallFull(park);
    parkLogic.pointerDown(park, x, y);
    if (mode === 'wall') {
      saveWall();
      syncWallLayout();
      if (!wasFull && parkLogic.wallFull(park)) {
        skinTip = { text: '格子用完了，还可以改颜色或收藏', born: Date.now(), duration: 2000 };
      }
    }
    return;
  }
  onTap(x, y);
}

function onPointerMove(x, y) {
  if (rewardFx || modal) return;
  if ((mode === 'park' || mode === 'wall') && park) parkLogic.pointerMove(park, x, y);
}

function onPointerEnd(x, y) {
  if ((mode === 'park' || mode === 'wall') && park) {
    parkLogic.pointerUp(park, Date.now());
    if (mode === 'wall') {
      saveWall();
      syncWallLayout();
    }
    if (mode === 'park' && park.kind === 'blow') platform.playPop();
  }
}

function onTap(x, y) {
  var now = Date.now();
  platform.unlockAudio();

  if (rewardFx) return;

  // 模态弹窗优先
  if (modal) {
    for (var m = 0; m < buttons.length; m++) {
      if (hit(buttons[m].rect, x, y)) {
        handleModalAction(buttons[m].action);
        return;
      }
    }
    return;
  }

  if (screen === 'home') {
    for (var h = 0; h < buttons.length; h++) {
      if (!hit(buttons[h].rect, x, y)) continue;
      var homeAct = buttons[h].action;
      if (homeAct === 'home-claim') { claimToday(); return; }
      if (homeAct === 'home-wall') { wallFromHome = true; startWall(); return; }
      if (homeAct === 'home-play') { startStage(record.cleared); return; }
      return;
    }
    return;
  }

  // 覆盖页
  if (screen === 'stages' || screen === 'skins') {
    for (var k = 0; k < buttons.length; k++) {
      if (hit(buttons[k].rect, x, y)) {
        var a = buttons[k].action;
        if (a === 'back') {
          screen = mode;
          // 从失败弹窗经「关卡进度」返回时，自动重开当前关，避免停在失败状态
          if (mode === 'play' && stageState && stageState.status !== 'playing') {
            startStage(record.cleared);
          }
          return;
        }
        if (a === 'endless') { startEndless(); return; }
        if (a === 'go-play') { startStage(record.cleared); return; }
        if (a === 'wall') { wallFromHome = false; saveWall(); startWall(); return; }
        if (a === 'wall-done') { leaveWall(); return; }
        if (a === 'skin') {
          var idx = buttons[k].index;
          var skin = config.themes[idx];
          if (!skin) return;
          if (logic.isSkinUnlocked(idx, record.cleared, config)) {
            record.skin = idx;
            platform.setStorage(config.storage.record, record);
            skinTip = { text: '已切换皮肤「' + skin.name + '」', born: now, duration: 1600 };
          } else {
            skinTip = { text: '通关第 ' + (idx + 1) + ' 关解锁', born: now, duration: 1800 };
          }
          return;
        }
        return;
      }
    }
    return;
  }

  // HUD 按钮
  for (var b = 0; b < buttons.length; b++) {
    if (hit(buttons[b].rect, x, y)) {
      var act = buttons[b].action;
      if (act === 'stages') { screen = 'stages'; return; }
      if (act === 'skins') { screen = 'skins'; return; }
      if (act === 'home') { startHome(); return; }
      if (act === 'go-play') { startStage(record.cleared); return; }
      if (act === 'wall-done') { leaveWall(); return; }
      if (act === 'wall-ad') { watchStickerAd(); return; }
      if (act === 'wall-color') {
        park.paintColor = buttons[b].colorId;
        saveWall();
        return;
      }
      if (act === 'wall-shape') {
        var shape = parkLogic.SHAPES[buttons[b].index];
        if (!shape) return;
        if (parkLogic.shapeUnlocked(park, shape)) {
          park.selectedShape = shape.index;
          saveWall();
        } else {
          skinTip = {
            text: '还差 ' + (shape.need - park.stickers) + ' 张贴纸解锁「' + shape.name + '」',
            born: now,
            duration: 1800
          };
        }
        return;
      }
      if (act === 'wall-clear') { clearCurrentWall(); return; }
      if (act === 'wall-archive') { archiveCurrentWall(); return; }
      if (act === 'wall-album') {
        park.viewAlbum = -2;
        return;
      }
      if (act === 'wall-album-open') {
        park.viewAlbum = buttons[b].index;
        return;
      }
      if (act === 'wall-album-back') { park.viewAlbum = -1; return; }
      if (act === 'wall-album-prev') {
        if (park.viewAlbum > 0) park.viewAlbum -= 1;
        return;
      }
      if (act === 'wall-album-next') {
        if (park.walls && park.viewAlbum < park.walls.length - 1) park.viewAlbum += 1;
        return;
      }
      if (act === 'wall-album-page-prev') {
        if ((park.albumPage || 0) > 0) park.albumPage -= 1;
        return;
      }
      if (act === 'wall-album-page-next') {
        if ((park.albumPage || 0) < (park.albumPageCount || 1) - 1) park.albumPage += 1;
        return;
      }
    }
  }

  if (mode === 'park' || mode === 'wall') return;

  // 戳泡泡
  var g = currentGame();
  if (!g) return;
  var index = logic.hitTest(g, x, y);
  if (index < 0) return;
  var bubble = g.bubbles[index];

  // 闯关规则：戳击前判定（避雷炸弹）
  if (mode === 'play' && stageState.rule.beforePop) {
    var f = stageState.rule.beforePop(bubble, now);
    if (f === 'fail') {
      stageState.status = 'failed';
      onStageFailed();
      return;
    }
    if (f === 'ignore') return;
  }
  if (mode === 'play' && stageState.rule.onTap) stageState.rule.onTap(now);

  var popOpts = {
    originX: bubble.x, originY: bubble.y, stagger: config.bubble.chainStagger
  };
  var result = (mode === 'play' && stageState.rule.localPop)
    ? logic.popCluster(g, index, now, popOpts)
    : logic.popColor(g, bubble.colorId, now, popOpts);
  if (!result || result.count === 0) return;

  var rare = logic.specialFromPop(result.bubbles);
  if (rare.gifts) {
    record.stickers = (record.stickers || 0) + rare.gifts;
    platform.setStorage(config.storage.record, record);
    skinTip = { text: '贴纸 +' + rare.gifts, born: now, duration: 1400 };
  }
  if (rare.gold) {
    slowUntil = now + ((config.rare && config.rare.slowMs) || 1600);
    skinTip = { text: '金泡泡！慢动作', born: now, duration: 1400 };
  }

  platform.vibrateShort();
  platform.playPop();
  result.bubbles.forEach(function (bb, i) { spawnBurst(bb, now + i * config.bubble.chainStagger); });

  if (result.count > g.maxCombo) g.maxCombo = result.count;
  if (result.count > 1) {
    combos.push({ x: bubble.x, y: bubble.y, combo: result.count, born: now, duration: 900 });
    platform.playCombo(result.count);
  }

  if (mode === 'play') {
    stageState.rule.onPop(result, now);
  } else {
    record.relaxPopped += result.count;
    platform.setStorage(config.storage.record, record);
  }

  // 励志弹句
  var fresh = logic.maybeQuote(now, lastQuoteAt, config);
  if (fresh) { quote = fresh; lastQuoteAt = now; }

}

function prune(list, now) {
  return list.filter(function (item) { return now - item.born < item.duration; });
}

function update(now, dt) {
  if (rewardFx && now - rewardFx.born >= rewardFx.duration) {
    rewardFx = null;
    modal = pendingModal;
    pendingModal = null;
  }
  if (rewardFx) return;
  if (modal) return;
  var stepDt = dt;
  if (slowUntil && now < slowUntil) stepDt = dt * ((config.rare && config.rare.slowFactor) || 0.38);
  if (screen === 'play' || screen === 'relax') {
    var ev = logic.updateStage(stageState, config, now, stepDt);
    if (screen === 'play' && stageState && stageState.game) {
      if (stageState.rule && stageState.rule.mainColor) stageState.game.mainColorOverride = stageState.rule.mainColor;
      var bomb = stageState.stage && stageState.stage.params && stageState.stage.params.bomb;
      logic.maybeMarkSpecial(stageState.game, config, now, bomb, Math.random);
    }
    if (ev === 'won') onStageWon();
    else if (ev === 'failed') onStageFailed();
    else if (ev === 'ended') onRelaxEnd();
  } else if (screen === 'endless') {
    logic.advance(endlessGame, config, now, stepDt);
  } else if (screen === 'park' && park) {
    var parkEv = parkLogic.updatePark(park, now, dt, config);
    if (park.popEvent) {
      spawnBurst({
        x: park.popEvent.x,
        y: park.popEvent.y,
        r: park.popEvent.r,
        color: colorOf(park.popEvent.colorId)
      }, now);
      platform.playPop();
      park.popEvent = null;
    }
    if (parkEv === 'ended') onParkEnd();
  }
  particles = prune(particles, now);
  ripples = prune(ripples, now);
  flashes = prune(flashes, now);
  combos = prune(combos, now);
  if (quote && now - quote.born >= quote.duration) quote = null;
  if (skinTip && now - skinTip.born >= skinTip.duration) skinTip = null;
}

var lastFrame = Date.now();
function loop() {
  var now = Date.now();
  var dt = Math.min(64, now - lastFrame);
  lastFrame = now;
  update(now, dt);
  draw(now);
  requestAnimationFrame(loop);
}

function resize() {
  sys = platform.getSystemInfo();
  canvas.width = sys.width * sys.dpr;
  canvas.height = sys.height * sys.dpr;
  if (!platform.isWx) {
    canvas.style.width = sys.width + 'px';
    canvas.style.height = sys.height + 'px';
  }
  if (stageState) stageState.game.field = playField();
  if (endlessGame) endlessGame.field = playField();
  if (mode === 'wall' && park && park.kind === 'wall') {
    var viewAlbum = park.viewAlbum;
    var albumPage = park.albumPage || 0;
    saveWall();
    refreshWall(viewAlbum, albumPage);
  }
}

function sharePayload() {
  var cleared = record.cleared || 0;
  var title = cleared > 0
    ? ('我通关了第' + cleared + '关，你能过几关？')
    : (config.share.freshTitle || config.share.title);
  return { title: title, query: 'from=game&cleared=' + cleared };
}

platform.initAds(config.ads);
platform.onPointer({ start: onPointerStart, move: onPointerMove, end: onPointerEnd });
platform.showShareMenu();
platform.onShareAppMessage(sharePayload);
platform.onShareTimeline(sharePayload);
if (platform.isWx) wx.onWindowResize(resize);
else window.addEventListener('resize', resize);

startHome();
requestAnimationFrame(loop);

module.exports = {
  getScreen: function () { return screen; },
  getMode: function () { return mode; },
  getGame: function () { return currentGame(); },
  getStageState: function () { return stageState; },
  getRecord: function () { return record; },
  getInfo: currentInfo,
  getActiveTheme: activeTheme,
  getActiveSkin: activeSkin,
  getSkinTip: function () { return skinTip; },
  getQuote: function () { return quote; },
  getModal: function () { return modal; },
  getButtons: function () { return buttons; },
  getParticles: function () { return particles; },
  getRipples: function () { return ripples; },
  getFlashes: function () { return flashes; },
  setQuote: function (q) { quote = q; if (q) lastQuoteAt = q.born; },
  getAudioStats: function () { return require('./src/audio.js').getStats(); },
  tap: onTap,
  resetGame: resetGame,
  startHome: startHome,
  startStage: startStage,
  startRelax: startRelax,
  startPark: startPark,
  startWall: startWall,
  getPark: function () { return park; },
  getRewardFx: function () { return rewardFx; },
  pointerDown: onPointerStart,
  pointerMove: onPointerMove,
  pointerUp: onPointerEnd,
  startEndless: startEndless,
  getSharePayload: sharePayload,
  step: function (now, dt) { update(now, dt === undefined ? 16 : dt); draw(now); }
};
