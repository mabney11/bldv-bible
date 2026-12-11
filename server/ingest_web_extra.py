#!/usr/bin/env python3
"""ingest_web_extra.py — English for the books the reader listed with Greek/Syriac only, from the World English Bible
(public domain; the same English the corpus is built on): Letter of Jeremiah (canon 75 — the WEB's Baruch chapter 6, as chapter 1), 3 Maccabees (77), 4 Maccabees (78).
Their Hebrew is then made by fill-from-transliteration.py's backward translation (fieldy 2026-12-10: "yes" — bring in English
so they go through the same mechanical path).
Input: the WEB USFM zip from ebible.org (eng-web_usfm.zip) saved as server/sources/eng-web_usfm.zip.
Writes only new rows (recorded in fill_from_translit, run 'web'; undo = fill-from-transliteration.py --undo).
Usage (server/): python ingest_web_extra.py [--apply]
Then: node sanitize-english.js ; python fill-from-transliteration.py --apply ; (the rest of the chain)
"""
import zipfile, re, os, sys, sqlite3
HERE = os.path.dirname(os.path.abspath(__file__))
ZIP = os.path.join(HERE, 'sources', 'eng-web_usfm.zip')
APPLY = '--apply' in sys.argv
BOOKS = {'LJE': (75, 'Letter of Jeremiah'), '3MA': (77, '3 Maccabees'), '4MA': (78, '4 Maccabees')}
if not os.path.exists(ZIP): sys.exit(f'missing {ZIP} — download https://ebible.org/Scriptures/eng-web_usfm.zip there')

def clean(t):
    t = re.sub(r'\\f\s.*?\\f\*|\\x\s.*?\\x\*|\\fe\s.*?\\fe\*', '', t, flags=re.S)       # footnotes, cross references
    t = re.sub(r'\\\+?w\s+([^|\\]*?)(\|[^\\]*)?\\\+?w\*', r'\1', t)                     # \w word|strong="…"\w*
    t = re.sub(r'\\[a-z]+\d*\*?', ' ', t)                                                # every other marker
    return re.sub(r'\s+', ' ', t).replace(' ,', ',').replace(' .', '.').strip()

found = {}
with zipfile.ZipFile(ZIP) as z:
    for n in z.namelist():
        if not n.lower().endswith(('.usfm', '.sfm')): continue
        src = z.read(n).decode('utf-8-sig', 'replace')
        m = re.search(r'^\\id\s+(\S+)', src, re.M)
        if not m or (m.group(1) not in BOOKS and m.group(1) != 'BAR'): continue
        ch, verses = 0, {}
        for line in re.split(r'(?=\\c\s|\\v\s)', src):
            mc = re.match(r'\\c\s+(\d+)', line)
            if mc: ch = int(mc.group(1)); continue
            mv = re.match(r'\\v\s+(\d+)(?:-\d+)?\s*(.*)', line, re.S)
            if mv and ch: verses[(ch, int(mv.group(1)))] = clean(mv.group(2))
        found[m.group(1)] = verses
        if m.group(1) == 'BAR':    # the WEB carries the Letter of Jeremiah as Baruch chapter 6
            found.setdefault('LJE', {(1, v): t for (c_, v), t in verses.items() if c_ == 6})
for code, (cid, name) in BOOKS.items():
    v = found.get(code, {})
    print(f'{name} ({cid}): {len(v)} verses, {len({k[0] for k in v})} chapters' + ('' if v else ' — NOT IN THE ZIP'))
if not APPLY: print('dry run — run with --apply'); sys.exit(0)
c = sqlite3.connect(os.path.join(HERE, 'corpus.db')); c.execute('PRAGMA busy_timeout = 60000')
c.execute('''CREATE TABLE IF NOT EXISTS fill_from_translit (verse_id INTEGER, book_id INTEGER, corpus TEXT, canon_id INTEGER,
             chapter TEXT, verse TEXT, made_book INTEGER DEFAULT 0, run TEXT)''')
with c:
    nb = (c.execute('SELECT MAX(book_id) FROM books').fetchone()[0] or 0) + 1
    for code, (cid, name) in BOOKS.items():
        vs = found.get(code)
        if not vs: continue
        if c.execute("SELECT 1 FROM verses WHERE canon_id=? AND corpus='ENG' LIMIT 1", (cid,)).fetchone():
            print(f'{name}: already has English — skipped'); continue
        c.execute('INSERT INTO books (book_id, corpus, code, title, category, n_verses) VALUES (?,?,?,?,?,?)',
                  (nb, 'ENG', code, name, 'deuterocanon-en', len(vs)))
        for (ch, v), txt in sorted(vs.items()):
            cur = c.execute('INSERT INTO verses (ref_key, book_id, corpus, code, chapter, verse, ord_c, ord_v, text, category, src, conf, canon_id, text_src) '
                            'VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                            (f'{cid}.{ch}.{v}', nb, 'ENG', code, str(ch), str(v), ch, v, txt, 'deuterocanon-en', 'ebible:eng-web', 'web-public-domain', cid, txt))
            c.execute('INSERT INTO fill_from_translit VALUES (?,?,?,?,?,?,?,?)', (cur.lastrowid, nb, 'ENG', cid, str(ch), str(v), 1, 'web'))
        nb += 1
print('applied (undo: python fill-from-transliteration.py --undo)')
