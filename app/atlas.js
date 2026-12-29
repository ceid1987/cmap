// The region map: who controlled each area at the end of a year, and the conflicts under way.
// Everything about a place, side or conflict comes from data/. This file only knows how to draw it.
(async()=>{
const $=i=>document.getElementById(i),calm=matchMedia('(prefers-reduced-motion:reduce)'),esc=s=>String(s??'').replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const GO='<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>',PALE='#c5cdd5',STEP=14,FLAG=.25;
const load=u=>fetch(u).then(r=>{if(!r.ok)throw new Error(u);return u.endsWith('.svg')?r.text():r.json()});
let A,topo;
try{let sym;const all=await load('data/regions.json'),ask=new URLSearchParams(location.search).get('region'),dir=`data/${(all.find(r=>r.id===ask)??all[0]).id}/`;
  [A,topo,sym]=await Promise.all([dir+'atlas.json',dir+'cells.json','kit/symbols.svg'].map(load));document.body.insertAdjacentHTML('afterbegin',sym)}
catch{$('what').textContent='The map did not load. Tap to try again.';$('date').dataset.refresh='';return}
const [Y0,Y1]=A.years,S=A.states,geoms=topo.objects.cells.geometries,feats=topojson.feature(topo,topo.objects.cells).features;
geoms.forEach((g,i)=>{g.i=i});
let year=Math.max(Y0,Math.min(Y1,+location.hash.slice(1)||Y1)),W=0,H=0,DP=1,T=d3.zoomIdentity,base=null,proj,path,sel=null,spot=null,open=null,fade=null;

// ---- Facts by year
const at=(i,y)=>{const l=A.runs[i];let r=l[0];for(const q of l)if(q[0]<=y)r=q;else break;return r}; // [from, state, kind, record]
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

// ---- Shapes, one set per year, kept once built
const sets=new Map(),kept=new Map(),flags={},near=topojson.neighbors(geoms);
function shapes(y){
  let s=sets.get(y);if(s)return s;
  const now=geoms.map(g=>at(g.i,y)),seen=new Set(),groups=[];
  // One group, and so one flag, for each stretch of land with the same holder that hangs together
  for(const g of geoms){if(seen.has(g.i))continue;const who=now[g.i][1],gs=[],todo=[g.i];seen.add(g.i);
    while(todo.length){const i=todo.pop();gs.push(geoms[i]);for(const n of near[i])if(!seen.has(n)&&now[n][1]===who){seen.add(n);todo.push(n)}}
    groups.push({state:who,gs})}
  const P=o=>new Path2D(path(o)||'');
  const kind=g=>{const r=now[g.i];return r[2]==='contested'?'contested':r[2]==='protectorate'?'pale':'full'};
  s={now,groups:groups.map(g=>{g.gs.sort((a,b)=>a.i-b.i);const id=g.state+g.gs.map(q=>q.i+kind(q)[0]).join(),had=kept.get(id);if(had)return had;const m=topojson.merge(topo,g.gs),parts=d3.groups(g.gs,kind).map(([k,l])=>({kind:k,p:P(topojson.merge(topo,l))}));const n={...g,parts,p:P(m),box:path.bounds(m),at:{}};kept.set(id,n);return n}),
    strong:P(topojson.mesh(topo,topo.objects.cells,(a,b)=>a===b||now[a.i][1]!==now[b.i][1]||kind(a)!==kind(b))),
    thin:P(topojson.mesh(topo,topo.objects.cells,(a,b)=>a!==b&&a.properties.c!==b.properties.c&&now[a.i][1]===now[b.i][1]))};
  if(sets.size>40)sets.delete(sets.keys().next().value);sets.set(y,s);return s;
}
function flag(name){
  if(!name)return null;if(name in flags)return flags[name];flags[name]=null;
  const im=new Image();im.onload=()=>{const c=document.createElement('canvas'),r=im.naturalWidth/im.naturalHeight||4/3,x=c.getContext('2d',{willReadFrequently:true});c.width=960;c.height=Math.round(960/r);x.drawImage(im,0,0,c.width,c.height);
    // How telling each part of the flag is: every separate shape counts the same, so a small star weighs as much as a wide stripe
    const n=48,m=Math.max(8,Math.round(n/r)),q=document.createElement('canvas');q.width=n;q.height=m;const z=q.getContext('2d');z.drawImage(c,0,0,n,m);const d=z.getImageData(0,0,n,m).data,key=[],w=[];
    for(let i=0;i<d.length;i+=4)key.push((d[i]>>6)*16+(d[i+1]>>6)*4+(d[i+2]>>6));
    for(let s=0;s<key.length;s++){if(w[s])continue;const l=[s];w[s]=1;for(let j=0;j<l.length;j++){const i=l[j],x=i%n;for(const o of[x>0&&i-1,x<n-1&&i+1,i-n,i+n])if(o!==false&&o>=0&&o<key.length&&!w[o]&&key[o]===key[s]){w[o]=1;l.push(o)}}for(const i of l)w[i]=1/Math.max(l.length,n*m*.02)}
    flags[name]={c,r,n,m,w};later()};im.src=`flags/${name}`;return null;
}
// Lays a flag over a territory so that it covers all of it and as much of the design as possible falls on the land
const probe=document.createElement('canvas'),px=probe.getContext('2d',{willReadFrequently:true});
function place(g,f){
  const[[x0,y0],[x1,y1]]=g.box,w=x1-x0,h=y1-y0,N=44,k=N/Math.max(w,h),pw=Math.max(1,Math.ceil(w*k)),ph=Math.max(1,Math.ceil(h*k));
  probe.width=pw;probe.height=ph;px.setTransform(k,0,0,k,-x0*k,-y0*k);px.fill(g.p);const d=px.getImageData(0,0,pw,ph).data,land=[];
  for(let i=0;i<pw*ph;i++)if(d[i*4+3]>127)land.push([(i%pw+.5)/k,(Math.floor(i/pw)+.5)/k]);
  let best=null,top=-1,stamp=0;const need=Math.max(w,h*f.r),hit=new Uint32Array(f.n*f.m),step=Math.max(1,Math.floor(land.length/420));
  for(const z of[1,1.12,1.25,1.4]){const fw=need*z,fh=fw/f.r,sx=f.n/fw,sy=f.m/fh;
    for(let a=0;a<=6;a++){const ox=(fw-w)*a/6;if(a&&fw-w<1)break;for(let b=0;b<=6;b++){const oy=(fh-h)*b/6;if(b&&fh-h<1)break;stamp++;let v=0;
      for(let q=0;q<land.length;q+=step){const i=Math.min(f.m-1,(land[q][1]+oy)*sy|0)*f.n+Math.min(f.n-1,(land[q][0]+ox)*sx|0);if(hit[i]!==stamp){hit[i]=stamp;v+=f.w[i]}}
      v*=1-(z-1)*.35;v-=.02*(Math.abs(a-3)+Math.abs(b-3))/6*v;if(v>top){top=v;best=[x0-ox,y0-oy,fw,fh]}}}}
  return best;
}
const hatch={};
function stripes(col){return hatch[col]??=(()=>{const c=document.createElement('canvas'),n=14;c.width=c.height=n;const x=c.getContext('2d');x.strokeStyle=col;x.lineWidth=4.5;x.beginPath();for(const o of[-n,0,n]){x.moveTo(o,n);x.lineTo(o+n,0)}x.stroke();return c})()}

// ---- Drawing
const cv=$('cv'),cx=cv.getContext('2d'),svg=d3.select('#svg'),LAB=svg.append('g').attr('class','lab'),SYM=svg.append('g').attr('class','sy'),TIES=svg.append('g').attr('class','ties');
TIES.append('clipPath').attr('id','disc').append('circle').attr('r',13);
function render(c,y){
  const s=shapes(y),k=T.k;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,c.canvas.width,c.canvas.height);
  c.setTransform(DP*k,0,0,DP*k,DP*T.x,DP*T.y);c.lineJoin='round';
  c.fillStyle='#19191b';c.fill(base.around);c.strokeStyle='#3a3a3e';c.lineWidth=.7/k;c.stroke(base.around);
  c.fillStyle='#262629';c.fill(base.land);
  for(const g of s.groups){
    const name=flagOf(g.state,y),f=flag(name);
    for(const q of g.parts){
      if(g.state!=='none'){const soft=q.kind==='pale'?.6:1;
        if(f){const spotted=g.at[name]??=place(g,f);c.save();c.clip(q.p);c.globalAlpha=FLAG*soft;c.drawImage(f.c,...spotted);c.restore()}
        else if(!name){c.globalAlpha=FLAG*1.6*soft;c.fillStyle=colour(g.state,y);c.fill(q.p)}}
      if(q.kind==='contested'){const p=c.createPattern(stripes(g.state==='none'?'#77777c':'#101012'),'repeat');p.setTransform(new DOMMatrix().scale(.62/k));c.globalAlpha=g.state==='none'?.6:.85;c.fillStyle=p;c.fill(q.p)}
      c.globalAlpha=1}}
  if(k>3){c.globalAlpha=Math.min(1,(k-3)/3)*.5;c.strokeStyle='#85858a';c.lineWidth=.5/k;c.stroke(base.cells);c.globalAlpha=1}
  c.fillStyle='#0a0a0b';c.fill(base.lakes);c.strokeStyle='#0f1417';c.lineWidth=1.1/k;c.stroke(base.rivers);
  c.strokeStyle='#ffffff59';c.lineWidth=.8/k;c.stroke(s.thin);
  c.strokeStyle='#fffffff0';c.lineWidth=1.3/k;c.stroke(s.strong);
  if(sel?.length){const p=outline(sel);c.fillStyle='#ffffff24';c.fill(p);c.strokeStyle='#fff';c.lineWidth=3/k;c.stroke(p)}
}
// Changes spread outward from land the new holder already had
const old=document.createElement('canvas'),neu=document.createElement('canvas');let want=0;
const later=()=>{want||=requestAnimationFrame(frame)};
let drawn={};
const outline=l=>{const k=l.join();if(drawn.k!==k||drawn.path!==path)drawn={k,path,p:new Path2D(path(topojson.merge(topo,l.map(i=>geoms[i]))))};return drawn.p};
function frame(ms){
  want=0;if(!base)return;
  if(!fade){render(cx,year);return}
  fade.t0??=ms;const t=(ms-fade.t0)/fade.ms;if(t>=1){fade=null;render(cx,year);return}
  if(!fade.ready||fade.k!==T){for(const c of[old,neu]){c.width=cv.width;c.height=cv.height}render(old.getContext('2d'),fade.from);render(neu.getContext('2d'),year);fade.ready=1;fade.k=T}
  cx.setTransform(1,0,0,1,0,0);cx.globalAlpha=1;cx.clearRect(0,0,cv.width,cv.height);cx.drawImage(old,0,0);
  for(const b of fade.steps){const a=Math.max(0,Math.min(1,(t*1.35-b.at)/.35));if(!a)continue;
    cx.save();cx.setTransform(DP*T.k,0,0,DP*T.k,DP*T.x,DP*T.y);cx.clip(b.p);cx.setTransform(1,0,0,1,0,0);cx.globalAlpha=a;cx.drawImage(neu,0,0);cx.restore()}
  later();
}
let mid;
function spread(from,to){
  const a=shapes(from),b=shapes(to),ch=geoms.filter((g,i)=>String(a.now[i].slice(1,3))!==String(b.now[i].slice(1,3))).map(g=>g.i);if(!ch.length)return null;
  mid??=feats.map(f=>path.centroid(f));const N=8,put=Array.from({length:N},()=>[]);
  const far=new Map(),dist=ch.map(i=>{const s=b.now[i][1];if(!far.has(s))far.set(s,geoms.filter((g,j)=>a.now[j][1]===s).map(g=>mid[g.i]));const src=far.get(s),m=mid[i];return src.length?d3.min(src,q=>Math.hypot(q[0]-m[0],q[1]-m[1])):0}),max=d3.max(dist)||1;
  ch.forEach((i,n)=>put[Math.min(N-1,Math.floor(dist[n]/max*N))].push(geoms[i]));
  return put.flatMap((gs,n)=>gs.length?[{at:n/N,p:new Path2D(path(topojson.merge(topo,gs)))}]:[]);
}

// ---- Icons, filled with the colours of the two sides, of the victims, or of the land
const landAt=(ll,y)=>{const i=feats.findIndex(f=>d3.geoContains(f,ll));if(i<0)return A.palette.white;const s=A.own[geoms[i].properties.c].findLast(o=>o[1]<=y+'-12-31')[0];return colour(s==='none'?at(i,Math.min(y+1,Y1))[1]:s,y)};
const fills=c=>{const y=yr(c.from);return c.fills??=c.victims?c.victims.map(s=>colour(s,y)):c.between?pair(c.between,y):[landAt(c.at,Math.max(y,Y0))]};
const icon=(t,cs,z=32,attr='')=>`<svg ${attr} width="${z}" height="${z}" viewBox="0 0 64 64" aria-hidden="true"><g clip-path="url(#cp-${t})">${cs.map((c,i)=>`<rect x="${i*64/cs.length}" width="${64/cs.length+.5}" height="64" fill="${c}"/>`).join('')}</g><use href="#ic-${t}" style="color:transparent"/></svg>`;
const STILL=new Set(['massacre','assassination','displacement','mass-grave','famine','hostage-taking','coup','protest']);
function symbols(){
  const out=[];
  for(const c of active(year)){const p=T.apply(proj(c.at)),h=out.find(q=>Math.hypot(q.p[0]-p[0],q.p[1]-p[1])<27);h?h.m.push(c):out.push({p,m:[c]})}
  for(const o of out)o.key=o.m.map(c=>c.id).join();
  const j=SYM.selectAll('g.s').data(out,o=>o.key).join(e=>{const g=e.append('g').attr('class','s in').attr('tabindex',0).attr('role','button').attr('aria-label',o=>o.m.map(c=>c.name).join(', '));
    g.html(o=>{const c=o.m[0],cs=fills(c),ring=STILL.has(c.type)?'':`<circle class="ring" r="15" stroke="${cs[0]}" style="animation-delay:-${(c.at[0]*37%20)/10}s"/>`;
      return`<circle class="hit" r="22" fill="transparent"/>${ring}${icon(c.type,cs,32,'x="-16" y="-16"')}${o.m.length>1?`<circle cx="14" cy="-13" r="9" fill="#fff" stroke="#10171E" stroke-width="1.5"/><text x="14" y="-8.8" font-size="12" style="fill:#000;stroke:none">${o.m.length}</text>`:''}`});return g});
  j.attr('transform',o=>`translate(${o.p})`).on('click',(e,o)=>{e.stopPropagation();pick(o)}).on('keydown',(e,o)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(o)}});
  labels(out);ties();
}
const pick=o=>o.m.length>1?list(o.m):show('conflict',o.m[0].id);
let spots;
function labels(icons){
  spots??=Object.keys(A.countries).map(c=>{let best=null,a=0;for(const p of topojson.merge(topo,geoms.filter(g=>g.properties.c===c)).coordinates){const q={type:'Polygon',coordinates:p},n=path.area(q);if(n>a){a=n;best=q}}return{c,p:proj(d3.geoCentroid(best)),r:Math.sqrt(a)}});
  const d=spots.filter(s=>s.r*T.k>A.countries[s.c].length*5.2);
  LAB.selectAll('text').data(d,s=>s.c).join(e=>e.append('text').attr('class','land').attr('font-size',13).text(s=>A.countries[s.c]))
    .attr('transform',s=>{const p=T.apply(s.p);let dy=0;while(dy<80&&icons.some(o=>Math.abs(o.p[0]-p[0])<20+A.countries[s.c].length*3.6&&Math.abs(o.p[1]-p[1]-dy+4)<24))dy+=8;return`translate(${p[0]},${p[1]+dy})`});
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
    g.html(o=>{const f=image(o.id,year);return`<circle class="hit" r="22" fill="transparent"/><circle r="15" class="rim"/><circle r="13" fill="${f?'#222':colour(o.id)}"/>${f?`<image href="flags/${f}" x="-21" y="-13" width="42" height="26" preserveAspectRatio="xMidYMid slice" clip-path="url(#disc)"/>`:''}${o.self||!foe(o.q)?'':'<g transform="translate(11,-11)"><circle r="6.5" class="bad"/><path d="M-2.3-2.3 2.3 2.3M2.3-2.3-2.3 2.3"/></g>'}<text font-size="12"></text>`});
    g.filter(o=>!o.self).attr('tabindex',0).attr('role','button').on('click',(e,o)=>{e.stopPropagation();openFaction(o.id)}).on('keydown',(e,o)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();openFaction(o.id)}});return g});
  g.attr('transform',o=>`translate(${o.p})`).attr('aria-label',o=>o.self?S[o.id].name:`${S[o.id].name}, ${foe(o.q)?'opponent':'ally'}`).select('text').attr('y',o=>o.dy??0).text(o=>o.dy?S[o.id].name:'');
}
// Moves the map so that a side and everyone it is linked to fit above or beside the panel
function frameLinks(s){
  if(!seat(s))return;const e=A.bounds,inside=([x,y])=>x>=e[0][0]&&x<=e[1][0]&&y>=e[0][1]&&y<=e[1][1],pts=[s,...linksIn(s,year).map(q=>q.who)].map(seat).filter(p=>p&&inside(p));
  const l=(pts.length?pts:[seat(s)]).map(p=>proj(p)),b=clearArea(),[x0,x1]=d3.extent(l,p=>p[0]),[y0,y1]=d3.extent(l,p=>p[1]),w=b[2]-b[0]-50,h=b[3]-b[1]-50,k=Math.max(LOW,Math.min(4.5,w/Math.max(x1-x0,20),h/Math.max(y1-y0,20)));
  svg.transition().duration(calm.matches?0:650).call(zoom.transform,d3.zoomIdentity.translate((b[0]+b[2])/2,(b[1]+b[3])/2+6).scale(k).translate(-(x0+x1)/2,-(y0+y1)/2));
}
// Opens a side from anywhere, moving to a year in which it was active
function openFaction(s){const[a,b]=spanOf(s);if(spot!=null&&at(spot,year)[1]!==s)spot=null;if(year<a||year>b)go(year<a?a:b);show('faction',s);frameLinks(s)}

