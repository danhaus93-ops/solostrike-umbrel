#!/usr/bin/env python3
"""The Hunt card in a holiday look, in a real browser: the dashboard built
once, against a stand-in API, in Chrome with software WebGL.

    python3 tests/ui/test_holiday_hunt_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]

What it checks (3.9.25), in the Christmas look on a desktop window:
  - The Strike: the bolts take turns with the look's two colours. Before,
    nearly every bolt took the look's second colour (at Christmas about 85%
    green); now red and green each make up a fair share of what is drawn.
  - Pickaxe Strike: runs without errors, and the painted presents it strikes
    (public/holiday/presents.webp) are served.
  - (3.9.30) On a wide screen the Christmas tree, with its presents, stands in
    the room under The Crew; in any other look there is no tree there.
  - (3.9.37) What stands still goes behind the words: on a phone's Hunt card in
    the Tropical look, whose palms stand over its lowest numbers, next to
    nothing is left of them there (a flower falling past may cover one for a
    moment); the palms themselves are drawn. The
    preview's bar is one line on a phone, and on a computer leaves the header be.
"""
import argparse
import functools
import http.server
import io
import json
import re
import socketserver
import sys
import threading
import time

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

HOST = 'hunt.lonestrike.test'
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


def state():
    now = int(time.time() * 1000)
    addr = 'bc1qexampleexampleexampleexampleexample0'
    rigs = [('rig1', 1.21e12, 'Bitaxe Gamma'), ('nerdqaxe', 4.8e12, 'NerdQAxe++'), ('s19xp', 134e12, 'Antminer S19 XP')]
    workers = [{'name': f'{addr}.{n}', 'status': 'online', 'hashrate': hr, 'hashrate5m': hr, 'hashrate1h': hr,
                'shares': 1000, 'rejected': 0, 'lastSeen': now - 4000, 'bestshare': 2.4e8, 'minerType': t}
               for n, hr, t in rigs]
    hist = [{'ts': now - (90 - i) * 60000, 'hr': 140e12} for i in range(90)]
    return {'status': 'running', 'payoutAddress': addr,
            'network': {'height': 927011, 'difficulty': 1.48e14, 'hashrate': 1.06e21}, 'prices': {'USD': 46500},
            'netBlocks': [], 'blocks': [], 'workers': workers,
            'hashrate': {'current': 140e12, 'history': hist, 'week': hist}, 'bestshare': 2.4e8,
            'shares': {'acceptedCount': 3000, 'rejectedCount': 2, 'sps1m': 0.4}}


