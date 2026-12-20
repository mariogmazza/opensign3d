import { cpSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const dist=resolve(root,'dist');
const packages={
 'three@0.160.0':'three',
 'opentype.js@1.3.4':'opentype.js',
 'jszip@3.10.1':'jszip',
 'occt-import-js@0.0.23':'occt-import-js',
 'manifold-3d@3.5.4':'manifold-3d'
};
for(const name of Object.values(packages)){
 if(!existsSync(join(root,'node_modules',name)))throw Error('Missing dependency '+name+' — run npm install first.');
}
rmSync(dist,{recursive:true,force:true});mkdirSync(dist,{recursive:true});
for(const path of ['index.html','css','js','sw.js','manifest.webmanifest','fonts','icons','LICENSE','FONTS.md'])cpSync(join(root,path),join(dist,path),{recursive:true});
const vendorFiles={
 three:['build/three.module.js','examples/jsm/controls/OrbitControls.js','examples/jsm/controls/TransformControls.js','examples/jsm/loaders/FontLoader.js','examples/jsm/loaders/STLLoader.js','examples/jsm/loaders/SVGLoader.js','examples/jsm/loaders/OBJLoader.js','examples/jsm/loaders/PLYLoader.js','examples/jsm/exporters/STLExporter.js','examples/jsm/utils/BufferGeometryUtils.js','examples/fonts/helvetiker_bold.typeface.json'],
 'opentype.js':['dist/opentype.min.js'],
 jszip:['dist/jszip.min.js'],
 'occt-import-js':['dist/occt-import-js.js','dist/occt-import-js.wasm'],
 'manifold-3d':['manifold.js','manifold.wasm']
};
for(const [name,files] of Object.entries(vendorFiles)){
 const source=join(root,'node_modules',name);
 const licenses=readdirSync(source).filter(n=>/^(licen[sc]e|copying|notice)(\.|$)/i.test(n));
 for(const file of [...files,...licenses]){
  const target=join(dist,'vendor',name,file);
  mkdirSync(resolve(target,'..'),{recursive:true});
  cpSync(join(source,file),target);
 }
}
for(const file of ['index.html','js/app.js','js/io.js','js/solid-worker.js','js/print-plan.js','sw.js']){
 const path=join(dist,file);let text=readFileSync(path,'utf8');
 for(const [version,name] of Object.entries(packages))text=text.replaceAll('https://unpkg.com/'+version+'/','./vendor/'+name+'/');
 if(file==='js/solid-worker.js'||file==='js/print-plan.js')text=text.replace('./vendor/manifold-3d/','../vendor/manifold-3d/');
 if(file==='js/app.js')text=text.replace('Loading STEP kernel (first time needs network)…','Loading local STEP kernel…').replace('Could not load the bundled font from CDN.','Could not load the bundled font.');
 if(file==='js/io.js')text=text.replace('Could not load occt-import-js from CDN.','Could not load the local STEP kernel.');
 writeFileSync(path,text);
}
// Restore the reviewed landing page at a scoped URL without Python.
const landingSource=join(root,'landing-page-review');
const landingTarget=join(dist,'welcome');
mkdirSync(landingTarget,{recursive:true});
for(const name of ['index.html','style.css','site.js','media','samples']){
 cpSync(join(landingSource,name),join(landingTarget,name),{recursive:true});
}
const encoded=join(landingSource,'encoded-assets');
const mediaManifest=JSON.parse(readFileSync(join(encoded,'manifest.json'),'utf8'));
for(const [name,entry] of Object.entries(mediaManifest)){
 if(!/^(media|samples)\/[\w.-]+$/.test(name)||!entry.parts.every(part=>/^[\w.-]+\.b64$/.test(part)))throw Error('Invalid landing asset path');
 const bytes=Buffer.from(entry.parts.map(part=>readFileSync(join(encoded,part),'ascii').trim()).join(''),'base64');
 if(createHash('sha256').update(bytes).digest('hex')!==entry.sha256)throw Error('Landing asset checksum mismatch: '+name);
 writeFileSync(join(landingTarget,name),bytes);
}
const landingIndex=join(landingTarget,'index.html');
writeFileSync(landingIndex,readFileSync(landingIndex,'utf8').replaceAll('https://mariogmazza.github.io/opensign3d/','../'));

// Precache every release asset, including licenses and lazy WASM libraries.
// A content-derived revision avoids stale caches when a developer forgets to bump a version.
const list = dir => readdirSync(dir,{withFileTypes:true}).flatMap(entry => {
 const path=join(dir,entry.name);
 return entry.isDirectory()?list(path):[path];
});
const relative = path => path.slice(dist.length+1).replaceAll('\\','/');
const index=join(dist,'index.html');
writeFileSync(index,readFileSync(index,'utf8').replace('<html lang="en"', '<html data-release-build="local" lang="en"'));
const assets=list(dist).map(relative).filter(path=>path!=='sw.js').sort();
const hash=createHash('sha256');
for(const path of [...assets,'sw.js'])hash.update(path+'\0').update(readFileSync(join(dist,path))).update('\0');
const revision=hash.digest('hex').slice(0,24);
writeFileSync(index,readFileSync(index,'utf8').replace('data-release-build="local"', 'data-release-build="local" data-release="'+revision+'"'));
const sw=join(dist,'sw.js');
let worker=readFileSync(sw,'utf8');
worker=worker.replace(/const RELEASE = '[^']+';/,"const RELEASE = '"+revision+"';")
 .replace('const LOCAL_BUILD = false;', 'const LOCAL_BUILD = true;')
 .replace(/const APP_SHELL = \[.*?\];/s,'const APP_SHELL = '+JSON.stringify(['./',...assets.map(path=>'./'+path)],null,2)+';')
 .replace(/const CDN_ASSETS = \[.*?\];/s,'const CDN_ASSETS = [];');
writeFileSync(sw,worker);
console.log('Standalone PWA built in dist/ — serve this directory over HTTPS or localhost.');
