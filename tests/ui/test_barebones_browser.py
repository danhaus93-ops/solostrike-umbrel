#!/usr/bin/env python3
"""BareBones: LoneStrike Cash's old page as a theme (3.9.71), in a real browser.

u/DarkRoastJedi on r/Bitcoincash: "Is there a way to get the old UI? I just want a simple mining pool." Gavin: "I dont need
it on BTC. Also it had all the settings on the main screen. Didnt have an options menu if I recall."

    python3 tests/ui/test_barebones_browser.py --dist DIST (--chrome PATH | --webkit) [--part theme|page|settings|lists|party|trouble|words]

What it checks:
  - it is offered in LoneStrike Cash and not in LoneStrike; the gear is the way back
  - the old page's parts in their order, with the numbers the other themes show
  - each setting right on the page saves, and a wrong one is refused without being sent
  - what can't be taken back asks once; an offline miner can be taken off the list, one that mines can't
  - the old celebration, its switch and its preview
  - a node that is gone is said at the top; a phone on its side, a small one and a computer
  - in all 19 languages nothing runs out of its place and nothing is cut
"""
import argparse
import os
import re
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T          # noqa: E402

A, B = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt', 'qrnn5cc0fs7t3chwtgp7vnchxuafk2ad2vmu9aetpt'
KEY = '9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs'
PORTS = {'main': '3335', 'sv2': '33335', 'sv2Pubkey': KEY, 'host': 'umbrel.local', 'hobby': None, 'tls': None, 'nicehash': None}
SV2 = {'ok': True, 'enabled': True, 'address': A, 'authorityPub': KEY, 'savedSpm': 18, 'activeSpm': 18, 'savedXn': 16, 'activeXn': 16, 'workerTtlMin': 60}
SAYS = {'/api/cash/sv2': SV2, '/api/cash/diff': {'ok': True, 'min': 1, 'start': 42, 'max': 0}}
PHONE, SMALL, SIDE, COMPUTER = (390, 780), (320, 568), (780, 360), (1366, 768)
DAY = 86400000
failures = []


def check(what, ok, got=''):
    print(('   ok    ' if ok else '   FAIL  ') + what + ('' if ok else f'   {got}'), flush=True)
    if not ok:
        failures.append(what)


def state():
    """four miners that are on and one that is off; two blocks, one of another pool and a lost one"""
    st, now = T.state('bch', crew=5), int(time.time() * 1000)
    rigs = [('S19XP', 39.2e12, 2.41e9, 'sv2', 905, 1159, 8, {'Stale': 7, 'Above target': 1}), ('Avalon-Nano', 5.9e12, 1.12e9, 'sv1', 138, 8123, 0, {}), ('NerdQAxe', 4.86e12, 861e6, 'sv2', 78, 5210, 2, {'Stale': 2}),
            ('Bitaxe', 1.21e12, 212e6, 'sv2', 18, 4301, 0, {}), ('Garage', 0, 94e6, 'sv1', 0, 3988, 0, {})]
    for w, (n, hr, best, proto, watts, good, bad, why) in zip(st['workers'], rigs):
        w.update(name=f'{A}.{n}', protocol=proto, hashrate=hr, hashrate1m=hr, hashrate5m=hr, hashrate1h=hr, hashrate24h=hr, hashrate7d=hr, bestshare=best, lastSeen=now - 3000, live={'powerW': watts} if watts else {},
                 shareEvents={'accepted': good, 'rejected': bad - why.get('Stale', 0), 'stale': why.get('Stale', 0), 'rejectReasons': why, 'firstSeen': now - 20 * DAY})
    st['workers'][4].update(status='offline', health='red', lastSeen=now - 3 * 3600000)
    total = sum(r[1] for r in rigs)
    name = st['workers'][0]['name']
    st.update(payoutAddress=A, bestshare=2.41e9, _sharesAtLastBlock=0, kwhPrice=.12, rigWatts=None, outages=[{'w': name, 'from': now - 3 * DAY, 'to': now - 1.3 * DAY}],
              odds={'expectedDays': 528.4e9 * 2 ** 32 / total / 86400, 'perBlock': 1e-5, 'perDay': .002, 'perWeek': .01, 'perMonth': .05, 'perYear': .4},
              blocks=[{'height': 983934, 'hash': f'{0xabc1137d5:064x}', 'ts': now - 1.3 * DAY, 'timestamp': now - 1.3 * DAY, 'finder': name, 'effortPct': 61.3, 'shareDiff': 702e9},
                      {'height': 981207, 'hash': f'{0x1ff15b:064x}', 'ts': now - 20.4 * DAY, 'timestamp': now - 20.4 * DAY, 'finder': st['workers'][2]['name'], 'effortPct': 148, 'shareDiff': 1.9e12}],
              blocksElsewhere=[{'height': 970001, 'hash': f'{0x77aa77:064x}', 'ts': now - 60 * DAY, 'timestamp': now - 60 * DAY}],
              blockIssues=[{'id': 'orphaned:1', 'ts': now - 90 * DAY, 'kind': 'orphaned', 'height': 960123, 'title': 'Block 960,123 lost', 'reason': 'another block was faster', 'finder': name, 'ack': True}])
    st['hashrate'].update(current=total, averages={k: total for k in ('hr1m', 'hr5m', 'hr15m', 'hr1h', 'hr6h', 'hr24h', 'hr7d')})
    st['network'].update(difficulty=528.4e9, height=983961)
    st['shares'].update(accepted=166e9, acceptedCount=22781, rejectedCount=2, stale=9)
    st['nodeInfo'] = {**st['nodeInfo'], 'subversion': '/Bitcoin Cash Node:29.1.0(EB32.0)/'}
    return st


