#!/usr/bin/env python3
"""LoneStrike Cash's own looks (3.9.40), Greenback, The Vault, High Roller and Jade Temple, in a
browser, on the built UI:

  - they are Cash's alone: LoneStrike has none of them, and no other look asks for one of their pictures
  - the hashrate has two numbers after the point, but not two zeros, on a phone and on a computer
    ("But what if the hash power is 100.11?", Gavin, Dec 23)
  - no picture, corner or word lies over other words: small phones and large, in several languages
  - nothing runs behind their halls
  - Pulse: the deck and the globe are drawn, a tap on your own finds it, a share moves; in
    Performance Mode the look's own map stands there
  - the Hunt: no pickaxe is cut off at an edge of its card; in Performance Mode its picture in the
    look's own art, and nothing drawn behind it
  - the network's blocks: none of the next one peeping in at the edge
  - a found block: a note with its number, the open vault, the jackpot or the treasure, and bills
  - the loading screen, in the app's language
  - every picture asked for is there, under an address that changes with it; without any, nothing breaks

    python3 tests/ui/test_cash_looks_browser.py --dist DIR --chrome PATH
    python3 tests/ui/test_cash_looks_browser.py --dist DIR --webkit      (Safari's engine: an iPhone's)
"""
import argparse
import functools
import http.server
import io
import json
import os
import re
import socketserver
import sys
import threading
import time

import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402  (the state every card can be drawn from)

HOST = 'looks.lonestrike.test'
# folder of its pictures; how far a corner of its frame reaches (centre in from the corner, radius)
LOOKS = {'greenback': {'css': 'cash-note', 'dir': 'note', 'corner': (15.5, 15.5), 'map': 'pulse-map-cash-note.png'},
         'vault': {'css': 'cash-vault', 'dir': 'vault', 'corner': (0, 33.5), 'map': 'pulse-map-cash-vault.png'},
         'roll': {'css': 'cash-roll', 'dir': 'roll', 'corner': (0, 31), 'map': 'pulse-map-cash-roll.png'},
         'jade': {'css': 'cash-jade', 'dir': 'jade', 'corner': (0, 29), 'map': 'pulse-map-cash-jade.png'}}
ART = re.compile(r'/(note|vault|roll|jade)/([a-z0-9-]+\.(?:webp|svg|png))(\?v=[0-9a-f]{8})?$')
# The Vault's strongroom belongs to the rental card, which any look of Cash can show
DOOR = {'arm.webp', 'bolt.webp', 'cash.webp', 'inside.webp', 'leaf.webp', 'pin.webp', 'wall.webp', 'wheel.webp'}
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'), flush=True)
    if not ok:
        failures.append(name)


