#!/usr/bin/env python3
"""heb-ai/gen.py <canon> <chapter> [...] — MECHANICAL generator (fieldy 2026-12-20: "this should not require a lot of
credits ... fairly mechanical, not word by word, but by roots and modifications"). No per-word AI deliberation: for
each Hebrew word, pick the best-fitting Strong's root from export.py's own candidate list (ranked by letter-fit +
corpus frequency), mechanically strip the prefix/suffix letters that candidate's own match required, and label each
stripped letter from a fixed letter->label table. Writes slices/<c>-<n>.out.txt, same format check.py expects."""
import json, os, re, sqlite3, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__)); SERVER = os.path.dirname(HERE)
def ro(n): return sqlite3.connect(f'file:{os.path.join(SERVER, n)}?immutable=1', uri=True)
surf, corp = ro('surface-index.db'), ro('corpus.db')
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

PRE_LAB = {'𐤅':'And','𐤄':'The','𐤁':'In','𐤋':'To','𐤊':'As','𐤌':'From','𐤔':'Who','𐤀':'I','𐤕':'She/it','𐤉':'He/it','𐤍':'We'}
SUF_MAP = [('𐤅𐤕','Plural (f)'), ('𐤉𐤌𐤅','Plural'), ('𐤉𐤌','Plural'), ('𐤍𐤅','Our'), ('𐤊𐤌','Your (pl)'),
           ('𐤄𐤌','Their'), ('𐤄𐤍','Their'), ('𐤌𐤅','Their'), ('𐤉𐤕','Plural \u00b7 of'),
           ('𐤕','Feminine'), ('𐤌','Plural'), ('𐤄','Her'), ('𐤊','Your'), ('𐤉','Of'), ('𐤍','Our')]

def sense(sn):
    e = DICT.get(re.sub(r'[a-z]$', '', sn), {}) or {}
    mine = HOM.get(f"{ROOTS.get(sn,'')}_{sn}") or LEX.get(ROOTS.get(sn, ''))
    d = re.sub(r'\s+', ' ', (e.get('strongs_def') or '').split(';')[0].split(',')[0]).strip()
    return (mine or d or ROOTS.get(sn,'') or sn).strip('"')

def best_split(w):
    """Return (sn, a, b) — a=#prefix letters, b=#suffix letters — or None."""
    L = list(w)
    options = []
    for a in range(0, min(4, len(L))):
        if a and L[a - 1] not in PRE: break
        for b in range(0, min(4, len(L) - a)):
            if b and L[len(L) - b] not in SUF: break
            stem = ''.join(L[a:len(L) - b]) if b else ''.join(L[a:])
            if len(stem) < 2: continue
            for sn in by_skel.get(skel(stem), []):
                options.append((freq.get(sn, 0), -(a + b), sn, a, b))
    if not options: return None
    options.sort(reverse=True)
    _, _, sn, a, b = options[0]
    return sn, a, b

def suffix_chips(tail):
    chips = []
    i = 0
    while i < len(tail):
        rest = tail[i:]
        for seq, lab in SUF_MAP:
            if rest.startswith(seq):
                chips.append([seq, lab]); i += len(seq); break
        else:
            chips.append([tail[i], 'Of']); i += 1
    return chips

def gen_word(w, old_sn):
    r = best_split(w)
    if not r:
        # no candidate at all: passthrough as a whole-word particle under a grammar code
        return 'H9001', 'subs', [[w, 'WORD']], w
    sn, a, b = r
    L = list(w)
    pre, stem, suf = L[:a], ''.join(L[a:len(L)-b]) if b else ''.join(L[a:]), ''.join(L[len(L)-b:]) if b else ''
    chips = [[p, PRE_LAB.get(p, 'OWN')] for p in pre]
    e = DICT.get(re.sub(r'[a-z]$', '', sn), {}) or {}
    pos = 'verb' if (e.get('strongs_def') or '').strip().lower().startswith('to ') else 'subs'
    chips.append([stem, 'ROOT'])
    if suf: chips.extend(suffix_chips(suf))
    en_parts = [PRE_LAB.get(p, '').lower() for p in pre if PRE_LAB.get(p)]
    en = ' '.join(en_parts + [sense(sn)])
    if suf: en += ' - ' + ' '.join(c[1].lower() for c in chips if c[1] not in ('ROOT','NAME','WORD') and c[0] == c[0] and c in suffix_chips(suf))
    return sn, pos, chips, en.strip() or sense(sn)

def gen_chapter(canon, ch):
    out = []
    verses = [v for (v,) in surf.execute("SELECT DISTINCT verse FROM surface_occurrences WHERE source='HEB' AND book_id=? AND chapter=? ORDER BY verse", (canon, ch))]
    for v in verses:
        for ordn, w, old_sn in surf.execute("SELECT token_ordinal, word_raw, strongs FROM surface_occurrences WHERE source='HEB' AND book_id=? AND chapter=? AND verse=? ORDER BY token_ordinal", (canon, ch, v)):
            if not re.search('[\U00010900-\U0001091F]', w or ''): continue
            sn, pos, chips, en = gen_word(w, old_sn)
            chip_str = ' + '.join(f'{c[0]} {c[1]}' for c in chips)
            out.append(f'{canon}:{ch}:{v} | {ordn} | {w} | {sn} | {pos} | {chip_str} | {en}')
    path = os.path.join(HERE, 'slices', f'{canon}-{ch}.out.txt')
    open(path, 'w', encoding='utf-8').write('\n'.join(out) + '\n')
    return path, len(out)

if __name__ == '__main__':
    canon = int(sys.argv[1])
    chs = [int(x) for x in sys.argv[2:]]
    for ch in chs:
        path, n = gen_chapter(canon, ch)
        print(f'{path}  {n} words')