def opened(visit, size=PHONE, st=None, lang='en', says=None, **more):
    return visit('bch', st or state(), size, theme='bare', store={'ss_lang_v1': lang}, wait='.bare .bb-hero', ports=PORTS, says={**SAYS, **(says or {})}, **more)


text = lambda pg, sel: re.sub(r'\s+', ' ', pg.locator(sel).first.inner_text()).strip()          # noqa: E731


def theme(visit):
    print('\n--- A theme of LoneStrike Cash alone, with a way back', flush=True)
    pg = visit('btc', T.state('btc'), PHONE)
    pg.evaluate("localStorage.setItem('ss_theme_v1', 'bare')")
    pg.reload()
    pg.wait_for_selector('.ss-card', timeout=20000)
    check('LoneStrike does not know it: its cards, whatever is saved', pg.locator('.bare').count() == 0 and pg.evaluate('document.documentElement.dataset.theme') == 'classic', pg.evaluate('document.documentElement.dataset.theme'))
    pg.context.close()
    pg = visit('bch', state(), PHONE, ports=PORTS, says=SAYS)
    pg.evaluate("window.dispatchEvent(new Event('ls-report'))")      # Settings, without hunting for the gear
    pg.click('[data-settings-tab="themes"]')
    tiles = pg.evaluate("[...document.querySelectorAll('[data-theme-tile]')].map((e) => e.dataset.themeTile)")
    check('LoneStrike Cash offers it, last of its looks', tiles and tiles[-1] == 'bare' and 'BareBones' in text(pg, '[data-theme-tile="bare"]'), tiles)
    check('with a coin of its own', pg.evaluate("(async () => { const i = document.querySelector('[data-theme-tile=\"bare\"] img'); await i.decode(); return i.naturalWidth; })()") == 144)
    pg.click('[data-theme-tile="bare"]')
    pg.wait_for_selector('.bare .bb-hero', timeout=8000)
    check('one tap, and the page is there, nothing of the cards left', pg.locator('.ss-carousel, .ss-app-header, .ls-foot, #ss-animated-bg').count() == 0)
    pg.click('[data-settings]')
    pg.click('[data-settings-tab="display"]')
    check('Settings → Display has only what does something here', pg.locator('[data-bare-note]').count() == 1 and pg.locator('[data-settings-tab="hunt"]').count() == 0 and 'Card Frost' not in pg.locator('.ls-pop').inner_text().title())
    pg.click('[data-settings-tab="themes"]')
    pg.click('[data-theme-tile="cash"]')
    pg.wait_for_selector('.ss-card, .ss-card-chrome', timeout=8000)
    check('and the way back to the cards', pg.locator('.bare').count() == 0 and not pg.errs, pg.errs)
    pg.context.close()


