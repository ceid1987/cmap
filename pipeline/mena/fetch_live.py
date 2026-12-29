"""Downloads the town by town control maps that Wikipedia keeps for recent wars (data/mena/live_maps.json), as they stood at the end of every year, into raw/mena/live/.
Every town on them links to the article section that cites who holds it. Usage: python3 -I pipeline/mena/fetch_live.py. It can be stopped and run again."""
import datetime,json,sys,time,urllib.error,urllib.parse,urllib.request
from pathlib import Path
R=Path(__file__).resolve().parents[2];out=R/'raw/mena/live';out.mkdir(parents=True,exist_ok=True)
def api(**k):
    u='https://en.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'format':'json','formatversion':2,**k})
    for _ in range(6):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'history-map/1.0'}),timeout=60))
        except urllib.error.HTTPError as e:
            if e.code!=429: raise
            time.sleep(int(e.headers.get('retry-after') or 20)+2)
    raise SystemExit('Wikipedia is busy, try again later')
now=datetime.date.today().year
for m in json.load(open(R/'data/mena/live_maps.json')):
    for name in m['pages']:
        for y in range(m['years'][0],min(m['years'][1],now)+1):
            f=out/f"{name.replace(' ','_')}@{y}.json"
            # A year that is over does not change any more
            if f.exists() and (y<now or time.time()-f.stat().st_mtime<86400): continue
            p=api(action='query',prop='revisions',rvprop='ids|timestamp|content',rvslots='main',rvlimit=1,rvdir='older',rvstart=f'{y}-12-31T23:59:59Z',titles='Module:'+name)['query']['pages'][0]
            r=(p.get('revisions') or [None])[0]
            f.write_text(json.dumps(r and {'page':p['title'],'id':r['revid'],'at':r['timestamp'][:10],'text':r['slots']['main']['content']}))
            print(f.name,r and r['timestamp'],flush=True);time.sleep(7)