// ---- Moving around
const LOW=.4;
const zoom=d3.zoom().scaleExtent([LOW,40]).on('zoom',e=>{T=e.transform;symbols();later()});
svg.call(zoom).on('dblclick.zoom',null);
// Tap: the region. Double tap: the country. Press and hold: everything the same side holds.
// The panel of a tap waits a moment, because on a phone it slides up where the second tap would land.
// A slower second tap still counts: until TWICE has passed, taps go through the panel to the map
const cellAt=e=>{const b=svg.node().getBoundingClientRect(),p=proj.invert(T.invert([e.clientX-b.left,e.clientY-b.top]));return feats.findIndex(f=>d3.geoContains(f,p))};
const WAIT=420,TWICE=800,HOLD=450;let tap=null,press=0,held=false,fingers=new Set();
const still=()=>{clearTimeout(press);press=0},again=e=>tap?.last&&e.timeStamp-tap.last.at<TWICE&&Math.hypot(e.clientX-tap.last.x,e.clientY-tap.last.y)<40;
function choose(kind,i){spot=i;const s=at(i,year)[1];if(kind==='faction'&&S[s].group)kind='area';if(kind==='faction'){openFaction(s);return}show(kind,kind==='area'?i:kind==='country'?geoms[i].properties.c:s)}
svg.on('pointerdown.pick',e=>{fingers.add(e.pointerId);still();held=false;if(e.button||fingers.size>1||e.target.closest('.s'))return;
  if(again(e))clearTimeout(tap.t);
  tap={...tap,x:e.clientX,y:e.clientY};press=setTimeout(()=>{press=0;const i=cellAt(e);if(i<0)return;held=true;clearTimeout(tap.t);navigator.vibrate?.(12);choose('faction',i)},HOLD)})
 .on('pointermove.pick',e=>{if(press&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>9)still()}).on('contextmenu.pick',e=>e.preventDefault())
 .on('click.pick',e=>{still();
  const i=cellAt(e),twice=again(e);clearTimeout(tap?.t);
  if(i<0){tap=null;return hide()}
  if(twice){tap=null;return choose('country',i)}
  sel=[i];later();tap={...tap,last:{at:e.timeStamp,x:e.clientX,y:e.clientY},t:setTimeout(()=>{choose('area',i);const s=$('sheet').style;s.pointerEvents='none';setTimeout(()=>{s.pointerEvents=''},TWICE-WAIT)},WAIT)}});
