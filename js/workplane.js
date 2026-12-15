// Workplane transform math: operates in millimetres and degrees.
export const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
export const wrapAngle=v=>((v+180)%360+360)%360-180;
export const snap=(v,step)=>step>0?Math.round(v/step)*step:v;
export function transformPoint(x,y,cx,cy,scale,angle,dx=0,dy=0){
  const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),u=(x-cx)*scale,v=(y-cy)*scale;
  return [cx+u*c-v*s+dx,cy+u*s+v*c+dy];
}
export function dragEdit(tool,edit,start,point,pivot,step=1){
  const next={...edit};
  if(tool==='move'){
    next.dx=clamp(edit.dx+snap(point.x-start.x,step),-500,500);
    next.dy=clamp(edit.dy+snap(point.y-start.y,step),-500,500);
  }else if(tool==='scale'){
    const from=Math.hypot(start.x-pivot.x,start.y-pivot.y);
    if(from>0.001)next.scale=clamp(Math.round(edit.scale*Math.hypot(point.x-pivot.x,point.y-pivot.y)/from),50,200);
  }else if(tool==='rotate'){
    const a=Math.atan2(start.y-pivot.y,start.x-pivot.x),b=Math.atan2(point.y-pivot.y,point.x-pivot.x);
    next.rotation=wrapAngle((edit.rotation||0)+snap(wrapAngle((b-a)*180/Math.PI),step>0?15:1));
  }
  return next;
}
