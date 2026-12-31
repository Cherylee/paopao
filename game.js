/**
 * 入口状态机：闯关模式。
 * home(打开首页) / play(闯关) / relax(解压关) / endless(无尽) / stages / board(排行榜) + modal(通关/失败/解压结束/升级/无尽结算)。
 * 积分决定段位（8 级泡泡等级）；无尽模式只计连爆分、不计入积分与段位；泡泡质感每局随机、整局统一。
 */
var config = require('./src/config.js');
var logic = require('./src/logic.js');
var parkLogic = require('./src/park.js');
var render = require('./src/render.js');
var platform = require('./src/platform.js');
var cloud = require('./src/cloud.js');

var screen = 'home';     // home|play|relax|endless|stages|board
var wallFromHome = false;
var mode = 'play';       // play|relax|endless（覆盖页不改）
var stageState = null;   // 当前关 {stage,rule,game,startedAt,status}
var endlessGame = null;  // 无尽模式泡泡场（score 即连爆分，不计入 record.score）
var modal = null;        // {title,lines,primary,secondary,accent}
var park = null;         // 泡泡乐园 / 泡泡墙
var rewardFx = null;     // 通关奖励演出
var pendingModal = null; // 演出结束后再弹出的关键节点弹窗
var pendingAutoNext = null; // 演出结束后自动进下一关（普通关）
var failStreak = 0;         // 同一关连续失败次数，达 3 次后给卡关锦囊，达 5 次触发道具兜底
var failStageLevel = 0;     // 记录连续失败对应的关卡
var supplyPick = null;      // 今日补给三选一视图：null | 'daily' | 'ad'
var supplyAdFailed = false; // 补给页广告拉起失败：按钮改为「重试」并给提示
var supplyFrom = 'home';    // 补给页来源：home | play | fail
var pausedModal = null;     // 打开补给/道具页时暂存的弹窗，关闭后恢复
var supplyPanelRect = null; // 补给面板区域，用于点遮罩关闭
var itemUseFrom = 'play';   // 道具使用页来源
var itemUsePanelRect = null;
var stageBoost = null;      // 本关生效的降难度道具 id
var slowUntil = 0;       // 金泡泡慢动作截止时间
var firstPopGuide = null;// 新手首爆引导 {born}
var stageGain = 0;       // 本关通关积分（结算翻倍用）
var stageDoubled = false;
var lastSeasonCheck = '';// 上次检查的月份 YYYY-MM
var pendingSeasonModal = null; // 跨月重置提示（不打断当前弹窗）
var bubbleStyle = 'classic'; // 本局泡泡质感：classic | mist | jelly
var boardTab = 'friend';     // 泡泡排行榜页签：friend | national | endless
var boardFromHome = false;   // 是否从首页打开排行榜，关闭后确定回首页
var boardFromEndless = false; // 是否从无尽界面打开无尽排行榜，关闭后回到无尽
var boardFromWall = false;   // 是否从泡泡图鉴打开图鉴排行榜，关闭后回到图鉴
var nationalRows = null;     // 全国榜数据 [{nickname,score,isSelf}]
var nationalStatus = 'idle'; // idle|loading|done|fail
var endlessRows = null;      // 无尽榜数据 [{nickname,score,isSelf}]
var endlessRankStatus = 'idle'; // idle|loading|done|fail
var boardPanelRect = null;   // 排行榜面板区域，用于点遮罩关闭
var wallManageMode = false;  // 收藏册管理模式：可逐幅隐藏
var wallShowHidden = false;  // 收藏册隐藏列表视图
var pendingDeleteIndex = -1; // 待永久删除的收藏册下标

/** 今日任务已领取后的轮换文案：每次进入闯关随机换一条，本局内稳定不闪烁，且避开上一条 */
var DAILY_ALT_LABELS = [
  '泡泡圈&积分进度', '泡泡圈&段位升级', '泡泡圈&闯关进度', '泡泡圈&攒积分', '泡泡圈&小目标',
  '泡泡圈&泡泡排行', '泡泡圈&冲榜啦', '泡泡圈&好友榜', '泡泡圈&比一比',
  '泡泡圈&有惊喜', '泡泡圈&泡泡图鉴', '泡泡圈&去拼贴', '泡泡圈&逛一逛', '泡泡圈&新关卡'
];
var dailyChipCurrent = null; // 本局展示的轮换文案
/** 今日泡泡贴纸或今日道具还有未领取的，才算「今日任务未完成」 */
function hasPendingDaily(now) {
  return logic.canClaimDaily(record, now) || logic.itemStatus(record, config, now).canClaim;
}
function rollDailyChip(now) {
  if (hasPendingDaily(now)) {
    dailyChipCurrent = null;
    return;
  }
  var pool = DAILY_ALT_LABELS;
  if (dailyChipCurrent && pool.length > 1) {
    pool = pool.filter(function (s) { return s !== dailyChipCurrent; });
  }
  dailyChipCurrent = pool[Math.floor(Math.random() * pool.length)];
}
function dailyChipLabel(now) {
  var pending = hasPendingDaily(now);
  // 红点只跟随「今日泡泡贴纸」和「今日道具」，广告道具不计入
  if (pending) {
    return { label: '泡泡圈&今日任务', ready: true, dot: true };
  }
  if (!dailyChipCurrent) rollDailyChip(now);
  return { label: dailyChipCurrent, ready: false, dot: false };
}

/** 首页副标题：未领固定引导领贴纸；已领后每次回首页随机一条关卡金句，避开上一条 */
var HOME_TAGLINE_FIXED = '今天先领泡泡贴纸，再接着拼、接着闯';
var HOME_TAGLINES = [
  '攒够6颗珊瑚红，再一口气捏爆', '红和黄分开算，别混着捏才走得快',
  '九次连爆，手稳的人先笑到最后', '紫色碰不得，稳住手就能一路绿灯',
  '攒一屏同色，三场大爆炸等着你', '限时狂飙，连爆一次能顶半屏',
  '红→黄→蓝，按节奏来比乱点更快', '不补泡只消同色，一屏清干净才爽',
  '红黄蓝各凑一盘，三色齐开最过瘾', '只有5次机会，每一击都得算准',
  '别让手停太久，连击一上手就上头', '顺序要对、紫色要躲，高手就爱这关',
  '小的别贪，只挑大颗的捏才计数', '落单不算输，凑够同色再冲锋',
  '红→蓝→绿轮着来，节奏对了就顺', '躲开紫炸弹，攒出三场痛快大爆炸',
  '下一关的玩法还没见过，去开个眼界', '通关60关的路，就从这一颗开始',
  '段位还差一点积分，捏几颗就上去了', '好友榜就在前面，再冲一把就超越'
];
var homeTaglineCurrent = null;
function rollHomeTagline(now) {
  if (logic.canClaimDaily(record, now)) {
    homeTaglineCurrent = null;
    return HOME_TAGLINE_FIXED;
  }
  var pool = HOME_TAGLINES;
  if (homeTaglineCurrent && pool.length > 1) {
    pool = pool.filter(function (s) { return s !== homeTaglineCurrent; });
  }
  homeTaglineCurrent = pool[Math.floor(Math.random() * pool.length)];
  return homeTaglineCurrent;
}
function homeTagline(now) {
  if (logic.canClaimDaily(record, now)) return HOME_TAGLINE_FIXED;
  if (!homeTaglineCurrent) return rollHomeTagline(now);
  return homeTaglineCurrent;
}

/** 每局随机一种泡泡质感，避开上一局，整局所有泡泡统一不混用 */
function rollBubbleStyle() {
  bubbleStyle = render.pickBubbleStyle(bubbleStyle);
  render.setBubbleStyle(bubbleStyle);
}

// 浏览器预览支持 preview.html?reset=1 一键清空本地存档，从零开始体验
var IS_PREVIEW = typeof location !== 'undefined' && typeof window !== 'undefined';
if (IS_PREVIEW &&
    location.search && location.search.indexOf('reset=1') >= 0) {
  try {
    window.localStorage.removeItem(config.storage.record);
    window.localStorage.removeItem(config.storage.legacy);
  } catch (err) { /* 清理失败不影响启动 */ }
}

var record = logic.normalizeRecord(platform.getStorage(config.storage.record));
if (!platform.getStorage(config.storage.record)) {
  var legacy = platform.getStorage(config.storage.legacy);
  if (legacy) {
    record = logic.normalizeRecord(legacy);
    platform.setStorage(config.storage.record, record);
  }
}

/** 统一存档入口：打时间戳、写本地缓存、节流同步云端 */
function saveRecord() {
  record.updatedAt = Date.now();
  platform.setStorage(config.storage.record, record);
  cloud.scheduleSave(record);
}

// 启动时异步拉取云端存档，按 updatedAt 合并（云端较新则覆盖本地并写回缓存）
cloud.init(platform, config);
cloud.bootstrap(record, function (merged) {
  var final = logic.mergeRecords(record, merged).record;
  record = final;
  platform.setStorage(config.storage.record, record);
});
platform.onHide(function () { cloud.flush(record); });

var HOME_IDLE_WIGGLE_MS = 12000; // 首页无操作停留多久后，泡泡形象再自行晃动一下
var HOME_IDLE_TOUCH_MS = 8000;   // 用户近期有交互时不打扰
var homeEnterAt = Date.now();    // 最近一次形象摇摆时刻：入场 / 点击形象 / 闲置自动晃动
var lastHomeTouchAt = Date.now();// 最近一次点击时刻，用于判断首页是否长时间闲置

var rankMascotImg = null; // 首页段位 Q 版形象兜底单图
var rankMascotImgs = [];  // 12 大档生灵泡专属形象，按 rank.tier 直接取用（0-based）
platform.loadImage('assets/avatars/rank-mascot.png', function (img) { rankMascotImg = img; });
for (var mi = 1; mi <= 12; mi++) {
  (function (idx) {
    platform.loadImage('assets/avatars/rank-mascot-' + idx + '.png', function (img) {
      rankMascotImgs[idx - 1] = img;
    });
  })(mi);
}

var buttons = [];
var quote = null;
var skinTip = null;
var lastQuoteAt = 0;
var particles = [];
var ripples = [];
var flashes = [];
var combos = [];

// 大连爆重震动：新手首爆之后改为「偶尔来一下」，四条件同时满足才触发，不写存档
var BIG_COMBO_MIN = 13;
var BIG_COMBO_COOLDOWN = 20000;
var BIG_COMBO_PER_RUN = 2;
var BIG_COMBO_RUN_GAP = 3; // 触发后至少间隔 3 局才允许再次出现
var bigComboRunCount = 0;
var lastBigComboAt = 0;    // 跨局保留，保证「距上次 ≥20 秒」真的跨局生效
var bigComboRunId = 0;
var lastBigComboRunId = -999;

function beginComboRun() {
  bigComboRunId++;
  bigComboRunCount = 0;
}

var sys = platform.getSystemInfo();

/** 月度赛季结算：仅上月通关 60 关时重置关卡进度，积分/段位永不重置 */
function checkSeason(now) {
  var cur = logic.monthKey(now);
  if (cur === lastSeasonCheck) return;
  lastSeasonCheck = cur;
  var res = logic.seasonCheck(record, config, now);
  if (!res.reset) return;
  persistScore();
  // 重置后旧关卡作废，回到首页，避免跨月后旧关超时弹失败窗
  if (screen === 'play' || screen === 'relax') {
    stageState = null;
    screen = 'home';
    homeEnterAt = Date.now();
  }
  var tip = {
    title: '新月开启！', accent: config.theme.star,
    lines: [
      '上月通关 60 关，本月从第 1 关重新出发',
      '段位与泡泡贴纸全保留 · 纪念徽章 ×' + res.badges + '，积分 +' + res.bonus
    ],
    primary: { label: '开始新一月', action: 'season-ok' }
  };
  if (modal || rewardFx || pendingModal || pendingAutoNext) pendingSeasonModal = tip;
  else modal = tip;
}
checkSeason(Date.now());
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

