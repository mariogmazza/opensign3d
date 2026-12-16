import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {applyLetterPlacement,letterPlacementFlags} from '../js/letter-placement.js';
import {dragEdit} from '../js/workplane.js';
import {readProject,captureProject} from '../js/project.js';

function fixture(){
 const shell=new THREE.BoxGeometry(20,10,4).translate(10,5,2);
 const base=new THREE.BoxGeometry(20,10,2).translate(10,5,-1);
 const glow=shell.clone();
 shell.computeBoundingBox();base.computeBoundingBox();
 return {bounds:new THREE.Box3().union(shell.boundingBox).union(base.boundingBox),geometries:{shell,base},glow};
}
const close=(a,b)=>assert.deepEqual(a.map(v=>Math.round(v*1e5)/1e5),b);
test('rigid XYZ placement transforms shell, back and glow around nominal rear pivot',()=>{
 const d=fixture();
 const edit={dz:5,rotationX:90,rotationY:90};
 applyLetterPlacement(d,edit);
 close(d.bounds.min.toArray(),[5,1,-5]);
 close(d.bounds.max.toArray(),[15,7,15]);
 close(d.glow.boundingBox.min.toArray(),d.geometries.shell.boundingBox.min.toArray().map(v=>Math.round(v*1e5)/1e5));
 assert.deepEqual(d.placement,{raised:true,tilted:true,nonplanar:true});
});
test('laser stays planar; an ordinary workplane drag preserves 3D values',()=>{
 const d=fixture(), edit={dx:0,dy:0,dz:5,rotationX:90,rotationY:-12};
 const before=d.geometries.shell.getAttribute('position').array.slice();
 applyLetterPlacement(d,edit,{target:'laser'});
 assert.deepEqual(d.geometries.shell.getAttribute('position').array,before);
 assert.deepEqual(d.placement,{raised:false,tilted:false,nonplanar:false});
 assert.equal(letterPlacementFlags({dz:-2}).raised,true);
 const move=dragEdit('move',edit,{x:1,y:1},{x:7,y:9},{x:0,y:0});
 assert.deepEqual(move,{...edit,dx:6,dy:8});
});
const sample={format:'opensign3d',version:1,font:'default',text:'TEST',target:'printer',height:150,depth:60,wall:2.4,baseT:3,faceT:3,tolerance:.3,spacing:0,ledIntensity:.7,targetWidth:null,colors:{shell:'#123456',base:'#000000',face:'#ffffff'},ledColor:'#ffffff',sheet:{w:600,h:400,gap:6},letterEdits:[{scale:100,dx:0,dy:0,solid:false}]};
test('portable projects preserve placement without rewriting legacy files',()=>{
 const edit={...sample.letterEdits[0],dz:70,rotationX:40,rotationY:-30,rotation:10};
 const edited={...sample,letterEdits:[edit]};
 assert.deepEqual(readProject(sample),sample);
 assert.deepEqual(readProject(edited),edited);
 assert.deepEqual(captureProject({...edited,source:{kind:'text'}},'default').letterEdits,[edit]);
 for(const bad of [{dz:10001},{dz:Infinity},{rotationX:181},{rotationY:'0'}]) {
  assert.throws(()=>readProject({...sample,letterEdits:[{...edit,...bad}]}),/Invalid letter/);
 }
});
