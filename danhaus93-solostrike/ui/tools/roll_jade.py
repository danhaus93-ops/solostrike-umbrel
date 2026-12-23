#!/usr/bin/env python3
"""The pictures of High Roller and Jade Temple, from Gavin's eight sheets of Dec 23, 16:48 (cut off their magenta by
scan/pieces/roll_jade.py, after making them four times as sharp).  roll_jade.py [name ...]"""
import os, sys
import numpy as np
from PIL import Image
C = '/home/claude/scan/pieces/'; P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public') + '/'
def save(im, to, q=86):
    im.save(P + to, 'WEBP', quality=q, alpha_quality=92, method=6); print(to, im.size, os.path.getsize(P + to) // 1024, 'KB')
def piece(look, name, to=None, w=None, h=None, q=86, square=False):
    im = Image.open(f'{C}{look}/cut/{name}.png'); k = min((w or 1e9) / im.width, (h or 1e9) / im.height, 1)
    if square: n = max(im.size); s = Image.new('RGBA', (n, n)); s.paste(im, ((n - im.width) // 2, (n - im.height) // 2)); im = s; k = (w or n) / n
    if k < 1: im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    save(im, f'{look}/{to or name}.webp', q)
JOBS = {
    # High Roller: the two machines at their full size, for Pulse's deck and the cards
    'slot': lambda: piece('roll', 'slot', q=84), 'jackpot': lambda: piece('roll', 'jackpot', q=84),
}
if __name__ == '__main__':
    for n in sys.argv[1:] or JOBS: JOBS[n]()
