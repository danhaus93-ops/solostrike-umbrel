"""Pulse's globe up close, in both apps (3.9.54): pools at one place are one marker with their number, and they come
apart the closer you look. Gavin: "The pulse globe doesnt let me zoom in!!!", and of the wall's lights for several
pools in one place: "Should we do this for the globe as well?"

  python3 test_globe_browser.py [--dist DIR] [--chrome PATH]

  - every pool that isn't on the back of the globe has a marker or is counted in one
  - two fingers bring it closer, as far as it goes; what is under them stays there; the page itself doesn't grow or turn
  - a tap on several goes closer, two taps go back, the wheel does both on a computer
  - it goes with the finger (until 3.9.54 it went the other way), up close exactly, and the globes that stand in
    something of their own stay inside of it
"""
import argparse
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

fails, SIZES = 0, None


def check(what, ok, got=''):
    global fails
    fails += not ok
    print(('  ok     ' if ok else '  FAIL   ') + what + ('' if ok else f'\n         {got!r}'), flush=True)


GLOBE = "[...document.querySelectorAll('canvas')].filter((c) => c._globeRotY !== undefined)[0]"
# the globe: where it is on the page, how far it is turned, and its markers: [x, y, how many, yours], also those of the back
SAY = f"""() => {{ const c = {GLOBE}; if (!c || !c._crowd || !c._globeShown) return null; const r = c.getBoundingClientRect(), k = r.width / c.offsetWidth;
  return {{ x: r.left, y: r.top, w: r.width, h: r.height, turn: c._globeRotY, zoom: c._globeZoom, all: c._crowd.reduce((n, p) => n + p.n, 0), groups: c._crowd.map((p) => p.n).sort((a, b) => b - a), shown: c._globeShown.map((p) => [r.left + p.x * k, r.top + p.y * k, p.n]), clip: ([...document.querySelectorAll('canvas')].find((e) => e._cut !== undefined) || {{ _cut: '' }})._cut }}; }}"""
