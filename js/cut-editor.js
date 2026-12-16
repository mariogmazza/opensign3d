// Front-view cut editor. Coordinates shown to the user are local to each glyph.
const rad = Math.PI / 180;
const one = n => Math.round(n * 10) / 10;
const plotX = (p, origin) => p.x - origin[0];
const plotY = (p, origin) => origin[1] - p.y;

const connectorNotes = {
  bridge: 'Glue a separate flat bridge across the back. It needs a little space between the sign and the wall.',
  flush: 'Glue a separate key into shallow pockets in the back. Best for flush mounting where the backing is thick enough.',
  plug: 'A built-in rectangular plug and socket align thick solid pieces. The plug is on the right-hand side as you look from Start toward End. Swap the endpoints to flip it.',
  dowel: 'Print a separate round pin that fits inside two blind holes. Needs thick solid material around the seam and room to bring the parts together.',
  none: 'No printed connector. Use a material-compatible adhesive or mount each piece separately.'
};

export function mountCutEditor(node, changed, { face = false } = {}) {
  const prefix = face ? 'sFaceCut' : 'sCut';
  const ids = str => str.replaceAll('sCut', prefix);
  node.innerHTML = ids(`
    <label class="field"><span>${face ? 'Front cover to cut' : 'Letter to cut'}</span><select id="sCutLetter"></select></label>
    <p id="sCutIntro">Add a cut, then drag its blue Start and End handles. Place each end beyond the material you want to cut.</p>
    <svg class="s-cut-editor-map" aria-label="Front view for placing a cut" role="img" hidden></svg>
    <label class="field" id="sCutSelectLabel" hidden><span>Cut to edit</span><select id="sCutSelect"></select></label>
    <div class="s-cut-controls" hidden>
      <div class="s-cut-grid">
        <label>Start X (mm)<input type="number" step="0.1" id="sCutSX"></label>
        <label>Start Y (mm)<input type="number" step="0.1" id="sCutSY"></label>
        <label>End X (mm)<input type="number" step="0.1" id="sCutEX"></label>
        <label>End Y (mm)<input type="number" step="0.1" id="sCutEY"></label>
      </div>
      <label class="field"><span>Cut angle (°)</span><input type="number" min="-180" max="180" step="0.1" id="sCutAngle"></label>
      <div class="s-cut-angle-actions"><button class="btn" type="button" id="sCutHorizontal">0° horizontal</button><button class="btn" type="button" id="sCutVertical">90° vertical</button><button class="btn" type="button" id="sCutFlip">Swap start and end</button></div>
      <small>0° points right. Changing the angle keeps the start and pivots the end. X is measured from the left; Y from the bottom.</small>
      <label class="field" ${face ? 'hidden' : ''}><span>Which connector for this cut?</span><select id="sCutConnector">
        <option value="bridge">Glue-on back bridge (recommended)</option>
        <option value="flush">Recessed glue key (flush back)</option>
        <option value="plug">Integrated plug and socket (thick solid parts)</option>
        <option value="dowel">Hidden alignment pin (thick solid parts)</option>
        <option value="none">No printed connector</option>
      </select></label>
      <p id="sCutConnectorHint"></p>
      <button class="btn" type="button" id="sCutRemove">Remove this cut</button>
    </div>
    <button class="btn" type="button" id="sCutAdd">Add a cut</button>
    <button class="btn" type="button" id="sCutUseSuggestions" hidden>Use suggested cuts for this letter</button>
    <p id="sCutNote" role="status"></p>`);
  const $ = selector => node.querySelector(ids(selector));
  const letter = $('#sCutLetter'), selector = $('#sCutSelect'), svg = $('.s-cut-editor-map');
  const add = $('#sCutAdd'), suggestionBtn = $('#sCutUseSuggestions'), note = $('#sCutNote');
  const coord = ['#sCutSX', '#sCutSY', '#sCutEX', '#sCutEY'].map($);
  const angle = $('#sCutAngle'), connector = $('#sCutConnector');
  let glyphs = [], token, cuts = new Map(), suggestions = [], selected = 0, pointer = null;
  const list = () => cuts.get(Number(letter.value)) ?? [];
  const glyph = () => glyphs.find(g => g.index === Number(letter.value));
  const current = () => list()[selected];
  const option = (text, value) => new Option(text, value);
  const degrees = c => one(Math.atan2(c.end[1] - c.start[1], c.end[0] - c.start[0]) / rad);
  function paintMap() {
    const g = glyph();
    if (!g) { svg.setAttribute('hidden',''); return; }
    const { size: [w, h], origin, outline } = g;
    const p = Math.max(8, Math.min(w, h) * 0.12);
    svg.removeAttribute('hidden');
    svg.setAttribute('viewBox', [-p, -h - p, w + p * 2, h + p * 2].join(' '));
    const ring = points => points.length ? 'M' + points.map(v => one(plotX(v, origin)) + ',' + one(plotY(v, origin))).join(' L') + 'Z' : '';
    const shape = outline.map(o => ring(o.outer) + o.holes.map(ring).join('')).join('');
    const r = Math.max(3, (Math.max(w, h) + 2 * p) * 0.035);
    svg.innerHTML = `<title>Front of letter ${g.index + 1}</title><path d="${shape}" fill="#9ab3d5" fill-rule="evenodd"/>` + list().map((c, i) =>
      `<line x1="${c.start[0]}" y1="${-c.start[1]}" x2="${c.end[0]}" y2="${-c.end[1]}" stroke="${selected === i ? '#b42318' : '#60526d'}" stroke-width="2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>` + (selected === i ? ['start','end'].map((k, j) =>
        `<circle data-endpoint="${k}" cx="${c[k][0]}" cy="${-c[k][1]}" r="${r * 1.7}" fill="transparent"/><circle cx="${c[k][0]}" cy="${-c[k][1]}" r="${r}" fill="#16418c" pointer-events="none"/><text x="${c[k][0]}" y="${-c[k][1]}" font-size="${r}" dy=".34em" text-anchor="middle" fill="white" pointer-events="none">${j + 1}</text>`).join('') : '')).join('');
  }
  function values() {
    const c = current();
    if (!c) return;
    [...c.start, ...c.end].forEach((v, i) => { coord[i].value = v; });
    angle.value = degrees(c);
    connector.value = c.connector;
    $('#sCutConnectorHint').textContent = face ? 'Front covers do not get mechanical connectors. Dry-fit the face before gluing so front edges stay level.' : connectorNotes[c.connector];
  }
  function render() {
    const g = glyph(), rows = list();
    selected = Math.min(selected, Math.max(0, rows.length - 1));
    selector.replaceChildren(...rows.map((_, i) => option('Cut ' + (i + 1), i)));
    selector.value = selected;
    $('.s-cut-controls').hidden = !rows.length;
    $('#sCutSelectLabel').hidden = !rows.length;
    add.disabled = !g || rows.length >= 12;
    suggestionBtn.hidden = !g || !suggestions[g.index]?.length;
    note.textContent = g ? rows.length ? 'Plan pieces to check the cuts and connector fit.' : 'No custom cuts on this letter. The planner can cut it automatically if needed.' : face ? 'This sign has no separate printed front cover.' : 'Open a text sign to choose a letter.';
    values();
    paintMap();
  }
  function modify(fn) {
    const c = current();
    if (!c) return;
    fn(c);
    values(); paintMap(); changed();
  }
  coord.forEach((input, i) => input.addEventListener('change', () => {
    if (!Number.isFinite(input.valueAsNumber)) { values(); return; }
    modify(c => { c[i < 2 ? 'start' : 'end'][i % 2] = one(input.valueAsNumber); });
  }));
  const rotate = degrees => {
    if (!Number.isFinite(degrees)) { values(); return; }
    const a = degrees * rad;
    modify(c => {
      const length = Math.hypot(c.end[0] - c.start[0], c.end[1] - c.start[1]) || (glyph()?.size[1] ?? 100);
      c.end = [one(c.start[0] + length * Math.cos(a)), one(c.start[1] + length * Math.sin(a))];
    });
  };
  angle.addEventListener('change', () => rotate(angle.valueAsNumber));
  $('#sCutHorizontal').addEventListener('click', () => rotate(0));
  $('#sCutVertical').addEventListener('click', () => rotate(90));
  $('#sCutFlip').addEventListener('click', () => modify(c => { [c.start, c.end] = [c.end, c.start]; }));
  connector.addEventListener('change', () => {
    const val = connector.value;
    modify(c => { c.connector = val; });
  });
  letter.addEventListener('change', () => { selected = 0; render(); });
  selector.addEventListener('change', () => { selected = Number(selector.value); render(); });
  add.addEventListener('click', () => {
    const g = glyph();
    if (!g) return;
    const [w, h] = g.size, rows = list(), fraction = rows.length ? (rows.length % 2 ? 0.25 : 0.75) : 0.5;
    const pad = Math.max(3, Math.min(w, h) * 0.07);
    const vertical = w >= h;
    const a = vertical ? [one(w * fraction), one(-pad)] : [one(-pad), one(h * fraction)];
    const b = vertical ? [a[0], one(h + pad)] : [one(w + pad), a[1]];
    rows.push({ start: a, end: b, connector: face ? 'none' : 'bridge' });
    cuts.set(g.index, rows); selected = rows.length - 1; render(); changed();
  });
  $('#sCutRemove').addEventListener('click', () => { list().splice(selected, 1); render(); changed(); });
  suggestionBtn.addEventListener('click', () => {
    const g = glyph();
    if (!g || !suggestions[g.index]?.length) return;
    cuts.set(g.index, structuredClone(suggestions[g.index])); selected = 0; render(); changed();
  });
  svg.addEventListener('pointerdown', event => {
    const endpoint = event.target.dataset.endpoint;
    if (!endpoint) return;
    pointer = { id: event.pointerId, endpoint };
    svg.setPointerCapture(event.pointerId);
  });
  svg.addEventListener('pointermove', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    modify(c => { c[pointer.endpoint] = [one(p.x), one(-p.y)]; });
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) svg.addEventListener(type, () => { pointer = null; });
  return {
    setGlyphs(meta) {
      if (token !== meta.token) {
        token = meta.token; glyphs = meta.glyphs; cuts = new Map(); suggestions = []; selected = 0;
        letter.replaceChildren(...glyphs.map(g => option(`${g.index + 1}. ${g.label}`, g.index)));
      }
      render();
    },
    setSuggestions(plan) { suggestions = plan; render(); },
    getCuts() { return Object.fromEntries([...cuts].filter(([, rows]) => rows.length).map(([i, rows]) => [i, structuredClone(rows)])); }
  };
}
