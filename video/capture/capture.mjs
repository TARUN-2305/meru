// Records real runs of the Meru app for the product video (webapp-testing skill: Playwright, reconnaissance then
// action). Needs `npm run dev` (port 5173) and, for the live run, `npm run worker:dev` (port 8787) in the repo root.
// Uses the installed Chrome, so nothing is downloaded. A drawn cursor follows the mouse, because headless videos
// have none. Clips land in public/captures/<name>.webm.
//
//   node capture/capture.mjs [hear compose-live compose-duel count meru evidence]
import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const APP = "http://localhost:5173";
const OUT = new URL("../public/captures/", import.meta.url);
const TMP = new URL("../public/captures/tmp/", import.meta.url);
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const VIEW = { width: 1920, height: 1080 };
// The app is laid out for a 1280 × 720 view; CSS zoom renders that layout crisply at 1920 × 1080.
const ZOOM = `addEventListener("DOMContentLoaded", () => { document.documentElement.style.zoom = "1.5"; });`;

const CURSOR = `
  addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    c.id = "__cursor";
    c.innerHTML = '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M4 2 L4 22 L9.5 17 L13 25 L16.5 23.5 L13 15.8 L20.5 15.8 Z" fill="#EFE6CC" stroke="#1E2445" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: 99999, pointerEvents: "none",
      transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.45))" });
    document.body.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.transform = "translate(" + (e.clientX - 4) + "px," + (e.clientY - 2) + "px)"; }, true);
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      Object.assign(r.style, { position: "fixed", left: e.clientX - 18 + "px", top: e.clientY - 18 + "px", width: "36px",
        height: "36px", borderRadius: "50%", border: "2px solid #E8A93A", zIndex: 99998, pointerEvents: "none",
        transition: "transform .5s ease-out, opacity .5s ease-out" });
      document.body.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.8)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 600);
    }, true);
  });`;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
let mouse = { x: 960, y: 540 };

/** Glides the cursor to an element's centre, then clicks it. */
async function glideClick(page, locator, { click = true } = {}) {
  await locator.scrollIntoViewIfNeeded();
  await pause(250);
  const box = await locator.boundingBox();
  if (!box) throw new Error("No box for locator");
  const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(to.x, to.y, { steps: 28 });
  mouse = to;
  await pause(180);
  if (click) await page.mouse.click(to.x, to.y);
}

async function smoothScroll(page, dy, ms = 1200) {
  const steps = Math.max(1, Math.round(ms / 16));
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, dy / steps);
    await pause(16);
  }
}

