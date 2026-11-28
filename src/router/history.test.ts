import { describe, expect, it } from "vitest";
import { findRoute } from "../routes";
import { toAppPath, toHref } from "./history";

describe("toAppPath", () => {
  it("maps the root and trailing slashes to clean app paths", () => {
    expect(toAppPath("/", "")).toBe("/");
    expect(toAppPath("/count", "")).toBe("/count");
    expect(toAppPath("/count/", "")).toBe("/count");
  });

  it("strips a deploy base such as a GitHub Pages project path", () => {
    expect(toAppPath("/meru", "/meru")).toBe("/");
    expect(toAppPath("/meru/", "/meru")).toBe("/");
    expect(toAppPath("/meru/count", "/meru")).toBe("/count");
  });

  it("does not strip a base that only shares a prefix", () => {
    expect(toAppPath("/merutwo", "/meru")).toBe("/merutwo");
  });
});

describe("toHref", () => {
  it("prefixes the deploy base", () => {
    expect(toHref("/count", "")).toBe("/count");
    expect(toHref("/count", "/meru")).toBe("/meru/count");
  });
});

describe("findRoute", () => {
  it("serves /glyphs only in development", () => {
    expect(findRoute("/glyphs", true)?.id).toBe("glyphs");
    expect(findRoute("/glyphs", false)).toBeUndefined();
  });

  it("finds every screen", () => {
    for (const path of ["/", "/count", "/meru", "/compose", "/evidence"]) {
      expect(findRoute(path, false), path).toBeDefined();
    }
  });
});
