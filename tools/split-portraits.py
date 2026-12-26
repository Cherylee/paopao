# -*- coding: utf-8 -*-
"""
把 4 张九宫格/横排源图切成 30 张独立圆形头像。
源图顺序与 config.js 卡池顺序一致：
  源图1 (3x3) -> 卡  0-8   (普通前9)
  源图2 (3x3) -> 卡  9-17  (普通后9)
  源图3 (3x3) -> 卡 18-26  (稀有9)
  源图4 (1x3) -> 卡 27-29  (史诗3)
输出 assets/avatars/<id>.webp，160x160，圆形外透明。
"""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 原始九宫格大图放在项目外备份（避免撑爆微信 4MB 源码包），需要重切时从此处读取
RAW = os.path.join(os.path.dirname(ROOT), '捏泡泡_素材备份', 'portraits_raw')
OUT = os.path.join(ROOT, 'assets', 'avatars')
os.makedirs(OUT, exist_ok=True)

SRC = [
    'A_clean_3_by_3_grid_of_9_separ_2026-12-14T03-10-12.png',
    'A_clean_3_by_3_grid_of_9_separ_2026-12-14T03-11-21.png',
    'A_clean_3_by_3_grid_of_9_separ_2026-12-14T03-12-03.png',
    'A_clean_1_by_3_row_of_3_separa_2026-12-14T03-14-16.png',
]

# 与 config.js cards 顺序一一对应
IDS = [
    'huamulan', 'libai', 'sushi', 'yuefei', 'zhugeliang', 'kongzi', 'simaguang', 'caochong', 'wangxizhi',
    'huatuo', 'zhangheng', 'bisheng', 'cailun', 'xuxiake', 'julifuren', 'niudun', 'aidisheng', 'beiduofen',
    'wentiangxiang', 'simaqian', 'zhenghe', 'zhangqian', 'lishizhen', 'zuchongzhi', 'zhantianyou', 'aikesitan', 'hailunkailer',
    'qianxuesen', 'yuanlongping', 'tuyouyou',
]
assert len(IDS) == 30

SIZE = 160  # 输出头像边长
mask = Image.new('L', (SIZE * 4, SIZE * 4), 0)
ImageDraw.Draw(mask).ellipse((2, 2, SIZE * 4 - 3, SIZE * 4 - 3), fill=255)
mask = mask.resize((SIZE, SIZE), Image.LANCZOS)

idx = 0
for s, name in enumerate(SRC):
    im = Image.open(os.path.join(RAW, name)).convert('RGBA')
    w, h = im.size
    cols = 3
    rows = 1 if s == 3 else 3
    cw = w / cols
    ch = h / rows
    for r in range(rows):
        for c in range(cols):
            if idx >= len(IDS):
                break
            # 每个 cell 取中间正方形（圆的直径区域），略微内缩避开相邻圆
            left = int(c * cw)
            top = int(r * ch)
            cell = im.crop((left, top, int(left + cw), int(top + ch)))
            cw2, ch2 = cell.size
            side = min(cw2, ch2)
            # 圆约占 cell 的 86%，从中心裁一个正方形
            crop_side = int(side * 0.86)
            x0 = (cw2 - crop_side) // 2
            y0 = (ch2 - crop_side) // 2
            circle = cell.crop((x0, y0, x0 + crop_side, y0 + crop_side))
            circle = circle.resize((SIZE, SIZE), Image.LANCZOS)
            circle.putalpha(mask)
            out = os.path.join(OUT, IDS[idx] + '.webp')
            circle.save(out, 'WEBP', quality=86, method=6)
            idx += 1

print('生成头像', idx, '张 ->', OUT)
total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith('.webp'))
print('总体积 %.1f KB' % (total / 1024))
