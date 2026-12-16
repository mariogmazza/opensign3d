// Layout and capped cutting for one letter at a time, in design-space millimetres.
import * as THREE from 'three';
import {weldTriangles, unpackSolid} from './solid-mesh.js';

let kernel;
async function loadKernel() {
  if (!kernel) kernel = (async () => {
    const {default: Module} = typeof window === 'undefined'
      ? await import('manifold-3d')
      : await import('https://unpkg.com/manifold-3d@3.5.4/manifold.js');
    const wasm = await Module();
    wasm.setup();
    return wasm.Manifold;
  })().catch(error => { kernel = null; throw error; });
  return kernel;
}
const AXES = [[1,0,0],[0,1,0]];
const EPS = 0.0001;
const size = b => b.max.map((n,i) => n - b.min[i]);
const fromBox3 = b => ({min:b.min.toArray(),max:b.max.toArray()});
const joined = boxes => ({
  min:[0,1,2].map(i => Math.min(...boxes.map(b=>b.min[i]))),
  max:[0,1,2].map(i => Math.max(...boxes.map(b=>b.max[i])))
});
function limits({width,depth,height=Infinity,margin=3}) {
  if (!Number.isFinite(width) || !Number.isFinite(depth) || !Number.isFinite(margin) ||
      margin < 0 || !(height > 0) || width <= 2*margin || depth <= 2*margin)
    throw Error('Enter a positive build area larger than the edge clearance.');
  return [width-2*margin,depth-2*margin,height];
}
function fit(b, l) {
  const [w,d,h] = size(b);
  if(h>l[2]+EPS) return null;
  if(w<=l[0]+EPS&&d<=l[1]+EPS) return 0;
  if(d<=l[0]+EPS&&w<=l[1]+EPS) return 90;
  return null;
}
export function flatPartFit(geometry, plate) {
  geometry.computeBoundingBox();
  return fit(fromBox3(geometry.boundingBox),limits(plate));
}
export function onBuildPlate(source, rotation=0) {
  const geometry=source.clone();
  if(rotation===90) geometry.rotateZ(Math.PI/2);
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox;
  geometry.translate(-(min.x+max.x)/2,-(min.y+max.y)/2,-min.z);
  return geometry;
}
function solidFromGeometry(Manifold, geometry) {
  const flat=geometry.index?geometry.toNonIndexed():geometry;
  try { return new Manifold(weldTriangles(flat.getAttribute('position').array)); }
  finally { if(flat!==geometry) flat.dispose(); }
}
function solidToGeometry(solid) {
  const positions=unpackSolid(solid.getMesh());
  weldTriangles(positions);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}
function cutChoice(bounds,l) {
  const [w,d]=size(bounds);
  // Minimize the conservative count of rectangular tiles, then choose
  // the orientation needing the lowest maximum per-axis subdivision.
  const candidates=[[l[0],l[1]],[l[1],l[0]]].map(([x,y])=>{
    const counts=[Math.ceil((w-EPS)/x),Math.ceil((d-EPS)/y)];
    return {counts,total:counts[0]*counts[1],peak:Math.max(...counts)};
  }).sort((a,b)=>a.total-b.total||a.peak-b.peak);
  const [nx,ny]=candidates[0].counts;
  const axis=nx>ny?0:1;
  const count=axis===0?nx:ny;
  return {axis,at:bounds.min[axis]+(bounds.max[axis]-bounds.min[axis])*Math.floor(count/2)/count};
}
function findRearBridge(Manifold, backing, axis, at, track, own, occupied) {
  const box=backing.boundingBox(), alternate=1-axis;
  // Check that the entire bridge plus edge buffer lies inside the actual
  // rear plate. A glyph's bounding rectangle alone misses holes and curves.
  const width=5,length=16, clear=1;
  const z=box.min[2];
  if(box.max[2]-z<0.5) return null;
  const footprint=axis===0?[length,width]:[width,length];
  const lo=box.min[alternate]+width/2+clear, hi=box.max[alternate]-width/2-clear;
  if(hi<lo) return null;
  for(let i=0;i<17;i++) {
    const f=i===0?0.5:(i-1)/15;
    const center=axis===0?[at,lo+(hi-lo)*f]:[lo+(hi-lo)*f,at];
    if(occupied.some(b=>[0,1].every(k=>center[k]+footprint[k]/2+clear>b.min[k]&&center[k]-footprint[k]/2-clear<b.max[k]))) continue;
    const prism=track(Manifold.cube([footprint[0]+2*clear,footprint[1]+2*clear,0.2],true));
    const probe=track(prism.translate([center[0],center[1],z+0.25]));
    const outside=track(Manifold.difference(probe,backing));
    const inside=outside.isEmpty()||outside.volume()<0.00001;
    for(const m of [prism,probe,outside]) {own.delete(m);m.delete();}
    if(inside) {
      const raw=track(Manifold.cube([...footprint,2],true));
      return track(raw.translate([center[0],center[1],z-1]));
    }
  }
  return null;
}