def page(visit):
    print('\n--- The old page, part by part', flush=True)
    pg = opened(visit)
    parts = pg.evaluate("[...document.querySelectorAll('.bare [data-part]')].map((e) => e.dataset.part)")
    check('its parts, in their order', parts == ['strike', 'numbers', 'effort', 'power', 'payout', 'connect', 'sv2', 'difficulty', 'workers', 'blocks', 'node'], parts)
    hero, four = text(pg, '.bb-hero'), [re.sub(r'\s+', ' ', t) for t in pg.locator('.bb-tile').all_inner_texts()]
    check('closest strike', '0.456% of a block' in hero and '2.41G' in hero and 'network needs 528G to mine a block' in hero, hero)
    check('hashrate, miners, blocks, shares', '51.2 TH/s' in four[0].replace('TH/s', ' TH/s').replace('  ', ' ') and four[1].split()[-3:] == ['4', '1', 'address'] and ' 2 ' in f' {four[2]} ' and '22,781' in four[3] and 'rejected: 11' in four[3], four)
    check('round effort', text(pg, '.bb-effort').startswith('31.4%') and '166G' in text(pg, '.bb-effort'), text(pg, '.bb-effort'))
    check('the word at the top', text(pg, '[data-state-word]').lower() == 'mining', text(pg, '[data-state-word]'))
    check('the node, by its name and version', 'Bitcoin Cash Node 29.1.0' in pg.locator('.bb-panel').last.inner_text() and '983,961' in pg.locator('.bb-panel').last.inner_text())
    foot = text(pg, '.bb-foot')
    check('the foot: version, engine, donations', 'asicseer' in foot and B in foot and 'zero fee' in foot, foot)
    pg.evaluate("window.__said = []; document.execCommand = () => { window.__said.push(document.activeElement && document.activeElement.value); return true; }")
    pg.evaluate("Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true })")
    for mark, want in (('url', 'stratum+tcp://umbrel.local:3335'), ('user', A), ('pass', 'x'), ('sv2url', f'stratum2+tcp://umbrel.local:33335/{KEY}'), ('sv2key', KEY)):
        pg.click(f'[data-copy="{mark}"]')
        check(f'copies {mark}', pg.evaluate('window.__said.at(-1)') == want and text(pg, f'[data-copy="{mark}"]').lower() == 'copied', pg.evaluate('window.__said.at(-1)'))
    pg.click('[data-donate]')
    check('a tap on the donation address copies it', pg.evaluate('window.__said.at(-1)') == B)
    pg.evaluate('window.scrollTo(0, 900)')
    pg.wait_for_timeout(300)
    check('the gear stays in reach', pg.evaluate("(() => { const r = document.querySelector('[data-settings]').getBoundingClientRect(); return r.top >= 0 && r.bottom < 90 && document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2).closest('[data-settings]') !== null; })()"))
    check('and the head stands still in Safari: nothing around it is clipped one way only', pg.evaluate(T.ONE_WAY) == [], pg.evaluate(T.ONE_WAY))
    check('no errors', not pg.errs, pg.errs)
    pg.context.close()
    for size in (SMALL, SIDE, COMPUTER):
        pg = opened(visit, size)
        check(f'{size[0]}x{size[1]}: nothing runs out of it', pg.evaluate('document.documentElement.scrollWidth <= innerWidth') and not pg.evaluate(OUT), pg.evaluate(OUT))
        pg.context.close()


