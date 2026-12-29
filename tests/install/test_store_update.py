#!/usr/bin/env python3
"""The App Store's LoneStrike, from the version that is in the store to the next one, the way umbrelOS updates an app:
against real Bitcoin Core (mainnet rules, genesis only: a difficulty-1 share is a block here).

  1. The version in the store (--old) is installed and set up: a payout address, some settings. A miner mines a real
     block and one accepted share through it.
  2. The next version (--new) takes its place on the same data: images pulled, containers removed, files copied over
     (never data/), containers started. Everything set, mined and counted has to be there still, the Stratum V2 key has to
     be the one miners have typed in, every port has to answer, and it has to find the next block.
  3. The next version, installed afresh: asks for an address, Pulse off, every port answers.

  test_store_update.py --core-bin DIR --old DIR --new DIR      (DIR: the app's folder in umbrel-apps)
"""
import argparse, base64, hashlib, hmac, json, os, re, secrets, shutil, socket, ssl, struct, subprocess, sys, tempfile, threading, time
import http.server as http_server, urllib.error, urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--core-bin', required=True)
ap.add_argument('--old', required=True, help="the app's folder as it is in the store")
ap.add_argument('--new', required=True, help="the app's folder as it is to be")
args = ap.parse_args()

APP, NET, GW = 'lonestrike', 'umbrel_main_network', '10.21.0.1'
API, UI = 13001, 18080
ADDR = 'bc1q28kkr5hk4gnqe3evma6runjrd2pvqyp8fpwfzu'
PASSWORD = secrets.token_hex(32)
version = lambda d: re.search(r'^version: "([^"]+)"', open(f'{d}/umbrel-app.yml', encoding='utf-8').read(), re.M).group(1)
OLD_V, NEW_V = version(args.old), version(args.new)
NEW_TXT = open(f'{args.new}/docker-compose.yml', encoding='utf-8').read()
PORTS = {k: int(re.search(rf'- "(\d+):{v}"', NEW_TXT).group(1)) for k, v in {'main': 3333, 'hobby': 3334, 'rental': 4334, 'sv2': 3336, 'tls': 4333}.items()}
results = []


def check(name, cond, detail=''):
    results.append((bool(cond), name))
    print(('  ok   ' if cond else '  FAIL ') + name + ('' if cond or detail == '' else '  -> ' + str(detail)[:1500]), flush=True)


def sh(*cmd, check=True, timeout=900, env=None):
    r = subprocess.run(list(cmd), capture_output=True, text=True, timeout=timeout, env=env)
    if check and r.returncode != 0:
        raise RuntimeError(f'{" ".join(cmd[:9])}... exited {r.returncode}: {r.stdout[-1500:]} {r.stderr[-1500:]}')
    return r


def wait(pred, timeout, what):
    t0, last = time.time(), None
    while time.time() - t0 < timeout:
        try:
            v = pred()
            if v:
                return v
        except Exception as e:  # noqa: BLE001 -- until the deadline
            last = e
        time.sleep(1)
    raise RuntimeError(f'timed out waiting for {what}: {last}')


def settle(pred, timeout, what):
    try:
        return wait(pred, timeout, what)
    except RuntimeError as e:
        print(f'    {e}', flush=True)
        return None


# ---- umbrelOS's network, with Bitcoin Core on the host at its gateway --------------------------------
for c in sh('docker', 'ps', '-aq', '--filter', f'label=com.docker.compose.project={APP}').stdout.split():
    sh('docker', 'rm', '-f', c, check=False)
