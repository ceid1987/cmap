"""Compares every conflict's dates and place with its Wikipedia article and Wikidata item, and checks that every source article exists.
Writes raw/mena/wikipedia.json (what was found) and prints the differences for a person to look at.
Usage: python3 -I pipeline/mena/check_wikipedia.py [--saved]   (--saved only downloads articles it does not have yet)"""
import csv,json,math,re,sys,time,urllib.error,urllib.parse,urllib.request
from pathlib import Path
R=Path(__file__).resolve().parents[2];D=R/'data/mena'
def api(host,**q):
    u=f'https://{host}/w/api.php?'+urllib.parse.urlencode({'format':'json','formatversion':2,'maxlag':5,**q})
    for i in range(8):
        try:
            j=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'history-map-date-check/1.0'}),timeout=60))
            if 'error' not in j: return j
            wait=10
        except urllib.error.HTTPError as e: wait=int(e.headers.get('retry-after') or 30)+2   # shared addresses are often rate limited: wait as asked
        except OSError: wait=10
        time.sleep(wait)
    raise SystemExit(f'{host}: no answer')
conf=json.load(open(D/'conflicts.json'));ctl=list(csv.DictReader(open(D/'control.csv')))
saved=R/'raw/mena/wikipedia.json'
titles=sorted({c['source'] for c in conf}|{r['source'] for r in ctl});art={};chunks=lambda l,n:[l[i:i+n] for i in range(0,len(l),n)]
if '--saved' in sys.argv: art={t:a for t,a in json.load(open(saved)).items() if t in titles}
for ch in chunks([t for t in titles if t not in art],40):
    q=api('en.wikipedia.org',action='query',prop='pageprops|revisions|coordinates',rvprop='content',rvslots='main',rvsection=0,redirects=1,titles='|'.join(ch),colimit='max')['query']
    to={t:t for t in ch}
    for k in('normalized','redirects'):
        for m in q.get(k,[]): to={t:(m['to'] if v==m['from'] else v) for t,v in to.items()}
    pages={p['title']:p for p in q['pages']}
    for t,v in to.items():
        p=pages.get(v,{});pp=p.get('pageprops',{})
        art[t]={'title':v,'missing':p.get('missing',not p),'disambiguation':'disambiguation' in pp,'item':pp.get('wikibase_item'),'text':p.get('revisions',[{}])[0].get('slots',{}).get('main',{}).get('content','')[:9000],'at':[(c['lon'],c['lat']) for c in p.get('coordinates',[])]}
    time.sleep(1)
items={}
q="""SELECT ?i ?s ?sp ?e ?ep ?o ?op ?at WHERE { VALUES ?i { %s } OPTIONAL{?i p:P580/psv:P580 [wikibase:timeValue ?s; wikibase:timePrecision ?sp]} OPTIONAL{?i p:P582/psv:P582 [wikibase:timeValue ?e; wikibase:timePrecision ?ep]}
OPTIONAL{?i p:P585/psv:P585 [wikibase:timeValue ?o; wikibase:timePrecision ?op]} OPTIONAL{?i wdt:P625 ?at} }"""%' '.join(sorted({'wd:'+a['item'] for a in art.values() if a['item']}))
r=urllib.request.Request('https://query.wikidata.org/sparql',data=urllib.parse.urlencode({'query':q,'format':'json'}).encode(),headers={'User-Agent':'history-map-date-check/1.0'})
for b in json.load(urllib.request.urlopen(r,timeout=60))['results']['bindings']:
    v={k:x['value'] for k,x in b.items()};w=items.setdefault(v['i'].split('/')[-1],{'from':[],'to':[],'on':[],'at':[]})
    for k,d in(('from','s'),('to','e'),('on','o')):
        if d in v and (x:=[v[d][:10],int(v[d+'p'])]) not in w[k]: w[k].append(x)
    if 'at' in v and (x:=[float(n) for n in v['at'][6:-1].split()]) not in w['at']: w['at'].append(x)
for a in art.values(): a['wikidata']=items.get(a['item'],{})
json.dump(art,open(saved,'w'),ensure_ascii=False,indent=1)
for t,a in art.items():
    if a['missing'] or a['disambiguation']: print('SOURCE',t,'missing' if a['missing'] else 'is a disambiguation page')
    elif a['title']!=t: print('RENAMED',t,'->',a['title'])
def near(ours,theirs):   # equal at the precision Wikidata gives
    return any(ours[:{11:10,10:7,9:4}.get(p,4)]==d[:{11:10,10:7,9:4}.get(p,4)] for d,p in theirs)
ok=0
for c in conf:
    a=art[c['source']];w=a['wikidata'];m=re.search(r'\n\s*\|\s*dates?\s*=\s*(.+?)(?=\n\s*\||\n\}\})',a['text'][max(a['text'].lower().find('infobox'),0):],re.S);box=re.sub(r'\s+',' ',re.sub(r'<ref.*?(/>|</ref>)|<!--.*?-->|\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',lambda x:x[2] or '',m[1],flags=re.S))[:230] if m else ''
    s=w.get('from',[])+w.get('on',[]);e=w.get('to',[])+w.get('on',[]);bad=[]
    if not s or not near(c['from'],s): bad.append('start')
    if c['to'] and (not e or not near(c['to'],e)): bad.append('end')
    if not c['to'] and w.get('to'): bad.append('ended?')
    at=a['at'] or w.get('at') or [];far=min((math.hypot((x-c['at'][0])*.85,y-c['at'][1]) for x,y in at),default=None)
    if far and far>1.5: bad.append(f'place {far*111:.0f} km off, theirs {at[0][0]:.1f},{at[0][1]:.1f}')
    if bad: print(f"{c['id']} [{', '.join(bad)}] ours {c['from']}..{c['to']} | wikidata {[d for d,_ in s]}..{[d for d,_ in e]} | infobox: {box}")
    else: ok+=1
print(ok,'of',len(conf),'conflicts match in full')