// Letting go after a hold is not a tap, whatever has appeared under the finger by then
addEventListener('click',e=>{if(held){held=false;e.stopPropagation();e.preventDefault()}},true);
for(const n of['pointerup','pointercancel'])addEventListener(n,e=>{fingers.delete(e.pointerId);still();if(held)setTimeout(()=>{held=false},350)},true);
function size(){
  const w=innerWidth,h=innerHeight;if(!w||!h)return;const first=!base,mid0=first?null:proj.invert(T.invert([w/2,h/2]));
  W=w;H=h;DP=Math.min(devicePixelRatio||1,2);cv.width=W*DP;cv.height=H*DP;
  const[[a,b],[c,d]]=W<760?A.phoneView:A.view,edge={type:'MultiPoint',coordinates:[[a,b],[c,b],[c,d],[a,d]]};
  proj=d3.geoMercator().fitExtent([[6,W<760?70:20],[W-6,H-150]],edge);path=d3.geoPath(proj).digits(2);
  const P=o=>new Path2D(path(o)||''),of=n=>topojson.feature(topo,topo.objects[n]);
  sets.clear();kept.clear();spots=mid=null;
  base={around:P(of('around')),land:P(topojson.merge(topo,geoms)),cells:P(topojson.mesh(topo,topo.objects.cells,(x,y)=>x!==y)),lakes:P(of('lakes')),rivers:P(of('rivers'))};
  const all=path.bounds(of('around')),land=path.bounds(of('cells')),x0=Math.min(all[0][0],land[0][0]),y0=Math.min(all[0][1],land[0][1]),x1=Math.max(all[1][0],land[1][0]),y1=Math.max(all[1][1],land[1][1]);
  zoom.translateExtent([[Math.min(x0,0),Math.min(y0,0)-60],[Math.max(x1,W),Math.max(y1,H)+160]]);
  if(!first&&mid0)svg.call(zoom.translateTo,...proj(mid0));
  symbols();later();
}
const fly=ll=>{const p=proj(ll),k=Math.max(T.k,W<760?1.6:1.3);svg.transition().duration(calm.matches?0:600).call(zoom.transform,d3.zoomIdentity.translate(W<760?W/2:W/2+120,W<760?H*.25:H*.42).scale(k).translate(-p[0],-p[1]))};