const SCENES = {
  async hear(page) {
    await page.goto(`${APP}/`);
    await pause(4200); // the silent incision on load
    await glideClick(page, page.getByRole("button", { name: "Play rhythm" }));
    await pause(6500);
    await glideClick(page, page.getByRole("button", { name: "Tap along" }));
    await pause(900);
    // Gītā 1.1, pāda 1 (G G G G L G G G): tap on each syllable, a long gap after a guru.
    for (const w of "GGGGLGGG") {
      await page.keyboard.press("Space");
      await pause(w === "G" ? 560 : 280);
    }
    await pause(3800);
  },

  async "compose-live"(page) {
    await page.goto(`${APP}/compose`);
    await pause(1200);
    const poet = page.getByLabel("Poet");
    await page.waitForFunction(() => document.querySelector('#compose-poet option[value="live:gemini-flash-lite"]'));
    await glideClick(page, poet, { click: false });
    await poet.selectOption("live:gemini-flash-lite");
    await pause(700);
    const topic = page.getByLabel("Topic");
    await glideClick(page, topic);
    await topic.press("Control+a");
    await topic.pressSequentially("Moonlight on a mountain lake", { delay: 55 });
    await pause(500);
    await glideClick(page, page.getByRole("button", { name: "Compose verse" }));
    await page.waitForSelector(".end-note, [role=alert]", { timeout: 120_000 });
    await pause(800);
    await smoothScroll(page, 520, 1500);
    await pause(2500);
    await smoothScroll(page, 420, 1200);
    await pause(2500);
  },

  async "compose-duel"(page) {
    await page.goto(`${APP}/compose`);
    await pause(1200);
    await page.waitForFunction(() => document.querySelector('#compose-poet option[value="recorded:gemini-3.5-flash-lite"]'));
    await page.getByLabel("Poet").selectOption("recorded:gemini-3.5-flash-lite");
    await glideClick(page, page.getByText("Side by side", { exact: true }));
    await pause(500);
    await glideClick(page, page.getByRole("button", { name: "Compose verse" }));
    await pause(1500);
    await smoothScroll(page, 470, 1400);
    await page.waitForFunction(() => document.querySelectorAll(".end-note").length >= 2, null, { timeout: 120_000 });
    await pause(1500);
    await smoothScroll(page, 700, 1600);
    await pause(1200);
    // Flip back through the pothi of the Piṅgala side, then open the feedback.
    const tabs = page.getByRole("tab");
    const count = await tabs.count();
    await glideClick(page, tabs.nth(count - 4 >= 0 ? count - 4 : 0));
    await pause(1600);
    await glideClick(page, tabs.nth(Math.max(0, count - 3)));
    await pause(1400);
    const sent = page.getByRole("button", { name: "Show what Piṅgala sent back" }).last();
    if (await sent.count()) {
      await glideClick(page, sent);
      await pause(1200);
      await smoothScroll(page, 300, 900);
      await pause(3000);
    }
  },

  async count(page) {
    await page.goto(`${APP}/count`);
    await pause(1200);
    await glideClick(page, page.getByText("4", { exact: true }).first());
    await pause(2600);
    await glideClick(page, page.getByRole("button", { name: "Trace row 11" }));
    await pause(2600);
    await smoothScroll(page, 300, 900);
    await pause(1500);
    const find = page.getByRole("button", { name: "Find it" });
    await find.scrollIntoViewIfNeeded();
    await smoothScroll(page, 200, 600);
    await glideClick(page, find);
    await pause(2600);
    await glideClick(page, page.getByRole("button", { name: "Show the trace" }));
    await pause(3500);
  },

  async meru(page) {
    await page.goto(`${APP}/meru`);
    await pause(2600);
    await smoothScroll(page, 260, 800);
    for (const label of [/^5 syllables, 2 laghus/, /^6 syllables, 3 laghus/, /^7 syllables, 3 laghus/]) {
      await glideClick(page, page.getByRole("button", { name: label }));
      await pause(1500);
    }
    await smoothScroll(page, -400, 900);
    await glideClick(page, page.getByText("By beats (mātrā-meru)"));
    await pause(1500);
    for (const n of ["6 beats", "7 beats"]) {
      await glideClick(page, page.getByRole("button", { name: new RegExp(n) }));
      await pause(1500);
    }
    await pause(1200);
  },

  async evidence(page) {
    await page.goto(`${APP}/evidence`);
    await pause(1500);
    await smoothScroll(page, 900, 4000);
    await pause(1500);
  },
};

const wanted = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES);
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
for (const name of wanted) {
  await rm(TMP, { recursive: true, force: true });
  const context = await browser.newContext({
    viewport: VIEW,
    recordVideo: { dir: fileURLToPath(TMP), size: { width: 1920, height: 1080 } },
  });
  await context.addInitScript(ZOOM);
  await context.addInitScript(CURSOR);
  const page = await context.newPage();
  mouse = { x: 960, y: 540 };
  await page.mouse.move(mouse.x, mouse.y);
  const started = Date.now();
  try {
    await SCENES[name](page);
  } catch (error) {
    console.error(`${name}: ${error.message}`);
  }
  await context.close();
  const [file] = await readdir(TMP);
  await rename(new URL(file, TMP), new URL(`${name}.webm`, OUT));
  console.log(`${name}: ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
await browser.close();
await rm(TMP, { recursive: true, force: true });
