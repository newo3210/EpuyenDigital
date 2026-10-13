import type { LineConnectionState } from "../infrastructure/evolution/schemas.js";
import type { HealthLine, HealthStore } from "../infrastructure/store.js";

// MemoryHealthStore - records heartbeats and connection states; can fail on demand.
export class MemoryHealthStore implements HealthStore {
  lines: HealthLine[] = [
    {
      id: "00000000-0000-4000-8000-000000000002",
      orgId: "00000000-0000-4000-8000-000000000001",
      instance: "inspectoria",
    },
  ];
  heartbeats: Array<{ orgId: string; workerId: string; version: string }> = [];
  connectionStates: Array<{ lineId: string; state: LineConnectionState }> = [];
  /** When set, recordHeartbeat throws this error (database unreachable). */
  heartbeatError: Error | null = null;

  async listLines() {
    return this.lines;
  }

  async recordHeartbeat(params: { orgId: string; workerId: string; version: string }) {
    if (this.heartbeatError) throw this.heartbeatError;
    this.heartbeats.push(params);
  }

  async recordLineConnectionState(lineId: string, state: LineConnectionState) {
    this.connectionStates.push({ lineId, state });
  }
}