# Do words lie on each other, on the frame, or under a picture or a corner of the frame?
OVER = r"""([C, q]) => {
  const out = [], seen = new Set(), R = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }), hit = (a, b, m) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > m && Math.min(a.b, b.b) - Math.max(a.t, b.t) > m;
  [...document.querySelector('.ss-carousel').children].forEach((slide, n) => {
    const card = slide.querySelector('.ss-card-chrome') || slide, cr = card.getBoundingClientRect(), id = card.dataset.lc || card.textContent.trim().slice(0, 16), words = [];
    const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const t = walk.currentNode, e = t.parentElement;
      if (!t.data.trim() || e.closest('style,script,title,defs,[data-hunt-view],[data-wheel]')) continue;
      const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity < .05) continue;
      const g = document.createRange(); g.selectNodeContents(t);
      let clip = null;                         // what a scrolling list or a cut line hides is not seen
      for (let p = e; p && p !== slide; p = p.parentElement) { const o = getComputedStyle(p); if (/(hidden|auto|scroll|clip)/.test(o.overflow + o.overflowX + o.overflowY)) { const b = R(p.getBoundingClientRect()); clip = clip ? { l: Math.max(clip.l, b.l), t: Math.max(clip.t, b.t), r: Math.min(clip.r, b.r), b: Math.min(clip.b, b.b) } : b; } }
      for (const r0 of g.getClientRects()) {
        let r = R(r0); if (clip) r = { l: Math.max(r.l, clip.l), t: Math.max(r.t, clip.t), r: Math.min(r.r, clip.r), b: Math.min(r.b, clip.b) };
        const h = r.b - r.t; if (r.r - r.l > 1 && h > 1) words.push({ ...r, t: r.t + h * .16, b: r.b - h * .16, s: t.data.trim().slice(0, 22), e });
      }
    }
    const say = (x) => { const k = id + x; if (!seen.has(k)) { seen.add(k); out.push(`${n} ${id}: ${x}`); } };
    for (const p of card.querySelectorAll('[data-look-piece], [data-trophy], .lc-plate')) { const b = R(p.getBoundingClientRect()); if (b.r - b.l >= 2) for (const w of words) if (!p.contains(w.e) && hit(b, w, 2)) say(`${p.dataset.lookPiece || 'a picture'} over "${w.s}"`); }
    for (const [x, y] of [[cr.left + C, cr.top + C], [cr.right - C, cr.top + C], [cr.left + C, cr.bottom - C], [cr.right - C, cr.bottom - C]]) for (const w of words) if (Math.hypot(Math.max(w.l - x, 0, x - w.r), Math.max(w.t - y, 0, y - w.b)) < q - 1.5) say(`a corner over "${w.s}"`);
    for (let i = 0; i < words.length; i++) for (let j = i + 1; j < words.length; j++) {
      const a = words[i], b = words[j]; if (a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
      if (a.e.closest('svg') && a.e.closest('svg') === b.e.closest('svg')) continue;
      if (hit(a, b, 2.2)) say(`"${a.s}" and "${b.s}" on each other`);
    }
    for (const w of words) if (w.r > cr.right - 11.5 || w.l < cr.left + 11.5 || w.b > cr.bottom - 10) say(`"${w.s}" on the frame`);
  });
  return out;
}"""
# Watches the Hunt for so long: the most solid pixels ever at its top, left or right edge, and in its middle
EDGES = r"""(ms) => new Promise((done) => {
  const c = document.querySelector('[data-hunt-view] canvas'), x = c.getContext('2d'), W = c.width, H = c.height, t0 = performance.now(); let cut = 0, seen = 0;
  const solid = (l, t, w, h) => { const d = x.getImageData(l, t, w, h).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 170) n++; return n; };
  const step = () => { cut = Math.max(cut, solid(0, 0, W, 1), solid(0, 0, 1, H), solid(W - 1, 0, 1, H)); for (const q of [.35, .55, .75]) seen = Math.max(seen, solid(0, Math.floor(H * q), W, 6)); if (performance.now() - t0 < ms) requestAnimationFrame(step); else done([cut, seen]); };
  step();
})"""


