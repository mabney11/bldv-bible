from rules import *
from a1 import rd
import a1
SPL={3584:('גדולה','great','ויראו','And they were afraid'),3776:('עולמ','eternity','וישב','And he stayed'),5753:('הוא','he is','ויבא','And has brought'),5983:('להישבר','to be breaking','ויתבהל','And were terrified'),19180:('דתינו','our law','ויתקבצו','And gathered'),25800:('ויעוש','and Jeush','אלה','these are'),25853:('ועמיר','and Amir','אלה','these'),30892:('מאיתי','from me','ועמ','and with'),30949:('היומ','today','על','Upon'),37032:('ונפתלי','and Naphtali','אלה','These are'),37118:('קרח','Korah','אלה','These are'),37158:('עירמ','Iram','אלה','These are')}
NBASE=json.load(open('../jasher/names.json'));LOC={int(re.sub(r'\D','',f)):json.load(open(f)) for f in glob.glob('../jasher/names/*.json')}
def names(ch):
    ks=[k for k in LOC if k<=(ch or 24)];d={}
    for x in LOC.values(): d.update(x)
    d.update(LOC[max(ks)] if ks else {});d.update(NBASE);d.update({'Anibal':'אניבל','Ushpezena':'אושפיזינה'});return d
FNL=str.maketrans('ךםןףץ','כמנפצ')
NM=collections.defaultdict(list)    # English name -> Strong's
for sn,d in DIC.items():
    if isname(sn) or re.match(r'[A-Z]',str(d.get('kjv_def') or '')) and not re.match(r'(properly, )?to ',str(d.get('strongs_def') or '')):
        for x in re.findall(r"[A-Z][a-z]+(?:-[A-Za-z]+)*",str(d.get('kjv_def') or '')): NM[x.lower()].append(sn)
ALT={'Enoch':'Henoch','Heth':'Heth','Jews':'Jew','Philistines':'Philistine'}
def namesn(en,let,w):
    c=[sn for sn in NM.get(en.lower(),[]) if not aram(sn)]
    c+= [sn for sn in RT.get(let,[]) if isname(sn) and not aram(sn) and str(DIC.get(re.sub(r'[a-z]$','',sn),{}).get('kjv_def') or 'x')[0].lower()==en[0].lower()]
    c=[x for x in c if skel(ROOTS.get(x,''))==skel(let) or skel(let).startswith(skel(ROOTS.get(x,'-'))) and len(skel(ROOTS.get(x,'')))>2 or skel(ROOTS.get(x,'')).replace('𐤄','')==skel(let).replace('𐤄','')]
    c.sort(key=lambda x:(ROOTS.get(x)!=let,-FREQ[x]));return c[0] if c else ''
PRON={'my':'My','me':'Me','his':'His','him':'Him','her':'Her','their':'Their','them':'Them','our':'Our','us':'Us','your':'Your','you':'You·obj','itself':'Him','its':'His','it':'Him','hers':'Hers','himself':'Him','themselves':'Them','myself':'Me','herself':'Her','yourself':'You·obj'}
AVAIL=set(LAB)
def pro(letters,en,verb):
    T=toks(en);want={'𐤉':('my','me','myself','mine'),'𐤍𐤉':('me','my'),'𐤅':('his','him','it','its','himself'),'𐤄𐤅':('him','his','it','its'),'𐤉𐤅':('his','him'),'𐤄':('her','it','its','herself','hers'),'𐤉𐤄':('her','its','it'),'𐤄𐤌':('them','their','they'),'𐤌':('them','their','themselves'),'𐤉𐤄𐤌':('their','them'),'𐤄𐤍':('them','their'),'𐤍':('them','their'),'𐤍𐤅':('us','our','ourselves'),'𐤉𐤍𐤅':('our','us'),'𐤊':('you','your','yourself'),'𐤉𐤊':('your','you'),'𐤊𐤌':('you','your','yourselves'),'𐤉𐤊𐤌':('your','you'),'𐤌𐤅':('them','their')}.get(letters)
    if not want: return None
    hit=[t for t in T if t in want]
    base={'𐤉':('My','Me'),'𐤍𐤉':('Me','Me'),'𐤅':('His','Him'),'𐤄𐤅':('His','Him'),'𐤄':('Her','Her'),'𐤄𐤌':('Their','Them'),'𐤌':('Their','Them'),'𐤌𐤅':('Their','Them'),'𐤄𐤍':('Their (f)','Them (f)'),'𐤍':('Their (f)','Them (f)'),'𐤍𐤅':('Our','Us'),'𐤊':('Your','You·obj'),'𐤊𐤌':('Your (pl)','You all·obj')}
    l=letters;out=[]
    if l[0]=='𐤉' and len(l)>1 and l!='𐤉': out.append(['𐤉','Plural · of']);l=l[1:]
    b=base[l];obj=verb or (hit and hit[-1] in('him','them','me','us','it') and hit[-1]!='it')
    lab=b[1] if obj else b[0]
    if lab not in AVAIL: lab=[x for x in (lab,'Your (pl)','You all','Your') if x in AVAIL][0]
    return out+[[l,lab]],bool(hit)
