#!/usr/bin/env python3
"""The Iron Mole's pictures (src/components/mine/mole.js), out of two paintings of Gavin's (Gemini, Dec 24 2026):
the rock with the cave under it, and a sheet of pieces on magenta. SRC has rock.jpg as it came and keyed.png, the
sheet four times as large with the magenta taken off.

    python3 tools/mole_art.py SRC          writes public/mine/mole-*.webp

The screw is painted once and turned here: seen from the side, a thread that turns is the same thread a little
further along the cone. So every row of a turn is taken from where the thread is that much further along, drawn as
wide as the cone is there; sixteen of these make one thread go round, and the seventeenth would be the first again."""
import os, sys
import cv2
import numpy as np
from PIL import Image

SRC, OUT, S = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'mine'), 4
sheet = cv2.imread(f'{SRC}/keyed.png', cv2.IMREAD_UNCHANGED).astype(np.float32) / 255

# what is left of the ground's pink on thin rods and dark edges
pink = np.clip(np.minimum(sheet[..., 0], sheet[..., 2]) - sheet[..., 1], 0, 1)
sheet[..., 0] -= pink * 1.05; sheet[..., 2] -= pink * 0.55; sheet = np.clip(sheet, 0, 1)


def cut(x0, y0, x1, y1): return sheet[round(y0 * S):round(y1 * S), round(x0 * S):round(x1 * S)].copy()
def fit(im, w, h=None):
    h = h or round(w * im.shape[0] / im.shape[1]); p = im.copy(); p[..., :3] *= p[..., 3:]; r = cv2.resize(p, (w, h), interpolation=cv2.INTER_AREA); a = r[..., 3:]; r[..., :3] = np.where(a > 0.004, r[..., :3] / np.maximum(a, 0.004), 0); return np.clip(r, 0, 1)
def save(im, name, q=84):
    a = (np.clip(im, 0, 1) * 255).round().astype(np.uint8); Image.fromarray(cv2.cvtColor(a, cv2.COLOR_BGRA2RGBA if a.shape[2] == 4 else cv2.COLOR_BGR2RGB)).save(f'{OUT}/mole-{name}.webp', quality=q, method=6); print(name, a.shape[1::-1], os.path.getsize(f'{OUT}/mole-{name}.webp'))


# the engine, down to the ring; the ring is the screw's. Its smoke is the app's, and the porthole in its boiler,
# with the fire behind it, is put in here
eng = cut(98, 51, 310, 380); H, W = eng.shape[:2]; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); d = np.hypot(xx - (196 - 98) * S, yy - (226 - 51) * S) / S
def over(im, rgb, a): a = np.clip(a, 0, 1)[..., None]; im[..., :3] = im[..., :3] * (1 - a) + np.array(rgb[::-1], np.float32) * a
light = np.clip(0.5 - ((xx / S - 98) + (yy / S - 175)) / 34, 0, 1)
over(eng, (.10, .05, .02), np.clip(15.6 - d, 0, 1)); over(eng, (.55, .36, .13), np.clip(14.2 - d, 0, 1)); over(eng, (1., .86, .52), np.clip(14.2 - d, 0, 1) * light ** 1.6); over(eng, (.10, .05, .02), np.clip(10.6 - d, 0, 1))
over(eng, (.86, .30, .06), np.clip(9.6 - d, 0, 1)); over(eng, (1., .72, .22), np.clip(1 - np.hypot(xx / S - 98, yy / S - 178) / 8.5, 0, 1) * np.clip(9.6 - d, 0, 1) * 1.3); over(eng, (1., .97, .80), np.clip(1 - np.hypot(xx / S - 98, yy / S - 180) / 4.5, 0, 1))
for q in range(8):
    b = np.hypot(xx / S - 98 - 12.5 * np.cos(q * np.pi / 4 + .39), yy / S - 175 - 12.5 * np.sin(q * np.pi / 4 + .39)); over(eng, (.16, .08, .02), np.clip(1.9 - b, 0, 1)); over(eng, (1., .87, .55), np.clip(1.2 - b, 0, 1))
save(fit(eng, 250), 'engine')

# the screw under its ring, turned
X0, Y0, X1, Y1 = 450, 45, 703, 447; sc = cut(X0, Y0, X1, Y1); h, w = sc.shape[:2]; a = sc[..., 3] > 0.5; ys = np.arange(h, dtype=np.float32); X = np.arange(w, dtype=np.float32)[None, :]
ring = (146 - Y0) * S; lo = np.array([np.argmax(r) if r.any() else 0 for r in a], float); point = np.where(a.any(1))[0][-1]
k = np.polyfit(ys[ring:point - 8], lo[ring:point - 8], 1); d = np.convolve(np.polyval(k, ys) - lo, np.ones(17) / 17, 'same'); tips = []      # where the thread stands out on the left
for y in range(ring, point - 24):
    if d[y] > 3 and d[y] == d[max(ring, y - 60):y + 61].max() and (not tips or y - tips[-1] > 60): tips.append(y)
