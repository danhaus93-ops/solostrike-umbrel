#!/usr/bin/env python3
"""Every test in this repository runs on GitHub. The workflow names the files one by one, and a
new one that nobody adds there never runs: 3.9.45's tests/api/test_odds.js was such a one. And
the path has to be right from the folder where that step runs.
Run: python3 tests/ci/test_all_tests_run.py
"""
import os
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


def astray(text, root=ROOT):
    """The tests a step names that are not there, seen from the folder the step runs in."""
    wrong, step = [], []
    for line in text.split('\n') + ['- end:']:
        if re.match(r'\s*- [\w-]+:', line) and step:
            body = '\n'.join(step)
            there = re.search(r'^\s*(?:working-directory:|cd)\s+(\S+)\s*$', body, flags=re.M)
            folder = root / (there.group(1).strip('"\'') if there else '.')
            for path in re.findall(r'(?<![\w./-])((?:\.\./)*tests/[\w./-]+\.(?:js|mjs|py|sh))(?![\w.])', body):
                if not os.path.exists(folder / path):
                    wrong.append(f'{path} (from {there.group(1) if there else "the top"})')
            step = []
        step.append(line)
    return wrong


lost = [f'{p.name}: {w}' for p in sorted((ROOT / '.github' / 'workflows').glob('*.yml'))
        for w in astray(re.sub(r'^\s*#.*$', '', p.read_text(encoding='utf-8'), flags=re.M))]
# the check itself: a path that forgot its ../../
assert astray('- name: x\n  working-directory: danhaus93-solostrike/api\n  run: node --test tests/ui/test_fit.mjs') != []
assert astray('- name: x\n  working-directory: danhaus93-solostrike/api\n  run: node --test ../../tests/ui/test_fit.mjs') == []
if lost:
    print('named, but not there:', *lost, sep='\n  ')
    sys.exit(1)
