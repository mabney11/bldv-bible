from base import *
c=collections.Counter();bad=collections.Counter();lab=collections.Counter()
LAB=json.load(open('labels.json'));inv={}
for k,v in LAB.items():
    if isinstance(v,list): inv.setdefault((v[0],v[1]),k)
def rd(i):
    w=LET(W[i][1]);x=cur[i]
    if not x: return None
    for r in S.get(w,[]):
        if r[0]=='HEB' and [r[1],r[2],r[3]]==x[:3]: return r
if __name__=="__main__":
  for i in range(len(W)):
      en=B[i][1];r=rd(i)
      if not r: c['none']+=1;bad[(LET(W[i][1]).translate(sq),'-',en)]+=1;continue
      for l in r[4]: 
          if l[1] not in('root','mod-nmpr'): lab[(l[1],l[2],(l[1],l[2]) in inv)]+=1
      sn=num(r[1]);C=cont(en)
      if not C: c['fn']+=1;continue
      if any(x[:1].isupper() for x in en.split()[-1:]) : c['cap']+=1;continue
      if C&gl(sn)[0]: c['ok']+=1
      else: c['bad']+=1;bad[(LET(W[i][1]).translate(sq),sn,en)]+=1
  print(c);print(len(bad));
  for k,n in bad.most_common(150): print(n,*k,'|',(DIC.get(k[1],{}).get('strongs_def') or '')[:50])
  print([x for x in lab.most_common(90)])
