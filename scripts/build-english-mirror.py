#!/usr/bin/env python3
"""
build-english-mirror.py — the reader's "common English" mirror (fieldy, 2026-12-13):
"on the right, just one option that has the equivalent english verses and generated english (kjv-ish)
translation ... so I have an option to see a full english corpus of what I should agree with my
translations when they are done" / "this is not maintained or translated by the author maintaining the
BLD version it is only available as a cross reference".

Writes tables `mirror` + `mirror_sources` INTO server/versions.db (build-compare-versions.py drops only
its own two tables, so the mirror survives a rebuild of the versions; run this again after one).
Keyed by the SITE's (canon_id, chapter, verse) — the numbers translation.db uses.

Per verse, in this order:
  1. KJV 1769 (+Apocrypha) from versions.db — every book 1-66 (the site already numbers the OT the
     English way); an Apocrypha chapter only when its verses line up with the site's (the verse's
     loaded English, where there is one, shares words with the KJV verse).
     Letter of Jeremiah = KJV Baruch 6.
  2. The English the book was loaded with (corpus.db ENG text_src), cleaned back to plain English:
     a "translit (English)" pair left by an old pass becomes its English, a transliterated name its
     English name (name-map-expanded.json reversed, the KJV's own spelling preferred).
  3. A verse with no English anywhere (the Hebrew-only verses) gets a row from
     server/lexicon/english-mirror-fill.json if one was written ("claude" source), else none —
     the reader shows the gap; server/english-mirror-gaps.txt lists them.

USAGE  python scripts/build-english-mirror.py [server dir] [--out versions.db]
Read-only on corpus.db / translation.db.
"""
import sqlite3, json, os, re, sys, shutil, tempfile, collections

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
SERVER = ARGS[0] if ARGS else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'server')
OUT = os.path.join(SERVER, 'versions.db')
if '--out' in sys.argv: OUT = sys.argv[sys.argv.index('--out') + 1]
os.environ.setdefault('SQLITE_TMPDIR', '/dev/shm' if os.path.isdir('/dev/shm') else tempfile.gettempdir())

def ro(name):
    c = sqlite3.connect(f'file:{os.path.join(SERVER, name)}?immutable=1', uri=True)
    c.execute('PRAGMA temp_store=MEMORY')
    return c

SOURCES = [
    ('kjv', 'King James Version (1769)', 'with the Apocrypha; public domain'),
    ('web', 'World English Bible', 'public domain'),
    ('whiston', 'Josephus, translated by William Whiston (1737)', 'public domain, via the Perseus Digital Library'),
    ('ai-geez', "AI translation (Claude) from the Ge'ez", 'made for this site'),
    ('ai-heb', 'AI translation (Claude) from the Hebrew', 'made for this site'),
    ('pd', 'The public-domain English this book was loaded from', ''),
    ('claude', 'AI translation (Claude), in the manner of the KJV', 'for verses with no other English'),
]

def src_kind(src):
    s = src or ''
    if s.startswith('ebible:eng-web') or s.startswith('paleo-studio:odes'): return 'web'
    if s.startswith('perseus:tlg0526'): return 'whiston'
    if s == 'paleo-studio:ai-original-translation': return 'ai-geez'
    if s == 'paleo-studio:jasher-from-hebrew': return 'ai-heb'
    return 'pd'

# ── English vocabulary (every word any public-domain version uses) + KJV spellings of names ──
ver = ro('versions.db')
vocab_lower, kjv_count = set(), collections.Counter()
WORD = re.compile(r"[A-Za-z][A-Za-z'’]*")
for (t, v) in ver.execute("SELECT text, version FROM verses"):
    for w in WORD.findall(t or ''):
        vocab_lower.add(w.lower())
        if v == 'KJV': kjv_count[w] += 1

nm = json.load(open(os.path.join(SERVER, 'name-map-expanded.json'), encoding='utf-8'))
rev = collections.defaultdict(list)            # transliteration -> English candidates
for sect in ('single', 'phrases', 'theonyms'):
    for eng, tr in nm.get(sect, {}).items():
        if eng != tr and ' ' not in tr: rev[tr].append(eng)
def best_english(tr):
    c = rev.get(tr)
    if not c: return None
    return max(c, key=lambda e: (kjv_count[e], -len(e)))
REV = {tr: best_english(tr) for tr in rev}
# older spellings of a compound name still in loaded text: "Ach-Ab" was written "Achaab" / "Achab"
for tr, e in list(REV.items()):
    if '-' in tr and e:
        a, b = tr.split('-', 1)
        for joined in (a + b.lower(), a + 'a' + b.lower()):
            REV.setdefault(joined, e)