def isverb(sn): return bool(re.match(r'^(\([^)]*\)\s*)?(\{?properly,?\s*|causatively,?\s*|absolutely\)\s*|figuratively,?\s*)?to\s',str(DIC.get(re.sub(r'(?<=\d)[a-z]$','',sn),{}).get('strongs_def') or '').lower()))
PRE={'𐤅':('And','and but so then that when while or if now yet as therefore'.split()),'𐤄':('The','the who that these this those o'.split()),'𐤁':('In','in when with by on at while as among against for into of through because upon over a'.split()),'𐤋':('To','to for of at by into on against about as that as when his her upon in from'.split()),'𐤌':('From','from of than some because out without more by at since any one off'.split()),'𐤊':('As','as like when about according so'.split()),'𐤔':('Who','who which that whom what because since is'.split())}
def compose(w,sn,en):
    r=ROOTS.get(sn,'');v=isverb(sn);T=toks(en);best=None
    n=len(w)
    for a in range(0,min(6,n)):
        for b in range(n,a,-1):
            core=w[a:b];pre=w[:a];suf=w[b:]
            if len(suf)>5: break
            sk,sr=skel(core),skel(r)
            if core==r: s=10
            elif sk==sr and sk: s=8.5
            elif r.endswith('𐤄') and (core==r[:-1] or skel(core)==skel(r[:-1])): s=7
            elif r.endswith('𐤄') and core==r[:-1]+'𐤕': s=6.4
            elif r[:1] in '𐤍𐤉𐤄𐤀' and skel(core)==skel(r[1:]) and len(sk)>=1: s=6
            elif sn in('H5221',) and core in('𐤊','𐤊𐤉'): s=6
            elif sn=='H5414' and core in('𐤕𐤕','𐤕𐤕𐤉'): s=6
            elif sn=='H802' and core=='𐤍𐤔' and suf: s=9
            elif sn=='H376' and core=='𐤀𐤍𐤔' and suf: s=9
            elif sn=='H7812' and re.match('𐤔𐤕𐤇𐤅*𐤄?$',core): s=6+len(core)*.3
            elif len(sk)>1 and NOTsub(sk,sr): s=5
            else: continue
            if core[0] in '𐤅𐤉' and r[:1]!=core[0]: s-=2.5
            if core[-1] in '𐤅𐤉' and r[-1:]!=core[-1] and len(core)>1: s-=2
            if core.endswith('𐤉𐤄') and not r.endswith('𐤉𐤄'): s-=3
            chips=[];q=pre;ok=True;st0=0
            # proclitics
            while q and q[0] in PRE:
                c=q[0]
                lab,cue=PRE[c]
                rest=q[1:]
                if c=='𐤄' and v and not (T and T[0] in('the','who','that','those') or any(x in T for x in('who','the'))): break
                if c=='𐤌' and v and not rest and not any(t in T[:3] for t in('from','than','of')): break
                if c=='𐤌' and rest: 
                    pass
                chips.append([c,lab]);s+=0.6 if any(t in cue for t in T[:4]) else -0.4;q=rest
            # verb preformatives / stems
            if q:
                sub={'𐤉':'They' if (suf.startswith('𐤅') or 'they' in T) else 'He/it','𐤀':'I','𐤍':'We' if 'we' in T or 'us' in T else 'Passive','𐤕':'You' if 'you' in T else 'She/it','𐤌':'One who'}
                if v:
                    if q[0] in sub:
                        l=sub[q[0]]
                        if q[0]=='𐤀' and 'i' not in T: s-=1.5
                        chips.append([q[0],l]);q=q[1:]
                    while q and q[0] in '𐤅𐤉' and len(q)>1 and q[1] in '𐤕': chips.append([q[0],'OWN']);q=q[1:]
                    if q=='𐤄𐤕': chips.append(['𐤄𐤕','Reflexive']);q=''
                    elif q=='𐤕': chips.append(['𐤕','Reflexive']);q=''
                    elif q=='𐤄': chips.append(['𐤄','Causing']);q=''
                    elif q in('𐤉','𐤅'): chips.append([q,'OWN']);q=''
                    elif q=='𐤍': chips.append([q,'Passive']);q=''
                if q:
                    if q in('𐤌','𐤕','𐤀','𐤉','𐤄','𐤍') : chips.append([q,'OWN']);q='';s-=1.2
                    else: continue
            head=[core,'ROOT'];tail=[]
            x=suf
            prefd=any(c[1] in('They','He/it','I','We','You','She/it') for c in chips)
            def close(x):
                if not x: return [],0.3
                p=pro(x,en,v)
                if p and p[1]: return p[0],1
                if v:
                    o={'𐤅':'-Plural' if prefd else '-They','𐤕𐤉':'-I','𐤍𐤅':'-We','𐤕𐤌':'-You all','𐤕𐤍':'-You all','𐤉':'-You (f)' if 'you' in T else 'Of','𐤄':('-She' if 'she' in T or not prefd else 'Emphatic'),'𐤕':'-You' if 'you' in T else 'Infinitive','𐤉𐤌':'Plural','𐤅𐤕':'Plural (f)' if any(c[1]=='One who' for c in chips) or not any(c[1]=='To' for c in chips) else 'Infinitive','𐤍𐤄':'-Plural (f)','𐤅𐤍':'-Plural','𐤉𐤕':'-You' if 'you' in T else 'OWN','𐤉𐤕𐤉':'-I','𐤉𐤕𐤌':'-You all','𐤉𐤍𐤅':'-We','𐤉𐤍𐤄':'-Plural (f)'}
                    if x in o: return [[x,o[x]]],0.4
                else:
                    o={'𐤉𐤌':'Plural','𐤉':'Plural · of' if T[-1:]==['of'] or True else 'Of','𐤅𐤕':'Plural (f)','𐤄':'Toward' if any(t in T for t in('to','toward')) else 'Feminine','𐤕':'Feminine','𐤉𐤕':'Feminine','𐤉𐤉𐤌':'Dual','𐤍':'Plural','𐤉𐤍':'Plural'}
                    if x in o: return [[x,o[x]]],0.4
                if p: return p[0],0
                return None,0
            t,sc=close(x)
            if t is None and len(x)>1:
                for k in range(1,len(x)):
                    h,m=x[:k],x[k:]
                    lab={'𐤕':'-You' if v and 'you' in T else ('-I' if v and 'i' in T else 'Feminine'),'𐤅𐤕':'Plural (f)','𐤅𐤕𐤉':'Plural (f) · of','𐤅':'-Plural' if v else 'OWN','𐤕𐤉':'-I','𐤉':'OWN','𐤍𐤅':'-We' if v else 'OWN','𐤕𐤌':'-You all','𐤍':'Emphatic','𐤉𐤕𐤉':'-I'}.get(h)
                    if not lab: continue
                    p=pro(m,en,v)
                    if p: t,sc=[[h,lab]]+p[0],(0.8 if p[1] else -0.3)-(0.3 if lab=='OWN' else 0);break
            if t is None: continue
            s+=sc-0.05*len(suf)
            cs=chips+[head]+t
            if best is None or s>best[0]: best=(s,cs)
    return best[1] if best else None
