/**
 * 平台适配层：把微信小游戏 API 和浏览器 API 收敛成同一套接口。
 * 业务代码只调用这里的方法，不直接碰 wx.*，这样同一份代码既能在
 * 微信开发者工具里跑，也能在浏览器里直接打开预览。
 */

var isWx = typeof wx !== 'undefined' && typeof wx.getSystemInfoSync === 'function';

function noop() {}

/** 创建画布：小游戏用 wx.createCanvas()，浏览器用页面上的 <canvas> */
function createCanvas() {
  if (isWx) return wx.createCanvas();
  return document.getElementById('game');
}

/** 读取右上角胶囊位置；低版本或失败时返回 null，界面走原来的固定避让 */
function getMenuButton() {
  if (!isWx || typeof wx.getMenuButtonBoundingClientRect !== 'function') return null;
  try {
    var rect = wx.getMenuButtonBoundingClientRect();
    if (!rect || !rect.width) return null;
    return {
      left: rect.left,
      top: rect.top,
      right: rect.right,
      bottom: rect.bottom,
      width: rect.width,
      height: rect.height
    };
  } catch (e) {
    return null;
  }
}

/** 屏幕信息：统一返回逻辑像素宽高和设备像素比 */
function getSystemInfo() {
  if (isWx) {
    var info = wx.getSystemInfoSync();
    var safe = info.safeArea || { top: 0, bottom: info.windowHeight };
    return {
      width: info.windowWidth,
      height: info.windowHeight,
      dpr: info.pixelRatio || 2,
      safeTop: safe.top || 0,
      safeBottom: Math.max(0, info.windowHeight - (safe.bottom || info.windowHeight)),
      menuButton: getMenuButton()
    };
  }
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: window.devicePixelRatio || 1,
    safeTop: 0,
    safeBottom: 0,
    menuButton: null
  };
}

/** 触摸输入：把事件归一化成 {x, y}（逻辑像素） */
function onTap(handler) {
  onPointer({
    start: function (x, y) { handler(x, y); }
  });
}

function pointFromEvent(e, canvas) {
  var t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
  if (!canvas) return { x: t.clientX, y: t.clientY };
  var rect = canvas.getBoundingClientRect();
  return { x: t.clientX - rect.left, y: t.clientY - rect.top };
}

/** 按下、拖动、抬起。乐园玩法需要按住和拖动，闯关仍可只处理按下。 */
function onPointer(handlers) {
  handlers = handlers || {};
  var start = handlers.start || noop;
  var move = handlers.move || noop;
  var end = handlers.end || noop;
  if (isWx) {
    wx.onTouchStart(function (e) {
      var t = e.touches[0];
      start(t.clientX, t.clientY);
    });
    wx.onTouchMove(function (e) {
      var t = e.touches[0];
      if (t) move(t.clientX, t.clientY);
    });
    wx.onTouchEnd(function (e) {
      var t = (e.changedTouches && e.changedTouches[0]) || {};
      end(t.clientX || 0, t.clientY || 0);
    });
    return;
  }
  var canvas = document.getElementById('game');
  var dragging = false;
  canvas.addEventListener('mousedown', function (e) {
    dragging = true;
    var p = pointFromEvent(e, canvas);
    start(p.x, p.y);
  });
  window.addEventListener('mousemove', function (e) {
    if (!dragging) return;
    var p = pointFromEvent(e, canvas);
    move(p.x, p.y);
  });
  window.addEventListener('mouseup', function (e) {
    if (!dragging) return;
    dragging = false;
    var p = pointFromEvent(e, canvas);
    end(p.x, p.y);
  });
  canvas.addEventListener('touchstart', function (e) {
    var p = pointFromEvent(e, canvas);
    start(p.x, p.y);
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchmove', function (e) {
    var p = pointFromEvent(e, canvas);
    move(p.x, p.y);
    e.preventDefault();
  }, { passive: false });
  canvas.addEventListener('touchend', function (e) {
    var p = pointFromEvent(e, canvas);
    end(p.x, p.y);
    e.preventDefault();
  }, { passive: false });
}

