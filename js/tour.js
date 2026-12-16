// OpenSign3D guided tour: a few coach marks that point at the real controls.
// Each step can wait for the user to actually do the thing (type, turn the
// sign, pick a light...). When they do, the step ticks and the tour moves on
// by itself; "Next" is always there too, and "End tour" stops it at any time.
// The tour never blocks the page: the dimmed layer lets clicks through, so the
// highlighted control can be used while the card is showing.

const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createTour({ steps, onStep, onClose }) {
  let index = -1, root = null, ring = null, card = null, frame = 0, cleanup = null, advancing = null, lastFocus = null;

  function build() {
    root = document.createElement('div');
    root.className = 's-tour';
    root.innerHTML = '<div class="s-tour-ring" aria-hidden="true"></div>' +
      '<div class="s-tour-card" role="dialog" aria-modal="false" aria-labelledby="sTourTitle" tabindex="-1">' +
      '<div class="s-tour-top"><span class="s-tour-count"></span><span class="s-tour-dots" aria-hidden="true"></span></div>' +
      '<h3 id="sTourTitle"></h3><p class="s-tour-text"></p><p class="s-tour-do" aria-live="polite"></p>' +
      '<div class="s-tour-actions"><button type="button" class="btn s-tour-end">End tour</button>' +
      '<button type="button" class="btn s-tour-back">Back</button><button type="button" class="btn accent s-tour-next">Next</button></div></div>';
    document.body.append(root);
    ring = root.querySelector('.s-tour-ring');
    card = root.querySelector('.s-tour-card');
    if (reduceMotion()) root.classList.add('s-tour-still');
    card.querySelector('.s-tour-end').addEventListener('click', () => stop('ended'));
    card.querySelector('.s-tour-back').addEventListener('click', () => go(index - 1));
    card.querySelector('.s-tour-next').addEventListener('click', () => (index >= steps.length - 1 ? stop('finished') : go(index + 1)));
    document.addEventListener('keydown', onKey, true);
  }
  function onKey(e) { if (e.key === 'Escape' && root) { e.stopPropagation(); stop('ended'); } }

  // Keep the ring on the target and the card beside it (targets move when
  // panels open, the sheet changes height or the page scrolls).
  function place() {
    frame = requestAnimationFrame(place);
    const step = steps[index]; if (!step) return;
    const t = step.target && step.target();
    const vw = innerWidth, vh = innerHeight, gap = 12;
    const cw = Math.min(340, vw - 24), ch = card.offsetHeight || 180;
    card.style.width = cw + 'px';
    if (!t || !t.getClientRects().length) {
      ring.style.display = 'none';
      card.style.left = (vw - cw) / 2 + 'px'; card.style.top = Math.max(12, (vh - ch) / 2) + 'px';
      return;
    }
    const r = t.getBoundingClientRect();
    const pad = 6, x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad);
    const w = Math.min(vw - 8, r.right + pad) - x, h = Math.min(vh - 8, r.bottom + pad) - y;
    ring.style.display = '';
    Object.assign(ring.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    let top;
    if (h > vh * 0.55) top = Math.max(12, y + 12); // big target (the 3D view): card inside, at its top
    else if (y + h + gap + ch <= vh - 8) top = y + h + gap; // below
    else if (y - gap - ch >= 8) top = y - gap - ch; // above
    else top = Math.max(8, vh - ch - 8);
    const left = Math.min(vw - cw - 12, Math.max(12, r.left + r.width / 2 - cw / 2));
    card.style.left = left + 'px'; card.style.top = top + 'px';
  }

  async function go(i) {
    if (i < 0 || i >= steps.length) return;
    if (cleanup) { cleanup(); cleanup = null; }
    clearTimeout(advancing);
    index = i;
    const step = steps[i];
    if (step.before) await step.before();
    if (index !== i || !root) return;
    const t = step.target && step.target();
    if (t && t.closest && t.closest('#designPanel')) t.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
    card.querySelector('.s-tour-count').textContent = `Step ${i + 1} of ${steps.length}`;
    card.querySelector('.s-tour-dots').innerHTML = steps.map((_, k) => `<i class="${k < i ? 'done' : k === i ? 'now' : ''}"></i>`).join('');
    card.querySelector('h3').textContent = step.title;
    card.querySelector('.s-tour-text').textContent = step.text;
    const doLine = card.querySelector('.s-tour-do');
    doLine.textContent = step.doText || ''; doLine.className = 's-tour-do';
    card.querySelector('.s-tour-back').hidden = i === 0;
    card.querySelector('.s-tour-next').textContent = i >= steps.length - 1 ? 'Finish' : 'Next';
    onStep && onStep(step, i);
    if (step.waitFor) {
      cleanup = step.waitFor(() => {
        if (index !== i || !root) return;
        doLine.textContent = step.doneText || 'Done.'; doLine.className = 's-tour-do s-tour-ok';
        if (cleanup) { cleanup(); cleanup = null; }
        advancing = setTimeout(() => (index >= steps.length - 1 ? stop('finished') : go(index + 1)), reduceMotion() ? 400 : 900);
      });
    }
    if (step.focus) step.focus(); else card.querySelector('.s-tour-next').focus({ preventScroll: true });
  }

  function start(i = 0) {
    if (root) stop('restart', true);
    lastFocus = document.activeElement;
    build();
    frame = requestAnimationFrame(place);
    go(i);
  }
  function stop(reason = 'ended', quiet = false) {
    if (!root) return;
    if (cleanup) { cleanup(); cleanup = null; }
    clearTimeout(advancing);
    cancelAnimationFrame(frame);
    document.removeEventListener('keydown', onKey, true);
    root.remove(); root = null; ring = null; card = null; index = -1;
    if (!quiet) { onClose && onClose(reason); if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); }
  }
  return { start, stop, get active() { return !!root; }, get step() { return index; } };
}
