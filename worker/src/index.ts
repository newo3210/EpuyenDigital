import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "./infrastructure/env.js";
import { HttpEvolutionClient } from "./infrastructure/evolution/client.js";
import {
  MemoryVisionClient,
  OpenAiCompatibleVisionClient,
} from "./infrastructure/llm/vision-client.js";
import { createSupabaseWorkerStore } from "./infrastructure/supabase-store.js";
import { runWorkerLoop } from "./jobs/consumer.js";
import type { JobContext } from "./jobs/types.js";

// Worker entry - poll jobs and dispatch registration handlers

const defaultLocationHelpPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../assets/inspectoria/location-help.png",
);

async function main() {
  const env = parseEnv(process.env);

  // Required adapters - in-memory fakes live under src/test only; missing config stops the worker.
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.EVOLUTION_BASE_URL || !env.EVOLUTION_API_KEY) {
    throw new Error(
      "WORKER_MISCONFIGURED: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, EVOLUTION_BASE_URL and EVOLUTION_API_KEY are required",
    );
  }
  const store = createSupabaseWorkerStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const evolution = new HttpEvolutionClient(env.EVOLUTION_BASE_URL, env.EVOLUTION_API_KEY);

  const vision =
    env.LLM_VISION_API_KEY && env.LLM_VISION_BASE_URL
      ? new OpenAiCompatibleVisionClient({
          baseUrl: env.LLM_VISION_BASE_URL,
          apiKey: env.LLM_VISION_API_KEY,
          model: env.LLM_VISION_MODEL,
          timeoutMs: env.LLM_VISION_TIMEOUT_MS,
        })
      : new MemoryVisionClient(() => ({
          summary: "pending",
          colors: [],
          markings: [],
          notableFeatures: [],
        }));

  const ctx: JobContext = {
    store,
    evolution,
    vision,
    petRegistryEnabled: env.PET_REGISTRY_BOT_ENABLED,
    defaultSendMode: env.SEND_MODE,
    defaultAllowlist: env.ALLOWLIST_PHONES,
    locationHelpImagePath: env.LOCATION_HELP_IMAGE_PATH ?? defaultLocationHelpPath,
  };

  const controller = new AbortController();
  process.on("SIGINT", () => controller.abort());
  process.on("SIGTERM", () => controller.abort());

  // eslint-disable-next-line no-console
  console.log(
    JSON.stringify({
      msg: "worker_started",
      sendMode: env.SEND_MODE,
      linePhone: env.INSPECTORIA_DISPLAY_PHONE,
    }),
  );

  await runWorkerLoop(ctx, { pollMs: env.WORKER_POLL_MS, signal: controller.signal });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
