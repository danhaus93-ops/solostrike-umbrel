#!/usr/bin/env python3
"""The Stratum card in a real browser (3.8.6).

    cd danhaus93-solostrike/ui && npm ci && npx vite build --outDir /tmp/ls-ui-dist
    pip install playwright
    python3 tests/ui/test_stratum_card_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]

Serves the built dashboard and answers its API calls: the official install's
ports, an SV2 key, and port checks the way the API reports them. The page is
opened as http://btc.lonestrike.test, a name Chrome maps to 127.0.0.1 but does
not treat as secure, so copies take the plain-http path most Umbrel users get.

Checks:
  * every working port's button shows a green dot, not the red ✕ of 3.8.5;
  * a port the API reports down shows ✕ and a degraded one shows ◐;
  * the SV2 key is shown whole, not cut off;
  * tapping the SV2 port copies host:port/key, and its COPY copies the whole
    key (both read back from a secure page);
  * a refused copy doesn't say COPIED and opens the key in a box instead.

And the header's ZMQ badge (3.8.9): one text per state the API reports.

And found and lost blocks (3.9.0): a lost block shows a red alert at the top
with what happened and who found it, DISMISS tells the API which one, and it
stays in Solo Strikes in red; a block ckpool is still retrying shows at once
and can't be dismissed. Found blocks show their finder and link their hash; a
block recorded without one (before 3.9.0) links nowhere. A miner's detail
shows ckpool's 5 min / 1 hour / 24 hours / 7 days averages.

And Pulse (3.9.1): the card's badge says what Pulse really is (NO RELAYS,
CLOCK OFF, LIVE) with a note saying what to do, instead of LIVE whenever the
pool has joined; and Settings → Pulse no longer says "Routing all relays
through Tor" while no relay is connected (a user saw that with all 8 down).

And the device API (3.9.2): Settings → Privacy → Device API turns it on and
shows the device URL with its key; COPY copies it whole; New key and Turn off
ask first, then tell the API.

And the footer (3.9.3): the version shows whole on a phone, down to 320 px,
without "LoneStrike" (it's in the header), and nothing spills off the edge.

And pairing (3.9.4): a browser without the key is asked for the password, and
the screen names where it is: umbrelOS on Umbrel, the Dashboard Password action
on StartOS, including after a wrong password. On StartOS the host miners are
told to use is the server's own name from the API, not umbrel.local. A miner
LoneStrike can't read says why, by its code, instead of always blaming a
disabled cgminer API; a NerdNOS, whose firmware has no API, gets a note and
no NO API badge.

And Pulse by OS (3.9.5): each Strikers row is badged Umbrel or StartOS (none
for a pool on a version before 3.9.5), and Settings → Pulse counts the pools on
each, with no panel while every pool is on an older version.

And themes (3.9.7): a saved Emerald or Sapphire opens as it was saved, and
Settings → Themes lists both, with Holidays last; picking Holidays shows the
month's look. Holidays on a clock set to November 30: Thanksgiving with its
leaves, which never catch a tap; at midnight an open dashboard reloads into
Christmas with snow. A device asking for reduced motion gets no decorations.

And the holiday preview (3.9.17): Settings → Themes → Holidays · Preview lists
every holiday look; picking one shows it in this tab under a bar in the header,
without changing the saved theme. ‹ and › step through the looks,
fast-forward stays on between them, a new tab has no preview, and Stop (or
picking a theme) ends it.

And the painted art of 3.9.18: at Christmas, a tree with presents fills the room
at the bottom of the Firepower card (and no other look has one).

And 3.9.23: the Year in Review leads the cards from December 26th (with Holidays
on) and Share saves it as a picture; Settings → Themes → Holidays sets the
decorations' level (Off keeps the colours) and which holidays show (Christmas
turned off: December is Classic).

And 3.9.33's paintings: each miner in The Crew with its own picture, on a phone, in
its details and on a desktop; a striker's badges; and the Year in Review over the
mine, tall or wide as its card is, no number over another.
"""
import argparse
import contextlib
import functools
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import time
import datetime

from playwright.sync_api import sync_playwright

KEY = '9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs'
HOST = 'btc.lonestrike.test'
PORTS = {'main': '32222', 'hobby': '32223', 'tls': '32224', 'nicehash': '32225', 'sv2': '32227', 'sv2Pubkey': KEY}
ALL = ('32222', '32223', '32224', '32225', '32227')
HEALTH = {'lastCheckAt': 1, 'ports': {p: {'status': 'healthy', 'latencyMs': 3, 'error': None} for p in ALL}}
API = {
    '/api/ports': PORTS,
    '/api/stratum-health': HEALTH,
    '/api/state': {'status': 'running'},
    '/api/config': {'payoutAddress': 'bc1qexampleexampleexampleexampleexample0'},
}
# This browser has paired and finished setup, so the dashboard itself shows.
INIT = ("localStorage.setItem('ls_news_seen_v1','all');"  # 3.9.28: news shows on every install; it has its own test
        "localStorage.setItem('ss_wizard_completed_v1','true');"
        "localStorage.setItem('ss_lang_v1','en');localStorage.setItem('ss_api_key_v1','test-key');")

failures = []
POSTS = []   # (path, body) of every POST the page sends
DEVICE = {'enabled': False, 'key': None}   # what /api/keys/device holds
DEVICE_KEYS = iter(['d1' * 32, 'd2' * 32, 'd3' * 32])


@contextlib.contextmanager
def new_look(page):
    """the page draws itself anew, and it is still the same page: a theme used to load it again (3.9.56)"""
    page.evaluate("() => { window.__stays = 1; document.querySelector('#root > *').__old = 1; }")
    yield
    page.wait_for_function("() => { const e = document.querySelector('#root > *'); return !!e && !e.__old; }", timeout=20000)
    if not page.evaluate('() => window.__stays === 1'):
        raise AssertionError('the page was loaded again')


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


