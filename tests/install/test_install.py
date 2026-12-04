#!/usr/bin/env python3
"""Install the app the way umbrelOS 2.0 does, from its compose file, against
real Bitcoin Core, and report what each container does.

umbrelOS 2.0 (legacy-compat app-script):
  - copies the app folder to its data dir
  - runs `yq 'del(.services.app_proxy)' docker-compose.yml` into a runtime file
  - `docker compose --file docker-compose.common.yml --file <runtime> pull`
  - `docker compose ... up --detach --build`; a non-zero exit fails the install

Usage: test_install.py --core-bin DIR --app-dir DIR --project NAME [--app-dir ... --project ...]
       (each app dir is installed in turn, after the previous one is removed)
"""
import argparse, base64, hashlib, hmac, json, os, secrets, shutil, subprocess, sys, tempfile, time
import urllib.error, urllib.request

ap = argparse.ArgumentParser()
ap.add_argument('--core-bin', required=True)
ap.add_argument('--app', action='append', required=True, help='PROJECT=APP_DIR (repeatable)')
args = ap.parse_args()

results = []
def check(name, cond, detail=''):
    results.append(bool(cond))
    print(('  ok   ' if cond else '  FAIL ') + name + ('' if cond or detail == '' else '  -> ' + str(detail)[:3000]), flush=True)

def sh(*cmd, check=True, timeout=900, env=None, cwd=None):
    r = subprocess.run(list(cmd), capture_output=True, text=True, timeout=timeout, env=env, cwd=cwd)
    if check and r.returncode != 0:
        raise RuntimeError(f'{" ".join(cmd[:8])}... exited {r.returncode}: {r.stdout[-1500:]} {r.stderr[-1500:]}')
    return r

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

# ---- umbrel_main_network, with the host (Bitcoin Core) at its gateway -------------
NET, GW = 'umbrel_main_network', '10.21.0.1'
sh('docker', 'network', 'rm', NET, check=False)
sh('docker', 'network', 'create', '--subnet', '10.21.0.0/16', '--gateway', GW, NET)

# ---- Bitcoin Core, mainnet rules, genesis only, one peer ----------------------------
RPC_USER, RPC_PASS = 'umbrel', secrets.token_hex(32)
salt = secrets.token_hex(16)
RPCAUTH = f'{RPC_USER}:{salt}${hmac.new(salt.encode(), RPC_PASS.encode(), hashlib.sha256).hexdigest()}'
A_RPC, A_ZMQ, A_P2P, B_RPC = 8332, 28332, 39333, 39335
COMMON = ['-chain=main', '-server=1', '-dnsseed=0', '-fixedseeds=0', '-discover=0', '-listenonion=0',
          f'-rpcauth={RPCAUTH}', '-printtoconsole=0', '-minimumchainwork=0', '-maxtipage=2000000000', '-dbcache=64']
work = tempfile.mkdtemp(prefix='install-test-')
procs = []
def core(name, extra):
    d = os.path.join(work, name); os.makedirs(d)
    procs.append(subprocess.Popen([os.path.join(args.core_bin, 'bitcoind'), f'-datadir={d}', *COMMON, *extra],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT))
def rpc(port, method, params=None):
    req = urllib.request.Request(f'http://127.0.0.1:{port}/', data=json.dumps(
        {'jsonrpc': '1.0', 'id': 1, 'method': method, 'params': params or []}).encode(), headers={
        'Authorization': 'Basic ' + base64.b64encode(f'{RPC_USER}:{RPC_PASS}'.encode()).decode()})
    with urllib.request.urlopen(req, timeout=30) as r:
        out = json.loads(r.read())
    if out.get('error'):
        raise RuntimeError(out['error'])
    return out['result']

core('a', ['-listen=1', f'-bind=127.0.0.1:{A_P2P}', '-connect=0', '-rpcbind=0.0.0.0', '-rpcallowip=0.0.0.0/0',
           f'-rpcport={A_RPC}', f'-zmqpubhashblock=tcp://0.0.0.0:{A_ZMQ}'])
