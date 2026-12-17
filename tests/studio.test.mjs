import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const read = p => readFileSync(new URL('../'+p,import.meta.url),'utf8');
const dataUrl=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const load=p=>import(dataUrl(read(p).replace("'./object-data.js'",JSON.stringify(dataUrl(read('js/object-data.js')))).replace("'./font-library.js'",JSON.stringify(dataUrl(read('js/font-library.js')))).replace("'./construction-plane.js'",JSON.stringify(dataUrl(read('js/construction-plane.js')))).replace("'./text-layout.js'",JSON.stringify(dataUrl(read('js/text-layout.js')))).replace("'./lighting.js'",JSON.stringify(dataUrl(read('js/lighting.js')))).replace("'./letter-dimensions.js'",JSON.stringify(dataUrl(read('js/letter-dimensions.js'))))));
const {readProject,createHistory,captureProject}=await load('js/project.js');
const {traceMask,rgbaMask}=await load('js/raster.js');
const lighting=await load('js/lighting.js');
const sample={format:'opensign3d',version:1,font:'default',text:'OPEN',target:'printer',height:150,depth:60,wall:2.4,baseT:3,faceT:3,tolerance:.3,spacing:0,ledIntensity:.7,targetWidth:null,colors:{shell:'#123456',base:'#000000',face:'#ffffff'},ledColor:'#ffffff',sheet:{w:600,h:400,gap:6},letterEdits:[{scale:100,dx:0,dy:0,solid:false}]};
test('portable projects validate and reject invalid settings',()=>{
 assert.deepEqual(readProject(sample),sample);
 assert.throws(()=>readProject({...sample,font:'https://bad.invalid/font'}));
 assert.throws(()=>readProject({...sample,depth:Infinity}));
 assert.throws(()=>readProject({...sample,letterEdits:[{scale:100,dx:NaN,dy:0,solid:false}]}));
 assert.equal(captureProject({...sample,source:{kind:'mesh'}},'default'),null);
});
test('history has bounded snapshots and invalidates redo after editing',()=>{
 const h=createHistory(3);h.push(sample);h.push({...sample,text:'B'});h.push({...sample,text:'C'});
 assert.equal(h.undo().text,'B');assert.equal(h.redo().text,'C');
 h.undo();h.push({...sample,text:'D'});assert.equal(h.canRedo,false);
 h.push({...sample,text:'E'});assert.equal(h.undo().text,'D');assert.equal(h.undo().text,'B');assert.equal(h.canUndo,false);
});
test('raster tracing preserves holes and diagonal islands',()=>{
 assert.equal(traceMask(Uint8Array.from([1,1,1,1]),2,2).length,1);
 assert.equal(traceMask(Uint8Array.from([1,0,0,1]),2,2).length,2);
 assert.equal(traceMask(Uint8Array.from([1,1,1,1,0,1,1,1,1]),3,3).length,2);
 assert.deepEqual([...rgbaMask([0,0,0,255,255,255,255,255])],[1,0]);
 assert.deepEqual([...rgbaMask([255,255,255,255,0,0,0,0])],[1,0]);
 assert.throws(()=>traceMask(new Uint8Array(4),2,2));
});
test('all modules parse, controls are unique and app shell is complete',()=>{
 for(const path of ['js/app.js','js/io.js','js/geometry.js','js/project.js','js/raster.js','js/workplane.js','js/launcher.js','js/object-data.js','js/object-editor.js','js/solid-mesh.js','js/solid-worker.js','js/arrangement.js','js/font-library.js','js/construction-plane.js','js/guide-checks.js','js/guide-ui.js','js/text-layout.js','js/templates.js','js/simple-shell.js','js/lighting.js','js/letter-dimensions.js','js/deep-link.js','js/letter-menu.js','sw.js']){
  const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:read(path),encoding:'utf8'});
  assert.equal(result.status,0,path+': '+result.stderr);
 }
 const html=read('index.html'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const id of ['saveProject','openProject','undoProject','redoProject','projectFile','projectStatus','moveLetters','bedX','bedY','bedZ','printCheck','rasterForeground','rasterThreshold'])assert.ok(ids.includes(id),id);
 const sw=read('sw.js'),shell=sw.match(/const APP_SHELL = \[([\s\S]*?)\];/)[1];
 for(const [,path] of shell.matchAll(/'([^']+)'/g))assert.ok(existsSync(new URL('../'+path,import.meta.url)),path);
 const manifest=JSON.parse(read('manifest.webmanifest'));
 assert.equal(manifest.display,'standalone');
 for(const icon of manifest.icons)assert.ok(existsSync(new URL('../'+icon.src,import.meta.url)));
});
test('3MF XML writer escapes names and reuses shared vertices',()=>{
 const src=read('js/io.js');
 const start=src.indexOf('const xmlEscape='),end=src.indexOf('export function build3mf',start);
 const api=new Function(src.slice(start,end)+';return {xmlEscape,geometryXml};')();
 assert.equal(api.xmlEscape('A&B <x>'),'A&amp;B &lt;x&gt;');
 const p=[[0,0,0],[1,0,0],[1,1,0],[0,0,0],[1,1,0],[0,1,0]];
 const geo={attributes:{position:{count:p.length,getX:i=>p[i][0],getY:i=>p[i][1],getZ:i=>p[i][2]}}};
 const result=api.geometryXml(geo,1,0,false);
 assert.equal((result.verts.match(/<vertex /g)||[]).length,4);
 assert.equal((result.tris.match(/<triangle /g)||[]).length,2);
 assert.match(result.tris,/pid="1" p1="0"/);
 assert.doesNotMatch(api.geometryXml(geo,20,0,true).tris,/ pid=/);
});

