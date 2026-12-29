"""Check a fresh build against the shipped detail map: same localities, same holders."""
import csv,json
from pathlib import Path
R=Path(__file__).resolve().parents[2];D=R/'data/lebanon-1975-1990'
# Codes used by assign_control.py, and the sides they stand for in data/mena/states.json
SIDE={'gv':'lebanon','lf':'lebanese-forces','ma':'marada','sy':'syria-assad','pl':'fatah','il':'israel','sl':'sla','un':'unifil','ps':'psp','am':'amal','hz':'hezbollah','co':'none','ao':'aoun'}
towns=[g['properties'] for g in json.load(open(D/'towns.json'))['objects']['towns']['geometries']]
rows=list(csv.reader(open(D/'control.csv',encoding='utf-8')))[1:]
a={(p['n'],p['d'],i):r[3:] for i,(p,r) in enumerate(zip(towns,rows))}
b={(p['n'],p['d'],i):[SIDE[c] for c in p['c'].split()] for i,p in enumerate(g['properties'] for g in json.load(open(R/'build/map.json'))['objects']['a']['geometries'])}
diff=[k for k in a if a[k]!=b.get(k)]
print(len(a),'localities,',len(diff),'differences',diff[:5]);raise SystemExit(bool(diff) or len(a)!=len(b))
