#!/usr/bin/env python3
"""3.9.52's own photos of miners in a browser, on the built UI:

  - the + in the list of miners: the phone's camera or its photos, on a computer its files
  - a photo, turned the way the phone held it, is moved, zoomed and turned in the frame, and what is saved is what the
    frame showed: a small square picture without what the phone wrote into the photo
  - the app cuts a miner out of the photo by itself, and its owner says which looks better: that, or the whole photo
  - it shows at once wherever the miner stands, comes back after a reload (asked for with the dashboard's key), and
    another miner can wear it, too
  - a transparent picture is taken whole and stands free
  - a model picked from the list takes its place again
  - what is no picture, or can't be saved, says so and changes nothing; one the API no longer has gives way to the
    model's picture
  - in every language, on the smallest phone, nothing is cut off

    python3 tests/ui/test_miner_photo_browser.py --dist DIR --chrome PATH
"""
import argparse
import functools
import http.server
import io
import json
import re
import socketserver
import threading
import time
from urllib.parse import parse_qs, urlsplit

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

HOST = 'photo.lonestrike.test'
BTC = 'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr'
INIT = ("localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_performance_mode_v1','true');"
        "localStorage.setItem('ss_lang_v1','LANG');localStorage.setItem('ss_api_key_v1','k');localStorage.setItem('ss_pulse_onboard_seen_v1','1');localStorage.setItem('ss_theme_v1','THEME');")
CUT = """() => { const box = document.querySelector('[data-miner-models]'), b = box.getBoundingClientRect();
    return [...box.querySelectorAll('div, button, span, canvas')].filter((e) => { const q = e.getBoundingClientRect(); return q.width && (q.left < b.left - 1 || q.right > b.right + 1 || e.scrollWidth > e.clientWidth + 1); }).map((e) => e.textContent.slice(0, 40)); }"""
