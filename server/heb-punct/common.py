# Shared helpers for the Hebrew punctuation + quotation pass (server/heb-punct).
# The Hebrew the READER shows is the source: BHS (tokens_bhs, Masoretic numbering) for
# canon 1-39, the HEB edition (tokens_nt) for every other book. Marks are keyed by the
# token ORDINAL inside its own (Masoretic / HEB) verse, so they survive any change in how
# the display folds tokens into words.
import json, os, re, sqlite3, hashlib

HERE = os.path.dirname(os.path.abspath(__file__))
SERVER = os.path.dirname(HERE)
OUT_STORE = os.path.join(SERVER, 'lexicon', 'heb-punctuation')

def open_ro(name):
    return sqlite3.connect(f'file:{os.path.join(SERVER, name)}?immutable=1', uri=True)

# Same rule as server.js groupSurfaceTokens isParticle: a preposition / conjunction /
# article with no affix (and the interrogative 𐤄) is drawn as part of the next word.
HAS_AFFIX = re.compile(r'\b(?:prs|pfm|vbs|nme|vbe|uvf)=(?!absent\b|none\b)')
def is_particle(pos, morph, raw):
    if pos == 'inrg' and raw == '𐤄': return True
    if pos not in ('prep', 'conj', 'art'): return False
    return not HAS_AFFIX.search(morph or '')

PALEO_RE = re.compile('[\U00010900-\U00010915]')
def letters(s): return ''.join(PALEO_RE.findall(s or ''))

def book_order():
    d = json.load(open(os.path.join(SERVER, 'book-order.json'), encoding='utf-8'))
    return [e['id'] for e in d['order'] if isinstance(e, dict) and 'id' in e]

def book_meta(cdb):
    """canon_id -> short code + name (from the ENG rows / book-order)."""
    codes = {}
    for cid, code in cdb.execute("select canon_id, min(code) from verses where corpus='ENG' and canon_id is not null group by canon_id"):
        codes[cid] = code
    return codes

def source_for(canon):
    return 'BHS' if 1 <= canon <= 39 else 'HEB'

def verse_rows(cdb, canon):
    """{(ch, v): [(ord, raw, pos, morph, sn)]} in the token table the reader uses."""
    if source_for(canon) == 'BHS':
        q = "select chapter, verse, token_ordinal, word_raw, pos, morph, strongs from tokens_bhs where book_id=? order by chapter, verse, token_ordinal"
    else:
        q = "select chapter, verse, token_ordinal, word_raw, pos, morph, strongs from tokens_nt where book_id=? order by chapter, verse, token_ordinal"
    out = {}
    for ch, v, o, raw, pos, morph, sn in cdb.execute(q, (canon,)):
        out.setdefault((ch, v), []).append((o, raw or '', pos or '', morph or '', sn or ''))
    return out

def group_words(rows):
    """Display words of one verse: [{'ords': [..], 'raw': paleo, 'maqaf': bool, 'inner': {ord,..}}] —
    particles fold into the next word; a maqaf after a whole word sets 'maqaf', one after a folded
    particle goes in 'inner'; other punctuation rows (sof pasuq …) are dropped (this pass writes the
    verse's punctuation itself)."""
    words, pending, inner = [], [], set()
    for o, raw, pos, morph, sn in rows:
        if pos == 'punct' or not letters(raw):
            if '־' in raw:
                if pending: inner.add(pending[-1][0])
                elif words: words[-1]['maqaf'] = True
            continue
        pending.append((o, raw))
        if is_particle(pos, morph, raw):
            continue
        words.append({'ords': [p[0] for p in pending], 'raw': ''.join(p[1] for p in pending), 'maqaf': False, 'inner': inner})
        pending, inner = [], set()
    if pending:
        words.append({'ords': [p[0] for p in pending], 'raw': ''.join(p[1] for p in pending), 'maqaf': False, 'inner': inner})
    return words

def verse_sig(words):
    """Fingerprint of a verse's words (letters + ordinals): a stored verse whose tokens changed is stale."""
    s = '|'.join(f"{','.join(map(str, w['ords']))}:{letters(w['raw'])}" for w in words)
    return hashlib.sha1(s.encode('utf-8')).hexdigest()[:12]

# ---- reading forms + glosses from the baked surface index (context for the sheet only) ----
_surf = None
def surf_lookup():
    global _surf
    if _surf is None:
        sdb = open_ro('surface-index.db')
        _surf = {}
        for src, raw, sn, pos, morph, comps in sdb.execute("select source, word_raw, strongs, pos, morph, components from token_surfaces"):
            _surf[(src, raw, sn or '', pos or '', morph or '')] = comps
    return _surf

BR = re.compile(r'[\[\]]')
_occ = {}
def occ_lookup(source, canon):
    """{(ch, v, ord): surface key} — the reading the reader actually shows for that token."""
    k = (source, canon)
    if k not in _occ:
        sdb = open_ro('surface-index.db')
        _occ[k] = {(ch, v, o): (source, raw, sn or '', pos or '', morph or '') for raw, sn, pos, morph, ch, v, o in sdb.execute(
            "select word_raw, strongs, pos, morph, chapter, verse, token_ordinal from surface_occurrences where source=? and book_id=?", (source, canon))}
    return _occ[k]

