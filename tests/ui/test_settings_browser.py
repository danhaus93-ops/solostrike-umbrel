#!/usr/bin/env python3
"""Settings, used the way a person uses it (3.9.42): in a browser, on the built UI, by tapping.

LoneStrike Cash's four new looks were drawn, tested in every theme and on every screen, and could
not be picked: a tap on their tiles did nothing, for the check in front of it didn't know their
names. Every test had put them on by writing the browser's storage. So here nothing is written:

  - themes: a tap on every tile puts that look on, and the tile has the tick the next time
  - choices: every other choice in Settings that shows which one is on: a tap on each of them
    turns it on, and it is still on after the page is opened again
  - my miners (3.9.51): what is set there reaches the pool, and what the pool says shows there
  - smart plugs (3.9.64): found, logged in to, given to a miner, tried and switched, in every language
  - help (3.9.64): a problem is written down, what goes along can be read, and it is sent with its pictures;
    what happens when it can't be, when a card or all of the page is gone, and that a fixed one is told once
  - the layout (3.9.64): two buttons for two ways, each says what it is. Street_Charge5258 on r/BitAxe had
    taken the old switch, "Six Pages", for the one that shows the cards he had ticked
  - webhooks (3.9.51): what one is told of can be changed
  - every list to pick from is drawn by the app: left to itself, a browser may put a white box under pale letters

    python3 tests/ui/test_settings_browser.py --dist DIR --chrome PATH
    python3 tests/ui/test_settings_browser.py --dist DIR --webkit      (Safari's engine: an iPhone's)
"""
import argparse
import functools
import http.server
import json
import os
import re
import socketserver
import struct
import sys
import threading
import time
import zlib

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_cards_browser as T  # noqa: E402  (the state every card can be drawn from)

HOST = 'settings.lonestrike.test'
# what each tile puts on, in the order of Settings → Themes. The last of LoneStrike's is Holidays: a look of its own for the day
LOOKS = {'btc': ['classic', 'galaxy', 'matrix', 'synth', 'arctic', 'blood', 'paper', 'emerald', 'sapphire', 'steampunk', None],
         'bch': ['cash', 'cash-steam', 'cash-note', 'cash-vault', 'cash-roll', 'cash-jade', 'cash-bare']}
# the tick of the tile that is on lies clear of the letters of its name
CLEAR = "() => { const b = document.querySelector('.ls-pop [data-theme-tile][aria-pressed=true]'), t = [...b.querySelectorAll('span')].find((e) => e.textContent === '✓').getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(b.querySelector('div > div')); return [...g.getClientRects()].every((r) => r.right <= t.left + 1 || r.top >= t.bottom || r.bottom <= t.top); }"
failures = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'), flush=True)
    if not ok:
        failures.append(name)


LANGS = 'es zh hi ar pt fr de ja ru it ko id vi tr th pl nl uk'.split()
# what stands wider than its box or the screen, in the smart plugs' part of the page
WIDE = """() => [...document.querySelectorAll('[data-smart-plugs] *, [data-plug-line] *')].filter((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e);
  return r.width && (r.right > innerWidth + 1 || r.left < -1 || (e.matches('button, .q, .note, .says, i, em') && e.scrollWidth > e.clientWidth + 1 && c.overflow !== 'hidden' && c.display !== 'inline')); }).map((e) => (e.className.baseVal ?? e.className) + ': ' + e.textContent.slice(0, 40))"""


class Plugs:
    """The pool's part of the smart plugs (api/src/plugs), as small as it goes. Two of Kasa's: one answers, one wants the login."""
    KASA = [{'id': 'kasa:1', 'brand': 'kasa', 'name': 'Shelf left', 'model': 'HS103', 'host': '192.168.1.61', 'on': True, 'watts': None},
            {'id': 'kasa:2', 'brand': 'kasa', 'name': 'Shelf right', 'model': 'KP125M', 'host': '192.168.1.62', 'on': True, 'watts': 97}]

    def __init__(self, care=None):
        self.all, self.known, self.n = [], False, 0
        self.answers = {'/api/plugs': {'ok': True, 'plugs': []}}
        self.more = {f'/api/plugs/{k}': getattr(self, k) for k in ('find', 'add', 'set', 'remove', 'test', 'cycle')}
        self.more['/api/config'] = lambda st, answers, body: st['careSettings'].update(body.get('care') or {})

    def say(self, answers, what, **out):
        answers[f'/api/plugs/{what}'] = {'ok': True, **out}
        answers['/api/plugs'] = {'ok': True, 'plugs': self.all}

    def find(self, st, answers, body):
        if body['brand'] != 'kasa':
            return self.say(answers, 'find', found=[], wants=0)
        self.known = self.known or body.get('pass') == 'right'
        if body.get('pass') and not self.known:
            answers['/api/plugs/find'] = {'ok': False, 'error': 'login'}
            return None
        return self.say(answers, 'find', wants=0 if self.known else 1, found=[{**self.KASA[0], 'login': False}, {**self.KASA[1], 'login': False} if self.known else {**self.KASA[1], 'name': 'KP125M', 'on': None, 'watts': None, 'login': True}])

    def add(self, st, answers, body):
        self.n += 1
        p = {'id': f'url:{self.n}', 'brand': 'url', 'name': body['name'], 'model': None, 'host': None, 'on': None, 'watts': None} if body.get('brand') == 'url' else next(k for k in self.KASA if k['id'] == body['id'])
        self.all = [*self.all, {**p, 'miners': [], 'seconds': 10, 'error': None, 'doing': None, 'unread': []}]
        self.say(answers, 'add', id=p['id'])

    def set(self, st, answers, body):
        self.all = [{**p, **{k: v for k, v in body.items() if k in ('miners', 'seconds')}} if p['id'] == body['id'] else p for p in self.all]
        self.say(answers, 'set')

    def remove(self, st, answers, body):
        self.all = [p for p in self.all if p['id'] != body['id']]
        self.say(answers, 'remove')

    def test(self, st, answers, body):
        p = next(p for p in self.all if p['id'] == body['id'])
        self.say(answers, 'test', on=p['on'], watts=p['watts'])

    def cycle(self, st, answers, body):
        self.all = [{**p, 'doing': 'off', 'on': False, 'watts': None} if p['id'] == body['id'] else p for p in self.all]
        self.say(answers, 'cycle', miners=[])


