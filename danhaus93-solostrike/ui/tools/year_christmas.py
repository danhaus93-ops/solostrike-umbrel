#!/usr/bin/env python3
"""The Year in Review's two paintings at Christmas (src/components/YearReview.jsx, 3.9.55): red, green and gold fireworks,
snow over the desert, a tree with presents, and garland and lights at the mine. Made from what the app has already, public/year
and public/holiday.

    python3 tools/year_christmas.py          writes public/year/*-christmas.webp"""
import numpy as np, cv2, sys, os, tempfile
from PIL import Image
P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public') + '/'; O = tempfile.mkdtemp() + '/'
ld = lambda f: np.asarray(Image.open(P + f).convert('RGB')).astype(np.float32) / 255
LUM = np.array([.3, .59, .11], np.float32); sm = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
def noise(h, w, s, seed): g = np.random.default_rng(seed).random((max(2, int(h / s) + 2), max(2, int(w / s) + 2)), np.float32); return cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)
def ramp(l, stops): xs = [s[0] for s in stops]; return np.dstack([np.interp(l, xs, [s[1][i] / 255 for s in stops]) for i in range(3)]).astype(np.float32)
RED, GREEN, WHITE = [(0, (0, 0, 0)), (.25, (120, 12, 16)), (.5, (232, 44, 40)), (.75, (255, 140, 116)), (1, (255, 240, 228))], [(0, (0, 0, 0)), (.25, (8, 86, 34)), (.5, (38, 196, 82)), (.75, (150, 246, 160)), (1, (240, 255, 236))], [(0, (0, 0, 0)), (.3, (96, 112, 140)), (.6, (190, 208, 236)), (1, (255, 255, 255))]
def fireworks(im, bursts, floor):
    """each burst its own color; the night round them stays"""
    h, w = im.shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); l = im @ LUM; warm = sm(im[..., 0] - im[..., 2], .05, .16); D = np.stack([np.hypot(xx - x, (yy - y) * (.72 if yy.shape and True else 1)) / r for x, y, r, _ in bursts]); W = np.exp(-5.5 * (D - D.min(0))); W /= W.sum(0)
    out = np.zeros_like(im); v = np.clip(l * 1.25, 0, 1)
    for k, (x, y, r, c) in enumerate(bursts): out += W[k][..., None] * (im if c is None else ramp(v, c))
    a = (warm * (1 - sm(yy, floor - 60, floor)))[..., None]; return im * (1 - a) + out * a
def skies():
    t = ld('year/tall.webp'); G = None
    a = fireworks(t, [(187, 165, 175, RED), (335, 73, 50, G), (391, 172, 75, GREEN), (505, 97, 80, G), (616, 165, 65, RED), (707, 120, 140, GREEN), (731, 297, 90, G), (80, 326, 85, GREEN), (177, 383, 28, WHITE), (325, 328, 24, WHITE)], 640)
    w = ld('year/wide.webp'); b = fireworks(w, [(143, 117, 150, RED), (262, 53, 45, G), (361, 85, 72, GREEN), (45, 217, 50, G), (585, 50, 140, GREEN), (766, 72, 72, RED), (880, 47, 48, G), (960, 127, 72, GREEN), (1072, 75, 70, G), (1172, 133, 60, RED), (1250, 98, 120, G), (1271, 246, 80, GREEN), (250, 242, 18, WHITE)], 420)
    np.save(O + 'a.npy', a); np.save(O + 'b.npy', b)