core('b', ['-listen=0', f'-connect=127.0.0.1:{A_P2P}', '-rpcbind=127.0.0.1', '-rpcallowip=127.0.0.1', f'-rpcport={B_RPC}'])
wait(lambda: rpc(A_RPC, 'getconnectioncount') >= 1, 180, 'Bitcoin Core with a peer')
wait(lambda: not rpc(A_RPC, 'getblockchaininfo')['initialblockdownload'], 60, 'Core out of IBD')
print('Bitcoin Core ready on', GW, flush=True)

common = os.path.join(work, 'docker-compose.common.yml')
open(common, 'w').write(f'networks:\n  default:\n    name: {NET}\n    external: true\n')

def install(project, src):
    print(f'\n=== install {project} from {src}', flush=True)
    data = os.path.join(work, 'app-data', project)
    shutil.copytree(src, data, ignore=shutil.ignore_patterns('.gitkeep', 'api', 'ui'))
    env = dict(os.environ, APP_DATA_DIR=data, APP_BITCOIN_NODE_IP=GW, APP_BITCOIN_RPC_PORT=str(A_RPC),
               APP_BITCOIN_RPC_USER=RPC_USER, APP_BITCOIN_RPC_PASS=RPC_PASS,
               APP_BITCOIN_ZMQ_HASHBLOCK_PORT=str(A_ZMQ), APP_BITCOIN_DATA_DIR=os.path.join(work, 'a'),
               APP_PASSWORD=secrets.token_hex(32), APP_SEED=secrets.token_hex(32), DEVICE_DOMAIN_NAME='umbrel.local')
    runtime = os.path.join(data, 'docker-compose.umbreld.yml')
    r = sh('yq', 'del(.services.app_proxy)', os.path.join(data, 'docker-compose.yml'), check=False)
    check(f'{project}: yq re-emits the compose (umbrelOS 2.0)', r.returncode == 0, r.stderr)
    open(runtime, 'w').write(r.stdout)
    base = ['docker', 'compose', '--project-name', project, '--file', common, '--file', runtime]
    cfg = sh(*base, 'config', check=False, env=env)
    check(f'{project}: compose config is valid', cfg.returncode == 0, cfg.stderr)
    # the init script as Docker will run it, after yq
    init = sh(*base, 'config', '--format', 'json', check=False, env=env)
    if init.returncode == 0:
        svc = json.loads(init.stdout)['services'].get('init-permissions', {})
        cmd = svc.get('command') or []
        print('    init-permissions script after yq (first 12 lines):\n      ' +
              '\n      '.join((cmd[-1] if cmd else '').splitlines()[:12]), flush=True)
    pull = sh(*base, 'pull', check=False, env=env, timeout=900)
    check(f'{project}: images pull', pull.returncode == 0, pull.stderr[-1500:])
    up = sh(*base, 'up', '--detach', '--build', check=False, env=env, timeout=600)
    check(f'{project}: docker compose up succeeds (what the install needs)', up.returncode == 0,
          (up.stdout + up.stderr)[-2500:])
    ps = sh(*base, 'ps', '-a', '--format', '{{.Service}}\t{{.State}}\t{{.Status}}', check=False, env=env)
    print('    containers:\n      ' + '\n      '.join(ps.stdout.splitlines()), flush=True)
    for line in ps.stdout.splitlines():
        svc = line.split('\t')[0]
        logs = sh(*base, 'logs', '--no-log-prefix', '--tail', '25', svc, check=False, env=env)
        print(f'    ---- {svc} ----\n      ' + '\n      '.join((logs.stdout + logs.stderr).splitlines()[-25:]), flush=True)
    sh(*base, 'down', '--remove-orphans', '--volumes', check=False, env=env, timeout=300)
    sudo('rm', '-rf', data, check=False)

try:
    for spec in args.app:
        project, src = spec.split('=', 1)
        install(project, src)
finally:
    for p in procs:
        p.terminate()

print(f'\n{sum(results)}/{len(results)} checks passed', flush=True)
sys.exit(0 if results and all(results) else 1)
