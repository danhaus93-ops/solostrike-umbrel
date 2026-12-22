#!/usr/bin/env python3
"""The Strike Force card in the Christmas look, in a real browser: the dashboard
built once, against a stand-in API with a rental running, in Chrome.

    python3 tests/ui/test_strike_force_xmas_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]

What it checks (3.9.30), on a phone-sized window:
  - Christmas, decorations Full: snow falls through the card's sky, the aurora
    is red and green (none of the usual spectrum), every jet trails red or
    green smoke, the share bars are candy canes, and your best is gold
    everywhere in the card. The shuttle still flies the difficulty line; Santa
    stays in the decorations' own sky (nothing new in the card).
  - Static Mode switched on while the card is showing takes all of that down
    (the holiday decorations stop), and switched off brings it back.
  - Decorations Lights (nothing falling): candy canes, trails and the red and
    green aurora, but no snow. Calm: half the snow.
  - Any other look: the card exactly as before (grey bars, the theme's accent
    for your best, the spectrum aurora, no snow, no trails).
"""
import argparse
import functools
import http.server
import json
import random
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

HOST = 'sfx.lonestrike.test'
GOLD = 'rgb(255, 213, 74)'
CANE_RED = 'rgb(224, 38, 47)'
CANE_WHITE = 'rgb(244, 239, 230)'
GREY = 'rgb(139, 144, 152)'
SPECTRUM = ('#36e0ff', '#ff6bd0', '#b06bff', '#36c9ff', '#9b5cff')
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


def state():
    now = int(time.time() * 1000)
    addr = 'bc1qexampleexampleexampleexampleexample0'
    g = random.Random(5)
    sdiffs = [round(1.25e6 / max(g.random(), 2e-6)) for _ in range(300)]
    rental_hr, secs = 1.05e15, 2.6 * 3600
    workers = [{'name': f'{addr}.rig1', 'status': 'online', 'hashrate': 1.21e12, 'hashrate5m': 1.21e12,
                'hashrate1h': 1.21e12, 'shares': 1000, 'rejected': 0, 'lastSeen': now - 4000,
                'bestshare': 2.4e8, 'minerType': 'Bitaxe Gamma'},
               {'name': f'{addr}.braiins', 'status': 'online', 'hashrate': rental_hr, 'hashrate5m': rental_hr,
                'hashrate1h': rental_hr, 'lastSeen': now - 1500, 'minerType': 'Braiins Rental',
                'shareEvents': {'port': 4334, 'protocol': 'sv1', 'accepted': 1834, 'rejected': 3, 'stale': 1,
                                'firstSeen': now - secs * 1000, 'bestSinceReset': max(sdiffs), 'bestSdiff': max(sdiffs),
                                'sdiffSum': rental_hr * secs / 4294967296, 'recentSdiffs': sdiffs}}]
    hist = [{'ts': now - (90 - i) * 60000, 'hr': rental_hr} for i in range(90)]
    return {'status': 'running', 'payoutAddress': addr,
            'network': {'height': 927011, 'difficulty': 1.48e14, 'hashrate': 1.06e21}, 'prices': {'USD': 46500},
            'netBlocks': [], 'blocks': [], 'workers': workers, 'blockReward': {'totalBtc': 3.1562},
            'hashrate': {'current': rental_hr, 'history': hist, 'week': hist}, 'bestshare': max(sdiffs),
            'shares': {'acceptedCount': 3000, 'rejectedCount': 2, 'sps1m': 0.4}}


