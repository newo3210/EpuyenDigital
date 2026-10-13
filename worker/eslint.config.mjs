import tseslint from 'typescript-eslint';

// Test-only modules - in-memory fakes and fixtures never reach production code.
const testOnlyImports = {
  files: ['**/*.ts'],
  ignores: ['**/*.test.ts', 'src/test/**', 'vitest.config.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/test/**'],
            message: 'Test-only modules (fakes, fixtures) must not be imported by non-test code.',
          },
        ],
      },
    ],
  },
};

// Lint rules - TypeScript recommended set for the Node job consumer.
export default tseslint.config(...tseslint.configs.recommended, testOnlyImports);
