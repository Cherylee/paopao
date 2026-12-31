/**
 * 纯逻辑层：泡泡物理 + 闯关规则引擎（25 种独特玩法）+ 解压关 + 等级=通关数。
 * 不依赖平台 API，可在 Node 里直接跑测试。
 */

var FLOATING = 'floating';
var POPPING = 'popping';

var nextId = 1;

/** 在 [min,max] 间取随机 */
function rand(rng, min, max) {
  return min + rng() * (max - min);
}

function randInt(rng, min, max) {
  return Math.floor(rand(rng, min, max + 1));
}

/** 洗牌（原地） */
function shuffle(list, rng) {
  for (var i = list.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1));
    var tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

/** 兼容两种签名：config 或 config.bubble */
function bubbleCfg(config) {
  return config.bubble || config;
}

/** 按 id 找颜色定义，找不到兜底到第一个 */
function colorDef(config, id) {
  var colors = config.colors || [];
  for (var i = 0; i < colors.length; i++) {
    if (colors[i].id === id) return colors[i];
  }
  return colors[0] || { id: 'unknown', name: '', solid: '#FFFFFF', light: '#FFFFFF', base: '#FFFFFF', dark: '#FFFFFF', rim: '#FFFFFF', glow: 'rgba(255,255,255,0.3)' };
}

function colorName(config, id) {
  var c = colorDef(config, id);
  return c.name || id;
}

/** HUD 挤在一行时用短名，避免和进度数字叠在一起 */
function colorShort(id) {
  var map = { red: '红', yellow: '黄', blue: '蓝', green: '绿', purple: '紫', orange: '橙' };
  return map[id] || id;
}

/**
 * 生成新一批的配色计划：一个主色占多数，另外几种颜色少量。
 * mainColorOverride 指定主色（闯关规则用它保证目标色出现）。
 */
function prepareBatch(state, config, rng) {
  var batch = config.batch;
  var colors = config.colors || [];
  if (!batch || colors.length === 0) return;

  var total = batch.total;
  var main = state.mainColorOverride
    ? colorDef(config, state.mainColorOverride)
    : colors[Math.floor(rng() * colors.length)];
  var mainCount = Math.round(total * rand(rng, batch.mainShareMin, batch.mainShareMax));

  var others = shuffle(colors.filter(function (c) { return c.id !== main.id; }).slice(), rng)
    .slice(0, Math.min(batch.otherColorCount, colors.length - 1));

  var counts = {};
  counts[main.id] = mainCount;

  var remain = total - mainCount;
  var sum = 0;
  others.forEach(function (c) {
    var n = randInt(rng, batch.otherMin, batch.otherMax);
    counts[c.id] = n;
    sum += n;
  });

  var diff = remain - sum;
  var guard = 0;
  var idx = 0;
  while (diff !== 0 && others.length > 0 && guard < 1000) {
    var id = others[idx % others.length].id;
    if (diff > 0) {
      counts[id] += 1;
      diff -= 1;
    } else if (counts[id] > batch.otherMin) {
      counts[id] -= 1;
      diff += 1;
    }
    idx += 1;
    guard += 1;
  }
  if (diff > 0) counts[main.id] += diff;

  var queue = [];
  Object.keys(counts).forEach(function (colorId) {
    for (var i = 0; i < counts[colorId]; i++) queue.push(colorId);
  });
  shuffle(queue, rng);

  state.queue = queue;
  state.batchNo = (state.batchNo || 0) + 1;
  state.mainColorId = main.id;
  state.batchCounts = counts;
}

/** 取下一个要生成的颜色；队列空了就开新一批 */
function nextColor(state, config, rng) {
  if (!state.queue || state.queue.length === 0) prepareBatch(state, config, rng);
  return state.queue.shift();
}

/**
 * 挑一个屏幕内落点：采样若干候选 (x,y)，只排除明显重叠的点，不做「选最远」的强分散。
 * 这样泡泡能铺得更满更密，同时仍然不会叠成一坨。
 */
function pickSpawnPoint(field, r, others, rng) {
  var minX = field.x + r;
  var maxX = field.x + field.w - r;
  var minY = field.y + r;
  var maxY = field.y + field.h - r;
  if (maxX <= minX || maxY <= minY) {
    return { x: field.x + field.w / 2, y: field.y + field.h / 2 };
  }
  var active = [];
  for (var i = 0; i < others.length; i++) {
    if (others[i].state === FLOATING) active.push(others[i]);
  }
  var minGap = 4;
  var fallback = null;
  var best = null;
  var bestGap = -Infinity;
  for (var s = 0; s < 24; s++) {
    var cand = { x: minX + rng() * (maxX - minX), y: minY + rng() * (maxY - minY) };
    if (!fallback) fallback = cand;
    var nearest = Infinity;
    for (var j = 0; j < active.length; j++) {
      var o = active[j];
      var dx = cand.x - o.x;
      var dy = cand.y - o.y;
      var gap = Math.sqrt(dx * dx + dy * dy) - (r + o.r);
      if (gap < nearest) nearest = gap;
      if (nearest < minGap) break;
    }
    if (nearest === Infinity) return cand;
    if (nearest >= minGap) return cand;
    if (nearest > bestGap) { bestGap = nearest; best = cand; }
  }
  return best || fallback || { x: field.x + field.w / 2, y: field.y + field.h / 2 };
}

/**
 * 造一个泡泡，直接在屏幕内分散位置生出，保证屏幕上一直有泡泡。
 */
function makeBubble(config, field, rng, now, initial, colorId, others, speedFactor) {
  var cfg = bubbleCfg(config);
  var colors = config.colors || [];
  var id = colorId;
  if (!id) {
    var picked = colors[Math.floor(rng() * colors.length)];
    id = picked ? picked.id : 'unknown';
  }
  var r = rand(rng, cfg.minRadius, cfg.maxRadius);
  var sizeRatio = (r - cfg.minRadius) / (cfg.maxRadius - cfg.minRadius);
  var point = others
    ? pickSpawnPoint(field, r, others, rng)
    : { x: rand(rng, field.x + r, field.x + field.w - r), y: rand(rng, field.y + r, field.y + field.h - r) };
  var baseX = point.x;
  var fall = rand(rng, cfg.fallSpeedMin, cfg.fallSpeedMax) * (1.15 - sizeRatio * 0.3) * (speedFactor || 1);
  return {
    id: nextId++,
    state: FLOATING,
    x: baseX,
    y: point.y,
    baseX: baseX,
    r: r,
    fall: fall,
    swayAmp: rand(rng, cfg.swayAmpMin, cfg.swayAmpMax),
    swaySpeed: rand(rng, cfg.swaySpeedMin, cfg.swaySpeedMax),
    phase: rand(rng, 0, Math.PI * 2),
    colorId: id,
    color: colorDef(config, id),
    born: now,
    popAt: 0
  };
}

/** 创建游戏状态：无限泡泡场，mainColor 驱动批次主色，speed 控制下落倍率；每局随机一款泡泡外形 */
function createGame(config, field, rng, now, options) {
  options = options || {};
  var skins = (config && config.bubbleSkins) || ['classic'];
  var state = {
    bubbles: [],
    field: field,
    popped: 0,
    score: 0,
    maxCombo: 0,
    speedFactor: typeof options.speed === 'number' ? options.speed : 1,
    mainColorOverride: options.mainColor || null,
    config: config,
    queue: [],
    batchNo: 0,
    mainColorId: null,
    batchCounts: {},
    bubbleSkin: skins[Math.floor((rng || Math.random)() * skins.length)] || 'classic'
  };
  prepareBatch(state, config, rng);

  for (var i = 0; i < config.bubble.maxCount; i++) {
    state.bubbles.push(makeBubble(config, field, rng, now, true, nextColor(state, config, rng), state.bubbles, state.speedFactor));
  }
  return state;
}

/** 泡泡是否至少有一部分在可见区域内 */
function isVisible(b, field) {
  return b.y + b.r > field.y &&
    b.y - b.r < field.y + field.h &&
    b.x + b.r > field.x &&
    b.x - b.r < field.x + field.w;
}

/** 当前可见的漂浮泡泡 */
function visibleBubbles(state) {
  return state.bubbles.filter(function (b) {
    return b.state === FLOATING && isVisible(b, state.field);
  });
}

/** 当前屏幕上漂浮泡泡数量（含可见区域外的，用于清屏判定） */
function floatingCount(state) {
  var n = 0;
  for (var i = 0; i < state.bubbles.length; i++) {
    if (state.bubbles[i].state === FLOATING) n++;
  }
  return n;
}

/**
 * 推进物理：泡泡下落 + 左右摆动，出界后在屏幕内随机位置重生。
 */
function advance(state, config, now, dt) {
  var cfg = config.bubble;
  var recycled = 0;
  var field = state.field;
  var rng = Math.random;

  for (var i = 0; i < state.bubbles.length; i++) {
    var b = state.bubbles[i];

    if (b.state === POPPING) {
      if (now - b.popAt >= cfg.popAnimDuration) {
        if (state.noRespawn) {
          state.bubbles.splice(i, 1);
          i -= 1;
        } else {
          state.bubbles[i] = makeBubble(config, field, rng, now, false, nextColor(state, config, rng), state.bubbles, state.speedFactor);
          recycled++;
        }
      }
      continue;
    }

    b.y += b.fall * dt;
    b.x = b.baseX + Math.sin(now * b.swaySpeed + b.phase) * b.swayAmp;

    if (b.y - b.r > field.y + field.h) {
      state.bubbles[i] = makeBubble(config, field, rng, now, false, nextColor(state, config, rng), state.bubbles, state.speedFactor);
      recycled++;
    }
  }
  return { recycled: recycled };
}

/** 命中检测：返回点中的泡泡索引（最上层优先） */
function hitTest(state, x, y) {
  for (var i = state.bubbles.length - 1; i >= 0; i--) {
    var b = state.bubbles[i];
    if (b.state !== FLOATING) continue;
    var dx = x - b.x;
    var dy = y - b.y;
    if (dx * dx + dy * dy <= b.r * b.r * 1.1) return i;
  }
  return -1;
}

/** 戳破单个泡泡 */
function popBubble(state, index, now) {
  var b = state.bubbles[index];
  if (!b || b.state !== FLOATING) return false;
  b.state = POPPING;
  b.popAt = now;
  state.pops = (state.pops || 0) + 1;
  state.popped += 1;
  return true;
}

/**
 * 同色连锁爆破：戳中某色，当前屏幕可见的同色泡泡一起破。
 * @returns { colorId, count, bubbles, score }
 */
function popColor(state, colorId, now, options) {
  options = options || {};
  var stagger = options.stagger || 0;
  var ox = options.originX;
  var oy = options.originY;
  var hits = [];

  state.bubbles.forEach(function (b, index) {
    if (b.state !== FLOATING || b.colorId !== colorId) return;
    if (!isVisible(b, state.field)) return;
    hits.push({ index: index, bubble: b });
  });

  if (ox !== undefined && oy !== undefined) {
    hits.sort(function (a, b) {
      var da = (a.bubble.x - ox) * (a.bubble.x - ox) + (a.bubble.y - oy) * (a.bubble.y - oy);
      var db = (b.bubble.x - ox) * (b.bubble.x - ox) + (b.bubble.y - oy) * (b.bubble.y - oy);
      return da - db;
    });
  }

  hits.forEach(function (hit, i) {
    hit.bubble.state = POPPING;
    hit.bubble.popAt = now + i * stagger;
  });

  var count = hits.length;
  state.pops = (state.pops || 0) + count;
  state.popped += count;

  var gained = chainScore(count, state.config);
  state.score += gained;

  return {
    colorId: colorId,
    count: count,
    bubbles: hits.map(function (h) { return h.bubble; }),
    score: gained
  };
}

