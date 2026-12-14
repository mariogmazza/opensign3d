// Trace a binary silhouette. Pixel edges are oriented clockwise in image space.
// At diagonal touches the right-turn rule preserves separate components.
export function traceMask(mask,w,h){
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h!==mask.length)throw Error('Invalid raster mask.');
  const at=(x,y)=>x>=0&&x<w&&y>=0&&y<h&&mask[y*w+x];
  const edges=new Map(), key=(x,y)=>y*(w+1)+x;
  const add=(x,y,xx,yy,d)=>{const k=key(x,y);if(!edges.has(k))edges.set(k,[]);edges.get(k).push({x,y,xx,yy,d});};
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(at(x,y)){
    if(!at(x,y-1))add(x,y,x+1,y,0);
    if(!at(x+1,y))add(x+1,y,x+1,y+1,1);
    if(!at(x,y+1))add(x+1,y+1,x,y+1,2);
    if(!at(x-1,y))add(x,y+1,x,y,3);
  }
  const loops=[];
  const take=(k,dir)=>{
    const choices=edges.get(k);if(!choices?.length)return null;
    let idx=0;
    if(dir!==null){for(const turn of [1,0,3,2]){const i=choices.findIndex(e=>(e.d-dir+4)%4===turn);if(i>=0){idx=i;break;}}}
    const e=choices.splice(idx,1)[0];if(!choices.length)edges.delete(k);return e;
  };
  while(edges.size){
    const start=edges.keys().next().value;let edge=take(start,null),loop=[];
    while(edge){
      loop.push([edge.x,edge.y]);
      const end=key(edge.xx,edge.yy);if(end===start)break;
      edge=take(end,edge.d);
      if(!edge)throw Error('Open raster contour.');
    }
    // Drop collinear pixel-edge vertices.
    loop=loop.filter((p,i)=>{const a=loop[(i+loop.length-1)%loop.length],b=loop[(i+1)%loop.length];return (p[0]-a[0])*(b[1]-p[1])!==(p[1]-a[1])*(b[0]-p[0]);});
    if(loop.length>=4)loops.push(loop);
    if(loops.length>128)throw Error('Too many isolated shapes; use a simpler logo or SVG.');
  }
  if(!loops.length)throw Error('No silhouette found. Try the other foreground setting.');
  return loops;
}
export function rgbaMask(rgba,foreground='dark',threshold=128){
  if(rgba.length%4)throw Error('Invalid image pixels.');
  const result=new Uint8Array(rgba.length/4);
  const hasTransparency=Array.from({length:result.length},(_,i)=>rgba[i*4+3]).some(a=>a<32);
  for(let i=0;i<result.length;i++){
    const p=i*4, lum=.2126*rgba[p]+.7152*rgba[p+1]+.0722*rgba[p+2],a=rgba[p+3];
    result[i]=hasTransparency?a>=threshold:a>=128&&(foreground==='light'?lum>=threshold:lum<threshold);
  }
  return result;
}
