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

function readManualCut(c) {
  if (![c?.start,c?.end].every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))
    throw Error('Enter two valid cut endpoints.');
  const [x,y]=c.start, d=[c.end[0]-x,c.end[1]-y], length=Math.hypot(...d);
  if (!Number.isFinite(length)||length<0.1) throw Error('The cut endpoints are too close together.');
  const along=d.map(n=>n/length), normal=[-along[1],along[0],0], at=normal[0]*x+normal[1]*y;
  if (!['none','bridge','flush','dowel','plug'].includes(c.connector??'none')) throw Error('Unknown connector type.');
  return {...c,connector:c.connector??'none',length,along,normal,at};
}
const cutTolerance=0.005;
const linePosition=(cut,x,y)=>(x-cut.start[0])*cut.along[0]+(y-cut.start[1])*cut.along[1];
function manualProjection(solid,c) {
  const {vertProperties:v,numProp:n}=solid.getMesh();
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<v.length;i+=n){
    if(Math.abs(v[i]*c.normal[0]+v[i+1]*c.normal[1]-c.at)>cutTolerance) continue;
    const t=linePosition(c,v[i],v[i+1]);
    lo=Math.min(lo,t); hi=Math.max(hi,t);
  }
  return [lo,hi];
}
// The removable dowel bridges two blind seam bores, putting nothing on
// either visible face. A slightly oversized witness cylinder verifies the
// surrounding material before we subtract so we never drill into a cavity.
function seamDowel(Manifold,row,c,l,track,release,occupied) {
  const radius=2, boreRadius=2.3, pinLength=12, boreLength=12.6, wall=1.5;
  const guardRadius=(boreRadius+wall)/Math.cos(Math.PI/24);
  const guardLength=boreLength+2*wall;
  const b=row.solid.boundingBox();
  const z=b.min[2]+guardRadius, lo=Math.max(0,row.spans[0])+guardRadius;
  const hi=Math.min(c.length,row.spans[1])-guardRadius;
  if(hi<lo || z+guardRadius>b.max[2]+EPS) return null;
  const angle=Math.atan2(c.normal[1],c.normal[0])*180/Math.PI;
  function cylinder(length,r,center) {
    const primitive=track(Manifold.cylinder(length,r,r,24,true));
    const tipped=track(primitive.rotate([0,90,0]));
    const turn=track(tipped.rotate([0,0,angle]));
    const body=track(turn.translate(center));
    for(const s of [primitive,tipped,turn]) release(s);
    return body;
  }
  for(let i=0;i<33;i++) {
    const t=lo+(hi-lo)*(i===0?0.5:(i-1)/31);
    const center=[c.start[0]+c.along[0]*t,c.start[1]+c.along[1]*t,z];
    const probe=cylinder(guardLength,guardRadius,center), bounds=probe.boundingBox();
    if(occupied.some(b=>[0,1].every(k=>bounds.max[k]>b.min[k]&&bounds.min[k]<b.max[k]))) { release(probe); continue; }
    const outside=track(Manifold.difference(probe,row.solid));
    const inside=outside.isEmpty()||Math.abs(outside.volume())<0.00001;
    release(probe);release(outside);
    if(!inside) continue;
    const key=cylinder(pinLength,radius,center);
    if(fit(key.boundingBox(),l)===null) { release(key); continue; }
    return {key,pocket:cylinder(boreLength,boreRadius,center),bounds};
  }
  return null;
}
// Integrated anti-rotation plug: 6 x 5 x 3.2 mm protrusion with a
// 6.3 mm blind socket and 0.3 mm clearance at each lateral edge.
function seamPlug(Manifold,row,c,track,release,occupied) {
  const depth=6, width=5, height=3.2, clear=0.3, wall=1.5, root=2;
  const b=row.solid.boundingBox(), guardWidth=width+2*(clear+wall);
  const guardHeight=height+2*(clear+wall), z=b.min[2]+guardHeight/2;
  const lo=Math.max(0,row.spans[0])+guardWidth/2, hi=Math.min(c.length,row.spans[1])-guardWidth/2;
  if(hi<lo||z+guardHeight/2>b.max[2]+EPS) return null;
  const angle=Math.atan2(c.normal[1],c.normal[0])*180/Math.PI;
  function box(dim,center,shift){
    const raw=track(Manifold.cube(dim,true)), angled=track(raw.rotate([0,0,angle]));
    const object=track(angled.translate([center[0]+c.normal[0]*shift,center[1]+c.normal[1]*shift,z]));
    release(raw);release(angled);
    return object;
  }
  for(let i=0;i<33;i++) {
    const t=lo+(hi-lo)*(i===0?0.5:(i-1)/31);
    const xy=[c.start[0]+c.along[0]*t,c.start[1]+c.along[1]*t];
    const guard=box([depth+clear+wall+root,guardWidth,guardHeight],xy,(depth+clear+wall-root)/2);
    const bounds=guard.boundingBox();
    if(occupied.some(b=>[0,1].every(k=>bounds.max[k]>b.min[k]&&bounds.min[k]<b.max[k]))) { release(guard); continue; }
    const missing=track(Manifold.difference(guard,row.solid));
    const supported=missing.isEmpty()||Math.abs(missing.volume())<0.00001;
    release(guard);release(missing);
    if(supported) return {
      tenon:box([depth+root,width,height],xy,(depth-root)/2),
      socket:box([depth+clear+0.1,width+2*clear,height+2*clear],xy,(depth+clear-0.1)/2),
      center:xy,bounds
    };
  }
  return null;
}
function overlapsCut(c,b) {
  const xy=[b.min[0],b.max[0]].flatMap(x=>[b.min[1],b.max[1]].map(y=>[x,y]));
  const signed=xy.map(([x,y])=>c.normal[0]*x+c.normal[1]*y-c.at);
  if(Math.min(...signed)>cutTolerance||Math.max(...signed)<-cutTolerance) return false;
  const along=xy.map(([x,y])=>linePosition(c,x,y));
  return Math.min(...along)<=c.length&&Math.max(...along)>=0;
}
// The flush key uses a 1.5 mm deep pocket, a 1.3 mm key and 0.3 mm side
// clearance. Probe an extra 1.2 mm of rear-floor material before cutting.
function manualConnector(Manifold,row,c,l,track,release,occupied) {
  if(c.connector==='dowel') return seamDowel(Manifold,row,c,l,track,release,occupied);
  const flush=c.connector==='flush';
  const b=row.solid.boundingBox(), z=b.min[2];
  const depth=flush?2.7:0.2, width=5, length=16, extra=flush?0.6:0, buffer=1;
  const [first,last]=row.spans;
  const lo=Math.max(0,first)+width/2+buffer, hi=Math.min(c.length,last)-width/2-buffer;
  if (b.max[2]-z<depth || hi<lo) return null;
  const angle=Math.atan2(c.normal[1],c.normal[0])*180/Math.PI;
  function box(dim,center){
    const cube=track(Manifold.cube(dim,true)), rot=track(cube.rotate([0,0,angle]));
    const result=track(rot.translate(center)); release(cube);release(rot);
    return result;
  }
  for(let i=0;i<33;i++){
    const t=lo+(hi-lo)*(i===0?0.5:(i-1)/31);
    const x=c.start[0]+c.along[0]*t, y=c.start[1]+c.along[1]*t;
    if(x<b.min[0]||x>b.max[0]||y<b.min[1]||y>b.max[1]) continue;
    const probe=box([length+extra+2*buffer,width+extra+2*buffer,depth],[x,y,z+depth/2+(flush?0:0.15)]);
    const bounds=probe.boundingBox();
    if(occupied.some(b=>[0,1].every(k=>bounds.max[k]>b.min[k]&&bounds.min[k]<b.max[k]))) { release(probe); continue; }
    const outside=track(Manifold.difference(probe,row.solid));
    const inside=outside.isEmpty()||Math.abs(outside.volume())<0.00001;
    release(probe);release(outside);
    if(!inside) continue;
    const key=box([length,width,flush?1.3:2],[x,y,flush?z+0.725:z-1]);
    if(fit(key.boundingBox(),l)===null){ release(key);continue; }
    let pocket=null;
    if(flush) pocket=box([length+extra,width+extra,1.6],[x,y,z+0.7]);
    return {key,pocket,bounds};
  }
  return null;
}

