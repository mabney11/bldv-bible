#!/usr/bin/env python3
"""jasher/parts.json (each Hebrew word's baked parts, for its spelling) + jasher/usual-english.json. Read only."""
import json, re, runpy, sys, os
H = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(H, 'build.py'), encoding='utf8').read().split("bad = []; out = {}")[0]
ns = {'__file__': os.path.join(H, 'build.py')}; exec(src, ns)
for ref in ns['passage']: ns['load'](ref)
json.dump([ns['parts'][i] for i in range(len(ns['W']))], open(os.path.join(H, 'parts.json'), 'w', encoding='utf8'), ensure_ascii=False)
e = {}
for c, v, t in ns['ro']('versions.db').execute('SELECT chapter, verse, text FROM mirror WHERE canon_id=100 ORDER BY 1,2'): e.setdefault(c, []).append([v, t])
json.dump(e, open(os.path.join(H, 'usual-english.json'), 'w', encoding='utf8'), ensure_ascii=False)
