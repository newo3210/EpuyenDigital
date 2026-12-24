import { describe, expect, it } from "vitest";
import { KNOWLEDGE_DOCS_BUCKET } from "@epuyen/shared";
import { MemoryWorkerStore } from "../infrastructure/memory-store.js";
import { MemoryVisionClient } from "../infrastructure/llm/vision-client.js";
import { MemoryEvolutionClient } from "../infrastructure/evolution/client.js";
import type { EmbeddingClient } from "../infrastructure/llm/embedding-client.js";
import { buildMinimalPdf, buildMinimalPdfPages } from "../infrastructure/llm/minimal-pdf.js";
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

  it("keeps text chunks searchable when the embedding call fails", async () => {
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
    expect(store.knowledgeDocs.get(documentId)?.indexStatus).toBe("ready");
    expect(store.knowledgeDocs.get(documentId)?.indexError).toBe("EMBEDDING_FAILED");
    expect(store.knowledgeHits.length).toBeGreaterThan(0);
  });

  it("keeps text chunks when the embedding dimension is not 1536", async () => {
    const store = new MemoryWorkerStore();
    const documentId = crypto.randomUUID();
    store.knowledgeDocs.set(documentId, {
      id: documentId,
      orgId: store.line.orgId,
      title: "Local",
      bodyText: "Texto local sin vector de 1536.",
      storagePath: null,
      isActive: true,
    });
    const embedding: EmbeddingClient = {
      embed: async () => [[0.1, 0.2, 0.3]],
    };
    await handleIndexDocument(
      { type: "index_document", documentId, orgId: store.line.orgId },
      ctx(store, embedding),
    );
    expect(store.knowledgeDocs.get(documentId)?.indexStatus).toBe("ready");
    expect(store.knowledgeDocs.get(documentId)?.indexError).toBe("EMBEDDING_DIMENSIONS");
    expect(store.knowledgeHits.some((hit) => hit.content.includes("Texto local"))).toBe(true);
  });

  it("extracts a simple PDF from the knowledge-docs bucket", async () => {
    const store = new MemoryWorkerStore();
    const documentId = crypto.randomUUID();
    const storagePath = `${store.line.orgId}/rentas.pdf`;
    store.knowledgeDocs.set(documentId, {
      id: documentId,
      orgId: store.line.orgId,
      title: "PDF",
      bodyText: null,
      storagePath,
      isActive: true,
      sourceKind: "pdf",
    });
    store.storage.set(storagePath, {
      bytes: new TextEncoder().encode("esto es animal-media y no debe indexarse"),
      mime: "text/plain",
    });
    store.storage.set(`${KNOWLEDGE_DOCS_BUCKET}::${storagePath}`, {
      bytes: buildMinimalPdf("Horario de Rentas"),
      mime: "application/pdf",
    });
    await handleIndexDocument(
      { type: "index_document", documentId, orgId: store.line.orgId },
      ctx(store, null),
    );
    expect(store.knowledgeHits.some((hit) => hit.content.includes("Horario de Rentas"))).toBe(true);
    expect(store.knowledgeHits.some((hit) => hit.content.includes("animal-media"))).toBe(false);
  });

  it("records STORAGE_READ_FAILED when the knowledge bucket has no object", async () => {
    const store = new MemoryWorkerStore();
    const documentId = crypto.randomUUID();
    const storagePath = `${store.line.orgId}/missing.pdf`;
    store.knowledgeDocs.set(documentId, {
      id: documentId,
      orgId: store.line.orgId,
      title: "PDF",
      bodyText: null,
      storagePath,
      isActive: true,
      sourceKind: "pdf",
    });
    store.storage.set(storagePath, {
      bytes: new TextEncoder().encode("%PDF-1.1\nBT (No leer) Tj ET"),
      mime: "application/pdf",
    });
    await handleIndexDocument(
      { type: "index_document", documentId, orgId: store.line.orgId },
      ctx(store, null),
    );
    expect(store.knowledgeDocs.get(documentId)?.indexStatus).toBe("failed");
    expect(store.knowledgeDocs.get(documentId)?.indexError).toBe("STORAGE_READ_FAILED");
    expect(store.knowledgeHits).toHaveLength(0);
  });

  it("does not let pasted body text replace the original PDF", async () => {
    const store = new MemoryWorkerStore();
    const documentId = crypto.randomUUID();
    const storagePath = `${store.line.orgId}/rentas.pdf`;
    store.knowledgeDocs.set(documentId, {
      id: documentId,
      orgId: store.line.orgId,
      title: "PDF",
      bodyText: "Texto pegado que no debe indexarse",
      manualText: null,
      storagePath,
      isActive: true,
      sourceKind: "pdf",
    });
    store.storage.set(`${KNOWLEDGE_DOCS_BUCKET}::${storagePath}`, {
      bytes: buildMinimalPdf("Horario de Rentas"),
      mime: "application/pdf",
    });
    await handleIndexDocument(
      { type: "index_document", documentId, orgId: store.line.orgId },
      ctx(store, null),
    );
    expect(store.knowledgeHits.some((hit) => hit.content.includes("Horario de Rentas"))).toBe(true);
    expect(store.knowledgeHits.some((hit) => hit.content.includes("Texto pegado"))).toBe(false);
    expect(store.knowledgeDocs.get(documentId)?.extractedText).toContain("Horario de Rentas");
  });

  it("fails closed when the original PDF has no reviewable text and keeps the storage path", async () => {
    const store = new MemoryWorkerStore();
    const documentId = crypto.randomUUID();
    const storagePath = `${store.line.orgId}/scan.pdf`;
    store.knowledgeDocs.set(documentId, {
      id: documentId,
      orgId: store.line.orgId,
      title: "Scan",
      bodyText: "Pegado que no debe indexarse",
      manualText: null,
      storagePath,
      isActive: true,
      sourceKind: "pdf",
    });
    store.storage.set(`${KNOWLEDGE_DOCS_BUCKET}::${storagePath}`, {
      bytes: new TextEncoder().encode("%PDF-1.1\nnot a real pdf"),
      mime: "application/pdf",
    });
    await handleIndexDocument(
      { type: "index_document", documentId, orgId: store.line.orgId },
      ctx(store, null),
    );
    expect(store.knowledgeDocs.get(documentId)?.indexStatus).toBe("failed");
    expect(store.knowledgeDocs.get(documentId)?.storagePath).toBe(storagePath);
    expect(store.knowledgeHits.some((hit) => hit.content.includes("Pegado"))).toBe(false);
  });

  it("keeps a blank page when a mixed PDF still has reviewable text", async () => {
    const store = new MemoryWorkerStore();
    const documentId = crypto.randomUUID();
    const storagePath = `${store.line.orgId}/mixto.pdf`;
    store.knowledgeDocs.set(documentId, {
      id: documentId,
      orgId: store.line.orgId,
      title: "Mixto",
      bodyText: null,
      storagePath,
      isActive: true,
      sourceKind: "pdf",
    });
    store.storage.set(`${KNOWLEDGE_DOCS_BUCKET}::${storagePath}`, {
      bytes: buildMinimalPdfPages(["Horario de Rentas", ""]),
      mime: "application/pdf",
    });
    await handleIndexDocument(
      { type: "index_document", documentId, orgId: store.line.orgId },
      ctx(store, null),
    );
    expect(store.knowledgeDocs.get(documentId)?.extractionStatus).toBe("ready");
    expect(store.knowledgeDocs.get(documentId)?.extractedPages).toEqual([
      { page: 1, text: expect.stringContaining("Horario de Rentas") },
      { page: 2, text: "" },
    ]);
  });
});
