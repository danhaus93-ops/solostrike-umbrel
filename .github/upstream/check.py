#!/usr/bin/env python3
"""Is there a newer version of something the apps are built from?

  check.py look   --out found.json            compare every entry of watch.json with its project (no account needed;
                                              with GH_TOKEN it also knows which versions already have an issue)
  check.py edit   ID VERSION COMMIT [TAG]     put that version into the files, as watch.json says, for a test build
  check.py try    ID --found found.json --out DIR   a branch with that version in it, and our own tests run on it
  check.py fit    SOURCE PATCH...  [--out F]  do our changes still go onto that version of the project's source?
  check.py report found.json [--tried DIR]    one GitHub issue per new version, assigned to the owner (needs GH_TOKEN)

watch.json, next to this file, lists what is watched: where the project lives, where our own pin is, and which
folders of it count. Nothing here changes an app: the result is an issue that says what is new, what changed and
whether it was built and tested with our own changes on top. A release is made by a person.
"""
import argparse, json, os, re, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
MOST = 60                                                   # the most changes listed in an issue


def git(*args, cwd=None, check=True, timeout=300):
    p = subprocess.run(['git', *args], cwd=cwd, capture_output=True, text=True, errors='replace', timeout=timeout,
                       env={**os.environ, 'GIT_TERMINAL_PROMPT': '0'})
    if check and p.returncode:
        raise RuntimeError(f"git {' '.join(args[:3])}: {p.stderr.strip()[-300:]}")
    return p.stdout.strip() if check or not p.returncode else ''


def number(version):
    """'11.4.14' -> (11, 4, 14), so 11.4.14 comes after 11.4.9."""
    return tuple(int(x) for x in re.findall(r'\d+', version))


def pinned(entry, root=ROOT):
    """What we use now: the version or commit in our own file. An error if the file no longer says it."""
    path = os.path.join(root, entry['have']['file'])
    m = re.search(entry['have']['regex'], open(path, encoding='utf-8').read())
    if not m:
        raise RuntimeError(f"{entry['have']['file']} no longer says which {entry['name']} it uses")
    return m.group(1)


def tags(url, pattern):
    """The project's releases that match: {version: commit}. An annotated tag's own commit is the '^{}' line."""
    out = {}
    for line in git('ls-remote', '--tags', url).splitlines():
        commit, ref = line.split('\t'); name = ref[len('refs/tags/'):]; peeled = name.endswith('^{}'); name = name[:-3] if peeled else name
        m = re.fullmatch(pattern, name)
        if m and (peeled or m.group(1) not in out):
            out[m.group(1)] = (name, commit)
    return out


def registry(image, path, accept='application/json'):
    """One question to a public image registry (Docker Hub, GitHub's), without an account: (answer, headers)."""
    host, name = image.split('/', 1); api = 'registry-1.docker.io' if host == 'docker.io' else host; token = None
    for _ in range(2):
        r = urllib.request.Request(path if path.startswith('https') else f'https://{api}/v2/{name}/{path}', headers={'Accept': accept, 'User-Agent': 'upstream-check', **({'Authorization': f'Bearer {token}'} if token else {})})
        try:
            with urllib.request.urlopen(r, timeout=60) as a:
                return a.read().decode(), a.headers
        except urllib.error.HTTPError as x:
            ask = dict(re.findall(r'(\w+)="([^"]*)"', x.headers.get('WWW-Authenticate', '')))
            if x.code != 401 or token or not ask.get('realm', '').startswith('https://'):
                raise RuntimeError(f'{image}: the registry answered {x.code}')
            q = urllib.parse.urlencode({'service': ask.get('service', ''), 'scope': f'repository:{name}:pull'})
            token = json.load(urllib.request.urlopen(f"{ask['realm']}?{q}", timeout=60)); token = token.get('token') or token.get('access_token')
    raise RuntimeError(f'{image}: no answer')


