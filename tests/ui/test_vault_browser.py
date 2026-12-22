#!/usr/bin/env python3
"""Crack the Vault, LoneStrike Cash's card for a hashrate rental (3.9.31), in a
real browser: the dashboard built once, against a stand-in API, in Chrome.

    python3 tests/ui/test_vault_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]
    python3 tests/ui/test_vault_browser.py --dist /tmp/ls-ui-dist --webkit      (Safari's engine: an iPhone's)

What it checks:
  - with no rental there is no such card; with one it comes first on a phone
    and takes Strike Velocity's place on a wide screen; when the rental ends it
    goes, and LoneStrike (BTC) never shows it
  - it fits: on phones (tall, and in a browser whose bars take a third of the
    screen), on their side, on tablets and from small laptops to 4K, nothing
    scrolls, runs out of the card, is cut off or lies over something else, and
    the vault is drawn in its place
  - the same in every language, at phone and at wide size
  - a new share moves the vault; one that opens a lock says so in the numbers
  - a block: the full-screen celebration first, the vault opens once that is
    closed, the numbers stay the cracked vault's until its door has shut, and
    then the next vault starts with the block counted
  - the same with Static Mode on, with nothing moving
  - with two rentals, one tap goes to the other and it stays on it
  - the Stratum card says how to name a rental, in Cash only
  - Settings' preview: the card over a made-up rental, for a minute, with a
    block in it; then the dashboard is as it was
"""
import argparse
import functools
import http.server
import json
import math
import os
import random
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

