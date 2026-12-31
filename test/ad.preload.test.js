/**
 * 激励视频预加载 / 展示 / 失败重试测试（模拟 wx.createRewardedVideoAd）
 * node test/ad.preload.test.js
 */
var assert = require('assert');

var loadCalls = 0;
var showCalls = 0;
var failLoad = false;
var failShow = false;
var legacyLoad = false;
var cb = {};
var showHandler = null;

global.wx = {
  getSystemInfoSync: function () {
    return { windowWidth: 390, windowHeight: 844, pixelRatio: 3, safeArea: { top: 44, bottom: 820 } };
  },
  onShow: function (fn) { showHandler = fn; },
  showLoading: function () {},
  hideLoading: function () {},
  createRewardedVideoAd: function () {
    return {
      onLoad: function (fn) { cb.load = fn; },
      onError: function (fn) { cb.error = fn; },
      onClose: function (fn) { cb.close = fn; },
      load: function () {
        loadCalls++;
        if (failLoad) return Promise.reject({ errCode: 1004, errMsg: 'no ad' });
        if (cb.load) cb.load();
        if (legacyLoad) return undefined; // 老基础库：load() 不返回 Promise
        return Promise.resolve();
      },
      show: function () {
        showCalls++;
        if (failShow) return Promise.reject({ errCode: 1004, errMsg: 'show failed' });
        return Promise.resolve();
      }
    };
  }
};

var platform = require('../src/platform.js');
var ads = { enabled: true, rewardedReviveId: 'adunit-test' };

function later(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function watch() {
  return new Promise(function (resolve) {
    platform.showRewardedVideo(ads, function (watched, err) { resolve({ watched: watched, err: err }); });
  });
}

(async function () {
  assert.strictEqual(showHandler, null, '测试前未注册 onShow');
  platform.onShow(function () { platform.preloadRewarded(); });
  platform.initAds(ads);
  assert.strictEqual(loadCalls, 1, '初始化即预加载 1 次');
  assert.ok(typeof showHandler === 'function', '注册回到前台回调');
  assert.ok(typeof cb.load === 'function' && typeof cb.error === 'function' && typeof cb.close === 'function');

  // 已就绪：直接 show，不再多一次 load 往返
  var p1 = watch();
  await later(10);
  assert.strictEqual(showCalls, 1, '预加载就绪后直接 show');
  assert.strictEqual(loadCalls, 1, '已就绪不重复 load');
  cb.close({ isEnded: true });
  var r1 = await p1;
  assert.strictEqual(r1.watched, true, '完整看完返回 true');

  // 广告关闭后自动补拉下一条
  await later(480);
  assert.strictEqual(loadCalls, 2, '关闭后自动补拉缓存');

  // 回到前台也补拉（此时已就绪则不重复）
  showHandler();
  assert.strictEqual(loadCalls, 2, '前台补拉不会重复加载已就绪广告');
  cb.error({ errCode: 1004 });
  showHandler();
  assert.strictEqual(loadCalls, 3, '失败后回到前台重新预加载');

  // 展示失败：内部重试一次，仍失败则回调带错误且只回调一次
  failShow = true;
  var showBeforeFail = showCalls;
  var calls = 0;
  platform.showRewardedVideo(ads, function () { calls++; });
  await later(1150);
  assert.strictEqual(calls, 1, '展示失败只回调一次');
  assert.ok(showCalls >= showBeforeFail + 2, '展示失败后会补拉并重试 show');

  // 恢复后再次展示成功，且失败记录已清零
  failShow = false;
  cb.load();
  var p2 = watch();
  await later(10);
  cb.close({ isEnded: false });
  var r2 = await p2;
  assert.strictEqual(r2.watched, false, '未看完返回 false');

  // 连点保护：展示中重复调用不重复 show
  var shownBefore = showCalls;
  var p3 = watch();
  await later(10);
  var busy = await watch();
  assert.strictEqual(busy.watched, false, '展示中重复点击直接拒绝');
  assert.strictEqual(showCalls, shownBefore + 1, '展示中不会重复拉起广告');
  cb.close({ isEnded: true });
  await p3;

  // 老基础库 load() 不返回 Promise 时，展示路径不抛错且能正常 show
  legacyLoad = true;
  cb.error({ errCode: 1008 });
  var shownLegacy = showCalls;
  var p4 = watch();
  await later(10);
  assert.ok(showCalls > shownLegacy, '老基础库 load() 无 Promise 时仍能拉起 show');
  cb.close({ isEnded: true });
  var r4 = await p4;
  assert.strictEqual(r4.watched, true, '老基础库展示回调正常');

  console.log('激励视频预加载与失败重试测试通过（7 项）');
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