# ── the rest of it: snow, a tree, presents and lights
SNOW = [(0, (44, 62, 104)), (.35, (96, 122, 172)), (.62, (170, 192, 226)), (.82, (224, 235, 250)), (1, (252, 254, 255))]
def snowed(im, mask, lamps):
    """the ground under snow: its own light and shadow, colder; warm where a lantern shines"""
    h, w = im.shape[:2]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); l = im @ LUM; r, g, b = im[..., 0], im[..., 1], im[..., 2]; mx, mn = im.max(2), im.min(2); s = (mx - mn) / np.maximum(mx, .02)
    green = sm(g - r * .93, 0, .035); gold = sm(s, .66, .78) * sm(mx, .42, .55); m = mask * (1 - green) * (1 - gold); m = cv2.GaussianBlur(m, (0, 0), .7)
    soft = cv2.GaussianBlur(l, (0, 0), 22); v = np.clip(.60 + 1.05 * (soft - .22) + 2.1 * (l - soft) + .10 * (noise(h, w, 26, 5) - .5), 0, 1); c = ramp(v, SNOW); warm = np.zeros((h, w), np.float32)
    for x, y, R, a in lamps: warm = np.maximum(warm, a * np.exp(-((xx - x) ** 2 + ((yy - y) * 1.5) ** 2) / (2 * R * R)))
    c = c * (1 - warm[..., None] * np.array([-.02, .17, .46], np.float32)); return im * (1 - m[..., None]) + np.clip(c, 0, 1) * m[..., None]
def lumps(m, pts, r0, r1, step, dy, seed):
    g = np.random.default_rng(seed); Q = np.array(pts, np.float32); seg = np.hypot(*(np.diff(Q, axis=0).T)); s = np.concatenate([[0], np.cumsum(seg)]); t = 0.
    while t <= s[-1]: x, y = np.interp(t, s, Q[:, 0]), np.interp(t, s, Q[:, 1]); q = g.uniform(r0, r1); cv2.ellipse(m, (int(x * 8), int((y + dy + g.uniform(-1, 1) * q * .2) * 8)), (int(q * 8), int(q * g.uniform(.55, .85) * 8)), 0, 0, 360, 255, -1, cv2.LINE_AA, 3); t += g.uniform(step * .6, step * 1.4)
def drifts(im, lines, lamps, seed=3, K=3):
    """snow that lies on edges: lines of [points, smallest, largest, step]"""
    h, w = im.shape[:2]; m = np.zeros((h * K, w * K), np.uint8)
    for i, (pts, a, b, st) in enumerate(lines): lumps(m, [(x * K, y * K) for x, y in pts], a * K, b * K, st * K, 0, seed + i)
    m = cv2.GaussianBlur(m, (0, 0), 1.6); m = (m > 120).astype(np.uint8); d = cv2.distanceTransform(m, cv2.DIST_L2, 5); H = np.sqrt(np.clip(d / 11, 0, 1)); H = cv2.GaussianBlur(H, (0, 0), 2.0); gy = cv2.Sobel(H, cv2.CV_32F, 0, 1, ksize=3); gx = cv2.Sobel(H, cv2.CV_32F, 1, 0, ksize=3)
    v = np.clip(.84 + gy * .55 + gx * .2 + .1 * (noise(h * K, w * K, 40, 9) - .5), .1, 1); c = ramp(v, SNOW); ink = cv2.dilate(m, np.ones((3, 3), np.uint8)); a = cv2.GaussianBlur(ink.astype(np.float32), (0, 0), .9); core = cv2.GaussianBlur(m.astype(np.float32), (0, 0), .9)[..., None]; c = c * core + np.array([22, 32, 52], np.float32) / 255 * (1 - core)
    c = cv2.resize(c * a[..., None], (w, h), interpolation=cv2.INTER_AREA); a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)[..., None]; yy, xx = np.mgrid[0:h, 0:w].astype(np.float32); warm = np.zeros((h, w), np.float32)
    for x, y, R, q in lamps: warm = np.maximum(warm, q * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (2 * R * R)))
    c = c * (1 - warm[..., None] * np.array([-.02, .15, .40], np.float32)); return im * (1 - a) + c
def sheet(name): return np.asarray(Image.open(P + f'holiday/{name}.webp').convert('RGBA')).astype(np.float32) / 255
def put(im, sp, cx, foot, h, turn=0, light=1.):
    k = h / sp.shape[0]; w = sp.shape[1] * k; q = np.dstack([sp[..., :3] * sp[..., 3:] * light, sp[..., 3:]]); M = cv2.getRotationMatrix2D((sp.shape[1] / 2, sp.shape[0]), turn, k); M[0, 2] += cx - sp.shape[1] / 2; M[1, 2] += foot - sp.shape[0]; o = cv2.warpAffine(q, M, (im.shape[1], im.shape[0]), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC); o = np.clip(o, 0, 1); return im * (1 - o[..., 3:]) + o[..., :3]
