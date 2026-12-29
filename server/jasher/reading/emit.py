import json,re,collections,os
import gen
from gen import *
out=gen.main()                       # [i, ref, w, sn, pos, chips, en, punct, tier]
ENG={}
for f in sorted(glob.glob('../jasher/out/[0-9]*.txt')):
    for r,l in re.findall(r'^@(\S+) \d+\n(.*)$',open(f).read(),re.M): ENG[r]=l
V=collections.OrderedDict()
for o in out: V.setdefault(o[1],[]).append(o[2:])
FILLED=[]
for b in re.split('^@',open('fill.txt').read(),flags=re.M)[1:]:
    head,e,t=b.strip().split('\n');k,_,ref=head.rpartition(' ')
    e=e.replace('{Beth}-{Horon}','{Beth-horon}')
    ws=[]
    for x in t.split('|'):
        h,en=x.split('=');w=re.sub('[^א-ת]','',h).translate(pa);p=re.sub('[א-ת]','',h);en=en.replace('~','the entirety of')
        l=[y for y in S.get(w,[]) if y[1] and not aram(H(y[1]))];C=cont(en);T=set(toks(en));l.sort(key=lambda y:-y[6])
        g=[y for y in l if (C&gl(H(y[1]))[0] if C else T&gl(H(y[1]))[1])];r=(g or l or [None])[0]
        x=gen.read(0,w,en,int(ref.split(':')[0]),r)
        m=gen.MAN.get(w.translate(sq))
        if m and w.translate(sq) in ('ארגו','יקחוה','ארצותיכמ'): x=(w,m[0],'subs' if not isverb(m[0]) else 'verb',m[1],'man')
        if x[3] is None or not x[1] and x[2]!='nmpr': print('fill?',ref,h,en,x[1],x[4]);x=(w,x[1],x[2],[[w,'ROOT']],x[4])
        ws.append([x[0],x[1],x[2],x[3],en,p,'fill'])
    if k=='pre': V[ref]=ws+V[ref];ENG[ref]=(e+' '+ENG[ref].replace('“… ','').replace('…','')).strip()
    elif k=='post': V[ref]+=ws;ENG[ref]+=' '+e
    else: V[ref]=ws;ENG[ref]=e
    FILLED.append([ref,k or 'whole'])
tmp=[[0,r,*w] for r in V for w in V[r]]
gen.pairs(tmp)
it=iter(tmp)
CMP={v['sn'] for v in json.load(open('compound.json') if os.path.exists('compound.json') else open('../jasher/compound.json')).values() if isinstance(v,dict) and not v.get('skip')}
for r in V: V[r]=[next(it)[2:] for _ in V[r]]
JOIN={'Beth el':'Bethel','Beth El':'Bethel','Beer Sheba':'Beersheba','Beer sheba':'Beersheba','Beth horon':'Beth Horon','Beth Horon':'Beth Horon'}
for r in V:
    L=V[r]
    for a,b in zip(L,L[1:]):
        if a[1] and a[1]==b[1] and a[6]=='pair' and b[6]=='pair' and a[1] in CMP:
            m=re.match(r'(.*?)(\S+)$',a[4]);j=m[2]+' '+b[4];a[4]=m[1]+JOIN.get(j,j);b[4]=''
