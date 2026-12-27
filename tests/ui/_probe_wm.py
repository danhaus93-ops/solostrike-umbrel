import sys, io, json, re
sys.path.insert(0,'./tests/ui')
import test_cards_browser as T, argparse
from playwright.sync_api import sync_playwright
from PIL import Image
a=argparse.Namespace(dist=sys.argv[1],chrome='/usr/bin/google-chrome',webkit=False,quick=False)
src=open('./tests/ui/test_wall_browser.py',encoding='utf-8').read(); LIGHTS=re.search(r'LIGHTS = """(.*?)"""',src,re.S).group(1)
with sync_playwright() as p:
    b, visit = T.dashboard(p, a)
    for coin,theme,size in (('bch','greenback',(375,812)),):
        s={**T.state(coin),'networkStats':T.pulse()}; peers=s['networkStats']['peers']
        s['networkStats'] = {**s['networkStats'], 'peers': [{**{k: v for k, v in peers[i % len(peers)].items() if k != 'loc'}, 'pubkey': f'{(i + 1) * 2654435761 % 2**32:08x}' * 8, 'isOwn': i == 3, **({'loc': [[40, -75], [40, -75], [55, -5], [35, -120], [-35, -65]][i]} if i < 5 else {})} for i in range(14)]}
        pg=visit(coin,s,size,theme=theme,store={'ls_wall_v1':json.dumps({'on':True,'every':0,'night':False}),'ss_performance_mode_v1':'true'},wait='[data-wall]')
        for _ in range(9):
            if pg.evaluate("document.querySelector('.wall').dataset.wall")=='pulse': break
            pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(300)
        pg.wait_for_timeout(800); print(pg.evaluate(LIGHTS))
        print(pg.evaluate("""() => { const m = document.querySelector('.wl-map').getBoundingClientRect(); return { w: m.width, h: m.height, u: [...document.querySelectorAll('.wl-map u')].map((e) => [e.dataset.n || 1, +parseFloat(e.style.left).toFixed(1), +parseFloat(e.style.top).toFixed(1), e.offsetWidth]), s: [...document.querySelectorAll('.wl-map s')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return [e.textContent, e.dataset.side, +(r.left - m.left).toFixed(1), +(r.top - m.top).toFixed(1), +r.width.toFixed(1), +r.height.toFixed(1), getComputedStyle(e).fontSize]; }) }; }"""))
        pg.screenshot(path='/tmp/wm.png')
    b.close()
