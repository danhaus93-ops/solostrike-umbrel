#!/usr/bin/env python3
"""Any name will do (3.9.57), in a real browser. Gavin: "Make sure any name will be accepted?"

  - a miner may be called what its owner likes: with blanks, in any alphabet, with an emoji, a slash, quotes, code, or a word
    that JavaScript knows itself (constructor, __proto__). The Crew shows each as it is written, on one line, never wider
    than its place, and its window opens and says it, too
  - it stands after the address, joined by a dot or by an underscore, and may have more of both in it

  python3 tests/ui/test_names_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit]
"""
import argparse
import copy
import os
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

check = T.check
# (how it is joined to the address, the name)
NAMES = [('.', x) for x in ('plain', 'Living Room', 'two  blanks', 'rig.1', 'my_rig', '1/2, left', 'Büro', '矿工', 'غرفة', 'रसोई', '🔥 rig 🔥', 'NerdOCTAXE-γ', "it's \"mine\"", 'back\\slash', '<b>bold</b>',
                            '100% & more', '{tt}', '$HOME', '=1+1', 'constructor', '__proto__', 'hasOwnProperty', 'null', '0', '#', 'x' * 120)] + [('_', 'garage'), ('_', 'shelf.2')]
ROWS = """() => [...document.querySelectorAll('span[title]')].filter((e) => /^(bc1|bitcoincash:)/.test(e.title)).map((e) => { const b = e.getBoundingClientRect(), r = e.closest('.ls-list, .ss-card, .ss-card-chrome').getBoundingClientRect();
  return [e.title, e.textContent, b.width > 0 && b.left >= r.left - 1 && b.right <= r.right + 1 && b.height < 30]; })"""
DESK = """() => [...document.querySelectorAll('.ssdesk .crew .nm')].map((e) => { const b = e.getBoundingClientRect(), r = e.closest('.miner').getBoundingClientRect(); return [e.textContent, b.width > 0 && b.left >= r.left - 1 && b.right <= r.right + 1 && b.height < 30]; })"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    args = ap.parse_args()
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)
        for coin in ('btc', 'bch'):
            st = T.state(coin)
            addr = st['workers'][0]['name'].split('.')[0]
            now = int(time.time() * 1000)
            st['workers'] = [{**copy.deepcopy(st['workers'][0]), 'name': f'{addr}{sep}{own}', 'hashrate': (90 - i) * 1e11, 'hashrate5m': (90 - i) * 1e11, 'lastSeen': now, 'ip': f'10.0.0.{i + 1}', 'status': 'online'}
                             for i, (sep, own) in enumerate(NAMES)]
            for size, wait in (((375, 812), '.ss-card'), ((1366, 768), '.ssdesk .viewport')):
                pg = visit(coin, st, size=size, wait=wait)
                if size[0] == 375:
                    said = {t: (x, ok) for t, x, ok in pg.evaluate(ROWS)}
                    bad = [(own, said.get(f'{addr}{sep}{own}')) for sep, own in NAMES if said.get(f'{addr}{sep}{own}') != (own, True)]
                else:
                    said = pg.evaluate(DESK)
                    bad = [(own, [x for x in said if x[0] == own]) for _, own in NAMES if [own, True] not in said]
                check(f'[{coin}] {size[0]} pixels: The Crew shows all {len(NAMES)}, each as it is written and in its place', not bad and not pg.errs, (bad[:4], pg.errs[:2], len(said)))
                wide = pg.evaluate("() => document.documentElement.scrollWidth - innerWidth")
                check('  and the page gets no wider for it', wide <= 1, wide)
                if size[0] == 375:
                    bad = []
                    for sep, own in NAMES:
                        pg.evaluate("(t) => { const e = [...document.querySelectorAll('span[title]')].find((x) => x.title === t); e.scrollIntoView({ block: 'center' }); e.click(); }", f'{addr}{sep}{own}')
                        try:
                            pg.wait_for_function("(own) => [...document.querySelectorAll('button')].some((b) => b.textContent === '✕' && b.parentElement.innerText.replace(/\\s+/g, ' ').includes(own.slice(0, 40).replace(/\\s+/g, ' ')))", arg=own, timeout=4000)
                            pg.evaluate("() => [...document.querySelectorAll('button')].find((b) => b.textContent === '✕').click()")
                            pg.wait_for_function("() => ![...document.querySelectorAll('button')].some((b) => b.textContent === '✕')", timeout=4000)
                        except Exception as e:      # noqa: BLE001
                            bad.append((own, str(e)[:80]))
                    check("  each miner's window opens and says its name", not bad and not pg.errs, (bad[:3], pg.errs[:2]))
                pg.context.close()
        browser.close()
    if T.failures:
        print(f'\n{len(T.failures)} failed')
        sys.exit(1)
    print('\nall passed')


if __name__ == '__main__':
    main()
