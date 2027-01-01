#!/usr/bin/env python3
"""The dashboard's nginx rules, as LoneStrike and as LoneStrike Cash (3.9.13).

iOS takes a Home Screen icon's picture and name from the page as the server
sends it, before the app runs. LoneStrike Cash runs this same dashboard with
LS_COIN=bch, so the server has to send Cash's own: its green icon, its name
and its colour. This renders nginx.conf.template the way the image does at
start (envsubst on API_HOST, LS_COIN and LS_APP_VERSION), serves a build of
the dashboard with it, once per app, and checks what a phone gets:

  - the page's title, Home Screen name (apple-mobile-web-app-title) and colour
  - the icons and the manifest: Cash's files from /bch/ as Cash, LoneStrike's
    as LoneStrike, at the same addresses, not cached for good
  - /coin.js, the built files (still cached for good) and a deep link
  - every file in public/bch/ is one the rules serve in Cash's place

3.9.14: Safari asks for a Home Screen icon without cookies, and browsers ask
for the manifest without them, so behind Umbrel's login they got its sign-in
page. Every icon and manifest address the page and the manifest name must:
  - pass Umbrel's login rule without a login: its path is an exact entry of
    PROXY_AUTH_WHITELIST in docker-compose.yml, and the whitelist is only
    those files plus /metrics and /api/device
  - carry ?v=, an address no phone kept from before 3.9.13, when these files
    were sent as unchanging for 30 days
  - be one the service worker caches, at that same address

3.9.71: the API's name is looked up at Docker's name server while nginx runs (tests/images/test_moved.py). On StartOS there
is no such server, and the package fills in an address: with one, every request has to get through without a lookup.

    sudo apt-get install -y nginx-light
    python3 tests/ui/test_nginx_coin.py --dist <vite build> --template danhaus93-solostrike/ui/nginx.conf.template
"""
import argparse, hashlib, http.server, json, os, re, shutil, socket, subprocess, sys, tempfile, threading, time, urllib.request
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
fails = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  -> {str(detail)[:300]}'))
    if not ok:
        fails.append(name)


def render(template, coin, port, dist):
    # what the image's envsubst does: only these three names
    s = open(template).read()
    for k, v in (('API_HOST', '127.0.0.1'), ('LS_COIN', coin), ('LS_APP_VERSION', '9.9.9' if coin == 'bch' else '')):
        s = s.replace('${' + k + '}', v)
    assert '${' not in s.replace('${LS_', ''), 'an unsubstituted name is left'
    s = s.replace('listen 8080;', f'listen 127.0.0.1:{port};')
    return s.replace('root /usr/share/nginx/html;', f'root {dist};')


def serve(template, coin, port, dist):
    d = tempfile.mkdtemp(prefix=f'nginx-{coin}-')
    open(f'{d}/site.conf', 'w').write(render(template, coin, port, dist))
    open(f'{d}/nginx.conf', 'w').write(f"""pid {d}/nginx.pid;
error_log {d}/error.log;
events {{}}
http {{
    include /etc/nginx/mime.types;
    access_log off;
    client_body_temp_path {d}; proxy_temp_path {d}; fastcgi_temp_path {d}; uwsgi_temp_path {d}; scgi_temp_path {d};
    include {d}/site.conf;
}}
""")
    t = subprocess.run(['nginx', '-t', '-c', f'{d}/nginx.conf'], capture_output=True, text=True)
    check(f'{coin}: nginx takes the rules', t.returncode == 0, t.stderr[-400:])
    subprocess.run(['nginx', '-c', f'{d}/nginx.conf'], check=True)
    for _ in range(50):
        try:
            urllib.request.urlopen(f'http://127.0.0.1:{port}/coin.js', timeout=1)
            break
        except Exception:  # noqa: BLE001
            time.sleep(0.1)
    return d


def get(port, path):
    with urllib.request.urlopen(f'http://127.0.0.1:{port}{path}', timeout=5) as r:
        return r.status, dict((k.lower(), v) for k, v in r.headers.items()), r.read()


def sha(b):
    return hashlib.sha256(b).hexdigest()


