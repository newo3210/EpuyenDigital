import { createHash, timingSafeEqual } from "node:crypto";

// Webhook secret - SHA-256 hash comparison with a grace window for the rotated-out secret

// Stored line secret hashes - current hash, previous hash and its expiry (ISO string).
export type LineSecretHashes = {
  currentHash: string | null;
  previousHash: string | null;
  previousExpiresAt: string | null;
};

// Verification outcome - which hash matched and whether the previous hash must be consumed.
export type SecretCheckResult =
  | { ok: true; matched: "current" | "previous"; consumePrevious: boolean }
  | { ok: false; status: 401 | 503; code: "UNAUTHORIZED" | "SECRET_NOT_CONFIGURED" };

const HEX_SHA256 = /^[0-9a-f]{64}$/;

// hashWebhookSecret - lowercase hex SHA-256 of the UTF-8 secret (same as the SQL seed and rotation).
export function hashWebhookSecret(secret: string): string {
  return createHash("sha256").update(secret, "utf8").digest("hex");
}

// hashesEqual - constant-time comparison of two hex digests of equal length.
function hashesEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

// verifyWebhookSecret - fail closed without a valid current hash; 401 on missing or wrong secret.
export function verifyWebhookSecret(
  hashes: LineSecretHashes | null,
  providedSecret: string | undefined | null,
  now: Date = new Date(),
): SecretCheckResult {
  const currentHash = hashes?.currentHash ?? null;
  if (!currentHash || !HEX_SHA256.test(currentHash)) {
    return { ok: false, status: 503, code: "SECRET_NOT_CONFIGURED" };
  }
  if (!providedSecret) {
    return { ok: false, status: 401, code: "UNAUTHORIZED" };
  }

  const providedHash = hashWebhookSecret(providedSecret);
  const previousHash = hashes?.previousHash ?? null;
  const previousExpiresAt = hashes?.previousExpiresAt ? Date.parse(hashes.previousExpiresAt) : NaN;
  const previousActive =
    previousHash !== null && HEX_SHA256.test(previousHash) && previousExpiresAt > now.getTime();

  if (hashesEqual(providedHash, currentHash)) {
    return { ok: true, matched: "current", consumePrevious: previousHash !== null };
  }
  if (previousActive && hashesEqual(providedHash, previousHash)) {
    return { ok: true, matched: "previous", consumePrevious: false };
  }
  return { ok: false, status: 401, code: "UNAUTHORIZED" };
}
