/**
 * 微信开放数据域：好友排行榜。
 * 主域通过 postMessage 把最新积分发过来，这里用 getFriendCloudStorage
 * 拉好友的同一个 key，按积分排序后画在 sharedCanvas 上；
 * 主域把这个 canvas 贴进排行榜弹窗。开放数据域拿不到用户授权数据时给出降级提示。
 */

var sharedCanvas = typeof wx !== 'undefined' && wx.getSharedCanvas ? wx.getSharedCanvas() : null;
var ctx = sharedCanvas ? sharedCanvas.getContext('2d') : null;

var myScore = 0;
var myOpenId = '';
var rows = null;      // [{ nickname, score, avatarUrl, isSelf }]
var state = 'idle';   // idle|loading|done|fail

if (sharedCanvas) {
  sharedCanvas.width = 560;
  sharedCanvas.height = 900;
}

function fetch() {
  if (typeof wx === 'undefined' || !wx.getFriendCloudStorage) {
    state = 'fail';
    draw();
    return;
  }
  state = 'loading';
  draw();
  wx.getFriendCloudStorage({
    keyList: ['score'],
    success: function (res) {
      var list = (res && res.data) || [];
      rows = list.map(function (u) {
        var kv = u.KVDataList || [];
        var score = 0;
        for (var i = 0; i < kv.length; i++) {
          if (kv[i].key === 'score') score = parseInt(kv[i].value, 10) || 0;
        }
        return {
          nickname: u.nickname || '泡泡玩家',
          avatarUrl: u.avatarUrl || '',
          score: score,
          openId: u.openid || '',
          isSelf: !!u.isSelf
        };
      });
      rows.sort(function (a, b) { return b.score - a.score; });
      // 把自己也补进名单（有些环境好友列表不含自己）
      var hasSelf = rows.some(function (r) { return r.isSelf; });
      if (!hasSelf) {
        rows.push({ nickname: '我', avatarUrl: '', score: myScore, openId: myOpenId, isSelf: true });
        rows.sort(function (a, b) { return b.score - a.score; });
      }
      state = 'done';
      draw();
    },
    fail: function () {
      state = 'fail';
      draw();
    }
  });
}

wx.onMessage(function (msg) {
  if (!msg) return;
  if (msg.type === 'rank') {
    myScore = Math.max(0, Math.floor(Number(msg.score) || 0));
    fetch();
  }
});

function fmt(n) {
  if (n >= 10000) return (n / 10000 % 1 === 0 ? n / 10000 : (n / 10000).toFixed(1)) + '万';
  return String(n);
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function draw() {
  if (!ctx) return;
  var W = sharedCanvas.width;
  var H = sharedCanvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'middle';

  if (state === 'loading') {
    ctx.fillStyle = '#8B9AAB';
    ctx.font = '500 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('正在拉取好友排行…', W / 2, H / 2);
    return;
  }
  if (state === 'fail' || !rows || !rows.length) {
    ctx.fillStyle = '#2D3A4A';
    ctx.font = '700 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('我的积分  ' + fmt(myScore), W / 2, H / 2 - 26);
    ctx.fillStyle = '#8B9AAB';
    ctx.font = '500 22px sans-serif';
    ctx.fillText('好友排行暂时拿不到，先去攒积分吧', W / 2, H / 2 + 18);
    return;
  }

  var rowH = 88;
  var pad = 20;
  ctx.textAlign = 'left';
  for (var i = 0; i < rows.length && pad + i * rowH < H - rowH; i++) {
    var r = rows[i];
    var y = pad + i * rowH;
    if (r.isSelf) {
      ctx.fillStyle = 'rgba(245,166,35,0.16)';
      roundRect(ctx, 8, y, W - 16, rowH - 10, 14);
      ctx.fill();
    }
    // 名次
    ctx.fillStyle = i < 3 ? '#F0B13C' : '#8B9AAB';
    ctx.font = '700 ' + (i < 3 ? 34 : 28) + 'px sans-serif';
    ctx.fillText(String(i + 1), 24, y + rowH / 2);
    // 头像（拿不到就画个圆点）
    if (r.avatarUrl) {
      var img = wx.createImage();
      img.src = r.avatarUrl;
      // 图片异步加载完成后重绘一次当帧即可（排行榜不是逐帧动画，简单重绘）
      img.onload = (function (ix, iy) {
        return function () {
          ctx.save();
          roundRect(ctx, ix, iy, 56, 56, 28);
          ctx.clip();
          ctx.drawImage(img, ix, iy, 56, 56);
          ctx.restore();
        };
      })(84, y + 11);
    } else {
      ctx.fillStyle = '#57B7F4';
      ctx.beginPath();
      ctx.arc(112, y + rowH / 2 - 5, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    // 昵称
    ctx.fillStyle = r.isSelf ? '#3D82C4' : '#2D3A4A';
    ctx.font = '600 26px sans-serif';
    var name = r.nickname.length > 8 ? r.nickname.slice(0, 8) + '…' : r.nickname;
    ctx.fillText(name + (r.isSelf ? '（我）' : ''), 156, y + rowH / 2 - 12);
    // 积分
    ctx.fillStyle = '#F5A623';
    ctx.font = '700 24px sans-serif';
    ctx.fillText(fmt(r.score) + ' 积分', 156, y + rowH / 2 + 16);
  }
}
