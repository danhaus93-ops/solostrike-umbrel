#!/usr/bin/env python3
"""An offline miner is taken off the list by hand (3.9.63), in a real browser. Gavin had given a Bitaxe a new name, and its old
one stood on The Crew beside it: "How about a delete button on the offline miner after its offline?"

  - The Crew has the button on each miner that is off and on no other: with a few miners, in the list of many, on a computer. It
    lies inside the miner's place, clear of its name, and a finger meets it. One that is just being started again has none
  - it asks first, with the miner's name. "No" sends nothing; "yes" sends that miner's full name and doesn't open its window
  - the miner's own window has it, too, and closes after it. If the server can't do it, that is said, and the miner stays
  - once it is off the list, the red line at the top that called it offline is gone as well
  - in every language, on a small phone and on a computer

  python3 tests/ui/test_remove_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit] [--quick]
"""
import argparse
import copy
import os
import sys
import time
from urllib.parse import quote

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

check = T.check
# the question it asks, answered here: window.__yes
ASK = "window.__asked = []; window.__said = []; window.__yes = false; window.confirm = (t) => { window.__asked.push(t); return window.__yes; }; window.alert = (t) => { window.__said.push(t); };"
# each button: whose, its word, whether it lies inside its miner's place and clear of the name, and whether a finger beside it still meets it
SEE = """(sel) => [...document.querySelectorAll('[data-remove]')].filter((e) => !e.classList.contains('big')).map((e) => {
  const g = document.createRange(); g.selectNodeContents(e); const t = g.getBoundingClientRect(), lines = new Set([...g.getClientRects()].map((q) => Math.round(q.top))).size;
  const r = e.getBoundingClientRect(), box = e.closest(sel), b = box.getBoundingClientRect(), at = (x, y) => document.elementFromPoint(x, y) === e;
  const own = [...box.querySelectorAll('b, .nm, span[title]')].filter((n) => n.textContent.trim()), names = own.map((n) => n.getBoundingClientRect());
  return { who: e.dataset.remove.split('.').pop(), word: e.textContent, inside: r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1, oneLine: lines === 1 && t.left >= r.left && t.right <= r.right,
    clear: names.every((n) => n.right <= r.left + 1 || n.left >= r.right - 1 || n.bottom <= r.top + 1 || n.top >= r.bottom - 1), room: own.every((n) => n.scrollWidth <= n.clientWidth + 1 || n.clientWidth >= 36), finger: at((r.left + r.right) / 2, r.top - 4) && at((r.left + r.right) / 2, r.bottom + 4) }; })"""
CREW = "() => { const c = document.querySelector('.ss-carousel'), e = [...c.children].findIndex((x) => /the crew/i.test(x.innerText)); if (e >= 0) c.scrollTo({ left: e * c.clientWidth, behavior: 'instant' }); }"
OPEN = "() => document.querySelectorAll('.ls-pop').length"


