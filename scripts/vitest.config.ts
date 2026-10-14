import { defineProject } from 'vitest/config';

// Ops scripts test project - pure planning and request builders in a Node environment.
export default defineProject({
  test: {
    name: 'scripts',
    environment: 'node',
    include: ['**/*.test.{ts,mjs}'],
  },
});
