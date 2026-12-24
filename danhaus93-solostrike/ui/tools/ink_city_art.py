#!/usr/bin/env python3
"""The mining town the lightning strikes in Greenback (src/components/looks/strikes.js), out of Gavin's sheet of three
engravings, ink on white (Gemini, Dec 24 2026): the mine's tower, a bank of storm clouds and a street of the town. What
the lines enclose is paper, so that one thing can stand in front of another; and what is struck has its negative too,
paper lines on ink, which is how it looks while it is: the tower's beside it, the street's things in two rows under it,
neighbors never in the same row, so that each can be drawn without the next one.

    python3 tools/ink_city_art.py SHEET4.png       SHEET4: the sheet, four times as large
writes public/note/{headframe,town,clouds}.webp and prints where the masts end, for strikes.js."""
import os, sys
import cv2
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'note'); INK, PAPER = np.array([18, 58, 43], np.float32) / 255, np.array([239, 244, 230], np.float32) / 255
def smooth(v, a, b): q = np.clip((v - a) / (b - a), 0, 1); return q * q * (3 - 2 * q)
def fit(a, w, h): return cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), s)
def save(rgb, al, name, q=84):
    a = np.dstack([np.clip(rgb, 0, 1), np.clip(al, 0, 1)]); Image.fromarray((a * 255).round().astype(np.uint8), 'RGBA').save(f'{OUT}/{name}.webp', quality=q, alpha_quality=92, method=6); print(name, a.shape[1::-1], os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
def both(A, al): q = np.clip(A / np.maximum(al, .02), 0, 1)[..., None]; return INK * q + PAPER * (1 - q), PAPER * q + INK * (1 - q)


class Piece:
    """a part of the sheet: x, y where it begins and w, h how large it is there; k: the scale its outlines below are given in"""
    def __init__(self, g, x, y, w, h, k):
        self.k = 4 / k; c = g[round(y * 4):round((y + h) * 4), round(x * 4):round((x + w) * 4)]; self.A = np.clip((.955 - c) / (.955 - .34), 0, 1); self.A[self.A < .06] = 0; self.h, self.w = c.shape
    def fill(self, *shapes, soft=1.6):
        m = np.zeros((self.h, self.w), np.uint8)
        for s in shapes:
            if s[0] == 'o': cv2.circle(m, (round(s[1] * self.k), round(s[2] * self.k)), round(s[3] * self.k), 255, -1, cv2.LINE_AA)
            else: cv2.fillPoly(m, [np.round(np.array(s, np.float32) * self.k).astype(np.int32)], 255, cv2.LINE_AA)
        return blur(m.astype(np.float32) / 255, soft)
    def reach(self, r=17):
        """as far as the lines themselves go, and what lies between them"""
        m = (blur(self.A, 3) > .10).astype(np.uint8); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r * 3, r * 3))); return blur(cv2.erode(m, np.ones((3, 3), np.uint8)).astype(np.float32), 1.4)


