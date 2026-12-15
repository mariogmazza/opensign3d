// Pure assembly arrangement math; positions and bounds use millimetres.
export function distribute(items,axis){
 const k=['x','y','z'].indexOf(axis);
 if(k<0)throw Error('Invalid axis.');
 if(items.length<3)return [];
 const ordered=[...items].sort((a,b)=>a.min[k]-b.min[k]);
 const span=ordered.at(-1).max[k]-ordered[0].min[k];
 const gap=(span-ordered.reduce((n,i)=>n+i.max[k]-i.min[k],0))/(ordered.length-1);
 if(gap<0)throw Error('Not enough room to distribute without overlap.');
 let edge=ordered[0].min[k];
 return ordered.map(i=>{const delta=edge-i.min[k];edge+=i.max[k]-i.min[k]+gap;return {id:i.id,delta};});
}
export function magneticDelta(moving,targets,tolerance=2){
 if(!Number.isFinite(tolerance)||tolerance<=0)return [0,0,0];
 const best=[0,0,0],dist=[tolerance+1,tolerance+1,tolerance+1];
 for(const target of targets){
  for(let k=0;k<3;k++){
   // Ignore distant geometry along the other axes.
   if([0,1,2].some(j=>j!==k&&(moving.max[j]+tolerance<target.min[j]||target.max[j]+tolerance<moving.min[j])))continue;
   const a=[moving.min[k],(moving.min[k]+moving.max[k])/2,moving.max[k]];
   const b=[target.min[k],(target.min[k]+target.max[k])/2,target.max[k]];
   for(const u of a)for(const v of b){const d=v-u;if(Math.abs(d)<=tolerance&&Math.abs(d)<dist[k]){best[k]=d;dist[k]=Math.abs(d);}}
  }
 }
 return best;
}
export function patternOffsets(axis,count,spacing){
 const k=['x','y','z'].indexOf(axis);
 if(k<0||!Number.isInteger(count)||count<2||count>16||!Number.isFinite(spacing)||Math.abs(spacing)<.01||Math.abs(spacing)>10000)throw Error('Use 2–16 instances and a nonzero spacing in millimetres.');
 return Array.from({length:count-1},(_,i)=>[0,1,2].map(j=>j===k?(i+1)*spacing:0));
}
