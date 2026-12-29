"""What lies on the land everywhere, for when the map is zoomed in: built-up areas, main and other roads, and towns.
Sources: Natural Earth 1:10m (public domain) and, for smaller places in recent wars, the places on the town by town control maps (raw/mena/live/).
Writes raw/mena/g-*.geojson and raw/mena/places.json. Run by build_ground.sh."""
import json,math,re,sys
from pathlib import Path
from shapely import STRtree
from shapely.geometry import Point,mapping,shape
from shapely.ops import unary_union
from shapely.prepared import prep
sys.path.insert(0,str(Path(__file__).parent));from live import marks
R=Path(__file__).resolve().parents[2];RAW=R/'raw/mena';load=lambda n:json.load(open(RAW/n))['features']
land=unary_union([shape(f['geometry']).buffer(.003) for f in load('cells-whole.geojson')]);box=land.envelope;P=prep(land)
def cut(n,keep=lambda p:True):
    out=[]
    for f in load(n):
        if not keep(f['properties']): continue
        g=shape(f['geometry'])
        if not g.intersects(box) or not P.intersects(g): continue
        g=g if P.contains(g) else g.buffer(0).intersection(land) if 'Polygon' in g.geom_type else g.intersection(land)
        if not g.is_empty: out.append({'type':'Feature','properties':{},'geometry':mapping(g)})
    return out
big=lambda p:p.get('type') in('Major Highway','Beltway','Bypass') and (p.get('scalerank') or 99)<=6 or (p.get('scalerank') or 99)<=4
road=lambda p:(p.get('featurecla') or 'Road')=='Road' and (p.get('scalerank') or 99)<=9
for n,l in(('urban',cut('ne_10m_urban_areas.geojson')),('road1',cut('ne_10m_roads.geojson',lambda p:road(p) and big(p))),('road2',cut('ne_10m_roads.geojson',lambda p:road(p) and not big(p)))):
    json.dump({'type':'FeatureCollection','features':l},open(RAW/f'g-{n}.geojson','w'));print(n,len(l))
out=[];names=set()
for f in load('ne_10m_populated_places.geojson'):
    p=f['properties'];x,y=f['geometry']['coordinates'][:2]
    if not P.contains(Point(x,y)): continue
    pop=p['POP_MAX'] or 0;cap=p.get('ADM0CAP')==1
    out.append([p.get('NAME_EN') or p['NAME'],round(x,3),round(y,3),1 if cap or pop>=900000 else 2 if pop>=200000 else 3 if pop>=50000 else 4,pop])
out.sort(key=lambda r:(r[3],-r[4]));T=[Point(r[1],r[2]) for r in out];tree=STRtree(T)
small={}
for f in sorted((RAW/'live').glob('*.json')):
    j=json.load(open(f))
    for x,y,m,lab,_ in marks(j['text']) if j else []:
        lab=re.sub(r'<[^>]*>.*|\(.*|\'\'+','',lab).strip()
        if not re.match(r'\s*(Location dot|Dot |80x80|Map-ctl2)',m,re.I) or not 2<len(lab)<26 or re.search(r'crossing|presence|camp\b|front|district',lab,re.I) or not P.contains(Point(x,y)): continue
        small.setdefault((lab.lower(),round(x,1),round(y,1)),[lab,round(x,3),round(y,3),5,0])
for r in small.values():
    i=tree.nearest(Point(r[1],r[2]))
    if T[i].distance(Point(r[1],r[2]))>.03: out.append(r)
cc=[(shape(f['geometry']),f['properties']['c']) for f in load('cells-whole.geojson')];CT=STRtree([g for g,_ in cc])
out.sort(key=lambda r:(r[3],-r[4]))
json.dump([r[:4]+[cc[CT.nearest(Point(r[1],r[2]))][1]] for r in out],open(RAW/'places.json','w'),ensure_ascii=False,separators=(',',':'));print(len(out),'places,',[sum(r[3]==k for r in out) for k in range(1,6)])
