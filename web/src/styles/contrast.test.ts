import { describe, expect, it } from "vitest";

import { readTokens } from "../../scripts/tokens.mjs";

/*
 * WCAG 2.x contrast for both palettes in docs/design/tokens.json (BRAND.md §4): 4.5:1 for
 * text and 3:1 for control borders.
 */

type ColorSet = Record<string, { $value: string }>;

function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: number[], b: number[]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A colour at `alpha` painted over a ground, as the browser composites `bg-stamp/8`. */
function over(color: number[], alpha: number, ground: number[]): number[] {
  return color.map((c, i) => c * alpha + ground[i] * (1 - alpha));
}

const { light, dark } = readTokens().color as Record<string, ColorSet>;

const TEXT = ["ink", "muted", "stamp", "stamp-strong", "established", "unverified", "missing", "contradictory"];
const GROUNDS = ["paper", "surface", "copy-pink", "copy-yellow"];
const TINTED = ["stamp", "established", "unverified", "missing", "contradictory"];
const TEXT_ON_FILL: [string, string][] = [
  ["on-stamp", "stamp"],
  ["on-stamp", "stamp-strong"],
  ["on-meskel", "meskel"],
];

describe.each(Object.entries({ light, dark }))("%s palette contrast", (_, set) => {
  const rgb = (name: string) => channels(set[name].$value);

  it.each(TEXT.flatMap((fg) => GROUNDS.map((bg) => [fg, bg])))("%s text on %s is at least 4.5:1", (fg, bg) => {
    expect(contrast(rgb(fg), rgb(bg))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(TEXT_ON_FILL)("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(contrast(rgb(fg), rgb(bg))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["paper", "surface"])("line-strong on %s is at least 3:1", (bg) => {
    expect(contrast(rgb("line-strong"), rgb(bg))).toBeGreaterThanOrEqual(3);
  });

  // Hover, selected and status boxes put text on a tint of its own colour; 8% is the most
  // that passes for stamp, so it is the cap for all of them.
  it.each(TINTED.flatMap((tone) => ["paper", "surface"].map((bg) => [tone, bg])))(
    "%s text on an 8%% tint of itself over %s is at least 4.5:1",
    (tone, bg) => {
      expect(contrast(rgb(tone), over(rgb(tone), 0.08, rgb(bg)))).toBeGreaterThanOrEqual(4.5);
    },
  );
});
