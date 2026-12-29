"""Turns the events collected by battles.py and deaths.py into data/mena/battles.json: battles, raids and massacres with place, dates, sides, outcome, losses and the works behind them.
Every place is compared between Wikidata and the article, and every date with the years of its conflict; what does not fit is left out and listed in raw/mena/battles_left_out.json.
Usage: python3 -I pipeline/mena/build_battles.py"""
import collections,html,json,math,re,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent));from cites import key,parse,work
from shapely import STRtree
from shapely.geometry import Point,shape
R=Path(__file__).resolve().parents[2];D=R/'data/mena';RAW=R/'raw/mena';J=lambda p:json.load(open(p))
S=J(D/'states.json');states,own=S['states'],S['countries'];conf={c['id']:c for c in J(D/'conflicts.json')};N=J(Path(__file__).with_name('names.json'));C=J(Path(__file__).with_name('combatants.json'))
B=J(RAW/'battles.json');T=J(RAW/'battle_articles.json');bounds=J(D/'region.json')['bounds'];GED=J(RAW/'ged_events.json') if (RAW/'ged_events.json').exists() else []
F=[(shape(f['geometry']),f['properties']['c']) for f in J(RAW/'cells-whole.geojson')['features']];LT=STRtree([g for g,_ in F]);PL={}
WT=STRtree([shape(f['geometry']) for f in J(RAW/'ne_10m_admin_1_states_provinces.geojson')['features'] if f['geometry'] and -20<(f['properties'].get('longitude') or 99)<70 and 0<(f['properties'].get('latitude') or 99)<48])
for n,x,y,r,c in J(RAW/'places.json'): PL.setdefault(re.sub(r'\W','',n.lower()),(x,y))
km=lambda a,b:111*math.hypot((a[0]-b[0])*math.cos(math.radians((a[1]+b[1])/2)),a[1]-b[1])
byItem=collections.defaultdict(list)
for k,v in B['items'].items(): byItem[v].append(k)

# ---- Wikitext
def template(t,name):
    """The first template whose name matches, as {parameter: raw text}."""
    m=re.search(r'\{\{\s*(?:'+name+')',t,re.I)
    if not m: return {}
    i=m.start();d=0;j=i
    while j<len(t):
        if t[j:j+2] in('{{','[['): d+=1;j+=2
        elif t[j:j+2] in('}}',']]'):
            d-=1;j+=2
            if not d: break
        else: j+=1
    out={};d=0;cur='';parts=[];b=t[i+2:j-2];k=0
    while k<len(b):
        if b[k:k+2] in('{{','[['): d+=1;cur+=b[k:k+2];k+=2
        elif b[k:k+2] in('}}',']]'): d-=1;cur+=b[k:k+2];k+=2
        elif b[k]=='|' and not d: parts.append(cur);cur='';k+=1
        else: cur+=b[k];k+=1
    for q in [*parts,cur][1:]:
        a,s,v=q.partition('=')
        if s: out[a.strip().lower()]=v.strip()
    return out
def blocks(t):
    """The text without templates and pictures that span lines: infoboxes, side bars, notes."""
    out=[];d=0;k=0;st=0
    while k<len(t):
        if t[k:k+2]=='{{':
            if not d: st=k
            d+=1;k+=2
        elif t[k:k+2]=='}}' and d:
            d-=1;k+=2
            if not d and '\n' not in t[st:k]: out.append(t[st:k])
        elif d: k+=1
        else: out.append(t[k]);k+=1
    return ''.join(out)
def clean(t):
    t=re.sub(r'<!--.*?-->','',t,flags=re.S);t=re.sub(r'<ref[^>]*?/>','',t);t=re.sub(r'<ref.*?</ref>','',t,flags=re.S|re.I);return re.sub(r'\{\{\s*(?:efn|sfnp?|refn|cn|citation needed|better source|dubious|r|rp|notetag|snf|harvnb|harvtxt)\b(?:[^{}]|\{\{[^{}]*\}\})*\}\}','',t,flags=re.I)
