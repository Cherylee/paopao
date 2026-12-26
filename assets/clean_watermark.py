import cv2, glob, os

base = os.path.dirname(os.path.abspath(__file__))
srcs = [p for p in glob.glob(os.path.join(base, '*.png')) if '头像图标' in os.path.basename(p)]
if not srcs:
    raise SystemExit('source image not found')
src = srcs[0]
import numpy as np
img = cv2.imdecode(np.fromfile(src, dtype=np.uint8), cv2.IMREAD_COLOR)
h, w = img.shape[:2]
print('source size:', w, 'x', h)

# 水印位于右下角纯背景区，用矩形掩码覆盖后修复
mask = np.zeros((h, w), dtype='uint8')
x0, y0 = int(w * 0.86), int(h * 0.92)
cv2.rectangle(mask, (x0, y0), (w - 4, h - 4), 255, -1)

out = cv2.inpaint(img, mask, 15, cv2.INPAINT_TELEA)

# 后台建议 144x144，直接输出合规尺寸
avatar = cv2.resize(out, (144, 144), interpolation=cv2.INTER_AREA)
dst = os.path.join(base, 'avatar.png')
cv2.imwrite(dst, avatar)
print('saved:', dst, os.path.getsize(dst), 'bytes')

# 大图版本备用
cv2.imwrite(os.path.join(base, 'avatar_hd.png'), out)
print('hd saved')