LANGS = ['en', 'es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'it', 'ko', 'id', 'vi', 'tr', 'th', 'pl', 'nl', 'uk']
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'), flush=True)
    if not ok:
        failures.append(name)


def quarters():
    """a photo 1600 wide and 1200 high: red, green, blue and yellow quarters, held upright by its EXIF (90 degrees to the right)"""
    a = np.zeros((1200, 1600, 3), np.uint8); a[:600, :800] = (220, 30, 30); a[:600, 800:] = (30, 200, 40); a[600:, :800] = (30, 60, 220); a[600:, 800:] = (235, 210, 30)
    a = np.clip(a.astype(int) + np.random.default_rng(1).integers(-9, 9, a.shape), 0, 255).astype(np.uint8)
    im = Image.fromarray(a); ex = im.getexif(); ex[0x0112] = 6; ex[0x010F] = 'SecretPhone'; b = io.BytesIO(); im.save(b, 'JPEG', quality=92, exif=ex); return b.getvalue()


def table():
    """a photo of an orange miner with a black fan on a wooden table, in front of a wall"""
    H, W = 1600, 1200; y, x = np.mgrid[0:H, 0:W].astype(float); r = np.random.default_rng(2)
    a = np.where((y < 1050)[..., None], np.stack([198 - x / 40, 188 - x / 40, 172 - x / 40], 2), np.stack([112 + 12 * np.sin(y / 9), 78 + 9 * np.sin(y / 9), 48 + 6 * np.sin(y / 9)], 2))
    a[(x > 330) & (x < 870) & (y > 500) & (y < 1120)] = (236, 122, 26); a[np.hypot(x - 600, y - 800) < 190] = (24, 25, 28); a[(x > 380) & (x < 520) & (y >= 1120) & (y < 1230)] = (206, 98, 18)
    b = io.BytesIO(); Image.fromarray(np.clip(a + r.normal(0, 5, a.shape), 0, 255).astype(np.uint8)).save(b, 'JPEG', quality=92); return b.getvalue()


def lifted():
    """a miner lifted out of its photo: flat, in the upper half of a transparent picture"""
    a = np.zeros((900, 700, 4), np.uint8); a[150:350, 100:600] = (200, 90, 20, 255); b = io.BytesIO(); Image.fromarray(a, 'RGBA').save(b, 'PNG'); return b.getvalue()


NAMES = {(220, 30, 30): 'red', (30, 200, 40): 'green', (30, 60, 220): 'blue', (235, 210, 30): 'yellow'}
def color(px):
    return min(NAMES, key=lambda c: sum((int(x) - y) ** 2 for x, y in zip(px[:3], c)))
def corners(im):
    w, h = im.size
    return [NAMES[color(im.getpixel(p))] for p in ((w * .12, h * .12), (w * .88, h * .12), (w * .12, h * .88), (w * .88, h * .88))]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    args = ap.parse_args()

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    socketserver.ThreadingTCPServer.daemon_threads = True
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    now = int(time.time() * 1000)
    worker = lambda name, hr, kind=None, vendor=None: {'name': f'{BTC}.{name}', 'status': 'online', 'hashrate': hr, 'hashrate5m': hr, 'shares': 900, 'rejected': 0, 'lastSeen': now, 'minerType': kind, 'minerVendor': vendor, 'live': {}, 'bestshare': hr / 1e4}
    STATE = {'status': 'running', 'payoutAddress': BTC, 'network': {'height': 929000, 'difficulty': 134.68e12, 'hashrate': 9.6e20}, 'prices': {'USD': 46700}, 'netBlocks': [], 'blocks': [],
             'workers': [worker('garage', 13e12), worker('desk #1 & co', 1.2e12, 'BitAxe Gamma', 'OSS')], 'rentals': [], 'minerModels': {}, 'minerPhotos': {}, 'hashrate': {'current': 1.41e13, 'history': []},
             'zmq': {'enabled': True, 'connected': True}, 'bestshare': 41.2e9, 'blockReward': {'totalBtc': 3.13}, 'shares': {'accepted': 3000, 'acceptedCount': 3000, 'rejected': 2, 'rejectedCount': 2}}
    GARAGE, DESK = f'{BTC}.garage', f'{BTC}.desk #1 & co'

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=[f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run'])

        class App:
            """The app with a pretend API that keeps photos as the real one does."""
            def __init__(self, coin='btc', size=(390, 844), phone=True, lang='en', theme='classic', store=None, **more):
                self.st, self.posts, self.errors, self.socks, self.sent, self.asked, self.answer = {**STATE, **more}, [], [], [], store if store is not None else {}, [], 200
                self.ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2, has_touch=phone, is_mobile=phone)
                self.ctx.add_init_script(INIT.replace('LANG', lang).replace('THEME', theme))
                self.ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
                self.ctx.route('https://**', lambda r: r.abort())
                self.ctx.route('**/api/**', self.api)
                self.page = self.ctx.new_page()
                self.page.on('pageerror', lambda e: self.errors.append(str(e)[:200]))
                self.page.route_web_socket(re.compile(r'.*/api/ws.*'), self.sock)
                self.page.goto(f'http://{HOST}:{port}/')
                self.page.locator('[data-miner-art]').first.wait_for(state='attached')

            def api(self, r):
                q = r.request; u = urlsplit(q.url); path = u.path; say = lambda o, status=200: r.fulfill(status=status, content_type='application/json', body=json.dumps(o))
                if path == '/api/miner-photos' and q.method == 'POST':
                    body, ask = q.post_data_buffer, {k: v[0] for k, v in parse_qs(u.query).items()}; self.posts.append((path, ask, q.headers.get('content-type'), body))
                    if self.answer != 200:
                        return say({'error': 'too-many' if self.answer == 409 else 'x'}, self.answer)
                    pid = f"{'cut' if ask.get('cut') == '1' else 'photo'}-{len(self.sent) + 1:016x}"; self.sent[pid] = (q.headers.get('content-type'), body)
                    return say({'ok': True, 'id': pid})
                if path.startswith('/api/miner-photos/'):
                    pid = path.rsplit('/', 1)[1]; self.asked.append((pid, q.headers.get('x-api-key')))
                    return r.fulfill(status=200, content_type=self.sent[pid][0], body=self.sent[pid][1]) if pid in self.sent else say({'error': 'not-found'}, 404)
                if q.method == 'POST':
                    self.posts.append((path, json.loads(q.post_data or 'null')))
                    return say({'ok': self.answer == 200}, self.answer)
                say({'/api/state': self.st, '/api/config': {'payoutAddress': BTC}, '/api/ports': {'main': '3333', 'sv2': '3336', 'platform': 'umbrel'}, '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel'}}.get(path, {}))

            def sock(self, s):
                self.socks.append(s); s.send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))

            def say(self, **more):
                self.st = {**self.st, **more}; self.socks[-1].send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st})); self.page.wait_for_timeout(500)

            def art(self, name):
                return self.page.evaluate("(n) => { const e = [...document.querySelectorAll('[data-miner-art]')].find((i) => i.parentElement.textContent.includes(n)); return e && [e.dataset.minerArt, e.src.slice(0, 5), getComputedStyle(e).borderTopLeftRadius, getComputedStyle(e).visibility, e.complete && e.naturalWidth]; }", name)

            def list(self, name):
                """a miner's details, and in them the list of miners"""
                self.page.evaluate("(n) => { const e = [...document.querySelectorAll('.ss-carousel [data-miner-art], main [data-miner-art], [data-miner-art]')].find((i) => i.parentElement.textContent.includes(n)); e.scrollIntoView({ block: 'center' }); e.click(); }", name)
                self.page.locator('[data-miner-pick]').click(); self.page.locator('[data-miner-own]').wait_for()

            def choose(self, data, name='IMG_1.jpg', mime='image/jpeg', field='library'):
                self.page.locator(f'[data-photo-{field}]').set_input_files({'name': name, 'mimeType': mime, 'buffer': data})

            def done(self, free=False):
                """from the frame to what is saved: through the choice, when there is one"""
                pg = self.page; pg.locator('[data-photo-next]').click(); pg.wait_for_function("() => document.querySelector('[data-photo-look]') || !document.querySelector('[data-miner-models]') || document.querySelector('[data-miner-photo] [role=alert]')", timeout=20000)
                look = pg.locator(f"[data-photo-look={'cut' if free else 'photo'}]")
                if look.count(): look.click()

            def frame(self):
                b = self.page.evaluate("() => document.querySelector('[data-miner-photo] canvas').toDataURL('image/png')"); import base64; return Image.open(io.BytesIO(base64.b64decode(b.split(',')[1]))).convert('RGBA')

            def close(self):
                self.ctx.close()

        def phone():
            print('--- on a phone: from the camera to The Crew', flush=True)
            app = App(); pg = app.page
            app.list('garage')
            first = pg.evaluate("() => { const b = document.querySelector('[data-miner-models] button'); return [b.hasAttribute('data-miner-own'), b.textContent]; }")
            check('the list begins with a plus to add your own photo', first == [True, 'Add your own photo'], first)
            pg.locator('[data-miner-own]').click()
            said = [b.strip() for b in pg.locator('[data-miner-photo] button').all_inner_texts()]
            check('it offers the camera and the photos', said[:2] == ['Take a photo', 'Choose a photo'], said)
            cam = pg.evaluate("() => { const i = document.querySelector('[data-photo-camera]'); return [i.type, i.accept, i.getAttribute('capture')]; }")
            check('  the camera is the one on the back, and takes pictures', cam == ['file', 'image/*', 'environment'], cam)
            with pg.expect_file_chooser() as fc:
                pg.get_by_role('button', name='Take a photo').click()
            fc.value.set_files({'name': 'image.jpg', 'mimeType': 'image/jpeg', 'buffer': quarters()})
            pg.locator('[data-miner-photo=photo] canvas').wait_for()
            upright = corners(app.frame())
            check('the photo stands upright, as it was taken', upright == ['blue', 'red', 'yellow', 'green'], upright)
            before = app.frame(); box = pg.locator('[data-miner-photo] canvas').bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
            check('  in a frame that fits the phone', box['width'] <= 302 and abs(box['width'] - box['height']) < 1 and pg.evaluate(CUT) == [], (box, pg.evaluate(CUT)))
            # it can't be pushed out of the frame
            pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx + 260, cy, steps=6); pg.mouse.up()
            check('  it can not be pushed out of its frame', corners(app.frame())[0::2] == ['blue', 'yellow'] and app.frame().getchannel('A').getextrema() == (255, 255), corners(app.frame()))
            z = pg.locator('[data-miner-photo] input[type=range]'); z.evaluate("(i) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '45'); i.dispatchEvent(new Event('input', { bubbles: true })); }"); pg.wait_for_timeout(100)
            for _ in range(5):
                pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx + 120, cy + 120, steps=6); pg.mouse.up()
            check('zoomed in and moved, only one corner of it is in the frame', set(corners(app.frame())) == {'blue'}, corners(app.frame()))
            # two fingers, apart: closer; together: out again
            pinch = """([ax, ay, bx, by, far]) => { const c = document.querySelector('[data-miner-photo] canvas'), fire = (t, id, x, y) => c.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch', isPrimary: id === 11 }));
              c.setPointerCapture = () => {}; fire('pointerdown', 11, ax, ay); fire('pointerdown', 12, bx, by); for (let i = 1; i <= 10; i++) { fire('pointermove', 11, ax - far * i / 10, ay); fire('pointermove', 12, bx + far * i / 10, by); } fire('pointerup', 11, ax - far, ay); fire('pointerup', 12, bx + far, by); }"""
            at = [int(z.input_value())]
            for fingers in ([cx - 30, cy, cx + 30, cy, 60], [cx - 140, cy, cx + 140, cy, -130]):
                pg.evaluate(pinch, fingers); pg.wait_for_timeout(120); at.append(int(z.input_value()))
            check('two fingers zoom it, in and out', at[1] > at[0] + 20 and at[2] == 0, at)
            pg.locator('[data-photo-turn]').click(); pg.wait_for_timeout(100)
            check('it can be turned', corners(app.frame()) == ['yellow', 'blue', 'green', 'red'], corners(app.frame()))
            shown = app.frame().convert('RGB')
            app.done()
            pg.locator('[data-miner-models]').wait_for(state='detached', timeout=8000)
            path, ask, mime, body = app.posts[-1]; got = Image.open(io.BytesIO(body))
            check('what is sent is a small square picture, for the miner by its whole name', path == '/api/miner-photos' and ask == {'miner': GARAGE} and mime in ('image/webp', 'image/jpeg') and got.size == (480, 480) and len(body) < 390 * 1024, (path, ask, mime, got.size, len(body)))
            diff = float(np.abs(np.asarray(got.convert('RGB')).astype(int) - np.asarray(shown.resize((480, 480))).astype(int)).mean())
            check('  exactly what the frame showed', diff < 6, round(diff, 2))
            check('  without what the phone had written into it', b'SecretPhone' not in body and b'Exif' not in body and not got.getexif(), len(got.getexif()))
            pid = next(iter(app.sent)); a = app.art('garage')
            check('it shows at once, in a frame, and is not fetched back', a[0] == pid and a[1] == 'blob:' and a[3] == 'visible' and a[2] != '0px' and app.asked == [], (a, app.asked))
            app.say(minerPhotos={})
            check("  and stays while the API's state is still the old one", app.art('garage')[0] == pid, app.art('garage'))
            app.say(minerPhotos={GARAGE: pid})
            pg.reload(); pg.wait_for_function("(n) => [...document.querySelectorAll('[data-miner-art]')].some((i) => i.dataset.minerArt === n && i.naturalWidth)", arg=pid, timeout=8000)
            check('it is there after a reload, asked for once and with the key', app.asked == [(pid, 'k')], app.asked)
            # another miner wears it, too
            app.list('desk #1'); pg.locator(f'[data-miner-wear="{pid}"]').click(); pg.locator('[data-miner-models]').wait_for(state='detached', timeout=5000)
            check('another miner can wear it, too', app.posts[-1] == ('/api/config', {'minerPhotos': {DESK: pid}}) and app.art('desk #1')[0] == pid, (app.posts[-1], app.art('desk #1')))
            # a model takes its place again
            pg.locator('[data-miner-pick]').click(); own = pg.evaluate("() => { const b = document.querySelector('[data-miner-own]'); return [b.getAttribute('aria-pressed'), b.textContent, [...document.querySelectorAll('[data-miner-model][aria-pressed=true]')].length]; }")
            check('  the list shows that it does', own == ['true', 'Your own photo', 0], own)
            pg.locator('[data-miner-model=whatsminer]').click(); pg.locator('[data-miner-models]').wait_for(state='detached', timeout=5000)
            check('a model from the list takes its place', app.posts[-1] == ('/api/config', {'minerModels': {DESK: 'whatsminer'}, 'minerPhotos': {DESK: None}}) and app.art('desk #1')[0] == 'whatsminer', (app.posts[-1], app.art('desk #1')))
            check('  no page errors', app.errors == [], app.errors[:3])
            app.close()

        def cutting():
            print('--- the app cuts the miner out by itself', flush=True)
            for coin, theme in (('btc', 'steampunk'), ('bch', 'vault')):
                app = App(coin, theme=theme); pg = app.page
                app.list('garage'); pg.locator('[data-miner-own]').click(); app.choose(table()); pg.locator('[data-miner-photo=photo] canvas').wait_for(); t = time.time()
                pg.locator('[data-photo-next]').click(); pg.locator('[data-photo-look=cut]').wait_for(timeout=20000); took = time.time() - t
                looks = pg.evaluate("() => [...document.querySelectorAll('[data-photo-look]')].map((b) => { const c = b.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] > 128 ? 1 : 0; return [b.dataset.photoLook, b.textContent, Math.round(100 * n / (c.width * c.height))]; })")
                check(f'{coin}: it offers the miner alone, and the whole photo', [l[:2] for l in looks] == [['cut', 'Cut out'], ['photo', 'With its background']] and 40 < looks[0][2] < 85 and looks[1][2] == 100 and pg.evaluate(CUT) == [], (looks, pg.evaluate(CUT)))
                check('  in a moment', took < 12, round(took, 1))
                pg.locator('[data-photo-frame]').click(); back = pg.locator('[data-miner-photo=photo] canvas').count(); app.done(free=True); pg.locator('[data-miner-models]').wait_for(state='detached', timeout=8000)
                _, ask, mime, body = app.posts[-1]; got = np.asarray(Image.open(io.BytesIO(body)).convert('RGBA')).astype(int); full = got[..., 3] > 200; ink = got[full][:, :3]
                wall = ((abs(ink - np.array([185, 175, 159])).max(1) < 24)).mean(); orange = ((ink[:, 0] > 190) & (ink[:, 2] < 80)).mean(); black = (ink.max(1) < 60).mean()
                check('  back, on again, and what is sent is the miner without the wall', back == 1 and ask == {'miner': GARAGE, 'cut': '1'} and wall < .01 and orange > .5 and black > .2 and got[4, 4, 3] == 0, (back, ask, round(wall, 3), round(orange, 2), round(black, 2)))
                xs, ys = np.where(full.any(0))[0], np.where(full.any(1))[0]
                check('  as large as its square', max(xs.max() - xs.min(), ys.max() - ys.min()) / got.shape[0] > .9, (xs.min(), xs.max(), ys.min(), ys.max()))
                a = app.art('garage'); check('  and it stands free in The Crew', a[0].startswith('cut-') and a[2] == '0px' and app.errors == [], (a, app.errors[:2]))
                app.close()

        def lifting():
            print('--- a miner lifted out of its photo, on a computer, in both apps', flush=True)
            for coin, theme in (('btc', 'classic'), ('bch', 'greenback')):
                app = App(coin, (1440, 900), phone=False, theme=theme); pg = app.page
                app.list('garage'); pg.locator('[data-miner-own]').click(); said = [b.strip() for b in pg.locator('[data-miner-photo] button').all_inner_texts()]
                check(f'{coin}: a computer offers its pictures, and no camera', said[0] == 'Choose a photo' and 'Take a photo' not in said, said)
                app.choose(lifted(), 'lifted.png', 'image/png'); pg.locator('[data-miner-photo=cut] canvas').wait_for(); im = app.frame(); a = np.asarray(im)[..., 3] > 128; xs, ys = np.where(a.any(0))[0], np.where(a.any(1))[0]
                check('  taken whole, in the middle, still transparent', abs(xs.min() / im.width - .02) < .02 and abs(xs.max() / im.width - .98) < .02 and abs((ys.min() + ys.max()) / 2 / im.height - .5) < .02 and im.getpixel((5, 5))[3] == 0 and pg.locator('[data-miner-photo] input[type=range]').count() == 0, (xs.min(), xs.max(), ys.min(), ys.max()))
                pg.locator('[data-photo-save]').click(); pg.locator('[data-miner-models]').wait_for(state='detached', timeout=8000)
                _, ask, mime, body = app.posts[-1]; got = Image.open(io.BytesIO(body)); a = app.art('garage')
                check('  sent as one that stands free, and shown without a frame', ask.get('cut') == '1' and got.mode == 'RGBA' and got.getpixel((5, 5))[3] == 0 and a[0].startswith('cut-') and a[2] == '0px', (ask, got.mode, a))
                check('  no page errors', app.errors == [], app.errors[:3])
                app.close()

        def trouble():
            print('--- when something is wrong', flush=True)
            app = App(minerPhotos={DESK: 'photo-00000000000000aa'}); pg = app.page; pg.wait_for_timeout(600)
            check('a photo the API no longer has gives way to the picture of its model', app.art('desk #1')[0] == 'bitaxe' and app.art('desk #1')[3] == 'visible', app.art('desk #1'))
            app.list('garage'); pg.locator('[data-miner-own]').click()
            app.choose(b'this is no picture at all' * 40, 'notes.jpg'); alert = pg.locator('[data-miner-photo] [role=alert]'); alert.wait_for(timeout=4000)
            check('what is no picture says so', "can't be opened" in alert.inner_text() and pg.locator('[data-miner-photo] canvas').count() == 0, alert.inner_text())
            for status, words in ((500, 'could not be saved'), (409, 'room for 24 photos')):
                app.choose(quarters()); pg.locator('[data-miner-photo=photo] canvas').wait_for(); app.answer = status; app.done(); alert.wait_for(timeout=5000)
                check(f'one that could not be saved ({status}) says so, and changes nothing', words in alert.inner_text() and app.art('garage')[0] == 'crate', (alert.inner_text(), app.art('garage')))
                if pg.locator('[data-photo-frame]').count(): pg.locator('[data-photo-frame]').click()
                pg.locator('[data-photo-again]').click()
            app.answer = 200; pg.locator('[data-photo-back]').click()
            check('back leads to the list', pg.locator('[data-miner-model]').count() > 20)
            check('  no page errors', app.errors == [], app.errors[:3])
            app.close()

        def languages():
            print('--- in every language, on the smallest phone', flush=True)
            words, said = "() => [...document.querySelectorAll('[data-miner-photo] button, [data-miner-photo] div')].filter((e) => !e.children.length || e.tagName === 'BUTTON').map((e) => e.textContent.trim()).filter(Boolean)", {}
            for lang in LANGS:
                app = App(size=(320, 568), lang=lang); pg = app.page; app.list('garage'); said[lang] = [pg.locator('[data-miner-own]').inner_text()]; bad = pg.evaluate(CUT)
                pg.locator('[data-miner-own]').click(); said[lang] += pg.evaluate(words); bad += pg.evaluate(CUT)
                app.choose(table()); pg.locator('[data-miner-photo=photo] canvas').wait_for(); said[lang] += pg.evaluate(words); bad += pg.evaluate(CUT)
                pg.locator('[data-photo-next]').click(); pg.locator('[data-photo-look=cut]').wait_for(timeout=20000); said[lang] += pg.evaluate(words); bad += pg.evaluate(CUT)
                check(f'{lang}: nothing is cut off or sticks out', bad == [] and app.errors == [], (bad, app.errors[:2]))
                app.close()
            same = [(lang, a) for lang in LANGS if lang != 'en' for a, b in zip(said[lang], said['en']) if a == b]
            check('and none is left in English', same == [] and all(len(v) == len(said['en']) >= 12 for v in said.values()), (same, len(said['en'])))

        for part in (phone, cutting, lifting, trouble, languages):
            try:
                part()
            except Exception as e:      # a missing element ends that part, not the run
                check(part.__name__ + ' ran to the end', False, str(e).splitlines()[0][:200])
        browser.close()
    srv.shutdown()
    print('\n' + (f'{len(failures)} failed' if failures else 'all passed'))
    raise SystemExit(1 if failures else 0)


if __name__ == '__main__':
    main()
