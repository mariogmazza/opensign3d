// Versioned portable text projects. No executable content or external URLs.
import { readObjects } from './object-data.js';
import { validFontID } from './font-library.js';
import { readPlane } from './construction-plane.js';
import { readTextLayout, validText } from './text-layout.js';
import { LIGHTING_MODES } from './lighting.js';
import { DIMENSION_RANGES, readLetterDimensions } from './letter-dimensions.js';
export const PROJECT_KEY = 'opensign3d-text-draft-v1';
const ranges = {height:[20,1000], ...DIMENSION_RANGES, tolerance:[0,0.6], spacing:[-5,40], ledIntensity:[0,1]};
const finite = (v,min,max) => typeof v === 'number' && Number.isFinite(v) && v>=min && v<=max;
const hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export function readProject(p) {
  if (!p || p.format !== 'opensign3d' || p.version !== 1 || !validText(p.text) || !validFontID(p.font) || !['printer','laser','hybrid'].includes(p.target)) throw Error('Invalid or unsupported OpenSign3D text project.');
  const out = {format:p.format,version:1,text:p.text,font:p.font,target:p.target};
  if(p.textLayout!==undefined){out.textLayout=readTextLayout(p.textLayout);if(out.textLayout.arc&&p.text.includes('\n'))throw Error('Curved lettering requires a single line.');}
  for (const [key,[min,max]] of Object.entries(ranges)) {
    if (!finite(p[key],min,max)) throw Error('Invalid project setting: '+key);
    out[key]=p[key];
  }
  if (p.targetWidth !== null && !finite(p.targetWidth,10,100000)) throw Error('Invalid sign width.');
  out.targetWidth=p.targetWidth;
  if (!p.colors || !['shell','base','face'].every(k=>hex(p.colors[k])) || !hex(p.ledColor)) throw Error('Invalid project colours.');
  out.colors={shell:p.colors.shell,base:p.colors.base,face:p.colors.face}; out.ledColor=p.ledColor;
  if (!p.sheet || !finite(p.sheet.w,50,100000) || !finite(p.sheet.h,50,100000) || !finite(p.sheet.gap,0,10000)) throw Error('Invalid sheet dimensions.');
  out.sheet={w:p.sheet.w,h:p.sheet.h,gap:p.sheet.gap};
  if (!Array.isArray(p.letterEdits) || p.letterEdits.length>24) throw Error('Invalid letter edits.');
  out.letterEdits=p.letterEdits.map(e=>{
    if (!e || !finite(e.scale,50,200) || !finite(e.dx,-500,500) || !finite(e.dy,-500,500) || typeof e.solid!=='boolean') throw Error('Invalid letter edit.');
    if(e.rotation!==undefined&&!finite(e.rotation,-180,180))throw Error('Invalid letter rotation.');
    const out={scale:e.scale,dx:e.dx,dy:e.dy,solid:e.solid,...(e.rotation===undefined?{}:{rotation:e.rotation})};
    for(const [key,min,max] of [['dz',-10000,10000],['rotationX',-180,180],['rotationY',-180,180]]){
      if(e[key]===undefined)continue;
      if(!finite(e[key],min,max))throw Error('Invalid letter placement: '+key);
      out[key]=e[key];
    }
    if(e.colors!==undefined){if(!e.colors||typeof e.colors!=='object'||Array.isArray(e.colors)||Object.entries(e.colors).some(([k,v])=>!['shell','base','face'].includes(k)||!hex(v)))throw Error('Invalid letter colour.');if(Object.keys(e.colors).length)out.colors={...e.colors};}
    if(e.dimensions!==undefined){const dimensions=readLetterDimensions(e.dimensions);if(Object.keys(dimensions).length)out.dimensions=dimensions;}
    return out;
  });
  if(p.lighting!==undefined){if(!LIGHTING_MODES.includes(p.lighting))throw Error('Invalid lighting choice.');out.lighting=p.lighting;}
  if(p.haloGap!==undefined){if(!finite(p.haloGap,5,40))throw Error('Invalid halo gap.');out.haloGap=p.haloGap;}
  if(p.neonWidth!==undefined){if(![6,8,10].includes(p.neonWidth))throw Error('Invalid neon strip width.');out.neonWidth=p.neonWidth;}
  if(p.joinPieces!==undefined){if(typeof p.joinPieces!=='boolean')throw Error('Invalid join setting.');out.joinPieces=p.joinPieces;}
  if(p.objects!==undefined)out.objects=readObjects(p.objects);
  if(p.workplane!==undefined)out.workplane=readPlane(p.workplane);
  return out;
}
export function captureProject(state,font) {
  if(state.source.kind!=='text' || !validFontID(font)) return null;
  const p={format:'opensign3d',version:1,font,text:state.text,target:state.target,targetWidth:state.targetWidth,colors:state.colors,ledColor:state.ledColor,sheet:state.sheet,letterEdits:state.letterEdits};
  for(const key of Object.keys(ranges)) p[key]=state[key];
  if(state.textLayout&&(state.textLayout.align!=='left'||state.textLayout.lineHeight!==140||state.textLayout.arc))p.textLayout=state.textLayout;
  if(state.lighting&&state.lighting!=='front')p.lighting=state.lighting;
  if(state.lighting==='halo'&&state.haloGap!==undefined)p.haloGap=state.haloGap;
  if(state.lighting==='neon'&&state.neonWidth!==undefined)p.neonWidth=state.neonWidth;
  if(state.joinPieces)p.joinPieces=true;
  if(state.objects?.length)p.objects=state.objects;
  if(state.workplane&&(state.workplane.axis!=='z'||state.workplane.offset!==0))p.workplane=state.workplane;
  return readProject(p);
}
export function createHistory(limit=40) {
  let entries=[],cursor=-1;
  return {
    push(p) {const next=JSON.stringify(p); if(entries[cursor]===next)return; entries=entries.slice(0,cursor+1); entries.push(next); while(entries.length>limit||(entries.length>1&&entries.reduce((n,s)=>n+s.length,0)>8000000))entries.shift(); cursor=entries.length-1;},
    reset(){entries=[];cursor=-1;},
    get canUndo(){return cursor>0;},
    get canRedo(){return cursor>=0 && cursor<entries.length-1;},
    undo(){return cursor>0?JSON.parse(entries[--cursor]):null;},
    redo(){return cursor<entries.length-1?JSON.parse(entries[++cursor]):null;}
  };
}
