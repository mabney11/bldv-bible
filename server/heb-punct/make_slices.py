#!/usr/bin/env python3
"""Write the slice sheets for the Hebrew punctuation + quotation pass.

  python3 make_slices.py [--books 1,2,43] [--target 60] [--max 100]

slices/sNNNN.txt          what the agent reads (one block per verse: English guide + numbered Hebrew words)
slices/sNNNN.words.json   per verse: its words' token ordinals + fingerprint (ingest checks the tokens did not change)
slices/manifest.json      every slice: canon, book, refs, verses
Whole chapters are grouped up to --target verses; a chapter longer than --max is cut only where
the English has no quotation open, so a speech is never split between two slices.
Re-running keeps the numbering of slices already written (it only appends books not yet sliced)
unless --fresh.
"""
import json, os, sys, argparse
from common import *

ap = argparse.ArgumentParser()
ap.add_argument('--books', default='')
ap.add_argument('--target', type=int, default=60)
ap.add_argument('--max', type=int, default=100)
ap.add_argument('--fresh', action='store_true')
a = ap.parse_args()

os.chdir(HERE)
os.makedirs('slices', exist_ok=True)
MAN = 'slices/manifest.json'
manifest = [] if a.fresh or not os.path.exists(MAN) else json.load(open(MAN, encoding='utf-8'))
done_books = {m['canon'] for m in manifest}
cdb = open_ro('corpus.db')
codes = book_meta(cdb)
names = {}
try:
    for e in json.load(open(os.path.join(SERVER, 'book-order.json'), encoding='utf-8'))['order']:
        if isinstance(e, dict): names[e['id']] = e.get('name') or e.get('title') or ''
except Exception: pass

want = [int(x) for x in a.books.split(',') if x.strip()] if a.books else book_order()
nt_books = {b for (b,) in cdb.execute("select distinct book_id from tokens_nt where book_id >= 40")}
bhs_books = {b for (b,) in cdb.execute("select distinct book_id from tokens_bhs")}

def qdepth_delta(s):
    d = 0
    for c in s or '':
        if c == '“': d += 1
        elif c == '”': d -= 1   # ‘ ’ ignored: ’ is also an apostrophe
    return d

n = max([int(m['slice'][1:]) for m in manifest] or [0])
added = 0
for canon in want:
    if canon in done_books: continue
    if not ((canon <= 39 and canon in bhs_books) or (canon >= 40 and canon in nt_books)): continue
    src = source_for(canon)
    code = (codes.get(canon) or f'C{canon}').replace(' ', '')
    rows = verse_rows(cdb, canon)
    eng = english_for(cdb, canon)
    keys = sorted(rows)
    chapters = {}
    for ch, v in keys: chapters.setdefault(ch, []).append(v)
    # units = lists of (ch, v) that must stay together
    units = []
    for ch in sorted(chapters):
        vs = chapters[ch]
        if len(vs) <= a.max:
            units.append([(ch, v) for v in vs]); continue
        cur, depth = [], 0
        for v in vs:
            cur.append((ch, v))
            depth = max(0, depth + qdepth_delta(eng.get((ch, v), '')))
            # cut where no speech is open; a chapter whose English never closes one is cut anyway at 2x target
            if (len(cur) >= a.target and depth == 0) or len(cur) >= 2 * a.target:
                units.append(cur); cur = []
            if not cur: depth = 0
        if cur: units.append(cur)
    groups, cur = [], []
    for u in units:
        if cur and len(cur) + len(u) > a.target:
            groups.append(cur); cur = []
        cur = cur + u
    if cur: groups.append(cur)
    for g in groups:
        n += 1; sid = f's{n:04d}'
        lines, words_json = [], {}
        first, last = g[0], g[-1]
        title = f"{names.get(canon) or code} {first[0]}:{first[1]}–{last[0]}:{last[1]}"
        lines.append(f"# Slice {sid} — {title} (canon {canon}, {src} Hebrew) — {len(g)} verses")
        lines.append(f"# Write out/{sid}.txt: one line per verse — '{code} ch:v | <the HE line with its punctuation and quotes>'.")
        lines.append('')
        for ch, v in g:
            vr = rows[(ch, v)]
            ws = group_words(vr)
            byord = {r[0]: r for r in vr}
            ref = f"{code} {ch}:{v}"
            parts, gl, wl = [], [], []
            for w in ws:
                tr, gls = word_reading(src, [byord[o] for o in w['ords']], canon, ch, v, w['inner'])
                wl.append({'t': tr, 'o': w['ords']})
                parts.append(tr + ('-' if w['maqaf'] else ' '))
                if gls: gl.append(f"{tr} ({gls})")
            words_json[f"{ch}:{v}"] = wl
            lines.append(f"### {ref}")
            lines.append(f"EN: {eng.get((ch, v), '') or '(no English)'}")
            lines.append('HE: ' + (''.join(parts).strip() or '(no Hebrew words)'))
            if gl: lines.append('GLOSS: ' + ' · '.join(gl))
            lines.append('')
        open(f'slices/{sid}.txt', 'w', encoding='utf-8').write('\n'.join(lines))
        json.dump({'canon': canon, 'code': code, 'source': src, 'verses': words_json},
                  open(f'slices/{sid}.words.json', 'w', encoding='utf-8'), ensure_ascii=False)
        manifest.append({'slice': sid, 'canon': canon, 'code': code, 'title': title,
                         'verses': len(g), 'refs': [f"{ch}:{v}" for ch, v in g]})
        added += 1
    print(f"canon {canon} {code}: {len(keys)} verses, {len(groups)} slices", file=sys.stderr)

json.dump(manifest, open(MAN, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(f"{added} slices written; {len(manifest)} in the manifest; {sum(m['verses'] for m in manifest)} verses")
