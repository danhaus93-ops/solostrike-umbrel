#!/usr/bin/env python3
"""The pictures of the four looks' rental cards, from Gavin's four sheets of Dec 23, 20:28 (cut out by scan/pieces/rental.py,
after making them four times as sharp): The Vault's lamps, bolt and handle, and the safe of its Strike Mesh (its door and its lock: vault_art.py), High Roller's court cards, Jade Temple's seals, Greenback's press.  rental_art.py [note]"""
import os, sys
import cv2
import numpy as np
from PIL import Image
C = '/home/claude/scan/pieces/rental/'; P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public') + '/'
def save(im, to, q=86): im.save(P + to, 'WEBP', quality=q, alpha_quality=92, method=6); print(to, im.size, os.path.getsize(P + to) // 1024, 'KB')
def cut(name): return Image.open(f'{C}cut/{name}.png').convert('RGBA')
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fit(im, w=None, h=None):
    k = min((w or 1e9) / im.width, (h or 1e9) / im.height, 1); return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k < 1 else im
def edge(im, r=9, much=1.0):
    """the last pixels before the magenta took some of it: there, brass is as red as it is further in, and no bluer"""
    a = np.asarray(im).astype(np.float32); d = cv2.distanceTransform((a[..., 3] > 140).astype(np.uint8), cv2.DIST_L2, 5); w = (1 - smooth(d, r * .45, r)) * much
    left = np.clip(a[..., 2] - a[..., 1] * .86, 0, None) * w; a[..., 2] -= left; a[..., 0] -= np.clip(a[..., 0] - a[..., 1] * 1.32, 0, None) * w
    return Image.fromarray(a.clip(0, 255).round().astype(np.uint8), 'RGBA')
def stone(im, much=.85): a = np.asarray(im).astype(np.float32); left = np.clip(np.minimum(a[..., 0], a[..., 2]) - a[..., 1], 0, None) * much; a[..., 0] -= left; a[..., 2] -= left; return Image.fromarray(a.clip(0, 255).round().astype(np.uint8), 'RGBA')
def square(im):
    m = max(im.size); s = Image.new('RGBA', (m, m)); s.paste(im, ((m - im.width) // 2, (m - im.height) // 2)); return s
def magenta():
    for n, k in (('front', dict(w=720)), ('bolt', dict(h=420)), ('handle', dict(w=420)), ('lamp', dict(w=190))):
        im = edge(cut(n), 16 if n in ('bolt', 'handle') else 11); save(fit(square(im) if n == 'lamp' else im, **k), f'vault/{dict(front="safe", bolt="latch", handle="handle", lamp="light")[n]}.webp')
    t = Image.open('/home/claude/scan/pieces/spare/vault-trolley.webp').convert('RGBA'); save(fit(t.crop(t.getbbox()), w=300), 'vault/trolley.webp', 90)      # from the nine pieces of Dec 23, 14:57 (pieces2.py)
    for n in ('jack', 'queen', 'king'): save(fit(cut(n), w=440), f'roll/{n}.webp', 84)
    save(fit(cut('ace'), h=460), 'roll/ace.webp', 84); save(fit(cut('shoe'), w=440), 'roll/shoe.webp', 84); save(fit(cut('heap'), w=680), 'roll/heap.webp', 84)
    for i in range(1, 6): save(fit(square(stone(cut(f'seal{i}'))), w=330), f'jade/seal{i}.webp', 84)
    save(fit(square(stone(cut('stone'))), w=900), 'jade/roundstone.webp', 82)
def ink():
    """ink on white: every line keeps its weight, what the lines enclose is paper"""
    G = cv2.cvtColor(cv2.imread(C + 'note4.png'), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255; H, W = G.shape; I = np.array([18, 58, 43]) / 255; paper = np.array([236, 243, 228]) / 255
    for i, (n, w, h, close, most) in enumerate((('press', 640, None, 9, .60), ('wheel', 520, None, 9, 1500), ('stamp', None, 420, 19, 10**9), ('pot', 300, None, 19, 10**9), ('stack', 420, None, 19, 10**9), ('rack', 460, None, 9, 10**9))):
        r, k = divmod(i, 3); g = G[r * H // 2:(r + 1) * H // 2, k * W // 3:(k + 1) * W // 3]; A = np.clip((.955 - g) / (.955 - .34), 0, 1); A[A < .06] = 0
        m = (cv2.GaussianBlur(A, (0, 0), 2.4) > .10).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close, close))); q, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8); keep = np.isin(lab, [j for j in range(1, q) if st[j, 4] > 1500]).astype(np.uint8); A = A * cv2.dilate(keep, np.ones((7, 7), np.uint8))
        q, lab, st, _ = cv2.connectedComponentsWithStats(1 - keep, connectivity=4); outside = lab[0, 0]; hole = np.zeros_like(keep)
        for j in range(1, q):
            if j != outside and (st[j, 1] + st[j, 3] / 2 < most * lab.shape[0] or st[j, 4] < 900 if most < 1 else st[j, 4] < most): hole[lab == j] = 1      # the press: open only between its legs
        body = cv2.erode(((keep | hole) > 0).astype(np.uint8), np.ones((7, 7), np.uint8)); body = cv2.GaussianBlur(body.astype(np.float32), (0, 0), 1.8); al = np.maximum(A, body * .98); rgb = (I * A[..., None] + paper * (al - A)[..., None]) / np.maximum(al, 1e-3)[..., None]
        ys, xs = np.where(al > .05); o = np.dstack([rgb, al])[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; save(fit(Image.fromarray((np.clip(o, 0, 1) * 255).round().astype(np.uint8), 'RGBA'), w, h), f'note/{dict(press="press", wheel="crank", stamp="stamp", pot="inkpot", stack="bundle", rack="rack")[n]}.webp', 82)
if __name__ == '__main__':
    if 'note' in sys.argv[1:]: ink()
    elif sys.argv[1:]: magenta()
    else: magenta(); ink()
