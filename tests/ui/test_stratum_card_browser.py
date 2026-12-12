#!/usr/bin/env python3
"""The Stratum card in a real browser (3.8.6).

    cd danhaus93-solostrike/ui && npm ci && npx vite build --outDir /tmp/ls-ui-dist
    pip install playwright
    python3 tests/ui/test_stratum_card_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]

Serves the built dashboard and answers its API calls: the official install's
ports, an SV2 key, and port checks the way the API reports them. The page is
opened as http://btc.lonestrike.test, a name Chrome maps to 127.0.0.1 but does
not treat as secure, so copies take the plain-http path most Umbrel users get.

Checks:
  * every working port's button shows a green dot, not the red ✕ of 3.8.5;
  * a port the API reports down shows ✕ and a degraded one shows ◐;
  * the SV2 key is shown whole, not cut off;
  * tapping the SV2 port copies host:port/key, and its COPY copies the whole
    key (both read back from a secure page);
  * a refused copy doesn't say COPIED and opens the key in a box instead.

And the Strike Force card (3.8.8): it shows for a rental on the V1 rental
port and, since 3.8.8, for one on Stratum V2 (a rental worker name or 1 PH/s
or more), but never for a home miner on either protocol.

And the header's ZMQ badge (3.8.9): one text per state the API reports.
"""
import argparse
import functools
import http.server
import json
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

KEY = '9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs'
HOST = 'btc.lonestrike.test'
PORTS = {'main': '32222', 'hobby': '32223', 'tls': '32224', 'nicehash': '32225', 'sv2': '32227', 'sv2Pubkey': KEY}
ALL = ('32222', '32223', '32224', '32225', '32227')
HEALTH = {'lastCheckAt': 1, 'ports': {p: {'status': 'healthy', 'latencyMs': 3, 'error': None} for p in ALL}}
API = {
    '/api/ports': PORTS,
    '/api/stratum-health': HEALTH,
    '/api/state': {'status': 'running'},
    '/api/config': {'payoutAddress': 'bc1qexampleexampleexampleexampleexample0'},
}
# This browser has paired and finished setup, so the dashboard itself shows.
INIT = ("localStorage.setItem('ss_wizard_completed_v1','true');"
        "localStorage.setItem('ss_lang_v1','en');localStorage.setItem('ss_api_key_v1','test-key');")

failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


