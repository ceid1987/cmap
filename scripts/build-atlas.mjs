// Checks data/<region>/ and compiles it into app/data/<region>/atlas.json, which the map loads.
// Detail maps named in region.json go to app/data/details/.
// Every folder in data/ with a region.json is a region. app/data/regions.json lists them, the first one opens by default.
// Usage: node scripts/build-atlas.mjs [--region=mena] [--out=file.json]
import {mkdir,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
import topojson from 'topojson';
import {changes} from './changes.mjs';
import {when} from './when.mjs';

const root=path.resolve(import.meta.dirname,'..'),arg=n=>process.argv.find(a=>a.startsWith(`--${n}=`))?.slice(n.length+3);
const regions=[];for(const d of(await readdir(path.join(root,'data'))).sort())try{regions.push(JSON.parse(await readFile(path.join(root,'data',d,'region.json'),'utf8')))}catch(e){if(e.code!=='ENOENT'&&e.code!=='ENOTDIR')throw e}
regions.sort((a,b)=>(a.order??99)-(b.order??99));
await mkdir(path.join(root,'app/data/details'),{recursive:true});
await writeFile(path.join(root,'app/data/regions.json'),JSON.stringify(regions.map(({id,title})=>({id,title}))));
for(const{id}of regions)if(!arg('region')||arg('region')===id)await build(id);

async function build(region){
const src=path.join(root,'data',region),out=path.join(root,'app/data',region);
const read=async f=>JSON.parse(await readFile(path.join(src,f),'utf8'));
function parseCsv(text,file){
  const rows=[[]];let cell='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c}
    else if(c==='"')quoted=true;else if(c===','){rows.at(-1).push(cell);cell=''}
    else if(c==='\n'){rows.at(-1).push(cell);cell='';rows.push([])}else if(c!=='\r')cell+=c}
  if(cell||rows.at(-1).length)rows.at(-1).push(cell);
  const [head,...body]=rows.filter(r=>r.length>1);return body.map((r,i)=>{if(r.length!==head.length)throw new Error(`${file} line ${i+2}: ${r.length} columns, expected ${head.length}`);return Object.fromEntries(head.map((h,j)=>[h,r[j]]))});
}
const {states,countries}=await read('states.json'),areas=await read('areas.json'),conflicts=await read('conflicts.json'),meta=await read('region.json'),flags=await read('flags.json');
const table=async f=>parseCsv(await readFile(path.join(src,f),'utf8'),f),control=await table('control.csv'),relations=await table('relations.csv'),topology=JSON.parse(await readFile(path.join(out,'cells-fine.json'),'utf8')),cells=topology.objects.cells.geometries.map(g=>g.properties);
const kit=JSON.parse(await readFile(path.join(root,'app/kit/kit.json'),'utf8')),files=await readdir(path.join(root,'app/flags')),bad=[],missing=[],need=(ok,m)=>{if(!ok)bad.push(m)};
const isDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d)),KINDS=['rule','protectorate','occupied','contested'];

for(const[k,s]of Object.entries(states)){
  for(const m of s.members??[])need(states[m],`state ${k}: unknown member ${m}`);
  for(const c of s.colours??[])need(flags.palette[c],`state ${k}: unknown colour ${c}`);need(s.colours||s.flags,`state ${k}: no colour and no flag`);
  // A flag that is not downloaded yet must not stop the build: the side shows in a plain colour until then
  for(const f of s.flags??[]){const name=files.find(n=>n.replace(/\.\w+$/,'')===f[0]);if(!name){missing.push(f[0]);f[0]=null}else{f[0]=name;need(flags.flags[name]?.every(c=>flags.palette[c]),`state ${k}: flag ${name} has no colours in flags.json, run pipeline/mena/build_flags.py`)}}
  if(s.flags){s.flags=s.flags.filter(f=>f[0]);if(!s.flags.length){delete s.flags;s.colours??=['grey']}}}
if(missing.length)console.warn(`Not in app/flags yet, shown in a plain colour: ${missing.join(', ')}`);