/**
 * 局部同色连锁：只爆点中的泡泡，以及挨在一起的同色。
 * 清屏关用这个，避免全屏同色一击清空。
 */
function popCluster(state, index, now, options) {
  options = options || {};
  var stagger = options.stagger || 0;
  var linkMul = options.linkMul || 1.65;
  var start = state.bubbles[index];
  if (!start || start.state !== FLOATING) {
    return { colorId: null, count: 0, bubbles: [], score: 0 };
  }

  var seen = {};
  var queue = [index];
  var hits = [];
  seen[index] = true;

  while (queue.length) {
    var i = queue.shift();
    var a = state.bubbles[i];
    hits.push({ index: i, bubble: a });
    for (var j = 0; j < state.bubbles.length; j++) {
      if (seen[j]) continue;
      var b = state.bubbles[j];
      if (!b || b.state !== FLOATING || b.colorId !== a.colorId) continue;
      if (!isVisible(b, state.field)) continue;
      var dx = a.x - b.x;
      var dy = a.y - b.y;
      var lim = (a.r + b.r) * linkMul;
      if (dx * dx + dy * dy <= lim * lim) {
        seen[j] = true;
        queue.push(j);
      }
    }
  }

  var ox = options.originX !== undefined ? options.originX : start.x;
  var oy = options.originY !== undefined ? options.originY : start.y;
  hits.sort(function (a, b) {
    var da = (a.bubble.x - ox) * (a.bubble.x - ox) + (a.bubble.y - oy) * (a.bubble.y - oy);
    var db = (b.bubble.x - ox) * (b.bubble.x - ox) + (b.bubble.y - oy) * (b.bubble.y - oy);
    return da - db;
  });

  hits.forEach(function (hit, n) {
    hit.bubble.state = POPPING;
    hit.bubble.popAt = now + n * stagger;
  });

  var count = hits.length;
  state.pops = (state.pops || 0) + count;
  state.popped += count;
  var gained = chainScore(count, state.config);
  state.score += gained;

  return {
    colorId: start.colorId,
    count: count,
    bubbles: hits.map(function (h) { return h.bubble; }),
    score: gained
  };
}

/** 连锁得分：N 个同色一起爆，单个分值随 N 增加 */
function chainScore(count, config) {
  if (!count || !config || !config.score) return 0;
  var s = config.score;
  return Math.round(s.perBubble * count * (1 + (count - 1) * s.chainBonus));
}

// ============ 闯关：等级、关卡定义、规则引擎 ============

/** 新建成绩记录：积分决定段位，skin 保留旧档兼容字段（不再使用） */
function createRecord() {
  return {
    cleared: 0, score: 0, endlessBest: 0, skin: null, relaxPopped: 0, stickers: 0, wall: [], walls: [], paintColor: 'blue',
    dailyDate: '', dailyStreak: 0, feltBigCombo: false, visitedWall: false, lastDoubleOffer: -1,
    seasonMonth: '', clearedMonth: '', monthBadges: 0, updatedAt: 0,
    stars: {}, rebirth: 0,
    itemDate: '', itemClaimDate: '', itemAdDate: '', emergencyDate: '', stickerAdDate: '',
    shareRewardDate: '', shareRewardCount: 0,
    emergencyGiven: false, items: { time: 0, ease: 0, hint: 0 }
  };
}

/** 本地月份，格式 YYYY-MM，用于月度赛季结算 */
function monthKey(now) {
  var d = new Date(now == null ? Date.now() : now);
  if (isNaN(d.getTime())) d = new Date();
  var m = d.getMonth() + 1;
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m;
}

/** 给定 YYYY-MM 的上一个月 */
function prevMonthKey(key) {
  var parts = String(key || '').split('-');
  var y = parseInt(parts[0], 10), m = parseInt(parts[1], 10);
  if (!y || !m) return '';
  m -= 1;
  if (m < 1) { m = 12; y -= 1; }
  return y + '-' + (m < 10 ? '0' : '') + m;
}

/**
 * 月度赛季检查：只有「上月已通关 60 关」才在新的一月把关卡进度重置回第 1 关，
 * 没通关则保留当前关卡。积分/段位/贴纸/收藏册/签到永不重置。
 * 老存档首次检查只标记月份，不误触发重置。
 * 返回 {reset, month, badges?, bonus?}
 */
function seasonCheck(record, config, now) {
  if (!record) return { reset: false };
  var cur = monthKey(now);
  var seen = typeof record.seasonMonth === 'string' ? record.seasonMonth : '';
  if (!seen) {
    record.seasonMonth = cur;
    return { reset: false, month: cur };
  }
  if (seen >= cur) return { reset: false, month: cur };
  var prev = prevMonthKey(cur);
  var eg = (config && config.endgame) || {};
  // 无限关卡：当月通关满一章（chapterSize）才次月重置；封顶模式沿用 totalLevels
  var total = eg.totalLevels > 0 ? eg.totalLevels : (eg.chapterSize || 60);
  var passed = record.clearedMonth === prev && Math.round(Number(record.cleared) || 0) >= total;
  record.seasonMonth = cur;
  if (!passed) return { reset: false, month: cur };
  record.cleared = 0;
  record.clearedMonth = '';
  record.monthBadges = Math.max(0, Math.floor(Number(record.monthBadges) || 0)) + 1;
  var bonus = (config && config.season && config.season.bonusScore) || 50;
  addScore(record, bonus, config);
  return { reset: true, month: cur, badges: record.monthBadges, bonus: bonus };
}

/** 本地日期，格式 YYYY-MM-DD，用来判断今天有没有领过贴纸 */
function dayKey(now) {
  var d = new Date(now == null ? Date.now() : now);
  if (isNaN(d.getTime())) d = new Date();
  var m = d.getMonth() + 1;
  var day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
}

function shiftDayKey(now, delta) {
  var d = new Date(now == null ? Date.now() : now);
  if (isNaN(d.getTime())) d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + delta);
  return dayKey(d.getTime());
}

function dailyReward(config) {
  return Math.max(1, Math.floor(Number(config && config.daily && config.daily.stickerReward) || 3));
}

/** 每日签到积分：按连续签到天数 3/5/8 递增（封顶） */
function dailyScoreBonus(record, config) {
  var steps = (config && config.scoreRule && config.scoreRule.dailySteps) || [3, 5, 8];
  var streak = Math.max(1, Math.floor(Number(record && record.dailyStreak) || 1));
  var idx = Math.min(steps.length - 1, streak - 1);
  return Math.max(1, Math.floor(Number(steps[idx]) || steps[0]));
}

function stickerCap(config) {
  return Math.max(1, Math.floor(Number(config && config.stickerCap) || 200));
}

/** 往记录里加贴纸，超出上限的部分自动折成积分。返回 { added, overflowScore } */
function grantStickers(record, n, config) {
  var cap = stickerCap(config);
  var cur = Math.max(0, Math.floor(Number(record && record.stickers) || 0));
  var want = Math.max(0, Math.floor(Number(n) || 0));
  var added = Math.max(0, Math.min(want, cap - cur));
  record.stickers = cur + added;
  var overflow = want - added;
  var per = Math.max(0, Math.floor(Number(config && config.stickerToScore) || 0));
  var overflowScore = per > 0 && overflow > 0 ? overflow * per : 0;
  if (overflowScore > 0) record.score = Math.max(0, Number(record.score) || 0) + overflowScore;
  return { added: added, overflowScore: overflowScore };
}

function canClaimDaily(record, now) {
  return !record || record.dailyDate !== dayKey(now);
}

/** 领取今日贴纸+积分。同一天只能领一次；昨天领过则连续天数 +1，隔天未领则重新从 1 算。 */
function claimDaily(record, config, now) {
  if (!record || !canClaimDaily(record, now)) return 0;
  var today = dayKey(now);
  var yesterday = shiftDayKey(now, -1);
  record.dailyStreak = record.dailyDate === yesterday ? Math.max(1, (record.dailyStreak || 0) + 1) : 1;
  record.dailyDate = today;
  var n = dailyReward(config);
  grantStickers(record, n, config);
  record.score = Math.max(0, Number(record.score) || 0) + dailyScoreBonus(record, config);
  return n;
}

/** 道具按自然日清空：隔天背包清零、免费领取与广告次数重置；emergencyGiven 永久记住是否送过应急道具 */
function syncItemDay(record, now) {
  if (!record) return false;
  var today = dayKey(now);
  if (record.itemDate === today) return false;
  record.itemDate = today;
  record.itemClaimDate = '';
  record.itemAdDate = '';
  record.emergencyDate = '';
  record.items = { time: 0, ease: 0, hint: 0 };
  return true;
}

function itemIds(config) {
  var ids = (config && config.items && config.items.ids) || ['time', 'ease', 'hint'];
  return Array.isArray(ids) && ids.length ? ids : ['time', 'ease', 'hint'];
}

function itemStatus(record, config, now) {
  syncItemDay(record, now);
  var bag = record.items || { time: 0, ease: 0, hint: 0 };
  var total = 0;
  itemIds(config).forEach(function (id) { total += Math.max(0, Number(bag[id]) || 0); });
  return {
    canClaim: record.itemClaimDate !== dayKey(now),
    canAd: record.itemAdDate !== dayKey(now),
    emergencyGiven: !!record.emergencyGiven,
    emergencyToday: record.emergencyDate === dayKey(now),
    bag: bag,
    total: total
  };
}

function giveItem(record, id, config) {
  if (itemIds(config).indexOf(id) < 0) return false;
  if (!record.items) record.items = { time: 0, ease: 0, hint: 0 };
  record.items[id] = Math.min(9, Math.max(0, Math.floor(Number(record.items[id]) || 0)) + 1);
  return true;
}

/** 每日免费三选一领取 1 个道具 */
function claimDailyItem(record, id, config, now) {
  if (!record || itemStatus(record, config, now).canClaim === false) return false;
  if (!giveItem(record, id, config)) return false;
  record.itemClaimDate = dayKey(now);
  return true;
}

/** 看广告领贴纸：每日限 1 次，跨自然日自动重置 */
function canClaimStickerAd(record, now) {
  return !record || record.stickerAdDate !== dayKey(now);
}

/** 记录今日已看过贴纸广告；返回 false 表示今天已用过 */
function markStickerAdClaimed(record, now) {
  if (!record || !canClaimStickerAd(record, now)) return false;
  record.stickerAdDate = dayKey(now);
  return true;
}

/** 看完广告后三选一领取 1 个道具（每日限 1 次） */
function claimAdItem(record, id, config, now) {
  if (!record || itemStatus(record, config, now).canAd === false) return false;
  if (!giveItem(record, id, config)) return false;
  record.itemAdDate = dayKey(now);
  return true;
}

/** 分享得道具：按自然日限制次数，通关逆袭/拼好图鉴/今日补给共用同一额度 */
function shareRewardStatus(record, config, now) {
  var cfg = (config && config.share) || {};
  var limit = Math.max(0, Math.floor(Number(cfg.dailyLimit) || 3));
  var reward = Math.max(1, Math.floor(Number(cfg.itemReward) || 1));
  var today = dayKey(now);
  var used = (record && record.shareRewardDate === today)
    ? Math.max(0, Math.floor(Number(record.shareRewardCount) || 0)) : 0;
  return {
    reward: reward, limit: limit, used: used,
    left: Math.max(0, limit - used), canClaim: used < limit
  };
}

