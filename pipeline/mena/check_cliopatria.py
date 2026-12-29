"""Compares our control table with Cliopatria (Seshat, CC BY 4.0), an independent map of historical states.
It is coarse and has its own errors, so differences are leads to look into, not proof of a mistake.
Records it agrees with for most of their years go to data/mena/cliopatria.json, where collect_sources.py counts them as one more independent source.
Usage: python3 -I pipeline/mena/check_cliopatria.py path/to/cliopatria.geojson"""
import json,sys
from collections import Counter,defaultdict
from pathlib import Path
from shapely.geometry import shape,box
from shapely.strtree import STRtree
R=Path(__file__).resolve().parents[2]
A=json.load(open(R/'app/data/mena/atlas.json'));raw=json.load(open(R/'raw/mena/cells.geojson'))['features']
props=[g['properties'] for g in json.load(open(R/'app/data/mena/cells.json'))['objects']['cells']['geometries']]
geo={(f['properties']['c'],f['properties']['n'],f['properties'].get('z')):shape(f['geometry']) for f in raw}
pts=[geo[p['c'],p['n'],p.get('z')].representative_point() for p in props]
region=box(-20,2,66,45);recs=[]
for f in json.load(open(sys.argv[1]))['features']:
    p=f['properties']
    if p['ToYear']<1900 or p.get('Type')not in(None,'POLITY'): continue
    g=shape(f['geometry'])
    if g.intersects(region): recs.append((p['FromYear'],p['ToYear'],p['Name'],g))
tree=STRtree([r[3] for r in recs]);year=lambda i,y:next((r for r in reversed(A['runs'][i]) if r[0]<=y))
SAME=json.load(open(R/'pipeline/mena/cliopatria_names.json'));seen=Counter();diff=defaultdict(list);same=total=0;votes=defaultdict(Counter)
for i,pt in enumerate(pts):
    hits=[recs[j] for j in tree.query(pt,predicate='intersects')]
    for y in range(1901,2025):
        names={h[2] for h in hits if h[0]<=y<=h[1]}
        if not names: continue
        ours=year(i,y);total+=1;hit=next((n for n in names if ours[1] in SAME.get(n,[])),None);votes[ours[3]][hit]+=1
        if hit: same+=1
        else: diff[props[i]['c'],ours[1],ours[2],'/'.join(sorted(names))].append((y,props[i]['n']))
        seen.update(names)
print(f'{same} of {total} province-years agree ({same/total:.1%})')
print('names without a match in our list:',[(n,c) for n,c in seen.most_common() if n not in SAME])
for k,v in sorted(diff.items(),key=lambda e:-len(e[1])):
    ys=sorted({y for y,_ in v});ns={n for _,n in v}
    print(f"{k[0]} ours={k[1]} ({k[2]}) theirs={k[3]}: {ys[0]}-{ys[-1]}, {len(ns)} provinces, {len(v)} province-years{': '+', '.join(sorted(ns)) if len(ns)<5 else ''}")
out={}
for k,v in votes.items():
    if k<0 or A['control'][k].get('zone'): continue
    r=A['control'][k];n,c=max(((n,c) for n,c in v.items() if n),key=lambda e:e[1],default=(None,0))
    if sum(c for n,c in v.items() if n)>=.8*sum(v.values()): out['|'.join((r['area'],r['state'],r['from']))]=n
json.dump(dict(sorted(out.items())),open(R/'data/mena/cliopatria.json','w'),ensure_ascii=False,indent=1);print(len(out),'control records confirmed')
