export interface Row {id:string;name:string;bytes:number}
export interface Entry extends Row {family:string;category:string;path:string;licensePath:string;license:string}
export const MAX_FONT_BYTES:number;
export function getCatalog():Promise<{revision:string; entries:Entry[]}>;
export function fontMatches(entry:Entry, query:string):boolean;
export function upstreamURL(revision:string,path:string):string;
export function fetchFont(url:string, size:number, signal?:AbortSignal):Promise<ArrayBuffer>;
export function listCustom():Promise<Row[]>;
export function storeCustom(name:string,buffer:ArrayBuffer):Promise<Row>;
export function getCustom(id:string):Promise<(Row & {buffer:ArrayBuffer})|undefined>;
export function deleteCustom(id:string):Promise<void>;
