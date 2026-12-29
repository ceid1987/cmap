"""Checks every row of relations.csv against its source article: does the text name both sides, and the first and last year?
A side's last year also counts when the text names the year after it, for "until 1979" entered as 1978.
Prints the rows where something is missing, for a person to look at. With --quote it also prints the sentence that supports each row best.
Usage: python3 -I pipeline/mena/check_relations.py [--fetch] [--quote] [side]"""
import csv,json,re,sys,time,urllib.error,urllib.parse,urllib.request
from pathlib import Path
R=Path(__file__).resolve().parents[2];saved=R/'raw/mena/articles.json';full=json.load(open(saved)) if saved.exists() else {}
rows=list(csv.DictReader(open(R/'data/mena/relations.csv')));names=json.load(open(Path(__file__).with_name('names.json')));states=json.load(open(R/'data/mena/states.json'))['states']
if '--fetch' in sys.argv:
    todo=sorted({r['source'] for r in rows}-{k for k,v in full.items() if v})
    while todo:
        ch=todo[:10];u='https://en.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','formatversion':2,'prop':'revisions','rvprop':'content','rvslots':'main','redirects':1,'titles':'|'.join(ch)})
        try: q=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'history-map-date-check/1.0'}),timeout=60))['query']
        except urllib.error.HTTPError as e:
            if e.code!=429: raise
            time.sleep(int(e.headers.get('retry-after') or 15)+1);continue
        to={t:t for t in ch}
        for k in('normalized','redirects'):
            for m in q.get(k,[]): to={t:(m['to'] if v==m['from'] else v) for t,v in to.items()}
        got={p['title']:p['revisions'][0]['slots']['main']['content'] for p in q['pages'] if 'revisions' in p}
        for t in ch:
            if got.get(to[t]): full[t]=got[to[t]]
            else: print('NO ARTICLE',t)
        json.dump(full,open(saved,'w'),ensure_ascii=False);todo=todo[10:]
pat=lambda s:re.compile(names.get(s) or re.escape(states[s]['name']),re.I)
def plain(t):
    t=re.sub(r'<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->','',t,flags=re.S);t=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',t);return re.sub(r"'''?|&nbsp;|\{\{|\}\}",' ',t)
if __name__=='__main__':
    only=[a for a in sys.argv[1:] if not a.startswith('--')];HELP=r'support|back|arm|fund|suppl|train|troop|aid|ally|allied|alliance|fought|attack|war|clash|against|hostil|conflict|treaty|protect'
    for r in rows:
        a,b=r['side'],r['other']
        if only and not {a,b}&set(only): continue
        t=full.get(r['source'])
        if not t: print('NO ARTICLE',r['source'],a,b);continue
        p=plain(t);A,B=pat(a),pat(b);bad=[s for s,x in((a,A),(b,B)) if not x.search(p+' '+r['source'])]+[y for y in(r['from'],r['to']) if y and y!='1900' and not any(str(int(y)+d) in p for d in((0,) if y==r['from'] else (0,1))) and not (r['confidence']!='high' and y[:3]+'0s' in p)]
        if bad or '--quote' in sys.argv: print(f"{a} {r['relation']} {b} {r['from']}-{r['to']} | {r['source']} | missing: {', '.join(bad) or 'nothing'}")
        if '--quote' in sys.argv:
            ss=[s for s in re.split(r'(?<=[.!?])\s+|\n',p) if len(s)<600];best=max(ss,key=lambda s:(bool(A.search(s))+bool(B.search(s)))*3+2*(r['from'] in s)+min(3,len(re.findall(HELP,s,re.I)))-len(s)/900,default='');print('   ',best.strip()[:330])
