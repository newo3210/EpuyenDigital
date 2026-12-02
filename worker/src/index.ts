import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "@epuyen/shared";
import { HttpEvolutionClient, MemoryEvolutionClient } from "./infrastructure/evolution/client.js";
import { OpenAiCompatibleChatClient } from "./infrastructure/llm/chat-client.js";
import { OpenAiCompatibleEmbeddingClient } from "./infrastructure/llm/embedding-client.js";
import {
  MemoryVisionClient,
  OpenAiCompatibleVisionClient,
} from "./infrastructure/llm/vision-client.js";
import { MemoryWorkerStore } from "./infrastructure/memory-store.js";
import { createSupabaseWorkerStore } from "./infrastructure/supabase-store.js";
import { runWorkerLoop } from "./jobs/consumer.js";
import type { JobContext } from "./jobs/types.js";
import type { WorkerStore } from "./infrastructure/store.js";

// Worker entry - poll jobs and dispatch registration handlers

const defaultLocationHelpPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../assets/inspectoria/location-help.png",
);

async function main() {
  const env = parseEnv(process.env);
  const store: WorkerStore =
    env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
      ? createSupabaseWorkerStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
      : new MemoryWorkerStore();
  // SQL-backed store when SUPABASE_* is set; otherwise in-memory for local dry runs.

  const evolution =
    env.EVOLUTION_BASE_URL && env.EVOLUTION_API_KEY
      ? new HttpEvolutionClient(env.EVOLUTION_BASE_URL, env.EVOLUTION_API_KEY)
      : new MemoryEvolutionClient();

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

  const chatBaseUrl = env.LLM_CHAT_BASE_URL;
  const chatApiKey = env.LLM_CHAT_API_KEY;
  const embeddingBaseUrl = env.LLM_EMBEDDING_BASE_URL ?? chatBaseUrl;
  const embeddingApiKey = env.LLM_EMBEDDING_API_KEY ?? chatApiKey;
  const chat =
    chatBaseUrl && chatApiKey
      ? new OpenAiCompatibleChatClient({
          baseUrl: chatBaseUrl,
          apiKey: chatApiKey,
          model: env.LLM_CHAT_MODEL,
          timeoutMs: env.LLM_CHAT_TIMEOUT_MS,
          responseFormat: env.LLM_CHAT_RESPONSE_FORMAT,
        })
      : null;
  const embedding =
    embeddingBaseUrl && embeddingApiKey
      ? new OpenAiCompatibleEmbeddingClient({
          baseUrl: embeddingBaseUrl,
          apiKey: embeddingApiKey,
          model: env.LLM_EMBEDDING_MODEL,
          timeoutMs: env.LLM_EMBEDDING_TIMEOUT_MS,
        })
      : null;

  const ctx: JobContext = {
    store,
    evolution,
    vision,
    petRegistryEnabled: env.PET_REGISTRY_BOT_ENABLED,
    defaultSendMode: env.SEND_MODE,
    defaultAllowlist: env.ALLOWLIST_PHONES,
    locationHelpImagePath: env.LOCATION_HELP_IMAGE_PATH ?? defaultLocationHelpPath,
    mesaBotEnabled: env.MESA_BOT_ENABLED,
    botKillSwitch: env.BOT_KILL_SWITCH,
    chat,
    embedding,
    chatModel: env.LLM_CHAT_MODEL,
    embeddingModel: env.LLM_EMBEDDING_MODEL,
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
