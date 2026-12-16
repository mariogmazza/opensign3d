import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';
const version=JSON.parse(await readFile('package.json','utf8')).version;
const sha=process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
if(!/^[a-f0-9]{40}$/.test(sha))throw Error('Expected full source commit SHA');
const dist=resolve('dist');
const files=async dir=>(await Promise.all((await readdir(dir,{withFileTypes:true})).map(e=>{
 const path=join(dir,e.name);
 return e.isDirectory()?files(path):[path];
}))).flat().sort();
const all=await files(dist);
const entries=all.map(path=>relative(dist,path).replaceAll('\\','/'));
for(const required of ['index.html','sw.js','manifest.webmanifest','icons/icon-192.png','icons/icon-512.png','LICENSE','FONTS.md','vendor/manifold-3d/manifold.wasm','vendor/occt-import-js/dist/occt-import-js.wasm']){
 if(!entries.includes(required))throw Error('Incomplete distribution: '+required);
}
const zip=new JSZip();
for(let i=0;i<all.length;i++)zip.file(entries[i],await readFile(all[i]),{date:new Date('1980-01-01T00:00:00Z')});
const name='opensign3d-'+version+'-'+sha.slice(0,12)+'-pwa.zip';
const bytes=await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:6}});
await mkdir('exports/release',{recursive:true});
await writeFile('exports/release/'+name,bytes);
await writeFile('exports/release/'+name+'.sha256',createHash('sha256').update(bytes).digest('hex')+'  '+name+'\n');
await writeFile('exports/release/build.json',JSON.stringify({version,sha,artifact:name,files:entries.length},null,2)+'\n');
console.log(name,bytes.length,'bytes');