# What the card shows, read in one go.
LOOK = """() => {
  const card = document.querySelector('.cs-card');
  if (!card) return null;
  const cs = (q) => { const e = card.querySelector(q); return e ? getComputedStyle(e) : null; };
  const bar = cs('.cs-bar:not(.cs-best)'), best = cs('.cs-bar.cs-best');
  const top1 = cs('.sf-row.first .sf-track i'), top2 = cs('.sf-row:not(.first) .sf-track i');
  const aur = card.querySelector('.cs-aurora');
  const curtains = [...card.querySelectorAll('.cs-curtain')].map((c) => c.getAttribute('style') || '');
  const trails = [...card.querySelectorAll('.cs-jtrail path')].map((p) => p.getAttribute('fill'));
  const stops = (id) => [...document.querySelectorAll('#' + id + ' stop')].map((s) => s.getAttribute('stop-color'));
  const flake = card.querySelector('.cs-flake');
  return {
    xmasClass: card.classList.contains('cs-xmas'),
    aurora: aur ? (aur.dataset.look || '') : null, curtains,
    flakes: card.querySelectorAll('.cs-snow .cs-flake').length,
    flakeY: flake ? flake.getBoundingClientRect().y : null,
    trails, jets: card.querySelectorAll('.cs-jet').length, jt0: stops('cs-jt0'), jt1: stops('cs-jt1'),
    shuttle: !!card.querySelector('.cs-ship svg, .cs-ship img, .cs-ship > div'),
    bars: card.querySelectorAll('.cs-bar').length,
    barBg: bar && bar.backgroundColor, barImg: bar && bar.backgroundImage,
    bestBg: best && best.backgroundColor,
    big: cs('.cs-big') && cs('.cs-big').color, bestShare: cs('.cs-kv .v.am') && cs('.cs-kv .v.am').color,
    top1: top1 && top1.backgroundColor, top2Img: top2 && top2.backgroundImage, top2Bg: top2 && top2.backgroundColor,
    swShareImg: cs('.cs-sw-share') && cs('.cs-sw-share').backgroundImage,
    swShareBg: cs('.cs-sw-share') && cs('.cs-sw-share').backgroundColor,
    swBest: cs('.cs-sw-best') && cs('.cs-sw-best').backgroundColor,
    theme: document.documentElement.getAttribute('data-theme'),
  };
}"""

