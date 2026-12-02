import { describe, expect, it } from "vitest";
import { VERSE_SCHEMA } from "../../src/agent/schema";
import {
  MODEL_ENTRIES,
  callModel,
  errorFor,
  findModel,
  parseCompletion,
  parseJsonText,
  requestBody,
  strictSchema,
  type ModelEntry,
} from "./adapter";

const REQUEST = {
  system: "Be a poet.",
  messages: [{ role: "user" as const, content: "Write a verse." }],
  schema: VERSE_SCHEMA,
};

const entry = (overrides: Partial<ModelEntry>): ModelEntry => ({
  id: "test",
  label: "Test",
  provider: "gemini",
  model: "test-model",
  json: "schema",
  ...overrides,
});

function completion(content: string | null, finish = "stop") {
  return {
    choices: [{ message: { content }, finish_reason: finish }],
    usage: { prompt_tokens: 812, completion_tokens: 140, total_tokens: 952 },
  };
}

describe("models.json", () => {
  it("has unique ids and at least one app model per provider", () => {
    const ids = MODEL_ENTRIES.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const provider of ["gemini", "groq", "sarvam"]) {
      expect(MODEL_ENTRIES.some((m) => m.app && m.provider === provider)).toBe(
        true,
      );
    }
  });

  it("never uses a deprecated Gemini 2.5 model", () => {
    expect(MODEL_ENTRIES.some((m) => m.model.startsWith("gemini-2.5"))).toBe(
      false,
    );
  });
});

describe("requestBody", () => {
  it("puts the system prompt first and asks for the schema", () => {
    const body = requestBody(entry({ reasoning: "low" }), REQUEST);
    expect(body.messages).toEqual([
      { role: "system", content: "Be a poet." },
      { role: "user", content: "Write a verse." },
    ]);
    expect(body.response_format).toEqual({
      type: "json_schema",
      json_schema: { name: "verse", schema: VERSE_SCHEMA },
    });
    expect(body.reasoning_effort).toBe("low");
    expect(body).not.toHaveProperty("max_tokens");
  });

  it("closes the schema in strict mode and merges extra fields", () => {
    const groq = findModel("groq-gpt-oss");
    expect(groq).toBeDefined();
    const body = requestBody(groq as ModelEntry, REQUEST);
    const format = body.response_format as {
      json_schema: { strict: boolean; schema: Record<string, unknown> };
    };
    expect(format.json_schema.strict).toBe(true);
    expect(format.json_schema.schema.additionalProperties).toBe(false);
    expect(format.json_schema.schema.required).toEqual(["padas", "gloss"]);
    expect(body.include_reasoning).toBe(false);
  });

  it("puts the schema in the prompt when the provider can't enforce it", () => {
    const body = requestBody(entry({ json: "object" }), REQUEST);
    const system = (body.messages as { content: string }[])[0].content;
    expect(system).toContain('"padas"');
    const strict = requestBody(entry({ json: "schema" }), REQUEST);
    expect((strict.messages as { content: string }[])[0].content).toBe(
      "Be a poet.",
    );
  });

  it("uses JSON-object mode or no format when asked", () => {
    expect(
      requestBody(entry({ json: "object" }), REQUEST).response_format,
    ).toEqual({ type: "json_object" });
    expect(requestBody(entry({ json: "none" }), REQUEST)).not.toHaveProperty(
      "response_format",
    );
  });
});

describe("strictSchema", () => {
  it("leaves the original schema untouched", () => {
    const strict = strictSchema(VERSE_SCHEMA) as Record<string, unknown>;
    expect(strict).not.toBe(VERSE_SCHEMA);
    expect(VERSE_SCHEMA).not.toHaveProperty("additionalProperties");
  });
});

