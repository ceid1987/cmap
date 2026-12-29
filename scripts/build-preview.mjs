// Turns dist/ (built with drafts) into build/preview/: the same site plus approval buttons, minus what only an installed app needs
import {cp,readFile,rm,writeFile} from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),out=path.join(root,'build/preview');
await rm(out,{recursive:true,force:true});await cp(path.join(root,'dist'),out,{recursive:true});await cp(path.join(root,'preview/review.js'),path.join(out,'review.js'));
for(const f of['sw.js','manifest.webmanifest'])await rm(path.join(out,f));
for(const f of['index.html','lebanon/index.html']){
  let h=(await readFile(path.join(out,f),'utf8')).replace(/<link rel="manifest"[^>]*>\n?/,'').replace(/<script src="[./]*pwa\/pwa\.js" defer><\/script>\n?/,'');
  if(f==='index.html')h=h.replace('<title>Conflict Atlas</title>','<title>Conflict Atlas preview</title>\n<meta name="claude:search" content="Private preview of a dark map of the Middle East and North Africa that scrolls year by year from 1900 to 2026. It shows who controlled each area and the conflicts under way, and lets its owner approve or reject each draft conflict.">').replace('</head>','<script src="review.js" defer></script>\n</head>');
  await writeFile(path.join(out,f),h);
}
console.log('build/preview/ built');