class Links(HTMLParser):
    """the icon and manifest addresses a page names"""
    def __init__(self):
        super().__init__()
        self.found = []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'link' and set((a.get('rel') or '').lower().split()) & {'icon', 'apple-touch-icon', 'manifest'}:
            self.found.append(a.get('href') or '')
        if tag == 'meta' and a.get('property') == 'og:image':
            self.found.append(a.get('content') or '')


def page_addresses(page):
    p = Links()
    p.feed(page)
    return p.found


def manifest_addresses(manifest):
    out = [i.get('src', '') for i in manifest.get('icons', [])]
    for sc in manifest.get('shortcuts', []):
        out += [i.get('src', '') for i in sc.get('icons', [])]
    return out


def whitelist(compose):
    """PROXY_AUTH_WHITELIST of the app_proxy, as Umbrel splits it"""
    m = re.search(r'PROXY_AUTH_WHITELIST:\s*"([^"]*)"', open(compose).read())
    return [x for x in re.split(r'[, ]+', m.group(1)) if x] if m else []


def passes_login(address, rules):
    """Umbrel reads the rule without the query string. An exact entry is let
    through by every umbrelOS: 2.x's app gateway and 1.7's app-proxy match it
    exactly, 1.2-1.4's as the path and its subpaths."""
    return address.split('?')[0] in rules


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', required=True)
    ap.add_argument('--template', default=os.path.join(ROOT, 'danhaus93-solostrike', 'ui', 'nginx.conf.template'))
    ap.add_argument('--compose', default=os.path.join(ROOT, 'danhaus93-solostrike', 'docker-compose.yml'))
    args = ap.parse_args()
    if not shutil.which('nginx'):
        sys.exit('nginx is needed: sudo apt-get install -y nginx-light')
    dist = os.path.abspath(args.dist)

    # the files the rules serve in Cash's place are exactly public/bch/'s
    tpl = open(args.template).read()
    m = re.search(r'location ~ \^/\(([^)]*)\)\$', tpl)
    served = sorted(n.replace('\\.', '.') for n in m.group(1).split('|')) if m else []
    bch = sorted(os.listdir(os.path.join(dist, 'bch')))
    check('the rules serve every file of public/bch/ in its place, and only those', served == bch, (served, bch))
    for n in bch:
        check(f'{n}: LoneStrike has its own at the same address', os.path.exists(os.path.join(dist, n)))

    rules = whitelist(args.compose)
    sw = open(os.path.join(dist, 'sw.js')).read()
    shell = re.findall(r"'(/[^']*)'", sw[sw.find('SHELL_ASSETS'):sw.find('];', sw.find('SHELL_ASSETS'))])
    named = set()

    want = {
        'bch': dict(name='LoneStrike Cash', theme='#08221c', files='bch'),
        'btc': dict(name='LoneStrike', theme='#F5A623', files=''),
    }
    for i, (coin, w) in enumerate(want.items()):
        port = 18190 + i
        d = serve(args.template, coin, port, dist)
        try:
            for path in ('/', '/settings'):
                code, h, body = get(port, path)
                page = body.decode('utf-8', 'replace')
                check(f'{coin} {path}: the page says {w["name"]}', code == 200
                      and f'<title>{w["name"]}</title>' in page
                      and f'name="apple-mobile-web-app-title" content="{w["name"]}"' in page, page[:400])
                check(f'{coin} {path}: in its own colour', f'name="theme-color" content="{w["theme"]}"' in page, page[:600])
                check(f'{coin} {path}: never cached', 'no-store' in h.get('cache-control', ''), h.get('cache-control'))
            for n in bch:
                code, h, body = get(port, '/' + n)
                own = open(os.path.join(dist, w['files'], n), 'rb').read()
                check(f'{coin} /{n}: {w["name"]}\'s own', code == 200 and sha(body) == sha(own))
                check(f'{coin} /{n}: not cached for good', h.get('cache-control') == 'no-cache', h.get('cache-control'))
            code, h, body = get(port, '/manifest.webmanifest')
            check(f'{coin}: the manifest names {w["name"]}', json.loads(body).get('name') == w['name'], body[:200])

            # 3.9.14: what a phone asks for without a login
            page = get(port, '/')[2].decode('utf-8', 'replace')
            addresses = page_addresses(page)
            mf = [a for a in addresses if 'manifest' in a]
            check(f'{coin}: the page names one manifest', len(mf) == 1, addresses)
            if mf:
                code, h, body = get(port, mf[0])
                manifest = json.loads(body)
                check(f'{coin} {mf[0]}: names {w["name"]}', code == 200 and manifest.get('name') == w['name'], body[:200])
                check(f'{coin} {mf[0]}: not cached for good', h.get('cache-control') == 'no-cache', h.get('cache-control'))
                addresses += manifest_addresses(manifest)
            check(f'{coin}: the page and manifest name the Home Screen icons', len(addresses) >= 6, addresses)
            for a in sorted(set(addresses)):
                named.add(a.split('?')[0])
                check(f'{coin} {a}: gets past Umbrel\'s login without one', passes_login(a, rules), rules)
                check(f'{coin} {a}: a new address (?v=), not one a phone kept', '?v=' in a)
                check(f'{coin} {a}: the service worker caches it there', a in shell, shell)
                if a.split('?')[0].endswith('.png'):
                    code, h, body = get(port, a)
                    own = open(os.path.join(dist, w['files'], a.split('?')[0].lstrip('/')), 'rb').read()
                    check(f'{coin} {a}: {w["name"]}\'s own', code == 200 and sha(body) == sha(own))
                    check(f'{coin} {a}: not cached for good', h.get('cache-control') == 'no-cache', h.get('cache-control'))
            code, h, body = get(port, '/coin.js')
            check(f'{coin}: /coin.js says {coin}', f"window.__LS_COIN='{coin}'" in body.decode(), body)
            assets = [f for f in os.listdir(os.path.join(dist, 'assets')) if f.endswith('.js')]
            code, h, body = get(port, '/assets/' + assets[0])
            check(f'{coin}: built files are still cached for good', 'immutable' in h.get('cache-control', ''), h.get('cache-control'))
        finally:
            subprocess.run(['nginx', '-s', 'stop', '-c', f'{d}/nginx.conf'], capture_output=True)

    # nothing else gets past the login: the whitelist is these files and the
    # two it had (/metrics, /api/device)
    check('the login whitelist is the icons and manifest, /metrics and /api/device, nothing more',
          sorted(rules) == sorted(named | {'/metrics', '/api/device'}), (sorted(rules), sorted(named)))

    # an address instead of a name: nothing is looked up
    class Api(http.server.BaseHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'

        def log_message(self, *a):
            pass

        def do_GET(self):
            if self.headers.get('Upgrade'):
                self.connection.sendall(f'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nX-Asked: {self.path}\r\n\r\n'.encode())
                self.close_connection = True
                return
            body = self.path.encode()
            self.send_response(200)
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self):
            self.rfile.read(int(self.headers.get('Content-Length', 0)))
            self.do_GET()
    api = http.server.ThreadingHTTPServer(('127.0.0.1', 3001), Api)
    api.daemon_threads = True
    threading.Thread(target=api.serve_forever, daemon=True).start()
    d = serve(args.template, 'btc', 18195, dist)
    try:
        for path in ('/api/health', '/api/miners/poll/bc1qexample.garage%20%2F%202?x=a%26b', '/metrics'):
            t0 = time.time()
            got = get(18195, path)[2].decode()
            check(f'API_HOST is an address: {path} gets there as it was sent, at once', got == path and time.time() - t0 < 2, (got, time.time() - t0))
        with socket.create_connection(('127.0.0.1', 18195), timeout=5) as s:
            s.sendall(b'GET /api/ws?key=abc HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n')
            head = s.recv(2000).decode('latin-1')
        check('and the live connection with its key', ' 101 ' in head and 'X-Asked: /api/ws?key=abc\r' in head, head)
    finally:
        subprocess.run(['nginx', '-s', 'stop', '-c', f'{d}/nginx.conf'], capture_output=True)
        api.shutdown()

    print(f'\n{"all checks passed" if not fails else str(len(fails)) + " FAILED: " + ", ".join(fails)}')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