/** 领取一次分享道具奖励（降难度道具，隔天背包清空）；返回 { item, reward, left }，次数用完返回 null */
function claimShareReward(record, config, now, id) {
  var st = shareRewardStatus(record, config, now);
  if (!record || !st.canClaim) return null;
  itemStatus(record, config, now); // 跨天先清空昨日道具背包
  var ids = itemIds(config);
  var pick = id || ids[Math.floor(Math.random() * ids.length)];
  if (!giveItem(record, pick, config)) return null;
  var today = dayKey(now);
  if (record.shareRewardDate !== today) {
    record.shareRewardDate = today;
    record.shareRewardCount = 0;
  }
  record.shareRewardCount = (record.shareRewardCount || 0) + 1;
  return { item: pick, reward: st.reward, left: Math.max(0, st.left - 1) };
}

/** 首次卡关 5 次直接送应急道具；之后只引导主动领取，返回赠送的道具 id 或 null */
function grantEmergencyItem(record, config, now, id) {
  if (!record || record.emergencyGiven) return null;
  var pick = id || itemIds(config)[Math.floor(Math.random() * itemIds(config).length)];
  if (!giveItem(record, pick, config)) return null;
  record.emergencyGiven = true;
  record.emergencyDate = dayKey(now);
  return pick;
}

/** 把道具效果写进当局关卡参数：只改 params，不动 25 种规则判定 */
function applyItemToStage(stage, itemId, config) {
  if (!stage || !itemId || !stage.params) return stage;
  var p = JSON.parse(JSON.stringify(stage.params));
  var ic = (config && config.items) || {};
  if (itemId === 'time') {
    var bonus = Math.max(1, Number(ic.timeBonus) || 15);
    if (typeof p.time === 'number') p.time += bonus;
    if (typeof p.duration === 'number') p.duration += bonus;
    if (typeof p.window === 'number') p.window += bonus;
    if (typeof p.taps === 'number') p.taps += 2;
  } else if (itemId === 'ease') {
    var ratio = Math.min(1, Math.max(0.3, Number(ic.easeRatio) || 0.8));
    if (typeof p.count === 'number') p.count = Math.max(1, Math.ceil(p.count * ratio));
    if (typeof p.target === 'number') p.target = Math.max(1, Math.ceil(p.target * ratio));
    if (Array.isArray(p.colors)) {
      p.colors.forEach(function (c) {
        if (typeof c.count === 'number') c.count = Math.max(1, Math.ceil(c.count * ratio));
      });
    }
  } else if (itemId === 'hint') {
    ['minPop', 'minChain', 'minBurst', 'minSize'].forEach(function (k) {
      if (typeof p[k] === 'number') p[k] = 1;
    });
    if (typeof p.times === 'number') p.times = Math.max(1, p.times - 1);
    if (typeof p.laps === 'number') p.laps = Math.max(1, p.laps - 1);
    if (typeof p.minR === 'number') p.minR = Math.max(8, p.minR - 6);
  } else {
    return stage;
  }
  var next = JSON.parse(JSON.stringify(stage));
  next.params = p;
  next.boost = itemId;
  next.brief = describeStage(config, next);
  return next;
}

/** 打开首页时展示：今日贴纸、未完成形状、下一关、积分段位 */
function homeStatus(record, config, now) {
  var r = record || {};
  var reward = dailyReward(config);
  var canClaim = canClaimDaily(r, now);
  var streak = Math.max(0, Math.floor(Number(r.dailyStreak) || 0));
  var stickers = Math.max(0, Math.floor(Number(r.stickers) || 0));
  var wallCount = Array.isArray(r.wall) ? r.wall.length : 0;
  var albumCount = Array.isArray(r.walls) ? r.walls.length : 0;
  var finished = stageFinished(r.cleared, config);
  var stage = stageDef(config, r.cleared || 0);
  var rank = rankInfo(r.score, config);
  var chapter = chapterInfo(r.cleared || 0, config);
  var rebirth = rebirthCount(r.cleared || 0, config);
  var items = itemStatus(r, config, now);
  var wallLine = wallCount > 0
    ? ('画板已贴 ' + wallCount + ' 张，还没拼完')
    : (albumCount > 0
      ? ('画板是空的，收藏册里有 ' + albumCount + ' 幅作品')
      : '还没有作品，领了泡泡贴纸就能开拼');
  var stickerLine = stickers > 0
    ? ('手头还有 ' + stickers + ' 张泡泡贴纸')
    : (canClaim ? '先领今日泡泡贴纸，再去泡泡图鉴' : '闯关点开礼物泡泡，还能再收集');
  return {
    canClaim: canClaim,
    reward: reward,
    streak: streak,
    items: items,
    // 红点只跟随今日泡泡贴纸与今日道具，广告道具不计入
    supplyDot: canClaim || items.canClaim,
    stickers: stickers,
    wallCount: wallCount,
    albumCount: albumCount,
    level: stage.level,
    stageName: stage.name,
    score: rank.score,
    rank: rank,
    finished: finished,
    chapter: chapter.chapter,
    rebirth: rebirth,
    dailyTag: canClaim ? '今日限定 · 免费补给' : '今日补给',
    dailyLine: canClaim
      ? ('免费领 ' + reward + ' 张贴纸 + 道具，别错过！')
      : (streak > 1 ? ('今日已领，连续 ' + streak + ' 天') : '今日泡泡贴纸已领'),
    wallLine: wallLine,
    stickerLine: stickerLine,
    leaderboardOn: !!(config.leaderboard && config.leaderboard.enabled),
    stageLine: finished
      ? ('闯关已全部通关 · 共 ' + ((config.endgame && config.endgame.totalLevels) || 60) + ' 关')
      : ((r.cleared || 0) > 0 ? ('下一关 · 第 ' + chapter.chapter + ' 章 · 第 ' + stage.level + ' 关') : '从第 1 关开始'),
    playLabel: finished ? '进入无尽模式' : ((r.cleared || 0) > 0 ? ('继续第 ' + stage.level + ' 关') : '开始闯关')
  };
}

function normalizeWallItems(list, max) {
  var wall = [];
  if (!Array.isArray(list)) return wall;
  list.slice(0, max || 120).forEach(function (item) {
    if (!item) return;
    var x = Number(item.x);
    var y = Number(item.y);
    var hasPos = isFinite(x) && isFinite(y);
    var hasCell = typeof item.col === 'number' && typeof item.row === 'number'
      && isFinite(item.col) && isFinite(item.row);
    if (!hasPos && !hasCell) return;
    var next = {
      x: hasPos ? x : 0,
      y: hasPos ? y : 0,
      r: Math.max(4, Math.min(28, Number(item.r) || 16)),
      colorId: item.colorId || 'blue'
    };
    if (hasCell) {
      next.col = Math.max(0, Math.floor(item.col));
      next.row = Math.max(0, Math.floor(item.row));
    }
    wall.push(next);
  });
  return wall;
}

/**
 * 归一成绩记录：兼容旧累计分存档——玩法已改为闯关，旧 total 不再迁移，
 * 但保留玩家已选皮肤（若仍合法）。新存档字段：cleared / skin / relaxPopped。
 */
function normalizeItemBag(raw) {
  var out = { time: 0, ease: 0, hint: 0 };
  if (raw && typeof raw === 'object') {
    ['time', 'ease', 'hint'].forEach(function (k) {
      out[k] = Math.max(0, Math.min(9, Math.floor(Number(raw[k]) || 0)));
    });
  }
  return out;
}

function validDayKey(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function normalizeRecord(raw) {
  var r = raw || {};
  var cleared = Math.max(0, Number(r.cleared) || 0);
  var score = Math.max(0, Number(r.score) || 0);
  var relaxPopped = Math.max(0, Number(r.relaxPopped) || 0);
  var skin = null;
  if (r.skin !== null && r.skin !== undefined && isFinite(Number(r.skin))) {
    var si = Math.floor(Number(r.skin));
    if (si >= 0) skin = si;
  }
  var stickers = Math.max(0, Math.floor(Number(r.stickers) || 0));
  var wall = normalizeWallItems(r.wall, 120);
  var walls = [];
  if (Array.isArray(r.walls)) {
    r.walls.slice(0, 20).forEach(function (entry) {
      // 兼容旧存档：旧版直接存泡泡数组，新版存 { name, placed }
      var items = normalizeWallItems(Array.isArray(entry) ? entry : (entry && entry.placed), 120);
      if (items.length) walls.push({
        name: (!Array.isArray(entry) && entry && typeof entry.name === 'string')
          ? entry.name.replace(/\s+/g, '').slice(0, 4) : '',
        hidden: !Array.isArray(entry) && entry && !!entry.hidden,
        placed: items
      });
    });
  }
  var paintColor = typeof r.paintColor === 'string' && r.paintColor ? r.paintColor : 'blue';
  var freeName = typeof r.freeName === 'string' && r.freeName.replace(/\s+/g, '')
    ? r.freeName.replace(/\s+/g, '').slice(0, 4) : '自由拼';
  var selectedShape = r.selectedShape !== null && r.selectedShape !== undefined && isFinite(Number(r.selectedShape))
    ? Math.max(0, Math.floor(Number(r.selectedShape))) : 0;
  var dailyDate = typeof r.dailyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dailyDate) ? r.dailyDate : '';
  var dailyStreak = Math.max(0, Math.floor(Number(r.dailyStreak) || 0));
  // 星级存档：{ level: 1~3 } 映射，兼容缺失
  var stars = {};
  if (r.stars && typeof r.stars === 'object') {
    Object.keys(r.stars).forEach(function (k) {
      var v = Math.round(Number(r.stars[k]));
      if (isFinite(v) && v >= 1 && v <= 3) stars[k] = v;
    });
  }
  return {
    cleared: cleared,
    score: score,
    endlessBest: Math.max(0, Math.floor(Number(r.endlessBest) || 0)),
    skin: skin,
    relaxPopped: relaxPopped,
    stickers: stickers,
    wall: wall,
    walls: walls,
    paintColor: paintColor,
    freeName: freeName,
    selectedShape: selectedShape,
    dailyDate: dailyDate,
    dailyStreak: dailyStreak,
    feltBigCombo: !!r.feltBigCombo,
    visitedWall: !!r.visitedWall,
    lastDoubleOffer: typeof r.lastDoubleOffer === 'number' && isFinite(r.lastDoubleOffer)
      ? Math.max(0, Math.floor(r.lastDoubleOffer)) : -1,
    seasonMonth: typeof r.seasonMonth === 'string' && /^\d{4}-\d{2}$/.test(r.seasonMonth) ? r.seasonMonth : '',
    clearedMonth: typeof r.clearedMonth === 'string' && /^\d{4}-\d{2}$/.test(r.clearedMonth) ? r.clearedMonth : '',
    monthBadges: Math.max(0, Math.floor(Number(r.monthBadges) || 0)),
    stars: stars,
    rebirth: Math.max(0, Math.floor(Number(r.rebirth) || 0)),
    itemDate: validDayKey(r.itemDate),
    itemClaimDate: validDayKey(r.itemClaimDate),
    itemAdDate: validDayKey(r.itemAdDate),
    emergencyDate: validDayKey(r.emergencyDate),
    stickerAdDate: validDayKey(r.stickerAdDate),
    shareRewardDate: validDayKey(r.shareRewardDate),
    shareRewardCount: Math.max(0, Math.floor(Number(r.shareRewardCount) || 0)),
    emergencyGiven: !!r.emergencyGiven,
    items: normalizeItemBag(r.items),
    updatedAt: Math.max(0, Number(r.updatedAt) || 0)
  };
}

