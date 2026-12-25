#!/usr/bin/env python3
"""The banners at the top of the dashboard (3.9.43), in a browser, on the built UI, in both apps:
miners that went offline, miners that run hot, and a block that is in trouble.

They were pinned to one spot. "2 WORKERS OFFLINE" lay over a hot miner's warning, and over the title
of the alert about a block, just when a node that has stopped answering brings both. And dismissing one
hot miner brought back the warning about another that had been dismissed before.

  - all three at once: none over another, on a phone and on a computer
  - an offline miner: its name; back online, in green, and gone by itself
  - a hot miner, dismissed: stays quiet, also when another one is dismissed; warns again after it cooled off

    python3 tests/ui/test_banners_browser.py --dist DIR --chrome PATH
    python3 tests/ui/test_banners_browser.py --dist DIR --webkit      (Safari's engine: an iPhone's)
"""
import argparse
import copy
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402  (the state every card can be drawn from)

HOST = 'banners.lonestrike.test'
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{str(detail)[:300]}]'), flush=True)
    if not ok:
        failures.append(name)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    args = ap.parse_args()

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
        for coin, size in (('btc', (390, 844)), ('bch', (390, 844)), ('btc', (1280, 800))):
            print(f'--- {"LoneStrike Cash" if coin == "bch" else "LoneStrike"} at {size[0]}x{size[1]}', flush=True)
            st = copy.deepcopy(T.state(coin, found=False))
            now = int(time.time() * 1000)
            names = ['garage', 'attic', 'shed', 'den']
            st['workers'] = [{'name': f'{st["payoutAddress"]}.{n}', 'status': 'online', 'hashrate': 1e12, 'shares': 100, 'rejected': 0, 'lastSeen': now, 'bestshare': 1e6, 'live': {'tempC': 55}} for n in names]
            who = {n: w for n, w in zip(names, st['workers'])}
            ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, service_workers='block', locale='en-US')
            keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1'}
            ctx.add_init_script('for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);' % json.dumps(keep))
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
            ctx.route('https://**', lambda r: r.abort())
            answers = {'/api/config': {'payoutAddress': st['payoutAddress'], 'ok': True}, '/api/health/detailed': T.HEALTH, '/api/ports': {'main': '3333', 'platform': 'umbrel', 'coin': coin}, '/api/state': st}
            ctx.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(answers.get(re.sub(r'^https?://[^/]+', '', r.request.url).split('?')[0], {'ok': True}))))
            page = ctx.new_page()
            errs, socks = [], []
            page.on('pageerror', lambda e: errs.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), lambda s: (socks.append(s), s.send(json.dumps({'type': 'STATE_UPDATE', 'data': st})))[0])
            page.goto(base)
            page.wait_for_selector('.ssdesk' if size[0] >= 1000 else '.ss-carousel > *', timeout=30000)
            page.wait_for_timeout(1500)

            def say(wait=900):
                socks[-1].send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))
                page.wait_for_timeout(wait)
            OFF, HOT, BLOCK = '.ls-offline-alert', '.ls-hot-alert', '.ls-block-alert'
            box = lambda sel: page.locator(sel).bounding_box() if page.locator(sel).count() else None          # noqa: E731
            text = lambda sel: re.sub(r'\s+', ' ', page.locator(sel).inner_text()) if page.locator(sel).count() else ''      # noqa: E731
            check('nothing at first', not any(page.locator(s).count() for s in (OFF, HOT, BLOCK)))

            who['garage']['live']['tempC'] = 95
            say()
            alone = box(HOT)
            check('a hot miner, by name', 'garage' in text(HOT).lower() and '95°C' in text(HOT), text(HOT))
            who['attic']['status'] = who['shed']['status'] = 'offline'
            st['blockIssues'] = [{'id': 'bi_x', 'ts': now, 'ack': False, 'kind': 'rejected', 'height': 904321, 'hash': None, 'reason': 'x', 'title': 'Block 904,321 lost the race', 'message': 'Another block at that height reached your node first.'}]
            say()
            a, b, c = box(OFF), box(HOT), box(BLOCK)
            check('two miners offline, and a block in trouble: all three can be read', a and b and c and a['y'] + a['height'] <= b['y'] and b['y'] + b['height'] <= c['y'] and c['y'] + c['height'] < size[1], (a, b, c))
            OVER = """(sels) => sels.flatMap((s) => { const e = document.querySelector(s); if (!e) return [[s, 'gone']]; const r = e.getBoundingClientRect();
              return [.2, .5, .8].flatMap((x) => [.2, .5, .8].map((y) => { const t = document.elementFromPoint(r.left + r.width * x, r.top + r.height * y); return t && (e.contains(t) || t.contains(e)) ? null : [s, x, y, t && t.outerHTML.slice(0, 90)]; })).filter(Boolean); })"""
            for _ in range(10):      # they glide to their places
                over = page.evaluate(OVER, [OFF, HOT, BLOCK])
                if not over:
                    break
                page.wait_for_timeout(300)
            check('with nothing over any of them', not over, over[:3])
            page.locator(OFF).get_by_text('WORKERS OFFLINE').click()
            page.wait_for_timeout(400)
            a, b = box(OFF), box(HOT)
            check('the list of them opens, and the others make room', a['y'] + a['height'] <= b['y'] and 'attic' in text(OFF).lower(), (a, b, text(OFF)))
            who['attic']['status'] = who['shed']['status'] = 'online'
            say()
            check('back online, in so many words', text(OFF).upper().count('BACK ONLINE') == 2, text(OFF))
            page.wait_for_timeout(6500)
            check('which goes by itself, and the hot one is back at the top', not page.locator(OFF).count() and box(HOT) and abs(box(HOT)['y'] - alone['y']) < 1, (text(OFF), box(HOT), alone))

            page.locator(HOT).get_by_text('DISMISS').click()
            page.wait_for_timeout(300)
            check('a hot miner, dismissed', not page.locator(HOT).count(), text(HOT))
            who['den']['live']['tempC'] = 97
            say()
            check('another one warns, without the first', 'den' in text(HOT).lower() and 'garage' not in text(HOT).lower(), text(HOT))
            page.locator(HOT).get_by_text('DISMISS').click()
            page.wait_for_timeout(300)
            check('dismissed, and the first stays quiet', not page.locator(HOT).count(), text(HOT))
            who['garage']['live']['tempC'] = 60
            say()
            who['garage']['live']['tempC'] = 96
            say()
            check('cooled off and hot again: it warns again', 'garage' in text(HOT).lower() and 'den' not in text(HOT).lower(), text(HOT))
            check('no errors on the page', not errs, errs[:2])
            ctx.close()
        browser.close()
    srv.shutdown()
    print('\nall passed' if not failures else f'\n{len(failures)} FAILED: ' + '; '.join(failures))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
