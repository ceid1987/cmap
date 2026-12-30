// Works out which change of control belongs to which conflict, from the same records the map draws.
// Nothing is entered by hand: a new conflict, control record or battle is picked up on the next build.
//
// A change is a cell whose holder on 31 December differs from the year before. How well it fits a conflict:
// 3  the control record rests on the same article as the conflict, or on that of one of its battles
// 2  the conflict's own record names both sides as opponents, or its battles do in the country it is about
// 1  the same in another country, or through an alliance; or one side is a party, and there was fighting close by at the time;
//    or it fits as above, but the land changed hands after the conflict, up to a year later
// A change goes to every conflict with a 2 or 3, and to those with a 1 only when there is none.
// One that fits no conflict, such as a treaty in peacetime, is in none of the lists.
const DAY=864e5,num=d=>Date.parse(d),year=d=>+d.slice(0,4);
const km=(a,b)=>111*Math.hypot((a[0]-b[0])*Math.cos((a[1]+b[1])/2*Math.PI/180),a[1]-b[1]);
const plain=s=>s.replaceAll('–','-').replace(/\s*\([^)]*\)$/,'').toLowerCase();

// Rings of a cell: its area in km² and its middle
function measure(geometry){
  let area=0,x=0,y=0;const polys=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
  for(const rings of polys)rings.forEach((r,n)=>{let a=0,cx=0,cy=0;for(let i=1;i<r.length;i++){const k=r[i-1][0]*r[i][1]-r[i][0]*r[i-1][1];a+=k;cx+=(r[i-1][0]+r[i][0])*k;cy+=(r[i-1][1]+r[i][1])*k}
    if(!a)return;const at=[cx/a/3,cy/a/3],s=Math.abs(a/2)*111.2*111.2*Math.cos(at[1]*Math.PI/180)*(n?-1:1);area+=s;x+=at[0]*s;y+=at[1]*s});
  return{area,at:area?[x/area,y/area]:polys[0][0][0]};
}

