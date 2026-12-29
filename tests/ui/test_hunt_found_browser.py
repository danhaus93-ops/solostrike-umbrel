#!/usr/bin/env python3
"""A block you found, on the Hunt card for a day (3.9.41), in a real browser, in LoneStrike
and in LoneStrike Cash. Gavin: "Do any of the hunt strike cards show something when a block
is found?"

    python3 tests/ui/test_hunt_found_browser.py --dist /tmp/ls-ui-dist [--chrome PATH | --webkit] [--part looks|sizes|life|words]

What it checks:
  looks  in every theme with a Hunt of its own and in the ones the app came with, with every
         animation: BLOCK FOUND and its number are there, inside the card and over nothing else;
         the block itself stands over it, unless the theme's storm lights the whole place up;
         nothing comes up before the card is looked at; in Performance Mode nothing of it moves
  sizes  the same on phones small and large, and on a computer
  life   a block found while you watch: the full-screen party first, and the Hunt only after it is
         closed; the party comes with the pool's own message, not with the next update, and leaves
         nothing on the screen (3.9.43); a block of yesterday, a lost one and one solved elsewhere
         show nothing; a day later it is gone; Settings' preview goes from the party to the card,
         for a minute
  words  it fits in all eighteen languages, on the smallest phone
"""
import argparse
import functools
import http.server
import io
import json
import os
import re
import socketserver
import sys
import threading
import time

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402  its stand-in API's data

