// Turns dist/ into build/preview/: the same site minus what only an installed app needs
import {cp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),out=path.join(root,'build/preview');
await rm(out,{recursive:true,force:true});await cp(path.join(root,'dist'),out,{recursive:true});
for(const f of['sw.js','manifest.webmanifest'])await rm(path.join(out,f));
{
  const f='index.html';let h=(await readFile(path.join(out,f),'utf8')).replace(/<link rel="manifest"[^>]*>\n?/,'').replace(/<script src="[./]*pwa\/pwa\.js" defer><\/script>\n?/,'');
  h=h.replace('<title>Conflict Atlas</title>','<title>Conflict Atlas preview</title>\n<meta name="claude:search" content="Private preview of a dark map of the Middle East and North Africa that scrolls year by year from 1900 to 2026. It shows who controlled each area and the conflicts under way, zooms in to a town by town map of Lebanon, and shows who backed or fought whom.">');
  await writeFile(path.join(out,f),h);
}
console.log('build/preview/ built');
// The same as one page that carries all its files, for apps that do not open a page made of many
{
  const read=f=>readFile(path.join(out,f),'utf8'),types={svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2'},END=/<\/script/i,CREDITS='https://github.com/ceid1987/cmap/blob/mena-timeline/data/mena/flag_credits.json';
  const data=async f=>`data:${types[f.split('.').pop()]};base64,${(await readFile(path.join(out,f))).toString('base64')}`;
  const all=(await readdir(out,{recursive:true})).sort(),blocks=[],images={};let h=await read('index.html');
  for(const f of all){
    if(/^data\/.*\.json$/.test(f)||f==='kit/symbols.svg'){const t=await read(f);if(END.test(t))throw new Error(`${f} would end its script block`);blocks.push(`<script type="text/plain" data-file="${f}">${t}</script>`)}
    if(/^flags\/.*\.(svg|webp)$/.test(f))images[f]=await data(f)}
  for(const[tag,f]of[...h.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)]){let css=await read(f);
    for(const[u,p]of[...css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)])if(!/^(data:|#)/.test(p))css=css.replaceAll(u,`url(${await data(path.posix.join(path.posix.dirname(f),p))})`);h=h.replace(tag,()=>`<style>${css}</style>`)}
  const scripts=[];for(const[tag,f]of[...h.matchAll(/<script src="([^"]+)" defer><\/script>\n?/g)]){const t=await read(f);if(END.test(t))throw new Error(`${f} would end its script block`);scripts.push(`<script>${t.replaceAll('href="flags/credits.html"',`href="${CREDITS}"`)}</script>`);h=h.replace(tag,'')}
  for(const[u,f]of[...h.matchAll(/src="([^":]+\.(?:svg|png))"/g)])h=h.replaceAll(u,`src="${await data(f)}"`);
  h=h.replace(/<link rel="(icon|apple-touch-icon)"[^>]*>\n?/g,'');
  // The map reads a file out of the page only when it asks for it
  const give=`<script>self.FILES=new Proxy(${JSON.stringify(images)},{get:(o,f)=>o[f]??document.querySelector('[data-file="'+String(f)+'"]')?.textContent})</script>`;
  h=h.replace('</body>',()=>[...blocks,give,...scripts].join('\n')+'\n</body>');
  await writeFile(path.join(root,'build/preview.html'),h);console.log(`build/preview.html built, ${(Buffer.byteLength(h)/1e6).toFixed(1)} MB`);
}
