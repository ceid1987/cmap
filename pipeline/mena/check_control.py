"""Looks for the dates of every control record in the full text of its source article and in its Wikidata item (from check_wikipedia.py).
Prints the records whose dates were not found, for a person to look at.
Usage: python3 -I pipeline/mena/check_control.py [--fetch]   (--fetch downloads the articles it does not have yet)"""
import csv,json,re,sys,time,urllib.error,urllib.parse,urllib.request
from pathlib import Path
R=Path(__file__).resolve().parents[2];art=json.load(open(R/'raw/mena/wikipedia.json'));saved=R/'raw/mena/articles.json'
full=json.load(open(saved)) if saved.exists() else {}
rows=list(csv.DictReader(open(R/'data/mena/control.csv')))
if '--fetch' in sys.argv:
    todo=sorted({r['source'] for r in rows}-set(full))
    while todo:
        ch=todo[:12];u='https://en.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','formatversion':2,'prop':'revisions','rvprop':'content','rvslots':'main','redirects':1,'titles':'|'.join(ch)})
        try: q=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'history-map-date-check/1.0'}),timeout=60))['query']
        except urllib.error.HTTPError as e: time.sleep(int(e.headers.get('retry-after') or 30)+2);continue
        to={t:t for t in ch}
        for k in('normalized','redirects'):
            for m in q.get(k,[]): to={t:(m['to'] if v==m['from'] else v) for t,v in to.items()}
        got={p['title']:p['revisions'][0]['slots']['main']['content'] for p in q['pages'] if 'revisions' in p}
        for t in ch: full[t]=got.get(to[t],'')
        json.dump(full,open(saved,'w'),ensure_ascii=False);todo=todo[12:];time.sleep(2)
M='January February March April May June July August September October November December'.split()
def found(d,a,s):
    y,m,n=map(int,d.split('-'));t=re.sub(r'&nbsp;|\s+',' ',full.get(s) or a['text']);name=M[m-1];w=a.get('wikidata',{})
    if any(x[0][:10]==d and x[1]==11 for k in('from','to','on') for x in w.get(k,[])): return 'day'
    if re.search(rf'\b0?{n}(st|nd|rd|th)? {name},? {y}|{name} 0?{n}(st|nd|rd|th)?,? {y}|{y}\|0?{m}\|0?{n}\b|{y}-{m:02}-{n:02}',t): return 'day'
    if re.search(rf'\b0?{n} {name[:3]}|{name} 0?{n}\b',t) and str(y) in t: return 'day, year apart'
    if re.search(rf'{name},? {y}',t): return 'month'
    return 'year' if str(y) in t else 'no'
if __name__=='__main__':
    for r in rows:
        s=r['source'];a=art.get(s,{'text':''})
        if not full.get(s) and not a['text']: print('NO ARTICLE',r['area'],r['state'],r['source']);continue
        f,t=found(r['from'],a,s),found(r['to'],a,s) if r['to'] else '-'
        if not(f.startswith('day') and (t=='-' or t.startswith('day'))): print(f"{r['area']} | {r['state']} {r['kind']} | {r['from']} {f} | {r['to']} {t} | {r['source']} | {r['confidence']}")
