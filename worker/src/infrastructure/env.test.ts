import { describe, expect, it, vi } from "vitest";
import { WorkerEnvError, loadWorkerEnvOrExit, parseWorkerEnv, workerEnvSchema } from "./env.js";

// Fixtures - a complete worker env (fake values) and the required variable names.
const REQUIRED = {
  SUPABASE_URL: "http://127.0.0.1:54321",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-fake",
  EVOLUTION_BASE_URL: "http://127.0.0.1:8080",
  EVOLUTION_API_KEY: "evolution-fake",
};
const REQUIRED_NAMES = Object.keys(REQUIRED) as (keyof typeof REQUIRED)[];

// Parsing - required variables, defaults and coercion.
describe("parseWorkerEnv", () => {
  it("parses a complete env and applies defaults", () => {
    const env = parseWorkerEnv(REQUIRED, { hostname: "pc-inspectoria" });

    expect(env).toEqual({
      ...REQUIRED,
      WORKER_ID: "pc-inspectoria",
      LOCATION_HELP_IMAGE_PATH: undefined,
      WORKER_POLL_MS: 1000,
      WORKER_HEARTBEAT_MS: 30_000,
      EVOLUTION_STATE_POLL_MS: 60_000,
      PET_REGISTRY_BOT_ENABLED: true,
    });
  });

  it("coerces numeric intervals and the bot flag", () => {
    const env = parseWorkerEnv(
      {
        ...REQUIRED,
        WORKER_ID: "worker-1",
        WORKER_POLL_MS: "250",
        WORKER_HEARTBEAT_MS: "10000",
        EVOLUTION_STATE_POLL_MS: "5000",
        PET_REGISTRY_BOT_ENABLED: "false",
      },
      { hostname: "ignored" },
    );

    expect(env).toMatchObject({
      WORKER_ID: "worker-1",
      WORKER_POLL_MS: 250,
      WORKER_HEARTBEAT_MS: 10_000,
      EVOLUTION_STATE_POLL_MS: 5000,
      PET_REGISTRY_BOT_ENABLED: false,
    });
  });

  it.each(REQUIRED_NAMES)("names %s when it is missing", (name) => {
    const source: Record<string, string | undefined> = { ...REQUIRED };
    delete source[name];

    expect(() => parseWorkerEnv(source)).toThrow(WorkerEnvError);
    try {
      parseWorkerEnv(source);
    } catch (error) {
      expect((error as WorkerEnvError).variables).toEqual([name]);
    }
  });

  it("treats empty values as missing and names every offender", () => {
    try {
      parseWorkerEnv({ ...REQUIRED, SUPABASE_SERVICE_ROLE_KEY: " ", EVOLUTION_API_KEY: "" });
      expect.unreachable();
    } catch (error) {
      expect((error as WorkerEnvError).variables).toEqual(["SUPABASE_SERVICE_ROLE_KEY", "EVOLUTION_API_KEY"]);
    }
  });

  it("names an invalid URL", () => {
    expect(() => parseWorkerEnv({ ...REQUIRED, EVOLUTION_BASE_URL: "not a url" })).toThrow(
      /EVOLUTION_BASE_URL/,
    );
  });
});

// Removed variables - send mode, allowlist, webhook secret, line identity and LLM image analysis are not worker config.
describe("workerEnvSchema", () => {
  const REMOVED = [
    "SEND_MODE",
    "ALLOWLIST_PHONES",
    "WEBHOOK_SECRET",
    "INSPECTORIA_DISPLAY_PHONE",
    "EVOLUTION_INSTANCE",
    "LLM_VISION_PROVIDER",
    "LLM_VISION_MODEL",
    "LLM_VISION_BASE_URL",
    "LLM_VISION_API_KEY",
    "LLM_VISION_TIMEOUT_MS",
  ];

  it("has no removed variables in its shape", () => {
    const keys = Object.keys(workerEnvSchema.shape);
    expect(keys.filter((key) => REMOVED.includes(key) || key.startsWith("LLM_VISION_"))).toEqual([]);
  });

  it("ignores removed variables present in the process env", () => {
    const env = parseWorkerEnv({ ...REQUIRED, SEND_MODE: "production", LLM_VISION_API_KEY: "x" });
    expect(env).not.toHaveProperty("SEND_MODE");
    expect(env).not.toHaveProperty("LLM_VISION_API_KEY");
  });
});

// Boot - fail closed: print only variable names and exit 1.
describe("loadWorkerEnvOrExit", () => {
  it("prints the missing names (never values) and exits with code 1", () => {
    const printError = vi.fn();
    const exit = vi.fn(() => {
      throw new Error("exit");
    }) as unknown as (code: number) => never;

    expect(() =>
      loadWorkerEnvOrExit({ ...REQUIRED, EVOLUTION_API_KEY: "" }, { printError, exit }),
    ).toThrow("exit");
    expect(exit).toHaveBeenCalledWith(1);
    expect(printError).toHaveBeenCalledWith(
      "Missing or invalid worker environment variables: EVOLUTION_API_KEY",
    );
    expect(JSON.stringify(printError.mock.calls)).not.toContain("service-role-fake");
  });

  it("returns the parsed env when complete", () => {
    const exit = vi.fn() as unknown as (code: number) => never;
    expect(loadWorkerEnvOrExit(REQUIRED, { printError: vi.fn(), exit }).EVOLUTION_BASE_URL).toBe(
      REQUIRED.EVOLUTION_BASE_URL,
    );
    expect(exit).not.toHaveBeenCalled();
  });
});
