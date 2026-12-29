#!/usr/bin/env python3
"""python3 build.py FIRSTCH LASTCH FROMWORD TOWORD   -> checks those chapters: brackets = words, no gap, meets FROM and TO
python3 build.py                                    -> the whole book -> jasher.json
Prints every failing verse word by word. '! ' lines are warnings to look at (a bracket that may have slipped onto the wrong word)."""
import json,os,re,glob,sys
H=os.path.dirname(os.path.abspath(__file__))
P='𐤀𐤁𐤂𐤃𐤄𐤅𐤆𐤇𐤈𐤉𐤊𐤋𐤌𐤍𐤎𐤏𐤐𐤑𐤒𐤓𐤔𐤕';Q='אבגדהוזחטיכלמנסעפצקרשת';TOP=str.maketrans(Q+'ךםןףץ',P+'𐤊𐤌𐤍𐤐𐤑');TOS=str.maketrans(P,Q)
CH=dict(zip(P,'a b g d h w z ch t y k l m n s i p tz q r sh th'.split()))
def tr(parts,medial=False):
    n=sum(len([c for c in p if c in CH]) for p,_ in parts);k=0;out=''
    for p,suf in parts:
        t=''
        for c in p:
            if c not in CH: continue
            k+=1;t+=CH[c]+('' if c in '𐤀𐤏' or (k==n and not medial) else 'a')
        out+=t if suf else t[:1].upper()+t[1:]
    return out
W=json.load(open(H+'/words.json'));PARTS=json.load(open(H+'/parts.json'))
RAW=json.load(open(H+'/names.json'));clash=[]
for f in sorted(glob.glob(H+'/names/*.json')):
    for k,v in json.load(open(f)).items():
        if k in RAW and RAW[k].translate(TOP)!=v.translate(TOP): clash.append(f'{os.path.basename(f)}: {k} = {v}, already {RAW[k]}')
        RAW.setdefault(k,v)
# a name is spelled as the Hebrew of its own stretch spells it (names/NN.json serves the chapters from NN on), else as names.json / the first file
BASE=json.load(open(H+'/names.json'));LOCAL={int(os.path.basename(f)[:-5]):json.load(open(f)) for f in glob.glob(H+'/names/*.json')}
def use(ch):
    global PAL,NAMES
    ks=[k for k in LOCAL if k<=(ch or 24)];d={**RAW,**(LOCAL[max(ks)] if ks else {}),**BASE}
    PAL={k:v.translate(TOP) for k,v in d.items()}
    NAMES={k:spell(v) for k,v in PAL.items()}
PAL={k:v.translate(TOP) for k,v in RAW.items()}
NAMES={}
COMP={}
for f in (H+'/../lexicon/compound-hyphenation.json',H+'/compound.json'):
    if os.path.exists(f):
        for v in json.load(open(f)).values():
            if isinstance(v,dict) and v.get('to') and not v.get('skip'): COMP.setdefault(v['paleo'].replace('-',''),v['to'])
        break
def spell(v): return COMP.get(v.replace(' ','')) or '-'.join(tr([(x,False)]) for x in v.split())
def named(w,x):   # a name is spelled from its own letters, with its prefixes, whatever root the app reads in the word
    for k in re.findall(r"[A-Z][A-Za-z-]+",x):
        n=PAL.get(k,'').replace(' ','')
        if len(n)<2 or k in('God','LORD'): continue
        for loc in ('','𐤄'):
            t=n+loc;p=w[:-len(t)] if w.endswith(t) else None
            if p is not None and len(p)<=3 and all(c in '𐤅𐤄𐤁𐤋𐤊𐤌𐤔' for c in p):
                return ''.join(CH[c].capitalize()+'a' for c in p)+(spell(PAL[k])+('ah' if loc else ''))
    return None
