import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { readObjects,newObject,nextPlacement,alignPositions,MAX_OBJECTS,MAX_COORDS } from './object-data.js';
import { distribute, magneticDelta, patternOffsets } from './arrangement.js';
import { readPlane,axisIndex,placementDelta,reflectPoint,reflectTriangles } from './construction-plane.js';
const rad=Math.PI/180, round=n=>Math.round(n*1000)/1000;
const $=id=>document.getElementById(id);
const unitGeometry=o=>{
 if(o.kind==='box')return new THREE.BoxGeometry(1,1,1);
 if(o.kind==='cylinder')return new THREE.CylinderGeometry(.5,.5,1,64).rotateX(Math.PI/2);
 if(o.kind==='sphere')return new THREE.SphereGeometry(.5,48,24);
 if(o.kind==='ring'){
  const s=new THREE.Shape();s.absarc(0,0,.5,0,Math.PI*2,false);
  const h=new THREE.Path();h.absarc(0,0,.3,0,Math.PI*2,true);s.holes.push(h);
  return new THREE.ExtrudeGeometry(s,{depth:1,bevelEnabled:false,curveSegments:48}).translate(0,0,-.5);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(o.positions,3));g.computeVertexNormals();return g;
};
export function createObjectEditor({state,scene,signGroup,camera,canvas,controls,toast,changed,clearLetterSelection,frameCamera,signBounds,planeChanged}){
 const group=new THREE.Group();group.name='Scene objects';signGroup.add(group);
 const gizmo=new TransformControls(camera,canvas);gizmo.setSize(.8);gizmo.setSpace('world');scene.add(gizmo);gizmo.detach();
 const selected=new Set(),meshes=new Map();let mode='translate',multi=false,gesture=false,serial=0,groupStart=null,solidBusy=false,placing=false;
 const proxy=new THREE.Object3D();scene.add(proxy);
 const chosen=()=>[...selected].map(find).filter(Boolean);
 const canMove=()=>chosen().length>0&&chosen().every(o=>!o.locked&&!o.hidden);
 const selectionBounds=()=>{const b=new THREE.Box3();for(const k of selected)if(meshes.has(k))b.union(boxOf(meshes.get(k)));return b;};
 const id=()=>{let v;do{v='object-'+Date.now().toString(36)+'-'+(++serial);}while(state.objects.some(o=>o.id===v));return v;};
 const find=id=>state.objects.find(o=>o.id===id);
 const boxOf=m=>new THREE.Box3().setFromObject(m);
 const boxes=()=>[...meshes.values()].map(m=>boxOf(m)).concat(signBounds()||[]).filter(b=>!b.isEmpty()).map(b=>({min:b.min.toArray(),max:b.max.toArray()}));
 const apply=(o,m)=>{m.position.fromArray(o.position);m.rotation.set(...o.rotation.map(n=>n*rad),'XYZ');m.scale.fromArray(o.size);m.material.color.set(o.color);m.visible=!o.hidden&&state.target!=='laser';m.updateMatrixWorld(true);};
 const setMode=v=>{placing=false;mode=v;if(v!=='view'){gizmo.setMode(v);gizmo.setSpace(v==='scale'?'local':'world');}sync();};
 function sync(){
  group.visible=state.target!=='laser';
  for(const o of state.objects){const m=meshes.get(o.id);if(m)apply(o,m);}
  for(const key of [...selected])if(!find(key))selected.delete(key);
  const single=selected.size===1?find([...selected][0]):null;
  const m=single&&meshes.get(single.id);
  if(m&&!single.hidden&&!single.locked&&group.visible&&mode!=='view'&&!placing){gizmo.attach(m);gizmo.setMode(mode);gizmo.setSpace(mode==='scale'?'local':'world');}
  else if(selected.size>1&&canMove()&&group.visible&&!placing&&['translate','rotate'].includes(mode)){proxy.position.copy(selectionBounds().getCenter(new THREE.Vector3()));proxy.quaternion.identity();proxy.scale.setScalar(1);proxy.updateMatrixWorld(true);gizmo.attach(proxy);gizmo.setMode(mode);gizmo.setSpace('world');}
  else gizmo.detach();
  $('objectInspector').hidden=!selected.size||!group.visible;
  $('objectFields').hidden=!single;
  $('objectSelectionLabel').textContent=single?single.name:selected.size+' objects selected';
  if(single){
   for(const [key,values] of [['position',single.position],['size',single.size],['rotation',single.rotation]])for(let i=0;i<3;i++){const el=$('object-'+key+'-'+i);if(document.activeElement!==el)el.value=round(values[i]);el.disabled=single.locked;}
   $('objectColor').value=single.color;$('objectColor').disabled=single.locked;
   $('objectName').value=single.name;
  }
  $('objectLock').textContent=selected.size&&[...selected].every(k=>find(k)?.locked)?'Unlock':'Lock';
  $('objectHide').textContent=selected.size&&[...selected].every(k=>find(k)?.hidden)?'Show':'Hide';
  $('objectAlign').hidden=selected.size<2;
  $('groupTransform').hidden=selected.size<2;
  $('groupApply').disabled=!canMove();
  $('distributeApply').disabled=selected.size<3||!canMove()||chosen().some(o=>o.group);
  $('objectAlignApply').disabled=!canMove()||chosen().some(o=>o.group);
  $('patternApply').disabled=!canMove();
  $('mirrorApply').disabled=!canMove();$('placeObject').disabled=!canMove();
  if(!canMove())placing=false;
  $('placeObject').setAttribute('aria-pressed',String(placing));
  $('placeObject').textContent=placing?'Cancel placement':'Place on workplane';
  const plane=readPlane(state.workplane);$('planeAxis').value=plane.axis;$('planeOffset').value=plane.offset;
  $('planeReset').disabled=plane.axis==='z'&&plane.offset===0;
  $('planeStatus').textContent=({z:'XY',y:'XZ',x:'YZ'})[plane.axis]+' · '+plane.axis.toUpperCase()+' = '+plane.offset+' mm';
  planeChanged(plane);
  $('groupScaleHint').hidden=!(selected.size>1&&mode==='scale');
  $('objectGroup').disabled=selected.size<2||chosen().some(o=>o.locked);
  $('objectUngroup').disabled=!chosen().some(o=>o.group)||chosen().some(o=>o.locked);
  $('solidTools').hidden=selected.size<2;
  $('solidApply').disabled=solidBusy||selected.size<2||selected.size>8||!canMove();
  $('solidOrder').textContent=chosen().map(o=>o.name).join(' → ');
  const list=$('objectList');list.replaceChildren();
  for(const o of state.objects){
   const btn=document.createElement('button');btn.type='button';btn.className='btn object-row';btn.dataset.objectId=o.id;btn.setAttribute('aria-pressed',String(selected.has(o.id)));btn.title=o.name+' — select';
   const chip=document.createElement('span');chip.className='object-chip';chip.style.background=o.color;btn.append(chip,document.createTextNode(o.name+(o.group?' · Group':'')+(o.locked?' · Locked':'')+(o.hidden?' · Hidden':'')));btn.addEventListener('click',()=>select(o.id));list.append(btn);
  }
  $('objectCount').textContent=state.objects.length+' objects';
  $('objectMulti').setAttribute('aria-pressed',String(multi));
  for(const btn of document.querySelectorAll('[data-object-mode]'))btn.setAttribute('aria-pressed',String(btn.dataset.objectMode===mode));
 }
 function select(key,add=multi){
  if(!find(key))return;placing=false;
  clearLetterSelection();
  const o=find(key),keys=o.group?state.objects.filter(x=>x.group===o.group).map(x=>x.id):[key];
  if(!add)selected.clear();
  const remove=add&&keys.every(k=>selected.has(k));for(const k of keys)if(remove)selected.delete(k);else selected.add(k);
  sync();
 }
 function deselect(){placing=false;selected.clear();gizmo.detach();sync();}
 function rebuild(){
  gizmo.detach();
  for(const m of meshes.values()){group.remove(m);m.geometry.dispose();m.material.dispose();}meshes.clear();
  for(const o of state.objects){const mesh=new THREE.Mesh(unitGeometry(o),new THREE.MeshStandardMaterial({color:o.color,roughness:.6}));mesh.userData.objectId=o.id;group.add(mesh);meshes.set(o.id,mesh);apply(o,mesh);}
  sync();
 }
 function commit(recreate=false){if(recreate)rebuild();else sync();changed();}
 function add(kind){
  placing=false;
  if(state.target==='laser'){toast('Switch to 3D Printer or Hybrid to add 3D objects.');return;}
  if(state.objects.length>=MAX_OBJECTS){toast('Object limit reached.');return;}
  const size=kind==='sphere'?[24,24,24]:kind==='ring'?[30,30,5]:kind==='cylinder'?[24,24,8]:[50,30,5];
  const o=newObject(id(),kind,nextPlacement(boxes(),size),size);
  const plane=readPlane(state.workplane),k=axisIndex(plane.axis);o.position[k]=plane.offset+size[k]/2;
  if(k===0){const occupied=boxes();o.position[1]=(occupied.length?Math.max(...occupied.map(b=>b.max[1])):0)+8+size[1]/2;}
  try{readObjects([...state.objects,o]);}catch(e){toast(e.message);return;}
  state.objects.push(o);selected.clear();selected.add(o.id);clearLetterSelection();mode='translate';commit(true);frameCamera();
 }
 function importGeometries(geos,name,materials=[]){
  placing=false;
  if(state.target==='laser')throw Error('Switch to 3D Printer or Hybrid to import 3D objects.');
  if(state.objects.length+geos.length>MAX_OBJECTS)throw Error('Object limit exceeded.');
  const next=[],occupied=boxes();
  const assembly=new THREE.Box3();for(const g of geos){g.computeBoundingBox();assembly.union(g.boundingBox);}
  const asize=assembly.getSize(new THREE.Vector3()).toArray(),acenter=assembly.getCenter(new THREE.Vector3());
  const anchor=nextPlacement(occupied,asize),plane=readPlane(state.workplane),k=axisIndex(plane.axis);anchor[k]=plane.offset+asize[k]/2;
  if(k===0)anchor[1]=(occupied.length?Math.max(...occupied.map(b=>b.max[1])):0)+8+asize[1]/2;
  for(const [i,g] of geos.entries()){
   const src=g.index?g.toNonIndexed():g;
   try{
    const a=src.getAttribute('position');if(!a||!a.count||a.count%3)throw Error('Invalid triangle mesh.');
    src.computeBoundingBox();const center=src.boundingBox.getCenter(new THREE.Vector3()),s=src.boundingBox.getSize(new THREE.Vector3());
    const size=s.toArray().map(n=>Math.max(.01,n));
    const o=newObject(id(),'mesh',center.clone().sub(acenter).add(new THREE.Vector3(...anchor)).toArray(),size);o.name=(materials[i]?.name||name+(geos.length>1?' '+(i+1):'')).slice(0,100);if(materials[i]?.color)o.color=materials[i].color;o.positions=[];
    if(a.count*3>MAX_COORDS)throw Error('Mesh exceeds the editable project triangle budget. Simplify the mesh or use the existing mesh import.');
    const precise=n=>Math.round(n*1e6)/1e6;
    for(let k=0;k<a.count;k++)o.positions.push(precise((a.getX(k)-center.x)/size[0]),precise((a.getY(k)-center.y)/size[1]),precise((a.getZ(k)-center.z)/size[2]));
    next.push(o);occupied.push({max:o.position.map((v,j)=>v+size[j]/2)});
   }finally{if(src!==g)src.dispose();}
  }
  readObjects([...state.objects,...next]);state.objects.push(...next);selected.clear();next.forEach(o=>selected.add(o.id));clearLetterSelection();commit(true);frameCamera();
 }
 function edit(key,value){const o=selected.size===1&&find([...selected][0]);if(!o||o.locked&&key!=='name')return;const copy={...o,[key]:value};try{readObjects([copy]);Object.assign(o,copy);commit();}catch(e){toast(e.message);sync();}}
 function mutate(fn,recreate=false){
  try{const old=state.objects;const next=readObjects(fn(old.map(o=>({...o,position:[...o.position],rotation:[...o.rotation],size:[...o.size]}))));state.objects=next;commit(recreate);}
  catch(e){toast(e.message);sync();}
 }
 function duplicate(){
  const copies=[],b=selectionBounds(),s=b.getSize(new THREE.Vector3()),anchor=nextPlacement(boxes(),s.toArray()),delta=new THREE.Vector3(...anchor).sub(b.getCenter(new THREE.Vector3())),groupIds=new Map();
  for(const o of chosen()){
   const c={...o,id:id(),name:(o.name+' copy').slice(0,100),position:o.position.map((v,i)=>v+delta.getComponent(i)),locked:false,hidden:false};
   if(o.group){if(!groupIds.has(o.group))groupIds.set(o.group,id());c.group=groupIds.get(o.group);}
   copies.push(c);
  }
  try{readObjects([...state.objects,...copies]);state.objects.push(...copies);selected.clear();copies.forEach(o=>selected.add(o.id));commit(true);frameCamera();}catch(e){toast(e.message);}
 }
 function align(){
  if(!canMove()||chosen().some(o=>o.group)){toast('Ungroup objects before aligning individual parts.');return;}
  const axis=$('objectAlignAxis').value,mode=$('objectAlignMode').value,k=['x','y','z'].indexOf(axis);
  const items=[...selected].map(id=>({id,o:find(id),m:meshes.get(id)})).filter(x=>x.o&&!x.o.locked&&x.m).map(x=>{const b=boxOf(x.m);return {id:x.id,min:b.min.toArray(),max:b.max.toArray()};});
  const deltas=new Map(alignPositions(items,axis,mode).map(x=>[x.id,x.delta]));
  mutate(os=>os.map(o=>{if(deltas.has(o.id))o.position[k]+=deltas.get(o.id);return o;}));
 }
 function drop(){if(!canMove())return;moveToPlane();}
 function center(){if(!canMove())return;const p=selectionBounds().getCenter(new THREE.Vector3());mutate(os=>os.map(o=>{if(selected.has(o.id)){o.position[0]-=p.x;o.position[1]-=p.y;}return o;}));}
 function moveToPlane(point=null){
  const b=selectionBounds(),delta=placementDelta({min:b.min.toArray(),max:b.max.toArray()},readPlane(state.workplane),point);
  mutate(os=>os.map(o=>selected.has(o.id)?{...o,position:o.position.map((v,i)=>round(v+delta[i]))}:o));
 }
 function setPlane(axis,offset){
  try{state.workplane=readPlane({axis,offset});placing=false;commit();}catch(e){toast(e.message);sync();}
 }
 $('planeAxis').addEventListener('change',()=>setPlane($('planeAxis').value,Number($('planeOffset').value)));
 $('planeOffset').addEventListener('change',()=>setPlane($('planeAxis').value,Number($('planeOffset').value)));
 $('planeReset').addEventListener('click',()=>setPlane('z',0));
 $('placeObject').addEventListener('click',()=>{if(!canMove())return;placing=!placing;sync();toast(placing?'Tap the visible workplane to place the selection. Esc cancels.':'Placement cancelled.');});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&placing){placing=false;sync();toast('Placement cancelled.');}});
 function placeAt(e){
  if(!placing)return false;
  const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return true;
  const plane=readPlane(state.workplane),k=axisIndex(plane.axis),normal=new THREE.Vector3();normal.setComponent(k,1);
  ndc.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);camera.updateMatrixWorld();ray.setFromCamera(ndc,camera);
  if(Math.abs(ray.ray.direction.dot(normal))<.025){toast('Turn the view toward the workplane before placing.');return true;}
  const point=ray.ray.intersectPlane(new THREE.Plane(normal,-plane.offset),new THREE.Vector3());
  if(!point){toast('The workplane is behind the camera. Change your view.');return true;}
  const step=Number($('snapStep').value),coords=point.toArray().map((v,i)=>i===k?plane.offset:step?Math.round(v/step)*step:v);
  placing=false;moveToPlane(coords);return true;
 }
 $('mirrorApply').addEventListener('click',()=>{
  if(!canMove())return;
  try{
   const axis=$('mirrorAxis').value,k=axisIndex(axis),offset=Number($('mirrorOffset').value),copy=$('mirrorCopy').checked;
   readPlane({axis,offset});
   const groupIds=new Map(),ids=new Set(selected),results=chosen().map(o=>{
    // S R S is a proper rotation. Reflect local mesh and reverse triangle winding.
    const q=quaternion(o);for(const [i,key] of ['x','y','z'].entries())if(i!==k)q[key]*=-1;
    const result={...o,position:reflectPoint(o.position,axis,offset).map(round),rotation:degrees(q)};
    if(o.kind==='mesh')result.positions=reflectTriangles(o.positions,axis);
    if(copy){result.id=id();result.name=(o.name+' mirror').slice(0,100);if(o.group){if(!groupIds.has(o.group))groupIds.set(o.group,id());result.group=groupIds.get(o.group);}}
    return result;
   });
   const next=readObjects(copy?[...state.objects,...results]:state.objects.map(o=>ids.has(o.id)?results.find(x=>x.id===o.id):o));
   state.objects=next;selected.clear();results.forEach(o=>selected.add(o.id));commit(true);frameCamera();
  }catch(e){toast(e.message);}
 });
 function quaternion(o){return new THREE.Quaternion().setFromEuler(new THREE.Euler(...o.rotation.map(v=>v*rad),'XYZ'));}
 function degrees(q){const e=new THREE.Euler().setFromQuaternion(q,'XYZ');return [e.x,e.y,e.z].map(v=>round(v/rad));}
 function groupValues(o,origin,position,q,k=1){
  const p=new THREE.Vector3(...o.position).sub(origin).multiplyScalar(k).applyQuaternion(q).add(position);
  return {...o,position:p.toArray().map(round),rotation:degrees(q.clone().multiply(quaternion(o))),size:o.size.map(v=>round(v*k))};
 }
 function magnetize(){
  if(!$('magneticSnap').checked||mode!=='translate'||!canMove())return;
  const box=selectionBounds(),targets=[...meshes.entries()].filter(([id,m])=>!selected.has(id)&&m.visible).map(([,m])=>boxOf(m)).concat(signBounds()||[]).filter(b=>!b.isEmpty());
  const delta=magneticDelta({min:box.min.toArray(),max:box.max.toArray()},targets.map(b=>({min:b.min.toArray(),max:b.max.toArray()})),2);
  for(const k of selected)meshes.get(k).position.add(new THREE.Vector3(...delta));
 }
 function applyGroupExact(){
  if(!canMove()||selected.size<2)return;
  const angle=Number($('groupAngle').value),factor=Number($('groupFactor').value)/100,axis=$('groupAxis').value;
  if(!Number.isFinite(angle)||Math.abs(angle)>360||!Number.isFinite(factor)||factor<.1||factor>10){toast('Use an angle within ±360° and scale from 10–1000%.');return;}
  const center=selectionBounds().getCenter(new THREE.Vector3()),v=new THREE.Vector3(axis==='x'?1:0,axis==='y'?1:0,axis==='z'?1:0),q=new THREE.Quaternion().setFromAxisAngle(v,angle*rad);
  mutate(os=>os.map(o=>selected.has(o.id)?groupValues(o,center,center,q,factor):o));
  $('groupAngle').value=0;$('groupFactor').value=100;
 }
 $('groupApply').addEventListener('click',applyGroupExact);
 $('distributeApply').addEventListener('click',()=>{
  if(!canMove()||chosen().some(o=>o.group))return;
  const axis=$('objectAlignAxis').value,k=['x','y','z'].indexOf(axis);
  try{const deltas=new Map(distribute(chosen().map(o=>{const b=boxOf(meshes.get(o.id));return {id:o.id,min:b.min.toArray(),max:b.max.toArray()};}),axis).map(x=>[x.id,x.delta]));
   mutate(os=>os.map(o=>{if(deltas.has(o.id))o.position[k]=round(o.position[k]+deltas.get(o.id));return o;}));
  }catch(e){toast(e.message);}
 });
 $('patternApply').addEventListener('click',()=>{
  if(!canMove())return;
  try{
   const originals=chosen(),offsets=patternOffsets($('patternAxis').value,Number($('patternCount').value),Number($('patternSpacing').value));
   if(state.objects.length+originals.length*offsets.length>MAX_OBJECTS)throw Error('Pattern exceeds the scene object limit.');
   const copies=[];
   for(const [i,offset] of offsets.entries()){const groups=new Map();for(const o of originals){
    const copy={...o,id:id(),name:(o.name+' '+(i+2)).slice(0,100),position:o.position.map((v,j)=>round(v+offset[j]))};
    if(o.group){if(!groups.has(o.group))groups.set(o.group,id());copy.group=groups.get(o.group);}copies.push(copy);
   }}
   const next=readObjects([...state.objects,...copies]);state.objects=next;selected.clear();copies.forEach(o=>selected.add(o.id));mode='translate';commit(true);frameCamera();
  }catch(e){toast(e.message);}
 });
 gizmo.addEventListener('dragging-changed',e=>{gesture=e.value;controls.enabled=!e.value;
  if(e.value&&gizmo.object===proxy){groupStart={origin:proxy.position.clone(),objects:chosen().map(o=>({...o,position:[...o.position],rotation:[...o.rotation],size:[...o.size]}))};return;}
  if(!e.value&&groupStart){const start=groupStart;groupStart=null;magnetize();mutate(os=>os.map(o=>{const x=start.objects.find(x=>x.id===o.id);if(!x)return o;const m=meshes.get(o.id);return {...o,position:m.position.toArray().map(round),rotation:degrees(m.quaternion)};}));return;}
  if(!e.value){const o=selected.size===1&&find([...selected][0]),m=o&&meshes.get(o.id);if(o&&m&&!o.locked){magnetize();const next={...o,position:m.position.toArray().map(round),rotation:[m.rotation.x,m.rotation.y,m.rotation.z].map(n=>round(n/rad)),size:m.scale.toArray().map(n=>round(Math.max(.01,n)))};try{readObjects([next]);Object.assign(o,next);commit();}catch(err){toast(err.message);sync();}}}});
 gizmo.addEventListener('objectChange',()=>{const m=gizmo.object;if(!m)return;if(m===proxy&&groupStart){for(const o of groupStart.objects){const mesh=meshes.get(o.id);if(mesh){const next=groupValues(o,groupStart.origin,proxy.position,proxy.quaternion);mesh.position.fromArray(next.position);mesh.rotation.set(...next.rotation.map(v=>v*rad),'XYZ');}}return;}for(const [key,v] of [['position',m.position.toArray()],['size',m.scale.toArray()],['rotation',[m.rotation.x/rad,m.rotation.y/rad,m.rotation.z/rad]]])for(let i=0;i<3;i++)$('object-'+key+'-'+i).value=round(v[i]);});
 $('objectMulti').addEventListener('click',()=>{multi=!multi;if(!multi&&selected.size>1){const last=[...selected].at(-1);const o=find(last);selected.clear();for(const x of state.objects)if(x.id===last||(o.group&&x.group===o.group))selected.add(x.id);}sync();});
 for(const btn of document.querySelectorAll('[data-add-object]'))btn.addEventListener('click',()=>add(btn.dataset.addObject));
 for(const btn of document.querySelectorAll('[data-object-mode]'))btn.addEventListener('click',()=>setMode(btn.dataset.objectMode));
 for(const key of ['position','size','rotation'])for(let i=0;i<3;i++)$('object-'+key+'-'+i).addEventListener('change',e=>{const o=selected.size===1&&find([...selected][0]);if(!o)return;const v=[...o[key]];v[i]=Number(e.target.value);edit(key,v);});
 $('objectColor').addEventListener('change',e=>edit('color',e.target.value));$('objectName').addEventListener('change',e=>edit('name',e.target.value.slice(0,100)||'Object'));
 $('objectGroup').addEventListener('click',()=>{if(chosen().length<2||chosen().some(o=>o.locked))return;const key=id();mutate(os=>os.map(o=>selected.has(o.id)?{...o,group:key}:o));});
 $('objectUngroup').addEventListener('click',()=>{if(chosen().some(o=>o.locked))return;mutate(os=>os.map(o=>{if(selected.has(o.id))delete o.group;return o;}));});
 $('solidApply').addEventListener('click',runBoolean);
 async function runBoolean(){
  if(solidBusy||!canMove()||selected.size<2||selected.size>8)return;
  const operation=$('solidOperation').value,chosenIds=[...selected],original=JSON.stringify(state.objects),target=state.target,first=find(chosenIds[0]);
  const inputs=[];let worker,timer;
  solidBusy=true;sync();$('solidStatus').textContent='Computing on CPU…';
  try{
   for(const k of chosenIds){const m=meshes.get(k),g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();try{m.updateMatrix();g.applyMatrix4(m.matrix);inputs.push(new Float32Array(g.getAttribute('position').array));}finally{g.dispose();}}
   if(inputs.reduce((n,a)=>n+a.length/9,0)>10000)throw Error('Boolean selection exceeds 10,000 triangles.');
   worker=new Worker(new URL('./solid-worker.js',import.meta.url),{type:'module'});
   const result=await new Promise((resolve,reject)=>{
    timer=setTimeout(()=>reject(Error('Boolean timed out; originals preserved.')),20000);
    worker.onerror=()=>reject(Error('Geometry worker unavailable. Check the network or offline build.'));
    worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data);
    worker.postMessage({operation,inputs},inputs.map(a=>a.buffer));
   });
   if(JSON.stringify(state.objects)!==original||state.target!==target)throw Error('Scene changed during operation; originals preserved.');
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(result.positions,3));
   try{
    g.computeBoundingBox();const center=g.boundingBox.getCenter(new THREE.Vector3()),size=g.boundingBox.getSize(new THREE.Vector3()).toArray().map(n=>Math.max(.01,n));
    const solid=newObject(id(),'mesh',center.toArray(),size);solid.name=operation==='difference'?'Cut solid':operation==='union'?'Union solid':'Intersection solid';solid.color=first.color;
    solid.positions=Array.from(result.positions,(n,i)=>(n-center.getComponent(i%3))/size[i%3]);
    const next=readObjects([...state.objects.filter(o=>!chosenIds.includes(o.id)),solid]);
    state.objects=next;selected.clear();selected.add(solid.id);commit(true);$('solidStatus').textContent='';toast('Solid created · '+Math.round(result.volume)+' mm³. Undo restores the inputs in editable text projects.');
   }finally{g.dispose();}
  }catch(err){$('solidStatus').textContent=err.message;toast(err.message);}
  finally{clearTimeout(timer);worker?.terminate();solidBusy=false;sync();}
 }
 $('objectDuplicate').addEventListener('click',duplicate);
 $('objectDelete').addEventListener('click',()=>{mutate(os=>os.filter(o=>!selected.has(o.id)||o.locked),true);});
 $('objectLock').addEventListener('click',()=>{const locked=![...selected].every(k=>find(k)?.locked);mutate(os=>os.map(o=>selected.has(o.id)?{...o,locked}:o));});
 $('objectHide').addEventListener('click',()=>{const hidden=![...selected].every(k=>find(k)?.hidden);mutate(os=>os.map(o=>selected.has(o.id)?{...o,hidden}:o));});
 $('objectDrop').addEventListener('click',drop);$('objectCenter').addEventListener('click',center);$('objectAlignApply').addEventListener('click',align);
 $('snapStep').addEventListener('change',()=>{const step=Number($('snapStep').value);gizmo.setTranslationSnap(step||null);gizmo.setRotationSnap(step?15*rad:null);});
 gizmo.setTranslationSnap(1);gizmo.setRotationSnap(15*rad);
 const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
 function pick(e){if(!group.visible)return null;const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return null;ndc.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);camera.updateMatrixWorld();ray.setFromCamera(ndc,camera);return ray.intersectObjects([...meshes.values()].filter(m=>m.visible),false)[0]||null;}
 function parts(){return state.objects.map(o=>{const m=meshes.get(o.id);m.updateMatrix();const g=m.geometry.clone().applyMatrix4(m.matrix);return {id:o.id,name:o.name,colorHex:o.color,geometry:g};});}
 function bounds(){return [...meshes.values()].map(m=>boxOf(m));}
 return {sync,rebuild,select,deselect,pick,parts,bounds,importGeometries,placeAt,isPlacing:()=>placing,hasSelection:()=>selected.size>0,isGizmoActive:()=>!!gizmo.axis||gesture,setMode,group};
}
