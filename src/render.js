/**
 * 渲染层：真实有色气泡（通透渐变 + 白色高光）、同色爆破涟漪与液滴、
 * 柔和渐变背景、闯关 HUD（目标·进度·倒计时）、通关/失败弹窗、关卡一览、皮肤弹窗。
 * 所有坐标为逻辑像素，dpr 缩放由入口处理。
 */
var parkLogic = require('./park.js');

/** HUD 色块圆点用的简化色表（六种泡泡色） */
var CHIP_COLORS = {
  red: '#FF6B6B', yellow: '#FFD54A', blue: '#57B7F4',
  green: '#67D89A', purple: '#B489F2', orange: '#FFA45C'
};
function colorDef2(id) {
  return { solid: CHIP_COLORS[id] || '#CCCCCC' };
}

/** 大数字精简显示：满一万显示为「X万」 */
function fmtScore(n) {
  n = Math.max(0, Math.round(Number(n) || 0));
  if (n >= 10000) {
    var w = n / 10000;
    return (w % 1 === 0 ? w : w.toFixed(1)) + '万';
  }
  return String(n);
}

/** 圆角矩形路径 */
function roundRect(ctx, x, y, w, h, r) {
  var radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/** 柔和渐变背景 + 光晕（让透明泡泡显形） */
function drawBackground(ctx, width, height, theme, now) {
  var g = ctx.createLinearGradient(0, 0, width * 0.3, height);
  g.addColorStop(0, theme.backgroundTop);
  g.addColorStop(1, theme.backgroundBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);

  var skinSpots = theme.spots || [];
  var spots = [
    { x: width * 0.22, y: height * 0.28, r: width * 0.5, c: skinSpots[0] || 'rgba(255,214,229,0.42)' },
    { x: width * 0.82, y: height * 0.42, r: width * 0.46, c: skinSpots[1] || 'rgba(196,232,255,0.44)' },
    { x: width * 0.5, y: height * 0.85, r: width * 0.55, c: skinSpots[2] || 'rgba(255,247,214,0.38)' }
  ];
  spots.forEach(function (s, i) {
    var ox = Math.sin(now * 0.00012 + i * 2) * width * 0.05;
    var rg = ctx.createRadialGradient(s.x + ox, s.y, 0, s.x + ox, s.y, s.r);
    rg.addColorStop(0, s.c);
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, width, height);
  });
}

/** 泡泡统一为圆泡（与首页「今日」那种通透高光泡泡同款，不再做多款外形/纹样） */
function bubbleBodyPath(ctx, skin, cx, cy, r) {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
}

/** 画一个通透高光的圆泡泡：大柔光光晕 + 玻璃感渐变 + 强高光 + 亮白描边 */
function drawBubble(ctx, bubble, theme, now, animDuration, skin) {
  var alpha = 1;
  var r = bubble.r;
  if (bubble.state === 'popping') {
    var p = Math.max(0, Math.min(1, (now - bubble.popAt) / animDuration));
    alpha = 1 - p;
    r = r * (1 + p * 0.3);
  }
  if (r < 0.5 || alpha <= 0) return;

  var cx = bubble.x;
  var cy = bubble.y;
  var color = bubble.color || {
    core: 'rgba(255,255,255,0.14)', soft: 'rgba(200,220,240,0.3)',
    base: 'rgba(200,220,240,0.5)', dark: 'rgba(140,170,200,0.8)',
    rim: 'rgba(255,255,255,0.4)', glow: 'rgba(200,220,240,0.2)'
  };
  ctx.save();
  ctx.globalAlpha = alpha;

  // 外圈柔光光晕（比之前更大：从 1.3r 放大到 1.9r，并叠一层白色柔光）
  var halo = ctx.createRadialGradient(cx, cy, r * 0.82, cx, cy, r * 1.26);
  halo.addColorStop(0, color.glow);
  halo.addColorStop(0.55, color.glow);
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.26, 0, Math.PI * 2);
  ctx.fill();
  var bloom = ctx.createRadialGradient(cx, cy, r * 0.88, cx, cy, r * 1.14);
  bloom.addColorStop(0, 'rgba(255,255,255,0.26)');
  bloom.addColorStop(0.55, 'rgba(255,255,255,0.08)');
  bloom.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bloom;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.14, 0, Math.PI * 2);
  ctx.fill();

  var film = ctx.createRadialGradient(cx - r * 0.12, cy - r * 0.16, r * 0.05, cx, cy, r);
  film.addColorStop(0, color.core);
  film.addColorStop(0.6, color.core);
  film.addColorStop(0.82, color.soft);
  film.addColorStop(0.94, color.base);
  film.addColorStop(0.99, color.dark);
  film.addColorStop(1, color.rim);
  bubbleBodyPath(ctx, skin, cx, cy, r);
  ctx.fillStyle = film;
  ctx.fill();

  ctx.save();
  ctx.translate(cx - r * 0.34, cy - r * 0.4);
  ctx.scale(1, 0.58);
  var top = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.54);
  top.addColorStop(0, 'rgba(255,255,255,0.82)');
  top.addColorStop(0.38, 'rgba(255,255,255,0.32)');
  top.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.54, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx + r * 0.2, cy + r * 0.52);
  ctx.scale(1, 0.5);
  var bottom = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.46);
  bottom.addColorStop(0, 'rgba(255,255,255,0.26)');
  bottom.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bottom;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 亮白描边：像首页装饰泡泡一样清晰勾出轮廓
  ctx.globalAlpha = alpha * 0.62;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = Math.max(0.8, r * 0.045);
  bubbleBodyPath(ctx, skin, cx, cy, r);
  ctx.stroke();

  // 左上小高光点，增强漫画泡泡的亮晶晶感
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(cx - r * 0.38, cy - r * 0.42, Math.max(1.2, r * 0.13), 0, Math.PI * 2);
  ctx.fill();

  if (bubble.special === 'gold') {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(245, 186, 48, 0.95)';
    ctx.lineWidth = Math.max(2, r * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#F5C542';
    ctx.beginPath();
    ctx.arc(cx + r * 0.42, cy - r * 0.42, Math.max(3, r * 0.16), 0, Math.PI * 2);
    ctx.fill();
  } else if (bubble.special === 'gift') {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#FF8FB3';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.08, Math.max(4, r * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 ' + Math.max(8, Math.round(r * 0.28)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('礼', cx, cy - r * 0.06);
  }

  ctx.restore();
}