/** 首页/解压/无尽主题：跟随当前要打的关卡主题，与游戏界面保持一致，不固定某一套 */
function relaxTheme() {
  var themes = config.themes || [];
  if (!themes.length) return config.theme;
  var stage = logic.stageDef(config, record.cleared || 0);
  var idx = (((stage && stage.theme) || 0) % themes.length + themes.length) % themes.length;
  return mergeTheme(themes[idx]);
}

/** 当前生效主题：闯关用关卡主题，首页/解压/无尽跟随当前关卡主题 */
function activeTheme() {
  if (mode === 'play' && stageState) return mergeTheme(logic.themeForStage(config, stageState.stage));
  return relaxTheme();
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
    && park.stickers <= 0 && !parkLogic.wallFull(park)
    && logic.canClaimStickerAd(record, Date.now())
    && platform.canShowRewarded(config.ads);
}

function wallHint() {
  if (!park || park.kind !== 'wall') return '';
  if (park.viewAlbum === -2) {
    if (wallShowHidden) return '隐藏的作品可恢复或永久删除';
    if (wallManageMode) return '点任意一幅图鉴即可隐藏';
    return '点一张收藏，就能看完整形状';
  }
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
  firstPopGuide = null;
  stageGain = 0; stageDoubled = false;
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; rewardFx = null; pendingModal = null; pendingAutoNext = null;
  screen = 'home'; mode = 'play';
  homeEnterAt = Date.now();
  rollHomeTagline(Date.now());
  persistScore();
}

/** 拉取云端榜（national=累计积分 / endless=无尽连爆分）：先上报我的分数，再读取前 N 名；失败静默降级 */
function loadCloudRank(tab) {
  var isEndless = tab === 'endless';
  var cfg = (config.leaderboard && (isEndless ? config.leaderboard.endless : config.leaderboard.national)) || {};
  if (!cfg.enabled) {
    if (isEndless) endlessRankStatus = 'fail'; else nationalStatus = 'fail';
    return;
  }
  if (isEndless) { endlessRankStatus = 'loading'; endlessRows = null; }
  else { nationalStatus = 'loading'; nationalRows = null; }
  var myVal = isEndless ? (record.endlessBest || 0) : (record.score || 0);
  platform.cloudRankSubmit(cfg.collection, myVal, record.nickname || '泡泡玩家', function () {
    platform.cloudRankFetch(cfg.collection, cfg.limit || 30, function (err, rows) {
      if (isEndless) {
        if (err || !rows) {
          endlessRankStatus = 'fail';
          if (err) console.warn('[rank] endless fetch failed', err);
          return;
        }
        endlessRows = rows;
        endlessRankStatus = 'done';
      } else {
        if (err || !rows) {
          nationalStatus = 'fail';
          if (err) console.warn('[rank] national fetch failed', err);
          return;
        }
        nationalRows = rows;
        nationalStatus = 'done';
      }
    });
  });
}

function loadNationalRank() { loadCloudRank('national'); }
function loadEndlessRank() { loadCloudRank('endless'); }

/** 记录无尽本局连爆分，刷新历史最高连爆分；返回是否破纪录 */
function syncEndlessBest() {
  var cur = endlessGame ? Math.max(0, Math.floor(endlessGame.score || 0)) : 0;
  var prev = record.endlessBest || 0;
  if (cur > prev) {
    record.endlessBest = cur;
    saveRecord();
    return true;
  }
  return false;
}

// ============ 图鉴排行榜（泡泡图鉴悬浮球入口） ============
var albumRows = null;        // 图鉴排行榜缓存行
var albumStatus = 'idle';    // idle | loading | done | fail
var rankHelpPanelRect = null; // 等级说明面板区域，用于点遮罩关闭
var rankHelpCards = null;      // 等级说明 12 张档位卡片区域，点击反馈用
var rankHelpTip = null;        // 等级说明里点非当前档的小提示 { text, sub, card, born }
var rankHelpTipLast = -1;      // 同一档上次抽到的提示语下标，避开连续重复
var RANK_HELP_TIP_MS = 2600;
var rankHelpTiersCache = null;

/** 12 大档专属升级提示语池：点非当前档随机抽一句，避开上一句 */
var RANK_TIER_LINES = [
  ['再攒一点，嫩芽就要破土了', '从这一颗开始，慢慢长大'],
  ['解锁水灵泡，连爆会变得更顺滑', '水面一亮，手感就来了'],
  ['点亮会发光的萤火泡，夜里最亮的那颗', '微光成炬，下一档就开始闪耀'],
  ['召唤指尖起舞的小精灵', '精灵现身，连爆更从容'],
  ['让星尘落满身上，开始真正闪耀', '攒够星光，解锁璀璨星尘'],
  ['温柔月光加身，越战越稳', '清辉满身，静水流深'],
  ['把整条银河收进指尖', '星河滚烫，解锁高手之名'],
  ['极光加身，绚烂全场', '光影流转，指尖封神'],
  ['走进传说，成为全服见证的神话', '神话之名，只差这一步'],
  ['浴火重生，展开凤翼', '百鸟朝凤，独占鳌头'],
  ['青龙现世，四方震动', '龙腾四海，登顶前最后一关'],
  ['抵达没有尽头的泡泡之巅', '永恒之光，从此上不封顶']
];

/** 排行榜总开关：预览与线上都严格跟随 config.leaderboard.enabled */
function lbOn() {
  return !!(config.leaderboard && config.leaderboard.enabled);
}

/** 图鉴排行榜开关：跟随 album.enabled，不随预览强制开启 */
function albumRankOn() {
  var lb = config.leaderboard || {};
  if (!lbOn()) return false;
  return !!(lb.album && lb.album.enabled);
}

/** 拉取图鉴排行榜：先上报我的收藏数，再读取前 N 名；失败静默降级 */
function loadAlbumRank() {
  if (!albumRankOn()) { albumStatus = 'fail'; return; }
  var cfg = (config.leaderboard && config.leaderboard.album) || {};
  albumStatus = 'loading';
  albumRows = null;
  var myVal = (record.walls && record.walls.length) || 0;
  platform.cloudRankSubmit(cfg.collection, myVal, record.nickname || '泡泡玩家', function () {
    platform.cloudRankFetch(cfg.collection, cfg.limit || 30, function (err, rows) {
      if (err || !rows) {
        albumStatus = 'fail';
        if (err) console.warn('[rank] album fetch failed', err);
        return;
      }
      albumRows = rows;
      albumStatus = 'done';
    });
  });
}

/** 收藏数变化后静默上报图鉴榜 */
function syncAlbumRank() {
  var lb = config.leaderboard || {};
  if (!lb.enabled || !lb.album || !lb.album.enabled) return;
  platform.cloudRankSubmit(lb.album.collection, (record.walls && record.walls.length) || 0,
    record.nickname || '泡泡玩家', function () {});
}

/** 等级说明弹窗数据：12 大档名称 + 三个小阶门槛 */
function rankHelpTiers() {
  if (rankHelpTiersCache) return rankHelpTiersCache;
  var ranks = config.ranks || [];
  var tiers = [];
  for (var t = 0; t * 3 + 2 < ranks.length && t < 12; t++) {
    tiers.push({
      name: ranks[t * 3].name,
      mins: [ranks[t * 3].min, ranks[t * 3 + 1].min, ranks[t * 3 + 2].min]
    });
  }
  rankHelpTiersCache = tiers;
  return tiers;
}

/** 点等级说明里非当前档卡片的 tips：专属提示语随机 + 进度差额 */
function rankHelpTipFor(index) {
  var tiers = rankHelpTiers();
  var tier = tiers[index];
  if (!tier) return null;
  var mins = tier.mins || [];
  var score = record.score || 0;
  var numerals = ['Ⅰ', 'Ⅱ', 'Ⅲ'];
  var pool = RANK_TIER_LINES[index] || [];
  var pick = 0;
  if (pool.length > 1) {
    pick = Math.floor(Math.random() * pool.length);
    if (pick === rankHelpTipLast) pick = (pick + 1) % pool.length;
  }
  rankHelpTipLast = pick;

  var sub = '', tag = '', progress = 0;
  if (score >= (mins[2] || 0)) {
    tag = '已全部达成';
    sub = tier.name + ' · 三阶已全部达成';
    progress = 1;
  } else if (score >= (mins[0] || 0)) {
    var nextIdx = score >= (mins[1] || 0) ? 2 : 1;
    var nextMin = mins[nextIdx] || 0;
    tag = '再攒 ' + fmtNum(nextMin - score) + ' 分';
    sub = '已达成 · 再攒 ' + fmtNum(nextMin - score) + ' 分升 ' + numerals[nextIdx];
    progress = nextMin > mins[0] ? Math.max(0, Math.min(1, (score - mins[0]) / (nextMin - mins[0]))) : 1;
  } else {
    var firstMin = mins[0] || 0;
    tag = '还差 ' + fmtNum(firstMin - score) + ' 分';
    sub = '还差 ' + fmtNum(firstMin - score) + ' 分解锁 ' + tier.name;
    progress = firstMin > 0 ? Math.max(0, Math.min(1, score / firstMin)) : 1;
  }
  return { text: pool[pick] || tier.name, sub: sub, tag: tag, progress: progress };
}

/** 关闭泡泡排行榜：从首页打开回首页，从无尽界面打开回无尽，从图鉴打开回图鉴 */
function closeBoard() {
  boardFromHome = false;
  boardPanelRect = null;
  if (screen === 'board') {
    if (boardFromEndless) {
      boardFromEndless = false;
      screen = 'endless';
    } else if (boardFromWall) {
      boardFromWall = false;
      screen = 'wall';
    } else {
      startHome();
    }
  }
}

function startStage(cleared, itemId) {
  // 闯关线到 60 关收束：再点闯关直接进无尽刷连爆分
  if (!logic.canStartStage(cleared, config)) {
    startEndless();
    return;
  }
  platform.preloadRewarded();
  rollBubbleStyle();
  rollDailyChip(Date.now());
  stageBoost = itemId || null;
  stageState = logic.createStage(config, cleared, playField(), Math.random, Date.now(), false, stageBoost);
  endlessGame = null;
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null; park = null; rewardFx = null; pendingModal = null; pendingAutoNext = null;
  wallFromHome = false;
  stageGain = 0; stageDoubled = false;
  beginComboRun();
  firstPopGuide = record.cleared === 0 && !record.feltBigCombo ? { born: Date.now() } : null;
  lastQuoteAt = Date.now();
  // 换关重置连续失败计数；重试本关保留，达 3 次后在界面给卡关锦囊
  if (stageState.stage.level !== failStageLevel) {
    failStageLevel = stageState.stage.level;
    failStreak = 0;
  }
  screen = 'play'; mode = 'play';
}

function startRelax() {
  rollBubbleStyle();
  stageState = logic.createStage(config, record.cleared, playField(), Math.random, Date.now(), true);
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null;
  park = null;
  beginComboRun();
  screen = 'relax'; mode = 'relax';
}

function startPark(kind) {
  rollBubbleStyle();
  wallFromHome = false;
  var field = playField();
  if (kind === 'burst') park = parkLogic.createBurst(field, Date.now(), config);
  else if (kind === 'pop') park = parkLogic.createPop(field, Date.now(), config);
  else if (kind === 'drag') park = parkLogic.createDrag(field, Date.now(), config);
  else park = parkLogic.createBlow(field, Date.now(), config);
  if (park) {
    var skins = config.bubbleSkins || ['classic'];
    park.bubbleSkin = skins[Math.floor(Math.random() * skins.length)] || 'classic';
  }
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null; rewardFx = null; pendingModal = null; pendingAutoNext = null;
  screen = 'park'; mode = 'park';
}

function startWall() {
  platform.preloadRewarded();
  screen = 'wall'; mode = 'wall';
  // 先清掉上一面墙，避免用旧贴纸数算可用高度（广告按钮会与图鉴条带重叠）
  park = null;
  park = parkLogic.createWall(playField(), record, config);
  if (park) park.needAdLayout = canOfferStickerAd();
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null; pendingAutoNext = null;
  wallManageMode = false; wallShowHidden = false; pendingDeleteIndex = -1;
}

