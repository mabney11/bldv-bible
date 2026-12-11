#!/usr/bin/env python3
"""Apply apocrypha-corrections.json to the databases you have now (reingest-apocrypha.mjs applies it on every later fetch).
  add  -> an ENG row in corpus.db (then fill-from-transliteration.py gives it Hebrew)
  drop -> the verse's ENG and HEB rows and tokens_nt rows in corpus.db, and its untouched translation.db row + links; every removed row is kept in
          corpus.db table removed_rows (JSON) so nothing is lost.
Dry run by default; --apply writes."""
import json, os, sqlite3, sys
HERE = os.path.dirname(os.path.abspath(__file__)); APPLY = '--apply' in sys.argv
COR = json.load(open(os.path.join(HERE, 'apocrypha-corrections.json'), encoding='utf-8'))
c = sqlite3.connect(os.path.join(HERE, 'corpus.db')); c.execute('PRAGMA busy_timeout = 60000')
t = sqlite3.connect(os.path.join(HERE, 'translation.db')); t.execute('PRAGMA busy_timeout = 60000')
c.row_factory = t.row_factory = sqlite3.Row
plan = []
for a in COR.get('add', []):
    if c.execute("SELECT 1 FROM verses WHERE corpus='ENG' AND canon_id=? AND CAST(chapter AS INT)=? AND CAST(verse AS INT)=?",
                 (a['canon_id'], int(a['chapter']), int(a['verse']))).fetchone():
        print(f"  add {a['code']} {a['chapter']}:{a['verse']} — already there"); continue
    like = c.execute("SELECT book_id, code, category FROM verses WHERE corpus='ENG' AND canon_id=? LIMIT 1", (a['canon_id'],)).fetchone()
    if not like: print(f"  add {a['code']} {a['chapter']}:{a['verse']} — the book has no English rows; skipped"); continue
    plan.append(('add', a, like)); print(f"  add {a['code']} {a['chapter']}:{a['verse']}: {a['text'][:80]}…")
for d in COR.get('drop', []):
    rows = c.execute("SELECT * FROM verses WHERE canon_id=? AND CAST(chapter AS INT)=? AND CAST(verse AS INT)=? AND corpus IN ('ENG','HEB')",
                     (d['canon_id'], int(d['chapter']), int(d['verse']))).fetchall()
    tr = t.execute("SELECT * FROM translations WHERE book_id=? AND chapter=? AND verse=?", (d['canon_id'], int(d['chapter']), int(d['verse']))).fetchall()
    toks = c.execute("SELECT rowid AS _rowid, * FROM tokens_nt WHERE book_id=? AND chapter=? AND verse=?", (d['canon_id'], int(d['chapter']), int(d['verse']))).fetchall()
    links = t.execute("SELECT * FROM translation_links WHERE book_id=? AND chapter=? AND verse=?", (d['canon_id'], int(d['chapter']), int(d['verse']))).fetchall()
    saved = [r for r in tr if (r['status'] or 'none') != 'none' or (r['rich_text'] or '')]
    print(f"  drop {d['code']} {d['chapter']}:{d['verse']}: {len(rows)} corpus row(s), {len(toks)} token row(s), {len(tr)} translation row(s), {len(links)} link(s)"
          + (" — YOU SAVED IT, left alone" if saved else ""))
    plan.append(('drop', d, rows, [] if saved else tr, [] if saved else toks, [] if saved else links))
if not APPLY: print('dry run — run with --apply'); sys.exit(0)
with c:
    c.execute("CREATE TABLE IF NOT EXISTS removed_rows (db TEXT, tbl TEXT, row_json TEXT, why TEXT, at TEXT DEFAULT (datetime('now')))")
    for p in plan:
        if p[0] == 'add':
            a, like = p[1], p[2]
            c.execute("INSERT INTO verses (book_id, corpus, code, chapter, verse, ord_c, ord_v, text, text_src, category, src, canon_id) "
                      "VALUES (?, 'ENG', ?, ?, ?, ?, ?, ?, ?, ?, 'apocrypha-corrections', ?)",
                      (like['book_id'], like['code'], a['chapter'], a['verse'], int(a['chapter']), int(a['verse']),
                       a['text'], a['text'], like['category'], a['canon_id']))
        else:
            d, rows, tr = p[1], p[2], p[3]
            for r in rows:
                c.execute("INSERT INTO removed_rows (db, tbl, row_json, why) VALUES ('corpus.db','verses',?,?)", (json.dumps(dict(r), ensure_ascii=False), d['why']))
                c.execute("DELETE FROM verses WHERE id=?", (r['id'],))
            for r in p[4]:
                c.execute("INSERT INTO removed_rows (db, tbl, row_json, why) VALUES ('corpus.db','tokens_nt',?,?)", (json.dumps(dict(r), ensure_ascii=False), d['why']))
                c.execute("DELETE FROM tokens_nt WHERE rowid=?", (r['_rowid'],))
            for r in p[5]:
                c.execute("INSERT INTO removed_rows (db, tbl, row_json, why) VALUES ('translation.db','translation_links',?,?)", (json.dumps(dict(r), ensure_ascii=False), d['why']))
            for r in tr:
                c.execute("INSERT INTO removed_rows (db, tbl, row_json, why) VALUES ('translation.db','translations',?,?)", (json.dumps(dict(r), ensure_ascii=False), d['why']))
with t:
    for p in plan:
        if p[0] == 'drop':
            for r in p[3]: t.execute("DELETE FROM translations WHERE book_id=? AND chapter=? AND verse=?", (r['book_id'], r['chapter'], r['verse']))
            for r in p[5]: t.execute("DELETE FROM translation_links WHERE id=?", (r['id'],))
print('applied')