def shade(im, cx, cy, rx, ry, a): yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]].astype(np.float32); return im * (1 - a * np.clip(1.15 - np.hypot((xx - cx) / rx, (yy - cy) / ry), 0, 1))[..., None]
def glow(im, x, y, r, c, a): yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]].astype(np.float32); return np.clip(im + (a * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (2 * r * r)))[..., None] * np.array(c, np.float32), 0, 1)
BULB = [(1, .24, .2), (.3, 1, .45), (1, .78, .26), (.35, .56, 1), (1, .55, .2), (1, .96, .9)]
def lights(im, pts, n, h):
    b = sheet('bulbs'); Q = np.array(pts, np.float32); s = np.concatenate([[0], np.cumsum(np.hypot(*(np.diff(Q, axis=0).T)))])
    for i in range(n): t = s[-1] * (i + .5) / n; x, y = np.interp(t, s, Q[:, 0]), np.interp(t, s, Q[:, 1]); im = put(im, b[:, [0, 28, 56, 84, 112, 140][i % 6]:][:, :26], x, y + h, h); im = glow(im, x, y + h * .62, h * .62, BULB[i % 6], .5)
    return im
def tree(im, cx, foot, h, gifts):
    im = shade(im, cx, foot - 2, h * .42, h * .09, .7); im = put(im, sheet('tree'), cx, foot, h); im = glow(im, cx, foot - h * .94, h * .055, (1, .85, .4), .8); p = sheet('presents'); R = [(0, 63, 64), (65, 44, 64), (111, 64, 39), (177, 63, 64), (242, 64, 55), (308, 56, 64), (366, 64, 50)]
    for i, dx, q in gifts: x, w, hh = R[i]; k = h * q / max(w, hh); im = shade(im, cx + dx * h, foot + 1, w * k * .6, 4, .6); im = put(im, p[:hh, x:x + w], cx + dx * h, foot + 4, hh * k)
    return im
def ground(name, poly, seeds, tol, S=2):
    im = np.asarray(Image.open(P + name).convert('RGB')); h, w = im.shape[:2]; big = cv2.resize(im, (w * S, h * S), interpolation=cv2.INTER_CUBIC); sm = cv2.bilateralFilter(cv2.bilateralFilter(big, 9, 26, 7), 9, 26, 7)
    region = np.zeros((h * S, w * S), np.uint8); cv2.fillPoly(region, [np.array(poly, np.int32) * S], 255); m = np.zeros((h * S + 2, w * S + 2), np.uint8); m[1:-1, 1:-1] = np.where(region > 0, 0, 1)
    out = np.zeros((h * S, w * S), np.uint8)
    for (x, y) in seeds:
        k = m.copy(); cv2.floodFill(sm, k, (x * S, y * S), 0, (tol,) * 3, (tol,) * 3, 4 | (255 << 8) | cv2.FLOODFILL_MASK_ONLY); out |= np.where(k[1:-1, 1:-1] == 255, 255, 0).astype(np.uint8)
    return im, out
def without(m, polys): 
    k = np.ones_like(m); [cv2.fillPoly(k, [np.array(q, np.int32)], 0, cv2.LINE_AA) for q in polys]; return m * cv2.GaussianBlur(k, (0, 0), .8)
def caught(im, poly, lamps, a=.85):
    """snow caught on the rock's ledges: where the paint is lighter than round it"""
    h, w = im.shape[:2]; k = np.zeros((h, w), np.float32); cv2.fillPoly(k, [np.array(poly, np.int32)], 1.); k = cv2.GaussianBlur(k, (0, 0), 4); l = im @ LUM; soft = cv2.GaussianBlur(l, (0, 0), 14); up = cv2.GaussianBlur(l, (0, 0), 1.6) - np.roll(cv2.GaussianBlur(l, (0, 0), 1.6), -5, 0)
    q = sm(l - soft + .5 * up + .05 * (noise(h, w, 18, 77) - .5), .025, .075) * k * a; q = cv2.GaussianBlur(q, (0, 0), .6); return snowed(im, q, lamps)
