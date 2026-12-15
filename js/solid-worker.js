import { weldTriangles,unpackSolid,TRIANGLE_LIMIT } from './solid-mesh.js';
self.onmessage=async({data})=>{
 const owned=new Set();
 try{
  const {operation,inputs}=data;
  if(!['union','difference','intersection'].includes(operation)||inputs.length<2||inputs.length>8||inputs.reduce((n,a)=>n+a.length/9,0)>TRIANGLE_LIMIT)throw Error('Select 2–8 objects within the Boolean triangle budget.');
  const {default:Module}=await import('https://unpkg.com/manifold-3d@3.5.4/manifold.js');
  const wasm=await Module();wasm.setup();const {Manifold}=wasm;
  const solids=inputs.map(a=>{const m=new Manifold(weldTriangles(a));owned.add(m);return m;});
  const result=Manifold[operation](solids);owned.add(result);
  if(result.isEmpty())throw Error('Boolean result is empty; originals preserved.');
  if(result.numTri()>TRIANGLE_LIMIT)throw Error('Boolean result exceeds editable mesh limit.');
  const positions=unpackSolid(result.getMesh()),volume=result.volume();
  if(!Number.isFinite(volume)||volume<=0)throw Error('Result does not enclose positive volume.');
  weldTriangles(positions);
  self.postMessage({positions,volume},[positions.buffer]);
 }catch(err){self.postMessage({error:String(err.message||err)});}
 finally{for(const s of owned)s.delete();}
};