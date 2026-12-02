// LLM provider adapter (HANDOFF §7.4). Providers never see API keys in the browser: the proxy provider calls the
// Cloudflare Worker, which holds them as secrets.

export interface Message {
  role: "user" | "assistant";
  content: string;
}

export interface GenerateRequest {
  system: string;
  messages: Message[];
  schema: object;
  signal: AbortSignal;
}

export interface GenerateResult {
  json: unknown;
  usage?: { in: number; out: number };
}

export type ProviderId = "mock" | "proxy" | "webllm";

export interface LLMProvider {
  id: ProviderId;
  label: string;
  generate(request: GenerateRequest): Promise<GenerateResult>;
}

export type ErrorKind = "timeout" | "rate_limited" | "bad_json" | "network";

export class ProviderError extends Error {
  readonly kind: ErrorKind;

  constructor(kind: ErrorKind, message: string) {
    super(message);
    this.name = "ProviderError";
    this.kind = kind;
  }
}
