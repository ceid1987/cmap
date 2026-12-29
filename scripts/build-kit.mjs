// Turns the icon kit in icons/ into the two files the map loads: app/kit/symbols.svg and app/kit/kit.json.
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..'),kit=path.join(root,'icons'),out=path.join(root,'app/kit');
const icons={};let symbols='',shapes='';
async function add(folder,filter,id,colours){
  for(const f of(await readdir(path.join(kit,folder))).filter(filter).sort()){
    const svg=(await readFile(path.join(kit,folder,f),'utf8')).trim(),name=f.slice(0,-4),m=svg.match(/<svg\b([^>]*)>([\s\S]*)<\/svg>$/),box=m?.[1].match(/viewBox="([^"]+)"/)?.[1];
    if(!box)throw new Error(`icons/${folder}/${f}: needs an <svg> with a viewBox`);
    // The symbols go into the page itself, so nothing active or external is allowed
    if(/<(script|style|foreignObject|image|use|a)\b|\son\w+=|href=/i.test(svg))throw new Error(`icons/${folder}/${f}: only plain shapes are allowed`);
    symbols+=`<symbol id="${id(name)}" viewBox="${box}">${m[2].trim()}</symbol>\n`;
    // The first shape is the outline. Icons are filled inside it with the colours or flags of the sides
    if(colours){const first=m[2].match(/<(path|circle|rect)\b[^>]*>/)[0].replace(/ (fill|stroke[\w-]*)="[^"]*"/g,'').replace(/\/?>$/,'/>');shapes+=`<clipPath id="cp-${name}">${first}</clipPath>\n`}
    if(colours)colours[name]=m[1].match(/\bcolor="([^"]+)"/)?.[1]??null;
  }
}
await add('svg',f=>f.endsWith('.svg'),n=>'ic-'+n,icons);
await add('movements',f=>/^arrowhead-.*\.svg$/.test(f),n=>n.replace('arrowhead-','head-'));
const {movementStyles}=JSON.parse(await readFile(path.join(kit,'movement-styles.json'),'utf8'));
await mkdir(out,{recursive:true});
await writeFile(path.join(out,'symbols.svg'),`<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true">\n${symbols}<defs>\n${shapes}</defs></svg>\n`);
await writeFile(path.join(out,'kit.json'),JSON.stringify({icons,movements:movementStyles}));
console.log(`app/kit/ built: ${Object.keys(icons).length} icons, ${Object.keys(movementStyles).length} movement styles`);
