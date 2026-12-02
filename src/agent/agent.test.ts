import { describe, expect, it } from "vitest";
import { metreById } from "../data";
import {
  INITIAL_LOOP_STATE,
  loopReducer,
  nextMessages,
  type LoopConfig,
  type LoopEvent,
  type LoopState,
} from "./loop";
import {
  BAD_JSON_NUDGE,
  SYSTEM_PROMPT,
  caesuraPositions,
  draftMessage,
  reviseMessage,
} from "./prompts";
import { parseVerse } from "./schema";

const MANDAKRANTA = metreById("mandakranta");
const MEGHADUTA = [
  "kaścit kāntāvirahaguruṇā svādhikārāt pramattaḥ",
  "śāpenāstaṅgamitamahimā varṣabhogyeṇa bhartuḥ",
  "yakṣaś cakre janakatanayāsnānapuṇyodakeṣu",
  "snigdhacchāyātaruṣu vasatiṃ rāmagiryāśrameṣu",
];
const MISFIT_1 = [
  "kaścit kāntāvirahaguruṇā adhikārāt pramattaḥ",
  ...MEGHADUTA.slice(1),
];

function config(overrides: Partial<LoopConfig> = {}): LoopConfig {
  return {
    metre: MANDAKRANTA,
    topic: "A cloud carries a message",
    mode: "pingala",
    maxRounds: 5,
    level: "full",
    ...overrides,
  };
}

function play(
  events: LoopEvent[],
  state: LoopState = INITIAL_LOOP_STATE,
): LoopState {
  return events.reduce(loopReducer, state);
}

const respond = (padas: string[]): LoopEvent => ({
  type: "response",
  padas,
  gloss: "g",
});

describe("parseVerse (HANDOFF §7.2)", () => {
  it("accepts four pādas and a gloss, from an object or a JSON string", () => {
    const reply = { padas: MEGHADUTA, gloss: "A gloss." };
    expect(parseVerse(reply)).toEqual({ ok: true, value: reply });
    expect(parseVerse(JSON.stringify(reply))).toMatchObject({ ok: true });
  });

  it("rejects anything else", () => {
    expect(parseVerse("not json")).toMatchObject({ ok: false });
    expect(
      parseVerse({ padas: MEGHADUTA.slice(0, 3), gloss: "" }),
    ).toMatchObject({ ok: false });
    expect(
      parseVerse({ padas: [...MEGHADUTA.slice(0, 3), " "], gloss: "" }),
    ).toMatchObject({
      ok: false,
    });
    expect(parseVerse({ padas: MEGHADUTA })).toMatchObject({ ok: false });
  });
});

describe("prompts (HANDOFF §7.3)", () => {
  it("builds the draft message for a fixed metre", () => {
    expect(
      draftMessage(MANDAKRANTA, "The monsoon reaching Bengaluru's lakes"),
    ).toBe(
      [
        "Metre: mandākrāntā. Each pāda has 17 syllables with this weight pattern (L = laghu, G = guru):",
        "G G G G L L L L L G G L G G L G G",
        "Caesura after syllables 4 and 10.",
        'Example of a scanned pāda: "dhar ma kṣe tre ku ruk ṣe tre" = G G G G L G G G.',
        "Topic: The monsoon reaching Bengaluru's lakes",
        "Write the verse.",
      ].join("\n"),
    );
  });

  it("gives anuṣṭubh its odd and even templates", () => {
    const message = draftMessage(metreById("anustubh"), "Rain");
    expect(message).toContain("Pādas 1 and 3: ? ? ? ? L G G ?");
    expect(message).toContain("Pādas 2 and 4: ? ? ? ? L G L ?");
    expect(message).not.toContain("Caesura");
  });

  it("ends the revision request with the exact instruction", () => {
    expect(reviseMessage("FEEDBACK", [2, 3, 4]).split("\n").slice(-2)).toEqual([
      "Locked pādas (they fit): 2, 3 and 4.",
      "Rewrite only the pādas listed. Keep the meaning. Keep locked pādas exactly as they are.",
    ]);
  });

  it("states the weight rules in the system prompt", () => {
    expect(SYSTEM_PROMPT).toContain(
      "Aspirates like kh, th, bh count as one consonant.",
    );
    expect(
      SYSTEM_PROMPT.endsWith("Return only JSON matching the schema."),
    ).toBe(true);
  });

  it("turns yati segments into caesura positions", () => {
    expect(caesuraPositions([4, 6, 7])).toEqual([4, 10]);
    expect(caesuraPositions([12, 7])).toEqual([12]);
  });
});

