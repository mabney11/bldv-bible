#!/usr/bin/env python3
"""build-odes.py — English + Hebrew for "Odes" (canon 82), which the reader listed with Greek and Syriac only.
Odes is a collection of canticles; 13 of its 14 are passages the corpus already holds in English AND Hebrew, so each ode
verse is COPIED from its source verse (the reader's English, translation.db; the Hebrew edition's words, corpus.db HEB):
  1 Exod 15:1-19 · 2 Deut 32:1-43 · 3 1 Sam 2:1-10 · 4 Isa 5:1-9 + 26:9-20 (verse 9 holds 5:9 and 26:9) · 5 Jonah 2:3-10
  (English 2:2-9) · 6 Hab 3:1-19 · 7 Isa 38:10-20 · 8 Prayer of Manasseh · 9 Dan 3:26-45 = Prayer of Azariah 1:3-22 ·
  10 Dan 3:52-88 = Azariah 1:29-65 · 11 Luke 1:46-55 · 12 Luke 2:29-32 · 13 Luke 1:68-79
  14 the morning hymn (Gloria) has no source passage: its English is translated here from the Greek (ODE14 below); its
  Hebrew is made by fill-from-transliteration.py's backward translation like every other English-only verse.
Writes only new rows, recorded in corpus.db table fill_from_translit (run 'odes'), so fill-from-transliteration.py --undo
removes them. Usage (server/): python build-odes.py [--apply]   then: python fill-from-transliteration.py --apply
"""
import sqlite3, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
APPLY = '--apply' in sys.argv
EXO, DEU, SA1, ISA, JON, HAB, LUK, PRM, AZR = 2, 5, 9, 23, 32, 35, 42, 84, 148

def rng(canon, ch, a, b, eng_shift=0):    # ode verse n <- source chapter ch verse n (English verse n + eng_shift)
    return {v: [(canon, ch, v, ch, v + eng_shift)] for v in range(a, b + 1)}

ODES = {
    1: rng(EXO, 15, 1, 19), 2: rng(DEU, 32, 1, 43), 3: rng(SA1, 2, 1, 10),
    4: {**rng(ISA, 5, 1, 8), 9: [(ISA, 5, 9, 5, 9), (ISA, 26, 9, 26, 9)], **{v: [(ISA, 26, v, 26, v)] for v in range(10, 21)}},
    5: rng(JON, 2, 3, 10, -1),                                   # Hebrew 2:3-10 = English 2:2-9
    6: rng(HAB, 3, 1, 19), 7: rng(ISA, 38, 10, 20), 8: {v: [(PRM, 1, v, 1, v)] for v in range(1, 16)},
    9: {v: [(AZR, 1, v - 23, 1, v - 23)] for v in range(26, 46)},
    10: {v: [(AZR, 1, v - 23, 1, v - 23)] for v in range(52, 89)},
    11: rng(LUK, 1, 46, 55), 12: rng(LUK, 2, 29, 32), 13: rng(LUK, 1, 68, 79),
}
ODE14 = {   # translated from the Greek (corpus LXX canon 82 ch 14), verse numbers as the Greek gives them
    1: 'A morning hymn. Glory to God in the highest, and on earth peace, good will among men. We praise you,',
    5: 'we bless you, we worship you, we glorify you, we give thanks to you for your great glory,',
    10: 'Lord, heavenly King, God the Father Almighty; Lord, the only begotten Son, Jesus Christ,',
    15: 'and the Holy Spirit. Lord God, the Lamb of God, the Son of the Father, who takes away the sins of the world,',
    20: 'have mercy on us; you who take away the sins of the world, have mercy on us; receive our prayer; you who sit at the right hand of the Father, have mercy on us.',
    25: 'For you alone are holy, you alone are Lord, Jesus Christ, to the glory of God the Father. Amen. Every day I will bless you,',
    30: 'and I will praise your name forever, and forever and ever. Grant, Lord, that we may be kept this day without sin. Blessed are you, Lord, the God of our fathers,',
    35: 'and your name is praised and glorified forever. Amen. Blessed are you, Lord, teach me your statutes; blessed are you, Lord, teach me your statutes; blessed are you, Lord, teach me your statutes. Lord, you have been our refuge from generation to generation.',
    40: 'I said, Lord, have mercy on me, heal my soul, for I have sinned against you. Lord, I flee to you; teach me to do your will, for you are my God. For with you is the fountain of life;',
    45: 'in your light we shall see light. Continue your mercy to those who know you.',
}

c = sqlite3.connect(os.path.join(HERE, 'corpus.db')) if APPLY else sqlite3.connect(f"file:{os.path.join(HERE, 'corpus.db')}?mode=ro&immutable=1", uri=True)
t = sqlite3.connect(f"file:{os.path.join(HERE, 'translation.db')}?mode=ro" + ('' if APPLY else '&immutable=1'), uri=True)
num = lambda x: int(float(x))
heb = {}
for cid, ch, v, tp in c.execute("SELECT canon_id, chapter, verse, text_paleo FROM verses WHERE corpus='HEB' AND canon_id IN (?,?,?,?,?,?,?,?,?)",
                                (EXO, DEU, SA1, ISA, JON, HAB, LUK, PRM, AZR)):
    heb[(cid, num(ch), num(v))] = tp or ''
