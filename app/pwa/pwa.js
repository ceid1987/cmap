// Offline support and the install prompt. Independent of the map code.
{
const $=i=>document.getElementById(i),box=$('install'),KEY='conflict-atlas:install-dismissed',SNOOZE=14*864e5;

// Updates. The map takes every drag, so an installed app has no pull to refresh: new versions load by themselves.
// sw.js only exists in the built site (see scripts/build-site.mjs), so development is never cached
const sw=navigator.serviceWorker,wait=ms=>new Promise(r=>setTimeout(r,ms));
let reg=null,busy=false,ready=false,running=!!sw?.controller;
const check=()=>reg?.update().catch(()=>{});
sw?.register(new URL('../sw.js',document.currentScript.src)).then(r=>{reg=r}).catch(()=>{});
sw?.addEventListener('controllerchange',()=>{
  if(!running){running=true;return} // first visit, nothing to replace
  // Reload unnoticed if possible. Never pull the map away from someone using it: offer a button instead
  ready=true;if(!busy||document.hidden)location.reload();else $('update').hidden=false;
});
for(const e of['pointerdown','keydown'])addEventListener(e,()=>{busy=true},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;if(ready)location.reload();else{busy=false;check()}});
$('upGo').onclick=()=>location.reload();

// The Refresh button in the date panel, and on the message shown when the map did not load
addEventListener('click',async e=>{
  const b=e.target.closest?.('[data-refresh]');if(!b||b.disabled)return;
  b.disabled=true;b.textContent='Refreshing…';busy=false;
  await Promise.race([check(),wait(5000)]);
  if(reg?.installing||reg?.waiting)await wait(15000); // the new version reloads the page when it is ready
  location.reload();
});

const installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const snoozed=()=>{try{return Date.now()-Number(localStorage.getItem(KEY)||0)<SNOOZE}catch{return false}};
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let offer=null;
const close=()=>{box.hidden=true};

// Browsers only open their install dialog after a tap, so our own prompt comes first
addEventListener('beforeinstallprompt',e=>{e.preventDefault();offer=e;if(!installed&&!snoozed())box.hidden=false});
addEventListener('appinstalled',close);
$('inGo').onclick=async()=>{
  if(!offer)return;
  const e=offer;offer=null;close();
  await e.prompt();
  if((await e.userChoice).outcome==='dismissed')snooze();
};
const snooze=()=>{try{localStorage.setItem(KEY,Date.now())}catch{}};
$('inX').onclick=()=>{snooze();close()};

// iPhone and iPad have no install dialog, only the Share menu
if(ios&&!installed&&!snoozed()){
  $('inGo').hidden=true;
  $('inP').textContent='Open the Share menu, then choose Add to Home Screen';
  box.hidden=false;
}
}
