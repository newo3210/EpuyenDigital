import type {
  DownloadedMedia,
  DownloadMediaParams,
  EvolutionClient,
  LineConnectionState,
  SendImageParams,
  SendTextParams,
  SentMessage,
} from "../infrastructure/evolution/client.js";

// MemoryEvolutionClient - fake for unit tests
export class MemoryEvolutionClient implements EvolutionClient {
  sent: Array<{
    phone: string;
    text: string;
    mediaPath?: string;
  }> = [];
  /** Decryptable media keyed by the CDN url inside the message content (what Evolution would fetch). */
  media = new Map<string, DownloadedMedia>();
  downloads: DownloadMediaParams[] = [];
  connectionState: LineConnectionState = "connected";
  /** When set, sendText / sendImage throw this error (Evolution down or rejecting). */
  sendError: Error | null = null;

  async sendText(params: SendTextParams): Promise<SentMessage> {
    if (this.sendError) throw this.sendError;
    this.sent.push({ phone: params.phone, text: params.text });
    return { externalId: `mem-${this.sent.length}` };
  }

  async sendImage(params: SendImageParams): Promise<SentMessage> {
    if (this.sendError) throw this.sendError;
    this.sent.push({
      phone: params.phone,
      text: params.caption ?? "",
      mediaPath: params.mediaPath,
    });
    return { externalId: `mem-img-${this.sent.length}` };
  }

  async downloadMedia(params: DownloadMediaParams): Promise<DownloadedMedia> {
    this.downloads.push(params);
    const hit = this.media.get(cdnUrlOf(params.media.message) ?? "");
    if (!hit) throw new Error("EVOLUTION_HTTP_400");
    return hit;
  }

  async getConnectionState(): Promise<LineConnectionState> {
    return this.connectionState;
  }
}

// cdnUrlOf - url of the first media node in the message content (image/document).
function cdnUrlOf(message: Record<string, unknown>): string | null {
  for (const node of Object.values(message)) {
    if (node && typeof node === "object" && typeof (node as { url?: unknown }).url === "string") {
      return (node as { url: string }).url;
    }
  }
  return null;
}
