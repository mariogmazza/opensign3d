import { mountCutEditor } from './cut-editor.js';

// Client-side Make panel for exporting oversized signs without changing the design.
export function mountOversize(container, { targets, beds, openMake, markMade }) {
  const panel = document.createElement('section');
  panel.className = 's-oversize';
  panel.innerHTML = `<h3>Print a big sign in pieces</h3>
    <p>Keep the full size. Use the bed you picked in Size to plan separate prints.</p>
    <label class="field"><span>How to separate it</span><select id="sSplitMode">
      <option value="auto">Separate letters and cut oversized ones</option>
      <option value="custom">Place my own cuts</option>
      <option value="letters">Separate letters only (no cuts)</option>
    </select></label>
    <label class="s-split-bridge"><input type="checkbox" id="sSplitBridge" checked> Include glue-on back connectors where they fit</label>
    <section class="s-cut-custom" hidden></section>
    <fieldset class="s-front-finish" id="sFrontFinish" hidden>
      <legend>Front cover (diffuser)</legend>
      <label class="field"><span>Front seams</span><select id="sFrontMode">
        <option value="shared">Match shell and back cuts</option>
        <option value="stagger">Suggest staggered front cuts</option>
        <option value="manual">Place front cuts separately</option>
      </select></label>
      <p id="sFrontNote">Matching cuts are easy to assemble. For a cleaner glow, keep the front in one piece whenever it fits.</p>
      <section class="s-front-custom" hidden></section>
      <label class="field"><span>Front cover orientation</span><select id="sFrontOrientation">
        <option value="back">Default: front face up</option>
        <option value="front">Flip: visible face on build plate</option>
      </select></label>
      <small>Preview in your slicer. Face-down can give a more even finish on a flat face, but the bed texture will transfer to it.</small>
      <details><summary>Where should I cut a visible front?</summary><ul>
        <li>Keep the diffuser in one piece when it fits. A clean, flat front matters more than matching the back seams.</li>
        <li>If you must cut it, use fewer seams. Try an existing corner or a broad area away from the bright center of an LED run.</li>
        <li>Stagger the front and shell joints when practical, then dry-fit before gluing. A visible line or light leak can still show.</li>
        <li>Keep fasteners and dark glue out of the diffuser. Test a small offcut with your material and a compatible adhesive.</li>
      </ul></details>
    </fieldset>
    <details class="s-connector-guide"><summary>Which hidden connector works best?</summary>
      <ul>
        <li><strong>Glue-on back bridge:</strong> first choice for hollow letters with room behind the sign. Hidden from the front, but not flush with the wall.</li>
        <li><strong>Recessed glue key:</strong> for flush mounting if the backing is thick enough. The planner skips it rather than cutting through thin plastic.</li>
        <li><strong>Hidden alignment pin / dowel:</strong> generates a separate pin and two blind holes only where thick solid material supports them. A test fit and glue are usually a better bet than a tight press fit on thin lettering.</li>
        <li><strong>Integrated plug and socket:</strong> builds a keyed joint into thick solid pieces. Pick its side by reversing the cut direction.</li>
        <li><strong>Dovetail:</strong> slides together and needs room to insert. Better on thick solid letters than thin channel walls.</li>
        <li><strong>Snap tabs or prongs:</strong> useful when a joint must come apart, but the material and print direction matter. Avoid relying on small tabs to hold a sign.</li>
      </ul>
      <p>OpenSign3D generates the bridge, recessed key, alignment pin, and integrated plug. Dovetails and snaps are suggestions for a slicer or CAD tool, not part of this download. Even a hidden connector can leave a visible seam. For a cleaner join, put the cut near an existing corner and through a broad area, away from holes and thin strokes.</p>
    </details>
    <button class="btn" type="button" id="sPlanCuts">Plan pieces for this printer</button>
    <p id="sSplitStatus" role="status" aria-live="polite"></p>
    <div id="sSplitResults" hidden></div>
    <button class="btn accent" type="button" id="sSplitDownload" hidden>Download print pieces (.zip)</button>`;
  container.append(panel);
  const mode = panel.querySelector('#sSplitMode'), bridge = panel.querySelector('#sSplitBridge');
  const plan = panel.querySelector('#sPlanCuts'), status = panel.querySelector('#sSplitStatus');
  const results = panel.querySelector('#sSplitResults'), save = panel.querySelector('#sSplitDownload');
  let generation = 0;
  const reset = () => {
    generation++;
    results.replaceChildren(); results.hidden = save.hidden = true;
    status.textContent = '';
  };
  const custom = panel.querySelector('.s-cut-custom');
  const front = panel.querySelector('#sFrontFinish'), frontMode = panel.querySelector('#sFrontMode');
  const frontOrientation = panel.querySelector('#sFrontOrientation'), frontCustom = panel.querySelector('.s-front-custom');
  const frontNote = panel.querySelector('#sFrontNote');
  const editor = mountCutEditor(custom, reset);
  const faceEditor = mountCutEditor(frontCustom, reset, { face: true });
  const readGlyphs = () => window.dispatchEvent(new CustomEvent('os3d:split-glyphs', { detail: meta => {
    editor.setGlyphs(meta);
    const faces = meta.glyphs.filter(g => g.hasFace).map(g => ({ ...g, ...g.face }));
    front.hidden = !faces.length;
    faceEditor.setGlyphs({ token: meta.token, glyphs: faces });
  } }));
  function setMode() {
    bridge.closest('label').hidden = mode.value !== 'auto';
    custom.hidden = mode.value !== 'custom';
    frontCustom.hidden = frontMode.value !== 'manual' || mode.value === 'letters';
    frontMode.disabled = mode.value === 'letters';
    frontNote.textContent = {
      shared: 'Matching cuts are easy to assemble. For a cleaner glow, keep the front in one piece whenever it fits.',
      stagger: 'Keep the front whole if it fits. Otherwise, try offsets from the shell seams and verify every piece against the bed.',
      manual: 'Choose a front cover below and give it its own cuts. Front covers without custom cuts are checked and split only if needed.'
    }[frontMode.value];
    readGlyphs();
    reset();
  }
  function showReport(report) {
    const summary = document.createElement('p');
    summary.textContent = report.summary;
    results.append(summary);
    if (report.map) {
      const preview = document.createElement('img');
      preview.className = 's-cut-map';
      preview.alt = 'Numbered letters; red dashes mark body cuts and blue dots mark independent front cuts';
      preview.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(report.map);
      results.append(preview);
    }
    const list = document.createElement('ul');
    for (const line of [...report.lines, ...report.warnings]) {
      const li = document.createElement('li'); li.textContent = line; list.append(li);
    }
    if (list.childElementCount) results.append(list);
    if (mode.value === 'auto' && report.suggestions?.some(rows => rows.length)) {
      const edit = document.createElement('button');
      edit.className = 'btn'; edit.type = 'button'; edit.textContent = 'Adjust these cuts';
      edit.onclick = () => {
        mode.value = 'custom'; setMode();
        editor.setSuggestions(report.suggestions);
        custom.scrollIntoView({ block: 'nearest' });
        custom.querySelector('#sCutLetter').focus({ preventScroll: true });
      };
      results.append(edit);
    }
    results.hidden = false;
  }
  mode.addEventListener('change', setMode);
  frontMode.addEventListener('change', setMode);
  frontOrientation.addEventListener('change', reset);
  bridge.addEventListener('change', reset);
  const syncTarget = () => { panel.hidden = !targets.querySelector('[data-target="printer"].active'); };
  window.addEventListener('os3d:built', () => { syncTarget(); readGlyphs(); reset(); });
  syncTarget();
  for (const input of beds.querySelectorAll('input')) input.addEventListener('input', reset);
  targets.addEventListener('click', () => {
    syncTarget();
    reset();
  });
  plan.addEventListener('click', () => {
    reset();
    const manualCuts = mode.value === 'custom' ? editor.getCuts() : {};
    if (mode.value === 'custom' && !Object.keys(manualCuts).length) {
      status.textContent = 'Add at least one cut, use a suggested cut, or switch to automatic mode.';
      return;
    }
    const id = generation;
    plan.disabled = true;
    status.textContent = 'Checking each letter and possible cuts…';
    window.dispatchEvent(new CustomEvent('os3d:split-plan', { detail: {
      split: mode.value !== 'letters', bridge: mode.value === 'auto' && bridge.checked, manualCuts,
      frontMode: !front.hidden && mode.value !== 'letters' ? frontMode.value : 'shared',
      frontCuts: !front.hidden && frontMode.value === 'manual' ? faceEditor.getCuts() : {},
      frontOrientation: !front.hidden ? frontOrientation.value : 'back',
      complete(report, error) {
        plan.disabled = false;
        if (id !== generation) {
          if (!status.textContent) status.textContent = 'Design or printer settings changed while planning. Plan the pieces again.';
          return;
        }
        status.textContent = error || '';
        if (!report) return;
        showReport(report);
        save.hidden = false;
        save.onclick = async () => {
          save.disabled = true;
          status.textContent = 'Preparing the ZIP…';
          try {
            await report.download(() => generation === id);
            if (id !== generation) return;
            status.textContent = 'Print pieces downloaded. Unzip, open one 3MF at a time in your slicer, then check fit and colors.';
            markMade();
          } catch (err) { if (id === generation) status.textContent = err.message; }
          finally { save.disabled = false; }
        };
      }
    } }));
  });
  return () => { openMake(); panel.scrollIntoView({ block: 'nearest' }); plan.focus({ preventScroll: true }); };
}
