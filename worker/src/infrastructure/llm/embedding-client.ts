import { embedOpenAiTexts, type OpenAiEmbeddingConfig } from "@epuyen/shared";

// Embedding client - OpenAI-compatible /embeddings for knowledge chunks.

export type EmbeddingClientConfig = OpenAiEmbeddingConfig;

export type EmbeddingClient = {
  embed(texts: string[]): Promise<number[][]>;
};

// OpenAiCompatibleEmbeddingClient - one request, vectors ordered like the input.
export class OpenAiCompatibleEmbeddingClient implements EmbeddingClient {
  constructor(private readonly config: EmbeddingClientConfig) {}

  async embed(texts: string[]): Promise<number[][]> {
    return embedOpenAiTexts(this.config, texts);
  }
}

// MissingEmbeddingClient - indexing falls back to text search when this is not wired.
export class MissingEmbeddingClient implements EmbeddingClient {
  async embed(_texts: string[]): Promise<number[][]> {
    throw new Error("EMBEDDING_NOT_CONFIGURED");
  }
}
