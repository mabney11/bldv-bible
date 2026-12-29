#!/usr/bin/env python3
"""python3 show.py FROM TO -> Hebrew words, ten a row (row label = number of its first word).  python3 show.py eng CH -> the usual English of a chapter."""
import json,sys,os
H=os.path.dirname(os.path.abspath(__file__))
if sys.argv[1]=='eng':
    for v,t in json.load(open(H+'/usual-english.json'))[sys.argv[2]]: print(f'{sys.argv[2]}:{v} {t}')
else:
    T=str.maketrans('𐤀𐤁𐤂𐤃𐤄𐤅𐤆𐤇𐤈𐤉𐤊𐤋𐤌𐤍𐤎𐤏𐤐𐤑𐤒𐤓𐤔𐤕','אבגדהוזחטיכלמנסעפצקרשת');W=json.load(open(H+'/words.json'));a,b=int(sys.argv[1]),int(sys.argv[2])
    for i in range(a,b+1,10): print(i,' '.join(w.translate(T) for _,w in W[i:min(i+10,b+1)]))
