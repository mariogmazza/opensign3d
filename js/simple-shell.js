import { mountOversize } from './oversize-ui.js';
// OpenSign3D "Simple start" shell.
// Rearranges the existing editor (same element ids, so app.js keeps working) into:
// an intent-first welcome -> 4 steps (Words, Look, Size, Make) -> levels Simple / Standard / Pro.
// Open the page with ?ui=classic to get the original layout (the browser smoke test does this).
import { LIGHTING, LIGHTING_MODES, suggestLighting, fitCheck, lightChecks } from './lighting.js';
import { createTour } from './tour.js';
import { hasDeepLink } from './deep-link.js';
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
  xray: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" stroke-dasharray="2 2"/>',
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
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  sidePanel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="m15 10-2 2 2 2"/>',
  sidePanelOpen: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="m13 10 2 2-2 2"/>',
  sheet: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/><path d="m10 17 2 1.5 2-1.5"/>',
  sheetOpen: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/><path d="m10 18.5 2-1.5 2 1.5"/>',
  more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
  link: '<rect x="2" y="9" width="7" height="6" rx="1.5"/><rect x="15" y="9" width="7" height="6" rx="1.5"/><path d="M9 12h6"/>',
  tour: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>'
};
/* Small side-view pictures of a letter on a wall, one per LED choice:
   wall on the left, back plate, the letter's walls (top and bottom), front
   cover on the right. Yellow marks where the light comes out. */