# ---- marks: the Hebrew's own , . : ; plus “ ” ‘ ’ ? ! placed from the readable line
def marks(L,eng):
    n=len(L);b={};a={}
    for i,w in enumerate(L):
        p=re.sub(r'[^,.;:?!]','',w[5].replace('׃','.'))[:1]
        if p: a[i+1]=p
    if n and a.get(n,'') in('',',',':') : a[n]='.' if not a.get(n) else a[n]
    e=re.sub(r'\{([^}]+)\}',lambda m:m[1].replace('-city',''),eng)
    hb=[cont(w[4])|{t for t in toks(w[4])} for w in L]
    parts=re.findall(r"[A-Za-z][A-Za-z’'-]*|[“”‘’?!]",re.sub(r"(?<=[A-Za-z])’(?=[a-z])","'",e))
    words=[p for p in parts if p[0].isalpha()];ev=[(sum(1 for q in parts[:k] if q[0].isalpha()),p) for k,p in enumerate(parts) if not p[0].isalpha()]
    es=[({st(x) for x in toks(w) if x not in STOP}|set(toks(w))) for w in words]
    wt=lambda i,j:(1.0 if es[j]&hb[i] and not es[j]<=STOP else 0.15 if es[j]&hb[i] else 0)
    m=len(words);cache=[[wt(i,j) for j in range(m)] for i in range(n)]
    last=0
    for pos,ch in ev:
        best=None
        for p in range(last,n+1):
            s=0
            for i in range(n):
                row=cache[i]
                lo=max(row[:pos],default=0);hi=max(row[pos:],default=0)
                near=lambda q:q
                s+= lo if i<p else hi
            s-=abs(p/n-pos/max(1,m))*1.2
            if p==0 or p==n: s+=0.3
            elif a.get(p): s+=0.6
            lw=words[pos-1].lower() if pos else '';nw=words[pos].lower() if pos<m else ''
            if p and lw and lw in toks(L[p-1][4]+' '+(L[p-2][4] if p>1 else '')): s+=0.7
            if p<n and nw and nw in toks(L[p][4]+' '+(L[p+1][4] if p+1<n else '')): s+=0.5
            if ch in '“‘' and p<n and re.match(r'to (him|her|them|me|us|[A-Z]\w+)$',L[p][4]) and L[p][4].split()[-1] in words[max(0,pos-4):pos]: s-=1.2
            if ch in '“‘' and p and re.search(r'(saying|said|answered)$',L[p-1][4]) and lw in('saying','said'): s+=0.6
            if best is None or s>best[0]: best=(s,p)
        p=best[1];last=p
        if ch in '“‘':
            if p<n: b[p+1]=b.get(p+1,'')+ch
        elif ch in '?!':
            q=a.get(p,'') if p else ''
            if p: a[p]=re.sub(r'[,.:;]','',q)+ch if not re.search('[?!]',q) else q
        elif p: a[p]=a.get(p,'')+ch
    return {'b':{str(k):v for k,v in b.items()},'a':{str(k):v for k,v in a.items()}}
def plain(e):
    e=re.sub(r'\{LORD\} \{God\}','the LORD God',e)
    e=re.sub(r'(\b[Oo] )?(\bthe )?\{LORD\}',lambda m:(m[1] or '')+('LORD' if m[1] else 'the LORD'),e)
    e=re.sub(r'(^|[.?!] |“|‘)the LORD',lambda m:m[1]+'The LORD',e)
    return re.sub(r'\{([^}]+)\}',lambda m:m[1].replace('-city','').replace('-aram',' Aram').replace('Kiriath-arba','Kiriath Arba').replace('Beth-horon','Beth Horon').replace('Baal-hanan','Baal-hanan'),e)
os.makedirs('app',exist_ok=True)
key=lambda r:tuple(map(int,r.split(':')))
data={}
for canon,sel in ((100,lambda c:c>0),(221,lambda c:c==0)):
    rd={};mk={};vs=[]
    for r in sorted(V,key=key):
        c,v=key(r)
        if not sel(c): continue
        c2=c or 1
        for o,w in enumerate(V[r],1): rd[f'{c2}|{v}|{o}']={'w':w[0],'sn':w[1],'pos':w[2],'chips':w[3],'en':w[4]}
        mk[f'{c2}:{v}']=marks(V[r],ENG[r])
        vs.append([c2,v,' '.join(w[0] for w in V[r]),plain(ENG[r])])
    note='Sefer HaYashar (Jasher) read word by word when it was translated from its own Hebrew (server/jasher/, 2026-12-27). baseline: true = its BLD text is written with each word\'s own English here (en), not the lexicon gloss.'
    with open(f'app/readings-{canon}.json','w') as f:
        f.write('{\n"_note": '+json.dumps(note)+',\n"baseline": true,\n"readings": {\n'+',\n'.join(json.dumps(k)+':'+json.dumps(x,ensure_ascii=False,separators=(',',':')) for k,x in rd.items())+'\n}}\n')
    json.dump({'canon':canon,'source':'HEB','verses':mk},open(f'app/punct-{canon}.json','w'),ensure_ascii=False,separators=(',',':'))
    data[canon]=vs
json.dump({'verses':{str(k):v for k,v in data.items()},'filled':FILLED},open('app/verses.json','w'),ensure_ascii=False,separators=(',',':'))
print({k:len(v) for k,v in data.items()},sum(len(x) for x in V.values()));os.system('ls -la app')
