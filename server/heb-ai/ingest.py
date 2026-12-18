#!/usr/bin/env python3
"""heb-ai/ingest.py <out files> — checked readings -> server/lexicon/heb-ai-readings/<canon>.json (read by build-surface-index)."""
import json, os, re, sys
from check import check, SERVER
D = os.path.join(SERVER, 'lexicon', 'heb-ai-readings'); os.makedirs(D, exist_ok=True)
for p in sys.argv[1:]:
    rd, errs = check(p)
    m = re.match(r'^(\d+)-(\d+)\.out\.txt$', os.path.basename(p))
    if m and not errs:   # a chapter file must cover every verse of its chapter
        import sqlite3
        s = sqlite3.connect(f'file:{os.path.join(SERVER, "surface-index.db")}?immutable=1', uri=True)
        want = {v for (v,) in s.execute("SELECT DISTINCT verse FROM surface_occurrences WHERE source='HEB' AND book_id=? AND chapter=?", tuple(map(int, m.groups())))}
        have = {k[2] for k in rd}
        if want - have: errs = [f'verses not read yet: {sorted(want - have)[:6]}…']
    if errs: print(f'{p}: {len(errs)} problem(s) — run check.py; not ingested'); continue
    by = {}
    for (b, c, v, o), r in rd.items(): by.setdefault(b, {})[f'{c}|{v}|{o}'] = {k: r[k] for k in ('w', 'sn', 'pos', 'chips', 'en')}
    for b, rs in by.items():
        f = os.path.join(D, f'{b}.json')
        d = json.load(open(f, encoding='utf-8')) if os.path.exists(f) else {'_note': 'AI readings of the HEB edition (heb-ai/GUIDE.md). c|v|ord -> word, Strong\'s, part of speech, chips [letters, label], English here.', 'readings': {}}
        d['readings'].update(rs)
        keys = sorted(d['readings'], key=lambda k: tuple(int(x) for x in k.split('|')))
        body = ',\n'.join(f'  {json.dumps(k)}: {json.dumps(d["readings"][k], ensure_ascii=False)}' for k in keys)
        open(f, 'w', encoding='utf-8').write('{\n"_note": ' + json.dumps(d['_note'], ensure_ascii=False) + ',\n"readings": {\n' + body + '\n}}\n')
        print(f'{p}: {len(rs)} readings -> lexicon/heb-ai-readings/{b}.json')
