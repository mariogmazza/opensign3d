// Exact placement controls complement the existing planar drag and rotate handles.
export function mountLetterPlacementUI({onCommit, onReset, onGround}) {
  const groups = [...document.querySelectorAll('[data-letter-placement]')];
  const fields = groups.flatMap(group => [...group.querySelectorAll('[data-letter-axis]')]);
  const grounds = groups.map(group => group.querySelector('[data-letter-placement-ground]')).filter(Boolean);
  const resets = groups.map(group => group.querySelector('[data-letter-placement-reset]'));
  let current = {};
  let editable = false;

  const read = key => Number.isFinite(current[key]) ? current[key] : 0;
  function render({selected = false, laser = false, placement = {}, lowestZ} = {}) {
    current = placement ?? {};
    editable = selected && !laser;
    for (const group of groups) group.querySelector('[data-letter-placement-hint]').textContent = laser
      ? 'Front/back movement and tilt are paused for laser cutting. Switch back to 3D printing to use them.'
      : 'Z moves the letter toward or away from the front. Tilt around X or Y; use Angle for a flat turn.';
    for (const field of fields) {
      field.disabled = !editable;
      if (document.activeElement !== field || !editable) field.value = read(field.dataset.letterAxis);
    }
    for (const button of grounds) button.disabled = !editable || !Number.isFinite(lowestZ) || Math.abs(lowestZ)<0.001;
    for (const button of resets) button.disabled = !editable || !fields.some(field => read(field.dataset.letterAxis) !== 0);
  }
  for (const field of fields) field.addEventListener('change', () => {
    const key = field.dataset.letterAxis;
    const proposed = field.valueAsNumber;
    const value = editable && Number.isFinite(proposed)
      ? Math.min(Number(field.max), Math.max(Number(field.min), proposed))
      : read(key);
    field.value = value;
    if (editable && value !== read(key)) onCommit({[key]: value});
  });
  for (const button of resets) button.addEventListener('click', () => {
    if (editable) onReset();
  });
  for (const button of grounds) button.addEventListener('click', () => { if(editable) onGround?.(); });
  render();
  return {render};
}
