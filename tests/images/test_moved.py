#!/usr/bin/env python3
"""A part of the app that crashed comes back at another address (3.9.71).

Docker starts a container again whose program ended by itself, and gives it the lowest address that is free by then. That is
another one than before as soon as some other app's container has gone meanwhile. nginx and stunnel had each looked up their
neighbour's name once, when they started, and went on asking at the old address:
  - after the API had crashed, or had started over with a loaded backup, the page got no answer any more
  - after the pool had crashed, no miner could connect to the encrypted port any more
both until somebody restarted the whole app.

This starts the UI and stunnel images on a network of their own, with a stand-in for the API and one for the pool, and lets
both of those crash while two other containers go. It also checks that the whole request still reaches the API: its key,
and a worker's name with a slash in it.

Usage: test_moved.py --api IMAGE --ui IMAGE --stunnel IMAGE      (the API image only for its Node)
"""
import argparse
import json
import os
import socket
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

ap = argparse.ArgumentParser()
ap.add_argument('--api', required=True)
ap.add_argument('--ui', required=True)
ap.add_argument('--stunnel', required=True)
args = ap.parse_args()
# (names as Umbrel makes them, with underscores)
NET, ALL = 'ls-moved', ['mv-one', 'mv-two', 'mv-solostrike_api_1', 'mv-solostrike_ckpool_1', 'mv-ui', 'mv-tls']
results = []

API = r"""const http = require('http');
const s = http.createServer((q, r) => { let n = 0; q.on('data', (c) => { n += c.length; }); q.on('end', () => r.end(JSON.stringify({ url: q.url, method: q.method, n }))); });
s.on('upgrade', (q, k) => k.end('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nX-Asked: ' + q.url + '\r\n\r\n')); s.listen(3001);"""
POOL = r"""require('net').createServer((s) => { s.on('error', () => {}); s.on('data', () => s.write('{"id":1,"result":true}\n')); }).listen(3333);"""


def check(name, cond, detail=''):
    results.append(bool(cond))
    print(('  ok   ' if cond else '  FAIL ') + name + ('' if cond or detail == '' else '  -> ' + str(detail)[:600]), flush=True)


def sh(*cmd, must=True):
    r = subprocess.run(list(cmd), capture_output=True, text=True, timeout=120)
    if must and r.returncode != 0:
        raise RuntimeError(f'{" ".join(cmd[:6])}... exited {r.returncode}: {r.stderr[-600:]}')
    return r.stdout.strip()


def ip(name):
    return sh('docker', 'inspect', '-f', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}', name)


def ask(path, data=None):
    """→ what the API got to see, or None"""
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with opener.open(urllib.request.Request('http://127.0.0.1:18081' + path, data=data), timeout=5) as r:
            return json.loads(r.read())
    except (OSError, ValueError, urllib.error.URLError):
        return None


