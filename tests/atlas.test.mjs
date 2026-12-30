// Tests for the year by year map. Set CHROME=/path/to/chrome to use an installed browser.
import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {chromium} from 'playwright';
import {returning} from './visitor.mjs';

const root=new URL('../',import.meta.url),types={html:'text/html',json:'application/json',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'};
let server,browser,base,A,tmp;
before(async()=>{
  tmp=await mkdtemp(path.join(os.tmpdir(),'atlas-'));const file=path.join(tmp,'atlas.json');
  execFileSync(process.execPath,[new URL('scripts/build-atlas.mjs',root).pathname,'--out='+file]);const atlas=await readFile(file);A=JSON.parse(atlas);
  server=http.createServer(async(q,r)=>{try{const f=q.url.split('?')[0].slice(1)||'index.html',b=f==='data/mena/atlas.json'?atlas:await readFile(new URL('app/'+f,root));r.setHeader('content-type',types[f.split('.').pop()]??'text/plain');r.end(b)}catch{r.statusCode=404;r.end()}}).listen(0);
  await new Promise(r=>server.once('listening',r));base=`http://localhost:${server.address().port}/`;
  browser=returning(await chromium.launch({executablePath:process.env.CHROME||undefined,args:process.env.CHROME?['--no-sandbox']:[]}));
});
after(async()=>{await browser?.close();server?.close();await rm(tmp,{recursive:true,force:true})});
const open=async(hash='',size={width:390,height:844})=>{const page=await browser.newPage({viewport:size}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>r.status()>=400&&errors.push(r.url()));await page.goto(base+hash);await page.waitForSelector('html[data-ready]');return{page,errors}};
const cells=JSON.parse(await readFile(new URL('app/data/mena/cells.json',root))).objects.cells.geometries.map(g=>g.properties);
const holder=(c,n,y)=>{const i=cells.findIndex(p=>p.c===c&&p.n===n);assert.ok(i>=0,n);return A.runs[i].findLast(r=>r[0]<=y).slice(1,3).join()};

test('every year draws without errors',async()=>{
  const{page,errors}=await open('#1900');
  for(let y=1900;y<=2026;y++){assert.equal(await page.textContent('#when'),String(y));if(y<2026){await page.keyboard.press('ArrowRight');if(y%6===0)await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)))}}
  assert.ok(await page.isDisabled('#next'));assert.deepEqual(errors,[]);await page.close();
});
test('scrolling the ruler changes the year',async()=>{
  const{page}=await open('#1950');await page.waitForTimeout(250);
  await page.evaluate(()=>document.querySelector('#ruler').scrollLeft+=14*10);await page.waitForFunction(()=>document.querySelector('#when').textContent==='1960');
  await page.focus('#ruler');await page.keyboard.press('PageUp');await page.waitForFunction(()=>document.querySelector('#when').textContent==='1970');
  assert.equal(await page.getAttribute('#ruler','aria-valuenow'),'1970');await page.waitForTimeout(400);assert.equal(new URL(page.url()).hash,'#1970');await page.close();
});
test('the year panel lists conflicts with what changed in each, and a conflict opens',async()=>{
  const{page}=await open('#1967'),row=n=>page.textContent(`button.row:has-text("${n}")`);await page.click('#date');
  assert.doesNotMatch(await page.textContent('#sheet'),/What changed hands/);assert.match(await row('Six-Day War'),/Sinai: from Egypt to Israel.*Golan Heights: from Syria to Israel.*Outcome: Israeli victory/s);assert.match(await row('War of Attrition'),/No change of control recorded/);
  await page.evaluate(()=>location.hash='#1962');await page.waitForFunction(()=>/Algeria: own government, no longer under France/.test(document.querySelector('button.row[data-c=algerian-war]')?.textContent));
  await page.click('button.row:has-text("Algerian War")');const t=await page.textContent('#sheet');assert.match(t,/1 November 1954 to 19 March 1962/);assert.match(t,/What changed.*Algerian victory/s);
  await page.keyboard.press('Escape');assert.ok(await page.isHidden('#sheet'));await page.close();
});
test('changes of control find their conflict from the data alone, also in a conflict that is new',async()=>{
  const{changes}=await import('../scripts/changes.mjs'),box=(x,y,n)=>({properties:{c:x<5?'AAA':'BBB',n},geometry:{type:'Polygon',coordinates:[[[x,y],[x+1,y],[x+1,y+1],[x,y+1],[x,y]]]}}),
    states={a:{},b:{},rebels:{base:'AAA'}},countries={AAA:{name:'Aland',own:[['a','1900-01-01']]},BBB:{name:'Bland',own:[['b','1900-01-01']]}},rec=(state,from,to,source)=>({state,from,to,source}),
    control=[rec('b','2001-03-01','','Treaty'),rec('rebels','2003-05-01','','Some article'),rec('b','2010-01-01','','Lease')],
    runs=[[[2000,'a','own',-1],[2001,'b','occupied',0]],[[2000,'a','own',-1],[2003,'rebels','contested',1]],[[2000,'a','own',-1],[2010,'b','rule',2]],[[2000,'b','own',-1]]],
    war=(id,between,from,to,at=[1.5,1.5])=>({id,between,from,to,at,source:id}),conflicts=[war('border-war',['a','b'],'2001-01-10','2001-06-01'),war('rising',['rebels','a'],'2002-02-01',null),war('elsewhere',['rebels','b'],'2001-01-01','2004-01-01',[8,1])],
    r=changes({features:[box(1,1,'West'),box(2,1,'East'),box(3,1,'Port'),box(8,1,'Far')],runs,control,conflicts,events:[],states,countries,years:[2000,2012],asOf:'2012-06-01'});
  assert.deepEqual(Object.keys(r.result),['border-war','rising']);assert.deepEqual(r.result['border-war'][0].slice(0,7),[2001,'AAA','West','a','own','b','occupied']);assert.equal(r.result.rising[0][2],'East');assert.equal(r.loose.length,1,'a lease in peacetime belongs to no war');
});
test('icons use two different colours for two sides, one for victims or many sides, and never a flag',async()=>{
  for(const y of[1920,1956,1973,1983,2014,2026]){
    const{page}=await open('#'+y);const got=await page.evaluate(()=>[...document.querySelectorAll('g.s')].filter(g=>!g.__data__.m[1]).map(g=>({id:g.__data__.m[0].id,fills:[...g.querySelectorAll('g[clip-path] rect')].map(r=>r.getAttribute('fill')),flags:g.querySelectorAll('image').length})));
    for(const g of got){const c=A.conflicts.find(c=>c.id===g.id);assert.equal(g.flags,0);assert.equal(g.fills.length,c.between?2:c.victims?.length??1,g.id);assert.equal(new Set(g.fills).size,g.fills.length,`${g.id}: ${g.fills}`);for(const f of g.fills)assert.ok(Object.values(A.palette).includes(f),`${g.id}: ${f}`)}
    await page.close();
  }
});
test('control is right in years that are not in doubt',()=>{
  for(const[c,n,y,want]of[['EGY','Al Qahirah',1910,'britain,protectorate'],['EGY','Al Qahirah',1922,'egypt,own'],['LBY','Benghazi',1951,'libya,own'],['SDS','Central Equatoria',2010,'sudan,rule'],['SDS','Central Equatoria',2011,'south-sudan,own'],['PSX','West Bank',1960,'jordan,occupied'],['PSX','West Bank',1967,'israel,occupied'],["EGY","Janub Sina'",1981,'israel,occupied'],["EGY","Janub Sina'",1982,'egypt,own'],['KWT','Kuwait',1990,'iraq,occupied'],['KWT','Kuwait',1991,'kuwait,own'],['IRQ','Ninawa',2015,'is,occupied'],['CYP','Northern Cyprus',1974,'turkey,occupied'],['TUR','Hatay',1938,'hatay,rule'],['TUR','Hatay',1939,'turkey,own'],['TUR','Izmir',1921,'greece,occupied']])assert.equal(holder(c,n,y),want,`${n} ${y}`);
});
test('zones have their real extent: known towns are on the right side of the line',async()=>{
  const rows=(await readFile(new URL('data/mena/checkpoints.csv',root),'utf8')).trim().split('\n').slice(1).map(l=>l.split(','));const{page}=await open('#2026');
  const got=await page.evaluate(async rows=>{const t=await fetch('data/mena/cells-fine.json').then(r=>r.json()),f=topojson.feature(t,t.objects.cells).features;return rows.map(r=>atlas.held(f.findIndex(f=>d3.geoContains(f,[+r[1],+r[2]])),+r[3])?.[0])},rows);
  assert.deepEqual(rows.map((r,i)=>`${r[0]} ${r[3]} ${got[i]}`),rows.map(r=>`${r[0]} ${r[3]} ${r[4]}`));await page.close();
});
test('records rest on several sources, and a panel lists them',async()=>{
  const P=JSON.parse(await readFile(new URL('data/mena/sources.json',root)));
  for(const c of A.conflicts)assert.ok(P.conflicts[c.id],c.id);
  for(const r of A.control)assert.ok(r.zone?P.zones[r.source]:P.control[[r.area,r.state,r.from].join('|')],r.area+' '+r.source);
  const all=Object.values(P).flatMap(o=>Object.values(o)),two=all.filter(l=>l.length>1).length;assert.ok(two/all.length>.9,`${two} of ${all.length} have two or more`);
  const{page}=await open('#2026');await page.click('#date');await page.click('#sheet button.row');await page.waitForFunction(()=>document.querySelectorAll('#sheet .src a').length>2);await page.close();
});
test('text in the data has no em dashes, and every conflict has a source',()=>{
  for(const c of A.conflicts){assert.ok(c.source);assert.doesNotMatch(c.name+c.sides+c.summary+(c.note??''),/—/,c.id)}
  for(const r of A.control)assert.doesNotMatch(r.note??'',/—/);
});
test('every battle has a place, dates, a known conflict and its works, and no em dashes',async()=>{
  const B=JSON.parse(await readFile(new URL('data/mena/battles.json',root))),ids=new Set(A.conflicts.map(c=>c.id)),[[x0,y0],[x1,y1]]=A.bounds;assert.ok(B.length>400);
  for(const b of B){assert.ok(ids.has(b.conflict),b.name);assert.ok(b.from<=b.to&&b.at[0]>=x0&&b.at[0]<=x1&&b.at[1]>=y0&&b.at[1]<=y1,b.name);assert.ok(b.article);assert.doesNotMatch(JSON.stringify({...b,works:0}),/—|\{\{|\[\[|<ref/,b.name)}
  assert.ok(B.filter(b=>b.works.length>1).length>B.length*.9);
});
test('zooming in anywhere opens conflicts into battles, with towns and roads, and a battle names its sources',async()=>{
  const{page,errors}=await open('#1942');assert.equal(await page.evaluate(()=>atlas.events()),0);
  await page.evaluate(()=>atlas.zoomTo([29.4,30.9],14));await page.waitForFunction(()=>atlas.events()>0);
  await page.waitForFunction(()=>[...document.querySelectorAll('.city text')].some(t=>t.textContent==='Alexandria'));
  await page.evaluate(()=>[...document.querySelectorAll('g.s')].find(g=>/El Alamein/.test(g.getAttribute('aria-label'))).dispatchEvent(new MouseEvent('click',{bubbles:true})));
  for(let i=0;i<4&&!await page.locator('#sheet .src').count();i++){await page.locator('#sheet button.row').first().click();await page.waitForTimeout(900)}
  await page.waitForFunction(()=>document.querySelectorAll('#sheet .src a').length>2&&/Outcome/.test(document.querySelector('#sheet').textContent));
  await page.click('#sheet button[data-c]');await page.waitForFunction(()=>/Battles and attacks/.test(document.querySelector('#sheet').textContent));
  await page.locator('#sheet details.all summary').click();await page.waitForFunction(()=>document.querySelectorAll('#sheet details.all button.row').length>8);
  assert.deepEqual(errors,[]);await page.close();
});
test('old links to the Lebanon map still work',async()=>{const page=await browser.newPage();for(const u of['#june-1986','lebanon/index.html#june-1986']){await page.goto('about:blank');await page.goto(base+u);await page.waitForFunction(()=>window.atlas?.detail()?.date==='1986-06')}await page.close()});
test('no sideways overflow on phone or desktop',async()=>{for(const size of[{width:360,height:740},{width:1280,height:800}]){const{page}=await open('#1980',size);await page.click('#date');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.close()}});

// Holders shown in a plain colour because no flag is known, and the last year of that
const PLAIN={none:2026,allies:1922,darfur:1915,'north-yemen':1926,'northern-cyprus':1983,qatar:1915,sla:2000};
test('one flag covers each connected stretch of land with the same holder, and only listed holders have none',async()=>{
  const{page,errors}=await open('#1910');
  // Flags that are listed for download but have not arrived yet (pipeline/mena/fetch_flags.py)
  const there=(await readdir(new URL('app/flags/',root))).map(f=>f.split('.')[0]),listed=JSON.parse(await readFile(new URL('pipeline/mena/flag_files.json',root)));
  const wait=new Set(Object.entries(JSON.parse(await readFile(new URL('data/mena/states.json',root))).states).filter(([,s])=>s.flags?.some(f=>listed[f[0]]&&!there.includes(f[0]))).map(([k])=>k));
  const all=await page.evaluate(()=>Object.fromEntries(Array.from({length:127},(_,i)=>[1900+i,window.atlas.areas(1900+i)])));
  const touch=await page.evaluate(async()=>{const t=await fetch('data/mena/cells.json').then(r=>r.json());return topojson.neighbors(t.objects.cells.geometries)});
  assert.equal(all[1910].filter(a=>a.state==='ottoman').length,2,'the empire is one piece plus Libya');
  for(const[y,areas]of Object.entries(all)){
    assert.equal(areas.flatMap(a=>a.cells).length,cells.length);
    const area=[];areas.forEach((a,n)=>a.cells.forEach(i=>area[i]=n));
    touch.forEach((l,i)=>l.forEach(j=>assert.ok(area[i]===area[j]||areas[area[i]].state!==areas[area[j]].state,`${y}: ${areas[area[i]].state} has two flags on touching land`)));
    for(const a of areas)assert.ok(a.flag||wait.has(a.state)||y<=(PLAIN[a.state]??0),`${y}: ${a.state} has no flag`)}
  assert.deepEqual(errors,[]);await page.close();
});
test('occupied land that keeps its own flag never shows that of the holder',async()=>{
  const S=JSON.parse(await readFile(new URL('data/mena/states.json',root))).countries;const{page}=await open('#2026');
  for(const y of[1957,1968,1995,2024,2026]){const a=await page.evaluate(y=>atlas.areas(y),y);
    for(const g of a)for(const i of g.cells)assert.ok(!S[cells[i].c].keepsFlag?.includes(g.state),`${y} ${cells[i].n}`)}
  assert.match(holder('PSX','West Bank',2026),/israel/);await page.close();
});
test('every flag from Wikimedia is credited',async()=>{
  const page=await browser.newPage(),bad=[];page.on('response',r=>r.status()>=400&&bad.push(r.url()));await page.goto(base+'flags/credits.html');
  const names=(await readdir(new URL('app/flags/',root))).filter(f=>f.endsWith('.webp')),got=await page.$$eval('li img',l=>l.map(i=>i.getAttribute('src')));
  assert.deepEqual(got.sort(),names.sort());assert.deepEqual(bad,[]);await page.close();
});
test('tap selects a region, double tap the country, press and hold all land of the holder, and dragging selects nothing',async()=>{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'#1910');await page.waitForSelector('html[data-ready]');await page.waitForTimeout(300);
  const cdp=await context.newCDPSession(page),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]}),x=110,y=270;
  const now=async want=>{await page.waitForFunction(w=>!document.querySelector('#sheet').hidden&&document.querySelector('.levels [aria-pressed=true]')?.textContent===w,want,{timeout:4000});await page.click('#x');await page.waitForTimeout(400)};
  await page.touchscreen.tap(x,y);await now('RegionAleppo');
  await page.touchscreen.tap(x,y);await page.waitForTimeout(90);await page.touchscreen.tap(x,y);await now('CountrySyria');
  await page.touchscreen.tap(250,430);await page.waitForTimeout(600);assert.ok(await page.isVisible('#sheet'));await page.touchscreen.tap(250,430);await page.waitForFunction(()=>document.querySelector('.levels [aria-pressed=true] small')?.textContent==='Country');await page.click('#x');await page.waitForTimeout(400);
  await touch('touchStart',x,y);await page.waitForTimeout(600);await touch('touchEnd');await now('HolderOttoman Empire');
  await touch('touchStart',x,y);await page.waitForTimeout(60);await touch('touchMove',x+50,y+10);await page.waitForTimeout(600);await touch('touchEnd');await page.waitForTimeout(500);assert.ok(await page.isHidden('#sheet'));
  assert.deepEqual(errors,[]);await context.close();
});

