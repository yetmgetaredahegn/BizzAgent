import { describe, expect, it } from "vitest";

import { readTokens } from "../../scripts/tokens.mjs";

/*
 * WCAG 2.x contrast for every palette in docs/design/tokens.json: 4.5:1 for text,
 * 3:1 for control borders (BRAND.md §4). The blue trial set only overrides some
 * tokens, so it is checked merged over the live palette, as the browser applies them.
 */

type ColorSet = Record<string, { $value: string }>;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const color = readTokens().color as Record<string, ColorSet>;
const palettes: Record<string, ColorSet> = {
  light: color.light,
  dark: color.dark,
  ...(color["blue-light"] && { "blue-light": { ...color.light, ...color["blue-light"] } }),
};

const TEXT_ON_GROUND = ["ink", "muted", "stamp", "stamp-strong", "established", "unverified", "missing", "contradictory"];
const TEXT_ON_FILL: [string, string][] = [
  ["on-stamp", "stamp"],
  ["on-stamp", "stamp-strong"],
  ["on-meskel", "meskel"],
  ["ink", "copy-pink"],
  ["ink", "copy-yellow"],
];

describe.each(Object.entries(palettes))("%s palette contrast", (_, set) => {
  const value = (name: string) => set[name].$value;

  it.each(TEXT_ON_GROUND.flatMap((fg) => ["paper", "surface"].map((bg) => [fg, bg])))(
    "%s text on %s is at least 4.5:1",
    (fg, bg) => {
      expect(contrast(value(fg), value(bg))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(TEXT_ON_FILL)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(contrast(value(fg), value(bg))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["paper", "surface"])("line-strong on %s is at least 3:1", (bg) => {
    expect(contrast(value("line-strong"), value(bg))).toBeGreaterThanOrEqual(3);
  });
});
