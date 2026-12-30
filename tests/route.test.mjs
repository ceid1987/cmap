// Tests for the timeline of a conflict in the panel of an event, and for the route back through the panels. Set CHROME=/path/to/chrome to use an installed browser.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {returning} from './visitor.mjs';
import {when} from '../scripts/when.mjs';

const root=new URL('../',import.meta.url),types={html:'text/html',json:'application/json',js:'text/javascript',css:'text/css',svg:'image/svg+xml'};
let server,browser,base;
before(async()=>{
  server=http.createServer(async(q,r)=>{try{const f=q.url.split('?')[0].slice(1)||'index.html';const b=await readFile(new URL('app/'+f,root));r.setHeader('content-type',types[f.split('.').pop()]??'text/plain');r.end(b)}catch{r.statusCode=404;r.end()}}).listen(0);
  await new Promise(r=>server.once('listening',r));base=`http://localhost:${server.address().port}/`;
  browser=returning(await chromium.launch({executablePath:process.env.CHROME||undefined,args:process.env.CHROME?['--no-sandbox']:[]}));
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
    const now=()=>page.evaluate(()=>{const r=document.querySelector('#shBody #along'),o=document.querySelector('.along output').textContent.split(' of ').map(Number);return{name:document.querySelector('#shT').textContent,i:o[0],n:o[1],day:+r.value,at:(r.value-r.min)/(r.max-r.min),on:[...document.querySelector('#reel').children].findIndex(e=>e.classList.contains('on'))+1,reel:Math.round(document.querySelector('#reel').scrollLeft/46)+1,year:+document.querySelector('#when').textContent,here:document.querySelector('.here').getAttribute('display'),wide:document.documentElement.scrollWidth>innerWidth}});
    const a=await now();assert.ok(a.n>20&&a.at>=0&&a.at<=1&&a.on===a.i&&a.reel===a.i&&!a.wide&&a.here!=='none',JSON.stringify(a));
    assert.equal(await page.evaluate(()=>{const r=e=>{const b=document.querySelector(e).getBoundingClientRect();return b.left+b.width/2};return Math.round(r('#reel .on')-r('#reel'))}),0,'the open event is in the middle');
    await page.evaluate(()=>{document.querySelector('#reel').scrollLeft=0});await page.waitForTimeout(1300);
    const b=await now();assert.equal(b.i,1);assert.notEqual(b.name,a.name);assert.ok(b.year<a.year&&b.day<a.day,'the map follows to the year of the event');
    await page.focus('#along');await page.keyboard.press('ArrowRight');await page.waitForTimeout(500);let c=await now();assert.equal(c.i,2);assert.equal(c.reel,2);assert.equal(await page.evaluate(()=>document.activeElement.id),'along','the slider keeps the focus');
    await page.keyboard.press('End');await page.waitForTimeout(600);c=await now();assert.ok(c.i===c.n&&c.reel===c.i,JSON.stringify(c));assert.ok(await page.isDisabled('#next'));
    // The events passed on the way are one step of the route
    await page.click('#back');await page.waitForFunction(()=>document.querySelector('#shT').textContent==='North African campaign');assert.deepEqual(errors,[]);await page.close();
  }
});
test('Back returns through every panel, with its year, place, scroll position and open lists',async()=>{
  const{page,errors}=await open('1982');const title=t=>page.waitForFunction(t=>!document.querySelector('#sheet').hidden&&document.querySelector('#shT').textContent===t,t),view=()=>page.evaluate(()=>({top:document.querySelector('#shBody').scrollTop,year:document.querySelector('#when').textContent,map:document.querySelector('.sy').getCTM&&atlas.view()}));
  await page.click('#date');assert.ok(await page.isHidden('#back'));await page.click('button.row[data-c=lebanese-civil-war]');await page.waitForTimeout(900);assert.equal(await page.textContent('#back'),'Ongoing conflicts - 1982');
  await page.waitForSelector('#sheet details.all');await page.locator('#sheet details.all summary').click();await page.waitForTimeout(150);const row=page.locator('#sheet details.all button.row:has-text("Battle of Zahleh")');await row.scrollIntoViewIfNeeded();await page.waitForTimeout(150);const list=await view();assert.ok(list.top>300);
  const name=await row.evaluate(e=>e.querySelector('span').firstChild.textContent);await row.click();await title(name);await page.waitForTimeout(900);const event=await view();assert.notEqual(event.year,'1982');
  await page.locator('#shBody .sides button').first().click();await page.waitForTimeout(900);assert.equal(await page.textContent('#back'),name);
  await page.click('#back');await title(name);await page.waitForTimeout(700);let v=await view();assert.equal(v.year,event.year);for(const i of[0,1,2])assert.ok(Math.abs(v.map[i]-event.map[i])<.02,'the map is back in place');
  await page.goBack();await title('Lebanese Civil War');await page.waitForTimeout(700);v=await view();assert.equal(v.year,'1982');assert.ok(Math.abs(v.top-list.top)<3,`${v.top} ${list.top}`);
  await page.click('#back');await title('6 ongoing conflicts');assert.ok(await page.isHidden('#back'));
  await page.goBack();await page.waitForSelector('#sheet',{state:'hidden'});
  // Closing forgets the route, so the next panel starts a new one
  await page.click('#date');await page.click('button.row[data-c=lebanese-civil-war]');await page.waitForTimeout(300);await page.click('#x');await page.click('#watchX');await page.click('#date');await title('6 ongoing conflicts');assert.ok(await page.isHidden('#back'));await page.waitForTimeout(900);
  assert.equal(await page.evaluate(()=>history.state.n),1);assert.match(page.url(),/#1982$/);assert.deepEqual(errors,[]);await page.close();
});
test('a conflict shows the same timeline, and going along it opens its events',async()=>{
  for(const size of[{width:360,height:740},{width:1280,height:800}]){
    const{page,errors}=await open('1942',size);const line=()=>page.evaluate(()=>({name:document.querySelector('#shT').textContent,out:document.querySelector('.along output').textContent,on:document.querySelectorAll('#reel .on').length}));
    await page.evaluate(()=>atlas.open('north-african-campaign'));await page.waitForSelector('#reel');await page.waitForTimeout(900);
    const a=await line();assert.equal(a.name,'North African campaign','the conflict stays open until the timeline is used');assert.match(a.out,/^\d+ events$/);assert.equal(a.on,0);
    await page.evaluate(()=>{document.querySelector('#reel').scrollLeft+=46*3});await page.waitForTimeout(1300);
    const b=await line();assert.notEqual(b.name,a.name);assert.match(b.out,/^\d+ of \d+$/);assert.equal(b.on,1);
    await page.click('#back');await page.waitForFunction(()=>document.querySelector('#shT').textContent==='North African campaign');await page.waitForTimeout(600);assert.equal((await line()).on,0);assert.equal(await page.textContent('#when'),'1942');assert.ok(await page.isHidden('#back'));
    assert.deepEqual(errors,[]);await page.close();
  }
});
test('every conflict that lasted into another year has a timeline, with or without events',async()=>{
  const{page,errors}=await open('1920'),yr=s=>+s.slice(0,4);await page.evaluate(()=>atlas.open('north-african-campaign'));await page.waitForSelector('#reel');
  const got=await page.evaluate(()=>atlas.conflicts.map(c=>{atlas.open(c.id);const r=document.querySelector('#along'),y=d=>new Date(d*864e5).getUTCFullYear();return{id:c.id,line:r&&[y(+r.min),y(+r.max)],reel:document.querySelector('#bar').classList.contains('events'),out:document.querySelector('.along output')?.textContent}}));
  for(const g of got){const c=A.conflicts.find(c=>c.id===g.id),a=yr(c.from),b=c.to?yr(c.to):yr(A.asOf);if(a!==b)assert.ok(g.line,g.id);if(g.line)assert.ok(g.line[0]<=a&&g.line[0]>=a-3&&g.line[1]>=b&&g.line[1]<=b+3,`${g.id} ${g.line} ${a} ${b}`)}
  const bare=got.find(g=>g.line&&!g.reel&&/^\d{4}$/.test(g.out)),c=A.conflicts.find(c=>c.id===bare.id);await page.evaluate(i=>atlas.open(i),bare.id);await page.focus('#along');await page.keyboard.press('End');await page.waitForTimeout(200);
  assert.equal(+await page.textContent('#when'),c.to?yr(c.to):yr(A.asOf));assert.deepEqual(errors,[]);await page.close();
});

test('with a conflict open the bar steps from event to event in order of date, and closing it brings the years back',async()=>{
  for(const size of[{width:360,height:740},{width:1280,height:800}]){
    const{page,errors}=await open('1942',size),E=JSON.parse(await readFile(new URL('app/data/mena/battles.json',root))).list,name=()=>page.textContent('#shT'),day=n=>E.filter(e=>e[1]===n).map(e=>e[4]);
    assert.equal(await page.getAttribute('#next','aria-label'),'Next year');await page.evaluate(()=>atlas.open('north-african-campaign'));await page.waitForSelector('#bar.events');
    assert.equal(await page.getAttribute('#next','aria-label'),'Next event');assert.match(await page.textContent('#what'),/^\d+ events$/);assert.ok(await page.isHidden('#ruler'));
    await page.click('#next');let last=await name();assert.notEqual(last,'North African campaign');
    for(let i=0;i<5;i++){await page.click('#next');const n=await name();assert.notEqual(n,last);assert.ok(day(n).some(b=>day(last).some(a=>a<=b)),`${last} before ${n}`);last=n}
    await page.waitForTimeout(500);assert.equal(await page.textContent('#when'),'1942');assert.ok(!(await page.textContent('#what')).includes('1942'),'the year stands below the day');
    await page.click('#prev');assert.notEqual(await name(),last);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    // Dragging the timeline of the panel names the events on the way, and opens one on release
    await page.click('#back');await page.waitForTimeout(700);await page.locator('#along').scrollIntoViewIfNeeded();const r=await page.locator('#along').boundingBox(),y=r.y+r.height/2;await page.mouse.move(r.x+r.width*.3,y);await page.mouse.down();await page.mouse.move(r.x+r.width*.6,y,{steps:5});
    assert.equal(await name(),'North African campaign');const over=await page.textContent('.along output');await page.mouse.up();await page.waitForFunction(n=>document.querySelector('#shT').textContent===n,over);
    await page.waitForTimeout(400);await page.click('#x');await page.click('#watchX');await page.waitForTimeout(300);assert.ok(await page.isVisible('#ruler'));const was=+await page.textContent('#when');await page.click('#next');assert.equal(+await page.textContent('#when'),was+1);assert.deepEqual(errors,[]);await page.close();
  }
});
test('the panel of a conflict goes from its name to its description, its sides and its timeline',async()=>{
  const{page,errors}=await open('1982');await page.evaluate(()=>atlas.open('lebanese-civil-war'));await page.waitForSelector('#along');
  for(const id of['lebanese-civil-war','syrian-civil-war','north-african-campaign','six-day-war']){await page.evaluate(i=>atlas.open(i),id);const c=A.conflicts.find(c=>c.id===id);
    const at=await page.evaluate(t=>{const b=document.querySelector('#shBody'),n=[...b.querySelectorAll('*')],i=f=>n.findIndex(f);return[i(e=>e.id==='shT'),i(e=>e.textContent===t),i(e=>e.className==='sides'),i(e=>e.id==='along'),i(e=>e.className==='row')]},c.summary);
    assert.ok(at.every((v,i)=>v>=0&&(!i||v>at[i-1])),`${id} ${at}`);const want=c.victims??c.between??c.parties;assert.equal(await page.locator('#shBody .sides button').count(),want.length)}
  assert.deepEqual(errors,[]);await page.close();
});
test('the open list of conflicts leaves only the arrow above the year',async()=>{
  const{page}=await open('1982');const top=()=>page.evaluate(()=>document.querySelector('#when').getBoundingClientRect().top),a=await top();assert.ok(await page.isVisible('#what'));
  await page.click('#date');assert.ok(await page.isHidden('#what'));assert.ok(await page.isVisible('#date .ic'));assert.equal(await top(),a,'the year stays in place');await page.click('#date');assert.ok(await page.isVisible('#what'));await page.close();
});
test('wars with many sides name them, and names shared by unrelated groups are kept apart',async()=>{
  for(const c of A.conflicts)if(c.parties)assert.ok(c.parties.length>1&&c.parties.every(s=>A.states[s]&&!A.states[s].group),c.id);
  const E=JSON.parse(await readFile(new URL('app/data/mena/battles.json',root))).list,at=id=>{const i=A.conflicts.findIndex(c=>c.id===id);return E.filter(e=>e[6]===i)};
  assert.ok(!at('syrian-civil-war').some(e=>e[8].includes('splm-n')||e[8].includes('fatah')));assert.ok(!at('second-sudanese-civil-war').some(e=>e[8].includes('sdf')));assert.ok(at('yemeni-civil-war').filter(e=>e[8].join()==='houthi,yemen').length>300);
});

const state=page=>page.evaluate(()=>({open:!document.querySelector('#sheet').hidden,title:document.querySelector('#shT')?.textContent,back:document.querySelector('#back').hidden?null:document.querySelector('#back').textContent,watch:document.querySelector('#watch').hidden?null:document.querySelector('#watchGo').textContent,events:document.querySelector('#bar').classList.contains('events'),what:document.querySelector('#what').checkVisibility()?document.querySelector('#what').textContent:'',year:document.querySelector('#when').textContent,dim:document.querySelectorAll('.sy .other').length}));
test('from the list to a conflict, which stays in focus while its panel is hidden',async()=>{
  for(const size of[{width:390,height:844},{width:1280,height:800}]){
    const{page,errors}=await open('',size),now=()=>state(page),wait=ms=>page.waitForTimeout(ms),words=await page.textContent('#what'),name='Yemeni civil war';
    await page.click('#date');await wait(600);let v=await now();assert.equal(v.title,words,'the words above the year are the heading now');assert.equal(v.what,'');
    await page.click(`button.row:has-text("${name}")`);await page.waitForFunction(()=>document.querySelector('#bar').classList.contains('events'));await wait(900);v=await now();
    assert.deepEqual([v.title,v.back,v.watch],[name,'Ongoing conflicts - 2026',null]);assert.doesNotMatch(v.what,/ongoing/);assert.ok(v.dim>0,'other conflicts step back');assert.equal(await page.isVisible('#date .ic'),false);
    await page.click('#x');await wait(500);v=await now();assert.deepEqual([v.open,v.watch,v.events],[false,`Watching: ${name}`,true]);
    const mid=await page.evaluate(()=>{const r=document.querySelector('#watch').getBoundingClientRect();return Math.abs(r.left+r.width/2-innerWidth/2)});assert.ok(mid<1);
    // The events go on without the panel, and the map follows them
    const from=await page.evaluate(()=>atlas.view());await page.click('#prev');await wait(1200);v=await now();assert.ok(!v.open&&v.watch&&v.title!==name&&v.what.endsWith(v.title),JSON.stringify(v));assert.notDeepEqual(await page.evaluate(()=>atlas.view()),from);
    const event=v.title;await page.click('#watchGo');await wait(400);v=await now();assert.deepEqual([v.open,v.title,v.watch],[true,event,null]);
    // A side opened on the way leads back to the conflict in focus, without its panel
    await page.click('#back');await page.waitForFunction(n=>document.querySelector('#shT').textContent===n,name);await wait(700);await page.locator('#shBody .sides button').first().click();await wait(700);assert.equal((await now()).events,false);
    await page.click('#x');await page.waitForFunction(()=>!document.querySelector('#watch').hidden);v=await now();assert.deepEqual([v.open,v.title,v.events],[false,name,true]);
    await page.click('#date');await wait(400);await page.click('#back');await page.waitForFunction(t=>document.querySelector('#shT').textContent===t,words);await wait(500);v=await now();assert.deepEqual([v.back,v.dim,v.events],[null,0,false]);
    await page.click('#x');await wait(600);v=await now();assert.deepEqual([v.open,v.watch,v.what],[false,null,words]);assert.equal(await page.locator('.ghost').count(),0);assert.deepEqual(errors,[]);await page.close();
  }
});
test('the button in the corner returns to today with nothing in focus and the whole map',async()=>{
  const{page,errors}=await open('1942'),first=await page.evaluate(()=>atlas.view());await page.evaluate(()=>atlas.open('north-african-campaign'));await page.waitForTimeout(900);await page.click('#x');await page.waitForTimeout(400);assert.ok((await state(page)).watch);
  await page.click('#home');await page.waitForTimeout(1200);const v=await state(page),at=await page.evaluate(()=>atlas.view());assert.deepEqual([v.open,v.watch,v.events,v.dim,v.year],[false,null,false,0,'2026']);for(const i of[0,1,2])assert.ok(Math.abs(at[i]-first[i])<.01);
  assert.match(page.url(),/#2026$/);assert.ok(await page.evaluate(()=>{const r=e=>document.querySelector(e).getBoundingClientRect(),a=r('#home'),b=r('#info');return a.left===innerWidth-b.right&&a.top===b.top&&a.width>=44}));assert.deepEqual(errors,[]);await page.close();
});
test('pulling a panel down hides it, and a short pull or a scrolled list does not',async()=>{
  const{page,errors}=await open('',{width:390,height:844},{hasTouch:true,isMobile:true}),cdp=await page.context().newCDPSession(page);
  const pull=async(e,far)=>{const b=await page.locator(e).first().boundingBox(),x=b.x+30,y=b.y+b.height/2,t=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y==null?[]:[{x,y}]});await t('touchStart',y);for(let d=8;d<=far;d+=12){await t('touchMove',y+d);await page.waitForTimeout(16)}await page.waitForTimeout(far<80?500:0);await t('touchEnd');await page.waitForTimeout(700)};
  await page.evaluate(()=>atlas.open('syrian-civil-war'));await page.waitForSelector('#bar.events');await page.waitForTimeout(900);
  await pull('#shT',40);assert.ok((await state(page)).open,'a short pull springs back');assert.equal(await page.evaluate(()=>document.querySelector('#sheet').style.transform),'');
  await page.evaluate(()=>{document.querySelector('#shBody').scrollTop=300});await pull('#shBody h3:has-text("Battles and attacks")',140);assert.ok((await state(page)).open,'a scrolled panel scrolls');
  await page.evaluate(()=>{document.querySelector('#shBody').scrollTop=0});await pull('#shT',140);const v=await state(page);assert.deepEqual([v.open,v.watch],[false,'Watching: Syrian civil war']);assert.deepEqual(errors,[]);await page.close();
});
