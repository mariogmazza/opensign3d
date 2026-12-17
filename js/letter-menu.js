// Letter pop-up menu: a small floating toolbar next to the selected letter
// (move, resize, rotate, faces, copy, more) and a "Faces" panel that shows,
// see-throughs or hides each part of that one letter.
//
// Everything in the Faces panel is VIEW ONLY. It changes what the 3D view
// draws, never the geometry that is exported or printed.

export const FACE_MODES = ['show', 'glass', 'hide'];
export const FACE_MODE_LABEL = { show: 'Show', glass: 'See-through', hide: 'Hide' };

/** The view mode of one part. Stored per letter as true (show), 'glass' or false (hide). */
export function faceMode(vis, part) {
  const v = vis ? vis[part] : true;
  return v === false ? 'hide' : v === 'glass' ? 'glass' : 'show';
}

/** A copy of a letter's visibility record with one part set to a mode. */
export function withFaceMode(vis, part, mode) {
  const next = { shell: true, base: true, face: true, ...(vis || {}) };
  next[part] = mode === 'hide' ? false : mode === 'glass' ? 'glass' : true;
  return next;
}

/** One mode when every listed part shares it, otherwise 'mixed'. */
export function letterMode(vis, parts) {
  const modes = parts.map(p => faceMode(vis, p));
  if (!modes.length) return 'show';
  return modes.every(m => m === modes[0]) ? modes[0] : 'mixed';
}

/** True when any part of any letter is see-through or hidden. */
export function anyChanged(list) {
  return (list || []).some(vis => vis && Object.values(vis).some(v => v !== true));
}

/**
 * The parts one built letter really has, front to back, with plain names.
 * `letter` is an entry of design.letters (geometries, dimensions, spacers, lighting).
 */
export function letterFaces(letter) {
  const g = letter?.geometries || {};
  const solid = !!letter?.dimensions?.solid;
  const neon = letter?.lighting === 'neon';
  const out = [];
  if (g.face) out.push({ part: 'face', label: 'Front cover', note: 'The cover the light shines through' });
  if (g.shell) out.push({
    part: 'shell',
    label: solid ? 'Solid letter' : 'Letter walls',
    note: solid ? 'The filled letter' : neon ? 'The sides, with the neon groove' : 'The sides around the light'
  });
  if (g.base) out.push({
    part: 'base',
    label: 'Back plate',
    note: letter?.spacers ? 'The back, with the spacer pegs' : 'The back that holds it together'
  });
  return out;
}

/** Phones and narrow windows: the Faces panel docks at the bottom. */
export const NARROW_VIEW = 560;
export const isNarrow = view => view.right - view.left <= NARROW_VIEW;

const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Pick where a floating box goes next to `anchor` (the letter on screen),
 * inside `view`, covering the letter and the other `obstacles` as little as
 * possible. All rects are {left, top, right, bottom} in the same pixels.
 * Prefers above, then below, then right, then left.
 */
export function placeFloating(anchor, size, view, obstacles = [], gap = 12, margin = 8) {
  const w = size.width, h = size.height;
  const cx = (anchor.left + anchor.right) / 2, cy = (anchor.top + anchor.bottom) / 2;
  const fitX = x => clampNum(x, view.left + margin, Math.max(view.left + margin, view.right - margin - w));
  const fitY = y => clampNum(y, view.top + margin, Math.max(view.top + margin, view.bottom - margin - h));
  const tries = [
    ['above', fitX(cx - w / 2), anchor.top - gap - h],
    ['below', fitX(cx - w / 2), anchor.bottom + gap],
    ['right', anchor.right + gap, fitY(cy - h / 2)],
    ['left', anchor.left - gap - w, fitY(cy - h / 2)]
  ];
  let best = null;
  tries.forEach(([side, x, y], order) => {
    const inside = x >= view.left + margin - 0.5 && y >= view.top + margin - 0.5 &&
      x + w <= view.right - margin + 0.5 && y + h <= view.bottom - margin + 0.5;
    const nx = fitX(x), ny = fitY(y);
    const box = { left: nx, top: ny, right: nx + w, bottom: ny + h };
    const score = (inside ? 0 : 1e9) + overlap(box, anchor) * 4 +
      obstacles.reduce((s, o) => s + overlap(box, o), 0) + order;
    if (!best || score < best.score) best = { side, left: nx, top: ny, score };
  });
  return { side: best.side, left: Math.round(best.left), top: Math.round(best.top) };
}

