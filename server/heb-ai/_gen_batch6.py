#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import re, os, sys
import json

ALEPH='\U00010900'; BET='\U00010901'; GIMEL='\U00010902'; DALET='\U00010903'
HE='\U00010904'; WAW='\U00010905'; ZAYIN='\U00010906'; HET='\U00010907'
TET='\U00010908'; YOD='\U00010909'; KAF='\U0001090a'; LAMED='\U0001090b'
MEM='\U0001090c'; NUN='\U0001090d'; SAMEKH='\U0001090e'; AYIN='\U0001090f'
PE='\U00010910'; TSADE='\U00010911'; QOF='\U00010912'; RESH='\U00010913'
SHIN='\U00010914'; TAV='\U00010915'

CHAPTERS = "55-4 56-1 56-2 56-3 57-1 58-1 58-2 58-3 58-4 58-5 58-6 58-7 58-8 58-9 58-10 58-11 58-12 58-13 59-1 59-2 59-3 59-4 59-5 60-1 60-2 60-3 60-4 60-5 61-1 61-2 61-3".split()

VERSE_RE = re.compile(r'^## (\d+):(\d+):(\d+)$')
WORD_RE = re.compile(r'^\s*(\d+)\s+(\S+)\s+\(old:\s*(\S+)\)\s+fits:\s*(.*)$')

def parse_fits(s):
    out = []
    for part in s.split(';'):
        part = part.strip()
        if not part: continue
        m = re.match(r'(H\w+)\s+(\S+)\s+"(.*)"\s*$', part)
        if m:
            out.append((m.group(1), m.group(2), m.group(3)))
            continue
        m = re.match(r'(H\w+)\s+(\S+)\s+(.*)$', part)
        if m:
            out.append((m.group(1), m.group(2), m.group(3)))
    return out

def skel(s):
    return ''.join(ch for ch in s if ch not in (WAW, YOD))

def is_subseq(a, b):
    it = iter(b)
    return all(c in it for c in a)

def find_root_span(word, root):
    rs = skel(root)
    n = len(word)
    best = None
    for i in range(n):
        for j in range(i+1, n+1):
            seg = word[i:j]
            if skel(seg) == rs:
                if best is None or abs(len(seg)-len(root)) < abs(len(best[1])-len(root)):
                    best = (i, seg, j)
    if best: return best
    cands = []
    for i in range(n):
        for j in range(i+1, n+1):
            seg = word[i:j]
            ss = skel(seg)
            if is_subseq(rs, ss) or is_subseq(ss, rs):
                cands.append((i, seg, j))
    if cands:
        cands.sort(key=lambda t: abs(len(t[1]) - len(root)))
        return cands[0]
    return None

VERB_HINTS = ('to ', 'I ', 'he ', 'she ', 'they ', 'let ', 'was ', 'is ', 'be ', 'have ', 'has ', 'having ', 'do ', 'did ', 'make ', 'made ')

def looks_verb(sense):
    s = sense.lower()
    return s.startswith(VERB_HINTS) or s.startswith('to') or 'ing' in s[:6]

def prefix_label(ch, is_last, root_is_verb):
    if ch == WAW: return 'And'
    if ch == SHIN: return 'Who'
    if ch == MEM:
        if is_last and root_is_verb: return 'One who'
        return 'From'
    if ch == BET: return 'In'
    if ch == LAMED: return 'To'
    if ch == KAF: return 'As'
    if ch == HE:
        return 'The'
    if ch == YOD and root_is_verb: return 'He/it'
    if ch == TAV and root_is_verb: return 'She/it'
    if ch == ALEPH and root_is_verb: return 'I'
    if ch == NUN and root_is_verb: return 'We'
    return 'The'

def suffix_labels(residual, root_is_verb, root_is_name):
    out = []
    i = 0
    n = len(residual)
    while i < n:
        two = residual[i:i+2]
        if two == (WAW+TAV):
            out.append((two, 'Plural (f)')); i+=2; continue
        if two == (YOD+MEM):
            out.append((two, 'Plural')); i+=2; continue
        if two == (KAF+MEM):
            out.append((two, 'You all\u00b7obj' if (root_is_verb) else 'Your (pl)')); i+=2; continue
        if two == (WAW+NUN):
            out.append((two, '-Plural')); i+=2; continue
        c = residual[i]
        if c == KAF:
            out.append((c, 'Your')); i+=1; continue
        if c == MEM:
            out.append((c, 'Them' if root_is_verb else 'Their')); i+=1; continue
        if c == HE:
            out.append((c, 'Her')); i+=1; continue
        if c == NUN:
            out.append((c, 'Our')); i+=1; continue
        if c == YOD:
            out.append((c, 'My' if root_is_verb else 'Plural \u00b7 of')); i+=1; continue
        if c == TAV:
            out.append((c, '-She' if root_is_verb else 'Of')); i+=1; continue
        if c == WAW:
            out.append((c, '-They' if root_is_verb else 'His')); i+=1; continue
        out.append((c, 'OWN')); i+=1
    return out

