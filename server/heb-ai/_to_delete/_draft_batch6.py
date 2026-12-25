import re, sys, os

CHAPTERS = "55-4 56-1 56-2 56-3 57-1 58-1 58-2 58-3 58-4 58-5 58-6 58-7 58-8 58-9 58-10 58-11 58-12 58-13 59-1 59-2 59-3 59-4 59-5 60-1 60-2 60-3 60-4 60-5 61-1 61-2 61-3".split()

VERSE_RE = re.compile(r'^## (\d+):(\d+):(\d+)$')
WORD_RE = re.compile(r'^\s*(\d+)\s+(\S+)\s+\(old:\s*(\S+)\)\s+fits:\s*(.*)$')
FIT_RE = re.compile(r'(H[\w]+)\s+(\S+)\s+"([^"]*)"')
FIT_RE2 = re.compile(r'(H[\w]+)\s+(\S+)\s+([^;]*)')  # fallback without quotes

PREFIX_SINGLE = set('\U00010900\U00010911\U0001090c\U00010902\U0001090b\U0001090a\U00010904\U00010909\U00010903\U00010905')
# we'll just use actual chars copied below instead for safety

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

def process_file(ch):
    inpath = f"slices/{ch}.txt"
    outpath = f"slices/{ch}.out.txt"
    if not os.path.exists(inpath):
        print(f"MISSING {inpath}"); return
    lines = open(inpath, encoding='utf-8').read().split('\n')
    out = [f"# canon {ch.split('-')[0]} chapter {ch.split('-')[1]} — drafted"]
    cur_verse = None
    for line in lines:
        m = VERSE_RE.match(line.strip())
        if m:
            cur_verse = f"{m.group(1)}:{m.group(2)}:{m.group(3)}"
            continue
        wm = WORD_RE.match(line)
        if wm and cur_verse:
            ordv = wm.group(1); word = wm.group(2); old = wm.group(3); fitsraw = wm.group(4)
            fits = parse_fits(fitsraw)
            out.append((cur_verse, ordv, word, old, fits))
    return out

for ch in CHAPTERS:
    data = process_file(ch)
    print(ch, len(data) if data else 0)
