"""Finds independent works behind every conflict, control record and link, so that no claim rests on one source.
For each record it reads the Wikipedia article named in the data, looks for the passages that make the same claim (the sides or the place, and the year), and keeps the works cited there, one per publisher.
Writes data/mena/sources.json and lists what still has fewer than two. Usage: python3 -I pipeline/mena/collect_sources.py [--fetch]   (--fetch first downloads articles that are not in raw/ yet)"""
import csv,json,re,sys,time,urllib.error,urllib.parse,urllib.request
from pathlib import Path
R=Path(__file__).resolve().parents[2];D=R/'data/mena';saved=R/'raw/mena/articles.json';full=json.load(open(saved)) if saved.exists() else {}
rows=lambda f:list(csv.DictReader(open(D/f)))
conf=json.load(open(D/'conflicts.json'));zones=[f for z in json.load(open(D/'zones.json')) for f in z['from']];ctl=rows('control.csv');rel=rows('relations.csv');names=json.load(open(Path(__file__).with_name('names.json')));S=json.load(open(D/'states.json'));states=S['states']
def ask(**q):
    u='https://en.wikipedia.org/w/api.php?'+urllib.parse.urlencode({'action':'query','format':'json','formatversion':2,**q})
    for _ in range(20):
        try:
            a=json.load(urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'history-map/1.0'}),timeout=60))
            if 'query' in a: return a['query']
            print(a.get('error',{}).get('code'),flush=True);time.sleep(30)
        except urllib.error.HTTPError as e:
            if e.code!=429: raise
            time.sleep(int(e.headers.get('retry-after') or 15)+2)
def fetch(todo):
    while todo:
        ch=todo[:8];q=ask(prop='revisions',rvprop='content',rvslots='main',redirects=1,titles='|'.join(ch))
        to={t:t for t in ch}
        for k in('normalized','redirects'):
            for m in q.get(k,[]): to={t:(m['to'] if v==m['from'] else v) for t,v in to.items()}
        got={p['title']:p['revisions'][0]['slots']['main']['content'] for p in q['pages'] if 'revisions' in p}
        for t in ch: full[t]=got.get(to[t],'')
        json.dump(full,open(saved,'w'),ensure_ascii=False);todo=todo[8:];print(len(todo),'articles left',flush=True);time.sleep(6)

if '--fetch' in sys.argv: fetch(sorted({r['source'] for r in [*conf,*ctl,*rel,*zones]}-{k for k,v in full.items() if v}))
# --search: for what is still thin, let Wikipedia's own search name further articles about it
if '--search' in sys.argv:
    called=lambda a:S['countries'].get(a,states.get(a,{})).get('name') or a;found=set()
    for kind,k,art,n in json.load(open(R/'raw/mena/thin.json')):
        a=k.split('|');q={'conflicts':lambda:art,'control':lambda:f"{called(a[0])} {called(a[1])} {a[2][:4]}",'relations':lambda:f"{called(a[0])} {called(a[2])} {a[3]}",'zones':lambda:art}[kind]()
        found|={p['title'] for p in ask(list='search',srsearch=q,srlimit=5,srprop='')['search']};time.sleep(2)
    print(len(found),'articles named by the search',flush=True);fetch(sorted(found-{k for k,v in full.items() if v}))

# ---- References of an article
def fields(t):
    """The parameters of a citation template, with links and nested templates flattened."""
    t=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',t);out={}
    for _ in range(3): t=re.sub(r'\{\{(?!\s*(?:cite|citation|#invoke))[^{}]*?\|?([^{}|]*)\}\}',r'\1',t,flags=re.I)
    m=re.search(r'\{\{\s*(?:#invoke:\s*cite\s*\|\s*(\w+)|cite\s*(\w+)|(citation))\s*(\|.*)\}\}',t,re.S|re.I)
    if not m: return None
    out['kind']=(m[1] or m[2] or m[3]).lower()
    for p in m[4].split('|')[1:]:
        k,_,v=p.partition('=');out.setdefault(k.strip().lower(),re.sub(r"<[^>]*>|'''?|\s+",' ',v).strip())
    return out
host=lambda u:re.sub(r'^(www|m|en|amp)\.','',(urllib.parse.urlparse(u).hostname or ''))
def work(t):
    """What a reference points to: title, who brought it out, year, address."""
    f=fields(t)
    if f:
        by=next((f[k] for k in('work','website','newspaper','journal','magazine','agency','publisher','encyclopedia') if f.get(k)),'')
        who=', '.join(x for x in(f.get('last') or f.get('last1') or f.get('author') or f.get('author1') or f.get('editor-last') or '',) if x);url=f.get('url') or (f.get('doi') and 'https://doi.org/'+f['doi']) or ''
        if f['kind'] in('book','journal','encyclopedia','citation','thesis') and who: by=f"{who}, {by}" if by else who
        y=re.search(r'(1[89]|20)\d\d',' '.join(f.get(k,'') for k in('date','year','publication-date')));title=f.get('title') or f.get('chapter') or ''
    else:
        m=re.search(r'\[(https?://[^\s\]]+)\s+([^\]]{8,})\]',t)
        if not m: return None
        url,title,by,y=m[1],m[2],host(m[1]),None
    url=url if url.startswith('http') else ''
    by=by or host(url);title=re.sub(r'\s+',' ',re.sub(r"'''?|\{\{!\}\}",'',title)).strip(' "')
    if re.search(r'archive\.(org|today|is|ph)$',by): by=host(re.sub(r'^https?://web\.archive\.org/web/[^/]+/','',url)) or by
    if not title or not by or '{' in title+by or 'wikipedia' in by.lower(): return None
    return {'title':title[:150],'by':by[:70],'year':y[0] if y else '','url':url.split('?utm')[0]}
