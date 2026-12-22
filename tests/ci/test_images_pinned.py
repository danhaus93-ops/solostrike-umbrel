#!/usr/bin/env python3
"""scripts/images_pinned.py: is a release's new version pushed to main with its images
already built and pinned (then build.yml has nothing to do), or must they be built?
Run: python3 tests/ci/test_images_pinned.py
"""
import os
import pathlib
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
SCRIPT = ROOT / 'scripts' / 'images_pinned.py'
APP = 'danhaus93-solostrike'
bad = []


def check(name, ok, detail=''):
    print(('  ok   ' if ok else '  FAIL ') + name + ('' if ok else f'  [{detail}]'))
    if not ok:
        bad.append(name)


def main():
    with tempfile.TemporaryDirectory() as d:
        repo = pathlib.Path(d)

        def git(*a):
            subprocess.run(['git', '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', *a], cwd=repo, check=True, capture_output=True)

        def write(path, text):
            (repo / path).parent.mkdir(parents=True, exist_ok=True)
            (repo / path).write_text(text, encoding='utf-8')

        def commit(message):
            git('add', '-A')
            git('commit', '-m', message)

        def compose(version, digest='a'):
            write(f'{APP}/docker-compose.yml', 'services:\n' + ''.join(
                f'  {n}:\n    image: ghcr.io/danhaus93-ops/solostrike-{n}:v{version}@sha256:{digest * 64}\n' for n in ('api', 'ui', 'stunnel')))

        def says(event='push'):
            r = subprocess.run([sys.executable, '-I', str(SCRIPT)], cwd=repo, env={**os.environ, 'EVENT': event}, capture_output=True, text=True)
            return r.stdout.strip(), r.stderr.strip() or r.returncode

        git('init', '-q', '-b', 'main')
        write(f'{APP}/umbrel-app.yml', 'id: x\nversion: "1.0.0"\nreleaseNotes: >-\n  version 9\n')
        write(f'{APP}/api/server.js', '1')
        write(f'{APP}/ui/app.js', '1')
        write('stunnel/Dockerfile', '1')
        write('README.md', '1')
        compose('1.0.0')
        commit('1.0.0')
        commit_pin = '[CI] pin docker-compose.yml to v{} digests [skip ci]'
        compose('1.0.0', 'b')
        commit(commit_pin.format('1.0.0'))
        check('a released version: nothing to build', says()[0] == 'build=false', says())
        write(f'{APP}/umbrel-app.yml', 'id: x\nversion: "1.1.0"\n')
        write(f'{APP}/api/server.js', '2')
        commit('v1.1.0')
        check('a new version with the old images: build them', says()[0] == 'build=true', says())
        compose('1.1.0', 'c')
        commit(commit_pin.format('1.1.0'))
        check('built and pinned on its branch: nothing to build', says()[0] == 'build=false', says())
        check('  but asked for by hand, always', says('workflow_dispatch')[0] == 'build=true', says('workflow_dispatch'))
        write('README.md', '2')
        commit('words')
        check('  a change that goes into no image: still nothing', says()[0] == 'build=false', says())
        write('stunnel/Dockerfile', '2')
        commit('tls')
        check('  the code changed after they were built: build again', says()[0] == 'build=true' and 'stunnel/Dockerfile' in says()[1], says())
        compose('1.1.0', 'd')
        commit('pinned by hand, not by the build')
        check('  and pins that no build made don\'t count for it', says()[0] == 'build=true', says())
    # this repo's own files read the way the script reads them
    r = subprocess.run([sys.executable, '-I', str(SCRIPT)], cwd=ROOT, env={**os.environ, 'EVENT': 'push'}, capture_output=True, text=True)
    check("this repo's own files can be read", r.returncode == 0 and r.stdout.strip() in ('build=true', 'build=false'), r.stderr[-300:])
    print('all passed' if not bad else 'FAILED: ' + ', '.join(bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
