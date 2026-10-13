import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadWorkerEnvOrExit } from "./infrastructure/env.js";
import { HttpEvolutionClient } from "./infrastructure/evolution/client.js";
import { MemoryVisionClient } from "./infrastructure/llm/vision-client.js";
import { createSupabaseWorkerStore } from "./infrastructure/supabase-store.js";
import { runWorkerLoop } from "./jobs/consumer.js";
import type { JobContext } from "./jobs/types.js";

// Worker entry - fail-closed env, adapters, then poll jobs until SIGINT/SIGTERM

// Default assets - location-help image shipped with the worker.
const defaultLocationHelpPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../assets/inspectoria/location-help.png",
);

// main - build the job context from validated env and run the loop.
async function main() {
  const env = loadWorkerEnvOrExit();
  const store = createSupabaseWorkerStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const evolution = new HttpEvolutionClient(env.EVOLUTION_BASE_URL, env.EVOLUTION_API_KEY);

  const ctx: JobContext = {
    store,
    evolution,
    vision: new MemoryVisionClient(() => ({ summary: "pending", colors: [], markings: [], notableFeatures: [] })),
    petRegistryEnabled: env.PET_REGISTRY_BOT_ENABLED,
    defaultSendMode: "dry_run",
    defaultAllowlist: [],
    locationHelpImagePath: env.LOCATION_HELP_IMAGE_PATH ?? defaultLocationHelpPath,
  };

  const controller = new AbortController();
  process.on("SIGINT", () => controller.abort());
  process.on("SIGTERM", () => controller.abort());

  console.log(JSON.stringify({ msg: "worker_started", workerId: env.WORKER_ID }));
  await runWorkerLoop(ctx, { pollMs: env.WORKER_POLL_MS, signal: controller.signal });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
