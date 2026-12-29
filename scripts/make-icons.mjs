// Draws the app icons from one kit symbol. Usage: npm run icons [path/to/symbol.svg]
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';

const root=path.resolve(import.meta.dirname,'..'),out=path.join(root,'app/pwa');
const symbol=await readFile(process.argv[2]??path.join(root,'icons/svg/battle.svg'),'utf8');
// scale: share of the tile the symbol fills. radius: 0 where the system cuts the shape itself
const tile=(scale,radius)=>{
  const w=512*scale,o=(512-w)/2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="#1b1b1d"/>${symbol.trim().replace(/<svg[^>]*>/,t=>t.replace(/ (width|height)="[^"]*"/g,'').replace('<svg',`<svg x="${o}" y="${o}" width="${w}" height="${w}"`))}</svg>`;
};
await mkdir(out,{recursive:true});
await writeFile(path.join(out,'icon.svg'),tile(.78,112));
const browser=await chromium.launch({executablePath:process.env.CHROME||undefined});
for(const[name,size,scale,radius]of[['icon-192',192,.78,112],['icon-512',512,.78,112],['icon-maskable-512',512,.6,0],['apple-touch-icon',180,.7,0]]){
  const page=await browser.newPage({viewport:{width:size,height:size}});
  await page.setContent(`<style>*{margin:0}svg{display:block}body>svg{width:100vw;height:100vh}</style>${tile(scale,radius)}`);
  await page.screenshot({path:path.join(out,name+'.png'),omitBackground:true});
  await page.close();
}
await browser.close();
