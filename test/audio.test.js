/**
 * 音效单元测试：验证 Web Audio 合成主路径 + 静默降级，都不抛错。
 * 用假 AudioContext 覆盖 创建振荡器/增益/低通滤波 + AudioParam 调度 的完整链路。
 * node test/audio.test.js
 */
var assert = require('assert');
var path = require('path');
var config = require('../src/config.js');

var audioPath = path.join(__dirname, '..', 'src', 'audio.js');
function freshAudio() {
  delete require.cache[require.resolve(audioPath)];
  return require(audioPath);
}

// —— 假 Web Audio 节点 ——
function param() {
  return {
    value: 0,
    setValueAtTime: function (v) { this.value = v; },
    exponentialRampToValueAtTime: function (v) { this.value = v; },
    linearRampToValueAtTime: function (v) { this.value = v; }
  };
}
function node(extra) {
  var n = {
    connect: function (dst) { n.connected = dst; return dst; },
    disconnect: function () {},
    start: function () { n.started = true; },
    stop: function () { n.stopped = true; }
  };
  if (extra) Object.keys(extra).forEach(function (k) { n[k] = extra[k]; });
  return n;
}
var created = { osc: [], gain: [], filter: [] };
function FakeAudioContext() {
  this.state = 'suspended';
  this.currentTime = 1;
  this.destination = node({});
  this.resumed = false;
}
FakeAudioContext.prototype.resume = function () { this.resumed = true; this.state = 'running'; };
FakeAudioContext.prototype.createOscillator = function () {
  var o = node({ type: '', frequency: param() });
  created.osc.push(o);
  return o;
};
FakeAudioContext.prototype.createGain = function () {
  var g = node({ gain: param() });
  created.gain.push(g);
  return g;
};
FakeAudioContext.prototype.createBiquadFilter = function () {
  var f = node({ type: '', frequency: param() });
  created.filter.push(f);
  return f;
};

// —— 用例 1：Web Audio 主路径 ——
global.AudioContext = FakeAudioContext;
var audio = freshAudio();
audio.unlock();
assert.strictEqual(audio.getStats().unlock, 1, 'unlock 计数');

audio.playPop();
audio.playCombo(4);
assert.strictEqual(audio.getStats().pop, 1, '戳破计数');
assert.strictEqual(audio.getStats().combo, 1, '连击计数');
assert.ok(created.osc.length >= 6, 'pop(3 层) + combo(4 连 3 层) 共 6 个振荡器');
assert.ok(created.filter.length >= 5, 'pop 与 combo 各经低通滤波');
assert.strictEqual(created.osc[0].type, 'sine', '啵声用正弦波，不刺耳');
assert.strictEqual(created.filter[0].type, 'lowpass', '啵声过低通滤波');
assert.ok(created.osc[0].started && created.osc[0].stopped, '振荡器已启动并停止');
// 连击音音高随 count 取五声音阶第 4 个 G5=783.99
assert.ok(Math.abs(created.osc[3].frequency.value - 783.99) < 1, '连击音按五声音阶取音');

// —— 用例 1b：连爆层数随连击数递进 ——
function comboOscCount(n) {
  var before = created.osc.length;
  audio.playCombo(n);
  return created.osc.length - before;
}
var c2 = comboOscCount(2), c4 = comboOscCount(4), c10 = comboOscCount(10), c16 = comboOscCount(16);
assert.ok(c2 === 2 && c4 === 3 && c10 === 5 && c16 === 6, '连爆 2/4/10/16 连的音色层次递增');

// —— 用例 2：关闭音效后不合成，但计数仍记（便于统计/调试） ——
var savedEnabled = config.audio.enabled;
config.audio.enabled = false;
var oscBefore = created.osc.length;
audio.playPop();
audio.playCombo(2);
assert.strictEqual(created.osc.length, oscBefore, '关闭音效后不创建音频节点');
assert.strictEqual(audio.getStats().pop, 2, '计数仍递增');
config.audio.enabled = savedEnabled;

// —— 用例 3：无任何音频 API 时静默兜底，不抛错 ——
delete global.AudioContext;
delete global.webkitAudioContext;
var silent = freshAudio();
silent.unlock();
silent.playPop();
silent.playCombo(3);
assert.strictEqual(silent.getStats().pop, 1, '静默环境仍记录调用');
assert.strictEqual(silent.getStats().combo, 1, '静默环境仍记录调用');

console.log('音效单元测试通过（Web Audio 合成链路 + 静默降级，均不抛错）');
