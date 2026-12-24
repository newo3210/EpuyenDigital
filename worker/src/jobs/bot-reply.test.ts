import { describe, expect, it } from "vitest";
import { MemoryEvolutionClient } from "../infrastructure/evolution/client.js";
import { MemoryVisionClient } from "../infrastructure/llm/vision-client.js";
import { MemoryWorkerStore } from "../infrastructure/memory-store.js";
import { handleBotReply } from "./bot-reply.js";
import type { JobContext } from "./types.js";

function ctx(store: MemoryWorkerStore): JobContext {
  return {
    store,
    evolution: new MemoryEvolutionClient(),
    vision: new MemoryVisionClient(() => ({
      summary: "ok",
      colors: [],
      markings: [],
      notableFeatures: [],
    })),
    petRegistryEnabled: true,
    defaultSendMode: "dry_run",
    defaultAllowlist: [],
    mesaBotEnabled: true,
    botKillSwitch: false,
  };
}

describe("handleBotReply", () => {
  it("stays silent when an open pet session exists and still records the run", async () => {
    const store = new MemoryWorkerStore();
    const messageId = crypto.randomUUID();
    const conversationId = crypto.randomUUID();
    store.seedMessage({
      id: messageId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000000",
      kind: "text",
      body: "hola",
      mediaUrl: null,
      mediaMime: null,
      latitude: null,
      longitude: null,
      storagePath: null,
    });
    store.seedConversation({
      id: conversationId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000000",
      ownerUserId: null,
      botState: "active",
      privacyNoticeSentAt: new Date().toISOString(),
      handoffAckSentAt: null,
      botAwaitingClarification: false,
    });
    store.seedSession({ phone: "5492944000000", step: "animal_name" });

    await handleBotReply(
      {
        type: "bot_reply",
        messageId,
        conversationId,
        lineId: store.line.id,
        orgId: store.line.orgId,
      },
      ctx(store),
    );

    expect(store.botRuns).toHaveLength(1);
    expect(store.botRuns[0]?.decision).toBe("silent");
    expect(store.jobs.filter((job) => job.payload.type === "send_outbound")).toHaveLength(0);
  });

  it("answers from knowledge hits after privacy was already sent", async () => {
    const store = new MemoryWorkerStore();
    const messageId = crypto.randomUUID();
    const conversationId = crypto.randomUUID();
    store.seedMessage({
      id: messageId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000001",
      kind: "text",
      body: "rentas",
      mediaUrl: null,
      mediaMime: null,
      latitude: null,
      longitude: null,
      storagePath: null,
    });
    store.seedConversation({
      id: conversationId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000001",
      ownerUserId: null,
      botState: "active",
      privacyNoticeSentAt: new Date().toISOString(),
      handoffAckSentAt: null,
      botAwaitingClarification: false,
    });
    store.citizenCards.push({
      chunkId: crypto.randomUUID(),
      documentId: crypto.randomUUID(),
      title: "Rentas",
      content: "Rentas atiende de 8 a 14 hs.",
      score: 0.92,
      visibility: "public_guidance",
      citizenUse: "cite_title",
    });

    await handleBotReply(
      {
        type: "bot_reply",
        messageId,
        conversationId,
        lineId: store.line.id,
        orgId: store.line.orgId,
      },
      ctx(store),
    );

    expect(store.botRuns[0]?.decision).toBe("answered");
    expect(store.botRuns[0]?.audience).toBe("citizen");
    expect(store.jobs.some((job) => job.payload.type === "send_outbound")).toBe(true);
  });

  it("does not answer or attach an internal document on the citizen path", async () => {
    const store = new MemoryWorkerStore();
    const messageId = crypto.randomUUID();
    const conversationId = crypto.randomUUID();
    store.seedMessage({
      id: messageId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000002",
      kind: "text",
      body: "procedimiento interno",
      mediaUrl: null,
      mediaMime: null,
      latitude: null,
      longitude: null,
      storagePath: null,
    });
    store.seedConversation({
      id: conversationId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000002",
      ownerUserId: null,
      botState: "active",
      privacyNoticeSentAt: new Date().toISOString(),
      handoffAckSentAt: null,
      botAwaitingClarification: false,
    });
    store.knowledgeHits.push({
      chunkId: crypto.randomUUID(),
      documentId: crypto.randomUUID(),
      title: "Manual interno",
      content: "procedimiento interno reservado",
      score: 0.99,
      visibility: "internal",
      citizenUse: "none",
      internalUse: "summarize",
      storagePath: "secret.pdf",
    });
    store.citizenCards.push({
      chunkId: crypto.randomUUID(),
      documentId: crypto.randomUUID(),
      title: "Manual interno",
      content: "procedimiento interno reservado",
      score: 0.99,
      visibility: "internal",
      citizenUse: "none",
    });

    await handleBotReply(
      {
        type: "bot_reply",
        messageId,
        conversationId,
        lineId: store.line.id,
        orgId: store.line.orgId,
      },
      ctx(store),
    );

    expect(store.botRuns[0]?.audience).toBe("citizen");
    expect(store.jobs.some((job) => job.payload.type === "send_outbound" && "knowledgeDocumentId" in job.payload)).toBe(
      false,
    );
    const sources = store.botRuns[0]?.sources;
    expect(Array.isArray(sources) ? sources : []).toEqual([]);
  });

  it("does not answer citizen WhatsApp from chunk search", async () => {
    const store = new MemoryWorkerStore();
    const messageId = crypto.randomUUID();
    const conversationId = crypto.randomUUID();
    store.seedMessage({
      id: messageId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000003",
      kind: "text",
      body: "rentas",
      mediaUrl: null,
      mediaMime: null,
      latitude: null,
      longitude: null,
      storagePath: null,
    });
    store.seedConversation({
      id: conversationId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000003",
      ownerUserId: null,
      botState: "active",
      privacyNoticeSentAt: new Date().toISOString(),
      handoffAckSentAt: null,
      botAwaitingClarification: false,
    });
    store.knowledgeHits.push({
      chunkId: crypto.randomUUID(),
      documentId: crypto.randomUUID(),
      title: "Rentas",
      content: "Rentas atiende de 8 a 14.",
      score: 0.95,
      visibility: "public_guidance",
      citizenUse: "cite_title",
    });
    await handleBotReply(
      {
        type: "bot_reply",
        messageId,
        conversationId,
        lineId: store.line.id,
        orgId: store.line.orgId,
      },
      ctx(store),
    );
    expect(store.botRuns[0]?.decision).not.toBe("answered");
  });

  it("does not send an internal hit to the chat prompt", async () => {
    const store = new MemoryWorkerStore();
    const messageId = crypto.randomUUID();
    const conversationId = crypto.randomUUID();
    store.seedMessage({
      id: messageId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000004",
      kind: "text",
      body: "rentas",
      mediaUrl: null,
      mediaMime: null,
      latitude: null,
      longitude: null,
      storagePath: null,
    });
    store.seedConversation({
      id: conversationId,
      orgId: store.line.orgId,
      lineId: store.line.id,
      phoneNormalized: "5492944000004",
      ownerUserId: null,
      botState: "active",
      privacyNoticeSentAt: new Date().toISOString(),
      handoffAckSentAt: null,
      botAwaitingClarification: false,
    });
    store.searchCitizenCards = async () => [
      {
        chunkId: "internal-card",
        documentId: crypto.randomUUID(),
        title: "Secreto",
        content: "procedimientointerno reservado",
        score: 0.99,
        visibility: "internal",
        citizenUse: "none",
        internalUse: "summarize",
        isActive: true,
      },
      {
        chunkId: "public-card",
        documentId: crypto.randomUUID(),
        title: "Rentas",
        content: "Rentas atiende de 8 a 14.",
        score: 0.8,
        visibility: "public_guidance",
        citizenUse: "cite_title",
        internalUse: "cite",
        isActive: true,
      },
    ];
    const prompts: string[] = [];
    const jobCtx = ctx(store);
    jobCtx.chat = {
      completeJson: async ({ user }) => {
        prompts.push(user);
        return {
          answerText: "Rentas atiende de 8 a 14.",
          citationChunkIds: ["public-card"],
          proposedAttachDocumentIds: [],
          confidence: 0.8,
        };
      },
    };
    await handleBotReply(
      {
        type: "bot_reply",
        messageId,
        conversationId,
        lineId: store.line.id,
        orgId: store.line.orgId,
      },
      jobCtx,
    );
    expect(prompts[0]).not.toContain("procedimientointerno");
    expect(prompts[0]).toContain("Rentas atiende");
  });
});
