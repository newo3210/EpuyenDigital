import { KNOWLEDGE_DOCS_BUCKET, KNOWLEDGE_EMBEDDING_DIMENSIONS, chunkKnowledgeText, jobPayloadSchema } from "@epuyen/shared";
import { extractKnowledgeBody } from "../infrastructure/llm/extract-text.js";
import { logWorkerEvent } from "../infrastructure/log.js";
import type { JobContext } from "./types.js";

// index_document - extract text, chunk, embed when the vector fits, else keep trigram search.
export async function handleIndexDocument(rawPayload: unknown, ctx: JobContext): Promise<void> {
  const payload = jobPayloadSchema.parse(rawPayload);
  if (payload.type !== "index_document") throw new Error("WRONG_JOB_TYPE");
  if (!ctx.store.getKnowledgeDocument || !ctx.store.replaceKnowledgeChunks) {
    throw new Error("KNOWLEDGE_STORE_UNAVAILABLE");
  }

  const doc = await ctx.store.getKnowledgeDocument(payload.documentId);
  if (!doc) throw new Error("DOCUMENT_NOT_FOUND");

  await ctx.store.setKnowledgeIndexStatus?.(payload.documentId, "indexing", null);

  let fileBytes: Uint8Array | null = null;
  if (!doc.bodyText?.trim() && doc.storagePath) {
    try {
      const file = await ctx.store.readStorage(doc.storagePath, { bucket: KNOWLEDGE_DOCS_BUCKET });
      fileBytes = file.bytes;
    } catch (error) {
      logWorkerEvent("knowledge_storage_read_failed", {
        documentId: payload.documentId,
        reason: error instanceof Error ? error.message : "STORAGE_READ_FAILED",
      });
      await ctx.store.setKnowledgeIndexStatus?.(payload.documentId, "failed", "STORAGE_READ_FAILED");
      return;
    }
  }

  const extracted = extractKnowledgeBody({
    bodyText: doc.bodyText,
    storagePath: doc.storagePath,
    sourceKind: doc.sourceKind,
    fileBytes,
  });
  if (extracted.error || !extracted.text.trim()) {
    await ctx.store.setKnowledgeIndexStatus?.(
      payload.documentId,
      "failed",
      extracted.error ?? "EMPTY_DOCUMENT",
    );
    return;
  }

  const pieces = chunkKnowledgeText(extracted.text).map((content, chunkIndex) => ({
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
}
