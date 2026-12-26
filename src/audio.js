/**
 * 音效层：戳破泡泡的柔和「啵」声 + 连击提示音。
 *
 * 设计原则：
 * 1. 不刺耳——只用正弦波 + 低通滤波，去掉高频毛刺；音量压得比较低。
 * 2. 不卡手——一次连锁只响一声 pop，连击再叠一声轻提示，不按泡泡数叠加。
 * 3. 零外部文件——主路径用 Web Audio 实时合成；不支持时用内联短音降级；
 *    测试/无音频环境全部静默兜底，绝不抛错影响游戏。
 */
var config = require('./config.js');
var sfx = require('./sfx-data.js');

var ctx = null;
var ctxTried = false;
var fallback = null;
var lastPopAt = 0;
var stats = { pop: 0, combo: 0, unlock: 0 };

function opts() {
  return (config && config.audio) || {};
}

function enabled() {
  var o = opts();
  return o.enabled !== false;
}

function volume() {
  var v = Number(opts().volume);
  if (!isFinite(v)) v = 0.55;
  return Math.max(0, Math.min(1, v));
}

/** 拿到 Web Audio 上下文（微信 / 浏览器），失败返回 null */
function getContext() {
  if (ctx) return ctx;
  if (ctxTried) return null;
  ctxTried = true;
  try {
    if (typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function') {
      ctx = wx.createWebAudioContext();
    } else if (typeof AudioContext !== 'undefined') {
      ctx = new AudioContext();
    } else if (typeof webkitAudioContext !== 'undefined') {
      ctx = new (webkitAudioContext)();
    }
  } catch (e) {
    ctx = null;
  }
  return ctx;
}

/** 首次触摸时调用：解锁被自动播放策略挂起的音频上下文 */
function unlock() {
  stats.unlock++;
  var c = getContext();
  if (c && c.state === 'suspended' && typeof c.resume === 'function') {
    try { c.resume(); } catch (e) {}
  }
}

/** 低通滤波，压掉高频毛刺，让声音更温润 */
function softGain(c, peak, start, dur) {
  var gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  return gain;
}

/** 主路径：Web Audio 合成一声柔和「啵」 */
function popWeb(c, when) {
  var osc = c.createOscillator();
  var filter = c.createBiquadFilter();
  var gain = softGain(c, 0.16 * volume(), when, 0.12);
  osc.type = 'sine';
  osc.frequency.setValueAtTime(460, when);
  osc.frequency.exponentialRampToValueAtTime(180, when + 0.11);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1400, when);
  osc.connect(filter);
  filter.connect(gain);
  if (c.destination) gain.connect(c.destination);
  osc.start(when);
  osc.stop(when + 0.14);
}

/** 主路径：Web Audio 合成连击提示音（五声音阶，随连击数升高但封顶） */
function comboWeb(c, when, count) {
  var notes = [523.25, 587.33, 659.25, 783.99, 880.00]; // C5 D5 E5 G5 A5， pentatonic 不刺耳
  var idx = Math.max(0, Math.min(count - 1, notes.length - 1));
  var f = notes[idx];
  var dur = 0.20;
  var gain = softGain(c, 0.11 * volume(), when, dur);
  var filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1800, when);

  var o1 = c.createOscillator();
  o1.type = 'sine';
  o1.frequency.setValueAtTime(f, when);
  o1.connect(filter);

  // 轻五度泛音，音量很小，只增加一点厚度
  var o2 = c.createOscillator();
  var g2 = c.createGain();
  o2.type = 'sine';
  o2.frequency.setValueAtTime(f * 1.5, when);
  g2.gain.setValueAtTime(0.18, when);
  o2.connect(g2);
  g2.connect(filter);

  filter.connect(gain);
  if (c.destination) gain.connect(c.destination);
  o1.start(when); o2.start(when);
  o1.stop(when + dur + 0.02); o2.stop(when + dur + 0.02);
}

/** 降级：用内联音频播放（浏览器 Audio / 微信 InnerAudioContext），失败静默 */
function playFallback(kind) {
  var src = sfx[kind];
  if (!src) return;
  try {
    if (typeof wx !== 'undefined' && typeof wx.createInnerAudioContext === 'function') {
      if (!fallback) fallback = {};
      var key = kind;
      if (!fallback[key]) {
        var a = wx.createInnerAudioContext();
        a.src = src;
        a.volume = volume() * 0.6;
        fallback[key] = a;
      }
      fallback[key].stop();
      fallback[key].play();
    } else if (typeof Audio !== 'undefined') {
      var el = new Audio(src);
      el.volume = volume() * 0.6;
      var p = el.play();
      if (p && typeof p.catch === 'function') p.catch(function () {});
    }
  } catch (e) {
    // 无音频环境：静默
  }
}

/** 戳破一声（一次连锁只调一次） */
function playPop() {
  stats.pop++;
  if (!enabled()) return;
  var now = Date.now();
  if (now - lastPopAt < 45) return; // 防连点爆音
  lastPopAt = now;
  var c = getContext();
  if (c) {
    try { popWeb(c, c.currentTime); } catch (e) { playFallback('pop'); }
  } else {
    playFallback('pop');
  }
}

/** 连击提示（count >= 2 时调用） */
function playCombo(count) {
  stats.combo++;
  if (!enabled()) return;
  var c = getContext();
  if (c) {
    try { comboWeb(c, c.currentTime + 0.04, count); } catch (e) { playFallback('combo'); }
  } else {
    playFallback('combo');
  }
}

function getStats() {
  return { pop: stats.pop, combo: stats.combo, unlock: stats.unlock };
}

module.exports = {
  unlock: unlock,
  playPop: playPop,
  playCombo: playCombo,
  getStats: getStats
};