def image_tags(image, pattern):
    """The versions an image is there in: {version: tag}."""
    out, path = {}, 'tags/list?n=1000'
    for _ in range(40):
        text, headers = registry(image, path)
        for t in json.loads(text).get('tags') or []:
            m = re.fullmatch(pattern, t)
            if m and len(t) >= len(out.get(m.group(1), ('',))[0]):
                out[m.group(1)] = (t, None)
        more = re.search(r'<([^>]+)>;\s*rel="?next', headers.get('Link', ''))
        if not more:
            break
        host = image.split('/', 1)[0]; path = urllib.parse.urljoin(f"https://{'registry-1.docker.io' if host == 'docker.io' else host}/", more.group(1))
    return out


def image_digest(image, tag):
    """The exact build a tag means now, for every processor (sha256 of the index)."""
    _, headers = registry(image, f'manifests/{tag}', 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json')
    d = headers.get('Docker-Content-Digest', '')
    if not re.fullmatch(r'sha256:[0-9a-f]{64}', d):
        raise RuntimeError(f'{image}:{tag} has no digest')
    return d


def changes(url, old, new, paths):
    """The changes between two points of the project: (how many, their first lines, files changed), newest first.
    paths: only what touches these folders counts."""
    with tempfile.TemporaryDirectory(prefix='upstream-') as d:
        git('clone', '-q', '--bare', '--filter=blob:none', url, d, timeout=900)
        for c in (old, new):
            if not git('rev-parse', '-q', '--verify', f'{c}^{{commit}}', cwd=d, check=False):
                git('fetch', '-q', 'origin', c, cwd=d, check=False)
        o, n = (git('rev-parse', f'{c}^{{commit}}', cwd=d) for c in (old, new))
        if subprocess.run(['git', 'merge-base', '--is-ancestor', n, o], cwd=d).returncode == 0:
            return 0, [], []                                 # ours already has it
        where = ['--', *paths] if paths else []
        log = git('log', '--no-merges', '--format=%h%x09%cs%x09%s', f'{o}..{n}', *where, cwd=d).splitlines()
        files = git('diff', '--name-only', o, n, *where, cwd=d).splitlines()
        return len(log), [dict(zip(('commit', 'date', 'title'), x.split('\t', 2))) for x in log[:MOST]], files


def look(watch, root=ROOT, say=print):
    """Every entry with something newer than ours. One that can't be read is an entry with an error, not a stop."""
    found = []
    for e in watch:
        r = {'id': e['id'], 'name': e['name'], 'used_by': e['used_by']}
        try:
            have = pinned(e, root); r['have'] = have
            if e.get('tags'):
                all_ = image_tags(e['image'], e['tags']) if e.get('image') else tags(e['git'], e['tags'])
                if not all_:
                    raise RuntimeError(f"no release of {e['name']} matches {e['tags']}")
                newest = max(all_, key=number); name, commit = all_[newest]
                is_commit = bool(re.fullmatch(r'[0-9a-f]{7,40}', have))
                if not is_commit and number(newest) <= number(have):
                    say(f"  {e['name']}: {have} is the newest"); continue
                old = have if is_commit else (all_.get(have) or all_.get(have + '.0') or (None, None))[1]
            else:
                line = git('ls-remote', e['git'], f"refs/heads/{e['branch']}")
                if not line:
                    raise RuntimeError(f"{e['name']} has no branch {e['branch']}")
                commit = line.split()[0]; newest = commit[:7]; name = newest; old = have
                if commit.startswith(have):
                    say(f"  {e['name']}: {have[:7]} is the newest"); continue
            r.update(version=newest, tag=name, commit=commit)
            r['count'], r['changes'], files = changes(e['git'], old, commit, e.get('paths')) if old and commit else (None, [], [])
            if r['count'] == 0:
                say(f"  {e['name']}: nothing new that counts ({newest})"); continue
            r['files'] = len(files); r['news'] = e['news'].format(tag=name, version=newest, old=have, commit=commit) if e.get('news') else None
            r['try'] = e.get('try', ''); r['tests'] = e.get('tests', []); r['note'] = e.get('note', '')
            say(f"  {e['name']}: {newest} is out, we use {have[:12]}" + (f" ({r['count']} changes)" if r['count'] else ''))
        except Exception as x:
            r['error'] = str(x)[:300]; say(f"  {e['name']}: could not check: {r['error']}")
        found.append(r)
    return found


def edit(watch, id_, version, commit, tag='', root=ROOT):
    """Put a version into our files, for a test build."""
    e = next(x for x in watch if x['id'] == id_); digest = image_digest(e['image'], tag) if e.get('image') else ''
    for step in e['edit']:
        path = os.path.join(root, step['file']); s = open(path, encoding='utf-8').read()
        value = step.get('to', '').format(version=version, commit=commit, tag=tag, digest=digest)
        if step.get('sum'):                                  # a release's own list of checksums
            url = step['sum']['url'].format(version=version); want = step['sum']['file'].format(version=version)
            text = urllib.request.urlopen(url, timeout=60).read().decode()
            value = next(l.split()[0] for l in text.splitlines() if l.split()[-1:] and l.split()[-1].lstrip('*') == want)
            assert re.fullmatch(r'[0-9a-f]{64}', value), f'no checksum for {want}'
        s, n = re.subn(step['regex'], lambda m: m.group(0).replace(m.group(1), value), s)
        if not n:
            raise SystemExit(f"{step['file']}: nothing matches {step['regex']}")
        open(path, 'w', encoding='utf-8').write(s); print(f"{step['file']}: {value[:60]} ({n}x)")


def fit(source, patches):
    """Our changes, one after the other, on a version of the project: [(name, what happened)]. One that doesn't go
    on is left out and the next is tried, so the list says everything that needs work, not only the first."""
    out, ok = [], True
    run = lambda *a: subprocess.run(['git', *a], cwd=source, capture_output=True, text=True, errors='replace')
    for p in patches:
        name = os.path.basename(p)[:-len('.patch')]; p = os.path.abspath(p)
        if run('apply', '--index', p).returncode == 0:
            out.append((name, 'goes on as it is'))
        elif run('apply', '-R', '--check', p).returncode == 0:
            out.append((name, 'is in it already, so ours can go'))
        else:
            r = run('apply', '--index', '-3', p); clash = run('diff', '--name-only', '--diff-filter=U').stdout.split()
            if r.returncode == 0 and not clash and run('diff', '--cached', '--quiet').returncode == 0:
                out.append((name, 'is in it already, so ours can go'))
            elif r.returncode == 0 and not clash:
                out.append((name, 'goes on once its place is updated')); ok = False
            else:
                where = sorted(set(re.findall(r'patch failed: (\S+?):\d+', r.stderr)) | set(clash))
                out.append((name, 'needs rework' + (f" in {', '.join(where[:3])}" if where else ''))); ok = False
                run('reset', '-q', '--hard', 'HEAD'); continue
        run('-c', 'user.name=check', '-c', 'user.email=check@localhost', 'commit', '-q', '--allow-empty', '-m', name)
    return out, ok


# ── trying a version in the app ─────────────────────────────────────────────
def trial(r, watch, gh, out, root=ROOT, say=print, wait=100 * 60, pause=30):
    """The new version on a branch of its own, with our whole test on it. The branch is there to make the release from."""
    e = next(x for x in watch if x['id'] == r['id']); branch = f"upstream/{r['id']}-{r['version']}"; lines, good = [], True
    git('checkout', '-q', '-B', branch, cwd=root)
    edit(watch, r['id'], r['version'], r.get('commit') or '', r.get('tag') or '', root)
    git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '-qam', f"{r['name']} {r['version']}, to try it", cwd=root)
    git('push', '-q', '-f', 'origin', f'HEAD:refs/heads/{branch}', cwd=root)
    head = git('rev-parse', 'HEAD', cwd=root); ref = urllib.parse.quote(branch, safe='')
    for w in e.get('tests', []):
        gh('POST', f'/actions/workflows/{w}/dispatches', {'ref': branch})
    end = time.time() + wait
    for w in e.get('tests', []):
        run = None
        while time.time() < end:
            runs = [x for x in gh('GET', f'/actions/workflows/{w}/runs?branch={ref}&event=workflow_dispatch&per_page=10')['workflow_runs'] if x['head_sha'] == head]
            run = runs[0] if runs else None
            if run and run['status'] == 'completed':
                break
            time.sleep(pause)
        if not run or run['status'] != 'completed':
            lines.append(f"- {w}: not finished after {wait // 60} minutes"); good = False; continue
        jobs = gh('GET', f"/actions/runs/{run['id']}/jobs?per_page=100")['jobs']; bad = [j['name'] for j in jobs if j['conclusion'] not in ('success', 'skipped')]
        n = len([j for j in jobs if j['conclusion'] != 'skipped'])
        if bad or run['conclusion'] != 'success':
            lines.append(f"- [{run['name']}]({run['html_url']}): {len(bad)} of {n} failed ({', '.join(plain(b) for b in bad[:5])})"); good = False
        else:
            lines.append(f"- [{run['name']}]({run['html_url']}): all {n} passed")
        say('  ' + lines[-1])
    text = ('It is built and tested on the branch' if lines and good else 'Something needs work. It is on the branch' if lines else 'It is on the branch, not tested') + f" `{branch}`.\n\n" + '\n'.join(lines)
    os.makedirs(os.path.join(out, r['id']), exist_ok=True)
    with open(os.path.join(out, r['id'], 'result.json'), 'w') as f:
        json.dump({'ok': good and bool(lines), 'text': text}, f, indent=1)
    return good


