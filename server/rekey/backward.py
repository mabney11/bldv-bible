"""backward.py — the backward translation: an English verse -> its Hebrew words, mechanically, in English order
(fieldy 2026-12-10: "if a word exists the backwards translation should have caught it and resolved it already").

Each English word, in order:
  1. a "Word (gloss)" pair         -> the letters its transliteration spells (translit_letters.letters)
  2. and / the / in / to / as / from (and unto, into, like) -> the app's own prefix letters (server.js GRAMMAR_MAP:
     𐤅 𐤄 𐤁 𐤋 𐤊 𐤌), joined to the next Hebrew word — never a letter standing alone
  2b. my / his / her / its / our / your / their before a word -> the app's suffix letter on THAT word (𐤉 𐤅 𐤄 𐤅 𐤍𐤅 𐤊 𐤄𐤌);
     me / him / her / it / us / you / them -> the suffix on a waiting preposition ("to him" = 𐤋𐤅), else on 𐤀𐤕 (𐤀𐤕𐤅)
  3. a / an / of, and the helper verbs (be, is, was, shall, will, do, have …) -> no letter (Hebrew writes no indefinite
     article, "of" is the construct state, and tense / voice / "to be" live in the verb's own form)
  4. a name in name-map-expanded.json -> the letters of its transliteration
  5. HIS LEXICON (lexicon.json, homographs.json): a word his gloss for a root says -> that root's letters
  6. the Strong's dictionary's English renderings (kjv_def; a one-word rendering, or "to X"), only numbers that occur in the
     corpus -> that number's root letters
  in 5 and 6 the Hebrew word the corpus uses MOST wins when several say the English word
  anything else is a miss (listed, never guessed). The dictionary only picks the Hebrew word; the gloss the reader shows
  is still his lexicon's (or his placeholder).
"""
import json, os, re, collections, sqlite3
from translit_letters import letters

