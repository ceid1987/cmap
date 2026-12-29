"""Assign one holder per locality per date for Lebanon, 1975 to 1990.

PROTOTYPE CODE. Reads coloured reference maps, matches them to locality boundaries, then applies
hand-written corrections. The corrections are historical judgement calls: see docs/HANDOFF.md.
"""
import json,re,collections
import numpy as np
from PIL import Image
from shapely.geometry import shape,mapping,Point,Polygon,box
from shapely.ops import unary_union
from shapely import make_valid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];RAW=ROOT/'raw';REF=ROOT/'data/lebanon-1975-1990/reference-maps';OUT=ROOT/'build';OUT.mkdir(exist_ok=True)
raw=json.load(open(RAW/'lebanon-geo-dashboard/lebanon_data_tagged.geojson'))
A=[]
for i,f in enumerate(raw['features']):
    p=f['properties'];g=make_valid(shape(f['geometry']));q=g.representative_point()
    A.append(dict(i=i,n=p['ADM3_EN'],d=p['ADM2_EN'],g=g,x=q.x,y=q.y))
leb=unary_union([a['g'].buffer(1e-5) for a in A]);LB=leb.bounds;print('bounds',LB)
real=[a for a in A if a['d']!='Conflict' and 'itige' not in a['n']]
for a in A:
    if a not in real:
        b=min(real,key=lambda r:(r['x']-a['x'])**2+(r['y']-a['y'])**2);a['d']=b['d'];a['n']='Disputed strip near '+b['n']
PAL=dict(sy=(0,128,0),pl=(0,255,0),lf=(255,0,255),il=(255,255,0),un=(0,128,255),ao=(255,176,60),se=(112,80,200))
def readmap(y,keys):
    im=np.asarray(Image.open(REF/f'{y}.jpg').convert('RGB')).astype(int)[360:621,479:722]
    pal=np.array([PAL[k] for k in keys]);d=np.abs(im[:,:,None,:]-pal).sum(3);c=d.argmin(2);ok=d.min(2)<110
    cc=np.where(ok,c,-1);same=sum((np.roll(cc,(u,v),(0,1))==cc).astype(int) for u in(-1,0,1) for v in(-1,0,1));core=ok&(same>=7)
    ys,xs=np.where(ok);x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
    print(y,(x0,x1,y0,y1),{k:int((ok&(c==j)).sum()) for j,k in enumerate(keys)})
    ys,xs=np.where(core);P=np.array([(xx,yy) for yy,xx in zip(ys,xs)]);C=c[ys,xs];out={}
    inside=0
    for a in A:
        px=x0+(a['x']-LB[0])/(LB[2]-LB[0])*(x1-x0)-.5;py=y0+(LB[3]-a['y'])/(LB[3]-LB[1])*(y1-y0)-.5
        dd=((P-[px,py])**2).sum(1);n=dd.argsort()[:3];inside+=dd[n[0]]<8
        out[a['i']]=keys[collections.Counter(C[n]).most_common(1)[0][0]]
    print('  fit',round(inside/len(A),3));return out
