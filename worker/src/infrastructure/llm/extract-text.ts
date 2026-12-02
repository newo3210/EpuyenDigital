// Text extract - plain files decode as UTF-8. PDF support is literal "(...) Tj" only.
// Compressed municipal PDFs return PDF_TEXT_UNAVAILABLE. Paste body_text for those files.

function pdfLiteralText(bytes: Uint8Array): string {
  const source = new TextDecoder("latin1").decode(bytes);
  const parts: string[] = [];
  const literal = /\((?:\\\)|\\.|[^)])*\)\s*Tj/g;
  for (const match of source.matchAll(literal)) {
    const raw = match[0].replace(/\)\s*Tj$/, "");
    const inner = raw.slice(1);
    parts.push(inner.replace(/\\n/g, "\n").replace(/\\([()\\])/g, "$1"));
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function looksLikePdf(bytes: Uint8Array, storagePath: string | null, sourceKind: string | null): boolean {
  if (sourceKind === "pdf") return true;
  if ((storagePath ?? "").toLowerCase().endsWith(".pdf")) return true;
  const header = new TextDecoder().decode(bytes.slice(0, 5));
  return header === "%PDF-";
}

// extractKnowledgeBody - body_text wins; otherwise decode storage bytes.
export function extractKnowledgeBody(input: {
  bodyText: string | null;
  storagePath: string | null;
  sourceKind?: string | null;
  fileBytes?: Uint8Array | null;
}): { text: string; error: string | null } {
  const inline = input.bodyText?.trim() ?? "";
  if (inline) return { text: inline, error: null };
  if (!input.fileBytes || input.fileBytes.length === 0) {
    return { text: "", error: "EMPTY_DOCUMENT" };
  }
  if (looksLikePdf(input.fileBytes, input.storagePath, input.sourceKind ?? null)) {
    const text = pdfLiteralText(input.fileBytes);
    if (!text) return { text: "", error: "PDF_TEXT_UNAVAILABLE" };
    return { text, error: null };
  }
  const decoded = new TextDecoder().decode(input.fileBytes).trim();
  if (!decoded) return { text: "", error: "EMPTY_DOCUMENT" };
  return { text: decoded, error: null };
}