# what runs out of its box, or past the page's edge. (The edge is the page's own: Safari's engine on Linux has a scroll bar
# of 3 px, in Arabic on the left, and the whole page beside it)
OUT = """(() => { const P = document.documentElement.getBoundingClientRect(), L = Math.min(0, P.left), W = Math.max(innerWidth, P.right), out = []; for (const e of document.querySelectorAll('.bare *')) { if (e.closest('svg') || !e.getClientRects().length) continue; const r = e.getBoundingClientRect(), s = getComputedStyle(e);
  if (r.right > W + .5 || r.left < L - .5) out.push(['page', e.className || e.tagName, e.textContent.slice(0, 30), r.left, r.right, L, W]);
  if (e.scrollWidth > e.clientWidth + 1 && s.overflowX !== 'visible' && !e.matches('input')) out.push(['cut', e.className || e.tagName, e.textContent.slice(0, 30), e.scrollWidth, e.clientWidth]); }
  // the room that its words take, without the empty part of a button or a box around them
  const words = (e) => { const w = document.createTreeWalker(e, 4), q = { left: 1e9, right: -1e9, top: 1e9, bottom: -1e9 }; while (w.nextNode()) { const g = document.createRange(); g.selectNodeContents(w.currentNode); for (const r of g.getClientRects()) { q.left = Math.min(q.left, r.left); q.right = Math.max(q.right, r.right); q.top = Math.min(q.top, r.top); q.bottom = Math.max(q.bottom, r.bottom); } } q.width = q.right - q.left; return q; };
  const over = (a, b) => a.right > b.left + .5 && b.right > a.left + .5 && a.bottom > b.top + .5 && b.bottom > a.top + .5;
  for (const row of document.querySelectorAll('.bb-head, .bb-row, .bb-list > .h, .bb-list > .r, .bb-fields, .bb-three, .bb-sec')) { const box = row.getBoundingClientRect(), k = [...row.children].filter((e) => e.getClientRects().length && (e.textContent || e.matches('input, button, i, img'))).map((e) => [e, e.matches('input, button, label, i, img') ? e.getBoundingClientRect() : words(e)]);
    k.forEach(([e, r], i) => { if (r.width && !e.matches('.bb-gear, .bb-link, .end, i') && (r.right > box.right + .5 || r.left < box.left - .5)) out.push(['row', row.className, e.textContent.slice(0, 30)]); k.slice(i + 1).forEach(([f, q]) => { if (r.width && q.width && over(r, q)) out.push(['on top of each other', e.textContent.slice(0, 24), f.textContent.slice(0, 24)]); }); }); }
  return out.length ? JSON.stringify(out.slice(0, 5)) : ''; })()"""


