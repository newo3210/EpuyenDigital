import type { JobPayload } from "@epuyen/shared";
import type { EvolutionClient } from "../infrastructure/evolution/client.js";
import type { WorkerStore } from "../infrastructure/store.js";

// Job context - dependencies injected into handlers; send mode comes only from org_settings (D10)
export type JobContext = {
  store: WorkerStore;
  evolution: EvolutionClient;
  petRegistryEnabled: boolean;
  /** Absolute path to location-help PNG (env LOCATION_HELP_IMAGE_PATH or default asset) */
  locationHelpImagePath?: string;
};

// Job meta - claimed job identity, used for idempotent side effects (`job:<id>` external ids).
export type JobMeta = {
  jobId: string;
};

export type JobHandler = (payload: JobPayload, ctx: JobContext, meta: JobMeta) => Promise<void>;

// Final-failure hook - runs once after a job is marked failed for good (no more retries).
export type JobFinalFailureHandler = (
  payload: JobPayload,
  ctx: JobContext,
  errorCode: string,
  meta: JobMeta,
) => Promise<void>;

export type JobRow = {
  id: string;
  job_type: string;
  payload: JobPayload;
  attempts: number;
  max_attempts: number;
};
