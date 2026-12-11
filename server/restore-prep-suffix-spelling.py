#!/usr/bin/env python3
"""Give "to/in/as/from THEM" its written ending, occurrence by occurrence (fieldy, 2026-12-10).

tokens_bhs stores a suffixed preposition with only the preposition's letter (word_raw 𐤋 + morph prs=3mp for
לָהֶם) — the suffix letters were dropped at ingest, so the parser showed one default ending for every
occurrence: "Lam" for לָהֶם (𐤋𐤄𐤌) and for לָמוֹ (𐤋𐤌𐤅) alike, and "m" for מֵהֶם. The Hebrew verse text
(verses corpus='HEB', canon 1-39 — the same consonants) still has every letter. This script lines the verse's
token letters up with that text and, for each 𐤋 𐤁 𐤊 𐤌 + 3mp/3fp token, reads the letters the text has right
after it. A recognised ending is recorded as `prsw=<letters>` in the token's morph (Paleo, stored — the
parser shows exactly that ending). Anything unrecognised is left alone (the parser's default stays).

  python3 restore-prep-suffix-spelling.py [corpus.db]            dry run: counts + samples
  python3 restore-prep-suffix-spelling.py [corpus.db] --apply    write tokens_bhs.morph
Then: node build-surface-index.js, node render-all.mjs --surface, restart, Rebake.
Run it again any time: a token that already carries prsw= is skipped.
"""
import sqlite3, re, sys, difflib, collections
args = [a for a in sys.argv[1:] if not a.startswith('--')]
apply = '--apply' in sys.argv
DB = args[0] if args else 'corpus.db'
P = re.compile('[\U00010900-\U00010915]')
OK = {'3mp': {'𐤄𐤌', '𐤌', '𐤌𐤅', '𐤄𐤅𐤍', '𐤄𐤌𐤄'}, '3fp': {'𐤄𐤍', '𐤄𐤍𐤄', '𐤍'}}
db = sqlite3.connect(DB)
heb = {}
for cid, ch, v, t, tp in db.execute("select canon_id,chapter,verse,text,text_paleo from verses where corpus='HEB' and canon_id between 1 and 39"):
    try: heb[(cid, int(ch), int(float(v)))] = ''.join(P.findall(tp or t or ''))
    except Exception: pass
toks = collections.defaultdict(list)
for b, ch, v, o, w, pos, m in db.execute("select book_id,chapter,verse,token_ordinal,word_raw,pos,morph from tokens_bhs order by book_id,chapter,verse,token_ordinal"):
    toks[(b, ch, v)].append((o, w or '', pos, m or ''))
changes, stats, skipped = [], collections.Counter(), collections.Counter()
for k, ts in toks.items():
    targets = [t for t in ts if t[2] == 'prep' and t[1] in ('𐤋', '𐤁', '𐤊', '𐤌') and re.search(r'\bprs=3[mf]p\b', t[3]) and 'prsw=' not in t[3]]
    if not targets: continue
    h = heb.get(k)
    if h is None: skipped['no Hebrew verse text'] += len(targets); continue
    a, ends = '', {}
    for o, w, *_ in ts:
        a += ''.join(P.findall(w)); ends[o] = len(a)
    ops = difflib.SequenceMatcher(None, a, h, autojunk=False).get_opcodes()
    for o, w, pos, m in targets:
        prs = re.search(r'\bprs=(3[mf]p)\b', m).group(1)
        got = next((h[j1:j2] for op, i1, i2, j1, j2 in ops if op == 'insert' and i1 == ends[o]), None)
        if got is None: skipped['no letters after it in the text'] += 1; continue
        if got not in OK[prs]: skipped[f'unrecognised ending {got}'] += 1; continue
        stats[(w, prs, got)] += 1
        changes.append((m + '|prsw=' + got, k[0], k[1], k[2], o))
for (w, prs, got), n in stats.most_common(): print(f"{n:5}  {w} + {prs}  written {got}")
print(f"{len(changes)} tokens get their written ending; skipped: {dict(skipped)}")
if apply:
    db.executemany("update tokens_bhs set morph=? where book_id=? and chapter=? and verse=? and token_ordinal=?", changes)
    db.commit(); print('written to tokens_bhs.morph')
else:
    print('dry run — add --apply to write')
