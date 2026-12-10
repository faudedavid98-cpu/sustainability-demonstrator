import { defineConfig } from 'vitest/config';

// One test run for all workspaces: core and app.
export default defineConfig({
  test: {
    include: ['packages/*/src/**/*.test.ts', 'app/src/**/*.test.ts'],
  },
});
