#!/usr/bin/env python3
"""The dashboard when things are not as on a picture of it (3.9.71).

A scan on New Year's Eve 2026 put both apps through the states nobody makes a screenshot of. It found that MINING stood
in green at the top while the Bitcoin node was gone, that the third block you find had no room in its case, that one
NerdMiner's chance was "0%" and its wait over on "Invalid Date", and that the hottest miner's name ran out of its card.
And a phone that was turned while the page was loading had an empty page, until it was loaded again; one away from home,
where nothing answers, had one for a minute.

    python3 tests/ui/test_states_browser.py --dist DIST (--chrome PATH | --webkit) [--part top|figures|case|names|turn|late]
"""
import argparse
import copy
import math
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T          # noqa: E402

PHONE, SMALL, COMPUTER = (390, 780), (320, 568), (1366, 768)
failures = []


def check(what, ok, got=''):
    print(('   ok    ' if ok else '   FAIL  ') + what + ('' if ok else f'   {got}'), flush=True)
    if not ok:
        failures.append(what)


def odds(hr, diff):
    """as api/src/odds.js has them"""
    p = hr / (diff * 2 ** 32)
    within = lambda s: -math.expm1(-p * s)          # noqa: E731
    return {'perBlock': within(600), 'expectedDays': 1 / p / 86400, 'perDay': within(86400), 'perWeek': within(7 * 86400), 'perMonth': within(30 * 86400), 'perYear': within(365 * 86400)}


def alone(coin, hr, name, best, kind):
    """a crew of one"""
    st = T.state(coin, crew=1)
    f = hr / st['hashrate']['current']
    w = st['workers'][0]
    w.update(name=f'{st["payoutAddress"]}.{name}', bestshare=best, minerType=kind, live={}, **{k: hr for k in ('hashrate', 'hashrate5m', 'hashrate1h', 'hashrate1d')})
    for x in st['hashrate']['history'] + st['hashrate']['week']:
        x['hr'] *= f
    st['hashrate'].update(current=hr, averages={k: hr for k in ('hr1m', 'hr5m', 'hr15m', 'hr1h', 'hr6h', 'hr1d', 'hr7d')})
    st.update(bestshare=best, bestshareLifetime=best, odds=odds(hr, st['network']['difficulty']))
    return st


def card(pg, word):
    """swipes to the card whose title has this word in it; → its place among them"""
    i = pg.evaluate("(w) => [...document.querySelectorAll('.ss-carousel > *')].findIndex((c) => c.innerText.slice(0, 60).toUpperCase().includes(w))", word.upper())
    pg.evaluate("(i) => { const c = document.querySelector('.ss-carousel'); c.scrollTo({ left: (getComputedStyle(c).direction === 'rtl' ? -1 : 1) * i * c.clientWidth, behavior: 'instant' }); }", i)
    pg.wait_for_timeout(450)
    return i


# a part that reaches past the card it is on, or whose words do
OUT = """([card, part]) => { const c = document.querySelectorAll('.ss-carousel > *')[card], box = c.getBoundingClientRect(), out = [];
  for (const e of c.querySelectorAll(part)) { if (!e.getClientRects().length) continue; const r = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const w = g.getBoundingClientRect(), cut = getComputedStyle(e).textOverflow === 'ellipsis';
    if (r.right > box.right - 4 || r.left < box.left + 4 || (!cut && (w.right > box.right - 4 || w.left < box.left + 4))) out.push([e.textContent.slice(0, 40), Math.round(r.left), Math.round(r.right), Math.round(w.right), Math.round(box.right)]); } return out; }"""


