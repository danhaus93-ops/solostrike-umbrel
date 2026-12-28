"""One strike, one share (3.9.54): The Hunt of the built dashboard, in both apps, with shares landing. Gavin: "Should the
sound be in synch with the lightening strikes?", "Should we have the pick axe strike and bolts match the actual
shares?" and "Can it also include the shares difficulty?"

  python3 test_hunt_shares_browser.py [--dist DIR] [--chrome PATH]

  - without a share nothing strikes, and nothing is heard
  - every share strikes at its moment, with its difficulty, and is heard then; several at once say how many they are
  - a new best is gold; a rental's shares are all there, at most three strikes a second
  - in Performance Mode nothing moves, and the shares are still heard
  - on a rental's card, in every look: its own shares and not your home miners', each as it lands. "Should all the
    rental cards for all themes both apps also show each shares difficulty?" And each sounds like that picture: "Make
    each themes rental share sound match?"
"""
import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

fails, ONLY = 0, None


def check(what, ok, got=''):
    global fails
    fails += not ok
    print(('  ok     ' if ok else '  FAIL   ') + what + ('' if ok else f'\n         {got!r}'), flush=True)


# what rose from a strike and what was heard, each with its moment
WATCH = """() => { window.__log = []; window.addEventListener('ls-sound', (e) => window.__log.push(['sound', performance.now(), e.detail.kind, e.detail.how || '']));
  new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) window.__log.push(['said', performance.now(), n.innerText.replace(/\\s+/g, ' ').trim(), n.className]); }).observe(document.querySelector('[data-hunt-said]'), { childList: true }); }"""
LOG = '() => window.__log.splice(0)'
LOOKS = [('btc', t, a) for t, a in (('classic', 'lightning'), ('classic', 'pickaxe'), ('classic', 'noncefield'), ('classic', 'ticker'), ('steampunk', 'lightning'), ('steampunk', 'pickaxe'), ('paper', 'lightning'), ('holidays', 'pickaxe'))] \
    + [('bch', t, a) for t, a in (('cash', 'lightning'), ('cash', 'pickaxe'), ('greenback', 'lightning'), ('vault', 'pickaxe'), ('roll', 'lightning'), ('jade', 'lightning'))]
RENTALS = [('btc', 'classic', (375, 812), 0), ('btc', 'steampunk', (375, 812), 0), ('btc', 'paper', (1280, 720), 0), ('btc', 'classic', (1280, 720), 1), ('bch', 'cash', (375, 812), 0), ('bch', 'steampunk', (375, 812), 0),
           ('bch', 'greenback', (375, 812), 0), ('bch', 'vault', (375, 812), 0), ('bch', 'roll', (390, 660), 0), ('bch', 'jade', (375, 812), 0), ('bch', 'greenback', (1280, 720), 0), ('bch', 'roll', (1280, 720), 1)]
