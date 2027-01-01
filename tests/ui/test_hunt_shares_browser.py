"""One strike, one share (3.9.54): The Hunt of the built dashboard, in both apps, with shares landing. Gavin: "Should the
sound be in synch with the lightening strikes?", "Should we have the pick axe strike and bolts match the actual
shares?" and "Can it also include the shares difficulty?"

  python3 test_hunt_shares_browser.py [--dist DIR] [--chrome PATH] [--part strikes|real|rentals]

  - without a share nothing strikes, and nothing is heard
  - every share strikes at its moment, with its difficulty, and is heard then; several at once say how many they are
  - a new best is gold; a rental's shares are all there, at most three strikes a second
  - in Performance Mode nothing moves, and the shares are still heard
  - the Nonce Field and the Hash Ticker are made of real shares (3.9.55): each light stands where its share's nonce was,
    each strand is a share's hash, a finger on one tells whose it is, and the last, the best and a block's hash stand
    digit under digit, in every language. "Everything needs to be accurate, real and functional!"
  - on a rental's card, in every look: its own shares and not your home miners', each as it lands. "Should all the
    rental cards for all themes both apps also show each shares difficulty?" And each sounds like that picture: "Make
    each themes rental share sound match?"
"""
import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

fails, ONLY = 0, None


def check(what, ok, got=''):
    global fails
    fails += not ok
    print(('  ok     ' if ok else '  FAIL   ') + what + ('' if ok else f'\n         {got!r}'), flush=True)


# what rose from a strike and what was heard, each with its moment
WATCH = """() => { window.__log = []; window.addEventListener('ls-sound', (e) => window.__log.push(['sound', performance.now(), e.detail.kind, e.detail.how || '']));
  new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) window.__log.push(['said', performance.now(), n.innerText.replace(/\\s+/g, ' ').trim(), n.className]); }).observe(document.querySelector('[data-hunt-said]'), { childList: true }); }"""
LOG = '() => window.__log.splice(0)'
LOOKS = [('btc', t, a) for t, a in (('classic', 'lightning'), ('classic', 'pickaxe'), ('classic', 'noncefield'), ('classic', 'ticker'), ('steampunk', 'lightning'), ('steampunk', 'pickaxe'), ('paper', 'lightning'), ('holidays', 'pickaxe'))] \
    + [('bch', t, a) for t, a in (('cash', 'lightning'), ('cash', 'pickaxe'), ('greenback', 'lightning'), ('vault', 'pickaxe'), ('roll', 'lightning'), ('jade', 'lightning'))]
RENTALS = [('btc', 'classic', (375, 812), 0), ('btc', 'steampunk', (375, 812), 0), ('btc', 'paper', (1280, 720), 0), ('btc', 'classic', (1280, 720), 1), ('bch', 'cash', (375, 812), 0), ('bch', 'steampunk', (375, 812), 0),
           ('bch', 'greenback', (375, 812), 0), ('bch', 'vault', (375, 812), 0), ('bch', 'roll', (390, 660), 0), ('bch', 'jade', (375, 812), 0), ('bch', 'greenback', (1280, 720), 0), ('bch', 'roll', (1280, 720), 1)]
