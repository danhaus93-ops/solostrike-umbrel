#!/usr/bin/env python3
"""The janitor (share-log cleanup) exactly as the compose file runs it, against
a fake ckpool log folder with backdated files: in the image the compose pins
(--mode docker, what CI runs) or this machine's BusyBox (--mode busybox).

Each pass (3.9.5) must:
  - delete .workinfo files older than WORKINFO_MINUTES
  - delete any file in a block folder older than KEEP_HOURS
  - remove a block folder only when it is empty, untouched for 2 hours and
    not the newest one (ckpool makes a block's folder once, when the block
    starts, so the current one must never go)
  - empty ckpool.log once it passes LOG_MAX_MB
  - never touch pool/, users/ or anything not named like a block height

Usage: test_janitor.py [--mode docker|busybox] [--compose FILE]
"""
import argparse, json, os, shutil, signal, subprocess, sys, tempfile, time

HERE = os.path.dirname(os.path.abspath(__file__))
ap = argparse.ArgumentParser()
ap.add_argument('--compose', default=os.path.join(HERE, '..', '..', 'danhaus93-solostrike', 'docker-compose.yml'))
ap.add_argument('--mode', choices=['docker', 'busybox'], default='docker')
args = ap.parse_args()

results = []
def check(name, cond, detail=''):
    results.append(bool(cond))
    print(('  ok   ' if cond else '  FAIL ') + name + ('' if cond or detail == '' else '  -> ' + str(detail)[:2000]), flush=True)

def load_janitor(path):
    try:
        import yaml
        with open(path) as f:
            return yaml.safe_load(f)['services']['janitor']
    except ImportError:
        out = subprocess.run(['yq', '-o=json', '.services.janitor', path],
                             capture_output=True, text=True, check=True).stdout
        return json.loads(out)

svc = load_janitor(args.compose)
cmd = svc['command']
check('the janitor runs a shell script', cmd[:2] == ['sh', '-c'] and len(cmd) == 3, cmd[:2])
raw = cmd[2]
# compose turns $$ into $; a lone $ would be compose interpolation instead
check('the script uses only $$, so compose leaves it alone', '$' not in raw.replace('$$', ''))
script = raw.replace('$$', '$')
env = dict(e.split('=', 1) for e in svc['environment'])
check('settings: 24 hours of share logs, 15 minutes of workinfo, ckpool.log up to 50 MB',
      env == {'KEEP_HOURS': '24', 'WORKINFO_MINUTES': '15', 'LOG_MAX_MB': '50'}, env)
env['LOG_MAX_MB'] = '1'  # so a 1.5 MB file tests the cap

M, H, D = 60, 3600, 86400
root = tempfile.mkdtemp(prefix='janitor-')
L = os.path.join(root, 'logs')
os.makedirs(L)
BLOCK_OLD, EMPTY_OLD, EMPTY_RECENT, MIXED, NEWEST = '000f0000', '000f0001', '000f0002', '000f0003', '000f0004'

def p(*rel):
    return os.path.join(L, *rel)

def backdate(path, age):
    t = time.time() - age
    os.utime(path, (t, t))

