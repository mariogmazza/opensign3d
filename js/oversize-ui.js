// Client-side Make panel for exporting oversized signs without changing the design.
export function mountOversize(container, { targets, beds, openMake, markMade }) {
  const panel = document.createElement('section');
  panel.className = 's-oversize';
  panel.innerHTML = `<h3>Print a big sign in pieces</h3>
    <p>Keep the full size. Use the bed you picked in Size to plan separate prints.</p>
    <label class="field"><span>How to separate it</span><select id="sSplitMode">
      <option value="auto">Separate letters and cut oversized ones</option>
      <option value="letters">Separate letters only (no cuts)</option>
    </select></label>
    <label class="s-split-bridge"><input type="checkbox" id="sSplitBridge" checked> Include glue-on back connectors where they fit</label>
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
  function showReport(report) {
    const summary = document.createElement('p');
    summary.textContent = report.summary;
    results.append(summary);
    if (report.map) {
      const preview = document.createElement('img');
      preview.className = 's-cut-map';
      preview.alt = 'Front view with numbered letters and red dashed cut lines';
      preview.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(report.map);
      results.append(preview);
    }
    const list = document.createElement('ul');
    for (const line of [...report.lines, ...report.warnings]) {
      const li = document.createElement('li'); li.textContent = line; list.append(li);
    }
    if (list.childElementCount) results.append(list);
    results.hidden = false;
  }
  mode.addEventListener('change', () => { bridge.disabled = mode.value === 'letters'; reset(); });
  bridge.addEventListener('change', reset);
  const syncTarget = () => { panel.hidden = !targets.querySelector('[data-target="printer"].active'); };
  window.addEventListener('os3d:built', () => { syncTarget(); reset(); });
  syncTarget();
  for (const input of beds.querySelectorAll('input')) input.addEventListener('input', reset);
  targets.addEventListener('click', () => {
    syncTarget();
    reset();
  });
  plan.addEventListener('click', () => {
    reset();
    const id = generation;
    plan.disabled = true;
    status.textContent = 'Checking each letter and possible cuts…';
    window.dispatchEvent(new CustomEvent('os3d:split-plan', { detail: {
      split: mode.value === 'auto', bridge: mode.value === 'auto' && bridge.checked,
      complete(report, error) {
        plan.disabled = false;
        if (id !== generation) return;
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
