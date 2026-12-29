"""Cuts provinces along the line between two sides, so that a zone shows at its real size and not as a whole province.
data/mena/zones.json says which provinces and which sources: town by town control maps from Wikipedia (raw/mena/live/, one state per year) or a detail map in data/.
Every province is divided into the land nearest to each town. Land whose towns had the same holders in every year becomes one piece.
Reads raw/mena/cells-whole.geojson, writes raw/mena/cells.geojson and data/mena/extents.json. Run by build_cells.sh."""
import collections,csv,datetime,json,math,re,sys
from pathlib import Path
from shapely import STRtree,voronoi_polygons
from shapely.geometry import MultiPoint,Point,mapping,shape
from shapely.ops import unary_union
sys.path.insert(0,str(Path(__file__).parent));from live import load,SIZE,marks
R=Path(__file__).resolve().parents[2];D=R/'data/mena';C=R/'raw/mena/cells.geojson';WHOLE=R/'raw/mena/cells-whole.geojson'
Z=json.load(open(D/'zones.json'));countries=json.load(open(D/'states.json'))['countries'];cells=json.load(open(WHOLE))['features'];now=datetime.date.today().year
own=lambda c,y:[s for s,f in countries[c]['own'] if f<=f'{y}-12-31'][-1]
km2=lambda g:g.area*111.32*110.9*math.cos(math.radians(g.centroid.y))
def parts(g): return [p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>0]
# Hilltops, bases and similar posts say who holds that spot, not the land around it
POST=re.compile(r'abm|peak|jet|4x4|tower|anchor|gota|icon',re.I)
SKIP=re.compile(r'arc|mountain pass|circle|arrow|military-icon|overlay',re.I)
def reading(z,m,y):
    """Who holds each place on a map in a year: [(lon, lat, side or None, contested)]"""
    out=[];meta=[]
    for page,years in m['pages'].items():
        colours=[c for a,c in sorted((int(a),c) for a,c in years.items()) if a<=y][-1]
        j=load(page,y)
        if not j or int(j['at'][:4])<y-1: continue
        meta.append([j['page'],j['id'],j['at']]);l=marks(j['text']);rings=[(x,q,n.lower()) for x,q,n,*_ in l if 'circle' in n.lower()]
        for x,q,n,lab,_ in l:
            if SKIP.search(n): continue
            low=n.lower();hit=[(low.find(k),s) for k,s in colours.items() if re.search(r'(?<![a-z])'+k+r'(?![a-z])',low.replace('darkred','dark red'))]
            # "dark red" also contains "red": keep the longest name at the same spot
            names=[k for k in colours if re.search(r'(?<![a-z])'+k+r'(?![a-z])',low.replace('darkred','dark red'))];names=[k for k in names if not any(k!=o and k in o for o in names)]
            sides=list(dict.fromkeys(s for k in names for s in colours[k].split('+')))
            if not sides: continue
            if sides==['ring']:   # A place that keeps out of it counts as held by whoever surrounds it, if anyone does
                r=[a for b,c,a in rings if abs(b-x)+abs(c-q)<.012];s=next((colours[k] for k in colours if r and k in r[0]),'own');sides=[s]
            out.append((x,q,sides,bool(POST.search(n)),lab))
    return out,meta
