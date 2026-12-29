/** 云存档合并与同步调度测试 */
var assert = require('assert');
var logic = require('../src/logic.js');
var cloud = require('../src/cloud.js');

var pass = 0;
function ok(name) { pass++; console.log('  ✓ ' + name); }

// 1) 合并策略：按 updatedAt 取较新
var local = logic.createRecord();
local.cleared = 12;
local.score = 300;
local.updatedAt = 1000;
var remote = logic.createRecord();
remote.cleared = 20;
remote.score = 800;
remote.updatedAt = 2000;
var m = logic.mergeRecords(local, remote);
assert.strictEqual(m.from, 'cloud', '云端较新时取云端');
assert.strictEqual(m.record.cleared, 20);
assert.strictEqual(m.record.score, 800);
ok('云端较新 → 用云端覆盖本地');

remote.updatedAt = 500;
m = logic.mergeRecords(local, remote);
assert.strictEqual(m.from, 'local', '本地较新时取本地');
assert.strictEqual(m.record.cleared, 12);
ok('本地较新 → 保留本地进度');

// 2) 时间相同（老存档都没有 updatedAt）时取进度较高的一份，防倒退
local.updatedAt = 0;
remote.updatedAt = 0;
remote.cleared = 30;
remote.score = 1000;
m = logic.mergeRecords(local, remote);
assert.strictEqual(m.from, 'cloud', '同时间取进度更高者');
assert.strictEqual(m.record.cleared, 30);
remote.cleared = 3;
remote.score = 50;
m = logic.mergeRecords(local, remote);
assert.strictEqual(m.from, 'local', '同时间本地更高则保留本地');
assert.strictEqual(m.record.cleared, 12);
ok('同时间取进度更高，防存档倒退');

// 3) normalizeRecord 丢弃云端系统字段，不污染本地存档
var dirty = logic.mergeRecords({}, { _id: 'abc', _openid: 'o123', cleared: 7, score: 99, updatedAt: 10 });
assert.strictEqual(dirty.record._id, undefined);
assert.strictEqual(dirty.record._openid, undefined);
assert.strictEqual(dirty.record.cleared, 7);
ok('云端 _id/_openid 不进入本地存档');

// 4) 调度器：未开通云环境时完全降级
var cfg = { cloud: { enabled: false, env: '', collection: 'player_records', saveIntervalMs: 200 } };
var plat = {
  cloudInit: function () { return false; },
  cloudLoad: function (col, cb) { cb(null, null); },
  cloudSave: function (col, data, cb) { cb(null); }
};
assert.strictEqual(cloud.init(plat, cfg), false);
cloud.bootstrap(local, function () { throw new Error('未启用时不应回调'); });
cloud.scheduleSave(local);
cloud.flush(local);
ok('未开通云环境时静默降级为本地存档');

// 5) 调度器：云端较新 → 回调并覆盖
var loaded = null;
var saved = [];
var plat2 = {
  cloudInit: function (env) { return env === 'test-env'; },
  cloudLoad: function (col, cb) { cb(null, remote); },
  cloudSave: function (col, data, cb) { saved.push(data); cb(null); }
};
var cfg2 = { cloud: { enabled: true, env: 'test-env', collection: 'player_records', saveIntervalMs: 200 } };
remote.updatedAt = 9999;
remote.cleared = 25;
assert.strictEqual(cloud.init(plat2, cfg2), true);
cloud.bootstrap(local, function (merged) { loaded = merged; });
assert.ok(loaded && loaded.cleared === 25, '合并结果取云端');
assert.strictEqual(saved.length, 0, '云端较新时不反写云端');
ok('启动拉取云端较新存档并回调');

// 6) 调度器：云端缺失 → 上传本地；切后台强制同步
var plat3 = {
  cloudInit: function () { return true; },
  cloudLoad: function (col, cb) { cb(null, null); },
  cloudSave: function (col, data, cb) { saved.push(data); cb(null); }
};
assert.strictEqual(cloud.init(plat3, cfg2), true);
local.updatedAt = 10001;
local.cleared = 31;
cloud.bootstrap(local, function () { throw new Error('云端为空不应回调覆盖'); });
assert.strictEqual(saved.length, 1, '云端无存档时上传本地');
assert.strictEqual(saved[0].cleared, 31);
cloud.flush(local);
assert.strictEqual(saved.length, 1, '内容未变时不重复写云端');
local.cleared = 32;
local.updatedAt = 10002;
cloud.flush(local);
assert.strictEqual(saved.length, 2, '内容变化后 flush 立即同步');
ok('云端为空时上传本地，切后台强制同步且去重');

// 7) 网络异常时不覆盖本地、不崩溃
var plat4 = {
  cloudInit: function () { return true; },
  cloudLoad: function (col, cb) { cb(new Error('offline'), null); },
  cloudSave: function (col, data, cb) { saved.push(data); cb(null); }
};
assert.strictEqual(cloud.init(plat4, cfg2), true);
cloud.bootstrap(local, function () { throw new Error('离线时不应覆盖本地'); });
ok('断网时静默降级，本地存档不受影响');

// 8) 泡泡图鉴与收藏册字段随整份存档同步上云、换设备回读
var wallRecord = logic.createRecord();
wallRecord.updatedAt = 20000;
wallRecord.stickers = 3;
wallRecord.freeName = '星月';
wallRecord.selectedShape = 11;
wallRecord.paintColor = 'red';
wallRecord.wall = [{ x: 40, y: 80, r: 16, colorId: 'blue', col: 1, row: 2 }];
wallRecord.walls = [
  { name: '星月', hidden: false, placed: [{ x: 40, y: 80, r: 16, colorId: 'blue', col: 1, row: 2 }] },
  { name: '小星星', hidden: true, placed: [{ x: 60, y: 80, r: 16, colorId: 'red', col: 2, row: 2 }] }
];
var uploaded = null;
var plat5 = {
  cloudInit: function () { return true; },
  cloudLoad: function (col, cb) { cb(null, uploaded); },
  cloudSave: function (col, data, cb) { uploaded = data; cb(null); }
};
assert.strictEqual(cloud.init(plat5, cfg2), true);
cloud.bootstrap(wallRecord, function () { throw new Error('云端为空不应回调覆盖'); });
cloud.flush(wallRecord); // 跳过节流，立即上传
assert.ok(uploaded, '图鉴存档已上传云端');
assert.strictEqual(uploaded.freeName, '星月', '自由拼名称上云');
assert.strictEqual(uploaded.selectedShape, 11, '当前图鉴选择上云');
assert.strictEqual(uploaded.stickers, 3, '贴纸数量上云');
assert.strictEqual(uploaded.wall.length, 1, '当前画板上云');
assert.strictEqual(uploaded.walls.length, 2, '收藏册上云');
assert.strictEqual(uploaded.walls[1].hidden, true, '隐藏状态上云');
var restored = null;
cloud.bootstrap(logic.createRecord(), function (merged) { restored = merged; });
assert.ok(restored, '云端较新时覆盖本地');
assert.strictEqual(restored.freeName, '星月', '自由拼名称从云恢复');
assert.strictEqual(restored.selectedShape, 11, '当前图鉴从云恢复');
assert.strictEqual(restored.walls[0].name, '星月', '收藏作品名从云恢复');
assert.strictEqual(restored.walls[1].hidden, true, '隐藏状态从云恢复');
assert.strictEqual(restored.walls[0].placed.length, 1, '收藏作品内容从云恢复');
ok('泡泡图鉴与收藏册（画板/作品/名称/隐藏/贴纸）全量随云存档同步');

console.log('\n云存档测试全部通过（' + pass + ' 项）');
