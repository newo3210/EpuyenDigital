import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { EvolutionError } from "./errors.js";
import {
  base64MediaResponseSchema,
  connectionStateResponseSchema,
  mapConnectionState,
  sentMessageResponseSchema,
  type EvolutionMediaRef,
  type LineConnectionState,
} from "./schemas.js";

export type { EvolutionMediaRef, LineConnectionState } from "./schemas.js";

// Client params - plain text, local help image and media reference inputs.
export type SendTextParams = { instance: string; phone: string; text: string };
export type SendImageParams = { instance: string; phone: string; mediaPath: string; caption?: string };
export type DownloadMediaParams = { instance: string; media: EvolutionMediaRef };
export type SentMessage = { externalId: string };
export type DownloadedMedia = { bytes: Uint8Array; mime: string };

// Evolution client port - outbound text/image, media download and connection state.
export type EvolutionClient = {
  sendText(params: SendTextParams): Promise<SentMessage>;
  sendImage(params: SendImageParams): Promise<SentMessage>;
  downloadMedia(params: DownloadMediaParams): Promise<DownloadedMedia>;
  getConnectionState(instance: string): Promise<LineConnectionState>;
};

// guessMime - MIME for the bundled help image by file extension.
function guessMime(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  return "application/octet-stream";
}

// HttpEvolutionClient - Evolution API v2.3.7 adapter; errors carry redacted codes only.
export class HttpEvolutionClient implements EvolutionClient {
  private readonly baseUrl: string;

  constructor(
    baseUrl: string,
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, "");
  }

  // sendText - POST /message/sendText with { number, text }; menus are numbered text.
  async sendText(params: SendTextParams): Promise<SentMessage> {
    const json = await this.request("POST", `/message/sendText/${params.instance}`, {
      number: params.phone,
      text: params.text,
    });
    const parsed = parseResponse(sentMessageResponseSchema, json);
    return { externalId: parsed.key.id };
  }

  // sendImage - POST /message/sendMedia with the local file as raw base64.
  async sendImage(params: SendImageParams): Promise<SentMessage> {
    const bytes = await readFile(params.mediaPath);
    const json = await this.request("POST", `/message/sendMedia/${params.instance}`, {
      number: params.phone,
      mediatype: "image",
      mimetype: guessMime(params.mediaPath),
      caption: params.caption ?? "",
      media: Buffer.from(bytes).toString("base64"),
      fileName: path.basename(params.mediaPath),
    });
    const parsed = parseResponse(sentMessageResponseSchema, json);
    return { externalId: parsed.key.id };
  }

  // downloadMedia - Evolution decrypts from key + content; the WhatsApp CDN is never called.
  async downloadMedia(params: DownloadMediaParams): Promise<DownloadedMedia> {
    const json = await this.request("POST", `/chat/getBase64FromMediaMessage/${params.instance}`, {
      message: { key: params.media.key, message: params.media.message },
      convertToMp4: false,
    });
    const parsed = parseResponse(base64MediaResponseSchema, json);
    return {
      bytes: new Uint8Array(Buffer.from(parsed.base64, "base64")),
      mime: parsed.mimetype ?? "application/octet-stream",
    };
  }

  // getConnectionState - never throws; any failure reads as unknown.
  async getConnectionState(instance: string): Promise<LineConnectionState> {
    try {
      const json = await this.request("GET", `/instance/connectionState/${instance}`);
      const parsed = connectionStateResponseSchema.safeParse(json);
      return parsed.success ? mapConnectionState(parsed.data.instance.state) : "unknown";
    } catch {
      return "unknown";
    }
  }

  // request - fetch with the global apikey; maps transport/HTTP/body failures to EvolutionError.
  private async request(method: "GET" | "POST", route: string, body?: unknown): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${route}`, {
        method,
        headers: {
          apikey: this.apiKey,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new EvolutionError("EVOLUTION_NETWORK");
    }
    if (!response.ok) {
      throw new EvolutionError(`EVOLUTION_HTTP_${response.status}`, response.status);
    }
    try {
      return await response.json();
    } catch {
      throw new EvolutionError("EVOLUTION_BAD_RESPONSE", response.status);
    }
  }
}

// parseResponse - Zod-validate a success body without echoing it on failure.
function parseResponse<T>(schema: z.ZodType<T>, json: unknown): T {
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new EvolutionError("EVOLUTION_BAD_RESPONSE");
  return parsed.data;
}
