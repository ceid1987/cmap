// The region map: who controlled each area at the end of a year, and the conflicts under way.
// Zoomed in on a place with a detail map, it shows that one instead: who held each town, the fronts, battles and movements.
// Everything about a place, side or conflict comes from data/. This file only knows how to draw it. flow.js moves the colours.
(async()=>{
const $=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)'),esc=s=>String(s??'').replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const FINE=4.5,GO='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>',PALE='#c5cdd5',STEP=14,FLAG=.25;
// A page that carries its own files (build-preview.mjs) hands them over in FILES
const file=u=>self.FILES?.[u]??u;
const load=u=>self.FILES?.[u]!=null?Promise.resolve(FILES[u]).then(t=>u.endsWith('.svg')?t:JSON.parse(t)):fetch(u).then(r=>{if(!r.ok)throw new Error(u);return u.endsWith('.svg')?r.text():r.json()});
let A,topo,DIR;
try{let sym;const all=await load('data/regions.json'),ask=new URLSearchParams(location.search).get('region'),dir=`data/${(all.find(r=>r.id===ask)??all[0]).id}/`;
  DIR=dir;[A,topo,sym]=await Promise.all([dir+'atlas.json',dir+'cells.json','kit/symbols.svg'].map(load));document.body.insertAdjacentHTML('afterbegin',sym)}
catch{$('what').textContent='The map did not load. Tap to try again.';$('date').dataset.refresh='';return}
const [Y0,Y1]=A.years,S=A.states,geoms=topo.objects.cells.geometries,feats=topojson.feature(topo,topo.objects.cells).features;
geoms.forEach((g,i)=>{g.i=i});
let year=Math.max(Y0,Math.min(Y1,+location.hash.slice(1)||Y1)),W=0,H=0,DP=1,T=d3.zoomIdentity,base=null,proj,path,sel=null,spot=null,open=null,fade=null;
let lesson=null; // the gesture being shown, see teach()
let sub=null,dsel=null,town=null; // sub: {id, i}, a date inside the year on a detail map. dsel and town: like sel and spot, on a detail map

// ---- Facts by year
const at=(i,y)=>{const l=A.runs[i];let r=l[0];for(const q of l)if(q[0]<=y)r=q;else break;return r}; // [from, state, kind, record]
// Land that keeps its own flag, with stripes, while certain others hold it ("keepsFlag" in the data)
const keeps=(r,c)=>r[1]!=='none'&&!!A.keepsFlag?.[c]?.includes(r[1]),face=(r,c,y)=>keeps(r,c)?[r[0],A.own[c].findLast(o=>o[1]<=y+'-12-31')[0],'kept',r[3]]:r,look=(i,y)=>face(at(i,y),geoms[i].properties.c,y);
const home=(s,c)=>S[s]?.home?.includes(c);
const isOwn=(r,c)=>home(r[1],c)&&r[2]!=='contested';
const flagOf=(s,y)=>S[s]?.flags?.findLast(f=>f[1]<=y+'-12-31')?.[0];
// Basic colours of a side, most typical first: its own, or those of the flag it used in that year
const basics=(s,y)=>S[s].colours??A.flags[flagOf(s,y)??S[s].flags[0][0]];
const colour=(s,y=year)=>A.palette[basics(s,y)[0]];
// Two sides never get the same colour: one of them moves on to the next colour of its flag
const NEAR=[['red','maroon'],['blue','light blue'],['yellow','orange']],alike=(a,b)=>a===b||NEAR.some(n=>n.includes(a)&&n.includes(b));
function pair([a,b],y){const p=basics(a,y),q=basics(b,y);let best=[p[0],q[0]],m=99;p.forEach((u,i)=>q.forEach((v,j)=>{const n=i+j+(alike(u,v)?u===v?50:9:0);if(n<m){m=n;best=[u,v]}}));return best.map(c=>A.palette[c])}
const yr=d=>+d.slice(0,4),active=y=>A.conflicts.filter(c=>yr(c.from)<=y&&(!c.to||yr(c.to)>=y));
const span=(a,b)=>a===b?`${a}`:`${a} to ${b??'now'}`;
const day=d=>new Date(d+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const wiki=t=>`https://en.wikipedia.org/wiki/${encodeURIComponent(t.replaceAll(' ','_')).replaceAll('%2C',',')}`;
const HOW={rule:'Ruled by',protectorate:'Protectorate of',occupied:'Held by',contested:'Contested, partly held by'};
const holds=(r,c)=>isOwn(r,c)?`${S[r[1]].name}, own government`:r[1]==='none'?(r[2]==='contested'?'Contested, no single holder':S.none.name):`${HOW[r[2]]} ${S[r[1]].name}`;

// ---- Shapes, one set per date and layer, kept once built. A layer is the region map or a detail map:
// {topo, obj, geoms, near, at(i, date): [from, side, kind], sets, kept}
const layerOf=(topo,name,at)=>({topo,obj:topo.objects[name],geoms:topo.objects[name].geometries,near:topojson.neighbors(topo.objects[name].geometries),at,sets:new Map(),kept:new Map()});
const M0=layerOf(topo,'cells',look);let M1=null,asked=false; // M1: the region with sharper lines, for when the map is zoomed in
const reg=()=>M1&&T.k>FINE?M1:M0,flags={},DET=A.details??[],detOf=c=>DET.findIndex(d=>d.country===c);
const kindOf=r=>r[2]==='contested'||r[2]==='kept'?r[2]:r[2]==='protectorate'?'pale':'full',Pa=o=>new Path2D(path(o)||'');
function shapes(y,L=M0){
  let s=L.sets.get(y);if(s)return s;
  const now=L.geoms.map((g,i)=>L.at(i,y)),seen=new Set(),groups=[],same=(a,b)=>now[a][1]===now[b][1]&&kindOf(now[a])===kindOf(now[b]);
  // One group, and so one flag, for each stretch of land with the same holder that hangs together
  for(let g=0;g<L.geoms.length;g++){if(seen.has(g))continue;const who=now[g][1],gs=[],todo=[g];seen.add(g);
    while(todo.length){const i=todo.pop();gs.push(i);for(const n of L.near[i])if(!seen.has(n)&&now[n][1]===who){seen.add(n);todo.push(n)}}
    groups.push({state:who,gs})}
  const kind=i=>kindOf(now[i]),merge=l=>topojson.merge(L.topo,l.map(i=>L.geoms[i])),mesh=f=>Pa(topojson.mesh(L.topo,L.obj,(a,b)=>f(a.i,b.i,a,b)));
  s={now,groups:groups.map(g=>{g.gs.sort((a,b)=>a-b);const id=g.state+g.gs.map(q=>q+kind(q)[0]).join(),had=L.kept.get(id);if(had)return had;const m=merge(g.gs),parts=d3.groups(g.gs,kind).map(([k,l])=>({kind:k,p:Pa(merge(l))}));const n={...g,parts,p:Pa(m),box:path.bounds(m),at:{}};L.kept.set(id,n);return n})};
  if(L.base){const c=i=>L.geoms[i].properties.c,free=(a,b)=>detOf(c(a))<0&&detOf(c(b))<0,line=(a,b)=>a===b||!same(a,b),quiet=(a,b)=>a!==b&&c(a)!==c(b)&&now[a][1]===now[b][1];
    s.strong=mesh((a,b)=>free(a,b)&&line(a,b));s.thin=mesh((a,b)=>free(a,b)&&quiet(a,b));
    // Lines around a country with a detail map are kept apart, as that map has its own
    s.of=DET.map((_,k)=>{const mine=(a,b)=>detOf(c(a))===k||detOf(c(b))===k;return{strong:mesh((a,b)=>mine(a,b)&&line(a,b)),thin:mesh((a,b)=>mine(a,b)&&quiet(a,b))}})}
  else s.strong=mesh((a,b)=>a!==b&&!same(a,b));
  if(L.sets.size>40)L.sets.delete(L.sets.keys().next().value);L.sets.set(y,s);return s;
}
function flag(name){
  if(!name)return null;if(name in flags)return flags[name];flags[name]=null;
  const im=new Image();im.onload=()=>{const c=document.createElement('canvas'),r=im.naturalWidth/im.naturalHeight||4/3,x=c.getContext('2d',{willReadFrequently:true});c.width=960;c.height=Math.round(960/r);x.drawImage(im,0,0,c.width,c.height);
    // How telling each part of the flag is: every separate shape counts the same, so a small star weighs as much as a wide stripe
    const n=48,m=Math.max(8,Math.round(n/r)),q=document.createElement('canvas');q.width=n;q.height=m;const z=q.getContext('2d');z.drawImage(c,0,0,n,m);const d=z.getImageData(0,0,n,m).data,key=[],w=[];
    for(let i=0;i<d.length;i+=4)key.push((d[i]>>6)*16+(d[i+1]>>6)*4+(d[i+2]>>6));
    for(let s=0;s<key.length;s++){if(w[s])continue;const l=[s];w[s]=1;for(let j=0;j<l.length;j++){const i=l[j],x=i%n;for(const o of[x>0&&i-1,x<n-1&&i+1,i-n,i+n])if(o!==false&&o>=0&&o<key.length&&!w[o]&&key[o]===key[s]){w[o]=1;l.push(o)}}for(const i of l)w[i]=1/Math.max(l.length,n*m*.02)}
    flags[name]={c,r,n,m,w};later()};im.src=file(`flags/${name}`);return null;
}
// Lays a flag over a territory so that it covers all of it and as much of the design as possible falls on the land
const probe=document.createElement('canvas'),px=probe.getContext('2d',{willReadFrequently:true});
function place(g,f){
  const[[x0,y0],[x1,y1]]=g.box,w=x1-x0,h=y1-y0,N=44,k=N/Math.max(w,h),pw=Math.max(1,Math.ceil(w*k)),ph=Math.max(1,Math.ceil(h*k));
  probe.width=pw;probe.height=ph;px.setTransform(k,0,0,k,-x0*k,-y0*k);px.fill(g.p);const d=px.getImageData(0,0,pw,ph).data,land=[];
  for(let i=0;i<pw*ph;i++)if(d[i*4+3]>127)land.push([(i%pw+.5)/k,(Math.floor(i/pw)+.5)/k]);
  let best=null,top=-1,stamp=0;const need=Math.max(w,h*f.r),hit=new Uint32Array(f.n*f.m),step=Math.max(1,Math.floor(land.length/420));
  for(const z of[1,1.12,1.25,1.4]){const fw=need*z,fh=fw/f.r,sx=f.n/fw,sy=f.m/fh;
    for(let a=0;a<=6;a++){const ox=(fw-w)*a/6;if(a&&fw-w<need*.004)break;for(let b=0;b<=6;b++){const oy=(fh-h)*b/6;if(b&&fh-h<need*.004)break;stamp++;let v=0;
      for(let q=0;q<land.length;q+=step){const i=Math.min(f.m-1,(land[q][1]+oy)*sy|0)*f.n+Math.min(f.n-1,(land[q][0]+ox)*sx|0);if(hit[i]!==stamp){hit[i]=stamp;v+=f.w[i]}}
      v*=1-(z-1)*.35;v-=.02*(Math.abs(a-3)+Math.abs(b-3))/6*v;if(v>top){top=v;best=[x0-ox,y0-oy,fw,fh]}}}}
  return best;
}
const hatch={};
function stripes(col){return hatch[col]??=(()=>{const c=document.createElement('canvas'),n=14;c.width=c.height=n;const x=c.getContext('2d');x.strokeStyle=col;x.lineWidth=4.5;x.beginPath();for(const o of[-n,0,n]){x.moveTo(o,n);x.lineTo(o+n,0)}x.stroke();return c})()}

// ---- Detail maps, loaded and shown when the map is zoomed in far enough
const loaded=new Map();let near=[]; // near: for each detail map how visible it is, {a: 0 to 1, on: it is what the user looks at}
function fetchDetail(k){
  const d=DET[k];if(loaded.has(d.id))return;loaded.set(d.id,null);
  load(`data/details/${d.id}.json`).then(D=>{
    const L=layerOf(D.towns,'towns',(i,s)=>{if(s<0){const r=at(D.cell[i],-s);return[s,r[1],isOwn(r,D.country)?'own':r[2]]}const h=D.codes[D.held[i][s]];return[s,h,h==='none'?'contested':home(h,D.country)?'own':'occupied']});L.geoms.forEach((g,i)=>{g.i=i});
    Object.assign(L,D,{k,feats:topojson.feature(D.towns,L.obj).features,roads:new Set(D.road)});loaded.set(d.id,L);shapeDetail(L);setTimeout(()=>flow1(L),500);zoomed(true);head();legend();later()}).catch(()=>loaded.delete(d.id));
}
// A province can be cut in pieces where a line between two sides runs through it
const sameName=(a,b)=>a.properties.n===b.properties.n&&a.properties.c===b.properties.c,province=i=>geoms[i].all??=geoms.filter(g=>sameName(g,geoms[i])).map(g=>g.i),main=i=>geoms[i].main??=province(i)[d3.maxIndex(province(i),j=>d3.geoArea(feats[j]))],areaOf=i=>geoms[i].km2??=d3.geoArea(feats[i])*6371**2;
function shapeRegion(L){
  const of=n=>topojson.feature(L.topo,L.topo.objects[n]);L.sets.clear();L.kept.clear();L.flow=null;L.geoms.forEach((g,i)=>{g.i=i});L.feats??=topojson.feature(L.topo,L.obj).features;
  L.xy=L.feats.map(f=>path.centroid(f));L.box2=L.feats.map(f=>path.bounds(f));
  L.base={around:Pa(of('around')),land:Pa(topojson.merge(L.topo,L.geoms)),cells:Pa(topojson.mesh(L.topo,L.obj,(x,y)=>x!==y&&!sameName(x,y))),lakes:Pa(of('lakes')),rivers:Pa(of('rivers')),cover:DET.map(d=>Pa(topojson.merge(L.topo,L.geoms.filter(g=>g.properties.c===d.country))))};
}
function fetchFine(){if(asked)return;asked=true;load(DIR+'cells-fine.json').then(q=>{const L=layerOf(q,'cells',look);shapeRegion(L);M1=L;later()}).catch(()=>{asked=false})}
// What lies on the land everywhere: built-up areas, roads and towns, loaded when the map is zoomed in
let G=null,askedG=false;
function fetchGround(){if(askedG)return;askedG=true;load(DIR+'ground.json').then(t=>{G={t,places:t.places.map(([name,x,y,rank,c])=>({name,at:[x,y],rank,c}))};shapeGround();symbols();later()}).catch(()=>{askedG=false})}
function shapeGround(){const g=n=>Pa(topojson.feature(G.t,G.t.objects[n]));G.urban=g('urban');G.road1=g('road1');G.road2=g('road2');for(const p of G.places)p.xy=proj(p.at)}
const SHOWN=[0,4.5,6.5,11,18,30]; // from which zoom towns of each rank get a name
function shapeDetail(L){
  L.sets.clear();L.kept.clear();L.flow=null;const m=f=>Pa(topojson.mesh(L.topo,L.obj,f)),g=o=>Pa(o);
  L.xy=L.feats.map(f=>path.centroid(f));L.box2=L.feats.map(f=>path.bounds(f));L.W=proj(DET[L.k].box[1])[0]-proj(DET[L.k].box[0])[0];
  L.all=Pa(topojson.merge(L.topo,L.geoms));L.fine=m((a,b)=>a!==b);L.mid=m((a,b)=>a!==b&&a.properties.d!==b.properties.d);L.out=m((a,b)=>a===b);
  L.urban=g(L.ground.urban);L.road1=g(L.ground.road1);L.road2=g(L.ground.road2);
}
// The date a detail map shows in a year: its last one up to then, or a chosen one inside the year. -1 when it has none
const dates=(d,y)=>d.stops.flatMap((s,i)=>yr(s[0])===y?[i]:[]);
const snapOf=(d,m)=>m.y<d.years[0]||m.y>d.years[1]?-1:m.sub?.id===d.id?m.sub.i:d.stops.findLastIndex(s=>yr(s[0])<=m.y);
// The key a detail map is drawn by: a date of its own, or minus the year when it has none and follows the region
const keyOf=(d,m)=>{const s=snapOf(d,m);return s<0?-m.y:s};
const moment=()=>({y:year,sub});
// How much of the screen each detail map fills decides whether it shows
function levels2(){
  const h=Math.max(200,H-150);if(T.k>FINE*.7){fetchFine();fetchGround()}
  return DET.map((d,k)=>{const[p,q]=[[d.box[0][0],d.box[1][1]],[d.box[1][0],d.box[0][1]]].map(c=>T.apply(proj(c))),w=q[0]-p[0],v=q[1]-p[1],see=Math.max(0,Math.min(W,q[0])-Math.max(0,p[0]))*Math.max(0,Math.min(h,q[1])-Math.max(0,p[1]))/Math.min(w*v,W*h),fill=Math.max(w/W,v/h);
    if(fill>.12&&see>.05)fetchDetail(k);
    const a=loaded.get(d.id)?Math.max(0,Math.min(1,(fill-.32)/.16))*Math.min(1,see/.12):0;return{a,on:a>.5&&see>.25}})}
// The detail map in view, if any, and the date it shows
const foc=()=>{const k=near.findIndex(n=>n.on);return k<0?null:loaded.get(DET[k].id)??null};
const snap=(L=foc())=>L?snapOf(DET[L.k],moment()):-1;
const shown=()=>{const L=foc();return L&&snap(L)>=0?L:null};
let was='';
function zoomed(force){near=levels2();const L=foc(),key=L?L.id:'';if(key!==was||force){was=key;if(!L&&open&&DOWN.has(open.kind))hide();if(!L&&sub)sub=null;head();legend();if(lesson?.n<3){lesson.o=null;queueMicrotask(()=>{if(lesson?.n<3)teach(lesson.n)})}}if(lesson&&T.k>lesson.k*1.25)did('zoom');symbols();later()}

// ---- Drawing
const cv=$('cv'),cx=cv.getContext('2d'),svg=d3.select('#svg'),FRONT=svg.append('g').attr('class','fr'),ARR=svg.append('g').attr('class','ar'),LAB=svg.append('g').attr('class','lab'),SYM=svg.append('g').attr('class','sy'),HERE=svg.append('g').attr('class','here').attr('display','none').html('<circle r="22"/><path d="M-29 0h7M22 0h7M0-29v7M0 22v7"/>'),TIES=svg.append('g').attr('class','ties');
TIES.append('clipPath').attr('id','disc').append('circle').attr('r',13);
function territory(c,s,y,soft0=1){
  const k=T.k,[vx,vy]=T.invert([0,0]),[wx,wy]=T.invert([W,H]);
  for(const g of s.groups){
    if(g.box[0][0]>wx||g.box[1][0]<vx||g.box[0][1]>wy||g.box[1][1]<vy)continue;
    const name=flagOf(g.state,y),f=flag(name);
    for(const q of g.parts){
      if(g.state!=='none'){const soft=(q.kind==='pale'?.6:1)*soft0;
        if(f){const spotted=g.at[name]??=place(g,f);c.save();c.clip(q.p);c.globalAlpha=FLAG*soft;c.drawImage(f.c,...spotted);c.restore()}
        else if(!name){c.globalAlpha=FLAG*1.6*soft;c.fillStyle=colour(g.state,y);c.fill(q.p)}}
      if(q.kind==='contested'||q.kind==='kept'){const p=c.createPattern(stripes(g.state==='none'?'#77777c':'#101012'),'repeat');p.setTransform(new DOMMatrix().scale(.62/k));c.globalAlpha=(g.state==='none'?.6:q.kind==='kept'?.38:.85)*soft0;c.fillStyle=p;c.fill(q.p)}
      c.globalAlpha=1}}
}
function render(c,m,thin=1,dots){
  const R=reg(),base=R.base,y=m.y,s=shapes(y,R),k=T.k,line=(p,col,w)=>{c.strokeStyle=col;c.lineWidth=w*thin/k;c.stroke(p)},dp=dots??DP;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,c.canvas.width,c.canvas.height);
  c.setTransform(dp*k,0,0,dp*k,dp*T.x,dp*T.y);c.lineJoin='round';
  c.fillStyle='#19191b';c.fill(base.around);line(base.around,'#3a3a3e',.7);
  c.fillStyle='#262629';c.fill(base.land);territory(c,s,y);
  if(G&&k>FINE){const v=(from,to,a)=>{c.globalAlpha=Math.max(0,Math.min(1,(k-from)/(to-from)))*a;return c.globalAlpha>0};if(v(FINE,9,.42)){c.fillStyle='#55555c';c.fill(G.urban)}if(v(11,20,.13))line(G.road2,'#fff',.9);if(v(FINE,10,.2))line(G.road1,'#fff',k>12?1.5:1)}
  if(k>3){c.globalAlpha=Math.min(1,(k-3)/3)*.5;line(base.cells,'#85858a',.5);c.globalAlpha=1}
  c.fillStyle='#0a0a0b';c.fill(base.lakes);line(base.rivers,'#0f1417',1.1);
  const D=DET.map((d,i)=>({L:near[i]?.a?loaded.get(d.id):null,a:near[i]?.a??0,s:keyOf(d,m)}));
  s.of.forEach((o,i)=>{c.globalAlpha=D[i].L?1-D[i].a:1;if(!c.globalAlpha)return;line(o.thin,'#ffffff59',.8);line(o.strong,'#fffffff0',1.3)});c.globalAlpha=1;
  for(const{L,a,s:n}of D)if(L){
    const held=shapes(n,L),at=(v,f)=>{c.globalAlpha=a*v;f();c.globalAlpha=1};
    at(1,()=>{c.fillStyle='#19191b';c.fill(base.cover[L.k]);line(base.cover[L.k],'#19191b',1);c.fillStyle='#262629';c.fill(L.all)});
    at(.5,()=>{c.fillStyle='#3d3d42';c.fill(L.urban)});territory(c,held,y,a);
    at(k*L.W/W>2.2?.16:.06,()=>line(L.fine,'#fff',.6));at(.14,()=>line(L.road2,'#fff',.9));at(.26,()=>line(L.road1,'#fff',1.6));at(.22,()=>line(L.mid,'#fff',.9));
    at(.8,()=>line(held.strong,'#fff',1.3));at(.95,()=>line(L.out,'#fff',1.5))}
  line(s.thin,'#ffffff59',.8);line(s.strong,'#fffffff0',1.3);
  const mark=p=>{c.fillStyle='#ffffff24';c.fill(p);line(p,'#fff',3)};if(sel?.length){const L=foc(),l=L?sel.filter(i=>geoms[i].properties.c!==L.country):sel;if(l.length)mark(outline(l,R));if(L&&l.length<sel.length)mark(outline(d3.range(L.feats.length).filter(i=>sel.includes(L.cell[i])),L))}
  if(dsel&&foc())mark(dsel==='all'?foc().all:outline(dsel,foc()));
}
// Land that changes hands: the colours flow from one situation to the other, as told by flow.js
const old=document.createElement('canvas'),neu=document.createElement('canvas'),mask=document.createElement('canvas');let want=0;
const later=()=>{want||=requestAnimationFrame(frame)};
// While the map is being moved the last picture moves along, with a wider and coarser one behind it for the edges.
// A sharp one is painted when it comes to rest, or when the last one no longer fits
const shot=document.createElement('canvas'),wide=document.createElement('canvas'),ZOUT=2,ZDOT=.75;let movedAt=-1e9,restT,wideT,shotK=null,wideK=null;
const fitTo=c=>{if(c.width!==cv.width||c.height!==cv.height){c.width=cv.width;c.height=cv.height}};
const moving=()=>performance.now()-movedAt<110,stale=K=>{const r=T.k/K.k;return r>1.5||r<.62||Math.abs(T.x-r*K.x+(r-1)*W/2)>W*.45*r||Math.abs(T.y-r*K.y+(r-1)*H/2)>H*.45*r};
const via=(c,img,K,d=DP)=>{const r=T.k/K.k;c.setTransform(r*DP/d,0,0,r*DP/d,DP*(T.x-r*K.x),DP*(T.y-r*K.y));c.drawImage(img,0,0)};
function moved(){movedAt=performance.now();clearTimeout(restT);clearTimeout(wideT);restT=setTimeout(()=>{movedAt=-1e9;later()},120)}
function paintWide(){
  if(fade||moving()||!base)return;const w=Math.round(W*ZOUT*ZDOT),h=Math.round(H*ZOUT*ZDOT);if(wide.width!==w||wide.height!==h){wide.width=w;wide.height=h}
  const t=T,[w0,h0]=[W,H];T=d3.zoomIdentity.translate(t.x+W*(ZOUT-1)/2,t.y+H*(ZOUT-1)/2).scale(t.k);W*=ZOUT;H*=ZOUT;try{render(wide.getContext('2d'),moment(),1,ZDOT);wideK=T}finally{T=t;W=w0;H=h0}
}
function rest(){
  if(shotK&&moving()&&!stale(shotK)){cx.setTransform(1,0,0,1,0,0);cx.globalAlpha=1;cx.clearRect(0,0,cv.width,cv.height);if(wideK)via(cx,wide,wideK,ZDOT);
    const r=T.k/shotK.k;cx.setTransform(1,0,0,1,0,0);cx.clearRect(DP*(T.x-r*shotK.x),DP*(T.y-r*shotK.y),r*cv.width,r*cv.height);via(cx,shot,shotK);return}
  render(cx,moment());fitTo(shot);const s=shot.getContext('2d');s.setTransform(1,0,0,1,0,0);s.clearRect(0,0,shot.width,shot.height);s.drawImage(cv,0,0);shotK=T;if(!moving()){wideK=null;clearTimeout(wideT);wideT=setTimeout(paintWide,160)}
}
const drawn=new Map(),outline=(l,L=M0)=>{const k=l.join(),d=drawn.get(L);if(d?.k===k&&d.path===path)return d.p;const p=l.length?Pa(topojson.merge(L.topo,l.map(i=>L.geoms[i]))):new Path2D();drawn.set(L,{k,path,p});return p};
function frame(){
  want=0;if(!base)return;
  if(!fade)return rest();
  const q=Math.min(1,(performance.now()-(fade.t0??=performance.now()))/Flow.MS);if(q>=1){fade=null;return rest()}
  const pr=fade.back?1-Flow.ease(q):Flow.ease(q);fade.pr=pr;
  if(fade.k!==T&&!(fade.k&&moving()&&!stale(fade.k))){[old,neu,mask].forEach(fitTo);shotK=null;render(old.getContext('2d'),fade.lo);render(neu.getContext('2d'),fade.hi);fade.k=T}
  const mc=mask.getContext('2d'),plain=c=>c.setTransform(1,0,0,1,0,0),world=c=>c.setTransform(DP*T.k,0,0,DP*T.k,DP*T.x,DP*T.y),glow=[];
  plain(cx);cx.globalAlpha=1;cx.clearRect(0,0,cv.width,cv.height);via(cx,old,fade.k);
  // The mask holds everything that shows the later situation. bare: land that nobody holds for a moment
  const lay=(gs,put)=>{plain(mc);mc.globalCompositeOperation='source-over';mc.clearRect(0,0,mask.width,mask.height);world(mc);mc.fillStyle='#000';let any=false;
    for(const g of gs){if(pr<=g.t0)continue;any=true;const F=g.shrink&&pr>=g.t1?{on:[]}:Flow.flood(g,Flow.reach(g,pr));
      if(g.shrink){mc.fill(g.p);mc.globalCompositeOperation='destination-out'}
      if(F.done)mc.fill(F.done);for(const{o,q}of F.on){mc.save();mc.clip(q);mc.fill(o.q);mc.restore()}
      mc.globalCompositeOperation='source-over';if(g.glow)for(const e of F.on)glow.push([e,colour(g.by??g.glow,(g.shrink?fade.lo:fade.hi).y)])}
    if(!any)return;plain(mc);mc.globalCompositeOperation='source-in';put(mc);plain(cx);cx.drawImage(mask,0,0)};
  lay(fade.g.filter(g=>g.bare),c=>{c.fillStyle='#262629';c.fillRect(0,0,mask.width,mask.height)});
  lay(fade.g.filter(g=>!g.bare),c=>via(c,neu,fade.k));
  // Towns that are being crossed light up in the colour of the side that moves
  world(cx);for(const[{o,part,q},col]of glow){cx.save();cx.clip(q);cx.globalAlpha=.75*(1-part*.8);cx.fillStyle=d3.interpolateRgb('#fff',col)(.62+.38*part);cx.fill(o.q);cx.restore()}
  // New borders and flags settle at the end
  const end=(pr-.86)/.14;if(end>0){plain(cx);cx.globalAlpha=end;via(cx,neu,fade.k)}cx.globalAlpha=1;
  later();
}
const flow0=L=>L.flow??=(()=>{const b=path.bounds(topojson.merge(L.topo,L.geoms));return Flow.layer({feats:L.feats,geoms:L.geoms,topo:L.topo,xy:L.xy,path,W:b[1][0]-b[0][0],slow:(i,noise,rnd)=>{const[x,y]=proj.invert(L.xy[i]);return .45+1.5*noise(x*.9,y*1.1)+.45*rnd(i,7)},apart:(a,b)=>geoms[a].properties.c!==geoms[b].properties.c})})();
const flow1=L=>L.flow??=Flow.layer({feats:L.feats,geoms:L.geoms,topo:L.topo,xy:L.xy,path,W:L.W,slow:(i,noise,rnd)=>{const[x,y]=proj.invert(L.xy[i]);return(.45+1.5*noise(x*13,y*15)+.45*rnd(i,7))*(L.roads.has(i)?.5:1)},apart:(a,b)=>L.geoms[a].properties.d!==L.geoms[b].properties.d});
const curve=d3.line().curve(d3.curveBasis),onMap=m=>curve(m.path.map(p=>proj(p))),WAY=new Set(['retreat','evacuation']);
// What moves between two moments, always worked out from the earlier to the later one. Going back in time plays it in reverse
function change(from,to){
  const back=to.y<from.y||to.y===from.y&&(to.sub?to.sub.i:99)<(from.sub?from.sub.i:99),[lo,hi]=back?[to,from]:[from,to],g=[],hidden=new Set();
  DET.forEach((d,k)=>{const L=near[k]?.a&&loaded.get(d.id);if(!L)return;const a=keyOf(d,lo),b=keyOf(d,hi);if(near[k].a>.6)hidden.add(d.country);if(a===b)return;
    const see=s=>L.feats.map((_,i)=>{const r=L.at(i,s);return[r[1],kindOf(r),r[2]==='own']}),mv=b<0?[]:L.snapshots[b].movements,lines=l=>l.map(m=>({side:m.side,line:onMap(m)})),out=mv.filter(m=>!WAY.has(m.type)),ally=L.follows??{},entry=L.entry??{};
    const push=s=>{const l=out.filter(m=>m.side===s);return lines(l.length?l:out.filter(m=>m.side===ally[s]))};
    const u=see(a),v=see(b);if(u.every((r,i)=>r[0]===v[i][0]&&r[1]===v[i][1]))return;
    g.push(...flow1(L).wave(u,v,{push,invaders:()=>lines(out.filter(m=>entry[m.side])),pulls:(f,c)=>!entry[c]&&!ally[c]&&!!entry[f]&&mv.some(m=>m.side===f&&WAY.has(m.type)),entry:s=>entry[s]?.map(p=>[...proj(p),0])??null,leaves:()=>true,toe:.25}))});
  const a=shapes(lo.y).now,b=shapes(hi.y).now,see=l=>l.map((r,i)=>{const c=geoms[i].properties.c;return hidden.has(c)?['',0,1]:[r[1],kindOf(r),isOwn(r,c)]});
  if(a.some((r,i)=>!hidden.has(geoms[i].properties.c)&&(r[1]!==b[i][1]||r[2]!==b[i][2]))){
    const seatCell=s=>S[s]?.seat?S[s].cell??=feats.findIndex(f=>d3.geoContains(f,S[s].seat)):-2;
    const from1=(s,ns)=>{if(!S[s]?.seat||!ns.length)return null;const p=proj(S[s].seat),i=ns[d3.minIndex(ns,i=>Math.hypot(M0.xy[i][0]-p[0],M0.xy[i][1]-p[1]))];return[[...M0.xy[i],0]]};
    const F=flow0(reg()),still=new Set(b.map(r=>r[1]));
    g.push(...F.wave(see(a),see(b),{push:()=>[],invaders:()=>[],pulls:()=>false,entry:from1,toe:0,leaves:(f,ns)=>still.has(f)||geoms[seatCell(f)]?.properties.c!==geoms[ns[0]].properties.c}))}
  return g.length?{lo,hi,back,g}:null;
}

// ---- Icons, filled with the colours of the two sides, of the victims, or of the land
const landAt=(ll,y)=>{const i=feats.findIndex(f=>d3.geoContains(f,ll));if(i<0)return A.palette.white;const s=A.own[geoms[i].properties.c].findLast(o=>o[1]<=y+'-12-31')[0];return colour(s==='none'?at(i,Math.min(y+1,Y1))[1]:s,y)};
const fills=c=>{const y=yr(c.from);return c.fills??=c.victims?c.victims.map(s=>colour(s,y)):c.between?pair(c.between,y):[landAt(c.at,Math.max(y,Y0))]};
const heldAt=(L,ll,s)=>{const i=townAt(L,ll);return i<0?null:L.at(i,s)[1]};
const townAt=(L,ll)=>{const p=proj(ll);return L.feats.findIndex((f,i)=>{const b=L.box2[i];return p[0]>=b[0][0]&&p[0]<=b[1][0]&&p[1]>=b[0][1]&&p[1]<=b[1][1]&&d3.geoContains(f,ll)})};
// The same rules on a detail map: two sides, the victims, or whoever held the place
function tint(L,b){const s=snap(L),y=Math.min(year,yr(L.snapshots[s].date));if(b.side)return[colour(b.side,y)];if(b.victims)return b.victims.map(v=>colour(v,y));if(b.between)return pair(b.between,y);const h=heldAt(L,b.at,s);return[h&&h!=='none'?colour(h,y):A.palette.white]}
const icon=(t,cs,z=32,attr='')=>`<svg ${attr} width="${z}" height="${z}" viewBox="0 0 64 64" aria-hidden="true"><g clip-path="url(#cp-${t})">${cs.map((c,i)=>`<rect x="${i*64/cs.length}" width="${64/cs.length+.5}" height="64" fill="${c}"/>`).join('')}</g><use href="#ic-${t}" style="color:transparent"/></svg>`;
const STILL=new Set(['massacre','assassination','displacement','mass-grave','famine','hostage-taking','coup','protest']);
const conflictItem=c=>({kind:'conflict',id:c.id,type:c.type,name:c.name,at:c.at,cs:fills(c),live:!STILL.has(c.type)});
// Battles, raids and other places with fighting, in every conflict. They load when the map is zoomed in, or with the panel of a conflict
let EV=null,askedE=false;const evOf=new Map(),MORE={};
function fetchEvents(){if(askedE)return;askedE=true;load(DIR+'battles.json').then(({where,list})=>{
  EV=list.map(([type,name,x,y,from,to,c,w,sides,f,also,said],id)=>({kind:'event',id,type,name,at:[x,y],from,to,c:A.conflicts[c].id,of:[c,...also].map(i=>A.conflicts[i].id),part:where[A.conflicts[c].id],w,...(sides.length&&{[f&1?'victims':'between']:sides}),about:f&2,rough:f&4,live:!STILL.has(type),xy:proj([x,y]),said}));
  symbols();if(open?.kind==='conflict'||open?.kind==='event')show(open.kind,open.id,true)}).catch(()=>{askedE=false})}
function eventsIn(y){let l=evOf.get(y);if(!l&&EV){l=EV.filter(e=>yr(e.from)<=y&&yr(e.to)>=y).sort((a,b)=>b.w-a.w);evOf.set(y,l)}return l??[]}
const NEARER=2.6; // from this zoom on, conflicts open up into their battles
// The most important ones in view, more of them the closer the map is
function eventsShown(L){if(T.k<NEARER||!EV)return[];const own=L?new Set(L.snapshots[snap(L)].battles.map(b=>b.ev)):null,max=W*H/9500,l=[];
  for(const e of eventsIn(year)){const x=T.applyX(e.xy[0]),y=T.applyY(e.xy[1]);if(x<-20||x>W+20||y<-20||y>H+20||own?.has(e.id)||e.w<9-T.k*.55)continue;e.cs??=fills(e);l.push(e);if(l.length>max*3)break}return l}
// What a detail map marks on its date: battles first, then who was stationed where
function marks(L){const s=L.snapshots[snap(L)];return[...s.battles.map(b=>({kind:'event',id:b.ev,said:b.when,sure:true,type:b.type,name:b.name,at:b.at,cs:tint(L,b),live:!STILL.has(b.type)})),...s.deployments.map((b,i)=>({kind:'post',id:i,type:b.type,name:b.name,at:b.at,cs:tint(L,b)}))]}
function symbols(){
  const out=[],L=shown(),n=L?snap(L):0,evs=eventsShown(L),near=T.k>5?new Set(eventsIn(year).flatMap(e=>e.of)):null,room=W*H/9500,items=active(year).filter(c=>(!L||geoms[cellOf(c)]?.properties.c!==L.country)&&!near?.has(c.id)).map(conflictItem);if(L)items.unshift(...marks(L));items.push(...evs);if(T.k>NEARER*.75)fetchEvents();
  for(const c of items){const p=T.apply(proj(c.at));if(p[0]<-60||p[0]>W+60||p[1]<-60||p[1]>H+60)continue;const h=out.find(q=>Math.hypot(q.p[0]-p[0],q.p[1]-p[1])<(c.kind==='conflict'?27:29));h?h.m.push(c):(c.kind!=='event'||c.sure||out.length<room)&&out.push({p,m:[c]})}
  for(const o of out)o.key=o.m.map(c=>c.kind+(c.kind==='conflict'||c.kind==='event'?'':L.id+n)+c.id).join();
  const j=SYM.selectAll('g.s').data(out,o=>o.key).join(e=>{const g=e.append('g').attr('class','s in').attr('tabindex',0).attr('role','button').attr('aria-label',o=>o.m.map(c=>c.name).join(', '));
    g.html(o=>{const c=o.m[0],ring=c.live?`<circle class="ring" r="15" stroke="${c.cs[0]}" style="animation-delay:-${(c.at[0]*37%20)/10}s"/>`:'';
      return`<circle class="hit" r="22" fill="transparent"/>${ring}${icon(c.type,c.cs,32,'x="-16" y="-16"')}${o.m.length>1?`<circle cx="14" cy="-13" r="9" fill="#fff" stroke="#10171E" stroke-width="1.5"/><text x="14" y="-8.8" font-size="12" style="fill:#000;stroke:none">${o.m.length}</text>`:''}`});return g});
  j.attr('transform',o=>`translate(${o.p})`).on('click',(e,o)=>{e.stopPropagation();pick(o)}).on('keydown',(e,o)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(o)}});
  dim();fronts(L,n);labels(out);ties();
}
// With a conflict in focus the symbols of the others step back
function dim(){const w=watched(),L=w&&shown(),mine=m=>m.kind==='conflict'?m.id===w:m.kind==='event'?EV?.[m.id]?.of.includes(w):conflictOf(w).detail===L?.id;SYM.selectAll('g.s').classed('other',o=>!!w&&!o.m.some(mine))}
const pick=o=>{if(o.m.length===1)return show(o.m[0].kind,o.m[0].id);if((shown()||o.m.some(m=>m.kind==='event'))&&o.m[0].kind!=='conflict'&&T.k<zoom.scaleExtent()[1]*.4){leave();fly(o.m[0].at,T.k*2.2)}list(o.m)};
// Active fronts and movements of a detail map. They sit in a group that moves with the map
let march=[],drawnFor='';
function fronts(L,n){
  const key=L?`${L.id} ${n} ${W} ${H}`:'';FRONT.attr('transform',T);ARR.attr('transform',T);
  if(key!==drawnFor){drawnFor=key;march=[];FRONT.selectAll('*').remove();ARR.selectAll('*').remove();
    if(L){const s=L.snapshots[n],held=i=>L.at(i,n)[1],late=fade&&!calm.matches?' late':'';
      FRONT.selectAll('path').data(s.fronts).join('path').attr('class','front'+late).attr('d',([a,b])=>path(topojson.mesh(L.topo,L.obj,(x,y)=>x!==y&&(held(x.i)===a&&held(y.i)===b||held(x.i)===b&&held(y.i)===a))));
      march=s.movements.map((m,i)=>{const st=L.movements[m.type],c=colour(m.side,Math.min(year,yr(s.date))),d=onMap(m),g=ARR.append('g').attr('class','mv').attr('tabindex',0).attr('role','button').attr('aria-label',m.name),open1=e=>{e.stopPropagation();show('move',i)};
        g.html(`<path class="o" d="${d}" stroke-width="${st.width+3.6}"/><path d="${d}" stroke="${c}" stroke-width="${st.width}" ${st.dash?`class="run" stroke-dasharray="${st.dash}" stroke-linecap="butt" style="--dash:${-d3.sum(st.dash.split(' '))}"`:''}/>${st.dash?'':`<path class="run" d="${d}" stroke="#fff" stroke-opacity=".55" stroke-width="${st.width*.45}" stroke-dasharray="6 18" style="--dash:-24"/>`}<path class="hit" d="${d}" stroke="transparent" stroke-width="34"/><g class="head"><use href="#head-${st.head}" x="-16" y="-16" width="34" height="32" style="color:${c}"/></g><g class="unit">${icon('troops',[c],26,'x="-13" y="-13"')}</g>`);
        g.on('click',open1).on('keydown',e=>{if(e.key==='Enter')open1(e)});
        const p=g.select('.o').node(),len=p.getTotalLength(),e=p.getPointAtLength(len),b=p.getPointAtLength(len*.9);return{p,len,side:m.side,back:WAY.has(m.type),head:g.select('.head'),unit:g.select('.unit'),e,r:Math.atan2(e.y-b.y,e.x-b.x)*180/Math.PI}})}}
  for(const a of march)a.head.attr('transform',`translate(${a.e.x},${a.e.y})rotate(${a.r})scale(${1/T.k})`);
  if(march.length){if(calm.matches)units(1700);else if(!unitT)unitT=d3.timer(units)}
}
let unitT=null;
// Troops walk their arrow. While colours flow, those that lead an advance move with its front
function units(ms){
  if(!march.length){unitT?.stop();unitT=null;return}
  const L=shown(),ally=L?.follows??{};
  march.forEach((a,j)=>{let t=(ms/3400+j*.3)%1,on=0;if(fade&&!fade.back&&!a.back){const g=fade.g.find(g=>g.arrow&&(g.by===a.side||ally[g.by]===a.side));if(g){t=Math.min(1,Flow.reach(g,fade.pr||0)/Flow.ROAD/a.len);on=1}}
    const p=a.p.getPointAtLength(a.len*t*.94);a.unit.attr('transform',`translate(${p.x},${p.y})scale(${1/T.k})`).attr('opacity',on?1:Math.min(1,t*6,(1-t)*6))})}