/** 云端与本地存档合并：按 updatedAt 取较新；时间相同取进度更高的一份，防倒退 */
function mergeRecords(localRaw, remoteRaw) {
  var a = normalizeRecord(localRaw);
  var b = normalizeRecord(remoteRaw);
  var useRemote;
  if (b.updatedAt !== a.updatedAt) {
    useRemote = b.updatedAt > a.updatedAt;
  } else {
    useRemote = b.cleared > a.cleared || (b.cleared === a.cleared && b.score > a.score);
  }
  return { record: useRemote ? b : a, from: useRemote ? 'cloud' : 'local' };
}

/** 通关后进入的乐园玩法：每 5 关一次，第 12 关留给无尽解锁。吹泡泡、吹爆、点破飘泡、拖进光圈轮流出现 */
function parkKind(cleared) {
  var n = Math.max(0, Math.round(Number(cleared) || 0));
  if (n <= 0 || n % 5 !== 0 || n === 12) return null;
  var kinds = ['blow', 'burst', 'pop', 'drag'];
  return kinds[(n / 5 - 1) % kinds.length];
}

/** 闯关中给一颗普通泡泡加上金泡泡或礼物泡泡。炸弹色不标记。 */
function maybeMarkSpecial(game, config, now, bombId, rng) {
  var rare = (config && config.rare) || {};
  var random = rng || Math.random;
  if (!game || !game.bubbles) return null;
  if (now - (game.lastSpecialAt || 0) < (rare.interval || 6500)) return null;
  var floating = game.bubbles.filter(function (b) { return b.state === FLOATING; });
  if (floating.some(function (b) { return b.special; })) return null;
  game.lastSpecialAt = now;
  if (random() > (rare.chance === undefined ? 0.72 : rare.chance)) return null;
  var candidates = floating.filter(function (b) {
    return !b.special && (!bombId || b.colorId !== bombId);
  });
  if (!candidates.length) return null;
  var bubble = candidates[Math.floor(random() * candidates.length)];
  var giftRatio = rare.giftRatio === undefined ? 0.5 : rare.giftRatio;
  bubble.special = random() < giftRatio ? 'gift' : 'gold';
  return bubble;
}

/** 一次爆破里带出的稀有泡泡效果 */
function specialFromPop(bubbles) {
  var gifts = 0;
  var gold = false;
  (bubbles || []).forEach(function (b) {
    if (!b) return;
    if (b.special === 'gift') gifts += 1;
    if (b.special === 'gold') gold = true;
  });
  return { gifts: gifts, gold: gold };
}

/** 通关数 → 等级信息（等级=通关数+1，即当前所在关卡） */
function levelInfo(cleared, config) {
  var titles = (config && config.titles) || [];
  var c = Math.max(0, Math.round(Number(cleared) || 0));
  var level = c + 1;
  var title = titles.length ? titles[Math.min(c, titles.length - 1)] : ('第 ' + level + ' 关');
  return { level: level, cleared: c, title: title };
}

/** 阿拉伯数字 0/1/2 → 罗马数字 Ⅰ/Ⅱ/Ⅲ（小阶展示） */
function romanStep(n) {
  return ['Ⅰ', 'Ⅱ', 'Ⅲ'][Math.max(0, Math.min(2, Math.floor(Number(n) || 0)))] || 'Ⅰ';
}

/** 无限成长阶数 → 罗马数字字符（Ⅰ 起，超过 12 转阿拉伯），用于「永恒泡 Ⅱ/Ⅲ/Ⅳ…」 */
function romanNumeral(n) {
  if (n < 1) return '';
  var chars = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ', 'Ⅻ'];
  if (n <= chars.length) return chars[n - 1];
  return String(n);
}

/** 累计积分 → 段位信息：36 阶（12 档×3 小阶）+ 永恒泡之后的无限成长 */
function rankInfo(score, config) {
  var ranks = (config && config.ranks) || [];
  var s = Math.max(0, Math.floor(Number(score) || 0));
  var idx = 0;
  for (var i = 0; i < ranks.length; i++) {
    if (s >= (ranks[i].min || 0)) idx = i;
  }
  var cur = ranks[idx] || { name: '萌芽泡', min: 0, tier: 0, step: 0, badge: '#B07B4F', emblem: 'ring', line: '' };
  var top = ranks[ranks.length - 1] || cur;
  var infStep = (config && config.rankInfinite && config.rankInfinite.stepScore) || 13000;

  // 超过最后一档「永恒泡 Ⅲ」后进入无限成长：永恒泡 Ⅱ/Ⅲ/Ⅳ… 每 infStep 分一阶
  var infinite = false;
  var infN = 0;
  if (idx >= ranks.length - 1 && s >= (top.min || 0)) {
    infN = Math.max(0, Math.floor((s - (top.min || 0)) / infStep));
    if (infN > 0) infinite = true;
  }

  var stepLabel, displayName, next, toNext, progress;
  if (infinite) {
    // 无限：名称为「永恒泡 Ⅱ/Ⅲ/Ⅳ…」（Ⅰ 为最后一档本身，从 Ⅱ 起）
    displayName = '永恒泡 ' + romanNumeral(infN + 1);
    stepLabel = romanNumeral(infN + 1);
    next = '永恒泡 ' + romanNumeral(infN + 2);
    var curInf = (top.min || 0) + infN * infStep;
    toNext = Math.max(0, (curInf + infStep) - s);
    progress = Math.max(0, Math.min(1, (s - curInf) / infStep));
  } else {
    var nextRank = ranks[idx + 1] || null;
    stepLabel = romanStep(cur.step);
    // 档首阶（step 0）显示纯档名；同档升到 Ⅱ/Ⅲ 才带罗马数字尾缀
    displayName = cur.name + (cur.step > 0 ? (' ' + stepLabel) : '');
    // 大档首阶（step 0）展示纯档名，档内升阶才带 Ⅰ/Ⅱ/Ⅲ 尾缀；下一阶是新的档则显示到该档进度
    if (!nextRank) {
      // 已在最高档「永恒泡 Ⅲ」，尚未进入无限：显示满进度
      next = null; toNext = 0; progress = 1;
    } else {
      var isSameTier = nextRank.tier === cur.tier;
      next = isSameTier ? (nextRank.name + ' ' + romanStep(nextRank.step)) : nextRank.name;
      toNext = Math.max(0, nextRank.min - s);
      progress = Math.max(0, Math.min(1, (s - cur.min) / (nextRank.min - cur.min)));
    }
  }

  return {
    index: idx,
    tier: cur.tier,
    step: cur.step,
    stepLabel: stepLabel,
    name: displayName,
    baseName: cur.name,
    badge: cur.badge,
    emblem: cur.emblem || 'ring',
    line: cur.line || '',
    score: s,
    next: next,
    nextMin: next ? (infinite ? ((top.min || 0) + (infN + 1) * infStep) : (ranks[idx + 1] ? ranks[idx + 1].min : null)) : null,
    toNext: toNext,
    progress: progress,
    infinite: infinite,
    infLevel: infinite ? infN + 1 : 0
  };
}

/** 加积分，返回是否升段位（新段位 index > 旧 index） */
function addScore(record, n, config) {
  var before = rankInfo(record.score, config).index;
  record.score = Math.max(0, Number(record.score) || 0) + Math.max(0, Math.floor(Number(n) || 0));
  var after = rankInfo(record.score, config).index;
  return { up: after > before, from: before, to: after, rank: rankInfo(record.score, config) };
}

/**
 * 通关弹窗的「看广告 积分翻倍」是否出现：随机且不频繁。
 * cleared 为本次通关后的已通关数；新手前 minLevel 关不打扰，两次出现至少间隔 minGap 关。
 */
function shouldOfferDouble(record, cleared, config, rng) {
  var opts = (config && config.doubleOffer) || {};
  var chance = opts.chance === undefined ? 0.28 : opts.chance;
  var minGap = opts.minGap === undefined ? 4 : opts.minGap;
  var minLevel = opts.minLevel === undefined ? 3 : opts.minLevel;
  var random = rng || Math.random;
  var n = Math.max(0, Math.floor(Number(cleared) || 0));
  if (n < minLevel) return false;
  var last = record && typeof record.lastDoubleOffer === 'number' ? record.lastDoubleOffer : -1;
  if (last >= 0 && n - last < minGap) return false;
  return random() < chance;
}

/** 一次 n 连爆的积分（n≥2 才计），金泡泡另算 */
/** 连爆阶梯积分：2-3连+1、4-6连+2、7-9连+3、10连以上+5；落单不计分 */
function comboScore(count, config) {
  var c = Math.floor(Number(count) || 0);
  if (c < 2) return 0;
  var rule = (config && config.scoreRule) || {};
  var tiers = rule.comboTiers;
  if (!Array.isArray(tiers) || tiers.length < 4) tiers = [1, 2, 3, 5];
  var idx = c >= 10 ? 3 : c >= 7 ? 2 : c >= 4 ? 1 : 0;
  return Math.max(0, Math.floor(Number(tiers[idx]) || 0));
}

/** 金泡泡积分 */
function goldScore(config) {
  return Math.max(0, Math.floor(Number(config && config.scoreRule && config.scoreRule.gold) || 5));
}

/** 通关一关的积分 */
function stageClearScore(config) {
  return Math.max(0, Math.floor(Number(config && config.scoreRule && config.scoreRule.perStage) || 10));
}

/**
 * 通关星级评价（1~3 星）：按剩余时间比例 + 本关最大连爆数综合。
 * 规则：时间星（剩余≥timeRatio[1]→3星，≥timeRatio[0]→2星，否则1星）+ 连爆星（≥comboStar[1]→3星，≥comboStar[0]→2星，否则1星）。
 * 最终星 = 时间星与连爆星的平均（四舍五入，至少 1 星）。
 */
function stageStars(stageState, config) {
  var opts = (config && config.endgame && config.endgame.stars) || {};
  var timeRatio = opts.timeRatio || [0.25, 0.5];
  var comboStar = opts.comboStar || [4, 8];
  var rule = (stageState && stageState.rule) || {};
  var timeLimit = rule.timeLimit || 0;
  var startedAt = (stageState && stageState.startedAt) || 0;
  var now = (stageState && stageState.now) || Date.now();
  // 时间星：无时限的关卡（keepChain 等）直接给满时间星
  var timeStar = 3;
  if (timeLimit > 0) {
    var remain = Math.max(0, timeLimit - (now - startedAt));
    var ratio = timeLimit > 0 ? remain / timeLimit : 0;
    timeStar = ratio >= timeRatio[1] ? 3 : ratio >= timeRatio[0] ? 2 : 1;
  }
  // 连爆星：本关最大连爆数
  var game = (stageState && stageState.game) || {};
  var maxCombo = Math.max(0, Math.round(Number(game.maxCombo) || 0));
  var combo = maxCombo >= comboStar[1] ? 3 : maxCombo >= comboStar[0] ? 2 : 1;
  var total = Math.max(1, Math.round((timeStar + combo) / 2));
  return { stars: total, timeStar: timeStar, comboStar: combo, maxCombo: maxCombo, remainRatio: timeLimit > 0 ? (Math.max(0, timeLimit - (now - startedAt)) / timeLimit) : 1 };
}

