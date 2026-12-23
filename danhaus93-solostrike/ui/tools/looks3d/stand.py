import base64, functools, http.server, io, socketserver, threading, os
from playwright.sync_api import sync_playwright
from PIL import Image
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory='/home/claude/scan/stand3d')); port = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
PUB = '/home/claude/ls-cashlooks/danhaus93-solostrike/ui/public/'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-networking'])
    for look in ('vault', 'note'):
        pg = b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:400])); pg.on('console', lambda m: m.type == 'error' and errs.append(m.text[:400])); pg.goto(f'http://127.0.0.1:{port}/stand.html?look={look}')
        try: pg.wait_for_function('window.ready', timeout=90000)
        except Exception as e: print(look, errs[:3]); continue
        im = Image.open(io.BytesIO(base64.b64decode(pg.evaluate("document.getElementById('c').toDataURL('image/png')").split(',')[1]))).convert('RGBA'); import numpy as np
        a = np.asarray(im).astype(np.float32); pm = np.dstack([a[..., :3] * a[..., 3:] / 255, a[..., 3]]); im2 = [Image.fromarray(pm[..., i]).resize((1086, 1308), Image.BOX) for i in range(4)]; q = np.dstack([np.asarray(z) for z in im2]); A = q[..., 3:]; q[..., :3] = np.where(A > 1, q[..., :3] * 255 / np.maximum(A, 1), 0); out = Image.fromarray(q.clip(0, 255).round().astype(np.uint8), 'RGBA'); out.save(PUB + look + '/stand.webp', quality=88, method=6, alpha_quality=95); print(look, out.size, os.path.getsize(PUB + look + '/stand.webp') // 1024, 'KB', errs[:2])
        t = Image.new('RGB', out.size, (20, 34, 28) if look == 'vault' else (223, 232, 212)); t.paste(out, (0, 0), out); t.save(f'/tmp/steam/looks/stand-{look}.png')
    b.close()
