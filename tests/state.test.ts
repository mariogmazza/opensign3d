import { describe, it, expect } from 'vitest';
import {
  defaultProject,
  clampLetterHeight,
  clampDepth,
  project,
  updateProject,
} from '../src/state/project';

describe('project state defaults (TECH-PLAN §3.1)', () => {
  it('defaultProject carries the spec defaults', () => {
    const p = defaultProject();
    expect(p.schemaVersion).toBe(1);
    expect(p.text).toBe('OPEN');
    expect(p.fontId).toBe('anton');
    expect(p.letterHeightMm).toBe(150);
    expect(p.voltage).toBe(12);
    expect(p.environment).toBe('indoor');
    expect(p.material).toBe('petg');
    expect(p.lightingMode).toBe('front');
    expect(p.colors.face).toMatch(/^#/);
    expect(p.id.length).toBeGreaterThan(0);
  });

  it('defaultProject uses the deep-link text when given', () => {
    expect(defaultProject('CAFE').text).toBe('CAFE');
  });

  it('clampLetterHeight enforces 50–400 in 5mm steps', () => {
    expect(clampLetterHeight(30)).toBe(50);
    expect(clampLetterHeight(1000)).toBe(400);
    expect(clampLetterHeight(153)).toBe(155);
    expect(clampLetterHeight(Number.NaN)).toBe(150);
  });

  it('clampDepth enforces 24–120 in 2mm steps', () => {
    expect(clampDepth(10)).toBe(24);
    expect(clampDepth(500)).toBe(120);
    expect(clampDepth(41)).toBe(42);
  });

  it('updateProject patches one field and keeps the rest', () => {
    project.value = defaultProject();
    updateProject({ text: 'CAFE' });
    expect(project.value.text).toBe('CAFE');
    expect(project.value.letterHeightMm).toBe(150);
    expect(project.value.fontId).toBe('anton');
  });
});
