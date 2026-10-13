import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { loadEvolutionResponse } from "../../test/evolution-fixtures.js";
import { HttpEvolutionClient, type EvolutionMediaRef } from "./client.js";
import { EvolutionError } from "./errors.js";

// Test constants - local base URL, global key and the line instance name.
const BASE_URL = "http://evolution.test:8080";
const API_KEY = "test-global-key";
const INSTANCE = "inspectoria";
const CDN_URL = "https://mmg.whatsapp.net/o1/v/t62.7118-24/f1/m231/inbound.enc";
const locationHelpPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../assets/inspectoria/location-help.png",
);

// Media reference - key + message content as stored in messages.raw (indexed mediaKey kept).
const mediaRef: EvolutionMediaRef = {
  key: { id: "3EB0A1B2C3D4E5F60002", remoteJid: "5492944000001@s.whatsapp.net", fromMe: false },
  message: {
    imageMessage: {
      url: CDN_URL,
      mimetype: "image/jpeg",
      mediaKey: { "0": 1, "1": 2, "2": 3, "3": 4 },
      directPath: "/o1/v/t62.7118-24/f1/m231/inbound.enc",
    },
  },
};

// Fake fetch - records calls and answers with a fixed status/body or a network failure.
type RecordedCall = { url: string; method: string; headers: Record<string, string>; body: unknown };

function fakeFetch(response: { status: number; body: unknown } | "network-error") {
  const calls: RecordedCall[] = [];
  const impl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    });
    if (response === "network-error") throw new TypeError("fetch failed");
    return new Response(JSON.stringify(response.body), {
      status: response.status,
      headers: { "content-type": "application/json" },
    });
  });
  return { calls, impl: impl as unknown as typeof fetch };
}

function clientWith(fetchImpl: typeof fetch) {
  return new HttpEvolutionClient(BASE_URL, API_KEY, fetchImpl);
}

// Error assertion - redacted code, no response body or phone echoed in the message.
async function expectEvolutionError(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(EvolutionError);
  expect((error as EvolutionError).code).toBe(code);
  expect((error as Error).message).not.toMatch(/5492944|onWhatsApp|Message not found|mmg\.whatsapp/);
}

// sendText - plain text only, Zod-parsed response, redacted errors.
describe("HttpEvolutionClient.sendText", () => {
  it("posts { number, text } to sendText with the apikey header and returns key.id", async () => {
    const fetch = fakeFetch({ status: 201, body: loadEvolutionResponse("send-text-200") });
    const result = await clientWith(fetch.impl).sendText({
      instance: INSTANCE,
      phone: "5492944000001",
      text: "¿Qué animal querés registrar?\n1. Perro\n2. Gato\n3. Otro",
    });

    expect(result).toEqual({ externalId: "3EB0F0E1D2C3B4A50001" });
    expect(fetch.calls).toHaveLength(1);
    expect(fetch.calls[0]?.url).toBe(`${BASE_URL}/message/sendText/${INSTANCE}`);
    expect(fetch.calls[0]?.method).toBe("POST");
    expect(fetch.calls[0]?.headers.apikey).toBe(API_KEY);
    expect(fetch.calls[0]?.body).toEqual({
      number: "5492944000001",
      text: "¿Qué animal querés registrar?\n1. Perro\n2. Gato\n3. Otro",
    });
  });

  it("only hits the plain-text endpoint, even when a caller passes legacy buttons", async () => {
    const fetch = fakeFetch({ status: 201, body: loadEvolutionResponse("send-text-200") });
    const legacy = {
      instance: INSTANCE,
      phone: "5492944000001",
      text: "Elegí una opción",
      buttons: [{ id: "dog", label: "Perro" }],
    };
    await clientWith(fetch.impl).sendText(legacy);

    expect(fetch.calls.map((call) => call.url)).toEqual([`${BASE_URL}/message/sendText/${INSTANCE}`]);
    expect(fetch.calls[0]?.body).not.toHaveProperty("buttons");
  });

  it.each([
    ["send-text-400-not-on-whatsapp", 400, "EVOLUTION_HTTP_400"],
    ["send-text-400-validation", 400, "EVOLUTION_HTTP_400"],
    ["send-text-500-disconnected", 500, "EVOLUTION_HTTP_500"],
    ["instance-404", 404, "EVOLUTION_HTTP_404"],
  ])("maps %s to %s-coded error without echoing the body", async (fixture, status, code) => {
    const fetch = fakeFetch({ status, body: loadEvolutionResponse(fixture) });
    await expectEvolutionError(
      clientWith(fetch.impl).sendText({ instance: INSTANCE, phone: "5492944000002", text: "hola" }),
      code,
    );
  });

  it("rejects a success body without key.id as EVOLUTION_BAD_RESPONSE", async () => {
    const fetch = fakeFetch({ status: 201, body: { status: "PENDING" } });
    await expectEvolutionError(
      clientWith(fetch.impl).sendText({ instance: INSTANCE, phone: "5492944000001", text: "hola" }),
      "EVOLUTION_BAD_RESPONSE",
    );
  });

  it("maps a network failure to EVOLUTION_NETWORK", async () => {
    const fetch = fakeFetch("network-error");
    await expectEvolutionError(
      clientWith(fetch.impl).sendText({ instance: INSTANCE, phone: "5492944000001", text: "hola" }),
      "EVOLUTION_NETWORK",
    );
  });
});

