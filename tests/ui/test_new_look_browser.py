#!/usr/bin/env python3
"""A new theme in the same page (3.9.56), in a real browser. Until then the page was loaded again for it, and the sound was
gone until the next tap. Now everything is drawn anew where it is, so nothing may be left over from the theme before:

  - each theme picked in Settings looks like the same theme on a page that was loaded with it, card by card
  - the page stays: the same document, no loading screen, one background, not more pictures than before
  - the sound goes on without another tap
  - many changes in a row leave nothing behind

  python3 tests/ui/test_new_look_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit] [--all] [--coin btc|bch]
"""
import argparse
import datetime
import io
import json
import os
import re
import sys

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402
from test_sounds_browser import LISTEN, SILENT  # noqa: E402

check = T.check
NOON = datetime.datetime(2026, 7, 7, 12, 0, 0)
THEMES = {'btc': ['classic', 'steampunk', 'holidays', 'galaxy', 'matrix', 'synth', 'arctic', 'blood', 'paper', 'emerald', 'sapphire'], 'bch': ['cash', 'steampunk', 'greenback', 'vault', 'roll', 'jade']}
# chance is the same on both pages, and nothing that moves is caught at another moment
STILL = """(() => { let s = 7; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  document.addEventListener('DOMContentLoaded', () => { const e = document.createElement('style'); e.textContent = '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }'; document.head.appendChild(e); }); })()"""
TO = "(i) => { const c = document.querySelector('.ss-carousel'); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); return c.children[i].getAttribute('data-card') || (c.children[i].querySelector('[data-lc]') || { getAttribute: () => '' }).getAttribute('data-lc') || ''; }"
# every word's and every box's colors, letters and pictures: what CSS and the components made of the theme
# (a chart's line under the mouse isn't the theme's: on a slow computer the mouse was still above one of the two)
DRESS = """() => [...document.querySelectorAll('.ss-carousel *, header *')].filter((e) => !e.closest('.ls-pop, canvas, .recharts-tooltip-cursor, .recharts-tooltip-wrapper, .recharts-active-dot')).map((e) => { const s = getComputedStyle(e); return [e.tagName, String(e.className.baseVal ?? e.className).slice(0, 60), s.color, s.backgroundColor, s.backgroundImage.slice(0, 200), s.borderTopColor, s.fontFamily.slice(0, 40), s.fill, s.stroke].join('|').replace(/url\\("#[^)]*\\)/g, 'url(#)'); })"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--all', action='store_true', help='every card of every theme, not some')
    ap.add_argument('--coin', default='')
    ap.add_argument('--out', default='')
    args = ap.parse_args()
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)

        def pick(pg, theme):
            """as somebody does it: Settings, Themes, a tap on it"""
            pg.locator('button', has_text='⚙').first.click()
            pg.locator('.ls-pop').first.wait_for()
            pg.locator('.ls-pop button').filter(has_text=re.compile('^Themes$', re.I)).first.click()
            pg.locator(f'[data-theme-tile="{theme}"]').click()
            pg.locator('.ls-pop').first.wait_for(state='detached')
            pg.soon = pg.evaluate("() => !!document.querySelector('.ss-carousel, .ssdesk')")      # no loading screen in between
            pg.wait_for_selector('.ss-card')
            pg.mouse.move(1, 1)
            pg.wait_for_timeout(1400)

        def cards(pg):
            n = pg.evaluate("() => document.querySelector('.ss-carousel').children.length")
            return range(n) if args.all else [0, 1, 2, 4, 5, 7, 9, 12, n - 1]

        def around(pg):
            for i in cards(pg):
                pg.evaluate(TO, i)
                pg.wait_for_timeout(120 if i != 5 else 1500)      # The Hunt's paintings come in one by one
            pg.evaluate(TO, 0)
            pg.wait_for_timeout(200)

        def shot(pg, i):
            name = pg.evaluate(TO, i)
            pg.wait_for_timeout(420)
            # (the card, without the dots below it: they light up when it is moved, and fade)
            box = pg.evaluate("(i) => { const k = document.querySelector('.ss-carousel').children[i], r = (k.querySelector('.ss-card') || k.firstElementChild || k).getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }", i)
            return name, Image.open(io.BytesIO(pg.screenshot(clip=box))).convert('RGB').resize((94, 140), Image.BOX)

        for coin in [args.coin] if args.coin else ['btc', 'bch']:
            st = T.state(coin)
            list_, plain = THEMES[coin], {'ss_hunt_anim_v1': 'pickaxe'}      # nothing is under way on the Hunt card but what a share brings
            print(f'[{coin}] each theme, picked and loaded')
            for k, theme in enumerate(list_):
                before = list_[k - 1] if k else list_[1]
                fresh = visit(coin, st, theme=theme, clock=NOON, init=STILL, store=plain)
                here = visit(coin, st, theme=before, clock=NOON, init=STILL, store=plain)
                around(here)                                 # everything of the theme before has been drawn once
                here.evaluate("() => { window.__stays = 1; }")
                pick(here, theme)
                around(here)
                around(fresh)
                same = [here.soon] + here.evaluate("() => [window.__stays === 1, document.documentElement.getAttribute('data-theme'), document.querySelectorAll('#ss-animated-bg').length, document.querySelectorAll('#ls-hall').length, document.querySelectorAll('canvas').length]")
                want = [True] + fresh.evaluate("() => [true, document.documentElement.getAttribute('data-theme'), document.querySelectorAll('#ss-animated-bg').length, document.querySelectorAll('#ls-hall').length, document.querySelectorAll('canvas').length]")
                a, b = here.evaluate(DRESS), fresh.evaluate(DRESS)
                odd = [(x, y) for x, y in zip(a, b) if x != y]
                worst = (0, '', None, None)
                for i in cards(here):
                    name, one = shot(here, i)
                    _, two = shot(fresh, i)
                    d = ImageChops.difference(one, two).convert('L').resize((13, 20), Image.BOX)
                    far = d.getextrema()[1]
                    if far > worst[0]:
                        worst = (far, f'{i} {name}', one, two)
                    if args.out and far > 10:
                        S = Image.new('RGB', (200, 140))
                        S.paste(one, (0, 0))
                        S.paste(two, (104, 0))
                        S.resize((800, 560)).save(f'{args.out}/{coin}-{theme}-{i}.png')
                check(f'{theme}, after {before}: the page stays, and nothing is there twice', same == want and not here.errs, (same, want, here.errs))
                check('  every word and box as on a page loaded with it', len(a) == len(b) and len(odd) <= 0.004 * len(a), (len(a), len(b), len(odd), odd[:3]))
                check(f'  every card looks the same: {worst[0]} of 255 at worst', worst[0] <= 12, worst[:2])
                fresh.context.close()
                here.context.close()

            print(f'[{coin}] the sound, and many changes')
            pg = visit(coin, st, init=(SILENT if args.webkit else '') + LISTEN, store={'ls_sounds_v1': json.dumps({'on': True, 'hit': True})})
            beat = lambda: (pg.evaluate('() => window.__heard.splice(0)'), pg.tell('BEATS', [[500, 1, 5e6, 0]]), pg.wait_for_timeout(1000), pg.evaluate('() => window.__heard.splice(0)'))[3]  # noqa: E731, B023
            pg.mouse.click(180, 300)
            pg.wait_for_timeout(500)
            pg.evaluate("() => { const W = window.WebSocket; window.__lines = []; window.WebSocket = class extends W { constructor(...a) { super(...a); window.__lines.push(this); } }; }")
            first = beat()
            pick(pg, 'steampunk')
            then = beat()
            check('it goes on, in the new theme\'s own voice, without another tap', first == [f'{"cash" if coin == "bch" else "btc"} hit'] and then == ['steam hit'] and pg.evaluate('() => window.__made') == 1, (first, then, pg.evaluate('() => window.__made')))
            n0 = pg.evaluate("() => document.querySelectorAll('canvas, video, iframe, body > *').length")
            for _ in range(3):
                for t in list_:
                    pg.evaluate("(t) => { localStorage.setItem('ss_theme_v1', t); window.dispatchEvent(new Event('ls-look')); }", t)
                    pg.wait_for_timeout(260)
            pick(pg, 'steampunk')
            n1 = pg.evaluate("() => document.querySelectorAll('canvas, video, iframe, body > *').length")
            check(f'{3 * len(list_)} changes in a row: nothing piles up, and it is still heard', n1 == n0 and beat() == ['steam hit'] and not pg.errs, (n0, n1, pg.errs[:3]))
            # a line to the pool that ends is made anew after some seconds: not one that a new look has let go of, or
            # every share would strike as often as there were looks
            pg.wait_for_timeout(4000)
            lines = pg.evaluate("() => window.__lines.filter((w) => w.readyState < 2).length")
            check('  one line to the pool, however many there were', lines == 1, lines)
            pg.context.close()
        browser.close()
    if T.failures:
        print(f'\n{len(T.failures)} failed')
        sys.exit(1)
    print('\nall passed')


if __name__ == '__main__':
    main()