def off(st, *which, mins=12):
    now = int(time.time() * 1000)
    for i in which:
        st['workers'][i].update(status='offline', hashrate=0, hashrate5m=0, lastSeen=now - mins * T.MIN, live=None)
    return st


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--quick', action='store_true', help='three languages instead of all')
    args = ap.parse_args()
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)
        for coin in ('btc', 'bch'):
            for crew, gone, size in ((1, [0], (375, 812)), (2, [1], (375, 699)), (3, [2], (390, 844)), (6, [1, 4], (390, 844)), (6, [1, 4], (1366, 768))):
                desk = size[0] > 1000
                st = off(T.state(coin, crew=crew), *gone)
                names = [w['name'] for w in st['workers']]
                at = f'[{coin}] {crew} {"miner" if crew == 1 else "miners"}{" on a computer" if desk else ""}'
                pg = visit(coin, st, size=size, init=ASK, wait='.ssdesk .crew' if desk else '.ss-card')
                if not desk:
                    pg.evaluate(CREW)
                    pg.wait_for_timeout(400)
                got = pg.evaluate(SEE, '.miner' if desk else '[data-hero], .ls-crew-off')
                check(f'{at}: a button on each that is off, and on no other', sorted(g['who'] for g in got) == sorted(names[i].split('.')[-1] for i in gone), got)
                check('  in its place, on one line, clear of the name, and a finger meets it', got and all(g['inside'] and g['oneLine'] and g['clear'] and g['finger'] for g in got), got)
                pg.locator(f'[data-remove="{names[gone[0]]}"]').click()
                asked = pg.evaluate('() => window.__asked')
                check('  it asks first, by its name', len(asked) == 1 and names[gone[0]].split('.')[-1] in asked[0] and 'next share' in asked[0], asked)
                sent = lambda: [q for q, _ in pg.posts if '/remove/' in q]      # noqa: B023, E731
                check('  "no" sends nothing, and opens nothing', not sent() and pg.evaluate(OPEN) == 0, (sent(), pg.evaluate(OPEN)))
                pg.evaluate('() => { window.__yes = true; }')
                pg.locator(f'[data-remove="{names[gone[0]]}"]').click()
                pg.wait_for_timeout(250)
                check('  "yes" sends its full name, once, and opens nothing', sent() == [f'/api/miners/remove/{quote(names[gone[0]], safe="")}'] and pg.evaluate(OPEN) == 0, (sent(), pg.evaluate(OPEN)))
                now = copy.deepcopy(st)
                del now['workers'][gone[0]]
                pg.live(now)
                pg.wait_for_timeout(400)
                left = [g['who'] for g in pg.evaluate(SEE, '.miner' if desk else '[data-hero], .ls-crew-off')]
                shown = pg.evaluate("(n) => [...document.querySelectorAll('[data-hero], .miner, .ls-list span[title]')].some((e) => (e.dataset.hero || e.title || e.innerText).includes(n))", names[gone[0]].split('.')[-1])
                check('  and it is gone', left == [names[i].split('.')[-1] for i in gone[1:]] and not shown and not pg.errs, (left, shown, pg.errs))
                pg.context.close()

        for coin, size in (('btc', (390, 844)), ('bch', (1366, 768))):
            st, desk = off(T.state(coin), 3), size[0] > 1000
            who = st['workers'][3]['name']
            pg = visit(coin, st, size=size, init=ASK + 'window.__yes = true;', wait='.ssdesk .crew' if desk else '.ss-card')
            pg.evaluate("(n) => { const e = [...document.querySelectorAll('.ls-crew-off, .ssdesk .miner.off')].find((x) => x.innerText.includes(n)); e.click(); }", who.split('.')[-1])
            big = pg.locator('.ls-pop .ls-remove.big')
            big.wait_for(timeout=5000)
            box, pop = big.bounding_box(), pg.locator('.ls-pop').first.bounding_box()
            check(f"[{coin}] {size[0]} pixels: its own window has it, in full words, with what happens otherwise", big.inner_text().lower() == 'remove from the list' and box['height'] >= 36 and box['x'] >= pop['x'] and '24 hours after its last share' in pg.locator('.ls-pop').first.inner_text(), big.inner_text())
            pg.context.unroute('**/api/**')
            pg.context.route('**/api/**', lambda r: r.fulfill(status=500, content_type='application/json', body='{"ok":false}'))
            big.click()
            pg.wait_for_timeout(300)
            check("  the server can't: that is said, and the window stays", pg.evaluate('() => window.__said') == ['Did not work. Try again.'] and pg.evaluate(OPEN) == 1, (pg.evaluate('() => window.__said'), pg.evaluate(OPEN)))
            pg.context.unroute('**/api/**')
            pg.context.route('**/api/**', lambda r: r.fulfill(status=409, content_type='application/json', body='{"ok":false,"error":"online"}'))
            big.click()
            pg.wait_for_timeout(300)
            check('  it mines again by now: nothing to say, and the window closes', len(pg.evaluate('() => window.__said')) == 1 and pg.evaluate(OPEN) == 0 and not pg.errs, (pg.evaluate(OPEN), pg.errs))
            pg.context.close()
        pg = visit('btc', T.state('btc'), size=(390, 844), init=ASK)
        pg.evaluate("() => document.querySelector('.ls-list span[title$=\".s19xp\"]').click()")
        pg.locator('.ls-pop').first.wait_for()
        check('one that mines: neither on the card nor in its window', pg.locator('[data-remove]').count() == 0 and '24 hours after' not in pg.locator('.ls-pop').first.inner_text(), pg.locator('[data-remove]').count())
        pg.context.close()

        for size, crew in (((390, 844), 3), ((390, 844), 6), ((1366, 768), 6)):
            st = off(T.state('btc', crew=crew), 0, 1, 2)
            a, b, c = [w['name'] for w in st['workers'][:3]]
            st['care'] = {'doing': {a: {'phase': 'waiting', 'tries': 1}, b: {'phase': 'stuck', 'tries': 2}}, 'past': []}
            pg = visit('btc', st, size=size, wait='.ssdesk .crew' if size[0] > 1000 else '.ss-card')
            have = sorted(pg.evaluate("() => [...document.querySelectorAll('[data-remove]')].map((e) => e.dataset.remove)"))
            check(f'{size[0]} pixels, {crew} miners: one that is just being started again has none, one that needs its owner has', have == sorted([b, c]), have)
            pg.context.close()

        # the red line at the top, for one that went off while the page was open
        for crew in (1, 3):
            st = T.state('btc', crew=crew)
            pg = visit('btc', st, size=(390, 844), init=ASK)
            line = lambda: pg.locator('.ls-offline-alert').inner_text() if pg.locator('.ls-offline-alert').count() else ''      # noqa: B023, E731
            pg.live(st)
            pg.wait_for_timeout(200)
            dead = off(copy.deepcopy(st), 0)
            pg.live(dead)
            pg.wait_for_timeout(300)
            first = line()
            now = copy.deepcopy(dead)
            now['workers'].pop(0)
            pg.live(now)
            pg.wait_for_timeout(300)
            gone_ = line()
            pg.live(dead)      # a server that starts anew has its list again a moment later
            pg.wait_for_timeout(300)
            again = line()
            pg.live(st)
            pg.wait_for_timeout(300)
            back = line()
            check(f'{crew}: the red line goes with the miner, and is there again if the miner is', 'S19XP OFFLINE' in first.upper() and not gone_ and 'S19XP OFFLINE' in again.upper() and 'BACK ONLINE' in back.upper() and not pg.errs, (first, gone_, again, back, pg.errs))
            pg.context.close()

        words = set()
        for lang in (['en', 'de', 'ru'] if args.quick else T.LANGS):
            for crew, gone, size in ((3, [0, 1, 2], (360, 640)), (6, [0, 1, 2, 3, 4, 5], (360, 640)), (6, [0, 1, 2, 3, 4, 5], (1280, 800))):
                desk = size[0] > 1000
                pg = visit('btc', off(T.state('btc', crew=crew), *gone), size=size, store={'ss_lang_v1': lang}, wait='.ssdesk .crew' if desk else '.ss-card')
                if not desk:
                    pg.evaluate("() => { const c = document.querySelector('.ss-carousel'), e = c.querySelector('[data-remove]').closest('.ss-carousel > *'); c.scrollTo({ left: Math.abs(e.offsetLeft - c.firstElementChild.offsetLeft) * (document.dir === 'rtl' || getComputedStyle(c).direction === 'rtl' ? -1 : 1), behavior: 'instant' }); }")
                    pg.wait_for_timeout(250)
                got = pg.evaluate(SEE, '.miner' if desk else '[data-hero], .ls-crew-off')
                words |= {(lang, g['word']) for g in got}
                check(f'in {lang}, {crew} of them at {size[0]} by {size[1]}: it fits, and the name has room', len(got) == crew and all(g['inside'] and g['oneLine'] and g['clear'] and g['room'] for g in got) and not pg.errs, ([g for g in got if not (g['inside'] and g['oneLine'] and g['clear'] and g['room'])][:2], pg.errs))
                pg.context.close()
        check('each language has its own word for it', len({w for _, w in words}) >= len({x for x, _ in words}) - 1 and sum(w == 'REMOVE' for _, w in words) == 1, words)
        browser.close()
    print(f'\n{len(T.failures)} failed' if T.failures else '\nall passed')
    for f in T.failures:
        print('  -', f)
    return 1 if T.failures else 0


if __name__ == '__main__':
    sys.exit(main())