HOST = 'hunt.lonestrike.test'
HOUR = 3600
LANGS = ['en', 'es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'it', 'ko', 'id', 'vi', 'tr', 'th', 'pl', 'nl', 'uk']
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'), flush=True)
    if not ok:
        failures.append(name)


def block(coin, hours=2.0, **more):
    t = int((time.time() - hours * HOUR) * 1000)
    return {'height': 904321 if coin == 'btc' else 931204, 'hash': '0' * 19 + 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60', 'ts': t, 'timestamp': t, 'finder': 'bitaxe-1', 'worker': 'bitaxe-1',
            'reward': 3.13, 'difficulty': 1.2e14, 'shareDiff': 1.9e14, **more}


# where everything is, in the Hunt's own picture: what stands there, its plate, and whether its words are cut
LOOK = r"""() => {
  const v = document.querySelector('[data-hunt-view]'), h = v && v.querySelector('.hf'); if (!v) return null; const V = v.getBoundingClientRect(), at = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [r.left - V.left, r.top - V.top, r.right - V.left, r.bottom - V.top].map((q) => Math.round(q)); };
  if (!h) return { w: V.width, h: V.height, on: false };
  const p = h.querySelector('.hf-plate'), cut = [...p.children].some((e) => e.scrollWidth > p.clientWidth + 1 || e.getBoundingClientRect().bottom > p.getBoundingClientRect().bottom + 1);
  return { w: V.width, h: V.height, on: true, n: h.getAttribute('data-hunt-found'), name: h.getAttribute('aria-label'), words: p.innerText, plate: at(p), thing: at(h.querySelector('[data-trophy]')), pick: !!h.querySelector('.hf-pick'), cut, seen: getComputedStyle(p).opacity };
}"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--shots', default='', help='a folder for pictures of what it saw')
    ap.add_argument('--part', default='looks|sizes|life|words', help='only these')
    args = ap.parse_args()
    parts = args.part.split('|')
    if args.shots:
        os.makedirs(args.shots, exist_ok=True)

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    socketserver.ThreadingTCPServer.daemon_threads = True
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{"127.0.0.1" if args.webkit else HOST}:{port}/'

    with sync_playwright() as p:
        browser = p.webkit.launch() if args.webkit else p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run',
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])

        class App:
            def __init__(self, coin='btc', theme='classic', anim='lightning', blocks=None, size=(390, 844), still=False, lang='en', go=True, clock=False):
                self.st = T.state(coin, found=False, price=.12 if coin == 'bch' else None)
                self.st['hashrate'] = {**self.st['hashrate'], 'current': 22.8e12}
                self.st['blocks'] = [block(coin)] if blocks is None else blocks
                self.errors, self.socks, self.size = [], [], size
                self.ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2, service_workers='block', locale='en-US')
                keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_lang_v1': lang, 'ss_theme_v1': theme,
                        'ss_hunt_anim_v1': anim, 'ss_performance_mode_v1': 'true' if still else 'false'}
                self.ctx.add_init_script('for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);' % json.dumps(keep))
                self.ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
                self.ctx.route('https://**', lambda r: r.abort())
                answers = {'/api/config': {'payoutAddress': self.st['payoutAddress'], 'ok': True}, '/api/health/detailed': T.HEALTH, '/api/ports': {'main': '3333', 'platform': 'umbrel', 'coin': coin},
                           '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}, '/api/daily': {'days': []}}
                self.ctx.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({**answers, '/api/state': self.st}.get(r.request.url.split(f':{port}', 1)[-1].split('?')[0], {'ok': True}))))
                self.page = self.ctx.new_page()
                self.page.on('pageerror', lambda e: self.errors.append(str(e)[:200]))
                self.page.route_web_socket(re.compile(r'.*/api/ws.*'), self.sock)
                if clock:
                    self.page.clock.install()
                self.page.goto(base)
                self.page.wait_for_selector('.ssdesk' if size[0] >= 600 else '.ss-carousel > *', timeout=30000)
                if go:
                    self.go()

            def sock(self, s):
                self.socks.append(s)
                s.send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))

            def say(self, **more):
                self.st = {**self.st, **more}
                self.socks[-1].send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))

            def go(self):      # to the Hunt's card
                self.page.wait_for_selector('[data-hunt-view]', state='attached', timeout=20000)
                if self.size[0] >= 1000 or self.page.evaluate("() => !document.querySelector('.ss-carousel')"):      # the computer's pages, a phone on its side has them too
                    self.page.keyboard.press('ArrowRight')
                    return
                self.page.evaluate("() => { const c = document.querySelector('.ss-carousel'), i = [...c.children].findIndex((k) => k.querySelector('[data-hunt-view]')); c.scrollTo({ left: i * c.clientWidth * (getComputedStyle(c).direction === 'rtl' ? -1 : 1), behavior: 'instant' }); }")

            def look(self):
                return self.page.evaluate(LOOK)

            def up(self, ms=15000):      # it is up, and its plate has come to rest: in one place, three looks in a row
                end, was, same = time.time() + ms / 1000, None, 0
                while time.time() < end and same < 3:
                    self.page.wait_for_timeout(150)
                    q = self.look()
                    at = [round(v) for v in q['plate']] if q and q['on'] and float(q['seen']) > .99 else None
                    same, was = (same + 1 if at and at == was else 0), at
                self.page.wait_for_timeout(300)
                return self.look()

            def picture(self):
                r = self.page.evaluate("() => { const r = document.querySelector('[data-hunt-view]').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }")
                return np.asarray(Image.open(io.BytesIO(self.page.screenshot(clip=r))).convert('RGB')).astype(int)

            def shares(self):            # nothing strikes but a share (3.9.54): five of them, over two seconds
                self.socks[-1].send(json.dumps({'type': 'BEATS', 'data': [[80 + 450 * i, 1, 4e5 * (1 + i), 0] for i in range(5)]}))

            def moves(self, ms):
                a = self.picture()
                self.page.wait_for_timeout(ms)
                b = self.picture()
                return int((np.abs(a - b).max(2) > 24).sum()) if a.shape == b.shape else -1

            def shot(self, name):
                if args.shots:
                    self.page.screenshot(path=f'{args.shots}/{name}.jpg', type='jpeg', quality=82)

            def close(self):
                self.ctx.close()

        def stands(q, thing):
            """inside the picture, its number readable, the block over the plate and not under it"""
            bad = []
            if not q or not q['on']:
                return [q]
            a, w, h = q['plate'], q['w'], q['h']
            thing = thing and h >= 170      # no room for it on the smallest phones: the plate alone
            q = {**q, 'thing': q['thing'] if q['thing'] and q['thing'][2] > q['thing'][0] else None}
            if a[0] < 0 or a[1] < 0 or a[2] > w + 1 or a[3] > h + 1:
                bad.append(('plate', a, w, h))
            if abs((a[0] + a[2]) / 2 - w / 2) > 3:
                bad.append(('not in the middle', a, w))
            if q['cut']:
                bad.append(('words cut', q['words']))
            if thing != bool(q['thing']):
                bad.append(('thing', q['thing']))
            if thing and q['thing']:
                t = q['thing']
                if t[0] < -2 or t[1] < 0 or t[2] > w + 2 or t[1] > a[1] - 30 or t[2] - t[0] < 40:
                    bad.append(('block', t, a, w, h))
            return bad

        if 'looks' in parts:
            ALL = [('btc', 'classic', a) for a in ('lightning', 'pickaxe', 'noncefield', 'ticker')] + [('btc', 'steampunk', 'lightning'), ('btc', 'steampunk', 'pickaxe'), ('btc', 'paper', 'lightning')]
            ALL += [('bch', t, a) for t in ('cash', 'steampunk', 'greenback', 'vault', 'roll', 'jade') for a in ('lightning', 'pickaxe')]
            for coin, theme, anim in ALL:
                print(f'--- {coin} {theme} {anim}', flush=True)
                storm = anim == 'lightning' and theme not in ('classic', 'cash', 'paper')
                app = App(coin, theme, anim, go=False)
                app.page.wait_for_selector('[data-hunt-view]', state='attached')
                app.page.wait_for_timeout(900)
                away = app.page.evaluate("() => { const r = document.querySelector('[data-hunt-view]').getBoundingClientRect(); return r.left >= innerWidth || r.top >= innerHeight; }")
                check('nothing comes up before the card is looked at', not away or not app.look()['on'], app.look())
                app.go()
                q = app.up()
                num = '904,321' if coin == 'btc' else '931,204'
                check('BLOCK FOUND and its number', q and q['on'] and num in q['words'] and 'BLOCK FOUND' in q['words'] and num in q['name'], q)
                check('inside the card, in the middle, whole' + ('; the storm lights the place up instead' if storm else '; the block stands over it'), not stands(q, not storm), stands(q, not storm))
                check('something is going on behind it', any((app.shares(), app.moves(ms))[1] > 40 for ms in (700, 1500)))
                app.shot(f'{coin}-{theme}-{anim}')
                check('no errors on the page', not app.errors, app.errors[:2])
                app.close()
                app = App(coin, theme, anim, still=True)
                app.up()
                app.page.wait_for_timeout(7000)      # its one picture is drawn a few times, for paintings come in late
                while time.time() % 60 > 56 or time.time() % 60 < 4:      # Steampunk's clock tower goes on by the minute, and may
                    app.page.wait_for_timeout(500)
                q, m = app.look(), app.moves(1200)
                check('in Performance Mode it is there, and stands still', not stands(q, not storm) and not q['pick'] and m == 0, (stands(q, not storm), q and q['pick'], m))
                app.shot(f'{coin}-{theme}-{anim}-still')
                app.close()

        if 'sizes' in parts:
            for coin, theme, anim in (('btc', 'classic', 'lightning'), ('btc', 'classic', 'pickaxe'), ('btc', 'steampunk', 'lightning'), ('btc', 'steampunk', 'pickaxe'), ('bch', 'vault', 'pickaxe'), ('bch', 'greenback', 'pickaxe'), ('bch', 'roll', 'pickaxe'), ('bch', 'jade', 'lightning'), ('bch', 'vault', 'lightning')):
                storm = anim == 'lightning' and theme != 'classic'
                for size in ((320, 568), (360, 640), (375, 667), (390, 720), (430, 932), (1280, 800), (1920, 1080)):
                    app = App(coin, theme, anim, size=size)
                    q = app.up()
                    check(f'{theme} {anim} at {size[0]}x{size[1]}', not stands(q, not storm), stands(q, not storm))
                    app.shot(f'{coin}-{theme}-{anim}-{size[0]}')
                    app.close()

        if 'life' in parts:
            for coin, theme in (('btc', 'classic'), ('btc', 'steampunk'), ('bch', 'cash'), ('bch', 'vault')):
                print(f'--- a block found while you watch ({coin} {theme})', flush=True)
                old = {**block(coin, 90), 'height': 900000}
                app = App(coin, theme, 'lightning', blocks=[old])
                app.page.wait_for_timeout(1500)
                check('a block of the week before shows nothing', not app.look()['on'], app.look())
                app.say(blocks=[block(coin, 0), old])
                party = app.page.locator('.lscc' if coin == 'bch' else '.ls-bfm').first
                try:
                    party.wait_for(state='visible', timeout=8000)
                    seen = True
                except Exception:      # noqa: BLE001
                    seen = False
                check('the party first', seen)
                app.page.wait_for_timeout(1800)
                check('and the Hunt waits for it', not app.look()['on'], app.look())
                app.page.mouse.click(195, 300)
                q = app.up()
                check('closed, the Hunt goes on with it', q and q['on'] and ('904,321' in q['words'] or '931,204' in q['words']), q)
                app.say(blocks=[{**block(coin, 0), 'state': 'orphaned'}, old])
                for _ in range(20):      # at once; on a busy machine a little later
                    app.page.wait_for_timeout(300)
                    q = app.look()
                    if not q['on']:
                        break
                check('a block that is lost again takes it down', not q['on'], q)
                check('no errors on the page', not app.errors, app.errors[:2])
                app.close()
            # 3.9.54: on a screen that is wider than high (a tablet on the wall, a phone on its side, a computer) what was
            # found stood small in the corner, as on a phone, over a button as wide as the screen
            INFO = r"""() => { const q = (s) => document.querySelector('.ls-bfm ' + s), r = (s) => q(s).getBoundingClientRect(), h = r('.bi-h'), w = r('.bi-r'), b = r('.ls-bfm-go button'), f = r('.bi-f'), c = [...document.querySelectorAll('.ls-bfm canvas')].map((e) => e.getBoundingClientRect().height);
              return { row: Math.min(h.bottom, w.bottom) - Math.max(h.top, w.top) > .5 * w.height, off: Math.round((Math.min(h.left, w.left) + Math.max(h.right, w.right)) / 2 - innerWidth / 2), size: parseFloat(getComputedStyle(q('.bi-h')).fontSize), button: Math.round(b.width), end: Math.round(innerHeight - b.bottom),
                order: h.bottom <= f.top + 8 && f.bottom <= b.top + 1, wide: document.documentElement.scrollWidth - innerWidth, picture: Math.max(...c) / innerHeight }; }"""
            for theme, size, least in (('classic', (1280, 614), 44), ('paper', (1920, 1080), 60), ('holidays', (812, 375), 28), ('classic', (667, 331), 23), ('steampunk', (1280, 614), 28), ('steampunk', (812, 375), 20), ('classic', (390, 844), 28)):
                app = App('btc', theme, 'pickaxe', blocks=[], size=size)
                app.page.wait_for_timeout(1500)
                app.socks[-1].send(json.dumps({'type': 'BLOCK_FOUND', 'data': block('btc', 0)}))
                app.page.wait_for_selector('.ls-bfm .bi-r', timeout=8000)
                app.page.wait_for_timeout(900)
                q = app.page.evaluate(INFO)
                good = q['wide'] <= 0 and q['order'] and 4 <= q['end'] <= 60 and q['size'] >= least
                if size[0] > size[1]:
                    good = good and q['row'] and abs(q['off']) <= 4 and q['button'] < size[0] * .4 and q['picture'] > .6
                else:
                    good = good and not q['row'] and q['button'] == size[0] - 48      # upright as it was
                check(f'{theme} at {size[0]}x{size[1]}: what was found stands in its place, large enough', good and not app.errors, (q, app.errors[:2]))
                app.shot(f'party-{theme}-{size[0]}')
                app.close()
            # 3.9.62: with the difficulty of a real block in it, LoneStrike Cash's line below the block broke in two, from edge to edge
            LINE = """() => { const e = document.querySelector('.lscc-meta'), r = e.getBoundingClientRect(), c = document.createRange(); c.selectNodeContents(e); return { text: e.innerText.replace(/\\s+/g, ' '), lines: new Set([...c.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.bottom / 6))).size,
              sides: Math.round(Math.min(r.left, innerWidth - r.right)), size: parseFloat(getComputedStyle(e).fontSize) }; }"""
            for theme, size, lang in (('cash', (390, 844), 'en'), ('cash', (320, 568), 'en'), ('cash', (375, 667), 'de'), ('steampunk', (390, 844), 'en'), ('jade', (360, 640), 'en'), ('roll', (320, 568), 'en'), ('greenback', (390, 844), 'ru'), ('vault', (375, 667), 'ja')):
                app = App('bch', theme, 'pickaxe', blocks=[], size=size, lang=lang)
                app.page.wait_for_timeout(1200)
                app.socks[-1].send(json.dumps({'type': 'BLOCK_FOUND', 'data': block('bch', 0, shareDiff=812.4e9)}))
                app.page.wait_for_selector('.lscc.struck', timeout=15000)
                app.page.wait_for_timeout(1200)
                q = app.page.evaluate(LINE)
                check(f'{theme} at {size[0]}x{size[1]}, {lang}: its height and difficulty on one line', q['lines'] == 1 and q['sides'] >= 10 and q['size'] >= 9.5 and '812.40' in q['text'], q)
                app.close()
            # 3.9.43: an old box ("BLOCK STRUCK!", tap to dismiss) came up first, under the party, and stayed
            # over the dashboard after it; the party itself waited for the next update, up to 5 seconds away
            OVER = r"""() => [...document.querySelectorAll('body *')].filter((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.position === 'fixed' && c.visibility !== 'hidden' && +c.opacity > .05
              && r.width > 200 && r.height > 120 && r.top < innerHeight && r.bottom > 0 && e.innerText.trim(); }).map((e) => e.innerText.replace(/\s+/g, ' ').slice(0, 90))"""
            for coin, theme in (('btc', 'classic'), ('btc', 'steampunk'), ('bch', 'cash'), ('bch', 'jade')):
                print(f"--- the pool's own message about a block ({coin} {theme})", flush=True)
                app = App(coin, theme, 'lightning', blocks=[])
                app.page.wait_for_timeout(1500)
                before = app.page.evaluate(OVER)
                num = '904,321' if coin == 'btc' else '931,204'
                app.socks[-1].send(json.dumps({'type': 'BLOCK_FOUND', 'data': block(coin, 0)}))
                end, over = time.time() + 6, []
                while time.time() < end and not any(num in x or num.replace(',', '') in x.replace(' ', '') for x in over):
                    app.page.wait_for_timeout(100)
                    over = [x for x in app.page.evaluate(OVER) if x not in before]
                check('the party comes with it, without waiting for an update', any(num in x or num.replace(',', '') in x.replace(' ', '') for x in over), over)
                app.page.wait_for_timeout(1800)
                over = [x for x in app.page.evaluate(OVER) if x not in before]
                check('and nothing else over it', not any(re.search('tap to dismiss', x, re.I) for x in over), over)
                app.page.mouse.click(195, 300)
                app.page.wait_for_timeout(1500)
                over = [x for x in app.page.evaluate(OVER) if x not in before]
                check('closed with one tap, and nothing is left on the screen', not over, over)
                q = app.up()
                check('the Hunt goes on with it', q and q['on'] and num in q['words'], q)
                check('no errors on the page', not app.errors, app.errors[:2])
                app.close()
            print('--- what shows nothing', flush=True)
            for name, coin, blocks in (('25 hours old', 'btc', [block('btc', 25)]), ('solved elsewhere, and paid you', 'bch', [block('bch', 1, external=True)]), ('orphaned', 'bch', [block('bch', 1, state='orphaned')]), ('none', 'btc', [])):
                app = App(coin, 'classic' if coin == 'btc' else 'cash', 'lightning', blocks=blocks)
                app.page.wait_for_timeout(1800)
                check(name, not app.look()['on'] and app.look()['h'] > 100, app.look())
                app.close()
            for coin, theme, size in (('btc', 'steampunk', (390, 844)), ('bch', 'greenback', (390, 844)), ('btc', 'classic', (1280, 800))):
                print(f"--- Settings' preview ({coin} {theme} {size[0]})", flush=True)
                app = App(coin, theme, 'lightning', blocks=[], size=size, go=False)
                pg = app.page
                pg.wait_for_timeout(1200)
                (pg.locator('.ssdesk button', has_text='⚙').first if size[0] >= 1000 else pg.locator('button[title="Settings"], button[aria-label="Settings"], header button').last).click()
                pg.get_by_role('button', name='Hunt', exact=True).first.click()
                pg.get_by_role('button', name=re.compile('Preview Celebration')).click()
                pg.wait_for_timeout(1500)
                check('the party, and Settings is closed', pg.get_by_role('button', name=re.compile('Preview Celebration')).count() == 0)
                pg.mouse.click(size[0] // 2, 300)
                q = app.up()
                r = pg.evaluate("() => { const r = document.querySelector('[data-hunt-view]').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), innerWidth]; }")
                check('and you are at the Hunt, with it up', q and q['on'] and r[0] >= 0 and r[2] <= r[3], (q, r))
                app.shot(f'preview-{coin}-{size[0]}')
                pg.wait_for_timeout(57000)
                end = time.time() + 12
                while time.time() < end and app.look()['on']:
                    pg.wait_for_timeout(400)
                check('for a minute', not app.look()['on'], app.look())
                check('no errors on the page', not app.errors, app.errors[:2])
                app.close()

        if 'words' in parts:
            print('--- languages', flush=True)
            for coin, theme, anim in (('btc', 'classic', 'pickaxe'), ('btc', 'steampunk', 'lightning'), ('bch', 'jade', 'lightning'), ('bch', 'greenback', 'pickaxe')):
                bad, said = [], set()
                for lang in LANGS:
                    app = App(coin, theme, anim, size=(320, 568), still=True, lang=lang)
                    q = app.up()
                    said.add(q['words'].split('\n')[0] if q and q['on'] else lang)
                    bad += [(lang, v) for v in stands(q, not (anim == 'lightning'))]
                    app.close()
                check(f'{theme}: whole in every language on a 320-pixel phone', not bad, bad[:4])
                check(f'{theme}: and said in each of them', len(said) >= 18, sorted(said))
        browser.close()
    srv.shutdown()
    print('\nall passed' if not failures else f'\n{len(failures)} FAILED: ' + '; '.join(failures))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
