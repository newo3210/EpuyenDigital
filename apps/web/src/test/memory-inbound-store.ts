import type { EvolutionWebhook, JobPayload } from "@epuyen/shared";
import type {
  InboundStore,
  LineContext,
  PersistResult,
} from "@/features/whatsapp-inbound/ingest-event";

// MemoryInboundStore - in-memory fake for webhook unit tests
export class MemoryInboundStore implements InboundStore {
  lines = new Map<string, LineContext>();
  messages = new Map<
    string,
    { id: string; event: EvolutionWebhook; direction: "inbound" | "outbound" }
  >();
  jobs: JobPayload[] = [];

  async findLineByInstance(instance: string): Promise<LineContext | null> {
    return this.lines.get(instance) ?? null;
  }

  async persistInbound(params: {
    line: LineContext;
    event: EvolutionWebhook;
  }): Promise<PersistResult> {
    const key = `${params.line.lineId}:${params.event.externalId}`;
    const existing = this.messages.get(key);
    if (existing) {
      return { status: "duplicate", messageId: existing.id };
    }
    const id = crypto.randomUUID();
    const direction = params.event.fromMe ? "outbound" : "inbound";
    this.messages.set(key, { id, event: params.event, direction });
    return { status: "inserted", messageId: id };
  }

  async enqueueJob(payload: JobPayload): Promise<void> {
    this.jobs.push(payload);
  }
}
