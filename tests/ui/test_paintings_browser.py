#!/usr/bin/env python3
"""3.9.34's paintings in a browser, on the built UI:

  - the miner you pick by hand: the picture in a miner's details opens the list, a pick
    shows at once, is sent to the API under the worker's whole name, stays while the API's
    next state is still the old one, and follows what another device picks
  - that list in every language, on the smallest phone
  - the stones of the Near Strikes, one for each kind, in the Steampunk theme; bars in every other
  - the blocks the Hunt card's pickaxe strikes: plain ones (the painted ore is Steampunk's)
  - the rental's block, every part of it, in both apps
  - a found block, broken open over the whole screen: what is in it stays until the screen closes

and that with every picture missing nothing breaks: plain shapes are drawn instead.

    python3 tests/ui/test_paintings_browser.py --dist DIR --chrome PATH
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

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

HOST = 'paint.lonestrike.test'
BTC = 'bc1p5cyxnuxmeuwuvkwfem96lqzszd02n6xdcjrs20cac6yqjjwudpxqkedrcr'   # a taproot address: the long names
BCH = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt'
INIT = ("localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_wizard_completed_v1','true');"
        "localStorage.setItem('ss_lang_v1','en');localStorage.setItem('ss_api_key_v1','k');"
        "localStorage.setItem('ss_pulse_onboard_seen_v1','1');localStorage.setItem('ss_hunt_anim_v1','pickaxe');")
PICTURES = re.compile(r'/(?:crew|gems|ore|block|vault|mine|badges|year)/')
CAME = "(k) => { const l = [...document.querySelectorAll(k)]; return l.length > 0 && l.every((i) => i.complete && i.naturalWidth > 0); }"
# what in the list of miners is cut off or sticks out of it
CUT = """() => {
    const box = document.querySelector('[data-miner-models]'), b = box.getBoundingClientRect();
    return [...box.querySelectorAll('div, button, span')].filter((e) => { const q = e.getBoundingClientRect(); return q.left < b.left - 1 || q.right > b.right + 1 || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.textContent.slice(0, 40));
}"""
LANGS = ['en', 'es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'it', 'ko', 'id', 'vi', 'tr', 'th', 'pl', 'nl', 'uk']
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'), flush=True)
    if not ok:
        failures.append(name)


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

    def worker(addr, name, hr, kind=None, vendor=None, model=None):
        return {'name': f'{addr}.{name}', 'status': 'online', 'hashrate': hr, 'hashrate5m': hr, 'shares': 900, 'rejected': 0,
                'lastSeen': now, 'minerType': kind, 'minerVendor': vendor, 'live': {'model': model} if model else {}}

    def state(addr, net, **more):
        return {'status': 'running', 'payoutAddress': addr, 'network': {'height': 929000, 'difficulty': net, 'hashrate': 9.6e20},
                'prices': {'USD': 46700}, 'netBlocks': [], 'blocks': [], 'workers': [worker(addr, 'garage', 13e12), worker(addr, 'S19XP', 141e12, 'Antminer S19 XP', 'Bitmain')],
                'rentals': [], 'minerModels': {}, 'hashrate': {'current': 1.41e14, 'history': []}, 'zmq': {'enabled': True, 'connected': True},
                'bestshare': 41.2e9, 'blockReward': {'totalBtc': 3.13}, 'shares': {'accepted': 3000, 'acceptedCount': 3000, 'rejected': 2, 'rejectedCount': 2}, **more}

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking',
            '--disable-component-update', '--disable-sync', '--no-first-run'])

        class App:
            """The app on a phone, with a pretend API: st is what it says, posts what the page sent it."""
            def __init__(self, coin, st, size=(390, 844), pictures=True, still=True, lang='en', theme=None):
                self.st, self.posts, self.errors, self.socks, self.came, self.answer = st, [], [], [], {}, 200
                self.ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2)
                self.ctx.add_init_script(INIT.replace("'ss_lang_v1','en'", f"'ss_lang_v1','{lang}'") + ("localStorage.setItem('ss_performance_mode_v1','true');" if still else '') + (f"localStorage.setItem('ss_theme_v1','{theme}');" if theme else ''))
                self.ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
                self.ctx.route('https://**', lambda r: r.abort())
                if not pictures:
                    self.ctx.route(PICTURES, lambda r: r.abort())
                ports = {'main': '3333', 'sv2': '3336', 'platform': 'umbrel', 'coin': coin}

                def api(r):
                    path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
                    if r.request.method == 'POST':
                        self.posts.append((path, json.loads(r.request.post_data or 'null')))
                        r.fulfill(status=self.answer, content_type='application/json', body=json.dumps({'ok': self.answer == 200}))
                        return
                    r.fulfill(status=200, content_type='application/json', body=json.dumps(
                        {'/api/state': self.st, '/api/config': {'payoutAddress': self.st['payoutAddress']}, '/api/ports': ports,
                         '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}}.get(path, {})))
                self.ctx.route('**/api/**', api)
                self.page = self.ctx.new_page()
                self.page.on('pageerror', lambda e: self.errors.append(str(e)[:200]))
                self.page.on('response', lambda r: self.came.__setitem__(r.url.split(f':{port}', 1)[-1], r.status) if PICTURES.search(r.url) else None)
                self.page.route_web_socket(re.compile(r'.*/api/ws.*'), self.sock)
                self.page.goto(f'http://{HOST}:{port}/')

            def sock(self, s):
                self.socks.append(s)
                s.send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))

            def say(self, **more):
                self.st = {**self.st, **more}
                self.socks[-1].send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))
                self.page.wait_for_timeout(500)

            def picture(self, name):
                return self.page.evaluate("(n) => { const row = [...document.querySelectorAll('[data-miner-art]')].find((i) => i.parentElement.textContent.includes(n)); return row && row.dataset.minerArt; }", name)

            def card(self, title):
                self.page.wait_for_selector('.ss-carousel > *')
                self.page.wait_for_timeout(800)
                found = self.page.evaluate("(t) => { const c = document.querySelector('.ss-carousel'); const i = [...c.children].findIndex((k) => k.textContent.slice(0, 60).toLowerCase().includes(t)); if (i >= 0) c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); return i; }", title)
                assert found >= 0, f'no card called {title}'

            def shot(self, locator):
                return Image.open(io.BytesIO(locator.screenshot())).convert('RGB')

            def close(self):
                self.ctx.close()

        def picking():
            print('--- the miner you pick by hand', flush=True)
            app = App('btc', state(BTC, 134.68e12))
            pg, full = app.page, f'{BTC}.garage'
            pg.locator('[data-miner-art]').first.wait_for(state='attached')
            check('one the app cannot tell is a plain crate, the S19 is the S19', (app.picture('garage'), app.picture('S19XP')) == ('crate', 's19'),
                  (app.picture('garage'), app.picture('S19XP')))
            at = pg.evaluate("() => [...document.querySelectorAll('[data-miner-art=s19]')].map((i) => [i.getBoundingClientRect().width > 66, i.src.includes('/crew/big/')])")
            check('where a miner stands large it is the sharper copy of its photo, elsewhere the small one', [True, True] in at and all(large == big for large, big in at), at)
            pg.locator('[data-miner-art=crate]').first.scroll_into_view_if_needed()
            pg.locator('[data-miner-art=crate]').first.click()
            pg.locator('[data-miner-pick]').click()
            kinds = pg.locator('[data-miner-model]')
            kinds.first.wait_for()
            check('its picture opens the list of miners', kinds.count() > 20, kinds.count())
            check('  on Automatic until one is picked', pg.evaluate("() => [...document.querySelectorAll('[data-miner-model][aria-pressed=true]')].map((b) => b.dataset.minerModel)") == ['auto'])
            pg.evaluate("() => document.querySelectorAll('[data-miner-model] img').forEach((i) => { i.loading = 'eager'; })")
            pg.wait_for_function(CAME, arg='[data-miner-model] img', timeout=10000)
            check('  and every one has its picture', True)
            check('  and fits on the phone', pg.evaluate(CUT) == [], pg.evaluate(CUT))

            app.answer = 500
            pg.locator('[data-miner-model=whatsminer]').click()
            pg.get_by_text('That could not be saved. Try again.').wait_for(timeout=5000)
            check('a pick that could not be saved says so, and changes nothing', app.picture('garage') == 'crate', app.picture('garage'))
            app.answer = 200
            pg.locator('[data-miner-model=whatsminer]').click()
            pg.locator('[data-miner-models]').wait_for(state='detached', timeout=5000)
            check("a pick goes to the API under the worker's whole name", app.posts[-1] == ('/api/config', {'minerModels': {full: 'whatsminer'}}), app.posts[-1])
            check('  and shows at once', app.picture('garage') == 'whatsminer', app.picture('garage'))
            app.say()
            check("  and stays while the API's state is still the old one", app.picture('garage') == 'whatsminer', app.picture('garage'))
            app.say(minerModels={full: 'whatsminer'})
            check('  and when it has it too', app.picture('garage') == 'whatsminer', app.picture('garage'))
            pg.locator('[data-miner-pick]').click()                              # its details are still open
            looks = pg.evaluate("() => [...document.querySelectorAll('[data-miner-model^=lucky-miner]')].map((b) => [b.dataset.minerModel, b.textContent])")
            check('a miner in three colors stands there three times, each with its color', looks == [['lucky-miner', 'Lucky MinerOrange'], ['lucky-miner--gray', 'Lucky MinerGray'], ['lucky-miner--blue', 'Lucky MinerBlue']], looks)
            pg.locator('[data-miner-model="lucky-miner--blue"]').click()
            pg.locator('[data-miner-models]').wait_for(state='detached', timeout=5000)
            check('  and the blue one is kept, and shows', app.posts[-1] == ('/api/config', {'minerModels': {full: 'lucky-miner--blue'}}) and app.picture('garage') == 'luckyblue', (app.posts[-1], app.picture('garage')))
            app.say(minerModels={full: 'bitaxe'})
            check('one picked on another device shows here', app.picture('garage') == 'bitaxe', app.picture('garage'))
            app.say(minerModels={full: 'a-model-of-a-newer-version'})
            check('  one this version does not know leaves it to the app', app.picture('garage') == 'crate', app.picture('garage'))
            app.say(minerModels={full: 'bitaxe'})
            pg.reload()
            pg.locator('[data-miner-art=bitaxe]').first.wait_for(state='attached')
            check('it is there after a reload', app.picture('garage') == 'bitaxe', app.picture('garage'))
            pg.locator('[data-miner-art=bitaxe]').first.scroll_into_view_if_needed()
            pg.locator('[data-miner-art=bitaxe]').first.click()
            pg.locator('[data-miner-pick]').click()
            pg.locator('[data-miner-model=auto]').click()
            pg.locator('[data-miner-models]').wait_for(state='detached', timeout=5000)
            check('Automatic takes the pick away', app.posts[-1] == ('/api/config', {'minerModels': {full: None}}) and app.picture('garage') == 'crate', (app.posts[-1], app.picture('garage')))
            check('  no page errors', app.errors == [], app.errors[:3])
            app.close()

        def standing():
            print('--- on the podium, and alone on the card, flat miners stand as the tall ones do', flush=True)
            FEET = '''(i) => { const c = document.createElement('canvas'); c.width = c.height = 120; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, 120, 120); const d = x.getImageData(0, 0, 120, 120).data;
              let low = 0; for (let y = 119; y > 0 && !low; y--) for (let a = 0; a < 120; a++) if (d[(y * 120 + a) * 4 + 3] > 150) { low = y + 1; break; } const r = i.getBoundingClientRect(); return r.top + r.height * low / 120; }'''
            crew = [worker(BTC, n, 1e12 * (9 - k), t, 'Canaan' if 'Avalon' in t else 'Bitmain') | {'bestshare': 9e9 / (k + 1), 'minerIcon': '⛏'} for k, (n, t) in enumerate((('tall', 'Antminer S19 XP'), ('flat', 'Avalon Nano 3S'), ('whats', 'Whatsminer')))]
            for theme in ('classic', 'steampunk'):
                app = App('btc', state(BTC, 134.68e12, workers=crew), theme=theme)
                app.card('top miners')
                app.page.wait_for_function("() => { const i = [...document.querySelectorAll('.lc-step [data-miner-art]')]; return i.length === 3 && i.every((x) => x.complete && x.naturalWidth); }", timeout=10000)
                # how far each one's feet are from the bottom of the box it stands in: the same for all, within what their sizes differ by
                off = app.page.evaluate("(feet) => { const f = eval(feet); return [...document.querySelectorAll('.lc-step [data-miner-art]')].map((i) => [i.dataset.minerArt, Math.round(f(i) - i.parentElement.getBoundingClientRect().bottom)]); }", FEET)
                check(f'{theme}: all three stand on their step', max(v for _, v in off) - min(v for _, v in off) <= 5 and len(off) == 3, off)
                app.close()
            app = App('btc', state(BTC, 134.68e12, workers=crew[1:2]))
            app.card('the crew')
            app.page.wait_for_function("() => { const i = document.querySelector('[data-hero] [data-miner-art]'); return i && i.complete && i.naturalWidth; }", timeout=10000)
            gap = app.page.evaluate("(feet) => { const i = document.querySelector('[data-hero] [data-miner-art]'); return Math.round(i.parentElement.getBoundingClientRect().bottom - eval(feet)(i)); }", FEET)
            check('  alone on the card it stands on its shadow, not above it', 0 <= gap <= 30, gap)
            app.close()

        def languages():
            print('--- the list of miners in every language, on the smallest phone', flush=True)
            said = {}
            for lang in LANGS:
                app = App('btc', state(BTC, 134.68e12), (320, 568), lang=lang)
                pg = app.page
                pg.locator('[data-miner-art=crate]').first.wait_for(state='attached')
                pg.locator('[data-miner-art=crate]').first.scroll_into_view_if_needed()
                pg.locator('[data-miner-art=crate]').first.click()
                pg.locator('[data-miner-pick]').click()
                pg.locator('[data-miner-model]').first.wait_for()
                bad = pg.evaluate(CUT)
                said[lang] = pg.evaluate("() => { const b = document.querySelector('[data-miner-models]'); return [b.children[0].textContent, b.children[1].textContent, b.querySelector('[data-miner-model=auto]').textContent, b.querySelector('[data-miner-model=rental]').textContent, b.querySelector('[data-miner-model=unknown]').textContent, b.querySelector('[data-miner-model=lucky-miner--blue]').textContent]; }")
                check(f'{lang}: nothing is cut off or sticks out', bad == [] and app.errors == [], (bad, app.errors[:2]))
                app.close()
            same = [(lang, i) for lang in LANGS if lang != 'en' for i in range(6) if said[lang][i] == said['en'][i]]
            check('and none is left in English', same == [], same)

        def stones():
            print('--- the stones of the Near Strikes', flush=True)
            net, want = 134.68e12, ['LEGENDARY', 'EPIC', 'RARE', 'GOOD', 'NORMAL']
            calls = [{'workerName': f'{BTC}.S19XP', 'diff': net * q / 100, 'ts': now - i * 3600000, 'minerType': 'Antminer S19 XP', 'minerIcon': '⛏'} for i, q in enumerate((14.2, 2.31, 0.41, 0.036, 0.0042))]
            for size, theme in (((390, 844), 'steampunk'), ((1440, 900), 'steampunk'), ((390, 844), 'classic'), ((1440, 900), 'classic')):
                app = App('btc', state(BTC, net, snapshots={'closestCalls': calls}, closestCalls=calls), size, theme=theme)
                stone = theme == 'steampunk'
                app.page.locator('[data-stone]' if stone else '[data-tier]').first.wait_for(state='attached')
                if stone:
                    app.page.wait_for_function(CAME, arg='[data-stone]', timeout=10000)
                got = app.page.evaluate("() => [...document.querySelectorAll('[data-stone], [data-tier]')].map((i) => i.dataset.stone || i.dataset.tier)")
                check(f'{size[0]}x{size[1]}, {theme}: each kind with its own {"stone" if stone else "bars"}', got == want[:len(got)] and len(got) >= 4, got)   # a desktop shows as many as fit
                if not stone:
                    check('  and no stone is fetched', [u for u in app.came if '/gems/' in u] == [], [u for u in app.came if '/gems/' in u][:3])
                check('  no page errors', app.errors == [], app.errors[:3])
                app.close()

        def ore():
            # 3.9.35: the painted ore is for the Steampunk theme; every other look has its plain
            # blocks, and doesn't fetch the pictures
            print("--- the blocks the Hunt card's pickaxe strikes", flush=True)
            for coin, addr in (('btc', BTC), ('bch', BCH)):
                app = App(coin, state(addr, 134.68e12), still=False)
                app.card('the hunt')
                app.page.wait_for_timeout(2500)
                cv = app.page.evaluate_handle("() => { const c = [...document.querySelectorAll('.ss-carousel canvas')].filter((e) => { const b = e.getBoundingClientRect(); return b.left >= -5 && b.left < innerWidth && b.width > 100 && b.height > 40; }); return c[c.length - 1]; }").as_element()
                im = Image.open(io.BytesIO(cv.screenshot())).convert('RGB')
                r, g, b = np.asarray(im).astype(np.float32).reshape(-1, 3).T
                warm, green = int(((r > 150) & (g > 90) & (b < 0.62 * r) & (r > g)).sum()), int(((g > 130) & (g > 1.35 * r) & (g > 1.1 * b)).sum())
                check(f'{coin}: the blocks are {"orange" if coin == "btc" else "emerald"}', (warm > green) == (coin == 'btc') and warm + green > 60, (warm, green))
                check('  and no ore picture is fetched', [u for u in app.came if '/ore/' in u] == [], [u for u in app.came if '/ore/' in u][:3])
                check('  no page errors', app.errors == [], app.errors[:3])
                app.close()

        def block():
            print("--- the rental's block", flush=True)
            hr, secs = 10.2e15, 22320
            for coin, addr, net, holds, x in (('bch', BCH, 559.11e9, 'bills', 'vc'), ('btc', BTC, 134.68e12, 'coins', 'mc')):
                rental = {'name': f'{addr}.braiins', 'kind': 'braiins', 'proto': 'sv2', 'since': now - secs * 1000, 'last': now - 1000, 'hashrate': hr, 'average': hr, 'accepted': 4810, 'rejected': 4,
                          'work': hr * secs / 4294967296, 'share': 0.986, 'vault': {'since': now - secs * 1000, 'work': hr * secs / 4294967296, 'top': [48.7e9, 21e9, 14e9], 'deep': {}}, 'blocks': [], 'tries': []}
                for pictures in (True, False):
                    app = App(coin, state(addr, net, rentals=[rental], workers=[worker(addr, 'braiins', hr, 'Braiins Rental', 'Rented')]), pictures=pictures)
                    app.page.locator(f'.{x}-cells').first.wait_for(state='attached')
                    app.page.wait_for_timeout(2500)
                    if pictures:
                        files = {u.split('?')[0]: s for u, s in app.came.items() if '/block/' in u}
                        check(f'{coin}: every part of it is loaded, and only what it holds here', files == {f'/block/{n}.webp': 200 for n in ('cavern', 'cube', holds, 'stand', 'front', 'chunks', 'pick')}, files)
                    colours = len(np.unique(np.asarray(app.shot(app.page.locator(f'.{x} canvas').first).resize((64, 64))).reshape(-1, 3), axis=0))
                    check(f'{coin}, {"painted" if pictures else "in plain shapes"}: it is drawn', colours > 200, colours)
                    check('  no page errors', app.errors == [], app.errors[:3])
                    app.close()

        def found():
            # 3.9.35: the coin stayed for as long as the screen did; it had gone black after 5.5 s. 3.9.55: the block breaks open there,
            # whatever the Hunt shows, and coins go on coming out of it
            print('--- a found block', flush=True)
            for hunt in ('lightning', 'noncefield'):
                app = App('btc', state(BTC, 134.68e12), still=False)
                app.page.evaluate(f"localStorage.setItem('ss_hunt_anim_v1','{hunt}')")
                app.page.reload()
                app.page.wait_for_selector('.ss-carousel > *')
                app.page.wait_for_timeout(1500)
                app.say(blocks=[{'height': 929001, 'hash': 'ab' * 32, 'ts': int(time.time() * 1000), 'worker': f'{BTC}.S19XP', 'reward': 3.13, 'amount': 3.13}])
                app.page.locator('.ls-bfm').wait_for(timeout=8000)
                wide = app.page.evaluate("() => { const r = document.querySelector('.ls-bfm .bb canvas').getBoundingClientRect(); return r.width >= innerWidth - 1 && r.height > innerHeight * .6; }")      # it closes by itself after 15 s
                gold = []
                for wait in (8500, 700):
                    app.page.wait_for_timeout(wait)
                    r, g, b = np.asarray(app.shot(app.page.locator('.ls-bfm canvas').last)).astype(np.float32).reshape(-1, 3).T
                    gold.append(int(((r > 200) & (g > 90) & (g < 215) & (b < 90)).sum()) / len(r))
                check(f'{hunt}: nine seconds in, the gold is still there', min(gold) > 0.02, gold)
                check('  and on the move', gold[0] != gold[1], gold)
                check('  over the whole screen', wide)
                check('  no page errors', app.errors == [], app.errors[:3])
                app.close()

        for part in (picking, standing, languages, stones, ore, block, found):
            try:
                part()
            except Exception as e:      # a missing element ends that part, not the run
                check(part.__name__ + ' ran to the end', False, str(e).splitlines()[0][:200])
        browser.close()
    srv.shutdown()
    print(f'\n{len(failures)} failed' if failures else '\nall passed')
    raise SystemExit(1 if failures else 0)


if __name__ == '__main__':
    main()