// ---- The year ruler
const ruler=$('ruler'),ticks=[];let quiet=0;
for(let y=Y0;y<=Y1;y++){const i=document.createElement('i');i.style.setProperty('--n',active(y).length);if(y%10===0)i.dataset.y=y;$('years').append(i);ticks.push(i)}
ruler.setAttribute('aria-valuemin',Y0);ruler.setAttribute('aria-valuemax',Y1);
const line=()=>{const x=(year-Y0)*STEP;if(Math.abs(ruler.scrollLeft-x)>1){quiet=performance.now()+120;ruler.scrollLeft=x}};
ruler.addEventListener('scroll',()=>{if(performance.now()<quiet)return;const y=Math.max(Y0,Math.min(Y1,Y0+Math.round(ruler.scrollLeft/STEP)));if(y!==year)go(y,true)},{passive:true});
ruler.addEventListener('wheel',e=>{if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){e.preventDefault();const n=performance.now();if(n-(ruler.last??0)>45){ruler.last=n;go(year+Math.sign(e.deltaY))}}},{passive:false});
let grab=null;
ruler.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse')return;grab={x:e.clientX,s:ruler.scrollLeft,moved:0};ruler.classList.add('drag');ruler.setPointerCapture(e.pointerId)});
ruler.addEventListener('pointermove',e=>{if(!grab)return;const d=e.clientX-grab.x;grab.moved=Math.max(grab.moved,Math.abs(d));ruler.scrollLeft=grab.s-d});
ruler.addEventListener('pointerup',e=>{if(!grab)return;const g=grab;grab=null;if(g.moved<4){const b=ruler.getBoundingClientRect();go(year+Math.round((e.clientX-b.left-b.width/2)/STEP))}line();ruler.classList.remove('drag')});
ruler.addEventListener('pointercancel',()=>{grab=null;line();ruler.classList.remove('drag')});
const KEYS={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-10,PageUp:10};
addEventListener('keydown',e=>{
  if(e.key==='Escape')return hide();if(e.target.matches?.('input')||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key in KEYS&&(e.target===ruler||/^Arrow(Left|Right)$/.test(e.key))){e.preventDefault();go(year+KEYS[e.key])}
  else if(e.target===ruler&&(e.key==='Home'||e.key==='End')){e.preventDefault();go(e.key==='Home'?Y0:Y1)}
  else if(e.key==='+'||e.key==='=')svg.transition().duration(200).call(zoom.scaleBy,1.6);else if(e.key==='-')svg.transition().duration(200).call(zoom.scaleBy,.625)});
