#!/usr/bin/env python3
"""Every test in this repository runs on GitHub. The workflow names the files one by one, and a
new one that nobody adds there never runs: 3.9.45's tests/api/test_odds.js was such a one.
Run: python3 tests/ci/test_all_tests_run.py
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
flows = '\n'.join(re.sub(r'^\s*#.*$', '', p.read_text(encoding='utf-8'), flags=re.M) for p in sorted((ROOT / '.github' / 'workflows').glob('*.yml')))
files = sorted(p.relative_to(ROOT).as_posix() for p in (ROOT / 'tests').rglob('test_*') if p.suffix in ('.js', '.mjs', '.py', '.sh'))
missing = [f for f in files if f not in flows]
print(f'{len(files)} test files, {len(files) - len(missing)} of them in the workflows')
if len(files) < 60 or missing:
    print('not run by any workflow:', ', '.join(missing) or f'only {len(files)} files found')
    sys.exit(1)
