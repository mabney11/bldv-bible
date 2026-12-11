#!/usr/bin/env python3
"""fill-from-transliteration.py — make every presented verse have English AND Hebrew, mechanically (fieldy, 2026-12-10:
"the new text should be very mechanical 1+1=2. Just give me the letters that the transliteration use").

For every book the reader lists that has no Masoretic tokens (the books verify-presented-verses.mjs judges):
  A. a verse with English but no Hebrew -> its Hebrew = the BACKWARD TRANSLATION of its English, word by word in order
     (rekey/backward.py — fieldy: "if a word exists the backwards translation should have caught it"): a transliterated
     word gives the letters it spells (the app's own scheme, server.js CHAR_MAP; a hyphen stays a hyphen: 𐤌𐤇𐤅𐤉-𐤀𐤋), the
     small words give the app's prefix / suffix letters, any other word the Hebrew word his lexicon — else the Strong's
     dictionary, corpus-attested numbers only — gives for it. A word with none is listed (worklist), never guessed.
  B. a verse with Hebrew but no English -> an EMPTY English row; render-all's mechanical baseline writes it from its Hebrew
     words (the same as every untouched verse).
English = what the reader shows: translation.db text, else corpus.db ENG text. Only NEW rows are written — no existing
row is changed — and every row added is recorded in table fill_from_translit, so `--undo` removes exactly them.
NOTE: once a verse has Hebrew, the mechanical baseline writes its untouched English from those Hebrew words (the FORM rule),
so a verse's plain English words outside pairs drop out of the reading text (text_src keeps the original).

Usage (in server/, server may stay up):  python fill-from-transliteration.py            # dry run, writes fill-from-translit-report.txt
                                         python fill-from-transliteration.py --apply
                                         python fill-from-transliteration.py --undo
Then: node build-surface-index.js ; node sync-heb-tokens.mjs --apply ; node render-all.mjs ; node verify-presented-verses.mjs
"""
import sqlite3, re, sys, os, collections, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rekey'))
from translit_letters import letters
from backward import Backward

APPLY, UNDO = '--apply' in sys.argv, '--undo' in sys.argv
HERE = os.path.dirname(os.path.abspath(__file__))
CORPUS, TRANS = os.path.join(HERE, 'corpus.db'), os.path.join(HERE, 'translation.db')
REPORT = os.path.join(HERE, 'fill-from-translit-report.txt')
PAIR = re.compile(r"([^\W\d_][\w'’-]*)([‘’“”\"']*)\s+\(([^()]*)\)")   # lib/englishPunct.js PAIR_RE
SRC_HEB, CONF_HEB = 'paleo-studio:from-transliteration', 'mechanical-transliteration-letters'
SRC_ENG, CONF_ENG = 'paleo-studio:from-hebrew', 'mechanical-empty-written-from-hebrew'

c = sqlite3.connect(CORPUS) if (APPLY or UNDO) else sqlite3.connect(f'file:{CORPUS}?mode=ro&immutable=1', uri=True)
c.execute('PRAGMA busy_timeout = 60000')
c.execute('''CREATE TABLE IF NOT EXISTS fill_from_translit (verse_id INTEGER, book_id INTEGER, corpus TEXT, canon_id INTEGER,
             chapter TEXT, verse TEXT, made_book INTEGER DEFAULT 0, run TEXT)''') if (APPLY or UNDO) else None

if UNDO:
    ids = [r[0] for r in c.execute('SELECT verse_id FROM fill_from_translit')]
    books = [r[0] for r in c.execute('SELECT DISTINCT book_id FROM fill_from_translit WHERE made_book = 1')]
    with c:
        c.executemany('DELETE FROM verses WHERE id = ?', [(i,) for i in ids])
        c.executemany('DELETE FROM books WHERE book_id = ? AND NOT EXISTS (SELECT 1 FROM verses WHERE book_id = ?)', [(b, b) for b in books])
        c.execute('DELETE FROM fill_from_translit')
    print(f'undo: removed {len(ids)} rows and {len(books)} book entries this script had added')
    sys.exit(0)