/** 转生次数（已完整通关的章数） */
function rebirthCount(cleared, config) {
  var eg = (config && config.endgame) || {};
  var size = Math.max(1, Math.floor(Number(eg.chapterSize) || 60));
  return Math.floor(Math.max(0, Math.round(Number(cleared) || 0)) / size);
}

/** 当前章集星门槛（首章 baseStar，每章 +starStep，封顶 maxStar） */
function rebirthStarGoal(rebirth, config) {
  var r = (config && config.endgame && config.endgame.rebirth) || {};
  var base = Math.max(1, Math.round(Number(r.baseStar) || 150));
  var step = Math.max(0, Math.round(Number(r.starStep) || 10));
  var cap = Math.max(base, Math.round(Number(r.maxStar) || 180));
  return Math.min(cap, base + rebirth * step);
}

/** 集齐一章内 star 总和（record.stars 为 { level: stars } 映射） */
function chapterStarSum(record, chapter, config) {
  var eg = (config && config.endgame) || {};
  var size = Math.max(1, Math.floor(Number(eg.chapterSize) || 60));
  var start = chapter * size + 1;
  var end = (chapter + 1) * size;
  var stars = (record && record.stars) || {};
  var sum = 0;
  for (var lv = start; lv <= end; lv++) {
    sum += Math.max(0, Math.min(3, Math.round(Number(stars[lv]) || 0)));
  }
  return sum;
}

/** 通关后转生奖励：皮肤名 + 称号 + 积分加成（按转生次数） */
function rebirthReward(rebirth, config) {
  var r = (config && config.endgame && config.endgame.rebirth) || {};
  var step = Math.max(0, Number(r.bonusScoreStep) || 0.05);
  var cap = Math.max(0, Number(r.bonusScoreCap) || 0.30);
  var bonus = Math.min(cap, rebirth * step);
  var skins = ['轮回·青', '轮回·紫', '轮回·金', '轮回·虹', '轮回·曜', '轮回·极'];
  var titles = ['轮回者', '二周目', '三转高手', '四转达人', '五转宗师', '六转传奇'];
  var idx = Math.min(rebirth - 1, skins.length - 1);
  return {
    rebirth: rebirth,
    skin: skins[Math.max(0, idx)],
    title: rebirth > titles.length ? ('第 ' + rebirth + ' 转') : titles[Math.max(0, idx)],
    bonus: bonus,
    bonusPct: Math.round(bonus * 100)
  };
}

/** 章节信息：无限关卡下每 chapterSize 关 = 1 章，章节名循环 */
function chapterInfo(cleared, config) {
  var eg = (config && config.endgame) || {};
  var size = Math.max(1, Math.floor(Number(eg.chapterSize) || 60));
  var names = eg.chapterNames || [];
  var total = Math.floor(Number(eg.totalLevels) || 0);  // 0 = 无限关卡
  var level = Math.max(1, Math.round(Number(cleared) || 0) + 1);
  // 无限模式：章数随关卡无限增长；封顶模式（totalLevels>0）章数有限
  var chapter = Math.floor((level - 1) / size) + 1;
  var totalChapters = total > 0 ? Math.ceil(total / size) : Infinity;
  return {
    chapter: chapter,
    chapters: totalChapters,
    size: size,
    total: total,
    name: names[(chapter - 1) % names.length] || ('第 ' + chapter + ' 章'),
    done: Math.max(0, Math.round(Number(cleared) || 0))
  };
}

/** 闯关线是否已通关：totalLevels=0 表示无限关卡，永不 finished */
function stageFinished(cleared, config) {
  var eg = (config && config.endgame) || {};
  var total = Math.max(0, Math.floor(Number(eg.totalLevels) || 0));
  if (total <= 0) return false; // 无限关卡
  return Math.round(Number(cleared) || 0) >= total;
}

/** 是否还能开闯关（无限关卡恒为 true） */
function canStartStage(cleared, config) {
  return !stageFinished(cleared, config);
}

/** 第 cleared 关（0-based，即已通关 cleared 关后要打的下一关）的关卡定义 */
function stageDef(config, cleared) {
  var stages = config.stages || [];
  if (!stages.length) {
    return { rule: 'clearColor', name: '第 ' + (cleared + 1) + ' 关', theme: 0,
      params: { color: 'red', count: 5, time: 60 }, level: cleared + 1, loop: 0 };
  }
  var idx = cleared % stages.length;
  var base = stages[idx];
  var loop = Math.floor(cleared / stages.length);
  // 难度起点前移：玩法轮次 loop 不变，缩放时叠加 startLoop（0=原始难度曲线）
  var scale = config.stageScale || {};
  var startLoop = Math.max(0, Math.round(Number(scale.startLoop) || 0));
  // maxLoop 封顶缩放：闯关线 36 关后难度趋平，后期不难到玩不下去
  var maxLoop = Math.round(Number(scale.maxLoop) || 0);
  var effLoop = loop + startLoop;
  if (maxLoop > 0) effLoop = Math.min(effLoop, maxLoop);
  var params = scaleParams(base.params, effLoop, scale);
  var stage = { rule: base.rule, name: base.name, theme: base.theme, brief: base.brief, params: params, level: cleared + 1, loop: loop };
  stage.brief = describeStage(config, stage);
  return stage;
}

/** 按当前关卡参数生成说明，循环加难后数字跟着变 */
function describeStage(config, stage) {
  if (!stage) return '';
  var p = stage.params || {};
  switch (stage.rule) {
    case 'clearColor':
      return '等' + colorName(config, p.color) + '够多再戳，一次至少' + (p.minPop || 1) + '个，凑满' + p.count + '个';
    case 'dualColor':
      return (p.colors || []).map(function (c) { return colorName(config, c.color); }).join('和') + '分别凑满，两边分开算';
    case 'chainTimes':
      return '完成' + p.times + '次同色连爆，每次至少连' + p.minChain + '个';
    case 'avoidColor':
      return '一次至少戳破' + (p.minPop || 1) + '个才计数，凑满' + p.count + '个，' + colorName(config, p.bomb) + '是炸弹，碰到就失败';
    case 'bigChain':
      return '制造' + p.times + '次大连爆，一次至少爆' + p.minSize + '个';
    case 'speed':
      return '限时戳破' + p.count + '个，同色连爆都算进去';
    case 'orderColor':
      return '按' + (p.order || []).map(function (c) { return colorShort(c); }).join('→') + '走' + (p.laps || 1) + '轮，每次至少' + (p.minBurst || 3) + '个；点错清零，点起始色可重来';
    case 'clearScreen':
      return '这关只爆挨着的同色，不补泡，清完屏幕';
    case 'triColor':
      return (p.colors || []).map(function (c) { return colorShort(c.color); }).join('、') + '分别凑满' + ((p.colors && p.colors[0] && p.colors[0].count) || 0) + '个';
    case 'precise':
      return '只有' + p.taps + '次机会，' + colorName(config, p.color) + '要凑满' + p.count + '个';
    case 'keepChain':
      return '撑满' + p.duration + '秒，每' + p.window + '秒内必须再连爆一次';
    case 'avoidOrder':
      return '按' + (p.order || []).map(function (c) { return colorShort(c); }).join('→') + '走' + (p.laps || 1) + '轮，每次至少' + (p.minBurst || 3) + '个，' + colorName(config, p.bomb) + '炸弹不能碰';
    case 'bigBubble':
      return '只戳够大的' + colorName(config, p.color) + '，小的点了也不算，凑满' + p.count + '个';
    case 'mustChain':
      return '同色连爆' + p.times + '次，每次至少' + p.minChain + '个，落单不计次';
    case 'switchTarget':
      return '按' + (p.colors || []).map(function (c) { return colorShort(c.color); }).join('→') + '依次凑满，当前颜色会多一些，这关只爆挨着的同色';
    case 'bombBig':
      return '制造' + p.times + '次大连爆，一次至少' + p.minSize + '个，' + colorName(config, p.bomb) + '炸弹不能碰';
    case 'focusColor':
      return '戳' + colorName(config, p.color) + '凑满' + p.count + '个，戳到别的颜色进度清零';
    case 'tinyBubble':
      return '只戳小小的' + colorName(config, p.color) + '，大了点了也不算，凑满' + p.count + '个';
    case 'pairChain':
      return '同一颜色连续两次连爆（每次至少' + p.minChain + '个）记1对，凑齐' + p.pairs + '对';
    case 'chainScore':
      return '连爆积分达到' + p.target + '分，每次连爆（至少' + p.minChain + '个）按个数计分';
    case 'shuffleBomb': {
      var bombNames = (p.bombColors || []).map(function (c) { return colorName(config, c); }).join('和');
      return '炸弹颜色每' + (p.swapEvery || 10) + '秒在' + bombNames + '之间轮换，一次至少' + (p.minPop || 1) + '个，凑满' + p.count + '个';
    }
    case 'ninjaHold':
      return '坚持' + p.duration + '秒忍住不戳，最多只能戳破' + p.tolerance + '颗';
    case 'lockColor':
      return '第一击锁定本关颜色，一次至少' + (p.minPop || 1) + '个，凑满' + p.count + '个';
    case 'frenzy':
      return '泡泡下落加倍，限时戳满' + p.count + '个';
    case 'overtime':
      return '初始' + p.time + '秒，每次连爆至少' + p.minChain + '个加' + (p.bonus || 4) + '秒，戳满' + p.count + '个';
    default:
      return stage.brief || '';
  }
}

/** 关卡页只展示当前这一轮的关卡，关卡号跟真实进度一致；超过 60 关终点的不展示 */
function roundStages(config, cleared) {
  var stages = (config && config.stages) || [];
  var n = stages.length || 12;
  var eg = (config && config.endgame) || {};
  var total = Math.max(0, Math.floor(Number(eg.totalLevels) || 0));
  var level = Math.max(1, Math.round(Number(cleared) || 0) + 1);
  // 无限模式：展示当前章节内 60 关（从本章第 1 关到本章末）；封顶模式：到 totalLevels 为止
  var upper = total > 0 ? total : (Math.floor((level - 1) / n) + 1) * n;
  var loop = Math.floor((Math.min(level, upper) - 1) / n);
  var start = loop * n;
  return stages.map(function (st, i) {
    var lv = start + i + 1;
    if (lv > upper) return null;
    var def = stageDef(config, start + i);
    return { level: def.level, name: def.name, theme: def.theme, loop: def.loop, brief: def.brief };
  }).filter(function (st) { return !!st; });
}

/** 难度缩放：按累计轮数加码目标、收紧时限，精准击和连击窗口也会跟着变；起点由 stageScale.startLoop 决定 */
function scaleParams(params, loop, scale) {
  if (!loop || !scale) return params;
  var p = JSON.parse(JSON.stringify(params));
  var cs = scale.countStep || 1;
  var ts = scale.timeStep || 3;
  var tf = scale.timeFloor || 30;
  if (typeof p.count === 'number') p.count += cs * loop;
  if (typeof p.target === 'number') p.target += cs * loop;
  if (Array.isArray(p.colors)) p.colors.forEach(function (c) { c.count += cs * loop; });
  if (typeof p.times === 'number') p.times += cs * loop;
  if (typeof p.time === 'number') p.time = Math.max(tf, p.time - ts * loop);
  if (typeof p.taps === 'number') p.taps = Math.max(3, p.taps - loop);
  if (typeof p.duration === 'number') p.duration = Math.max(tf, p.duration - ts * loop);
  if (typeof p.window === 'number') p.window = Math.max(5, p.window - loop);
  if (typeof p.minSize === 'number') p.minSize = Math.min(10, p.minSize + loop);
  if (typeof p.minChain === 'number' && stageNeedsChainScale(p)) p.minChain = Math.min(8, p.minChain + (loop > 1 ? 1 : 0));
  if (typeof p.minBurst === 'number') p.minBurst = Math.min(5, p.minBurst + (loop > 1 ? 1 : 0));
  if (typeof p.minPop === 'number') p.minPop = Math.min(8, p.minPop + loop);
  if (typeof p.minR === 'number') p.minR = Math.min(38, p.minR + loop);
  return p;
}

