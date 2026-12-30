// Tests the built site in dist/, served under a subfolder as on GitHub Pages.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {returning} from './visitor.mjs';

const dist=new URL('../dist/',import.meta.url),types={html:'text/html',json:'application/json',webmanifest:'application/manifest+json',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2'};
const IPHONE='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
let server,browser,base,release='';
before(async()=>{
  server=http.createServer(async(q,r)=>{try{const p=q.url.split('?')[0];if(!p.startsWith('/cmap/'))throw 0;const f=p.slice(6)||'index.html',b=f==='sw.js'?(await readFile(new URL(f,dist),'utf8')).replace("CACHE=PREFIX+'",m=>m+release):await readFile(new URL(f,dist));r.setHeader('content-type',types[f.split('.').pop()]??'text/plain');r.end(b)}catch{r.statusCode=404;r.end()}}).listen(0);
  await new Promise(r=>server.once('listening',r));base=`http://localhost:${server.address().port}/cmap/`;
  browser=returning(await chromium.launch({executablePath:process.env.CHROME||undefined,args:process.env.CHROME?['--no-sandbox']:[]}));
});
after(async()=>{await browser?.close();server?.closeAllConnections();server?.close()});

// Headless browsers do not reliably offer installation, so the browser's event is simulated
const offer=(page,outcome)=>page.evaluate(o=>{const e=new Event('beforeinstallprompt',{cancelable:true});e.prompt=async()=>{window.prompted=true};e.userChoice=Promise.resolve({outcome:o});dispatchEvent(e)},outcome);
const open=async(options={})=>{const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block',...options}),page=await context.newPage();await page.goto(base);await page.waitForSelector('html[data-ready]');return{context,page}};

test('the map opens with no connection after one visit, using only our own files',async()=>{
  const context=await browser.newContext(),page=await context.newPage(),outside=[];
  page.on('request',r=>{if(!r.url().startsWith(base))outside.push(r.url())});
  await page.goto(base);await page.evaluate(()=>navigator.serviceWorker.ready);
  await context.setOffline(true);await page.goto(base+'?from=home#1986');await page.waitForSelector('html[data-ready]');assert.equal(await page.textContent('#when'),'1986');
  await page.goto(base+'lebanon/index.html#june-1986');await page.waitForFunction(()=>window.atlas?.detail()?.date==='1986-06');assert.deepEqual(outside,[]);await context.close();
});
test('the browser finds nothing wrong with the manifest or icons',async()=>{
  const{context,page}=await open({serviceWorkers:'allow'}),cdp=await context.newCDPSession(page);
  const m=await cdp.send('Page.getAppManifest');assert.ok(m.url.endsWith('/cmap/manifest.webmanifest'));assert.deepEqual(m.errors,[]);
  const bad=(await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.filter(e=>e.errorId!=='in-incognito');assert.deepEqual(bad,[]);
  for(const i of JSON.parse(m.data).icons)assert.equal((await page.request.get(new URL(i.src,m.url).href)).status(),200);
  await context.close();
});
test('the install prompt appears and opens the browser dialog',async()=>{
  const{context,page}=await open();assert.ok(await page.isHidden('#install'));
  await offer(page,'accepted');await page.click('#inGo');assert.ok(await page.evaluate(()=>window.prompted));assert.ok(await page.isHidden('#install'));await context.close();
});
test('Not now is remembered',async()=>{
  const{context,page}=await open();await offer(page);await page.click('#inX');assert.ok(await page.isHidden('#install'));
  await page.reload();await offer(page);assert.ok(await page.isHidden('#install'));await context.close();
});
test('iPhone: tapping the prompt opens the steps for that browser, and there is none once installed',async()=>{
  const now=IPHONE.replace('Version/18.0','Version/26.1'),inApp=IPHONE.replace(/ Version.*/,' Mobile/15E148');
  for(const[userAgent,tap,first,count]of[[IPHONE,'#inGo','Tap the Share button',3],[now,'#inP','Tap the three dots',3],[inApp,'#inT','Open this page in Safari',4]]){
    const{context,page}=await open({userAgent,hasTouch:true,isMobile:true,viewport:{width:320,height:568}});assert.ok((await page.locator('#inP').boundingBox()).width>50,'the text has room');await page.tap(tap);assert.ok(await page.isVisible('#how'));
    const li=await page.locator('#how li').allTextContents();assert.equal(li.length,count);assert.ok(li[0].startsWith(first),li[0]);assert.match(li.at(-2),/Add to Home Screen/);
    const r=await page.locator('#how').boundingBox();assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=320&&r.y+r.height<=568,JSON.stringify(r));
    await page.tap('#howGo');assert.ok(await page.isHidden('#how'));assert.ok(await page.isVisible('#install'));
    await page.tap('#inP');await page.touchscreen.tap(160,4);assert.ok(await page.isHidden('#how'));
    await page.tap('#inX');assert.ok(await page.isHidden('#install'));assert.ok(await page.isHidden('#how'));await context.close();
  }
  const context=await browser.newContext({userAgent:IPHONE,serviceWorkers:'block'}),page=await context.newPage();
  await page.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));await page.goto(base);await page.waitForSelector('html[data-ready]');assert.ok(await page.isHidden('#install'));await context.close();
});
test('the install prompt never covers the legend, side panel or buttons',async()=>{
  for(const width of[360,390,800,1280])for(const at of['','#june-1986']){
    const{context,page}=await open({viewport:{width,height:800}});if(at){await page.goto('about:blank');await page.goto(base+at);await page.waitForFunction(()=>window.atlas?.detail()?.date)}await offer(page);
    const hit=(a,b)=>page.evaluate(([a,b])=>{const[p,q]=[a,b].map(s=>document.querySelector(s).getBoundingClientRect());return p.width>0&&q.width>0&&p.left<q.right&&q.left<p.right&&p.top<q.bottom&&q.top<p.bottom},[a,b]);
    assert.equal(await hit('#install','#info'),false,`info ${width}`);
    await page.click('#date');await page.waitForSelector('#sheet:not([hidden])');assert.equal(await hit('#install','#sheet'),false,`sheet ${width}`);
    await page.click('#info');assert.ok(await page.isHidden('#install'));await context.close();
  }
});
// Publishes a new version while the app is open. A mark on the page shows whether it reloaded
const comeBack=page=>page.evaluate(()=>{window.old=true;document.dispatchEvent(new Event('visibilitychange'))});
const start=async()=>{release='';const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();await page.goto(base+'#1986');await page.waitForSelector('html[data-ready]');await page.waitForFunction(()=>navigator.serviceWorker.controller);return{context,page}};
const reloaded=async page=>{await page.waitForFunction(()=>!window.old&&document.querySelector('html[data-ready]'));assert.equal(await page.textContent('#when'),'1986')};
test('a new version loads by itself when the app comes back to the front',async()=>{
  const{context,page}=await start();await page.waitForTimeout(300);release='b';await comeBack(page);await reloaded(page);await context.close();
});
test('a new version never interrupts someone using the map',async()=>{
  const{context,page}=await start();release='c';await comeBack(page);await page.keyboard.press('Shift');
  await page.waitForSelector('#update:not([hidden])');assert.ok(await page.evaluate(()=>window.old));await page.click('#upGo');await reloaded(page);await context.close();
});
test('Refresh app reloads, with and without a new version or a connection',async()=>{
  const{context,page}=await start();
  for(const step of['same','new','offline']){
    if(step==='new')release='d';if(step==='offline')await context.setOffline(true);
    await page.evaluate(()=>{window.old=true});await page.click('#date');await page.click('[data-refresh]');await reloaded(page);
  }
  await context.close();
});
