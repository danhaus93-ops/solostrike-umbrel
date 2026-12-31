#!/usr/bin/env python3
"""Typing a number, in a real browser, while the pool's live updates come in (3.9.69). Gavin, on his miner's own page, about to
set its speed: "Why is the number pad flashing and wont stay open????????" With every update the page threw that field away and
made a new one, so the phone closed its number pad; the last digit couldn't be deleted, and the page stayed shifted sideways.

  - a miner's own page, Tuning: the field stays the same one while updates come and while somebody types, and so does the slider
    under it while a finger drags it. It can be emptied; left empty, the old number comes back; too much becomes the most there is
  - what is sent is what the field shows
  - the fan's, the temperatures to warn at, a goal on Pulse, what a miner uses and a kWh costs: each takes what is typed
  - on a phone, no field anywhere has letters under 16 pixels: an iPhone zooms into those, and the page stays shifted. And none
    runs over its box

  python3 tests/ui/test_typing_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit]
"""
import argparse
import copy
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402
import test_money_browser as M  # noqa: E402

check = T.check
# his S19 XP, as the pool reads it: an Antminer, told 395 MHz, whose power supply sets the voltage
HIS = {'coreVoltageMv': 12500, 'coreVoltageSetMv': 12940, 'defaultCoreVoltageMv': 12940, 'minVoltageMv': 11880, 'maxVoltageMv': 15120, 'frequencyMhz': 360, 'frequencySetMhz': 395,
       'voltageFixed': True, 'fanPct': 75, 'fanRpm': 7507, 'fanAuto': True, 'httpTunable': True, 'model': 'Antminer S19 XP', 'powerW': 779, 'tempC': 63}
