#!/usr/bin/env python3
"""LoneStrike Cash in a real browser: the shared dashboard built once, served
with /coin.js saying "bch", as the Cash dashboard container serves it.

    python3 tests/ui/test_cash_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]

What it checks, on a phone-sized window against a stand-in API:
  - the loading screen: the green cube, the pickaxe and the bills
  - the dashboard says LoneStrike Cash, shows Cash's own version and its two
    ports (Stratum V1 and SV2), and nothing BTC-only; every card draws, none
    with the error box in its place (3.9.11)
  - Strike Velocity (3.9.27): an hour of ~30 shares a minute with one burst of
    1350 (miners reconnecting): the usual bars keep their height, the burst is
    capped at the top; Normal, Anomaly and Offline are three different colors;
    and the same on the wide-screen pages, which draw their own chart (3.9.29)
  - the Firepower chart's fill on a phone: the wide-screen one (3.9.29)
  - Settings: a Pool tab; a Themes tab with its two looks, both green (3.9.37);
    Main asks for a Bitcoin Cash address and has the currency (3.9.47); Privacy lists the price, from Coinbase, and no mempool.space services
  - the Pool tab: reads the difficulty range and saves it; shows SV2 and saves
    it; refuses a bad address without sending it; says when the pool runs a
    setting other than the saved one; downloads the SV2 log with the key
  - the celebration: the preview, and a real SV2 block; a block that only paid
    us (solved elsewhere) gets none
  - the setup wizard: Cash's name, a cashaddr placeholder, one V1 port, no
    NiceHash, and the payout address as the miner's user
  - Spanish: the Pool tab's own words translated
"""
import argparse
import functools
import http.server
import json
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

HOST = 'cash.lonestrike.test'
ADDR = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt'
KEY = '9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs'
PORTS = {'main': '3335', 'sv2': '33333', 'sv2Pubkey': KEY, 'platform': 'umbrel', 'host': 'umbrel.local'}
HEALTH = {'lastCheckAt': 1, 'ports': {p: {'status': 'healthy', 'latencyMs': 3, 'error': None} for p in ('3335', '33333')}}
NET_BLOCK = {'id': '00' * 32, 'height': 960200, 'timestamp': 1797535196, 'pool': 'ViaBTC', 'isSolo': False,
             'tx_count': 58, 'size': 31642, 'reward': 312690109}
# 3.9.27: an hour of Strike Velocity, one sample a minute at about 30 shares a
# minute, with one minute's burst of 1350 (Gavin's 1.5.14 screenshot)
NOW_MS = int(time.time() * 1000)
SPS = [{'ts': NOW_MS - (59 - i) * 60000, 'sps': (1350 if i == 30 else 30 + (i * 7) % 9 - 4) / 60} for i in range(60)]
STATE = {'status': 'running', 'network': {'height': 960200, 'difficulty': 6.1e11, 'hashrate': 4.1e18},
         'prices': {}, 'netBlocks': [NET_BLOCK], 'blocks': [], 'workers': [], 'hashrate': {'current': 1.5e14},
         'bestshare': 306000, 'bestshareBy': {'name': 'bitcoincash:qtest.Braiins-rental-long-name', 'at': int(time.time() * 1000) - 2 * 86400000}, 'shares': {'sps1m': 29.5 / 60, 'spsHistory': SPS}}
CONFIG = {'payoutAddress': ADDR, 'privateMode': False}
DIFF = {'ok': True, 'min': 1, 'start': 42, 'max': 0}
SV2 = {'ok': True, 'enabled': True, 'address': ADDR, 'authorityPub': KEY, 'savedSpm': 18, 'activeSpm': 12,
       'savedXn': 16, 'activeXn': 16, 'workerTtlMin': 30, 'endpoint': 'umbrel.local:33333'}
SV2_LOG = '2026-12-17T00:00:00Z pool started (redacted)\n'
COIN_JS = "window.__LS_COIN='bch';window.__LS_APP_VERSION='1.5.0';"

failures = []
POSTS = []          # (path, body) of every POST the page sends
LOG_KEYS = []       # the X-Api-Key each SV2 log request carried
HOLD_STATE = {'on': False}   # keep /api/state unanswered: the loading screen stays up
SOCKETS = {}                 # the page's latest live-update socket, to push new states down


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


