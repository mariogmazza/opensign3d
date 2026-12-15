// OpenSign3D "Simple start" shell.
// Rearranges the existing editor (same element ids, so app.js keeps working) into:
// an intent-first welcome -> 4 steps (Words, Look, Size, Make) -> levels Simple / Standard / Pro.
// Open the page with ?ui=classic to get the original layout (the browser smoke test does this).
const $ = id => document.getElementById(id);
const qs = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); if (html) e.innerHTML = html; return e; };
const fire = (node, type = 'input') => node && node.dispatchEvent(new Event(type, { bubbles: true }));
const wait = ms => new Promise(r => setTimeout(r, ms));

const ICON = {
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3"/><path d="M8 21v-7h8v7"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17.5h.01"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  type: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.2 0-1.1.9-2 2-2h2.3A5.7 5.7 0 0 0 22 10c0-4.4-4.5-8-10-8z"/>',
  ruler: '<path d="M3 17 17 3l4 4L7 21z"/><path d="m7.5 12.5 2 2"/><path d="m10.5 9.5 2 2"/><path d="m13.5 6.5 2 2"/>',
  box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5"/><path d="M12 13v8"/>',
  tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-2.4z"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  warn: '<path d="M12 3 2 21h20z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
  fit: '<path d="M4 9V4h5"/><path d="M20 9V4h-5"/><path d="M4 15v5h5"/><path d="M20 15v5h-5"/>',
  front: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  angle: '<path d="M12 3 3 8l9 5 9-5z"/><path d="M3 8v8l9 5"/><path d="M21 8v8l-9 5"/>',
  printer: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
  laser: '<path d="M12 2v7"/><path d="m8 13 4-4 4 4"/><path d="M4 21h16"/><path d="M12 13v4"/>',
  bulb: '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7V16h8v-1.3A7 7 0 0 0 12 2z"/>',
  name: '<rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7 14V10l3 4v-4"/><path d="M14 10h3"/><path d="M14 14h3"/>',
  grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  folder: '<path d="M3 6h6l2 2h10v11H3z"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>'
};
const icon = (n, s = 20) => `<svg class="s-ico" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

const PRINTERS = [
  ['Bambu Lab A1', 256, 256, 256], ['Bambu Lab A1 mini', 180, 180, 180], ['Bambu Lab P1S / X1C', 256, 256, 256],
  ['Bambu Lab H2D', 350, 320, 325], ['Prusa MK4S', 250, 210, 220], ['Prusa CORE One', 250, 220, 270],
  ['Creality Ender-3 V3', 220, 220, 250], ['Creality K1C', 220, 220, 250], ['Creality K2 Plus', 350, 350, 350],
  ['Elegoo Neptune 4 Pro', 225, 225, 265], ['Other / custom size', 0, 0, 0]
];

const CLASSIC = new URLSearchParams(location.search).get('ui') === 'classic';
const LEVEL_KEY = 'opensign3d-ui-level';
if (!CLASSIC) startSimpleShell();

function startSimpleShell() {
  document.body.classList.add('simple-ui');
  document.body.dataset.level = (() => { try { return localStorage.getItem(LEVEL_KEY); } catch { return null; } })() || 'simple';

  /* ---------- 1. Intent-first welcome (replaces the safety-only launcher) ---------- */
  const card = qs('#safeLaunch .safe-card');
  const hasDraft = (() => { try { return !!(localStorage.getItem('opensign3d-text-draft-v1') || localStorage.getItem('opensign3d-text-draft-v1-recovery')); } catch { return false; } })();
  const intro = el('div', { class: 's-welcome' }, `
    <div class="s-brand">${'<img src="icons/icon.svg" width="44" height="44" alt="">'}<div><h1>OpenSign3D</h1><p>Make a sign you can 3D print or laser cut.</p></div></div>
    <h2>What would you like to make?</h2>
    <div class="s-intents">
      <button type="button" class="s-intent" data-intent="name">${icon('name', 28)}<strong>Name sign</strong><span>A name or word for a room, desk or door.</span></button>
      <button type="button" class="s-intent" data-intent="led">${icon('bulb', 28)}<strong>Light-up sign</strong><span>Hollow letters with LED strip inside.</span></button>
      <button type="button" class="s-intent" data-intent="laser">${icon('laser', 28)}<strong>Laser-cut letters</strong><span>Flat letters for a laser or CNC.</span></button>
      <button type="button" class="s-intent" data-intent="template">${icon('grid', 28)}<strong>Pick a ready-made design</strong><span>Six starter signs you can change.</span></button>
    </div>
    <div class="s-welcome-foot">
      <button type="button" class="s-link" data-intent="resume" ${hasDraft ? '' : 'hidden'}>${icon('folder', 16)} Continue my last sign</button>
      <button type="button" class="s-link" data-intent="open">${icon('folder', 16)} Open a saved project</button>
      <a class="s-link s-classic" href="?ui=classic">Use the classic layout</a>
    </div>`);
  card.prepend(intro);
  for (const id of ['startFresh', 'resumeDraft', 'downloadDraft']) $(id).classList.add('s-hide');
  qs('#safeLaunch .safe-card > h1')?.classList.add('s-hide');
  qs('#safeLaunch .safe-card > img')?.classList.add('s-hide');
  qs('#safeLaunch .safe-card > p')?.classList.add('s-hide');

  /* ---------- 2. Top bar ---------- */
  const actions = qs('.topbar-actions');
  qs('.tagline')?.classList.add('s-hide');
  $('themeSelect').classList.add('s-pro');
  qs('.mode-toggle').classList.add('s-hide');
  const iconBtn = (id, name, label) => { const b = $(id); b.innerHTML = icon(name, 18) + `<span class="s-btn-label">${label}</span>`; b.classList.add('s-iconbtn'); b.setAttribute('aria-label', label); };
  iconBtn('undoProject', 'undo', 'Undo'); iconBtn('redoProject', 'redo', 'Redo'); iconBtn('saveProject', 'save', 'Save');
  $('openProject').classList.add('s-standard');
  $('helpBtn').innerHTML = icon('help', 18) + '<span class="s-btn-label">Help</span>'; $('helpBtn').classList.add('s-iconbtn');
  $('quickExport').innerHTML = icon('download', 18) + ' Export';
  const levels = el('div', { class: 's-levels', role: 'radiogroup', 'aria-label': 'How many controls to show' }, `
    <button type="button" role="radio" data-level="simple">Simple</button>
    <button type="button" role="radio" data-level="standard">Standard</button>
    <button type="button" role="radio" data-level="pro">Pro</button>`);
  actions.insertBefore(levels, $('helpBtn'));

  /* ---------- 3. Four steps in the side panel ---------- */
  const panel = $('designPanel');
  qs('.studio-nav', panel).classList.add('s-hide');
  const STEPS = [['words', 'Words', 'type'], ['look', 'Look', 'palette'], ['size', 'Size', 'ruler'], ['make', 'Make', 'box'], ['more', 'More tools', 'tools']];
  const stepper = el('nav', { class: 's-stepper', 'aria-label': 'Sign steps', role: 'tablist' });
  STEPS.forEach(([k, label, ic], i) => stepper.append(el('button', { type: 'button', role: 'tab', 'data-step': k, class: k === 'more' ? 's-pro' : '' }, `<span class="s-num">${k === 'more' ? icon(ic, 16) : i + 1}</span><span>${label}</span>`)));
  const pages = {};
  for (const [k] of STEPS) pages[k] = el('section', { class: 's-page', 'data-page': k, role: 'tabpanel' });
  const head = (title, sub) => el('div', { class: 's-page-head' }, `<h2>${title}</h2><p>${sub}</p>`);
  const tag = (node, lvl) => { if (node) node.classList.add('s-' + lvl); return node; };
  const relabel = (node, text) => { const span = node && qs(':scope > span', node); if (span) { const out = qs('output', span); span.textContent = text + ' '; if (out) span.append(out); } return node; };

  // Words
  const step1 = $('textInput').closest('.card');
  pages.words.append(head('What should it say?', 'Type your words, then pick a lettering style.'));
  pages.words.append(relabel($('textInput').closest('label'), 'Your words'));
  const FONTS = [['lib:Poppins-Bold.ttf', 'Poppins', 'Clean'], ['lib:Anton-Regular.ttf', 'Anton', 'Tall'], ['lib:Bungee-Regular.ttf', 'Bungee', 'Signage'],
    ['lib:LilitaOne-Regular.ttf', 'LilitaOne', 'Rounded'], ['lib:AlfaSlabOne-Regular.ttf', 'AlfaSlabOne', 'Slab'], ['lib:Pacifico-Regular.ttf', 'Pacifico', 'Script']];
  document.head.append(el('style', {}, FONTS.map(([v, fam]) => `@font-face{font-family:"s-${fam}";src:url("fonts/${v.slice(4)}");font-display:swap}`).join('')));
  pages.words.append(el('p', { class: 's-label' }, 'Lettering style'));
  const fontGrid = el('div', { class: 's-fonts', role: 'radiogroup', 'aria-label': 'Lettering style' });
  for (const [v, fam, label] of FONTS) fontGrid.append(el('button', { type: 'button', role: 'radio', 'data-font': v, 'aria-checked': 'false' }, `<span class="s-font-sample" style="font-family:'s-${fam}'">Aa</span><span>${label}</span>`));
  fontGrid.addEventListener('click', e => {
    const b = e.target.closest('[data-font]'); if (!b) return;
    const sel = $('fontSelect');
    if (![...sel.options].some(o => o.value === b.dataset.font)) sel.append(new Option(b.textContent, b.dataset.font));
    sel.value = b.dataset.font; fire(sel, 'change');
    for (const x of fontGrid.children) x.setAttribute('aria-checked', String(x === b));
  });
  pages.words.append(fontGrid);
  pages.words.append(tag(relabel($('fontSelect').closest('label'), 'All fonts'), 'standard'));
  pages.words.append(tag(qs('.font-specimen', step1), 'standard'));
  const tplBtn = $('browseTemplates'); tplBtn.innerHTML = `${icon('grid', 18)} Or start from a ready-made design <span aria-hidden="true">→</span>`;
  pages.words.append(tplBtn);
  pages.words.append(tag(qs('.text-layout-controls', step1), 'standard'));
  pages.words.append(tag(qs('details.arc-controls', step1), 'standard'));
  pages.words.append(tag(qs('.font-library', step1), 'standard'));
  const drop = $('dropzone'); qs('p', drop).innerHTML = '<strong>Use your own logo or artwork</strong> — drop a file or click';
  pages.words.append(tag(drop, 'standard'));
  pages.words.append(tag(qs('details.print-check', step1), 'pro'));
  pages.words.append(tag($('sourceLabel'), 'pro'));
  tag(qs('.font-actions', step1), 'pro');

  // Look
  const colors = $('colorsCard');
  pages.look.append(head('How should it look?', 'Pick a style and the colours of your filament.'));
  const styles = el('div', { class: 's-choice-row', role: 'radiogroup', 'aria-label': 'Sign style' }, `
    <button type="button" role="radio" data-style="lit" aria-checked="true">${icon('bulb', 22)}<strong>Lights up</strong><span>Glowing front, LED inside</span></button>
    <button type="button" role="radio" data-style="plain" aria-checked="false">${icon('type', 22)}<strong>Plain colour</strong><span>No lights needed</span></button>`);
  pages.look.append(styles);
  const grid = qs('.color-grid', colors);
  const names = ['Sides', 'Back', 'Front'];
  [...grid.children].forEach((f, i) => { const s = qs(':scope > span', f); if (s) s.textContent = names[i]; });
  pages.look.append(el('p', { class: 's-label' }, 'Filament colours'));
  pages.look.append(grid);
  const ledField = $('ledColor').closest('.field'); qs(':scope > span', ledField).textContent = 'Light colour';
  pages.look.append(ledField);
  pages.look.append(tag(relabel($('ledRange').closest('label'), 'Glow strength'), 'standard'));
  pages.look.append(tag(relabel($('explodeRange').closest('label'), 'Pull parts apart (preview)'), 'standard'));
  pages.look.append(tag($('partChecks'), 'pro'));
  pages.look.append(tag(qs('.check-row', colors), 'pro'));

  // Size
  const sizeCard = $('sizeCard');
  pages.size.append(head('How big?', 'Choose your printer so we can check everything fits.'));
  const printerField = el('label', { class: 'field s-printer' }, `<span>Your printer</span><select id="sPrinter">${PRINTERS.map(([n, x, y, z]) => `<option value="${x},${y},${z}">${n}${x ? ` — ${x} × ${y} mm bed` : ''}</option>`).join('')}</select>`);
  pages.size.append(printerField);
  pages.size.append(el('p', { class: 's-label' }, 'Sign size'));
  pages.size.append(qs('.preset-row', sizeCard));
  pages.size.append(relabel($('heightRange').closest('label'), 'Letter height'));
  pages.size.append(tag(relabel($('widthRange').closest('label'), 'Sign width'), 'standard'));
  pages.size.append(tag($('widthReset'), 'standard'));
  pages.size.append(tag(relabel($('depthRange').closest('label'), 'Depth (front to back)'), 'standard'));
  const bedInputs = qs('#exportCard details.print-check .sheet-inputs');
  pages.size.append(tag(bedInputs, 'custom'));

  // Make
  const exp = $('exportCard');
  pages.make.append(head('How will you make it?', 'We prepare the right file for your machine.'));
  const target = qs('.target-selector', $('targetCard'));
  const tb = [...target.children];
  tb[0].innerHTML = `${icon('printer', 22)}<strong>3D printer</strong><span>One 3MF file, colours included</span>`;
  tb[1].innerHTML = `${icon('laser', 22)}<strong>Laser or CNC</strong><span>SVG / DXF cut outlines</span>`;
  tb[2].innerHTML = `${icon('box', 22)}<strong>Both (hybrid)</strong><span>Printed sides, cut fronts</span>`; tb[2].classList.add('s-pro');
  target.classList.add('s-choice-row');
  pages.make.append(target);
  pages.make.append(tag($('exportFormat').closest('label'), 'standard'));
  pages.make.append($('formatWarning'));
  pages.make.append($('exportPreview'));
  const fit = $('printCheck'); fit.classList.add('s-hide');
  pages.make.append($('exportBtn'));
  pages.make.append(tag(qs('.per-part', exp), 'pro'));
  pages.make.append($('bomBox'));
  pages.make.append(tag($('sheetCard'), 'pro'));
  tag($('targetBanner'), 'hide');

  // More tools (Pro only)
  pages.more.append(head('More tools', 'Shapes, per-letter layers, slicing preview and fabrication tolerances.'));
  for (const id of ['objectsCard', 'layersCard', 'sliceCard']) pages.more.append($(id));
  const fab = qs('.card.expert-only', panel); if (fab) pages.more.append(fab);

  // hide emptied original cards, then mount the new UI
  [...panel.querySelectorAll(':scope > .card')].forEach(c => c.classList.add('s-hide'));
  const footer = el('div', { class: 's-page-foot' }, `<button type="button" class="btn" id="sBack">Back</button><button type="button" class="btn accent" id="sNext">Next</button>`);
  panel.append(stepper, ...Object.values(pages), footer);

  let current = 'words';
  const visited = new Set(['words']);
  const order = () => STEPS.map(s => s[0]).filter(k => k !== 'more' || document.body.dataset.level === 'pro');
  function show(k) {
    current = k; visited.add(k);
    for (const [key, page] of Object.entries(pages)) page.hidden = key !== k;
    for (const b of stepper.children) { b.setAttribute('aria-selected', String(b.dataset.step === k)); b.classList.toggle('done', visited.has(b.dataset.step) && b.dataset.step !== k); }
    const o = order(), i = o.indexOf(k);
    $('sBack').disabled = i <= 0;
    const nb = $('sNext');
    if (i >= o.length - 1 || k === 'make') { nb.hidden = true; } else { nb.hidden = false; nb.innerHTML = `Next: ${STEPS.find(s => s[0] === o[i + 1])[1]} ${icon('arrow', 16)}`; }
    panel.scrollTop = 0;
  }
  stepper.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) show(b.dataset.step); });
  $('sBack').addEventListener('click', () => { const o = order(); show(o[Math.max(0, o.indexOf(current) - 1)]); });
  $('sNext').addEventListener('click', () => { const o = order(); show(o[Math.min(o.length - 1, o.indexOf(current) + 1)]); });
  show('words');

  /* ---------- 4. Canvas: one floating toolbar + a live status chip ---------- */
  const stage = qs('main.stage');
  qs('.stage-toolbar').classList.add('s-hide');
  qs('.workplane-toolbar').classList.add('s-hide');
  $('guideCard').classList.add('s-hide');
  const pill = el('div', { class: 's-pill', role: 'toolbar', 'aria-label': 'View and edit tools' });
  const worktools = qs('.workplane-toolbar .worktools');
  [...worktools.children].forEach(b => { const t = b.getAttribute('title') || ''; const label = /Select and move/.test(t) ? 'Move' : /Resize/.test(t) ? 'Resize' : /Rotate/.test(t) ? 'Rotate' : 'Orbit'; b.insertAdjacentHTML('beforeend', `<span class="s-pill-label">${label}</span>`); if (label !== 'Move' && label !== 'Orbit') b.classList.add('s-standard'); pill.append(b); });
  pill.append(el('span', { class: 's-sep' }));
  const viewBtn = (sel, ic, label) => { const b = qs(sel); b.innerHTML = icon(ic, 18) + `<span class="s-pill-label">${label}</span>`; b.classList.add('tool-btn'); pill.append(b); };
  viewBtn('#fitView', 'fit', 'Fit'); viewBtn('[data-pov="front"]', 'front', 'Front'); viewBtn('[data-pov="iso"]', 'angle', 'Angle');
  const objBtn = $('quickObjects'); objBtn.classList.add('s-pro', 'tool-btn'); objBtn.innerHTML = icon('box', 18) + '<span class="s-pill-label">Shapes</span>'; pill.append(objBtn);
  stage.append(pill);
  const chip = el('div', { class: 's-status', role: 'status', 'aria-live': 'polite' });
  stage.append(chip);
  $('workplaneTip').closest('.stage-hint').classList.add('s-hide');

  function printerName() { const s = $('sPrinter'); return s.options[s.selectedIndex].text.split(' — ')[0]; }
  function updateChip() {
    const laser = qs('[data-target="laser"]').classList.contains('active');
    const txt = fit.textContent || '';
    const fil = ($('bomFilament').textContent || '').trim();
    const size = ($('bomSize').textContent || '').trim();
    if (laser) { chip.className = 's-status ok'; chip.innerHTML = `${icon('check', 16)} Cut outlines ready · ${size}`; return; }
    if (!txt) { chip.className = 's-status'; chip.textContent = 'Checking your sign…'; return; }
    const m = txt.match(/(\d+) individual parts exceed/);
    if (m) {
      chip.className = 's-status warn';
      chip.innerHTML = `${icon('warn', 16)} <span>${m[1]} parts are too big for your ${printerName()}</span><button type="button" id="sShrink">Shrink to fit</button>`;
      $('sShrink').onclick = shrinkToFit;
    } else {
      chip.className = 's-status ok';
      chip.innerHTML = `${icon('check', 16)} <span>Fits your ${printerName()} · ${size || ''}${fil && fil !== '–' ? ` · about ${fil} filament` : ''}</span>`;
    }
  }
  async function shrinkToFit() {
    const r = $('heightRange');
    for (let i = 0; i < 40 && /exceed/.test(fit.textContent); i++) { r.value = Number(r.value) - 10; fire(r); await wait(350); }
  }
  new MutationObserver(updateChip).observe(fit, { childList: true, characterData: true, subtree: true });
  new MutationObserver(updateChip).observe($('bomBox'), { childList: true, characterData: true, subtree: true });
  $('sPrinter').addEventListener('change', e => {
    const [x, y, z] = e.target.value.split(',').map(Number);
    document.body.classList.toggle('s-custom-printer', !x);
    if (x) for (const [id, v] of [['bedX', x], ['bedY', y], ['bedZ', z]]) { $(id).value = v; fire($(id)); }
    updateChip();
  });

  /* ---------- 5. Levels ---------- */
  function setLevel(l) {
    document.body.dataset.level = l; try { localStorage.setItem(LEVEL_KEY, l); } catch {}
    for (const b of levels.children) b.setAttribute('aria-checked', String(b.dataset.level === l));
    const ex = $('expertToggle'); if (ex.checked !== (l === 'pro')) { ex.checked = l === 'pro'; fire(ex, 'change'); }
    if (l !== 'pro' && current === 'more') show('make'); else show(current);
  }
  levels.addEventListener('click', e => { const b = e.target.closest('[data-level]'); if (b) setLevel(b.dataset.level); });

  /* ---------- 6. Styles (Lights up / Plain colour) ---------- */
  styles.addEventListener('click', e => {
    const b = e.target.closest('[data-style]'); if (!b) return;
    for (const x of styles.children) x.setAttribute('aria-checked', String(x === b));
    const r = $('ledRange'); r.value = b.dataset.style === 'lit' ? 0.7 : 0; fire(r);
    ledField.hidden = b.dataset.style !== 'lit';
  });

  /* ---------- 7. Start from an intent ---------- */
  async function ready() { for (let i = 0; i < 300 && $('saveProject').disabled; i++) await wait(100); await wait(300); }
  async function begin(intent) {
    if (intent === 'open') { $('startFresh').click(); await ready(); $('helpClose').click(); $('openProject').click(); return; }
    (intent === 'resume' ? $('resumeDraft') : $('startFresh')).click();
    await ready();
    if (!$('helpOverlay').hidden) $('helpClose').click();
    setLevel(document.body.dataset.level);
    if (intent === 'name') { const t = $('textInput'); t.value = 'NAME'; fire(t); show('words'); qs('[data-height="80"]').click(); qs('[data-style="plain"]').click(); const d = $('depthRange'); d.value = 15; fire(d); }
    if (intent === 'laser') { qs('[data-target="laser"]').click(); show('make'); }
    if (intent === 'template') $('browseTemplates').click();
    fire($('sPrinter'), 'change');
    await wait(900); $('fitView').click(); updateChip();
    if (intent === 'name') { $('textInput').focus(); $('textInput').select(); }
  }
  intro.addEventListener('click', e => { const b = e.target.closest('[data-intent]'); if (b) begin(b.dataset.intent); });
  window.__simpleShell = { show, setLevel, begin, updateChip };
}
