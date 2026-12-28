/**
 * 全局配置：闯关模式——16 种独特玩法、每关一套主题视觉、每 5 关解压、通关 12 关解锁无尽。
 * 闯关线在 60 关收束（5 章×12 关），之后主打无尽模式刷积分；积分决定 8 段位泡泡等级。
 * 泡泡外形（皮肤）每局随机切换；主题背景仍随关卡轮换。
 */

module.exports = {
  theme: {
    background: '#E8F1FA',
    backgroundTop: '#E3F0FB',
    backgroundBottom: '#F9EDF5',
    surface: '#FFFFFF',
    primary: '#5AA9E6',
    primaryDark: '#3D82C4',
    homeButtonTop: '#6AA9E6',
    homeButtonBottom: '#4A7FD0',
    text: '#2D3A4A',
    textMuted: '#8B9AAB',
    star: '#F5A623',
    starEmpty: '#D8E0E9',
    success: '#3EB489',
    fail: '#F07474',
    rainbow: ['#FF9AA2', '#FFD39B', '#FBF59C', '#A9E8B5', '#9EDDF2', '#C3B6F0', '#F2AEE0']
  },

  /**
   * 六种真实有色泡泡：中心透亮、边缘同色加深、高光是白色。
   * solid 用于粒子/闪光，其余为带透明度的渐变色。
   */
  colors: [
    {
      id: 'yellow', name: '金黄', solid: '#FFD54A',
      core: 'rgba(255,248,208,0.14)', soft: 'rgba(255,213,74,0.24)',
      light: 'rgba(255,248,208,0.80)', base: 'rgba(255,213,74,0.44)',
      dark: 'rgba(222,151,0,0.62)', rim: 'rgba(255,241,170,0.32)',
      glow: 'rgba(255,213,74,0.16)'
    },
    {
      id: 'red', name: '珊瑚红', solid: '#FF6B6B',
      core: 'rgba(255,214,214,0.13)', soft: 'rgba(255,107,107,0.23)',
      light: 'rgba(255,214,214,0.80)', base: 'rgba(255,107,107,0.43)',
      dark: 'rgba(207,52,52,0.61)', rim: 'rgba(255,192,192,0.31)',
      glow: 'rgba(255,107,107,0.15)'
    },
    {
      id: 'blue', name: '天空蓝', solid: '#57B7F4',
      core: 'rgba(216,241,255,0.14)', soft: 'rgba(87,183,244,0.23)',
      light: 'rgba(216,241,255,0.80)', base: 'rgba(87,183,244,0.43)',
      dark: 'rgba(35,124,193,0.61)', rim: 'rgba(196,233,255,0.31)',
      glow: 'rgba(87,183,244,0.15)'
    },
    {
      id: 'green', name: '薄荷绿', solid: '#67D89A',
      core: 'rgba(217,250,233,0.14)', soft: 'rgba(103,216,154,0.23)',
      light: 'rgba(217,250,233,0.80)', base: 'rgba(103,216,154,0.43)',
      dark: 'rgba(38,158,101,0.61)', rim: 'rgba(196,242,218,0.31)',
      glow: 'rgba(103,216,154,0.14)'
    },
    {
      id: 'purple', name: '薰衣紫', solid: '#B489F2',
      core: 'rgba(240,226,255,0.14)', soft: 'rgba(180,137,242,0.23)',
      light: 'rgba(240,226,255,0.80)', base: 'rgba(180,137,242,0.43)',
      dark: 'rgba(124,76,199,0.61)', rim: 'rgba(228,208,255,0.31)',
      glow: 'rgba(180,137,242,0.15)'
    },
    {
      id: 'orange', name: '蜜桃橙', solid: '#FFA45C',
      core: 'rgba(255,232,205,0.14)', soft: 'rgba(255,164,92,0.24)',
      light: 'rgba(255,232,205,0.80)', base: 'rgba(255,164,92,0.44)',
      dark: 'rgba(211,112,33,0.62)', rim: 'rgba(255,217,176,0.32)',
      glow: 'rgba(255,164,92,0.15)'
    }
  ],

  bubble: {
    maxCount: 28,            // 屏幕同时存在的泡泡数（画面更满、更密）
    minRadius: 20,
    maxRadius: 44,
    fallSpeedMin: 0.046,     // 下落速度 px/ms（大泡泡更慢）
    fallSpeedMax: 0.125,
    swayAmpMin: 6,
    swayAmpMax: 22,
    swaySpeedMin: 0.0007,
    swaySpeedMax: 0.0017,
    popAnimDuration: 260,
    chainStagger: 22,
    particleCount: 14,
    particleLife: 560,
    rippleLife: 500,
    flashLife: 180
  },

  // 每批配色：一个主色占多数，其余每色都出现且数量可观
  batch: {
    total: 32,
    mainShareMin: 0.38,
    mainShareMax: 0.50,
    otherColorCount: 5,
    otherMin: 3,
    otherMax: 6
  },

  // 连锁得分：数量越多，单个泡泡的分值越高（解压/无尽展示用，闯关等级不再看分）
  score: {
    perBubble: 10,
    chainBonus: 0.3
  },

  /**
   * 励志弹句：只有在连续戳破后才可能触发，带较长冷却，绝不会频繁打扰。
   * minInterval 两次弹句的最小间隔（毫秒），chance 每次连锁成功后的触发概率。
   */
  quote: {
    minInterval: 75000,
    chance: 0.04,
    duration: 2800,
    lines: [
      '每一次戳破，都是新的开始',
      '别急，好戏总在后头',
      '慢慢来，比较快',
      '你坚持的样子，真的很酷',
      '心态稳住，手感就来',
      '今天的努力，是明天的底气',
      '小小的进步，也值得为自己鼓掌',
      '把注意力放在当下这一颗泡泡',
      '你已经做得比想象中更好',
      '再多戳一下，好运就在下一秒',
      '深呼吸，然后继续向前',
      '每一次尝试都在悄悄铺路',
      '保持热爱，奔赴山海',
      '你远比自己以为的更棒',
      '不着急，一步一个脚印',
      '笑着戳，运气会更好',
      '越专注，越轻松',
      '星光不问赶路人，时光不负有心人',
      '今天的你，也在闪闪发光',
      '给自己一点掌声，再继续',
      '机会总藏在下一颗泡泡里',
      '稳住节奏，你正在变强',
      '所有坚持，终会开花',
      '休息一下也好，回来继续也棒'
    ]
  },

  /**
   * 关卡主题池：每关一套视觉（背景+主色+光斑），通关第 N 关解锁第 N 套作为皮肤。
   * 前 10 关各用一套，第 11 关起循环；皮肤在解压/无尽模式里可装备。
   * 字段用 theme 同名键，方便合成 activeTheme；泡泡六色不受影响，保证同色连爆可辨认。
   */
  themes: [
      { name: '晨曦海蓝', backgroundTop: '#E3F0FB', backgroundBottom: '#F9EDF5', primary: '#5AA9E6', primaryDark: '#3D82C4',
        homeButtonTop: '#6AA9E6', homeButtonBottom: '#4A7FD0', star: '#F5A623', surface: '#FFFFFF',
        spots: ['rgba(255,214,229,0.42)', 'rgba(196,232,255,0.44)', 'rgba(255,247,214,0.38)'] },
      { name: '森林薄荷', backgroundTop: '#E4F3E8', backgroundBottom: '#F0F7EC', primary: '#4CAF7D', primaryDark: '#2F8B5E',
        homeButtonTop: '#5DC391', homeButtonBottom: '#3B9A6C', star: '#E9A23B', surface: '#FBFDFB',
        spots: ['rgba(196,240,214,0.46)', 'rgba(214,244,230,0.42)', 'rgba(250,245,200,0.36)'] },
      { name: '蜜桃暖阳', backgroundTop: '#FDEEE3', backgroundBottom: '#FBF0E8', primary: '#F09A5C', primaryDark: '#C96C34',
        homeButtonTop: '#F3A063', homeButtonBottom: '#DE7749', star: '#E2872B', surface: '#FFFCFA',
        spots: ['rgba(255,214,180,0.46)', 'rgba(255,232,206,0.42)', 'rgba(255,244,210,0.4)'] },
      { name: '薰衣草梦', backgroundTop: '#EEE8FA', backgroundBottom: '#F6EFFA', primary: '#9B7BD8', primaryDark: '#6E4FB0',
        homeButtonTop: '#9B7BD8', homeButtonBottom: '#8258C9', star: '#E8A93C', surface: '#FDFBFF',
        spots: ['rgba(222,205,248,0.46)', 'rgba(240,220,250,0.42)', 'rgba(255,238,214,0.36)'] },
      { name: '碧海青空', backgroundTop: '#E1F5F3', backgroundBottom: '#EAF6F2', primary: '#3FB9A8', primaryDark: '#248578',
        homeButtonTop: '#4CC6B4', homeButtonBottom: '#2D9E90', star: '#E7A93E', surface: '#FAFDFC',
        spots: ['rgba(196,240,236,0.46)', 'rgba(214,244,240,0.42)', 'rgba(226,246,255,0.38)'] },
      { name: '樱花之恋', backgroundTop: '#FCE8F0', backgroundBottom: '#FBF0F5', primary: '#E87BA8', primaryDark: '#BE4E7E',
        homeButtonTop: '#EE86B0', homeButtonBottom: '#D45C8D', star: '#D98FBF', surface: '#FFFBFD',
        spots: ['rgba(255,214,231,0.48)', 'rgba(244,222,246,0.42)', 'rgba(255,242,214,0.36)'] },
      { name: '天青云白', backgroundTop: '#E3F0FA', backgroundBottom: '#EAF4FB', primary: '#4A9FD4', primaryDark: '#2E78AC',
        homeButtonTop: '#5AACE0', homeButtonBottom: '#3785C0', star: '#F0B13C', surface: '#FCFDFE',
        spots: ['rgba(210,236,255,0.46)', 'rgba(226,244,250,0.42)', 'rgba(255,250,224,0.36)'] },
      { name: '鎏金岁月', backgroundTop: '#FBF3E0', backgroundBottom: '#F9F0E4', primary: '#D6A437', primaryDark: '#A87C1E',
        homeButtonTop: '#E0B04A', homeButtonBottom: '#C48B2B', star: '#E0952E', surface: '#FFFEFA',
        spots: ['rgba(255,238,190,0.48)', 'rgba(255,226,196,0.42)', 'rgba(250,244,210,0.4)'] },
      { name: '深海秘境', backgroundTop: '#E2EAF7', backgroundBottom: '#EDF1FA', primary: '#4A6FC4', primaryDark: '#2E4E9C',
        homeButtonTop: '#5B7FD0', homeButtonBottom: '#3B5DAE', star: '#E3A93F', surface: '#FBFCFF',
        spots: ['rgba(206,220,248,0.46)', 'rgba(220,228,250,0.42)', 'rgba(232,222,248,0.38)'] },
      { name: '极光幻彩', backgroundTop: '#F0E8FA', backgroundBottom: '#FBE8F2', primary: '#8B5FC8', primaryDark: '#653FA0',
        homeButtonTop: '#9568D2', homeButtonBottom: '#7549B8', star: '#E8A93C', surface: '#FDFBFF',
        spots: ['rgba(226,208,248,0.48)', 'rgba(255,214,236,0.44)', 'rgba(212,238,255,0.42)'] }
  ],

  /** 通关数对应称号（关卡一览里展示），超出沿用最后一个 */
  titles: [
    '初出茅庐', '渐入佳境', '身手不凡', '连爆高手', '独当一面',
    '泡泡达人', '出类拔萃', '登峰造极', '傲视群雄', '传说泡泡侠'
  ],

  /**
   * 积分规则：通关 +15；连爆按阶梯给分（2-3连+1、4-6连+2、7-9连+3、10连以上+5），
   * 避免「n 连爆 = n 分」导致单局几百分的通胀；金泡泡 +5；每日签到按连续天数 3/5/8。
   * 积分只涨不清零，对应 8 个段位（见 ranks），排行与结算弹窗都基于它。
   */
  scoreRule: {
    perStage: 15,
    comboTiers: [1, 2, 3, 5],
    gold: 5,
    dailySteps: [3, 5, 8]
  },

  /** 8 段位泡泡等级：按累计积分解锁，min 为进入该段位的积分门槛；emblem 是专属泡泡徽章图腾（王座系命名，升级欲望优先） */
  ranks: [
    { name: '青铜泡', min: 0, badge: '#B07B4F', emblem: 'ring', line: '每颗泡泡，都是往上爬的第一步' },
    { name: '白银泡', min: 400, badge: '#AFC3CF', emblem: 'twin', line: '水银般顺滑，连爆越来越稳' },
    { name: '黄金泡', min: 1000, badge: '#F0B13C', emblem: 'star', line: '金光在手，高分就在下一局' },
    { name: '铂金泡', min: 2000, badge: '#7FD8C9', emblem: 'gem', line: '铂金的含金量，全是手速' },
    { name: '钻石泡', min: 3500, badge: '#6FC3DF', emblem: 'facet', line: '又硬又闪，实力藏不住' },
    { name: '星耀泡', min: 5500, badge: '#9B7BD8', emblem: 'sparkle', line: '星光加身，指尖已封神' },
    { name: '王者泡', min: 8500, badge: '#E2574C', emblem: 'crown', line: '王者段位，全服都认识你' },
    { name: '传奇泡泡王', min: 13000, badge: '#F5C542', emblem: 'crownStar', line: '泡泡之巅，只属于传奇' }
  ],

  /** 闯关线终点：60 关收束 = 5 章 × 12 关；通关后主打无尽刷积分 */
  endgame: {
    totalLevels: 60,
    chapterSize: 12,
    chapterNames: ['初识泡泡', '色彩进阶', '连爆高手', '消除大师', '泡泡传奇']
  },

  /** 月度赛季：仅当月通关 60 关后，次月重置关卡进度回第 1 关；积分/段位永不重置 */
  season: {
    bonusScore: 50
  },

  /** 泡泡款式：统一为首页那种通透高光圆泡（带柔光光晕），不再做多款外形 */
  bubbleSkins: ['classic'],

  /** 泡泡贴纸收集上限：满了以后新贴纸自动折成积分（每张 +2 分） */
  stickerCap: 200,
  stickerToScore: 2,

  /**
   * 前 16 关编排：每关一种独特玩法，params.time 为秒。
   * 点一颗，屏幕上同色一起爆。快关要等目标够多再戳，顺序关走两轮。
   * 第 17 关起按 stages[(n-1)%16].rule 循环，难度递增。
   * 难度起点由 stageScale.startLoop 前移，并按各玩法实际耗时调过目标与时限；玩法不变。
   * 「大爆炸 / 顺序色 / 精准5击」本身已经偏紧，基础参数保持不动。
   * theme 是主题池索引，超出后循环使用。
   */
  stages: [
    { rule: 'clearColor',   name: '色彩入门', theme: 0, brief: '等珊瑚红够多再戳，一次至少6个，凑满60个', params: { color: 'red', count: 60, minPop: 6, time: 38 } },
    { rule: 'dualColor',    name: '双色挑战', theme: 1, brief: '珊瑚红和金黄分别凑满，两边分开算', params: { colors: [{ color: 'red', count: 12 }, { color: 'yellow', count: 12 }], time: 52 } },
    { rule: 'chainTimes',   name: '连爆起步', theme: 2, brief: '完成9次同色连爆，每次至少连8个', params: { times: 9, minChain: 8, time: 48 } },
    { rule: 'avoidColor',   name: '避雷指南', theme: 3, brief: '一次至少戳破7个才计数，凑满78个，紫色不能碰', params: { count: 78, minPop: 7, bomb: 'purple', time: 44 } },
    { rule: 'bigChain',     name: '大爆炸',   theme: 4, brief: '制造3次大连爆，一次至少爆9个', params: { times: 3, minSize: 9, time: 60 } },
    { rule: 'speed',        name: '极速时刻', theme: 5, brief: '限时戳破162个，同色连爆都算进去', params: { count: 162, time: 38 } },
    { rule: 'orderColor',   name: '顺序色',   theme: 6, brief: '按红→黄→蓝走两轮，每次至少3个；点错重退本轮，点红可重来', params: { order: ['red', 'yellow', 'blue'], minBurst: 3, laps: 2, time: 58 } },
    { rule: 'clearScreen',  name: '清屏',     theme: 7, brief: '这关只爆挨着的同色，不补泡，清完屏幕', params: { time: 38 } },
    { rule: 'triColor',     name: '三色盛宴', theme: 8, brief: '红、黄、蓝分别凑满12个', params: { colors: [{ color: 'red', count: 12 }, { color: 'yellow', count: 12 }, { color: 'blue', count: 12 }], time: 48 } },
    { rule: 'precise',      name: '精准5击',  theme: 9, brief: '只有5次机会，薄荷绿要凑满18个', params: { taps: 5, color: 'green', count: 18, time: 50 } },
    { rule: 'keepChain',    name: '连击不间断', theme: 0, brief: '撑满40秒，每8秒内必须再连爆至少3个', params: { window: 8, duration: 40, minChain: 3 } },
    { rule: 'avoidOrder',   name: '终极混搭', theme: 1, brief: '按红→黄→蓝走两轮，每次至少3个，紫色炸弹不能碰', params: { order: ['red', 'yellow', 'blue'], minBurst: 3, laps: 2, bomb: 'purple', time: 55 } },
    { rule: 'bigBubble',    name: '只戳大泡', theme: 2, brief: '只戳够大的珊瑚红，小的点了也不算', params: { color: 'red', count: 10, minR: 32, time: 55 } },
    { rule: 'mustChain',    name: '连爆冲锋', theme: 3, brief: '同色连爆8次，每次至少5个；落单不计次、不失败', params: { times: 8, minChain: 5, time: 45 } },
    { rule: 'switchTarget', name: '换色收集', theme: 4, brief: '先凑珊瑚红，再换天空蓝，最后薄荷绿；当前颜色会多一些', params: { colors: [{ color: 'red', count: 6 }, { color: 'blue', count: 6 }, { color: 'green', count: 6 }], time: 58 } },
    { rule: 'bombBig',      name: '避雷大连爆', theme: 5, brief: '制造3次大连爆，一次至少8个，紫色炸弹不能碰', params: { times: 3, minSize: 8, bomb: 'purple', time: 52 } }
  ],

  /** 解压关：每通关 5 关触发一次。第 12 关留给无尽解锁，其余每 5 关进乐园，随后可去贴纸墙 */
  relax: { duration: 30000, bubbleBoost: 1.3 },
  park: {
    blowDuration: 25000,
    burstDuration: 22000,
    blowMinR: 16,
    blowMaxR: 62,
    blowGrow: 0.038,
    burstMinR: 28,
    burstMaxR: 92,
    burstGrow: 0.034,
    burstShrink: 0.062,
    popDuration: 20000,
    dragDuration: 22000,
    wallCols: 10,
    wallRows: 12,
    wallMax: 120
  },
  rare: {
    interval: 6500,
    chance: 0.72,
    giftRatio: 0.4,   // 特殊泡泡中礼物泡泡占比，调低让贴纸更稀有、更有挑战
    slowMs: 1600,
    slowFactor: 0.38
  },
  rewardFxMs: 1400,

  /** 每天打开可领一次贴纸，用来拼形状、第二天再回来 */
  daily: { stickerReward: 3 },

  /** 通关第 12 关解锁无尽模式（无限戳、用皮肤、随便玩） */
  endless: { unlockAt: 12 },

  /**
   * 难度曲线：startLoop 把整体难度往前推 6 轮（96 关），玩法与顺序不变。
   * maxLoop 封顶缩放轮数：闯关线在第 36 关后难度趋平（轮次继续涨但缩放不再加码），
   * 保证后期不会难到玩不下去——终点收束在 60 关。
   */
  stageScale: { startLoop: 6, countStep: 1, timeStep: 3, timeFloor: 20, maxLoop: 9 },

  storage: {
    record: 'bubble_record_v3',    // { cleared, score, relaxPopped, stickers, wall, walls, ... }；字段向后兼容，不清零
    legacy: 'bubble_record_v1'     // 旧累计分存档，仅用于迁移皮肤选择
  },

  // 音效：柔和「啵」声 + 连击提示音，Web Audio 实时合成（无外部音频文件）
  audio: {
    enabled: true,
    volume: 0.55   // 0~1，实际播放会再乘一个较低的安全系数，避免刺耳
  },

  share: {
    title: '捏泡泡砰砰闯关，16关玩法各不同，来比比谁通关更多！',
    freshTitle: '来捏泡泡砰砰闯关，你能过几关？'
  },

  /**
   * 激励视频：失败复活、贴纸墙领贴纸、结算积分翻倍共用这一个广告位。
   * 触发点全是玩家主动点击、有实际收益，不硬塞。
   * 浏览器预览打开后会模拟看完广告，方便本地检查流程。
   */
  ads: {
    enabled: true,
    rewardedReviveId: 'adunit-6aecf8d416f1e03d',
    reviveBonusMs: 20000,
    stickerReward: 3
  },

  /** 通关弹窗「看广告 积分翻倍」出现规则：随机且不频繁，新手前 3 关不打扰，两次至少间隔 4 关 */
  doubleOffer: { chance: 0.28, minGap: 4, minLevel: 3 },

  /**
   * 微信好友排行榜（开放数据域）：上报 key 与目录。
   * enabled=false 时隐藏首页入口，等用户量起来再开；分数仍持续上报，
   * 这样开箱就有历史数据，不用重新攒。
   */
  leaderboard: { key: 'score', dir: 'openDataContext', enabled: false },

  /**
   * 微信云开发存档：按 openid 隔离，换手机 / 删小程序 / 清缓存都不丢档。
   * 在微信开发者工具开通云开发后，把 env 填成环境 ID 并设 enabled=true；
   * 未开通或断网时自动降级为本地存档，不影响游戏。
   * 云数据库集合权限建议设为「仅创建者可读写」（系统自动写 _openid）。
   */
  cloud: {
    enabled: true,
    // 留空使用 wx.cloud.DYNAMIC_CURRENT_ENV 自动绑定当前小程序开通的云环境；
    // 硬编码环境 ID 可能与开发者工具实际关联的环境不一致，导致 -501000 Env Not Exists。
    env: '',
    collection: 'player_records',
    saveIntervalMs: 1800
  }
};