report=[];ext=[];new=[];done=set()
for z in Z:
    mine=[f for f in cells if any(f['properties']['c']==a[:3] and (len(a)==3 or f['properties']['n']==a[4:]) for a in z['provinces'])];done|={id(f) for f in mine}
    area=unary_union([shape(f['geometry']) for f in mine]);wide=area.buffer(.05);inside=area.buffer(.004);k=math.cos(math.radians(area.centroid.y));year={};metas={};src={}
    for m in z['from']:
        if 'detail' in m:
            P=R/'data'/m['detail'];t=json.load(open(P/'points.json'));rows=list(csv.DictReader(open(P/'control.csv',encoding='utf-8')))
            dates=[h for h in rows[0] if re.fullmatch(r'\d{4}-\d\d',h)]
            for y in range(m['years'][0],m['years'][1]+1):
                d=[x for x in dates if int(x[:4])<=y][-1];only=m.get('sides');to=m.get('as',{})
                year[y]=[(x,q,['none' if r[d]=='none' else to.get(r[d],r[d])] if not only or r[d] in only else [''],False,'') for (x,q),r in zip(t,rows)];metas[y]=[[m['detail'],d]];src[y]=m['source']
        else:
            before={}
            for y in range(m['years'][0],min(m['years'][1],now)+1):
                l,meta=reading(z,m,y)
                # Places that a neighbour held before the war lie on its side of the border, even if the coarse border says otherwise
                if m.get('before')==y: before={p[4] for p in l if p[4] and p[2]!=['own']};continue
                if not m.get('across'): l=[p for p in l if p[4] not in before and inside.contains(Point(p[0],p[1]))]   # a place across the border says nothing about this side
                # "across": the towns just over the border do count, where one side holds a strip along all of it
                else: l=[p for p in l if inside.contains(Point(p[0],p[1])) or wide.contains(Point(p[0],p[1])) and p[2]!=['own']]
                if len(l)>=z.get('least',8): year[y]=l;metas[y]=meta;src[y]=m['source']
    if not year: print(z['id'],'no data yet');new+=mine;continue
    # One seed per place, thinned out to the spacing the map needs
    gap=z['spacing']/111;seeds=[];grid={}
    for x,q in sorted({(x,q) for l in year.values() for x,q,*_ in l},key=lambda p:(-SIZE.get(p,0),p)):
        c=(round(x*k/gap),round(q/gap))
        if c not in grid: grid[c]=1;seeds.append((x,q))
    # Land that only counts for a short way around a place needs an edge there: a ring of points twice as far out
    few=set(z.get('local',[]));rims=[]
    for l in year.values():
        for x,q,s,post,_ in l:
            if few&set(s): rims.append((x,q,z.get('local_km',8)))
    for x,q,far in dict.fromkeys(rims):
        for n in range(8):
            a,b=x+2*far/111/k*math.cos(n*math.pi/4),q+2*far/111*math.sin(n*math.pi/4);c=(round(a*k/gap),round(b/gap))
            if c not in grid and inside.contains(Point(a,b)): grid[c]=1;seeds.append((a,b))
    pts=[Point(x*k,q) for x,q in seeds];look={}
    for y,l in year.items():
        # A group with a presence but no firm land ("local") marks its surroundings only, like a post
        a=[p for p in l if not p[3] and not few&set(p[2])];b=[p for p in l if p[3] or few&set(p[2])];look[y]=[(STRtree([Point(p[0]*k,p[1]) for p in q]),q) for q in(a,b)]
    # Farther than this from any town on the map, nothing is known: the provinces table decides
    reach=z.get('reach',30)/111
    def near(y,p):
        (ta,a),(tb,b)=look[y];i=ta.nearest(p) if a else None;j=tb.nearest(p) if b else None
        da=ta.geometries[i].distance(p) if a else 9;db=tb.geometries[j].distance(p) if b else 9
        if db<da and db<=(z.get('local_km',8) if set(b[j][2])&set(z.get('local',[])) else z.get('post_km',1.2))/111: return '+'.join(b[j][2])
        # Where a map shows few places, a village taken by the other side must not claim all the empty land around it
        if da<=reach and z.get('hold_km') and a[i][2]!=['own'] and a[i][4] and da>[v for k,v in z['hold_km'].items() if int(k)<=y][-1]/111: return 'own'
        return '+'.join(a[i][2]) if da<=reach else ''
    vec=[tuple(near(y,p) for y in sorted(look)) for p in pts]
    V=voronoi_polygons(MultiPoint(pts),extend_to=shape({'type':'Polygon','coordinates':[[(a*k,b) for a,b in wide.envelope.exterior.coords]]}));T=STRtree(pts)
    zone=[None]*len(pts)
    from shapely.affinity import scale
    for g in V.geoms:
        i=T.nearest(g.representative_point());j=[n for n in T.query(g,predicate='intersects')];i=j[0] if len(j)==1 else i;zone[i]=scale(g,1/k,1,origin=(0,0))
    held={};ys=sorted(look)
    for f in mine:
        g=shape(f['geometry']).buffer(0);c=f['properties'];by=collections.defaultdict(list)
        for i,v in enumerate(zone):
            if v is not None and v.intersects(g):
                q=v.intersection(g)
                if q.area>0: by[vec[i]].append(q)
        P=[[p,v] for v,l in by.items() for p in parts(unary_union(l))]
        # Specks join the neighbour they share most of their edge with. One around a large town stays, however small: sieges show there
        town=[Point(*s) for s in seeds if SIZE.get(s,0)>=z.get('town',99)]
        while len(P)>1:
            l=[i for i in range(len(P)) if km2(P[i][0])<z['least_km2'] and not(km2(P[i][0])>2 and any(P[i][0].contains(t) for t in town))]
            if not l: break
            s=min(l,key=lambda i:P[i][0].area)
            p,_=P.pop(s);n=max(range(len(P)),key=lambda i:P[i][0].buffer(1e-6).intersection(p.boundary).length if P[i][0].distance(p)<1e-6 else -1)
            P[n][0]=unary_union([P[n][0],p.buffer(1e-7)]).buffer(0)
        # Neighbours that ended up with the same history are one piece
        same=collections.defaultdict(list)
        for p,v in P: same[v].append(p)
        P=[[p,v] for v,l in same.items() for p in parts(unary_union(l))]
        # Islands stay with the mainland part of the same history, or the largest part if they are small
        P.sort(key=lambda e:-e[0].area);main=[];isle=[]
        for i,e in enumerate(P): (isle if i and not any(e[0].distance(o[0])<1e-6 for o in P if o is not e) else main).append(e)
        for e in isle:
            to=next((m for m in main if m[1]==e[1]),main[0] if km2(e[0])<z['least_km2'] else None)
            if to: to[0]=unary_union([to[0],e[0]])
            else: main.append(e)
        P=main
        for i,(p,v) in enumerate(P):
            props={**c,**({'z':i} if len(P)>1 else {})};new.append({'type':'Feature','properties':props,'geometry':mapping(p)});h=[]
            for y,s in zip(ys,v):
                if not s: h.append([y,'','']);continue
                o=own(c['c'],y);s=[o if q=='own' else q for q in s.split('+')];other=[q for q in s if q!=o]
                h.append([y,(other or [o])[0],'contested' if len(set(s))>1 or s==['none'] else 'own' if s==[o] else 'occupied'])
            held[f"{c['c']}/{c['n']}/{i if len(P)>1 else ''}"]=[q for n,q in enumerate(h) if not n or q[1:]!=h[n-1][1:] or q[0]!=h[n-1][0]+1]+[]
            for y,s,kd in h:
                if s: report.append((z['id'],y,s,kd,km2(p)))
    last=max(ys);ext.append({'id':z['id'],'source':{y:src[y] for y in ys},'years':ys,'at':{y:metas[y] for y in ys},'held':held})
    print(z['id'],len(mine),'provinces,',len(held),'pieces,',len(seeds),'places, years',ys[0],'to',last)
