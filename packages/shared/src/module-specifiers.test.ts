import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Source walker - every .ts file under packages/shared/src (tests included).
const SRC_DIR = path.dirname(fileURLToPath(import.meta.url));

function listTsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listTsFiles(full);
    return entry.name.endsWith('.ts') ? [full] : [];
  });
}

// Module specifiers - the package ships TS source, so Next/Turbopack (incl. the edge middleware bundle) needs extensionless relative imports.
describe('shared module specifiers', () => {
  it('uses no ".js" suffix on relative imports', () => {
    const offenders = listTsFiles(SRC_DIR).flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/from\s+['"](\.{1,2}\/[^'"]+)\.js['"]/g)].map(
        (match) => `${path.relative(SRC_DIR, file)} -> ${match[1]}.js`,
      ),
    );
    expect(offenders).toEqual([]);
  });
});
