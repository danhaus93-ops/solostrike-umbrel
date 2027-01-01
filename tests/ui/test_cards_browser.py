#!/usr/bin/env python3
"""The dashboard's cards in a real browser (3.9.37): the built dashboard with a
stand-in API, as LoneStrike and as LoneStrike Cash.

    python3 tests/ui/test_cards_browser.py --dist /tmp/ls-ui-dist [--chrome PATH]
    python3 tests/ui/test_cards_browser.py --dist /tmp/ls-ui-dist --webkit      (Safari's engine: an iPhone's)

In 3.9.37 six cards joined the ones that had the same numbers, and the room that
stood empty on the others was put to use. What it checks:
  - the 21 cards (20 in Cash), and what a browser saved before: a card that joined
    another one shows the card that has it now, in its place
  - nothing runs over: on every phone from 320x568 to 430x932, in every language,
    each part of a card stays inside it and clear of the next, no label is cut
  - a new block rolls in on Bitcoin Network, and the clock beside it starts again
  - the price of a kWh is saved with the API and gives the day's cost
  - the reset buttons on Top Miners, one miner or all of them; a tap on a miner opens it
  - System Health opens its details
  - one, two or three miners are shown large, more of them as a list with their totals
  - the case on Claim Jumpers: empty, then with the block you found; a lost one in red
  - a dashboard that has nothing yet: every card says so and none breaks
  - on a computer each card fills its row
  - in Performance Mode the Hunt draws its one picture once, whichever it is
  - every word on every card can be read, on the two pale looks above all
  - in no look anything is said by a filter that Safari doesn't draw
"""
import argparse
import functools
import http.server
import io
import json
import os
import math
import random
import re
import socketserver
import sys
import threading
import time

from playwright.sync_api import sync_playwright

HOST = 'cards.lonestrike.test'
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LANGS = ['en', 'es', 'zh', 'hi', 'ar', 'pt', 'fr', 'de', 'ja', 'ru', 'it', 'ko', 'id', 'vi', 'tr', 'th', 'pl', 'nl', 'uk']
MIN, HOUR, DAY = 60000, 3600000, 86400000
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'), flush=True)
    if not ok:
        failures.append(name)


RIGS = [('s19xp', 135e12, 'Antminer S19 XP', 3010, 68, 21.9), ('avalon-q', 88.4e12, 'Avalon Q', 1620, 64, 18.3),
        ('octaxe', 9.42e12, 'NerdOctaxe', 172, 61, 18.2), ('avalon-nano', 5.93e12, 'Avalon Nano 3S', 141, 66, 23.8),
        ('nerdqaxe', 4.81e12, 'NerdQAxe++', 79, 58, 16.4), ('bitaxe', 1.23e12, 'Bitaxe Gamma', 18.4, 57, 15.0)]


# the network's hashrate over the last week of blocks, and over the last day of them (3.9.45)
NET = {'btc': {'hashrate': 1.06e21, 'hashrateOver': 'week', 'hashrateWeek': 1.06e21, 'hashrateDay': .974e21},
       'bch': {'hashrate': 4.21e18, 'hashrateOver': 'week', 'hashrateWeek': 4.21e18, 'hashrateDay': 3.87e18}}


def reached(addr, now=None, new=()):
    """What a pool of 130 days has in its trophy room (3.9.51); new: those it reached since the last look."""
    now = now or int(time.time() * 1000)
    got = {'pick': {'at': now - 130 * DAY}, 'bronze': {'at': now - 110 * DAY, 'by': True, 'who': f'{addr}.bitaxe'}, 'silver': {'at': now - 52 * DAY, 'by': True}, 'bolt': {'at': None},
           'medal': {'at': now - 30 * DAY}, 'target': {'at': now - 7 * DAY}, 'gold': {'at': now - HOUR, 'who': f'{addr}.s19xp'}}
    return {'opened': now - 3 * DAY, 'got': {k: {**g, **({} if k in new else {'early': True})} for k, g in got.items()}, 'now': {'best': 121e9, 'work': 1.4e21, 'first': now - 130 * DAY, 'crew': 3}}


def week_luck(now=None, luck=1.3, hr=146e12):
    """Its own luck of the week."""
    now = now or int(time.time() * 1000)
    return {'w': 2972, 'ends': now + 1.55 * DAY, 'luck': luck, 'best': luck * hr * 5.4 * 86400 / 2 ** 32, 'h': 120, 'in': True}


def pulse(now=None, last=True):
    """Pulse with seven pools, this week's race and last week's winner."""
    now = now or int(time.time() * 1000)
    pools = [('a1b2c3', None, None, 'DE', 'classic', 1.6e12, 5.8), ('b7e2', 'Rocky Hash', 'verified', 'US-TX', 'galaxy', 61e12, 3.1), ('c90d', 'Rocky Hash', 'impostor', 'GB', 'steampunk', 9.4e12, 2.4), ('own1', None, None, 'US-MO', None, 146e12, 1.3),
             ('d1e2', 'BigRig', 'verified', 'CA', 'paper', 412e12, .9), ('e3f4', 'Somebody', 'unverified', 'BR', 'matrix', .39e12, .7), ('f5a6', None, None, 'AU', 'holidays', 7.9e12, .4)]
    return {'enabled': True, 'pools': len(pools), 'hashrate': 6.4e14, 'workers': 21, 'blocks': 0, 'versions': {}, 'health': {'status': 'live'}, 'ownTheme': None,
            'race': {'w': 2972, 'ends': now + 1.55 * DAY, 'last': {'w': 2971, 'racers': 6, 'top': [{'id': 'b7e2', 'alias': 'Rocky Hash', 'rf': 'US-TX', 'luck': 7.9, 'best': 3e11}]} if last else None},
            'peers': [{'pubkey': k, 'alias': al, 'aliasState': st, 'rf': rf, 'theme': th, 'hashrate': hr, 'workers': 2, 'version': '3.9.51', 'isOwn': k == 'own1', 'lastSeenAgoSec': 60, 'firstSeen': now // 1000 - 90 * 86400, 'blocks': 0,
                       'week': {'luck': luck, 'best': luck * hr * 5.4 * 86400 / 2 ** 32, 'h': 120, 'in': True}} for k, al, st, rf, th, hr, luck in pools]}