/** 本地存储：最佳成绩等轻量数据 */
function getStorage(key) {
  try {
    if (isWx) return wx.getStorageSync(key) || null;
    var raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function setStorage(key, value) {
  try {
    if (isWx) wx.setStorageSync(key, value);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // 存储失败不影响游戏继续玩
  }
}

/** 加载图片：小游戏用 wx.createImage()，浏览器用 Image */
function loadImage(src, onload) {
  var img;
  if (isWx) {
    img = wx.createImage();
    img.onload = function () { onload(img); };
    img.src = src;
    return img;
  }
  // Node 测试环境没有 Image，安全降级（渲染层回退 emoji）
  if (typeof Image === 'undefined') return null;
  img = new Image();
  img.onload = function () { onload(img); };
  // 浏览器预览：单文件内联的 base64 映射（build-preview 注入），否则用原路径
  if (typeof window !== 'undefined' && window.__avatarData && window.__avatarData[src]) {
    img.src = window.__avatarData[src];
  } else {
    img.src = src;
  }
  return img;
}

/** 主动拉起转发面板 */
function share(payload) {
  if (isWx) {
    wx.shareAppMessage({
      title: payload.title,
      imageUrl: payload.imageUrl || '',
      query: payload.query || ''
    });
    return;
  }
  if (window.console) window.console.log('[share]', payload);
}

/** 点亮右上角转发菜单（转发给好友 + 分享到朋友圈） */
function showShareMenu() {
  if (!isWx || !wx.showShareMenu) return;
  try {
    wx.showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] });
  } catch (e) {
    // 低版本基础库不支持分享到朋友圈时，退回只开转发
    try { wx.showShareMenu({ menus: ['shareAppMessage'] }); } catch (e2) {}
  }
}

/** 转发菜单（右上角胶囊）——设置转发卡片内容。payload 可以是对象或返回对象的函数 */
function onShareAppMessage(payload) {
  if (isWx) {
    wx.onShareAppMessage(function () {
      return typeof payload === 'function' ? payload() : payload;
    });
  }
}

/** 分享到朋友圈——设置朋友圈卡片内容。payload 可以是对象或返回对象的函数 */
function onShareTimeline(payload) {
  if (isWx && wx.onShareTimeline) {
    wx.onShareTimeline(function () {
      return typeof payload === 'function' ? payload() : payload;
    });
  }
}

/** 切后台 */
function onHide(handler) {
  if (isWx && wx.onHide) wx.onHide(handler);
  else if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pagehide', handler);
  }
}

/** 回到前台：用来补拉激励视频缓存，避免切回来点广告时空白 */
function onShow(handler) {
  if (isWx && wx.onShow) wx.onShow(handler);
  else if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) handler();
    });
  }
}

/** 轻震动反馈 */
function vibrateShort() {
  if (isWx && wx.vibrateShort) wx.vibrateShort({ type: 'light' });
  else noop();
}

/** 重震动反馈：4 连爆等大反馈时用 */
function vibrateLong() {
  if (isWx && wx.vibrateLong) wx.vibrateLong();
  else noop();
}

// ============ 好友排行榜（开放数据域） ============

/** 把累计积分上报到好友云存储，开放数据域用同一个 key 读出来排名 */
function setUserScore(key, score) {
  if (!isWx || !wx.setUserCloudStorage) return;
  try {
    wx.setUserCloudStorage({
      KVDataList: [{ key: key, value: String(Math.max(0, Math.floor(Number(score) || 0))) }]
    });
  } catch (e) { /* 上报失败不影响游戏 */ }
}

/** 通知开放数据域刷新好友排行（带上我的最新积分） */
function postRankScore(dir, key, score) {
  if (!isWx || !wx.getOpenDataContext) return;
  try {
    wx.getOpenDataContext().postMessage({
      type: 'rank',
      key: key,
      score: Math.max(0, Math.floor(Number(score) || 0))
    });
  } catch (e) { /* 忽略 */ }
}

/** 开放数据域的 sharedCanvas：主域把它贴到排行榜弹窗里 */
function getOpenDataContextCanvas() {
  if (!isWx || !wx.getOpenDataContext) return null;
  try {
    return wx.getOpenDataContext().canvas || null;
  } catch (e) {
    return null;
  }
}

// ============ 全国排行榜（云开发数据库） ============

var cloudRankDocIds = {};  // 各榜单集合里当前用户的文档 _id，用于高亮「我」

/** 读取本地缓存的排行榜 openid（云开发会自动为每条记录注入 _openid） */
function cloudRankOpenId(collection) {
  try { return wx.getStorageSync('cloud_rank_openid_' + collection) || ''; } catch (e) { return ''; }
}
function rememberCloudRankOpenId(collection, oid) {
  if (!oid) return;
  try { wx.setStorageSync('cloud_rank_openid_' + collection, oid); } catch (e) {}
}

