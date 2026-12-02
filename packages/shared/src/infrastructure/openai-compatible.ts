// OpenAI-compatible HTTP - chat JSON and embeddings shared by the worker and the panel.

export type OpenAiChatConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  responseFormat?: "text" | "json_object";
};

export type OpenAiEmbeddingConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
};

// Model JSON - fenced markdown or a JSON object embedded in the message content.
export function extractJsonFromModelText(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced?.[1] ?? trimmed).trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) {
    throw new Error("CHAT_JSON_PARSE");
  }
  try {
    return JSON.parse(body.slice(start, end + 1)) as unknown;
  } catch {
    throw new Error("CHAT_JSON_PARSE");
  }
}

async function postChat(
  config: OpenAiChatConfig,
  input: { system: string; user: string },
  responseFormat: "text" | "json_object",
  signal: AbortSignal,
): Promise<Response> {
  const body: Record<string, unknown> = {
    model: config.model,
    temperature: 0.2,
    messages: [
      { role: "system", content: input.system },
      { role: "user", content: input.user },
    ],
  };
  if (responseFormat === "json_object") {
    body.response_format = { type: "json_object" };
  }
  return fetch(`${config.baseUrl.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
    signal,
  });
}

// completeOpenAiJson - plain text by default so LM Studio is not forced into json_object.
export async function completeOpenAiJson(
  config: OpenAiChatConfig,
  input: { system: string; user: string },
): Promise<unknown> {
  if (!config.baseUrl || !config.apiKey) {
    throw new Error("CHAT_NOT_CONFIGURED");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    let format = config.responseFormat ?? "text";
    let res = await postChat(config, input, format, controller.signal);
    if (!res.ok && res.status === 400 && format === "json_object") {
      format = "text";
      res = await postChat(config, input, format, controller.signal);
    }
    if (!res.ok) {
      throw new Error(`CHAT_HTTP_${res.status}`);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = json.choices?.[0]?.message?.content ?? "";
    return extractJsonFromModelText(raw);
  } finally {
    clearTimeout(timer);
  }
}

// embedOpenAiTexts - one embeddings request, vectors ordered like the input.
export async function embedOpenAiTexts(config: OpenAiEmbeddingConfig, texts: string[]): Promise<number[][]> {
  if (!config.baseUrl || !config.apiKey) {
    throw new Error("EMBEDDING_NOT_CONFIGURED");
  }
  if (texts.length === 0) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const res = await fetch(`${config.baseUrl.replace(/\/$/, "")}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({ model: config.model, input: texts }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`EMBEDDING_HTTP_${res.status}`);
    }
    const json = (await res.json()) as {
      data?: Array<{ index?: number; embedding?: number[] }>;
    };
    const rows = [...(json.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    if (rows.length !== texts.length || rows.some((row) => !row.embedding?.length)) {
      throw new Error("EMBEDDING_SHAPE");
    }
    return rows.map((row) => row.embedding ?? []);
  } finally {
    clearTimeout(timer);
  }
}
