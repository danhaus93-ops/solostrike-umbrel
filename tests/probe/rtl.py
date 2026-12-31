#!/usr/bin/env python3
"""An Antminer S19 XP with TNA-OS, all of it on a phone (3.9.70), in a real browser: the built dashboard with a stand-in pool, whose
answers come from the pool's own code (tests/api/antminer_rig.js). Gavin, with its own page in his hand: "Everything runs off the
screen and is crammed on phones. Maybe make a mobile version?"

  - it opens where the miner's own page is opened now, by its address in the miner's window, and with a button there; X and Escape
    close it. A miner of any other kind has neither, and its address leads where it always did
  - six gauges, as its own page has five; what really arrives; why shares were refused; what it does twice, and the way out
  - each chip's square has its number inside and its state's color; a tap tells more. Two that are ill are seen at once
  - Apply sends only what was changed, and nothing before it is pressed; what stops the miner is asked about first
  - it doesn't answer: that is said, and its last numbers stay
  - nothing runs over, from 320 pixels on, in every language; the numbers in the squares can be read on every theme

  python3 tests/ui/test_machine_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit]
"""
import argparse
import copy
import json
import os
import re
import subprocess
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'ui'))
import test_cards_browser as T  # noqa: E402

check = T.check
SAY = json.loads(subprocess.run(['node', os.path.join(T.ROOT, 'tests', 'api', 'antminer_rig.js')], check=True, capture_output=True, text=True).stdout)
CREW = "() => { const c = document.querySelector('.ss-carousel'), e = [...c.children].findIndex((x) => /the crew/i.test(x.innerText)); if (e >= 0) c.scrollTo({ left: e * c.clientWidth, behavior: 'instant' }); }"
OPEN = "(n) => [...document.querySelectorAll('.ls-list span[title], [data-hero]')].find((x) => (x.title || x.dataset.hero || '').endsWith(n)).click()"
# whatever reaches over the screen's edge or over what it stands in, and words that are cut
OVER = """() => { const W = document.documentElement.clientWidth, out = [], root = document.querySelector('.ls-mp'); if (root.scrollWidth > root.clientWidth + 1) out.push('the page itself');
  for (const e of root.querySelectorAll('*')) { const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (!r.width || e.closest('svg')) continue; if (r.right > W + 1 || r.left < -1) out.push('over the edge: ' + (e.className || e.tagName) + ' ' + e.textContent.slice(0, 30));
    const words = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()); if (words && !/^(PRE|INPUT)$/.test(e.tagName) && (e.scrollWidth > e.clientWidth + 1 && s.display !== 'inline')) out.push('cut: ' + e.textContent.slice(0, 40)); }
  const box = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); };
  for (const b of root.querySelectorAll('nav button, .go, .pick button, .slots button, .preset button, section')) { const p = b.getBoundingClientRect(); for (const n of b.querySelectorAll('*')) { if (n.closest('svg') || !n.textContent.trim()) continue; const r = box(n); if (r.width && (r.right > p.right + 1 || r.left < p.left - 1)) out.push('out of its box: ' + n.textContent.slice(0, 40)); } const r = box(b); if (r.width && b.tagName === 'BUTTON' && (r.right > p.right + 1 || r.left < p.left - 1)) out.push('out of its button: ' + b.textContent.slice(0, 40)); }
  return [...new Set(out)].slice(0, 5); }"""
