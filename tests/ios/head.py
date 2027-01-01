#!/usr/bin/env python3
"""Does the header stand still while the page scrolls under it? In Mobile Safari, in Apple's iPhone simulator.

    python3 tests/ios/head.py NAME=DIST [NAME=DIST …] [--out FOLDER]      (on a Mac with Xcode)

u/DarkRoastJedi's BareBones is the first look of LoneStrike Cash in which the whole page scrolls on a phone. Gavin: "The
header is jittery/jumpy when scrolling!" The page is put at one place after another, and each time the picture of the
simulator says how many dots the header is away from where it stood at first. Then a finger drags it, filmed.
"""
import base64, hashlib, http.server, io, json, os, re, socketserver, subprocess, sys, threading, time, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'ui'))
import test_barebones_browser as B          # noqa: E402
import test_cards_browser as T              # noqa: E402
import numpy as np                          # noqa: E402
from PIL import Image                       # noqa: E402

OUT = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else '/tmp/head'
DISTS = [a.split('=', 1) for a in sys.argv[1:] if '=' in a]
os.makedirs(OUT, exist_ok=True)
LOOKS = {'BareBones': ('bch', 'bare', {}), 'cards below each other': ('btc', 'classic', {'ss_carousel_enabled_v1': 'false'})}
WALK = """<script>(() => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)), two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
 (async () => { while (!document.querySelector('.bare .bb-hero, .ss-card')) await wait(200); await wait(1500); let n = 0;
  for (;;) { const w = await (await fetch('/walk/next?n=' + n)).json(); if (w.stop) return; if (w.y != null) { window.scrollTo(0, w.y); await two(); await wait(180); }
   const h = document.querySelector('.bb-top, .ss-app-header').getBoundingClientRect(); n = w.n; await fetch('/walk/at?' + new URLSearchParams({ n, y: window.scrollY, top: h.top, height: h.height, tall: document.documentElement.scrollHeight, inner: innerHeight, dpr: devicePixelRatio, ua: navigator.userAgent })); } })(); })()</script>"""


class Walk:
    """where the page shall go, and where it says it is"""
    def __init__(self): self.n, self.y, self.at, self.stop, self.c = 0, None, {}, False, threading.Condition()

    def go(self, y):
        with self.c:
            self.n += 1; self.y = y; self.c.notify_all(); self.c.wait_for(lambda: int(self.at.get('n', -1)) == self.n, 30)
            return dict(self.at) if int(self.at.get('n', -1)) == self.n else None