key=lambda w:(host(w['url']) if w['url'] and not re.search(r'google|archive\.org|doi\.org|jstor|worldcat',host(w['url'])) else re.sub(r'\W','',w['by'].lower()))
def parse(t):
    """Passages of an article, each with the works cited in or right after it."""
    t=re.sub(r'<!--.*?-->','',t,flags=re.S);named={};books={}
    for m in re.finditer(r'<ref\s+[^>/]*?name\s*=\s*"?([^">/]+?)"?\s*(?:group[^>]*)?>(.*?)</ref>',t,re.S|re.I): named.setdefault(m[1].strip(),m[2])
    # Short references (author and year) lead to the bibliography
    for m in re.finditer(r'\{\{\s*(?:cite|citation)\b(?:[^{}]|\{\{[^{}]*\}\})*\}\}',t,re.S|re.I):
        f=fields(m[0]) or {};y=re.search(r'\d{4}',f.get('date','')+' '+f.get('year',''));l=f.get('last') or f.get('last1') or f.get('author')
        if l and y: books[(l.lower(),y[0])]=m[0]
    cites=[]
    def take(m):
        b=m[2] if m[2] is not None else named.get(((m[3] or m[1] or '').strip()),'')
        parts=[b] if b else []
        for s in re.finditer(r'\{\{\s*(?:sfnp?|harvnb|harvtxt|harv|sfnm)\s*\|([^{}]*)\}\}',b or '',re.I):
            a=[x.strip() for x in s[1].split('|')];y=next((x[:4] for x in a if re.fullmatch(r'\d{4}[a-z]?',x)),'');parts.append(books.get((a[0].lower(),y),''))
        cites.append([w for p in parts for q in (re.findall(r'\{\{\s*(?:cite|citation|#invoke:\s*cite)\b(?:[^{}]|\{\{[^{}]*\}\})*\}\}',p,re.S|re.I) or [p]) if (w:=work(q))]);return f'\x01{len(cites)-1}\x02'
    t=re.sub(r'<ref()()?[^>]*?name\s*=\s*"?([^">/]+?)"?\s*/>',lambda m:take([None,m[3],None,m[3]]),t,flags=re.I)
    t=re.sub(r'<ref[^>]*?>(.*?)</ref>',lambda m:take([None,None,m[1],None]),t,flags=re.S|re.I)
    t=re.sub(r'\{\{\s*(?:sfnp?|sfnm)\s*\|[^{}]*\}\}',lambda m:take([None,None,m[0],None]),t,flags=re.I)
    t=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',t);out=[]
    for para in re.split(r'\n+',t):
        for s in re.findall(r'.+?(?:[.!?](?:\s*\x01\d+\x02)*(?=\s|$)|$)',para):
            c=[w for i in re.findall(r'\x01(\d+)\x02',s) for w in cites[int(i)]]
            out.append((re.sub(r"\x01\d+\x02|'''?",'',s),c,para))
    return out
arts={}
def passages(a):
    if a not in arts: arts[a]=parse(full.get(a) or '')
    return arts[a]
pat=lambda s:re.compile(names.get(s) or re.escape(states[s]['name']),re.I)
MON='January February March April May June July August September October November December'.split()
def find(art,years,who,dates=()):
    """The best supported works for a claim. who: patterns that should appear, years: any of them must."""
    best={}
    for s,c,para in passages(art):
        if not c: continue
        ys=sum(y in s for y in years);yp=sum(y in para for y in years);ws=sum(bool(p.search(s)) for p in who);wp=sum(bool(p.search(para)) for p in who)
        exact=sum(d in s for d in dates)
        if not(ys or exact) and not(yp and ws): continue
        if who and not wp: continue
        score=3*exact+2*ys+2*ws+.5*yp+.5*wp
        for w in c:
            k=key(w)
            if k and score>best.get(k,(0,))[0]: best[k]=(score,w)
    l=sorted(best.values(),key=lambda x:(-x[0],not x[1]['url']));return [w for _,w in l[:3]]
HIT={}
def hits(p):
    # The articles a pattern occurs in, looked up once
    if p.pattern not in HIT: HIT[p.pattern]={a for a,t in full.items() if t and p.search(t)}
    return HIT[p.pattern]
