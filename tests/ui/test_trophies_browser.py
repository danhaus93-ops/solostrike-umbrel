#!/usr/bin/env python3
"""The trophy room, the Luckiest Striker race and the pictures to share (3.9.51), in a real browser:
the built dashboard with a stand-in API, as LoneStrike and as LoneStrike Cash.

    python3 tests/ui/test_trophies_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit]

  - twelve trophies on their shelves, the ones to come in the dark (in the pale looks: faded); a tap takes one down,
    with its day and its miner, or how far it is
  - a block of its own is in green glass in every look of LoneStrike Cash, in the Steampunk one, too
  - a new one comes down over the page once, one after the other, and not to a browser without the card
  - the race: by luck, every word of it readable, the leader crowned, yourself among them, last week's winner; with Pulse off, with
    too few, and not yet in it
  - the pictures: a best share, a block, a rental and a trophy, drawn, saved and closed
  - the Strikers list: names that are really theirs, the crown, the luck of the week
  - on a computer both cards have a page of their own
That nothing runs over, on every phone and in every language, is test_cards_browser.py's.
"""
import argparse
import io
import json
import os
import re
import sys
import time

from PIL import Image
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

check, HOUR, DAY = T.check, T.HOUR, T.DAY
TO = "(k) => { const c = document.querySelector('.ss-carousel'), e = c.querySelector(`[data-lc=\"${k}\"]`); const i = [...c.children].findIndex((x) => x.contains(e)); c.scrollTo({ left: (getComputedStyle(c).direction === 'rtl' ? -1 : 1) * i * c.clientWidth, behavior: 'instant' }); return i; }"


def color(cup):
    """How much of a trophy has a color of its own, 0 to 1: of its picture on the screen, without the board under it"""
    im = Image.open(io.BytesIO(cup.screenshot())).convert('RGB')
    raw = im.crop((0, 0, im.width, int(im.height * .86))).tobytes()
    return sum(max(raw[k:k + 3]) - min(raw[k:k + 3]) > 60 for k in range(0, len(raw), 3)) / (len(raw) / 3)