function leaveWall() {
  saveWall();
  park = null;
  wallManageMode = false; wallShowHidden = false; pendingDeleteIndex = -1;
  if (wallFromHome) startHome();
  else startStage(record.cleared);
}

function claimToday() {
  var before = logic.rankInfo(record.score, config);
  var n = logic.claimDaily(record, config, Date.now());
  if (!n) {
    skinTip = { text: '今天已经领过了，明天再来', born: Date.now(), duration: 1400 };
    return;
  }
  var after = logic.rankInfo(record.score, config);
  persistScore();
  rollDailyChip(Date.now());
  rollHomeTagline(Date.now());
  skinTip = {
    text: '泡泡贴纸 +' + n + ' · 签到积分 +' + logic.dailyScoreBonus(record, config) +
      (after.index > before.index ? ' · 升段位啦！' : ''),
    born: Date.now(),
    duration: 1800
  };
}

function supplyToast(text) {
  skinTip = { text: text, born: Date.now(), duration: 2000 };
}

/** 广告没拉起来：展示可读原因，并把原入口改成「重试」按钮，不用退出重进 */
function adFailRetry(err, retryLabel, retryAction, fallbackText) {
  var msg = err ? platform.adFailMessage(err) : (fallbackText || '广告暂时无法播放');
  skinTip = { text: msg + '，可点「重试」再看', born: Date.now(), duration: 2800 };
  if (modal && retryAction && modal.extra && modal.extra.action === retryAction) {
    modal.extra = { label: '重试' + retryLabel, action: retryAction };
  }
  supplyAdFailed = true;
}

function openSupply(from) {
  platform.preloadRewarded();
  supplyFrom = from || 'home';
  supplyPick = null;
  supplyAdFailed = false;
  pausedModal = modal;
  modal = null;
  screen = 'supply';
}

function closeSupply() {
  var from = supplyFrom;
  supplyPick = null;
  supplyPanelRect = null;
  modal = pausedModal;
  pausedModal = null;
  screen = from === 'home' ? 'home' : (from === 'fail' ? 'play' : from);
  if (from === 'home') rollHomeTagline(Date.now());
}

function openItemUse(from) {
  itemUseFrom = from || 'play';
  pausedModal = modal;
  modal = null;
  screen = 'itemuse';
}

function closeItemUse() {
  itemUsePanelRect = null;
  screen = itemUseFrom;
  modal = pausedModal;
  pausedModal = null;
}

function onSupplyAction(a, id) {
  var now = Date.now();
  if (a === 'supply-close') { closeSupply(); return; }
  if (a === 'supply-home') {
    pausedModal = null; modal = null; supplyPanelRect = null;
    if (mode === 'endless') { syncEndlessBest(); persistScore(); }
    startHome();
    return;
  }
  if (a === 'supply-back') { supplyPick = null; return; }
  if (a === 'supply-sticker') {
    var before = logic.rankInfo(record.score, config);
    var n = logic.claimDaily(record, config, now);
    if (!n) { supplyToast('今天已经领过了，明天再来'); return; }
    var after = logic.rankInfo(record.score, config);
    persistScore();
    rollDailyChip(now);
    rollHomeTagline(now);
    supplyToast('泡泡贴纸 +' + n + ' · 签到积分 +' + logic.dailyScoreBonus(record, config) +
      (after.index > before.index ? ' · 升段位啦！' : '') +
      (shareRewardStatus().canClaim ? ' · 分享还能得降难度道具' : ''));
    return;
  }
  if (a === 'supply-share') {
    doShareReward('supply');
    return;
  }
  if (a === 'supply-pick-daily') {
    if (!logic.itemStatus(record, config, now).canClaim) { supplyToast('今日道具已领，明天再来'); return; }
    supplyPick = 'daily';
    return;
  }
  if (a === 'supply-ad') {
    if (!logic.itemStatus(record, config, now).canAd) { supplyToast('今天的广告道具已解锁'); return; }
    if (!platform.canShowRewarded(config.ads)) { supplyToast('广告暂不可用'); return; }
    platform.showRewardedVideo(config.ads, function (watched, err) {
      if (!watched) {
        adFailRetry(err, '看广告', 'supply-ad', '看完广告才能解锁道具');
        return;
      }
      supplyAdFailed = false;
      supplyPick = 'ad';
    });
    return;
  }
  if (a === 'supply-choose') {
    var ok = supplyPick === 'daily'
      ? logic.claimDailyItem(record, id, config, now)
      : logic.claimAdItem(record, id, config, now);
    if (!ok) { supplyToast('本次机会已用完'); supplyPick = null; return; }
    saveRecord();
    supplyPick = null;
    var meta = (config.items && config.items.meta && config.items.meta[id]) || {};
    supplyToast('获得「' + (meta.name || '道具') + '」· 失败重启时可用它降难度');
    return;
  }
  if (a === 'item-use') {
    if (!record.items || !(record.items[id] > 0)) return;
    record.items[id] -= 1;
    saveRecord();
    pausedModal = null;
    modal = null;
    screen = 'play';
    startStage(record.cleared, id);
    var m = (config.items && config.items.meta && config.items.meta[id]) || {};
    skinTip = { text: '已使用「' + (m.name || '道具') + '」· 本关难度已降低', born: Date.now(), duration: 1800 };
    return;
  }
  if (a === 'itemuse-close') { closeItemUse(); }
}

function refreshWall(viewAlbum, albumPage) {
  // 重排期间保留提示条（贴纸提示/擦除提示），不被 startWall 清掉
  var keepTip = skinTip;
  startWall();
  skinTip = keepTip;
  if (park && typeof viewAlbum === 'number') park.viewAlbum = viewAlbum;
  if (park && typeof albumPage === 'number') park.albumPage = albumPage;
}

function syncWallLayout() {
  if (!park || park.kind !== 'wall' || park.viewAlbum !== -1) return;
  var needAd = canOfferStickerAd();
  var want = playField();
  var sizeChanged = !park.field || Math.abs(park.field.h - want.h) > 0.5 || Math.abs(park.field.w - want.w) > 0.5;
  if (!!park.needAdLayout === !!needAd && !sizeChanged) return;
  saveWall();
  refreshWall(-1);
}

function saveWall() {
  if (!park || park.kind !== 'wall') return;
  record.stickers = park.stickers;
  record.wall = park.placed.slice();
  record.walls = (park.walls || []).map(function (entry) {
    return {
      name: entry.name || '',
      hidden: !!entry.hidden,
      placed: (entry.placed || []).slice()
    };
  });
  record.paintColor = park.paintColor || 'blue';
  record.freeName = park.freeName || '自由拼';
  record.selectedShape = park.selectedShape;
  saveRecord();
}

function clearCurrentWall() {
  if (!parkLogic.clearWall(park)) return;
  saveWall();
  syncWallLayout();
  skinTip = { text: '墙已清空，泡泡贴纸都收回来了', born: Date.now(), duration: 1600 };
}

function archiveCurrentWall() {
  if (!park || !park.placed.length) {
    skinTip = { text: '先拼一个形状，再点收藏', born: Date.now(), duration: 1600 };
    return;
  }
  // 收藏后画板清空且不再修改，先明确告知，避免误点后无法挽回
  modal = {
    title: '确定收藏这幅作品？',
    lines: [
      '收藏后就不能再修改，泡泡贴纸也不会退回',
      (park.walls && park.walls.length >= 20)
        ? '收藏册已满，最早一张会被替换' : '不喜欢的话，可以先点「清空」重拼'
    ],
    primary: { label: '确定收藏', action: 'wall-archive-confirm' },
    secondary: { label: '再改改', action: 'wall-archive-cancel' }
  };
}

function confirmArchiveWall() {
  if (!park || !park.placed.length) return;
  var replacing = park.walls && park.walls.length >= 20;
  if (!parkLogic.archiveWall(park)) return;
  saveWall();
  syncAlbumRank(); // 收藏数变化后静默上报图鉴排行榜
  wallManageMode = false;
  wallShowHidden = false;
  var pageSize = render.albumPageSize(park.field);
  var lastPage = Math.max(0, Math.ceil((park.walls.length || 1) / pageSize) - 1);
  refreshWall(-2, lastPage);
  var wallShare = shareRewardLabel();
  modal = {
    title: '拼好啦！', accent: config.theme.star,
    lines: [
      replacing ? '收藏册满了，最早一张已替换' : '已收进收藏册，共 ' + park.walls.length + ' 幅',
      wallShare ? '分享给好友，还能领降难度道具' : '继续拼下一幅吧'
    ],
    share: wallShare ? { label: wallShare, shortLabel: '分享得道具', action: 'share-reward', source: 'wall' } : null,
    primary: { label: '继续', action: 'wall-archive-done' },
    secondary: null
  };
}

/** 隐藏列表里的永久删除：不可恢复，删完刷新分页 */
function confirmDeleteWallEntry() {
  if (!park || pendingDeleteIndex < 0) return;
  if (parkLogic.deleteWallEntry(park, pendingDeleteIndex)) {
    saveWall();
    park.albumPage = 0;
    var remain = (park.walls || []).filter(function (e) { return parkLogic.wallEntryHidden(e); }).length;
    skinTip = {
      text: remain ? ('已永久删除，无法恢复 · 隐藏列表还剩 ' + remain + ' 幅') : '已永久删除，无法恢复',
      born: Date.now(),
      duration: 2000
    };
  }
  pendingDeleteIndex = -1;
}

/** 浏览器预览自绘命名弹窗：内嵌预览面板会静默拦截 window.prompt，不能依赖原生输入框 */
function browserNameDialog(initial, apply) {
  var doc = (typeof document !== 'undefined') ? document : null;
  if (!doc || !doc.body || !doc.createElement) return false;
  var mask = doc.createElement('div');
  mask.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:99999;' +
    'background:rgba(30,40,55,0.45);display:flex;align-items:center;justify-content:center;padding:24px;';
  var card = doc.createElement('div');
  card.style.cssText = 'width:100%;max-width:300px;background:#fff;border-radius:18px;padding:20px;' +
    'box-shadow:0 12px 36px rgba(30,40,55,0.2);font-family:sans-serif;';
  var title = doc.createElement('div');
  title.textContent = '给自由拼起个名字';
  title.style.cssText = 'font-size:16px;font-weight:700;color:#2c3a4d;margin-bottom:12px;text-align:center;';
  var input = doc.createElement('input');
  input.type = 'text';
  input.value = initial || '';
  input.placeholder = '最多 4 个字，留空恢复默认';
  input.maxLength = 4;
  input.style.cssText = 'width:100%;box-sizing:border-box;border:1px solid #cddbe9;border-radius:10px;' +
    'padding:10px 12px;font-size:15px;outline:none;';
  var row = doc.createElement('div');
  row.style.cssText = 'display:flex;gap:10px;margin-top:16px;';
  function makeBtn(label, primary, onClick) {
    var el = doc.createElement('button');
    el.textContent = label;
    el.style.cssText = 'flex:1;border:0;border-radius:10px;padding:10px;font-size:14px;font-weight:600;' +
      'cursor:pointer;background:' + (primary ? '#5AA9E6' : '#eef3f8') + ';color:' +
      (primary ? '#fff' : '#5a6b80') + ';';
    el.onclick = onClick;
    return el;
  }
  function close() { if (mask.parentNode) mask.parentNode.removeChild(mask); }
  row.appendChild(makeBtn('取消', false, close));
  row.appendChild(makeBtn('确定', true, function () { close(); apply(input.value); }));
  card.appendChild(title); card.appendChild(input); card.appendChild(row);
  mask.appendChild(card);
  mask.onclick = function (e) { if (e.target === mask) close(); };
  doc.body.appendChild(mask);
  if (typeof setTimeout === 'function') {
    setTimeout(function () { try { input.focus(); } catch (e) {} }, 0);
  }
  return true;
}

