import { imageExtension, sniffImageMime, type ImageMime } from "./sniff-image";

export type DocumentMime = ImageMime | "application/pdf";

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

// sniffDocumentMime - image magic bytes or a PDF header; null for anything else.
export function sniffDocumentMime(bytes: Uint8Array): DocumentMime | null {
  const image = sniffImageMime(bytes);
  if (image) return image;
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return "application/pdf";
  }
  return null;
}

// documentExtension - storage file extension for an accepted document MIME.
export function documentExtension(mime: DocumentMime): "jpg" | "png" | "webp" | "pdf" {
  if (mime === "application/pdf") return "pdf";
  return imageExtension(mime);
}