def top(visit):
    print('\n--- What keeps the miners from mining', flush=True)
    for coin, size in (('btc', PHONE), ('bch', PHONE), ('btc', SMALL), ('btc', COMPUTER), ('bch', COMPUTER)):
        desk, at = size[0] > 1000, f'{"LoneStrike Cash" if coin == "bch" else "LoneStrike"} {size[0]}x{size[1]}'
        node = 'BITCOIN CASH NODE' if coin == 'bch' else 'BITCOIN NODE'
        st = T.state(coin)
        pg = visit(coin, st, size, wait='.ssdesk' if desk else '.ss-card, .ss-card-chrome')
        pg.live(st)
        line = pg.locator('.ls-trouble')
        word = lambda: (pg.locator('.ssdesk .ah-status').first if desk else pg.locator('[data-state-word]')).inner_text().strip().upper()      # noqa: E731
        says = lambda: re.sub(r'\s+', ' ', line.inner_text()) if line.count() else ''          # noqa: E731
        check(f'{at}: all is well, so nothing but MINING', word() == 'MINING' and not line.count(), (word(), says()))

        def told(there):
            """until the page says it (a slow machine takes longer than a fixed time), and a little for its room"""
            for _ in range(60):
                if there():
                    break
                pg.wait_for_timeout(100)
            pg.wait_for_timeout(500)
        first = lambda: pg.locator('.ssdesk .apphead').first.bounding_box() if desk else pg.locator('.ss-carousel').bounding_box()      # noqa: E731
        was = first()
        for what, sec, want, title, then in (('node', 560, 'OFFLINE', f"YOUR {node} ISN’T ANSWERING", 'get no new work until it’s back'), ('starting', 130, 'STARTING', f'YOUR {node} IS STARTING UP', 'as soon as it’s ready'),
                                             ('pool', 4600, 'OFFLINE', 'THE POOL ISN’T RUNNING', 'restart the app')):
            st['trouble'] = {'what': what, 'sec': sec}
            pg.live(st)
            told(lambda: word() == want and title in says().upper())
            b, f = line.bounding_box(), first()
            check(f'{at}: {what}: the word and the line', word() == want and title in says().upper() and then in says() and re.search(r'9m|2m|1h 16m', says()), (word(), says()))
            check(f'{at}: {what}: whole, and nothing under it', b and b['x'] >= 0 and b['x'] + b['width'] <= size[0] + 1 and f['y'] >= b['y'] + b['height'] - 1.5
                  and pg.evaluate("() => { const e = document.querySelector('.ls-trouble'); return e.scrollWidth <= e.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; }"), (b, f))
        # the miners go with the node: their alerts stand under the line, not on it
        for w in st['workers'][:3]:
            w['status'] = 'offline'
        st['workers'][4]['live']['tempC'] = 95
        st['trouble'] = {'what': 'node', 'sec': 700}
        pg.live(st)
        pg.wait_for_timeout(1300)
        b, off, hot = line.bounding_box(), pg.locator('.ls-offline-alert').bounding_box(), pg.locator('.ls-hot-alert').bounding_box()
        check(f'{at}: three miners offline and a hot one leave it readable', off and hot and off['y'] >= b['y'] + b['height'] and hot['y'] >= off['y'] + off['height'], (b, off, hot))
        for w in st['workers']:
            w['status'] = 'offline'
        st['trouble'] = None
        pg.live(st)
        told(lambda: word() == 'IDLE' and not line.count())
        check(f'{at}: nobody mines: IDLE', word() == 'IDLE' and not line.count(), (word(), says()))
        for w in st['workers']:
            w['status'] = 'online'
        st['sync'] = {'warn': True, 'progress': 0.4123, 'headers': 982321, 'blocks': 412345}
        pg.live(st)
        told(lambda: 'verified' in says())
        check(f'{at}: a node that is still behind says so, to the last word', all(x in says() for x in ('41.23% verified', '569,976 blocks behind', 'Mined blocks may be stale')) and ('BITCOIN CASH NODE SYNCING' if coin == 'bch' else 'BITCOIN CORE SYNCING') in says().upper(), says())
        st['sync'] = {'warn': False}
        pg.live(st)
        told(lambda: word() == 'MINING' and not line.count() and abs(first()['y'] - was['y']) < 1.5)      # (its room goes a frame after it)
        check(f'{at}: and when it is over, the line and its room are gone', word() == 'MINING' and not line.count() and abs(first()['y'] - was['y']) < 1.5, (word(), says(), first(), was))
        check(f'{at}: no errors', not pg.errs, pg.errs[:2])
        pg.context.close()
    st = T.state('btc')
    st['trouble'] = {'what': 'node', 'sec': 560}
    for size, lang in (((1024, 768), 'en'), (PHONE, 'de'), (PHONE, 'ar')):
        pg = visit('btc', st, size, store={'ss_lang_v1': lang}, at='#wall', wait='[data-wall]')
        pg.wait_for_timeout(900)
        e = pg.locator('[data-wall-lost]')
        check(f'the wall says it, too ({lang}, {size[0]}x{size[1]})', e.count() == 1 and len(e.inner_text()) > 12 and e.evaluate('(x) => x.scrollWidth <= x.clientWidth + 1 && parseFloat(getComputedStyle(x).fontSize) >= 8.5'), e.count() and (e.inner_text(), e.evaluate('(x) => [x.scrollWidth, x.clientWidth, getComputedStyle(x).fontSize]')))
        pg.context.close()


