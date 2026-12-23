#!/usr/bin/env python3
"""Makes the pictures of the Steampunk globe's map from old-map.js, in a browser:

    public/steam/map.webp, map-cash.webp                      what the globe wears
    public/static/pulse-map-steampunk.png, -cash-steam.png    Performance Mode's flat map

    pip install playwright pillow; python3 tools/bake_old_map.py [--chrome /usr/bin/google-chrome]

A new picture has a new address: put the first 8 letters of its md5 after ?v= in
src/components/steam/OldGlobe.js (tests/ui/test_miner_art.mjs says if one is stale)."""
import argparse
import base64
import functools
import hashlib
import http.server
import io
import pathlib
import socketserver
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

UI = pathlib.Path(__file__).resolve().parent.parent
JS = """async ([coin, W]) => {
  const { INKS, coasts, oldMap } = await import('/tools/old-map.js');
  const rose = new Image(); rose.src = `/tools/rose${coin === 'bch' ? '-cash' : ''}.webp`; await rose.decode();
  return oldMap(coasts(await (await fetch('/public/world-atlas-land-50m.json')).json()), INKS[coin], rose, W).toDataURL('image/png');
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--chrome', default='/usr/bin/google-chrome')
    args = ap.parse_args()
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(UI)))
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=args.chrome, headless=True)
        page = browser.new_page()
        page.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html', wait_until='commit')
        for coin, skin, flat in (('btc', 'map', 'steampunk'), ('bch', 'map-cash', 'cash-steam')):
            for wide, path in ((2048, UI / f'public/steam/{skin}.webp'), (2400, UI / f'public/static/pulse-map-{flat}.png')):
                im = Image.open(io.BytesIO(base64.b64decode(page.evaluate(JS, [coin, wide]).split(',')[1]))).convert('RGB')
                if path.suffix == '.webp':
                    im.save(path, quality=88, method=6)
                else:
                    im.quantize(96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(path, optimize=True)
                print(path.name, im.size, path.stat().st_size, hashlib.md5(path.read_bytes()).hexdigest()[:8])
        browser.close()


if __name__ == '__main__':
    main()
