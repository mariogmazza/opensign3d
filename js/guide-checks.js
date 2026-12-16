// Pure checks for guided design. A pass is a limited application check, not manufacturing certification.
export const STEPS=[
 {id:'design',label:'Artwork',title:'Create your design',tip:'Choose a starter template, type your text (Enter adds a line), select a font, or import artwork. For 3D shapes use Objects.',action:'Edit artwork'},
 {id:'sizeCard',label:'Size',title:'Set the dimensions',tip:'All dimensions are in millimetres. Check the overall size and depth in the preview.',action:'Set size'},
 {id:'targetCard',label:'Method',title:'Choose how to make it',tip:'Choose 3D printing, laser/CNC or Hybrid. The right choice controls which files are useful.',action:'Choose method'},
 {id:'colorsCard',label:'Style',title:'Choose the appearance',tip:'Pick sign colours, or select a letter and open Individual letter colours. LED glow is a preview, not an electrical simulation.',action:'Choose colours'},
 {id:'review',label:'Review',title:'Check fit and geometry',tip:'Review the advisory fit and contour checks. Inspect parts and confirm dimensions in your slicer or CAM software.',action:'Inspect design'},
 {id:'exportCard',label:'Export',title:'Save and export',tip:'Save an editable project if available, then export a manufacturing file. Open it in your slicer or CAM software before making anything.',action:'Choose export'}
];
const status=(level,message)=>({level,message});
export function assess(s){
 const hasOutline=!!s.outline,mesh=!!s.mesh,objects=Number(s.objects)||0,has3D=hasOutline||mesh||objects>0;
 const usable=s.target==='laser'?hasOutline:has3D;
 const pending=!!s.pending;
 const artwork=pending?status('wait','Updating the design…'):s.failed?status('error','Preview could not be built. Simplify the text or artwork and try again.'):has3D?status('ready',hasOutline?'Outline created.':mesh?'Imported mesh available.':'3D objects available.'):status('error','Add text with supported glyphs, import artwork, or add a 3D object.');
 const size=pending?status('wait','Waiting for updated dimensions.'):s.failed||!has3D?status('error','Create valid artwork first.'):!s.dimensions||!s.dimensions.every(n=>Number.isFinite(n)&&n>=0)||!s.dimensions.some(n=>n>0)?status('error','No measurable geometry yet.'):status('ready',s.dimensions.map(n=>Math.round(n*10)/10).join(' × ')+' mm overall.');
 let method=status('ready',s.target==='laser'?'Laser / CNC selected.':s.target==='hybrid'?'Hybrid selected.':'3D printing selected.');
 if(!usable)method=status('error',s.target==='laser'?'Laser mode requires cut outlines; 3D meshes alone are not cut outlines.':'Create artwork or objects first.');
 else if(s.target==='laser'&&objects)method=status('warning','Added 3D objects are omitted in laser mode.');
 else if(s.target==='hybrid'&&!hasOutline)method=status('warning','No cut outlines are available for the hybrid workflow.');
 const style=usable?status('ready',s.target==='laser'?'Colours are preview only for cut files.':'Colours set. STL does not store colour.'):status('error','Choose a usable design and fabrication method.');
 let review=status('ready','No issue found by the limited fit and contour checks.');
 if(pending)review=status('wait','Waiting for the design to update.');
 else if(s.failed||!usable)review=status('error','Resolve artwork or method before reviewing.');
 else if((s.invalidBed&&s.target!=='laser')||(s.invalidSheet&&s.target!=='printer'))review=status('error','Enter valid printer or sheet dimensions.');
 else {
  const notes=[];
  if(s.oversize)notes.push(s.oversize+' part(s) exceed printer bounds');
  if(s.overflow)notes.push(s.overflow+' outline(s) exceed sheet bounds');
  if(s.fallbacks)notes.push(s.fallbacks+' geometry warning(s)');
  if(mesh)notes.push('imported mesh topology is not verified');
  if(objects&&s.target!=='laser')notes.push('separate objects may overlap; inspect the assembly');
  if(notes.length)review=status('warning',notes.join('; ')+'. Inspect before fabrication.');
 }
 let exp=status('ready','Selected format is available. Verify the downloaded file in your slicer or CAM software.');
 if(pending)exp=status('wait','Waiting for the design to update.');
 else if(s.failed||!usable)exp=status('error','Nothing suitable to export.');
 else if(mesh&&!['stl','stlcolour','3mf','3mf-orca'].includes(s.format))exp=status('error','Imported meshes support STL or 3MF only.');
 else if(['svg','dxf'].includes(s.format)&&(!hasOutline||objects&&s.target!=='laser'))exp=status('error','Cut files require outlines without added 3D objects. Choose STL/3MF or switch to laser mode.');
 else if(s.format==='zip'&&!hasOutline)exp=status('error','Use STL or 3MF for object-only designs.');
 else if(s.target==='laser'&&!['svg','dxf'].includes(s.format))exp=status('warning','SVG or DXF is the usual laser/CNC output; 3D objects are omitted.');
 else if(s.format==='step')exp=status('warning','STEP is experimental and faceted. Verify in CAD.');
 else if(review.level==='warning'||review.level==='error')exp=status('warning','Review the fit and geometry notes before making the design.');
 if(pending){method=status('wait','Waiting for the design to update.');}
 return [artwork,size,method,pending?status('wait','Waiting for the design to update.'):style,review,exp];
}
