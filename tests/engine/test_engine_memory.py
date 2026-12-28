#!/usr/bin/env python3
"""The engine keeps every block template once (3.9.59).

ckpool builds its work from the node's block template and used to keep the node's whole answer beside it for as long as
the work lives, ten minutes: on mainnet some twenty times 5 MB that nothing reads again (one-template.patch takes it out).
The other tests' node is at the first block with an empty mempool, so none of them would notice. Here a stand-in for the
node hands out templates as big as mainnet's, a new one every two seconds, and the engine's memory may grow by about one
copy of a template's transactions for each: with the second copy it grew by more than twice that.

  test_engine_memory.py                     the image the compose file pins, as the app starts it (needs docker)
  test_engine_memory.py --engine IMAGE      another image
  test_engine_memory.py --binary PATH       an engine built here, without docker

Python 3 stdlib only.
"""
import argparse, glob, hashlib, http.server, json, os, random, re, shutil, signal, socket, subprocess, sys, tempfile, threading, time

HERE = os.path.dirname(os.path.abspath(__file__))
COMPOSE = open(os.path.join(HERE, '..', '..', 'danhaus93-solostrike', 'docker-compose.yml'), encoding='utf-8').read()
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--engine', default=re.search(r'^  ckpool:\s*\n\s+image:\s*(\S+)', COMPOSE, re.M).group(1))
ap.add_argument('--binary')
args = ap.parse_args()
ENV = re.findall(r'^\s+- (MALLOC_\w+=\d+)$', re.search(r'^  ckpool:.*?^  janitor:', COMPOSE, re.M | re.S).group(0), re.M)
ADDR, NAME, FIRST, LAST = 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', 'ck-memory', 12, 42
R, results = random.Random(59), []


def check(name, cond, detail=''):
    results.append(bool(cond))
    print(('  ok   ' if cond else '  FAIL ') + name + ('' if cond or detail == '' else f'  -> {detail}'), flush=True)


# ── a node with a full mempool ──────────────────────────────────────────────
def tx():
    n = min(60000, max(190, int(R.lognormvariate(5.72, .75)))); d = R.randbytes(n)
    h = hashlib.sha256(hashlib.sha256(d).digest()).digest()[::-1].hex()
    return {'data': d.hex(), 'txid': h, 'hash': h, 'depends': [], 'fee': R.randint(200, 9000), 'sigops': 4, 'weight': round(n * 2.28)}


pool, weight = [], 0
while weight < 3990000:                      # a full block: 4,000 transactions, 1.75 MB
    pool.append(tx()); weight += pool[-1]['weight']
PREV, lock, told = '0' * 19 + '1f' * 22 + '7', threading.Lock(), {}


def answer(method, params):
    now = int(time.time())
    if method == 'getblocktemplate':
        with lock:
            del pool[:30]; pool.extend(tx() for _ in range(30)); told['reward'] = 312500000 + sum(t['fee'] for t in pool)
            return {'capabilities': ['proposal'], 'version': 0x20000000, 'rules': ['csv', '!segwit', 'taproot'], 'vbavailable': {}, 'vbrequired': 0, 'previousblockhash': PREV,
                    'transactions': list(pool), 'coinbaseaux': {}, 'coinbasevalue': told['reward'], 'longpollid': PREV + '1', 'target': '0' * 18 + '23a04' + '0' * 41, 'mintime': now - 3600,
                    'mutable': ['time', 'transactions', 'prevblock'], 'noncerange': '00000000ffffffff', 'sigoplimit': 80000, 'sizelimit': 4000000, 'weightlimit': 4000000, 'curtime': now,
                    'bits': '17023a04', 'height': 928000}
    return {'validateaddress': {'isvalid': True, 'address': (params or [''])[0], 'scriptPubKey': '0014e8df018c7e326cc253faac7e46cdc51e68542c42', 'isscript': False, 'iswitness': True, 'witness_version': 0},
            'getbestblockhash': PREV, 'getblockhash': PREV, 'getblockcount': 927999}.get(method)


class Node(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def do_POST(self):
        q = json.loads(self.rfile.read(int(self.headers['content-length'])))
        r = json.dumps({'result': answer(q['method'], q.get('params')), 'error': None, 'id': q.get('id')}).encode() + b'\n'
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(r))); self.end_headers()
        try:
            self.wfile.write(r)
        except OSError:
            pass                             # the engine is going


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Node); threading.Thread(target=srv.serve_forever, daemon=True).start()
once = sum(len(t['data']) + 65 for t in pool)             # what a job needs of a template: its transactions, and their ids
whole = len(json.dumps(answer('getblocktemplate', None)))
print(f'templates of {len(pool)} transactions: {once / 1e6:.1f} MB that a job needs, {whole / 1e6:.1f} MB as the node sends them', flush=True)

