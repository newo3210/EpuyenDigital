import { describe, expect, it } from "vitest";
import { hashWebhookSecret, verifyWebhookSecret, type LineSecretHashes } from "./verify-secret";

// Fixtures - seed secret hash (same value Postgres stores) and a fixed clock.
const SEED_SECRET = "dev-webhook-secret-change-me";
const SEED_SECRET_SQL_HASH = "a05053d57329f1f2db9349167de240794c276dac91c96b239e8e2d970d5bedf0";
const NOW = new Date("2026-10-13T12:00:00.000Z");

function hashes(overrides: Partial<LineSecretHashes> = {}): LineSecretHashes {
  return {
    currentHash: hashWebhookSecret("new-secret"),
    previousHash: null,
    previousExpiresAt: null,
    ...overrides,
  };
}

// hashWebhookSecret - lowercase hex SHA-256 compatible with the SQL seed/rotation.
describe("hashWebhookSecret", () => {
  it("matches encode(sha256(convert_to(secret,'UTF8')),'hex') from Postgres", () => {
    expect(hashWebhookSecret(SEED_SECRET)).toBe(SEED_SECRET_SQL_HASH);
  });
});

// verifyWebhookSecret - current hash, grace window for previous hash, fail closed.
describe("verifyWebhookSecret", () => {
  it("returns 503 SECRET_NOT_CONFIGURED when the line has no current hash", () => {
    expect(verifyWebhookSecret(hashes({ currentHash: null }), "new-secret", NOW)).toEqual({
      ok: false,
      status: 503,
      code: "SECRET_NOT_CONFIGURED",
    });
  });

  it("returns 503 when the line has no secrets row at all", () => {
    expect(verifyWebhookSecret(null, "new-secret", NOW)).toMatchObject({ ok: false, status: 503 });
  });

  it("returns 401 UNAUTHORIZED on missing or empty secret", () => {
    for (const provided of [undefined, null, ""]) {
      expect(verifyWebhookSecret(hashes(), provided, NOW)).toEqual({
        ok: false,
        status: 401,
        code: "UNAUTHORIZED",
      });
    }
  });

  it("returns 401 on a wrong secret", () => {
    expect(verifyWebhookSecret(hashes(), "nope", NOW)).toMatchObject({ ok: false, status: 401 });
  });

  it("accepts the current secret by hash comparison", () => {
    expect(
      verifyWebhookSecret(hashes({ currentHash: SEED_SECRET_SQL_HASH }), SEED_SECRET, NOW),
    ).toEqual({ ok: true, matched: "current", consumePrevious: false });
  });

  it("never accepts the stored hash itself as the secret", () => {
    const stored = hashes();
    expect(verifyWebhookSecret(stored, stored.currentHash, NOW)).toMatchObject({ ok: false });
  });

  it("accepts the previous secret within the grace window", () => {
    const grace = hashes({
      previousHash: hashWebhookSecret("old-secret"),
      previousExpiresAt: "2026-10-14T11:00:00.000Z",
    });
    expect(verifyWebhookSecret(grace, "old-secret", NOW)).toEqual({
      ok: true,
      matched: "previous",
      consumePrevious: false,
    });
  });

  it("rejects the previous secret after the grace window", () => {
    const expired = hashes({
      previousHash: hashWebhookSecret("old-secret"),
      previousExpiresAt: "2026-10-13T11:59:59.000Z",
    });
    expect(verifyWebhookSecret(expired, "old-secret", NOW)).toEqual({
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
    });
  });

  it("asks to consume the previous hash on first use of the new secret", () => {
    const grace = hashes({
      previousHash: hashWebhookSecret("old-secret"),
      previousExpiresAt: "2026-10-14T11:00:00.000Z",
    });
    expect(verifyWebhookSecret(grace, "new-secret", NOW)).toEqual({
      ok: true,
      matched: "current",
      consumePrevious: true,
    });
  });

  it("rejects the previous secret once it has been consumed", () => {
    const consumed = hashes({ previousHash: null, previousExpiresAt: null });
    expect(verifyWebhookSecret(consumed, "old-secret", NOW)).toMatchObject({
      ok: false,
      status: 401,
    });
  });

  it("treats a malformed stored hash as misconfigured (fail closed)", () => {
    expect(verifyWebhookSecret(hashes({ currentHash: "not-hex" }), "new-secret", NOW)).toEqual({
      ok: false,
      status: 503,
      code: "SECRET_NOT_CONFIGURED",
    });
  });
});