m76=readmap(1976,['sy','pl','lf']);m83=readmap(1983,['sy','lf','il','un']);m90=readmap(1990,['sy','lf','ao','un','se'])
# --- 1986 CIA map, georeferenced on its own city dots
cp=[(596,196,35.845,34.437),(302,828,35.196,33.272),(756,434,36.209,34.006),(272,911,35.139,33.118),(478,684,35.585,33.545),(384,673,35.372,33.561),(493,445,35.618,33.981),(529,760,35.685,33.398),(481,789,35.592,33.361),(470,606,35.558,33.680)]
M=np.array([(a,b,1) for a,b,_,_ in cp]);T,_,_,_=np.linalg.lstsq(M,np.array([(c,d) for _,_,c,d in cp]),rcond=None)
print('cia residual km',np.round(np.hypot(*((M@T-np.array([(c,d) for *_,c,d in cp]))*[92,111]).T),1))
def pg(pts):return Polygon([tuple(np.array([x,y,1])@T) for x,y in pts]).buffer(0)
Z86=[('lf',pg([(480,295),(513,289),(555,297),(585,270),(610,280),(640,290),(660,312),(671,350),(668,395),(650,440),(620,470),(567,487),(555,505),(513,521),(485,528),(456,515),(452,487),(440,470)])),
('hz',pg([(780,220),(830,250),(862,300),(862,350),(820,400),(790,450),(770,500),(700,535),(640,575),(590,570),(562,550),(570,535),(640,490),(690,410),(710,310),(740,265)])),
('co',pg([(370,650),(392,650),(430,657),(468,657),(466,710),(425,692),(360,692)])),
('sl',pg([(468,657),(513,640),(519,735),(470,742),(455,725),(466,705)])),
('ps',pg([(410,547),(456,520),(485,530),(513,521),(545,580),(513,640),(468,657),(430,657),(370,650),(390,600)])),
('co',pg([(545,580),(585,600),(600,645),(650,660),(700,665),(650,715),(600,755),(519,735),(513,640)])),
]
west={'Ain el-Mreisseh','Ras Beyrouth','Moussaytbeh','Minet el-Hosn','Mazraa','Bachoura','Zoukak el-Blatt'}
south_sub={'Chiyah','Haret Hreik','Laylakeh','Bourj El-Brajneh','Tahouitat El Ghadir'}
east={'Marfaa','Saifeh','Remeil','Medawar','Achrafieh','Beirut Central District'}
army={'Baabda','Hadath Beyrouth','Boutchay','Merdache','Louayzeh Baabda','Kfar Chima','Ouadi Chahrour Es-Soufla','Ouadi Chahrour El Aaoulia','Haret Es-Sit','Bsaba Baabda','Aaraiya','Furn Ech-Chebbak'}
isr=json.load(open(RAW/'ne_10m_admin_0_countries.geojson'));C={f['properties']['ADMIN']:make_valid(shape(f['geometry'])) for f in isr['features'] if f['properties']['ADMIN'] in('Israel','Syria','Palestine','Jordan','Cyprus','Turkey','Iraq','Egypt','Lebanon')}
disp=json.load(open(RAW/'ne_10m_admin_0_disputed_areas.geojson'))
golan=[make_valid(shape(f['geometry'])) for f in disp['features'] if 'Golan' in str(f['properties'].get('BRK_NAME'))]
south=C['Israel'].difference(unary_union(golan)) if golan else C['Israel']
def dkm(a):return a['g'].representative_point().distance(south)*102
for a in A:a['k']=dkm(a)
def souk(a):return a['d']=='Aley' and re.search('Souq El-?Gharb|Souk El-?Gharb|Souq Al|Kayfoun',a['n'])
def bk(a):return a['d'] in('Zahle','West Bekaa','Rachaya','Baalbek','El Hermel')
S={}
# 1975
S['1975']={a['i']:('pl' if a['d']=='Hasbaya' and a['x']>35.68 else 'gv') for a in A}
s={}
for a in A:
    k=m76[a['i']]
    if a['n'] in west or a['n'] in south_sub or a['d']=='Tripoli':k='sy'
    if a['n'] in east:k='lf'
    s[a['i']]=k
S['1976']=s
s={}
for a in A:
    k=S['1976'][a['i']]
    if a['d'] in('Zgharta',):k='ma'
    elif a['d'] in('Bcharre','El Koura','El Minieh-Dennie','Baalbek'):k='sy'
    b=m83[a['i']]
    if a['y']<33.40:
        if b=='lf' and a['k']<11:k='sl'
        elif b=='un':k='un'
    s[a['i']]=k
S['1978']=s
s={}
for a in A:
    k=m83[a['i']]
    if k=='lf' and a['y']<33.5:k='sl'
    if a['d']=='Zgharta':k='ma'
    if a['n'] in west or a['n'] in {'Bourj El-Brajneh','Haret Hreik','Chiyah'}:k='pl'
    if a['n'] in east:k='lf'
    s[a['i']]=k
