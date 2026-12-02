import { describe, expect, it, vi } from "vitest";
import { MissingChatClient, OpenAiCompatibleChatClient } from "./chat-client.js";
import { MissingEmbeddingClient, OpenAiCompatibleEmbeddingClient } from "./embedding-client.js";

describe("OpenAI-compatible LLM clients", () => {
  it("fails clearly when chat or embeddings are not configured", async () => {
    await expect(new MissingChatClient().completeJson({ system: "s", user: "u" })).rejects.toThrow(
      /CHAT_NOT_CONFIGURED/,
    );
    await expect(new MissingEmbeddingClient().embed(["hola"])).rejects.toThrow(/EMBEDDING_NOT_CONFIGURED/);
    const chat = new OpenAiCompatibleChatClient({
      baseUrl: "",
      apiKey: "",
      model: "local",
      timeoutMs: 1000,
    });
    await expect(chat.completeJson({ system: "s", user: "u" })).rejects.toThrow(/CHAT_NOT_CONFIGURED/);
  });

  it("posts chat completions and embeddings to the configured base URL", async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
      if (String(url).endsWith("/chat/completions")) {
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ answerText: "Hola" }) } }],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ data: [{ index: 0, embedding: [0.1, 0.2] }] }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const chat = new OpenAiCompatibleChatClient({
      baseUrl: "http://127.0.0.1:1234/v1",
      apiKey: "lm-studio",
      model: "local-model",
      timeoutMs: 1000,
    });
    const embedding = new OpenAiCompatibleEmbeddingClient({
      baseUrl: "http://127.0.0.1:1234/v1/",
      apiKey: "lm-studio",
      model: "embed",
      timeoutMs: 1000,
    });
    await expect(chat.completeJson({ system: "sistema", user: "consulta" })).resolves.toEqual({
      answerText: "Hola",
    });
    await expect(embedding.embed(["texto"])).resolves.toEqual([[0.1, 0.2]]);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://127.0.0.1:1234/v1/chat/completions");
    const chatInit = fetchMock.mock.calls[0]?.[1];
    const chatBody = JSON.parse(String(chatInit?.body));
    expect(chatBody.response_format).toBeUndefined();
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe("http://127.0.0.1:1234/v1/embeddings");
    vi.unstubAllGlobals();
  });

  it("parses JSON wrapped in markdown and does not send json_object by default", async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: '```json\n{"answerText":"Listo","citationChunkIds":["c1"],"proposedAttachDocumentIds":[],"confidence":0.8}\n```',
              },
            },
          ],
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    const chat = new OpenAiCompatibleChatClient({
      baseUrl: "http://127.0.0.1:1234/v1",
      apiKey: "lm-studio",
      model: "local-model",
      timeoutMs: 1000,
    });
    await expect(chat.completeJson({ system: "sistema", user: "consulta" })).resolves.toMatchObject({
      answerText: "Listo",
    });
    vi.unstubAllGlobals();
  });
});
