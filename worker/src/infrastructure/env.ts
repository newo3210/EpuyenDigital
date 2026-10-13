import os from "node:os";
import { z } from "zod";

// Raw env input - process.env or any plain record of optional strings.
type EnvSource = Record<string, string | undefined>;

// Field builders - empty values count as missing; intervals are positive integers in ms.
const requiredString = z.string().trim().min(1);
const requiredUrl = requiredString.url();
const intervalMs = (fallback: number) => z.coerce.number().int().positive().default(fallback);

// Worker env schema - only Supabase service access, Evolution access and loop tuning (send mode lives in org_settings).
export const workerEnvSchema = z.object({
  SUPABASE_URL: requiredUrl,
  SUPABASE_SERVICE_ROLE_KEY: requiredString,
  EVOLUTION_BASE_URL: requiredUrl,
  EVOLUTION_API_KEY: requiredString,
  WORKER_ID: z.string().trim().min(1).max(100).optional(),
  LOCATION_HELP_IMAGE_PATH: z.string().trim().min(1).optional(),
  WORKER_POLL_MS: intervalMs(1000),
  WORKER_HEARTBEAT_MS: intervalMs(30_000),
  EVOLUTION_STATE_POLL_MS: intervalMs(60_000),
  PET_REGISTRY_BOT_ENABLED: z
    .string()
    .optional()
    .transform((value) => value !== "false" && value !== "0"),
});

export type WorkerEnv = Omit<z.infer<typeof workerEnvSchema>, "WORKER_ID"> & { WORKER_ID: string };

// Missing env error - carries only variable names (never values) for the boot message.
export class WorkerEnvError extends Error {
  readonly variables: string[];

  constructor(variables: string[]) {
    super(`Missing or invalid worker environment variables: ${variables.join(", ")}`);
    this.name = "WorkerEnvError";
    this.variables = variables;
  }
}

// parseWorkerEnv - validate and default; WORKER_ID falls back to the host name.
export function parseWorkerEnv(
  source: EnvSource = process.env,
  defaults: { hostname: string } = { hostname: os.hostname() },
): WorkerEnv {
  const result = workerEnvSchema.safeParse(source);
  if (!result.success) {
    throw new WorkerEnvError([...new Set(result.error.issues.map((issue) => String(issue.path[0])))]);
  }
  return { ...result.data, WORKER_ID: result.data.WORKER_ID ?? defaults.hostname };
}

// Boot IO - stderr printer and process exit, injectable for tests.
export type BootIo = { printError: (message: string) => void; exit: (code: number) => never };

// loadWorkerEnvOrExit - fail closed at boot: print the offending names and exit 1.
export function loadWorkerEnvOrExit(
  source: EnvSource = process.env,
  io: BootIo = { printError: (message) => console.error(message), exit: (code) => process.exit(code) },
): WorkerEnv {
  try {
    return parseWorkerEnv(source);
  } catch (error) {
    if (!(error instanceof WorkerEnvError)) throw error;
    io.printError(error.message);
    return io.exit(1);
  }
}
