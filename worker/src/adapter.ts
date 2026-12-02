// One OpenAI-compatible adapter for Gemini, Groq and Sarvam (PLAN §1). It is pure apart from the injected fetch, so
// the Worker, the trace recorder and bench/ share it. It never logs prompts, replies or keys.
import { ProviderError, type Message } from "../../src/agent/providers/types";
import MODELS from "../models.json";

export type ProviderName = "gemini" | "groq" | "sarvam";
export type SecretName = "GEMINI_API_KEY" | "GROQ_API_KEY" | "SARVAM_API_KEY";

/** How the provider is asked for JSON: strict schema, best-effort schema, any JSON object, or prompt only. */
export type JsonMode = "strict" | "schema" | "object" | "none";

export interface ModelEntry {
  /** Short alias the app and bench use; the provider's model ID can change without touching callers. */
  id: string;
  label: string;
  provider: ProviderName;
  model: string;
  json: JsonMode;
  reasoning?: string;
  maxTokens?: number;
  /** Provider-specific request fields, merged last. */
  extra?: Record<string, unknown>;
  /** Offered in Compose through the Worker. Others are for bench/ only. */
  app?: boolean;
}

interface ProviderSpec {
  url: string;
  secret: SecretName;
  headers: (key: string) => Record<string, string>;
}

export const PROVIDERS: Readonly<Record<ProviderName, ProviderSpec>> = {
  gemini: {
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    secret: "GEMINI_API_KEY",
    headers: (key) => ({ authorization: `Bearer ${key}` }),
  },
  groq: {
    url: "https://api.groq.com/openai/v1/chat/completions",
    secret: "GROQ_API_KEY",
    headers: (key) => ({ authorization: `Bearer ${key}` }),
  },
  sarvam: {
    url: "https://api.sarvam.ai/v1/chat/completions",
    secret: "SARVAM_API_KEY",
    headers: (key) => ({ "api-subscription-key": key }),
  },
};

export const MODEL_ENTRIES: readonly ModelEntry[] = MODELS as ModelEntry[];

export function findModel(id: string): ModelEntry | undefined {
  return MODEL_ENTRIES.find((entry) => entry.id === id);
}

export interface ChatRequest {
  system: string;
  messages: readonly Message[];
  schema: object;
}

export interface ChatResult {
  /** The parsed reply, or the raw text when it isn't JSON (the client then reports bad_json and retries). */
  json: unknown;
  usage?: { in: number; out: number };
  finish?: string;
}

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export interface CallOptions {
  fetch?: FetchLike;
  signal?: AbortSignal;
  /** On HTTP 429 with a Retry-After at most this long, wait and try once more (PLAN §2: back off on 429). */
  maxRetryWaitMs?: number;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export const MAX_RETRY_WAIT_MS = 8_000;

/** The chat-completions body for one model. */
export function requestBody(
  entry: ModelEntry,
  request: ChatRequest,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: entry.model,
    messages: [
      {
        role: "system",
        // Without schema mode the model never sees the field names, so they go in the prompt.
        content:
          entry.json === "object" || entry.json === "none"
            ? `${request.system}
JSON schema: ${JSON.stringify(request.schema)}`
            : request.system,
      },
      ...request.messages,
    ],
  };
  if (entry.json === "strict" || entry.json === "schema") {
    body.response_format = {
      type: "json_schema",
      json_schema: {
        name: "verse",
        schema:
          entry.json === "strict"
            ? strictSchema(request.schema)
            : request.schema,
        ...(entry.json === "strict" ? { strict: true } : {}),
      },
    };
  } else if (entry.json === "object") {
    body.response_format = { type: "json_object" };
  }
  if (entry.reasoning) body.reasoning_effort = entry.reasoning;
  if (entry.maxTokens) body.max_tokens = entry.maxTokens;
  return { ...body, ...entry.extra };
}

/** Strict structured output needs every object closed and every property required. */
export function strictSchema(schema: object): object {
  if (Array.isArray(schema)) return schema.map((s: object) => strictSchema(s));
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(schema)) {
    out[key] =
      typeof value === "object" && value !== null
        ? strictSchema(value as object)
        : value;
  }
  if (out.type === "object" && typeof out.properties === "object") {
    out.additionalProperties = false;
    out.required = Object.keys(out.properties as object);
  }
  return out;
}

