#!/usr/bin/env python3
"""The card for a hashrate rental, in a real browser: LoneStrike's (3.9.32) and LoneStrike
Cash's (3.9.31). Both have Break the Block (3.9.55), and other pictures in some of their
themes (--look). The dashboard built once, against a stand-in API, in Chrome.

    python3 tests/ui/test_rental_card_browser.py --card mine --dist /tmp/ls-ui-dist [--chrome PATH]
    python3 tests/ui/test_rental_card_browser.py --card vault --dist /tmp/ls-ui-dist --webkit      (Safari's engine: an iPhone's)

What it checks:
  - with no rental there is no such card; with one it comes first on a phone
    and takes Strike Velocity's place on a wide screen; when the rental ends it
    goes. Each app has its own card and never the other's
  - it fits: on phones (tall, and in a browser whose bars take a third of the
    screen), on their side, on tablets and from small laptops to 4K, nothing
    scrolls, runs out of the card, is cut off or lies over something else, and
    the picture is drawn in its place
  - the same in every language, at phone and at wide size
  - a new share moves the picture; one that gets further than any before says so
    in the numbers
  - a block: the full-screen celebration first, the card's own once that is
    closed, the numbers stay the finished round's until it is over, and then the
    next round starts with the block counted
  - the same with Static Mode on, with nothing moving
  - with two rentals, one tap goes to the other and it stays on it
  - the Stratum card says how to name a rental, and which card that opens
  - Settings' preview: the card over a made-up rental, for a minute, with a
    block in it; then the dashboard is as it was
  - the block on the holidays: in their colors, and bats and spiders at Halloween, as
    the decorations are set. The Iron Mole (Steampunk) digs while shares come in, and stops when they do
"""
import argparse
import functools
import http.server
import json
import math
import os
import random
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