def figures(visit):
    print('\n--- One NerdMiner, one Bitaxe, and a whole lot of hashrate', flush=True)
    for coin, hr, name, best, kind, day, wait_ in (('btc', 6.2e4, 'nerdminer', 3.2, 'NerdMiner', '<0.000001%', r'\d+B yrs'), ('btc', 1.2e12, 'bitaxe', 212e6, 'BitAxe Gamma', '0.000016%', r'16\.8K yrs'), ('bch', 6.2e4, 'nerdminer', 3.2, 'NerdMiner', '<0.000001%', r'1\.2B yrs'),
                                                   ('bch', 1.5e18, 'rental', 9e9, 'Braiins Rental', '100.000%', r'0\.4 hrs')):
        for size in (PHONE, SMALL):
            at = f'{coin} {name} {size[0]}x{size[1]}'
            pg = visit(coin, alone(coin, hr, name, best, kind), size, wait='.ss-card, .ss-card-chrome')
            i = card(pg, 'THE HUNT')
            t = re.sub(r'\s+', ' ', pg.locator('.ss-carousel > *').nth(i).inner_text())
            m = re.search(r'EXPECTED (.*?) YEARLY (.*?) DAILY (.*?) SATS/D (\S+)', t, re.I)
            check(f'{at}: what to expect, by the year and today', bool(m) and bool(re.fullmatch(wait_, m[1])) and m[3] == day and re.search(r'[1-9]', m[2]), m and m.groups())
            bad = pg.evaluate("""(i) => { const c = document.querySelectorAll('.ss-carousel > *')[i], g = [...c.querySelectorAll('div')].find((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length === 4 && /EXPECTED/i.test(e.innerText)); if (!g) return 'no such line';
              const out = []; for (const x of g.children) { const r = document.createRange(), b = x.getBoundingClientRect(); r.selectNodeContents(x); const w = r.getBoundingClientRect(), v = x.lastElementChild; r.selectNodeContents(v); if (w.left < b.left - 1 || w.right > b.right + 1) out.push([x.innerText, w.left - b.left, w.right - b.right]); if (r.getClientRects().length > 1 && new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1) out.push([v.innerText, 'two lines']); } return out; }""", i)
            check(f'{at}: each in its own place, on one line', bad == [], bad)
            pg.evaluate("(i) => { const c = document.querySelectorAll('.ss-carousel > *')[i]; [...c.querySelectorAll('*')].find((x) => !x.children.length && /tap for the reckoning/i.test(x.textContent)).click(); }", i)
            pg.wait_for_timeout(700)
            t = pg.evaluate('document.body.innerText')
            check(f'{at}: the Reckoning has no date that cannot be', 'First strike likely' in t and not re.search(r'Invalid Date|NaN|undefined|\d{7,}y', t) and not pg.errs, (re.findall(r'.{20}(?:Invalid Date|NaN|undefined|\d{7,}y).{10}', t.replace('\n', ' '))[:2], pg.errs[:2]))
            pg.context.close()


def case(visit):
    print('\n--- Room for every block you find', flush=True)
    for coin, looks in (('btc', ('classic', 'paper', 'steampunk')), ('bch', ('cash', 'greenback', 'vault', 'roll', 'jade', 'steampunk'))):
        for look in looks:
            bad = []
            for n, sizes in ((1, (PHONE,)), (2, (PHONE, SMALL, (430, 932))), (3, (PHONE, SMALL, (430, 932))), (137, (PHONE,))):
                for size in sizes:
                    st = T.state(coin, found=True)
                    b = st['blocks'][0]
                    st['blocks'] = [{**b, 'height': b['height'] - 97 * k, 'hash': format(k + 7, '064x'), 'ts': b['ts'] - k * 31 * 3600000, 'timestamp': b['ts'] - k * 31 * 3600000} for k in range(n)]
                    pg = visit(coin, st, size, theme=look, wait='.ss-card, .ss-card-chrome')
                    card(pg, 'CLAIM JUMPERS')
                    got = pg.evaluate("""() => { const c = document.querySelector('[data-case]'), q = c.getBoundingClientRect(); return [...c.querySelectorAll('[data-trophy]')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left - q.left), Math.round(q.right - r.right), Math.round(r.width), Math.round(r.height)]; }); }""")
                    if len(got) != min(n, 3) or any(a < -1 or z < -1 or w < 20 or h < 14 for a, z, w, h in got):
                        bad.append((n, size, got))
                    pg.context.close()
            check(f'{coin} {look}: one, two, three, and a hundred more', not bad, bad[:2])


