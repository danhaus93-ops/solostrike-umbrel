#!/usr/bin/env python3
"""The Vault's round vault (src/components/looks/rental/roundvault.js), out of two paintings of Gavin's (Gemini,
Dec 24 2026, 12:24): the marble wall with the open doorway, and a sheet of three pieces on magenta, the door, its
hinge and a bolt.

    python3 tools/vault_art.py SRC          writes public/vault/{doorway,door,column,arms,rod}.webp

SRC has wall4.png and the pieces door4, hinge4 and bolt4.png, four times as large as they came and with the magenta
taken off. The numbers are pixels of the paintings themselves. The door and the doorway were measured by fitting
circles to them: the door is 324 round (397.3, 377.8), the doorway's frame 411 round (511.2, 512.3)."""
import os, sys
import cv2
import numpy as np
from PIL import Image

SRC, OUT, S = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'vault'), 4


def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def load(n): return cv2.imread(f'{SRC}/{n}4.png', cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
def fit(im, w, h=None):
    h = h or round(w * im.shape[0] / im.shape[1])
    if im.shape[2] == 3: return cv2.resize(im, (w, h), interpolation=cv2.INTER_AREA)
    p = im.copy(); p[..., :3] *= p[..., 3:]; r = cv2.resize(p, (w, h), interpolation=cv2.INTER_AREA); a = r[..., 3:]; r[..., :3] = np.where(a > 0.004, r[..., :3] / np.maximum(a, 0.004), 0); return np.clip(r, 0, 1)
def save(im, name, q):
    a = (np.clip(im, 0, 1) * 255).round().astype(np.uint8); Image.fromarray(cv2.cvtColor(a, cv2.COLOR_BGRA2RGBA if a.shape[2] == 4 else cv2.COLOR_BGR2RGB)).save(f'{OUT}/{name}.webp', quality=q, method=6); print(name, a.shape[1::-1], os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
def clean(im, r=2.2):
    """the last pixels before the magenta kept a little of it: steel and brass are never more red and blue than green there"""
    d = cv2.distanceTransform((im[..., 3] > .55).astype(np.uint8), cv2.DIST_L2, 5) / S; w = 1 - smooth(d, r * .5, r); left = np.clip(np.minimum(im[..., 0] * 1.02, im[..., 2]) - im[..., 1], 0, 1) * w
    im[..., 0] -= left; im[..., 2] -= left; return np.clip(im, 0, 1)


# the door, cut round: its edge is the picture's
door = clean(load('door')); cx, cy, R = (397.32 - 66) * S, (377.84 - 47) * S, 323.4 * S
M = np.float32([[1, 0, R - cx], [0, 1, R - cy]]); door = cv2.warpAffine(door, M, (round(2 * R), round(2 * R)), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
yy, xx = np.mgrid[0:door.shape[0], 0:door.shape[1]].astype(np.float32); r = np.hypot(xx - R + .5, yy - R + .5); door[..., 3] = np.clip(R - r, 0, 1)
save(fit(door, 780), 'door', 88)

# the hinge: the column stands on the frame, the arms go with the door
hinge = clean(load('hinge')); at = lambda im, x0, y0, x1, y1, ox, oy: im[round((y0 - oy) * S):round((y1 - oy) * S), round((x0 - ox) * S):round((x1 - ox) * S)].copy()
save(fit(at(hinge, 1070, 56, 1188, 528, 848, 50), 118), 'column', 90)
arms = at(hinge, 854, 56, 1086, 528, 848, 50); save(fit(arms, 232), 'arms', 90)

# a length of the bolt, without its collar and its round end
bolt = clean(load('bolt')); save(fit(at(bolt, 812, 590, 972, 686, 752, 574), 107), 'rod', 90)

# the wall
wall = load('wall')[..., :3]; save(fit(wall, 1280), 'doorway', 84)

# the lock of Dec 23, whose outermost ring was brass with the same zigzag as the ring now round it on the door: that
# one in steel, and the next one, which was steel, in brass, so that every ring stands out from its neighbour
lock = cv2.imread('/home/claude/scan/pieces/rental/cut/lock.png', cv2.IMREAD_UNCHANGED).astype(np.float32) / 255; m = max(lock.shape[:2]); q = np.zeros((m, m, 4), np.float32); y0, x0 = (m - lock.shape[0]) // 2, (m - lock.shape[1]) // 2; q[y0:y0 + lock.shape[0], x0:x0 + lock.shape[1]] = lock; lock = fit(q, 760)
yy, xx = np.mgrid[0:760, 0:760].astype(np.float32); r = np.hypot(xx - 379.5, yy - 379.5) / 380; lum = lock[..., :3] @ np.array([.114, .587, .299], np.float32)
def ramp(l, stops): xs = [s[0] for s in stops]; return np.dstack([np.interp(l, xs, [s[1][2 - k] / 255 for s in stops]) for k in range(3)]).astype(np.float32)
steel = ramp(lum, ((0, (10, 11, 12)), (.25, (58, 61, 63)), (.45, (122, 126, 128)), (.65, (178, 182, 183)), (1, (246, 249, 250)))); brass = ramp(lum, ((0, (14, 9, 4)), (.3, (74, 53, 27)), (.5, (134, 101, 55)), (.72, (190, 151, 92)), (.9, (236, 205, 148)), (1, (255, 240, 205))))
ring = lambda a, b: (smooth(r, b - .004, b + .004) * (1 - smooth(r, a - .004, a + .004)))[..., None]
c = lock[..., :3]; c = c + (steel - c) * ring(1.02, .790); c = c + (brass - c) * ring(.790, .605); lock[..., :3] = c; save(lock, 'lock', 86)
