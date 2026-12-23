#!/usr/bin/env python3
"""Jade Temple's green fire, twelve pictures of it side by side, drawn in a browser the way Pulse's deck draws its own
(flames() in src/components/looks/decks.js).  flame.py /usr/bin/google-chrome"""
import base64, io, os, sys
from PIL import Image
from playwright.sync_api import sync_playwright
JS = r"""() => { const TAU = Math.PI * 2, N = 12, W = 96, H = 144, all = document.createElement('canvas'); all.width = W * N; all.height = H; const A = all.getContext('2d');
for (let i = 0; i < N; i++) { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), a = (i / N) * TAU; c.translate(W / 2, H - 6); c.globalCompositeOperation = 'lighter';
  const tongue = (w, h, lean, cols) => { const g = c.createRadialGradient(0, -h * 0.22, 0, 0, -h * 0.34, h * 0.78); cols.forEach(([q, v]) => g.addColorStop(q, v)); c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-w * 1.25, -h * 0.05, -w * 0.95, -h * 0.46, -w * 0.28 + lean * 0.5, -h * 0.66); c.quadraticCurveTo(lean * 0.6, -h * 0.82, lean, -h); c.quadraticCurveTo(w * 0.32 + lean, -h * 0.72, w * 0.62, -h * 0.5); c.bezierCurveTo(w * 1.15, -h * 0.3, w * 1.1, -h * 0.03, 0, 0); c.fill(); };
  c.filter = 'blur(2.4px)'; tongue(27, 118 + 9 * Math.sin(a), 9 * Math.sin(a + 1), [[0, 'rgba(150,255,200,.95)'], [0.45, 'rgba(38,214,134,.78)'], [1, 'rgba(6,110,66,0)']]);
  c.filter = 'blur(1.2px)'; c.save(); c.translate(7 * Math.sin(a * 2 + 2), 0); tongue(14, 76 + 13 * Math.sin(a * 2 + 0.6), -7 * Math.cos(a), [[0, 'rgba(255,255,236,.98)'], [0.5, 'rgba(190,255,206,.85)'], [1, 'rgba(70,235,150,0)']]); c.restore(); A.drawImage(cv, i * W, 0); }
return all.toDataURL('image/png').split(',')[1]; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=sys.argv[1] if len(sys.argv) > 1 else '/usr/bin/google-chrome'); g = b.new_page(); g.goto('about:blank'); im = Image.open(io.BytesIO(base64.b64decode(g.evaluate(JS)))); b.close()
to = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'jade', 'flame.webp'); im.save(to, 'WEBP', quality=84, alpha_quality=88, method=6); print(to, im.size, os.path.getsize(to) // 1024, 'KB')
