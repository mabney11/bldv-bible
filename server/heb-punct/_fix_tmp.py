import sys
f=sys.argv[1]; pairs=[l.rstrip('\n').split(' ||| ') for l in open(sys.argv[2],encoding='utf-8') if l.strip()]
t=open(f,encoding='utf-8').read()
for a,b in pairs:
    n=t.count(a)
    if n!=1: print('COUNT',n,repr(a)); sys.exit(1)
    t=t.replace(a,b)
open(f,'w',encoding='utf-8').write(t); print('applied',len(pairs))
