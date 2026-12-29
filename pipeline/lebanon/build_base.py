"""Build the static backdrop: land, built-up areas, roads, rivers and lakes (Natural Earth 10m)."""
import json
from shapely.geometry import shape,mapping,box
from shapely.ops import unary_union
from shapely import make_valid
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2];RAW=ROOT/'raw';OUT=ROOT/'build'
load=lambda f:json.load(open((OUT if f=='areas.geojson' else RAW)/f))['features']
big=box(29,27.5,44,40.5);win=box(33,31,39,36.5)
leb=unary_union([make_valid(shape(f['geometry'])).buffer(1e-5) for f in load('areas.geojson')])
land=unary_union([make_valid(shape(f['geometry'])).intersection(big) for f in load('ne_10m_admin_0_countries.geojson') if shape(f['geometry']).intersects(big) and f['properties']['ADMIN']!='Lebanon']+[leb])
land=land.buffer(.03).buffer(-.03).simplify(.002)
out=[('land',land)]
def lines(f,ok=lambda p:True):
    g=[shape(x['geometry']) for x in load(f) if x['geometry'] and ok(x['properties'])]
    g=[a.intersection(win) for a in g if a.intersects(win)];print(f,len(g));return unary_union(g).simplify(.0015)
def big_road(p):return p.get('type') in('Major Highway','Beltway','Bypass') or (p.get('scalerank') or 99)<=6
out+=[('urban',lines('ne_10m_urban_areas.geojson')),('road1',lines('ne_10m_roads.geojson',big_road)),('road2',lines('ne_10m_roads.geojson',lambda p:not big_road(p) and 'Ferry' not in str(p.get('type')))),('river',lines('ne_10m_rivers_lake_centerlines.geojson')),('lake',lines('ne_10m_lakes.geojson'))]
import re
def rnd(o):return [rnd(x) for x in o] if isinstance(o,(list,tuple)) else round(o,4)
def geo(g):
    m=mapping(g)
    if m['type']=='GeometryCollection':
        ps=[a for a in g.geoms if a.geom_type in('LineString','Polygon','MultiPolygon','MultiLineString')];m=mapping(unary_union(ps))
    return dict(type=m['type'],coordinates=rnd(m['coordinates']))
json.dump({n:geo(g) for n,g in out},open(OUT/'base.json','w'),separators=(',',':'))