describe("loopReducer (HANDOFF §7.1)", () => {
  it("finishes on the first round when every pāda fits", () => {
    const state = play([
      { type: "start", config: config() },
      respond(MEGHADUTA),
      { type: "scanned" },
    ]);
    expect(state).toMatchObject({ phase: "done", endReason: "fit" });
    expect(state.rounds[0]).toMatchObject({
      fitPadas: 4,
      fitSyllables: 68,
      totalSyllables: 68,
      fixes: 0,
    });
  });

  it("scores a misfit, locks the pādas that fit and asks for a revision", () => {
    const state = play([
      { type: "start", config: config() },
      respond(MISFIT_1),
      { type: "scanned" },
    ]);
    expect(state.phase).toBe("revising");
    expect(state.rounds[0]).toMatchObject({
      locked: [false, true, true, true],
      fitPadas: 3,
      fitSyllables: 67,
      fixes: 1,
    });
    const messages = nextMessages(state);
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(messages[2].content).toContain("Pāda 1 does not fit mandākrāntā.");
    expect(messages[2].content).toContain('Fix syllable 11 "a"');
    expect(messages[2].content).toContain(
      "Locked pādas (they fit): 2, 3 and 4.",
    );
  });

  it("ignores any change the model makes to a locked pāda", () => {
    const rewritten = [
      MEGHADUTA[0],
      "a changed second pāda",
      MEGHADUTA[2],
      MEGHADUTA[3],
    ];
    const state = play([
      { type: "start", config: config() },
      respond(MISFIT_1),
      { type: "scanned" },
      respond(rewritten),
      { type: "scanned" },
    ]);
    expect(state.rounds[1].padas).toEqual(MEGHADUTA);
    expect(state.rounds[1].revised).toEqual([true, false, false, false]);
    expect(state).toMatchObject({ phase: "done", endReason: "fit" });
  });

  it("stops at the round limit and keeps the best round", () => {
    const worse = ["kaścit", ...MEGHADUTA.slice(1)];
    const state = play([
      { type: "start", config: config({ maxRounds: 2 }) },
      respond(MISFIT_1),
      { type: "scanned" },
      respond(worse),
      { type: "scanned" },
    ]);
    expect(state).toMatchObject({ phase: "done", endReason: "max_rounds" });
    // Round 2 is frozen at round 1's three locked pādas, but its pāda 1 fits worse.
    expect(state.best).toBe(0);
  });

  it("sends back only the latest round, so the prompt stays the same size", () => {
    const worse = ["kaścit", ...MEGHADUTA.slice(1)];
    const state = play([
      { type: "start", config: config() },
      respond(MISFIT_1),
      { type: "scanned" },
      respond(worse),
      { type: "scanned" },
    ]);
    expect(state.phase).toBe("revising");
    const messages = nextMessages(state);
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(JSON.parse(messages[1].content).padas[0]).toBe("kaścit");
  });

  it("runs one round only in LLM-alone mode", () => {
    const state = play([
      { type: "start", config: config({ mode: "alone" }) },
      respond(MISFIT_1),
      { type: "scanned" },
    ]);
    expect(state).toMatchObject({ phase: "done", endReason: "alone" });
  });

  it("drafts afresh each round in resample mode, with no feedback", () => {
    const state = play([
      { type: "start", config: config({ mode: "resample" }) },
      respond(MISFIT_1),
      { type: "scanned" },
    ]);
    expect(state.phase).toBe("drafting");
    expect(nextMessages(state)).toHaveLength(1);
  });

  it("retries bad JSON once with a nudge, then gives up", () => {
    const once = play([
      { type: "start", config: config() },
      { type: "error", kind: "bad_json", message: "not json" },
    ]);
    expect(once).toMatchObject({ phase: "drafting", badJsonRetry: true });
    expect(nextMessages(once).at(-1)?.content).toBe(BAD_JSON_NUDGE);
    const twice = loopReducer(once, {
      type: "error",
      kind: "bad_json",
      message: "not json",
    });
    expect(twice).toMatchObject({
      phase: "error",
      error: { kind: "bad_json" },
    });
  });

  it("ends on a timeout or network error", () => {
    const state = play([
      { type: "start", config: config() },
      { type: "error", kind: "timeout", message: "slow" },
    ]);
    expect(state).toMatchObject({ phase: "error", error: { kind: "timeout" } });
  });

  it("keeps rounds when cancelled, and clamps the round limit to 1–8", () => {
    const cancelled = play([
      { type: "start", config: config() },
      respond(MISFIT_1),
      { type: "scanned" },
      { type: "cancel" },
    ]);
    expect(cancelled.phase).toBe("idle");
    expect(cancelled.rounds).toHaveLength(1);
    expect(
      play([{ type: "start", config: config({ maxRounds: 0 }) }]).config
        ?.maxRounds,
    ).toBe(1);
    expect(
      play([{ type: "start", config: config({ maxRounds: 12 }) }]).config
        ?.maxRounds,
    ).toBe(8);
  });
});
