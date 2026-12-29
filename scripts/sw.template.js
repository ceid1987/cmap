// Filled in by scripts/build-site.mjs. Each build has its own cache, so files from two versions never mix.
// Caches are shared by every site on the same github.io address: only touch ones with our prefix.
const PREFIX='conflict-atlas-',CACHE=PREFIX+'__VERSION__',FILES=__FILES__;

self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));
  await self.skipWaiting();
})()));

self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith(PREFIX)&&k!==CACHE)await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch',e=>{
  const {request:r}=e;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  e.respondWith((async()=>(await (await caches.open(CACHE)).match(r,{ignoreSearch:true}))??fetch(r))());
});
