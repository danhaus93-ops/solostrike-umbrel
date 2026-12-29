#!/usr/bin/env python3
"""Run the LoneStrike mining engine (ckpool) the way the app runs it, against
real Bitcoin Core on mainnet rules, next to the engine 3.7.6 shipped.

The chain holds only the genesis block, so the next block is difficulty 1, the
lowest mainnet allows. Node A has the chain; node B is its only peer (Core
refuses getblocktemplate on mainnet with no peers).

For each engine (old: what 3.7.6 ships; new: what the compose file pins):
  start     uid 1000, no-new-privileges, the app's command line and config
            (rendered from the compose file's template); the app's
            healthcheck passes
  logs      a miner authorizes and submits shares: one share-log line per
            share, appended; pool.status and the user file carry every field
            the dashboard API reads
  username  the 127-byte mining username from upstream's crash report
            (ckpool c6c7d05): the old engine has the bug, the new one refuses
            the username and keeps serving work

New engine only:
  block     a real difficulty-1 block, mined over stratum by a small CPU miner
            (miner.c), is accepted by node A and pays the miner's address
  api       the dashboard API image built from this branch, run as the app
            runs it, reads the engine: app-password login, the worker, its
            shares (with reject reasons), and the block
  webhooks  a local receiver stands in for Discord and for a JSON endpoint:
            the Test button, then the block, the new worker, the worker going
            offline and a new best share each arrive, shaped for each
  update    what an update does: the old engine finds a block, then the new
            engine starts on its config and log directory. The old engine's
            stats files have the types the new engine's loader reads, it loads
            them, and the user's, worker's and pool's best shares and share
            counts carry over.
  sv2       Stratum V2 (3.8.0): the template's SV2 port takes ckproxy, from the
            same image, over Noise with the engine's authority key; a miner
            mines a block through it. The SV2 share is written to the share log
            like a V1 share (LoneStrike's sv2-sharelog.patch), node A takes the
            block, and the dashboard API offers the SV2 address with the
            engine's key and counts the SV2 worker.

With --cpu MODEL the new engine runs on that emulated x86-64 CPU (qemu user
mode). --broken-engine IMAGE adds negative controls: that image must crash on
the emulated CPU (exit 132, illegal instruction), and after a crash it must
lock itself out on restart, so both checks are shown to catch the bugs that
broke the v1.2.0-216 build.

Usage: test_engine.py --core-bin DIR [--api-image IMAGE] [--cpu MODEL [--broken-engine IMAGE]]
"""
import argparse, base64, hashlib, hmac, json, os, re, secrets, socket, struct, subprocess, sys
import tempfile, threading, time, urllib.error, urllib.request

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
COMPOSE = os.path.join(REPO, 'danhaus93-solostrike', 'docker-compose.yml')
OLD_ENGINE = ('ghcr.io/getumbrel/docker-ckpool-solo:590fb2a'
              '@sha256:4e6b8f4f9c7d74c2111a6e082a2bbdc936fa510989a81e7cef714d1da944336b')

ap = argparse.ArgumentParser()
ap.add_argument('--core-bin', required=True, help='directory holding bitcoind')
ap.add_argument('--api-image', help='dashboard API image built from this branch')
ap.add_argument('--new-engine', help='engine image to test (default: the one the compose file pins)')
ap.add_argument('--ckpool', help='the ckpool commit --new-engine is built from (default: the one in the pinned tag)')
ap.add_argument('--cpu', help='run the engines on this emulated x86-64 CPU model (qemu user mode), '
                              'e.g. Skylake-Client: no SHA-NI, like an i5-8500T')
ap.add_argument('--broken-engine', help='an engine image known to need newer CPU features: with --cpu, '
                                        'it must crash (proves the emulation catches the bug)')
args = ap.parse_args()

results = []
def check(name, cond, detail=''):
    results.append(bool(cond))
    print(('  ok   ' if cond else '  FAIL ') + name + ('' if cond or detail == '' else '  -> ' + str(detail)[:800]), flush=True)

def sh(*cmd, check=True, timeout=900, input=None):
    r = subprocess.run(list(cmd), capture_output=True, text=True, timeout=timeout, input=input)
    if check and r.returncode != 0:
        raise RuntimeError(f'{" ".join(cmd[:6])}... exited {r.returncode}: {r.stderr[-800:]}')
    return r

def docker(*a, **k):
    return sh('docker', *a, **k)

def sudo(*cmd, **k):
    return sh(*(([] if os.geteuid() == 0 else ['sudo', '-n']) + list(cmd)), **k)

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

def dsha(b):
    return hashlib.sha256(hashlib.sha256(b).digest()).digest()

# ---- the app, as the compose file describes it ------------------------------------
COMPOSE_TXT = open(COMPOSE).read()
PINNED = re.search(r'^  ckpool:\s*\n\s+image:\s*(\S+)', COMPOSE_TXT, re.M).group(1)
NEW_ENGINE = args.new_engine or PINNED
# the ckpool commit it is built from: in the image's tag, or given for one that isn't released
CKPOOL = (args.ckpool or re.search(r'-([0-9a-f]{7,40})-r\d+@', PINNED).group(1))[:7]
ENGINE_CMD = json.loads(re.search(r'^  ckpool:.*?^\s+command:\s*(\[.*?\])\s*$', COMPOSE_TXT, re.M | re.S).group(1))
# what the app sets for it: one malloc arena, and freed memory goes back (3.9.58)
ENGINE_ENV = re.findall(r'^\s+- (MALLOC_\w+=\d+)$', re.search(r'^  ckpool:.*?^  janitor:', COMPOSE_TXT, re.M | re.S).group(0), re.M)
def arenas(maps):
    """glibc's extra malloc arenas in a /proc/<pid>/maps. Each one reserves 64 MB on a 64 MB boundary: what it uses of it is
    rw-p, the rest ---p. The boundary alone doesn't make one (3.9.60): the kernel puts any large block on a round address,
    and a small program with one arena had a block of its own on such a boundary in 7 of 400 runs."""
    size, at, found = 1 << 26, {}, []
    for a, b, how in re.findall(r'^([0-9a-f]+)-([0-9a-f]+) (\S+) 00000000 00:00 0 *$', maps, re.M):
        at[int(a, 16)] = (int(b, 16), how)
    for a, (b, how) in at.items():
        if a % size == 0 and how == 'rw-p':
            while b < a + size and b in at:
                b = at[b][0]
            if b >= a + size:
                found.append(hex(a))
    return found


HEALTH = json.loads(re.search(r'^  ckpool:.*?^\s+test:\s*(\[.*?\])\s*$', COMPOSE_TXT, re.M | re.S).group(1))
TEMPLATE = re.search(r"printf '(\{.*?\}\\n)' > \"\$\$TPL\"", COMPOSE_TXT).group(1).replace('\\n', '\n')
print(f'old engine: {OLD_ENGINE}\nnew engine: {NEW_ENGINE}\ncommand:    {ENGINE_CMD}\nhealth:     {HEALTH}', flush=True)
check('the compose file pins the engine by digest', '@sha256:' in PINNED, PINNED)
check('the engine runs with the app\'s flags', ENGINE_CMD[:2] == ['--btcsolo', '--log-shares'], ENGINE_CMD)

# ---- bech32 (to check what the block pays) -----------------------------------------
B32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
def bech32_decode(addr):
    hrp, data = addr[:addr.rfind('1')], [B32.index(c) for c in addr[addr.rfind('1') + 1:]]
    def polymod(v):
        c = 1
        for d in v:
            b = c >> 25
            c = ((c & 0x1ffffff) << 5) ^ d
            for i, g in enumerate((0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3)):
                if (b >> i) & 1:
                    c ^= g
        return c
    assert polymod([ord(x) >> 5 for x in hrp] + [0] + [ord(x) & 31 for x in hrp] + data) == 1, 'bad checksum'
    ver, prog, acc, bits = data[0], [], 0, 0
    for d in data[1:-6]:
        acc, bits = (acc << 5) | d, bits + 5
        while bits >= 8:
            bits -= 8
            prog.append((acc >> bits) & 255)
    return ver, bytes(prog)

ADDR = 'bc1q28kkr5hk4gnqe3evma6runjrd2pvqyp8fpwfzu'     # the valid address in upstream's own test
VER, PROG = bech32_decode(ADDR)
SPK = bytes([0, len(PROG)]) + PROG                       # P2WPKH output script
USER = ADDR + '.rig1'
# The username recovered from the stack of a crashed pool (ckpool c6c7d05,
# test/validate_address.c): the valid address, a closing '"]}', 40 spaces of
# padding and scanner junk, 127 bytes in all.
CRASH_USER = (ADDR + '"]}' + ' ' * 40 + '．' + 'shtml<!--#exec cmd="id"--><!--#printenv')
assert len(CRASH_USER.encode()) == 127

# ---- Bitcoin Core, mainnet rules, genesis only ----------------------------------------
RPC_USER, RPC_PASS = 'lonestrike', secrets.token_hex(32)
_salt = secrets.token_hex(16)
RPCAUTH = f'{RPC_USER}:{_salt}${hmac.new(_salt.encode(), RPC_PASS.encode(), hashlib.sha256).hexdigest()}'
A_P2P, A_RPC, A_ZMQ, B_RPC = 39333, 39332, 39331, 39335
CORE_COMMON = ['-chain=main', '-server=1', '-dnsseed=0', '-fixedseeds=0', '-discover=0', '-listenonion=0',
               '-rpcbind=127.0.0.1', '-rpcallowip=127.0.0.1', f'-rpcauth={RPCAUTH}', '-printtoconsole=0',
               '-minimumchainwork=0', '-maxtipage=2000000000', '-dbcache=64']
procs, workdir = [], tempfile.mkdtemp(prefix='engine-test-')

