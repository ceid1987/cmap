// Tests for the timeline of a conflict in the panel of an event, and for the route back through the panels. Set CHROME=/path/to/chrome to use an installed browser.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {when} from '../scripts/when.mjs';

const root=new URL('../',import.meta.url),types={html:'text/html',json:'application/json',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,base;
before(async()=>{
  server=http.createServer(async(q,r)=>{try{const f=q.url.split('?')[0].slice(1)||'index.html';const b=await readFile(new URL('app/'+f,root));r.setHeader('content-type',types[f.split('.').pop()]??'text/plain');r.end(b)}catch{r.statusCode=404;r.end()}}).listen(0);
  await new Promise(r=>server.once('listening',r));base=`http://localhost:${server.address().port}/`;
  browser=await chromium.launch({executablePath:process.env.CHROME||undefined,args:process.env.CHROME?['--no-sandbox']:[]});
});
after(async()=>{await browser?.close();server?.close()});

const A=JSON.parse(await readFile(new URL('app/data/mena/atlas.json',root)));
async function open(hash='',size={width:390,height:844},options={}){
  const page=await browser.newPage({viewport:size,...options}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'#'+hash);await page.waitForSelector('html[data-ready]');return{page,errors};
}

test('written dates are read as days, and an open end lasts until the date of the map',()=>{
  for(const[t,a,b,exact]of[['6 to 7 June 1982','1982-06-06','1982-06-07',true],['October 1975 to March 1976','1975-10-01','1976-03-31',false],['From mid 1983','1983-05-01','1984-03-31',false],['From 31 January 1984','1984-01-31','1984-03-31',false],['1990','1990-01-01','1990-12-31',false],['To mid 1990','1990-05-01','1990-08-31',false]])
    assert.deepEqual(when(t,'1984-03'),{from:a,to:b,exact},t);
  assert.equal(when('some time ago','1984-03'),null);
});
test('every battle of a detail map is an event with a place on a timeline',async()=>{
  const E=JSON.parse(await readFile(new URL('app/data/mena/battles.json',root))).list;
  for(const d of A.details){const D=JSON.parse(await readFile(new URL(`app/data/details/${d.id}.json`,root))),home=A.conflicts.findIndex(c=>c.detail===d.id);
    for(const s of D.snapshots)for(const b of s.battles){const e=E[b.ev];assert.ok(e,b.name);assert.ok(e[4]<=e[5]&&[e[6],...e[10]].includes(home),b.name)}}
});
test('an event shows its place on the timeline of its conflict, and the timeline leads through the others',async()=>{
  for(const size of[{width:360,height:740},{width:1280,height:800}]){
    const{page,errors}=await open('1942',size);await page.evaluate(()=>atlas.open('north-african-campaign'));
    await page.locator('#shBody button[data-m=event]').last().click();await page.waitForSelector('#reel .on');await page.waitForTimeout(700);
    const now=()=>page.evaluate(()=>{const r=document.querySelector('#along'),o=document.querySelector('.along output').textContent.split(' of ').map(Number);return{name:document.querySelector('#shT').textContent,i:o[0],n:o[1],day:+r.value,at:(r.value-r.min)/(r.max-r.min),on:[...document.querySelector('#reel').children].findIndex(e=>e.classList.contains('on'))+1,reel:Math.round(document.querySelector('#reel').scrollLeft/46)+1,year:+document.querySelector('#when').textContent,here:document.querySelector('.here').getAttribute('display'),wide:document.documentElement.scrollWidth>innerWidth}});
    const a=await now();assert.ok(a.n>20&&a.at>=0&&a.at<=1&&a.on===a.i&&a.reel===a.i&&!a.wide&&a.here!=='none',JSON.stringify(a));
    assert.equal(await page.evaluate(()=>{const r=e=>{const b=document.querySelector(e).getBoundingClientRect();return b.left+b.width/2};return Math.round(r('#reel .on')-r('#reel'))}),0,'the open event is in the middle');
    await page.evaluate(()=>{document.querySelector('#reel').scrollLeft=0});await page.waitForTimeout(1300);
    const b=await now();assert.equal(b.i,1);assert.notEqual(b.name,a.name);assert.ok(b.year<a.year&&b.day<a.day,'the map follows to the year of the event');
    await page.focus('#along');await page.keyboard.press('ArrowRight');await page.waitForTimeout(500);let c=await now();assert.equal(c.i,2);assert.equal(c.reel,2);
    await page.keyboard.press('End');await page.waitForTimeout(600);c=await now();assert.ok(c.i>c.n-3&&c.reel===c.i,JSON.stringify(c));
    // The events passed on the way are one step of the route
    await page.click('#back');await page.waitForFunction(()=>document.querySelector('#shT').textContent==='North African campaign');assert.deepEqual(errors,[]);await page.close();
  }
});
test('Back returns through every panel, with its year, place, scroll position and open lists',async()=>{
  const{page,errors}=await open('1982');const title=t=>page.waitForFunction(t=>!document.querySelector('#sheet').hidden&&document.querySelector('#shT').textContent===t,t),view=()=>page.evaluate(()=>({top:document.querySelector('#shBody').scrollTop,year:document.querySelector('#when').textContent,map:document.querySelector('.sy').getCTM&&atlas.view()}));
  await page.click('#date');assert.ok(await page.isHidden('#back'));await page.click('button.row[data-c=lebanese-civil-war]');await page.waitForTimeout(900);assert.equal(await page.textContent('#back'),'1982');
  await page.waitForSelector('#sheet details.all');await page.locator('#sheet details.all summary').click();await page.waitForTimeout(150);const row=page.locator('#sheet details.all button.row:has-text("Battle of Zahleh")');await row.scrollIntoViewIfNeeded();await page.waitForTimeout(150);const list=await view();assert.ok(list.top>300);
  const name=await row.evaluate(e=>e.querySelector('span').firstChild.textContent);await row.click();await title(name);await page.waitForTimeout(900);const event=await view();assert.notEqual(event.year,'1982');
  await page.locator('#shBody .sides button').first().click();await page.waitForTimeout(900);assert.equal(await page.textContent('#back'),name);
  await page.click('#back');await title(name);await page.waitForTimeout(700);let v=await view();assert.equal(v.year,event.year);for(const i of[0,1,2])assert.ok(Math.abs(v.map[i]-event.map[i])<.02,'the map is back in place');
  await page.goBack();await title('Lebanese Civil War');await page.waitForTimeout(700);v=await view();assert.equal(v.year,'1982');assert.ok(Math.abs(v.top-list.top)<3,`${v.top} ${list.top}`);
  await page.click('#back');await title('1982');assert.ok(await page.isHidden('#back'));
  await page.goBack();await page.waitForSelector('#sheet',{state:'hidden'});
  // Closing forgets the route, so the next panel starts a new one
  await page.click('#date');await page.click('button.row[data-c=lebanese-civil-war]');await page.waitForTimeout(300);await page.click('#x');await page.click('#date');await title('1982');assert.ok(await page.isHidden('#back'));await page.waitForTimeout(900);
  assert.equal(await page.evaluate(()=>history.state.n),1);assert.match(page.url(),/#1982$/);assert.deepEqual(errors,[]);await page.close();
});
test('a conflict shows the same timeline, and going along it opens its events',async()=>{
  for(const size of[{width:360,height:740},{width:1280,height:800}]){
    const{page,errors}=await open('1942',size);const line=()=>page.evaluate(()=>({name:document.querySelector('#shT').textContent,out:document.querySelector('.along output').textContent,top:document.querySelector('#reel').getBoundingClientRect().top,on:document.querySelectorAll('#reel .on').length}));
    await page.evaluate(()=>atlas.open('north-african-campaign'));await page.waitForSelector('#reel');await page.waitForTimeout(900);
    const a=await line();assert.equal(a.name,'North African campaign','the conflict stays open until the timeline is used');assert.match(a.out,/^\d+ events$/);assert.equal(a.on,0);
    await page.evaluate(()=>{window.kept=document.querySelector('#reel');kept.scrollLeft+=46*3});await page.waitForTimeout(1300);
    const b=await line();assert.notEqual(b.name,a.name);assert.match(b.out,/^\d+ of \d+$/);assert.equal(b.on,1);assert.ok(Math.abs(b.top-a.top)<=1,'the timeline does not move under the finger');assert.ok(await page.evaluate(()=>kept===document.querySelector('#reel')));
    await page.click('#back');await page.waitForFunction(()=>document.querySelector('#shT').textContent==='North African campaign');await page.waitForTimeout(600);assert.equal((await line()).on,0);assert.equal(await page.textContent('#when'),'1942');assert.ok(await page.isHidden('#back'));
    assert.deepEqual(errors,[]);await page.close();
  }
});
test('every conflict that lasted into another year has a timeline, with or without events',async()=>{
  const{page,errors}=await open('1920'),yr=s=>+s.slice(0,4);await page.evaluate(()=>atlas.open('north-african-campaign'));await page.waitForSelector('#reel');
  const got=await page.evaluate(()=>atlas.conflicts.map(c=>{atlas.open(c.id);const r=document.querySelector('#along'),y=d=>new Date(d*864e5).getUTCFullYear();return{id:c.id,line:r&&[y(+r.min),y(+r.max)],reel:!!document.querySelector('#reel'),out:document.querySelector('.along output')?.textContent}}));
  for(const g of got){const c=A.conflicts.find(c=>c.id===g.id),a=yr(c.from),b=c.to?yr(c.to):yr(A.asOf);if(a!==b)assert.ok(g.line,g.id);if(g.line)assert.ok(g.line[0]<=a&&g.line[0]>=a-3&&g.line[1]>=b&&g.line[1]<=b+3,`${g.id} ${g.line} ${a} ${b}`)}
  const bare=got.find(g=>g.line&&!g.reel&&/^\d{4}$/.test(g.out)),c=A.conflicts.find(c=>c.id===bare.id);await page.evaluate(i=>atlas.open(i),bare.id);await page.focus('#along');await page.keyboard.press('End');await page.waitForTimeout(200);
  assert.equal(+await page.textContent('#when'),c.to?yr(c.to):yr(A.asOf));assert.deepEqual(errors,[]);await page.close();
});
