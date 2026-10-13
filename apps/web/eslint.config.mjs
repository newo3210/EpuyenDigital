import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FlatCompat } from '@eslint/eslintrc';

// Legacy config bridge - eslint-config-next 15 ships eslintrc presets.
const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

// Test-only modules - in-memory fakes and fixtures never reach production code.
const testOnlyImports = {
  files: ['**/*.{ts,tsx}'],
  ignores: ['**/*.test.{ts,tsx}', 'src/test/**', 'vitest.setup.ts', 'vitest.config.ts'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['**/test/**', '@/test/*', '@/test'],
            message: 'Test-only modules (fakes, fixtures) must not be imported by non-test code.',
          },
        ],
      },
    ],
  },
};

// Lint rules - Next core web vitals + TypeScript presets, ignoring build output.
const eslintConfig = [
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  testOnlyImports,
  { ignores: ['node_modules/**', '.next/**', 'out/**', 'build/**', 'next-env.d.ts'] },
];

export default eslintConfig;
