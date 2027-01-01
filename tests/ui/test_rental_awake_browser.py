#!/usr/bin/env python3
"""A rental's card goes on striking, whatever happens to the page (3.9.71), on the built dashboard in both apps.
Gavin: "The pick axes have stopped striking the block on the rental card!"

  python3 test_rental_awake_browser.py [--dist DIR] [--chrome PATH | --webkit] [--coin btc|bch]

  - a picture that got lost on its way is asked for again; until it is here, a plain pickaxe strikes. (Until 3.9.71 it
    was the one part without a plain shape, and nobody asked again: no pickaxe for as long as the page was open)
  - a frame that was asked for and never came, and a card that isn't told it is in view again: the next shares strike
  - a new best, told as five figures, doesn't take the strikes with it that are on their way
  - where the device asks for less motion a share's strike is there for a moment and stands still, in every look; in
    Performance Mode there is none
"""
import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

fails = 0
# each blow of a pickaxe: it is drawn from a picture or a sheet of this size, and no other part is. A new one after some
# frames without it: by the clock alone, a machine without a graphics chip made two out of one whenever a frame took long
INIT = """(() => {
  const P = CanvasRenderingContext2D.prototype, own = P.drawImage, next = window.requestAnimationFrame.bind(window); let last = -1e9, frame = 0, at = -9; window.__blows = []; (function tick() { frame++; next(tick); })(); window.__said = [];
  const look = (im) => { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); own.call(x, im, 0, 0, 8, 8); return [...x.getImageData(0, 0, 8, 8).data].join(); };
  P.drawImage = function (im, ...a) { if (im && (im.naturalWidth || im.width) === 412 && (im.naturalHeight || im.height) === 480 && this.canvas.isConnected) { const t = performance.now(); if (t - last > 140 && frame - at > 3) window.__blows.push([t, look(im)]); last = t; at = frame; } return own.call(this, im, ...a); };
  const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => raf(window.__lose ? () => {} : f);
  const IO = window.IntersectionObserver; window.__views = []; window.IntersectionObserver = class extends IO { constructor(f, o) { super(f, o); this.tell = f; } observe(e) { window.__views.push([this, e]); super.observe(e); } };
})();"""
SAID = "() => new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) window.__said.push([performance.now(), n.innerText.replace(/\\s+/g, ' ').trim()]); }).observe(document.querySelector('.rent-said'), { childList: true })"
# every picture there is on the card within so many ms, one after the other
TURNS = """(ms) => new Promise((done) => { const t0 = performance.now(), look = LOOK, out = []; const step = () => { const h = look(); if (out.at(-1) !== h) out.push(h); performance.now() - t0 < ms ? requestAnimationFrame(step) : done(out); }; step(); })"""
PICTURE = """() => { const c = document.querySelector('.rent-said').closest('.mc, .vc').querySelector('canvas'), o = document.createElement('canvas'); o.width = 90; o.height = 120; o.getContext('2d').drawImage(c, 0, 0, 90, 120);
  let h = 0; for (const v of o.getContext('2d').getImageData(0, 0, 90, 120).data) h = (h * 31 + v) | 0; return h; }"""
LOOKS = [('btc', 'classic'), ('btc', 'steampunk'), ('btc', 'paper'), ('bch', 'cash'), ('bch', 'steampunk'), ('bch', 'greenback'), ('bch', 'vault'), ('bch', 'roll'), ('bch', 'jade')]
TOP = [9.7e9, 4.4e9, 2.1e9]