def num(x):
    try: return int(float(x))
    except Exception: return None

masoretic = {r[0] for r in c.execute('SELECT DISTINCT book_id FROM tokens_bhs')}
rows = collections.defaultdict(lambda: {'HEB': {}, 'ENG': {}})
meta = collections.defaultdict(dict)          # canon -> corpus -> (book_id, code, category)
for vid, bid, corp, code, ch, v, text, cat, cid in c.execute(
        "SELECT id, book_id, corpus, code, chapter, verse, text, category, canon_id FROM verses "
        "WHERE canon_id IS NOT NULL AND corpus IN ('HEB','ENG')"):
    if cid in masoretic: continue
    k = (num(ch), num(v))
    if None in k: continue
    rows[cid][corp][k] = text or ''
    meta[cid].setdefault(corp, (bid, code, cat))
tr = {}
if os.path.exists(TRANS):
    t = sqlite3.connect(f'file:{TRANS}?mode=ro' + ('' if APPLY else '&immutable=1'), uri=True)
    for b, ch, v, txt in t.execute('SELECT book_id, chapter, verse, text FROM translations'):
        if txt and txt.strip(): tr[(b, ch, v)] = txt

addHeb, addEng, nothing, notTr = [], [], collections.defaultdict(list), collections.Counter()
B = Backward(HERE, os.path.join(HERE, 'surface-index.db'))
how = collections.Counter()
for cid in sorted(rows):
    H, E = rows[cid]['HEB'], rows[cid]['ENG']
    engKeys = set(E) | {(ch, v) for (b, ch, v) in tr if b == cid}
    for k in sorted(engKeys - set(H)):
        e = tr.get((cid, k[0], k[1])) or E.get(k, '')
        ws, miss, src = B.hebrew(e)
        how.update(src)
        for w in miss: notTr[(cid, w.lower())] += 1
        if ws: addHeb.append((cid, k, ' '.join(ws), e))
        else: nothing[cid].append(k)
    for k in sorted(set(H) - engKeys):
        addEng.append((cid, k))

names = {}
for b, t_ in c.execute('SELECT book_id, title FROM books'): names[b] = t_
import json as _json
try: reader_names = {b['id']: b['name'] for b in _json.load(open(os.path.join(HERE, 'book-order.json'), encoding='utf-8'))['order']}
except Exception: reader_names = {}
def label(cid):
    return f'{reader_names.get(cid) or cid} ({cid})'

rep = [f'fill-from-transliteration — {"APPLY" if APPLY else "DRY RUN (nothing written)"} {time.strftime("%Y-%m-%d %H:%M")}',
       f'A. Hebrew from the English transliterations: {len(addHeb)} verses, {sum(len(x[2].split()) for x in addHeb)} words',
       f'B. empty English rows (written from the Hebrew by render-all): {len(addEng)} verses',
       f'   verses with English but NO transliterated word (no letters to take — still missing): {sum(len(v) for v in nothing.values())}',
       f'   English words with no Hebrew word (worklist — add to the lexicon / name map, then --undo + --apply): {sum(notTr.values())}',
       '   how each English word was resolved: ' + ', '.join(f'{k} {v}' for k, v in how.most_common()), '']
byA = collections.Counter(x[0] for x in addHeb); byB = collections.Counter(x[0] for x in addEng)
for cid in sorted(set(byA) | set(byB) | set(nothing)):
    rep.append(f'{label(cid)}: +{byA[cid]} Hebrew, +{byB[cid]} English' + (f', no letters: {len(nothing[cid])} ({", ".join(f"{a}:{b}" for a, b in nothing[cid][:12])}{" …" if len(nothing[cid]) > 12 else ""})' if nothing[cid] else ''))