function stageNeedsChainScale(p) {
  return typeof p.times === 'number' && typeof p.minChain === 'number' && p.minChain >= 3;
}

/** 关卡主题对象（背景+主色+光斑） */
function themeForStage(config, stage) {
  var themes = config.themes || [];
  if (!themes.length) return config.theme;
  return themes[stage.theme % themes.length];
}

/** 皮肤索引是否已解锁：通关第 (index+1) 关即解锁 themes[index] */
function isSkinUnlocked(index, cleared, config) {
  var themes = (config && config.themes) || [];
  return index >= 0 && index < themes.length && cleared >= index + 1;
}

/** 当前生效皮肤：玩家选了已解锁的就用它（解压/无尽模式），否则 null（闯关由关卡主题决定） */
function equippedSkin(record, cleared, config) {
  var themes = (config && config.themes) || [];
  if (!themes.length) return null;
  var picked = record && typeof record.skin === 'number' ? record.skin : -1;
  if (picked >= 0 && picked < themes.length && isSkinUnlocked(picked, cleared, config)) return themes[picked];
  return null;
}

/**
 * 构建关卡规则对象。统一接口：
 *   mainColor     驱动批次主色（让目标色占多数），null=随机
 *   timeLimit     限时(ms)，0=不限
 *   isRelax       是否解压关（到时自动结束，不算失败）
 *   beforePop(bubble, now)  戳击瞬间、popColor 前调用，返回 'fail' 则本关失败
 *   onTap(now)             命中泡泡后调用（用于计数戳击次数）
 *   onPop(result, now)     popColor 后调用，更新进度
 *   checkWin(game, now)    是否通关
 *   checkFail(game, now)   是否失败（规则自定义，如碰炸弹）
 *   hud(game, now)         { target, progress, ratio, chainWindow? }
 */
