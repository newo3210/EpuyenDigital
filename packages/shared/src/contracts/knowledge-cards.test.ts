import { describe, expect, it } from "vitest";
import {
  citizenCardSearchResultSchema,
  knowledgeCardSchema,
  knowledgeCardStatusSchema,
  knowledgeCardWriteSchema,
  knowledgeSourceSchema,
} from "./knowledge-cards.js";

const CARD_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const DOC_ID = "33333333-3333-4333-8333-333333333333";

describe("knowledge card contracts", () => {
  it("accepts a draft card with a catalogued source", () => {
    const parsed = knowledgeCardSchema.parse({
      id: CARD_ID,
      orgId: ORG_ID,
      areaId: null,
      title: "Tasas 2027",
      topic: "tasas",
      audience: "citizen",
      summary: "La ordenanza de tasas fija los valores del ejercicio.",
      structured: { article: "1" },
      validUntil: null,
      status: "draft",
      validatedBy: null,
      validatedAt: null,
      sources: [{ documentId: DOC_ID, page: 2, section: "Anexo I" }],
    });
    expect(parsed.status).toBe("draft");
  });

  it("rejects index_status values as card publication states", () => {
    expect(knowledgeCardStatusSchema.safeParse("ready").success).toBe(false);
    expect(knowledgeCardStatusSchema.safeParse("published").success).toBe(true);
  });

  it("keeps original, extracted, and manual sources distinct", () => {
    expect(knowledgeSourceSchema.parse({ kind: "original", text: null, storagePath: "org/a.pdf" }).kind).toBe(
      "original",
    );
    expect(knowledgeSourceSchema.parse({ kind: "extracted", text: "Art. 1", storagePath: null }).kind).toBe(
      "extracted",
    );
    expect(knowledgeSourceSchema.parse({ kind: "manual", text: "Transcripcion", storagePath: null }).kind).toBe(
      "manual",
    );
  });

  it("requires at least one source on a card write", () => {
    const result = knowledgeCardWriteSchema.safeParse({
      id: null,
      areaId: null,
      title: "Tasas",
      topic: "tasas",
      audience: "citizen",
      summary: "Resumen oficial",
      structured: {},
      validUntil: null,
      sources: [],
    });
    expect(result.success).toBe(false);
  });

  it("accepts a citizen card search hit", () => {
    const hit = citizenCardSearchResultSchema.parse({
      cardId: CARD_ID,
      title: "Tasas 2027",
      summary: "Valores vigentes",
      score: 0.8,
      documentId: DOC_ID,
      citizenUse: "cite_title",
      visibility: "public_guidance",
    });
    expect(hit.cardId).toBe(CARD_ID);
  });
});
