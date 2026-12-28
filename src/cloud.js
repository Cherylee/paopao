/**
 * 微信云开发存档调度：本地秒开 + 云端按 openid 同步。
 * 未开通云环境或断网时全部静默降级，不影响游戏。
 */
var logic = require('./logic.js');

var plat = null;
var cfg = null;
var enabled = false;
var saving = false;
var pending = null;
var timer = null;
var lastSent = 0;
var lastPayload = '';

function copyRecord(r) {
  var out = {};
  if (!r) return out;
  Object.keys(r).forEach(function (k) { out[k] = r[k]; });
  return out;
}

/** 初始化云开发环境，返回是否成功启用 */
function init(platform, config) {
  plat = platform;
  cfg = (config && config.cloud) || {};
  lastPayload = '';
  enabled = !!(cfg.enabled && cfg.env && platform && platform.cloudInit(cfg.env));
  return enabled;
}

function isEnabled() {
  return enabled;
}

/** 立即把待同步存档写上云；写入中则留到下一轮 */
function saveNow() {
  if (!enabled || !plat || !cfg || saving || !pending) return;
  var data = pending;
  pending = null;
  var payloadStr = JSON.stringify(data);
  if (payloadStr === lastPayload) return; // 内容相同不重复写云端
  lastPayload = payloadStr;
  saving = true;
  lastSent = Date.now();
  plat.cloudSave(cfg.collection, data, function (err) {
    saving = false;
    if (err) lastPayload = ''; // 失败后允许重试
    if (pending) scheduleSave();
  });
}

/** 节流同步：关键节点调用，最多每 saveIntervalMs 写一次云端 */
function scheduleSave(record) {
  if (!enabled) return;
  if (record) pending = copyRecord(record);
  else if (!pending) return;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  var interval = Math.max(200, Number(cfg.saveIntervalMs) || 1800);
  var wait = Math.max(0, interval - (Date.now() - lastSent));
  if (wait === 0 && !saving) {
    saveNow();
    return;
  }
  timer = setTimeout(function () {
    timer = null;
    saveNow();
  }, saving ? 200 : wait);
}

/** 切后台 / 退出前强制同步一次 */
function flush(record) {
  if (!enabled) return;
  if (record) pending = copyRecord(record);
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  saveNow();
}

/** 启动时拉取云端存档并按 updatedAt 合并；云端较新则回调 onMerged */
function bootstrap(localRecord, onMerged) {
  if (!enabled) return;
  plat.cloudLoad(cfg.collection, function (err, doc) {
    if (err) return; // 网络异常：本地继续玩，下次存档再同步
    if (!doc) {
      scheduleSave(localRecord); // 云端还没有这份存档，把本地传上去
      return;
    }
    var merged = logic.mergeRecords(localRecord, doc);
    if (merged.from === 'cloud') {
      if (typeof onMerged === 'function') onMerged(merged.record, 'cloud');
    } else {
      scheduleSave(localRecord); // 本地更新，覆盖云端
    }
  });
}

module.exports = {
  init: init,
  isEnabled: isEnabled,
  bootstrap: bootstrap,
  scheduleSave: scheduleSave,
  flush: flush
};
