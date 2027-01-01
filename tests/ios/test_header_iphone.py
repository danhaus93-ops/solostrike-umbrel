#!/usr/bin/env python3
"""The header stands still while the page scrolls under it: in Mobile Safari, in Apple's iPhone simulator, under a finger.

    python3 tests/ios/test_header_iphone.py --dist DIST [--out FOLDER] [--look bare|cards] [--may-move]      (a Mac with Xcode)

Gavin, on BareBones: "The header is jittery/jumpy when scrolling!" Chrome had no trouble with it, and neither had Safari's
engine on Linux, whose pictures don't come from what the screen shows. In 3.9.71 the header was up to 4 dots away from its
place at 12 of 16 places (body and #root were clipped one way only, see global.css); tests/ui looks for that cause.

The page is the real one on a stand-in pool. Apple's own test tools move the finger (finger/, built with xcodegen): a page
that a script scrolls stops on whole pixels, under a finger it also stops between them. At each place the picture of the
screen says how many dots the header is away from where it stood at first.
  --may-move: only say it (to look at a build that is known to shake)
"""
import argparse, base64, hashlib, http.server, io, json, os, re, shutil, socketserver, subprocess, sys, threading, time, urllib.parse      # noqa: E401

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(os.path.dirname(HERE), 'ui'))
import numpy as np                          # noqa: E402
from PIL import Image                       # noqa: E402
import test_barebones_browser as B          # noqa: E402
import test_cards_browser as T              # noqa: E402

LOOKS = {'bare': ('BareBones', 'bch', 'bare', {}), 'cards': ('the cards below each other', 'btc', 'classic', {'ss_carousel_enabled_v1': 'false'})}
# the page tells that it is there, and where it came to rest
TELL = """<script>(() => { const say = (w, q) => fetch(`/tell/${w}?` + new URLSearchParams(q)), head = () => document.querySelector('.bb-top, .ss-app-header').getBoundingClientRect();
 const t = setInterval(() => { if (!document.querySelector('.bare .bb-hero, .ss-card')) return; clearInterval(t); setTimeout(() => say('here', { dpr: devicePixelRatio, ua: navigator.userAgent, tall: document.documentElement.scrollHeight }), 1500); }, 200);
 addEventListener('scroll', () => { clearTimeout(window.__t); window.__t = setTimeout(() => say('rest', { y: visualViewport.pageTop, top: head().top }), 60); }, { passive: true }); })()</script>"""


