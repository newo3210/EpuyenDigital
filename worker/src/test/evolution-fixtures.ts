import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Fixture location - sanitized Evolution v2.3.7 responses captured in task 6.1.
const fixturesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "evolution");

// loadEvolutionResponse - parse a worker Evolution fixture by file stem.
export function loadEvolutionResponse(name: string): unknown {
  return JSON.parse(readFileSync(path.join(fixturesDir, `${name}.json`), "utf8"));
}