export function changes({features,runs,control,conflicts,events,states,countries,areas={},names={},years,asOf}){
  const cells=features.map(f=>({...f.properties,...measure(f.geometry)})),[first,last]=years;
  const homes=c=>countries[c].own.map(o=>o[0]);
  const cellNear=p=>{let best=0,m=1e9;cells.forEach((c,i)=>{const d=km(c.at,p);if(d<m){m=d;best=i}});return best};
  // Governments of one country count as one side, such as the Ottoman Empire and Turkey. An alliance stands for its members
  const land={};for(const c of Object.keys(countries))for(const h of homes(c))land[h]??='='+c;
  const as=s=>land[s]??s,wide=s=>[s,...states[s]?.members??[]].map(as),duo=(a,b)=>[a,b].sort().join('|');
  const called=[...Object.entries(countries).map(([c,v])=>[v.name,'='+c]),...Object.entries(states).filter(([,s])=>!s.group&&s.name).map(([k,s])=>[s.name,as(k)])];
  const war=conflicts.map(c=>{
    const mine=events.filter(e=>e.conflict===c.id).map(e=>{const i=cellNear(e.at);return{...e,c:cells[i].c}}),here=cells[cellNear(c.at)].c,parties=new Set();
    // Opponents. Who fights a group also fights over the land of the country it is based in, and a rising speaks for its country
    const against=(sides,members=true)=>{const team=members?wide:s=>[as(s)];const s=new Set();if(sides?.length!==2)return s;const base=x=>states[x]?.base?[as(homes(states[x].base)[0])]:states[x]?.group&&homes(here).length?[as(homes(here)[0])]:[];
      const [p,q]=sides.map(x=>({own:team(x),all:[...team(x),...base(x)]}));
      for(const a of p.own)for(const b of q.all)if(a!==b)s.add(duo(a,b));for(const a of p.all)for(const b of q.own)if(a!==b)s.add(duo(a,b));sides.flatMap(wide).forEach(x=>parties.add(x));return s};
    const named=against(c.between,false),told=new Set();
    // Without two sides in the record, its own line "A against B, C and D" says who is an opponent of whom
    if(!c.between&&!c.victims){const halves=(c.sides??'').split(/ against /i),found=halves.map(h=>called.filter(([n])=>new RegExp(`(?<![\\p{L}-])${n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![\\p{L}-])`,'u').test(h)).map(([,s])=>s));
      found.flat().forEach(s=>parties.add(s));if(found.length===2)for(const a of found[0])for(const b of found[1])if(a!==b)told.add(duo(a,b))}
    const allied=new Set([c,...mine].flatMap(e=>[...against(e.between)])),fought=new Set([...told,...mine.flatMap(e=>[...against(e.between,false)])]),lands=new Set([here,...mine.map(e=>e.c)]);
    return{c,here,named,fought,allied,parties,lands,hurt:!!c.victims,places:mine.map(e=>({at:e.at,c:e.c,from:year(e.from),to:year(e.to)})),articles:new Set([c.source,...mine.map(e=>e.article)].filter(Boolean).map(plain)),from:c.from,to:c.to??asOf}});

  const out=Object.fromEntries(conflicts.map(c=>[c.id,[]]));let total=0,kept=0;const loose=[];
  for(let y=first+1;y<=last;y++){
    const groups=new Map();
    runs.forEach((l,i)=>{const n=l.findIndex(q=>q[0]===y);if(n<1)return;const a=l[n-1],b=l[n];
      // The same side going on under another title is no change, unless the land was or becomes contested
      if(a[1]===b[1]&&(a[2]==='contested')===(b[2]==='contested'))return;
      const next=control[b[3]],old=control[a[3]],when=next&&year(next.from)===y&&!next.zone?next.from:old?.to&&year(old.to)===y?old.to:null,
        k=[cells[i].c,a[1],a[2],b[1],b[2],when,next?.source,old?.source].join('|');
      if(!groups.has(k))groups.set(k,{c:cells[i].c,a:a.slice(1,3),b:b.slice(1,3),when,next,old,cells:[]});groups.get(k).cells.push(i)});
    for(const g of groups.values()){
      total++;const area=g.cells.reduce((s,i)=>s+cells[i].area,0),[a,b]=[as(g.a[0]),as(g.b[0])],
        // The articles of the record that began this year, and of the one that ended this year
        said=[g.next&&year(g.next.from)===y?g.next.source:null,g.old&&(g.old.zone||g.old.to&&year(g.old.to)===y)?g.old.source:null].filter(Boolean).map(plain);
      const fit=war.map(w=>{
        const t=g.when?num(g.when):null,during=year(w.from)<=y&&year(w.to)>=y;if(!during&&year(w.to)+1!==y||t&&(t<num(w.from)-3*DAY||t>num(w.to)+366*DAY))return 0;
        const late=!during||t&&t>num(w.to)+45*DAY,rank=n=>late?1:n;
        if(said.some(s=>w.articles.has(s)))return rank(3);
        const pair=duo(a,b),here=w.here===g.c,home=homes(g.c).includes(g.b[0]);
        // A government that fell to its own people or to a group at home
        const fell=a===b&&g.a[0]!==g.b[0]&&here&&w.parties.has(a)&&w.c.between?.some(s=>states[s].group||states[s].base===g.c);
        if(w.lands.has(g.c)&&w.named.has(pair)||fell)return rank(2);
        if(w.hurt)return 0;
        if(here&&w.fought.has(pair))return rank(2);
        if(w.lands.has(g.c)&&(w.fought.has(pair)||w.allied.has(pair))&&(here||!w.c.between))return 1;
        if(late||!t)return 0;
        const close=(p,m)=>g.cells.some(i=>km(cells[i].at,p.at)<150)&&p.from<=y+m&&p.to>=y-m;
        // Land a party lost to a third side, or a party took from one. A country that becomes independent counts where one of its own groups is fighting
        return w.parties.has(a)&&(here||!home)&&w.places.some(p=>close(p,1))||w.parties.has(b)&&(here||!home)&&w.places.some(p=>p.c===g.c&&close(p,0))||home&&[...w.parties].some(s=>states[s]?.base===g.c)&&w.places.some(p=>p.c===g.c&&close(p,0))?1:0});
      const top=Math.max(...fit);if(!top){loose.push({y,...g});continue}
      kept++;fit.forEach((n,i)=>{if(n&&(n>1||top===1))out[war[i].c.id].push({y,c:g.c,cells:g.cells,a:g.a,b:g.b,km:area})});
    }
  }
  // A place in words: the country, an area with a name of its own, its regions, or how many of them.
  // Before a country had a government of its own there, it is "today's"
  const since=c=>{const h=homes(c);let m=last+1;runs.forEach((l,i)=>{if(cells[i].c===c)for(const q of l)if(h.includes(q[1])){m=Math.min(m,q[0]);break}});return m},born=Object.fromEntries(Object.keys(countries).map(c=>[c,since(c)]));
  const label=n=>(names[n]??n).replaceAll('`',"'").replace(/ \([^)]*\)$/,''),province=(c,n)=>cells.flatMap((q,i)=>q.c===c&&q.n===n?[i]:[]),join=l=>l.join(', ').replace(/, ([^,]*)$/,' and $1');
  const known=new Map(Object.entries(areas).map(([n,l])=>[[...l].sort((a,b)=>a-b).join(),n]));
  const where=(c,list,y)=>{const set=new Set(list),all=cells.flatMap((q,i)=>q.c===c?[i]:[]),country=(y<born[c]?'today\'s ':'')+countries[c].name;if(all.every(i=>set.has(i)))return country;
    const named=known.get([...set].sort((a,b)=>a-b).join());if(named)return named;
    const parts=[...new Set(list.map(i=>cells[i].n))].map(n=>{const p=province(c,n);return{n,whole:p.every(i=>set.has(i)),km:p.filter(i=>set.has(i)).reduce((s,i)=>s+cells[i].area,0)}}).sort((p,q)=>q.km-p.km);
    if(parts.length>3)return`${parts.every(p=>p.whole)?'':'parts of '}${parts.length} regions of ${country}`;
    const whole=parts.filter(p=>p.whole).map(p=>label(p.n)),part=parts.filter(p=>!p.whole).map(p=>label(p.n)),some=part.length?`part${part.length>1?'s':''} of ${join(part)}`:'';return whole.length&&some?`${whole.join(', ')} and ${some}`:some||join(whole)};
  // For each conflict: [year, country, place, side and kind before, side and kind after, km²], the largest first within a year
  const result=Object.fromEntries(Object.entries(out).filter(([,l])=>l.length).map(([id,l])=>{
    const m=new Map();for(const q of l){const k=[q.y,q.c,q.a,q.b].join('|'),o=m.get(k);if(o){o.cells=[...o.cells,...q.cells];o.km+=q.km}else m.set(k,{...q})}
    return[id,[...m.values()].sort((p,q)=>p.y-q.y||q.km-p.km).map(q=>[q.y,q.c,where(q.c,q.cells,q.y),...q.a,...q.b,Math.round(q.km)])]}));
  return{result,total,kept,loose:loose.map(g=>`${g.y} ${where(g.c,g.cells,g.y)}: ${g.a.join(' ')} > ${g.b.join(' ')} (${g.when??''})`)};
}
