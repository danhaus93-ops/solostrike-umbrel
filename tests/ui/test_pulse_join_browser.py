#!/usr/bin/env python3
"""Joining Pulse from the dashboard (3.9.30), in a real browser: the built
dashboard, served with a stand-in API, as LoneStrike and LoneStrike Cash.

    python3 tests/ui/test_pulse_join_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]

What it checks:
  - the Pulse card of a pool that isn't on Pulse: JOIN PULSE turns
    broadcasting on in one tap (one POST), not by opening Settings, says it's
    joining, and the card shows the network once the next state says it's on
  - with Pulse off in Privacy, JOIN PULSE can't work from here: it opens
    Settings at Privacy, and turns nothing on; if joining fails, it opens
    Settings at Pulse, where the switch is
  - a pool on Pulse has no JOIN PULSE
  - the first-run "What is Pulse?" pop-up (the Strikers list: from the desktop's
    Pulse label, which opens it on or off Pulse) offers NOT NOW and JOIN PULSE
    to a pool that isn't on Pulse: JOIN turns it on and closes the pop-up for
    good, NOT NOW closes it and turns nothing on; a pool on Pulse gets GOT IT;
    on a desktop the pop-up keeps its width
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

HOST = 'pulse.lonestrike.test'
OWN_PK = 'ab12' + 'f' * 60
PEERS = [('7f3a' + '0' * 60, 2.4e15, 'US'), ('c09e' + '1' * 60, 4.8e12, 'DE')]
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


def pulse(enabled, status='live'):
    now_s = int(time.time())
    peers = [{'pubkey': pk, 'hashrate': hr, 'workers': 2, 'bd': None, 'blocks': 0, 'version': '3.9.29', 'loc': None,
              'rf': rf, 'os': 'umbrel', 'lastSeenAgoSec': 40, 'filtered': False, 'isOwn': False,
              'firstSeen': now_s - 86400 * 30, 'lastStrike': None} for pk, hr, rf in PEERS]
    if enabled:
        peers.append({'pubkey': OWN_PK, 'hashrate': 1.2e12, 'workers': 1, 'bd': None, 'blocks': 0, 'version': '3.9.30',
                      'loc': None, 'rf': None, 'os': 'umbrel', 'lastSeenAgoSec': 5, 'filtered': False, 'isOwn': True,
                      'firstSeen': now_s - 60, 'lastStrike': None})
    health = {'status': status, 'relaysConfigured': 8, 'relaysConnected': 0 if status == 'blocked' else 8,
              'clockSkewSec': 0, 'tor': None}
    if status == 'blocked':
        health['reason'] = 'privacy'
    return {'enabled': enabled, 'pools': len(peers), 'hashrate': sum(p['hashrate'] for p in peers),
            'workers': sum(p['workers'] for p in peers), 'blocks': 0, 'versions': {'3.9.29': 2},
            'lastUpdate': int(time.time() * 1000), 'relayStatus': {}, 'peers': peers, 'benchmarks': [],
            'ownPubkey': OWN_PK, 'health': health}


def state(coin, ns):
    now = int(time.time() * 1000)
    addr = 'bc1qexampleexampleexampleexampleexample0' if coin == 'btc' else 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt'
    return {'status': 'running', 'payoutAddress': addr, 'prices': {}, 'netBlocks': [], 'blocks': [],
            'network': {'height': 927011, 'difficulty': 1.48e14, 'hashrate': 1.06e21},
            'workers': [{'name': addr + '.rig1', 'status': 'online', 'hashrate': 1.2e12, 'hashrate5m': 1.2e12,
                         'shares': 10, 'rejected': 0, 'lastSeen': now - 4000, 'bestshare': 1000}],
            'hashrate': {'current': 1.2e12}, 'bestshare': 1000, 'networkStats': ns}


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

        def open_app(coin, ns, onboard_seen=True, size=(390, 844), join_status=200):
            st = state(coin, ns)
            ports = ({'main': '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'platform': 'umbrel', 'coin': 'btc'}
                     if coin == 'btc' else {'main': '3335', 'sv2': '33333', 'platform': 'umbrel', 'coin': 'bch'})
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
                "localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_carousel_enabled_v1','true');"
                + ("localStorage.setItem('ss_pulse_onboard_seen_v1','1');" if onboard_seen else ''))
            coin_js = f"window.__LS_COIN='{coin}';" + ("window.__LS_APP_VERSION='1.5.18';" if coin == 'bch' else '')
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=coin_js))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            errors, sockets = [], []
            page.on('pageerror', lambda e: errors.append(str(e)[:200]))

            def ws(w):
                sockets.append(w)
                w.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), ws)
            page.goto(base)
            page.wait_for_selector('.ss-carousel > *, .ssdesk', timeout=20000)
            page.wait_for_timeout(1500)

            def push(ns2):
                st['networkStats'] = ns2
                for w in sockets:
                    w.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))
            return ctx, page, errors, push

        join_btn = lambda page: page.locator('[data-ls-pulse-join]')
        footer = lambda page: page.locator('[title="Tap to view all Strikers"]')
        onboard = lambda page: page.get_by_text('WHAT IS PULSE?', exact=True)
        pulse_switch = lambda page: page.locator('#pulse-on')

        for coin in ('btc', 'bch'):
            app = 'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'
            print(f'{app}: the Pulse card, not on Pulse')
            posts.clear()
            ctx, page, errors, push = open_app(coin, pulse(False))
            try:
                check(f'{app}: the card offers JOIN PULSE', join_btn(page).count() == 1
                      and 'JOIN PULSE' in join_btn(page).inner_text().upper())
                join_btn(page).click()
                page.wait_for_timeout(500)
                check(f'{app}: one tap turns broadcasting on, once', posts == ['/api/network-stats/enable'], posts)
                check(f'{app}: without opening Settings', pulse_switch(page).count() == 0)
                check(f'{app}: it says it is joining', join_btn(page).count() == 1 and 'JOINING' in join_btn(page).inner_text().upper())
                push(pulse(True))
                page.wait_for_timeout(800)
                check(f'{app}: then the card shows the network', join_btn(page).count() == 0 and footer(page).count() >= 1)
                check(f'{app}: no page errors', not errors, errors[:2])
            finally:
                ctx.close()

        print('the Pulse card, on Pulse')
        ctx, page, errors, push = open_app('btc', pulse(True))
        try:
            page.wait_for_selector('[title="Tap to view all Strikers"]', state='attached', timeout=10000)
            check('on Pulse: no JOIN PULSE', join_btn(page).count() == 0)
        finally:
            ctx.close()

        print('the Pulse card, with Pulse off in Privacy')
        posts.clear()
        ctx, page, errors, push = open_app('btc', pulse(False, 'blocked'))
        try:
            join_btn(page).click()
            page.wait_for_timeout(700)
            check('JOIN PULSE opens Settings at Privacy, and turns nothing on', posts == []
                  and page.get_by_text('Alias registry', exact=True).count() >= 1 and pulse_switch(page).count() == 0, posts)
        finally:
            ctx.close()

        print('the Pulse card, when joining fails')
        posts.clear()
        ctx, page, errors, push = open_app('btc', pulse(False), join_status=500)
        try:
            join_btn(page).click()
            page.wait_for_timeout(700)
            check('a failed join opens Settings at Pulse, where the switch is', posts == ['/api/network-stats/enable']
                  and pulse_switch(page).count() == 1 and pulse_switch(page).is_visible(), posts)
        finally:
            ctx.close()

        # the desktop's Pulse label opens the Strikers list, on Pulse or not
        desk_open = lambda page: page.locator('span.tap-open[title="Tap to see Strikers"]').first.dispatch_event('click')

        print('the first-run "What is Pulse?" pop-up')
        posts.clear()
        ctx, page, errors, push = open_app('btc', pulse(False), onboard_seen=False, size=(1280, 860))
        try:
            desk_open(page)
            page.wait_for_timeout(600)
            check('it opens with the Strikers list', onboard(page).count() == 1)
            join = page.locator('[data-ls-onboard="join"]')
            not_now = page.locator('[data-ls-onboard="not-now"]')
            check('a pool not on Pulse gets NOT NOW and JOIN PULSE', join.count() == 1 and not_now.count() == 1
                  and 'JOIN PULSE' in join.inner_text().upper() and page.get_by_text('GOT IT', exact=True).count() == 0)
            # it ran the width of the screen on a desktop (global.css beat its max-width)
            w = onboard(page).locator('xpath=..').bounding_box()
            check('the pop-up keeps its 380 px width on a desktop', w and 360 <= w['width'] <= 381, w)
            join.click()
            page.wait_for_timeout(600)
            check('JOIN turns broadcasting on, once', posts == ['/api/network-stats/enable'], posts)
            check('and closes the pop-up for good', onboard(page).count() == 0
                  and page.evaluate("localStorage.getItem('ss_pulse_onboard_seen_v1')") == '1')
        finally:
            ctx.close()

        posts.clear()
        ctx, page, errors, push = open_app('btc', pulse(False), onboard_seen=False, size=(1280, 860))
        try:
            desk_open(page)
            page.wait_for_timeout(600)
            page.locator('[data-ls-onboard="not-now"]').click()
            page.wait_for_timeout(400)
            check('NOT NOW closes it and turns nothing on', onboard(page).count() == 0 and posts == []
                  and page.evaluate("localStorage.getItem('ss_pulse_onboard_seen_v1')") == '1', posts)
        finally:
            ctx.close()

        ctx, page, errors, push = open_app('btc', pulse(True), onboard_seen=False)
        try:
            footer(page).first.click()
            page.wait_for_timeout(600)
            check('a pool on Pulse gets GOT IT alone', onboard(page).count() == 1
                  and page.get_by_text('GOT IT', exact=True).count() == 1 and page.locator('[data-ls-onboard]').count() == 0)
            page.get_by_text('GOT IT', exact=True).click()
            page.wait_for_timeout(400)
            check('GOT IT closes it', onboard(page).count() == 0)
            check('no page errors', not errors, errors[:2])
        finally:
            ctx.close()
        browser.close()

    if failures:
        print(f'{len(failures)} failed')
        sys.exit(1)
    print('all passed')


main()
