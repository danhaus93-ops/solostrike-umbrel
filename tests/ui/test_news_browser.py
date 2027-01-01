#!/usr/bin/env python3
"""The dashboard's News pop-up in a real browser (3.9.25): the built dashboard,
served with a stand-in API, as LoneStrike and as LoneStrike Cash, installed
from the community store or the Umbrel App Store.

    python3 tests/ui/test_news_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--shots DIR]

What it checks:
  - 3.9.40, one story at a time. A brand-new install: from the community store
    only the note that there is an App Store version, after the setup, naming
    its own store (LoneStrike Test, LoneStrike Labs: the Cash wording must not
    rename it); from the Umbrel App Store nothing at all
  - a new phone on an app that runs already: only the newest story
  - a device that missed some: the newest story in full, the others by title,
    which a tap opens and closes; GOT IT closes them all
  - a tap beside the card leaves it open; GOT IT closes it, and it stays
    closed after a reload
  - the way it gives to save history exists: Settings → Main → Backup & Migrate
  - on a desktop the card keeps its width (global.css caps every element at
    100vw with !important, which beat an inline max-width)
  - 3.9.46: on the smallest phones GOT IT stands on the screen with any story
    open, and each story can be read to its end above it
  - 3.9.30, the invite to join Pulse: every install of both apps gets it; a
    pool not on Pulse gets a JOIN PULSE button that turns broadcasting on (one
    POST) and then says it's on; a pool on Pulse is told so; with Pulse off in
    Privacy there is no button, and it says why; a failed join says so and
    keeps the button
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

HOST = 'news.lonestrike.test'
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


OWN_PK = 'ab12' + 'f' * 60
OLD_NEWS = ['barebones-bch-2027-01', 'app-store-btc-2026-12', 'town-btc-2026-12', 'cash-dev-ports-2026-12', 'app-store-bch-2026-12', 'pulse-full-hashrate-2026-12', 'crack-the-vault-2026-12', 'strike-gold-2026-12', 'year-review-2026-12', 'crew-pictures-2026-12', 'steampunk-btc-2026-12', 'steampunk-bch-2026-12', 'four-looks-bch-2026-12', 'trophies-btc-2026-12', 'trophies-bch-2026-12', 'miner-photos-btc-2026-12', 'miner-photos-bch-2026-12', 'real-hunt-btc-2026-12', 'plugs-and-reports-2026-12']


ADDR = {'btc': 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 'bch': 'bitcoincash:qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a'}
NEWEST = {'btc': 'plugs-and-reports-2026-12', 'bch': 'barebones-bch-2027-01'}      # of the news there is


def pulse(enabled, status='live'):
    """networkStats as the API sends it: broadcasting on or off, and its health."""
    health = {'status': status, 'relaysConfigured': 8, 'relaysConnected': 0 if status == 'blocked' else 8,
              'clockSkewSec': 0, 'tor': None}
    if status == 'blocked':
        health['reason'] = 'privacy'
    return {'enabled': enabled, 'pools': 2, 'hashrate': 2.4e15, 'workers': 4, 'blocks': 0, 'versions': {'3.9.29': 2},
            'lastUpdate': int(time.time() * 1000), 'relayStatus': {}, 'peers': [], 'benchmarks': [],
            'ownPubkey': OWN_PK, 'health': health}


def state(coin, ns=None):
    now = int(time.time() * 1000)
    addr = ADDR[coin]
    return {'status': 'running', 'payoutAddress': addr, 'prices': {}, 'netBlocks': [], 'blocks': [],
            'network': {'height': 927011, 'difficulty': 1.48e14, 'hashrate': 1.06e21},
            'workers': [{'name': addr + '.rig1', 'status': 'online', 'hashrate': 1.2e12, 'hashrate5m': 1.2e12,
                         'shares': 10, 'rejected': 0, 'lastSeen': now - 4000, 'bestshare': 1000}],
            'hashrate': {'current': 1.2e12}, 'bestshare': 1000, **({'networkStats': ns} if ns else {})}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--shots', default='', help='a folder for pictures of the smallest phones')
    args = ap.parse_args()

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{HOST}:{port}/'

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking',
            '--disable-component-update', '--disable-sync', '--no-first-run'])

        posts = []

        def open_app(coin, store, size=(390, 844), ns=None, seen=None, join_status=200, new=False):
            st = state(coin, ns)
            if new:
                st['payoutAddress'] = ''; st['workers'] = []
            ports = ({'main': '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'platform': 'umbrel', 'coin': 'btc'}
                     if coin == 'btc' else {'main': '3335', 'sv2': '33333', 'platform': 'umbrel', 'coin': 'bch'})
            if store:
                ports['store'] = store
            cfg = {'payoutAddress': st['payoutAddress'], 'privateMode': False}
            sockets = []

            def api(r):
                path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
                if r.request.method == 'POST' and path == '/api/network-stats/enable':
                    posts.append(path)
                    return r.fulfill(status=join_status, content_type='application/json',
                                     body=json.dumps({'ok': join_status == 200}))
                if r.request.method == 'POST' and path == '/api/setup':      # from now on the pool has its address
                    st['payoutAddress'] = ADDR[coin]
                    for w in sockets:
                        w.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))
                body = {'/api/state': st, '/api/config': cfg, '/api/ports': ports,
                        '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}}.get(path, {})
                r.fulfill(status=200, content_type='application/json', body=json.dumps(body))

            ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]})
            ctx.add_init_script(
                ('' if new else "localStorage.setItem('ss_wizard_completed_v1','true');") + "localStorage.setItem('ss_api_key_v1','k');"
                "localStorage.setItem('ss_pulse_onboard_seen_v1','1');localStorage.setItem('ss_carousel_enabled_v1','true');"
                + (f"localStorage.setItem('ls_news_seen_v1', {json.dumps(json.dumps(seen))});" if seen is not None else ''))
            coin_js = f"window.__LS_COIN='{coin}';" + ("window.__LS_APP_VERSION='1.5.13';" if coin == 'bch' else '')
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=coin_js))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), lambda w: (sockets.append(w), w.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))))
            page.goto(base)
            # the phone's cards, or the news over the desktop layout
            if new:
                page.get_by_text('Choose your language').wait_for(timeout=20000)
                return ctx, page, errors
            page.wait_for_selector('.ss-carousel > *, [data-ls-news]', timeout=20000)
            page.wait_for_timeout(1500)
            return ctx, page, errors

        pop = lambda page: page.locator('[data-ls-news]')
        # the stories shown in full, and the ones shown by title
        stories = lambda page: page.evaluate("() => [...document.querySelectorAll('[data-ls-news] section[data-ls-news-item]')].map((e) => e.dataset.lsNewsItem)")
        titles = lambda page: page.evaluate("() => [...document.querySelectorAll('[data-ls-news-more] [data-ls-news-item]')].map((e) => e.dataset.lsNewsItem)")

        def got_it(page):
            page.get_by_role('button', name=re.compile(r'^\s*got it\s*$', re.I)).click()
            page.wait_for_timeout(300)

        def through_setup(page, coin):
            # the language, the welcome, the address; the miners later
            page.get_by_role('button', name=re.compile(r'^\s*Continue', re.I)).click()
            page.get_by_role('button', name=re.compile(r'^\s*Get Started', re.I)).click()
            page.locator('.ls-pop input').first.fill(ADDR[coin])
            page.locator('.ls-pop button').last.click()
            page.get_by_text('Connect Your Miners').wait_for()
            page.get_by_text(re.compile(r'^\s*Skip setup\s*$', re.I)).click()
            page.wait_for_selector('.ss-carousel > *', timeout=20000)
            page.wait_for_timeout(1200)

        for coin, title, store_name in (('btc', 'LoneStrike is in the Umbrel App Store', 'LoneStrike Test app store'),
                                        ('bch', 'LoneStrike Cash is in the Umbrel App Store', 'LoneStrike Labs app store')):
            app = 'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'
            print(f'{app}, just installed from the community store')
            ctx, page, errors = open_app(coin, 'community', new=True)
            try:
                check(f'{app}: no news over the setup', pop(page).count() == 0)
                through_setup(page, coin)
                check(f'{app}: after the setup, one story', pop(page).count() == 1 and stories(page) == [f'app-store-{coin}-2026-12'] and titles(page) == [], (stories(page), titles(page)))
                text = pop(page).inner_text() if pop(page).count() else ''
                check(f'{app}: its own news', title in text, text[:120])
                check(f'{app}: naming its own store', store_name in text and 'LoneStrike Cash Labs' not in text, text[:240])
                page.mouse.click(8, 8)
                page.wait_for_timeout(300)
                check(f'{app}: a tap beside the card leaves it open', pop(page).count() == 1)
                got_it(page)
                check(f'{app}: GOT IT closes it', pop(page).count() == 0)
                check(f'{app}: and the older stories count as read', page.evaluate("JSON.parse(localStorage.getItem('ls_news_seen_v1')).length") >= 6)
                check(f'{app}: no page errors', not errors, errors)
            finally:
                ctx.close()

            print(f'{app}, just installed from the Umbrel App Store')
            ctx, page, errors = open_app(coin, None, new=True)
            try:
                through_setup(page, coin)
                check(f'{app}: no news at all', pop(page).count() == 0, stories(page))
                check(f'{app}: no page errors', not errors, errors)
            finally:
                ctx.close()

            print(f'{app}, a new phone on an app that runs already')
            ctx, page, errors = open_app(coin, 'community')
            try:
                check(f'{app}: the newest story and no other', pop(page).count() == 1 and stories(page) == [NEWEST[coin]] and titles(page) == [], (stories(page), titles(page)))
                got_it(page)
                page.reload()
                page.wait_for_selector('.ss-carousel > *', timeout=20000)
                page.wait_for_timeout(1500)
                check(f'{app}: closed for good on this device', pop(page).count() == 0)
                page.locator('button', has_text='⚙').first.click()
                page.get_by_text('Settings').first.wait_for()
                page.locator('button', has_text=re.compile(r'^\s*Main\s*$', re.I)).first.click()
                page.wait_for_timeout(300)
                check(f'{app}: Settings → Main has Backup & Migrate, as the store news says',
                      page.get_by_text(re.compile('Backup & Migrate', re.I)).count() > 0)
                check(f'{app}: no page errors', not errors, errors)
            finally:
                ctx.close()

            print(f'{app}, a device that missed a few')
            ctx, page, errors = open_app(coin, None, seen=[f'app-store-{coin}-2026-12'])
            try:
                text = pop(page).inner_text() if pop(page).count() else ''
                have = titles(page)
                check(f'{app}: the newest story, the others by title', stories(page) == [NEWEST[coin]] and len(have) >= 4 and 'pulse-full-hashrate-2026-12' in have and 'ALSO NEW' in text.upper(), (stories(page), have))
                check(f'{app}: no community-store news in an App Store install', 'is in the Umbrel App Store' not in text and '33335' not in text, text[:200])
                old = page.locator('[data-ls-news-item="pulse-full-hashrate-2026-12"]')
                check(f'{app}: a title, not its text', 'Pulse shows big pools in full' in old.inner_text() and '10 PH/s' not in old.inner_text(), old.inner_text())
                old.locator('button').click()
                page.wait_for_timeout(200)
                check(f'{app}: a tap opens it', '10 PH/s' in old.inner_text())
                steam = page.locator('[data-ls-news-item^="steampunk-"]')
                if NEWEST[coin].split('-')[0] != 'steampunk':
                    steam.locator('button').click()
                    page.wait_for_timeout(400)
                    check(f'{app}: another closes it', '10 PH/s' not in old.inner_text())
                pic = steam.locator('img')
                check(f'{app}: Steampunk, with its own picture', pic.count() == 1
                      and pic.get_attribute('src').startswith('/news/steampunk' + ('-cash' if coin == 'bch' else '') + '.webp')
                      and pic.evaluate('(i) => i.complete && i.naturalWidth === 880 && Math.abs(i.clientWidth / i.clientHeight - 2) < 0.02'))
                got_it(page)
                seen = page.evaluate("JSON.parse(localStorage.getItem('ls_news_seen_v1'))")
                check(f'{app}: GOT IT closes them all, for good', pop(page).count() == 0 and {NEWEST[coin], *have} <= set(seen), seen)
                check(f'{app}: no page errors', not errors, errors)
            finally:
                ctx.close()

        # 3.9.30: the invite to join Pulse
        item = lambda page: page.locator('[data-ls-news-item="pulse-join-2026-12"]')
        join = lambda page: page.locator('[data-ls-news-action="join-pulse"]')
        joined = lambda page: page.locator('[data-ls-news-joined]')
        for coin in ('btc', 'bch'):
            app = 'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'
            print(f'{app}: the invite to join Pulse, not on Pulse yet')
            posts.clear()
            ctx, page, errors = open_app(coin, None, ns=pulse(False), seen=OLD_NEWS)
            try:
                check(f'{app}: the invite, alone, for an install that has seen the rest',
                      pop(page).count() == 1 and item(page).count() == 1 and page.locator('[data-ls-news-item]').count() == 1)
                text = item(page).inner_text() if item(page).count() else ''
                check(f'{app}: what Pulse is, and that it stays anonymous', 'Put your pool on the Pulse map' in text
                      and 'no names, no IPs' in text and 'Settings → Pulse' in text, text[:300])
                check(f'{app}: a JOIN PULSE button', join(page).count() == 1 and 'JOIN PULSE' in join(page).inner_text().upper())
                join(page).click()
                page.wait_for_timeout(500)
                check(f'{app}: joining turns broadcasting on, once', posts == ['/api/network-stats/enable'], posts)
                check(f"{app}: then it says you're on", joined(page).count() == 1 and join(page).count() == 0
                      and "YOU'RE ON PULSE" in joined(page).inner_text().upper(),
                      joined(page).inner_text() if joined(page).count() else '')
                check(f'{app}: joining leaves the news open', pop(page).count() == 1)
                check(f'{app}: no page errors', not errors, errors[:2])
            finally:
                ctx.close()

        print('the invite, already on Pulse')
        posts.clear()
        ctx, page, errors = open_app('btc', 'community', ns=pulse(True), seen=OLD_NEWS)
        try:
            check("on Pulse: says so, and no button", joined(page).count() == 1 and join(page).count() == 0)
        finally:
            ctx.close()

        print('the invite, with Pulse off in Privacy')
        ctx, page, errors = open_app('btc', None, ns=pulse(False, 'blocked'), seen=OLD_NEWS)
        try:
            text = item(page).inner_text() if item(page).count() else ''
            check('Pulse off in Privacy: no button, and why', join(page).count() == 0 and joined(page).count() == 0
                  and 'Pulse is off in Settings → Privacy' in text, text[-200:])
        finally:
            ctx.close()

        print('the invite, when joining fails')
        posts.clear()
        ctx, page, errors = open_app('btc', None, ns=pulse(False), seen=OLD_NEWS, join_status=500)
        try:
            join(page).click()
            page.wait_for_timeout(500)
            text = item(page).inner_text() if item(page).count() else ''
            check('a failed join says so and keeps the button', posts == ['/api/network-stats/enable']
                  and 'Couldn’t join Pulse from here' in text and join(page).count() == 1 and joined(page).count() == 0, text[-200:])
        finally:
            ctx.close()

        for coin in ('btc', 'bch'):
            app = 'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'
            print(f'{app}: the smallest phones')
            for size in ((320, 480), (320, 568), (667, 375)):
                ctx, page, errors = open_app(coin, None, size, seen=['x'])
                try:
                    bad, n = [], 0
                    for id_ in [None] + titles(page):
                        if id_:
                            page.locator(f'[data-ls-news-item="{id_}"] button').first.click()
                            page.wait_for_timeout(60)
                        r = page.evaluate('''() => { const b = document.querySelector('[data-ls-news-body]'), c = document.querySelector('[data-ls-news-close]').getBoundingClientRect();
                            b.scrollTop = 1e6; const last = [...b.querySelectorAll('p, a, button, h2')].filter((e) => e.offsetParent).pop().getBoundingClientRect(), box = b.getBoundingClientRect(); b.scrollTop = 0;
                            return { got: [Math.round(c.top), Math.round(c.bottom), innerHeight], end: Math.round(last.bottom), foot: Math.round(box.bottom), body: Math.round(box.height), wide: b.scrollWidth - b.clientWidth }; }''')
                        n += 1
                        if not (r['got'][0] >= 0 and r['got'][1] <= r['got'][2] and r['end'] <= r['foot'] + 1 and r['body'] >= 120 and r['wide'] <= 0):
                            bad.append((id_, r))
                    check(f'{app} at {size[0]}x{size[1]}: GOT IT on the screen with each of {n} stories, and each to its end', n >= 5 and not bad, bad[:2])
                    if args.shots:
                        page.screenshot(path=f'{args.shots}/news-{coin}-{size[0]}x{size[1]}.png')
                    got_it(page)
                    check(f'{app} at {size[0]}x{size[1]}: and it closes them', pop(page).count() == 0 and not errors, errors[:2])
                finally:
                    ctx.close()

        print('desktop')
        ctx, page, errors = open_app('btc', 'community', (1280, 860))
        try:
            box = page.locator('[data-ls-news] > div').first.bounding_box()
            check('on a desktop the card keeps its 440 px width', box and 400 <= box['width'] <= 441, box)
        finally:
            ctx.close()
        browser.close()

    if failures:
        print(f'{len(failures)} failed')
        sys.exit(1)
    print('all passed')


main()