let spots;
// Labels take the first free place, most important first: towns, then who holds the land, then every village once there is room
function labels(icons){
  spots??=Object.keys(A.countries).map(c=>{let best=null,a=0;for(const p of topojson.merge(topo,geoms.filter(g=>g.properties.c===c)).coordinates){const q={type:'Polygon',coordinates:p},n=path.area(q);if(n>a){a=n;best=q}}return{c,p:proj(d3.geoCentroid(best)),r:Math.sqrt(a)}});
  const L=foc(),taken=icons.map(o=>[o.p[0]-18,o.p[1]-18,o.p[0]+18,o.p[1]+18]),d=spots.filter(s=>s.r*T.k>A.countries[s.c].length*5.2&&L?.country!==s.c).map(s=>{const p=T.apply(s.p);let dy=0;while(dy<80&&icons.some(o=>Math.abs(o.p[0]-p[0])<20+A.countries[s.c].length*3.6&&Math.abs(o.p[1]-p[1]-dy+4)<24))dy+=8;return{id:s.c,t:A.countries[s.c],x:p[0],y:p[1]+dy,z:13,cls:'land'}});
  for(const q of d){const w=q.t.length*3.8;taken.push([q.x-w,q.y-13,q.x+w,q.y+3])}
    const put=(id,t,p,z,cls,tries)=>{if(d.some(q=>q.t===t))return;const w=t.length*z*.57;for(const[dx,dy,side]of tries){const x=p[0]+dx,y=p[1]+dy,x0=side==='start'?x:side==='end'?x-w:x-w/2,r=[x0,y-z,x0+w,y+3];if(r[2]<0||r[0]>W||r[3]<0||r[1]>H)return;if(!taken.some(q=>q[0]<r[2]&&q[2]>r[0]&&q[1]<r[3]&&q[3]>r[1])){taken.push(r);d.push({id,t,x,y,z,cls:cls+' '+side,dot:cls==='city'?[-dx,-dy]:null});return}}};
  // Provinces get their names once these fit inside
  const names=(l,xy,box,name,id,cls)=>{let m=0;for(const i of l){if(m>60)break;const b=box[i],t=name(i),p=T.apply(xy[i]);if((b[1][0]-b[0][0])*T.k<t.length*6.6||p[0]<0||p[0]>W||p[1]<0||p[1]>H-110)continue;m++;put(id+i,t,p,12,cls,[[0,4,'middle'],[0,22,'middle']])}};
  if(L){
    const zoomIn=T.k*L.W/W,n=snap(L);
    const by=[[8,4,'start'],[-8,4,'end'],[0,-9,'middle'],[0,18,'middle'],[24,4,'start'],[-24,4,'end']];
    const city=r=>{for(const[t,x,y,k]of L.cities)if(k===r)put('c'+t,t,T.apply(proj([x,y])),r===1?15:13,'city',by)};
    city(1);
    if(n>=0){const top=new Map();for(const g of shapes(n,L).groups){const a=(g.box[1][0]-g.box[0][0])*(g.box[1][1]-g.box[0][1]);if(g.state!=='none'&&a>(top.get(g.state)?.[1]??0))top.set(g.state,[g,a])}
      for(const[s,[g]]of[...top].sort((a,b)=>b[1][1]-a[1][1])){const t=S[s].short??S[s].name;if(Math.sqrt((g.box[1][0]-g.box[0][0])*(g.box[1][1]-g.box[0][1]))*T.k<t.length*5.4)continue;
        const c=g.mid??=(()=>{const m=[d3.mean(g.gs,i=>L.xy[i][0]),d3.mean(g.gs,i=>L.xy[i][1])];return L.xy[g.gs[d3.minIndex(g.gs,i=>Math.hypot(L.xy[i][0]-m[0],L.xy[i][1]-m[1]))]]})();const p=T.apply(c),y0=T.applyY(g.box[0][1]),y1=T.applyY(g.box[1][1]);put('z'+s,t,p,14,'zone',[5,30,-20,50,-42].filter(d=>p[1]+d-5>=y0-4&&p[1]+d-5<=y1+4).map(d=>[0,d,'middle']))}}
    if(zoomIn>1.2)city(2);if(zoomIn>3)city(3);
    if(zoomIn>5)names(L.feats.keys(),L.xy,L.box2,i=>L.feats[i].properties.n,'v','town');
  }
  // Towns everywhere, the largest first
  if(G&&T.k>SHOWN[1]){let m=0;const by=[[8,4,'start'],[-8,4,'end'],[0,-9,'middle'],[0,18,'middle']];
    for(const q of G.places){if(T.k<SHOWN[q.rank]||m>70)break;if(L&&q.c===L.country)continue;const p=T.apply(q.xy);if(p[0]<4||p[0]>W-4||p[1]<8||p[1]>H-120)continue;m++;put('g'+q.name+q.at,q.name,p,q.rank<2?14:q.rank<4?13:12,'city',by)}}
  if(T.k>2.5)names(geoms.keys(),M0.xy,M0.box2,i=>main(i)!==i||L&&geoms[i].properties.c===L.country?'\u00a0'.repeat(400):regionName(i),'p','town');
  LAB.selectAll('g').data(d,s=>s.id).join(e=>{const g=e.append('g');g.append('circle').attr('r',2.6);g.append('text');return g}).attr('transform',s=>`translate(${s.x},${s.y})`).attr('class',s=>s.cls)
    .each(function(s){const c=this.firstChild,x=this.lastChild;c.setAttribute('display',s.dot?'inline':'none');if(s.dot){c.setAttribute('cx',s.dot[0]);c.setAttribute('cy',s.dot[1])}x.setAttribute('font-size',s.z);if(x.textContent!==s.t)x.textContent=s.t});
}