# ── the issue ───────────────────────────────────────────────────────────────
class GitHub:
    def __init__(self, repo, token):
        self.repo, self.token = repo, token

    def __call__(self, method, path, body=None):
        r = urllib.request.Request(f'https://api.github.com/repos/{self.repo}{path}', json.dumps(body).encode() if body is not None else None,
                                   {'Authorization': f'Bearer {self.token}', 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'upstream-check'}, method=method)
        with urllib.request.urlopen(r, timeout=60) as a:
            text = a.read().decode(); return json.loads(text) if text else None


def plain(s, most=160):
    """Somebody else's words in our issue: one line, no links, mentions, HTML or markup of its own."""
    s = re.sub(r'\s+', ' ', str(s)).strip()[:most]
    return re.sub(r'([\\`*_{}\[\]<>#|~!])', r'\\\1', s).replace('@', '@\u200b').replace('://', ':\u200b//')


def title(r):
    return f"{r['name']} {r['version']} is out ({r['used_by']})"


def body(r, tried=None):
    old = r['have'][:7] if re.fullmatch(r'[0-9a-f]{12,40}', r['have']) else r['have']
    lines = [f"**{r['name']} {r['version']}** is out. In use now: {old}" + (f", {r['count']} changes behind" if r.get('count') else '') + f". It is part of: {r['used_by']}.", '']
    if tried:
        lines += ['### Tried with our own changes on top', '', tried['text'].strip(), '']
        if tried.get('url'):
            lines += [f"[The test run]({tried['url']})", '']
    if r.get('note'):
        lines += [r['note'], '']
    if r.get('news'):
        lines += [f"[What's new, from the project itself]({r['news']})", '']
    if r.get('changes'):
        lines += ['<details><summary>The changes</summary>', '']
        lines += [f"- {c['date']} {plain(c['title'])}" for c in r['changes']]
        if r['count'] > len(r['changes']):
            lines += [f"- and {r['count'] - len(r['changes'])} older ones"]
        lines += ['', '</details>', '']
    lines += ['Nothing has been released. The app changes only when a new version of it is made.', '', f"<!-- upstream:{r['id']}:{r['version']} -->"]
    return '\n'.join(lines)


