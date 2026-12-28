#!/usr/bin/env python3
"""The line at the bottom (3.9.57), in a real browser: the app's version, the engine that mines and that one's version, the
code on GitHub, the ports. Gavin: "should we also add back ck pool solo and the current engine version to the footer?  Make
sure it fits and nothings cut off."

  - on every phone from 320 to 430 pixels, in every theme and language, all of it stands on one line and nothing is cut off
    or lies on something else; also with Private and MIN on, on a computer and on a phone on its side
  - on a phone of 360 and more the engine's whole name and its version stay, also with the App Store's ports, which have five
    digits; on the smallest it may go by its short name
  - it says what the engine that runs says; one from before says no version, and then there is only its name
  - the name stays as it is written, also in Turkish, whose capital i has a dot

  python3 tests/ui/test_foot_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit]
"""
import argparse
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402
from test_new_look_browser import THEMES  # noqa: E402

check = T.check
LANGS = 'en es zh hi ar pt fr de ja ru it ko id vi tr th pl nl uk'.split()
LONG = 'vi ru ja es tr'.split()      # the ones that need the most room there: with the shorter ports they are enough
PORTS = {     # LoneStrike Labs' and the App Store's: the Umbrel's ports, as each compose file names them
    'btc': {'Labs': {}, 'App Store': {'main': '32222', 'hobby': '32223', 'tls': '32224', 'nicehash': '32225', 'sv2': '32227'}},
    'bch': {'Labs': {'main': '3335', 'sv2': '33335'}, 'App Store': {'main': '3383', 'sv2': '33333'}},
}
ENGINE = {'btc': {'name': 'ckpool-solo', 'version': '1.9.2'}, 'bch': {'name': 'asicseer-pool', 'version': '1.5.4'}}
# each word that is seen: inside the line, on its one line, and beside the others. → what is wrong, and what there is
LOOK = """() => { const f = document.querySelector('.ls-foot'), R = f.getBoundingClientRect(), out = [], seen = [], w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const t = w.currentNode, p = t.parentElement; if (!t.textContent.trim() || getComputedStyle(p).visibility === 'hidden') continue; const r = document.createRange(); r.selectNodeContents(t); const b = r.getBoundingClientRect(); if (!b.width) continue; let cut = b.left < R.left + 3 || b.right > R.right - 3; for (let e = p; e !== f; e = e.parentElement) { const c = getComputedStyle(e), q = e.getBoundingClientRect(); if (c.overflowX !== 'visible' && (b.left < q.left - 1 || b.right > q.right + 1)) cut = true; } if (cut) out.push('cut: ' + t.textContent); seen.push([t.textContent.trim(), b]); }
  for (const s of f.querySelectorAll('a svg')) seen.push(['github', s.getBoundingClientRect()]);
  for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) { const a = seen[i][1], b = seen[j][1]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.push('on each other: ' + seen[i][0] + ' / ' + seen[j][0]); if (Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) > 5) out.push('two lines: ' + seen[i][0] + ' / ' + seen[j][0]); }
  const e = f.querySelector('.ls-foot-engine'), on = (x) => !!x && x.getClientRects().length > 0; return { out, text: f.innerText.replace(/\\s+/g, ' ').trim(), engine: on(e) ? e.innerText.replace(/\\s+/g, ' ').trim() : '', word: on(f.querySelector('.ls-foot-word')), ports: seen.map((x) => x[0]).filter((x) => /^\\d{4,5}$/.test(x)), version: seen.map((x) => x[0]).join(' '), fit: f.dataset.fit, high: R.height }; }"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--coin', choices=('btc', 'bch'), help='one of the two apps; both without it')
    args = ap.parse_args()
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)

        def foot(coin, size, more=None, **kw):
            pg = visit(coin, {**T.state(coin), 'engine': ENGINE[coin], **(more or {})}, size=size, wait='.ls-foot', **{'ports': PORTS[coin]['App Store'], **kw})
            return pg, look(pg)

        def look(pg, size=None):
            if size:
                pg.set_viewport_size({'width': size[0], 'height': size[1]})
                pg.wait_for_timeout(120)
            for _ in range(12):      # a look's own letters may still be on their way, and the line looks again when they come
                pg.evaluate("() => document.fonts.ready.then(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))")
                x = pg.evaluate(LOOK)
                if not x['out']:
                    break
                pg.wait_for_timeout(150)
            return x

        def fine(x, coin):
            return not x['out'] and len(x['ports']) == (2 if coin == 'bch' else 4) and x['high'] < 45

        for coin in (args.coin,) if args.coin else ('btc', 'bch'):
            whole = f'{ENGINE[coin]["name"]} {ENGINE[coin]["version"]}'.upper()
            short = whole.split('-')[0] + ' ' + whole.split(' ')[1]
            print(f'[{coin}] Every theme, on phones')
            for theme in THEMES[coin]:
                pg, x = foot(coin, (320, 700), theme=theme)
                bad = []
                for wide in (320, 360, 375, 390, 430):
                    x = look(pg, (wide, 700))
                    if not fine(x, coin) or x['engine'].upper() not in ((whole,) if wide >= 360 else (whole, short)) or pg.errs:
                        bad.append((wide, x['fit'], x['out'][:3], x['engine'], x['ports'], pg.errs[:1]))
                pg.context.close()
                check(f'{theme}: {whole}, whole, and every port, from 320 pixels on', not bad, bad)

            for shop, ports in PORTS[coin].items():
                print(f"[{coin}] {'Every language' if shop == 'App Store' else 'The longest languages'}, and what else can stand there, with {shop} ports")
                bad, langs = {'as it is': [], 'Private': [], 'Private and MIN': []}, LANGS if shop == 'App Store' else LONG
                for lang in langs:
                    for name, more, store in (('as it is', {}, {}), ('Private', {'privateMode': True}, {}), ('Private and MIN', {'privateMode': True}, {'ss_minimal_mode_v1': 'true'})):
                        if store or not more:      # Private comes while the page is open
                            pg, x = foot(coin, (375, 700), more, store={'ss_lang_v1': lang, **store}, ports=ports)
                        else:
                            pg.live({**T.state(coin), 'engine': ENGINE[coin], **more})
                            pg.wait_for_function("() => document.querySelector('.ls-foot').innerText.includes('🔒')", timeout=5000)
                        for wide in (375, 320):
                            x = look(pg, (wide, 700))
                            may = ((whole,) if wide >= 360 else (whole, short)) if not more else (whole, short, '')
                            if not fine(x, coin) or x['engine'].upper() not in may or (more and '🔒' not in x['text']):
                                bad[name].append((lang, wide, x['fit'], x['out'][:3], x['engine'], x['text']))
                        if name != 'as it is':
                            pg.context.close()
                for name, b in bad.items():
                    check(f'{name}: nothing is cut off, in {len(langs)} languages, at 375 and 320 pixels', not b, b[:4])

            print(f'[{coin}] On a computer, a tablet, a phone on its side')
            bad = []
            for lang in ('en', 'tr', 'ru', 'ar'):
                for more in ({}, {'privateMode': True}):
                    pg, x = foot(coin, (1366, 768), more, store={'ss_lang_v1': lang})
                    for size in ((667, 331), (740, 360), (812, 375), (768, 1024), (1024, 690), (1366, 768), (1920, 1080)):
                        x = look(pg, size)
                        if not fine(x, coin) or x['engine'].upper() != whole:
                            bad.append((size, more, lang, x['out'][:3], x['engine'], x['ports']))
                    pg.context.close()
            check('there it is whole, too', not bad, bad[:4])

            print(f'[{coin}] What it says')
            for says, want in ((None, ENGINE[coin]['name']), ({'name': ENGINE[coin]['name'], 'version': None}, ENGINE[coin]['name']), ({'name': ENGINE[coin]['name'], 'version': '1.10.12'}, f'{ENGINE[coin]["name"]} 1.10.12')):
                pg, x = foot(coin, (375, 700), {'engine': says})
                check(f'the engine says {says and says["version"]}: {want}', fine(x, coin) and x['engine'].lower() == want, (x['engine'], x['out']))
                pg.context.close()
            # an update of the engine while the page is open, and a phone that is turned
            pg, x = foot(coin, (375, 700), {'engine': None})
            pg.live({**T.state(coin), 'engine': ENGINE[coin]})
            pg.wait_for_function("() => /\\d\\.\\d/.test((document.querySelector('.ls-foot-engine') || {}).innerText || '')", timeout=5000)
            a = pg.evaluate(LOOK)
            pg.set_viewport_size({'width': 320, 'height': 568})
            pg.wait_for_timeout(500)
            b = pg.evaluate(LOOK)
            pg.set_viewport_size({'width': 430, 'height': 900})
            pg.wait_for_timeout(500)
            c = pg.evaluate(LOOK)
            check('it comes with the next news of the pool, and fits when the page gets narrower and wider again', all(fine(y, coin) and y['engine'].upper() in may for y, may in ((a, (whole,)), (b, (whole, short)), (c, (whole,)))) and c['fit'] == '' and c['word'] and not pg.errs, [(y['fit'], y['engine'], y['out'][:2]) for y in (a, b, c)] + pg.errs[:2])
            pg.context.close()
        browser.close()
    if T.failures:
        print(f'\n{len(T.failures)} failed')
        sys.exit(1)
    print('\nall passed')


if __name__ == '__main__':
    main()
