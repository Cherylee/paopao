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

/** 泡泡质感三版：每局随机其一、整局统一，不混用；外形始终为正圆 */
var BUBBLE_STYLES = {
  classic: { darkA: 0.62, darkTint: 'original', rimA: 0.62, rimW: 0.045, haloR: 1.26, bloom: 0.26, irid: 0, star: 0, outer: 'rim' },
  mist:    { darkA: 0.26, darkTint: 'light',    rimA: 0.38, rimW: 0.032, haloR: 1.45, bloom: 0.30, irid: 0.22, star: 1, outer: 'light' },
  jelly:   { darkA: 0.14, darkTint: 'light',    rimA: 0.42, rimW: 0.028, haloR: 1.55, bloom: 0.34, irid: 0.34, star: 1, outer: 'light' }
};
var BUBBLE_STYLE_KEYS = ['classic', 'mist', 'jelly'];
var bubbleStyle = 'classic';

function setBubbleStyle(style) {
  bubbleStyle = BUBBLE_STYLES[style] ? style : 'classic';
}

/** 随机选下一局质感，避开上一局，保证每局有变化且整局不混用 */
function pickBubbleStyle(prev) {
  var pool = BUBBLE_STYLE_KEYS.filter(function (k) { return k !== prev; });
  return pool[Math.floor(Math.random() * pool.length)] || 'classic';
}

function softDark(color, a) {
  var hex = color && color.solid;
  if (!hex || hex.charAt(0) !== '#') return 'rgba(200,220,240,' + a + ')';
  var n = parseInt(hex.slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

/** 把主题色 hex 转成指定透明度的 rgba，让描边/边框跟随当前主题色 */
function hexAlpha(hex, a) {
  var h = String(hex || '').replace('#', '');
  if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return 'rgba(90,169,230,' + a + ')';
  var n = parseInt(h, 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}

function drawSparkleDot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r);
  ctx.fill();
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
    solid: '#C8DCF0', light: 'rgba(255,255,255,0.62)',
    core: 'rgba(255,255,255,0.14)', soft: 'rgba(200,220,240,0.3)',
    base: 'rgba(200,220,240,0.5)', dark: 'rgba(140,170,200,0.8)',
    rim: 'rgba(255,255,255,0.4)', glow: 'rgba(200,220,240,0.2)'
  };
  var st = BUBBLE_STYLES[bubbleStyle] || BUBBLE_STYLES.classic;
  ctx.save();
  ctx.globalAlpha = alpha;

  // 外圈柔光光晕：半径随本局质感变化
  var halo = ctx.createRadialGradient(cx, cy, r * 0.78, cx, cy, r * st.haloR);
  halo.addColorStop(0, color.glow);
  halo.addColorStop(0.55, color.glow);
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * st.haloR, 0, Math.PI * 2);
  ctx.fill();
  if (st.irid > 0) {
    var irid = ctx.createRadialGradient(cx + r * 0.22, cy + r * 0.22, r * 0.7, cx, cy, r * 1.32);
    irid.addColorStop(0, 'rgba(255,255,255,0)');
    irid.addColorStop(0.7, 'rgba(214,198,255,' + st.irid + ')');
    irid.addColorStop(0.88, 'rgba(190,232,255,' + (st.irid * 0.65) + ')');
    irid.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = irid;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.32, 0, Math.PI * 2);
    ctx.fill();
  }
  var bloom = ctx.createRadialGradient(cx, cy, r * 0.88, cx, cy, r * 1.14);
  bloom.addColorStop(0, 'rgba(255,255,255,' + st.bloom + ')');
  bloom.addColorStop(0.55, 'rgba(255,255,255,' + (st.bloom * 0.3) + ')');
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
  film.addColorStop(0.99, st.darkTint === 'light' ? softDark(color, st.darkA) : color.dark);
  film.addColorStop(1, st.outer === 'light' ? (color.light || color.rim) : color.rim);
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

  // 亮白描边：强度随本局质感变化
  ctx.globalAlpha = alpha * st.rimA;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = Math.max(0.8, r * st.rimW);
  bubbleBodyPath(ctx, skin, cx, cy, r);
  ctx.stroke();

  // 左上小高光点，增强漫画泡泡的亮晶晶感
  ctx.globalAlpha = alpha * 0.85;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(cx - r * 0.38, cy - r * 0.42, Math.max(1.2, r * 0.13), 0, Math.PI * 2);
  ctx.fill();

  if (st.star) {
    ctx.globalAlpha = alpha * 0.9;
    drawSparkleDot(ctx, cx + r * 0.46, cy - r * 0.48, r * 0.11);
    drawSparkleDot(ctx, cx - r * 0.62, cy + r * 0.34, r * 0.07);
  }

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