def run(fn):
    try:
        fn()
    except Exception as e:  # a missing element ends that section, not the run
        check(fn.__name__ + ' ran to the end', False, str(e).splitlines()[0][:160])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    args = ap.parse_args()

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{HOST}:{port}/'

    def api(r):
        path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
        if r.request.method == 'POST':
            body = json.loads(r.request.post_data or 'null')
            POSTS.append((path, body))
            if path == '/api/cash/diff':
                return r.fulfill(status=200, content_type='application/json',
                                 body=json.dumps({'ok': True, 'min': int(body['min']), 'start': int(body['start']), 'max': int(body['max'] or 0)}))
            if path == '/api/cash/sv2':
                return r.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, 'enabled': bool(body.get('address')), 'address': body.get('address')}))
            return r.fulfill(status=200, content_type='application/json', body='{"ok":true}')
        if path == '/api/state' and HOLD_STATE['on']:
            return   # never answered
        if path == '/api/cash/sv2/log':
            LOG_KEYS.append(r.request.headers.get('x-api-key'))
            return r.fulfill(status=200, content_type='text/plain', body=SV2_LOG)
        body = {'/api/state': STATE, '/api/config': CONFIG, '/api/ports': PORTS, '/api/stratum-health': HEALTH,
                '/api/cash/diff': DIFF, '/api/cash/sv2': SV2, '/api/auth/mode': {'mode': 'tofu', 'platform': 'umbrel'}}.get(path, {})
        r.fulfill(status=200, content_type='application/json', body=json.dumps(body))

    def ws(w):
        SOCKETS['last'] = w
        if not HOLD_STATE['on']:
            w.send(json.dumps({'type': 'STATE_UPDATE', 'data': STATE}))

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking',
            '--disable-component-update', '--disable-sync', '--no-first-run'])
        errors = []

        def new_page(lang='en', wizard_done=True):
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True)
            ctx.add_init_script(
                f"localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_wizard_completed_v1','{'true' if wizard_done else 'false'}');"
                f"localStorage.setItem('ss_lang_v1','{lang}');localStorage.setItem('ss_api_key_v1','test-key');"
                "localStorage.setItem('ss_pulse_onboard_seen_v1','1');localStorage.setItem('ss_carousel_enabled_v1','true');")
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=COIN_JS))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), ws)
            return ctx, page

        def dashboard(page):
            page.goto(base)
            page.wait_for_selector('.ss-carousel > *', timeout=20000)

        def open_settings(page, tab=None):
            page.locator('button', has_text='⚙').first.click()
            page.wait_for_selector('.ls-pop')      # (its heading is in the reader's language)
            if tab:
                page.locator('button', has_text=re.compile(rf'^\s*{tab}\s*$', re.I)).first.click()
                page.wait_for_timeout(300)

        # ── the loading screen ──────────────────────────────────────────────
        def loading_screen():
            HOLD_STATE['on'] = True
            ctx, page = new_page()
            try:
                page.goto(base)
                page.wait_for_selector('.lsc-splash', timeout=15000)
                check('the loading screen is Cash\'s', page.locator('.lsc-word').inner_text().strip() == 'LONESTRIKE CASH',
                      page.locator('.lsc-word').inner_text())
                check('with the green cube and its Cash mark', page.locator('.lsc-cube .lsc-face').count() == 6 and
                      page.locator('.lsc-front img[src="/cash-mark.svg"]').count() == 1)
                check('the pickaxe', page.locator('img.lsc-pick[src="/splash-pickaxe.png"]').count() == 1)
                bills = page.locator('img.lsc-bill[src="/cash-bill.png"]').count()
                check('and bills to pour out', bills >= 20, bills)
                moving = page.evaluate("document.getAnimations().filter(a => a.animationName && a.animationName.startsWith('lscb')).length")
                check('the bills fly', moving >= 20, moving)
                check('no BTC loading screen', page.locator('img[src="/splash-btc.png"]').count() == 0)
            finally:
                HOLD_STATE['on'] = False
                ctx.close()
        print('the loading screen')
        run(loading_screen)

        # ── the dashboard ───────────────────────────────────────────────────
        ctx, page = new_page()
        dashboard(page)

        def the_dashboard():
            check('the title says LoneStrike Cash', page.locator('text=LoneStrike Cash').count() > 0 or
                  'LONESTRIKE CASH' in page.inner_text('body').upper())
            check('the page title too', 'LoneStrike Cash' in page.title(), page.title())
            ver = page.locator('.ls-footer-version').first.inner_text().strip()
            check("the footer shows Cash's own version", ver.lower() == 'v1.5.0', ver)
            foot = page.locator('footer').first.inner_text()
            check('its two ports, Stratum V1 and SV2', '3335' in foot and '33333' in foot, foot[-120:])
            check('no hobby or TLS port', 'TLS' not in foot and '4333' not in foot, foot[-120:])
            # 3.9.11: every card draws, none with the error box in its place
            # (Cash's own lines in the Stratum card called a translation the
            # card didn't have; the error box caught it, so no page error)
            page.wait_for_timeout(1000)
            cards = page.evaluate("[...document.querySelectorAll('.ss-carousel > *')].map(el => el.textContent)")
            broken = [c[:90] for c in cards if 'rendering error was caught' in c]
            check('every card draws, none with an error box', cards and not broken, broken[:2])
            check('the Stratum card shows Cash\'s one V1 port, for any miner',
                  any('Stratum V1, any miner' in c for c in cards), len(cards))
            # report FSJUY5: "Where do i find the Pools certificate?" There is none, and a miner with TLS on never gets in
            check('and that it needs no TLS and no certificate', any('TLS off, no certificate needed' in c for c in cards), len(cards))
            # 3.9.15: Cash's pool turns away a username that doesn't start with
            # the BCH address, so The Crew's hint puts the payout address first
            crew = [c for c in cards if 'No miners connected yet' in c]
            check('The Crew says to use the payout address as the user',
                  crew and f'user: {ADDR}.worker_name' in crew[0], crew[:1])
            check('not a bare worker name', crew and 'user: worker_name' not in crew[0], crew[:1])
        print('the dashboard')
        run(the_dashboard)

        # ── SV2 that nobody switched on (3.9.71) ─────────────────────────────
        # its pool opens the port once SV2 has a payout address. Until then the footer had it in red, and Gavin asked of a
        # user's screenshot: "Whys his SV2 port red?"
        def sv2_off():
            tip = page.locator('footer .ls-foot-ports [role=button]').last.get_attribute('title')
            check('while SV2 is on, a tap on its port copies an address that SV2 miners take', 'stratum2+tcp://' in tip and '33333' in tip, tip)
            key, was = PORTS.pop('sv2Pubkey'), HEALTH['ports']['33333']
            HEALTH['ports']['33333'] = {'status': 'down', 'reason': 'tcp_error'}
            try:
                for lang, word in (('en', 'off'), ('zh', '关'), ('es', 'desactivado')):
                    c2, p2 = new_page(lang=lang)
                    p2.goto(base)
                    p2.wait_for_selector('.ss-carousel > *', timeout=20000)
                    p2.wait_for_timeout(1500)
                    foot = p2.locator('footer .ls-foot-ports').first
                    red = foot.evaluate("(e) => { const s = document.createElement('i'); s.style.color = 'var(--red)'; e.append(s); const r = getComputedStyle(s).color; s.remove(); return [...e.querySelectorAll('*')].filter((x) => getComputedStyle(x).color === r).length; }")
                    said = foot.inner_text().lower()
                    p2.set_viewport_size({'width': 320, 'height': 640})
                    p2.wait_for_timeout(400)
                    over = p2.evaluate("() => { const f = document.querySelector('.ls-foot'), r = [...f.querySelectorAll('span, a')].map((e) => e.getBoundingClientRect()).filter((b) => b.width); return [f.scrollWidth - f.clientWidth, Math.max(...r.map((b) => b.right)) - innerWidth, -Math.min(...r.map((b) => b.left))]; }")
                    check(f'[{lang}]   on a small phone, too, the line fits', max(over) <= 1, over)
                    check(f'[{lang}] SV2 is off: the footer says so, and nothing in it is red', said.strip().endswith(word) and '3335' in said and '33333' not in said and red == 0, (said, red))
                    c2.close()
            finally:
                PORTS['sv2Pubkey'], HEALTH['ports']['33333'] = key, was
        print('SV2 off')
        run(sv2_off)

        # ── Strike Velocity (3.9.27) ─────────────────────────────────────────
        def strike_velocity():
            page.wait_for_selector('.ss-sv-chart .ss-sv-bar', state='attached', timeout=15000)
            bars = page.evaluate("""() => [...document.querySelectorAll('.ss-sv-chart .ss-sv-bar')].map(b => ({
                h: parseFloat(b.style.height), capped: b.classList.contains('ss-sv-capped'), kind: b.dataset.kind,
                bg: getComputedStyle(b).backgroundColor, title: b.title }))""")
            check('an hour of bars', len(bars) >= 55, len(bars))
            capped = [b for b in bars if b['capped']]
            usual = [b for b in bars if not b['capped']]
            check('the burst is the one bar capped at the top', len(capped) == 1 and capped[0]['h'] == 100,
                  [(b['h'], b['title']) for b in capped])
            check('and its tap still gives its real rate', capped and '22.50/s' in capped[0]['title'] and 'above the scale' in capped[0]['title'],
                  capped[:1])
            low = min((b['h'] for b in usual), default=0)
            check('the usual bars keep their height: none flat along the bottom', low > 20, sorted(b['h'] for b in usual)[:5])
            dots = page.evaluate("""() => Object.fromEntries([...document.querySelectorAll('.ss-sv-dot')].map(d =>
                [d.dataset.kind, getComputedStyle(d).backgroundColor]))""")
            check('Normal, Anomaly and Offline are three different colors',
                  len({dots.get('normal'), dots.get('anomaly'), dots.get('offline')}) == 3 and None not in dots.values(), dots)
            check("Cash's Anomaly is gold (#FCD34D), its Normal green (#34D399)",
                  dots.get('anomaly') == 'rgb(252, 211, 77)' and dots.get('normal') == 'rgb(52, 211, 153)', dots)
            check('the burst is drawn in the Anomaly color', capped and capped[0]['kind'] == 'anomaly'
                  and capped[0]['bg'] == dots.get('anomaly'), capped[:1])
            check('the usual bars in the Normal color', all(b['bg'] == dots.get('normal') for b in usual),
                  {b['bg'] for b in usual})
        print('Strike Velocity')
        run(strike_velocity)

        # ── 3.9.29: the Firepower chart's fill, the wide-screen one ─────────
        def firepower_fill():
            stops = page.evaluate("""() => [...document.querySelectorAll('[id=hrG] stop')].map(s =>
                [s.getAttribute('offset'), getComputedStyle(s).stopColor, parseFloat(s.getAttribute('stop-opacity'))])""")
            check("the phone's Firepower fill is the wide-screen one: 55% under the line, fading to nothing",
                  [x[2] for x in stops] == [0.55, 0.34, 0.015], stops)
            check("in the look's own colors, none black", stops and all(x[1] not in ('rgb(0, 0, 0)', '') for x in stops), stops)
        print('the Firepower fill')
        run(firepower_fill)

        # ── 3.9.21: Closest Strike, at the bottom of the Firepower card ─────
        def closest_strike():
            fp = page.locator('.ss-carousel > *').first
            cs = fp.locator('[data-closest-strike]')
            check('the Firepower card has Closest Strike', cs.count() == 1, fp.inner_text()[:120])
            pct = cs.locator('[data-closest-pct]').inner_text().strip()
            check('the best share as a percent of a block', pct == '0.000050% of a block', pct)
            best = cs.locator('[data-closest-best]').inner_text().strip()
            check('the best share since the last reset', best == '306K', best)
            # 3.9.33: whose it was and when: the miner may have left since
            who, when = cs.locator('[data-closest-by]'), cs.locator('[data-closest-when]').inner_text().strip()
            day = time.localtime(time.time() - 2 * 86400)
            check('whose it was, on one line inside the ring', who.inner_text().strip().upper() == 'BRAIINS-RENTAL-LONG-NAME'
                  and who.bounding_box()['height'] < 14 and who.bounding_box()['width'] <= 98, (who.inner_text(), who.bounding_box()))
            check('and when', when.upper() == f"{time.strftime('%b', day)} {day.tm_mday}".upper(), when)
            net = cs.locator('[data-closest-net]').inner_text().strip()
            check('what the network needs', net == 'network needs 610G to mine a block', net)
            # the arc: never less than a dot (0.4% of the ring)
            arc = cs.locator('[data-closest-arc]')
            da, do = float(arc.get_attribute('stroke-dasharray')), float(arc.get_attribute('stroke-dashoffset'))
            check('the arc shows its dot', abs(do / da - 0.996) < 1e-6, (da, do))
            box, card = cs.bounding_box(), fp.bounding_box()
            check('inside the card, at its bottom', box and card and box['y'] + box['height'] <= card['y'] + card['height'] + 1
                  and box['y'] > card['y'] + card['height'] * 0.5, (box, card))
            n = len(POSTS)
            page.once('dialog', lambda d: d.accept())
            cs.locator('[data-closest-reset]').click()
            page.wait_for_timeout(500)
            check('Reset best asks, then resets every miner', ('/api/reset-best-diff', {}) in POSTS[n:], POSTS[n:])
        print('Closest Strike')
        run(closest_strike)

        # 3.9.22: the Firepower card fits its slot without scrolling (Gavin: "can
        # we make this fit instead of scrolling?" on a 375x812 iPhone, 734 px
        # tall as a Home Screen app, then "Can we shrink everything on the card
        # just enough to make it all fit?"): everything shown at one scale, the
        # smaller the phone the smaller, full size where it fits as it is; still
        # the full width of the card, and a tap on the chart still lands on the
        # time under the finger
        def fits():
            # the card as a mining pool fills it: an hour of hashrate and its seven averages
            import time as _t
            saved = STATE['hashrate']
            now_ms = int(_t.time() * 1000)
            STATE['hashrate'] = {'current': 1.5e14, 'history': [{'ts': now_ms - (60 - i) * 60000, 'hr': 1.5e14} for i in range(61)],
                                 'averages': {k: 1.5e14 for k in ('hr1m', 'hr5m', 'hr15m', 'hr1h', 'hr6h', 'hr24h', 'hr7d')}}
            try:
                fits_at_sizes()
            finally:
                STATE['hashrate'] = saved

        def fits_at_sizes():
            scales = {}
            for (w, h) in ((375, 734), (375, 647), (430, 1000)):
                fctx = browser.new_context(viewport={'width': w, 'height': h})
                try:
                    fctx.add_init_script(
                        "localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_lang_v1','en');"
                        "localStorage.setItem('ss_api_key_v1','test-key');localStorage.setItem('ss_pulse_onboard_seen_v1','1');"
                        "localStorage.setItem('ss_carousel_enabled_v1','true');")
                    fctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=COIN_JS))
                    fctx.route('**/api/**', api)
                    fctx.route('https://**', lambda r: r.abort())
                    fp = fctx.new_page()
                    fp.route_web_socket(re.compile(r'.*/api/ws.*'), ws)
                    fp.goto(base)
                    fp.wait_for_selector('[data-closest-strike]', timeout=20000)
                    fp.wait_for_timeout(1200)
                    got = fp.evaluate("""() => { const slide = document.querySelector('.ss-carousel > *');
                        const card = slide.querySelector('[data-fit-scale]');
                        const st = card.querySelector('[data-closest-strike]');
                        const cc = getComputedStyle(card), cr = card.getBoundingClientRect(), sb = st.getBoundingClientRect();
                        const contentW = card.clientWidth - parseFloat(cc.paddingLeft) - parseFloat(cc.paddingRight);
                        const chart = card.querySelector('.recharts-responsive-container').getBoundingClientRect();
                        return { k: parseFloat(card.dataset.fitScale), scroll: slide.scrollHeight - slide.clientHeight,
                                 hscroll: slide.scrollWidth - slide.clientWidth,
                                 inside: sb.bottom <= cr.bottom - parseFloat(cc.paddingBottom) + 0.5,
                                 fill: [...card.querySelectorAll('.ls-fit-box')].map(b => b.getBoundingClientRect().width - contentW),
                                 chartW: chart.width / contentW,
                                 ring: st.querySelector('svg').getAttribute('width') }; }""")
                    scales[(w, h)] = got['k']
                    check(f'{w}x{h}: all of it fits, no scrolling', got['scroll'] <= 0 and got['hscroll'] <= 0 and got['inside'], got)
                    check(f"{w}x{h}: the full ring, at the card's one scale", got['ring'] == '168' and 0.6 <= got['k'] <= 1, got)
                    check(f'{w}x{h}: still the full width of the card', len(got['fill']) == 2 and all(abs(d) <= 1 for d in got['fill'])
                          and got['chartW'] > 0.98, got)
                    if (w, h) == (375, 734):
                        # a tap a quarter, half and three quarters across the curve (an hour of
                        # it, the oldest point just out of the window): 44, 30 and 15 minutes ago
                        area = fp.locator('.ss-carousel > * .recharts-area-curve').first.bounding_box()
                        ago = []
                        for f in (0.25, 0.5, 0.75):
                            fp.mouse.move(area['x'] + area['width'] * f, area['y'] + area['height'] * 0.5)
                            fp.wait_for_timeout(300)
                            m = re.search(r'(\d+)m ago', fp.locator('.ss-carousel > * .recharts-tooltip-wrapper').first.inner_text())
                            ago.append(int(m.group(1)) if m else None)
                        check('a tap on the shrunk chart lands on the time under the finger',
                              None not in ago and 42 <= ago[0] <= 47 and 27 <= ago[1] <= 32 and 12 <= ago[2] <= 17, ago)
                finally:
                    fctx.close()
            check('your phone: shrunk to fit', 0.6 < scales.get((375, 734), 1) < 1, scales)
            check('a smaller phone: shrunk more', scales.get((375, 647), 1) < scales.get((375, 734), 0), scales)
            check('a tall phone: full size', scales.get((430, 1000)) == 1, scales)
        print('the Firepower card fits')
        run(fits)

        # ── 3.9.21: the desktop pages, on Cash ──────────────────────────────
        def desktop():
            dctx = browser.new_context(viewport={'width': 1280, 'height': 900})
            try:
                dctx.add_init_script(
                    "localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_lang_v1','en');"
                    "localStorage.setItem('ss_api_key_v1','test-key');localStorage.setItem('ss_pulse_onboard_seen_v1','1');"
                    "localStorage.setItem('ss_carousel_enabled_v1','false');")
                dctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=COIN_JS))
                dctx.route('**/api/**', api)
                dctx.route('https://**', lambda r: r.abort())
                dp = dctx.new_page()
                dp.on('pageerror', lambda e: errors.append(str(e)[:200]))
                dp.route_web_socket(re.compile(r'.*/api/ws.*'), ws)
                dp.goto(base)
                dp.wait_for_selector('.ss-foot', timeout=20000)
                dp.wait_for_timeout(800)
                foot = dp.locator('.ss-foot .ff-r').inner_text()
                check('the desktop footer: the V1 port and SV2, no TLS tag', '3335' in foot and '33333' in foot and 'TLS' not in foot, foot)
                body = dp.inner_text('body')
                for word in ('ckpool', 'stunnel', 'TLS :', 'Difficulty Retarget'):
                    check(f'the desktop pages show no {word!r} on Cash', word not in body)
                check('System Health lists asicseer-pool', 'asicseer-pool' in body)
                cs = dp.locator('[data-closest-strike]')
                check('the Luck page has Closest Strike (in the retarget panel\'s place)', cs.count() == 1 and
                      cs.locator('[data-closest-best]').inner_text().strip() == '306K', cs.count())
                # 3.9.29: the wide-screen Strike Velocity, on the phone chart's scale and colors
                dp.wait_for_selector('.sv-hist i', state='attached', timeout=15000)
                bars = dp.evaluate("""() => [...document.querySelectorAll('.sv-hist i')].map(b => ({
                    h: parseFloat(b.style.height), capped: b.classList.contains('cap'), kind: b.dataset.kind,
                    bg: getComputedStyle(b).backgroundColor, title: b.title }))""")
                check('the desktop pages: an hour of Strike Velocity bars', len(bars) >= 50, len(bars))
                capped = [b for b in bars if b['capped']]
                usual = [b for b in bars if not b['capped']]
                check('the desktop pages: the burst is the one bar capped at the top', len(capped) == 1 and capped[0]['h'] == 100,
                      [(b['h'], b['title']) for b in capped])
                check('and its tooltip still gives its rate', capped and '22.5/s' in capped[0]['title']
                      and 'above the scale' in capped[0]['title'], capped[:1])
                check('the desktop pages: the usual bars keep their height, none flat along the bottom',
                      min((b['h'] for b in usual), default=0) > 20, sorted(b['h'] for b in usual)[:5])
                dots = dp.evaluate("""() => Object.fromEntries([...document.querySelectorAll('.sv-leg b[data-kind]')].map(d =>
                    [d.dataset.kind, getComputedStyle(d).backgroundColor]))""")
                check("the desktop legend: Cash's Anomaly gold, Normal green, Offline a third color",
                      dots.get('anomaly') == 'rgb(252, 211, 77)' and dots.get('normal') == 'rgb(52, 211, 153)'
                      and len(set(dots.values())) == 3, dots)
                check('the desktop burst in the Anomaly color, the usual bars in Normal', capped and
                      capped[0]['kind'] == 'anomaly' and capped[0]['bg'] == dots.get('anomaly')
                      and all(b['bg'] == dots.get('normal') for b in usual), {b['bg'] for b in bars})
            finally:
                dctx.close()
        print('desktop pages')
        run(desktop)

        # ── Settings ────────────────────────────────────────────────────────
        def settings_tabs():
            open_settings(page)
            tabs = [t.strip().upper() for t in page.locator('div:has(> button)').filter(has_text='MAIN').first.locator('button').all_inner_texts()]
            check('a Pool tab', 'POOL' in tabs, tabs)
            # 3.9.37: its own look and Steampunk in green copper; 3.9.40: Greenback, The Vault, High Roller and Jade Temple; 3.9.71: BareBones. None of LoneStrike's
            win = page.locator('[style*="z-index: 300"]').first
            win.locator('button', has_text=re.compile(r'^\s*themes\s*$', re.I)).click()
            page.wait_for_timeout(400)
            looks = win.evaluate("(w) => [...w.querySelectorAll('button')].filter((b) => b.offsetHeight > 60).map((b) => ({ text: b.innerText.replace(/\\s+/g, ' ').trim(), rgb: getComputedStyle([...b.querySelectorAll('div')].find((d) => !d.children.length && d.textContent.trim())).color.match(/\\d+/g).map(Number) }))")
            names = [k['text'].replace('✓', '').strip() for k in looks]
            check('a Themes tab with its seven looks', names == ['LoneStrike Cash', 'Steampunk', 'Greenback', 'The Vault', 'High Roller', 'Jade Temple', 'BareBones'], looks)
            check('its own and Steampunk in green', all(k['rgb'][1] > k['rgb'][0] and k['rgb'][1] >= k['rgb'][2] for k in looks[:2]), looks)
            win.locator('button', has_text=re.compile(r'^\s*main\s*$', re.I)).click()
            page.wait_for_timeout(300)
            body = page.locator('[style*="z-index: 300"]').first.inner_text()
            check('Main asks for a Bitcoin Cash address', 'BITCOIN CASH PAYOUT ADDRESS' in body.upper(), body[:200])
            check('and has the currency of the time zone', 'CURRENCY' in body.upper() and page.locator('#ls-currency').input_value() == 'USD', body[:400])
            # in the Settings window: the Stratum card behind it has text boxes too
            ph = page.locator('[style*="z-index: 300"]').first.locator('input[type=text]').first.get_attribute('placeholder')
            check('with a cashaddr placeholder', ph and ph.startswith('bitcoincash:'), ph)
        print('Settings')
        run(settings_tabs)

        def privacy_tab():
            page.locator('button', has_text=re.compile(r'^\s*privacy\s*$', re.I)).first.click()
            page.wait_for_timeout(300)
            body = page.locator('[style*="z-index: 300"]').first.inner_text()
            for name in ('Network fee rates', 'Network blocks'):
                check(f'no "{name}" (Cash reads its own node)', name not in body)
            check('Pulse and webhooks still listed', 'Pulse network' in body and 'Webhooks' in body)
            check('the price is a switch of its own, and says who is asked', 'Fiat price' in body and 'Coinbase · what a BCH is worth in your currency' in body and 'mempool.space' not in body, body[-700:])
            check('the lockdown note promises no local source for it', 'local sources' not in body.lower())
        print('Privacy')
        run(privacy_tab)

        def pool_tab():
            page.locator('button', has_text=re.compile(r'^\s*pool\s*$', re.I)).first.click()
            page.wait_for_selector('.ls-cash-pool')
            pool = page.locator('.ls-cash-pool')
            nums = pool.locator('input[type=number]')
            # 3.9.27: the fields fill in when /api/cash/diff answers; reading them
            # before then failed one CI run (they start empty)
            page.wait_for_function("() => { const n = document.querySelectorAll('.ls-cash-pool input[type=number]');"
                                   " return n.length >= 3 && n[1].value !== ''; }", timeout=10000)
            check('the difficulty range is read', [nums.nth(i).input_value() for i in range(3)] == ['1', '42', '0'],
                  [nums.nth(i).input_value() for i in range(3)])
            nums.nth(1).fill('64')
            pool.locator('button', has_text=re.compile(r'^\s*SAVE\s*$')).first.click()
            page.wait_for_timeout(400)
            sent = [b for pth, b in POSTS if pth == '/api/cash/diff']
            check('saving sends the range', sent and str(sent[-1].get('start')) == '64' and str(sent[-1].get('min')) == '1', sent[-1:])
            check('and says the pool restarts', 'pool restarts' in pool.inner_text())
            text = pool.inner_text()
            check('SV2 shows on, with its address', 'On' in text and f'stratum2+tcp://umbrel.local:33333/{KEY}' in text)
            check('the pool running another share rate than saved is said', 'saved 18' in text and 'running 12' in text, text[-300:])
            addr = pool.locator('input[type=text]').first
            check('the SV2 payout address is filled in', addr.input_value() == ADDR, addr.input_value())
            before = len([1 for pth, _ in POSTS if pth == '/api/cash/sv2'])
            addr.fill('bc1qnotabchaddressatall')
            pool.locator('button', has_text=re.compile(r'^\s*SAVE\s*$')).nth(1).click()
            page.wait_for_timeout(300)
            check('a bad address is refused here', 'Invalid BCH address' in pool.inner_text())
            check('and never sent', len([1 for pth, _ in POSTS if pth == '/api/cash/sv2']) == before)
            addr.fill(ADDR)
            spm = pool.locator('input[type=text]').nth(1)
            spm.fill('24')
            pool.locator('button', has_text=re.compile(r'^\s*SAVE\s*$')).nth(1).click()
            page.wait_for_timeout(400)
            sent = [b for pth, b in POSTS if pth == '/api/cash/sv2']
            check('saving SV2 sends the address and the share rate', sent and sent[-1].get('address') == ADDR and str(sent[-1].get('sharesPerMinute')) == '24', sent[-1:])
            with page.expect_download() as dl:
                pool.locator('button', has_text='Download log').click()
            d = dl.value
            check('the SV2 log downloads', d.suggested_filename.startswith('lonestrike-cash-sv2') and d.suggested_filename.endswith('.log'), d.suggested_filename)
            check('fetched with this browser\'s key', LOG_KEYS and LOG_KEYS[-1] == 'test-key', LOG_KEYS[-1:])
        print('the Pool tab')
        run(pool_tab)

        def celebration_preview():
            page.locator('button', has_text=re.compile(r'^\s*hunt\s*$', re.I)).first.click()
            page.locator('button', has_text='Preview Celebration').first.click()
            page.wait_for_selector('.lscc.struck', timeout=12000)      # it is open after a good second, on a busy machine later
            check('Cash\'s own celebration plays', page.locator('.lscc.struck').count() == 1)
            text = page.locator('.lscc').inner_text()
            check('BLOCK FOUND, with the height and the solve difficulty', 'BLOCK FOUND' in text and 'solve diff' in text, text)
            check('the block breaks open behind it, over the whole screen', page.evaluate("() => { const c = document.querySelector('.lscc .bb canvas'), r = c && c.getBoundingClientRect(); return !!r && r.width >= innerWidth - 1 && r.height >= innerHeight - 1; }"))
            page.locator('.lscc').click(position={'x': 30, 'y': 30})
            page.wait_for_timeout(300)
            check('a tap closes it', page.locator('.lscc').count() == 0)
        print('the celebration preview')
        run(celebration_preview)
        ctx.close()

        # ── one payout address for both pools (3.9.74) ───────────────────────
        def one_address():
            # Gavin, with a new one in Settings → Pool: "Why do the stratum cards have the pay address hard coded??? This should
            # change when it is entered/updated through the pool setting menu???"
            NEW, short = 'qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a', lambda a: a.replace('bitcoincash:', '')[:8] + '…' + a[-6:]
            CONFIG.update(payoutAddress=NEW, sv2Address=ADDR)
            c, pg = new_page()
            save = lambda box, n=0: box.locator('button', has_text=re.compile(r'^\s*(✓ )?SAVED?\s*$')).nth(n).click()
            tell = lambda: SOCKETS['last'].send(json.dumps({'type': 'CONFIG', 'data': CONFIG}))
            card = lambda: re.sub(r'\s+', '', pg.locator('.ss-strat').inner_text())
            try:
                dashboard(pg); pg.wait_for_timeout(900)
                check('the Stratum card shows where its V1 pool pays', short(NEW) in card(), card()[-200:])
                open_settings(pg, 'pool'); pool = pg.locator('.ls-cash-pool'); pool.locator('[data-pays-two]').wait_for()
                check('two different addresses: the Pool page says so, and names the other', short(NEW) in pool.locator('[data-pays-two]').inner_text(), pool.locator('[data-pays-two]').inner_text())
                pool.locator('input[type=text]').first.fill('bitcoincash:' + NEW); save(pool, 1); pg.wait_for_timeout(500)
                sent = [b for pth, b in POSTS if pth == '/api/cash/sv2'][-1]
                check('saved there, it is for both', sent.get('address') == 'bitcoincash:' + NEW and sent.get('everywhere') is True, sent)
                check('  and the pool takes it by itself: nothing of a restart of the app', 'within 15 seconds' in pool.inner_text() and 'restart the app' not in pool.inner_text().lower(), pool.inner_text()[-500:])
                CONFIG.update(payoutAddress=ADDR, sv2Address=ADDR); tell(); pg.wait_for_timeout(500)
                pg.locator('[data-settings-tab="main"]').click(); field = pg.locator('.ls-pop input[type=text]').first
                check('the Main page has the new one, though it was open all the time', field.input_value() == ADDR, field.input_value())
                check('  and no word of two', pg.locator('[data-pays-two]').count() == 0)
                CONFIG.update(sv2Address=NEW); tell(); pg.locator('[data-pays-two]').wait_for()
                check('two again: the Main page says so, too', short(NEW) in pg.locator('[data-pays-two]').inner_text(), pg.locator('[data-pays-two]').inner_text())
                field.fill('bitcoincash:' + NEW); save(pg.locator('.ls-pop')); pg.wait_for_timeout(400)
                sent = [b for pth, b in POSTS if pth == '/api/config'][-1]
                check('saved there, it is for both as well', sent.get('payoutAddress') == 'bitcoincash:' + NEW and sent.get('everywhere') is True, sent)
                pg.locator('[data-settings-tab="privacy"]').click(); n = len(POSTS); save(pg.locator('.ls-pop')); pg.wait_for_timeout(400)
                sent = [b for pth, b in POSTS[n:] if pth == '/api/config']
                check('another page that is saved says nothing of an address', sent and 'payoutAddress' not in sent[-1] and 'everywhere' not in sent[-1], sent)
                CONFIG.update(payoutAddress=NEW, sv2Address=NEW); tell(); pg.locator('button', has_text='✕').first.click(); pg.wait_for_timeout(600)
                check('the Stratum card follows at once', short(NEW) in card(), card()[-200:])
            finally:
                CONFIG.update(payoutAddress=ADDR); CONFIG.pop('sv2Address', None); c.close()
        print('one payout address for both pools')
        run(one_address)

        # ── a real block: SV2 gets the party; one that only paid us doesn't ──
        def real_blocks():
            STATE['blocks'] = []
            c, pg = new_page()
            try:
                dashboard(pg)
                pg.wait_for_timeout(800)
                push = lambda: SOCKETS['last'].send(json.dumps({'type': 'STATE_UPDATE', 'data': STATE}))
                paid = {'height': 960201, 'hash': 'cd' * 32, 'ts': 1797535300000, 'timestamp': 1797535300000,
                        'protocol': 'sv1', 'shareDiff': None, 'external': True}
                STATE['blocks'] = [paid]
                push()
                pg.wait_for_timeout(1500)
                check('a block that only paid us gets no celebration', pg.locator('.lscc').count() == 0)
                mined = {'height': 960202, 'hash': 'ab' * 32, 'ts': 1797535900000, 'timestamp': 1797535900000,
                         'protocol': 'sv2', 'shareDiff': 7.2e11, 'external': False}
                STATE['blocks'] = [mined, paid]
                push()
                ok = True
                try:
                    pg.wait_for_selector('.lscc', timeout=8000)
                except Exception:
                    ok = False
                check('a block our miners found gets it', ok)
                if ok:
                    pg.wait_for_timeout(900)
                    text = pg.locator('.lscc').inner_text()
                    check('it says Stratum V2, with the height', 'stratum v2' in text.lower() and '960,202' in text, text)
            finally:
                STATE['blocks'] = []
                c.close()
        print('a real block')
        run(real_blocks)

        # ── the setup wizard ────────────────────────────────────────────────
        def wizard():
            CONFIG['payoutAddress'] = None
            STATE['status'] = 'no_address'
            c, pg = new_page(wizard_done=False)
            try:
                pg.goto(base)
                pg.wait_for_timeout(2500)
                nxt = lambda: [b for b in pg.locator('button').all() if b.is_visible() and '→' in (b.inner_text() or '')][-1].click()
                nxt(); pg.wait_for_timeout(500)
                body = pg.inner_text('body')
                check('the wizard welcomes you to LoneStrike Cash', 'Welcome to LoneStrike Cash' in body, body[:200])
                check('a solo Bitcoin Cash pool', 'Bitcoin Cash pool'.lower() in body.lower())
                check('no Braiins rentals', 'Braiins' not in body)
                nxt(); pg.wait_for_timeout(500)
                inp = pg.locator('input[type=text]').first
                check('the address step shows a cashaddr', (inp.get_attribute('placeholder') or '').startswith('bitcoincash:'), inp.get_attribute('placeholder'))
                check('and recommends CashAddr', 'CashAddr' in pg.inner_text('body'))
                inp.fill(ADDR); pg.wait_for_timeout(200)
                nxt(); pg.wait_for_timeout(900)
                body = pg.inner_text('body')
                check('one V1 port for any miner', 'stratum v1, any miner' in body.lower(), body[:300])
                check('no hobby or NiceHash port', 'NiceHash' not in body and 'Hobby' not in body)
                check('the payout address is the user', f'{ADDR}.worker_name' in body)
                check('not "anything"', 'anything.worker_name' not in body)
            finally:
                CONFIG['payoutAddress'] = ADDR
                STATE['status'] = 'running'
                c.close()
        print('the setup wizard')
        run(wizard)

        # ── in Spanish ──────────────────────────────────────────────────────
        def spanish():
            c, pg = new_page(lang='es')
            try:
                dashboard(pg)
                open_settings(pg)
                pg.locator('button', has_text=re.compile(r'^\s*pool\s*$', re.I)).first.click()
                pg.wait_for_selector('.ls-cash-pool')
                text = pg.locator('.ls-cash-pool').inner_text()
                check('the Pool tab speaks Spanish', 'dificultad del pool' in text.lower() and 'participaciones por minuto' in text.lower(), text[:200])
            finally:
                c.close()
        print('in Spanish')
        run(spanish)

        check('no errors on the page', not errors, errors[:3])
        browser.close()
    srv.shutdown()
    print('\n' + ('all checks passed' if not failures else f'{len(failures)} FAILED: ' + '; '.join(failures)))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
