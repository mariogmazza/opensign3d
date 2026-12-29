import { useState, useEffect, useRef } from 'preact/hooks';
import { project,updateProject } from '../state/project';
import { FONTS } from '../text-layout/fonts';
import { register } from '../text-layout/private';
import { CatalogFontSample } from './catalog-font-sample';
import { getCatalog,listCustom,deleteCustom,getCustom,fetchFont,upstreamURL,fontMatches, MAX_FONT_BYTES,type Row,type Entry } from '../text-layout/library.js';

export function FontPicker(){
  const [open,show]=useState(false), [query,search]=useState(''), [limit,more]=useState(8);
  const [saved,save]=useState<Row[]>([]), [message,say]=useState(''),[busy,wait]=useState(false);
  const [catalog,set]=useState<Awaited<ReturnType<typeof getCatalog>>>();
  const input=useRef<HTMLInputElement>(null);
  const current=project.value.fontId;
  useEffect(()=>{
    if(!open)return;
    void listCustom().then(save).catch(()=>say('Allow browser storage to save fonts.'));
    void getCatalog().then(set).catch(()=>say('Catalog unavailable. Use a file or a starter below.'));
  },[open]);
  const results=catalog?.entries.filter(f=>fontMatches(f,query))??[];
  async function choose(source:File|Entry|Row){
    if(busy)return;
    wait(true);say('Checking your letters…');
    try {
      if(source instanceof File && source.size>MAX_FONT_BYTES) throw Error('Choose a file up to 5 MB.');
      const local=!(source instanceof File) && !('path' in source);
      const data=source instanceof File ? await source.arrayBuffer() : 'path' in source ?
        await fetchFont(upstreamURL(catalog!.revision,source.path),source.bytes) : (await getCustom(source.id))?.buffer;
      if(!data) throw Error('Select the original file again.');
      const {key}=await register(data,source.name,project.value.text,local?source.id:undefined);
      save(await listCustom());
      if(project.value.fontId===current) updateProject({fontId:key});
      say('Saved on this device. Check the letter shapes below before printing.');
      show(false);
    }catch(e){say(e instanceof Error && /^(Choose|Missing|My fonts|No printable|Select|Custom fonts)/.test(e.message)?e.message:'Could not load this font. Check your connection or try a fixed TTF or OTF file.')}
    finally{wait(false)}
  }
  return <section class="font-tools" aria-label="Font library">
    <button class="chip" type="button" aria-expanded={open} onClick={()=>show(!open)}>{open?'Close library':'Browse 3,000+ styles'}</button>
    <button type="button" class="chip" disabled={busy} onClick={()=>input.current?.click()}>Use my own font</button>
    <input ref={input} hidden type="file" accept=".ttf,.otf,.woff" aria-label="Import font file" onChange={e=>{
      const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void choose(file);
    }}/>
    <small>TTF, OTF or WOFF · up to 5 MB. Use fonts you have permission to print. Your files stay in this browser.</small>
    {message && <p role="status">{message}</p>}
    {current.startsWith('custom:') && <div class="chosen-font" key={current}>
      <small>{FONTS.find(f=>f.id===current)?.cardName ?? 'Your font'}</small>
      <div style={{fontFamily:FONTS.find(f=>f.id===current)?.cssFamily}}>{project.value.text || 'OPEN'}</div>
    </div>}
    {open && <div class="library-body">
      {saved.length>0 && <><strong>On this device</strong>{saved.map(f=><div key={f.id}>
        <button class="chip" disabled={busy} aria-pressed={current===f.id} onClick={()=>choose(f)}>{f.name}</button>
        {current!==f.id && <button class="chip" disabled={busy} aria-label={'Remove '+f.name} onClick={async()=>{
          if(confirm('Remove this font from this browser? Other projects using it will need the file again.')){
            try{await deleteCustom(f.id);save(await listCustom())}catch{say('Could not remove this font.')}
          }
        }}>Remove</button>}
      </div>)}</>}
      <label>Find a style<input type="search" value={query} placeholder="Try Pacifico or bold" onInput={e=>{search(e.currentTarget.value);more(8)}}/></label>
      <small>Tap a style to use it. Samples show your words. New previews need internet; saved fonts work offline.</small>
      <div role="status">{!catalog?'Waiting for catalog…':results.length?results.length+' styles':'No matches. Try a shorter name.'}</div>
      <div class="font-results">{results.slice(0,limit).map(f=><div class="catalog-font-row" key={f.id}>
        <button type="button" class="catalog-font-choice" disabled={busy} aria-label={f.name} onClick={()=>choose(f)}>
          <span class="catalog-font-name">{f.name}</span>
          <CatalogFontSample entry={f} revision={catalog!.revision} text={project.value.text}/>
        </button>
      </div>)}
      {limit<results.length && <button class="chip" onClick={()=>more(limit+12)}>More styles</button>}</div>
      {results.length>0 && <details class="font-licenses">
        <summary>Font licenses</summary>
        <ul>{results.slice(0,limit).map(f=><li key={f.id}>
          <a href={upstreamURL(catalog!.revision,f.licensePath)} target="_blank" rel="noreferrer" aria-label={'License for '+f.name}>{f.name} · {f.license}</a>
        </li>)}</ul>
      </details>}
    </div>}
  </section>
}