// ---- Links between sides: who backs, joins or fights whom, year by year
const linkCache=new Map();
function linksOf(s){let l=linkCache.get(s);if(!l){l=A.links.filter(q=>q.a===s||q.b===s).map(q=>({...q,who:q.a===s?q.b:q.a,role:q.kind==='backs'?q.a===s?'gives':'gets':q.kind}));linkCache.set(s,l)}return l}
const foe=q=>q.kind==='opponent';
// One link per other side. If friends became enemies during the year, the later link counts
function linksIn(s,y){const m=new Map();
  for(const q of linksOf(s))if(q.from<=y&&(q.to??Y1)>=y){const o=m.get(q.who);if(!o||q.from>o.from&&(foe(q)!==foe(o)||!q.conflict)||foe(q)===foe(o)&&o.conflict&&!q.conflict)m.set(q.who,q)}
  return[...m.values()]}
const spans=new Map();
// The years in which a side does anything on this map
function spanOf(s){let v=spans.get(s);if(v)return v;let a=Y1,b=Y0;const add=(x,y)=>{a=Math.min(a,x);b=Math.max(b,y)};
  for(const q of linksOf(s))add(q.from,q.to??Y1);
  for(const l of A.runs)l.forEach((q,i)=>{if(q[1]===s)add(q[0],(l[i+1]?.[0]??Y1+1)-1)});
  v=a>b?[Y0,Y1]:[Math.max(Y0,a),Math.min(Y1,b)];spans.set(s,v);return v}
