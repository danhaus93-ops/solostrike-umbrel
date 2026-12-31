#!/usr/bin/env python3
"""The Steampunk theme (3.9.37) in a browser, on the built UI, in both apps:

  - it is only there for those who pick it: any other look asks for none of its pictures
  - behind the cards the machinery turns, more or less of it as Card Frost is set; in Performance
    Mode it stands
  - the hashrate is on its bulbs, a figure each, and the furnace burns at the end of their bench;
    its decimal point is a lamp of its own, at the foot of the figures and as bright as they are
  - the engine on the node's card runs while the node answers, its lamps say how the node is,
    and it stands when the node is gone; in Performance Mode it stands and keeps its lamps.
    Its steam rises in front of the rows above it, and is not in the way of a finger
  - the gauges' needles stand where the numbers are
  - the painted podium under the first three miners, the strongbox of the next block, the settings' icons
  - a found block opens the machine hall, its title in the app's language inside the screen
  - LoneStrike Cash has its own pictures, all of them, and its bills
  - with every picture missing nothing breaks
  - the loading screen: the great gear turns and the needle climbs (LoneStrike Cash: its cube and bills
    in the green hall); it stands in Performance Mode
  - while the node catches up, the banner names the app's own node, in the app's language
  - on a computer a pop-up is a window, not the width of the screen
  - Pulse: Tesla coils stand on their deck and strike; Find Me goes up to yours; the globe turns
    in its stand, an old map on it, and a pin lands where it was put; in Performance Mode both
    stand still. The world map comes from the app, from nowhere else

    python3 tests/ui/test_steampunk_browser.py --dist DIR --chrome PATH
    python3 tests/ui/test_steampunk_browser.py --dist DIR --webkit      (Safari's engine: an iPhone's)
"""
import argparse
import functools
import http.server
import io
import json
import os
import re
import socketserver
import threading
import time

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