def put(rel, age, size=200):
    path = p(rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(b'x' * size)
    backdate(path, age)

def folder(rel, age):
    os.makedirs(p(rel), exist_ok=True)
    backdate(p(rel), age)  # after its files: adding a file changes a folder's date

put('ckpool.log', 1 * M, size=1536 * 1024)
put('pool/pool.status', 9 * D)
put('users/bc1qexample', 9 * D)
put('notablock/0000000000000009.sharelog', 3 * D)
folder('notablock', 3 * H)
put(f'{BLOCK_OLD}/0000000000000001.sharelog', 3 * D)
put(f'{BLOCK_OLD}/0000000000000001.workinfo', 3 * D)
folder(BLOCK_OLD, 3 * D)
folder(EMPTY_OLD, 3 * H)
folder(EMPTY_RECENT, 30 * M)
put(f'{MIXED}/old.sharelog', 30 * H)
put(f'{MIXED}/young.sharelog', 2 * H)
put(f'{MIXED}/stale.workinfo', 20 * M)
put(f'{MIXED}/fresh.workinfo', 5 * M)
folder(MIXED, 2 * M)
folder(NEWEST, 5 * H)

bindir = None
if args.mode == 'busybox':
    bb = shutil.which('busybox')
    if not bb:
        sys.exit('busybox not found')
    bindir = tempfile.mkdtemp(prefix='bb-')
    for applet in ('sh', 'find', 'sort', 'tail', 'wc', 'rm', 'rmdir', 'stat', 'sleep'):
        os.symlink(bb, os.path.join(bindir, applet))
    local = script.replace('L=/var/log/ckpool\n', f'L={L}\n', 1)
    check('the script names /var/log/ckpool, the folder the compose mounts', local != script)
    script_run = local
else:
    os.chmod(root, 0o755)

def run_pass(label, done):
    """Start the janitor, wait for done() (one pass is milliseconds), stop it the
    way docker does (SIGTERM), return (exit code, output)."""
    if args.mode == 'busybox':
        proc = subprocess.Popen([os.path.join(bindir, 'sh'), '-c', script_run],
                                env={**env, 'PATH': bindir}, stdout=subprocess.PIPE,
                                stderr=subprocess.STDOUT, text=True, start_new_session=True)
        t0 = time.time()
        while not done() and time.time() - t0 < 20 and proc.poll() is None:
            time.sleep(0.2)
        time.sleep(0.5)
        try:
            os.killpg(proc.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        out, _ = proc.communicate(timeout=15)
        return proc.returncode, out
    name = f'janitor-test-{os.getpid()}-{label}'
    run = ['docker', 'run', '-d', '--name', name, '--user', f'{os.getuid()}:{os.getgid()}',
           '-v', f'{L}:/var/log/ckpool']
    for k, v in env.items():
        run += ['-e', f'{k}={v}']
    subprocess.run(run + [svc['image'], 'sh', '-c', script], check=True, capture_output=True, text=True)
    t0 = time.time()
    while not done() and time.time() - t0 < 120:
        time.sleep(0.5)
    time.sleep(1)
    subprocess.run(['docker', 'stop', '-t', '10', name], capture_output=True)
    code = subprocess.run(['docker', 'inspect', '-f', '{{.State.ExitCode}}', name],
                          capture_output=True, text=True).stdout.strip()
    out = subprocess.run(['docker', 'logs', name], capture_output=True, text=True)
    subprocess.run(['docker', 'rm', '-f', name], capture_output=True)
    return int(code or -1), out.stdout + out.stderr

ex = os.path.exists
try:
    print(f'Pass 1 ({args.mode})', flush=True)
    code, out = run_pass('1', lambda: ex(p('ckpool.log')) and os.path.getsize(p('ckpool.log')) == 0)
    print('    ' + out.strip().replace('\n', '\n    '))
    check('stops cleanly on SIGTERM (exit 0)', code == 0, code)
    check('says what it keeps', '[janitor] keeping 24 hours of share logs, 15 minutes of workinfo files, ckpool.log up to 1 MB' in out, out)
    check('counts the 2 old workinfo files', 'removed 2 workinfo files older than 15 minutes' in out, out)
    check('counts the 2 share logs older than a day', 'removed 2 share log files older than 24 hours' in out, out)
    check('counts the 1 folder it removed', 'removed 1 empty block folders' in out, out)
    check('empties ckpool.log past the cap', 'ckpool.log passed 1 MB, emptied it' in out and os.path.getsize(p('ckpool.log')) == 0, out)
    check('a 3-day-old block folder loses its files', not ex(p(BLOCK_OLD, '0000000000000001.sharelog')) and not ex(p(BLOCK_OLD, '0000000000000001.workinfo')))
    check('...but stays this pass (emptying it just changed its date)', ex(p(BLOCK_OLD)))
    check('an empty folder untouched 3 hours goes', not ex(p(EMPTY_OLD)))
    check('an empty folder touched 30 minutes ago stays', ex(p(EMPTY_RECENT)))
    check('a 30-hour-old share log goes', not ex(p(MIXED, 'old.sharelog')))
    check('a 2-hour-old share log stays', ex(p(MIXED, 'young.sharelog')))
    check('a 20-minute-old workinfo file goes', not ex(p(MIXED, 'stale.workinfo')))
    check('a 5-minute-old workinfo file stays', ex(p(MIXED, 'fresh.workinfo')))
    check('the newest block folder stays even when empty and 5 hours old', ex(p(NEWEST)))
    check('pool/ and users/ are never touched', ex(p('pool', 'pool.status')) and ex(p('users', 'bc1qexample')))
    check('a folder not named like a block height is never touched',
          ex(p('notablock', '0000000000000009.sharelog')))

    print(f'Pass 2 ({args.mode}): the emptied 3-day-old folder, now untouched for 3 hours', flush=True)
    backdate(p(BLOCK_OLD), 3 * H)
    code, out = run_pass('2', lambda: not ex(p(BLOCK_OLD)))
    print('    ' + out.strip().replace('\n', '\n    '))
    check('stops cleanly on SIGTERM (exit 0)', code == 0, code)
    check('the emptied folder goes once untouched 2 hours', not ex(p(BLOCK_OLD)) and 'removed 1 empty block folders' in out, out)
    check('nothing else is deleted', 'workinfo files older' not in out and 'share log files older' not in out, out)
    check('the newest block folder still stays', ex(p(NEWEST)))
    check('the young share log and fresh workinfo file still stay',
          ex(p(MIXED, 'young.sharelog')) and ex(p(MIXED, 'fresh.workinfo')))
finally:
    shutil.rmtree(root, ignore_errors=True)
    if bindir:
        shutil.rmtree(bindir, ignore_errors=True)

failed = results.count(False)
print(f'\n{len(results) - failed}/{len(results)} passed')
sys.exit(1 if failed else 0)
