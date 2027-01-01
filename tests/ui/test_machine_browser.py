#!/usr/bin/env python3
"""An Antminer S19 XP with TNA-OS, all of it on a phone (3.9.70), in a real browser: the built dashboard with a stand-in pool, whose
answers come from the pool's own code (tests/api/antminer_rig.js). Gavin, with its own page in his hand: "Everything runs off the
screen and is crammed on phones. Maybe make a mobile version?"

  - it opens where the miner's own page is opened now, by its address in the miner's window, and with a button there; X and Escape
    close it. A miner of any other kind has neither, and its address leads where it always did
  - six gauges, as its own page has five; what really arrives; why shares were refused; what it does twice, and the way out
  - each chip's square has its number inside and its state's color; a tap tells more. Two that are ill are seen at once
  - Apply sends only what was changed, and nothing before it is pressed; what stops the miner is asked about first
  - 3.9.74, all that its own page has: its pools (a pasted link fills in the form, and how it went is told), presets, the power supply,
    a speed for each board, its name. "So why did you leave out the pool settings from the new S19XP web page??????"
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

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

check = T.check
SAY = json.loads(subprocess.run(['node', os.path.join(T.ROOT, 'tests', 'api', 'antminer_rig.js')], check=True, capture_output=True, text=True).stdout)
CREW = "() => { const c = document.querySelector('.ss-carousel'), e = [...c.children].findIndex((x) => /the crew/i.test(x.innerText)); if (e >= 0) c.scrollTo({ left: e * c.clientWidth, behavior: 'instant' }); }"
OPEN = "(n) => [...document.querySelectorAll('.ls-list span[title], [data-hero]')].find((x) => (x.title || x.dataset.hero || '').endsWith(n)).click()"
# whatever reaches over the screen's edge or over what it stands in, and words that are cut
OVER = """() => { const W = document.documentElement.clientWidth, out = [], root = document.querySelector('.ls-mp'); if (root.scrollWidth > root.offsetWidth + 1) out.push('the page itself');      // the bar at its side counts in Safari's engine on a computer, in Arabic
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

        TABS = ['Overview', 'Board', 'Pools', 'Settings', 'System']

        def window(coin, page='his', shares='shares', name='s19xp', mine=True, **more):
            """→ the dashboard with a miner's window open; mine: an S19 XP with TNA-OS. .asks(): what was sent to it"""
            st = copy.deepcopy(T.state(coin))
            w = next(x for x in st['workers'] if x['name'].endswith('.' + name))
            w['ip'] = '192.168.50.8'
            w['live'] = {**w['live'], 'httpTunable': True, 'model': w['minerType'], **({'phonePage': True} if mine else {})}
            pg = visit(coin, st, size=more.pop('size', (375, 812)), store={'ss_tuning_seen_v1': '3', **more.pop('store', {})}, **more)
            pg.at = '/api/miners/machine/' + w['name'].replace(':', '%3A')
            pg.answers['/api/miners/records'] = {'records': {w['name']: {'adapter': 'cgminer', 'ip': '192.168.50.8', 'live': w['live']}}}
            pg.answers[pg.at], pg.answers[pg.at + '/shares'], pg.answers[pg.at + '/pools'] = {'ok': True, 'page': SAY[page]}, SAY[shares], SAY['pools']
            pg.asks = lambda: [b for q, b in pg.posts if '/miners/machine/' in q]
            pg.evaluate(CREW)
            pg.wait_for_timeout(300)
            pg.evaluate(OPEN, name)
            pg.locator('.ls-pop').last.wait_for()
            pg.wait_for_timeout(400)
            return pg

        def opened(*a, tab='Overview', **k):
            """→ the same, with the miner's page open at a tab"""
            pg = window(*a, **k)
            pg.locator('[data-machine-open]').click()
            pg.locator('[data-machine-rings]').wait_for()
            pg.wait_for_timeout(250)
            go(pg, tab)
            return pg

        def go(pg, tab):
            if tab != 'Overview' or pg.locator('.ls-mp nav button.on').count() != 1:
                pg.locator('.ls-mp nav button').nth(TABS.index(tab)).click()
                pg.wait_for_timeout(150)

        print('[1] The way there and back')
        for coin in ('btc', 'bch'):
            pg = window(coin)
            there = pg.locator('.ls-mp')
            pg.locator('[data-miner-link]').click()
            there.wait_for()
            check(f"[{coin}] a tap on the miner's address opens its page", there.count() == 1 and pg.url.split('/')[2] and len(pg.context.pages) == 1, len(pg.context.pages))
            pg.locator('.ls-mp .hd button').click()
            check('  X closes it, and its window is still there', there.count() == 0 and pg.locator('[data-machine-open]').count() == 1)
            pg.locator('[data-machine-open]').click()
            there.wait_for()
            pg.keyboard.press('Escape')
            pg.wait_for_timeout(100)
            check('  so does Escape, and only that', there.count() == 0 and pg.locator('[data-machine-open]').count() == 1, (there.count(), pg.locator('[data-machine-open]').count()))
            check('  no page errors', not pg.errs, pg.errs)
            pg.context.close()
        pg = window('btc', name='bitaxe', mine=False)
        link = pg.locator('[data-miner-link]')
        check('any other miner: no such button, and its address leads to its own page', pg.locator('[data-machine-open]').count() == 0 and link.get_attribute('href') == 'http://192.168.50.8' and link.get_attribute('target') == '_blank' and 'OPEN MINER WEB UI' in link.inner_text(), (pg.locator('[data-machine-open]').count(), link.get_attribute('href'), link.inner_text()))
        pg.context.close()

        print('[2] What it shows')
        for coin in ('btc', 'bch'):
            pg = opened(coin)
            rings = [' '.join(x.split()) for x in pg.locator('[data-machine-rings] > div').all_text_contents()]
            check(f'[{coin}] six gauges', len(rings) == 6 and all(a in b for a, b in zip(('395MHz', '12.50V', '64°C', '81%7,507 rpm', '110BM1366', '≈863watts'), rings)), rings)
            real = pg.locator('[data-machine-real]').inner_text()
            check('  what really arrives, and that nothing is done twice', '38.4' in real and '44.8' in real and 'None of its work is done twice' in real, real)
            why = pg.locator('[data-machine-refused]').inner_text()
            check('  why shares were refused', re.search(r'Stale\s+3', why) and re.search(r'Low difficulty\s+1', why) and 'no reason given' in why, why)
            line = pg.locator('[data-machine-chart]')
            seen = []
            for k in ('work', 'temp', 'fan'):
                pg.locator('.ls-mp .pick button').nth(('work', 'temp', 'fan').index(k)).click()
                seen.append((line.get_attribute('data-machine-chart'), line.locator('path.line').count()))
            check('  its lines: two for its work, one for its heat and its fans', seen == [('work', 2), ('temp', 1), ('fan', 1)], seen)
            pg.locator('.ls-mp .pick button').first.click()
            pg.locator('[data-machine-span] button').nth(1).click()
            pg.wait_for_timeout(100)
            day = (line.locator('[data-machine-span]').get_attribute('data-machine-span'), line.locator('path.line').count(), line.locator('.leg').inner_text().strip(), len(set(line.locator('.when span').all_text_contents())))
            check('  and one over the whole day, as the miner kept it', day == ('day', 1, 'the miner says', 3), day)
            check('  one best share, when the one since its start is the same', pg.locator('[data-machine-best-now]').count() == 0)
            should = pg.locator('[data-machine-should]').inner_text()
            check('  what its chips can do at this speed', should == 'At 395 MHz its chips can do 38.8 TH/s.', should)
            pg.context.close()
        # 3.9.72: how many of a hundred were refused, and red only when that means something
        for ok, no, says, bad in ((14942, 42, '0.3%', ''), (1000, 30, '2.9%', 'bad'), (40, 7, '14.9%', ''), (90000, 3, '<0.1%', ''), (500, 0, None, '')):
            SAY['counted'] = {**SAY['his'], 'shares': {**SAY['his']['shares'], 'ok': ok, 'no': no}}
            pg = opened('btc', page='counted')
            r = pg.evaluate("() => { const e = document.querySelector('[data-machine-no]'), b = e.querySelector('b'); return [b.textContent, e.querySelector('small').textContent, e.dataset.machineNo, getComputedStyle(b).color === getComputedStyle(e.previousElementSibling.querySelector('b')).color]; }")
            check(f'{no} of {ok + no:,} refused: {says or "no percent"}{", in red" if bad else ""}', r[0] == str(no) and (says in r[1] if says else '%' not in r[1]) and r[2] == bad and r[3] == (not bad) and not pg.errs and not pg.evaluate(OVER), (r, pg.evaluate(OVER)))
            pg.context.close()
        # 3.9.72: the scale's number lay on the line of a miner that ran close to it (Gavin's own, at 49 of 50 TH/s)
        SAY['high'] = {**SAY['shares'], 'arrived': [[t, 49.7e12 - 1.5e12 * (i % 3)] for i, (t, _) in enumerate(SAY['shares']['arrived'])]}
        for lang in ('en', 'ar'):
            pg = opened('btc', shares='high', store={'ss_lang_v1': lang})
            r = pg.evaluate("() => { const g = document.querySelector('.ls-mp .graph'), q = (s) => g.querySelector(s).getBoundingClientRect(), l = [...g.querySelectorAll('.line')].map((e) => e.getBoundingClientRect()), pick = document.querySelector('.ls-mp .pick').getBoundingClientRect(); return { says: g.querySelector('.hi').textContent, hi: q('.hi').bottom, over: q('.hi').top - pick.bottom, line: Math.min(...l.map((x) => x.top)), ground: getComputedStyle(g.querySelector('.lo')).backgroundColor, when: [...document.querySelectorAll('.ls-mp .when span')].map((e) => Math.round(e.getBoundingClientRect().left)) }; }")
            check(f'a line close to the top of its scale is all there ({lang})', r['says'].startswith('50') and r['hi'] <= r['line'] + .5 and r['over'] >= 2 and r['ground'] == 'rgba(0, 0, 0, 0)', r)
            check('  and its times run the way the line does', r['when'] == sorted(r['when']), r['when'])      # (in Arabic the latest stood under the oldest end)
            pg.context.close()
        pg = opened('btc', page='twice')
        real = pg.locator('[data-machine-real]')
        check('at 460 MHz: how much it does twice, and the speed that is better', '14 % of its work is done twice' in real.inner_text() and real.locator('.go').text_content() == 'Set it to 395 MHz', real.inner_text())
        real.locator('.go').click()
        pg.wait_for_timeout(150)
        check('  one tap sets it', pg.asks() == [{'mhz': 395, 'what': 'set'}], pg.asks())
        now = pg.locator('[data-machine-best-now]').inner_text()
        check('  its best share of all, and the one since its start', re.search(r'Best since its start\s+41\.02\s?M', now), now)
        pg.context.close()
        pg = opened('btc', page='hot')
        check('slowed down by its heat: how fast it is, and how fast it was told to be', '370/ 395 MHz' in ' '.join(pg.locator('[data-machine-rings] > div').first.text_content().split()), pg.locator('[data-machine-rings] > div').first.text_content())
        why = pg.locator('[data-machine-slowed]')
        check('  and why, right below', 'It is at 64° now, so it runs slower than you set it.' in why.inner_text(), why.inner_text())
        why.click()
        pg.wait_for_timeout(150)
        check('  a tap on it leads to Settings, where that can be changed', 'WHEN IT GETS HOT' in pg.locator('.ls-mp').inner_text().upper() and 'It is at 64° now' in pg.locator('.ls-mp').inner_text())
        pg.context.close()

        print('[3] Its chips')
        # 3.9.74: in LoneStrike Cash, over SV2, the app keeps the shares itself, and has few at first. Gavin: "I moved the miner over to
        # BCH and its not showing the page at all!"
        SAY['soon'] = {**SAY['shares'], 'hours': 1, 'shares': 77, 'chips': None, 'late': None, 'last': None, 'soon': True, 'arrived': [], 'refused': {'all': True, 'of': [{'why': 'Ntime out of range', 'n': 2, 'last': 0}]}}
        SAY['hour'] = {**SAY['shares'], 'hours': 1}
        pg = opened('bch', shares='soon')
        why = pg.locator('[data-machine-refused]').inner_text()
        check('LoneStrike Cash, few shares yet: why some were refused, and no span, since these are all', re.search(r'Ntime out of range\s+2', why) and 'last' not in why.lower(), why)
        go(pg, 'Board')
        soon = pg.locator('[data-machine-soon]').inner_text() if pg.locator('[data-machine-soon]').count() else None
        check('  its Board says what will be there, and when', soon and '110 × BM1366' in soon and 'half an hour' in soon and not pg.locator('[data-machine-chips]').count() and not pg.errs, (soon, pg.errs))
        pg.context.close()
        pg = opened('bch', shares='hour', tab='Board')
        head = pg.locator('[data-machine-chips] > h4').inner_text().lower()
        check('  then each chip, from the last hour', 'last hour' in head and pg.locator('.chips button').count() == 110, head)
        pg.context.close()
        for coin in ('btc', 'bch'):
            pg = opened(coin, tab='Board')
            sq = pg.locator('.chips button')
            nums, kinds = [int(x) for x in sq.all_text_contents()], pg.evaluate("() => [...document.querySelectorAll('.chips button')].map((b) => b.dataset.chip)")
            check(f'[{coin}] 110 squares, each with its number; together what really arrives', len(nums) == 110 and abs(sum(nums) - 38400) < 60, (len(nums), sum(nums)))
            check('  the 8th finds too little, the 24th nothing any more, all others are well', [i for i, k in enumerate(kinds) if k != 'good'] == [7, 23] and kinds[7] == 'less' and kinds[23] == 'none', kinds)
            colors = pg.evaluate("() => [0, 7, 23].map((i) => getComputedStyle(document.querySelectorAll('.chips button')[i]).backgroundColor)")
            legend = pg.locator('[data-machine-chips] .leg').inner_text()
            check('  three states, three colors, and what they mean', len(set(colors)) == 3 and re.search(r'work as they should: 108\s+find less: 1\s+find nothing: 1', legend), (colors, legend))
            sq.nth(23).click()
            one = pg.locator('[data-machine-one]').inner_text()
            check('  a tap on one tells more', 'CHIP 24' in one.upper() and re.search(r'Shares\s+40', one) and 'Last share' in one and f'{nums[23]} GH/s' in one and 'can’t tell its own temperature' in one, one)
            pg.keyboard.press('ArrowDown')
            check('  the arrow keys lead on', pg.locator('[data-machine-one]').get_attribute('data-machine-one') == '34', pg.locator('[data-machine-one]').get_attribute('data-machine-one'))
            sq.nth(33).click()
            check('  another tap closes it', pg.locator('[data-machine-one]').count() == 0)
            check('  what the board found in 30 seconds, as on its own page', re.search(r'Nonces in 30 seconds\s+1,131', pg.locator('.ls-mp').inner_text()))
            pg.context.close()
        pg = opened('btc', page='s21', shares='others', tab='Board')
        sq = pg.locator('.chips button')
        check('chips that have a thermometer: first what they find, as the miner counts it', sq.count() == 108 and sq.first.text_content() == '600' and 'As the miner counts it itself' in pg.locator('[data-machine-chips]').inner_text(), (sq.count(), sq.first.text_content()))
        pg.locator('.ls-mp .slots button').nth(1).click()
        kinds = pg.evaluate("() => [...document.querySelectorAll('.chips button')].map((b) => b.dataset.chip)")
        check('  the board that has lost a chip: 107, one of them silent', len(kinds) == 107 and [i for i, k in enumerate(kinds) if k != 'good'] == [3] and kinds[3] == 'none', kinds)
        pg.locator('[data-machine-chips] .pick button').nth(1).click()
        kinds = pg.evaluate("() => [...document.querySelectorAll('.chips button')].map((b) => b.dataset.chip)")
        check('  then their temperatures, the hot one in orange', sq.first.text_content() == '60' and sq.nth(50).text_content() == '86' and [i for i, k in enumerate(kinds) if k != 'good'] == [50], (sq.first.text_content(), sq.nth(50).text_content()))
        pg.context.close()

        print('[4] What it is told')
        pg = opened('btc', tab='Settings')
        speed = pg.locator('.ls-mp input[aria-label="Speed"]:not([type=range])').first
        speed.click()
        pg.keyboard.press('ControlOrMeta+a')
        pg.keyboard.type('350')
        pg.keyboard.press('Tab')
        bar = pg.locator('.ls-mp .apply')
        check('a new speed: nothing is sent yet, and Apply is there', bar.count() == 1 and not pg.asks(), pg.asks())
        bar.locator('.go').first.click()
        check('  Undo: the old one is back', speed.input_value() == '395' and bar.count() == 0, speed.input_value())
        pg.locator('.ls-mp .preset button').nth(1).click()
        pg.locator('.ls-mp button[aria-label="Fans to full −"]').click()
        want = {'mhz': int(speed.input_value()), 'warn': 59, 'what': 'set'}
        bar.locator('.go').last.click()
        pg.wait_for_timeout(150)
        check('  Apply sends what was changed, and nothing else', pg.asks() == [want] and want['mhz'] < 395, (pg.asks(), want))
        pg.context.close()
        pg = opened('btc', page='s21', shares='others', tab='System')
        asked = []
        pg.on('dialog', lambda d: asked.append(d.message))
        pg.locator('.ls-mp .go').first.click()
        first = list(asked)
        pg.locator('.ls-mp .go').nth(1).click()
        pg.wait_for_timeout(150)
        check('the whole miner: it says that it cools down first, and how long that takes', 'It cools down first' in pg.locator('.ls-mp .note').inner_text(), pg.locator('.ls-mp .note').inner_text())
        pg.locator('.ls-mp .go.r').click()
        pg.wait_for_timeout(200)
        check('restart: only the mining at once; the whole miner, and stopping it, after a question', not first and len(asked) == 2 and [b['what'] for b in pg.asks()] == ['restart', 'reboot', 'off'], (asked, pg.asks()))
        go(pg, 'Board')
        pg.locator('.ls-mp [role=switch]').first.click()
        pg.wait_for_timeout(150)
        check('  a board switched off, after a question', len(asked) == 3 and pg.asks()[-1] == {'board': 0, 'on': False, 'what': 'enable'}, (asked, pg.asks()[-1:]))
        pg.context.close()
        pg = opened('btc', tab='System')
        check("his 0.8.1 can't stop and start its boards, so it isn't offered", pg.locator('.ls-mp .go.r').count() == 0 and pg.locator('.ls-mp a.go').get_attribute('href') == 'http://192.168.50.8/')
        pg.answers[pg.at] = {'ok': False, 'error': 'silent'}
        pg.locator('.ls-mp [role=alert]').wait_for(timeout=15000)
        check("it doesn't answer: that is said, and what it said last stays", 'answer right now' in pg.locator('.ls-mp [role=alert]').inner_text() and 'TNA-OS 0.8.1' in pg.locator('.ls-mp').inner_text())
        pg.answers[pg.at] = {'ok': True, 'page': SAY['his']}
        pg.locator('.ls-mp [role=alert]').wait_for(state='detached', timeout=15000)
        check('  and it is gone when the miner is back', True)
        pg.locator('.ls-mp .go').nth(1).click()
        pg.answers[pg.at] = {'ok': False, 'error': 'silent'}
        pg.locator('.ls-mp section[role=status]').wait_for(timeout=15000)
        check('  silent after it was told to restart: that is what it does, and no fault', pg.locator('.ls-mp section[role=status]').inner_text() == 'Restarting…' and pg.locator('.ls-mp [role=alert]').count() == 0)
        pg.context.close()

        print('[5] Its pools')
        KEY, LINK = SAY['KEY'], '9bMxuZEoS6iXEP7pnZTTQd9ad4mwTULBhyGnBwpFgzLgJb5SWri'
        for coin in ('btc', 'bch'):
            pg = opened(coin, tab='Pools', ports={'sv2Pubkey': LINK, 'sv2': '33335', 'main': '3335'})
            box, note = pg.locator('[data-machine-pool]'), pg.locator('.ls-mp .note')
            first = ' '.join(box.first.inner_text().split())
            check(f'[{coin}] both of them, with address, protocol, name and shares', box.count() == 2 and all(x in first for x in ('192.168.50.228:3336', 'Stratum V2', 'bc1qexam…le00.S19XP', '37,529', '10,262 accepted', '3.95 G')) and 'Stratum V1' in box.nth(1).inner_text(), first)
            check('  extranonce where the pool has Stratum V1, and that V2 has it built in; keepalive for all of them', box.first.locator('[role=switch]').count() == 0 and re.search(r'Extranonce subscribe\s+built into V2', box.first.inner_text()) and box.nth(1).locator('[role=switch]').get_attribute('aria-label') == 'Extranonce subscribe' and pg.locator('[data-machine-line] [role=switch]').get_attribute('aria-checked') == 'false', (box.first.locator('[role=switch]').count(), box.nth(1).locator('[role=switch]').count()))
            check('  the keys are in no form yet, and nothing was sent', KEY not in pg.locator('.ls-mp').inner_html() and not pg.asks(), pg.asks())
            box.first.locator('.go', has_text='Change').click()
            form = pg.locator('[data-machine-form=main]')
            f = {k: form.locator(f'input[name={k}]') for k in ('host', 'port', 'user', 'pass')}
            check('  the form has what it has now', [f[k].input_value() for k in f] == ['192.168.50.228', '3336', SAY['USER'], 'x'] and form.locator('input[name=key]').input_value() == KEY, [f[k].input_value() for k in f])
            form.locator('[data-machine-here]').click()
            check('  one tap fills in this LoneStrike, at the address the miner reaches it', [f['host'].input_value(), f['port'].input_value(), form.locator('input[name=key]').input_value(), f['pass'].input_value()] == ['192.168.50.228', '33335', LINK, 'x'] and f['user'].input_value().endswith('.s19xp'), [f[k].input_value() for k in f])
            f['host'].fill('stratum+tcp://solo.ckpool.org:3333')
            check('  a pasted link fills in the rest, and the key goes with a pool that has none', [f['host'].input_value(), f['port'].input_value()] == ['solo.ckpool.org', '3333'] and form.locator('input[name=key]').count() == 0, [f[k].input_value() for k in f])
            check('  it says that the miner is offline here then', 'is offline here' in form.inner_text(), form.inner_text()[-160:])
            f['host'].fill('not a pool')
            form.locator('button[type=submit]').click()
            check('  a wrong address is said where it stands', form.locator('.fld.no').count() == 1 and 'That is no address of a pool.' in form.locator('.fld.no').inner_text() and not pg.asks(), form.inner_text()[:200])
            f['host'].fill(f'stratum2+tcp://192.168.50.228:33335/{LINK}')
            f['user'].fill('')
            form.locator('button[type=submit]').click()
            check('  so is a name that is missing', 'who mines' in form.locator('.fld.no').inner_text() and not pg.asks())
            f['user'].fill('qqexample.S19XP')
            pg.answers[pg.at + '/pools'] = {'ok': True, 'pools': None, 'job': {'state': 'going', 'at': 1}}
            form.locator('button[type=submit]').click()
            pg.locator('[data-machine-busy]').wait_for()
            want = {'at': 0, 'what': 'pools', 'pool': {'host': '192.168.50.228', 'port': 33335, 'v2': True, 'called': 'v2', 'key': LINK, 'user': 'qqexample.S19XP', 'pass': 'x', 'quota': 1}}
            check('  saved: the new one is sent', pg.asks() == [want], (pg.asks(), want))
            check('  and as long as its mining starts again, nothing else can be changed', pg.locator('[data-machine-form]').count() == 0 and all(b.is_disabled() for b in pg.locator('[data-machine-pool] .go').all()) and pg.locator('[data-machine-swap]').count() == 0)
            new = {'host': '192.168.50.228', 'port': 33335, 'v2': True, 'key': LINK, 'user': 'qqexample.S19XP', 'pass': 'x'}
            pg.answers[pg.at + '/pools'] = {'ok': True, 'pools': [new, SAY['pools']['pools'][1]], 'job': {'state': 'ok', 'at': 2}}
            pg.locator('[data-machine-busy]').wait_for(state='detached', timeout=15000)
            check('  once it has it, it says so, and shows it', 'has taken it' in note.inner_text() and '192.168.50.228:33335' in box.first.inner_text(), (note.all_inner_texts(), box.first.inner_text()[:120]))
            pg.answers[pg.at + '/pools'] = {'ok': True, 'pools': None, 'job': {'state': 'going', 'at': 3}}
            pg.locator('[data-machine-swap]').click()
            pg.locator('[data-machine-busy]').wait_for()
            pg.answers[pg.at + '/pools'] = {**SAY['pools'], 'job': {'state': 'bad', 'at': 4, 'error': 'not_taken'}}
            pg.locator('[data-machine-busy]').wait_for(state='detached', timeout=15000)
            check('  swapped with one tap; and it says when the miner didn\'t take it', pg.asks()[-1] == {'swap': True, 'what': 'pools'} and 'has its old pools' in note.inner_text(), (pg.asks()[-1:], note.all_inner_texts()))
            check('  no page errors', not pg.errs, pg.errs)
            pg.context.close()
        SAY['alone'] = {**SAY['his'], 'pools': SAY['his']['pools'][:1]}
        pg = opened('btc', page='alone', tab='Overview')
        pg.answers[pg.at + '/pools'] = {**SAY['pools'], 'pools': SAY['pools']['pools'][:1]}
        pg.locator('[data-machine-to-pools]').click()
        pg.locator('[data-machine-add]').click()
        form = pg.locator('[data-machine-form=more]')
        check('only one pool: another one can be added', form.count() == 1 and form.locator('.go.r').count() == 0)
        form.locator('input[name=host]').fill('stratum+tcp://solo.ckpool.org:3333')
        form.locator('input[name=user]').fill('bc1qexample.S19XP')
        form.locator('button[type=submit]').click()
        pg.wait_for_timeout(200)
        check('  it goes behind the first', pg.asks()[-1]['at'] == 1 and pg.asks()[-1]['pool']['host'] == 'solo.ckpool.org' and pg.asks()[-1]['pool']['v2'] is False, pg.asks()[-1:])
        pg.context.close()
        pg = opened('btc', tab='Pools')
        asked = []
        pg.on('dialog', lambda d: asked.append(d.message))
        pg.locator('[data-machine-pool="1"] .go', has_text='Change').click()
        pg.locator('[data-machine-form=more] .go.r').click()
        pg.wait_for_timeout(200)
        check('the backup can be removed, after a question', asked == ['Remove this pool?'] and pg.asks()[-1] == {'drop': 1, 'what': 'pools'}, (asked, pg.asks()[-1:]))
        pg.context.close()
        pg = opened('btc', tab='Pools')
        asked = []
        pg.on('dialog', lambda d: asked.append(d.message))
        pg.locator('[data-machine-pool="1"] [role=switch]').click()
        pg.locator('[data-machine-busy]').wait_for()
        pg.locator('[data-machine-busy]').wait_for(state='detached', timeout=15000)
        pg.locator('[data-machine-line] [role=switch]').click()
        pg.wait_for_timeout(200)
        check('extranonce and TCP keepalive, each after a question: its mining starts again for them', len(asked) == 2 and 'about a minute' in asked[0] and pg.asks() == [{'line': {'extra': True, 'at': 1}, 'what': 'pools'}, {'line': {'keep': True}, 'what': 'pools'}], (asked, pg.asks()))
        pg.context.close()

        print('[6] The rest of what its own page has')
        pg = opened('btc', tab='Settings')
        asked, bar = [], pg.locator('.ls-mp .apply')
        pg.on('dialog', lambda d: asked.append(d.message))
        pg.locator('.own button').nth(2).click()
        speed = pg.locator('.ls-mp input[aria-label="Speed"]:not([type=range])').first
        check('a preset of his own fills in its speed, and sends nothing', speed.input_value() == '460' and bar.count() == 1 and not pg.asks(), (speed.input_value(), pg.asks()))
        pg.locator('.add input').fill('Evening')
        pg.locator('.add button').click()
        pg.wait_for_timeout(200)
        check('  a new one gets a name', pg.asks()[-1] == {'name': 'Evening', 'mhz': 460, 'mv': 12940, 'what': 'keep'} and pg.locator('.add input').input_value() == '', pg.asks()[-1:])
        pg.locator('.own .x').first.click()
        pg.wait_for_timeout(200)
        check('  and is deleted after a question', asked == ['Delete this preset?'] and pg.asks()[-1] == {'name': 'Night', 'what': 'forget'}, (asked, pg.asks()[-1:]))
        bar.locator('.go').first.click()
        pg.locator('[data-machine-pid]').click()
        pg.locator('.ls-mp button[aria-label="P −"]').click()
        pg.locator('.ls-mp button[aria-label="I +"]').click()
        pg.locator('.ls-mp button[aria-label="Its voltage +"]').click()
        pg.locator('.ls-mp button[aria-label="Before a restart, cool down to −"]').click()
        bar.locator('.go').last.click()
        pg.wait_for_timeout(200)
        check('the fine tuning of its fans, its voltage and when it is cool enough: only what was changed, and no question', pg.asks()[-1] == {'p': 7.5, 'i': 0.35, 'typed': 12600, 'cool': 49, 'what': 'set'} and len(asked) == 1, (pg.asks()[-1:], asked))
        for label, sent, word in (('Mine on when a sensor fails', {'blind': True}, 'how hot it is'), ('No limits (BDOC)', {'free': True}, 'no longer slows down'), ('It stands in oil, not in the air', {'oil': True}, 'pump and a radiator')):
            pg.locator(f'.ls-mp [role=switch][aria-label="{label}"]').click()
            warned = pg.locator('.ls-mp p.risk').all_inner_texts()
            bar.locator('.go').last.click()
            pg.wait_for_timeout(200)
            check(f'{label}: what that can do is said there, and asked again', len(warned) == 1 and word in warned[0] and asked[-1] == warned[0] and pg.asks()[-1] == {**sent, 'what': 'set'}, (warned, asked[-1:], pg.asks()[-1:]))
        pg.locator('.ls-mp .go', has_text='The miner sets it').click()
        check('a power supply that the miner sets: then its voltage is offered', 'data cable' in pg.locator('.ls-mp p.risk').inner_text() and pg.locator('.ls-mp input[aria-label="Voltage"]').input_value() == '12940', pg.locator('.ls-mp p.risk').all_inner_texts())
        check('  no page errors', not pg.errs, pg.errs)
        go(pg, 'Board')
        pg.locator('.ls-mp [role=switch][aria-label="A speed of its own"]').click()
        pg.locator('.ls-mp button[aria-label="Speed +"]').click()
        pg.locator('.ls-mp section').last.locator('.go').first.click()
        pg.wait_for_timeout(200)
        check('a board at a speed of its own', pg.asks()[-1] == {'board': 2, 'on': True, 'mhz': 400, 'what': 'apart'}, pg.asks()[-1:])
        go(pg, 'System')
        pg.locator('.ls-mp .chg').click()
        name = pg.locator('.ls-mp input[name=hostname]')
        name.fill('two words')
        check('its name: letters, digits and hyphens', pg.locator('.ls-mp .fld.no').count() == 1 and pg.locator('.ls-mp form button[type=submit]').is_disabled())
        name.fill('S19XP-1')
        pg.locator('.ls-mp form button[type=submit]').click()
        pg.wait_for_timeout(200)
        check('  is sent', pg.asks()[-1] == {'name': 'S19XP-1', 'what': 'set'} and '02:dc:ce:cb:be:59' in pg.locator('.ls-mp').inner_text(), pg.asks()[-1:])
        pg.context.close()

        print('[7] On every phone, in every language')
        langs = ['en', 'de', 'ar'] if args.quick else T.LANGS
        for coin in ('btc', 'bch'):
            bad = []
            for i, lang in enumerate(langs):
                pg = opened(coin, page=('his', 'twice', 'hot', 's21')[i % 4], shares='others' if i % 4 == 3 else 'soon' if coin == 'bch' and i % 2 else 'shares', size=(320, 640), store={'ss_lang_v1': lang}, finger=True)
                for w in (320, 375, 430) if coin == 'btc' else (320, 390):
                    pg.set_viewport_size({'width': w, 'height': 780})
                    for tab in range(5):
                        pg.locator('.ls-mp nav button').nth(tab).click()
                        chips = tab == 1 and pg.locator('.chips button').count()      # (none yet with few shares)
                        if chips:
                            pg.locator('.chips button').nth(12).click()
                        if tab == 2:
                            pg.locator('[data-machine-pool="0"] .go').first.click()
                        if tab == 3:
                            pg.locator('.ls-mp .preset button, .ls-mp .set button').first.click()
                            for k in range(pg.locator('.ls-mp [role=switch]').count()):
                                pg.locator('.ls-mp [role=switch]').nth(k).click()
                            if pg.locator('[data-machine-pid]').count():
                                pg.locator('[data-machine-pid]').click()
                        if tab == 4:
                            pg.locator('.ls-mp .chg').click()
                        pg.wait_for_timeout(60)
                        bad += [(lang, w, tab, x) for x in pg.evaluate(OVER)]
                        if chips:
                            pg.locator('.chips button').nth(12).click()
                if pg.errs:
                    bad.append((lang, pg.errs))
                pg.context.close()
            check(f'[{coin}] five tabs in {len(langs)} languages: nothing runs over, nothing is cut', not bad, bad[:10])

        print('[8] On every theme')
        for coin, themes in THEMES.items():
            pg, bad = opened(coin, tab='Board', size=(390, 900)), []
            pg.evaluate("() => { document.querySelector('[data-machine-chips]').scrollIntoView({ block: 'center' }); }")
            for t in themes:
                pg.evaluate('(t) => { document.documentElement.dataset.theme = t; }', t)
                pg.wait_for_timeout(120)
                bad += [(t, *x) for x in T.faint(pg, '.ls-mp .chips', 4.5)[:2]]
                bad += [(t, *x) for x in T.faint(pg, '.ls-mp section', 2.6)[:2]]
                c = pg.evaluate("() => [0, 7, 23].map((i) => getComputedStyle(document.querySelectorAll('.chips button')[i]).backgroundColor)")
                if len(set(c)) != 3:
                    bad.append((t, c))
            check(f'[{coin}] {len(themes)} themes: every number can be read, and the three states differ', not bad, bad[:10])
            pg.context.close()
        browser.close()
    print('\nall good' if not T.failures else f'\n{len(T.failures)} failed: ' + '; '.join(T.failures[:8]))
    return 1 if T.failures else 0


if __name__ == '__main__':
    sys.exit(main())
