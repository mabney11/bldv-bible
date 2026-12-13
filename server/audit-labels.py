import sqlite3,json,collections,re
db=sqlite3.connect('file:surface-index.db?immutable=1',uri=True)
cdb=sqlite3.connect('file:corpus.db?immutable=1',uri=True)
names={}
try:
  for b,n in json.load(open('book-order.json')).items() if isinstance(json.load(open('book-order.json')),dict) else []: names[b]=n
except Exception: pass
occ=collections.Counter(); ref={}
for w,s,p,m,b,c,v in db.execute("select word_raw,strongs,pos,morph,book_id,chapter,verse from surface_occurrences where source='BHS'"):
    k=(w,s,p,m); occ[k]+=1; ref.setdefault(k,(b,c,v))
SUBJ={'3mp':'They','3fp':'They (f)','2mp':'You all','2fp':'You all (f)','2ms':'You','2fs':'You (f)','2or3f':'You (f) / She','3fs':'She','1cs':'I','1cp':'We','3ms':'He'}
POSS={'3ms':'His','3fs':'Hers','3mp':'Their','3fp':'Their (f)','1cs':'My','1cp':'Our','2ms':'Your','2fs':'Your (f)','2mp':'Your (pl)','2fp':'Your (f pl)'}
OBJ={'3ms':'Him','3fs':'Her','3mp':'Them','3fp':'Them (f)','1cs':'Me','1cp':'Us','2ms':'You','2fs':'You (f)','2mp':'You all','2fp':'You all (f)'}
def expect(p,md,css,pal,pos_,last):
    vt=md.get('vt','-'); prs=md.get('prs','absent')
    if pos_=='pre':
        return None   # prefixes judged separately
    if css.startswith('prs-') or (last and prs not in('absent','-') and css.startswith(('prs','nme-j','nme-f')) and False):
        if prs in('absent','-'): return None
        if p=='verb' or p in('prep','nega','prde','advb','intj') and False: return OBJ.get(prs)
        return (OBJ if p=='verb' else POSS).get(prs)
    if css.startswith('vbe-'):
        if vt=='coho': return 'Let me' if md.get('ps')=='p1' and md.get('nu')=='sg' else 'Let us'
        return SUBJ.get(css[4:])
    if vt in('infc','infa') and css.startswith(('nme','uvf-dir')) is False: pass
    if vt in('infc',) and css.startswith('nme'): return 'Infinitive'
    if css=='nme-f' and pal=='𐤕𐤉' and p=='verb': return 'I'
    if css in('nme-jm','nme-wt','nme-j') and md.get('st')=='d': return 'Plural'
    if css in('nme-jm','nme-wt'):
        if md.get('nu') in('pl','du'): return 'Plural (f)' if (pal.startswith('𐤅') or md.get('gn')=='f') and pal!='𐤉𐤌' else 'Plural'
        return None
    if css=='nme-j':
        if md.get('st')=='c' and md.get('nu') in('pl','du'): return 'Of'
        if p=='prep': return '(part of the word)'
        return None
    if css in('nme-f','nme-h'):
        if p=='prps': return 'Emphatic'
        if md.get('gn')=='f': return 'Feminine'
        return '(part of the word)'
    if css=='uvf-conn': return 'Emphatic'
    if css=='uvf-dir': return 'Toward'
    return None
def ok(label,exp):
    l=label.strip('[]').lower()
    e=exp.lower()
    if e=='(part of the word)': return False
    first=re.split(r'[ ·/(]',e)[0]
    return first in l
stat=collections.defaultdict(lambda:[0,collections.Counter(),{}]); total=0; wrong=0
for w,s,p,m,comps in db.execute("select word_raw,strongs,pos,morph,components from token_surfaces where source='BHS'"):
    n=occ.get((w,s,p,m),0)
    if not n: continue
    try: cs=json.loads(comps)
    except: continue
    ri=next((i for i,c in enumerate(cs) if 'lemmaTranslit' in c or c.get('css') in('root','mod-nmpr','mod-prps')),None)
    if ri is None: continue
    md=dict(kv.split('=',1) for kv in m.split('|') if '=' in kv)
    for i,c in enumerate(cs):
        if i<=ri or not c.get('paleo') or not c.get('translation'): continue
        css=c.get('css','');lab=c['translation']
        if css=='mod-dbl': continue
        exp=expect(p,md,css,c['paleo'],'post',i==len(cs)-1)
        total+=n
        if exp is None: continue
        if not ok(lab,exp):
            wrong+=n; k=(c['paleo'],lab,exp); stat[k][0]+=n; stat[k][1][p+' '+md.get('vt','')]+=n
            stat[k][2].setdefault(w+' '+s, ref[(w,s,p,m)])
print('suffix labels judged',total,'contradict the tags',wrong)
out=[]
for k,(n,ps,ex) in sorted(stat.items(),key=lambda x:-x[1][0]):
    e=list(ex.items())[:3]
    out.append(f"{n:6}  {k[0]} shows {k[1]:22} tags say {k[2]:20} {dict(ps.most_common(3))}  e.g. {e}")
open('/tmp/hh/wrong.txt','w').write('\n'.join(out))
print('\n'.join(out[:45]))
