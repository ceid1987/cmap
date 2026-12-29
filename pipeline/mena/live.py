"""Reads the town by town control maps in raw/mena/live/. Usage to see which marks a map uses, per country: python3 pipeline/mena/live.py [file ...]"""
import collections,json,re,sys
from pathlib import Path
R=Path(__file__).resolve().parents[2];LIVE=R/'raw/mena/live'
SIZE={} # how large a map draws a place, which is by population: the larger towns come first where places are thinned out
def marks(text):
    """Every place on a map: longitude, latitude, name of the mark, label, linked article section."""
    text=re.sub(r'--\[\[.*?\]\]--','',text,flags=re.S);out=[]
    for l in text.splitlines():
        l=l.strip()
        if l.startswith('--'): continue
        for m in re.findall(r'\{([^{}]*\blat\b[^{}]*)\}',l):
            def g(k):
                h=re.search(r'\b'+k+r'''\s*=\s*(?:"([^"]*)"|'((?:[^'\\]|\\.)*)'|([-\d.]+|[a-zA-Z_]\w*\.\w+))''',m);return next((x for x in h.groups() if x),'') if h else ''
            try:
                q=(float(g('long')),float(g('lat')));SIZE[q]=max(SIZE.get(q,0),min(40,float(re.sub(r'[^\d.]','',g('marksize') or g('size')) or 0)));out.append((float(g('long')),float(g('lat')),g('mark').replace('_',' '),re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',g('label')),g('link')))
            except ValueError: pass
    return out
def load(page,year):
    f=LIVE/f"{page.replace(' ','_')}@{year}.json";return json.load(open(f)) if f.exists() else None
if __name__=='__main__':
    from shapely.geometry import shape,Point
    from shapely.strtree import STRtree
    fs=json.load(open(R/'raw/mena/cells.geojson'))['features'];T=STRtree([shape(f['geometry']) for f in fs])
    for f in sys.argv[1:] or sorted(LIVE.iterdir()):
        t=open(f).read();j=json.loads(t) if str(f).endswith('.json') else {'text':t,'at':''};c=collections.defaultdict(lambda:collections.defaultdict(list))
        if not j: continue
        for x,y,m,lab,_ in marks(j['text']):
            i=T.query(Point(x,y),predicate='intersects')
            if len(i): c[fs[i[0]]['properties']['c']][m].append(lab)
        print('==',str(f).split('/')[-1],j['at'])
        for k in c: print(' ',k,'; '.join(f"{m} {len(v)} ({', '.join(v[:3])})" for m,v in sorted(c[k].items(),key=lambda x:-len(x[1])) if len(v)>1))