sh('docker', 'network', 'rm', NET, check=False)
sh('docker', 'network', 'create', '--subnet', '10.21.0.0/16', '--gateway', GW, NET)
RPC_USER, RPC_PASS, salt = 'umbrel', secrets.token_hex(32), secrets.token_hex(16)
RPCAUTH = f'{RPC_USER}:{salt}${hmac.new(salt.encode(), RPC_PASS.encode(), hashlib.sha256).hexdigest()}'
A_RPC, A_ZMQ, A_P2P, B_RPC = 8332, 28334, 39333, 39335
COMMON = ['-chain=main', '-server=1', '-dnsseed=0', '-fixedseeds=0', '-discover=0', '-listenonion=0', f'-rpcauth={RPCAUTH}',
          '-printtoconsole=0', '-minimumchainwork=0', '-maxtipage=2000000000', '-dbcache=64']
work, procs = tempfile.mkdtemp(prefix='store-update-'), []


def core(name, extra):
    d = os.path.join(work, name); os.makedirs(d)
    procs.append(subprocess.Popen([os.path.join(args.core_bin, 'bitcoind'), f'-datadir={d}', *COMMON, *extra], stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT))


def rpc(port, method, params=None):
    q = urllib.request.Request(f'http://127.0.0.1:{port}/', data=json.dumps({'jsonrpc': '1.0', 'id': 1, 'method': method, 'params': params or []}).encode(),
                               headers={'Authorization': 'Basic ' + base64.b64encode(f'{RPC_USER}:{RPC_PASS}'.encode()).decode()})
    with urllib.request.urlopen(q, timeout=30) as r:
        out = json.loads(r.read())
    if out.get('error'):
        raise RuntimeError(out['error'])
    return out['result']


# ---- the app, as umbrelOS runs it --------------------------------------------------------------------
common = os.path.join(work, 'docker-compose.common.yml')
open(common, 'w').write(f'networks:\n  default:\n    name: {NET}\n    external: true\n')
over = os.path.join(work, 'override.yml')
open(over, 'w').write(f'services:\n  api:\n    ports:\n      - "127.0.0.1:{API}:3001"\n  ui:\n    ports:\n      - "127.0.0.1:{UI}:8080"\n')


class App:
    def __init__(self, data):
        self.data, self.key = data, None
        self.env = dict(os.environ, APP_DATA_DIR=data, APP_BITCOIN_NODE_IP=GW, APP_BITCOIN_RPC_PORT=str(A_RPC), APP_BITCOIN_RPC_USER=RPC_USER,
                        APP_BITCOIN_RPC_PASS=RPC_PASS, APP_BITCOIN_ZMQ_HASHBLOCK_PORT=str(A_ZMQ), APP_BITCOIN_DATA_DIR=os.path.join(work, 'a'),
                        APP_PASSWORD=PASSWORD, APP_SEED=secrets.token_hex(32), DEVICE_DOMAIN_NAME='umbrel.local')

    def compose(self, *a, check=True, timeout=900):
        runtime = os.path.join(self.data, 'docker-compose.umbreld.yml')
        return sh('docker', 'compose', '--compatibility', '--project-name', APP, '--file', common, '--file', runtime, '--file', over, *a, check=check, env=self.env, timeout=timeout)

    def files(self, src):
        """the app's own files, never its data (a fresh install gets the folders of data/, too)"""
        fresh = not os.path.isdir(self.data)
        if fresh:
            shutil.copytree(src, self.data)
        for f in os.listdir(src):
            if f != 'data':
                shutil.copy(os.path.join(src, f), os.path.join(self.data, f))
        out = sh('yq', 'del(.services.app_proxy)', os.path.join(self.data, 'docker-compose.yml')).stdout
        open(os.path.join(self.data, 'docker-compose.umbreld.yml'), 'w').write(out)

    def start(self, src):
        self.files(src); self.compose('pull'); up = self.compose('up', '--detach', '--build', check=False)
        check(f'{version(src)}: docker compose up succeeds', up.returncode == 0, (up.stdout + up.stderr)[-1500:])
        wait(lambda: http(API, 'GET', '/api/health')[0] == 200, 240, 'the api')

    def update(self, src):
        self.compose('rm', '--force', '--stop'); self.start(src)

    def login(self):
        code, body = http(API, 'POST', '/api/auth/login', {'password': PASSWORD}); self.key = (body or {}).get('key') if code == 200 else None
        return self.key

    def get(self, path):
        code, body = http(API, 'GET', path, key=self.key)
        return body if code == 200 else None

    def logs(self, service, n=60):
        r = sh('docker', 'logs', '--tail', str(n), f'{APP}_{service}_1', check=False); return r.stdout + r.stderr

    def containers(self):
        out = {}
        for l in self.compose('ps', '-a', '--format', '{{.Service}}\t{{.State}}\t{{.Status}}').stdout.splitlines():
            s, state, status = (l.split('\t') + ['', ''])[:3]; out[s] = (state, status)
        return out


