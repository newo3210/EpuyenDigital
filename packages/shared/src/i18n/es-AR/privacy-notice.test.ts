import { describe, expect, it } from "vitest";
import {
  COMPLETION_SINGLE_MESSAGE_MAX_CHARS,
  completionMessages,
  privacyNoticeText,
} from "./privacy-notice";

// Completion params - animal, citizen and municipal id used in the confirmation.
const params = {
  animalName: "Luna",
  citizenFullName: "Ana Pérez",
  municipalId: "EPU-2026-00001",
  privacyNoticeVersion: "v1",
};

// privacyNoticeText - Ley 25.326 informative notice, versioned.
describe("privacyNoticeText", () => {
  it("v1 states purpose, responsible office and access/correction/deletion rights", () => {
    const text = privacyNoticeText("v1");
    expect(text).toMatch(/25\.326/);
    expect(text).toMatch(/Inspector[ií]a/);
    expect(text).toMatch(/Municipalidad de Epuy[eé]n/);
    expect(text).toMatch(/registro/i);
    expect(text).toMatch(/acceso/i);
    expect(text).toMatch(/rectificaci[oó]n|correcci[oó]n/i);
    expect(text).toMatch(/supresi[oó]n|eliminaci[oó]n/i);
  });

  it("asks for no reply (informative only)", () => {
    expect(privacyNoticeText("v1")).not.toMatch(/acept|respond[eé]/i);
  });

  it("falls back to the latest known notice for an unknown version", () => {
    expect(privacyNoticeText("v999")).toBe(privacyNoticeText("v1"));
  });
});

// completionMessages - confirmation first, notice in the same or the next message.
describe("completionMessages", () => {
  it("returns the confirmation with animal, citizen and municipal id plus the notice", () => {
    const messages = completionMessages(params);
    expect(messages.length).toBeGreaterThanOrEqual(1);
    expect(messages.length).toBeLessThanOrEqual(2);
    expect(messages[0]).toContain("Luna");
    expect(messages[0]).toContain("Ana Pérez");
    expect(messages[0]).toContain("EPU-2026-00001");
    expect(messages.join("\n")).toContain(privacyNoticeText("v1"));
  });

  it("joins both when the combined text fits, otherwise sends the notice next", () => {
    const short = completionMessages(params);
    expect(short).toHaveLength(1);
    expect(short[0]!.length).toBeLessThanOrEqual(COMPLETION_SINGLE_MESSAGE_MAX_CHARS);

    const long = completionMessages({ ...params, animalName: "x".repeat(COMPLETION_SINGLE_MESSAGE_MAX_CHARS) });
    expect(long).toHaveLength(2);
    expect(long[1]).toBe(privacyNoticeText("v1"));
  });
});
