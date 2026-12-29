import json,re,glob,collections,os
J=json.load(open('jasher.json'));U=json.load(open('usual-english.json'));W=json.load(open('words.json'))
T=str.maketrans('𐤀𐤁𐤂𐤃𐤄𐤅𐤆𐤇𐤈𐤉𐤊𐤋𐤌𐤍𐤎𐤏𐤐𐤑𐤒𐤓𐤔𐤕','אבגדהוזחטיכלמנסעפצקרשת')
u={f'{c}:{v}':t for c,vs in U.items() for v,t in vs}
print('verse numbers with no Hebrew:',[k for k in u if k not in J]);print('ours but not usual:',[k for k in J if k not in u and not k.startswith('0:')])
S=set("the and of to in that he his him they them unto was which for a it all with their were is my from this not on said went when had by be me came as who are you your i then".split())
st=lambda t:{w[:5] for w in re.findall('[a-z]+',t.lower()) if w not in S}
low=[]
for k,x in J.items():
    if k in u:
        a,b=st(u[k]),st(re.sub(r'\S+ \(([^)]*)\)',r'\1',x['eng']));s=len(a&b)/max(1,min(len(a),len(b)));
        c,v=k.split(':');n=[(len(st(u[j])&b)/max(1,min(len(st(u[j])),len(b))),j) for j in (f'{c}:{int(v)-1}',f'{c}:{int(v)+1}') if j in u]
        if n and max(n)[0]>s+.15: low.append((k,round(s,2),max(n)[1],round(max(n)[0],2)))
print('fits neighbour better:',low)
by=collections.defaultdict(set)
for f in ['names.json']+glob.glob('names/*.json'):
    for k,v in json.load(open(f)).items(): by[v.translate(str.maketrans('ךםןףץ','כמנפצ'))].add(k)
print('one Hebrew, two English:',{k:v for k,v in by.items() if len(v)>1})
