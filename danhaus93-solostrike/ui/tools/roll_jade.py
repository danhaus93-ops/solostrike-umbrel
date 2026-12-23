#!/usr/bin/env python3
"""The pictures of High Roller and Jade Temple, from Gavin's eight sheets of Dec 23, 16:48 (cut off their magenta by
scan/pieces/roll_jade.py, after making them four times as sharp).  roll_jade.py [name ...]"""
import os, sys
import cv2
import numpy as np
from PIL import Image
C = '/home/claude/scan/pieces/'; P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public') + '/'
TAU = 2 * np.pi
def save(im, to, q=86):
    im.save(P + to, 'WEBP', quality=q, alpha_quality=92, method=6); print(to, im.size, os.path.getsize(P + to) // 1024, 'KB')
def F(im): return np.asarray(im.convert('RGBA')).astype(np.float32)
def I(a): return Image.fromarray(a.clip(0, 255).round().astype(np.uint8), 'RGBA' if a.shape[2] == 4 else 'RGB')
def stone(im, much=.85):
    """old stone has no pink in it: what is left of the ground's, taken out"""
    a = F(im); left = np.clip(np.minimum(a[..., 0], a[..., 2]) - a[..., 1], 0, None) * much; a[..., 0] -= left; a[..., 2] -= left; return I(a)
def cut(look, name): im = Image.open(f'{C}{look}/cut/{name}.png').convert('RGBA'); return stone(im) if look == 'jade' else im
def fit(im, w=None, h=None):
    k = min((w or 1e9) / im.width, (h or 1e9) / im.height, 1); return im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k < 1 else im
def square(im, n): m = max(im.size); s = Image.new('RGBA', (m, m)); s.paste(im, ((m - im.width) // 2, (m - im.height) // 2)); return fit(s, n)
def piece(look, name, to=None, w=None, h=None, q=86, sq=None, fix=None):
    im = cut(look, name); im = fix(im) if fix else im; save(square(im, sq) if sq else fit(im, w, h), f'{look}/{to or name}.webp', q)
def clean(im, r=3.2, y0=0):
    """its outline without the teeth the ground left on it, from y0 down"""
    a = F(im); q = cv2.GaussianBlur(a[..., 3], (0, 0), r); q = smooth(q, 96, 176) * 255; k = np.clip((np.arange(a.shape[0]) - y0) / 24 + 1, 0, 1)[:, None] if y0 else 1; a[..., 3] = a[..., 3] * (1 - k) + np.minimum(q, np.maximum(a[..., 3], q * .9)) * k
    # what the new outline takes in has the color of what lies next to it
    m = (a[..., 3] > 4) & (F(im)[..., 3] < 200); w = (F(im)[..., 3] > 235).astype(np.float32); b = cv2.GaussianBlur(w, (0, 0), 4) + 1e-4; c = np.dstack([cv2.GaussianBlur(a[..., i] * w, (0, 0), 4) / b for i in range(3)]); a[..., :3] = np.where((m & (b > .12))[..., None], c, a[..., :3]); return I(a)
def smooth(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(f, sx, sy=None):
    p = int(3 * max(sx, sy or sx)) + 2; return cv2.GaussianBlur(np.pad(f, p, mode='wrap'), (0, 0), sx, sigmaY=sy or sx)[p:-p, p:-p]      # a tile's, over its edges
def noise(h, w, cell, seed):
    g = np.random.default_rng(seed).random((h // cell, w // cell)).astype(np.float32); return cv2.resize(np.tile(g, (3, 3)), None, fx=cell, fy=cell, interpolation=cv2.INTER_CUBIC)[h:2 * h, w:2 * w]
def bronze(im, box, tint=(1.0, .78, .52), sat=.42):
    """gold that the ground's pink turned to orange, back to a quiet bronze, inside box"""
    a = F(im); x0, y0, x1, y1 = box; p = a[y0:y1, x0:x1]; r, g, b = p[..., 0], p[..., 1], p[..., 2]; on = smooth((r - b) / np.maximum(r, 1), sat, sat + .22)[..., None]; l = (.4 * r + .5 * g + .1 * b)[..., None]; p[..., :3] = p[..., :3] * (1 - on) + l * np.array(tint, np.float32) * 1.12 * on; return I(a)
# ── rings, unrolled: angle down, radius across ───────────────────────────────────────
def unroll(im, c, r, n=3072):
    a = F(im); a[..., :3] *= a[..., 3:] / 255; t = (np.arange(n) + .5) / n * TAU - np.pi / 2; q = np.arange(int(r) + 1); return cv2.remap(a, (c[0] + np.cos(t)[:, None] * q).astype(np.float32), (c[1] + np.sin(t)[:, None] * q).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT)
def ring(P2, bands, S, turns=1):
    """bands: [(from, to) in the unrolled picture, (from, to) of the new radius 0..1]; laid round `turns` times"""
    y, x = np.mgrid[0:S, 0:S].astype(np.float32) + .5; x -= S / 2; y -= S / 2; d = np.hypot(x, y) / (S / 2); n = P2.shape[0]; t = ((np.arctan2(y, x) + np.pi / 2) / TAU % 1 * turns % 1) * n
    src = np.full((S, S), -9, np.float32)
    for (a, b), (u, v) in bands: m = (d >= u) & (d <= v + (.004 if v == bands[-1][1][1] else 0)); src = np.where(m, a + (d - u) / (v - u) * (b - a), src)
    W = np.vstack([P2[-8:], P2, P2[:8]]); o = cv2.remap(W, src, t + 8, cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT); al = np.clip(o[..., 3:], 1, 255); o[..., :3] = np.where(o[..., 3:] > 0, o[..., :3] * 255 / al, 0); return o
def shade_ring(o, amount=.5, edge=()):
    """light from the upper left, over a ring that was turned while it was laid"""
    S = o.shape[0]; y, x = np.mgrid[0:S, 0:S].astype(np.float32); x -= S / 2; y -= S / 2; d = np.hypot(x, y) / (S / 2); l = (-x * .6 - y * .8) / np.maximum(1, np.hypot(x, y)); o[..., :3] *= (1 + .16 * amount * l)[..., None]
    for at, w, s in edge: o[..., :3] *= (1 + s * l * np.exp(-((d - at) / w) ** 2))[..., None]
    return o
# ── frames for a card, cut 144 of 480 and shown three to one ─────────────────────────
def frame(look, edge, corner, size, to, q=90):
    """edge: the strip along the top, its outer side up, [B, 192]; corner: the painted one, `size` across"""
    S = 480; B = edge.shape[0]; o = np.zeros((S, S, 4), np.float32); n = S // edge.shape[1] + 2; strip = np.tile(edge, (1, n, 1))[:, 144 % edge.shape[1] and (edge.shape[1] - 144 % edge.shape[1]):][:, :S]
    y, x = np.mgrid[0:S, 0:S]; d = np.minimum.reduce([x, y, S - 1 - x, S - 1 - y]); sides = [strip, np.rot90(strip, 1), strip[::-1, ::-1], np.rot90(strip, -1)]; which = np.argmin(np.stack([y, x, S - 1 - y, S - 1 - x]), 0)
    full = [np.zeros((S, S, 4), np.float32) for _ in range(4)]; full[0][:B] = sides[0]; full[1][:, :B] = sides[1]; full[2][S - B:] = sides[2]; full[3][:, S - B:] = sides[3]; light = (1.0, .92, .80, .84)
    for i in range(4): f = full[i].copy(); f[..., :3] *= light[i]; o = np.where(((which == i) & (d < B))[..., None], f, o)
    sh = np.clip(1 - (d - B) / 15, 0, 1) * (d >= B); o[..., 3] = np.maximum(o[..., 3], 150 * sh ** 1.7)      # its shadow on the card
    im = I(o); k = corner.resize((size, round(size * corner.height / corner.width)), Image.LANCZOS); shadow = Image.new('RGBA', k.size, (0, 0, 0, 255)); shadow.putalpha(Image.fromarray((cv2.GaussianBlur(np.asarray(k.getchannel('A')).astype(np.float32), (0, 0), 3) * .8).round().astype(np.uint8)))
    for fx in (0, 1):
        for fy in (0, 1):
            c, s = k, shadow
            if fx: c, s = c.transpose(Image.FLIP_LEFT_RIGHT), s.transpose(Image.FLIP_LEFT_RIGHT)
            if fy: c, s = c.transpose(Image.FLIP_TOP_BOTTOM), s.transpose(Image.FLIP_TOP_BOTTOM)
            at = (S - k.width if fx else 0, S - k.height if fy else 0); im.alpha_composite(s, (min(at[0] + 2, S - k.width), min(at[1] + 3, S - k.height))); im.alpha_composite(c, at)
    save(im, f'{look}/{to}.webp', q)
def across(prof, w=192):
    """a strip from its profile: [(depth, r, g, b)], every w px alike"""
    p = np.array(prof, np.float32); d = np.arange(int(p[-1, 0]) + 1); return np.dstack([np.repeat(np.interp(d, p[:, 0], p[:, i])[:, None], w, 1) for i in (1, 2, 3)] + [np.full((len(d), w), 255)]).astype(np.float32)

# ── High Roller ──────────────────────────────────────────────────────────────────────
def r_window():
    # nine bulbs across instead of seven, and a little lower; where the two halves meet they are as light as each other
    a = F(cut('roll', 'window')); l, q = a[:, :527], a[:, 274:].copy(); k = np.where((l[:, 517, 3] > 200) & (q[:, 8, 3] > 200), l[:, 507:, :3].sum((1, 2)) / np.maximum(1, q[:, :20, :3].sum((1, 2))), 1).astype(np.float32)
    k = cv2.GaussianBlur(k[:, None], (0, 0), 3); k = k.reshape(-1, 1); q[..., :3] *= (1 + (k - 1) * (1 - smooth(np.arange(q.shape[1]), 0, 420))[None])[..., None]
    a = np.hstack([l, q]); a = np.vstack([a[:260], a[301:]]); save(fit(I(a), 816), 'roll/window.webp', 84)
def r_gauge():
    p = unroll(cut('roll', 'chip'), (367.5, 368.5), 366); o = shade_ring(ring(p, [((251, 363), (.795, .995))], 600, 1.5), .8, [(.985, .018, .35), (.80, .02, -.45)]); save(I(o), 'roll/gauge.webp', 86)
def r_hall(): save(Image.open(C + 'roll/hall4.png').convert('RGB').resize((756, 1344), Image.LANCZOS), 'roll/hall.webp', 74); save(Image.open(C + 'roll/wide4.png').convert('RGB').resize((1344, 756), Image.LANCZOS), 'roll/hall-wide.webp', 74)
def r_frame():
    g = [(0, 12, 8, 3), (1, 70, 46, 16), (3, 236, 196, 116), (5, 196, 148, 70), (8, 104, 70, 26), (9, 8, 9, 8), (11, 34, 40, 36), (14, 18, 22, 20), (25, 9, 11, 10), (27, 6, 7, 6), (28, 92, 62, 22), (30, 230, 188, 108), (32, 120, 82, 32), (33, 6, 10, 8), (38, 4, 8, 6)]
    frame('roll', across(g), bronze(cut('roll', 'corner'), (0, 0, 1051, 1072), (1.0, .80, .46), .55), 138, 'frame')
def r_felt():
    n = 400; r = np.random.default_rng(3); f = r.normal(0, 1, (n, n)).astype(np.float32); a = blur(f, 7, 1.1); b = blur(np.roll(f, 90, 0), 1.1, 7); g = f * .35 + a / a.std() * .55 + b / b.std() * .55; m = noise(n, n, 100, 8) - .5
    save(I((np.array([14, 66, 46], np.float32) * (1 + .11 * g + .16 * m)[..., None])), 'roll/felt.webp', 80)
def r_block():
    a = F(cut('roll', 'podium').crop((362, 0, 836, 584))); a[106:500, :33, 3] = a[106:500, 438:, 3] = 0; a[78:106, :17, 3] = a[78:106, 456:, 3] = 0; save(fit(I(a), 236), 'roll/block.webp', 88)
def r_stand():
    im = bronze(cut('roll', 'ring'), (0, 930, 937, 1215), (1.0, .80, .50), .5); c = (468.7, 474.3); p = unroll(im, c, 470); S = 936; o = shade_ring(ring(p, [((265, 283), (.818, .846)), ((357, 437), (.846, .952)), ((437, 466), (.952, .998))], S), .3)
    foot = F(im.crop((0, 926, 937, 1215)).resize((937, 226), Image.LANCZOS)); H = S - 16 + 226 - 8; cv = np.zeros((H, 937, 4), np.float32); cv[H - 226:, :] = foot; base = I(cv); base = clean(base, 3.2, 940); base.alpha_composite(I(o), (0, 0)); save(fit(base, 1000), 'roll/stand.webp', 86); print('  opening', S / 2, S / 2, .818 * S / 2, 'outer', .998 * S / 2, 'of', base.size)
def r_plane():
    a = F(cut('roll', 'plane')); p = a[165:300, 375:680]; left = np.clip(np.minimum(p[..., 0], p[..., 2]) - p[..., 1], 0, None); p[..., 0] -= left; p[..., 2] -= left
    # its propeller turns (globes.js), so the painted one comes off; behind its upper blade the wing goes on
    top = np.zeros(a.shape[:2], np.uint8); cv2.fillPoly(top, [np.array([(92, 236), (84, 170), (112, 60), (132, -4), (164, -4), (166, 60), (146, 150), (128, 214)], np.int32)], 1); low = np.zeros_like(top); cv2.fillPoly(low, [np.array([(60, 292), (104, 300), (92, 420), (76, 530), (30, 532), (34, 440)], np.int32)], 1); keep = np.zeros_like(top); keep[120:172] = 1
    wing = top * keep; rgb = cv2.inpaint(a[..., :3].round().astype(np.uint8), cv2.dilate(wing, np.ones((7, 7), np.uint8)), 9, cv2.INPAINT_TELEA); a[..., :3] = np.where(wing[..., None] > 0, rgb, a[..., :3]); x = np.arange(a.shape[1])[None]; y = np.arange(a.shape[0])[:, None]; on = (y > 126 + (x < 40) * 0) & (y < 146 + x * .06); a[..., 3] = np.where((top | low) > 0, np.where((wing > 0) & on, 255, 0), a[..., 3])
    im = bronze(I(a), (0, 0, 1216, 643), (1.0, .80, .46), .62); a = F(im); a[..., :3] = 255 * (a[..., :3] / 255) ** .78; save(fit(I(a), 560), 'roll/plane.webp', 88)
ROLL = {
    'window': r_window, 'gauge': r_gauge, 'hall': r_hall, 'frame': r_frame, 'felt': r_felt, 'block': r_block, 'stand': r_stand, 'plane': r_plane,
    'slot': lambda: piece('roll', 'slot', q=84), 'jackpot': lambda: piece('roll', 'jackpot', q=84), 'lever': lambda: piece('roll', 'lever', h=420), 'wheel': lambda: piece('roll', 'wheel', sq=600), 'clock': lambda: piece('roll', 'clock', sq=300, fix=lambda i: stone(i, .6)), 'hand': lambda: piece('roll', 'pointer', 'hand', h=260),
    'chips': lambda: piece('roll', 'chips', h=190), 'chip': lambda: piece('roll', 'chip', sq=220), 'card': lambda: piece('roll', 'card', h=330), 'keys': lambda: piece('roll', 'keys', w=420), 'cage': lambda: piece('roll', 'cage', w=420),
    'die1': lambda: piece('roll', 'die-green', 'die1', sq=320), 'die2': lambda: piece('roll', 'die-gold', 'die2', sq=320), 'die3': lambda: piece('roll', 'die-black', 'die3', sq=320), 'pick': lambda: piece('roll', 'pick', h=480),
}

# ── Jade Temple ──────────────────────────────────────────────────────────────────────
def j_window():
    a = F(cut('jade', 'window')); a = np.hstack([a[:, :398], a[:, 254:398], a[:, 398:750], a[:, 742:886], a[:, 750:]]); a = np.vstack([a[:195], a[205:560], a[570:]]); save(fit(I(a), 816), 'jade/window.webp', 86); print('  whole', a.shape[1], a.shape[0])
def j_plaque():
    a = F(cut('jade', 'tile'))[150:640, 150:640, :3]; a = cv2.resize(a, (330, 330), interpolation=cv2.INTER_AREA); save(I(a), 'jade/plaque.webp', 84)
def j_gauge():
    p = unroll(cut('jade', 'disc'), (398, 400), 392); o = shade_ring(ring(p, [((255, 390), (.79, .996))], 600, 2), .9, [(.985, .02, .30), (.80, .018, .30)]); save(I(o), 'jade/gauge.webp', 88)
def j_hall(): save(Image.open(C + 'jade/hall4.png').convert('RGB').resize((756, 1344), Image.LANCZOS), 'jade/hall.webp', 72); save(Image.open(C + 'jade/wide4.png').convert('RGB').resize((1344, 756), Image.LANCZOS), 'jade/hall-wide.webp', 72)
def j_frame():
    a = F(cut('jade', 'window'))[16:132, 135:395]; e = cv2.resize(a, (96, 40), interpolation=cv2.INTER_AREA); e = np.hstack([e, e]); e[..., 3] = 255; e[..., :3] *= np.interp(np.arange(40), [0, 1, 3, 34, 39], [.35, .8, 1.05, 1, .35])[:, None, None]; frame('jade', e, bronze(cut('jade', 'corner'), (0, 0, 773, 771), (1.0, .80, .52), .45), 140, 'frame')
def j_stone():
    h, w = 400, 400; n = noise(h, w, 100, 5) * .5 + noise(h, w, 50, 6) * .28 + noise(h, w, 20, 7) * .22 - .5; r = np.random.default_rng(9); g = r.normal(0, 1, (h, w)).astype(np.float32); g = blur(g, 1.1); g /= g.std(); gy = np.roll(n, -2, 0) - np.roll(n, 2, 0)
    l = 1 + .55 * n + .07 * g + 2.4 * gy; moss = smooth(noise(h, w, 80, 21) * .6 + noise(h, w, 25, 22) * .4, .56, .8)[..., None]; c = np.array([31, 40, 34], np.float32) * (1 - moss * .7) + np.array([26, 52, 34], np.float32) * moss * .7; save(I(c * l[..., None]), 'jade/stone.webp', 80)
def j_block():
    a = F(cut('jade', 'podium').crop((342, 0, 808, 574))); a[118:462, :42, 3] = a[118:462, 429:, 3] = 0; a[84:118, :22, 3] = a[84:118, 446:, 3] = 0; a[462:508, :20, 3] = a[462:508, 452:, 3] = 0; save(fit(I(a), 236), 'jade/block.webp', 88)
def j_amulet():
    im = cut('jade', 'amulet'); a = F(im); n, lab, st, cen = cv2.connectedComponentsWithStats((a[..., 3] > 60).astype(np.uint8)); big = sorted(range(1, n), key=lambda i: -st[i, 4])[:2]; big.sort(key=lambda i: cen[i][0]); k = 420 / 824
    for i, nm in zip(big, ('left', 'right')):
        m = cv2.dilate((lab == i).astype(np.uint8), np.ones((9, 9), np.uint8)); o = a.copy(); o[..., 3] *= m; ys, xs = np.where(o[..., 3] > 8); x0, x1 = xs.min(), xs.max() + 1; q = I(o[:, x0:x1]); print('  ', nm, 'at', round(x0 * k, 1), 'wide', round((x1 - x0) * k, 1), 'of', round(800 * k, 1)); save(q.resize((round(q.width * k), round(q.height * k)), Image.LANCZOS), f'jade/half-{nm}.webp', 88)
UP, DOWN = 'M133 163C118 195 116 235 128 262C150 310 215 350 244 395L250 415H264L270 395C299 350 365 310 387 262C398 235 396 195 380 163Z', 'M250 415C246 440 200 480 165 530C135 575 112 610 122 645C128 670 140 685 150 692H365C375 685 386 670 392 645C400 610 380 575 350 530C315 480 268 440 264 415Z'
def outline(d, w, h):
    """an svg path of M C L H Z, filled: a mask"""
    import re
    t = re.findall(r'[A-Za-z]|-?\d+\.?\d*', d); pts = []; i = 0; cur = None
    while i < len(t):
        c = t[i]; i += 1
        if c in 'ML': cur = (float(t[i]), float(t[i + 1])); i += 2; pts.append(cur)
        elif c == 'H': cur = (float(t[i]), cur[1]); i += 1; pts.append(cur)
        elif c == 'C':
            while i < len(t) and not t[i].isalpha(): p = [float(v) for v in t[i:i + 6]]; i += 6; q0 = cur; pts += [tuple((1 - s) ** 3 * q0[k] + 3 * s * (1 - s) ** 2 * p[k] + 3 * s * s * (1 - s) * p[2 + k] + s ** 3 * p[4 + k] for k in (0, 1)) for s in np.linspace(.04, 1, 25)]; cur = (p[4], p[5])
    m = np.zeros((h, w), np.uint8); cv2.fillPoly(m, [np.round(np.array(pts) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); return m.astype(np.float32) / 255
def j_glass():
    # its glass as glass; the sand is the card's own (it runs for ten minutes)
    a = F(cut('jade', 'glass')); h, w = a.shape[:2]; m = np.maximum(outline(UP, w, h), outline(DOWN, w, h)); m = cv2.GaussianBlur(cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))), (0, 0), 1.2); m[:160] = 0; m[694:] = 0; d = cv2.distanceTransform((m > .5).astype(np.uint8), cv2.DIST_L2, 5)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); rim = np.exp(-((d - 3.2) / 2.6) ** 2) * (m > .2) * (y > 166) * (y < 688); soft = np.exp(-(d / 17) ** 2) * (m > .2) * .30; shine = np.zeros((h, w), np.float32)
    for pts, k in (((150, 205), (146, 232), (156, 262), (176, 292)), .9), (((362, 196), (368, 222), (362, 246)), .5), (((186, 520), (160, 560), (148, 596)), .85), (((372, 640), (362, 664)), .4): q = np.zeros((h, w), np.uint8); cv2.polylines(q, [np.array(pts, np.int32)], False, 255, 11, cv2.LINE_AA); shine = np.maximum(shine, cv2.GaussianBlur(q, (0, 0), 3.2).astype(np.float32) / 255 * k)
    light = np.clip(.62 * rim + soft + .8 * shine, 0, 1); al = np.clip(.20 + .8 * light, 0, 1); c = np.array([214, 240, 226], np.float32) * (light / np.maximum(al, .01))[..., None] + np.array([14, 36, 27], np.float32) * (1 - light / np.maximum(al, .01))[..., None]
    o = a.copy(); o[..., :3] = a[..., :3] * (1 - m[..., None]) + c * m[..., None]; o[..., 3] = a[..., 3] * (1 - m) + 255 * al * m; pink = np.clip(np.minimum(o[..., 0], o[..., 2]) - o[..., 1], 0, None); o[..., 0] -= pink; o[..., 2] -= pink; save(fit(I(o), h=480), 'jade/glass.webp', 88)
def j_stand():
    im = bronze(cut('jade', 'ring'), (0, 850, 932, 1149), (.86, .74, .58), .40); a = F(im); y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32); d = np.hypot(x - 476.6, y - 422.7); a[..., 3] *= smooth(d, 383, 387); keep = a[..., 3] > 40; n, lab, st, cen = cv2.connectedComponentsWithStats(keep.astype(np.uint8)); big = 1 + np.argmax(st[1:, 4]); a[..., 3] *= cv2.dilate((lab == big).astype(np.uint8), np.ones((5, 5), np.uint8)); im = clean(clean(I(a), 1.6), 3.2, 880); save(im, 'jade/stand.webp', 88); print('  opening', 476.6, 422.7, 387, 'of', im.size)
def j_bird():
    a = F(cut('jade', 'bird')); r, g, b = a[..., 0].copy(), a[..., 1], a[..., 2]; y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]]; beak = (x < 75) & (y > 480) & (y < 540); red = np.clip(r - g * .92, 0, None) * ~beak; a[..., 0] -= red; a[..., 1] += red * .22; a[..., 2] += red * .10; a[..., :3] = 255 * (a[..., :3].clip(0, 255) / 255) ** .84; save(fit(I(a), 560), 'jade/bird.webp', 88)
JADE = {
    'window': j_window, 'plaque': j_plaque, 'gauge': j_gauge, 'hall': j_hall, 'frame': j_frame, 'stone': j_stone, 'block': j_block, 'amulet': j_amulet, 'glass': j_glass, 'stand': j_stand, 'bird': j_bird,
    # the temple, the shrine and the round door, laid on ones built in 3D
    'temple': lambda: piece('jade', 'temple', q=80), 'shrine': lambda: piece('jade', 'shrine', w=764, q=80), 'door': lambda: piece('jade', 'door', w=720, q=84), 'treasure': lambda: piece('jade', 'treasure', w=720, q=84),
    'bowl': lambda: piece('jade', 'bowl', w=330), 'tile': lambda: piece('jade', 'tile', w=360), 'cube': lambda: piece('jade', 'cube', w=300), 'jaguar': lambda: piece('jade', 'jaguar', h=420),
    'rock1': lambda: piece('jade', 'rock-jade', 'rock1', sq=320), 'rock2': lambda: piece('jade', 'rock-gold', 'rock2', sq=320), 'rock3': lambda: piece('jade', 'cube', 'rock3', sq=320), 'pick': lambda: piece('jade', 'pick', h=480),
}
JOBS = {**{f'roll/{k}': v for k, v in ROLL.items()}, **{f'jade/{k}': v for k, v in JADE.items()}}
if __name__ == '__main__':
    for n in sys.argv[1:] or JOBS:
        for k in [k for k in JOBS if k == n or k.split('/')[0] == n]: JOBS[k]()
