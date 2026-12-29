from solve import *
import solve as _s
def aram(sn):
    d=DIC.get(re.sub(r'(?<=\d)[a-z]$','',sn),{});return bool(re.search('aramaic',f"{d.get('derivation') or ''} {d.get('strongs_def') or ''}",re.I)) and sn not in('H1886','H192','H218','H3448','H3778','H3964','H5020','H6032','H6676','H7983','H8512','H8160')
der=lambda a:set(re.findall(r'H\d+',str((DIC.get(a) or {}).get('derivation') or '')))
kin=lambda a,b:bool(a and b and (b in der(a) or a in der(b) or der(a)&der(b)))
KEEP=set('אותה אותו אתכמ אותכ אתהנ הולכ הלוכ הולכימ המ הנה ממנו מרחוק למרחוק עולמ לעולמ על ועל עליה עליו עליכ אליהמ לאחוזת וכזה בתוכ בתוכו בבהלה בהיות מטעמימ פקידימ הנני השמיני אצל הבונה הבונימ יחפוצ שוכב קנינו המרעימ ונחושת נחושת ותבקע הרופאימ פלוני היות לבדו ממני'.split())
OV={k:v for l in '''כולכמ H3605;המ H1992;האדמ H120;להמ H9005;לכמ H9005;ואת:with H854;ואת:you H859;את:with H854;מדבר:speak H1696;מדבר:spoke H1696;גויית H1472;בגויית H1472;גוויית H1472;בבניינ H1146;בניינ H1146;הבניינ H1146;עושר H6239;העושר H6239;בכבוד H3519;הכבוד H3519;רשע:wickedness H7562;השביה H7633;רואי H7200;מל H4135;להמול H4135;ציומ H6680;צומ:command H6680;ציוו H6680;מדי H1767;שוערי H7778;השוערימ H7778;הסחורה H5505;מחייתו H4241;האלוה H433;ויחרפו H2778;הקדמוני H6931;עולות:coming H5927;פקוד H6485;שביאר H874;רוע H7455;חוכמה H2451;עמו:people H5971;אתכמ H853;אותכ H853;מהלכ H4109;אותה H853;אותו H853;אותמ H853;אותי H853;אותנו H853;אתהנ H853;אותנ H853;על H5921;ועל H5921;ויקצ H6974;כל H3605;וכל H3605;הכל H3605'''.split(';') for k,v in [l.split(' ')]}
def pick(w,sn,en):
    s=w.translate(sq);T=set(toks(en));b=None
    for k,v in OV.items():
        a=k.split(':')
        if a[0]==s and (len(a)==1 or a[1] in T): b=v
    if b: return b,'hand'
    if s in KEEP and sn: return sn,'keep'
    for _,c,h in solve(w,en):
        if aram(c): continue
        if sn and h[0] in('skel','weak','root') and kin(sn,c): return sn,'kin'
        return c,h[0]
    return sn,''
OV.update({k:v for k,v in (l.split(' ') for l in open('ov2.txt').read().strip().split(';'))})
def norm(w,en):
    s=w.translate(sq)
    if 'Yahawah' in en:
        m=re.match(r'^([והבלכמש]{0,3}?)(ה|יי|ייי|יהוה)$',s)
        if m: return (m[1]+'יהוה').translate(pa),'YHWH'
    if 'אלוק' in s:
        t=s.replace('אלוק','אלה').replace('אלהיי','אלהי')
        return t.translate(pa),'EL'
    return w,''
