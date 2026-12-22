#!/usr/bin/env python3
"""Does docker-compose.yml already pin images built from this very code, for the version in
umbrel-app.yml? Prints build=false when it does (build.yml then has nothing to do) and
build=true otherwise, with the reason on stderr.

A release's images are built on its own branch, which commits their pins there:
"[CI] pin docker-compose.yml to v3.9.33 digests". They are this code's if nothing that goes
into them has changed since that commit.
"""
import os
import re
import subprocess
import sys

APP = 'danhaus93-solostrike'
IMAGES = {'api': f'{APP}/api', 'ui': f'{APP}/ui', 'stunnel': 'stunnel'}      # name: what it is built from


def git(*a):
    return subprocess.run(['git', *a], capture_output=True, text=True, check=True).stdout


def look(event):
    if event != 'push':
        return True, 'asked for'
    version = re.search(r'^version:\s*"?([^"\s]+)"?\s*$', open(f'{APP}/umbrel-app.yml', encoding='utf-8').read(), re.M)[1]
    compose = open(f'{APP}/docker-compose.yml', encoding='utf-8').read()
    for n in IMAGES:
        if not re.search(rf'^\s*image: ghcr\.io/danhaus93-ops/solostrike-{n}:v{re.escape(version)}@sha256:[0-9a-f]{{64}}\s*$', compose, re.M):
            return True, f'solostrike-{n} is not pinned at v{version}'
    pin = git('log', '-1', '--format=%H', '--fixed-strings', f'--grep=[CI] pin docker-compose.yml to v{version} digests',
              '--', f'{APP}/docker-compose.yml').strip()
    if not pin:
        return True, f'no commit pinned v{version}'
    since = git('diff', '--name-only', pin, 'HEAD', '--', *IMAGES.values()).split()
    if since:
        return True, f'{len(since)} file(s) changed since v{version} was built: {", ".join(since[:5])}'
    return False, f'v{version}: its images are built from this code, and pinned'


if __name__ == '__main__':
    build, why = look(os.environ.get('EVENT', 'push'))
    print(why, file=sys.stderr)
    print(f'build={str(build).lower()}')
