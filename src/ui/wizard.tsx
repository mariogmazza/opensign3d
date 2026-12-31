import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { project, starterProject, type SignProject } from '../state/project';
import { currentLayout, buildError } from '../state/derived';
import { step, goToStep, backToLanding, cutEditorOpen, presentOpen, facesLifted } from '../state/ui';
import { stageFocus } from '../state/preview';
import { StudioDesign } from './studio-design';
import { StudioMark, Icon } from './studio-icons';
import { StepSize } from './step-size';
import { StepLight } from './step-light';
import { StepPlace } from './step-place';
import { StepLook } from './step-look';
import { StepPrint } from './step-print';
type CutEditorComponent = typeof import('./cut-editor').CutEditor;
type PresentComponent = typeof import('./present').PresentOverlay;
/** Wave 9: the Present overlay rides its own chunk — it opens only
 *  from Step 5's "See it in a room" or Step 6's "Present my sign". */
function PresentLazy() {
  const [Comp, setComp] = useState<PresentComponent | null>(null);
  useEffect(() => {
    let live = true;
    void import('./present').then((m) => { if (live) setComp(() => m.PresentOverlay); });
    return () => { live = false; };
  }, []);
  if (!Comp) return null;
  return <Comp />;
}

/** The cut editor rides its own chunk (bundle cap) — it opens only
 *  from Step 2's "Adjust the cuts". */
function CutEditorLazy() {
  const [Comp, setComp] = useState<CutEditorComponent | null>(null);
  useEffect(() => {
    let live = true;
    void import('./cut-editor').then((m) => { if (live) setComp(() => m.CutEditor); });
    return () => { live = false; };
  }, []);
  if (!Comp) return <p class="lede">Loading the cut editor…</p>;
  return <Comp />;
}

function Canvas() {
  const [Stage, setStage] = useState<typeof import('./studio-stage').StudioStage>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    import('./studio-stage').then(m => { if (live) setStage(() => m.StudioStage); }).catch(() => fail(true));
    return () => { live = false; };
  }, []);
  if (failed) return <button class="chip" onClick={() => location.reload()}>Reload 3D view</button>;
  return Stage ? <Stage /> : <p class="studio-loading" role="status">Preparing the 3D view…</p>;
}

const tools = [
  [1,'Text','text'], [3,'Light','light'], [4,'Place','place'], [5,'Look','look'],
] as const;
const titles = ['','Sign setup','Print layout','Lighting','Installation','Finishes','Review & export'];
const stages = [[1,'Design'], [2,'Split'], [6,'Review']] as const;

// Keep history across trips to the template gallery. Only the draft is persisted.
let past: SignProject[] = [], future: SignProject[] = [];
let previous = project.peek();
let moving = false;
const historyCounts = signal([0, 0]);
project.subscribe(next => {
  if (next.id !== previous.id) { past = []; future = []; }
  else if (next !== previous && !moving) {
    past = [...past.slice(-39), previous];
    future = [];
  }
  previous = next;
  historyCounts.value = [past.length, future.length];
});

function move(forward: boolean) {
  const next = (forward ? future : past).pop();
  if (!next) return;
  (forward ? past : future).push(project.peek());
  moving = true;
  try { project.value = { ...next, updatedAt: new Date().toISOString() }; }
  finally { moving = false; }
}

