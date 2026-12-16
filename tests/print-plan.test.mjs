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
