import { chunkKnowledgeText, jobPayloadSchema } from "@epuyen/shared";
import { extractKnowledgeBody } from "../infrastructure/llm/extract-text.js";
import type { JobContext } from "./types.js";

const EMBEDDING_DIMENSIONS = 1536;

// index_document - extract text, chunk, embed when configured, then replace retrieval units.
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
      const file = await ctx.store.readStorage(doc.storagePath);
      fileBytes = file.bytes;
    } catch {
      fileBytes = null;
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
    metadata: { model: ctx.embedding ? "embed-v1" : "text-split-v1" },
  }));

  let vectors: number[][] | null = null;
  if (ctx.embedding) {
    try {
      vectors = await ctx.embedding.embed(pieces.map((piece) => piece.content));
      if (vectors.some((vector) => vector.length !== EMBEDDING_DIMENSIONS)) {
        await ctx.store.setKnowledgeIndexStatus?.(payload.documentId, "failed", "EMBEDDING_DIMENSIONS");
        return;
      }
    } catch {
      await ctx.store.setKnowledgeIndexStatus?.(payload.documentId, "failed", "EMBEDDING_FAILED");
      return;
    }
  }

  await ctx.store.replaceKnowledgeChunks(
    payload.documentId,
    pieces.map((piece, index) => ({
      ...piece,
      embedding: vectors?.[index] ?? null,
    })),
  );
}