PAIR = re.compile(r"([^\W\d_][\w'’-]*)([‘’“”\"']*)\s+\(([^()]*)\)")
TOKEN = re.compile(r"([^\W\d_][\w'’-]*)([‘’“”\"']*)\s+\(([^()]*)\)|([A-Za-z][A-Za-z'’]*(?:-[A-Za-z][A-Za-z'’]*)*)")
PROCLITIC = {'and': '𐤅', 'the': '𐤄', 'in': '𐤁', 'into': '𐤁', 'at': '𐤁', 'by': '𐤁', 'to': '𐤋', 'unto': '𐤋', 'as': '𐤊', 'like': '𐤊', 'from': '𐤌', 'than': '𐤌'}
# the app's own small words (server.js GRAMMAR_MAP: 𐤏𐤌 with, 𐤏𐤋 upon; lexicon 𐤋𐤀 NOT)
FIXED = {'with': '𐤏𐤌', 'not': '𐤋𐤀', 'cannot': '𐤋𐤀', 'on': '𐤏𐤋', 'upon': '𐤏𐤋', 'against': '𐤏𐤋',
         # the small words, each the Hebrew word the corpus writes for it
         'for': '𐤊𐤉', 'because': '𐤊𐤉', 'when': '𐤊𐤉', 'so': '𐤊𐤍', 'thus': '𐤊𐤄', 'then': '𐤀𐤆', 'therefore': '𐤋𐤊𐤍',
         'who': '𐤀𐤔𐤓', 'whom': '𐤀𐤔𐤓', 'which': '𐤀𐤔𐤓', 'whose': '𐤀𐤔𐤓', 'that': '𐤀𐤔𐤓', 'what': '𐤌𐤄', 'why': '𐤋𐤌𐤄',
         'where': '𐤀𐤉𐤄', 'how': '𐤀𐤉𐤊', 'if': '𐤀𐤌', 'or': '𐤀𐤅', 'but': '𐤀𐤊𐤍', 'until': '𐤏𐤃', 'till': '𐤏𐤃',
         'yet': '𐤏𐤅𐤃', 'again': '𐤏𐤅𐤃', 'also': '𐤂𐤌', 'even': '𐤂𐤌', 'all': '𐤊𐤋', 'every': '𐤊𐤋', 'no': '𐤋𐤀', 'nor': '𐤅𐤋𐤀',
         'i': '𐤀𐤍𐤉', 'we': '𐤀𐤍𐤇𐤍𐤅', 'he': '𐤄𐤅𐤀', 'she': '𐤄𐤉𐤀', 'they': '𐤄𐤌', 'this': '𐤆𐤄', 'these': '𐤀𐤋𐤄', 'those': '𐤄𐤌',
         'there': '𐤔𐤌', 'here': '𐤐𐤄', 'now': '𐤏𐤕𐤄', 'before': '𐤋𐤐𐤍𐤉', 'after': '𐤀𐤇𐤓', 'between': '𐤁𐤉𐤍', 'among': '𐤁𐤕𐤅𐤊',
         'under': '𐤕𐤇𐤕', 'over': '𐤏𐤋', 'about': '𐤏𐤋', 'through': '𐤁', 'behold': '𐤄𐤍𐤄', 'some': '𐤌',
         'ever': '𐤏𐤅𐤋𐤌', 'forever': '𐤏𐤅𐤋𐤌', 'each': '𐤀𐤉𐤔', 'thing': '𐤃𐤁𐤓', 'things': '𐤃𐤁𐤓', 'done': '𐤏𐤔𐤄', 'still': '𐤏𐤅𐤃',
         'lest': '𐤐𐤍', 'any': '𐤊𐤋', 'neither': '𐤅𐤋𐤀', 'never': '𐤋𐤀',
         'myself': '𐤍𐤐𐤔𐤉', 'yourself': '𐤍𐤐𐤔𐤊', 'himself': '𐤍𐤐𐤔𐤅', 'herself': '𐤍𐤐𐤔𐤄', 'itself': '𐤍𐤐𐤔𐤅',
         'ourselves': '𐤍𐤐𐤔𐤍𐤅', 'yourselves': '𐤍𐤐𐤔𐤊𐤌', 'themselves': '𐤍𐤐𐤔𐤌'}
POSS = {'my': '𐤉', 'his': '𐤅', 'her': '𐤄', 'its': '𐤅', 'our': '𐤍𐤅', 'your': '𐤊', 'thy': '𐤊', 'thine': '𐤊', 'their': '𐤄𐤌'}
OBJ = {'me': '𐤉', 'him': '𐤅', 'her': '𐤄', 'it': '𐤅', 'us': '𐤍𐤅', 'you': '𐤊', 'thee': '𐤊', 'them': '𐤄𐤌'}
NOLETTER = {'a', 'an', 'of', 'be', 'is', 'am', 'are', 'was', 'were', 'been', 'being', 'shall', 'will', 'would', 'should', 'shalt',
            'wilt', 'art', 'wast', 'do', 'does', 'did', 'doth', 'have', 'has', 'had', 'hath', 'having', 'may', 'might', 'must', 'can', 'could',
            'up', 'off', 'out', 'forth', 'away', 'down', 'back', 'let', 'o', 'oh', 'thereof', 'therein', 'whereof', 'wherein', 'thereby'}   # parts of an English verb / pronoun the Hebrew form holds