for f in cells:
    if id(f) not in done: new.append(f)
# Places whose holder is certain. If one is wrong, nothing is written
at=lambda x,q:next((f['properties'] for f in new if shape(f['geometry']).contains(Point(x,q))),None);H={k:(e['years'],h) for e in ext for k,h in e['held'].items()};wrong=[]
for r in csv.DictReader(open(D/'checkpoints.csv',encoding='utf-8')):
    p=at(float(r['lon']),float(r['lat']));y=int(r['year']);ys,h=H.get(f"{p['c']}/{p['n']}/{p.get('z','')}",([],[]));got=next((q[1] for q in reversed(h) if q[0]<=y),'') if y in ys else ''
    if got and got!=r['side'] or not got and r['side']!=own(p['c'],y): wrong.append(f"{r['place']} {y}: {got or 'no zone'}, should be {r['side']} ({r['source']})")
if wrong: raise SystemExit('\n'.join(wrong))
json.dump({'type':'FeatureCollection','features':new},open(C,'w'));json.dump(ext,open(D/'extents.json','w'),ensure_ascii=False,indent=0)
sums=collections.Counter()
for i,y,s,kd,a in report: sums[i,y,s,kd]+=a
for (i,y,s,kd),a in sorted(sums.items()):
    if y in(1975,1982,1986,1995,2015,2017,2020,2024,2025,now): print(f'  {i} {y} {s} {kd}: {a:,.0f} km2')