for(const[k,c]of Object.entries(countries))for(const s of c.keepsFlag??[])need(states[s],`country ${k}: unknown state ${s} in keepsFlag`);
// Which cells an area name covers: a country code, or a list of "CODE", "CODE/Province" and "CODE/*ending"
const cover=a=>{
  const list=countries[a]?[a]:areas[a];if(!list)return null;
  return cells.flatMap((c,i)=>list.some(p=>{const[code,name]=[p.slice(0,3),p.slice(4)];return c.c===code&&(!name||(name[0]==='*'?c.n.endsWith(name.slice(1)):c.n===name))})?[i]:[]);
};
for(const[a,l]of Object.entries(areas))for(const p of l)need(cells.some(c=>c.c===p.slice(0,3)&&(p.length===3||(p[4]==='*'?c.n.endsWith(p.slice(5)):c.n===p.slice(4)))),`area ${a}: no province "${p}"`);
control.forEach((r,i)=>{r.cells=cover(r.area);const w=`control.csv line ${i+2} (${r.area}, ${r.state})`;
  need(r.cells?.length,`${w}: unknown area`);need(states[r.state],`${w}: unknown state`);need(KINDS.includes(r.kind),`${w}: unknown kind ${r.kind}`);
  need(isDate(r.from)&&(!r.to||isDate(r.to)&&r.to>r.from),`${w}: bad dates`);need(r.source,`${w}: no source`);need(['high','medium','low'].includes(r.confidence),`${w}: bad confidence`)});
for(const c of conflicts){const w=`conflict ${c.id}`,[x,y]=c.at;
  need(c.type in kit.icons,`${w}: no icon ${c.type}`);need(isDate(c.from)&&(!c.to||isDate(c.to)&&c.to>=c.from),`${w}: bad dates`);need(c.source,`${w}: no source`);
  need(x>=meta.bounds[0][0]&&x<=meta.bounds[1][0]&&y>=meta.bounds[0][1]&&y<=meta.bounds[1][1],`${w}: outside the region`);for(const s of[...(c.between??[]),...(c.victims??[])])need(states[s],`${w}: unknown side ${s}`);need((c.between??[1,2]).length===2,`${w}: "between" needs two sides, leave it out for more`)}
need(new Set(conflicts.map(c=>c.id)).size===conflicts.length,'conflict ids repeat');
// Links between sides, by year. "backs" goes one way: the side gives the other money, arms or troops
const LINKS=['backs','ally','opponent'],isYear=y=>/^\d{4}$/.test(y),linkable=s=>states[s]&&!states[s].group;
for(const[k,s]of Object.entries(states)){need(s.group||s.seat?.length===2,`state ${k}: needs a seat [longitude, latitude], or "group": true for a community`);need(!s.base||countries[s.base],`state ${k}: unknown base ${s.base}`)}
relations.forEach((r,i)=>{const w=`relations.csv line ${i+2} (${r.side}, ${r.other})`;
  need(linkable(r.side)&&linkable(r.other)&&r.side!==r.other,`${w}: unknown side, or a community`);need(LINKS.includes(r.relation),`${w}: unknown relation ${r.relation}`);
  need(isYear(r.from)&&(!r.to||isYear(r.to)&&r.to>=r.from),`${w}: bad years`);need(r.source,`${w}: no source`);need(['high','medium','low'].includes(r.confidence),`${w}: bad confidence`)});
