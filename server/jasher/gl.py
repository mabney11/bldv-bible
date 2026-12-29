# same Hebrew word: brackets that share nothing with its usual ones (slip finder)
import json,re,glob,collections,os
W=json.load(open('words.json'));T=str.maketrans('𐤀𐤁𐤂𐤃𐤄𐤅𐤆𐤇𐤈𐤉𐤊𐤋𐤌𐤍𐤎𐤏𐤐𐤑𐤒𐤓𐤔𐤕','אבגדהוזחטיכלמנסעפצקרשת')
B={}
for f in glob.glob('out/*.txt'):
    t=open(f).read();n=int(re.search(r'#from (\d+)',t)[1])
    for b in re.split(r'^@',t,flags=re.M)[1:]:
        L=[x for x in b.strip().split('\n') if x.strip()];r,e=L[0].split()
        for x in '|'.join(y.strip().strip('|') for y in L[2:]).split('|'): B[n]=(r,x.strip());n+=1
by=collections.defaultdict(list)
for i,(r,x) in B.items(): by[re.sub('[^א-ת]','',W[i][1].translate(T))].append((i,r,x))
S={'and','the','of','to','that','a','in','was','he','it','is','had','were','be','who','they','his','for'}
ws=lambda x:{w[:4] for w in re.findall('[a-z~]+',x.lower())}
odd=[]
for w,L in by.items():
    if len(L)<12: continue
    c=collections.Counter(s for _,_,x in L for s in ws(x));top={s for s,n in c.items() if n>=max(2,.06*len(L))}
    for i,r,x in L:
        if not ws(x)&top: odd.append((i,r,w,x,c.most_common(2)))
print(len(B),len(odd))
odd.sort();run=[]
for a,b,c in zip(odd,odd[1:],odd[2:]):
    if c[0]-a[0]<=6: run+= [a,b,c]
seen=set()
for o in run:
    if o[0] not in seen: seen.add(o[0]);print(*o[:4],[s for s,_ in o[4]])
print('---- sample of the rest');import random;random.seed(1)
for o in random.sample([o for o in odd if o[0] not in seen],min(50,len(odd)-len(seen))): print(*o[:4],[s for s,_ in o[4]])