function buildRule(stage, config, now) {
  var p = stage.params;
  var timeLimit = (p.time || 0) * 1000;
  var none = function () {};
  var noop = { mainColor: null, timeLimit: timeLimit, isRelax: false,
    beforePop: null, onTap: null, onPop: none, checkWin: function () { return false; },
    checkFail: function () { return false; }, hud: function () { return { target: '', progress: '', ratio: 0 }; } };

  switch (stage.rule) {
    // 1. 色彩入门：戳破指定色 N 个
    case 'clearColor': {
      var popped = 0;
      var minPop = p.minPop || 1;
      return {
        mainColor: p.color, timeLimit: timeLimit, isRelax: false,
        hint: '等' + colorName(config, p.color) + '够多再戳 · 一次至少' + minPop + '个',
        beforePop: null, onTap: null,
        onPop: function (r) { if (r.colorId === p.color && r.count >= minPop) popped += r.count; },
        checkWin: function () { return popped >= p.count; },
        checkFail: function () { return false; },
        hud: function () { return { target: colorName(config, p.color) + ' ×' + p.count + ' · 一次≥' + minPop, progress: popped + '/' + p.count, ratio: Math.min(1, popped / p.count), chips: [{ colorId: p.color }] }; }
      };
    }
    // 2. 双色挑战：两色各达 count
    case 'dualColor': {
      var targets = p.colors.map(function (c) { return { color: c.color, count: c.count, got: 0 }; });
      return {
        mainColor: p.colors[0].color, timeLimit: timeLimit, isRelax: false,
        beforePop: null, onTap: null,
        onPop: function (r) { targets.forEach(function (t) { if (t.color === r.colorId) t.got = Math.min(t.count, t.got + r.count); }); },
        checkWin: function () { return targets.every(function (t) { return t.got >= t.count; }); },
        checkFail: function () { return false; },
        hud: function () {
          var goal = targets.map(function (t) { return colorShort(t.color) + '×' + t.count; }).join(' ');
          var txt = targets.map(function (t) { return colorShort(t.color) + t.got + '/' + t.count; }).join(' ');
          var sum = targets.reduce(function (a, t) { return a + Math.min(1, t.got / t.count); }, 0);
          var goals = targets.map(function (t) { return { colorId: t.color, got: t.got, count: t.count }; });
          return { target: goal, progress: txt, ratio: sum / targets.length, goals: goals, chips: targets.map(function (t) { return { colorId: t.color }; }) };
        }
      };
    }
    // 3. 连爆起步：完成 X 次同色连爆（每次≥minChain）
    case 'chainTimes': {
      var times = 0;
      return {
        mainColor: null, timeLimit: timeLimit, isRelax: false,
        beforePop: null, onTap: null,
        onPop: function (r) { if (r.count >= p.minChain) times++; },
        checkWin: function () { return times >= p.times; },
        checkFail: function () { return false; },
        hud: function () { return { target: '连爆 ' + p.times + ' 次(每次≥' + p.minChain + ')', progress: times + '/' + p.times, ratio: Math.min(1, times / p.times) }; }
      };
    }
    // 4. 避雷指南：戳破 count 个，但 bomb 色是炸弹不能碰
    case 'avoidColor': {
      var got = 0;
      var minPop2 = p.minPop || 1;
      var safeMain = (config.colors[0] && config.colors[0].id) || 'red';
      if (safeMain === p.bomb) safeMain = (config.colors[1] && config.colors[1].id) || 'yellow';
      return {
        mainColor: safeMain, timeLimit: timeLimit, isRelax: false,
        hint: '一次至少' + minPop2 + '个才计数 · 避开炸弹',
        beforePop: function (bubble) { if (bubble.colorId === p.bomb) return 'fail'; return null; },
        onTap: null,
        onPop: function (r) { if (r.count >= minPop2) got += r.count; },
        checkWin: function () { return got >= p.count; },
        checkFail: function () { return false; },
        hud: function () { return { target: '戳破 ' + p.count + ' · 一次≥' + minPop2 + ' · 避开炸弹色', progress: got + '/' + p.count, ratio: Math.min(1, got / p.count), chips: [{ colorId: p.bomb, bomb: true }] }; }
      };
    }
    // 5. 大爆炸：完成 X 次一次爆≥minSize
    case 'bigChain': {
      var big = 0;
      return {
        mainColor: null, timeLimit: timeLimit, isRelax: false,
        beforePop: null, onTap: null,
        onPop: function (r) { if (r.count >= p.minSize) big++; },
        checkWin: function () { return big >= p.times; },
        checkFail: function () { return false; },
        hud: function () { return { target: '大连爆 ' + p.times + ' 次(每次≥' + p.minSize + ')', progress: big + '/' + p.times, ratio: Math.min(1, big / p.times) }; }
      };
    }
    // 6. 极速时刻：限时内戳破 count 个
    case 'speed': {
      var done = 0;
      return {
        mainColor: null, timeLimit: timeLimit, isRelax: false,
        beforePop: null, onTap: null,
        onPop: function (r) { done += r.count; },
        checkWin: function () { return done >= p.count; },
        checkFail: function () { return false; },
        hud: function () { return { target: '戳破 ' + p.count + ' 个', progress: done + '/' + p.count, ratio: Math.min(1, done / p.count) }; }
      };
    }
    // 7. 顺序色：按 order 顺序各爆一次；点错只重退到本轮起点，不再整局清零
    case 'orderColor': {
      var oi = 0;
      var needBurst = p.minBurst || 3;
      var laps = p.laps || 1;
      var total = p.order.length * laps;
      function wantColor() { return p.order[oi % p.order.length]; }
      function lapStart() { return oi - (oi % p.order.length); }
      return {
        mainColor: p.order[0], timeLimit: timeLimit, isRelax: false,
        beforePop: null, onTap: null,
        onPop: function (r) {
          if (oi >= total) return;
          if (r.colorId === wantColor()) {
            if (r.count >= needBurst) oi++;
          } else if (r.colorId === p.order[0]) {
            oi = lapStart() + (r.count >= needBurst ? 1 : 0);
          } else {
            oi = lapStart();
          }
        },
        checkWin: function () { return oi >= total; },
        checkFail: function () { return false; },
        hud: function () {
          var lap = Math.min(laps, Math.floor(oi / p.order.length) + 1);
          var step = oi % p.order.length;
          var doneLap = oi >= total;
          var seq = p.order.map(function (c, i) {
            if (doneLap || i < step) return '✓' + colorShort(c);
            return colorShort(c);
          }).join('→');
          return { target: '顺序' + lap + '/' + laps + '轮 · 每次至少' + needBurst + '个', progress: seq, ratio: oi / total };
        }
      };
    }
    // 8. 清屏：只爆挨着的同色，不补泡，清到 0
    case 'clearScreen': {
      var startCount = (config.bubble && config.bubble.maxCount) || 28;
      return {
        mainColor: null, timeLimit: timeLimit, isRelax: false, noRespawn: true, localPop: true,
        hint: '这关只爆挨着的同色 · 清完屏幕',
        beforePop: null, onTap: null,
        onPop: none,
        checkWin: function (game) { return floatingCount(game) <= 0; },
        checkFail: function () { return false; },
        hud: function (game) {
          var n = floatingCount(game);
          return { target: '清完屏幕', progress: '还剩 ' + n, ratio: Math.min(1, Math.max(0, (startCount - n) / startCount)) };
        }
      };
    }
    // 9. 三色盛宴：三色各达 count
    case 'triColor': {
      var t3 = p.colors.map(function (c) { return { color: c.color, count: c.count, got: 0 }; });
      return {
        mainColor: p.colors[0].color, timeLimit: timeLimit, isRelax: false,
        beforePop: null, onTap: null,
        onPop: function (r) { t3.forEach(function (t) { if (t.color === r.colorId) t.got = Math.min(t.count, t.got + r.count); }); },
        checkWin: function () { return t3.every(function (t) { return t.got >= t.count; }); },
        checkFail: function () { return false; },
        hud: function () {
          var goal = t3.map(function (t) { return colorShort(t.color) + '×' + t.count; }).join(' ');
          var txt = t3.map(function (t) { return colorShort(t.color) + t.got + '/' + t.count; }).join(' ');
          var sum = t3.reduce(function (a, t) { return a + Math.min(1, t.got / t.count); }, 0);
          var goals3 = t3.map(function (t) { return { colorId: t.color, got: t.got, count: t.count }; });
          return { target: goal, progress: txt, ratio: sum / t3.length, goals: goals3, chips: t3.map(function (t) { return { colorId: t.color }; }) };
        }
      };
    }
    // 10. 精准5击：限 taps 次内完成目标色 count
    case 'precise': {
      var taps = 0, hit = 0;
      return {
        mainColor: p.color, timeLimit: timeLimit, isRelax: false,
        beforePop: null,
        onTap: function () { taps++; },
        onPop: function (r) { if (r.colorId === p.color) hit += r.count; },
        checkWin: function () { return hit >= p.count; },
        checkFail: function () { return taps >= p.taps && hit < p.count; },
        revive: function () { taps = Math.max(0, p.taps - 2); },
        hud: function () { return { target: colorName(config, p.color) + '×' + p.count + ' · 仅' + p.taps + '击', progress: hit + '/' + p.count + ' (击' + taps + '/' + p.taps + ')', ratio: Math.min(1, hit / p.count), chips: [{ colorId: p.color }] }; }
      };
    }
    // 11. 连击不间断：维持 duration 秒，每 window 秒内必须再连爆一次(≥minChain)
    case 'keepChain': {
      var last = now, start = now;
      return {
        mainColor: null, timeLimit: p.duration * 1000, isRelax: false,
        beforePop: null, onTap: null,
        onPop: function (r, t) { if (r.count >= p.minChain) last = t; },
        checkWin: function (game, t) { return t - start >= p.duration * 1000; },
        checkFail: function (game, t) { return t - last > p.window * 1000 && t - start > 500; },
        revive: function (t) { last = t; },
        hud: function (game, t) {
          var hold = Math.min(p.duration, (t - start) / 1000);
          var remain = Math.max(0, p.window - (t - last) / 1000);
          return {
            target: '每 ' + p.window + 's 连爆(≥' + p.minChain + ')',
            progress: Math.round(hold) + 's · 剩' + remain.toFixed(1) + 's',
            ratio: hold / p.duration
          };
        }
      };
    }
    // 12. 终极混搭：按顺序爆色，同时避开炸弹；点错只重退到本轮起点
    case 'avoidOrder': {
      var oi2 = 0;
      var needBurst2 = p.minBurst || 3;
      var laps2 = p.laps || 1;
      var total2 = p.order.length * laps2;
      function wantColor2() { return p.order[oi2 % p.order.length]; }
      function lapStart2() { return oi2 - (oi2 % p.order.length); }
      return {
        mainColor: p.order[0], timeLimit: timeLimit, isRelax: false,
        beforePop: function (bubble) { if (bubble.colorId === p.bomb) return 'fail'; return null; },
        onTap: null,
        onPop: function (r) {
          if (oi2 >= total2) return;
          if (r.colorId === wantColor2()) {
            if (r.count >= needBurst2) oi2++;
          } else if (r.colorId === p.order[0]) {
            oi2 = lapStart2() + (r.count >= needBurst2 ? 1 : 0);
          } else {
            oi2 = lapStart2();
          }
        },
        checkWin: function () { return oi2 >= total2; },
        checkFail: function () { return false; },
        hud: function () {
          var lap = Math.min(laps2, Math.floor(oi2 / p.order.length) + 1);
          var step = oi2 % p.order.length;
          var doneLap = oi2 >= total2;
          var seq = p.order.map(function (c, i) {
            if (doneLap || i < step) return '✓' + colorShort(c);
            return colorShort(c);
          }).join('→');
          return {
            target: '顺序' + lap + '/' + laps2 + '轮 · 避开「' + colorName(config, p.bomb) + '」',
            progress: seq,
            ratio: oi2 / total2
          };
        }
      };
    }
    // 13. 只戳大泡：目标色里只有够大的才计数
    case 'bigBubble': {
      var bigGot = 0;
      var tappedBig = false;
      return {
        mainColor: p.color, timeLimit: timeLimit, isRelax: false, localPop: true,
        hint: '只戳够大的' + colorName(config, p.color) + ' · 小的点了也不算',
        beforePop: function (bubble) {
          if (bubble.colorId === p.color && bubble.r < p.minR) return 'ignore';
          tappedBig = bubble.colorId === p.color && bubble.r >= p.minR;
          return null;
        },
        onTap: null,
        onPop: function (r) {
          if (!tappedBig || r.colorId !== p.color) return;
          (r.bubbles || []).forEach(function (b) {
            if (b && b.r >= p.minR) bigGot++;
          });
        },
        checkWin: function () { return bigGot >= p.count; },
        checkFail: function () { return false; },
        hud: function () {
          return { target: '大' + colorName(config, p.color) + ' ×' + p.count + ' · 小的不算', progress: bigGot + '/' + p.count, ratio: Math.min(1, bigGot / p.count), chips: [{ colorId: p.color }] };
        }
      };
    }
    // 14. 连爆冲锋：同色全屏连爆，落单不计次也不失败（放宽原「不许落单」，挫败感来源已移除）
    case 'mustChain': {
      var chainGot = 0;
      return {
        mainColor: null, timeLimit: timeLimit, isRelax: false,
        hint: '点一颗，屏幕上同色一起爆 · 凑够' + p.minChain + '个才计次',
        beforePop: null, onTap: null,
        onPop: function (r) {
          if (r.count >= p.minChain) chainGot++;
        },
        checkWin: function () { return chainGot >= p.times; },
        checkFail: function () { return false; },
        hud: function () {
          return { target: '连爆 ' + p.times + ' 次(每次≥' + p.minChain + ') · 落单不计次', progress: chainGot + '/' + p.times, ratio: Math.min(1, chainGot / p.times) };
        }
      };
    }
    // 15. 换色收集：当前颜色凑满后才换下一种
    case 'switchTarget': {
      var steps = p.colors.map(function (c) { return { color: c.color, count: c.count, got: 0 }; });
      var step = 0;
      var api = {
        mainColor: steps[0].color, timeLimit: timeLimit, isRelax: false, localPop: true,
        hint: '按顺序凑色 · 当前颜色会多一些 · 只爆挨着的同色',
        beforePop: null, onTap: null,
        onPop: function (r) {
          var cur = steps[step];
          if (!cur || r.colorId !== cur.color) return;
          cur.got = Math.min(cur.count, cur.got + r.count);
          if (cur.got >= cur.count && step < steps.length - 1) {
            step++;
            api.mainColor = steps[step].color;
          }
        },
        checkWin: function () { return steps.every(function (t) { return t.got >= t.count; }); },
        checkFail: function () { return false; },
        hud: function () {
          var cur = steps[Math.min(step, steps.length - 1)];
          var txt = steps.map(function (t, i) { return (i < step ? '✓' : '') + colorShort(t.color) + t.got + '/' + t.count; }).join(' ');
          var goals = steps.map(function (t, i) { return { colorId: t.color, got: t.got, count: t.count, done: i < step }; });
          return { target: '先凑' + colorName(config, cur.color) + ' ×' + cur.count, progress: txt, ratio: steps.reduce(function (a, t) { return a + Math.min(1, t.got / t.count); }, 0) / steps.length, goals: goals };
        }
      };
      return api;
    }
    // 16. 避雷大连爆：大连爆同时避开炸弹
    case 'bombBig': {
      var bombBig = 0;
      var bombMain = (config.colors[0] && config.colors[0].id) || 'red';
      if (bombMain === p.bomb) bombMain = (config.colors[1] && config.colors[1].id) || 'yellow';
      return {
        mainColor: bombMain, timeLimit: timeLimit, isRelax: false,
        beforePop: function (bubble) { if (bubble.colorId === p.bomb) return 'fail'; return null; },
        onTap: null,
        onPop: function (r) { if (r.count >= p.minSize) bombBig++; },
        checkWin: function () { return bombBig >= p.times; },
        checkFail: function () { return false; },
        hud: function () {
          return { target: '大连爆 ' + p.times + ' 次 · 避开炸弹色', progress: bombBig + '/' + p.times, ratio: Math.min(1, bombBig / p.times), chips: [{ colorId: p.bomb, bomb: true }] };
        }
      };
    }
    // 17. 专注单色：戳错颜色进度清零
    case 'focusColor': {
      var focusGot = 0;
      return {
        mainColor: p.color, timeLimit: timeLimit, isRelax: false,
        hint: '戳错颜色会清零 · 稳住手',
        beforePop: null, onTap: null,
        onPop: function (r) { if (r.colorId === p.color) focusGot += r.count; else focusGot = 0; },
        checkWin: function () { return focusGot >= p.count; },
        checkFail: function () { return false; },
        hud: function () {
          return { target: colorName(config, p.color) + ' ×' + p.count + ' · 戳错清零', progress: focusGot + '/' + p.count, ratio: Math.min(1, focusGot / p.count), chips: [{ colorId: p.color }] };
        }
      };
    }
    // 18. 只戳小泡：目标色里只有够小的才计数（与「只戳大泡」反向）
    case 'tinyBubble': {
      var tinyGot = 0;
      var tappedTiny = false;
      return {
        mainColor: p.color, timeLimit: timeLimit, isRelax: false, localPop: true,
        hint: '只戳小小的 · 大的点了也不算',
        beforePop: function (bubble) {
          if (bubble.colorId === p.color && bubble.r >= p.maxR) return 'ignore';
          tappedTiny = bubble.colorId === p.color && bubble.r < p.maxR;
          return null;
        },
        onTap: null,
        onPop: function (r) {
          if (!tappedTiny || r.colorId !== p.color) return;
          (r.bubbles || []).forEach(function (b) {
            if (b && b.r < p.maxR) tinyGot++;
          });
        },
        checkWin: function () { return tinyGot >= p.count; },
        checkFail: function () { return false; },
        hud: function () {
          return { target: '小' + colorName(config, p.color) + ' ×' + p.count + ' · 大的不算', progress: tinyGot + '/' + p.count, ratio: Math.min(1, tinyGot / p.count), chips: [{ colorId: p.color }] };
        }
      };
    }
    // 19. 成对连爆：同一颜色连续两次达标连爆才记 1 对；小连爆打断
    case 'pairChain': {
      var pairs = 0;
      var lastChain = null;
      return {
        mainColor: null, timeLimit: timeLimit, isRelax: false,
        hint: '同一颜色连着爆两次才成对 · 中断重来',
        beforePop: null, onTap: null,
        onPop: function (r) {
          if (r.count >= p.minChain) {
            if (lastChain === r.colorId) pairs++;
            lastChain = r.colorId;
          } else {
            lastChain = null;
          }
        },
        checkWin: function () { return pairs >= p.pairs; },
        checkFail: function () { return false; },
        hud: function () {
          return { target: '成对连爆 ' + p.pairs + ' 对(每次≥' + p.minChain + ')', progress: pairs + '/' + p.pairs, ratio: Math.min(1, pairs / p.pairs) };
        }
      };
    }
    // 20. 连爆积分赛：只有达标连爆按个数计分，累计到 target
    case 'chainScore': {
      var chainPts = 0;
      return {
        mainColor: null, timeLimit: timeLimit, isRelax: false,
        hint: '落单不计分 · 连爆越多分越高',
        beforePop: null, onTap: null,
        onPop: function (r) { if (r.count >= p.minChain) chainPts += r.count; },
        checkWin: function () { return chainPts >= p.target; },
        checkFail: function () { return false; },
        hud: function () {
          return { target: '连爆积分 ' + p.target + ' 分(每次≥' + p.minChain + ')', progress: chainPts + '/' + p.target, ratio: Math.min(1, chainPts / p.target) };
        }
      };
    }
    // 21. 变色炸弹：炸弹颜色按时间轮换，看清当前颜色再戳
    case 'shuffleBomb': {
      var bombBase = now;
      var bombList = p.bombColors || [p.bomb || 'purple'];
      var swapMs = Math.max(3000, (p.swapEvery || 10) * 1000);
      function curBomb(t) {
        var el = Math.max(0, (typeof t === 'number' ? t : bombBase) - bombBase);
        return bombList[Math.floor(el / swapMs) % bombList.length];
      }
      var shufGot = 0;
      var shufMinPop = p.minPop || 1;
      var shufMain = (config.colors[0] && config.colors[0].id) || 'red';
      if (bombList.indexOf(shufMain) >= 0) shufMain = (config.colors[1] && config.colors[1].id) || 'yellow';
      return {
        mainColor: shufMain, timeLimit: timeLimit, isRelax: false,
        hint: '炸弹颜色会轮换 · 看清再戳',
        beforePop: function (bubble, t) { if (bubble.colorId === curBomb(t)) return 'fail'; return null; },
        onTap: null,
        onPop: function (r) { if (r.count >= shufMinPop) shufGot += r.count; },
        checkWin: function () { return shufGot >= p.count; },
        checkFail: function () { return false; },
        hud: function (game, t) {
          return { target: '戳破 ' + p.count + ' · 一次≥' + shufMinPop + ' · 炸弹每' + Math.round(swapMs / 1000) + 's轮换', progress: shufGot + '/' + p.count, ratio: Math.min(1, shufGot / p.count), chips: [{ colorId: curBomb(t), bomb: true }] };
        }
      };
    }
    // 22. 忍住不戳：反向玩法，坚持 duration 秒不戳，超容忍失败
    case 'ninjaHold': {
      var holdStart = now;
      var holdPopped = 0;
      return {
        mainColor: null, timeLimit: p.duration * 1000, isRelax: false,
        hint: '忍住不戳 · 手痒就输了',
        beforePop: null, onTap: null,
        onPop: function (r) { holdPopped += r.count; },
        checkWin: function (game, t) { return t - holdStart >= p.duration * 1000; },
        checkFail: function () { return holdPopped > p.tolerance; },
        revive: function () { holdPopped = 0; },
        hud: function (game, t) {
          var held = Math.min(p.duration, (t - holdStart) / 1000);
          return { target: '忍住不戳 ' + p.duration + 's · 最多戳' + p.tolerance + '颗', progress: Math.round(held) + 's · 已戳' + holdPopped, ratio: held / p.duration };
        }
      };
    }
    // 23. 首击定色：第一击锁定本关目标色，随机开局
    case 'lockColor': {
      var locked = null;
      var lockGot = 0;
      var lockMinPop = p.minPop || 1;
      return {
        mainColor: null, timeLimit: timeLimit, isRelax: false,
        hint: '第一击锁定本关颜色',
        beforePop: null, onTap: null,
        onPop: function (r) {
          if (!locked) locked = r.colorId;
          if (r.colorId === locked && r.count >= lockMinPop) lockGot += r.count;
        },
        checkWin: function () { return !!locked && lockGot >= p.count; },
        checkFail: function () { return false; },
        hud: function () {
          if (!locked) return { target: '先戳一颗，锁定本关颜色', progress: '未锁定', ratio: 0 };
          return { target: '已锁定 ' + colorName(config, locked) + ' ×' + p.count + ' · 一次≥' + lockMinPop, progress: lockGot + '/' + p.count, ratio: Math.min(1, lockGot / p.count), chips: [{ colorId: locked }] };
        }
      };
    }
    // 24. 泡泡狂欢：泡泡生成加倍，限时冲数量
    case 'frenzy': {
      var frenzyDone = 0;
      return {
        mainColor: null, timeLimit: timeLimit, isRelax: false, speed: p.speed || 1.6,
        hint: '泡泡下落加速 · 快戳',
        beforePop: null, onTap: null,
        onPop: function (r) { frenzyDone += r.count; },
        checkWin: function () { return frenzyDone >= p.count; },
        checkFail: function () { return false; },
        hud: function () {
          return { target: '戳破 ' + p.count + ' 个 · 泡泡加倍', progress: frenzyDone + '/' + p.count, ratio: Math.min(1, frenzyDone / p.count) };
        }
      };
    }
    // 25. 加时冲刺：初始时限短，达标连爆续时间
    case 'overtime': {
      var otDone = 0;
      var otApi = {
        mainColor: null, timeLimit: timeLimit, isRelax: false,
        hint: '连爆续时 · 手快有手慢无',
        beforePop: null, onTap: null,
        onPop: function (r) {
          if (r.count >= p.minChain) otApi.timeLimit += (p.bonus || 4) * 1000;
          otDone += r.count;
        },
        checkWin: function () { return otDone >= p.count; },
        checkFail: function () { return false; },
        hud: function () {
          return { target: '戳破 ' + p.count + ' · 连爆≥' + p.minChain + '加' + (p.bonus || 4) + 's', progress: otDone + '/' + p.count, ratio: Math.min(1, otDone / p.count) };
        }
      };
      return otApi;
    }
    default:
      return noop;
  }
}