// Detail maps: town by town, for a country and a set of dates. The map loads one when it is zoomed in far enough
const details=[],layers=[],WORDS=/^\S+ confidence|^\S+ to \S+ confidence/;
for(const id of meta.details??[]){
  const dir=path.join(root,'data',id),file=async f=>JSON.parse(await readFile(path.join(dir,f),'utf8')),D=await file('conflict.json'),towns=await file('towns.json'),ground=await file('ground.json');
  const rows=parseCsv(await readFile(path.join(dir,'control.csv'),'utf8'),`${id}/control.csv`),geo=towns.objects.towns.geometries,w=`detail ${id}`,used=new Set(['none']);
  need(countries[D.country],`${w}: unknown country ${D.country}`);need(rows.length===geo.length,`${w}: ${rows.length} rows for ${geo.length} towns`);
  need(D.snapshots.every((s,i,l)=>isDate(s.date+'-01')&&(!i||s.date>l[i-1].date)),`${w}: snapshots need dates in order`);
  rows.forEach((r,i)=>{need(r.locality===geo[i]?.properties.n&&r.district===geo[i]?.properties.d,`${w} line ${i+2}: ${r.locality} does not match towns.json`);for(const s of D.snapshots){need(states[r[s.date]],`${w} line ${i+2}: unknown side ${r[s.date]}`);used.add(r[s.date])}});
  const inside=([x,y])=>x>=meta.bounds[0][0]&&x<=meta.bounds[1][0]&&y>=meta.bounds[0][1]&&y<=meta.bounds[1][1];
  for(const s of D.snapshots){need(s.basis&&WORDS.test(s.confidence),`${w} ${s.date}: needs a basis and a confidence`);
    for(const b of s.battles){const v=`${w} ${s.date}, ${b.name}`;need(b.type in kit.icons,`${v}: no icon ${b.type}`);need(b.source,`${v}: no source`);need(inside(b.at),`${v}: outside the region`);for(const q of[...b.between??[],...b.victims??[]])need(states[q],`${v}: unknown side ${q}`);need((b.between??[1,2]).length===2,`${v}: "between" needs two sides`)}
    for(const x of s.deployments){need(x.type in kit.icons,`${w} ${s.date}, ${x.name}: no icon ${x.type}`);need(states[x.side],`${w} ${s.date}, ${x.name}: unknown side ${x.side}`)}
    for(const m of s.movements){need(m.type in kit.movements,`${w} ${s.date}, ${m.name}: no movement ${m.type}`);need(states[m.side],`${w} ${s.date}, ${m.name}: unknown side ${m.side}`)}
    for(const f of s.fronts)need(f.length===2&&f.every(q=>used.has(q)),`${w} ${s.date}: front ${f}`)}
  for(const q of[...Object.keys(D.entry??{}),...Object.entries(D.follows??{}).flat()])need(states[q],`${w}: unknown side ${q}`);
  // Towns that a main road crosses: fronts move through them faster
  const shape=topojson.feature(towns,towns.objects.towns).features.map(f=>{const ps=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates,q=ps.flat(2);return{ps,b:[Math.min(...q.map(p=>p[0])),Math.min(...q.map(p=>p[1])),Math.max(...q.map(p=>p[0])),Math.max(...q.map(p=>p[1]))]}}),onRoad=new Set();
  const inRing=(r,[x,y])=>{let c=false;for(let i=0,j=r.length-1;i<r.length;j=i++)if(r[i][1]>y!==r[j][1]>y&&x<(r[j][0]-r[i][0])*(y-r[i][1])/(r[j][1]-r[i][1])+r[i][0])c=!c;return c};
  // The province each town lies in tells who held it in years without a date of its own
  const provinces=topojson.feature(topology,topology.objects.cells).features.map((f,i)=>({i,ps:f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates})).filter(f=>cells[f.i].c===D.country);
  const cell=shape.map(({b})=>{const p=[(b[0]+b[2])/2,(b[1]+b[3])/2],hit=provinces.find(f=>f.ps.some(r=>inRing(r[0],p)));if(hit)return hit.i;let best=-1,m=1e9;for(const f of provinces)for(const r of f.ps)for(const q of r[0]){const d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d<m){m=d;best=f.i}}return best});
  for(const l of ground.road1.type==='LineString'?[ground.road1.coordinates]:ground.road1.coordinates)for(let i=1;i<l.length;i++){const a=l[i-1],b=l[i],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.012));
    for(let q=0;q<n;q++){const p=[a[0]+(b[0]-a[0])*q/n,a[1]+(b[1]-a[1])*q/n],k=shape.findIndex(({ps,b})=>p[0]>=b[0]&&p[0]<=b[2]&&p[1]>=b[1]&&p[1]<=b[3]&&ps.some(r=>inRing(r[0],p)));if(k>=0)onRoad.add(k)}}
  // Holders as one short code per town and date
  const codes=[...used],{scale:[kx,ky],translate:[tx,ty]}=towns.transform,box=[[1e9,1e9],[-1e9,-1e9]];
  for(const a of towns.arcs){let x=0,y=0;for(const p of a){x+=p[0];y+=p[1];const q=[x*kx+tx,y*ky+ty];for(const i of[0,1]){box[0][i]=Math.min(box[0][i],q[i]);box[1][i]=Math.max(box[1][i],q[i])}}}
  details.push({id,title:D.title,country:D.country,years:D.years,box:box.map(p=>p.map(v=>+v.toFixed(3))),stops:D.snapshots.map(s=>[s.date,s.label])});
  if(!bad.length)layers.push({id,D,data:{codes,held:rows.map(r=>D.snapshots.map(s=>codes.indexOf(r[s.date]))),road:[...onRoad],cell,movements:kit.movements,towns,ground}});
}
if(bad.length){console.error(bad.join('\n'));process.exit(1)}