def serve(dist, look):
    """→ server, what the page told"""
    _, coin, theme, more = LOOKS[look]; st = B.state() if coin == 'bch' else T.state('btc'); told = {'here': None, 'rest': [], 'stop': False}
    keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_lang_v1': 'en', 'ss_theme_v1': theme, 'ss_performance_mode_v1': 'true', **more}
    ports = {'main': '3335', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'sv2Pubkey': 'x', 'platform': 'umbrel', 'coin': coin, **(B.PORTS if coin == 'bch' else {})}
    answers = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress'], 'ok': True}, '/api/health/detailed': T.HEALTH, '/api/ports': ports, '/api/health': {'status': 'healthy'}, '/api/stratum/health': {'status': 'healthy', 'ports': {}},
               '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}, '/api/daily': {'days': []}, '/api/hunt-shares': T.hunt_shares(st) if coin == 'btc' else {'now': 0, 'names': [], 'shares': []}, **(B.SAYS if coin == 'bch' else {})}

    class Pool(http.server.SimpleHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'

        def __init__(self, *a): super().__init__(*a, directory=dist)

        def log_message(self, *a): pass

        def handle(self):
            try: super().handle()
            except OSError: pass      # the phone hung up

        def say(self, body, kind='application/json'):
            body = body.encode(); self.send_response(200)
            for k, v in (('Content-Type', kind), ('Content-Length', str(len(body))), ('Cache-Control', 'no-store')): self.send_header(k, v)
            self.end_headers(); self.wfile.write(body)

        def do_POST(self): self.rfile.read(int(self.headers.get('Content-Length') or 0)); self.say('{"ok":true}')

        def do_GET(self):
            url = urllib.parse.urlsplit(self.path); ask = dict(urllib.parse.parse_qsl(url.query))
            if url.path == '/api/ws':
                key = base64.b64encode(hashlib.sha1((self.headers['Sec-WebSocket-Key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode(); self.send_response(101)
                for k, v in (('Upgrade', 'websocket'), ('Connection', 'Upgrade'), ('Sec-WebSocket-Accept', key)): self.send_header(k, v)
                self.end_headers(); self.close_connection = True; body = json.dumps({'type': 'STATE_UPDATE', 'data': st}).encode()
                while not told['stop']: self.wfile.write(b'\x81\x7f' + len(body).to_bytes(8, 'big') + body); self.wfile.flush(); time.sleep(3)      # the pool tells its state again and again, as it does
            elif url.path == '/tell/here': told['here'] = ask; self.say('{}')
            elif url.path == '/tell/rest': told['rest'].append((time.time(), float(ask['y']))); self.say('{}')
            elif url.path.startswith('/api/'): self.say(json.dumps(answers.get(url.path, {'ok': True})))
            elif url.path == '/coin.js': self.say(f"window.__LS_COIN='{coin}';", 'application/javascript')
            elif url.path == '/sw.js': self.say('', 'application/javascript')
            elif url.path in ('/', '/index.html'):
                s = open(os.path.join(dist, 'index.html'), encoding='utf-8').read(); first = '<head><script>for (const [k, v] of Object.entries(' + json.dumps(keep) + ')) localStorage.setItem(k, v);</script>'
                self.say(s.replace('<head>', first, 1).replace('</body>', TELL + '</body>', 1), 'text/html; charset=utf-8')
            else: super().do_GET()
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), Pool); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, told


def sim(*a, seconds=180): return subprocess.run(['xcrun', 'simctl', *a], check=True, capture_output=True, text=True, timeout=seconds).stdout


def phone():
    """the newest iPhone there is, started"""
    have = json.loads(sim('list', 'devices', 'available', '--json'))['devices']; best = None
    for run, them in have.items():
        m = re.search(r'iOS-(\d+)-(\d+)', run)
        for d in them if m else []:
            if re.fullmatch(r'iPhone \d\d( Pro)?', d['name']): best = max(best or (0, 0, '', ''), (int(m[1]), int(m[2]), d['name'], d['udid']))
    print(f'{best[2]} with iOS {best[0]}.{best[1]} …', flush=True); t = time.time()
    subprocess.run(['xcrun', 'simctl', 'boot', best[3]], capture_output=True); sim('bootstatus', best[3], '-b', seconds=900); print(f'up after {time.time() - t:.0f} s', flush=True); return best[3]


def away(ref, a, y0, y1, most=9):
    """how many dots lower (+) or higher (-) the header's words stand, in parts of one: where the curve of the gaps is lowest"""
    g = {d: float(((ref[y0:y1].astype(float) - a[y0 + d:y1 + d]) ** 2).mean()) for d in range(-most, most + 1)}; d = min(g, key=g.get)
    if abs(d) == most: return None
    low, mid, high = g[d - 1], g[d], g[d + 1]; curve = low + high - 2 * mid; return round(d + (.5 * (low - high) / curve if curve else 0), 2)


def show(name, im):
    """a small picture in the log: what GitHub keeps can't be fetched from everywhere"""
    b = io.BytesIO(); im.convert('RGB').save(b, 'JPEG', quality=72); print(f'PIC {name} {base64.b64encode(b.getvalue()).decode()}', flush=True)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--dist', required=True); ap.add_argument('--out', default='/tmp/header-iphone'); ap.add_argument('--look', choices=list(LOOKS), default='bare'); ap.add_argument('--may-move', action='store_true'); args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True); here, built = os.path.join(HERE, 'finger'), os.path.join(args.out, 'built'); pics = os.path.join(args.out, 'pics'); shutil.rmtree(pics, ignore_errors=True); log = os.path.join(args.out, 'finger.log')
    with open(log, 'w') as f:
        subprocess.run(['xcodegen', 'generate', '--quiet'], cwd=here, check=True)
        if subprocess.run(['xcodebuild', 'build-for-testing', '-project', 'Finger.xcodeproj', '-scheme', 'Finger', '-destination', 'generic/platform=iOS Simulator', '-derivedDataPath', built], cwd=here, stdout=f, stderr=subprocess.STDOUT).returncode: sys.exit('the finger could not be built:\n' + open(log, errors='replace').read()[-2000:])
    udid = phone(); srv, told = serve(args.dist, args.look)
    for _ in range(4):      # the first start of Safari can take minutes on GitHub's Macs
        try: sim('openurl', udid, f'http://127.0.0.1:{srv.server_address[1]}/')
        except subprocess.SubprocessError as e: print('   (again:', type(e).__name__, ')', flush=True)
        end = time.time() + 60
        while not told['here'] and time.time() < end: time.sleep(1)
        if told['here']: break
    if not told['here']: f = os.path.join(args.out, 'none.png'); sim('io', udid, 'screenshot', f); show('none', Image.open(f).resize((300, 650))); sys.exit('FAIL  the page never came up')
    print(f'== {LOOKS[args.look][0]}: {told["here"]["ua"]}', flush=True); dpr = float(told['here']['dpr'])
    with open(log, 'a') as f: end = subprocess.run(['xcodebuild', 'test-without-building', '-project', 'Finger.xcodeproj', '-scheme', 'Finger', '-destination', f'id={udid}', '-derivedDataPath', built], cwd=here, stdout=f, stderr=subprocess.STDOUT, env={**os.environ, 'TEST_RUNNER_OUT': pics}, timeout=1200).returncode
    told['stop'] = True; names = sorted(os.listdir(pics)) if os.path.isdir(pics) else []
    if end or len(names) < 8: sys.exit(f'FAIL  the finger stopped ({end}, {len(names)} pictures):\n' + open(log, errors='replace').read()[-2000:])
    im = [Image.open(os.path.join(pics, p)) for p in names]; W, H = im[0].size; words = [np.asarray(i.convert('L'), dtype=np.int16)[:, int(W * .05):int(W * .6)] for i in im]
    rows = np.where(np.abs(np.diff(words[0], axis=1)).max(axis=1) > 60)[0]; y0 = int(rows[rows > 50 * dpr][0]); y1 = y0 + int(44 * dpr); got = []
    for p, a in zip(names[1:], words[1:]):
        when = os.path.getmtime(os.path.join(pics, p)); rest = [y for t, y in told['rest'] if t <= when + .2]; got.append((rest[-1] if rest else None, away(words[0], a, y0, y1)))
    print('   the page at → the header away from its place, in dots: ' + '  '.join(f'{y}→{d}' for y, d in got), flush=True)
    off = [d for _, d in got if d is None or abs(d) > .4]; moved = len({y for y, _ in got if y is not None}) >= 4      # (a page with a lot on it follows the finger only now and then); k = max(range(len(got)), key=lambda j: abs(got[j][1] or 99)); show('worst', im[k + 1].crop((0, 0, W, H // 5))); ok = moved and not off
    print(('ok    ' if ok else 'FAIL  ') + (f'it stands still at all {len(got)} places' if ok else 'the page did not move' if not moved else f'it is out of its place at {len(off)} of {len(got)}'), flush=True); sys.exit(0 if ok or args.may_move else 1)


if __name__ == '__main__':
    main()