def NOTsub(a,b):
    i=0
    for c in b:
        if i<len(a) and a[i]==c: i+=1
    return i==len(a) and len(b)-len(a)<=1
MAPL={('mod-conj','And'):'And',('mod-art','The'):'The',('mod-prep','for'):'To',('mod-prep','to'):'To',('mod-prep','with'):'In',('nme-j','[Plural]'):'Plural · of',('nme-wt','[Infinitive]'):'Infinitive',('uvf-conn','[Emphatic]'):'Emphatic',('nme-f','[I]'):'-I',('nme-jm','[Plural (f)]'):'Plural (f)',('nme-jm','[Their]'):'Their',('nme-wt','[Plural]'):'Plural (f)',('nme-wt','[Feminine]'):'Feminine',('vbe-2mp','[Plural]'):'-You all',('mod-prep','[𐤔]'):'Who',('vbs-nif','[We]'):'Passive',('prs-3fs','[Hers · feminine]'):'Her'}
BYT={}
for k,v in LAB.items():
    if isinstance(v,list): BYT.setdefault(v[1].strip('[]').lower(),k)
def conv(w,comps,sn,pos,en):
    if not comps: return None
    hi=[k for k,c in enumerate(comps) if c[1] in('root','mod-nmpr')]
    if hi: h=hi[-1] if len(hi)==1 else None
    else:
        k=[k for k,c in enumerate(comps) if len(c[0] or '')>1 or c[3]];h=k[-1] if k else (0 if len(comps)==1 or not re.match('prs|nme',comps[0][1] or '') else None)
        k=[k for k,c in enumerate(comps) if re.match('mod-(prep|conj|nega|prps|advb|inrg|intj|prde)',c[1] or '')]
        if k: h=k[-1]
    if h is None: return None
    out=[]
    h0=h
    for k,c in enumerate(comps):
        if k==h0: out.append([c[0],'NAME' if c[1]=='mod-nmpr' else 'ROOT' if c[1]=='root' else 'WORD']);continue
        l=inv.get((c[1],c[2])) or MAPL.get((c[1],c[2])) or BYT.get(str(c[2] or '').strip('[]').lower())
        if (c[1],c[2])==('prs-1cs','[My/Of]'): l='My' if 'my' in toks(en) or 'me' in toks(en) else 'Plural · of'
        if c[1]=='mod-prep' and c[0] in PRE: l=PRE[c[0]][0]
        if c[1]=='mod-inrg' and c[0]=='𐤄': l='Question'
        if not l or l in('ROOT','NAME','WORD'): return None
        if l in('They','He/it') and (c[0] or '')=='𐤅𐤉': out.append(['𐤅','And']);h+=1;out.append(['𐤉',l]);continue
        if l=='Toward' and 'it' in toks(en) or l=='Toward' and 'her' in toks(en): l='Her'
        out.append([c[0] or '',l])
    a=''.join(x[0] for x in out[:h]);z=''.join(x[0] for x in out[h+1:])
    ex=[]
    while not w.startswith(a) and out[:h]:
        j=[k for k in range(h) if out[k][1] in('He/it','They') and k not in ex]
        if not j: return None
        ex.append(j[-1]);a=''.join(out[k][0] for k in range(h) if k not in ex)
    if not w.endswith(z) or len(a)+len(z)>=len(w): return None
    out[h][0]=w[len(a):len(w)-len(z)]
    return out