/** parts is the shell/base/front of ONE glyph, in shared design coordinates.
 * Returned geometries remain in design coordinates. Source meshes are never disposed.
 * New meshes are caller-owned. With bridge enabled, isBack marks the rear plate. */
export async function planPrintParts(parts, plate, {split=true,bridge=false,manualCuts=[]}={}) {
  const l=limits(plate), cuts=[], warnings=[];
  if(!Array.isArray(manualCuts)||manualCuts.length>12) throw Error('Use at most twelve manual cuts per letter.');
  const manual=manualCuts.map(readManualCut);
  if(!parts.length) return {parts:[],cuts,warnings};
  for(const p of parts) p.geometry.computeBoundingBox();
  const inputBoxes=parts.map(p=>fromBox3(p.geometry.boundingBox));
  const good=inputBoxes.map(b=>fit(b,l));
  if(!manual.length&&good.every(r=>r!==null))
    return {parts:parts.map((p,i)=>({...p,rotation:good[i],size:size(inputBoxes[i]),segment:1})),cuts,warnings};
  if(inputBoxes.some(b=>size(b)[2]>l[2]+EPS))
    throw Error('This letter is too thick for the printer height. Reduce the depth or use a taller printer.');
  if(!split&&!manual.length) throw Error('This letter needs to be cut to fit the selected build plate.');
  const Manifold=await loadKernel(), owned=new Set(), results=[], bridgeLocations=[];
  const track = s => (owned.add(s),s);
  const release = s => {owned.delete(s);s.delete();};
  let visited=0,segment=0;
  const pinnedJointGuards=[];
  try {
    const recur=(rows,depth)=>{
      if(++visited>63 || depth>12) throw Error('Too many cuts. Scale down this letter or choose a larger plate.');
      const fits=rows.map(r=>fit(r.solid.boundingBox(),l));
      if(fits.every(r=>r!==null)) {
        segment++;
        rows.forEach(({solid,p},i)=>{
          const geometry=solidToGeometry(solid);
          const joints=p.joints?.map(({cutNumber,role})=>({cutNumber,role}));
          const roleLabel=joints?.map(j=>' / cut '+j.cutNumber+' '+j.role).join('')||'';
          results.push({...p,...(joints?{joints}:{}),id:p.id+'-s'+segment,name:p.name+' / piece '+segment+roleLabel,geometry,rotation:fits[i],size:size(solid.boundingBox()),segment});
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
    if (!manual.length) recur(rows,0);
    else {
      let leaves=[rows];
      for(const [index,c] of manual.entries()){
        const number=index+1, next=[], made=[];
        if(pinnedJointGuards.some(b=>overlapsCut(c,b)))
          throw Error('Cut '+number+' is too close to an earlier dowel or plug. Move the cut or change that connector.');
        for(const leaf of leaves){
          const divisions=leaf.map(row=>{
            const pair=row.solid.splitByPlane(c.normal,c.at).map(track);
            if(pair.some(m=>m.status()!=='NoError')||Math.abs(pair[0].volume()+pair[1].volume()-row.solid.volume())>Math.max(1e-3,row.solid.volume()*1e-5))
              throw Error('Cut '+number+' failed the solid-volume check.');
            return {row,pair, spans:pair.every(m=>!m.isEmpty())?manualProjection(pair[0],c):null};
          });
          const crossed=divisions.filter(d=>d.spans&&Math.min(d.spans[1],c.length)-Math.max(d.spans[0],0)>cutTolerance);
          const hasMaterial=divisions.every(({pair})=>!pair[0].isEmpty()||!pair[1].isEmpty());
          if(!crossed.length||!hasMaterial){
            for(const {pair} of divisions) pair.forEach(release);
            next.push(leaf); continue;
          }
          if(divisions.some(d=>d.spans&&(d.spans[0]<-cutTolerance||d.spans[1]>c.length+cutTolerance)))
            throw Error('Cut '+number+' stops inside a printable piece. Extend both endpoints beyond this piece or make the intersecting cut first.');
          const rear=(['dowel','plug'].includes(c.connector)&&divisions.find(d=>d.row.p.isDowel&&d.spans))||
            divisions.find(d=>d.row.p.isBack&&d.spans);
          if(rear&&c.connector==='plug') {
            const plug=seamPlug(Manifold,{...rear.row,spans:rear.spans},c,track,release,bridgeLocations);
            if(plug) {
              const [positive,negative]=rear.pair;
              const socket=track(Manifold.difference(positive,plug.socket));
              const tenon=track(Manifold.union(negative,plug.tenon));
              const collision=track(Manifold.intersection(tenon,socket));
              const valid=!socket.isEmpty()&&!tenon.isEmpty()&&
                [tenon,socket,collision].every(s=>s.status()==='NoError')&&
                positive.volume()-socket.volume()>1&&tenon.volume()-negative.volume()>1&&
                (collision.isEmpty()||Math.abs(collision.volume())<0.00001);
              release(plug.socket);release(plug.tenon);release(collision);
              if(!valid) { release(socket);release(tenon);throw Error('Cut '+number+' could not form a verified plug and socket.'); }
              release(positive); release(negative);
              rear.pair=[socket,tenon];
              rear.roles=['socket','plug'];rear.jointCenter=plug.center;
              made.push({center:plug.center,plugSide:'negative',socketSide:'positive',socketDirection:c.normal.slice(0,2)});
              bridgeLocations.push(plug.bounds);pinnedJointGuards.push(plug.bounds);
            }
          } else if(rear&&c.connector!=='none') {
            const connector=manualConnector(Manifold,{...rear.row,spans:rear.spans},c,l,track,release,bridgeLocations);
            if(connector) {
              const {key,pocket,bounds}=connector;
              if(pocket) {
                for (const [side,part] of rear.pair.entries()) {
                  const carved=track(Manifold.difference(part,pocket));
                  if(carved.isEmpty()||carved.status()!=='NoError'||part.volume()-carved.volume()<1)
                    throw Error('Cut '+number+' could not reserve both sides of the connector.');
                  rear.pair[side]=carved; release(part);
                }
                release(pocket);
              }
              const keyBounds=key.boundingBox(), kind=c.connector;
              made.push({
                id:rear.row.p.id+'-'+kind+'-'+number+'-'+made.length,
                name:rear.row.p.name+' / '+({flush:'flush glue key ',bridge:'rear glue-on bridge ',dowel:'hidden seam dowel '}[kind])+number,
                geometry:solidToGeometry(key),rotation:fit(keyBounds,l),size:size(keyBounds),
                cutNumber:number,colorHex:rear.row.p.colorHex,connector:true,connectorType:kind
              });
              results.push(made[made.length-1]); bridgeLocations.push(bounds);
              if(kind==='dowel') pinnedJointGuards.push(bounds);
              release(key);
            }
          }
          const split=[[],[]];
          for(const {row,pair,roles,jointCenter} of divisions) {
            pair.forEach((solid,i)=>{
              if(solid.isEmpty()) { release(solid);return; }
              const joints=(row.p.joints||[]).filter(j=>{
                const positive=c.normal[0]*j.anchor[0]+c.normal[1]*j.anchor[1]>c.at;
                return positive===(i===0);
              });
              if(roles) joints.push({cutNumber:number,role:roles[i],anchor:jointCenter});
              split[i].push({solid,p:roles||row.p.joints?{...row.p,joints}:row.p});
            });
            release(row.solid);
          }
          next.push(...split.filter(s=>s.length));
        }
        if (next.length===leaves.length) throw Error('Cut '+number+' does not cross printable material. Move it or extend its endpoints.');
        if (next.length>32) throw Error('Too many printable tiles. Simplify the manual cuts.');
        if(c.connector!=='none'&&!made.length) warnings.push('Cut '+number+': the selected connector could not fit safely; no connector was added.');
        cuts.push({axis:'custom',start:c.start,end:c.end,bridge:made.length>0,connector:made.length?c.connector:'none',cutNumber:number,...(c.connector==='plug'&&made.length?{integratedJoints:made}:{} )});
        leaves=next;
      }
      if(leaves.some(leaf=>leaf.some(({solid})=>fit(solid.boundingBox(),l)===null)))
        throw Error('A piece still exceeds the print bed. Add another cut or choose a larger plate.');
      leaves.forEach(leaf=>recur(leaf,0));
    }
    return {parts:results,cuts,warnings};
  } catch(error) {
    for(const p of results) p.geometry.dispose();
    throw error;
  } finally {
    for(const s of owned) s.delete();
  }
}
