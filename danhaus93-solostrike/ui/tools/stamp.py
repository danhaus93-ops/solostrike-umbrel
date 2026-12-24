#!/usr/bin/env python3
"""Every painted picture the code names gets its address stamped with what the file is now
(?v= and the start of its md5), so a phone that keeps pictures fetches a changed one again.
Run it after changing a picture; tests/ui/test_miner_art.mjs checks it."""
import glob, hashlib, os, re
B = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DIRS = 'steam|ore|note|vault|roll|jade|mine|news'
def stamped(m):
    with open(os.path.join(B, 'public', m.group(1)), 'rb') as f:
        return f"/{m.group(1)}?v={hashlib.md5(f.read()).hexdigest()[:8]}"
for kind in ('js', 'jsx', 'css'):
    for f in glob.glob(os.path.join(B, 'src', '**', '*.' + kind), recursive=True):
        with open(f, encoding='utf-8') as h: s = h.read()
        t = re.sub(r"(?<=['\"`(])/((?:" + DIRS + r")/[a-z0-9-]+\.(?:webp|png|svg))(?:\?v=[0-9a-f]+)?", stamped, s)
        if t != s:
            with open(f, 'w', encoding='utf-8') as h: h.write(t)
            print('stamped', os.path.relpath(f, B))
