"""Cuts Natural Earth provinces into map cells. A few are split where an old border crosses a modern province."""
import json,sys
from pathlib import Path
from shapely.geometry import shape,mapping,box
from shapely.ops import unary_union
raw=Path(sys.argv[1])
COUNTRIES='MAR SAH DZA TUN LBY EGY SDN SDS ISR PSX JOR LBN SYR IRQ IRN TUR CYP CYN ESB WSB CNM SAU YEM OMN ARE QAT BHR KWT'.split()
load=lambda n:json.load(open(raw/f'{n}.geojson'))['features']
cells=[];jawf=[]
def add(c,n,g):
    if not g.is_empty: cells.append({'type':'Feature','properties':{'c':c,'n':n},'geometry':mapping(g)})
# Merged into one cell: provinces too small to matter at this scale
WHOLE={'QAT','BHR','KWT','PSX'}
world=box(-45,-25,95,64);whole={}
golan=[shape(f['geometry']) for f in load('ne_10m_admin_0_disputed_areas') if 'Golan' in (f['properties'].get('NAME') or '')]
golan=unary_union(golan) if golan else None
for f in load('ne_10m_admin_1_states_provinces'):
    p=f['properties'];c=p['adm0_a3'];n=p['name'] or 'Unnamed'
    if c not in COUNTRIES or not f['geometry']: continue
    g=shape(f['geometry']).buffer(0)
    if c in('ESB','WSB','CNM'): c,n='CYP','UK bases' if c!='CNM' else 'UN buffer zone'
    if c in WHOLE and c!='PSX': whole.setdefault(c,[]).append(g);continue
    if c=='MAR' and n in('Tanger - Tétouan','Taza - Al Hoceima - Taounate','Oriental'):   # Spanish protectorate, about 35 N
        add(c,n+' (north)',g.intersection(box(-20,34.95,66,45)));add(c,n,g.intersection(box(-20,0,66,34.95)));continue
    if c=='MAR' and n=='Guelmim - Es-Semara':                                             # Western Sahara line, 27 40 N
        add(c,n,g.intersection(box(-20,27.667,66,45)));add('ESH','Es-Semara',g.intersection(box(-20,0,66,27.667)));continue
    if c=='MAR' and n in('Laâyoune - Boujdour - Sakia El Hamra','Oued el Dahab'): c='ESH'
    if c=='CYN': c,n='CYP','Northern Cyprus'
    if c=='SAH': c,n='ESH','East of the berm'
    if golan is not None and c in('ISR','SYR') and g.intersects(golan):
        cut=g.intersection(golan)
        if cut.area>1e-4: add('SYR','Golan Heights',cut);g=g.difference(golan)
    if c=='SAU' and n in('Al Jawf','Tabuk'):   # Natural Earth runs Al Jawf to Aqaba. The land along the Hejaz railway belongs to Tabuk
        strip=box(34,27.5,37.2,30);jawf.append((n,g));continue
    add(c,n,g)
jawf=dict(jawf);add('SAU','Al Jawf',jawf['Al Jawf'].difference(strip));add('SAU','Tabuk',unary_union([jawf['Tabuk'],jawf['Al Jawf'].intersection(strip)]))
NAMES={'QAT':'Qatar','BHR':'Bahrain','KWT':'Kuwait'}
for c,gs in whole.items(): add(c,NAMES[c],unary_union(gs))
used=unary_union([shape(c['geometry']).buffer(.01) for c in cells])
def out(name,fs): json.dump({'type':'FeatureCollection','features':fs},open(raw/f'{name}.geojson','w'))
out('cells-whole',cells)
out('around',[{'type':'Feature','properties':{'n':f['properties']['NAME']},'geometry':mapping(g)} for f in load('ne_50m_admin_0_countries')
    if f['properties']['ADM0_A3'] not in COUNTRIES and not (g:=shape(f['geometry']).buffer(0).intersection(world).difference(used)).is_empty])
out('lakes',[{'type':'Feature','properties':{},'geometry':mapping(g)} for f in load('ne_50m_lakes') if not (g:=shape(f['geometry']).buffer(0).intersection(world)).is_empty and g.area>.05 and g.intersects(box(-20,0,70,46))])
out('rivers',[{'type':'Feature','properties':{},'geometry':mapping(g)} for f in load('ne_50m_rivers_lake_centerlines') if f['properties'].get('scalerank',9)<=5 and not (g:=shape(f['geometry']).intersection(box(-20,2,66,45))).is_empty])
print(len(cells),'cells');print([c['properties'] for c in cells if c['properties']['c'] in('ESH','ISR','PSX','CYP') or 'Golan' in c['properties']['n'] or 'north)' in c['properties']['n'] or 'UNDOF'==c['properties']['n']])