def names(visit):
    print('\n--- Longer names, and where the ports lead', flush=True)
    for coin in ('btc', 'bch'):
        for size in (PHONE, SMALL):
            for lang in ('en', 'ar'):
                st = T.state(coin)
                for k, w in enumerate(st['workers']):
                    w['name'] = f'{st["payoutAddress"]}.Garage-Rack-{k + 1}-Antminer-S21-XP'
                pg = visit(coin, st, size, store={'ss_lang_v1': lang}, wait='.ss-card, .ss-card-chrome')
                i = pg.evaluate("() => [...document.querySelectorAll('.ss-carousel > *')].findIndex((c) => c.querySelector('[data-crew-totals]'))")
                pg.evaluate("(i) => { const c = document.querySelector('.ss-carousel'); c.scrollTo({ left: (getComputedStyle(c).direction === 'rtl' ? -1 : 1) * i * c.clientWidth, behavior: 'instant' }); }", i)
                pg.wait_for_timeout(450)
                out = pg.evaluate(OUT, [i, '[data-crew-totals] b'])
                four = pg.locator('[data-crew-totals] b').all_inner_texts()
                check(f'{coin} {size[0]}x{size[1]} {lang}: under The Crew everything stays on the card, and every figure is whole', not out and len(four) == 4 and pg.evaluate("() => [...document.querySelectorAll('[data-crew-totals] b')].slice(0, 3).every((b) => b.scrollWidth <= b.clientWidth + 1)"), (out, four))
                pg.context.close()
        st = T.state(coin)
        W0 = st['workers']
        st['workers'] = [{**copy.deepcopy(W0[k % 6]), 'name': f'{st["payoutAddress"]}.bitaxe-gamma-{k + 1}', 'live': {}, 'poolAlignment': {'status': 'unreachable'}} for k in range(8)]
        pg = visit(coin, st, PHONE, wait='.ss-card, .ss-card-chrome')
        pg.wait_for_timeout(300)
        cut = pg.evaluate("() => [...document.querySelectorAll('.ss-carousel .ls-list span[title]')].filter((e) => /bitaxe-gamma-\\d$/.test(e.textContent) && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)")
        check(f'{coin}: eight of a name can be told apart beside their NO API', not cut, cut)
        pg.context.close()
        # a port that is tapped: the address miners dial, which somebody typed into the Stratum card, and not the page's own
        for size in (PHONE, COMPUTER):
            pg = visit(coin, T.state(coin), size, store={'ss_stratum_host_v1': '192.168.50.228'}, wait='.ssdesk' if size[0] > 1000 else '.ss-card, .ss-card-chrome',
                       init="window.__c = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__c.push(t); return Promise.resolve(); } } }); const was = document.execCommand.bind(document); document.execCommand = (c, ...a) => { if (c === 'copy') window.__c.push(String((document.activeElement || {}).value || getSelection())); return was(c, ...a); };")
            n = pg.evaluate("() => { const l = [...document.querySelectorAll('footer .port, .ls-foot .port, .ls-foot-ports [role=button]')].filter((e) => e.getClientRects().length); l.forEach((e) => e.click()); return l.length; }")
            pg.wait_for_timeout(400)
            got = pg.evaluate('window.__c')
            check(f'{coin} {size[0]}x{size[1]}: each of its {n} ports copies the address that was set', n >= 2 and len(got) >= n and all('://192.168.50.228:' in x for x in got), got)
            pg.context.close()


# The phone is turned right after the page looked for the first time how wide it is, and before it listens to changes: nobody tells it
TURNED = """{ const real = window.matchMedia.bind(window), Q = '(max-width: 599px)'; let looked = false, turned = false; const ears = new Set();
  window.matchMedia = (q) => { const m = real(q); if (q.replace(/\\s/g, '') !== Q.replace(/\\s/g, '')) return m;
    return { media: q, get matches() { if (!looked) { looked = true; Promise.resolve().then(() => { turned = true; }); } return turned ? m.matches : !m.matches; },
      addEventListener: (t, f) => { ears.add(f); m.addEventListener(t, f); }, removeEventListener: (t, f) => { ears.delete(f); m.removeEventListener(t, f); } }; };
  window.__turned = () => [looked, turned, ears.size]; }"""