/** Reads choices[0].message.content and usage from a chat-completions reply. */
export function parseCompletion(body: unknown): ChatResult {
  const reply = body as {
    choices?: {
      message?: { content?: unknown };
      finish_reason?: string;
    }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const choice = reply?.choices?.[0];
  const content =
    typeof choice?.message?.content === "string" ? choice.message.content : "";
  const usage =
    typeof reply?.usage?.prompt_tokens === "number"
      ? {
          in: reply.usage.prompt_tokens,
          out: reply.usage.completion_tokens ?? 0,
        }
      : undefined;
  return { json: parseJsonText(content), usage, finish: choice?.finish_reason };
}

/** JSON.parse, allowing one Markdown code fence around the object. Returns the raw text when it isn't JSON. */
export function parseJsonText(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  try {
    return JSON.parse(fenced ? fenced[1] : trimmed);
  } catch {
    return text;
  }
}

/** Maps a provider's HTTP error to the app's error kinds. Provider messages are not passed on. */
export function errorFor(status: number, body: unknown): ProviderError {
  const error = (Array.isArray(body) ? body[0] : body) as {
    error?: { code?: unknown; message?: unknown };
  } | null;
  const code = String(error?.error?.code ?? "");
  const message = String(error?.error?.message ?? "");
  if (status === 429)
    return new ProviderError("rate_limited", "The model is rate-limited.");
  if (status === 408 || status === 504)
    return new ProviderError("timeout", "The model service timed out.");
  if (
    status === 400 &&
    (code === "json_validate_failed" ||
      /does not match the expected schema|failed to generate json/i.test(
        message,
      ))
  ) {
    return new ProviderError("bad_json", "The reply failed the JSON schema.");
  }
  if (status === 402)
    return new ProviderError("upstream", "The model service is out of credit.");
  if (status === 503)
    return new ProviderError("upstream", "The model service is overloaded.");
  if (status === 401 || status === 403)
    return new ProviderError("upstream", "The model service rejected the key.");
  return new ProviderError(
    "upstream",
    `The model service returned HTTP ${status}.`,
  );
}

/** Calls one model. Throws ProviderError; an AbortError from the caller's signal passes through unchanged. */
export async function callModel(
  entry: ModelEntry,
  key: string,
  request: ChatRequest,
  options: CallOptions = {},
): Promise<ChatResult> {
  // Wrapped: in Workers, calling a detached fetch throws "Illegal invocation".
  const doFetch: FetchLike =
    options.fetch ?? ((input, init) => fetch(input, init));
  const wait = options.sleep ?? sleep;
  const maxWait = options.maxRetryWaitMs ?? MAX_RETRY_WAIT_MS;
  const spec = PROVIDERS[entry.provider];
  const init: RequestInit = {
    method: "POST",
    headers: { "content-type": "application/json", ...spec.headers(key) },
    body: JSON.stringify(requestBody(entry, request)),
    signal: options.signal,
  };
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await doFetch(spec.url, init);
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") {
        throw new ProviderError("timeout", "The model service timed out.");
      }
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new ProviderError("network", "Couldn't reach the model service.");
    }
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      if (response.ok)
        throw new ProviderError("upstream", "The model service sent no JSON.");
    }
    if (response.ok) return parseCompletion(body);
    const retryMs = retryAfterMs(response.headers.get("retry-after"));
    if (
      response.status === 429 &&
      attempt === 0 &&
      retryMs !== null &&
      retryMs <= maxWait
    ) {
      await wait(retryMs, options.signal);
      continue;
    }
    throw errorFor(response.status, body);
  }
}

/** Retry-After in seconds (possibly fractional) as milliseconds; null for a missing or HTTP-date value. */
export function retryAfterMs(value: string | null): number | null {
  if (value === null || value.trim() === "") return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds >= 0
    ? Math.ceil(seconds * 1000)
    : null;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}