def state(coin, crew=6, found=False, price=None):
    """A dashboard a week old: what /api/state sends for it."""
    now = int(time.time() * 1000)
    now -= now % MIN
    g = random.Random(5)
    cash = coin == 'bch'
    addr = 'bitcoincash:qpp8hg2n60mhhlsr2apw6l60x5vrdq0vp5pq3j4gyt' if cash else 'bc1qexampleexampleexampleexampleexample0'
    rigs = RIGS[:crew]
    total = sum(r[1] for r in rigs)
    height, diff = (929412, 5.5911e11) if cash else (952311, 1.4829e14)
    outages = [{'w': f'{addr}.{rigs[0][0]}', 'from': now - 74 * HOUR, 'to': now - 74 * HOUR + 48 * MIN},
               {'w': f'{addr}.{rigs[-1][0]}', 'from': now - 6 * HOUR, 'to': now - 6 * HOUR + 46 * MIN}] if rigs else []

    def rate(t):
        dip = 0.3 if outages and outages[0]['from'] <= t < outages[0]['to'] else 1
        return total * dip * (1 + 0.02 * math.sin(t / 7e6) + 0.01 * math.sin(t / 1.1e6))
    week = [{'ts': now - (10079 - k) * MIN, 'hr': rate(now - (10079 - k) * MIN)} for k in range(10080)]
    blocks, t = [], now // 1000 - 220
    for k in range(30):
        blocks.append({'height': height - k, 'hash': f'{g.getrandbits(256):064x}', 'timestamp': t, 'ts': t * 1000,
                       'pool': ['Foundry USA', 'AntPool', 'ViaBTC', 'SpiderPool', 'F2Pool'][k % 5], 'txCount': 3200 + k, 'size': 1600000})
        t -= 60 + int(g.expovariate(1 / 560))
    history = [{'h': (height // 2016 - 12 + k) * 2016, 't': now - 9 * DAY - (12 - k) * 14 * DAY,
                'd': 1e14 * (1 + 0.03 * k + (0.05 if k % 3 == 0 else 0))} for k in range(13)]
    best = [41.2e9, 18.7e9, 2.94e9, 1.12e9, 860e6, 212e6]
    workers = [{'name': f'{addr}.{n}', 'status': 'online', 'health': 'green', 'hashrate': hr, 'hashrate5m': hr, 'hashrate1h': hr, 'hashrate1d': hr,
                'shares': 41200 - 900 * k, 'rejected': 12, 'lastSeen': now - 3000, 'bestshare': best[k], 'minerType': ty,
                'live': {'tempC': c, 'powerW': w, 'efficiencyJTH': j, 'fanPct': 61, 'fanRpm': 4200},
                'statusHistory': [{'ts': now - (95 - q) * 15 * MIN, 'status': 'online'} for q in range(96)]}
               for k, (n, hr, ty, w, c, j) in enumerate(rigs)]
    trend, b = [], 11e9
    for k in range(2880):
        if g.random() < .0015:
            b *= 1.4
        trend.append({'ts': now - (2879 - k) * MIN, 'best': b})
    won = [{'height': height - 2210, 'hash': f'{g.getrandbits(256):064x}', 'timestamp': now - 15 * DAY, 'ts': now - 15 * DAY, 'finder': workers[0]['name']}] if found else []
    lost = [{'id': 'x1', 'ts': now - 20 * DAY, 'kind': 'rejected', 'title': 'Block 950,001 lost', 'reason': 'stale-prevblk', 'finder': workers[0]['name'], 'ack': True}] if found else []
    win = {k: total * f for k, f in (('hr1m', 1.004), ('hr5m', 1.001), ('hr15m', .998), ('hr1h', .996), ('hr6h', .991), ('hr1d', .984), ('hr7d', .977))}
    return {'status': 'running', 'payoutAddress': addr, 'prices': {'USD': 184.01 if cash else 87012}, 'netBlocks': blocks,
            'latestBlock': {'height': height, 'timestamp': blocks[0]['timestamp']}, 'blocks': won, 'blockIssues': lost,
            'blockReward': {'totalBtc': 3.156, 'subsidyBtc': 3.125, 'feesBtc': .031}, 'mempool': {'feeFast': 4, 'feeMid': 3, 'feeLow': 2, 'totalFeesBtc': .03},
            'network': {'height': height, 'difficulty': diff, **NET[coin]}, 'workers': workers,
            'nodeInfo': {'connected': True, 'subversion': '/Satoshi:30.0.0/', 'peers': 24, 'peersIn': 14, 'peersOut': 10, 'relayFee': 1e-6, 'mempoolCount': 4213, 'mempoolBytes': 2.4e6},
            'hashrate': {'current': total, 'history': week[-1440:], 'week': week, 'averages': {}},
            'pool': {'runtimeSec': 535000, 'workers': crew, 'idle': 1 if crew > 3 else 0, 'disconnected': 1 if crew > 3 else 0, 'hashrateWindows': win,
                     'hashrateWindowPct': {k: 97 for k in win}, 'spsWindows': {'sps1m': .6, 'sps5m': .57, 'sps15m': .55, 'sps1h': .575}},
            'shares': {'accepted': 29.53e9, 'rejected': 11.81e6, 'stale': 27, 'acceptedCount': 182345, 'rejectedCount': 64, 'lastShareAt': now - 4000,
                       'rejectReasons': {'Above target': 52, 'Stale': 27, 'Duplicate': 9, 'Invalid JobID': 3},
                       'spsHistory': [{'ts': now - k * MIN, 'sps': .55 + .03 * math.sin(k / 30)} for k in range(1440)]},
            'bestshare': 41.2e9, 'bestshareLifetime': 96e9, 'shareStatsStartedAt': now - 62 * DAY, 'outages': outages, 'soloSeen': [
                {'h': height - 6, 'pool': 'Solo CK', 't': now - 39 * MIN}, {'h': height - 671, 'pool': 'Solo CK', 't': now - 4 * DAY}],
            'luck': {'progress': 31.4, 'blocksExpected': .0314, 'blocksFound': len(won), 'luck': 61.3 if won else None},
            'odds': {'perBlock': 2.3e-7, 'perDay': 3.3e-5, 'perWeek': 2.3e-4, 'perMonth': 1e-3, 'perYear': .012, 'expectedDays': 30000},
            'retarget': None if cash else {'difficultyChange': 2.41, 'progressPercent': 63.2, 'remainingBlocks': 742, 'remainingTime': 742 * 588000, 'history': history},
            'snapshots': {'closestCalls': [{'workerName': w['name'], 'diff': w['bestshare'], 'ts': now - (3 + 9 * k) * HOUR, 'minerType': w['minerType']} for k, w in enumerate(workers)],
                          'bestTrend': trend, 'blockEffort': [{'height': height - 2210, 'effortPct': 61.3, 'ts': now - 15 * DAY}] if found else []},
            'topFinders': [{'name': n, 'count': c} for n, c in (('Foundry USA', 41), ('AntPool', 28), ('ViaBTC', 19), ('F2Pool', 15), ('SpiderPool', 11))],
            'trophies': reached(addr, now), 'weekLuck': week_luck(now), 'zmq': {'status': 'live'}, **({'kwhPrice': price} if price else {})}


EMPTY = {'status': 'running', 'payoutAddress': 'bc1qexampleexampleexampleexampleexample0', 'prices': {}, 'netBlocks': [], 'blocks': [], 'workers': [], 'network': {}, 'hashrate': {'current': 0}}
HEALTH = {'overall': 'green', 'checks': {k: {'status': 'green', 'value': v} for k, v in (('containers', 'API + ckpool OK'), ('api', 'Healthy · 0 errors'), ('persistence', '1440 samples · 24.0h'), ('ckpool', 'Share 3s ago'), ('zmq', 'Live · last block 3m ago'), ('disk', '61% free'))},
          'details': {'version': '3.9.37', 'uptime': 6 * DAY, 'diskFreePct': 61, 'memoryUsage': {'rss': 212 * 1048576, 'heapUsed': 9e7, 'heapTotal': 12e7}, 'recentErrors': []}}

# every part of every new card: inside the card, clear of the next part, its labels whole
LOOK = """() => { const out = [], name = (e) => (e.textContent || '').trim().slice(0, 34) || e.className;
  for (const c of document.querySelectorAll('.lc')) { const id = c.dataset.lc, inn = c.querySelector('.lc-in'), box = inn.getBoundingClientRect(); let last = null;
    if (inn.scrollHeight > inn.clientHeight + 1) out.push(`${id}: ${inn.scrollHeight - inn.clientHeight} px too much`);
    for (const e of inn.children) { const r = e.getBoundingClientRect(); if (!r.height) continue;
      if (r.bottom > box.bottom + 1.5) out.push(`${id}: "${name(e)}" ends ${Math.round(r.bottom - box.bottom)} px under the card`);
      if (r.right > box.right + 1.5 || r.left < box.left - 1.5) out.push(`${id}: "${name(e)}" is wider than the card`);
      if (last && r.top < last.bottom - 1.5) out.push(`${id}: "${name(e)}" lies over the part above it`); last = r; }
    for (const e of c.querySelectorAll('.lc-lab, .lc-s > :first-child, .lc-h > :first-child, .lc-stats b, .lc-plate b')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) out.push(`${id}: "${name(e)}" is cut`);
    for (const e of c.querySelectorAll('.lc-stats b')) { const r = e.firstElementChild ? e.firstElementChild.getBoundingClientRect() : null, p = e.parentElement.getBoundingClientRect(); if (r && r.width > p.width + 7) out.push(`${id}: "${name(e)}" runs into its neighbour`); }
  } return out; }"""


# every word under an element, with its color and where it stands; not the plates on the trophies, whose words
# have a light edge, and nothing that is cut off or behind something else
WORDS = """(root) => { const top = document.querySelector(root), out = []; if (!top) return out; const w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) {
  const e = n.parentElement, s = n.textContent.trim(); if (!s || e.closest('[aria-hidden=true], [data-cup], .nb-bill')) continue; const cs = getComputedStyle(e), svg = !!e.ownerSVGElement; if (cs.visibility === 'hidden') continue;
  const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (b.width < 2 || b.height < 2) continue; const at = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); if (!at || !(at === e || e.contains(at) || at.contains(e))) continue;
  let o = svg ? Number(cs.fillOpacity || 1) : 1; for (let x = e; x && x !== document.body; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
  out.push([s.slice(0, 40), svg ? cs.fill : cs.webkitTextFillColor || cs.color, o, b.left, b.top, b.right, b.bottom]); } return out; }"""


def faint(page, root, least=2.6):
    """The words under an element that can hardly be read: their color against what is painted behind them. → [(contrast, word)]"""
    from PIL import Image                                    # not every test that uses this file has it
    lin = lambda v: v / 255 / 12.92 if v / 255 <= 0.04045 else ((v / 255 + 0.055) / 1.055) ** 2.4  # noqa: E731
    lum = lambda c: 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])  # noqa: E731
    words = page.evaluate(WORDS, root)
    css = page.add_style_tag(content=f'{root} *, {root} {{ color:transparent !important; -webkit-text-fill-color:transparent !important; text-shadow:none !important; }} {root} svg text {{ fill:transparent !important; stroke:transparent !important; }}')
    page.wait_for_timeout(250)
    shot = Image.open(io.BytesIO(page.screenshot(scale='css'))).convert('RGB')
    css.evaluate('(e) => e.remove()')
    out = []
    for word, color, seen, left, top, right, bottom in words:
        c = [float(x) for x in re.findall(r'[\d.]+', color)]
        box = (max(0, int(left)), max(0, int(top)), min(shot.width, int(right) + 1), min(shot.height, int(bottom) + 1))
        if not color.startswith('rgb') or len(c) < 3 or box[2] - box[0] < 2 or box[3] - box[1] < 2:
            continue
        seen *= c[3] if len(c) > 3 else 1
        if seen < 0.02:
            continue
        z = shot.crop(box).resize((8, 3), Image.BOX).tobytes()
        back = [sum(z[i::3]) / 24 for i in range(3)]
        a, b = sorted((lum([c[i] * seen + back[i] * (1 - seen) for i in range(3)]), lum(back)), reverse=True)
        if (a + 0.05) / (b + 0.05) < least:
            out.append((round((a + 0.05) / (b + 0.05), 2), word))
    return sorted(out)



# What stays at the top while the page scrolls under it must have nothing around it that is clipped one way only: Safari takes
# the other way as endless then, counts from 16.7 million px above the page, and can place the header only on every second
# pixel (3.9.72: "The header is jittery/jumpy when scrolling!"). Chrome does not mind, so this looks for the cause.
# 3.9.74: what is cut off where nobody can scroll to it. Gavin, with the Stratum card on his iPhone: "the password box at the bottom of the
# stratum card is running below the card! Check both apps?" Everything is scrolled to its end first. (A card's head, and the line under a
# title, drop on purpose what doesn't fit)
REACH = """() => { const c = document.querySelector('.ss-carousel'), out = []; for (const slide of c.children) { const head = (slide.innerText || '').replace(/^[^A-Za-z]+/, '').split('\\n')[0].slice(0, 20);
  for (const e of [slide, ...slide.querySelectorAll('*')]) if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) e.scrollTop = 1e6;
  for (const e of slide.querySelectorAll('*')) { const field = /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName), words = [...e.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()); if (!field && !words) continue;
    let r; if (field) r = e.getBoundingClientRect(); else { const g = document.createRange(); g.selectNodeContents(words); r = g.getBoundingClientRect(); } if (r.width < 2 || r.height < 2) continue;
    for (let p = e, cut = null; p && p !== c; p = p.parentElement) { const k = getComputedStyle(p); if (k.position === 'fixed' || +k.opacity === 0 || k.visibility === 'hidden' || p.getAttribute('aria-hidden') === 'true' || p.classList.contains('fit') || p.classList.contains('lc-s')) break;
      if (k.overflowY !== 'visible' && p !== e) { const q = p.getBoundingClientRect(), low = q.bottom - parseFloat(k.borderBottomWidth); if (r.bottom > low + 3) { out.push(`${head}: "${(e.innerText || e.value || e.placeholder || '').slice(0, 24)}" ${Math.round(r.bottom - low)} px below ${p.className || p.tagName}`); break; } } } } } return [...new Set(out)]; }"""
# an iPhone draws the lines of small letters a pixel or two higher than Chrome does; its own engine does it by itself
TALL = """() => { for (const e of document.querySelectorAll('.ss-carousel *')) { if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; const c = getComputedStyle(e), f = parseFloat(c.fontSize);
  if (f < 13) e.style.setProperty('line-height', ((c.lineHeight === 'normal' ? f * 1.32 : parseFloat(c.lineHeight)) + (f < 8.5 ? 2 : 1.2)) + 'px', 'important'); } }"""
ONE_WAY = """() => { const out = []; for (const e of document.querySelectorAll('*')) { if (getComputedStyle(e).position !== 'sticky') continue;
  for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) { const s = getComputedStyle(a); if (/auto|scroll|hidden/.test(s.overflowY)) break; if ((s.overflowX === 'clip') !== (s.overflowY === 'clip')) out.push(`${a.id || a.className || a.tagName}: ${s.overflowX} / ${s.overflowY}`); } }
  return [...new Set(out)]; }"""


def start_of(d):
    """What the hash begins with that a difficulty comes from, 28 of its 64 digits: 0xffff · 2^208 / d"""
    return format(int(65535 / d * 2 ** 64), '028x')


def hunt_shares(st, n=90, seed=5):
    """The pool's latest shares with their nonces and hashes, as /api/hunt-shares has them (3.9.55)"""
    rnd, at, names = random.Random(seed), int(time.time() * 1000), [w['name'] for w in st['workers'][:3]] or [st['payoutAddress'] + '.rig']
    out = []
    for i in range(n):
        d = 4096 / max(1e-6, rnd.random())
        out.append([at - (n - i) * 5500, d, rnd.getrandbits(32), start_of(d)[:22] + format(rnd.getrandbits(24), '06x'), i % len(names), min(1, max(0, round(math.log(d / 3e4) / 9, 3))), 0])
    return {'now': at, 'names': names, 'shares': out}


