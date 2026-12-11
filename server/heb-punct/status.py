#!/usr/bin/env python3
"""Where the punctuation pass stands, and what to hand out next.

  python3 status.py              totals + per book
  python3 status.py --next 8     the next 8 slices nobody has written (in reader order)
  python3 status.py --prompt s0003   the exact instruction to give a worker for that slice
"""
import json, os, sys, glob, subprocess
from common import *
os.chdir(HERE)
man = json.load(open('slices/manifest.json', encoding='utf-8'))
outs = {os.path.basename(p)[:-4] for p in glob.glob('out/s*.txt')}

if '--prompt' in sys.argv:
    sid = sys.argv[sys.argv.index('--prompt') + 1]
    m = next(x for x in man if x['slice'] == sid)
    print(f"""Punctuate slice {sid} ({m['title']}, {m['verses']} verses) of the Hebrew punctuation pass.
Working folder: server/heb-punct (in the paleo-studio repo).
1. Read GUIDE.md completely, then slices/{sid}.txt.
2. Write out/{sid}.txt — one line per verse: the reference, |, and the HE line with its punctuation
   and quotes. Quote everything someone says in the HEBREW, and names given ("called … “Yawam”").
3. Run `python3 check.py out/{sid}.txt` and fix any ERROR until it prints OK.
4. Reply with: the OK line, and any verse where the Hebrew and the English disagreed about speech
   (one line each: ref — what you did).""")
    sys.exit()

if '--claim' in sys.argv:
    # hand out the next unwritten, unclaimed slice(s) and mark them taken (a claim older than 6 h lapses)
    import time, fcntl
    k = int(sys.argv[sys.argv.index('--claim') + 1])
    os.makedirs('out/.claims', exist_ok=True)
    with open('out/.claims/.lock', 'w') as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        got = []
        for m in man:
            if len(got) >= k: break
            if m['slice'] in outs: continue
            c = f"out/.claims/{m['slice']}"
            if os.path.exists(c) and time.time() - os.path.getmtime(c) < 6 * 3600: continue
            open(c, 'w').write(str(time.time())); got.append(m)
    for m in got: print(m['slice'], m['title'], m['verses'], 'verses')
    if not got: print('NONE LEFT')
    sys.exit()

if '--claim-restyle' in sys.argv:
    # pass 2 (fieldy's light comma style): the next written slice not yet restyled; its first version is kept in out/v1/
    import time, fcntl, shutil
    k = int(sys.argv[sys.argv.index('--claim-restyle') + 1])
    os.makedirs('out/.claims-restyle', exist_ok=True); os.makedirs('out/.restyled', exist_ok=True); os.makedirs('out/v1', exist_ok=True)
    with open('out/.claims-restyle/.lock', 'w') as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        got = []
        for m in man:
            if len(got) >= k: break
            sid = m['slice']
            if sid not in outs or os.path.exists(f'out/.restyled/{sid}'): continue
            c = f'out/.claims-restyle/{sid}'
            if os.path.exists(c) and time.time() - os.path.getmtime(c) < 6 * 3600: continue
            open(c, 'w').write(str(time.time()))
            if not os.path.exists(f'out/v1/{sid}.txt'): shutil.copy(f'out/{sid}.txt', f'out/v1/{sid}.txt')
            got.append(m)
    for m in got: print(m['slice'], m['title'], m['verses'], 'verses')
    if not got: print('NONE LEFT')
    sys.exit()

if '--restyled' in sys.argv:
    sid = sys.argv[sys.argv.index('--restyled') + 1]
    os.makedirs('out/.restyled', exist_ok=True); open(f'out/.restyled/{sid}', 'w').write('ok'); print('marked', sid)
    sys.exit()

if '--next' in sys.argv:
    k = int(sys.argv[sys.argv.index('--next') + 1])
    todo = [m for m in man if m['slice'] not in outs][:k]
    for m in todo: print(m['slice'], m['title'], m['verses'], 'verses')
    sys.exit()

# only the totals need the full check (claims / marks / --next stay instant)
r = subprocess.run([sys.executable, 'check.py'], capture_output=True, text=True) if outs else None
ok = {l.split()[1][:-4] for l in (r.stdout.splitlines() if r else []) if l.startswith('OK')}
books = {}
for m in man:
    b = books.setdefault(m['canon'], {'code': m['code'], 'slices': 0, 'verses': 0, 'done': 0, 'vdone': 0, 'failing': 0})
    b['slices'] += 1; b['verses'] += m['verses']
    if m['slice'] in ok: b['done'] += 1; b['vdone'] += m['verses']
    elif m['slice'] in outs: b['failing'] += 1
tv = sum(b['verses'] for b in books.values()); dv = sum(b['vdone'] for b in books.values())
print(f"slices {len(ok)}/{len(man)} passing ({len(outs) - len(ok)} written but failing check.py); verses {dv}/{tv} ({100*dv/max(tv,1):.1f}%)")
rs = len(glob.glob('out/.restyled/s*'))
print(f"restyle pass (light commas): {rs}/{len(man)} slices")
store = glob.glob(os.path.join(OUT_STORE, '*.json'))
print(f"ingested book files: {len(store)} (run ingest.py after new slices pass)")
if '--books' in sys.argv:
    for cid, b in books.items():
        print(f"  {b['code']:<22} {b['done']:>3}/{b['slices']:<3} slices  {b['vdone']:>5}/{b['verses']:<5} verses" + (f"  {b['failing']} failing" if b['failing'] else ''))
