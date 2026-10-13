import { describe, expect, it } from "vitest";
import { animalDraftSchema } from "./animal";
import { citizenUpsertSchema } from "./citizen";
import { evolutionWebhookSchema } from "./evolution-webhook";
import { jobPayloadSchema, sendOutboundJobSchema } from "./jobs";
import { outboundTextSchema } from "./outbound";
import { registrationSessionSchema } from "./registration-session";

describe("Zod contracts", () => {
  it("accepts normalized webhook", () => {
    const parsed = evolutionWebhookSchema.parse({
      externalId: "wamid.1",
      instance: "inspectoria",
      phoneRaw: "+54 9 2944 216586",
      phoneNormalized: "5492944216586",
      kind: "text",
      text: "hola",
    });
    expect(parsed.kind).toBe("text");
  });

  it("validates registration session and citizen/animal drafts", () => {
    expect(() =>
      registrationSessionSchema.parse({
        orgId: "00000000-0000-4000-8000-000000000001",
        lineId: "00000000-0000-4000-8000-000000000002",
        phoneNormalized: "5492944216586",
        step: "welcome",
        expiresAt: new Date().toISOString(),
      }),
    ).not.toThrow();

    expect(
      citizenUpsertSchema.parse({
        fullName: "Ana",
        documentId: "30111222",
        addressLine: "Calle 1",
        phoneNormalized: "5491111111111",
      }).fullName,
    ).toBe("Ana");

    expect(
      citizenUpsertSchema.parse({
        fullName: "Ana",
        documentId: "30111222",
        addressLine: "Calle 1",
        neighborhood: null,
        latitude: null,
        longitude: null,
        privacyConsentAt: null,
        phoneNormalized: "5491111111111",
      }).latitude,
    ).toBeNull();

    expect(
      animalDraftSchema.parse({
        name: "Luna",
        species: "dog",
        sex: "female",
        breedColor: "mestiza negra",
        size: "medium",
        ageStage: "adulto",
        sterilized: "yes",
        rabiesStatus: "unknown",
      }).rabiesStatus,
    ).toBe("unknown");
  });

  it("validates outbound and job payloads", () => {
    expect(
      outboundTextSchema.parse({
        phone: "5492944216586",
        text: "Hola",
        lineId: "00000000-0000-4000-8000-000000000002",
      }).phone,
    ).toBe("5492944216586");

    expect(
      jobPayloadSchema.parse({
        type: "process_inbound",
        messageId: "00000000-0000-4000-8000-000000000003",
        lineId: "00000000-0000-4000-8000-000000000002",
        orgId: "00000000-0000-4000-8000-000000000001",
      }).type,
    ).toBe("process_inbound");
  });

  it("exposes only inbound, media, outbound and completion job types (D17, D9)", () => {
    const types = jobPayloadSchema.options.map((option) => option.shape.type.value).sort();
    expect(types).toEqual(["complete_registration", "download_media", "process_inbound", "send_outbound"]);
  });

  it("drops interactive buttons from outbound payloads (numbered text menus only)", () => {
    const legacyButtons = [{ id: "dog", label: "Perro" }];
    const outbound = outboundTextSchema.parse({
      phone: "5492944216586",
      text: "Hola",
      lineId: "00000000-0000-4000-8000-000000000002",
      buttons: legacyButtons,
    });
    const job = jobPayloadSchema.parse({
      type: "send_outbound",
      lineId: "00000000-0000-4000-8000-000000000002",
      phone: "5492944216586",
      text: "Hola",
      buttons: legacyButtons,
    });

    expect(outbound).not.toHaveProperty("buttons");
    expect(job).not.toHaveProperty("buttons");
    expect(Object.keys(sendOutboundJobSchema.shape)).not.toContain("buttons");
  });

  it("download_media carries the area and no media URL (D8)", () => {
    const job = jobPayloadSchema.parse({
      type: "download_media",
      messageId: "00000000-0000-4000-8000-000000000003",
      orgId: "00000000-0000-4000-8000-000000000001",
      areaId: "00000000-0000-4000-8000-0000000000a1",
      kind: "animal",
      mediaUrl: "https://mmg.whatsapp.net/o1/v/inbound.enc",
    });

    expect(job).toMatchObject({ areaId: "00000000-0000-4000-8000-0000000000a1" });
    expect(job).not.toHaveProperty("mediaUrl");
    expect(
      jobPayloadSchema.safeParse({
        type: "download_media",
        messageId: "00000000-0000-4000-8000-000000000003",
        orgId: "00000000-0000-4000-8000-000000000001",
        kind: "animal",
      }).success,
    ).toBe(false);
  });

  it("rejects horse species", () => {
    expect(() =>
      animalDraftSchema.parse({
        name: "Rocinante",
        species: "horse",
        sex: "male",
        breedColor: "alazan",
        size: "large",
        ageStage: "adulto",
        sterilized: "no",
        rabiesStatus: "pending",
      }),
    ).toThrow();
  });
});
