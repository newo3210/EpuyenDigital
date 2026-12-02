// Chat client - OpenAI-compatible JSON completions for grounded drafts.

export type ChatClientConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
};

export type ChatClient = {
  completeJson(input: { system: string; user: string }): Promise<unknown>;
};

// OpenAiCompatibleChatClient - POST /chat/completions and return the message JSON.
export class OpenAiCompatibleChatClient implements ChatClient {
  constructor(private readonly config: ChatClientConfig) {}

  async completeJson(input: { system: string; user: string }): Promise<unknown> {
    if (!this.config.baseUrl || !this.config.apiKey) {
      throw new Error("CHAT_NOT_CONFIGURED");
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const res = await fetch(`${this.config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: input.system },
            { role: "user", content: input.user },
          ],
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`CHAT_HTTP_${res.status}`);
      }
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = json.choices?.[0]?.message?.content ?? "";
      return JSON.parse(raw) as unknown;
    } finally {
      clearTimeout(timer);
    }
  }
}

// MissingChatClient - explicit failure when the base URL or key is absent.
export class MissingChatClient implements ChatClient {
  async completeJson(_input: { system: string; user: string }): Promise<unknown> {
    throw new Error("CHAT_NOT_CONFIGURED");
  }
}