$('prev').onclick=()=>go(year-1);$('next').onclick=()=>go(year+1);
let last=0,hashT;
function go(y,scrolling){
  y=Math.max(Y0,Math.min(Y1,y));if(y===year)return;
  const from=year,n=performance.now(),fast=n-last<260;last=n;year=y;
  if(calm.matches||fast||document.hidden)fade=null;else{const steps=spread(from,y);fade=steps?{from,steps,ms:850}:null}
  if(!scrolling)line();head();symbols();later();legend();
  if(open&&open.kind!=='conflict')show(open.kind,open.id,true);
  clearTimeout(hashT);hashT=setTimeout(()=>history.replaceState(null,'','#'+year),200);
}
function head(){
  const n=active(year).length;$('when').textContent=year;$('what').textContent=n?`${n} conflict${n>1?'s':''} under way`:'No conflict listed';
  ruler.setAttribute('aria-valuenow',year);ruler.setAttribute('aria-valuetext',`${year}, ${$('what').textContent}`);
  document.querySelector('#years .on')?.classList.remove('on');ticks[year-Y0].classList.add('on');$('prev').disabled=year===Y0;$('next').disabled=year===Y1;
}
addEventListener('hashchange',()=>{const y=+location.hash.slice(1);if(y)go(y)});

// ---- Panel
const swatch=(r,c,y=year)=>{const f=flagOf(r[1],y),k=r[2]==='contested'?'hatch':r[2]==='protectorate'?'soft':'';return f?`<i class="flag ${k}" style="background-image:${k==='hatch'?'repeating-linear-gradient(135deg,#101012 0 2.5px,#0000 2.5px 5px),':''}url('flags/${f}')"></i>`:`<i class="${k}" style="--c:${colour(r[1],y)}${k==='hatch'?'':`;background:${colour(r[1],y)}`}"></i>`};
const cRow=c=>`<button class="row" data-c="${c.id}">${icon(c.type,fills(c),30,'class="mi"')}<span>${esc(c.name)}<span>${span(yr(c.from),c.to&&yr(c.to))}</span></span>${GO}</button>`;
const checked=r=>({high:'High confidence',medium:'Medium confidence',low:'Low confidence'})[r]??'Not checked yet';
// What changed hands during the year, grouped so that one event is one line
function changes(y){
  const m=new Map();if(y===Y0)return[];
  geoms.forEach(g=>{const c=g.properties.c,a=at(g.i,y-1),b=at(g.i,y);if(a[0]===b[0]||String(a.slice(1,3))===String(b.slice(1,3)))return;
    const rec=A.control[b[3]]??A.control[a[3]],area=A.countries[rec?.area]??rec?.area??A.countries[c],k=area+b[1]+b[2];
    if(!m.has(k))m.set(k,{area,b,c,a,when:b[3]>=0?A.control[b[3]].from:A.control[a[3]]?.to})});
  return[...m.values()].sort((p,q)=>String(p.when).localeCompare(q.when)).map(({area,b,c,a})=>`<li><b>${esc(area)}:</b> ${isOwn(b,c)?`${S[b[1]].name===A.countries[c]?'own government':esc(S[b[1]].name)}${a[2]==='contested'?', no longer contested':isOwn(a,c)?'':', no longer under '+esc(S[a[1]].name)}`:esc(holds(b,c).replace(/^./,x=>x.toLowerCase()))}</li>`);
}
const METHOD=()=>`<details><summary>Method and sources${GO}</summary><p class="dim">Tap the map to select a region, tap twice for the country, or press and hold for all land with the same holder.</p><p class="dim">The map shows the situation on 31 December of each year${year===Y1?`, and for ${Y1} on ${day(A.asOf)}`:''}. Control is recorded by modern province, so front lines and old borders are approximate. Short occupations inside a year do not show. The flag on a piece of land is that of whoever held it. A paler flag is a protectorate, and stripes mean contested. Flags use the design of the period where it is known, and a plain colour means no flag is known.</p><p class="dim">Icons show the two sides of a conflict by colour, taken from their flags. If both would be the same, one side uses the next colour of its flag. For massacres and similar events the colour is that of the victims. With more than two sides, the icon takes the colour of the land it is on.</p><p class="dim">Select a side to see its links. A green arc is an ally or a supporter, and the dots move from the side that gives support to the side that gets it. A red arc is an opponent. Links are recorded by year. Each one names its source, and says so when the evidence is less certain.</p><p class="dim">Boundaries: <a href="https://www.naturalearthdata.com/">Natural Earth</a>, public domain. Dates: the Wikipedia article named with each entry. Flags: <a href="https://github.com/lipis/flag-icons">flag-icons</a> (MIT) and <a href="flags/credits.html">Wikimedia Commons</a>. Symbols adapted from <a href="https://pictogrammers.com/library/mdi/">Pictogrammers</a> (Apache 2.0), <a href="https://fontawesome.com/license/free">Font Awesome Free</a> (CC BY 4.0), <a href="https://game-icons.net/">Game-icons.net</a> by Cathelineau, Darkzaitzev, Delapouite, Lorc, Quoting, Sbed and Skoll (CC BY 3.0), and UN OCHA (CC0). <a href="https://github.com/ceid1987/cmap/blob/main/icons/README.md">Credits for each symbol</a></p></details><button class="refresh" data-refresh>Refresh app</button>`;
const regionName=i=>geoms[i].properties.n.replace(/ \([^)]*\)$/,'');
// Region, country or everything held by the same side: the same three steps as tap, double tap and hold
function levels(kind){if(spot==null)return'';const s=kind==='faction'?open.id:at(spot,year)[1];
  return`<div class="levels" role="group" aria-label="Select">${[['area','Region',regionName(spot)],['country','Country',A.countries[geoms[spot].properties.c]],...(S[s].group?[]:[['faction','Holder',S[s].name]])].map(([k,t,n])=>`<button data-k="${k}" aria-pressed="${k===kind}"><small>${t}</small>${esc(n)}</button>`).join('')}</div>`}