def png(w, h, row):
    """a picture of w by h points, row by row (three bytes a point)"""
    part = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))   # noqa: E731
    return b'\x89PNG\r\n\x1a\n' + part(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + part(b'IDAT', zlib.compress(b''.join(b'\0' + row(y) for y in range(h)), 1)) + part(b'IEND', b'')


def plugs_and_layout(visit, settings):
    care = {'careSettings': {'restart': False, 'afterMin': 10, 'power': False}, 'care': {'doing': {}, 'past': []}}
    for coin in LOOKS:
        print(f"--- Smart plugs: {'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'}", flush=True)
        pool = Plugs()
        ctx, page = visit(coin, has={**care, 'careSettings': dict(care['careSettings'])}, more=pool.more, get=pool.answers)
        settings(page, 'My miners')
        box, asked = page.locator('[data-smart-plugs]'), []
        box.wait_for()
        sent = lambda what='': [b for q, b in page.posts if q == f'/api/plugs/{what}']   # noqa: E731
        answer = {'yes': False}
        page.on('dialog', lambda d: (asked.append(d.message), d.accept() if answer['yes'] else d.dismiss()))
        switch = page.locator('[data-plug-switch]')
        check('off until it is switched on, and no plugs', switch.get_attribute('aria-checked') == 'false' and page.locator('[data-plug]').count() == 0)
        check('it is said what never to put on one', 'your router' in box.inner_text(), box.inner_text())
        # one that wants a login, and one that does not
        page.locator('[data-plug-new]').tap()
        brands = page.locator('[data-plug-brand]')
        check('six ways, and those that nobody has tried yet are marked', [(b.get_attribute('data-plug-brand'), b.locator('.new').count()) for b in brands.all()] == [('kasa', 0), ('govee', 0), ('shelly', 1), ('tasmota', 1), ('ha', 1), ('url', 0)], brands.all_inner_texts())
        page.locator('[data-plug-brand=kasa]').tap()
        check('nothing is asked before they are looked for', page.locator('[data-plug-field]').count() == 0 and page.locator('[data-plug-untried]').count() == 0)
        page.locator('[data-plug-go]').tap()
        page.wait_for_selector('[data-plug-hit]')
        hits = page.locator('[data-plug-hit]')
        check('one can be taken, the other wants the login', [h.is_disabled() for h in hits.all()] == [False, True] and page.locator('[data-plug-field]').evaluate_all('(l) => l.map((e) => [e.dataset.plugField, e.type])') == [['user', 'email'], ['pass', 'password']], hits.all_inner_texts())
        page.locator('[data-plug-field=user]').fill('you@example.com')
        page.locator('[data-plug-field=pass]').fill('wrong')
        page.locator('form [data-plug-go]').tap()
        page.wait_for_selector('[data-plug-add] [role=alert]')
        check('a wrong one is told, and what was typed is still there', 'not accepted' in page.locator('[data-plug-add] [role=alert]').inner_text() and page.locator('[data-plug-field=user]').input_value() == 'you@example.com')
        page.locator('[data-plug-field=pass]').fill('right')
        page.locator('form [data-plug-go]').tap()
        page.wait_for_function("() => !document.querySelector('[data-plug-field=pass]')")
        check('the right one opens the other, and is asked for once', sent('find')[-1] == {'brand': 'kasa', 'user': 'you@example.com', 'pass': 'right'} and [h.is_disabled() for h in hits.all()] == [False, False], sent('find')[-1])
        for i in ('kasa:1', 'kasa:2'):
            page.locator(f'[data-plug-hit="{i}"]').tap()
            page.wait_for_function("(i) => document.querySelector(`[data-plug-hit=\"${i}\"]`).disabled && document.querySelector(`[data-plug=\"${i}\"]`)", arg=i)
        check('both are taken', sent('add') == [{'id': 'kasa:1'}, {'id': 'kasa:2'}], sent('add'))
        page.locator('[data-plug-back]').tap()
        check('and nothing of the login is left on the page', page.locator('[data-plug-add]').count() == 0 and 'example.com' not in page.content())
        # which miner is on it, and for how long
        two = page.locator('[data-plug="kasa:2"]')
        chips = two.locator('[data-plug-miner]')
        chips.first.wait_for()
        rig = chips.first.get_attribute('data-plug-miner')
        chips.first.tap()
        page.wait_for_function("(m) => document.querySelector(`[data-plug=\"kasa:2\"] [data-plug-miner=\"${m}\"]`).getAttribute('aria-pressed') === 'true'", arg=rig)
        two.locator('[data-plug-seconds="20"]').tap()
        page.wait_for_function("() => document.querySelector('[data-plug=\"kasa:2\"] [data-plug-seconds=\"20\"]').getAttribute('aria-pressed') === 'true'")
        check('a tap says which miner is on it, and how long its power is off', sent('set') == [{'id': 'kasa:2', 'miners': [rig]}, {'id': 'kasa:2', 'seconds': 20}] and two.locator('[data-plug-seconds][aria-pressed=true]').count() == 1, sent('set'))
        two.locator('[data-plug-test]').tap()
        two.locator('.says').wait_for()
        check('TEST only asks', 'It is on and uses 97 W' in two.locator('.says').inner_text() and not sent('cycle'), two.locator('.says').inner_text())
        two.locator('[data-plug-cut]').tap()
        page.wait_for_timeout(200)
        check('before its power is cut it is asked, with the name and the seconds; No is no', len(asked) == 1 and rig.split('.')[-1] in asked[0] and '20 seconds' in asked[0] and not sent('cycle'), asked)
        answer['yes'] = True
        two.locator('[data-plug-cut]').tap()
        page.wait_for_function("() => document.querySelector('[data-plug=\"kasa:2\"] .now i').textContent === 'power is off…'")
        check('Yes cuts it, and it can not be pressed twice', sent('cycle') == [{'id': 'kasa:2'}] and two.locator('[data-plug-cut]').is_disabled(), sent('cycle'))
        # any other plug, by two addresses
        page.locator('[data-plug-new]').tap()
        page.locator('[data-plug-brand=url]').tap()
        fields = page.locator('[data-plug-field]')
        go = page.locator('form [data-plug-go]')
        check('two addresses: not before all of it is there', fields.count() == 3 and go.is_disabled())
        for f, v in (('name', 'Garage'), ('off', 'http://192.168.1.9/off'), ('on', 'http://192.168.1.9/on')):
            page.locator(f'[data-plug-field={f}]').fill(v)
        go.tap()
        page.locator('[data-plug="url:3"]').wait_for()
        check('and then it is added', sent('add')[-1] == {'brand': 'url', 'name': 'Garage', 'off': 'http://192.168.1.9/off', 'on': 'http://192.168.1.9/on'}, sent('add')[-1])
        page.locator('[data-plug-back]').tap()
        page.locator('[data-plug="url:3"] [data-plug-remove]').tap()
        page.wait_for_function("() => !document.querySelector('[data-plug=\"url:3\"]')")
        check('and taken off again', sent('remove') == [{'id': 'url:3'}] and page.locator('[data-plug]').count() == 2)
        # the switch: it comes after a restart, so that is switched on along with it
        config = lambda: [b for q, b in page.posts if q == '/api/config']   # noqa: E731
        switch.tap()
        page.wait_for_function("() => document.querySelector('[data-plug-switch]').getAttribute('aria-checked') === 'true' && document.querySelector('[data-care-switch]').getAttribute('aria-checked') === 'true'")
        check('the switch for it turns the restarting on, too', config()[-1] == {'care': {'restart': True, 'power': True}}, config())
        switch.tap()
        page.wait_for_function("() => document.querySelector('[data-plug-switch]').getAttribute('aria-checked') === 'false'")
        page.wait_for_timeout(200)
        check('and leaves it on when it goes off', config()[-1] == {'care': {'power': False}} and page.locator('[data-care-switch]').get_attribute('aria-checked') == 'true', config())
        check('nothing is cut off or too wide', not page.evaluate(WIDE), page.evaluate(WIDE))
        check('no errors on the page', not page.errs, page.errs[:2])
        ctx.close()

    print('--- Smart plugs: on the miner itself, and what is said meanwhile', flush=True)
    st = T.state('btc', crew=3)
    names = [w['name'] for w in st['workers']]
    now = max(w.get('lastSeen') or 0 for w in st['workers'])
    for k in (0, 1):
        st['workers'][k].update(status='offline', hashrate=0, lastSeen=now - 12 * 60000)
    plug = {'id': 'kasa:1', 'name': 'Shelf left', 'brand': 'kasa', 'on': True, 'watts': 1076, 'error': None, 'doing': None, 'seconds': 30, 'miners': [names[0]]}
    st['care'] = {'doing': {names[0]: {'phase': 'waiting', 'tries': 0, 'cuts': 1, 'hashing': True}, names[1]: {'phase': 'power', 'tries': 3}},
                  'past': [{'name': names[0], 'at': now, 'ok': None, 'tookMs': None, 'how': 'power'}], 'plugs': {names[0]: plug}}
    pool = Plugs()
    pool.all = [{**plug, 'model': 'HS103', 'host': None, 'unread': []}]
    ctx, page = visit('btc', has=st, more=pool.more)
    said = page.locator('[data-care]').evaluate_all('(l) => l.map((e) => e.dataset.care)')
    check('on The Crew: hashing again, and power is off', said == ['hashing again…', 'power is off…'], said)
    page.locator(f'[data-hero="{names[0]}"]').click()
    line = page.locator('[data-plug-line]')
    line.wait_for()
    check('its page has the plug with its watts, and says that only the first share is missing', 'Shelf left' in line.inner_text() and '1,076 W' in line.inner_text() and page.locator('[data-care-hashing]').count() == 1, line.inner_text())
    check('while it is looked after it can not be taken off the list', page.locator('[data-remove-miner], [data-remove]').count() == 0)
    page.once('dialog', lambda d: d.accept())
    line.locator('[data-plug-cut]').tap()
    page.wait_for_timeout(400)
    check('and its power can be cut from here', [b for q, b in page.posts if q == '/api/plugs/cycle'] == [{'id': 'kasa:1'}], page.posts)
    check('nothing is cut off or too wide', not page.evaluate(WIDE) and not page.errs, (page.evaluate(WIDE), page.errs[:2]))
    ctx.close()

    print('--- Smart plugs: in every language, on a small phone and on a computer', flush=True)
    for lang in LANGS:
        pool = Plugs()
        pool.known = True
        ctx, page = visit('btc', (320, 640), has={**care, 'careSettings': {'restart': True, 'afterMin': 10, 'power': True}}, more=pool.more, get=pool.answers, store={'ss_lang_v1': lang})
        page.locator('button', has_text='⚙').first.tap()
        page.locator('.ls-pop').first.wait_for()
        page.locator('.ls-pop [data-settings-tab=aliases]').tap()
        bad, english = [], []
        look = lambda where: (bad.extend(f'{where}: {x}' for x in page.evaluate(WIDE)), english.extend(t for t in ('Smart plugs', 'Add plugs', 'Which brand?', 'Find my plugs', 'Which miners are on it?', 'Seconds without power', 'Off and on again', 'NEW\n') if t.lower() in page.locator('[data-smart-plugs]').inner_text().lower()))   # noqa: E731
        page.locator('[data-plug-new]').tap()
        look('brands')
        for b in ('kasa', 'govee', 'shelly', 'tasmota', 'ha', 'url'):
            page.locator(f'[data-plug-brand={b}]').tap()
            look(b)
            if b != 'kasa':
                page.locator('[data-plug-back]').tap()
                continue
            page.locator('[data-plug-go]').tap()
            page.locator('[data-plug-hit="kasa:2"]').tap()
            page.wait_for_selector('[data-plug="kasa:2"]')
            look('found')
            page.locator('[data-plug-back]').tap()
            page.locator('[data-plug-test]').tap()
            page.wait_for_selector('[data-plug="kasa:2"] .says')
            look('open')
            page.locator('[data-plug-new]').tap()
        check(f'in {lang}: it fits, and all of it is in {lang}', not bad and not english and not page.errs, (bad[:4], english[:4], page.errs[:2]))
        ctx.close()

    print('--- Help: a problem is reported', flush=True)
    facts = {'ok': True, 'no': '7', 'sent': [], 'parts': [{'id': 'app', 'title': 'App', 'lines': ['LoneStrike 3.9.64 · Umbrel App Store']}, {'id': 'miners', 'title': 'Miners (2 of 2 online)', 'lines': ['miner 1: Avalon Nano 3S', 'miner 2: Bitaxe Gamma']}]}
    # a phone's screen, a wide one of a computer that is hard to make small, and something that is no picture
    files = [{'name': n, 'mimeType': 'image/png', 'buffer': b} for n, b in (('phone.png', png(1170, 2532, lambda y: bytes((16, 20, 24 + y % 90)) * 1170)), ('wide.png', png(1800, 1200, lambda y: os.urandom(5400))))]
    broken = {'name': 'broken.png', 'mimeType': 'image/png', 'buffer': b'not a picture'}

    def answer(n):                                     # the pool's answers to Send, one after the other
        def send(st, answers, body):
            answers['/api/report/send'] = n.pop(0) if len(n) > 1 else n[0]
        return {'/api/report/send': send}
    DONE = {'ok': True, 'id': 'ABC234', 'sent': [{'id': 'ABC234', 'at': 1798676718351, 'title': 'The globe is black. On my phone only.', 'fixed': None}, {'id': 'XYZ789', 'at': 1798070000000, 'title': 'An older one', 'fixed': '3.9.63'}]}
    for coin in LOOKS:
        cash = coin == 'bch'
        (ctx, page), hand = visit(coin, get={'/api/report': facts}, more=answer([{'ok': False, 'error': 'not-sent'}, DONE])), []
        # the ways of clipboard.js: on a page the browser calls safe (localhost, where Safari's engine is tested) its own clipboard; else a hidden
        # box; and where that is refused, a text to copy by hand
        page.evaluate("() => { if (navigator.clipboard) navigator.clipboard.writeText = async (t) => { window.__copied = t; }; const real = document.execCommand.bind(document); document.execCommand = (c, ...a) => { if (c === 'copy') window.__copied = [...document.querySelectorAll('textarea[readonly]')].map((t) => t.value).pop(); return real(c, ...a); }; }")
        page.on('dialog', lambda d: (hand.append(d.default_value), d.dismiss()))
        settings(page, 'Help')
        say, who, send, pre = page.locator('[data-report-said]'), page.locator('[data-report-who]'), page.locator('[data-report-send]'), page.locator('[data-report-facts] pre')
        page.wait_for_function("() => /Nano 3S/.test(document.querySelector('[data-report-facts] pre').textContent)")
        asked, sent = [b for q, b in page.posts if q == '/api/report'], lambda: [b for q, b in page.posts if q == '/api/report/send']   # noqa: E731
        check('the pool is asked for the facts, and told what this page is', len(asked) == 1 and asked[0]['width'] == 390 and asked[0]['layout'] == 'one card at a time' and asked[0]['lang'] == 'en' and asked[0]['theme'] and 'lonestrike.test' not in json.dumps(asked), asked)
        check('nothing can be sent before something is written, and nothing leads away from here', send.is_disabled() and page.locator('[data-report] a').count() == 0 and page.locator('[data-report-copy]').count() == 0)
        say.fill('The globe is black. On my phone only.')
        page.locator('[data-report-facts] summary').tap()
        check('what goes along can be read', pre.is_visible() and 'miner 1: Avalon Nano 3S' in pre.inner_text())
        # two pictures at most, made small here, and what is no picture is said to be none
        pick = page.locator('[data-report-file]')
        pick.set_input_files(broken)
        page.wait_for_selector('[data-report] [role=alert]')
        check('something that is no picture', "can't be opened" in page.locator('[data-report] [role=alert]').inner_text() and page.locator('[data-report-picture]').count() == 0)
        pick.set_input_files(files)
        page.wait_for_function("() => document.querySelectorAll('[data-report-picture]').length === 2", timeout=30000)
        check('two pictures, and no third', page.locator('[data-report-add]').count() == 0 and page.locator('[data-report] [role=alert]').count() == 0)
        who.fill('Kai on Discord')
        send.tap()
        page.wait_for_selector('[data-report-failed=failed]')
        size = page.evaluate("(l) => Promise.all(l.map((u) => new Promise((r) => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.src = u; })))", sent()[0]['pictures'])
        one = sent()[0]
        check('it goes to the pool: the words, the name, the facts that were read, the pictures', one['said'] == 'The globe is black. On my phone only.' and one['who'] == 'Kai on Discord' and one['no'] == '7' and 'page' not in one and len(one['pictures']) == 2, {**one, 'pictures': len(one['pictures'])})
        check('and the pictures are small enough to travel, and still can be read', all(u.startswith('data:image/jpeg;base64,') and len(u) <= 270000 for u in one['pictures']) and all(w * h <= 1.91e6 for w, h in size) and abs(size[0][0] / size[0][1] - 1170 / 2532) < .01 and size[0][0] > 900, (size, [len(u) for u in one['pictures']]))
        check('it did not get through: that is said, and nothing is lost', 'could not be sent' in page.locator('[data-report-failed]').inner_text() and say.input_value() and page.locator('[data-report-picture]').count() == 2)
        copy = page.locator('[data-report-copy]')
        copy.tap()
        for _ in range(60):
            copied = page.evaluate('window.__copied || null') or (hand[-1] if hand else None)
            if copied:
                break
            page.wait_for_timeout(100)
        copied = copied or ''
        check('then it can be copied for a chat', re.match(r'LoneStrike Cash \d' if cash else r'LoneStrike \d', copied) and 'On my phone only.' in copied and '- miner 1: Avalon Nano 3S' in copied and len(copied) < 2000, copied)
        page.locator('.ls-pop button', has_text='✕').first.tap()
        settings(page, 'Help')
        check('what was written is still there after a look at the dashboard', say.input_value() == 'The globe is black. On my phone only.' and who.input_value() == 'Kai on Discord' and page.locator('[data-report-picture]').count() == 2)
        page.locator('[data-report-picture-off]').first.tap()
        page.locator('[data-report-along]').tap()
        send.tap()
        page.wait_for_selector('[data-report=sent]')
        two, rows = sent()[1], page.locator('[data-report-sent]')
        check('without the facts and with one picture less, if somebody wants that', len(two['pictures']) == 1 and two['pictures'][0] == one['pictures'][1] and 'no' not in two and 'page' not in two, {**two, 'pictures': len(two['pictures'])})
        check('sent: thanks, its number, and the list of those sent', 'Thank you' in page.locator('[data-report=sent] [role=status]').inner_text() and page.locator('[data-report-id]').inner_text() == 'ABC234' and [r.get_attribute('data-report-sent') for r in rows.all()] == ['ABC234', 'XYZ789'], page.locator('[data-report]').inner_text())
        check('one of them is fixed', [r.locator('[data-report-state]').inner_text() for r in rows.all()] == ['Sent', '✓ Fixed in 3.9.63'], [r.inner_text() for r in rows.all()])
        page.locator('[data-report-again]').tap()
        check('and one can report another', say.input_value() == '' and who.input_value() == 'Kai on Discord' and page.locator('[data-report-picture]').count() == 0 and send.is_disabled())
        check('no errors on the page', not page.errs, page.errs[:2])
        ctx.close()
    ctx, page = visit('btc', get={'/api/report': {'error': 'gone'}}, more=answer([{'ok': False, 'error': 'too-many'}]), has={'privateMode': True})
    settings(page, 'Help')
    page.wait_for_function("() => /did not answer/.test(document.querySelector('[data-report-facts] pre').textContent)")
    check('a pool that does not answer: that is said, and this page speaks for itself', 'Your pool does not answer' in page.locator('[data-report]').inner_text() and 'theme' in page.locator('[data-report-facts] pre').text_content(), page.locator('[data-report]').inner_text())
    page.locator('[data-report-said]').fill('hello there')
    page.locator('[data-report-send]').tap()
    page.wait_for_selector('[data-report-failed=many]')
    last = [b for q, b in page.posts if q == '/api/report/send'][-1]
    check('too many at once: that is said, and what the page is went to the pool', 'in an hour' in page.locator('[data-report-failed]').inner_text() and page.locator('[data-report-copy]').count() == 0 and last['page']['width'] == 390 and 'no' not in last, last)
    ctx.close()
    ctx, page = visit('btc', get={'/api/report': facts}, query='?testcrash=1')
    page.locator('[data-report-card]').first.wait_for()
    page.locator('[data-report-card]').first.tap()
    page.locator('[data-report]').wait_for()
    page.wait_for_timeout(300)
    told = [b for q, b in page.posts if q == '/api/report']
    check('a card that could not be drawn leads here, and its error goes along', told and any('ErrorBoundary' in (e.get('where') or '') for e in told[-1]['errors']), told)
    ctx.close()
    # all of the page is gone: one tap sends it
    for coin in LOOKS:
        ctx, page = visit(coin, more=answer([{'ok': False, 'error': 'not-sent'}] if coin == 'btc' else [DONE]), query='?testcrash=all', wait='[data-report-card]')
        gone = page.locator('[data-report-card]')
        check('what goes along is said before', 'No addresses' in page.locator('[data-report-note]').inner_text())
        gone.tap()
        page.wait_for_function("(t) => new RegExp(t).test(document.querySelector('[data-report-card]').textContent)", arg='Copy for' if coin == 'btc' else 'Thank you')
        b = [b for q, b in page.posts if q == '/api/report/send'][-1]
        check('all of the page is gone: its error is sent with one tap', b['crash'] is True and b['said'] == 'The page could not be drawn' and any('testcrash=all' in e['text'] for e in b['page']['errors']) and gone.is_disabled() is (coin == 'bch'), b)
        ctx.close()
    # an update has fixed what somebody reported: told once, and it leads to the list
    was = {**facts, 'sent': [{'id': 'ABC234', 'at': 1798676718351, 'title': 'The globe is black', 'fixed': '3.9.65'}, {'id': 'NEW222', 'at': 1798676718999, 'title': 'Another', 'fixed': None}]}
    # 3.9.66: all of it on the screen, with the animations on. Its own ended with a transform that took the one away which held it
    # in the middle, so half of it hung off the right side of Gavin's phone; every visit here had the animations off
    for size, lang in (((375, 812), 'en'), ((320, 568), 'de'), ((812, 375), 'en'), ((1280, 800), 'en')):
        ctx, page = visit('btc', size=size, get={'/api/report': was}, store={'ss_performance_mode_v1': 'false', 'ss_lang_v1': lang}, wait='[data-report-fixed]')
        page.wait_for_timeout(700)
        b, x = page.locator('[data-report-fixed]').bounding_box(), page.locator('[data-report-fixed-close]').bounding_box()
        ok = b['x'] >= 0 and b['y'] >= 0 and b['x'] + b['width'] <= size[0] and abs(b['x'] * 2 + b['width'] - size[0]) < 2 and x['x'] + x['width'] <= size[0]
        check(f'the note is all on the screen, {size[0]} wide, {lang}', ok, b)
        if ok:
            page.locator('[data-report-fixed-close]').tap()
            check('and it can be closed', page.locator('[data-report-fixed]').count() == 0)
        ctx.close()
    ctx, page = visit('btc', get={'/api/report': was}, wait='[data-report-fixed]')
    check('what was reported is fixed: that is told', 'fixed in this version' in page.locator('[data-report-fixed]').inner_text())
    page.locator('[data-report-fixed-open]').tap()
    page.locator('[data-report-sent=ABC234]').wait_for()
    check('and it leads to the list', 'Fixed in 3.9.65' in page.locator('[data-report-sent=ABC234]').inner_text() and page.locator('[data-report-fixed]').count() == 0)
    page.reload()
    page.wait_for_selector('.ss-card')
    page.wait_for_timeout(1500)
    check('once', page.locator('[data-report-fixed]').count() == 0 and page.evaluate("() => localStorage.getItem('ls-reports-told')") == '["ABC234"]')
    ctx.close()
    TOO = "() => [...document.querySelectorAll('[data-report] *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1 || (e.matches('a, button, label') && e.scrollWidth > e.clientWidth + 1)); }).map((e) => e.textContent.slice(0, 40))"
    ENGLISH = ('Report a problem', 'What went wrong?', 'Add a picture', 'Your name on', 'Add the facts', 'Read what goes along', 'It could not be', 'Copy for Discord', 'Only the maker', 'Complete Privacy is on', 'Thank you', 'Its number', 'Report another', 'What you have', 'Fixed in')
    for lang in LANGS:
        ctx, page = visit('btc', (320, 640), get={'/api/report': facts}, more=answer([{'ok': False, 'error': 'not-sent'}, DONE]), store={'ss_lang_v1': lang})
        page.locator('button', has_text='⚙').first.tap()
        page.locator('.ls-pop [data-settings-tab=help]').tap()
        page.locator('[data-report-said]').fill('abc def')
        page.locator('[data-report-file]').set_input_files(files[0])
        page.locator('[data-report-picture]').wait_for()
        page.locator('[data-report-send]').tap()
        page.wait_for_selector('[data-report-failed]')
        words, wide_ = page.locator('[data-report]').inner_text(), page.evaluate(TOO)
        page.locator('[data-report-send]').tap()
        page.wait_for_selector('[data-report=sent]')
        words, wide_ = (words + page.locator('[data-report]').inner_text()).lower(), wide_ + page.evaluate(TOO)
        english = [t for t in ENGLISH if t.lower() in words]
        check(f'in {lang}: it fits, and all of it is in {lang}', not wide_ and not english and 'abc234' in words and not page.errs, (wide_[:4], english, page.errs[:2]))
        ctx.close()

    print('--- Display: two ways, two buttons', flush=True)
    kept = {'ss_minimal_mode_v1': 'false'}
    ways = "() => Object.fromEntries([...document.querySelectorAll('.ls-pop [data-way]')].map((b) => [b.dataset.way, b.getAttribute('aria-pressed') === 'true']))"
    grid = "() => document.querySelector('.ssdesk') ? 'pages' : 'grid'"
    ctx, page = visit('btc', (1366, 820), store=kept, wait='.ssdesk')
    settings(page, 'Display')
    check('on a computer the six pages are on, and said to be', page.evaluate(ways).get('desk-on') is False and page.evaluate(ways).get('desk-off') is True and page.evaluate(grid) == 'pages', page.evaluate(ways))
    check('and that they always show the same cards', page.locator('[data-cards-note]').count() == 1)
    page.locator('[data-way=desk-on]').click()
    page.wait_for_function("() => !document.querySelector('.ssdesk')")
    check('one click: the card grid, and the note is gone', page.evaluate(ways)['desk-on'] and not page.evaluate(ways)['desk-off'] and page.locator('[data-cards-note]').count() == 0, page.evaluate(ways))
    page.locator('[data-way=desk-on]').click()
    page.wait_for_timeout(200)
    check('clicked again, it stays', page.evaluate(grid) == 'grid' and page.evaluate(ways)['desk-on'])
    page.reload()
    page.wait_for_selector('.ss-card', timeout=60000)
    check('also after the page is opened again', page.evaluate(grid) == 'grid')
    settings(page, 'Display')
    page.locator('[data-way=desk-off]').click()
    page.wait_for_selector('.ssdesk')
    check('and back', page.evaluate(ways)['desk-off'] and not page.evaluate(ways)['desk-on'] and not page.errs, page.errs[:2])
    ctx.close()
    ctx, page = visit('btc', store=kept)
    one = "() => [...document.querySelectorAll('.ss-card')].filter((c) => { const r = c.getBoundingClientRect(); return r.width && r.right > 0 && r.left < innerWidth; }).length"
    check('a phone shows one card at a time', page.evaluate(one) == 1, page.evaluate(one))
    settings(page, 'Display')
    check('it says so, and nothing of the pages', page.evaluate(ways).get('phone-on') is True and page.evaluate(ways).get('phone-off') is False and page.locator('[data-cards-note]').count() == 0, page.evaluate(ways))
    page.locator('[data-way=phone-off]').tap()
    page.locator('.ls-pop button', has_text='✕').first.tap()
    page.wait_for_timeout(500)
    check('one tap: all of them, one under the other', page.evaluate(one) > 3, page.evaluate(one))
    settings(page, 'Display')
    page.locator('[data-way=phone-on]').tap()
    page.locator('.ls-pop button', has_text='✕').first.tap()
    page.wait_for_timeout(500)
    check('and back', page.evaluate(one) == 1 and not page.errs, (page.evaluate(one), page.errs[:2]))
    ctx.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='/tmp/ls-ui-dist')
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    ap.add_argument('--webkit', action='store_true', help="Safari's engine, as Playwright installs it")
    ap.add_argument('--part', choices=['all', 'plugs', 'rest'], default='all', help='plugs: the smart plugs and the two ways of the layout')
    args = ap.parse_args()

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=args.dist))
    srv.daemon_threads = True
    port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://{"127.0.0.1" if args.webkit else HOST}:{port}/'

    with sync_playwright() as p:
        browser = p.webkit.launch() if args.webkit else p.chromium.launch(executable_path=args.chrome, headless=True, args=[
            f'--host-resolver-rules=MAP {HOST} 127.0.0.1', '--disable-background-networking', '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])

        def visit(coin, size=(390, 844), has=None, more={}, get={}, store={}, wait='.ss-card', query=''):
            """A dashboard on a phone that was set up before, and nothing else chosen."""
            ctx = browser.new_context(viewport={'width': size[0], 'height': size[1]}, locale='en-US', service_workers='block', has_touch=True)
            keep = {'ss_wizard_completed_v1': 'true', 'ss_api_key_v1': 'k', 'ls_news_seen_v1': 'all', 'ss_pulse_onboard_seen_v1': '1', 'ss_performance_mode_v1': 'true', **store}
            ctx.add_init_script('for (const [k, v] of Object.entries(%s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);' % json.dumps(keep))
            ctx.route('**/coin.js', lambda r: r.fulfill(status=200, content_type='application/javascript', body=f"window.__LS_COIN='{coin}';"))
            ctx.route('https://**', lambda r: r.abort())
            page, st = ctx.new_page(), {**T.state(coin), **(has or {})}
            page.errs, page.posts, socks = [], [], []
            answers = {'/api/state': st, '/api/config': {'payoutAddress': st['payoutAddress'], 'ok': True}, '/api/health/detailed': T.HEALTH,
                       '/api/ports': {'main': '3335' if coin == 'bch' else '3333', 'hobby': '3334', 'tls': '4333', 'nicehash': '4334', 'sv2': '3336', 'sv2Pubkey': 'x', 'platform': 'umbrel', 'coin': coin},
                       '/api/health': {'status': 'healthy'}, '/api/stratum/health': {'status': 'healthy', 'ports': {}}, '/api/auth/mode': {'mode': 'password', 'platform': 'umbrel', 'coin': coin}, '/api/daily': {'days': []}, **get}

            def api(route):
                path = re.sub(r'^https?://[^/]+', '', route.request.url).split('?')[0]
                if route.request.method == 'POST':
                    page.posts.append((path, json.loads(route.request.post_data or '{}')))
                    if path in more:                   # the pool does what it is told, and tells every open dashboard
                        more[path](st, answers, page.posts[-1][1])
                        for s in socks:
                            s.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))
                route.fulfill(status=200, content_type='application/json', body=json.dumps(answers.get(path, {'ok': True})))
            ctx.route('**/api/**', api)
            page.on('pageerror', lambda e: page.errs.append(str(e)[:200]))
            page.route_web_socket(re.compile(r'.*/api/ws.*'), lambda s: (socks.append(s), s.send(json.dumps({'type': 'STATE_UPDATE', 'data': st}))))
            page.goto(base + query)
            page.wait_for_selector(wait, timeout=60000)
            return ctx, page

        def settings(page, tab):
            page.locator('button:has-text("⚙"), [data-settings]').first.tap()      # (BareBones has a small gear of its own, 3.9.71)
            page.locator('.ls-pop').first.wait_for()
            page.locator('.ls-pop button').filter(has_text=re.compile(rf'^{tab}$', re.I)).first.tap()

        tiles = lambda page: page.locator('.ls-pop [data-theme-tile]')   # noqa: E731
        on = lambda page: page.evaluate("() => [...document.querySelectorAll('.ls-pop [data-theme-tile]')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.themeTile)")   # noqa: E731

        if args.part != 'rest':
            plugs_and_layout(visit, settings)
        if args.part == 'plugs':
            browser.close()
            srv.shutdown()
            return done()
        for coin, want in LOOKS.items():
            print(f"--- {'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'}: a tap on every theme", flush=True)
            ctx, page = visit(coin)
            lists = {}
            settings(page, 'Main')
            for tab in page.evaluate("() => [...document.querySelectorAll('.ls-pop button')].map((b) => b.textContent.trim()).filter((t) => /^(Main|Pool|Display|Language|Privacy|Pulse|Hunt|My miners|Webhooks|Debug|Help)$/i.test(t))"):
                page.locator('.ls-pop button').filter(has_text=re.compile(rf'^{tab}$', re.I)).first.tap()
                page.wait_for_timeout(150)
                for name, drawn in page.evaluate("() => [...document.querySelectorAll('.ls-pop select')].map((s) => [s.id || Object.keys(s.dataset)[0] || '?', getComputedStyle(s).webkitAppearance === 'none' || getComputedStyle(s).appearance === 'none'])"):
                    lists[f'{tab}: {name}'] = drawn
            check('every list to pick from is drawn by the app', len(lists) >= 2 and all(lists.values()), lists)
            page.reload()
            page.wait_for_selector('.ss-card', timeout=60000)
            settings(page, 'Themes')
            tiles(page).first.wait_for()
            ids = page.evaluate("() => [...document.querySelectorAll('.ls-pop [data-theme-tile]')].map((b) => b.dataset.themeTile)")
            check('a tile for every look', len(ids) == len(want), ids)
            # from the last to the first, so each of them is a change
            for i in reversed(range(len(ids))):
                was = page.evaluate("() => { window.__stays = 1; window.__was = document.querySelector('.ss-card, .bare'); return document.documentElement.dataset.theme; }")
                tiles(page).nth(i).tap()
                try:                                    # everything is drawn anew, in the same page (3.9.56)
                    page.wait_for_function('() => !(window.__was && window.__was.isConnected) && document.querySelector(".ss-card, .bare")', timeout=30000)
                except Exception:                       # noqa: BLE001
                    pass
                now = page.evaluate("() => !window.__stays || (window.__was && window.__was.isConnected) ? null : document.documentElement.dataset.theme")
                check(f'{ids[i]}: a tap puts it on, and the page stays', now is not None and (now == want[i] if want[i] else now not in LOOKS[coin]), {'before': was, 'after': now})
                if now is None:
                    page.reload()
                    page.wait_for_selector('.ss-card', timeout=60000)
                settings(page, 'Themes')
                tiles(page).first.wait_for()
                check('  and its tile has the tick, alone', on(page) == [ids[i]], on(page))
                check('  beside its name, not on it', page.evaluate(CLEAR), page.evaluate(CLEAR))
            check('no errors on the page', not page.errs, page.errs[:2])
            ctx.close()
        for coin in LOOKS:
            print(f"--- {'LoneStrike' if coin == 'btc' else 'LoneStrike Cash'}: whom a block pays", flush=True)
            st = T.state(coin)
            far = {'btc': 'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4', 'bch': 'bitcoincash:qpm2qsznhks23z7629mms6s7cwef74vcwvy22gdx6a'}[coin]
            st['workers'][1].update(name=f'{far}.garage', pays=far)
            ctx, page = visit(coin, has={'workers': st['workers']})
            settings(page, 'Main')
            book = page.locator('.ls-pop [data-manual]')
            check('the manual is one tap away', book.count() == 1 and re.fullmatch(rf'https://danhaus93-ops\.github\.io/solostrike-umbrel/LoneStrike{"-Cash" if coin == "bch" else ""}-Manual-Phone\.pdf', book.get_attribute('href')) and book.get_attribute('target') == '_blank', book.all_inner_texts())
            note = page.locator('.ls-pop [data-pays-note]')
            check('Settings say that the username counts', 'username of the miner' in note.inner_text() and ('Over Stratum V2 it is always this one' in note.inner_text()) == (coin == 'bch'), note.inner_text())
            page.wait_for_timeout(300)
            there = page.locator('.ls-pop [data-pays-elsewhere]')
            check('and name the miner that pays another address, alone', there.count() == 1 and there.inner_text().strip().endswith(': garage'), there.all_inner_texts())
            page.locator('.ls-pop button', has_text='✕').first.tap()
            for who, want in (('garage', 'other'), (st['workers'][0]['name'].split('.')[-1], 'own')):
                page.evaluate("(n) => { const e = [...document.querySelectorAll('[title]')].find((x) => x.title.endsWith('.' + n) && x.closest('.ss-card')); e.click(); }", who)
                row = page.locator('[data-pays]')
                row.first.wait_for()
                check(f'{who}: its window says so, too' if want == 'other' else f'{who}: its window shows the address, and no warning', row.get_attribute('data-pays') == want and ('not the address in Settings' in page.locator('.ls-pop').last.inner_text()) == (want == 'other'), (row.get_attribute('data-pays'), row.inner_text()))
                page.keyboard.press('Escape')
                page.wait_for_timeout(300)
            check('no errors on the page', not page.errs, page.errs[:2])
            ctx.close()
        print('--- My miners', flush=True)

        def config(st, answers, body):
            if 'care' in body:
                st['careSettings'] = {**st['careSettings'], **body['care']}
            if 'tempLimits' in body:
                st['tempLimits'] = body['tempLimits']
        ctx, page = visit('btc', has={'careSettings': {'restart': False, 'afterMin': 10}, 'tempLimits': {'amber': 70, 'red': 78}, 'care': {'doing': {}, 'past': []}}, more={'/api/config': config})
        settings(page, 'My miners')
        sent = lambda: [b for q, b in page.posts if q == '/api/config']   # noqa: E731
        switch, box = page.locator('[data-care-switch]'), page.locator('[data-miner-care]')
        check('restarting is off until it is switched on, and then asks nothing more', switch.get_attribute('aria-checked') == 'false' and page.locator('[data-care-min]').count() == 0)
        check("the limits are the pool's", page.locator('.ls-pop input[aria-label$="°C"]').evaluate_all('(l) => l.map((e) => e.value)') == ['70', '78'], page.locator('.ls-pop input').evaluate_all('(l) => l.map((e) => e.type + e.value)'))
        switch.tap()
        page.wait_for_selector('[data-care-min]')
        check('a tap switches it on, at the pool', switch.get_attribute('aria-checked') == 'true' and sent() == [{'care': {'restart': True}}], sent())
        page.locator('[data-care-min="30"]').tap()
        page.wait_for_function("() => document.querySelector('[data-care-min=\"30\"]').getAttribute('aria-pressed') === 'true'")
        for _ in range(60):      # the button is pressed at once, the request follows it: on a busy computer a moment later
            if len(sent()) > 1:
                break
            page.wait_for_timeout(50)
        check('and the minutes', sent()[-1] == {'care': {'afterMin': 30}} and page.locator('[data-care-min][aria-pressed=true]').count() == 1, sent())
        page.locator('.ls-pop input[aria-label$="°C"]').nth(1).fill('72')
        page.locator('.ls-pop input[aria-label$="°C"]').nth(1).blur()
        page.wait_for_timeout(1500)
        check('a new limit reaches the pool too, for the message is sent from there', sent()[-1] == {'tempLimits': {'amber': 70, 'red': 72}}, sent())
        switch.tap()
        page.wait_for_function("() => !document.querySelector('[data-care-min]')")
        check('and off again', sent()[-1] == {'care': {'restart': False}} and 'Bitaxe' in box.inner_text(), sent()[-1])
        check('the names of the miners are on the same page', page.locator('.ls-pop').inner_text().upper().count('ALIASES') >= 1, '')
        check('no errors on the page', not page.errs, page.errs[:2])
        ctx.close()

        # 3.9.68: how often each of them hung, those that keep doing it first, and which step helped
        t0, who = int(time.time() * 1000), lambda n: 'bc1qexampleexampleexampleexampleexample00.' + n   # noqa: E731
        did = lambda n, ago, ok=True, **more: {'name': who(n), 'at': t0 - int(ago * 3600e3), 'ok': ok, 'tookMs': 96000 if ok else None, **more}   # noqa: E731
        often = {'doing': {}, 'past': [did('octaxe', 120.5, False), did('octaxe', 120.3, False), did('octaxe', 120, how='power'), did('octaxe', 70), did('octaxe', 40), did('bitaxe', 1)],
                 'hangs': {who('octaxe'): {'n': 3, 'last': t0 - 40 * 3600000}, who('bitaxe'): {'n': 1, 'last': t0 - 3600000}}}
        for lang in ('en', *LANGS):
            ctx, page = visit('btc', (320, 640), has={'careSettings': {'restart': True, 'afterMin': 10}, 'care': often}, store={'ss_lang_v1': lang})
            page.locator('button', has_text='⚙').first.tap()
            page.locator('.ls-pop').first.wait_for()
            page.locator('.ls-pop [data-settings-tab=aliases]').tap()
            page.wait_for_selector('[data-care-past]')
            got = page.locator('[data-care-of]').evaluate_all("(l) => l.map((e) => [e.dataset.careOf.split('.')[1], e.querySelector('[data-hung]').textContent, e.children.length - 1])")
            wide = page.locator('[data-care-past]').evaluate("(e) => { const b = e.getBoundingClientRect(); return [...e.querySelectorAll('*')].filter((x) => { const r = x.getBoundingClientRect(); return r.width && (r.left < b.left - 1 || r.right > b.right + 1); }).map((x) => x.textContent.slice(0, 40)); }")
            if lang == 'en':
                check('one that keeps hanging comes first, with how often, and at most three tries each', got == [['octaxe', '⚠ hung 3× in 7 days', 3], ['bitaxe', 'hung 1× in 7 days', 1]], got)
                rows = page.locator('[data-care-past]').inner_text()
                check('and which step it was', rows.count('↻ back after 96 seconds') == 3 and rows.count('⚡ back after 96 seconds') == 1 and 'did not help' not in rows and page.locator('[data-care-signs]').count() == 1, rows)
            check(f'in {lang} on a small phone it fits', not wide and (lang == 'en' or 'hung' not in got[0][1]) and not page.errs, (wide, got, page.errs[:2]))
            ctx.close()

        print('--- Webhooks: what one is told of', flush=True)
        hooks = [{'id': 'wh_1', 'name': 'My Discord', 'urlPreview': 'https://discord.com/…', 'events': ['block_found', 'worker_offline']}]

        def events(st, answers, body):
            if body.get('op') == 'events':
                hooks[0]['events'] = body['events']
        ctx, page = visit('btc', more={'/api/webhooks': events}, get={'/api/webhooks': {'hooks': hooks, 'ok': True}})
        settings(page, 'Webhooks')
        page.locator('.ls-pop button', has_text=re.compile('^Edit$', re.I)).tap()
        one = page.locator('[data-hook-open]')
        one.wait_for()
        ticked = lambda: one.locator('label').evaluate_all('(l) => l.filter((e) => e.querySelector("input").checked).map((e) => e.textContent.trim())')   # noqa: E731
        check('Edit shows what it is told of now', ticked() == ['Block found (strike)', 'Worker offline'], ticked())
        one.locator('label', has_text='Miner too hot').tap()
        one.locator('label', has_text='Worker offline').tap()
        one.locator('button', has_text=re.compile('^Save$', re.I)).tap()
        page.wait_for_function("() => !document.querySelector('[data-hook-open]')")
        page.wait_for_timeout(300)
        check('Save tells the pool, and the list has it', page.posts[-1] == ('/api/webhooks', {'op': 'events', 'id': 'wh_1', 'events': ['block_found', 'miner_hot']}) and 'miner too hot' in page.locator('.ls-pop').inner_text().lower().split('configured')[-1], page.posts[-1])
        # the weekly report: only there for who gets it, and there to be seen before Sunday
        check('no report for one that does not get it', page.locator('[data-hook-week]').count() == 0)
        page.locator('.ls-pop button', has_text=re.compile('^Edit$', re.I)).tap()
        one.locator('label', has_text='Weekly report, Sundays at 6 pm').tap()
        one.locator('button', has_text=re.compile('^Save$', re.I)).tap()
        page.locator('[data-hook-week]').tap()
        page.wait_for_timeout(400)
        check('Send the week so far', page.posts[-1] == ('/api/webhooks', {'op': 'week', 'id': 'wh_1'}) and '✓ Sent' in page.locator('.ls-pop').inner_text(), page.posts[-1])
        check('no errors on the page', not page.errs, page.errs[:2])
        ctx.close()
        browser.close()
    srv.shutdown()
    return done()


def done():
    print('\nall passed' if not failures else f'\n{len(failures)} FAILED: ' + '; '.join(failures))
    sys.exit(1 if failures else 0)


if __name__ == '__main__':
    main()
