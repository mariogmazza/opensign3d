export const DEFAULT_TEXT_LAYOUT=Object.freeze({align:'left',lineHeight:140});
export const MAX_TEXT_LINES=4,MAX_TEXT_LENGTH=24;
export function readTextLayout(value=DEFAULT_TEXT_LAYOUT){
 if(!value||!['left','center','right'].includes(value.align)||typeof value.lineHeight!=='number'||!Number.isFinite(value.lineHeight)||value.lineHeight<100||value.lineHeight>250)throw Error('Invalid text layout.');
 const arc=value.arc??0;
 if(typeof arc!=='number'||!Number.isFinite(arc)||Math.abs(arc)>90)throw Error('Curve must be between -90 and 90 degrees.');
 return {align:value.align,lineHeight:value.lineHeight,...(arc?{arc}:{})};
}
export function validText(text){
 return typeof text==='string'&&text.length<=MAX_TEXT_LENGTH&&text.split('\n').length<=MAX_TEXT_LINES&&!/[\r\t\x00-\x08\x0b-\x1f]/.test(text);
}
// Rows use actual visible outline bounds rather than glyph advances.
export function rowOffsets(rows,align){
 if(!['left','center','right'].includes(align))throw Error('Invalid alignment.');
 const nonempty=rows.filter(r=>r&&Number.isFinite(r.min)&&Number.isFinite(r.max)&&r.max>=r.min);
 if(!nonempty.length)return rows.map(()=>0);
 const width=Math.max(...nonempty.map(r=>r.max-r.min));
 return rows.map(r=>!r||!Number.isFinite(r.min)||!Number.isFinite(r.max)?0:(align==='left'?0:align==='center'?(width-(r.max-r.min))/2:width-(r.max-r.min))-r.min);
}
export function letterColor(edit,defaults,part){return edit?.colors?.[part]||defaults[part];}

// Positive angles arch upward; negative angles form a shallow bowl. Keep glyphs rigid.
export function arcPose(x,min,max,degrees){
 if(![x,min,max,degrees].every(Number.isFinite)||Math.abs(degrees)>90)throw Error('Invalid curve.');
 const span=max-min;if(span<=1e-6||Math.abs(degrees)<1e-6)return {x,y:0,angle:0};
 const mid=(min+max)/2,k=degrees*Math.PI/180/span,t=(x-mid)*k;
 if(t===0)return {x:mid,y:0,angle:0};
 return {x:mid+Math.sin(t)/k,y:-2*Math.sin(t/2)**2/k,angle:-t};
}