// The situation on 31 December of each year. Later lines in control.csv win over earlier ones
for(const n of Object.keys(meta.names??{}))need(cells.some(c=>c.n===n),`region.json names: no province "${n}"`);
// Zones cut out of provinces (extents.json, written by pipeline/mena/extents.py) come first in the years they cover
const extents=await read('extents.json').catch(()=>[]),zone=new Map();
for(const x of extents){const rec=new Map(),about=(s,k,y)=>{const at=x.at[y]??[],key=[s,k,at.map(a=>a.at(-1)).join(),x.source[y]].join();
    if(!rec.has(key)){const live=at.filter(a=>a.length>2);need(states[s],`extents ${x.id}: unknown side ${s}`);rec.set(key,control.length);
      control.push({area:x.id,state:s,kind:k,from:`${y}-12-31`,to:'',confidence:'medium',source:x.source[y],note:'',cells:[],zone:x.id,at:at.map(a=>live.length?{page:a[0],id:a[1],date:a[2]}:{detail:a[0],date:a[1]})})}return rec.get(key)};
  for(const[key,h]of Object.entries(x.held))zone.set(key,y=>{if(!x.years.includes(y))return null;const q=h.findLast(q=>q[0]<=y);return q?.[1]?[q[1],q[2],about(q[1],q[2],y)]:null})}
const zoneOf=c=>zone.get(`${c.c}/${c.n}/${c.z??''}`)??(()=>null);
for(const c of cells)need(c.z==null||zone.has(`${c.c}/${c.n}/${c.z}`),`extents.json has no piece ${c.c}/${c.n}/${c.z}, run pipeline/mena/build_cells.sh`);
const own=(code,d)=>countries[code].own.findLast(([,from])=>from<=d)[0],[first,last]=meta.years;
const runs=cells.map((c,i)=>{const mine=control.map((r,j)=>[r,j]).filter(([r])=>r.cells.includes(i)),list=[];
  for(let y=first;y<=last;y++){const d=`${y}-12-31`,hit=mine.findLast(([r])=>r.from<=d&&(!r.to||r.to>d)),v=zoneOf(c)(y)??(hit?[hit[0].state,hit[0].kind,hit[1]]:[own(c.c,d),'own',-1]);
    if(!list.length||String(list.at(-1).slice(1))!==String(v))list.push([y,...v])}
  return list});
// Conflicts between two sides are links too, so that a war never has to be entered twice
const links=[...relations.map(r=>({a:r.side,b:r.other,kind:r.relation,from:+r.from,to:r.to?+r.to:null,confidence:r.confidence,source:r.source,...(r.note&&{note:r.note})})),
  ...conflicts.filter(c=>c.between?.every(linkable)).map(c=>({a:c.between[0],b:c.between[1],kind:'opponent',from:+c.from.slice(0,4),to:c.to?+c.to.slice(0,4):null,conflict:c.id}))];
