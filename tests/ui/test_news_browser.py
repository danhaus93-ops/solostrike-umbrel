#!/usr/bin/env python3
"""The dashboard's News pop-up in a real browser (3.9.25): the built dashboard,
served with a stand-in API, as LoneStrike and as LoneStrike Cash, installed
from the community store or the Umbrel App Store.

    python3 tests/ui/test_news_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]

What it checks:
  - a community install opens with its own app's news, naming its own store
    (LoneStrike Test, LoneStrike Labs: the Cash wording must not rename it)
  - a tap beside the card leaves it open; GOT IT closes it, and it stays
    closed after a reload
  - an App Store install (no store in /api/ports) shows none of the store news;
    every install shows the news for everyone (3.9.28: Pulse past 10 PH/s)
  - the way it gives to save history exists: Settings → Main → Backup & Migrate
  - on a desktop the card keeps its width (global.css caps every element at
    100vw with !important, which beat an inline max-width)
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
OLD_NEWS = ['app-store-btc-2026-12', 'cash-dev-ports-2026-12', 'app-store-bch-2026-12', 'pulse-full-hashrate-2026-12', 'crack-the-vault-2026-12', 'strike-gold-2026-12', 'year-review-2026-12', 'crew-pictures-2026-12', 'themes-soon-btc-2026-12', 'themes-soon-bch-2026-12']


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
    addr = 'bc1qexampleexampleexampleexampleexample0' if coin == 'btc' else 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt'
    return {'status': 'running', 'payoutAddress': addr, 'prices': {}, 'netBlocks': [], 'blocks': [],
            'network': {'height': 927011, 'difficulty': 1.48e14, 'hashrate': 1.06e21},
            'workers': [{'name': addr + '.rig1', 'status': 'online', 'hashrate': 1.2e12, 'hashrate5m': 1.2e12,
                         'shares': 10, 'rejected': 0, 'lastSeen': now - 4000, 'bestshare': 1000}],
            'hashrate': {'current': 1.2e12}, 'bestshare': 1000, **({'networkStats': ns} if ns else {})}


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

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking',
            '--disable-component-update', '--disable-sync', '--no-first-run'])

        posts = []

        def open_app(coin, store, size=(390, 844), ns=None, seen=None, join_status=200):
            st = state(coin, ns)
            ports = ({'main': '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'platform': 'umbrel', 'coin': 'btc'}
                     if coin == 'btc' else {'main': '3335', 'sv2': '33333', 'platform': 'umbrel', 'coin': 'bch'})
            if store:
                ports['store'] = store
            cfg = {'payoutAddress': st['payoutAddress'], 'privateMode': False}

            def api(r):
                path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
                if r.request.method == 'POST' and path == '/api/network-stats/enable':
                    posts.append(path)
                    return r.fulfill(status=join_status, content_type='application/json',
                                     body=json.dumps({'ok': join_status == 200}))
                body = {'/api/state': st, '/api/config': cfg, '/api/ports': ports,
                        '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}}.get(path, {})
                r.fulfill(status=200, content_type='application/json', body=json.dumps(body))

            ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]})
            ctx.add_init_script(
                "localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_api_key_v1','k');"
                "localStorage.setItem('ss_pulse_onboard_seen_v1','1');localStorage.setItem('ss_carousel_enabled_v1','true');"
                + (f"localStorage.setItem('ls_news_seen_v1', {json.dumps(json.dumps(seen))});" if seen is not None else ''))
            coin_js = f"window.__LS_COIN='{coin}';" + ("window.__LS_APP_VERSION='1.5.13';" if coin == 'bch' else '')
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=coin_js))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), lambda w: w.send(json.dumps({'type': 'STATE_UPDATE', 'data': st})))
            page.goto(base)
            # the phone's cards, or the news over the desktop layout
            page.wait_for_selector('.ss-carousel > *, [data-ls-news]', timeout=20000)
            page.wait_for_timeout(1500)
            return ctx, page, errors

        pop = lambda page: page.locator('[data-ls-news]')

        for coin, title, store_name in (('btc', 'LoneStrike is in the Umbrel App Store', 'LoneStrike Test app store'),
                                        ('bch', 'LoneStrike Cash is in the Umbrel App Store', 'LoneStrike Labs app store')):
            app = 'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'
            print(f'{app}, from the community store')
            ctx, page, errors = open_app(coin, 'community')
            try:
                check(f'{app}: the news opens over the dashboard', pop(page).count() == 1)
                text = pop(page).inner_text() if pop(page).count() else ''
                check(f'{app}: its own news', title in text, text[:120])
                check(f'{app}: naming its own store', store_name in text and 'LoneStrike Cash Labs' not in text, text[:240])
                # 3.9.28: news for every install, after the app's own
                check(f'{app}: the Pulse news too, after its own', text.find('Pulse shows big pools in full') > text.find(title) > -1,
                      text[:300])
                if coin == 'bch':
                    # 3.9.27: LoneStrike Cash Dev's SV2 port moved (1.5.15)
                    check(f'{app}: the port notice comes first: SV2 miners to 33335, V1 still 3335',
                          text.find('Stratum V2 miners: use port 33335') != -1
                          and text.find('Stratum V2 miners: use port 33335') < text.find(title)
                          and '33333' in text and '3335' in text, text[:300])
                page.mouse.click(8, 8)
                page.wait_for_timeout(300)
                check(f'{app}: a tap beside the card leaves it open', pop(page).count() == 1)
                page.get_by_role('button', name=re.compile(r'^\s*got it\s*$', re.I)).click()
                page.wait_for_timeout(300)
                check(f'{app}: GOT IT closes it', pop(page).count() == 0)
                page.reload()
                page.wait_for_selector('.ss-carousel > *', timeout=20000)
                page.wait_for_timeout(1500)
                check(f'{app}: closed for good on this device', pop(page).count() == 0)
                page.locator('button', has_text='⚙').first.click()
                page.get_by_text('Settings').first.wait_for()
                page.locator('button', has_text=re.compile(r'^\s*Main\s*$', re.I)).first.click()
                page.wait_for_timeout(300)
                check(f'{app}: Settings → Main has Backup & Migrate, as the news says',
                      page.get_by_text(re.compile('Backup & Migrate', re.I)).count() > 0)
                check(f'{app}: no page errors', not errors, errors)
            finally:
                ctx.close()

        for coin in ('btc', 'bch'):
            app = 'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'
            ctx, page, errors = open_app(coin, None)
            try:
                text = pop(page).inner_text() if pop(page).count() else ''
                check(f'{app} from the Umbrel App Store: no community-store news',
                      'is in the Umbrel App Store' not in text and '33335' not in text, text[:200])
                # 3.9.36: themes on the way, with the app's own picture
                pic = pop(page).locator('[data-ls-news-item^="themes-soon"] img')
                check(f'{app}: themes on the way, with its own picture', pic.count() == 1 and 'New themes are on the way' in text
                      and pic.get_attribute('src').startswith('/news/steampunk' + ('-cash' if coin == 'bch' else '') + '.webp')
                      and pic.evaluate('(i) => i.complete && i.naturalWidth === 880 && Math.abs(i.clientWidth / i.clientHeight - 2) < 0.02'))
                # 3.9.28: Pulse past 10 PH/s is news for every install
                check(f'{app} from the Umbrel App Store: only the news for everyone, Pulse in full',
                      pop(page).count() == 1 and 'Pulse shows big pools in full' in text, text[:200])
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