def rpc(port, method, params=None, timeout=60):
    req = urllib.request.Request(
        f'http://127.0.0.1:{port}/', data=json.dumps({'jsonrpc': '1.0', 'id': 1, 'method': method,
                                                       'params': params or []}).encode(),
        headers={'Authorization': 'Basic ' + base64.b64encode(f'{RPC_USER}:{RPC_PASS}'.encode()).decode(),
                 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            out = json.loads(r.read())
    except urllib.error.HTTPError as e:
        try:
            out = json.loads(e.read())
        except Exception:
            raise RuntimeError(f'HTTP {e.code}')
    if out.get('error'):
        raise RuntimeError(out['error'])
    return out['result']

def start_core(name, extra):
    d = os.path.join(workdir, name)
    os.makedirs(d)
    p = subprocess.Popen([os.path.join(args.core_bin, 'bitcoind'), f'-datadir={d}', *CORE_COMMON, *extra],
                         stdout=open(os.path.join(d, 'stdout.log'), 'w'), stderr=subprocess.STDOUT)
    procs.append(p)
    return d

def core_tail(name, n=25):
    try:
        return ''.join(open(os.path.join(workdir, name, 'debug.log')).readlines()[-n:])
    except Exception as e:
        return str(e)

# ---- the engine --------------------------------------------------------------------
def engine_conf(startdiff):
    t = (TEMPLATE.replace('__BITCOIN_RPC_HOST__', '127.0.0.1').replace('__BITCOIN_RPC_PORT__', str(A_RPC))
         .replace('__BITCOIN_RPC_USER__', RPC_USER).replace('__BITCOIN_RPC_PASS__', RPC_PASS)
         .replace('__BITCOIN_ZMQ_HASHBLOCK__', f'tcp://127.0.0.1:{A_ZMQ}').replace('__BTC_ADDR__', '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'))
    conf = json.loads(t)
    conf['startdiff'] = startdiff        # test only: a difficulty-1 share is a block here
    return conf

QEMU = None
if args.cpu:
    QEMU = next((p for p in ('/usr/bin/qemu-x86_64-static', '/usr/bin/qemu-x86_64') if os.path.exists(p)), None)
    if not QEMU:
        sys.exit('--cpu needs qemu-user-static (qemu-x86_64-static)')
    models = sh(QEMU, '-cpu', 'help', check=False)        # lists the models, then exits 1
    models = models.stdout + models.stderr
    if not re.search(rf'(^|\s){re.escape(args.cpu)}(\s|$)', models, re.M):
        sys.exit(f'qemu has no CPU model {args.cpu}')
    print(f'the new engine runs on an emulated {args.cpu} CPU ({QEMU})', flush=True)

def engine_binary(image):
    out = docker('run', '--rm', '--entrypoint', 'sh', image, '-c',
                 'for p in /usr/local/bin/ckpool /usr/bin/ckpool /bin/ckpool; do [ -x $p ] && echo $p && break; done').stdout
    return out.strip().splitlines()[0]

HC = HEALTH[1:] if HEALTH[0] == 'CMD' else ['sh', '-c', HEALTH[1]]

# Instructions a baseline x86-64 or ARMv8-A CPU may not have: SHA and AES
# extensions (x86 SHA-NI/AES-NI, ARMv8 crypto), and on x86 any AVX (VEX/EVEX:
# ymm/zmm registers, or v-prefixed instructions on xmm).
CPU_SPECIFIC = re.compile(r'\t(v?aes[a-z]*|sha1[a-z0-9]*|sha256[a-z0-9]*|sha512[a-z0-9]*|pmull2?)\b'
                          r'|%[yz]mm|\tv[a-z0-9]+\s[^\n]*%xmm')

# The engine's block messages the dashboard reads (api/src/block-watcher.js), as
# format strings in ckpool c6650dd's stratifier.c, bitcoin.c and generator.c.
BLOCK_MESSAGES = [
    'Possible %sblock solve diff %lf !',
    'Not submitting block solve with out of range ntime %u vs workbase %u !',
    'SUBMIT BLOCK RETURNED: %s',
    'BLOCK ACCEPTED!',
    'No bitcoind answered block submission, retrying in %d seconds',
    'FAILED TO SUBMIT BLOCK: no bitcoind answered for %d seconds',
    'Saved unsubmitted block %d %s to %s',
    'Hash for forced possibly stale block, height %d confirms block was %s',
    'Solved and confirmed block %d by %s%s',
    'Solved and confirmed block!',
    ' on %s',
    'Block solved after %.0lf shares at %.1f%% diff',
    'Submitted, but had block %d rejected',
    'Block %d solved by %s accepted on SV2/JD',
    'Block %d solved (SV2/JD) accepted',
    'SV2/JD block hash %s network_diff %.1f',
    'SV2/JD block submit rejected/error height %d hash %s by %s',
]

def engine_bytes(image):
    """The engine binary inside the image."""
    path = os.path.join(workdir, 'bin-' + secrets.token_hex(4))
    cid = docker('create', image).stdout.strip()
    try:
        docker('cp', '-L', f'{cid}:{engine_binary(image)}', path)
    finally:
        docker('rm', '-f', cid, check=False)
    with open(path, 'rb') as f:
        return f.read()

def cpu_specific(image):
    """Disassemble the engine binary inside the image with this machine's objdump.
    Returns (instructions disassembled, the CPU-specific ones)."""
    path = os.path.join(workdir, 'bin-' + secrets.token_hex(4))
    cid = docker('create', image).stdout.strip()
    try:
        docker('cp', '-L', f'{cid}:{engine_binary(image)}', path)
    finally:
        docker('rm', '-f', cid, check=False)
    dis = [l for l in sh('objdump', '-d', '--no-show-raw-insn', path).stdout.splitlines() if re.match(r'\s+[0-9a-f]+:\t', l)]
    return len(dis), [l.strip() for l in dis if CPU_SPECIFIC.search(l)]

def start_engine(image, label, startdiff=1, emulate=True, restart=None, healthy=True, dirs=None):
    """dirs: start on an earlier engine's config and log directory instead of a new one."""
    d = dirs or os.path.join(workdir, f'engine-{label}')
    if not dirs:
        os.makedirs(f'{d}/conf'); os.makedirs(f'{d}/logs')
        json.dump(engine_conf(startdiff), open(f'{d}/conf/ckpool.conf', 'w'), indent=2)
        sudo('chown', '-R', '1000:1000', d)
    name = f'ck-{label}'
    docker('rm', '-f', name, check=False)
    run = ['run', '-d', '--name', name, '--network', 'host', '--user', '1000:1000',
           '--security-opt', 'no-new-privileges:true', '-v', f'{d}/conf:/etc/ckpool', '-v', f'{d}/logs:/var/log/ckpool']
    for kv in ENGINE_ENV:
        run += ['-e', kv]
    if restart:
        run += ['--restart', restart]
    cmd = list(ENGINE_CMD)
    if QEMU and emulate:
        # the engine binary itself, under qemu with the chosen CPU model. Docker's
        # init is PID 1, so a fatal signal in the engine ends the container with
        # 128+signal as it does natively (qemu passes the signal on by raising it
        # on itself, which a namespace's PID 1 would ignore).
        run += ['--init', '-v', f'{QEMU}:/qemu:ro', '--entrypoint', '/qemu']
        cmd = ['-cpu', args.cpu, engine_binary(image), *ENGINE_CMD]
        # That takes the place of the image's own start script, which leaves engine.json beside the logs
        # (3.9.57), so the script runs here first, with an engine that only prints its options.
        docker('run', '--rm', '--user', '1000:1000', '-v', f'{d}/logs:/var/log/ckpool', image, '--help', check=False)
    docker(*run, image, *cmd)
    if healthy:
        wait(lambda: docker('exec', name, *HC, check=False).returncode == 0, 120, f'the {label} engine\'s healthcheck')
        # The healthcheck sees ckpool's internal socket; the stratum port can open a
        # moment later (seen under emulation).
        def stratum_open():
            with socket.create_connection(('127.0.0.1', 3333), timeout=3):
                return True
        try:
            wait(stratum_open, 60, f'the {label} engine\'s stratum port')
        except RuntimeError:
            print('      ' + engine_log(name, 20), flush=True)
            raise
    return name, d

def running(name):
    r = docker('inspect', '-f', '{{.State.Running}} {{.State.ExitCode}}', name, check=False).stdout.split()
    return r[0] == 'true' if r else False, (r[1] if len(r) > 1 else '?')

def engine_log(name, n=30):
    r = docker('logs', name, check=False)
    return '\n      '.join((r.stdout + r.stderr).splitlines()[-n:])

def read_root(path):
    return sudo('cat', path, check=False).stdout

def find_files(d, pattern):
    return [p for p in sudo('find', d, '-type', 'f', '-name', pattern, check=False).stdout.split() if p]

class NotReady(Exception):
    pass

class Stratum:
    """One miner connection. A reader thread keeps every message the pool sends."""
    def __init__(self, user, port=3333, agent='lonestrike-test/1.0'):
        self.sock = socket.create_connection(('127.0.0.1', port), timeout=10)
        self.sock.settimeout(None)
        self.f = self.sock.makefile('rwb')
        self.msgs, self.lock, self.eof = [], threading.Lock(), False
        threading.Thread(target=self._read, daemon=True).start()
        self.send(1, 'mining.subscribe', [agent] if agent else [])
        self.sub = self.answer(1, 20)['result']
        if not isinstance(self.sub, list):
            # ckpool in proxy mode answers "Initialising" until it has its
            # first job from upstream, and then never answers the authorize
            self.close()
            raise NotReady(f'subscribe answered {self.sub!r}')
        self.send(2, 'mining.authorize', [user, 'x'])
        self.auth = self.answer(2, 60)

    def _read(self):
        try:
            for line in self.f:
                with self.lock:
                    self.msgs.append(json.loads(line))
        except Exception:
            pass
        self.eof = True

    def send(self, mid, method, params):
        self.f.write((json.dumps({'id': mid, 'method': method, 'params': params}) + '\n').encode())
        self.f.flush()

    def answer(self, mid, timeout):
        t0 = time.time()
        while time.time() - t0 < timeout:
            with self.lock:
                m = next((m for m in self.msgs if m.get('id') == mid and 'method' not in m), None)
            if m is not None:
                return m
            if self.eof:
                raise EOFError(f'the pool closed the connection before answering request {mid}')
            time.sleep(0.2)
        raise TimeoutError(f'no answer to request {mid} in {timeout}s')

    def job(self, timeout=60):
        """The miner's own job: in solo mode its coinbase pays the miner's script."""
        def got():
            with self.lock:
                own = [m['params'] for m in self.msgs if m.get('method') == 'mining.notify'
                       and SPK.hex() in m['params'][3]]
            return own[-1] if own else None
        return wait(got, timeout, 'a job paying the miner')

    def first_job_diff(self):
        """The difficulty its first job is mined at: the last one set before it."""
        self.job()
        d = None
        with self.lock:
            for m in self.msgs:
                if m.get('method') == 'mining.set_difficulty':
                    d = m['params'][0]
                elif m.get('method') == 'mining.notify':
                    return d

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass

def header_for(sub, job, en2):
    jid, prevhash, coinb1, coinb2, branch, version, nbits, ntime = job[:8]
    cb = bytes.fromhex(coinb1 + sub[1] + en2 + coinb2)
    root = dsha(cb)
    for b in branch:
        root = dsha(root + bytes.fromhex(b))
    pb = bytes.fromhex(prevhash)
    prev = b''.join(pb[i:i + 4][::-1] for i in range(0, 32, 4))     # stratum swaps each 4-byte word
    return (struct.pack('<I', int(version, 16)) + prev + root + struct.pack('<I', int(ntime, 16))
            + struct.pack('<I', int(nbits, 16)) + b'\0' * 4), cb, prev

# The fields the dashboard API reads from the engine (api/src/status-poller.js).
RATE = re.compile(r'\d{1,4}(\.\d{1,4})?[KMGTPE]?')         # 0, 512, 65.143T
API_FIELDS = {
    'summary': ['runtime', 'lastupdate', 'Users', 'Workers', 'Idle', 'Disconnected'],
    'rates': ['hashrate1m', 'hashrate5m', 'hashrate15m', 'hashrate1hr', 'hashrate1d', 'hashrate7d'],
    'shares': ['accepted', 'rejected', 'bestshare', 'SPS1m', 'SPS5m', 'SPS15m', 'SPS1h'],
    'user': ['hashrate1m', 'hashrate5m', 'hashrate1hr', 'hashrate1d', 'hashrate7d', 'lastshare', 'shares',
             'bestshare', 'bestever', 'authorised', 'worker'],
    'worker': ['workername', 'hashrate1m', 'hashrate5m', 'hashrate1hr', 'hashrate1d', 'hashrate7d',
               'lastshare', 'shares', 'bestshare', 'bestever'],
    'share': ['workername', 'result', 'diff', 'sdiff', 'createinet'],
}

# 3.9.57, Gavin: "Make sure any name will be accepted?" What stands after the address may be anything, and what a phone's
# keyboard or an old encoding does to it is put right by the engine. (as it is sent, as the engine writes it down)
ODD_NAMES = [(f'{ADDR}.{x}', f'{ADDR}.{x}') for x in ('Living Room', 'two  blanks', '1/2, left', 'Büro', '矿工🔥', 'NerdOCTAXE-γ', "it's \"mine\"", '<b>100%</b>', 'rig.1_a', '__proto__', 'x' * 200)] + [
    (f'{ADDR} ', ADDR), (f' {ADDR}.pasted\n', f'{ADDR}.pasted'), (f'{ADDR} .blank', f'{ADDR}.blank'), (f'{ADDR}.a\tb', f'{ADDR}.a b'), (f'{ADDR}_line', f'{ADDR}_line'), (f'{ADDR}.', f'{ADDR}.')]

def probe(image, label, emulate=True):
    """Start the engine, mine nothing, submit three bad shares, read what it writes,
    then try the crafted username. Returns what the engine did."""
    print(f'{label} engine: {image}', flush=True)
    name, d = start_engine(image, label, emulate=emulate)
    out = {'label': label}
    try:
        s = Stratum(USER)
        out['auth'] = s.auth.get('result')
        job = s.job()
        for i in range(3):                       # random nonces: above target, rejected
            s.send(10 + i, 'mining.submit', [USER, job[0], f'{i:0{2 * s.sub[2]}x}', job[7], secrets.token_hex(4)])
        out['submits'] = [s.answer(10 + i, 30) for i in range(3)]
        # pool.status is rewritten on the stats timer (about once a minute).
        # (The user file only appears once a user has an accepted share, which
        # here means a block; the block test below checks it on the new engine.)
        def stats():
            lines = [l for l in read_root(f'{d}/logs/pool/pool.status').splitlines() if l.strip()]
            return lines if len(lines) >= 3 else None
        lines = wait(stats, 150, f'{label} engine pool.status')
        out['summary'], out['rates'], out['shares'] = (json.loads(l) for l in lines[:3])
        logs = find_files(f'{d}/logs', '*.sharelog')
        share_lines = [json.loads(l) for p in logs for l in read_root(p).splitlines() if l.strip()]
        out['share_lines'] = share_lines
        out['share'] = share_lines[0] if share_lines else {}
        s.close()

        # the crafted username, on a fresh connection
        c = None
        try:
            c = Stratum(CRASH_USER)
            out['crash_auth'] = c.auth.get('result')
        except Exception as e:
            out['crash_auth'] = f'no answer ({e})'
        # odd names, each on a connection of its own, and a share from each (too easy a one: only the name is asked here)
        out['names'] = {}
        for n, (sent, _) in enumerate(ODD_NAMES):
            try:
                o = Stratum(sent)
                ok, said = o.auth.get('result') is True, o.auth.get('error')
                if ok:
                    j = o.job()
                    o.send(20, 'mining.submit', [sent, j[0], f'{n:0{2 * o.sub[2]}x}', j[7], secrets.token_hex(4)])
                    said = o.answer(20, 30).get('error')
                out['names'][sent] = (ok, said)
                o.close()
            except Exception as e:
                out['names'][sent] = (False, f'no answer ({e})')
        # a name with no address in front, as the setup assistant said would do until 3.9.61
        out['no_address'] = {}
        for sent in ('anything.worker_name', 'bitaxe'):
            try:
                o = Stratum(sent)
                out['no_address'][sent] = (o.auth.get('result'), str(o.auth.get('error')))
                o.close()
            except Exception as e:
                out['no_address'][sent] = (None, f'no answer ({e})')
        time.sleep(8)
        out['name_log'] = {json.loads(l).get('workername') for p in find_files(f'{d}/logs', '*.sharelog') for l in read_root(p).splitlines() if l.strip()}
        out['alive'], out['exit'] = running(name)
        out['serves_after'] = False
        if out['alive']:
            try:
                t = Stratum(USER)
                out['serves_after'] = t.auth.get('result') is True and bool(t.job(30))
                t.close()
            except Exception as e:
                out['serves_after'] = f'no: {e}'
        if c:
            c.close()
        out['log'] = engine_log(name)
    finally:
        docker('rm', '-f', name, check=False)
    return out

def solve(s, job, budget=2400, fresh=False):
    """Mine with miner.c until a header meets the job's network target (a block
    here). Returns (extranonce2, nonce, the job it solved), or None.

    fresh: keep up with new work, as a real miner does. Each try takes the
    newest job and a quarter of the nonces, with a new extranonce2. An SV2
    channel keeps only its last 8 jobs (ckpool's SV2_JOB_RING), about four
    minutes at a 30-second template refresh, and one sweep of all 2^32 nonces
    takes over two minutes on a CI runner: a share for an older job is refused
    as invalid-job-id. Real miners never hold a job that long."""
    t0 = time.time()
    for e2 in range(1024):
        if fresh:
            job = s.job()
        nbits = int(job[6], 16)
        target = (nbits & 0xffffff) << (8 * ((nbits >> 24) - 3))
        en2 = e2.to_bytes(s.sub[2], 'big').hex()
        hdr, _, _ = header_for(s.sub, job, en2)
        cmd = [miner, hdr.hex(), f'{target:064x}', str(os.cpu_count() or 2)] + ([str(1 << 30)] if fresh else [])
        out = sh(*cmd, timeout=budget).stdout.split()
        print(f'    job {job[0]} extranonce2 {en2}: {" ".join(out)} after {time.time() - t0:.0f}s', flush=True)
        if out and out[0] == 'FOUND':
            return en2, out[1], job
        if time.time() - t0 > budget:
            break
    return None

# The types the new engine's loaders read (ckpool c6650dd, src/stratifier.c:
# read_userstats, read_poolstats). A value of another type is skipped there,
# so that stat would start over after the update.
STATS_TYPES = {
    'user': {'hashrate1m': 'str', 'hashrate5m': 'str', 'hashrate1hr': 'str', 'hashrate1d': 'str',
             'hashrate7d': 'str', 'lastshare': 'int', 'shares': 'int', 'bestshare': 'num', 'bestever': 'int', 'authorised': 'int'},
    'worker': {'workername': 'str', 'hashrate1m': 'str', 'hashrate5m': 'str', 'hashrate1hr': 'str',
               'hashrate1d': 'str', 'hashrate7d': 'str', 'lastshare': 'int', 'shares': 'int',
               'bestshare': 'num', 'bestever': 'int'},
    'summary': {'lastupdate': 'int'},
    'rates': {'hashrate1m': 'str', 'hashrate5m': 'str', 'hashrate15m': 'str', 'hashrate1hr': 'str',
              'hashrate1d': 'str', 'hashrate7d': 'str'},
    'shares': {'SPS1m': 'num', 'SPS5m': 'num', 'SPS15m': 'num', 'SPS1h': 'num', 'accepted': 'int',
               'rejected': 'int', 'bestshare': 'int'},
}

def wrong_types(obj, kind):
    bad = []
    for k, t in STATS_TYPES[kind].items():
        v = (obj or {}).get(k)
        ok = {'int': isinstance(v, int) and not isinstance(v, bool),
              'num': isinstance(v, (int, float)) and not isinstance(v, bool),
              'str': isinstance(v, str)}[t]
        if not ok:
            bad.append(f'{kind}.{k}={v!r} (needs {t})')
    return bad

class HookReceiver:
    """Records webhook POSTs on 127.0.0.1. Answers 204, like Discord."""
    def __init__(self):
        import http.server
        got = self.got = []
        class H(http.server.BaseHTTPRequestHandler):
            def do_POST(self):
                body = self.rfile.read(int(self.headers.get('Content-Length') or 0)).decode('utf-8', 'replace')
                try:
                    j = json.loads(body)
                except Exception:
                    j = None
                got.append({'path': self.path, 'headers': dict(self.headers), 'body': body, 'json': j, 't': time.time()})
                self.send_response(204)
                self.end_headers()
            def log_message(self, *a):
                pass
        self.srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H)
        self.port = self.srv.server_address[1]
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()

    def find(self, path, pred=lambda j: True):
        return [g for g in list(self.got) if g['path'] == path and g['json'] is not None and pred(g['json'])]

def cleanup():
    for c in ('ck-old', 'ck-new', 'ck-block', 'ck-broken', 'ck-restart', 'ck-restart-broken', 'ck-update-old',
              'ck-update-new', 'api-pass', 'api-tofu', 'ck-sv2', 'ck-proxy', 'api-sv2'):
        docker('rm', '-f', c, check=False)
    for p in procs:
        p.terminate()
    for p in procs:
        try:
            p.wait(60)
        except Exception:
            p.kill()

try:
    print(f'Bitcoin Core: {sh(os.path.join(args.core_bin, "bitcoind"), "-version").stdout.splitlines()[0]}', flush=True)
    start_core('a', ['-listen=1', f'-bind=127.0.0.1:{A_P2P}', '-connect=0', f'-rpcport={A_RPC}',
                     f'-zmqpubhashblock=tcp://127.0.0.1:{A_ZMQ}'])
    start_core('b', ['-listen=0', f'-connect=127.0.0.1:{A_P2P}', f'-rpcport={B_RPC}'])
    wait(lambda: rpc(A_RPC, 'getblockchaininfo'), 180, 'node A')
    wait(lambda: rpc(A_RPC, 'getconnectioncount') >= 1, 120, 'node B to connect to node A')
    info = wait(lambda: (lambda i: i if not i['initialblockdownload'] else None)(rpc(A_RPC, 'getblockchaininfo')),
                60, 'node A to leave initial block download')
    genesis = info['bestblockhash']
    check('node A: mainnet, genesis only, out of IBD, one peer',
          info['chain'] == 'main' and info['blocks'] == 0 and rpc(A_RPC, 'getconnectioncount') >= 1, info)
    gbt = rpc(A_RPC, 'getblocktemplate', [{'rules': ['segwit']}])
    check('node A hands out work for block 1 at difficulty 1', gbt['height'] == 1 and gbt['bits'] == '1d00ffff',
          {k: gbt.get(k) for k in ('height', 'bits')})
    va = rpc(A_RPC, 'validateaddress', [ADDR])
    check('the test address is a mainnet P2WPKH address', va.get('isvalid') and va.get('scriptPubKey') == SPK.hex(), va)

    if QEMU and args.broken_engine:
        print(f'negative control on the emulated {args.cpu}: {args.broken_engine}', flush=True)
        name, _ = start_engine(args.broken_engine, 'broken', healthy=False)
        try:
            ex = wait(lambda: (lambda st: st if st[0] is False else None)(running(name)), 90, 'the broken engine to exit')
        except Exception as e:
            ex = (True, str(e))
        check(f'the previous build crashes on an emulated {args.cpu} (illegal instruction): the emulation catches it',
              ex[0] is False and ex[1] == '132', ex)
        print('      ' + engine_log(name, 8), flush=True)
        docker('rm', '-f', name, check=False)

    def crash_and_restart(image, label, timeout=120):
        """Run the engine natively with a restart policy, kill it the way a crash
        would, and see whether the restarted container comes back healthy.
        Returns (came back, restart count, log), or None if it never started."""
        try:
            name, _ = start_engine(image, label, emulate=False, restart='on-failure')
        except Exception as e:
            print(f'    {label}: did not start natively ({e})', flush=True)
            docker('rm', '-f', f'ck-{label}', check=False)
            return None
        pid = docker('inspect', '-f', '{{.State.Pid}}', name).stdout.strip()
        sudo('kill', '-9', pid)
        def back():
            st = json.loads(docker('inspect', name).stdout)[0]['State']
            if not (st.get('Running') and st.get('Pid') not in (0, int(pid))
                    and docker('exec', name, *HC, check=False).returncode == 0):
                return False
            time.sleep(5)                # still the same process, not a restart loop
            st2 = json.loads(docker('inspect', name).stdout)[0]['State']
            return st2.get('Running') and st2.get('Pid') == st.get('Pid')
        try:
            wait(back, timeout, f'the {label} engine to come back')
            m = Stratum(USER)            # and it serves miners again
            ok = m.auth.get('result') is True and bool(m.job(30))
            m.close()
        except Exception:
            ok = False
        rc = docker('inspect', '-f', '{{.RestartCount}}', name).stdout.strip()
        log = engine_log(name, 12)
        docker('rm', '-f', name, check=False)
        return ok, rc, log

    print('the new engine after a crash (native)', flush=True)
    ok, rc, log = crash_and_restart(NEW_ENGINE, 'restart') or (False, '?', 'did not start')
    check('new engine: after a crash, the restarted container is healthy again (no stale pid lock-out)', ok,
          f'restarts={rc}\n      {log}')
    if args.broken_engine:
        print('the previous build after a crash (native; negative control for the check above)', flush=True)
        r = crash_and_restart(args.broken_engine, 'restart-broken', timeout=60)
        if r is None:
            print('    skipped: the previous build does not run on this machine\'s CPU either', flush=True)
        else:
            check('the previous build locks itself out after a crash (stale pid): the restart check catches it',
                  not r[0] and 'still exists' in r[2], f'came back={r[0]} restarts={r[1]}\n      {r[2]}')

    # the old engine natively: it is only the baseline the new one is compared with
    old, new = probe(OLD_ENGINE, 'old', emulate=False), probe(NEW_ENGINE, 'new')
    for e in (old, new):
        print(f'  {e["label"]}: auth={e.get("auth")} submits={[m.get("result") for m in e.get("submits", [])]} '
              f'share lines={len(e.get("share_lines", []))} crash_auth={e.get("crash_auth")} '
              f'alive={e.get("alive")} exit={e.get("exit")} serves_after={e.get("serves_after")}', flush=True)
    print('    ---- old engine log ----\n      ' + old.get('log', ''), flush=True)
    print('    ---- new engine log ----\n      ' + new.get('log', ''), flush=True)

    for e in (old, new):
        L = e['label']
        check(f'{L}: authorizes a miner and sends it a job paying its address', e.get('auth') is True)
        check(f'{L}: rejects the three random-nonce shares', all(m.get('result') is not True for m in e['submits']),
              e['submits'])
        check(f'{L}: one share-log line per share, appended', len(e['share_lines']) == 3,
              [l.get('nonce') for l in e['share_lines']])
    # every pool.status field the dashboard reads is still there
    for part in ('summary', 'rates', 'shares'):
        missing = [k for k in API_FIELDS[part] if k not in new.get(part, {})]
        lost = sorted(set(old.get(part, {})) - set(new.get(part, {})))
        check(f'new engine writes every pool.status {part} field the dashboard reads', not missing,
              {'missing': missing, 'new': sorted(new.get(part, {}).keys())})
        if lost:
            print(f'    note: {part} fields the old engine wrote and the new one does not: {lost}', flush=True)
    missing = [k for k in API_FIELDS['share'] if any(k not in l for l in new['share_lines'])]
    check('new engine writes every share-log field the dashboard reads', not missing, missing)
    reasons = {(l.get('reject-reason') or l.get('error')) for l in new['share_lines']}
    check('new engine says why it rejected (the dashboard reads "error" when "reject-reason" is gone)',
          reasons == {'Above target'}, reasons)

    # the crafted username: the bug 3.7.7 fixes, and the fix
    check('old engine: the crafted username gets through or takes the engine down (the bug)',
          old['crash_auth'] is True or not old['alive'], {k: old[k] for k in ('crash_auth', 'alive', 'exit')})
    check('new engine: refuses the crafted username', new['crash_auth'] is not True, new['crash_auth'])
    turned = {k: v for k, v in new['names'].items() if not v[0] or 'bove target' not in str(v[1])}
    check(f'new engine: takes any name, {len(ODD_NAMES)} odd ones, and shares under it', not turned, turned)
    check('new engine: a username with no address in front is turned away, and it says why',
          all(ok is not True and 'address' in said for ok, said in new['no_address'].values()), new['no_address'])
    lost = [w for _, w in ODD_NAMES if w not in new['name_log']]
    check('  and writes each down as it is meant', not lost, (lost, sorted(new['name_log'], key=str)[:30]))
    check('new engine: keeps running and serving work after it', new['alive'] and new['serves_after'] is True,
          {k: new[k] for k in ('alive', 'exit', 'serves_after')})

    # ---- the image itself ----
    insp = json.loads(docker('image', 'inspect', NEW_ENGINE).stdout)[0]['Config']
    check('new engine image runs as uid 1000 by default', insp.get('User') in ('1000:1000', '1000'), insp.get('User'))
    check('new engine image starts through ckpool-start (clears a stale /tmp/ckpool)',
          insp.get('Entrypoint') == ['/usr/local/bin/ckpool-start'], insp.get('Entrypoint'))
    src = docker('run', '--rm', '--entrypoint', 'cat', NEW_ENGINE, '/usr/share/doc/ckpool/SOURCE', check=False).stdout
    lic = docker('run', '--rm', '--entrypoint', 'sh', NEW_ENGINE, '-c',
                 'head -2 /usr/share/doc/ckpool/COPYING', check=False).stdout
    check('new engine image names its exact ckpool source and ships the GPL', f'commit {CKPOOL}' in src
          and 'GNU GENERAL PUBLIC LICENSE' in lic, (src, lic))
    # 3.8.4: and the LoneStrike patches it was built with. sv2-target-grace lets an
    # SV2 share meet the lower of its job's target and the channel's current one, as
    # ckpool already does for V1: NerdQAxe firmware applies SetTarget to the job it
    # is mining, and without the patch every eased target cost it "Above target"
    # rejects (~0.3% of its shares on 3.8.3). 3.8.5 (r5): the patch also keeps the
    # previous target for jobs sent before the last change, like V1's old_diff, and
    # the engine image build runs the patch's own cases (test/sv2_groups.c).
    # 3.8.7 (r6): sv2-ack-each-share confirms each accepted SV2 share as soon as it
    # is accepted. Upstream batched them and sent a lone share's from a one-second
    # tick, so AxeOS showed 1-2 s of "response time" on a LAN. Its case in
    # test/sv2_groups.c runs in the image build too.
    check('new engine image lists its LoneStrike patches: SV2 share log, SV2 retarget grace '
          'and SV2 shares confirmed at once',
          '  sv2-sharelog.patch' in src and '  sv2-target-grace.patch' in src
          and '  sv2-ack-each-share.patch' in src, src)
    # 3.9.32 (r7, r8): a rental's difficulty on any port, and always before its first job
    check('and the rentals\' difficulty on any port, sent before the first job',
          '  rental-difficulty.patch' in src and '  one-sender.patch' in src, src)
    # 3.9.48 (r11): an SV2 worker name that is not valid UTF-8 crashed the pool at the next stats write
    # and emptied that address's stats file. The image build runs the cases (names over SV2, stats files);
    # from ckpool 1.9.1 on the fix is upstream's, and any-names.patch takes every name.
    check('and a broken worker name cannot take it down', '  any-names.patch' in src, src)
    # 3.9.59: and it keeps the node's templates once (tests/engine/test_engine_memory.py)
    check('and every block template is in memory once', '  one-template.patch' in src, src)
    # 3.9.57 (r12): it says itself which version it is, out of the source it was built from; the footer shows that
    version = docker('run', '--rm', '--entrypoint', 'cat', NEW_ENGINE, '/usr/share/doc/ckpool/VERSION', check=False).stdout.strip()
    tag = re.search(r':v(\d+(?:\.\d+)+)-', NEW_ENGINE)
    check('new engine image knows its version', re.fullmatch(r'\d+(\.\d+)+', version) and (not tag or tag.group(1) == version), (version, NEW_ENGINE))
    # 3.9.0: the dashboard tells a found block from a lost one by these messages
    # (api/src/block-watcher.js); they must be in the engine it ships with.
    eng = engine_bytes(NEW_ENGINE)
    gone = [m for m in BLOCK_MESSAGES if m.encode() not in eng]
    check(f'new engine binary writes all {len(BLOCK_MESSAGES)} block messages the dashboard reads', eng and not gone, gone)
    n, hits = cpu_specific(NEW_ENGINE)
    check(f'new engine binary: no SHA/AES/AVX instructions in {n} (runs on any x86-64 or ARM64 CPU)',
          n > 10000 and not hits, (n, hits[:10]))
    if args.broken_engine:
        n, hits = cpu_specific(args.broken_engine)
        print(f'    the previous build: {len(hits)} CPU-specific instructions in {n}: {hits[:5]}', flush=True)
        if QEMU:
            check('the previous build has them (the scan finds what crashed on the emulated CPU)', hits, n)

    # ---- the dashboard API, then a real block --------------------------------------
    api_pw = secrets.token_hex(32)
    name, d = start_engine(NEW_ENGINE, 'block')
    apis = {}
    if args.api_image:
        def start_api(cname, port, password, hooks=False, platform=None):
            cfg = os.path.join(workdir, f'{cname}-config')
            os.makedirs(cfg)
            # Lockdown keeps the API off the internet in CI. The webhook API
            # leaves lockdown off with every outside service switched off
            # except webhooks, which only reach the local receiver.
            conf = {'privateMode': True} if not hooks else {'privateMode': False, 'privacy': {
                'pulse': False, 'registry': False, 'fees': False, 'blocks': False, 'price': False,
                'webhooks': True, 'mapData': False}}
            json.dump(conf, open(f'{cfg}/config.json', 'w'))
            sudo('chown', '-R', '1000:1000', cfg)
            env = ['NODE_ENV=production', 'CKPOOL_LOG_DIR=/var/log/ckpool', 'CKPOOL_CONFIG_DIR=/etc/ckpool',
                   'CONFIG_DIR=/app/config', f'PORT={port}', 'BITCOIN_RPC_HOST=127.0.0.1', f'BITCOIN_RPC_PORT={A_RPC}',
                   f'BITCOIN_RPC_USER={RPC_USER}', f'BITCOIN_RPC_PASS={RPC_PASS}',
                   f'BITCOIN_ZMQ_HASHBLOCK=tcp://127.0.0.1:{A_ZMQ}', 'POOL_SIGNATURE=LoneStrike on Umbrel/',
                   'START_DIFFICULTY=1', 'MIN_DIFFICULTY=1', 'MAX_DIFFICULTY=0', 'BLOCKPOLL=50', 'UPDATE_INTERVAL=20',
                   'STRATUM_PORT=3333', 'STRATUM_PORT_HOBBY=3334', 'STRATUM_PORT_NICEHASH=4334',
                   'HIGH_DIFFICULTY=500000', 'STRATUM_PORT_TLS=4333']
            if password:
                env.append(f'APP_PASSWORD={password}')
            if platform:
                env.append(f'LS_PLATFORM={platform}')
            if platform == 'startos':
                env.append('STRATUM_HOST=adjective-noun.local')
            if hooks:
                # short timings so the alerts happen within the test
                env += ['WEBHOOK_GRACE_SEC=2', 'WEBHOOK_OFFLINE_MIN_SEC=150', 'WEBHOOK_OFFLINE_MAX_SEC=150',
                        'WEBHOOK_NEW_WORKER_QUIET_SEC=0', 'WEBHOOK_BEST_COOLDOWN_SEC=0']
            docker('rm', '-f', cname, check=False)
            docker('run', '-d', '--name', cname, '--network', 'host', '--security-opt', 'no-new-privileges:true',
                   '-v', f'{d}/logs:/var/log/ckpool:ro', '-v', f'{d}/conf:/etc/ckpool', '-v', f'{cfg}:/app/config',
                   *sum((['-e', e] for e in env), []), args.api_image)
            wait(lambda: http(port, 'GET', '/api/health')[0] == 200, 120, f'{cname} health')
            return port

        def http(port, method, path, body=None, key=None, timeout=30):
            h = {'Content-Type': 'application/json'}
            if key:
                h['X-Api-Key'] = key
            req = urllib.request.Request(f'http://127.0.0.1:{port}{path}', method=method, headers=h,
                                         data=json.dumps(body).encode() if body is not None else None)
            try:
                with urllib.request.urlopen(req, timeout=timeout) as r:
                    return r.status, json.loads(r.read() or b'null')
            except urllib.error.HTTPError as e:
                try:
                    return e.code, json.loads(e.read() or b'null')
                except Exception:
                    return e.code, None

        pw_port = start_api('api-pass', 3001, api_pw, hooks=True)
        tofu_port = start_api('api-tofu', 3002, None, platform='startos')
        apis = {'pass': pw_port}
        print('dashboard API (app password)', flush=True)
        # 3.9.9: it also says which coin it mines ('btc'; 'bch' in LoneStrike Cash)
        check('API: says it pairs with the app password', http(pw_port, 'GET', '/api/auth/mode') == (200, {'mode': 'password', 'platform': 'umbrel', 'coin': 'btc'}))
        code, ports = http(pw_port, 'GET', '/api/ports')
        check('API: with no platform set, the dashboard is told Umbrel', code == 200 and ports.get('platform') == 'umbrel', (code, ports))
        check('API: and no stratum host, so it keeps umbrel.local', 'host' not in ports, ports)
        code, body = http(pw_port, 'GET', '/api/auth/claim')
        check('API: the first-come key claim is closed', code == 403 and body.get('error') == 'use-app-password', (code, body))
        t0 = time.time()
        code, body = http(pw_port, 'POST', '/api/auth/login', {'password': 'wrong-' + api_pw[:20]})
        check('API: a wrong app password is refused, after a pause', code == 401 and time.time() - t0 >= 0.9,
              (code, body, round(time.time() - t0, 2)))
        code, body = http(pw_port, 'POST', '/api/auth/login', {'password': api_pw})
        key = (body or {}).get('key', '')
        check('API: the app password returns the API key', code == 200 and re.fullmatch(r'[0-9a-f]{64}', key), (code, body))
        check('API: no key, no state', http(pw_port, 'GET', '/api/state')[0] == 401)
        check('API: the key opens the state', http(pw_port, 'GET', '/api/state', key=key)[0] == 200)
        says = json.loads(open(f'{d}/logs/engine.json').read())
        shown = wait(lambda: (http(pw_port, 'GET', '/api/state', key=key)[1] or {}).get('engine'), 30, 'the engine in the state')
        check('the running engine says its name, version and source beside its logs, and the footer gets them (3.9.57)',
              says.get('name') == 'ckpool-solo' and says.get('version') == version and says.get('commit', '').startswith(CKPOOL)
              and shown == {'name': 'ckpool-solo', 'version': version}, (says, shown))
        # 3.9.58: what the next block pays, from this engine's own job and not from a whole template of the node's
        job = json.loads(docker('exec', 'api-pass', 'node', '-e',
                                "require('/app/src/block-reward').engineJob('/var/log/ckpool').then((j) => console.log(JSON.stringify(j)))").stdout)
        pays = wait(lambda: (lambda r: r.get('totalSats') and r)((http(pw_port, 'GET', '/api/state', key=key)[1] or {}).get('blockReward') or {}), 30,
                    'the reward in the state')
        check('the next block pays what the engine\'s own job says (3.9.58)', job == {'sats': gbt['coinbasevalue'], 'height': gbt['height']}
              and pays['totalSats'] == gbt['coinbasevalue'] and pays['fees'] == 0, (job, pays, gbt['height']))
        code, body = http(pw_port, 'POST', '/api/setup', {'payoutAddress': ADDR}, key=key)
        check('API: setup takes the payout address', code == 200 and body.get('ok') is True, (code, body))

        print('webhooks (a local receiver stands in for Discord and a JSON endpoint)', flush=True)
        rx = HookReceiver()
        DISCORD_PATH, JSON_PATH = '/api/webhooks/123456/token-x', '/json'
        all_events = ['block_found', 'worker_offline', 'worker_online', 'best_share']
        code, body = http(pw_port, 'POST', '/api/webhooks', {'op': 'add', 'name': 'lan', 'url': f'http://127.0.0.1:{rx.port}{JSON_PATH}',
                                                               'events': all_events}, key=key)
        check('webhooks: a LAN URL needs the explicit opt-in', code == 400, (code, body))
        hook_ids = {}
        for nm, path in (('discord', DISCORD_PATH), ('json', JSON_PATH)):
            code, body = http(pw_port, 'POST', '/api/webhooks', {'op': 'add', 'name': nm, 'url': f'http://127.0.0.1:{rx.port}{path}',
                                                                   'events': all_events, 'allowInternal': True}, key=key)
            hook_ids[nm] = (body or {}).get('id')
        code, body = http(pw_port, 'GET', '/api/webhooks', key=key)
        check('webhooks: both are saved with all four events, best share included',
              len((body or {}).get('hooks', [])) == 2 and all(sorted(h['events']) == sorted(all_events) for h in body['hooks']), body)
        code, body = http(pw_port, 'POST', '/api/webhooks', {'op': 'test', 'id': hook_ids['discord']}, key=key)
        dtest = rx.find(DISCORD_PATH)
        check('webhooks: Test reports the delivery (HTTP 204)', code == 200 and body == {'ok': True, 'status': 204}, (code, body))
        check('webhooks: a Discord URL gets a Discord message (content, no raw JSON fields)',
              dtest and set(dtest[0]['json']) == {'username', 'content', 'allowed_mentions'}
              and 'this webhook works' in dtest[0]['json']['content'], dtest[:1])
        code, body = http(pw_port, 'POST', '/api/webhooks', {'op': 'test', 'id': hook_ids['discord']}, key=key)
        check('webhooks: Test is rate-limited', code == 429, (code, body))
        http(pw_port, 'POST', '/api/webhooks', {'op': 'test', 'id': hook_ids['json']}, key=key)
        jtest = rx.find(JSON_PATH)
        check('webhooks: any other URL gets JSON with the event and a readable text',
              jtest and jtest[0]['json'].get('event') == 'test' and 'this webhook works' in jtest[0]['json'].get('text', '')
              and jtest[0]['json'].get('message') == jtest[0]['json'].get('text'), jtest[:1])
        print('dashboard API (no app password: first-come pairing, as before)', flush=True)
        check('API: without an app password it still pairs first-come', http(tofu_port, 'GET', '/api/auth/mode') == (200, {'mode': 'tofu', 'platform': 'startos', 'coin': 'btc'}))
        code, ports = http(tofu_port, 'GET', '/api/ports')
        check('API: LS_PLATFORM=startos reaches the dashboard', code == 200 and ports.get('platform') == 'startos'
              and ports.get('main') == '3333', (code, ports))
        check('API: and so does the stratum host StartOS passes in', ports.get('host') == 'adjective-noun.local', ports)
        code, body = http(tofu_port, 'GET', '/api/auth/claim')
        check('API: the first claim gets the key', code == 200 and re.fullmatch(r'[0-9a-f]{64}', (body or {}).get('key', '')), (code, body))
        tofu_key = (body or {}).get('key', '')
        check('API: a second claim is refused', http(tofu_port, 'GET', '/api/auth/claim')[0] == 403)
        check('API: login is off without an app password', http(tofu_port, 'POST', '/api/auth/login', {'password': 'x' * 16})[0] == 404)
        # 3.9.1: Pulse says why it's offline (before, the card said LIVE whenever joined)
        _, nsp = http(pw_port, 'GET', '/api/network-stats', key=key)
        _, nst = http(tofu_port, 'GET', '/api/network-stats', key=tofu_key)
        check('Pulse: Privacy → Pulse network off is reported as OFF (privacy), not LIVE',
              ((nsp or {}).get('health') or {}).get('status') == 'blocked' and nsp['health'].get('reason') == 'privacy', nsp and nsp.get('health'))
        check('Pulse: Complete Privacy is reported as OFF (lockdown)',
              ((nst or {}).get('health') or {}).get('status') == 'blocked' and nst['health'].get('reason') == 'lockdown', nst and nst.get('health'))

    print('the new engine mines a real difficulty-1 block on node A', flush=True)
    miner = os.path.join(workdir, 'miner')
    sh('gcc', '-O2', '-pthread', '-o', miner, os.path.join(REPO, 'tests', 'engine', 'miner.c'), '-lcrypto')
    s = Stratum(USER)
    check('the engine authorizes the miner', s.auth.get('result') is True, s.auth)
    job = s.job()
    diff_msgs = [m['params'][0] for m in s.msgs if m.get('method') == 'mining.set_difficulty']
    check('the engine sets the miner to difficulty 1', diff_msgs and diff_msgs[-1] == 1, diff_msgs)
    # 3.9.32: rented hashrate gets the rental port's 500,000 on any port, by its
    # software or its worker name, and before its first job; the miners next to
    # it start where they did (1 in this test)
    def rentals_next_to_home_miners():
        for port in (3333, 3334):
            for rig, agent, want in (('bitaxe', 'bitaxe/BM1370/v2.9.0', 1), ('x', 'NiceHash/1.0.0', 500000), ('braiins', '', 500000),
                                     ('nicehash', '', 500000), ('rental', '', 500000), ('mrr2', '', 500000), ('mybraiins', 'cgminer/4.12.1', 1),
                                     ('MrRobot', 'bitaxe/BM1370/v2.9.0', 1)):      # r9 (3.9.46): .mrr begins his name, too
                m = Stratum(f'{ADDR}.{rig}', port=port, agent=agent)
                got = m.first_job_diff()
                m.close()
                check(f'port {port}: .{rig}{" on " + agent if agent else ""} starts at {want:,}', got == want, got)
        m = Stratum(f'{ADDR}.anything', port=4334, agent='')
        check('port 4334: everyone at 500,000, as before', m.first_job_diff() == 500000, m.msgs[:4])
        m.close()
        # r8: with several sender threads the first job could overtake the difficulty,
        # and up to 1 in 100 rentals then mined it at 1 (one-sender.patch)
        left, diffs, lock = [400], [], threading.Lock()
        def rent():
            while True:
                with lock:
                    if left[0] <= 0:
                        return
                    left[0] -= 1
                try:
                    r = Stratum(f'{ADDR}.braiins', agent='')
                    v = r.first_job_diff()
                    r.close()
                except Exception as e:                       # noqa: BLE001 -- counted as what it is
                    v = type(e).__name__
                with lock:
                    diffs.append(v)
        crowd = [threading.Thread(target=rent) for _ in range(24)]
        for c in crowd:
            c.start()
        for c in crowd:
            c.join()
        check('400 rentals, 24 at a time: every one gets its difficulty before its first job',
              diffs == [500000] * 400, {v: diffs.count(v) for v in set(diffs)})
    rentals_next_to_home_miners()
    check('the miner that was there keeps its difficulty', [x['params'][0] for x in s.msgs if x.get('method') == 'mining.set_difficulty'][-1] == 1)
    hdr, cb, prev = header_for(s.sub, job, '00' * s.sub[2])
    check('the job builds on the genesis block', prev[::-1].hex() == genesis, (job[1], genesis))
    check('the coinbase pays the miner and carries the pool signature',
          SPK.hex() in cb.hex() and b'LoneStrike on Umbrel/' in cb, cb.hex())
    # on the newest job each time: the engine forgets one after ten minutes, and an
    # unlucky search takes longer (3.9.33's run: a block found after 701 seconds)
    solved, found = solve(s, job, fresh=True), None
    if solved:
        job = solved[2]
        hdr, cb, prev = header_for(s.sub, job, solved[0])
        found = (solved[0], solved[1], hdr[:76] + struct.pack('<I', int(solved[1], 16)))
    check('the miner finds a difficulty-1 solution for the engine\'s job', found is not None)
    if found is None:
        raise RuntimeError('no difficulty-1 solution found in the time allowed')
    bh = dsha(found[2])[::-1].hex()
    s.send(50, 'mining.submit', [USER, job[0], found[0], job[7], found[1]])
    verdict = s.answer(50, 60)
    check('the engine accepts the share', verdict.get('result') is True, verdict)
    got = None
    try:
        got = wait(lambda: rpc(A_RPC, 'getblockcount') == 1 and rpc(A_RPC, 'getbestblockhash'), 90, 'the block on node A')
    except Exception as e:
        print(f'    not accepted: {e}\n{core_tail("a")}', flush=True)
    check('node A accepts the block and makes it the tip', got == bh, (got, bh))
    if got == bh:
        blk = rpc(A_RPC, 'getblock', [bh, 2])
        cbt = blk['tx'][0]
        check('the block pays the whole reward to the miner\'s address (solo)',
              [o['scriptPubKey']['hex'] for o in cbt['vout'] if o['value'] > 0] == [SPK.hex()]
              and abs(sum(o['value'] for o in cbt['vout']) - 50) < 1e-8, cbt['vout'])
        check('and carries the LoneStrike on Umbrel tag', b'LoneStrike on Umbrel/'.hex() in cbt['vin'][0]['coinbase'])
        wait(lambda: rpc(A_RPC, 'getblockcount') == 1 and rpc(B_RPC, 'getblockcount') == 1, 60, 'node B to follow')
        check('node B (the peer) takes the block too', rpc(B_RPC, 'getbestblockhash') == bh)
    elog = docker('logs', name, check=False)
    elog = elog.stdout + elog.stderr
    # 3.9.0: the dashboard reads the block, its finder and protocol from this line,
    # and ckpool's own effort for the round from the next one
    check('the engine logs the block the way the dashboard reads it: height, worker, protocol',
          'BLOCK ACCEPTED!' in elog and f'Solved and confirmed block 1 by {USER} on SV1' in elog, elog[-1500:])
    check('and its effort for the round', re.search(r'Block solved after \d+ shares at [\d.]+% diff', elog), elog[-1500:])
    # 3.9.58: one malloc arena, and freed memory goes back. Without that, nearly every one of the engine's threads
    # keeps what it freed in an arena of its own: 29 of them on a 6-core machine, and more memory every hour.
    check('the app gives the engine one malloc arena, and has freed memory handed back',
          sorted(kv.split('=')[0] for kv in ENGINE_ENV) == ['MALLOC_ARENA_MAX', 'MALLOC_MMAP_THRESHOLD_', 'MALLOC_TRIM_THRESHOLD_'], ENGINE_ENV)
    if not QEMU:                 # there the engine is a guest of qemu's, with qemu's memory
        maps = docker('exec', name, 'cat', '/proc/1/maps', check=False).stdout
        check('and the engine keeps to that one arena, after miners and a block', '[heap]' in maps and not arenas(maps),
              (len(maps), arenas(maps)))
    solves = [json.loads(l) for p in find_files(f'{d}/logs', '*.sharelog') for l in read_root(p).splitlines() if l.strip()]
    check('the share log records the winning share', any(l.get('result') is True and l.get('nonce') == found[1] for l in solves),
          [(l.get('result'), l.get('nonce')) for l in solves])
    # 3.9.55: The Hunt shows each share by its nonce and its hash: they have to be the header's own
    win = next((l for l in solves if l.get('result') is True and l.get('nonce') == found[1]), {})
    check('with the hash that the block has on the chain, and the nonce that its header has',
          win.get('hash') in (bh, bytes.fromhex(bh)[::-1].hex()) and int(win.get('nonce', '0'), 16) == rpc(A_RPC, 'getblockheader', [bh])['nonce'], (win.get('hash'), bh, win.get('nonce')))
    try:
        uf = json.loads(wait(lambda: read_root(f'{d}/logs/users/{ADDR}').strip(), 150, 'the user stats file'))
    except Exception as e:
        uf = {}
        print(f'    {e}', flush=True)
    ws = uf.get('worker') or [{}]
    check('the user file carries every field the dashboard reads',
          not [k for k in API_FIELDS['user'] if k not in uf], sorted(uf.keys()))
    check('and so does its worker entry', not [k for k in API_FIELDS['worker'] if k not in ws[0]]
          and ws[0].get('workername') == USER, ws[0])
    rates = [str(x.get(k)) for x in (uf, ws[0]) for k in API_FIELDS['rates'] if k in x]
    check('its hashrates are written the way the dashboard reads them', rates and all(RATE.fullmatch(r) for r in rates), rates)

    if apis:
        def api_state():
            code, st = http(apis['pass'], 'GET', '/api/state', key=key)
            return st if code == 200 else None
        def sees_block():
            st = api_state()
            if not st:
                return None
            w = [x for x in st.get('workers', []) if 'rig1' in (x.get('name') or x.get('workername') or '')]
            blocks = st.get('blocks') or []
            return st if w and blocks else None
        st = None
        try:
            st = wait(sees_block, 150, 'the dashboard to show the worker and the block')
        except Exception as e:
            print(f'    {e}', flush=True)
            st = api_state()
        st = st or {}
        w = [x for x in st.get('workers', []) if 'rig1' in (x.get('name') or x.get('workername') or '')]
        check('API: shows the worker', bool(w), [x.get('name') for x in st.get('workers', [])])
        b0 = (st.get('blocks') or [{}])[0]
        # 3.9.0: before, the block was saved with no hash (from a "Block hash:" line ckpool
        # never writes), the height of the last node poll and no finder
        check('API: records the block with its real hash and height', b0.get('hash') == bh and b0.get('height') == 1, b0)
        check('API: and who found it, over which protocol', b0.get('finder') == USER and b0.get('protocol') == 'SV1', b0)
        check('API: and the reward its coinbase pays, which carries the pool signature',
              b0.get('rewardSource') == 'coinbase' and abs((b0.get('reward') or 0) - 50) < 1e-8 and b0.get('verified') is True, b0)
        check("API: and ckpool's own effort for the round", b0.get('effortSource') == 'ckpool'
              and isinstance(b0.get('effortPct'), (int, float)), b0)
        sh_ = st.get('shares') or {}
        def hunt():
            code, hs = http(apis['pass'], 'GET', '/api/hunt-shares', key=key)
            return [x for x in (hs or {}).get('shares', []) if x[2] == int(found[1], 16) and x[3] == bh[:28]] if code == 200 else None
        try:
            its = wait(hunt, 40, 'the share in The Hunt')
        except Exception as e:
            print(f'    {e}', flush=True)
            its = None
        check("API: The Hunt has this share, by its nonce and the beginning of its hash", bool(its), http(apis['pass'], 'GET', '/api/hunt-shares', key=key))
        check('API: counts the accepted share', (sh_.get('acceptedCount') or sh_.get('accepted') or 0) >= 1, sh_)
        # 3.9.50: what the Year in Review goes by where the daily records begin too late
        life = (st.get('pool') or {}).get('sinceStart') or {}
        check("API: and has the engine's own totals: the work, the best share, and when the first miner came",
              life.get('work', 0) > 0 and life.get('best', 0) > 0 and 0 <= time.time() - life.get('since', 0) / 1000 < 7200, life)
        alog = docker('logs', 'api-pass', check=False)
        alog = alog.stdout + alog.stderr
        check('API: listens to the node over ZMQ', '[ZMQ] connected' in alog, alog[-1200:])

        # 3.9.2: the device API, for gadgets that can't log in to Umbrel (a StackChan)
        code, body = http(pw_port, 'GET', '/api/device')
        check('device API: off until a device key is made', code == 403 and (body or {}).get('error') == 'device-api-off', (code, body))
        check('device API: making its key needs the API key', http(pw_port, 'POST', '/api/keys/device', {'op': 'create'})[0] == 401)
        code, body = http(pw_port, 'POST', '/api/keys/device', {'op': 'create'}, key=key)
        dkey = (body or {}).get('key') or ''
        check('device API: a key of its own, not the API key', code == 200 and re.fullmatch(r'[0-9a-f]{64}', dkey)
              and dkey != key, (code, body))
        code, dj = http(pw_port, 'GET', f'/api/device?key={dkey}')
        dj = dj or {}
        check('device API: answers with the device key', code == 200 and dj.get('v') == 1, (code, dj))
        check('device API: the pool, the miner by name (no payout address) and the block',
              (dj.get('pool') or {}).get('workersTotal', 0) >= 1 and any(x.get('name') == 'rig1' for x in dj.get('workers', []))
              and ADDR not in json.dumps(dj) and dj['pool'].get('blocksFound') == 1
              and (dj['pool'].get('lastBlock') or {}).get('hash') == bh, dj)
        check('device API: and a sentence to speak', 'LoneStrike found block 1!' in dj.get('say', ''), dj.get('say'))
        check("device API: not with the dashboard's API key, a wrong key or none",
              http(pw_port, 'GET', f'/api/device?key={key}')[0] == 401
              and http(pw_port, 'GET', '/api/device?key=' + '0' * 64)[0] == 401 and http(pw_port, 'GET', '/api/device')[0] == 401)
        check('device API: the device key opens nothing else',
              http(pw_port, 'GET', f'/api/state?key={dkey}')[0] == 401
              and http(pw_port, 'GET', f'/api/device/../state?key={dkey}')[0] == 401
              and http(pw_port, 'GET', f'/api/keys/device?key={dkey}')[0] == 401)
        code, body = http(pw_port, 'POST', '/api/keys/device', {'op': 'regenerate'}, key=key)
        dkey2 = (body or {}).get('key') or ''
        check('device API: New key, and the old one stops working', code == 200 and dkey2 and dkey2 != dkey
              and http(pw_port, 'GET', f'/api/device?key={dkey}')[0] == 401
              and http(pw_port, 'GET', f'/api/device?key={dkey2}')[0] == 200)
        code, body = http(pw_port, 'POST', '/api/keys/device', {'op': 'off'}, key=key)
        check('device API: Turn off', code == 200 and (body or {}).get('enabled') is False
              and http(pw_port, 'GET', f'/api/device?key={dkey2}')[0] == 403)

        # webhooks: what the block and the new worker sent
        def hook(path, event, pred=lambda j: True, timeout=60):
            try:
                return wait(lambda: rx.find(path, lambda j: (j.get('event') == event if path == JSON_PATH else True) and pred(j)),
                            timeout, f'the {event} webhook')[0]['json']
            except Exception as e:
                print(f'    {e}', flush=True)
                return None
        def discord_says(text, timeout=60):
            return hook(DISCORD_PATH, 'discord', lambda j: text in j.get('content', ''), timeout)
        jb = hook(JSON_PATH, 'block_found')
        # (the height comes from the node's tip, which the API may not have read yet)
        check('webhooks: the block is sent (JSON: the block, and a readable text)', jb and isinstance(jb.get('block'), dict)
              and jb.get('text', '').startswith('🎉 BLOCK FOUND! LoneStrike solved block'), jb)
        check('webhooks: and to Discord as a message', discord_says('🎉 BLOCK FOUND! LoneStrike solved block'))
        check('webhooks: the block sent is the real one (hash, height, finder)', jb and jb['block'].get('hash') == bh
              and jb['block'].get('height') == 1 and jb['block'].get('finder') == USER, jb and jb.get('block'))
        check('webhooks: Discord: "Found by rig1. Reward 50 BTC."',
              discord_says('🎉 BLOCK FOUND! LoneStrike solved block 1. Found by rig1. Reward 50 BTC.'))
        jn = hook(JSON_PATH, 'worker_online', lambda j: any(w.get('isNew') and w.get('name') == 'rig1' for w in j.get('workers', [])))
        check('webhooks: the new worker is announced (worker_online, isNew)', jn and jn.get('worker') == USER, jn)
        check('webhooks: Discord: "New worker rig1 started mining."', discord_says('🆕 New worker rig1 started mining.'))
        # the test miner only ever sends the block, so the worker goes quiet
        print('    waiting for the worker to go quiet (150s in this test, 10 min by default)', flush=True)
        jo = hook(JSON_PATH, 'worker_offline', lambda j: j.get('worker') == USER, timeout=300)
        check('webhooks: the worker going offline is sent', jo and jo['workers'][0].get('sinceMs', 0) >= 150000, jo)
        check('webhooks: Discord: "rig1 went offline: no shares for …"', discord_says('⚠️ rig1 went offline: no shares for'))
        # a new best share: ckpool raises the worker's bestever in its user file
        docker('stop', '-t', '30', name, check=False)           # so ckpool doesn't rewrite the file
        ufile = f'{d}/logs/users/{ADDR}'
        try:
            u = json.loads(read_root(ufile))
            before = max(int(w.get('bestever', 0)) for w in u['worker'])
            for w in u['worker']:
                w['bestever'] = before * 1000 + 7
            u['bestever'] = before * 1000 + 7
            sudo('tee', ufile, input=json.dumps(u))
        except Exception as e:
            before = None
            print(f'    could not raise the best share: {e}', flush=True)
        jbest = hook(JSON_PATH, 'best_share', lambda j: j.get('worker') == USER)
        check('webhooks: a new best share is sent with the old and new best',
              jbest and before is not None and jbest['workers'][0].get('best') == before * 1000 + 7
              and 0 < jbest['workers'][0].get('previous', 0) < before * 1000 + 7, (before, jbest))
        check('webhooks: Discord: "rig1 set a new best share"', discord_says('🏆 rig1 set a new best share:'))
        alog = docker('logs', 'api-pass', check=False)
        alog = alog.stdout + alog.stderr
        check('webhooks: the API logs each delivery', re.search(r'\[webhook discord\] worker_offline -> 204', alog), alog[-1500:])
        # 3.9.0: lost blocks. The engine's own messages (their format strings are checked in
        # its binary above), appended to its log the way ckpool writes them: a block no node
        # answers for (the dashboard says so at once), then lost; and one that lost the race.
        print('lost blocks: the engine\'s own messages, appended to its log', flush=True)
        clog = f'{d}/logs/ckpool.log'
        def ck_say(*lines):
            stamp = time.strftime('[%Y-%m-%d %H:%M:%S.000] ', time.gmtime())
            sudo('tee', '-a', clog, input=''.join(stamp + l + '\n' for l in lines))
        win = next((l for l in solves if l.get('result') is True and l.get('nonce') == found[1]), {})
        wdiff = float(win.get('sdiff') or 0)            # ckpool prints it as %lf
        fake = 'ab' * 32
        ck_say(f'Possible block solve diff {wdiff:f} !', 'Submitting block data!',
               f'127.0.0.1:{A_RPC} Failed to get valid json response to submitblock',
               'No bitcoind answered block submission, retrying in 1 seconds')
        def retrying():
            st_ = api_state() or {}
            return st_ if (st_.get('blockSubmit') or {}).get('status') == 'retrying' else None
        try:
            st2 = wait(retrying, 30, 'the dashboard to say a block is being retried')
        except Exception as e:
            st2 = {}
            print(f'    {e}', flush=True)
        check('lost blocks: a block no node answers for shows at once, as being retried', bool(st2), (st2 or {}).get('blockSubmit'))
        ck_say('No bitcoind answered block submission, retrying in 2 seconds',
               'FAILED TO SUBMIT BLOCK: no bitcoind answered for 300 seconds',
               f'Saved unsubmitted block 2 {fake} to /var/log/ckpool/block-2-{fake}.hex',
               'Submitted, but had block 2 rejected')
        def lost(kind):
            def f():
                st_ = api_state() or {}
                iss_ = [i for i in st_.get('blockIssues') or [] if i.get('kind') == kind]
                return (st_, iss_[0]) if iss_ else None
            return f
        try:
            st3, iss = wait(lost('unsubmitted'), 30, 'the lost block on the dashboard')
        except Exception as e:
            st3, iss = {}, {}
            print(f'    {e}', flush=True)
        check('lost blocks: then lost, with its height, hash and saved file, and the retry alert ends',
              iss.get('height') == 2 and iss.get('hash') == fake and iss.get('savedFile') == f'block-2-{fake}.hex'
              and iss.get('title') == 'Block 2 was not submitted' and iss.get('ack') is False
              and 'blockSubmit' in st3 and st3.get('blockSubmit') is None, (iss, st3.get('blockSubmit')))
        jl = hook(JSON_PATH, 'block_rejected', lambda j: (j.get('issue') or {}).get('kind') == 'unsubmitted')
        check('lost blocks: its miner, found from its share in the share log', (jl or {}).get('issue', {}).get('finder') == USER,
              jl and jl.get('issue'))
        check('lost blocks: the webhook goes to hooks set up for found blocks (JSON: the issue)',
              jl and jl['issue'].get('height') == 2 and jl.get('text', '').startswith('🚨 Block 2 was not submitted.'), jl)
        dl = hook(DISCORD_PATH, 'discord', lambda j: j.get('content', '').startswith(
            '🚨 Block 2 was not submitted. LoneStrike found block 2, but your Bitcoin node did not answer for 300 seconds')
            and j['content'].endswith('Found by rig1.'))
        check('lost blocks: and to Discord: "🚨 Block 2 was not submitted. … Found by rig1."', dl, dl)
        ck_say(f'Possible stale share block solve diff {wdiff:f} !', 'SUBMIT BLOCK RETURNED: inconclusive',
               'Hash for forced possibly stale block, height 3 confirms block was REJECTED',
               'Submitted, but had block 3 rejected')
        try:
            _, iss3 = wait(lost('rejected'), 30, 'the block that lost the race')
        except Exception as e:
            iss3 = {}
            print(f'    {e}', flush=True)
        check("lost blocks: one that lost the race says so, with the node's reason",
              iss3.get('height') == 3 and iss3.get('stale') is True and iss3.get('reason') == 'inconclusive'
              and iss3.get('title') == 'Block 3 lost the race', iss3)
        code, body = http(pw_port, 'POST', '/api/block-issues/ack', {'id': iss3.get('id')}, key=key)
        check('lost blocks: DISMISS marks one seen', code == 200 and (body or {}).get('acked') == 1
              and body.get('open') == 1, (code, body))
        acked = {i.get('id'): i.get('ack') for i in (api_state() or {}).get('blockIssues') or []}
        check('lost blocks: and the state the dashboard gets says so', acked.get(iss3.get('id')) is True
              and list(acked.values()).count(False) == 1, acked)
        check('lost blocks: an unknown one is a 404, and an id (or all) is needed',
              http(pw_port, 'POST', '/api/block-issues/ack', {'id': 'bi_nope'}, key=key)[0] == 404
              and http(pw_port, 'POST', '/api/block-issues/ack', {}, key=key)[0] == 400)
        check('lost blocks: dismissing needs the API key', http(pw_port, 'POST', '/api/block-issues/ack', {'all': True})[0] == 401)
        code, body = http(pw_port, 'POST', '/api/block-issues/ack', {'all': True}, key=key)
        check('lost blocks: all at once', code == 200 and (body or {}).get('open') == 0, (code, body))
        # 3.9.32: a hashrate rental on the dashboard, from the engine's own share-log line. Its
        # difficulty (500,000) is more than this machine can mine, so the lines are the winning
        # share's, with a rental's name, difficulty and time.
        def lines(rig, sdiffs, **more):
            at = time.time() - len(sdiffs)
            return ''.join(json.dumps({**win, 'workername': f'{ADDR}.{rig}', 'diff': 500000, 'sdiff': v,
                                       'createdate': f'{int(at + i)},{i}', **more}) + '\n' for i, v in enumerate(sdiffs))
        folder = os.path.dirname(find_files(f'{d}/logs', '*.sharelog')[0])
        sudo('tee', f'{folder}/00000000000000ff.sharelog',
             input=lines('braiins', [7.7e6, 48.7e9, 2.1e7]) + lines('nicehash', [6e5, 9e5], createcode='stratifier_sv2_submit_share')
             + lines('bitaxe', [900.0]))
        def rentals():
            r = {x['name'].split('.')[-1]: x for x in (api_state() or {}).get('rentals') or []}
            return r if len(r) == 2 else None
        try:
            rr_ = wait(rentals, 60, 'the rentals on the dashboard')
        except Exception as e:
            rr_ = {}
            print(f'    {e}', flush=True)
        b_, n_ = rr_.get('braiins') or {}, rr_.get('nicehash') or {}
        check('rentals: both are there, by name, each with its protocol, and no home miner', sorted(rr_) == ['braiins', 'nicehash']
              and (b_.get('kind'), b_.get('proto'), n_.get('kind'), n_.get('proto')) == ('braiins', 'sv1', 'nicehash', 'sv2'), rr_)
        check('rentals: their shares, their work, the best ones and how deep they got', b_.get('accepted') == 3 and b_.get('work') == 1500000
              and (b_.get('vault') or {}).get('top') == [48700000000, 21000000, 7700000]
              and (b_.get('vault') or {}).get('deep') == {'6': 1, '7': 1, '10': 1}, b_)
        time.sleep(16)                                       # they are saved every 15 seconds
        docker('restart', '-t', '10', 'api-pass')
        wait(lambda: http(pw_port, 'GET', '/api/health')[0] == 200, 120, 'api-pass after a restart')
        kept = (api_state() or {}).get('blockIssues') or []
        check('lost blocks: kept across a restart, dismissed', len(kept) == 2 and all(i.get('ack') is True for i in kept),
              [(i.get('height'), i.get('ack')) for i in kept])
        rr_ = rentals() or {}
        check('rentals: kept across a restart, and counted once', {k: v.get('accepted') for k, v in rr_.items()} == {'braiins': 3, 'nicehash': 2}, rr_)
        # ckpool logs a solve more than once ("BLOCK ACCEPTED!", "Block solved after …")
        nb = rx.find(JSON_PATH, lambda j: j.get('event') == 'block_found')
        check('webhooks: the block is sent once', len(nb) == 1, [j['json'].get('block') for j in nb])
        blocks = (api_state() or {}).get('blocks') or []
        check('API: records the block once (lost blocks are not counted)', len(blocks) == 1 and blocks[0].get('hash') == bh,
              blocks)
        print('    ---- API log ----\n      ' + '\n      '.join(alog.splitlines()[-25:]), flush=True)
    s.close()

    # ---- the update path: the new engine on the old engine's data ------------------
    print('update path: the old engine finds a block, then the new engine starts on its data', flush=True)
    for c in ('ck-block', 'api-pass', 'api-tofu'):
        docker('rm', '-f', c, check=False)
    oname, od = start_engine(OLD_ENGINE, 'update-old', emulate=False)
    ufile, pfile = f'{od}/logs/users/{ADDR}', f'{od}/logs/pool/pool.status'
    so = Stratum(USER)
    ojob = so.job()
    ofound = solve(so, ojob, fresh=True)
    check('update path: the old engine\'s miner finds a block', ofound is not None)
    old_uf, old_ps = {}, []
    if ofound:
        ojob = ofound[2]
        so.send(60, 'mining.submit', [USER, ojob[0], ofound[0], ojob[7], ofound[1]])
        verdict = so.answer(60, 60)
        check('update path: the old engine accepts it', verdict.get('result') is True, verdict)
        try:
            wait(lambda: rpc(A_RPC, 'getblockcount') == 2, 90, 'block 2 on node A')
            old_uf = json.loads(wait(lambda: read_root(ufile).strip(), 150, 'the old engine\'s user stats'))
            old_ps = [json.loads(l) for l in read_root(pfile).splitlines() if l.strip()]
        except Exception as e:
            print(f'    {e}', flush=True)
    so.close()
    print(f'    old engine user stats: { {k: old_uf.get(k) for k in ("bestshare", "bestever", "shares", "authorised")} }'
          f'\n    old engine pool stats: {old_ps[2] if len(old_ps) > 2 else old_ps}', flush=True)
    bad = (wrong_types(old_uf, 'user') + wrong_types((old_uf.get('worker') or [{}])[0], 'worker')
           + sum((wrong_types(old_ps[i] if len(old_ps) > i else {}, k)
                  for i, k in enumerate(('summary', 'rates', 'shares'))), []))
    check('update path: every stat the new engine loads has the type it reads, in the old engine\'s files',
          old_uf and not bad, bad)
    docker('stop', '-t', '60', oname, check=False)              # as an update stops it
    docker('rm', '-f', oname, check=False)
    # 3.9.47 (engine r10): hashrates with five digits instead of three, so the
    # dashboard's two after the point are real at any size (100.11T, not 100T).
    # The miner here is far too slow to show it: a whole pool's rates go into the
    # saved file, as the old engine writes them, with the last share 90 s ago
    # (from a minute on, the engine lets the rates sink).
    saved = {'hashrate1m': '102T', 'hashrate5m': '102T', 'hashrate1hr': '100T', 'hashrate1d': '65.1T', 'hashrate7d': '973G'}
    if old_uf.get('worker'):
        big = {**saved, 'lastshare': int(time.time()) - 90}
        sudo('tee', ufile, input=json.dumps({**old_uf, **big, 'worker': [{**w, **big} for w in old_uf['worker']]}))
    mtimes = lambda: sudo('stat', '-c', '%Y', ufile, pfile, check=False).stdout.split()
    before = mtimes()
    time.sleep(1.1)
    nname, _ = start_engine(NEW_ENGINE, 'update-new', dirs=od)
    sn = Stratum(USER)
    check('update path: the new engine starts on that data and serves the miner',
          sn.auth.get('result') is True and bool(sn.job(30)), sn.auth)
    check('update path: it loads the old engine\'s user and worker',
          'Loaded 1 users and 1 workers' in engine_log(nname, 400), engine_log(nname, 15))
    try:
        wait(lambda: (lambda m: len(m) == 2 and all(int(a) > int(b) for a, b in zip(m, before)))(mtimes()),
             150, 'the new engine to write its stats')
        new_uf = json.loads(read_root(ufile))
        new_ps = [json.loads(l) for l in read_root(pfile).splitlines() if l.strip()]
    except Exception as e:
        print(f'    {e}', flush=True)
        new_uf, new_ps = {}, []
    # Finding a block resets the best share and the pool's share counts (both
    # engines: reset_bestshares), so here those are 0 and only their types are
    # checked above; best ever and the share totals must carry over.
    keep = lambda new, old, keys: all((new or {}).get(k, -1) >= (old or {}).get(k, 0) > 0 for k in keys)
    ow = (old_uf.get('worker') or [{}])[0]
    nw = next((w for w in new_uf.get('worker', []) if w.get('workername') == ow.get('workername')), {})
    check('update path: the user\'s best ever and share total carry over', keep(new_uf, old_uf, ('bestever', 'shares')),
          {k: (old_uf.get(k), new_uf.get(k)) for k in ('bestshare', 'bestever', 'shares')})
    check('update path: and the worker\'s', keep(nw, ow, ('bestever', 'shares')),
          {k: (ow.get(k), nw.get(k)) for k in ('bestshare', 'bestever', 'shares')})
    check('update path: and when it first came', new_uf.get('authorised') == old_uf.get('authorised') and (old_uf.get('authorised') or 0) > 1e9,
          (old_uf.get('authorised'), new_uf.get('authorised')))
    size = lambda r: float(r.rstrip('KMGTPE')) * 1000 ** (' KMGTPE'.index(r[-1]) if r[-1] in 'KMGTPE' else 0)
    rates = [{k: str(x.get(k) or '0') for k in saved} for x in (new_uf, nw)]
    check('update path: it goes on from the saved hashrates, the user\'s and the worker\'s',
          all(RATE.fullmatch(v) for r in rates for v in r.values())
          and all(0.95 < size(r[k]) / size(saved[k]) < 1.001 for r in rates for k in ('hashrate1d', 'hashrate7d')), rates)
    check('update path: and writes them with up to five digits, not three',
          all(any(len(re.sub(r'\D', '', v)) > 3 for v in r.values()) for r in rates), rates)
    print(f'    pool shares line, old -> new: {old_ps[2] if len(old_ps) > 2 else None} -> '
          f'{new_ps[2] if len(new_ps) > 2 else None}', flush=True)
    sn.close()

    # ---- Stratum V2: a block mined through an SV2 proxy ----------------------------
    print('stratum V2: a miner mines a block through ckproxy, over the engine\'s SV2 port', flush=True)
    docker('rm', '-f', nname, check=False)
    vname, vd = start_engine(NEW_ENGINE, 'sv2')
    conf = json.loads(read_root(f'{vd}/conf/ckpool.conf'))
    check('SV2: the template sets the SV2 port and key files', conf.get('sv2url') == ['0.0.0.0:3336']
          and conf.get('sv2_authority_key') == '/etc/ckpool/sv2_authority.key', {k: conf.get(k) for k in ('sv2url', 'sv2_authority_key')})
    def sv2_key():
        m = re.findall(r'SV2 authority URL path \(stratum2\+tcp://<host>:<port>/([1-9A-HJ-NP-Za-km-z]+)\)', engine_log(vname, 400))
        return m[-1] if m else None
    try:
        akey = wait(sv2_key, 60, 'the engine\'s SV2 authority key')
    except Exception as e:
        akey = None
        print(f'    {e}\n      {engine_log(vname, 30)}', flush=True)
    check('SV2: the engine listens on 3336 and makes its keys', akey and re.search(r'Bound serverurl\[\d+\]: 0\.0\.0\.0:3336 \(SV2 mining\)',
          engine_log(vname, 400)), engine_log(vname, 20))
    check('SV2: it keeps its authority key in the config folder, mode 0600',
          sudo('stat', '-c', '%a %u', f'{vd}/conf/sv2_authority.key', check=False).stdout.split() == ['600', '1000'])
    sv2_port = None
    if args.api_image:
        # 3.9.0: watching before the block, to record it (it reads only what ckpool logs after it starts)
        d = vd                                   # start_api mounts this engine's folders
        sv2_port = start_api('api-sv2', 3003, api_pw)
        code, body = http(sv2_port, 'POST', '/api/auth/login', {'password': api_pw})
        k2 = (body or {}).get('key', '')
    pd = os.path.join(workdir, 'proxy')
    os.makedirs(f'{pd}/conf'); os.makedirs(f'{pd}/logs')
    SV2_USER, PROXY_PORT = ADDR + '.sv2proxy', 3343
    json.dump({'proxy': [{'url': f'127.0.0.1:3336/{akey}', 'auth': SV2_USER, 'pass': 'x'}],
               'serverurl': [f'127.0.0.1:{PROXY_PORT}'], 'mindiff': 1, 'startdiff': 1, 'logdir': '/var/log/ckpool'},
              open(f'{pd}/conf/ckproxy.conf', 'w'), indent=2)
    sudo('chown', '-R', '1000:1000', pd)
    docker('rm', '-f', 'ck-proxy', check=False)
    docker('run', '-d', '--name', 'ck-proxy', '--network', 'host', '--user', '1000:1000', '--security-opt', 'no-new-privileges:true',
           '-v', f'{pd}/conf:/etc/ckpool', '-v', f'{pd}/logs:/var/log/ckpool', NEW_ENGINE, '-p', '--config', '/etc/ckpool/ckproxy.conf')
    # (notices go to ckpool.log only; the console gets warnings and worse)
    vlog = lambda: read_root(f'{vd}/logs/ckpool.log')
    try:
        wait(lambda: 'SV2 OpenExtended' in vlog() and 'as proxy' in engine_log('ck-proxy', 200), 90,
             'ckproxy to open an SV2 channel')
    except Exception as e:
        print(f'    {e}\n      {engine_log("ck-proxy", 30)}', flush=True)
    elog = vlog()
    check('SV2: ckproxy completes the Noise handshake with the engine\'s key and opens a channel',
          'SV2 SetupConnection ok' in elog and 'SV2 OpenExtended' in elog, elog[-1500:])
    # The channel is open, but ckproxy only serves miners once the engine's first
    # job has reached it over SV2; until then it answers subscribe "Initialising".
    try:
        sp = wait(lambda: Stratum(USER, port=PROXY_PORT), 90, 'ckproxy to have work for its miner')
    except Exception as e:
        print(f'    {e}\n      {engine_log("ck-proxy", 40)}\n      {vlog()[-1500:]}', flush=True)
        raise
    check('SV2: the proxy authorizes the miner', sp.auth.get('result') is True, sp.auth)
    pjob = sp.job()
    height = rpc(A_RPC, 'getblockcount')
    pfound = solve(sp, pjob, fresh=True)
    check('SV2: the miner finds a difficulty-1 solution for the job the engine sent over SV2', pfound is not None)
    if pfound:
        pjob = pfound[2]
        sp.send(70, 'mining.submit', [USER, pjob[0], pfound[0], pjob[7], pfound[1]])
        verdict = sp.answer(70, 60)
        check('SV2: the proxy accepts the share', verdict.get('result') is True, verdict)
        try:
            wait(lambda: rpc(A_RPC, 'getblockcount') == height + 1, 90, 'the SV2 block on node A')
        except Exception as e:
            print(f'    {e}\n{core_tail("a")}', flush=True)
        check('SV2: node A accepts the block mined over SV2', rpc(A_RPC, 'getblockcount') == height + 1,
              (height, rpc(A_RPC, 'getblockcount')))
        try:
            v2 = wait(lambda: [l for l in (json.loads(x) for p in find_files(f'{vd}/logs', '*.sharelog')
                                            for x in read_root(p).splitlines() if x.strip())
                               if l.get('createcode') == 'stratifier_sv2_submit_share'], 60, 'an SV2 share-log line')
        except Exception as e:
            v2 = []
            print(f'    {e}', flush=True)
        n = pfound[1].lower()
        hit = [l for l in v2 if l.get('result') is True and str(l.get('nonce', '')).lower() in (n, bytes.fromhex(n)[::-1].hex())]
        check('SV2: the engine writes the SV2 share to the share log, as accepted', hit,
              [(l.get('result'), l.get('nonce'), l.get('error')) for l in v2])
        line = hit[0] if hit else {}
        check('SV2: with every field the dashboard reads, the SV2 worker and the SV2 port',
              not [k for k in API_FIELDS['share'] if k not in line] and line.get('workername') == SV2_USER
              and str(line.get('createinet', '')).endswith(':3336') and line.get('error') == 'Valid', line)
        tip = rpc(A_RPC, 'getbestblockhash')
        check('SV2: its hash is that of the block on the chain, and its nonce that of its header (3.9.55, The Hunt)',
              line.get('hash') in (tip, bytes.fromhex(tip)[::-1].hex()) and int(line.get('nonce', '0'), 16) == rpc(A_RPC, 'getblockheader', [tip])['nonce'], (line.get('hash'), tip, line.get('nonce')))
    sp.close()
    if sv2_port:
        code, ports = http(sv2_port, 'GET', '/api/ports')
        check('SV2 API: offers the SV2 port with the engine\'s authority key', code == 200 and akey
              and ports.get('sv2') == '3336' and ports.get('sv2Pubkey') == akey, (code, ports, akey))
        def sees_sv2_worker():
            code, st = http(sv2_port, 'GET', '/api/state', key=k2)
            w = [x for x in (st or {}).get('workers', []) if (x.get('name') or '').endswith('.sv2proxy')]
            return (st, w[0]) if code == 200 and w else None
        try:
            st, w = wait(sees_sv2_worker, 150, 'the dashboard to show the SV2 worker')
        except Exception as e:
            st, w = {}, {}
            print(f'    {e}', flush=True)
        check('SV2 API: shows the SV2 worker', bool(w), [x.get('name') for x in (st or {}).get('workers', [])])
        sh_ = (st or {}).get('shares') or {}
        check('SV2 API: counts its accepted share from the share log', (sh_.get('acceptedCount') or 0) >= 1, sh_)
        def sv2_tagged():
            code, st2 = http(sv2_port, 'GET', '/api/state', key=k2)
            w2 = [x for x in (st2 or {}).get('workers', []) if (x.get('name') or '').endswith('.sv2proxy')]
            ev = (w2[0].get('shareEvents') or {}) if w2 else {}
            return ev if ev.get('protocol') == 'sv2' else None
        try:
            ev = wait(sv2_tagged, 30, 'the SV2 tag on the worker')
        except Exception as e:
            ev = None
            print(f'    {e}', flush=True)
        check('SV2 API: tags the worker as SV2, for its crew badge', bool(ev), ev)
        if pfound:
            vtip = rpc(A_RPC, 'getbestblockhash')
            def sv2_block():
                code, st3 = http(sv2_port, 'GET', '/api/state', key=k2)
                return [b for b in (st3 or {}).get('blocks') or [] if b.get('height') == height + 1] or None
            try:
                vb = wait(sv2_block, 60, 'the SV2 block on the dashboard')[0]
            except Exception as e:
                vb = {}
                print(f'    {e}', flush=True)
            vlines = [l for l in vlog().splitlines() if 'Solved and confirmed' in l or 'SV2/JD' in l]
            print(f'    the engine: {vlines[-2:]}', flush=True)
            check('SV2 API: records the SV2 block: its hash, its finder, protocol SV2',
                  vb.get('hash') == vtip and vb.get('finder') == SV2_USER and str(vb.get('protocol') or '').startswith('SV2'), vb)
finally:
    cleanup()

print(f'\n{sum(results)}/{len(results)} checks passed', flush=True)
sys.exit(0 if results and all(results) else 1)
