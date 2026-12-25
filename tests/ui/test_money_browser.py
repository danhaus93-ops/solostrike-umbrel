#!/usr/bin/env python3
"""Money in each country's own, in a real browser (3.9.47): the built dashboard with a stand-in API, as LoneStrike
and as LoneStrike Cash.

    python3 tests/ui/test_money_browser.py --dist /tmp/ls-ui-dist [--chrome PATH | --webkit]

Gavin: "should we have it say exactly how much in fiat on the reckoning like BTC does? But in each countries
amounts?", "how will the price display know which country a user is in?" and "Why is there still scientific
annotations?" What it checks:
  - a dashboard in São Paulo shows reais and tells the pool so, once; until the pool has a price in them the
    amounts are dollars, and say so. One in Chicago or Berlin has nothing to tell
  - Settings → Main has every currency there is a price in, this place's first; one that is picked stays
  - Settings → Privacy in LoneStrike Cash has the price's own switch, which names Coinbase
  - the longest amounts there are ("IRR 564,434,946,240") fit on every card and on The Reckoning, down to 320x568
  - a miner so small that its chances have ten zeros: no "1.5e-10" anywhere, on a phone or on a computer
"""
import argparse
import functools
import http.server
import importlib.util
import json
import os
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('cards', os.path.join(HERE, 'test_cards_browser.py'))
cards = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cards)
state = cards.state

HOST = 'money.lonestrike.test'
MAIN = ['USD', 'EUR', 'GBP', 'CAD', 'CHF', 'AUD', 'JPY']
# for a dollar
RATE = {'USD': 1, 'EUR': .935, 'GBP': .80, 'CAD': 1.40, 'CHF': .88, 'AUD': 1.52, 'JPY': 157.2, 'BRL': 5.51, 'SEK': 10.4, 'VND': 25972, 'IDR': 18421, 'IRR': 2032330}
COINBASE = {'btc': 88000, 'bch': 186.06}
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{str(detail)[:900]}]'), flush=True)
    if not ok:
        failures.append(name)


def with_money(st, coin, more=(), known=None):
    st['prices'] = {c: round(COINBASE[coin] * RATE[c], 4) for c in [*MAIN, *more]}
    st['currencies'] = [*MAIN, *(more if known is None else known)]
    return st


# the card with this title, or None
GO = """(t) => { const c = [...document.querySelectorAll('.ss-card-chrome')].find((e) => (e.innerText || '').toUpperCase().includes('▸ ' + t)); if (!c) return false;
  c.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }); return true; }"""
RECKONING = "() => [...document.querySelectorAll('.ss-card-chrome')].find((e) => (e.innerText || '').toUpperCase().includes('▸ THE HUNT')).click()"
# every amount on the screen: inside its card and its box, clear of what stands beside it, whole
FIT = r"""(sign) => { const out = [], T = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), vw = innerWidth;
  const top = (p) => { let e = p, f = null; for (; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).position === 'fixed') f = e; return f; };
  for (let n; (n = w.nextNode());) { if (!n.data.trim()) continue; const p = n.parentElement; if (!p || p.closest('script,style,select')) continue; const box = p.closest('.ss-card-chrome') || top(p), r = document.createRange(); r.selectNodeContents(n);
    for (const q of r.getClientRects()) { if (q.width < 1 || q.height < 1) continue; const h = document.elementFromPoint(Math.max(1, Math.min(vw - 2, q.left + q.width / 2)), q.top + q.height / 2); if (h && (h === p || h.contains(p) || p.contains(h))) T.push({ t: n.data.trim(), q, box, p }); } }
  for (const a of T) { if (!a.t.includes(sign) || !/\d/.test(a.t) || a.q.right < 0 || a.q.left > vw * 1.02 || a.p.closest('[class*=ticker], [class*=marquee]')) continue; a.seen = 1;
    if (a.box) { const b = a.box.getBoundingClientRect(); if (a.q.left < b.left + 4 || a.q.right > b.right - 4) out.push(`"${a.t}" at the edge of its card`); }
    if (a.q.left < 2 || a.q.right > vw - 2) out.push(`"${a.t}" off the screen`);
    for (const c of T) { if (c === a || c.box !== a.box || c.p === a.p) continue; const x = Math.min(a.q.right, c.q.right) - Math.max(a.q.left, c.q.left), y = Math.min(a.q.bottom, c.q.bottom) - Math.max(a.q.top, c.q.top); if (x > 1.5 && y > 3.5) out.push(`"${a.t}" over "${c.t.slice(0, 30)}"`); }
    let e = a.p; for (let k = 0; k < 5 && e; k++, e = e.parentElement) { const s = getComputedStyle(e); if (/hidden|clip/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) { out.push(`"${a.t}" is cut`); break; } if (e === a.box) break; }
    if (parseFloat(getComputedStyle(a.p).fontSize) < 7) out.push(`"${a.t}" is ${getComputedStyle(a.p).fontSize}`); }
  return { bad: [...new Set(out)], seen: T.filter((a) => a.seen).length }; }"""