// The part of the map that no panel covers
function clearArea(){const s=$('sheet'),b=[30,30,W-30,H-150];if(s.hidden)return b;if(W<760)b[3]=Math.max(150,s.offsetTop-34);else b[0]=s.offsetLeft+s.offsetWidth+100;return b}
const seat=s=>S[s].seat,within=([x,y],b)=>x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3];
const image=(s,y)=>{const l=S[s].flags;return l?.length?flagOf(s,y)??l[0][0]:null};
function ties(){
  beside();
  // The open event, wherever the map is
  const ev=open?.kind==='event'&&EV?.[open.id];HERE.attr('display',ev?null:'none');if(ev)HERE.attr('transform',`translate(${T.apply(proj(ev.at))})`);
  const s=open?.kind==='faction'&&seat(open.id)?open.id:null;svg.classed('linked',!!s);
  const nodes=[],b=clearArea();
  if(s){
    const c=T.apply(proj(seat(s))),mid=[Math.max(b[0],Math.min(b[2],c[0])),Math.max(b[1],Math.min(b[3],c[1]))];nodes.push({id:s,p:mid,self:true});
    for(const q of linksIn(s,year)){if(!seat(q.who))continue;const e=T.apply(proj(seat(q.who)));let p=e,far=false;
      // A side beyond the edge sits on the edge, in its true direction
      if(!within(e,b)){far=true;const dx=e[0]-mid[0],dy=e[1]-mid[1],f=Math.min(1,dx>0?(b[2]-mid[0])/dx:dx<0?(b[0]-mid[0])/dx:1,dy>0?(b[3]-mid[1])/dy:dy<0?(b[1]-mid[1])/dy:1);p=[mid[0]+dx*f,mid[1]+dy*f]}
      nodes.push({id:q.who,p:[...p],q,far})}
    // Push discs apart until none overlap
    for(let n=0;n<60;n++){let moved=false;for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){const u=nodes[i],v=nodes[j];let dx=v.p[0]-u.p[0],dy=v.p[1]-u.p[1],d=Math.hypot(dx,dy);const want=u.self?40:33;if(d>=want)continue;if(d<.5){dx=Math.cos(j*2.4);dy=Math.sin(j*2.4);d=1}
        const m=(want-d)/2+.2,a=u.self?0:1,k=u.self?2:1;u.p[0]-=dx/d*m*a;u.p[1]-=dy/d*m*a;v.p[0]+=dx/d*m*k;v.p[1]+=dy/d*m*k;moved=true}
      for(const o of nodes)if(!o.self){o.p[0]=Math.max(b[0]-8,Math.min(b[2]+8,o.p[0]));o.p[1]=Math.max(b[1]-8,Math.min(b[3]+8,o.p[1]))}if(!moved)break}
    // Names only where there is room
    const taken=nodes.map(o=>[o.p[0]-15,o.p[1]-15,o.p[0]+15,o.p[1]+15]);
    for(const o of nodes){const w=S[o.id].name.length*3.2+3;for(const dy of[28,-20]){const r=[o.p[0]-w,o.p[1]+dy-10,o.p[0]+w,o.p[1]+dy+3];if(r[0]>4&&r[2]<W-4&&r[1]>4&&!taken.some(q=>q[0]<r[2]&&q[2]>r[0]&&q[1]<r[3]&&q[3]>r[1])){o.dy=dy;taken.push(r);break}}}
  }
  const c=nodes[0]?.p,rest=nodes.slice(1);
  // Arcs run from the side that gives support to the side that gets it, and the dots move that way
  const arc=o=>{const[u,v]=o.q.role==='gets'?[o.p,c]:[c,o.p],dx=v[0]-u[0],dy=v[1]-u[1],d=Math.hypot(dx,dy)||1,up=dx>=0?1:-1,h=Math.min(d*.28,110);return`M${u}Q${(u[0]+v[0])/2+dy/d*h*up},${Math.max(6,(u[1]+v[1])/2-dx/d*h*up)} ${v}`};
  TIES.selectAll('path.tie').data(rest,o=>o.id+o.q.kind+o.q.role).join(e=>e.insert('path','g').attr('class',o=>`tie in ${foe(o.q)?'foe':'ally'}${o.q.kind==='backs'?' flow':''}`)).attr('d',arc);
  const g=TIES.selectAll('g.end').data(nodes,o=>`${o.id} ${o.self?'self':o.q.kind} ${image(o.id,year)}`).join(e=>{const g=e.append('g').attr('class',o=>`end in ${o.self?'self':foe(o.q)?'foe':'ally'}`);
    g.html(o=>{const f=image(o.id,year);return`<circle class="hit" r="22" fill="transparent"/><circle r="15" class="rim"/><circle r="13" fill="${f?'#222':colour(o.id)}"/>${f?`<image href="${file(`flags/${f}`)}" x="-21" y="-13" width="42" height="26" preserveAspectRatio="xMidYMid slice" clip-path="url(#disc)"/>`:''}${o.self||!foe(o.q)?'':'<g transform="translate(11,-11)"><circle r="6.5" class="bad"/><path d="M-2.3-2.3 2.3 2.3M2.3-2.3-2.3 2.3"/></g>'}<text font-size="12"></text>`});
    g.filter(o=>!o.self).attr('tabindex',0).attr('role','button').on('click',(e,o)=>{e.stopPropagation();openFaction(o.id)}).on('keydown',(e,o)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();openFaction(o.id)}});return g});
  g.attr('transform',o=>`translate(${o.p})`).attr('aria-label',o=>o.self?S[o.id].name:`${S[o.id].name}, ${foe(o.q)?'opponent':'ally'}`).select('text').attr('y',o=>o.dy??0).text(o=>o.dy?S[o.id].name:'');
}
// Moves the map so that a side and everyone it is linked to fit above or beside the panel
function frameLinks(s){
  if(!seat(s)||foc())return;const e=A.bounds,inside=([x,y])=>x>=e[0][0]&&x<=e[1][0]&&y>=e[0][1]&&y<=e[1][1],pts=[s,...linksIn(s,year).map(q=>q.who)].map(seat).filter(p=>p&&inside(p));
  const l=(pts.length?pts:[seat(s)]).map(p=>proj(p)),b=clearArea(),[x0,x1]=d3.extent(l,p=>p[0]),[y0,y1]=d3.extent(l,p=>p[1]),w=b[2]-b[0]-50,h=b[3]-b[1]-50,k=Math.max(LOW,Math.min(4.5,w/Math.max(x1-x0,20),h/Math.max(y1-y0,20)));
  moveTo(d3.zoomIdentity.translate((b[0]+b[2])/2,(b[1]+b[3])/2+6).scale(k).translate(-(x0+x1)/2,-(y0+y1)/2),650);
}
// Opens a side from anywhere, moving to a year in which it was active
function openFaction(s){leave();const[a,b]=spanOf(s);if(spot!=null&&at(spot,year)[1]!==s)spot=null;if(town!=null&&heldBy(town)!==s)town=null;if(year<a||year>b)go(year<a?a:b);show('faction',s);frameLinks(s)}

// ---- Moving around
const LOW=.4,heldBy=i=>{const L=shown();return L?L.at(i,snap(L))[1]:null};
const zoom=d3.zoom().scaleExtent([LOW,40]).on('zoom',e=>{T=e.transform;moved();zoomed()});
svg.call(zoom).on('dblclick.zoom',null);
// Tap: the region. Double tap: the country. Press and hold: everything the same side holds.
// The panel of a tap waits a moment, because on a phone it slides up where the second tap would land.
// A slower second tap still counts: until TWICE has passed, taps go through the panel to the map
// The place under the finger: a town where a detail map shows, or a region
const cellAt=e=>{const b=svg.node().getBoundingClientRect(),p=proj.invert(T.invert([e.clientX-b.left,e.clientY-b.top])),L=shown(),t=L?townAt(L,p):-1;if(t>=0)return{town:t};const i=reg().feats.findIndex(f=>d3.geoContains(f,p));return i<0?null:{i}};
const WAIT=420,TWICE=800,HOLD=450;let tap=null,press=0,held=false,fingers=new Set();
const still=()=>{clearTimeout(press);press=0},again=e=>tap?.last&&e.timeStamp-tap.last.at<TWICE&&Math.hypot(e.clientX-tap.last.x,e.clientY-tap.last.y)<40;
function choose(kind,o){
  if(lesson){if(lesson.n<3)tried(kind,o);else{sel=dsel=null;later()}return}
  leave();
  if(o.town!=null){town=o.town;spot=null;const L=shown(),s=heldBy(town);if(kind==='faction'&&!S[s].group)return openFaction(s);return kind==='country'?show('country',L.country):show('town',town)}
  const i=o.i;spot=i;town=null;const s=at(i,year)[1];if(kind==='faction'&&S[s].group)kind='area';if(kind==='faction'){openFaction(s);return}show(kind,kind==='area'?i:kind==='country'?geoms[i].properties.c:s)}
svg.on('pointerdown.pick',e=>{fingers.add(e.pointerId);still();held=false;if(e.button||fingers.size>1||e.target.closest('.s'))return;
  if(again(e))clearTimeout(tap.t);
  tap={...tap,x:e.clientX,y:e.clientY};press=setTimeout(()=>{press=0;const i=cellAt(e);if(!i)return;held=true;clearTimeout(tap.t);navigator.vibrate?.(12);choose('faction',i)},HOLD)})
 .on('pointermove.pick',e=>{if(press&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>9)still()}).on('contextmenu.pick',e=>e.preventDefault())
 .on('click.pick',e=>{still();
  const i=cellAt(e),twice=again(e);clearTimeout(tap?.t);
  if(!i){tap=null;return lesson?null:fold()}
  if(twice){tap=null;return choose('country',i)}
  if(i.town!=null){dsel=[i.town];sel=null}else{sel=[i.i];dsel=null}later();tap={...tap,last:{at:e.timeStamp,x:e.clientX,y:e.clientY},t:setTimeout(()=>{choose('area',i);const s=$('sheet').style;s.pointerEvents='none';setTimeout(()=>{s.pointerEvents=''},TWICE-WAIT)},WAIT)}});
// Letting go after a hold is not a tap, whatever has appeared under the finger by then
addEventListener('click',e=>{if(held){held=false;e.stopPropagation();e.preventDefault()}},true);
for(const n of['pointerup','pointercancel'])addEventListener(n,e=>{fingers.delete(e.pointerId);still();if(held)setTimeout(()=>{held=false},350)},true);
function size(){
  const w=innerWidth,h=innerHeight;if(!w||!h)return;const first=!base,mid0=first?null:proj.invert(T.invert([w/2,h/2]));
  W=w;H=h;DP=Math.min(devicePixelRatio||1,2);cv.width=W*DP;cv.height=H*DP;
  const[[a,b],[c,d]]=W<760?A.phoneView:A.view,edge={type:'MultiPoint',coordinates:[[a,b],[c,b],[c,d],[a,d]]};
  proj=d3.geoMercator().fitExtent([[6,W<760?70:20],[W-6,H-150]],edge);path=d3.geoPath(proj).digits(5);
  const of=n=>topojson.feature(topo,topo.objects[n]);
  spots=fade=shotK=wideK=null;drawnFor='';for(const L of loaded.values())if(L)shapeDetail(L);
  const small=d3.min(DET,d=>{const[p,q]=[proj([d.box[0][0],d.box[1][1]]),proj([d.box[1][0],d.box[0][1]])];return Math.max((q[0]-p[0])/W,(q[1]-p[1])/(H-150))});zoom.scaleExtent([LOW,Math.max(40,small?22/small:0)]);
  shapeRegion(M0);if(M1)shapeRegion(M1);if(G)shapeGround();base=M0.base;
  const all=path.bounds(of('around')),land=path.bounds(of('cells')),x0=Math.min(all[0][0],land[0][0]),y0=Math.min(all[0][1],land[0][1]),x1=Math.max(all[1][0],land[1][0]),y1=Math.max(all[1][1],land[1][1]);
  zoom.translateExtent([[Math.min(x0,0),Math.min(y0,0)-60],[Math.max(x1,W),Math.max(y1,H)+160]]);
  if(!first&&mid0)svg.call(zoom.translateTo,...proj(mid0));
  zoomed(true);
}
let goal=null; // where the map is heading, while it moves
const moveTo=(t,ms)=>{goal=t;svg.transition().duration(calm.matches?0:ms).call(zoom.transform,t).on('end.goal interrupt.goal',()=>{if(goal===t)goal=null})};
const fly=(ll,z)=>{const p=proj(ll),k=z??Math.max(T.k,W<760?1.6:1.3);moveTo(d3.zoomIdentity.translate(W<760||tucked?W/2:W/2+120,W<760&&!tucked?H*.25:H*.42).scale(k).translate(-p[0],-p[1]),600)};

// ---- The year ruler
const ruler=$('ruler'),ticks=[];let quiet=0;
for(let y=Y0;y<=Y1;y++){const i=document.createElement('i');i.style.setProperty('--n',active(y).length);if(y%10===0)i.dataset.y=y;$('years').append(i);ticks.push(i)}
ruler.setAttribute('aria-valuemin',Y0);ruler.setAttribute('aria-valuemax',Y1);
const line=()=>{const x=(year-Y0)*STEP;if(Math.abs(ruler.scrollLeft-x)>1){quiet=performance.now()+120;ruler.scrollLeft=x}};
ruler.addEventListener('scroll',()=>{if(performance.now()<quiet)return;const y=Math.max(Y0,Math.min(Y1,Y0+Math.round(ruler.scrollLeft/STEP)));if(y!==year)go(y,true)},{passive:true});
ruler.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();const n=performance.now();if(n-(ruler.last??0)>45){ruler.last=n;go(year+Math.sign(e.deltaY))}}},{passive:false});
// A mouse drags a strip the way a finger does, and a click goes to the place clicked
function draggable(el,click,rest=()=>{}){let grab=null;const drop=()=>{grab=null;el.classList.remove('drag');rest()};
  el.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')return;grab={x:e.clientX,s:el.scrollLeft,moved:0};el.classList.add('drag');el.setPointerCapture(e.pointerId)});
  el.addEventListener('pointermove',e=>{if(!grab)return;const d=e.clientX-grab.x;grab.moved=Math.max(grab.moved,Math.abs(d));el.scrollLeft=grab.s-d});
  el.addEventListener('pointerup',e=>{if(!grab)return;if(grab.moved<4){const b=el.getBoundingClientRect();click(e.clientX-b.left-b.width/2)}drop()});el.addEventListener('pointercancel',()=>grab&&drop())}
draggable(ruler,x=>go(year+Math.round(x/STEP)),()=>line());
const KEYS={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-10,PageUp:10};
addEventListener('keydown',e=>{
  if(e.key==='Escape')return lesson?endLesson():tucked?hide():fold();if(e.target.matches?.('input')||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key in KEYS&&(e.target===ruler||/^Arrow(Left|Right)$/.test(e.key))){e.preventDefault();Math.abs(KEYS[e.key])===1?step(KEYS[e.key]):go(year+KEYS[e.key])}
  else if(e.target===ruler&&(e.key==='Home'||e.key==='End')){e.preventDefault();go(e.key==='Home'?Y0:Y1)}
  else if(e.key==='+'||e.key==='=')svg.transition().duration(200).call(zoom.scaleBy,1.6);else if(e.key==='-')svg.transition().duration(200).call(zoom.scaleBy,.625)});
// One step in time. A detail map can have more than one date in a year, and then each of them is a step
function step(n){if(lined())return turnTo(open.kind==='event'?line2.rest+n:n>0?line2.rest:before());const L=foc(),d=L&&DET[L.k];if(d&&snap(L)>=0){const l=dates(d,year),i=l.indexOf(snap(L));if(i>=0&&l[i+n]!=null)return go(year,false,{id:d.id,i:l[i+n]})}
  const y=year+n,l=d?dates(d,y):[];go(y,false,n>0&&l.length>1?{id:d.id,i:l[0]}:null)}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
let last=0,hashT;
function go(y,scrolling,to=null){
  y=Math.max(Y0,Math.min(Y1,y));if(to&&DET.some(d=>d.id===to.id&&to.i===dates(d,y).at(-1)))to=null;if(y===year&&to?.i===sub?.i)return;
  const from=moment(),n=performance.now(),fast=n-last<260;last=n;year=y;sub=to;
  fade=calm.matches||fast||document.hidden||!base?null:change(from,moment());
  if(!scrolling)line();head();symbols();later();legend();
  if(open&&DOWN.has(open.kind)&&!(shown()&&(open.kind==='town'||open.kind==='story')))hide();else if(open?.kind==='conflict')slide();else if(open)show(open.kind,open.id,true);
  address();did('time');
}
function address(){clearTimeout(hashT);hashT=setTimeout(()=>history.replaceState(history.state,'','#'+(sub?slug(DET.find(d=>d.id===sub.id).stops[sub.i][1]):year)),200)}
// Zooms in on a detail map, at a date it covers
function goDetail(id,i){const k=DET.findIndex(d=>d.id===id),d=DET[k];if(!d)return;if(watched()){if(!tucked)tuck()}else hide();fetchDetail(k);const[p,q]=[proj([d.box[0][0],d.box[1][1]]),proj([d.box[1][0],d.box[0][1]])],h=H-190,z=Math.min((W-20)/(q[0]-p[0]),h/(q[1]-p[1]));
  moveTo(d3.zoomIdentity.translate(W/2,30+h/2).scale(z).translate(-(p[0]+q[0])/2,-(p[1]+q[1])/2),900);
  if(i!=null)go(yr(d.stops[i][0]),false,{id,i});else if(year<d.years[0]||year>d.years[1])go(year<d.years[0]?d.years[0]:d.years[1])}
