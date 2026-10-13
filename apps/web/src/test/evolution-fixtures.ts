import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Fixture location - sanitized Evolution v2.3.7 webhook bodies captured in spike 6.1.
const FIXTURE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'evolution');

export type EvolutionFixtureName =
  | 'messages-upsert-text'
  | 'messages-upsert-image'
  | 'messages-upsert-location'
  | 'messages-upsert-from-me'
  | 'messages-upsert-group'
  | 'connection-update';

// loadEvolutionFixture - fresh deep copy per call so tests can mutate freely.
export function loadEvolutionFixture(name: EvolutionFixtureName): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(FIXTURE_DIR, `${name}.json`), 'utf8')) as Record<string, unknown>;
}
