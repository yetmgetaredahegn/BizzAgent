import { describe, expect, it } from "vitest";

import { SDGS, sdgInk } from "./sdg";

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("sdgInk", () => {
  it.each(SDGS.map((sdg): [number, string] => [sdg.number, sdg.color]))("SDG %i: the chosen ink reaches 4.5:1 on %s", (_, color) => {
    const ink = sdgInk(color) === "white" ? 1 : 0;
    const [hi, lo] = [luminance(color), ink].sort((a, b) => b - a);
    expect((hi + 0.05) / (lo + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  it("picks white on a dark colour and black on a light one", () => {
    expect(sdgInk("#19486A")).toBe("white");
    expect(sdgInk("#FCC30B")).toBe("black");
  });
});
