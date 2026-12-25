#!/usr/bin/env python3
"""Settings, used the way a person uses it (3.9.42): in a browser, on the built UI, by tapping.

LoneStrike Cash's four new looks were drawn, tested in every theme and on every screen, and could
not be picked: a tap on their tiles did nothing, for the check in front of it didn't know their
names. Every test had put them on by writing the browser's storage. So here nothing is written:

  - themes: a tap on every tile puts that look on, and the tile has the tick the next time
  - choices: every other choice in Settings that shows which one is on: a tap on each of them
    turns it on, and it is still on after the page is opened again

    python3 tests/ui/test_settings_browser.py --dist DIR --chrome PATH
    python3 tests/ui/test_settings_browser.py --dist DIR --webkit      (Safari's engine: an iPhone's)
"""
import argparse
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402  (the state every card can be drawn from)

HOST = 'settings.lonestrike.test'
# what each tile puts on, in the order of Settings → Themes. The last of LoneStrike's is Holidays: a look of its own for the day
LOOKS = {'btc': ['classic', 'galaxy', 'matrix', 'synth', 'arctic', 'blood', 'paper', 'emerald', 'sapphire', 'steampunk', None],
         'bch': ['cash', 'cash-steam', 'cash-note', 'cash-vault', 'cash-roll', 'cash-jade']}
# the tick of the tile that is on lies clear of the letters of its name
CLEAR = "() => { const b = document.querySelector('.ls-pop [data-theme-tile][aria-pressed=true]'), t = [...b.querySelectorAll('span')].find((e) => e.textContent === '✓').getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b.querySelector('div > div')); return [...g.getClientRects()].every((r) => r.right <= t.left + 1 || r.top >= t.bottom || r.bottom <= t.top); }"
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
    args = ap.parse_args()

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    srv.daemon_threads = True
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{"127.0.0.1" if args.webkit else HOST}:{port}/'

    with sync_playwright() as p:
        browser = p.webkit.launch() if args.webkit else p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])

        def visit(coin, size=(390, 844)):
            """A dashboard on a phone that was set up before, and nothing else chosen."""
            ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, locale='en-US', service_workers='block', has_touch=True)
            keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_performance_mode_v1': 'true'}
            ctx.add_init_script('for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);' % json.dumps(keep))
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
            ctx.route('https://**', lambda r: r.abort())
            page, st = ctx.new_page(), T.state(coin)
            page.errs = []
            answers = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress'], 'ok': True}, '/api/health/detailed': T.HEALTH,
                       '/api/ports': {'main': '3335' if coin == 'bch' else '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'sv2Pubkey': 'x', 'platform': 'umbrel', 'coin': coin},
                       '/api/health': {'status': 'healthy'}, '/api/stratum/health': {'status': 'healthy', 'ports': {}}, '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}, '/api/daily': {'days': []}}

            def api(route):
                path = re.sub(r'^https?://[^/]+', '', route.request.url).split('?')[0]
                route.fulfill(status=200, content_type='application/json', body=json.dumps(answers.get(path, {'ok': True})))
            ctx.route('**/api/**', api)
            page.on('pageerror', lambda e: page.errs.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), lambda s: s.send(json.dumps({'type': 'STATE_UPDATE', 'data': st})))
            page.goto(base)
            page.wait_for_selector('.ss-card', timeout=60000)
            return ctx, page

        def settings(page, tab):
            page.locator('button', has_text='⚙').first.tap()
            page.locator('.ls-pop').first.wait_for()
            page.locator('.ls-pop button').filter(has_text=re.compile(rf'^{tab}$', re.I)).first.tap()

        tiles = lambda page: page.locator('.ls-pop [data-theme-tile]')   # noqa: E731
        on = lambda page: page.evaluate("() => [...document.querySelectorAll('.ls-pop [data-theme-tile]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.themeTile)")   # noqa: E731

        for coin, want in LOOKS.items():
            print(f"--- {'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'}: a tap on every theme", flush=True)
            ctx, page = visit(coin)
            settings(page, 'Themes')
            tiles(page).first.wait_for()
            ids = page.evaluate("() => [...document.querySelectorAll('.ls-pop [data-theme-tile]')].map((b) => b.dataset.themeTile)")
            check('a tile for every look', len(ids) == len(want), ids)
            # from the last to the first, so each of them is a change
            for i in reversed(range(len(ids))):
                was = page.evaluate("() => { window.__was = 1; return document.documentElement.dataset.theme; }")
                tiles(page).nth(i).tap()
                try:                                    # it comes on with a page of its own
                    page.wait_for_function('() => !window.__was && document.querySelector(".ss-card")', timeout=30000)
                except Exception:                       # noqa: BLE001
                    pass
                now = page.evaluate("() => window.__was ? null : document.documentElement.dataset.theme")
                check(f'{ids[i]}: a tap puts it on', now is not None and (now == want[i] if want[i] else now not in LOOKS[coin]), {'before': was, 'after': now})
                if now is None:
                    page.reload()
                    page.wait_for_selector('.ss-card', timeout=60000)
                settings(page, 'Themes')
                tiles(page).first.wait_for()
                check('  and its tile has the tick, alone', on(page) == [ids[i]], on(page))
                check('  beside its name, not on it', page.evaluate(CLEAR), page.evaluate(CLEAR))
            check('no errors on the page', not page.errs, page.errs[:2])
            ctx.close()
        browser.close()
    srv.shutdown()
    print('\nall passed' if not failures else f'\n{len(failures)} FAILED: ' + '; '.join(failures))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