def http(port, method, path, body=None, key=None, raw=False):
    h = {'accept': 'application/json'}
    if body is not None:
        h['content-type'] = 'application/json'
    if key:
        h['x-api-key'] = key
    q = urllib.request.Request(f'http://127.0.0.1:{port}{path}', data=None if body is None else json.dumps(body).encode(), method=method, headers=h)
    try:
        with urllib.request.urlopen(q, timeout=20) as r:
            t = r.read().decode('utf-8', 'replace'); return r.status, (t if raw else json.loads(t) if t.strip() else None)
    except urllib.error.HTTPError as e:
        t = e.read().decode('utf-8', 'replace')
        try:
            return e.code, (t if raw else json.loads(t))
        except ValueError:
            return e.code, t


# ---- a webhook's other end ----------------------------------------------------------------------------
HOOK, told = 18099, []


class Hook(http_server.BaseHTTPRequestHandler):
    def do_POST(self):
        told.append(self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode('utf-8', 'replace')); self.send_response(204); self.end_headers()

    def log_message(self, *a):
        pass


threading.Thread(target=http_server.ThreadingHTTPServer(('0.0.0.0', HOOK), Hook).serve_forever, daemon=True).start()


# ---- a miner -----------------------------------------------------------------------------------------
dsha = lambda b: hashlib.sha256(hashlib.sha256(b).digest()).digest()


class Stratum:
    def __init__(self, user, port, agent='store-update-test/1.0'):
        s = socket.create_connection(('127.0.0.1', port), timeout=20)
        s.settimeout(None); self.sock, self.f, self.msgs, self.lock, self.n = s, s.makefile('rwb'), [], threading.Lock(), 2
        threading.Thread(target=self._read, daemon=True).start()
        self.send(1, 'mining.subscribe', [agent]); self.sub = self.answer(1)['result']
        self.send(2, 'mining.authorize', [user, 'x']); self.auth = self.answer(2, 60); self.user = user

    def _read(self):
        try:
            for line in self.f:
                with self.lock:
                    self.msgs.append(json.loads(line))
        except Exception:  # noqa: BLE001 -- closed
            pass

    def send(self, mid, method, params):
        self.f.write((json.dumps({'id': mid, 'method': method, 'params': params}) + '\n').encode()); self.f.flush()

    def answer(self, mid, timeout=20):
        def got():
            with self.lock:
                return next((m for m in self.msgs if m.get('id') == mid and 'method' not in m), None)
        return wait(got, timeout, f'the answer to request {mid}')

    def last(self, method):
        with self.lock:
            return next((m['params'] for m in reversed(self.msgs) if m.get('method') == method), None)

    def job(self):
        return wait(lambda: self.last('mining.notify'), 60, 'a job')

    def close(self):
        try:
            self.sock.close()
        except Exception:  # noqa: BLE001
            pass

    def find_block(self, budget=1500):
        """mines on the newest job until a header is a block, and sends it. Returns (its hash, the pool's answer)"""
        t0 = time.time()
        for e2 in range(4096):
            job = self.job(); jid, prevhash, coinb1, coinb2, branch, ver, nbits, ntime = job[:8]; en2 = e2.to_bytes(self.sub[2], 'big').hex()
            root = dsha(bytes.fromhex(coinb1 + self.sub[1] + en2 + coinb2))
            for b in branch:
                root = dsha(root + bytes.fromhex(b))
            pb = bytes.fromhex(prevhash); n = int(nbits, 16); target = (n & 0xffffff) << (8 * ((n >> 24) - 3))
            hdr = (struct.pack('<I', int(ver, 16)) + b''.join(pb[i:i + 4][::-1] for i in range(0, 32, 4)) + root + struct.pack('<I', int(ntime, 16)) + struct.pack('<I', n) + b'\0' * 4)
            out = sh(MINER, hdr.hex(), f'{target:064x}', str(os.cpu_count() or 2), str(1 << 30), timeout=budget).stdout.split()
            if out and out[0] == 'FOUND':
                self.n += 1; self.send(self.n + 40, 'mining.submit', [self.user, jid, en2, ntime, out[1]])
                print(f'    a block after {time.time() - t0:.0f} s', flush=True)
                return dsha(hdr[:76] + struct.pack('<I', int(out[1], 16)))[::-1].hex(), self.answer(self.n + 40, 60)
            if time.time() - t0 > budget:
                break
        raise RuntimeError('no block in the time allowed')


