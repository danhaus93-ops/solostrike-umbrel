#!/usr/bin/env python3
"""Smoke-test the API, UI and stunnel images built from this branch.

  api      Node 24, zeromq loads (prebuilt, no compiler in the image), runs as
           uid 1000
  ui       nginx serves the app as uid 101: no Google Fonts anywhere, the
           bundled fonts are served, the opaque iOS status bar, a service
           worker stamped for this build and served uncached
  stunnel  makes its certificate as nobody and completes a TLS handshake

Usage: test_images.py --api IMAGE --ui IMAGE --stunnel IMAGE
"""
import argparse, json, os, re, socket, ssl, subprocess, sys, tempfile, time, urllib.request

ap = argparse.ArgumentParser()
ap.add_argument('--api', required=True)
ap.add_argument('--ui', required=True)
ap.add_argument('--stunnel', required=True)
args = ap.parse_args()
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
UI_VERSION = json.load(open(os.path.join(REPO, 'danhaus93-solostrike', 'ui', 'package.json')))['version']

results = []
def check(name, cond, detail=''):
    results.append(bool(cond))
    print(('  ok   ' if cond else '  FAIL ') + name + ('' if cond or detail == '' else '  -> ' + str(detail)[:600]), flush=True)

def sh(*cmd, check=True):
    r = subprocess.run(list(cmd), capture_output=True, text=True, timeout=300)
    if check and r.returncode != 0:
        raise RuntimeError(f'{" ".join(cmd[:6])}... exited {r.returncode}: {r.stderr[-600:]}')
    return r

def get(url):
    with urllib.request.urlopen(url, timeout=10) as r:
        return r.status, dict(r.headers), r.read()

def wait(pred, timeout, what):
    t0, last = time.time(), None
    while time.time() - t0 < timeout:
        try:
            v = pred()
            if v:
                return v
        except Exception as e:
            last = e
        time.sleep(1)
    raise RuntimeError(f'timed out waiting for {what}: {last}')

