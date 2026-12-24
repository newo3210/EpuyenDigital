import { describe, expect, it } from "vitest";
import { extractKnowledgeBody, selectIndexText, splitPdfPages } from "./extract-text.js";
import { buildMinimalPdf, buildMinimalPdfPages } from "./minimal-pdf.js";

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

  it("keeps a blank page in a mixed PDF and stays ready", async () => {
    const result = await extractKnowledgeBody({
      bodyText: null,
      storagePath: "mixto.pdf",
      sourceKind: "pdf",
      fileBytes: buildMinimalPdfPages(["Horario de Rentas", ""]),
    });
    expect(result.error).toBeNull();
    expect(result.pages).toEqual([
      { page: 1, text: expect.stringContaining("Horario de Rentas") },
      { page: 2, text: "" },
    ]);
    expect(result.text).toContain("Horario de Rentas");
  });

  it("fails closed when every PDF page lacks text", async () => {
    const result = await extractKnowledgeBody({
      bodyText: null,
      storagePath: "scan.pdf",
      sourceKind: "pdf",
      fileBytes: buildMinimalPdfPages(["", ""]),
    });
    expect(result.text).toBe("");
    expect(result.error).toBe("PDF_TEXT_UNAVAILABLE");
    expect(result.pages.map((page) => page.page)).toEqual([1, 2]);
    expect(result.pages.every((page) => page.text === "")).toBe(true);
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

  it("keeps an empty interior page and drops only the trailing form-feed artifact", () => {
    expect(splitPdfPages("Pagina uno\f\fPagina tres\f")).toEqual([
      { page: 1, text: "Pagina uno" },
      { page: 2, text: "" },
      { page: 3, text: "Pagina tres" },
    ]);
  });
});