VOWEL = re.compile('[aeiouAEIOU]')
def word_reading(source, rows_of_word, canon=None, ch=None, v=None, inner=()):
    """(translit, gloss) for one display word from its tokens' baked components."""
    tr, gl = [], []
    S = surf_lookup()
    occ = occ_lookup(source, canon) if canon else {}
    for i, (o, raw, pos, morph, sn) in enumerate(rows_of_word):
        key = occ.get((ch, v, o)) or (source, raw, sn, pos, morph)
        cj = S.get(key)
        last_tok = i == len(rows_of_word) - 1
        if not cj:
            tr.append(letters(raw) + ('-' if o in inner else '')); continue
        try: comps = json.loads(cj)
        except Exception: comps = []
        comps = [c for c in comps if not c.get('isMark')]
        for j, c in enumerate(comps):
            t = c.get('translit') or ''
            # a standalone particle was baked in its final form ("W", "H", "Sh"); inside a word it reads Wa / Ha / Sha
            if t and not VOWEL.search(t) and not (last_tok and j == len(comps) - 1): t += 'a'
            if j == len(comps) - 1 and o in inner: t += '-'
            tr.append(t[:1].upper() + t[1:] if j == 0 or not c.get('css', '').startswith(('nme', 'prs', 'vbe', 'uvf', 'mod-suff')) else t)
            g = (c.get('translation') or '').strip()
            if c.get('css') in ('root', 'mod-nmpr') and g and not PALEO_RE.search(g):
                gl.append(BR.sub('', g))
            elif g and c.get('css') not in ('root', 'mod-nmpr') and len(g) < 20:
                gl.append(g if g.startswith('[') else f'[{g}]')
    return ''.join(tr), ' '.join(gl)

PAIR = re.compile(r"(\S+) \(([^()]*)\)")
def english_only(s):
    """'achar (next) yawam (day)' -> 'next day' (earlier renders saved as text_src)."""
    if not s or s.count('(') < 3: return s or ''
    return PAIR.sub(lambda m: m.group(2) or m.group(1), s)

_web = None
def web_english():
    """{(canon, site ch, site v): WEB English} from web-strongs.jsonl (books in canon order 1-39)."""
    global _web
    if _web is None:
        _web, order = {}, []
        for l in open(os.path.join(SERVER, 'web-strongs.jsonl'), encoding='utf-8'):
            d = json.loads(l)
            if d['code'] not in order: order.append(d['code'])
            _web[(order.index(d['code']) + 1, d['chapter'], d['verse'])] = d.get('text') or ''
    return _web

_sitemap = None
def ot_site_keys(b, c, v):
    global _sitemap
    if _sitemap is None:
        p = os.path.join(HERE, 'ot-site-map.json')
        _sitemap = json.load(open(p)) if os.path.exists(p) else {}
    return [tuple(x) for x in _sitemap.get(f'{b}:{c}:{v}', [[b, c, v]])]

def english_for(cdb, canon):
    """{(ch, v): English with its quotation marks} — a guide only, never the source of truth.
    OT: the row as loaded (Masoretic numbering, the WEB's punctuation and quotes).
    Others: the original English (text_src)."""
    out = {}
    if canon <= 39:
        W = web_english()
        for (ch, v) in verse_rows(cdb, canon):
            out[(ch, v)] = ' '.join(W.get(k, '') for k in ot_site_keys(canon, ch, v)).strip()
        return out
    cols = "coalesce(nullif(text_src,''), text)"
    for ch, v, t in cdb.execute(f"select chapter, verse, {cols} from verses where corpus='ENG' and canon_id=?", (canon,)):
        try: key = (int(ch), int(float(v)))
        except Exception: continue
        out[key] = english_only(t or '')
    return out

# ---- the line a worker writes ----------------------------------------------------------
# "GEN 1:3 | WaYaAmar Alahayam, “YaHayah Awar,” WaYaHayah-Awar."  — the sheet's HE line with marks added.
LINE = re.compile(r'^\s*([^|]+?)\s+(\d+):(\d+)\s*\|\s*(.*?)\s*$')
OPENERS = '“‘('
MARKS = set(',;:.?!—…“”‘’()')
def key(s): return re.sub(r'[^\w]', '', s or '').lower()

def place_marks(text, words):
    """Marks of a punctuated line -> ({word index: before}, {word index: after}).
    The line's letters must be exactly the words' letters (spaces / hyphens / case don't matter)."""
    keys = [key(w['t']) for w in words]
    want = ''.join(keys)
    got = key(text)
    if got != want:
        n = next((i for i in range(min(len(got), len(want))) if got[i] != want[i]), min(len(got), len(want)))
        raise ValueError(f"words differ from the HE line near “…{want[max(0,n-12):n+12]}…” (you wrote “…{got[max(0,n-12):n+12]}…”)")
    ends, pos = [], 0
    for k in keys:
        pos += len(k); ends.append(pos)
    def word_at(p):          # word containing the letter at position p
        for i, e in enumerate(ends):
            if p < e: return i
        return len(ends) - 1
    before, after, pos = {}, {}, 0
    for ch in text:
        if key(ch):
            pos += 1; continue
        if ch not in MARKS: continue          # spaces, hyphens
        if ch in OPENERS or pos == 0:
            i = word_at(pos); before[i] = before.get(i, '') + ch
        else:
            i = word_at(pos - 1); after[i] = after.get(i, '') + ch
    return before, after
