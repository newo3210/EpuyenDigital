import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { LineConnectionState } from "./evolution/schemas.js";
import type { HealthLine, HealthStore } from "./store.js";

// createSupabaseHealthStore - service-role client for heartbeat / connection-state functions.
export function createSupabaseHealthStore(url: string, serviceRoleKey: string): HealthStore {
  const client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return new SupabaseHealthStore(client);
}

// SupabaseHealthStore - `record_worker_heartbeat` / `record_line_connection_state` RPCs (service role only).
class SupabaseHealthStore implements HealthStore {
  constructor(private readonly client: SupabaseClient) {}

  async listLines(): Promise<HealthLine[]> {
    const { data, error } = await this.client
      .from("whatsapp_lines")
      .select("id, org_id, evolution_instance");
    if (error) throw error;
    return (data ?? []).map((row) => ({
      id: row.id as string,
      orgId: row.org_id as string,
      instance: row.evolution_instance as string,
    }));
  }

  async recordHeartbeat(params: { orgId: string; workerId: string; version: string }) {
    const { error } = await this.client.rpc("record_worker_heartbeat", {
      p_worker_id: params.workerId,
      p_org_id: params.orgId,
      p_version: params.version,
    });
    if (error) throw error;
  }

  async recordLineConnectionState(lineId: string, state: LineConnectionState) {
    const { error } = await this.client.rpc("record_line_connection_state", {
      p_line_id: lineId,
      p_state: state,
    });
    if (error) throw error;
  }
}
