import { KNOWLEDGE_DOCS_BUCKET, KNOWLEDGE_EMBEDDING_DIMENSIONS, chunkKnowledgeText, jobPayloadSchema } from "@epuyen/shared";
import { extractKnowledgeBody, selectIndexText } from "../infrastructure/llm/extract-text.js";
import { logWorkerEvent } from "../infrastructure/log.js";
import type { JobContext } from "./types.js";

// index_document - extract the original, keep sources separate, then chunk reviewable text.
export async function handleIndexDocument(rawPayload: unknown, ctx: JobContext): Promise<void> {
  const payload = jobPayloadSchema.parse(rawPayload);
  if (payload.type !== "index_document") throw new Error("WRONG_JOB_TYPE");
  if (!ctx.store.getKnowledgeDocument || !ctx.store.replaceKnowledgeChunks) {
    throw new Error("KNOWLEDGE_STORE_UNAVAILABLE");
  }

  const started = Date.now();
  const doc = await ctx.store.getKnowledgeDocument(payload.documentId);
  if (!doc) throw new Error("DOCUMENT_NOT_FOUND");

  await ctx.store.setKnowledgeIndexStatus?.(payload.documentId, "indexing", null);

  let fileBytes: Uint8Array | null = null;
  if (doc.storagePath) {
    try {
      const file = await ctx.store.readStorage(doc.storagePath, { bucket: KNOWLEDGE_DOCS_BUCKET });
      fileBytes = file.bytes;
    } catch (error) {
      logWorkerEvent("knowledge_storage_read_failed", {
        documentId: payload.documentId,
        reason: error instanceof Error ? error.message : "STORAGE_READ_FAILED",
      });
      await ctx.store.setKnowledgeExtraction?.(payload.documentId, null, [], "failed", "STORAGE_READ_FAILED", null);
      await ctx.store.setKnowledgeIndexStatus?.(payload.documentId, "failed", "STORAGE_READ_FAILED");
      return;
    }
  }

  const extracted = await extractKnowledgeBody({
    bodyText: doc.storagePath ? null : doc.bodyText,
    manualText: doc.manualText ?? null,
    storagePath: doc.storagePath,
    sourceKind: doc.sourceKind,
    fileBytes,
  });

  if (doc.storagePath) {
    if (extracted.error || !extracted.text.trim()) {
      await ctx.store.setKnowledgeExtraction?.(
        payload.documentId,
        null,
        extracted.pages,
        "failed",
        extracted.error ?? "PDF_TEXT_UNAVAILABLE",
        extracted.extractor,
      );
    } else {
      await ctx.store.setKnowledgeExtraction?.(
        payload.documentId,
        extracted.text,
        extracted.pages,
        "ready",
        null,
        extracted.extractor,
      );
    }
  }

  const indexText = selectIndexText({
    extractedText: doc.storagePath ? (extracted.error ? null : extracted.text) : null,
    manualText: doc.manualText ?? null,
    bodyText: doc.bodyText,
    storagePath: doc.storagePath,
  });

  if (!indexText) {
    await ctx.store.setKnowledgeIndexStatus?.(
      payload.documentId,
      "failed",
      extracted.error ?? "EMPTY_DOCUMENT",
    );
    return;
  }

  const pieces = chunkKnowledgeText(indexText).map((content, chunkIndex) => ({
    chunkIndex,
    content,
  }));

  let embeddingNote: string | null = null;
  let vectors: number[][] | null = null;
  if (ctx.embedding) {
    try {
      vectors = await ctx.embedding.embed(pieces.map((piece) => piece.content));
      if (vectors.some((vector) => vector.length !== KNOWLEDGE_EMBEDDING_DIMENSIONS)) {
        vectors = null;
        embeddingNote = "EMBEDDING_DIMENSIONS";
        logWorkerEvent("embedding_skipped", {
          documentId: payload.documentId,
          reason: "EMBEDDING_DIMENSIONS",
        });
      }
    } catch (error) {
      vectors = null;
      embeddingNote = "EMBEDDING_FAILED";
      logWorkerEvent("embedding_skipped", {
        documentId: payload.documentId,
        reason: error instanceof Error ? error.message : "EMBEDDING_FAILED",
      });
    }
  }

  const stored = pieces.map((piece) => ({
    ...piece,
    metadata: {
      model: vectors ? "embed-v1" : "text-split-v1",
      extractor: extracted.extractor,
      ...(embeddingNote ? { embeddingStatus: embeddingNote } : {}),
    },
  }));

  await ctx.store.replaceKnowledgeChunks(
    payload.documentId,
    stored.map((piece, index) => ({
      ...piece,
      embedding: vectors?.[index] ?? null,
    })),
  );
  await ctx.store.setKnowledgeIndexStatus?.(payload.documentId, "ready", embeddingNote);
  logWorkerEvent("knowledge_index_finished", {
    documentId: payload.documentId,
    latencyMs: Date.now() - started,
    extractor: extracted.extractor,
  });
}
