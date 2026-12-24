import { describe, expect, it } from "vitest";
import {
  canPublishKnowledgeCard,
  isCitizenCardRetrievable,
  sourceIsReviewable,
} from "./knowledge-cards.js";

const AREA = "11111111-1111-4111-8111-111111111111";

describe("knowledge card publication rules", () => {
  it("lets an admin publish any card and an owning area lead publish a led area", () => {
    expect(canPublishKnowledgeCard({ role: "admin", actorLeadAreaIds: [], cardAreaId: AREA })).toBe(true);
    expect(canPublishKnowledgeCard({ role: "area_lead", actorLeadAreaIds: [AREA], cardAreaId: AREA })).toBe(true);
  });

  it("blocks operators, support, and a lead from another area", () => {
    expect(canPublishKnowledgeCard({ role: "operator", actorLeadAreaIds: [AREA], cardAreaId: AREA })).toBe(false);
    expect(canPublishKnowledgeCard({ role: "support", actorLeadAreaIds: [], cardAreaId: AREA })).toBe(false);
    expect(
      canPublishKnowledgeCard({
        role: "area_lead",
        actorLeadAreaIds: ["22222222-2222-4222-8222-222222222222"],
        cardAreaId: AREA,
      }),
    ).toBe(false);
  });

  it("keeps draft cards out of citizen retrieval", () => {
    expect(
      isCitizenCardRetrievable({ status: "draft", audience: "citizen", validUntil: null }),
    ).toBe(false);
    expect(
      isCitizenCardRetrievable({ status: "published", audience: "citizen", validUntil: null }),
    ).toBe(true);
  });

  it("requires a reviewable extracted or manual source before publish", () => {
    expect(
      sourceIsReviewable({
        extractedText: null,
        manualText: null,
        bodyText: null,
        storagePath: "org/scan.pdf",
      }),
    ).toBe(false);
    expect(
      sourceIsReviewable({
        extractedText: null,
        manualText: "Transcripcion revisada",
        bodyText: null,
        storagePath: "org/scan.pdf",
      }),
    ).toBe(true);
  });
});