# ── the engine, as the app starts it ────────────────────────────────────────
d = tempfile.mkdtemp(prefix='engine-memory-'); logs, port = f'{d}/logs', 3390
os.makedirs(f'{d}/conf'); os.makedirs(logs)
sh = lambda *c, **k: subprocess.run(c, capture_output=True, text=True, **k)
dirs = (f'{d}/conf', logs) if args.binary else ('/etc/ckpool', '/var/log/ckpool')
json.dump({'btcd': [{'url': f'127.0.0.1:{srv.server_address[1]}', 'auth': 'u', 'pass': 'p'}], 'btcaddress': ADDR, 'btcsig': 'LoneStrike on Umbrel/', 'blockpoll': 50, 'update_interval': 2,
           'serverurl': [f'127.0.0.1:{port}'], 'mindiff': 1, 'startdiff': 1, 'maxdiff': 0, 'logdir': dirs[1]}, open(f'{d}/conf/ckpool.conf', 'w'))
flags = ['--btcsolo', '--log-shares', '--config', f'{dirs[0]}/ckpool.conf']
proc = None
if args.binary:
    e = {k: v for k, v in os.environ.items() if not k.startswith('MALLOC_')}; e.update(kv.split('=') for kv in ENV)
    proc = subprocess.Popen([args.binary, *flags, '-s', f'{d}/sock'], env=e, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    status = lambda: open(f'/proc/{proc.pid}/status').read()
else:
    subprocess.run(['sudo', 'chown', '-R', '1000:1000', d], check=True); os.system(f'sudo chmod 755 {d}'); sh('docker', 'rm', '-f', NAME)
    r = sh('docker', 'run', '-d', '--name', NAME, '--network', 'host', '--user', '1000:1000', '-v', f'{d}/conf:/etc/ckpool', '-v', f'{logs}:/var/log/ckpool',
           *[x for kv in ENV for x in ('-e', kv)], args.engine, *flags)
    if r.returncode:
        sys.exit(r.stderr)
    status = lambda: sh('docker', 'exec', NAME, 'cat', '/proc/1/status').stdout
mem = lambda: int(re.search(r'^RssAnon:\s+(\d+)', status(), re.M).group(1)) / 1024
jobs = lambda: len(glob.glob(f'{logs}/*/*.workinfo')) if args.binary else int(sh('sudo', 'sh', '-c', f'ls {logs}/*/*.workinfo 2>/dev/null | wc -l').stdout or 0)
seen, notes = {}, []


def miner():
    while True:
        try:
            c = socket.create_connection(('127.0.0.1', port), timeout=60)
            c.sendall(b'{"id":1,"method":"mining.subscribe","params":["memory/1"]}\n' + json.dumps({'id': 2, 'method': 'mining.authorize', 'params': [ADDR + '.m', 'x']}).encode() + b'\n')
            for line in c.makefile('rb'):
                m = json.loads(line)
                if m.get('method') == 'mining.notify':
                    notes.append(len(m['params'][4]))
        except (OSError, ValueError):
            time.sleep(.5)


threading.Thread(target=miner, daemon=True).start()
try:
    end = time.time() + 420
    while time.time() < end and LAST not in seen:
        n = jobs()
        for at in (FIRST, LAST):
            if n >= at and at not in seen:
                time.sleep(.6); seen[at] = (n, mem()); print(f'    after {n} templates: {seen[at][1]:.0f} MB', flush=True)
        time.sleep(.2)
    check('the engine works on templates as big as mainnet\'s', LAST in seen, (seen, jobs()))
    if LAST in seen:
        (n0, m0), (n1, m1) = seen[FIRST], seen[LAST]; per = (m1 - m0) / (n1 - n0) * 1.048576
        check(f'and keeps each once: {per:.1f} MB more for each, of which its transactions are {once / 1e6:.1f}', .5 * once / 1e6 < per < 1.4 * once / 1e6, (seen, once))
        check('a miner gets every job, with all of a full block\'s merkle branches', len(notes) >= LAST - 4 and set(notes) == {len(pool).bit_length()}, (len(notes), sorted(set(notes))))
        read = (lambda p: open(p).read()) if args.binary else (lambda p: sh('sudo', 'cat', p).stdout)
        name = sorted((glob.glob(f'{logs}/*/*.workinfo') if args.binary else sh('sudo', 'sh', '-c', f'ls {logs}/*/*.workinfo').stdout.split()))[-2]
        w = json.loads(read(name)); check('each job is written down whole: its transactions and its reward', len(w['transactiontree'].split()) == len(pool) and w['reward'] > 312500000, w.get('reward'))
finally:
    if proc:
        proc.send_signal(signal.SIGTERM)
        try:
            proc.wait(20)
        except subprocess.TimeoutExpired:
            proc.kill()
        shutil.rmtree(d, ignore_errors=True)
    else:
        if results.count(False) or not results:
            print(sh('docker', 'logs', '--tail', '20', NAME).stdout[-3000:])
        sh('docker', 'rm', '-f', NAME); sh('sudo', 'rm', '-rf', d)
print(f'\n{results.count(True)}/{len(results)} passed')
sys.exit(0 if results and all(results) else 1)