/**
 * 上报我的积分到榜单集合（按 _openid 唯一，需集合权限「读取全部数据，修改本人数据 [READONLY]」）
 * 注意：必须按 _openid 精确过滤自己的文档，不能 limit(1).get() 随便取一条——
 * 否则在 READONLY 权限下会读到别人的文档并 update 失败，导致除首个用户外谁都上不了榜。
 */
function cloudRankSubmit(collection, score, nickname, done) {
  var cb = typeof done === 'function' ? done : noop;
  if (!isWx || !wx.cloud || !wx.cloud.database || !collection) { cb(null); return; }
  try {
    var col = wx.cloud.database().collection(collection);
    var data = {
      score: Math.max(0, Math.floor(Number(score) || 0)),
      nickname: nickname || '泡泡玩家',
      updatedAt: Date.now()
    };
    var openid = cloudRankOpenId(collection);
    if (openid) {
      col.where({ _openid: openid }).limit(1).get({
        success: function (res) {
          var doc = (res && res.data && res.data[0]) || null;
          if (doc && doc._id) {
            cloudRankDocIds[collection] = doc._id;
            col.doc(doc._id).update({ data: data, success: function () { cb(null); }, fail: function (e) { cb(e); } });
          } else {
            col.add({
              data: data,
              success: function (r) { cloudRankDocIds[collection] = r && r._id ? r._id : null; cb(null); },
              fail: function (e) { cb(e); }
            });
          }
        },
        fail: function (e) { cb(e); }
      });
    } else {
      // 首次上报：新增自己的记录后读回自动注入的 _openid 并缓存，后续即可精确匹配
      col.add({
        data: data,
        success: function (r) {
          var id = r && r._id;
          cloudRankDocIds[collection] = id || null;
          if (!id) { cb(null); return; }
          col.doc(id).get({
            success: function (res) {
              var oid = res && res.data && res.data._openid;
              if (!oid) { cb(null); return; }
              rememberCloudRankOpenId(collection, oid);
              // 若此前上报过但 openid 缓存丢失，清理同 openid 的旧记录，避免一人多条
              col.where({ _openid: oid }).get({
                success: function (all) {
                  var list = (all && all.data) || [];
                  var dups = list.filter(function (d) { return d._id && d._id !== id; });
                  var pending = dups.length;
                  if (!pending) { cb(null); return; }
                  dups.forEach(function (d) {
                    col.doc(d._id).remove({
                      success: function () { if (--pending === 0) cb(null); },
                      fail: function () { if (--pending === 0) cb(null); }
                    });
                  });
                },
                fail: function () { cb(null); }
              });
            },
            fail: function () { cb(null); }
          });
        },
        fail: function (e) { cb(e); }
      });
    }
  } catch (e) { cb(e); }
}

/** 拉取全国榜前 N 名（需集合权限允许所有用户可读；失败时静默降级） */
function cloudRankFetch(collection, limit, done) {
  var cb = typeof done === 'function' ? done : noop;
  if (!isWx || !wx.cloud || !wx.cloud.database || !collection) { cb(null, null); return; }
  try {
    wx.cloud.database().collection(collection)
      .orderBy('score', 'desc')
      .limit(Math.max(1, Math.min(50, Number(limit) || 30)))
      .get({
        success: function (res) {
          var list = (res && res.data) || [];
          var myOpenId = cloudRankOpenId(collection);
          var rows = list.map(function (d) {
            return {
              nickname: d.nickname || '泡泡玩家',
              score: Math.max(0, Math.floor(Number(d.score) || 0)),
              isSelf: (!!myOpenId && !!d._openid && d._openid === myOpenId)
                || (!!cloudRankDocIds[collection] && d._id === cloudRankDocIds[collection])
            };
          });
          cb(null, rows);
        },
        fail: function (e) { cb(e, null); }
      });
  } catch (e) { cb(e, null); }
}

// ============ 微信云开发存档（按 openid 自动隔离） ============

var cloudDocId = null; // 当前用户云端存档文档 _id，加载后缓存，写入时直接 update

