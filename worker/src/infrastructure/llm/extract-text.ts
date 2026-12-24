import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Extracted page - 1-based page number plus layout text from the winning extractor.
export type ExtractedPage = {
  page: number;
  text: string;
};

export type KnowledgeExtractResult = {
  text: string;
  pages: ExtractedPage[];
  error: string | null;
  extractor: string | null;
};

function looksLikePdf(bytes: Uint8Array, storagePath: string | null, sourceKind: string | null): boolean {
  if (sourceKind === "pdf") return true;
  if ((storagePath ?? "").toLowerCase().endsWith(".pdf")) return true;
  const header = new TextDecoder().decode(bytes.slice(0, 5));
  return header === "%PDF-";
}

// pdftotext layout - D4 winner. Reads an existing text layer and keeps columns.
async function extractPdfLayout(bytes: Uint8Array): Promise<KnowledgeExtractResult> {
  const dir = await mkdtemp(join(tmpdir(), "epuyen-pdf-"));
  const filePath = join(dir, "source.pdf");
  try {
    await writeFile(filePath, bytes);
    const text = await runPdftotext(filePath);
    const pages = splitPdfPages(text);
    const joined = pages
      .map((page) => page.text.trim())
      .filter(Boolean)
      .join("\n\n")
      .trim();
    if (!joined) {
      return { text: "", pages, error: "PDF_TEXT_UNAVAILABLE", extractor: "pdftotext-layout" };
    }
    return { text: joined, pages, error: null, extractor: "pdftotext-layout" };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "PDF_TEXT_UNAVAILABLE";
    const code = reason.includes("ENOENT") || reason.includes("EXTRACTOR_UNAVAILABLE")
      ? "EXTRACTOR_UNAVAILABLE"
      : "PDF_TEXT_UNAVAILABLE";
    return { text: "", pages: [], error: code, extractor: "pdftotext-layout" };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function runPdftotext(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("pdftotext", ["-layout", "-enc", "UTF-8", filePath, "-"], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const chunks: Buffer[] = [];
    const errors: Buffer[] = [];
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => errors.push(chunk));
    child.on("error", (error) => {
      reject(error);
    });
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(Buffer.concat(errors).toString("utf8") || "PDF_TEXT_UNAVAILABLE"));
        return;
      }
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
  });
}

// Page split - pdftotext writes a form feed after each page.
export function splitPdfPages(text: string): ExtractedPage[] {
  const rawPages = text.split("\f");
  const pages = rawPages
    .map((page, index) => ({ page: index + 1, text: page.replace(/\s+$/g, "") }))
    .filter((page, index, all) => page.text.trim().length > 0 || index < all.length - 1);
  return pages.filter((page) => page.text.trim().length > 0);
}

// extractKnowledgeBody - original file wins. Manual or pasted text never replaces a stored PDF.
export async function extractKnowledgeBody(input: {
  bodyText: string | null;
  manualText?: string | null;
  storagePath: string | null;
  sourceKind?: string | null;
  fileBytes?: Uint8Array | null;
}): Promise<KnowledgeExtractResult> {
  if (input.fileBytes && input.fileBytes.length > 0) {
    if (looksLikePdf(input.fileBytes, input.storagePath, input.sourceKind ?? null)) {
      return extractPdfLayout(input.fileBytes);
    }
    const decoded = new TextDecoder().decode(input.fileBytes).trim();
    if (!decoded) return { text: "", pages: [], error: "EMPTY_DOCUMENT", extractor: "utf8" };
    return { text: decoded, pages: [{ page: 1, text: decoded }], error: null, extractor: "utf8" };
  }

  const manual = input.manualText?.trim() || input.bodyText?.trim() || "";
  if (manual) {
    return { text: manual, pages: [{ page: 1, text: manual }], error: null, extractor: "manual" };
  }
  return { text: "", pages: [], error: "EMPTY_DOCUMENT", extractor: null };
}

// Index text - extracted source first, then a separate manual transcription.
export function selectIndexText(input: {
  extractedText: string | null;
  manualText: string | null;
  bodyText: string | null;
  storagePath: string | null;
}): string {
  if (input.extractedText?.trim()) return input.extractedText.trim();
  if (input.manualText?.trim()) return input.manualText.trim();
  if (!input.storagePath && input.bodyText?.trim()) return input.bodyText.trim();
  return "";
}