def serve(dist, look):
    coin, theme, more = LOOKS[look]; walk = Walk(); st = B.state() if coin == 'bch' else T.state('btc')
    keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_lang_v1': 'en', 'ss_theme_v1': theme, 'ss_performance_mode_v1': 'true', **more}
    answers = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress'], 'ok': True}, '/api/health/detailed': T.HEALTH, '/api/ports': {'main': '3335', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'sv2Pubkey': 'x', 'platform': 'umbrel', 'coin': coin, **(B.PORTS if coin == 'bch' else {})},
               '/api/health': {'status': 'healthy'}, '/api/stratum/health': {'status': 'healthy', 'ports': {}}, '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}, '/api/daily': {'days': []}, '/api/hunt-shares': T.hunt_shares(st) if coin == 'btc' else {'now': 0, 'names': [], 'shares': []}, **(B.SAYS if coin == 'bch' else {})}

    class H(http.server.SimpleHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'
        def __init__(self, *a): super().__init__(*a, directory=dist)
        def log_message(self, *a): pass
        def say(self, body, kind='application/json'):
            body = body if isinstance(body, bytes) else body.encode(); self.send_response(200); self.send_header('Content-Type', kind); self.send_header('Content-Length', str(len(body))); self.send_header('Cache-Control', 'no-store'); self.end_headers(); self.wfile.write(body)
        def do_POST(self): self.rfile.read(int(self.headers.get('Content-Length') or 0)); self.say('{"ok":true}')
        def do_GET(self):
            url = urllib.parse.urlsplit(self.path); ask = dict(urllib.parse.parse_qsl(url.query))
            if url.path == '/api/ws':
                key = base64.b64encode(hashlib.sha1((self.headers['Sec-WebSocket-Key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
                self.send_response(101); self.send_header('Upgrade', 'websocket'); self.send_header('Connection', 'Upgrade'); self.send_header('Sec-WebSocket-Accept', key); self.end_headers()
                body = json.dumps({'type': 'STATE_UPDATE', 'data': st}).encode(); self.close_connection = True
                try:
                    while not walk.stop:      # the pool tells its state again and again, as it does
                        self.wfile.write(b'\x81\x7f' + len(body).to_bytes(8, 'big') + body); self.wfile.flush(); time.sleep(3)
                except OSError: pass
                return None
            if url.path == '/walk/next':
                with walk.c:
                    walk.c.wait_for(lambda: walk.n != int(ask['n']) or walk.stop, 25)
                    return self.say(json.dumps({'stop': walk.stop, 'n': walk.n, 'y': walk.y if walk.n != int(ask['n']) else None}))
            if url.path == '/walk/at':
                with walk.c: walk.at = ask; walk.c.notify_all()
                return self.say('{}')
            if url.path.startswith('/api/'): return self.say(json.dumps(answers.get(url.path, {'ok': True})))
            if url.path == '/coin.js': return self.say(f"window.__LS_COIN='{coin}';", 'application/javascript')
            if url.path == '/sw.js': return self.say('', 'application/javascript')
            if url.path in ('/', '/index.html'):
                s = open(os.path.join(dist, 'index.html'), encoding='utf-8').read()
                return self.say(s.replace('<head>', '<head><script>for (const [k, v] of Object.entries(' + json.dumps(keep) + ')) localStorage.setItem(k, v);</script>', 1).replace('</body>', WALK + '</body>', 1), 'text/html; charset=utf-8')
            return super().do_GET()
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, walk


def sim(*a, **k): return subprocess.run(['xcrun', 'simctl', *a], check=True, capture_output=True, text=True, **k).stdout


def phone():
    have = json.loads(sim('list', 'devices', 'available', '--json'))['devices']; best = None
    for run, them in have.items():
        m = re.search(r'iOS-(\d+)-(\d+)', run)
        for d in them:
            if m and re.fullmatch(r'iPhone \d\d( Pro)?', d['name']): best = max(best or (0, 0, '', ''), (int(m[1]), int(m[2]), d['name'], d['udid']))
    print('every iOS here:', sorted({re.sub(r'.*SimRuntime\.', '', r) for r, t in have.items() if t}), '→', best[:3], flush=True); return best


def shot(udid, name):
    f = os.path.join(OUT, name); sim('io', udid, 'screenshot', '--type=png', f); return Image.open(f).convert('RGB')


def band(im, top, height):
    """the header's own words, which are the same in every picture: as rows of light and dark"""
    a = np.asarray(im.convert('L'), dtype=np.int16); w = a.shape[1]; return a[:, int(w * .05):int(w * .6)]


def found(ref, y0, y1, a, most=12):
    """how many dots lower (+) or higher (-) those words stand in this picture"""
    gaps = {d: float(np.abs(ref[y0:y1] - a[y0 + d:y1 + d]).mean()) for d in range(-most, most + 1)}; d = min(gaps, key=gaps.get); return d, round(gaps[d], 2)


def show(name, im):
    """a small picture in the log: what GitHub keeps can't be fetched from everywhere"""
    b = io.BytesIO(); im.save(b, 'JPEG', quality=72); print(f'PIC {name} {base64.b64encode(b.getvalue()).decode()}', flush=True)


def main():
    *what, udid = phone(); print('starting it …', flush=True); t = time.time()
    subprocess.run(['xcrun', 'simctl', 'boot', udid], capture_output=True); subprocess.run(['xcrun', 'simctl', 'bootstatus', udid, '-b'], capture_output=True, timeout=900); print(f'up after {time.time() - t:.0f} s', flush=True)
    worst = {}
    for look in LOOKS:
        for name, dist in DISTS:
            srv, walk = serve(dist, look); tag = re.sub(r'\W+', '-', f'{name}-{look}'); sim('openurl', udid, f'http://127.0.0.1:{srv.server_address[1]}/')
            at = None
            for _ in range(6):
                at = walk.go(0)
                if at: break
            if not at: print(f'{tag}: the page never came up', flush=True); show(tag, shot(udid, tag + '-none.png').resize((300, 650))); walk.stop = True; srv.shutdown(); continue
            print(f'\n== {name}, {look}: {at["ua"]}\n   the page is {at["tall"]} px tall, {at["inner"]} of them seen, the header {at["height"]} px', flush=True); dpr = float(at['dpr']); time.sleep(1.5)
            walk.go(400); time.sleep(2); walk.go(200); time.sleep(2)      # Safari's own bar gets out of the way
            first = shot(udid, tag + '-first.png'); a = band(first, 0, 0); rows = np.where((np.abs(np.diff(a, axis=1)).max(axis=1) > 60))[0]
            y0 = int(rows[rows > 50 * dpr][0]) if (rows > 50 * dpr).any() else int(60 * dpr); y1 = y0 + int(44 * dpr); off = []
            for y in list(range(201, 221)) + [333, 334, 335, 336, 401, 402]:
                at = walk.go(y); time.sleep(.15); im = shot(udid, f'{tag}-{y}.png'); d, gap = found(a, y0, y1, band(im, 0, 0)); off.append((y, d, gap, round(float(at['top']), 2) if at else None))
            print('   scrolled to → dots away from its place (how sure: 0 is the same picture) · what the page itself believes', flush=True); print('   ' + '  '.join(f'{y}:{d:+d}({g})·{b}' for y, d, g, b in off), flush=True)
            ds = [d for _, d, g, _ in off if g < 12]; worst[name, look] = (min(ds), max(ds)) if ds else None; print(f'   → between {min(ds):+d} and {max(ds):+d} dots, at {dpr:.0f} dots a px' if ds else '   → nothing to measure', flush=True)
            odd = max(off, key=lambda o: abs(o[1])); w, h = first.size
            show(f'{tag}-at-{odd[0]}', Image.open(os.path.join(OUT, f'{tag}-{odd[0]}.png')).convert('RGB').crop((0, 0, w, int(h * .2)))); show(f'{tag}-whole', first.resize((int(w / 3.2), int(h / 3.2))))
            drag(udid, tag, a, y0, y1, (w / dpr, h / dpr))
            walk.stop = True
            with walk.c: walk.c.notify_all()
            srv.shutdown()
    print('\nin short:', {f'{k[0]}, {k[1]}': v for k, v in worst.items()}, flush=True)


def drag(udid, tag, ref, y0, y1, size):
    """a finger drags the page up and down; in every frame of the film: where is the header?"""
    try: import imageio_ffmpeg
    except ImportError: return
    if subprocess.run(['which', 'idb'], capture_output=True).returncode: print('   (no finger here: idb is missing)', flush=True); return
    film = os.path.join(OUT, tag + '.mp4'); rec = subprocess.Popen(['xcrun', 'simctl', 'io', udid, 'recordVideo', '--codec', 'h264', '--force', film], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(2); w, h = size
    for a, b, s in ((.75, .35, 3), (.35, .7, 3), (.75, .3, .4), (.35, .7, .4)):
        r = subprocess.run(['idb', 'ui', 'swipe', '--udid', udid, '--duration', str(s), '--delta', '1', str(int(w * .5)), str(int(h * a)), str(int(w * .5)), str(int(h * b))], capture_output=True, text=True, timeout=60)
        if r.returncode: print('   (the finger failed:', r.stderr.strip()[-200:], ')', flush=True); break
        time.sleep(1.2)
    rec.send_signal(2); rec.wait(30); out = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-i', film, '-vf', 'format=gray', '-f', 'rawvideo', '-'], capture_output=True).stdout
    W, H = Image.open(os.path.join(OUT, tag + '-first.png')).size; n = len(out) // (W * H); seen = {}
    if not n: print('   (the film is empty or has another size)', flush=True); return
    fr = np.frombuffer(out[:n * W * H], dtype=np.uint8).reshape(n, H, W); last, moved = None, 0; r2 = ref
    for f in fr:
        a = f[:, int(W * .05):int(W * .6)].astype(np.int16); low = f[int(H * .3):int(H * .8)]
        if last is not None and np.abs(low.astype(np.int16) - last).mean() > .5: moved += 1; d, g = found(r2, y0, y1, a); seen[d if g < 14 else '?'] = seen.get(d if g < 14 else '?', 0) + 1
        last = low.astype(np.int16)
    print(f'   under a finger: {n} frames, the page moves in {moved} of them; the header stands (dots: frames)', dict(sorted(seen.items(), key=lambda x: str(x[0]))), flush=True)


if __name__ == '__main__':
    main()