// Works behind each record (collect_sources.py), in a file of their own that loads with the first panel
const proof=await read('sources.json').catch(()=>({})),brief=l=>l.map(w=>[w.by,w.title,w.year,w.url]);
if(!arg('out'))await writeFile(path.join(out,'sources.json'),JSON.stringify(Object.fromEntries(Object.entries(proof).map(([k,o])=>[k,Object.fromEntries(Object.entries(o).filter(([,l])=>l.length).map(([q,l])=>[q,brief(l)]))]))));
// Battles (build_battles.py): a list that loads when the map is zoomed in, and files with the text behind the panels
const events=await read('battles.json').catch(()=>[]),fighting=await read('fighting.json').catch(()=>[]),ids=conflicts.map(c=>c.id);
if(!arg('out')&&(events.length||fighting.length)){
  const list=[],more={},add=(r,type,name,weight)=>{const w=`event ${name}`,sides=r.victims??r.between??[];need(ids.includes(r.conflict),`${w}: unknown conflict ${r.conflict}`);need(type in kit.icons,`${w}: no icon ${type}`);need(isDate(r.from)&&isDate(r.to)&&r.to>=r.from,`${w}: bad dates`);for(const s of sides)need(states[s],`${w}: unknown side ${s}`);
    list.push([type,name,...r.at,r.from,r.to,ids.indexOf(r.conflict),weight,sides,(r.victims?1:0)|(r.about?2:0)|(r.rough?4:0),(r.also??[]).map(c=>ids.indexOf(c)),...(r.said?[r.said]:[])]);return more[r.conflict]??={}};
  // The battles of a detail map join the list, or are matched with the one that is already there: the same article, or the same day and place
  const known=events.length,far=(a,b)=>Math.hypot((a[0]-b[0])*Math.cos(a[1]*Math.PI/180),a[1]-b[1])*111;
  for(const{id,D}of layers){const all=D.snapshots.flatMap(s=>s.battles.map(b=>({s,b}))),home=conflicts.find(c=>c.detail===id),own=events.slice(0,known);
    for(const{s,b}of all){const w=when(b.when,s.date),v=`detail ${id} ${s.date}, ${b.name}`;need(w,`${v}: cannot read the date "${b.when}"`);need(home,`detail ${id}: no conflict leads to it`);if(!w||!home)continue;
      const once=all.filter(q=>q.b.source===b.source).length===1,same=once&&own.find(e=>e.article===b.source)||w.exact&&own.filter(e=>e.from===w.from&&far(e.at,b.at)<30).sort((x,y)=>far(x.at,b.at)-far(y.at,b.at))[0];
      if(same){same.brief=b.detail;b.ev=events.indexOf(same);continue}
      const main=conflicts.find(c=>c.source===b.source&&c.from<=w.to&&(c.to||'9999')>=w.from)??home;
      if(!w.exact&&main.from>w.from&&main.from<=w.to)w.from=main.from; // "June 1982" does not begin before the war does
      if(!w.exact&&main.to&&main.to<w.to&&main.to>=w.from)w.to=main.to;
      b.ev=events.push({name:b.name,type:b.type,at:b.at,...w,conflict:main.id,also:main===home?[]:[home.id],fame:6,between:b.between,victims:b.victims,said:b.when,brief:b.sides,text:b.detail,article:b.source,works:[]})-1}}
  for(const r of events){const{id,name,type,at,from,to,conflict,fame,between,victims,also,said,exact,...rest}=r;add(r,type,name,fame)[list.length-1]=rest}
  for(const r of fighting){const{at,from,to,conflict,between,year,...rest}=r;add(r,'battle',r.where?`Fighting at ${r.where}`:'Fighting',Math.log2(r.best))[list.length-1]={...rest,year}}
  if(bad.length){console.error(bad.join('\n'));process.exit(1)}
  await rm(path.join(out,'battles'),{recursive:true,force:true});await mkdir(path.join(out,'battles'),{recursive:true});
  // The texts go to twelve files of similar size, each conflict in one of them
  const parts=Array.from({length:12},()=>({size:0,o:{}})),where={};
  for(const[k,v]of Object.entries(more).sort((a,b)=>Object.keys(b[1]).length-Object.keys(a[1]).length)){const p=parts.reduce((a,b)=>b.size<a.size?b:a);p.size+=JSON.stringify(v).length;Object.assign(p.o,v);where[k]=parts.indexOf(p)}
  await writeFile(path.join(out,'battles.json'),JSON.stringify({where,list:list.map(r=>r.map(v=>typeof v==='number'?+v.toFixed(3):v))}));
  await Promise.all(parts.map((p,i)=>writeFile(path.join(out,'battles',i+'.json'),JSON.stringify(p.o))));
  console.log(`${region}: ${known} battles and ${events.length-known} more from detail maps, ${fighting.length} more places with fighting`);
}
if(!arg('out'))for(const{id,D,data}of layers)await writeFile(path.join(root,'app/data/details',id+'.json'),JSON.stringify({...D,...data}));
// How each conflict ended (outcomes.py)
const outcomes=await read('outcomes.json').catch(()=>({}));for(const[k,o]of Object.entries(outcomes)){need(ids.includes(k),`outcomes.json: unknown conflict ${k}`);need(!/\u2014/.test(JSON.stringify(o)),`outcomes.json ${k}: em dash`)}if(bad.length){console.error(bad.join('\n'));process.exit(1)}
// The sides of a conflict with more than two: those its own summary names, and those that fought in at least one in twelve of its battles.
// Sides that are a whole people are left out, because they have no panel
const parties=c=>{const n={},l=[...events.filter(e=>!e.said&&(e.conflict===c.id||e.also?.includes(c.id))),...fighting.filter(e=>e.conflict===c.id),...layers.filter(q=>q.id===c.detail).flatMap(q=>q.D.snapshots.flatMap(s=>s.battles))].filter(e=>e.between);
  for(const e of l)for(const s of new Set(e.between))n[s]=(n[s]??0)+1;
  const day=c.from,names=[...Object.entries(countries).map(([k,v])=>[v.name,(v.own.findLast(o=>o[1]<=day)??v.own[0])[0]]),...Object.entries(states).filter(([k])=>!Object.values(countries).some(v=>v.own.some(o=>o[0]===k))).flatMap(([k,v])=>[[v.name,k],...(v.short?[[v.short,k]]:[])])].sort((a,b)=>b[0].length-a[0].length);
  let text=` ${c.sides} `;const said=[];for(const[name,k]of names){const i=text.search(new RegExp(`(?<![\\w-])${name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?!\\w)`));if(i<0)continue;said.push([i,k]);text=text.slice(0,i)+'#'.repeat(name.length)+text.slice(i+name.length)}
  const all=[...said.sort((a,b)=>a[0]-b[0]).map(q=>q[1]),...Object.keys(n).filter(s=>(n[s]>1||l.length<3)&&n[s]*12>=l.length).sort((a,b)=>n[b]-n[a])];return[...new Set(all)].filter(s=>!states[s].group&&s!=='none')};
