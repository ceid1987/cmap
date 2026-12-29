// Checks data/<region>/ and compiles it into app/data/<region>/atlas.json, which the map loads.
// Conflicts still marked "draft" are left out unless --drafts is given.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..'),region='mena',src=path.join(root,'data',region),out=path.join(root,'app/data',region),drafts=process.argv.includes('--drafts');
const read=async f=>JSON.parse(await readFile(path.join(src,f),'utf8'));
function parseCsv(text){
  const rows=[[]];let cell='',quoted=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c}
    else if(c==='"')quoted=true;else if(c===','){rows.at(-1).push(cell);cell=''}
    else if(c==='\n'){rows.at(-1).push(cell);cell='';rows.push([])}else if(c!=='\r')cell+=c}
  if(cell||rows.at(-1).length)rows.at(-1).push(cell);
  const [head,...body]=rows.filter(r=>r.length>1);return body.map((r,i)=>{if(r.length!==head.length)throw new Error(`control.csv line ${i+2}: ${r.length} columns, expected ${head.length}`);return Object.fromEntries(head.map((h,j)=>[h,r[j]]))});
}
const {states,countries}=await read('states.json'),areas=await read('areas.json'),conflicts=await read('conflicts.json'),meta=await read('region.json'),flags=await read('flags.json');
const control=parseCsv(await readFile(path.join(src,'control.csv'),'utf8')),cells=JSON.parse(await readFile(path.join(out,'cells.json'),'utf8')).objects.cells.geometries.map(g=>g.properties);
const kit=JSON.parse(await readFile(path.join(root,'app/kit/kit.json'),'utf8')),files=await readdir(path.join(root,'app/flags')),bad=[],need=(ok,m)=>{if(!ok)bad.push(m)};
const isDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(Date.parse(d)),KINDS=['rule','protectorate','occupied','contested'];

for(const[k,s]of Object.entries(states)){
  for(const c of s.colours??[])need(flags.palette[c],`state ${k}: unknown colour ${c}`);need(s.colours||s.flags,`state ${k}: no colour and no flag`);
  for(const f of s.flags??[]){const name=files.find(n=>n.replace(/\.\w+$/,'')===f[0]);need(name,`state ${k}: no flag ${f[0]} in app/flags`);if(name){f[0]=name;need(flags.flags[name]?.every(c=>flags.palette[c]),`state ${k}: flag ${name} has no colours in flags.json, run pipeline/mena/build_flags.py`)}}}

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
  need(c.type in kit.icons,`${w}: no icon ${c.type}`);need(isDate(c.from)&&(!c.to||isDate(c.to)&&c.to>=c.from),`${w}: bad dates`);need(c.source,`${w}: no source`);need(['draft','approved'].includes(c.status),`${w}: bad status`);
  need(x>-20&&x<66&&y>2&&y<45,`${w}: outside the region`);for(const s of[...(c.between??[]),...(c.victims??[])])need(states[s],`${w}: unknown side ${s}`);need((c.between??[1,2]).length===2,`${w}: "between" needs two sides, leave it out for more`)}
need(new Set(conflicts.map(c=>c.id)).size===conflicts.length,'conflict ids repeat');
if(bad.length){console.error(bad.join('\n'));process.exit(1)}

// The situation on 31 December of each year. Later lines in control.csv win over earlier ones
const own=(code,d)=>countries[code].own.findLast(([,from])=>from<=d)[0],[first,last]=meta.years;
const runs=cells.map((c,i)=>{const mine=control.map((r,j)=>[r,j]).filter(([r])=>r.cells.includes(i)),list=[];
  for(let y=first;y<=last;y++){const d=`${y}-12-31`,hit=mine.findLast(([r])=>r.from<=d&&(!r.to||r.to>d)),v=hit?[hit[0].state,hit[0].kind,hit[1]]:[own(c.c,d),'own',-1];
    if(!list.length||String(list.at(-1).slice(1))!==String(v))list.push([y,...v])}
  return list});
const shown=conflicts.filter(c=>drafts||c.status==='approved');
const file=process.argv.find(a=>a.startsWith('--out='))?.slice(6)??path.join(out,'atlas.json');
await writeFile(file,JSON.stringify({...meta,palette:flags.palette,flags:flags.flags,states,countries:Object.fromEntries(Object.entries(countries).map(([k,v])=>[k,v.name])),own:Object.fromEntries(Object.entries(countries).map(([k,v])=>[k,v.own])),runs,control:control.map(({cells,...r})=>r),conflicts:shown}));
console.log(`atlas.json built: ${cells.length} cells, ${control.length} control records, ${shown.length} of ${conflicts.length} conflicts${drafts?' (drafts included)':''}`);