SMALL = {'coreVoltageMv': 1150, 'coreVoltageSetMv': 1150, 'defaultCoreVoltageMv': 1150, 'frequencyMhz': 525, 'fanPct': 60, 'fanAuto': False, 'fanSetPct': 60, 'model': 'Bitaxe Gamma'}
AVALON = {'fanPct': 60, 'fanAuto': False, 'fanSetPct': 60, 'model': 'Avalon Q'}
CREW = "() => { const c = document.querySelector('.ss-carousel'), e = [...c.children].findIndex((x) => /the crew/i.test(x.innerText)); if (e >= 0) c.scrollTo({ left: e * c.clientWidth, behavior: 'instant' }); }"
OPEN = "(n) => [...document.querySelectorAll('.ls-list span[title], [data-hero]')].find((x) => (x.title || x.dataset.hero || '').endsWith(n)).click()"
STRIKERS = "() => { const e = [...document.querySelectorAll('.ss-carousel [role=button], .ss-carousel span')].find((x) => /Tap to see Strikers/.test(x.textContent) && !x.children.length); (e.closest('[role=button]') || e).click(); }"
# every field on the screen that is typed into: its letters' size, whether it lies inside what it stands in, whether its number fits
SEE = """() => { const cv = document.createElement('canvas').getContext('2d'), scrolls = (e) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX + getComputedStyle(p).overflowY)) return p; return document.body; };
  return [...document.querySelectorAll('input, textarea, select')].filter((e) => !['range', 'checkbox', 'radio', 'file', 'color', 'hidden'].includes(e.type) && e.getClientRects().length).map((e) => {
    const s = getComputedStyle(e), r = e.getBoundingClientRect(), b = scrolls(e).getBoundingClientRect(), num = e.tagName === 'INPUT' && /^[\\d.,]+$/.test(e.value); cv.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    return { what: (e.getAttribute('aria-label') || e.placeholder || e.id || e.value || '').slice(0, 30), px: parseFloat(s.fontSize), inside: r.left >= b.left - 1 && r.right <= b.right + 1, fits: !num || cv.measureText(e.value).width <= r.width - ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((a, k) => a + parseFloat(s[k]), 0) + 1 }; }); }"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    args = ap.parse_args()
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)
        now = lambda pg: pg.evaluate("() => document.activeElement.tagName === 'INPUT' ? document.activeElement.value : null")   # noqa: E731

        def beating(pg, st):
            """→ beat(): the pool's next update"""
            n = [0]

            def beat():
                n[0] += 1
                d = copy.deepcopy(st)
                for w in d['workers']:
                    w['hashrate'] = (w.get('hashrate') or 1e12) * (1 + n[0] / 1000)
                pg.live(d)
                pg.wait_for_timeout(50)
            return beat

        def miner(coin, adapter, live, i=0, **more):
            """→ the page with one miner's own page open, beat(), and row(word): the field in the row with that word"""
            st = T.state(coin)
            w = st['workers'][i]
            pg = visit(coin, st, size=(390, 844), store={'ss_tuning_seen_v1': '3'}, **more)
            pg.answers['/api/miners/records'] = {'records': {w['name']: {'adapter': adapter, 'live': {**(w.get('live') or {}), **live}}}}
            pg.evaluate(CREW)
            pg.wait_for_timeout(300)
            pg.evaluate(OPEN, w['name'].split('.')[-1])
            pg.locator('.ls-pop').last.wait_for()
            pg.wait_for_timeout(400)
            return pg, w, beating(pg, st), lambda word: pg.locator('.ls-pop').last.locator(f'input[aria-label="{word}"]')

        def typed(pg, beat, field, digits, name):
            """Types into it as a thumb does, an update after each digit"""
            field.click()
            e, seen = field.element_handle(), []
            for _ in range(3):
                beat()
                seen.append(pg.evaluate('(e) => e.isConnected && document.activeElement === e', e))
            check(f'{name}: three updates later it is still the same field, and still being typed into', all(seen), seen)
            for _ in range(len(now(pg) or '') + 1):
                pg.keyboard.press('End')
                pg.keyboard.press('Backspace')
                beat()
            check('  it can be emptied', now(pg) == '', now(pg))
            seen = []
            for c in digits:
                pg.keyboard.type(c)
                beat()
                seen.append(now(pg))
            check('  each digit stays', seen == [digits[:i + 1] for i in range(len(digits))], seen)

        print("[1] A miner's speed and voltage")
        for coin, adapter, live, word, told, new, sent in (('btc', 'cgminer', HIS, 'Frequency', '395', '425', {'frequency': 425}), ('bch', 'esp-miner', SMALL, 'Core voltage', '1150', '1175', {'frequency': 525, 'coreVoltage': 1175})):
            pg, w, beat, row = miner(coin, adapter, live)
            box, bar = row(word).first, pg.locator('.ls-pop').last.locator(f'input[type=range][aria-label="{word}"]')
            check(f'[{coin}] {word}: what the miner is set to', box.input_value() == told, box.input_value())
            typed(pg, beat, box, new, f'[{coin}] {word}')
            check('  and the slider follows', bar.input_value() == new, bar.input_value())
            for b in pg.locator('.ls-pop').last.get_by_text('I understand this is over').or_(pg.locator('.ls-pop').last.get_by_text("I've confirmed my cooling")).or_(pg.locator('.ls-pop').last.get_by_text('I understand crowdsourced')).all():
                b.click()
            pg.locator('.ls-pop').last.get_by_role('button', name='Apply', exact=False).last.click()
            pg.wait_for_timeout(200)
            went = [b for q, b in pg.posts if '/control/' in q]
            check('  what is sent is what it shows', len(went) == 1 and all(went[0].get(k) == v for k, v in sent.items()) and ('coreVoltage' in sent) == ('coreVoltage' in went[0]), went)
            box.click()
            pg.keyboard.press('ControlOrMeta+a')
            pg.keyboard.press('Backspace')
            beat()
            pg.keyboard.press('Tab')
            check('  left empty, the number it had comes back', box.input_value() == new, box.input_value())
            box.click()
            pg.keyboard.press('ControlOrMeta+a')
            pg.keyboard.type('99999')
            beat()
            shown = now(pg)
            pg.keyboard.press('Enter')
            check('  too much: it stays as typed, and becomes the most there is once it is left', shown == '99999' and box.input_value() == bar.get_attribute('max'), (shown, box.input_value(), bar.get_attribute('max')))
            bar.scroll_into_view_if_needed()
            r = bar.bounding_box()
            y = r['y'] + r['height'] / 2
            pg.mouse.move(r['x'] + r['width'] - 9, y)
            pg.mouse.down()
            for k in (.8, .6, .4, .2):
                pg.mouse.move(r['x'] + r['width'] * k, y, steps=3)
                beat()
            pg.mouse.up()
            lo, hi, v = (float(x) for x in (bar.get_attribute('min'), bar.get_attribute('max'), bar.input_value()))
            check('  the slider is dragged all the way, updates or not', abs((v - lo) / (hi - lo) - .2) < .06 and box.input_value() == bar.input_value(), (lo, hi, v, box.input_value()))
            check('  no page errors', not pg.errs, pg.errs)
            pg.context.close()

        print('[2] The other numbers')
        for coin, adapter, live, i in (('btc', 'cgminer', AVALON, 1), ('bch', 'esp-miner', SMALL, 5)):
            pg, w, beat, row = miner(coin, adapter, live, i)
            typed(pg, beat, row('Fan').first, '45', f"[{coin}] the fan of {w['name'].split('.')[-1]}")
            pg.context.close()
        st = T.state('btc')
        pg = visit('btc', st, size=(390, 844))
        beat = beating(pg, st)
        pg.locator('button', has_text='⚙').first.click()
        pg.locator('.ls-pop').first.wait_for()
        pg.locator('.ls-pop [data-settings-tab=aliases]').click()
        warn = pg.locator('.ls-pop input[aria-label="Warn °C"]').first
        saved = lambda: pg.evaluate("() => JSON.stringify(localStorage).match(/amber[^0-9]+(\\d+)/)?.[1] || null")   # noqa: E731
        first = saved()
        warn.click()
        pg.keyboard.press('ControlOrMeta+a')
        pg.keyboard.type('6')
        beat()
        half = (now(pg), saved())
        pg.keyboard.type('8')
        beat()
        check('the temperature to warn at: "6" on the way to 68 warns nobody', half == ('6', first) and (now(pg), saved()) == ('68', '68'), (first, half, now(pg), saved()))
        pg.context.close()
        pg = visit('btc', {**st, 'networkStats': T.pulse()}, size=(390, 844), store={'ss_burn_watts_v1': '1000'})
        beat = beating(pg, {**st, 'networkStats': T.pulse()})
        pg.evaluate(M.GO, 'THE HUNT')
        pg.wait_for_timeout(300)
        pg.evaluate(M.RECKONING)
        price = pg.locator('input[placeholder="0.12"]').last
        price.wait_for()
        price.click()
        pg.keyboard.press('ControlOrMeta+a')
        got = []
        for c in '0,15':
            pg.keyboard.type(c)
            beat()
            got.append(now(pg))
        pg.keyboard.press('Tab')
        check('what a kWh costs: "0,15" can be typed, from its first zero on, and is 0.15', got == ['0', '0,', '0,1', '0,15'] and price.input_value() == '0.15', (got, price.input_value()))
        pg.context.close()

        print('[3] On a phone')
        for coin in ('btc', 'bch'):
            st, bad, n = {**T.state(coin), 'networkStats': T.pulse()}, [], 0

            def look(pg, where):
                pg.wait_for_timeout(250)
                f = pg.evaluate(SEE)
                bad.extend((where, x['what'], x['px'], x['inside'], x['fits']) for x in f if x['px'] < 16 or not x['inside'] or not x['fits'])   # noqa: B023
                return len(f)
            pg = visit(coin, st, size=(360, 740), finger=True)
            n += look(pg, 'the cards')
            pg.locator('button', has_text='⚙').first.tap()
            pg.locator('.ls-pop').first.wait_for()
            for t in pg.evaluate("() => [...document.querySelectorAll('.ls-pop [data-settings-tab]')].map((e) => e.dataset.settingsTab)"):
                pg.locator(f'.ls-pop [data-settings-tab={t}]').tap()
                n += look(pg, 'Settings, ' + t)
            pg.context.close()
            pg = visit(coin, st, size=(360, 740), finger=True)
            pg.evaluate(M.GO, 'THE HUNT')
            pg.wait_for_timeout(300)
            pg.evaluate(M.RECKONING)
            pg.locator('input[placeholder="0.12"]').last.wait_for()
            n += look(pg, 'the Reckoning')
            pg.context.close()
            pg = visit(coin, st, size=(360, 740), finger=True)
            pg.evaluate(STRIKERS)
            n += look(pg, 'the Strikers')
            pg.context.close()
            for adapter, live in (('cgminer', HIS), ('esp-miner', SMALL), ('cgminer', {**HIS, 'voltageFixed': False})):
                pg, w, beat, row = miner(coin, adapter, live, finger=True)
                n += look(pg, "a miner's own page")
                pg.locator('.ls-pop').last.get_by_role('button', name='Pool', exact=True).tap()
                n += look(pg, "a miner's own page, Pool")
                pg.context.close()
            pg = visit(coin, st, size=(360, 740), finger=True, wait='body', init="localStorage.removeItem('ss_wizard_completed_v1');")
            n += look(pg, 'the first visit')
            pg.context.close()
            check(f'[{coin}] {n} fields: letters of 16 pixels and more, none runs over, every number fits', not bad and n > 40, bad[:8])
        browser.close()
    print('\nall good' if not T.failures else f'\n{len(T.failures)} failed: ' + '; '.join(T.failures[:8]))
    return 1 if T.failures else 0


if __name__ == '__main__':
    sys.exit(main())
