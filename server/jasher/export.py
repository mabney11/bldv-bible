#!/usr/bin/env python3
"""Sefer HaYashar (Jasher, canon 100): the real Hebrew as ONE run of numbered words, for translating (README.md).
  python jasher/export.py words                 -> jasher/words.json   (every word of the 308 sefaria-he passages, in order)
  python jasher/export.py show FROM TO [CH]     -> the words FROM..TO, ten to a row, and the usual English of chapter CH
Reads corpus.db / versions.db; writes nothing to them."""
import sqlite3, json, sys, os
H = os.path.dirname(os.path.abspath(__file__)); S = os.path.dirname(H)
P = '𐤀𐤁𐤂𐤃𐤄𐤅𐤆𐤇𐤈𐤉𐤊𐤋𐤌𐤍𐤎𐤏𐤐𐤑𐤒𐤓𐤔𐤕'; Q = 'אבגדהוזחטיכלמנסעפצקרשת'; T = str.maketrans(P, Q)
ro = lambda p: sqlite3.connect('file:' + os.path.join(S, p) + '?immutable=1', uri=True)
if sys.argv[1] == 'words':
    out = []
    for c, v, t in ro('corpus.db').execute("SELECT ord_c, ord_v, coalesce(nullif(text_paleo,''), text) FROM verses WHERE canon_id=100 AND corpus='HEB' AND src='sefaria-he' ORDER BY 1,2"):
        # a word = letters; marks standing alone (· ..... ) ride on the word before; a comma without a space still parts two words
        for w in t.replace('־', ' ').replace(',', ', ').split():
            if any(ch in P for ch in w): out.append([f'{c}:{v}', w])
            elif out: out[-1][1] += ' ' + w
    json.dump(out, open(os.path.join(H, 'words.json'), 'w', encoding='utf8'), ensure_ascii=False)
    print(len(out), 'words')
else:
    W = json.load(open(os.path.join(H, 'words.json'), encoding='utf8')); a, b = int(sys.argv[2]), int(sys.argv[3])
    if len(sys.argv) > 4:
        for v, t in ro('versions.db').execute('SELECT verse, text FROM mirror WHERE canon_id=100 AND chapter=? ORDER BY verse', (int(sys.argv[4]),)): print(f'{sys.argv[4]}:{v} {t}')
    last = None
    for i in range(a, b + 1, 10):
        row = W[i:min(i + 10, b + 1)]
        mark = '' if row[0][0] == last else f'  <{row[0][0]}>'; last = row[-1][0]
        print(i, ' '.join(w.translate(T) for _, w in row) + mark)
