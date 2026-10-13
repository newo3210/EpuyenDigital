import type { EvolutionClient } from "../infrastructure/evolution/client.js";

// MemoryEvolutionClient - fake for unit tests
export class MemoryEvolutionClient implements EvolutionClient {
  sent: Array<{
    phone: string;
    text: string;
    buttons?: { id: string; label: string }[];
    mediaPath?: string;
  }> = [];
  media = new Map<string, { bytes: Uint8Array; mime: string }>();

  async sendText(params: {
    instance: string;
    phone: string;
    text: string;
    buttons?: { id: string; label: string }[];
  }): Promise<{ externalId: string }> {
    this.sent.push({ phone: params.phone, text: params.text, buttons: params.buttons });
    return { externalId: `mem-${this.sent.length}` };
  }

  async sendImage(params: {
    instance: string;
    phone: string;
    mediaPath: string;
    caption?: string;
  }): Promise<{ externalId: string }> {
    this.sent.push({
      phone: params.phone,
      text: params.caption ?? "",
      mediaPath: params.mediaPath,
    });
    return { externalId: `mem-img-${this.sent.length}` };
  }

  async downloadMedia(url: string): Promise<{ bytes: Uint8Array; mime: string }> {
    const hit = this.media.get(url);
    if (!hit) throw new Error("EVOLUTION_MEDIA_FAILED:404");
    return hit;
  }
}