HOST = 'steam.lonestrike.test'
BTC = 'bc1qlonestrikedemo00000000000000000000000'
BCH = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt'
NET = {'btc': 1.48e14, 'bch': 559.11e9}
STEAM = re.compile(r'/steam/([a-z0-9-]+)\.webp')
ANGLE = "(g) => { const m = getComputedStyle(g).transform.match(/matrix\\(([^)]+)\\)/); if (!m) return null; const [a, b] = m[1].split(',').map(Number); return Math.atan2(b, a) * 180 / Math.PI; }"
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'), flush=True)
    if not ok:
        failures.append(name)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--shots', default='', help='a folder for pictures of what it saw')
    args = ap.parse_args()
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
    now = int(time.time() * 1000)

    def state(coin, **more):
        addr = BTC if coin == 'btc' else BCH
        rigs = [('s19xp', 134e12, 41e9), ('nerdqaxe', 4.8e12, 36e9), ('octaxe', 9.6e12, 31e9), ('nano', 6e12, 26e9)]
        return {'status': 'running', 'payoutAddress': addr, 'network': {'height': 929000, 'difficulty': NET[coin], 'hashrate': 9.6e20},
                'prices': {'USD': 46700 if coin == 'btc' else 184}, 'netBlocks': [], 'rentals': [], 'minerModels': {},
                'blocks': [{'height': 928100, 'hash': 'ab' * 32, 'ts': now - 9 * 86400000, 'worker': f'{addr}.s19xp', 'reward': 3.13, 'amount': 3.13}],
                'workers': [{'name': f'{addr}.{n}', 'status': 'online', 'hashrate': h, 'hashrate5m': h, 'shares': 900, 'rejected': 0, 'lastSeen': now, 'bestshare': b, 'live': {}} for n, h, b in rigs],
                'nodeInfo': {'connected': True, 'subversion': '/Satoshi:30.0.0/' if coin == 'btc' else '/Bitcoin Cash Node:29.2.0/', 'peers': 24, 'peersIn': 14, 'peersOut': 10, 'relayFee': 1e-5, 'mempoolCount': 4200, 'mempoolBytes': 2.4e6},
                'sync': {'blocks': 929000, 'headers': 929000, 'progress': 1, 'warn': False}, 'zmq': {'enabled': True, 'connected': True, 'status': 'live', 'lastBlockHeardAt': now - 60000},
                'luck': {'progress': 63.4, 'blocksExpected': 1.63, 'blocksFound': 1, 'luck': 61.3}, 'retarget': {'progressPercent': 63.2, 'difficultyChange': 2.41, 'remainingBlocks': 742, 'remainingTime': 432000000},
                'hashrate': {'current': 1.544e14, 'peak': 1.6e14, 'history': [], 'averages': {}}, 'bestshare': 41.2e9, 'blockReward': {'totalBtc': 3.13},
                'shares': {'accepted': 3000, 'acceptedCount': 3000, 'rejected': 2, 'rejectedCount': 2}, **more}

    with sync_playwright() as p:
        browser = p.webkit.launch() if args.webkit else p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run'])

        class App:
            def __init__(self, coin, theme='steampunk', size=(390, 844), pictures=True, still=False, lang='en', loading=False, pulse='', hall=False, frost=None, **more):
                self.st, self.errors, self.socks, self.asked, self.coin = state(coin, **more), [], [], {}, coin
                self.ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2)
                self.ctx.add_init_script("localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_wizard_completed_v1','true');"
                                         f"localStorage.setItem('ss_lang_v1','{lang}');localStorage.setItem('ss_api_key_v1','k');localStorage.setItem('ss_pulse_onboard_seen_v1','1');"
                                         f"localStorage.setItem('ss_theme_v1','{theme}');localStorage.setItem('ss_last_celebrated_block_height_v1','928100');"
                                         + ("localStorage.setItem('ss_performance_mode_v1','true');" if still else '')
                                         + (f"localStorage.setItem('ss_card_frost','{frost}');" if frost is not None else '')
                                         + (f"localStorage.setItem('ss_pulse_anim_v1','{pulse}');" if pulse else ''))
                self.ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
                self.away = []          # what it asked of any other server
                self.ctx.route('https://**', lambda r: (self.away.append(r.request.url), r.abort()))
                if not pictures:
                    self.ctx.route(STEAM, lambda r: r.abort())
                self.ctx.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(
                    {'/api/state': self.st, '/api/config': {'payoutAddress': self.st['payoutAddress']}, '/api/ports': {'main': '3333', 'sv2': '3336', 'platform': 'umbrel', 'coin': coin},
                     '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}}.get(r.request.url.split(f':{port}', 1)[-1].split('?')[0], {}))))
                if loading:      # the pool never answers
                    self.ctx.route('**/api/state', lambda r: None)
                self.page = self.ctx.new_page()
                self.page.on('pageerror', lambda e: self.errors.append(str(e)[:200]))
                self.page.on('response', lambda r: self.asked.__setitem__(STEAM.search(r.url).group(1), r.status) if STEAM.search(r.url) else None)
                self.page.route_web_socket(re.compile(r'.*/api/ws.*'), (lambda s: self.socks.append(s)) if loading else self.sock)
                self.page.goto(base)
                if not hall:      # what turns behind the cards would be in every picture taken of one
                    self.page.add_style_tag(content='#ls-hall{display:none!important}')
                if loading:
                    return
                self.page.wait_for_selector('.ssdesk' if size[0] > 900 else '.ss-carousel > *', timeout=20000)
                self.page.wait_for_timeout(900)

            def sock(self, s):
                self.socks.append(s)
                s.send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))

            def say(self, **more):
                self.st = {**self.st, **more}
                self.socks[-1].send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))
                self.page.wait_for_timeout(400)

            def card(self, title):
                i = self.page.evaluate("(t) => { const c = document.querySelector('.ss-carousel'); const i = [...c.children].findIndex((k) => k.textContent.slice(0, 60).toLowerCase().includes(t)); if (i >= 0) c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); return i; }", title.lower())
                assert i >= 0, f'no card called {title}'
                card = self.page.locator('.ss-carousel > *').nth(i)
                # Safari moves the row a while after it is told to
                self.until(lambda: abs(card.evaluate("(c) => c.getBoundingClientRect().left - c.parentElement.getBoundingClientRect().left")) < 3)
                self.page.wait_for_timeout(500)
                return card

            def until(self, true, secs=15):
                end = time.time() + secs
                while time.time() < end:
                    if true():
                        return True
                    self.page.wait_for_timeout(200)
                return bool(true())

            def shot(self, name):
                if args.shots:
                    self.page.screenshot(path=os.path.join(args.shots, f"{'webkit' if args.webkit else 'chrome'}-{self.coin}-{name}.png"))

            def look(self, locator):
                return np.asarray(Image.open(io.BytesIO(locator.screenshot())).convert('RGB')).astype(np.int16)

            def moves(self, locator, wait=260):
                a = self.look(locator)
                self.page.wait_for_timeout(wait)
                return float((np.abs(self.look(locator) - a).max(axis=2) > 24).mean())

            def runs(self, locator, much):      # without a graphics card a frame can take Safari a second
                return self.until(lambda: self.moves(locator) > much, 20)

            def needle(self, card, want):
                n = card.locator('.ls-needle').first
                n.wait_for(state='attached')
                seen = [None]

                def rests():             # it swings past its value first, and comes back to it
                    a = n.evaluate(ANGLE)
                    self.page.wait_for_timeout(350)
                    seen[0] = n.evaluate(ANGLE)
                    return abs(a - want) < .6 and abs(seen[0] - want) < .6
                return self.until(rests), (seen[0], want)

            def close(self):
                check(f'no page errors ({self.coin})', not self.errors, self.errors[:2])
                self.ctx.close()

        print('--- any other look', flush=True)
        for coin, theme in (('btc', 'classic'), ('bch', 'cash')):
            app = App(coin, theme)
            for title in ('Node', 'Hot Streak', 'Top Miners'):
                app.card(title)
            check(f'{theme}: none of its pictures is asked for', app.asked == {}, sorted(app.asked))
            check(f'{theme}: no engine, gauge, medal or painted icon', app.page.locator('.ls-engine, .ls-gauge, .ls-medal, .ls-ico, .ls-prize, .ls-furnace, .ls-read, .lc-struck, #ls-hall').count() == 0)
            app.close()

        for coin, name in (('btc', 'LoneStrike'), ('bch', 'LoneStrike Cash')):
            print(f'--- {name}', flush=True)
            app = App(coin)
            pg = app.page
            node = app.card('Node')
            engine = node.locator('canvas.ls-engine')
            engine.wait_for()
            pg.wait_for_timeout(1500)
            box = engine.bounding_box()
            check('the engine stands on the node\'s card, big enough to see', box['height'] > 150 and box['width'] > 280, box)
            check('  and runs', app.runs(engine, .01))
            app.shot('node')

            def lamp(i):    # the middle of each lens (Engine.jsx: LAMPS on a sheet 798 x 612, 86 above it, 6 beside it)
                now_ = engine.bounding_box()      # a banner at the top (ZMQ is down) makes the card lower
                w, h = now_['width'], now_['height']
                k = min(w / 810, h / 706)
                x, y = (w - 798 * k) / 2 + (396, 513.9, 630)[i] * k, (h - 698 * k) / 2 + (86 + 104.5) * k
                im = app.look(engine)
                px = im[int((y - 6) * 2):int((y + 6) * 2), int((x - 6) * 2):int((x + 6) * 2)].reshape(-1, 3).mean(axis=0)
                r, g, b_ = px
                return 'off' if max(r, g) < 150 else 'green' if g > r + 25 else 'amber' if g > .72 * r and b_ < .8 * g else 'red'
            lamps = lambda: [lamp(0), lamp(1), lamp(2)]
            check('  its lamps: node, sync and ZMQ are fine', app.until(lambda: lamps() == ['green'] * 3), lamps())
            STEAM_UP = """() => { const c = document.querySelector('canvas.ls-vapour'), up = Math.round(-parseFloat(c.style.top) || 0); if (!up) return [0, 0, 0, 0]; const d = c.getContext('2d').getImageData(0, 0, c.width, up).data; let n = 0, top = up, most = 0; for (let i = 3; i < d.length; i += 4) { const y = Math.floor(i / 4 / c.width); if (y < up - 24) most = Math.max(most, d[i]); if (d[i] > 20) { n++; top = Math.min(top, y); } } return [up, n, up - top, most / 255]; }"""
            check('  its steam rises in front of the rows above it', app.until(lambda: pg.evaluate(STEAM_UP)[2] > 60 and pg.evaluate(STEAM_UP)[1] > 1500, 25), pg.evaluate(STEAM_UP))
            check('  never so dense that a word is lost behind it', pg.evaluate(STEAM_UP)[3] < .6, pg.evaluate(STEAM_UP))
            check('  a finger goes through it', pg.evaluate("() => { const r = document.querySelector('canvas.ls-vapour').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width * .3, r.top + 20); return !e.matches('canvas'); }"))
            check('  and named under it', [t.strip().upper() for t in node.locator('.ls-lamps > span').all_inner_texts()] == ['NODE', 'SYNC', 'ZMQ'])
            app.say(sync={'blocks': 800000, 'headers': 929000, 'progress': .8, 'warn': True}, zmq={'enabled': True, 'connected': False, 'status': 'error'})
            check('while the node syncs, and with ZMQ down', app.until(lambda: lamps() == ['green', 'amber', 'red']), lamps())
            check('  it still runs', app.runs(engine, .003))
            app.say(nodeInfo={**app.st['nodeInfo'], 'connected': False})
            check('with the node gone it stands', app.until(lambda: app.moves(engine, 900) < .002, 60), app.moves(engine, 900))
            check('  and says which', app.until(lambda: lamps()[0] == 'red' and lamps()[1] == 'off'), lamps())

            hot = app.card('Hot Streak')
            check('the Hot Streak gauge stands at 63.4%', *app.needle(hot, -132 + 264 * .634))
            app.shot('streak')
            check('  and says it', '63.4%' in hot.inner_text() or '63.4%' in hot.locator('svg').first.evaluate('(s) => s.textContent'))
            if coin == 'btc':
                ret = app.card('Difficulty Retarget')
                check('the retarget gauge has zero in the middle, +2.41 to its right', *app.needle(ret, 264 * 2.41 / 8))
                app.say(retarget={**app.st['retarget'], 'difficultyChange': -13.2})
                check('  a bigger change gets a bigger scale', *app.needle(ret, 264 * -13.2 / 40))
                check('  with its numbers', '−20' in ret.locator('svg').first.evaluate('(s) => s.textContent'))
            else:
                fire = app.card('Firepower')
                check('the Closest Strike gauge stands at 7.37% of a block', *app.needle(fire, -132 + 264 * 41.2 / 559.11))
                app.shot('firepower')
                check('  with Reset best and what the network needs', fire.locator('[data-closest-reset]').count() == 1 and '559G' in fire.locator('[data-closest-net]').inner_text())

            if coin == 'btc':
                app.card('Firepower')
                pg.wait_for_timeout(1500)
                app.shot('firepower')
            top = app.card('Top Miners')
            steps = [t.split()[:1] for t in top.locator('.lc-struck').all_inner_texts()]
            check('the first three stand on the painted podium, the fourth heads the list', sorted(steps) == [['1'], ['2'], ['3']] and 'podium' in app.asked and top.locator('.lc-row[data-place="4"]').count() == 1, (steps, sorted(app.asked)[:20]))
            netw = app.card('Network')
            check('the next block\'s prize is a strongbox', netw.locator('img.ls-prize').count() == 1 and app.until(lambda: netw.locator('img.ls-prize').evaluate('(i) => i.complete && i.naturalWidth > 100')))
            pg.locator('header').get_by_text('⚙').first.click()
            pg.wait_for_timeout(500)
            tabs = pg.locator('.ls-pop button', has=pg.locator('.ls-ico'))
            check('the settings\' tabs have their icons and keep their names', tabs.count() == 11 + (0 if coin == 'btc' else 1) and 'DISPLAY' in tabs.all_inner_texts()[1 if coin == 'btc' else 2].upper() and 'HELP' in tabs.all_inner_texts()[-1].upper(), tabs.all_inner_texts())
            pg.locator('.ls-pop button', has_text=re.compile('^\\s*themes\\s*$', re.I)).click()
            pg.wait_for_timeout(500)
            check('Settings → Themes offers it', pg.get_by_text('Steampunk', exact=True).count() >= 1)
            pg.locator('.ls-pop button', has_text='✕').first.click()

            # a found block
            new = {'height': 929001, 'hash': 'ef' * 32, 'ts': int(time.time() * 1000) - 2000, 'worker': f"{app.st['payoutAddress']}.s19xp", 'reward': 3.13, 'amount': 3.13}
            app.say(blocks=[new] + app.st['blocks'])
            hall = pg.locator('.ls-bfm' if coin == 'btc' else '.lscc.steam')
            hall.wait_for(timeout=8000)
            pg.wait_for_timeout(2600)

            def medal():
                im = np.asarray(Image.open(io.BytesIO(pg.screenshot())).convert('RGB')).astype(np.int16)
                m = im[int(844 * .36) * 2:int(844 * .48) * 2, 120:660].reshape(-1, 3).mean(axis=0)
                return bool(m[0] > m[2] + 60 if coin == 'btc' else m[1] > m[0] + 25)
            check('a found block opens the machine hall, its medal lit', app.until(medal, 8))
            app.shot('found')
            head = pg.locator('.ls-bfm-head' if coin == 'btc' else '.lscc-head')
            check('  BLOCK FOUND over it', head.inner_text().strip() == 'BLOCK FOUND')
            if coin == 'bch':
                check('  the hall in place of the cube, with the bills', hall.locator('.lscc-cube').count() == 0 and hall.locator('canvas').count() == 2 and '929,001' in hall.inner_text())
            pg.mouse.click(195, 300)
            pg.wait_for_timeout(700)
            check('  a tap closes it', hall.count() == 0)
            own = {n for n in app.asked if n.endswith('-cash')}
            check('every picture it asked for was there', set(app.asked.values()) <= {200, 304} and len(app.asked) >= 9, app.asked)
            both = {n[:-5] for n in own} & set(app.asked) if coin == 'bch' else own
            check('  and all of them this app\'s own', not both, both)
            app.close()

        print('--- the machinery behind the cards, and the bulbs', flush=True)
        TURN = "() => [...document.querySelectorAll('.ls-hall-gear, .ls-hall-great')].filter((e) => e.offsetParent !== null || e.getClientRects().length).map((e) => { const m = getComputedStyle(e).transform.match(/matrix\\(([^)]+)\\)/); const [a, b] = m ? m[1].split(',').map(Number) : [1, 0]; return Math.atan2(b, a) * 180 / Math.PI; })"
        HOLD = "() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 9000; })"
        for coin in ('btc', 'bch'):
            app = App(coin, hall=True)
            pg, x = app.page, '-cash' if coin == 'bch' else ''
            a0 = pg.evaluate(TURN)
            pg.wait_for_timeout(1500)
            d = [(b - a + 540) % 360 - 180 for a, b in zip(a0, pg.evaluate(TURN))]
            check(f'the gears turn, some one way and some the other ({coin})', len(d) >= 8 and all(abs(v) > .5 for v in d) and min(d) < 0 < max(d), [round(v, 2) for v in d])
            check('  with their own pictures', app.until(lambda: {n + x for n in ('gear-a', 'gear-b', 'gear-c', 'hall-gear', 'edison')} <= set(app.asked)), sorted(app.asked))
            great = pg.evaluate("() => { const r = document.querySelector('.ls-hall-great').getBoundingClientRect(), w = Math.max(innerWidth, innerHeight * .5625); return [r.left + r.width / 2 - innerWidth / 2, r.top + r.height / 2 - (innerHeight - w * 1.77778) * .34 - w * 1.77778 * .498]; }")
            check('  the great one on its place in the painting', all(abs(v) < 1.5 for v in great), great)
            fire = app.card('Firepower')
            read = fire.locator('.ls-read')
            check('the hashrate is on its bulbs, a figure each', read.locator('[data-bulb]').evaluate_all('(l) => l.map((e) => e.dataset.bulb).join("")') == '15440' and read.get_attribute('aria-label').startswith('154.40 TH/s'), read.get_attribute('aria-label'))
            check('  and the furnace burns beside them', app.until(lambda: app.moves(fire.locator('canvas.ls-furnace')) > .01))
            inside = fire.evaluate("(c) => { const k = c.querySelector('.ss-card-chrome').getBoundingClientRect(), r = c.querySelector('.ls-read').getBoundingClientRect(); return [r.left - k.left, k.right - r.right, r.height]; }")
            check('  all of it on the card', inside[0] > 8 and inside[1] > 8 and inside[2] > 90, inside)
            app.shot('hall')
            app.close()
        # "I think the decimal point needs to be more obvious" (Gavin, Dec 23)
        # and two numbers after it, whatever the speed: "So if hash rate goes above 100.9 will steam punk add another 2 light bulbs?" (Dec 24)
        for coin, now_, figures, before in (('bch', 6.51e12, '651', 1), ('btc', 24.4e12, '2440', 2), ('btc', 100.9e12, '10090', 3)):
            app = App(coin, hashrate={'current': now_, 'peak': now_ * 1.06, 'history': [], 'averages': {}})
            read = app.card('Firepower').locator('.ls-read')
            m = read.evaluate("""(e) => { const b = (k) => { const r = k.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, d = [...e.querySelectorAll('[data-bulb]')].map((g) => b(g.querySelector('.ls-flick path:last-child'))), p = e.querySelector('[data-point]');
              return { figures: [...e.querySelectorAll('[data-bulb]')].map((g) => g.dataset.bulb).join(''), d, p: p && b([...p.querySelectorAll('circle')].pop()), n: e.querySelectorAll('[data-point]').length }; }""")
            top, foot = m['d'][0][1], m['d'][0][3]
            p_ = m['p'] or [0, 0, 0, 0]
            x, y, wide = (p_[0] + p_[2]) / 2, (p_[1] + p_[3]) / 2, p_[2] - p_[0]
            check(f'the decimal point has a lamp of its own, between the right bulbs ({coin})', m['figures'] == figures and m['n'] == 1 and m['d'][before - 1][2] < p_[0] and p_[2] < m['d'][before][0] and wide > .3 * (foot - top), m)
            check('  at the foot of the figures', top + .7 * (foot - top) < y < foot + 1, (top, y, foot))
            page = app.look(app.page.locator('body'))
            at = lambda X, Y: [int(v) for v in page[int(Y * 2) - 2:int(Y * 2) + 2, int(X * 2) - 2:int(X * 2) + 2].reshape(-1, 3).mean(axis=0)]
            check('  as bright as they are', min(at(x, y)) > 190, at(x, y))
            if coin == 'bch':            # the glow round a 1: a line without a width had none
                one = m['d'][2]
                check('  and a 1 glows like the others', at(one[2] - 5, (top + foot) / 2)[1] > 95, at(one[2] - 5, (top + foot) / 2))
            app.close()
        seen = {}
        for frost in (0, 40, 100):
            app = App('btc', hall=True, frost=frost)
            card = app.card('Bitcoin Network').locator('.ss-card-chrome').first
            app.page.evaluate(HOLD)
            app.page.wait_for_timeout(300)
            a = app.look(card)
            app.page.add_style_tag(content='#ls-hall{display:none!important}')
            app.page.wait_for_timeout(300)
            seen[frost] = float(np.abs(app.look(card) - a).mean())
            app.close()
        check('Card Frost sets how much of it shows through the iron: none, some, much', seen[0] < .4 < 1.5 < seen[40] < .7 * seen[100], seen)
        app = App('btc', hall=True, still=True)
        a0 = app.page.evaluate(TURN)
        app.page.wait_for_timeout(1200)
        check('in Performance Mode it stands', len(a0) >= 8 and app.page.evaluate(TURN) == a0 and app.page.locator('.ls-hall-gear').count() > 8)
        app.close()

        print('--- the loading screen', flush=True)
        app = App('btc', loading=True, lang='es')
        splash = app.page.locator('.ls-splash')
        splash.wait_for(timeout=15000)
        check('its needle climbs to the red', app.until(lambda: app.page.locator('.ls-splash .ls-needle').evaluate(ANGLE) > 80, 8), app.page.locator('.ls-splash .ls-needle').evaluate(ANGLE))
        gear = app.page.locator('.ls-splash-gear')
        a0 = gear.evaluate(ANGLE)
        app.page.wait_for_timeout(900)
        check('  the great gear turns', abs(gear.evaluate(ANGLE) - a0) > 5, (a0, gear.evaluate(ANGLE)))
        check('  in the app\'s language', 'LONESTRIKE' in splash.inner_text() and 'CONECTANDO CON EL POOL' in splash.inner_text().upper(), splash.inner_text())
        box = splash.evaluate("(s) => [...s.children].map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; })")
        check('  all of it on the screen, nothing over anything', all(l >= 0 and r <= 390 for l, r, _, _ in box) and all(box[i][3] <= box[i + 1][2] + 1 for i in range(len(box) - 1)) and box[-1][3] <= 844, box)
        app.shot('loading')
        app.close()
        app = App('btc', loading=True, still=True)
        app.page.locator('.ls-splash').wait_for(timeout=15000)
        app.page.wait_for_timeout(700)
        check('in Performance Mode it stands', app.moves(app.page.locator('.ls-splash'), 900) == 0)
        app.close()
        app = App('bch', loading=True)
        app.page.locator('.lsc-splash').wait_for(timeout=15000)
        check('LoneStrike Cash keeps its cube and its bills, in the green hall', app.page.locator('.lsc-cube').count() == 1 and app.page.locator('.lsc-bill').count() > 20
              and app.until(lambda: 'wall-cash' in app.asked), sorted(app.asked))
        app.shot('loading')
        app.close()

        print('--- while the node catches up', flush=True)
        for coin, lang, want in (('btc', 'en', ['BITCOIN CORE SYNCING', '80.00% VERIFIED', '129,000 BLOCKS BEHIND', 'MINED BLOCKS MAY BE STALE']),
                                 ('bch', 'en', ['BITCOIN CASH NODE SYNCING']), ('btc', 'es', ['BITCOIN CORE SINCRONIZANDO', 'BLOQUES POR DETR'])):
            app = App(coin, lang=lang, sync={'blocks': 800000, 'headers': 929000, 'progress': .8, 'warn': True})
            text = app.page.locator('body').inner_text().upper().replace('.', ',') if lang != 'en' else app.page.locator('body').inner_text().upper()
            check(f'the banner names the app\'s own node ({coin}, {lang})', all(w in text for w in want), [w for w in want if w not in text])
            app.close()

        print('--- the hall\'s title in other languages, on the smallest phone', flush=True)
        for coin in ('btc', 'bch'):
            wide = []
            for lang in ('es', 'pt', 'de', 'ar', 'th', 'ja', 'vi', 'pl'):
                app = App(coin, lang=lang, size=(360, 640), still=True)
                new = {'height': 929001, 'hash': 'ef' * 32, 'ts': int(time.time() * 1000) - 2000, 'worker': f"{app.st['payoutAddress']}.s19xp", 'reward': 3.13, 'amount': 3.13}
                app.say(blocks=[new] + app.st['blocks'])
                head = app.page.locator('.ls-bfm-head' if coin == 'btc' else '.lscc-head')
                head.wait_for(timeout=8000)
                app.page.wait_for_timeout(1500)
                w = head.evaluate("(h) => { const r = document.createRange(); r.selectNodeContents(h); const q = [...r.getClientRects()]; return [Math.min(...q.map((x) => x.left)), Math.max(...q.map((x) => x.right)), new Set(q.map((x) => Math.round(x.top))).size, h.textContent]; }")
                if w[0] < 4 or w[1] > 356 or w[2] != 1 or w[3] == 'BLOCK FOUND':
                    wide.append((lang, w))
                app.ctx.close()
            check(f'one line, inside the screen, translated ({coin})', not wide, wide)

        print('--- Pulse', flush=True)
        for coin in ('btc', 'bch'):
            pools = [{'pubkey': f'p{i}', 'hashrate': 5e13, 'workers': 1 + i, 'lastSeenAgoSec': 9, 'loc': [10 * i - 20, 25 * i - 60], 'isOwn': i == 0, 'version': '3.9.37'} for i in range(5)]
            census = {'enabled': True, 'health': {'status': 'live'}, 'pools': 5, 'workers': 15, 'hashrate': 2.5e14, 'peers': pools}
            app = App(coin, pulse='block', networkStats=census)
            pg = app.page
            card = app.card('Pulse')
            mesh = card.locator('canvas').nth(1)
            pg.wait_for_timeout(1500)
            app.shot('coils')

            def ink(low=0, high=1):   # how much of a band of the card is drawn on (the coils' canvas is see-through)
                return card.evaluate("(c, [a, b]) => { let most = 0; for (const cv of c.querySelectorAll('canvas')) { const x = cv.getContext('2d'); if (!x || cv.width < 50) continue; const y0 = Math.floor(cv.height * a), h = Math.max(1, Math.floor(cv.height * (b - a))), d = x.getImageData(0, y0, cv.width, h).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; most = Math.max(most, n / (d.length / 4)); } return most; }", [low, high])
            check(f'the coils stand on their deck ({coin})', app.until(lambda: ink() > .2), ink())
            check('  with air above them', ink(0, .08) < .02, ink(0, .08))

            def sparks():            # the white-hot middle of a bolt
                im = app.look(card)
                return int((im.min(axis=2) > 244).sum())
            seen = []
            check('  lightning jumps between them', app.until(lambda: (seen.append(sparks()), max(seen) - min(seen) > 120)[1], 25), (min(seen), max(seen)))
            was = ink()
            card.get_by_text('Find Me').click()
            check('  Find Me goes up to yours', app.until(lambda: ink() > was * 1.2, 8), (was, ink()))

            # it follows the finger, and is never lost: away out again the whole of it is in the middle
            def middle():            # where the middle of what is drawn is, across the card (0..1), and how wide it is
                return mesh.evaluate("(cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, n = new Uint32Array(cv.width); for (let i = 3, k = 0; i < d.length; i += 4, k++) if (d[i] > 200) n[k % cv.width]++; let a = 0, b = cv.width - 1; while (a < b && n[a] < 3) a++; while (b > a && n[b] < 3) b--; return [(a + b) / 2 / cv.width, (b - a) / cv.width]; }")
            card.get_by_text('Reset').click()
            pg.wait_for_timeout(400)
            b0 = mesh.bounding_box()
            mx, my = b0['x'] + b0['width'] / 2, b0['y'] + b0['height'] / 2
            before = app.look(card)
            pg.mouse.move(mx - 40, my + 50); pg.mouse.down()
            for i in range(10):
                pg.mouse.move(mx - 40 + i * 9, my + 50); pg.wait_for_timeout(16)
            pg.wait_for_timeout(150); pg.mouse.up(); pg.wait_for_timeout(300)
            check('  a finger turns it', float(np.abs(app.look(card).astype(int) - before.astype(int)).mean()) > 1.5)
            pg.mouse.move(mx - 70, my + 40)
            for _ in range(6):
                pg.mouse.wheel(0, -160); pg.wait_for_timeout(60)
            check('  closer where it points', app.until(lambda: ink() > was * 1.3, 6), (was, ink()))
            for x, y in ((0, 700), (900, -900), (-900, 300)):      # dragged as far as it goes
                pg.mouse.move(mx, my); pg.mouse.down()
                for i in range(6):
                    pg.mouse.move(mx + x * (i + 1) / 6, my + y * (i + 1) / 6); pg.wait_for_timeout(16)
                pg.wait_for_timeout(120); pg.mouse.up()
            pg.mouse.move(mx + 30, my + 30)
            for _ in range(9):
                pg.mouse.wheel(0, 200); pg.wait_for_timeout(50)
            pg.wait_for_timeout(500)
            at = middle()
            check('  and out again: all of it, in the middle, without Reset', at and abs(at[0] - .5) < .03 and .75 < at[1] < 1, at)
            check('  and nothing but the app was asked for anything', not [u for u in app.away if 'atlas' in u or 'jsdelivr' in u], app.away[:3])
            check('  every picture it asked for was there', set(app.asked.values()) <= {200, 304} and {'coil' + ('-cash' if coin == 'bch' else ''), 'bulb' + ('-cash' if coin == 'bch' else '')} <= set(app.asked), app.asked)
            app.close()

            app = App(coin, pulse='globe', networkStats=census)
            pg = app.page
            card = app.card('Pulse')
            pg.wait_for_timeout(1500)
            gl = pg.evaluate("() => !!document.createElement('canvas').getContext('webgl')")
            box = card.locator('canvas').first.bounding_box()
            k = min(box['width'] * .985 / 724, box['height'] * .985 / 872)
            cx, cy, r = box['x'] + (box['width'] - 724 * k) / 2 + 361.6 * k, box['y'] + (box['height'] - 872 * k) / 2 + 362.5 * k, 307 * k

            def paper():             # the middle of the globe: old paper, or land
                im = app.look(pg.locator('body'))
                p_ = im[int((cy - r * .5) * 2):int((cy + r * .5) * 2), int((cx - r * .5) * 2):int((cx + r * .5) * 2)].reshape(-1, 3).mean(axis=0)
                return [round(float(v)) for v in p_]
            if gl:
                check(f'the globe turns in its stand, an old map on it ({coin})', app.until(lambda: min(paper()[:2]) > 90 and paper()[0 if coin == 'btc' else 1] >= paper()[2] + 15, 20), paper())
            room = card.locator('.ss-card-chrome').first.bounding_box()
            check('  as wide as the card is inside its frame, and all of it there', 720 * k > .9 * room['width'] and box['x'] >= room['x'] + 9 and box['x'] + box['width'] <= room['x'] + room['width'] - 9 and cy + 509 * k <= box['y'] + box['height'], (720 * k, room, box))
            check(f'  the map came from the app ({coin})', not [u for u in app.away if 'atlas' in u or 'jsdelivr' in u], app.away[:3])
            app.shot('globe')
            def lamp():              # yours: a golden bead. The globe turns on while we look, so anywhere above the airship's way
                im = app.look(pg.locator('body'))
                yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]] / 2.0
                on = (np.hypot(xx - cx, yy - cy) < r * .92) & (yy < cy - r * .16)
                return int((on & (im[..., 0] > 225) & (im[..., 1] > 165) & (im[..., 2] < 130)).sum())
            bare = lamp()
            card.get_by_text('📍').click()
            pg.wait_for_timeout(500)
            x, y = cx - r * .3, cy - r * .42              # above the airship's way
            pg.mouse.click(x, y)
            check('  a pin is put on it', app.until(lambda: pg.evaluate("() => !!localStorage.getItem('ss_pool_pin_v1')"), 6))
            check('  and its lamp is lit there', app.until(lambda: lamp() > bare + 12, 25), (bare, lamp()))     # a slow machine takes its time
            app.shot('pin')
            app.close()

            app = App(coin, pulse='block', still=True, networkStats=census)
            card = app.card('Pulse')
            deck = card.locator('[data-still-deck] canvas')
            check(f'in Performance Mode the coils stand still ({coin})', app.until(lambda: app.look(deck).std() > 20) and app.moves(deck, 900) == 0, deck.count())
            app.close()

        print('--- Performance Mode, and no pictures', flush=True)
        app = App('btc', still=True)
        engine = app.card('Node').locator('canvas.ls-engine')
        app.page.wait_for_timeout(700)
        check('  and is drawn', app.until(lambda: app.look(engine).std() > 20))
        check('in Performance Mode the engine stands', app.moves(engine, 900) == 0)
        check('  and sends up no steam', app.page.evaluate("() => { const c = document.querySelector('canvas.ls-vapour'); return !parseFloat(c.style.top) && c.clientHeight === 0; }"))
        app.say(nodeInfo={**app.st['nodeInfo'], 'connected': False})

        def red():
            a = app.look(engine)
            return int(((a[..., 0] > 200) & (a[..., 0] - a[..., 1] > 70) & (np.abs(a[..., 1] - a[..., 2]) < 40)).sum())
        check('  and its lamps still follow the node', app.until(lambda: red() > 300), red())
        app.close()
        for coin in ('btc', 'bch'):
            app = App(coin, pictures=False)
            for title in ('Node', 'Hot Streak', 'Top Miners', 'Network', 'Firepower'):
                app.card(title)
            check(f'without its pictures the cards are all there ({coin})', 'MEMPOOL SIZE' in app.card('Node').inner_text().upper() and '63.4%' in app.card('Hot Streak').evaluate('(c) => c.textContent'))
            app.close()

        print('--- the big screen', flush=True)
        for coin in ('btc', 'bch'):
            app = App(coin, size=(1440, 900))
            pg = app.page
            pg.locator('.pagedots i').nth(2).dispatch_event('click')
            pg.wait_for_timeout(1600)
            engine = pg.locator('.ssdesk canvas.ls-engine')
            check(f'the engine runs there too ({coin})', engine.count() == 1 and app.runs(engine, .005))
            app.shot('wide')
            check('  with medals by the best miners', pg.locator('.ssdesk .ls-ico[data-ico^=medal]').count() == 3)
            pg.locator('.ah-gear').first.dispatch_event('click')
            pop = pg.locator('.ls-pop').first
            pop.wait_for(timeout=5000)
            w = pop.bounding_box()
            check('  the settings are a window in the middle, not the width of the screen', 500 < w['width'] <= 720 and abs(w['x'] + w['width'] / 2 - 720) < 12, w)
            pg.locator('.ls-pop button', has_text='✕').first.click()
            pg.locator('.pagedots i').nth(4).dispatch_event('click')
            check('  and the gauge', *app.needle(pg.locator('.ssdesk'), 264 * 2.41 / 8 if coin == 'btc' else -132 + 264 * 41.2 / 559.11))
            app.close()
        browser.close()
    print(f'{len(failures)} failed' if failures else 'all passed')
    raise SystemExit(1 if failures else 0)


if __name__ == '__main__':
    main()
