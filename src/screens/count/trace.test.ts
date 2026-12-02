import { describe, expect, it } from "vitest";
import { metreById } from "../../data";
import { nashta, prastara, uddishta } from "../../prosody";
import { laghusInRow, nashtaSteps, parsePattern, uddishtaSteps } from "./trace";

describe("Count traces", () => {
  it("find mandākrāntā at row 18,929 of 131,072", () => {
    const metre = metreById("mandakranta");
    if (metre.kind !== "fixed") throw new Error("mandākrāntā is a fixed metre");
    const steps = uddishtaSteps(metre.pattern);
    expect(steps).toHaveLength(17);
    expect(steps.at(-1)?.after).toBe(18_929);
    expect(2 ** metre.pattern.length).toBe(131_072);
  });

  it("agree with uddiṣṭa and naṣṭa for every pattern up to six syllables", () => {
    for (let n = 1; n <= 6; n++) {
      prastara(n).forEach((pattern, i) => {
        expect(uddishtaSteps(pattern).at(-1)?.after).toBe(uddishta(pattern));
        const steps = nashtaSteps(n, i + 1);
        expect(steps.map((s) => s.weight).join("")).toBe(nashta(n, i + 1));
        expect(laghusInRow(i + 1)).toBe(
          [...pattern].filter((w) => w === "L").length,
        );
      });
    }
  });

  it("reads typed patterns", () => {
    expect(parsePattern("lg g")).toBe("LGG");
    expect(parsePattern("। ऽ ऽ x")).toBe("LGG");
  });
});