const cellOf=c=>c.cell??=feats.findIndex(f=>d3.geoContains(f,c.at));
const fights=l=>l.length?`<h3>Conflicts under way</h3>${l.map(cRow).join('')}`:'';
// Rows of holders or places, each with how much of it
const some=(l,n)=>l.length===n?'All of it':l.length>6?`${l.length} of ${n} regions`:l.map(i=>esc(regionName(i))).join(', ');
// The links of a side in the chosen year, and all of them over time
const verb={gets:'Supported by',gives:'Supports',ally:'Allies',opponent:'Opponents'},said={gets:'Gives support',gives:'Gets support',ally:'Allied',opponent:'Opposed'};
const flagIcon=(s,y=year)=>{const f=image(s,y);return f?`<i class="flag" style="background-image:url('flags/${f}')"></i>`:`<i style="background:${colour(s,y)}"></i>`};
const factionButton=s=>S[s].group||!seat(s)?`<span>${esc(S[s].name)}</span>`:`<button class="link" data-s="${s}">${flagIcon(s)}<b>${esc(S[s].name)}</b>${GO}</button>`;
function tied(s){const l=linksIn(s,year).sort((p,q)=>p.from-q.from);
  if(!l.length)return`<p class="dim">No allies or opponents are recorded for ${year}.</p>`;
  return Object.entries(verb).map(([k,t])=>{const m=l.filter(q=>q.role===k);return m.length?`<h3 class="key ${k==='opponent'?'foe':'ally'}">${t}</h3>${m.map(q=>{const c=q.conflict&&A.conflicts.find(c=>c.id===q.conflict),src=c?c.source:q.source;
    return`<div class="ln">${factionButton(q.who)}<p>${said[k]} ${q.to==null||q.to>=Y1?`since ${q.from}`:q.from===q.to?`in ${q.from}`:`${q.from} to ${q.to}`}. ${q.note?esc(q.note)+'. ':''}${c?`<button class="txt" data-c="${c.id}">${esc(c.name)}</button>. `:''}${q.confidence&&q.confidence!=='high'?checked(q.confidence)+'. ':''}Source: <a href="${wiki(src)}">${esc(src)}</a></p></div>`}).join('')}`:''}).join('')}
