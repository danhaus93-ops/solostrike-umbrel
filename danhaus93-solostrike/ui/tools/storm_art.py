#!/usr/bin/env python3
"""The pictures of Steampunk's rental card on LoneStrike Cash, Make It Rain (it was Eye of the Storm), from Gavin's of Dec 24, 07:50 and 07:52
(the pieces cut out by scan/pieces/storm/cut.py, after making them four times as sharp): Tesla's tower, its laboratory, one of
the five lamps, the valley and the storm from above.  storm_art.py [tower lab lamp valley storm]"""
import os, sys
import cv2
import numpy as np
from PIL import Image
C = '/home/claude/scan/pieces/storm/'; P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'steam') + '/'
def save(im, to, q=84): im.save(P + to, 'WEBP', quality=q, alpha_quality=90, method=6); print(to, im.size, os.path.getsize(P + to) // 1024, 'KB')
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def arr(im): return np.asarray(im).astype(np.float32) / 255
def pic(a): return Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8), 'RGBA' if a.shape[2] == 4 else 'RGB')
def cut(name): return Image.open(f'{C}cut/{name}.png').convert('RGBA')
def fit(im, w=None, h=None): k = min((w or 1e9) / im.width, (h or 1e9) / im.height, 1); return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
LUM = np.array([.299, .587, .114], np.float32)

def night(a, much=.42, tint=(.62, .92, .86)):
    """painted in daylight, standing in a storm at night: darker, cooler, its light kept"""
    l = (a[..., :3] @ LUM)[..., None]; c = a[..., :3] * (1 - much) + a[..., :3] * np.array(tint, np.float32) * l * much * 1.15; a = a.copy(); a[..., :3] = c; return a

def tower(): save(fit(pic(night(arr(cut('tower')), .30)), h=700), 'storm-tower.webp', 82)

def lab():
    """on top the laboratory; below it, in the same place, its window panes with the light on"""
    a = arr(fit(cut('lab'), w=520)); H, W = a.shape[:2]; c = a[..., :3]; l = c @ LUM
    pane = (c[..., 2] > c[..., 0] * .98) & (l < .55); yy, xx = np.mgrid[0:H, 0:W]; box = np.zeros((H, W), bool)
    for x in (147, 328, 510, 693, 874): box |= (np.abs(xx / W * 1000 - x + 13) < 41) & (yy / H > .60) & (yy / H < .885)
    m = cv2.GaussianBlur((pane & box).astype(np.float32), (0, 0), .6); print('panes', int((pane & box).sum()))
    up = (yy / H - .60) / .285; light = np.stack([.72 + .28 * (1 - up), .98 - .04 * up, .80 - .06 * up], -1); on = np.dstack([light, m]).astype(np.float32)
    save(pic(np.vstack([night(a, .62), on])), 'storm-lab.webp', 84)

def lamp():
    """left the lamp switched off, its glass dark and clear; right the same bulb, lit; the post is shorter than painted, so that the bulb is larger"""
    im = arr(cut('lamp')); a = np.vstack([im[:790], im[960:]]); a = arr(fit(pic(a), h=440)); H, W = a.shape[:2]; k = H / (1361 - 170)
    yy, xx = np.mgrid[0:H, 0:W]; b0 = 497 * k; glass = 1 - smooth(yy.astype(np.float32), b0 - 1, b0 + 2); l = a[..., :3] @ LUM
    line = 1 - smooth(l, .34, .66); hot = smooth(l, .93, .985)                       # its outline and the filament; the reflections
    off = night(a, .34); body = np.stack([.10 + .16 * l, .22 + .22 * l, .19 + .20 * l], -1) * (1 - line[..., None]) + np.array([.16, .13, .08]) * line[..., None]; body = body * (1 - hot[..., None]) + np.array([.86, .98, .94]) * hot[..., None]
    al = np.clip(.36 + .60 * line + .5 * hot, 0, 1); g = glass[..., None]; off[..., :3] = off[..., :3] * (1 - g) + body * g; off[..., 3] = a[..., 3] * (1 - glass) + a[..., 3] * al * glass
    # lit: white in the middle, mint towards the rim
    cx, cy = W * .47, 250 * k; d = np.hypot((xx - cx) / (190 * k), (yy - cy) / (235 * k)); t = smooth(d, .10, .92)[..., None]; on = np.array([1., 1., .97]) * (1 - t) + np.array([.20, .88, .60]) * t; on = on * (1 - .62 * line[..., None] * smooth(d, .45, .9)[..., None]); lit = np.dstack([on, a[..., 3] * glass]).astype(np.float32)
    save(pic(np.hstack([off, lit])), 'storm-lamp.webp', 88); print('lamp', W, H, 'bulb', round(b0), 'middle', round(cx), round(cy))

def valley():
    a = arr(Image.open(C + 'valley.jpg').convert('RGB')); a = a[14:1010, 12:1012]; h, w = a.shape[:2]; yy = np.linspace(0, 1, h)[:, None, None]
    # greener, as the theme; the meadow less brown
    l = (a @ LUM)[..., None]; g = np.concatenate([l * .74, l * 1.10, l * .96], -1); a = a * .60 + g * .40; low = smooth(yy, .72, .80); a = a * (1 - low) + (a * .45 + np.concatenate([l * .62, l * 1.02, l * .74], -1) * .55) * low
    save(Image.fromarray((np.clip(a, 0, 1) * 255).round().astype(np.uint8)).resize((900, round(900 * h / w)), Image.LANCZOS), 'storm-valley.webp', 80)

def storm():
    """off its black: how much of it is cloud says how solid it is; round, and fading out before its edge"""
    a = arr(Image.open(C + 'above.jpg').convert('RGB')); h, w = a.shape[:2]; cx, cy = 516, 514; yy, xx = np.mgrid[0:h, 0:w]; r = np.hypot(xx - cx, yy - cy) / 500; l = a.max(-1)
    al = np.clip(.30 + 1.9 * cv2.GaussianBlur(l, (0, 0), 3), 0, 1) * (1 - smooth(r, .66, .985)); c = np.clip(a / np.maximum(al, .35)[..., None] * .92, 0, 1); o = np.dstack([c, al]).astype(np.float32); R = 500
    p = np.zeros((2 * R, 2 * R, 4), np.float32); y0, x0 = cy - R, cx - R; p[max(0, -y0):, max(0, -x0):] = 0; ya, xa = max(0, y0), max(0, x0); yb, xb = min(h, cy + R), min(w, cx + R); p[ya - y0:yb - y0, xa - x0:xb - x0] = o[ya:yb, xa:xb]; save(pic(p).resize((720, 720), Image.LANCZOS), 'storm-ring.webp', 68)

if __name__ == '__main__':
    for n in sys.argv[1:] or ['tower', 'lab', 'lamp', 'valley', 'storm']: globals()[n]()
