#!/usr/bin/env python3
"""The six pages a computer shows, and a tablet and a phone on its side (3.9.43; the sixth, the trophy
room's, 3.9.51), in a browser, on the
built UI, in both apps.

Every test there was looked at the phone's cards. Here "Closest" to a block looked for a number the API
never sent and stayed empty; "Strikes" counted other pools' blocks; 24H on Firepower gave the hashrate of
the moment; the lights of ckpool and TLS were green whatever happened; and in any language but English a
tap on The Hunt opened nothing. In a window lower than about 660 pixels the rows lay over each other.

  numbers  what the pages say, against what the API sent
  taps     Strikers, the Reckoning, Share Stats and System Health open, in English and in Spanish
  room     on a phone on its side, tablets, small laptops and a big screen: no word cut off, none over
           another; where the page is higher than the window, it scrolls to its end
  fit      a few miners fill The Crew's panel; Performance Mode's map keeps the world's shape, there
           and on a phone, and a tap puts your pin on the place under it (3.9.46)

    python3 tests/ui/test_computer_pages_browser.py --dist DIR --chrome PATH [--part numbers|taps|room|fit]
    python3 tests/ui/test_computer_pages_browser.py --dist DIR --webkit      (Safari's engine: an iPad's)
"""
import argparse
import copy
import functools
import http.server
import json
import math
import os
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402  (the state every card can be drawn from)

HOST = 'pages.lonestrike.test'
PORTS = {'btc': {'main': '32222', 'hobby': '32223', 'tls': '32224', 'nicehash': '32225', 'sv2': '32227', 'sv2Pubkey': '9bcmvKiyqgBw', 'platform': 'umbrel', 'coin': 'btc'},
         'bch': {'main': '3383', 'sv2': '33333', 'sv2Pubkey': '9bcmvKiyqgBw', 'platform': 'umbrel', 'coin': 'bch'}}
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{str(detail)[:400]}]'), flush=True)
    if not ok:
        failures.append(name)