SCROLL = """(y) => { for (const e of document.querySelectorAll('*')) if (e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY) && getComputedStyle(e).position !== 'static') e.scrollTop = y; }"""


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

        def visit(coin, st, size=(375, 699), tz='America/Chicago', locale='en-US', theme=None, store=None, wait='.ss-card', ctx=None):
            fresh = ctx is None
            ctx = ctx or browser.new_context(viewport={'width': size[0], 'height': size[1]}, locale=locale, timezone_id=tz, service_workers='block')
            page = ctx.new_page()
            page.posts, page.errs = [], []
            if fresh:
                keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_lang_v1': 'en',
                        'ss_theme_v1': theme or ('cash' if coin == 'bch' else 'classic'), 'ss_performance_mode_v1': 'true', **(store or {})}
                ctx.add_init_script('for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);' % json.dumps(keep))
                ctx.route('https://**', lambda r: r.abort())
            answers = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress'], 'privacy': {}, 'ok': True}, '/api/health/detailed': cards.HEALTH,
                       '/api/ports': {'main': '3335' if coin == 'bch' else '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'sv2Pubkey': 'x', 'platform': 'umbrel', 'coin': coin},
                       '/api/health': {'status': 'healthy'}, '/api/stratum/health': {'status': 'healthy', 'ports': {}}, '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}, '/api/daily': {'days': []}}

            def api(route):
                q = route.request
                path = q.url.split(f':{port}', 1)[-1].split('?')[0]
                if q.method == 'POST':
                    page.posts.append((path, json.loads(q.post_data or '{}')))
                route.fulfill(status=200, content_type='application/json', body=json.dumps(answers.get(path, {'ok': True})))
            page.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
            page.route('**/api/**', api)
            page.on('pageerror', lambda e: page.errs.append(str(e)[:200]))
            page.goto(base)
            page.wait_for_selector(wait, timeout=20000)
            page.wait_for_timeout(900)
            return page

        def reckoning(pg):
            """What The Reckoning says a block pays."""
            pg.evaluate(GO, 'THE HUNT')
            pg.wait_for_timeout(250)
            pg.evaluate(RECKONING)
            pays = pg.locator('[data-amount]', has_text='≈').first
            pays.wait_for()
            return pays.inner_text().replace('\xa0', ' ').replace('\u202f', ' ')

        told = lambda pg: [b['currency'] for path, b in pg.posts if path == '/api/config' and 'currency' in b]

        print("[1] Each country's own money")
        for coin, pays in (('bch', '587.21'), ('btc', '277,728.00')):
            pg = visit(coin, with_money(state(coin), coin))
            says = reckoning(pg)
            check(f'{coin}, Chicago: dollars', says == f'≈ ${pays}', says)
            check('  and nothing to tell the pool, which has that price', told(pg) == [], pg.posts)
            check('  no page errors', not pg.errs, pg.errs)
            pg.context.close()
        pg = visit('bch', with_money(state('bch'), 'bch'), tz='Europe/Berlin', locale='de-DE')
        says = reckoning(pg)
        check('bch, Berlin: euros, the way a German browser writes them', re.fullmatch(r'≈ 549,04 €', says), says)
        check('  nor there', told(pg) == [], pg.posts)
        pg.context.close()
        for coin, dollars, reais in (('bch', '587,21', '3.235,50'), ('btc', '277.728,00', '1.530.281')):
            pg = visit(coin, with_money(state(coin), coin), tz='America/Sao_Paulo', locale='pt-BR')
            check(f'{coin}, São Paulo: the pool hears about reais, once', told(pg) == ['BRL'], pg.posts)
            says = reckoning(pg)
            check('  until it has a price in them the amount is in dollars, and says so', says == f'≈ US$ {dollars}', says)
            pg.context.close()
            pg = visit(coin, with_money(state(coin), coin, ['BRL']), tz='America/Sao_Paulo', locale='pt-BR')
            says = reckoning(pg)
            check('  then it is in reais', says == f'≈ R$ {reais}', says)
            check('  and there is nothing left to tell', told(pg) == [], pg.posts)
            pg.context.close()
        old = with_money(state('btc'), 'btc')
        del old['currencies']
        pg = visit('btc', old, tz='America/Sao_Paulo', locale='pt-BR')
        check('an API before 3.9.47 is told nothing it would not understand', told(pg) == [], pg.posts)
        pg.context.close()

        print('[2] Settings')
        pg = visit('bch', with_money(state('bch'), 'bch'), tz='Asia/Tokyo', locale='ja-JP')
        pg.locator('button', has_text='⚙').first.click()
        pick = pg.locator('#ls-currency')
        pick.wait_for()
        opts = pick.locator('option').evaluate_all('(l) => l.map((o) => [o.value, o.textContent, o.disabled])')
        check("this place's currency is picked, and stands first", pick.input_value() == 'JPY' and opts[0][0] == 'JPY', opts[:2])
        check('every other one is there, by its name', len(opts) == 148 and ['SEK', 'SEK · Swedish Krona', False] in opts, len(opts))
        pick.select_option('SEK')
        pg.wait_for_timeout(300)
        check('one that is picked goes to the pool', told(pg) == ['SEK'], pg.posts)
        pg.locator('button', has_text=re.compile(r'^\s*privacy\s*$', re.I)).first.click()
        words = pg.locator('body').inner_text()
        check("LoneStrike Cash's price has its own switch, and says who is asked", 'Coinbase · what a BCH is worth in your currency' in words and 'mempool.space' not in words, words[-900:])
        again = visit('bch', with_money(state('bch'), 'bch', ['SEK']), ctx=pg.context)
        says = reckoning(again)
        check('and stays when the dashboard is opened again', re.fullmatch(r'≈ SEK ?6,106\.94', says), says)
        pg.context.close()
        pg = visit('btc', with_money(state('btc'), 'btc'))
        pg.locator('button', has_text='⚙').first.click()
        pg.locator('button', has_text=re.compile(r'^\s*privacy\s*$', re.I)).first.click()
        words = pg.locator('body').inner_text()
        check('LoneStrike names both it asks', 'mempool.space, Coinbase · what a BTC is worth in your currency' in words, words[-900:])
        pg.context.close()

        print('[3] The longest amounts there are')
        looks = [('btc', 'classic'), ('btc', 'steampunk'), ('bch', 'cash'), ('bch', 'steampunk'), ('bch', 'greenback'), ('bch', 'vault'), ('bch', 'roll'), ('bch', 'jade')]
        for coin, theme in looks:
            for cur, loc, tz, sign in (('IRR', 'en-US', 'Asia/Tehran', 'IRR'), ('IDR', 'id-ID', 'Asia/Jakarta', 'Rp')):
                for size in ((320, 568), (375, 667)):
                    pg = visit(coin, with_money(state(coin, crew=3, price=1500), coin, [cur]), size, tz, loc, theme, {'ss_burn_watts_v1': '6500', 'ss_burn_kwh_v1': '1500'})
                    bad, seen = [], 0
                    for t in ('THE HUNT', 'BITCOIN CASH NETWORK' if coin == 'bch' else 'BITCOIN NETWORK', 'FLEET EFFICIENCY'):
                        pg.evaluate(GO, t)
                        pg.wait_for_timeout(250)
                        r = pg.evaluate(FIT, sign)
                        bad += [(t, x) for x in r['bad']]
                        seen += r['seen']
                    reckoning(pg)
                    for y in range(0, 2400, 400):
                        pg.evaluate(SCROLL, y)
                        pg.wait_for_timeout(50)
                        r = pg.evaluate(FIT, sign)
                        bad += [('The Reckoning', x) for x in r['bad']]
                        seen += r['seen']
                    check(f'{coin} {theme}, {cur}, {size[0]}x{size[1]}: {seen} amounts, each whole and clear of the rest', not bad and seen >= 10, (seen, bad[:5]))
                    pg.context.close()

        print('[4] A very small miner')
        E = re.compile(r'\d(?:\.\d+)?e-\d+|\d\.\d+e\+?\d+', re.I)
        for coin in ('btc', 'bch'):
            st = with_money(state(coin, crew=1), coin)
            st['hashrate']['current'] = 51e3
            st['workers'][0].update(hashrate=51e3, hashrate5m=51e3, hashrate1h=51e3, hashrate1d=51e3, bestshare=.0074, shares=3)
            st['bestshare'] = .0074
            st['bestshareLifetime'] = .0074
            st['shares'].update(accepted=2.2e-3)
            st['luck'] = {'progress': 1.5e-15, 'blocksExpected': 1.5e-17, 'blocksFound': 0, 'luck': None}
            st['odds'] = {'perBlock': 7.1e-18, 'perDay': 1e-15, 'perWeek': 7e-15, 'perMonth': 3e-14, 'perYear': 3.7e-13, 'expectedDays': 1e15}
            st['snapshots']['closestCalls'] = [{'workerName': st['workers'][0]['name'], 'diff': .0074, 'ts': st['snapshots']['closestCalls'][0]['ts']}]
            st['snapshots']['bestTrend'] = []
            pg = visit(coin, st)
            words = pg.evaluate("() => [...document.querySelectorAll('.ss-card-chrome')].map((c) => c.innerText).join(' ')")
            check(f'{coin}: no scientific notation on its cards', not E.search(words), E.findall(words)[:6])
            reckoning(pg)
            words = pg.locator('body').inner_text()
            check('  nor on The Reckoning', not E.search(words), E.findall(words)[:6])
            check('  no page errors', not pg.errs, pg.errs)
            pg.context.close()
            pg = visit(coin, st, (1440, 900), wait='.ssdesk .viewport')
            words = pg.locator('.ssdesk').inner_text()
            check('  nor on a computer', len(words) > 1500 and not E.search(words), E.findall(words)[:6])
            pg.context.close()
        browser.close()

    print(f'\n{len(failures)} failed' if failures else '\nall passed')
    for f in failures:
        print('  -', f)
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
