import { defineProject } from 'vitest/config';

// Worker test project - job handlers and infrastructure adapters in a Node environment.
export default defineProject({
  test: {
    name: 'worker',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
