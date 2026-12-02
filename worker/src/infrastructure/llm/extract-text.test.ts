import { describe, expect, it } from "vitest";
import { extractKnowledgeBody } from "./extract-text.js";

describe("extractKnowledgeBody", () => {
  it("prefers stored body text", () => {
    const result = extractKnowledgeBody({
      bodyText: "  Horario de Rentas  ",
      storagePath: "doc.pdf",
      fileBytes: new TextEncoder().encode("%PDF-"),
    });
    expect(result).toEqual({ text: "Horario de Rentas", error: null });
  });

  it("reads a simple PDF literal and fails closed on an empty file", () => {
    const pdf = new TextEncoder().encode(
      "%PDF-1.1\nBT /F1 12 Tf (Horario de Rentas) Tj ET\n%%EOF",
    );
    expect(
      extractKnowledgeBody({ bodyText: null, storagePath: "rentas.pdf", sourceKind: "pdf", fileBytes: pdf }).text,
    ).toContain("Horario de Rentas");
    expect(extractKnowledgeBody({ bodyText: null, storagePath: null, fileBytes: null }).error).toBe(
      "EMPTY_DOCUMENT",
    );
  });
});
