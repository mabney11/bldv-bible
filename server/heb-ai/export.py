#!/usr/bin/env python3
"""heb-ai/export.py <canon_id> [chapter ...] — one slice per chapter for an AI to read (fieldy 2026-12-17).

Each verse: KJV + WEB English, the Greek words (lemma, G-number, parse, gloss), the Ge'ez, and every Hebrew word
of the HEB edition in order with its ordinal, its old automatic reading (often wrong — a hint only) and the Strong's
numbers whose root letters fit it (the dictionary's sense). The AI writes slices/<canon>-<ch>.out.txt (GUIDE.md)."""
import json, os, re, sqlite3, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__)); SERVER = os.path.dirname(HERE)
def ro(n): return sqlite3.connect(f'file:{os.path.join(SERVER, n)}?immutable=1', uri=True)
canon = int(sys.argv[1]); want = {int(x) for x in sys.argv[2:]}
surf, corp, ver, grc = ro('surface-index.db'), ro('corpus.db'), ro('versions.db'), ro('morph-grc.db')
ROOTS = json.load(open(os.path.join(SERVER, 'lexicon', 'strongs-roots.json'), encoding='utf-8'))
DICT = json.load(open(os.path.join(SERVER, 'strongs-hebrew-paleo.json'), encoding='utf-8'))
LEX = json.load(open(os.path.join(SERVER, 'lexicon', 'lexicon.json'), encoding='utf-8'))
HOM = json.load(open(os.path.join(SERVER, 'lexicon', 'homographs.json'), encoding='utf-8'))
freq = collections.Counter(r[0] for r in corp.execute('SELECT strongs FROM tokens_bhs'))
skel = lambda t: ''.join(ch for ch in t if ch not in '𐤅𐤉')
by_skel = collections.defaultdict(list)
for sn, r in ROOTS.items():
    if r: by_skel[skel(r)].append(sn)
PRE, SUF = set('𐤅𐤄𐤁𐤋𐤊𐤌𐤔𐤀𐤉𐤕𐤍'), set('𐤉𐤌𐤅𐤕𐤄𐤊𐤍')
def sense(sn):
    e = DICT.get(re.sub(r'[a-z]$', '', sn), {}) or {}
    mine = HOM.get(f"{ROOTS.get(sn,'')}_{sn}") or LEX.get(ROOTS.get(sn, ''))
    d = re.sub(r'\s+', ' ', (e.get('strongs_def') or '').split(';')[0].split(',')[0])[:28]
    return f'"{mine}"' if mine else d
def cands(w):
    L = list(w); out = []
    for a in range(0, min(4, len(L))):
        if a and L[a - 1] not in PRE: break
        for b in range(0, min(4, len(L) - a)):
            if b and L[len(L) - b] not in SUF: break
            stem = ''.join(L[a:len(L) - b]) if b else ''.join(L[a:])
            if len(stem) < 2: continue
            for sn in by_skel.get(skel(stem), []): out.append(sn)
    seen = []
    for sn in sorted(set(out), key=lambda s: (-freq.get(s, 0), s)):
        seen.append(sn)
    return seen[:5]
chapters = [c for (c,) in surf.execute("SELECT DISTINCT chapter FROM surface_occurrences WHERE source='HEB' AND book_id=? ORDER BY chapter", (canon,))]
os.makedirs(os.path.join(HERE, 'slices'), exist_ok=True)
for ch in chapters:
    if want and ch not in want: continue
    lines = [f'# canon {canon} chapter {ch} — read heb-ai/GUIDE.md; write heb-ai/slices/{canon}-{ch}.out.txt', '']
    verses = [v for (v,) in surf.execute("SELECT DISTINCT verse FROM surface_occurrences WHERE source='HEB' AND book_id=? AND chapter=? ORDER BY verse", (canon, ch))]
    for v in verses:
        g = lambda corpus: (corp.execute("SELECT COALESCE(NULLIF(text_src,''),text) FROM verses WHERE corpus=? AND canon_id=? AND chapter=? AND verse=?", (corpus, canon, ch, v)).fetchone() or [''])[0]
        kjv = (ver.execute("SELECT text FROM verses WHERE version='KJV' AND canon_id=? AND chapter=? AND verse=?", (canon, ch, v)).fetchone() or [''])[0]
        lines.append(f'## {canon}:{ch}:{v}')
        lines.append(f'KJV: {kjv}')
        lines.append(f'WEB: {g("ENG")}')
        gw = grc.execute('SELECT word, lemma, strongs, parse, gloss FROM words WHERE canon_id=? AND ch=? AND v=? ORDER BY w', (canon, ch, v)).fetchall()
        short = lambda gl: (gl or '').split(',')[0][:18]
        if gw: lines.append('GRK: ' + ' '.join(f'{w}[{s} {p} "{short(gl)}"]' for w, l, s, p, gl in gw))
        gz = g('GEZ')
        if gz: lines.append(f'GEZ: {gz}')
        lines.append('HEB:')
        for ordn, w, sn in surf.execute("SELECT token_ordinal, word_raw, strongs FROM surface_occurrences WHERE source='HEB' AND book_id=? AND chapter=? AND verse=? ORDER BY token_ordinal", (canon, ch, v)):
            if not re.search('[\U00010900-\U0001091F]', w or ''): continue
            cs = cands(w)
            lines.append(f'  {ordn} {w}  (old: {sn or "-"})  fits: ' + '; '.join(f'{c} {ROOTS.get(c,"")} {sense(c)}' for c in cs))
        lines.append('')
    open(os.path.join(HERE, 'slices', f'{canon}-{ch}.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print(f'slices/{canon}-{ch}.txt  {len(verses)} verses')
