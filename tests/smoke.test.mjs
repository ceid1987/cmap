// Tests for detail maps, which show when the map is zoomed in, and for the flow of colours. Set CHROME=/path/to/chrome to use an installed browser.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {returning} from './visitor.mjs';

const root=new URL('../',import.meta.url),types={html:'text/html',json:'application/json',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,base;
before(async()=>{
  server=http.createServer(async(q,r)=>{try{const f=q.url.split('?')[0].slice(1)||'index.html';const b=await readFile(new URL('app/'+f,root));r.setHeader('content-type',types[f.split('.').pop()]??'text/plain');r.end(b)}catch{r.statusCode=404;r.end()}}).listen(0);
  await new Promise(r=>server.once('listening',r));base=`http://localhost:${server.address().port}/`;
  browser=returning(await chromium.launch({executablePath:process.env.CHROME||undefined,args:process.env.CHROME?['--no-sandbox']:[]}));
});
after(async()=>{await browser?.close();server?.close()});

const C=JSON.parse(await readFile(new URL('data/lebanon-1975-1990/conflict.json',root))),ID='lebanon-1975-1990',slug=t=>t.toLowerCase().replaceAll(' ','-');
async function open(hash='',size={width:390,height:844},options={}){
  const page=await browser.newPage({viewport:size,...options}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'#'+hash);await page.waitForSelector('html[data-ready]');return{page,errors};
}
// Opens a date of the detail map and waits until the zoom has settled
async function detail(s,size,options){const o=await open(slug(s.label),size,options);await o.page.waitForFunction(d=>window.atlas.detail()?.date===d,s.date);await o.page.waitForTimeout(1100);return o}
const state=page=>page.evaluate(()=>window.atlas.detail());

test('zooming in shows the detail map, zooming out the region again',async()=>{
  for(const size of[{width:390,height:844},{width:1280,height:800}]){
    const{page,errors}=await open('1986',size);assert.equal(await state(page),null);assert.match(await page.textContent('#what'),/ongoing conflicts/);
    const zoom=k=>page.evaluate(k=>{window.atlas.zoomTo([35.85,33.9],k)},k);
    await zoom(30);await page.waitForFunction(()=>window.atlas.detail()?.date==='1986-06');assert.match(await page.textContent('#what'),/June 1986: A country of cantons/);
    await zoom(1.5);await page.waitForFunction(()=>window.atlas.detail()===null);assert.equal(await page.locator('.front').count(),0);assert.deepEqual(errors,[]);await page.close();
  }
});
test('steps go through every date of the detail map, two in one year included',async()=>{
  const{page,errors}=await detail(C.snapshots[0]),seen=[];
  for(let i=0;i<20;i++){const d=(await state(page)).date;if(d&&d!==seen.at(-1))seen.push(d);if(await page.textContent('#when')==='1990'&&d===C.snapshots.at(-1).date)break;await page.click('#next');await page.waitForTimeout(60)}
  assert.deepEqual(seen,C.snapshots.map(s=>s.date));
  await page.click('#prev');assert.equal((await state(page)).date,C.snapshots.at(-2).date);assert.equal(await page.textContent('#when'),'1990');await page.waitForTimeout(300);assert.match(page.url(),/#mid-1990$/);
  assert.deepEqual(errors,[]);await page.close();
});
test('outside its dates a detail map shows the holders of the region, and offers its own years',async()=>{
  const{page,errors}=await open('2026');await page.evaluate(()=>window.atlas.zoomTo([35.85,33.9],30));await page.waitForFunction(()=>atlas.detail());assert.equal((await state(page)).date,null);
  await page.evaluate(()=>{location.hash='1990'});await page.waitForFunction(()=>document.querySelector('#when').textContent==='1990');assert.equal((await state(page)).date,C.snapshots.at(-1).date);assert.deepEqual(errors,[]);await page.close();
});
test('sides show their own flag, once per connected area',async()=>{
  const{page}=await detail(C.snapshots.find(s=>s.date==='1986-06')),flags=Object.fromEntries((await state(page)).groups.map(g=>[g.state,g.flag]));
  for(const s of['syria-assad','lebanese-forces','amal','lebanon'])assert.ok(flags[s],s);assert.notEqual(flags['syria-assad'],flags.amal);
  const n=(await state(page)).groups.reduce((a,g)=>a+g.towns,0);assert.equal(n,(await readFile(new URL('data/lebanon-1975-1990/control.csv',root),'utf8')).trim().split('\n').length-1);await page.close();
});
test('colours flow when land changes hands, both ways and on both levels, and not with reduced motion',async()=>{
  const at=C.snapshots.find(s=>s.date==='1982-08'),flowing=page=>page.evaluate(()=>window.atlas.progress());
  const{page,errors}=await detail(at);
  const run=async(b,up)=>{await page.waitForTimeout(400);await page.click(b);await page.waitForFunction(()=>window.atlas.progress()!=null);const a=await flowing(page);await page.waitForTimeout(700);const c=await flowing(page);assert.ok(up?c>a:c<a,`${b}: ${a} ${c}`);await page.waitForFunction(()=>window.atlas.progress()===null)};
  await run('#prev',false);await run('#next',true);
  await page.goto(base+'#1917');await page.reload();await page.waitForSelector('html[data-ready]');await run('#next',true);await run('#prev',false);assert.deepEqual(errors,[]);await page.close();
  const calm=await open('1917',undefined,{reducedMotion:'reduce'});await calm.page.click('#next');await calm.page.waitForTimeout(100);assert.equal(await flowing(calm.page),null);await calm.page.close();
});
test('tap picks a town, double tap the country, press and hold all towns of the holder',async()=>{
  const{page,errors}=await detail(C.snapshots.find(s=>s.date==='1986-06')),x=205,y=235,level=want=>page.waitForFunction(w=>!document.querySelector('#sheet').hidden&&document.querySelector('.levels [aria-pressed=true] small')?.textContent===w,want,{timeout:4000}),shut=async()=>{await page.keyboard.press('Escape');await page.waitForTimeout(450)};
  await page.mouse.click(x,y);await level('Town');assert.match(await page.textContent('#sheet'),/Who held it over time/);await shut();
  await page.mouse.dblclick(x,y);await level('Country');assert.match(await page.textContent('#sheet'),/Who held it: June 1986/);await shut();
  await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(700);await page.mouse.up();await level('Holder');assert.match(await page.textContent('#sheet'),/holds [\d,]+ of 1,611 towns in Lebanon/);assert.ok(await state(page),'the map stays zoomed in');
  assert.deepEqual(errors,[]);await page.close();
});
test('the panel follows the date and closes with Escape',async()=>{
  const{page}=await detail(C.snapshots.find(s=>s.date==='1986-06'));await page.click('#date');assert.match(await page.textContent('#shT'),/A country of cantons/);
  await page.click('#next');await page.click('#next');assert.match(await page.textContent('#shT'),/Two governments/);
  await page.keyboard.press('Escape');await page.waitForSelector('#sheet',{state:'hidden'});await page.close();
});
test('a conflict with a detail map leads to it',async()=>{
  const{page}=await open('1983');await page.click('#date');await page.click('button.row:has-text("Lebanese Civil War")');await page.click('[data-z]');await page.waitForFunction(()=>window.atlas.detail()?.date);await page.close();
});
test('no sideways overflow on phone or desktop',async()=>{
  for(const size of[{width:360,height:740},{width:1280,height:800}]){const{page}=await detail(C.snapshots[6],size);await page.click('#date');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.close()}
});
test('data files agree with each other',async()=>{
  const rows=(await readFile(new URL('data/lebanon-1975-1990/control.csv',root),'utf8')).trim().split('\n'),towns=JSON.parse(await readFile(new URL('data/lebanon-1975-1990/towns.json',root))),S=JSON.parse(await readFile(new URL('data/mena/states.json',root))).states;
  assert.equal(rows.length-1,towns.objects.towns.geometries.length);assert.deepEqual(rows[0].split(',').slice(3),C.snapshots.map(s=>s.date));
  for(const r of rows.slice(1))for(const h of r.split(',').slice(-10))assert.ok(h in S,h);
  for(const s of C.snapshots)for(const b of s.battles)assert.ok(b.source,b.name);
  assert.doesNotMatch(JSON.stringify(C),/—/);
});
test('every symbol named in the data is in the icon kit, and the map draws them',async()=>{
  const kit=JSON.parse(await readFile(new URL('app/kit/kit.json',root)));
  for(const s of C.snapshots){for(const x of[...s.battles,...s.deployments])assert.ok(x.type in kit.icons,`${x.name}: ${x.type}`);for(const m of s.movements)assert.ok(m.type in kit.movements,`${m.name}: ${m.type}`)}
  await Promise.all(C.snapshots.map(async s=>{
    const{page,errors}=await detail(s);await page.click('#info');await page.click('#teachKey');
    const drawn=await page.evaluate(()=>[...document.querySelectorAll('#legend use')].map(u=>u.getAttribute('href').slice(1)));
    for(const t of new Set([...s.battles,...s.deployments].map(x=>x.type)))assert.ok(drawn.includes('ic-'+t),`${s.label}: ${t} missing from the legend`);
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('use')].map(u=>u.getAttribute('href')).filter(h=>!document.querySelector(h))),[]);
    assert.equal(await page.locator('.mv').count(),s.movements.length);assert.deepEqual(errors,[]);await page.close()}));
});