CARD = {'btc classic': 'crystal', 'btc paper': 'crystal', 'btc steampunk': 'mole', 'bch cash': 'crystal', 'bch steampunk': 'zap', 'bch greenback': 'iron', 'bch vault': 'tumbler', 'bch roll': 'chips', 'bch jade': 'stone'}      # what is heard with it
LATE = 1100      # ms a strike may be late on a computer without a graphics chip


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    args = ap.parse_args()
    args.webkit = False
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)

        def hunt(coin, theme, anim, still=False):
            st = T.state(coin)
            st['hashrate'] = {**st['hashrate'], 'current': 22.8e12}
            st['blocks'], st['bestshare'] = [], 1.1e9
            pg = visit(coin, st, theme=theme, holiday='christmas' if theme == 'holidays' else None, wait='[data-hunt-view]', store={
                'ss_performance_mode_v1': 'true' if still else 'false', 'ss_hunt_anim_v1': anim, 'ls_sounds_v1': json.dumps({'on': True, 'vol': 70, 'night': False, 'hit': True})})
            pg.evaluate("() => { const c = document.querySelector('.ss-carousel'), i = [...c.children].findIndex((k) => k.querySelector('[data-hunt-view]')); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); }")
            pg.wait_for_timeout(1800)
            pg.mouse.click(180, 5)      # a browser lets a page be heard once it was tapped
            pg.evaluate(WATCH)
            return pg

        def land(pg, beats, wait):
            """beats: [[in ms, how many, how good, a new best], …] → what came, from now on"""
            t0 = pg.evaluate('performance.now()')
            pg.tell('BEATS', beats)
            pg.wait_for_timeout(wait)
            return [[x[0], round(x[1] - t0), *x[2:]] for x in pg.evaluate(LOG)]

        for coin, theme, anim in LOOKS if ONLY is None else ONLY:
            print(f'{coin} {theme}, {anim}', flush=True)
            pg = hunt(coin, theme, anim)
            pg.wait_for_timeout(2500)
            quiet = pg.evaluate(LOG)
            check('without a share nothing strikes', quiet == [], quiet)
            log = land(pg, [[900, 1, 9100, 0], [1800, 9, 7.2e6, 0], [2700, 1, 2.4e9, 1]], 2700 + LATE + 300)
            said, heard = [x for x in log if x[0] == 'said'], [x for x in log if x[0] == 'sound']
            check('three times it does, with what each share was worth', [x[2] for x in said] == ['9.1K', '7.2M +8', '2.4G'], said)
            check('each at its moment', len(said) == 3 and all(-30 <= x[1] - due < LATE for x, due in zip(said, (900, 1800, 2700))), said)
            hits = [x for x in heard if x[2] == 'hit']
            check('and heard at that moment', len(hits) >= 2 and all(min(abs(h[1] - due) for due in (900, 1800, 2700)) < LATE for h in hits) and hits[0][1] - 900 >= -30, heard)
            check('the new best is gold, and has its own sound', len(said) == 3 and 'best' in said[2][3].split() and 'best' not in said[0][3].split() and any(x[2] == 'best' for x in heard), (said, heard))
            if (coin, theme, anim) in (('btc', 'classic', 'lightning'), ('btc', 'steampunk', 'pickaxe'), ('bch', 'vault', 'pickaxe'), ('bch', 'greenback', 'lightning')):
                log = land(pg, [[600 + i * 345, 30, 5e7 * (1 + i), 0] for i in range(12)], 600 + 12 * 345 + LATE)
                said = [x for x in log if x[0] == 'said']
                # (a slow machine may miss one of them, and says its shares with the next)
                check('a rental: every share is on one of the strikes', 9 <= len(said) <= 12 and sum(1 + int((x[2].split(' +') + ['0'])[1]) for x in said) == 360, said)
            check('without an error', not pg.errs, pg.errs[:3])
            pg.context.close()

        for coin, theme, anim in () if ONLY == [] else (('btc', 'classic', 'lightning'), ('bch', 'jade', 'pickaxe')):
            print(f'{coin} {theme} in Performance Mode', flush=True)
            pg = hunt(coin, theme, anim, still=True)
            log = land(pg, [[600, 1, 9100, 0], [1200, 3, 7.2e6, 0]], 1200 + LATE)
            check('nothing strikes, and the shares are heard', not [x for x in log if x[0] == 'said'] and len([x for x in log if x[0] == 'sound' and x[2] == 'hit']) == 2 and not pg.errs, (log, pg.errs[:2]))
            pg.context.close()
        def rental(coin, theme, size, store=None, wait='.rent-said'):
            st, now = T.state(coin), int(time.time() * 1000)
            name = f"{st['payoutAddress']}.braiins"
            top = [9.7e9, 4.4e9, 2.1e9]
            st['rentals'] = [{'name': name, 'kind': 'braiins', 'proto': 'sv2', 'since': now - 1020e3, 'last': now, 'hashrate': 70.5e15, 'average': 69e15, 'accepted': 40, 'rejected': 0, 'work': 1.6e10, 'share': .99, 'blocks': [],
                              'vault': {'since': now - 1020e3, 'work': 1.6e10, 'top': top, 'deep': {'7': 30, '8': 7, '9': 3}}, 'tries': [[i + 1, 3e7 + i] for i in range(37)] + [[38 + i, d] for i, d in enumerate(top[::-1])]}]
            pg = visit(coin, st, size, theme=theme, store={'ss_performance_mode_v1': 'false', 'ls_sounds_v1': json.dumps({'on': True, 'vol': 70, 'night': False, 'hit': True}), **(store or {})}, wait=wait)
            if size[0] < 600 and not store:
                pg.evaluate("() => { const c = document.querySelector('.ss-carousel'), i = [...c.children].findIndex((k) => k.querySelector('.rent-said')); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); }")
            pg.mouse.click(180, 5)      # (heard once it was tapped; on the wall a tap goes to the picture before)
            for _ in range(8):      # there it is one of its pictures
                if pg.locator('.rent-said').count():
                    break
                pg.keyboard.press('ArrowRight')
                pg.wait_for_timeout(400)
            pg.wait_for_timeout(2000)
            pg.evaluate(WATCH.replace('[data-hunt-said]', '.rent-said'))
            return pg, name

        for coin, theme, size, wall in RENTALS:
            print(f'{coin} {theme}: a rental at {size[0]}x{size[1]}' + (' on the wall' if wall else ''), flush=True)
            pg, name = rental(coin, theme, size, {'ls_wall_v1': json.dumps({'on': True, 'every': 0, 'night': False})} if wall else None, '[data-wall]' if wall else '.rent-said')
            log = land(pg, [[1000, 3, 9100, 0], [1900, 2, 4.1e7, 0, [[name, 1, 4.1e7]]], [2800, 5, 6.2e9, 0, [[f'{name}2', 1, 5e6], [name, 3, 6.2e9]]]], 2800 + LATE)
            said = [x for x in log if x[0] == 'said']
            check('its own shares and nobody else\'s, each with its difficulty', [x[2] for x in said] == ['41M', '6.2G +2'], said)
            check('  each at its moment, the great one in gold', len(said) == 2 and all(-60 <= x[1] - due < LATE for x, due in zip(said, (1900, 2800))) and 'gold' in said[1][3] and 'gold' not in said[0][3], said)
            heard = [x for x in log if x[0] == 'sound' and x[2] == 'hit']
            check(f"  and heard as the card's own sound ({CARD[f'{coin} {theme}']}), a share of your own miners not at all", [x[3] for x in heard] == [CARD[f'{coin} {theme}']] * 2 and all(-60 <= x[1] - due < LATE for x, due in zip(heard, (1900, 2800))), [x for x in log if x[0] == 'sound'])
            pg.tell('BEATS', [[700, 2, 3.3e8, 0, [[name, 2, 3.3e8]]]])
            for _ in range(24):      # it comes up in a tenth of a second, on a slow machine later
                pg.wait_for_timeout(150)
                if pg.evaluate("() => { const e = [...document.querySelectorAll('.rent-said .hunt-said')].at(-1); return !!e && Number(getComputedStyle(e).opacity) > .9; }"):
                    break
            k = pg.evaluate("""() => { const e = [...document.querySelectorAll('.rent-said .hunt-said')].at(-1), b = document.querySelector('.rent-said').getBoundingClientRect(); if (!e) return null; const r = e.getBoundingClientRect(), c = getComputedStyle(e);
              return { in: r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 4 && r.bottom <= b.bottom + 1, px: r.height, seen: Number(c.opacity) > 0.5 && r.width > 20, box: [b.left, b.top, b.width, b.height].map(Math.round), at: [r.left, r.top, r.width, r.height].map(Math.round) }; }""")
            check('  on its picture, large enough to read', bool(k) and k['in'] and k['seen'] and k['px'] >= 11, k)
            check('  without an error', not pg.errs, pg.errs[:3])
            pg.context.close()
        browser.close()
    print('FAILED: ' + str(fails) if fails else 'all good')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
