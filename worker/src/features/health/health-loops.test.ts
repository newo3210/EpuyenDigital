import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EvolutionError } from "../../infrastructure/evolution/errors.js";
import { MemoryEvolutionClient } from "../../test/memory-evolution-client.js";
import { MemoryHealthStore } from "../../test/memory-health-store.js";
import { startHealthLoops, type HealthLoopOptions } from "./health-loops.js";

// Fixtures - default intervals from the worker env (heartbeat 30 s, connection poll 60 s).
const HEARTBEAT_MS = 30_000;
const STATE_POLL_MS = 60_000;
const LINE_ID = "00000000-0000-4000-8000-000000000002";

// makeOptions - loop options over memory fakes.
function makeOptions(store: MemoryHealthStore, evolution: MemoryEvolutionClient): HealthLoopOptions {
  return {
    store,
    evolution,
    workerId: "pc-epuyen",
    version: "1.2.3",
    heartbeatMs: HEARTBEAT_MS,
    statePollMs: STATE_POLL_MS,
  };
}

let stop: (() => void) | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  stop?.();
  stop = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// Heartbeat - one row per org at start and on every interval.
describe("worker heartbeat", () => {
  it("writes a heartbeat at start and every 30 s with worker id and version", async () => {
    const store = new MemoryHealthStore();
    stop = startHealthLoops(makeOptions(store, new MemoryEvolutionClient())).stop;

    await vi.advanceTimersByTimeAsync(0);
    expect(store.heartbeats).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 3);

    expect(store.heartbeats).toHaveLength(4);
    expect(store.heartbeats[0]).toEqual({
      orgId: "00000000-0000-4000-8000-000000000001",
      workerId: "pc-epuyen",
      version: "1.2.3",
    });
  });

  it("keeps beating after a failed heartbeat write", async () => {
    const store = new MemoryHealthStore();
    store.heartbeatError = new Error("DB_DOWN");
    stop = startHealthLoops(makeOptions(store, new MemoryEvolutionClient())).stop;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
    store.heartbeatError = null;

    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);

    expect(store.heartbeats).toHaveLength(1);
  });

  it("stops all timers on stop()", async () => {
    const store = new MemoryHealthStore();
    const handle = startHealthLoops(makeOptions(store, new MemoryEvolutionClient()));
    await vi.advanceTimersByTimeAsync(0);
    handle.stop();

    await vi.advanceTimersByTimeAsync(STATE_POLL_MS * 3);

    expect(store.heartbeats).toHaveLength(1);
    expect(store.connectionStates).toHaveLength(1);
  });
});

// Connection poll - Evolution state stored on the line every 60 s.
describe("connection state poll", () => {
  it("stores the Evolution state for each line at start and every 60 s", async () => {
    const store = new MemoryHealthStore();
    const evolution = new MemoryEvolutionClient();
    evolution.connectionState = "connecting";
    stop = startHealthLoops(makeOptions(store, evolution)).stop;

    await vi.advanceTimersByTimeAsync(0);
    evolution.connectionState = "connected";
    await vi.advanceTimersByTimeAsync(STATE_POLL_MS);

    expect(store.connectionStates).toEqual([
      { lineId: LINE_ID, state: "connecting" },
      { lineId: LINE_ID, state: "connected" },
    ]);
  });

  it("Evolution down → state unknown, heartbeat stays fresh and the loop survives", async () => {
    const store = new MemoryHealthStore();
    const evolution = new MemoryEvolutionClient();
    vi.spyOn(evolution, "getConnectionState").mockRejectedValue(new EvolutionError("EVOLUTION_NETWORK"));
    stop = startHealthLoops(makeOptions(store, evolution)).stop;

    await vi.advanceTimersByTimeAsync(STATE_POLL_MS * 2);

    expect(store.connectionStates.map((s) => s.state)).toEqual(["unknown", "unknown", "unknown"]);
    expect(store.heartbeats).toHaveLength(5);
  });
});