HOST = 'rental.lonestrike.test'
# The two cards. x: how its elements' names begin; steps: how far a rental gets
# (locks, layers); fall: how long a block's own show takes, at least and at most;
# parties: the full-screen celebration's element
CARDS = {
    'vault': {'x': 'vc', 'coin': 'bch', 'unit': 'BCH', 'title': 'Break the Block', 'addr': 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt',
              'net': 559.11e9, 'price': 184.01, 'pays': 3.1312, 'top': (41.2e9, 18.9e9, 12.0e9), 'steps': 5, 'best': 'Best try', 'party': '.lscc', 'fall': (8.5, 13),
              'low': (8.8e8, 1.1e8), 'low_at': 2, 'far': 7.1e10, 'far_at': 4, 'far_says': '71.0G', 'modes': {'phone': 'short', 'tablet': 'short'}, 'preview': (3, 4)},
    'mine': {'x': 'mc', 'coin': 'btc', 'unit': 'BTC', 'title': 'Break the Block', 'addr': 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq',
             'net': 134.68e12, 'price': 46700.0, 'pays': 3.1584, 'top': (48.7e9, 21.3e9, 14.8e9), 'steps': 7, 'best': 'Best share', 'party': '.ls-bfm', 'fall': (8.3, 13),
             'low': (8.8e8, 1.1e8), 'low_at': 1, 'far': 1.92e12, 'far_at': 5, 'far_says': '1.92T', 'modes': {'phone': 'tall', 'tablet': 'side'}, 'preview': (3, 5)},
}
# LoneStrike Cash's looks have a scene and a name of their own (components/looks/rental/). Its green one has Break the
# Block, and so have all of LoneStrike's themes but Steampunk (components/block/scene.js, 3.9.55). Found, that block breaks
# over the whole screen, so on the card it only stands open for a moment: how long, at least and at most
BRIEF = (2, 8)
OWN = {'steampunk': 'Make It Rain', 'greenback': 'Tip the Scales', 'vault': 'Crack the Vault', 'roll': 'Royal Flush', 'jade': 'Break the Seals'}
# what sits in the corners of their frames: how far its middle is in from the corner, and how far it reaches
CORNERS = {'greenback': (15.5, 15.5), 'vault': (0, 33.5), 'roll': (0, 31), 'jade': (0, 29)}
C = ADDR = NET = None                       # the one this run is about: main() picks it
LANGS = ['en', 'es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'it', 'ko', 'id', 'vi', 'tr', 'th', 'pl', 'nl', 'uk']
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        failures.append(name)


def rental(since, name='braiins', kind='braiins', proto='sv2', hr=10.2e15, top=None, n=400,
           vault_secs=None, blocks=0, extra=(), quiet=0):
    """One entry of the API's state.rentals (api/src/rentals.js)."""
    top = C['top'] if top is None else top
    now, g = int(time.time() * 1000), random.Random(11)
    secs = (now - since) / 1000
    vs = secs if vault_secs is None else vault_secs
    tries = [[n - 40 + i, round(9.3e6 / max(g.random(), 1e-2))] for i in range(40)]
    tries += [[n + 1 + i, d] for i, d in enumerate(extra)]
    deep = {}
    for d in [t[1] for t in tries] + list(top):
        k = int(math.floor(math.log10(d) + 1e-9))
        deep[k] = deep.get(k, 0) + 1
    return {'name': f'{ADDR}.{name}', 'kind': kind, 'proto': proto, 'since': since, 'last': now - 1000 - quiet,
            'hashrate': hr, 'average': hr * 0.99, 'accepted': int(secs / 4.64), 'rejected': 4,
            'work': hr * secs / 4294967296, 'share': 0.986,
            'vault': {'since': now - int(vs * 1000), 'work': hr * vs / 4294967296, 'top': list(top), 'deep': deep},
            'blocks': [{'height': 982640 + i, 'ts': now - 3000, 'amount': C['pays']} for i in range(blocks)], 'tries': tries}


def state(rentals, blocks=()):
    now = int(time.time() * 1000)
    rigs = [('nerdqaxe', 4.8e12), ('bitaxe', 1.21e12)] + [(r['name'].split('.')[1], r['hashrate']) for r in rentals]
    workers = [{'name': f'{ADDR}.{n}', 'status': 'online', 'hashrate': hr, 'hashrate5m': hr, 'hashrate1h': hr, 'shares': 1000,
                'rejected': 0, 'lastSeen': now - 2000, 'bestshare': 2.4e8, 'minerType': 'NerdQAxe++'} for n, hr in rigs]
    total = sum(w['hashrate'] for w in workers)
    hist = [{'ts': now - (90 - i) * 60000, 'hr': total * (1 + 0.03 * math.sin(i / 5))} for i in range(90)]
    return {'status': 'running', 'payoutAddress': ADDR, 'network': {'height': 982640, 'difficulty': NET, 'hashrate': 4.2e18},
            'prices': {'USD': C['price']}, 'netBlocks': [], 'blocks': list(blocks), 'workers': workers, 'rentals': rentals,
            'hashrate': {'current': total, 'peak': total, 'history': hist}, 'zmq': {'enabled': True, 'connected': True},
            'bestshare': C['top'][0], 'blockReward': {'totalBtc': C['pays']},
            'shares': {'accepted': 3000, 'acceptedCount': 3000, 'rejected': 2, 'rejectedCount': 2, 'sps1m': 0.42,
                       'spsHistory': [{'ts': now - (59 - i) * 60000, 'sps': 0.42} for i in range(60)]}}


# Every word on the card: where it is, what it lies over, what is cut off; and
# whether the picture is drawn where its place is. XX is the card's prefix.
MEASURE = """() => {
  const card = document.querySelector('.XX'); if (!card) return null;
  const R = card.getBoundingClientRect(), slot = card.closest('.rent-slot, .ss-carousel > *');
  const words = [...card.querySelectorAll('.XX-lab,.XX-val,.XX-big,.XX-sub,.XX-title,.XX-chip')].filter((e) => e.offsetParent && e.textContent.trim()).map((e) => {
    const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(), k = (b.bottom - b.top) * 0.22;
    return {t: e.textContent.slice(0, 24), l: b.left, r: b.right, tp: b.top + k, b: b.bottom - k, end: b.bottom, cut: e.scrollWidth > e.clientWidth + 1};
  });
  const out = words.filter((w) => w.l < R.left + 3 || w.r > R.right - 3 || w.end > R.bottom - 2 || w.tp < R.top).map((w) => w.t);
  const over = [];
  words.forEach((a, i) => words.slice(i + 1).forEach((b) => { if (a.l < b.r - 1 && b.l < a.r - 1 && a.tp < b.b && b.tp < a.b) over.push(a.t + ' / ' + b.t); }));
  // the foot's two ends stay clear of what sits in the corners, by four pixels (3.9.53: "worker" ran into Greenback's rosette)
  const k0 = R.width / card.offsetWidth, CN = CORNER, [CC, CR] = CN.map((v) => v * k0), near = [];      // (3.9.54: a page can be shown smaller as a whole)
  if (CR) for (const e of card.querySelectorAll('.XX-foot > *')) { if (!e.offsetParent || !e.textContent.trim()) continue; const g = document.createRange(); g.selectNodeContents(e); const b = g.getBoundingClientRect(), k = (b.bottom - b.top) * .2;
    for (const cx of [R.left + CC, R.right - CC]) { const cy = R.bottom - CC, d = Math.hypot(Math.max(b.left - cx, 0, cx - b.right), Math.max(b.top + k - cy, 0, cy - b.bottom + k)); if (d < CR + 4 * k0) near.push(e.textContent.slice(0, 24) + ' is ' + (d - CR).toFixed(1) + ' from a corner'); } }
  const cv = card.querySelector('canvas'), x = cv.getContext('2d'), q = cv.getBoundingClientRect();
  const at = (fx, fy) => { const d = x.getImageData(Math.round(cv.width * fx), Math.round(cv.height * fy), 1, 1).data; return d[0] + d[1] + d[2]; };
  let lit = 0; for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) if (at(i / 20, j / 20) > 260) lit++;
  return {card: [R.left, R.top, R.width, R.height], view: [innerWidth, innerHeight], scroll: slot ? slot.scrollHeight - slot.clientHeight : 0,
    inner: card.scrollHeight - card.clientHeight, canvas: [q.width, q.height], lit, out, over, cut: words.filter((w) => w.cut).map((w) => w.t), near,
    first: !!slot && (slot.classList.contains('rent-slot') || slot === slot.parentElement.firstElementChild),
    mode: getComputedStyle(card.querySelector('.XX-scene')).getPropertyValue('--XX-mode').trim()};
}"""

# the picture is on its canvas: a wall alone, a bare sky, or nothing yet, has little light in it
DRAWN = """() => { const cv = document.querySelector('.XX canvas'); if (!cv || cv.width < 40) return false; const x = cv.getContext('2d'); let n = 0;
  for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { const d = x.getImageData(Math.round(cv.width * i / 20), Math.round(cv.height * j / 20), 1, 1).data; if (d[0] + d[1] + d[2] > 260) n++; }
  return n >= LEAST; }"""

# How hard a block is: written in the picture, where that has labels, or among the numbers. SAID notes
# every word a scene writes on the card's own canvas, and where; NEEDS says what of it is the block's.
SAID = """(() => { const P = CanvasRenderingContext2D.prototype, F = P.fillText, said = window.__said = new Map();
  P.fillText = function (w, x, y, ...m) { const cv = this.canvas; if (cv.isConnected && cv.closest('.mc,.vc')) { const q = this.getTransform(); said.set(String(w), {x: q.a * x + q.c * y + q.e, y: q.b * x + q.d * y + q.f, k: Math.hypot(q.a, q.b), font: this.font, h: parseFloat(this.font.match(/([0-9.]+)px/)[1])}); } return F.call(this, w, x, y, ...m); }; })()"""
NEEDS = """() => {
  const card = document.querySelector('.XX'), cv = card.querySelector('canvas'), r = cv.getBoundingClientRect(), s = r.width / cv.width, C = card.getBoundingClientRect(), said = window.__said;
  const pen = document.createElement('canvas').getContext('2d'), wide = (w, o) => { pen.font = o.font; return pen.measureText(w).width * o.k * s; };
  const cell = card.querySelector('.XX-need'), shown = !!cell && !!cell.offsetParent, out = {said: [...said.keys()], cell: shown ? cell.querySelector('.XX-lab').textContent + ' ' + cell.querySelector('.XX-val').textContent : null, over: []};
  // Strike Gold's and the Iron Mole's plate: the word and the number beside each other, over none of the card's words, and inside the card
  const num = [...said.keys()].find((w) => /^134[.]7 T$/.test(w)), word = [...said.keys()].find((w) => w === 'WORD');
  if (num && word) {
    const a = said.get(word), b = said.get(num), half = b.h * 0.78 * b.k * s, q = {l: r.left + a.x * s - 9 * a.k * s, r: r.left + b.x * s + wide(num, b) + 9 * b.k * s, t: r.top + b.y * s - half, b: r.top + b.y * s + half}; out.plate = [q.l, q.t, q.r, q.b].map(Math.round);
    if (Math.abs(a.y - b.y) > 1) out.over.push('not on one line'); if (a.x * s + wide(word, a) > b.x * s) out.over.push('the word runs into the number'); if (q.l < C.left || q.r > C.right || q.t < C.top || q.b > C.bottom) out.over.push('outside the card');
    for (const e of card.querySelectorAll('.XX-lab,.XX-val,.XX-big,.XX-sub,.XX-title,.XX-chip')) { if (!e.offsetParent || !e.textContent.trim()) continue; const g = document.createRange(); g.selectNodeContents(e); const w = g.getBoundingClientRect(), k = (w.bottom - w.top) * 0.18; if (w.left < q.r && w.right > q.l && w.top + k < q.b && w.bottom - k > q.t) out.over.push(e.textContent.slice(0, 24)); }
    const sign = [...said.keys()].find((w) => /to go$/.test(w)); if (sign) { const o = said.get(sign), low = r.top + o.y * s + o.h * 0.62 * o.k * s; out.sign = Math.round(low); if (low > q.t + 0.5 && r.left + o.x * s < q.r) out.over.push('the sign at the drill'); }
  }
  // Break the Block's: one line, its middle where it is written
  const one = [...said.keys()].find((w) => /^WORD (134[.]7 T|559 G)$/.test(w)); if (one) {
    const o = said.get(one), half = wide(one, o) / 2 + 5 * o.k * s, q = {l: r.left + o.x * s - half, r: r.left + o.x * s + half, t: r.top + o.y * s - o.h * 0.72 * o.k * s, b: r.top + o.y * s + o.h * 0.62 * o.k * s}; out.plate = [q.l, q.t, q.r, q.b].map(Math.round);
    if (q.l < C.left || q.r > C.right || q.t < C.top || q.b > C.bottom) out.over.push('outside the card');
    for (const e of card.querySelectorAll('.XX-lab,.XX-val,.XX-big,.XX-sub,.XX-title,.XX-chip')) { if (!e.offsetParent || !e.textContent.trim()) continue; const g = document.createRange(); g.selectNodeContents(e); const w = g.getBoundingClientRect(), k = (w.bottom - w.top) * 0.18; if (w.left < q.r && w.right > q.l && w.top + k < q.b && w.bottom - k > q.t) out.over.push(e.textContent.slice(0, 24)); }
  }
  return out;
}"""

NUMBERS = """() => {
  const seen = (e) => [...e.childNodes].map((n) => (n.nodeType === 3 ? n.data : getComputedStyle(n).display === 'none' ? '' : seen(n))).join('');
  const card = document.querySelector('.XX'), big = [...card.querySelectorAll('.XX-big')].map((e) => e.textContent);
  const cells = Object.fromEntries([...card.querySelectorAll('.XX-cell')].map((c) => [c.querySelector('.XX-lab').textContent, c.querySelector('.XX-val').textContent]));
  return {steps: big[0], found: big[1], chip: seen(card.querySelector('.XX-chip')), cells, won: card.querySelectorAll('.XX-num .XX-sub')[1].textContent, celebration: !!document.querySelector('PARTY')};
}"""

PICTURE = """() => { const c = document.querySelector('.XX canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 404) h = (h * 31 + d[i] + d[i + 1] * 3) | 0; return h; }"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--only', default='', help='run only the parts with one of these in their name (a|b)')
    ap.add_argument('--shots', default='', help='a folder for pictures of what it saw')
    ap.add_argument('--card', choices=sorted(CARDS), required=True)
    ap.add_argument('--look', default='', help="one of LoneStrike Cash's looks (greenback, vault, roll, jade, steampunk): its own scene, in its frame; for LoneStrike's card, steampunk, a color theme (galaxy) or a holiday's (christmas)")
    args = ap.parse_args()
    global C, ADDR, NET, MEASURE, DRAWN, NUMBERS, PICTURE, NEEDS
    C = dict(CARDS[args.card])
    if args.look:
        C['title'] = OWN[args.look] if args.card == 'vault' else 'The Iron Mole' if args.look == 'steampunk' else 'Break the Block'
    ADDR, NET, X, mine = C['addr'], C['net'], C['x'], args.card == 'mine'
    block = args.look != 'steampunk' if mine else not args.look      # Break the Block
    if block:
        C['fall'] = BRIEF
    alive = args.look == 'halloween' if mine else args.look in ('steampunk', 'greenback')      # the bats; its storm turns all the time; the scales sway, and what is too weak to be a share clinks off
    least = 5 if args.look or block else 8           # points of light that make a picture; in a look's frame there is less room for one, and more bare ground beside it
    MEASURE, DRAWN, NUMBERS, PICTURE, NEEDS = (q.replace('XX', X).replace('PARTY', C['party']).replace('LEAST', str(least)).replace('CORNER;', f'{list(CORNERS.get(args.look, (0, 0)))};').replace('= CORNER,', f'= {list(CORNERS.get(args.look, (0, 0)))},') for q in (MEASURE, DRAWN, NUMBERS, PICTURE, NEEDS))
    of = lambda n: f"{n} of {C['steps']}"

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{"127.0.0.1" if args.webkit else HOST}:{port}/'
    engine = 'webkit' if args.webkit else 'chrome'
    if args.shots:
        os.makedirs(args.shots, exist_ok=True)

    with sync_playwright() as p:
        browser = p.webkit.launch() if args.webkit else p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking',
            '--disable-component-update', '--disable-sync', '--no-first-run'])

        def shot(page, name):
            if args.shots:
                page.screenshot(path=os.path.join(args.shots, f'{args.card}-{engine}-{name}.png'))

        def open_app(w, h, st, coin=None, lang='en', settings='', wait=f'.{X}-cells', motion=None):
            coin = coin or C['coin']
            if args.look:
                settings = f"localStorage.setItem('ss_theme_v1','{args.look}');{settings}"
            box = {'st': st, 'socks': []}

            def api(r):
                path = r.request.url.split(f':{port}', 1)[-1].split('?')[0]
                body = {'/api/state': box['st'], '/api/config': {'payoutAddress': ADDR},
                        '/api/ports': {'main': '3335', 'sv2': '33335', 'sv2Pubkey': '9cnZKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKeyKey', 'platform': 'umbrel', 'coin': coin},
                        '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}}.get(path, {})
                r.fulfill(status=200, content_type='application/json', body=json.dumps(body))
            ctx = browser.new_context(viewport={'width': w, 'height': h}, reduced_motion=motion or 'no-preference',
                                      device_scale_factor=2 if args.shots and w < 1000 else 1)
            ctx.add_init_script(
                "localStorage.setItem('ss_wizard_completed_v1','true');localStorage.setItem('ss_api_key_v1','k');"
                "localStorage.setItem('ls_news_seen_v1','all');localStorage.setItem('ss_pulse_onboard_seen_v1','1');"
                f"localStorage.setItem('ss_lang_v1','{lang}');{settings}")
            ctx.add_init_script(SAID)
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
            ctx.route('**/api/**', api)
            ctx.route('https://**', lambda r: r.abort())
            page = ctx.new_page()
            page.errors = []
            page.on('pageerror', lambda e: page.errors.append(str(e)[:200]))

            def ws(sock):
                box['socks'].append(sock)
                sock.send(json.dumps({'type': 'STATE_UPDATE', 'data': box['st']}))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), ws)

            def push(new):
                box['st'] = new
                for s in box['socks']:
                    s.send(json.dumps({'type': 'STATE_UPDATE', 'data': new}))
            page.push = push
            page.goto(base)
            if wait:
                page.wait_for_selector(wait, state='attached', timeout=20000)
            page.drawn = None
            if wait == f'.{X}-cells':
                # how long the picture takes to be there once its card is (Safari's
                # engine draws it without a graphics card on GitHub's machines)
                t0 = time.time()
                try:
                    page.wait_for_function(DRAWN, timeout=10000, polling=100)
                    page.drawn = time.time() - t0
                except Exception:  # noqa: BLE001 -- said by the check that follows
                    pass
            page.wait_for_timeout(700)
            return ctx, page

        def settles(page, wide):
            # The card's left edge every 0.2 s, until it has been in view five times running. Safari
            # moves the row after it draws it, which on GitHub's machines can take it seconds.
            xs = []
            for _ in range(75):
                page.wait_for_timeout(200)
                b = page.evaluate(MEASURE)['card']
                xs.append(round(b[0]))
                if len(xs) > 7 and all(-1 <= x and x + b[2] <= wide + 1 for x in xs[-5:]):
                    break
            return xs

        def part(name):
            run = any(x in name for x in args.only.split('|'))
            if run:
                print(name)
            return run

        since = int(time.time() * 1000) - 22320000
        if args.webkit:
            # The first page of all on a fresh machine: Safari's engine loads its graphics and
            # fonts there, which holds the page up for 5 to 9 s without a graphics card, before
            # its card is seen or after it (3.9.48's tests: 9.05 s "after its card", twice; 0.15 s
            # for the same dashboard in the runs before). It says nothing about the card: not measured.
            ctx, page = open_app(390, 844, state([rental(since)]))
            ctx.close()

        if part('comes and goes'):
            ctx, page = open_app(390, 844, state([]), wait='.ss-carousel > *')
            check('no rental: no card', page.locator(f'.{X}').count() == 0)
            before = page.locator('.ss-carousel > *').count()
            page.push(state([rental(since)]))
            page.wait_for_selector(f'.{X}-cells', state='attached', timeout=8000)
            m = page.evaluate(MEASURE)
            check('a rental: the card is there, ahead of the others', m['first'] and page.locator('.ss-carousel > *').count() == before + 1, m['first'])
            xs = settles(page, 390)
            check('and in view, for someone on the first card, and it stays there', xs[-5:] == [10] * 5, xs)
            # 3.9.74: it stood on "Braiins · SV2" in the looks with a wide frame (Gavin's picture of his 9 PH/s, Jan 1)
            grips = page.evaluate("() => [...document.querySelectorAll('.ss-carousel > *')].map((e) => e.querySelectorAll('.ss-drag-handle').length)")
            check('always the first one, so without the sign to move it; the others have theirs', grips[0] == 0 and set(grips[1:]) == {1}, grips)
            page.push(state([]))
            page.wait_for_selector(f'.{X}', state='detached', timeout=8000)
            check('the rental ended: the card is gone, its place too', page.locator('.ss-carousel > *').count() == before)
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()
            # someone reading a later card is left there, and one who swipes on while the card comes in is not pulled back
            GO = "(i) => { const c = document.querySelector('.ss-carousel'); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); }"
            AT = "() => { const c = document.querySelector('.ss-carousel'), i = Math.round(c.scrollLeft / c.clientWidth); return [i, c.children[i].textContent.slice(0, 24)]; }"
            ctx, page = open_app(390, 844, state([]), wait='.ss-carousel > *')
            page.evaluate(GO, 2)
            page.wait_for_timeout(900)
            was = page.evaluate(AT)
            page.push(state([rental(since)]))
            page.wait_for_selector(f'.{X}-cells', state='attached', timeout=8000)
            page.wait_for_timeout(1500)
            now = page.evaluate(AT)
            check('someone reading the third card stays on it', was[0] == 2 and now == [3, was[1]], (was, now))
            ctx.close()
            ctx, page = open_app(390, 844, state([]), wait='.ss-carousel > *')
            page.push(state([rental(since)]))
            page.wait_for_selector(f'.{X}-cells', state='attached', timeout=8000)
            page.evaluate("() => { const e = new Event('touchstart', { bubbles: true }); document.querySelector('.ss-carousel').dispatchEvent(e); }")
            page.evaluate(GO, 2)
            page.wait_for_timeout(1500)
            check('a swipe while it comes in: not pulled back', page.evaluate(AT)[0] == 2, page.evaluate(AT))
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()
            ctx, page = open_app(390, 844, state([]), wait='.ss-carousel > *')
            page.evaluate(GO, 1)                             # on to the second card, and the rental comes in right then
            page.push(state([rental(since)]))
            page.wait_for_selector(f'.{X}-cells', state='attached', timeout=8000)
            page.wait_for_timeout(2500)
            check('just swiped to the second card: left on it', page.evaluate(AT)[0] == 2, page.evaluate(AT))
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()
            ctx, page = open_app(1440, 900, state([]), wait='.ssdesk')
            check('wide, no rental: Strike Velocity has its place', page.locator('.rent-slot').count() == 0 and page.locator(f'.{X}').count() == 0)
            page.push(state([rental(since)]))
            page.wait_for_selector(f'.rent-slot .{X}-cells', timeout=8000)
            check('wide, a rental: the card takes it', True)
            page.push(state([]))
            page.wait_for_selector(f'.{X}', state='detached', timeout=8000)
            check('wide, it ended: Strike Velocity is back', page.locator('.rent-slot').count() == 0)
            check('wide: no page errors', not page.errors, page.errors[:2])
            ctx.close()
            ctx, page = open_app(390, 844, state([rental(since)]), coin='bch' if mine else 'btc', wait='.ss-carousel > *')
            check('the other app has a card of its own, not this one', page.locator(f'.{X}').count() == 0 and page.locator('.vc' if mine else '.mc').count() == 1)
            check('there: no page errors', not page.errors, page.errors[:2])
            ctx.close()

        def fits(name, m, cut_ok=()):
            ok = m and m['scroll'] <= 1 and m['inner'] <= 1 and not m['out'] and not m['over'] and not m['near']
            check(f'{name}: fits, nothing over anything else', ok, m and {k: m[k] for k in ('scroll', 'inner', 'out', 'over', 'near', 'card')})
            cut = [c for c in (m['cut'] if m else []) if c not in cut_ok]
            check(f'{name}: nothing cut off', not cut, cut)
            check(f'{name}: the picture is drawn', m and m['lit'] >= least and m['canvas'][1] > 80, m and (m['lit'], m['canvas']))

        def takes(name, page, mode, word='BLOCK'):
            # what a block takes: in the picture, or, where that has no labels, among the numbers
            b = page.evaluate(NEEDS.replace('WORD', word))
            there = ' '.join(b['said'])
            inside = word in there and ('134.7 T' if mine else '559 G') in there
            cells = mode == 'strip' or (mode == 'short' and (block or bool(args.look))) or (mode == 'side' and block)
            if mine or args.look or block:
                check(f"{name}: how hard a block is, {'among the numbers' if cells else 'in the picture'}, once",
                      (b['cell'] == ('Block 134.7T' if mine else 'Block 559.1G')) == cells and inside != cells, (b['cell'], inside))
            else:
                check(f'{name}: how hard a block is, over the vault', inside and not b['cell'], (b['cell'], inside))
            if (mine or block) and not cells:
                check(f'{name}: its plate is over nothing else', bool(b.get('plate')) and not b['over'], (b.get('plate'), b['over']))

        if part('sizes'):
            times = []
            low, desk = ('side' if mine else 'short'), C['modes']['tablet']
            for (w, h, mode) in ((390, 844, 'tall'), (430, 932, 'tall'), (360, 740, 'tall'), (390, 664, C['modes']['phone']), (375, 600, C['modes']['phone']),
                                 (320, 568, low), (844, 390, 'strip'), (932, 430, 'strip'), (768, 1024, 'tall' if mine else desk), (820, 1180, 'tall' if mine else desk),
                                 (1024, 600, 'strip'), (1024, 768, desk), (1180, 820, desk), (1280, 640, 'wide'), (1280, 720, 'wide'),
                                 (1366, 768, 'wide'), (1440, 900, 'wide'), (1920, 1080, 'wide'), (2560, 1440, 'wide'), (3840, 2160, 'wide')):
                ctx, page = open_app(w, h, state([rental(since)]))
                m = page.evaluate(MEASURE)
                fits(f'{w}x{h}', m)
                check(f'{w}x{h}: laid out {mode}', m['mode'] == mode, m['mode'])
                takes(f'{w}x{h}', page, mode)
                check(f'{w}x{h}: the picture is there soon after its card', page.drawn is not None and page.drawn < (9 if args.webkit else 3), page.drawn)
                times.append((f'{w}x{h}', page.drawn and round(page.drawn, 2)))
                shot(page, f'{w}x{h}')
                check(f'{w}x{h}: no page errors', not page.errors, page.errors[:2])
                ctx.close()
            print(f'  seconds from the card to the picture in it, {engine}: {times}')
            if mine and not block:                           # a best share close to the block: its sign stays clear of the plate
                for (w, h) in ((390, 844), (375, 600), (320, 568), (1440, 900)):
                    ctx, page = open_app(w, h, state([rental(since, top=(120.4e12, 2.1e12, 4e11))]))
                    page.wait_for_timeout(500)
                    b = page.evaluate(NEEDS.replace('WORD', 'BLOCK'))
                    check(f'{w}x{h}: a share just short of a block: its sign and the block\'s plate stand apart', '1.1× to go' in b['said'] and b.get('sign') and not b['over'], (b.get('sign'), b.get('plate'), b['over']))
                    ctx.close()
            ctx, page = open_app(390, 844, state([rental(since)]), lang='es')
            takes('in Spanish', page, 'tall', 'BLOQUE')
            ctx.close()

        if part('languages'):
            # the longest numbers a rental can have: a long run on a fast one, with blocks
            big = rental(int(time.time() * 1000) - 9 * 86400000, name='nicehash', kind='nicehash', hr=123.4e15, blocks=2, vault_secs=98765)
            for lang in LANGS:
                for (w, h) in ((390, 844), (1440, 900)):
                    ctx, page = open_app(w, h, state([big]), lang=lang)
                    m = page.evaluate(MEASURE)
                    fits(f'{lang} {w}x{h}', m)
                    check(f'{lang} {w}x{h}: no page errors', not page.errors, page.errors[:2])
                    ctx.close()

        if part('shares'):
            ctx, page = open_app(390, 844, state([rental(since, top=C['low'])]))
            a = page.evaluate(NUMBERS)
            still = page.evaluate(PICTURE)
            page.wait_for_timeout(400)
            if mine and not block:
                check('while shares come in, the drill turns', page.evaluate(PICTURE) != still)
            else:
                check('between shares nothing in the picture moves' if not alive else 'it moves between shares too', (page.evaluate(PICTURE) == still) != alive)
            check(f"its best share so far: {of(C['low_at'])}", a['steps'] == of(C['low_at']), a['steps'])
            page.push(state([rental(since, top=(C['far'], *C['low']), extra=(2.2e7, C['far']))]))
            moved = False
            for _ in range(10):                              # the first share is shown at once, the machine may not be as quick
                page.wait_for_timeout(200)
                moved = page.evaluate(PICTURE) != still
                if moved:
                    break
            page.wait_for_timeout(2800)
            b = page.evaluate(NUMBERS)
            check('a new share sets it moving', moved)
            check(f"one that gets further than any before: {of(C['far_at'])}", b['steps'] == of(C['far_at']) and b['cells'][C['best']] == C['far_says'], (b['steps'], b['cells']))
            ctx.close()
            if mine and not block:
                # it stopped sending: the API keeps it for ten minutes, the drill doesn't turn for nothing
                ctx, page = open_app(390, 844, state([rental(since, quiet=120000)]))
                page.wait_for_timeout(1500)
                still = page.evaluate(PICTURE)
                page.wait_for_timeout(700)
                check('no share for two minutes: the drill stands still', page.evaluate(PICTURE) == still)
                page.push(state([rental(since, extra=(2.2e7,))]))
                page.wait_for_timeout(1500)
                still = page.evaluate(PICTURE)
                page.wait_for_timeout(700)
                check('and turns again when they come back', page.evaluate(PICTURE) != still)
                check('no page errors', not page.errors, page.errors[:2])
                ctx.close()

        def crack(settings='', motion=None):
            ctx, page = open_app(390, 844, state([rental(since, top=(2.1e10, 6.6e9, 4.0e9))]), settings=settings, motion=motion)
            found = {'height': 982640, 'hash': '0' * 20 + 'ab' * 22, 'ts': int(time.time() * 1000), 'reward': C['pays'], 'worker': 'SV2', 'finder': 'braiins'}
            after = lambda: state([rental(since, top=(4.4e8,), n=402, vault_secs=5, blocks=1)], blocks=[found])
            page.push(after())
            page.wait_for_selector(C['party'], timeout=8000)
            page.wait_for_timeout(2500)
            return ctx, page, after

        # the round is over: its own numbers, and none of the finished one's
        over = f"() => document.querySelectorAll('.{X}-big')[1].textContent === '1' && !document.querySelectorAll('.{X}-big')[0].textContent.startsWith('{C['steps']} ')"
        before = of(3)                                       # what 21.0 G opens, or gets through

        if part('a block'):
            ctx, page, after = crack()
            n = page.evaluate(NUMBERS)
            check('the celebration comes first: the card waits', n['celebration'] and n['found'] == '0' and n['cells'][C['best']] == '21.0G' and n['steps'] == before, n)
            page.mouse.click(195, 760)
            page.wait_for_selector(C['party'], state='detached', timeout=5000)
            t0 = time.time()
            page.wait_for_timeout(600)
            page.push(after())                       # the state keeps coming while it opens
            n = page.evaluate(NUMBERS)
            check('closed: all the way through', n['steps'] == of(C['steps']) and n['found'] == '0', n)
            if block:
                shot(page, 'open')
                check('and the numbers are the finished round\'s', n['cells'][C['best']] == '21.0G', n)
            else:
                a = page.evaluate(PICTURE)
                page.wait_for_timeout(4200)
                page.push(after())
                n = page.evaluate(NUMBERS)
                shot(page, 'paying')
                # the vault counts it as its door shuts, the mole as the gold comes down
                check('while it pays out the numbers stay the finished round\'s', n['steps'] == of(C['steps']) and n['found'] == ('1' if mine else '0') and n['cells'][C['best']] == '21.0G', n)
                check('and it is on the move', page.evaluate(PICTURE) != a)
            page.wait_for_function(over, timeout=12000)
            took = time.time() - t0
            n = page.evaluate(NUMBERS)
            check(f"over after about {4 if block else 10} seconds, and the next round starts", C['fall'][0] < took < C['fall'][1] and n['found'] == '1'
                  and n['won'] == f"+{C['pays']:.2f} {C['unit']}" and n['cells'][C['best']] == '440M' and n['cells']['2nd best'] == '–', (round(took, 1), n))
            shot(page, 'next')
            page.wait_for_timeout(3600)
            still = page.evaluate(PICTURE)
            page.wait_for_timeout(500)
            check('and it goes on moving' if (mine and not block) or alive else 'then it is still again', (page.evaluate(PICTURE) == still) != ((mine and not block) or alive))
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()

        if part('static mode'):
            for name, kw in (('Static Mode', {'settings': "localStorage.setItem('ss_performance_mode_v1','true');"}), ('reduced motion', {'motion': 'reduce'})):
                ctx, page, after = crack(**kw)
                shut = page.evaluate(PICTURE)
                page.mouse.click(195, 760)
                page.wait_for_selector(C['party'], state='detached', timeout=5000)
                pics, t0 = [], time.time()
                if block:                                            # it stands there broken for a moment, and is the same picture all the while
                    while time.time() - t0 < 10 and not page.evaluate(over):
                        pics.append((page.evaluate(PICTURE), page.evaluate(NUMBERS)['steps']))
                        page.wait_for_timeout(150)
                    seen = [q for q, steps in pics if steps == of(C['steps'])][1:-1]
                    check(f'{name}: it stands there broken, and nothing moves', len(seen) > 2 and seen[-1] != shut and len(set(seen[1:])) == 1, (len(pics), len(seen), len(set(seen))))
                else:
                    for _ in range(32):                              # open, which is another picture, and then the same one for a second
                        page.wait_for_timeout(200)
                        pics.append(page.evaluate(PICTURE))
                        if len(pics) > 5 and pics[-1] != shut and len(set(pics[-6:])) == 1:
                            break
                    while time.time() - t0 < 6.5:                    # and until shortly before it is over (3.9.51: the lights faded)
                        page.wait_for_timeout(400)
                        pics.append(page.evaluate(PICTURE))
                    n = page.evaluate(NUMBERS)
                    check(f'{name}: it pays out, and nothing moves', pics[-1] != shut and len(set(pics[-10:])) == 1 and n['steps'] == of(C['steps']), (n['steps'], len(pics), len(set(pics)), len(set(pics[-10:]))))
                page.wait_for_function(over, timeout=12000)
                check(f'{name}: then the next round', page.evaluate(NUMBERS)['steps'] == of(1), page.evaluate(NUMBERS)['steps'])
                page.wait_for_timeout(900)
                still = page.evaluate(PICTURE)
                page.wait_for_timeout(700)
                check(f'{name}: and nothing moves there either', page.evaluate(PICTURE) == still)
                check(f'{name}: no page errors', not page.errors, page.errors[:2])
                ctx.close()

        if part('two rentals'):
            two = lambda a, b: state(sorted([rental(since, hr=a), rental(since + 9e6, name='nicehash', kind='nicehash', proto='sv1', hr=b, top=(3.1e8,))],
                                            key=lambda r: -r['hashrate']))
            ctx, page = open_app(390, 844, two(5.0e15, 4.9e15))
            n = page.evaluate(NUMBERS)
            check('the faster one first, and that there are two', n['chip'].startswith('Braiins · SV2') and '1/2' in n['chip'], n['chip'])
            page.push(two(4.9e15, 5.0e15))
            page.wait_for_timeout(500)
            n = page.evaluate(NUMBERS)
            check('the other overtakes it: the card stays where it is', n['chip'].startswith('Braiins · SV2'), n['chip'])
            page.click(f'.{X}-chip button')
            page.wait_for_timeout(500)
            n = page.evaluate(NUMBERS)
            check('a tap: the other one, with its own numbers', n['chip'].startswith('NiceHash · SV1') and n['cells'][C['best']] == '310M', n)
            fits('two rentals', page.evaluate(MEASURE))
            page.push(state([rental(since, hr=4.9e15)]))
            page.wait_for_timeout(500)
            n = page.evaluate(NUMBERS)
            check('it ended: back to the one that is left', n['chip'] == 'Braiins · SV2', n['chip'])
            page.set_viewport_size({'width': 1024, 'height': 768})
            page.wait_for_timeout(500)
            n = page.evaluate(NUMBERS)
            check('on a wider screen its whole name', n['chip'] == 'Braiins rental · SV2', n['chip'])
            check('no page errors', not page.errors, page.errors[:2])
            ctx.close()

        if mine and not args.look and part('holidays'):
            # Gavin: "Do we really need to dress up the rental cards? Maybe leave the bats and spiders for halloween?"
            look = lambda theme, level: f"localStorage.setItem('ss_theme_v1','{theme}');localStorage.setItem('ss_holiday_decor_v1','{level}');"
            seen = {}
            for theme, level, flies in (('halloween', 'full', True), ('halloween', 'calm', True), ('halloween', 'off', False), ('christmas', 'full', False), ('fireflies', 'full', False), ('easter', 'full', False)):
                ctx, page = open_app(390, 844, state([rental(since, quiet=120000)]), settings=look(theme, level))
                page.wait_for_timeout(1500)
                still = page.evaluate(PICTURE)
                page.wait_for_timeout(700)
                name = f'{theme}, decorations {level}'
                check(f"{name}: {'the bats fly, share or no share' if flies else 'nothing moves on the card without a share'}", (page.evaluate(PICTURE) != still) == flies)
                if level != 'calm':
                    seen[f'{theme} {level}'] = still
                shot(page, f'{theme}-{level}')
                check(f'{name}: no page errors', not page.errors, page.errors[:2])
                ctx.close()
            check('each in colors of its own', len(set(seen.values())) == len(seen), seen)
            for (w, h) in ((390, 844), (844, 390), (1024, 768), (1440, 900)):
                ctx, page = open_app(w, h, state([rental(since, blocks=2)]), settings=look('halloween', 'full'))
                fits(f'Halloween {w}x{h}', page.evaluate(MEASURE))
                shot(page, f'halloween-{w}x{h}')
                check(f'Halloween {w}x{h}: no page errors', not page.errors, page.errors[:2])
                ctx.close()

        if part('how to rent'):
            ctx, page = open_app(390, 844, state([]), wait='.ss-card')
            page.wait_for_function("() => document.body.textContent.includes('Full username')", timeout=20000)
            text = page.evaluate("() => document.body.textContent")
            opens = re.findall(r'and the ([A-Z][A-Za-z ]+) card opens while it mines', text)
            check('the Stratum card says how to name a rental, and which card that opens',
                  'name the worker braiins, nicehash or rental' in text and set(opens) == {C['title']}, opens)
            ctx.close()

        if part('settings preview'):
            for (w, h, front) in ((1440, 900, '.ssdesk'), (390, 844, '.ss-carousel > *')):
                ctx, page = open_app(w, h, state([]), wait=front)
                before = page.locator('.ss-carousel > *').count()
                gears = page.locator('button', has_text='⚙')         # each page of the wide screen has one

                def in_view(not_this=None):                          # the one on the page that is showing, once the pages stand still
                    was = None
                    for _ in range(60):
                        at = [(i, round((gears.nth(i).bounding_box() or {'x': -1})['x'])) for i in range(gears.count())]
                        now = next((a for a in at if 0 <= a[1] < w and a[0] != not_this), None)
                        if now and now == was:
                            return now[0]
                        was = now
                        page.wait_for_timeout(200)
                    raise RuntimeError(f'no settings button in view: {at}')
                gear = in_view()
                if w > 1000:                                         # from another page of the wide screen
                    page.keyboard.press('ArrowRight')
                    gear = in_view(not_this=gear)
                gears.nth(gear).click()
                page.locator('button', has_text=re.compile(r'^\s*Hunt\s*$', re.I)).first.click()
                page.locator('button', has_text=re.compile('Preview: ' + C['title'], re.I)).click()
                t0 = time.time()
                page.wait_for_selector(f'.{X}-cells', timeout=8000)
                xs = settles(page, w)
                n, m = page.evaluate(NUMBERS), page.evaluate(MEASURE)
                check(f'{w}x{h}: it opens on the card, which says it is a preview', n['chip'].startswith('Preview') and m['first']
                      and page.locator('button', has_text=re.compile('Preview: ' + C['title'], re.I)).count() == 0, n['chip'])
                check(f'{w}x{h}: in view, and it stays there', xs[-1] >= 0 and xs[-5:] == [xs[-1]] * 5 and m['card'][0] + m['card'][2] <= m['view'][0] + 1, (xs, m['card']))
                fits(f'{w}x{h}: the preview', m)
                check(f'{w}x{h}: it starts part of the way there', n['steps'] == of(C['preview'][0]), n['steps'])
                page.wait_for_timeout(int(max(0, 15 - (time.time() - t0)) * 1000))
                check(f'{w}x{h}: a share gets further', page.evaluate(NUMBERS)['steps'] == of(C['preview'][1]), page.evaluate(NUMBERS)['steps'])
                page.wait_for_function(f"() => document.querySelectorAll('.{X}-big')[0].textContent === '{of(C['steps'])}'", timeout=20000)
                page.wait_for_timeout(5000)
                shot(page, f'preview-{w}')
                page.wait_for_function(over, timeout=15000)
                check(f'{w}x{h}: a block, then the next round', page.evaluate(NUMBERS)['won'].startswith(f"+{C['pays']:.2f}"))
                check(f'{w}x{h}: no block of ours is announced', page.locator(C['party']).count() == 0)
                page.wait_for_selector(f'.{X}', state='detached', timeout=40000)
                check(f'{w}x{h}: over after about a minute, and nothing is left of it', 55 < time.time() - t0 < 75
                      and page.locator('.ss-carousel > *').count() == before, round(time.time() - t0))
                check(f'{w}x{h}: no page errors', not page.errors, page.errors[:2])
                ctx.close()
        browser.close()

    if failures:
        print(f'{len(failures)} failed: ' + '; '.join(failures[:12]))
        sys.exit(1)
    print('all passed')


main()