function head(){
  const L=foc(),s=snap(L),d=L&&DET[L.k],on=lined(),w=watched(),c=w&&conflictOf(w),list=!!open&&LIST.has(open.kind),shut0=$('sheet').hidden,e=on&&open.kind==='event'?EV[open.id]:null,m=on?line2.all.length:0,p=on?'event':'year';$('when').textContent=year;
  $('what').textContent=on?e&&[dayOf(e),tucked&&e.name].filter(Boolean).join(': ')||`${e?`${many(line2.rest+1)} of `:''}${many(m)} event${m===1?'':'s'}`:c?span(yr(c.from),c.to&&yr(c.to)):s>=0?yr(d.stops[s][0])===year?`${d.stops[s][1]}: ${L.snapshots[s].title}`:`Situation of ${d.stops[s][1]}`:ongoing(year);
  if(!on){ruler.setAttribute('aria-valuenow',year);ruler.setAttribute('aria-valuetext',`${year}, ${$('what').textContent}`)}
  document.querySelector('#years .on')?.classList.remove('on');ticks[year-Y0].classList.add('on');
  $('bar').classList.toggle('events',on);$('prev').setAttribute('aria-label',`Previous ${p}`);$('next').setAttribute('aria-label',`Next ${p}`);
  $('prev').disabled=on?(e?line2.rest-1:before())<0:year===Y0&&!sub;$('next').disabled=on?!!e&&line2.rest===m-1:year===Y1&&!sub;
  $('bar').classList.toggle('listed',list);$('bar').classList.toggle('told',!!w&&!tucked);$('date').setAttribute('aria-expanded',!shut0&&(list||!!w));$('date').setAttribute('aria-label',w?`Details of ${c.name}`:`About ${year}`);
  $('watch').hidden=!(w&&tucked);if(w)$('watch').querySelector('b').textContent=c.name;dim();
}
// #1990 is a year, #june-1986 a date on a detail map
const slug=t=>t.toLowerCase().replaceAll(' ','-');
function fromHash(){const h=decodeURIComponent(location.hash.slice(1));if(+h)return go(+h);for(const d of DET){const i=d.stops.findIndex(s=>slug(s[1])===h);if(i>=0)return goDetail(d.id,i)}}
// Going back to an earlier panel also changes the address, but the route takes care of that
addEventListener('hashchange',()=>{if(history.state?.n!=null)return;fromHash();mark0()});

// ---- Panel
const swatch=(r0,c,y=year)=>{const r=c?face(r0,c,y):r0,f=flagOf(r[1],y),k=r[2]==='contested'||r[2]==='kept'?'hatch':r[2]==='protectorate'?'soft':'';return f?`<i class="flag ${k}" style="background-image:${k==='hatch'?'repeating-linear-gradient(135deg,#101012 0 2.5px,#0000 2.5px 5px),':''}url('${file(`flags/${f}`)}')"></i>`:`<i class="${k}" style="--c:${colour(r[1],y)}${k==='hatch'?'':`;background:${colour(r[1],y)}`}"></i>`};
const cRow=c=>`<button class="row" data-c="${c.id}">${icon(c.type,fills(c),30,'class="mi"')}<span>${esc(c.name)}<span>${span(yr(c.from),c.to&&yr(c.to))}</span><span class="what">${changed(c,year)}</span></span>${GO}</button>`;
const checked=r=>({high:'High confidence',medium:'Medium confidence',low:'Low confidence'})[r]??'Not checked yet';
// What a conflict changed: the land that changed hands in it that year (worked out by scripts/changes.mjs), and its outcome in the year it ended
const side=s=>S[s].short??S[s].name,few=l=>{const m=l.length<5?l:l.filter(q=>q[7]>=l[0][7]*.03).slice(0,2);return[m,l.length-m.length]};
const shift=([,c,where,a,ka,b,kb])=>{const own=home(b,c)&&kb!=='contested',till=ka==='contested';
  return`${where[0].toUpperCase()+where.slice(1)}: ${a===b?kb==='contested'?`${side(a)} no longer holds all of it`:`${side(a)}, no longer contested`:kb==='contested'?b==='none'?'contested, no single holder':`contested by ${side(b)}`:till&&a==='none'?`${side(b)}, no longer contested`:till?`${side(b)}, no longer contested by ${side(a)}`:own&&where===A.countries[c]&&!home(a,c)?`own government, no longer under ${side(a)}`:`from ${side(a)} to ${side(b)}`}`};
const moves=(c,y)=>(A.changes?.[c.id]??[]).filter(q=>q[0]===y),ended=c=>A.outcomes?.[c.id]?.result??[];
const listed=l=>l.length>1?`${l.slice(0,-1).join(', ')} and ${l.at(-1)}`:l[0];
// Places that went the same way are one statement
const merged=l=>d3.groups(l,q=>q.slice(3,7).join()).map(([,m])=>{const q=[...m[0]];if(m.length>1){q[2]=listed(m.length>3?[...m.slice(0,2).map(p=>p[2]),`${m.length-2} more places`]:m.map(p=>p[2]));q[7]=d3.sum(m,p=>p[7])}return q}).sort((a,b)=>b[7]-a[7]);
const said2=l0=>{const l=merged(l0),[m,n]=few(l);return m.map(q=>esc(shift(q))).join('. ')+(n?`. And ${n} smaller change${n===1?'':'s'}`:'')+'.'};
const changed=(c,y)=>{const l=moves(c,y),end=c.to&&yr(c.to)===y?ended(c).slice(0,2):[];
  return[l.length?said2(l):'',end.length?`Outcome: ${esc(end.join('. '))}.`:''].filter(Boolean).join(' ')||(c.victims?esc(c.summary):'No change of control recorded.')};