def bolt_colours(pngs):
    """Bright red and bright green pixels across the frames, below the clouds
    and above the readout: the bolts' glow, not the background blocks. What is
    red or green in every frame (the block reward in its red box) is no bolt."""
    reds, greens = [], []
    for png in pngs:
        a = np.asarray(Image.open(io.BytesIO(png)).convert('RGB')).astype(int)
        h = a.shape[0]
        a = a[int(h * 0.12):int(h * 0.86)]
        r, g, b = a[..., 0], a[..., 1], a[..., 2]
        bright = np.maximum(r, g) > 150
        reds.append(int((bright & (r > g + 50) & (r > b + 30)).sum()))
        greens.append(int((bright & (g > r + 50) & (g > b + 30)).sum()))
    return sum(reds) - len(reds) * min(reds), sum(greens) - len(greens) * min(greens)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', required=True)
    ap.add_argument('--chrome', default=None)
    args = ap.parse_args()

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{HOST}:{port}/'
    st = state()
    ports = {'main': '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336',
             'platform': 'umbrel', 'coin': 'btc'}

    def api(r):
        p = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
        body = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress'], 'privateMode': False},
                '/api/ports': ports, '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': 'btc'}}.get(p, {})
        r.fulfill(status=200, content_type='application/json', body=json.dumps(body))

    socks = []

    def ws(sock):
        socks.append(sock)
        sock.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))

    with sync_playwright() as pw:
        launch = {'headless': True, 'args': [
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--no-first-run',
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}
        if args.chrome:
            launch['executable_path'] = args.chrome
        browser = pw.chromium.launch(**launch)

        def open_hunt(anim, theme='christmas'):
            ctx = browser.new_context(viewport={'width': 1280, 'height': 900}, device_scale_factor=1)
            ctx.add_init_script(
                "localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_api_key_v1','k');"
                "localStorage.setItem('ss_pulse_onboard_seen_v1','1');localStorage.setItem('ls_news_seen_v1','all');"
                f"localStorage.setItem('ss_theme_v1','{theme}');localStorage.setItem('ss_hunt_anim_v1','{anim}');")
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript',
                                                        body="window.__LS_COIN='btc';"))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            errs, served = [], {}
            page.on('pageerror', lambda e: errs.append(str(e)[:200]))
            page.on('response', lambda r: served.setdefault(r.url.split('?')[0].rsplit('/', 1)[-1], r.status))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), ws)
            page.goto(base)
            page.wait_for_selector('.slot-hunt', state='attached', timeout=30000)
            page.wait_for_timeout(3000)
            where = ("() => { const s = document.querySelector('.slot-hunt'); if (!s) return null;"
                     " const r = s.getBoundingClientRect(); return {x: r.x, y: r.y, width: r.width, height: r.height}; }")
            # Page with the arrow keys until the Hunt card's slot is on screen and
            # has stopped moving (the pages slide; a slow machine can still be
            # mid-slide when it's measured), going back if it went past.
            seen = []
            for _ in range(12):
                r = page.evaluate(where)
                seen.append(round(r['x']) if r else None)
                if r and 0 <= r['x'] and r['x'] + r['width'] <= 1281:
                    page.wait_for_timeout(700)
                    r2 = page.evaluate(where)
                    if r2 and abs(r2['x'] - r['x']) < 1:
                        break
                    continue
                page.keyboard.press('ArrowLeft' if r and r['x'] < 0 else 'ArrowRight')
                # until it has moved and come to rest: a slow machine starts the slide seconds later,
                # and another key by then went a page too far, back and forth without end
                last = r
                for _ in range(24):
                    page.wait_for_timeout(500)
                    now = page.evaluate(where)
                    if now and r and abs(now['x'] - r['x']) > 40 and last and abs(now['x'] - last['x']) < 1:
                        break
                    last = now
            print('       the Hunt card\'s place while paging:', seen)
            page.wait_for_timeout(2000)
            return ctx, page, page.evaluate(where), errs, served

        print('The Strike, Christmas look')
        ctx, page, clip, errs, _ = open_hunt('lightning')
        shown = bool(clip) and 0 <= clip['x'] and clip['x'] + clip['width'] <= 1281
        check('the Hunt card is on screen', shown, clip)
        gl = page.evaluate("() => !!document.createElement('canvas').getContext('webgl')")
        check('this Chrome draws WebGL (software)', gl)
        if shown and gl:
            red = green = 0
            for _ in range(4):      # a bolt takes its colour by chance: more of them are counted while the shares are near the edge
                frames = []
                for n in range(50):
                    if n % 2 == 0:      # nothing strikes but a share (3.9.54), so the pool finds some: middling ones
                        socks[-1].send(json.dumps({'type': 'BEATS', 'data': [[90, 1, 1.7e6, 0]]}))
                    frames.append(page.screenshot(clip=clip))
                    page.wait_for_timeout(200)
                r, g = bolt_colours(frames)
                red, green = red + r, green + g
                if min(red, green) >= 0.36 * (red + green) > 720:
                    break
            tot = red + green
            share = (100 * red / tot) if tot else 0
            print(f'       bolt pixels: red {red}, green {green} ({share:.0f}% red)')
            check('bolts are drawn', tot > 2000, tot)
            check('red bolts make up a fair share (at least 30%; was about 15%)', share >= 30, f'{share:.0f}%')
            check('green bolts too (at least 30%)', tot and 100 * green / tot >= 30, f'{100 - share:.0f}% green')
        check('no page errors', not errs, errs[:2])
        ctx.close()

        print('Pickaxe Strike, Christmas look')
        ctx, page, clip, errs, served = open_hunt('pickaxe')
        page.wait_for_timeout(3000)
        check('the painted presents are served', served.get('presents.webp') == 200, served.get('presents.webp'))
        check('no page errors', not errs, errs[:2])
        # the Crew's page is still laid out (the pages slide), so the tree is measured there
        tree = page.evaluate("""() => { const t = document.querySelector('.panel.has-tree [data-card-tree]'); if (!t) return null;
            const b = t.getBoundingClientRect(), p = t.closest('.panel').getBoundingClientRect();
            const cells = t.querySelectorAll(':scope > div').length;
            return { h: Math.round(b.height), cells, inside: b.left >= p.left - 1 && b.right <= p.right + 1 && b.bottom <= p.bottom + 12 }; }""")
        check('wide screen: a Christmas tree with its presents stands under The Crew',
              bool(tree) and tree['h'] >= 150 and tree['cells'] >= 9 and tree['inside'], tree)
        ctx.close()

        print('Any other look (Classic), wide screen')
        ctx, page, clip, errs, _ = open_hunt('lightning', 'classic')
        check('no tree under The Crew', page.locator('.has-tree, [data-card-tree]').count() == 0)
        check('no page errors', not errs, errs[:2])
        ctx.close()
        print('Behind the words: the Tropical look, a phone')

        def preview(look, size):
            ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2 if size[0] < 700 else 1)
            ctx.add_init_script("localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_api_key_v1','k');"
                                "localStorage.setItem('ss_pulse_onboard_seen_v1','1');localStorage.setItem('ls_news_seen_v1','all');"
                                f"localStorage.setItem('ss_theme_v1','sapphire');sessionStorage.setItem('ss_holiday_preview_v1','{look}');")
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body="window.__LS_COIN='btc';"))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), ws)
            page.goto(base)
            page.wait_for_selector('.ssdesk' if size[0] > 900 else '.ss-carousel > *', timeout=30000)
            return ctx, page, errs

        ctx, page, errs = preview('tropical', (390, 844))
        page.evaluate("() => { const c = document.querySelector('.ss-carousel'); const i = [...c.children].findIndex((k) => /per-block odds/i.test(k.textContent)); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); }")
        page.wait_for_timeout(4000)
        look = ("""() => { const cv = document.getElementById('ss-holiday-decor'), k = cv.width / innerWidth, c = cv.getContext('2d');
            const mean = (l, t, r, b) => { const d = c.getImageData(Math.round(l * k), Math.round(t * k), Math.max(1, Math.round((r - l) * k)), Math.max(1, Math.round((b - t) * k))).data; let n = 0, most = 0; for (let i = 3; i < d.length; i += 4) { n += d[i]; if (d[i] > most) most = d[i]; } return [n / (d.length / 4), most]; };
            const card = [...document.querySelectorAll('.ss-carousel > *')].find((x) => /per-block odds/i.test(x.textContent)), walk = document.createTreeWalker(card, 4), range = document.createRange(), words = [];
            while (walk.nextNode()) { if (!walk.currentNode.textContent.trim()) continue; range.selectNodeContents(walk.currentNode); for (const r of range.getClientRects()) if (r.width > 4 && r.left > 0 && r.right < innerWidth && r.top > innerHeight * 0.7 && r.bottom < innerHeight * 0.94) words.push([walk.currentNode.textContent.trim().slice(0, 12), Math.round(mean(r.left + 2, r.top + 3, r.right - 2, r.bottom - 3)[1])]); }
            return { words, palms: mean(0, innerHeight * 0.76, 30, innerHeight * 0.94)[1] }; }""")
        ink = None
        for _ in range(9):         # a flower on its way down is over a word for a second or two
            now = page.evaluate(look)
            ink = now if ink is None else {'words': [[a[0], min(a[1], b[1])] for a, b in zip(ink['words'], now['words'])], 'palms': max(ink['palms'], now['palms'])}
            page.wait_for_timeout(900)
        check('the palms are drawn', ink['palms'] > 200, ink['palms'])
        check('  the words over them show through (at most a fifth is left there)', len(ink['words']) >= 6 and max(n for _, n in ink['words']) <= 60, ink['words'])
        bar = page.evaluate("() => { const b = document.querySelector('[data-holiday-preview]').getBoundingClientRect(); return [b.height, b.width]; }")
        check('the preview\'s bar is one line', bar[0] <= 40, bar)
        check('no page errors', not errs, errs[:2])
        ctx.close()
        ctx, page, errs = preview('halloween', (1440, 900))
        page.wait_for_timeout(1500)
        at = page.evaluate("() => [document.querySelector('[data-holiday-preview]').getBoundingClientRect(), document.querySelector('.ssdesk .apphead').getBoundingClientRect(), document.querySelector('.ssdesk .ah-gear').getBoundingClientRect()].map((r) => [r.left, r.top, r.right, r.bottom])")
        check('on a computer it is a pill in the middle of the header, which stays at the top', at[1][1] <= 20 and at[0][0] > 350 and at[0][2] < at[2][0] - 40, at)
        check('no page errors', not errs, errs[:2])
        ctx.close()

        print('A centerpiece for every look')
        looks = ['newyear', 'lunarnewyear', 'valentines', 'stpatricks', 'easter', 'pizzaday', 'memorial', 'july4', 'laborday', 'midautumn',
                 'halloween', 'muertos', 'diwali', 'thanksgiving', 'christmas', 'beach', 'tropical', 'fireflies']
        place = """(wide) => { const e = [...document.querySelectorAll(wide ? '.panel.has-tree [data-card-piece], .panel.has-tree [data-card-tree]' : '[data-card-piece], [data-card-tree]')][0]; if (!e) return null;
            const b = e.getBoundingClientRect(), card = (wide ? e.closest('.panel') : document.querySelector('.ss-carousel > *')).getBoundingClientRect(), im = e.querySelector('img');
            // the words of its card that it stands on
            const walk = document.createTreeWalker(wide ? e.closest('.panel') : document.querySelector('.ss-carousel > *'), 4), range = document.createRange(), under = [];
            while (walk.nextNode()) { if (!walk.currentNode.textContent.trim()) continue; range.selectNodeContents(walk.currentNode); for (const r of range.getClientRects()) if (r.width > 1 && r.right > b.left + 2 && r.left < b.right - 2 && r.bottom > b.top + 4 && r.top < b.bottom) under.push(walk.currentNode.textContent.trim().slice(0, 16)); }
            return { id: e.dataset.cardPiece || 'christmas', h: Math.round(b.height), painted: im ? im.complete && im.naturalWidth > 200 : true, inside: b.left >= card.left - 1 && b.right <= card.right + 1 && b.bottom <= card.bottom + 14, under }; }"""
        # the four with a garland across the ticker: its words ride above it there, and only there
        swags, tick = {'christmas', 'newyear', 'july4', 'diwali'}, []
        words = """() => { const head = document.querySelector('.ss-app-header'), p = head && head.querySelector('.ss-marquee-pill'); if (!p || !p.textContent.trim()) return null;
            const r = document.createRange(); r.selectNodeContents(p.firstElementChild); return [document.documentElement.classList.contains('ls-swag'), Math.round(head.getBoundingClientRect().bottom - r.getBoundingClientRect().bottom)]; }"""
        for size, wide, least in (((390, 844), False, 90), ((360, 640), False, 0), ((1440, 900), True, 150)):
            bad = []
            for look in (looks if not wide else looks[::3]) if size != (360, 640) else looks[:3]:
                ctx, page, errs = preview(look, size)
                at = None
                for _ in range(24):
                    page.wait_for_timeout(250)
                    at = page.evaluate(place, wide)
                    if at and at['painted']:
                        break
                # a phone too low for one has none, and nothing is squeezed for it
                if (at is None and least) or (at and (at['id'] != look or at['h'] < max(64, least) or not at['painted'] or not at['inside'] or at['under'])) or errs:
                    bad.append((look, at, errs[:1]))
                if size == (390, 844):
                    got = None
                    for _ in range(16):
                        got = page.evaluate(words)
                        if got and got[0] == (look in swags):
                            break
                        page.wait_for_timeout(250)
                    if not got or got[0] != (look in swags) or (got[1] < 11) == (look in swags):
                        tick.append((look, got))
                ctx.close()
            check(f'{size[0]} x {size[1]}: painted, inside its card, over no words', not bad, bad[:3])
            if size == (390, 844):
                check("a garland never hangs over the ticker's words", not tick, tick[:4])
        # sparks off the anvil: gold lines above it that were not there before
        ctx, page, errs = preview('laborday', (390, 844))
        page.wait_for_selector('[data-card-piece="laborday"]', timeout=9000)
        most = page.evaluate("""async () => { const cv = document.getElementById('ss-holiday-decor'), k = cv.width / innerWidth, c = cv.getContext('2d'), b = document.querySelector('[data-card-piece="laborday"]').getBoundingClientRect(), x = b.left + b.width * 0.735, y = b.top + b.height * 0.49, seen = [];
            for (let i = 0; i < 90; i++) { await new Promise((r) => setTimeout(r, 90)); const d = c.getImageData(Math.round((x - 30) * k), Math.round((y - 34) * k), Math.round(60 * k), Math.round(32 * k)).data; let n = 0; for (let j = 3; j < d.length; j += 4) if (d[j] > 90) n++; seen.push(n); } return [Math.min(...seen), Math.max(...seen)]; }""")
        check('sparks fly off the anvil now and then', most[1] > 25 and most[0] < 8, most)
        check('no page errors', not errs, errs[:2])
        ctx.close()
        browser.close()

    print('\nAll Hunt holiday checks passed.' if not failures else f'\n{len(failures)} check(s) failed: {failures}')
    sys.exit(1 if failures else 0)


main()
