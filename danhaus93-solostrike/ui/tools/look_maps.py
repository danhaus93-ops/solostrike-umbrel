#!/usr/bin/env python3
"""public/static/pulse-map-cash-note.png and pulse-map-cash-vault.png: the flat world maps that
Performance Mode shows instead of the globe, in LoneStrike Cash's own two looks. Greenback's is
engraved: ink lines that follow the coasts out to sea, the land ruled darker. The Vault's is a
plate of brushed steel with the land let in as brass. Both are drawn from public/looks/world.webp,
which holds how far every point is from a coast (tools/world_field.py).

    pip install numpy opencv-python-headless pillow; python3 tools/look_maps.py"""
import pathlib
import cv2, numpy as np
from PIL import Image

UI = pathlib.Path(__file__).resolve().parent.parent
W, H = 2400, 1200
f = cv2.cvtColor(cv2.imread(str(UI / 'public/looks/world.webp')), cv2.COLOR_BGR2GRAY).astype(np.float32)
d = cv2.GaussianBlur(cv2.resize(f, (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 0.8) - 128.0        # + land, - sea; 127 is 40 px of the field
d = d / 127 * 40 * (W / 2048)                                                                          # now in pixels of this map
Y, X = np.mgrid[0:H, 0:W].astype(np.float32); land = np.clip(d + 0.5, 0, 1); rnd = np.random.default_rng(7)
line = lambda dist, half: np.clip(half + 0.5 - np.abs(dist), 0, 1)                                       # how much of a pixel a line covers
def ruled(v, step, half): m = np.mod(v, step); return line(np.minimum(m, step - m), half)
grid = np.maximum(ruled(X, W / 24, 0.35), ruled(Y, H / 12, 0.35)); equator = line(Y - H / 2, 0.9)
mix = lambda a, b, k: a * (1 - k[..., None]) + np.array(b, np.float32) * k[..., None]
def save(rgb, name, colours):
    im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)); im.quantize(colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(UI / 'public/static' / name, optimize=True); print(name, (UI / 'public/static' / name).stat().st_size // 1024, 'KB')

# ── Greenback ────────────────────────────────────────────────────────────────────────
INK = (18, 58, 43); paper = np.ones((H, W, 3), np.float32) * np.array((226, 236, 215), np.float32)
paper += cv2.GaussianBlur(rnd.normal(0, 1, (H // 4, W // 4)).astype(np.float32), (0, 0), 6).repeat(4, 0).repeat(4, 1)[..., None] * 38
sea = 1 - land; off = np.maximum(-d, 0)
# waterlines: closest together at the coast, thinner and wider apart further out
waves = np.zeros((H, W), np.float32); at, step, half = 4.0, 3.6, 0.62
while at < 38: waves = np.maximum(waves, line(off - at, half)); at += step; step *= 1.16; half *= 0.93
r = paper.copy(); r = mix(r, INK, grid * 0.20 * sea); r = mix(r, INK, equator * 0.55 * sea); r = mix(r, INK, waves * 0.82 * sea)
shade = np.clip(1 - np.maximum(d, 0) / 13, 0, 1)                                                          # the land is darker along its coasts
r = mix(r, (150, 186, 156), land * 0.96); r = mix(r, INK, ruled(Y + 0.35 * X, 4.4, 0.42 + 0.0 * d) * land * 0.52); r = mix(r, INK, ruled(Y - 0.6 * X, 5.2, 0.42) * land * shade * 0.75)
r = mix(r, INK, line(d, 1.35)); save(r, 'pulse-map-cash-note.png', 64)

# ── The Vault ────────────────────────────────────────────────────────────────────────
brush = cv2.GaussianBlur(rnd.normal(0, 1, (H, W)).astype(np.float32), (0, 0), sigmaX=26, sigmaY=0.55); brush /= brush.std()
fine = cv2.GaussianBlur(rnd.normal(0, 1, (H, W)).astype(np.float32), (0, 0), sigmaX=9, sigmaY=0.5); fine /= fine.std()
light = np.exp(-(((X - W * 0.3) / (W * 0.42)) ** 2 + ((Y - H * 0.26) / (H * 0.5)) ** 2))
steel = np.array((38, 50, 45), np.float32) * (0.72 + 0.72 * light)[..., None] + brush[..., None] * 3.4 + fine[..., None] * 1.6
brass = np.array((176, 131, 62), np.float32) * (0.70 + 0.58 * light)[..., None] + brush[..., None] * 6.0 + fine[..., None] * 3.0
# a bevel along the coast, lit from the upper left
gx, gy = cv2.Sobel(d, cv2.CV_32F, 1, 0, ksize=5), cv2.Sobel(d, cv2.CV_32F, 0, 1, ksize=5); n = np.maximum(np.hypot(gx, gy), 1e-3); face = (-(gx + 1.25 * gy) / n / 1.6)
bevel = np.clip(1 - np.abs(d - 3.6) / 3.8, 0, 1)
r = steel; r = mix(r, (120, 160, 140), grid * 0.20 * sea); r = mix(r, (227, 183, 95), equator * 0.6 * sea); r = r * (1 - 0.62 * np.exp(-((off - 1) / 9.0) ** 2) * sea)[..., None]      # the shadow the land throws on the steel
b = brass + (np.clip(face, 0, 1) * 96 - np.clip(-face, 0, 1) * 92)[..., None] * bevel[..., None]; r = r * (1 - land[..., None]) + b * land[..., None]
r = mix(r, (36, 22, 6), line(d, 0.9) * 0.85); save(r, 'pulse-map-cash-vault.png', 128)