HOST = 'vault.lonestrike.test'
ADDR = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt'
NET = 559.11e9
LANGS = ['en', 'es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'it', 'ko', 'id', 'vi', 'tr', 'th', 'pl', 'nl', 'uk']
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


def rental(since, name='braiins', kind='braiins', proto='sv2', hr=10.2e15, top=(41.2e9, 18.9e9, 12.0e9), n=400,
           vault_secs=None, blocks=0, extra=()):
    """One entry of the API's state.rentals (api/src/cash/rentals.js)."""
    now, g = int(time.time() * 1000), random.Random(11)
    secs = (now - since) / 1000
    vs = secs if vault_secs is None else vault_secs
    tries = [[n - 40 + i, round(9.3e6 / max(g.random(), 1e-2))] for i in range(40)]
    tries += [[n + 1 + i, d] for i, d in enumerate(extra)]
    return {'name': f'{ADDR}.{name}', 'kind': kind, 'proto': proto, 'since': since, 'last': now - 1000,
            'hashrate': hr, 'average': hr * 0.99, 'accepted': int(secs / 4.64), 'rejected': 4,
            'work': hr * secs / 4294967296, 'share': 0.986,
            'vault': {'since': now - int(vs * 1000), 'work': hr * vs / 4294967296, 'top': list(top)},
            'blocks': [{'height': 982640 + i, 'ts': now - 3000, 'amount': 3.1312} for i in range(blocks)], 'tries': tries}


def state(rentals, blocks=(), coin='bch'):
    now = int(time.time() * 1000)
    rigs = [('nerdqaxe', 4.8e12), ('bitaxe', 1.21e12)] + [(r['name'].split('.')[1], r['hashrate']) for r in rentals]
    workers = [{'name': f'{ADDR}.{n}', 'status': 'online', 'hashrate': hr, 'hashrate5m': hr, 'hashrate1h': hr, 'shares': 1000,
                'rejected': 0, 'lastSeen': now - 2000, 'bestshare': 2.4e8, 'minerType': 'NerdQAxe++'} for n, hr in rigs]
    total = sum(w['hashrate'] for w in workers)
    hist = [{'ts': now - (90 - i) * 60000, 'hr': total * (1 + 0.03 * math.sin(i / 5))} for i in range(90)]
    return {'status': 'running', 'payoutAddress': ADDR, 'network': {'height': 982640, 'difficulty': NET, 'hashrate': 4.2e18},
            'prices': {'USD': 184.01}, 'netBlocks': [], 'blocks': list(blocks), 'workers': workers, 'rentals': rentals,
            'hashrate': {'current': total, 'peak': total, 'history': hist}, 'zmq': {'enabled': True, 'connected': True},
            'bestshare': 41.2e9, 'blockReward': {'totalBtc': 3.1312},
            'shares': {'accepted': 3000, 'acceptedCount': 3000, 'rejected': 2, 'rejectedCount': 2, 'sps1m': 0.42,
                       'spsHistory': [{'ts': now - (59 - i) * 60000, 'sps': 0.42} for i in range(60)]}}


# Every word on the card: where it is, what it lies over, what is cut off; and
# whether the vault is drawn where its place is.
MEASURE = """() => {
  const card = document.querySelector('.vc'); if (!card) return null;
  const R = card.getBoundingClientRect(), slot = card.closest('.rent-slot, .ss-carousel > *');
  const words = [...card.querySelectorAll('.vc-lab,.vc-val,.vc-big,.vc-sub,.vc-title,.vc-chip')].filter((e) => e.offsetParent && e.textContent.trim()).map((e) => {
    const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(), k = (b.bottom - b.top) * 0.22;
    return {t: e.textContent.slice(0, 24), l: b.left, r: b.right, tp: b.top + k, b: b.bottom - k, end: b.bottom, cut: e.scrollWidth > e.clientWidth + 1};
  });
  const out = words.filter((w) => w.l < R.left + 3 || w.r > R.right - 3 || w.end > R.bottom - 2 || w.tp < R.top).map((w) => w.t);
  const over = [];
  words.forEach((a, i) => words.slice(i + 1).forEach((b) => { if (a.l < b.r - 1 && b.l < a.r - 1 && a.tp < b.b && b.tp < a.b) over.push(a.t + ' / ' + b.t); }));
  const cv = card.querySelector('canvas'), x = cv.getContext('2d'), q = cv.getBoundingClientRect();
  const at = (fx, fy) => { const d = x.getImageData(Math.round(cv.width * fx), Math.round(cv.height * fy), 1, 1).data; return d[0] + d[1] + d[2]; };
  let lit = 0; for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) if (at(i / 20, j / 20) > 260) lit++;
  return {card: [R.left, R.top, R.width, R.height], view: [innerWidth, innerHeight], scroll: slot ? slot.scrollHeight - slot.clientHeight : 0,
    inner: card.scrollHeight - card.clientHeight, canvas: [q.width, q.height], lit, out, over, cut: words.filter((w) => w.cut).map((w) => w.t),
    first: !!slot && (slot.classList.contains('rent-slot') || slot === slot.parentElement.firstElementChild),
    mode: getComputedStyle(card.querySelector('.vc-scene')).getPropertyValue('--vc-mode').trim()};
}"""

# the vault is on its canvas: a wall alone, or nothing yet, has no light in it
DRAWN = """() => { const cv = document.querySelector('.vc canvas'); if (!cv || cv.width < 40) return false; const x = cv.getContext('2d'); let n = 0;
  for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { const d = x.getImageData(Math.round(cv.width * i / 20), Math.round(cv.height * j / 20), 1, 1).data; if (d[0] + d[1] + d[2] > 260) n++; }
  return n >= 12; }"""

NUMBERS = """() => {
  const card = document.querySelector('.vc'), big = [...card.querySelectorAll('.vc-big')].map((e) => e.textContent);
  const cells = Object.fromEntries([...card.querySelectorAll('.vc-cell')].map((c) => [c.querySelector('.vc-lab').textContent, c.querySelector('.vc-val').textContent]));
  return {locks: big[0], cracked: big[1], chip: card.querySelector('.vc-chip').textContent, cells, won: card.querySelectorAll('.vc-num .vc-sub')[1].textContent, celebration: !!document.querySelector('.lscc')};
}"""

PICTURE = """() => { const c = document.querySelector('.vc canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 404) h = (h * 31 + d[i] + d[i + 1] * 3) | 0; return h; }"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--only', default='', help='run only the parts with one of these in their name (a|b)')
    ap.add_argument('--shots', default='', help='a folder for pictures of what it saw')
    args = ap.parse_args()

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{"127.0.0.1" if args.webkit else HOST}:{port}/'
    engine = 'webkit' if args.webkit else 'chrome'
    if args.shots:
        os.makedirs(args.shots, exist_ok=True)

    with sync_playwright() as p:
        browser = p.webkit.launch() if args.webkit else p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking',
            '--disable-component-update', '--disable-sync', '--no-first-run'])

        def shot(page, name):
            if args.shots:
                page.screenshot(path=os.path.join(args.shots, f'{engine}-{name}.png'))

        def open_app(w, h, st, coin='bch', lang='en', settings='', wait='.vc-cells', motion=None):
            box = {'st': st, 'socks': []}

            def api(r):
                path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
                body = {'/api/state': box['st'], '/api/config': {'payoutAddress': ADDR},
                        '/api/ports': {'main': '3335', 'sv2': '33335', 'sv2Pubkey': '9cnZKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKey', 'platform': 'umbrel', 'coin': coin},
                        '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}}.get(path, {})
                r.fulfill(status=200, content_type='application/json', body=json.dumps(body))
            ctx = browser.new_context(viewport={'width': w, 'height': h}, reduced_motion=motion or 'no-preference',
                                      device_scale_factor=2 if args.shots and w < 1000 else 1)
            ctx.add_init_script(
                "localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_api_key_v1','k');"
                "localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_pulse_onboard_seen_v1','1');"
                f"localStorage.setItem('ss_lang_v1','{lang}');{settings}")
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            page.errors = []
            page.on('pageerror', lambda e: page.errors.append(str(e)[:200]))

            def ws(sock):
                box['socks'].append(sock)
                sock.send(json.dumps({'type': 'STATE_UPDATE', 'data': box['st']}))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), ws)

            def push(new):
                box['st'] = new
                for s in box['socks']:
                    s.send(json.dumps({'type': 'STATE_UPDATE', 'data': new}))
            page.push = push
            page.goto(base)
            if wait:
                page.wait_for_selector(wait, state='attached', timeout=20000)
            page.drawn = None
            if wait == '.vc-cells':
                # how long the vault takes to be there once its card is (Safari's
                # engine draws it without a graphics card on GitHub's machines)
                t0 = time.time()
                try:
                    page.wait_for_function(DRAWN, timeout=10000, polling=100)
                    page.drawn = time.time() - t0
                except Exception:  # noqa: BLE001 -- said by the check that follows
                    pass
            page.wait_for_timeout(700)
            return ctx, page

        def settles(page, wide):
            # The card's left edge every 0.2 s, until it has been in view five times running. Safari
            # moves the row after it draws it, which on GitHub's machines can take it seconds.
            xs = []
            for _ in range(75):
                page.wait_for_timeout(200)
                b = page.evaluate(MEASURE)['card']
                xs.append(round(b[0]))
                if len(xs) > 7 and all(-1 <= x and x + b[2] <= wide + 1 for x in xs[-5:]):
                    break
            return xs

        def part(name):
            run = any(x in name for x in args.only.split('|'))
            if run:
                print(name)
            return run

        since = int(time.time() * 1000) - 22320000

        if part('comes and goes'):
            ctx, page = open_app(390, 844, state([]), wait='.ss-carousel > *')
            check('no rental: no card', page.locator('.vc').count() == 0)
            before = page.locator('.ss-carousel > *').count()
            page.push(state([rental(since)]))
            page.wait_for_selector('.vc-cells', state='attached', timeout=8000)
            m = page.evaluate(MEASURE)
            check('a rental: the card is there, ahead of the others', m['first'] and page.locator('.ss-carousel > *').count() == before + 1, m['first'])
            xs = settles(page, 390)
            check('and in view, for someone on the first card, and it stays there', xs[-5:] == [10] * 5, xs)
            page.push(state([]))
            page.wait_for_selector('.vc', state='detached', timeout=8000)
            check('the rental ended: the card is gone, its place too', page.locator('.ss-carousel > *').count() == before)
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()
            # someone reading a later card is left there, and one who swipes on while the card comes in is not pulled back
            GO = "(i) => { const c = document.querySelector('.ss-carousel'); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); }"
            AT = "() => { const c = document.querySelector('.ss-carousel'), i = Math.round(c.scrollLeft / c.clientWidth); return [i, c.children[i].textContent.slice(0, 24)]; }"
            ctx, page = open_app(390, 844, state([]), wait='.ss-carousel > *')
            page.evaluate(GO, 2)
            page.wait_for_timeout(900)
            was = page.evaluate(AT)
            page.push(state([rental(since)]))
            page.wait_for_selector('.vc-cells', state='attached', timeout=8000)
            page.wait_for_timeout(1500)
            now = page.evaluate(AT)
            check('someone reading the third card stays on it', was[0] == 2 and now == [3, was[1]], (was, now))
            ctx.close()
            ctx, page = open_app(390, 844, state([]), wait='.ss-carousel > *')
            page.push(state([rental(since)]))
            page.wait_for_selector('.vc-cells', state='attached', timeout=8000)
            page.evaluate("() => { const e = new Event('touchstart', { bubbles: true }); document.querySelector('.ss-carousel').dispatchEvent(e); }")
            page.evaluate(GO, 2)
            page.wait_for_timeout(1500)
            check('a swipe while it comes in: not pulled back', page.evaluate(AT)[0] == 2, page.evaluate(AT))
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()
            ctx, page = open_app(390, 844, state([]), wait='.ss-carousel > *')
            page.evaluate(GO, 1)                             # on to the second card, and the rental comes in right then
            page.push(state([rental(since)]))
            page.wait_for_selector('.vc-cells', state='attached', timeout=8000)
            page.wait_for_timeout(2500)
            check('just swiped to the second card: left on it', page.evaluate(AT)[0] == 2, page.evaluate(AT))
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()
            ctx, page = open_app(1440, 900, state([]), wait='.ssdesk')
            check('wide, no rental: Strike Velocity has its place', page.locator('.rent-slot').count() == 0 and page.locator('.vc').count() == 0)
            page.push(state([rental(since)]))
            page.wait_for_selector('.rent-slot .vc-cells', timeout=8000)
            check('wide, a rental: the card takes it', True)
            page.push(state([]))
            page.wait_for_selector('.vc', state='detached', timeout=8000)
            check('wide, it ended: Strike Velocity is back', page.locator('.rent-slot').count() == 0)
            check('wide: no page errors', not page.errors, page.errors[:2])
            ctx.close()
            ctx, page = open_app(390, 844, state([rental(since)], coin='btc'), coin='btc', wait='.ss-carousel > *')
            check('LoneStrike (BTC) has no such card', page.locator('.vc').count() == 0)
            check('BTC: no page errors', not page.errors, page.errors[:2])
            ctx.close()

        def fits(name, m, cut_ok=()):
            ok = m and m['scroll'] <= 1 and m['inner'] <= 1 and not m['out'] and not m['over']
            check(f'{name}: fits, nothing over anything else', ok, m and {k: m[k] for k in ('scroll', 'inner', 'out', 'over', 'card')})
            cut = [c for c in (m['cut'] if m else []) if c not in cut_ok]
            check(f'{name}: nothing cut off', not cut, cut)
            check(f'{name}: the vault is drawn', m and m['lit'] >= 12 and m['canvas'][1] > 80, m and (m['lit'], m['canvas']))

        if part('sizes'):
            times = []
            for (w, h, mode) in ((390, 844, 'tall'), (430, 932, 'tall'), (360, 740, 'tall'), (390, 664, 'short'), (375, 600, 'short'),
                                 (320, 568, 'short'), (844, 390, 'strip'), (932, 430, 'strip'), (768, 1024, 'short'), (820, 1180, 'short'),
                                 (1024, 600, 'strip'), (1024, 768, 'short'), (1180, 820, 'short'), (1280, 640, 'wide'), (1280, 720, 'wide'),
                                 (1366, 768, 'wide'), (1440, 900, 'wide'), (1920, 1080, 'wide'), (2560, 1440, 'wide'), (3840, 2160, 'wide')):
                ctx, page = open_app(w, h, state([rental(since)]))
                m = page.evaluate(MEASURE)
                fits(f'{w}x{h}', m)
                check(f'{w}x{h}: laid out {mode}', m['mode'] == mode, m['mode'])
                check(f'{w}x{h}: the vault is there soon after its card', page.drawn is not None and page.drawn < (9 if args.webkit else 3), page.drawn)
                times.append((f'{w}x{h}', page.drawn and round(page.drawn, 2)))
                shot(page, f'{w}x{h}')
                check(f'{w}x{h}: no page errors', not page.errors, page.errors[:2])
                ctx.close()
            print(f'  seconds from the card to the vault in it, {engine}: {times}')

        if part('languages'):
            # the longest numbers a rental can have: a long run on a fast one, with blocks
            big = rental(int(time.time() * 1000) - 9 * 86400000, name='nicehash', kind='nicehash', hr=123.4e15, blocks=2, vault_secs=98765)
            for lang in LANGS:
                for (w, h) in ((390, 844), (1440, 900)):
                    ctx, page = open_app(w, h, state([big]), lang=lang)
                    m = page.evaluate(MEASURE)
                    fits(f'{lang} {w}x{h}', m)
                    check(f'{lang} {w}x{h}: no page errors', not page.errors, page.errors[:2])
                    ctx.close()

        if part('shares'):
            ctx, page = open_app(390, 844, state([rental(since, top=(8.8e8, 1.1e8))]))
            a = page.evaluate(NUMBERS)
            still = page.evaluate(PICTURE)
            page.wait_for_timeout(400)
            check('between shares nothing on the vault moves', page.evaluate(PICTURE) == still)
            check('its best try is 1/635 of a block: 2 of 5 locks', a['locks'] == '2 of 5', a['locks'])
            page.push(state([rental(since, top=(7.1e10, 8.8e8, 1.1e8), extra=(2.2e7, 7.1e10))]))
            moved = False
            for _ in range(10):                              # the first share is shown at once, the machine may not be as quick
                page.wait_for_timeout(200)
                moved = page.evaluate(PICTURE) != still
                if moved:
                    break
            page.wait_for_timeout(2800)
            b = page.evaluate(NUMBERS)
            check('a new share sets it moving', moved)
            check('a try at 1/8 of a block opens the fourth lock', b['locks'] == '4 of 5' and b['cells']['Best try'] == '71.0G', (b['locks'], b['cells']))
            ctx.close()

        def crack(settings='', motion=None):
            ctx, page = open_app(390, 844, state([rental(since, top=(2.1e10, 6.6e9, 4.0e9))]), settings=settings, motion=motion)
            found = {'height': 982640, 'hash': '0' * 20 + 'ab' * 22, 'ts': int(time.time() * 1000), 'reward': 3.1312, 'worker': 'SV2', 'finder': 'braiins'}
            after = lambda: state([rental(since, top=(4.4e7,), n=402, vault_secs=5, blocks=1)], blocks=[found])
            page.push(after())
            page.wait_for_selector('.lscc', timeout=8000)
            page.wait_for_timeout(2500)
            return ctx, page, after

        if part('a block'):
            ctx, page, after = crack()
            n = page.evaluate(NUMBERS)
            check('the celebration comes first: the vault waits', n['celebration'] and n['cracked'] == '0' and n['cells']['Best try'] == '21.0G', n)
            page.mouse.click(195, 760)
            page.wait_for_selector('.lscc', state='detached', timeout=5000)
            t0 = time.time()
            page.wait_for_timeout(600)
            page.push(after())                       # the state keeps coming while it opens
            n = page.evaluate(NUMBERS)
            check('closed: every lock opens', n['locks'] == '5 of 5' and n['cracked'] == '0', n)
            a = page.evaluate(PICTURE)
            page.wait_for_timeout(4200)
            page.push(after())
            n = page.evaluate(NUMBERS)
            shot(page, 'open')
            check('while it is open the numbers stay the cracked vault\'s', n['locks'] == '5 of 5' and n['cracked'] == '0' and n['cells']['Best try'] == '21.0G', n)
            check('and it is on the move', page.evaluate(PICTURE) != a)
            page.wait_for_function("() => document.querySelectorAll('.vc-big')[1].textContent === '1'", timeout=12000)
            took = time.time() - t0
            n = page.evaluate(NUMBERS)
            check('the door shuts after about 10 seconds, and the next vault starts', 8.5 < took < 13 and n['locks'] == '0 of 5'
                  and n['won'] == '+3.13 BCH' and n['cells']['Best try'] == '44.0M' and n['cells']['2nd best'] == '–', (round(took, 1), n))
            shot(page, 'next')
            page.wait_for_timeout(3600)
            still = page.evaluate(PICTURE)
            page.wait_for_timeout(500)
            check('then it is still again', page.evaluate(PICTURE) == still)
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()

        if part('static mode'):
            for name, kw in (('Static Mode', {'settings': "localStorage.setItem('ss_performance_mode_v1','true');"}), ('reduced motion', {'motion': 'reduce'})):
                ctx, page, after = crack(**kw)
                shut = page.evaluate(PICTURE)
                page.mouse.click(195, 760)
                page.wait_for_selector('.lscc', state='detached', timeout=5000)
                pics = []
                for _ in range(32):                                  # open, which is another picture, and then the same one for a second
                    page.wait_for_timeout(200)
                    pics.append(page.evaluate(PICTURE))
                    if len(pics) > 5 and pics[-1] != shut and len(set(pics[-6:])) == 1:
                        break
                n = page.evaluate(NUMBERS)
                check(f'{name}: the vault stands open, and nothing moves', pics[-1] != shut and len(set(pics[-6:])) == 1 and n['locks'] == '5 of 5', (n['locks'], len(pics), len(set(pics))))
                page.wait_for_function("() => document.querySelectorAll('.vc-big')[1].textContent === '1'", timeout=12000)
                check(f'{name}: then the next vault', page.evaluate(NUMBERS)['locks'] == '0 of 5')
                check(f'{name}: no page errors', not page.errors, page.errors[:2])
                ctx.close()

        if part('two rentals'):
            two = lambda a, b: state(sorted([rental(since, hr=a), rental(since + 9e6, name='nicehash', kind='nicehash', proto='sv1', hr=b, top=(3.1e8,))],
                                            key=lambda r: -r['hashrate']))
            ctx, page = open_app(390, 844, two(5.0e15, 4.9e15))
            n = page.evaluate(NUMBERS)
            check('the faster one first, and that there are two', n['chip'].startswith('Braiins · SV2') and '1/2' in n['chip'], n['chip'])
            page.push(two(4.9e15, 5.0e15))
            page.wait_for_timeout(500)
            n = page.evaluate(NUMBERS)
            check('the other overtakes it: the card stays where it is', n['chip'].startswith('Braiins · SV2'), n['chip'])
            page.click('.vc-chip button')
            page.wait_for_timeout(500)
            n = page.evaluate(NUMBERS)
            check('a tap: the other one, with its own numbers', n['chip'].startswith('NiceHash · SV1') and n['cells']['Best try'] == '310M', n)
            fits('two rentals', page.evaluate(MEASURE))
            page.push(state([rental(since, hr=4.9e15)]))
            page.wait_for_timeout(500)
            n = page.evaluate(NUMBERS)
            check('it ended: back to the one that is left', n['chip'] == 'Braiins rental · SV2', n['chip'])
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()

        if part('how to rent'):
            for coin in ('bch', 'btc'):
                ctx, page = open_app(390, 844, state([]), coin=coin, wait='.ss-card')
                page.wait_for_function("() => document.body.textContent.includes('Full USER string')", timeout=20000)
                text = page.evaluate("() => document.body.textContent")
                has = 'name the worker braiins, nicehash or rental' in text
                vault, strike = 'the Crack the Vault card opens' in text, 'the Strike Force card opens' in text
                check(f"{coin}: the Stratum card says how to name a rental, and which card that opens", has and (vault, strike) == (coin == 'bch', coin == 'btc'), (has, vault, strike))
                ctx.close()
        if part('settings preview'):
            for (w, h, front) in ((1440, 900, '.ssdesk'), (390, 844, '.ss-carousel > *')):
                ctx, page = open_app(w, h, state([]), wait=front)
                before = page.locator('.ss-carousel > *').count()
                if w > 1000:                                         # from another page of the wide screen
                    page.keyboard.press('ArrowRight')
                    page.wait_for_timeout(700)
                gears = page.locator('button', has_text='⚙')         # each page of the wide screen has one
                next(g for g in (gears.nth(i) for i in range(gears.count())) if 0 <= (g.bounding_box() or {'x': -1})['x'] < w).click()
                page.locator('button', has_text=re.compile(r'^\s*Hunt\s*$', re.I)).first.click()
                page.locator('button', has_text=re.compile('Preview: Crack the Vault', re.I)).click()
                t0 = time.time()
                page.wait_for_selector('.vc-cells', timeout=8000)
                xs = settles(page, w)
                n, m = page.evaluate(NUMBERS), page.evaluate(MEASURE)
                check(f'{w}x{h}: it opens on the card, which says it is a preview', n['chip'].startswith('Preview') and m['first']
                      and page.locator('button', has_text=re.compile('Preview: Crack', re.I)).count() == 0, n['chip'])
                check(f'{w}x{h}: in view, and it stays there', xs[-1] >= 0 and xs[-5:] == [xs[-1]] * 5 and m['card'][0] + m['card'][2] <= m['view'][0] + 1, (xs, m['card']))
                fits(f'{w}x{h}: the preview', m)
                check(f'{w}x{h}: three locks open', n['locks'] == '3 of 5', n['locks'])
                page.wait_for_timeout(int(max(0, 15 - (time.time() - t0)) * 1000))
                check(f'{w}x{h}: a try opens the fourth', page.evaluate(NUMBERS)['locks'] == '4 of 5', page.evaluate(NUMBERS)['locks'])
                page.wait_for_function("() => document.querySelectorAll('.vc-big')[0].textContent === '5 of 5'", timeout=20000)
                page.wait_for_timeout(5000)
                shot(page, f'preview-{w}')
                page.wait_for_function("() => document.querySelectorAll('.vc-big')[1].textContent === '1'", timeout=15000)
                check(f'{w}x{h}: a block, then the next vault', page.evaluate(NUMBERS)['won'].startswith('+3.13'))
                check(f'{w}x{h}: no block of ours is announced', page.locator('.lscc').count() == 0)
                page.wait_for_selector('.vc', state='detached', timeout=40000)
                check(f'{w}x{h}: over after about a minute, and nothing is left of it', 55 < time.time() - t0 < 75
                      and page.locator('.ss-carousel > *').count() == before, round(time.time() - t0))
                check(f'{w}x{h}: no page errors', not page.errors, page.errors[:2])
                ctx.close()
        browser.close()

    if failures:
        print(f'{len(failures)} failed: ' + '; '.join(failures[:12]))
        sys.exit(1)
    print('all passed')


main()