FNSN={'H9005':'𐤋','H9003':'𐤁','H9006':'𐤌','H9004':'𐤊'}
FN={'H9005','H9003','H9006','H9001','H9002','H9004','H9007','H9008','H9009'}
stat=collections.Counter();fail=[]
def read(i,w0,en,ch,r):
    w,k=norm(w0,en);sn0=H(r[1]) if r else ''
    if k=='YHWH': 
        return w,'H3068','nmpr',[[c,PRE[c][0]] for c in w[:-4]]+[[w[-4:],'NAME']],'divine'
    if k=='EL':
        a=w.index('𐤀𐤋𐤄');z=w[a+3:];p=[[c,PRE[c][0]] for c in w[:a]]
        sf={'':[],'𐤉𐤌':[],'𐤉':[['𐤉','My' if 'my' in toks(en) else 'Plural · of']],'𐤅𐤕':[['𐤅𐤕','Plural (f)']],'𐤅':[['𐤅','His']],'𐤉𐤌𐤅':[['𐤅','His']]}.get(z)
        core='𐤀𐤋𐤄𐤉𐤌' if z.startswith('𐤉𐤌') else '𐤀𐤋𐤄'
        if sf is None: sf=(pro(z,en,False) or ([[z,'OWN']],0))[0]
        return w,'H430','subs',p+[[core,'ROOT']]+sf,'divine'
    # names
    cap=[y for y in re.findall(r"[A-Z][A-Za-z-]+",en)]
    D=names(ch)
    for y in cap[::-1]:
        if y in D and y not in('God','LORD'):
            L_=D[y].translate(FNL).translate(pa).replace(' ','')
            for loc in ('','𐤄'):
                t=L_+loc
                if w.endswith(t) and len(w)-len(t)<=3 and all(c in PRE for c in w[:len(w)-len(t)]):
                    s=namesn(y,L_,w)
                    if y.endswith('s') and not s: s=namesn(y[:-1],L_,w)
                    return w,s,'nmpr',[[c,PRE[c][0]] for c in w[:len(w)-len(t)]]+[[L_,'NAME']]+([['𐤄','Toward']] if loc else []),'name'
    if len(cap)==1 and re.search(r"[A-Z][a-z]+$",en) and len(en.split())<=4 and cap[0] not in LOWW:   # two-word names, peoples
        s=sn0 if (cap[0].lower()[:4] in str(DIC.get(sn0,{}).get('kjv_def','')).lower()) else ''
        if not s:
            for q in range(0,4):
                s=namesn(cap[0],w[q:],w) or (namesn(cap[0][:-1],w[q:],w) if cap[0].endswith('s') else '')
                if s or q>=len(w)-2 or w[q] not in PRE: break
        if s:
            c=compose(w,s,en)
            if c: return w,s,'nmpr' if isname(s) else 'subs',[[a,'NAME' if b=='ROOT' else b] for a,b in c],'name2'
        q=0
        while q<len(w)-2 and w[q] in PRE and q<2 and ((w[q]=='𐤅' and 'and' in toks(en)) or (w[q]=='𐤄' and 'the' in toks(en)) or (w[q]=='𐤁' and 'in' in toks(en)) or (w[q]=='𐤋' and toks(en)[0] in('to','for')) or (w[q]=='𐤌' and 'from' in toks(en))): q+=1
        return w,'','nmpr',[[c,PRE[c][0]] for c in w[:q]]+[[w[q:],'NAME']],'name0'
    C=cont(en);T=set(toks(en));g=gl(sn0) if sn0 else (set(),set())
    good=sn0 and (C&g[0] if C else (T&g[1] or sn0 in FN))
    if good and w0.translate(sq)!='את' and not aram(sn0): sn,h=sn0,'same'
    else:
        sn,h=pick(w,sn0,en)
        if aram(sn): sn=''
    if '𐤊𐤊𐤓' in w and T&{'talent','talents'}: sn,h='H3603a','hand'
    if h in('same','keep','kin','') and r and sn==sn0:
        c=conv(w,r[4],sn,r[2],en)
        if c: return w,sn,r[2],c,'same'
    best=None
    for x in sorted(S.get(w,[]),key=lambda x:-x[6]):
        if H(x[1])==sn:
            c=conv(w,x[4],sn,x[2],en)
            if c: return w,sn,x[2],c,'form'
    if not sn: return w,'','subs',[[w,'ROOT']],'none'
    if sn in FNSN:
        a=w.index(FNSN[sn]) if FNSN[sn] in w else -1
        if a>=0:
            p=pro(w[a+1:],en,True)
            return w,sn,'prep',[[c,PRE.get(c,('OWN',))[0]] for c in w[:a]]+[[w[a],'WORD']]+(p[0] if p else ([[w[a+1:],'OWN']] if w[a+1:] else [])),'fn'
    if sn=='H408': return w,sn,'nega',[[c,PRE[c][0]] for c in w[:-2]]+[[w[-2:],'WORD']],'fn'
    c=compose(w,sn,en)
    if c: return w,sn,'verb' if isverb(sn) else 'subs',c,'comp'
    return w,sn,'subs',None,'FAIL'
