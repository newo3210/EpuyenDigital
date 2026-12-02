import { describe, expect, it } from "vitest";
import { knowledgePolicySchema } from "../contracts/knowledge-policy.js";
import {
  CITIZEN_DRAFT_SYSTEM_PROMPT,
  canAttachToCitizen,
  canProposeAttachForOperator,
  canShareCrossArea,
  composeGroundedReply,
  filterHitsForAudience,
  isDocumentEligibleForAudience,
  parseBotDraftLlmOutput,
  type KnowledgePolicyDocument,
} from "./audience-policy.js";

const OBRAS = "11111111-1111-4111-8111-111111111111";
const SOCIAL = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";

function doc(partial: Partial<KnowledgePolicyDocument> = {}): KnowledgePolicyDocument {
  return {
    visibility: "public_guidance",
    citizenUse: "cite_title",
    internalUse: "cite",
    areaId: OBRAS,
    shareWithAreaIds: [],
    isActive: true,
    validUntil: null,
    ...partial,
  };
}

describe("knowledgePolicySchema", () => {
  it("rejects citizen attach on an internal document", () => {
    const parsed = knowledgePolicySchema.safeParse({
      visibility: "internal",
      citizenUse: "attach",
      internalUse: "summarize",
      areaId: OBRAS,
      shareWithAreaIds: [],
    });
    expect(parsed.success).toBe(false);
  });

  it("accepts citizen attach only for public guidance", () => {
    const parsed = knowledgePolicySchema.safeParse({
      visibility: "public_guidance",
      citizenUse: "attach",
      internalUse: "attach",
      areaId: null,
      shareWithAreaIds: [],
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects unknown visibility and audience-incompatible enums", () => {
    expect(knowledgePolicySchema.safeParse({
      visibility: "secret",
      citizenUse: "cite_title",
      internalUse: "cite",
      areaId: null,
      shareWithAreaIds: [],
    }).success).toBe(false);
  });
});

describe("isDocumentEligibleForAudience", () => {
  it("hides internal and restricted documents from citizens", () => {
    const actor = { audience: "citizen" as const, actorAreaIds: [SOCIAL], actorIsAdmin: false };
    expect(isDocumentEligibleForAudience(doc({ visibility: "internal", citizenUse: "summarize_only" }), actor)).toBe(false);
    expect(isDocumentEligibleForAudience(doc({ visibility: "restricted", citizenUse: "cite_title" }), actor)).toBe(false);
    expect(isDocumentEligibleForAudience(doc({ citizenUse: "none" }), actor)).toBe(false);
    expect(isDocumentEligibleForAudience(doc(), actor)).toBe(true);
  });

  it("excludes inactive and expired documents for both audiences", () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    const citizen = { audience: "citizen" as const, actorAreaIds: [], actorIsAdmin: false };
    const operator = { audience: "operator" as const, actorAreaIds: [OBRAS], actorIsAdmin: false };
    expect(isDocumentEligibleForAudience(doc({ isActive: false }), citizen)).toBe(false);
    expect(isDocumentEligibleForAudience(doc({ validUntil: past }), operator)).toBe(false);
  });

  it("allows a shared internal document to the listed area and denies others", () => {
    const shared = doc({
      visibility: "internal",
      citizenUse: "none",
      internalUse: "share_cross_area",
      areaId: OBRAS,
      shareWithAreaIds: [SOCIAL],
    });
    expect(
      isDocumentEligibleForAudience(shared, {
        audience: "operator",
        actorAreaIds: [SOCIAL],
        actorIsAdmin: false,
      }),
    ).toBe(true);
    expect(
      isDocumentEligibleForAudience(shared, {
        audience: "operator",
        actorAreaIds: [OTHER],
        actorIsAdmin: false,
      }),
    ).toBe(false);
  });

  it("keeps restricted documents off the general operator path", () => {
    const restricted = doc({
      visibility: "restricted",
      citizenUse: "none",
      internalUse: "summarize",
      areaId: OBRAS,
      shareWithAreaIds: [],
    });
    expect(
      isDocumentEligibleForAudience(restricted, {
        audience: "operator",
        actorAreaIds: [OTHER],
        actorIsAdmin: false,
      }),
    ).toBe(false);
    expect(
      isDocumentEligibleForAudience(restricted, {
        audience: "operator",
        actorAreaIds: [OBRAS],
        actorIsAdmin: false,
      }),
    ).toBe(true);
    expect(
      isDocumentEligibleForAudience(restricted, {
        audience: "operator",
        actorAreaIds: [],
        actorIsAdmin: true,
      }),
    ).toBe(true);
  });
});

describe("delivery rules", () => {
  it("allows citizen attach only for public guidance", () => {
    expect(canAttachToCitizen(doc({ citizenUse: "attach" }))).toBe(true);
    expect(canAttachToCitizen(doc({ visibility: "internal", citizenUse: "attach" }))).toBe(false);
    expect(canAttachToCitizen(doc({ citizenUse: "summarize_only" }))).toBe(false);
  });

  it("shares across areas only when the flag and the target area match", () => {
    const shared = doc({
      visibility: "internal",
      internalUse: "share_cross_area",
      areaId: OBRAS,
      shareWithAreaIds: [SOCIAL],
    });
    expect(canShareCrossArea(shared, [SOCIAL], SOCIAL)).toBe(true);
    expect(canShareCrossArea(shared, [OTHER], OTHER)).toBe(false);
    expect(canShareCrossArea(doc({ internalUse: "attach", areaId: OBRAS }), [SOCIAL], SOCIAL)).toBe(false);
  });

  it("proposes operator attachments when attach or share is allowed", () => {
    const actor = { actorAreaIds: [SOCIAL], actorIsAdmin: false };
    const shareable = doc({
      visibility: "internal",
      citizenUse: "none",
      internalUse: "share_cross_area",
      shareWithAreaIds: [SOCIAL],
    });
    expect(canProposeAttachForOperator(shareable, actor)).toBe(true);
    expect(canProposeAttachForOperator(doc({ internalUse: "summarize" }), actor)).toBe(false);
  });
});

describe("filterHitsForAudience and grounded replies", () => {
  it("drops internal chunks before a citizen draft", () => {
    const hits = filterHitsForAudience(
      [
        {
          chunkId: "c-int",
          documentId: "d-int",
          title: "Manual interno",
          content: "Procedimiento interno",
          score: 0.99,
          visibility: "internal",
          citizenUse: "none",
          internalUse: "summarize",
        },
        {
          chunkId: "c-pub",
          documentId: "d-pub",
          title: "Rentas",
          content: "Rentas atiende de 8 a 14.",
          score: 0.8,
          visibility: "public_guidance",
          citizenUse: "summarize_only",
          internalUse: "cite",
        },
      ],
      { audience: "citizen", actorAreaIds: [], actorIsAdmin: false },
    );
    expect(hits.map((hit) => hit.documentId)).toEqual(["d-pub"]);
    const reply = composeGroundedReply({
      audience: "citizen",
      hits,
      llmDraft: null,
      actorAreaIds: [],
      actorIsAdmin: false,
    });
    expect(reply.replyText).toContain("Rentas atiende");
    expect(reply.replyText).not.toContain("Fuente:");
    expect(reply.attachDocumentIds).toEqual([]);
    expect(reply.sources.some((source) => source.documentId === "d-int")).toBe(false);
  });

  it("proposes attach ids for an operator when the document allows share", () => {
    const reply = composeGroundedReply({
      audience: "operator",
      hits: [
        {
          chunkId: "c1",
          documentId: OBRAS,
          title: "Protocolo",
          content: "Pasos internos de inspección.",
          score: 0.9,
          visibility: "internal",
          citizenUse: "none",
          internalUse: "share_cross_area",
          areaId: OBRAS,
          shareWithAreaIds: [SOCIAL],
        },
      ],
      llmDraft: {
        answerText: "El protocolo indica los pasos de inspección.",
        citationChunkIds: ["c1"],
        proposedAttachDocumentIds: [OBRAS],
        confidence: 0.9,
      },
      actorAreaIds: [SOCIAL],
      actorIsAdmin: false,
    });
    expect(reply.attachDocumentIds).toEqual([OBRAS]);
    expect(reply.replyText).toContain("pasos de inspección");
  });

  it("falls back to a short excerpt when the draft cites an unknown chunk", () => {
    const reply = composeGroundedReply({
      audience: "operator",
      hits: [
        {
          chunkId: "c1",
          documentId: OBRAS,
          title: "Protocolo",
          content: "Pasos internos de inspección que el personal ya tiene por escrito en el manual municipal.",
          score: 0.9,
          visibility: "internal",
          citizenUse: "none",
          internalUse: "share_cross_area",
          areaId: OBRAS,
          shareWithAreaIds: [SOCIAL],
        },
      ],
      llmDraft: {
        answerText: "Inventé un plazo de 30 días que no está en el fragmento.",
        citationChunkIds: ["missing"],
        proposedAttachDocumentIds: [OBRAS],
        confidence: 0.9,
      },
      actorAreaIds: [SOCIAL],
      actorIsAdmin: false,
    });
    expect(reply.replyText).toContain("Pasos internos de inspección");
    expect(reply.replyText).not.toContain("30 días");
  });
});

describe("LLM prompt and parser", () => {
  it("keeps the citizen prompt institutional and free of lunfardo", () => {
    expect(CITIZEN_DRAFT_SYSTEM_PROMPT).toContain("Municipalidad de Epuyén");
    expect(CITIZEN_DRAFT_SYSTEM_PROMPT).toContain("No uses lunfardo");
    expect(CITIZEN_DRAFT_SYSTEM_PROMPT.toLowerCase()).not.toMatch(/\b(che|boludo|laburo)\b/);
    expect(CITIZEN_DRAFT_SYSTEM_PROMPT).toContain("español institucional");
  });

  it("parses fenced JSON and rejects invalid drafts", () => {
    const parsed = parseBotDraftLlmOutput(
      '```json\n{"answerText":"Hola","citationChunkIds":[],"proposedAttachDocumentIds":[],"confidence":0.4}\n```',
    );
    expect(parsed?.answerText).toBe("Hola");
    expect(parseBotDraftLlmOutput({ answerText: "" })).toBeNull();
  });
});
