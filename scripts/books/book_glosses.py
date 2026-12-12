#!/usr/bin/env python3
"""
book_glosses.py - glosses for the PRINTED lexicon only (fieldy 2026-12-12: "this book needs to have glosses for every entry").

The site never reads this. His lexicon (lexicon.json / homographs.json / hebrew-extra) stays the only source of truth in the app;
the book takes his gloss whenever he has one and only falls back to server/book-glosses.json for an entry he has not glossed yet.

server/book-glosses.json:
  "reviewed": { "H3045": "Know / Perceive", ... }   glosses read and written by hand (never rewritten by this script)
  "drafted":  { "H1": "...", ... }                   drafted from the Strong's dictionary by draft() below (rewritten on every run)

Style (his lexicon's): plain words, a capital first letter, meanings separated by " / " ("Strange / Stranger", "Cease / Stop"),
a verb as its bare form ("Gather", "Reject"), a name as its English name ("Zerubbabel").

    python scripts/books/book_glosses.py            # redraft every Strong's number, keep "reviewed"
    python scripts/books/book_glosses.py --show H3045 H120
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))


def server_dir():
    for d in (os.environ.get('BOOKS_SERVER_DIR'), os.path.join(REPO, 'server'), '/app/server'):
        if d and os.path.exists(os.path.join(d, 'strongs-hebrew-expanded.json')):
            return d
    return os.path.join(REPO, 'server')


STOP_SENSE = re.compile(r'\b(figuratively|by implication|by extension|specifically|especially|also|hence|causatively|'
                        r'used in|often|usually|mostly|generally|in a great variety|whether|including|by euphemism|'
                        r'euphemistically|abstractly|concretely|collectively|literally|by analogy|reflexively|'
                        r'intensively|in a good|in a bad|as a|denominative)\b', re.I)
JUNK = re.compile(r'^(a|an|the|to|be|or|and|of|any|some|one|i\.e\.)$', re.I)
NAME_KIND = re.compile(r'\b(Israelite|Israelitess|place|name|son|daughter|king|wife|mother|father|brother|Edomite|Levite|'
                       r'Canaanite|Egyptian|Persian|Babylonian|Philistine|Syrian|Moabite|Ammonite|Arab|chief|prince|'
                       r'region|mountain|river|town|city|stream|people|tribe|nation|country|district|idol|deity|god|'
                       r'goddess|eunuch|priest|prophet|man|woman|descendant|inhabitant|Gentile|Hittite)\b')


def _clean(s):
    s = re.sub(r'\[(?:idiom|phrase)\]\s*', '', s)
    s = re.sub(r'\([^()]*$', '', s)          # an unclosed "(leave" at the end
    s = re.sub(r'^[^()]*\)', '', s) if s.count(')') > s.count('(') else s
    s = re.sub(r'\([^()]*\)', '', s)
    s = re.sub(r'\([^()]*\)', '', s)
    s = s.replace('(', '').replace(')', '')
    s = re.sub(r'\s+', ' ', s).strip(' .,;:-')
    return s


def _cap(w):
    return w[:1].upper() + w[1:] if w else w


def _uniq(items, n):
    out, seen = [], set()
    for it in items:
        k = re.sub(r'[^a-z]', '', it.lower())
        k2 = k[:-1] if k.endswith('s') else k
        if not k or k in seen or k2 in seen:
            continue
        seen.add(k); seen.add(k2)
        out.append(it)
        if len(out) >= n:
            break
    return out


def _senses_from_def(d):
    d = d or ''
    d = re.sub(r'[{}]', '', d)
    for _ in range(2):
        d = re.sub(r'^\s*(properly|probably|perhaps|apparently|literally|primarily|originally|figuratively|'
                   r'causatively|intensively|reflexively|abstractly|concretely)\s*,?\s*', '', d, flags=re.I)
    clauses = [c for c in re.split(r';', d) if c.strip()]
    main = clauses[0] if clauses else ''
    if re.match(r'\s*(a|an)?\s*(cardinal|ordinal) number\s*$', main, re.I) and len(clauses) > 1:
        main = clauses[1]
    if re.search(r'\bi\.e\.', main):
        before, after = re.split(r'\bi\.e\.', main, 1)
        b = _clean(before)
        # "ruddy i.e. a human being" -> the i.e. part; "to pluck off, i.e. divest" -> keep both
        main = (b + ', ' + after) if b.lower().startswith('to ') and len(b.split()) <= 4 else after
    m = STOP_SENSE.search(main)
    if m and m.start() > 3:
        main = main[:m.start()]
    main = _clean(main)
    parts = re.split(r',|\bor\b(?![^()]*\))|\band\b', main)
    out, verb = [], bool(re.match(r'\s*to\s', main))
    for p in parts:
        p = _clean(p)
        p = re.sub(r'^(to be|to)\s+', '', p, flags=re.I) if verb else re.sub(r'^(a|an|the)\s+', '', p, flags=re.I)
        p = re.sub(r'^(a|an|the|be)\s+', '', p, flags=re.I)
        p = p.strip()
        if not p or JUNK.match(p) or len(p.split()) > 4 or not re.search('[a-z]', p):
            continue
        out.append(p)
    return out


def _senses_from_kjv(k):
    k = k or ''
    k = re.sub(r'Compare.*$', '', k)
    k = re.sub(r'See .*$', '', k)
    items = []
    for p in k.split(','):
        p = re.sub(r'\[(?:idiom|phrase)\]', '', p)
        p = re.sub(r'\(-[^)]*\)', '', p)        # wise(-ly)
        p = re.sub(r'\([^)]*\)', '', p)
        p = re.sub(r'\s+', ' ', p).strip(' .;:-')
        if not p or len(p.split()) > 3 or JUNK.match(p) or not re.search('[a-zA-Z]', p):
            continue
        items.append(p)
    return items


def is_name(e):
    d = (e.get('strongs_def') or '').strip()
    k = (e.get('kjv_def') or '').strip()
    if re.match(r'^[A-Z][\w\'-]*', d) and not re.match(r'^(I|O)\b', d):
        return True
    if re.match(r'^(a|an|the)\s+[A-Z]', d) and re.match(r'^[A-Z]', k):   # "a Mithnite" / "the Gileadite"
        return True
    if re.match(r'^[A-Z][a-z]', k) and len(k.split(',')) <= 3 and NAME_KIND.search(d) and not re.search(r'\bto\b', d[:4]):
        return all(re.match(r'^\s*[A-Z]', x) for x in k.rstrip('.').split(','))
    return False


def name_gloss(e):
    k = re.split(r'\.(?:\s|$)', e.get('kjv_def') or '')[0]     # "Gath., house, holy" / "Mattithiah. n": stray words after the list
    k = re.sub(r'\(.*?\)', '', k)
    k = re.sub(r'Compare.*$|See .*$|\[.*?\]', '', k)
    names = [x.strip(' .;') for x in re.split(r'[,;]', k) if re.match(r'\s*[A-Z]', x)]
    names = [re.sub(r'\s+', ' ', n) for n in names if n]
    if not names:
        names = [re.split(r'[,(]', e.get('strongs_def') or '')[0].strip()]
    def sk(n):   # Jehoshua / Jehoshuah, Abida / Abidah, Mehujael / Mehijael: spellings of one name
        return re.sub(r'(.)\1', r'\1', re.sub(r'h', '', n.lower()))[:5]
    out, seen = [], set()
    for n in names:
        if sk(n) in seen:
            continue
        seen.add(sk(n)); out.append(n)
    return ' / '.join(out[:2])


def draft(e):
    """One Strong's entry -> a short gloss in his lexicon's style ('' when nothing usable)."""
    if not e:
        return ''
    if is_name(e):
        return name_gloss(e)
    senses = _senses_from_def(e.get('strongs_def'))
    kjv = _senses_from_kjv(e.get('kjv_def'))
    if not senses:
        senses = kjv[:2]
    elif len(senses) == 1 and kjv:
        # one dictionary sense: add a KJV rendering the dictionary itself also uses (the KJV list is alphabetical,
        # so its first item says nothing about the word)
        s0 = senses[0].lower()
        full = (e.get('strongs_def') or '').lower()
        extra = [x for x in kjv if x.lower() not in s0 and s0 not in x.lower()
                 and re.search(r'\b' + re.escape(x.lower()[:max(4, len(x) - 2)]), full)]
        if extra and len(senses[0].split()) <= 2:
            senses.append(extra[0])
    tidy = []
    for x in senses:
        x = re.sub(r'^(i\.e\.?|probably|perhaps|apparently|especially|by anal\.?|strictly)\s+', '', x, flags=re.I)
        x = re.sub(r'^(some|a)?\s*(kind|species|sort) of\s+', '', x, flags=re.I)
        x = re.sub(r'\b(a|the)(?=(door|journey|spell|mark|shape|bird|desert|sin|heathen)\b)', '', x)   # the dictionary's lost spaces
        x = re.sub(r'\b(for)(?=(coals|cooking)\b)', r'\1 ', x)
        if not x or re.match(r'^(i\.e|etc|by implication|used only|referring|properly|figuratively|concretely|abstractly)\b', x, re.I):
            continue
        tidy.append(x)
    out = _uniq([_cap(s) for s in (tidy or senses)], 3)
    return ' / '.join(out)


def load(path=None):
    path = path or os.path.join(server_dir(), 'book-glosses.json')
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return {'reviewed': {}, 'drafted': {}}


class BookGlosses:
    """reviewed -> drafted -> a fresh draft from the dictionary (a number added after the file was built)."""
    def __init__(self):
        d = server_dir()
        self.data = load(os.path.join(d, 'book-glosses.json'))
        try:
            with open(os.path.join(d, 'strongs-hebrew-expanded.json'), encoding='utf-8') as f:
                self.strongs = json.load(f)
        except FileNotFoundError:
            self.strongs = {}

    def get(self, sn):
        sn = 'H' + str(sn).lstrip('H')
        for key in (sn, re.sub(r'[a-z]$', '', sn)):          # H3603a -> H3603 when the letter form has no gloss
            g = self.data.get('reviewed', {}).get(key) or self.data.get('drafted', {}).get(key)
            if g:
                return g
            g = draft(self.strongs.get(key))
            if g:
                return g
        return ''


def main():
    d = server_dir()
    S = json.load(open(os.path.join(d, 'strongs-hebrew-expanded.json'), encoding='utf-8'))
    if len(sys.argv) > 2 and sys.argv[1] == '--show':
        for sn in sys.argv[2:]:
            e = S.get(sn) or {}
            print(sn, '->', draft(e), '|', e.get('strongs_def'), '||', e.get('kjv_def'))
        return
    path = os.path.join(d, 'book-glosses.json')
    cur = load(path)
    drafted = {}
    for sn, e in S.items():
        g = draft(e)
        if g:
            drafted[sn] = g
    out = {
        '_about': 'Glosses for the PRINTED lexicon only (export-corpus-books.py). The site never reads this file. '
                  'fieldy\'s lexicon/homographs win wherever he has a gloss. "reviewed" = written by hand, kept; '
                  '"drafted" = from the Strong\'s dictionary, rewritten by scripts/books/book_glosses.py.',
        'reviewed': dict(sorted(cur.get('reviewed', {}).items(), key=lambda kv: (len(kv[0]), kv[0]))),
        'drafted': drafted,
    }
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=0)
    os.replace(tmp, path)
    print(f'book-glosses.json: {len(out["reviewed"])} reviewed, {len(drafted)} drafted of {len(S)} Strong\'s numbers')


if __name__ == '__main__':
    main()
