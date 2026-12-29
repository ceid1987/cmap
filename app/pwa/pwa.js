// Offline support and the install prompt. Independent of the map code.
{
const $=i=>document.getElementById(i),box=$('install'),KEY='conflict-atlas:install-dismissed',SNOOZE=14*864e5;

// sw.js only exists in the built site (see scripts/build-site.mjs), so development is never cached
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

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
