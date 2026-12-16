import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {planStaggeredFront, staggerFrontCuts} from '../js/front-plan.js';
import {planPrintParts} from '../js/print-plan.js';
import {geometryVolumeMm3} from '../js/geometry.js';

const plate={width:180,depth:180,height:180};
const geometry=(width,depth=90)=>new THREE.BoxGeometry(width,depth,2).translate(width/2,depth/2,1);
const part=geometry=>({geometry,id:'face',name:'diffuser'});
const seam=(at,depth=90)=>({axis:'X',at,span:[0,depth]});

test('validates shifted diffuser geometry against the same plate and preserves volume',async()=>{
 const source=geometry(328);
 const {plan,warning}=await planStaggeredFront([part(source)],[seam(164)],plate);
 assert.equal(warning,null);
 assert.equal(plan.parts.length,2);
 assert.ok(Math.abs(plan.cuts[0].start[0]-164)>=3);
 assert.ok(plan.parts.every(p=>p.size[0]<=174 && p.size[1]<=174));
 assert.ok(Math.abs(plan.parts.reduce((v,p)=>v+geometryVolumeMm3(p.geometry),0)-328*90*2)<0.1);
 plan.parts.forEach(p=>p.geometry.dispose());
 source.dispose();
});

test('an exact pair of max-size pieces cannot stagger and keeps existing shared cuts',async()=>{
 const source=geometry(348);
 const existing=await planPrintParts([part(source)],plate);
 assert.equal(existing.parts.length,2);
 const {plan,warning}=await planStaggeredFront([part(source)],existing.cuts,plate);
 assert.equal(plan,null);
 assert.match(warning,/No staggered diffuser cuts fit/);
 existing.parts.forEach(p=>p.geometry.dispose());
 source.dispose();
});

test('a diffuser that fits is exported intact; no diffuser is a clear non-plan',async()=>{
 const source=geometry(90);
 const {plan,warning}=await planStaggeredFront([part(source)],[seam(40)],plate);
 assert.equal(plan.parts[0].geometry,source);
 assert.deepEqual(plan.cuts,[]);
 assert.equal(warning,null);
 assert.match((await planStaggeredFront([],[],plate)).warning,/No separate diffuser/);
 source.dispose();
});

test('oblique stagger translates rather than rotating and never adds a connector',()=>{
 const [candidate]=staggerFrontCuts([{axis:'custom',start:[30,0],end:[70,90],connector:'flush'}]);
 assert.notEqual(candidate[0].start[0],30);
 assert.ok(Math.abs((candidate[0].end[0]-candidate[0].start[0])-40)<1e-7);
 assert.ok(Math.abs((candidate[0].end[1]-candidate[0].start[1])-90)<1e-7);
 assert.equal(candidate[0].connector,'none');
});