# When the article itself cites too little, passages of the other articles that make the very same claim
def elsewhere(art,l,years,who,dates=()):
    if len(l)>=2 or not who or len(who)<2 and not dates: return l
    if len(years)==2: years=[str(y) for y in range(int(years[0]),int(years[1])+1)]
    have={key(w) for w in l};best={}
    for a in sorted(set.intersection(*(hits(p) for p in who))-{art}):
        if not any(y in full[a] for y in years): continue
        for s,c,para in passages(a):
            if c and all(p.search(s) for p in who) and (any(y in s for y in years) if len(who)>1 else any(d in s for d in dates)):
                score=3*sum(d in s for d in dates)+sum(y in s for y in years)-len(s)/2000
                for w in c:
                    k=key(w)
                    if k and k not in have and score>best.get(k,(-9,))[0]: best[k]=(score,w)
    return l+[w for _,w in sorted(best.values(),key=lambda x:-x[0])[:3-len(l)]]
place=lambda a:re.compile('|'.join(re.escape(w) for w in [S['countries'].get(a,{}).get('name') or re.sub(r'^(Northern|Southern|Eastern|Western|Central|Southwestern|Northwestern|Southeastern|Inner|Lower|North|South) | (region|area|front line)$','',a)]),re.I)
day=lambda d:[f"{int(d[8:])} {MON[int(d[5:7])-1]} {d[:4]}",f"{MON[int(d[5:7])-1]} {int(d[8:])}, {d[:4]}",f"{MON[int(d[5:7])-1]} {d[:4]}",f"{int(d[8:])} {MON[int(d[5:7])-1]}"] if d else []
out={'conflicts':{},'control':{},'relations':{},'zones':{}};thin=[]
# An independent map of historical states that shows the same holder there in the same years (check_cliopatria.py)
clio=json.load(open(D/'cliopatria.json')) if (D/'cliopatria.json').exists() else {}
def keep(kind,k,art,l):
    if kind=='control' and k in clio: l=[*l[:3],{'title':f'Map of historical states: {clio[k]}','by':'Cliopatria, Seshat Databank','year':'2024','url':'https://github.com/Seshat-Global-History-Databank/cliopatria'}]
    out[kind][k]=l
    if len(l)<2: thin.append((kind,k,art,len(l)))
near=lambda *ys:[y for y in dict.fromkeys(str(int(y)) for y in ys if y)]
def seek(art,years,who,dates=(),strict=None): return elsewhere(art,find(art,years,who,dates),years,strict or who,dates)
for c in conf: keep('conflicts',c['id'],c['source'],seek(c['source'],near(c['from'][:4],(c['to'] or '')[:4]),[pat(s) for s in c.get('between',c.get('victims',[]))],day(c['from'])+day(c['to'] or '')))
for r in ctl: keep('control','|'.join((r['area'],r['state'],r['from'])),r['source'],seek(r['source'],near(r['from'][:4],r['to'][:4]),[] if r['state']=='none' else [pat(r['state'])],day(r['from'])+day(r['to']),[place(r['area']),*([] if r['state']=='none' else [pat(r['state'])])]))
for r in rel: keep('relations','|'.join((r['side'],r['relation'],r['other'],r['from'])),r['source'],seek(r['source'],near(r['from'],r['to']) if r['from']!='1900' else near(r['to'] or '1914'),[pat(r['side']),pat(r['other'])]))
# Zones: works about who held which land, best of all those that give its size or show a map
LAND=re.compile(r'\b(?:zone|occup|control|captur|held|advanc|territor|withdr|line|seiz|invasion|incursion)',re.I);SIZE=re.compile(r'(?:square kilomet|km2|km²|sq mi|\bmap\b|per ?cent|%)',re.I)
for f in zones:
    y0,y1=f['years'];best={}
    for s,c,_ in passages(f['source']):
        for w in c:
            y=int(w['year'] or 0);n=len(LAND.findall(w['title']))
            if not n or not(y0<=y<=y1+(20 if y1<2020 else 0)): continue
            score=2*min(n,2)+3*bool(SIZE.search(w['title']))+2*bool(SIZE.search(s))+bool(LAND.search(s))+bool(w['url'])
            if score>best.get(key(w),(0,))[0]: best[key(w)]=(score,w)
    for name,url in json.load(open(R/'data'/f['detail']/'conflict.json')).get('sources',[]) if 'detail' in f else []: best[name]=(4,{'title':name,'by':name,'year':'','url':url})
    keep('zones',f['source'],f['source'],[w for _,w in sorted(best.values(),key=lambda x:-x[0])[:5]])
json.dump(out,open(D/'sources.json','w'),ensure_ascii=False,indent=0)
n=sum(map(len,out.values()));print(n,'records,',n-len(thin),'with two or more independent works,',len(thin),'with fewer')
json.dump(thin,open(R/'raw/mena/thin.json','w'),ensure_ascii=False)
for k in out: print(k,len(out[k]),'thin',sum(t[0]==k for t in thin),'none',sum(t[0]==k and not t[3] for t in thin))
