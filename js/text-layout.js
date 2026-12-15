export const DEFAULT_TEXT_LAYOUT=Object.freeze({align:'left',lineHeight:140});
export const MAX_TEXT_LINES=4,MAX_TEXT_LENGTH=24;
export function readTextLayout(value=DEFAULT_TEXT_LAYOUT){
 if(!value||!['left','center','right'].includes(value.align)||typeof value.lineHeight!=='number'||!Number.isFinite(value.lineHeight)||value.lineHeight<100||value.lineHeight>250)throw Error('Invalid text layout.');
 return {align:value.align,lineHeight:value.lineHeight};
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