LOWW={'And','Behold','Now','Then','So','But','For','If','This','Not','No','Do','What','Who','Why','How','When','Where','Please','Come','Go','Let','Yahawah','God','LORD','I','Perhaps','After','Awake','These','Upon','One','Only','Surely','See','Is','Are','Did','Will','With','From','To','In','At','By','On','As','Also','Again','Because','Before','Rise','Give','Take','Hear','Listen','Return','Your','My','His','Our','Which','That','There','Here','Thus','Whoever','Far','Until','Shall','May','Such','Blessed','Cursed','Know','Tell','Bring','All','Even','Than','The','You','We','He','She','They','It','Speak','Ask','Look','Therefore','Yes','Have','Has','Had','Two','Three','Every','Whose','Whom','Turn','Swear','Remember','Forgive','Send','Hurry','Leave','Sit','Stand','Mishnah','Haggadah','Sheol','Any','Reeds','Seven','Five','Six','Four','Eight','Ten','Name','Law','River'}
MAN={}
for l in open('man.txt'):
    a,b,c=l.strip().split(' ',2);MAN[a]=(b.replace('-',''),[[x.split(':')[0].translate(pa),x.split(':')[1]] for x in c.split('+')])
PAIRS=[('באר','שבע','H884'),('בית','אל','H1008'),('פדנ','ארמ','H6307'),('קרית','ארבע','H7153'),('בעל','חננ','H1177'),('אדוני','צדק','H139'),('בית','חורונ','H1032'),('תובל','קינ','H8423'),('ארמ','נהריימ','H763'),('בית','לחמ','H1035'),('עצי','שטימ','')]
def pairs(out):
    for k in range(len(out)-1):
        a,b=out[k],out[k+1]
        for x,y,sn in PAIRS:
            x,y=x.translate(pa),y.translate(pa)
            if sn and a[2].endswith(x) and all(c in PRE for c in a[2][:-len(x)]) and len(a[2])-len(x)<3 and b[2] in(y,y+'𐤄') and re.search('[A-Z][a-z]+$',a[6]) and re.search('[A-Z][a-z]+$|^el$|^El$|^horon$|^sheba$|^shebah$',b[6]):
                p=a[2][:-len(x)];a[3]=b[3]=sn;a[4]=b[4]='nmpr';a[5]=[[c,PRE[c][0]] for c in p]+[[x,'NAME']];b[5]=[[y,'NAME']]+([['𐤄','Toward']] if b[2]!=y else []);a[8]=b[8]='pair'