describe("parseCompletion", () => {
  it("parses the content and maps usage", () => {
    const result = parseCompletion(
      completion('{"padas":["a","b","c","d"],"gloss":"g"}'),
    );
    expect(result.json).toEqual({ padas: ["a", "b", "c", "d"], gloss: "g" });
    expect(result.usage).toEqual({ in: 812, out: 140 });
    expect(result.finish).toBe("stop");
  });

  it("strips one code fence, and returns raw text that isn't JSON", () => {
    expect(parseJsonText('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonText("Here is a verse")).toBe("Here is a verse");
  });

  it("returns an empty string when reasoning used up the tokens", () => {
    expect(parseCompletion(completion(null, "length"))).toMatchObject({
      json: "",
      finish: "length",
    });
  });
});

describe("errorFor", () => {
  it.each([
    [429, null, "rate_limited"],
    [504, null, "timeout"],
    [402, { error: { code: "insufficient_quota_error" } }, "upstream"],
    [401, null, "upstream"],
    [500, null, "upstream"],
    [400, { error: { code: "json_validate_failed" } }, "bad_json"],
    [400, [{ error: { message: "Invalid argument" } }], "upstream"],
  ])("HTTP %i gives %s", (status, body, kind) => {
    expect(errorFor(status, body).kind).toBe(kind);
  });
});

describe("callModel", () => {
  it("sends the provider's auth header and never puts the key in the body", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const fakeFetch = (url: string, init: RequestInit) => {
      seen.push({ url, init });
      return Promise.resolve(Response.json(completion('{"padas":[]}')));
    };
    const sarvam = findModel("sarvam-105b") as ModelEntry;
    await callModel(sarvam, "secret-key", REQUEST, { fetch: fakeFetch });
    expect(seen[0].url).toBe("https://api.sarvam.ai/v1/chat/completions");
    const headers = seen[0].init.headers as Record<string, string>;
    expect(headers["api-subscription-key"]).toBe("secret-key");
    expect(String(seen[0].init.body)).not.toContain("secret-key");

    const gemini = findModel("gemini-flash") as ModelEntry;
    await callModel(gemini, "g-key", REQUEST, { fetch: fakeFetch });
    expect((seen[1].init.headers as Record<string, string>).authorization).toBe(
      "Bearer g-key",
    );
  });

  it("maps a network failure and a timeout", async () => {
    const gemini = findModel("gemini-flash") as ModelEntry;
    await expect(
      callModel(gemini, "k", REQUEST, {
        fetch: () => Promise.reject(new TypeError("fetch failed")),
      }),
    ).rejects.toMatchObject({ kind: "network" });
    await expect(
      callModel(gemini, "k", REQUEST, {
        fetch: () =>
          Promise.reject(new DOMException("timed out", "TimeoutError")),
      }),
    ).rejects.toMatchObject({ kind: "timeout" });
  });

  it("waits out one short Retry-After on 429, then gives up", async () => {
    const gemini = findModel("gemini-flash") as ModelEntry;
    const waits: number[] = [];
    let calls = 0;
    const limited = () =>
      Response.json({}, { status: 429, headers: { "retry-after": "2.5" } });
    const result = await callModel(gemini, "k", REQUEST, {
      fetch: () =>
        Promise.resolve(
          ++calls === 1 ? limited() : Response.json(completion('{"a":1}')),
        ),
      sleep: (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
    });
    expect(result.json).toEqual({ a: 1 });
    expect(waits).toEqual([2500]);

    await expect(
      callModel(gemini, "k", REQUEST, {
        fetch: () => Promise.resolve(limited()),
        sleep: () => Promise.resolve(),
      }),
    ).rejects.toMatchObject({ kind: "rate_limited" });
    const long = () =>
      Response.json({}, { status: 429, headers: { "retry-after": "60" } });
    let longCalls = 0;
    await expect(
      callModel(gemini, "k", REQUEST, {
        fetch: () => {
          longCalls++;
          return Promise.resolve(long());
        },
      }),
    ).rejects.toMatchObject({ kind: "rate_limited" });
    expect(longCalls).toBe(1);
  });

  it("maps an HTTP error from the provider", async () => {
    const gemini = findModel("gemini-flash") as ModelEntry;
    await expect(
      callModel(gemini, "k", REQUEST, {
        fetch: () =>
          Promise.resolve(Response.json({ error: {} }, { status: 429 })),
      }),
    ).rejects.toMatchObject({ kind: "rate_limited" });
  });
});
