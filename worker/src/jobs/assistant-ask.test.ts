import { describe, expect, it } from "vitest";
import { MemoryEvolutionClient } from "../infrastructure/evolution/client.js";
import { MemoryWorkerStore } from "../infrastructure/memory-store.js";
import { MemoryVisionClient } from "../infrastructure/llm/vision-client.js";
import { handleAssistantAsk } from "./assistant-ask.js";
import type { JobContext } from "./types.js";

function ctx(store: MemoryWorkerStore): JobContext {
  return {
    store,
    evolution: new MemoryEvolutionClient(),
    vision: new MemoryVisionClient(() => ({ summary: "ok", colors: [], markings: [], notableFeatures: [] })),
    petRegistryEnabled: false,
    defaultSendMode: "dry_run",
    defaultAllowlist: [],
    chat: null,
  };
}

describe("handleAssistantAsk", () => {
  it("returns an operator draft and does not enqueue WhatsApp", async () => {
    const store = new MemoryWorkerStore();
    const actorUserId = crypto.randomUUID();
    store.knowledgeHits.push({
      chunkId: crypto.randomUUID(),
      documentId: crypto.randomUUID(),
      title: "Protocolo",
      content: "Pasos de inspeccion edilicia para el personal.",
      score: 0.9,
      visibility: "internal",
      citizenUse: "none",
      internalUse: "share_cross_area",
      areaId: "11111111-1111-4111-8111-111111111111",
      shareWithAreaIds: ["22222222-2222-4222-8222-222222222222"],
      isActive: true,
    });

    const result = await handleAssistantAsk(
      {
        type: "assistant_ask",
        orgId: store.line.orgId,
        actorUserId,
        question: "inspeccion edilicia",
        actorAreaIds: ["22222222-2222-4222-8222-222222222222"],
        actorIsAdmin: false,
      },
      ctx(store),
    );

    expect(result.audience).toBe("operator");
    expect(result.enqueueWhatsApp).toBe(false);
    expect(result.answerText.length).toBeGreaterThan(0);
    expect(store.botRuns[0]?.audience).toBe("operator");
    expect(store.jobs.filter((job) => job.payload.type === "send_outbound")).toHaveLength(0);
  });

  it("does not invent an answer when retrieval is empty", async () => {
    const store = new MemoryWorkerStore();
    const result = await handleAssistantAsk(
      {
        type: "assistant_ask",
        orgId: store.line.orgId,
        actorUserId: crypto.randomUUID(),
        question: "tramite inexistente",
        actorAreaIds: [],
        actorIsAdmin: false,
      },
      ctx(store),
    );
    expect(result.decision).toBe("handoff");
    expect(result.answerText).toContain("No hay información oficial suficiente");
    expect(result.proposedAttachDocumentIds).toEqual([]);
  });

  it("may draft from a published operational card", async () => {
    const store = new MemoryWorkerStore();
    store.operatorCards.push({
      chunkId: crypto.randomUUID(),
      documentId: crypto.randomUUID(),
      title: "Inspeccion",
      content: "inspeccion edilicia requiere acta firmada.",
      score: 0.91,
      visibility: "internal",
      citizenUse: "none",
      internalUse: "cite",
      areaId: "11111111-1111-4111-8111-111111111111",
      isActive: true,
    });
    const result = await handleAssistantAsk(
      {
        type: "assistant_ask",
        orgId: store.line.orgId,
        actorUserId: crypto.randomUUID(),
        question: "inspeccion edilicia",
        actorAreaIds: ["11111111-1111-4111-8111-111111111111"],
        actorIsAdmin: false,
      },
      ctx(store),
    );
    expect(result.answerText).toContain("acta firmada");
  });

  it("does not draft again when the panel already recorded the run", async () => {
    const store = new MemoryWorkerStore();
    const result = await handleAssistantAsk(
      {
        type: "assistant_ask",
        orgId: store.line.orgId,
        actorUserId: crypto.randomUUID(),
        question: "inspeccion edilicia",
        actorAreaIds: [],
        actorIsAdmin: false,
        recordedRunId: crypto.randomUUID(),
      },
      ctx(store),
    );
    expect(result.enqueueWhatsApp).toBe(false);
    expect(store.botRuns).toHaveLength(0);
    expect(store.jobs.filter((job) => job.payload.type === "send_outbound")).toHaveLength(0);
  });
});
