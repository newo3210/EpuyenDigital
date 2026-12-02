import { completeOpenAiJson, type OpenAiChatConfig } from "@epuyen/shared";

// Chat client - OpenAI-compatible JSON completions for grounded drafts.

export type ChatClientConfig = OpenAiChatConfig;

export type ChatClient = {
  completeJson(input: { system: string; user: string }): Promise<unknown>;
};

// OpenAiCompatibleChatClient - POST /chat/completions and return the message JSON.
export class OpenAiCompatibleChatClient implements ChatClient {
  constructor(private readonly config: ChatClientConfig) {}

  async completeJson(input: { system: string; user: string }): Promise<unknown> {
    return completeOpenAiJson(this.config, input);
  }
}

// MissingChatClient - explicit failure when the base URL or key is absent.
export class MissingChatClient implements ChatClient {
  async completeJson(_input: { system: string; user: string }): Promise<unknown> {
    throw new Error("CHAT_NOT_CONFIGURED");
  }
}
