import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startHealthLoops } from "./features/health/health-loops.js";
import { loadWorkerEnvOrExit } from "./infrastructure/env.js";
import { HttpEvolutionClient } from "./infrastructure/evolution/client.js";
import { createSupabaseHealthStore } from "./infrastructure/heartbeat.js";
import type { HealthStore, WorkerStore } from "./infrastructure/store.js";
import { createSupabaseWorkerStore } from "./infrastructure/supabase-store.js";
import { runWorkerLoop } from "./jobs/consumer.js";
import type { JobContext } from "./jobs/types.js";

// Worker entry - fail-closed env, adapters, health loops, then poll jobs until SIGINT/SIGTERM

// Default assets - location-help image shipped with the worker.
const defaultLocationHelpPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../assets/inspectoria/location-help.png",
);

// Worker version - reported in heartbeats (worker/package.json).
const WORKER_VERSION = (createRequire(import.meta.url)("../package.json") as { version: string }).version;

// effectiveSendModes - send mode per org read from org_settings (startup log only).
async function effectiveSendModes(health: HealthStore, store: WorkerStore): Promise<Record<string, string>> {
  const orgIds = [...new Set((await health.listLines()).map((line) => line.orgId))];
  const modes: Record<string, string> = {};
  for (const orgId of orgIds) modes[orgId] = (await store.getOrgSettings(orgId)).sendMode;
  return modes;
}

// main - build the job context from validated env, start health loops and run the job loop.
async function main() {
  const env = loadWorkerEnvOrExit();
  const store = createSupabaseWorkerStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const health = createSupabaseHealthStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const evolution = new HttpEvolutionClient(env.EVOLUTION_BASE_URL, env.EVOLUTION_API_KEY);

  const ctx: JobContext = {
    store,
    evolution,
    petRegistryEnabled: env.PET_REGISTRY_BOT_ENABLED,
    locationHelpImagePath: env.LOCATION_HELP_IMAGE_PATH ?? defaultLocationHelpPath,
  };

  const healthLoops = startHealthLoops({
    store: health,
    evolution,
    workerId: env.WORKER_ID,
    version: WORKER_VERSION,
    heartbeatMs: env.WORKER_HEARTBEAT_MS,
    statePollMs: env.EVOLUTION_STATE_POLL_MS,
  });

  const controller = new AbortController();
  process.on("SIGINT", () => controller.abort());
  process.on("SIGTERM", () => controller.abort());

  const sendModes = await effectiveSendModes(health, store).catch(() => ({}));
  console.log(
    JSON.stringify({ msg: "worker_started", workerId: env.WORKER_ID, version: WORKER_VERSION, sendModes }),
  );
  await runWorkerLoop(ctx, { pollMs: env.WORKER_POLL_MS, signal: controller.signal });
  healthLoops.stop();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