def issues(gh):
    """Our own open issues: {id: (number, version)}. Anybody can open one with our mark in it, so only the bot's count."""
    out = {}
    for i in gh('GET', '/issues?state=open&per_page=100') or []:
        m = re.search(r'<!-- upstream:([\w.-]+):(\S+) -->', i.get('body') or '')
        if m and 'pull_request' not in i and (i.get('user') or {}).get('login') == 'github-actions[bot]':
            out[m.group(1)] = (i['number'], m.group(2))
    return out


def report(found, watch, gh, owner, tried=lambda r: None, say=print):
    """One open issue per project: made for a new version, rewritten when a newer one comes, closed when we use it."""
    is_open = issues(gh)
    behind = {r['id']: r for r in found}
    for r in found:
        if r.get('error'):
            continue
        t = tried(r)
        if r['id'] not in is_open:
            n = gh('POST', '/issues', {'title': title(r), 'body': body(r, t), 'assignees': [owner]})['number']; say(f"  issue {n}: {title(r)}")
        elif is_open[r['id']][1] != r['version']:
            n = is_open[r['id']][0]
            gh('PATCH', f'/issues/{n}', {'title': title(r), 'body': body(r, t)})
            gh('POST', f'/issues/{n}/comments', {'body': f"{r['name']} {r['version']} is out now. The text above is about it."}); say(f"  issue {n}: now {r['version']}")
        else:
            say(f"  issue {is_open[r['id']][0]}: still {r['version']}")
    for id_, (n, version) in is_open.items():
        if id_ not in behind and any(e['id'] == id_ for e in watch):
            gh('POST', f'/issues/{n}/comments', {'body': 'The app uses it now.'}); gh('PATCH', f'/issues/{n}', {'state': 'closed'}); say(f'  issue {n}: closed, in use')
    return is_open