def settings(visit):
    print('\n--- Every setting of the pool, right on the page', flush=True)
    pg = opened(visit)
    sent = lambda path: [b for p, b in pg.posts if p == path]          # noqa: E731
    field = lambda k: pg.locator(f'[data-field="{k}"]')          # noqa: E731
    check('they show what is set', [field(k).input_value() for k in ('address', 'spm', 'xn', 'ttl', 'sv2address', 'min', 'start', 'max')] == [A, '18', '16', '60', A, '1', '42', '0'], [field(k).input_value() for k in ('address', 'spm', 'xn', 'ttl', 'sv2address', 'min', 'start', 'max')])
    field('address').fill('bitcoincash:qnonsense')
    pg.click('[data-save="address"]')
    check('a wrong payout address is refused, and not sent', 'Invalid BCH address' in pg.locator('.bb-say.bad').first.inner_text() and not sent('/api/config'), sent('/api/config'))
    field('address').fill(f' {B} ')
    pg.live(state())
    pg.wait_for_timeout(300)
    check('what is being typed stays while the pool goes on telling', field('address').input_value().strip() == B, field('address').input_value())
    pg.click('[data-save="address"]')
    pg.wait_for_selector('.bb-say.ok')
    check('a right one is saved, without the spaces', sent('/api/config')[-1] == {'payoutAddress': B, 'everywhere': True}, sent('/api/config'))
    check('and it says that the miners have to be changed, too', 'username of the miner that found it' in pg.locator('.bare').inner_text())
    st = state()
    st['payoutAddress'] = B
    for w in st['workers'][:2]:
        w['pays'] = A
    pg.tell('CONFIG', {'payoutAddress': B, 'sv2Address': A})
    pg.live(st)
    pg.wait_for_timeout(400)
    check('miners that pay another address are named', 'S19XP, Avalon-Nano' in text(pg, '[data-elsewhere]'), pg.locator('[data-elsewhere]').count())
    # 3.9.74: one address for both pools. Two different ones from before are shown in both places, and nothing is changed unasked
    two = lambda: [re.sub(r'\s+', ' ', t) for t in pg.locator('[data-pays-two]').all_inner_texts()]          # noqa: E731
    end = lambda a: a.split(':')[-1][:8] + '…' + a[-6:]          # noqa: E731
    check('two addresses: both places say so, each with the other one', len(two()) == 2 and end(A) in two()[0] and end(B) in two()[1], two())
    for k, v in (('spm', '12'), ('xn', '8'), ('ttl', '30'), ('sv2address', B)):
        field(k).fill(v)
    pg.click('[data-save="sv2"]')
    pg.wait_for_timeout(400)
    check('the SV2 pool', sent('/api/cash/sv2')[-1:] == [{'address': B, 'sharesPerMinute': '12', 'extranonce2Bytes': '8', 'workerTtlMin': '30', 'everywhere': True}], sent('/api/cash/sv2'))
    pg.tell('CONFIG', {'payoutAddress': B, 'sv2Address': B})
    pg.wait_for_timeout(300)
    check('saved there, it is one for both: the page above says nothing any more', not [t for t in two() if 'Your SV2 pool still pays' in t], two())
    field('sv2address').fill('1nope')
    pg.click('[data-save="sv2"]')
    pg.wait_for_timeout(300)
    check('not with a wrong address', len(sent('/api/cash/sv2')) == 1)
    for k, v in (('min', '5'), ('start', '900'), ('max', '4000')):
        field(k).fill(v)
    pg.click('[data-save="difficulty"]')
    pg.wait_for_timeout(300)
    check('the difficulty', sent('/api/cash/diff')[-1:] == [{'min': '5', 'start': '900', 'max': '4000'}], sent('/api/cash/diff'))
    check('electricity is folded', field('rate').count() == 0)
    pg.click('[data-part="power"]')
    three = lambda: [re.sub(r'\s+', ' ', t) for t in pg.locator('.bb-three div').all_inner_texts()]          # noqa: E731
    check('and counts with what the miners report: 1139 W', field('watts').get_attribute('placeholder') == '1139' and three()[0].startswith('$3.28'), (field('watts').get_attribute('placeholder'), three()))
    before = len(sent('/api/config'))
    field('watts').click()
    field('watts').press_sequentially('2000', delay=40)
    check('typed watts count at once', three()[0].startswith('$5.76'), three())
    pg.wait_for_timeout(900)
    check('and are saved once, not with every key', sent('/api/config')[before:] == [{'rigWatts': 2000}], sent('/api/config')[before:])
    field('rate').focus()
    pg.wait_for_timeout(50)
    field('rate').press_sequentially('0,31', delay=40)
    pg.wait_for_timeout(900)
    check('a price with a comma', sent('/api/config')[-1] == {'kwhPrice': .31} and three()[0].startswith('$14.88'), (sent('/api/config')[-1], three()))
    check('no errors', not pg.errs, pg.errs)
    pg.context.close()
    pg = opened(visit, says={'/api/cash/sv2': {**SV2, 'activeSpm': 12}})
    check('saved, and the pool runs with another value: it says so', re.search(r'18.*12', text(pg, '.bb-note')) is not None, pg.locator('.bb-note').count())
    pg.context.close()
    pg = opened(visit, says={'/api/cash/sv2': {**SV2, 'enabled': False, 'address': ''}})
    check('SV2 off: no address to copy and no log', pg.locator('[data-sv2="off"]').count() == 1 and pg.locator('[data-copy="sv2url"], [data-copy="sv2key"]').count() == 0 and 'download log' not in pg.locator('.bare').inner_text().lower())
    pg.context.close()


