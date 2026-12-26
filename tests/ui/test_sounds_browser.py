#!/usr/bin/env python3
"""The sounds (3.9.51) in a real browser: each of them worked out without a loudspeaker and measured, then the built
dashboard with a stand-in API, as LoneStrike and as LoneStrike Cash.

    python3 tests/ui/test_sounds_browser.py --dist /tmp/ls-ui-dist [--chrome PATH] [--webkit]

  - all eighteen: heard, none much louder than the others, none that crackles, each over when it should be
  - off at first: nothing is even made ready; Settings, Display switches them on, and lets you hear each
  - what happens is heard: a best share, a miner that drops out and comes back, a block on Pulse, your own
  - after the page has loaded, only once it was tapped; not at night, but for your own block; on the wall, too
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
RENDER = """async ([kind, set]) => {
  const { desk, voices, gainOf, LASTS } = await import('/sound-box.js'), rate = 44100, C = window.OfflineAudioContext || window.webkitOfflineAudioContext, ac = new C(2, Math.ceil(rate * (LASTS[kind] + .5)), rate);
  const out = desk(ac, ac.destination); out.gain.value = gainOf(100); voices(ac, out)(kind, set, .03);
  const b = await ac.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1), n = Math.floor(rate * .05); let peak = 0, loud = 0, bad = 0; const means = [];
  for (let i = 0; i + n <= l.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) { const v = (l[j] * l[j] + r[j] * r[j]) / 2; if (!(v >= 0)) bad++; s += v; peak = Math.max(peak, Math.abs(l[j]), Math.abs(r[j])); } means.push(Math.sqrt(s / n)); }
  loud = Math.max(...means); const db = (x) => 20 * Math.log10(Math.max(x, 1e-6)), tail = Math.max(...means.slice(-10)); return { loud: db(loud), peak, tail: db(tail), bad, first: means.findIndex((x) => db(x) > -40) * .05 }; }"""
LISTEN = """(() => { window.__heard = []; window.addEventListener('ls-sound', (e) => window.__heard.push(e.detail.set + ' ' + e.detail.kind));
  window.__made = 0; for (const k of ['AudioContext', 'webkitAudioContext']) { const C = window[k]; if (C) window[k] = class extends C { constructor(...a) { super(...a); window.__made++; } }; } })()"""


# Safari's engine on a computer without a loudspeaker never gets a context to run: there one that works in memory
SILENT = """(() => { const O = window.OfflineAudioContext || window.webkitOfflineAudioContext; window.AudioContext = window.webkitAudioContext = class { constructor() { const o = new O(2, 44100 * 12, 44100); let s = 'suspended';
  const tapped = () => !navigator.userActivation || navigator.userActivation.hasBeenActive; return new Proxy(o, { get: (t, k) => k === 'state' ? s : k === 'resume' ? () => (tapped() ? ((s = 'running'), Promise.resolve()) : new Promise(() => {})) : k === 'suspend' ? () => ((s = 'suspended'), Promise.resolve()) : typeof t[k] === 'function' ? t[k].bind(t) : t[k] }); } }; })();"""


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

        print('[1] The eighteen sounds')
        pg = browser.new_page()
        pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/')
        louds = {}
        for s in ('btc', 'steam', 'cash'):
            for k in KINDS:
                r = pg.evaluate(RENDER, [k, s])
                louds[f'{s} {k}'] = r['loud']
                check(f'{s} {k}: {r["loud"]:.1f} dB, up to {r["peak"]:.2f}', r['bad'] == 0 and -26 < r['loud'] < -8 and .1 < r['peak'] < .98 and r['tail'] < -48 and 0 <= r['first'] < .3, r)
        span = max(louds.values()) - min(louds.values())
        check(f'none stands out: {span:.1f} dB between the loudest and the softest', span < 11, louds)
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
            check('  what is picked is kept', kept == {'on': True, 'vol': 35, 'night': True, 'hit': False, 'best': True, 'back': True, 'lost': False, 'pulse': True, 'block': True}, kept)
            check('  no error', not pg.errs, pg.errs)
            pg.context.close()

        print('[3] What happens is heard')
        noon, on = datetime.datetime(2026, 12, 26, 12, 0, 0), {'ls_sounds_v1': json.dumps({'on': True, 'hit': True})}
        for coin, s, extra in (('btc', 'btc', {}), ('bch', 'cash', {}), ('btc', 'btc', {'store': {'ls_wall_v1': json.dumps({'on': True, 'every': 60})}, 'wait': '[data-wall]', 'size': (1024, 768)})):
            wall = 'wait' in extra
            pg = visit(coin, full(coin), init=listen, clock=noon, **{'size': (390, 844), **extra, 'store': {**on, **extra.get('store', {})}})
            st = {k: v for k, v in full(coin).items() if k in ('shares', 'bestshare', 'workers', 'hashrate', 'networkStats', 'blocks')}
            print(f'  {coin}' + (', on the wall' if wall else ''))
            step = lambda **o: (st.update(copy.deepcopy(o)), pg.live(st), pg.wait_for_timeout(350), pg.clock.fast_forward(100), pg.wait_for_timeout(250), heard(pg))[-1]  # noqa: E731, B023
            step()
            check('before the first tap nothing is heard, and nothing goes wrong', step(bestshare=9e12) == [] and not pg.errs, pg.errs)
            pg.mouse.click(200, 5)
            pg.wait_for_timeout(300)
            pg.clock.fast_forward(100000)
            pg.wait_for_timeout(300)
            heard(pg)
            check('a new best share', step(bestshare=9.6e12) == [f'{s} best'])
            sh = dict(st['shares'], acceptedCount=st['shares']['acceptedCount'] + 1)
            check('a share', step(shares=sh) == [f'{s} hit'])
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
        pg = visit('btc', full('btc'), init=listen, clock=datetime.datetime(2026, 12, 26, 23, 30, 0), size=(390, 844), store=on)
        pg.mouse.click(200, 5)
        pg.wait_for_timeout(300)
        pg.live({'bestshare': 5e10})
        pg.wait_for_timeout(300)
        pg.live({'bestshare': 9.6e12})
        quiet = after(pg, 500)
        pg.tell('BLOCK_FOUND', {'height': 952401, 'hash': '0' * 20 + 'ab' * 22, 'ts': pg.evaluate('() => Date.now()'), 'reward': 3.1561, 'worker': 'x'})
        pg.wait_for_timeout(400)
        pg.clock.fast_forward(100)
        got = after(pg, 500)
        check('a best share is not heard, your own block is', quiet == [] and got == ['btc block'], (quiet, got))
        pg.context.close()
        browser.close()
    if T.failures:
        print(f'\n{len(T.failures)} failed')
        sys.exit(1)
    print('\nall passed')


if __name__ == '__main__':
    main()
