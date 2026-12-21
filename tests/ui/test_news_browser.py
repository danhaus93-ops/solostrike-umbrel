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


def state(coin):
    now = int(time.time() * 1000)
    addr = 'bc1qexampleexampleexampleexampleexample0' if coin == 'btc' else 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt'
    return {'status': 'running', 'payoutAddress': addr, 'prices': {}, 'netBlocks': [], 'blocks': [],
            'network': {'height': 927011, 'difficulty': 1.48e14, 'hashrate': 1.06e21},
            'workers': [{'name': addr + '.rig1', 'status': 'online', 'hashrate': 1.2e12, 'hashrate5m': 1.2e12,
                         'shares': 10, 'rejected': 0, 'lastSeen': now - 4000, 'bestshare': 1000}],
            'hashrate': {'current': 1.2e12}, 'bestshare': 1000}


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

        def open_app(coin, store, size=(390, 844)):
            st = state(coin)
            ports = ({'main': '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'platform': 'umbrel', 'coin': 'btc'}
                     if coin == 'btc' else {'main': '3335', 'sv2': '33333', 'platform': 'umbrel', 'coin': 'bch'})
            if store:
                ports['store'] = store
            cfg = {'payoutAddress': st['payoutAddress'], 'privateMode': False}

            def api(r):
                path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
                body = {'/api/state': st, '/api/config': cfg, '/api/ports': ports,
                        '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}}.get(path, {})
                r.fulfill(status=200, content_type='application/json', body=json.dumps(body))

            ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]})
            ctx.add_init_script(
                "localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_api_key_v1','k');"
                "localStorage.setItem('ss_pulse_onboard_seen_v1','1');localStorage.setItem('ss_carousel_enabled_v1','true');")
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
                # 3.9.28: Pulse past 10 PH/s is news for every install
                check(f'{app} from the Umbrel App Store: only the news for everyone, Pulse in full',
                      pop(page).count() == 1 and 'Pulse shows big pools in full' in text, text[:200])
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