/** 自由拼：给当前作品起个名字，随存档与收藏册一起保存 */
function askFreeName() {
  if (!park || park.kind !== 'wall') return;
  var current = park.freeName || '自由拼';
  var placeholder = current === '自由拼' ? '' : current;
  function apply(raw) {
    if (raw === null || raw === undefined) return;
    var name = String(raw).replace(/\s+/g, '').slice(0, 4) || '自由拼';
    park.freeName = name;
    saveWall();
    skinTip = { text: '作品已命名为「' + name + '」', born: Date.now(), duration: 1600 };
  }
  if (typeof wx !== 'undefined' && wx && wx.showModal &&
    (!wx.canIUse || wx.canIUse('showModal.object.editable'))) {
    wx.showModal({
      title: '给自由拼起个名字',
      editable: true,
      placeholderText: '最多 4 个字',
      content: placeholder,
      success: function (res) { if (res && res.confirm) apply(res.content); }
    });
  } else if (browserNameDialog(placeholder, apply)) {
    // 浏览器预览已弹出自绘输入框
  } else if (typeof window !== 'undefined' && typeof window.prompt === 'function') {
    apply(window.prompt('给这幅自由拼起个名字（最多 4 个字，留空恢复默认）', placeholder));
  } else {
    skinTip = { text: '微信里点命名可自己起名字', born: Date.now(), duration: 1600 };
  }
}

function colorOf(id) {
  return logic.colorDef(config, id);
}

function startEndless() {
  platform.preloadRewarded();
  rollBubbleStyle();
  endlessGame = logic.createGame(config, playField(), Math.random, Date.now(), { speed: 1, mainColor: null });
  particles = []; ripples = []; flashes = []; combos = [];
  quote = null; modal = null; skinTip = null; pendingAutoNext = null;
  beginComboRun();
  screen = 'endless'; mode = 'endless';
}

/** 离开无尽模式：只结算连爆分（不计入积分/段位），同步最高连爆分到无尽榜 */
function leaveEndlessSummary(primaryAction, primaryLabel, secondaryAction, secondaryLabel) {
  var fresh = syncEndlessBest();
  persistScore();
  var ec = (config.leaderboard && config.leaderboard.endless) || {};
  if (ec.enabled && record.endlessBest > 0) {
    platform.cloudRankSubmit(ec.collection, record.endlessBest, record.nickname || '泡泡玩家', function () {});
  }
  modal = {
    title: '无尽结算', accent: config.theme.star,
    lines: ['本局连爆分 ' + fmtNum(endlessGame ? endlessGame.score : 0) + ' · 戳破 ' + (endlessGame ? endlessGame.popped : 0) + ' 个',
      fresh ? '刷新最高连爆分纪录 ' + fmtNum(record.endlessBest) + '！' : '历史最高连爆分 ' + fmtNum(record.endlessBest || 0)],
    extra: null,
    primary: { label: primaryLabel, action: primaryAction },
    secondary: secondaryLabel ? { label: secondaryLabel, action: secondaryAction } : null
  };
}

function fmtNum(n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  if (n >= 10000) return (n / 10000 % 1 === 0 ? n / 10000 : (n / 10000).toFixed(1)) + '万';
  return String(n);
}

