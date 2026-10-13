// Image media limits - formats and size accepted by the private animal-media bucket.
export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;

// startsWith - byte-prefix check at an offset.
function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

// sniffImageMime - MIME from magic bytes only (JPEG, PNG, WebP); null for anything else.
export function sniffImageMime(bytes: Uint8Array): ImageMime | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  return null;
}

// imageExtension - storage file extension for an accepted image MIME.
export function imageExtension(mime: ImageMime): "jpg" | "png" | "webp" {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  return "webp";
}
