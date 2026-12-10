#!/usr/bin/env python3
"""Checked slice outputs -> server/lexicon/heb-punctuation/<canon>.json (what the site reads).

  python3 ingest.py [out/s0001.txt …]     (no args = every out/*.txt that passes check.py)

Per verse: the marks before ('b') / after ('a') a token ordinal of the verse's own Hebrew.
"""
import json, os, sys, glob
from common import *
from check import check, read_out

files = [os.path.abspath(a) for a in sys.argv[1:]] or sorted(glob.glob(os.path.join(HERE, 'out', 's*.txt')))
os.makedirs(OUT_STORE, exist_ok=True)
import fcntl
_lock = open(os.path.join(HERE, 'out', '.ingest.lock'), 'w'); fcntl.flock(_lock, fcntl.LOCK_EX)   # parallel workers ingest one at a time
stores, n, skipped = {}, 0, []
for f in files:
    sid = os.path.basename(f)[:-4]
    if check(f)[0]: skipped.append(sid); continue
    W = json.load(open(os.path.join(HERE, 'slices', f'{sid}.words.json'), encoding='utf-8'))
    canon = W['canon']
    if canon not in stores:
        p = os.path.join(OUT_STORE, f'{canon}.json')
        stores[canon] = json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {'canon': canon, 'source': W['source'], 'verses': {}}
    for ref, text in read_out(f):
        if stores[canon]['verses'].get(ref, {}).get('by') == 'you':
            continue          # fieldy fixed this verse himself in Translation Studio — final, never overwritten
        words = W['verses'][ref]
        before, after = place_marks(text, words)
        stores[canon]['verses'][ref] = {
            'b': {str(words[i]['o'][0]): m for i, m in before.items()},
            'a': {str(words[i]['o'][-1]): m for i, m in after.items()},
        }
        n += 1
for canon, st in stores.items():
    st['verses'] = dict(sorted(st['verses'].items(), key=lambda kv: tuple(map(int, kv[0].split(':')))))
    p = os.path.join(OUT_STORE, f'{canon}.json')
    json.dump(st, open(p + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    os.replace(p + '.tmp', p)
print(f'{n} verses written to {len(stores)} book file(s)' + (f'; not written (fix with check.py): {", ".join(skipped)}' if skipped else ''))
