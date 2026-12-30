// Tests for the tour of the controls that a first-time visitor sees. Set CHROME=/path/to/chrome to use an installed browser.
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

const state=page=>page.evaluate(()=>({open:!document.querySelector('#sheet').hidden,title:document.querySelector('#shT')?.textContent,back:document.querySelector('#back').hidden?null:document.querySelector('#back').textContent,watch:document.querySelector('#watch').hidden?null:document.querySelector('#watchGo').textContent,events:document.querySelector('#bar').classList.contains('events'),what:document.querySelector('#what').checkVisibility()?document.querySelector('#what').textContent:'',year:document.querySelector('#when').textContent,dim:document.querySelectorAll('.sy .other').length}));
test('a first-time visitor is shown the three gestures, and can try them on the map',async()=>{
  for(const touch of[true,false]){
    const context=await browser.newVisitor({viewport:touch?{width:390,height:844}:{width:1280,height:800},hasTouch:touch,isMobile:touch}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    const card=()=>page.evaluate(()=>{const c=document.querySelector('#teach'),r=c.getBoundingClientRect(),m=document.querySelector('#touch').style.transform.match(/-?[\d.]+/g)?.map(Number);return{open:!c.hidden,title:document.querySelector('#teachT').textContent,here:document.querySelector('#teachE').textContent,at:m,fits:r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=document.querySelector('#date').getBoundingClientRect().top+4,clear:!m||m[1]<r.top||m[1]>r.bottom,panel:!document.querySelector('#sheet').hidden}}),is=t=>page.waitForFunction(t=>!document.querySelector('#teach').hidden&&document.querySelector('#teachT').textContent===t&&!document.querySelector('#teach').classList.contains('well'),t);
    await page.goto(base);await is(touch?'Tap':'Click');await page.waitForTimeout(500);let v=await card();assert.ok(v.fits&&v.clear&&v.at,JSON.stringify(v));const[x,y]=v.at,seen=[v.here],hit=touch?()=>page.touchscreen.tap(x,y):()=>page.mouse.click(x,y);
    await hit();await is(touch?'Double tap':'Double click');await page.waitForTimeout(900);v=await card();assert.ok(!v.panel,'nothing opens while learning');seen.push(v.here);
    await hit();await page.waitForTimeout(90);await hit();await is('Press and hold');await page.waitForTimeout(900);v=await card();assert.ok(v.fits&&v.clear&&!v.panel);seen.push(v.here);assert.equal(new Set(seen).size,3,seen.join());
    if(touch){const cdp=await context.newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await page.waitForTimeout(600);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}else{await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(600);await page.mouse.up()}
    await is(touch?'Pinch to zoom':'Scroll to zoom');assert.ok(!(await card()).panel);await page.click('#teachX');
    // Only once, unless asked for
    await page.reload();await page.waitForSelector('html[data-ready]');await page.waitForTimeout(1300);assert.ok(!(await card()).open);await hit();await page.waitForSelector('#sheet:not([hidden])');
    await page.click('#info');await is(touch?'Tap':'Click');v=await card();assert.ok(!v.panel);await page.click('#teachKey');assert.ok(await page.isVisible('#legend'));assert.ok(!(await card()).open);await page.click('#info');assert.ok(await page.isHidden('#legend'));
    await page.click('#info');await page.keyboard.press('Escape');assert.ok(!(await card()).open);assert.equal(await page.getAttribute('#info','aria-expanded'),'false');assert.deepEqual(errors,[]);await context.close();
  }
});
test('the tour goes on through time, a conflict and its events, by doing it or with Next',async()=>{
  await Promise.all([[true,{width:360,height:640}],[false,{width:1280,height:800}]].map(async([next,size])=>{
    const context=await browser.newVisitor({viewport:size}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
    const is=t=>page.waitForFunction(t=>!document.querySelector('#teach').hidden&&document.querySelector('#teachT').textContent===t&&!document.querySelector('#teach').classList.contains('well'),t),go=()=>page.click('#teachGo');
    const at=async(t,does)=>{await is(t);await page.waitForTimeout(700);const v=await page.evaluate(()=>{const r=document.querySelector('#teach').getBoundingClientRect(),s=document.querySelector('#sheet'),q=s.getBoundingClientRect(),d=document.querySelector('#date').getBoundingClientRect(),over=b=>r.left<b.right&&b.left<r.right&&r.top<b.bottom&&b.top<r.bottom;return{in:r.left>=0&&r.top>=0&&r.right<=innerWidth,panel:!s.hidden&&over(q),date:over(d)}});assert.deepEqual(v,{in:true,panel:false,date:false},t);await(next?go():does())};
    await is('Click');for(const t of['Double click','Press and hold','Scroll to zoom']){await go();await is(t)}
    await at('Scroll to zoom',async()=>{await page.mouse.move(700,250);await page.mouse.wheel(0,-500)});
    await at('Slide through time',()=>page.click('#prev'));
    await at('Ongoing conflicts',()=>page.click('#date'));
    await at('Choose a conflict',()=>page.locator('#shBody button.row:has-text("Yemeni civil war")').click());
    await at('Slide through its events',()=>page.click('#prev'));
    await at('Hide the details',()=>page.click('#x'));
    await at('Keep watching',()=>page.click('#watchGo'));if(!next)await page.waitForTimeout(500);
    await is('Back to today');assert.ok((await state(page)).events);await page.click(next?'#teachGo':'#home');await page.waitForTimeout(900);
    const v=await state(page);assert.deepEqual([v.open,v.watch,v.year,await page.isVisible('#teach')],[false,null,'2026',false]);await page.reload();await page.waitForSelector('html[data-ready]');await page.waitForTimeout(1300);assert.ok(await page.isHidden('#teach'));assert.deepEqual(errors,[]);await context.close();
  }));
});