# A color or size in the card still on its way to its new value?
FADING = """() => document.querySelector('.cs-card').getAnimations({ subtree: true })
  .some((a) => a instanceof CSSTransition && a.playState !== 'finished')"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', required=True)
    ap.add_argument('--chrome', default=None)
    args = ap.parse_args()

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    srv.daemon_threads = True
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{HOST}:{port}/'
    st = state()
    ports = {'main': '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336',
             'platform': 'umbrel', 'coin': 'btc'}

    def api(r):
        p = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
        body = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress'], 'privateMode': False},
                '/api/ports': ports, '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': 'btc'}}.get(p, {})
        r.fulfill(status=200, content_type='application/json', body=json.dumps(body))

    def ws(sock):
        sock.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))

    with sync_playwright() as pw:
        launch = {'headless': True, 'args': [
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--no-first-run',
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}
        if args.chrome:
            launch['executable_path'] = args.chrome
        browser = pw.chromium.launch(**launch)

        def open_card(theme, decor=None):
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                                      reduced_motion='no-preference')
            ctx.add_init_script(
                "localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_api_key_v1','k');"
                "localStorage.setItem('ss_pulse_onboard_seen_v1','1');localStorage.setItem('ls_news_seen_v1','all');"
                f"localStorage.setItem('ss_theme_v1','{theme}');"
                + (f"localStorage.setItem('ss_holiday_decor_v1','{decor}');" if decor else ''))
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript',
                                                        body="window.__LS_COIN='btc';"))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), ws)
            page.goto(base)
            page.wait_for_selector('.cs-card .cs-bar', state='attached', timeout=30000)
            page.wait_for_timeout(1500)
            return ctx, page, errs

        def christmas(look, where):
            curt = ' '.join(look['curtains'])
            check(f'{where}: the card takes the Christmas look', look['xmasClass'] and look['aurora'] == 'christmas', look)
            check(f'{where}: the aurora is red and green, none of the spectrum',
                  '#FF3B3B' in curt and '#2BE36B' in curt and not any(c in curt for c in SPECTRUM), curt[:200])
            check(f'{where}: every jet trails smoke, red and green in turn',
                  look['jets'] == 5 and look['trails'] == ['url(#cs-jt0)', 'url(#cs-jt1)'] * 2 + ['url(#cs-jt0)'],
                  (look['jets'], look['trails']))
            check(f'{where}: the trails are red and green',
                  set(look['jt0']) == {'#FF3B3B'} and set(look['jt1']) == {'#2BE36B'}, (look['jt0'], look['jt1']))
            check(f'{where}: the share bars are candy canes',
                  look['barBg'] == CANE_WHITE and CANE_RED in (look['barImg'] or ''), (look['barBg'], look['barImg']))
            check(f'{where}: your best is gold (best bar, legend, close to reward, best share, Top Strike #1)',
                  look['bestBg'] == GOLD and look['swBest'] == GOLD and look['big'] == GOLD and
                  look['bestShare'] == GOLD and look['top1'] == GOLD,
                  {k: look[k] for k in ('bestBg', 'swBest', 'big', 'bestShare', 'top1')})
            check(f'{where}: the legend and the other Top Strikes are candy canes too',
                  CANE_RED in (look['swShareImg'] or '') and CANE_RED in (look['top2Img'] or ''),
                  (look['swShareImg'], look['top2Img']))
            check(f'{where}: the shuttle still flies the difficulty line', look['shuttle'])

        def plain(look, where):
            curt = ' '.join(look['curtains'])
            check(f'{where}: no Christmas look in the card', not look['xmasClass'] and look['aurora'] == '', look)
            check(f'{where}: the aurora is the usual spectrum', '#36e0ff' in curt and '#FF3B3B' not in curt, curt[:200])
            check(f'{where}: no snow, no trails', look['flakes'] == 0 and look['trails'] == [],
                  (look['flakes'], look['trails']))
            check(f'{where}: grey share bars, as before',
                  look['barBg'] == GREY and look['barImg'] == 'none' and look['swShareBg'] == GREY,
                  (look['barBg'], look['barImg'], look['swShareBg']))
            check(f'{where}: your best in the theme\'s accent, as before (not gold)',
                  look['bestBg'] not in (None, GOLD) and look['bestBg'] == look['big'] == look['swBest'] == look['top1'],
                  {k: look[k] for k in ('bestBg', 'big', 'swBest', 'top1')})

        print('Christmas, decorations Full')
        ctx, page, errs = open_card('christmas')
        try:
            look = page.evaluate(LOOK)
            check('the Strike Force card is showing', look is not None and look['bars'] > 20, look and look['bars'])
            if look:
                christmas(look, 'Full')
                check('Full: snow falls through the card\'s sky', 18 <= look['flakes'] <= 60, look['flakes'])
                y0 = y1 = look['flakeY']
                for _ in range(12):                          # a busy machine can go a second without a frame
                    page.wait_for_timeout(350)
                    y1 = page.evaluate(LOOK)['flakeY']
                    if y1 != y0:
                        break
                check('Full: the snow moves (down)', y0 is not None and y1 is not None and y1 != y0, (y0, y1))

                print('Static Mode, switched on and off while the card shows')
                page.locator('button', has_text='⚙').first.click()
                page.get_by_text('Settings').first.wait_for()
                page.locator('button', has_text=re.compile(r'^\s*Display\s*$', re.I)).first.click()
                page.wait_for_timeout(300)
                toggle = """() => { const l = [...document.querySelectorAll('div')].find((d) => !d.children.length &&
                    d.textContent.trim().toLowerCase() === 'static mode');
                  const b = l && l.parentElement && l.parentElement.parentElement && l.parentElement.parentElement.querySelector(':scope > button');
                  if (!b) return false; b.click(); return true; }"""
                check('Settings → Display has the Static Mode switch', page.evaluate(toggle))

                def settled(xmas):
                    # The bars' colors fade over, and a busy machine can go a second without a frame:
                    # the look once the card has changed and no fade is left. (Reading the colors
                    # starts a fade that is due, so it is in the list by the time we ask.)
                    for _ in range(60):
                        page.wait_for_timeout(200)
                        now = page.evaluate(LOOK)
                        if now['xmasClass'] == xmas and not page.evaluate(FADING):
                            break
                    return page.evaluate(LOOK)
                plain(settled(False), 'Static Mode on')
                page.evaluate(toggle)
                back = settled(True)
                christmas(back, 'Static Mode off again')
                check('Static Mode off again: the snow is back', 18 <= back['flakes'] <= 60, back['flakes'])
            check('no page errors', not errs, errs[:2])
        finally:
            ctx.close()

        for decor, want in (('lights', (0, 0)), ('calm', (9, 30))):
            print(f'Christmas, decorations {decor.title()}')
            ctx, page, errs = open_card('christmas', decor)
            try:
                look = page.evaluate(LOOK)
                if look:
                    christmas(look, decor.title())
                    check(f'{decor.title()}: snow as the decorations say ({want[0]}-{want[1]} flakes)',
                          want[0] <= look['flakes'] <= want[1], look['flakes'])
                else:
                    check(f'{decor.title()}: the Strike Force card is showing', False)
                check('no page errors', not errs, errs[:2])
            finally:
                ctx.close()

        print('Another look (Classic)')
        ctx, page, errs = open_card('classic')
        try:
            look = page.evaluate(LOOK)
            if look:
                plain(look, 'Classic')
            else:
                check('Classic: the Strike Force card is showing', False)
            check('no page errors', not errs, errs[:2])
        finally:
            ctx.close()
        browser.close()
    srv.shutdown()

    print('\nAll Strike Force Christmas checks passed.' if not failures else f'\n{len(failures)} check(s) failed: {failures}')
    sys.exit(1 if failures else 0)


main()