function cloudInit(env) {
  if (!isWx || !wx.cloud || typeof wx.cloud.init !== 'function') {
    console.log('[cloud] init skipped', { isWx: isWx, hasCloud: !!(typeof wx !== 'undefined' && wx.cloud), env: env });
    return false;
  }
  try {
    var opts = { traceUser: true };
    if (env) opts.env = env;
    else if (wx.cloud.DYNAMIC_CURRENT_ENV) opts.env = wx.cloud.DYNAMIC_CURRENT_ENV;
    wx.cloud.init(opts);
    console.log('[cloud] init ok, env=' + (opts.env || 'AUTO'));
    return true;
  } catch (e) {
    console.warn('[cloud] init failed', e);
    return false;
  }
}

/** 拉取当前用户的云端存档（集合权限「仅创建者可读写」会自动按 _openid 过滤） */
function cloudLoad(collection, done) {
  var cb = typeof done === 'function' ? done : noop;
  if (!isWx || !wx.cloud || !wx.cloud.database || !collection) {
    cb(null, null);
    return;
  }
  try {
    var col = wx.cloud.database().collection(collection);
    col.limit(20).get({
      success: function (res) {
        var list = (res && res.data) || [];
        // 按 updatedAt 取最新一份，避免同账号重复存档导致进度回退
        list.sort(function (a, b) {
          return (Number(b && b.updatedAt) || 0) - (Number(a && a.updatedAt) || 0);
        });
        var doc = list[0] || null;
        cloudDocId = doc && doc._id ? doc._id : null;
        // 多次编译/竞态留下的旧副本自动清理，只保留最新一条（PRIVATE 权限下仅本人记录）
        if (doc) {
          for (var i = 1; i < list.length; i++) {
            var dup = list[i];
            if (!dup || !dup._id) continue;
            if (dup._openid && doc._openid && dup._openid !== doc._openid) continue;
            (function (id) {
              try { col.doc(id).remove({ fail: function () {} }); } catch (e) {}
            })(dup._id);
          }
        }
        console.log('[cloud] load ok', doc ? ('doc=' + cloudDocId + (list.length > 1 ? ', cleaned ' + (list.length - 1) + ' dup' : '')) : 'empty');
        cb(null, doc);
      },
      fail: function (err) {
        console.warn('[cloud] load failed', err);
        cb(err || { errMsg: 'cloud load failed' }, null);
      }
    });
  } catch (e) {
    console.warn('[cloud] load threw', e);
    cb(e, null);
  }
}

/** 写入当前用户的云端存档：已有文档则 update，否则 add */
function cloudSave(collection, data, done) {
  var cb = typeof done === 'function' ? done : noop;
  if (!isWx || !wx.cloud || !wx.cloud.database || !collection) {
    cb(null);
    return;
  }
  try {
    var col = wx.cloud.database().collection(collection);
    var clean = {};
    Object.keys(data || {}).forEach(function (k) {
      if (k !== '_id' && k !== '_openid') clean[k] = data[k];
    });
    if (cloudDocId) {
      col.doc(cloudDocId).update({
        data: clean,
        success: function () { console.log('[cloud] save ok (update)', cloudDocId); cb(null); },
        fail: function (err) {
          console.warn('[cloud] update failed, fallback add', err);
          cloudDocId = null;
          col.add({
            data: clean,
            success: function (res) {
              cloudDocId = res && res._id ? res._id : null;
              console.log('[cloud] save ok (add)', cloudDocId);
              cb(null);
            },
            fail: function (e) { console.warn('[cloud] add failed', e); cb(e || err); }
          });
        }
      });
    } else {
      col.add({
        data: clean,
        success: function (res) {
          cloudDocId = res && res._id ? res._id : null;
          console.log('[cloud] save ok (add)', cloudDocId);
          cb(null);
        },
        fail: function (err) { console.warn('[cloud] add failed', err); cb(err); }
      });
    }
  } catch (e) {
    console.warn('[cloud] save threw', e);
    cb(e);
  }
}

/** 音效：转发到 audio 模块（模块内部做平台判断与静默兜底） */
var audio = require('./audio.js');
function unlockAudio() { audio.unlock(); }
function playPop() { audio.playPop(); }
function playCombo(count) { audio.playCombo(count); }

var rewardedAd = null;
var rewardedClose = null;
var rewardedError = null;
var rewardedReady = false;      // onLoad 已就绪：直接 show()，不再多一次 load() 往返
var rewardedLoading = false;    // 单飞预加载，避免并发 load() 触发 1004
var rewardedBusy = false;       // 正在展示，防止连点重复拉起
var rewardedTimer = null;
var rewardedRetryCount = 0;

