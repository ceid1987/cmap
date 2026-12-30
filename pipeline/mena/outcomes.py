"""How each conflict ended, as its own Wikipedia article sums it up: the result and the changes of territory in the infobox.
Reads raw/mena/articles.json (collect_sources.py --fetch) and writes data/mena/outcomes.json. Works for every conflict in conflicts.json.
Usage: python3 -I pipeline/mena/outcomes.py"""
import json,re,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent))
from wikitext import template,clean,plain
R=Path(__file__).resolve().parents[2];D=R/'data/mena';J=lambda p:json.load(open(p));T=J(R/'raw/mena/articles.json');out={};none=[]
def points(raw,limit):
    # The first points of a list, without headings, footnotes and links to other sections
    l=[re.sub(r'\s*\((?:see|further)[^)]*\)|\s*\bsee (?:the )?(?:section|aftermath|below|also)\b.*$','',x,flags=re.I).strip(' ,;:.') for x in plain(re.sub(r"(?m)^[ \t]*'''([^'\n]*):'''[ \t]*$",'',raw),'\n').split('\n')]
    l=[re.sub(r'\b\d{5,}\b',lambda m:f'{int(m[0]):,}',re.sub(r'\b(km|mi)2\b',r'\1²',x)) for x in l];l=[x[:1].upper()+x[1:] for x in l]
    keep=[]
    for x in l:
        if len(x)<4 or re.match(r'(?i)(see|for|full list|details|aftermath|main article)\b',x) or x.endswith(':') or re.match(r'(?:On|In|At|By|And) [^,]*$',x) and len(x)<30: continue
        if keep and sum(map(len,keep))+len(x)>limit: break
        keep.append(x if len(x)<=limit else x[:limit].rsplit(' ',1)[0]+' ...')
    return keep
for c in J(D/'conflicts.json'):
    t=T.get(c['source']) or '';I=template(clean(t),r'infobox (?:military|civil|civilian|event|war|coup|uprising|massacre|terror|operation|protest|revolution|historical)|warbox')
    r=points(I.get('result') or I.get('outcome') or I.get('resulted in') or '',170);l=points(I.get('territory') or '',170)
    # While it goes on there is no outcome yet
    if r and not re.match(r'(?i)ongoing|in progress|see\b',r[0]) or l: out[c['id']]={**({'result':r} if r and not re.match(r'(?i)ongoing|in progress',r[0]) else {}),**({'land':l} if l else {})}
    else: none.append(c['id'])
json.dump(out,open(D/'outcomes.json','w'),ensure_ascii=False,indent=0)
print(len(out),'outcomes, none for',none)
