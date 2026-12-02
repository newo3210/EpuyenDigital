import { describe, expect, it } from "vitest";
import { MemoryWorkerStore } from "../infrastructure/memory-store.js";
import { MemoryVisionClient } from "../infrastructure/llm/vision-client.js";
import { MemoryEvolutionClient } from "../infrastructure/evolution/client.js";
import type { EmbeddingClient } from "../infrastructure/llm/embedding-client.js";
import { handleIndexDocument } from "./index-document.js";
import type { JobContext } from "./types.js";

function ctx(store: MemoryWorkerStore, embedding?: EmbeddingClient | null): JobContext {
  return {
    store,
    evolution: new MemoryEvolutionClient(),
    vision: new MemoryVisionClient(() => ({ summary: "ok", colors: [], markings: [], notableFeatures: [] })),
    petRegistryEnabled: false,
    defaultSendMode: "dry_run",
    defaultAllowlist: [],
    embedding: embedding ?? null,
  };
}

describe("handleIndexDocument", () => {
  it("chunks text and stores embeddings when the client is configured", async () => {
    const store = new MemoryWorkerStore();
    const documentId = crypto.randomUUID();
    store.knowledgeDocs.set(documentId, {
      id: documentId,
      orgId: store.line.orgId,
      title: "Rentas",
      bodyText: "Rentas atiende de 8 a 14.\n\nLlevar DNI.",
      storagePath: null,
      isActive: true,
      visibility: "public_guidance",
      citizenUse: "cite_title",
      internalUse: "cite",
    });
    const embedding: EmbeddingClient = {
      embed: async (texts) => texts.map(() => Array.from({ length: 1536 }, () => 0.01)),
    };
    await handleIndexDocument(
      { type: "index_document", documentId, orgId: store.line.orgId },
      ctx(store, embedding),
    );
    expect(store.knowledgeHits.length).toBeGreaterThan(0);
    expect(store.knowledgeDocs.get(documentId)?.indexStatus).toBe("ready");
  });

  it("marks the document failed when embedding is configured and the call fails", async () => {
    const store = new MemoryWorkerStore();
    const documentId = crypto.randomUUID();
    store.knowledgeDocs.set(documentId, {
      id: documentId,
      orgId: store.line.orgId,
      title: "Vacio",
      bodyText: "Texto para indexar.",
      storagePath: null,
      isActive: true,
    });
    const embedding: EmbeddingClient = {
      embed: async () => {
        throw new Error("EMBEDDING_HTTP_500");
      },
    };
    await handleIndexDocument(
      { type: "index_document", documentId, orgId: store.line.orgId },
      ctx(store, embedding),
    );
    expect(store.knowledgeDocs.get(documentId)?.indexError).toBe("EMBEDDING_FAILED");
    expect(store.knowledgeHits).toHaveLength(0);
  });

  it("extracts a simple PDF from storage", async () => {
    const store = new MemoryWorkerStore();
    const documentId = crypto.randomUUID();
    store.knowledgeDocs.set(documentId, {
      id: documentId,
      orgId: store.line.orgId,
      title: "PDF",
      bodyText: null,
      storagePath: "docs/rentas.pdf",
      isActive: true,
      sourceKind: "pdf",
    });
    store.storage.set("docs/rentas.pdf", {
      bytes: new TextEncoder().encode("%PDF-1.1\nBT (Horario de Rentas) Tj ET"),
      mime: "application/pdf",
    });
    await handleIndexDocument(
      { type: "index_document", documentId, orgId: store.line.orgId },
      ctx(store, null),
    );
    expect(store.knowledgeHits.some((hit) => hit.content.includes("Horario de Rentas"))).toBe(true);
  });
});
