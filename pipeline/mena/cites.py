"""Reads the works cited in a Wikipedia article: parse(text) gives its passages, each with the works cited there."""
import re,urllib.parse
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
