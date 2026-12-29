// Smoke tests for the detailed Lebanon map. Set CHROME=/path/to/chrome to use an installed browser.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const root=new URL('../',import.meta.url),types={html:'text/html',json:'application/json',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,base;
before(async()=>{
  server=http.createServer(async(q,r)=>{try{const f=q.url.split('?')[0].slice(1)||'index.html';const b=await readFile(new URL('app/'+f,root));r.setHeader('content-type',types[f.split('.').pop()]??'text/plain');r.end(b)}catch{r.statusCode=404;r.end()}}).listen(0);
  await new Promise(r=>server.once('listening',r));base=`http://localhost:${server.address().port}/`;
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:process.env.CHROME?['--no-sandbox']:[]});
});
after(async()=>{await browser?.close();server?.close()});

async function open(hash='',size={width:390,height:844}){
  const page=await browser.newPage({viewport:size}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'lebanon/index.html#'+hash);await page.waitForSelector('g.s');return{page,errors};
}

test('every date loads without errors',async()=>{
  const{page,errors}=await open('april-1975'),seen=new Set();
  for(let i=0;i<10;i++){seen.add(await page.textContent('#when'));if(i<9)await page.click('#next')}
  assert.equal(seen.size,10);assert.ok(await page.isDisabled('#next'));assert.deepEqual(errors,[]);await page.close();
});
test('the panel follows the date and closes with Escape',async()=>{
  const{page}=await open('june-1986');await page.click('#date');assert.match(await page.textContent('#shT'),/A country of cantons/);
  await page.click('#next');assert.match(await page.textContent('#shT'),/Two governments/);
  await page.keyboard.press('Escape');await page.waitForSelector('#sheet',{state:'hidden'});await page.close();
});
test('the legend lists only what is on the map',async()=>{
  const{page}=await open('april-1975');await page.click('#info');await page.waitForTimeout(900);
  assert.equal(await page.locator('#legend button').count(),2);
  await page.click('#next');await page.waitForTimeout(1200);assert.match(await page.textContent('#legend'),/Syria/);await page.close();
});
test('no sideways overflow on phone or desktop',async()=>{
  for(const size of[{width:360,height:740},{width:1280,height:800}]){const{page}=await open('june-1986',size);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.close()}
});
test('data files agree with the map',async()=>{
  const rows=(await readFile(new URL('data/lebanon-1975-1990/control.csv',root),'utf8')).trim().split('\n'),map=JSON.parse(await readFile(new URL('app/lebanon/map.json',root)));
  assert.equal(rows.length-1,map.objects.a.geometries.length);
  const c=JSON.parse(await readFile(new URL('data/lebanon-1975-1990/conflict.json',root))),ids=new Set(c.sides.map(s=>s.id));
  assert.deepEqual(rows[0].split(',').slice(3),c.snapshots.map(s=>s.date));
  for(const r of rows.slice(1))for(const h of r.split(',').slice(-10))assert.ok(ids.has(h),h);
});
test('every symbol named in the data is in the icon kit, and the map draws them',async()=>{
  const kit=JSON.parse(await readFile(new URL('app/kit/kit.json',root))),c=JSON.parse(await readFile(new URL('data/lebanon-1975-1990/conflict.json',root)));
  for(const s of c.snapshots){for(const x of[...s.battles,...s.deployments])assert.ok(x.type in kit.icons,`${x.name}: ${x.type}`);for(const m of s.movements)assert.ok(m.type in kit.movements,`${m.name}: ${m.type}`)}
  const{page,errors}=await open('april-1975');await page.click('#info');
  for(const s of c.snapshots){
    await page.waitForFunction(d=>document.querySelector('#when').textContent===d,s.label);await page.waitForTimeout(700);
    const drawn=await page.evaluate(()=>[...document.querySelectorAll('#legend use')].map(u=>u.getAttribute('href').slice(1)));
    for(const t of new Set([...s.battles,...s.deployments].map(x=>x.type)))assert.ok(drawn.includes('ic-'+t),`${s.label}: ${t} missing from the legend`);
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('use')].map(u=>u.getAttribute('href')).filter(h=>!document.querySelector(h))),[]);
    if(!await page.isDisabled('#next'))await page.click('#next');
  }
  assert.deepEqual(errors,[]);await page.close();
});