for(const c of conflicts)if(!c.between&&!c.victims){const l=parties(c);if(l.length>1)c.parties=l}
// Which land changed hands in which conflict, worked out from everything above
const moved=changes({features:topojson.feature(topology,topology.objects.cells).features,runs,control,conflicts,events:events.filter(e=>!e.said),states,countries,areas:Object.fromEntries(Object.keys(areas).map(a=>[a,cover(a)])),names:meta.names,years:meta.years,asOf:meta.asOf});
if(arg('loose')!=null)console.log(moved.loose.join('\n'));
console.log(`${region}: ${moved.kept} of ${moved.total} changes of control belong to a conflict`);
const file=arg('out')??path.join(out,'atlas.json');
await writeFile(file,JSON.stringify({...meta,palette:flags.palette,flags:flags.flags,states,countries:Object.fromEntries(Object.entries(countries).map(([k,v])=>[k,v.name])),keepsFlag:Object.fromEntries(Object.entries(countries).filter(([,v])=>v.keepsFlag).map(([k,v])=>[k,v.keepsFlag])),own:Object.fromEntries(Object.entries(countries).map(([k,v])=>[k,v.own])),details,runs,control:control.map(({cells,...r})=>r),conflicts,changes:moved.result,outcomes,links}));
console.log(`${region}: ${cells.length} cells, ${control.length} control records, ${links.length} links, ${conflicts.length} conflicts, ${details.length} detail map${details.length===1?'':'s'}`);
}
