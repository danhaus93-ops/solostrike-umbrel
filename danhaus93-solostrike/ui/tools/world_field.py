#!/usr/bin/env python3
"""public/looks/world.webp: how far every point of the globe is from a coast, for the shaders
of LoneStrike Cash's own two globes (src/components/looks/globes.js). Grey 128 is the coast,
lighter is land, darker is sea, 40 pixels of the 2048 x 1024 map from end to end of the scale.
On the globe a degree of longitude is shorter towards the poles, and the distances allow for it.

    pip install numpy opencv-python-headless pillow; python3 tools/world_field.py"""
import json, os, pathlib
import cv2, numpy as np
from PIL import Image

UI = pathlib.Path(__file__).resolve().parent.parent
W, H, REACH, S = 2048, 1024, 40.0, 2          # S: drawn twice as large, for even edges
topo = json.load(open(UI / 'public/world-atlas-land-50m.json')); (sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']
arcs = []
for a in topo['arcs']:
    p = np.cumsum(np.array(a, float), 0); arcs.append(p * [sx, sy] + [tx, ty])
mask = np.zeros((H * S, W * S), np.uint8)
def ring(ix):
    out = []
    for i in ix:
        a = arcs[~i][::-1] if i < 0 else arcs[i]; out.extend(a if not out else a[1:])
    return np.array(out)
def draw(poly, value):
    # cut where it crosses the map's edge
    lon = poly[:, 0].copy(); cuts = np.where(np.abs(np.diff(lon)) > 180)[0] + 1
    for part in np.split(poly, cuts):
        if len(part) > 2:
            pts = np.stack([(part[:, 0] + 180) / 360 * W * S, (90 - part[:, 1]) / 180 * H * S], 1); cv2.fillPoly(mask, [np.round(pts * 16).astype(np.int32)], value, cv2.LINE_8, 4)
for g in topo['objects']['land']['geometries']:
    for poly in ([g['arcs']] if g['type'] == 'Polygon' else g['arcs']):
        draw(ring(poly[0]), 255)
        for hole in poly[1:]: draw(ring(hole), 0)
mask[int(H * S * .965):] = 255                 # the land round the South Pole
field = np.zeros((H, W), np.float32); band = 16
for y0 in range(0, H, band):
    lat = (0.5 - (y0 + band / 2) / H) * np.pi; k = max(np.cos(lat), 0.06); pad = int(REACH + 8)
    a, b = max(0, y0 - pad), min(H, y0 + band + pad); m = mask[a * S:b * S]; m = np.hstack([m[:, -256 * S:], m, m[:, :256 * S]])       # it goes on round the globe
    w = max(8, int(round((W + 512) * S * k))); q = (cv2.resize(m, (w, m.shape[0]), interpolation=cv2.INTER_AREA) > 127).astype(np.uint8)
    d = cv2.distanceTransform(q, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - q, cv2.DIST_L2, 5)
    d = cv2.resize(d, (W + 512, b - a), interpolation=cv2.INTER_AREA) / S; field[y0:y0 + band] = d[y0 - a:y0 - a + band, 256:-256]
field = cv2.GaussianBlur(field, (0, 0), 0.7); grey = np.clip(128 + field / REACH * 127, 0, 255).round().astype(np.uint8)
out = UI / 'public/looks/world.webp'; Image.fromarray(grey).convert('RGB').save(out, 'WEBP', quality=90, method=6); print(out, grey.shape, os.path.getsize(out) // 1024, 'KB')