def plain(t,join='; '):
    """Readable text: links and templates flattened, lines joined."""
    t=clean(t);t=re.sub(r'\[\[(?!File:|Image:)(?:[^|\[\]{}]*\|)?([^|\[\]{}]*)\]\]',r'\1',t)
    for _ in range(5):
        def f(m):
            p=[x.strip() for x in m[1].split('|')];n=p[0].lower();a=[x for x in p[1:] if not re.match(r'\w+\s*=',x)]
            if n in('flagicon','flagdeco','flagicon image','icon','flagu/core','clear','small div','collapsible list end','plainlist end'): return ''
            if re.match(r'flag|army|navy|air ?force|nowrap|nobold|small|big|lang|transl|nbsp|nohlist|center|resize|circa|kia|wia',n):
                if n in('kia',): return ' (killed)'
                if n=='circa': return 'about '+' '.join(a)
                return a[-1] if n.startswith(('lang','transl')) and a else a[0] if a else ''
            if re.match(r'plainlist|ubl|unbulleted|flatlist|hlist|collapsible|tree ?list|plain list|bulleted',n): return '\n'+'\n'.join(a)+'\n'
            if re.match(r'(start|end)[ -]?date|date|dts|birth',n):
                q=[x for x in a if x.isdigit()];M=['','January','February','March','April','May','June','July','August','September','October','November','December']
                return ' '.join(filter(None,[q[2].lstrip('0') if len(q)>2 else '',M[int(q[1])] if len(q)>1 and int(q[1])<13 else '',q[0]])) if q else (a[0] if a else '')
            if re.match(r'formatnum|val|nts',n): return a[0] if a else ''
            if re.match(r'convert|cvt',n): return ' '.join(a[:2])
            if n in('emdash','mdash','em dash','snds'): return ', '
            if n in('ndash','snd','spnd','en dash','spaced ndash'): return ' to '
            if p[0] in C['codes']: return C['codes'][p[0]]
            if n.isupper() or re.fullmatch(r'[A-Z]{2,4}',p[0]): return p[0]
            return ''
        u=re.sub(r'\{\{([^{}]*)\}\}',f,t)
        if u==t: break
        t=u
    t=re.sub(r'\[\[(?:File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]','',t,flags=re.I);t=re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',t);t=re.sub(r'\[https?://\S+\s*([^\]]*)\]',r'\1',t)
    t=re.sub(r'<\s*br\s*/?\s*>|<hr[^>]*>','\n',t,flags=re.I);t=html.unescape(re.sub(r"<[^>]*>|'''?|__\w+__",'',t)).replace('\xa0',' ')
    l=[re.sub(r'\s+',' ',re.sub(r'^[\s*#:;|]+|[\s;]+$','',x)) for x in t.split('\n')];return tidy(join.join(x for x in l if x and not re.fullmatch(r'[\W_]+|\w+=.*',x)))
def tidy(t):
    t=re.sub('[\u200b-\u200f\u2060-\u2064\ufeff]','',t);t=re.sub(r'(?<=\w) [\u2013\u2014] (?=\d|(?:January|February|March|April|May|June|July|August|September|October|November|December)\b)',' to ',t)
    return re.sub(r'\s+([,.;:)])',r'\1',re.sub(r'\(\s*[;,]?\s*\)|\s{2,}',' ',re.sub(r'(\d)\s*[\u2013\u2014\u2012\u2212]\s*(\d)',r'\1 to \2',t)).replace(' \u2013 ',', ').replace('\u2014',', ').replace('\u2013','-').replace(' , ',', ')).strip(' ,;')
def coord(t):
    m=re.search(r'\{\{\s*coord\s*\|([^{}]*)\}\}',t or '',re.I)
    if not m: return None
    p=[x.strip() for x in m[1].split('|')];v=[];n=[]
    for x in p:
        if re.fullmatch(r'-?\d+(\.\d+)?',x): n.append(float(x))
        elif x.upper() in('N','S','E','W') and n: v.append(sum(q/60**i for i,q in enumerate(n))*(-1 if x.upper() in 'SW' else 1));n=[]
    if len(v)<2 and len(n)>=2 and not v: v=n[:2]
    return [round(v[1],4),round(v[0],4)] if len(v)==2 and abs(v[0])<=90 else None

# ---- Who fought
def current(c,date): return [s for s,f in own[c]['own'] if f<=date][-1]
PAT=[(re.compile(p),s) for p,s in C['patterns']]
def who(raw,date,sides):
    """The first side named in a combatant field. The two sides of the conflict win where the text fits several."""
    t=re.sub(r'\{\{\s*(?:flagicon|flagdeco|flagicon image)\b[^{}]*\}\}|\[\[(?:File|Image):[^\]]*\]\]','',clean(raw or ''),flags=re.I);best=None
    if not t: return None
    for p,s in PAT:
        m=p.search(t)
        if not m: continue
        s=current(s[1:],date) if s[0]=='@' else s
        q=(m.start(),s not in sides)
        if best is None or q<best[0]: best=(q,s)
    for s in sides:
        m=re.search(N.get(s,re.escape(states[s]['name'])),t,re.I)
        if m and (best is None or m.start()<=best[0][0]): best=((m.start(),False),s)
    return best and best[1]

VIC=[(re.compile(p),s) for p,s in C['victims']]
def hurt(raw,date,killer):
    """The group named first as the victims, never the side that did it."""
    t=clean(raw);best=None
    for p,s in VIC:
        m=p.search(t);s=current(s[1:],date) if s[0]=='@' else s
        if m and s!=killer and killer not in C['camps'].get(s,()) and (best is None or m.start()<best[0]): best=(m.start(),s)
    return best and best[1]
# ---- One event
KIND=[(r'naval battle|sinking','naval-battle'),(r'chemical','chemical-attack'),(r'amphibious|landing','amphibious-landing'),(r'siege|blockade','siege'),(r'drone','drone-strike'),(r'missile|rocket','missile-strike'),(r'air.?strike|airstrike|aerial|air raid|strike\b','air-strike'),(r'shelling|bombardment','shelling'),(r'suicide|bomb','bombing'),(r'assassinat|targeted killing','assassination'),(r'hostage|kidnap|hijack','hostage-taking'),(r'ambush','ambush'),(r'massacre|mass murder|mass shooting|genocide|ethnic|pogrom|war crime|execution|murder','massacre'),(r'coup','coup'),(r'protest|demonstration|riot|strike action','protest'),(r'uprising|rebellion|revolt|mutiny','uprising'),(r'displace|evacuat|expulsion|exodus','displacement'),(r'ceasefire|truce','ceasefire'),(r'battle|offensive|clash|raid|operation|attack|skirmish|capture|assault|campaign|incursion|invasion|fall of|incident|combat','battle')]
SKIP=re.compile(r'^(human|war|civil war|timeline|aspect of history|events in a specific|peace treaty|treaty|international|united nations|election|conference|summit|ship|book|film|organization|military unit|political|law|report|list|public holiday|armed organization|position|involvement|protest movement|family|concept|legal case|court case|economic)|humanitarian|resolution|negotiat|sanction|embargo',re.I)
MON={m:i+1 for i,m in enumerate('january february march april may june july august september october november december'.split())}
def dates(b,text):
    ds=[d for d in b['dates'] if len(d)==10 and d[0]!='-'];full=[d for d in ds if d[5:]!='01-01'];t=text.lower();l=[]
    for m in re.finditer(r'(?:(\d{1,2})(?:\s*(?:to|-|and|/)\s*(\d{1,2}))?\s+)?('+'|'.join(MON)+r')(?:\s+(\d{1,2})(?:\s*(?:to|-|and)\s*(\d{1,2}))?(?!\d))?(?:,?\s*(\d{4}))?',t): l.append(m)
    ys=[m[6] for m in l];y=None;own_=[]
    for i in range(len(l)-1,-1,-1): ys[i]=y=ys[i] or y
    for m,yy in zip(l,ys):
        if not yy: continue
        for d in {m[1] or m[4],m[2] or m[5]}-{None}:
            if 0<int(d)<32: own_.append(f'{yy}-{MON[m[3]]:02d}-{int(d):02d}')
        if not(m[1] or m[4]): own_.append(f'{yy}-{MON[m[3]]:02d}-15')
    own_=sorted(own_)
    if own_: return own_[0],own_[-1],bool(re.search(r'\d{1,2}\s+(%s)|(%s)\s+\d{1,2}\b(?!\d)'%('|'.join(MON),'|'.join(MON)),t)),full
    l=full or ds
    return (l[0],l[-1],bool(full),full) if l else (None,None,False,full)
full=J(RAW/'articles.json');seenText={full[a][:3000] for a in {c['source'] for c in conf.values()} if full.get(a)};out=[];left=[];fix=collections.Counter();unknown=collections.Counter()
grid=collections.defaultdict(list)
for e in GED: grid[int(e[0]*4),int(e[1]*4)].append(e)
def deaths(at,a,b,r=15):
    n=k=0
    for i in range(-1,2):
        for j in range(-1,2):
            for e in grid.get((int(at[0]*4)+i,int(at[1]*4)+j),()):
                if e[2]<=b and e[3]>=a and (e[3][:7]>e[2][:7])<=(b[:7]>a[:7]) and km(at,e[:2])<=r: n+=e[4];k+=1
    return n,k
flat=lambda x:re.sub(r'\W','',x.lower())
LANDS={v['name']:k for k,v in own.items()};LANDS.update({'Israel':'ISR','Gaza Strip':'PSX','West Bank':'PSX','Palestine':'PSX'})
AREA=re.compile(r'(?i)(?:'+'|'.join([re.escape(v['name']) for v in own.values()]+['israel','palestine','state of palestine','west bank and gaza strip','.*mandat.*','.*empire.*','.*kingdom.*','middle east','north africa','levant','mediterranean sea','red sea','arabian peninsula','arabia','kurdistan.*','(french|ottoman|british) .*','.*desert','.*region'])+')')
# Pages about a side of a war, not about something that happened in one place
TOPIC=re.compile(r'(?i)(?:in|during) the (?:\d{4} )?\S*[ ]?(?:gaza|iran|iraq|civil)\S* war|preterm|\bpolicy\b|prisoner exchange|\bcampaign plan\b')
def drop(b,w): left.append([w,b['name'],b.get('article','')])
listed={c['source'] for c in conf.values()}
for b in B['events'].values():
    art=b.get('article','');t=T.get(art,'')
    if re.fullmatch(r'Q\d+',b['name']) or not art: drop(b,'no article');continue
    if art in listed or b['id'] in byItem: drop(b,'is a conflict of its own');continue
    if not t: drop(b,'article not here yet');continue
    if TOPIC.search(art): drop(b,'not an event');continue
    if any(SKIP.search(x) for x in b['types']) and not any(re.search('battle|massacre|siege|attack|airstrike',x) for x in b['types']): drop(b,'not an event');continue
    lead=clean(t);I=template(lead,r'infobox (?:military|civilian|terror|bomb|event|air|massacre|uprising|civil|operation|news|protest|aircraft|war|pogrom)|warbox')
    cs=[c for w in b['of'] for c in byItem[w]]
    d0,d1,exact,wd=dates(b,plain(I.get('date',''),' '))
    if not d0: drop(b,'no date');continue
    fit=[c for c in cs if conf[c]['from'][:4]<=d1[:4] and (conf[c]['to'] or '9999')[:4]>=d0[:4]]
    if not fit and wd and any(conf[c]['from'][:4]<=wd[-1][:4] and (conf[c]['to'] or '9999')[:4]>=wd[0][:4] for c in cs): d0,d1,exact=wd[0],wd[-1],True;fit=[c for c in cs if conf[c]['from'][:4]<=d1[:4] and (conf[c]['to'] or '9999')[:4]>=d0[:4]];fix['date from Wikidata']+=1
    if not fit: drop(b,f'outside the years of {cs}: {d0} {d1}');continue
    c=conf[min(fit,key=lambda c:int((conf[c]['to'] or '2030')[:4])-int(conf[c]['from'][:4]))]
    if int(d1[:4])-int(d0[:4])>2: drop(b,'lasts for years');continue
    a=coord(I.get('coordinates') or '') or coord(I.get('place') or I.get('location') or '') or next((q for m in re.finditer(r'\{\{\s*coord\s*\|[^{}]*display\s*=[^{}|]*title[^{}]*\}\}',t,re.I) if (q:=coord(m[0]))),None);w=b.get('at');rough=False
    if a and w and km(a,w)>30: fix['places differ']+=1;left.append([f'places differ by {km(a,w):.0f} km, article used',b['name'],[a,w]])
    at=a or w
    if not at:
        said=plain(I.get('place') or I.get('location') or '');near=b.get('near') if b.get('place') and not AREA.fullmatch(b['place']) else None
        # The middle of a province or a stretch of sea will do, marked as approximate, unless the article speaks of several countries
        if near and re.search(r'(?i)governorate|province|district|strip|bank|gulf|sea\b|peninsula',b['place']) and flat(b['place'])[:6] not in flat(re.split(r'[;,]',said)[0]) and len({v for k,v in LANDS.items() if re.search(r'\b'+k+r'\b',said)})>1: near=None
        # Towns named by the article, then by its title, then by Wikidata. A town of that name far from the rest does not count
        named=set() if re.search(r'(?i)ottoman|mandat|french|british|empire|vilayet',said) else {v for k,v in LANDS.items() if re.search(r'\b'+k+r'\b',said)}
        title=re.search(r'(?i)\b(?:battle|siege|capture|fall|raid|attack|attacks|bombing|massacre|recapture|liberation|occupation|bombardment) (?:of|on|in|at) (?:the )?([^,(]+)',art)
        for x in [*re.split(r'[,;(]',said)[:2],title[1] if title else re.sub(r'(?i)\s*\(.*|\b(battle|siege|offensive|massacre|clashes|airstrikes?|bombings?|attacks?|\d{4}|january|february|march|april|may|june|july|august|september|october|november|december)\b','',art),b.get('place','')]:
            x=re.sub(r"^(near|in|around)\s+|^city of | (city|town|village|camp|refugee camp)$",'',x.strip(),flags=re.I)
            if AREA.fullmatch(x) or not (q:=PL.get(flat(x))): continue
            if near and km(q,near)>120: continue
            i=LT.query(Point(q),predicate='intersects');z=F[i[0]][1] if len(i) else None
            if named and z not in named: continue
            at=list(q);rough=True;break
        if not at and near: at=near;rough=True
    if not at: drop(b,'no place');continue
    if not(bounds[0][0]<at[0]<bounds[1][0] and bounds[0][1]<at[1]<bounds[1][1]): drop(b,'outside the region');continue
    i=LT.query(Point(at),predicate='intersects');cc=F[i[0]][1] if len(i) else None
    if not cc and (abroad:=WT.query(Point(at),predicate='intersects')).size: drop(b,'in a country not shown');continue
    if not cc and LT.geometries[LT.nearest(Point(at))].distance(Point(at))>3: drop(b,'far from any land shown');continue
    ty=' '.join(b['types'])+' '+plain(I.get('type',''),' ');kind=next((k for p,k in KIND if re.search(p,art+' '+b['name'],re.I) and k!='battle'),None) or next((k for p,k in KIND if re.search(p,ty,re.I) and (k not in('bombing','massacre') or 'battle' not in b['types'])),None) or 'battle'
    if kind=='massacre' and re.search(r'^(battle|siege|capture|fall)',b['name'],re.I): kind='battle'
    sides=c.get('between') or c.get('victims') or [];p1,p2=I.get('combatant1',''),I.get('combatant2','')
    s1,s2=who(p1,d0,sides),who(p2,d0,sides)
    if s1 and s1==s2: s2=who(re.sub(r'(?s)^.*?(\n|<br)','',p2),d0,sides);s2=None if s1==s2 else s2
    for s,p in((s1,p1),(s2,p2)):
        if p and not s: unknown[plain(p)[:50]]+=1
    text=lambda k:plain(I.get(k,''),'; ')
    also=[q for q in fit if q!=c['id']]
    r={'id':b['id'],'name':tidy(re.sub(r'\s*\([^)]*\)$','',art)),'type':kind,'at':[round(at[0],3),round(at[1],3)],'from':d0,'to':d1,'conflict':c['id'],'article':art,'fame':b['fame']}
    if also: r['also']=also
    if rough: r['rough']=1
    if not exact or d0==d1 and d0[8:]=='01' and not I.get('date'): r['about']=1
    if s1 and s2: r['between']=[s1,s2]
    # Whom a massacre hit: the group named in the article, when it is one the map knows
    if kind=='massacre':
        r.pop('between',None)
    for k,f,m in(('place',I.get('place') or I.get('location') or '',90),('result',I.get('result') or I.get('outcome') or '',220),('a',p1,140),('b',p2,140),('lost_a',I.get('casualties1',''),190),('lost_b',I.get('casualties2',''),190),('losses',I.get('casualties3') or I.get('fatalities') or I.get('deaths') or '',190),('by',I.get('perpetrators') or I.get('perpetrator') or I.get('perps') or '',100),('target',I.get('victims') or I.get('target') or '',100)):
        x=re.sub(r'^See .*? section\W*|\bSee aftermath\b.*|Per [^:]{3,40}:$','',plain(f),flags=re.I).strip(' ;')
        if x and '{' not in x and '|' not in x: r[k]=x if len(x)<=m else x[:m].rsplit(';' if ';' in x[30:m] else ' ',1)[0].rstrip(' ,;')+' ...'
    # The opening sentences of the article
    lead=re.split(r'\n==',lead)[0] if re.search(r'\w{40,}|\w+ \w+ \w+ \w+',blocks(re.split(r'\n==',lead)[0])) else lead
    lead=re.sub(r'\[\[(?:File|Image):(?:[^\[\]]|\[\[[^\]]*\]\])*\]\]','',blocks(lead[:60000]),flags=re.I);k=lead.find("'''");body=lead
    if k>=0: body=lead[lead.rfind('\n',0,k)+1:]
    body=next((x for y in(body,lead) for z in re.split(r'\n\s*\n|\n==|\n(?=[A-Z\'])',y.strip()) if len(x:=plain(z,' '))>60),'')
    body=re.sub(r'\s*\((?:[^()]*(?:Arabic|Hebrew|Persian|Turkish|French|romanized|lit\.|Kurdish|Berber|Greek|Italian|German|Armenian|Spanish|Russian|pronounced)[^()]*(?:\([^()]*\))?[^()]*)\)','',body)
    body=tidy(re.sub(r'\s*\([^()]*[^\x00-\u024f\u2000-\u206f][^()]*\)','',body));st=re.split(r'(?<=[a-z0-9)"\]%][.!?])\s+(?=[A-Z"])',body);s=''
    for x in st:
        if s and len(s)+len(x)>420: break
        s+=(' ' if s else '')+x
    # A page that was merged into another one opens with something else
    words=[w for w in re.findall(r'[^\W\d_]{4,}',re.sub(r'\(.*','',art)) if not re.match(r'(?i)battle|siege|attack|operation|offensive|massacre|bombing|raid|airstrike|strike|killing|first|second|third|fourth|campaign|clash|january|february|march|april|june|july|august|september|october|november|december|suicide|shooting|murder|assassin|incident|capture|fall|northern|southern|eastern|western|north|south|east|west',w)]
    if words and not any(w.lower()[:5] in plain(lead[:4000],' ').lower() for w in words) or t[:3000] in seenText: drop(b,'page is about something else now');continue
    seenText.add(t[:3000])
    if len(s)>40 and '{' not in s and '|' not in s: r['text']=s if len(s)<620 else s[:600].rsplit(' ',1)[0]+' ...'
    # No sides in the article's box: those of the conflict, when the article's opening names both
    if 'between' not in r and not p1 and kind!='massacre' and len(c.get('between') or [])==2:
        q=' '.join([s,r.get('by',''),r.get('target','')])
        if all(re.search(N.get(x) or re.escape(states[x]['name']),q,re.I) for x in c['between']): r['between']=c['between']
    if kind=='massacre':
        killer=who(I.get('perpetrators') or I.get('perpetrator') or I.get('perps') or ('' if p2 else p1),d0,sides);v=hurt(I.get('target') or '',d0,None) or hurt(I.get('victims') or '',d0,None)
        for m in re.finditer(r'\b(?:massacre|killings?|murders?|execution|pogrom|slaughter|deaths?|shooting|attack) (?:of|against|on)\b(.{0,80})|\bkill(?:ed|ing)\b(.{0,60})',s,re.I): v=v or hurt(re.split(r'\b(?:by|during|when)\b',m[1] or m[2])[0],d0,killer)
        if killer: v=v or hurt((st or [''])[0],d0,killer)
        # Civilians killed by whoever governs the place do not get its colour
        if not v and killer and cc and killer==current(cc,d0): v='civilians'
        if v=='jewish' and d0>='1948-05-14' and cc in('ISR','PSX'): v='israel'
        if v: r['victims']=[v]
    seen={}
    for _,l,_ in parse(t):
        for x in l:
            h=key(x)
            if h and h not in seen: seen[h]=x
    if len(seen)<4:
        for m in re.finditer(r'\{\{\s*(?:cite|citation)\b(?:[^{}]|\{\{[^{}]*\}\})*\}\}',t,re.S|re.I):
            x=work(m[0]);h=x and key(x)
            if h and h not in seen: seen[h]=x
    r['works']=[[x['by'],x['title'],x['year'],x['url']] for x in sorted(seen.values(),key=lambda x:not x['url'])[:5]];r['cited']=len(seen)
    if d1>='1989' and d0<'2025':
        n,k=deaths(at,d0,d1)
        if n: r['ucdp']=[n,k]
    out.append(r)
# Places where UCDP counts deaths in fighting: added to a battle there in the same year, else a record of their own
spot=collections.defaultdict(list);places=[]
for r in out:
    for y in range(int(r['from'][:4]),int(r['to'][:4])+1): spot[y].append(r)
for q in J(RAW/'ged.json') if (RAW/'ged.json').exists() else []:
    m=min((r for r in spot[q['year']] if km(r['at'],q['at'])<=10),key=lambda r:km(r['at'],q['at']),default=None)
    if m: t=m.setdefault('toll',{}).setdefault(str(q['year']),[0,0,0]);t[0]+=q['best'];t[1]+=q['civ'];t[2]+=q['n'];continue
    r={'at':q['at'],'year':q['year'],'from':q['from'],'to':q['to'],'conflict':q['conflict'],'where':re.sub(r' (?:and|near|area|outskirts).*$','',q['where'])[:40],'names':q['names'],'n':q['n'],'best':q['best'],'low':q['low'],'high':q['high'],'civ':q['civ'],'reports':q['reports']}
    if q['a'] and q['b'] and q['a']!=q['b'] and 'civilians' not in(q['a'],q['b']): r['between']=[q['a'],q['b']]
    places.append(r)
json.dump(places,open(D/'fighting.json','w'),ensure_ascii=False,separators=(',',':'));print(len(places),'more places with deaths in fighting')
out.sort(key=lambda r:(r['from'],r['id']))
json.dump(out,open(D/'battles.json','w'),ensure_ascii=False,separators=(',',':'),indent=None);json.dump(left,open(RAW/'battles_left_out.json','w'),ensure_ascii=False,indent=0)
n=len(out);print(n,'events;',sum('between' in r for r in out),'with two sides;',sum(len(r['works'])>1 for r in out),'with two or more works;',sum('ucdp' in r for r in out),'also in UCDP;',sum('result' in r for r in out),'outcomes;',sum('text' in r for r in out),'texts');print(collections.Counter(r['type'] for r in out));print(fix);print(collections.Counter(re.sub(r'\d+ km.*|years of.*','',l[0]) for l in left).most_common());print('not matched:',unknown.most_common(60))
