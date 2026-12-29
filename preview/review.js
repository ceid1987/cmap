// Only in the private preview: Approve and Reject buttons for draft conflicts. Answers are kept in the preview's own storage
(async()=>{
const css=document.createElement('style');css.textContent=`.rv{margin-top:14px;padding-top:12px;border-top:1px solid #ffffff24}.rv p{margin:0 0 8px!important;font-size:14px;color:#adadaa}.rv div{display:flex;gap:8px;flex-wrap:wrap}
.rv{position:sticky;bottom:-16px;background:linear-gradient(#0a0a0be6,#0a0a0b 20px);padding-bottom:18px;margin-bottom:-16px}h2+.rv{position:static;background:none;margin-bottom:0}.rv button{flex:1;min-width:90px;background:var(--glass);border:1px solid #ffffff3d;box-shadow:var(--shine);-webkit-backdrop-filter:blur(14px) saturate(1.6);backdrop-filter:blur(14px) saturate(1.6);border-radius:12px;font-weight:600}.rv button.yes{background:var(--glass-on);border-color:#ffffff9e}.rv button[aria-pressed=true]{outline:2px solid #fff;outline-offset:2px}.rv button:disabled{opacity:.5}`;document.head.append(css);
const done=new Map();let db=null,panel=null,state='Connecting…',sure=false;
const list=()=>window.atlas.conflicts.filter(c=>c.status==='draft'),left=()=>list().filter(c=>!done.has(c.id));
const next=id=>{const l=list(),i=l.findIndex(c=>c.id===id);return[...l.slice(i+1),...l.slice(0,i+1)].find(c=>!done.has(c.id)&&c.id!==id)};
const btn=(t,f,cls='',on=false)=>{const b=document.createElement('button');b.textContent=t;b.className=cls;b.disabled=!db;b.setAttribute('aria-pressed',on);b.onclick=e=>{e.stopPropagation();f()};return b};
const save=async(ids,answer)=>{for(const id of ids)done.set(id,answer);draw();try{await Promise.all(ids.map(id=>db.doc('decisions/'+id).set({answer})));return true}catch{for(const id of ids)done.delete(id);state='Not saved. Check your connection and try again';draw();return false}};
function draw(){
  document.querySelector('.rv')?.remove();if(!panel||!['year','conflict'].includes(panel.kind)||!window.atlas)return;
  const c=panel.kind==='conflict'&&list().find(c=>c.id===panel.id);if(panel.kind==='conflict'&&!c)return;
  const box=document.createElement('section'),p=document.createElement('p'),row=document.createElement('div'),n=left().length;box.className='rv';box.append(p,row);
  p.textContent=state||(n?`${list().length-n} of ${list().length} conflicts reviewed`:'All conflicts reviewed. Tell Claude you are done');
  if(c){const a=done.get(c.id),go=async v=>{const t=next(c.id);if(await save([c.id],v)&&t&&panel?.id===c.id)window.atlas.open(t.id)};
    row.append(btn('Approve',()=>go('approved'),'yes',a==='approved'),btn('Reject',()=>go('rejected'),'',a==='rejected'));const t=next(c.id);if(t)row.append(btn('Skip',()=>window.atlas.open(t.id)))}
  else if(n)row.append(btn('Review conflicts',()=>window.atlas.open(left()[0].id),'yes'),btn(sure?`Yes, approve ${n}`:'Approve all the rest',()=>{if(!sure){sure=true;draw();setTimeout(()=>{sure=false;draw()},5000)}else{sure=false;save(left().map(c=>c.id),'approved')}}));
  const h=document.querySelector('#shBody');panel.kind==='year'?h.querySelector('h2').after(box):h.append(box);
}
addEventListener('atlas:panel',e=>{panel=e.detail;draw()});
db=await window.claude?.use?.('db')??null;state=db?'':'Approving is not available here. Sign in to Claude to approve';draw();
db?.collection('decisions').onSnapshot(s=>{done.clear();for(const d of s.docs)done.set(d.id,d.data().answer);draw()},()=>{state='Could not load your earlier answers';draw()});
})();
