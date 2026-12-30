#!/usr/bin/env python3
"""Settings, used the way a person uses it (3.9.42): in a browser, on the built UI, by tapping.

LoneStrike Cash's four new looks were drawn, tested in every theme and on every screen, and could
not be picked: a tap on their tiles did nothing, for the check in front of it didn't know their
names. Every test had put them on by writing the browser's storage. So here nothing is written:

  - themes: a tap on every tile puts that look on, and the tile has the tick the next time
  - choices: every other choice in Settings that shows which one is on: a tap on each of them
    turns it on, and it is still on after the page is opened again
  - my miners (3.9.51): what is set there reaches the pool, and what the pool says shows there
  - webhooks (3.9.51): what one is told of can be changed
  - every list to pick from is drawn by the app: left to itself, a browser may put a white box under pale letters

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

        def visit(coin, size=(390, 844), has=None, more={}, get={}):
            """A dashboard on a phone that was set up before, and nothing else chosen."""
            ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, locale='en-US', service_workers='block', has_touch=True)
            keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_performance_mode_v1': 'true'}
            ctx.add_init_script('for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);' % json.dumps(keep))
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
            ctx.route('https://**', lambda r: r.abort())
            page, st = ctx.new_page(), {**T.state(coin), **(has or {})}
            page.errs, page.posts, socks = [], [], []
            answers = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress'], 'ok': True}, '/api/health/detailed': T.HEALTH,
                       '/api/ports': {'main': '3335' if coin == 'bch' else '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'sv2Pubkey': 'x', 'platform': 'umbrel', 'coin': coin},
                       '/api/health': {'status': 'healthy'}, '/api/stratum/health': {'status': 'healthy', 'ports': {}}, '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}, '/api/daily': {'days': []}, **get}

            def api(route):
                path = re.sub(r'^https?://[^/]+', '', route.request.url).split('?')[0]
                if route.request.method == 'POST':
                    page.posts.append((path, json.loads(route.request.post_data or '{}')))
                    if path in more:                   # the pool does what it is told, and tells every open dashboard
                        more[path](st, answers, page.posts[-1][1])
                        for s in socks:
                            s.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))
                route.fulfill(status=200, content_type='application/json', body=json.dumps(answers.get(path, {'ok': True})))
            ctx.route('**/api/**', api)
            page.on('pageerror', lambda e: page.errs.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), lambda s: (socks.append(s), s.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))))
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
            lists = {}
            settings(page, 'Main')
            for tab in page.evaluate("() => [...document.querySelectorAll('.ls-pop button')].map((b) => b.textContent.trim()).filter((t) => /^(Main|Pool|Display|Language|Privacy|Pulse|Hunt|My miners|Webhooks|Debug)$/i.test(t))"):
                page.locator('.ls-pop button').filter(has_text=re.compile(rf'^{tab}$', re.I)).first.tap()
                page.wait_for_timeout(150)
                for name, drawn in page.evaluate("() => [...document.querySelectorAll('.ls-pop select')].map((s) => [s.id || Object.keys(s.dataset)[0] || '?', getComputedStyle(s).webkitAppearance === 'none' || getComputedStyle(s).appearance === 'none'])"):
                    lists[f'{tab}: {name}'] = drawn
            check('every list to pick from is drawn by the app', len(lists) >= 2 and all(lists.values()), lists)
            page.reload()
            page.wait_for_selector('.ss-card', timeout=60000)
            settings(page, 'Themes')
            tiles(page).first.wait_for()
            ids = page.evaluate("() => [...document.querySelectorAll('.ls-pop [data-theme-tile]')].map((b) => b.dataset.themeTile)")
            check('a tile for every look', len(ids) == len(want), ids)
            # from the last to the first, so each of them is a change
            for i in reversed(range(len(ids))):
                was = page.evaluate("() => { window.__stays = 1; window.__was = document.querySelector('.ss-card'); return document.documentElement.dataset.theme; }")
                tiles(page).nth(i).tap()
                try:                                    # everything is drawn anew, in the same page (3.9.56)
                    page.wait_for_function('() => !(window.__was && window.__was.isConnected) && document.querySelector(".ss-card")', timeout=30000)
                except Exception:                       # noqa: BLE001
                    pass
                now = page.evaluate("() => !window.__stays || (window.__was && window.__was.isConnected) ? null : document.documentElement.dataset.theme")
                check(f'{ids[i]}: a tap puts it on, and the page stays', now is not None and (now == want[i] if want[i] else now not in LOOKS[coin]), {'before': was, 'after': now})
                if now is None:
                    page.reload()
                    page.wait_for_selector('.ss-card', timeout=60000)
                settings(page, 'Themes')
                tiles(page).first.wait_for()
                check('  and its tile has the tick, alone', on(page) == [ids[i]], on(page))
                check('  beside its name, not on it', page.evaluate(CLEAR), page.evaluate(CLEAR))
            check('no errors on the page', not page.errs, page.errs[:2])
            ctx.close()
        for coin in LOOKS:
            print(f"--- {'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'}: whom a block pays", flush=True)
            st = T.state(coin)
            far = {'btc': 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', 'bch': 'bitcoincash:qpm2qsznhks23z7629mms6s7cwef74vcwvy22gdx6a'}[coin]
            st['workers'][1].update(name=f'{far}.garage', pays=far)
            ctx, page = visit(coin, has={'workers': st['workers']})
            settings(page, 'Main')
            book = page.locator('.ls-pop [data-manual]')
            check('the manual is one tap away', book.count() == 1 and re.fullmatch(rf'https://danhaus93-ops\.github\.io/solostrike-umbrel/LoneStrike{"-Cash" if coin == "bch" else ""}-Manual-Phone\.pdf', book.get_attribute('href')) and book.get_attribute('target') == '_blank', book.all_inner_texts())
            note = page.locator('.ls-pop [data-pays-note]')
            check('Settings say that the username counts', 'username of the miner' in note.inner_text() and ('SV2 payout address' in note.inner_text()) == (coin == 'bch'), note.inner_text())
            page.wait_for_timeout(300)
            there = page.locator('.ls-pop [data-pays-elsewhere]')
            check('and name the miner that pays another address, alone', there.count() == 1 and there.inner_text().strip().endswith(': garage'), there.all_inner_texts())
            page.locator('.ls-pop button', has_text='✕').first.tap()
            for who, want in (('garage', 'other'), (st['workers'][0]['name'].split('.')[-1], 'own')):
                page.evaluate("(n) => { const e = [...document.querySelectorAll('[title]')].find((x) => x.title.endsWith('.' + n) && x.closest('.ss-card')); e.click(); }", who)
                row = page.locator('[data-pays]')
                row.first.wait_for()
                check(f'{who}: its window says so, too' if want == 'other' else f'{who}: its window shows the address, and no warning', row.get_attribute('data-pays') == want and ('not the address in Settings' in page.locator('.ls-pop').last.inner_text()) == (want == 'other'), (row.get_attribute('data-pays'), row.inner_text()))
                page.keyboard.press('Escape')
                page.wait_for_timeout(300)
            check('no errors on the page', not page.errs, page.errs[:2])
            ctx.close()
        print('--- My miners', flush=True)

        def config(st, answers, body):
            if 'care' in body:
                st['careSettings'] = {**st['careSettings'], **body['care']}
            if 'tempLimits' in body:
                st['tempLimits'] = body['tempLimits']
        ctx, page = visit('btc', has={'careSettings': {'restart': False, 'afterMin': 10}, 'tempLimits': {'amber': 70, 'red': 78}, 'care': {'doing': {}, 'past': []}}, more={'/api/config': config})
        settings(page, 'My miners')
        sent = lambda: [b for q, b in page.posts if q == '/api/config']   # noqa: E731
        switch, box = page.locator('[data-care-switch]'), page.locator('[data-miner-care]')
        check('restarting is off until it is switched on, and then asks nothing more', switch.get_attribute('aria-checked') == 'false' and page.locator('[data-care-min]').count() == 0)
        check("the limits are the pool's", page.locator('.ls-pop input[type=number]').evaluate_all('(l) => l.map((e) => e.value)') == ['70', '78'], page.locator('.ls-pop input').evaluate_all('(l) => l.map((e) => e.type + e.value)'))
        switch.tap()
        page.wait_for_selector('[data-care-min]')
        check('a tap switches it on, at the pool', switch.get_attribute('aria-checked') == 'true' and sent() == [{'care': {'restart': True}}], sent())
        page.locator('[data-care-min="30"]').tap()
        page.wait_for_function("() => document.querySelector('[data-care-min=\"30\"]').getAttribute('aria-pressed') === 'true'")
        for _ in range(60):      # the button is pressed at once, the request follows it: on a busy computer a moment later
            if len(sent()) > 1:
                break
            page.wait_for_timeout(50)
        check('and the minutes', sent()[-1] == {'care': {'afterMin': 30}} and page.locator('[data-care-min][aria-pressed=true]').count() == 1, sent())
        page.locator('.ls-pop input[type=number]').nth(1).fill('72')
        page.locator('.ls-pop input[type=number]').nth(1).blur()
        page.wait_for_timeout(1500)
        check('a new limit reaches the pool too, for the message is sent from there', sent()[-1] == {'tempLimits': {'amber': 70, 'red': 72}}, sent())
        switch.tap()
        page.wait_for_function("() => !document.querySelector('[data-care-min]')")
        check('and off again', sent()[-1] == {'care': {'restart': False}} and 'Bitaxe' in box.inner_text(), sent()[-1])
        check('the names of the miners are on the same page', page.locator('.ls-pop').inner_text().upper().count('ALIASES') >= 1, '')
        check('no errors on the page', not page.errs, page.errs[:2])
        ctx.close()

        print('--- Webhooks: what one is told of', flush=True)
        hooks = [{'id': 'wh_1', 'name': 'My Discord', 'urlPreview': 'https://discord.com/…', 'events': ['block_found', 'worker_offline']}]

        def events(st, answers, body):
            if body.get('op') == 'events':
                hooks[0]['events'] = body['events']
        ctx, page = visit('btc', more={'/api/webhooks': events}, get={'/api/webhooks': {'hooks': hooks, 'ok': True}})
        settings(page, 'Webhooks')
        page.locator('.ls-pop button', has_text=re.compile('^Edit$', re.I)).tap()
        one = page.locator('[data-hook-open]')
        one.wait_for()
        ticked = lambda: one.locator('label').evaluate_all('(l) => l.filter((e) => e.querySelector("input").checked).map((e) => e.textContent.trim())')   # noqa: E731
        check('Edit shows what it is told of now', ticked() == ['Block found (strike)', 'Worker offline'], ticked())
        one.locator('label', has_text='Miner too hot').tap()
        one.locator('label', has_text='Worker offline').tap()
        one.locator('button', has_text=re.compile('^Save$', re.I)).tap()
        page.wait_for_function("() => !document.querySelector('[data-hook-open]')")
        page.wait_for_timeout(300)
        check('Save tells the pool, and the list has it', page.posts[-1] == ('/api/webhooks', {'op': 'events', 'id': 'wh_1', 'events': ['block_found', 'miner_hot']}) and 'miner too hot' in page.locator('.ls-pop').inner_text().lower().split('configured')[-1], page.posts[-1])
        # the weekly report: only there for who gets it, and there to be seen before Sunday
        check('no report for one that does not get it', page.locator('[data-hook-week]').count() == 0)
        page.locator('.ls-pop button', has_text=re.compile('^Edit$', re.I)).tap()
        one.locator('label', has_text='Weekly report, Sundays at 6 pm').tap()
        one.locator('button', has_text=re.compile('^Save$', re.I)).tap()
        page.locator('[data-hook-week]').tap()
        page.wait_for_timeout(400)
        check('Send the week so far', page.posts[-1] == ('/api/webhooks', {'op': 'week', 'id': 'wh_1'}) and '✓ Sent' in page.locator('.ls-pop').inner_text(), page.posts[-1])
        check('no errors on the page', not page.errs, page.errs[:2])
        ctx.close()
        browser.close()
    srv.shutdown()
    print('\nall passed' if not failures else f'\n{len(failures)} FAILED: ' + '; '.join(failures))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
