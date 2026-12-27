import { getCustom, storeCustom, MAX_FONT_BYTES } from './library.js';
import { parseFont } from './layout';
import { FONTS } from './fonts';

export function inspectFont(buffer:ArrayBuffer, text:string) {
  if (!buffer.byteLength || buffer.byteLength > MAX_FONT_BYTES) throw Error('Choose a file up to 5 MB.');
  const font = parseFont(buffer);
  if (font.tables.fvar) throw Error('Choose a fixed style of this variable font.');
  const missing = [...new Set([...text].filter(c=>c.trim() && !font.charToGlyphIndex(c)))];
  if (missing.length) throw Error('Missing characters: '+missing.join(' ')+'. Try another font.');
  if(text.trim() && !font.getPath(text,0,0,100).commands.length) throw Error('No printable outlines. Try another font.');
  return font;
}

export async function register(buffer:ArrayBuffer,name:string,text:string,id?:string) {
  const parsed = inspectFont(buffer,text);
  if(id && FONTS.some(f=>f.id===id)) return {key:id,parsed};
  const family = 'OS'+crypto.randomUUID().replaceAll('-','');
  const face = await new FontFace(family,buffer).load();
  const key = id ?? (await storeCustom(name,buffer)).id;
  if(!FONTS.some(f=>f.id===key)){
    document.fonts.add(face);
    FONTS.push({id:key,cssFamily:family,cardName:name,blurb:'Saved on this device',file:''});
  }
  return {key,parsed};
}
export async function restore(id:string,text:string) {
  const row=await getCustom(id);
  if(!row) throw Error('Font missing on this device. Import it again or pick a starter.');
  return (await register(row.buffer,row.name,text,id)).parsed;
}
