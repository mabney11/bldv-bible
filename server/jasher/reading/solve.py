from base import *
import itertools
LAB=json.load(open('labels.json'));inv={}
for k,v in LAB.items():
    if isinstance(v,list): inv.setdefault((v[0],v[1]),k)
ARA=set(json.load(open('heb-not-aramaic.json')).get('map',{}))
def isname(sn):
    d=DIC.get(re.sub(r'(?<=\d)[a-z]$','',sn),{});k=(d.get('kjv_def') or '').strip();return bool(re.match(r'[A-Z][a-z]',k)) and not re.match(r'(to |a |an |the )',(d.get('strongs_def') or '').lower()) and sn not in('H3068','H430','H3069','H589','H595')
H=lambda sn:('H'+re.sub(r'^H+','',sn)) if sn else ''
skel=lambda t:re.sub('[𐤅𐤉]','',t)
RT=collections.defaultdict(list)
for sn,r in ROOTS.items():
    if isinstance(r,str) and sn[1:].rstrip('abcdefghijklmnopqrstuvwxyz').isdigit() and int(re.sub(r'\D','',sn))<9000: RT[r].append(sn)
SK=collections.defaultdict(list)
for r,l in RT.items(): SK[skel(r)]+=[(x,r) for x in l]
FREQ=collections.Counter()
for w,l in S.items():
    for r in l: FREQ[H(r[1])]+=r[6]
ok_en=collections.Counter()   # (sn, stem) seen together in this book where the dictionary agrees
def cands(w):
    out={}
    for r in S.get(w,[]):
        if r[1]: out.setdefault(H(r[1]),[]).append(('form',r))
    for a in range(0,min(4,len(w)-1)):
        pre=w[:a]
        if any(c not in '𐤅𐤄𐤁𐤋𐤊𐤌𐤔𐤉𐤕𐤀𐤍' for c in pre): break
        for b in range(0,min(4,len(w)-a-1)):
            suf=w[len(w)-b:] if b else ''
            if any(c not in '𐤅𐤄𐤊𐤌𐤍𐤉𐤕' for c in suf): break
            core=w[a:len(w)-b]
            if a and not b:
                for r in S.get(core,[]):
                    if r[1] and all(c in '𐤅𐤄𐤁𐤋𐤊𐤌𐤔' for c in pre): out.setdefault(H(r[1]),[]).append(('peel',pre,r))
            for sn in RT.get(core,[]): out.setdefault(sn,[]).append(('root',pre,core,suf))
            if len(skel(core))>=1:
                for sn,r in SK.get(skel(core),[]): out.setdefault(sn,[]).append(('skel',pre,core,suf))
                for wk in ('𐤄','𐤍','𐤉','𐤅'):   # a weak letter dropped: the root's last 𐤄, a first 𐤍
                    t=(skel(core)+wk if wk=='𐤄' else wk+skel(core)) if wk in '𐤄𐤍' else None
                    if t and len(skel(core))>=2:
                        for sn,r in SK.get(t,[]): out.setdefault(sn,[]).append(('weak',pre,core,suf))
                if core.endswith('𐤕') and len(core)>2:
                    for sn in RT.get(core[:-1]+'𐤄',[]): out.setdefault(sn,[]).append(('weak',pre,core,suf))
    return out
CC={}
RANK={'form':0,'peel':1,'root':2,'skel':3,'weak':4}
def solve(w,en):
    C=cont(en);T=set(toks(en))
    if w not in CC: CC[w]=cands(w)
    best=[]
    for sn,how in CC[w].items():
        if sn in ARA or not sn: continue
        g=gl(sn);hit=len(C&g[0]) if C else len(T&g[1])>0
        if not hit: continue
        h=min(how,key=lambda x:(RANK[x[0]],-(x[1][6] if x[0]=='form' else 0),len(x[1])+len(x[3]) if x[0] in('root','skel','weak') else 0))
        prim=1 if C&{st(x) for x in toks(str(DIC.get(sn,{}).get('strongs_def') or ''))[:12]} or C&{st(x) for x in toks(str(LX.get(ROOTS.get(sn,''),'')))} else 0
        best.append(((-prim,RANK[h[0]],isname(sn),-FREQ[sn],len(h[1])+len(h[3]) if len(h)>3 else 0),sn,h))
    best.sort(key=lambda x:x[0]);return best
