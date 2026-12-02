// The proxy provider (HANDOFF §7.4): calls Meru's Cloudflare Worker, which holds the API keys. The Worker fixes the
// system prompt and the verse schema itself, so only the model alias and the conversation are sent.
import { ProviderError, type ErrorKind, type LLMProvider } from "./types";

export interface ModelInfo {
  id: string;
  label: string;
}

const KINDS: readonly ErrorKind[] = [
  "timeout",
  "rate_limited",
  "bad_json",
  "network",
  "upstream",
];

/** The live models the Worker offers (those with a configured key). */
export async function listModels(
  baseUrl: string,
  signal?: AbortSignal,
): Promise<ModelInfo[]> {
  const response = await fetch(`${baseUrl}/v1/models`, { signal });
  if (!response.ok) throw new Error(`Models: HTTP ${response.status}`);
  const body = (await response.json()) as unknown;
  if (!Array.isArray(body)) throw new Error("Models: not a list");
  return body.filter(
    (m): m is ModelInfo =>
      typeof m?.id === "string" && typeof m?.label === "string",
  );
}

export function proxyProvider(baseUrl: string, model: ModelInfo): LLMProvider {
  return {
    id: "proxy",
    label: model.label,
    async generate({ messages, signal }) {
      let response: Response;
      try {
        response = await fetch(`${baseUrl}/v1/generate`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ model: model.id, messages }),
          signal,
        });
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") throw error;
        throw new ProviderError("network", "Couldn't reach the proxy.");
      }
      let body: {
        json?: unknown;
        usage?: { in: number; out: number };
        error?: { kind?: string; message?: string };
      } | null = null;
      try {
        body = await response.json();
      } catch {
        // handled below
      }
      if (!response.ok || !body || body.error) {
        const kind = KINDS.find((k) => k === body?.error?.kind);
        throw new ProviderError(
          kind ?? (response.status === 429 ? "rate_limited" : "upstream"),
          body?.error?.message ?? `The proxy returned HTTP ${response.status}.`,
        );
      }
      return { json: body.json, usage: body.usage };
    },
  };
}