def main():
    out=[]
    for i in range(len(W)):
        ch=int(B[i][0].split(':')[0]);en=B[i][1];w=LET(W[i][1]);p=re.sub(r'[\U00010900-\U00010915]','',W[i][1])
        if i==6507: w,en,p='𐤕𐤓𐤇','Terah','.'
        if i==6508: w,en='𐤅𐤉𐤇𐤉','And lived'
        items=[(w,en,p)]
        if i in SPL: a,ea,b,eb=SPL[i];items=[(a.translate(pa),ea,'.' if eb[0].isupper() else ','),(b.translate(pa),eb,p)]
        elif en=='the sons of Jacob' and w.translate(sq)=='בנייעקב' or en=='the sons of Jacob': 
            items=[('𐤁𐤍𐤉','the sons of',''),('𐤉𐤏𐤒𐤁','Jacob',p)]
        for w,en,p in items:
            r=rd(i) if len(items)==1 else None
            if r is None:
                l=sorted([x for x in S.get(w,[]) if x[1] and not aram(H(x[1]))],key=lambda x:-x[6]);C=cont(en);T=set(toks(en))
                l2=[x for x in l if (C&gl(H(x[1]))[0] if C else T&gl(H(x[1]))[1])];r=(l2 or l or [None])[0]
            x=read(i,w,en,ch,r);stat[x[4]]+=1
            m=MAN.get(w.translate(sq))
            if m and (x[3] is None or w.translate(sq) in('אלא','קורינ','ולבבבו')): x=(w,m[0],'subs' if not isverb(m[0]) else 'verb',m[1],'man')
            if x[3] is None: fail.append((i,w.translate(sq),x[1],en));x=(x[0],x[1],x[2],[[x[0],'ROOT']],x[4])
            out.append([i,B[i][0],x[0],x[1],x[2],x[3],en,p,x[4]])
    pairs(out)
    return out
if __name__=='__main__':
    out=main();print(stat,len(out));print(len(fail),fail[:80])
    bad=[o for o in out if ''.join(c[0] for c in o[5])!=o[2] and not any(c[1] in('He/it','They') for c in o[5])];print('letters',len(bad),bad[:5])
    json.dump(out,open('out.json','w'),ensure_ascii=False)
