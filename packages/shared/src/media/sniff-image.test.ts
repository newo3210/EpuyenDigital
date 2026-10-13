import { describe, expect, it } from "vitest";
import { MAX_MEDIA_BYTES, imageExtension, sniffImageMime } from "./sniff-image";

// Magic numbers - minimal headers for the accepted formats and common rejects.
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56]);
const PDF = Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]);
const GIF = Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
const RIFF_WAVE = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45]);

// sniffImageMime - MIME from bytes only (JPEG, PNG, WebP), never from the sender's claim.
describe("sniffImageMime", () => {
  it.each([
    ["JPEG", JPEG, "image/jpeg"],
    ["PNG", PNG, "image/png"],
    ["WebP", WEBP, "image/webp"],
  ])("detects %s", (_label, bytes, mime) => {
    expect(sniffImageMime(bytes)).toBe(mime);
  });

  it.each([
    ["PDF", PDF],
    ["GIF", GIF],
    ["RIFF WAVE audio", RIFF_WAVE],
    ["empty", new Uint8Array()],
    ["truncated JPEG", Uint8Array.from([0xff, 0xd8])],
  ])("rejects %s", (_label, bytes) => {
    expect(sniffImageMime(bytes)).toBeNull();
  });
});

// imageExtension / size limit - storage naming and the bucket's 10 MB cap.
describe("image storage helpers", () => {
  it("maps accepted MIME types to file extensions", () => {
    expect(imageExtension("image/jpeg")).toBe("jpg");
    expect(imageExtension("image/png")).toBe("png");
    expect(imageExtension("image/webp")).toBe("webp");
  });

  it("caps media at 10 MB like the animal-media bucket", () => {
    expect(MAX_MEDIA_BYTES).toBe(10 * 1024 * 1024);
  });
});
