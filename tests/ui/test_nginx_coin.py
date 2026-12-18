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

    sudo apt-get install -y nginx-light
    python3 tests/ui/test_nginx_coin.py --dist <vite build> --template danhaus93-solostrike/ui/nginx.conf.template
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request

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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', required=True)
    ap.add_argument('--template', default=os.path.join(ROOT, 'danhaus93-solostrike', 'ui', 'nginx.conf.template'))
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
            code, h, body = get(port, '/coin.js')
            check(f'{coin}: /coin.js says {coin}', f"window.__LS_COIN='{coin}'" in body.decode(), body)
            assets = [f for f in os.listdir(os.path.join(dist, 'assets')) if f.endswith('.js')]
            code, h, body = get(port, '/assets/' + assets[0])
            check(f'{coin}: built files are still cached for good', 'immutable' in h.get('cache-control', ''), h.get('cache-control'))
        finally:
            subprocess.run(['nginx', '-s', 'stop', '-c', f'{d}/nginx.conf'], capture_output=True)

    print(f'\n{"all checks passed" if not fails else str(len(fails)) + " FAILED: " + ", ".join(fails)}')
    sys.exit(1 if fails else 0)


if __name__ == '__main__':
    main()
