// Axis-aligned construction planes and reflection helpers.
export const DEFAULT_PLANE=Object.freeze({axis:'z',offset:0});
export function readPlane(p=DEFAULT_PLANE){
 if(!p||!['x','y','z'].includes(p.axis)||typeof p.offset!=='number'||!Number.isFinite(p.offset)||Math.abs(p.offset)>10000)throw Error('Invalid workplane.');
 return {axis:p.axis,offset:p.offset};
}
export function axisIndex(axis){const k=['x','y','z'].indexOf(axis);if(k<0)throw Error('Invalid axis.');return k;}
export function placementDelta(bounds,plane,point=null){
 const {axis,offset}=readPlane(plane),k=axisIndex(axis);
 return bounds.min.map((n,i)=>i===k?offset-n:point?point[i]-(n+bounds.max[i])/2:0);
}
export function reflectPoint(point,axis,offset=0){
 const k=axisIndex(axis);return point.map((n,i)=>i===k?2*offset-n:n);
}
// Reflect local coordinates and reverse the winding of each triangle.
export function reflectTriangles(positions,axis){
 const k=axisIndex(axis);if(positions.length%9)throw Error('Invalid triangle list.');
 const out=[];
 for(let i=0;i<positions.length;i+=9)for(const j of [0,2,1])for(let a=0;a<3;a++)out.push(positions[i+j*3+a]*(a===k?-1:1));
 return out;
}