function whatChanged(c){const o=A.outcomes?.[c.id]??{},l=A.changes?.[c.id]??[],ys=[...new Set(l.map(q=>q[0]))],list=[...o.result??[],...o.land??[]];if(!list.length&&!l.length)return'';
  return`<h3>What changed</h3>${list.length?`<ul>${list.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}${ys.length?`<ul class="moves">${ys.map(y=>`<li><button class="txt" data-y="${y}">${y}</button> ${said2(moves(c,y))}</li>`).join('')}</ul>`:''}`}
const METHOD=()=>`<details><summary>Method and sources${GO}</summary><p class="dim">Tap the map to select a region, tap twice for the country, or press and hold for all land with the same holder.</p><p class="dim">The map shows the situation on 31 December of each year${year===Y1?`, and for ${Y1} on ${day(A.asOf)}`:''}. Control is recorded by modern province. Where town by town maps exist, as for Lebanon since 1975 and for recent wars, provinces are cut along the line between the two sides, and the line is halfway between neighbouring towns. Elsewhere front lines and old borders are approximate. Zoom in anywhere for towns, roads and battles. Lebanon from 1975 to 1990 also has a map town by town for each date. Moving colours show the direction of a change, not its real pace or route. Short occupations inside a year do not show. What changed in a conflict is worked out by matching these records with its sides, dates and places, and its outcome comes from its Wikipedia article. The flag on a piece of land is that of whoever held it. A paler flag is a protectorate, and stripes mean contested.${Object.entries(A.keepsFlag??{}).map(([c,l])=>` ${A.countries[c]} held by ${l.map(s=>S[s].name).join(' or ')}: their own flag, with stripes.`).join('')} Flags use the design of the period where it is known, and a plain colour means no flag is known.</p><p class="dim">Icons show the two sides of a conflict by colour, taken from their flags. If both would be the same, one side uses the next colour of its flag. For massacres and similar events the colour is that of the victims. With more than two sides, the icon takes the colour of the land it is on.</p><p class="dim">Select a side to see its links. A green arc is an ally or a supporter, and the dots move from the side that gives support to the side that gets it. A red arc is an opponent. Links are recorded by year. Each one names its source, and says so when the evidence is less certain.</p><p class="dim">Boundaries: <a href="https://www.naturalearthdata.com/">Natural Earth</a>, public domain. Each entry names the works it rests on, as cited in the Wikipedia article given with it. Town by town control: the maps kept by Wikipedia editors, at the end of each year. Battles: Wikidata (CC0) and Wikipedia (CC BY-SA 4.0), whose opening sentences are quoted and in places shortened. Outcomes and losses are given as Wikipedia lists them, and the sides often dispute them. Deaths in fighting: Uppsala Conflict Data Program, Georeferenced Event Dataset 25.1 (CC BY 4.0), 1989 to 2024. Flags: <a href="https://github.com/lipis/flag-icons">flag-icons</a> (MIT) and <a href="flags/credits.html">Wikimedia Commons</a>. Symbols adapted from <a href="https://pictogrammers.com/library/mdi/">Pictogrammers</a> (Apache 2.0), <a href="https://fontawesome.com/license/free">Font Awesome Free</a> (CC BY 4.0), <a href="https://game-icons.net/">Game-icons.net</a> by Cathelineau, Darkzaitzev, Delapouite, Lorc, Quoting, Sbed and Skoll (CC BY 3.0), and UN OCHA (CC0). <a href="https://github.com/ceid1987/cmap/blob/main/icons/README.md">Credits for each symbol</a></p></details><button class="refresh" data-refresh>Refresh app</button>`;
const regionName=i=>(A.names?.[geoms[i].properties.n]??geoms[i].properties.n).replaceAll('`',"'").replace(/ \([^)]*\)$/,'');
// Region, country or everything held by the same side: the same three steps as tap, double tap and hold
function levels(kind){const L=shown();if(town!=null&&L){const s=heldBy(town);return`<div class="levels" role="group" aria-label="Select">${[['town','Town',L.feats[town].properties.n],['country','Country',A.countries[L.country]],...(S[s].group?[]:[['faction','Holder',S[s].short??S[s].name]])].map(([k,t,n])=>`<button data-k="${k}" aria-pressed="${k===kind}"><small>${t}</small>${esc(n)}</button>`).join('')}</div>`}
  if(spot==null)return'';const s=kind==='faction'?open.id:at(spot,year)[1];
  return`<div class="levels" role="group" aria-label="Select">${[['area','Region',regionName(spot)],['country','Country',A.countries[geoms[spot].properties.c]],...(S[s].group?[]:[['faction','Holder',S[s].name]])].map(([k,t,n])=>`<button data-k="${k}" aria-pressed="${k===kind}"><small>${t}</small>${esc(n)}</button>`).join('')}</div>`}
const cellOf=c=>c.cell??=feats.findIndex(f=>d3.geoContains(f,c.at));
const fights=l=>l.length?`<h3>Ongoing conflicts</h3>${l.map(cRow).join('')}`:'';
// Rows of holders or places, each with how much of it
const some=(l,n)=>{const m=[...new Set(l.map(main))];return l.length===n?'All of it':m.length>6?`Parts of ${m.length} regions, ${share(l,PICK.country(geoms[l[0]].properties.c))} of the country`:m.map(i=>esc(regionName(i))+(province(i).every(j=>l.includes(j))?'':` (${share(province(i).filter(j=>l.includes(j)),province(i))})`)).join(', ')};
const share=(l,all)=>{const p=100*d3.sum(l,areaOf)/d3.sum(all,areaOf);return p<1?'under 1%':`${Math.round(p)}%`};
// Who holds the parts of a province, when it is split
const split=i=>{const m=d3.rollups(province(i),l=>[at(l[0],year),l],j=>at(j,year).slice(1,3).join()).map(q=>q[1]);return m.length<2?'':`<h3>Split between</h3>${m.sort((a,b)=>d3.sum(b[1],areaOf)-d3.sum(a[1],areaOf)).map(([r,l])=>`<p class="key2">${swatch(r,geoms[i].properties.c)}${esc(holds(r,geoms[i].properties.c))}: ${share(l,province(i))}, about ${many(+d3.sum(l,areaOf).toPrecision(2))} km²</p>`).join('')}`};
// The works behind a record. They load with the first panel that needs them
let proof=null;
function sources(kind,key,article,rec){
  const own=`<a href="${wiki(article)}">Wikipedia: ${esc(article)}</a>`,maps=(rec?.at??[]).map(a=>a.detail?`town by town map of ${a.date}`:`<a href="https://en.wikipedia.org/w/index.php?title=${encodeURIComponent(a.page.replaceAll(' ','_'))}${a.id?'&oldid='+a.id:''}">town by town map, ${day(a.date)}</a>`);
  if(!proof){proof={};load(DIR+'sources.json').then(p=>{proof=p;for(const e of document.querySelectorAll('.src'))e.innerHTML=sources(e.dataset.k,e.dataset.q,e.dataset.a,e.rec??JSON.parse(e.dataset.r||'null')).replace(/^<span[^>]*>|<\/span>$/g,'')}).catch(()=>{proof=null})}
  const l=(proof?.[kind]?.[key]??[]).map(([by,title,y,url])=>{const t=esc(by)+(y?` ${y}`:'');return url?`<a href="${esc(url)}" title="${esc(title)}">${t}</a>`:`<cite title="${esc(title)}">${t}</cite>`});
  return`<span class="src" data-k="${kind}" data-q="${esc(key)}" data-a="${esc(article)}" data-r="${esc(rec?.at?JSON.stringify({at:rec.at}):'')}">Sources: ${[...l,...maps,own].join('; ')}</span>`}
// The links of a side in the chosen year, and all of them over time
const verb={gets:'Supported by',gives:'Supports',ally:'Allies',opponent:'Opponents'},said={gets:'Gives support',gives:'Gets support',ally:'Allied',opponent:'Opposed'};
const flagIcon=(s,y=year)=>{const f=image(s,y);return f?`<i class="flag" style="background-image:url('${file(`flags/${f}`)}')"></i>`:`<i style="background:${colour(s,y)}"></i>`};
const factionButton=s=>S[s].group||!seat(s)?`<span>${esc(S[s].name)}</span>`:`<button class="link" data-s="${s}">${flagIcon(s)}<b>${esc(S[s].name)}</b>${GO}</button>`;
function tied(s){const l=linksIn(s,year).sort((p,q)=>p.from-q.from);
  if(!l.length)return`<p class="dim">No allies or opponents are recorded for ${year}.</p>`;
  return Object.entries(verb).map(([k,t])=>{const m=l.filter(q=>q.role===k);return m.length?`<h3 class="key ${k==='opponent'?'foe':'ally'}">${t}</h3>${m.map(q=>{const c=q.conflict&&A.conflicts.find(c=>c.id===q.conflict),src=c?c.source:q.source;
    return`<div class="ln">${factionButton(q.who)}<p>${said[k]} ${q.to==null||q.to>=Y1?`since ${q.from}`:q.from===q.to?`in ${q.from}`:`${q.from} to ${q.to}`}. ${q.note?esc(q.note)+'. ':''}${c?`<button class="txt" data-c="${c.id}">${esc(c.name)}</button>. `:''}${q.confidence&&q.confidence!=='high'?checked(q.confidence)+'. ':''}${c?sources('conflicts',c.id,src):sources('relations',[q.a,q.kind,q.b,q.from].join('|'),src)}</p></div>`}).join('')}`:''}).join('')}
function pastLinks(s){const[a,b]=spanOf(s),n=b-a+1,m=d3.groups(linksOf(s),q=>q.who).map(([w,l])=>[w,l,d3.min(l,q=>q.from)]).sort((p,q)=>p[2]-q[2]);if(!m.length)return'';
  const bar=(q,o)=>{const x=Math.max(a,q.from)-a,w=Math.min(b,q.to??Y1)-Math.max(a,q.from)+1;return`<i class="${o}" style="left:${x/n*100}%;width:${w/n*100}%"></i>`};
  return`<h3>All links, ${a} to ${b}</h3><div class="hist" style="--at:${(Math.max(a,Math.min(b,year))-a+.5)/n}">${m.map(([w,l])=>`<button data-s="${w}"><span>${esc(S[w].name)}</span><span class="bars" aria-hidden="true">${l.filter(q=>!foe(q)).map(q=>bar(q,'ally')).join('')}${l.filter(foe).map(q=>bar(q,'foe')).join('')}</span><span class="sr">${l.map(q=>`${foe(q)?'opponent':'ally'} ${span(q.from,q.to)}`).join(', ')}</span></button>`).join('')}</div>`}
// The part of a panel that stays put while the rest scrolls. For a side it holds its own time slider,
// with allies counted upward in green and opponents downward in red
// Armed groups and movements at home in a country, active in the chosen year
const groups=c=>{const l=Object.keys(S).filter(s=>S[s].base===c&&spanOf(s)[0]<=year&&spanOf(s)[1]>=year&&linksIn(s,year).length);return l.length?`<h3>Groups based here</h3>${l.map(s=>`<div class="ln">${factionButton(s)}</div>`).join('')}`:''};
// Conflicts and events share a timeline. The panel shows it to scale, and the bar at the bottom goes through its events one by one
// instead of year by year. A conflict without events of its own keeps the years there
let line2=null;const dayNo=s=>Date.parse(s+'T00:00Z')/864e5,REEL=46,reel=$('reel');
// The conflict in focus: the one whose panel, or a panel of whose event, is open. It stays in focus while the panel is hidden
const watched=()=>open?.kind==='conflict'?open.id:open?.kind==='event'?open.via??null:null,before=()=>yr(line2.all[line2.rest].from)<year?line2.rest:line2.rest-1;
let tucked=false,tuckTop=0;
const lined=()=>!!(EV&&line2?.all.length&&(open?.kind==='event'||open?.kind==='conflict'));
// The date of an event without its year, which stands below it
const dayOf=e=>{const t=(yr(e.from)===year?when(e).replaceAll(String(year),''):when(e)).replace(/ +/g,' ').trim();return t&&t[0].toUpperCase()+t.slice(1)};
function setLine(c,e){if(line2?.id===c.id&&(e?line2.all.includes(e):!line2.odd))return;
  const l=lineOf(c.id),odd=!!e&&!l.includes(e),all=odd?[...l,e].sort(byDate):l,a=Math.min(dayNo(c.from),all.length?dayNo(all[0].from):1e9),b=Math.max(dayNo(c.to||A.asOf),d3.max(all,q=>dayNo(q.from))??-1e9),n=Math.max(1,b-a);line2={id:c.id,all,a,b,odd,rest:0};
  const y=d=>new Date(d*864e5).getUTCFullYear(),bar=q=>{const x=(dayNo(q.from)-a)/n*1000,w=(Math.min(b,dayNo(q.to))-dayNo(q.from))/n*1000;return`<rect x="${x-1.5}" y="6" width="${Math.max(3,w)}" height="${w>3?6:14}" fill="${(q.cs??=fills(q))[0]}"/>`};
  line2.html=!all.length&&y(a)===y(b)?'':`<div class="time along"><svg viewBox="0 0 1000 26" preserveAspectRatio="none" aria-hidden="true"><rect class="base" y="12" width="1000" height="2"/>${all.map(bar).join('')}</svg><input type="range" id="along" min="${a}" max="${a+n}" step="1" aria-label="${all.length?'Events':'Years'} of ${esc(c.name)}"><div><span>${y(a)}</span><output></output><span>${c.to?y(b):'now'}</span></div></div>`;
  reel.innerHTML=all.map((q,i)=>`<button tabindex="-1" data-r="${i}">${icon(q.type,q.cs??=fills(q),30)}<small>${!i||yr(q.from)!==yr(all[i-1].from)?yr(q.from):''}</small></button>`).join('');reel.setAttribute('aria-label',`Events of ${c.name}`);reel.setAttribute('aria-valuemin',1);reel.setAttribute('aria-valuemax',all.length)}
// Its place in a panel. With an event open the heading leads to the conflict
const timeline=c=>EV&&line2?.html?`<h3>${open.kind==='event'?`<button class="of" data-c="${c.id}"><span>Timeline of ${esc(c.name)}</span>${GO}</button>`:'Timeline'}</h3>${line2.html}`:'';
const HEAD={year:()=>`<h2 id="shT">${ongoing(year)}</h2>`,story(){const L=shown(),s=L.snapshots[snap(L)];return`<h2 id="shT">${esc(s.title)}</h2><p class="dim">${s.label}</p>`},faction(s){const[a,b]=spanOf(s),ys=d3.range(a,b+1),n=ys.map(y=>{const l=linksIn(s,y),f=l.filter(foe).length;return[l.length-f,f]}),t=Math.max(1,d3.max(n,q=>q[0])),u=Math.max(1,d3.max(n,q=>q[1]));
  return`<h2 id="shT">${esc(S[s].name)}</h2><div class="time"><svg viewBox="0 ${-t} ${ys.length} ${t+u}" preserveAspectRatio="none" aria-hidden="true">${n.map(([p,q],i)=>`${p?`<rect class="ally" x="${i+.08}" y="${-p}" width=".84" height="${p}"/>`:''}${q?`<rect class="foe" x="${i+.08}" y="0" width=".84" height="${q}"/>`:''}`).join('')}</svg><input type="range" id="when2" min="${a}" max="${b}" step="1" aria-label="Year for ${esc(S[s].name)}"><div><span>${a}</span><output></output><span>${b}</span></div></div>`}};
// Marks the open event on that timeline
let settle=0;
const nameAt=i=>`${many(i+1)} of ${many(line2.all.length)}`,atReel=i=>{if(Math.round(reel.scrollLeft/REEL)!==i)reel.scrollLeft=i*REEL};
function along(){const r=$('along'),l=line2.all,n=l.length,e=open.kind==='event'?EV[open.id]:null;
  // With a conflict open no event is chosen: the timeline then rests at the year of the map
  const mid=Math.max(line2.a,Math.min(line2.b,dayNo(`${year}-07-01`))),first=l.findIndex(q=>yr(q.from)===year),i=line2.rest=e?l.indexOf(e):first>=0?first:Math.max(0,nearest(mid)),t=!n?String(year):e?n>1?nameAt(i):'Only event listed':`${many(n)} event${n===1?'':'s'}`,said=e?`${e.name}, ${when(e)}, ${i+1} of ${n}`:t;
  if(r){r.value=n?dayNo(l[i].from):mid;r.disabled=!!e&&n<2;r.nextElementSibling.children[1].textContent=t;r.setAttribute('aria-valuetext',said)}
  reel.querySelector('.on')?.classList.remove('on');reel.classList.toggle('idle',!e);if(e)reel.children[i].classList.add('on');reel.setAttribute('aria-valuenow',i+1);reel.setAttribute('aria-valuetext',said);if(n)atReel(i)}
// Goes to another event of the same timeline. The text follows at once, the map when the reel comes to rest
function turnTo(i){const e=line2.all[Math.max(0,Math.min(line2.all.length-1,i))];if(!e)return;clearTimeout(settle);settle=setTimeout(()=>{if(open?.kind==='event'&&open.id===e.id){visit(e,true);slide()}},260);if(open.kind!=='event')show('event',e.id,'into');else if(open.id!==e.id)show('event',e.id,'turn')}
const nearest=d=>d3.minIndex(line2.all,e=>Math.abs(dayNo(e.from)-d));
function slide(){if(open.kind==='event'||open.kind==='conflict'){if(line2)along();return head()}const r=$('when2');if(!r)return;r.value=year;r.disabled=r.min===r.max;const l=linksIn(open.id,year),f=l.filter(foe).length;r.nextElementSibling.children[1].innerHTML=`<b>${year}</b> <span class="ally">${l.length-f} allied</span> <span class="foe">${f} opposed</span>`;r.setAttribute('aria-valuetext',`${year}: ${l.length-f} allied, ${f} opposed`)}
// ---- Panels of a detail map
const DOWN=new Set(['town','post','move','story']);
const dRow=(k,i,o,small)=>`<button class="row" data-m="${k}" data-i="${i}">${icon(o.type,o.cs,30,'class="mi"')}<span>${esc(o.name)}<span>${esc(small)}</span></span>${GO}</button>`;
const when=e=>{if(e.said)return e.said;const d=s=>e.about?new Date(s+'T12:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}):day(s),a=d(e.from),b=d(e.to);return a===b?a:`${a} to ${b}`};
const markRow=(L,o)=>{if(o.kind==='event')return dRow('event',o.id,{...o,cs:o.cs??=fills(o)},when(o));if(o.kind==='conflict')return cRow(A.conflicts.find(c=>c.id===o.id));const s=L.snapshots[snap(L)];return dRow(o.kind,o.id,o,S[s.deployments[o.id].side].short??S[s.deployments[o.id].side].name)};
const many=n=>n.toLocaleString('en-GB');
// Who holds how many towns on a date, most first
const tally=(L,s)=>d3.rollups(L.feats.map((_,i)=>L.at(i,s)),l=>[l[0],l.length],r=>r[1]).sort((a,b)=>b[1][1]-a[1][1]);
const holderRow=(L,[,[r,n]])=>`<button class="row" ${S[r[1]].group?'disabled':`data-s="${r[1]}"`}>${swatch(r,L.country)}<span>${esc(r[1]==='none'?'Contested or mixed':S[r[1]].name)}<span>${many(n)} of ${many(L.feats.length)} towns</span></span>${S[r[1]].group?'':GO}</button>`;
const KM=6371,DVIEW={
  town(i){const L=shown(),s=snap(L),f=L.feats[i],r=L.at(i,s),runs=[],me=d3.geoCentroid(f);
    L.snapshots.forEach((q,n)=>{const h=L.at(i,n),l=runs.at(-1);l&&l.r[1]===h[1]?l.b=n:runs.push({r:h,a:n,b:n})});
    const by=marks(L).filter(m=>m.kind==='event').map(m=>[m,d3.geoDistance(me,m.at)*KM]).filter(m=>m[1]<15).sort((a,b)=>a[1]-b[1]).slice(0,3);
    return`<h2 id="shT">${esc(f.properties.n)}</h2>${levels('town')}<p><b>${L.snapshots[s].label}: ${esc(r[1]==='none'?'Contested or mixed':S[r[1]].name)}</b></p><p class="dim">${esc(f.properties.d)} district. ${esc(L.snapshots[s].confidence)}.</p>${S[r[1]].about?`<p>${esc(S[r[1]].about)}</p>`:''}<h3>Who held it over time</h3>${runs.map(q=>`<button class="row" data-n="${q.a}">${swatch(q.r,L.country,yr(L.snapshots[q.a].date))}<span>${esc(q.r[1]==='none'?'Contested or mixed':S[q.r[1]].name)}<span>${L.snapshots[q.a].label}${q.b>q.a?' to '+L.snapshots[q.b].label:''}</span></span>${GO}</button>`).join('')}${by.length?`<h3>Fighting nearby</h3>${by.map(([m])=>markRow(L,m)).join('')}`:''}`},
  post(i){const L=shown(),s=L.snapshots[snap(L)],b=s.deployments[i];return`<h2 id="shT">${esc(b.name)}</h2><p class="dim">${s.label}</p>${sidesOf([b.side],tint(L,b))}<p>${esc(b.detail)}.</p>`},
  move(i){const L=shown(),s=L.snapshots[snap(L)],m=s.movements[i];return`<h2 id="shT">${esc(m.name)}</h2><p class="dim">${esc(L.movements[m.type].name)}</p>${sidesOf([m.side],tint(L,m))}<p>${esc(m.detail)}</p>`},
  story(){const L=shown(),s=L.snapshots[snap(L)];return`<p>${esc(s.summary)}</p><h3>What happened</h3><ul>${s.events.map(e=>`<li><b>${esc(e.when)}:</b> ${esc(e.text)}</li>`).join('')}</ul>${s.battles.length?`<h3>Fighting</h3>${marks(L).filter(m=>m.kind==='event').map(m=>markRow(L,m)).join('')}`:''}<h3>Who held what</h3>${tally(L,snap(L)).map(t=>holderRow(L,t)).join('')}<h3>How sure is this?</h3><p class="dim"><b>${esc(s.confidence)}.</b> ${esc(s.basis)}</p><details><summary>Method and sources${GO}</summary><p class="dim">${esc(L.method)}</p><ul class="dim">${L.sources.map(([n,u])=>`<li><a href="${esc(u)}">${esc(n)}</a></li>`).join('')}</ul></details>`}
};
const sidesOf=(who,cs,victims)=>who.length?`<div class="sides">${who.map((s,i)=>{const n=`${cs?`<i style="background:${cs[i]}"></i>`:flagIcon(s)}${victims?'Victims: ':''}${esc(cs?S[s].name:S[s].short??S[s].name)}`;return S[s].group?`<span>${n}</span>`:`<button data-s="${s}">${n}${GO}</button>`}).join('')}</div>`:'';
// The battles of a conflict by date, the best known first in view
const LIST=new Set(['year','story']),ongoing=y=>{const n=active(y).length;return n?`${n} ongoing conflict${n>1?'s':''}`:'No ongoing conflict'};
const conflictOf=id=>A.conflicts.find(c=>c.id===id),spot0=e=>/^Fighting( at |$)/.test(e.name),byDate=(a,b)=>a.from<b.from?-1:a.from>b.from?1:a.id-b.id,lines={};
// The battles and other events of a conflict in order of date. Places known only from counted deaths are left out
const lineOf=c=>lines[c]??=EV.filter(e=>e.of.includes(c)&&!spot0(e)).sort(byDate);
function battlesOf(c){fetchEvents();if(!EV)return'';const l=EV.filter(e=>e.of.includes(c.id)),named=lineOf(c.id),now=named.filter(e=>yr(e.from)<=year&&yr(e.to)>=year),top=[...now.length?now:named].sort((a,b)=>b.w-a.w).slice(0,8).sort((a,b)=>a.from<b.from?-1:1),row=e=>markRow(null,e),rest=named.length-top.length;
  if(!l.length)return'';const more=l.length-named.length;
  return`<h3>Battles and attacks${now.length&&now.length<named.length?` in ${year}`:''}</h3>${top.map(row).join('')}${rest>0?`<details class="all" data-all="${c.id}"><summary>All ${many(named.length)} by date${GO}</summary></details>`:''}${more?`<p class="dim">${top.length?`Zoom in to see ${many(more)} more places`:`Zoom in to see ${many(more)} places`} with deaths in fighting, year by year.</p>`:''}`}
// The year of an event, and on a detail map the first date that shows it
const visit=(e,start)=>{if(start||year<yr(e.from)||year>yr(e.to)){const y=yr(e.from),d=DET[foc()?.k],i=d&&dates(d,y).find(i=>d.stops[i][0]>=e.from.slice(0,7));go(y,false,i==null?null:{id:d.id,i})}fly(e.at,Math.max(T.k,9))};
const openEvent=i=>{leave();visit(EV[i]);show('event',i)};
const unfold=d=>{if(d.dataset.all&&d.children.length<2)d.insertAdjacentHTML('beforeend',lineOf(d.dataset.all).map(q=>markRow(null,q)).join(''))};
$('shBody').addEventListener('toggle',e=>{if(e.target.open)unfold(e.target)},true);
const VIEW={...DVIEW,
  list(ms){const L=shown();return`<h2 id="shT">${ms.length} ${ms.every(m=>m.kind==='conflict')?'conflicts':'things'} here</h2>${ms.map(m=>markRow(L,m)).join('')}`},
  country(c){const L=shown();if(L?.country===c)return`<h2 id="shT">${esc(A.countries[c])}</h2>${levels('country')}<h3>Who held it: ${L.snapshots[snap(L)].label}</h3>${tally(L,snap(L)).map(t=>holderRow(L,t)).join('')}`;
    const all=PICK.country(c),m=d3.groups(all,i=>at(i,year).slice(1,3).join());
    return`<h2 id="shT">${esc(A.countries[c])}</h2>${levels('country')}<h3>Who held it in ${year}</h3>${m.sort((a,b)=>b[1].length-a[1].length).map(([,l])=>{const r=at(l[0],year);return`<div class="row">${swatch(r,c)}<span>${esc(holds(r,c))}<span>${some(l,all.length)}</span></span></div>`}).join('')}${groups(c)}${fights(active(year).filter(q=>geoms[cellOf(q)]?.properties.c===c))}`},
  faction(s){const L=shown(),n=L?L.feats.filter((_,i)=>heldBy(i)===s).length:0,m=d3.groups(PICK.faction(s),i=>geoms[i].properties.c);
    return`${levels('faction')}${S[s].about?`<p class="dim">${esc(S[s].about)}</p>`:''}${n?`<p><b>${L.snapshots[snap(L)].label}:</b> holds ${many(n)} of ${many(L.feats.length)} towns in ${esc(A.countries[L.country])}</p>`:''}${tied(s)}${m.length?'':'<!--'}<h3>Land held in ${year}</h3>${m.sort((a,b)=>b[1].length-a[1].length).map(([c,l])=>{const k=[...new Set(l.map(i=>at(i,year)[2]))];return`<div class="row">${swatch(at(l[0],year),c)}<span>${esc(A.countries[c])}<span>${some(l,PICK.country(c).length)}${k.length===1&&k[0]==='protectorate'?', protectorate':k.length===1&&k[0]==='contested'?', contested':k.includes('contested')?', partly contested':''}</span></span></div>`}).join('')}${m.length?'':'-->'}${fights(active(year).filter(c=>[...c.between??[],...c.victims??[],...c.parties??[]].includes(s)))}${pastLinks(s)}`},
  year(){const cs=active(year);return`${cs.length?cs.map(cRow).join(''):'<p class="dim">No conflict is listed for this year.</p>'}${METHOD()}`},
  area(i){const g=geoms[i],c=g.properties.c,r=at(i,year),rec=A.control[r[3]],runs=[];
    for(const q of A.runs[i]){const l=runs.at(-1);if(l&&String(l.slice(1,3))===String(q.slice(1,3)))continue;runs.push(q)}
    return`<h2 id="shT">${esc(regionName(i))}</h2>${levels('area')}<p><b>${year}: ${esc(holds(r,c))}</b></p>${rec?`${rec.note?`<p>${esc(rec.note)}.</p>`:''}<p class="dim">${checked(rec.confidence)}. ${rec.zone?sources('zones',rec.source,rec.source,rec):sources('control',[rec.area,rec.state,rec.from].join('|'),rec.source)}</p>`:''}${split(i)}<h3>Who held it over time</h3>${runs.map((q,n)=>`<button class="row" data-y="${q[0]}">${swatch(q,c,q[0])}<span>${esc(holds(q,c))}<span>${span(q[0],runs[n+1]?runs[n+1][0]-1:null)}</span></span>${GO}</button>`).join('')}`},
  event(id){if(!EV){fetchEvents();return'<h2 id="shT">Loading</h2>'}const e=EV[id],f=MORE[e.part],d=f?.[id],who=e.victims??e.between??[],p=d?.names;e.cs??=fills(e);
    if(!f)load(`${DIR}battles/${e.part}.json`).then(m=>{MORE[e.part]=m;if(open?.kind==='event'&&open.id===id)show('event',id,true)}).catch(()=>{});
    const n=(a,b,w)=>a===b?many(a):`${many(a)} ${w} ${many(b)}`,line=(t,v)=>v?`<p><b>${t}</b> ${esc(v)}</p>`:'',toll=t=>`the Uppsala Conflict Data Program counts about ${t}`,mid=sidesOf(who,e.cs,!!e.victims)+timeline(conflictOf(open.via)),more=e.of.filter(o=>o!==open.via);
    return`<h2 id="shT">${esc(e.name)}</h2><p class="dim">${p?`${e.from===e.to?day(e.from):`${day(e.from)} to ${day(e.to)}`}`:when(e)}${d?.place?`. ${esc(d.place)}`:''}</p>${!d?'<p class="dim">Loading</p>':p?`
      <p>${p[1]==='Civilians'?`Attacks on civilians by ${esc(p[0])}`:`${esc(p[0])} against ${esc(p[1])}`}. ${toll(`${many(d.best)} death${d.best===1?'':'s'} in ${n(d.n,d.n,'')} event${d.n===1?'':'s'} here in ${d.year}`).replace('the Upp','The Upp')}${d.low<d.high?`, with estimates from ${many(d.low)} to ${many(d.high)}`:''}.${d.civ?` ${many(d.civ)} of them ${d.civ===1?'was a civilian':'were civilians'}.`:''}</p>${mid}
      <p class="dim">Counted within about 25 km. <span class="src">Source: <a href="https://ucdp.uu.se/downloads/">UCDP Georeferenced Event Dataset 25.1</a>, based on ${many(Math.max(d.reports,d.n))} report${Math.max(d.reports,d.n)===1?'':'s'}</span></p>`:`
      ${d.brief?`<p><b>${esc(d.brief)}</b></p>`:''}${d.text?`<p>${esc(d.text)}</p>`:''}${mid}${line('Outcome:',d.result)}${d.a||d.b?`<h3>Sides and losses</h3>${[[d.a,d.lost_a],[d.b,d.lost_b]].filter(q=>q[0]).map(([a,l])=>`<p>${esc(a)}${l?`<br><span class="dim">Losses: ${esc(l)}</span>`:''}</p>`).join('')}`:''}${line('Done by:',d.by)}${line('Target:',d.target)}${line(d.a?'Civilians and others:':'Losses:',d.losses)}
      ${d.toll?.[year]?`<p>In ${year} ${toll(`${many(d.toll[year][0])} deaths`)} in fighting around here${d.toll[year][1]?`, ${many(d.toll[year][1])} of them civilians`:''}.</p>`:''}
      <p class="dim">${e.rough?'The place on the map is approximate. ':''}${e.about?'The exact day is uncertain. ':''}<span class="src">Sources: ${[...d.works.map(([by,t,y,u])=>{const s=esc(by)+(y?` ${y}`:'');return u?`<a href="${esc(u)}" title="${esc(t)}">${s}</a>`:`<cite title="${esc(t)}">${s}</cite>`}),...(d.toll||d.ucdp?['<a href="https://ucdp.uu.se/downloads/">UCDP</a>']:[]),`<a href="${wiki(d.article)}">Wikipedia: ${esc(d.article)}</a>`].join('; ')}${d.cited>d.works.length?`, which cites ${many(d.cited)} works in all`:''}</span></p>`}
${d?'':mid}${more.length?`<h3>Also part of</h3>${more.map(o=>cRow(conflictOf(o))).join('')}`:''}`},
  conflict(id){const c=conflictOf(id),who=c.victims??c.between??c.parties??[],cs=c.parties?null:fills(c); // more than two sides would share colours, so they show their flags
    return`<h2 id="shT">${esc(c.name)}</h2><p class="dim">${c.from===c.to?day(c.from):`${day(c.from)} to ${c.to?day(c.to):'now'}`}</p><p>${esc(c.summary)}</p><p><b>${esc(c.sides)}</b></p>${sidesOf(who,cs,!!c.victims)}${timeline(c)}${whatChanged(c)}${c.detail?`<button class="go2" data-z="${esc(c.detail)}">Zoom in to the detailed map</button>`:''}<p class="dim">${c.confidence==='high'?'Dates checked':c.confidence?'Dates checked, but the exact days are uncertain':'Dates not checked yet'}. ${sources('conflicts',c.id,c.source)}</p>${c.note?`<p class="dim">${esc(c.note)}</p>`:''}${battlesOf(c)}`}
};
// The cells that belong to what the panel is about
const PICK={area:i=>province(i).filter(j=>at(j,year)[1]===at(i,year)[1]),country:c=>geoms.filter(g=>g.properties.c===c).map(g=>g.i),faction:s=>{const L=shown();return geoms.filter(g=>at(g.i,year)[1]===s&&g.properties.c!==L?.country).map(g=>g.i)}};
// The same on a detail map
const DPICK={town:i=>[i],country:c=>shown()?.country===c?'all':null,faction:s=>{const L=shown();return L?d3.range(L.feats.length).filter(i=>heldBy(i)===s):null}};
// how: nothing for a new step on the route, true to draw the same panel again, 'turn' for the next event of a timeline, 'into' for the first one, or a step to return to
function show(kind,id,how){
  const s=$('sheet'),b=$('shBody'),h=$('shHead'),quiet0=!!how?.quiet,keep=how===true,back=how?.kind&&how,fresh=!how||how==='into'||how==='rise',from=!fresh?null:left===undefined?open&&here():left,held2=keep?folds():back?.folds,held=document.activeElement?.id==='along',top=keep||held&&how==='turn'?b.scrollTop:back?back.top:0;
  const same=from?.kind===kind&&from.id===id,dir=s.hidden||keep||how==='turn'||same?0:back?back.dir:from?1:0,was=dir&&ghost('bare'),closed0=s.hidden;
  if(!keep&&how!=='turn'&&how!=='into'&&!back?.quiet)tucked=false;
  fetchEvents();if(fresh)record(from,kind,id);
  const of=kind==='event'&&EV?.[id].of,via=of&&[back?.via,!fresh&&open?.via,from?.kind==='conflict'&&from.id,from?.via,EV[id].c].find(c=>of.includes(c));
  open={kind,id,via};dsel=DPICK[kind]?.(id)??null;sel=dsel==='all'?null:PICK[kind]?.(id)??null;
  if(EV&&(kind==='event'||kind==='conflict'))setLine(conflictOf(kind==='event'?via:id),kind==='event'?EV[id]:null);
  const key=kind+id;if(h.dataset.id!==key||!keep||LIST.has(kind)){h.innerHTML=HEAD[kind]?.(id)??'';h.dataset.id=key}
  s.classList.toggle('headed',!!h.innerHTML);b.innerHTML=VIEW[kind](id);s.classList.toggle('timed',lined());held2?.forEach(i=>{const d=b.querySelectorAll('details')[i];if(d){unfold(d);d.open=true}});
  const prior=pos>1?trail[pos-1]:null;$('back').hidden=!prior;s.classList.toggle('routed',!!prior);if(prior){$('back').lastElementChild.textContent=prior.name;$('back').setAttribute('aria-label',`Back to ${prior.name}`)}
  s.hidden=tucked;slide();head();b.scrollTop=tuckTop=top;if(!tucked)if(!how||back||how==='rise')s.focus({preventScroll:true});else if(held)$('along')?.focus({preventScroll:true});ties();later();
  if(was)sweep(was,dir);else if(closed0&&!tucked&&how!=='rise')up();if(lesson&&!keep)opened(kind,quiet0);
}
const list=ms=>show('list',ms),folds=()=>[...$('shBody').querySelectorAll('details')].flatMap((d,i)=>d.open?[i]:[]);
function shut(){const g=ghost(),list=open&&LIST.has(open.kind);$('sheet').hidden=true;tucked=false;open=sel=dsel=null;clearTimeout(settle);head();ties();later();drop(g,list)}

// ---- How panels come and go. The list of conflicts is a drawer: the words above the year rise and become its heading, and the rows
// slide out under them. A panel opened from another comes in from the right and goes back that way. Copies of the old one do the leaving
const EASE='cubic-bezier(.2,.8,.25,1)',plain=()=>calm.matches||document.hidden;
function ghost(more){document.querySelectorAll('.ghost').forEach(g=>g.remove());const s=$('sheet');if(plain()||s.hidden)return null;
  const g=s.cloneNode(false),top=$('shBody').scrollTop;g.className+=` ghost ${more??''}`;g.inert=true;g.append($('shHead').cloneNode(true),$('shClip').cloneNode(true));for(const e of[g,...g.querySelectorAll('[id]')])e.removeAttribute('id');for(const a of['role','aria-labelledby','tabindex'])g.removeAttribute(a);g.setAttribute('aria-hidden',true);
  s.after(g);g.querySelector('.pbody').scrollTop=top;return g}
const gone=(g,a)=>{a.onfinish=a.oncancel=()=>g.remove()};
function up(){if(!plain())$('sheet').animate([{opacity:0,transform:'translateY(24px)'},{}],{duration:280,easing:EASE})}
function sweep(g,dir){const d=W<760?W:130,o={duration:320,easing:EASE};for(const e of[$('shHead'),$('shClip')])e.animate([{transform:`translateX(${dir*d}px)`,opacity:0},{}],o);let a;for(const e of g.children)a=e.animate([{},{transform:`translateX(${-dir*d}px)`,opacity:0}],{...o,fill:'forwards'});gone(g,a)}
// Where the words above the year are, seen from a heading
const between=(h,r)=>{const t=document.createRange();t.selectNodeContents(h);const q=t.getBoundingClientRect(),k=r.height&&14/19;return{transformOrigin:`${q.left-h.getBoundingClientRect().left}px 0`,transform:`translate(${r.left-q.left}px,${r.top-q.top}px) scale(${k})`}};
const under=()=>`translateY(${W<760?'':'-'}100%)`;
function rise(r){if(plain())return;const h=$('shT'),o={duration:460,easing:EASE},f=between(h,r);h.style.transformOrigin=f.transformOrigin;h.animate([{transform:f.transform,color:'#c4c4c1'},{}],o);$('shBody').animate([{transform:under(),opacity:0},{}],o);$('sheet').animate({opacity:[0,1]},{duration:300,pseudoElement:'::before'})}
function drop(g,list){if(!g)return;const o={duration:list?360:260,easing:list?EASE:'ease-in',fill:'forwards'},h=g.querySelector('h2');
  if(list&&h&&$('what').offsetWidth){const f=between(h,$('what').getBoundingClientRect());h.style.transformOrigin=f.transformOrigin;h.animate([{},{transform:f.transform,color:'#c4c4c1'}],o);$('what').animate([{opacity:0},{opacity:0,offset:.85},{opacity:1}],{duration:380});g.animate({opacity:[1,0]},{...o,pseudoElement:'::before'});gone(g,g.querySelector('.pbody').animate([{},{transform:under(),opacity:0}],o))}
  else gone(g,g.animate([{},W<760?{transform:'translateY(100%)',opacity:0}:{transform:'translateX(-110%)',opacity:0}],o))}
// Hides the panel of a conflict or an event and keeps the conflict in focus, with its events in the bar
function tuck(){tuckTop=$('shBody').scrollTop;const g=ghost();$('sheet').hidden=tucked=true;head();ties();later();drop(g);if(lesson?.n>=5)teach(TOUR.findIndex(q=>q.id==='watch'))}
function reveal(){tucked=false;$('sheet').hidden=false;$('shBody').scrollTop=tuckTop;head();ties();later();up();$('sheet').focus({preventScroll:true})}
// The arrow of a panel, and pulling it down. From a panel opened along the way it returns to the conflict in focus, else it closes
let folding=false;
function fold(){if(!open||tucked)return;if(watched()){tuck();return $('date').focus({preventScroll:true})}
  const n=trail.slice(0,pos).findLastIndex(v=>v&&(v.kind==='conflict'||v.kind==='event'));if(n<1)return hide();
  const g=ghost();$('sheet').hidden=true;drop(g);folding=true;if(own&&!closing)history.go(n-pos);else goTo(n)}
let pull=null;const sheet0=$('sheet');
sheet0.addEventListener('touchstart',e=>{const t=e.touches[0];pull=e.touches.length>1||W>=760||e.target.closest('input')||($('shBody').contains(e.target)&&$('shBody').scrollTop>0)?null:{x:t.clientX,y:t.clientY,at:e.timeStamp,d:0}},{passive:true});
sheet0.addEventListener('touchmove',e=>{if(!pull)return;const t=e.touches[0],x=t.clientX-pull.x,y=t.clientY-pull.y;if(!pull.on&&(y<0||Math.abs(x)>y)){if(Math.hypot(x,y)>5)pull=null;return}if(e.cancelable)e.preventDefault();pull.d=Math.max(0,y);pull.on||=y>6;if(pull.on)sheet0.style.transform=`translateY(${pull.d}px)`},{passive:false});
const let0=e=>{const p=pull;pull=null;if(!p?.on)return;if(e.type==='touchend'&&(p.d>80||p.d>24&&p.d/(e.timeStamp-p.at)>.5))fold();else if(!plain())sheet0.animate([{transform:`translateY(${p.d}px)`},{transform:'none'}],{duration:200,easing:EASE});sheet0.style.transform=''};
sheet0.addEventListener('touchend',let0);sheet0.addEventListener('touchcancel',let0);

// ---- The route: every panel on the way here, with its year, its place on the map and how far it was scrolled.
// The browser's own Back follows it too, so on a phone the usual gesture goes back one panel
const trail=[];let pos=0,left,own=self===top,closing=0,owed=false; // trail[1] is the first panel, trail[pos] the open one. left: the panel that is about to be left
const here=()=>({...open,year,sub,spot,town,center:proj.invert((goal??T).invert([W/2,H/2])),k:(goal??T).k,top:tucked?tuckTop:$('shBody').scrollTop,folds:folds(),name:open.kind==='year'?`Ongoing conflicts - ${year}`:$('shT').textContent});
// Called before the map or the year moves for a new panel
function leave(){if(left!==undefined)return;left=open?here():null;open=null;queueMicrotask(()=>{left=undefined})}
const mark0=(n=pos)=>{if(own)try{history.replaceState({n},'')}catch{own=false}},push=()=>{if(!own)return;if(closing)owed=true;else try{history.pushState({n:pos},'')}catch{own=false}};
function record(from,kind,id){if(from){trail[pos]=from;if(from.kind===kind&&from.id===id)return}else pos=0;trail.length=++pos;push()}
function goTo(n){
  const quiet=folding,dir=n<pos?-1:1;folding=false;if(n===pos)return address();const v=trail[n];if(open&&pos)trail[pos]=here();
  if(!v){pos=0;trail.length=0;if(open)shut();return address()}
  pos=n;open=null;spot=v.spot;town=v.town;const p=proj(v.center),t=d3.zoomIdentity.translate(W/2,H/2).scale(v.k).translate(-p[0],-p[1]);
  if(DOWN.has(v.kind))svg.interrupt().call(zoom.transform,t);go(v.year,false,v.sub);if(quiet)tucked=true;else if(!DOWN.has(v.kind))moveTo(t,450);
  if(DOWN.has(v.kind)&&!shown())return goTo(0);show(v.kind,v.id,{...v,dir,quiet});address()}
const goBack=()=>{if(own&&!closing)history.back();else goTo(pos-1)};
function closed(){clearTimeout(closing);closing=0;if(owed){owed=false;push()}else mark0(0);address()}
function hide(){shut();const n=pos;pos=0;trail.length=0;if(own&&n&&!closing){closing=setTimeout(closed,800);history.go(-n)}owed=false}
addEventListener('popstate',e=>{if(closing)return closed();if(e.state?.n!=null)goTo(e.state.n)});
mark0(0);$('back').onclick=goBack;
$('x').onclick=fold;
$('date').onclick=()=>{if(tucked)return reveal();if(watched()||open&&LIST.has(open.kind))return fold();const r=$('what').getBoundingClientRect(),first=$('sheet').hidden;show(shown()?'story':'year',undefined,first?'rise':undefined);if(first)rise(r)};
$('watchGo').onclick=()=>{reveal();did('watch')};$('watchX').onclick=()=>{hide();did('watch')};
// Back to today: nothing open, nothing in focus, the whole map
$('home').onclick=()=>{if(lesson)endLesson();hide();spot=town=null;go(Y1);moveTo(d3.zoomIdentity,700)};
$('shHead').oninput=e=>go(+e.target.value);
// While the timeline of a panel is dragged only the bar follows. The event opens on release, because its panel takes the place of this one
$('shBody').oninput=e=>{if(e.target.id!=='along')return;if(!line2.all.length)return go(new Date(e.target.value*864e5).getUTCFullYear());const i=line2.rest=nearest(+e.target.value);e.target.nextElementSibling.children[1].textContent=line2.all[i].name;atReel(i)};
$('shBody').onchange=e=>{if(e.target.id!=='along'||!line2.all.length)return;const i=nearest(+e.target.value);e.target.blur();turnTo(i);slide()};
const hop=e=>{const n=KEYS[e.key]??{Home:-1e9,End:1e9}[e.key];if(!n||!lined())return;e.preventDefault();e.stopPropagation();Math.abs(n)===1?step(n):turnTo(line2.rest+n)};
$('shBody').addEventListener('keydown',e=>{if(e.target.id==='along')hop(e)});reel.addEventListener('keydown',hop);
reel.addEventListener('scroll',()=>{if(!lined())return;const i=Math.round(reel.scrollLeft/REEL);if(line2.all[i]&&i!==line2.rest)turnTo(i)},{passive:true});
reel.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();const n=performance.now();if(n-(reel.last??0)>90){reel.last=n;step(Math.sign(e.deltaY))}}},{passive:false});
draggable(reel,x=>turnTo(Math.floor((reel.scrollLeft+x+REEL/2)/REEL)));reel.onclick=e=>{const b=e.target.closest('[data-r]');if(b)turnTo(+b.dataset.r)};
$('shHead').onclick=$('shBody').onclick=e=>{const b=e.target.closest('button[data-k],button[data-s],button[data-c],button[data-z],button.row');if(!b)return;if(b.dataset.s)return openFaction(b.dataset.s);if(b.dataset.z)return goDetail(b.dataset.z);if(b.dataset.m==='event')return openEvent(+b.dataset.i);if(b.dataset.m){leave();const L=shown(),i=+b.dataset.i,s=L.snapshots[snap(L)];fly(s.deployments[i].at,Math.max(T.k,2.5*W/L.W));return show(b.dataset.m,i)}
  if(b.dataset.n){const d=DET[shown().k],i=+b.dataset.n;return go(yr(d.stops[i][0]),false,{id:d.id,i})}
  if(b.dataset.k){choose(b.dataset.k==='town'?'area':b.dataset.k,town!=null&&shown()?{town}:{i:spot});$('shBody').querySelector('[data-k][aria-pressed=true]')?.focus()}else if(b.dataset.c){openConflict(b.dataset.c)}else if(b.dataset.y)go(+b.dataset.y)};