def run(fn):
    try:
        fn()
    except Exception as e:  # a missing element ends that section, not the run
        check(fn.__name__ + ' ran to the end', False, str(e).splitlines()[0][:140])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    args = ap.parse_args()

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking',
            '--disable-component-update', '--disable-sync', '--no-first-run'])
        ctx = browser.new_context(viewport={'width': 390, 'height': 844})
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=f'http://127.0.0.1:{port}')
        ctx.add_init_script(INIT)

        def route(r):
            path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
            if path == '/api/keys/device':
                if r.request.method == 'POST':
                    op = json.loads(r.request.post_data or '{}').get('op')
                    POSTS.append((path, {'op': op}))
                    if op in ('create', 'regenerate'):
                        DEVICE.update(enabled=True, key=next(DEVICE_KEYS) if op == 'regenerate' or not DEVICE['key'] else DEVICE['key'])
                    elif op == 'off':
                        DEVICE.update(enabled=False, key=None)
                r.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True, **DEVICE}))
                return
            if r.request.method == 'POST' and path == '/api/block-issues/ack':
                POSTS.append((path, json.loads(r.request.post_data or 'null')))
                r.fulfill(status=200, content_type='application/json', body=json.dumps({'ok': True}))
                return
            r.fulfill(status=200, content_type='application/json', body=json.dumps(API.get(path, {})))
        ctx.route('**/api/**', route)
        ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())

        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)[:160]))
        reader = ctx.new_page()
        reader.goto(f'http://127.0.0.1:{port}/manifest.webmanifest')

        def clipboard():
            return reader.evaluate('navigator.clipboard.readText()')

        def chip(port_no):
            return page.locator('button', has_text='tap to copy').filter(has_text=port_no).first

        def open_card():
            page.goto(f'http://{HOST}:{port}/')
            page.get_by_text('Stratum Connection').first.scroll_into_view_if_needed()
            page.wait_for_function("document.querySelectorAll('button').length > 0 && "
                                   "[...document.querySelectorAll('button')].filter(b => /tap to copy/.test(b.textContent)).length >= 4")

        open_card()
        check('the page is a plain-http (not secure) page', page.evaluate('window.isSecureContext') is False)

        def port_lights():
            chips = page.locator('button', has_text='tap to copy')
            texts = [t.strip() for t in chips.all_text_contents()]
            check('four port buttons', len(texts) == 4, texts)
            check('every working port shows a green dot', texts and all('●' in t and '✕' not in t for t in texts), texts)
        print('port lights')
        run(port_lights)

        # 3.9.21: Closest Strike is Cash's (its 1.4.x page had it); BTC's Firepower card stays as it was
        # 3.9.22: and so does its size: only Cash's card shrinks to fit
        def no_closest_strike():
            check('no Closest Strike on BTC', page.locator('[data-closest-strike]').count() == 0)
            check("BTC's Firepower card isn't shrunk", page.locator('[data-fit-scale], .ls-fit-box').count() == 0)
        run(no_closest_strike)

        def down_and_degraded():
            HEALTH['ports']['32223'] = {'status': 'down', 'latencyMs': 4000, 'error': 'ECONNREFUSED'}
            HEALTH['ports']['32224'] = {'status': 'degraded', 'latencyMs': 12, 'error': 'unexpected_response'}
            open_card()
            check('a port that is down shows the red ✕', '✕' in chip('32223').text_content(), chip('32223').text_content())
            check('a degraded port shows ◐', '◐' in chip('32224').text_content(), chip('32224').text_content())
            check('the others stay green', '●' in chip('32222').text_content() and '●' in chip('32227').text_content())
            HEALTH['ports']['32223'] = HEALTH['ports']['32224'] = {'status': 'healthy', 'latencyMs': 3, 'error': None}
            open_card()
        print('a port that is down')
        run(down_and_degraded)

        def full_key():
            k = page.locator('.ls-sv2-key')
            check('the SV2 key is shown whole', k.text_content() == KEY, k.text_content())
            cut = k.evaluate('e => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === "ellipsis"')
            check('nothing is cut off', cut is False)
            # 3.9.75: a Bitaxe refuses the certificate the pool makes for itself, and TLS stood here without a word about it
            note = page.locator('[data-tls-note]')
            check('it says which miners leave TLS off', note.count() == 1 and 'Bitaxe, NerdQAxe: TLS off' in note.text_content(), note.all_text_contents())
        print('the SV2 key')
        run(full_key)

        def copies():
            c = chip('32227')
            c.click()
            check('the SV2 port button says COPIED', '✓ COPIED' in page.locator('button', has_text='32227').first.text_content())
            check('tapping the SV2 port copies host:port/key', clipboard() == f'stratum2+tcp://umbrel.local:32227/{KEY}', clipboard())
            b = page.locator('.ls-sv2-key').locator('xpath=following-sibling::button[1]')
            b.click()
            check('the key COPY says COPIED', b.text_content() == '✓ COPIED', b.text_content())
            check('the key COPY copies the whole key', clipboard() == KEY, clipboard())
        print('copy over plain http')
        run(copies)

        def refused():
            page.wait_for_timeout(2200)  # the COPIED flash is over
            dialogs = []

            def on_dialog(d):
                dialogs.append((d.type, d.default_value))
                d.dismiss()
            page.on('dialog', on_dialog)
            page.evaluate('document.execCommand = () => false')
            b = page.locator('.ls-sv2-key').locator('xpath=following-sibling::button[1]')
            b.click()
            page.wait_for_timeout(300)
            check("a refused copy doesn't say COPIED", b.text_content() == 'COPY', b.text_content())
            check('the whole key opens in a box to copy by hand', dialogs == [('prompt', KEY)], dialogs)
            page.remove_listener('dialog', on_dialog)
        print('a refused copy')
        run(refused)

        def zmq_badge():
            now = int(time.time() * 1000)
            base = {'enabled': True, 'endpoint': 'tcp://10.21.21.8:28334', 'connectedAt': now - 600000,
                    'lastBlockHeardAt': None, 'error': None}
            for status, extra, want in [
                ('live', {'lastBlockHeardAt': now - 180000}, 'ZMQ'),
                ('waiting', {}, 'ZMQ WAITING'),
                ('missed', {'missedHeight': 979728}, 'ZMQ MISSED'),
                ('error', {'enabled': False, 'error': 'EADDRNOTAVAIL'}, 'ZMQ ERROR'),
                ('off', {'enabled': False, 'endpoint': None}, 'ZMQ OFF'),
            ]:
                API['/api/state'] = {'status': 'running', 'zmq': {**base, **extra, 'status': status}}
                page.goto(f'http://{HOST}:{port}/')
                badge = page.locator('.ls-zmq-badge').first
                badge.wait_for()
                text = badge.text_content().strip()
                check(f'the header badge says {want} when ZMQ is {status}', text == want, text)
            API['/api/state'] = {'status': 'running'}
        print('the ZMQ badge')
        run(zmq_badge)

        def lost_blocks():
            now = int(time.time() * 1000)
            bh = '00000000000000000001b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f607'
            issue = {'id': 'bi_test1', 'ts': now - 120000, 'ack': False, 'kind': 'rejected', 'height': 979730,
                     'hash': None, 'reason': 'inconclusive', 'stale': True, 'finder': 'bc1qexample.bitaxe',
                     'title': 'Block 979,730 lost the race',
                     'message': 'LoneStrike found block 979,730, but another block at that height reached your node '
                                'first, so yours did not make the chain (inconclusive).'}
            API['/api/state'] = {'status': 'running', 'blockSubmit': None, 'blockIssues': [issue], 'blocks': [
                {'height': 979726, 'hash': bh, 'timestamp': now - 3600000, 'ts': now - 3600000,
                 'finder': 'bc1qexample.s21', 'protocol': 'SV1', 'reward': 3.15},
                {'height': 979000, 'hash': None, 'timestamp': now - 86400000}]}     # recorded before 3.9.0
            POSTS.clear()
            page.goto(f'http://{HOST}:{port}/')
            alert = page.locator('.ls-block-alert')
            alert.wait_for()
            title = alert.locator('.ls-block-alert-title').text_content().strip()
            check('a lost block shows the red alert, with its title', title == 'Block 979,730 lost the race', title)
            check('and what happened', 'reached your node first' in alert.locator('.ls-block-alert-message').text_content())
            meta = alert.locator('.ls-block-alert-meta').text_content()
            check('and who found it, and when', 'Found by bitaxe' in meta and '2m ago' in meta, meta)
            lost = page.locator('.ls-block-lost')
            check('Solo Strikes lists the lost block in red', lost.count() == 1
                  and 'Block 979,730 lost the race' in lost.first.text_content(), lost.count())
            found = page.locator('.ls-block-found')
            texts = found.all_text_contents()
            check('found blocks list newest first, with the finder', len(texts) == 2 and '#979,726' in texts[0]
                  and 's21' in texts[0] and '#979,000' in texts[1], texts)
            check('a found block links its hash', found.nth(0).locator(f'a[href="https://mempool.space/block/{bh}"]').count() == 1)
            check('a block recorded without a hash says so and links nowhere',
                  'hash unknown' in texts[1] and found.nth(1).locator('a').count() == 0, texts[1:])
            total = page.get_by_text('Solo Strikes').first.text_content()
            check('the total counts found blocks only', '2 total' in total, total)
            alert.locator('.ls-block-alert-dismiss').click()
            page.wait_for_timeout(400)
            check('DISMISS tells the API which block', POSTS == [('/api/block-issues/ack', {'id': 'bi_test1'})], POSTS)
            check('and the alert goes', page.locator('.ls-block-alert').count() == 0)
            check('the lost block stays in Solo Strikes', page.locator('.ls-block-lost').count() == 1)

            API['/api/state'] = {'status': 'running', 'blockIssues': [dict(issue, ack=True)], 'blockSubmit': None}
            page.goto(f'http://{HOST}:{port}/')
            page.get_by_text('Stratum Connection').first.wait_for()
            page.wait_for_timeout(1500)
            check('once dismissed, no alert on any reload', page.locator('.ls-block-alert').count() == 0)

            API['/api/state'] = {'status': 'running', 'blockIssues': [],
                                 'blockSubmit': {'status': 'retrying', 'since': int(time.time() * 1000) - 30000}}
            page.goto(f'http://{HOST}:{port}/')
            alert = page.locator('.ls-block-alert[data-tone="retrying"]')
            alert.wait_for()
            text = alert.text_content()
            check("a block being retried shows at once: the node isn't answering, for how long",
                  "node isn’t answering" in text and re.search(r'for (29|3\d) s', text), text)
            check("it can't be dismissed (it ends when ckpool is done)", alert.locator('.ls-block-alert-dismiss').count() == 0)
            API['/api/state'] = {'status': 'running'}
        print('found and lost blocks')
        run(lost_blocks)

        def worker_averages():
            now = int(time.time() * 1000)
            API['/api/state'] = {'status': 'running', 'workers': [{
                'name': 'bc1qexample.avgrig', 'status': 'online', 'hashrate': 1.3e12, 'hashrate5m': 1.234e12,
                'hashrate1h': 1.2e12, 'hashrate24h': 1.1e12, 'hashrate7d': 0, 'shares': 10, 'rejected': 0,
                'lastSeen': now - 5000, 'bestshare': 1000}]}
            page.goto(f'http://{HOST}:{port}/')
            page.get_by_text('Stratum Connection').first.wait_for()
            page.wait_for_timeout(1500)
            page.evaluate("""() => {
                const tiles = [...document.querySelectorAll('div')].filter(d => d.style.cursor === 'pointer'
                    && d.textContent.includes('avgrig'));
                const tile = tiles.find(d => !tiles.some(t => t !== d && d.contains(t)));
                tile.click();
            }""")
            box = page.locator('.ls-worker-averages')
            box.wait_for()
            cells = [' '.join(t.split()) for t in box.locator('.ls-worker-avg').all_text_contents()]
            check("a miner's detail shows ckpool's four averages",
                  cells == ['5 min1.23 TH/s', '1 hour1.20 TH/s', '24 hours1.10 TH/s', '7 days—'], cells)
            API['/api/state'] = {'status': 'running'}
        print("a miner's hashrate averages")
        run(worker_averages)

        def miner_reads():
            # 3.9.4: a miner LoneStrike can't read says why, by its code, and
            # firmware with no API (NerdNOS) gets a note instead of NO API.
            now = int(time.time() * 1000)

            def rig(name, pa):
                return {'name': name, 'status': 'online', 'hashrate': 1e11, 'hashrate5m': 1e11, 'shares': 5,
                        'rejected': 0, 'lastSeen': now - 5000, 'bestshare': 100,
                        'poolAlignment': dict(pa, lastCheckedAt=now - 30000)}
            API['/api/state'] = {'status': 'running', 'workers': [
                rig('bc1qexample.nos', {'status': 'no-api', 'error': 'http_404'}),
                rig('bc1qexample.web404', {'status': 'disabled', 'error': 'http_404'}),
                rig('bc1qexample.tailnet', {'status': 'disabled', 'error': 'http_401'}),
                rig('bc1qexample.apioff', {'status': 'disabled', 'error': 'ECONNREFUSED'})]}
            page.goto(f'http://{HOST}:{port}/')
            page.get_by_text('Stratum Connection').first.wait_for()
            page.wait_for_timeout(1500)

            def tile(name):
                # the innermost clickable tile for this miner, as the averages check finds it
                return page.evaluate("""(n) => {
                    const tiles = [...document.querySelectorAll('div')].filter(d => d.style.cursor === 'pointer'
                        && d.textContent.includes(n));
                    const t = tiles.find(d => !tiles.some(o => o !== d && d.contains(o)));
                    return t ? { text: t.textContent, badges: [...t.querySelectorAll('span[title]')].map(s => [s.title, s.textContent]) } : null;
                }""", name)

            def close_detail():
                # the detail closes on a tap outside it (its backdrop)
                page.evaluate("""() => {
                    const o = [...document.querySelectorAll('div')].find(d => d.style.position === 'fixed'
                        && d.style.zIndex === '250');
                    if (o) o.click();
                }""")
                page.wait_for_timeout(300)

            def open_detail(name):
                close_detail()
                page.evaluate("""(n) => {
                    const tiles = [...document.querySelectorAll('div')].filter(d => d.style.cursor === 'pointer'
                        && d.textContent.includes(n));
                    tiles.find(d => !tiles.some(o => o !== d && d.contains(o))).click();
                }""", name)
                page.locator('.ls-worker-averages').wait_for()

            nos = tile('.nos') or tile('nos')
            check('a NerdNOS row shows no NO API badge', nos is not None and 'NO API' not in nos['text'], nos)
            web = tile('web404')
            check('a 404 row still shows NO API, titled by its code',
                  web is not None and any(t == 'Can\u2019t read miner' and 'NO API' in x for t, x in web['badges']), web)

            open_detail('nos')
            note = page.locator('.ls-no-api')
            check("the NerdNOS detail says its firmware has no API", note.count() == 1
                  and 'what the pool sees' in note.text_content(), note.count())
            check('  and shows no error title or Code line', page.locator('.ls-align-label').count() == 0)

            for name, label, phrase in (('web404', 'Can\u2019t read miner', 'second router'),
                                        ('tailnet', 'Miner refused LoneStrike', 'Tailscale'),
                                        ('apioff', 'Miner API disabled', 'turn it on in the miner')):
                open_detail(name)
                got = page.locator('.ls-align-label').first.text_content()
                why = page.locator('.ls-align-why').first.text_content()
                check(f'{name}: the detail says "{label}" and why', got == label and phrase in why
                      and 'cgminer JSON protocol' not in why, (got, why[:120]))
            close_detail()
            API['/api/state'] = {'status': 'running'}
        print("a miner LoneStrike can't read")
        run(miner_reads)

        def pulse_status():
            def ns(health):
                return {'enabled': True, 'pools': 0, 'hashrate': 0, 'workers': 0, 'blocks': 0, 'versions': {},
                        'relayStatus': {f'wss://relay{i}.example': 'disconnected' for i in range(8)}, 'health': health}
            base = {'relaysConfigured': 8, 'relaysConnected': 0, 'clockSkewSec': None, 'tor': None}
            for health, badge, note in [
                ({**base, 'status': 'no-relays'}, 'NO RELAYS', "Can’t reach any Pulse relay (0 of 8)"),
                ({**base, 'status': 'clock', 'relaysConnected': 5, 'clockSkewSec': 1200}, 'CLOCK OFF', 'clock is 20 min fast'),
                ({**base, 'status': 'live', 'relaysConnected': 8,
                  'tor': {'state': 'fallback', 'error': 'no relay connected through Tor'}}, 'LIVE', "Tor isn’t getting through"),
                ({**base, 'status': 'live', 'relaysConnected': 8}, 'LIVE', None),
            ]:
                API['/api/state'] = {'status': 'running', 'networkStats': ns(health)}
                API['/api/network-stats'] = ns(health)
                page.goto(f'http://{HOST}:{port}/')
                b = page.locator('.ls-pulse-badge').first
                b.wait_for()
                text = b.text_content().strip()
                check(f"the Pulse card says {badge} when Pulse is {health['status']}"
                      + (' (Tor fell back)' if health['tor'] else ''), text == badge, text)
                notes = page.locator('.ls-pulse-note')
                if note:
                    check(f'  with a note: "{note}…"', notes.count() >= 1 and note in notes.first.text_content(),
                          notes.first.text_content() if notes.count() else None)
                else:
                    check('  and nothing to explain', notes.count() == 0, notes.count())
            # the user's screen: Route via Tor on, Tor "ready", every relay down
            health = {**base, 'status': 'connecting', 'tor': {'state': 'ready', 'error': None}}
            API['/api/state'] = {'status': 'running', 'networkStats': ns(health)}
            API['/api/network-stats'] = ns(health)
            API['/api/network-stats/security'] = {'torEnabled': True, 'torHealth': {'state': 'ready', 'lastError': None}}
            page.goto(f'http://{HOST}:{port}/')
            page.locator('.ls-pulse-badge').first.wait_for()
            page.locator('button', has_text='⚙').first.click()
            page.locator('button', has_text=re.compile(r'^\s*pulse\s*$', re.I)).first.click()
            line = page.locator('.ls-tor-line')
            line.wait_for()
            text = line.text_content()
            check('Settings → Pulse: no "Routing all relays through Tor" while no relay is connected',
                  'Routing all relays' not in text and 'through Tor' in text, text)
            c = page.locator('.ls-relays-connected').text_content()
            check('  and how many relays are connected', '0 connected' in c, c)
            API['/api/state'] = {'status': 'running'}
            for k in ('/api/network-stats', '/api/network-stats/security'):
                API.pop(k, None)
        print('Pulse status')
        run(pulse_status)

        def platform_badges():
            # 3.9.5: each Strikers row names the OS its pool runs on (none for
            # a version before 3.9.5), and Settings → Pulse counts the pools
            # on each next to the versions.
            def peer(pk, hashrate, os, own=False):
                return {'pubkey': pk * 64, 'hashrate': hashrate, 'workers': 2, 'blocks': 0,
                        'version': '3.9.5' if os else '3.9.4', 'loc': None, 'rf': None, 'os': os,
                        'lastSeenAgoSec': 30, 'filtered': False, 'isOwn': own, 'firstSeen': 1765000000, 'lastStrike': None}
            ns = {'enabled': True, 'pools': 4, 'hashrate': 19e12, 'workers': 8, 'blocks': 0,
                  'versions': {'3.9.5': 3, '3.9.4': 1}, 'platforms': {'umbrel': 2, 'startos': 1, 'unknown': 1},
                  'peers': [peer('a', 9e12, 'umbrel'), peer('b', 5e12, 'startos', own=True),
                            peer('c', 3e12, None), peer('d', 2e12, 'umbrel')],
                  'relayStatus': {f'wss://relay{i}.example': 'connected' for i in range(8)},
                  'health': {'status': 'live', 'relaysConfigured': 8, 'relaysConnected': 8, 'clockSkewSec': 0, 'tor': None}}
            API['/api/state'] = {'status': 'running', 'networkStats': ns}
            API['/api/network-stats'] = ns
            try:
                page.goto(f'http://{HOST}:{port}/')
                page.locator('[title="Tap to see Strikers"]').first.click()
                page.locator('.ls-os-badge').first.wait_for()
                rows = page.evaluate("[...document.querySelectorAll('.ls-os-badge')]"
                                     ".map(b => [b.textContent.trim(), /YOU/.test(b.parentElement.textContent)])")
                check('Strikers: the pools on 3.9.5 are badged with their OS, the older one with none',
                      sorted(r[0] for r in rows) == ['StartOS', 'Umbrel', 'Umbrel'], rows)
                check('  and yours says StartOS', [r[0] for r in rows if r[1]] == ['StartOS'], rows)
                page.goto(f'http://{HOST}:{port}/')
                page.locator('.ls-pulse-badge').first.wait_for()
                page.locator('button', has_text='⚙').first.click()
                page.locator('button', has_text=re.compile(r'^\s*pulse\s*$', re.I)).first.click()
                page.locator('.ls-os-split').wait_for()
                chips = page.evaluate("[...document.querySelectorAll('.ls-os-split [data-os]')].map(c => c.textContent.trim())")
                check('Settings → Pulse: the pools by OS, most first, older versions last',
                      chips == ['Umbrel×2', 'StartOS×1', 'Older versions×1'], chips)
                ns_old = dict(ns, platforms={'umbrel': 0, 'startos': 0, 'unknown': 4})
                API['/api/state'] = {'status': 'running', 'networkStats': ns_old}
                API['/api/network-stats'] = ns_old
                page.goto(f'http://{HOST}:{port}/')
                page.locator('.ls-pulse-badge').first.wait_for()
                page.locator('button', has_text='⚙').first.click()
                page.locator('button', has_text=re.compile(r'^\s*pulse\s*$', re.I)).first.click()
                page.get_by_text('Versions in network').wait_for()
                check('  and no OS panel while every pool is on an older version', page.locator('.ls-os-split').count() == 0)
            finally:
                API['/api/state'] = {'status': 'running'}
                API.pop('/api/network-stats', None)
        print('Pulse OS badges')
        run(platform_badges)

        def theme_badges():
            # 3.9.47: the coin of the theme each pool's dashboard wears: a blank one for a version before,
            # and for a theme this version doesn't know. Settings → Pulse counts them.
            def peer(pk, hashrate, theme, own=False):
                return {'pubkey': pk * 64, 'hashrate': hashrate, 'workers': 2, 'blocks': 0, 'version': '3.9.47' if theme else '3.9.46', 'loc': None, 'rf': None,
                        'os': 'umbrel', 'theme': theme, 'lastSeenAgoSec': 30, 'filtered': False, 'isOwn': own, 'firstSeen': 1765000000, 'lastStrike': None}
            ns = {'enabled': True, 'pools': 5, 'hashrate': 21e12, 'workers': 10, 'blocks': 0, 'versions': {'3.9.47': 4, '3.9.46': 1}, 'platforms': {'umbrel': 5, 'startos': 0, 'unknown': 0},
                  'themes': {'steampunk': 2, 'holidays': 1, 'a-theme-of-tomorrow': 1, 'unknown': 1}, 'ownTheme': 'steampunk',
                  'peers': [peer('a', 9e12, 'holidays'), peer('b', 5e12, 'steampunk', own=True), peer('c', 3e12, None), peer('d', 2e12, 'steampunk'), peer('e', 2e12, 'a-theme-of-tomorrow')],
                  'relayStatus': {f'wss://relay{i}.example': 'connected' for i in range(8)},
                  'health': {'status': 'live', 'relaysConfigured': 8, 'relaysConnected': 8, 'clockSkewSec': 0, 'tor': None}}
            API['/api/state'] = {'status': 'running', 'networkStats': ns}
            API['/api/network-stats'] = ns
            try:
                page.goto(f'http://{HOST}:{port}/')
                page.locator('[title="Tap to see Strikers"]').first.click()
                page.locator('.ls-theme-coin').first.wait_for()
                rows = page.evaluate("""[...document.querySelectorAll('.ls-theme-coin')].map((b) => { const i = b.querySelector('img'); return [b.dataset.themeId, i.getAttribute('src').split('?')[0], i.alt, /YOU/.test(b.parentElement.textContent)]; })""")
                check('Strikers: each pool with the coin of its theme, a blank one for an older version or a theme from the future',
                      sorted((r[0], r[1]) for r in rows) == [('', '/coins/blank.webp'), ('', '/coins/blank.webp'), ('holidays', '/coins/btc-holidays.webp'), ('steampunk', '/coins/btc-steampunk.webp'), ('steampunk', '/coins/btc-steampunk.webp')]
                      and [r[0] for r in rows if r[3]] == ['steampunk'], rows)
                check('  which says its name to whoever can\'t see it', {r[2] for r in rows} == {'', 'Theme: Holidays', 'Theme: Steampunk'}, rows)
                loaded = page.evaluate("Promise.all([...document.querySelectorAll('.ls-theme-coin img')].map((i) => i.decode().then(() => i.naturalWidth, () => 0)))")
                check('  and every one of them is there', loaded == [144] * 5, loaded)
                got_it = page.locator('button', has_text=re.compile(r'^\s*GOT IT\s*$', re.I))      # the page about Pulse, on a first visit
                if got_it.count():
                    got_it.first.click()
                page.locator('.ls-theme-coin[data-theme-id="holidays"]').click()
                page.locator('.ls-coin').wait_for()
                one = page.evaluate("(() => { const c = document.querySelector('.ls-coin'), i = [...c.querySelectorAll('img')]; return { src: [...new Set(i.map((x) => x.getAttribute('src').split('?')[0]))], says: c.getAttribute('aria-label'), name: document.querySelector('[data-theme-name]').textContent, moves: c.querySelector('.ls-coin-in').getAnimations().length }; })()")
                check('one of them alone: its large coin, with the name', one['src'] == ['/coins/btc-holidays-l.webp'] and one['says'] == one['name'] == 'Holidays', one)
                # tapped, it spins once more; with less motion it lies still
                page.wait_for_function("!document.querySelector('.ls-coin-in').getAnimations().some((a) => a.playState === 'running')")
                page.locator('.ls-coin').click()
                turns = page.evaluate("document.querySelector('.ls-coin-in').getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName)")
                check('  which spins when it is tapped', turns == ['ls-coin-spin'], turns)
                page.goto(f'http://{HOST}:{port}/')
                page.locator('.ls-pulse-badge').first.wait_for()
                page.locator('button', has_text='⚙').first.click()
                page.locator('button', has_text=re.compile(r'^\s*pulse\s*$', re.I)).first.click()
                page.locator('.ls-theme-split').wait_for()
                split = re.sub(r'\s+', ' ', page.locator('.ls-theme-split').inner_text()).lower()
                check('Settings → Pulse: how many wear which theme', all(x in split for x in ('steampunk ×2', 'holidays ×1', 'other themes ×1', 'older versions ×1')), split)
                check('  and what is shared names the theme', 'theme' in page.locator('.ls-pulse-shares').inner_text().lower())
            finally:
                API['/api/state'] = {'status': 'running'}
                API.pop('/api/network-stats', None)
        print('Pulse theme coins')
        run(theme_badges)

        def themes():
            # 3.9.7: Emerald is back next to Sapphire (3.9.6). A saved theme
            # opens as it was saved, and Settings → Themes lists both, with
            # Holidays last. Picking Holidays shows this month's look.
            try:
                for saved, void in (('emerald', '#051914'), ('sapphire', '#050b1a')):
                    page.goto(f'http://{HOST}:{port}/')
                    page.evaluate(f"localStorage.setItem('ss_theme_v1', '{saved}')")
                    page.goto(f'http://{HOST}:{port}/')
                    page.get_by_text('Stratum Connection').first.wait_for()
                    theme = page.evaluate("document.documentElement.getAttribute('data-theme')")
                    check(f'a saved {saved.title()} opens in {saved.title()}', theme == saved, theme)
                    check('  and stays saved', page.evaluate("localStorage.getItem('ss_theme_v1')") == saved)
                    v = page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--bg-void').trim().toLowerCase()")
                    check('  in its own colours', v == void, v)
                page.locator('button', has_text='⚙').first.click()
                page.locator('button', has_text=re.compile(r'^\s*themes\s*$', re.I)).first.click()
                page.get_by_text('Theme — Visual Style').wait_for()
                text = page.locator('body').inner_text()
                check('Settings → Themes lists Emerald, Sapphire and Holidays',
                      all(n in text for n in ('Emerald', 'Sapphire', 'Holidays')), text[:400])
                check('  Holidays says what this month shows', 'This month:' in text or 'Surprise:' in text)
                with new_look(page):
                    page.locator('button', has_text='Holidays').first.click()
                page.get_by_text('Stratum Connection').first.wait_for()
                check('picking Holidays saves it', page.evaluate("localStorage.getItem('ss_theme_v1')") == 'holidays')
                shown = page.evaluate("document.documentElement.getAttribute('data-theme')")
                check('  and shows a month\'s look, not Holidays itself', shown not in (None, '', 'holidays', 'classic'), shown)
            finally:
                page.evaluate("localStorage.setItem('ss_theme_v1', 'classic')")
        print('Themes')
        run(themes)

        painted = ("(() => { const c = document.getElementById('ss-holiday-decor'); if (!c) return -1;"
                   " const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;"
                   " for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++; return n; })()")

        def holidays():
            # 3.9.7: Holidays on a clock set to the evening of November 30:
            # Thanksgiving, with falling leaves over the page that never catch
            # a tap. At midnight a dashboard left open reloads itself into
            # Christmas, with snow. No decorations for a device that asks for
            # reduced motion.
            def open_ctx(**kw):
                c = browser.new_context(viewport={'width': 390, 'height': 844}, **kw)
                c.add_init_script(INIT + "localStorage.setItem('ss_theme_v1','holidays');")
                c.route('**/api/**', route)
                c.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())
                pg = c.new_page()
                pg.on('pageerror', lambda e: errors.append(str(e)[:160]))
                return c, pg
            hctx, pg = open_ctx()
            try:
                pg.clock.install(time=datetime.datetime(2027, 11, 30, 23, 57, 0))
                pg.goto(f'http://{HOST}:{port}/')
                pg.get_by_text('Stratum Connection').first.wait_for()
                theme = pg.evaluate("document.documentElement.getAttribute('data-theme')")
                check('Holidays on November 30 shows Thanksgiving', theme == 'thanksgiving', theme)
                pg.wait_for_timeout(1500)
                n = pg.evaluate(painted)
                check('  with leaves drawn over the page', n > 200, n)
                check('  that never catch a tap', pg.evaluate("getComputedStyle(document.getElementById('ss-holiday-decor')).pointerEvents") == 'none')
                with new_look(pg):
                    pg.clock.fast_forward('06:00')       # past midnight and the next 5-minute check
                pg.get_by_text('Stratum Connection').first.wait_for()
                theme = pg.evaluate("document.documentElement.getAttribute('data-theme')")
                check('at midnight on December 1 it goes over to Christmas by itself', theme == 'christmas', theme)
                pg.wait_for_timeout(1500)
                n = pg.evaluate(painted)
                check('  with snow', n > 50, n)
            finally:
                hctx.close()
            rctx, pg = open_ctx(reduced_motion='reduce')
            try:
                pg.goto(f'http://{HOST}:{port}/')
                pg.get_by_text('Stratum Connection').first.wait_for()
                pg.wait_for_timeout(500)
                check('reduced motion: the month\'s colours, no decorations',
                      pg.evaluate("document.documentElement.getAttribute('data-theme')") not in ('classic', 'holidays')
                      and pg.locator('#ss-holiday-decor').count() == 0)
            finally:
                rctx.close()
        print('Holidays')
        run(holidays)

        def holiday_preview():
            # 3.9.17: Settings → Themes → Holidays · Preview tries any holiday's
            # look in this tab only. The saved theme stays; a bar at the top
            # names the look, steps to the next one, fast-forwards the
            # decorations and stops the preview. A new tab has no preview.
            pctx = browser.new_context(viewport={'width': 390, 'height': 844})
            # (only on the first load: an init script runs on every page load)
            pctx.add_init_script(INIT + "if (!localStorage.getItem('ss_theme_v1')) localStorage.setItem('ss_theme_v1','sapphire');")
            pctx.route('**/api/**', route)
            pctx.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())
            pg = pctx.new_page()
            pg.on('pageerror', lambda e: errors.append(str(e)[:160]))
            theme = lambda: pg.evaluate("document.documentElement.getAttribute('data-theme')")
            try:
                pg.goto(f'http://{HOST}:{port}/')
                pg.get_by_text('Stratum Connection').first.wait_for()
                check('no preview to start with: the saved Sapphire, no bar',
                      theme() == 'sapphire' and pg.locator('[data-holiday-preview]').count() == 0, theme())
                pg.locator('button', has_text='⚙').first.click()
                pg.locator('button', has_text=re.compile(r'^\s*themes\s*$', re.I)).first.click()
                lst = pg.locator('[data-holiday-preview-list] button')
                lst.first.wait_for()
                check('Settings → Themes lists every holiday look to preview', lst.count() == 18, lst.count())
                with new_look(pg):
                    pg.locator('[data-holiday-preview-list] button', has_text='Christmas').first.click()
                pg.get_by_text('Stratum Connection').first.wait_for()
                check('previewing Christmas shows Christmas', theme() == 'christmas', theme())
                check('  without changing the saved theme', pg.evaluate("localStorage.getItem('ss_theme_v1')") == 'sapphire')
                bar = pg.locator('[data-holiday-preview]')
                check('  under a bar that names it', bar.count() == 1 and 'Christmas' in bar.inner_text(), bar.count() and bar.inner_text())
                hb = pg.evaluate("(() => { const h = document.querySelector('.ss-app-header').getBoundingClientRect();"
                                 " const b = document.querySelector('[data-holiday-preview]').getBoundingClientRect();"
                                 " return [b.top >= h.top, b.bottom <= h.bottom + 0.5, b.right <= innerWidth + 0.5]; })()")
                check('  inside the sticky header, on screen', all(hb), hb)
                pg.wait_for_timeout(1200)
                check('  with its snow', pg.evaluate(painted) > 50)
                # 3.9.18: a tree with presents in the room at the bottom of the Firepower card
                tree = pg.evaluate("(() => { const t = document.querySelector('[data-card-tree]'); if (!t) return null;"
                                   " const card = t.closest('.ss-card-chrome'); const r = t.getBoundingClientRect(), c = card && card.getBoundingClientRect();"
                                   " return { inFirepower: !!card && /firepower/i.test(card.textContent), inside: !!c && r.left >= c.left && r.right <= c.right && r.bottom <= c.bottom,"
                                   " h: r.height, taps: getComputedStyle(t.parentElement).pointerEvents,"
                                   " loaded: [...t.querySelectorAll('div')].filter((d) => /holiday\\/(tree|presents)\\.webp/.test(d.style.backgroundImage)).length }; })()")
                check('  a tree with presents in the Firepower card, inside it', bool(tree) and tree['inFirepower'] and tree['inside'] and tree['h'] >= 64, tree)
                check('  the tree and all seven presents drawn, never catching a tap', bool(tree) and tree['loaded'] == 8 and tree['taps'] == 'none', tree)
                bar.get_by_role('button', name=re.compile('Fast-forward')).click()
                check('fast-forward turns on', bar.get_by_role('button', name=re.compile('Fast-forward')).get_attribute('aria-pressed') == 'true')
                with new_look(pg):
                    bar.get_by_role('button', name='Next look').click()
                pg.get_by_text('Stratum Connection').first.wait_for()
                check('› goes to the next look (Beach Day)', theme() == 'beach', theme())
                check('  which has no tree in the Firepower card', pg.locator('[data-card-tree]').count() == 0)
                check('  and fast-forward stays on', pg.locator('[data-holiday-preview]').get_by_role('button', name=re.compile('Fast-forward')).get_attribute('aria-pressed') == 'true')
                with new_look(pg):
                    pg.locator('[data-holiday-preview]').get_by_role('button', name='Previous look').click()
                pg.get_by_text('Stratum Connection').first.wait_for()
                check('‹ goes back (Christmas)', theme() == 'christmas', theme())
                other = pctx.new_page()
                other.goto(f'http://{HOST}:{port}/')
                other.get_by_text('Stratum Connection').first.wait_for()
                check('a new tab shows the saved theme, no preview',
                      other.evaluate("document.documentElement.getAttribute('data-theme')") == 'sapphire'
                      and other.locator('[data-holiday-preview]').count() == 0)
                other.close()
                with new_look(pg):
                    pg.locator('[data-holiday-preview]').get_by_role('button', name=re.compile('Stop')).click()
                pg.get_by_text('Stratum Connection').first.wait_for()
                check('Stop goes back to the saved theme, with no bar',
                      theme() == 'sapphire' and pg.locator('[data-holiday-preview]').count() == 0, theme())
                pg.evaluate("sessionStorage.setItem('ss_holiday_preview_v1', 'halloween')")
                pg.goto(f'http://{HOST}:{port}/')
                pg.get_by_text('Stratum Connection').first.wait_for()
                pg.locator('button', has_text='⚙').first.click()
                pg.locator('button', has_text=re.compile(r'^\s*themes\s*$', re.I)).first.click()
                with new_look(pg):
                    pg.locator('button', has_text='Emerald').first.click()
                pg.get_by_text('Stratum Connection').first.wait_for()
                check('picking a theme ends a preview and saves the theme',
                      theme() == 'emerald' and pg.evaluate("localStorage.getItem('ss_theme_v1')") == 'emerald'
                      and pg.locator('[data-holiday-preview]').count() == 0, theme())
            finally:
                pctx.close()
        print('Holiday preview')
        run(holiday_preview)

        def holidays_next():
            # 3.9.23: from December 26th to January 15th, with Holidays on, the
            # first card is the year in mining, from the API's yearReview, and
            # Share saves it as a picture. Settings → Themes → Holidays sets
            # how much decoration (Off leaves the colours) and which holidays
            # (one turned off shows Classic on its days).
            review = {'year': 2026, 'from': '2026-01-04', 'to': '2026-12-28', 'daysMined': 338, 'avgHashrate': 1.38e14,
                      'peakHashrate': 1.52e14, 'hashes': 4.07e21, 'bestShare': 4.1e10, 'streak': 96, 'blocks': 0, 'miners': 3}
            saved = API['/api/state']
            API['/api/state'] = {'status': 'running', 'network': {'height': 979726, 'difficulty': 1.4509e14}, 'yearReview': review}
            hctx = browser.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True)
            hctx.add_init_script(INIT + "if (!localStorage.getItem('ss_theme_v1')) localStorage.setItem('ss_theme_v1','holidays');")
            hctx.route('**/api/**', route)
            hctx.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())
            pg = hctx.new_page()
            pg.on('pageerror', lambda e: errors.append(str(e)[:160]))
            theme = lambda: pg.evaluate("document.documentElement.getAttribute('data-theme')")
            first = ("(() => { const c = document.querySelector('.ss-carousel'); const k = c && c.firstElementChild;"
                     " return !!(k && k.querySelector('[data-year-review]')); })()")
            try:
                pg.clock.install(time=datetime.datetime(2026, 12, 20, 12, 0, 0))
                pg.goto(f'http://{HOST}:{port}/')
                pg.get_by_text('Stratum Connection').first.wait_for()
                check('December 20th: no Year in Review yet', pg.locator('[data-year-review]').count() == 0)
                pg.evaluate("sessionStorage.setItem('ss_holiday_preview_v1', 'newyear')")
                pg.reload()
                pg.locator('[data-year-review]').first.wait_for(timeout=10000)
                check('  but the New Year look tried in Settings shows it, first', pg.evaluate(first))
                pg.evaluate("sessionStorage.setItem('ss_holiday_preview_v1', 'halloween')")
                pg.reload()
                pg.get_by_text('Stratum Connection').first.wait_for()
                check("  and another holiday's doesn't", pg.locator('[data-year-review]').count() == 0)
                pg.evaluate("sessionStorage.removeItem('ss_holiday_preview_v1')")
                pg.clock.set_system_time(datetime.datetime(2026, 12, 28, 12, 0, 0))
                pg.reload()
                pg.get_by_text('Stratum Connection').first.wait_for()
                pg.locator('[data-year-review]').first.wait_for(timeout=10000)
                check('December 28th: the Year in Review is the first card', pg.evaluate(first))
                card = pg.locator('[data-year-review]').first
                text = card.inner_text()
                check('  the year, the hashes made and the best share against a block',
                      '2026' in text and '4.07 ZH' in text and '0.028%' in text and '96' in text, text[:200])
                # 3.9.50: a year whose daily records begin in late December is told by the engine's own totals
                API['/api/state']['yearReview'] = {**review, 'whole': True, 'from': '2026-04-21', 'days': 252, 'daysMined': 10, 'peakFrom': '2026-12-19', 'streak': 10}
                pg.reload()
                pg.locator('[data-year-review]').first.wait_for(timeout=10000)
                text = pg.locator('[data-year-review]').first.inner_text()
                check('  2026 as a whole, from the first miner on',
                      all(w in text for w in ('Apr 21 – Dec 28', '252', 'days since the start', 'peak since Dec 19', '0.653%', 'of the work a block takes'))
                      and 'streak' not in text and 'days mining' not in text, text[:400])
                with pg.expect_download(timeout=10000) as dl:
                    card.locator('[data-yr-share]').click()
                d = dl.value
                path_ = d.path()
                size = os.path.getsize(path_) if path_ else 0
                with open(path_, 'rb') as fh:
                    head = fh.read(24)
                w, h = int.from_bytes(head[16:20], 'big'), int.from_bytes(head[20:24], 'big')
                check('  Share saves the picture (no share sheet here): a 1080×1350 PNG',
                      d.suggested_filename == 'lonestrike-2026.png' and head[:8] == b'\x89PNG\r\n\x1a\n' and (w, h) == (1080, 1350) and size > 20000,
                      (d.suggested_filename, w, h, size))
                # Settings → Themes → Holidays · Decorations
                pg.locator('button', has_text='⚙').first.click()
                pg.locator('button', has_text=re.compile(r'^\s*themes\s*$', re.I)).first.click()
                lv = pg.locator('[data-holiday-decor-level] button')
                lv.first.wait_for()
                check('Settings → Themes: four decoration levels, the full show on',
                      lv.count() == 4 and lv.nth(0).get_attribute('aria-pressed') == 'true', lv.count())
                with new_look(pg):
                    lv.filter(has_text='Off').first.click()
                pg.get_by_text('Stratum Connection').first.wait_for()
                pg.wait_for_timeout(600)
                check('Decorations Off: the colours stay, the decorations go',
                      theme() == 'christmas' and pg.locator('#ss-holiday-decor').count() == 0, theme())
                pg.locator('button', has_text='⚙').first.click()
                pg.locator('button', has_text=re.compile(r'^\s*themes\s*$', re.I)).first.click()
                with new_look(pg):
                    pg.locator('[data-holiday-decor-level] button', has_text='Lights only').first.click()
                pg.get_by_text('Stratum Connection').first.wait_for()
                pg.wait_for_timeout(1200)
                check('Lights only: the decorations are back, saved',
                      pg.locator('#ss-holiday-decor').count() == 1 and pg.evaluate("localStorage.getItem('ss_holiday_decor_v1')") == 'lights')
                # which holidays
                pg.locator('button', has_text='⚙').first.click()
                pg.locator('button', has_text=re.compile(r'^\s*themes\s*$', re.I)).first.click()
                chips = pg.locator('[data-holiday-choices] button')
                chips.first.wait_for()
                names = [t.strip() for t in chips.all_text_contents()]
                check('the holidays the United States has, the summer surprises last',
                      any('Christmas' in n for n in names) and any('Thanksgiving' in n for n in names)
                      and not any('Diwali' in n for n in names) and 'Summer surprises' in names[-1], names)
                with new_look(pg):
                    chips.filter(has_text='Christmas').first.click()
                pg.get_by_text('Stratum Connection').first.wait_for()
                check('Christmas turned off: December shows Classic', theme() == 'classic', theme())
                check('  and is kept off', pg.evaluate("localStorage.getItem('ss_holiday_off_v1')") == '["christmas"]')
            finally:
                hctx.close()
                API['/api/state'] = saved
        print('Holidays, next level')
        run(holidays_next)

        def paintings():
            now = int(time.time() * 1000)
            addr = 'bc1qexampleexampleexampleexampleexample0'

            def worker(name, hr, kind=None, vendor=None, model=None, off=False):
                return {'name': f'{addr}.{name}', 'status': 'offline' if off else 'online', 'hashrate': 0 if off else hr, 'shares': 900,
                        'rejected': 0, 'acceptRate': 0.9987, 'lastSeen': now - (3600000 if off else 4000), 'bestshare': 4.1e9,
                        'minerType': kind, 'minerVendor': vendor, 'minerIcon': '▪', 'statusHistory': [],
                        'live': {'model': model, 'tempC': 61, 'fanRpm': 4200, 'firmwareVersion': 'v2.13.1'} if model else {}}
            crew = [worker('braiins', 10.2e15, 'Braiins Rental', 'Rented'), worker('S19XP', 141e12, 'Antminer S19 XP', 'Bitmain', 'Antminer S19 XP'),
                    worker('white1', 4.8e12, model='NerdQAxe++'), worker('garage', 1e12, off=True)]
            want = {'braiins': 'rack', 'S19XP': 's19', 'white1': 'nerdqaxe', 'garage': 'crate'}
            t = now // 1000
            peer = {'version': '3.9.32', 'updated_at': t - 40, 'lastSeen': t - 40, 'blocks': 0, 'bd': None, 'os': 'umbrel'}
            peers = [{**peer, 'pubkey': 'a' * 64, 'hashrate': 61e12, 'workers': 4, 'loc': [30, -97], 'firstSeen': t - 220 * 86400},
                     {**peer, 'pubkey': 'b' * 64, 'hashrate': 6e12, 'workers': 0, 'loc': [35, 139], 'firstSeen': t - 40 * 86400},
                     {**peer, 'pubkey': 'c' * 64, 'hashrate': 1.2e12, 'workers': 1, 'loc': None, 'firstSeen': t - 3 * 86400}]
            net = {'enabled': True, 'pools': 3, 'hashrate': 68.2e12, 'workers': 5, 'blocks': 0, 'versions': {'3.9.32': 3}, 'relayStatus': {},
                   'relaysConnected': 3, 'health': {'status': 'live', 'relaysConfigured': 3, 'relaysConnected': 3}, 'peers': peers, 'benchmarks': []}
            review = {'year': 2026, 'from': '2026-01-04', 'to': '2026-12-28', 'daysMined': 338, 'avgHashrate': 1.38e14,
                      'peakHashrate': 1.52e16, 'hashes': 4.07e21, 'bestShare': 4.87e11, 'streak': 338, 'blocks': 12, 'miners': 128}
            API['/api/state'] = {'status': 'running', 'network': {'height': 979726, 'difficulty': 1.4509e14}, 'workers': crew,
                                 'networkStats': net, 'yearReview': review}
            API['/api/network-stats'] = net
            came = "(k) => { const l = [...document.querySelectorAll(k)].filter((i) => i.offsetParent); return l.length > 0 && l.every((i) => i.complete && i.naturalWidth > 0); }"
            ctx2 = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
            ctx2.add_init_script(INIT + "localStorage.setItem('ss_pulse_onboard_seen_v1','1');")
            ctx2.route('**/api/**', route)
            ctx2.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())
            pg = ctx2.new_page()
            pg.on('pageerror', lambda e: errors.append(str(e)[:160]))
            try:
                pg.goto(f'http://{HOST}:{port}/')
                pg.locator('[data-miner-art]').first.wait_for(state='attached')
                got = pg.evaluate("(n) => Object.fromEntries(n.map((k) => { const row = [...document.querySelectorAll('[data-miner-art]')].find((i) => i.parentElement.textContent.includes(k)); return [k, row && row.dataset.minerArt]; }))", list(want))
                check('The Crew: every miner with its own picture', got == want, got)
                pg.locator('[data-miner-art=s19]').first.scroll_into_view_if_needed()
                pg.wait_for_function(came, arg='[data-miner-art]', timeout=10000)
                check('  and they load', True)
                dim = pg.evaluate("() => [...document.querySelectorAll('[data-miner-art]')].map((i) => [i.dataset.minerArt, /grayscale/.test(getComputedStyle(i).filter)])")
                check('  the one that is offline without its colours', all(g == (k == 'crate') for k, g in dim), dim)
                pg.locator('[data-miner-art=s19]').first.click()
                big = pg.wait_for_function("() => { const i = [...document.querySelectorAll('[data-miner-art=s19]')].find((e) => e.getBoundingClientRect().width >= 50); return i && i.complete && i.naturalWidth > 0; }", timeout=8000)
                check('  and larger in its details', bool(big))

                # Pulse: a striker's badges
                pg.goto(f'http://{HOST}:{port}/')
                pg.locator('.ls-pulse-badge').first.wait_for()
                pg.get_by_text(re.compile('tap to see strikers', re.I)).first.click()
                pg.locator('[data-badge]').first.wait_for()
                pg.wait_for_function(came, arg='[data-badge]', timeout=10000)
                rows = pg.evaluate("() => [...document.querySelectorAll('[data-badge]')].map((i) => i.dataset.badge)")
                check("Pulse: the strikers' badges are pictures, and load", sorted(rows) == ['GHOST', 'GLOBETROTTER', 'NEW', 'OG', 'WHALE'], rows)
                pg.locator('[data-badge=WHALE]').first.click()
                pg.get_by_text('Top 10% network hashrate').first.wait_for()
                title = pg.evaluate("() => { const h = [...document.querySelectorAll('span')].filter((e) => /^STRIKER \\d\\d$/.test(e.textContent.trim())); const row = [...document.querySelectorAll('[data-badge=WHALE]')][0].closest('div').textContent; return [h[h.length - 1].textContent.trim(), row]; }")
                check('  one tapped keeps its number in its details', title[0] in title[1], title)

                # Year in Review
                ctx3 = browser.new_context(viewport={'width': 390, 'height': 844})
                ctx3.add_init_script(INIT + "localStorage.setItem('ss_theme_v1','holidays');localStorage.setItem('ss_performance_mode_v1','true');")
                ctx3.route('**/api/**', route)
                ctx3.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())
                yr = ctx3.new_page()
                yr.on('pageerror', lambda e: errors.append(str(e)[:160]))
                yr.clock.install(time=datetime.datetime(2026, 12, 28, 12, 0, 0))
                yr.clock.resume()
                yr.goto(f'http://{HOST}:{port}/')
                look = """async () => {
                    const card = [...document.querySelectorAll('[data-year-review]')].find((e) => e.getBoundingClientRect().width > 50);
                    const url = getComputedStyle(card.querySelector('.yr-art')).backgroundImage.match(/url\\("?([^")]+)/)[1];
                    const r = await fetch(url), i = new Image(); i.src = url; await i.decode();
                    const words = [...card.querySelectorAll('.yr-title,.yr-range,.yr-year,.yr-v,.yr-l,.yr-share')].filter((e) => e.offsetParent && e.textContent.trim()).map((e) => {
                        const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(), v = e.getBoundingClientRect(), hid = getComputedStyle(e).overflow === 'hidden';
                        const top = hid ? Math.max(b.top, v.top) : b.top, bottom = hid ? Math.min(b.bottom, v.bottom) : b.bottom, k = (bottom - top) * 0.2;
                        return { t: e.textContent.slice(0, 30), l: Math.max(b.left, hid ? v.left : b.left), r: Math.min(b.right, hid ? v.right : b.right), a: top + k, z: bottom - k, cut: e.className === 'yr-v' && e.scrollWidth > e.clientWidth + 1 }; });
                    const C = card.getBoundingClientRect(), bad = [];
                    for (const w of words) { if (w.cut) bad.push(w.t + ' is cut'); if (w.l < C.left || w.r > C.right || w.a < C.top || w.z > C.bottom) bad.push(w.t + ' leaves the card'); }
                    words.forEach((a, n) => words.slice(n + 1).forEach((b) => { if (a.l < b.r - 1 && b.l < a.r - 1 && a.a < b.z && b.a < a.z) bad.push(a.t + ' over ' + b.t); }));
                    return { file: url.replace(/.*\\/year\\/|\\?.*/g, ''), status: r.status, type: r.headers.get('content-type'), w: i.naturalWidth, n: words.length, bad };
                }"""
                # 3.9.55: a painting of its own while the look is Christmas, and the other from New Year's look on
                for day, more in ((datetime.datetime(2026, 12, 28, 12, 0, 0), '-christmas'), (datetime.datetime(2027, 1, 2, 12, 0, 0), '')):
                    if not more:
                        yr.clock.set_fixed_time(day)
                        yr.reload()
                    for (w, h), file in (((390, 844), 'tall'), ((320, 568), 'tall'), ((768, 1024), 'tall'), ((1440, 900), 'wide'), ((1280, 640), 'wide'), ((844, 390), 'wide')):
                        yr.set_viewport_size({'width': w, 'height': h})
                        yr.locator('[data-year-review]').first.wait_for(state='attached', timeout=15000)
                        yr.wait_for_timeout(700)
                        d = yr.evaluate(look)
                        check(f'Year in Review at {w}×{h}: over the {file}{more} painting, every number clear of the others',
                              d['file'] == f'{file}{more}.webp' and d['status'] == 200 and d['w'] > 700 and d['n'] >= 18 and not d['bad'], d)
                yr.clock.set_fixed_time(datetime.datetime(2026, 12, 28, 12, 0, 0))
                yr.clock.resume()
                yr.reload()

                # a desktop: the crew's tiles and the fleet's table
                yr.set_viewport_size({'width': 1440, 'height': 900})
                yr.locator('.ssdesk .miner [data-miner-art]').first.wait_for()
                yr.wait_for_function(came, arg='.ssdesk .miner [data-miner-art]', timeout=10000)
                for w, h in ((1440, 900), (1280, 720), (1024, 768)):
                    yr.set_viewport_size({'width': w, 'height': h})
                    yr.wait_for_timeout(500)
                    cut = yr.evaluate("() => [...document.querySelectorAll('.ssdesk .miner .tele b')].filter((b) => b.offsetParent && b.parentElement.scrollWidth > b.parentElement.clientWidth + 1).map((b) => b.textContent)")
                    n = yr.locator('.ssdesk .miner [data-miner-art]').count()
                    check(f'a desktop of {w}×{h}: a picture in every tile, the numbers beside it whole', n == 4 and not cut, (n, cut))
                ctx3.close()
            finally:
                ctx2.close()
                API['/api/state'] = {'status': 'running'}
                API.pop('/api/network-stats', None)
        print("Gavin's paintings")
        run(paintings)

        def device_api():
            POSTS.clear()
            asked = []

            def on_dialog(d):
                asked.append(d.message)
                d.accept()
            page.on('dialog', on_dialog)
            page.goto(f'http://{HOST}:{port}/')
            page.get_by_text('Stratum Connection').first.wait_for()
            page.locator('button', has_text='⚙').first.click()
            page.locator('button', has_text=re.compile(r'^\s*privacy\s*$', re.I)).first.click()
            box = page.locator('.ls-device-api')
            box.locator('.ls-device-on').wait_for()   # once it has asked the API
            check('Settings → Privacy has the Device API, off until turned on',
                  box.locator('.ls-device-on').count() == 1 and box.locator('.ls-device-url').count() == 0)
            box.locator('.ls-device-on').click()
            url = box.locator('.ls-device-url')
            url.wait_for()
            want = f'http://{HOST}:{port}/api/device?key={"d1" * 32}'
            check('Turn on shows the device URL with its key', url.text_content() == want, url.text_content())
            box.locator('.ls-device-copy').click()
            check('COPY copies the whole URL', clipboard() == want, clipboard())
            box.locator('.ls-device-new').click()
            page.wait_for_function("document.querySelector('.ls-device-url') && document.querySelector('.ls-device-url').textContent.includes('d2d2')")
            check('New key asks first, then shows the new URL', len(asked) == 1 and 'old one stop' in asked[0]
                  and url.text_content().endswith('d2' * 32), (asked, url.text_content()))
            box.locator('.ls-device-off').click()
            box.locator('.ls-device-on').wait_for()
            check('Turn off asks first, and the URL is gone', len(asked) == 2 and box.locator('.ls-device-url').count() == 0, asked)
            check('each step told the API', [b['op'] for _, b in POSTS] == ['create', 'regenerate', 'off'], POSTS)
            page.remove_listener('dialog', on_dialog)
        print('the device API')
        run(device_api)

        def footer():
            want = 'v' + json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..',
                                                     'danhaus93-solostrike', 'ui', 'package.json')))['version']
            page.goto(f'http://{HOST}:{port}/')
            page.locator('footer .ls-footer-version').wait_for()
            for width in (390, 320):
                page.set_viewport_size({'width': width, 'height': 844})
                page.wait_for_timeout(300)
                m = page.evaluate("""() => { const f = document.querySelector('footer'), v = f.querySelector('.ls-footer-version');
                  return { text: v.textContent, clipped: v.scrollWidth > v.clientWidth + 0.5,
                           inside: v.getBoundingClientRect().right <= f.getBoundingClientRect().right,
                           spill: f.scrollWidth - f.clientWidth, all: f.textContent }; }""")
                check(f'at {width} px the footer shows the whole version ({want})', m['text'] == want and not m['clipped'] and m['inside'], m)
                check(f'  without "LoneStrike", and nothing spills off the edge', 'lonestrike' not in m['all'].lower() and m['spill'] <= 0, m)
            page.set_viewport_size({'width': 390, 'height': 844})
        print('the footer')
        run(footer)

        def startos_host():
            # 3.9.4: on StartOS the API passes the server's own name, and the
            # dashboard uses it wherever Umbrel's default is umbrel.local.
            API['/api/ports'] = dict(PORTS, platform='startos', host='adjective-noun.local')
            try:
                open_card()
                box = page.locator('input[inputmode=url]').first
                check('StartOS: the host box suggests the server\'s own name',
                      (box.get_attribute('placeholder') or '').startswith('adjective-noun.local \u00b7'), box.get_attribute('placeholder'))
                page.wait_for_timeout(2200)  # any earlier COPIED flash is over
                chip('32227').click()
                check('  and tapping a port copies that name, not umbrel.local',
                      clipboard() == f'stratum2+tcp://adjective-noun.local:32227/{KEY}', clipboard())
                check('  umbrel.local shows nowhere on the page', 'umbrel.local' not in page.inner_text('body'))
            finally:
                API['/api/ports'] = PORTS
            open_card()
            box = page.locator('input[inputmode=url]').first
            check('Umbrel: the host box still suggests umbrel.local',
                  (box.get_attribute('placeholder') or '').startswith('umbrel.local \u00b7'), box.get_attribute('placeholder'))
        print('the stratum host on each OS')
        run(startos_host)

        def pairing():
            # 3.9.4: a browser without the key is asked for the password, and the
            # screen names where that password is on each OS.
            cases = (('umbrel', 'umbrelOS shows it as the Default password', 'App password',
                      'Use the one umbrelOS shows for LoneStrike', 'Dashboard Password'),
                     ('startos', 'run the Dashboard Password action', 'Dashboard password',
                      "Run LoneStrike's Dashboard Password action in StartOS", 'umbrelOS'))
            for platform, step, placeholder, wrong, absent in cases:
                pctx = browser.new_context(viewport={'width': 390, 'height': 844})
                pctx.add_init_script("localStorage.setItem('ss_wizard_completed_v1','true');"
                                     "localStorage.setItem('ss_lang_v1','en');")
                ports = PORTS if platform == 'umbrel' else dict(PORTS, platform=platform)

                def replier(ports, platform):
                    # Playwright calls a handler with (route, request), so the
                    # case's values come from this closure, not defaults.
                    replies = {'/api/auth/claim': (403, {'error': 'use-app-password'}),
                               '/api/auth/login': (401, {'error': 'bad-password'}),
                               '/api/auth/mode': (200, {'mode': 'password', 'platform': platform}),
                               '/api/ports': (200, ports)}

                    def handle(r, _request):
                        path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
                        code, body = replies.get(path, (401, {'error': 'unauthorized'}))
                        r.fulfill(status=code, content_type='application/json', body=json.dumps(body))
                    return handle
                pctx.route('**/api/**', replier(ports, platform))
                pctx.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())
                pg = pctx.new_page()
                pg.on('pageerror', lambda e: errors.append(str(e)[:160]))
                pg.goto(f'http://{HOST}:{port}/')
                box = pg.locator('input[type=password]')
                box.wait_for()
                text = pg.inner_text('body')
                check(f'{platform}: the pairing screen says where the password is', step in text and absent not in text, text[:500])
                check(f'  and the box asks for the {placeholder.lower()}', box.get_attribute('placeholder') == placeholder + '\u2026',
                      box.get_attribute('placeholder'))
                box.fill('not-the-password')
                box.press('Enter')
                pg.get_by_text(wrong).wait_for()
                check(f'  a wrong password points to the same place', absent not in pg.inner_text('body'))
                pctx.close()
        print('the pairing screen on each OS')
        run(pairing)

        check('no page errors', not errors, errors)
        browser.close()
    srv.shutdown()
    print(f'\n{"FAILED: " + ", ".join(failures) if failures else "all checks passed"}')
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
