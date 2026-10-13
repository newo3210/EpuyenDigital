import type {
  InboundMessage,
  InboundStore,
  PersistResult,
  ProcessInboundJob,
} from '@/features/whatsapp-inbound/ingest-event';
import type { InboundLine, WebhookStamp } from '@/infrastructure/repositories/lines';

// MemoryInboundStore - in-memory fake of the webhook store port for unit tests.
export class MemoryInboundStore implements InboundStore {
  // Recorded state - lines by instance, messages by line+external id, jobs, stamps and consumes.
  lines = new Map<string, InboundLine>();
  messages = new Map<string, InboundMessage & { id: string }>();
  jobs: ProcessInboundJob[] = [];
  stamps: { lineId: string; stamp: WebhookStamp }[] = [];
  consumed: string[] = [];
  failPersist: Error | null = null;

  // Port implementation - mirrors the Supabase adapter semantics (idempotent on line+external id).
  async findLineByInstance(instance: string): Promise<InboundLine | null> {
    return this.lines.get(instance) ?? null;
  }

  async stampWebhook(lineId: string, stamp: WebhookStamp): Promise<void> {
    this.stamps.push({ lineId, stamp });
  }

  async consumePreviousSecret(lineId: string): Promise<void> {
    this.consumed.push(lineId);
  }

  async persistMessage(message: InboundMessage): Promise<PersistResult> {
    if (this.failPersist) throw this.failPersist;
    const key = `${message.lineId}:${message.externalId}`;
    const existing = this.messages.get(key);
    if (existing) return { status: 'duplicate', messageId: existing.id };
    const id = crypto.randomUUID();
    this.messages.set(key, { ...message, id });
    return { status: 'inserted', messageId: id };
  }

  async enqueueProcessInbound(job: ProcessInboundJob): Promise<void> {
    this.jobs.push(job);
  }

  // Test helpers - first stored message and all stored messages.
  get storedMessages(): (InboundMessage & { id: string })[] {
    return [...this.messages.values()];
  }
}