/** 解压关规则：纯戳，无目标无失败，到时自动结束 */
function relaxRule(config, now) {
  return {
    mainColor: null, timeLimit: config.relax.duration, isRelax: true,
    beforePop: null, onTap: null, onPop: function () {},
    checkWin: function () { return false; },
    checkFail: function () { return false; },
    hud: function () { return { target: '解压时间 · 放松戳', progress: '纯解压', ratio: 0 }; }
  };
}

/** 创建一关：闯关 stage 或解压关(isRelax=true) */
function createStage(config, cleared, field, rng, now, isRelax, itemId) {
  var stage, rule, game;
  if (isRelax) {
    stage = { rule: 'relax', name: '解压关', theme: 0, params: {}, level: 0, loop: 0, isRelax: true };
    rule = relaxRule(config, now);
    game = createGame(config, field, rng, now, { speed: config.relax.bubbleBoost, mainColor: null });
  } else {
    stage = applyItemToStage(stageDef(config, cleared), itemId, config);
    rule = buildRule(stage, config, now);
    game = createGame(config, field, rng, now, { speed: rule.speed || 1, mainColor: rule.mainColor });
    if (rule.noRespawn) game.noRespawn = true;
  }
  return { stage: stage, rule: rule, game: game, startedAt: now, status: 'playing' };
}

/**
 * 推进一关：物理 + 通关/失败/到时判定。
 * @returns 'won' | 'failed' | 'ended' | null
 */
function updateStage(stageState, config, now, dt) {
  if (stageState.status !== 'playing') return null;
  advance(stageState.game, config, now, dt);
  var rule = stageState.rule;
  var game = stageState.game;

  if (rule.checkWin(game, now)) {
    stageState.status = 'won';
    return 'won';
  }
  if (rule.checkFail(game, now)) {
    stageState.status = 'failed';
    return 'failed';
  }
  if (rule.timeLimit > 0 && now - stageState.startedAt >= rule.timeLimit) {
    if (rule.isRelax) {
      stageState.status = 'ended';
      return 'ended';
    }
    if (!rule.checkWin(game, now)) {
      stageState.status = 'failed';
      return 'failed';
    }
  }
  return null;
}

/**
 * 看完激励视频后复活：保留当前进度，清掉失败状态，并补一段继续时间。
 * 每关每次尝试只允许复活一次，由调用方检查 stageState.revived。
 */
function reviveStage(stageState, now, bonusMs) {
  if (!stageState || stageState.status !== 'failed') return false;
  var bonus = Math.max(5000, Math.round(Number(bonusMs) || 20000));
  var rule = stageState.rule || {};
  if (typeof rule.revive === 'function') rule.revive(now);
  if (rule.timeLimit > 0) {
    var elapsed = now - stageState.startedAt;
    if (elapsed >= rule.timeLimit) stageState.startedAt = now - rule.timeLimit + bonus;
    else stageState.startedAt += bonus;
  }
  stageState.status = 'playing';
  stageState.revived = true;
  return true;
}

/** 关卡剩余时间(秒) */
function timeLeft(stageState, now) {
  if (!stageState.rule.timeLimit) return 0;
  return Math.max(0, Math.ceil((stageState.rule.timeLimit - (now - stageState.startedAt)) / 1000));
}

/** 通关第 cleared 关后，是否该插入解压关（每 5 关一次，第 12 关不插） */
function shouldRelax(config, cleared) {
  var unlock = (config.endless && config.endless.unlockAt) || 12;
  return cleared > 0 && cleared % 5 === 0 && cleared < unlock;
}

/** 无尽模式是否已解锁 */
function endlessUnlocked(config, cleared) {
  var unlock = (config.endless && config.endless.unlockAt) || 12;
  return cleared >= unlock;
}

/**
 * 是否弹出励志语：必须过了冷却时间，再按低概率触发。
 */
function maybeQuote(now, lastAt, config, rng) {
  var q = config && config.quote;
  var random = rng || Math.random;
  if (!q || !q.lines || !q.lines.length) return null;
  if (now - (lastAt || 0) < (q.minInterval || 0)) return null;
  if (random() >= (q.chance === undefined ? 0.04 : q.chance)) return null;
  var text = q.lines[Math.floor(random() * q.lines.length)] || q.lines[0];
  return { text: text, born: now, duration: q.duration || 2800 };
}

module.exports = {
  states: { floating: FLOATING, popping: POPPING },
  // 泡泡物理
  prepareBatch: prepareBatch,
  nextColor: nextColor,
  colorDef: colorDef,
  pickSpawnPoint: pickSpawnPoint,
  makeBubble: makeBubble,
  createGame: createGame,
  isVisible: isVisible,
  visibleBubbles: visibleBubbles,
  floatingCount: floatingCount,
  advance: advance,
  hitTest: hitTest,
  popBubble: popBubble,
  popColor: popColor,
  popCluster: popCluster,
  chainScore: chainScore,
  // 积分与段位
  rankInfo: rankInfo,
  addScore: addScore,
  comboScore: comboScore,
  goldScore: goldScore,
  stageClearScore: stageClearScore,
  stageStars: stageStars,
  rebirthCount: rebirthCount,
  rebirthStarGoal: rebirthStarGoal,
  chapterStarSum: chapterStarSum,
  rebirthReward: rebirthReward,
  chapterInfo: chapterInfo,
  stageFinished: stageFinished,
  canStartStage: canStartStage,
  monthKey: monthKey,
  prevMonthKey: prevMonthKey,
  seasonCheck: seasonCheck,
  dailyReward: dailyReward,
  dailyScoreBonus: dailyScoreBonus,
  shouldOfferDouble: shouldOfferDouble,
  stickerCap: stickerCap,
  grantStickers: grantStickers,
  // 闯关
  createRecord: createRecord,
  normalizeRecord: normalizeRecord,
  mergeRecords: mergeRecords,
  dayKey: dayKey,
  canClaimDaily: canClaimDaily,
  claimDaily: claimDaily,
  canClaimStickerAd: canClaimStickerAd,
  markStickerAdClaimed: markStickerAdClaimed,
  syncItemDay: syncItemDay,
  itemStatus: itemStatus,
  giveItem: giveItem,
  claimDailyItem: claimDailyItem,
  claimAdItem: claimAdItem,
  shareRewardStatus: shareRewardStatus,
  claimShareReward: claimShareReward,
  grantEmergencyItem: grantEmergencyItem,
  applyItemToStage: applyItemToStage,
  homeStatus: homeStatus,
  levelInfo: levelInfo,
  stageDef: stageDef,
  describeStage: describeStage,
  roundStages: roundStages,
  scaleParams: scaleParams,
  themeForStage: themeForStage,
  isSkinUnlocked: isSkinUnlocked,
  equippedSkin: equippedSkin,
  buildRule: buildRule,
  relaxRule: relaxRule,
  createStage: createStage,
  updateStage: updateStage,
  reviveStage: reviveStage,
  timeLeft: timeLeft,
  shouldRelax: shouldRelax,
  endlessUnlocked: endlessUnlocked,
  maybeQuote: maybeQuote,
  parkKind: parkKind,
  maybeMarkSpecial: maybeMarkSpecial,
  specialFromPop: specialFromPop
};
