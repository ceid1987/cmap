// How land changes hands on the map: colour flows from place to place, first built for the detailed Lebanon map.
// Invaders spread along their arrows or from land they already hold, home-grown sides spread from their centre, and retreats
// shrink back the way they came. It knows nothing about regions or sides: a layer gives it places, neighbours and holders.
//
// layer: {feats, geoms, topo, xy, path, W, slow(i), apart(a,b)}
//   xy: centre of each place on the screen at zoom 1. W: width of the whole layer there. slow: how hard a place is to cross.
//   apart: whether two neighbours lie in different districts or countries, which holds a front up
window.Flow=(()=>{
const ROAD=.5; // a column moves twice as fast along its road as it spreads sideways
const rnd=(a,b)=>{const v=Math.sin(a*127.1+b*311.7)*43758.5453;return v-Math.floor(v)};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,e=t=>t*t*(3-2*t),m=(a,b,t)=>a+(b-a)*t;return m(m(rnd(i,j),rnd(i+1,j),e(u)),m(rnd(i,j+1),rnd(i+1,j+1),e(u)),e(v))};
const ruler=document.createElementNS('http://www.w3.org/2000/svg','path');

function layer(L){
  const n=L.feats.length,nb=topojson.neighbors(L.geoms),unit=L.W/130,fit=390/L.W,cost=L.feats.map((_,i)=>L.slow(i,noise,rnd)),pieces=[],boxes=[];
  const piece=i=>pieces[i]??=new Path2D(L.path(L.feats[i])||''),box=i=>boxes[i]??=L.path.bounds(L.feats[i]),area=ns=>new Path2D(L.path(topojson.merge(L.topo,ns.map(i=>L.geoms[i])))||'');
  // Shortest travel time from timed seeds [x, y, delay] to every place, one neighbour at a time
  function travel(sd){
    const t=new Float64Array(n).fill(1e9),src=new Array(n),h=[];
    const add=(v,k)=>{let i=h.push([v,k])-1;while(i){const u=(i-1)>>1;if(h[u][0]<=h[i][0])break;[h[u],h[i]]=[h[i],h[u]];i=u}};
    const pop=()=>{const o=h[0],e=h.pop();if(h.length){h[0]=e;let i=0;for(;;){let m=i;for(const q of[2*i+1,2*i+2])if(q<h.length&&h[q][0]<h[m][0])m=q;if(m===i)break;[h[m],h[i]]=[h[i],h[m]];i=m}}return o};
    const near=new Map();for(const e of sd){let b=0,bd=1e9;for(let k=0;k<n;k++){const q=L.xy[k],d=(q[0]-e[0])**2+(q[1]-e[1])**2;if(d<bd){bd=d;b=k}}const v=e[2]+Math.max(0,Math.sqrt(bd)-unit*2);if(v<(near.get(b)?.[0]??1e9))near.set(b,[v,e])}
    for(const[k,[v]]of near){t[k]=v;src[k]=[...L.xy[k],unit*2];add(v,k)}
    while(h.length){const[v,a]=pop();if(v>t[a])continue;for(const b of nb[a]){const p=L.xy[a],q=L.xy[b],w=(Math.hypot(p[0]-q[0],p[1]-q[1])+unit*.3)*cost[b]+(L.apart(a,b)?unit*2.2:0);if(v+w<t[b]){t[b]=v+w;src[b]=[(p[0]+q[0])/2,(p[1]+q[1])/2,w];add(v+w,b)}}}
    for(let k=0;k<n;k++)if(t[k]===1e9){let v=1e9;const q=L.xy[k];for(let m=0;m<n;m++)if(t[m]<1e9)v=Math.min(v,t[m]+Math.hypot(q[0]-L.xy[m][0],q[1]-L.xy[m][1]));t[k]=v;src[k]=[q[0],q[1],unit*2]}
    return{t,src}}
  // Each place in a step: when colour enters it, when it is full, and the side it enters from
  function steps(ns,sd){const{t,src}=travel(sd);return ns.map(i=>{const s=src[i],b=box(i),R=Math.max(...[[0,0],[0,1],[1,0],[1,1]].map(([u,v])=>Math.hypot(b[u][0]-s[0],b[v][1]-s[1])));return{q:piece(i),x:s[0],y:s[1],R,fit,a:t[i]-s[2]*.6,e:t[i]+s[2]*.9+L.W/200}}).sort((u,v)=>u.e-v.e)}
  function road(line){ruler.setAttribute('d',line);const len=ruler.getTotalLength(),o=[];for(let q=0;q<=40;q++){const u=ruler.getPointAtLength(len*q/40);o.push([u.x,u.y,len*q/40*ROAD])}return o}
  // Every change between two dates, as groups of places that change together.
  // was, now: [side, kind, own government or not] for each place. rules:
  //   push(side): lines of attack. invaders(): sides from outside with lines of attack. pulls(side): it withdraws on this date
  //   entry(side, places): where a side comes from when it holds nothing nearby. leaves(side, places): it has somewhere to retreat to
  //   toe: how much of a stretch of land a side must already hold for the rest to spread from there
  function wave(was,now,rules){
    const N=L.feats.map((_,i)=>i),same=i=>was[i][0]===now[i][0]&&was[i][1]===now[i][1],ch=N.filter(i=>!same(i)),xy=i=>[...L.xy[i],0],out=[];
    const mid=ns=>{const c=[d3.mean(ns,i=>L.xy[i][0]),d3.mean(ns,i=>L.xy[i][1])];return[xy(ns[d3.minIndex(ns,i=>Math.hypot(L.xy[i][0]-c[0],L.xy[i][1]-c[1]))])]};
    const put=(ns,sd,o)=>{const st=steps(ns,sd);out.push({p:area(ns),st,lo:Math.max(0,d3.min(st,s=>s.a)),hi:d3.max(st,s=>s.e),t0:0,t1:1,...o})};
    const back=(ns,from,o)=>{let sd=N.filter(i=>now[i][0]===from).map(xy);if(!sd.length)sd=rules.entry(from,ns)??mid(ns);put(ns,sd,{glow:from,shrink:1,...o})};
    const beside=ns=>{const c=now[ns[0]],s=new Set(ns);return N.filter(i=>!s.has(i)&&same(i)&&now[i][0]===c[0]&&now[i][1]===c[1]&&nb[i].some(m=>s.has(m))).map(xy)};
    for(const all of d3.group(ch,i=>now[i].join()).values()){
      const[c,,own]=now[all[0]];
      if(own||c==='none'){for(const[f,ns]of d3.group(all,i=>was[i][0])){
        const atk=own?rules.invaders().filter(a=>a.side!==f):[],near=rules.toe?[]:beside(ns);
        if(atk.length)put(ns,atk.flatMap(a=>road(a.line)),{glow:c,by:atk[0].side,arrow:1});
        else if(f!=='none'&&!was[ns[0]][2]&&rules.leaves(f,ns))back(ns,f);
        else put(ns,near.length?near:mid(ns),{glow:c==='none'?null:c})}
        continue}
      // Where the old holder pulled out first, the land lies open for a moment before the next side moves in
      const left=new Set(all.filter(i=>rules.pulls(was[i][0],c)));
      for(const[f,ns]of d3.group([...left],i=>was[i][0]))back(ns,f,{t1:.5,bare:1});
      const o={glow:c,...(left.size?{t0:.42}:{})},todo=new Set(all),seen=new Set(),far=[];
      for(const n0 of all){if(seen.has(n0))continue;const comp=[],st=[n0];seen.add(n0);while(st.length){const i=st.pop();comp.push(i);for(const m of nb[i])if(now[m][0]===c&&!seen.has(m)){seen.add(m);st.push(m)}}
        const neu=comp.filter(i=>todo.has(i)),old=comp.filter(i=>!todo.has(i)),edge=old.filter(i=>nb[i].some(m=>todo.has(m)));
        if(edge.length&&old.length>=comp.length*rules.toe)put(neu,edge.map(xy),o);
        else if(rules.push(c).length||rules.entry(c,neu))far.push(...neu);
        else put(neu,mid(comp),o)}
      if(far.length){const a=rules.push(c);a.length?put(far,a.flatMap(q=>road(q.line)),{...o,by:a[0].side,arrow:1}):put(far,rules.entry(c,far),o)}
    }
    return out.sort((a,b)=>a.t0-b.t0)}
  return{wave,area,nb}}

// A ragged patch that grows to cover the whole place, so no front is a clean arc
const patch=(o,u)=>{const x0=o.x*o.fit,y0=o.y*o.fit;o.w??=d3.range(28).map(i=>{const a=i/28*Math.PI*2;return .5+.9*noise(x0*.7+Math.cos(a)*2.6,y0*.7+Math.sin(a)*2.6)+.22*rnd(i,x0)});
  const q=new Path2D(),m=u*u;o.w.forEach((w,i)=>{const a=i/28*Math.PI*2,k=o.R*1.05*u*(w+(1-Math.min(1,w))*m)*(1-.15*(1-m)),x=o.x+Math.cos(a)*k,y=o.y+Math.sin(a)*k;i?q.lineTo(x,y):q.moveTo(x,y)});q.closePath();return q};
// How far the colour of a group has come at progress pr, from 0 to 1
const reach=(g,pr)=>{const t=Math.max(0,Math.min(1,(pr-g.t0)/(g.t1-g.t0)));return g.shrink?g.hi+(g.lo-g.hi)*t:g.lo+(g.hi-g.lo)*t};
// The places a group's colour has filled, and those it is crossing: {done, on: [{o, part, q}]}, part from 0 to 1
function flood(g,v){
  let n=0;while(n<g.st.length&&g.st[n].e<=v)n++;
  if(!g.done||g.n>n){g.done=new Path2D();g.n=0}for(;g.n<n;g.n++)g.done.addPath(g.st[g.n].q);
  const on=[];for(let i=n;i<g.st.length;i++){const o=g.st[i];if(o.a>=v)continue;const part=(v-o.a)/(o.e-o.a);on.push({o,part,q:patch(o,part)})}
  return{done:n?g.done:null,on}}
return{layer,flood,reach,ROAD,MS:3200,ease:d3.easeSinInOut};
})();