CARD = {'btc classic': 'crystal', 'btc paper': 'crystal', 'btc steampunk': 'mole', 'bch cash': 'crystal', 'bch steampunk': 'zap', 'bch greenback': 'iron', 'bch vault': 'tumbler', 'bch roll': 'chips', 'bch jade': 'stone'}      # what is heard with it
LATE = 1100      # ms a strike may be late on a computer without a graphics chip


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--part', default='all', choices=('all', 'strikes', 'real', 'rentals'))
    args = ap.parse_args()
    args.webkit = False
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)

        def hunt(coin, theme, anim, still=False):
            st = T.state(coin)
            st['hashrate'] = {**st['hashrate'], 'current': 22.8e12}
            st['blocks'], st['bestshare'] = [], 1.1e9
            pg = visit(coin, st, theme=theme, holiday='christmas' if theme == 'holidays' else None, wait='[data-hunt-view]', store={
                'ss_performance_mode_v1': 'true' if still else 'false', 'ss_hunt_anim_v1': anim, 'ls_sounds_v1': json.dumps({'on': True, 'vol': 70, 'night': False, 'hit': True})})
            pg.evaluate("() => { const c = document.querySelector('.ss-carousel'), i = [...c.children].findIndex((k) => k.querySelector('[data-hunt-view]')); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); }")
            pg.wait_for_timeout(1800)
            pg.mouse.click(180, 5)      # a browser lets a page be heard once it was tapped
            pg.evaluate(WATCH)
            return pg

        def land(pg, beats, wait):
            """beats: [[in ms, how many, how good, a new best], …] → what came, from now on"""
            t0 = pg.evaluate('performance.now()')
            pg.tell('BEATS', beats)
            pg.wait_for_timeout(wait)
            return [[x[0], round(x[1] - t0), *x[2:]] for x in pg.evaluate(LOG)]

        part = lambda n: args.part in ('all', n)  # noqa: E731
        for coin, theme, anim in (LOOKS if ONLY is None else ONLY) if part('strikes') else ():
            print(f'{coin} {theme}, {anim}', flush=True)
            pg = hunt(coin, theme, anim)
            pg.wait_for_timeout(2500)
            quiet = pg.evaluate(LOG)
            check('without a share nothing strikes', quiet == [], quiet)
            # (LoneStrike tells the best one's nonce, hash and miner with it)
            x = [[0, [n, T.start_of(d), 'x.rig']] if coin == 'btc' else [] for n, d in ((0x9546a142, 9100), (7, 7.2e6), (4294967295, 2.4e9))]
            log = land(pg, [[900, 1, 9100, 0, *x[0]], [1800, 9, 7.2e6, 0, *x[1]], [2700, 1, 2.4e9, 1, *x[2]]], 2700 + LATE + 300)
            said, heard = [x for x in log if x[0] == 'said'], [x for x in log if x[0] == 'sound']
            check('three times it does, with what each share was worth', [x[2] for x in said] == ['9.1K', '7.2M +8', '2.4G'], said)
            check('each at its moment', len(said) == 3 and all(-30 <= x[1] - due < LATE for x, due in zip(said, (900, 1800, 2700))), said)
            hits = [x for x in heard if x[2] == 'hit']
            check('and heard at that moment', len(hits) >= 2 and all(min(abs(h[1] - due) for due in (900, 1800, 2700)) < LATE for h in hits) and hits[0][1] - 900 >= -30, heard)
            check('the new best is gold, and has its own sound', len(said) == 3 and 'best' in said[2][3].split() and 'best' not in said[0][3].split() and any(x[2] == 'best' for x in heard), (said, heard))
            if (coin, theme, anim) in (('btc', 'classic', 'lightning'), ('btc', 'steampunk', 'pickaxe'), ('bch', 'vault', 'pickaxe'), ('bch', 'greenback', 'lightning')):
                log = land(pg, [[600 + i * 345, 30, 5e7 * (1 + i), 0] for i in range(12)], 600 + 12 * 345 + LATE)
                said, more = [x for x in log if x[0] == 'said'], 0
                told = lambda: sum(1 + int((x[2].split(' +') + ['0'])[1]) for x in said)      # noqa: B023, E731
                # (a slow machine may miss one of them, and says its shares with the next. If it was the last one, there
                # has to be a next one: 3.9.60)
                while told() < 360 + more and more < 4:
                    more += 1
                    said += [x for x in land(pg, [[700, 1, 9100, 0]], 700 + LATE) if x[0] == 'said']
                check('a rental: every share is on one of the strikes', 9 <= len(said) - more <= 12 and told() == 360 + more, (more, said))
            check('without an error', not pg.errs, pg.errs[:3])
            pg.context.close()

        for coin, theme, anim in () if ONLY == [] or not part('strikes') else (('btc', 'classic', 'lightning'), ('bch', 'jade', 'pickaxe')):
            print(f'{coin} {theme} in Performance Mode', flush=True)
            pg = hunt(coin, theme, anim, still=True)
            log = land(pg, [[600, 1, 9100, 0], [1200, 3, 7.2e6, 0]], 1200 + LATE)
            check('nothing strikes, and the shares are heard', not [x for x in log if x[0] == 'said'] and len([x for x in log if x[0] == 'sound' and x[2] == 'hit']) == 2 and not pg.errs, (log, pg.errs[:2]))
            pg.context.close()
        # ── what the two are made of ──
        with open(os.path.join(T.ROOT, 'danhaus93-solostrike/ui/src/hunt-shares.js'), encoding='utf-8') as fh:
            source = fh.read().replace("import { onBeat, strength } from './share-beat.js';", 'const onBeat = () => () => {}, strength = () => 0;')
        LINES = """() => { const v = document.querySelector('[data-hunt-view]'), l = v.querySelector('[data-hunt-lines]'), b = v.getBoundingClientRect(), R = (e) => { const r = e.getBoundingClientRect(); return [r.left - b.left, r.top - b.top, r.right - b.left, r.bottom - b.top]; };
          const rows = [...l.querySelectorAll('.hl-l')].map((e) => { const h = e.nextElementSibling, n = h.nextElementSibling, seen = n && getComputedStyle(n).display !== 'none'; return { word: e.textContent, said: h.textContent, zeros: (h.querySelector('b') || {}).textContent || '', at: R(h), last: seen ? n.textContent : '', apart: h.getBoundingClientRect().left - e.getBoundingClientRect().right >= 3 && (!seen || n.getBoundingClientRect().left - h.getBoundingClientRect().right >= 3), cut: e.scrollWidth > e.clientWidth + 1 }; });
          const foot = l.querySelector('.hl-w'), pic = [...v.querySelectorAll('canvas')].find((c) => c.matches('[data-hunt-field]') && getComputedStyle(c).display !== 'none'); return { rows, foot: foot && foot.innerText.replace(/\\n/g, ' | '), footCut: foot && foot.firstElementChild.scrollWidth > foot.firstElementChild.clientWidth + 1, box: R(l), w: b.width, h: b.height, field: pic ? pic.offsetHeight : 0 }; }"""
        TOLD = "() => { const e = document.querySelector('.hunt-tell'), v = document.querySelector('[data-hunt-view]').getBoundingClientRect(), r = e && e.getBoundingClientRect(), o = document.querySelector('.hunt-ring'), q = o && o.getBoundingClientRect(); return e && { says: [...e.children].map((c) => c.textContent), in: r.left >= v.left - 1 && r.right <= v.right + 1 && r.top >= v.top - 1 && r.bottom <= v.bottom + 1, ring: q && [q.left + q.width / 2 - v.left, q.top + q.height / 2 - v.top] }; }"

        def field_at(pg, nonce, high):
            """where a nonce lies in the field, by the app's own reckoning"""
            if not pg.evaluate('() => !!window.__hs'):
                pg.add_script_tag(type='module', content=source + '\nwindow.__hs = { spotOf, fieldOf };')
                pg.wait_for_function('window.__hs')
            return pg.evaluate("([n, h]) => window.__hs.spotOf(n, document.querySelector('[data-hunt-view]').offsetWidth, h)", [nonce, high])

        def real(theme, still=False):
            print(f'btc {theme}: the Nonce Field' + (' in Performance Mode' if still else ''), flush=True)
            pg = hunt('btc', theme, 'noncefield', still=still)
            its = pg.answers['/api/hunt-shares']
            last, k = its['shares'][-1], pg.evaluate(LINES)
            name = its['names'][last[4]]
            check('below it: the last share\'s nonce, its miner and its difficulty', len(k['rows']) == 1 and k['rows'][0]['zeros'] == format(last[2], '08x') and name.split('.')[-1] in k['rows'][0]['said'], (k['rows'], last))
            check('  how many nonces there are, how often a second your miners try them all, and how many shares are lit', '4,294,967,296' in k['foot'] and '5.31K×' in k['foot'] and k['foot'].endswith(str(len(its['shares']))), k['foot'])
            high = k['field'] or k['h'] - 36
            check('  the field ends above these words', high + 30 <= k['h'] and k['box'][1] >= high - 1 and k['box'][3] <= k['h'] + 1, k)
            v = pg.locator('[data-hunt-view]').bounding_box()
            alone = [s for s in its['shares'] if s[2] is not None and all(o is s or abs(o[2] - s[2]) > 9e7 for o in its['shares'])][:1] or [last]
            for s in (alone[0], max(its['shares'], key=lambda o: o[1])):
                at = field_at(pg, s[2], high)
                pg.mouse.click(v['x'] + at['x'] + 1, v['y'] + at['y'] + 1)
                pg.wait_for_timeout(260)
                t = pg.evaluate(TOLD)
                check(f'  a finger on the light of {s[1]:.0f}: whose it is, and its nonce, beside it', bool(t) and t['says'][2] == f'nonce {s[2]:08x}' and its['names'][s[4]].split('.')[-1] in t['says'][1] and t['in'] and abs(t['ring'][0] - at['x']) < 1.5 and abs(t['ring'][1] - at['y']) < 1.5, (t, at, s))
            check('  and The Reckoning stays closed', pg.get_by_text('If you struck right now', exact=False).count() == 0)
            if not still:
                n = 0x9546a142
                at = field_at(pg, n, high)
                pg.tell('BEATS', [[500, 1, 5.1e6, 0, 0, [n, T.start_of(5.1e6), its['names'][0]]]])
                pg.wait_for_function("() => [...document.querySelectorAll('.hunt-said')].some((e) => /5.1M/.test(e.textContent))", timeout=6000)
                e = pg.evaluate("() => { const e = [...document.querySelectorAll('.hunt-said')].find((q) => /5.1M/.test(q.textContent)); return [parseFloat(e.style.left), parseFloat(e.style.top)]; }")
                check('  a share that lands: what it was worth is said where its nonce is', abs(e[0] - at['x']) < 60 and abs(e[1] - at['y']) < 45, (e, at))
                pg.wait_for_timeout(300)
                check('  and it is the last one now', pg.evaluate(LINES)['rows'][0]['zeros'] == '9546a142', pg.evaluate(LINES)['rows'])
            check('without an error', not pg.errs, pg.errs[:3])
            pg.context.close()

            print(f'btc {theme}: the Hash Ticker' + (' in Performance Mode' if still else ''), flush=True)
            pg = hunt('btc', theme, 'ticker', still=still)
            its, st = pg.answers['/api/hunt-shares'], pg.answers['/api/state']
            last, k = its['shares'][-1], pg.evaluate(LINES)
            want = [last[3], T.start_of(st['bestshare']), T.start_of(st['network']['difficulty'])]
            check('below it: the last share, the best one and a block, each with the hash that belongs to it', len(k['rows']) == 3 and [r['said'] for r in k['rows']] == want, (k['rows'], want))
            check('  the zeros before it lit, and counted', all(r['zeros'] == w[:len(w) - len(w.lstrip('0'))] and r['last'].startswith(str(len(r['zeros']))) for r, w in zip(k['rows'], want)), k['rows'])
            check('  digit under digit', len({round(r['at'][0], 1) for r in k['rows']}) == 1 and all(r['apart'] for r in k['rows']), k['rows'])
            v = pg.locator('[data-hunt-view]').bounding_box()
            t = None
            for i in range(24):      # a strand is nearly everywhere
                pg.mouse.click(v['x'] + 14 + (i * 53) % (v['width'] - 28), v['y'] + 24 + (i * 31) % (v['height'] - 110))
                pg.wait_for_timeout(160)
                t = pg.evaluate(TOLD)
                if t or pg.get_by_text('If you struck right now', exact=False).count():
                    break
            hashes = {s[3]: its['names'][s[4]].split('.')[-1] for s in its['shares']}
            check('  a finger on a strand: whose hash it is', bool(t) and t['says'][2].rstrip('…') in hashes and hashes[t['says'][2].rstrip('…')] in t['says'][1] and t['in'], t) if t else check('  a finger on a strand: whose hash it is', still or pg.get_by_text('If you struck right now', exact=False).count() == 1, 'nothing')
            check('without an error', not pg.errs, pg.errs[:3])
            pg.context.close()

        if part('real'):
            for theme in ('classic', 'steampunk', 'paper'):
                real(theme)
            real('classic', still=True)

            # 3.9.71: it looked once after 0.7 s and then a minute later: a list that took longer than that stood without its last share
            print('Performance Mode on a slow line', flush=True)
            for anim in ('ticker', 'noncefield'):
                pg = visit('btc', T.state('btc'), store={'ss_hunt_anim_v1': anim}, wait='[data-hunt-view]', init="(() => { const f = window.fetch; window.fetch = (u, o) => (String(u).includes('/api/hunt-shares') ? new Promise((r) => setTimeout(r, 2500)).then(() => f(u, o)) : f(u, o)); })();")
                try:
                    pg.wait_for_function("() => [...document.querySelectorAll('[data-hunt-lines] .hl-l')].some((e) => /last share/i.test(e.textContent))", timeout=9000)
                    came = True
                except Exception:      # noqa: BLE001
                    came = False
                check(f'{anim}: the last share shows as soon as the list is there', came and not pg.errs, (pg.evaluate(LINES)['rows'], pg.errs[:2]))
                pg.context.close()

            print('their words in other languages, on the smallest phone', flush=True)
            for lang in ('ru', 'de', 'es', 'vi', 'th', 'ar', 'ja', 'id'):
                for anim in ('ticker', 'noncefield'):
                    st = T.state('btc')
                    pg = visit('btc', st, (320, 568), store={'ss_performance_mode_v1': 'false', 'ss_hunt_anim_v1': anim, 'ss_lang_v1': lang}, wait='[data-hunt-view]')
                    pg.wait_for_function("() => document.querySelectorAll('[data-hunt-lines] .hl-l').length", timeout=8000)
                    k = pg.evaluate(LINES)
                    rows = k['rows']
                    check(f'{lang}, {anim}: nothing over anything, nothing cut', all(r['apart'] and not r['cut'] for r in rows) and k['box'][2] <= k['w'] + 1 and (anim == 'ticker' or not k['footCut']) and (anim != 'ticker' or (len({round(r['at'][0], 1) for r in rows}) == 1 and all(len(r['said']) >= 20 for r in rows))), k)
                    pg.context.close()

            print('a new pool that has no share yet, and one whose log says nothing', flush=True)
            for anim in ('ticker', 'noncefield'):
                st = T.state('btc')
                st['bestshare'] = 0
                pg = visit('btc', st, store={'ss_performance_mode_v1': 'false', 'ss_hunt_anim_v1': anim}, wait='[data-hunt-view]', shares={'now': 0, 'names': [], 'shares': []})
                pg.wait_for_timeout(1500)
                k = pg.evaluate(LINES)
                check(f'{anim}: only what is known', (len(k['rows']), k['foot'] and k['foot'].split()[-1]) == ((1, None) if anim == 'ticker' else (0, '0')) and not pg.errs, (k, pg.errs[:2]))
                pg.context.close()

            print('the Hunt in full screen, on a phone held sideways', flush=True)
            for size, theme, anim in (((844, 390), 'classic', 'noncefield'), ((667, 375), 'steampunk', 'pickaxe')):
                pg = visit('btc', T.state('btc'), size, theme=theme, store={'ss_performance_mode_v1': 'false', 'ss_hunt_anim_v1': anim}, wait='.ssdesk .viewport')
                pg.keyboard.press('ArrowRight')
                pg.wait_for_timeout(900)
                pg.locator('.ssdesk .expand-btn').nth(1).click()
                pg.wait_for_selector('.fs-overlay [data-hunt-view]', timeout=6000)
                pg.wait_for_timeout(500)
                k = pg.evaluate("() => { const f = document.querySelector('.fs-stage'), v = f.querySelector('[data-hunt-view]').getBoundingClientRect(), after = [...f.querySelectorAll('*')].filter((e) => !e.closest('[data-hunt-view]') && e.children.length === 0 && e.textContent.trim() && e.getBoundingClientRect().height > 0 && !(e.compareDocumentPosition(f.querySelector('[data-hunt-view]')) & 4)); return { view: [v.width, v.height], over: after.filter((e) => e.getBoundingClientRect().top < v.bottom - 2).map((e) => e.textContent.trim()).slice(0, 5), n: after.length, room: f.clientHeight, all: f.scrollHeight, moves: getComputedStyle(f).overflowY }; }")
                check(f'{size[0]}x{size[1]}, {theme}: the picture lies over none of its {k["n"]} numbers, and all can be scrolled to', k['n'] >= 8 and not k['over'] and k['view'][1] >= 140 and (k['all'] <= k['room'] + 1 or k['moves'] == 'auto') and not pg.errs, k)
                pg.context.close()

        def rental(coin, theme, size, store=None, wait='.rent-said'):
            st, now = T.state(coin), int(time.time() * 1000)
            name = f"{st['payoutAddress']}.braiins"
            top = [9.7e9, 4.4e9, 2.1e9]
            st['rentals'] = [{'name': name, 'kind': 'braiins', 'proto': 'sv2', 'since': now - 1020e3, 'last': now, 'hashrate': 70.5e15, 'average': 69e15, 'accepted': 40, 'rejected': 0, 'work': 1.6e10, 'share': .99, 'blocks': [],
                              'vault': {'since': now - 1020e3, 'work': 1.6e10, 'top': top, 'deep': {'7': 30, '8': 7, '9': 3}}, 'tries': [[i + 1, 3e7 + i] for i in range(37)] + [[38 + i, d] for i, d in enumerate(top[::-1])]}]
            pg = visit(coin, st, size, theme=theme, store={'ss_performance_mode_v1': 'false', 'ls_sounds_v1': json.dumps({'on': True, 'vol': 70, 'night': False, 'hit': True}), **(store or {})}, wait=wait)
            if size[0] < 600 and not store:
                pg.evaluate("() => { const c = document.querySelector('.ss-carousel'), i = [...c.children].findIndex((k) => k.querySelector('.rent-said')); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); }")
            pg.mouse.click(180, 5)      # (heard once it was tapped; on the wall a tap goes to the picture before)
            for _ in range(8):      # there it is one of its pictures
                if pg.locator('.rent-said').count():
                    break
                pg.keyboard.press('ArrowRight')
                pg.wait_for_timeout(400)
            pg.wait_for_timeout(2000)
            pg.evaluate(WATCH.replace('[data-hunt-said]', '.rent-said'))
            return pg, name

        for coin, theme, size, wall in RENTALS if part('rentals') else ():
            print(f'{coin} {theme}: a rental at {size[0]}x{size[1]}' + (' on the wall' if wall else ''), flush=True)
            pg, name = rental(coin, theme, size, {'ls_wall_v1': json.dumps({'on': True, 'every': 0, 'night': False})} if wall else None, '[data-wall]' if wall else '.rent-said')
            log = land(pg, [[1000, 3, 9100, 0], [1900, 2, 4.1e7, 0, [[name, 1, 4.1e7]]], [2800, 5, 6.2e9, 0, [[f'{name}2', 1, 5e6], [name, 3, 6.2e9]]]], 2800 + LATE)
            said = [x for x in log if x[0] == 'said']
            check('its own shares and nobody else\'s, each with its difficulty', [x[2] for x in said] == ['41M', '6.2G +2'], said)
            check('  each at its moment, the great one in gold', len(said) == 2 and all(-60 <= x[1] - due < LATE for x, due in zip(said, (1900, 2800))) and 'gold' in said[1][3] and 'gold' not in said[0][3], said)
            heard = [x for x in log if x[0] == 'sound' and x[2] == 'hit']
            check(f"  and heard as the card's own sound ({CARD[f'{coin} {theme}']}), a share of your own miners not at all", [x[3] for x in heard] == [CARD[f'{coin} {theme}']] * 2 and all(-60 <= x[1] - due < LATE for x, due in zip(heard, (1900, 2800))), [x for x in log if x[0] == 'sound'])
            pg.tell('BEATS', [[700, 2, 3.3e8, 0, [[name, 2, 3.3e8]]]])
            for _ in range(24):      # it comes up in a tenth of a second, on a slow machine later
                pg.wait_for_timeout(150)
                if pg.evaluate("() => { const e = [...document.querySelectorAll('.rent-said .hunt-said')].at(-1); return !!e && Number(getComputedStyle(e).opacity) > .9; }"):
                    break
            k = pg.evaluate("""() => { const e = [...document.querySelectorAll('.rent-said .hunt-said')].at(-1), b = document.querySelector('.rent-said').getBoundingClientRect(); if (!e) return null; const r = e.getBoundingClientRect(), c = getComputedStyle(e);
              return { in: r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 4 && r.bottom <= b.bottom + 1, px: r.height, seen: Number(c.opacity) > 0.5 && r.width > 20, box: [b.left, b.top, b.width, b.height].map(Math.round), at: [r.left, r.top, r.width, r.height].map(Math.round) }; }""")
            check('  on its picture, large enough to read', bool(k) and k['in'] and k['seen'] and k['px'] >= 11, k)
            check('  without an error', not pg.errs, pg.errs[:3])
            pg.context.close()
        browser.close()
    print('FAILED: ' + str(fails) if fails else 'all good')
    return 1 if fails else 0


if __name__ == '__main__':
    sys.exit(main())
