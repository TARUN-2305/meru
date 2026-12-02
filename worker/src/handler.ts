// Meru's model proxy (HANDOFF §7.5, PLAN §1); `index.ts` is the entry point. The browser never sees an API key: keys
// are Worker secrets (locally, loaded from .env by `npm run worker:dev`).
//
//   GET  /v1/models    the allowlisted models whose key is configured: [{id, label}]
//   POST /v1/generate  {model, messages} → {json, usage} or {error: {kind, message}}
//
// The system prompt and the verse schema are fixed here, so the proxy only ever writes verse. Prompts and replies are
// never logged.
import { SYSTEM_PROMPT } from "../../src/agent/prompts";
import { ProviderError, type Message } from "../../src/agent/providers/types";
import { VERSE_SCHEMA } from "../../src/agent/schema";
import {
  MODEL_ENTRIES,
  PROVIDERS,
  callModel,
  findModel,
  type ModelEntry,
} from "./adapter";
import { RateLimiter } from "./rateLimit";

export interface Env {
  /** Comma-separated origins allowed to call the proxy. */
  ALLOWED_ORIGIN: string;
  /** Generate requests per client per 10 minutes. */
  RATE_LIMIT?: string;
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  SARVAM_API_KEY?: string;
}

export interface Deps {
  fetch?: (input: string, init: RequestInit) => Promise<Response>;
  limiter: RateLimiter;
  now: () => number;
}

export const MAX_BODY_BYTES = 32 * 1024;
export const MAX_MESSAGES = 24;
export const UPSTREAM_TIMEOUT_MS = 25_000;
const WINDOW_MS = 10 * 60 * 1000;
const DEFAULT_LIMIT = 20;

type WorkerErrorKind = ProviderError["kind"] | "bad_request" | "forbidden";

const STATUS: Readonly<Record<WorkerErrorKind, number>> = {
  bad_request: 400,
  forbidden: 403,
  rate_limited: 429,
  bad_json: 502,
  upstream: 502,
  network: 502,
  timeout: 504,
};

const defaultDeps: Deps = {
  limiter: new RateLimiter(WINDOW_MS),
  now: () => Date.now(),
};

export async function handle(
  request: Request,
  env: Env,
  deps: Deps = defaultDeps,
): Promise<Response> {
  const origin = request.headers.get("origin") ?? "";
  const allowed = env.ALLOWED_ORIGIN.split(",").map((o) => o.trim());
  if (!allowed.includes(origin)) {
    return json(
      { error: { kind: "forbidden", message: "Origin not allowed." } },
      403,
    );
  }
  const cors = corsHeaders(origin);
  const { pathname } = new URL(request.url);

  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers: cors });

  if (request.method === "GET" && pathname === "/v1/models") {
    const models = MODEL_ENTRIES.filter((m) => m.app && keyFor(m, env)).map(
      ({ id, label }) => ({ id, label }),
    );
    return json(models, 200, cors);
  }

  if (request.method !== "POST" || pathname !== "/v1/generate") {
    return failure("bad_request", "Not found.", cors, 404);
  }

  const client = request.headers.get("cf-connecting-ip") ?? "local";
  const limit = Number(env.RATE_LIMIT) || DEFAULT_LIMIT;
  if (!deps.limiter.allow(client, limit, deps.now())) {
    return failure(
      "rate_limited",
      `More than ${limit} requests in 10 minutes.`,
      cors,
    );
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    return failure("bad_request", "Request body over 32 KB.", cors, 413);
  }
  const parsed = parseBody(text);
  if (typeof parsed === "string") return failure("bad_request", parsed, cors);

  const entry = findModel(parsed.model);
  if (!entry?.app) return failure("bad_request", "Unknown model.", cors);
  const key = keyFor(entry, env);
  if (!key)
    return failure("upstream", "That model isn't configured.", cors, 503);

  try {
    const result = await callModel(
      entry,
      key,
      {
        system: SYSTEM_PROMPT,
        messages: parsed.messages,
        schema: VERSE_SCHEMA,
      },
      { fetch: deps.fetch, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) },
    );
    return json({ json: result.json, usage: result.usage }, 200, cors);
  } catch (error) {
    if (error instanceof ProviderError)
      return failure(error.kind, error.message, cors);
    return failure("network", "Couldn't reach the model service.", cors);
  }
}

function keyFor(entry: ModelEntry, env: Env): string | undefined {
  return env[PROVIDERS[entry.provider].secret] || undefined;
}

function parseBody(
  text: string,
): { model: string; messages: Message[] } | string {
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return "Request body isn't JSON.";
  }
  const { model, messages } = (body ?? {}) as Record<string, unknown>;
  if (typeof model !== "string") return "Missing model.";
  if (
    !Array.isArray(messages) ||
    messages.length === 0 ||
    messages.length > MAX_MESSAGES ||
    !messages.every(
      (m: unknown) =>
        typeof m === "object" &&
        m !== null &&
        ((m as Message).role === "user" ||
          (m as Message).role === "assistant") &&
        typeof (m as Message).content === "string",
    )
  ) {
    return `Messages must be 1 to ${MAX_MESSAGES} user or assistant turns.`;
  }
  return {
    model,
    messages: (messages as Message[]).map(({ role, content }) => ({
      role,
      content,
    })),
  };
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    vary: "Origin",
  };
}

function failure(
  kind: WorkerErrorKind,
  message: string,
  headers: Record<string, string>,
  status = STATUS[kind],
): Response {
  return json({ error: { kind, message } }, status, headers);
}

function json(
  body: unknown,
  status: number,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
      ...headers,
    },
  });
}