# lowercase term transliterations an old pass wrote without a gloss ("the thawarah") -> English
term_rev = collections.defaultdict(list)
REV['Yahawah'] = 'LORD'; REV['Alahayam'] = 'God'; REV['Adanay'] = 'Lord'

translit_set = {tr.lower() for tr in rev}
wm = json.load(open(os.path.join(SERVER, 'word-map.json'), encoding='utf-8'))
for k in ('terms', 'names', 'peoples', 'divine'):
    for eng, v in (wm.get(k) or {}).items():
        if isinstance(v, str):
            translit_set.add(v.lower())
            if k == 'terms': term_rev[v.lower()].append(eng)
tf = os.path.join(SERVER, 'term-forms.txt')
if os.path.exists(tf):
    for line in open(tf, encoding='utf-8'):
        line = line.split('#')[0].split()
        if len(line) >= 2:
            translit_set.add(line[1].lower()); term_rev[line[1].lower()].append(line[0])
TERM_REV = {tr: max(es, key=lambda e: (kjv_count[e], -len(e))) for tr, es in term_rev.items()}

PALEO = re.compile('[\U00010900-\U0001091F]')
PAIR = re.compile(r"\b([A-Za-z][A-Za-z'’-]*) \(([^()]{1,60})\)")
CAPWORD = re.compile(r"\b([A-Z][a-z]+(?:-[A-Z][a-z]+)*)\b")
stats = collections.Counter()

def is_translit(tr):
    t = tr.lower()
    if t in translit_set: return True
    return t.replace('’', "'") not in vocab_lower and t.split('-')[0] not in vocab_lower

def clean(text, dirty=False):
    t = text or ''
    def pair(m):
        tr, gl = m.group(1), m.group(2).strip()
        if tr.lower() == gl.lower(): return tr                    # "Gath (Gath)"
        if PALEO.search(gl) or '[' in gl:
            stats['pair-paleo'] += 1
            e = REV.get(tr)
            return e if e else tr
        if not is_translit(tr):
            # a book an old pass glossed word by word: "man (according)", "day (sufficient)" — the
            # word before a one- or two-word gloss is the pin, not English (real asides are longer)
            if not (dirty and tr[:1].islower() and len(gl.split()) <= 2 and not gl[:1].isupper()):
                return m.group(0)
        stats['pair-unwrapped'] += 1
        g = gl.split(' / ')[0].strip()
        if tr[:1].isupper() and g[:1].islower():
            before = t[:m.start()].rstrip()
            if not before or before[-1] in '.!?"“‘(':
                g = g[0].upper() + g[1:]
        return g
    t = PAIR.sub(pair, t)
    def name(m):
        w = m.group(1)
        if w.lower() in vocab_lower: return w
        e = REV.get(w)
        if not e: return w
        stats['name'] += 1
        if w == 'Yahawah':
            prev = t[:m.start()].rstrip().split(' ')[-1].lower() if t[:m.start()].strip() else ''
            if prev not in ('the', 'o', 'my', 'our', 'thy', 'your'): return 'the LORD'
        return e
    t = CAPWORD.sub(name, t)
    def term(m):
        w = m.group(0)
        if w in vocab_lower: return w
        e = TERM_REV.get(w)
        if e: stats['term'] += 1; return e
        return w
    t = re.sub(r"\b[a-z]+\b", term, t)
    t = PALEO.sub('', t)
    t = re.sub(r'\(\s*\)', '', t)
    t = re.sub(r'[ \t]+', ' ', t).replace(' ,', ',').replace(' .', '.').strip()
    return t

STOP = set('the and of to in that he his him they them it a for unto shall be is was with not all their i me my which as but from on by this are have were you your thou thee thy ye there when so what who upon at or an will one also then now had did said'.split())
def content(t):
    return {w[:5] for w in (x.lower() for x in WORD.findall(t or '')) if w not in STOP and len(w) > 2}
def sim(a, b):
    A, B = content(a), content(b)
    if not A or not B: return 0.0
    return len(A & B) / min(len(A), len(B))

# ── the site's verses ──
tr = ro('translation.db')
site = collections.defaultdict(lambda: collections.defaultdict(list))
for b, c, v in tr.execute("SELECT book_id, chapter, verse FROM translations WHERE verse > 0"):
    site[b][c].append(v)

kjv = collections.defaultdict(dict)            # (canon, chapter) -> {verse: text}
for c, ch, v, t in ver.execute("SELECT canon_id, chapter, verse, text FROM verses WHERE version='KJV'"):
    kjv[(c, ch)][v] = t
for v, t in list(kjv.get((74, 6), {}).items()):     # Letter of Jeremiah = KJV Baruch 6
    kjv[(75, 1)][v] = t