function adsConfigured(ads) {
  return !!(ads && ads.enabled && ads.rewardedReviveId);
}

function adErrorCode(err) {
  if (!err) return 0;
  return Number(err.errCode || err.err_code || 0) || 0;
}

/** 把微信广告错误转成玩家能看懂的提示 */
function adFailMessage(err) {
  var code = adErrorCode(err);
  if (code === 1005) return '广告还在审核中，请稍后再试';
  if (code === 1004) return '暂时没有合适的广告，请稍后再试';
  if (code === 1002) return '广告位无效，请检查广告配置';
  if (code === 1006) return '广告审核未通过，请稍后再试';
  if (code === 1007 || code === 1008) return '广告暂不可用，请稍后再试';
  return '广告暂时无法播放，请稍后再试';
}

/** 广告打开且具备展示条件时，才出现激励视频入口 */
function canShowRewarded(ads) {
  if (!ads || !ads.enabled) return false;
  if (isWx) return adsConfigured(ads) && typeof wx.createRewardedVideoAd === 'function';
  return true;
}

function canOfferRevive(ads) {
  return canShowRewarded(ads);
}

function clearRewardedTimer() {
  if (rewardedTimer !== null && typeof clearTimeout === 'function') clearTimeout(rewardedTimer);
  rewardedTimer = null;
}

/** 失败后退避重试，避免频繁 load() 反而把 1004 放大 */
function scheduleRewarded(delayMs) {
  if (rewardedTimer !== null) return;
  if (typeof setTimeout !== 'function') return;
  rewardedTimer = setTimeout(function () {
    rewardedTimer = null;
    preloadRewarded(0);
  }, delayMs);
}

function rewardedRetryDelay(err) {
  var code = adErrorCode(err || rewardedError);
  var base = code === 1004 ? 6000 : 3000;
  return Math.min(30000, base * Math.pow(1.5, Math.min(4, rewardedRetryCount)));
}

/**
 * 预热激励视频：启动、回到前台、进入关卡/补给/图鉴、广告关闭后都会调用。
 * 已就绪或正在加载时直接跳过，保证入口一点即播，减少「点了没弹出」。
 */
function preloadRewarded(delayMs) {
  if (!isWx || !rewardedAd || typeof rewardedAd.load !== 'function') return;
  if (rewardedBusy || rewardedReady || rewardedLoading) return;
  if (delayMs > 0) { scheduleRewarded(delayMs); return; }
  clearRewardedTimer();
  rewardedLoading = true;
  try {
    var p = rewardedAd.load();
    if (p && typeof p.then === 'function') {
      p.then(function () {
        rewardedLoading = false;
        rewardedReady = true;
        rewardedError = null;
        rewardedRetryCount = 0;
      }, function (err) {
        rewardedLoading = false;
        rewardedReady = false;
        rewardedError = err || rewardedError || { errMsg: 'ad load failed' };
        rewardedRetryCount++;
        scheduleRewarded(rewardedRetryDelay());
      });
    } else {
      // 老版本基础库 load() 不返回 Promise，靠 onLoad / onError 更新状态
      rewardedLoading = false;
    }
  } catch (err) {
    rewardedLoading = false;
    rewardedError = err || rewardedError;
    rewardedRetryCount++;
    scheduleRewarded(rewardedRetryDelay());
  }
}

function initAds(ads) {
  clearRewardedTimer();
  rewardedAd = null;
  rewardedClose = null;
  rewardedError = null;
  rewardedReady = false;
  rewardedLoading = false;
  rewardedBusy = false;
  rewardedRetryCount = 0;
  if (!isWx || !adsConfigured(ads) || typeof wx.createRewardedVideoAd !== 'function') return;
  try {
    rewardedAd = wx.createRewardedVideoAd({ adUnitId: ads.rewardedReviveId });
    rewardedAd.onLoad(function () {
      rewardedLoading = false;
      rewardedReady = true;
      rewardedError = null;
      rewardedRetryCount = 0;
      clearRewardedTimer();
    });
    rewardedAd.onError(function (err) {
      rewardedLoading = false;
      rewardedReady = false;
      rewardedError = err || { errMsg: 'ad error' };
      if (!rewardedBusy) {
        rewardedRetryCount++;
        scheduleRewarded(rewardedRetryDelay());
      }
    });
    rewardedAd.onClose(function (res) {
      var watched = !res || res.isEnded;
      var cb = rewardedClose;
      rewardedClose = null;
      rewardedBusy = false;
      rewardedReady = false;
      if (cb) cb(!!watched);
      // 关闭后马上补拉下一条，连续看广告不用等
      preloadRewarded(400);
    });
    preloadRewarded(0);
  } catch (e) {
    clearRewardedTimer();
    rewardedAd = null;
  }
}