def run(fn):
    try:
        fn()
    except Exception as e:  # a missing element ends that section, not the run
        check(fn.__name__ + ' ran to the end', False, str(e).splitlines()[0][:140])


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

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking',
            '--disable-component-update', '--disable-sync', '--no-first-run'])
        ctx = browser.new_context(viewport={'width': 390, 'height': 844})
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=f'http://127.0.0.1:{port}')
        ctx.add_init_script(INIT)

        def route(r):
            path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
            r.fulfill(status=200, content_type='application/json', body=json.dumps(API.get(path, {})))
        ctx.route('**/api/**', route)
        ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())

        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:160]))
        reader = ctx.new_page()
        reader.goto(f'http://127.0.0.1:{port}/manifest.webmanifest')

        def clipboard():
            return reader.evaluate('navigator.clipboard.readText()')

        def chip(port_no):
            return page.locator('button', has_text='tap to copy').filter(has_text=port_no).first

        def open_card():
            page.goto(f'http://{HOST}:{port}/')
            page.get_by_text('Stratum Connection').first.scroll_into_view_if_needed()
            page.wait_for_function("document.querySelectorAll('button').length > 0 && "
                                   "[...document.querySelectorAll('button')].filter(b => /tap to copy/.test(b.textContent)).length >= 4")

        open_card()
        check('the page is a plain-http (not secure) page', page.evaluate('window.isSecureContext') is False)

        def port_lights():
            chips = page.locator('button', has_text='tap to copy')
            texts = [t.strip() for t in chips.all_text_contents()]
            check('four port buttons', len(texts) == 4, texts)
            check('every working port shows a green dot', texts and all('●' in t and '✕' not in t for t in texts), texts)
        print('port lights')
        run(port_lights)

        def down_and_degraded():
            HEALTH['ports']['32223'] = {'status': 'down', 'latencyMs': 4000, 'error': 'ECONNREFUSED'}
            HEALTH['ports']['32224'] = {'status': 'degraded', 'latencyMs': 12, 'error': 'unexpected_response'}
            open_card()
            check('a port that is down shows the red ✕', '✕' in chip('32223').text_content(), chip('32223').text_content())
            check('a degraded port shows ◐', '◐' in chip('32224').text_content(), chip('32224').text_content())
            check('the others stay green', '●' in chip('32222').text_content() and '●' in chip('32227').text_content())
            HEALTH['ports']['32223'] = HEALTH['ports']['32224'] = {'status': 'healthy', 'latencyMs': 3, 'error': None}
            open_card()
        print('a port that is down')
        run(down_and_degraded)

        def full_key():
            k = page.locator('.ls-sv2-key')
            check('the SV2 key is shown whole', k.text_content() == KEY, k.text_content())
            cut = k.evaluate('e => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === "ellipsis"')
            check('nothing is cut off', cut is False)
        print('the SV2 key')
        run(full_key)

        def copies():
            c = chip('32227')
            c.click()
            check('the SV2 port button says COPIED', '✓ COPIED' in page.locator('button', has_text='32227').first.text_content())
            check('tapping the SV2 port copies host:port/key', clipboard() == f'stratum2+tcp://umbrel.local:32227/{KEY}', clipboard())
            b = page.locator('.ls-sv2-key').locator('xpath=following-sibling::button[1]')
            b.click()
            check('the key COPY says COPIED', b.text_content() == '✓ COPIED', b.text_content())
            check('the key COPY copies the whole key', clipboard() == KEY, clipboard())
        print('copy over plain http')
        run(copies)

        def refused():
            page.wait_for_timeout(2200)  # the COPIED flash is over
            dialogs = []

            def on_dialog(d):
                dialogs.append((d.type, d.default_value))
                d.dismiss()
            page.on('dialog', on_dialog)
            page.evaluate('document.execCommand = () => false')
            b = page.locator('.ls-sv2-key').locator('xpath=following-sibling::button[1]')
            b.click()
            page.wait_for_timeout(300)
            check("a refused copy doesn't say COPIED", b.text_content() == 'COPY', b.text_content())
            check('the whole key opens in a box to copy by hand', dialogs == [('prompt', KEY)], dialogs)
        print('a refused copy')
        run(refused)

        def strike_force():
            now = int(time.time() * 1000)

            def worker(name, hashrate, port_no, protocol):
                return {'name': name, 'status': 'online', 'hashrate': hashrate, 'shares': 40, 'rejected': 0,
                        'shareEvents': {'port': port_no, 'protocol': protocol, 'accepted': 40, 'rejected': 0,
                                        'stale': 0, 'bestSinceReset': 61000, 'recentSdiffs': [52000, 61000],
                                        'sdiffSum': 40 * 11642, 'firstSeen': now - 600000, 'lastShareAt': now}}
            bitaxe = worker('bc1qexample.bitaxe', 1.3e12, 3336, 'sv2')     # Gavin's SV2 Bitaxe
            s21 = worker('bc1qexample.s21', 270e12, 3333, 'sv1')           # a big home miner on V1

            def cards(*workers):
                API['/api/state'] = {'status': 'running', 'network': {'difficulty': 145.09e12, 'height': 979726},
                                     'workers': list(workers)}
                page.goto(f'http://{HOST}:{port}/')
                page.get_by_text('Stratum Connection').first.wait_for()
                page.wait_for_timeout(2500)  # the state has loaded and the card list has settled
                return page.locator('.cs-title', has_text='Strike Force').count()

            n = cards(bitaxe, s21, worker('bc1qexample.nh', 500e12, 4334, 'sv1'))
            check('a V1 rental on the rental port shows the Strike Force card', n == 1, n)
            n = cards(bitaxe, s21, worker('bc1qexample.braiins', 0, 3336, 'sv2'))
            check('an SV2 rental named .braiins shows the card', n == 1, n)
            n = cards(bitaxe, s21, worker('bc1qexample.x', 2e15, 3336, 'sv2'))
            check('an SV2 rental at 2 PH/s shows the card', n == 1, n)
            n = cards(bitaxe, s21)
            check('home miners on SV2 and V1 show no Strike Force card', n == 0, n)
            API['/api/state'] = {'status': 'running'}
        print('the Strike Force card')
        run(strike_force)

        def zmq_badge():
            now = int(time.time() * 1000)
            base = {'enabled': True, 'endpoint': 'tcp://10.21.21.8:28334', 'connectedAt': now - 600000,
                    'lastBlockHeardAt': None, 'error': None}
            for status, extra, want in [
                ('live', {'lastBlockHeardAt': now - 180000}, 'ZMQ'),
                ('waiting', {}, 'ZMQ WAITING'),
                ('missed', {'missedHeight': 979728}, 'ZMQ MISSED'),
                ('error', {'enabled': False, 'error': 'EADDRNOTAVAIL'}, 'ZMQ ERROR'),
                ('off', {'enabled': False, 'endpoint': None}, 'ZMQ OFF'),
            ]:
                API['/api/state'] = {'status': 'running', 'zmq': {**base, **extra, 'status': status}}
                page.goto(f'http://{HOST}:{port}/')
                badge = page.locator('.ls-zmq-badge').first
                badge.wait_for()
                text = badge.text_content().strip()
                check(f'the header badge says {want} when ZMQ is {status}', text == want, text)
            API['/api/state'] = {'status': 'running'}
        print('the ZMQ badge')
        run(zmq_badge)

        check('no page errors', not errors, errors)
        browser.close()
    srv.shutdown()
    print(f'\n{"FAILED: " + ", ".join(failures) if failures else "all checks passed"}')
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
