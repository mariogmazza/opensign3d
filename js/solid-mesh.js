// Pure CPU mesh preparation for the isolated Boolean worker.
export const TRIANGLE_LIMIT=10000;
export function weldTriangles(input){
 if(!input.length||input.length%9||input.length/9>TRIANGLE_LIMIT)throw Error('Invalid or excessive triangle input.');
 let extent=0;for(const n of input){if(!Number.isFinite(n))throw Error('Invalid coordinate.');extent=Math.max(extent,Math.abs(n));}
 const step=Math.max(1e-6,extent*1e-7),vertices=[],indices=[],keys=new Map();
 for(let i=0;i<input.length;i+=3){
  const p=[input[i],input[i+1],input[i+2]],k=p.map(n=>Math.round(n/step)).join(',');
  let index=keys.get(k);if(index===undefined){index=vertices.length/3;keys.set(k,index);vertices.push(...p);}indices.push(index);
 }
 const tri=[],edges=new Map();
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];if(a===b||b===c||c===a)continue;
  tri.push(a,b,c);
  for(const [u,v] of [[a,b],[b,c],[c,a]]){const k=u<v?u+','+v:v+','+u,e=edges.get(k)||[0,0];e[0]++;e[1]+=u<v?1:-1;edges.set(k,e);}
 }
 if(!tri.length||[...edges.values()].some(e=>e[0]!==2||e[1]!==0))throw Error('Object is not a closed, consistently oriented triangle mesh.');
 return {numProp:3,vertProperties:new Float32Array(vertices),triVerts:new Uint32Array(tri)};
}
export function unpackSolid(mesh){
 const {numProp,vertProperties,triVerts}=mesh;
 if(triVerts.length/3>TRIANGLE_LIMIT)throw Error('Result exceeds the editable mesh budget.');
 const out=new Float32Array(triVerts.length*3);
 for(let i=0;i<triVerts.length;i++){const p=triVerts[i]*numProp;out.set(vertProperties.subarray(p,p+3),i*3);}
 return out;
}