corp = ro('corpus.db')
loaded = {}
for c, ch, v, ts, s in corp.execute("SELECT canon_id, chapter, verse, text_src, src FROM verses WHERE corpus='ENG' AND canon_id IS NOT NULL"):
    try: loaded[(c, int(ch), int(v))] = (ts or '', s)
    except (TypeError, ValueError): pass

fill = {}
fp = os.path.join(SERVER, 'lexicon', 'english-mirror-fill.json')
if os.path.exists(fp):
    for k, t in json.load(open(fp, encoding='utf-8')).get('verses', {}).items():
        b, c, v = map(int, k.split(':')); fill[(b, c, v)] = t

# a book an old pass glossed word by word (Josephus, the Works Library …): >= 1 pair per 3 verses
pairs_in = collections.Counter(); verses_in = collections.Counter()
for (b, c, v), (ts, s) in loaded.items():
    verses_in[b] += 1; pairs_in[b] += len(PAIR.findall(ts))
DIRTY = {b for b in verses_in if pairs_in[b] >= verses_in[b] / 3}

rows, gaps = [], collections.defaultdict(list)
for b in sorted(site):
    for c in sorted(site[b]):
        vs = sorted(site[b][c])
        K = kjv.get((b, c), {})
        use_kjv = False
        if K and b <= 66:
            use_kjv = True
        elif K:
            pairs = [(loaded.get((b, c, v), ('', ''))[0], K[v]) for v in vs if v in K and loaded.get((b, c, v), ('', ''))[0].strip()]
            agree = sum(1 for a, k in pairs if sim(a, k) >= 0.2)
            use_kjv = bool(pairs) and agree >= 0.7 * len(pairs) and sum(1 for v in vs if v in K) >= 0.6 * len(vs)
            stats['apoc-chapter-kjv' if use_kjv else 'apoc-chapter-loaded'] += 1
        for v in vs:
            if use_kjv and v in K:
                rows.append((b, c, v, K[v].strip(), 'kjv')); stats['kjv'] += 1; continue
            ts, s = loaded.get((b, c, v), ('', None))
            if ts.strip():
                t = ts.strip() if src_kind(s) == 'ai-heb' else clean(ts, b in DIRTY)   # plain English already
                if t:
                    rows.append((b, c, v, t, src_kind(s))); stats[src_kind(s)] += 1; continue
            if (b, c, v) in fill:
                rows.append((b, c, v, fill[(b, c, v)], 'claude')); stats['claude'] += 1; continue
            gaps[b].append((c, v)); stats['gap'] += 1

# ── write into versions.db (via a temp copy: the mounted folder can't take SQLite's journal) ──
tmp = os.path.join(tempfile.mkdtemp(), 'versions.db')
shutil.copyfile(OUT, tmp)
w = sqlite3.connect(tmp)
w.executescript("""
  DROP TABLE IF EXISTS mirror; DROP TABLE IF EXISTS mirror_sources;
  CREATE TABLE mirror (canon_id INTEGER, chapter INTEGER, verse INTEGER, text TEXT, source TEXT,
                       PRIMARY KEY (canon_id, chapter, verse)) WITHOUT ROWID;
  CREATE TABLE mirror_sources (id TEXT PRIMARY KEY, label TEXT, note TEXT);
""")
w.executemany('INSERT INTO mirror VALUES (?,?,?,?,?)', rows)
w.executemany('INSERT INTO mirror_sources VALUES (?,?,?)', SOURCES)
w.commit(); w.execute('VACUUM'); w.close()
shutil.copyfile(tmp, OUT)

names = {}
try: names = {b['id']: b['name'] for b in json.load(open(os.path.join(SERVER, 'book-order.json')))['order']}
except Exception: pass
with open(os.path.join(SERVER, 'english-mirror-gaps.txt'), 'w', encoding='utf-8') as f:
    f.write(f"# verses with no English in the mirror ({stats['gap']:,}) — the worklist for english-mirror-fill.json\n")
    for b in sorted(gaps, key=lambda x: -len(gaps[x])):
        f.write(f"\n{b} {names.get(b, '')}: {len(gaps[b])}\n  " + ' '.join(f'{c}:{v}' for c, v in gaps[b]) + '\n')
print(f"mirror: {len(rows):,} verses -> {OUT}  (glossed-word books cleaned harder: {len(DIRTY)})")
for k in ('kjv', 'web', 'whiston', 'ai-geez', 'ai-heb', 'pd', 'claude', 'gap', 'apoc-chapter-kjv', 'apoc-chapter-loaded', 'pair-unwrapped', 'pair-paleo', 'name', 'term'):
    print(f"  {k}: {stats[k]:,}")