def check(what, ok, got=''):
    global fails
    fails += not ok
    print(('  ok     ' if ok else '  FAIL   ') + what + ('' if ok else f'\n         {got!r}'), flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true')
    ap.add_argument('--coin', choices=('btc', 'bch'))
    args = ap.parse_args()
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)

        def state(coin, top=None, more=()):
            st, now, top = T.state(coin), int(time.time() * 1000), top or TOP
            st['rentals'] = [{'name': f"{st['payoutAddress']}.braiins", 'kind': 'braiins', 'proto': 'sv2', 'since': 1700000000000, 'last': now, 'hashrate': 70.5e15, 'average': 69e15, 'accepted': 40, 'rejected': 0, 'work': 1.6e10, 'share': .99,
                              'blocks': [], 'vault': {'since': 1700000000000, 'work': 1.6e10, 'top': top, 'deep': {'7': 30, '8': 7, '9': 3}}, 'tries': [[i + 1, 3e7 + i] for i in range(40)] + [[41 + i, d] for i, d in enumerate(more)]}]
            return st

        def card(coin, theme, lost=False, **store):
            """the page with the rental's card in view. lost: the pickaxe's picture doesn't get through, for as long as pg.barred"""
            st = state(coin)
            pg = visit(coin, st, theme=theme, store={'ss_performance_mode_v1': 'false', **store}, init=INIT, wait='.rent-said')
            pg.name, pg.asked, pg.barred = st['rentals'][0]['name'], [], lost
            if lost:
                def way(r):
                    pg.asked.append(r.request.url.split('/')[-1])
                    r.abort() if pg.barred else r.continue_()
                pg.context.route('**/block/pick.webp*', way)
                pg.reload()
                pg.wait_for_selector('.rent-said')
            pg.wait_for_timeout(1800)
            pg.evaluate(SAID)
            return pg

        def share(pg, d=8.4e8, wait=2300):      # (without a graphics chip it can come a good second late)
            """a share of it lands in 0.7 s: → how many blows were seen, what was said, and what the pickaxe looked like"""
            pg.evaluate('() => { window.__blows.length = window.__said.length = 0; }')
            pg.tell('BEATS', [[700, 1, d, 0, [[pg.name, 1, d]]]])
            pg.wait_for_timeout(wait)
            b, s = pg.evaluate('[window.__blows, window.__said]')
            return len(b), [x[1] for x in s], b[0][1] if b else ''

        def done(pg):
            check('  without an error', not pg.errs, pg.errs[:3])
            pg.context.close()

        for coin, theme in [x for x in (('btc', 'classic'), ('bch', 'cash')) if args.coin in (None, x[0])]:
            print(f"{coin} {theme}: the pickaxe's picture gets lost on its way", flush=True)
            pg = card(coin, theme, lost=True)
            first = share(pg)
            check('a share strikes all the same, with a plain one', first[0] == 1, first)
            pg.barred, n = False, len(pg.asked)
            for _ in range(60):
                if len(pg.asked) > n:
                    break
                pg.wait_for_timeout(250)
            pg.wait_for_timeout(700)
            check('the picture is asked for again, and not out of what the browser has kept', len(pg.asked) == n + 1 and n <= 3 and len({*pg.asked}) == n + 1 and all('again=' in x for x in pg.asked[1:]), pg.asked)
            later = share(pg)
            check('and is there from then on', later[0] == 1 and later[2] != first[2], (later[0], later[2] == first[2]))
            pg.wait_for_timeout(6000)
            check('and then left alone', len(pg.asked) == n + 1, pg.asked)
            done(pg)

        for coin, theme in [x for x in LOOKS if args.coin in (None, x[0])]:
            print(f'{coin} {theme}', flush=True)
            block = theme in ('classic', 'paper', 'cash')
            pg = card(coin, theme)
            got = share(pg)
            check('a share strikes', got[1] == ['840M'] and got[0] == block, got[:2])
            # a frame that never comes
            pg.evaluate('() => { window.__lose = true; }')
            lost = share(pg)
            pg.evaluate('() => { window.__lose = false; }')
            check('(one is lost: nothing is seen of it)', lost[1] == [] and lost[0] == 0, lost[:2])
            share(pg)
            got = share(pg)
            check('a frame that never came: the next but one is seen again', got[1] == ['840M'] and got[0] == block, got[:2])
            # the phone says it is out of view, and nothing after that
            pg.evaluate("() => { const c = document.querySelector('.rent-said').closest('.mc, .vc').querySelector('canvas'); for (const [o, e] of window.__views) if (e === c) o.tell([{ isIntersecting: false, target: e }]); }")
            lost = share(pg)
            check('(out of view, as it is told: nothing strikes)', lost[1] == [], lost[:2])
            pg.live(state(coin))
            pg.wait_for_timeout(300)
            got = share(pg)
            check('with the next numbers it sees for itself that it is in view', got[1] == ['840M'], got[:2])
            # a new best: its beat says 12313000000, the pool's numbers 12312600123
            pg.evaluate('() => { window.__blows.length = window.__said.length = 0; }')
            pg.tell('BEATS', [[300, 1, 1.2313e10, 1, [[pg.name, 1, 1.2313e10]]], [1700, 1, 5.5e7, 0, [[pg.name, 1, 5.5e7]]]])
            pg.wait_for_timeout(1000)
            pg.live(state(coin, [12312600123, *TOP[:2]], (12312600123,)))
            pg.wait_for_timeout(4200)
            b, s = pg.evaluate('[window.__blows.length, window.__said.map((x) => x[1])]')
            check('after a new best the next one strikes as well, and the best only once', s == ['12.3G', '55M'] and b == 2 * block, (s, b))
            done(pg)

            pg = card(coin, theme)
            pg.emulate_media(reduced_motion='reduce')
            pg.wait_for_timeout(900)
            rest = pg.evaluate(PICTURE)
            t0 = pg.evaluate('() => { window.__blows.length = window.__said.length = 0; return performance.now(); }')
            pg.tell('BEATS', [[900, 1, 8.4e8, 0, [[pg.name, 1, 8.4e8]]]])
            turns = pg.evaluate(TURNS.replace('LOOK', PICTURE), 3200)      # (the Iron Mole keeps a mark of every share)
            b, s = pg.evaluate('[window.__blows.map((x) => x[0]), window.__said.map((x) => x[1])]')
            check('less motion: what it was worth is said, as it lands and not before', s == ['840M'] and all(x - t0 > 890 for x in b), (s, [x - t0 for x in b]))
            check('  the strike is there, stands still, and is gone again' if block else '  and nothing moves', (len(turns) == 3 and turns[0] == turns[2] == rest if block else len(turns) <= 3) and len(b) == block, (len(turns), len(b), turns[0] == rest, turns[-1] == rest))
            done(pg)

        print('Performance Mode: nothing strikes', flush=True)
        pg = card(*(('bch', 'cash') if args.coin == 'bch' else ('btc', 'classic')), ss_performance_mode_v1='true')
        rest, got = pg.evaluate(PICTURE), share(pg)
        check('neither a blow nor a word', got[:2] == (0, []) and pg.evaluate(PICTURE) == rest, got[:2])
        done(pg)
        browser.close()
    print(f'{fails} FAILED' if fails else 'all good')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
