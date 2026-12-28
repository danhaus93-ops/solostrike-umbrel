#!/usr/bin/env python3
"""The sounds (3.9.51) in a real browser: each of them worked out without a loudspeaker and measured, then the built
dashboard with a stand-in API, as LoneStrike and as LoneStrike Cash.

    python3 tests/ui/test_sounds_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit]

  - all eighteen: heard, none much louder than the others, none that crackles, each over when it should be
  - off at first: nothing is even made ready; Settings, Display switches them on, and lets you hear each
  - what happens is heard: a best share, a miner that drops out and comes back, a block on Pulse, your own
  - after the page has loaded, only once it was tapped; on the wall, too
  - at night unless the quiet was picked; then your own block only, and the page says why, with a button (3.9.56)
  - again after any tap, where a phone took the sound away for good: a small speaker beside the clock until then (3.9.56)
"""
import argparse
import copy
import datetime
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402

check, HOUR, DAY = T.check, T.HOUR, T.DAY
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'danhaus93-solostrike', 'ui', 'src')
KINDS = ['hit', 'best', 'back', 'lost', 'pulse', 'block']
# one sound, worked out as fast as it goes: its loudest moment (a mean over 50 ms, in dB), its peak, and what is left at the end
RENDER = """async ([kind, set, k = 1, good = 0]) => {
  const { desk, voices, gainOf, LASTS } = await import('/sound-box.js'), rate = 44100, C = window.OfflineAudioContext || window.webkitOfflineAudioContext, ac = new C(2, Math.ceil(rate * (LASTS[kind] + .5)), rate);
  const out = desk(ac, ac.destination); out.gain.value = gainOf(100); voices(ac, out)(kind, set, .03, k, good);
  const b = await ac.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1), n = Math.floor(rate * .05); let peak = 0, loud = 0, bad = 0; const means = [];
  for (let i = 0; i + n <= l.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) { const v = (l[j] * l[j] + r[j] * r[j]) / 2; if (!(v >= 0)) bad++; s += v; peak = Math.max(peak, Math.abs(l[j]), Math.abs(r[j])); } means.push(Math.sqrt(s / n)); }
  loud = Math.max(...means); const db = (x) => 20 * Math.log10(Math.max(x, 1e-6)), tail = Math.max(...means.slice(-10)); return { loud: db(loud), peak, tail: db(tail), bad, first: means.findIndex((x) => db(x) > -40) * .05 }; }"""
LISTEN = """(() => { window.__heard = []; window.addEventListener('ls-sound', (e) => window.__heard.push(e.detail.set + ' ' + e.detail.kind));
  window.__made = 0; for (const k of ['AudioContext', 'webkitAudioContext']) { const C = window[k]; if (C) window[k] = class extends C { constructor(...a) { super(...a); window.__made++; (window.__all = window.__all || []).push(this); } }; } })()"""