function pastLinks(s){const[a,b]=spanOf(s),n=b-a+1,m=d3.groups(linksOf(s),q=>q.who).map(([w,l])=>[w,l,d3.min(l,q=>q.from)]).sort((p,q)=>p[2]-q[2]);if(!m.length)return'';
  const bar=(q,o)=>{const x=Math.max(a,q.from)-a,w=Math.min(b,q.to??Y1)-Math.max(a,q.from)+1;return`<i class="${o}" style="left:${x/n*100}%;width:${w/n*100}%"></i>`};
  return`<h3>All links, ${a} to ${b}</h3><div class="hist" style="--at:${(Math.max(a,Math.min(b,year))-a+.5)/n}">${m.map(([w,l])=>`<button data-s="${w}"><span>${esc(S[w].name)}</span><span class="bars" aria-hidden="true">${l.filter(q=>!foe(q)).map(q=>bar(q,'ally')).join('')}${l.filter(foe).map(q=>bar(q,'foe')).join('')}</span><span class="sr">${l.map(q=>`${foe(q)?'opponent':'ally'} ${span(q.from,q.to)}`).join(', ')}</span></button>`).join('')}</div>`}
// The part of a panel that stays put while the rest scrolls. For a side it holds its own time slider,
// with allies counted upward in green and opponents downward in red
// Armed groups and movements at home in a country, active in the chosen year
const groups=c=>{const l=Object.keys(S).filter(s=>S[s].base===c&&spanOf(s)[0]<=year&&spanOf(s)[1]>=year&&linksIn(s,year).length);return l.length?`<h3>Groups based here</h3>${l.map(s=>`<div class="ln">${factionButton(s)}</div>`).join('')}`:''};
const HEAD={faction(s){const[a,b]=spanOf(s),ys=d3.range(a,b+1),n=ys.map(y=>{const l=linksIn(s,y),f=l.filter(foe).length;return[l.length-f,f]}),t=Math.max(1,d3.max(n,q=>q[0])),u=Math.max(1,d3.max(n,q=>q[1]));
  return`<h2 id="shT">${esc(S[s].name)}</h2><div class="time"><svg viewBox="0 ${-t} ${ys.length} ${t+u}" preserveAspectRatio="none" aria-hidden="true">${n.map(([p,q],i)=>`${p?`<rect class="ally" x="${i+.08}" y="${-p}" width=".84" height="${p}"/>`:''}${q?`<rect class="foe" x="${i+.08}" y="0" width=".84" height="${q}"/>`:''}`).join('')}</svg><input type="range" id="when2" min="${a}" max="${b}" step="1" aria-label="Year for ${esc(S[s].name)}"><div><span>${a}</span><output></output><span>${b}</span></div></div>`}};