def easy(m):
    """at difficulty 1, so that what it finds is an accepted share, too. The pool takes it with its next job"""
    m.job(); m.send(30, 'mining.suggest_difficulty', [1])
    ok = settle(lambda: (m.last('mining.set_difficulty') or [None])[0] == 1, 60, 'difficulty 1')
    first = m.job()[0]; settle(lambda: m.job()[0] != first, 70, 'the next job')
    return bool(ok)


def mined(app, best):
    """the worker and its best share on the dashboard"""
    s = app.get('/api/state') or {}
    return next((w for w in s.get('workers') or [] if (w.get('name') or w.get('workername') or '').endswith('.rig1')), None), s


def opens(port):
    try:
        with socket.create_connection(('127.0.0.1', port), timeout=5):
            return True
    except OSError:
        return False


def over_tls(n):
    """n miners in a row on the encrypted port: how many get work. In one thread, for with one that reads and another that
    writes, Python's TLS sockets lose a message in one of five connections by themselves, to any server"""
    c = ssl.create_default_context(); c.check_hostname = False; c.verify_mode = ssl.CERT_NONE; good, said = 0, []
    for i in range(n):
        try:
            with c.wrap_socket(socket.create_connection(('127.0.0.1', PORTS['tls']), timeout=20)) as s, s.makefile('rwb') as f:
                got = {}
                def until(what):
                    while what not in got:
                        m = json.loads(f.readline()); got[m.get('method') or m.get('id')] = m
                for mid, method, params in ((1, 'mining.subscribe', ['store-update-test/1.0']), (2, 'mining.authorize', [f'{ADDR}.tls{i}', 'x'])):
                    f.write((json.dumps({'id': mid, 'method': method, 'params': params}) + '\n').encode()); f.flush(); until(mid)
                until('mining.notify'); good += got[2].get('result') is True
        except Exception as e:  # noqa: BLE001 -- counted as what it is
            said.append(repr(e)[:120])
    return good, said


def every_port(app, tag):
    for k in ('main', 'hobby', 'rental'):
        try:
            m = Stratum(f'{ADDR}.{k}', PORTS[k]); ok = m.auth.get('result') is True and bool(m.job()); m.close()
        except Exception as e:  # noqa: BLE001
            ok = repr(e)
        check(f'{tag}: a miner gets work on port {PORTS[k]} ({k})', ok is True, ok)
    good, said = over_tls(40); check(f'{tag}: 40 miners in a row get work on the encrypted port {PORTS["tls"]}', good == 40, (good, said[:4]))
    check(f'{tag}: the Stratum V2 port {PORTS["sv2"]} answers', opens(PORTS['sv2']))
    lights = lambda: (lambda p: p if p and all(x.get('status') == 'healthy' for x in p.values()) else None)((app.get('/api/stratum-health') or {}).get('ports'))
    got = settle(lights, 150, 'the port lights')
    check(f'{tag}: every port light is green', got and {str(PORTS[k]) for k in PORTS} <= set(got), app.get('/api/stratum-health'))


