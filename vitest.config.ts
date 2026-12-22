import { defineConfig } from 'vitest/config';

// Engine tests are pure TypeScript in Node — no DOM, no framework
// (TECH-PLAN §4.1). UI/browser behaviour is covered by Playwright.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