def live(path):
    """the address a WebSocket was asked for at, as the API got to see it"""
    try:
        with socket.create_connection(('127.0.0.1', 18081), timeout=5) as s:
            s.sendall(f'GET {path} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
            head = s.recv(4096).decode('latin-1')
        return next((x.split(': ', 1)[1] for x in head.split('\r\n') if x.lower().startswith('x-asked:')), head[:80])
    except OSError as e:
        return str(e)


def encrypted():
    """→ whether a miner on the encrypted port hears from the pool"""
    try:
        ctx = ssl.create_default_context()
        ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
        with socket.create_connection(('127.0.0.1', 14334), timeout=5) as s, ctx.wrap_socket(s) as t:
            t.settimeout(5)
            t.sendall(b'{"id":1,"method":"mining.subscribe","params":[]}\n')
            return b'result' in t.recv(200)
    except OSError:
        return False


def until(what, seconds):
    t0 = time.time()
    while time.time() - t0 < seconds:
        if what():
            return time.time() - t0
        time.sleep(1)
    return None


def start(name, image, *cmd, opts=()):
    sh('docker', 'run', '-d', '--name', name, '--network', NET, '--restart', 'on-failure', *opts, image, *cmd)


try:
    subprocess.run(['docker', 'rm', '-f', *ALL], capture_output=True)
    subprocess.run(['docker', 'network', 'rm', NET], capture_output=True)
    sh('docker', 'network', 'create', NET)
    node = ('--entrypoint', 'node')
    for other in ('mv-one', 'mv-two'):                          # other apps of the same Umbrel
        start(other, args.api, '-e', 'setInterval(() => {}, 1e6)', opts=node)
    start('mv-solostrike_api_1', args.api, '-e', API, opts=node)
    start('mv-solostrike_ckpool_1', args.api, '-e', POOL, opts=node)
    certs = tempfile.mkdtemp(prefix='certs-')
    sh(*(([] if os.geteuid() == 0 else ['sudo', '-n']) + ['chown', '65534:65534', certs]))
    start('mv-ui', args.ui, opts=('-p', '127.0.0.1:18081:8080', '-e', 'API_HOST=mv-solostrike_api_1'))
    start('mv-tls', args.stunnel, opts=('-p', '127.0.0.1:14334:4333', '-e', 'CKPOOL_HOST=mv-solostrike_ckpool_1', '-v', f'{certs}:/certs'))

    check('the page reaches the API', until(lambda: ask('/api/state'), 60) is not None)
    check('the encrypted port reaches the pool', until(encrypted, 60) is not None)
    odd = '/api/miners/poll/bc1qexample.garage%20%2F%202?x=a%26b'
    got = ask(odd)
    check('a request gets there as it was sent', got and got['url'] == odd, got)
    got = ask('/api/backup/import', data=b'x' * 3000000)
    check('and so does a backup of 3 MB', got and (got['url'], got['method'], got['n']) == ('/api/backup/import', 'POST', 3000000), got)
    check('the live connection, with its key', live('/api/ws?key=abc123') == '/api/ws?key=abc123', live('/api/ws?key=abc123'))
    got = ask('/metrics')
    check('/metrics', got and got['url'] == '/metrics', got)

    was = ip('mv-solostrike_api_1'), ip('mv-solostrike_ckpool_1')
    sh('docker', 'rm', '-f', 'mv-one', 'mv-two')
    for part in ('mv-solostrike_api_1', 'mv-solostrike_ckpool_1'):                          # its program ends by itself. (`docker kill` would count as stopped by hand)
        sh(*(([] if os.geteuid() == 0 else ['sudo', '-n']) + ['kill', '-9', sh('docker', 'inspect', '-f', '{{.State.Pid}}', part)]))
        back = lambda p=part: sh('docker', 'inspect', '-f', '{{.RestartCount}} {{.State.Running}}', p) == '1 true' and ip(p)          # noqa: E731
        check(f'{part}: Docker starts it again', until(back, 30) is not None, sh('docker', 'inspect', '-f', '{{.RestartCount}} {{.State.Running}}', part))
    now = ip('mv-solostrike_api_1'), ip('mv-solostrike_ckpool_1')
    check('both crashed and came back at other addresses', now[0] and now[1] and now[0] != was[0] and now[1] != was[1], (was, now))
    t = until(lambda: ask('/api/state'), 40)
    check('the page finds the API there', t is not None, 'no answer for 40 s')
    check('the live connection, too', live('/api/ws?key=abc123') == '/api/ws?key=abc123', live('/api/ws?key=abc123'))
    t = until(encrypted, 40)
    check('a miner on the encrypted port finds the pool there', t is not None, 'no answer for 40 s')
finally:
    for c in ('mv-ui', 'mv-tls'):
        r = subprocess.run(['docker', 'logs', '--tail', '6', c], capture_output=True, text=True)
        if not results or not all(results):
            print(f'--- {c}\n{(r.stdout + r.stderr)[-1500:]}')
    subprocess.run(['docker', 'rm', '-f', *ALL], capture_output=True)
    subprocess.run(['docker', 'network', 'rm', NET], capture_output=True)

print(f'\n{sum(results)}/{len(results)} checks passed', flush=True)
sys.exit(0 if results and all(results) else 1)