def dashboard(p, args):
    """→ browser, visit(): the built dashboard with a stand-in API. args: dist, chrome, webkit"""
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def do_GET(self):
            # a film is asked for in parts, as nginx sends it: Safari plays none that only comes whole
            part = re.match(r'bytes=(\d+)-(\d*)$', self.headers.get('Range', ''))
            if not part or not self.path.split('?')[0].endswith('.mp4'):
                return super().do_GET()
            with open(self.translate_path(self.path), 'rb') as f:
                data = f.read()
            a, b = int(part[1]), min(int(part[2] or len(data) - 1), len(data) - 1)
            self.send_response(206)
            for k, v in (('Content-Type', 'video/mp4'), ('Accept-Ranges', 'bytes'), ('Content-Range', f'bytes {a}-{b}/{len(data)}'), ('Content-Length', str(b + 1 - a))):
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(data[a:b + 1])

    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    srv.daemon_threads = True
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    base = f'http://{"127.0.0.1" if args.webkit else HOST}:{port}/'

    browser = p.webkit.launch() if args.webkit else p.chromium.launch(executable_path=args.chrome, headless=True, args=[
        f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])

    def visit(coin, st, size=(375, 699), store=None, theme=None, holiday=None, wait='.ss-card', init=None, clock=None, at='', shares=None, ports=None, finger=False, says=None):
        """A dashboard; → page, with .posts (what it sent the API), .errs, .live(dict): a broadcast, .tell(type, dict):
        another message, .hang_up(): its connections closed. shares: what /api/hunt-shares says. clock: a time to stand at (page.clock moves it on); at: the end of the address;
        finger: on a phone, where a finger points; says: what else the API answers, by its path"""
        # no service worker: in Safari's engine what the page asks through one passes by the answers below
        ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, locale='en-US', service_workers='block', **({'has_touch': True, 'is_mobile': True} if finger else {}))
        keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_lang_v1': 'en',
                'ss_theme_v1': theme or ('cash' if coin == 'bch' else 'classic'), 'ss_performance_mode_v1': 'true', **(store or {})}
        ctx.add_init_script('for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);' % json.dumps(keep))
        if holiday:
            ctx.add_init_script(f"sessionStorage.setItem('ss_holiday_preview_v1', '{holiday}');")
        if init:
            ctx.add_init_script(init)
        ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
        ctx.route('https://**', lambda r: r.abort())
        page = ctx.new_page()
        page.posts, page.errs, socks = [], [], []
        if clock:
            page.clock.install(time=clock)
        answers = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress'], 'ok': True}, '/api/health/detailed': HEALTH,
                   '/api/ports': {'main': '3335' if coin == 'bch' else '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'sv2Pubkey': 'x', 'platform': 'umbrel', 'coin': coin, **(ports or {})},
                   '/api/health': {'status': 'healthy'}, '/api/stratum/health': {'status': 'healthy', 'ports': {}}, '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}, '/api/daily': {'days': []}, '/api/hunt-shares': shares or (hunt_shares(st) if coin == 'btc' else {'now': 0, 'names': [], 'shares': []})}
        answers.update(says or {})
        page.answers = answers

        def api(route):
            q = route.request
            path = q.url.split(f':{port}', 1)[-1].split('?')[0]
            if q.method == 'POST':
                page.posts.append((path, json.loads(q.post_data or '{}')))
            route.fulfill(status=200, content_type='application/json', body=json.dumps(answers.get(path, {'ok': True})))
        ctx.route('**/api/**', api)
        page.on('pageerror', lambda e: page.errs.append(str(e)[:200]))
        page.on('dialog', lambda d: d.accept())
        page.route_web_socket(re.compile(r'.*/api/ws.*|.*/ws$'), lambda s: socks.append(s))
        page.tell = lambda t, d: [s.send(json.dumps({'type': t, 'data': d})) for s in socks]
        page.live = lambda d: page.tell('STATE_UPDATE', d)
        page.hang_up = lambda: ([s.close() for s in socks], socks.clear())
        page.goto(base + at)
        page.wait_for_selector(wait, timeout=20000)
        page.wait_for_timeout(1200)
        return page
    return browser, visit


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--quick', action='store_true', help='three languages instead of all')
    args = ap.parse_args()

    with sync_playwright() as p:
        browser, visit = dashboard(p, args)

        ids = "() => [...document.querySelector('.ss-carousel').children].map((c) => { const k = c.querySelector('[data-lc]'); return k ? k.dataset.lc : (c.querySelector('.ss-card-chrome, .fade-in') || c).innerText.split('\\n').find((x) => x.length > 2) || ''; })"
        at = "(k) => { const c = document.querySelector('.ss-carousel'), e = c.querySelector(`[data-lc=\"${k}\"]`); const i = [...c.children].findIndex((x) => x.contains(e)); c.scrollTo({ left: (getComputedStyle(c).direction === 'rtl' ? -1 : 1) * i * c.clientWidth, behavior: 'instant' }); return i; }"
        NEW = ['network', 'hashweek', 'connections', 'luck', 'retarget', 'fleet', 'shares', 'best', 'near', 'trophies', 'luckrace', 'jumpers', 'health']

        print('[1] The cards there are')
        pg = visit('btc', state('btc'))
        have = pg.evaluate(ids)
        check('LoneStrike has 21 cards', len(have) == 21, have)
        check('the eleven of 3.9.37 and the two of 3.9.51 are all there', all(k in have for k in NEW), have)
        check('no page errors', not pg.errs, pg.errs)
        pg.context.close()
        pg = visit('bch', state('bch', found=True))
        have = pg.evaluate(ids)
        check('LoneStrike Cash has 20: no Difficulty Retarget', len(have) == 20 and 'retarget' not in have, have)
        net = pg.locator('[data-lc="network"]').inner_text()
        check("Cash: fees by the byte, and what waits against BCH's 32 MB", 'sat/B' in net and '32 MB' in net and 'sat/vB' not in net, net[-160:])
        check('Cash: no page errors', not pg.errs, pg.errs)
        pg.context.close()
        old = ['hashrate', 'stability', 'spswindows', 'effort', 'pulse']
        pg = visit('btc', state('btc'), store={'ss_visible_cards_v1': json.dumps(old), 'ss_card_order_v1': json.dumps(old + ['workers'])})
        have = pg.evaluate(ids)
        check('what was saved before: a card that joined another shows the one that has it now', have[1:4] == ['hashweek', 'shares', 'luck'] and len(have) == 5, have)
        pg.context.close()

        print('[2] Nothing runs over')
        for size in ((320, 568), (360, 640), (375, 699), (390, 780), (430, 932)):
            for coin, theme in (('btc', 'classic'), ('btc', 'steampunk'), ('bch', 'cash')):
                pg = visit(coin, {**state(coin, found=coin == 'bch', price=.12 if theme != 'steampunk' else None), 'networkStats': pulse()}, size, theme=theme)
                bad = pg.evaluate(LOOK)
                check(f'{size[0]}x{size[1]}, {theme}', not bad and not pg.errs, (bad + pg.errs)[:6])
                pg.context.close()
        # on a phone whose fields have the 16px it wants, in the room that the notch and the bar below leave; the whole key of SV2 stands there, too
        for size in ((375, 728), (390, 763), (320, 548)):
            for coin, theme, lang in (('bch', 'jade', 'en'), ('bch', 'cash', 'de'), ('bch', 'vault', 'ru'), ('btc', 'classic', 'en'), ('btc', 'steampunk', 'th')):
                pg = visit(coin, state(coin), size, theme=theme, store={'ss_lang_v1': lang}, finger=True, ports={'sv2Pubkey': '9bMxuZEoS6iXEP7pnZTTQd9ad4mwTULBhyGnBwpFgzLgJb5SWri'})
                if not args.webkit:
                    pg.evaluate(TALL); pg.wait_for_timeout(400)
                cut, card = [x for x in pg.evaluate(REACH) if size[0] > 320 or 'ss-strat' in x], pg.evaluate("() => { const e = document.querySelector('.ss-strat'); return [e.scrollHeight - e.clientHeight, e.querySelector('input').getBoundingClientRect().height]; }")
                check(f'{size[0]}x{size[1]}, {theme}, {lang}: nothing is cut off where nobody can scroll to it', not cut and not pg.errs, (cut + pg.errs)[:4])
                check('  and all of the Stratum card is there without scrolling', size[1] < 600 or card[0] <= 1, card)
                pg.context.close()
        for lang in (['de', 'ru', 'ar'] if args.quick else LANGS[1:]):
            for size in (((360, 640), (375, 699)) if lang in ('de', 'ru', 'ar') else ((360, 640),)):
                pg = visit('btc', {**state('btc', price=.12), 'networkStats': pulse()}, size, store={'ss_lang_v1': lang})
                bad = pg.evaluate(LOOK)
                check(f'in {lang}, {size[0]}x{size[1]}', not bad and not pg.errs, (bad + pg.errs)[:8])
                pg.context.close()

        for coin in ('btc', 'bch'):      # 3.9.72
            for where, size, store in (('the cards below each other', (390, 780), {'ss_carousel_enabled_v1': 'false'}), ('one at a time', (390, 780), {}), ('on a computer', (1280, 800), {})):
                pg = visit(coin, state(coin), size, store=store, wait='.ss-card, .ssdesk')
                n = pg.evaluate("[...document.querySelectorAll('*')].filter((e) => getComputedStyle(e).position === 'sticky').length")
                check(f'{coin}, {where}: the header stands still in Safari (nothing around it is clipped one way only)', n > 0 and pg.evaluate(ONE_WAY) == [], (n, pg.evaluate(ONE_WAY)))
                pg.context.close()

        print('[3] A new block')
        st = state('btc')
        pg = visit('btc', st)
        pg.evaluate(at, 'network')
        top = st['netBlocks'][0]['height']
        cells = "() => Object.fromEntries([...document.querySelectorAll('[data-lc=network] .lc-line')].map((c) => [c.querySelector('.lc-lab').textContent, c.querySelector('.lc-lab + div').textContent]))"
        # 3.9.45: a week of blocks, as mempool.space has it, with the last day beside it. However far that one is from it:
        # Gavin had 1084 in the big letters where everybody else said 876 (3.9.54)
        c = pg.evaluate(cells)
        check("the network's hashrate over a week, and the last day's beside it", c.get('Net Hashrate · 7d') == '1060 EH/s24h 974', c)
        pg.live({'network': {**st['network'], 'hashrate': 8.7605e20, 'hashrateOver': 'week', 'hashrateWeek': 8.7605e20, 'hashrateDay': 1.084e21}})
        pg.wait_for_timeout(700)
        c = pg.evaluate(cells)
        check('  and it stays that way when the day is far from it', c.get('Net Hashrate · 7d') == '876 EH/s24h 1084', c)
        pg.live({'network': {'height': top, 'difficulty': 1.4829e14, 'hashrate': 9e20, 'hashrateOver': None, 'hashrateWeek': 9e20, 'hashrateDay': 9e20}})
        pg.wait_for_timeout(700)
        c = pg.evaluate(cells)
        check("  and as it is from a node that can't say", c.get('Net Hashrate') == '900 EH/s', c)
        pg.live({'network': st['network']})
        check('the newest is the first, with its pool', pg.locator('[data-train]').get_attribute('data-train') == str(top) and 'Foundry USA' in pg.locator('[data-lc="network"]').inner_text())
        since = int(pg.locator('[data-since]').get_attribute('data-since'))
        now = int(time.time())
        pg.live({'netBlocks': [{'height': top + 1, 'hash': 'f' * 64, 'timestamp': now, 'ts': now * 1000, 'pool': 'Solo CK', 'txCount': 10}] + st['netBlocks'][:29]})
        pg.wait_for_function('(h) => document.querySelector("[data-train]").dataset.train === h', arg=str(top + 1), timeout=5000)
        try:                                                 # it starts a moment after the new number is there (an effect sets it off), and takes 1.9 s
            pg.wait_for_function("() => document.querySelector('.lc-roll') && document.querySelector('.lc-car.in')", timeout=1800, polling=20); rolls = True
        except Exception:                                    # noqa: BLE001 -- said by the check
            rolls = False
        check('the next one rolls in from the side', rolls)
        pg.wait_for_timeout(2300)
        check('and stands still after that', pg.locator('.lc-roll').count() == 0)
        check('the clock starts again', since > 100 and int(pg.locator('[data-since]').get_attribute('data-since')) < 30, since)

        pg.evaluate(at, 'near')
        steps = pg.locator('[data-rose]').get_attribute('data-rose')
        pg.live({'snapshots': {'closestCalls': [{'workerName': st['workers'][5]['name'], 'diff': 2.2e12, 'ts': now * 1000, 'minerType': 'Bitaxe Gamma'}] + st['snapshots']['closestCalls'], 'blockEffort': []}})
        for _ in range(20):
            pg.wait_for_timeout(300)
            first = pg.locator('[data-near="0"]').inner_text()
            if 'bitaxe' in first:
                break
        check('a new near strike shows on an open page, and the rest of the card stays', 'bitaxe' in first and '2.20 T' in first and steps and pg.locator('[data-rose]').get_attribute('data-rose') == steps, (first, steps))

        print('[4] The price of a kWh')
        pg.evaluate(at, 'fleet')
        check('until it knows, the card asks', pg.locator('[data-price-form]').count() == 1 and pg.locator('[data-cost]').count() == 0)
        pg.fill('#lc-kwh', '0,12x')
        check('only a number goes in', pg.input_value('#lc-kwh') == '0,12', pg.input_value('#lc-kwh'))
        pg.click('[data-price-form] button')
        pg.wait_for_timeout(300)
        check('it is saved with the API', ('/api/config', {'kwhPrice': '0,12'}) in pg.posts, pg.posts)
        pg.live({'kwhPrice': .12})
        pg.wait_for_selector('[data-cost]', timeout=4000)
        cost, watts = pg.locator('[data-cost]').inner_text(), sum(r[3] for r in RIGS)
        check("the day's cost", cost == f'${watts * .024 * .12:.2f}', cost)
        jth = pg.locator('[data-lc="fleet"] .lc-stats b').nth(1).inner_text()
        check('J/TH: all the watts over all the hashrate', jth == f'{watts / (sum(r[1] for r in RIGS) / 1e12):.1f}', jth)
        rows = pg.eval_on_selector_all('[data-rig]', '(l) => l.map((e) => e.dataset.rig.split(".").pop())')
        check('the most efficient first', rows == ['bitaxe', 'nerdqaxe', 'octaxe', 'avalon-q', 's19xp', 'avalon-nano'], rows)

        print('[5] Top Miners, and a tap on a miner')
        pg.evaluate(at, 'best')
        steps = pg.eval_on_selector_all('.lc-step', '(l) => l.map((e) => [e.dataset.place, e.innerText])')
        check('second, first and third stand side by side', [s[0] for s in steps] == ['2', '1', '3'] and 's19xp' in steps[1][1] and '41.20 G' in steps[1][1], steps)
        pg.click('.lc-step[data-place="1"] button')
        pg.wait_for_timeout(200)
        check("⟲ on a step resets that miner's best", any(q == '/api/reset-best-diff' and b.get('worker', '').endswith('.s19xp') for q, b in pg.posts), pg.posts)
        pg.locator('[data-lc="best"] .lc-h button').click()
        pg.wait_for_timeout(200)
        check('Reset All resets every one', ('/api/reset-best-diff', {}) in pg.posts, pg.posts)
        pg.locator('.lc-step[data-place="1"] .art').click()
        pg.wait_for_timeout(500)
        opened = pg.evaluate("() => [...document.querySelectorAll('div')].some((d) => getComputedStyle(d).position === 'fixed' && /s19xp/.test(d.innerText || '') && /Copy Workername|Miner IP|Aliases|Best Diff|BEST DIFF|Display Name/i.test(d.innerText))")
        check('a tap on a miner opens it', opened)
        check('no page errors so far', not pg.errs, pg.errs)
        pg.context.close()

        print('[6] System Health')
        pg = visit('btc', state('btc'))
        pg.evaluate(at, 'health')
        lamps = pg.eval_on_selector_all('[data-check]', '(l) => l.map((e) => e.dataset.check + e.dataset.status)')
        check('six lamps, all green', len(lamps) == 6 and all(x.endswith('green') for x in lamps), lamps)
        gauges = pg.eval_on_selector_all('[data-gauge]', '(l) => l.map((e) => [e.dataset.gauge, e.innerText + (e.querySelector("[role=img]") || {}).ariaLabel])')
        check('four gauges: disk, memory, share, block', [x[0] for x in gauges] == ['disk', 'memory', 'share', 'block'] and '39%' in gauges[0][1] and '212 MB' in gauges[1][1], gauges)
        pg.locator('[data-lc="health"]').click()
        pg.wait_for_timeout(500)
        check('a tap opens the details', pg.evaluate("() => /3\\.9\\.37/.test([...document.querySelectorAll('div')].filter((d) => getComputedStyle(d).position === 'fixed').map((d) => d.innerText).join(' '))"))
        pg.context.close()

        print('[7] A small crew')
        for n in (1, 2, 3):
            pg = visit('btc', state('btc', crew=n), theme='steampunk')
            check(f'{n}: shown large, nothing runs over', pg.locator('[data-hero]').count() == n and not pg.evaluate(LOOK) and not pg.errs, (pg.locator('[data-hero]').count(), pg.evaluate(LOOK)[:4], pg.errs))
            free = pg.locator('.lc-step[data-free]').count()
            check(f'{n}: the podium keeps its three steps', free == 3 - n and pg.locator('.lc-step').count() == 3, free)
            pg.context.close()
        # 3.9.54: "Last share" counts by the second and starts over with each share the pool tells of. It said how old the
        # pool's own file was, "47s" with a share every five seconds
        for coin, n in (('btc', 1), ('bch', 3), ('btc', 6)):
            st, at_ = state(coin, crew=n), int(time.time() * 1000)
            for w in st['workers']:
                w['lastSeen'] = at_ - 46000
            pg = visit(coin, st, size=(375, 812))
            old = lambda: [int(x) for x in re.findall(r'\b(\d+)s\b', pg.locator('[data-lc="crew"]').first.inner_text() if n < 4 else pg.evaluate("() => [...document.querySelectorAll('.ss-card-chrome')].find((e) => /the crew/i.test(e.innerText)).innerText"))]      # noqa: B023, E731
            tell_ = lambda i: (lambda t: pg.tell('SHARES', {'now': t, 'w': [[st['workers'][i]['name'], t]]}))(int(time.time() * 1000))      # noqa: B023, E731
            a = old()
            pg.wait_for_timeout(2100)
            b = old()
            tell_(0)
            pg.wait_for_timeout(200)
            c = old()
            pg.wait_for_timeout(2100)
            d = old()
            tell_(0)
            pg.wait_for_timeout(200)
            e = old()
            check(f'{coin}, {n} miners: the last share counts, and starts over with the next', len(a) == n and all(1 <= y - x <= 4 for x, y in zip(a, b)) and c[0] <= 1 and 1 <= d[0] <= 4 and e[0] <= 1 and all(x > 45 for x in c[1:] + e[1:]) and not pg.errs, (a, b, c, d, e, pg.errs))
            pg.context.close()
        pg = visit('btc', state('btc', crew=4))
        tot = pg.locator('[data-crew-totals]').inner_text()
        check('four: a list, and their totals under it', pg.locator('[data-hero]').count() == 0 and '239' in tot and '4,943' in tot and '68°' in tot, tot)
        pg.context.close()

        print('[8] The case')
        pg = visit('btc', state('btc'))
        case = pg.locator('.lc-case')
        check('empty until the first block, with a plate for it', case.get_attribute('data-case') == '0' and 'RESERVED FOR YOUR FIRST BLOCK' in case.inner_text().upper(), case.inner_text())
        pg.context.close()
        st = state('btc', found=True)
        pg = visit('btc', st)
        case = pg.locator('.lc-case')
        check('the block you found stands in it', case.get_attribute('data-case') == '1' and '#950,101' in case.inner_text() and pg.locator('[data-trophy="main"]').count() == 1, case.inner_text())
        link = pg.locator('[data-lc="jumpers"] .ls-block-found a').get_attribute('href')
        check('with its link', st['blocks'][0]['hash'] in link, link)
        lost = pg.locator('[data-lc="jumpers"] .ls-block-lost').inner_text()
        check('a lost block is listed in red, with why', 'Block 950,001 lost' in lost and 'stale-prevblk' in lost, lost)
        check('Hot Streak has its bar', pg.locator('[data-effort="61.3"]').count() == 1)
        pg.context.close()
        # 3.9.63: a block that paid the owner's address and that another pool had found stood there as found, and was counted
        st = state('bch')
        st['blocksElsewhere'] = [{'height': 983934, 'hash': 'd1' * 32, 'timestamp': int(time.time() * 1000) - 8 * HOUR, 'external': True}]
        pg = visit('bch', st)
        card, row = pg.locator('[data-lc="jumpers"]'), pg.locator('[data-elsewhere="983934"]')
        check('Cash: one that another pool found is listed as that, and not counted', row.count() == 1 and 'found on another pool, paid to you' in row.inner_text() and '8h' in row.inner_text() and '0 TOTAL' in card.inner_text().upper()
              and pg.locator('.lc-case').get_attribute('data-case') == '0' and not [x for x in pg.evaluate(LOOK) if x.startswith('jumpers')], (row.count() and row.inner_text(), pg.evaluate(LOOK)))
        check('  with its link', 'd1' * 32 in (row.locator('a').get_attribute('href') or ''), row.inner_html())
        one = dict(st, blocks=[{'height': 982646, 'hash': 'a6' * 32, 'timestamp': int(time.time() * 1000) - 9 * DAY, 'ts': int(time.time() * 1000) - 9 * DAY}])
        pg.live(one)
        pg.wait_for_timeout(300)
        had = pg.locator('[data-lc="jumpers"] .ls-block-found').count()
        pg.live(dict(st, blocks=[]))
        pg.wait_for_timeout(300)
        check('  one that is taken back goes while the page is open', had == 1 and pg.locator('[data-lc="jumpers"] .ls-block-found').count() == 0 and not pg.errs, (had, pg.errs))
        pg.context.close()

        print('[9] Nothing yet')
        for coin in ('btc', 'bch'):
            pg = visit(coin, {**EMPTY})
            bad = pg.evaluate(LOOK)
            check(f'{coin}: every card stands, with no page errors', not pg.errs and not bad and pg.locator('.lc').count() >= 9, (pg.errs, bad[:5], pg.locator('.lc').count()))
            check(f'{coin}: no card failed', pg.locator('text=/something went wrong|card error/i').count() == 0)
            pg.context.close()

        print('[10] On a computer')
        pg = visit('btc', state('btc'), (1440, 900), store={'ss_desktop_card_mode_v1': 'true'})
        cells = pg.eval_on_selector_all('.ss-desktop-card-grid > .ss-card', "(l) => l.filter((e) => e.querySelector('.lc')).map((e) => [e.querySelector('.lc').dataset.lc, Math.round(e.getBoundingClientRect().height - e.querySelector('.lc').getBoundingClientRect().height), Math.round(e.querySelector('.lc').getBoundingClientRect().height)])")
        check('each card fills its row', len(cells) == 13 and all(abs(d) <= 2 and h >= 540 for _, d, h in cells), cells)
        bad = pg.evaluate(LOOK)
        check('nothing runs over', not bad and not pg.errs, (bad + pg.errs)[:5])
        pg.context.close()

        print('[11] Firepower, the first card')
        FIRE = """() => { const k = document.querySelector('[data-fire-chart]'), c = k.closest('.ss-card-chrome'), r = c.getBoundingClientRect(), p = c.querySelector('[data-card-piece], [data-card-tree]'), q = p && p.getBoundingClientRect(),
          low = [...c.querySelectorAll('button[aria-pressed]')].pop().getBoundingClientRect().bottom;
          return { chart: Math.round(k.getBoundingClientRect().height), line: !!k.querySelector('.recharts-area-curve'), under: Math.round(r.bottom - low), piece: q ? [Math.round(q.height), q.top >= low - 2, q.bottom <= r.bottom + 1] : null }; }"""
        fire = state('btc')
        fire['hashrate'] = {**fire['hashrate'], 'averages': {k: fire['hashrate']['current'] * f for k, f in (('hr1m', 1.004), ('hr5m', 1.002), ('hr15m', 1), ('hr1h', .998), ('hr6h', .994), ('hr24h', .986), ('hr1d', .986), ('hr7d', .979))}}
        for size, least in (((375, 699), 150), ((430, 932), 240)):
            pg = visit('btc', fire, size)
            pg.wait_for_selector('[data-fire-chart] .recharts-area-curve', state='attached', timeout=8000)      # drawn a moment after the card, once it is measured
            got = pg.evaluate(FIRE)
            check(f'{size[0]}x{size[1]}: the chart and the averages go down to its foot', got['line'] and got['chart'] >= least and got['under'] <= 34 and not got['piece'], got)
            pg.context.close()
        for look in ('christmas', 'halloween'):
            pg = visit('btc', fire, store={'ss_performance_mode_v1': 'false'}, theme='holidays', holiday=look)
            pg.wait_for_timeout(1200)
            got = pg.evaluate(FIRE)
            check(f'{look}: its centerpiece stands under them', got['line'] and got['chart'] >= 95 and bool(got['piece']) and got['piece'][0] >= 80 and got['piece'][1] and got['piece'][2], got)
            pg.context.close()

        # Gavin's own numbers after a rental: every bar but the last two was empty
        print('[11b] the averages after a rental')
        after = state('btc')
        weeks = [{'ts': int(time.time() * 1000) - (2016 - i) * 300000, 'hr': (22e15 if 1500 < i < 1540 or 1800 < i < 1830 else 5.2e12 + (i % 9) * 6e10)} for i in range(2016)]
        his = {'hr1m': 5.49e12, 'hr5m': 4.84e12, 'hr15m': 4.68e12, 'hr1h': 5.42e12, 'hr6h': 5.39e12, 'hr24h': 694e12, 'hr1d': 694e12, 'hr7d': 777e12}
        after['hashrate'] = {'current': 6.51e12, 'peak': 6.87e12, 'week': weeks, 'history': weeks[-288:], 'averages': his}
        after['pool'] = {**after.get('pool', {}), 'hashrateWindows': his, 'hashrateWindowPct': {k: v / 7.77e12 for k, v in his.items()}}
        pg = visit('btc', after, (430, 932))
        bars = pg.evaluate("() => [...document.querySelectorAll('[data-avg]')].map((e) => [e.dataset.avg, Math.round(100 * e.getBoundingClientRect().width / e.parentElement.clientWidth), e.classList.contains('ls-over')])")
        check('Firepower: the miners at home have their bars', len(bars) == 7 and all(45 <= b[1] <= 68 and not b[2] for b in bars[:5]), bars)
        check('  and the day and the week run off the scale, drawn broken', all(b[1] >= 99 and b[2] for b in bars[5:]), bars)
        pg.evaluate(at, 'hashweek')
        pg.wait_for_timeout(800)
        rows = pg.evaluate("() => [...document.querySelectorAll('.lc-avg .lc-row')].map((r) => { const i = r.querySelector('.lc-bar i'); return [Math.round(100 * i.getBoundingClientRect().width / i.parentElement.clientWidth), i.classList.contains('ls-over'), r.querySelector('.lc-pct').textContent]; })")
        check('Hashrate, 7 days: the same, and how many times', [r[2] for r in rows] == ['100%', '88%', '85%', '99%', '98%', '126×', '142×'] and [r[1] for r in rows] == [False] * 5 + [True] * 2 and all(55 <= r[0] <= 68 for r in rows[:5]), rows)
        steady = pg.locator('[data-lc="hashweek"] .lc-hr').inner_text()
        check('  and they are as steady as they were', float(re.search(r'([\d.]+)%', steady).group(1)) > 90, steady)
        words = "() => document.querySelector('[data-lc=\"hashweek\"]').textContent.toLowerCase().includes('of your peak')"
        check('  no longer called a part of the peak', not pg.evaluate(words))
        pg.context.close()
        same = {k: (3.2 if k in ('hr24h', 'hr1d', 'hr7d') else 5.4) * 1e12 for k in his}
        plain = {**after, 'hashrate': {**after['hashrate'], 'averages': same}, 'pool': {**after['pool'], 'hashrateWindows': same}}
        pg = visit('btc', plain, (430, 932))
        check('  as they are in a week without one', pg.evaluate(words))
        pg.context.close()
        read = "() => ({ title: document.querySelector('.gauges').parentElement.querySelector('.zlabel').textContent, says: [...document.querySelectorAll('.gauge .gp')].map((e) => e.textContent), cut: [...document.querySelectorAll('.gauge svg')].map((e) => e.children.length > 2) })"
        for st, says, cut, title in ((after, ['100%', '88%', '85%', '99%', '98%', '126×', '142×'], [False] * 5 + [True] * 2, 'Hashrate Windows'), (plain, ['100%'] * 5 + ['59%'] * 2, [False] * 7, 'Hashrate Windows — % of Pool Peak')):
            pg = visit('btc', st, (1440, 900), wait='.gauges')
            got = pg.evaluate(read)
            check('a computer: the same on its gauges' if st is after else '  and as ever without a rental', got == {'title': title, 'says': says, 'cut': cut}, got)
            pg.context.close()

        # "should the 7 day hash rate have a color code?" and "Why is this duplicated?" (Gavin, Dec 24)
        print("[11c] the week's colours, two numbers after the point, and nothing said twice")
        now = int(time.time() * 1000)
        noon = now - now % HOUR
        slow = {k: 1 + .06 * math.sin(k * 1.7) for k in range(170)}

        def his(t):
            back = (noon - t) / HOUR
            if 50 < back <= 54:
                return 20e15
            if 5.2 < back <= 5.6 or 30 < back <= 31:      # a short dip, and a whole hour
                return 3e12
            return 5e12 * slow[int((now - t) // HOUR) % 170]
        colour = state('btc')
        colour['hashrate'] = {**colour['hashrate'], 'current': 5.04e12, 'week': [{'ts': t, 'hr': his(t)} for t in range(now - 160 * HOUR, now, 5 * MIN)], 'averages': {'hr1m': 3.78e12, 'hr5m': 3.98e12, 'hr15m': 4.87e12, 'hr1h': 4.84e12, 'hr6h': 5.18e12, 'hr24h': 5.27e12, 'hr7d': 571e12}}
        KEY = """() => { const c = document.querySelector('[data-lc="hashweek"]'), own = (e) => getComputedStyle(e.querySelector('b') && getComputedStyle(e.querySelector('b')).display !== 'none' ? e.querySelector('b') : e).backgroundColor;
          const sq = [...c.querySelectorAll('.lc-key i')], cell = (k) => c.querySelector('.lc-week > i.' + k), strip = c.querySelector('.lc-week > i.part');
          return { squares: sq.map(own), words: c.querySelector('.lc-key').innerText.toLowerCase().split(/\\s+/).filter(Boolean), dip: cell('dip') && own(cell('dip')), burst: cell('burst') && own(cell('burst')), bursts: c.querySelectorAll('.lc-week > i.burst').length,
            dips: c.querySelectorAll('.lc-week > i.dip').length, parts: c.querySelectorAll('.lc-week > i.part').length, strip: strip && getComputedStyle(strip, '::after').backgroundColor, rows: c.querySelectorAll('[data-dip]').length, avg: [...c.querySelectorAll('.lc-avg .lc-row')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()) }; }"""
        pg = visit('btc', colour)
        k = pg.evaluate(KEY)
        check('the key: five squares from less to more, a dip and a spike', len(k['squares']) == 7 and k['words'] == ['less', 'more', 'dip', 'spike'], k)
        check('  in the colours the hours have', k['dip'] == k['squares'][5] and k['burst'] == k['squares'][6], k)
        check('a short dip leaves its mark on its hour, as the list below has it', k['dips'] >= 1 and 1 <= k['parts'] <= 2 and k['strip'] == k['squares'][5] and k['rows'] >= 2, k)
        check("the averages are Firepower's, not the pool's since it last started", any('571 TH/s' in r and r.startswith('7D') for r in k['avg']) and any('5.27 TH/s' in r and r.startswith('1D') for r in k['avg']), k['avg'])
        check('nothing runs over', not pg.evaluate(LOOK), pg.evaluate(LOOK)[:4])
        pg.context.close()

        def lab(rgb):
            r = [x / 255 for x in rgb]
            r = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in r]
            f = [t ** (1 / 3) if t > .008856 else 7.787 * t + 16 / 116 for t in ((.4124 * r[0] + .3576 * r[1] + .1805 * r[2]) / .95047, .2126 * r[0] + .7152 * r[1] + .0722 * r[2], (.0193 * r[0] + .1192 * r[1] + .9505 * r[2]) / 1.08883)]
            return 116 * f[1] - 16, 500 * (f[0] - f[1]), 200 * (f[1] - f[2])
        looks = [('btc', t, None) for t in ('classic', 'galaxy', 'matrix', 'synth', 'arctic', 'blood', 'paper', 'emerald', 'sapphire', 'steampunk')] + [('bch', t, None) for t in ('cash', 'steampunk', 'greenback', 'vault', 'roll', 'jade')]
        if not args.webkit:
            looks += [('btc', 'holidays', h) for h in ('newyear', 'valentines', 'stpatricks', 'easter', 'memorial', 'july4', 'laborday', 'halloween', 'thanksgiving', 'christmas', 'lunarnewyear', 'pizzaday', 'diwali', 'muertos', 'midautumn', 'beach', 'tropical', 'fireflies')]
        close, twice, digits, alike = [], [], [], []
        # 3.9.62: what is fine, what is a warning, and what is wrong. A warning was in the look's main color, which in
        # LoneStrike Cash and in Matrix is the very green of "all is well"
        # measured where the lamp is: Greenback's cards are light, with darker colors than the page around them
        LAMPS = """() => { const l = document.querySelector('.ss-status-dot-amber'), e = (l ? l.parentElement : document.body).appendChild(document.createElement('i')), c = ['green', 'warm', 'red'].map((k) => { e.style.color = `var(--${k})`; return getComputedStyle(e).color; }); e.remove();
          return { c, lamp: l && getComputedStyle(l, '::before').backgroundColor }; }"""
        for app, theme, holiday in looks:
            st = {**state(app), 'hashrate': {**state(app)['hashrate'], 'current': 238.05e12}}
            st['workers'] = [{**w, 'health': 'amber' if i == 1 else 'green'} for i, w in enumerate(st['workers'])]
            pg = visit(app, st, theme=theme, holiday=holiday)
            more, dip, spike = [lab([float(x) for x in re.findall(r'[\d.]+', c)[:3]]) for c in pg.evaluate(KEY)['squares'][4:]]
            for a, b, what in ((more, dip, 'more and dip'), (more, spike, 'more and spike'), (dip, spike, 'dip and spike')):
                far = sum((x - y) ** 2 for x, y in zip(a, b)) ** .5
                if far < 26:
                    close.append((app, holiday or theme, what, round(far)))
            its = pg.evaluate(LAMPS)
            fine, warn, bad = [lab([float(x) for x in re.findall(r'[\d.]+', c)[:3]]) for c in its['c']]
            for a, b, what in ((fine, warn, 'fine and warning'), (warn, bad, 'warning and wrong'), (fine, bad, 'fine and wrong')):
                far = sum((x - y) ** 2 for x, y in zip(a, b)) ** .5
                if far < 26:
                    alike.append((app, holiday or theme, what, round(far)))
            if its['lamp'] != its['c'][1]:
                alike.append((app, holiday or theme, 'the lamp of a miner in trouble', its['lamp'], its['c'][1]))
            fire_card = "() => document.querySelector('[data-fire-chart]').closest('.ss-card-chrome')"
            if theme not in ('steampunk', 'greenback', 'vault', 'roll', 'jade'):
                pg.wait_for_timeout(900)
                big = pg.evaluate(f"() => ({fire_card})().innerText")
                if '238.05' not in big:
                    digits.append((app, holiday or theme, big[:60]))
            if app == 'bch':
                says = pg.evaluate("() => document.querySelector('[data-closest-strike]').textContent")
                if says.count('41.2G') != 1 or says.count('7.37%') != 1:
                    twice.append((theme, says.count('41.2G'), says.count('7.37%')))
            pg.context.close()
        check(f'in all {len(looks)} looks the colours of the key can be told apart', not close, close)
        check('  and so can a miner that is fine, one with a warning and one in trouble', not alike, alike)
        check('two numbers after the point in the plain ones, too', not digits, digits)
        check('Closest Strike says its number and its part of a block once', not twice, twice)
        pg = visit('btc', {**colour, 'hashrate': {**colour['hashrate'], 'current': 22.81e15}}, (1440, 900), wait='.fp-num')
        pg.wait_for_timeout(600)
        big = pg.locator('.fp-num').first.inner_text().replace('\xa0', ' ')
        check('on a computer as well, with its unit', re.sub(r'\s+', ' ', big).strip() == '22.81 PH/s', big)
        pg.context.close()

        # "Can we make the globe bigger? so it fits just inside the screen space without
        # clipping/cutting?" (Gavin, Dec 23)
        print('[12] Pulse on a phone: as wide as the card, and every word in its place')
        PULSE = """() => { const lp = document.querySelector('.lp'), c = lp.closest('.ss-card-chrome').getBoundingClientRect(), v = lp.querySelector('.lp-view').getBoundingClientRect(), steam = /steam/.test(document.documentElement.dataset.theme), globe = lp.dataset.view === 'globe', bad = [], R = [];
          const k = Math.min(v.width * .985 / 724, v.height * .985 / 872), wide = !globe ? v.width : steam ? 720 * k : Math.min(v.width, v.height) * .92, foot = [v.left + v.width / 2 - 206 * k, v.left + v.width / 2 + 206 * k], base = v.top + v.height / 2 + 318 * k;
          const walk = document.createTreeWalker(lp, 4), rg = document.createRange(); while (walk.nextNode()) { const t = walk.currentNode.textContent.trim(); if (!t) continue; rg.selectNodeContents(walk.currentNode); const r = rg.getBoundingClientRect(); if (r.width) R.push([t.slice(0, 24), r.left, r.top, r.right, r.bottom, walk.currentNode.parentElement]); }
          for (const [t, l, y, r, b] of R) { if (l < c.left + 8 || r > c.right - 8 || b > c.bottom - 8) bad.push([t, 'over the edge']); if (globe && steam && y < v.bottom - 6 && b > base && l < foot[1] + 3 && r > foot[0] - 3) bad.push([t, 'on the stand']); }
          for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j]; if (a[5] === b[5] || a[5].contains(b[5]) || b[5].contains(a[5])) continue; if (Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1 && Math.min(a[4], b[4]) - Math.max(a[2], b[2]) > 3) bad.push([a[0], 'over', b[0]]); }
          return { part: Math.round(100 * wide / c.width), inside: [Math.round(v.left - c.left), Math.round(c.right - v.right)], bad }; }"""
        for app, theme, view, least in (('btc', 'steampunk', 'globe', (68, 88, 90)), ('bch', 'steampunk', 'block', (90, 90, 90)), ('btc', 'classic', 'globe', (68, 84, 86)), ('bch', 'cash', 'globe', (68, 84, 86))):
            for lang in ('en', 'pt', 'ar', 'de'):
                st = state(app)
                st['networkStats'] = {'enabled': True, 'pools': 128, 'hashrate': 4.084e14, 'workers': 1024, 'peers': [{'pubkey': str(i) * 64, 'hashrate': 6e13, 'workers': 3} for i in range(6)], 'relayStatus': {}, 'versions': {}}
                pg = visit(app, st, (320, 568), theme=theme, store={'ss_lang_v1': lang, 'ss_pulse_anim_v1': view, 'ss_performance_mode_v1': 'false'})
                pg.evaluate("() => { const c = document.querySelector('.ss-carousel'), i = [...c.children].findIndex((k) => k.querySelector('.lp')); c.scrollTo({ left: (getComputedStyle(c).direction === 'rtl' ? -1 : 1) * i * c.clientWidth, behavior: 'instant' }); }")
                for size, part in zip(((320, 568), (375, 699), (430, 932)), least):
                    pg.set_viewport_size({'width': size[0], 'height': size[1]})
                    for _ in range(40):              # the row of cards takes its new height a while after the window: long, where a computer draws the globe itself
                        pg.wait_for_timeout(300)
                        got = pg.evaluate(PULSE)
                        fits = got['part'] >= part and min(got['inside']) >= 4 and not got['bad']
                        if fits:
                            break
                    check(f'{app} {theme} {view}, {lang}, {size[0]}x{size[1]}: {got["part"]}% of the card, nothing cut or over anything', fits, got)
                pg.context.close()

        # the hash rain was drawn seventy times over to have one picture of it (1.4 million strokes in
        # a large window), and Safari stood still for as long as that took
        print('[13] Performance Mode is light: the Hunt draws its one picture once')
        COUNT = "window.__drawn = 0; for (const k of ['fillText', 'fillRect', 'drawImage', 'stroke', 'fill']) { const f = CanvasRenderingContext2D.prototype[k]; CanvasRenderingContext2D.prototype[k] = function (...a) { window.__drawn++; return f.apply(this, a); }; }"
        for coin, size in (('btc', (375, 699)), ('bch', (375, 699)), ('btc', (1920, 1080))):
            for anim in ('ticker', 'noncefield', 'lightning', 'pickaxe'):
                pg = visit(coin, state(coin), size, store={'ss_hunt_anim_v1': anim}, init=COUNT, wait='.ss-card' if size[0] < 600 else '.ssdesk .viewport')
                pg.wait_for_timeout(900)
                n = pg.evaluate('window.__drawn')
                check(f'{coin} at {size[0]}x{size[1]}, {anim}: {n} strokes', 0 < n < size[0] * size[1] / 35, n)
                pg.context.close()
        for look, turns in (('true', 0), ('false', 2)):
            pg = visit('bch', state('bch'), theme='greenback', store={'ss_performance_mode_v1': look})
            n = pg.evaluate("() => document.getAnimations().filter((a) => a.animationName === 'lsTurn' && a.effect.target === document.body && a.playState === 'running').length")
            check(f"Greenback's rosettes {'rest in Performance Mode' if not turns else 'turn otherwise'}", n == turns, n)
            pg.context.close()
        # 60% of a processor core for the Hash Ticker alone, three times any other card (3.9.51): several
        # hundred letters were set as text sixty times a second. Now they are drawn once, on a sheet
        print('[14] The Hash Ticker: the graphics card draws it, and it looks as it did')
        pg = visit('btc', state('btc'), theme='classic', init=COUNT, store={'ss_hunt_anim_v1': 'ticker', 'ss_performance_mode_v1': 'false'})
        pg.evaluate("() => document.querySelector('[data-hunt-view]').scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' })")
        SEEN = "() => { const g = document.querySelector('[data-hunt-rain]'), s = getComputedStyle(g); return { drawn: window.__drawn, card: s.display !== 'none' && s.visibility !== 'hidden' && g.width > 200 }; }"
        pg.wait_for_timeout(2500)
        a = pg.evaluate(SEEN)
        pg.wait_for_timeout(2000)
        b = pg.evaluate(SEEN)
        check(f'it falls, and next to nothing is drawn on a plain canvas: {(b["drawn"] - a["drawn"]) / 2:.0f} strokes a second (they were tens of thousands)', b['card'] and (b['drawn'] - a['drawn']) / 2 < 900, [a, b])
        pg.evaluate("() => document.querySelector('[data-hunt-rain]').getContext('webgl').getExtension('WEBGL_lose_context').loseContext()")
        pg.wait_for_timeout(900)
        c = pg.evaluate(SEEN)
        pg.wait_for_timeout(1000)
        d = pg.evaluate(SEEN)
        check('and where the graphics card is taken away, the plain canvas goes on with it', not d['card'] and d['drawn'] - c['drawn'] > 1500, [c, d])
        check('without an error', not pg.errs, pg.errs)
        pg.context.close()
        # the same strands and new shares, as plain text, from the sheet, and by the graphics card
        SAME = r"""async () => { const R = window.__rain, W = 340, H = 240, pal = R.RAIN_PLAIN, out = {}, bold = (s) => `700 ${s}px "JetBrains Mono", monospace`; await Promise.all([document.fonts.load(R.RAIN.font), document.fonts.load(bold(14))]); await document.fonts.ready;
          let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, coin = (g, x, y, s) => { g.save(); g.fillStyle = '#F7931A'; g.fillRect(x - s / 2, y, s, s); g.restore(); };
          for (const dpr of [1, 2, 3, 1.5]) {
            const whole = (v) => Math.round(v * dpr) / dpr, hash = (n) => '0'.repeat(7) + Array.from({ length: n - 7 }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join('');
            const columns = Array.from({ length: 17 }, (_, c) => ({ x: whole(10 + c * 20), drops: [0, 1].map((k) => ({ y: whole(rnd() * 90 - 60 + k * 170), chars: hash(10 + Math.floor(rnd() * 5)) })) })), fresh = R.LARGE.map((s, k) => ({ x: whole(60 + k * 110), y: whole(-40 + k * 25), chars: hash(12), zeros: 7, size: k, shown: 1, a: 1 }));
            const pic = () => { const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); const g = c.getContext('2d', { willReadFrequently: true }); g.setTransform(dpr, 0, 0, dpr, 0, 0); return [c, g]; };
            const [, was] = pic(), light = pal.head.map((v) => Math.round(v + (255 - v) * 0.25)); was.fillStyle = pal.bg; was.fillRect(0, 0, W, H); was.font = R.RAIN.font; was.textBaseline = 'top'; was.textAlign = 'center';
            for (const col of columns) for (const d of col.drops) for (let i = 0, n = d.chars.length; i < n; i++) { const a = i === n - 1 ? 0.9 : (1 - ((n - 1 - i) / n) * 0.85) * 0.6; was.fillStyle = `rgba(${i === n - 1 ? pal.head : pal.trail},${a})`; was.fillText(d.chars[i], col.x, d.y + i * 11); }
            for (const f of fresh) {
              const s = R.LARGE[f.size], step = s * 1.02, n = f.chars.length, y = (i) => whole(f.y + i * step), wide = 2 * Math.ceil(s * 0.72 * dpr / 2) / dpr + 7, glow = () => { was.shadowColor = `rgba(${pal.gold},0.8)`; was.shadowBlur = 6 * dpr * (s / 14) * 0.8; };
              was.shadowBlur = 0; was.fillStyle = pal.bg.replace(/[\d.]+\)$/, '0.84)'); was.fillRect(whole(f.x - wide / 2), y(0) - 4, wide, y(n + 1) - y(0) + 6); was.font = bold(s);
              for (let i = 0; i < n; i++) { if (i < f.zeros) { glow(); was.fillStyle = `rgb(${pal.gold})`; } else { was.shadowBlur = 0; was.fillStyle = `rgb(${light})`; } was.fillText(f.chars[i], f.x, y(i)); } glow(); coin(was, f.x, y(n), s); was.shadowBlur = 0;
            }
            const sheet = R.rainSheet(dpr, pal, coin), [, now] = pic(); R.paintRain(now, columns, fresh, W, H, sheet, pal.bg);
            const g = document.createElement('canvas'), gl = R.rainGL(g), [, cp] = pic(); gl.paint(columns, fresh, Math.round(W * dpr), Math.round(H * dpr), H, sheet, pal.bg); cp.setTransform(1, 0, 0, 1, 0, 0); cp.drawImage(g, 0, 0);
            const px = (x) => x.getImageData(0, 0, Math.round(W * dpr), Math.round(H * dpr)).data, A = px(was), far = (B) => { let s = 0; for (let i = 0; i < A.length; i++) s += Math.abs(A[i] - B[i]); return Math.round(s / A.length * 100) / 100; }, [, none] = pic(); none.fillStyle = pal.bg; none.fillRect(0, 0, W, H);
            out[dpr] = { ok: gl.ok, sheet: far(px(now)), card: far(px(cp)), nothing: far(px(none)) };
          } return out; }"""
        pg = visit('btc', state('btc'))
        with open(os.path.join(ROOT, 'danhaus93-solostrike/ui/src/hash-rain.js'), encoding='utf-8') as fh:
            source = fh.read()
        pg.add_script_tag(type='module', content=source + '\nwindow.__rain = { RAIN, RAIN_PLAIN, LARGE, rainSheet, paintRain, rainGL };')
        pg.wait_for_function('window.__rain')
        for dpr, got in pg.evaluate(SAME).items():
            check(f'on a {dpr}x screen: {got["card"]} apart by the graphics card, {got["sheet"]} from the sheet (an empty card: {got["nothing"]})', got['ok'] and max(got['card'], got['sheet']) < got['nothing'] * 0.3, got)
        pg.context.close()

        print('[15] A miner that is being looked after')      # 3.9.51: restarted, or its owner has to look
        def cared(crew, phases):
            st, at_ = state('btc', crew=crew), int(time.time() * 1000)
            names = [w['name'] for w in st['workers']]
            for k in phases:
                st['workers'][k].update(status='offline', hashrate=0, lastSeen=at_ - 12 * MIN)
            st['care'] = {'doing': {names[k]: {'phase': ph, 'tries': 1} for k, ph in phases.items() if ph}, 'past': [
                {'name': names[0], 'at': at_ - 9 * DAY, 'ok': True, 'tookMs': 40000}, {'name': names[0], 'at': at_ - 3 * DAY, 'ok': True, 'tookMs': 48000},
                {'name': names[0], 'at': at_ - 2 * DAY, 'ok': False, 'tookMs': None}, {'name': names[-1], 'at': at_ - DAY, 'ok': True, 'tookMs': 190000}]}
            return st
        SAID = """() => [...document.querySelectorAll('[data-care]')].map((e) => { const r = e.getBoundingClientRect(), b = e.closest('.ss-card').getBoundingClientRect(), c = getComputedStyle(e);
          return { k: e.dataset.care, t: e.textContent, color: c.color, fits: r.left >= b.left && r.right <= b.right - 4 && e.parentElement.scrollWidth <= e.parentElement.clientWidth + 1 && r.height < 1.7 * parseFloat(c.fontSize) }; })"""
        pg = visit('btc', cared(3, {0: None, 1: 'waiting', 2: 'stuck'}))
        got = pg.evaluate(SAID)
        check('offline, restarting, needs you: each in its colour', [g['k'] for g in got] == ['offline', 'restarting…', 'needs you'] and len({g['color'] for g in got}) == 3, got)
        check("how often it helped this week, beside how many are online", pg.locator('[data-care-count]').get_attribute('data-care-count') == '2' and '0/3' in pg.locator('[data-lc="crew"]').inner_text(), pg.locator('[data-care-count]').count())
        pg.locator('[data-hero]').first.click()
        pg.wait_for_selector('[data-care-lines]', timeout=4000)
        lines = pg.locator('[data-care-lines]').inner_text()
        check('its own page has the times of this week, the last one first', lines.count('back after 48 seconds') == 1 and lines.index('did not help') < lines.index('back after') and '40 seconds' not in lines and '3 minutes' not in lines, lines)
        pg.context.close()
        pg = visit('btc', {**state('btc', crew=3), 'care': {'doing': {}, 'past': []}})
        check('nothing was done: nothing is said', pg.locator('[data-care-count], [data-care]').count() == 0 and not pg.errs, pg.errs)
        pg.context.close()
        pg = visit('btc', cared(6, {1: 'waiting', 2: 'stuck', 3: None}), (1280, 800), wait='.ssdesk .crew')
        got = pg.evaluate("() => [...document.querySelectorAll('.ssdesk .crew [data-care]')].map((e) => [e.dataset.care, e.scrollWidth <= e.parentElement.clientWidth + 1, e.closest('.top').querySelector('.nm').getBoundingClientRect().width > 30])")
        check('the same on a computer', got == [['restarting…', True, True], ['needs you', True, True], ['off', True, True]] and pg.locator('.ssdesk [data-care-count]').count() == 1 and not pg.errs, (got, pg.errs))
        pg.context.close()
        # 3.9.68: one that hung three times in seven days stands out, on the card, on its page and on a computer
        def often(crew, n):
            st = cared(crew, {}); names = [w['name'] for w in st['workers']]
            st['care']['hangs'] = {names[-1]: {'n': 1, 'last': st['care']['past'][-1]['at']}, names[0]: {'n': n, 'last': st['care']['past'][-2]['at']}}      # with one miner the two are the same
            return st
        MARK = """() => [...document.querySelectorAll('[data-care-often]')].map((e) => { const r = e.getBoundingClientRect(), b = e.closest('.ss-card').getBoundingClientRect(), n = e.nextElementSibling, p = e.previousElementSibling.getBoundingClientRect();
          return { n: e.dataset.careOften, t: e.textContent.trim(), says: e.getAttribute('aria-label'), title: e.title, fits: r.left >= p.right - 1 && r.right <= (n ? n.getBoundingClientRect().left + 1 : b.right - 4) && p.width > 24 && r.height < 26 }; })"""
        for crew in (1, 2, 3, 6):
            pg = visit('btc', often(crew, 3), (320, 640))
            got, bad = pg.evaluate(MARK), [x for x in pg.evaluate(LOOK) if x.startswith('crew')]
            check(f'{crew} on a small phone: only the one that keeps hanging is marked, and it fits', len(got) == 1 and got[0]['t'].endswith('3×') and got[0]['says'] == 'hung 3× in 7 days' and got[0]['title'].startswith('hung 3× in 7 days · ') and got[0]['fits'] and not bad and not pg.errs, (got, bad, pg.errs))
            if crew == 3:
                pg.locator('[data-hero]').first.click(); pg.wait_for_selector('[data-care-lines]', timeout=4000); lines = pg.locator('[data-care-lines]').inner_text()
                check('its page says how often, and what it may be', 'hung 3× in 7 days' in lines and 'It keeps hanging.' in lines and pg.locator('[data-care-lines] [data-care-signs]').count() == 0, lines)
            pg.context.close()
        pg = visit('btc', often(6, 2)); check('twice is not often', pg.locator('[data-care-often]').count() == 0 and not pg.errs, pg.errs); pg.context.close()
        pg = visit('btc', often(6, 4), (1280, 800), wait='.ssdesk .crew'); got = pg.evaluate("() => [...document.querySelectorAll('.ssdesk .crew [data-care-often]')].map((e) => [e.dataset.careOften, e.closest('.top').querySelector('.nm').getBoundingClientRect().width > 30, e.closest('.top').scrollWidth <= e.closest('.top').clientWidth + 1])")
        check('on a computer, too', got == [['4', True, True]] and not pg.errs, (got, pg.errs)); pg.context.close()
        for lang in (['en', 'de', 'ru'] if args.quick else LANGS):
            for crew, phases in ((1, {0: 'waiting'}), (2, {0: 'waiting', 1: 'stuck'}), (3, {0: 'waiting', 1: 'stuck'}), (6, {1: 'waiting', 2: 'stuck'})):
                if crew < 3 and lang not in ('en', 'de', 'ru'):
                    continue
                pg = visit('btc', cared(crew, phases), (360, 640), store={'ss_lang_v1': lang})
                got, bad = pg.evaluate(SAID), [x for x in pg.evaluate(LOOK) if x.startswith('crew')]
                check(f'in {lang}, {crew} of them on a small phone: the words fit', len(got) == len(phases) and all(g['fits'] for g in got) and (lang == 'en' or not {g['t'] for g in got} & {'restarting…', 'needs you'}) and not bad and not pg.errs, (got, bad, pg.errs))
                # a phone whose letters are wider: GitHub's were, and three languages had two lines there
                pg.add_style_tag(content="[data-care] { font-family:'DejaVu Sans Mono', monospace !important; letter-spacing:.09em; }")
                pg.evaluate("() => window.dispatchEvent(new Event('resize'))")
                pg.wait_for_timeout(80)
                wide = pg.evaluate(SAID)
                check('  in wide letters, too', all(g['fits'] for g in wide), wide)
                pg.context.close()

        print('[16] Every word can be read')      # 3.9.52: gold on cream, in the race of 3.9.51
        for coin, theme in (('btc', 'classic'), ('btc', 'paper'), ('bch', 'greenback')):
            pg = visit(coin, {**state(coin, found=True, price=.12), 'networkStats': pulse()}, (390, 844), theme=theme)
            bad = []
            for k in pg.evaluate(ids):
                if pg.locator(f'[data-lc="{k}"]').count():
                    pg.evaluate(at, k)
                    pg.wait_for_timeout(350)
                    bad += [f'{k}: "{w}" {q}:1' for q, w in faint(pg, f'[data-lc="{k}"]')]
            check(f'{coin} {theme}, every card', not bad and not pg.errs, (bad + pg.errs)[:8])
            pg.context.close()

        # Safari takes no notice of these filters on a part of a drawing (it does on the whole of one): what is told by
        # them alone isn't told on an iPhone. The trophies still to come shone there as if they were won (3.9.51)
        print('[17] Nothing is said with a filter an iPhone does not know')
        PART = "() => [...new Set([...document.querySelectorAll('svg *')].filter((e) => /grayscale|brightness|contrast|sepia|saturate|hue-rotate|invert|opacity|blur/.test(getComputedStyle(e).filter)).map((e) => `${e.tagName}.${e.getAttribute('class') || ''} in ${(e.closest('[data-lc]') || { dataset: {} }).dataset.lc || '?'}: ${getComputedStyle(e).filter.slice(0, 60)}`))]"
        for coin, themes in (('btc', ('classic', 'galaxy', 'matrix', 'paper', 'steampunk', 'holidays')), ('bch', ('cash', 'steampunk', 'greenback', 'vault', 'roll', 'jade'))):
            for theme in themes:
                bad = []
                for size, wait in (((390, 844), '.ss-card'), ((1440, 900), '.ss-card-chrome')):
                    pg = visit(coin, {**state(coin, found=True, price=.12), 'networkStats': pulse()}, size, theme=theme, wait=wait)
                    pg.wait_for_timeout(400)
                    bad += pg.evaluate(PART)
                    pg.context.close()
                check(f'{coin} {theme}', not bad, bad[:4])

        # "Recompensa de Bl…", "BRAIINS REN…", "Activo · último blo…": some thirty words on the cards ended in dots on a
        # phone, most of them in other languages (FitLine.jsx, 3.9.53). In the languages whose letters come with the app;
        # what a phone's own letters for the others need, only the phone knows
        print('[18] Every word that stands on one line is whole')
        CUT = """() => { const out = [], text = document.createRange(), all = [...document.querySelectorAll('.ss-carousel .lc-cut, .ss-carousel .lc-lab, .ss-carousel [style*="ellipsis"], .ss-carousel .mc-sub, .ss-carousel .vc-sub, .ss-carousel .ls-mesh-count')].filter((e) => e.offsetParent && e.textContent.trim() && getComputedStyle(e).whiteSpace === 'nowrap');
          for (const e of all) { text.selectNodeContents(e); const more = text.getBoundingClientRect().width - e.getBoundingClientRect().width; if (more > .6 && getComputedStyle(e).overflowX !== 'visible') out.push(`${(e.closest('[data-lc]') || { dataset: {} }).dataset.lc || ''}: "${e.textContent.trim().slice(0, 40)}" ${more.toFixed(1)}`); } return [all.length, out]; }"""
        for lang in (['es', 'de'] if args.quick else ['en', 'es', 'pt', 'fr', 'de', 'it', 'id', 'tr', 'pl', 'nl']):
            for coin, theme in (('btc', 'classic'), ('bch', 'greenback')):
                pg = visit(coin, {**state(coin, found=True, price=.12), 'networkStats': pulse()}, (375, 699), theme=theme, store={'ss_lang_v1': lang})
                n, bad = pg.evaluate(CUT)
                check(f'in {lang}, {theme}', n > 60 and not bad and not pg.errs, (n, bad[:8], pg.errs))
                if lang in ('en', 'es') and theme == 'greenback':          # where the wide letters leave a model less room, it goes without its maker
                    said = pg.evaluate("() => [...document.querySelectorAll('.ss-carousel [title]')].filter((e) => /^(Antminer|Avalon|Bitaxe|Nerd)/.test(e.title) && e.tagName === 'SPAN').map((e) => [e.title, e.textContent, getComputedStyle(e).display !== 'none'])")
                    check('  the miners\' models are whole, or without their maker', len(said) >= 4 and all(not shown or t == full or full.endswith(' ' + t) for full, t, shown in said) and any(shown for _, _, shown in said), said)
                pg.context.close()

        # the strip measured the page sixty times a second to know when the next item may come in; since 3.9.55 it
        # does when one is due. Gavin: "I hope you didnt break it or cause issues!!!"
        print('[19a] The moving strip at the top: one item after the other')
        STRIP = """() => { window.__gaps = {}; window.__room = []; let n = 0; const m = document.querySelector('.ss-marquee'); window.__watch = setInterval(() => { const b = m.getBoundingClientRect(), k = [...m.children].map((e) => { e.__n = e.__n || ++n; const r = e.getBoundingClientRect(); return [e.__n, r.left - b.left, r.right - b.left]; });
          for (let i = 1; i < k.length; i++) if (k[i][1] < b.width - 2) (window.__gaps[k[i][0]] = window.__gaps[k[i][0]] || []).push(k[i][1] - k[i - 1][2]); window.__room.push([performance.now(), k.length ? b.width - k[k.length - 1][2] : b.width]); }, 100); }"""
        for coin, theme in (('btc', 'classic'), ('bch', 'steampunk')):
            pg = visit(coin, state(coin), (390, 760), theme=theme, store={'ss_performance_mode_v1': 'false'}, wait='.ss-marquee-pill')
            pg.wait_for_timeout(1500)
            pg.evaluate(STRIP)
            pg.wait_for_timeout(24000)
            gaps, room = pg.evaluate('[Object.values(window.__gaps).filter((v) => v.length > 2), window.__room.splice(0)]')
            each = [sorted(v)[len(v) // 2] for v in gaps]
            check(f'{coin} {theme}: {len(each)} came in, each close behind the one before it and never over it', len(each) >= 3 and all(-1.6 <= x <= 14 for x in each), [round(x, 1) for x in each])
            check('  and the right edge is never left empty', max(x[1] for x in room) <= 40, max(x[1] for x in room))
            pg.set_viewport_size({'width': 760, 'height': 390})      # the phone is turned
            pg.wait_for_timeout(2600)
            late = pg.evaluate("() => { const m = document.querySelector('.ss-marquee'), b = m && m.getBoundingClientRect(), l = m && m.lastElementChild; return m ? (l ? b.right - l.getBoundingClientRect().right : b.width) : 0; }")
            check('  nor for long when the phone is turned', late <= 40 and not pg.errs, (late, pg.errs[:2]))
            pg.context.close()

        print('[19] Escape closes a window, and of two the upper one')
        for coin, size, wait in (('btc', (375, 699), '[data-lc]'), ('bch', (375, 699), '[data-lc]')):
            pg = visit(coin, {**state(coin, found=True, price=.12), 'networkStats': pulse()}, size, wait=wait, store={'ss_pulse_onboard_seen_v1': ''})
            POPS = "() => document.querySelectorAll('.ls-pop').length"
            GO = """([sel, text]) => { const c = document.querySelector('.ss-carousel'), l = [...c.children], i = l.findIndex((x) => sel ? x.querySelector(sel) : x.innerText.includes(text)); c.scrollTo({ left: i * c.clientWidth, behavior: 'instant' }); return i; }"""
            def esc():
                pg.keyboard.press('Escape')
                pg.wait_for_timeout(250)
                return pg.evaluate(POPS)
            got = {}
            pg.locator('button', has_text='⚙').first.click()
            pg.locator('.ls-pop').first.wait_for()
            got['settings'] = esc()
            for card in ('shares', 'health'):
                pg.evaluate(GO, [f'[data-lc="{card}"]', None])
                pg.wait_for_timeout(300)
                pg.locator(f'[data-lc="{card}"]').first.click(position={'x': 60, 'y': 30})
                pg.locator('.ls-pop').first.wait_for()
                got[card] = esc()
            pg.evaluate(GO, [None, 's19xp'])
            pg.wait_for_timeout(300)
            pg.locator('.ss-carousel').get_by_text('s19xp', exact=True).first.click()
            pg.locator('.ls-pop [data-miner-pick]').wait_for()
            got['a miner'] = esc()
            check(f'{coin}: each of them is closed', set(got.values()) == {0} and not pg.errs, (got, pg.errs))
            # the Strikers, with "What is Pulse?" over them the first time
            pg.evaluate(GO, ['.ls-mesh-count, .ls-globe, [data-globe]', None])
            pg.wait_for_timeout(300)
            pg.evaluate("() => { const e = [...document.querySelectorAll('.ss-carousel [role=button], .ss-carousel [onclick], .ss-carousel span')].find((x) => /Tap to see Strikers/.test(x.textContent) && !x.children.length); (e.closest('[role=button]') || e).click(); }")
            pg.locator('.ls-pop').first.wait_for()
            ON = "() => [...document.querySelectorAll('body div')].some((d) => getComputedStyle(d).position === 'fixed' && !d.querySelector('.ls-pop') && /WHAT IS PULSE/i.test(d.innerText))"
            try:      # it comes a moment after the Strikers: on a slow machine it wasn't there yet when it was looked for (3.9.68)
                pg.wait_for_function(ON, timeout=5000)
            except Exception:  # noqa: BLE001 (then the check says so)
                pass
            first, n1 = pg.evaluate(ON), esc()
            second, n2 = pg.evaluate(ON), esc()
            check(f'{coin}: "What is Pulse?" first, then the Strikers', [first, n1, second, n2] == [True, 1, False, 0] and not pg.errs, ([first, n1, second, n2], pg.errs))
            pg.context.close()
        browser.close()

    print(f'\n{len(failures)} failed' if failures else '\nall passed')
    for f in failures:
        print('  -', f)
    return 1 if failures else 0


if __name__ == '__main__':
    sys.exit(main())
