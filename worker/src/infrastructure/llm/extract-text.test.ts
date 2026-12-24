import { describe, expect, it } from "vitest";
import { extractKnowledgeBody, selectIndexText, splitPdfPages } from "./extract-text.js";
import { buildMinimalPdf } from "./minimal-pdf.js";

describe("extractKnowledgeBody", () => {
  it("does not let pasted text replace a stored PDF", async () => {
    const result = await extractKnowledgeBody({
      bodyText: "Texto pegado que no debe ganar",
      manualText: "Texto pegado que no debe ganar",
      storagePath: "doc.pdf",
      sourceKind: "pdf",
      fileBytes: buildMinimalPdf("Horario de Rentas"),
    });
    expect(result.error).toBeNull();
    expect(result.text).toContain("Horario de Rentas");
    expect(result.text).not.toContain("Texto pegado");
    expect(result.pages[0]?.page).toBe(1);
    expect(result.extractor).toBe("pdftotext-layout");
  });

  it("fails closed on an empty file and on an unreadable PDF", async () => {
    expect((await extractKnowledgeBody({ bodyText: null, storagePath: null, fileBytes: null })).error).toBe(
      "EMPTY_DOCUMENT",
    );
    const broken = await extractKnowledgeBody({
      bodyText: null,
      storagePath: "scan.pdf",
      sourceKind: "pdf",
      fileBytes: new TextEncoder().encode("%PDF-1.1\nnot a real pdf"),
    });
    expect(broken.text).toBe("");
    expect(broken.error).toBe("PDF_TEXT_UNAVAILABLE");
  });

  it("uses manual text only when there is no original file", async () => {
    const result = await extractKnowledgeBody({
      bodyText: null,
      manualText: "Transcripcion revisada",
      storagePath: null,
      fileBytes: null,
    });
    expect(result).toMatchObject({ text: "Transcripcion revisada", error: null, extractor: "manual" });
  });
});

describe("selectIndexText", () => {
  it("prefers extracted text and keeps manual text as a fallback source", () => {
    expect(
      selectIndexText({
        extractedText: "Texto extraido",
        manualText: "Texto manual",
        bodyText: "Pegado",
        storagePath: "a.pdf",
      }),
    ).toBe("Texto extraido");
    expect(
      selectIndexText({
        extractedText: null,
        manualText: "Texto manual",
        bodyText: "Pegado",
        storagePath: "a.pdf",
      }),
    ).toBe("Texto manual");
  });
});

describe("splitPdfPages", () => {
  it("keeps 1-based page numbers from form feeds", () => {
    expect(splitPdfPages("Pagina uno\fPagina dos\f")).toEqual([
      { page: 1, text: "Pagina uno" },
      { page: 2, text: "Pagina dos" },
    ]);
  });
});
