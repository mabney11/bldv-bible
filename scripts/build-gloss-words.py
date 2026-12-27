#!/usr/bin/env python3
"""build-gloss-words.py — the English word list behind Translation Studio's gloss spelling check (src/lib/glossSpell.js).

  npm pack wordlist-english && tar xzf wordlist-english-*.tgz     (SCOWL word lists, free to use; Copyright inside)
  python scripts/build-gloss-words.py <package dir>               -> src/lib/gloss-words.txt

One word a line, all lower case, MOST USED FIRST (that order ranks the suggestions). Holds: SCOWL up to size 60, American
and British; every word the public-domain Bibles in server/versions.db use twice or more (their names, "thee", "begat");
and the app's own name spellings (name-map-expanded.json, auto-gloss-words.json). His own translations are NOT a source:
a typo saved once would then never be pointed out. His additions live in server/lexicon/spell-words.json.
The CAPITALISED lines at the end are the roots' own transliterations of up to four letters (Raih, Tzay): good only when
written with a capital. Longer transliterations are known by their shape (glossSpell.js TRANSLIT).
"""
import json, re, sqlite3, sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / 'server/rekey'))
from translit_letters import TO_TR

WORD = re.compile(r"[a-z]+(?:'[a-z]+)*")
norm = lambda s: s.replace('\u2019', "'").lower()

def translit(paleo):
    out = ''
    for i, c in enumerate(paleo):
        if c == '𐤀': out += 'a'
        elif c == '𐤏': out += 'i'
        elif c in TO_TR: out += TO_TR[c] + ('a' if i < len(paleo) - 1 else '')
        else: return ''
    return out

def main():
    pkg = Path(sys.argv[1])
    words = set('pl sg cf acc fem masc neut nom dat gen pres heb'.split())      # grammar notes in his values
    for kind in ('english', 'american', 'british'):
        for size in (10, 20, 35, 40, 50, 55, 60):
            words |= {norm(w) for w in json.loads((pkg / f'{kind}-words-{size}.json').read_text('utf8'))}
    # SCOWL lists single letters and stray pieces of contractions; only a / i / o are words on their own
    words = {w for w in words if len(w) > 1 or w in 'aio'}

    db = sqlite3.connect(f"file:{(ROOT / 'server/versions.db').as_posix()}?immutable=1", uri=True)
    n = Counter()
    for (t,) in db.execute('SELECT text FROM verses'):
        n.update(WORD.findall(norm(t or '')))
    words |= {w for w, c in n.items() if c >= 2 and len(w) > 1}

    names = json.loads((ROOT / 'server/name-map-expanded.json').read_text('utf8'))
    auto = json.loads((ROOT / 'server/lexicon/auto-gloss-words.json').read_text('utf8'))
    for s in [*names['single'].values(), *names['phrases'].values(), *names['theonyms'].values(), *names['single'], *auto]:
        words |= {w for w in WORD.findall(norm(str(s))) if len(w) > 2}

    out = sorted(words, key=lambda w: (-n[w], w))
    roots = {translit(p) for p in json.loads((ROOT / 'server/lexicon/strongs-roots.json').read_text('utf8')).values() if isinstance(p, str)}
    roots |= {'ba', 'baw', 'bak', 'lak', 'law'}                                # in it, in you, to you …
    out += sorted(r.capitalize() for r in roots if 1 < len(r) < 5 and r not in words)
    (ROOT / 'src/lib/gloss-words.txt').write_text('\n'.join(out) + '\n', 'utf8', newline='\n')
    print(f'{len(out):,} words')

main()
