import json,re,glob,collections
D=json.load(open('read.json'));S=D['S'];cur=D['cur']
W=json.load(open('../jasher/words.json'));LET=lambda w:re.sub('[^\U00010900-\U00010915]','',w)
P='𐤀𐤁𐤂𐤃𐤄𐤅𐤆𐤇𐤈𐤉𐤊𐤋𐤌𐤍𐤎𐤏𐤐𐤑𐤒𐤓𐤔𐤕';Q='אבגדהוזחטיכלמנסעפצקרשת';sq=str.maketrans(P,Q);pa=str.maketrans(Q+'ךםןףץ',P+'𐤊𐤌𐤍𐤐𐤑')
B={}
for f in sorted(glob.glob('../jasher/out/[0-9]*.txt')):
    t=open(f).read();n=int(re.search(r'#from (\d+)',t)[1])
    for b in re.split(r'^@',t,flags=re.M)[1:]:
        L=[x for x in b.strip().split('\n') if x.strip()];r,e=L[0].split()
        for x in '|'.join(y.strip().strip('|') for y in L[2:]).split('|'): B[n]=(r,re.sub(r'\s+',' ',x.replace('~','the entirety of')).strip());n+=1
ROOTS=json.load(open('strongs-roots.json'));DIC=json.load(open('strongs-hebrew-paleo.json'))
LX=json.load(open('lexicon.json'));HO=json.load(open('homographs.json'));XL=json.load(open('hebrew-extra-lexicon.json'))
IRR=dict(x.split(':') for x in 'went:go gone:go goes:go came:come said:say saying:say spoke:speak spoken:speak gave:give given:give took:take taken:take saw:see seen:see brought:bring sent:send heard:hear knew:know known:know did:do done:do does:do made:make making:make ate:eat eaten:eat slew:kill slain:kill slay:kill killed:kill struck:strike smote:strike smite:strike smitten:strike dwelt:dwell lived:live fled:flee flight:flee fought:fight stood:stand sat:sit rose:rise risen:rise arose:rise arise:rise bore:bear born:bear borne:bear begat:bear beget:bear begot:bear begotten:bear wept:weep found:find told:tell left:leave kept:keep built:build sold:sell bought:buy buried:bury buries:bury men:man women:woman wives:wife children:child sons:son feet:foot teeth:tooth days:day years:year brethren:brother lay:lie lain:lie fell:fall fallen:fall drew:draw drawn:draw wrote:write written:write swore:swear sworn:swear oxen:ox sheep:flock died:die dying:die dead:die death:die lifted:lift chose:choose chosen:choose forgot:forget forgotten:forget hid:hide hidden:hide threw:throw cast:throw thrown:throw ran:run running:run rode:ride drove:drive driven:drive woke:wake awoke:wake slept:sleep dreamt:dream grew:grow grown:grow thought:think shut:shut cities:city stole:steal stolen:steal bound:bind drank:drink drunk:drink sank:sink sang:sing sought:seek taught:teach caught:catch laid:lay led:lead met:meet meeting:meet paid:pay read:read rent:tear tore:tear torn:tear shook:shake spread:spread spent:spend stretched:stretch lost:lose wore:wear clothed:clothe better:good best:good great:great greater:great greatly:very'.split())
STOP=set('the a an and of to in on at by for from with that which who whom whose this these those it its is are was were be been being he she they we you i me him her them us my your his our their as not no do did does have has had will would shall should may might let there so if but or when what o oh up down out off into own again also'.split())
def st(w):
    w=IRR.get(w,w)
    for e in ('ing','ied','ies','ed','es','ly','s','e','y'):
        if w.endswith(e) and len(w)-len(e)>=3: w=w[:-len(e)];break
    if len(w)>3 and w[-1]==w[-2]: w=w[:-1]
    return IRR.get(w,w)[:6]
toks=lambda t:[w for w in re.findall(r"[a-z]+",t.lower())]
cont=lambda t:{st(w) for w in toks(t) if w not in STOP}
def num(sn): return re.sub(r'^H?(\d+)$',r'H\1',sn or '')
GL={}
def gl(sn):
    if sn in GL: return GL[sn]
    e=DIC.get(re.sub(r'(?<=\d)[a-z]$','',sn),{}) if sn else {}
    r=ROOTS.get(sn,'');t=' '.join([str(e.get('kjv_def') or ''),str(e.get('strongs_def') or ''),str(HO.get(f'{r}_{sn}','') or ''),str(HO.get(sn,'') or ''),str(LX.get(r,'') or ''),str(XL.get(r,'') or '')])
    GL[sn]=({st(w) for w in toks(t) if w not in STOP},set(toks(t)));return GL[sn]