def lists(visit):
    print('\n--- The miners and the blocks', flush=True)
    pg = opened(visit)
    sent = lambda path: [b for p, b in pg.posts if p == path]          # noqa: E731
    rows = [re.sub(r'\s+', ' ', t) for t in pg.locator('[data-miner]').all_inner_texts()]
    check('the fastest first, the one that is off last', [r.replace('● ', '').split()[0] for r in rows] == ['S19XP', 'Avalon-Nano', 'NerdQAxe', 'Bitaxe', 'Garage'] and 'offline' in rows[4], rows)
    check('accepted and refused, and how long it has been on', '✓ 1,159 ✕ 8' in rows[0] and 'up 1d 7h' in rows[0] and 'up 7d+' in rows[1] and 'up' not in rows[4].split(), rows[0])
    pg.click('[data-miner] .no')
    check('a tap on the refused ones says why', 'Stale 7' in text(pg, '.why') and 'Low difficulty 1' in text(pg, '.why') and 'came in after a new block' in text(pg, '.why'), text(pg, '.why'))
    check('only one that is off can be taken off the list', pg.evaluate("[...document.querySelectorAll('[data-remove]')].map((e) => e.dataset.remove)") == [f'{A}.Garage'])
    for sel, path, body in ((f'[data-reset="{A}.NerdQAxe"]', '/api/reset-best-diff', {'worker': f'{A}.NerdQAxe'}), ('[data-reset="all"]', '/api/reset-best-diff', {}), ('[data-remove]', f'/api/miners/remove/{A.replace(":", "%3A")}.Garage', {})):
        n = len(sent(path))
        pg.click(sel)
        pg.wait_for_timeout(150)
        asked = text(pg, sel)
        one = len(sent(path)) == n
        pg.click(sel)
        pg.wait_for_timeout(300)
        check(f'{path[:22]}: the first tap asks ({asked}), the second does it', one and '?' in asked and sent(path)[n:] == [body], (one, sent(path)))
    pg.click('[data-reset="all"]')
    pg.wait_for_timeout(2800)
    check('and the question goes away by itself', text(pg, '[data-reset="all"]').lower() == 'reset best')
    pg.click(f'[data-miner="{A}.S19XP"] .who')
    pg.wait_for_selector('.ls-pop')
    check('a tap on a name opens the miner’s window', 'S19XP' in pg.locator('.ls-pop').inner_text())
    pg.keyboard.press('Escape')
    blocks = [re.sub(r'\s+', ' ', t) for t in pg.locator('[data-block]').all_inner_texts()]
    check('the blocks: found, paid by another pool, lost', len(blocks) == 4 and '983,934 S19XP' in blocks[0] and '61.3%' in blocks[0] and '702G' in blocks[0] and '148%' in blocks[1] and 'found on another pool' in blocks[2] and 'lost' in blocks[3], blocks)
    links = pg.evaluate("[...document.querySelectorAll('[data-block] a')].map((a) => a.href)")
    check('with links to an explorer', len(links) == 3 and all(re.match(r'https://blockchair\.com/bitcoin-cash/block/[0-9a-f]{64}$', x) for x in links), links)
    check('no errors', not pg.errs, pg.errs)
    pg.context.close()
    st = state()
    st['blocks'] = [{**st['blocks'][0], 'height': 900000 + k, 'hash': f'{k:064x}'} for k in range(60)]
    st.update(blocksElsewhere=[], blockIssues=[])
    st['workers'][0]['name'] = f'{A}.<img src=x onerror=window.__hit=1>'
    pg = opened(visit, st=st)
    check('sixty blocks: 25, then more', pg.locator('[data-block]').count() == 25 and '35' in text(pg, '.bb-more'))
    pg.click('.bb-more button')
    check('50 after a tap', pg.locator('[data-block]').count() == 50)
    check('a miner’s name is only a name', pg.evaluate('window.__hit') is None and '<img' in pg.locator('[data-miner]').first.inner_text())
    pg.context.close()
    st = state()
    st.update(workers=[], blocks=[], blocksElsewhere=[], blockIssues=[], bestshare=0, odds={}, kwhPrice=None)
    st['hashrate'].update(current=0, averages={})
    st['pool'].update(hashrateWindows={})
    st['shares'].update(accepted=0, acceptedCount=0, rejectedCount=0, stale=0)
    pg = opened(visit, st=st)
    all_ = pg.locator('.bare').inner_text()
    check('nothing yet: it says what to do', 'No miners connected yet' in all_ and 'No blocks yet' in all_ and text(pg, '[data-state-word]').lower() == 'idle' and not re.search(r'NaN|undefined|Infinity|null', all_), re.findall(r'.{20}(?:NaN|undefined|Infinity|null).{20}', all_))
    pg.click('[data-part="power"]')
    check('electricity without anything: what to enter', 'Enter your price' in text(pg, '.bb-cost'))
    check('no errors', not pg.errs, pg.errs)
    pg.context.close()


def party(visit):
    print('\n--- The old celebration', flush=True)
    for on in (True, False):
        st = state()
        pg = opened(visit, st=st)
        if not on:
            pg.click('[data-party]')
        new = state()
        new['blocks'] = [{'height': 983999, 'hash': f'{0x99:064x}', 'ts': int(time.time() * 1000), 'timestamp': int(time.time() * 1000), 'finder': new['workers'][0]['name'], 'protocol': 'sv2', 'shareDiff': 640e9}] + new['blocks']
        pg.live(new)
        pg.wait_for_timeout(1700)
        if on:
            said = text(pg, '.bbp') if pg.locator('.bbp').count() else ''
            check('a block is found: the pickaxe, the cube and the bills', pg.locator('.bbp.struck .bbp-cube').count() == 1 and '983,999' in said and '640' in said and 'BLOCK FOUND' in said, said)
            lit = pg.evaluate("(() => { const c = document.querySelector('.bbp canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; })()")
            check('bills are in the air', lit > 2000, lit)
            pg.click('.bbp')
            pg.wait_for_timeout(200)
            check('a tap closes it', pg.locator('.bbp').count() == 0)
        else:
            check('switched off: none, and the block is on the list', pg.locator('.bbp').count() == 0 and '983,999' in pg.locator('.bb-list.blocks').inner_text())
            check('remembered by the old page’s name for it', pg.evaluate("localStorage.getItem('celebOff')") == '1')
            pg.click('[data-preview]')
            pg.wait_for_timeout(300)
            check('the preview shows it all the same', pg.locator('.bbp').count() == 1)
        check('no errors', not pg.errs, pg.errs)
        pg.context.close()