/**
 * 播放激励视频。done(true) 表示完整看完，可以发奖励。
 * 广告没拉起来时，第二个参数带上失败原因，避免误报成“没看完”。
 * 浏览器预览没有微信广告，打开开关后直接视为看完，方便检查流程。
 */
function showRewardedVideo(ads, done) {
  var finish = typeof done === 'function' ? done : noop;
  var finished = false;
  var end = function (watched, err) {
    if (finished) return;
    finished = true;
    finish(!!watched, err);
  };
  if (!canShowRewarded(ads)) {
    end(false, { errMsg: 'ads unavailable' });
    return;
  }
  if (!isWx) {
    end(true);
    return;
  }
  if (!rewardedAd) {
    end(false, rewardedError || { errMsg: 'ad not ready' });
    return;
  }
  if (rewardedBusy) {
    end(false, { errMsg: 'ad showing' });
    return;
  }
  clearRewardedTimer();
  rewardedBusy = true;
  rewardedClose = function (watched) {
    rewardedClose = null;
    rewardedBusy = false;
    rewardedReady = false;
    end(!!watched);
    preloadRewarded(400);
  };
  var loading = !rewardedReady;
  if (loading && wx.showLoading) {
    try { wx.showLoading({ title: '广告加载中', mask: true }); } catch (e) {}
  }
  var hideLoading = function () {
    if (loading && wx.hideLoading) { try { wx.hideLoading(); } catch (e) {} }
  };
  var tryShow = function () {
    if (rewardedReady || typeof rewardedAd.load !== 'function') return rewardedAd.show();
    var p = rewardedAd.load();
    return (p && typeof p.then === 'function' ? p : Promise.resolve()).then(function () {
      rewardedLoading = false;
      rewardedReady = true;
      rewardedError = null;
      return rewardedAd.show();
    });
  };
  var wait = function (ms) {
    return new Promise(function (resolve) {
      if (typeof setTimeout === 'function') setTimeout(resolve, ms);
      else resolve();
    });
  };
  tryShow().catch(function () {
    // 首次失败多为缓存过期或广告未就绪：短暂等待后补拉一次再播
    return wait(500).then(function () {
      rewardedReady = false;
      return tryShow();
    });
  }).then(function () {
    hideLoading();
  }, function (err) {
    hideLoading();
    if (rewardedClose) { rewardedClose = null; rewardedBusy = false; }
    rewardedLoading = false;
    rewardedReady = false;
    rewardedError = err || rewardedError || { errMsg: 'ad show failed' };
    rewardedRetryCount++;
    end(false, rewardedError);
    scheduleRewarded(Math.max(2500, rewardedRetryDelay()));
  });
}

module.exports = {
  isWx: isWx,
  createCanvas: createCanvas,
  getSystemInfo: getSystemInfo,
  getMenuButton: getMenuButton,
  onTap: onTap,
  onPointer: onPointer,
  loadImage: loadImage,
  getStorage: getStorage,
  setStorage: setStorage,
  share: share,
  showShareMenu: showShareMenu,
  onShareAppMessage: onShareAppMessage,
  onShareTimeline: onShareTimeline,
  onHide: onHide,
  onShow: onShow,
  preloadRewarded: preloadRewarded,
  vibrateShort: vibrateShort,
  vibrateLong: vibrateLong,
  setUserScore: setUserScore,
  postRankScore: postRankScore,
  getOpenDataContextCanvas: getOpenDataContextCanvas,
  cloudRankSubmit: cloudRankSubmit,
  cloudRankFetch: cloudRankFetch,
  cloudInit: cloudInit,
  cloudLoad: cloudLoad,
  cloudSave: cloudSave,
  unlockAudio: unlockAudio,
  playPop: playPop,
  playCombo: playCombo,
  canOfferRevive: canOfferRevive,
  canShowRewarded: canShowRewarded,
  adFailMessage: adFailMessage,
  initAds: initAds,
  showRewardedVideo: showRewardedVideo
};
