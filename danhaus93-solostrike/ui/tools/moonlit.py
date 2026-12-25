#!/usr/bin/env python3
"""Halloween's bats and spider in moonlight (3.9.46): nearly black on a nearly black violet, they were
hard to see. Each picture gets a pale edge, brighter where the moon stands, a soft glow round it, and
its own shading lifted. Run once, on the pictures as Gemini painted them (git show a1fd2fa:<path>)."""
import io, subprocess, sys
import numpy as np, cv2
from PIL import Image

ROOT = subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], text=True).strip()
HOL = 'danhaus93-solostrike/ui/public/holiday/'
OLD = 'a1fd2fa'
PAD = 5                                                      # room for the glow round each picture
EDGE = np.array([226, 206, 255], np.float32) / 255           # the moon's light
GLOW = np.array([150, 92, 255], np.float32) / 255


def moonlit(cell):
    """one picture, straight alpha, 0..1 -> the same with PAD more on every side"""
    k = 4
    a = cv2.copyMakeBorder(cell, PAD, PAD, PAD, PAD, cv2.BORDER_CONSTANT)
    h, w = a.shape[:2]
    pm = a.copy(); pm[..., :3] *= a[..., 3:]
    pm = cv2.resize(pm, (w * k, h * k), interpolation=cv2.INTER_CUBIC).clip(0, 1)
    A = pm[..., 3]; rgb = pm[..., :3] / np.maximum(A, 1e-3)[..., None]
    solid = (A > 0.45).astype(np.uint8)
    out = cv2.dilate(solid, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * k + 1, 2 * k + 1)))   # an edge one pixel wide
    soft = cv2.GaussianBlur(solid.astype(np.float32), (0, 0), 1.6 * k)
    gy = cv2.Sobel(soft, cv2.CV_32F, 0, 1); gx = cv2.Sobel(soft, cv2.CV_32F, 1, 0); n = np.hypot(gx, gy) + 1e-6
    up = np.clip((gy * 0.9 + gx * 0.35) / n, 0, 1)                                                    # facing the moon, up and to the left
    edge = cv2.GaussianBlur(out.astype(np.float32), (0, 0), 0.45 * k) * (0.5 + 0.5 * up)
    halo = cv2.GaussianBlur(out.astype(np.float32), (0, 0), 1.7 * k) * 0.55
    body = np.clip(rgb * 1.08 + np.array([10, 4, 20], np.float32) / 255, 0, 1)
    inner = np.clip((cv2.GaussianBlur(1 - solid.astype(np.float32), (0, 0), 1.1 * k) - 0.12) * 1.5, 0, 1) * up   # and the light just inside it
    body = body * (1 - 0.34 * inner[..., None]) + EDGE * (0.34 * inner[..., None])
    C = np.zeros_like(rgb); T = np.zeros_like(A)
    for col, al in ((GLOW, halo), (EDGE, edge), (body, np.clip(A, 0, 1))):
        al = np.clip(al, 0, 1); C = C * (1 - al[..., None]) + col * al[..., None]; T = T * (1 - al) + al
    full = np.dstack([C, T]); full = cv2.resize(full, (w, h), interpolation=cv2.INTER_AREA)
    full[..., :3] /= np.maximum(full[..., 3:], 1e-3)
    return full.clip(0, 1)


def sheet(name, cells):
    src = Image.open(io.BytesIO(subprocess.check_output(['git', '-C', ROOT, 'show', f'{OLD}:{HOL}{name}.webp']))).convert('RGBA')
    im = np.asarray(src, np.float32) / 255
    done = [moonlit(im[y:y + h, x:x + w]) for x, y, w, h in cells]
    H = max(d.shape[0] for d in done); W = sum(d.shape[1] for d in done) + 2 * (len(done) - 1)
    out = np.zeros((H, W, 4), np.float32); x = 0; rects = []
    for d in done:
        out[:d.shape[0], x:x + d.shape[1]] = d; rects.append([x, 0, d.shape[1], d.shape[0]]); x += d.shape[1] + 2
    p = f'{ROOT}/{HOL}{name}.webp'
    Image.fromarray((out * 255).round().astype(np.uint8), 'RGBA').save(p, 'WEBP', quality=92, alpha_quality=96, method=6)
    print(name, rects)


sheet('bat', [[0, 0, 90, 53], [92, 0, 90, 53]])
sheet('spider', [[0, 0, 64, 42]])
