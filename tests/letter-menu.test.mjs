import test from 'node:test';
import assert from 'node:assert/strict';
import {FACE_MODES,faceMode,withFaceMode,letterMode,anyChanged,letterFaces,placeFloating,isNarrow} from '../js/letter-menu.js';
import {captureProject} from '../js/project.js';

test('face modes read and write the per-letter visibility record',()=>{
 assert.deepEqual(FACE_MODES,['show','glass','hide']);
 assert.equal(faceMode(undefined,'face'),'show');
 assert.equal(faceMode({face:true},'face'),'show');
 assert.equal(faceMode({face:'glass'},'face'),'glass');
 assert.equal(faceMode({face:false},'face'),'hide');
 const before={shell:true,base:true,face:true};
 const glass=withFaceMode(before,'face','glass');
 assert.deepEqual(glass,{shell:true,base:true,face:'glass'});
 assert.deepEqual(before,{shell:true,base:true,face:true},'original record is not changed');
 assert.equal(withFaceMode(glass,'shell','hide').shell,false);
 assert.equal(withFaceMode({shell:false},'shell','show').shell,true);
 // Older code treats anything but false as visible, so see-through still counts as shown.
 assert.notEqual(withFaceMode(null,'base','glass').base,false);
});

test('whole-letter mode and the "anything changed" check',()=>{
 assert.equal(letterMode({shell:true,base:true,face:true},['shell','base','face']),'show');
 assert.equal(letterMode({shell:'glass',base:'glass'},['shell','base']),'glass');
 assert.equal(letterMode({shell:false,base:true},['shell','base']),'mixed');
 assert.equal(letterMode({},[]),'show');
 assert.equal(anyChanged([{shell:true,base:true,face:true}]),false);
 assert.equal(anyChanged([{shell:true,base:true,face:true},{shell:'glass',base:true,face:true}]),true);
 assert.equal(anyChanged([{shell:true,base:false,face:true}]),true);
});

test('each letter lists only the parts it has, with plain names',()=>{
 const g={shell:{},base:{},face:{}};
 const front=letterFaces({geometries:g,dimensions:{solid:false},lighting:'front'});
 assert.deepEqual(front.map(f=>f.part),['face','shell','base']);
 assert.deepEqual(front.map(f=>f.label),['Front cover','Letter walls','Back plate']);
 const neon=letterFaces({geometries:{shell:{},base:{}},dimensions:{solid:false},lighting:'neon'});
 assert.deepEqual(neon.map(f=>f.part),['shell','base']);
 assert.match(neon[0].note,/neon groove/);
 const halo=letterFaces({geometries:{shell:{},base:{}},dimensions:{},lighting:'halo',spacers:2});
 assert.match(halo[1].note,/spacer pegs/);
 const solid=letterFaces({geometries:{shell:{},base:{}},dimensions:{solid:true}});
 assert.equal(solid[0].label,'Solid letter');
 assert.deepEqual(letterFaces(null),[]);
});

const rect=(left,top,w,h)=>({left,top,right:left+w,bottom:top+h});
const hits=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
test('the quick bar sits next to the letter, inside the view, without covering it',()=>{
 const view=rect(0,0,1000,700),size={width:320,height:56};
 const letter=rect(400,300,200,150);
 const p=placeFloating(letter,size,view);
 assert.equal(p.side,'above');
 const box=rect(p.left,p.top,size.width,size.height);
 assert.ok(!hits(box,letter));
 assert.ok(box.left>=0&&box.right<=1000&&box.top>=0);
 // Letter near the top edge: the bar drops below it.
 const high=rect(400,10,200,150),q=placeFloating(high,size,view);
 assert.equal(q.side,'below');
 assert.ok(!hits(rect(q.left,q.top,size.width,size.height),high));
 // Letter against the left edge: the bar is pushed back inside the view.
 const edge=rect(0,300,60,100),e=placeFloating(edge,size,view);
 assert.ok(e.left>=8);
 // A panel above the letter (like the settings card) moves the bar below.
 const card=rect(300,150,400,140),o=placeFloating(letter,size,view,[card]);
 assert.equal(o.side,'below');
 assert.ok(!hits(rect(o.left,o.top,size.width,size.height),card));
});

test('a narrow phone view still keeps the bar on screen',()=>{
 const view=rect(0,0,375,500),size={width:330,height:52};
 const letter=rect(60,120,260,260);
 const p=placeFloating(letter,size,view);
 assert.ok(p.left>=8&&p.left+size.width<=367);
 assert.ok(p.top>=8&&p.top+size.height<=492);
 assert.ok(!hits(rect(p.left,p.top,size.width,size.height),letter));
});

test('face view modes are never saved into the project file',()=>{
 const state={source:{kind:'text'},text:'AB',target:'printer',targetWidth:null,colors:{shell:'#ffffff',base:'#222222',face:'#eeeeee'},ledColor:'#ffffff',sheet:{w:600,h:400,gap:6},
  letterEdits:[],letterVis:[{shell:'glass',base:true,face:false}],height:100,depth:35,wall:2,baseT:3,faceT:2,tolerance:.2,spacing:0,ledIntensity:.6};
 const p=captureProject(state,'default');
 assert.ok(p);
 assert.equal(JSON.stringify(p).includes('glass'),false);
});

test('the Faces panel docks at the bottom only on narrow views', () => {
 assert.equal(isNarrow({left:0,right:390}),true,'phone');
 assert.equal(isNarrow({left:0,right:560}),true,'small window');
 assert.equal(isNarrow({left:0,right:768}),false,'iPad portrait keeps the floating panel');
 assert.equal(isNarrow({left:0,right:1060}),false,'desktop');
});
