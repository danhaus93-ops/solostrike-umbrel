#!/usr/bin/env python3
"""The first visit (3.9.43), in a browser, on the built UI, with a server that answers the way the
real one does on an Umbrel: nothing without the key, and the key only for the app password.

Until 3.9.42 the setup came up before the app had asked for that password. On a new install its
address step ended in "unauthorized", with no way on but a small "Skip setup"; and a second phone
of a pool that had long been set up was asked to set it up again, every time it was opened. No
test had ever seen it: they all begin with a browser that knows the key.

  - a new install: the app password first; then the setup, whose address is taken; the SV2 address on its
    page about miners, though the pool makes that key only once it has a payout address; then the dashboard
  - another phone: the app password, and the dashboard with the newest story of the news, once (a new
    install gets none); the same when it is opened again, without the news; and there
    the two "⬇ CSV" buttons, which used to save {"error":"unauthorized"} (3.9.43)
  - an update that is still starting the pool: the loading screen, never "set your payout address"
  - a key that is no longer good: the app password again

    python3 tests/ui/test_first_visit_browser.py --dist DIR --chrome PATH
    python3 tests/ui/test_first_visit_browser.py --dist DIR --webkit      (Safari's engine: an iPhone's)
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
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402  (the state every card can be drawn from)

HOST = 'visit.lonestrike.test'
PASSWORD, KEY = 'the-app-password-umbrelos-shows', 'ab' * 32
SV2_KEY = '9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs'
ADDR = {'btc': 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 'bch': 'bitcoincash:qpm2qsznhks23z7629mms6s7cwef74vcwvy22gdx6a'}
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{str(detail)[:300]}]'), flush=True)
    if not ok:
        failures.append(name)


class Pool:
    """What the API knows, and what it was asked."""
    def __init__(self, coin, address=None, up=True):
        self.coin, self.address, self.up, self.key, self.setup, self.refused, self.asked = coin, address, up, KEY, [], [], 0

    def answer(self, method, path, key, body):
        if not self.up:
            return 502, None
        if path == '/api/auth/claim':
            return 403, {'error': 'use-app-password'}
        if path == '/api/auth/mode':
            return 200, {'mode': 'password', 'platform': 'umbrel', 'coin': self.coin}
        if path == '/api/auth/login':
            return (200, {'key': self.key}) if (body or {}).get('password') == PASSWORD else (401, {'error': 'wrong-password'})
        if path == '/api/ports':
            # the App Store's, which are not the ones the dashboard has until it has asked
            ports = {'main': '3383' if self.coin == 'bch' else '32222', 'hobby': '32223', 'tls': '32224', 'nicehash': '32225', 'sv2': '33333' if self.coin == 'bch' else '32227', 'platform': 'umbrel', 'coin': self.coin}
            # and the SV2 key a little after the pool has first started, with its payout address
            self.asked += bool(self.address)
            return 200, {**ports, 'sv2Pubkey': SV2_KEY} if self.asked > 1 else ports
        if path == '/api/health':
            return 200, {'ok': True}
        if key != self.key:
            self.refused.append(path)
            return 401, {'error': 'unauthorized', 'hint': 'X-Api-Key required'}
        if path.startswith('/api/export/'):
            return 200, 'name,shares\nbitaxe-1,1234\n'
        if path == '/api/setup':
            self.address = (body or {}).get('payoutAddress')
            self.setup.append(self.address)
            return 200, {'ok': True}
        if path == '/api/state':
            st = T.state(self.coin)
            st.pop('payoutAddress', None)
            old = int((time.time() - 9 * 86400) * 1000)      # a block of last week: there is something to save, and no party
            st['blocks'] = [{'height': 904321, 'hash': '0' * 19 + 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60', 'ts': old, 'timestamp': old, 'finder': 'bitaxe-1', 'reward': 3.13}] if self.address else []
            return 200, {**st, 'hasAddress': bool(self.address)}
        if path == '/api/config':
            return 200, {'payoutAddress': self.address, 'hasAddress': bool(self.address)}
        return 200, T.HEALTH if path == '/api/health/detailed' else {'ok': True}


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

        def phone(pool, keep=None):
            """a browser that was never here, or one with what `keep` says"""
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, locale='en-US', service_workers='block', has_touch=True, accept_downloads=True)
            if keep:
                ctx.add_init_script('for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);' % json.dumps(keep))
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{pool.coin}';"))
            ctx.route('https://**', lambda r: r.abort())

            def api(route):
                q = route.request
                try:
                    body = json.loads(q.post_data or '{}')
                except ValueError:
                    body = {}
                code, j = pool.answer(q.method, re.sub(r'^https?://[^/]+', '', q.url).split('?')[0], q.headers.get('x-api-key', ''), body)
                if isinstance(j, str):
                    return route.fulfill(status=code, content_type='text/csv', headers={'Content-Disposition': 'attachment; filename="x.csv"'}, body=j)
                route.fulfill(status=code, content_type='application/json' if j is not None else 'text/html', body=json.dumps(j) if j is not None else '<h1>502 Bad Gateway</h1>')
            ctx.route('**/api/**', api)
            page = ctx.new_page()
            page.errs = []
            page.on('pageerror', lambda e: page.errs.append(str(e)[:200]))

            def ws(s):                           # says nothing to a browser without the key
                if pool.up and pool.address and KEY in s.url and pool.key == KEY:
                    s.send(json.dumps({'type': 'CONFIG', 'data': {'payoutAddress': pool.address}}))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), ws)
            page.goto(base)
            return ctx, page

        said = lambda page: page.evaluate('() => document.body.innerText.replace(/\\s+/g, " ")')   # noqa: E731
        PASS, TONGUE, FORM = 'input[type=password]', 'Choose your language', re.compile('payout address to begin mining', re.I)

        def tap(page, name):
            page.locator('button').filter(has_text=re.compile(name, re.I)).last.tap()

        def dashboard(page):
            try:
                page.wait_for_selector('.ss-card', timeout=30000)
            except Exception:                    # noqa: BLE001
                return False
            return page.get_by_text(TONGUE).count() == 0 and page.locator(PASS).count() == 0

        for coin in ('btc', 'bch'):
            name = 'LoneStrike Cash' if coin == 'bch' else 'LoneStrike'
            print(f'--- {name}: a new install', flush=True)
            pool = Pool(coin)
            ctx, page = phone(pool)
            page.wait_for_selector(PASS, timeout=30000)
            page.wait_for_timeout(1200)
            check('the app password comes first, and no setup before it', page.get_by_text(TONGUE).count() == 0 and page.locator(PASS).count() == 1, said(page)[:200])
            page.locator(PASS).fill('not it')
            page.keyboard.press('Enter')
            page.wait_for_timeout(900)
            check('a wrong one is told', "didn't work" in said(page), said(page)[:300])
            page.locator(PASS).fill(PASSWORD)
            page.keyboard.press('Enter')
            page.get_by_text(TONGUE).wait_for(timeout=30000)
            check('then the setup', True)
            tap(page, 'continue')
            tap(page, 'get started')
            page.wait_for_timeout(400)
            check('each step from its top', page.evaluate("() => document.querySelector('.ls-pop').getBoundingClientRect().top") > 40)
            page.locator('.ls-pop input').first.fill(ADDR[coin])
            pool.refused.clear()
            tap(page, 'continue')
            page.wait_for_timeout(1500)
            check('which takes the payout address', pool.setup == [ADDR[coin]] and 'unauthorized' not in said(page).lower() and not pool.refused, (pool.setup, pool.refused, said(page)[:200]))
            try:
                page.get_by_text(SV2_KEY).first.wait_for(timeout=15000)
            except Exception:                    # noqa: BLE001  (the check below says it)
                pass
            check('and shows the SV2 address as soon as the pool has made its key', f'stratum2+tcp://umbrel.local:{"33333" if coin == "bch" else "32227"}/{SV2_KEY}' in said(page), said(page)[:400])
            # 3.9.62: umbrel.local is a name many miners can't find; the address can be typed here
            note, host = page.locator('[data-wiz-host-note]'), page.locator('[data-wiz-host]')
            check('it says that many miners can’t find umbrel.local', note.count() == 1 and 'umbrel.local' in note.inner_text() and '192.168.1.50' in note.inner_text(), note.all_inner_texts())
            host.fill('192.168.1.77')
            page.wait_for_timeout(300)
            check('an address typed there is in every one shown, and the warning is gone', 'umbrel.local' not in said(page) and note.count() == 0
                  and all(f'://192.168.1.77:{p}' in said(page) for p in (('3383', '33333') if coin == 'bch' else ('32222', '32223', '32225', '32227'))), said(page)[:500])
            check('and the Stratum card has it from then on', page.evaluate("() => localStorage.getItem('ss_stratum_host_v1')") == '192.168.1.77')
            # 3.9.73: the first tester on StartOS pasted his server's address as he had it, and "those qr codes kind of messed up"
            for paste, want in (('https://192.168.1.78:62934/', '192.168.1.78'), ('http://umbrel.local', 'umbrel.local'), ('192.168.1.79:3333', '192.168.1.79')):
                host.fill(paste)
                page.wait_for_timeout(200)
                urls = re.findall(r'stratum2?\+tcp://\S+', said(page))
                check(f'{paste}: only the address of it is in every one shown', len(urls) >= (2 if coin == 'bch' else 4) and all(re.fullmatch(rf'stratum2?\+tcp://{re.escape(want)}:\d+(?:/\S+)?', u) for u in urls), urls)
                host.blur()
                page.wait_for_timeout(150)
                check('  and in the field, once it is left; and that is what is kept', host.input_value() == want == page.evaluate("() => localStorage.getItem('ss_stratum_host_v1')"), (host.input_value(), page.evaluate("() => localStorage.getItem('ss_stratum_host_v1')")))
            host.fill('192.168.1.77')
            page.wait_for_timeout(150)
            # 3.9.61: it said "anything.worker_name" in LoneStrike, and the engine turns that away
            check('and a username that the engine takes: the address, a dot, a name', f'{ADDR[coin]}.worker_name' in said(page) and 'anything' not in said(page).lower(), said(page)[-900:])
            manual = None
            for _ in range(5):                   # the ports, the first miner, the tour
                if page.locator('.ls-pop [data-manual]').count():
                    manual = page.locator('.ls-pop [data-manual]').get_attribute('href')
                if page.get_by_text(TONGUE).count() or not page.locator('.ls-pop').count():
                    break
                nxt = page.locator('.ls-pop button').filter(has_text=re.compile('→'))
                if nxt.count():
                    nxt.last.tap()
                page.wait_for_timeout(900)
            check('the tour has the manual, the phones’ edition', manual == f'https://danhaus93-ops.github.io/solostrike-umbrel/LoneStrike{"-Cash" if coin == "bch" else ""}-Manual-Phone.pdf', manual)
            page.reload()
            check('and then the dashboard, for good', dashboard(page), said(page)[:200])
            page.wait_for_timeout(700)
            check('with no old news for a new install', page.locator('[data-ls-news]').count() == 0, page.locator('[data-ls-news]').all_inner_texts()[:1])
            # whoever had it saved with https:// is rid of it, too; and the field on the Stratum card takes it the same way
            page.evaluate("() => localStorage.setItem('ss_stratum_host_v1', 'https://192.168.1.80:62934/')")
            page.reload()
            dashboard(page)
            field = page.locator('.ss-strat input[inputmode="url"]')
            check('one that was saved with https:// before is right again', field.input_value() == '192.168.1.80', field.input_value())
            field.evaluate("(e) => e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })")
            field.fill('https://192.168.1.77:62934')
            field.blur()
            page.wait_for_timeout(200)
            check('  and the Stratum card cuts it off as well', field.input_value() == '192.168.1.77' == page.evaluate("() => localStorage.getItem('ss_stratum_host_v1')"), (field.input_value(), page.evaluate("() => localStorage.getItem('ss_stratum_host_v1')")))
            check('no errors on the page', not page.errs, page.errs[:2])
            ctx.close()

            print(f'--- {name}: another phone', flush=True)
            ctx, page = phone(pool)
            page.wait_for_selector(PASS, timeout=30000)
            page.wait_for_timeout(1200)
            check('the app password, not the setup', page.get_by_text(TONGUE).count() == 0, said(page)[:200])
            page.locator(PASS).fill(PASSWORD)
            page.keyboard.press('Enter')
            page.wait_for_timeout(1500)
            check('and the dashboard, with no setup in between', dashboard(page), said(page)[:200])
            page.wait_for_timeout(700)
            check('with one story, the newest', page.locator('[data-ls-news] h2').count() == 1 and page.locator('[data-ls-news-more]').count() == 0, page.locator('[data-ls-news]').all_inner_texts()[:1])
            page.locator('[data-ls-news] button').last.tap()
            page.wait_for_timeout(400)
            page.reload()
            check('the same when it is opened again', dashboard(page), said(page)[:200])
            page.wait_for_timeout(700)
            check('and the story is read', page.locator('[data-ls-news]').count() == 0, page.locator('[data-ls-news]').all_inner_texts()[:1])
            for what in ('workers', 'blocks'):
                b = page.locator(f'[data-csv={what}]').first
                try:
                    b.scroll_into_view_if_needed(timeout=8000)
                    page.wait_for_timeout(600)
                    with page.expect_download(timeout=8000) as got:
                        b.tap()
                    file, text = got.value.suggested_filename, open(got.value.path(), encoding='utf-8').read()
                except Exception as e:           # noqa: BLE001
                    file, text = '', str(e)[:200]
                check(f'its {what} as a file', re.fullmatch(rf'lonestrike{"-cash" if coin == "bch" else ""}-{what}-\d{{4}}-\d\d-\d\d\.csv', file) and text.startswith('name,shares'), (file, text[:120]))
            check('no errors on the page', not page.errs, page.errs[:2])
            ctx.close()

            print(f'--- {name}: an update that is still starting the pool', flush=True)
            for who, keep in (('a phone that knows the pool', {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': KEY}), ('one that never did the setup', {'ss_api_key_v1': KEY})):
                pool.up = False
                ctx, page = phone(pool, keep)
                page.wait_for_timeout(7000)
                t = said(page)
                check(f'{who}: the loading screen, and nothing about an address', 'connecting to pool' in t.lower() and not FORM.search(t) and page.get_by_text(TONGUE).count() == 0, t[:200])
                pool.up = True
                check('  the dashboard as soon as the pool answers', dashboard(page) and not FORM.search(said(page)), said(page)[:200])
                check('  with the ports of this install', ('3383' if coin == 'bch' else '32222') in said(page), said(page)[-200:])
                check('  no errors on the page', not page.errs, page.errs[:2])
                ctx.close()

            print(f'--- {name}: a key that is no longer good', flush=True)
            pool.key = 'cd' * 32
            ctx, page = phone(pool, {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': KEY})
            page.wait_for_selector(PASS, timeout=30000)
            check('asks for the app password', not FORM.search(said(page)), said(page)[:200])
            ctx.close()
        browser.close()
    srv.shutdown()
    print('\nall passed' if not failures else f'\n{len(failures)} FAILED: ' + '; '.join(failures))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