rep += ['', 'SAMPLES']
for cid, k, heb, e in addHeb[:: max(1, len(addHeb) // 25)][:25]:
    rep.append(f'{label(cid)} {k[0]}:{k[1]}\n   EN {e[:150]}\n   HE {heb}')
miss_all = collections.Counter()
for (cid, w), n in notTr.items(): miss_all[w] += n
rep += ['', 'ENGLISH WORDS WITH NO HEBREW WORD (word x times, all books)'] + [f'  {w} x{n}' for w, n in miss_all.most_common(400)]
rep += ['', 'ROOTS THE STRONG\'S DICTIONARY CHOSE (your lexicon has no gloss for them yet — the reading text shows the placeholder',
        'until you add one): root  number  times  English words it stood for']
for (root, sn), ws in sorted(B.dict_used.items(), key=lambda x: -sum(x[1].values())):
    rep.append(f'  {root}  {sn}  {sum(ws.values())}  ' + ', '.join(f'{w} {n}' for w, n in ws.most_common(6)))
open(REPORT, 'w', encoding='utf-8').write('\n'.join(rep) + '\n')
print('\n'.join(rep[:5]))

if not APPLY:
    print(f'dry run — see {os.path.basename(REPORT)}; run with --apply to write'); sys.exit(0)

run = time.strftime('%Y-%m-%dT%H:%M:%S')
with c:
    next_book = (c.execute('SELECT MAX(book_id) FROM books').fetchone()[0] or 0) + 1
    made = {}
    for cid, k, heb, _e in addHeb:
        bid, code, cat = meta[cid]['HEB'] if 'HEB' in meta[cid] else (None, None, None)
        mb = 0
        if bid is None:
            if (cid, 'HEB') not in made:
                src = meta[cid]['ENG']
                c.execute('INSERT INTO books (book_id, corpus, code, title, category, n_verses) VALUES (?,?,?,?,?,0)',
                          (next_book, 'HEB', src[1], names.get(src[0]) or src[1], src[2])); made[(cid, 'HEB')] = next_book; next_book += 1
            bid, code, cat, mb = made[(cid, 'HEB')], meta[cid]['ENG'][1], meta[cid]['ENG'][2], 1
        cur = c.execute('INSERT INTO verses (ref_key, book_id, corpus, code, chapter, verse, ord_c, ord_v, text, category, src, conf, canon_id, text_paleo) '
                        'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                        (f'{cid}.{k[0]}.{k[1]}', bid, 'HEB', code, str(k[0]), str(k[1]), k[0], k[1], heb, cat, SRC_HEB, CONF_HEB, cid, heb))
        c.execute('INSERT INTO fill_from_translit VALUES (?,?,?,?,?,?,?,?)', (cur.lastrowid, bid, 'HEB', cid, str(k[0]), str(k[1]), mb, run))
    for cid, k in addEng:
        mb = 0
        if 'ENG' in meta[cid]: bid, code, cat = meta[cid]['ENG']
        else:
            if (cid, 'ENG') not in made:
                src = meta[cid]['HEB']
                c.execute('INSERT INTO books (book_id, corpus, code, title, category, n_verses) VALUES (?,?,?,?,?,0)',
                          (next_book, 'ENG', src[1], names.get(src[0]) or src[1], src[2])); made[(cid, 'ENG')] = next_book; next_book += 1
            bid, code, cat, mb = made[(cid, 'ENG')], meta[cid]['HEB'][1], meta[cid]['HEB'][2], 1
        cur = c.execute('INSERT INTO verses (ref_key, book_id, corpus, code, chapter, verse, ord_c, ord_v, text, category, src, conf, canon_id, text_src) '
                        'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                        (f'{cid}.{k[0]}.{k[1]}', bid, 'ENG', code, str(k[0]), str(k[1]), k[0], k[1], '', cat, SRC_ENG, CONF_ENG, cid, ''))
        c.execute('INSERT INTO fill_from_translit VALUES (?,?,?,?,?,?,?,?)', (cur.lastrowid, bid, 'ENG', cid, str(k[0]), str(k[1]), mb, run))
print(f'applied: {len(addHeb)} Hebrew rows, {len(addEng)} English rows, {len(made)} new book entries (undo: --undo)')
