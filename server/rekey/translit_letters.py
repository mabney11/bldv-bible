"""translit_letters.py — the Paleo letters a transliteration spells (the exact reverse of server.js getTranslit / CHAR_MAP).
Inside a word every letter is consonant + 'a' (aleph 'a', ayin 'i'); the word's last letter is the bare consonant.
letters('Alahayam') == '𐤀𐤋𐤄𐤉𐤌'; letters('Raashayath') == '𐤓𐤀𐤔𐤉𐤕'. Returns None when the word is not a transliteration
(an English letter the scheme never writes: e, o, u, c without h …)."""
import re
CONS = [('tz', '𐤑'), ('sh', '𐤔'), ('th', '𐤕'), ('ch', '𐤇'), ('b', '𐤁'), ('g', '𐤂'), ('d', '𐤃'), ('h', '𐤄'), ('w', '𐤅'),
        ('z', '𐤆'), ('t', '𐤈'), ('y', '𐤉'), ('k', '𐤊'), ('l', '𐤋'), ('m', '𐤌'), ('n', '𐤍'), ('s', '𐤎'), ('p', '𐤐'),
        ('q', '𐤒'), ('r', '𐤓')]
ALEPH, AYIN = '𐤀', '𐤏'
TO_TR = {p: c for c, p in CONS}

def letters(word):
    """Each side of a hyphen is a word of its own in the scheme (its last letter bare), and the hyphen stays in the Paleo
    (fieldy 2026-12-10: "proper separation in the paleo at all levels"): 'Machaway-Al' = '𐤌𐤇𐤅𐤉-𐤀𐤋'."""
    parts = [p for p in re.split(r'[-‐־]', word or '') if p]
    if len(parts) > 1:
        got = [letters(p) for p in parts]
        return None if None in got else '-'.join(got)
    w = re.sub(r"['’]", '', word or '').lower()
    if not w or not re.fullmatch(r'[a-z]+', w):
        return None
    out, i, n = [], 0, len(w)
    while i < n:
        if w[i] == 'a':
            out.append(ALEPH); i += 1; continue
        if w[i] == 'i':
            out.append(AYIN); i += 1; continue
        for c, p in CONS:
            if w.startswith(c, i):
                i += len(c)
                if i < n and w[i] == 'a':
                    i += 1                       # the medial vowel
                    if i == n:                   # word ends "Ca": the consonant was final, the 'a' is an aleph
                        out.append(p); out.append(ALEPH); break
                elif i < n:                      # a bare consonant inside a word never happens in the scheme
                    return None
                out.append(p)
                break
        else:
            return None
    return ''.join(out)

def translit(paleo):                            # server.js getTranslit, for the round-trip test
    cs = list(paleo); s = ''
    for k, ch in enumerate(cs):
        if ch == ALEPH: s += 'a'
        elif ch == AYIN: s += 'i'
        elif ch in TO_TR: s += TO_TR[ch] + ('' if k == len(cs) - 1 else 'a')
        else: s += ch
    return s