def in_order(app, tag):
    st = app.containers(); bad = {s: v for s, v in st.items() if not (v[0] == 'running' and 'unhealthy' not in v[1] or s == 'init-permissions' and v[0] == 'exited' and '(0)' in v[1])}
    check(f'{tag}: every container runs, and the first one is done', len(st) >= 6 and not bad, st)


try:
    core('a', ['-listen=1', f'-bind=127.0.0.1:{A_P2P}', '-connect=0', '-rpcbind=0.0.0.0', '-rpcallowip=0.0.0.0/0', f'-rpcport={A_RPC}', f'-zmqpubhashblock=tcp://0.0.0.0:{A_ZMQ}'])
    core('b', ['-listen=0', f'-connect=127.0.0.1:{A_P2P}', '-rpcbind=127.0.0.1', '-rpcallowip=127.0.0.1', f'-rpcport={B_RPC}'])
    wait(lambda: rpc(A_RPC, 'getconnectioncount') >= 1, 180, 'Bitcoin Core with a peer')
    wait(lambda: not rpc(A_RPC, 'getblockchaininfo')['initialblockdownload'], 60, 'Core out of IBD')
    MINER = os.path.join(work, 'miner'); sh('gcc', '-O2', '-pthread', '-o', MINER, os.path.join(REPO, 'tests', 'engine', 'miner.c'), '-lcrypto')
    paid = lambda h: [o['scriptPubKey'].get('address') for o in rpc(A_RPC, 'getblock', [h, 2])['tx'][0]['vout'] if o['value'] > 0]

    print(f'\n1. {OLD_V}, as it is in the App Store', flush=True)
    app = App(os.path.join(work, 'app-data', APP)); app.start(args.old)
    check(f'{OLD_V}: the app password lets a browser in', app.login())
    code, out = http(API, 'POST', '/api/setup', {'payoutAddress': ADDR}, key=app.key); check(f'{OLD_V}: takes the payout address', code == 200, (code, out))
    code, out = http(API, 'POST', '/api/config', {'privacy': {'price': False}}, key=app.key); check(f'{OLD_V}: and a setting: no prices', code == 200, (code, out))
    code, out = http(API, 'POST', '/api/webhooks', {'op': 'add', 'name': 'home', 'url': f'http://{GW}:{HOOK}/home', 'events': ['block_found'], 'allowInternal': True}, key=app.key)
    check(f'{OLD_V}: and a webhook', code == 200, (code, out))
    pub = wait(lambda: (app.get('/api/ports') or {}).get('sv2Pubkey'), 120, 'the Stratum V2 key')
    m = Stratum(f'{ADDR}.rig1', PORTS['main'])
    check(f'{OLD_V}: a miner is let in', m.auth.get('result') is True, m.auth)
    was_easy = easy(m); h1, said = m.find_block(); m.close()
    check(f'{OLD_V}: it finds a block, which counts as a share', said.get('result') is True or not was_easy, said)
    check(f'{OLD_V}: the node has the block, and it pays the miner', settle(lambda: rpc(A_RPC, 'getblockcount') == 1, 60, 'block 1') and rpc(A_RPC, 'getbestblockhash') == h1 and paid(h1) == [ADDR])
    seen = settle(lambda: (lambda w, s: (w, s) if w and (s.get('blocks') or []) and (w.get('bestshare') or w.get('bestever') or 0) >= 1 else None)(*mined(app, 1)), 200, 'the miner, its share and the block on the dashboard')
    check(f'{OLD_V}: its dashboard has the miner, its best share and the block', bool(seen), mined(app, 1)[0])
    w_old, s_old = seen or mined(app, 1); cfg_old = app.get('/api/config') or {}
    print(f'    worker: { {k: w_old.get(k) for k in ("bestshare", "bestever", "shares", "work")} if w_old else None}', flush=True)
    users = lambda: json.loads(sh('docker', 'exec', f'{APP}_ckpool_1', 'cat', f'/var/log/ckpool/users/{ADDR}').stdout); u_old = users()
    logs_before = sh('docker', 'exec', f'{APP}_ckpool_1', 'sh', '-c', 'ls /var/log/ckpool/*/*.sharelog | wc -l').stdout.strip()

    print(f'\n2. updated to {NEW_V}', flush=True)
    app.update(args.new); in_order(app, 'updated')
    check('updated: the browser is still let in, with the key it had', app.get('/api/config') is not None)
    check('updated: and a new one with the app password', bool(app.login()))
    cfg = app.get('/api/config') or {}; lost = {k: (v, cfg.get(k)) for k, v in cfg_old.items() if k in ('payoutAddress', 'privacy', 'privateMode', 'tempOverrides', 'hasAddress') and cfg.get(k) != v}
    check('updated: the payout address and the settings are the same', cfg.get('payoutAddress') == ADDR and (cfg.get('privacy') or {}).get('price') is False and not lost, (lost, cfg_old))
    check('updated: miners keep the Stratum V2 key they have typed in', settle(lambda: (app.get('/api/ports') or {}).get('sv2Pubkey'), 120, 'the key') == pub)
    check('updated: the blocks found before are listed', any(b.get('hash') == h1 for b in (mined(app, 1)[1].get('blocks') or [])), (mined(app, 1)[1].get('blocks') or [])[:2])
    now = settle(lambda: (lambda w, s: w if w and (w.get('bestshare') or w.get('bestever') or 0) >= (w_old or {}).get('bestshare', 1) else None)(*mined(app, 1)), 100, 'the miner after the update')
    check('updated: the miner and its best share are still there', bool(now), mined(app, 1)[0])
    u = users(); check('updated: the engine read what the old one had counted', u['shares'] >= u_old['shares'] and u['bestshare'] >= u_old['bestshare'] and u.get('worker'), (u_old, u))
    check('updated: today\'s shares are still in the share log', int(sh('docker', 'exec', f'{APP}_ckpool_1', 'sh', '-c', 'ls /var/log/ckpool/*/*.sharelog | wc -l').stdout.strip()) >= int(logs_before) > 0, logs_before)
    pinned = re.search(r'lonestrike-ckpool:v(\d+\.\d+\.\d+)', NEW_TXT); engine = settle(lambda: (app.get('/api/state') or {}).get('engine'), 60, "the engine's name")
    check('updated: it names the engine that runs', pinned and engine == {'name': 'ckpool-solo', 'version': pinned.group(1)}, (engine, pinned and pinned.group(1)))
    env = [x for x in sh('docker', 'exec', f'{APP}_ckpool_1', 'cat', '/proc/1/environ').stdout.split('\0') if x.startswith('MALLOC_')]
    check('updated: the engine hands freed memory back', sorted(env) == ['MALLOC_ARENA_MAX=1', 'MALLOC_MMAP_THRESHOLD_=131072', 'MALLOC_TRIM_THRESHOLD_=131072'], env)
    hours = re.search(r'KEEP_HOURS=(\d+)', NEW_TXT).group(1); check(f'updated: {hours} hours of share logs are kept', f'keeping {hours} hours of share logs' in app.logs('janitor'), app.logs('janitor'))
    every_port(app, 'updated')
    m = Stratum(f'{ADDR}.NerdOCTAXE-γ', PORTS['main']); check('updated: a miner may have any name', m.auth.get('result') is True, m.auth); m.close()
    code, page = http(UI, 'GET', '/', raw=True); js = re.findall(r'src="(/assets/[^"]+\.js)"', page)
    check('updated: the page is there', code == 200 and '<div id="root"' in page and js, page[:300])
    check(f'updated: and says {NEW_V}', any(NEW_V in http(UI, 'GET', j, raw=True)[1] for j in js), js)
    check('updated: it passes /api through', http(UI, 'GET', '/api/auth/mode')[0] == 200)
    m = Stratum(f'{ADDR}.rig1', PORTS['main']); easy(m); h2, said = m.find_block(); m.close()
    check('updated: the next block is found, too', said.get('result') is True and settle(lambda: rpc(A_RPC, 'getblockcount') == 2, 60, 'block 2') and rpc(A_RPC, 'getbestblockhash') == h2 and paid(h2) == [ADDR], said)
    got = settle(lambda: {h1, h2} <= {b.get('hash') for b in (mined(app, 1)[1].get('blocks') or [])}, 120, 'both blocks'); check('updated: both blocks are on the dashboard', got)
    u2 = settle(lambda: (lambda x: x if x['shares'] > u_old['shares'] else None)(users()), 150, 'the new share in the engine\'s file'); check('updated: and it counts on from where it was', bool(u2), (u_old, users()))
    check('updated: the webhook from before is told about it', settle(lambda: [x for x in told if 'block 2' in x or '"height":2' in x.replace(' ', '')], 60, 'the webhook'), told[-2:])
    again = {s: sh('docker', 'inspect', '-f', '{{.RestartCount}}', f'{APP}_{s}_1').stdout.strip() for s in ('ckpool', 'api', 'ui', 'stunnel', 'janitor')}
    check('updated: nothing had to start twice', set(again.values()) == {'0'}, again)
    in_order(app, 'at the end'); app.compose('down', '--remove-orphans', '--volumes', timeout=300)

    print(f'\n3. {NEW_V}, installed afresh', flush=True)
    app = App(os.path.join(work, 'app-data', 'fresh')); app.start(args.new); in_order(app, 'new')
    check('new: the app password lets a browser in', bool(app.login())); cfg = app.get('/api/config') or {}
    check('new: it asks for a payout address, and Pulse is off until it is switched on', not cfg.get('payoutAddress') and (cfg.get('privacy') or {}).get('pulse') is False, {k: cfg.get(k) for k in ('payoutAddress', 'privacy')})
    code, out = http(API, 'POST', '/api/setup', {'payoutAddress': ADDR}, key=app.key); check('new: takes the address', code == 200 and (app.get('/api/config') or {}).get('payoutAddress') == ADDR, (code, out))
    every_port(app, 'new'); app.compose('down', '--remove-orphans', '--volumes', timeout=300)
except Exception as e:  # noqa: BLE001 -- say what the containers said
    check(f'stopped: {e}', False)
    for s in ('init-permissions', 'ckpool', 'api', 'ui', 'stunnel', 'janitor'):
        r = sh('docker', 'logs', '--tail', '50', f'{APP}_{s}_1', check=False); print(f'---- {s} ----\n' + (r.stdout + r.stderr)[-4000:], flush=True)
finally:
    for c in sh('docker', 'ps', '-aq', '--filter', f'label=com.docker.compose.project={APP}').stdout.split():
        sh('docker', 'rm', '-f', c, check=False)
    for p in procs:
        p.terminate()
    subprocess.run((['sudo', '-n'] if os.geteuid() else []) + ['rm', '-rf', work])

bad = [n for ok, n in results if not ok]
print(f'\n{len(results) - len(bad)}/{len(results)} checks passed' + (''.join(f'\n  FAIL {n[:200]}' for n in bad)), flush=True)
sys.exit(0 if results and not bad else 1)