# counts every stroke of the graphics card
STROKES = "window.__gl=0;{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...r){const c=g.call(this,t,...r);if(c&&/webgl/.test(t)&&!c.__seen){c.__seen=1;for(const k of ['drawArrays','drawElements','drawElementsInstanced'])if(c[k]){const f=c[k];c[k]=function(...q){window.__gl++;return f.apply(this,q)}}}return c}}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--shots', default='', help='a folder for pictures of what it saw')
    ap.add_argument('--looks', default=','.join(LOOKS), help='only these')
    args = ap.parse_args()
    if args.shots:
        os.makedirs(args.shots, exist_ok=True)

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    socketserver.ThreadingTCPServer.daemon_threads = True
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{"127.0.0.1" if args.webkit else HOST}:{port}/'

    with sync_playwright() as p:
        browser = p.webkit.launch() if args.webkit else p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run',
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])

        class App:
            def __init__(self, theme, coin='bch', size=(390, 844), pictures=True, still=False, lang='en', loading=False, pulse='block', hunt='', census=None, hashrate=None, found=True):
                self.st = T.state(coin, found=found, price=.12 if coin == 'bch' else None)
                if hashrate is not None:
                    self.st['hashrate'] = {**self.st['hashrate'], 'current': hashrate, 'peak': hashrate * 1.05}
                if census:
                    self.st['networkStats'] = census
                self.errors, self.socks, self.asked, self.coin, self.theme = [], [], {}, coin, theme
                self.ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=2, service_workers='block')
                keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_lang_v1': lang, 'ss_theme_v1': theme,
                        'ss_pulse_anim_v1': pulse, 'ss_performance_mode_v1': 'true' if still else 'false',
                        'ss_last_celebrated_block_height_v1': str(max([b.get('height', 0) for b in self.st.get('blocks', [])] or [0]))}
                if hunt:
                    keep['ss_hunt_anim_v1'] = hunt
                self.ctx.add_init_script(STROKES + 'for (const [k, v] of Object.entries(%s)) localStorage.setItem(k, v);' % json.dumps(keep))
                self.ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
                self.ctx.route('https://**', lambda r: r.abort())
                if not pictures:
                    self.ctx.route(re.compile(r'/(note|vault|roll|jade)/[a-z0-9-]+\.(webp|svg|png)'), lambda r: r.abort())
                answers = {'/api/config': {'payoutAddress': self.st['payoutAddress'], 'ok': True}, '/api/health/detailed': T.HEALTH,
                           '/api/ports': {'main': '3335', 'sv2': '33335', 'sv2Pubkey': '9bZBweHhn6px2Quf1hADVUTrWxX65vtRBweWHP66kfkKGFTQRHs', 'platform': 'umbrel', 'coin': coin},
                           '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}}
                self.ctx.route('**/api/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(
                    {**answers, '/api/state': self.st}.get(r.request.url.split(f':{port}', 1)[-1].split('?')[0], {'ok': True}))))
                if loading:      # the pool never answers
                    self.ctx.route('**/api/state', lambda r: None)
                self.page = self.ctx.new_page()
                self.page.on('pageerror', lambda e: self.errors.append(str(e)[:200]))

                def seen(r):
                    m = ART.search(r.url)
                    if m:
                        self.asked[m.group(1) + '/' + m.group(2)] = (r.status, bool(m.group(3)))
                self.page.on('response', seen)
                self.page.route_web_socket(re.compile(r'.*/api/ws.*'), (lambda s: self.socks.append(s)) if loading else self.sock)
                self.page.goto(base)
                if loading:
                    return
                self.page.wait_for_selector('.ssdesk' if size[0] >= 1000 else '.ss-carousel > *', timeout=30000)
                self.page.wait_for_timeout(1200)

            def sock(self, s):
                self.socks.append(s)
                s.send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))

            def say(self, **more):
                self.st = {**self.st, **more}
                self.socks[-1].send(json.dumps({'type': 'STATE_UPDATE', 'data': self.st}))
                self.page.wait_for_timeout(400)

            def card(self, find):       # a selector for something on it
                i = self.page.evaluate("(q) => { const c = document.querySelector('.ss-carousel'), i = [...c.children].findIndex((k) => k.querySelector(q)); if (i >= 0) c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); return i; }", find)
                assert i >= 0, f'no card with {find}'
                self.page.wait_for_timeout(900)
                return self.page.locator('.ss-carousel > *').nth(i)

            def until(self, true, secs=15):
                end = time.time() + secs
                while time.time() < end:
                    if true():
                        return True
                    self.page.wait_for_timeout(200)
                return bool(true())

            def look(self, locator):
                return np.asarray(Image.open(io.BytesIO(locator.screenshot())).convert('RGB')).astype(np.int16)

            def shot(self, name):
                if args.shots:
                    self.page.screenshot(path=os.path.join(args.shots, f'{self.theme}-{name}.png'))

            def close(self):
                check(f'no page errors ({self.theme}, {self.coin})', not self.errors, self.errors[:2])
                self.ctx.close()

        print('--- they are Cash\'s alone', flush=True)
        for coin, theme in [('btc', t) for t in LOOKS] + [('bch', 'x'), ('bch', 'steampunk')]:
            app = App(theme, coin)
            css = app.page.evaluate("document.documentElement.getAttribute('data-theme') || ''")
            own = {k for k in app.asked if k.split('/')[1] not in DOOR}
            check(f'{coin}, "{theme}" saved: not one of them, and none of their pictures', css not in [L['css'] for L in LOOKS.values()] and not own, (css, sorted(own)[:6]))
            app.close()

        pools = [{'pubkey': f'p{i}', 'hashrate': 5e13, 'workers': 1 + i, 'lastSeenAgoSec': 9, 'loc': [10 * i - 20, 25 * i - 60], 'isOwn': i == 0, 'version': '3.9.40'} for i in range(6)]
        census = {'enabled': True, 'health': {'status': 'live'}, 'pools': 6, 'workers': 21, 'hashrate': 3e14, 'peers': pools}

        for look, L in ((k, v) for k, v in LOOKS.items() if k in args.looks.split(',')):
            print(f'--- {look}: its hashrate', flush=True)
            for hr, want in ((6.51e12, '6.51 TH/s'), (100.114e12, '100.11 TH/s'), (244e12, '244 TH/s'), (999.997e12, '1 PH/s')):
                app = App(look, hashrate=hr)
                hero = app.card('svg[role="img"][aria-label*="H/s"]').locator('svg[role="img"][aria-label*="H/s"]').first
                label = hero.get_attribute('aria-label')
                check(f'{want} on a phone', label.startswith(want), label)
                b = hero.evaluate("(e) => { const c = e.closest('.ss-card-chrome').getBoundingClientRect(), r = e.getBoundingClientRect(); return [r.left - c.left, c.right - r.right]; }")
                check('  all of it on the card', min(b) > 8, b)
                if want.startswith('100'):
                    app.shot('firepower')
                app.close()
            app = App(look, size=(1440, 900), hashrate=100.114e12)
            wide = app.page.locator('svg[role="img"][aria-label^="100.11 TH/s"]')
            check('100.11 TH/s on a computer', app.until(lambda: wide.count() >= 1), wide.count())
            check('  its wide hall, and nothing running behind it', app.page.locator('#ss-animated-bg').count() == 0)
            app.shot('computer')
            app.close()

            print(f'--- {look}: nothing over anything', flush=True)
            for lang, sizes in (('en', ((360, 640), (375, 667), (390, 844), (430, 932))), ('de', ((360, 640), (390, 780))), ('fr', ((375, 759),)), ('ja', ((375, 759),)), ('ru', ((390, 844),)), ('ar', ((390, 844),))):
                for size in sizes:
                    app = App(look, size=size, lang=lang)
                    bad = app.page.evaluate(OVER, list(L['corner'])) + app.page.evaluate(T.LOOK)
                    check(f'{lang} at {size[0]}x{size[1]}', not bad, bad[:4])
                    if app.errors:
                        check('  no page errors', False, app.errors[:2])
                    app.ctx.close()

            print(f'--- {look}: Pulse', flush=True)
            app = App(look, census=census)
            i = app.page.evaluate("() => { const c = document.querySelector('.ss-carousel'), i = [...c.children].findIndex((k) => /^\\W*pulse/i.test(k.textContent.trim())); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); return i; }")
            app.page.wait_for_timeout(900)
            canvas = app.page.locator('.ss-carousel > *').nth(i).locator('canvas:visible').last
            drawn = lambda: float(app.look(canvas).std())
            check('the deck is drawn', app.until(lambda: drawn() > 18, 25), drawn())
            app.shot('pulse')
            app.close()
            app = App(look, census=census, still=True, pulse='globe')
            app.page.wait_for_timeout(600)
            src = app.page.locator('img[src^="/static/pulse-map-"]').evaluate_all('(l) => l.map((i) => i.getAttribute("src"))')
            check('in Performance Mode its own map', src and all(s.endswith(L['map']) for s in src) and app.page.request.get(f'http://127.0.0.1:{port}/static/{L["map"]}').status == 200, src)

            print(f'--- {look}: the Hunt, and the last blocks', flush=True)
            for size in ((390, 844), (360, 640), (1440, 900)):
                app.ctx.close()
                app = App(look, size=size, hunt='pickaxe', census=census)
                if size[0] < 1000:
                    app.card('[data-hunt-view]')
                else:
                    app.page.locator('[data-hunt-view]').first.scroll_into_view_if_needed()
                # what is solid in the outermost row and columns, over eight seconds; no pickaxe comes without a share (3.9.54)
                cut = drawn = 0
                for _ in range(2):
                    app.socks[-1].send(json.dumps({'type': 'BEATS', 'data': [[250 + 420 * i, 1, 3e5 * 6 ** (i % 5), 0] for i in range(9)]}))
                    cut, drawn = (max(p) for p in zip((cut, drawn), app.page.evaluate(EDGES, 4000)))
                check(f'{size[0]}x{size[1]}: no pickaxe or block is cut off at an edge', drawn > 120 and cut < 24, (cut, drawn))      # a splinter off a great share's block may fly past it
                if size[0] < 1000:
                    app.card('[data-train]')
                    peep = app.page.evaluate("() => { const T = document.querySelector('[data-train]'), W = T.getBoundingClientRect(); return [...T.querySelectorAll('[data-cube]')].filter((e) => { const r = e.getBoundingClientRect(); let o = 1; for (let k = e; k && k !== T; k = k.parentElement) o *= +getComputedStyle(k).opacity; return o > .02 && r.left < W.right - .5 && r.right > W.right + 1; }).length; }")
                    check('  no block peeps in at the edge of its row', peep == 0, peep)

            print(f'--- {look}: the Hunt in Performance Mode', flush=True)
            # LoneStrike Cash has these two; whoever had picked one of the others sees the pickaxe
            for anim in ('noncefield', 'ticker'):
                app.ctx.close()
                app = App(look, hunt=anim, census=census)
                check(f'{anim} saved: the pickaxe', app.card('[data-hunt-view]').locator('[data-hunt-view]').get_attribute('data-hunt-view') == 'pickaxe')
            app.page.locator('header').get_by_text('⚙').first.click()
            app.page.locator('button', has_text=re.compile(r'^\s*hunt\s*$', re.I)).first.click()
            app.page.wait_for_timeout(300)
            styles = [t for t in (b.strip().lower() for b in app.page.locator('.ls-pop button').all_inner_texts()) if t in ('pickaxe strike', 'the strike', 'nonce field', 'hash ticker')]
            check('  two to choose from in the settings, the pickaxe first', styles == ['pickaxe strike', 'the strike'], styles)
            for anim in ('pickaxe', 'lightning'):
                app.ctx.close()
                app = App(look, still=True, hunt=anim, census=census)
                view = app.card('[data-hunt-view]').locator('[data-hunt-view]')
                app.page.wait_for_timeout(1200)
                a = app.look(view)
                g0 = app.page.evaluate('window.__gl')
                app.page.wait_for_timeout(1600)
                b, g1 = app.look(view), app.page.evaluate('window.__gl')
                check(f'{anim}: a picture is there', a.std() > (4 if anim == 'pickaxe' else 14), a.std())
                check('  and stands', float((np.abs(a - b).max(axis=2) > 12).mean()) < .001, float((np.abs(a - b).max(axis=2) > 12).mean()))
                check('  with nothing drawn behind it', g1 == g0, g1 - g0)
                # its hue is 33 degrees; brass and gold, which High Roller's lightning is made of, are yellower
                r, g, bl = (a[..., k].astype(float) for k in range(3)); hue = 60 * (g - bl) / np.maximum(r - bl, 1)
                orange = float(((r > 200) & (r > g) & (g > bl) & (bl < r * .32) & (hue > 26) & (hue < 37)).mean())
                check('  not in Bitcoin\'s orange', orange < .004, orange)
                check('  no picture of it is fetched', app.page.locator('[data-hunt-view] img').count() == 0)
                app.shot('hunt-' + anim)
            app.close()

            print(f'--- {look}: a found block', flush=True)
            app = App(look, lang='es')
            now = int(time.time() * 1000)
            tall = max(b['height'] for b in app.st['blocks']) + 40 if app.st['blocks'] else 929001
            new = {'height': tall, 'hash': 'ef' * 32, 'ts': now - 2000, 'worker': f"{app.st['payoutAddress']}.s19xp", 'reward': 3.13, 'amount': 3.13}
            app.say(blocks=[new] + app.st['blocks'])
            scene = app.page.locator('.lscc')
            scene.wait_for(timeout=9000)
            app.page.wait_for_timeout(2600)
            words = scene.inner_text() + ' '.join(scene.locator('[aria-label]').evaluate_all('(l) => l.map((e) => e.getAttribute("aria-label"))'))
            check('it opens, with the block\'s number', re.sub(r'\D', '', str(tall)) in re.sub(r'[.,\s]', '', words), words[:200])
            check('  in the app\'s language', 'BLOCK FOUND' not in words.upper(), words[:120])
            check('  bills fall', app.until(lambda: float(np.abs(app.look(scene) - app.look(scene)).mean()) > .2, 8))
            app.shot('found')
            app.page.mouse.click(195, 300)
            app.page.wait_for_timeout(800)
            check('  a tap closes it', scene.count() == 0)
            check('every picture it asked for was there', app.asked and all(s in (200, 304) for s, _ in app.asked.values()), {k: v for k, v in app.asked.items() if v[0] not in (200, 304)})
            check('  each under an address that changes with it', all(v for _, v in app.asked.values()), [k for k, (_, v) in app.asked.items() if not v])
            check('  and all of them its own', all(k.startswith(L['dir'] + '/') or k.split('/')[1] in DOOR for k in app.asked), sorted(k for k in app.asked if not k.startswith(L['dir'])))
            app.page.locator('header').get_by_text('⚙').first.click()
            app.page.wait_for_timeout(500)
            frame = app.page.locator('.ls-pop').first.evaluate("(e) => getComputedStyle(e).borderImageSource + getComputedStyle(e, '::before').borderImageSource")
            check('a pop-up is in its frame', f'/{L["dir"]}/frame.' in frame, frame[:120])
            app.close()

            print(f'--- {look}: the loading screen, and without a picture', flush=True)
            app = App(look, loading=True, lang='es')
            splash = app.page.locator('.lk-splash')
            splash.wait_for(timeout=15000)
            app.page.wait_for_timeout(900)
            check('it is its own, in the app\'s language', 'LONESTRIKE CASH' in splash.inner_text() and 'CONECTANDO' in splash.inner_text().upper(), splash.inner_text())
            app.shot('loading')
            app.close()
            app = App(look, pictures=False, census=census)
            for find in ('svg[role="img"][aria-label*="H/s"]', '[data-hunt-view]', '[data-look-piece], .ss-card-chrome'):
                app.card(find)
            check('without a single picture every card still says what it says', app.page.locator('.ss-carousel > *').count() >= 17 and '⚠' not in app.page.locator('.ss-carousel').inner_text())
            app.close()
        browser.close()
    print(f'\n{len(failures)} FAILED: ' + '; '.join(failures) if failures else '\nall passed')
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