/** 积分落库 + 上报到好友排行榜（排行榜关闭时不发起任何上报） */
function persistScore() {
  saveRecord();
  var lb = config.leaderboard || {};
  if (lb.enabled && lb.key) {
    platform.setUserScore(lb.key, record.score || 0);
    platform.postRankScore(lb.dir, lb.key, record.score || 0);
  }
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

/** 下一局钩子文案：一句话勾起玩家打下一关的欲望 */
function nextHook(rule) {
  var hooks = {
    clearColor: '下一关凑色大战，手快有手慢无！',
    dualColor: '下一关双色同时凑，脑子手一起动！',
    chainTimes: '下一关连爆加倍，爽感翻倍！',
    avoidColor: '下一关有炸弹出没，敢不敢来？',
    bigChain: '下一关要爆更大的，屏住呼吸！',
    speed: '下一关限时冲刺，看你能戳多快！',
    orderColor: '下一关走顺序，点错重退一步！',
    clearScreen: '下一关不补泡，一发全清的爽感！',
    triColor: '下一关三色齐收，走位要骚！',
    precise: '下一关只有几次机会，一击必中！',
    keepChain: '下一关连击不能断，心跳加速！',
    avoidOrder: '下一关边排雷边连爆，来挑战！',
    bigBubble: '下一关只吃大泡，眼光要毒！',
    mustChain: '下一关连爆冲锋，一口气冲到底！',
    switchTarget: '下一关换色收集，节奏越打越顺！',
    bombBig: '下一关大爆避开炸弹，刺激加倍！'
  };
  return hooks[rule] || '下一关更有意思，马上开始！';
}

/** 卡关锦囊：同一关连续失败 3 次后，按当前规则给一句真正能用的打法提示 */
var STUCK_TIPS = {
  clearColor: '等红泡攒够一次连爆再戳',
  dualColor: '红和黄分开凑，别混着点',
  chainTimes: '先数够同色数量再下指',
  avoidColor: '避开紫色，攒够同色连爆再戳',
  bigChain: '耐心攒大坨同色，一次爆开',
  speed: '别挑色，见同色就连着戳',
  orderColor: '按红→黄→蓝，点错会退步',
  clearScreen: '从边缘同色开始，别断链',
  triColor: '哪色多先收哪色，别平均',
  precise: '机会有限，凑满绿再出手',
  keepChain: '别停手，隔一会儿就戳同色',
  avoidOrder: '先躲紫色，再按红→黄→蓝',
  bigBubble: '只点大颗红泡，小颗不算',
  mustChain: '落单不点，攒够同色再连爆',
  switchTarget: '跟着当前多出的颜色走',
  bombBig: '紫色别碰，攒够大坨再爆'
};
function stuckTip(rule) {
  return STUCK_TIPS[rule] || '稳住节奏，先凑同色连爆';
}

function onStageWon() {
  // 先记下本关连续失败次数，再清零：连栽好几次终于过关时给逆袭分享引导
  var comebackFails = failStreak;
  failStreak = 0; failStageLevel = 0;
  record.cleared++;
  var stage = stageState.stage;
  var newCleared = record.cleared;
  var total = (config.endgame && config.endgame.totalLevels) || 0; // 0 = 无限关卡
  var gain = logic.stageClearScore(config);
  var rankUp = logic.addScore(record, gain, config);
  stageGain = gain;
  stageDoubled = false;
  // 星级评价：按剩余时间 + 连爆数给 1~3 星，取最高星存档
  var starRes = logic.stageStars({ rule: stageState.rule, startedAt: stageState.startedAt, now: Date.now(), game: stageState.game }, config);
  if (!record.stars) record.stars = {};
  record.stars[stage.level] = Math.max(record.stars[stage.level] || 0, starRes.stars);
  // 转生：通关满一章且集星达标才触发；满章后检查是否满足转生门槛
  var rebirthTrigger = false;
  var rebirthInfo = null;
  var chapterSize = (config.endgame && config.endgame.chapterSize) || 60;
  if (newCleared % chapterSize === 0) {
    var chIdx = newCleared / chapterSize - 1; // 刚完成的是第 chIdx 章（0-based）
    var goal = logic.rebirthStarGoal(record.rebirth || 0, config);
    var sum = logic.chapterStarSum(record, chIdx, config);
    if (sum >= goal) {
      rebirthTrigger = true;
      record.rebirth = (record.rebirth || 0) + 1;
      rebirthInfo = logic.rebirthReward(record.rebirth, config);
      // 转生奖励：永久积分加成按比例额外发积分（计入累计，但不触发翻倍/升段弹窗叠加）
      if (rebirthInfo.bonus > 0) {
        var bonusScore = Math.max(0, Math.floor(record.score * rebirthInfo.bonus));
        if (bonusScore > 0) logic.addScore(record, bonusScore, config);
      }
    }
  }
  saveRecord();

  var firstEndless = logic.endlessUnlocked(config, newCleared) && newCleared === config.endless.unlockAt;
  var finale = total > 0 && newCleared === total; // 无限关卡无 finale
  if (finale) record.clearedMonth = logic.monthKey(Date.now());
  var kind = logic.parkKind(newCleared);
  var nextStage = logic.stageDef(config, newCleared);
  var hook = nextHook(nextStage.rule);
  // 积分翻倍入口随机出现且不频繁；升段位弹窗优先庆祝，不与广告叠加
  var offerDouble = !rankUp.up && !rebirthTrigger && platform.canShowRewarded(config.ads)
    && logic.shouldOfferDouble(record, newCleared, config, Math.random);
  if (offerDouble) record.lastDoubleOffer = newCleared;
  // 分层触发：普通关自动进下一关＋顶部轻提示；关键节点与「连败逆袭」才弹窗打断
  var comebackGoal = (config.share && config.share.comebackFails) || 3;
  var comeback = comebackFails >= comebackGoal;
  var keyMoment = finale || firstEndless || !!kind || rankUp.up || offerDouble || rebirthTrigger || comeback;
  var nextModal = null;
  if (keyMoment) {
    if (finale) {
      nextModal = {
        title: '闯关通关！', accent: config.theme.star,
        lines: [total + ' 关全部通关，你是泡泡传奇！', '积分 +' + gain + ' · 首页「无尽模式」入口已开启'],
        primary: { label: '看关卡进度', action: 'stages' },
        secondary: null
      };
    } else if (rebirthTrigger) {
      nextModal = {
        title: '转生成功 · ' + rebirthInfo.title, accent: config.theme.star,
        lines: ['通关第 ' + newCleared + ' 关 · 开启第 ' + (record.rebirth + 1) + ' 章',
          '获得专属皮肤「' + rebirthInfo.skin + '」· 积分加成 +' + rebirthInfo.bonusPct + '%'],
        primary: { label: '继续闯关', action: 'next' },
        secondary: null
      };
    } else if (firstEndless) {
      nextModal = {
        title: '解锁无尽模式！', accent: config.theme.star,
        lines: ['已通关 ' + config.endless.unlockAt + ' 关', '首页「今日泡泡贴纸」卡新增无尽入口 · 只计连爆分'],
        primary: { label: '继续闯关', action: 'next' },
        secondary: null
      };
    } else if (rankUp.up) {
      nextModal = {
        title: '升段位 · ' + rankUp.rank.name, accent: rankUp.rank.badge,
        lines: [rankUp.rank.line, '积分 ' + rankUp.rank.score + (rankUp.rank.next ? ' · 再攒 ' + rankUp.rank.toNext + ' 分升 ' + rankUp.rank.next : '')],
        primary: { label: '继续', action: kind ? 'park' : 'next' },
        secondary: null
      };
    } else if (comeback) {
      nextModal = {
        title: '终于过了！', accent: config.theme.star,
        lines: ['连着失败 ' + comebackFails + ' 次，这关还是被你捏下来了',
          '分享给好友领降难度道具，下次卡关不慌'],
        primary: { label: kind ? '进入乐园' : '下一关', action: kind ? 'park' : 'next' },
        secondary: null
      };
    } else {
      var starStr = '';
      for (var si = 0; si < 3; si++) starStr += (si < starRes.stars ? '★' : '☆');
      nextModal = {
        title: '第 ' + stage.level + ' 关通关！', accent: config.theme.star,
        lines: [starStr + '  积分 +' + gain, hook],
        primary: { label: kind ? '进入乐园' : '下一关', action: kind ? 'park' : 'next' },
        secondary: null
      };
    }
    if (offerDouble) nextModal.extra = { label: '看广告 积分翻倍', action: 'double-score' };
    // 分享引导只在关键节点/连败逆袭通关时出现，普通关不打断
    var clrShare = shareRewardLabel();
    if (clrShare && (comeback || keyMoment)) {
      nextModal.share = {
        label: clrShare, shortLabel: '分享得道具', action: 'share-reward',
        source: comeback ? 'comeback' : 'clear', fails: comebackFails
      };
    }
  }
  var skinName = '';
  if (newCleared <= (config.themes || []).length && config.themes[newCleared - 1]) {
    skinName = config.themes[newCleared - 1].name;
  }
  rewardFx = {
    born: Date.now(),
    duration: keyMoment ? (config.rewardFxKeyMs || 1500) : (config.rewardFxMs || 2400),
    // 普通关只在中间弹一句话带动下一关；关键节点仍显示通关/新主题，由弹窗承接后续
    hookOnly: !keyMoment,
    title: '通关！',
    sub: keyMoment ? (skinName ? ('新主题 · ' + skinName) : ('积分 +' + gain)) : hook,
    colors: config.colors
  };
  pendingModal = nextModal;
  pendingAutoNext = keyMoment ? null : true;
  modal = null;
  persistScore();
}

function onStageFailed() {
  var stage = stageState.stage;
  // 同一次失败弹窗可能被重复打开，按 stageState.failCounted 防重入
  if (stageState && !stageState.failCounted) {
    stageState.failCounted = true;
    if (failStageLevel === stage.level) failStreak++;
    else { failStageLevel = stage.level; failStreak = 1; }
  }
  var now = Date.now();
  platform.preloadRewarded();
  var canRevive = platform.canOfferRevive(config.ads) && stageState && !stageState.revived;
  var itemSt = logic.itemStatus(record, config, now);
  var failGoal = Math.max(2, Number(config.items && config.items.failUnlock) || 5);
  var lines = canRevive
    ? ['第 ' + stage.level + ' 关 · ' + stage.name, '重试会清空本关进度，看广告可保留进度']
    : ['第 ' + stage.level + ' 关 · ' + stage.name, '重试会清空本关进度，再来一次'];
  if (failStreak >= 3) lines.push('底部「卡关锦囊」已更新，照着打更稳');
  // 同关连续失败达阈值：首次直接送应急道具并提醒明天主动领；之后没道具时持续引导去领
  var todayKey = logic.dayKey(now);
  var gift = null;
  if (failStreak >= failGoal && record.emergencyDate !== todayKey) {
    gift = logic.grantEmergencyItem(record, config, now);
    record.emergencyDate = todayKey;
    saveRecord();
    itemSt = logic.itemStatus(record, config, now);
  }
  if (gift) {
    var gName = (config.items && config.items.meta && config.items.meta[gift]
      && config.items.meta[gift].name) || '道具';
    lines.push('已送 1 个「' + gName + '」帮你过这关，明天记得自己来领哦');
  } else if (failStreak >= failGoal && itemSt.total === 0) {
    lines.push('连着卡住啦，去「今日补给」领个道具帮一把');
  }
  var primary = null;
  if (itemSt.total > 0) primary = { label: '用道具降难度', action: 'itemuse' };
  else if (failStreak >= failGoal) primary = { label: '去今日补给领道具', action: 'supply-guide' };
  modal = {
    title: '差一点！', accent: config.theme.fail,
    lines: lines,
    extra: canRevive ? { label: '看广告复活', action: 'revive' } : null,
    primary: primary,
    secondary: { label: '重试本关', action: 'retry' }
  };
}

function reviveCurrentStage() {
  if (!stageState || stageState.revived) return;
  platform.showRewardedVideo(config.ads, function (watched, err) {
    if (!watched) {
      onStageFailed();
      adFailRetry(err, '看广告复活', 'revive', '看完广告才能复活');
      return;
    }
    if (!logic.reviveStage(stageState, Date.now(), config.ads && config.ads.reviveBonusMs)) {
      onStageFailed();
      return;
    }
    modal = null;
    if (stageState) stageState.failCounted = false; // 复活后再次失败算新的一次
    skinTip = { text: '复活成功，继续本关', born: Date.now(), duration: 1400 };
  });
}

function watchStickerAd() {
  if (!canOfferStickerAd()) return;
  platform.showRewardedVideo(config.ads, function (watched, err) {
    if (!watched) {
      adFailRetry(err, '看广告领贴纸', null, '看完广告才能领泡泡贴纸');
      return;
    }
    if (!park || park.kind !== 'wall') return;
    supplyAdFailed = false;
    var n = Math.max(1, Math.round((config.ads && config.ads.stickerReward) || 3));
    if (!logic.markStickerAdClaimed(record, Date.now())) return;
    var grant = logic.grantStickers(record, n, config);
    park.stickers += grant.added;
    saveWall();
    saveRecord();
    refreshWall(-1);
    skinTip = grant.overflowScore > 0
      ? { text: '泡泡贴纸已满，折成积分 +' + grant.overflowScore, born: Date.now(), duration: 1800 }
      : { text: '泡泡贴纸 +' + grant.added, born: Date.now(), duration: 1400 };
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
    lines: ['轻松一下，还可以去泡泡图鉴拼贴'],
    primary: { label: '去泡泡图鉴', action: 'wall' },
    secondary: { label: '继续闯关', action: 'next' }
  };
}

function handleModalAction(action, data) {
  if (action === 'share-reward') {
    doShareReward((data && data.source) || (modal && modal.share && modal.share.source) || 'menu',
      { fails: (data && data.fails) || (modal && modal.share && modal.share.fails) });
    return;
  }
  if (action === 'wall-archive-done') {
    modal = null;
    return;
  }
  if (action === 'revive') {
    reviveCurrentStage();
    return;
  }
  if (action === 'itemuse') {
    openItemUse('fail');
    return;
  }
  if (action === 'supply-guide') {
    openSupply('fail');
    return;
  }
  if (action === 'double-score') {
    doubleStageScore();
    return;
  }
  if (action === 'wall-archive-confirm') {
    modal = null;
    confirmArchiveWall();
    return;
  }
  if (action === 'wall-delete-confirm') {
    modal = null;
    confirmDeleteWallEntry();
    return;
  }
  modal = null;
  if (action === 'next') {
    saveWall();
    park = null;
    startStage(record.cleared);
  } else if (action === 'retry') {
    // 重试本关：进度清零重来（不看广告的正常路径）
    startStage(record.cleared);
  } else if (action === 'relax') startRelax();
  else if (action === 'park') startPark(logic.parkKind(record.cleared) || 'blow');
  else if (action === 'wall') { wallFromHome = false; startWall(); }
  else if (action === 'back-endless') { screen = 'endless'; }
  else if (action === 'home') startHome();
  else if (action === 'stages') { screen = 'stages'; }
  // season-ok：仅关闭新月提示，留在当前页面
}

/** 通关结算积分翻倍：玩家主动点、有实际收益的激励视频触点 */
function doubleStageScore() {
  if (stageDoubled || stageGain <= 0) return;
  platform.showRewardedVideo(config.ads, function (watched, err) {
    if (!watched) {
      adFailRetry(err, '看广告 积分翻倍', 'double-score', '看完广告才能翻倍');
      return;
    }
    var rankUp = logic.addScore(record, stageGain, config);
    stageDoubled = true;
    persistScore();
    if (modal) {
      modal.lines[0] = '积分 +' + (stageGain * 2) + '（已翻倍）';
      modal.extra = null;
      if (rankUp.up) {
        modal.title = '升段位 · ' + rankUp.rank.name;
        modal.accent = rankUp.rank.badge;
        modal.lines = [rankUp.rank.line, '积分 ' + rankUp.rank.score];
        modal.primary = { label: '继续', action: 'next' };
      }
    }
    skinTip = { text: '积分 +' + stageGain + '，翻倍成功！', born: Date.now(), duration: 1600 };
  });
}

// ============ HUD 数据 ============

function buildStageHud(now) {
  if (!stageState) return { mode: 'stage' };
  var h = stageState.rule.hud(stageState.game, now);
  var rk = logic.rankInfo(record.score, config);
  var chip = dailyChipLabel(now);
  return {
    mode: 'stage', level: stageState.stage.level, stageName: stageState.stage.name,
    goals: h.goals || null,
    target: h.target, progress: h.progress, ratio: h.ratio, chips: h.chips || null,
    timeLeft: logic.timeLeft(stageState, now),
    score: record.score || 0,
    rankLabel: rk.name,
    dailyLabel: chip.label,
    dailyReady: chip.ready,
    dailyDot: chip.dot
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
    ratio: Math.max(0, Math.min(1, ratio))
  };
}

function buildWallHud() {
  var albumCount = park && park.walls ? park.walls.length : ((record.walls && record.walls.length) || 0);
  var stickers = park ? park.stickers : (record.stickers || 0);
  // 图鉴榜按钮只出现在拼图主视图（viewAlbum === -1），并入顶部三栏信息条末尾
  if (park) park.showAlbumFab = albumRankOn() && park.viewAlbum === -1;
  var stats;
  if (park && park.viewAlbum === -1) {
    var cur = parkLogic.currentShape(park);
    var free = !!(cur && cur.free);
    stats = [
      { label: '剩余泡泡贴纸', value: String(stickers) },
      { label: '当前形状', value: cur ? (free ? '自由拼' : cur.name) : '爱心' },
      { label: '拼贴进度', value: free
        ? ('已贴 ' + (park.placed ? park.placed.length : 0) + ' 个 · 随心拼')
        : ((park.placed ? park.placed.length : 0) + '/' + (cur ? cur.need : 40)) }
    ];
  } else if (park && park.viewAlbum >= 0) {
    stats = [
      { label: '剩余泡泡贴纸', value: String(stickers) },
      { label: '收藏册', value: albumCount + ' 张' },
      { label: '当前', value: (park.viewAlbum + 1) + '/' + Math.max(1, albumCount) }
    ];
  } else {
    var visible = (park && park.walls ? park.walls : []).filter(function (e) {
      return parkLogic.wallEntryHidden(e) === wallShowHidden;
    }).length;
    stats = [
      { label: '剩余泡泡贴纸', value: String(stickers) },
      { label: wallShowHidden ? '隐藏列表' : (wallManageMode ? '收藏册管理' : '已收藏'),
        value: (wallShowHidden || wallManageMode ? visible : albumCount) + ' 张' },
      { label: '当前页', value: ((park && park.albumPage) || 0) + 1 + '/' + ((park && park.albumPageCount) || 1) }
    ];
  }
  return {
    mode: 'wall',
    stickers: stickers,
    stickerAd: canOfferStickerAd(),
    wallHint: wallHint(),
    wallStats: stats,
    viewAlbum: park ? park.viewAlbum : -1,
    albumCount: albumCount,
    // 图鉴榜按钮：拼贴进度后的显眼胶囊
    albumRankOn: albumRankOn(),
    sample: (park && park.viewAlbum === -1 && park.sample && park.sample.h >= 96) ? park.sample : null
  };
}

function buildEndlessHud() {
  var lb = config.leaderboard || {};
  return {
    mode: 'endless',
    score: endlessGame ? endlessGame.score : 0,
    popped: endlessGame ? endlessGame.popped : 0,
    maxCombo: endlessGame ? endlessGame.maxCombo : 0,
    // 排行榜开启时在「最高连爆」后显示无尽榜按钮
    endlessRankOn: lbOn() && (!!lb.endless && lb.endless.enabled !== false)
  };
}

// ============ 渲染 ============

function draw(now) {
  var theme = activeTheme();
  var homeBackdrop = screen === 'home' || (screen === 'supply' && supplyFrom === 'home');
  ctx.save();
  ctx.scale(sys.dpr, sys.dpr);
  render.drawBackground(ctx, sys.width, sys.height, theme, now);
  buttons = [];

  if (homeBackdrop) {
    var homeInfo = logic.homeStatus(record, config, now);
    homeInfo.tagline = homeTagline(now);
    homeInfo.highlightWall = record.cleared === 0 && !record.visitedWall;
    homeInfo.mascotImg = rankMascotImg;
    homeInfo.mascotImgs = rankMascotImgs;
    homeInfo.homeEnterAt = homeEnterAt;
    homeInfo.endlessOn = logic.endlessUnlocked(config, record.cleared);
    homeInfo.endlessBest = record.endlessBest || 0;
    homeInfo.endlessLine = '连爆分 ' + fmtNum(record.endlessBest || 0) + ' · 无限戳不限时';
    var home = render.drawHome(
      ctx, sys.width, sys.height, theme,
      homeInfo,
      sys.safeTop, sys.safeBottom, sys.menuButton, now
    );
    (home.buttons || []).forEach(function (b) { buttons.push(b); });
    // 不提前 return：让首页弹窗（新月重置提示等）也能走末尾统一的 drawModal
  }

  // 首页不叠任何游戏内 HUD / 泡泡 / 提示，避免倒计时、关卡标题压在段位卡片上
  if (!homeBackdrop) {
    if (mode === 'park' && park) {
      var parkSkin = park.bubbleSkin || 'classic';
      if (park.kind === 'burst') render.drawBurstPark(ctx, park, theme, now, colorOf, parkSkin);
      else if (park.kind === 'pop') render.drawPopPark(ctx, park, theme, now, colorOf, parkSkin);
      else if (park.kind === 'drag') render.drawDragPark(ctx, park, theme, now, colorOf, parkSkin);
      else render.drawBlowPark(ctx, park, theme, now, colorOf, parkSkin);
      render.drawFlashes(ctx, flashes, theme, now);
      render.drawRipples(ctx, ripples, theme, now);
      render.drawParticles(ctx, particles, theme, now);
    } else if (mode === 'wall' && park) {
      if (park.viewAlbum === -2) {
        var album = render.drawAlbum(ctx, park, theme, now, colorOf,
          { manage: wallManageMode, hidden: wallShowHidden });
        (album.thumbs || []).forEach(function (thumb) {
          if (thumb.hideRect) {
            // 管理模式：点整幅图鉴直接隐藏，不再打开查看
            buttons.push({ rect: thumb.rect, action: 'wall-hide', index: thumb.index });
          } else {
            if (thumb.restoreRect) buttons.push({ rect: thumb.restoreRect, action: 'wall-restore', index: thumb.index });
            if (thumb.deleteRect) buttons.push({ rect: thumb.deleteRect, action: 'wall-delete', index: thumb.index });
            if (!wallShowHidden) buttons.push({ rect: thumb.rect, action: 'wall-album-open', index: thumb.index });
          }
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
            placed: parkLogic.wallEntryPlaced(park.walls[park.viewAlbum]).slice(),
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
        if (wallInfo && wallInfo.nameButton) {
          buttons.push({ rect: wallInfo.nameButton, action: 'wall-name' });
        }
      }
    }

    // 泡泡（闯关/无尽同款泡泡场，外形随本局随机）
    var g = currentGame();
    if (g && mode !== 'park' && mode !== 'wall') {
      var bubbleSkin = g.bubbleSkin || 'classic';
      g.bubbles.forEach(function (b) {
        if (b.state !== logic.states.popping) render.drawBubble(ctx, b, theme, now, config.bubble.popAnimDuration, bubbleSkin);
      });
      g.bubbles.forEach(function (b) {
        if (b.state === logic.states.popping) render.drawBubble(ctx, b, theme, now, config.bubble.popAnimDuration, bubbleSkin);
      });
      render.drawFlashes(ctx, flashes, theme, now);
      render.drawRipples(ctx, ripples, theme, now);
      render.drawParticles(ctx, particles, theme, now);
      render.drawCombos(ctx, combos, theme, now, { noScore: mode === 'endless' });
    }

    // HUD
    var hudInfo = mode === 'play' ? buildStageHud(now)
      : (mode === 'relax' ? buildRelaxHud(now)
        : (mode === 'park' ? buildParkHud(now)
          : (mode === 'wall' ? buildWallHud() : buildEndlessHud())));
    var hud = render.drawHud(ctx, sys.width, theme, hudInfo, sys.safeTop, sys.menuButton);
    // 排行榜覆盖期间屏蔽底层 HUD 按钮，避免遮挡/穿透误触
    if (screen !== 'board' && screen !== 'supply' && screen !== 'itemuse') {
      if (hud.levelButton) buttons.push({ rect: hud.levelButton, action: 'stages' });
      if (hud.skinButton) buttons.push({ rect: hud.skinButton, action: 'stages' });
      if (hud.backButton) buttons.push({ rect: hud.backButton, action: 'wall-done' });
      if (hud.playButton) buttons.push({ rect: hud.playButton, action: 'go-play' });
      if (hud.homeButton) buttons.push({ rect: hud.homeButton, action: 'endless-home' });
      if (hud.rankButton) buttons.push({ rect: hud.rankButton, action: 'endless-rank' });
      if (hud.albumRankButton) buttons.push({ rect: hud.albumRankButton, action: 'album-rank' });
      if (hud.dailyButton) buttons.push({ rect: hud.dailyButton, action: 'supply' });
    }

    render.drawQuote(ctx, sys.width, sys.height, theme, quote, now);
    if (screen !== 'stages' && screen !== 'board' && screen !== 'supply' && screen !== 'itemuse' && !modal) {
      var hintText = '';
      var stuck = false;
      if (mode === 'play') {
        hintText = (stageState && (stageState.rule.hint || stageState.stage.brief)) || '看准同色 · 一戳全爆 · 限时通关';
        if (failStreak >= 3 && stageState && stageState.stage.level === failStageLevel) {
          hintText = stuckTip(stageState.stage.rule);
          stuck = true;
        }
      }
      else if (mode === 'relax') hintText = '放松戳，不计进度';
      else if (mode === 'park') {
        hintText = park && park.kind === 'burst' ? '手指按住屏幕，一直按到爆开'
          : (park && park.kind === 'pop' ? '手指点破飘上来的泡泡'
            : (park && park.kind === 'drag' ? '手指按住泡泡，拖进光圈' : '手指按住屏幕，松手泡泡飞走'));
      }
      if (hintText) render.drawHint(ctx, sys.width, sys.height, theme, sys.safeBottom, hintText, stuck, now, stuck ? failStreak : 0);
    }
  }

  if (screen === 'stages') {
    var info = currentInfo();
    var panel = render.drawStages(ctx, sys.width, sys.height, theme, {
      cleared: record.cleared, level: info.level,
      stages: logic.roundStages(config, record.cleared), themes: config.themes, unlockAt: config.endless.unlockAt,
      chapter: logic.chapterInfo(record.cleared, config),
      rank: logic.rankInfo(record.score, config),
      badges: record.monthBadges || 0
    }, sys.safeTop, sys.safeBottom, sys.menuButton);
    buttons.push({ rect: panel.backButton, action: 'back' });
    if (panel.wallButton) buttons.push({ rect: panel.wallButton, action: 'wall' });
  }

  if (screen === 'board') {
    var board = render.drawLeaderboard(ctx, sys.width, sys.height, theme, {
      score: record.score || 0,
      rankName: logic.rankInfo(record.score, config).name,
      canvas: platform.getOpenDataContextCanvas(),
      tab: boardTab,
      nationalRows: nationalRows,
      nationalStatus: nationalStatus,
      endlessRows: endlessRows,
      endlessStatus: endlessRankStatus,
      endlessBest: record.endlessBest || 0,
      albumRows: albumRows,
      albumStatus: albumStatus,
      albumCount: (record.walls && record.walls.length) || 0,
      onlyEndless: boardTab === 'endless',
      onlyAlbum: boardTab === 'album'
    }, sys.safeTop, sys.safeBottom, sys.menuButton);
    boardPanelRect = board.panelRect;
    buttons.push({ rect: board.backButton, action: 'board-close' });
    buttons.push({ rect: board.closeButton, action: 'board-close' });
    if (board.tabs.friend) buttons.push({ rect: board.tabs.friend, action: 'board-tab-friend' });
    if (board.tabs.national) buttons.push({ rect: board.tabs.national, action: 'board-tab-national' });
  }

  if (screen === 'rankhelp') {
    if (rankHelpTip && now - rankHelpTip.born > RANK_HELP_TIP_MS) rankHelpTip = null;
    var helpPanel = render.drawRankHelp(ctx, sys.width, sys.height, theme, {
      rank: logic.rankInfo(record.score, config),
      mascotImg: rankMascotImg,
      mascotImgs: rankMascotImgs,
      tiers: rankHelpTiers(),
      infStep: (config.rankInfinite && config.rankInfinite.stepScore) || 39000,
      tip: rankHelpTip ? rankHelpTip.text : null,
      tipSub: rankHelpTip ? rankHelpTip.sub : null,
      tipCard: rankHelpTip ? rankHelpTip.card : -1,
      tipAge: rankHelpTip ? (now - rankHelpTip.born) : 0,
      tipDuration: RANK_HELP_TIP_MS,
      tipTag: rankHelpTip ? rankHelpTip.tag : null,
      tipProgress: typeof rankHelpTip === 'object' && rankHelpTip ? rankHelpTip.progress : 0
    }, sys.safeTop, sys.safeBottom, sys.menuButton);
    rankHelpPanelRect = helpPanel.panelRect;
    rankHelpCards = helpPanel.cards || null;
    buttons.push({ rect: helpPanel.backButton, action: 'rankhelp-close' });
    buttons.push({ rect: helpPanel.closeButton, action: 'rankhelp-close' });
  }

  if (screen === 'supply') {
    var itSt = logic.itemStatus(record, config, now);
    var sp = render.drawSupply(ctx, sys.width, sys.height, theme, {
      pick: supplyPick,
      canClaimSticker: logic.canClaimDaily(record, now),
      reward: logic.dailyReward(config),
      bonus: logic.dailyScoreBonus(record, config),
      canClaimItem: itSt.canClaim,
      canAd: itSt.canAd && platform.canShowRewarded(config.ads),
      adRetry: supplyAdFailed,
      adOn: platform.canShowRewarded(config.ads),
      shareOn: true,
      canShare: shareRewardStatus().canClaim,
      shareReward: shareRewardStatus().reward,
      shareLimit: shareRewardStatus().limit,
      shareLeft: shareRewardStatus().left,
      showHome: supplyFrom === 'play' || supplyFrom === 'endless',
      bag: itSt.bag,
      items: config.items
    }, sys.safeTop, sys.safeBottom, sys.menuButton);
    supplyPanelRect = sp.panelRect;
    sp.buttons.forEach(function (b) { buttons.push(b); });
  }

  if (screen === 'itemuse') {
    var useSt = logic.itemStatus(record, config, now);
    var iu = render.drawItemUse(ctx, sys.width, sys.height, theme, {
      bag: useSt.bag, items: config.items
    }, sys.safeTop, sys.safeBottom, sys.menuButton);
    itemUsePanelRect = iu.panelRect;
    iu.buttons.forEach(function (b) { buttons.push(b); });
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
        render.drawButton(ctx, theme, adBtn,
          supplyAdFailed ? '重试看广告领贴纸' : '看广告领3张泡泡贴纸', 'primary');
        buttons.push({ rect: adBtn, action: 'wall-ad' });
      }
      // 尺寸分级：清空/返回小胶囊、收藏主操作、收藏册占剩余宽度做页面入口
      var actionPad = 12;
      var actionGap = 7;
      var narrow = sys.width < 360;
      var sideW = narrow ? 50 : 56;
      var saveW = narrow ? 68 : 76;
      var backW = narrow ? 50 : 56;
      var albumW = sys.width - actionPad * 2 - sideW - saveW - backW - actionGap * 3;
      var clearBtn = { x: actionPad, y: btnY, w: sideW, h: 40 };
      var saveBtn = { x: clearBtn.x + clearBtn.w + actionGap, y: btnY, w: saveW, h: 40 };
      var albumBtn = { x: saveBtn.x + saveBtn.w + actionGap, y: btnY, w: albumW, h: 40 };
      wallBtn = { x: albumBtn.x + albumBtn.w + actionGap, y: btnY, w: backW, h: 40 };
      render.drawButton(ctx, theme, clearBtn, '清空', 'ghost');
      render.drawButton(ctx, theme, saveBtn, '收藏', park.placed.length ? 'primary' : 'ghost');
      var albumCount = (park.walls || []).filter(function (e) {
        return !parkLogic.wallEntryHidden(e);
      }).length;
      render.drawWallAlbumNav(ctx, theme, albumBtn, '收藏册', albumCount);
      render.drawButton(ctx, theme, wallBtn, '返回', 'ghost');
      buttons.push({ rect: clearBtn, action: 'wall-clear' });
      buttons.push({ rect: saveBtn, action: 'wall-archive' });
      buttons.push({ rect: albumBtn, action: 'wall-album' });
    } else if (park.viewAlbum === -2) {
      wallBtn = { x: sys.width - 84, y: btnY, w: 72, h: 40 };
      var albumLeftBtn = { x: 12, y: btnY, w: 68, h: 40 };
      var albumMidBtn = { x: 84, y: btnY, w: sys.width - 180, h: 40 };
      if (wallShowHidden) {
        var hiddenBackBtn = { x: 12, y: btnY, w: sys.width - 108, h: 40 };
        render.drawButton(ctx, theme, hiddenBackBtn, '返回收藏册', 'primary');
        buttons.push({ rect: hiddenBackBtn, action: 'wall-hidden-back' });
      } else if (wallManageMode) {
        var hiddenN = (park.walls || []).filter(function (e) { return parkLogic.wallEntryHidden(e); }).length;
        render.drawButton(ctx, theme, albumLeftBtn, '完成', 'ghost');
        render.drawButton(ctx, theme, albumMidBtn, '隐藏列表 (' + hiddenN + ')', 'primary');
        buttons.push({ rect: albumLeftBtn, action: 'wall-manage-done' });
        buttons.push({ rect: albumMidBtn, action: 'wall-hidden-list' });
      } else {
        render.drawButton(ctx, theme, albumLeftBtn, '管理', 'ghost');
        render.drawButton(ctx, theme, albumMidBtn, '回到拼图', 'primary');
        buttons.push({ rect: albumLeftBtn, action: 'wall-manage' });
        buttons.push({ rect: albumMidBtn, action: 'wall-album-back' });
      }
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
    // 右下角「返回」按层级回退：画板→首页，收藏册→泡泡图鉴，隐藏列表/单幅查看→收藏册
    var wallBackAction = painting ? 'wall-done'
      : (park.viewAlbum === -2 ? 'wall-album-exit' : 'wall-piece-back');
    buttons.push({ rect: wallBtn, action: wallBackAction });
  }

  if (rewardFx) render.drawRewardFx(ctx, sys.width, sys.height, theme, rewardFx, now);
  // 泡泡墙场景提示条画在拼图板中央，避免压住下方图鉴条带；其他场景维持 72% 高度
  var tipAnchorY = (mode === 'wall' && park && park.board) ? park.board.y + park.board.h * 0.45 : 0;
  render.drawSkinTip(ctx, sys.width, sys.height, theme, skinTip, now, tipAnchorY);

  // 新手首爆引导：开局 10 秒还没破第一颗，圈住一颗泡泡做示范
  if (!modal && !rewardFx && firstPopGuide && mode === 'play' && screen === 'play'
    && now - firstPopGuide.born >= 10000 && stageState && stageState.status === 'playing') {
    var guideGame = stageState.game;
    var guideBubble = null;
    for (var gi = 0; gi < guideGame.bubbles.length; gi++) {
      var gb = guideGame.bubbles[gi];
      if (gb.state === logic.states.floating && gb.y > 160 && gb.y < sys.height - 160) { guideBubble = gb; break; }
    }
    if (guideBubble) render.drawGuideOverlay(ctx, sys.width, sys.height, theme, guideBubble, now);
  }

  // 模态弹窗（通关/失败/解压结束/解锁无尽/新月重置）：弹窗期间屏蔽页面按钮，避免穿透误触
  if (modal) {
    buttons = [];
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
    var beforeStickers = park ? park.stickers : 0;
    var beforePlaced = park && park.placed ? park.placed.length : 0;
    parkLogic.pointerDown(park, x, y);
    if (mode === 'wall') {
      var strokeAfter = park.stroke;
      var placedAfter = park.placed.length;
      saveWall();
      syncWallLayout();
      if (!wasFull && parkLogic.wallFull(park)) {
        skinTip = { text: '格子用完了，还可以改颜色或收藏', born: Date.now(), duration: 2000 };
      } else if (beforeStickers <= 0 && strokeAfter === 'paint' && placedAfter === beforePlaced) {
        var tips = canOfferStickerAd()
          ? ['泡泡贴纸用完啦，可擦除重贴或看广告领取', '泡泡贴纸用完了，去闯关赢泡泡贴纸吧']
          : ['泡泡贴纸用完啦，可擦除重贴继续拼', '泡泡贴纸用完了，去闯关赢泡泡贴纸吧'];
        skinTip = { text: tips[Math.floor(Math.random() * tips.length)], born: Date.now(), duration: 1800 };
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
  lastHomeTouchAt = now;
  platform.unlockAudio();

  if (rewardFx) return;

  // 今日补给 / 道具使用覆盖页优先，且不受底层弹窗影响
  if (screen === 'supply' || screen === 'itemuse') {
    for (var sc = 0; sc < buttons.length; sc++) {
      if (!hit(buttons[sc].rect, x, y)) continue;
      var sa = buttons[sc].action;
      if (sa.indexOf('supply-') !== 0 && sa !== 'item-use' && sa !== 'itemuse-close') continue;
      onSupplyAction(sa, buttons[sc].id);
      return;
    }
    if (screen === 'supply' && supplyPanelRect && !hit(supplyPanelRect, x, y)) { closeSupply(); return; }
    if (screen === 'itemuse' && itemUsePanelRect && !hit(itemUsePanelRect, x, y)) { closeItemUse(); return; }
    return;
  }

  // 模态弹窗优先
  if (modal) {
    for (var m = 0; m < buttons.length; m++) {
      if (hit(buttons[m].rect, x, y)) {
        handleModalAction(buttons[m].action, buttons[m]);
        return;
      }
    }
    return;
  }

  if (screen === 'home') {
    for (var h = 0; h < buttons.length; h++) {
      if (!hit(buttons[h].rect, x, y)) continue;
      var homeAct = buttons[h].action;
      if (homeAct === 'home-supply') { openSupply('home'); return; }
      if (homeAct === 'home-claim') { openSupply('home'); return; }
      if (homeAct === 'home-wall') {
        wallFromHome = true;
        if (!record.visitedWall) {
          record.visitedWall = true;
          saveRecord();
        }
        startWall();
        return;
      }
      if (homeAct === 'home-rank') {
        if (!lbOn()) return;
        platform.postRankScore(config.leaderboard.dir, config.leaderboard.key, record.score || 0);
        boardTab = 'friend';
        boardFromHome = true;
        boardFromEndless = false;
        boardFromWall = false;
        loadNationalRank();
        screen = 'board';
        return;
      }
      if (homeAct === 'mascot-wiggle') { homeEnterAt = now; return; }
      if (homeAct === 'rank-help') { screen = 'rankhelp'; rankHelpTip = null; return; }
      if (homeAct === 'home-endless') { startEndless(); return; }
      if (homeAct === 'home-play') { startStage(record.cleared); return; }
      return;
    }
    return;
  }

  // 覆盖页
  if (screen === 'stages' || screen === 'board' || screen === 'rankhelp') {
    for (var k = 0; k < buttons.length; k++) {
      if (hit(buttons[k].rect, x, y)) {
        var a = buttons[k].action;
        // 排行榜/等级说明弹窗打开时忽略底层页面按钮，防止透过遮罩误触
        if ((screen === 'board' || screen === 'rankhelp') &&
            a !== 'board-close' && a !== 'rankhelp-close' && a.indexOf('board-tab') !== 0) continue;
        if (a === 'board-close') { closeBoard(); return; }
        if (a === 'rankhelp-close') { screen = 'home'; rankHelpPanelRect = null; rankHelpCards = null; rankHelpTip = null; return; }
        if (a === 'board-tab-friend') { boardTab = 'friend'; return; }
        if (a === 'board-tab-national') {
          boardTab = 'national';
          if (!nationalRows && nationalStatus !== 'loading') loadNationalRank();
          return;
        }
        if (a === 'back') {
          screen = mode;
          // 失败后返回：不静默重开本关，重新给出「重试 / 看广告复活」的选择
          if (mode === 'play' && stageState && stageState.status === 'failed') {
            onStageFailed();
            return;
          }
          if (mode === 'play' && stageState && stageState.status === 'won') {
            startStage(record.cleared);
            return;
          }
          return;
        }
        if (a === 'go-play') { startStage(record.cleared); return; }
        if (a === 'wall') { wallFromHome = false; saveWall(); startWall(); return; }
        if (a === 'wall-done') { leaveWall(); return; }
        return;
      }
    }
    // 等级说明：点非当前档卡片给小提示（不关闭弹窗）；当前档不提示
    if (screen === 'rankhelp' && rankHelpCards) {
      for (var hc = 0; hc < rankHelpCards.length; hc++) {
        if (hit(rankHelpCards[hc], x, y)) {
          var rkNow = logic.rankInfo(record.score, config);
          if (!rkNow.infinite && rankHelpCards[hc].index === rkNow.tier) return;
          var tipInfo = rankHelpTipFor(rankHelpCards[hc].index);
          if (tipInfo) rankHelpTip = {
            text: tipInfo.text, sub: tipInfo.sub, tag: tipInfo.tag,
            progress: tipInfo.progress, card: rankHelpCards[hc].index, born: Date.now()
          };
          return;
        }
      }
    }
    // 点排行榜/等级说明面板外遮罩也能关闭
    if (screen === 'board' && boardPanelRect && !hit(boardPanelRect, x, y)) {
      closeBoard();
      return;
    }
    if (screen === 'rankhelp' && rankHelpPanelRect && !hit(rankHelpPanelRect, x, y)) {
      screen = 'home';
      rankHelpPanelRect = null;
      rankHelpCards = null;
      rankHelpTip = null;
      return;
    }
    return;
  }

  // HUD 按钮
  for (var b = 0; b < buttons.length; b++) {
    if (hit(buttons[b].rect, x, y)) {
      var act = buttons[b].action;
      if (act === 'stages') {
        // 无尽模式离开前先结算：主按钮对齐点击意图，且一律可返回无尽
        if (mode === 'endless') leaveEndlessSummary('stages', '关卡进度', 'back-endless', '返回无尽');
        else screen = 'stages';
        return;
      }
      if (act === 'supply') {
        // 今日贴纸与今日道具都领完：无红点，点击直接回首页；否则弹今日补给
        if (dailyChipLabel(now).dot) openSupply(mode);
        else {
          if (mode === 'endless') syncEndlessBest();
          startHome();
        }
        return;
      }
      if (act === 'skins') { screen = 'stages'; return; }
      if (act === 'home') {
        if (mode === 'endless') { leaveEndlessSummary('home', '回首页', 'back-endless', '返回无尽'); return; }
        startHome();
        return;
      }
      if (act === 'go-play') {
        if (mode === 'endless') { leaveEndlessSummary('next', '继续闯关', 'back-endless', '返回无尽'); return; }
        startStage(record.cleared);
        return;
      }
      if (act === 'endless-rank') {
        // 无尽榜入口只在无尽界面且排行榜开启时可用：先同步本局最高连爆分，再打开专属单榜
        var elb = config.leaderboard || {};
        if (!(elb.enabled && elb.endless && elb.endless.enabled)) return;
        syncEndlessBest();
        boardTab = 'endless';
        boardFromEndless = true;
        boardFromHome = false;
        boardFromWall = false;
        loadEndlessRank();
        screen = 'board';
        return;
      }
      if (act === 'album-rank') {
        // 图鉴榜入口只在泡泡图鉴拼图视图：先上报收藏数，再打开专属单榜
        if (!albumRankOn()) return;
        boardTab = 'album';
        boardFromHome = false;
        boardFromEndless = false;
        boardFromWall = true;
        loadAlbumRank();
        screen = 'board';
        return;
      }
      if (act === 'endless-home') {
        // 无尽界面「返回」：直接回首页，同步最高连爆分与无尽榜成绩
        syncEndlessBest();
        persistScore();
        var ec = (config.leaderboard && config.leaderboard.endless) || {};
        if (ec.enabled && record.endlessBest > 0) {
          platform.cloudRankSubmit(ec.collection, record.endlessBest, record.nickname || '泡泡玩家', function () {});
        }
        startHome();
        return;
      }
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
            text: '还差 ' + (shape.need - park.stickers) + ' 张泡泡贴纸解锁「' + shape.name + '」',
            born: now,
            duration: 1800
          };
        }
        return;
      }
      if (act === 'wall-name') { askFreeName(); return; }
      if (act === 'wall-clear') { clearCurrentWall(); return; }
      if (act === 'wall-archive') { archiveCurrentWall(); return; }
      if (act === 'wall-album') {
        park.viewAlbum = -2;
        wallManageMode = false; wallShowHidden = false; park.albumPage = 0;
        return;
      }
      if (act === 'wall-manage') {
        wallManageMode = true; wallShowHidden = false; park.albumPage = 0;
        return;
      }
      if (act === 'wall-manage-done') {
        wallManageMode = false; park.albumPage = 0;
        return;
      }
      if (act === 'wall-hidden-list') {
        wallManageMode = false; wallShowHidden = true; park.albumPage = 0;
        return;
      }
      if (act === 'wall-hidden-back') {
        wallShowHidden = false; wallManageMode = true; park.albumPage = 0;
        return;
      }
      if (act === 'wall-hide') {
        if (parkLogic.setWallEntryHidden(park, buttons[b].index, true)) {
          saveWall();
          skinTip = { text: '已隐藏，可在隐藏列表查看或删除', born: now, duration: 1800 };
        }
        return;
      }
      if (act === 'wall-restore') {
        if (parkLogic.setWallEntryHidden(park, buttons[b].index, false)) {
          saveWall();
          skinTip = { text: '已恢复到收藏册', born: now, duration: 1500 };
        }
        return;
      }
      if (act === 'wall-delete') {
        pendingDeleteIndex = buttons[b].index;
        modal = {
          title: '永久删除这幅图鉴？',
          lines: ['删除后无法恢复，也不能再找回', '只是不想看的话，可点「恢复」放回收藏册'],
          primary: { label: '永久删除', action: 'wall-delete-confirm' },
          secondary: { label: '取消', action: 'wall-delete-cancel' }
        };
        return;
      }
      if (act === 'wall-album-open') {
        park.viewAlbum = buttons[b].index;
        return;
      }
      if (act === 'wall-album-back') { park.viewAlbum = -1; return; }
      if (act === 'wall-album-exit') {
        if (wallShowHidden) {
          // 隐藏列表的返回：回到收藏册（管理模式）
          wallShowHidden = false; wallManageMode = true; park.albumPage = 0;
        } else {
          // 收藏册的返回：回到泡泡图鉴画板
          wallShowHidden = false; wallManageMode = false; park.viewAlbum = -1;
        }
        return;
      }
      if (act === 'wall-piece-back') {
        // 查看单幅作品的返回：回到收藏册
        park.viewAlbum = -2; wallManageMode = false; wallShowHidden = false; park.albumPage = 0;
        return;
      }
      if (act === 'wall-album-prev') {
        var pi = park.viewAlbum - 1;
        while (pi >= 0 && park.walls[pi] && parkLogic.wallEntryHidden(park.walls[pi])) pi--;
        if (pi >= 0) park.viewAlbum = pi;
        return;
      }
      if (act === 'wall-album-next') {
        if (!park.walls) return;
        var ni = park.viewAlbum + 1;
        while (ni < park.walls.length && park.walls[ni] && parkLogic.wallEntryHidden(park.walls[ni])) ni++;
        if (ni < park.walls.length) park.viewAlbum = ni;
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
  if (rare.gifts && mode !== 'endless') {
    // 泡泡贴纸藏在礼物泡泡里，出现频率已调低；超出上限自动折成积分（无尽模式只计连爆分，不派贴纸）
    var grant = logic.grantStickers(record, rare.gifts, config);
    if (grant.overflowScore > 0) skinTip = { text: '泡泡贴纸已满，折成积分 +' + grant.overflowScore, born: now, duration: 1800 };
    else skinTip = { text: '泡泡贴纸 +' + grant.added, born: now, duration: 1400 };
    saveRecord();
  }
  if (rare.gold) {
    slowUntil = now + ((config.rare && config.rare.slowMs) || 1600);
    if (mode !== 'endless') logic.addScore(record, logic.goldScore(config), config);
    skinTip = { text: mode === 'endless' ? '金泡泡！慢动作' : ('金泡泡！慢动作 · 积分 +' + logic.goldScore(config)), born: now, duration: 1400 };
  }

  platform.vibrateShort();
  platform.playPop();
  result.bubbles.forEach(function (bb, i) { spawnBurst(bb, now + i * config.bubble.chainStagger); });

  if (result.count > g.maxCombo) g.maxCombo = result.count;
  if (result.count > 1) {
    combos.push({ x: bubble.x, y: bubble.y, combo: result.count, born: now, duration: 900 });
    platform.playCombo(result.count);
    // 积分：连爆按阶梯给分（2-3连+1 / 4-6连+2 / 7-9连+3 / 10连+5）；无尽模式只算连爆分，不计入积分与段位
    var gain = logic.comboScore(result.count, config);
    if (gain > 0 && mode !== 'endless') logic.addScore(record, gain, config);
    // 新手第一次 4 连爆照旧给惊喜；之后「≥13 连 + 距上次 ≥20 秒 + 本局≤2 次 + 间隔≥3 局」才重震
    var bigDone = false;
    if (result.count >= 4 && !record.feltBigCombo) {
      record.feltBigCombo = true;
      platform.vibrateLong();
      saveRecord();
      bigDone = true;
      bigComboRunCount = 1;
      lastBigComboAt = now;
      lastBigComboRunId = bigComboRunId;
    }
    var firstThisRun = bigComboRunCount === 0;
    if (!bigDone && result.count >= BIG_COMBO_MIN
        && bigComboRunCount < BIG_COMBO_PER_RUN
        && now - lastBigComboAt >= BIG_COMBO_COOLDOWN
        && (!firstThisRun || (bigComboRunId - lastBigComboRunId) >= BIG_COMBO_RUN_GAP + 1)) {
      bigComboRunCount++;
      lastBigComboAt = now;
      if (firstThisRun) lastBigComboRunId = bigComboRunId; // 仅本局首次触发开启下一轮 3 局间隔
      platform.vibrateLong();
    }
  }
  firstPopGuide = null;

  if (mode === 'play') {
    stageState.rule.onPop(result, now);
  } else {
    record.relaxPopped += result.count;
    saveRecord();
  }

  // 励志弹句
  var fresh = logic.maybeQuote(now, lastQuoteAt, config);
  if (fresh) { quote = fresh; lastQuoteAt = now; }

}

function prune(list, now) {
  return list.filter(function (item) { return now - item.born < item.duration; });
}

function update(now, dt) {
  checkSeason(now);
  if (logic.syncItemDay(record, Date.now())) saveRecord();
  if (rewardFx && now - rewardFx.born >= rewardFx.duration) {
    rewardFx = null;
    if (pendingModal) {
      modal = pendingModal;
      pendingModal = null;
      pendingAutoNext = null;
    } else if (pendingAutoNext) {
      // 普通关无打断自动进下一关：钩子已在中间演出里读完，不再叠加任何提示
      pendingAutoNext = null;
      startStage(record.cleared);
    }
  }
  if (rewardFx) return;
  if (!modal && pendingSeasonModal && screen !== 'board') {
    modal = pendingSeasonModal;
    pendingSeasonModal = null;
  }
  if (modal) return;
  // 首页长时间停留且用户没有操作时，让等级泡形象再轻轻晃一下
  if (screen === 'home' &&
      now - homeEnterAt >= HOME_IDLE_WIGGLE_MS &&
      now - lastHomeTouchAt >= HOME_IDLE_TOUCH_MS) {
    homeEnterAt = now;
  }
  // 泡泡墙版面自检：贴纸耗尽/广告位出现/视口变化时重排，避免图鉴条带被广告与底栏压盖
  if (mode === 'wall' && screen === 'wall' && park && park.kind === 'wall') syncWallLayout();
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

/** 分享文案：带情绪、有挑战钩子，勾起好友点进来的欲望 */
function sharePayload(context, extra) {
  var src = typeof context === 'string' ? context : 'menu';
  var cleared = record.cleared || 0;
  var title;
  if (src === 'comeback') {
    var fails = (extra && extra.fails) || (config.share && config.share.comebackFails) || 3;
    title = '连栽 ' + fails + ' 次终于捏爆第 ' + cleared + ' 关！这关太上头，敢来试试吗？';
  } else if (src === 'clear') {
    title = '第 ' + cleared + ' 关我过了！越捏越停不下来，你能撑到第几关？';
  } else if (src === 'wall') {
    title = '我拼出了一幅泡泡画！手残也能捏出这个，来比比谁拼得更好？';
  } else if (src === 'supply') {
    title = '卡关别硬撑！领个降难度道具再战，这泡泡解压到停不下来～';
  } else {
    title = cleared > 0
      ? ('已闯到第 ' + cleared + ' 关，捏一下就上瘾！敢来挑战吗？')
      : (config.share.freshTitle || config.share.title);
  }
  return { title: title, query: 'from=game&cleared=' + cleared + '&src=' + src };
}

function shareRewardStatus() {
  return logic.shareRewardStatus(record, config, Date.now());
}

function shareRewardLabel() {
  var st = shareRewardStatus();
  return st.canClaim ? ('分享得 ' + st.reward + ' 个降难度道具') : '';
}

/** 分享得道具（非贴纸）：主动拉起转发面板后发 1 个降难度道具，每日按 config.share.dailyLimit 限次 */
function doShareReward(source, extra) {
  var st = shareRewardStatus();
  if (!st.canClaim) {
    supplyToast('今日分享奖励已领完，明天再来');
    return false;
  }
  platform.share(sharePayload(source, extra));
  var res = logic.claimShareReward(record, config, Date.now());
  if (!res) return false;
  saveRecord();
  var meta = (config.items && config.items.meta && config.items.meta[res.item]) || {};
  skinTip = {
    text: '分享成功 · 获得「' + (meta.name || '道具') + '」· 失败重启可降难度' +
      (res.left > 0 ? ' · 今日还可领 ' + res.left + ' 次' : ''),
    born: Date.now(),
    duration: 2400
  };
  if (modal && modal.share) {
    modal.share = shareRewardStatus().canClaim
      ? {
        label: shareRewardLabel(), shortLabel: '分享得道具', action: 'share-reward',
        source: source, fails: extra && extra.fails
      }
      : null;
  }
  return true;
}

platform.initAds(config.ads);
platform.onShow(function () { platform.preloadRewarded(); });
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
  getRankInfo: function () { return logic.rankInfo(record.score, config); },
  getEndlessBest: function () { return record.endlessBest || 0; },
  getStageGain: function () { return stageGain; },
  getSkinTip: function () { return skinTip; },
  getRankHelpTip: function () { return rankHelpTip; },
  getRankHelpCards: function () { return rankHelpCards; },
  getFailStreak: function () { return failStreak; },
  getBigComboFx: function () {
    return { count: bigComboRunCount, lastAt: lastBigComboAt, runId: bigComboRunId, lastRunId: lastBigComboRunId };
  },
  getItems: function () { return logic.itemStatus(record, config, Date.now()); },
  getDailyChip: function () { return dailyChipLabel(Date.now()); },
  getHomeWiggleAt: function () { return homeEnterAt; },
  getRecord: function () { return record; },
  getSupplyPick: function () { return supplyPick; },
  getStageBoost: function () { return stageBoost; },
  getSupplyPanelRect: function () { return supplyPanelRect; },
  getItemUsePanelRect: function () { return itemUsePanelRect; },
  openSupply: openSupply,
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
  getShareRewardStatus: shareRewardStatus,
  step: function (now, dt) { update(now, dt === undefined ? 16 : dt); draw(now); }
};