def trouble(visit):
    print('\n--- When something is wrong', flush=True)
    pg = opened(visit)
    st = state()
    st['trouble'] = {'what': 'node', 'sec': 300}
    pg.live(st)
    pg.wait_for_selector('.bare .ls-trouble')
    check('the node is gone: the line at the top, and offline beside the name', 'node' in text(pg, '.ls-trouble').lower() and text(pg, '[data-state-word]').lower() == 'offline', text(pg, '[data-state-word]'))
    check('it runs into nothing', not pg.evaluate(OUT), pg.evaluate(OUT))
    pg.live({**state(), 'trouble': None})
    pg.wait_for_timeout(300)
    check('and it goes when it is back', pg.locator('.ls-trouble').count() == 0)
    pg.hang_up()
    pg.wait_for_timeout(500)
    check('no line to the pool: it says that it connects again', text(pg, '[data-state-word]').lower() == 'reconnecting', text(pg, '[data-state-word]'))
    pg.context.close()
    pg = opened(visit, says={'/api/cash/sv2': {'error': 'x'}})
    check('no errors', not pg.errs, pg.errs)
    pg.context.close()


def words(visit):
    print('\n--- In every language', flush=True)
    english = None
    for lang in T.LANGS:
        for size in (PHONE, SMALL):
            pg = opened(visit, size, lang=lang)
            pg.click('[data-part="power"]')
            pg.wait_for_timeout(150)
            bad = pg.evaluate(OUT)
            check(f'{lang} {size[0]}: everything has its place', not bad and pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), bad)
            if size == PHONE:
                said = pg.evaluate("[...document.querySelectorAll('.bare h2 > span:first-child, .bare .k, .bare .bb-hint, .bare .bb-say, .bare .bb-btn, .bare .h > div, .bare label, .bare .badge, .bare .bb-foot small')].map((e) => (e.querySelector('input') ? [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('') : e.textContent).trim()).filter(Boolean)")
                if lang == 'en':
                    english = said
                else:
                    same = sorted({a for a, b in zip(said, english) if a == b and re.search('[a-z]{3}', a) and a not in ('Hashrate', 'Stratum V2', 'solo', 'Stratum URL', 'Node')})
                    check(f'{lang}: nothing is left in English', len(said) == len(english) and not [x for x in same if x not in SAME.get(lang, ())], same)
            pg.context.close()


# words that are the same there
SAME = {'fr': ('Effort', 'Node'), 'de': ('Status', 'Start', 'Min', 'Node', 'Block', 'SV2-URL'), 'nl': ('Status', 'Start', 'Node'), 'id': ('Status', 'Node'), 'pt': ('Status',), 'it': ('Password', 'Node'), 'pl': ('Status', 'Start'), 'vi': ('Node',), 'tr': (), 'es': ('Min',)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', required=True)
    ap.add_argument('--chrome')
    ap.add_argument('--webkit', action='store_true')
    ap.add_argument('--part', default='theme,page,settings,lists,party,trouble,words')
    args = ap.parse_args()
    if not args.chrome and not args.webkit:
        ap.error('--chrome PATH or --webkit')
    t0 = time.time()
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)
        for part in args.part.split(','):
            {'theme': theme, 'page': page, 'settings': settings, 'lists': lists, 'party': party, 'trouble': trouble, 'words': words}[part](visit)
        browser.close()
    print(f'\nall passed ({time.time() - t0:.0f} s)' if not failures else f'\n{len(failures)} FAILED: ' + '; '.join(failures))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