// Opens a conflict from anywhere, moving to a year in which it was under way
function openConflict(id){leave();const c=A.conflicts.find(c=>c.id===id),a=yr(c.from),b=c.to?yr(c.to):Y1;if(year<a||year>b)go(a);show('conflict',id);fly(c.at)}
window.atlas={view:()=>{const p=proj.invert(T.invert([W/2,H/2]));return[...p,Math.log(T.k)]},events:()=>SYM.selectAll('g.s').data().filter(o=>o.m.some(m=>m.kind==='event')).length,held:(i,y)=>i<0?null:at(i,y).slice(1,3),detail:()=>{const L=foc();return L?{id:L.id,date:snap(L)<0?null:L.snapshots[snap(L)].date,flowing:!!fade,groups:snap(L)<0?[]:shapes(snap(L),L).groups.map(g=>({state:g.state,towns:g.gs.length,flag:flagOf(g.state,year)??null}))}:null},goDetail,zoomTo:(ll,k)=>svg.call(zoom.transform,d3.zoomIdentity.translate(W/2,H*.4).scale(k).translate(...proj(ll).map(v=>-v))),progress:()=>fade?.pr??null,areas:y=>shapes(y).groups.map(g=>({state:g.state,cells:g.gs,flag:flagOf(g.state,y)??null})),conflicts:A.conflicts,links:linksIn,open:openConflict,openFaction};