function drawCombos(ctx, combos, theme, now, opts) {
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
    if (big && !(opts && opts.noScore)) {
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
  // 闯关模式：入口与数据融合成一张卡，贴顶起排以省出游戏区
  var panelY = mode === 'stage' ? safeTop + 8 : btnY + btnH + 10 + (hasSub ? 18 : 0);
  var panelH = mode === 'stage' ? 170 : (mode === 'wall' ? 56 : 68);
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

/** HUD 小按钮：透明底浮雕（半透明白底 + 细白描边 + 顶部内高光），弱化不抢主按钮；clickable 时用奶泡浮雕 + 精致小圆点箭头，明确可点 */
function drawHudChip(ctx, theme, rect, label, opts) {
  var o = opts || {};
  var clickable = !!o.clickable;
  ctx.save();
  var primary = theme.primary || theme.primaryDark || '#5AA9E6';
  if (clickable) {
    // 奶泡浮雕：奶白渐变 + 柔和主题色投影 + 白色反光描边 + 顶部内高光
    var g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
    g.addColorStop(0, 'rgba(255,255,255,0.92)');
    g.addColorStop(1, 'rgba(255,255,255,0.62)');
    ctx.shadowColor = hexAlpha(primary, 0.14);
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = g;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 1;
    roundRect(ctx, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, rect.h / 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(rect.x + rect.h / 2, rect.y + 1.5);
    ctx.lineTo(rect.x + rect.w - rect.h / 2, rect.y + 1.5);
    ctx.stroke();
  } else {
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
  }
  ctx.fillStyle = o.textColor || theme.primaryDark;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  var arrowW = clickable ? 22 : 0;
  var ar = 7;
  var fit = fitText(ctx, label, rect.w - 10 - arrowW, clickable ? 11.5 : 12, 9, '600');
  ctx.font = '600 ' + fit.size + 'px sans-serif';
  var cy = rect.y + rect.h / 2 + 0.5;
  if (o.plainArrow) {
    // 奶泡浮雕胶囊 + 文字小 ›（不画主题色圆徽）
    drawHudTextNav(ctx, theme, rect, label);
    ctx.restore();
    return;
  }
  var ax = rect.x + rect.w - 15, ay = rect.y + rect.h / 2;
  var textX = rect.x + (rect.w - arrowW) / 2;
  if (clickable) {
    // 短文案（如「关卡」）与圆徽成组居中，不再左右分离留大空白
    var tw = ctx.measureText ? ctx.measureText(fit.text).width : fit.text.length * fit.size;
    if (fit.text.length <= 4) {
      var groupW = tw + 5 + ar * 2;
      var groupX = rect.x + (rect.w - groupW) / 2;
      textX = groupX + tw / 2;
      ax = groupX + tw + 5 + ar;
    }
  }
  ctx.fillText(fit.text, textX, cy);
  if (clickable) {
    // 精致小圆点：14px 主题色圆徽 + 内侧柔光弧，去白色硬外描边
    ctx.fillStyle = hexAlpha(primary, 0.88);
    ctx.beginPath();
    ctx.arc(ax, ay, ar, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ax, ay, ar - 0.5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 11px sans-serif';
    ctx.fillText('›', ax, ay + 0.5);
  }
  ctx.restore();
}

/** 无尽顶栏极简文字导航：主题色文字 + 淡箭头，无底无圆点，rect 仍提供可点区域 */
function drawHudTextNav(ctx, theme, rect, label) {
  ctx.save();
  ctx.textBaseline = 'middle';
  var primary = theme.primary || theme.primaryDark || '#5AA9E6';
  var fit = fitText(ctx, label, rect.w - 16, 12, 10, '600');
  ctx.font = '600 ' + fit.size + 'px sans-serif';
  var lw = ctx.measureText ? ctx.measureText(fit.text).width : fit.text.length * fit.size;
  var total = lw + 4 + 6;
  var sx = rect.x + (rect.w - total) / 2;
  var cy = rect.y + rect.h / 2 + 0.5;
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.primaryDark;
  ctx.fillText(fit.text, sx, cy);
  ctx.fillStyle = hexAlpha(primary, 0.65);
  ctx.font = '600 ' + Math.max(10, fit.size - 1) + 'px sans-serif';
  ctx.fillText('›', sx + lw + 4, cy);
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
function drawDailyChip(ctx, theme, rect, label, ready, dot) {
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

  var textW = rect.w - 24;
  var textX = rect.x + 20;
  var fit = fitText(ctx, label, textW, ready ? 12 : 11.5, 9, '700');
  ctx.font = '700 ' + fit.size + 'px sans-serif';
  ctx.fillStyle = ready ? '#AE5D12' : '#A66825';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fit.text, textX + textW / 2, rect.y + rect.h / 2 + 0.5);
  if (dot) {
    // 今日任务未做完时右上角红点，任务全部完成后自动消失
    var dx = rect.x + rect.w - 3;
    var dy = rect.y + 2;
    ctx.fillStyle = '#F2545B';
    ctx.beginPath();
    ctx.arc(dx, dy, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.96)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

/** HUD 面板：透明底浮雕（半透明白底 + 白描边 + 上内高光 + 下内阴影），不再是一块死白 */
function drawEmbossPanel(ctx, x, y, w, h, r, opts) {
  var o = opts || {};
  ctx.save();
  ctx.fillStyle = o.fill || 'rgba(255,255,255,0.46)';
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = o.stroke || 'rgba(255,255,255,0.8)';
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

/** C1 闯关顶栏：等级/任务、关卡按钮与数据区融合成一张白色浮雕卡，贴顶省出游戏区 */
function drawStageHudCard(ctx, width, theme, info, safeTop, menuButton) {
  var layout = hudLayout(width, safeTop, menuButton, 'stage');
  var pad = layout.pad;
  var cardX = pad, cardY = layout.panelY, cardW = width - pad * 2, cardH = layout.panelH;
  var inX = cardX + 10, inW = cardW - 20, inRight = cardX + cardW - 10;
  var dataY = cardY + 101, rowY = cardY + 147;
  ctx.save();
  ctx.textBaseline = 'middle';

  drawEmbossPanel(ctx, cardX, cardY, cardW, cardH, 16);

  // 第 1 行：左等级胶囊，右「泡泡圈&今日任务」，右侧避开系统胶囊
  var goldW = info.dailyLabel ? 120 : 0;
  var goldRight = Math.min(inRight, layout.headRight);
  var goldX = goldRight - goldW;
  if (info.rankLabel) {
    var rankMaxW = Math.max(52, goldX - inX - 8);
    // 等级是信息不是按钮：纯文字＋星光前缀，不加底色与描边
    var rankText = rankMaxW < 90 ? String(info.rankLabel).split(' · ')[0] : info.rankLabel;
    var rFit = fitText(ctx, '✦ ' + rankText, rankMaxW - 6, 12, 9, '700');
    ctx.font = '700 ' + rFit.size + 'px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.primaryDark || theme.primary;
    ctx.fillText(rFit.text, inX, cardY + 23);
  }
  var dailyButton = null;
  if (info.dailyLabel) {
    dailyButton = { x: goldX, y: cardY + 10, w: goldW, h: 26 };
    drawDailyChip(ctx, theme, dailyButton, info.dailyLabel, !!info.dailyReady, !!info.dailyDot);
  }

  // 第 2 行：全宽可点关卡按钮
  var levelButton = { x: inX, y: cardY + 44, w: inW, h: 26 };
  drawHudChip(ctx, theme, levelButton,
    info.level ? ('关卡 · 第' + info.level + '关 · ' + (info.stageName || '')) : '关卡',
    { clickable: true });

  function sep(y) {
    ctx.strokeStyle = 'rgba(150,170,190,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(inX + 6, y);
    ctx.lineTo(inRight - 6, y);
    ctx.stroke();
  }
  sep(cardY + 78);

  // 数据行：倒计时｜进度条｜积分，标签与数字同排省高度
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '400 11px sans-serif';
  ctx.fillText('倒计时', inX, dataY);
  var tl = info.timeLeft || 0;
  ctx.fillStyle = tl <= 10 ? theme.fail : theme.star;
  ctx.font = '700 24px sans-serif';
  var tlX = inX + 38;
  ctx.fillText(String(tl), tlX, dataY);
  var tlW = ctx.measureText ? ctx.measureText(String(tl)).width : String(tl).length * 14;
  ctx.font = '700 14px sans-serif';
  ctx.fillText('s', tlX + tlW + 1, dataY + 2);
  var leftEnd = tlX + tlW + 16;

  var scoreVal = fmtScore(info.score || 0);
  var scoreFit = fitText(ctx, scoreVal, 76, 17, 12, '700');
  ctx.font = '700 ' + scoreFit.size + 'px sans-serif';
  var scoreW = ctx.measureText ? ctx.measureText(scoreFit.text).width : scoreFit.text.length * 10;
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.primaryDark || theme.primary;
  ctx.fillText(scoreFit.text, inRight, dataY);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '400 11px sans-serif';
  ctx.fillText('积分', inRight - scoreW - 6, dataY);
  var rightStart = inRight - scoreW - 6 - 28;

  var barX = Math.max(leftEnd + 10, inX + 78), barW = Math.max(40, rightStart - 10 - barX);
  var barY = dataY - 5, barH = 10;
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, barX, barY, barW, barH, barH / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 1;
  roundRect(ctx, barX + 0.5, barY + 0.5, barW - 1, barH - 1, barH / 2);
  ctx.stroke();
  var pct = Math.max(0, Math.min(1, info.ratio || 0));
  if (pct > 0) {
    var fillW = Math.max(barH, Math.min(barW, barW * pct));
    var barGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
    barGrad.addColorStop(0, theme.primary || '#5AA9E6');
    barGrad.addColorStop(1, mixRankColor(theme.primary || '#5AA9E6', true, 0.32));
    ctx.fillStyle = barGrad;
    roundRect(ctx, barX, barY, fillW, barH, barH / 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    roundRect(ctx, barX + 3, barY + 2, Math.max(2, fillW - 6), 2.5, 1.25);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(barX + fillW - barH / 2, barY + barH / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.primary || '#5AA9E6';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(barX + fillW - barH / 2, barY + barH / 2, 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  sep(cardY + 125);

  // 底行：多色目标胶囊，或「颜色圆点 + 目标文案 + 进度胶囊」
  var goals = info.goals || [];
  if (goals.length) {
    var goalGap = 8;
    var goalW = Math.min(116, (inW - goalGap * (goals.length - 1)) / goals.length);
    var goalY = rowY - 16, goalH = 32;
    goals.forEach(function (g, gi) {
      var gx = inX + gi * (goalW + goalGap);
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      roundRect(ctx, gx, goalY, goalW, goalH, goalH / 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1;
      roundRect(ctx, gx + 0.5, goalY + 0.5, goalW - 1, goalH - 1, goalH / 2);
      ctx.stroke();
      var cd = colorDef2(g.colorId);
      var dx = gx + 15, dy = goalY + goalH / 2;
      ctx.beginPath();
      ctx.fillStyle = cd.solid;
      ctx.arc(dx, dy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
      var gtxt = (g.got || 0) + '/' + g.count;
      var gfit = fitText(ctx, gtxt, goalW - 32, 13, 10, '700');
      ctx.textAlign = 'center';
      ctx.fillStyle = (g.got || 0) >= g.count ? theme.success : theme.primaryDark;
      ctx.font = '700 ' + gfit.size + 'px sans-serif';
      ctx.fillText(gfit.text, dx + 8 + (goalW - 32) / 2, dy + 0.5);
    });
  } else {
    var progressText = info.progress || '';
    var targetText = info.target || '';
    var chips = info.chips || [];
    var chipStep = 18;
    var progressFit = fitText(ctx, progressText, 90, 13, 10, '700');
    ctx.font = '700 ' + progressFit.size + 'px sans-serif';
    var progressW = ctx.measureText ? ctx.measureText(progressFit.text).width : progressFit.text.length * 12;
    var pillW = Math.max(52, Math.ceil(progressW) + 20), pillH = 26;
    var pillX = inRight - pillW, pillY = rowY - pillH / 2;
    var chipReserve = chips.length ? chips.length * chipStep + 4 : 0;
    var targetX = inX + chipReserve;
    var targetFit = fitText(ctx, targetText, Math.max(80, pillX - targetX - 12), 13, 10, '700');
    if (chips.length) {
      var chipX = inX + 7;
      for (var ci = 0; ci < chips.length; ci++) {
        var chip = chips[ci];
        var cd2 = colorDef2(chip.colorId);
        var dotX = chipX + ci * chipStep;
        ctx.beginPath();
        ctx.fillStyle = cd2.solid;
        ctx.arc(dotX, rowY, 6, 0, Math.PI * 2);
        ctx.fill();
        if (chip.bomb) {
          ctx.strokeStyle = theme.fail;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(dotX, rowY, 8.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(dotX - 3.5, rowY - 3.5);
          ctx.lineTo(dotX + 3.5, rowY + 3.5);
          ctx.moveTo(dotX + 3.5, rowY - 3.5);
          ctx.lineTo(dotX - 3.5, rowY + 3.5);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.primaryDark;
    ctx.font = '700 ' + targetFit.size + 'px sans-serif';
    ctx.fillText(targetFit.text, targetX, rowY);
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 1;
    roundRect(ctx, pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1, pillH / 2);
    ctx.stroke();
    ctx.fillStyle = theme.star;
    ctx.font = '700 ' + progressFit.size + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(progressFit.text, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
  }

  ctx.restore();
  return {
    levelButton: levelButton,
    skinButton: null,
    backButton: null,
    playButton: null,
    dailyButton: dailyButton,
    bottom: layout.bottom
  };
}

/**
 * 顶部信息栏：闯关模式显示 关卡·玩法·目标·进度·倒计时；
 * 解压关显示解压倒计时；无尽模式显示连爆分与戳破数。
 * info = { mode, level, stageName, target, progress, ratio, timeLeft, score, popped, maxCombo, skinName }
 */
/** 奶泡浮雕竖排悬浮球：白渐变底＋内高光/内阴影＋主题色描边＋图标＋竖排字（无尽榜 / 图鉴榜共用） */
function drawMilkFab(ctx, theme, rect, topText, bottomText, iconKind) {
  var fx = rect.x, fy = rect.y, fw = rect.w, fh = rect.h;
  var accent = theme.primary || theme.primaryDark || '#5AA9E6';
  var deep = theme.primaryDark || accent;
  ctx.save();
  ctx.shadowColor = 'rgba(90,130,180,0.25)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  var bodyGrad = ctx.createLinearGradient(fx, fy, fx, fy + fh);
  bodyGrad.addColorStop(0, '#FFFFFF');
  bodyGrad.addColorStop(1, '#EFF7FE');
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, fx, fy, fw, fh, fw / 2);
  ctx.fill();
  ctx.restore();
  // 主题色描边
  ctx.strokeStyle = hexAlpha(accent, 0.55);
  ctx.lineWidth = 1.5;
  roundRect(ctx, fx + 0.75, fy + 0.75, fw - 1.5, fh - 1.5, fw / 2 - 0.75);
  ctx.stroke();
  // 内高光：顶部白色细线＋底部淡蓝内阴影，裁剪进胶囊
  ctx.save();
  roundRect(ctx, fx, fy, fw, fh, fw / 2);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  roundRect(ctx, fx + 5, fy + 2, fw - 10, 2.5, 1.25);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,195,230,0.4)';
  roundRect(ctx, fx + 5, fy + fh - 6.5, fw - 10, 3.5, 1.75);
  ctx.fill();
  ctx.restore();
  var icX = fx + fw / 2;
  var px = icX - 11, py = fy + 11, s = 0.92;
  if (iconKind === 'podium') {
    // 领奖台图标：三根渐高的柱子＋三颗金星
    ctx.fillStyle = hexAlpha(accent, 0.5);
    roundRect(ctx, px + 3 * s, py + 13 * s, 5 * s, 7 * s, 1.1 * s);
    ctx.fill();
    ctx.fillStyle = deep;
    roundRect(ctx, px + 9.5 * s, py + 8 * s, 5 * s, 12 * s, 1.1 * s);
    ctx.fill();
    ctx.fillStyle = hexAlpha(accent, 0.5);
    roundRect(ctx, px + 16 * s, py + 11 * s, 5 * s, 9 * s, 1.1 * s);
    ctx.fill();
    ctx.fillStyle = '#FFD86B';
    ctx.beginPath(); ctx.arc(px + 5.5 * s, py + 10.5 * s, 1.6 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 12 * s, py + 5 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 18.5 * s, py + 8.5 * s, 1.5 * s, 0, Math.PI * 2); ctx.fill();
  } else {
    // 图鉴图标：两叠卡片＋小圆点缩略
    ctx.fillStyle = hexAlpha(accent, 0.45);
    roundRect(ctx, px + 4.5 * s, py + 2 * s, 14.5 * s, 17 * s, 2 * s);
    ctx.fill();
    ctx.fillStyle = deep;
    roundRect(ctx, px, py + 5.5 * s, 14.5 * s, 17 * s, 2 * s);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(px + 4.5 * s, py + 11 * s, 2.1 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 10 * s, py + 17.5 * s, 1.6 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 4.8 * s, py + 18 * s, 1.3 * s, 0, Math.PI * 2); ctx.fill();
  }
  // 竖排字
  ctx.textAlign = 'center';
  ctx.fillStyle = deep;
  ctx.font = '700 11.5px sans-serif';
  ctx.fillText(topText, icX, fy + 47);
  ctx.fillText(bottomText, icX, fy + 61);
  ctx.restore();
}

function drawHud(ctx, width, theme, info, safeTop, menuButton) {
  if (info.mode === 'stage') return drawStageHudCard(ctx, width, theme, info, safeTop, menuButton);
  var layout = hudLayout(width, safeTop, menuButton, info.mode);
  var pad = layout.pad;
  ctx.save();
  ctx.textBaseline = 'middle';

  // 游戏界面统一不显示「捏泡泡砰砰」标题（首页保留游戏名），直接排按钮行
  // 按钮行（靠左，避开右上胶囊）：同一基线、同一高度、统一透明底浮雕
  var isEndless = info.mode === 'endless';
  var isWall = info.mode === 'wall';
  var dailyW = info.dailyLabel ? 120 : 0;
  var hasLevel = info.mode === 'stage' && info.level;
  var lbW = hasLevel
    ? Math.min(180, Math.max(110, width - pad * 2 - 8 - dailyW))
    : 62;
  var lbH = layout.btnH, lbX = pad, lbY = layout.btnY;
  // 无尽 / 泡泡墙统一 C 款式：半透明吸顶导航栏（居中标题）＋下方奶泡入口条
  // 无尽吸顶栏左侧带「‹ 返回」；泡泡墙顶部不放返回，沿用底部已有的返回入口
  var homeButton = null;
  var rankButton = null;
  var albumRankButton = null;
  if (isEndless || isWall) {
    var barH = menuButton && menuButton.bottom ? menuButton.bottom + 4 : safeTop + 44;
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.fillRect(0, 0, width, barH);
    ctx.strokeStyle = hexAlpha(theme.primary || theme.primaryDark || '#5AA9E6', 0.18);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, barH - 0.5);
    ctx.lineTo(width, barH - 0.5);
    ctx.stroke();
    ctx.textAlign = 'center';
    if (isEndless) {
      homeButton = { x: pad, y: layout.headerY - 14, w: 52, h: 28 };
      ctx.fillStyle = hexAlpha(theme.primary || theme.primaryDark || '#5AA9E6', 0.88);
      ctx.font = '600 11.5px sans-serif';
      ctx.fillText('‹ 返回', homeButton.x + homeButton.w / 2, layout.headerY + 0.5);
    }
    var headTitle = isEndless ? '无尽模式' : '泡泡图鉴';
    var titleFit = fitText(ctx, headTitle, Math.min(width - pad * 2 - (isEndless ? 120 : 24), 130), 13, 10, '700');
    ctx.fillStyle = theme.primaryDark;
    ctx.font = '700 ' + titleFit.size + 'px sans-serif';
    ctx.fillText(titleFit.text, width / 2, layout.headerY + 0.5);
    if (isEndless) {
      lbW = 0; // 无尽顶栏不放入口胶囊，无尽榜改为屏幕侧边悬浮按钮
    } else {
      lbW = 62;
    }
    lbX = pad;
  }
  // 泡泡墙不显示「关卡」入口，无尽模式入口全部收起；其余模式照常
  var levelButton = null;
  if (!isWall && !isEndless) {
    levelButton = { x: lbX, y: lbY, w: lbW, h: lbH };
    drawHudChip(ctx, theme, levelButton,
      hasLevel ? ('关卡 · 第' + info.level + '关 · ' + (info.stageName || '')) : '关卡',
      { clickable: true });
  }

  var dailyButton = null;
  if (info.dailyLabel) {
    dailyButton = { x: lbX + lbW + 8, y: lbY, w: dailyW, h: lbH };
    drawDailyChip(ctx, theme, dailyButton, info.dailyLabel, !!info.dailyReady, !!info.dailyDot);
  }

  var skinButton = null;
  if (info.skinName && !isEndless && (info.mode === 'relax' || info.mode === 'park' || isWall)) {
    var sbW = isWall ? 66 : 64, sbX = isWall ? pad : lbX + lbW + 8;
    // 泡泡墙已去掉关卡与顶部返回，皮肤入口贴左且不超出右边界
    var wallFits = !isWall || (sbX + sbW <= layout.headRight - 8);
    if (wallFits) {
      skinButton = { x: sbX, y: lbY, w: sbW, h: lbH };
      drawHudChip(ctx, theme, skinButton, '皮肤', isWall ? { clickable: true, plainArrow: true } : null);
    }
  }

  // 无尽模式：关卡/闯关入口收起；「无尽榜」做成客服悬浮球式侧边浮钮（排行榜关闭时自动隐藏）
  var backButton = null;
  var playButton = null;
  if (isEndless && info.endlessRankOn !== false) {
    var fw = 42, fh = 78;
    var fx = width - fw - 8;
    var fy = Math.max((info.screenH || 560) / 2 - fh / 2, layout.panelY + 8);
    rankButton = { x: fx, y: fy, w: fw, h: fh };
    drawMilkFab(ctx, theme, rankButton, '无尽', '榜', 'podium');
  }
  // 泡泡图鉴：图鉴排行榜同款悬浮球，贴右缘、垂直居中在底部图鉴条带内（排行榜关闭或单幅/收藏册视图自动隐藏）
  if (isWall && info.albumRankOn && info.sample && info.sample.h >= 96) {
    var aw = 38, ah = 78;
    var ax = width - aw - 8;
    var ay = info.sample.y + info.sample.h / 2 - ah / 2;
    albumRankButton = { x: ax, y: ay, w: aw, h: ah };
    drawMilkFab(ctx, theme, albumRankButton, '图鉴', '榜', 'album');
  }
  // 标题右对齐时避开右侧固定按钮
  var titleRight = isEndless ? layout.headRight
    : ((backButton || playButton) ? (backButton || playButton).x - 8 : layout.headRight);

  // 标题行右侧显示当前等级与段位（纯文字信息，不做成标签按钮）
  if (info.rankLabel) {
    var rMaxW = Math.max(60, titleRight - (pad + 98));
    var rFit = fitText(ctx, '✦ ' + info.rankLabel, rMaxW, 12, 9, '700');
    ctx.font = '700 ' + rFit.size + 'px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.primaryDark || theme.primary;
    ctx.fillText(rFit.text, titleRight, layout.headerY + 0.5);
  }

  // 其他模式的标题在按钮行右侧；闯关模式的「第 N 关 · 关卡名」已整段收进关卡按钮，不再重复
  var headLeft = lbX + lbW + 10;
  if (dailyButton) headLeft = dailyButton.x + dailyButton.w + 10;
  if (skinButton) headLeft = skinButton.x + skinButton.w + 10;
  ctx.fillStyle = theme.primaryDark;
  if (info.mode !== 'wall' && titleRight - headLeft >= 40) {
    ctx.textAlign = 'right';
    var headW = titleRight - headLeft;
    var head = info.mode === 'relax' ? '解压时间'
      : (info.mode === 'park' ? (info.parkName || '泡泡乐园') : '');
    if (head) {
      var headFit = fitText(ctx, head, headW, 13, 10, '600');
      ctx.font = '600 ' + headFit.size + 'px sans-serif';
      ctx.fillText(headFit.text, titleRight, layout.rowY);
    }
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
    // 闯关：顶行三栏（倒计时｜进度条｜累计积分），底行目标与进度
    var innerX = pad + 16, innerW = panelW - 32, innerRight = pad + panelW - 16;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '400 11px sans-serif';
    ctx.fillText('倒计时', innerX, panelY + 17);
    var tl = info.timeLeft || 0;
    ctx.fillStyle = tl <= 10 ? theme.fail : theme.star;
    ctx.font = '700 28px sans-serif';
    ctx.fillText(String(tl), innerX, panelY + 44);
    var tlW = ctx.measureText ? ctx.measureText(String(tl)).width : String(tl).length * 16;
    ctx.font = '700 16px sans-serif';
    ctx.fillText('s', innerX + tlW + 2, panelY + 44);
    // 右侧累计积分
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '400 11px sans-serif';
    ctx.fillText('积分', innerRight, panelY + 17);
    var scoreVal = fmtScore(info.score || 0);
    var scoreFit = fitText(ctx, scoreVal, 84, 18, 13, '700');
    ctx.fillStyle = theme.primaryDark || theme.primary;
    ctx.font = '700 ' + scoreFit.size + 'px sans-serif';
    ctx.fillText(scoreFit.text, innerRight, panelY + 44);
    // 中间进度条：纯白底槽 + 主题渐变 + 高光 + 末端圆点
    var barX = innerX + 74, barW = Math.max(60, innerRight - 84 - 12 - (innerX + 74));
    var barY = panelY + 30, barH = 10;
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 1;
    roundRect(ctx, barX + 0.5, barY + 0.5, barW - 1, barH - 1, barH / 2);
    ctx.stroke();
    var pct = Math.max(0, Math.min(1, info.ratio || 0));
    if (pct > 0) {
      var fillW = Math.max(barH, Math.min(barW, barW * pct));
      var barGrad = ctx.createLinearGradient(barX, barY, barX + fillW, barY);
      barGrad.addColorStop(0, theme.primary || '#5AA9E6');
      barGrad.addColorStop(1, mixRankColor(theme.primary || '#5AA9E6', true, 0.32));
      ctx.fillStyle = barGrad;
      roundRect(ctx, barX, barY, fillW, barH, barH / 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      roundRect(ctx, barX + 3, barY + 2, Math.max(2, fillW - 6), 2.5, 1.25);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(barX + fillW - barH / 2, barY + barH / 2, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = theme.primary || '#5AA9E6';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(barX + fillW - barH / 2, barY + barH / 2, 4.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 分隔线
    ctx.strokeStyle = 'rgba(150,170,190,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(innerX, panelY + 62);
    ctx.lineTo(innerRight, panelY + 62);
    ctx.stroke();
    // 多色目标：一行色点胶囊「● 18/18」，不再重复目标文案 + 进度文案 + 说明文案
    var goals = info.goals || [];
    if (goals.length) {
      var goalGap = 8;
      var goalW = Math.min(116, (panelW - 32 - goalGap * (goals.length - 1)) / goals.length);
      var goalY = panelY + 74, goalH = 34;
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
        homeButton: homeButton,
        rankButton: rankButton,
        albumRankButton: albumRankButton,
        dailyButton: dailyButton,
        bottom: layout.bottom
      };
    }
    // 底行同一水平：左侧颜色提示圆点 + 目标文案，右侧白色进度胶囊
    var progressText = info.progress || '';
    var targetText = info.target || '';
    var chips = info.chips || [];
    var chipStep = 18;
    var rowY = panelY + 92;
    var progressFit = fitText(ctx, progressText, 90, 13, 10, '700');
    ctx.font = '700 ' + progressFit.size + 'px sans-serif';
    var progressW = ctx.measureText ? ctx.measureText(progressFit.text).width : progressFit.text.length * 12;
    var pillW = Math.max(52, Math.ceil(progressW) + 20), pillH = 26;
    var pillX = innerRight - pillW, pillY = rowY - pillH / 2;
    // 颜色圆点与目标文案同一行，避免单独掉到面板底部造成错位感
    var chipReserve = chips.length ? chips.length * chipStep + 4 : 0;
    var targetX = innerX + chipReserve;
    var targetFit = fitText(ctx, targetText, Math.max(80, pillX - targetX - 12), 14, 11, '700');
    if (chips.length) {
      var chipX = innerX + 7;
      for (var ci = 0; ci < chips.length; ci++) {
        var chip = chips[ci];
        var cd = colorDef2(chip.colorId);
        var dotX = chipX + ci * chipStep;
        ctx.beginPath();
        ctx.fillStyle = cd.solid;
        ctx.arc(dotX, rowY, 6, 0, Math.PI * 2);
        ctx.fill();
        if (chip.bomb) {
          // 炸弹色：红圈 + 白叉，一眼看出「不能碰」
          ctx.strokeStyle = theme.fail;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(dotX, rowY, 8.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(dotX - 3.5, rowY - 3.5);
          ctx.lineTo(dotX + 3.5, rowY + 3.5);
          ctx.moveTo(dotX + 3.5, rowY - 3.5);
          ctx.lineTo(dotX - 3.5, rowY + 3.5);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.primaryDark;
    ctx.font = '700 ' + targetFit.size + 'px sans-serif';
    ctx.fillText(targetFit.text, targetX, rowY);
    // 白色进度胶囊
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 1;
    roundRect(ctx, pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1, pillH / 2);
    ctx.stroke();
    ctx.fillStyle = theme.star;
    ctx.font = '700 ' + progressFit.size + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(progressFit.text, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
  }

  ctx.restore();
  return {
    levelButton: levelButton,
    skinButton: skinButton,
    backButton: backButton,
    playButton: playButton,
    homeButton: homeButton,
    rankButton: rankButton,
    albumRankButton: albumRankButton,
    dailyButton: dailyButton,
    bottom: layout.bottom
  };
}

/** 底部提示；stuck 时为卡关锦囊，显著强化但仍复用这一条、不弹窗 */
function drawHint(ctx, width, height, theme, safeBottom, text, stuck, now, stuckCount) {
  if (!text) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (stuck) {
    var primary = theme.primary || theme.primaryDark || '#5AA9E6';
    var pulse = 0.5 + 0.5 * Math.sin((now || 0) / 340);
    var badge = stuckCount ? ('锦囊 ×' + stuckCount) : '卡关锦囊';
    var badgeW = Math.max(60, badge.length * 10 + 16);
    var bodyFit = fitText(ctx, text, width - 24 - badgeW - 28, 12.5, 10, '600');
    ctx.font = '600 ' + bodyFit.size + 'px sans-serif';
    var bodyW = ctx.measureText ? ctx.measureText(bodyFit.text).width : bodyFit.text.length * 12;
    var pillW = Math.min(width - 16, badgeW + bodyW + 28);
    var pillH = 38;
    var px = (width - pillW) / 2;
    var py = height - safeBottom - 46;
    // 柔和主题色投影 + 呼吸描边，和普通提示拉开层次但不刺眼
    ctx.shadowColor = hexAlpha(primary, 0.24 + 0.14 * pulse);
    ctx.shadowBlur = 12 + 4 * pulse;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(255,255,255,0.97)';
    roundRect(ctx, px, py, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = hexAlpha(primary, 0.64 + 0.28 * pulse);
    ctx.lineWidth = 1.5;
    roundRect(ctx, px + 0.75, py + 0.75, pillW - 1.5, pillH - 1.5, (pillH - 1.5) / 2);
    ctx.stroke();
    // 左侧主题色实心徽章：明确这是「卡关锦囊」而不是普通说明
    var bx = px + 6, by = py + 5, bw = badgeW, bh = pillH - 10;
    var grad = ctx.createLinearGradient ? ctx.createLinearGradient(bx, by, bx + bw, by + bh) : null;
    if (grad) {
      grad.addColorStop(0, hexAlpha(primary, 0.98));
      grad.addColorStop(1, hexAlpha(theme.primaryDark || primary, 0.98));
    }
    ctx.fillStyle = grad || hexAlpha(primary, 0.98);
    roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10.5px sans-serif';
    ctx.fillText(badge, bx + bw / 2, by + bh / 2 + 0.5);
    // 右侧打法正文
    ctx.textAlign = 'left';
    ctx.font = '600 ' + bodyFit.size + 'px sans-serif';
    ctx.fillStyle = theme.primaryDark || theme.text;
    ctx.fillText(bodyFit.text, bx + bw + 10, py + pillH / 2 + 0.5);
    ctx.restore();
    return;
  }
  var hintFit = fitText(ctx, text, width - 36, 12, 10, '400');
  ctx.font = '400 ' + hintFit.size + 'px sans-serif';
  var tw = ctx.measureText ? ctx.measureText(hintFit.text).width : 210;
  var normalW = Math.min(width - 16, tw + 30);
  var normalH = 26;
  var normalX = width / 2 - normalW / 2;
  var normalY = height - safeBottom - 34;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  roundRect(ctx, normalX, normalY, normalW, normalH, normalH / 2);
  ctx.fill();
  ctx.fillStyle = theme.textMuted;
  ctx.fillText(hintFit.text, width / 2, normalY + normalH / 2);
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

/** 泡泡图鉴底部「收藏册」页面入口：线性描边＋数量角标＋›，区别于清空/收藏/返回等功能按钮 */
function drawWallAlbumNav(ctx, theme, rect, label, count) {
  var accent = theme.primaryDark || theme.primary || '#5AA9E6';
  var r = Math.min(14, rect.h * 0.36);
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, r);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(accent, 0.72);
  ctx.lineWidth = 1;
  roundRect(ctx, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, r);
  ctx.stroke();

  var num = Math.max(0, count || 0);
  var badgeW = num > 0 ? (num >= 10 ? 22 : 17) : 0;
  var gap = 4;
  var arrowW = 9;
  var fit = fitText(ctx, label, rect.w - badgeW - arrowW - gap * 2 - 16, 12, 9, '600');
  ctx.font = '600 ' + fit.size + 'px sans-serif';
  var labelW = ctx.measureText ? ctx.measureText(fit.text).width : fit.text.length * fit.size;
  var totalW = labelW + (badgeW ? gap + badgeW : 0) + gap + arrowW;
  var x = rect.x + (rect.w - totalW) / 2;
  var cy = rect.y + rect.h / 2 + 0.5;
  ctx.fillStyle = accent;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(fit.text, x, cy);

  if (badgeW) {
    var bx = x + labelW + gap;
    ctx.fillStyle = theme.primary || accent;
    roundRect(ctx, bx, cy - 8, badgeW, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(num), bx + badgeW / 2, cy + 0.5);
  }
  ctx.fillStyle = accent;
  ctx.font = '600 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('›', x + labelW + (badgeW ? gap + badgeW : 0) + gap, cy - 0.5);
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
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(theme.primary || theme.primaryDark, 0.72);
  ctx.lineWidth = 1;
  roundRect(ctx, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, rect.h / 2);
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
var RANK_WOBBLE_MS = 2400; // 每次形象摇摆时长（入场/点击/闲置触发），播完静止不循环

function drawRankMascot(ctx, cx, cy, r, rank, img, enterAt, now) {
  // 入场一次性左右摇摆：以底部为轴衰减摆动，约 3 个来回后归位静止
  var wob = 0;
  if (typeof enterAt === 'number' && typeof now === 'number') {
    var wt = now - enterAt;
    if (wt >= 0 && wt < RANK_WOBBLE_MS) {
      var wp = wt / RANK_WOBBLE_MS;
      wob = (8 * Math.PI / 180) * Math.sin(2 * Math.PI * wt / 850) * Math.pow(1 - wp, 1.25);
    }
  }
  if (wob) {
    ctx.save();
    ctx.translate(cx, cy + r * 1.05);
    ctx.rotate(wob);
    ctx.translate(-cx, -(cy + r * 1.05));
  }
  // 优先使用 PNG 形象素材：12 大档生灵泡各有专属形象，按 rank.tier 直接取用
  var chosen = img;
  if (Array.isArray(img)) {
    var tier = rank && typeof rank.tier === 'number' ? rank.tier : (rank && typeof rank.index === 'number' ? rank.index : 0);
    var pick = Math.max(0, Math.min((img.length || 1) - 1, tier));
    chosen = img[pick] || img[0];
  }
  if (chosen) {
    var size = r * 2.5;
    ctx.save();
    ctx.drawImage(chosen, cx - size / 2, cy - r * 1.42, size, size);
    ctx.restore();
    if (wob) ctx.restore();
    return;
  }
  var idx = rank && typeof rank.tier === 'number' ? rank.tier : (rank && typeof rank.index === 'number' ? rank.index : 0);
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
  if (wob) ctx.restore();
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
  var tagline = data.tagline || '今天先领泡泡贴纸，再接着拼、接着闯';
  var tagFit = fitText(ctx, tagline, width - 40, 12, 10, '500');
  ctx.font = '500 ' + tagFit.size + 'px sans-serif';
  ctx.fillText(tagFit.text, width / 2, top + 52);

  // 段位区：泡泡形象移到白色浮雕块上方的居中单独一行，块内只放段位名/积分/进度条/升级文案
  var rankBottom = top;
  if (data.rank) {
    var availH = bottom - top;
    var compact = Math.max(0.72, Math.min(1, (availH - 400) / 140));
    var rp = 14;
    var mascotR = 30 * compact;
    var mascotCy = top + 62 + 10 + 1.42 * mascotR;
    drawRankMascot(ctx, width / 2, mascotCy, mascotR, data.rank, data.mascotImgs || data.mascotImg, data.homeEnterAt, t);
    // 形象本身可点：点击触发一次左右晃动（与闲置自动晃动共用 homeEnterAt）
    var mascotW = mascotR * 2.5;
    buttons.push({
      rect: { x: width / 2 - mascotW / 2 - 8, y: mascotCy - mascotR * 1.42, w: mascotW + 16, h: mascotW },
      action: 'mascot-wiggle'
    });

    var rankCardY = Math.round(mascotCy + 1.08 * mascotR + 6);
    var rankCardH = Math.round(118 * compact);
    // 首页等级卡与底部贴纸面板同款：透明浮雕底 + 白色反光描边与内高光
    drawEmbossPanel(ctx, pad, rankCardY, cardW, rankCardH, 18);
    var nameX = pad + rp;
    var textW = cardW - rp * 2;
    var row1Y = rankCardY + Math.round(26 * compact);
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.text;
    ctx.font = '700 18px sans-serif';
    ctx.fillText(data.rank.name, nameX, row1Y);
    // 等级说明入口：段位名右侧的小问号，点开等级说明弹窗
    var qNameW = ctx.measureText(data.rank.name).width;
    var qD = 18;
    var qRect = { x: nameX + qNameW + 7, y: row1Y - qD / 2, w: qD, h: qD };
    var qAccent = theme.primary || '#5AA9E6';
    ctx.fillStyle = hexAlpha(qAccent, 0.13);
    ctx.beginPath(); ctx.arc(qRect.x + qD / 2, qRect.y + qD / 2, qD / 2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = hexAlpha(qAccent, 0.45);
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(qRect.x + qD / 2, qRect.y + qD / 2, qD / 2 - 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = theme.primaryDark || qAccent;
    ctx.font = '700 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('?', qRect.x + qD / 2, qRect.y + qD / 2 + 0.5);
    ctx.textAlign = 'right';
    buttons.push({ rect: qRect, action: 'rank-help' });
    ctx.fillStyle = theme.textMuted;
    ctx.font = '600 11px sans-serif';
    ctx.fillText('积分 ' + data.rank.score, pad + cardW - rp, row1Y);
    var lvLine = (data.rank.infinite ? ('无限 · ' + data.rank.stepLabel) : ('第 ' + ((data.rank.tier || 0) + 1) + ' 档 · ' + data.rank.stepLabel)) + (data.rank.line ? ' · ' + data.rank.line : '');
    var lvFit = fitText(ctx, lvLine, textW, 11, 8, '500');
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 ' + lvFit.size + 'px sans-serif';
    ctx.fillText(lvFit.text, nameX, rankCardY + Math.round(50 * compact));
    var barX = nameX, barW = textW, barY = rankCardY + Math.round(67 * compact), barH = 10;
    var accent = theme.primary || '#5AA9E6';
    // 内嵌凹槽：淡主题色槽 + 顶部内阴影 + 底部外高光，不做滑块手柄
    ctx.fillStyle = hexAlpha(accent, 0.12);
    roundRect(ctx, barX, barY, barW, barH, barH / 2);
    ctx.fill();
    ctx.strokeStyle = hexAlpha(accent, 0.14);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(barX + barH / 2, barY + 0.5);
    ctx.lineTo(barX + barW - barH / 2, barY + 0.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(barX + barH / 2, barY + barH + 0.5);
    ctx.lineTo(barX + barW - barH / 2, barY + barH + 0.5);
    ctx.stroke();
    var prog = data.rank.progress || 0;
    if (prog > 0) {
      var innerW = Math.max(0, barW - 2), innerH = barH - 2;
      var fillW = Math.max(innerH, Math.min(innerW, innerW * prog));
      var barGrad = ctx.createLinearGradient(barX, barY + 1, barX, barY + barH - 1);
      barGrad.addColorStop(0, mixRankColor(accent, true, 0.14));
      barGrad.addColorStop(1, mixRankColor(accent, false, 0.08));
      ctx.fillStyle = barGrad;
      roundRect(ctx, barX + 1, barY + 1, fillW, innerH, innerH / 2);
      ctx.fill();
      if (fillW > innerH + 2) {
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(barX + 1 + innerH / 2, barY + 1.5);
        ctx.lineTo(barX + 1 + fillW - innerH / 2, barY + 1.5);
        ctx.stroke();
      }
    }
    var subY = rankCardY + Math.round(99 * compact);
    var rankOn = data.leaderboardOn !== false;
    var subText = data.rank.next
      ? ('再赢 ' + data.rank.toNext + ' 分升级 ' + data.rank.next)
      : (data.rank.infinite ? '已入无限，永远向上爬' : '已是最高段位，泡泡之巅等你登顶');
    if (rankOn) {
      var rankBtnW = 96, rankBtnH = 24;
      var rankRect = { x: pad + cardW - rp - rankBtnW, y: subY - rankBtnH / 2, w: rankBtnW, h: rankBtnH };
      var subFit = fitText(ctx, subText, Math.max(60, rankRect.x - barX - 8), 11, 9, '600');
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.textMuted;
      ctx.font = '600 ' + subFit.size + 'px sans-serif';
      ctx.fillText(subFit.text, barX, subY);
      drawHomeGhostButton(ctx, theme, rankRect, '泡泡排行榜');
      buttons.push({ rect: rankRect, action: 'home-rank' });
    } else {
      // 排行榜暂不上线：升级文案居中
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textMuted;
      ctx.font = '600 11px sans-serif';
      ctx.fillText(subText, width / 2, subY);
    }
    rankBottom = rankCardY + rankCardH;
  }

  var mini = height < 620;
  var endlessOn = !!data.endlessOn;
  var row1H = data.canClaim ? (mini ? 52 : 60) : (mini ? 44 : 48);
  var row2H = mini ? 60 : 70;
  var row3H = endlessOn ? (mini ? 42 : 46) : 0;
  var rowsSum = row1H + row2H + row3H;

  var playH = Math.max(56, Math.min(68, Math.round(height * 0.082)));
  var playW = Math.min(cardW, 340);
  var playY;
  if (data.rank) {
    var maxPlayY = bottom - rowsSum - (endlessOn ? 32 : 44) - playH;
    var minPlayY = rankBottom + (endlessOn ? 46 : 62);
    playY = Math.round(Math.min(maxPlayY, Math.max(minPlayY, (rankBottom + maxPlayY) / 2)));
  } else {
    playY = Math.round((top + bottom) / 2 - playH / 2);
  }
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
  var panelY = Math.max(bottom - rowsSum, playY + playH + (endlessOn ? 32 : 44));
  var panelH = Math.max(84, bottom - panelY);
  if (panelH < rowsSum) {
    var k = panelH / rowsSum;
    row1H = Math.floor(row1H * k);
    row2H = Math.floor(row2H * k);
    row3H = Math.floor(row3H * k);
  }
  var panelBottom = panelY + row1H + row2H + row3H;

  drawEmbossPanel(ctx, pad, panelY, cardW, panelBottom - panelY, 16);

  var ry = panelY;
  buttons.push({ rect: { x: pad, y: ry, w: cardW, h: row1H }, action: 'home-supply' });
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '600 11px sans-serif';
  ctx.fillText(data.dailyTag || '今日补给', pad + 14, ry + 16);
  var dailyFit = fitText(ctx, data.dailyLine || '', cardW - 66, 14, 11, '700');
  ctx.fillStyle = theme.text;
  ctx.font = '700 ' + dailyFit.size + 'px sans-serif';
  ctx.fillText(dailyFit.text, pad + 14, ry + Math.min(36, row1H - 12));
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '600 15px sans-serif';
  ctx.fillText('›', pad + cardW - 14, ry + row1H / 2);
  if (data.supplyDot) {
    var dotX = pad + cardW - 28, dotY = ry + row1H / 2;
    ctx.fillStyle = theme.fail || '#F26B6B';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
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
  ctx.fillText('泡泡图鉴', pad + 14, ry + 15);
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
  drawHomeMiniButton(ctx, theme, wallRect, '去拼泡泡 ›');
  buttons.push({ rect: wallRect, action: 'home-wall' });

  // 解锁无尽后：同一张卡内新增一行无尽入口，其他地方不再重复放无尽按钮
  if (endlessOn && row3H >= 26) {
    ctx.strokeStyle = 'rgba(150,160,180,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad + 14, ry + row2H);
    ctx.lineTo(pad + cardW - 14, ry + row2H);
    ctx.stroke();

    ry = panelY + row1H + row2H;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '600 11px sans-serif';
    ctx.fillText('无尽模式', pad + 14, ry + 14);
    var endFit = fitText(ctx, data.endlessLine || '连爆分 ' + (data.endlessBest || 0) + ' · 无限戳不限时', cardW - 120, 12, 10, '600');
    ctx.fillStyle = theme.text;
    ctx.font = '600 ' + endFit.size + 'px sans-serif';
    ctx.fillText(endFit.text, pad + 14, ry + Math.min(31, row3H - 10));
    var endRect = { x: pad + cardW - 92, y: ry + Math.max(4, (row3H - miniH) / 2), w: 78, h: miniH };
    drawHomeMiniButton(ctx, theme, endRect, '解压连爆 ›');
    buttons.push({ rect: endRect, action: 'home-endless' });
  }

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
  var listBottom = y + panelH - 54;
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
  var backRect = { x: cx - 56, y: btnY, w: 112, h: 36 };
  drawButton(ctx, theme, backRect, '知道了', 'primary');
  return { backButton: backRect, wallButton: null };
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
function drawSkinTip(ctx, width, height, theme, tip, now, anchorY) {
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
  // anchorY>0 时按调用方指定位置（如泡泡墙拼图板中央），否则默认 72% 高度
  var y = (anchorY > 0 ? anchorY : height * 0.72) - h / 2 + (1 - t) * 6;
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
function shapeGridMetrics(shape, box, crop) {
  var allRows = shape.rows || [];
  var totalR = allRows.length;
  var totalC = shape.cols || (allRows[0] ? allRows[0].length : 10);
  var b = crop && shape.bounds ? shape.bounds : { minR: 0, maxR: totalR - 1, minC: 0, maxC: totalC - 1 };
  var rows = b.maxR - b.minR + 1;
  var cols = b.maxC - b.minC + 1;
  var cell = Math.min(box.w / cols, box.h / rows);
  return {
    box: box, b: b, rows: rows, cols: cols, cell: cell,
    ox: box.x + (box.w - cell * cols) / 2,
    oy: box.y + (box.h - cell * rows) / 2,
    dotR: Math.max(1.0, cell * 0.38),
    gap: Math.max(0.4, cell * 0.06)
  };
}

function drawShapeDots(ctx, shape, box, solid, locked, crop, guide) {
  var m = shapeGridMetrics(shape, box, crop);
  var allRows = shape.rows || [];
  var b = m.b, cell = m.cell, ox = m.ox, oy = m.oy, dotR = m.dotR, gap = m.gap;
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

/** 把画板上已贴的泡泡按格坐标同步画到图鉴缩略预览里 */
function drawPlacedDots(ctx, m, park, colorOf) {
  var placed = (park && park.placed) || [];
  var cell = m.cell, ox = m.ox, oy = m.oy, dotR = m.dotR;
  placed.forEach(function (b) {
    if (typeof b.col !== 'number' || typeof b.row !== 'number') return;
    var px = ox + (b.col - m.b.minC) * cell + cell / 2;
    var py = oy + (b.row - m.b.minR) * cell + cell / 2;
    if (px < m.box.x - cell || px > m.box.x + m.box.w + cell
      || py < m.box.y - cell || py > m.box.y + m.box.h + cell) return;
    var color = (colorOf && colorOf(b.colorId)) || {};
    ctx.beginPath();
    ctx.fillStyle = color.solid || '#57B7F4';
    ctx.arc(px, py, dotR, 0, Math.PI * 2);
    ctx.fill();
    if (cell >= 7) {
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.arc(px - dotR * 0.28, py - dotR * 0.3, Math.max(0.7, dotR * 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** 自由拼图鉴：无固定轮廓，展示 10×12 空心圈圈阵列，已贴的格子同步点亮 */
function drawFreeDots(ctx, box, theme, selected, park, colorOf) {
  var shape = parkLogic.SHAPES[parkLogic.SHAPES.length - 1];
  var m = shapeGridMetrics(shape, box, false);
  var cell = m.cell, ox = m.ox, oy = m.oy, dotR = m.dotR;
  ctx.save();
  ctx.strokeStyle = hexAlpha(theme.primary || theme.primaryDark || '#5AA9E6', selected ? 0.55 : 0.36);
  ctx.lineWidth = Math.max(0.6, cell * 0.09);
  for (var r = m.b.minR; r <= m.b.maxR; r++) {
    for (var c = m.b.minC; c <= m.b.maxC; c++) {
      var px = ox + c * cell + cell / 2;
      var py = oy + r * cell + cell / 2;
      ctx.beginPath();
      ctx.arc(px, py, dotR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  drawPlacedDots(ctx, m, park, colorOf);
  ctx.restore();
}

/** 图鉴实时预览：目标轮廓/自由圈圈 + 当前画板已贴的彩色泡泡 */
function drawLivePreview(ctx, park, shape, box, theme, selected, locked, colorOf) {
  if (shape.free) {
    drawFreeDots(ctx, box, theme, selected, park, colorOf);
    return;
  }
  drawShapeDots(ctx, shape, box, null, locked, true);
  drawPlacedDots(ctx, shapeGridMetrics(shape, box, true), park, colorOf);
}

/** 贴纸墙形状图鉴：底部横向条带。左侧当前形状实时预览，右侧 2×6 卡片可点选 */
function drawShapeGuide(ctx, park, sample, theme, now, colorOf) {
  var result = { cards: [], nameButton: null };
  if (!sample || !sample.w || sample.h < 60) return result;
  var shapes = parkLogic.SHAPES || [];
  var solid = null;
  var stickers = (park && park.stickers) || 0;
  var cur = parkLogic.currentShape(park);
  var btns = result.cards;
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
  // 悬浮球占右缘轨道时，左侧预览卡同步收窄，把宽度还给形状卡片
  var infoW = (park && park.showAlbumFab)
    ? Math.min(86, Math.max(64, sample.w * 0.22))
    : Math.min(100, Math.max(70, sample.w * 0.26));
  var infoX = sample.x + pad;
  ctx.fillStyle = theme.primaryDark;
  ctx.font = '600 11px sans-serif';
  ctx.fillText('泡泡图鉴', infoX + infoW / 2, sample.y + 14);
  if (cur) {
    var bigBox = { x: infoX + 2, y: sample.y + 24, w: infoW - 4, h: Math.max(30, sample.h - 46) };
    var curLocked = !parkLogic.shapeUnlocked(park, cur);
    drawLivePreview(ctx, park, cur, bigBox, theme, true, curLocked, colorOf);
    if (curLocked) drawLockIcon(ctx, bigBox.x + bigBox.w - 8, bigBox.y + 8, 11, theme.textMuted);
    var label = cur.free
      ? ('✎ ' + (park.freeName || '自由拼'))
      : (cur.name + (curLocked ? ' 还差' + (cur.need - stickers) + '张' : ' 需' + cur.need + '张'));
    var labelFit = fitText(ctx, label, infoW - 2, 10, 8, '600');
    ctx.fillStyle = cur.free ? (theme.primaryDark || theme.text) : (curLocked ? theme.textMuted : theme.text);
    ctx.font = '600 ' + labelFit.size + 'px sans-serif';
    ctx.fillText(labelFit.text, infoX + infoW / 2, sample.y + sample.h - 11);
    if (cur.free) {
      result.nameButton = { x: infoX - 2, y: sample.y + sample.h - 26, w: infoW + 4, h: 26 };
    }
  }

  var listX = infoX + infoW + 6;
  var listW = sample.w - pad * 2 - infoW - 6;
  // 图鉴榜悬浮球开启时右缘留出竖排轨道（悬浮球 38 宽 + 间距），卡片不压在悬浮球下面
  if (park && park.showAlbumFab) listW -= 40;
  var cardCols = 6;
  var cardGap = 4;
  var cardW = (listW - cardGap * (cardCols - 1)) / cardCols;
  var cardH = (sample.h - pad * 2 - cardGap) / 2;
  if (cardW < 16 || cardH < 20) {
    ctx.restore();
    return result;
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
    if (selected) drawLivePreview(ctx, park, sh, thumb, theme, true, !unlocked, colorOf);
    else if (sh.free) drawFreeDots(ctx, thumb, theme, false, { placed: [] }, colorOf);
    else drawShapeDots(ctx, sh, thumb, solid, !unlocked, true);
    // 所需贴纸数放在缩略图右上角小角标，自由拼显示 ✦，不挤占名称行
    ctx.fillStyle = unlocked ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.7)';
    roundRect(ctx, thumb.x + thumb.w - 16, thumb.y + 1, 15, 11, 4);
    ctx.fill();
    ctx.fillStyle = unlocked ? theme.primaryDark : theme.textMuted;
    ctx.font = sh.free ? '700 9px sans-serif' : '600 8px sans-serif';
    ctx.fillText(sh.free ? '✦' : String(sh.need), thumb.x + thumb.w - 8.5, thumb.y + 6.5);
    var lineY = cy + cardH - 8;
    ctx.textAlign = 'left';
    ctx.fillStyle = unlocked ? theme.text : theme.textMuted;
    ctx.font = (cardW < 34 ? '500 8px sans-serif' : '500 9px sans-serif');
    ctx.fillText(sh.free ? (park.freeName || sh.name) : sh.name, cx + 4, lineY);
    if (!unlocked) drawLockIcon(ctx, cx + cardW - 8, lineY, 8, theme.textMuted);
    ctx.textAlign = 'center';
    btns.push({ rect: rect, index: i, unlocked: unlocked });
  }
  ctx.restore();
  return result;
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
    if (target && !target.free && parkLogic.shapeUnlocked(park, target)) {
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
  var guide = (park.sample && park.sample.w && park.viewAlbum === -1)
    ? drawShapeGuide(ctx, park, park.sample, theme, now, colorOf)
    : { cards: [], nameButton: null };
  return { shapes: guide.cards, nameButton: guide.nameButton };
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

function drawMiniShape(ctx, rect, placed, grid, theme, now, colorOf, name) {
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
  var caption = (name ? (name + ' · ') : '') + (placed && placed.length ? placed.length : 0) + ' 格';
  var capFit = fitText(ctx, caption, rect.w - 12, 10, 8, '500');
  ctx.fillStyle = theme.textMuted;
  ctx.font = '500 ' + capFit.size + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(capFit.text, rect.x + rect.w / 2, rect.y + rect.h - 10);
}

/** 收藏册缩略图上的小操作胶囊：隐藏 / 恢复 / 删除 */
function drawAlbumTag(ctx, rect, label, theme, danger) {
  var color = danger ? '#D8767A' : (theme.primaryDark || theme.primary);
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  ctx.strokeStyle = hexAlpha(color, 0.65);
  ctx.lineWidth = 1;
  roundRect(ctx, rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, rect.h / 2);
  ctx.stroke();
  var fit = fitText(ctx, label, rect.w - 8, 9, 8, '600');
  ctx.fillStyle = color;
  ctx.font = '600 ' + fit.size + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fit.text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
  ctx.restore();
}

/** 收藏册：缩略图点进去看拼好的形状；opts={manage,hidden} 时提供隐藏/恢复/删除操作 */
function drawAlbum(ctx, park, theme, now, colorOf, opts) {
  if (!park) return { thumbs: [] };
  var field = park.field;
  var showHidden = !!(opts && opts.hidden);
  var manage = !!(opts && opts.manage);
  var entries = (park.walls || []).map(function (entry, index) {
    return { entry: entry, index: index };
  }).filter(function (row) {
    return parkLogic.wallEntryHidden(row.entry) === showHidden;
  });
  var thumbs = [];
  ctx.save();
  if (!entries.length) {
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    roundRect(ctx, field.x + 16, field.y + 24, field.w - 32, 120, 18);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.text;
    ctx.font = '600 15px sans-serif';
    ctx.fillText(showHidden ? '隐藏列表是空的' : '还没有收藏', field.x + field.w / 2, field.y + 68);
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 12px sans-serif';
    ctx.fillText(showHidden ? '管理里可以把不好看的图鉴藏起来' : '拼好形状后，点收藏就会出现在这里',
      field.x + field.w / 2, field.y + 96);
    ctx.restore();
    return { thumbs: thumbs, count: 0, page: 0, pageCount: 1 };
  }
  var pageSize = albumPageSize(field);
  var pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
  var page = Math.max(0, Math.min(pageCount - 1, park.albumPage || 0));
  park.albumPage = page;
  var start = page * pageSize;
  var shown = entries.slice(start, start + pageSize);
  shown.forEach(function (row, i) {
    var rect = albumThumbRect(field, i, shown.length);
    var thumb = { rect: rect, index: row.index };
    if (manage) {
      var hideRect = { x: rect.x + rect.w - 40, y: rect.y + 5, w: 34, h: 18 };
      drawAlbumTag(ctx, hideRect, '隐藏', theme, false);
      thumb.hideRect = hideRect;
    } else if (showHidden) {
      var delRect = { x: rect.x + rect.w - 40, y: rect.y + 5, w: 34, h: 18 };
      var restoreRect = { x: delRect.x - 38, y: delRect.y, w: 34, h: 18 };
      drawAlbumTag(ctx, restoreRect, '恢复', theme, false);
      drawAlbumTag(ctx, delRect, '删除', theme, true);
      thumb.restoreRect = restoreRect;
      thumb.deleteRect = delRect;
    }
    thumbs.push(thumb);
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,169,230,0.2)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
    ctx.stroke();
    drawMiniShape(ctx, rect, parkLogic.wallEntryPlaced(row.entry), park.grid, theme, now, colorOf,
      parkLogic.wallEntryName(row.entry));
  });
  ctx.restore();
  return { thumbs: thumbs, count: entries.length, page: page, pageCount: pageCount };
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
 * 泡泡排行榜弹窗：好友榜由开放数据域 sharedCanvas 渲染，全国榜由主域绘制云数据库 rows。
 * 点右上 ×、底部「关闭」或面板外遮罩均可关闭。
 */
function drawLeaderboard(ctx, width, height, theme, info, safeTop, safeBottom, menuButton) {
  var d = info || {};
  var onlyEndless = !!d.onlyEndless;
  var onlyAlbum = !!d.onlyAlbum;
  var tab = onlyEndless ? 'endless' : (onlyAlbum ? 'album' : (d.tab === 'national' ? 'national' : 'friend'));
  ctx.save();
  ctx.fillStyle = 'rgba(45,58,74,0.5)';
  ctx.fillRect(0, 0, width, height);
  var panelW = width * 0.92;
  var minTop = overlayTop(safeTop, menuButton);
  var panelH = Math.min(560, height - minTop - safeBottom - 20);
  var x = (width - panelW) / 2;
  var y = Math.max(minTop, (height - panelH) / 2 - 4);
  var cx = width / 2;
  var rankColor = theme.primary || theme.primaryDark || '#5AA9E6';

  ctx.fillStyle = theme.surface;
  roundRect(ctx, x, y, panelW, panelH, 22);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.text;
  ctx.font = '700 21px sans-serif';
  ctx.fillText(onlyEndless ? '无尽排行榜' : (onlyAlbum ? '图鉴排行榜' : '泡泡排行榜'), cx, y + 26);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '400 11px sans-serif';
  ctx.fillText(
    onlyEndless ? '按最高连爆分排名 · 无限戳、比谁爆得爽'
      : (onlyAlbum ? '按收藏图鉴数量排名 · 拼好收藏就能上榜'
        : (tab === 'national' ? '全国玩家按累计积分排名 · 一起冲榜' : '好友按累计积分排名 · 攒积分就能往上爬')),
    cx, y + 48
  );

  // 右上关闭 ×
  var closeRect = { x: x + panelW - 40, y: y + 10, w: 30, h: 30 };
  ctx.strokeStyle = 'rgba(120,140,160,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(closeRect.x + 10, closeRect.y + 10);
  ctx.lineTo(closeRect.x + 20, closeRect.y + 20);
  ctx.moveTo(closeRect.x + 20, closeRect.y + 10);
  ctx.lineTo(closeRect.x + 10, closeRect.y + 20);
  ctx.stroke();

  // 首页排行榜仅「好友榜 / 全国榜」双页签；无尽排行榜是无尽界面专属单榜，不显示页签
  var tabY = y + 66, tabH = 30, tabGap = 6, tabW = (panelW - 32 - tabGap) / 2;
  var friendRect = { x: x + 16, y: tabY, w: tabW, h: tabH };
  var nationalRect = { x: x + 16 + tabW + tabGap, y: tabY, w: tabW, h: tabH };
  if (!onlyEndless && !onlyAlbum) {
    [{ rect: friendRect, label: '好友榜', active: tab === 'friend' },
     { rect: nationalRect, label: '全国榜', active: tab === 'national' }].forEach(function (t) {
      ctx.fillStyle = t.active ? hexAlpha(rankColor, 0.13) : 'rgba(255,255,255,0.60)';
      roundRect(ctx, t.rect.x, t.rect.y, t.rect.w, t.rect.h, t.rect.h / 2);
      ctx.fill();
      ctx.strokeStyle = t.active ? hexAlpha(rankColor, 0.55) : 'rgba(255,255,255,0.90)';
      ctx.lineWidth = 1;
      roundRect(ctx, t.rect.x + 0.5, t.rect.y + 0.5, t.rect.w - 1, t.rect.h - 1, t.rect.h / 2);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = t.active ? theme.primaryDark : theme.textMuted;
      ctx.font = (t.active ? '700 ' : '600 ') + '11.5px sans-serif';
      ctx.fillText(t.label, t.rect.x + t.rect.w / 2, t.rect.y + t.rect.h / 2 + 0.5);
    });
  }

  var listX = x + 16;
  var listW = panelW - 32;
  var listTop = (onlyEndless || onlyAlbum) ? 66 : 106;
  var listY = y + listTop;
  var listH = panelH - listTop - 56;
  var clipTop = listY + 8;
  ctx.save();
  roundRect(ctx, listX, listY, listW, listH, 14);
  ctx.clip();
  if (tab === 'friend') {
    if (d.canvas) {
      // 开放数据域把好友名单画在 sharedCanvas 上，这里整块贴进来
      var cw = d.canvas.width, ch = d.canvas.height;
      var scale = Math.min(listW / cw, listH / ch);
      var dw = cw * scale, dh = ch * scale;
      ctx.drawImage(d.canvas, listX + (listW - dw) / 2, listY + (listH - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = 'rgba(245,166,35,0.12)';
      roundRect(ctx, listX + 10, clipTop, listW - 20, 56, 12);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.text;
      ctx.font = '700 14px sans-serif';
      ctx.fillText('我的积分  ' + (d.score || 0), listX + 24, clipTop + 24);
      ctx.fillStyle = theme.textMuted;
      ctx.font = '500 11px sans-serif';
      ctx.fillText(d.rankName ? ('当前段位 · ' + d.rankName) : '继续闯关攒积分', listX + 24, clipTop + 42);
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textMuted;
      ctx.font = '500 12px sans-serif';
      ctx.fillText('好友排行需要在小游戏里查看', cx, clipTop + 96);
      ctx.fillText('邀请好友一起来比比谁的积分高', cx, clipTop + 118);
    }
  } else if (tab === 'album') {
    // 图鉴排行榜：一行 = 谁谁谁 · 收藏了 N 张图鉴
    var arows = d.albumRows || [];
    if (arows.length) {
      var arowH = 44, amaxRows = Math.floor((listH - 8) / arowH);
      for (var ai = 0; ai < arows.length && ai < amaxRows; ai++) {
        var ar = arows[ai], ary = listY + 4 + ai * arowH, arh = arowH - 4;
        if (ar.isSelf) {
          ctx.fillStyle = 'rgba(245,166,35,0.14)';
          roundRect(ctx, listX + 8, ary, listW - 16, arh, 10);
          ctx.fill();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = ai < 3 ? '#F0B13C' : theme.textMuted;
        ctx.font = '700 ' + (ai < 3 ? 16 : 14) + 'px sans-serif';
        ctx.fillText(String(ai + 1), listX + 30, ary + arh / 2);
        ctx.textAlign = 'left';
        var anm = String(ar.nickname || '泡泡玩家') + (ar.isSelf ? '（我）' : '');
        var anameFit = fitText(ctx, anm, listW - 180, 13, 10, '600');
        ctx.fillStyle = ar.isSelf ? theme.primaryDark : theme.text;
        ctx.font = '600 ' + anameFit.size + 'px sans-serif';
        ctx.fillText(anameFit.text, listX + 58, ary + arh / 2);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#E69A28';
        ctx.font = '700 12px sans-serif';
        ctx.fillText('收藏 ' + (ar.score || 0) + ' 张图鉴', listX + listW - 18, ary + arh / 2);
      }
    } else {
      ctx.fillStyle = 'rgba(245,166,35,0.12)';
      roundRect(ctx, listX + 10, clipTop, listW - 20, 56, 12);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.text;
      ctx.font = '700 14px sans-serif';
      ctx.fillText('我的收藏  ' + (d.albumCount || 0) + ' 张', listX + 24, clipTop + 24);
      ctx.fillStyle = theme.textMuted;
      ctx.font = '500 11px sans-serif';
      ctx.fillText('拼好图鉴点「收藏」，收藏越多排名越高', listX + 24, clipTop + 42);
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textMuted;
      ctx.font = '500 12px sans-serif';
      ctx.fillText(d.albumStatus === 'loading' ? '正在拉取图鉴排行…' : '图鉴排行同步中，先去拼一幅吧', cx, clipTop + 96);
      ctx.fillText('收藏册里的每一幅都算，快去拼满你的图鉴吧', cx, clipTop + 118);
    }
  } else {
    var isEndlessTab = tab === 'endless';
    var rows = isEndlessTab ? (d.endlessRows || []) : (d.nationalRows || []);
    var unit = isEndlessTab ? '连爆分' : '积分';
    var myVal = isEndlessTab ? (d.endlessBest || 0) : (d.score || 0);
    var status = isEndlessTab ? d.endlessStatus : d.nationalStatus;
    if (rows.length) {
      var rowH = 44, maxRows = Math.floor((listH - 8) / rowH);
      for (var i = 0; i < rows.length && i < maxRows; i++) {
        var r = rows[i], ry = listY + 4 + i * rowH, rh = rowH - 4;
        if (r.isSelf) {
          ctx.fillStyle = 'rgba(245,166,35,0.14)';
          roundRect(ctx, listX + 8, ry, listW - 16, rh, 10);
          ctx.fill();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = i < 3 ? '#F0B13C' : theme.textMuted;
        ctx.font = '700 ' + (i < 3 ? 16 : 14) + 'px sans-serif';
        ctx.fillText(String(i + 1), listX + 30, ry + rh / 2);
        ctx.textAlign = 'left';
        var nm = String(r.nickname || '泡泡玩家') + (r.isSelf ? '（我）' : '');
        var nameFit = fitText(ctx, nm, listW - 150, 13, 10, '600');
        ctx.fillStyle = r.isSelf ? theme.primaryDark : theme.text;
        ctx.font = '600 ' + nameFit.size + 'px sans-serif';
        ctx.fillText(nameFit.text, listX + 58, ry + rh / 2);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#E69A28';
        ctx.font = '700 13px sans-serif';
        ctx.fillText(fmtScore(r.score) + ' ' + unit, listX + listW - 18, ry + rh / 2);
      }
    } else {
      ctx.fillStyle = 'rgba(245,166,35,0.12)';
      roundRect(ctx, listX + 10, clipTop, listW - 20, 56, 12);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.text;
      ctx.font = '700 14px sans-serif';
      ctx.fillText('我的' + unit + '  ' + fmtScore(myVal), listX + 24, clipTop + 24);
      ctx.fillStyle = theme.textMuted;
      ctx.font = '500 11px sans-serif';
      ctx.fillText(isEndlessTab ? '无尽模式最高连爆分' : (d.rankName ? ('当前段位 · ' + d.rankName) : '继续闯关攒积分'), listX + 24, clipTop + 42);
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.textMuted;
      ctx.font = '500 12px sans-serif';
      ctx.fillText(status === 'loading' ? (isEndlessTab ? '正在拉取无尽排行…' : '正在拉取全国排行…')
        : (isEndlessTab ? '无尽排行同步中，先去刷连爆分吧' : '全国排行同步中，先去攒积分吧'), cx, clipTop + 96);
      ctx.fillText(isEndlessTab ? '解锁无尽后无限戳，连爆越高分越高' : '攒够积分就能上榜，和所有玩家一起比', cx, clipTop + 118);
    }
  }
  ctx.restore();

  var backRect = { x: cx - 70, y: y + panelH - 44, w: 140, h: 36 };
  drawButton(ctx, theme, backRect, '关闭', 'primary');
  ctx.restore();
  return {
    backButton: backRect,
    closeButton: closeRect,
    panelRect: { x: x, y: y, w: panelW, h: panelH },
    tabs: (onlyEndless || onlyAlbum) ? { friend: null, national: null, endless: null }
      : { friend: friendRect, national: nationalRect, endless: null }
  };
}

/**
 * 等级说明弹窗（首页等级卡「?」进入）：
 * 12 大档卡片（形象 + 档名 + Ⅰ/Ⅱ/Ⅲ 门槛），当前档主题色高亮，已达成的小阶加粗。
 * 不放解释性长句：头部只留「当前档位 · 积分」，底部只留一行永恒泡规则。
 */
function drawRankHelp(ctx, width, height, theme, info, safeTop, safeBottom, menuButton) {
  var d = info || {};
  var tiers = d.tiers || [];
  ctx.save();
  ctx.fillStyle = 'rgba(45,58,74,0.5)';
  ctx.fillRect(0, 0, width, height);

  var panelW = Math.min(width * 0.92, 420);
  var minTop = overlayTop(safeTop, menuButton);
  var panelH = Math.min(580, height - minTop - (safeBottom || 0) - 20);
  var x = (width - panelW) / 2;
  var y = Math.max(minTop, (height - panelH) / 2 - 4);
  var cx = x + panelW / 2;
  var accent = theme.primary || theme.primaryDark || '#5AA9E6';
  var deep = theme.primaryDark || accent;
  var muted = theme.textMuted || 'rgba(110,130,150,0.9)';
  var rank = d.rank || null;
  var score = typeof d.score === 'number' ? d.score : ((rank && rank.score) || 0);
  var compact = panelH < 500;

  ctx.fillStyle = theme.surface;
  roundRect(ctx, x, y, panelW, panelH, 22);
  ctx.fill();

  // 头部：左对齐标题 + 一行「当前档位 · 积分」
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text;
  ctx.font = '700 20px sans-serif';
  ctx.fillText('等级说明', x + 20, y + 27);
  if (!compact) {
    ctx.fillStyle = muted;
    ctx.font = '500 11px sans-serif';
    var head = (rank && rank.name ? rank.name + ' · ' : '') + '积分 ' + fmtScore(score);
    ctx.fillText(head, x + 20, y + 47);
  }

  var closeRect = { x: x + panelW - 40, y: y + 10, w: 30, h: 30 };
  ctx.strokeStyle = 'rgba(120,140,160,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(closeRect.x + 10, closeRect.y + 10);
  ctx.lineTo(closeRect.x + 20, closeRect.y + 20);
  ctx.moveTo(closeRect.x + 20, closeRect.y + 10);
  ctx.lineTo(closeRect.x + 10, closeRect.y + 20);
  ctx.stroke();

  // 12 大档卡片：2 列 × 6 行，形象在左，档名与 Ⅰ/Ⅱ/Ⅲ 门槛在右
  var cols = 2, gapX = 8, gapY = 6, padX = 14;
  var headerH = compact ? 42 : 62;
  var footH = compact ? 0 : 26;
  var btnArea = 50;
  var gridTop = y + headerH;
  var gridSpace = panelH - headerH - footH - btnArea;
  var cellH = Math.max(42, Math.floor((gridSpace - gapY * 5) / 6));
  var cellW = (panelW - padX * 2 - gapX) / cols;
  var curTier = rank && !rank.infinite ? rank.tier : -1;
  var curStep = rank && !rank.infinite ? rank.step : -1;
  var numerals = ['Ⅰ', 'Ⅱ', 'Ⅲ'];
  var roomy = cellH >= 58;
  var numSize = cellW < 150 ? 9.5 : 11.5;
  var cards = [];

  for (var i = 0; i < tiers.length && i < 12; i++) {
    var col = i % cols, row = Math.floor(i / cols);
    var cell = { x: x + padX + col * (cellW + gapX), y: gridTop + row * (cellH + gapY), w: cellW, h: cellH };
    var tierMins = tiers[i].mins || [];
    var isCur = i === curTier;
    var isDone = !isCur && tierMins.length >= 3 && score >= tierMins[2];
    var isTip = i === d.tipCard;
    cards.push({ x: cell.x, y: cell.y, w: cell.w, h: cell.h, index: i });

    // 三层视觉梯度：当前档主题色高亮 / 已达成柔光完成感 / 未达成浅灰
    ctx.fillStyle = isCur ? hexAlpha(accent, 0.12)
      : (isDone ? hexAlpha(accent, 0.055) : 'rgba(120,150,180,0.07)');
    roundRect(ctx, cell.x, cell.y, cell.w, cell.h, 14);
    ctx.fill();
    if (isDone) {
      ctx.strokeStyle = hexAlpha(accent, 0.16);
      ctx.lineWidth = 0.8;
      roundRect(ctx, cell.x + 0.4, cell.y + 0.4, cell.w - 0.8, cell.h - 0.8, 14);
      ctx.stroke();
    }
    if (isCur) {
      ctx.strokeStyle = hexAlpha(accent, 0.55);
      ctx.lineWidth = 1.2;
      roundRect(ctx, cell.x + 0.6, cell.y + 0.6, cell.w - 1.2, cell.h - 1.2, 14);
      ctx.stroke();
    } else if (isTip) {
      // 被点中的非当前档卡片：灰蓝细描边做点击反馈
      ctx.strokeStyle = 'rgba(110,140,170,0.6)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, cell.x + 0.6, cell.y + 0.6, cell.w - 1.2, cell.h - 1.2, 14);
      ctx.stroke();
    }

    var imgS = Math.max(24, Math.min(42, cellH - 20, cellW * 0.26));
    var imgX = cell.x + 10;
    var imgY = cell.y + (cellH - imgS) / 2;
    var img = (d.mascotImgs && d.mascotImgs[i]) || d.mascotImg || null;
    if (img) {
      ctx.drawImage(img, imgX, imgY, imgS, imgS);
    } else {
      ctx.fillStyle = hexAlpha(accent, 0.16);
      ctx.beginPath();
      ctx.arc(imgX + imgS / 2, imgY + imgS / 2, imgS / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = deep;
      ctx.textAlign = 'center';
      ctx.font = '700 ' + Math.max(10, Math.round(imgS * 0.45)) + 'px sans-serif';
      ctx.fillText('泡', imgX + imgS / 2, imgY + imgS / 2 + 0.5);
    }

    var tx = imgX + imgS + 9;
    var tw = cell.x + cell.w - 8 - tx;
    var nameY = cell.y + (roomy ? 18 : 13);
    var tName = String(tiers[i].name || '');
    ctx.textAlign = 'left';
    ctx.fillStyle = isCur ? deep : theme.text;
    ctx.font = '700 13px sans-serif';
    ctx.fillText(tName, tx, nameY);
    if (isCur) {
      // 「当前」小胶囊放在档名右侧
      var nw = ctx.measureText(tName).width;
      var tagW = 30, tagH = 15;
      var tagX = Math.min(tx + nw + 6, cell.x + cell.w - 8 - tagW);
      ctx.fillStyle = hexAlpha(accent, 0.2);
      roundRect(ctx, tagX, nameY - tagH / 2, tagW, tagH, tagH / 2);
      ctx.fill();
      ctx.fillStyle = deep;
      ctx.textAlign = 'center';
      ctx.font = '700 9px sans-serif';
      ctx.fillText('当前', tagX + tagW / 2, nameY + 0.5);
    } else if (isDone) {
      // 已达成档：低调的完成徽章，形象保持原色（不置灰，不像是禁用）
      var doneFull = tw > 100;
      var doneW = doneFull ? 46 : 14;
      var doneX = Math.min(tx + ctx.measureText(tName).width + 6, cell.x + cell.w - 8 - doneW);
      ctx.fillStyle = hexAlpha(accent, 0.12);
      roundRect(ctx, doneX, nameY - 7.5, doneW, 15, 7.5);
      ctx.fill();
      ctx.fillStyle = hexAlpha(deep, 0.72);
      ctx.textAlign = 'center';
      ctx.font = '700 9px sans-serif';
      ctx.fillText(doneFull ? '✓ 已达成' : '✓', doneX + doneW / 2, nameY + 0.5);
    }

    // 三个小阶门槛：罗马数字一行 + 数字一行，已达成的加粗
    var mins = tiers[i].mins || [];
    var colW = tw / 3;
    var romY = nameY + (roomy ? 17 : 13);
    var valY = romY + 15;
    for (var j = 0; j < 3; j++) {
      var ccx = tx + colW * j + colW / 2;
      var reached = score >= (mins[j] || 0);
      ctx.textAlign = 'center';
      ctx.fillStyle = reached ? hexAlpha(deep, 0.78) : 'rgba(150,168,186,0.8)';
      ctx.font = '500 10px sans-serif';
      ctx.fillText(numerals[j], ccx, romY);
      ctx.fillStyle = reached ? theme.text : 'rgba(150,168,186,0.92)';
      var valText = fmtScore(mins[j] || 0);
      var valSize = numSize;
      ctx.font = (reached ? '700 ' : '500 ') + valSize + 'px sans-serif';
      var valW = ctx.measureText(valText).width;
      if (valW > colW - 4) {
        // 窄屏保护：门槛数字不超出所在列，列间至少留 4px
        valSize = Math.max(8, valSize * (colW - 4) / valW);
        ctx.font = (reached ? '700 ' : '500 ') + valSize + 'px sans-serif';
      }
      ctx.fillText(valText, ccx, valY);
      if (isCur && j === curStep && valY + 12 <= cell.y + cell.h) {
        // 当前所在小阶：数字下方一颗主题色小圆点
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(ccx, valY + 9, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  if (!compact) {
    var noteY = gridTop + cellH * 6 + gapY * 5 + 14;
    ctx.textAlign = 'center';
    ctx.fillStyle = muted;
    ctx.font = '500 10px sans-serif';
    ctx.fillText('满 36 阶进入永恒泡 · 每 ' + fmtScore(d.infStep || 39000) + ' 分再升一阶', cx, noteY);
  }

  var backRect = { x: cx - 70, y: y + panelH - 46, w: 140, h: 36 };
  drawButton(ctx, theme, backRect, '关闭', 'primary');

  // 屏幕正中 tips 浮层：档位形象 + 专属升级语 + 进度胶囊与迷你进度条
  var tipRect = null;
  if (d.tip) {
    var tipW = Math.min(panelW - 28, 340);
    var tipH = 108;
    var tipX = (width - tipW) / 2;
    var tipY = (height - tipH) / 2;
    var tipCx = width / 2, tipCy = height / 2;
    var tipScale = 1, tipAlpha = 1;
    if (typeof d.tipAge === 'number') {
      tipAlpha = Math.max(0, Math.min(1, d.tipAge / 160, ((d.tipDuration || 2600) - d.tipAge) / 320));
      var popT = Math.max(0, Math.min(1, d.tipAge / 220));
      tipScale = 0.9 + 0.1 * (1 - Math.pow(1 - popT, 3));
    }
    if (tipAlpha > 0) {
      ctx.save();
      ctx.globalAlpha = tipAlpha;
      ctx.translate(tipCx, tipCy);
      ctx.scale(tipScale, tipScale);
      ctx.translate(-tipCx, -tipCy);

      ctx.shadowColor = 'rgba(28,42,64,0.3)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 10;
      var tipGrad = ctx.createLinearGradient
        ? ctx.createLinearGradient(tipX, tipY, tipX, tipY + tipH) : null;
      if (tipGrad) {
        tipGrad.addColorStop(0, 'rgba(62,80,108,0.97)');
        tipGrad.addColorStop(1, 'rgba(42,56,80,0.97)');
        ctx.fillStyle = tipGrad;
      } else {
        ctx.fillStyle = 'rgba(52,68,92,0.97)';
      }
      roundRect(ctx, tipX, tipY, tipW, tipH, 20);
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1;
      roundRect(ctx, tipX + 0.5, tipY + 0.5, tipW - 1, tipH - 1, 20);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundRect(ctx, tipX + 20, tipY + 1, tipW - 40, 2, 1);
      ctx.fill();

      var avS = 56;
      var avX = tipX + 14;
      var avY = tipY + (tipH - avS) / 2 - 4;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(avX + avS / 2, avY + avS / 2, avS / 2, 0, Math.PI * 2);
      ctx.fill();
      var tipImg = (typeof d.tipCard === 'number' && d.mascotImgs && d.mascotImgs[d.tipCard])
        || d.mascotImg || null;
      if (tipImg) {
        ctx.drawImage(tipImg, avX + 5, avY + 5, avS - 10, avS - 10);
      } else {
        ctx.fillStyle = hexAlpha(accent, 0.55);
        ctx.beginPath();
        ctx.arc(avX + avS / 2, avY + avS / 2, (avS - 12) / 2, 0, Math.PI * 2);
        ctx.fill();
      }

      var rx = avX + avS + 12;
      var rw = tipX + tipW - 14 - rx;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      var tierName = (d.tiers && typeof d.tipCard === 'number' && d.tiers[d.tipCard])
        ? String(d.tiers[d.tipCard].name || '') : '';
      var nameW = tierName ? ctx.measureText(tierName).width : 0;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 13px sans-serif';
      if (tierName) ctx.fillText(tierName, rx, tipY + 26);
      if (d.tipTag && rw > 60) {
        var tagFit = fitText(ctx, d.tipTag, Math.max(30, rw - nameW - 12), 9.5, 8, '600');
        ctx.font = '600 ' + tagFit.size + 'px sans-serif';
        var tagW = ctx.measureText(tagFit.text).width + 14;
        var tagX = Math.min(tipX + tipW - 14 - tagW, rx + nameW + 8);
        ctx.fillStyle = hexAlpha(accent, 0.34);
        roundRect(ctx, tagX, tipY + 17, tagW, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.fillText(tagFit.text, tagX + tagW / 2, tipY + 26.5);
        ctx.textAlign = 'left';
      }

      var mainFit = fitText(ctx, d.tip, rw, 12, 9, '600');
      ctx.font = '600 ' + mainFit.size + 'px sans-serif';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(mainFit.text, rx, tipY + 50);
      if (d.tipSub) {
        var subFit = fitText(ctx, d.tipSub, rw, 9.5, 8, '400');
        ctx.font = '400 ' + subFit.size + 'px sans-serif';
        ctx.fillStyle = 'rgba(222,234,248,0.78)';
        ctx.fillText(subFit.text, rx, tipY + 68);
      }

      var barY = tipY + tipH - 16;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      roundRect(ctx, rx, barY, rw, 4, 2);
      ctx.fill();
      var prog = Math.max(0, Math.min(1, typeof d.tipProgress === 'number' ? d.tipProgress : 0));
      if (prog > 0) {
        ctx.fillStyle = accent;
        roundRect(ctx, rx, barY, Math.max(4, rw * prog), 4, 2);
        ctx.fill();
      }
      ctx.restore();
      tipRect = { x: tipX, y: tipY, w: tipW, h: tipH };
    }
  }
  ctx.restore();
  return {
    backButton: backRect,
    closeButton: closeRect,
    panelRect: { x: x, y: y, w: panelW, h: panelH },
    cards: cards,
    tipRect: tipRect
  };
}

/** 今日补给弹窗：领今日贴纸 / 每日三选一道具 / 看广告解锁道具 */
function drawSupply(ctx, width, height, theme, info, safeTop, safeBottom, menuButton) {
  var d = info || {};
  var ic = d.items || {};
  var metas = ic.meta || {};
  var ids = ic.ids || ['time', 'ease', 'hint'];
  var bag = d.bag || {};
  var pick = d.pick || null;
  var buttons = [];
  ctx.save();
  ctx.fillStyle = 'rgba(45,58,74,0.5)';
  ctx.fillRect(0, 0, width, height);

  var panelW = Math.min(width * 0.92, 400);
  var minTop = overlayTop(safeTop, menuButton);
  var rows = d.adOn ? 3 : 2;
  var panelH = pick ? 348 : (154 + rows * 64 + (rows === 2 ? 8 : 0));
  panelH = Math.min(panelH, height - minTop - (safeBottom || 0) - 12);
  var x = (width - panelW) / 2;
  var y = Math.max(minTop, (height - panelH) / 2 - 4);
  var cx = x + panelW / 2;
  var accent = theme.primary || theme.primaryDark || '#5AA9E6';
  var deep = theme.primaryDark || accent;
  var muted = theme.textMuted || 'rgba(110,130,150,0.9)';

  ctx.fillStyle = theme.surface;
  roundRect(ctx, x, y, panelW, panelH, 22);
  ctx.fill();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text;
  ctx.font = '700 19px sans-serif';
  ctx.fillText(pick ? '选一个道具' : '今日补给', x + 20, y + 28);
  ctx.fillStyle = muted;
  ctx.font = '500 11px sans-serif';
  ctx.fillText(pick
    ? (pick === 'ad' ? '广告奖励 · 三选一' : '今日免费道具 · 三选一')
    : '每日免费 1 个道具 · 隔天清空', x + 20, y + 49);
  var closeRect = { x: x + panelW - 40, y: y + 10, w: 30, h: 30 };
  ctx.strokeStyle = 'rgba(120,140,160,0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(closeRect.x + 10, closeRect.y + 10);
  ctx.lineTo(closeRect.x + 20, closeRect.y + 20);
  ctx.moveTo(closeRect.x + 20, closeRect.y + 10);
  ctx.lineTo(closeRect.x + 10, closeRect.y + 20);
  ctx.stroke();
  buttons.push({ rect: closeRect, action: pick ? 'supply-back' : 'supply-close' });

  var rowX = x + 14, rowW = panelW - 28;
  if (!pick) {
    var list = [
      {
        title: '领取今日泡泡贴纸',
        sub: (d.reward || 3) + ' 张泡泡贴纸 +' + (d.bonus || 3) + ' 积分',
        action: 'supply-sticker', enabled: !!d.canClaimSticker,
        label: d.canClaimSticker ? '领取' : '已领取'
      },
      {
        title: '领取今日道具',
        sub: '每日 1 个 · 三选一',
        action: 'supply-pick-daily', enabled: !!d.canClaimItem,
        label: d.canClaimItem ? '选一个 ›' : '已领取'
      }
    ];
    if (d.adOn) {
      list.push({
        title: '看广告解锁 1 个道具',
        sub: '每日限 1 次 · 看完三选一',
        action: 'supply-ad', enabled: !!d.canAd,
        label: d.canAd ? '看广告' : '今日已看'
      });
    }
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var ry = y + 66 + i * 64;
      ctx.fillStyle = item.enabled ? 'rgba(120,150,180,0.09)' : 'rgba(140,155,175,0.05)';
      roundRect(ctx, rowX, ry, rowW, 56, 14);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = item.enabled ? theme.text : muted;
      ctx.font = '700 13px sans-serif';
      ctx.fillText(item.title, rowX + 14, ry + 19);
      ctx.fillStyle = muted;
      ctx.font = '500 10.5px sans-serif';
      ctx.fillText(item.sub, rowX + 14, ry + 38);
      var btnRect = { x: rowX + rowW - 84, y: ry + 12, w: 72, h: 32 };
      drawButton(ctx, theme, btnRect, item.label, item.enabled ? 'primary' : 'soft');
      if (item.enabled) buttons.push({ rect: btnRect, action: item.action });
    }
    var bagY = y + 66 + list.length * 64 + 6;
    var bagText = '我的道具：' + ids.map(function (id) {
      return (metas[id] ? metas[id].name : id) + ' ×' + (bag[id] || 0);
    }).join(' · ');
    ctx.textAlign = 'center';
    ctx.fillStyle = muted;
    var bagFit = fitText(ctx, bagText, panelW - 32, 10.5, 9, '500');
    ctx.font = '500 ' + bagFit.size + 'px sans-serif';
    ctx.fillText(bagFit.text, cx, bagY);
    if (d.showHome) {
      var backW = 92;
      var homeRect = { x: rowX, y: y + panelH - 44, w: rowW - backW - 10, h: 36 };
      drawButton(ctx, theme, homeRect, '返回泡泡圈首页', 'primary');
      buttons.push({ rect: homeRect, action: 'supply-home' });
      var backRect = { x: rowX + rowW - backW, y: y + panelH - 44, w: backW, h: 36 };
      drawButton(ctx, theme, backRect, '关闭', 'soft');
      buttons.push({ rect: backRect, action: 'supply-close' });
    } else {
      var backRect = { x: cx - 60, y: y + panelH - 44, w: 120, h: 34 };
      drawButton(ctx, theme, backRect, '关闭', 'primary');
      buttons.push({ rect: backRect, action: 'supply-close' });
    }
  } else {
    var gap = 8;
    var cardW = (panelW - 28 - gap * 2) / 3;
    var cardY = y + 72, cardH = 196;
    for (var j = 0; j < ids.length && j < 3; j++) {
      var id = ids[j];
      var meta = metas[id] || { name: id, desc: '' };
      var cardX = rowX + j * (cardW + gap);
      ctx.fillStyle = hexAlpha(accent, 0.08);
      roundRect(ctx, cardX, cardY, cardW, cardH, 16);
      ctx.fill();
      ctx.strokeStyle = hexAlpha(accent, 0.25);
      ctx.lineWidth = 1;
      roundRect(ctx, cardX + 0.5, cardY + 0.5, cardW - 1, cardH - 1, 16);
      ctx.stroke();
      var avS = 42;
      ctx.fillStyle = hexAlpha(accent, 0.2);
      ctx.beginPath();
      ctx.arc(cardX + cardW / 2, cardY + 40, avS / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = deep;
      ctx.font = '700 16px sans-serif';
      ctx.fillText(String(meta.name || id).slice(0, 1), cardX + cardW / 2, cardY + 40.5);
      ctx.fillStyle = theme.text;
      ctx.font = '700 13px sans-serif';
      ctx.fillText(meta.name || id, cardX + cardW / 2, cardY + 82);
      var descFit = fitText(ctx, String(meta.desc || ''), cardW - 12, 10.5, 8, '500');
      ctx.fillStyle = muted;
      ctx.font = '500 ' + descFit.size + 'px sans-serif';
      ctx.fillText(descFit.text, cardX + cardW / 2, cardY + 112);
      ctx.fillStyle = deep;
      ctx.font = '500 10px sans-serif';
      ctx.fillText('已有 ×' + (bag[id] || 0), cardX + cardW / 2, cardY + cardH - 22);
      buttons.push({ rect: { x: cardX, y: cardY, w: cardW, h: cardH }, action: 'supply-choose', id: id });
    }
    var back2 = { x: cx - 60, y: y + panelH - 44, w: 120, h: 34 };
    drawButton(ctx, theme, back2, '返回', 'primary');
    buttons.push({ rect: back2, action: 'supply-back' });
  }
  ctx.restore();
  return { buttons: buttons, panelRect: { x: x, y: y, w: panelW, h: panelH } };
}

/** 道具使用弹窗：从背包选 1 个降难度道具重开本关 */
function drawItemUse(ctx, width, height, theme, info, safeTop, safeBottom, menuButton) {
  var d = info || {};
  var ic = d.items || {};
  var metas = ic.meta || {};
  var ids = ic.ids || ['time', 'ease', 'hint'];
  var bag = d.bag || {};
  var buttons = [];
  ctx.save();
  ctx.fillStyle = 'rgba(45,58,74,0.5)';
  ctx.fillRect(0, 0, width, height);
  var panelW = Math.min(width * 0.92, 400);
  var minTop = overlayTop(safeTop, menuButton);
  var panelH = Math.min(300, height - minTop - (safeBottom || 0) - 12);
  var x = (width - panelW) / 2;
  var y = Math.max(minTop, (height - panelH) / 2 - 4);
  var cx = x + panelW / 2;
  var accent = theme.primary || theme.primaryDark || '#5AA9E6';
  var deep = theme.primaryDark || accent;
  var muted = theme.textMuted || 'rgba(110,130,150,0.9)';
  ctx.fillStyle = theme.surface;
  roundRect(ctx, x, y, panelW, panelH, 22);
  ctx.fill();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text;
  ctx.font = '700 19px sans-serif';
  ctx.fillText('用道具降难度', x + 20, y + 28);
  ctx.fillStyle = muted;
  ctx.font = '500 11px sans-serif';
  ctx.fillText('选一个道具，轻松重开本关', x + 20, y + 49);

  var rowX = x + 14, rowW = panelW - 28;
  for (var i = 0; i < ids.length && i < 3; i++) {
    var id = ids[i];
    var meta = metas[id] || { name: id, desc: '' };
    var count = bag[id] || 0;
    var ry = y + 68 + i * 56;
    var enabled = count > 0;
    ctx.fillStyle = enabled ? hexAlpha(accent, 0.09) : 'rgba(140,155,175,0.05)';
    roundRect(ctx, rowX, ry, rowW, 48, 14);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = enabled ? theme.text : muted;
    ctx.font = '700 13px sans-serif';
    ctx.fillText(meta.name || id, rowX + 14, ry + 17);
    ctx.fillStyle = muted;
    ctx.font = '500 10px sans-serif';
    ctx.fillText(meta.desc || '', rowX + 14, ry + 34);
    ctx.textAlign = 'right';
    ctx.fillStyle = enabled ? deep : muted;
    ctx.font = '700 12px sans-serif';
    ctx.fillText('×' + count, rowX + rowW - 14, ry + 24);
    if (enabled) buttons.push({ rect: { x: rowX, y: ry, w: rowW, h: 48 }, action: 'item-use', id: id });
  }
  var closeRect = { x: cx - 60, y: y + panelH - 44, w: 120, h: 34 };
  drawButton(ctx, theme, closeRect, '取消', 'primary');
  buttons.push({ rect: closeRect, action: 'itemuse-close' });
  ctx.restore();
  return { buttons: buttons, panelRect: { x: x, y: y, w: panelW, h: panelH } };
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
  // 前 180ms 淡入、末尾 360ms 淡出，中间全程满不透明，避免「一闪而过看不清」
  var fadeIn = Math.min(180, fx.duration * 0.12);
  var fadeOut = Math.min(360, fx.duration * 0.22);
  ctx.globalAlpha = Math.min(1, age / fadeIn) * Math.min(1, Math.max(0, (fx.duration - age) / fadeOut));
  var cardW = Math.min(width * 0.84, 310);
  var cardH = fx.hookOnly ? 72 : (fx.sub ? 84 : 66);
  var cardY = cy + 74;
  ctx.shadowColor = 'rgba(45,58,74,0.14)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  roundRect(ctx, cx - cardW / 2, cardY, cardW, cardH, 20);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = hexAlpha(theme.primary || '#5AA9E6', 0.36);
  ctx.lineWidth = 1.2;
  roundRect(ctx, cx - cardW / 2 + 0.6, cardY + 0.6, cardW - 1.2, cardH - 1.2, 20);
  ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = theme.star;
  ctx.arc(cx, cardY + 16, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (fx.hookOnly) {
    // 普通关：整屏只弹这一句带动下一关的话，停留足够读完再自动开局，不叠第二层提示
    var hookFit = fitText(ctx, fx.sub || '', cardW - 28, 15, 11, '700');
    ctx.fillStyle = theme.primaryDark || theme.text;
    ctx.font = '700 ' + hookFit.size + 'px sans-serif';
    ctx.fillText(hookFit.text, cx, cardY + 44);
  } else {
    ctx.fillStyle = theme.text;
    ctx.font = '700 22px sans-serif';
    ctx.fillText(fx.title || '通关！', cx, cardY + 40);
    if (fx.sub) {
      ctx.fillStyle = theme.textMuted;
      ctx.font = '500 12px sans-serif';
      ctx.fillText(fx.sub, cx, cardY + 64);
    }
  }
  ctx.restore();
  return true;
}

module.exports = {
  roundRect: roundRect,
  drawBackground: drawBackground,
  drawBubble: drawBubble,
  setBubbleStyle: setBubbleStyle,
  pickBubbleStyle: pickBubbleStyle,
  drawFlashes: drawFlashes,
  drawRipples: drawRipples,
  drawParticles: drawParticles,
  drawCombos: drawCombos,
  hudLayout: hudLayout,
  drawHud: drawHud,
  drawHint: drawHint,
  drawButton: drawButton,
  drawWallAlbumNav: drawWallAlbumNav,
  drawQuote: drawQuote,
  drawModal: drawModal,
  drawHome: drawHome,
  drawRankMascot: drawRankMascot,
  drawStages: drawStages,
  drawGuideOverlay: drawGuideOverlay,
  drawLeaderboard: drawLeaderboard,
  drawRankHelp: drawRankHelp,
  drawSupply: drawSupply,
  drawItemUse: drawItemUse,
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