# Safari's engine on a computer without a loudspeaker never gets a context to run: there one that works in memory, and
# whose clock moves while it runs. What the test puts on it (a phone that took the sound away) goes first
SILENT = """(() => { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; window.AudioContext = window.webkitAudioContext = class { constructor() { const o = new O(2, 44100 * 12, 44100); let s = 'suspended', ran = 0, since = 0;
  const tapped = () => !navigator.userActivation || navigator.userActivation.hasBeenActive, now = () => ran + (s === 'running' ? (performance.now() - since) / 1000 : 0), to = (x) => { ran = now(); since = performance.now(); s = x; return Promise.resolve(); };
  const own = { state: () => s, currentTime: now, resume: () => () => (tapped() ? to('running') : new Promise(() => {})), suspend: () => () => to('suspended'), close: () => () => to('closed') };
  return new Proxy(o, { get: (t, k) => Object.prototype.hasOwnProperty.call(t, k) ? t[k] : own[k] ? own[k]() : typeof t[k] === 'function' ? t[k].bind(t) : t[k] }); } }; })();"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--silent', action='store_true', help='the context Safari\'s engine gets here, in Chrome')
    args = ap.parse_args()
    listen = SILENT + LISTEN if args.webkit or args.silent else LISTEN

    class Quiet(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

        def log_message(self, *a):
            pass

        def do_GET(self):
            if self.path == '/':
                self.send_response(200)
                self.send_header('Content-Type', 'text/html')
                self.end_headers()
                self.wfile.write(b'<!doctype html><title>sounds</title>')
            else:
                super().do_GET()
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=SRC))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    with sync_playwright() as p:
        browser, visit = T.dashboard(p, args)

        print('[1] The sounds')
        pg = browser.new_page()
        pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/')
        louds = {}
        for s in ('btc', 'steam', 'cash'):
            for k in KINDS + ['bolt']:      # 3.9.54: a share's, while the Hunt shows it as lightning
                r = pg.evaluate(RENDER, [k, s])
                louds[f'{s} {k}'] = r['loud']
                check(f'{s} {k}: {r["loud"]:.1f} dB, up to {r["peak"]:.2f}', r['bad'] == 0 and -26 < r['loud'] < -8 and .1 < r['peak'] < .98 and r['tail'] < -48 and 0 <= r['first'] < .3, r)
        span = max(louds.values()) - min(louds.values())
        check(f'none stands out: {span:.1f} dB between the loudest and the softest', span < 11, louds)
        # 3.9.54: the shares of a rental sound like its card's picture: a weak one softer than a share of your own, a great
        # one louder, and none of them a ping: no note in it that stands out from everything else and goes on
        ping = pg.evaluate(RENDER, ['hit', 'btc', .36, 0])['loud']
        for k in pg.evaluate("async () => (await import('/sound-box.js')).CARD_SOUNDS"):
            # an electric crackle is another one each time, some louder than others: the middle one of seven
            tries = [sorted((pg.evaluate(RENDER, [k, 'cash', .36 + .5 * q, q]) for _ in range(7)), key=lambda x: x['loud']) for q in (.05, .4, .9)]
            weak, good, great = ({**t[3], **{f: max(x[f] for x in t) for f in ('peak', 'tail', 'bad', 'first')}} for t in tries)
            check(f"a rental's {k}: {weak['loud']:.1f}, {good['loud']:.1f}, {great['loud']:.1f} dB", all(x['bad'] == 0 and x['peak'] < .98 and x['tail'] < -48 and 0 <= x['first'] < .1 for x in (weak, good, great)) and weak['loud'] < ping + 1.5 and weak['loud'] < good['loud'] < great['loud'] < -8 and weak['loud'] > -32, (ping, weak, good, great))
        pg.close()

        now = int(time.time() * 1000)

        def full(coin):
            s = {**T.state(coin), 'networkStats': T.pulse(now)}
            return s

        def settings(pg):
            pg.locator('button', has_text='⚙').first.click()
            pg.locator('.ls-pop').first.wait_for()
            pg.locator('.ls-pop button').filter(has_text=re.compile('^Display$', re.I)).first.click()
            pg.locator('[data-sounds]').wait_for()

        heard = lambda pg: pg.evaluate('() => window.__heard.splice(0)')  # noqa: E731

        def after(pg, ms=400):
            pg.wait_for_timeout(ms)
            return heard(pg)

        print('[2] Settings')
        for coin, theme, s, says in (('btc', 'classic', 'btc', 'rock and thunder'), ('btc', 'steampunk', 'steam', 'brass and steam'), ('bch', 'vault', 'cash', 'coins and a till'), ('bch', 'steampunk', 'steam', 'brass and steam')):
            pg = visit(coin, full(coin), size=(390, 844), theme=theme, init=listen)
            pg.mouse.click(5, 5)
            settings(pg)
            check(f'{coin} {theme}: off, and nothing made ready', pg.get_attribute('[data-sounds-on]', 'aria-checked') == 'false' and pg.evaluate('() => window.__made') == 0)
            check(f'  its set: {says}', says in pg.locator('[data-sounds]').inner_text())
            pg.click('[data-sounds-on]')
            check('  switched on, it is heard', after(pg, 700) == [f'{s} back'])
            for k in KINDS:
                pg.click(f'[data-hear={k}]')
                pg.wait_for_timeout(120)
            got = after(pg, 500)
            check('  and each of them by a tap, whether it is picked or not', got == [f'{s} {k}' for k in KINDS], got)
            pg.click('[data-sound=lost]')
            pg.evaluate("() => { const e = document.querySelector('[data-volume]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, '35'); e.dispatchEvent(new Event('input', { bubbles: true })); }")
            kept = json.loads(pg.evaluate("() => localStorage.getItem('ls_sounds_v1')"))
            check('  what is picked is kept', kept == {'on': True, 'vol': 35, 'night': False, 'hit': False, 'best': True, 'back': True, 'lost': False, 'pulse': True, 'block': True}, kept)
            check('  no error', not pg.errs, pg.errs)
            pg.context.close()

        print('[3] What happens is heard')
        noon, on = datetime.datetime(2026, 12, 26, 12, 0, 0), {'ls_sounds_v1': json.dumps({'on': True, 'hit': True})}
        for coin, s, extra in (('btc', 'btc', {}), ('bch', 'cash', {}), ('btc', 'btc', {'store': {'ls_wall_v1': json.dumps({'on': True, 'every': 60})}, 'wait': '[data-wall]', 'size': (1024, 768)})):
            wall = 'wait' in extra
            pg = visit(coin, full(coin), init=listen, clock=noon, **{'size': (390, 844), **extra, 'store': {**on, **extra.get('store', {})}})
            st = {k: v for k, v in full(coin).items() if k in ('shares', 'bestshare', 'workers', 'hashrate', 'networkStats', 'blocks')}
            print(f'  {coin}' + (', on the wall' if wall else ''))
            step = lambda ms=100, **o: (st.update(copy.deepcopy(o)), pg.live(st), pg.wait_for_timeout(350), pg.clock.fast_forward(ms), pg.wait_for_timeout(250), heard(pg))[-1]  # noqa: E731, B023
            beat = lambda *b: (pg.tell('BEATS', [list(b)]), pg.wait_for_timeout(350), heard(pg), pg.clock.fast_forward(b[0] + 80), pg.wait_for_timeout(250), heard(pg))  # noqa: E731, B023
            step()
            check('before the first tap nothing is heard, and nothing goes wrong', step(bestshare=9e12) == [] and not pg.errs, pg.errs)
            pg.mouse.click(200, 5)
            pg.wait_for_timeout(300)
            pg.clock.fast_forward(100000)
            pg.wait_for_timeout(300)
            heard(pg)
            check('a new best share', step(ms=2700, bestshare=9.6e12) == [f'{s} best'])
            pg.clock.fast_forward(70000)
            # 3.9.54: a share on its beat, not before, and with a new best one its bells
            got = beat(900, 1, 5e6, 0)
            check('a share, when its beat is due', got[2] == [] and got[5] == [f'{s} hit'], got)
            got = beat(900, 1, 3e13, 1)
            check('a new best one: the bells come with it, and not again with the numbers', got[2] == [] and got[5] == [f'{s} hit', f'{s} best'] and step(ms=2700, bestshare=3e13) == [], got)
            got = (pg.tell('BEATS', [[500, 1, 5e6, 0], [620, 3, 5e6, 0], [1400, 1, 0, 0]]), pg.wait_for_timeout(300), pg.clock.fast_forward(1600), pg.wait_for_timeout(300), heard(pg))[-1]
            check('two that lie too close are heard as one', got == [f'{s} hit'] * 2, got)
            ws = copy.deepcopy(st['workers'])
            ws[1]['status'] = 'offline'
            check('a miner that drops out', step(workers=ws) == [f'{s} lost'])
            ws[1]['status'] = 'online'
            check('and is back', step(workers=ws) == [f'{s} back'])
            ns = copy.deepcopy(st['networkStats'])
            ns['peers'][1]['lastStrike'] = {'height': 952400, 'ts': pg.evaluate('() => Math.floor(Date.now() / 1000)')}
            check('a block somebody on Pulse found', step(networkStats=ns) == [f'{s} pulse'])
            check('  once', step() == [])
            pg.tell('BLOCK_FOUND', {'height': 952401, 'hash': '0' * 20 + 'ab' * 22, 'ts': pg.evaluate('() => Date.now()'), 'reward': 3.1561, 'worker': ws[0]['name']})
            pg.wait_for_timeout(400)
            pg.clock.fast_forward(100)
            check('your own block', after(pg, 500) == [f'{s} block'])
            check('no error', not pg.errs, pg.errs)
            pg.context.close()

        print('[4] At night')
        note, words = lambda pg: pg.evaluate("() => { const e = document.querySelector('.ls-mute'); return e ? e.innerText.replace(/\\s+/g, ' ').trim() : ''; }"), 'Quiet until 7 am'  # noqa: E731
        late = datetime.datetime(2026, 12, 26, 23, 30, 0)
        # the crossed-out speaker beside the clock: there while nothing can be heard, and no words over the cards
        speaker = lambda pg: pg.evaluate("() => [...document.querySelectorAll('.ls-hushed')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 4 && r.right <= innerWidth && getComputedStyle(e).display !== 'none'; }).length")  # noqa: E731

        def best(pg, a=5e10, b=9.6e12):
            pg.live({'bestshare': a})
            pg.wait_for_timeout(300)
            pg.live({'bestshare': b})
            pg.wait_for_timeout(300)
            pg.clock.fast_forward(2700)
            return after(pg, 500)
        # nobody has asked for it: they are heard at any hour (3.9.56). At half past ten both apps had gone silent by themselves
        pg = visit('btc', full('btc'), init=listen, clock=late, size=(390, 844), store=on)
        pg.mouse.click(200, 5)
        pg.wait_for_timeout(300)
        got = best(pg)
        check('they are heard, unless the quiet was picked', got == ['btc best'] and note(pg) == '', (got, note(pg)))
        pg.context.close()
        # picked: only your own block is heard, and the page says why, with a button that ends it
        for size, extra in (((390, 844), {}), ((1024, 768), {'store': {'ls_wall_v1': json.dumps({'on': True, 'every': 60})}, 'wait': '[data-wall]'})):
            night = {'ls_sounds_v1': json.dumps({'on': True, 'hit': True, 'night': True})}
            pg = visit('btc', full('btc'), init=listen, clock=late, size=size, **{**extra, 'store': {**night, **extra.get('store', {})}})
            pg.mouse.click(200, 5)
            pg.clock.fast_forward(1200)
            pg.wait_for_timeout(200)
            pg.clock.fast_forward(300)
            pg.wait_for_timeout(200)
            said, box = note(pg), pg.evaluate("() => { const r = document.querySelector('.ls-mute').getBoundingClientRect(), b = document.querySelector('[data-loud]').getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return [r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, b.height >= 34, !!e && e.hasAttribute('data-loud')]; }")
            check(f'{size[0]} px: the page says that it keeps quiet, and offers to end that', words in said and 'Turn on' in said and box == [True, True, True], (said, box))
            quiet = best(pg)
            pg.tell('BLOCK_FOUND', {'height': 952401, 'hash': '0' * 20 + 'ab' * 22, 'ts': pg.evaluate('() => Date.now()'), 'reward': 3.1561, 'worker': 'x'})
            pg.wait_for_timeout(400)
            pg.clock.fast_forward(100)
            got = after(pg, 500)
            check('  a best share is not heard, your own block is', quiet == [] and got == ['btc block'], (quiet, got))
            pg.clock.fast_forward(20000)
            pg.wait_for_timeout(300)
            check('  the note goes by itself', note(pg) == '', note(pg))
            check('  no error', not pg.errs, pg.errs)
            pg.context.close()
        pg = visit('bch', full('bch'), init=listen, clock=late, size=(390, 844), store=night)
        pg.mouse.click(200, 5)
        pg.clock.fast_forward(1200)
        pg.wait_for_timeout(200)
        pg.clock.fast_forward(300)
        pg.locator('[data-loud]').click()
        pg.wait_for_timeout(500)
        pg.clock.fast_forward(300)
        got, kept = after(pg, 300), json.loads(pg.evaluate("() => localStorage.getItem('ls_sounds_v1')"))
        check('one tap on it: a sound at once, the switch is off, the note is gone', got == ['cash back'] and kept['night'] is False and kept['on'] is True and note(pg) == '', (got, kept, note(pg)))
        got = best(pg)
        check('  and what happens is heard again', got == ['cash best'], got)
        pg.context.close()
        # it can be read in every look: Paper's words are dark, and so is the note
        for coin, theme in (('btc', 'paper'), ('btc', 'steampunk'), ('bch', 'greenback'), ('bch', 'jade')):
            pg = visit(coin, full(coin), init=listen, clock=late, size=(320, 640), theme=theme, store=night)
            pg.clock.fast_forward(1200)
            pg.wait_for_timeout(200)
            pg.clock.fast_forward(300)
            pg.locator('[data-loud]').wait_for()
            ink = pg.evaluate("() => { const lum = (c) => { const v = c.match(/[\\d.]+/g).slice(0, 3).map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }, e = getComputedStyle(document.querySelector('.ls-mute')), b = getComputedStyle(document.querySelector('[data-loud]')), r = (x, y) => (Math.max(x, y) + .05) / (Math.min(x, y) + .05), w = document.querySelector('.ls-mute'); return [r(lum(e.color), lum(e.backgroundColor)), r(lum(b.color), lum(b.backgroundColor)), w.scrollWidth <= w.clientWidth]; }")
            check(f'{coin} {theme}: it can be read, on a small phone too', ink[0] > 7 and ink[1] > 4.5 and ink[2], ink)
            pg.context.close()
        # Settings say it where the switch is
        pg = visit('btc', full('btc'), init=listen, clock=late, size=(390, 844), store=night)
        pg.mouse.click(5, 5)
        settings(pg)
        there = pg.locator('[data-quiet]').count() == 1 and words in pg.locator('[data-quiet]').inner_text()
        pg.click('[data-sounds-night]')
        check('Settings say so where the switch is, until it is off', there and pg.locator('[data-quiet]').count() == 0, there)
        pg.context.close()

        print('[5] Before the first tap, and a phone that took the sound away')
        for coin, extra in (('btc', {'size': (390, 844)}), ('bch', {'size': (390, 844)}), ('btc', {'size': (1366, 900), 'wait': '.ssdesk .viewport'}), ('btc', {'size': (1024, 768), 'store': {'ls_wall_v1': json.dumps({'on': True, 'every': 60})}, 'wait': '[data-wall]'})):
            pg = visit(coin, full(coin), init=listen, **{**extra, 'store': {**on, **extra.get('store', {})}})
            pg.wait_for_function("() => document.documentElement.hasAttribute('data-hushed')", timeout=5000)
            before = speaker(pg), note(pg)
            pg.mouse.click(extra['size'][0] // 2, extra['size'][1] // 2)
            pg.wait_for_function("() => !document.documentElement.hasAttribute('data-hushed')", timeout=5000)
            check(f"{coin} {extra['size'][0]} px: a speaker beside the clock, no note; any tap, and it is gone", before == (1, '') and speaker(pg) == 0 and pg.evaluate('() => window.__made') == 1, (before, speaker(pg)))
            pg.context.close()
        pg = visit('btc', full('btc'), init=listen, size=(390, 844))
        pg.wait_for_timeout(1500)
        check('without sounds there is none', speaker(pg) == 0)
        pg.context.close()
        # how: the context can't be woken any more, or it says that it runs and its clock stands still
        for how, spoil in (('it can’t be woken', "Object.defineProperty(c, 'state', { get: () => 'interrupted' }); c.resume = () => new Promise(() => {});"), ('its clock stands still', "const at = c.currentTime; Object.defineProperty(c, 'currentTime', { get: () => at }); Object.defineProperty(c, 'state', { get: () => 'running' }); c.suspend = () => Promise.resolve();")):
            pg = visit('btc', full('btc'), init=listen, size=(390, 844), store=on)
            beat = lambda: (pg.tell('BEATS', [[500, 1, 5e6, 0]]), after(pg, 900))[1]  # noqa: E731, B023
            # the end of a swipe is no tap
            pg.evaluate("() => { Object.defineProperty(navigator, 'userActivation', { value: { isActive: false, hasBeenActive: false }, configurable: true }); document.body.dispatchEvent(new Event('touchend', { bubbles: true })); delete navigator.userActivation; }")
            check(f'{how}: the end of a swipe makes nothing ready', pg.evaluate('() => window.__made') == 0)
            pg.mouse.click(200, 5)
            pg.wait_for_timeout(600)
            first = beat()
            pg.evaluate(f'() => {{ const c = window.__all.at(-1); {spoil} }}')
            silent = beat()
            pg.wait_for_function("() => document.documentElement.hasAttribute('data-hushed')", timeout=6000)
            check('  heard before; then there is a speaker beside the clock, and no note', first == ['btc hit'] and speaker(pg) == 1 and note(pg) == '' and (silent == [] or 'clock' in how), (first, silent, speaker(pg), note(pg)))
            pg.locator('.ss-carousel, [data-wall]').first.click(position={'x': 60, 'y': 200})
            pg.wait_for_timeout(1200)
            again = beat()
            check('  one tap, and it is heard again', again == ['btc hit'] and pg.evaluate('() => window.__made') == 2 and speaker(pg) == 0, (again, pg.evaluate('() => window.__made'), speaker(pg)))
            check('  no error', not pg.errs, pg.errs)
            pg.context.close()
        browser.close()
    if T.failures:
        print(f'\n{len(T.failures)} failed')
        sys.exit(1)
    print('\nall passed')


if __name__ == '__main__':
    main()