IRREG = dict(x.split(':') for x in (
    'taught:teach went:go gone:go came:come saw:see seen:see said:say gave:give given:give took:take taken:take made:make '
    'spoke:speak spake:speak spoken:speak brought:bring knew:know known:know ate:eat eaten:eat sat:sit stood:stand slew:slay '
    'slain:slay fled:flee built:build bore:bear born:bear begat:beget begot:beget found:find told:tell left:leave sent:send '
    'kept:keep heard:hear held:hold rose:rise risen:rise fell:fall fallen:fall thought:think sought:seek wrote:write '
    'written:write smote:smite smitten:smite drew:draw grew:grow chose:choose chosen:choose forgot:forget dwelt:dwell '
    'laid:lay led:lead fought:fight caught:catch bought:buy sold:sell broke:break broken:break wept:weep slept:sleep met:meet '
    'struck:strike threw:throw blew:blow drank:drink sang:sing men:man women:woman children:child brethren:brother feet:foot '
    'teeth:tooth oxen:ox hath:have doth:do saith:say art:be wast:be shalt:shall wilt:will thee:you thou:you thy:your thine:your '
    'ye:you swore:swear sworn:swear shown:show beheld:behold goes:go driven:drive wolves:wolf amongst:among everything:all '
    'afterward:after afterwards:after hid:hide hidden:hide').split())

GLOSS_SKIP = NOLETTER | set(PROCLITIC) | set(FIXED) | {'for', 'self'}


def stem(w):
    w = re.sub(r'[^a-z]', '', w.lower())
    w = IRREG.get(w, w)
    if len(w) > 4: w = re.sub(r'(ies|ied)$', 'y', w); w = re.sub(r'(ing|ed|es|eth|est)$', '', w)
    if len(w) > 3 and re.search(r'[^s]s$', w): w = w[:-1]
    if len(w) > 3 and w.endswith('e'): w = w[:-1]          # seize / seized, smite / smiting
    return w[:6]

LEAD = {'Wa': '𐤅', 'Ha': '𐤄', 'Ba': '𐤁', 'La': '𐤋', 'Ka': '𐤊', 'Ma': '𐤌'}


def own_prefixes(head):
    """The prefix letters a transliteration already spells as its own leading morphemes ('WaHaShamayam' -> 𐤅𐤄)."""
    out = ''
    for m in re.finditer(r'[A-Z][a-z]*', head or ''):
        seg = m.group(0)
        if seg in LEAD and m.end() < len(head) and head[m.end()].isupper(): out += LEAD[seg]
        else: break
    return out


def drop_owned(pending, head):
    for ch in own_prefixes(head):
        i = pending.rfind(ch)
        if i >= 0: pending = pending[:i] + pending[i + 1:]
    return pending


