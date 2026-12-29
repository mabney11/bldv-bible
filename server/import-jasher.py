#!/usr/bin/env python3
"""import-jasher.py [corpus.db] [--check] — Jasher (Sefer HaYashar) from its own Hebrew, into the app's normal places.

fieldy 2026-12-27: "Jasher doesnt need its own html. I want the text available in my BLD reader and AIT" / "there shouldnt be any
empty verses. Either the hebrew exists or the hebrew can be gathered from english" / "wrong roots should be fixed".

canon 100 = Jasher, the usual 91 chapters (3,910 verses); canon 221 = Preface to Jasher (the 1625 printer's preface, 73 verses).
Source: server/jasher/app/ (made by server/jasher/, see its README). For each book this
  * replaces ALL of its HEB and ENG rows in corpus.db (the passage-numbered Hebrew, the Hebrew made from the old English, the old English):
    HEB text = the Hebrew of each verse; ENG text + text_src = the readable translation (the AIT side; the witness English of the build) —
    render-all's merge-modforms writes the BLD text over `text` from the Hebrew words + each word's own English;
  * puts its readings and punctuation where the build reads them: lexicon/heb-ai-readings/<canon>.json, lexicon/heb-punctuation/<canon>.json;
  * drops corrections keyed to the old verse numbers ("100|…" in heb-occurrence-overrides / heb-spelling-readings, "100:…" in
    strongs-location-overrides) — the new readings already hold them.
Runs again harmlessly (render-all runs it after the Apocrypha reload, which brings the old English back)."""
import json, os, re, shutil, sqlite3, sys
HERE = os.path.dirname(os.path.abspath(__file__)); LEX = os.path.join(HERE, 'lexicon'); APP = os.path.join(HERE, 'jasher', 'app')
args = [a for a in sys.argv[1:] if not a.startswith('--')]; DB = args[0] if args else os.path.join(HERE, 'corpus.db')
BOOKS = {100: ('YASHAR', 'BOOK_OF_JASHER', 'Jasher'), 221: ('YASHAR_PREFACE', 'JASHER_PREFACE', 'Preface to Jasher')}
data = json.load(open(os.path.join(APP, 'verses.json'), encoding='utf-8')); verses = {int(k): v for k, v in data['verses'].items()}
whole = {tuple(map(int, r.split(':'))) for r, k in data['filled'] if k == 'whole'}
if len(verses[100]) != 3910 or len(verses[221]) != 73 or any(not h.strip() or not e.strip() for vs in verses.values() for _, _, h, e in vs):
    sys.exit('import-jasher: server/jasher/app/verses.json is not complete — nothing written')
db = sqlite3.connect(DB, timeout=60)
if '--check' in sys.argv:
    for c, vs in verses.items():
        have = {(int(a), int(b)): t for a, b, t in db.execute("SELECT chapter, verse, text FROM verses WHERE corpus='HEB' AND canon_id=?", (c,))}
        print(c, 'in place' if have == {(a, b): h for a, b, h, _ in vs} else 'NOT in place')
    sys.exit(0)