def glass(cup):
    """The color of a block's glass on the screen, on its right side beside the coin: (r, g, b)"""
    im = Image.open(io.BytesIO(cup.screenshot())).convert('RGB')
    w, h = im.size
    raw = im.crop((int(w * .64), int(h * .42), int(w * .69), int(h * .56))).tobytes()
    return tuple(round(sum(raw[k::3]) / (len(raw) / 3)) for k in range(3))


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
            return {**T.state(coin, found=True), 'networkStats': T.pulse(now), **over}

        print('[1] The room')
        for coin, theme, steam in (('btc', 'classic', False), ('btc', 'steampunk', True), ('btc', 'paper', False), ('bch', 'cash', False), ('bch', 'steampunk', True), ('bch', 'greenback', False)):
            pg = visit(coin, full(coin), theme=theme)
            pg.evaluate(TO, 'trophies')
            pg.wait_for_function("() => document.querySelectorAll('[data-lc=trophies] [data-cup] image').length === 12", timeout=8000)
            on = pg.eval_on_selector_all('[data-lc=trophies] [data-trophy]', "(l) => l.map((e) => [e.dataset.trophy, !e.querySelector('.tr-cup.off')])")
            check(f'{coin} {theme}: twelve, seven of them reached', [k for k, y in on if y] == ['pick', 'bronze', 'silver', 'gold', 'bolt', 'medal', 'target'] and len(on) == 12, on)
            text = pg.locator('[data-lc=trophies]').inner_text()
            top = '500 G' if coin == 'bch' else '1 T'
            check('  and it says how far the next ones are', '7 OF 12' in text.upper() and f'121.00 G of {top}' in text and '130 of 365' in text and '3 of 5' in text, text)
            # the painted glass is in the look's colour, of the paintings in brass none is changed
            blobs = pg.eval_on_selector_all('[data-lc=trophies] image', "(l) => l.filter((e) => e.getAttribute('href').startsWith('blob:')).length")
            check('  its glass in the look\'s colour', blobs == (0 if steam else 2), blobs)
            pic = pg.eval_on_selector_all('[data-lc=trophies] image', "async (l) => { let bad = 0; for (const e of l) { const i = new Image(); i.src = e.getAttribute('href'); try { await i.decode(); } catch (_) { bad++; } } return bad; }")
            check('  every picture is there', pic == 0 and not pg.errs, (pic, pg.errs))
            # as it is painted, not as it is marked: Safari showed the ones to come in full color (3.9.51)
            pg.add_style_tag(content='.lc, .tr-shelf, .tr-shelf::after { background:#101010 !important; backdrop-filter:none !important; -webkit-backdrop-filter:none !important; }')
            pg.wait_for_timeout(700)
            hue = {t: color(pg.locator(f'[data-lc=trophies] [data-trophy={t}] .tr-cup')) for t, _ in on}
            won = {t for t, y in on if y}
            check('  what is won has its colors, what is to come stands in the dark', all(hue[t] < .004 for t in hue if t not in won) and all(hue[t] > .02 for t in won - {'silver'}), {t: round(v, 4) for t, v in hue.items()})
            pg.context.close()

        # a page that was opened before the pool knew of any trophies, as after the update that brings them: the room had its
        # heading and nothing else until the page was loaded again (3.9.54)
        LIE = "() => [...document.querySelectorAll('[data-lc=trophies] [data-trophy] > b')].map((b) => [b.className, b.style.fontSize, Math.round(b.getBoundingClientRect().height)])"
        for coin in ('btc', 'bch'):
            pg = visit(coin, full(coin))
            pg.evaluate(TO, 'trophies')
            pg.wait_for_function("() => document.querySelectorAll('[data-lc=trophies] [data-cup] image').length === 12", timeout=8000)
            pg.wait_for_timeout(300)
            want = pg.evaluate(LIE)
            pg.context.close()
            pg = visit(coin, {**full(coin), 'trophies': None})
            pg.evaluate(TO, 'trophies')
            pg.wait_for_timeout(400)
            before = pg.locator('[data-lc=trophies] [data-trophy]').count()
            pg.live(full(coin))
            pg.wait_for_timeout(1500)
            got = pg.evaluate(LIE)
            check(f'{coin}: opened before there were any, the room fills by itself', before == 0 and pg.locator('[data-lc=trophies] [data-cup] image').count() == 12 and got == want and not pg.errs, (before, got, want, pg.errs))
            pg.context.close()

        # the Steampunk set is shown as it was painted, but its block, in Bitcoin's orange, is green in LoneStrike Cash (3.9.52)
        for coin, theme, green in (('btc', 'steampunk', False), ('bch', 'steampunk', True), ('bch', 'cash', True), ('bch', 'jade', True)):
            st = full(coin)
            t = st.get('trophies') or T.reached(st['payoutAddress'], now)
            pg = visit(coin, {**st, 'trophies': {**t, 'got': {**t['got'], 'block': {'at': now - 6 * DAY, 'n': 1, 'early': True}}}}, theme=theme)
            pg.evaluate(TO, 'trophies')
            pg.wait_for_function("() => document.querySelectorAll('[data-lc=trophies] [data-cup] image').length === 12", timeout=8000)
            pg.wait_for_timeout(700)
            c = glass(pg.locator('[data-lc=trophies] [data-trophy=block] .tr-cup'))
            check(f"{coin} {theme}: a block of its own is in {'green' if green else 'orange'}", (c[1] > c[0] + 25) if green else (c[0] > c[1] + 25 > c[2]), c)
            if theme == 'steampunk':
                pg.click('[data-trophy=block]')
                big = pg.locator('[data-trophy-open=block] image').get_attribute('href')
                check('  and taken down, too', ('s-block-cash.webp' in big) == green and 's-block' in big, big)
            pg.context.close()

        print('[2] Taken down')
        pg = visit('btc', full('btc'))
        pg.evaluate(TO, 'trophies')
        pg.click('[data-trophy=gold]')
        d = pg.locator('[data-trophy-open=gold]')
        t = d.inner_text()
        check('its name, its day and its miner', '100 G share' in t and 'Yours since' in t and 'Thanks to s19xp.' in t and '|' not in t, t)
        box = pg.evaluate("() => { const v = document.querySelector('[data-trophy-open]').getBoundingClientRect(), c = document.querySelector('[data-lc=trophies]').getBoundingClientRect(); return [v.left - c.left, v.top - c.top, v.right - c.right, v.bottom - c.bottom].map(Math.round); }")
        check('it covers the card, no more and no less', all(abs(x) <= 2 for x in box), box)
        pg.click('[data-trophy-back]')
        check('and goes back', pg.locator('[data-trophy-open]').count() == 0)
        pg.click('[data-trophy=bronze]')
        t = pg.locator('[data-trophy-open]').inner_text()
        check('one from before the trophy room: that day, or earlier', 'or earlier' in t, t)
        pg.keyboard.press('Escape')
        check('Escape puts it back, too', pg.locator('[data-trophy-open]').count() == 0)
        pg.click('[data-trophy=bolt]')
        t = pg.locator('[data-trophy-open]').inner_text()
        check('one nobody knows the day of', 'before there was a trophy room' in t, t)
        pg.click('[data-trophy-back]')
        pg.click('[data-trophy=grand]')
        o = pg.locator('[data-trophy-open]')
        check('one to come: how far it is, and nothing to share', 'Not yet: 121.00 G of 1 T' in o.inner_text() and o.locator('[data-share]').count() == 0, o.inner_text())
        pg.click('[data-trophy-back]')
        check('no page errors', not pg.errs, pg.errs)
        pg.context.close()

        print('[3] A new one')
        a = T.state('btc')['payoutAddress']
        pg = visit('btc', full('btc', trophies=T.reached(a, now, new=('gold', 'target'))))
        pg.wait_for_selector('[data-new-trophy]', timeout=5000)
        t = pg.locator('[data-new-trophy]').inner_text()
        check('it comes down over the page', pg.locator('[data-new-trophy]').get_attribute('data-new-trophy') == 'gold' and 'NEW TROPHY!' in t.upper() and 'Thanks to s19xp.' in t, t)
        on_top = pg.evaluate("() => { const r = document.querySelector('[data-new-trophy] h3').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).closest('[data-new-trophy]') !== null; }")
        check('  over everything else', on_top)
        pg.click('[data-new-trophy] [data-trophy-back]')
        pg.wait_for_timeout(200)
        check('then the next', pg.locator('[data-new-trophy=target]').count() == 1)
        pg.keyboard.press('Escape')
        pg.wait_for_timeout(200)
        check('then the page again', pg.locator('[data-new-trophy]').count() == 0)
        pg.reload()
        pg.wait_for_selector('.ss-card', timeout=20000)
        pg.wait_for_timeout(1500)
        check('and not once more when it is opened again', pg.locator('[data-new-trophy]').count() == 0)
        # one that is reached while the page is open; not over the settings
        pg.locator('button', has_text='⚙').first.click()
        pg.wait_for_timeout(400)
        more = T.reached(a, now, new=('gold', 'target'))
        more['got']['shield'] = {'at': now}
        pg.live({'trophies': more})
        pg.wait_for_timeout(700)
        check('while the settings are open it waits', pg.locator('[data-new-trophy]').count() == 0)
        pg.keyboard.press('Escape')
        if pg.locator('[data-new-trophy]').count() == 0:
            pg.locator('button', has_text='✕').first.click()
        try:
            pg.wait_for_selector('[data-new-trophy=shield]', timeout=5000)
            late = True
        except Exception:                                    # noqa: BLE001 -- said by the check
            late = False
        check('  and comes once they are closed', late and not pg.errs, pg.errs)
        pg.context.close()
        pg = visit('btc', full('btc', trophies=T.reached(a, now, new=('gold',))), store={'ss_visible_cards_v1': json.dumps(['hashrate', 'workers'])})
        check('a browser that has not got the card hears nothing of it', pg.locator('[data-new-trophy]').count() == 0)
        pg.context.close()
        pg = visit('btc', full('btc'))
        check('what was there before the trophy room says nothing', pg.locator('[data-new-trophy]').count() == 0)
        pg.context.close()

        print('[4] The race')
        # Greenback's leader stood there in bright gold on cream (3.9.51)
        for coin, theme in (('btc', 'classic'), ('btc', 'paper'), ('bch', 'greenback'), ('bch', 'roll')):
            pg = visit(coin, full(coin), theme=theme)
            pg.evaluate(TO, 'luckrace')
            pg.wait_for_timeout(900)
            bad = T.faint(pg, '[data-lc="luckrace"]')
            check(f'{coin} {theme}: every word of it can be read', not bad and pg.locator('[data-race="1"] .rc-x').inner_text().endswith('×'), bad)
            pg.context.close()
        pg = visit('btc', full('btc'))
        pg.evaluate(TO, 'luckrace')
        pg.wait_for_selector('[data-race]')
        many = pg.locator('[data-race]').count()
        rows = lambda: pg.evaluate("() => [...document.querySelectorAll('[data-race]')].sort((a, b) => a.dataset.race - b.dataset.race).map((e) => [e.querySelector('.rc-nm b').textContent, e.querySelector('.rc-x').textContent, e.classList.contains('me'), !!e.querySelector('.rc-crown')])")
        r = rows()
        check('by luck, whoever it is, and the leader wears the crown', [x[:2] for x in r[:5]] == [['striker-a1b2', '5.8×'], ['Rocky Hash', '3.1×'], ['striker-c90d', '2.4×'], ['YOU', '1.3×'], ['BigRig', '0.9×']] and [x[3] for x in r].count(True) == 1 and r[0][3], r)
        check('  yourself marked, a name that is not its own not said', r[3][2] and sum(x[2] for x in r) == 1 and 'striker-e3f4' in [x[0] for x in r], r)
        text = pg.locator('[data-lc=luckrace]').inner_text()
        check('  when it ends, and who won the last one', 'ENDS IN 1D 13H' in text.upper() and pg.locator('[data-race-last=b7e2]').count() == 1 and '7.9×' in text, text)
        # your luck goes up: you pass the others
        pg.live({'weekLuck': T.week_luck(now, luck=7.2)})
        pg.wait_for_timeout(900)
        r = rows()
        check('a lucky share, and you lead', r[0][0] == 'YOU' and r[0][1] == '7.2×' and r[0][3], r)
        pg.context.close()
        few = T.pulse(now, last=False)
        few['peers'] = [x for x in few['peers'] if x['pubkey'] in ('a1b2c3', 'own1')]
        pg = visit('btc', full('btc', networkStats=few))
        check('two are no race yet', pg.locator('[data-race-few="2"]').count() == 1 and pg.locator('[data-race-last]').count() == 0)
        # so nobody wears the crown (3.9.56), and each line says why a larger share can be the less lucky one
        pg.evaluate(TO, 'luckrace')
        pg.wait_for_timeout(600)
        r = rows()
        check('  and nobody wears the crown yet', len(r) == 2 and not any(x[3] for x in r) and pg.locator('.rc.one').count() == 0, r)
        says = pg.evaluate("() => [...document.querySelectorAll('[data-race]')].map((e) => { const s = e.querySelector('small'); return [s.textContent, s.scrollWidth <= s.clientWidth + 1, parseFloat(e.querySelector('.rc-x').textContent)]; })")
        num = lambda t: float(re.search(r'([\d.]+) ?([kKMGTP]?)', t).group(1)) * 1000 ** ' KMGTP'.index((re.search(r'[\d.]+ ?([kKMGTP]?)', t).group(1) or ' ').upper())  # noqa: E731
        parts = [([num(x) for x in re.findall(r'(?:★|best share|expected) ([\d.]+ ?[KMGTP]?)', t)], whole, luck) for t, whole, luck in says]
        check('  each says its best share and what to expect of its work: one by the other is its luck', len(parts) == 2 and all(len(n) == 2 and whole and abs(n[0] / n[1] - luck) < 0.06 * luck + 0.05 for n, whole, luck in parts), says)
        pg.context.close()
        pg = visit('btc', full('btc', weekLuck={**T.week_luck(now), 'in': False}))
        check('not in it: your luck, and what is missing', pg.locator('[data-race-out]').count() == 1 and '1.3×' in pg.locator('[data-race-out]').inner_text() and pg.locator('.rc.me').count() == 0)
        pg.context.close()
        pg = visit('btc', full('btc', networkStats={'enabled': False}))
        pg.evaluate(TO, 'luckrace')
        check('Pulse off: your own luck, and the way in', pg.locator('[data-race-own]').inner_text() == '1.3×' and pg.locator('[data-race-join]').count() == 1)
        pg.click('[data-race-join]')
        pg.wait_for_timeout(300)
        check('  which joins', any(q == '/api/network-stats/enable' for q, _ in pg.posts), pg.posts)
        # the list is drawn into the same card, which had no place measured for it: it stayed empty (3.9.54)
        pg.live(full('btc'))
        pg.wait_for_timeout(700)
        check('  and then the race is there, without loading the page again', pg.locator('[data-race]').count() == many > 1 and not pg.errs, (pg.locator('[data-race]').count(), many, pg.errs))
        pg.context.close()
        pg = visit('btc', {**T.EMPTY, 'networkStats': {'enabled': True, 'peers': []}})
        check('nobody yet: it says so', 'Nobody is in the race yet.' in pg.locator('[data-lc=luckrace]').text_content() and not pg.errs, pg.errs)
        pg.context.close()

        print('[5] Pictures to share')

        def rental(coin):
            st = full(coin)
            w = {**st['workers'][0], 'name': f"{st['payoutAddress']}.braiins", 'hashrate': 70.5e15, 'minerType': 'NiceHash'}
            net = st['network']['difficulty']
            work = 70.5e15 * 3.2 * 3600 / 2 ** 32
            st['workers'] = [w] + st['workers'][1:]
            st['rentals'] = [{'name': w['name'], 'kind': 'braiins', 'proto': 'sv2', 'since': now - int(3.2 * HOUR), 'last': now, 'hashrate': 70.5e15, 'average': 69.9e15, 'accepted': 4810, 'rejected': 4, 'work': work, 'share': .98,
                              'vault': {'since': now - int(3.2 * HOUR), 'work': work, 'top': [min(97.6e9, net / 3), 18e9, 12e9]}, 'blocks': [], 'tries': []}]
            return st

        def picture(pg, sel):
            """Opens it, → the picture (PIL), its name; leaves it closed."""
            pg.evaluate("(s) => document.querySelector(s).click()", sel)
            pg.wait_for_selector('[data-share-img]', timeout=15000)
            pg.wait_for_function("() => document.querySelector('[data-share-img]').naturalWidth > 0", timeout=5000)
            data = bytes(pg.evaluate("async () => [...new Uint8Array(await (await fetch(document.querySelector('[data-share-img]').src)).arrayBuffer())]"))
            with pg.expect_download(timeout=8000) as d:
                pg.click('[data-share-save]')
            name = d.value.suggested_filename
            whole = pg.evaluate("() => { const r = document.querySelector('[data-share-img]').getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }")
            pg.click('[data-share-close]')
            pg.wait_for_timeout(150)
            return Image.open(io.BytesIO(data)).convert('RGB'), name, whole and pg.locator('[data-share-picture]').count() == 0

        for coin, app in (('btc', 'lonestrike'), ('bch', 'lonestrike-cash')):
            pg = visit(coin, rental(coin))
            pg.evaluate(TO, 'trophies')
            pg.click('[data-trophy=gold]')
            for what, sel, name in (('a best share', '[data-lc=near] [data-share=best-share]', 'best-share'), ('a block', '[data-lc=jumpers] [data-share^=block]', f"block-{T.state(coin)['network']['height'] - 2210}"),
                                    ('a rental', '[data-rental] [data-share=rental]', 'rental'), ('a trophy', '[data-share=trophy-gold]', 'trophy-gold')):
                im, file, closed = picture(pg, sel)
                raw = im.resize((108, 135)).tobytes()
                px = [raw[k:k + 3] for k in range(0, len(raw), 3)]
                lit = [c for c in px if max(c) > 90]
                green, gold = sum(c[1] > c[0] * 1.15 for c in lit), sum(c[0] > c[1] * 1.15 for c in lit)
                check(f'{coin}: {what}', im.size == (1080, 1350) and file == f'{app}-{name}.png' and closed and len(lit) > 1200 and (green > (300 if what == 'a trophy' else 700) if coin == 'bch' else gold > 700), (im.size, file, closed, len(lit), green, gold))
            check(f'{coin}: no page errors', not pg.errs, pg.errs)
            pg.context.close()
        # a preview of the rental card is no shot at a block, and there is nothing to share while there is nothing
        pg = visit('btc', {**T.EMPTY, 'networkStats': {'enabled': False}})
        check('nothing yet, nothing to share', pg.locator('[data-share]').count() == 0, pg.locator('[data-share]').count())
        pg.context.close()

        print('[6] The Strikers list')
        pg = visit('btc', full('btc'))
        pg.evaluate("() => document.querySelector('.lp-open').click()")
        pg.wait_for_selector('.ls-pop', timeout=5000)
        text = pg.locator('.ls-pop').inner_text()
        check('a reserved name is said, one that is not its own is not', 'Rocky Hash ✓' in text and 'BigRig ✓' in text and text.count('Rocky Hash') == 1 and 'Somebody' not in text and 'STRIKER 04' in text, text[-700:])
        crown = pg.locator('.ls-pop [data-last-winner]')
        check('last week\'s winner wears the crown', crown.count() == 1 and crown.get_attribute('title') == 'Luckiest of week 51', crown.count())
        crown.click()
        pg.wait_for_timeout(300)
        t = pg.locator('[data-week]').all_inner_texts()
        check('and its page has its week', len(t) == 2 and '3.1×' in t[0] and '20.54 G' in t[1] and pg.locator('text=Luckiest of week 51').count() >= 1, t)
        pg.context.close()
        pg = visit('btc', full('btc'))
        pg.evaluate("() => document.querySelector('.lp-open').click()")
        pg.click('.ls-pop button:has-text("Best Diff")')
        check('no name in quotes from somebody else on Best Diff either', 'Somebody' not in pg.locator('.ls-pop').inner_text() and not pg.errs, pg.errs)
        pg.context.close()

        print('[7] On a computer')
        for size in ((1280, 800), (1920, 1080), (844, 390)):
            pg = visit('btc', full('btc'), size, wait='.ss-card-chrome')
            for _ in range(5):
                pg.keyboard.press('ArrowRight')
                pg.wait_for_timeout(450)
            try:                        # a slow machine is still turning the page
                pg.wait_for_function("() => ['trophies', 'luckrace'].every((k) => { const e = document.querySelector(`[data-lc=\"${k}\"]`), r = e && e.getBoundingClientRect(); return r && r.left >= -1 && r.right <= innerWidth + 1; })", timeout=20000)
            except Exception:
                pass                    # it says below what it saw
            pg.wait_for_timeout(300)
            seen = pg.evaluate("""() => ['trophies', 'luckrace'].map((k) => { const e = document.querySelector(`[data-lc="${k}"]`); if (!e) return null; if (innerHeight < 500) e.scrollIntoView({ block: 'end', behavior: 'instant' }); const r = e.getBoundingClientRect(); return [r.left >= -1, r.right <= innerWidth + 1, innerHeight < 500 || r.top >= 0, r.bottom <= innerHeight + 1, r.width > 200]; })""")
            check(f'{size[0]}x{size[1]}: the sixth page has both, whole' + (' (a phone on its side scrolls)' if size[1] < 500 else ''), all(x and all(x) for x in seen), seen)
            bad = pg.evaluate(T.LOOK)
            check('  and nothing runs over', not bad and not pg.errs, (bad[:4], pg.errs[:2]))
            pg.context.close()

        browser.close()

    print(f'\n{len(T.failures)} failed' if T.failures else '\nall passed')
    sys.exit(1 if T.failures else 0)


if __name__ == '__main__':
    main()
