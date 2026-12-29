"""Collects the battles, sieges, attacks and massacres of every conflict in data/mena/conflicts.json, so that zooming in shows them.
1. Wikidata: everything that is part of the conflict, at any depth, with its place and dates.
2. Wikipedia: the article of each one, for its sides, outcome, losses and the works it cites (saved in raw/mena/battle_articles.json).
Writes raw/mena/battles.json. Usage: python3 -I pipeline/mena/battles.py list | articles
Both steps wait when a site asks for it and can be run again."""
import json,re,sys,time,urllib.error,urllib.parse,urllib.request
from pathlib import Path
R=Path(__file__).resolve().parents[2];D=R/'data/mena';RAW=R/'raw/mena'
UA={'User-Agent':'history-map/1.0','Accept':'application/json'}
def get(u,data=None):
    for _ in range(12):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u,data=data,headers=UA),timeout=75))
        except urllib.error.HTTPError as e:
            if e.code not in(429,500,502,503,504): raise
            w=int(e.headers.get('retry-after') or 15)+1;print('waiting',w,e.code,flush=True);time.sleep(w)
        except (TimeoutError,urllib.error.URLError,json.JSONDecodeError) as e: print('again',type(e).__name__,flush=True);time.sleep(10)
    raise SystemExit('busy, run again later')
wiki=lambda **q:get('https://en.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','formatversion':2,**q}))
def sparql(s): return [{k:v['value'] for k,v in r.items()} for r in get('https://query.wikidata.org/sparql',urllib.parse.urlencode({'query':s,'format':'json'}).encode())['results']['bindings']]
conf=json.load(open(D/'conflicts.json'));point=lambda s:[round(float(x),4) for x in s[6:-1].split()] if s and s.startswith('Point') else None
if sys.argv[1]=='list':
    f=RAW/'battles.json';qs=RAW/'conflict_items.json';Q=json.load(open(qs)) if qs.exists() else {}
    # The Wikidata item of each conflict's article
    todo=sorted({c['source'] for c in conf}-set(Q))
    for i in range(0,len(todo),40):
        ch=todo[i:i+40];q=wiki(prop='pageprops',ppprop='wikibase_item',redirects=1,titles='|'.join(ch))['query'];to={t:t for t in ch}
        for k in('normalized','redirects'):
            for m in q.get(k,[]): to={t:(m['to'] if v==m['from'] else v) for t,v in to.items()}
        ids={p['title']:p.get('pageprops',{}).get('wikibase_item') for p in q['pages']};Q.update({t:ids.get(to[t]) for t in ch});time.sleep(3)
    json.dump(Q,open(qs,'w'),ensure_ascii=False);items={c['id']:Q[c['source']] for c in conf if Q.get(c['source'])};print(len(items),'of',len(conf),'conflicts have an item',flush=True)
    out={};ks=sorted(set(items.values()))
    for i in range(0,len(ks),8):
        rows=sparql('''SELECT ?w ?i ?iLabel ?c ?pc ?pl ?d ?s ?e ?a ?t (COUNT(DISTINCT ?l) AS ?n) WHERE { VALUES ?w { %s } ?i wdt:P361+ ?w.
 OPTIONAL{?i wdt:P625 ?c} OPTIONAL{?i wdt:P276 ?p. ?p wdt:P625 ?pc. OPTIONAL{?p rdfs:label ?pl FILTER(lang(?pl)="en")}} OPTIONAL{?i wdt:P585 ?d} OPTIONAL{?i wdt:P580 ?s} OPTIONAL{?i wdt:P582 ?e}
 OPTIONAL{?a schema:about ?i; schema:isPartOf <https://en.wikipedia.org/>} OPTIONAL{?i wdt:P31 ?ty. ?ty rdfs:label ?t FILTER(lang(?t)="en")} OPTIONAL{?l schema:about ?i}
 SERVICE wikibase:label{bd:serviceParam wikibase:language "en"} } GROUP BY ?w ?i ?iLabel ?c ?pc ?pl ?d ?s ?e ?a ?t'''%' '.join('wd:'+k for k in ks[i:i+8]))
        for r in rows:
            k=r['i'].split('/')[-1];b=out.setdefault(k,{'id':k,'name':r['iLabel'],'of':[],'types':[],'dates':[]});w=r['w'].split('/')[-1]
            if w not in b['of']: b['of'].append(w)
            if r.get('t') and r['t'] not in b['types']: b['types'].append(r['t'])
            b['dates']=sorted({*b['dates'],*(r[x][:10] for x in 'dse' if r.get(x))})
            for a,x in(('at',point(r.get('c'))),('near',point(r.get('pc'))),('place',r.get('pl'))):
                if x and a not in b: b[a]=x
            if r.get('a'): b['article']=urllib.parse.unquote(r['a'].split('/wiki/')[1]).replace('_',' ')
            b['fame']=max(b.get('fame',0),int(r['n']))
        print(i+8,'of',len(ks),len(out),'events',flush=True);time.sleep(2)
    json.dump({'items':items,'events':out},open(f,'w'),ensure_ascii=False)
if sys.argv[1]=='articles':
    ev=json.load(open(RAW/'battles.json'))['events'];f=RAW/'battle_articles.json';T=json.load(open(f)) if f.exists() else {}
    todo=[a for a in dict.fromkeys(b['article'] for b in sorted(ev.values(),key=lambda b:-b['fame']) if b.get('article')) if a not in T]
    while todo:
        ch=todo[:20];q=wiki(prop='revisions',rvprop='content',rvslots='main',redirects=1,titles='|'.join(ch));m=q['query'];to={t:t for t in ch}
        for k in('normalized','redirects'):
            for x in m.get(k,[]): to={t:(x['to'] if v==x['from'] else v) for t,v in to.items()}
        got={p['title']:p['revisions'][0]['slots']['main']['content'] for p in m['pages'] if 'revisions' in p};miss={p['title'] for p in m['pages'] if p.get('missing')}
        have=[t for t in ch if to[t] in got or to[t] in miss];T.update({t:got.get(to[t],'') for t in have})
        todo=todo[20:]+[t for t in ch if t not in have]
        if len(todo)%100<20: json.dump(T,open(f,'w'),ensure_ascii=False)
        print(len(todo),'left',flush=True);time.sleep(4)
    json.dump(T,open(f,'w'),ensure_ascii=False)