/** parts is the shell/base/front of ONE glyph, in shared design coordinates.
 * Returned geometries remain in design coordinates. Source meshes are never disposed.
 * New meshes are caller-owned. With bridge enabled, isBack marks the rear plate. */
export async function planPrintParts(parts, plate, {split=true,bridge=false}={}) {
  const l=limits(plate), cuts=[], warnings=[];
  if(!parts.length) return {parts:[],cuts,warnings};
  for(const p of parts) p.geometry.computeBoundingBox();
  const inputBoxes=parts.map(p=>fromBox3(p.geometry.boundingBox));
  const good=inputBoxes.map(b=>fit(b,l));
  if(good.every(r=>r!==null))
    return {parts:parts.map((p,i)=>({...p,rotation:good[i],size:size(inputBoxes[i]),segment:1})),cuts,warnings};
  if(inputBoxes.some(b=>size(b)[2]>l[2]+EPS))
    throw Error('This letter is too thick for the printer height. Reduce the depth or use a taller printer.');
  if(!split) throw Error('This letter needs to be cut to fit the selected build plate.');
  const Manifold=await loadKernel(), owned=new Set(), results=[], bridgeLocations=[];
  const track = s => (owned.add(s),s);
  const release = s => {owned.delete(s);s.delete();};
  let visited=0,segment=0;
  try {
    const recur=(rows,depth)=>{
      if(++visited>63 || depth>12) throw Error('Too many cuts. Scale down this letter or choose a larger plate.');
      const fits=rows.map(r=>fit(r.solid.boundingBox(),l));
      if(fits.every(r=>r!==null)) {
        segment++;
        rows.forEach(({solid,p},i)=>{
          const geometry=solidToGeometry(solid);
          results.push({...p,id:p.id+'-s'+segment,name:p.name+' / piece '+segment,geometry,rotation:fits[i],size:size(solid.boundingBox()),segment});
          release(solid);
        });
        return;
      }
      const bounds=joined(rows.map(r=>r.solid.boundingBox()));
      const {axis,at}=cutChoice(bounds,l);
      const backing=bridge&&rows.find(r=>r.p.isBack);
      const bridgeSolid=backing&&findRearBridge(Manifold,backing.solid,axis,at,track,owned,bridgeLocations);
      const sides=[[],[]];
      for(const {solid,p} of rows) {
        const b=solid.boundingBox();
        if(b.min[axis]>=at-EPS) sides[0].push({solid,p});
        else if(b.max[axis]<=at+EPS) sides[1].push({solid,p});
        else {
          const [a,b]=solid.splitByPlane(AXES[axis],at).map(track);
          if([a,b].some(m=>m.status()!=='NoError') || Math.abs(a.volume()+b.volume()-solid.volume())>Math.max(1e-3,1e-5*solid.volume()))
            throw Error('The cut failed the solid-volume check.');
          [a,b].forEach((m,i)=>{ if(m.isEmpty()) release(m);else sides[i].push({solid:m,p}); });
          release(solid);
        }
      }
      if(!sides.every(side=>side.length)) throw Error('Could not cut a printable piece at this size.');
      cuts.push({axis:axis===0?'X':'Y',at,span:[bounds.min[1-axis],bounds.max[1-axis]],bridge:!!(bridgeSolid&&fit(bridgeSolid.boundingBox(),l)!==null)});
      if(bridgeSolid) {
        const b=bridgeSolid.boundingBox(),rotation=fit(b,l);
        if(rotation!==null) {
          bridgeLocations.push(b);
          results.push({id:backing.p.id+'-bridge-'+cuts.length,name:backing.p.name+' / rear glue-on bridge '+cuts.length,geometry:solidToGeometry(bridgeSolid),rotation,size:size(b),cutNumber:cuts.length,colorHex:backing.p.colorHex,connector:true});
        }
        release(bridgeSolid);
      }
      if(bridge&&!cuts.at(-1).bridge) warnings.push('No supported rear bridge for cut '+cuts.length+'. Join the seam separately.');
      recur(sides[1],depth+1);recur(sides[0],depth+1);
    };
    const rows=parts.map(p=>{
      const solid=track(solidFromGeometry(Manifold,p.geometry));
      if(solid.status()!=='NoError'||!(solid.volume()>0)) throw Error(p.name+' is not a closed positive-volume mesh, so it cannot be split.');
      return {p,solid};
    });
    recur(rows,0);
    return {parts:results,cuts,warnings};
  } catch(error) {
    for(const p of results) p.geometry.dispose();
    throw error;
  } finally {
    for(const s of owned) s.delete();
  }
}