test('links follow the years: support has a direction, and sides can turn on each other',async()=>{
  const{page,errors}=await open('#2006'),links=(s,y)=>page.evaluate(([s,y])=>Object.fromEntries(window.atlas.links(s,y).map(q=>[q.who,q.role])),[s,y]);
  const h=await links('hezbollah',2006);assert.equal(h.iran,'gets');assert.equal(h.hamas,'gives');assert.equal(h.israel,'opponent');assert.equal((await links('iran',2006)).hezbollah,'gives');
  assert.equal((await links('hezbollah',1989)).amal,'opponent');assert.equal((await links('hezbollah',2000)).amal,'ally');
  assert.equal((await links('rsf',2020)).sudan,'gets');assert.equal((await links('rsf',2024)).sudan,'opponent');
  assert.equal((await links('iran',1970)).israel,'ally');assert.equal((await links('iran',1990)).israel,'opponent');assert.deepEqual(errors,[]);await page.close();
});
test('a side has its own time slider, and arcs to its allies and opponents',async()=>{
  for(const size of[{width:360,height:740},{width:1280,height:800}]){
    const{page,errors}=await open('#2006',size);await page.evaluate(()=>window.atlas.openFaction('hezbollah'));await page.waitForTimeout(900);
    const seen=()=>page.evaluate(()=>{const n=window.atlas.links('hezbollah',+document.querySelector('#when').textContent);return{arcs:document.querySelectorAll('.tie').length,green:document.querySelectorAll('.tie.ally').length,want:n.length,wantGreen:n.filter(q=>q.kind!=='opponent').length,
      out:[...document.querySelectorAll('.end .rim')].filter(e=>{const b=e.getBoundingClientRect();return b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight}).length,wide:document.documentElement.scrollWidth>innerWidth}});
    let s=await seen();assert.ok(s.want>4);assert.equal(s.arcs,s.want);assert.equal(s.green,s.wantGreen);assert.equal(s.out,0);assert.equal(s.wide,false);
    await page.locator('#when2').evaluate(e=>{e.value=2013;e.dispatchEvent(new Event('input',{bubbles:true}))});assert.equal(await page.textContent('#when'),'2013');s=await seen();assert.equal(s.arcs,s.want);
    await page.focus('#when2');await page.keyboard.press('ArrowRight');assert.equal(await page.textContent('#when'),'2014');
    await page.click('.ln button[data-s="iran"]');assert.equal(await page.textContent('#shT'),'Iran');
    await page.click('#x');assert.equal(await page.locator('.tie').count(),0);assert.deepEqual(errors,[]);await page.close();
  }
});
test('armed groups can be found from their country and from a conflict',async()=>{
  const{page}=await open('#2006');await page.click('#date');await page.click('button.row:has-text("Lebanon War of 2006")');await page.click('.sides button:has-text("Hezbollah")');
  assert.equal(await page.textContent('#shT'),'Hezbollah');assert.equal(await page.textContent('#when'),'2006');await page.close();
});
test('nothing about a region is written into the map code',async()=>{
  const code=await readFile(new URL('app/atlas.js',root),'utf8');
  for(const[k,s]of Object.entries(A.states))if(k!=='none'&&k.length>3)assert.doesNotMatch(code,new RegExp(`['"\\x60]${k}['"\\x60]`),k);
  assert.doesNotMatch(code,/mena/);
});
