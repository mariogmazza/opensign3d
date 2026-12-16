import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import {buildParts,typefaceAdapter,geometryVolumeMm3,estimateBom,mergeGeometryList} from '../js/geometry.js';
import {planPrintParts,onBuildPlate} from '../js/print-plan.js';
import {weldTriangles} from '../js/solid-mesh.js';
import {letterParams} from '../js/letter-dimensions.js';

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

test('hidden seam dowel preserves both outer faces and removes only two blind bores',async()=>{
 const thick=new THREE.BoxGeometry(300,100,9).translate(150,50,4.5);
 const c={start:[150,-1],end:[150,101],connector:'dowel'};
 const result=await planPrintParts([part(thick)],mini,{manualCuts:[c]});
 assert.equal(result.cuts[0].connector,'dowel');
 const pin=result.parts.find(p=>p.connector);
 assert.equal(pin.connectorType,'dowel');
 assert.deepEqual(pin.size.map(n=>Math.round(n*100)/100),[12,4,4]);
 const expectedBore=24*2.3**2*Math.sin(Math.PI/12)/2 * 6.3;
 for(const piece of result.parts.filter(p=>!p.connector)) {
   assert.ok(Math.abs(135000-geometryVolumeMm3(piece.geometry)-expectedBore)<0.15);
   assert.equal(piece.geometry.boundingBox.min.z,0);
   assert.equal(piece.geometry.boundingBox.max.z,9);
 }
 await assert.rejects(planPrintParts([part(thick)],mini,{manualCuts:[
   c,{start:[-1,50],end:[150,50],connector:'none'}
 ]}),/too close to an earlier dowel/);
 const thin=new THREE.BoxGeometry(300,100,3).translate(150,50,1.5);
 const omitted=await planPrintParts([part(thin)],mini,{manualCuts:[c]});
 assert.equal(omitted.cuts[0].connector,'none');
 assert.equal(omitted.warnings.length,1);
 assert.ok(omitted.parts.every(p=>!p.connector));
});

test('hidden seam dowel chooses the filled shell of an actual solid letter',async()=>{
 const {geometries}=buildParts(f.charShapes('I',140),{depth:22,wall:2.4,baseT:3,faceT:2,tolerance:0.3,solid:true});
 geometries.shell.computeBoundingBox();
 const {min,max}=geometries.shell.boundingBox;
 const y=(min.y+max.y)/2, x=(min.x+max.x)/2;
 const c={start:[x-200,y],end:[x+200,y],connector:'dowel'};
 const rows=Object.entries(geometries).filter(([,g])=>g).map(([id,g])=>({...part(g,id),isDowel:id==='shell'}));
 const result=await planPrintParts(rows,mini,{manualCuts:[c]});
 assert.ok(result.parts.find(p=>p.connector&&p.id.startsWith('shell-dowel')));
 for (const p of result.parts) assert.ok(weldTriangles(p.geometry.getAttribute('position').array).triVerts.length);
});

test('integrated plug fits its blind socket without extra loose parts',async()=>{
 const solid=new THREE.BoxGeometry(300,100,8).translate(150,50,4);
 const c={start:[150,-1],end:[150,101],connector:'plug'};
 const plan=await planPrintParts([part(solid)],mini,{manualCuts:[c]});
 assert.equal(plan.cuts[0].connector,'plug');
 assert.deepEqual(plan.cuts[0].integratedJoints[0].socketDirection,[-1,0]);
 assert.equal(plan.parts.length,2);
 assert.ok(plan.parts.every(p=>!p.connector));
 const tenon=plan.parts.find(p=>p.joints[0].role==='plug'), socket=plan.parts.find(p=>p.joints[0].role==='socket');
 assert.ok(Math.abs(geometryVolumeMm3(tenon.geometry)-120000-6*5*3.2)<0.1);
 assert.ok(Math.abs(120000-geometryVolumeMm3(socket.geometry)-6.3*5.6*3.8)<0.1);
 assert.ok(Math.abs(tenon.geometry.boundingBox.min.x-144)<0.0001);
 assert.ok(Math.abs(socket.geometry.boundingBox.max.x-150)<0.0001);
 const thin=new THREE.BoxGeometry(300,100,4).translate(150,50,2);
 const omit=await planPrintParts([part(thin)],mini,{manualCuts:[c]});
 assert.equal(omit.cuts[0].connector,'none');assert.equal(omit.warnings.length,1);
 await assert.rejects(planPrintParts([part(solid)],mini,{manualCuts:[c,{start:[-1,50],end:[150,50],connector:'none'}]}),/earlier dowel or plug/);
});

test('later cuts away from an integrated joint only label its actual two tiles',async()=>{
 const solid=new THREE.BoxGeometry(300,100,8).translate(150,50,4);
 const result=await planPrintParts([part(solid)],mini,{manualCuts:[
   {start:[150,-1],end:[150,101],connector:'plug'},
   {start:[-1,20],end:[150,20],connector:'none'}
 ]});
 assert.equal(result.parts.length,3);
 assert.equal(result.parts.filter(p=>p.joints?.length).length,2);
 assert.equal(result.parts.filter(p=>/cut 1/.test(p.name)).length,2);
});

test('independent fabrication dimensions regenerate the actual wall, back, face and print bounds',async()=>{
 const rect=()=>new THREE.Shape([new THREE.Vector2(0,0),new THREE.Vector2(40,0),new THREE.Vector2(40,60),new THREE.Vector2(0,60)]);
 const global={depth:100,wall:2.4,baseT:3,faceT:3,tolerance:0.3,lighting:'front'};
 const a=buildParts([rect()],letterParams(global,{dimensions:{depth:24,wall:3.2,baseT:4,faceT:2}}));
 const b=buildParts([rect()],letterParams(global,{dimensions:{depth:42}}));
 const z=g=>[g.boundingBox.min.z,g.boundingBox.max.z].map(n=>Math.round(n*100)/100);
 assert.deepEqual(z(a.geometries.shell),[4,28]);
 assert.deepEqual(z(a.geometries.base),[0,4]);
 assert.deepEqual(z(a.geometries.face),[26,28]);
 assert.deepEqual(z(b.geometries.shell),[3,45]);
 assert.deepEqual(z(b.geometries.face),[42,45]);
 assert.ok(Math.abs(geometryVolumeMm3(a.geometries.shell)-(40*60-(40-6.4)*(60-6.4))*24)<.1);
 assert.ok(Math.abs(geometryVolumeMm3(b.geometries.shell)-(40*60-(40-4.8)*(60-4.8))*42)<.1);
 const bounds=a.bounds.clone().union(b.bounds);
 const geometries=Object.fromEntries(['shell','base','face'].map(k=>[k,mergeGeometryList([a.geometries[k],b.geometries[k]])]));
 const bom=estimateBom({bounds,geometries,letters:[a,b]},global);
 assert.equal(bom.depthMm,45);
 assert.ok(bom.filamentG>0 && bom.ledM>0);
 const rows=d=>Object.entries(d.geometries).map(([id,g])=>part(g,id));
 await planPrintParts(rows(a),{...mini,height:30});
 await assert.rejects(planPrintParts(rows(b),{...mini,height:30}),/printer height/);
 const c=buildParts([rect()],letterParams(global,{dimensions:{depth:5,faceT:8}}));
 assert.deepEqual(z(c.geometries.face),[4,8]);
 assert.match(c.warnings.join(' '),/Diffuser thickness limited/);
 const laser=buildParts([rect()],letterParams(global,{dimensions:{depth:24}},'laser'));
 assert.deepEqual(z(laser.geometries.shell),[3,103]);
});
