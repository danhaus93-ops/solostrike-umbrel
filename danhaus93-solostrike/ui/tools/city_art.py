#!/usr/bin/env python3
"""The places the lightning strikes in The Vault and in High Roller (src/components/looks/strikes.js), out of one sheet
of Gavin's for each (Gemini, Dec 24 2026, 13:04): a bank's tower, or a casino, and a row of lower buildings, at night
with their windows lit. Here they get their other half, the same picture with the lights out, so that the two lie on
each other exactly; and the lit one is lit a little more than it was painted.

    python3 tools/city_art.py SRC          SRC: folder with bankcity4.png and palace4.png, the sheets four times as large

writes public/{vault,roll}/tower.webp (lights out | lit) and street.webp (lights out over lit), and prints the numbers
strikes.js needs. Boxes and masts below are pixels of the sheets as they came, 1344 by 756."""
import os, sys
import cv2
import numpy as np
from PIL import Image
sys.path.insert(0, '/home/claude/scan/pieces')
from key4 import key

SRC, S = sys.argv[1], 4
SHEETS = {
    'vault': dict(sheet='bankcity', night=(.34, .46, .43), tower=(94, 38, 418, 717), mast=(256, 40), street=(554, 332, 1251, 717), cuts=(554, 670, 787, 904, 1020, 1134, 1251), masts=((612, 334), (729, 428), (846, 346), (962, 444), (1077, 343), (1192, 441)), glow=1.55, gold=(1., .80, .42)),
    'roll': dict(sheet='palace', night=(.25, .33, .31), tower=(37, 24, 600, 730), mast=(319, 26), street=(641, 409, 1304, 730), cuts=(641, 790, 917, 1053, 1171, 1304), masts=((716, 411), (853, 515), (984, 488), (1111, 446), (1236, 523)), glow=1.12)}


def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fit(im, w, h):
    p = im.copy(); p[..., :3] *= p[..., 3:]; r = cv2.resize(p, (w, h), interpolation=cv2.INTER_AREA); a = r[..., 3:]; r[..., :3] = np.where(a > .004, r[..., :3] / np.maximum(a, .004), 0); return np.clip(r, 0, 1)
def lamps(c, a, k, every):
    """how much of every pixel is lamp or lit glass: bright and warm, and more so than what is round it; every: the bank's windows are glass whether warm or not"""
    v = c.max(2); warm = c[..., 0] - c[..., 2]; m = (a > .5).astype(np.float32); mean = cv2.GaussianBlur(v * m, (0, 0), k) / np.maximum(cv2.GaussianBlur(m, (0, 0), k), .05)
    if every: return np.clip(smooth(v - mean, .11, .27) * smooth(v, .30, .50), 0, 1)
    return np.clip(np.maximum(smooth(v - mean, .10, .30) * smooth(warm, .10, .28), smooth(v, .86, .97)) * smooth(v, .38, .60), 0, 1)
def both(im, o):
    c, a = im[..., :3], im[..., 3]; k = max(7, im.shape[0] * .022); lamp = lamps(c, a, k, 'gold' in o); near = np.clip(cv2.GaussianBlur(lamp, (0, 0), k * .6) * 1.6, 0, 1)[..., None]; g = (c @ np.array([.299, .587, .114], np.float32))[..., None]; L = lamp[..., None]
    stone = (c * .62 + g * .38) * np.array(o['night'], np.float32) * (1 - .34 * near); glass = np.array([.05, .085, .08], np.float32) + g * np.array([.09, .12, .115], np.float32); off = stone * (1 - L) + glass * L
    lit = np.clip(c * o['glow'], 0, 1)
    if 'gold' in o: lit = np.clip(c * .35 + np.array(o['gold'], np.float32) * np.clip(c.max(2)[..., None] * 1.5, 0, 1) * .92, 0, 1)
    on = c * (1 + .34 * near) + near * np.array([.050, .030, .004], np.float32); on = on * (1 - L) + lit * L; return np.dstack([np.clip(off, 0, 1), a]), np.dstack([np.clip(on, 0, 1), a])
def save(im, to, q=86):
    a = (np.clip(im, 0, 1) * 255).round().astype(np.uint8); p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', to); Image.fromarray(a, 'RGBA').save(p, quality=q, alpha_quality=92, method=6); print(to, a.shape[1::-1], os.path.getsize(p) // 1024, 'KB')


for look, o in SHEETS.items():
    f, al, _ = key(cv2.cvtColor(cv2.imread(f"{SRC}/{o['sheet']}4.png"), cv2.COLOR_BGR2RGB), S); im = np.dstack([f, al]).astype(np.float32)
    pink = np.clip(np.minimum(im[..., 0], im[..., 2]) - im[..., 1], 0, 1); im[..., 0] -= pink * .9; im[..., 2] -= pink * .9       # what is left of the ground on thin rods
    for name, h in (('tower', 760), ('street', 400)):
        x0, y0, x1, y1 = o[name]; q = fit(im[y0 * S:y1 * S, x0 * S:x1 * S], round(h * (x1 - x0) / (y1 - y0)), h); off, on = both(q, o); save(np.hstack([off, on]) if name == 'tower' else np.vstack([off, on]), f'{look}/{name}.webp')
        at = lambda p: (round((p[0] - x0) / (x1 - x0), 4), round((p[1] - y0) / (y1 - y0), 4))
        if name == 'tower': print(f"  tower: [{(x1 - x0) / (y1 - y0):.4f}, {at(o['mast'])[0]}, {at(o['mast'])[1]}]")
        else: print(f"  street: {(x1 - x0) / (y1 - y0):.4f}, houses: [" + ', '.join(f"[{(a - x0) / (x1 - x0):.4f}, {(b - x0) / (x1 - x0):.4f}, {at(m)[0]}, {at(m)[1]}]" for a, b, m in zip(o['cuts'], o['cuts'][1:], o['masts'])) + ']')
