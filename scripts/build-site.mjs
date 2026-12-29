// Copies app/ to dist/ and adds a service worker that stores every file for offline use.
import {cp,readdir,readFile,rm,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..'),app=path.join(root,'app'),dist=path.join(root,'dist');
await rm(dist,{recursive:true,force:true});
await cp(app,dist,{recursive:true});

const files=(await readdir(app,{recursive:true,withFileTypes:true})).filter(f=>f.isFile()&&!f.name.startsWith('.')&&!f.name.endsWith('LICENSE.txt'))
  .map(f=>path.relative(app,path.join(f.parentPath,f.name)).split(path.sep).join('/')).sort();
const template=await readFile(path.join(root,'scripts/sw.template.js'),'utf8'),hash=createHash('sha256').update(template);
for(const f of files)hash.update(f).update(await readFile(path.join(app,f)));
const version=hash.digest('hex').slice(0,12);
await writeFile(path.join(dist,'sw.js'),template.replace('__VERSION__',version).replace('__FILES__',JSON.stringify(['./',...files])));
console.log(`dist/ built: ${files.length} files, version ${version}`);