cols = {r[1] for r in db.execute('PRAGMA table_info(verses)')}
with db:
    for canon, vs in verses.items():
        old = db.execute("SELECT COUNT(*) FROM verses WHERE canon_id=? AND corpus IN ('HEB','ENG')", (canon,)).fetchone()[0]
        db.execute("DELETE FROM verses WHERE canon_id=? AND corpus IN ('HEB','ENG')", (canon,))
        for k, corpus in enumerate(('HEB', 'ENG')):
            code = BOOKS[canon][k]
            db.execute("DELETE FROM verses WHERE corpus=? AND code=?", (corpus, code))   # rows a reload brought back without a canon_id
            r = db.execute("SELECT book_id FROM books WHERE corpus=? AND code=?", (corpus, code)).fetchone()
            if r: bid = r[0]
            else:
                bid = db.execute("SELECT MAX(book_id)+1 FROM books").fetchone()[0]
                db.execute("INSERT INTO books(book_id,corpus,code,title,category,n_verses) VALUES (?,?,?,?,?,?)", (bid, corpus, code, BOOKS[canon][2], 'midrash' if k == 0 else 'pseudepigrapha-en', len(vs)))
            db.execute("UPDATE books SET title=?, n_verses=? WHERE book_id=?", (BOOKS[canon][2], len(vs), bid))
            for c, v, heb, eng in vs:
                filled = canon == 100 and (c, v) in whole
                row = dict(ref_key=f'{corpus}:{code}:{c}:{v}', book_id=bid, corpus=corpus, code=code, chapter=str(c), verse=str(v), ord_c=c, ord_v=v, canon_id=canon,
                           text=heb if k == 0 else eng, category='midrash' if k == 0 else 'pseudepigrapha-en',
                           src=('paleo-studio:from-english' if filled else 'sefaria-he') if k == 0 else 'paleo-studio:jasher-from-hebrew',
                           conf='ai-generated-corpus-terminology' if filled and k == 0 else None if k == 0 else 'ai-translation-from-hebrew',
                           text_paleo=heb if k == 0 else None, text_src=None if k == 0 else eng)
                row = {a: b for a, b in row.items() if a in cols}
                db.execute(f"INSERT INTO verses({','.join(row)}) VALUES ({','.join('?' * len(row))})", tuple(row.values()))
        if db.execute("SELECT 1 FROM sqlite_master WHERE name='fill_from_translit'").fetchone(): db.execute('DELETE FROM fill_from_translit WHERE canon_id=?', (canon,))
        # the Studio's word table keeps only verses whose words are still these; sync-heb-tokens.mjs --apply fills the rest from the index
        if db.execute("SELECT 1 FROM sqlite_master WHERE name='tokens_nt'").fetchone():
            now, want = {}, {(c, v): h.split() for c, v, h, _ in vs}
            for c, v, w in db.execute('SELECT chapter, verse, word_raw FROM tokens_nt WHERE book_id=? ORDER BY chapter, verse, token_ordinal', (canon,)): now.setdefault((c, v), []).append(w)
            db.executemany('DELETE FROM tokens_nt WHERE book_id=? AND chapter=? AND verse=?', [(canon, *k) for k, w in now.items() if want.get(k) != w])
        print(f'{BOOKS[canon][2]} (canon {canon}): {len(vs):,} verses, Hebrew + English ({old:,} old rows replaced)')
db.close()
SET = os.path.join(os.path.dirname(os.path.abspath(DB)), 'heb-settled.db')   # etched readings of the old numbering: gone, or verify-verse-tokens fails
if os.path.exists(SET):
    h = sqlite3.connect(SET, timeout=60); n = 0
    with h:
        for canon, vs in verses.items():
            # ALL of them, even where the word happens to be the same: one etched word makes heb-align take the verse as settled
            # and leave its other words out of the index (2026-12-28: 43,244 words missing, verify-verse-tokens failed)
            gone = h.execute('SELECT k FROM occ WHERE k >= ? AND k < ?', (f'{canon}|', f'{canon}}}')).fetchall()
            h.executemany('DELETE FROM occ WHERE k=?', gone); n += len(gone)
    h.close()
    if n: print(f'  heb-settled.db: {n:,} etched readings of the old numbering dropped')
for canon in verses:
    for a, b in (('readings', 'heb-ai-readings'), ('punct', 'heb-punctuation')):
        s, d = os.path.join(APP, f'{a}-{canon}.json'), os.path.join(LEX, b, f'{canon}.json')
        if not os.path.exists(d) or open(s, 'rb').read() != open(d, 'rb').read(): shutil.copyfile(s, d)
def prune(name):
    p = os.path.join(LEX, name)
    if not os.path.exists(p): return
    raw = open(p, encoding='utf-8', newline='').read(); nl = '\r\n' if '\r\n' in raw else '\n'; d = json.loads(raw); n = 0
    def walk(o):
        nonlocal n
        if isinstance(o, dict):
            for k in [k for k in o if re.match(r'^100[|:]\d+[|:]\d+[|:]', k)]: del o[k]; n += 1
            for v in o.values(): walk(v)
    layout = next(((i, end) for i in (0, 1, 2, 4) for end in ('', '\n') if json.dumps(d, ensure_ascii=False, indent=i) + end == raw.replace('\r\n', '\n')), None)
    walk(d)
    if not n: return
    i, end = layout or (1, '\n')
    open(p, 'w', encoding='utf-8', newline='').write((json.dumps(d, ensure_ascii=False, indent=i) + end).replace('\n', nl))
    print(f'  {name}: {n} corrections keyed to the old Jasher numbers dropped' + ('' if layout else ' (file laid out again, one value a line)'))
for f in ('heb-occurrence-overrides.json', 'heb-spelling-readings.json', 'strongs-location-overrides.json'): prune(f)
