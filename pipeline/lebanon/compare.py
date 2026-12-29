"""Check a fresh build against the shipped map: same localities, same holders."""
import json
from pathlib import Path
R=Path(__file__).resolve().parents[2]
def load(p):return {(g['properties']['n'],g['properties']['d'],i):g['properties']['c'] for i,g in enumerate(json.load(open(p))['objects']['a']['geometries'])}
a,b=load(R/'app/lebanon/map.json'),load(R/'build/map.json')
diff=[k for k in a if a[k]!=b.get(k)]
print(len(a),'localities,',len(diff),'differences',diff[:5]);raise SystemExit(bool(diff) or len(a)!=len(b))