class Backward:
    def __init__(self, server_dir, surface_db=None):
        L = lambda *p: json.load(open(os.path.join(server_dir, *p), encoding='utf-8'))
        self.roots = L('lexicon', 'strongs-roots.json')
        dic = L('strongs-hebrew-paleo.json')
        nm = L('name-map-expanded.json')
        self.names = {k.lower(): v for k, v in {**nm.get('single', {}), **nm.get('phrases', {})}.items() if ' ' not in k}
        counts = collections.Counter()
        if surface_db:
            s = sqlite3.connect(f'file:{surface_db}?mode=ro&immutable=1', uri=True)
            for sn, n in s.execute('SELECT strongs, COUNT(*) FROM surface_occurrences GROUP BY strongs'):
                if sn: counts['H' + str(sn).lstrip('Hh')] += n
        self.counts = counts
        self.dict_used = collections.defaultdict(collections.Counter)
        root_count = collections.Counter()
        for sn, n in counts.items():
            r = self.roots.get(sn)
            if r: root_count[r] += n
        # 5. his lexicon: gloss word stem -> [(rank, -count, root letters)]
        self.lex = collections.defaultdict(list)
        for src in (L('lexicon', 'lexicon.json'), L('lexicon', 'homographs.json')):
            for key, gloss in src.items():
                if not isinstance(gloss, str) or not gloss.strip(): continue
                root = key.split('_')[0]
                if not re.search('[\U00010900-\U0001091F]', root): continue
                # the first word of each alternative ("wife / individual woman" -> wife, individual; "who/that" -> who, that)
                alts = [a for a in re.split(r'[/,;]', re.sub(r'\[[^\]]*\]|\([^)]*\)', ' ', gloss)) if a.strip()]
                for i, a in enumerate(alts):
                    ws = [w for w in re.split(r'[^A-Za-z]+', a) if w and w.lower() not in GLOSS_SKIP]
                    if ws: self.lex[stem(ws[0])].append((-root_count[root], i, root))
        # 6. the dictionary: rendering stem -> [(position, -count, root letters, sn)]
        self.dic = collections.defaultdict(list)
        for sn, e in dic.items():
            if not counts.get(sn): continue
            root = self.roots.get(sn) or (e.get('lemma') or '').replace(' ', '')
            if not root: continue
            kd = re.sub(r'\[[^\]]*\]|\([^)]*\)', ' ', e.get('kjv_def') or '')
            for pos, rend in enumerate([r for r in re.split(r'[,;.]', kd) if r.strip()]):
                ws = [w for w in re.split(r'[^A-Za-z]+', rend) if w]
                if len(ws) == 2 and ws[0].lower() in ('to', 'be'): ws = ws[1:]     # "to count", "be full"
                if len(ws) == 1 and ws[0].lower() not in GLOSS_SKIP:               # only a one-word rendering says the word
                    # among Strong's first three renderings it says the word; further down it is incidental
                    self.dic[stem(ws[0])].append((0 if pos < 3 else 1, -counts[sn], pos, root, sn))
        for d in (self.lex, self.dic): 
            for k in d: d[k].sort()

    def word(self, w):
        """(letters, source) for one plain English word, or (None, None)."""
        lw = w.lower().replace('’', "'")
        if lw.endswith("'s"): lw = lw[:-2]
        if w[:1].isupper() and lw in self.names:
            l = letters(self.names[lw])
            if l: return l, 'name'
        st = stem(lw)
        if st in self.lex: return self.lex[st][0][2], 'lexicon'
        if st in self.dic:
            _, n, pos, root, sn = self.dic[st][0]
            self.dict_used[(root, sn)][lw] += 1          # the worklist: roots his lexicon has no gloss for yet
            return root, 'dictionary'
        return None, None

    def hebrew(self, english):
        out, misses, src = [], [], collections.Counter()
        pending = ''
        suffix_next = []
        english = english or ''
        for m in TOKEN.finditer(english):
            if m.group(1):
                l = letters(m.group(1))
                if l is None: l, s_ = self.word(m.group(1))
                else: s_ = 'transliteration'; pending = drop_owned(pending, m.group(1))   # "the HaShamayam": Ha is the article
                if l: out.append(pending + l + ''.join(suffix_next)); src[s_] += 1
                else: misses.append(m.group(1))
                pending = ''; suffix_next.clear()        # a missed word takes its prefix with it
                continue
            w = m.group(4)
            parts = w.split('-')
            for k, part in enumerate(parts):
                lw = part.lower()
                nxt = TOKEN.search(english, m.end()) if k == len(parts) - 1 else None
                next_is_word = bool(nxt and nxt.start() - m.end() <= 1 and (nxt.group(1) or (nxt.group(4) or '').lower() not in
                                    set(PROCLITIC) | NOLETTER | set(OBJ) | set(POSS)))
                if lw in PROCLITIC: pending += PROCLITIC[lw]; src['prefix'] += 1; continue
                if lw in FIXED:
                    out.append(pending + FIXED[lw] + ''.join(suffix_next)); pending = ''; suffix_next.clear(); src['fixed'] += 1; continue
                if lw in POSS and (lw != 'her' or next_is_word):
                    suffix_next.append(POSS[lw]); src['suffix'] += 1; continue
                if lw in OBJ and (pending or lw != 'you'):
                    out.append((pending or '𐤀𐤕') + OBJ[lw]); pending = ''; src['suffix'] += 1; continue
                if lw in NOLETTER or (len(lw) == 1 and lw != 'i'): src['no letter'] += 1; continue
                l, s_ = self.word(part)
                if l: out.append(pending + l + ''.join(suffix_next)); src[s_] += 1
                else: misses.append(part)
                pending = ''; suffix_next.clear()        # a missed word takes its prefix with it
        return out, misses, src
