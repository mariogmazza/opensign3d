import { ledProduct } from '../src/led/products';
import { assessStep3 } from '../src/checks/step3';
import { describe, it, expect } from 'vitest';
import { defaultProject, project, updateProject } from '../src/state/project';
import { migrateProject, CURRENT_SCHEMA } from '../src/state/migrate';

describe('project migration (TECH-PLAN §3.2)', () => {
  it('a current project migrates cleanly', () => {
    const p = defaultProject('CAFE');
    const r = migrateProject(JSON.parse(JSON.stringify(p)));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.project.text).toBe('CAFE');
      expect(r.project.schemaVersion).toBe(CURRENT_SCHEMA);
    }
  });

  it('a v1 file written before Phase 2 gains the new fields as defaults', () => {
    const old = JSON.parse(JSON.stringify(defaultProject())) as Record<string, unknown>;
    delete old.manualCuts;
    delete old.flushMount;
    const r = migrateProject(old);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.project.manualCuts).toEqual([]);
      expect(r.project.flushMount).toBe(false);
      // …and its saved values are NOT re-defaulted.
      expect(r.project.letterHeightMm).toBe(150);
    }
  });

  it.each(['strip-5mm-60', 'strip-8mm-60', 'strip-8mm-120'])(
    'preserves retired %s and requires an explicit 12 V product choice', (id) => {
      const saved = { ...defaultProject(), ledProductId: id, voltage: 12 as const };
      const result = migrateProject(saved);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.project.ledProductId).toBe(id);
      expect(result.project.voltage).toBe(12);
      const preview = ledProduct(id);
      expect(preview.voltage).toBe(12);
      expect(preview.id).not.toBe(id);
      expect(assessStep3(result.project, null)).toContainEqual(expect.objectContaining({ id: 'R7', level: 'error' }));
      expect(assessStep3({ ...result.project, ledProductId: preview.id }, null).some(v => v.level === 'error')).toBe(false);
    },
  );

  it('blocks an unknown hardware ID rather than quietly buying the default', () => {
    const p = { ...defaultProject(), ledProductId: 'unknown-saved-strip' };
    expect(assessStep3(p, null).some(v => v.id === 'R7' && v.level === 'error')).toBe(true);
  });

  it('a file from a newer version is refused, not mangled', () => {
    const future = { ...defaultProject(), schemaVersion: 99 };
    const r = migrateProject(future);
    expect(r.ok).toBe(false);
  });

  it('garbage is refused', () => {
    expect(migrateProject(null).ok).toBe(false);
    expect(migrateProject({ schemaVersion: 1 }).ok).toBe(false);
    expect(migrateProject('a sign').ok).toBe(false);
  });

  it('manual cuts round-trip through updateProject', () => {
    project.value = defaultProject();
    updateProject({ manualCuts: [{ glyphIndex: 0, axis: 'x', atMm: 80 }] });
    expect(project.value.manualCuts).toEqual([{ glyphIndex: 0, axis: 'x', atMm: 80 }]);
    const r = migrateProject(JSON.parse(JSON.stringify(project.value)));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.project.manualCuts.length).toBe(1);
  });
});
