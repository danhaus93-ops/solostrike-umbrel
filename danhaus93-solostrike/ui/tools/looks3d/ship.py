#!/usr/bin/env python3
"""The Vault's airship turning, in one sheet: ui/public/vault/ship.webp"""
import os, sys, numpy as np, cv2
from PIL import Image
sys.path.insert(0, '/home/claude/scan/ship3d2')
from shoot import frames
PUB = '/home/claude/ls-cashlooks/danhaus93-solostrike/ui/public/vault/ship.webp'; STEP, COLS, CW, CH = 3, 8, 224, 120
RW, RH = 1120, 600; fr, hubs, errs = frames(list(range(-90, 91, STEP)), RW, RH); cells = []; box = [1e9, 1e9, -1, -1]
for f in fr:
    a = np.asarray(f).astype(np.float32); ys, xs = np.where(a[..., 3] > 8); box = [min(box[0], xs.min()), min(box[1], ys.min()), max(box[2], xs.max()), max(box[3], ys.max())]
print('box', box, 'of', RW, RH)
half = max(RW / 2 - box[0], box[2] - RW / 2) + 8; k = CW / (2 * half); hh = CH / k / 2; mid = (box[1] + box[3]) / 2; print('scale', round(k, 4), 'height in the cell', (box[3] - box[1]) * k)
for f in fr:
    a = np.asarray(f).astype(np.float32); pm = np.dstack([a[..., :3] * a[..., 3:] / 255, a[..., 3]]); y0 = int(round(mid - hh)); crop = np.zeros((int(round(2 * hh)), int(round(2 * half)), 4), np.float32)
    sy, ey = max(0, y0), min(RH, y0 + crop.shape[0]); x0 = int(round(RW / 2 - half)); sx, ex = max(0, x0), min(RW, x0 + crop.shape[1]); crop[sy - y0:ey - y0, sx - x0:ex - x0] = pm[sy:ey, sx:ex]
    al = crop[..., 3] / 255; w = 1.0 / k; d = cv2.dilate(al, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(2 * w) | 1, int(2 * w) | 1))); d = cv2.GaussianBlur(d, (0, 0), .5 / k) * .7; ink = np.array([4., 14., 9.]); out = np.empty_like(crop); out[..., :3] = crop[..., :3] + ink * (d * (1 - al))[..., None]; out[..., 3] = (al + d * (1 - al)) * 255
    o = cv2.resize(out, (CW, CH), interpolation=cv2.INTER_AREA); A = np.clip(o[..., 3:] / 255, 0, 1); p = np.clip(o[..., :3], 0, None); p = np.clip(p + .45 * (p - cv2.GaussianBlur(p, (0, 0), .8)), 0, 255 * A); cells.append((np.clip(p / np.maximum(A, 1e-3), 0, 255), A))
rows = -(-len(cells) // COLS); S = np.zeros((rows * CH, COLS * CW, 4), np.float32)
for n, (c, al) in enumerate(cells): y, x = n // COLS * CH, n % COLS * CW; S[y:y + CH, x:x + CW, :3] = c; S[y:y + CH, x:x + CW, 3:] = al * 255
S[..., :3] *= S[..., 3:] > 0; im = Image.fromarray(S.clip(0, 255).round().astype(np.uint8), 'RGBA'); im.save(PUB, quality=82, method=6, alpha_quality=88); print(im.size, os.path.getsize(PUB) // 1024, 'KB')
t = Image.new('RGB', im.size, (18, 34, 27)); t.paste(im, (0, 0), im); t.crop((0, CH * 3, CW * 8, CH * 7)).save('/tmp/steam/looks/ship.png')
