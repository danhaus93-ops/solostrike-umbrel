#!/usr/bin/env python3
"""Wall mode (3.9.51) in a real browser: the built dashboard with a stand-in API, as LoneStrike and as LoneStrike Cash.

    python3 tests/ui/test_wall_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit]

  - Settings, Display starts it, says how long each picture stays and whether it is dark at night; it is still
    there after the page is loaded again, and Close brings the cards back
  - #wall at the end of the address opens it
  - every picture comes by itself, one after the other, with the right numbers; a tap, the arrows and the pause
  - dark from ten to seven
  - a block of your own: the party, over by itself, then the block for ten minutes
  - the pool is gone: it says so, and stops saying so
  - an updated pool: the page loads itself again
  - on every screen and in every language nothing is cut off, nothing lies over anything else, and every word
    can be read
  - on a phone held upright the line at the top is one line, the app's name whole, in every look and language, also
    while the pool is gone (3.9.53: "LONESTRIKE CAS" beside a clock on two lines)
  - the silent film that keeps the screen on is not set to loop, which an iPhone does not count, and starts over
"""
import argparse
import datetime
import json
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

check, HOUR, DAY = T.check, T.HOUR, T.DAY
LANGS = ['en', 'es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'it', 'ko', 'id', 'vi', 'tr', 'th', 'pl', 'nl', 'uk']
NOW = "() => document.querySelector('.wall').dataset.wall"
ON = {'ls_wall_v1': json.dumps({'on': True, 'every': 15, 'night': True})}
STILL = {'ls_wall_v1': json.dumps({'on': True, 'every': 60, 'night': False})}
PLACES = [[50, 10], [30, -95], [50, 0], [40, -90], [45, -75], [-25, -45], [-35, 150]]
# every word on the picture: on the screen, under the line at the top, not over another one, and whole
LOOK = """() => { const out = [], W = innerWidth, H = innerHeight, top = document.querySelector('.wl-top'), over = top ? top.getBoundingClientRect().bottom : 0, seen = [];
  const say = (e) => '"' + e.textContent.trim().slice(0, 30) + '"', w = document.createTreeWalker(document.querySelector('.wl-scene'), NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.textContent.trim() || n.parentElement.closest('style, svg, .rc-crown')) continue;
    const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); if (!r.width) continue; const cut = n.parentElement.closest('.wl-cut'), b = cut ? cut.getBoundingClientRect() : r;
    const l = Math.max(r.left, b.left), rr = Math.min(r.right, b.right), k = r.height * .2, me = { l, r: rr, t: r.top + k, b: r.bottom - k, s: say(n) };
    if (l < -1 || rr > W + 1 || r.top < over - 2 - k || r.bottom > H + 1) out.push(me.s + ' is off the screen or under the line at the top');
    for (const o of seen) if (me.l < o.r - 1 && o.l < me.r - 1 && me.t < o.b && o.t < me.b) out.push(me.s + ' lies over ' + o.s);
    for (let e = n.parentElement; e && !e.classList.contains('wl-scene'); e = e.parentElement) if (getComputedStyle(e).overflow === 'hidden' && e.scrollWidth > e.clientWidth + 1 && !e.classList.contains('wl-cut')) { out.push(me.s + ' is cut off'); break; }
    seen.push(me); }
  if (!seen.length) out.push('no words'); if (document.documentElement.scrollWidth > W + 1) out.push('the page is wider than the screen'); return out; }"""
# the line at the top: its words whole and on one line, side by side, on the screen
TOP = """() => { const t = document.querySelector('.wl-top'), out = []; if (!t) return document.querySelector('.wall').dataset.wall === 'block' ? [] : ['no line at the top'];
  const text = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }, on = (e) => e.getBoundingClientRect().width > 0;
  const all = [...t.querySelectorAll('img, .wl-cut, time')].filter(on), words = all.filter((e) => e.tagName !== 'IMG');
  for (const e of words) { if (text(e).width > e.getBoundingClientRect().width + 0.3) out.push(`"${e.textContent}" is cut`); if (text(e).height > parseFloat(getComputedStyle(e).fontSize) * 2.1) out.push(`"${e.textContent}" is on two lines`); if (parseFloat(getComputedStyle(e).fontSize) < 8.5) out.push(`"${e.textContent}" is tiny`); }
  const l = all.map((e) => e.getBoundingClientRect()).sort((a, b) => a.left - b.left); l.forEach((b, i) => { if (b.left < 0 || b.right > innerWidth) out.push('off the screen'); if (i && b.left < l[i - 1].right + 3) out.push('they touch'); });
  if (!words.some((e) => e.tagName === 'TIME')) out.push('no clock'); return out; }"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    args = ap.parse_args()
    now = int(time.time() * 1000)

    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)

        def full(coin, **over):
            s = {**T.state(coin), 'networkStats': T.pulse(now), **over}
            for q, at in zip(s['networkStats']['peers'], PLACES):
                q['loc'] = at
            s['bestshareBy'] = {'name': s['workers'][0]['name'], 'at': now - 3 * DAY}
            return s

        print('[1] From Settings and back')
        for coin in ('btc', 'bch'):
            pg = visit(coin, full(coin), size=(390, 844))
            pg.locator('button', has_text='⚙').first.click()
            pg.locator('.ls-pop').first.wait_for()
            pg.locator('.ls-pop button').filter(has_text=re.compile('^Display$', re.I)).first.click()
            box = pg.locator('[data-wall-settings]')
            box.wait_for()
            pg.select_option('[data-wall-every]', '30')
            pg.click('[data-wall-night]')
            kept = lambda: json.loads(pg.evaluate("() => localStorage.getItem('ls_wall_v1')"))  # noqa: E731, B023
            check(f'{coin}: how long and the night are kept, and it is not on yet', kept() == {'on': False, 'every': 30, 'night': False}, kept())
            pg.click('[data-wall-start]')
            pg.wait_for_selector('[data-wall]')
            check('  a tap puts the pool on the wall, and nothing is drawn behind it', kept()['on'] is True and pg.locator('.ss-card, .ss-app-header, .ls-pop, footer').count() == 0, pg.locator('.ss-card').count())
            pg.reload()
            pg.wait_for_selector('[data-wall]', timeout=20000)
            check('  it is still there when the page is loaded again', pg.locator('.ss-card').count() == 0)
            pg.click('.wall', position={'x': 190, 'y': 300})
            pg.click('[data-wall-close]')
            pg.wait_for_selector('.ss-card', timeout=20000)
            check('  Close brings the cards back, for good', kept() == {'on': False, 'every': 30, 'night': False} and pg.locator('[data-wall]').count() == 0 and not pg.errs, (kept(), pg.errs))
            pg.context.close()

        print('[2] By its address')
        pg = visit('btc', full('btc'), size=(1024, 768), at='#wall', wait='[data-wall]')
        check('#wall opens it', pg.locator('.ss-card-chrome').count() == 0)
        pg.keyboard.press('Escape')
        pg.wait_for_selector('.ss-card-chrome', timeout=20000)
        check('Escape closes it, and the address forgets it', '#wall' not in pg.url and pg.locator('[data-wall]').count() == 0, pg.url)
        pg.context.close()

        print('[3] One picture after the other')
        noon = datetime.datetime(2026, 12, 26, 12, 0, 0)
        for coin, says in (('btc', {'power': ['244.79', 'TH/s', '6 of 6', '41.20 G'], 'strike': ['41.20', 'of a block', 's19xp', '3,599× to go', '148.29 T'], 'crew': ['135 TH/s', 's19xp', '68°'],
                                    'pulse': ['7', 'pools', 'together', 'striker-a1b2'], 'race': ['5.8×', 'Rocky Hash', 'YOU'], 'trophies': ['7 of 12', '100 G share'], 'network': ['952,311', '$87,012.00', '3.156 BTC']}),
                           ('bch', {'power': ['244.79'], 'strike': ['14× to go', '559.11 G'], 'network': ['Bitcoin Cash Network', '929,412', '3.156 BCH']})):
            pg = visit(coin, full(coin), size=(1024, 768), store=ON, wait='[data-wall]', clock=noon)
            order, texts = [pg.evaluate(NOW)], {}
            for _ in range(7):
                texts[order[-1]] = pg.locator('.wl-scene').inner_text()
                pg.clock.fast_forward(15100)
                pg.wait_for_timeout(250)
                order.append(pg.evaluate(NOW))
            check(f'{coin}: every picture comes by itself, and then the first again', order == ['power', 'strike', 'crew', 'pulse', 'race', 'trophies', 'network', 'power'], order)
            miss = [(k, w) for k, l in says.items() for w in l if w.upper() not in texts.get(k, '').upper()]
            check('  with the right numbers', not miss, (miss, texts))
            if coin == 'btc':
                pg.keyboard.press('ArrowRight')
                a = pg.evaluate(NOW)
                pg.keyboard.press('ArrowLeft')
                b = pg.evaluate(NOW)
                pg.click('.wall', position={'x': 990, 'y': 300})
                c = pg.evaluate(NOW)
                pg.click('.wall', position={'x': 20, 'y': 300})
                check('  the arrows, and a tap on either side', [a, b, c, pg.evaluate(NOW)] == ['strike', 'power', 'strike', 'power'], (a, b, c))
                pg.click('.wall nav button:nth-child(2)')
                pg.clock.fast_forward(40000)
                pg.wait_for_timeout(200)
                held = pg.evaluate(NOW)
                pg.keyboard.press(' ')
                pg.clock.fast_forward(15100)
                pg.wait_for_timeout(200)
                check('  it stays when it is told to, and goes on', [held, pg.evaluate(NOW)] == ['power', 'strike'], held)
                pg.clock.fast_forward(6000)
                pg.wait_for_timeout(200)
                check('  its buttons go after a while', not pg.evaluate("() => document.querySelector('.wall').classList.contains('bar')"))
            check('  no error', not pg.errs, pg.errs)
            pg.context.close()

        print('[4] At night')
        for h, m, store, want in ((21, 59, ON, False), (22, 0, ON, True), (6, 59, ON, True), (7, 0, ON, False), (23, 0, STILL, False)):
            pg = visit('btc', full('btc'), size=(1024, 768), store=store, wait='[data-wall]', clock=datetime.datetime(2026, 12, 26, h, m, 5))
            check(f'{h}:{m:02d} {"dark" if want else "bright"}' + (' (dark at night is off)' if store is STILL else ''), (pg.locator('.wl-dark').count() == 1) is want)
            pg.context.close()

        print('[5] A block of your own')
        for coin, party in (('btc', '.ls-bfm'), ('bch', '.lscc')):
            pg = visit(coin, full(coin), size=(1024, 768), store=ON, wait='[data-wall]', clock=noon)
            at = pg.evaluate('() => Date.now()')
            pg.tell('BLOCK_FOUND', {'height': 952312, 'hash': '0' * 20 + 'ab' * 22, 'ts': at, 'reward': 3.1561, 'worker': full(coin)['workers'][0]['name']})
            pg.wait_for_timeout(500)
            pg.clock.fast_forward(1000)
            pg.wait_for_timeout(300)
            there = pg.locator(party).count()
            pg.clock.fast_forward(61000)
            pg.wait_for_timeout(1500)
            pg.clock.fast_forward(3000)
            pg.wait_for_timeout(500)
            text = pg.locator('.wl-scene').inner_text()
            check(f'{coin}: the party comes over the wall, and is over by itself', there == 1 and pg.locator(party).count() == 0, (there, pg.locator(party).count()))
            check('  then the wall has it', pg.evaluate(NOW) == 'block' and '#952,312' in text and '3.156' in text, text)
            pg.clock.fast_forward(120000)
            pg.wait_for_timeout(200)
            stays = pg.evaluate(NOW)
            pg.keyboard.press('ArrowRight')
            pg.wait_for_timeout(300)
            gone = pg.evaluate(NOW)
            pg.keyboard.press('ArrowLeft')
            pg.wait_for_timeout(300)
            check('  a tap goes on from there, and back', gone != 'block' and pg.evaluate(NOW) == 'block', gone)
            for _ in range(5):
                pg.clock.fast_forward(125000)
                pg.wait_for_timeout(200)
            check('  for ten minutes, then the others come again', stays == 'block' and pg.evaluate(NOW) != 'block' and not pg.errs, (stays, pg.evaluate(NOW), pg.errs))
            pg.context.close()

        print('[6] The pool is gone, and back')
        pg = visit('btc', full('btc'), size=(1024, 768), store=ON, wait='[data-wall]', clock=noon)
        pg.evaluate("() => { window.__W = window.WebSocket; window.WebSocket = class extends window.__W { constructor() { super('ws://127.0.0.1:59999/'); } }; }")
        pg.hang_up()
        says = []
        for _ in range(5):
            pg.clock.fast_forward(9000)
            pg.wait_for_timeout(120)
            says.append(pg.locator('[data-wall-lost]').count())
        check('half a minute without it, and the wall says so', says[0] == 0 and says[-1] == 1, says)
        # it comes back as a newer version: its page has another script. (The page asks for / and loads itself again)
        pg.evaluate("() => { sessionStorage.setItem('was', '1'); window.WebSocket = window.__W; window.__old = 1; }")
        page = open(os.path.join(args.dist, 'index.html'), encoding='utf-8').read()
        asked = []
        pg.route(re.compile(r'/\?wall=\d+$'), lambda r: (asked.append(1), r.fulfill(status=200, content_type='text/html', body=re.sub(r'assets/index-[\w-]+\.js', 'assets/index-newer123.js', page))))
        for _ in range(4):
            pg.clock.fast_forward(9000)
            pg.wait_for_timeout(120)
        check('it is back, and the wall stops saying so', pg.locator('[data-wall-lost]').count() == 0)
        for _ in range(4):
            pg.clock.fast_forward(9000)
            pg.wait_for_timeout(200)
        pg.wait_for_selector('[data-wall]', timeout=20000)
        check('it was updated meanwhile: the page has loaded itself again, still on the wall', len(asked) == 1 and pg.evaluate("() => !window.__old && sessionStorage.getItem('was') === '1'"), asked)
        pg.context.close()

        print('[7] On every screen, in every language')
        plan = [(l, (768, 1024)) for l in LANGS] + [(l, z) for z in ((1024, 768), (1280, 800), (1920, 1080), (844, 390), (390, 844), (360, 640)) for l in ('en', 'de', 'ru', 'ar')]
        for i, (lang, size) in enumerate(plan):
            coin, theme = (('btc', 'classic'), ('bch', 'jade'), ('btc', 'steampunk'), ('bch', 'cash'), ('bch', 'greenback'), ('btc', 'paper'))[i % 6]
            blocks = [{'height': 952290, 'hash': '0' * 20 + 'cd' * 22, 'ts': now - 2 * HOUR, 'reward': 3.1561}]
            pg = visit(coin, full(coin, blocks=blocks), size=size, store={**STILL, 'ss_lang_v1': lang}, theme=theme, wait='[data-wall]')
            bad, seen, read = [], [], lang == 'en' or theme in ('paper', 'greenback')
            if read:                                             # as it is once it has faded in
                pg.add_style_tag(content='.wl-scene { animation:none !important; }')
            for _ in range(pg.locator('.wl-dots i').count()):
                pg.wait_for_timeout(120)
                seen.append(pg.evaluate(NOW))
                bad += [f'{seen[-1]}: {x}' for x in pg.evaluate(LOOK) + pg.evaluate(TOP)]
                if read:
                    bad += [f'{seen[-1]}: "{w}" can hardly be read ({q}:1)' for q, w in T.faint(pg, '.wl-scene', 2.4)]
                    # a pool without a name of its own is told from the others by the end of the one it has
                    if seen[-1] == 'race' and lang == 'en' and pg.evaluate("() => { const e = document.querySelector('[data-wall-race=\"1\"] .wl-cut'); return e.scrollWidth > e.clientWidth + 1; }"):
                        bad.append('race: the name of the first is cut')
                pg.keyboard.press('ArrowRight')
            check(f'{lang} at {size[0]}x{size[1]} ({coin} {theme}): {len(seen)} pictures', not bad and len(seen) == 8 and not pg.errs, (bad[:6], seen, pg.errs))
            pg.context.close()

        print('[8] The line at the top, on a phone held upright')
        late = datetime.datetime(2026, 12, 26, 22, 48, 0)          # as wide as the clock gets
        looks = [('btc', t) for t in ('classic', 'galaxy', 'matrix', 'synth', 'arctic', 'blood', 'paper', 'emerald', 'sapphire', 'steampunk', 'holidays')] + [('bch', t) for t in ('cash', 'steampunk', 'greenback', 'vault', 'roll', 'jade')]
        bad = []
        for coin, theme in looks:
            pg = visit(coin, full(coin), size=(375, 812), store=STILL, theme=theme, wait='[data-wall]', clock=late)
            pg.wait_for_timeout(150)
            text = pg.locator('.wl-top').inner_text().upper()
            bad += [f'{coin} {theme}: {x}' for x in pg.evaluate(TOP)] + ([] if ('LONESTRIKE CASH' if coin == 'bch' else 'LONESTRIKE') in text and '10:48' in text else [f'{coin} {theme}: {text!r}'])
            pg.context.close()
        check(f'the name and the clock, in all {len(looks)} looks', not bad, bad)
        bad = []
        for i, lang in enumerate(LANGS):
            coin, theme = (('bch', 'greenback'), ('btc', 'classic'))[i % 2]
            pg = visit(coin, full(coin), size=(375, 812), store={**STILL, 'ss_lang_v1': lang}, theme=theme, wait='[data-wall]', clock=late)
            pg.wait_for_timeout(120)
            bad += [f'{lang}: {x}' for x in pg.evaluate(TOP)]
            pg.evaluate("() => { window.WebSocket = class extends window.WebSocket { constructor() { super('ws://127.0.0.1:59999/'); } }; }")
            pg.hang_up()
            for _ in range(5):
                pg.clock.fast_forward(9000)
                pg.wait_for_timeout(90)
            gone = pg.locator('[data-wall-lost]')
            bad += [f'{lang}, the pool gone: {x}' for x in (pg.evaluate(TOP) if gone.count() == 1 and gone.is_visible() else ['it does not say so'])]
            pg.context.close()
        check(f'and in all {len(LANGS)} languages, also when it says that the pool is gone', not bad, bad)

        print('[9] The film that keeps the screen on')
        pg = visit('btc', full('btc'), size=(390, 844), store=STILL, wait='[data-wall]')
        pg.click('.wall', position={'x': 190, 'y': 300})
        pg.wait_for_timeout(1500)
        film = lambda: pg.evaluate("() => { const v = document.querySelector('.wl-awake'); return { at: v.currentTime, of: v.duration, paused: v.paused, loop: v.loop, error: v.error && v.error.message }; }")  # noqa: E731
        f = film()
        check('it is not set to loop: an iPhone would let its screen go dark', f['loop'] is False, f)
        if f['error'] or not f['of']:
            print(f'  --   this browser cannot play it ({f["error"]}): the rest is not checked here')
        else:
            pg.evaluate("() => { const v = document.querySelector('.wl-awake'); v.currentTime = v.duration - 4; }")
            pg.wait_for_timeout(3500)
            g = film()
            check('it plays, and starts over before it ends', f['at'] > 0 and not f['paused'] and g['at'] < 30 and not g['paused'], (f, g))
        pg.context.close()
        browser.close()
    if T.failures:
        print(f'\n{len(T.failures)} failed')
        sys.exit(1)
    print('\nall passed')


if __name__ == '__main__':
    main()
