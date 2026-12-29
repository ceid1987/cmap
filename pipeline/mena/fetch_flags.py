"""Downloads the flags named in flag_files.json from Wikimedia Commons into raw/mena/flags/ as published there, and records author and licence in data/mena/flag_credits.json.
Flags already in app/flags are skipped. Wikimedia limits shared addresses, so this asks for one file at a time, waits as told and can be run again. Usage: python3 -I pipeline/mena/fetch_flags.py [minutes]
Then run build_flags.py."""
import json,re,sys,time,urllib.error,urllib.parse,urllib.request
from pathlib import Path
H=Path(__file__).resolve().parent;R=H.parents[1];out=R/'raw/mena/flags';out.mkdir(parents=True,exist_ok=True)
open_=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'history-map-flags/1.0'}),timeout=60).read()
def patient(u):
    for _ in range(4):
        try: return open_(u)
        except urllib.error.HTTPError as e:
            if e.code!=429: raise
            time.sleep(int(e.headers.get('retry-after') or 20)+1)
    raise SystemExit('Wikimedia is busy, try again later')
W=json.load(open(H/'flag_files.json'));cf=R/'data/mena/flag_credits.json'
C=json.load(open(cf)) if cf.exists() else {}
new=[k for k in W if C.get(k,{}).get('file')!=W[k] or not(C[k].get('url') or (R/f'app/flags/{k}.webp').exists())]
if new:
    q=json.loads(patient('https://en.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','formatversion':2,'prop':'imageinfo','iiprop':'url|extmetadata','titles':'|'.join('File:'+W[k] for k in new)})))['query']
    M={p['title'][5:]:p['imageinfo'][0] for p in q['pages'] if 'imageinfo' in p}
    for k in new:
        m=M.get(W[k])
        if not m: print('not on Wikimedia:',k,W[k]);continue
        v=lambda n:re.sub(r'\s+',' ',re.sub(r'<[^>]+>','',m['extmetadata'].get(n,{}).get('value',''))).strip()
        C[k]={'file':W[k],'page':m['descriptionurl'],'author':v('Artist')[:80],'licence':v('LicenseShortName'),'licence_url':v('LicenseUrl'),'url':m['url'].split('?')[0]}
    json.dump(dict(sorted(C.items())),open(cf,'w'),ensure_ascii=False,indent=1)
have={p.stem for p in (R/'app/flags').iterdir()}|{p.stem for p in out.iterdir() if p.is_file()}
todo=[k for k in W if k not in have and C.get(k,{}).get('url')];end=time.time()+60*float(sys.argv[1] if len(sys.argv)>1 else 10)
while todo and time.time()<end:
    k=todo.pop(0);u=C[k]['url']
    try: (out/(k+Path(u).suffix.lower())).write_bytes(open_(u));print('ok',k,flush=True);time.sleep(3)
    except urllib.error.HTTPError as e:
        if e.code!=404: todo.append(k)
        w=int(e.headers.get('retry-after') or 5);print(k,e.code,'waiting',w,flush=True);time.sleep(w+1)
print('left:',todo)