// sendImage - local help image as raw base64 through sendMedia.
describe("HttpEvolutionClient.sendImage", () => {
  it("posts the local file as base64 image media and returns key.id", async () => {
    const fetch = fakeFetch({ status: 201, body: loadEvolutionResponse("send-media-200") });
    const result = await clientWith(fetch.impl).sendImage({
      instance: INSTANCE,
      phone: "5492944000001",
      mediaPath: locationHelpPath,
      caption: "Así se comparte la ubicación",
    });

    expect(result).toEqual({ externalId: "3EB0F0E1D2C3B4A50002" });
    expect(fetch.calls[0]?.url).toBe(`${BASE_URL}/message/sendMedia/${INSTANCE}`);
    expect(fetch.calls[0]?.body).toMatchObject({
      number: "5492944000001",
      mediatype: "image",
      mimetype: "image/png",
      caption: "Así se comparte la ubicación",
      fileName: "location-help.png",
    });
    expect(String((fetch.calls[0]?.body as { media: string }).media)).toMatch(/^iVBORw0KGgo/);
  });
});

// downloadMedia - getBase64FromMediaMessage with key + content, never the CDN URL.
describe("HttpEvolutionClient.downloadMedia", () => {
  it("posts key + message content to getBase64FromMediaMessage and decodes the bytes", async () => {
    const fetch = fakeFetch({ status: 201, body: loadEvolutionResponse("get-base64-200") });
    const result = await clientWith(fetch.impl).downloadMedia({ instance: INSTANCE, media: mediaRef });

    expect(fetch.calls).toHaveLength(1);
    expect(fetch.calls[0]?.url).toBe(`${BASE_URL}/chat/getBase64FromMediaMessage/${INSTANCE}`);
    expect(fetch.calls[0]?.method).toBe("POST");
    expect(fetch.calls[0]?.headers.apikey).toBe(API_KEY);
    expect(fetch.calls[0]?.body).toEqual({
      message: { key: mediaRef.key, message: mediaRef.message },
      convertToMp4: false,
    });
    expect(result.mime).toBe("image/jpeg");
    expect(Array.from(result.bytes.slice(0, 3))).toEqual([0xff, 0xd8, 0xff]);
  });

  it("never fetches the WhatsApp CDN URL", async () => {
    const fetch = fakeFetch({ status: 201, body: loadEvolutionResponse("get-base64-200") });
    await clientWith(fetch.impl).downloadMedia({ instance: INSTANCE, media: mediaRef });

    expect(fetch.calls.every((call) => call.url.startsWith(BASE_URL))).toBe(true);
    expect(fetch.calls.some((call) => call.url.includes("mmg.whatsapp.net"))).toBe(false);
  });

  it.each([
    ["get-base64-400-not-found", 400, "EVOLUTION_HTTP_400"],
    ["get-base64-400-fetch-failed", 400, "EVOLUTION_HTTP_400"],
    ["instance-404", 404, "EVOLUTION_HTTP_404"],
  ])("maps %s to a redacted error", async (fixture, status, code) => {
    const fetch = fakeFetch({ status, body: loadEvolutionResponse(fixture) });
    await expectEvolutionError(
      clientWith(fetch.impl).downloadMedia({ instance: INSTANCE, media: mediaRef }),
      code,
    );
  });

  it("rejects a success body without base64 as EVOLUTION_BAD_RESPONSE", async () => {
    const fetch = fakeFetch({ status: 201, body: { mimetype: "image/jpeg", base64: "" } });
    await expectEvolutionError(
      clientWith(fetch.impl).downloadMedia({ instance: INSTANCE, media: mediaRef }),
      "EVOLUTION_BAD_RESPONSE",
    );
  });
});

// getConnectionState - Evolution states mapped to line states; failures are unknown.
describe("HttpEvolutionClient.getConnectionState", () => {
  it.each([
    [{ instance: { instanceName: INSTANCE, state: "open" } }, "connected"],
    [{ instance: { instanceName: INSTANCE, state: "connecting" } }, "connecting"],
    [{ instance: { instanceName: INSTANCE, state: "close" } }, "disconnected"],
    [{ instance: { instanceName: INSTANCE, state: "refused" } }, "unknown"],
    [{ instance: { instanceName: INSTANCE } }, "unknown"],
    [{ unexpected: true }, "unknown"],
  ])("maps %j to %s", async (body, expected) => {
    const fetch = fakeFetch({ status: 200, body });
    await expect(clientWith(fetch.impl).getConnectionState(INSTANCE)).resolves.toBe(expected);
    expect(fetch.calls[0]?.url).toBe(`${BASE_URL}/instance/connectionState/${INSTANCE}`);
    expect(fetch.calls[0]?.method).toBe("GET");
    expect(fetch.calls[0]?.headers.apikey).toBe(API_KEY);
  });

  it("reads the open and close fixtures", async () => {
    const open = fakeFetch({ status: 200, body: loadEvolutionResponse("connection-state-open") });
    const close = fakeFetch({ status: 200, body: loadEvolutionResponse("connection-state-close") });
    await expect(clientWith(open.impl).getConnectionState(INSTANCE)).resolves.toBe("connected");
    await expect(clientWith(close.impl).getConnectionState(INSTANCE)).resolves.toBe("disconnected");
  });

  it("returns unknown for a missing instance (404)", async () => {
    const fetch = fakeFetch({ status: 404, body: loadEvolutionResponse("instance-404") });
    await expect(clientWith(fetch.impl).getConnectionState(INSTANCE)).resolves.toBe("unknown");
  });

  it("returns unknown when Evolution is unreachable", async () => {
    const fetch = fakeFetch("network-error");
    await expect(clientWith(fetch.impl).getConnectionState(INSTANCE)).resolves.toBe("unknown");
  });
});