function slide(){const r=$('when2');if(!r)return;r.value=year;r.disabled=r.min===r.max;const l=linksIn(open.id,year),f=l.filter(foe).length;r.nextElementSibling.children[1].innerHTML=`<b>${year}</b> <span class="ally">${l.length-f} allied</span> <span class="foe">${f} opposed</span>`;r.setAttribute('aria-valuetext',`${year}: ${l.length-f} allied, ${f} opposed`)}
const VIEW={
  country(c){const all=PICK.country(c),m=d3.groups(all,i=>at(i,year).slice(1,3).join());
    return`<h2 id="shT">${esc(A.countries[c])}</h2>${levels('country')}<h3>Who held it in ${year}</h3>${m.sort((a,b)=>b[1].length-a[1].length).map(([,l])=>{const r=at(l[0],year);return`<div class="row">${swatch(r,c)}<span>${esc(holds(r,c))}<span>${some(l,all.length)}</span></span></div>`}).join('')}${groups(c)}${fights(active(year).filter(q=>geoms[cellOf(q)]?.properties.c===c))}`},
  faction(s){const m=d3.groups(PICK.faction(s),i=>geoms[i].properties.c);
    return`${levels('faction')}${tied(s)}${m.length?'':'<!--'}<h3>Land held in ${year}</h3>${m.sort((a,b)=>b[1].length-a[1].length).map(([c,l])=>{const k=[...new Set(l.map(i=>at(i,year)[2]))];return`<div class="row">${swatch(at(l[0],year),c)}<span>${esc(A.countries[c])}<span>${some(l,PICK.country(c).length)}${k.length===1&&k[0]==='protectorate'?', protectorate':k.length===1&&k[0]==='contested'?', contested':k.includes('contested')?', partly contested':''}</span></span></div>`}).join('')}${m.length?'':'-->'}${fights(active(year).filter(c=>[...c.between??[],...c.victims??[]].includes(s)))}${pastLinks(s)}`},
  year(){const cs=active(year),ch=changes(year);return`<h2 id="shT">${year}</h2>${ch.length?`<h3>What changed hands</h3><ul>${ch.join('')}</ul>`:''}${cs.length?`<h3>Conflicts under way</h3>${cs.map(cRow).join('')}`:'<p class="dim">No conflict is listed for this year.</p>'}${METHOD()}`},
  area(i){const g=geoms[i],c=g.properties.c,r=at(i,year),rec=A.control[r[3]],runs=[];
    for(const q of A.runs[i]){const l=runs.at(-1);if(l&&String(l.slice(1,3))===String(q.slice(1,3)))continue;runs.push(q)}
    return`<h2 id="shT">${esc(regionName(i))}</h2>${levels('area')}<p><b>${year}: ${esc(holds(r,c))}</b></p>${rec?`${rec.note?`<p>${esc(rec.note)}.</p>`:''}<p class="dim">${checked(rec.confidence)}. Source: <a href="${wiki(rec.source)}">${esc(rec.source)}</a></p>`:''}<h3>Who held it over time</h3>${runs.map((q,n)=>`<button class="row" data-y="${q[0]}">${swatch(q,c,q[0])}<span>${esc(holds(q,c))}<span>${span(q[0],runs[n+1]?runs[n+1][0]-1:null)}</span></span>${GO}</button>`).join('')}`},
  conflict(id){const c=A.conflicts.find(c=>c.id===id),who=c.victims??c.between??[];
    return`<h2 id="shT">${esc(c.name)}</h2><p class="dim">${c.from===c.to?day(c.from):`${day(c.from)} to ${c.to?day(c.to):'now'}`}</p><p><b>${esc(c.sides)}</b></p>${who.length?`<div class="sides">${who.map((s,i)=>{const n=`<i style="background:${fills(c)[i]}"></i>${c.victims?'Victims: ':''}${esc(S[s].name)}`;return S[s].group?`<span>${n}</span>`:`<button data-s="${s}">${n}${GO}</button>`}).join('')}</div>`:''}<p>${esc(c.summary)}</p>${c.detail?`<a class="go2" href="${esc(c.detail)}">Open the detailed map</a>`:''}<p class="dim">${c.confidence==='high'?'Dates checked':c.confidence?'Dates checked, but the exact days are uncertain':'Dates not checked yet'}. Source: <a href="${wiki(c.source)}">${esc(c.source)}</a></p>${c.note?`<p class="dim">${esc(c.note)}</p>`:''}`}
};
// The cells that belong to what the panel is about
const PICK={area:i=>[i],country:c=>geoms.filter(g=>g.properties.c===c).map(g=>g.i),faction:s=>geoms.filter(g=>at(g.i,year)[1]===s).map(g=>g.i)};
function show(kind,id,keep){
  const s=$('sheet'),b=$('shBody'),top=b.scrollTop,h=$('shHead'),same=keep&&h.dataset.id===kind+id;open={kind,id};sel=PICK[kind]?.(id)??null;if(!same){h.innerHTML=HEAD[kind]?.(id)??'';h.dataset.id=kind+id}s.classList.toggle('headed',!!HEAD[kind]);b.innerHTML=VIEW[kind](id);slide();s.hidden=false;b.scrollTop=keep?top:0;if(!keep)s.focus({preventScroll:true});$('date').setAttribute('aria-expanded',kind==='year');ties();later();
}
function list(cs){open=null;sel=null;const s=$('sheet');$('shHead').innerHTML='';delete $('shHead').dataset.id;s.classList.remove('headed');$('shBody').innerHTML=`<h2 id="shT">${cs.length} conflicts here</h2>${cs.map(cRow).join('')}`;$('shBody').scrollTop=0;s.hidden=false;s.focus({preventScroll:true});$('date').setAttribute('aria-expanded',false);ties();later()}
function hide(){$('sheet').hidden=true;open=sel=null;$('date').setAttribute('aria-expanded',false);ties();later()}
$('x').onclick=hide;$('date').onclick=()=>open?.kind==='year'?hide():show('year');
$('shHead').oninput=e=>go(+e.target.value);
$('shBody').onclick=e=>{const b=e.target.closest('button[data-k],button[data-s],button[data-c],button.row');if(!b)return;if(b.dataset.s)return openFaction(b.dataset.s);if(b.dataset.k){choose(b.dataset.k,spot);$('shBody').querySelector('[data-k][aria-pressed=true]')?.focus()}else if(b.dataset.c){openConflict(b.dataset.c)}else if(b.dataset.y)go(+b.dataset.y)};

// Opens a conflict from anywhere, moving to a year in which it was under way
function openConflict(id){const c=A.conflicts.find(c=>c.id===id),a=yr(c.from),b=c.to?yr(c.to):Y1;if(year<a||year>b)go(a);show('conflict',id);fly(c.at)}
window.atlas={areas:y=>shapes(y).groups.map(g=>({state:g.state,cells:g.gs.map(q=>q.i),flag:flagOf(g.state,y)??null})),conflicts:A.conflicts,links:linksIn,open:openConflict,openFaction};

// ---- Legend: only what is on the map this year
let leg=false;
function legend(){
  const l=$('legend');l.hidden=!leg;$('shade').classList.toggle('on',leg);if(!leg)return;
  const m=new Map();geoms.forEach(g=>{const r=at(g.i,year),c=g.properties.c;if(isOwn(r,c)||(r[1]==='none'&&r[2]!=='contested'))return;const k=r[1]+(r[2]==='contested'?'~':r[2]==='protectorate'?'-':'');m.has(k)||m.set(k,r)});
  const words=t=>t[0].toUpperCase()+t.replaceAll('-',' ').slice(1),types=[...new Set(active(year).map(c=>c.type))];
  l.innerHTML=[...m].sort((a,b)=>a[0].localeCompare(b[0])).map(([,r])=>`<div>${r[1]==='none'?'Contested':esc(S[r[1]].name)+(r[2]==='contested'?', contested':r[2]==='protectorate'?', protectorate':'')}${swatch(r,'')}</div>`).join('')+(types.length?'<hr>'+types.map(t=>`<div>${words(t)}${icon(t,[PALE],24)}</div>`).join(''):'');
}
$('info').onclick=()=>{leg=!leg;$('info').setAttribute('aria-expanded',leg);$('info').setAttribute('aria-label',leg?'Hide legend':'Show legend');legend()};

head();size();requestAnimationFrame(line);
let sizeT;addEventListener('resize',()=>{clearTimeout(sizeT);sizeT=setTimeout(()=>{size();line()},80)});
document.documentElement.dataset.ready='';
})();
