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
  if(ios)return guide();
  if(!offer)return;
  const e=offer;offer=null;close();
  await e.prompt();
  if((await e.userChoice).outcome==='dismissed')snooze();
};
const snooze=()=>{try{localStorage.setItem(KEY,Date.now())}catch{}};
$('inX').onclick=()=>{snooze();close()};

// iPhone and iPad have no install dialog, only the Share menu of the browser, which a page cannot open. The prompt opens the steps instead
const guide=()=>{
  const ua=navigator.userAgent,safari=/Version\/(\d+).*Safari\//.exec(ua),icon=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${n}</svg>`;
  const share=icon('<path d="M12 15V3.5M8 7l4-3.8L16 7M8 10.5H5.5V21h13V10.5H16"/>'),more=icon('<path d="M5.5 12h.01M12 12h.01M18.5 12h.01" stroke-width="3"/>'),plus=icon('<path d="M4 4h16v16H4zM12 8v8M8 12h8"/>'),done=icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
  // Browsers inside other apps have no Safari in their name, and mostly no Add to Home Screen
  const steps=/Safari\//.test(ua)&&!/Instagram|FBA[NV]|GSA\//.test(ua)?[]:[[icon('<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>'),'<b>Open this page in Safari</b>','Copy the link below and paste it there']];
  steps.push(+safari?.[1]>=26?[more,'<b>Tap the three dots</b> next to the address','Then tap Share. If you see the Share button already, tap that']:[share,'<b>Tap the Share button</b>','It is next to the address or at the bottom of the screen']);
  steps.push([plus,'<b>Choose Add to Home Screen</b>','Scroll down for it. It can be under View More'],[done,'<b>Tap Add</b>','If you see Open as Web App, leave it on']);
  $('howL').innerHTML=steps.map(([i,t,p])=>`<li>${i}<div>${t}<p>${p}</p></div></li>`).join('');$('howCopy').textContent='Copy link';$('how').showModal();
};
$('howGo').onclick=()=>$('how').close();
$('how').onclick=e=>{if(e.target===$('how'))$('how').close()};
$('howCopy').onclick=async()=>{const url=new URL('./',location.href.split(/[?#]/)[0]).href;try{await navigator.clipboard.writeText(url);$('howCopy').textContent='Copied'}catch{$('howCopy').textContent=url}};
if(ios&&!installed&&!snoozed()){
  $('inGo').textContent='Steps';box.classList.add('tap');box.hidden=false;
  box.onclick=e=>{if(!e.target.closest('button'))guide()};
}
}