def turn(visit):
    print('\n--- A phone that is turned while the page loads', flush=True)
    for coin in ('btc', 'bch'):
        for size, want, what in ((PHONE, '.ss-carousel > *', 'upright'), ((844, 390), '.ssdesk .panel', 'on its side')):
            pg = visit(coin, T.state(coin), size, wait='body', init=TURNED)
            try:
                pg.wait_for_selector(want, state='attached', timeout=12000)
            except Exception:          # noqa: BLE001 (it is counted below)
                pass
            n, said = pg.locator(want).count(), pg.evaluate('document.body.innerText').strip()
            check(f'{coin}: turned {what}: its page is there, and not an empty one', n >= 5 and 'LONESTRIKE' in said.upper().replace(' ', '') and pg.evaluate('window.__turned().slice(0, 2)') == [True, True], (n, said[:80], pg.evaluate('window.__turned()')))
            # and every turn after that
            other = (844, 390) if size == PHONE else PHONE
            pg.set_viewport_size({'width': other[0], 'height': other[1]})
            pg.wait_for_timeout(900)
            n = pg.locator('.ssdesk .panel' if other[0] > 599 else '.ss-carousel > *').count()
            check(f'{coin}: and turned again, the other one', n >= 5 and not pg.errs, (n, pg.errs[:2]))
            pg.context.close()


def late(visit):
    print('\n--- No answer, or a late one', flush=True)
    for coin, theme in (('btc', None), ('btc', 'steampunk'), ('bch', None)):
        pg = visit(coin, T.state(coin), PHONE, theme=theme, wait='.ss-card, .ss-card-chrome')
        nobody, home = [], []
        pg.context.route('**/api/**', lambda r: r.abort() if home else nobody.append(r))                # the phone is away from home
        pg.reload()
        try:
            pg.wait_for_function("() => /CONNECTING TO POOL/i.test(document.body.innerText)", timeout=6000)
            said = True
        except Exception:          # noqa: BLE001 (it is counted below)
            said = False
        check(f'{coin} {theme or ""}: nothing answers: it says that it connects', said, pg.evaluate('document.body.innerText')[:90])
        home.append(True)
        for r in nobody:
            r.abort()
        pg.wait_for_timeout(300)
        pg.context.close()
    # only its first question takes its time: where the ports are others than it thinks, they are right as soon as it knows
    for size in (PHONE, COMPUTER):
        held = []
        pg = visit('btc', T.state('btc'), size, wait='.ssdesk' if size[0] > 1000 else '.ss-card, .ss-card-chrome')
        pg.context.route('**/api/ports', lambda r: held.append(r) if len(held) < 1 else r.fallback())
        pg.reload()
        pg.wait_for_selector('.ssdesk .panel' if size[0] > 1000 else '.ss-carousel > *', state='attached', timeout=12000)
        foot = lambda: ' '.join(pg.locator('.ls-foot .port, .ls-foot-ports [role=button], footer .port').all_inner_texts())          # noqa: E731
        was = foot()
        for r in held:
            r.fulfill(status=200, content_type='application/json', body='{"main":"32222","hobby":"32223","tls":"32224","nicehash":"32225","sv2":"32227","sv2Pubkey":"x","platform":"umbrel","coin":"btc"}')
        pg.wait_for_timeout(700)
        check(f'{size[0]}x{size[1]}: the cards are there before the ports, and then those are right', len(held) == 1 and '32222' not in was and all(x in foot() for x in ('32222', '32223', '32227')) and not pg.errs, (len(held), was, foot(), pg.errs[:2]))
        pg.context.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', required=True)
    ap.add_argument('--chrome')
    ap.add_argument('--webkit', action='store_true')
    ap.add_argument('--part', default='top,figures,case,names,turn,late')
    args = ap.parse_args()
    if not args.chrome and not args.webkit:
        ap.error('--chrome PATH or --webkit')
    t0 = time.time()
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)
        for part in args.part.split(','):
            {'top': top, 'figures': figures, 'case': case, 'names': names, 'turn': turn, 'late': late}[part](visit)
        browser.close()
    print(f'\nall passed ({time.time() - t0:.0f} s)' if not failures else f'\n{len(failures)} FAILED: ' + '; '.join(failures))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
