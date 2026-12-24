#!/usr/bin/env python3
"""The pieces of Greenback's rental card, Tip the Scales (src/components/looks/rental/scales.js), out of Gavin's sheet of
four engravings (Gemini, Dec 24 2026), of which the scales are the fourth: the stand, the beam, the cash, a bowl and one
iron weight, in the look's own ink on its own paper. What the outlines below enclose is paper, and hides what is behind it.

    python3 tools/scales_art.py SHEET4.png       SHEET4: the sheet, four times as large
writes public/note/scale-*.webp"""
import os, sys
import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'note'); INK, PAPER = np.array([18, 58, 43], np.float32) / 255, np.array([239, 244, 230], np.float32) / 255
K, X, Y = 2.48, 1005, 145       # the outlines are given in a view that begins at X, Y on the sheet, K of its pixels to one there
PIECES = {      # name: its box in that view, its outline, how wide it is saved
    'stand': ((218, 10, 588, 1286), [(398, 14), (408, 14), (420, 40), (416, 62), (426, 92), (440, 104), (464, 132), (464, 168), (440, 196), (426, 206), (434, 230), (430, 262), (428, 300), (430, 322), (424, 336), (452, 364), (450, 376), (434, 400), (434, 420), (430, 430), (430, 866), (440, 878), (438, 892), (452, 940), (448, 1000), (436, 1026), (440, 1040), (452, 1062), (450, 1080), (470, 1116), (520, 1136), (560, 1160), (584, 1196), (582, 1236), (540, 1262), (470, 1280), (340, 1280), (262, 1262), (224, 1234), (222, 1196), (250, 1156), (300, 1132), (340, 1112), (358, 1080), (354, 1062), (366, 1040), (372, 1026), (358, 1000), (354, 940), (370, 892), (368, 878), (376, 866), (376, 430), (374, 420), (372, 400), (354, 376), (352, 364), (380, 336), (376, 322), (380, 300), (378, 262), (374, 230), (382, 206), (366, 196), (342, 168), (342, 132), (366, 104), (382, 92), (392, 62), (386, 40)], 560),
    'beam': ((146, 220, 662, 330), [(152, 268), (160, 254), (178, 250), (194, 262), (194, 276), (240, 258), (300, 234), (340, 230), (378, 238), (430, 238), (470, 230), (510, 234), (570, 258), (614, 276), (614, 262), (630, 250), (648, 254), (656, 268), (656, 288), (642, 302), (600, 304), (550, 294), (500, 276), (462, 272), (430, 284), (404, 292), (378, 284), (346, 272), (308, 276), (258, 294), (208, 304), (166, 302), (152, 288)], 830),
    'cash': ((28, 700, 352, 932), [(74, 750), (150, 730), (218, 708), (282, 736), (284, 764), (282, 792), (342, 798), (342, 822), (338, 850), (336, 872), (310, 908), (240, 922), (150, 926), (60, 912), (48, 896), (40, 880), (44, 820), (80, 806), (74, 780)], 420),
    'bowl': ((456, 868, 796, 972), [(460, 876), (470, 892), (520, 912), (625, 926), (730, 912), (780, 892), (792, 876), (790, 900), (760, 940), (700, 962), (625, 970), (550, 962), (490, 940), (462, 900)], 480),
    'weight': ((584, 820, 666, 930), [(606, 836), (610, 828), (624, 824), (638, 828), (642, 836), (640, 846), (634, 852), (640, 862), (658, 868), (662, 878), (661, 918), (640, 926), (612, 926), (590, 918), (589, 878), (592, 868), (610, 862), (614, 852), (608, 846)], 200),
}
G = cv2.imread(sys.argv[1], cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255; A0 = np.clip((.865 - G) / (.865 - .19), 0, 1); A0 = np.where(A0 < .05, 0, A0)       # how much of every pixel is ink
for name, (box, pts, px) in PIECES.items():
    x0, y0, x1, y1 = [round((v / K + (X if i % 2 == 0 else Y)) * 4) for i, v in enumerate(box)]; A = A0[y0:y1, x0:x1]; h, w = A.shape; m = np.zeros((h, w), np.uint8)
    cv2.fillPoly(m, [np.round(np.array([((x / K + X) * 4 - x0, (y / K + Y) * 4 - y0) for x, y in pts], np.float32)).astype(np.int32)], 255, cv2.LINE_AA); al = cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), 1.2)
    W, H = px, round(px * h / w); a, al = [cv2.resize(q, (W, H), interpolation=cv2.INTER_AREA) for q in (A * al, al)]; q = np.clip(a / np.maximum(al, .02), 0, 1)[..., None]; f = f'{OUT}/scale-{name}.webp'
    Image.fromarray((np.clip(np.dstack([INK * q + PAPER * (1 - q), al]), 0, 1) * 255).round().astype(np.uint8), 'RGBA').save(f, quality=84, alpha_quality=92, method=6); print(name, (W, H), os.path.getsize(f) // 1024, 'KB')
