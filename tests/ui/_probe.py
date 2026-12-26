"""Safari's engine, a fresh browser's first page: what does the Iron Mole's picture wait for?"""
import re, sys, os, json
here = os.path.dirname(os.path.abspath(__file__))
src = open(f'{here}/test_rental_card_browser.py').read()
REC = r"""(() => { const T = window.__T = {asked: [], ran: [], vis: [], gaps: [], card: 0, app: 0, drawn: 0};
  const now = () => Math.round(performance.now()), R = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => { if (T.asked.length < 6000) T.asked.push(now()); return R((t) => { T.ran.push(now()); return f(t); }); };
  let last = now(), v = '';
  setInterval(() => { const n = now(); if (n - last > 150) T.gaps.push([last, n]); last = n;
    const s = document.visibilityState + '/' + document.hasFocus(); if (s !== v) { v = s; T.vis.push([n, s]); }
    if (!T.app && document.querySelector('.ss-card')) T.app = n; if (!T.card && document.querySelector('.mc-cells')) T.card = n; }, 20);
})()"""
a = "            page = ctx.new_page()\n"
assert src.count(a) >= 1
src = src.replace(a, "            ctx.add_init_script(REC)\n" + a, 1)
b = "                    page.drawn = time.time() - t0\n"
assert src.count(b) == 1
src = src.replace(b, b + "                    page.evaluate('() => { window.__T.drawn = Math.round(performance.now()); }')\n")
c = "        since = int(time.time() * 1000) - 22320000\n"
assert src.count(c) == 1
src = src.replace(c, c + """
        for w, h in ((390, 844), (430, 932)):
            ctx, page = open_app(w, h, state([rental(since)]))
            T = page.evaluate('() => ({...window.__T, paint: performance.getEntriesByType("resource").filter((e) => /mole|webp/.test(e.name)).map((e) => [e.name.split("/").pop(), Math.round(e.startTime), Math.round(e.responseEnd)]), fonts: performance.getEntriesByType("resource").filter((e) => /font|woff/.test(e.name)).map((e) => [e.name.slice(-40), Math.round(e.startTime), Math.round(e.responseEnd)])})')
            ran = T['ran']; wait = [(x, y - x) for x, y in zip(ran, ran[1:]) if y - x > 400]
            print(f'{w}x{h} after its card {page.drawn} | app {T["app"]} card {T["card"]} drawn {T["drawn"]} | frames asked {len(T["asked"])} ran {len(ran)} first {ran[:4]} longest waits {sorted(wait, key=lambda z: -z[1])[:5]} | busy {T["gaps"][:12]} | seen {T["vis"][:8]} | paintings {T["paint"][:14]} | fonts {T["fonts"][:6]}', flush=True)
            ctx.close()
        browser.close(); return
""")
sys.argv = ['x', '--card', 'mine', '--look', 'steampunk'] + sys.argv[1:]
exec(compile(src, f'{here}/test_rental_card_browser.py', 'exec'), {'__name__': '__main__', '__file__': f'{here}/test_rental_card_browser.py', 'REC': REC})
