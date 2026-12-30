"""Reads Wikipedia source text: infobox fields, plain text, coordinates. Used by build_battles.py and outcomes.py."""
import html,json,re
from pathlib import Path
C=json.load(open(Path(__file__).with_name('combatants.json')))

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