# PLAIN English (render-all renders a book from its text_src, which must be English, not a reading text):
# the raw WEB for the Bible passages (english-web-raw.jsonl), the book's own source English for Manasseh / Azariah.
import json
WEBCODE = {EXO: 'EXOD', DEU: 'DEUT', SA1: '1SAM', ISA: 'ISA', JON: 'JONAH', HAB: 'HAB', LUK: 'LUK'}
code2c = {v: k for k, v in WEBCODE.items()}
eng = {}
for line in open(os.path.join(HERE, 'english-web-raw.jsonl'), encoding='utf-8'):
    o = json.loads(line)
    if o['code'] in code2c: eng[(code2c[o['code']], o['chapter'], o['verse'])] = o['text']
for cid, ch, v, x, src in c.execute("SELECT canon_id, chapter, verse, text, text_src FROM verses WHERE corpus='ENG' AND canon_id IN (?,?)", (PRM, AZR)):
    eng[(cid, num(ch), num(v))] = (src or x or '').strip()
rows_e, rows_h, miss = [], [], []
for ode, verses in ODES.items():
    for v, srcs in sorted(verses.items()):
        e = ' '.join(eng.get((cid, ech, ev), '') for cid, ech, ev, hch, hv in srcs).strip()
        h = ' '.join(heb.get((cid, hch, hv), '') for cid, ech, ev, hch, hv in srcs).strip()
        if not h: miss.append(f'{ode}:{v} Hebrew')
        if not e: miss.append(f'{ode}:{v} English')
        rows_e.append((ode, v, e)); rows_h.append((ode, v, h)) if h else None
for v, e in ODE14.items(): rows_e.append((14, v, e))
print(f'Odes: {len(rows_e)} English verses ({len(ODE14)} of them the morning hymn, translated), {len(rows_h)} Hebrew verses copied')
if miss: print('  missing at the source (left for the mechanical fill / empty-row rule):', ', '.join(miss))
if '--fix-english' in sys.argv:   # rows added by an earlier run carried the reading text: give them the plain English
    cw = sqlite3.connect(os.path.join(HERE, 'corpus.db')); cw.execute('PRAGMA busy_timeout = 60000')
    with cw:
        n = 0
        for ch, v, txt in rows_e:
            n += cw.execute("UPDATE verses SET text = ?, text_src = ? WHERE canon_id = 82 AND corpus = 'ENG' AND CAST(chapter AS INT) = ? AND CAST(verse AS INT) = ?",
                            (txt, txt, ch, v)).rowcount
    print(f'Odes English set to the plain source English on {n} rows'); sys.exit(0)
if not APPLY: print('dry run — run with --apply (or --fix-english for rows added before 2026-12-10 21:40)'); sys.exit(0)
c.execute('PRAGMA busy_timeout = 60000')
c.execute('''CREATE TABLE IF NOT EXISTS fill_from_translit (verse_id INTEGER, book_id INTEGER, corpus TEXT, canon_id INTEGER,
             chapter TEXT, verse TEXT, made_book INTEGER DEFAULT 0, run TEXT)''')
if c.execute("SELECT 1 FROM verses WHERE canon_id = 82 AND corpus IN ('ENG','HEB') LIMIT 1").fetchone():
    sys.exit('Odes already has English or Hebrew rows — refusing to add twice (fill-from-transliteration.py --undo removes them)')
with c:
    nb = (c.execute('SELECT MAX(book_id) FROM books').fetchone()[0] or 0) + 1
    ids = {}
    for corp in ('ENG', 'HEB'):
        c.execute('INSERT INTO books (book_id, corpus, code, title, category, n_verses) VALUES (?,?,?,?,?,0)', (nb, corp, 'ODE', 'Odes', 'deuterocanon'))
        ids[corp] = nb; nb += 1
    for corp, rows in (('ENG', rows_e), ('HEB', rows_h)):
        for ch, v, txt in rows:
            cur = c.execute('INSERT INTO verses (ref_key, book_id, corpus, code, chapter, verse, ord_c, ord_v, text, category, src, conf, canon_id, text_paleo, text_src) '
                            'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                            (f'82.{ch}.{v}', ids[corp], corp, 'ODE', str(ch), str(v), ch, v, txt, 'deuterocanon',
                             'paleo-studio:odes-from-source-verses', 'copied-from-source-verse' if not (corp == 'ENG' and ch == 14) else 'translated-from-greek',
                             82, txt if corp == 'HEB' else None, txt if corp == 'ENG' else None))
            c.execute('INSERT INTO fill_from_translit VALUES (?,?,?,?,?,?,?,?)', (cur.lastrowid, ids[corp], corp, 82, str(ch), str(v), 1, 'odes'))
print('applied (undo: python fill-from-transliteration.py --undo)')