def tall():
    a = np.load(O + 'a.npy'); _, m = ground('year/tall.webp', [(0, 866), (120, 868), (330, 880), (285, 905), (232, 965), (345, 975), (420, 1000), (470, 1012), (560, 985), (700, 985), (735, 1050), (822, 1050), (822, 1110), (0, 1110)], [(150, 960), (60, 930), (250, 1030), (180, 1000), (300, 1070), (470, 1015), (560, 990), (640, 1090), (560, 1080), (330, 960), (240, 905), (90, 900), (420, 1080), (700, 1095)], 5)
    m = cv2.resize(m, (822, 1110), interpolation=cv2.INTER_AREA).astype(np.float32) / 255; L = [(395, 925, 90, .9), (729, 935, 110, .9), (467, 850, 80, .7), (440, 985, 90, .5), (660, 1010, 90, .5)]
    m = without(m, [[(49, 940), (49, 882), (37, 876), (29, 865), (29, 836), (39, 832), (42, 862), (48, 868), (48, 805), (54, 798), (62, 805), (62, 866), (70, 860), (70, 838), (81, 834), (82, 862), (74, 877), (63, 883), (63, 940)], [(129, 906), (130, 890), (123, 885), (122, 872), (127, 872), (130, 880), (130, 853), (136, 853), (137, 880), (139, 872), (144, 872), (143, 886), (137, 891), (137, 906)], [(168, 905), (168, 892), (164, 887), (165, 877), (168, 881), (168, 871), (173, 871), (173, 881), (175, 877), (178, 878), (176, 888), (173, 892), (173, 905)], [(270, 906), (270, 892), (262, 886), (261, 872), (267, 872), (270, 881), (270, 852), (277, 852), (277, 881), (279, 870), (285, 870), (284, 884), (277, 892), (277, 906)],
        [(5, 1012), (8, 980), (30, 977), (38, 960), (56, 952), (68, 964), (74, 1002), (87, 985), (92, 968), (102, 965), (109, 978), (107, 996), (120, 976), (137, 975), (139, 994), (121, 1016), (107, 1042), (94, 1054), (58, 1054), (55, 1012), (44, 1024), (26, 1014)], [(585, 1036), (640, 998), (668, 984), (700, 984), (738, 1008), (756, 1044), (745, 1066), (700, 1078), (640, 1066), (590, 1050)], [(308, 1002), (333, 972), (362, 968), (398, 985), (402, 1014), (370, 1022), (345, 1026), (310, 1020)]])
    im = snowed(a, m, L); im = caught(im, [(330, 870), (414, 790), (470, 742), (490, 727), (602, 697), (645, 702), (700, 667), (822, 657), (822, 800), (728, 800), (724, 760), (466, 780), (460, 830), (400, 900), (345, 905)], L)
    im = drifts(im, [([(322, 878), (338, 856), (378, 846), (400, 826), (414, 786), (450, 765), (470, 740), (487, 725), (540, 715), (585, 705), (602, 695), (645, 700), (672, 690), (700, 665), (750, 660), (795, 657), (822, 655)], 3, 10, 7), ([(490, 729), (535, 720), (580, 711)], 4, 11, 13), ([(700, 672), (760, 666), (822, 662)], 4, 12, 13), ([(345, 852), (375, 850), (398, 832)], 3, 9, 11),
        ([(52, 769), (150, 768)], 2, 3.6, 3), ([(0, 785), (36, 785)], 2, 3.2, 3), ([(168, 787), (176, 787)], 1.6, 2.6, 2), ([(232, 811), (292, 811)], 1.6, 2.8, 3), ([(332, 820), (385, 820)], 1.4, 2.4, 3),
        ([(468, 785), (520, 781), (590, 776), (660, 770), (722, 764)], 3.6, 6.2, 4), ([(482, 767), (513, 767)], 3, 5, 4), ([(546, 763), (573, 762)], 3, 5, 4), ([(614, 757), (644, 756)], 3, 5, 4), ([(668, 751), (693, 750)], 3, 5, 4),
        ([(50, 802), (59, 802)], 2.6, 4.4, 3), ([(32, 837), (38, 837)], 2, 3.4, 3), ([(72, 838), (78, 838)], 2, 3.4, 3), ([(131, 855), (134, 855)], 1.6, 2.4, 2), ([(271, 855), (275, 855)], 1.6, 2.4, 2),
        ([(42, 962), (55, 955), (66, 963)], 3, 5, 4), ([(93, 971), (100, 968), (105, 972)], 2.4, 4, 3), ([(122, 980), (128, 977), (134, 981)], 2.4, 4, 3), ([(12, 983), (19, 979), (26, 984)], 2.4, 4, 3),
        ([(358, 942), (384, 941)], 2.4, 4, 3), ([(410, 941), (446, 941)], 2.4, 4, 3), ([(682, 958), (708, 955)], 2.4, 4, 3), ([(752, 955), (778, 957)], 2.4, 4, 3), ([(757, 969), (784, 966), (811, 969)], 3, 5, 4),
        ([(290, 930), (304, 933)], 2.4, 4, 3), ([(334, 925), (358, 922)], 2.4, 4, 3), ([(400, 859), (412, 857)], 2.2, 3.6, 3), ([(784, 823), (802, 823)], 2.4, 4, 3), ([(715, 845), (780, 840)], 2.2, 3.8, 4), ([(420, 889), (468, 882)], 2.2, 3.6, 4),
        ([(100, 1040), (130, 1030), (160, 1040), (180, 1055)], 4, 7, 5), ([(192, 1034), (212, 1030), (232, 1040)], 3, 5, 4), ([(20, 1062), (50, 1054), (90, 1062)], 4, 7, 5)], L)
    im = tree(im, 232, 1002, 196, [(1, -.36, .22), (3, -.18, .26), (5, .30, .24), (2, .12, .19), (0, .48, .2)]); g = sheet('garland'); im = put(im, g, 594, 836, 82, 4)
    im = lights(im, [(484, 800), (520, 817), (560, 823), (600, 823), (640, 817), (680, 803), (706, 790)], 11, 15); im = put(im, sheet('bow'), 594, 797, 27, 4); return im