def main():
    ap = argparse.ArgumentParser(); sub = ap.add_subparsers(dest='do', required=True)
    a = sub.add_parser('look'); a.add_argument('--out'); a.add_argument('--only', default='')
    a = sub.add_parser('edit'); a.add_argument('id'); a.add_argument('version'); a.add_argument('commit'); a.add_argument('tag', nargs='?', default='')
    a = sub.add_parser('try'); a.add_argument('id'); a.add_argument('--found', required=True); a.add_argument('--out', required=True)
    a = sub.add_parser('fit'); a.add_argument('source'); a.add_argument('patches', nargs='+'); a.add_argument('--out')
    a = sub.add_parser('report'); a.add_argument('found'); a.add_argument('--tried')
    args = ap.parse_args(); watch = json.load(open(os.path.join(HERE, 'watch.json'), encoding='utf-8')) if args.do != 'fit' else []
    repo, token = os.environ.get('GITHUB_REPOSITORY', ''), os.environ.get('GH_TOKEN', '')
    if args.do == 'fit':
        rows, ok = fit(args.source, args.patches)
        for name, what in rows:
            print(f'  {name}: {what}')
        if args.out:
            json.dump({'ok': ok, 'rows': rows}, open(args.out, 'w'))
        return
    if args.do == 'look':
        only = [x for x in args.only.split(',') if x]
        found = look([e for e in watch if not only or e['id'] in only])
        known = issues(GitHub(repo, token)) if repo and token else {}
        for r in found:
            r['known'] = known.get(r['id'], (0, None))[1] == r.get('version', '')
        if args.out:
            json.dump(found, open(args.out, 'w'), indent=1)
        errors = [r for r in found if r.get('error')]
        for r in errors:
            print(f"::warning::{r['name']}: {r['error']}")
        # a project that moved, or a pin that is written differently now, must not go unnoticed
        sys.exit(1 if errors and len(errors) == len(watch) else 0)
    if args.do == 'edit':
        return edit(watch, args.id, args.version, args.commit, args.tag)
    if args.do == 'try':
        return trial(next(r for r in json.load(open(args.found)) if r['id'] == args.id), watch, GitHub(repo, token), args.out)
    def tried(r):
        f = os.path.join(args.tried or '', r['id'], 'result.json')
        return json.load(open(f)) if args.tried and os.path.exists(f) else None
    report(json.load(open(args.found)), watch, GitHub(repo, token), repo.split('/')[0], tried)


if __name__ == '__main__':
    main()
