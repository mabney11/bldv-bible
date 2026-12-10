#!/usr/bin/env python3
"""Check slice outputs:  python3 check.py out/s0001.txt [...]   (no args = every out/*.txt)

ERROR: a verse missing or extra, or a line whose words are not the sheet's HE words.
NOTE:  quotes still open at the end of the slice (fine when the speech goes on into the next slice).
"""
import json, os, sys, glob
from common import *

def read_out(path):
    rows = []
    for i, l in enumerate(open(path, encoding='utf-8').read().splitlines(), 1):
        s = l.strip()
        if not s or s.startswith('#'): continue
        m = LINE.match(s)
        if not m: raise ValueError(f'line {i}: not "CODE ch:v | …"')
        rows.append((f"{m.group(2)}:{m.group(3)}", m.group(4)))
    return rows

def check(path):
    sid = os.path.basename(path)[:-4]
    W = json.load(open(os.path.join(HERE, 'slices', f'{sid}.words.json'), encoding='utf-8'))['verses']
    errs, depth = [], []
    try: rows = read_out(path)
    except ValueError as e: return [str(e)], ''
    got = [r for r, _ in rows]
    for r in W:
        if r not in got: errs.append(f'{r}: missing')
    for ref, text in rows:
        if ref not in W: errs.append(f'{ref}: not in this slice'); continue
        try: place_marks(text, W[ref])
        except ValueError as e: errs.append(f'{ref}: {e}'); continue
        for c in text:
            if c in '“‘': depth.append(c)
            elif c in '”’' and depth and {'”': '“', '’': '‘'}[c] == depth[-1]: depth.pop()
    return errs, ''.join(depth)

if __name__ == '__main__':
    paths = [os.path.abspath(p) for p in sys.argv[1:]] or sorted(glob.glob(os.path.join(HERE, 'out', 's*.txt')))
    bad = 0
    for p in paths:
        e, open_q = check(p)
        for x in e: print(f'ERROR {os.path.basename(p)} {x}')
        if open_q: print(f'NOTE  {os.path.basename(p)} ends with “{open_q}” still open')
        if e: bad += 1
        else: print('OK   ', os.path.basename(p))
    sys.exit(1 if bad else 0)
