// Serializable 3D scene objects, independent of rendering. Millimetres, XYZ degrees.
export const SHAPES=['box','cylinder','sphere','ring','mesh'];
export const MAX_OBJECTS=64, MAX_COORDS=90000;
const finite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const vector=(v,min,max)=>Array.isArray(v)&&v.length===3&&v.every(n=>finite(n,min,max));
export function readObjects(input=[]){
 if(!Array.isArray(input)||input.length>MAX_OBJECTS)throw Error('Too many scene objects.');
 const ids=new Set();let coords=0;
 return input.map(o=>{
  if(!o||typeof o.id!=='string'||!/^[a-z0-9-]{1,40}$/i.test(o.id)||ids.has(o.id)||!SHAPES.includes(o.kind)||typeof o.name!=='string'||o.name.length>100||!vector(o.position,-10000,10000)||!vector(o.rotation,-360,360)||!vector(o.size,.01,10000)||!/^#[0-9a-f]{6}$/i.test(o.color)||typeof o.locked!=='boolean'||typeof o.hidden!=='boolean')throw Error('Invalid scene object.');
  ids.add(o.id);
  const out={id:o.id,kind:o.kind,name:o.name,position:[...o.position],rotation:[...o.rotation],size:[...o.size],color:o.color,locked:o.locked,hidden:o.hidden};
  if(o.group!==undefined){if(typeof o.group!=='string'||!/^[a-z0-9-]{1,40}$/i.test(o.group))throw Error('Invalid group.');out.group=o.group;}
  if(o.kind==='mesh'){
   if(!Array.isArray(o.positions)||!o.positions.length||o.positions.length%9||o.positions.some(n=>!finite(n,-1,1)))throw Error('Invalid embedded mesh.');
   coords+=o.positions.length;if(coords>MAX_COORDS)throw Error('Embedded mesh budget exceeded; use a simplified mesh.');
   out.positions=[...o.positions];
  }
  return out;
 });
}
export function newObject(id,kind,position=[0,0,2],size=[40,30,4]){
 return {id,kind,name:kind[0].toUpperCase()+kind.slice(1),position:[...position],rotation:[0,0,0],size:[...size],color:'#507fbc',locked:false,hidden:false};
}
export function nextPlacement(boxes,size,gap=8){
 const right=boxes.length?Math.max(...boxes.map(b=>b.max[0])):0;
 return [right+gap+size[0]/2,0,size[2]/2];
}
export function alignPositions(items,axis,mode){
 if(items.length<2)return [];
 const k=['x','y','z'].indexOf(axis);if(k<0||!['min','center','max'].includes(mode))throw Error('Unknown alignment.');
 const target=mode==='min'?Math.min(...items.map(i=>i.min[k])):mode==='max'?Math.max(...items.map(i=>i.max[k])):(Math.min(...items.map(i=>i.min[k]))+Math.max(...items.map(i=>i.max[k])))/2;
 return items.map(i=>{const edge=mode==='min'?i.min[k]:mode==='max'?i.max[k]:(i.min[k]+i.max[k])/2;return {id:i.id,delta:target-edge};});
}