const ICONS = {
  move: '<path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>',
  scale: '<path d="M14 3h7v7M21 3l-7 7M10 21H3v-7M3 21l7-7"/>',
  rotate: '<path d="M20 10a8 8 0 1 0-2 7M20 4v6h-6"/>',
  faces: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" stroke-dasharray="2 2"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  more: '<path d="M4 6h16M4 12h16M4 18h10"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

/**
 * Build the toolbar and Faces panel inside `host` (the 3D viewport).
 * Callbacks wire to the editor's existing functions.
 */
export function mountLetterMenu({ host, onTool, onFace, onWhole, onShowAll, onCopy, onMore, onClose, onFacesToggle }) {
  const bar = document.createElement('div');
  bar.id = 'letterMenu';
  bar.className = 'letter-menu';
  bar.setAttribute('role', 'toolbar');
  bar.hidden = true;
  bar.innerHTML = [
    ['move', 'Move', 'Drag the letter to move it'],
    ['scale', 'Resize', 'Drag away from the centre to resize'],
    ['rotate', 'Rotate', 'Drag around the centre to turn it']
  ].map(([tool, label, title]) => `<button type="button" class="lm-btn" data-lm-tool="${tool}" aria-pressed="false" title="${title}">${icon(tool)}<span>${label}</span></button>`).join('') +
    `<button type="button" class="lm-btn" data-lm="faces" aria-expanded="false" aria-controls="letterFaces" title="Show, see through or hide each face">${icon('faces')}<span>Faces</span></button>` +
    `<button type="button" class="lm-btn" data-lm="copy" title="Make a separate 3D copy of this letter">${icon('copy')}<span>Copy</span></button>` +
    `<button type="button" class="lm-btn" data-lm="more" aria-expanded="true" aria-controls="selectionTools" title="Show or hide all settings for this letter">${icon('more')}<span>More</span></button>`;

  const panel = document.createElement('div');
  panel.id = 'letterFaces';
  panel.className = 'letter-faces';
  panel.setAttribute('role', 'dialog');
  panel.hidden = true;
  host.append(bar, panel);

  let model = { open: false, faces: [] };
  let facesOpen = false;
  let lastPlace = null;

  const buttons = () => [...bar.querySelectorAll('button:not([hidden])')];
  bar.addEventListener('keydown', e => {
    const list = buttons(), i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const n = list.length, next = list[(i + (e.key === 'ArrowRight' ? 1 : n - 1)) % n];
      next?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault(); (e.key === 'Home' ? list[0] : list[list.length - 1])?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (facesOpen) setFaces(false); else onClose?.();
    }
  });
  bar.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.lmTool) onTool?.(b.dataset.lmTool);
    else if (b.dataset.lm === 'faces') setFaces(!facesOpen);
    else if (b.dataset.lm === 'copy') onCopy?.();
    else if (b.dataset.lm === 'more') onMore?.();
  });
  // Pointer events here must not reach the canvas (no orbit, no deselect).
  for (const el of [bar, panel]) for (const type of ['pointerdown', 'pointerup'])
    el.addEventListener(type, e => e.stopPropagation());

  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setFaces(false); return; }
    const radio = e.target.closest('[role="radio"]');
    if (!radio || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const group = [...radio.parentElement.querySelectorAll('[role="radio"]')];
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : group.length - 1;
    const next = group[(group.indexOf(radio) + step) % group.length];
    next.click(); panel.querySelector(`[data-lf-group="${radio.dataset.lfGroup}"][data-mode="${next.dataset.mode}"]`)?.focus();
  });
  panel.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.lfClose !== undefined) { setFaces(false); return; }
    if (b.dataset.lfReset !== undefined) { onShowAll?.(); return; }
    const group = b.dataset.lfGroup, mode = b.dataset.mode;
    if (!group || !mode) return;
    if (group === 'whole') onWhole?.(mode); else onFace?.(group, mode);
  });

  function setFaces(open, focus = true) {
    const was = facesOpen;
    facesOpen = !!open && model.open;
    render(model);
    if (was !== facesOpen) onFacesToggle?.(facesOpen);
    // Place the panel now, not on the next 3D frame, so it never shows at a stale spot.
    if (facesOpen && lastPlace) position(...lastPlace);
    if (focus) (facesOpen ? panel.querySelector('[aria-checked="true"]') : bar.querySelector('[data-lm="faces"]'))?.focus();
  }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function radios(group, label, current) {
    return `<div class="lf-modes" role="radiogroup" aria-label="${esc(label)}">` + FACE_MODES.map(m =>
      `<button type="button" role="radio" data-lf-group="${group}" data-mode="${m}" aria-checked="${m === current}" tabindex="${m === current || (current === 'mixed' && m === 'show') ? 0 : -1}">${FACE_MODE_LABEL[m]}</button>`).join('') + '</div>';
  }

  function render(next) {
    model = next || { open: false, faces: [] };
    if (!model.open) facesOpen = false;
    bar.hidden = !model.open;
    panel.hidden = !facesOpen;
    if (!model.open) return;
    const name = `letter “${model.label}”`;
    bar.setAttribute('aria-label', `Actions for ${name}`);
    for (const b of bar.querySelectorAll('[data-lm-tool]')) {
      b.disabled = !model.editable;
      b.setAttribute('aria-pressed', String(model.editable && b.dataset.lmTool === model.tool));
    }
    const copy = bar.querySelector('[data-lm="copy"]'); copy.disabled = !model.canCopy;
    const more = bar.querySelector('[data-lm="more"]');
    more.hidden = !model.editable;
    more.setAttribute('aria-expanded', String(!!model.moreOpen));
    bar.querySelector('[data-lm="faces"]').setAttribute('aria-expanded', String(facesOpen));
    if (!facesOpen) return;
    panel.setAttribute('aria-label', `Faces of ${name}`);
    const keep = document.activeElement && panel.contains(document.activeElement)
      ? [document.activeElement.dataset.lfGroup, document.activeElement.dataset.mode] : null;
    panel.innerHTML =
      `<div class="lf-head"><strong>Faces of ${esc(name)}</strong>` +
      `<button type="button" class="lf-reset" data-lf-reset aria-label="Show every letter again" title="Show every letter again" ${model.anyChanged ? '' : 'disabled'}>Show all</button>` +
      `<button type="button" class="lf-close" data-lf-close aria-label="Close faces">✕</button></div>` +
      `<p class="lf-note">View only. Your files and print pieces stay the same.</p>` +
      model.faces.map(f => `<div class="lf-row" data-lf-part="${f.part}"><div class="lf-name"><b>${esc(f.label)}</b><small>${esc(f.note)}</small></div>${radios(f.part, f.label, f.mode)}</div>`).join('') +
      `<div class="lf-row lf-whole"><div class="lf-name"><b>Whole letter</b><small>All of its faces at once</small></div>${radios('whole', 'Whole letter', model.whole)}</div>`;
    if (keep && keep[0]) panel.querySelector(`[data-lf-group="${keep[0]}"][data-mode="${keep[1]}"]`)?.focus();
  }

  /**
   * Place the toolbar (and open panel) next to the letter. Rects are in host pixels.
   * `dockBottom` (optional) is where a bottom toolbar starts: on narrow views the
   * Faces panel sits as a strip just above it, so nothing at the top is covered.
   */
  function position(anchor, view, obstacles = [], dockBottom) {
    lastPlace = anchor ? [anchor, view, obstacles, dockBottom] : null;
    if (bar.hidden) return;
    if (!anchor) { bar.style.visibility = 'hidden'; panel.style.visibility = 'hidden'; return; }
    bar.style.visibility = ''; panel.style.visibility = '';
    const size = { width: bar.offsetWidth, height: bar.offsetHeight };
    const docked = !panel.hidden && isNarrow(view);
    panel.toggleAttribute('data-docked', docked);
    let sheet = null;
    if (docked) {
      const bottom = Math.min(view.bottom, dockBottom ?? view.bottom) - 8;
      const h = panel.offsetHeight;
      sheet = { left: view.left + 8, top: Math.max(view.top + 8, bottom - h), right: view.right - 8, bottom };
      panel.style.left = sheet.left + 'px'; panel.style.top = sheet.top + 'px';
    }
    // On a docked sheet the bar steers well clear of it.
    const p = placeFloating(anchor, size, view, sheet ? [...obstacles, sheet, sheet, sheet, sheet] : obstacles);
    bar.style.left = p.left + 'px'; bar.style.top = p.top + 'px';
    bar.dataset.side = p.side;
    if (panel.hidden || docked) return;
    // Keep the panel clear of both the letter and its bar, so the letter
    // stays in view while you change its faces.
    const barRect = { left: p.left, top: p.top, right: p.left + size.width, bottom: p.top + size.height };
    const both = {
      left: Math.min(anchor.left, p.left), top: Math.min(anchor.top, p.top),
      right: Math.max(anchor.right, p.left + size.width), bottom: Math.max(anchor.bottom, p.top + size.height)
    };
    const psize = { width: panel.offsetWidth, height: panel.offsetHeight };
    let q = placeFloating(both, psize, view, obstacles, 8);
    // No clear spot (big letter): never cover the bar, cover as little of
    // the letter as possible.
    if (overlap({ left: q.left, top: q.top, right: q.left + psize.width, bottom: q.top + psize.height }, barRect) > 0)
      q = placeFloating(barRect, psize, view, [anchor, ...obstacles], 8);
    panel.style.left = q.left + 'px'; panel.style.top = q.top + 'px';
  }

  return { render, position, setFaces, isFacesOpen: () => facesOpen, isDocked: () => !panel.hidden && panel.hasAttribute('data-docked'), element: bar, panel };
}