print('threads at', [round(t / S + Y0) for t in tips], 'point', point / S + Y0); T = np.array(tips, float); assert len(T) == 7
K = np.concatenate([[T[0] - 2 * 46 * S, T[0] - 46 * S], T, [T[-1] + 31 * S, T[-1] + 60 * S]]); V = np.arange(len(K)) - 2.0; th = np.interp(ys, K, V)
mid = (576.5 - X0) * S; R = np.maximum((point + 3 - ys) * 0.205, 0.6)      # the cone inside the thread
pre = sc.copy(); pre[..., :3] *= pre[..., 3:]
# the way it goes into the ring: an arc, dark along its edge
u = np.clip((X[0] - mid) / (107 * S), -1, 1); arc = (120 - Y0 + 21 * (1 - np.sqrt(1 - u * u))) * S; below = np.clip(ys[:, None] - arc[None, :], 0, None)
# the ring by itself, its underside whole behind the screw
under = np.zeros_like(sc); e = np.hypot((X - mid) / (115.5 * S), (ys[:, None] - (111 - Y0) * S) / (35 * S)); q = np.clip((1 - e) * 60, 0, 1) * (ys[:, None] > (100 - Y0) * S); under[..., :3] = np.array([.13, .19, .27], np.float32); rim = np.clip(1 - np.abs(e - 0.985) * 60, 0, 1); under[..., :3] *= (1 - .85 * rim)[..., None]; under[..., 3] = q
keep = np.clip(1 - below / 3, 0, 1); side = (np.abs(X - mid) > 101.5 * S) & (ys[:, None] < (134 - Y0) * S); keep = np.where(side, 1, keep); top = pre * keep[..., None].astype(np.float32); base = under.copy(); base[..., :3] *= base[..., 3:]; base = top + base * (1 - top[..., 3:])
N, turns = 16, []
for n in range(N):
    f = th + n / N; f = np.where(f > 7.55, f - 1, f)
    def row(f): y2 = np.interp(f, V, K).astype(np.float32); r2 = np.maximum((point + 3 - y2) * 0.205, 0.6); return np.clip(cv2.remap(pre, (mid + (X - mid) * (r2 / R)[:, None]).astype(np.float32), np.repeat(y2[:, None], w, 1), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT), 0, 1)
    # under its last thread comes the one before it again, smaller: a new one grows out of the point
    q = np.clip((f - 6.42) / 0.26, 0, 1)[:, None, None].astype(np.float32); g = row(f) * (1 - q) + row(f - 1) * q
    g *= np.clip(below / 3, 0, 1)[..., None].astype(np.float32); g[..., :3] *= (0.30 + 0.70 * np.clip(below / (13 * S), 0, 1) ** 0.7)[..., None].astype(np.float32); g = g + base * (1 - g[..., 3:]); g[..., :3] = np.where(g[..., 3:] > .004, g[..., :3] / np.maximum(g[..., 3:], .004), 0); turns.append(fit(g, 212))
save(np.hstack(turns), 'screw', 82)

# one bay of the frame: the beam with its braces, and under it a piece of girders and pipes that goes on for ever
fr = cut(806, 96, 1088, 330); save(fit(fr, 320), 'frame')
save(fit(cut(102, 501, 302, 825), 84), 'lamp'); save(fit(cut(476, 486, 676, 825), 96), 'pail')
def square(im, n): h, w = im.shape[:2]; m = max(h, w); q = np.zeros((m, m, 4), np.float32); q[(m - h) // 2:(m - h) // 2 + h, (m - w) // 2:(m - w) // 2 + w] = im; return fit(q, n, n)
save(np.hstack([square(cut(*b), 72) for b in ((796, 531, 949, 674), (961, 539, 1094, 659), (799, 690, 936, 812), (951, 674, 1099, 816))]), 'chunks')
save(cv2.imread(f'{SRC}/rock.jpg').astype(np.float32) / 255, 'rock', 80)
if len(sys.argv) > 2:
    b = np.hstack(turns[:8]); b2 = np.hstack(turns[8:]); b = np.vstack([b, b2]); g = b[..., :3] * b[..., 3:] + np.array([.18, .2, .16]) * (1 - b[..., 3:]); cv2.imwrite(sys.argv[2], (g * 255).astype(np.uint8), [1, 90])
