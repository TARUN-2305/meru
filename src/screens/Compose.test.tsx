// @vitest-environment jsdom
import "fake-indexeddb/auto";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearRuns, listRuns } from "../history/db";
import Compose from "./Compose";

const files = import.meta.glob<unknown>("../../public/traces/*.json", {
  eager: true,
  import: "default",
});

const GITA = [
  "dharmakṣetre kurukṣetre",
  "samavetā yuyutsavaḥ",
  "māmakāḥ pāṇḍavāś caiva",
  "kim akurvata sañjaya",
];

type Reply = { status: number; body: unknown };
let proxy: { generate: Reply; requests: Record<string, unknown>[] };

beforeEach(async () => {
  window.history.replaceState(null, "", "/compose");
  await clearRuns();
  proxy = {
    generate: {
      status: 200,
      body: {
        json: { padas: GITA, gloss: "On the field of dharma." },
        usage: { in: 300, out: 90 },
      },
    },
    requests: [],
  };
  // Serve public/traces as the dev server would (synthetic runs only, so these tests don't change when real
  // recordings are added), and a fake Worker at https://proxy.test.
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    const reply = (status: number, body: unknown) =>
      Promise.resolve({
        ok: status < 400,
        status,
        json: () => Promise.resolve(body),
      });
    if (url === "https://proxy.test/v1/models") {
      return reply(200, [{ id: "gemini-flash", label: "Gemini 3.8 Flash" }]);
    }
    if (url === "https://proxy.test/v1/generate") {
      proxy.requests.push(JSON.parse(String(init?.body)));
      return reply(proxy.generate.status, proxy.generate.body);
    }
    const name = String(url).split("/traces/")[1];
    let body = files[`../../public/traces/${name}`];
    if (name === "index.json") {
      body = (body as { synthetic: boolean }[]).filter((e) => e.synthetic);
    }
    return reply(body === undefined ? 404 : 200, body);
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function composeVerse() {
  const button = await screen.findByRole("button", { name: "Compose verse" });
  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
  fireEvent.click(button);
}

describe("Compose", () => {
  it("replays LLM + Piṅgala until every pāda fits, with a pothi of rounds", async () => {
    render(<Compose replaySpeed={0} />);
    await composeVerse();
    expect(
      await screen.findByText("Every pāda fits after 3 rounds."),
    ).toBeTruthy();
    expect(screen.getByText("Round 3 of 5 · fits")).toBeTruthy();
    expect(screen.getAllByText("synthetic data").length).toBeGreaterThan(0);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual([
      "Round 13 fixes",
      "Round 21 fix",
      "Round 3fits",
    ]);
    expect(
      screen.getByText(/AI translation, not checked by a Sanskritist/),
    ).toBeTruthy();
  });

  it("flips back through the rounds with the arrow keys", async () => {
    render(<Compose replaySpeed={0} />);
    await composeVerse();
    await screen.findByText("Every pāda fits after 3 rounds.");
    const tablist = screen.getByRole("tablist");
    fireEvent.keyDown(tablist, { key: "ArrowLeft" });
    expect(screen.getByText("Round 2 of 5 · 1 fix")).toBeTruthy();
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(screen.getByText("Round 1 of 5 · 3 fixes")).toBeTruthy();
    expect(document.activeElement?.textContent).toContain("Round 1");

    // Round 1 shows a ghost slot for the missing syllable in pāda 3 and Piṅgala's feedback.
    expect(
      screen
        .getAllByRole("gridcell")
        .some((c) =>
          c.getAttribute("aria-label")?.startsWith("missing syllable"),
        ),
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Show what Piṅgala sent back" }),
    );
    const sent = screen.getByRole("region", {
      name: "What Piṅgala sent back after round 1",
    });
    expect(sent.textContent).toContain('Fix syllable 11 "a"');
    expect(sent.textContent).toContain("It has 16 syllables but needs 17.");
  });

  it("marks locked pādas", async () => {
    render(<Compose replaySpeed={0} />);
    await composeVerse();
    await screen.findByText("Every pāda fits after 3 rounds.");
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "Home" });
    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getAllByRole("grid", { name: /locked/ })).toHaveLength(
      1,
    );
  });

  it("runs LLM alone for one draft", async () => {
    render(<Compose replaySpeed={0} />);
    fireEvent.click(await screen.findByLabelText("LLM alone"));
    await composeVerse();
    expect(
      await screen.findByText(
        "One draft and no corrections: 1 of 4 pādas fit.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("runs both side by side, with the race", async () => {
    render(<Compose replaySpeed={0} />);
    fireEvent.click(await screen.findByLabelText("Side by side"));
    await composeVerse();
    await screen.findByText("Every pāda fits after 3 rounds.");
    expect(screen.getByRole("heading", { name: "LLM alone" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "LLM + Piṅgala" })).toBeTruthy();
    expect(screen.getByText("68 of 68")).toBeTruthy();
  });

  it("says when a metre has no recorded run", async () => {
    render(<Compose replaySpeed={0} />);
    const select = await screen.findByLabelText("Metre");
    fireEvent.change(select, { target: { value: "sragdhara" } });
    await waitFor(() =>
      expect(
        screen.getByText(/No recorded run for sragdharā yet/),
      ).toBeTruthy(),
    );
    expect(
      screen
        .getByRole("button", { name: "Compose verse" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });

  it("composes live through the proxy, with an editable topic and tokens", async () => {
    render(<Compose replaySpeed={0} proxyUrl="https://proxy.test" />);
    fireEvent.change(await screen.findByLabelText("Metre"), {
      target: { value: "anustubh" },
    });
    const poet = await screen.findByLabelText("Poet");
    await waitFor(() =>
      expect(
        within(poet).queryByRole("option", { name: "Gemini 3.8 Flash" }),
      ).toBeTruthy(),
    );
    fireEvent.change(poet, { target: { value: "live:gemini-flash" } });
    const topic = screen.getByLabelText("Topic");
    expect(topic.hasAttribute("readonly")).toBe(false);
    fireEvent.change(topic, { target: { value: "A lamp lit at dusk" } });
    await composeVerse();
    expect(
      await screen.findByText("Every pāda fits after one round."),
    ).toBeTruthy();
    expect(screen.getByText("Gemini 3.8 Flash, live")).toBeTruthy();
    expect(screen.getByText("Tokens this round: 300 in · 90 out")).toBeTruthy();
    expect(screen.queryByText("synthetic data")).toBeNull();
    const request = proxy.requests[0] as {
      model: string;
      messages: { content: string }[];
    };
    expect(request.model).toBe("gemini-flash");
    expect(request.messages[0].content).toContain("Topic: A lamp lit at dusk");
    expect(request).not.toHaveProperty("system");
  });

  it("offers a recorded run when the live model fails", async () => {
    proxy.generate = {
      status: 429,
      body: { error: { kind: "rate_limited", message: "Too many" } },
    };
    render(<Compose replaySpeed={0} proxyUrl="https://proxy.test" />);
    fireEvent.change(await screen.findByLabelText("Metre"), {
      target: { value: "anustubh" },
    });
    const poet = await screen.findByLabelText("Poet");
    await waitFor(() =>
      expect(
        within(poet).queryByRole("option", { name: "Gemini 3.8 Flash" }),
      ).toBeTruthy(),
    );
    fireEvent.change(poet, { target: { value: "live:gemini-flash" } });
    await composeVerse();
    expect((await screen.findByRole("alert")).textContent).toContain(
      "rate-limited",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Replay recorded run" }),
    );
    expect(
      await screen.findByText("Every pāda fits after 2 rounds."),
    ).toBeTruthy();
    expect(screen.getAllByText("synthetic data").length).toBeGreaterThan(0);
  });

  it("saves a live run in this browser, and opens it again from ?run=", async () => {
    const view = render(
      <Compose replaySpeed={0} proxyUrl="https://proxy.test" />,
    );
    fireEvent.change(await screen.findByLabelText("Metre"), {
      target: { value: "anustubh" },
    });
    const poet = await screen.findByLabelText("Poet");
    await waitFor(() =>
      expect(
        within(poet).queryByRole("option", { name: "Gemini 3.8 Flash" }),
      ).toBeTruthy(),
    );
    fireEvent.change(poet, { target: { value: "live:gemini-flash" } });
    fireEvent.change(screen.getByLabelText("Topic"), {
      target: { value: "A lamp lit at dusk" },
    });
    await composeVerse();
    expect((await screen.findByRole("status")).textContent).toContain(
      "Saved in this browser",
    );
    const [saved] = await listRuns();
    expect(saved.topic).toBe("A lamp lit at dusk");
    expect(saved.model).toEqual({
      id: "gemini-flash",
      label: "Gemini 3.8 Flash",
    });
    expect(saved.sides.pingala?.trace.turns).toHaveLength(1);
    expect(saved.sides.pingala?.trace.outcome?.endReason).toBe("fit");
    view.unmount();

    // Opening it renders the saved result at once, without calling the model.
    window.history.replaceState(null, "", `/compose?run=${saved.id}`);
    const calls = proxy.requests.length;
    render(<Compose replaySpeed={0} proxyUrl="https://proxy.test" />);
    expect(await screen.findByText(/^Saved run from/)).toBeTruthy();
    expect(screen.getByText("Every pāda fits after one round.")).toBeTruthy();
    expect(screen.getByText("Gemini 3.8 Flash, saved run")).toBeTruthy();
    expect((screen.getByLabelText("Metre") as HTMLSelectElement).value).toBe(
      "anustubh",
    );
    expect(proxy.requests.length).toBe(calls);
  });

  it("doesn't save recorded replays", async () => {
    render(<Compose replaySpeed={0} proxyUrl="https://proxy.test" />);
    await composeVerse();
    await screen.findByText("Every pāda fits after 3 rounds.");
    expect(await listRuns()).toEqual([]);
  });

  it("says when a saved run isn't in this browser", async () => {
    window.history.replaceState(null, "", "/compose?run=missing");
    render(<Compose replaySpeed={0} />);
    expect(
      await screen.findByText("That saved run isn't in this browser."),
    ).toBeTruthy();
  });
});
