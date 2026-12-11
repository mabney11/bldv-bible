#!/usr/bin/env python3
"""export-rekey-input.py — read-only export for the re-keying aligner (rekey/align-heb-to-english.mjs).

For each book: the Hebrew edition's words in reading order (corpus.db HEB text_paleo split exactly as heb-align's wordsOf,
with each word's Strong's number + transliteration from surface-index.db), and the book's ORIGINAL English verses
(corpus.db ENG text_src, else text) keyed by the site's verse numbers. Nothing is written to any database.
Usage: python rekey/export-rekey-input.py <canon_id> [...] --out rekey/input   (run in server/)
"""
import sqlite3, json, sys, os, re
args = [a for a in sys.argv[1:]]
out = 'rekey/input'
if '--out' in args:
    i = args.index('--out'); out = args[i + 1]; del args[i:i + 2]
ids = [int(a) for a in args]
os.makedirs(out, exist_ok=True)
ro = lambda p: sqlite3.connect(f'file:{p}?mode=ro&immutable=1', uri=True)
c, s = ro('corpus.db'), ro('surface-index.db')
for x in (c, s): x.execute('pragma temp_store=memory')
PALEO = re.compile('[\U00010900-\U0001091F]')

def num(x):
    try: return int(float(x))
    except Exception: return None

for cid in ids:
    heb = []
    rows = c.execute("SELECT chapter, verse, text_paleo, text FROM verses WHERE corpus='HEB' AND canon_id=?", (cid,)).fetchall()
    rows = sorted(((num(r[0]), num(r[1]), r[2], r[3]) for r in rows), key=lambda r: (r[0], r[1]))
    occ = {}
    for ch, v, o, w, sn in s.execute("SELECT chapter, verse, token_ordinal, word_raw, strongs FROM surface_occurrences "
                                     "WHERE source='HEB' AND book_id=?", (cid,)):
        occ[(ch, v, o)] = (w, sn or '')
    tr = {}
    for w, sn, comps in s.execute("SELECT t.word_raw, t.strongs, t.components FROM token_surfaces t WHERE t.source='HEB' AND t.word_raw IN "
                                  "(SELECT DISTINCT word_raw FROM surface_occurrences WHERE source='HEB' AND book_id=?)", (cid,)):
        try:
            cs = json.loads(comps or '[]')
            tr[(w, sn or '')] = (''.join(x.get('translit') or '' for x in cs), any((x.get('css') or '') == 'mod-nmpr' for x in cs))
        except Exception:
            pass
    for ch, v, tp, t in rows:
        words = [w for w in (tp or t or '').split() if w]
        ordn = 0
        for w in words:
            if not PALEO.search(w):          # a lone mark — it is not a word (wordsOf / verify-verse-tokens agree)
                heb.append({'c': ch, 'v': v, 'o': None, 'w': w, 'sn': '', 't': '', 'n': 0})
                continue
            ordn += 1
            raw, sn = occ.get((ch, v, ordn), ('', ''))
            t_, nm = tr.get((raw, sn), ('', False))
            heb.append({'c': ch, 'v': v, 'o': ordn, 'w': w, 'sn': sn, 't': t_, 'n': 1 if nm else 0})
    eng = []
    for ch, v, txt, src in c.execute("SELECT chapter, verse, text, text_src FROM verses WHERE corpus='ENG' AND canon_id=?", (cid,)):
        e = (src or '').strip() or (txt or '').strip()
        if num(ch) is None or num(v) is None: continue
        eng.append({'c': num(ch), 'v': num(v), 'e': e})
    eng.sort(key=lambda r: (r['c'], r['v']))
    json.dump({'canon': cid, 'heb': heb, 'eng': eng}, open(os.path.join(out, f'{cid}.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'{cid}: {len(rows)} HEB verses, {sum(1 for h in heb if h["o"])} Hebrew words '
          f'({sum(1 for h in heb if h["o"] and h["sn"])} with a Strong\'s number), {len(eng)} English verses')