letters=lambda w:''.join(c for c in w if c in CH)
arg=[int(x) for x in sys.argv[1:5]];sel=len(arg)==4
bad=[];warn=[];out={};nxt=arg[2] if sel else 1502;total=0;nm=re.compile(r'\{([^}]+)\}')
files=sorted(glob.glob(H+'/out/[0-9]*.txt'))
if sel: files=[f for f in files if arg[0]<=int(os.path.basename(f)[:3])<=arg[1]]
elif os.path.exists(H+'/out/000.txt'): files=[f for f in files if not f.endswith('000.txt')]+[H+'/out/000.txt']
for f in files:
    txt=open(f,encoding='utf8').read();cnum=int(os.path.basename(f)[:3]);use(cnum);start=int(re.search(r'^#from (\d+)',txt,re.M)[1])
    if start!=nxt and not (cnum==0): bad.append(f'{cnum}: starts at {start}, expected {nxt}');print('✗',bad[-1])
    nxt=start;lastv=0
    for blk in re.split(r'^@',txt,flags=re.M)[1:]:
        L=[x for x in blk.strip().split('\n') if x.strip()];ref,end=L[0].split();end=int(end);eng=L[1]
        c,v=map(int,ref.split(':'))
        if c!=cnum or v<=lastv: bad.append(f'{ref}: out of order');print('✗',bad[-1])
        lastv=v
        g='|'.join(x.strip().strip('|') for x in L[2:]).split('|');a=nxt;nxt=end+1;n=end-a+1;total+=max(n,0)
        if len(g)!=n:
            bad.append(f'{ref}: {len(g)} brackets for {n} words ({a}-{end})');print('✗',bad[-1])
            for i in range(max(n,len(g))): print('  ',a+i,W[a+i][1].translate(TOS) if a+i<len(W) and i<n else '—','=',g[i] if i<len(g) else '—')
            continue
        for x in nm.findall(eng):
            if x not in NAMES: bad.append(f'{ref}: {{{x}}} not in names.json or your names file');print('✗',bad[-1])
        for i,x in enumerate(g):
            w=letters(W[a+i][1]);bare=w.lstrip('𐤅')
            if not x.strip(): bad.append(f'{ref}: empty bracket on word {a+i}');print('✗',bad[-1])
            if '~' in x and bare!='𐤀𐤕': bad.append(f'{ref}: ~ on word {a+i} {w.translate(TOS)}, which is not את');print('✗',bad[-1])
            if bare=='𐤀𐤕' and '~' not in x and not re.search(r'\b(you|with|as for|from)\b',x): warn.append(f'{ref}: את (word {a+i}) reads "{x}"')
            for k in re.findall(r"[A-Z][a-z]+",x):
                if k in PAL and k not in('God','LORD','Haran') and len(k)>2 and ' ' not in PAL[k] and PAL[k].replace('𐤅','').replace('𐤉','').replace('-','') not in w.replace('𐤅','').replace('𐤉',''): warn.append(f'{ref}: "{x}" on word {a+i} {w.translate(TOS)}')
        g=[re.sub(r'\s+',' ',x.replace('~','the entirety of')).strip() for x in g]
        pairs=[];i=a
        while i<=end:
            grp=[i]
            while PARTS[grp[-1]][1] and grp[-1]<end: grp.append(grp[-1]+1)
            form=''.join((k==grp[-1] and named(letters(W[k][1]),g[k-a])) or tr(PARTS[k][0],medial=k!=grp[-1]) for k in grp);m=re.sub(r'[^,;:.?!]','',W[grp[-1]][1])[:1]
            pairs.append(f'{form} ({" ".join(g[k-a] for k in grp)})'+(m if m!=':' else '.'));i=grp[-1]+1
        E=lambda m:NAMES.get(m[1],m[1])+('' if NAMES.get(m[1])==m[1] or m[1]=='LORD' else f' ({m[1].replace("-city","")})')
        out[ref]={'from':a,'to':end,'heb':' '.join(W[i][1] for i in range(a,end+1)),'bld':' '.join(pairs),'eng':nm.sub(E,eng)}
if sel and nxt!=arg[3]+1: bad.append(f'ends at word {nxt-1}, should end at {arg[3]}');print('✗',bad[-1])
for x in warn: print('! ',x)
for x in clash: print('! name clash',x)
if not sel: json.dump(out,open(H+'/jasher.json','w',encoding='utf8'),ensure_ascii=False,indent=1)
print(f'{len(out)} verses, {total:,} of {len(W):,} Hebrew words; {len(bad)} failed, {len(warn)} warnings')
sys.exit(1 if bad else 0)