// ---- Legend: only what is on the map this year
let leg=false;
function legend(){
  const l=$('legend');l.hidden=!leg;$('shade').classList.toggle('on',leg);if(!leg)return;
  const L=shown(),words=t=>t[0].toUpperCase()+t.replaceAll('-',' ').slice(1);
  if(L){const s=L.snapshots[snap(L)],arrow=t=>{const q=L.movements[t];return`<svg class="mi" viewBox="-17 -17 34 34" width="24" height="24" aria-hidden="true"><path d="M-16 0H4" stroke="${PALE}" stroke-width="${Math.min(6,q.width)}"${q.dash?' stroke-dasharray="6 4"':''}/><g transform="translate(3)"><use href="#head-${q.head}" x="-16" y="-16" width="34" height="32" style="color:${PALE}"/></g></svg>`};
    l.innerHTML=tally(L,snap(L)).map(([,[r]])=>`<div>${esc(r[1]==='none'?'Contested':S[r[1]].short??S[r[1]].name)}${swatch(r,L.country)}</div>`).join('')+'<hr>'+[...new Set([...s.battles,...s.deployments].map(b=>b.type))].map(t=>`<div>${words(t)}${icon(t,[PALE],24)}</div>`).join('')+(s.fronts.length?'<div>Active front<svg class="mi" viewBox="-17 -17 34 34" width="24" height="24" aria-hidden="true"><path d="M-15 0H15" stroke="#ff6a3d" stroke-width="5" stroke-dasharray="8 3.5"/></svg></div>':'')+[...new Set(s.movements.map(m=>m.type))].map(t=>`<div>${esc(L.movements[t].name)}${arrow(t)}</div>`).join('');return}
  const m=new Map();geoms.forEach(g=>{const r=at(g.i,year),c=g.properties.c;if(isOwn(r,c)||(r[1]==='none'&&r[2]!=='contested'))return;const k=(keeps(r,c)?c:'')+r[1]+(r[2]==='contested'?'~':r[2]==='protectorate'?'-':'');m.has(k)||m.set(k,[r,c])});
  const types=[...new Set(active(year).map(c=>c.type))];
  l.innerHTML=[...m].sort((a,b)=>a[0].localeCompare(b[0])).map(([,[r,c]])=>`<div>${keeps(r,c)?`${esc(A.countries[c])}, ${r[2]==='contested'?'partly ':''}held by `:''}${r[1]==='none'?'Contested':esc(S[r[1]].name)+(keeps(r,c)?'':r[2]==='contested'?', contested':r[2]==='protectorate'?', protectorate':'')}${swatch(r,keeps(r,c)?c:'')}</div>`).join('')+(types.length?'<hr>'+types.map(t=>`<div>${words(t)}${icon(t,[PALE],24)}</div>`).join(''):'');
}
const setLeg=on=>{leg=on;corner();legend()};

// ---- The controls: a tour for a first-time visitor, and again with the button in the corner. The gestures are played on a place on the
// map, which shows what they select, the rest on the button or strip it is about. Doing it oneself leads to the next step
const SEEN='conflict-atlas:controls-seen',fine=matchMedia('(hover:hover) and (pointer:fine)'),tapped=()=>fine.matches?'Click':'Tap';let nextT,watchT;
const TOUR=[
  {id:'area',title:tapped,text:()=>`Select a ${lesson?.o?.town!=null?'town':'region'}`},
  {id:'country',title:()=>`Double ${tapped().toLowerCase()}`,text:()=>'Select the whole country'},
  {id:'faction',title:()=>'Press and hold',text:()=>'Select all land with the same holder'},
  {id:'zoom',move:()=>fine.matches?'wheel':'pinch',title:()=>fine.matches?'Scroll to zoom':'Pinch to zoom',text:()=>'Battles, towns and roads appear as you get closer'},
  {id:'time',move:()=>'swipe',el:'#track',title:()=>'Slide through time',text:()=>'Drag the years left or right, or use the arrows',ready(){if(open)hide()}},
  {id:'conflicts',el:'#date .ic',title:()=>'Ongoing conflicts',text:()=>`${tapped()} the words above the year for the list`,go:()=>$('date').click(),ready(){if(open)hide();if(!active(year).length)go(Y1);if(foc())svg.interrupt().call(zoom.transform,d3.zoomIdentity)}},
  {id:'choose',el:'#shBody button.row[data-c]',title:()=>'Choose a conflict',text:()=>'See what it was about, who fought and what changed',go(){document.querySelector(this.el)?.click()}},
  {id:'events',move:()=>'swipe',el:'#track',title:()=>'Slide through its events',text:()=>'The years make way for the battles of this conflict, in order of date'},
  {id:'hide',el:'#x',title:()=>'Hide the details',text:()=>fine.matches?'Click the arrow to see more of the map':'Tap the arrow or pull the panel down to see the map',go:()=>fold()},
  {id:'watch',el:'#watchGo',title:()=>'Keep watching',text:()=>`The timeline stays on this conflict while you look around. ${tapped()} its name to bring the details back`},
  {id:'today',el:'#home',title:()=>'Back to today',text:()=>`Returns to ${Y1} and the whole map`,go:()=>$('home').click()}];
const seen=()=>{try{return!!localStorage.getItem(SEEN)}catch{return false}};
function corner(){const on=leg||!!lesson;$('info').setAttribute('aria-expanded',on);$('info').setAttribute('aria-label',leg?'Hide the legend':lesson?'Hide the controls':'Show the controls')}
// What a gesture selects at a place, and what it is called
function select(kind,o){const L=shown(),t=o.town!=null&&L,s=t?heldBy(o.town):at(o.i,year)[1],c=t?L.country:geoms[o.i].properties.c;if(kind==='faction'&&S[s].group)kind='area';
  dsel=t?kind==='area'?[o.town]:DPICK[kind](kind==='country'?c:s):null;sel=t&&kind!=='faction'?null:PICK[kind](kind==='area'?o.i:kind==='country'?c:s);later();
  return kind==='area'?t?L.feats[o.town].properties.n:regionName(o.i):kind==='country'?A.countries[c]:S[s].name}
// A place in view that shows the three apart: large, and where the land of the holder is not the same as the country
function example(){const L=shown(),x0=W<760?46:80,inside=p=>p[0]>x0&&p[0]<W-x0&&p[1]>90&&p[1]<H-190,km={},add=(k,v)=>{km[k]=(km[k]??0)+v};
  for(const g of geoms){const s=at(g.i,year)[1],c=g.properties.c,v=areaOf(g.i);add(c,v);add('/'+s,v);add(c+'/'+s,v)}
  const apart=i=>{const s=at(i,year)[1],c=geoms[i].properties.c;return(km[c]+km['/'+s]-2*km[c+'/'+s])/km[c]>.15?isOwn(at(i,year),c)?2:3:1};
  const good=(l,xy,s,size)=>l.filter(i=>inside(T.apply(xy[i]))&&!S[s(i)].group).map(i=>[i,size(i)]).sort((a,b)=>b[1]-a[1]).map(q=>q[0]);
  if(L){const i=good(d3.range(L.feats.length),L.xy,heldBy,i=>{const b=L.box2[i];return b[1][0]-b[0][0]}).find(i=>d3.geoContains(L.feats[i],proj.invert(L.xy[i])));if(i!=null)return{town:i,xy:proj.invert(L.xy[i])}}
  const i=good(d3.range(geoms.length),M0.xy,i=>at(i,year)[1],i=>areaOf(i)*10**apart(i)).find(i=>d3.geoContains(feats[i],proj.invert(M0.xy[i])));return i==null?null:{i,xy:proj.invert(M0.xy[i])}}
function teach(n=0,again=lesson?.again){clearTimeout(nextT);const q=TOUR[n];if(!q)return endLesson();
  const first=!lesson;if(first){if(open&&!tucked)fold();if(leg)setLeg(false);fetchEvents()}
  let o=null;lesson={n,o:lesson?.o,again,k:T.k};q.ready?.();if(!lesson)return;
  if(n<4){o=lesson.o??example();if(!o){svg.interrupt().call(zoom.transform,d3.zoomIdentity);o=example()}}else if(!open)sel=dsel=null;
  lesson={n,o,again,k:T.k};if(n===3)sel=dsel=null;const name=n<3&&o&&select(q.id,o);later();
  $('teachT').textContent=q.title();$('teachP').textContent=q.text();$('teachE').textContent=name?here1(q.id,name):'';$('teachN').innerHTML=TOUR.map((_,i)=>`<i${i===n?' class="on"':''}></i>`).join('');
  const end=n===TOUR.length-1;$('teachX').textContent=again?'Close':'Skip';$('teachX').style.visibility=end?'hidden':'';$('teachGo').textContent=end?'Done':'Next';$('teachKey').hidden=!again||n>0;
  $('touch').className=q.move?.()??(n<3?q.id:'area');$('teach').classList.remove('well');$('teach').hidden=false;corner();beside();clearInterval(watchT);if(q.el)watchT=setInterval(beside,120);if(first)$('teach').focus({preventScroll:true})}
// Something the tour asked for has been done
function did(id){if(!lesson||TOUR[lesson.n].id!==id||$('teach').classList.contains('well'))return;$('teach').classList.add('well');$('touch').hidden=true;clearTimeout(nextT);nextT=setTimeout(()=>teach(lesson.n+1),id==='time'||id==='events'?1500:1300)}
// A panel opened during the tour: the tour goes on from there, or gives way
function opened(kind,quiet){const at=id=>TOUR.findIndex(q=>q.id===id),n=lesson.n;
  if(quiet){if(n<3&&lesson.o)select(TOUR[n].id,lesson.o)}else if(LIST.has(kind)&&n<=at('choose'))teach(at('choose'));else if(kind==='conflict'&&n<=at('events')){if(n!==at('events'))teach(at('events'))}else if(kind==='event'&&n===at('events'))did('events');else if(n<at('events'))endLesson(true)}
const here1=(kind,name)=>`${kind==='faction'?'Here: held by':'Here:'} ${name}`;
// Keeps the card next to what it is about, and clear of an open panel
function beside(){if(!lesson)return;const q=TOUR[lesson.n],c=$('teach'),t=$('touch'),sh=$('sheet'),w=c.offsetWidth,h=c.offsetHeight,e=q.el&&document.querySelector(q.el),b=e?.getBoundingClientRect(),well=c.classList.contains('well');
  if(q.id==='events'&&EV&&watched()&&!lined()&&!well)return teach(lesson.n+1);
  const p=q.el?b?.width?[b.left+b.width/2,b.top+Math.min(b.height,60)/2]:null:lesson.o&&T.apply(proj(lesson.o.xy)),floor=$('date').offsetTop+$('bar').offsetTop,low=floor-8-h,on=p&&p[0]>0&&p[0]<W&&p[1]>0&&p[1]<(q.el?H:floor);
  t.hidden=!on||well;if(on)t.style.transform=`translate(${p[0]}px,${p[1]}px)`;
  let x=on?Math.max(12,Math.min(W-12-w,p[0]-w/2)):(W-w)/2,y,up=false,loose=!on;
  if(!sh.hidden&&W<760){y=Math.max(8,sh.offsetTop-14-h);up=on&&p[1]-y-h<70;loose=!up}
  else if(!sh.hidden&&sh.contains(e)){x=sh.offsetLeft+sh.offsetWidth+18;y=Math.max(8,Math.min(low,(p?.[1]??0)-h/2));loose=true}
  else if(e&&$('bar').contains(e)){y=low;up=on;loose=!on}
  else{up=on&&p[1]+44>low&&p[1]-44-h>8;loose=!on||(!up&&p[1]+44>low);y=loose?low:up?p[1]-44-h:p[1]+44}
  c.classList.toggle('above',!!up);c.classList.toggle('loose',loose);c.style.left=`${x}px`;c.style.top=`${y}px`;if(on)c.style.setProperty('--ax',`${Math.max(20,Math.min(w-20,p[0]-x))}px`)}
// A gesture made while the controls are shown selects, but opens nothing
function tried(kind,o){const name=select(kind,o);$('teachE').textContent=here1(kind,name);$('touch').hidden=true;did(kind)}
function endLesson(opening){if(!lesson)return;clearTimeout(nextT);clearInterval(watchT);const inside=$('teach').contains(document.activeElement);lesson=null;$('teach').hidden=$('touch').hidden=true;try{localStorage.setItem(SEEN,1)}catch{}corner();if(opening)return;if(!open||tucked)sel=dsel=null;later();if(inside)$('info').focus({preventScroll:true})}
$('info').onclick=()=>leg?setLeg(false):lesson?endLesson():teach(0,true);
$('teachX').onclick=()=>endLesson();$('teachGo').onclick=()=>{const q=TOUR[lesson.n];if(q.go)q.go();else teach(lesson.n+1)};$('teachKey').onclick=()=>{endLesson();setLeg(true)};
if(!seen())setTimeout(()=>{if(!open&&!lesson&&!leg)teach()},900);

head();size();requestAnimationFrame(line);if(location.hash&&!+location.hash.slice(1))fromHash();
let sizeT;addEventListener('resize',()=>{clearTimeout(sizeT);sizeT=setTimeout(()=>{size();line()},80)});
document.documentElement.dataset.ready='';
})();
