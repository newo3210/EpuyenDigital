import { describe, expect, it } from "vitest";
import { MAX_MEDIA_BYTES } from "./sniff-image";
import { MAX_DOCUMENT_BYTES, documentExtension, sniffDocumentMime } from "./sniff-document";

const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const PDF = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
const EXE = Uint8Array.from([0x4d, 0x5a, 0x90, 0x00]);

describe("sniffDocumentMime", () => {
  it.each([
    ["JPEG", JPEG, "image/jpeg"],
    ["PNG", PNG, "image/png"],
    ["PDF", PDF, "application/pdf"],
  ])("detects %s", (_label, bytes, mime) => {
    expect(sniffDocumentMime(bytes)).toBe(mime);
  });

  it.each([
    ["EXE", EXE],
    ["empty", new Uint8Array()],
    ["truncated PDF", Uint8Array.from([0x25, 0x50])],
  ])("rejects %s", (_label, bytes) => {
    expect(sniffDocumentMime(bytes)).toBeNull();
  });
});

describe("document storage helpers", () => {
  it("maps accepted MIME types to file extensions", () => {
    expect(documentExtension("image/jpeg")).toBe("jpg");
    expect(documentExtension("application/pdf")).toBe("pdf");
  });

  it("caps documents at 10 MB like the inspectoria-files bucket", () => {
    expect(MAX_DOCUMENT_BYTES).toBe(MAX_MEDIA_BYTES);
  });
});