CARD = "() => { const c = document.querySelector('.ss-carousel'); return c ? Math.round(c.scrollLeft / c.clientWidth) : null; }"
WHERE = [[40, -75], [40, -75], [40, -75], [50, 5], [50, 10], [45, 5], [35, -80], [35, 140], [-35, 150], [20, 80], None, None]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    args = ap.parse_args()
    args.webkit = False
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)
        for coin, theme, size in SIZES or (('btc', 'classic', (375, 812)), ('bch', 'cash', (390, 844)), ('btc', 'steampunk', (375, 812)), ('bch', 'jade', (375, 812)), ('btc', 'classic', (1280, 720)), ('bch', 'greenback', (1280, 720))):
            ns = T.pulse(int(time.time() * 1000))
            for i, loc in enumerate(WHERE):
                ns['peers'].append({**ns['peers'][-1], 'pubkey': f'x{i:03d}' * 8, 'alias': f'x{i}', 'isOwn': False, 'loc': loc})
            phone, pools = size[0] < 600, len(ns['peers'])
            print(f'{coin} {theme} at {size[0]}x{size[1]}, {pools} pools', flush=True)
            pg = visit(coin, {**T.state(coin), 'networkStats': ns}, size, theme=theme, store={'ss_performance_mode_v1': 'false', 'ss_pulse_anim_v1': 'globe'}, wait='.ss-card' if phone else '.ssdesk')
            if phone:
                pg.evaluate("() => { const c = document.querySelector('.ss-carousel'), i = [...c.children].findIndex((k) => /pulse/i.test(k.innerText) && k.querySelector('canvas')); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); }")
            else:
                pg.keyboard.press('ArrowRight')
            for _ in range(60):
                g = pg.evaluate(SAY)
                if g and g['shown'] and g['all'] == pools:
                    break
                pg.wait_for_timeout(250)
            # the side with New York and Europe to the front, and standing still while it is looked at
            pg.evaluate(f"() => {{ const c = {GLOBE}; c._globeRotY = 0.75; }}")
            pg.wait_for_timeout(400)
            g = pg.evaluate(SAY)
            check('every pool is there, and those in one place have their number', g['all'] == pools and g['groups'][0] >= 3 and g['groups'].count(1) >= 4 and abs(g['zoom'] - 1) < 1e-6, g)
            near = lambda g_, x, y: min(g_['shown'], key=lambda q: math.hypot(q[0] - x, q[1] - y))
            many = max(g['shown'], key=lambda q: q[2])
            if phone:
                card, s = pg.evaluate(CARD), pg.context.new_cdp_session(pg)
                s.send('Emulation.setTouchEmulationEnabled', {'enabled': True, 'maxTouchPoints': 5})

                def touch(kind, *pts, at=None):
                    s.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)], **({'timestamp': at} if at else {})})

                def still():
                    """what is drawn once nothing moves any more: without a graphics chip some looks draw three pictures a second"""
                    was = None
                    for _ in range(30):
                        now = pg.evaluate(SAY)
                        if was and now['shown'] == was['shown'] and now['zoom'] == was['zoom']:
                            break
                        was = now
                        pg.wait_for_timeout(350)
                    return now

                def pinch(x, y, a, b):
                    touch('touchStart', (x - a, y), (x + a, y))
                    for i in range(1, 11):
                        d = a * (b / a) ** (i / 10)
                        touch('touchMove', (x - d, y), (x + d, y))
                        pg.wait_for_timeout(20)
                    touch('touchEnd')
                    pg.wait_for_timeout(250)

                def tap(x, y, times=1):
                    # (told when, however long the page takes to get to it)
                    t = time.time()
                    for i in range(times):
                        touch('touchStart', (x, y), at=t + i * .16)
                        touch('touchEnd', at=t + i * .16 + .05)

                def swipe(dx, dy, on=False):
                    """one finger from the middle, or on the marker that is nearest to it; → how far that one went, held still at the end"""
                    x, y = g['x'] + g['w'] * .5, g['y'] + g['h'] * .5
                    a = pg.evaluate(SAY)
                    m = near(a, x, y)
                    if on:
                        x, y = m[0], m[1]
                    touch('touchStart', (x, y))
                    for i in range(1, 9):
                        touch('touchMove', (x + dx * i / 8, y + dy * i / 8))
                        pg.wait_for_timeout(16)
                    b = still()
                    q = near(b, m[0] + dx, m[1] + dy)
                    touch('touchEnd')
                    return round(q[0] - m[0], 1), round(q[1] - m[1], 1)
                right, down = swipe(40, 0), swipe(0, 30)
                check('it goes with the finger, to the side and down', 18 < right[0] < 46 and abs(right[1]) < 26 and 14 < down[1] < 36 and abs(down[0]) < 14, (right, down))
                pg.evaluate(f"(a) => {{ const c = {GLOBE}; c._globeRotY = a; }}", g['turn'])
                pg.wait_for_timeout(200)
                g = pg.evaluate(SAY)
                many = max(g['shown'], key=lambda q: q[2])
                x, y = many[0], many[1]
                pinch(x, y, 24, 60)
                a = pg.evaluate(SAY)
                at = near(a, x, y)
                check('two fingers bring it closer, and what is under them stays there', 2.1 < a['zoom'] < 2.9 and math.hypot(at[0] - x, at[1] - y) < 26, (a['zoom'], at, (x, y)))
                pinch(x, y, 20, 90)
                b = pg.evaluate(SAY)
                check('up close they come apart: every pool by itself', b['zoom'] <= 6.0001 and b['zoom'] > 5 and b['all'] == pools and b['groups'][0] == 1, (b['zoom'], b['groups']))
                close = swipe(40, 25, on=True)
                check('and goes with the finger as a map does', abs(close[0] - 40) < 2 and abs(close[1] - 25) < 2, close)
                check('the page has not grown, and it is the same card', pg.evaluate('() => visualViewport.scale') == 1 and pg.evaluate(CARD) == card, (pg.evaluate('() => visualViewport.scale'), pg.evaluate(CARD), card))
                if theme in ('steampunk', 'jade'):
                    check('its own frame keeps it inside', b['clip'].startswith('circle('), b['clip'])
                mx, my = g['x'] + g['w'] * .5, g['y'] + g['h'] * .8
                tap(mx, my, 2)
                pg.wait_for_timeout(1500)
                c = pg.evaluate(SAY)
                check('two taps, and it is as it was', abs(c['zoom'] - 1) < 1e-6 and c['all'] == pools and not c['clip'], (c['zoom'], c['clip']))
                pg.evaluate(f"(a) => {{ const c = {GLOBE}; c._globeRotY = a; }}", g['turn'])
                pg.wait_for_timeout(300)
                c = pg.evaluate(SAY)
                m = max(c['shown'], key=lambda q: q[2])
                tap(m[0], m[1])
                pg.wait_for_timeout(900)
                d = still()
                check('a tap on several goes closer', 2 < d['zoom'] < 2.4, (m, d['zoom']))
            else:
                page = pg.evaluate("() => document.querySelector('.ssdesk').innerText.slice(0, 200)")
                pg.mouse.move(many[0], many[1])
                for _ in range(8):
                    pg.mouse.wheel(0, -120)
                    pg.wait_for_timeout(30)
                pg.wait_for_timeout(250)
                a = pg.evaluate(SAY)
                check('the wheel brings it closer, and they come apart', a['zoom'] > 5 and a['groups'][0] == 1 and a['all'] == pools, (a['zoom'], a['groups']))
                for _ in range(9):
                    pg.mouse.wheel(0, 120)
                    pg.wait_for_timeout(30)
                pg.wait_for_timeout(250)
                b = pg.evaluate(SAY)
                check('and back, on the same page', abs(b['zoom'] - 1) < 1e-6 and pg.evaluate("() => document.querySelector('.ssdesk').innerText.slice(0, 200)")[:12] == page[:12], (b['zoom'],))
                pg.mouse.dblclick(g['x'] + g['w'] * .5, g['y'] + g['h'] * .5)
                pg.wait_for_timeout(1500)
                c = pg.evaluate(SAY)
                check('two clicks go closer', c['zoom'] > 2, c['zoom'])
            check('without an error', not pg.errs, pg.errs[:3])
            pg.context.close()
        browser.close()
    print('FAILED: ' + str(fails) if fails else 'all good')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
