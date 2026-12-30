"""Where people died in fighting each year since 1989, from the Georeferenced Event Dataset of the Uppsala Conflict Data Program (UCDP GED, CC BY 4.0).
Adds up its events by place (about 25 km), year and pair of sides, and links each to a conflict in data/mena/conflicts.json. Writes raw/mena/ged.json.
Usage: python3 -I pipeline/mena/deaths.py   (downloads the file, about 30 MB, when it is not in raw/ yet)"""
import collections,csv,io,json,re,urllib.request,zipfile
from pathlib import Path
from shapely import STRtree
from shapely.geometry import Point,shape
R=Path(__file__).resolve().parents[2];RAW=R/'raw/mena';D=R/'data/mena';Z=RAW/'ged/ged251.zip';URL='https://ucdp.uu.se/downloads/ged/ged251-csv.zip'
if not Z.exists(): Z.parent.mkdir(exist_ok=True);Z.write_bytes(urllib.request.urlopen(urllib.request.Request(URL,headers={'User-Agent':'history-map/1.0'}),timeout=300).read())
S=json.load(open(D/'states.json'));own=S['countries'];states=S['states'];conf=json.load(open(D/'conflicts.json'))
F=[(shape(f['geometry']),f['properties']['c']) for f in json.load(open(RAW/'cells-whole.geojson'))['features']];T=STRtree([g for g,_ in F])
def country(x,y): i=T.query(Point(x,y),predicate='intersects');return F[i[0]][1] if len(i) else None
# UCDP's names for the sides, as patterns. A rule with a date or a country holds only from then or there, and goes before the others:
# UCDP keeps calling the holders of the capital the government after they took it, and unrelated groups share short names
ID=json.load(open(Path(__file__).with_name('ucdp_names.json')));land={v['name'].lower():k for k,v in own.items()}
def side(n,date,c0):
    if n=='Civilians': return 'civilians'
    for p,s,when in(q for q in ID if len(q)>2):
        if re.search(p,n,re.I) and when.get('from','')<=date and c0 in when.get('in',[c0]): return s
    m=re.match(r'Government of ([^,(]+)',n)
    if m:
        c=land.get({'Turkiye':'Turkey','Israel':'Israel'}.get(m[1].strip(),m[1].strip()).lower())
        if c: return [s for s,f in own[c]['own'] if f<=date][-1]
    return next((q[1] for q in ID if len(q)==2 and re.search(q[0],n,re.I)),None)
G={};raw=[]
with zipfile.ZipFile(Z) as z:
    for r in csv.DictReader(io.TextIOWrapper(z.open(next(n for n in z.namelist() if n.endswith('.csv'))),'utf-8')):
        x,y=float(r['longitude']),float(r['latitude'])
        if not(-18<x<64 and 3<y<43) or int(r['where_prec'])>4: continue
        raw.append([round(x,3),round(y,3),r['date_start'][:10],r['date_end'][:10],int(r['best'])])
        k=(round(x*4),round(y*4),r['year'],r['dyad_name']);g=G.get(k)
        if g is None: g=G[k]={'n':0,'best':0,'low':0,'high':0,'civ':0,'src':0,'from':'9','to':'','xy':collections.Counter(),'where':collections.Counter(),'a':r['side_a'],'b':r['side_b'],'v':r['type_of_violence']}
        g['n']+=1;b=int(r['best']);g['best']+=b;g['low']+=int(r['low']);g['high']+=int(r['high']);g['civ']+=int(r['deaths_civilians']);g['src']+=max(0,int(r['number_of_sources'] or 0))
        g['from']=min(g['from'],r['date_start'][:10]);g['to']=max(g['to'],r['date_end'][:10]);g['xy'][x,y]+=b+1
        if int(r['where_prec'])<=2: g['where'][re.sub(r'\s*(town|city|village|suburb|district|area|neighbou?rhood).*','',r['where_coordinates'],flags=re.I)]+=b+1
out=[];un=collections.Counter();lost=collections.Counter()
for (gx,gy,yr,dy),g in G.items():
    if g['best']<10: continue
    x,y=g['xy'].most_common(1)[0][0];c=country(x,y)
    if not c: continue
    a,b=side(g['a'],g['to'],c),side(g['b'],g['to'],c);y0=int(yr);best=None
    for s,n in((a,g['a']),(b,g['b'])):
        if not s: un[n]+=g['best']
    for q in conf:
        if not q['from'][:4]<=yr<=(q['to'] or '9999')[:4]: continue
        w=q.get('between') or q.get('victims') or [];hits=len({a,b}&set(w));lc=country(*q['at']);score=3*hits+2*(lc==c)
        if w and not hits and not(lc==c and 'civilians' in(a,b)) : continue
        if not w and lc!=c: continue
        if w and hits==1 and len(w)==2 and not(lc==c): continue
        score-=((int((q['to'] or '2030')[:4])-int(q['from'][:4]))/50)
        if best is None or score>best[0]: best=(score,q['id'])
    if not best: lost[dy]+=g['best'];continue
    out.append({'at':[round(x,3),round(y,3)],'year':y0,'conflict':best[1],'a':a,'b':b,'names':[g['a'],g['b']],'n':g['n'],'best':g['best'],'low':g['low'],'high':g['high'],'civ':g['civ'],'reports':g['src'],'from':g['from'],'to':g['to'],'where':g['where'].most_common(1)[0][0] if g['where'] else ''})
json.dump(raw,open(RAW/'ged_events.json','w'));json.dump(out,open(RAW/'ged.json','w'),ensure_ascii=False);print(len(out),'places by year,',collections.Counter(q['conflict'] for q in out).most_common(50));print('sides without a match',un.most_common(40));print('without a conflict',lost.most_common(25))