const {dragEdit,transformPoint,wrapAngle}=await load('js/workplane.js');
test('workplane transforms, snap and backward-compatible rotation',()=>{
 const edit={dx:0,dy:0,scale:100,rotation:0},p={x:0,y:0};
 assert.equal(dragEdit('move',edit,p,{x:3.1,y:-3.1},p,2).dx,4);
 assert.equal(dragEdit('move',edit,p,{x:3.1,y:-3.1},p,2).dy,-4);
 assert.equal(dragEdit('scale',edit,{x:10,y:0},{x:15,y:0},p).scale,150);
 assert.equal(dragEdit('rotate',edit,{x:10,y:0},{x:0,y:10},p).rotation,90);
 assert.ok(Math.abs(transformPoint(10,0,0,0,1,90)[1]-10)<1e-6);
 assert.equal(wrapAngle(190),-170);
 assert.equal(readProject({...sample,letterEdits:[{...sample.letterEdits[0],rotation:90}]}).letterEdits[0].rotation,90);
 assert.throws(()=>readProject({...sample,letterEdits:[{...sample.letterEdits[0],rotation:181}]}));
});
test('touch tools have unique controls and accessible mode labels',()=>{
 const html=read('index.html');
 for(const id of ['panelToggle','workplaneTip','selectionTools','quickScale','quickRotation','snapStep','scaleHandle','rotateHandle'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
 for(const tool of ['move','scale','rotate','orbit'])assert.ok(html.includes('data-worktool="'+tool+'"'));
 assert.ok(read('css/style.css').includes('min-height:44px'));
});

test('stability startup and rendering guards',()=>{
 const html=read('index.html'),app=read('js/app.js'),launcher=read('js/launcher.js'),sw=read('sw.js');
 assert.ok(html.includes('src="js/launcher.js"'));
 assert.ok(!html.includes('src="js/app.js"'));
 assert.ok(launcher.includes("await import('./app.js')"));
 assert.ok(app.includes('MAX_FRAME_PIXELS=1500000'));
 assert.ok(app.includes('FRAME_INTERVAL=1000/30'));
 assert.ok(!app.includes('requestAnimationFrame(animate)'));
 assert.ok(app.includes('webglcontextlost'));
 assert.ok(sw.includes("'./js/launcher.js'"));
 assert.ok(sw.includes("'./js/simple-shell.js'")&&sw.includes("'./css/simple.css'"));
 assert.ok(html.indexOf('src="js/simple-shell.js"')<html.indexOf('src="js/launcher.js"'));
});
const {readObjects,newObject,nextPlacement,alignPositions}=await load('js/object-data.js');
test('object scene validation, placement, alignment and portable projects',()=>{
 const a=newObject('a','box'),b=newObject('b','cylinder');
 assert.equal(readObjects([a,b]).length,2);
 assert.throws(()=>readObjects([a,a]));
 assert.throws(()=>readObjects([{...a,size:[0,5,5]}]));
 assert.throws(()=>readObjects([{...a,kind:'mesh',positions:[0,0,0]}]));
 assert.equal(nextPlacement([{max:[10,0,0]}],[20,10,4])[0],28);
 const aligned=alignPositions([{id:'a',min:[0,0,0],max:[10,10,10]},{id:'b',min:[20,0,0],max:[30,10,10]}],'x','center');
 assert.deepEqual(aligned,[{id:'a',delta:10},{id:'b',delta:-10}]);
 const project=readProject({...sample,objects:[a,b]});
 assert.deepEqual(project.objects,[a,b]);
 const h=createHistory();h.push(sample);h.push(project);assert.equal(h.undo().objects,undefined);assert.equal(h.redo().objects.length,2);
});

const {weldTriangles,unpackSolid}=await load('js/solid-mesh.js');
test('closed solid validation and portable grouping',()=>{
 const tetra=[0,0,0,0,1,0,1,0,0,0,0,0,1,0,0,0,0,1,0,0,0,0,0,1,0,1,0,1,0,0,0,1,0,0,0,1];
 const mesh=weldTriangles(tetra);
 assert.equal(mesh.triVerts.length,12);assert.deepEqual([...unpackSolid(mesh)],tetra);
 assert.throws(()=>weldTriangles(tetra.slice(0,9)),/closed/);
 const a={...newObject('a','box'),group:'g-1'},b={...newObject('b','box'),group:'g-1'};
 assert.deepEqual(readProject({...sample,objects:[a,b]}).objects,[a,b]);
 assert.throws(()=>readObjects([{...a,group:'bad group'}]));
});
const {distribute,magneticDelta,patternOffsets}=await load('js/arrangement.js');
test('equal gaps, magnetic edges, and bounded linear patterns',()=>{
 const a={id:'a',min:[0,0,0],max:[10,10,10]},b={id:'b',min:[14,0,0],max:[24,10,10]},c={id:'c',min:[40,0,0],max:[50,10,10]};
 assert.deepEqual(distribute([a,b,c],'x'),[{id:'a',delta:0},{id:'b',delta:6},{id:'c',delta:0}]);
 assert.throws(()=>distribute([a,{...b,min:[1,0,0],max:[11,10,10]},{...c,min:[2,0,0],max:[12,10,10]}],'x'),/overlap/);
 assert.deepEqual(magneticDelta(a,[{min:[11,0,0],max:[21,10,10]}]),[1,0,0]);
 assert.deepEqual(magneticDelta(a,[{min:[11,50,0],max:[21,60,10]}]),[0,0,0]);
 assert.deepEqual(patternOffsets('z',3,4),[[0,0,4],[0,0,8]]);
 assert.throws(()=>patternOffsets('x',17,10));
});

const {validFontID,fontMatches,upstreamURL}=await load('js/font-library.js');
test('font catalog is pinned, licensed, searchable and project-safe',()=>{
 const catalog=JSON.parse(read('fonts/catalog.json'));
 assert.match(catalog.revision,/^[a-f0-9]{40}$/);
 assert.ok(catalog.entries.length>=3000);
 assert.equal(new Set(catalog.entries.map(f=>f.id)).size,catalog.entries.length);
 assert.ok(catalog.entries.every(f=>validFontID(f.id)));
 const pop=catalog.entries.find(f=>f.path==='ofl/poppins/Poppins-Bold.ttf');assert.ok(pop);assert.equal(pop.license,'OFL-1.1');assert.ok(fontMatches(pop,'poppins bold'));assert.ok(validFontID(pop.id));
 assert.equal(readProject({...sample,font:pop.id}).font,pop.id);
 assert.equal(readProject({...sample,font:'custom:'+'a'.repeat(64)}).font,'custom:'+'a'.repeat(64));
 assert.equal(validFontID('gf:ofl/../../bad.ttf'),false);assert.equal(validFontID('https://bad.invalid/font.ttf'),false);
 assert.ok(upstreamURL(catalog.revision,'ofl/inter/Inter[opsz,wght].ttf').includes('Inter%5Bopsz%2Cwght%5D.ttf'));
});

const {readPlane,placementDelta,reflectPoint,reflectTriangles}=await load('js/construction-plane.js');
test('construction plane placement, project persistence and reflected winding',()=>{
 const b={min:[2,3,4],max:[6,7,8]};
 assert.deepEqual(placementDelta(b,{axis:'x',offset:10},[10,20,30]),[8,15,24]);
 assert.deepEqual(placementDelta(b,{axis:'z',offset:0}),[0,0,-4]);
 assert.deepEqual(reflectPoint([3,4,5],'x',10),[17,4,5]);
 const tri=[1,0,0,0,1,0,0,0,1];
 assert.deepEqual(reflectTriangles(tri,'x').map(n=>n||0),[-1,0,0,0,0,1,0,1,0]);
 assert.deepEqual(reflectTriangles(reflectTriangles(tri,'x'),'x').map(n=>n||0),tri);
 assert.throws(()=>readPlane({axis:'q',offset:0}));assert.throws(()=>readPlane({axis:'z',offset:Infinity}));
 assert.deepEqual(readProject({...sample,workplane:{axis:'y',offset:42}}).workplane,{axis:'y',offset:42});
 assert.equal(readProject(sample).workplane,undefined);
});
const {STEPS,assess}=await load('js/guide-checks.js');
test('guided design uses actual readiness and does not certify manufacturing',()=>{
 const valid={outline:true,mesh:false,objects:0,dimensions:[100,80,20],target:'printer',format:'3mf',pending:false,failed:false};
 assert.equal(STEPS.length,6);assert.deepEqual(assess(valid).map(x=>x.level),Array(6).fill('ready'));
 assert.equal(assess({...valid,outline:false,dimensions:null})[0].level,'error');
 assert.equal(assess({...valid,pending:true})[1].level,'wait');
 assert.equal(assess({...valid,oversize:2})[4].level,'warning');
 assert.match(assess({...valid,oversize:2})[4].message,/2 part/);
 assert.equal(assess({...valid,invalidBed:true})[4].level,'error');
 assert.equal(assess({...valid,target:'laser',outline:false,mesh:true})[2].level,'error');
 assert.equal(assess({...valid,objects:1,format:'svg'})[5].level,'error');
 assert.equal(assess({...valid,format:'step'})[5].level,'warning');
 assert.equal(assess({...valid,target:'laser',format:'svg',overflow:1})[4].level,'warning');
 assert.equal(assess({...valid,failed:true})[5].level,'error');
});
const {rowOffsets,readTextLayout,validText,letterColor,arcPose}=await load('js/text-layout.js');
test('multiline layout alignment and bounded text',()=>{
 const rows=[{min:2,max:12},{min:1,max:5},{min:Infinity,max:-Infinity}];
 assert.deepEqual(rowOffsets(rows,'left'),[-2,-1,0]);
 assert.deepEqual(rowOffsets(rows,'center'),[-2,2,0]);
 assert.deepEqual(rowOffsets(rows,'right'),[-2,5,0]);
 assert.ok(validText('HI\nTHERE'));assert.ok(!validText('a\nb\nc\nd\ne'));
 assert.ok(!validText('x'.repeat(25)));assert.throws(()=>readTextLayout({align:'center',lineHeight:0}));
});
test('individual letter colors and layout survive project validation',()=>{
 const edit={...sample.letterEdits[0],colors:{face:'#ff2244'}};
 const p=readProject({...sample,text:'HI\nTHERE',textLayout:{align:'center',lineHeight:160},letterEdits:[edit]});
 assert.deepEqual(p.letterEdits[0],edit);assert.equal(p.textLayout.lineHeight,160);
 assert.equal(letterColor(edit,sample.colors,'face'),'#ff2244');assert.equal(letterColor(edit,sample.colors,'shell'),sample.colors.shell);
 assert.throws(()=>readProject({...sample,letterEdits:[{...edit,colors:{face:'red'}}]}));
 assert.throws(()=>readProject({...sample,letterEdits:[{...edit,colors:{unknown:'#123456'}}]}));
});

const {TEMPLATES,templateProject}=await load('js/templates.js');
test('every starter template is a valid independent offline project',()=>{
 assert.equal(TEMPLATES.length,6);
 assert.equal(new Set(TEMPLATES.map(t=>t.id)).size,TEMPLATES.length);
 for(const t of TEMPLATES){
  const p=readProject(templateProject(t.id));
  assert.equal(p.text,t.text);assert.equal(p.font,t.font);
  assert.ok(existsSync(new URL('../fonts/'+p.font.slice(4),import.meta.url)));
  p.colors.face='#000000';
  assert.equal(templateProject(t.id).colors.face,t.colors.face);
 }
 assert.throws(()=>templateProject('unknown'));
});

test('curved lettering is symmetric, rigid and backward compatible',()=>{
 for(const angle of [-90,-45,0,45,90]){
  const l=arcPose(0,0,100,angle),r=arcPose(100,0,100,angle),m=arcPose(50,0,100,angle);
  assert.ok(Math.abs(l.x+r.x-100)<1e-8);assert.ok(Math.abs(l.y-r.y)<1e-8);
  assert.ok(Math.abs(l.angle+r.angle)<1e-8);assert.equal(m.x,50);assert.equal(m.y,0);
  if(angle>0){assert.ok(l.y<0);assert.ok(l.angle>0);}
  if(angle<0){assert.ok(l.y>0);assert.ok(l.angle<0);}
 }
 const layout={align:'left',lineHeight:140,arc:60};
 assert.deepEqual(readProject({...sample,textLayout:layout}).textLayout,layout);
 assert.throws(()=>readProject({...sample,text:'A\nB',textLayout:layout}));
 assert.throws(()=>readTextLayout({...layout,arc:91}));
 assert.deepEqual(readTextLayout({...layout,arc:0}),{align:'left',lineHeight:140});
});

test('LED placement choices: every option is complete, saved in projects and checked against the letters',()=>{
 const {LIGHTING,LIGHTING_MODES,readLighting,strokeWidth,suggestLighting,fitCheck,suggestColors}=lighting;
 assert.deepEqual(LIGHTING_MODES,['front','halo','sides','all','neon','none']);
 for(const k of LIGHTING_MODES){const m=LIGHTING[k];assert.ok(m.name&&m.short&&m.when&&m.built&&m.needs.length&&m.depth>=5&&m.wall>=1.2,k);}
 assert.equal(LIGHTING.none.led,0);assert.equal(LIGHTING.none.face,false);assert.equal(LIGHTING.none.solid,true);assert.equal(LIGHTING.neon.face,false);
 assert.equal(readLighting('bogus'),'front');
 // A 20 mm wide bar 100 mm long: stroke width about 20 mm.
 const bar={outer:[{x:0,y:0},{x:100,y:0},{x:100,y:20},{x:0,y:20}],holes:[]};
 assert.ok(Math.abs(strokeWidth([bar])-16.7)<0.5);
 const ring={outer:[{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100}],holes:[[{x:10,y:10},{x:90,y:10},{x:90,y:90},{x:10,y:90}]]};
 assert.ok(Math.abs(strokeWidth([ring])-10)<0.01);
 assert.equal(suggestLighting(30,2.4),'front');assert.equal(suggestLighting(12,2.4),'neon');assert.equal(suggestLighting(8,2.4),'none');
 assert.equal(fitCheck('front',30,2.4).level,'ok');assert.equal(fitCheck('front',12,2.4).level,'tight');assert.equal(fitCheck('front',6,2.4).level,'bad');
 assert.equal(fitCheck('neon',12,2.4).level,'ok');assert.equal(fitCheck('neon',30,2.4).level,'tight');assert.equal(fitCheck('none',1,2.4).level,'ok');
 const c=suggestColors('sides',{shell:'#2f6fed',base:'#39424f',face:'#f5f7fa'});assert.equal(c.shell,'#f5f7fa');assert.equal(c.face,'#2f6fed');
 const h=suggestColors('halo',{shell:'#2f6fed',base:'#39424f',face:'#f5f7fa'});assert.equal(h.face,'#2f6fed');
 assert.equal(readProject({...sample,lighting:'halo'}).lighting,'halo');
 assert.throws(()=>readProject({...sample,lighting:'disco'}));
 assert.equal(captureProject({...sample,lighting:'front',source:{kind:'text'}},'default').lighting,undefined);
 assert.equal(captureProject({...sample,lighting:'neon',source:{kind:'text'}},'default').lighting,'neon');
});

test('joined script pieces are saved only when switched on and must be true or false',()=>{
 assert.equal(captureProject({...sample,source:{kind:'text'}},'default').joinPieces,undefined);
 const j=captureProject({...sample,joinPieces:true,source:{kind:'text'}},'default');
 assert.equal(j.joinPieces,true);assert.equal(readProject(j).joinPieces,true);
 assert.throws(()=>readProject({...sample,joinPieces:'yes'}));
});
test('Halo gap, neon strip width and the extra light checks',()=>{
 const {fitCheck,lightChecks,suggestLighting}=lighting;
 // Neon groove = strip + 0.4 mm, centred, with at least 1.2 mm of wall either side.
 assert.equal(fitCheck('neon',8,2.4,{neonWidth:6}).level,'bad');
 assert.equal(fitCheck('neon',10,2.4,{neonWidth:6}).level,'ok');
 assert.equal(fitCheck('neon',12,2.4,{neonWidth:10}).level,'bad');
 assert.equal(suggestLighting(10,2.4),'neon');
 const lv=(m,o)=>lightChecks(m,o).map(c=>c.level);
 assert.deepEqual(lv('front',{depth:15}),['tight','info']);assert.deepEqual(lv('front',{depth:35}),['ok','info']);
 assert.deepEqual(lv('halo',{haloGap:8}),['tight','info']);assert.deepEqual(lv('halo',{haloGap:20}),['ok','info']);
 assert.deepEqual(lv('none',{stroke:2}),['tight']);assert.deepEqual(lv('none',{stroke:12}),[]);
 const halo=captureProject({...sample,lighting:'halo',haloGap:25,source:{kind:'text'}},'default');
 assert.equal(halo.haloGap,25);assert.equal(readProject(halo).haloGap,25);
 const neon=captureProject({...sample,lighting:'neon',neonWidth:8,source:{kind:'text'}},'default');
 assert.equal(neon.neonWidth,8);assert.equal(neon.haloGap,undefined);assert.equal(readProject(neon).neonWidth,8);
 assert.throws(()=>readProject({...sample,lighting:'halo',haloGap:100}));
 assert.throws(()=>readProject({...sample,lighting:'neon',neonWidth:7}));
});


const {letterParams, fabricationDimensions, sliceSlabPart, readLetterDimensions}=await load('js/letter-dimensions.js');
test('per-letter millimetre overrides are optional, independently inherited and portable',()=>{
 const e={...sample.letterEdits[0],dimensions:{depth:24,wall:3.5,baseT:4.2,faceT:2}};
 const p=readProject({...sample,letterEdits:[e]});assert.deepEqual(p.letterEdits[0],e);
 assert.deepEqual(captureProject({...p,source:{kind:'text'}},'default'),p);
 assert.equal(readProject(sample).letterEdits[0].dimensions,undefined);
 assert.equal(readProject({...sample,letterEdits:[{...e,dimensions:{}}]}).letterEdits[0].dimensions,undefined);
 for(const invalid of [null,[],{depth:501},{depth:NaN},{wall:1},{baseT:'4'},{faceT:0},{foo:1},JSON.parse('{"__proto__":2}')])
   assert.throws(()=>readLetterDimensions(invalid),/Invalid letter dimension/);
 const globals={depth:35,wall:2.4,baseT:3,faceT:3,tolerance:.3};
 const mixed=letterParams(globals,{dimensions:{depth:20,baseT:6}});
 assert.equal(mixed.depth,20);assert.equal(mixed.baseT,6);assert.equal(mixed.faceT,3);
 assert.equal(letterParams({...globals,wall:4},{dimensions:{depth:20}}).wall,4);
 assert.equal(letterParams(globals,e,'laser').depth,35);
 const h=createHistory();h.push(sample);h.push(p);assert.deepEqual(h.undo(),sample);assert.deepEqual(h.redo(),p);
});
test('shallow letters keep diffuser inside their own shell and slice independently',()=>{
 const a=fabricationDimensions({depth:5,wall:2.4,baseT:2,faceT:8},{face:true,solid:false});
 assert.equal(a.faceT,4);assert.equal(a.requestedFaceT,8);assert.equal(sliceSlabPart(a,1),'base');
 assert.equal(sliceSlabPart(a,2.5),null);assert.equal(sliceSlabPart(a,3.1),'face');assert.equal(sliceSlabPart(a,7.1),null);
 const b=fabricationDimensions({depth:40,wall:3,baseT:4,faceT:2},{face:true,solid:true});
 assert.equal(sliceSlabPart(b,10),'shell');assert.equal(sliceSlabPart(b,43),'face');assert.equal(sliceSlabPart(b,-1),null);
 const c=fabricationDimensions({depth:5,wall:2,baseT:3,faceT:8},{face:false,solid:true});
 assert.equal(sliceSlabPart(c,6),'shell');assert.equal(sliceSlabPart(c,8.1),null);
});
const deepLink=await import(dataUrl(read('js/deep-link.js').replace("'./text-layout.js'",JSON.stringify(dataUrl(read('js/text-layout.js'))))));
test('links from the landing page open words or a sample, and reject bad input',()=>{
 const {readDeepLink,toBase64Url}=deepLink;
 assert.equal(readDeepLink(''),null);
 assert.equal(readDeepLink('#'),null);
 assert.equal(readDeepLink('#other=1'),null);
 assert.equal(readDeepLink('#text=%20%20'),null);
 assert.deepEqual(readDeepLink('#text='+encodeURIComponent("Joe's Bakery")),{text:"Joe's Bakery"});
 assert.deepEqual(readDeepLink('#text=GOOD%0AVIBES'),{text:'GOOD\nVIBES'});
 assert.deepEqual(readDeepLink('#text=Caf%C3%A9+7'),{text:'Café 7'});
 assert.ok(readDeepLink('#text='+'A'.repeat(25)).error);
 assert.ok(readDeepLink('#text=A%09B').error);
 const link=readDeepLink('#project='+toBase64Url(JSON.stringify({...sample,text:'Café'})));
 assert.deepEqual(readProject(link.project),{...sample,text:'Café'});
 assert.ok(readDeepLink('#project=not*base64').error);
 assert.ok(readDeepLink('#project='+toBase64Url('[1,2]')).error);
 assert.ok(readDeepLink('#project='+toBase64Url('{"format":"opensign3d"')).error);
 assert.throws(()=>readProject(readDeepLink('#project='+toBase64Url(JSON.stringify({...sample,font:'https://bad.invalid/x'}))).project));
 assert.ok(readDeepLink('#text='+'A'.repeat(20000)).error);
 const app=read('js/app.js'),launcher=read('js/launcher.js'),shell=read('js/simple-shell.js'),sw=read('sw.js');
 assert.ok(app.includes('readDeepLink(location.hash)')&&app.includes('restoreProject(startLink.project,true)'));
 assert.ok(launcher.includes('hasDeepLink()')&&shell.includes("begin('link')"));
 assert.ok(sw.includes("'./js/deep-link.js'"));
});
