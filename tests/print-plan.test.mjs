import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import {buildParts,typefaceAdapter,geometryVolumeMm3} from '../js/geometry.js';
import {planPrintParts,onBuildPlate} from '../js/print-plan.js';
import {weldTriangles} from '../js/solid-mesh.js';

const mini={width:180,depth:180,height:180};
const f=typefaceAdapter(new FontLoader().parse(JSON.parse(readFileSync(new URL('../node_modules/three/examples/fonts/helvetiker_bold.typeface.json',import.meta.url)))));
const part=(geometry,id='base')=>({id,name:id,geometry,isBack:id==='base',colorHex:'#aabbcc'});

test('rectangular plate fits at 90° without geometry alteration', async()=>{
 const geometry=new THREE.BoxGeometry(175,80,2);
 const result=await planPrintParts([part(geometry)],{width:100,depth:200,height:80});
 assert.equal(result.parts[0].rotation,90);
 assert.equal(result.parts[0].geometry,geometry);
 const arranged=onBuildPlate(geometry,90);
 assert.ok(Math.abs(arranged.boundingBox.min.z)<1e-5);
 assert.ok(Math.abs(arranged.boundingBox.max.y-arranged.boundingBox.min.y-175)<1e-4);
});
test('real channel letter contours cap, preserve volume and print on common plane',async()=>{
 for(const glyph of 'TAOB') {
  const {geometries}=buildParts(f.charShapes(glyph,330),{depth:20,wall:2.4,baseT:3,faceT:2,tolerance:0.3});
  const rows=Object.entries(geometries).filter(([,g])=>g).map(([id,g])=>part(g,id));
  const result=await planPrintParts(rows,mini,{bridge:true});
  assert.ok(result.cuts.length>0);
  assert.ok(result.parts.some(p=>p.connector));
  for(const p of result.parts) {
   assert.ok(p.size[0]<=174.0001 && p.size[1]<=174.0001);
   assert.ok(weldTriangles(p.geometry.getAttribute('position').array).triVerts.length);
   if(p.connector){
    assert.equal(p.geometry.boundingBox.max.z,0);
    assert.deepEqual([...p.size].sort((a,b)=>a-b).map(Math.round),[2,5,16]);
   }
  }
  for(const row of rows) {
   const volume=result.parts.filter(p=>!p.connector&&p.id.startsWith(row.id+'-s')).reduce((v,p)=>v+geometryVolumeMm3(p.geometry),0);
   assert.ok(Math.abs(volume-geometryVolumeMm3(row.geometry))<0.2, glyph+' '+row.id);
  }
 }
});
test('do not fabricate a rear splice for a narrow or missing backing',async()=>{
 const narrow=new THREE.BoxGeometry(335,4,3).translate(0,0,1.5);
 const result=await planPrintParts([part(narrow)],mini,{bridge:true});
 assert.equal(result.parts.length,2);
 assert.equal(result.parts.filter(p=>p.connector).length,0);
 assert.equal(result.warnings.length,1);
});
test('reject unsafe split inputs and unprintable height',async()=>{
 const sheet=new THREE.PlaneGeometry(330,90);
 await assert.rejects(planPrintParts([part(sheet)],mini),/closed/);
 const tall=new THREE.BoxGeometry(45,20,181);
 await assert.rejects(planPrintParts([part(tall)],mini),/printer height/);
});

test('manual oblique cut caps the actual finite crossing',async()=>{
 const geo=new THREE.BoxGeometry(300,100,3).translate(150,50,1.5);
 const c={start:[120,-1],end:[178,101],connector:'none'};
 const plan=await planPrintParts([part(geo)],{width:180,depth:180,margin:0},{manualCuts:[c]});
 assert.equal(plan.parts.length,2);
 assert.deepEqual(plan.cuts[0].start,c.start);
 assert.equal(plan.cuts[0].axis,'custom');
 assert.equal(plan.cuts[0].connector,'none');
 assert.ok(Math.abs(plan.parts.reduce((v,p)=>v+geometryVolumeMm3(p.geometry),0)-90000)<0.1);
 await assert.rejects(planPrintParts([part(geo)],mini,{manualCuts:[{...c,end:[150,50]}]}),/stops inside/);
 await assert.rejects(planPrintParts([part(geo)],mini,{manualCuts:[{...c,start:[400,0],end:[400,100]}]}),/does not cross/);
 await assert.rejects(planPrintParts([part(geo)],mini,{manualCuts:[{...c,start:[100,0],end:[100,100]}]}),/still exceeds/);
});
test('manual cuts stop at existing cuts and can target an already fitting glyph',async()=>{
 const geo=new THREE.BoxGeometry(120,120,3).translate(60,60,1.5);
 const plan=await planPrintParts([part(geo)],mini,{manualCuts:[
  {start:[60,-1],end:[60,121],connector:'none'},
  {start:[-1,65],end:[60,65],connector:'bridge'}
 ]});
 assert.equal(plan.parts.filter(p=>!p.connector).length,3);
 assert.equal(plan.parts.filter(p=>p.connector).length,1);
 assert.equal(plan.parts.find(p=>p.connector).cutNumber,2);
});
test('flush key has 0.3 mm side clearance and both halves have a blind 1.5 mm pocket',async()=>{
 const backing=new THREE.BoxGeometry(300,100,3).translate(150,50,1.5);
 const c={start:[150,-1],end:[150,101],connector:'flush'};
 const plan=await planPrintParts([part(backing)],mini,{manualCuts:[c]});
 const key=plan.parts.find(p=>p.connector);
 assert.equal(plan.cuts[0].connector,'flush');
 assert.equal(key.connectorType,'flush');
 assert.ok(Math.abs(key.size[2]-1.3)<1e-5);
 for(const leaf of plan.parts.filter(p=>!p.connector)) {
   const actual=geometryVolumeMm3(leaf.geometry);
   const target=45000-16.6*5.6*1.5/2;
   assert.ok(Math.abs(actual-target)<0.1,actual+' != '+target);
 }
 const thin=new THREE.BoxGeometry(300,100,2).translate(150,50,1);
 const bad=await planPrintParts([part(thin)],mini,{manualCuts:[c]});
 assert.equal(bad.cuts[0].connector,'none');
 assert.equal(bad.warnings.length,1);
});
