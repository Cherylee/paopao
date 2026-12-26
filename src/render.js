/**
 * 渲染层：真实有色气泡（通透渐变 + 白色高光）、同色爆破涟漪与液滴、
 * 柔和渐变背景、闯关 HUD（目标·进度·倒计时）、通关/失败弹窗、关卡一览、皮肤弹窗。
 * 所有坐标为逻辑像素，dpr 缩放由入口处理。
 */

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

/** 画一个真实的有色泡泡 */
function drawBubble(ctx, bubble, theme, now, animDuration) {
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

  var halo = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.3);
  halo.addColorStop(0, color.glow);
  halo.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.3, 0, Math.PI * 2);
  ctx.fill();

  var film = ctx.createRadialGradient(cx - r * 0.12, cy - r * 0.16, r * 0.05, cx, cy, r);
  film.addColorStop(0, color.core);
  film.addColorStop(0.6, color.core);
  film.addColorStop(0.82, color.soft);
  film.addColorStop(0.94, color.base);
  film.addColorStop(0.99, color.dark);
  film.addColorStop(1, color.rim);
  ctx.fillStyle = film;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(cx - r * 0.34, cy - r * 0.4);
  ctx.scale(1, 0.58);
  var top = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.52);
  top.addColorStop(0, 'rgba(255,255,255,0.58)');
  top.addColorStop(0.38, 'rgba(255,255,255,0.24)');
  top.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx + r * 0.2, cy + r * 0.52);
  ctx.scale(1, 0.5);
  var bottom = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.46);
  bottom.addColorStop(0, 'rgba(255,255,255,0.2)');
  bottom.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bottom;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.globalAlpha = alpha * 0.1;
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = Math.max(0.4, r * 0.006);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.995, 0, Math.PI * 2);
  ctx.stroke();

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
    ctx.font = '700 ' + (18 + Math.min(c.combo, 12) * 1.5) + 'px sans-serif';
    ctx.fillStyle = c.combo >= 8 ? theme.star : (c.combo >= 4 ? theme.primary : theme.primaryDark);
    ctx.fillText(c.combo > 1 ? c.combo + ' 连爆!' : '啪!', c.x, c.y - life * 50);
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
  var hasSub = mode === 'relax' || mode === 'park' || mode === 'wall';
  var panelY = btnY + btnH + 10 + (hasSub ? 18 : 0);
  var panelH = mode === 'stage' ? 148 : (mode === 'wall' ? 60 : 68);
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

  // 按钮行（靠左，避开右上胶囊）
  var lbW = 60, lbH = layout.btnH, lbX = pad, lbY = layout.btnY;
  ctx.fillStyle = 'rgba(245,166,35,0.16)';
  roundRect(ctx, lbX, lbY, lbW, lbH, lbH / 2);
  ctx.fill();
  ctx.fillStyle = theme.primaryDark;
  ctx.textAlign = 'center';
  ctx.font = '600 12px sans-serif';
  ctx.fillText('关卡 ›', lbX + lbW / 2, lbY + lbH / 2);

  var dailyButton = null;
  if (info.dailyLabel) {
    var dailyW = 56;
    dailyButton = { x: lbX + lbW + 8, y: lbY, w: dailyW, h: lbH };
    ctx.fillStyle = info.dailyReady ? theme.primary : 'rgba(90,169,230,0.16)';
    roundRect(ctx, dailyButton.x, dailyButton.y, dailyButton.w, dailyButton.h, lbH / 2);
    ctx.fill();
    ctx.fillStyle = info.dailyReady ? '#FFFFFF' : theme.primaryDark;
    ctx.textAlign = 'center';
    ctx.font = '600 12px sans-serif';
    ctx.fillText(info.dailyLabel, dailyButton.x + dailyButton.w / 2, lbY + lbH / 2);
  }

  var skinButton = null;
  if (info.skinName && (info.mode === 'endless' || info.mode === 'relax' || info.mode === 'park' || info.mode === 'wall')) {
    var sbW = 64, sbX = lbX + lbW + 8;
    ctx.fillStyle = 'rgba(180,137,242,0.16)';
    roundRect(ctx, sbX, lbY, sbW, lbH, lbH / 2);
    ctx.fill();
    ctx.fillStyle = theme.primaryDark;
    ctx.fillText('皮肤 ›', sbX + sbW / 2, lbY + lbH / 2);
    skinButton = { x: sbX, y: lbY, w: sbW, h: lbH };
  }

  // 贴纸墙右侧固定「返回」，避免只靠底部按钮才能回游戏。
  var backButton = null;
  if (info.mode === 'wall') {
    var backW = 56;
    backButton = { x: layout.headRight - backW, y: lbY, w: backW, h: lbH };
    ctx.fillStyle = theme.primary;
    roundRect(ctx, backButton.x, backButton.y, backButton.w, backButton.h, lbH / 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = '600 12px sans-serif';
    ctx.fillText('返回', backButton.x + backButton.w / 2, lbY + lbH / 2);
  }

  // 关卡名和「关卡」按钮同一行：按钮在左，关卡信息在右。贴纸墙紧跟在按钮后面。
  var headLeft = pad + lbW + 10;
  if (dailyButton) headLeft = dailyButton.x + dailyButton.w + 10;
  if (skinButton) headLeft = skinButton.x + skinButton.w + 10;
  ctx.fillStyle = theme.primaryDark;
  var wallTitleOnRow = false;
  if (info.mode === 'wall') {
    ctx.textAlign = 'left';
    ctx.font = '600 13px sans-serif';
    var wallTitleRight = backButton ? backButton.x - 8 : layout.headRight;
    if (headLeft + 40 <= wallTitleRight) {
      ctx.fillText('贴纸墙', headLeft, layout.rowY);
      wallTitleOnRow = true;
    }
  } else {
    ctx.textAlign = 'right';
    var head = info.mode === 'relax' ? '解压时间'
      : (info.mode === 'endless' ? '无尽模式'
        : (info.mode === 'park' ? (info.parkName || '泡泡乐园')
          : '第 ' + info.level + ' 关 · ' + (info.stageName || '')));
    var headFit = fitText(ctx, head, Math.max(48, layout.headRight - headLeft), 13, 10, '600');
    ctx.font = '600 ' + headFit.size + 'px sans-serif';
    ctx.fillText(headFit.text, layout.headRight, layout.rowY);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '500 12px sans-serif';
  var sub = info.mode === 'relax' ? '放松戳，不计进度'
    : (info.mode === 'park' ? (info.parkHint || '')
      : (info.mode === 'wall' ? (info.wallHint || (wallTitleOnRow ? '选颜色后点格子拼形状' : '贴纸墙 · 选颜色拼形状')) : ''));
  if (sub) {
    var subFitWall = fitText(ctx, sub, Math.max(80, width - pad * 2), 12, 10, '500');
    ctx.font = '500 ' + subFitWall.size + 'px sans-serif';
    ctx.fillText(subFitWall.text, pad, layout.subY);
  }

  // 面板：闯关/解压=倒计时+进度条；无尽=统计三栏
  var panelY = layout.panelY, panelH = layout.panelH, panelW = width - pad * 2;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  roundRect(ctx, pad, panelY, panelW, panelH, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 1;
  roundRect(ctx, pad, panelY, panelW, panelH, 16);
  ctx.stroke();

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
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.textMuted;
    ctx.font = '400 11px sans-serif';
    ctx.fillText(info.viewAlbum === -2 ? '收藏册' : (info.viewAlbum >= 0 ? '收藏' : '剩余贴纸'), pad + 16, panelY + 20);
    ctx.fillStyle = theme.star;
    ctx.font = '700 26px sans-serif';
    ctx.fillText(info.viewAlbum === -2
      ? String(info.albumCount || 0)
      : (info.viewAlbum >= 0 ? ((info.viewAlbum + 1) + '/' + (info.albumCount || 1)) : String(info.stickers || 0)), pad + 16, panelY + 42);
    ctx.fillStyle = theme.textMuted;
    ctx.font = '500 11px sans-serif';
    ctx.fillText(info.wallHintShort || (info.stickers ? '选颜色，点格子拼出形状' : (info.stickerAd ? '看广告可领3张贴纸' : '闯关时点开礼物泡泡可收集')), pad + 110, panelY + 40);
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
    // 目标、进度、说明各占一行，避免左右文案叠在一起。
    var progressText = info.progress || '';
    var targetText = info.target || '';
    var briefText = info.brief || '';
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.primaryDark;
    var targetFit = fitText(ctx, targetText, panelW - 32, 16, 12, '700');
    ctx.font = '700 ' + targetFit.size + 'px sans-serif';
    var targetW = ctx.measureText ? ctx.measureText(targetFit.text).width : targetFit.text.length * 14;
    ctx.fillStyle = theme.star;
    var progressFit = fitText(ctx, progressText, panelW - 32, 14, 11, '700');
    ctx.font = '700 ' + progressFit.size + 'px sans-serif';
    var progressW = ctx.measureText ? ctx.measureText(progressFit.text).width : progressFit.text.length * 12;
    var stacked = targetW + progressW + 18 > panelW - 32;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.primaryDark;
    ctx.font = '700 ' + targetFit.size + 'px sans-serif';
    ctx.fillText(targetFit.text, pad + 16, panelY + 76);
    ctx.fillStyle = theme.star;
    ctx.font = '700 ' + progressFit.size + 'px sans-serif';
    if (stacked) {
      ctx.textAlign = 'left';
      ctx.fillText(progressFit.text, pad + 16, panelY + 98);
    } else {
      ctx.textAlign = 'right';
      ctx.fillText(progressFit.text, pad + panelW - 16, panelY + 76);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.textMuted;
    var briefFit = fitText(ctx, briefText, panelW - 32, 12, 10, '400');
    ctx.font = '400 ' + briefFit.size + 'px sans-serif';
    ctx.fillText(briefFit.text, pad + 16, stacked ? panelY + 120 : panelY + 104);
  }

  ctx.restore();
  return {
    levelButton: { x: lbX, y: lbY, w: lbW, h: lbH },
    skinButton: skinButton,
    backButton: backButton,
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
function drawButton(ctx, theme, rect, label, style) {
  ctx.save();
  var filled = style === 'primary';
  ctx.fillStyle = filled ? theme.primary : theme.surface;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  if (!filled) {
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 1.5;
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, rect.h / 2);
    ctx.stroke();
  }
  ctx.fillStyle = filled ? '#FFFFFF' : theme.primary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 14px sans-serif';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2);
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
 * data = { title, lines:[], primary:{label,action}, secondary:{label,action}|null, accent }
 * 返回按钮 rects：[{rect,action}, ...]
 */
function drawModal(ctx, width, height, theme, data, now) {
  if (!data) return [];
  ctx.save();
  ctx.fillStyle = 'rgba(45,58,74,0.55)';
  ctx.fillRect(0, 0, width, height);

  var panelW = width * 0.84;
  var lines = data.lines || [];
  var lineH = 22;
  var extraH = data.extra ? 48 : 0;
  var panelH = 150 + lines.length * lineH + extraH;
  var x = (width - panelW) / 2;
  var y = (height - panelH) / 2;
  var cx = width / 2;

  ctx.fillStyle = theme.surface;
  roundRect(ctx, x, y, panelW, panelH, 22);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = data.accent || theme.star;
  ctx.font = '700 24px sans-serif';
  ctx.fillText(data.title || '', cx, y + 40);

  ctx.fillStyle = theme.text;
  ctx.font = '500 14px sans-serif';
  lines.forEach(function (line, i) {
    ctx.fillText(line, cx, y + 82 + i * lineH);
  });

  var btns = [];
  var btnY = y + panelH - 52;
  if (data.extra) {
    var ew = panelW * 0.84;
    var eRect = { x: cx - ew / 2, y: btnY - 48, w: ew, h: 40 };
    drawButton(ctx, theme, eRect, data.extra.label, 'primary');
    btns.push({ rect: eRect, action: data.extra.action });
  }
  if (data.secondary) {
    var sw = panelW * 0.42;
    var sRect = { x: x + panelW * 0.06, y: btnY, w: sw, h: 40 };
    drawButton(ctx, theme, sRect, data.secondary.label, 'ghost');
    btns.push({ rect: sRect, action: data.secondary.action });
    var pw = panelW * 0.42;
    var pRect = { x: x + panelW * 0.52, y: btnY, w: pw, h: 40 };
    drawButton(ctx, theme, pRect, data.primary.label, data.extra ? 'ghost' : 'primary');
    btns.push({ rect: pRect, action: data.primary.action });
  } else {
    var bw = panelW * 0.6;
    var bRect = { x: cx - bw / 2, y: btnY, w: bw, h: 42 };
    drawButton(ctx, theme, bRect, data.primary.label, 'primary');
    btns.push({ rect: bRect, action: data.primary.action });
  }

  ctx.restore();
  return btns;
}

/**
 * 打开首页：今日贴纸、未完成形状、下一关。
 * info 来自 logic.homeStatus。返回按钮 [{rect, action}]。
 */
function drawHome(ctx, width, height, theme, info, safeTop, safeBottom, menuButton) {
  var data = info || {};
  var top = overlayTop(safeTop, menuButton);
  var pad = Math.max(16, width * 0.06);
  var bottom = height - (safeBottom || 0) - 14;
  var cardW = width - pad * 2;
  var gap = height < 640 ? 10 : 14;
  var buttons = [];

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = theme.text;
  ctx.font = '700 26px sans-serif';
  ctx.fillText('捏泡泡砰砰', width / 2, top + 28);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '500 13px sans-serif';
  ctx.fillText('今天先领贴纸，再接着拼、接着闯', width / 2, top + 54);

  var y = top + 74;
  var playH = 46;
  var playY = bottom - playH;
  var avail = playY - gap - y;
  var dailyH = data.canClaim ? 118 : 86;
  var wallH = 128;
  var stageH = 72;
  var need = dailyH + wallH + stageH + gap * 2;
  if (need > avail) {
    var scale = avail / need;
    dailyH = Math.max(78, Math.floor(dailyH * scale));
    wallH = Math.max(96, Math.floor(wallH * scale));
    stageH = Math.max(60, Math.floor(stageH * scale));
  }

  function card(h) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    roundRect(ctx, pad, y, cardW, h, 18);
    ctx.fill();
  }

  card(dailyH);
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.textMuted;
  ctx.font = '600 12px sans-serif';
  ctx.fillText('今日贴纸', pad + 16, y + 20);
  ctx.fillStyle = theme.text;
  var dailyFit = fitText(ctx, data.dailyLine || '', cardW - 32, 16, 12, '700');
  ctx.font = '700 ' + dailyFit.size + 'px sans-serif';
  ctx.fillText(dailyFit.text, pad + 16, y + 46);
  if (data.canClaim) {
    var claimRect = { x: pad + 16, y: y + dailyH - 50, w: cardW - 32, h: 36 };
    drawButton(ctx, theme, claimRect, '领取 ' + (data.reward || 3) + ' 张贴纸', 'primary');
    buttons.push({ rect: claimRect, action: 'home-claim' });
  } else {
    ctx.fillStyle = theme.success;
    ctx.font = '500 12px sans-serif';
    ctx.fillText('明天再来，还能再领', pad + 16, y + dailyH - 22);
  }
  y += dailyH + gap;

  card(wallH);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '600 12px sans-serif';
  ctx.fillText('贴纸墙', pad + 16, y + 20);
  ctx.fillStyle = theme.text;
  var wallFit = fitText(ctx, data.wallLine || '', cardW - 32, 15, 12, '600');
  ctx.font = '600 ' + wallFit.size + 'px sans-serif';
  ctx.fillText(wallFit.text, pad + 16, y + 44);
  ctx.fillStyle = theme.textMuted;
  var stickerFit = fitText(ctx, data.stickerLine || '', cardW - 32, 13, 11, '500');
  ctx.font = '500 ' + stickerFit.size + 'px sans-serif';
  ctx.fillText(stickerFit.text, pad + 16, y + 66);
  var wallRect = { x: pad + 16, y: y + wallH - 48, w: cardW - 32, h: 34 };
  drawButton(ctx, theme, wallRect, '去拼形状', 'ghost');
  buttons.push({ rect: wallRect, action: 'home-wall' });
  y += wallH + gap;

  card(stageH);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '600 12px sans-serif';
  ctx.fillText(data.stageLine || '下一关', pad + 16, y + 22);
  ctx.fillStyle = theme.text;
  var stageFit = fitText(ctx, data.stageName || '', cardW - 32, 16, 12, '700');
  ctx.font = '700 ' + stageFit.size + 'px sans-serif';
  ctx.fillText(stageFit.text, pad + 16, y + 48);

  var playRect = { x: pad, y: playY, w: cardW, h: playH };
  drawButton(ctx, theme, playRect, data.playLabel || '开始闯关', data.canClaim ? 'ghost' : 'primary');
  buttons.push({ rect: playRect, action: 'home-play' });

  ctx.restore();
  return { buttons: buttons };
}

function overlayTop(safeTop, menuButton) {
  var top = safeTop + 10;
  if (menuButton && menuButton.bottom) top = Math.max(top, menuButton.bottom + 8);
  return top;
}

/** 关卡一览：当前这一轮的关卡 + 真实关卡号 + 解锁无尽状态 */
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
  var roundSize = (info.stages && info.stages.length) || 16;
  var roundNo = Math.floor(Math.max(0, (info.level || 1) - 1) / roundSize) + 1;
  var sub = '当前第 ' + (info.level || 1) + ' 关 · 已通关 ' + (info.cleared || 0) + ' 关 · 第 ' + roundNo + ' 轮';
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

/** 皮肤颜色标志：纯色圆点 */
function drawSkinBadge(ctx, cx, cy, r, skin) {
  ctx.save();
  ctx.fillStyle = skin.primary;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 专属皮肤弹窗：通关解锁，在解压/无尽模式装备 */
function drawSkins(ctx, width, height, theme, info, safeTop, safeBottom, menuButton) {
  ctx.save();
  ctx.fillStyle = 'rgba(45,58,74,0.5)';
  ctx.fillRect(0, 0, width, height);

  var panelW = width * 0.92;
  var minTop = overlayTop(safeTop, menuButton);
  var panelH = Math.min(580, height - minTop - safeBottom - 20);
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
  ctx.fillText('专属皮肤', cx, y + 26);
  ctx.fillStyle = theme.textMuted;
  ctx.font = '400 11px sans-serif';
  ctx.fillText('通关解锁皮肤 · 乐园和贴纸墙也能用', cx, y + 48);

  var themes = info.themes || [];
  var cleared = info.cleared || 0;
  var bx = x + 14;
  var bw = panelW - 28;
  var listTop = y + 66;
  var listBottom = y + panelH - 54;
  var rows = Math.max(1, themes.length);
  var rowH = Math.min(46, (listBottom - listTop) / rows);
  var rowRects = [];

  for (var i = 0; i < themes.length; i++) {
    var s = themes[i];
    var unlocked = cleared >= i + 1;
    var isCur = i === info.equippedIndex;
    var ry = listTop + i * rowH;
    var rect = { x: bx, y: ry + 1, w: bw, h: Math.max(18, rowH - 4) };
    rowRects.push({ index: i, rect: rect, unlocked: unlocked });

    var cy = rect.y + rect.h / 2;
    drawSkinBadge(ctx, rect.x + 20, cy, 8, s);

    ctx.textAlign = 'left';
    ctx.fillStyle = isCur ? s.primaryDark : theme.text;
    ctx.font = (isCur ? '700 ' : '500 ') + '13px sans-serif';
    ctx.fillText(s.name, rect.x + 40, cy);

    ctx.textAlign = 'right';
    if (isCur) {
      ctx.fillStyle = s.primaryDark;
      ctx.font = '600 11px sans-serif';
      ctx.fillText('使用中', rect.x + rect.w - 14, cy);
    } else if (unlocked) {
      ctx.fillStyle = theme.success;
      ctx.font = '500 11px sans-serif';
      ctx.fillText('已解锁', rect.x + rect.w - 14, cy);
    } else {
      ctx.fillStyle = theme.textMuted;
      ctx.font = '400 11px sans-serif';
      ctx.fillText('通关第' + (i + 1) + '关', rect.x + rect.w - 14, cy);
    }
  }
  ctx.restore();

  var backRect = { x: cx - 128, y: y + panelH - 46, w: 112, h: 36 };
  var wallRect = { x: cx + 16, y: backRect.y, w: 112, h: 36 };
  drawButton(ctx, theme, backRect, '知道了', 'primary');
  drawButton(ctx, theme, wallRect, '贴纸墙', 'ghost');
  return { backButton: backRect, wallButton: wallRect, rows: rowRects };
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

/** 吹泡泡：按住长大的那颗，以及已经松手飘走的泡泡 */
function drawBlowPark(ctx, park, theme, now, colorOf) {
  if (!park) return;
  park.bubbles.forEach(function (b) {
    drawBubble(ctx, {
      x: b.x, y: b.y, r: b.r, state: 'floating',
      color: colorOf(b.colorId)
    }, theme, now, 260);
  });
  if (park.holding) {
    drawBubble(ctx, {
      x: park.holdX, y: park.holdY, r: park.growR, state: 'floating',
      color: colorOf('blue')
    }, theme, now, 260);
  }
}

/** 吹爆：按住变大，接近极限时发抖，爆开后播破裂动画 */
function drawBurstPark(ctx, park, theme, now, colorOf) {
  if (!park) return;
  if (park.popping) {
    drawBubble(ctx, {
      x: park.popping.x,
      y: park.popping.y,
      r: park.popping.r,
      state: 'popping',
      popAt: park.popping.born,
      color: colorOf(park.popping.colorId)
    }, theme, now, 260);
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
  }, theme, now, 260);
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
function drawPopPark(ctx, park, theme, now, colorOf) {
  if (!park) return;
  (park.bubbles || []).forEach(function (b) {
    drawBubble(ctx, {
      x: b.x, y: b.y, r: b.r, state: 'floating',
      color: colorOf(b.colorId)
    }, theme, now, 260);
  });
}

/** 拖进光圈：把泡泡拖进发光圆圈 */
function drawDragPark(ctx, park, theme, now, colorOf) {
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
  }, theme, now, 260);
}

function drawWallBoard(ctx, board) {
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  roundRect(ctx, board.x, board.y, board.w, board.h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,169,230,0.18)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, board.x, board.y, board.w, board.h, 18);
  ctx.stroke();
}

function drawHeartSample(ctx, sample, theme, now, colorOf) {
  if (!sample) return;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.86)';
  roundRect(ctx, sample.x, sample.y, sample.w, sample.h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,143,179,0.35)';
  ctx.lineWidth = 1.4;
  roundRect(ctx, sample.x, sample.y, sample.w, sample.h, 16);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.primaryDark;
  ctx.font = '600 11px sans-serif';
  ctx.fillText('爱心样例', sample.x + sample.w / 2, sample.y + 16);

  var rows = [
    '..XX.XX..',
    '.XXXXXXX.',
    'XXXXXXXXX',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XXXXX..',
    '...XXX...',
    '....X....'
  ];
  var cols = 9;
  var top = sample.y + 28;
  var availW = sample.w - 12;
  var availH = sample.h - 52;
  var cell = Math.min(availW / cols, availH / rows.length);
  var gridW = cell * cols;
  var gridH = cell * rows.length;
  var ox = sample.x + (sample.w - gridW) / 2;
  var oy = top + Math.max(0, (availH - gridH) / 2);
  var heart = colorOf('red') || {};
  ctx.fillStyle = heart.solid || '#FF6B6B';
  for (var r = 0; r < rows.length; r++) {
    for (var c = 0; c < cols; c++) {
      if (rows[r].charAt(c) !== 'X') continue;
      ctx.beginPath();
      ctx.arc(ox + c * cell + cell / 2, oy + r * cell + cell / 2, Math.max(2.2, cell * 0.38), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = theme.textMuted;
  ctx.font = '500 10px sans-serif';
  ctx.fillText('可照着拼', sample.x + sample.w / 2, sample.y + sample.h - 14);
  ctx.restore();
}

/** 贴纸墙：细格子画板 + 旁边爱心样例 */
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
  drawWallBoard(ctx, board);
  if (grid) {
    var slotR = Math.max(2.2, grid.cell * 0.22);
    for (var r = 0; r < grid.rows; r++) {
      for (var c = 0; c < grid.cols; c++) {
        var cx = grid.x + c * grid.cell + grid.cell / 2;
        var cy = grid.y + r * grid.cell + grid.cell / 2;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(90,169,230,0.12)';
        ctx.arc(cx, cy, slotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
  (park.placed || []).forEach(function (b) {
    drawBubble(ctx, {
      x: b.x, y: b.y, r: b.r, state: 'floating',
      color: colorOf(b.colorId)
    }, theme, now, 260);
  });
  if (park.sample && park.sample.w && park.viewAlbum === -1) drawHeartSample(ctx, park.sample, theme, now, colorOf);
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

/** 通关奖励演出：皮肤泡泡散开，名字浮出 */
function drawRewardFx(ctx, width, height, theme, fx, now) {
  if (!fx) return null;
  var age = now - fx.born;
  if (age < 0 || age >= fx.duration) return null;
  var t = age / fx.duration;
  ctx.save();
  ctx.fillStyle = 'rgba(45,58,74,' + (0.28 * (1 - t * 0.35)) + ')';
  ctx.fillRect(0, 0, width, height);
  var cx = width / 2;
  var cy = height * 0.42;
  for (var i = 0; i < 8; i++) {
    var ang = (Math.PI * 2 * i) / 8 + t * 0.8;
    var dist = 18 + t * 78;
    drawBubble(ctx, {
      x: cx + Math.cos(ang) * dist,
      y: cy + Math.sin(ang) * dist,
      r: 16 + (i % 3) * 4,
      state: 'floating',
      color: fx.colors[i % fx.colors.length]
    }, theme, now, 260);
  }
  ctx.globalAlpha = Math.min(1, t / 0.25);
  var cardW = Math.min(width * 0.72, 240);
  var cardH = fx.skinName ? 78 : 52;
  ctx.fillStyle = 'rgba(255,255,255,0.94)';
  roundRect(ctx, cx - cardW / 2, cy + 86, cardW, cardH, 16);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.text;
  ctx.font = '700 22px sans-serif';
  ctx.fillText(fx.title || '通关！', cx, cy + (fx.skinName ? 112 : 112));
  if (fx.skinName) {
    ctx.fillStyle = theme.primaryDark;
    ctx.font = '600 14px sans-serif';
    ctx.fillText('解锁皮肤 · ' + fx.skinName, cx, cy + 140);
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
  drawSkins: drawSkins,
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
