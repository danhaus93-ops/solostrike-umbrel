#!/usr/bin/env python3
"""The Strike Force card fits its slot on wide screens (3.9.30), in a real
browser: the dashboard built once, against a stand-in API with a rental
running, in Chrome.

    python3 tests/ui/test_strike_force_fit_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]

What it checks:
  - on laptop screens (1280x720, 1366x768) the card fits its slot with no
    scrolling: Top Strikes moves under the chart, all three of its rows and
    the whole ledger show. It used to run past the slot, Top Strikes cut off.
  - on bigger screens (1440x900, 1920x1080) Top Strikes stays under the
    ledger, the card still fits, and the chart takes the slot's full height
    (it stopped at the ledger's, leaving the slot's bottom empty)
  - on a phone, Top Strikes still follows the ledger, as before
"""
import argparse
import functools
import http.server
import json
import random
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

HOST = 'sffit.lonestrike.test'
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


def state():
    now = int(time.time() * 1000)
    addr = 'bc1qexampleexampleexampleexampleexample0'
    g = random.Random(5)
    sdiffs = [round(1.25e6 / max(g.random(), 2e-6)) for _ in range(300)]
    rental_hr, secs = 1.05e15, 2.6 * 3600
    workers = [{'name': f'{addr}.rig{i}', 'status': 'online', 'hashrate': 4.8e12, 'hashrate5m': 4.8e12,
                'hashrate1h': 4.8e12, 'shares': 1000, 'rejected': 0, 'lastSeen': now - 4000,
                'bestshare': 2.4e8, 'minerType': 'NerdQAxe++'} for i in range(4)]
    workers.append({'name': f'{addr}.braiins', 'status': 'online', 'hashrate': rental_hr, 'hashrate5m': rental_hr,
                    'hashrate1h': rental_hr, 'lastSeen': now - 1500, 'minerType': 'Braiins Rental',
                    'shareEvents': {'port': 4334, 'protocol': 'sv1', 'accepted': 1834, 'rejected': 3, 'stale': 1,
                                    'firstSeen': now - secs * 1000, 'bestSinceReset': max(sdiffs),
                                    'bestSdiff': max(sdiffs), 'sdiffSum': rental_hr * secs / 4294967296,
                                    'recentSdiffs': sdiffs}})
    hist = [{'ts': now - (90 - i) * 60000, 'hr': rental_hr} for i in range(90)]
    return {'status': 'running', 'payoutAddress': addr,
            'network': {'height': 952311, 'difficulty': 1.48e14, 'hashrate': 1.06e21},
            'prices': {}, 'netBlocks': [], 'blocks': [], 'workers': workers,
            'hashrate': {'current': rental_hr + 19.2e12, 'peak': 1.09e15, 'history': hist},
            'zmq': {'enabled': True, 'connected': True}, 'bestshare': 2.4e8, 'blockReward': {'totalBtc': 3.1562},
            'shares': {'accepted': 3000, 'acceptedCount': 3000, 'rejected': 2, 'rejectedCount': 2, 'sps1m': 0.42,
                       'spsHistory': [{'ts': now - (59 - i) * 60000, 'sps': 0.42} for i in range(60)]}}


MEASURE = """() => {
  const s = document.querySelector('.cs-slot') || document.querySelector('.cs-card').parentElement;
  const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return {t: b.top, b: b.bottom, l: b.left, r: b.right}; };
  const card = document.querySelector('.cs-card');
  const odds = card.querySelectorAll('.cs-ledger .sf-odds');
  return {
    slot: box(s), scrollH: s.scrollHeight, clientH: s.clientHeight,
    hist: box(card.querySelector('.cs-hist')), ledger: box(card.querySelector('.cs-ledger')),
    ev: box(odds[odds.length - 1]), wrap: box(card.querySelector('.sf-topwrap')),
    rows: [...card.querySelectorAll('.sf-row')].map(box),
    wrapParent: (card.querySelector('.sf-topwrap') || {}).parentElement === card,
    afterLedger: !!card.querySelector('.cs-ledger + .sf-topwrap'),
  };
}"""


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

        def open_app(w, h):
            st = state()

            def api(r):
                path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
                body = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress']},
                        '/api/ports': {'main': '3333', 'nicehash': '4334', 'sv2': '3336', 'platform': 'umbrel', 'coin': 'btc'},
                        '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': 'btc'}}.get(path, {})
                r.fulfill(status=200, content_type='application/json', body=json.dumps(body))
            ctx = browser.new_context(viewport={'width': w, 'height': h})
            ctx.add_init_script(
                "localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_api_key_v1','k');"
                "localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_pulse_onboard_seen_v1','1');")
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body="window.__LS_COIN='btc';"))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), lambda ws: ws.send(json.dumps({'type': 'STATE_UPDATE', 'data': st})))
            page.goto(base)
            page.wait_for_selector('.cs-card .sf-row', state='attached', timeout=20000)
            page.wait_for_timeout(1200)
            return ctx, page, errors

        for (w, h, short) in ((1280, 720, True), (1366, 768, True), (1440, 900, False), (1920, 1080, False)):
            print(f'{w}x{h}')
            ctx, page, errors = open_app(w, h)
            try:
                m = page.evaluate(MEASURE)
                slot = m['slot']
                check(f'{w}x{h}: the card fits its slot, no scrolling', m['scrollH'] <= m['clientH'] + 1, (m['scrollH'], m['clientH']))
                check(f'{w}x{h}: all three Top Strikes show', len(m['rows']) == 3
                      and all(r['b'] <= slot['b'] + 0.5 for r in m['rows']), (m['rows'], slot))
                check(f'{w}x{h}: the whole ledger shows', m['ev']['b'] <= slot['b'] + 0.5, (m['ev'], slot))
                hist, led, wrap = m['hist'], m['ledger'], m['wrap']
                if short:
                    check(f'{w}x{h}: Top Strikes under the chart', abs(wrap['l'] - hist['l']) < 2 and wrap['t'] >= hist['b'] - 1
                          and wrap['r'] <= led['l'], (wrap, hist, led))
                else:
                    check(f'{w}x{h}: Top Strikes under the ledger', abs(wrap['l'] - led['l']) < 2 and wrap['t'] >= m['ev']['b'] - 1,
                          (wrap, led))
                    check(f'{w}x{h}: the chart takes the slot\'s height', slot['b'] - hist['b'] < 30, (hist, slot))
                check(f'{w}x{h}: no page errors', not errors, errors[:2])
            finally:
                ctx.close()

        print('phone')
        ctx, page, errors = open_app(390, 844)
        try:
            m = page.evaluate(MEASURE)
            check('phone: Top Strikes follows the ledger', m['wrapParent'] and m['afterLedger']
                  and m['wrap']['t'] >= m['ev']['b'] - 1 and abs(m['wrap']['l'] - m['ledger']['l']) < 2, (m['wrap'], m['ev']))
            check('phone: its three rows', len(m['rows']) == 3)
            check('phone: no page errors', not errors, errors[:2])
        finally:
            ctx.close()
        browser.close()

    if failures:
        print(f'{len(failures)} failed')
        sys.exit(1)
    print('all passed')


main()