export function Wizard(){
  const s=step.value, cutting=s===2 && cutEditorOpen.value;
  const phase=s===2?1:s===6?2:0;
  const p=project.value;
  const counts = historyCounts.value;
  const panel=useRef<HTMLDivElement>(null), help=useRef<HTMLDialogElement>(null);
  const [expanded,expand]=useState(false);
  useEffect(()=>{
    stageFocus.value={kind:'none'};
    if(s!==2) cutEditorOpen.value=false;
    panel.current?.scrollTo(0,0);
  },[s,cutting]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if (!(e.metaKey||e.ctrlKey) || e.key.toLowerCase()!=='z' || (e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]') || presentOpen.peek() || help.current?.open) return;
      e.preventDefault();move(e.shiftKey);
    };
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[]);
  const navigate=(next:number)=>{
    expand(false);
    cutEditorOpen.value=false;
    goToStep(next);
    panel.current?.scrollTo(0,0);
  };
  const reset=()=>{
    if (!confirm('Start a new sign? This replaces the current draft on this device.')) return;
    history.replaceState(null,'',location.pathname);
    project.value=starterProject(); facesLifted.value=false; navigate(1);
  };
  return <main class={'studio'+(expanded?' panel-expanded':'')}>
    <header class="studio-bar">
      <button type="button" class="studio-project" aria-label="Project and templates" title="Project, templates and install" onClick={backToLanding}>
        <StudioMark/><span>{p.text.trim() || 'Untitled sign'}</span><Icon name="down"/>
      </button>
      <nav aria-label="Workflow" class="studio-phases">
        {stages.map(([id,label],i)=><button key={id} aria-current={phase===i?'step':undefined} onClick={()=>navigate(id)}>
          <span aria-hidden="true">{i+1}</span>{label}
        </button>)}
      </nav>
      <div class="studio-actions">
        <button aria-label="Undo" title="Undo" disabled={!counts[0]} onClick={()=>move(false)}><Icon name="undo"/></button>
        <button aria-label="Redo" title="Redo" disabled={!counts[1]} onClick={()=>move(true)}><Icon name="redo"/></button>
        <button aria-label="Studio guide" title="Studio guide" onClick={()=>help.current?.showModal()}><Icon name="help"/></button>
        <button class="studio-export" onClick={()=>navigate(6)} title="Review and export"><Icon name="export"/>Export</button>
      </div>
    </header>
    <div class="studio-canvas">{!presentOpen.value && <Canvas/>}
    </div>
    <aside class="studio-inspector" aria-label="Sign controls">
      <div class="studio-head">
        <div><h1>{cutting?'Edit cuts':titles[s]}</h1>
          <button class="studio-expand" aria-label={expanded?'Show model':'Expand controls'} aria-expanded={expanded} onClick={()=>expand(!expanded)}><Icon name={expanded?'down':'expand'}/></button>
        </div>
        {phase===0 && <nav aria-label="Design tools" class="studio-tabs">{tools.map(([id,label,icon])=>
          <button key={id} aria-pressed={s===id} onClick={()=>goToStep(id)}><Icon name={icon}/>{label}</button>)}</nav>}
      </div>
      <div class="studio-scroll" ref={panel}>
        <div class="studio-content" key={cutting?'cuts':s}>
          {s===1 && <StudioDesign/>}
          {s===2 && (cutting?<CutEditorLazy/>:<StepSize/>)}
          {s===3 && <StepLight/>}
          {s===4 && <StepPlace/>}
          {s===5 && <StepLook/>}
          {s===6 && <StepPrint/>}
        </div>
      </div>
      <footer class="studio-footer">
        {phase!==0 && <button class="studio-prev" aria-label={cutting?'Back to print layout':phase===1?'Back to design':'Back to split'} onClick={()=>navigate(cutting?2:phase===1?1:2)}><Icon name="back"/></button>}
        {phase===2 ? <button class="studio-new" onClick={reset}>Start a new sign</button> :
          <button class="studio-continue" onClick={()=>navigate(phase===0?2:6)} disabled={!currentLayout.value?.glyphCount || !!buildError.value}>
            {phase===0?'Continue to split':'Review print kit'}<Icon name="next"/>
          </button>}
      </footer>
    </aside>
    <dialog class="studio-help" ref={help}>
      <form method="dialog"><button aria-label="Close guide"><Icon name="close"/></button></form>
      <h2>OpenSign3D</h2>
      <p><b>Design</b> Enter the text and set its size. Use Light, Place and Look to choose lighting, installation and colors.</p>
      <p><b>Split</b> Choose your printer and inspect any cuts. Letters that fit can stay whole.</p>
      <p><b>Review</b> Check materials, resolve warnings and download the print kit.</p>
      <p>Your draft autosaves in this browser. Open the project name for templates and installation.</p>
      <os3d-install/>
    </dialog>
    {presentOpen.value && <PresentLazy/>}
  </main>;
}
