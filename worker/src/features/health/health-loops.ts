import { redactText } from "@epuyen/shared";
import type { EvolutionClient } from "../../infrastructure/evolution/client.js";
import type { LineConnectionState } from "../../infrastructure/evolution/schemas.js";
import type { HealthStore } from "../../infrastructure/store.js";

// Health loop options - stores, worker identity and intervals (ms).
export type HealthLoopOptions = {
  store: HealthStore;
  evolution: Pick<EvolutionClient, "getConnectionState">;
  workerId: string;
  version: string;
  heartbeatMs: number;
  statePollMs: number;
};

// recordHeartbeats - one heartbeat per org that owns a line served by this worker.
export async function recordHeartbeats(options: HealthLoopOptions): Promise<void> {
  const lines = await options.store.listLines();
  const orgIds = [...new Set(lines.map((line) => line.orgId))];
  for (const orgId of orgIds) {
    await options.store.recordHeartbeat({
      orgId,
      workerId: options.workerId,
      version: options.version,
    });
  }
}

// pollConnectionStates - Evolution state per line; unreachable Evolution is stored as `unknown`.
export async function pollConnectionStates(options: HealthLoopOptions): Promise<void> {
  const lines = await options.store.listLines();
  for (const line of lines) {
    const state: LineConnectionState = await options.evolution
      .getConnectionState(line.instance)
      .catch(() => "unknown" as const);
    await options.store.recordLineConnectionState(line.id, state);
  }
}

// runSafely - a failed tick is logged by code only and never stops the loop.
async function runSafely(msg: string, tick: () => Promise<void>): Promise<void> {
  try {
    await tick();
  } catch (error) {
    const code = redactText(error instanceof Error ? error.message : String(error));
    console.error(JSON.stringify({ msg, code }));
  }
}

// startHealthLoops - heartbeat + connection poll now and on their intervals; returns a stop handle.
export function startHealthLoops(options: HealthLoopOptions): { stop: () => void } {
  const beat = () => void runSafely("heartbeat_failed", () => recordHeartbeats(options));
  const poll = () => void runSafely("connection_poll_failed", () => pollConnectionStates(options));

  beat();
  poll();
  const heartbeatTimer = setInterval(beat, options.heartbeatMs);
  const pollTimer = setInterval(poll, options.statePollMs);

  return {
    stop: () => {
      clearInterval(heartbeatTimer);
      clearInterval(pollTimer);
    },
  };
}