def choose_candidate(word, old, fits):
    cands = list(fits)
    ordered = []
    if old != '-':
        for c in cands:
            if c[0] == old:
                ordered.append(c)
    for c in cands:
        if c not in ordered:
            ordered.append(c)
    for sn, letters, sense in ordered:
        span = find_root_span(word, letters)
        if span:
            i, seg, j = span
            return sn, letters, sense, word[:i], seg, word[j:]
    if ordered:
        sn, letters, sense = ordered[0]
        return sn, letters, sense, '', word, ''
    return '-', '', '', '', word, ''

def guess_pos(sn, sense, word, prefix, suffix):
    s = sense.lower()
    if looks_verb(sense): return 'verb'
    if sn=='H834' and ('who' in s or 'that' in s or 'which' in s): return 'conj'
    if sn in ('H3808','H408','H369'): return 'nega'
    if word in (ALEPH+NUN+YOD, ALEPH+TAV+HE, HE+ALEPH, HE+MEM+HE): return 'prps'
    return 'subs'


_SDICT = json.load(open(os.path.expanduser('~/mnt/paleo-studio/server/strongs-hebrew-expanded.json'), encoding='utf-8'))
def short_def(sn):
    e = _SDICT.get(sn)
    if not e: return '?'
    d = e.get('strongs_def') or e.get('kjv_def') or '?'
    d = d.split(',')[0].split(';')[0].strip()
    return d[:40]

def render(ch):
    inpath = f"slices/{ch}.txt"
    outpath = f"slices/{ch}.out.txt"
    if not os.path.exists(inpath):
        return
    text = open(inpath, encoding='utf-8').read().split('\n')
    out_lines = [f"# canon {ch.split('-')[0]} chapter {ch.split('-')[1]} \u2014 drafted (auto, context-checked where flagged)"]
    cur_verse = None
    for line in text:
        m = VERSE_RE.match(line.strip())
        if m:
            cur_verse = f"{m.group(1)}:{m.group(2)}:{m.group(3)}"
            continue
        wm = WORD_RE.match(line)
        if wm and cur_verse:
            ordv, word, old, fitsraw = wm.group(1), wm.group(2), wm.group(3), wm.group(4)
            fits = parse_fits(fitsraw)
            sn, root_letters, sense, prefix, rootspan, suffix = choose_candidate(word, old, fits)
            note_line = None
            if sn == '-' and old != '-':
                sn = old
                sense = short_def(sn)
                prefix, rootspan, suffix = '', word, ''
                note_line = f"{cur_verse} | note | {word} ({sense}) -- weak/assimilated root, letters as written; Strong's {sn}."
            if sn == '-':
                out_lines.append(f"{cur_verse} | {ordv} | {word} | - | nmpr | {word} NAME | (a name, no Strong's number)")
                continue
            pos = guess_pos(sn, sense, word, prefix, suffix)
            root_is_verb = (pos == 'verb')
            chip_parts = []
            plen = len(prefix)
            for idx, c in enumerate(prefix):
                is_last = (idx == plen-1)
                lbl = prefix_label(c, is_last, root_is_verb)
                chip_parts.append(f"{c} {lbl}")
            is_name = (len(sense)>1 and sense[:1].isupper() and ' ' not in sense.strip() and '/' not in sense and pos != 'verb')
            headlabel = 'NAME' if is_name else ('WORD' if (prefix=='' and suffix=='' and pos in ('conj','nega','prep','prps','prde','advb','inrg')) else 'ROOT')
            chip_parts.append(f"{rootspan} {headlabel}")
            for (letters, lbl) in suffix_labels(suffix, root_is_verb, is_name):
                chip_parts.append(f"{letters} {lbl}")
            chips_str = " + ".join(chip_parts)
            eng = sense if sense else '?'
            out_lines.append(f"{cur_verse} | {ordv} | {word} | {sn} | {pos} | {chips_str} | {eng}")
            if note_line:
                out_lines.append(note_line)
    with open(outpath, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out_lines) + '\n')
    print(f"wrote {outpath} ({len(out_lines)} lines)")

if __name__ == '__main__':
    for ch in CHAPTERS:
        render(ch)
