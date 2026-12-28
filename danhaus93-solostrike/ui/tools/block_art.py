#!/usr/bin/env python3
"""Break the Block's pictures (src/components/block/scene.js), out of three paintings of Gavin's (Gemini, Dec 27 2026): a sheet
of pieces on magenta (the block whole, open with bills, its pedestal, eight chunks), the block open with coins, and the cavern.
SRC has cavern.jpg as it came, and pieces.npz and coins.npz: the two sheets with the magenta taken off (c: the colors, al: how much).

    python3 tools/block_art.py SRC          writes public/block/*.webp

All of them are green, as he painted them; a theme's own color is put on in the app. The pickaxe is High Roller's with its gold
turned to steel."""
import json, os, sys
import cv2
import numpy as np
from PIL import Image

SRC, PUBLIC = sys.argv[1].rstrip('/') + '/', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public') + '/'
OUT = PUBLIC + 'block/'
z = np.load(SRC + 'pieces.npz'); c, al = z['c'].astype(np.float32), z['al'].astype(np.float32); pm = np.dstack([c * al[..., None], al * 255]); w = np.load(SRC + 'coins.npz'); wm = np.dstack([w['c'] * w['al'][..., None], w['al'] * 255]).astype(np.float32)
def big(p, size, crisp=.55):      # larger, with its edges kept clean
    o = cv2.resize(p, size, interpolation=cv2.INTER_LANCZOS4 if size[0] > p.shape[1] else cv2.INTER_AREA); a = np.clip(o[..., 3:], 0, 255); q = np.clip(o[..., :3], 0, a); s = max(.8, size[0] / p.shape[1] * .75)
    q = np.clip(q + crisp * (q - cv2.GaussianBlur(q, (0, 0), s)), 0, a); a2 = np.clip((a - 255 * .5) * 1.25 + 255 * .5, 0, 255); q = np.where(a > 1, q * a2 / np.maximum(a, 1), 0); return np.dstack([q, a2[..., 0]])
def save(p, name, q=84):
    a = p[..., 3:] / 255; rgb = np.where(a > .003, p[..., :3] / np.maximum(a, .003), 0); im = Image.fromarray(np.dstack([rgb, p[..., 3:]]).clip(0, 255).round().astype(np.uint8), 'RGBA'); im.save(OUT + name + '.webp', quality=q, alpha_quality=92, method=6); print(name, im.size, os.path.getsize(OUT + name + '.webp') // 1024, 'KB'); return im
def box(p, x, y, W, H): return p[y:y + H, x:x + W]
K = 2; save(big(box(pm, 162, 51, 394, 383), (788, 766)), 'cube'); save(big(box(pm, 782, 51, 403, 382), (806, 764)), 'bills'); save(big(box(wm, 180, 203, 668, 632), (806, 763)), 'coins')
ped = box(pm, 148, 483, 421, 229); save(big(ped, (842, 458)), 'stand')
F = np.array([(140,600),(178,585),(200,592),(222,605),(224,590),(231,577),(243,555),(252,551),(286,559),(287,572),(281,581),(293,585),(293,592),(300,594),(340,598),(375,598),(410,595),(438,589),(437,583),(447,581),(443,562),(449,554),(473,549),(482,551),(499,574),(507,583),(510,600),(540,585),(545,590),(575,640),(575,720),(140,720)], np.float32) - [148, 483]
m = np.zeros((229 * 4, 421 * 4), np.uint8); cv2.fillPoly(m, [np.round(F * 4).astype(np.int32)], 255, cv2.LINE_AA); m = cv2.resize(m, (842, 458), interpolation=cv2.INTER_AREA).astype(np.float32)[..., None] / 255; fr = big(ped, (842, 458)) * m; y0 = int(np.where(fr[..., 3].max(1) > 8)[0][0]); save(fr[y0:], 'front'); print('front begins at', y0 / 2, 'of the pedestal')
B = [[641, 444, 176, 169], [842, 466, 141, 135], [1008, 478, 119, 128], [741, 613, 119, 94], [1152, 500, 105, 106], [896, 625, 97, 81], [1032, 634, 68, 68], [1138, 652, 54, 49]]; S = np.zeros((128, 128 * 8, 4), np.float32)
for i, (x, y, W, H) in enumerate(B): k = 122 / max(W, H); f = big(box(pm, x, y, W, H), (round(W * k), round(H * k))); a, b = (128 - f.shape[0]) // 2, (128 - f.shape[1]) // 2; S[a:a + f.shape[0], i * 128 + b:i * 128 + b + f.shape[1]] = f
save(S, 'chunks')
im = Image.open(SRC + 'cavern.jpg').convert('RGB'); im.save(OUT + 'cavern.webp', quality=82, method=6); print('cavern', im.size, os.path.getsize(OUT + 'cavern.webp') // 1024, 'KB')
# the pickaxe: High Roller's, its gold turned to steel
p = np.asarray(Image.open(PUBLIC + 'roll/pick.webp').convert('RGBA')).astype(np.float32); H, W = p.shape[:2]; l = p[..., :3] @ np.array([.3, .59, .11], np.float32); head = (np.arange(H)[:, None] < H * .285).astype(np.float32); head = cv2.GaussianBlur(np.repeat(head, W, 1), (0, 0), 1.2)[..., None]
t = np.clip((l - 40) / 175, 0, 1)[..., None]; steel = np.array([34, 38, 44], np.float32) * (1 - t) + np.array([226, 232, 236], np.float32) * t; rgb = p[..., :3] * (1 - head) + steel * head; a = p[..., 3:]; ink = cv2.dilate(a[..., 0], cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))); ink = cv2.GaussianBlur(ink, (0, 0), .8); A = a / 255; o = np.dstack([rgb * A + np.array([12, 14, 16]) * (ink[..., None] / 255) * (1 - A), np.maximum(ink, a[..., 0])]); save(o, 'pick')