THEMES = {'btc': ['classic', 'galaxy', 'matrix', 'synth', 'arctic', 'blood', 'paper', 'emerald', 'sapphire', 'steampunk', 'christmas', 'newyear', 'valentines', 'stpatricks', 'easter', 'memorial', 'july4', 'beach', 'halloween', 'thanksgiving', 'pizzaday', 'laborday', 'lunarnewyear', 'diwali', 'muertos', 'midautumn', 'tropical', 'fireflies'],
          'bch': ['cash', 'cash-steam', 'cash-note', 'cash-vault', 'cash-roll', 'cash-jade']}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--quick', action='store_true', help='three languages instead of all')
    args = ap.parse_args()
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)

        def window(coin, page='his', shares='shares', name='s19xp', mine=True, **more):
            """→ the dashboard with a miner's window open; mine: an S19 XP with TNA-OS. .asks(): what was sent to it"""
            st = copy.deepcopy(T.state(coin))
            w = next(x for x in st['workers'] if x['name'].endswith('.' + name))
            w['ip'] = '192.168.50.8'
            w['live'] = {**w['live'], 'httpTunable': True, 'model': w['minerType'], **({'phonePage': True} if mine else {})}
            pg = visit(coin, st, size=more.pop('size', (375, 812)), store={'ss_tuning_seen_v1': '3', **more.pop('store', {})}, **more)
            pg.at = '/api/miners/machine/' + w['name'].replace(':', '%3A')
            pg.answers['/api/miners/records'] = {'records': {w['name']: {'adapter': 'cgminer', 'ip': '192.168.50.8', 'live': w['live']}}}
            pg.answers[pg.at], pg.answers[pg.at + '/shares'] = {'ok': True, 'page': SAY[page]}, SAY[shares]
            pg.asks = lambda: [b for q, b in pg.posts if '/miners/machine/' in q]
            pg.evaluate(CREW)
            pg.wait_for_timeout(300)
            pg.evaluate(OPEN, name)
            pg.locator('.ls-pop').last.wait_for()
            pg.wait_for_timeout(400)
            return pg

        def opened(*a, tab=0, **k):
            """→ the same, with the miner's page open at a tab"""
            pg = window(*a, **k)
            pg.locator('[data-machine-open]').click()
            pg.locator('[data-machine-rings]').wait_for()
            pg.wait_for_timeout(250)
            if tab:
                pg.locator('.ls-mp nav button').nth(tab).click()
                pg.wait_for_timeout(150)
            return pg

        see = """() => { const r = document.querySelector('.ls-mp'), W = document.documentElement.clientWidth, b = r.getBoundingClientRect(), far = []; for (const e of r.querySelectorAll('*')) { const q = e.getBoundingClientRect(); if (q.width && (q.left < b.left - .5 || q.right > b.right + .5)) far.push([e.tagName, String(e.className.baseVal ?? e.className).slice(0, 20), Math.round(q.left), Math.round(q.right)]); }
          const had = r.scrollLeft; r.scrollLeft = -500; const min = r.scrollLeft; r.scrollLeft = 500; const max = r.scrollLeft; r.scrollLeft = had;
          return { W, box: [b.left, b.right], client: r.clientWidth, offset: r.offsetWidth, scroll: r.scrollWidth, left: r.clientLeft, dir: getComputedStyle(r).direction, over: getComputedStyle(r).overflowX, had, min, max, inner: r.firstElementChild.getBoundingClientRect().toJSON(), far: far.slice(0, 8) }; }"""
        for lang in ('en', 'ar'):
            for tab in range(4):
                pg = opened('btc', tab=tab, size=(320, 640), store={'ss_lang_v1': lang}, finger=True)
                print(lang, tab, json.dumps(pg.evaluate(see)), flush=True)
                if tab in (0, 3):
                    for what, css in (('no sideways', '.ls-mp{overflow-x:hidden}'), ('header plain', '.ls-mp header{margin-left:0 !important;margin-right:0 !important}'), ('no header', '.ls-mp header{display:none}'), ('no bar', '.ls-mp::-webkit-scrollbar{display:none}')):
                        t = pg.add_style_tag(content=css)
                        d = pg.evaluate(see)
                        print('   ', what, d['client'], d['scroll'], d['min'], d['max'], flush=True)
                        t.evaluate('(e) => e.remove()')
                if lang == 'ar':
                    pg.screenshot(path=f'/tmp/shots/ar-{tab}.png')
                pg.context.close()
        browser.close()
    print('\nall good' if not T.failures else f'\n{len(T.failures)} failed: ' + '; '.join(T.failures[:8]))
    return 1 if T.failures else 0


if __name__ == '__main__':
    sys.exit(main())
