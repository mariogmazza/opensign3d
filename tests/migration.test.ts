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