const GLOW = '#f5b82e';
function lightPicture(mode) {
  const part = (d, lit, extra = '') => `<path d="${d}" fill="${lit ? GLOW : 'var(--s-part, #6b7686)'}" ${extra}/>`;
  const rays = (pts) => pts.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${GLOW}" stroke-width="1.6" stroke-linecap="round"/>`).join('');
  const wall = '<rect x="2" y="3" width="5" height="42" rx="1" fill="var(--s-wallpic, #c9ced6)"/>';
  const led = (x, y) => `<rect x="${x}" y="${y}" width="3.5" height="5" rx="1" fill="${GLOW}" stroke="#7a5a00" stroke-width=".6"/>`;
  let g = '';
  if (mode === 'front') g = part('M11 9h3v30h-3z') + part('M11 9h40v3H11zM11 36h40v3H11z') + part('M50 9h3v30h-3z', true) + led(14, 21.5) + rays([[57, 16, 66, 13], [57, 24, 67, 24], [57, 32, 66, 35]]);
  if (mode === 'halo') g = part('M18 9h1.6v30H18z', false, 'opacity=".45"') + part('M18 9h35v3H18zM18 36h35v3H18z') + part('M50 9h3v30h-3z') + led(46.5, 21.5) + '<rect x="7" y="6" width="9" height="36" fill="' + GLOW + '" opacity=".45"/>' + rays([[16, 14, 9, 8], [16, 24, 9, 24], [16, 34, 9, 40]]);
  if (mode === 'sides') g = part('M11 9h3v30h-3z') + part('M11 9h40v3H11zM11 36h40v3H11z', true) + part('M50 9h3v30h-3z') + led(14, 21.5) + rays([[22, 6, 20, 1], [34, 6, 34, 1], [46, 6, 48, 1], [22, 42, 20, 47], [34, 42, 34, 47], [46, 42, 48, 47]]);
  if (mode === 'all') g = part('M11 9h3v30h-3z') + part('M11 9h40v3H11zM11 36h40v3H11z', true) + part('M50 9h3v30h-3z', true) + led(14, 21.5) + rays([[28, 6, 28, 1], [44, 6, 46, 1], [28, 42, 28, 47], [44, 42, 46, 47], [57, 18, 66, 16], [57, 30, 66, 32]]);
  if (mode === 'neon') g = part('M11 9h3v30h-3z') + part('M11 9h22v3H11zM11 36h22v3H11z') + `<rect x="15" y="17" width="12" height="14" rx="5" fill="${GLOW}"/>` + rays([[36, 17, 44, 13], [37, 24, 46, 24], [36, 31, 44, 35]]);
  if (mode === 'none') g = part('M11 9h3v30h-3z') + part('M14 9h39v30H14z', false, 'opacity=".75"');
  return `<svg class="s-light-pic" viewBox="0 0 70 48" width="70" height="48" aria-hidden="true">${wall}${g}</svg>`;
}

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

  /* ---------- 0. Light / dark mode (remembered, follows the system the first time) ---------- */
  const THEME_KEY = 'opensign3d-ui-theme';
  const themeSel = $('themeSelect');
  const savedTheme = (() => { try { return localStorage.getItem(THEME_KEY); } catch { return null; } })();
  const startTheme = savedTheme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  themeSel.value = startTheme; document.documentElement.dataset.theme = startTheme;
  const themeBtns = [];
  function themeButton(cls) {
    const b = el('button', { type: 'button', class: 's-theme ' + cls });
    b.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));
    themeBtns.push(b); paintThemeButtons(); return b;
  }
  function paintThemeButtons() {
    const light = document.documentElement.dataset.theme === 'light';
    for (const b of themeBtns) { b.innerHTML = icon(light ? 'moon' : 'sun', 18) + `<span class="s-btn-label">${light ? 'Dark mode' : 'Light mode'}</span>`; b.setAttribute('aria-label', light ? 'Switch to dark mode' : 'Switch to light mode'); }
  }
  function setTheme(t) {
    themeSel.value = t; document.documentElement.dataset.theme = t; fire(themeSel, 'change');
    try { localStorage.setItem(THEME_KEY, t); } catch {}
    paintThemeButtons();
  }
  themeSel.addEventListener('change', () => { try { localStorage.setItem(THEME_KEY, themeSel.value); } catch {} paintThemeButtons(); });
  document.body.dataset.level = (() => { try { return localStorage.getItem(LEVEL_KEY); } catch { return null; } })() || 'simple';

  /* ---------- 1. Intent-first welcome (replaces the safety-only launcher) ---------- */
  const card = qs('#safeLaunch .safe-card');
  const hasDraft = () => { try { return !!(localStorage.getItem('opensign3d-text-draft-v1') || localStorage.getItem('opensign3d-text-draft-v1-recovery')); } catch { return false; } };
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
      <button type="button" class="s-link" data-intent="resume" ${hasDraft() ? '' : 'hidden'}>${icon('folder', 16)} Continue my last sign</button>
      <button type="button" class="s-link" data-intent="open">${icon('folder', 16)} Open a saved project</button>
      <a class="s-link s-classic" href="?ui=classic">Use the classic layout</a>
    </div>`);
  card.prepend(intro);
  card.append(themeButton('s-theme-welcome'));
  for (const id of ['startFresh', 'resumeDraft']) $(id).classList.add('s-hide');
  qs('#safeLaunch .safe-card > h1')?.classList.add('s-hide');
  qs('#safeLaunch .safe-card > img')?.classList.add('s-hide');
  qs('#safeLaunch .safe-card > p')?.classList.add('s-hide');

  /* ---------- 2. Top bar ---------- */
  const actions = qs('.topbar-actions');
  qs('.tagline')?.classList.add('s-hide');
  $('themeSelect').classList.add('s-pro');
  qs('.mode-toggle').classList.add('s-hide');
  const iconBtn = (id, name, label) => { const b = $(id); b.innerHTML = icon(name, 18) + `<span class="s-btn-label">${label}</span>`; b.classList.add('s-iconbtn'); b.setAttribute('aria-label', label); };
  iconBtn('undoProject', 'undo', 'Undo'); iconBtn('redoProject', 'redo', 'Redo'); iconBtn('saveProject', 'save', 'Save'); $('saveProject').setAttribute('aria-label', 'Save editable project');
  $('openProject').classList.add('s-standard');
  $('helpBtn').innerHTML = icon('help', 18) + '<span class="s-btn-label">Help</span>'; $('helpBtn').classList.add('s-iconbtn');
  $('quickExport').innerHTML = icon('download', 18) + '<span class="s-btn-label">Export</span>';
  $('quickExport').setAttribute('aria-label', 'Export');
  const levels = el('div', { class: 's-levels', role: 'radiogroup', 'aria-label': 'How many controls to show' }, `
    <button type="button" role="radio" data-level="simple">Simple</button>
    <button type="button" role="radio" data-level="standard">Standard</button>
    <button type="button" role="radio" data-level="pro">Pro</button>`);
  actions.insertBefore(levels, $('helpBtn'));
  actions.insertBefore(themeButton('s-iconbtn btn small'), $('helpBtn'));
  // Phones have no room for Save, Open and Help in the top bar, so they
  // share one menu button there. Each item presses the real button.
  const moreWrap = el('div', { class: 's-more' }, `
    <button type="button" id="sMoreBtn" class="btn small s-iconbtn" aria-haspopup="menu" aria-expanded="false" aria-label="More">${icon('more', 18)}</button>
    <div class="s-more-menu" role="menu" hidden>
      <button type="button" role="menuitem" data-more="saveProject">${icon('save', 16)} Save editable project</button>
      <button type="button" role="menuitem" data-more="openProject">${icon('folder', 16)} Open project</button>
      <button type="button" role="menuitem" data-more="installBtn" hidden>${icon('download', 16)} <span>How to install</span></button>
      <button type="button" role="menuitem" class="s-pro" data-studio-theme="blueprint">CAD Blueprint theme</button>
      <button type="button" role="menuitem" data-more="helpBtn">${icon('help', 16)} Help</button>
      <button type="button" role="menuitem" data-tour>${icon('tour', 16)} Take the tour</button>
      <a role="menuitem" href="?ui=classic">${icon('tools', 16)} Classic layout</a>
    </div>`);
  actions.append(moreWrap);
  const moreBtn = qs('#sMoreBtn', moreWrap), moreMenu = qs('.s-more-menu', moreWrap);
  const closeMore = () => { moreMenu.hidden = true; moreBtn.setAttribute('aria-expanded', 'false'); };
  const menuItems = () => [...moreMenu.querySelectorAll('[role="menuitem"]')].filter(item => item.getClientRects().length && !item.disabled);
  moreBtn.addEventListener('click', e => {
    e.stopPropagation(); const open = moreMenu.hidden;
    moreMenu.hidden = !open; moreBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      qs('[data-more="saveProject"]', moreMenu).disabled = $('saveProject').disabled;
      const install = qs('[data-more="installBtn"]', moreMenu), source = $('installBtn');
      install.hidden = source.hidden; install.disabled = source.disabled;
      qs('span', install).textContent = source.textContent;
      if (e.detail === 0) menuItems()[0]?.focus();
    }
  });
  moreMenu.addEventListener('click', e => {
    if (e.target.closest('[data-tour]')) { closeMore(); startTour(); return; }
    const theme = e.target.closest('[data-studio-theme]');
    if (theme) { closeMore(); $('themeSelect').value = theme.dataset.studioTheme; fire($('themeSelect'), 'change'); moreBtn.focus(); return; }
    const b = e.target.closest('[data-more]'); if (!b) return;
    closeMore(); moreBtn.focus(); $(b.dataset.more).click();
  });
  document.addEventListener('click', e => { if (!moreWrap.contains(e.target)) closeMore(); });
  moreWrap.addEventListener('keydown', e => {
    if (moreMenu.hidden) return;
    if (e.key === 'Escape') { e.stopPropagation(); closeMore(); moreBtn.focus(); return; }
    const items = menuItems(), i = items.indexOf(document.activeElement);
    const target = { ArrowDown: items[(i + 1) % items.length], ArrowUp: items[(i < 0 ? items.length - 1 : i + items.length - 1) % items.length], Home: items[0], End: items.at(-1) }[e.key];
    if (target) { e.preventDefault(); target.focus(); }
  });
  moreWrap.addEventListener('focusout', e => { if (e.relatedTarget && !moreWrap.contains(e.relatedTarget)) closeMore(); });

  /* ---------- 3. Four steps in the side panel ---------- */
  const panel = $('designPanel');
  qs('.studio-nav', panel).classList.add('s-hide');
  const STEPS = [['words', 'Words', 'type'], ['look', 'Look', 'palette'], ['size', 'Size', 'ruler'], ['make', 'Make', 'box'], ['more', 'More tools', 'tools']];
  const stepper = el('nav', { class: 's-stepper', 'aria-label': 'Sign steps', role: 'tablist' });
  STEPS.forEach(([k, label, ic], i) => stepper.append(el('button', { type: 'button', role: 'tab', 'data-step': k, id: 's-tab-' + k, 'aria-controls': 's-page-' + k, class: k === 'more' ? 's-pro' : '' }, `<span class="s-num">${k === 'more' ? icon(ic, 16) : i + 1}</span><span>${label}</span>`)));
  const pages = {};
  for (const [k] of STEPS) pages[k] = el('section', { class: 's-page', 'data-page': k, id: 's-page-' + k, 'aria-labelledby': 's-tab-' + k, role: 'tabpanel' });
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
  // Where the LEDs go (or no LEDs). Each choice changes the printed pieces.
  pages.look.append(el('p', { class: 's-label' }, 'Where should the light go?'));
  const lights = el('div', { class: 's-lights', role: 'radiogroup', 'aria-label': 'Where the LEDs go' });
  for (const k of LIGHTING_MODES) lights.append(el('button', { type: 'button', role: 'radio', 'data-light': k, 'aria-checked': String(k === 'front') },
    `${lightPicture(k)}<strong>${LIGHTING[k].name}</strong><span>${LIGHTING[k].short}</span><em class="s-suggest" hidden>Suits your letters</em>`));
  pages.look.append(lights);
  const lightNote = el('div', { class: 's-light-note', 'aria-live': 'polite' });
  pages.look.append(lightNote);
  const grid = qs('.color-grid', colors);
  const names = ['Sides', 'Back', 'Front'];
  [...grid.children].forEach((f, i) => { const s = qs(':scope > span', f); if (s) s.textContent = names[i]; });
  pages.look.append(el('p', { class: 's-label' }, 'Filament colours'));
  pages.look.append(grid);
  const ledField = $('ledColor').closest('.field'); qs(':scope > span', ledField).textContent = 'Light colour';
  pages.look.append(ledField);
  const glowField = tag(relabel($('ledRange').closest('label'), 'Glow strength'), 'standard');
  pages.look.append(glowField);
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
  const piecesBox = el('div', { class: 's-pieces', hidden: '' });
  pages.make.append(piecesBox);
  const openSizePlan = mountOversize(pages.make, { targets: target, beds: bedInputs, openMake: () => {
    if (!qs('[data-target="printer"]').classList.contains('active')) qs('[data-target="printer"]').click();
    show('make');
  }, markMade: () => markTask('make') });
  pages.make.append($('exportPreview'));
  const fit = $('printCheck'); fit.classList.add('s-hide');
  pages.make.append(tag($('exportBtn'), 'hide'));
  pages.make.append(tag(qs('.per-part', exp), 'pro'));
  pages.make.append($('bomBox'));
  pages.make.append(tag($('sheetCard'), 'pro'));
  tag($('targetBanner'), 'hide');

  // More tools (Pro only)
  pages.more.append(head('More tools', 'Shapes, per-letter layers, slicing preview and fabrication tolerances.'));
  for (const id of ['objectsCard', 'layersCard', 'sliceCard']) pages.more.append($(id));
  const fab = qs('.card.expert-only', panel); if (fab) pages.more.append(fab);

  /* Extra controls for Standard and Pro sit in one folded "More options" group per step */
  const groups = [];
  for (const page of Object.values(pages)) {
    if (page === pages.more) continue;
    const extras = [...page.children].filter(n => (n.classList.contains('s-standard') || n.classList.contains('s-pro')) && n.id !== 'dropzone');
    if (!extras.length) continue;
    const group = el('details', { class: 's-group s-standard' }, '<summary>More options</summary>');
    const body = el('div', { class: 's-group-body' }); group.append(body);
    extras[0].before(group); body.append(...extras);
    groups.push(group);
  }
  function refreshGroups() {
    for (const g of groups) g.hidden = ![...g.lastElementChild.children].some(n => getComputedStyle(n).display !== 'none');
  }

  // hide emptied original cards, then mount the new UI
  [...panel.querySelectorAll(':scope > .card')].forEach(c => c.classList.add('s-hide'));
  const footer = el('div', { class: 's-page-foot' }, `<button type="button" class="btn s-foot-icon" id="sUndo" aria-label="Undo" title="Undo">${icon('undo', 18)}</button><button type="button" class="btn" id="sBack">Back</button><button type="button" class="btn accent" id="sNext">Next</button><button type="button" class="btn accent" id="sDownload" hidden>${icon('download', 18)} Download file</button>`);
  panel.append(stepper, ...Object.values(pages), footer);

  /* On phones the top bar has no room, so the Simple / Standard / Pro switch moves
     into the bottom sheet, above the steps. It moves back on wider screens. */
  const levelSlot = el('div', { class: 's-levels-slot' });
  panel.insertBefore(levelSlot, stepper);
  const startBar = el('div', { class: 's-start', 'aria-live': 'polite', hidden: '' });
  panel.insertBefore(startBar, stepper);
  const phoneQuery = matchMedia('(max-width: 760px)');
  // where the steps sit in a bottom panel: phones, and tablets held upright
  const sheetQuery = matchMedia('(max-width: 760px), (max-width: 1100px) and (orientation: portrait)');
  sheetQuery.addEventListener('change', () => { if (!sheetQuery.matches) { document.body.classList.remove('s-sheet-folded', 's-sheet-full'); document.body.dataset.sheet = 'half'; } });
  const placeLevels = () => {
    if (phoneQuery.matches) { if (levels.parentElement !== levelSlot) levelSlot.append(levels); }
    else if (levels.parentElement !== actions) actions.insertBefore(levels, actions.querySelector('.s-theme') || $('helpBtn'));
  };
  placeLevels();
  phoneQuery.addEventListener('change', placeLevels);

  /* Plain-language hints, and big - / + buttons beside every number box */
  const HINTS = {
    heightRange: 'How tall each letter is, in mm.',
    widthRange: 'Total width of the sign. Changing it stretches the letters.',
    depthRange: 'How far the letters stand out from the wall.',
    ledRange: 'Only changes the preview, not the printed sign.',
    explodeRange: 'Spreads the parts apart so you can see each one.'
  };
  for (const [id, hint] of Object.entries(HINTS)) {
    const label = $(id) && $(id).closest('label');
    if (label && !qs('.s-hint', label)) qs(':scope > span', label)?.after(el('small', { class: 's-hint' }, hint));
  }
  for (const box of panel.querySelectorAll('.s-page .range-num')) {
    const num = qs('input[type=number]', box), range = qs('input[type=range]', box);
    if (!num || qs('.s-step', box)) continue;
    const step = Number(range?.step || num.step) || 1;
    const nudge = dir => {
      const min = num.min === '' ? -Infinity : Number(num.min), max = num.max === '' ? Infinity : Number(num.max);
      num.value = Math.min(max, Math.max(min, Math.round((Number(num.value) + dir * step) / step) * step)); fire(num, 'change');
    };
    const minus = el('button', { type: 'button', class: 's-step', 'aria-label': 'Less' }, icon('minus', 16));
    const plus = el('button', { type: 'button', class: 's-step', 'aria-label': 'More' }, icon('plus', 16));
    minus.addEventListener('click', e => { e.preventDefault(); nudge(-1); });
    plus.addEventListener('click', e => { e.preventDefault(); nudge(1); });
    num.before(minus); num.after(plus);
  }


  /* Getting started: the four steps tick themselves when you really do
     them (type your words, pick a look, check the size, download a file). */
  const START_KEY = 'opensign3d-getting-started';
  const TASKS = ['words', 'look', 'size', 'make'];
  const started = (() => { try { return JSON.parse(localStorage.getItem(START_KEY)) || {}; } catch { return {}; } })();
  const saveStarted = () => { try { localStorage.setItem(START_KEY, JSON.stringify(started)); } catch {} };
  function paintTicks() {
    for (const b of stepper.children) {
      const k = b.dataset.step, done = !!started[k];
      b.classList.toggle('done', done && b.getAttribute('aria-selected') !== 'true');
      b.classList.toggle('ticked', done);
      const num = qs('.s-num', b);
      if (num && TASKS.includes(k)) num.innerHTML = done ? icon('check', 14) : String(TASKS.indexOf(k) + 1);
    }
  }
  let current = 'words';
  const visited = new Set(['words']);
  const order = () => STEPS.map(s => s[0]).filter(k => k !== 'more' || document.body.dataset.level === 'pro');
  function show(k) {
    if (document.body.classList.contains('s-panel-hidden')) setPanelHidden(false);
    if (document.body.classList.contains('s-sheet-folded')) setSheetFolded(false);
    current = k; visited.add(k);
    for (const [key, page] of Object.entries(pages)) page.hidden = key !== k;
    for (const b of stepper.children) {
      const active = b.dataset.step === k;
      b.setAttribute('aria-selected', String(active));
      b.tabIndex = active ? 0 : -1;
    }
    paintTicks();
    const o = order(), i = o.indexOf(k);
    $('sBack').disabled = i <= 0;
    const nb = $('sNext');
    $('sDownload').hidden = k !== 'make';
    if (i >= o.length - 1 || k === 'make') { nb.hidden = true; } else { nb.hidden = false; nb.innerHTML = `Next: ${STEPS.find(s => s[0] === o[i + 1])[1]} ${icon('arrow', 16)}`; }
    panel.scrollTop = 0;
  }
  stepper.addEventListener('click', e => { const b = e.target.closest('[data-step]'); if (b) show(b.dataset.step); });
  stepper.addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const o=order(), i=o.indexOf(current);
    const next=e.key==='Home'?0:e.key==='End'?o.length-1:(i+(e.key==='ArrowRight'?1:o.length-1))%o.length;
    e.preventDefault(); show(o[next]); $('s-tab-'+o[next]).focus();
  });
  $('sBack').addEventListener('click', () => { const o = order(); show(o[Math.max(0, o.indexOf(current) - 1)]); });
  $('sUndo').addEventListener('click', () => $('undoProject').click());
  new MutationObserver(() => { $('sUndo').disabled = $('undoProject').disabled; }).observe($('undoProject'), { attributes: true, attributeFilter: ['disabled'] });
  $('sUndo').disabled = true;
  $('sDownload').addEventListener('click', () => $('exportBtn').click());
  const syncDownload = () => { const t = $('exportBtn').textContent, f = (t.match(/\b(3MF|STL|OBJ|SVG|DXF|STEP|ZIP)\b/) || [])[1]; $('sDownload').innerHTML = `${icon('download', 18)} ${/per colour/.test(t) ? 'Download STL files' : `Download ${f || 'file'}`}`; };
  new MutationObserver(syncDownload).observe($('exportBtn'), { childList: true, characterData: true, subtree: true }); syncDownload();
  $('sNext').addEventListener('click', () => { const o = order(); show(o[Math.min(o.length - 1, o.indexOf(current) + 1)]); });
  show('words');
  refreshGroups();

  /* ---------- 4. Canvas: one floating toolbar + a live status chip ---------- */
  const stage = qs('main.stage');
  qs('.stage-toolbar').classList.add('s-hide');
  qs('.workplane-toolbar').classList.add('s-hide');
  $('guideCard').classList.add('s-hide');
  let showDims = (() => { try { return localStorage.getItem('opensign3d-ui-sizes') !== 'off'; } catch { return true; } })();
  const pill = el('div', { class: 's-pill', role: 'toolbar', 'aria-label': 'View and edit tools' });
  const worktools = qs('.workplane-toolbar .worktools');
  [...worktools.children].forEach(b => { const t = b.getAttribute('title') || ''; const label = /Select and move/.test(t) ? 'Move' : /Resize/.test(t) ? 'Resize' : /Rotate/.test(t) ? 'Rotate' : 'Orbit'; b.insertAdjacentHTML('beforeend', `<span class="s-pill-label">${label}</span>`); if (label !== 'Move' && label !== 'Orbit') b.classList.add('s-standard'); pill.append(b); });
  pill.append(el('span', { class: 's-sep' }));
  const viewBtn = (sel, ic, label) => { const b = qs(sel); b.innerHTML = icon(ic, 18) + `<span class="s-pill-label">${label}</span>`; b.classList.add('tool-btn'); pill.append(b); };
  viewBtn('#fitView', 'fit', 'Fit'); viewBtn('[data-pov="front"]', 'front', 'Front'); viewBtn('[data-pov="iso"]', 'angle', 'Angle');
  const sizesBtn = el('button', { type: 'button', class: 'tool-btn', 'aria-pressed': String(showDims), title: 'Show sizes on the model' }, icon('ruler', 18) + '<span class="s-pill-label">Sizes</span>');
  sizesBtn.addEventListener('click', () => {
    showDims = !showDims; sizesBtn.setAttribute('aria-pressed', String(showDims));
    viewport.toggleAttribute('data-dims', showDims); try { localStorage.setItem('opensign3d-ui-sizes', showDims ? 'on' : 'off'); } catch {}
    if (!showDims) dims.innerHTML = '';
  });
  pill.append(sizesBtn);
  // See-through: makes the whole sign glassy so the inside of the letters shows (view only).
  const xrayBtn = el('button', { type: 'button', class: 'tool-btn', id: 'sXray', 'aria-pressed': 'false', title: 'See through the sign (view only, never exported)' }, icon('xray', 18) + '<span class="s-pill-label">See-through</span>');
  xrayBtn.addEventListener('click', () => {
    const on = xrayBtn.getAttribute('aria-pressed') !== 'true';
    xrayBtn.setAttribute('aria-pressed', String(on));
    window.dispatchEvent(new CustomEvent('os3d:xray', { detail: { on } }));
  });
  pill.append(xrayBtn);
  const objBtn = $('quickObjects'); objBtn.classList.add('s-pro', 'tool-btn'); objBtn.innerHTML = icon('box', 18) + '<span class="s-pill-label">Shapes</span>'; pill.append(objBtn);
  stage.append(pill);
  const chip = el('div', { class: 's-status', role: 'status', 'aria-live': 'polite' });
  stage.append(chip);
  // Hide or bring back the steps panel, so the 3D view can use the whole
  // window. On phones it hides the bottom panel instead of the side one.
  const panelBtn = el('button', { type: 'button', id: 'sPanelBtn', class: 's-panel-btn', 'aria-controls': 'designPanel' });
  stage.append(panelBtn);
  function refitView() { $('viewport').dispatchEvent(new CustomEvent('os3d:refit')); }
  const refit = refitView;
  function setPanelHidden(hide, refit = true) {
    document.body.classList.toggle('s-panel-hidden', hide);
    panelBtn.setAttribute('aria-expanded', String(!hide));
    const label = hide ? 'Show panel' : 'Hide panel';
    panelBtn.setAttribute('aria-label', label); panelBtn.title = hide ? 'Show the steps panel' : 'Hide the steps panel to see the sign bigger';
    panelBtn.innerHTML = `<span class="s-side-ico">${icon(hide ? 'sidePanelOpen' : 'sidePanel', 18)}</span><span class="s-sheet-ico">${icon(hide ? 'sheetOpen' : 'sheet', 18)}</span><span class="s-panel-label">${label}</span>`;
    if (refit) requestAnimationFrame(() => requestAnimationFrame(refitView));
  }
  panelBtn.addEventListener('click', () => setPanelHidden(!document.body.classList.contains('s-panel-hidden')));

  /* When the 3D view gets small (iPad portrait, phone, small laptop window),
     the floating tools shrink: view buttons lose their words, the status
     line gets short (tap it for the long one), and the panel button is
     just its icon. Fit runs again when the space changes a lot. */
  let compact = null, lastArea = 0;
  const viewObs = new ResizeObserver(() => {
    const v = $('viewport'), w = v.clientWidth, h = v.clientHeight; if (!w || !h) return;
    const c = w < 720 || h < 700;
    if (c !== compact) { compact = c; stage.toggleAttribute('data-compact', c); }
    const area = w * h;
    if (lastArea && Math.abs(area - lastArea) / lastArea > 0.25 && !$('saveProject').disabled) requestAnimationFrame(refit);
    lastArea = area;
  });
  viewObs.observe($('viewport'));
  chip.addEventListener('click', e => { if (e.target.closest('button')) return; chip.toggleAttribute('data-open'); });
  for (const b of pill.querySelectorAll('.tool-btn')) { const l = qs('.s-pill-label', b)?.textContent; if (l && !b.getAttribute('aria-label')) b.setAttribute('aria-label', l); }

  /* While you turn or move the sign, the floating tools fade so they do not
     cover it. On phones the bottom panel also folds down to its steps and
     Next button once you finish turning; tap the handle or a step to open it. */
  const canvas = $('viewport');
  let downAt = null, moved = false;
  canvas.addEventListener('pointerdown', e => { if (e.target.closest('.s-pill,.s-status,.s-panel-btn')) return; downAt = [e.clientX, e.clientY]; moved = false; });
  window.addEventListener('pointermove', e => {
    if (!downAt || moved) return;
    if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) { moved = true; stage.setAttribute('data-busy', ''); }
  });
  window.addEventListener('pointerup', () => {
    if (!downAt) return; downAt = null;
    if (!moved) return;
    setTimeout(() => stage.removeAttribute('data-busy'), 500);
    if (sheetQuery.matches && !document.body.classList.contains('s-panel-hidden')) setSheetFolded(true);
  });
  /* The bottom panel snaps to three heights: just the steps and Next
     ("peek"), half, and nearly full. Drag the handle (or flick it), tap it
     to go between peek and half, or use the arrow keys on it. */
  const sheetHandle = el('button', { type: 'button', class: 's-sheet-handle', 'aria-label': 'Steps panel: half open. Drag, tap or use the arrow keys to change its height' }, '<span></span>');
  panel.prepend(sheetHandle);
  const SIZES = ['peek', 'half', 'full'];
  const sheetSize = () => document.body.classList.contains('s-sheet-folded') ? 'peek' : document.body.classList.contains('s-sheet-full') ? 'full' : 'half';
  function applySheetSize(size) {
    document.body.classList.toggle('s-sheet-folded', size === 'peek');
    document.body.classList.toggle('s-sheet-full', size === 'full');
    sheetHandle.setAttribute('aria-label', `Steps panel: ${size === 'peek' ? 'folded down' : size === 'full' ? 'fully open' : 'half open'}. Drag, tap or use the arrow keys to change its height`);
    sheetHandle.setAttribute('aria-expanded', String(size !== 'peek'));
    document.body.dataset.sheet = size;
  }
  function setSheetSize(size) {
    if (!SIZES.includes(size) || (sheetSize() === size && document.body.dataset.sheet === size)) return;
    applySheetSize(size);
  }
  function setSheetFolded(fold) {
    if (fold) setSheetSize('peek'); else if (sheetSize() === 'peek') setSheetSize('half');
  }
  let drag = null, dragged = false;
  const layoutH = () => panel.parentElement.getBoundingClientRect().height;
  // The heights each size has right now, in px.
  function sheetHeights() {
    const L = layoutH(), tablet = !phoneQuery.matches;
    const peek = sheetHandle.offsetHeight + stepper.offsetHeight + footer.offsetHeight + 2;
    return { peek, half: L * (tablet ? 0.42 : 0.48), full: L * 0.86 };
  }
  sheetHandle.addEventListener('pointerdown', e => {
    if (!sheetQuery.matches) return;
    drag = { y: e.clientY, h: panel.getBoundingClientRect().height, t: performance.now(), lastY: e.clientY, lastT: performance.now(), v: 0, from: sheetSize() };
    dragged = false;
    sheetHandle.setPointerCapture(e.pointerId);
  });
  sheetHandle.addEventListener('pointermove', e => {
    if (!drag) return;
    const dy = e.clientY - drag.y;
    if (!dragged && Math.abs(dy) < 6) return;
    if (!dragged) { dragged = true; document.body.classList.add('s-sheet-drag'); document.body.classList.remove('s-sheet-folded', 's-sheet-full'); }
    const { peek, full } = sheetHeights();
    const h = Math.max(peek, Math.min(full, drag.h - dy));
    panel.style.flex = `0 0 ${h}px`; panel.style.maxHeight = h + 'px';
    const now = performance.now(); if (now - drag.lastT > 16) { drag.v = (e.clientY - drag.lastY) / (now - drag.lastT); drag.lastY = e.clientY; drag.lastT = now; }
  });
  const endDrag = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!dragged) return;
    const hNow = panel.getBoundingClientRect().height;
    panel.style.flex = ''; panel.style.maxHeight = '';
    document.body.classList.remove('s-sheet-drag');
    const hs = sheetHeights();
    // a flick carries on in its direction; otherwise snap to the nearest height
    const aim = hNow - d.v * 180;
    let best = 'half', bd = Infinity;
    for (const k of SIZES) { const dd = Math.abs(hs[k] - aim); if (dd < bd) { bd = dd; best = k; } }
    applySheetSize(best);
  };
  sheetHandle.addEventListener('pointerup', endDrag);
  sheetHandle.addEventListener('pointercancel', endDrag);
  sheetHandle.addEventListener('click', e => {
    if (dragged) { dragged = false; e.preventDefault(); return; }
    setSheetSize(sheetSize() === 'peek' ? 'half' : sheetSize() === 'full' ? 'half' : 'peek');
  });
  sheetHandle.addEventListener('keydown', e => {
    const i = SIZES.indexOf(sheetSize());
    if (e.key === 'ArrowUp') { e.preventDefault(); setSheetSize(SIZES[Math.min(2, i + 1)]); }
    if (e.key === 'ArrowDown') { e.preventDefault(); setSheetSize(SIZES[Math.max(0, i - 1)]); }
  });
  document.body.dataset.sheet = 'half';
  stepper.addEventListener('click', () => setSheetFolded(false), true);
  panel.addEventListener('focusin', e => { if (!e.target.closest('.s-sheet-handle,.s-page-foot')) setSheetFolded(false); });
  setPanelHidden(false, false);
  // Tell the 3D view which edges the chip, the view buttons and the size
  // labels cover, so Fit frames the sign in the clear part of the view.
  window.__os3dSafeInsets = () => {
    const v = $('viewport').getBoundingClientRect(); if (!v.width) return null;
    const r = n => (n && n.offsetParent) ? n.getBoundingClientRect() : null;
    const c = r(chip), p = r(pill), pb = r(panelBtn), pad = showDims ? 44 : 16;
    return { top: Math.max(c ? c.bottom - v.top : 0, pb ? pb.bottom - v.top : 0, 0) + pad * .5, bottom: (p ? Math.max(0, v.bottom - p.top) : 0) + pad, left: pad, right: pad };
  };

  /* Live size labels drawn on the 3D view (width, height, depth in mm) */
  const viewport = $('viewport');
  const SVGNS = 'http://www.w3.org/2000/svg';
  const dims = document.createElementNS(SVGNS, 'svg'); dims.setAttribute('class', 's-dims'); dims.setAttribute('aria-hidden', 'true');
  viewport.append(dims);
  if (showDims) viewport.setAttribute('data-dims', '');
  const isLaser = () => qs('[data-target="laser"]').classList.contains('active');
  function drawDims(d) {
    if (!d || !showDims || isLaser() || d.pts.some(p => p[2] > 1 || p[2] < -1)) { dims.innerHTML = ''; return; }
    const P = (x, y, z) => d.pts[x * 4 + y * 2 + z];
    const cx = d.pts.reduce((a, p) => a + p[0], 0) / 8, cy = d.pts.reduce((a, p) => a + p[1], 0) / 8;
    const out = [];
    const seg = (a, b, mm) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 16) return;
      let nx = -dy / len, ny = dx / len;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
      const o = 22, A = [a[0] + nx * o, a[1] + ny * o], B = [b[0] + nx * o, b[1] + ny * o];
      const t = 6, f = v => v.toFixed(1);
      out.push(`<line class="ext" x1="${f(a[0] + nx * 4)}" y1="${f(a[1] + ny * 4)}" x2="${f(A[0] + nx * 5)}" y2="${f(A[1] + ny * 5)}"/>`,
        `<line class="ext" x1="${f(b[0] + nx * 4)}" y1="${f(b[1] + ny * 4)}" x2="${f(B[0] + nx * 5)}" y2="${f(B[1] + ny * 5)}"/>`,
        `<line class="dim" x1="${f(A[0])}" y1="${f(A[1])}" x2="${f(B[0])}" y2="${f(B[1])}"/>`,
        `<line class="dim" x1="${f(A[0] - nx * t)}" y1="${f(A[1] - ny * t)}" x2="${f(A[0] + nx * t)}" y2="${f(A[1] + ny * t)}"/>`,
        `<line class="dim" x1="${f(B[0] - nx * t)}" y1="${f(B[1] - ny * t)}" x2="${f(B[0] + nx * t)}" y2="${f(B[1] + ny * t)}"/>`,
        `<text x="${f(Math.min(viewport.clientWidth - 34, Math.max(34, (A[0] + B[0]) / 2 + nx * 16)))}" y="${f(Math.min(viewport.clientHeight - 12, Math.max(12, (A[1] + B[1]) / 2 + ny * 16)))}">${Math.round(mm)} mm</text>`);
    };
    seg(P(0, 0, 1), P(1, 0, 1), d.size[0]);
    seg(P(0, 0, 1), P(0, 1, 1), d.size[1]);
    seg(P(1, 0, 1), P(1, 0, 0), d.size[2]);
    dims.innerHTML = out.join('');
  }
  viewport.addEventListener('os3d:dims', e => drawDims(e.detail));
  $('workplaneTip').closest('.stage-hint').classList.add('s-hide');

  function updateChip() {
    const laser = qs('[data-target="laser"]').classList.contains('active');
    const txt = fit.textContent || '';
    const fil = ($('bomFilament').textContent || '').trim();
    const size = ($('bomSize').textContent || '').trim();
    if (laser) { chip.className = 's-status ok'; chip.title = ''; chip.innerHTML = `${icon('check', 16)} <span class="s-long">Cut outlines ready · ${size}</span><span class="s-short">Ready · ${size}</span>`; return; }
    if (txt.startsWith('Tilted letters need')){
      chip.className='s-status warn'; chip.title='Review tilted parts and supports in the slicer.';
      chip.textContent='Tilted letters: check in slicer'; return;
    }
    if (!txt) { chip.className = 's-status'; chip.textContent = 'Checking your sign…'; return; }
    const m = txt.match(/(\d+) individual parts exceed/);
    const [w, h, d] = (size.match(/[\d.]+/g) || []).map(Number);
    const [bx, by, bz] = ['bedX', 'bedY', 'bedZ'].map(id => Number($(id).value) || 0);
    const whole = w && bx && (((w <= bx && h <= by) || (w <= by && h <= bx)) && (!d || d <= bz));
    if (m || (w && bx && !whole)) {
      chip.className = 's-status warn'; chip.title = '';
      chip.innerHTML = `${icon('warn', 16)} <span class="s-long">${m ? 'Some parts exceed the bed' : 'Whole sign exceeds the bed'}</span><span class="s-short">Oversized</span><button type="button" id="sPlanFromFit">Plan pieces</button>${m ? '<button type="button" id="sShrink">Shrink to fit</button>' : ''}`;
      $('sPlanFromFit').onclick = openSizePlan;
      if (m) $('sShrink').onclick = shrinkToFit;
    } else {
      const checked = whole && /^Individual parts fit/.test(txt);
      chip.className = checked ? 's-status ok' : 's-status';
      chip.title = '';
      chip.innerHTML = checked ? `${icon('check', 16)} <span class="s-long">Fits within the bed bounds · ${size}${fil && fil !== '–' ? ` · about ${fil} filament` : ''}</span><span class="s-short">Fits · ${size}</span>` : '<span>Choose a printer and add a design to check fit.</span>';
    }
  }
  // Work out the height that makes the biggest part fit, set it, and check
  // once more (walls keep their thickness, so it is not exactly linear).
  async function shrinkToFit() {
    const r = $('heightRange');
    for (let i = 0; i < 4 && /exceed/.test(fit.textContent); i++) {
      const k = Number(fit.dataset.shrink) || 1.1;
      const next = Math.max(Number(r.min) || 10, Math.floor(Number(r.value) / k * 0.98) - (i ? 2 : 0));
      if (next >= Number(r.value)) break;
      const done = built(); r.value = next; fire(r); await done;
    }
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
    for (const b of levels.children) {
      const active=b.dataset.level === l;
      b.setAttribute('aria-checked', String(active));
      b.tabIndex=active?0:-1;
    }
    const ex = $('expertToggle'); if (ex.checked !== (l === 'pro')) { ex.checked = l === 'pro'; fire(ex, 'change'); }
    if (l !== 'pro' && current === 'more') show('make'); else show(current);
    refreshGroups();
  }
  levels.addEventListener('click', e => { const b = e.target.closest('[data-level]'); if (b) setLevel(b.dataset.level); });
  levels.addEventListener('keydown', e => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
    const options=[...levels.children], i=options.findIndex(b => b.dataset.level===document.body.dataset.level);
    const next=e.key==='Home'?0:e.key==='End'?options.length-1:(i+(['ArrowRight','ArrowDown'].includes(e.key)?1:options.length-1))%options.length;
    e.preventDefault(); setLevel(options[next].dataset.level); options[next].focus();
  });

  /* ---------- 6. Where the LEDs go ---------- */
  let lightInfo = { mode: 'front', stroke: 0, wall: 2.4 };
  function paintLights() {
    const mode = lightInfo.mode, m = LIGHTING[mode];
    for (const b of lights.children) b.setAttribute('aria-checked', String(b.dataset.light === mode));
    const best = lightInfo.stroke ? suggestLighting(lightInfo.stroke, 2.4) : null;
    for (const b of lights.children) qs('.s-suggest', b).hidden = b.dataset.light !== best;
    const fitc = lightInfo.stroke ? fitCheck(mode, lightInfo.stroke, lightInfo.wall, lightInfo) : null;
    const opt = (vals, cur, unit) => vals.map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${v} ${unit}</option>`).join('');
    const extra = mode === 'halo'
      ? `<label class="s-light-opt"><span>Gap from the wall</span><select id="sHaloGap">${opt([12, 20, 25, 38], lightInfo.haloGap ?? 20, 'mm')}</select><small>${lightInfo.spacers ? `${lightInfo.spacers} spacer pegs drawn on the back` : 'Spacer pegs go on the back plate'}. Small gap: crisp halo. Big gap: wide, soft halo.</small></label>`
      : mode === 'neon'
        ? `<label class="s-light-opt"><span>Neon strip width</span><select id="sNeonWidth">${opt([6, 8, 10], lightInfo.neonWidth ?? 6, 'mm')}</select><small>Measure your strip. 6 mm is the most common.</small></label>`
        : '';
    lightNote.innerHTML = `<p><strong>Pick this when:</strong> ${m.when}</p>` + extra +
      (lightInfo.overrides ? '<p class="hint">Individual dimensions: advice uses the narrowest and shallowest hollow letters. Select a letter to inspect its own settings.</p>' : '') +
      (fitc ? `<p class="s-fit ${fitc.level}">${icon(fitc.level === 'ok' ? 'check' : 'warn', 15)} <span>${fitc.text}</span></p>` : '') +
      lightChecks(mode, lightInfo).map(c => `<p class="s-fit ${c.level}">${c.level === 'info' ? icon('bulb', 15) : icon(c.level === 'ok' ? 'check' : 'warn', 15)} <span>${c.text}</span></p>`).join('') +
      `<details><summary>What you need to print and wire it</summary><ul>${m.needs.map(n => `<li>${n}</li>`).join('')}</ul><p class="s-built">${m.built}</p></details>`;
    const off = mode === 'none';
    ledField.hidden = off; glowField.hidden = off;
  }
  lights.addEventListener('click', e => {
    const b = e.target.closest('[data-light]'); if (!b) return;
    lightInfo.mode = b.dataset.light; paintLights();
    window.dispatchEvent(new CustomEvent('os3d:lighting', { detail: { mode: b.dataset.light, defaults: true } }));
  });
  window.addEventListener('os3d:lighting-info', e => { lightInfo = { ...lightInfo, ...e.detail }; paintLights(); });
  lightNote.addEventListener('change', e => {
    if (e.target.id === 'sHaloGap') window.dispatchEvent(new CustomEvent('os3d:lighting-opts', { detail: { haloGap: Number(e.target.value) } }));
    if (e.target.id === 'sNeonWidth') window.dispatchEvent(new CustomEvent('os3d:lighting-opts', { detail: { neonWidth: Number(e.target.value) } }));
  });
  paintLights();

  /* ---------- 6b. Loose pieces and colour files (Make step) ---------- */
  let pieceInfo = { pieces: 0, bars: 0, join: false, laser: false, colours: 0 };
  function paintPieces() {
    const { pieces = 0, bars = 0, join = false, joinBlocked = false, laser = false, colours = 0 } = pieceInfo;
    const lit = lightInfo.mode !== 'none';
    let html = '';
    if (!laser && joinBlocked && pieces > 1) html += '<p class="hint">Back joining bars are paused while letters are raised or tilted.</p>';
    if (!laser && !joinBlocked && pieces > 1) {
      const note = join
        ? `${bars} thin ${bars === 1 ? 'bar' : 'bars'} on the back hold all ${pieces} pieces together, so it prints and hangs as one piece.`
        : lit
          ? `Your sign is ${pieces} separate pieces. That is normal for light-up letters you hang one by one. Tick this to join them into one piece.`
          : `Your sign is ${pieces} separate pieces (like the dot on an i). Tick this to join them with thin bars on the back, so it prints and hangs as one piece.`;
      html += `<label class="s-join${join ? ' on' : ''}"><input type="checkbox" id="sJoin"${join ? ' checked' : ''}><span class="s-join-ico">${icon('link', 20)}</span><span><strong>Join the loose pieces</strong><small>${note}</small></span></label>`;
    }
    if (!laser && colours > 1) {
      html += `<div class="s-colour-files"><p>${icon('palette', 16)} <span>${colours} colours in this sign. If your slicer opens the file as one grey shape, download one STL per colour and load them together.</span></p><button type="button" class="btn" id="sColourStl">${icon('download', 16)} One STL per colour</button></div>`;
    }
    piecesBox.innerHTML = html; piecesBox.hidden = !html;
  }
  window.addEventListener('os3d:pieces', e => { pieceInfo = { ...pieceInfo, ...e.detail }; paintPieces(); });
  window.addEventListener('os3d:lighting-info', () => paintPieces());
  piecesBox.addEventListener('change', e => { if (e.target.id === 'sJoin') window.dispatchEvent(new CustomEvent('os3d:join', { detail: { on: e.target.checked } })); });
  piecesBox.addEventListener('click', e => {
    if (!e.target.closest('#sColourStl')) return;
    // Export with the per-colour format, then put the chosen format back.
    const f = $('exportFormat'), prev = f.value;
    f.value = 'stlcolour'; fire(f, 'change'); $('exportBtn').click();
    f.value = prev; fire(f, 'change');
    markTask('make');
  });

  /* ---------- 6c. Getting started banner and the guided tour ---------- */
  function markTask(k) {
    if (!TASKS.includes(k) || started[k]) return;
    started[k] = true; saveStarted(); paintTicks(); paintStart();
  }
  const trusted = fn => e => { if (e.isTrusted) fn(e); };
  $('textInput').addEventListener('input', trusted(() => markTask('words')));
  pages.look.addEventListener('click', trusted(e => { if (e.target.closest('[data-light],.color-trigger,.color-swatch,[data-color]')) markTask('look'); }));
  pages.look.addEventListener('change', trusted(() => markTask('look')));
  pages.look.addEventListener('input', trusted(() => markTask('look')));
  pages.size.addEventListener('change', trusted(() => markTask('size')));
  pages.size.addEventListener('click', trusted(e => { if (e.target.closest('[data-height],.s-step,.preset-row button')) markTask('size'); }));
  for (const id of ['sDownload', 'exportBtn', 'quickExport']) $(id).addEventListener('click', trusted(() => markTask('make')));
  function paintStart() {
    const n = TASKS.filter(k => started[k]).length;
    if (tour.active) { startBar.hidden = true; return; }
    if (!started.tourSeen && n < TASKS.length) {
      startBar.className = 's-start s-start-invite';
      startBar.innerHTML = `<span class="s-start-ico">${icon('tour', 20)}</span><span class="s-start-text"><strong>New here?</strong> Take the 1-minute tour.</span><button type="button" class="btn small accent" data-start="tour">Show me</button><button type="button" class="s-start-x" data-start="skip" aria-label="No thanks">×</button>`;
      startBar.hidden = false; return;
    }
    if (started.dismissed || n === TASKS.length) { startBar.hidden = true; return; }
    startBar.className = 's-start';
    startBar.innerHTML = `<span class="s-start-text"><strong>Getting started:</strong> ${n} of ${TASKS.length} done</span><span class="s-start-bar" aria-hidden="true"><i style="width:${n / TASKS.length * 100}%"></i></span><button type="button" class="s-link" data-start="tour">Tour</button><button type="button" class="s-start-x" data-start="hide" aria-label="Hide getting started">×</button>`;
    startBar.hidden = false;
  }
  startBar.addEventListener('click', e => {
    const b = e.target.closest('[data-start]'); if (!b) return;
    if (b.dataset.start === 'tour') startTour();
    if (b.dataset.start === 'skip') { started.tourSeen = true; saveStarted(); paintStart(); }
    if (b.dataset.start === 'hide') { started.dismissed = true; saveStarted(); paintStart(); }
  });
  const onceOn = (node, type, test = () => true) => done => {
    const h = e => { if (e.isTrusted && test(e)) done(); };
    node.addEventListener(type, h, true); return () => node.removeEventListener(type, h, true);
  };
  const tourSteps = [
    { title: 'Type your words', text: 'Type what your sign should say. The 3D view changes as you type.', doText: 'Try it: change the words.', doneText: 'Nice, the sign updated.',
      before: () => show('words'), target: () => $('textInput'), focus: () => $('textInput').focus({ preventScroll: true }),
      waitFor: onceOn($('textInput'), 'input') },
    { title: 'Turn and zoom', text: 'Drag on the sign to turn it. Pinch or scroll to zoom. Fit brings it back to the middle.', doText: 'Try it: drag the sign.', doneText: 'That is it.',
      target: () => $('viewport'), waitFor: done => { const h = () => { if (stage.hasAttribute('data-busy')) done(); }; const o = new MutationObserver(h); o.observe(stage, { attributes: true, attributeFilter: ['data-busy'] }); const w = onceOn($('viewport'), 'wheel')(done); return () => { o.disconnect(); w(); }; } },
    { title: 'Pick the look', text: 'Choose where the light goes, or No lights, then pick your filament colours.', doText: 'Try it: pick one of the light cards.', doneText: 'Good choice.',
      before: () => show('look'), target: () => lights, waitFor: onceOn(lights, 'click', e => !!e.target.closest('[data-light]')) },
    { title: 'Check the size', text: 'Pick your printer. The chip at the top of the 3D view tells you if the sign fits.', doText: 'Try it: choose your printer.', doneText: 'The fit check is up to date.',
      before: () => show('size'), target: () => printerField, waitFor: onceOn($('sPrinter'), 'change') },
    { title: 'Make it', text: 'Pick 3D printer or laser, then download the file and open it in your slicer or laser program.', doText: 'Download when you are ready, or finish the tour.', doneText: 'File on its way.',
      before: () => show('make'), target: () => qs('.s-page-foot'), waitFor: onceOn($('sDownload'), 'click') }
  ];
  const tour = createTour({
    steps: tourSteps,
    onStep: () => { startBar.hidden = true; if (sheetQuery.matches && sheetSize() === 'peek') setSheetSize('half'); },
    onClose: () => { started.tourSeen = true; saveStarted(); paintStart(); }
  });
  function startTour() {
    if (document.body.classList.contains('s-panel-hidden')) setPanelHidden(false);
    started.tourSeen = true; saveStarted();
    tour.start(0);
  }
  // Help: "Start guided design" now starts this tour (the old guide card is hidden here).
  const helpStart = $('helpStart');
  helpStart.textContent = 'Take the 1-minute tour';
  helpStart.addEventListener('click', e => { e.stopImmediatePropagation(); $('helpClose').click(); startTour(); }, true);
  paintTicks(); paintStart();

  /* ---------- 7. Start from an intent ---------- */
  // Wait for the app to report a finished rebuild (with a time limit, so a
  // change that builds nothing never hangs the shell).
  function built(ms = 4000) { return new Promise(res => { const t = setTimeout(done, ms); function done() { clearTimeout(t); window.removeEventListener('os3d:built', done); res(); } window.addEventListener('os3d:built', done); }); }
  // The first geometry build can finish before the saved project and font
  // restore. Wait for the editable project, not merely the first build event.
  async function ready() {
    for (let i = 0; i < 300 && $('saveProject').disabled; i++) await wait(100);
    return !$('saveProject').disabled;
  }
  let beginning = false;
  async function begin(intent) {
    if (beginning) return;
    if (intent === 'resume' && !hasDraft()) { intro.querySelector('[data-intent="resume"]').hidden = true; return; }
    beginning = true;
    const planner = $('sPlanCuts');
    // Resume still applies presentation and printer settings after draft restore.
    // Don't let a fast tap plan against state that is about to be invalidated.
    if (planner) planner.disabled = true;
    try {
      (intent === 'resume' ? $('resumeDraft') : $('startFresh')).click();
      if (!await ready()) return;
      if (!$('helpOverlay').hidden) $('helpClose').click();
      if (intent === 'open') { $('openProject').click(); return; }
      setLevel(document.body.dataset.level);
      const settled = built(2500);
      if (intent === 'name') { const t = $('textInput'); t.value = 'NAME'; fire(t); show('words'); qs('[data-height="80"]').click(); qs('[data-light="none"]').click(); const d = $('depthRange'); d.value = 15; fire(d); window.dispatchEvent(new CustomEvent('os3d:join', { detail: { on: true } })); }
      if (intent === 'led') { const h = $('heightRange'); h.value = 100; fire(h); const d = $('depthRange'); d.value = 35; fire(d); }
      if (intent === 'laser') { qs('[data-target="laser"]').click(); show('make'); }
      if (intent === 'template') $('browseTemplates').click();
      if (intent === 'link') show('words');
      fire($('sPrinter'), 'change');
      await settled; await wait(80); $('fitView').click(); updateChip();
      if (intent === 'laser') qs('[data-pov="front"]').click();
      if (intent === 'name') { $('textInput').focus(); $('textInput').select(); }
    } finally {
      beginning = false;
      if (planner) planner.disabled = false;
    }
  }
  intro.addEventListener('click', e => { const b = e.target.closest('[data-intent]'); if (b) begin(b.dataset.intent); });
  // Opened from a link with words or a sample (see deep-link.js): skip the welcome
  // once the launcher has loaded, and land in Words looking at that sign.
  if (hasDeepLink()) {
    const go = () => begin('link');
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else setTimeout(go);
  }
  window.__simpleShell = { show, setLevel, begin, updateChip, setPanelHidden, setSheetFolded, setSheetSize, startTour, tour };
}