# On page k: the words that are cut off by something that doesn't scroll, and those that lie over other words
ROOM = r"""(k) => {
  const V = document.querySelectorAll('.ssdesk .viewport')[k], words = [], cut = [], over = [];
  const w = document.createTreeWalker(V, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const t = w.currentNode, e = t.parentElement;
    if (!t.data.trim() || e.closest('svg,.ah-mq,.apphead,table')) continue;
    const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none') continue;
    let o = 1; for (let p = e; p && p !== V; p = p.parentElement) o *= +getComputedStyle(p).opacity;
    const g = document.createRange(); g.selectNodeContents(t); const r = g.getBoundingClientRect();
    if (o < .1 || r.width < 2 || r.height < 2) continue;
    // a label with an ellipsis is as wide as what is seen of it
    const b = c.textOverflow === 'ellipsis' ? e.getBoundingClientRect() : r;
    words.push([t.data.trim().slice(0, 26), { left: Math.max(r.left, b.left), right: Math.min(r.right, b.right), top: r.top, bottom: r.bottom }, e]);
  }
  for (const [s, r, e] of words) for (let p = e; p && p !== V; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if (/auto|scroll/.test(y)) break;
    if (/hidden|clip/.test(y)) { const q = p.getBoundingClientRect(); if (r.bottom > q.bottom + 5 || r.top < q.top - 5) { cut.push([s, Math.round(r.bottom - q.bottom)]); break; } }
  }
  for (let i = 0; i < words.length; i++) for (let j = i + 1; j < words.length; j++) {
    const [s, a, e] = words[i], [z, b, f] = words[j]; if (e.contains(f) || f.contains(e)) continue;
    if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 4) over.push([s, z]);
  }
  V.scrollTop = 1e6; const last = V.lastElementChild.getBoundingClientRect(), R = V.getBoundingClientRect(), end = last.bottom <= R.bottom + 2; V.scrollTop = 0;
  return { words: words.length, cut: cut.slice(0, 5), over: over.slice(0, 5), end, wide: document.documentElement.scrollWidth - innerWidth };
}"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--part', default='numbers|taps|room|fit')
    args = ap.parse_args()
    parts = args.part.split('|')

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
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])

        class App:
            def __init__(self, coin='btc', theme=None, size=(1280, 800), lang='en', health=None, store=None, wait='.ssdesk .viewport', **more):
                self.st = {**copy.deepcopy(T.state(coin)), **more}
                self.errors = []
                self.ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, service_workers='block', locale='en-US', timezone_id='America/Chicago')
                keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_lang_v1': lang, 'ss_performance_mode_v1': 'true',
                        'ss_theme_v1': theme or ('cash' if coin == 'bch' else 'classic'), **(store or {})}
                self.ctx.add_init_script('for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);' % json.dumps(keep))
                self.ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
                self.ctx.route('https://**', lambda r: r.abort())
                P = PORTS[coin]
                answers = {'/api/config': {'payoutAddress': self.st['payoutAddress'], 'ok': True}, '/api/health/detailed': T.HEALTH, '/api/ports': P, '/api/state': self.st, '/api/daily': {'days': []},
                           '/api/stratum-health': {'ports': {k: {'status': health or 'healthy'} for k in (P['main'], P.get('tls'), P['sv2']) if k}}}
                self.ctx.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(answers.get(re.sub(r'^https?://[^/]+', '', r.request.url).split('?')[0], {'ok': True}))))
                self.page = self.ctx.new_page()
                self.page.on('pageerror', lambda e: self.errors.append(str(e)[:200]))
                self.socks = []
                self.page.route_web_socket(re.compile(r'.*/api/ws.*'), lambda s: (self.socks.append(s), s.send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))))
                self.page.goto(base)
                self.page.wait_for_selector(wait, timeout=30000, state='attached')
                self.page.wait_for_timeout(1800)
                self.at = 0

            def live(self, **d):
                for s in self.socks:
                    s.send(json.dumps({'type': 'STATE_UPDATE', 'data': d}))
                self.page.wait_for_timeout(700)

            def to(self, k):
                while self.at < k:
                    self.page.keyboard.press('ArrowRight')
                    self.at += 1
                    self.page.wait_for_timeout(600)

            def rows(self, k):
                """the pages' "label ... value" lines, by the heading over them"""
                return self.page.evaluate("""(k) => Object.fromEntries([...document.querySelectorAll('.ssdesk .viewport')[k].querySelectorAll('.col')].map((c) => [c.querySelector('.ch').innerText.trim().toLowerCase(),
                  Object.fromEntries([...c.querySelectorAll('.dl')].map((d) => [d.querySelector('.k').innerText.trim(), d.querySelector('.v').innerText.trim()]))]))""", k)

            def panel(self, k, title):
                return self.page.evaluate("""([k, t]) => { const e = [...document.querySelectorAll('.ssdesk .viewport')[k].querySelectorAll('.panel')].find((x) => x.querySelector('.zlabel').innerText.toLowerCase().includes(t)); return e ? e.innerText.replace(/\\s+/g, ' ') : ''; }""", [k, title.lower()])

            def lights(self):
                return self.page.evaluate("() => Object.fromEntries([...document.querySelectorAll('.ssdesk .viewport')[2].querySelectorAll('.status .st')].map((e) => [e.innerText.trim(), !e.classList.contains('bad')]))")

            def close(self):
                self.ctx.close()

        if 'numbers' in parts:
            now = int(time.time() * 1000)
            for coin in ('btc', 'bch'):
                print(f'--- {"LoneStrike Cash" if coin == "bch" else "LoneStrike"}: its numbers', flush=True)
                st = T.state(coin)
                net = st['network']['difficulty']
                near = [{**c, 'diff': net * .00123 / (i + 1)} for i, c in enumerate(st['snapshots']['closestCalls'][:3])]
                mine = [{'height': st['network']['height'] - 900 - i, 'hash': f'{i:064x}', 'ts': now - (40 + i) * 86400000, 'timestamp': now - (40 + i) * 86400000, 'finder': 'x', 'reward': 3.1} for i in range(2)]
                crew = [{'name': n, 'status': s, 'hashrate': h, 'lastSeen': now, 'bestshare': b, 'shares': 9, 'sharesCount': 9, 'live': L} for n, s, h, b, L in (
                    ('a', 'online', 1e12, 5e9, {'powerW': 15, 'tempC': 61, 'fanPct': 61.3333}), ('b', 'online', 100e12, 4e9, {}), ('c', 'offline', 0, 3e9, {}))]
                app = App(coin, snapshots={**st['snapshots'], 'closestCalls': near, 'blockEffort': [{'height': mine[0]['height'], 'ts': now, 'effortPct': 42.4}, {'height': mine[1]['height'], 'ts': now, 'effortPct': 231.7}]},
                          blocks=mine, workers=crew, bestshare=7e9, bestshareLifetime=9.5e10, _sharesAtLastBlock=1000,
                          shares={**st['shares'], 'accepted': 1000 + net * .25, 'acceptedCount': 4321, 'rejectedCount': 9, 'stale': 0, 'rejectReasons': {'Above target': 6, 'Stale': 3}},
                          networkStats={'enabled': True, 'totalStrikesEver': 77, 'pools': 3, 'peers': []},
                          pool={**st['pool'], 'workers': 2, 'idle': 0, 'disconnected': 1, 'hashrateWindows': {**st['pool']['hashrateWindows'], 'hr1d': 55.5e12}},
                          hashrate={**st['hashrate'], 'current': 101e12})
                head = app.page.locator('.ssdesk .ah-strikes').first.inner_text()
                check('Strikes are your own blocks, not all of Pulse', re.sub(r'\D', '', head) == '2', head)
                fp = app.page.locator('.ssdesk .viewport').first.locator('.panel').first
                fp.locator('.fp-seg span', has_text='24H').click()
                app.page.wait_for_timeout(400)
                check("24H on Firepower is the day's average", '55.5' in fp.inner_text(), fp.inner_text()[:200])
                check('a fan in whole percent', '61%' in app.page.locator('.ssdesk .crew').inner_text() and '61.3' not in app.page.locator('.ssdesk .crew').inner_text())
                app.to(2)
                r = app.rows(2)
                check('Closest: how much of a block it was', r['strikes']['Closest'] == '0.12%', r['strikes'])
                n, want = r['bitcoin cash network' if coin == 'bch' else 'bitcoin network'], ('4.21 E', '3.87 E') if coin == 'bch' else ('1060 E', '974 E')
                check("the network's hashrate over a week and over the last day", (n.get('Hashrate 7d'), n.get('Hashrate 24h')) == want, n)
                check('Yours: your blocks', r['strikes']['Yours'] == '2', r['strikes'])
                check('a small number of shares as it is', r['share stats']['Total'] == '4,321', r['share stats'])
                L = app.lights()
                check('every light on while the ports answer', all(v for k, v in L.items() if 'ZMQ' not in k), L)
                app.to(3)
                r, d = app.rows(3), app.panel(3, 'connection states')
                check('Connections: the miners that are on', 'Active 2' in d and 'Disconnected 1' in d, d)
                key = next((k for k in r if k.startswith('share stats')), '')
                check('Share Stats, with the day the counting began', key and r[key].get('Accepted') == '4,321' and re.search(r'· \w+ \d+', key), r)
                app.to(4)
                r, d = app.rows(4), app.panel(4, 'block effort')
                bars = app.page.evaluate("() => [...document.querySelectorAll('.ssdesk .viewport')[4].querySelectorAll('[data-effort]')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim())")
                check('what your last blocks took, and this round', len(bars) == 7 and '232%' in bars[4] and '42%' in bars[5] and '25%' in bars[6] and f'#{str(mine[0]["height"])[-4:]}' in bars[5], bars)
                check('and no "No blocks found yet" beside them', 'No blocks found yet' not in d, d)
                check('the best ever is the best ever', r['lifetime records']['Best ever (fleet)'].startswith('95') and r['lifetime records']['Closest to block'] == '0.12%', r['lifetime records'])
                f = r['fleet efficiency']
                check('J/TH of the miners that say what they draw', f['Avg J/TH'] == '15.0' and f['Total power'] == '15 W' and f['Fleet hashrate'] == '101.0 T', f)
                check('the work of this round, not a count since the last reset', r['luck summary']['Shares this round'][-1] in 'KMGTP', r['luck summary'])
                d = app.panel(4, 'hashrate stability')
                check('stability of the last 24 hours, and says so', '24 hours' in d and '7d' not in d, d)
                d = app.panel(4, 'refused')
                check('why shares get refused, of all there were', '67%' in d and '33%' in d and 'Rejected: 9' in d and '24h' not in d, d)
                check('no errors on the page', not app.errors, app.errors[:2])
                app.close()
                # 3.9.45: the forecast goes by the difficulty and your steady hashrate, not by what the network's or your last minute reads
                app = App(coin, hashrate={**st['hashrate'], 'current': 140e12, 'steady': 100e12})
                day = lambda hr, chance: -math.log(1 - chance / 100) * net * 2 ** 32 / hr / 86400
                said = lambda d: f'{round(d * 24)}h' if d < 1 else f'{round(d)}d' if d < 365 else f'{d / 365:.1f}y' if d < 3650 else f'{round(d / 365)}y'
                rows = lambda: dict(re.findall(r'\((\d+)% chance\)\s*([\d.]+[hdy])', app.page.locator('.ls-pop').inner_text()))
                exact = {str(c): said(day(100e12, c)) for c in (25, 50, 75, 90)}
                app.to(1)
                app.page.locator('.ssdesk .viewport').nth(1).locator('.panel >> nth=1 >> .tap-hint').first.click()
                app.page.wait_for_selector('.ls-pop', timeout=5000)
                check('The Reckoning: as long as the difficulty makes it', rows() == exact, (rows(), exact))
                text = app.page.locator('.ls-pop').inner_text()
                check('  the prize is what the next block pays, fees and all', 'Next Block Prize' in text and 'subsidy' not in text.lower(), text[:200])
                app.live(network={**st['network'], 'hashrate': st['network']['hashrate'] / 2}, hashrate={'current': 61e12, 'steady': 100e12, 'averages': {}, 'historyTail': [], 'weekTail': []})
                check("  the same when the network's hashrate or your last minute's jumps", rows() == exact, (rows(), exact))
                app.page.locator('.ls-pop input[type=range]').focus()
                for _ in range(40):
                    app.page.keyboard.press('ArrowRight')
                app.page.wait_for_timeout(300)
                more = rows()
                app.live(hashrate={'current': 100e12, 'steady': 100.4e12, 'averages': {}, 'historyTail': [], 'weekTail': []})
                check('  and the slider stays where you put it', more != exact and rows()['25'] != exact['25'] and rows()['90'] != exact['90'], (exact, more, rows()))
                app.close()
                app = App(coin, health='down')
                app.to(2)
                L = app.lights()
                want = {'asicseer-pool', 'SV2 pool'} if coin == 'bch' else {'ckpool', 'stunnel', 'TLS :32224'}
                check('and the lights go red when their ports are down', {k for k, v in L.items() if not v and 'ZMQ' not in k} == want, L)
                app.close()

        if 'taps' in parts:
            for coin, lang in (('btc', 'en'), ('btc', 'es'), ('bch', 'es'), ('bch', 'ar')):
                print(f'--- {coin} in {lang}: what a tap opens', flush=True)
                app = App(coin, lang=lang)
                pg = app.page
                seen = lambda: pg.evaluate("() => [...document.querySelectorAll('.ls-pop, [role=dialog], [data-modal]')].filter((e) => e.getBoundingClientRect().width > 200 && getComputedStyle(e).visibility !== 'hidden').length || [...document.querySelectorAll('body *')].filter((e) => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.position === 'fixed' && !e.closest('.ssdesk') && r.width > 600 && r.height > 400 && e.innerText; }).length")      # noqa: E731
                for k, sel, name in ((1, '.panel >> nth=0 >> .tap-hint', 'Strikers'), (1, '.panel >> nth=1 >> .tap-hint', 'the Reckoning'), (2, '.b-data-7 .col.clk', 'Share Stats'), (2, '.b-cols .col.clk', 'System Health')):
                    app.to(k)
                    was = seen()
                    pg.locator('.ssdesk .viewport').nth(k).locator(sel).first.click()
                    pg.wait_for_timeout(900)
                    check(f'{name} opens', seen() > was, (was, seen()))
                    pg.reload()
                    pg.wait_for_selector('.ssdesk .viewport', timeout=30000)
                    pg.wait_for_timeout(1200)
                    app.at = 0
                app.close()

        if 'room' in parts:
            sizes = ((844, 390), (932, 430), (744, 1050), (1024, 690), (1133, 560), (1280, 600), (1366, 640), (1920, 1080))
            for coin, theme in (('btc', 'classic'), ('btc', 'steampunk'), ('bch', 'cash'), ('bch', 'vault')):
                for size in sizes:
                    app, bad = App(coin, theme, size), []
                    for k in range(6):
                        app.to(k)
                        q = app.page.evaluate(ROOM, k)
                        if q['cut'] or q['over'] or not q['end'] or q['wide'] > 0 or q['words'] < 8:
                            bad.append((k + 1, q))
                    check(f'{coin} {theme} at {size[0]}x{size[1]}: every word on all six pages', not bad and not app.errors, (bad[:2], app.errors[:1]))
                    app.close()

        if 'fit' in parts:
            print('--- the crew fills its panel', flush=True)
            CREW = """() => { const c = document.querySelector('.ssdesk .crew'), b = c.getBoundingClientRect(), t = [...c.querySelectorAll('.miner')].map((e) => e.getBoundingClientRect()), P = c.closest('.panel').getBoundingClientRect();
              const inside = t.every((r) => r.left >= b.left - 1 && r.right <= b.right + 1), over = t.some((r, i) => t.some((q, j) => j > i && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1));
              return { n: t.length, k: +(c.style.getPropertyValue('--k') || 1), room: c.scrollHeight - c.clientHeight, inside, over, filled: (Math.max(...t.map((r) => r.bottom)) - Math.min(...t.map((r) => r.top))) / b.height, foot: Math.round(P.bottom - b.bottom) }; }"""
            for coin, size in (('btc', (1440, 900)), ('btc', (1920, 1080)), ('btc', (1024, 690)), ('bch', (1366, 768))):
                some = T.state(coin)['workers']
                got = {}
                for n in (1, 3, 6, 14, 60):
                    app = App(coin, size=size, workers=[{**some[i % len(some)], 'name': f'{some[i % len(some)]["name"]}{i}'} for i in range(n)])
                    got[n] = app.page.evaluate(CREW)
                    app.close()
                ok = lambda n, g: g['n'] == n and g['inside'] and not g['over'] and (g['room'] <= 1 if g['k'] > 1 else True)
                check(f'{coin} at {size[0]}x{size[1]}: 1 to 60 miners, each in its place', all(ok(n, g) for n, g in got.items()), got)
                check('  few miners stand large, sixty as before', got[1]['k'] >= 1.7 and got[6]['k'] >= got[14]['k'] and got[6]['k'] >= 1.25 and got[6]['filled'] >= .7 and got[60]['k'] == 1, got)
            app = App('btc', size=(1440, 900))
            was = app.page.evaluate(CREW)
            app.page.set_viewport_size({'width': 1100, 'height': 720})
            app.page.wait_for_timeout(600)
            now_ = app.page.evaluate(CREW)
            check('and they follow the window', was['k'] > now_['k'] and now_['inside'] and now_['room'] <= 1, (was, now_))
            app.close()

            print('--- the flat map of the world', flush=True)
            PLACES = [(38.95, -92.33), (51.5, 0), (-33.9, 151.2), (35.7, 139.7)]
            pulse = {'enabled': True, 'pools': 4, 'hashrate': 2e14, 'workers': 9, 'relayStatus': {}, 'versions': {},
                     'peers': [{'pubkey': str(i) * 64, 'hashrate': 5e13, 'workers': 2, 'loc': list(q), 'isOwn': False} for i, q in enumerate(PLACES)]}
            MAP = """() => { const m = document.querySelector('.ls-flatmap'), r = m.getBoundingClientRect(), v = m.parentElement.getBoundingClientRect(), i = m.querySelector('img');
              const at = (e) => { const q = e.getBoundingClientRect(); return [90 - ((q.top + q.height / 2 - r.top) / r.height) * 180, ((q.left + q.width / 2 - r.left) / r.width) * 360 - 180].map((x) => Math.round(x * 10) / 10); };
              return { shape: r.width / r.height, x: r.left, y: r.top, w: r.width, h: r.height, fills: Math.max(r.width / v.width, r.height / v.height), within: r.left >= v.left - 1 && r.right <= v.right + 1 && r.top >= v.top - 1 && r.bottom <= v.bottom + 1,
                loaded: i.complete && i.naturalWidth > 0, pins: [...m.querySelectorAll('.ss-static-strike-marker:not(.own) .dot')].map(at), own: [...m.querySelectorAll('.ss-static-strike-marker.own .dot')].map(at) }; }"""
            for coin, size in (('btc', (1440, 900)), ('bch', (1280, 700)), ('btc', (390, 844)), ('bch', (320, 568))):
                phone = size[0] < 600
                app = App(coin, size=size, store={'ss_pulse_anim_v1': 'globe'}, networkStats=pulse, **({'wait': '.ss-carousel > *'} if phone else {}))
                if phone:
                    app.page.evaluate("() => { const c = document.querySelector('.ss-carousel'), e = [...c.children].findIndex((x) => x.querySelector('.ls-flatmap')); c.scrollTo({ left: e * c.clientWidth, behavior: 'instant' }); }")
                else:
                    app.to(1)
                app.page.wait_for_timeout(900)
                m = app.page.evaluate(MAP)
                check(f'{coin} at {size[0]}x{size[1]}: the world in its own shape, as big as fits', abs(m['shape'] - 2 ** .5) < .02 and m['fills'] > .99 and m['within'] and m['loaded'], m)
                near = lambda a, b: abs(a[0] - b[0]) < 1.5 and abs(a[1] - b[1]) < 1.5
                check('  every pool on its place', len(m['pins']) == 4 and all(near(a, b) for a, b in zip(m['pins'], PLACES)), m['pins'])
                lat, lon = 40, -90
                tap = lambda: (app.page.mouse.click(m['x'] + (lon + 180) / 360 * m['w'], m['y'] + (90 - lat) / 180 * m['h']), app.page.wait_for_timeout(500))
                tap()
                check('  a tap alone pins nothing', app.page.evaluate(MAP)['own'] == [])
                app.page.evaluate("() => document.querySelector('.ls-flatmap').parentElement.parentElement.querySelector('.ls-pin').click()")
                app.page.wait_for_timeout(200)
                tap()
                own, button = app.page.evaluate(MAP)['own'], app.page.evaluate("() => document.querySelector('.ls-flatmap').parentElement.parentElement.querySelector('.ls-pin').getAttribute('aria-label')")
                check('  after the pin button it puts yours where you tap', len(own) == 1 and abs(own[0][0] - lat) <= 3 and abs(own[0][1] - lon) <= 3 and button == 'Move my pin' and not app.errors, (own, button, app.errors[:1]))
                app.close()
        browser.close()
    srv.shutdown()
    print('\nall passed' if not failures else f'\n{len(failures)} FAILED: ' + '; '.join(failures))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
