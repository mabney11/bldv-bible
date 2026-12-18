#!/usr/bin/env python3
"""heb-ai/check.py <out files> — every Hebrew word answered, letters exact, labels known, the Strong's root fits the word."""
import json, os, re, sqlite3, sys, collections
HERE = os.path.dirname(os.path.abspath(__file__)); SERVER = os.path.dirname(HERE)
LAB = json.load(open(os.path.join(HERE, 'labels.json'), encoding='utf-8'))
ROOTS = json.load(open(os.path.join(SERVER, 'lexicon', 'strongs-roots.json'), encoding='utf-8'))
POS = {'verb','subs','adjv','nmpr','prep','conj','advb','nega','prps','prde','inrg','intj'}
surf = sqlite3.connect(f'file:{os.path.join(SERVER, "surface-index.db")}?immutable=1', uri=True)
skel = lambda t: ''.join(ch for ch in t if ch not in '𐤅𐤉𐤀𐤄')
def subseq(a, b):
    i = 0
    for ch in b:
        if i < len(a) and a[i] == ch: i += 1
    return i == len(a)
def parse(path):
    out = collections.OrderedDict(); errs = []; notes = parse.notes = {}
    for n, line in enumerate(open(path, encoding='utf-8'), 1):
        line = line.strip()
        if not line or line.startswith('#'): continue
        f = [x.strip() for x in line.split('|')]
        if len(f) >= 2 and f[1] == 'note': notes.setdefault(f[0], []).append(' '.join(f[2:])); continue
        if len(f) != 7: errs.append(f'{n}: needs 7 fields: {line[:80]}'); continue
        ref, ordn, w, sn, pos, chips, en = f
        try: b, c, v = map(int, ref.split(':')); o = int(ordn)
        except ValueError: errs.append(f'{n}: bad ref/ordinal'); continue
        pcs = []
        for piece in chips.split(' + '):
            m = re.match(r'^(\S+)\s+(.+)$', piece.strip())
            if not m: errs.append(f'{n}: bad chip "{piece}"'); continue
            pcs.append([m.group(1), m.group(2).strip()])
        out[(b, c, v, o)] = dict(n=n, w=w, sn=sn, pos=pos, chips=pcs, en=en)
    return out, errs
def check(path):
    rd, errs = parse(path)
    verses = sorted({k[:3] for k in rd})
    for b, c, v in verses:
        for o, w in surf.execute("SELECT token_ordinal, word_raw FROM surface_occurrences WHERE source='HEB' AND book_id=? AND chapter=? AND verse=?", (b, c, v)):
            if not re.search('[\U00010900-\U0001091F]', w or ''): continue
            r = rd.get((b, c, v, o))
            if not r: errs.append(f'{b}:{c}:{v} word {o} {w}: no line'); continue
            if r['w'] != w: errs.append(f'{b}:{c}:{v} word {o}: text has {w}, line has {r["w"]}')
    for (b, c, v, o), r in rd.items():
        at = f'{b}:{c}:{v} word {o} {r["w"]}'
        if ''.join(p[0] for p in r['chips']) != r['w']: errs.append(f'{at}: chips spell {"".join(p[0] for p in r["chips"])}')
        heads = [p for p in r['chips'] if p[1] in ('ROOT', 'NAME', 'WORD')]
        if len(heads) != 1: errs.append(f'{at}: needs exactly one ROOT/NAME/WORD piece')
        for p in r['chips']:
            if p[1] not in LAB: errs.append(f'{at}: unknown label "{p[1]}"')
        if r['pos'] not in POS: errs.append(f'{at}: unknown part of speech "{r["pos"]}"')
        if r['sn'] == '-' and heads and heads[0][1] == 'NAME': continue   # a name Strong's never numbered (Pilate, Caesar)
        if re.match(r'^H900\d$', r['sn']): continue   # 𐤋𐤅 "to him", 𐤁𐤄 "in it": the preposition's grammar code (H9001-H9009)
        if not re.match(r'^H\d+[a-z]?$', r['sn']) or r['sn'] not in ROOTS: errs.append(f'{at}: {r["sn"]} is not a Strong\'s number with a root'); continue
        if heads and heads[0][1] != 'NAME':
            wr, cr = skel(heads[0][0]), skel(ROOTS[r['sn']])
            # a later-Hebrew word Strong's lacks: allowed when a note in this chapter names it (its root piece)
            noted = any(heads[0][0] in t for k, ts in getattr(parse, 'notes', {}).items() if k.startswith(f'{b}:{c}:') for t in ts)
            if not (subseq(wr, cr) or subseq(cr, wr)) and not noted: errs.append(f'{at}: root piece {heads[0][0]} does not fit {r["sn"]} {ROOTS[r["sn"]]}')
        if not r['en']: errs.append(f'{at}: no English')
    return rd, errs
if __name__ == '__main__':
    bad = 0
    for p in sys.argv[1:]:
        rd, errs = check(p)
        for e in errs: print(f'{os.path.basename(p)}: {e}')
        print(f'{os.path.basename(p)}: {len(rd)} words, {len(errs)} problem(s)')
        bad += len(errs)
    sys.exit(1 if bad else 0)