def wide():
    b = np.load(O + 'b.npy'); orig = ld('year/wide.webp'); h, w = 756, 1344; RIDGE = [(0, 264), (30, 269), (100, 269), (145, 272), (170, 289), (195, 311), (235, 311), (280, 319), (310, 334), (350, 334), (400, 341), (420, 359), (436, 381), (480, 394), (495, 424), (515, 459), (540, 474), (580, 481), (605, 521), (645, 536), (670, 561), (700, 571)]
    hill = np.zeros((h, w), np.float32); cv2.fillPoly(hill, [np.array([(0, 756)] + [(x, y + 2) for x, y in RIDGE] + [(760, 600), (1344, 640), (1344, 756)], np.int32)], 1.); hill = cv2.GaussianBlur(hill, (0, 0), 1.2)[..., None]; a = b * (1 - hill) + orig * hill
    _, m = ground('year/wide.webp', [(345, 662), (420, 655), (505, 690), (600, 664), (660, 645), (712, 585), (770, 604), (900, 630), (1344, 636), (1344, 756), (330, 756), (240, 690)], [(430, 700), (560, 700), (700, 660), (760, 640), (900, 665), (1000, 720), (1150, 715), (1320, 742), (640, 742), (480, 742), (820, 650), (1090, 650), (1210, 700), (1060, 740), (740, 740)], 5)
    m = cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    m = without(m, [[(368, 648), (400, 618), (440, 590), (505, 640), (506, 655), (440, 660), (380, 656)], [(508, 668), (520, 632), (545, 610), (580, 620), (612, 640), (612, 668), (560, 676), (520, 678)], [(550, 552), (640, 560), (702, 604), (702, 632), (660, 648), (560, 612)],
        [(1262, 726), (1262, 660), (1244, 655), (1237, 640), (1237, 602), (1245, 600), (1250, 638), (1260, 646), (1260, 560), (1267, 554), (1276, 560), (1277, 646), (1286, 638), (1287, 598), (1297, 598), (1298, 640), (1290, 656), (1277, 662), (1277, 726)], [(982, 698), (982, 676), (973, 670), (972, 650), (978, 648), (981, 664), (982, 624), (990, 624), (991, 664), (994, 648), (1000, 648), (999, 672), (991, 678), (991, 698)], [(1115, 687), (1115, 674), (1110, 668), (1111, 659), (1115, 664), (1115, 647), (1120, 647), (1121, 664), (1125, 660), (1125, 670), (1121, 674), (1121, 687)], [(1163, 690), (1163, 674), (1153, 668), (1152, 652), (1158, 652), (1162, 664), (1162, 627), (1170, 627), (1171, 664), (1174, 652), (1180, 652), (1179, 670), (1171, 676), (1171, 690)]])
    L = [(125, 560, 110, .9), (428, 480, 90, .7), (510, 555, 100, .9), (440, 630, 90, .5), (220, 680, 100, .6)]; im = snowed(a, m, L); im = caught(im, [(0, 268)] + [(x, y + 3) for x, y in RIDGE[1:]] + [(690, 600), (600, 560), (520, 520), (440, 480), (436, 400), (130, 376), (125, 430), (0, 440)], L)
    im = drifts(im, [(RIDGE, 3, 11, 7), ([(20, 276), (110, 276)], 4, 12, 13), ([(240, 318), (345, 342)], 4, 11, 13), ([(440, 392), (478, 400)], 3, 9, 11), ([(545, 480), (582, 488)], 3, 9, 11),
        ([(133, 384), (200, 390), (300, 400), (428, 411)], 3.6, 6.4, 4), ([(168, 368), (197, 369)], 3, 5, 4), ([(222, 375), (258, 376)], 3, 5, 4), ([(304, 380), (339, 381)], 3, 5, 4), ([(374, 386), (412, 387)], 3, 5, 4), ([(40, 448), (62, 446)], 2.6, 4.4, 4), ([(0, 461), (40, 463)], 2.4, 4, 4), ([(490, 485), (506, 487)], 2.4, 4, 3), ([(424, 512), (478, 517)], 2.2, 3.8, 4), ([(452, 575), (490, 574)], 2.4, 4.2, 4), ([(526, 575), (556, 577)], 2.4, 4.2, 4), ([(560, 553), (572, 556)], 2.4, 4, 3), ([(622, 562), (637, 566)], 2.4, 4, 3), ([(652, 602), (697, 606)], 2.4, 4, 4),
        ([(1112, 536), (1118, 536)], 1.6, 2.8, 2), ([(1148, 513), (1270, 513)], 2, 3.6, 4), ([(1290, 535), (1344, 536)], 2, 3.4, 4), ([(842, 580), (912, 581)], 1.6, 2.8, 3), ([(956, 569), (1040, 569)], 1.6, 2.8, 3), ([(1263, 556), (1272, 556)], 2.6, 4.4, 3), ([(1239, 601), (1243, 601)], 2, 3.4, 2), ([(1289, 598), (1295, 598)], 2, 3.4, 2), ([(984, 625), (988, 625)], 1.6, 2.6, 2), ([(1164, 628), (1168, 628)], 1.6, 2.6, 2),
        ([(745, 688), (790, 669), (832, 670), (850, 684)], 4, 7, 5), ([(696, 682), (722, 672), (748, 682)], 3, 5, 4), ([(850, 712), (880, 698), (930, 702), (962, 716)], 4, 7, 5), ([(915, 684), (944, 680), (964, 688)], 3, 5, 4), ([(800, 734), (836, 724), (866, 734)], 3.4, 6, 5)], L)
    im = tree(im, 66, 742, 196, [(1, -.24, .2), (0, .10, .2), (3, .36, .24), (2, .56, .18)]); im = put(im, sheet('garland'), 281, 480, 94, -5.2)
    im = lights(im, [(158, 436), (200, 452), (250, 459), (300, 461), (350, 458), (395, 447), (420, 435)], 12, 16); return put(im, sheet('bow'), 283, 437, 30, -5)
if __name__ == '__main__':
    skies()
    for name, f in (('tall', tall), ('wide', wide)):
        im = Image.fromarray((f() * 255).clip(0, 255).round().astype(np.uint8)); im.save(P + f'year/{name}-christmas.webp', quality=82, method=6); print(name, im.size, os.path.getsize(P + f'year/{name}-christmas.webp') // 1024, 'KB')
