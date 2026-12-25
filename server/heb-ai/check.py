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
    # 2026-12-25 (Luke 11:2 "ABan ([I] Son)" for "Our Father"): gen.py filed 96,000 letter-fit guesses as "readings". Refused here:
    # an Aramaic number, English that is only the chip labels glued together, and a chapter that disagrees with the
    # Greek-confirmed readings (really read chapters agree 95.7-100%, generated ones 26-73%). build-surface-index.js asks it again.
    ara = aramaic()
    for (b, c, v, o), r in rd.items():
        if r['sn'] in ara: errs.append(f'{b}:{c}:{v} word {o} {r["w"]}: {r["sn"]} is an Aramaic number — the HEB edition is Hebrew (lexicon/heb-not-aramaic.json)')
        if re.search(r'\b(she/it|he/it)\b', r['en'], re.I) or re.search(r' - (our|his|her|their|plural|feminine)\b', r['en']): errs.append(f'{b}:{c}:{v} word {o} {r["w"]}: "{r["en"]}" is chip labels, not what the word says in this verse')
    sp = os.path.join(SERVER, 'heb-settled.db')
    if os.path.exists(sp):
        st = sqlite3.connect(f'file:{sp}?immutable=1', uri=True); tally = collections.defaultdict(lambda: [0, 0])
        for (b, c, v, o), r in rd.items():
            q = st.execute('SELECT s, e FROM occ WHERE k=?', (f'{b}|{c}|{v}|{o}',)).fetchone()
            if not q or q[1] not in ('greek', 'hand'): continue
            sn = (st.execute('SELECT strongs FROM surf WHERE k=?', (q[0],)).fetchone() or [''])[0]
            if sn: tally[(b, c)][0] += 1; tally[(b, c)][1] += sn == r['sn']
        for (b, c), (n, ok) in tally.items():
            if n >= 12 and ok / n < 0.92: errs.append(f'{b}:{c}: agrees with the Greek-confirmed reading on only {ok} of {n} words ({100 * ok // n}%, needs 92%) — read it again, word by word')
    return rd, errs
def aramaic():
    d = json.load(open(os.path.join(SERVER, 'strongs-hebrew-paleo.json'), encoding='utf-8'))
    used = {'H1886', 'H192', 'H218', 'H3448', 'H3778', 'H3964', 'H5020', 'H6032', 'H6676', 'H7983', 'H8512', 'H8160'}   # in the Hebrew text too; H8160 "hour" has no Hebrew number
    return {k for k, e in d.items() if k not in used and re.search('aramaic', f"{e.get('derivation') or ''} {e.get('strongs_def') or ''}", re.I)}
if __name__ == '__main__':
    bad = 0
    for p in sys.argv[1:]:
        rd, errs = check(p)
        for e in errs: print(f'{os.path.basename(p)}: {e}')
        print(f'{os.path.basename(p)}: {len(rd)} words, {len(errs)} problem(s)')
        bad += len(errs)
    sys.exit(1 if bad else 0)