if __name__ == '__main__':
    G = cv2.imread(sys.argv[1], cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255

    # the mine: its tower on the rocks, over the mouth of it. The rocks run out into the paper at both sides, as he has them
    P = Piece(G, 84, 70, 374, 604, 2.4)
    tower = [(350, 220), (352, 163), (394, 148), (412, 116), (450, 101), (488, 112), (486, 22), (498, 18), (586, 88), (584, 132), (641, 186), (645, 240), (626, 244), (630, 480), (640, 640), (662, 638), (749, 676), (752, 735), (743, 742), (744, 940), (100, 940), (76, 810), (136, 716), (214, 566), (302, 410), (376, 278), (410, 236)]
    rocks = [(0, 662), (22, 640), (44, 631), (84, 641), (124, 668), (150, 700), (335, 806), (640, 850), (760, 812), (812, 787), (900, 808), (900, 1190), (872, 1290), (850, 1350), (800, 1404), (720, 1449), (330, 1449), (150, 1424), (92, 1385), (52, 1290), (0, 1180)]
    side = np.minimum(np.arange(P.w), P.w - 1 - np.arange(P.w)).astype(np.float32)[None, :]; foot = (P.h - 1 - np.arange(P.h)).astype(np.float32)[:, None]
    body = np.maximum(P.fill(tower), P.fill(rocks, soft=9) * smooth(side, 8, 150) * smooth(foot, 0, 30)); A = P.A * smooth(side, 0, 90); al = np.maximum(A, body)
    h = 720; w = round(h * P.w / P.h); A, al = fit(A, w, h), fit(al, w, h); p, n = both(A, al); save(np.hstack([p, n]), np.hstack([al, al]), 'headframe'); print(f'  tower: [{w / h:.4f}, {492 / 2.4 / 374:.4f}, {18 / 2.4 / 604:.4f}]')

    # the clouds, with the sky round them; at their edge they give way to the lines the card draws
    P = Piece(G, 512, 92, 744, 292, 2.4); D = blur(fit(P.A, P.w // 8, P.h // 8), 3.2); m = cv2.morphologyEx((D > .07).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))); q = cv2.distanceTransform(cv2.copyMakeBorder(m, 1, 1, 1, 1, cv2.BORDER_CONSTANT), cv2.DIST_L2, 5)[1:-1, 1:-1]
    body = np.clip(cv2.resize(smooth(blur(q, 3), 1, 22), (P.w, P.h), interpolation=cv2.INTER_CUBIC), 0, 1); al = np.maximum(P.A, body); h = 440; w = round(h * P.w / P.h); A, al = fit(P.A, w, h), fit(al, w, h); save(both(A, al)[0], al, 'clouds', 80); print(f'  clouds: {w / h:.4f}')

    # the street: from the first pole to the end of the station. The wires go from the one to the other, and no further
    X0, X1, Y0, Y1 = 78, 1780, 34, 566; P = Piece(G, 512 + X0 / 2.64, 440 + Y0 / 2.64, (X1 - X0) / 2.64, (Y1 - Y0) / 2.64, 2.64)
    def at(pts): return [(x - X0, y - Y0) for x, y in pts]
    pole = [at([(103, 176), (116, 176), (117, 565), (102, 565)]), at([(72, 186), (147, 180), (147, 200), (72, 208)]), at([(72, 222), (147, 212), (147, 230), (72, 242)])]
    bank = [at([(116, 565), (112, 440), (146, 420), (147, 332), (162, 303), (276, 263), (392, 270), (477, 241), (480, 84), (489, 83), (508, 135), (506, 186), (490, 188), (489, 241), (602, 310), (661, 326), (646, 346), (647, 404), (680, 405), (664, 470), (656, 565)])]
    works = [('o', 752 - X0, 108 - Y0, 58), at([(732, 158), (768, 158), (770, 192), (730, 192)]), at([(627, 82), (690, 97), (706, 100), (706, 122), (690, 120), (632, 138)]), at([(697, 184), (780, 184), (776, 202), (815, 552), (658, 552), (716, 202)]), at([(757, 488), (850, 453), (895, 488), (895, 565), (757, 565)]), at([(836, 216), (897, 180), (957, 214), (952, 300), (978, 312), (972, 330), (978, 565), (820, 565), (834, 328), (820, 314), (842, 304)]), at([(972, 462), (1030, 453), (1059, 480), (1054, 565), (972, 565)]), at([(655, 545), (1060, 545), (1060, 566), (655, 566)])]
    tree = [at([(972, 266), (1008, 226), (1060, 232), (1072, 198), (1140, 173), (1216, 188), (1228, 218), (1292, 232), (1304, 290), (1352, 308), (1364, 350), (1347, 402), (1322, 420), (1330, 482), (1240, 480), (1182, 452), (1164, 482), (1162, 530), (1200, 566), (1056, 566), (1104, 530), (1110, 492), (1080, 462), (1072, 488), (1050, 462), (984, 442), (932, 402), (926, 370), (958, 340)]), at([(1060, 500), (1180, 486), (1250, 505), (1335, 520), (1335, 566), (1060, 566)])]
    station = [at([(1253, 566), (1253, 524), (1336, 524), (1336, 462), (1281, 456), (1386, 352), (1394, 342), (1402, 356), (1503, 380), (1503, 362), (1527, 362), (1527, 384), (1561, 396), (1556, 345), (1550, 290), (1580, 260), (1603, 178), (1609, 178), (1642, 260), (1662, 292), (1660, 346), (1666, 386), (1676, 386), (1779, 464), (1736, 472), (1736, 546), (1779, 546), (1779, 566)]), at([(1420, 288), (1433, 288), (1433, 566), (1420, 566)]), at([(1395, 300), (1456, 314), (1456, 330), (1395, 316)])]
    A = P.A * (1 - P.fill(at([(1668, 338), (1800, 338), (1800, 460), (1782, 460), (1688, 390), (1668, 380)]), soft=2)) * (1 - P.fill(at([(1740, 474), (1800, 474), (1800, 541), (1740, 541)]), soft=2)) * (1 - P.fill(at([(60, 160), (71, 160), (71, 260), (60, 260)]), soft=1))
    R = P.reach(); B = {k: np.minimum(P.fill(*v), R) for k, v in dict(pole=pole, bank=bank, works=works, tree=tree, station=station).items()}; al = np.maximum.reduce([A, *B.values()])
    near = {k: P.fill(*v, soft=1) for k, v in dict(pole=pole, bank=bank, works=works, tree=tree, station=station).items()}; grow = np.ones((9, 9), np.uint8); own = {k: cv2.dilate(v, grow) for k, v in near.items()}
    own['works'] *= 1 - near['tree']; own['station'] *= 1 - near['tree'] * (1 - near['station']); own['bank'] *= 1 - near['works'] * (1 - near['bank']); own['pole'] = np.maximum(own['pole'], 0)
    h = 344; w = round(h * P.w / P.h); rows = [(both(fit(A, w, h), fit(al, w, h))[0], fit(al, w, h))]
    for ks in (('pole', 'works', 'station'), ('bank', 'tree')): m = np.maximum.reduce([own[k] for k in ks]); q = np.maximum.reduce([np.minimum(np.maximum(A, B[k]), own[k]) for k in ks]); rows.append((both(fit(A * m, w, h), fit(np.maximum(q, 0), w, h))[1], fit(q, w, h)))
    save(np.vstack([r[0] for r in rows]), np.vstack([r[1] for r in rows]), 'town'); W, H = X1 - X0, Y1 - Y0
    print(f'  street: {w / h:.4f}, houses:', '[' + ', '.join(f'[{(a - X0) / W:.4f}, {(b - X0) / W:.4f}, {(x - X0) / W:.4f}, {(y - Y0) / H:.4f}, {r}]' for a, b, x, y, r in ((78, 149, 109, 177, 1), (103, 684, 484, 84, 2), (622, 1064, 752, 50, 1), (920, 1370, 1142, 173, 2), (1250, 1780, 1606, 179, 1))) + ']')
