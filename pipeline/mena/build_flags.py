"""Turns downloaded flags (raw/mena/flags/) into app/flags/*.webp and measures the basic colours of every flag into data/mena/flags.json.
The SVG flags already in app/flags are measured too, through Chromium. Usage: python3 -I pipeline/mena/build_flags.py"""
import colorsys,json,subprocess
from html import escape as esc
from pathlib import Path
from PIL import Image
R=Path(__file__).resolve().parents[2];A=R/'app/flags';raw=R/'raw/mena/flags'
# Originals in SVG become pictures first, through Chromium
(raw/'drawn').mkdir(exist_ok=True)
draw="const{chromium}=require('playwright'),fs=require('fs');(async()=>{const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME,args:['--no-sandbox']}:{}),p=await b.newPage({viewport:{width:820,height:900}});for(const f of process.argv.slice(1)){await p.setContent('<body style=\"margin:0\"><img style=\"width:800px;display:block\" src=\"data:image/svg+xml;base64,'+fs.readFileSync(f).toString('base64')+'\">');await p.locator('img').screenshot({path:f.replace('/flags/','/flags/drawn/').replace(/svg$/,'png')})}await b.close()})()"
if l:=[str(p) for p in raw.glob('*.svg')]: subprocess.run(['node','-e',draw,*l],check=True,cwd=R)
for p in [q for q in [*raw.iterdir(),*(raw/'drawn').glob('*.png')] if q.suffix in('.png','.jpg','.gif','.webp')]:
    im=Image.open(p).convert('RGBA');bg=Image.new('RGBA',im.size,'#ffffff');bg.alpha_composite(im);im=bg.convert('RGB')
    if im.width>800: im=im.resize((800,round(800*im.height/im.width)),Image.LANCZOS)
    im.save(A/(p.stem+'.webp'),quality=86,method=6)
DRAWN=('al-qaeda','arab-federation','armenia-1918','de-empire','druze','eg-kingdom','hamas','hatay','hezbollah','iq-1959','iq-1963','iq-kingdom','ly-1969','sd-1956','sdf','sla')
link=lambda c:f'<a href="{esc(c["licence_url"])}">{esc(c["licence"])}</a>' if c.get('licence_url') else esc(c['licence'])
def basic(r,g,b):
    h,l,s=colorsys.rgb_to_hls(r/255,g/255,b/255);h*=360;c=(max(r,g,b)-min(r,g,b))/255
    if c<.18: return 'white' if l>.6 else 'black' if l<.3 else None
    if h<14 or h>335: return 'maroon' if max(r,g,b)<158 else 'red'
    return 'orange' if h<38 else 'yellow' if h<70 else 'green' if h<175 else 'light blue' if h<215 and l>.45 else 'blue' if h<262 else None
def measure(im):
    im=im.convert('RGB').resize((160,120));n={}
    for px in im.get_flattened_data() if hasattr(im,'get_flattened_data') else im.getdata():
        k=basic(*px);n[k]=n.get(k,0)+1
    c=[k for k,v in sorted(n.items(),key=lambda e:-e[1]) if k not in(None,'black') and v/19200>=.025]
    return [x for x in c if x!='white']+[x for x in c if x=='white'] or ['grey']
js="const{chromium}=require('playwright'),fs=require('fs');(async()=>{const b=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME,args:['--no-sandbox']}:{}),p=await b.newPage({viewport:{width:320,height:240}});for(const f of process.argv.slice(1)){await p.setContent('<body style=\"margin:0\"><img style=\"width:320px;height:240px\" src=\"data:image/svg+xml;base64,'+fs.readFileSync(f).toString('base64')+'\">');await p.screenshot({path:f.replace('app/flags','raw/mena/flags/svg')+'.png'})}await b.close()})()"
(raw/'svg').mkdir(exist_ok=True);svgs=sorted(A.glob('*.svg'));subprocess.run(['node','-e',js,*map(str,svgs)],check=True,cwd=R)
f=R/'data/mena/flags.json';J=json.load(open(f));keep=J.get('first',{})
J['flags']={p.name:measure(Image.open(raw/'svg'/(p.name+'.png'))) for p in svgs}|{p.name:measure(Image.open(p)) for p in sorted(A.glob('*.webp'))}
# Where another colour stands for the country better than the largest one
for k,c in keep.items():
    if k in J['flags']: J['flags'][k]=[c]+[x for x in J['flags'][k] if x!=c]
json.dump(J,open(f,'w'),ensure_ascii=False,indent=1)
# The credits page
C=json.load(open(R/'data/mena/flag_credits.json'));S=json.load(open(R/'data/mena/states.json'))['states'];who={f[0]:s['name'] for s in S.values() for f in s.get('flags',[])}
rows=''.join(f'<li><img src="{p.name}" alt="" width="48"><span><a href="{esc(c["page"])}">{esc(who.get(p.stem,p.stem))}</a><small>{esc(c["author"] or "Author not named")}, {link(c)}</small></span></li>' for p in sorted(A.glob('*.webp')) if (c:=C[p.stem]))
(A/'credits.html').write_text('''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>Flag credits</title>
<style>body{font:15px/1.5 system-ui,sans-serif;background:#0a0a0b;color:#f4f5f6;max-width:640px;margin:0 auto;padding:24px 20px 60px}a{color:#9cc4f5}h1{font-size:22px}ul{list-style:none;padding:0}li{display:flex;gap:14px;align-items:center;padding:9px 0;border-top:1px solid #ffffff1c}img{height:auto;flex:none}small{display:block;color:#a9adb3;overflow-wrap:anywhere}</style>
<p><a href="../index.html">Back to the map</a></p><h1>Flag credits</h1><p>These flags come from Wikimedia Commons. They were made smaller for this map.</p><ul>'''+rows+'''</ul><p>All other national flags come from <a href="https://github.com/lipis/flag-icons">flag-icons</a> (MIT licence) or were drawn for this map: '''+esc(', '.join(sorted({who[k] for k in DRAWN if k in who})))+'''.</p></html>
''')
print(len(J['flags']),'flags measured')