S['1982']=s
S['1983']={a['i']:('gv' if a['n'] in west|south_sub|army else S['1982'][a['i']]) for a in A}
s={}
for a in A:
    k=S['1983'][a['i']]
    if a['n'] in west|south_sub:k='am'
    elif a['n'] in army or souk(a):k='gv'
    elif a['d']=='Aley' or (a['d']=='Baabda' and k in('il','gv')):k='ps'
    elif a['d']=='Chouf':k='lf' if a['x']<35.47 and a['y']<33.70 else 'ps'
    elif k=='il' and a['y']>33.60 and a['x']<35.68 and not bk(a):k='ps'
    s[a['i']]=k
S['1984']=s
s={}
for a in A:
    P=Point(a['x'],a['y']);k='sy'
    for z,g in Z86:
        if g.contains(P):k=z;break
    else:
        if a['y']<33.56 and not bk(a):k='am'
    if a['y']<33.56 and a['k']<9.5 or a['d']=='Hasbaya' and a['y']<33.42 or a['d']=='Marjaayoun' and a['y']>33.27 and a['x']>35.52:k='sl'
    if a['d']=='Jezzine' and k in('am','ps') and a['x']>35.52:k='sl'
    if a['n'] in west:k='co'
    if a['n'] in south_sub:k='am'
    if a['n'] in east:k='lf'
    if a['n'] in army or souk(a):k='gv'
    if a['d'] in('Aley','Chouf') and k in('sy','lf','am','co') :k='ps'
    if a['d']=='Baabda' and k=='am' and a['n'] not in south_sub:k='ps'
    if a['d']=='El Meten' and k=='ps':k='sy'
    if a['d']=='Zgharta':k='ma'
    if a['d']=='Saida' and k=='ps':k='co'
    if a['d'] in('Hasbaya','Rachaya','Marjaayoun') and k in('sy','am') and a['x']>35.5 and a['y']<33.52:k='co' if a['y']>=33.42 and a['d']!='Marjaayoun' else 'sl'
    if k=='hz' and (a['x']-35.902)**2*.69+(a['y']-33.846)**2<.045**2:k='sy'
    s[a['i']]=k
S['1986']=s
s=dict(s)
for a in A:
    if a['n'] in west:s[a['i']]='sy'
    if a['n'] in south_sub:s[a['i']]='hz'
S['1988']=s
s=dict(s)
for a in A:
    k=m90[a['i']]
    if a['n'] in east:s[a['i']]='lf'
    elif a['n'] in army or souk(a):s[a['i']]='ao'
    elif k in('lf','ao') and s[a['i']] in('lf','gv','ao'):s[a['i']]=k
    elif s[a['i']]=='lf':s[a['i']]='sy'
S['1990a']=s
S['1990b']={i:('gv' if k=='ao' else k) for i,k in s.items()}
# Stray 'Syria' pocket next to the security zone, 1986 onward: drawn as contested
for y in('1986','1988','1990a','1990b'):
    for a in A:
        if S[y][a['i']]=='sy' and 33.35<a['y']<33.5 and 35.58<a['x']<35.76:S[y][a['i']]='co'
for k,v in S.items():print(k,collections.Counter(v.values()))
keys=list(S)
feats=[dict(type='Feature',properties=dict(n=a['n'],d=a['d'],c=' '.join(S[k][a['i']] for k in keys)),geometry=mapping(a['g'])) for a in A]
json.dump(dict(type='FeatureCollection',features=feats),open(OUT/'areas.geojson','w'))
win=box(33.2,31.2,38.2,36.0)
lb=leb.buffer(.004)
nb=[]
for n in('Israel','Syria','Palestine','Jordan','Cyprus','Turkey','Iraq','Egypt'):
    g=C.get(n)
    if g is None:continue
    if n=='Israel' and golan:g=g.difference(unary_union(golan))
    if n=='Syria' and golan:g=unary_union([g]+golan)
    l=g.boundary.intersection(win).difference(lb.buffer(.022))
    if not l.is_empty:nb.append(dict(type='Feature',properties=dict(n=n,t='b'),geometry=mapping(l.simplify(.002))))
if golan:nb.append(dict(type='Feature',properties=dict(n='Golan',t='g'),geometry=mapping(unary_union(golan).boundary.difference(lb.buffer(.01)).simplify(.002))))
json.dump(dict(type='FeatureCollection',features=nb),open(OUT/'neighbours.geojson','w'))