try:
    print('api', flush=True)
    node = sh('docker', 'run', '--rm', '--entrypoint', 'node', args.api, '-v').stdout.strip()
    # 3.9.26: Node.js 24.24.0 is the December 9 2026 security release (17
    # vulnerabilities fixed, four rated high); nothing older may ship
    ver = tuple(int(x) for x in re.findall(r'\d+', node)[:3]) if node.startswith('v') else ()
    check('API runs Node 24.24.0 or newer (the December 2026 security release)',
          node.startswith('v24.') and ver >= (24, 24, 0), node)
    z = sh('docker', 'run', '--rm', '--entrypoint', 'node', args.api, '-e',
           "const z=require('zeromq/v5-compat');const s=z.socket('sub');s.close();console.log(require('zeromq/package.json').version)",
           check=False)
    check('zeromq loads in the API image', z.returncode == 0 and z.stdout.strip().startswith('6.'), z.stdout + z.stderr)
    cc = sh('docker', 'run', '--rm', '--entrypoint', 'sh', args.api, '-c', 'command -v g++ gcc make python3 || true').stdout.strip()
    check('no compiler or Python left in the API image', cc == '', cc)
    check('API image runs as uid 1000', sh('docker', 'run', '--rm', '--entrypoint', 'id', args.api, '-u').stdout.strip() == '1000')

    print('ui', flush=True)
    sh('docker', 'rm', '-f', 'ui-test', check=False)
    sh('docker', 'run', '-d', '--name', 'ui-test', '-p', '127.0.0.1:18080:8080', '-e', 'API_HOST=127.0.0.1', args.ui)
    code, hdr, body = wait(lambda: get('http://127.0.0.1:18080/'), 60, 'the UI')
    html = body.decode()
    check('UI serves the app', code == 200 and '<title>LoneStrike</title>' in html, html[:200])
    bars = re.findall(r'<meta\s+name="apple-mobile-web-app-status-bar-style"\s+content="([^"]*)"', html)
    check('UI: opaque iOS status bar (iOS 27 header blur)', bars == ['black'], bars)
    check('UI: no Google Fonts in the page', 'googleapis' not in html and 'gstatic' not in html)
    css_url = re.search(r'href="(/assets/[^"]+\.css)"', html).group(1)
    js_url = re.search(r'src="(/assets/[^"]+\.js)"', html).group(1)
    css = get('http://127.0.0.1:18080' + css_url)[2].decode()
    js = get('http://127.0.0.1:18080' + js_url)[2].decode()
    check('UI: no Google Fonts in the CSS or JS', all(x not in css + js for x in ('googleapis', 'gstatic')))
    hdr_style = re.search(r'className:"ss-app-header",style:(\{[^}]*\})', js)
    check('UI: the sticky header is solid with no backdrop blur (iOS 27 header blur)',
          hdr_style and 'backdropFilter' not in hdr_style.group(1) and 'rgb(6,7,8)' in hdr_style.group(1).replace(' ', ''),
          hdr_style.group(1) if hdr_style else 'header style not found')
    fonts = sorted(set(re.findall(r'url\((/assets/(?:chakra-petch|jetbrains-mono)-latin-[0-9]+-normal-[^)]+\.woff2)\)', css)))
    check('UI: Chakra Petch and JetBrains Mono are bundled', any('chakra-petch' in f for f in fonts)
          and any('jetbrains-mono' in f for f in fonts), fonts[:4])
    fcode, fhdr, fbody = get('http://127.0.0.1:18080' + fonts[0])
    check('UI: and served', fcode == 200 and fbody[:4] == b'wOF2', (fcode, fbody[:4]))
    scode, shdr, sbody = get('http://127.0.0.1:18080/sw.js')
    sw = sbody.decode()
    cn = re.search(r"const CACHE_NAME = '([^']+)'", sw)
    check('UI: the service worker cache is named for this build',
          scode == 200 and cn and re.fullmatch(rf'lonestrike-{re.escape(UI_VERSION)}-[0-9a-f]{{10}}', cn.group(1)),
          cn.group(1) if cn else sw[:200])
    check('UI: the service worker script is served uncached',
          'no-cache' in shdr.get('Cache-Control', '') and 'immutable' not in shdr.get('Cache-Control', ''),
          shdr.get('Cache-Control'))
    check('UI: every file the service worker pre-caches exists',
          all(get('http://127.0.0.1:18080' + u)[0] == 200 for u in re.findall(r"'(/[^']*)'", sw.split('SHELL_ASSETS')[1].split('];')[0])))
    check('UI runs as uid 101', sh('docker', 'exec', 'ui-test', 'id', '-u').stdout.strip() == '101')

    print('stunnel', flush=True)
    certs = tempfile.mkdtemp(prefix='certs-')
    sh(*(([] if os.geteuid() == 0 else ['sudo', '-n']) + ['chown', '65534:65534', certs]))
    sh('docker', 'rm', '-f', 'st-test', check=False)
    sh('docker', 'run', '-d', '--name', 'st-test', '-p', '127.0.0.1:14333:4333', '-e', 'CKPOOL_HOST=127.0.0.1',
       '-v', f'{certs}:/certs', args.stunnel)
    def handshake():
        ctx = ssl.create_default_context()
        ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
        with socket.create_connection(('127.0.0.1', 14333), timeout=5) as s:
            with ctx.wrap_socket(s) as t:
                return t.version()
    v = wait(handshake, 60, 'a TLS handshake with stunnel')
    check('stunnel makes its certificate and completes a TLS handshake', v in ('TLSv1.2', 'TLSv1.3'), v)
    check('stunnel runs as nobody', sh('docker', 'exec', 'st-test', 'id', '-u').stdout.strip() == '65534')
finally:
    for c in ('ui-test', 'st-test'):
        subprocess.run(['docker', 'logs', '--tail', '15', c], check=False)
        subprocess.run(['docker', 'rm', '-f', c], capture_output=True)

print(f'\n{sum(results)}/{len(results)} checks passed', flush=True)
sys.exit(0 if results and all(results) else 1)
