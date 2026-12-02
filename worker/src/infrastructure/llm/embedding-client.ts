// Embedding client - OpenAI-compatible /embeddings for knowledge chunks.

export type EmbeddingClientConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
};

export type EmbeddingClient = {
  embed(texts: string[]): Promise<number[][]>;
};

type EmbeddingResponse = {
  data?: Array<{ index?: number; embedding?: number[] }>;
};

// OpenAiCompatibleEmbeddingClient - one request, vectors ordered like the input.
export class OpenAiCompatibleEmbeddingClient implements EmbeddingClient {
  constructor(private readonly config: EmbeddingClientConfig) {}

  async embed(texts: string[]): Promise<number[][]> {
    if (!this.config.baseUrl || !this.config.apiKey) {
      throw new Error("EMBEDDING_NOT_CONFIGURED");
    }
    if (texts.length === 0) return [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const res = await fetch(`${this.config.baseUrl.replace(/\/$/, "")}/embeddings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.config.apiKey}`,
        },
        body: JSON.stringify({
          model: this.config.model,
          input: texts,
        }),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`EMBEDDING_HTTP_${res.status}`);
      }
      const json = (await res.json()) as EmbeddingResponse;
      const rows = [...(json.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      if (rows.length !== texts.length || rows.some((row) => !row.embedding?.length)) {
        throw new Error("EMBEDDING_SHAPE");
      }
      return rows.map((row) => row.embedding ?? []);
    } finally {
      clearTimeout(timer);
    }
  }
}

// MissingEmbeddingClient - indexing falls back to text search when this is not wired.
export class MissingEmbeddingClient implements EmbeddingClient {
  async embed(_texts: string[]): Promise<number[][]> {
    throw new Error("EMBEDDING_NOT_CONFIGURED");
  }
}