function drawFlashes(ctx, flashes, theme, now) {
  flashes.forEach(function (f) {
    var p = (now - f.born) / f.duration;
    if (p >= 1 || p < 0) return;
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.9;
    var rg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * (0.5 + p * 0.7));
    rg.addColorStop(0, 'rgba(255,255,255,0.98)');
    rg.addColorStop(0.45, f.color ? f.color.light : 'rgba(255,240,250,0.5)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r * (0.5 + p * 0.7), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function drawRipples(ctx, ripples, theme, now) {
  ripples.forEach(function (rp) {
    var p = (now - rp.born) / rp.life;
    if (p >= 1 || p < 0) return;
    var color = rp.color;
    var outer = color ? color.solid : theme.rainbow[(rp.hue || 0) % theme.rainbow.length];
    var inner = color ? color.light : '#FFFFFF';
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.85;
    ctx.strokeStyle = outer;
    ctx.lineWidth = Math.max(1, (1 - p) * 3.2);
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.r * (0.35 + p * 2.2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = (1 - p) * 0.6;
    ctx.strokeStyle = inner;
    ctx.lineWidth = Math.max(1, (1 - p) * 2);
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, rp.r * (0.2 + p * 1.6), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });
}

function drawParticles(ctx, particles, theme, now) {
  particles.forEach(function (p) {
    var age = now - p.born;
    var life = Math.min(1, age / p.duration);
    if (life >= 1) return;
    var px = p.x + p.vx * age;
    var py = p.y + p.vy * age + 0.00025 * age * age;
    ctx.save();
    ctx.globalAlpha = (1 - life) * 0.9;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(px, py, p.size * (1 - life * 0.55), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function drawCombos(ctx, combos, theme, now) {
  combos.forEach(function (c) {
    var age = now - c.born;
    var life = Math.min(1, age / 900);
    if (life >= 1) return;
    ctx.save();
    ctx.globalAlpha = 1 - life;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var big = c.combo >= 4;
    // 4连爆以上给足反馈：字更大、带金色描边、外加一圈扩散光环，爽感拉满
    var size = big ? (26 + Math.min(c.combo, 12) * 2) : (18 + Math.min(c.combo, 12) * 1.5);
    var pop = big ? (1 + Math.max(0, 0.25 - life) * 1.4) : 1;
    ctx.translate(c.x, c.y - life * 50);
    ctx.scale(pop, pop);
    ctx.font = '700 ' + size + 'px sans-serif';
    ctx.fillStyle = c.combo >= 8 ? theme.star : (big ? '#FF8FB3' : theme.primary);
    if (big) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.strokeText(c.combo > 1 ? c.combo + ' 连爆!' : '啪!', 0, 0);
      ctx.globalAlpha = (1 - life) * 0.5;
      ctx.strokeStyle = c.combo >= 8 ? theme.star : '#FF8FB3';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 30 + life * 66, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1 - life;
    }
    ctx.fillText(c.combo > 1 ? c.combo + ' 连爆!' : '啪!', 0, 0);
    if (big) {
      ctx.font = '600 13px sans-serif';
      ctx.fillStyle = theme.primaryDark;
      ctx.fillText('+' + c.combo + ' 积分', 0, size * 0.72 + 10);
    }
    ctx.restore();
  });
}

/**
 * 计算顶部 HUD 位置。有胶囊信息时按真实胶囊避让，否则沿用原来的固定偏移。
 * 关卡按钮和关卡名同一行。mode = stage|relax|endless|park|wall
 */
function hudLayout(width, safeTop, menuButton, mode) {
  var pad = width * 0.06;
  var headerY = safeTop + 24;
  var headRight = width - pad;
  var btnY = safeTop + 52;
  if (menuButton && menuButton.left) {
    headerY = Math.max(headerY, (menuButton.top + menuButton.bottom) / 2);
    headRight = Math.min(width - pad, menuButton.left - 8);
    btnY = Math.max(btnY, menuButton.bottom + 10, headerY + 28);
  }
  var btnH = 26;
  // 贴纸墙不需要副标题说明行：信息条直接给数据，画板区上移、更高
  var hasSub = mode === 'relax' || mode === 'park';
  var panelY = btnY + btnH + 10 + (hasSub ? 18 : 0);
  var panelH = mode === 'stage' ? 120 : (mode === 'wall' ? 56 : 68);
  return {
    pad: pad,
    headerY: headerY,
    headRight: headRight,
    subY: btnY + btnH + 12,
    btnY: btnY,
    btnH: btnH,
    rowY: btnY + btnH / 2,
    panelY: panelY,
    panelH: panelH,
    bottom: panelY + panelH
  };
}

function fitText(ctx, text, maxW, startSize, minSize, weight) {
  var size = startSize;
  var label = String(text || '');
  ctx.font = (weight || '400') + ' ' + size + 'px sans-serif';
  if (!ctx.measureText) return { text: label, size: size };
  while (size > minSize && ctx.measureText(label).width > maxW) {
    size -= 1;
    ctx.font = (weight || '400') + ' ' + size + 'px sans-serif';
  }
  if (ctx.measureText(label).width <= maxW) return { text: label, size: size };
  while (label.length > 1 && ctx.measureText(label + '…').width > maxW) label = label.slice(0, -1);
  return { text: label + (label === text ? '' : '…'), size: size };
}

/** HUD 小按钮：透明底浮雕（半透明白底 + 细白描边 + 顶部内高光），弱化不抢主按钮 */
function drawHudChip(ctx, theme, rect, label, opts) {
  var o = opts || {};
  ctx.save();
  ctx.fillStyle = o.tint || 'rgba(255,255,255,0.30)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1;
  roundRect(ctx, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, rect.h / 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.moveTo(rect.x + rect.h / 2, rect.y + 1.5);
  ctx.lineTo(rect.x + rect.w - rect.h / 2, rect.y + 1.5);
  ctx.stroke();
  ctx.fillStyle = o.textColor || theme.primaryDark;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 12px sans-serif';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
  ctx.restore();
}

/** 四角星光：小尺寸装饰点，用于每日福利入口的点睛 */
function drawSparkle(ctx, cx, cy, r) {
  ctx.beginPath();
  for (var i = 0; i < 8; i++) {
    var a = (Math.PI / 4) * i - Math.PI / 2;
    var rr = i % 2 === 0 ? r : r * 0.4;
    var px = cx + Math.cos(a) * rr;
    var py = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/** 今日福利按钮：暖金磨砂浮雕 + 星光点缀，比「关卡」更醒目，可领取时进一步提亮 */
function drawDailyChip(ctx, theme, rect, label, ready) {
  ctx.save();
  var g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  if (ready) {
    g.addColorStop(0, 'rgba(255,247,222,0.96)');
    g.addColorStop(1, 'rgba(255,214,142,0.90)');
  } else {
    g.addColorStop(0, 'rgba(255,249,232,0.80)');
    g.addColorStop(1, 'rgba(255,228,180,0.66)');
  }
  ctx.fillStyle = g;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fill();

  ctx.strokeStyle = ready ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.88)';
  ctx.lineWidth = ready ? 1.4 : 1;
  roundRect(ctx, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, rect.h / 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.72)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rect.x + rect.h / 2, rect.y + 1.6);
  ctx.lineTo(rect.x + rect.w - rect.h / 2, rect.y + 1.6);
  ctx.stroke();

  var ix = rect.x + 12, iy = rect.y + rect.h / 2;
  ctx.fillStyle = ready ? '#F0932B' : '#E9A23B';
  drawSparkle(ctx, ix, iy, ready ? 5.2 : 4.4);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(ix - 0.6, iy - 0.6, 1.2, 0, Math.PI * 2);
  ctx.fill();

  var textW = rect.w - 28;
  var textX = rect.x + 20;
  var fit = fitText(ctx, label, textW, ready ? 12 : 11.5, 9, '700');
  ctx.font = '700 ' + fit.size + 'px sans-serif';
  ctx.fillStyle = ready ? '#AE5D12' : '#A66825';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fit.text, textX + textW / 2, rect.y + rect.h / 2 + 0.5);
  ctx.restore();
}

/** HUD 面板：透明底浮雕（半透明白底 + 白描边 + 上内高光 + 下内阴影），不再是一块死白 */
function drawEmbossPanel(ctx, x, y, w, h, r) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.46)';
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(x + r, y + 1.5);
  ctx.lineTo(x + w - r, y + 1.5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(140,158,185,0.18)';
  ctx.beginPath();
  ctx.moveTo(x + r, y + h - 1.5);
  ctx.lineTo(x + w - r, y + h - 1.5);
  ctx.stroke();
  ctx.restore();
}

/**
 * 顶部信息栏：闯关模式显示 关卡·玩法·目标·进度·倒计时；
 * 解压关显示解压倒计时；无尽模式显示连爆分与戳破数。
 * info = { mode, level, stageName, target, progress, ratio, timeLeft, score, popped, maxCombo, skinName }
 */
function drawHud(ctx, width, theme, info, safeTop, menuButton) {
  var layout = hudLayout(width, safeTop, menuButton, info.mode);
  var pad = layout.pad;
  ctx.save();
  ctx.textBaseline = 'middle';

  // 标题
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text;
  ctx.font = '700 18px sans-serif';
  ctx.fillText('捏泡泡砰砰', pad, layout.headerY);

  // 按钮行（靠左，避开右上胶囊）：同一基线、同一高度、统一透明底浮雕
  var lbW = 60, lbH = layout.btnH, lbX = pad, lbY = layout.btnY;
  var levelButton = { x: lbX, y: lbY, w: lbW, h: lbH };
  drawHudChip(ctx, theme, levelButton, '关卡 ›');

  var dailyButton = null;
  if (info.dailyLabel) {
    var dailyW = 96;
    dailyButton = { x: lbX + lbW + 8, y: lbY, w: dailyW, h: lbH };
    drawDailyChip(ctx, theme, dailyButton, info.dailyLabel, !!info.dailyReady);
  }

  var skinButton = null;
  if (info.skinName && (info.mode === 'endless' || info.mode === 'relax' || info.mode === 'park' || info.mode === 'wall')) {
    var sbW = 64, sbX = lbX + lbW + 8;
    skinButton = { x: sbX, y: lbY, w: sbW, h: lbH };
    drawHudChip(ctx, theme, skinButton, '皮肤 ›');
  }

  // 贴纸墙右侧固定「返回」；无尽模式右侧固定「闯关」，一步回到闯关玩法
  var backButton = null;
  var playButton = null;
  if (info.mode === 'wall' || info.mode === 'endless') {
    var exitW = info.mode === 'endless' ? 64 : 56;
    var exitBtn = { x: layout.headRight - exitW, y: lbY, w: exitW, h: lbH };
    drawHudChip(ctx, theme, exitBtn, info.mode === 'endless' ? '闯关 ›' : '返回');
    if (info.mode === 'wall') backButton = exitBtn;
    else playButton = exitBtn;
  }
  // 标题右对齐时避开右侧固定按钮
  var titleRight = (backButton || playButton) ? (backButton || playButton).x - 8 : layout.headRight;

  // 关卡名和「关卡」按钮同一行：按钮在左，关卡信息在右。贴纸墙紧跟在按钮后面。
  var headLeft = pad + lbW + 10;
  if (dailyButton) headLeft = dailyButton.x + dailyButton.w + 10;
  if (skinButton) headLeft = skinButton.x + skinButton.w + 10;
  ctx.fillStyle = theme.primaryDark;
  if (info.mode === 'wall') {
    ctx.textAlign = 'left';
    ctx.font = '600 13px sans-serif';
    var wallTitleRight = titleRight;
    if (headLeft + 40 <= wallTitleRight) ctx.fillText('泡泡墙', headLeft, layout.rowY);
  } else if (titleRight - headLeft >= 40) {
    ctx.textAlign = 'right';
    var head = info.mode === 'relax' ? '解压时间'
      : (info.mode === 'endless' ? '无尽模式'
        : (info.mode === 'park' ? (info.parkName || '泡泡乐园')
          : '第 ' + info.level + ' 关 · ' + (info.stageName || '')));
    var headFit = fitText(ctx, head, Math.max(48, titleRight - headLeft), 13, 10, '600');
    ctx.font = '600 ' + headFit.size + 'px sans-serif';
    ctx.fillText(headFit.text, titleRight, layout.rowY);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '500 12px sans-serif';
  var sub = info.mode === 'relax' ? '放松戳，不计进度'
    : (info.mode === 'park' ? (info.parkHint || '') : '');
  if (sub) {
    var subFitWall = fitText(ctx, sub, Math.max(80, width - pad * 2), 12, 10, '500');
    ctx.font = '500 ' + subFitWall.size + 'px sans-serif';
    ctx.fillText(subFitWall.text, pad, layout.subY);
  }

  // 面板：闯关/解压=倒计时+进度条；无尽=统计三栏
  var panelY = layout.panelY, panelH = layout.panelH, panelW = width - pad * 2;
  drawEmbossPanel(ctx, pad, panelY, panelW, panelH, 16);

  if (info.mode === 'endless') {
    var stats = [
      { label: '连爆分', value: fmtScore(info.score || 0), color: theme.primaryDark },
      { label: '已戳破', value: String(info.popped || 0), color: theme.star },
      { label: '最高连爆', value: String(info.maxCombo || 0), color: theme.text }
    ];
    var cellW = panelW / stats.length;
    stats.forEach(function (item, i) {
      var cellX = pad + cellW * i;
      var cx = cellX + cellW / 2;
      if (i > 0) {
        ctx.strokeStyle = 'rgba(150,170,190,0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cellX, panelY + 14);
        ctx.lineTo(cellX, panelY + panelH - 14);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textMuted;
      ctx.font = '400 11px sans-serif';
      ctx.fillText(item.label, cx, panelY + 22);
      ctx.fillStyle = item.color;
      ctx.font = '700 18px sans-serif';
      ctx.fillText(item.value, cx, panelY + 46);
    });
  } else if (info.mode === 'relax' || info.mode === 'park') {
    // 解压关 / 乐园：倒计时 + 进度条
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '400 11px sans-serif';
    ctx.fillText(info.mode === 'park' ? '乐园倒计时' : '解压倒计时', pad + 16, panelY + 20);
    var tl = info.timeLeft || 0;
    ctx.fillStyle = tl <= 10 ? theme.fail : theme.star;
    ctx.font = '700 26px sans-serif';
    ctx.fillText(tl + 's', pad + 16, panelY + 45);
    var rx = pad + 110, rw = panelW - 110 - 24, ry = panelY + 30, rh = 10;
    ctx.fillStyle = 'rgba(200,215,230,0.45)';
    roundRect(ctx, rx, ry, rw, rh, 5);
    ctx.fill();
    var rpct = info.ratio || 0;
    if (rpct > 0) {
      ctx.fillStyle = theme.primary;
      roundRect(ctx, rx, ry, Math.max(8, rw * rpct), rh, 5);
      ctx.fill();
    }
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 11px sans-serif';
    ctx.fillText(info.mode === 'park' ? (info.parkHintShort || info.parkHint || '轻松玩一会儿') : '放松解压中…', rx, ry + 24);
  } else if (info.mode === 'wall') {
    // 三栏数据条：左「剩余贴纸」、中「当前形状/收藏」、右「拼贴进度/当前页」，不写空泛文案
    var stats = info.wallStats || [];
    var colW = (panelW - 24) / Math.max(1, stats.length);
    var statX = pad + 12;
    stats.forEach(function (item, i) {
      var cellX = statX + i * colW;
      if (i > 0) {
        ctx.strokeStyle = 'rgba(150,170,190,0.20)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cellX, panelY + 12);
        ctx.lineTo(cellX, panelY + panelH - 12);
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textMuted;
      ctx.font = '400 10px sans-serif';
      ctx.fillText(item.label, cellX + colW / 2, panelY + 16);
      ctx.fillStyle = i === 0 ? theme.star : theme.text;
      var statFit = fitText(ctx, item.value, colW - 10, 18, 11, '700');
      ctx.font = '700 ' + statFit.size + 'px sans-serif';
      ctx.fillText(statFit.text, cellX + colW / 2, panelY + 38);
    });
  } else {
    // 闯关：倒计时 + 进度条 + 任务说明
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '400 11px sans-serif';
    ctx.fillText('倒计时', pad + 16, panelY + 16);
    var tl = info.timeLeft || 0;
    ctx.fillStyle = tl <= 10 ? theme.fail : theme.star;
    ctx.font = '700 28px sans-serif';
    ctx.fillText(tl + 's', pad + 16, panelY + 40);
    // 进度条
    var barX = pad + 120, barW = panelW - 120 - 18, barY = panelY + 24, barH = 10;
    ctx.fillStyle = 'rgba(200,215,230,0.45)';
    roundRect(ctx, barX, barY, barW, barH, 5);
    ctx.fill();
    var pct = Math.max(0, Math.min(1, info.ratio || 0));
    if (pct > 0) {
      ctx.fillStyle = theme.primary;
      roundRect(ctx, barX, barY, Math.max(8, barW * pct), barH, 5);
      ctx.fill();
    }
    // 分隔线
    ctx.strokeStyle = 'rgba(150,170,190,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad + 16, panelY + 58);
    ctx.lineTo(pad + panelW - 16, panelY + 58);
    ctx.stroke();
    // 多色目标：一行色点胶囊「● 18/18」，不再重复目标文案 + 进度文案 + 说明文案
    var goals = info.goals || [];
    if (goals.length) {
      var goalGap = 8;
      var goalW = Math.min(116, (panelW - 32 - goalGap * (goals.length - 1)) / goals.length);
      var goalY = panelY + 70, goalH = 36;
      goals.forEach(function (g, gi) {
        var gx = pad + 16 + gi * (goalW + goalGap);
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        roundRect(ctx, gx, goalY, goalW, goalH, goalH / 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1;
        roundRect(ctx, gx + 0.5, goalY + 0.5, goalW - 1, goalH - 1, goalH / 2);
        ctx.stroke();
        var cd = colorDef2(g.colorId);
        var dotX = gx + 15, dotY = goalY + goalH / 2;
        ctx.beginPath();
        ctx.fillStyle = cd.solid;
        ctx.arc(dotX, dotY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
        var gtxt = (g.got || 0) + '/' + g.count;
        var gfit = fitText(ctx, gtxt, goalW - 32, 13, 10, '700');
        ctx.textAlign = 'center';
        ctx.fillStyle = (g.got || 0) >= g.count ? theme.success : theme.primaryDark;
        ctx.font = '700 ' + gfit.size + 'px sans-serif';
        ctx.fillText(gfit.text, dotX + 8 + (goalW - 32) / 2, dotY + 0.5);
      });
      ctx.restore();
      return {
        levelButton: { x: lbX, y: lbY, w: lbW, h: lbH },
        skinButton: skinButton,
        backButton: backButton,
        playButton: playButton,
        dailyButton: dailyButton,
        bottom: layout.bottom
      };
    }
    // 目标、进度、色块 chips 一行排布：把 chips 宽度计入换行判定，杜绝重叠
    var progressText = info.progress || '';
    var targetText = info.target || '';
    var chips = info.chips || [];
    var chipStep = 20;
    var chipsW = chips.length * chipStep;
    var targetFit = fitText(ctx, targetText, panelW - 32, 16, 12, '700');
    ctx.font = '700 ' + targetFit.size + 'px sans-serif';
    var targetW = ctx.measureText ? ctx.measureText(targetFit.text).width : targetFit.text.length * 14;
    var progressFit = fitText(ctx, progressText, panelW - 32, 14, 11, '700');
    ctx.font = '700 ' + progressFit.size + 'px sans-serif';
    var progressW = ctx.measureText ? ctx.measureText(progressFit.text).width : progressFit.text.length * 12;
    var stacked = targetW + progressW + chipsW + 32 > panelW - 32;
    if (stacked) {
      progressFit = fitText(ctx, progressText, Math.max(60, panelW - 32 - chipsW - 16), 14, 10, '700');
      ctx.font = '700 ' + progressFit.size + 'px sans-serif';
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.primaryDark;
    ctx.font = '700 ' + targetFit.size + 'px sans-serif';
    ctx.fillText(targetFit.text, pad + 16, panelY + 76);
    // 规则提示可视化：目标里涉及的颜色，用真实色块圆点展示，比灰色小字直观
    if (chips.length) {
      var chipX = stacked ? (pad + 22) : (pad + panelW - 16 - progressW - 12);
      var chipY = stacked ? (panelY + 98) : (panelY + 76);
      for (var ci = 0; ci < chips.length; ci++) {
        var chip = chips[ci];
        var cd = colorDef2(chip.colorId);
        var dotX = chipX + ci * chipStep;
        ctx.beginPath();
        ctx.fillStyle = cd.solid;
        ctx.arc(dotX, chipY, 6, 0, Math.PI * 2);
        ctx.fill();
        if (chip.bomb) {
          // 炸弹色：红圈 + 白叉，一眼看出「不能碰」
          ctx.strokeStyle = theme.fail;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(dotX, chipY, 8.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(dotX - 3.5, chipY - 3.5);
          ctx.lineTo(dotX + 3.5, chipY + 3.5);
          ctx.moveTo(dotX + 3.5, chipY - 3.5);
          ctx.lineTo(dotX - 3.5, chipY + 3.5);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    ctx.fillStyle = theme.star;
    ctx.font = '700 ' + progressFit.size + 'px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(progressFit.text, pad + panelW - 16, stacked ? (panelY + 98) : (panelY + 76));
  }

  ctx.restore();
  return {
    levelButton: { x: lbX, y: lbY, w: lbW, h: lbH },
    skinButton: skinButton,
    backButton: backButton,
    playButton: playButton,
    dailyButton: dailyButton,
    bottom: layout.bottom
  };
}

/** 底部提示 */
function drawHint(ctx, width, height, theme, safeBottom, text) {
  if (!text) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  var hintFit = fitText(ctx, text, width - 36, 12, 10, '400');
  ctx.font = '400 ' + hintFit.size + 'px sans-serif';
  var tw = ctx.measureText ? ctx.measureText(hintFit.text).width : 210;
  var pillW = Math.min(width - 16, tw + 30);
  var pillH = 26;
  var px = width / 2 - pillW / 2;
  var py = height - safeBottom - 34;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  roundRect(ctx, px, py, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.fillStyle = theme.textMuted;
  ctx.fillText(hintFit.text, width / 2, py + pillH / 2);
  ctx.restore();
}

/** 通用按钮 */
/**
 * 弹窗按钮：磨砂玻璃质感，圆角矩形（非胶囊），弱化边框不刺眼。
 * primary=主题渐变实心 / ghost=透白磨砂 / soft=淡主题色磨砂（广告入口）
 */
function drawButton(ctx, theme, rect, label, style) {
  var filled = style === 'primary';
  var soft = style === 'soft';
  var r = Math.min(16, rect.h * 0.36);
  ctx.save();
  if (filled) {
    ctx.shadowColor = 'rgba(60,100,155,0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    var top = theme.homeButtonTop || theme.primary || '#6AA9E6';
    var bottom = theme.homeButtonBottom || theme.primaryDark || top;
    var g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = soft ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.78)';
  }
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, r);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = filled ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 1;
  roundRect(ctx, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, r);
  ctx.stroke();
  // 顶部内高光 + 底部浅内阴影，做出磨砂浮雕层次
  ctx.strokeStyle = filled ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.moveTo(rect.x + r, rect.y + 1.5);
  ctx.lineTo(rect.x + rect.w - r, rect.y + 1.5);
  ctx.stroke();
  if (!filled) {
    ctx.strokeStyle = 'rgba(140,158,185,0.14)';
    ctx.beginPath();
    ctx.moveTo(rect.x + r, rect.y + rect.h - 1.5);
    ctx.lineTo(rect.x + rect.w - r, rect.y + rect.h - 1.5);
    ctx.stroke();
  }

  var fit = fitText(ctx, label, rect.w - 24, 14, 11, '600');
  ctx.fillStyle = filled ? '#FFFFFF' : (soft ? theme.primaryDark : theme.text);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 ' + fit.size + 'px sans-serif';
  ctx.fillText(fit.text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
  ctx.restore();
  return rect;
}

/** 励志弹句 */
function drawQuote(ctx, width, height, theme, quote, now) {
  if (!quote) return;
  var age = now - quote.born;
  if (age < 0 || age >= quote.duration) return;
  var t = age / quote.duration;
  var alpha = Math.min(1, t / 0.18) * Math.min(1, (1 - t) / 0.28);
  if (alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '600 15px sans-serif';
  var tw = ctx.measureText ? ctx.measureText(quote.text).width : quote.text.length * 15;
  var cardW = Math.min(width * 0.88, tw + 52);
  var cardH = 72;
  var x = (width - cardW) / 2;
  var y = height * 0.56 - cardH / 2 - t * 10;

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  roundRect(ctx, x, y, cardW, cardH, 18);
  ctx.fill();
  ctx.fillStyle = theme.primary;
  roundRect(ctx, x + 12, y + 16, 3, cardH - 32, 1.5);
  ctx.fill();

  ctx.fillStyle = theme.primaryDark;
  ctx.font = '600 15px sans-serif';
  ctx.fillText(quote.text, width / 2, y + cardH / 2 - 7);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '400 10px sans-serif';
  ctx.fillText('— 给自己一点鼓励 —', width / 2, y + cardH / 2 + 16);
  ctx.restore();
}

/**
 * 通用模态弹窗：通关 / 失败 / 解压结束 / 解锁无尽。
 * data = { title, lines:[], primary:{label,action}|null, secondary:{label,action}|null, extra:{label,action}|null, accent }
 * 返回按钮 rects：[{rect,action}, ...]
 */
function drawModal(ctx, width, height, theme, data, now) {
  if (!data) return [];
  ctx.save();
  // 轻遮罩，透出底下彩色泡泡；卡片走高透磨砂白，不再死白压屏
  ctx.fillStyle = 'rgba(45,58,74,0.38)';
  ctx.fillRect(0, 0, width, height);

  var panelW = width * 0.86;
  var lines = data.lines || [];
  var lineH = 23;
  var triple = !!(data.extra && data.primary && data.secondary);
  var panelH = 156 + lines.length * lineH + (triple ? 44 : 0);
  var x = (width - panelW) / 2;
  var y = (height - panelH) / 2;
  var cx = width / 2;

  ctx.shadowColor = 'rgba(45,58,74,0.16)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = 'rgba(255,255,255,0.90)';
  roundRect(ctx, x, y, panelW, panelH, 24);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x + 0.75, y + 0.75, panelW - 1.5, panelH - 1.5, 24);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 24, y + 1.5);
  ctx.lineTo(x + panelW - 24, y + 1.5);
  ctx.stroke();

  // 标题上方一枚柔和色点代替大橙字，标题统一深色
  ctx.beginPath();
  ctx.fillStyle = data.accent || theme.star;
  ctx.arc(cx, y + 28, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.text;
  ctx.font = '700 22px sans-serif';
  ctx.fillText(data.title || '', cx, y + 56);

  lines.forEach(function (line, i) {
    ctx.fillStyle = i === 0 ? theme.text : theme.textMuted;
    ctx.font = (i === 0 ? '600 14px' : '500 13px') + ' sans-serif';
    ctx.fillText(line, cx, y + 92 + i * lineH);
  });

  var btns = [];
  var btnY = y + panelH - 58;
  var side = 20;
  var gap = 10;
  var innerW = panelW - side * 2;
  var pairW = (innerW - gap) / 2;
  var leftX = x + side;
  var rightX = leftX + pairW + gap;
  var btnH = 44;

  if (triple) {
    // 三个按钮：广告入口单独一行淡主题色磨砂，主/次并排等宽
    var eRect0 = { x: leftX, y: btnY - 52, w: innerW, h: 40 };
    drawButton(ctx, theme, eRect0, data.extra.label, 'soft');
    btns.push({ rect: eRect0, action: data.extra.action });
    var sRect0 = { x: leftX, y: btnY, w: pairW, h: btnH };
    drawButton(ctx, theme, sRect0, data.secondary.label, 'ghost');
    btns.push({ rect: sRect0, action: data.secondary.action });
    var pRect0 = { x: rightX, y: btnY, w: pairW, h: btnH };
    drawButton(ctx, theme, pRect0, data.primary.label, 'primary');
    btns.push({ rect: pRect0, action: data.primary.action });
  } else if (data.extra && data.primary) {
    // 通关弹窗：左广告入口淡磨砂，右主按钮渐变实心，并排等宽
    var pairE = { x: leftX, y: btnY, w: pairW, h: btnH };
    drawButton(ctx, theme, pairE, data.extra.label, 'soft');
    btns.push({ rect: pairE, action: data.extra.action });
    var pairP = { x: rightX, y: btnY, w: pairW, h: btnH };
    drawButton(ctx, theme, pairP, data.primary.label, 'primary');
    btns.push({ rect: pairP, action: data.primary.action });
  } else if (data.extra && data.secondary) {
    // 失败弹窗：左「重试本关」透白磨砂，右「看广告复活」实心，并排等宽
    var pairS = { x: leftX, y: btnY, w: pairW, h: btnH };
    drawButton(ctx, theme, pairS, data.secondary.label, 'ghost');
    btns.push({ rect: pairS, action: data.secondary.action });
    var pairEV = { x: rightX, y: btnY, w: pairW, h: btnH };
    drawButton(ctx, theme, pairEV, data.extra.label, 'primary');
    btns.push({ rect: pairEV, action: data.extra.action });
  } else if (data.primary && data.secondary) {
    var sRect = { x: leftX, y: btnY, w: pairW, h: btnH };
    drawButton(ctx, theme, sRect, data.secondary.label, 'ghost');
    btns.push({ rect: sRect, action: data.secondary.action });
    var pRect = { x: rightX, y: btnY, w: pairW, h: btnH };
    drawButton(ctx, theme, pRect, data.primary.label, 'primary');
    btns.push({ rect: pRect, action: data.primary.action });
  } else {
    var only = data.extra || data.secondary || data.primary;
    if (only) {
      var bRect = { x: leftX, y: btnY, w: innerW, h: btnH };
      drawButton(ctx, theme, bRect, only.label, 'primary');
      btns.push({ rect: bRect, action: only.action });
    }
  }

  ctx.restore();
  return btns;
}

/** 一颗通透的高光装饰泡泡 */
function drawGlossBubble(ctx, cx, cy, r, tint) {
  if (r <= 0.5) return;
  var g = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.34, r * 0.06, cx, cy, r);
  g.addColorStop(0, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.45, tint);
  g.addColorStop(1, 'rgba(255,255,255,0.04)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = Math.max(0.7, r * 0.045);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(cx - r * 0.34, cy - r * 0.36, Math.max(1, r * 0.16), 0, Math.PI * 2);
  ctx.fill();
}

/** 首页背景上升泡泡（纯时间函数，无需状态；主按钮附近留白） */
function drawHomeBubbles(ctx, width, height, now, focusY) {
  var tints = [
    'rgba(255,182,208,0.30)', 'rgba(150,210,250,0.30)', 'rgba(255,224,150,0.28)',
    'rgba(166,234,206,0.28)', 'rgba(205,184,248,0.28)'
  ];
  var span = height + 120;
  for (var i = 0; i < 16; i++) {
    var r = 7 + (i * 7) % 19;
    var speed = 0.012 + (i % 5) * 0.0035;
    var base = (i * 83.7) % span;
    var y = height + r + 30 - ((base + now * speed) % span);
    var frac = (i * 0.371 + 0.11) % 1;
    var x = width * frac + Math.sin(now * 0.0007 + i * 1.9) * (8 + (i % 3) * 6);
    if (focusY && Math.abs(y - focusY) < 58 && x > width * 0.18 && x < width * 0.82) continue;
    drawGlossBubble(ctx, x, y, r, tints[i % tints.length]);
  }
}

/** 主按钮边缘浮动的小泡泡，盖在按钮上增强「可捏」氛围 */
function drawHomeButtonBubbles(ctx, width, height, now, focusY) {
  var tints = ['rgba(255,182,208,0.55)', 'rgba(150,210,250,0.55)', 'rgba(255,224,150,0.55)', 'rgba(205,184,248,0.55)'];
  var accent = [
    { fx: 0.08, fy: -0.56, r: 11, t: 0, p: 0 },
    { fx: 0.92, fy: -0.42, r: 8,  t: 1, p: 1.8 },
    { fx: 0.06, fy: 0.52,  r: 7,  t: 2, p: 3.1 },
    { fx: 0.94, fy: 0.58,  r: 10, t: 3, p: 4.5 }
  ];
  accent.forEach(function (a) {
    var ax = width * a.fx + Math.sin(now * 0.0014 + a.p) * 4;
    var ay = focusY + a.fy * 62 + Math.cos(now * 0.0018 + a.p) * 5;
    if (ay < 70 || ay > height - 30) return;
    drawGlossBubble(ctx, ax, ay, a.r, tints[a.t]);
  });
}

/** 首页居中主按钮：跟随当前主题配色的胶囊 + 轻微呼吸光晕 */
function drawHomePrimary(ctx, theme, rect, label, now) {
  var top = theme.homeButtonTop || theme.primary || '#6AA9E6';
  var bottom = theme.homeButtonBottom || theme.primaryDark || top;
  ctx.save();
  var pulse = 0.5 + 0.5 * Math.sin(now * 0.0026);
  ctx.globalAlpha = 0.12 + pulse * 0.08;
  ctx.fillStyle = top;
  roundRect(ctx, rect.x - 6, rect.y - 6, rect.w + 12, rect.h + 12, (rect.h + 12) / 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  var g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(rect.x + rect.h / 2, rect.y + 1.5);
  ctx.lineTo(rect.x + rect.w - rect.h / 2, rect.y + 1.5);
  ctx.stroke();

  var fit = fitText(ctx, label, rect.w - 48, 19, 14, '700');
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + fit.size + 'px sans-serif';
  ctx.fillText(fit.text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
  ctx.restore();
}

/** 首页底部弱化小按钮 */
function drawHomeMiniButton(ctx, theme, rect, label) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 1;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = theme.primaryDark || theme.primary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 11px sans-serif';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.restore();
}

/** 首页透明底小按钮：无实底、白色细描边，弱化不抢主按钮 */
function drawHomeGhostButton(ctx, theme, rect, label) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.stroke();
  ctx.fillStyle = theme.primaryDark || theme.primary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 11px sans-serif';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
  ctx.restore();
}

/** 颜色混合：hex 与白/黑按比例混合，用于泡泡身体的立体渐变 */
function mixRankColor(hex, lighten, t) {
  var h = String(hex || '#57B7F4').replace('#', '');
  if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
  var n = parseInt(h, 16);
  if (isNaN(n)) n = 0x57B7F4;
  var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  var target = lighten ? 255 : 0;
  r = Math.round(r + (target - r) * t);
  g = Math.round(g + (target - g) * t);
  b = Math.round(b + (target - b) * t);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

/**
 * 段位 Q 版漫画形象：白色奶萌小泡泡，墨线描边 + 睫毛大眼 + 张嘴笑 + 斜线腮红，
 * 头顶戴银色三尖皇冠（银渐变 + 圆珠 + 冰蓝宝石）。不按段位染色，避免发灰。
 */
function drawRankMascot(ctx, cx, cy, r, rank, img) {
  // 优先使用 PNG 形象素材：8 段位各有不同颜色/款式的皇冠，按 rank.index 取用
  var chosen = img;
  if (Array.isArray(img)) {
    var pick = rank && typeof rank.index === 'number' ? rank.index : 0;
    chosen = img[pick] || img[0];
  }
  if (chosen) {
    var size = r * 2.5;
    ctx.save();
    ctx.drawImage(chosen, cx - size / 2, cy - r * 1.42, size, size);
    ctx.restore();
    return;
  }
  var idx = rank && typeof rank.index === 'number' ? rank.index : 0;
  var ink = '#3A5270';
  var lw = Math.max(1.5, r * 0.085);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 外圈柔光，让徽章像浮在卡片上
  var glow = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.55);
  glow.addColorStop(0, 'rgba(255,255,255,0.88)');
  glow.addColorStop(0.55, 'rgba(255,255,255,0.36)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.55, 0, Math.PI * 2);
  ctx.fill();

  // 脚下淡蓝小影子，白泡泡在浅色卡片上也能浮起来
  ctx.fillStyle = 'rgba(120,165,210,0.18)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.95, r * 0.6, r * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();

  // 奶白色泡泡身体（左上亮白、右下淡蓝，立体柔润）
  var body = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.4, r * 0.06, cx + r * 0.08, cy + r * 0.22, r * 1.08);
  body.addColorStop(0, '#FFFFFF');
  body.addColorStop(0.46, '#F8FCFF');
  body.addColorStop(0.78, '#DCEEFD');
  body.addColorStop(1, '#B6D5F2');
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();

  // 圆内：底部月牙阴影 + 头顶高光 + 底部反光
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  var shade = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.25, r * 0.5, cx, cy + r * 0.16, r * 1.18);
  shade.addColorStop(0, 'rgba(255,255,255,0)');
  shade.addColorStop(0.74, 'rgba(120,170,220,0.05)');
  shade.addColorStop(1, 'rgba(84,138,198,0.34)');
  ctx.fillStyle = shade;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.3, cy - r * 0.5, r * 0.3, r * 0.15, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - r * 0.64, cy - r * 0.14, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, Math.PI * 0.3, Math.PI * 0.7);
  ctx.stroke();
  ctx.restore();

  // 墨线描边（漫画感的关键）
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = ink;
  ctx.lineWidth = lw;
  ctx.stroke();

  // Q 版表情：睫毛大眼（渐变虹膜 + 双高光 + 蓝反光）+ 斜线腮红 + 张嘴笑
  var eyeY = cy + r * 0.06;
  var eyeDx = r * 0.36;
  var eyeRx = r * 0.19;
  var eyeRy = r * 0.25;
  [-1, 1].forEach(function (dir) {
    var ex = cx + dir * eyeDx;
    var iris = ctx.createLinearGradient(ex, eyeY - eyeRy, ex, eyeY + eyeRy);
    iris.addColorStop(0, '#1E2E45');
    iris.addColorStop(0.58, '#2E4668');
    iris.addColorStop(1, '#5E8CC0');
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = iris;
    ctx.fill();
    // 上眼睑墨线加粗（漫画眼）
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.3, r * 0.075);
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeRx, eyeRy, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    // 双高光
    ctx.fillStyle = 'rgba(255,255,255,0.97)';
    ctx.beginPath();
    ctx.arc(ex - eyeRx * 0.3, eyeY - eyeRy * 0.36, eyeRx * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + eyeRx * 0.38, eyeY + eyeRy * 0.36, eyeRx * 0.22, 0, Math.PI * 2);
    ctx.fill();
    // 虹膜下方蓝反光
    ctx.fillStyle = 'rgba(140,206,255,0.7)';
    ctx.beginPath();
    ctx.ellipse(ex + eyeRx * 0.02, eyeY + eyeRy * 0.62, eyeRx * 0.42, eyeRx * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    // 外眼角翘睫毛
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.1, r * 0.06);
    ctx.beginPath();
    ctx.moveTo(ex + dir * eyeRx * 1.15, eyeY - eyeRy * 0.62);
    ctx.quadraticCurveTo(ex + dir * eyeRx * 1.7, eyeY - eyeRy * 0.95, ex + dir * eyeRx * 1.95, eyeY - eyeRy * 0.66);
    ctx.stroke();
  });
  // 腮红：粉椭圆 + 三道斜线
  [-1, 1].forEach(function (dir) {
    var bx = cx + dir * r * 0.58;
    var by = cy + r * 0.38;
    ctx.fillStyle = 'rgba(255,142,170,0.42)';
    ctx.beginPath();
    ctx.ellipse(bx, by, r * 0.19, r * 0.115, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,110,140,0.65)';
    ctx.lineWidth = Math.max(0.9, r * 0.038);
    for (var k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(bx + k * r * 0.1 - r * 0.035, by + r * 0.07);
      ctx.lineTo(bx + k * r * 0.1 + r * 0.035, by - r * 0.07);
      ctx.stroke();
    }
  });
  // 张嘴笑（D 形口腔 + 粉舌头）
  var mY = cy + r * 0.46;
  var mW = r * 0.23;
  function mouthPath() {
    ctx.beginPath();
    ctx.moveTo(cx - mW, mY);
    ctx.quadraticCurveTo(cx, mY - r * 0.09, cx + mW, mY);
    ctx.quadraticCurveTo(cx + mW * 0.7, mY + r * 0.28, cx, mY + r * 0.29);
    ctx.quadraticCurveTo(cx - mW * 0.7, mY + r * 0.28, cx - mW, mY);
    ctx.closePath();
  }
  mouthPath();
  ctx.fillStyle = '#B84B60';
  ctx.fill();
  ctx.save();
  mouthPath();
  ctx.clip();
  ctx.beginPath();
  ctx.ellipse(cx, mY + r * 0.27, mW * 0.66, r * 0.14, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#FF90A8';
  ctx.fill();
  ctx.restore();
  mouthPath();
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.1, r * 0.06);
  ctx.stroke();

  // 银色皇冠（漫画版）：墨线描边 + 银渐变 + 底带 + 尖顶圆珠 + 冰蓝宝石
  var cw = r * 0.6;
  var cBaseY = cy - r * 0.7;
  var topY = cy - r * 1.46;
  var sideY = cy - r * 1.22;
  var valleyY = cy - r * 1.0;
  ctx.beginPath();
  ctx.moveTo(cx - cw, cBaseY);
  ctx.lineTo(cx - cw, sideY);
  ctx.lineTo(cx - cw * 0.5, valleyY);
  ctx.lineTo(cx, topY);
  ctx.lineTo(cx + cw * 0.5, valleyY);
  ctx.lineTo(cx + cw, sideY);
  ctx.lineTo(cx + cw, cBaseY);
  ctx.closePath();
  var crown = ctx.createLinearGradient(cx - cw, topY, cx + cw, cBaseY);
  crown.addColorStop(0, '#FFFFFF');
  crown.addColorStop(0.35, '#E9F1F9');
  crown.addColorStop(0.68, '#BFD0E0');
  crown.addColorStop(1, '#8FA5BB');
  ctx.fillStyle = crown;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.4, r * 0.075);
  ctx.stroke();
  // 皇冠左侧高光
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1, r * 0.045);
  ctx.beginPath();
  ctx.moveTo(cx - cw * 0.84, sideY + r * 0.1);
  ctx.lineTo(cx - cw * 0.84, cBaseY - r * 0.22);
  ctx.stroke();
  // 底边银带
  roundRect(ctx, cx - cw * 1.02, cBaseY - r * 0.14, cw * 2.04, r * 0.21, r * 0.09);
  var band = ctx.createLinearGradient(cx, cBaseY - r * 0.14, cx, cBaseY + r * 0.07);
  band.addColorStop(0, '#E8F1FA');
  band.addColorStop(1, '#A3B7CB');
  ctx.fillStyle = band;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.2, r * 0.065);
  ctx.stroke();
  // 三颗尖顶圆珠
  [[cx - cw, sideY], [cx, topY], [cx + cw, sideY]].forEach(function (p, i) {
    var br = r * (i === 1 ? 0.14 : 0.115);
    var bg = ctx.createRadialGradient(p[0] - br * 0.35, p[1] - br * 0.4, br * 0.12, p[0], p[1], br);
    bg.addColorStop(0, '#FFFFFF');
    bg.addColorStop(0.62, '#E6EEF6');
    bg.addColorStop(1, '#A9BDD0');
    ctx.beginPath();
    ctx.arc(p[0], p[1], br, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.1, r * 0.06);
    ctx.stroke();
  });
  // 中央菱形冰蓝宝石 + 白高光
  var gemY = cBaseY - r * 0.035;
  ctx.beginPath();
  ctx.moveTo(cx, gemY - r * 0.16);
  ctx.lineTo(cx + r * 0.135, gemY);
  ctx.lineTo(cx, gemY + r * 0.16);
  ctx.lineTo(cx - r * 0.135, gemY);
  ctx.closePath();
  var gem = ctx.createLinearGradient(cx, gemY - r * 0.16, cx, gemY + r * 0.16);
  gem.addColorStop(0, '#D4F4FF');
  gem.addColorStop(0.5, '#6CC8F5');
  gem.addColorStop(1, '#3B9AD6');
  ctx.fillStyle = gem;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1, r * 0.055);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.02, gemY - r * 0.1);
  ctx.lineTo(cx + r * 0.05, gemY - r * 0.015);
  ctx.lineTo(cx - r * 0.02, gemY + r * 0.01);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();

  // 段位越高，皇冠两侧的金色四角闪光越多
  function drawSparkle(px, py, rad, fill) {
    ctx.beginPath();
    ctx.moveTo(px, py - rad);
    ctx.quadraticCurveTo(px + rad * 0.18, py - rad * 0.18, px + rad, py);
    ctx.quadraticCurveTo(px + rad * 0.18, py + rad * 0.18, px, py + rad);
    ctx.quadraticCurveTo(px - rad * 0.18, py + rad * 0.18, px - rad, py);
    ctx.quadraticCurveTo(px - rad * 0.18, py - rad * 0.18, px, py - rad);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (idx >= 4) {
    drawSparkle(cx - r * 1.05, cy - r * 0.84, r * 0.21, '#FFD86B');
    drawSparkle(cx + r * 1.08, cy - r * 0.66, r * 0.16, '#FFE9A8');
  } else if (idx >= 2) {
    drawSparkle(cx + r * 1.04, cy - r * 0.62, r * 0.17, '#FFD86B');
  }
  ctx.restore();
}

/**
 * 打开首页：继续闯关按钮居中突出，今日贴纸/贴纸墙收在底部弱化显示。
 * info 来自 logic.homeStatus。返回按钮 [{rect, action}]。
 */
function drawHome(ctx, width, height, theme, info, safeTop, safeBottom, menuButton, now) {
  var data = info || {};
  var t = now || 0;
  var top = overlayTop(safeTop, menuButton);
  var pad = Math.max(16, width * 0.06);
  var bottom = height - (safeBottom || 0) - 14;
  var cardW = width - pad * 2;
  var buttons = [];

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.text;
  ctx.font = '700 24px sans-serif';
  ctx.fillText('捏泡泡砰砰', width / 2, top + 26);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '500 12px sans-serif';
  ctx.fillText('今天先领贴纸，再接着拼、接着闯', width / 2, top + 52);

  // 段位卡片：透明浮雕底 + 漫画泡泡形象 + 段位名/积分 + 进度条（从文字区起，不贴头像）+ 升级文案
  if (data.rank) {
    var rankCardY = top + 72;
    var rankCardH = 112;
    drawEmbossPanel(ctx, pad, rankCardY, cardW, rankCardH, 18);
    var rp = 14;
    var mascotR = 26;
    var mascotX = pad + rp + mascotR;
    var mascotY = rankCardY + 48;
    drawRankMascot(ctx, mascotX, mascotY, mascotR, data.rank, data.mascotImgs || data.mascotImg);
    var nameX = mascotX + mascotR + 14;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.text;
    ctx.font = '700 18px sans-serif';
    ctx.fillText(data.rank.name, nameX, rankCardY + 32);
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '600 11px sans-serif';
    ctx.fillText('积分 ' + data.rank.score, pad + cardW - rp, rankCardY + 32);
    var lvLine = 'Lv.' + ((data.rank.index || 0) + 1) + (data.rank.line ? ' · ' + data.rank.line : '');
    var lvFit = fitText(ctx, lvLine, cardW - (nameX - pad) - rp, 11, 8, '500');
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 ' + lvFit.size + 'px sans-serif';
    ctx.fillText(lvFit.text, nameX, rankCardY + 52);
    var barX = nameX, barW = pad + cardW - rp - nameX, barY = rankCardY + 66, barH = 9;
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    roundRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 1;
    roundRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.stroke();
    var prog = data.rank.progress || 0;
    if (prog > 0) {
      var fillW = Math.max(barH, Math.min(barW, barW * prog));
      var barGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
      barGrad.addColorStop(0, theme.primary || '#5AA9E6');
      barGrad.addColorStop(1, mixRankColor(theme.primary || '#5AA9E6', true, 0.32));
      ctx.fillStyle = barGrad;
      roundRect(ctx, barX, barY, fillW, barH, barH / 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      roundRect(ctx, barX + 3, barY + 2, Math.max(2, fillW - 6), 2.5, 1.25);
      ctx.fill();
      var knobX = barX + fillW - barH / 2;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(knobX, barY + barH / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = theme.primary || '#5AA9E6';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(knobX, barY + barH / 2, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    var subY = rankCardY + 94;
    var rankOn = data.leaderboardOn !== false;
    var subText = data.rank.next
      ? ('再赢 ' + data.rank.toNext + ' 分升级 ' + data.rank.next)
      : '已是最高段位，泡泡之巅等你登顶';
    if (rankOn) {
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.textMuted;
      ctx.font = '600 11px sans-serif';
      ctx.fillText(subText, barX, subY);
      var rankBtnW = 78, rankBtnH = 24;
      var rankRect = { x: pad + cardW - rp - rankBtnW, y: subY - rankBtnH / 2, w: rankBtnW, h: rankBtnH };
      drawHomeGhostButton(ctx, theme, rankRect, '好友排行');
      buttons.push({ rect: rankRect, action: 'home-rank' });
    } else {
      // 排行榜暂不上线：升级文案居中
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textMuted;
      ctx.font = '600 11px sans-serif';
      ctx.fillText(subText, width / 2, subY);
    }
  }

  var playH = Math.max(56, Math.min(68, Math.round(height * 0.082)));
  var playW = Math.min(cardW, 340);
  var playY = Math.round((top + bottom) / 2 - playH / 2 + (data.rank ? 14 : 0));
  var playCenterY = playY + playH / 2;

  drawHomeBubbles(ctx, width, height, t, playCenterY);

  ctx.textAlign = 'center';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '600 12px sans-serif';
  ctx.fillText(data.stageLine || '下一关', width / 2, playY - 52);
  var stFit = fitText(ctx, data.stageName || '', playW - 40, 19, 14, '700');
  ctx.fillStyle = theme.text;
  ctx.font = '700 ' + stFit.size + 'px sans-serif';
  ctx.fillText(stFit.text, width / 2, playY - 28);

  var playRect = { x: (width - playW) / 2, y: playY, w: playW, h: playH };
  drawHomePrimary(ctx, theme, playRect, data.playLabel || '开始闯关', t);
  drawHomeButtonBubbles(ctx, width, height, t, playCenterY);
  buttons.push({ rect: playRect, action: 'home-play' });

  ctx.textAlign = 'center';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '500 11px sans-serif';
  ctx.fillText('轻点继续，接着捏泡泡', width / 2, playY + playH + 20);

  var miniH = 28;
  var row1H = data.canClaim ? 60 : 48;
  var row2H = 70;
  var panelY = Math.max(bottom - (row1H + row2H), playY + playH + 44);
  var panelH = Math.max(84, bottom - panelY);
  if (panelH < row1H + row2H) {
    var k = panelH / (row1H + row2H);
    row1H = Math.floor(row1H * k);
    row2H = Math.floor(row2H * k);
  }
  var panelBottom = panelY + row1H + row2H;

  drawEmbossPanel(ctx, pad, panelY, cardW, panelBottom - panelY, 16);

  var ry = panelY;
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '600 11px sans-serif';
  ctx.fillText('今日贴纸', pad + 14, ry + 16);
  var dailyFit = fitText(ctx, data.dailyLine || '', cardW - 120, 14, 11, '600');
  ctx.fillStyle = theme.text;
  ctx.font = '600 ' + dailyFit.size + 'px sans-serif';
  ctx.fillText(dailyFit.text, pad + 14, ry + Math.min(36, row1H - 12));
  if (data.canClaim) {
    var claimRect = { x: pad + cardW - 92, y: ry + Math.max(6, (row1H - miniH) / 2), w: 78, h: miniH };
    drawHomeMiniButton(ctx, theme, claimRect, '领 ' + (data.reward || 3) + ' 张');
    buttons.push({ rect: claimRect, action: 'home-claim' });
  } else {
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.success;
    ctx.font = '500 11px sans-serif';
    ctx.fillText('明天再来', pad + cardW - 14, ry + row1H / 2);
  }
  ctx.strokeStyle = 'rgba(150,160,180,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad + 14, ry + row1H);
  ctx.lineTo(pad + cardW - 14, ry + row1H);
  ctx.stroke();

  ry = panelY + row1H;
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '600 11px sans-serif';
  ctx.fillText('贴纸墙', pad + 14, ry + 15);
  var wallFit = fitText(ctx, data.wallLine || '', cardW - 120, 13, 10, '600');
  ctx.fillStyle = theme.text;
  ctx.font = '600 ' + wallFit.size + 'px sans-serif';
  ctx.fillText(wallFit.text, pad + 14, ry + Math.min(33, row2H * 0.48));
  if (row2H >= 60) {
    var stickerFit = fitText(ctx, data.stickerLine || '', cardW - 120, 11, 10, '500');
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 ' + stickerFit.size + 'px sans-serif';
    ctx.fillText(stickerFit.text, pad + 14, ry + 52);
  }
  var wallRect = { x: pad + cardW - 92, y: ry + Math.max(6, (row2H - miniH) / 2), w: 78, h: miniH };
  // 新用户首屏曝光：泡泡墙入口带呼吸光环，引导第一屏就能感知到（点过一次就不再强调）
  if (data.highlightWall) {
    var glowP = 0.5 + 0.5 * Math.sin((t || 0) * 0.004);
    ctx.save();
    ctx.globalAlpha = 0.35 + glowP * 0.3;
    ctx.strokeStyle = theme.star;
    ctx.lineWidth = 2.5;
    roundRect(ctx, wallRect.x - 4, wallRect.y - 4, wallRect.w + 8, wallRect.h + 8, (wallRect.h + 8) / 2);
    ctx.stroke();
    ctx.restore();
  }
  drawHomeMiniButton(ctx, theme, wallRect, '去拼形状');
  buttons.push({ rect: wallRect, action: 'home-wall' });

  ctx.restore();
  return { buttons: buttons };
}

function overlayTop(safeTop, menuButton) {
  var top = safeTop + 10;
  if (menuButton && menuButton.bottom) top = Math.max(top, menuButton.bottom + 8);
  return top;
}

/** 关卡一览：当前这一轮的关卡 + 真实关卡号 + 章节与积分段位 */
function drawStages(ctx, width, height, theme, info, safeTop, safeBottom, menuButton) {
  ctx.save();
  ctx.fillStyle = 'rgba(45,58,74,0.5)';
  ctx.fillRect(0, 0, width, height);
  var panelW = width * 0.92;
  var minTop = overlayTop(safeTop, menuButton);
  var panelH = Math.min(560, height - minTop - safeBottom - 20);
  var x = (width - panelW) / 2;
  var y = Math.max(minTop, (height - panelH) / 2 - 4);
  var cx = width / 2;
  var pad = 16;

  ctx.fillStyle = theme.surface;
  roundRect(ctx, x, y, panelW, panelH, 22);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.text;
  ctx.font = '700 21px sans-serif';
  ctx.fillText('关卡进度', cx, y + 26);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '400 11px sans-serif';
  var ch = info.chapter || {};
  var rank = info.rank || {};
  var subParts = [];
  if (ch.name) subParts.push('第 ' + ch.chapter + '/' + ch.chapters + ' 章 · ' + ch.name);
  subParts.push('本月通关 ' + (info.cleared || 0) + '/' + (ch.total || 60) + ' 关');
  if (info.badges > 0) subParts.push('纪念徽章 ×' + info.badges);
  if (rank.name) subParts.push(rank.name + ' · ' + (rank.score || 0) + ' 积分');
  var sub = subParts.join(' · ');
  var subFit = fitText(ctx, sub, panelW - 28, 11, 10, '400');
  ctx.font = '400 ' + subFit.size + 'px sans-serif';
  ctx.fillText(subFit.text, cx, y + 48);

  var bx = x + pad;
  var bw = panelW - pad * 2;
  var listTop = y + 66;
  var endlessOn = (info.cleared || 0) >= (info.unlockAt || 12);
  var footerH = endlessOn ? 92 : 54;
  var listBottom = y + panelH - footerH;
  var stages = info.stages || [];
  var rowH = Math.min(36, (listBottom - listTop) / Math.max(1, stages.length));

  for (var i = 0; i < stages.length; i++) {
    var st = stages[i];
    var lv = st.level || (i + 1);
    var ry = listTop + i * rowH;
    var cur = lv === info.level;
    var done = lv <= info.cleared;
    if (cur) {
      ctx.fillStyle = 'rgba(90,169,230,0.12)';
      roundRect(ctx, bx, ry - 1, bw, rowH - 2, 8);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = done ? theme.success : (cur ? theme.primaryDark : theme.textMuted);
    var lvSize = rowH < 28 ? 11 : 13;
    var nameSize = rowH < 28 ? 11 : 12;
    ctx.font = (cur ? '700 ' : '500 ') + lvSize + 'px sans-serif';
    ctx.fillText('第' + lv + '关', bx + 8, ry + rowH / 2);
    ctx.fillStyle = cur ? theme.primaryDark : (done ? theme.text : theme.textMuted);
    ctx.font = (cur ? '600 ' : '400 ') + nameSize + 'px sans-serif';
    ctx.fillText(st.name || '', bx + 68, ry + rowH / 2);

    var skin = info.themes && info.themes[st.theme];
    if (skin) drawSkinBadge(ctx, bx + bw - 60, ry + rowH / 2, 5, skin);

    ctx.textAlign = 'right';
    ctx.fillStyle = done ? theme.success : (cur ? theme.star : theme.textMuted);
    ctx.font = '500 11px sans-serif';
    ctx.fillText(done ? '已通关' : (cur ? '进行中' : '未解锁'), bx + bw - 12, ry + rowH / 2);
  }

  ctx.restore();
  var btnY = y + panelH - 44;
  var backRect;
  var wallRect;
  var endlessRect = null;
  if (endlessOn) {
    var gap = 8;
    var btnW = Math.floor((panelW - 28 - gap * 2) / 3);
    var btnX = x + 14;
    backRect = { x: btnX, y: btnY, w: btnW, h: 36 };
    wallRect = { x: btnX + btnW + gap, y: btnY, w: btnW, h: 36 };
    endlessRect = { x: btnX + (btnW + gap) * 2, y: btnY, w: btnW, h: 36 };
    drawButton(ctx, theme, backRect, '知道了', 'primary');
    drawButton(ctx, theme, wallRect, '贴纸墙', 'ghost');
    drawButton(ctx, theme, endlessRect, '无尽 ›', 'ghost');
  } else {
    backRect = { x: cx - 128, y: btnY, w: 112, h: 36 };
    wallRect = { x: cx + 16, y: btnY, w: 112, h: 36 };
    drawButton(ctx, theme, backRect, '知道了', 'primary');
    drawButton(ctx, theme, wallRect, '贴纸墙', 'ghost');
  }
  return { backButton: backRect, wallButton: wallRect, endlessButton: endlessRect };
}

/** 皮肤颜色标志：纯色圆点（关卡一览的主题色标记） */
function drawSkinBadge(ctx, cx, cy, r, skin) {
  ctx.save();
  ctx.fillStyle = skin.primary;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 皮肤提示条 */
function drawSkinTip(ctx, width, height, theme, tip, now) {
  if (!tip) return;
  var age = now - tip.born;
  if (age < 0 || age >= tip.duration) return;
  var t = age / tip.duration;
  var alpha = Math.min(1, t / 0.15) * Math.min(1, (1 - t) / 0.25);
  if (alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 13px sans-serif';
  var tw = ctx.measureText ? ctx.measureText(tip.text).width : tip.text.length * 13;
  var w = Math.min(width * 0.86, tw + 40);
  var h = 40;
  var x = (width - w) / 2;
  var y = height * 0.72 - h / 2 + (1 - t) * 6;
  ctx.fillStyle = 'rgba(45,58,74,0.9)';
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(tip.text, width / 2, y + h / 2);
  ctx.restore();
}

/** 吹泡泡：按住长大的那颗，以及已经松手飘走的泡泡（skin 随本局泡泡外形） */
function drawBlowPark(ctx, park, theme, now, colorOf, skin) {
  if (!park) return;
  park.bubbles.forEach(function (b) {
    drawBubble(ctx, {
      x: b.x, y: b.y, r: b.r, state: 'floating',
      color: colorOf(b.colorId)
    }, theme, now, 260, skin);
  });
  if (park.holding) {
    drawBubble(ctx, {
      x: park.holdX, y: park.holdY, r: park.growR, state: 'floating',
      color: colorOf('blue')
    }, theme, now, 260, skin);
  }
}

/** 吹爆：按住变大，接近极限时发抖，爆开后播破裂动画 */
function drawBurstPark(ctx, park, theme, now, colorOf, skin) {
  if (!park) return;
  if (park.popping) {
    drawBubble(ctx, {
      x: park.popping.x,
      y: park.popping.y,
      r: park.popping.r,
      state: 'popping',
      popAt: park.popping.born,
      color: colorOf(park.popping.colorId)
    }, theme, now, 260, skin);
  }
  var colors = ['purple', 'orange', 'red', 'blue', 'green', 'yellow'];
  var shake = park.shake || 0;
  var ox = shake ? Math.sin(now * 0.05) * (2 + shake * 5) : 0;
  var oy = shake ? Math.cos(now * 0.06) * (1.5 + shake * 4) : 0;
  drawBubble(ctx, {
    x: park.cx + ox,
    y: park.cy + oy,
    r: park.r,
    state: 'floating',
    color: colorOf(colors[park.colorIndex % colors.length])
  }, theme, now, 260, skin);
  if (shake > 0.15) {
    ctx.save();
    ctx.globalAlpha = 0.18 + shake * 0.28;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(park.cx + ox, park.cy + oy, park.r + 6 + shake * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/** 点破飘泡：飘上来的泡泡，点中就破 */
function drawPopPark(ctx, park, theme, now, colorOf, skin) {
  if (!park) return;
  (park.bubbles || []).forEach(function (b) {
    drawBubble(ctx, {
      x: b.x, y: b.y, r: b.r, state: 'floating',
      color: colorOf(b.colorId)
    }, theme, now, 260, skin);
  });
}

/** 拖进光圈：把泡泡拖进发光圆圈 */
function drawDragPark(ctx, park, theme, now, colorOf, skin) {
  if (!park) return;
  ctx.save();
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(park.tx, park.ty, park.tr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = theme.primary;
  ctx.beginPath();
  ctx.arc(park.tx, park.ty, park.tr, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawBubble(ctx, {
    x: park.bx, y: park.by, r: park.br, state: 'floating',
    color: colorOf(park.colorId)
  }, theme, now, 260, skin);
}

function drawWallBoard(ctx, board, theme) {
  var g = ctx.createLinearGradient(board.x, board.y, board.x, board.y + board.h);
  g.addColorStop(0, 'rgba(255,255,255,0.94)');
  g.addColorStop(1, 'rgba(255,255,255,0.72)');
  ctx.fillStyle = g;
  roundRect(ctx, board.x, board.y, board.w, board.h, 18);
  ctx.fill();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 1.5;
  roundRect(ctx, board.x, board.y, board.w, board.h, 18);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/**
 * 形状网格：与墙面 10×12 一一对应。形状外格子用冷色底块形成对比，
 * 形状内 'X' 为彩色泡泡、'o' 为白色点缀；锁住时只画灰色空心雏形。
 * crop=true 时按图案实际占用范围裁切（缩略图用），否则画完整 10×12 网格（大图对照用）。
 */
function drawShapeDots(ctx, shape, box, solid, locked, crop, guide) {
  var allRows = shape.rows || [];
  var totalR = allRows.length;
  var totalC = shape.cols || (allRows[0] ? allRows[0].length : 10);
  var b = crop && shape.bounds ? shape.bounds : { minR: 0, maxR: totalR - 1, minC: 0, maxC: totalC - 1 };
  var rows = b.maxR - b.minR + 1;
  var cols = b.maxC - b.minC + 1;
  var cell = Math.min(box.w / cols, box.h / rows);
  var ox = box.x + (box.w - cell * cols) / 2;
  var oy = box.y + (box.h - cell * rows) / 2;
  var dotR = Math.max(1.0, cell * 0.38);
  var gap = Math.max(0.4, cell * 0.06);
  for (var r = b.minR; r <= b.maxR; r++) {
    for (var c = b.minC; c <= b.maxC; c++) {
      var ch = allRows[r] ? allRows[r].charAt(c) : '.';
      var px = ox + (c - b.minC) * cell + cell / 2;
      var py = oy + (r - b.minR) * cell + cell / 2;
      if (ch !== 'X' && ch !== 'o') {
        // 形状外的对比底色：冷灰蓝小方格，和彩色泡泡形成明显反差，方便逐格对照
        // guide 模式用于铺在画板上的目标提示，底色略深，才看得清轮廓边界
        ctx.fillStyle = locked ? 'rgba(139,154,171,0.10)'
          : (guide ? 'rgba(45,74,110,0.30)' : 'rgba(45,74,110,0.16)');
        roundRect(ctx, px - cell / 2 + gap, py - cell / 2 + gap, cell - gap * 2, cell - gap * 2, Math.max(0.6, cell * 0.18));
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      if (locked) {
        ctx.fillStyle = 'rgba(139,154,171,0.10)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(139,154,171,0.72)';
        ctx.lineWidth = Math.max(0.7, cell * 0.09);
        ctx.stroke();
      } else {
        // 未贴泡泡的占位：暗灰色圆点（形状样例只做轮廓提示，不冒充已贴上的彩色泡泡）
        ctx.fillStyle = ch === 'o'
          ? (solid || 'rgba(158,174,194,0.5)')
          : (solid || 'rgba(112,130,152,0.42)');
        ctx.fill();
        if (cell >= 7) {
          ctx.beginPath();
          ctx.arc(px - dotR * 0.28, py - dotR * 0.3, Math.max(0.8, dotR * 0.22), 0, Math.PI * 2);
          ctx.fillStyle = solid ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.34)';
          ctx.fill();
        }
      }
    }
  }
}

function drawLockIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(x, y - 1.5, size * 0.28, Math.PI, 0);
  ctx.stroke();
  roundRect(ctx, x - size * 0.36, y - 1.5, size * 0.72, size * 0.55, 2);
  ctx.fill();
  ctx.restore();
}

/** 贴纸墙形状图鉴：底部横向条带。左侧当前形状大图，右侧 2×6 卡片可点选 */
function drawShapeGuide(ctx, park, sample, theme, now, colorOf) {
  if (!sample || !sample.w || sample.h < 60) return [];
  var shapes = parkLogic.SHAPES || [];
  // 图鉴缩略图与画板样例统一用暗灰占位泡泡，只有真正贴上去的才显示彩色
  var solid = null;
  var stickers = (park && park.stickers) || 0;
  var cur = parkLogic.currentShape(park);
  var btns = [];
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  roundRect(ctx, sample.x, sample.y, sample.w, sample.h, 16);
  ctx.fill();
  ctx.globalAlpha = 0.3;
  ctx.strokeStyle = theme.primary;
  ctx.lineWidth = 1.4;
  roundRect(ctx, sample.x, sample.y, sample.w, sample.h, 16);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  var pad = 8;
  var infoW = Math.min(100, Math.max(70, sample.w * 0.26));
  var infoX = sample.x + pad;
  ctx.fillStyle = theme.primaryDark;
  ctx.font = '600 11px sans-serif';
  ctx.fillText('形状图鉴', infoX + infoW / 2, sample.y + 14);
  if (cur) {
    var bigBox = { x: infoX + 2, y: sample.y + 24, w: infoW - 4, h: Math.max(30, sample.h - 46) };
    var curLocked = !parkLogic.shapeUnlocked(park, cur);
    drawShapeDots(ctx, cur, bigBox, solid, curLocked, true);
    if (curLocked) drawLockIcon(ctx, bigBox.x + bigBox.w - 8, bigBox.y + 8, 11, theme.textMuted);
    ctx.fillStyle = curLocked ? theme.textMuted : theme.text;
    ctx.font = '600 10px sans-serif';
    ctx.fillText(cur.name + (curLocked ? ' 还差' + (cur.need - stickers) + '张' : ' 需' + cur.need + '张'),
      infoX + infoW / 2, sample.y + sample.h - 11);
  }

  var listX = infoX + infoW + 6;
  var listW = sample.w - pad * 2 - infoW - 6;
  var cardCols = 6;
  var cardGap = 4;
  var cardW = (listW - cardGap * (cardCols - 1)) / cardCols;
  var cardH = (sample.h - pad * 2 - cardGap) / 2;
  if (cardW < 18 || cardH < 26) {
    ctx.restore();
    return btns;
  }
  for (var i = 0; i < shapes.length; i++) {
    var sh = shapes[i];
    var unlocked = parkLogic.shapeUnlocked(park, sh);
    var cx = listX + (i % cardCols) * (cardW + cardGap);
    var cy = sample.y + pad + Math.floor(i / cardCols) * (cardH + cardGap);
    var rect = { x: cx, y: cy, w: cardW, h: cardH };
    var selected = cur && cur.index === i;
    ctx.fillStyle = selected ? 'rgba(255,255,255,0.95)' : (unlocked ? 'rgba(255,255,255,0.72)' : 'rgba(236,241,247,0.65)');
    roundRect(ctx, cx, cy, cardW, cardH, 6);
    ctx.fill();
    ctx.globalAlpha = selected ? 0.85 : 0.3;
    ctx.strokeStyle = selected ? theme.primary : theme.textMuted;
    ctx.lineWidth = selected ? 1.6 : 1;
    roundRect(ctx, cx, cy, cardW, cardH, 6);
    ctx.stroke();
    ctx.globalAlpha = 1;
    var thumb = { x: cx + 3, y: cy + 3, w: cardW - 6, h: Math.max(12, cardH - 17) };
    drawShapeDots(ctx, sh, thumb, solid, !unlocked, true);
    // 所需贴纸数放在缩略图右上角小角标，不挤占名称行
    ctx.fillStyle = unlocked ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.7)';
    roundRect(ctx, thumb.x + thumb.w - 16, thumb.y + 1, 15, 11, 4);
    ctx.fill();
    ctx.fillStyle = unlocked ? theme.primaryDark : theme.textMuted;
    ctx.font = '600 8px sans-serif';
    ctx.fillText(String(sh.need), thumb.x + thumb.w - 8.5, thumb.y + 6.5);
    var lineY = cy + cardH - 8;
    ctx.textAlign = 'left';
    ctx.fillStyle = unlocked ? theme.text : theme.textMuted;
    ctx.font = (cardW < 34 ? '500 8px sans-serif' : '500 9px sans-serif');
    ctx.fillText(sh.name, cx + 4, lineY);
    if (!unlocked) drawLockIcon(ctx, cx + cardW - 8, lineY, 8, theme.textMuted);
    ctx.textAlign = 'center';
    btns.push({ rect: rect, index: i, unlocked: unlocked });
  }
  ctx.restore();
  return btns;
}

/** 贴纸墙：细格子画板 + 旁边形状图鉴（返回可点击的形状卡片） */
function drawWall(ctx, park, theme, now, colorOf) {
  if (!park) return;
  var field = park.field;
  var grid = park.grid;
  var board = park.board || {
    x: field.x + 14,
    y: field.y + 6,
    w: field.w - 28,
    h: Math.max(160, field.h - 12)
  };
  ctx.save();
  drawWallBoard(ctx, board, theme);
  if (grid) {
    var slotR = Math.max(2.2, grid.cell * 0.22);
    ctx.globalAlpha = 0.16;
    ctx.fillStyle = theme.primary;
    for (var r = 0; r < grid.rows; r++) {
      for (var c = 0; c < grid.cols; c++) {
        var cx = grid.x + c * grid.cell + grid.cell / 2;
        var cy = grid.y + r * grid.cell + grid.cell / 2;
        ctx.beginPath();
        ctx.arc(cx, cy, slotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  // 已解锁的当前形状作为浅色目标直接铺在画板网格上，拼的时候逐格对照，不用回头看图鉴
  if (park.viewAlbum === -1 && grid && park.selectedShape !== undefined) {
    var target = parkLogic.currentShape(park);
    if (target && parkLogic.shapeUnlocked(park, target)) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      drawShapeDots(ctx, target, { x: grid.x, y: grid.y, w: grid.w, h: grid.h },
        null, false, false, true);
      ctx.restore();
    }
  }
  ctx.restore();
  (park.placed || []).forEach(function (b) {
    drawBubble(ctx, {
      x: b.x, y: b.y, r: b.r, state: 'floating',
      color: colorOf(b.colorId)
    }, theme, now, 260);
  });
  var shapeBtns = (park.sample && park.sample.w && park.viewAlbum === -1)
    ? drawShapeGuide(ctx, park, park.sample, theme, now, colorOf) : [];
  return { shapes: shapeBtns };
}

function albumPageSize(field) {
  return field && field.w >= 360 ? 9 : 6;
}

function albumThumbRect(field, index, count) {
  var cols = field.w >= 360 ? 3 : 2;
  var gap = 10;
  var pad = 16;
  var areaX = field.x + pad;
  var areaY = field.y + 8;
  var areaW = field.w - pad * 2;
  var rows = Math.ceil(Math.max(1, count) / cols);
  var cellW = (areaW - gap * (cols - 1)) / cols;
  var cellH = Math.max(72, Math.min(cellW + 18, (field.h - 56 - gap * (rows - 1)) / Math.max(1, rows)));
  var col = index % cols;
  var row = Math.floor(index / cols);
  return {
    x: areaX + col * (cellW + gap),
    y: areaY + row * (cellH + gap),
    w: cellW,
    h: cellH
  };
}

function drawMiniShape(ctx, rect, placed, grid, theme, now, colorOf) {
  var cols = (grid && grid.cols) || 10;
  var rows = (grid && grid.rows) || 12;
  var pad = 8;
  var cell = Math.min((rect.w - pad * 2) / cols, (rect.h - pad * 2 - 16) / rows);
  var gridW = cell * cols;
  var gridH = cell * rows;
  var ox = rect.x + (rect.w - gridW) / 2;
  var oy = rect.y + 6;
  (placed || []).forEach(function (b) {
    var col = typeof b.col === 'number' ? b.col : 0;
    var row = typeof b.row === 'number' ? b.row : 0;
    var color = colorOf(b.colorId) || {};
    ctx.beginPath();
    ctx.fillStyle = color.solid || '#57B7F4';
    ctx.arc(ox + col * cell + cell / 2, oy + row * cell + cell / 2, Math.max(2, cell * 0.38), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = theme.textMuted;
  ctx.font = '500 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((placed && placed.length ? placed.length : 0) + ' 格', rect.x + rect.w / 2, rect.y + rect.h - 10);
}

/** 收藏册：缩略图点进去看拼好的形状 */
function drawAlbum(ctx, park, theme, now, colorOf) {
  if (!park) return { thumbs: [] };
  var field = park.field;
  var walls = park.walls || [];
  var thumbs = [];
  ctx.save();
  if (!walls.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    roundRect(ctx, field.x + 16, field.y + 24, field.w - 32, 120, 18);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.text;
    ctx.font = '600 15px sans-serif';
    ctx.fillText('还没有收藏', field.x + field.w / 2, field.y + 68);
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 12px sans-serif';
    ctx.fillText('拼好形状后，点收藏就会出现在这里', field.x + field.w / 2, field.y + 96);
    ctx.restore();
    return { thumbs: thumbs };
  }
  var pageSize = albumPageSize(field);
  var pageCount = Math.max(1, Math.ceil(walls.length / pageSize));
  var page = Math.max(0, Math.min(pageCount - 1, park.albumPage || 0));
  park.albumPage = page;
  var start = page * pageSize;
  var shown = walls.slice(start, start + pageSize);
  shown.forEach(function (item, i) {
    var rect = albumThumbRect(field, i, shown.length);
    thumbs.push({ rect: rect, index: start + i });
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,169,230,0.2)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.stroke();
    drawMiniShape(ctx, rect, item, park.grid, theme, now, colorOf);
  });
  ctx.restore();
  return { thumbs: thumbs, page: page, pageCount: pageCount };
}

/** 新手引导：超过 10 秒还没破第一颗泡泡时，圈住一颗泡泡告诉玩家「点它，同色全爆」 */
function drawGuideOverlay(ctx, width, height, theme, target, now) {
  if (!target) return;
  var pulse = 0.5 + 0.5 * Math.sin(now * 0.005);
  ctx.save();
  ctx.fillStyle = 'rgba(30,40,55,0.30)';
  ctx.fillRect(0, 0, width, height);
  var r = target.r + 14 + pulse * 8;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(target.x, target.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.6 + pulse * 0.4;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(target.x, target.y, r + 12 + pulse * 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  var labelY = Math.min(height - 120, target.y - r - 46);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  roundRect(ctx, width / 2 - 118, labelY - 20, 236, 40, 20);
  ctx.fill();
  ctx.fillStyle = theme.primaryDark;
  ctx.font = '700 15px sans-serif';
  ctx.fillText('点这颗泡泡，同色一起爆！', width / 2, labelY);
  ctx.restore();
}

/**
 * 好友排行榜弹窗。wx 下 rows 由开放数据域的 sharedCanvas 渲染；
 * 预览环境传 sourceCanvas=null，显示自己的积分与说明。
 */
function drawLeaderboard(ctx, width, height, theme, info, safeTop, safeBottom, menuButton) {
  ctx.save();
  ctx.fillStyle = 'rgba(45,58,74,0.5)';
  ctx.fillRect(0, 0, width, height);
  var panelW = width * 0.92;
  var minTop = overlayTop(safeTop, menuButton);
  var panelH = Math.min(560, height - minTop - safeBottom - 20);
  var x = (width - panelW) / 2;
  var y = Math.max(minTop, (height - panelH) / 2 - 4);
  var cx = width / 2;

  ctx.fillStyle = theme.surface;
  roundRect(ctx, x, y, panelW, panelH, 22);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.text;
  ctx.font = '700 21px sans-serif';
  ctx.fillText('好友排行榜', cx, y + 26);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '400 11px sans-serif';
  ctx.fillText('按累计积分排名 · 攒积分就能往上爬', cx, y + 48);

  var listX = x + 16;
  var listW = panelW - 32;
  var listY = y + 66;
  var listH = panelH - 66 - 56;
  var clipTop = listY + 8;
  ctx.save();
  roundRect(ctx, listX, listY, listW, listH, 14);
  ctx.clip();
  if (info.canvas) {
    // 开放数据域把好友名单画在 sharedCanvas 上，这里整块贴进来
    var cw = info.canvas.width, ch = info.canvas.height;
    var scale = Math.min(listW / cw, listH / ch);
    var dw = cw * scale, dh = ch * scale;
    ctx.drawImage(info.canvas, listX + (listW - dw) / 2, listY + (listH - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = 'rgba(245,166,35,0.12)';
    roundRect(ctx, listX + 10, clipTop, listW - 20, 56, 12);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.text;
    ctx.font = '700 14px sans-serif';
    ctx.fillText('我的积分  ' + (info.score || 0), listX + 24, clipTop + 24);
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 11px sans-serif';
    ctx.fillText(info.rankName ? ('当前段位 · ' + info.rankName) : '继续闯关攒积分', listX + 24, clipTop + 42);
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 12px sans-serif';
    ctx.fillText('好友排行需要在小游戏里查看', cx, clipTop + 96);
    ctx.fillText('邀请好友一起来比比谁的积分高', cx, clipTop + 118);
  }
  ctx.restore();
  ctx.restore();

  var backRect = { x: cx - 70, y: y + panelH - 44, w: 140, h: 36 };
  drawButton(ctx, theme, backRect, '知道了', 'primary');
  return { backButton: backRect };
}

/** 通关奖励演出：泡泡散开 + 标题浮出 */
function drawRewardFx(ctx, width, height, theme, fx, now) {
  if (!fx) return null;
  var age = now - fx.born;
  if (age < 0 || age >= fx.duration) return null;
  var t = age / fx.duration;
  ctx.save();
  // 通关一闪而过提示：轻遮罩 + 柔和彩泡 + 磨砂白卡片，标题/副标题留足呼吸
  ctx.fillStyle = 'rgba(45,58,74,' + (0.22 * (1 - t * 0.35)) + ')';
  ctx.fillRect(0, 0, width, height);
  var cx = width / 2;
  var cy = height * 0.40;
  ctx.globalAlpha = 0.55 * (1 - t * 0.3);
  for (var i = 0; i < 8; i++) {
    var ang = (Math.PI * 2 * i) / 8 + t * 0.7;
    var dist = 24 + t * 76;
    drawBubble(ctx, {
      x: cx + Math.cos(ang) * dist,
      y: cy + Math.sin(ang) * dist,
      r: 14 + (i % 3) * 3,
      state: 'floating',
      color: fx.colors[i % fx.colors.length]
    }, theme, now, 260);
  }
  ctx.globalAlpha = Math.min(1, t / 0.22) * Math.min(1, (1 - t) / 0.22);
  var cardW = Math.min(width * 0.76, 280);
  var cardH = fx.sub ? 84 : 66;
  var cardY = cy + 74;
  ctx.shadowColor = 'rgba(45,58,74,0.14)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  roundRect(ctx, cx - cardW / 2, cardY, cardW, cardH, 20);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, cx - cardW / 2 + 0.6, cardY + 0.6, cardW - 1.2, cardH - 1.2, 20);
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = theme.star;
  ctx.arc(cx, cardY + 16, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.text;
  ctx.font = '700 22px sans-serif';
  ctx.fillText(fx.title || '通关！', cx, cardY + 40);
  if (fx.sub) {
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 12px sans-serif';
    ctx.fillText(fx.sub, cx, cardY + 64);
  }
  ctx.restore();
  return true;
}

module.exports = {
  roundRect: roundRect,
  drawBackground: drawBackground,
  drawBubble: drawBubble,
  drawFlashes: drawFlashes,
  drawRipples: drawRipples,
  drawParticles: drawParticles,
  drawCombos: drawCombos,
  hudLayout: hudLayout,
  drawHud: drawHud,
  drawHint: drawHint,
  drawButton: drawButton,
  drawQuote: drawQuote,
  drawModal: drawModal,
  drawHome: drawHome,
  drawStages: drawStages,
  drawGuideOverlay: drawGuideOverlay,
  drawLeaderboard: drawLeaderboard,
  drawSkinTip: drawSkinTip,
  drawSkinBadge: drawSkinBadge,
  drawBlowPark: drawBlowPark,
  drawBurstPark: drawBurstPark,
  drawPopPark: drawPopPark,
  drawDragPark: drawDragPark,
  drawWall: drawWall,
  drawAlbum: drawAlbum,
  albumPageSize: albumPageSize,
  drawRewardFx: drawRewardFx
};
